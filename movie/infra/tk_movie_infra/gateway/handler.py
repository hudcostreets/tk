"""A site's movie gateway: the Lambda behind its `MovieService`, which its Worker calls (`tk-movie/worker`'s
`gatewayRenderer`) to queue, poll, cancel and download Batch renders. From ctbk's `batch/movies/gateway.py`.

Each request is signed with the site's key: `x-movie-signature` is the hex HMAC-SHA256 of
`site\\ntimestamp\\nMETHOD\\npath?query\\nbody`, where `site` is `x-movie-site` and must be this gateway's.
"""
from base64 import b64decode, b64encode
from functools import lru_cache
from hashlib import sha256
from hmac import compare_digest, new as hmac_new
from json import dumps, loads
from os import environ
from re import fullmatch, sub
from time import time
from urllib.parse import parse_qs, quote

import boto3
from botocore.exceptions import ClientError

UUID = r'[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}'
MAX_BODY = 12_000
# How long a job may sit in `submitting` before the submission counts as lost
SUBMISSION_TTL = 120
STATES = {'SUBMITTED': 'queued', 'PENDING': 'queued', 'RUNNABLE': 'queued', 'STARTING': 'queued', 'RUNNING': 'rendering', 'SUCCEEDED': 'complete', 'FAILED': 'failed'}


@lru_cache
def clients() -> tuple:
    return boto3.client('batch'), boto3.client('s3'), boto3.client('ssm')


@lru_cache
def secret() -> bytes:
    """The site's key, read once per container"""
    return clients()[2].get_parameter(Name=environ['MOVIE_PARAMETER'], WithDecryption=True)['Parameter']['Value'].encode()


def signature(key: bytes, site: str, stamp: str, method: str, target: str, body: str) -> str:
    return hmac_new(key, f'{site}\n{stamp}\n{method}\n{target}\n{body}'.encode(), sha256).hexdigest()


def file_name(name: str | None, fallback: str) -> str:
    """The basename a movie downloads as, as `tk-movie/worker`'s `movieFileName` cleans it"""
    clean = sub(r'[\x00-\x1f\x7f/\\:*?"<>|]+', '-', name or '')
    clean = sub(r'\s+', ' ', clean).strip()
    clean = sub(r'(?i)\.(mp4|webm)$', '', clean)
    clean = sub(r'^[.\s]+|[.\s]+$', '', clean)[:120]
    return clean or fallback


def disposition(name: str) -> str:
    """An ASCII `filename` for old clients, and the exact name as `filename*`"""
    file = f'{name}.mp4'
    ascii_name = sub(r'[^\x20-\x7e]|["\\]', '_', file)
    return f"attachment; filename=\"{ascii_name}\"; filename*=UTF-8''{quote(file, safe='!*')}"


def result(status: int, body: dict) -> dict:
    return {'statusCode': status, 'headers': {'content-type': 'application/json', 'cache-control': 'no-store'}, 'body': dumps(body)}


def put_json(key: str, value: dict, **kwargs) -> dict:
    return clients()[1].put_object(Bucket=environ['MOVIE_BUCKET'], Key=key, Body=dumps(value).encode(), ContentType='application/json', **kwargs)


def manifest(key: str) -> tuple[dict, str]:
    item = clients()[1].get_object(Bucket=environ['MOVIE_BUCKET'], Key=key)
    return loads(item['Body'].read()), item['ETag']


def precondition_failed(error: ClientError) -> bool:
    return error.response['ResponseMetadata']['HTTPStatusCode'] == 412


def update_manifest(key: str, value: dict, etag: str) -> dict:
    """Writes `value` unless the manifest changed since `etag`, so a cancel wins over a stale writer"""
    try:
        put_json(key, value, IfMatch=etag)
        return value
    except ClientError as error:
        if not precondition_failed(error):
            raise
        return manifest(key)[0]


def terminate(batch_id: str) -> None:
    batch = clients()[0]
    try:
        batch.terminate_job(jobId=batch_id, reason='Cancelled by movie owner')
    except ClientError:
        # The job may have finished between the status check and the cancel
        found = batch.describe_jobs(jobs=[batch_id])['jobs']
        if not found or found[0]['status'] not in ['SUCCEEDED', 'FAILED']:
            raise


