"""`MovieService`'s resources, under Pulumi's mocks: no AWS calls."""
from json import loads

import pulumi
import pytest


class Mocks(pulumi.runtime.Mocks):
    def __init__(self):
        self.resources: list[tuple[str, str, dict]] = []

    def new_resource(self, args: pulumi.runtime.MockResourceArgs):
        self.resources.append((args.typ, args.name, args.inputs))
        outputs = {**args.inputs}
        arn = f'arn:aws:{args.typ.split(":")[1].split("/")[0]}:us-east-1:123456789012:{args.name}'
        outputs.setdefault('arn', arn)
        # Pulumi names what isn't named, with a suffix that the mocks leave off
        outputs.setdefault('name', args.name)
        if args.typ == 'aws:lambda/functionUrl:FunctionUrl':
            outputs['functionUrl'] = 'https://gw.lambda-url.us-east-1.on.aws/'
        if args.typ == 'aws:ssm/parameter:Parameter':
            outputs['name'] = f'{args.name}-abc123'
        return f'{args.name}-id', outputs

    def call(self, args: pulumi.runtime.MockCallArgs):
        if args.token == 'aws:index/getRegion:getRegion':
            return {'region': 'us-east-1', 'name': 'us-east-1'}
        if args.token == 'aws:ec2/getVpc:getVpc':
            return {'id': 'vpc-default'}
        if args.token == 'aws:ec2/getSubnets:getSubnets':
            return {'id': 'subnets', 'ids': ['subnet-a', 'subnet-b']}
        raise ValueError(f'Unexpected call: {args.token}')


@pytest.fixture
def mocks():
    m = Mocks()
    pulumi.runtime.set_mocks(m, preview=False)
    return m


def build(**kwargs) -> dict[str, pulumi.Output]:
    """The component's outputs, resolved; its resources are then in the mocks"""
    from tk_movie_infra import MovieService
    service = MovieService('ctbk-mv', site='ctbk', origin='https://ctbk.dev', paths=['/timelapse'], image='ghcr.io/hudcostreets/tk-movie-runner@sha256:abc', secret=pulumi.Output.secret('key'), **kwargs)
    return {name: getattr(service, name) for name in ['gateway_url', 'bucket', 'queue', 'job_definition', 'parameter_name']}


def resolve(outputs: dict[str, pulumi.Output]) -> dict:
    @pulumi.runtime.test
    def run():
        return pulumi.Output.all(**outputs).apply(lambda values: resolved.update(values))
    resolved: dict = {}
    run()
    return resolved


def test_resources(mocks):
    outputs = resolve(build(subnets=['subnet-1'], security_groups=['sg-1']))
    assert outputs == {
        'gateway_url': 'https://gw.lambda-url.us-east-1.on.aws/', 'bucket': 'ctbk-mv-bucket-id',
        'queue': 'arn:aws:batch:us-east-1:123456789012:ctbk-mv-queue',
        'job_definition': 'arn:aws:batch:us-east-1:123456789012:ctbk-mv-job', 'parameter_name': 'ctbk-mv-key-abc123',
    }
    # No Secrets Manager secret, and no security group when given one
    assert sorted((typ, name) for typ, name, _ in mocks.resources) == sorted([
        ('tk:movie:MovieService', 'ctbk-mv'),
        ('aws:s3/bucket:Bucket', 'ctbk-mv-bucket'),
        ('aws:s3/bucketPublicAccessBlock:BucketPublicAccessBlock', 'ctbk-mv-private'),
        ('aws:s3/bucketLifecycleConfiguration:BucketLifecycleConfiguration', 'ctbk-mv-expiry'),
        ('aws:iam/role:Role', 'ctbk-mv-execution'),
        ('aws:iam/rolePolicyAttachment:RolePolicyAttachment', 'ctbk-mv-execution'),
        ('aws:iam/role:Role', 'ctbk-mv-task'),
        ('aws:iam/rolePolicy:RolePolicy', 'ctbk-mv-task'),
        ('aws:cloudwatch/logGroup:LogGroup', 'ctbk-mv-log'),
        ('aws:batch/computeEnvironment:ComputeEnvironment', 'ctbk-mv-compute'),
        ('aws:batch/jobQueue:JobQueue', 'ctbk-mv-queue'),
        ('aws:batch/jobDefinition:JobDefinition', 'ctbk-mv-job'),
        ('aws:ssm/parameter:Parameter', 'ctbk-mv-key'),
        ('aws:iam/role:Role', 'ctbk-mv-gateway'),
        ('aws:iam/rolePolicyAttachment:RolePolicyAttachment', 'ctbk-mv-gateway-logs'),
        ('aws:iam/rolePolicy:RolePolicy', 'ctbk-mv-gateway'),
        ('aws:lambda/function:Function', 'ctbk-mv-gateway'),
        ('aws:lambda/functionUrl:FunctionUrl', 'ctbk-mv-gateway'),
        ('aws:lambda/permission:Permission', 'ctbk-mv-gateway-url'),
        ('aws:lambda/permission:Permission', 'ctbk-mv-gateway-invoke'),
    ])


