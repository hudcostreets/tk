"""The gateway, against in-memory S3 and Batch. Its first nine tests are ctbk's (`batch/movies/test_gateway.py`)."""
from base64 import b64encode
from dataclasses import asdict
from io import BytesIO
from json import dumps, loads
from types import SimpleNamespace
from unittest.mock import Mock, call

from botocore.exceptions import ClientError
import pytest

from tk_movie_infra import MovieCaps
from tk_movie_infra.gateway import handler as gw

SITE = 'ctbk'
KEY = b'test-secret'
ID = '00000000-0000-4000-8000-000000000001'
JOB = {'id': ID, 'path': '/timelapse', 'query': 'anim=1&clip=260929T04-260930T04', 'width': 1080, 'height': 1350, 'scale': 1, 'fps': 30, 'frames': 900, 'seconds': 30}
URL = 'https://private.s3.amazonaws.com/movie?temporary'


@pytest.fixture
def gateway(monkeypatch):
    monkeypatch.setattr(gw, 'time', lambda: 1000)
    monkeypatch.setattr(gw, 'secret', lambda: KEY)
    for name, value in {
        'MOVIE_SITE': SITE, 'MOVIE_ORIGIN': 'https://ctbk.dev', 'MOVIE_PATHS': dumps(['/timelapse']), 'MOVIE_CAPS': dumps(asdict(MovieCaps())),
        'MOVIE_BUCKET': 'private-movies', 'MOVIE_QUEUE': 'movie-queue', 'MOVIE_JOB_DEFINITION': 'movie-definition',
    }.items():
        monkeypatch.setenv(name, value)
    objects = {}
    versions = {}

    class Missing(Exception):
        pass

    def failed() -> ClientError:
        return ClientError({'ResponseMetadata': {'HTTPStatusCode': 412}, 'Error': {'Code': 'PreconditionFailed'}}, 'PutObject')

    def get_object(*, Bucket, Key):
        if Key not in objects:
            raise Missing()
        return {'Body': BytesIO(dumps(objects[Key]).encode()), 'ETag': f'"{versions.get(Key, 0)}"'}

    def put_object(*, Bucket, Key, Body, ContentType, **kwargs):
        if kwargs.get('IfNoneMatch') == '*' and Key in objects:
            raise failed()
        if 'IfMatch' in kwargs and kwargs['IfMatch'] != f'"{versions.get(Key, 0)}"':
            raise failed()
        objects[Key] = loads(Body)
        versions[Key] = versions.get(Key, 0) + 1
        return {'ETag': f'"{versions[Key]}"'}

    s3 = SimpleNamespace(get_object=get_object, put_object=put_object, exceptions=SimpleNamespace(NoSuchKey=Missing), generate_presigned_url=Mock(return_value=URL))
    batch = SimpleNamespace(submit_job=Mock(return_value={'jobId': 'batch-123'}), describe_jobs=Mock(return_value={'jobs': [{'status': 'RUNNING'}]}), terminate_job=Mock(), list_jobs=Mock(return_value={'jobSummaryList': []}))
    monkeypatch.setattr(gw, 'clients', lambda: (batch, s3, None))
    return objects, batch, s3


def request(method: str, path: str, value: dict | None = None, *, query: str = '', stamp: str = '1000', site: str = SITE, key: bytes = KEY) -> tuple:
    body = dumps(value) if value is not None else ''
    target = path + (f'?{query}' if query else '')
    signature = gw.signature(key, site, stamp, method, target, body)
    response = gw.handler({
        'requestContext': {'http': {'method': method}}, 'rawPath': path, 'rawQueryString': query, 'body': body,
        'headers': {'x-movie-site': site, 'x-movie-timestamp': stamp, 'x-movie-signature': signature},
    }, None)
    return response['statusCode'], loads(response['body'])


def presigned(name: str) -> list:
    return [call('get_object', Params={'Bucket': 'private-movies', 'Key': f'jobs/{ID}/movie.mp4', 'ResponseContentDisposition': name}, ExpiresIn=300)]