def reconcile(identity: str, value: dict, etag: str) -> dict:
    """Finds a job Batch accepted, though the Lambda that submitted it died before saving its id"""
    if value.get('batchId') or value['state'] == 'failed':
        return value
    found = clients()[0].list_jobs(jobQueue=environ['MOVIE_QUEUE'], filters=[{'name': 'JOB_NAME', 'values': ['movie-' + identity]}], maxResults=100)['jobSummaryList']
    if found:
        if len(found) != 1:
            raise RuntimeError('Multiple Batch jobs for one movie')
        batch_id = found[0]['jobId']
        if value['state'] == 'cancelled':
            terminate(batch_id)
        return update_manifest(f'jobs/{identity}/job.json', {**value, 'batchId': batch_id}, etag)
    if value['state'] == 'submitting' and time() - value['submittedAt'] >= SUBMISSION_TTL:
        return update_manifest(f'jobs/{identity}/job.json', {**value, 'state': 'failed'}, etag)
    return value


def number(value, cap: float, integer: bool = True) -> bool:
    if isinstance(value, bool) or not isinstance(value, int if integer else (int, float)):
        return False
    return 0 < value <= cap


def invalid(job: dict) -> str | None:
    """Why the site's gateway won't render `job`, or None"""
    caps = loads(environ['MOVIE_CAPS'])
    if not fullmatch(UUID, str(job.get('id', ''))):
        return 'invalid job'
    if job.get('path') not in loads(environ['MOVIE_PATHS']):
        return 'path not allowed'
    query = job.get('query')
    if not isinstance(query, str) or len(query.encode()) > caps['query_bytes']:
        return 'invalid query'
    width, height, scale = job.get('width'), job.get('height'), job.get('scale')
    if not number(width, caps['side']) or not number(height, caps['side']) or width * height > caps['pixels']:
        return 'invalid size'
    if width % 2 or height % 2:
        return 'invalid size'
    # The page is laid out at width / scale by height / scale, in whole CSS pixels
    if not number(scale, caps['scale'], integer=False) or scale < 1 / caps['scale']:
        return 'invalid scale'
    if not float(width / scale).is_integer() or not float(height / scale).is_integer():
        return 'invalid scale'
    if not number(job.get('fps'), caps['fps'], integer=False) or not number(job.get('seconds'), caps['seconds'], integer=False):
        return 'invalid length'
    if not number(job.get('frames'), caps['fps'] * caps['seconds']):
        return 'invalid length'
    return None


def submit(job: dict) -> dict:
    key = f"jobs/{job['id']}/job.json"
    initial = {'state': 'submitting', 'submittedAt': time(), 'frames': job['frames']}
    try:
        created = put_json(key, initial, IfNoneMatch='*')
    except ClientError as error:
        if not precondition_failed(error):
            raise
        # A retry, or a cancel that came first: either way the job is known
        reconcile(job['id'], *manifest(key))
        return result(200, {'id': job['id']})
    query = job['query']
    url = environ['MOVIE_ORIGIN'] + job['path'] + (f'?{query}' if query else '')
    submitted = clients()[0].submit_job(
        jobName=f"movie-{job['id']}", jobQueue=environ['MOVIE_QUEUE'], jobDefinition=environ['MOVIE_JOB_DEFINITION'],
        containerOverrides={'environment': [
            {'name': 'MOVIE_JOB', 'value': b64encode(dumps(job).encode()).decode()},
            {'name': 'MOVIE_URL', 'value': url},
            {'name': 'MOVIE_BUCKET', 'value': environ['MOVIE_BUCKET']},
            {'name': 'MOVIE_PREFIX', 'value': f"jobs/{job['id']}/"},
        ]},
        tags={'project': environ['MOVIE_SITE'], 'purpose': 'movie', 'movie': job['id']},
    )
    saved = update_manifest(key, {**initial, 'batchId': submitted['jobId'], 'state': 'queued'}, created['ETag'])
    if saved['state'] == 'cancelled':
        terminate(submitted['jobId'])
    return result(202, {'id': job['id']})


