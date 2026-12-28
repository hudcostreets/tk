"""Hosted movie export for one site, in the site's own Pulumi stack: a private S3 bucket, a Fargate Spot Batch queue
that renders with tk's runner image, and the signed gateway its Worker calls (`tk-movie/worker`'s `gatewayRenderer`).
Nothing in it is shared with other sites. See tk's `specs/movie-infra.md`.
"""
from dataclasses import asdict, dataclass
from json import dumps
from pathlib import Path
from typing import Sequence

import pulumi
from pulumi import ComponentResource, Input, Output, ResourceOptions
import pulumi_aws as aws

GATEWAY = Path(__file__).parent / 'gateway' / 'handler.py'


@dataclass(frozen=True)
class MovieCaps:
    """What the gateway will render (ctbk's limits by default)"""
    #: Video pixels on either side
    side: int = 1920
    #: Video pixels in all
    pixels: int = 1920 * 1080
    fps: float = 60
    seconds: float = 120
    #: Device pixels per CSS pixel, between 1/scale and scale
    scale: float = 4
    #: The page's query, encoded
    query_bytes: int = 8192


def _assume(service: str) -> str:
    return dumps({'Version': '2012-10-17', 'Statement': [{'Effect': 'Allow', 'Principal': {'Service': service}, 'Action': 'sts:AssumeRole'}]})


def _policy(*statements: dict) -> str:
    return dumps({'Version': '2012-10-17', 'Statement': list(statements)})