def test_expired_signatures_cannot_submit_jobs(gateway):
    assert request('POST', '/jobs', JOB, stamp='900') == (403, {'error': 'forbidden'})
    assert gateway[1].submit_job.call_args_list == []


def test_duplicate_submissions_are_idempotent_and_use_fixed_infrastructure(gateway):
    assert request('POST', '/jobs', JOB) == (202, {'id': ID})
    assert request('POST', '/jobs', JOB) == (200, {'id': ID})
    assert gateway[1].submit_job.call_args_list == [call(
        jobName='movie-' + ID, jobQueue='movie-queue', jobDefinition='movie-definition',
        containerOverrides={'environment': [
            {'name': 'MOVIE_JOB', 'value': b64encode(dumps(JOB).encode()).decode()},
            {'name': 'MOVIE_URL', 'value': 'https://ctbk.dev/timelapse?anim=1&clip=260929T04-260930T04'},
            {'name': 'MOVIE_BUCKET', 'value': 'private-movies'},
            {'name': 'MOVIE_PREFIX', 'value': f'jobs/{ID}/'},
        ]},
        tags={'project': 'ctbk', 'purpose': 'movie', 'movie': ID},
    )]


def test_downloads_require_success_and_use_short_lived_private_links(gateway):
    objects, batch, s3 = gateway
    objects[f'jobs/{ID}/job.json'] = {'batchId': 'batch-123', 'state': 'queued'}
    objects[f'jobs/{ID}/progress.json'] = {'frame': 45}
    assert request('GET', f'/jobs/{ID}') == (200, {'state': 'rendering', 'frame': 45})
    assert request('GET', f'/jobs/{ID}/file') == (409, {'error': 'export is not complete'})
    batch.describe_jobs.return_value = {'jobs': [{'status': 'SUCCEEDED'}]}
    assert request('GET', f'/jobs/{ID}/file') == (200, {'url': URL})
    assert s3.generate_presigned_url.call_args_list == presigned(f"attachment; filename=\"ctbk-{ID}.mp4\"; filename*=UTF-8''ctbk-{ID}.mp4")


def test_cancelled_jobs_remain_cancelled(gateway):
    objects, batch, s3 = gateway
    objects[f'jobs/{ID}/job.json'] = {'batchId': 'batch-123', 'state': 'queued'}
    assert request('DELETE', f'/jobs/{ID}') == (200, {'state': 'cancelled', 'frame': 0})
    batch.describe_jobs.return_value = {'jobs': [{'status': 'SUCCEEDED'}]}
    assert request('GET', f'/jobs/{ID}') == (200, {'state': 'cancelled', 'frame': 0})
    assert request('GET', f'/jobs/{ID}/file') == (409, {'error': 'export was cancelled'})
    assert batch.terminate_job.call_args_list == [call(jobId='batch-123', reason='Cancelled by movie owner')]
    assert s3.generate_presigned_url.call_args_list == []


def test_submission_crash_recovers_by_deterministic_batch_name_without_resubmitting(gateway):
    objects, batch, s3 = gateway
    objects[f'jobs/{ID}/job.json'] = {'state': 'submitting', 'submittedAt': 990, 'frames': 900}
    batch.list_jobs.return_value = {'jobSummaryList': [{'jobId': 'accepted-before-crash'}]}
    assert request('POST', '/jobs', JOB) == (200, {'id': ID})
    assert request('GET', f'/jobs/{ID}') == (200, {'state': 'rendering', 'frame': 0})
    assert objects[f'jobs/{ID}/job.json'] == {'state': 'submitting', 'submittedAt': 990, 'frames': 900, 'batchId': 'accepted-before-crash'}
    assert batch.submit_job.call_args_list == []
    assert batch.list_jobs.call_args_list == [call(jobQueue='movie-queue', filters=[{'name': 'JOB_NAME', 'values': ['movie-' + ID]}], maxResults=100)]