def handler(event: dict, _context) -> dict:
    method = event['requestContext']['http']['method']
    path = event['rawPath']
    query = event.get('rawQueryString') or ''
    headers = event.get('headers') or {}
    site = headers.get('x-movie-site', '')
    stamp = headers.get('x-movie-timestamp', '')
    body = event.get('body') or ''
    if event.get('isBase64Encoded'):
        body = b64decode(body).decode()
    target = path + (f'?{query}' if query else '')
    expected = signature(secret(), site, stamp, method, target, body)
    if site != environ['MOVIE_SITE'] or not stamp.isdigit() or abs(time() - int(stamp)) > 60 or not compare_digest(headers.get('x-movie-signature', ''), expected):
        return result(403, {'error': 'forbidden'})

    if path == '/jobs':
        if method != 'POST':
            return result(405, {'error': 'method not allowed'})
        if len(body.encode()) > MAX_BODY:
            return result(413, {'error': 'request too large'})
        try:
            job = loads(body)
        except ValueError:
            return result(400, {'error': 'invalid job'})
        if not isinstance(job, dict):
            return result(400, {'error': 'invalid job'})
        error = invalid(job)
        if error:
            return result(400, {'error': error})
        return submit(job)

    match = fullmatch(f'/jobs/({UUID})(/file)?', path)
    if not match:
        return result(404, {'error': 'not found'})
    identity, file = match.groups()
    batch, s3, _ = clients()
    key = f'jobs/{identity}/job.json'
    try:
        current, etag = manifest(key)
    except s3.exceptions.NoSuchKey:
        if method != 'DELETE' or file:
            return result(404, {'error': 'not found'})
        # A cancel before the submission arrives leaves a tombstone, which the submission then finds
        try:
            put_json(key, {'state': 'cancelled'}, IfNoneMatch='*')
            return result(200, {'state': 'cancelled', 'frame': 0})
        except ClientError as error:
            if not precondition_failed(error):
                raise
            current, etag = manifest(key)
    current = reconcile(identity, current, etag)
    batch_id = current.get('batchId')
    try:
        progress = manifest(f'jobs/{identity}/progress.json')[0]
    except s3.exceptions.NoSuchKey:
        progress = {'frame': 0}
    if current['state'] == 'failed':
        return result(200, {'state': 'failed', 'frame': 0, 'error': 'Renderer submission expired. Please export again.'})
    if method == 'DELETE' and not file:
        if progress.get('complete'):
            return result(200, {'state': 'complete', 'frame': progress['frame']})
        current, etag = manifest(key)
        update_manifest(key, {**current, 'state': 'cancelled'}, etag)
        if batch_id:
            terminate(batch_id)
        return result(200, {'state': 'cancelled', 'frame': progress['frame']})
    if method != 'GET':
        return result(405, {'error': 'method not allowed'})
    if current['state'] == 'cancelled':
        if file:
            return result(409, {'error': 'export was cancelled'})
        return result(200, {'state': 'cancelled', 'frame': 0})
    if not batch_id:
        return result(200, {'state': 'queued', 'frame': 0})
    if progress.get('complete'):
        # Batch forgets jobs after a while; the marker doesn't
        state = 'SUCCEEDED'
    else:
        info = batch.describe_jobs(jobs=[batch_id])['jobs']
        if not info:
            return result(404, {'error': 'job expired'})
        state = info[0]['status']
    if file:
        if state != 'SUCCEEDED':
            return result(409, {'error': 'export is not complete'})
        name = file_name(parse_qs(query).get('name', [None])[0], f"{environ['MOVIE_SITE']}-{identity}")
        url = s3.generate_presigned_url('get_object', Params={
            'Bucket': environ['MOVIE_BUCKET'], 'Key': f'jobs/{identity}/movie.mp4', 'ResponseContentDisposition': disposition(name),
        }, ExpiresIn=300)
        return result(200, {'url': url})
    mapped = STATES[state]
    return result(200, {'state': mapped, 'frame': progress.get('frame', 0), **({'error': 'Renderer failed. Please retry the export.'} if mapped == 'failed' else {})})