def test_caps_scopes_and_settings(mocks):
    resolve(build(subnets=['subnet-1'], security_groups=['sg-1']))
    inputs = {(typ, name): inputs for typ, name, inputs in mocks.resources}
    compute = inputs['aws:batch/computeEnvironment:ComputeEnvironment', 'ctbk-mv-compute']
    assert compute['computeResources'] == {'type': 'FARGATE_SPOT', 'maxVcpus': 4, 'subnets': ['subnet-1'], 'securityGroupIds': ['sg-1']}
    definition = inputs['aws:batch/jobDefinition:JobDefinition', 'ctbk-mv-job']
    assert [definition['timeout'], definition['retryStrategy'], definition['platformCapabilities']] == [{'attemptDurationSeconds': 7200}, {'attempts': 1}, ['FARGATE']]
    assert loads(definition['containerProperties']) == {
        'image': 'ghcr.io/hudcostreets/tk-movie-runner@sha256:abc',
        'executionRoleArn': 'arn:aws:iam:us-east-1:123456789012:ctbk-mv-execution',
        'jobRoleArn': 'arn:aws:iam:us-east-1:123456789012:ctbk-mv-task',
        'runtimePlatform': {'operatingSystemFamily': 'LINUX', 'cpuArchitecture': 'X86_64'},
        'resourceRequirements': [{'type': 'VCPU', 'value': '4'}, {'type': 'MEMORY', 'value': '8192'}],
        'networkConfiguration': {'assignPublicIp': 'ENABLED'},
        'logConfiguration': {'logDriver': 'awslogs', 'options': {'awslogs-group': 'ctbk-mv-log', 'awslogs-region': 'us-east-1'}},
    }
    bucket = 'arn:aws:s3:us-east-1:123456789012:ctbk-mv-bucket'
    assert loads(inputs['aws:iam/rolePolicy:RolePolicy', 'ctbk-mv-task']['policy'])['Statement'] == [
        {'Effect': 'Allow', 'Action': ['s3:GetObject', 's3:PutObject'], 'Resource': f'{bucket}/jobs/*'},
    ]
    assert loads(inputs['aws:iam/rolePolicy:RolePolicy', 'ctbk-mv-gateway']['policy'])['Statement'] == [
        {'Effect': 'Allow', 'Action': ['s3:GetObject', 's3:PutObject'], 'Resource': f'{bucket}/jobs/*'},
        {'Effect': 'Allow', 'Action': 's3:ListBucket', 'Resource': bucket},
        {'Effect': 'Allow', 'Action': ['batch:SubmitJob', 'batch:TagResource'], 'Resource': [
            'arn:aws:batch:us-east-1:123456789012:ctbk-mv-queue', 'arn:aws:batch:us-east-1:123456789012:ctbk-mv-job',
        ]},
        {'Effect': 'Allow', 'Action': ['batch:DescribeJobs', 'batch:ListJobs', 'batch:TerminateJob'], 'Resource': '*'},
        {'Effect': 'Allow', 'Action': 'ssm:GetParameter', 'Resource': 'arn:aws:ssm:us-east-1:123456789012:ctbk-mv-key'},
    ]
    parameter = inputs['aws:ssm/parameter:Parameter', 'ctbk-mv-key']
    assert [parameter['type'], parameter['tier']] == ['SecureString', 'Standard']
    function = inputs['aws:lambda/function:Function', 'ctbk-mv-gateway']
    assert [function['runtime'], function['handler'], function['timeout'], function['memorySize'], function['reservedConcurrentExecutions']] == ['python3.13', 'handler.handler', 30, 256, 2]
    assert function['environment']['variables'] == {
        'MOVIE_SITE': 'ctbk', 'MOVIE_ORIGIN': 'https://ctbk.dev', 'MOVIE_PATHS': '["/timelapse"]',
        'MOVIE_CAPS': '{"side": 1920, "pixels": 2073600, "fps": 60, "seconds": 120, "scale": 4, "query_bytes": 8192}',
        'MOVIE_BUCKET': 'ctbk-mv-bucket-id', 'MOVIE_QUEUE': 'arn:aws:batch:us-east-1:123456789012:ctbk-mv-queue',
        'MOVIE_JOB_DEFINITION': 'arn:aws:batch:us-east-1:123456789012:ctbk-mv-job', 'MOVIE_PARAMETER': 'ctbk-mv-key-abc123',
    }
    assert inputs['aws:lambda/functionUrl:FunctionUrl', 'ctbk-mv-gateway']['authorizationType'] == 'NONE'
    lifecycle = inputs['aws:s3/bucketLifecycleConfiguration:BucketLifecycleConfiguration', 'ctbk-mv-expiry']['rules']
    assert [(rule['expiration'], rule['abortIncompleteMultipartUpload']) for rule in lifecycle] == [({'days': 30}, {'daysAfterInitiation': 1})]
    assert {name: inputs.get('tags') for typ, name, inputs in mocks.resources if typ in ['aws:s3/bucket:Bucket', 'aws:batch/jobQueue:JobQueue']} == {
        'ctbk-mv-bucket': {'project': 'ctbk', 'purpose': 'movie'}, 'ctbk-mv-queue': {'project': 'ctbk', 'purpose': 'movie'},
    }