def test_missing_submissions_expire_instead_of_holding_quota_forever(gateway):
    objects, batch, s3 = gateway
    objects[f'jobs/{ID}/job.json'] = {'state': 'submitting', 'submittedAt': 990, 'frames': 900}
    assert request('GET', f'/jobs/{ID}') == (200, {'state': 'queued', 'frame': 0})
    objects[f'jobs/{ID}/job.json']['submittedAt'] = 800
    assert request('GET', f'/jobs/{ID}') == (200, {'state': 'failed', 'frame': 0, 'error': 'Renderer submission expired. Please export again.'})
    assert batch.submit_job.call_args_list == []


def test_late_submission_writer_cannot_undo_cancellation(gateway):
    objects, batch, s3 = gateway
    key = f'jobs/{ID}/job.json'

    def submitted(**kwargs):
        gw.put_json(key, {'state': 'cancelled'})
        return {'jobId': 'batch-123'}
    batch.submit_job.side_effect = submitted
    assert request('POST', '/jobs', JOB) == (202, {'id': ID})
    assert objects[key] == {'state': 'cancelled'}
    assert batch.terminate_job.call_args_list == [call(jobId='batch-123', reason='Cancelled by movie owner')]


def test_success_artifacts_survive_batch_control_plane_retention(gateway):
    objects, batch, s3 = gateway
    objects[f'jobs/{ID}/job.json'] = {'batchId': 'batch-123', 'state': 'queued'}
    objects[f'jobs/{ID}/progress.json'] = {'frame': 900, 'complete': True}
    batch.describe_jobs.return_value = {'jobs': []}
    assert request('GET', f'/jobs/{ID}') == (200, {'state': 'complete', 'frame': 900})
    assert request('GET', f'/jobs/{ID}/file') == (200, {'url': URL})
    assert batch.describe_jobs.call_args_list == []


def test_cancel_before_gateway_submission_creates_a_terminal_tombstone(gateway):
    objects, batch, s3 = gateway
    assert request('DELETE', f'/jobs/{ID}') == (200, {'state': 'cancelled', 'frame': 0})
    assert request('POST', '/jobs', JOB) == (200, {'id': ID})
    assert objects[f'jobs/{ID}/job.json'] == {'state': 'cancelled'}
    assert batch.submit_job.call_args_list == []


def test_signature_matches_tk_movie_vector():
    # The same vector is in `tk-movie/worker`'s test of `signGateway`
    assert [
        gw.signature(b'k', 'njt', '1700000000', 'GET', '/jobs/x', ''),
        gw.signature(b'k', 'njt', '1700000000', 'GET', '/jobs/x/file?name=Rush+hour%2F2', ''),
    ] == [
        '9a7e74ea810a7eb5ba6b12c742b289054409b13afbc845d806d6eda57c35dbe5',
        'c820b8efdea5b3423e85774fd06972158c57b09e86b4315c4ebee80e4a5e5602',
    ]


def test_only_this_site_with_its_key_signing_the_whole_request(gateway):
    objects, batch, s3 = gateway
    # Another site's name, even signed with this key
    assert request('POST', '/jobs', JOB, site='njt') == (403, {'error': 'forbidden'})
    assert request('POST', '/jobs', JOB, key=b'another key') == (403, {'error': 'forbidden'})
    # The query is signed: a name changed in transit is refused
    objects[f'jobs/{ID}/job.json'] = {'batchId': 'batch-123', 'state': 'queued'}
    objects[f'jobs/{ID}/progress.json'] = {'frame': 900, 'complete': True}
    signed = gw.signature(KEY, SITE, '1000', 'GET', f'/jobs/{ID}/file?name=mine', '')
    response = gw.handler({
        'requestContext': {'http': {'method': 'GET'}}, 'rawPath': f'/jobs/{ID}/file', 'rawQueryString': 'name=theirs', 'body': '',
        'headers': {'x-movie-site': SITE, 'x-movie-timestamp': '1000', 'x-movie-signature': signed},
    }, None)
    assert (response['statusCode'], loads(response['body'])) == (403, {'error': 'forbidden'})
    assert batch.submit_job.call_args_list == []
    assert s3.generate_presigned_url.call_args_list == []