class MovieService(ComponentResource):
    """One site's movie renderer and gateway.

    `secret` is the gateway's key, which the site's Worker also holds (`MOVIE_GATEWAY_SECRET`): an encrypted stack
    config value. `image` is tk's runner (`ghcr.io/hudcostreets/tk-movie-runner`), best pinned by digest. Batch jobs
    run in `subnets` with `security_groups`, or else the default VPC's subnets with a new egress-only group.
    """
    gateway_url: Output[str]
    bucket: Output[str]
    queue: Output[str]
    job_definition: Output[str]
    parameter_name: Output[str]

    def __init__(
        self,
        name: str,
        *,
        site: str,
        origin: str,
        paths: Sequence[str],
        image: Input[str],
        secret: Input[str],
        caps: MovieCaps = MovieCaps(),
        max_vcpus: int = 4,
        cpu: float = 4,
        memory: int = 8192,
        timeout: int = 2 * 60 * 60,
        expire_days: int = 30,
        reserved_concurrency: int = 2,
        subnets: Sequence[Input[str]] | None = None,
        security_groups: Sequence[Input[str]] | None = None,
        opts: ResourceOptions | None = None,
    ):
        super().__init__('tk:movie:MovieService', name, None, opts)
        if not origin.startswith('https://') or origin.endswith('/'):
            raise ValueError(f'origin must be https://host, without a trailing slash: {origin}')
        if not paths or any(not path.startswith('/') for path in paths):
            raise ValueError(f'paths must be absolute: {paths}')
        if cpu > max_vcpus:
            raise ValueError(f'A job of {cpu} vCPUs would never fit in {max_vcpus}')
        child = ResourceOptions(parent=self)
        tags = {'project': site, 'purpose': 'movie'}
        region = aws.get_region_output(opts=pulumi.InvokeOutputOptions(parent=self)).region

        bucket = aws.s3.Bucket(f'{name}-bucket', force_destroy=False, tags=tags, opts=child)
        aws.s3.BucketPublicAccessBlock(f'{name}-private', bucket=bucket.id, block_public_acls=True, block_public_policy=True, ignore_public_acls=True, restrict_public_buckets=True, opts=child)
        aws.s3.BucketLifecycleConfiguration(f'{name}-expiry', bucket=bucket.id, rules=[{
            'id': 'expire-movies', 'status': 'Enabled', 'filter': {},
            'expiration': {'days': expire_days}, 'abort_incomplete_multipart_upload': {'days_after_initiation': 1},
        }], opts=child)
        jobs_objects = bucket.arn.apply(lambda arn: {'Effect': 'Allow', 'Action': ['s3:GetObject', 's3:PutObject'], 'Resource': f'{arn}/jobs/*'})

        execution = aws.iam.Role(f'{name}-execution', assume_role_policy=_assume('ecs-tasks.amazonaws.com'), tags=tags, opts=child)
        aws.iam.RolePolicyAttachment(f'{name}-execution', role=execution.name, policy_arn='arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy', opts=child)
        task = aws.iam.Role(f'{name}-task', assume_role_policy=_assume('ecs-tasks.amazonaws.com'), tags=tags, opts=child)
        aws.iam.RolePolicy(f'{name}-task', role=task.id, policy=jobs_objects.apply(lambda s: _policy(s)), opts=child)
        log = aws.cloudwatch.LogGroup(f'{name}-log', retention_in_days=30, tags=tags, opts=child)

        if subnets is None:
            vpc = aws.ec2.get_vpc_output(default=True, opts=pulumi.InvokeOutputOptions(parent=self))
            subnets = aws.ec2.get_subnets_output(filters=[{'name': 'vpc-id', 'values': [vpc.id]}], opts=pulumi.InvokeOutputOptions(parent=self)).ids
            if security_groups is None:
                group = aws.ec2.SecurityGroup(f'{name}-egress', description='Movie renders: outbound only', vpc_id=vpc.id, egress=[
                    {'protocol': '-1', 'from_port': 0, 'to_port': 0, 'cidr_blocks': ['0.0.0.0/0'], 'ipv6_cidr_blocks': ['::/0']},
                ], tags=tags, opts=child)
                security_groups = [group.id]
        if security_groups is None:
            raise ValueError('Give security_groups with subnets')
        compute = aws.batch.ComputeEnvironment(f'{name}-compute', type='MANAGED', state='ENABLED', compute_resources={
            'type': 'FARGATE_SPOT', 'max_vcpus': max_vcpus, 'subnets': subnets, 'security_group_ids': security_groups,
        }, tags=tags, opts=child)
        queue = aws.batch.JobQueue(f'{name}-queue', priority=1, state='ENABLED', compute_environment_orders=[
            {'order': 1, 'compute_environment': compute.arn},
        ], tags=tags, opts=child)
        definition = aws.batch.JobDefinition(
            f'{name}-job', type='container', platform_capabilities=['FARGATE'], timeout={'attempt_duration_seconds': timeout},
            retry_strategy={'attempts': 1}, tags=tags, opts=child,
            container_properties=Output.all(image, execution.arn, task.arn, log.name, region).apply(lambda a: dumps({
                'image': a[0], 'executionRoleArn': a[1], 'jobRoleArn': a[2],
                'runtimePlatform': {'operatingSystemFamily': 'LINUX', 'cpuArchitecture': 'X86_64'},
                'resourceRequirements': [{'type': 'VCPU', 'value': f'{cpu:g}'}, {'type': 'MEMORY', 'value': str(memory)}],
                'networkConfiguration': {'assignPublicIp': 'ENABLED'},
                'logConfiguration': {'logDriver': 'awslogs', 'options': {'awslogs-group': a[3], 'awslogs-region': a[4]}},
            })),
        )

        # Standard tier and the account's `aws/ssm` key: free, where a Secrets Manager secret is $0.40 a month
        parameter = aws.ssm.Parameter(f'{name}-key', type='SecureString', tier='Standard', value=secret, description=f'Signs {site}\'s Worker\'s calls to its movie gateway', tags=tags, opts=child)
        gateway_role = aws.iam.Role(f'{name}-gateway', assume_role_policy=_assume('lambda.amazonaws.com'), tags=tags, opts=child)
        aws.iam.RolePolicyAttachment(f'{name}-gateway-logs', role=gateway_role.name, policy_arn='arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole', opts=child)
        aws.iam.RolePolicy(f'{name}-gateway', role=gateway_role.id, opts=child, policy=Output.all(jobs_objects, bucket.arn, queue.arn, definition.arn, parameter.arn).apply(lambda a: _policy(
            a[0],
            # Without ListBucket, S3 answers a missing key (no progress yet) with 403 rather than 404
            {'Effect': 'Allow', 'Action': 's3:ListBucket', 'Resource': a[1]},
            {'Effect': 'Allow', 'Action': ['batch:SubmitJob', 'batch:TagResource'], 'Resource': [a[2], a[3]]},
            {'Effect': 'Allow', 'Action': ['batch:DescribeJobs', 'batch:ListJobs', 'batch:TerminateJob'], 'Resource': '*'},
            {'Effect': 'Allow', 'Action': 'ssm:GetParameter', 'Resource': a[4]},
        )))
        function = aws.lambda_.Function(
            f'{name}-gateway', role=gateway_role.arn, runtime='python3.13', handler='handler.handler', timeout=30, memory_size=256,
            reserved_concurrent_executions=reserved_concurrency, tags=tags, opts=child,
            code=pulumi.AssetArchive({'handler.py': pulumi.FileAsset(str(GATEWAY))}),
            environment={'variables': {
                'MOVIE_SITE': site, 'MOVIE_ORIGIN': origin, 'MOVIE_PATHS': dumps(list(paths)), 'MOVIE_CAPS': dumps(asdict(caps)),
                'MOVIE_BUCKET': bucket.id, 'MOVIE_QUEUE': queue.arn, 'MOVIE_JOB_DEFINITION': definition.arn, 'MOVIE_PARAMETER': parameter.name,
            }},
        )
        # The HMAC is the auth
        url = aws.lambda_.FunctionUrl(f'{name}-gateway', function_name=function.name, authorization_type='NONE', opts=child)
        aws.lambda_.Permission(f'{name}-gateway-url', action='lambda:InvokeFunctionUrl', function=function.name, principal='*', function_url_auth_type='NONE', opts=child)
        aws.lambda_.Permission(f'{name}-gateway-invoke', action='lambda:InvokeFunction', function=function.name, principal='*', invoked_via_function_url=True, opts=child)

        self.gateway_url = url.function_url
        self.bucket = bucket.id
        self.queue = queue.arn
        self.job_definition = definition.arn
        self.parameter_name = parameter.name
        self.register_outputs({
            'gateway_url': self.gateway_url, 'bucket': self.bucket, 'queue': self.queue,
            'job_definition': self.job_definition, 'parameter_name': self.parameter_name,
        })