def test_default_vpc_and_an_egress_only_group(mocks):
    resolve(build())
    inputs = {(typ, name): inputs for typ, name, inputs in mocks.resources}
    group = inputs['aws:ec2/securityGroup:SecurityGroup', 'ctbk-mv-egress']
    assert [group['vpcId'], group.get('ingress'), group['egress']] == ['vpc-default', None, [
        {'protocol': '-1', 'fromPort': 0, 'toPort': 0, 'cidrBlocks': ['0.0.0.0/0'], 'ipv6CidrBlocks': ['::/0']},
    ]]
    compute = inputs['aws:batch/computeEnvironment:ComputeEnvironment', 'ctbk-mv-compute']
    assert [compute['computeResources']['subnets'], compute['computeResources']['securityGroupIds']] == [['subnet-a', 'subnet-b'], ['ctbk-mv-egress-id']]


def test_refuses_bad_arguments(mocks):
    from tk_movie_infra import MovieService
    errors = []
    for kwargs in [{'origin': 'http://ctbk.dev'}, {'origin': 'https://ctbk.dev/'}, {'paths': ['timelapse']}, {'paths': []}, {'cpu': 8}, {'subnets': ['subnet-1']}]:
        args = {'site': 'ctbk', 'origin': 'https://ctbk.dev', 'paths': ['/timelapse'], 'image': 'x', 'secret': 'k', **kwargs}
        with pytest.raises(ValueError) as e:
            MovieService('bad', **args)
        errors.append(str(e.value))
    assert errors == [
        'origin must be https://host, without a trailing slash: http://ctbk.dev',
        'origin must be https://host, without a trailing slash: https://ctbk.dev/',
        "paths must be absolute: ['timelapse']",
        'paths must be absolute: []',
        'A job of 8 vCPUs would never fit in 4',
        'Give security_groups with subnets',
    ]