def test_only_allowed_paths_and_sizes(gateway):
    assert [request('POST', '/jobs', {**JOB, **change}) for change in [
        {'id': 'not-a-uuid'},
        {'path': '/admin'},
        {'path': None},
        {'query': 'x' * 8193},
        {'query': None},
        {'width': 1922},
        {'width': 1920, 'height': 1920},
        {'width': 1081},
        {'width': True},
        {'scale': 4},
        {'scale': 0.2},
        {'scale': 0},
        {'fps': 61},
        {'seconds': 121},
        {'frames': 0},
        {'frames': 7201},
        {'frames': 900.5},
    ]] == [(400, {'error': error}) for error in [
        'invalid job', 'path not allowed', 'path not allowed', 'invalid query', 'invalid query',
        'invalid size', 'invalid size', 'invalid size', 'invalid size',
        'invalid scale', 'invalid scale', 'invalid scale',
        'invalid length', 'invalid length', 'invalid length', 'invalid length', 'invalid length',
    ]]
    assert request('POST', '/jobs', {**JOB, 'width': 1920, 'height': 1080, 'scale': 2, 'query': ''}) == (202, {'id': ID})
    assert request('POST', '/jobs', []) == (400, {'error': 'invalid job'})
    assert gateway[1].submit_job.call_args_list[0].kwargs['containerOverrides']['environment'][1] == {'name': 'MOVIE_URL', 'value': 'https://ctbk.dev/timelapse'}


def test_other_requests(gateway):
    assert [
        request('GET', '/jobs'),
        request('POST', '/jobs/x'),
        request('GET', f'/jobs/{ID}'),
        request('GET', f'/jobs/{ID}/file'),
        request('POST', f'/jobs/{ID}', {}),
    ] == [
        (405, {'error': 'method not allowed'}),
        (404, {'error': 'not found'}),
        (404, {'error': 'not found'}),
        (404, {'error': 'not found'}),
        (404, {'error': 'not found'}),
    ]


def test_downloads_take_a_cleaned_file_name(gateway):
    objects, batch, s3 = gateway
    objects[f'jobs/{ID}/job.json'] = {'batchId': 'batch-123', 'state': 'queued'}
    objects[f'jobs/{ID}/progress.json'] = {'frame': 900, 'complete': True}
    for query in ['name=Rush%20hour%2Fdraft.mp4', "name=Caf%C3%A9%20l'%C3%A9t%C3%A9%20(draft)", 'name=..', 'other=1']:
        assert request('GET', f'/jobs/{ID}/file', query=query) == (200, {'url': URL})
    assert s3.generate_presigned_url.call_args_list == [
        *presigned("attachment; filename=\"Rush hour-draft.mp4\"; filename*=UTF-8''Rush%20hour-draft.mp4"),
        *presigned("attachment; filename=\"Caf_ l'_t_ (draft).mp4\"; filename*=UTF-8''Caf%C3%A9%20l%27%C3%A9t%C3%A9%20%28draft%29.mp4"),
        *presigned(f"attachment; filename=\"ctbk-{ID}.mp4\"; filename*=UTF-8''ctbk-{ID}.mp4"),
        *presigned(f"attachment; filename=\"ctbk-{ID}.mp4\"; filename*=UTF-8''ctbk-{ID}.mp4"),
    ]


def test_file_names_are_cleaned_as_the_worker_cleans_them():
    # `tk-movie/worker`'s `movieFileName` test has the same cases
    assert [gw.file_name(name, 'fallback') for name in [
        'Rush hour, June 10', '  rush/hour\\june:10?  ', 'trails only.mp4', 'trails only.WEBM', '..hidden',
        'tabs\tand\nnewlines', 'Café à 17h', '', ' .. ', None, 'x' * 130,
    ]] == [
        'Rush hour, June 10', 'rush-hour-june-10-', 'trails only', 'trails only', 'hidden',
        'tabs-and-newlines', 'Café à 17h', 'fallback', 'fallback', 'fallback', 'x' * 120,
    ]
