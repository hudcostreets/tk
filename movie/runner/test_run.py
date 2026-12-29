"""The runner, with a stand-in for `tk-movie-render` and S3 in memory."""
from base64 import b64encode
from io import BytesIO
from json import dumps, loads
from os import environ, pathsep
from pathlib import Path
from signal import SIGTERM
from subprocess import PIPE, Popen
import sys
from types import SimpleNamespace

import pytest

import run

JOB = {'id': 'x', 'path': '/movie', 'query': 'clip=1-2', 'width': 640, 'height': 360, 'scale': 2, 'fps': 30, 'frames': 4, 'seconds': 0.2}
# Prints `frame i/n` on stderr as tk-movie-render does, and writes its arguments as the plan; fails if `FAIL` is in the URL
FAKE = '''
import sys, json
args = sys.argv[1:]
n = int(args[args.index('-f') + 1])
url, out = args[-2:]
for i in range(1, n + 1):
    print(f'frame {i}/{n}', file=sys.stderr, flush=True)
    if 'FAIL' in url:
        sys.exit(3)
open(out, 'w').write('mp4 bytes')
open(out + '.json', 'w').write(json.dumps(args))
print(json.dumps({'frames': n}))
'''


@pytest.fixture
def runner(monkeypatch, tmp_path):
    fake = tmp_path / 'fake-render.py'
    fake.write_text(FAKE)
    monkeypatch.setattr(run, 'RENDER', [sys.executable, str(fake)])
    monkeypatch.setattr(run, 'PROGRESS_EVERY', 0)
    for name, value in {'MOVIE_JOB': b64encode(dumps(JOB).encode()).decode(), 'MOVIE_URL': 'https://site.test/movie?clip=1-2', 'MOVIE_BUCKET': 'b', 'MOVIE_PREFIX': 'jobs/x/'}.items():
        monkeypatch.setenv(name, value)
    objects: dict[str, object] = {'jobs/x/job.json': {'state': 'queued'}}
    writes: list[tuple[str, object]] = []
    # Each read of job.json returns the next state here, then the last one
    states: list[str] = []

    def get_object(*, Bucket, Key):
        assert Bucket == 'b'
        if Key == 'jobs/x/job.json' and states:
            objects[Key] = {'state': states.pop(0)}
        return {'Body': BytesIO(dumps(objects[Key]).encode())}

    def put_object(*, Bucket, Key, Body, ContentType):
        assert (Bucket, ContentType) == ('b', 'application/json')
        writes.append((Key, loads(Body)))

    def upload_file(path, bucket, key, ExtraArgs):
        assert bucket == 'b'
        writes.append((key, (Path(path).read_text(), ExtraArgs['ContentType'])))

    s3 = SimpleNamespace(get_object=get_object, put_object=put_object, upload_file=upload_file)
    monkeypatch.setattr(run.boto3, 'client', lambda name: s3)
    return writes, states, monkeypatch


def test_renders_reports_progress_and_uploads(runner):
    writes, _, _ = runner
    run.main()
    plan = loads(writes[5][1][0])
    output = plan[-1]
    assert [output.endswith('/movie.mp4'), writes] == [True, [
        ('jobs/x/progress.json', {'frame': 1}),
        ('jobs/x/progress.json', {'frame': 2}),
        ('jobs/x/progress.json', {'frame': 3}),
        ('jobs/x/progress.json', {'frame': 4}),
        ('jobs/x/movie.mp4', ('mp4 bytes', 'video/mp4')),
        ('jobs/x/movie.json', (dumps(['-w', '640', '-h', '360', '-s', '2', '-f', '4', 'https://site.test/movie?clip=1-2', output]), 'application/json')),
        ('jobs/x/progress.json', {'frame': 4, 'complete': True}),
    ]]


def test_a_cancel_before_starting_renders_nothing(runner):
    writes, states, _ = runner
    states.append('cancelled')
    with pytest.raises(run.Stopped) as e:
        run.main()
    assert [str(e.value), writes] == ['cancelled', []]


def test_a_cancel_while_rendering_stops_it(runner):
    writes, states, _ = runner
    # Read at the start, then at frames 1 and 2
    states.extend(['queued', 'queued', 'cancelled'])
    with pytest.raises(run.Stopped) as e:
        run.main()
    assert [str(e.value), writes] == ['cancelled', [('jobs/x/progress.json', {'frame': 1})]]


def test_a_failed_render_uploads_nothing(runner):
    writes, _, monkeypatch = runner
    monkeypatch.setenv('MOVIE_URL', 'https://site.test/movie?FAIL')
    with pytest.raises(RuntimeError) as e:
        run.main()
    assert [str(e.value), writes] == ['tk-movie-render exited with 3', [('jobs/x/progress.json', {'frame': 1})]]


# For `run.py` run as the image runs it: a `tk-movie-render` that prints a frame, then waits for SIGTERM and notes it in
# `TERMINATED`, and a `boto3` whose job is in state `JOB_STATE`
SLOW = f'''#!{sys.executable}
import os, signal, sys, time
def stop(*_):
    open(os.environ['TERMINATED'], 'w').write('terminated')
    sys.exit(0)
signal.signal(signal.SIGTERM, stop)
print('frame 1/100', file=sys.stderr, flush=True)
time.sleep(20)
'''
BOTO3 = '''
from io import BytesIO
from json import dumps
from os import environ
from types import SimpleNamespace
def client(name):
    job = lambda **_: {'Body': BytesIO(dumps({'state': environ['JOB_STATE']}).encode())}
    return SimpleNamespace(get_object=job, put_object=lambda **_: None)
'''


@pytest.fixture
def entry(tmp_path):
    """`python3 run.py`, as the image's ENTRYPOINT runs it, with fake renderer and S3; returns its process"""
    bin, site = tmp_path / 'bin', tmp_path / 'site'
    bin.mkdir()
    site.mkdir()
    render = bin / 'tk-movie-render'
    render.write_text(SLOW)
    render.chmod(0o755)
    (site / 'boto3.py').write_text(BOTO3)
    terminated = tmp_path / 'terminated'

    def start(state: str) -> Popen:
        env = {
            **environ,
            'PATH': f"{bin}{pathsep}{environ['PATH']}",
            'PYTHONPATH': str(site),
            'MOVIE_JOB': b64encode(dumps(JOB).encode()).decode(),
            'MOVIE_URL': 'https://site.test/movie',
            'MOVIE_BUCKET': 'b',
            'MOVIE_PREFIX': 'jobs/x/',
            'JOB_STATE': state,
            'TERMINATED': str(terminated),
        }
        return Popen([sys.executable, 'run.py'], cwd=Path(run.__file__).parent, stdout=PIPE, stderr=PIPE, text=True, env=env)

    return start, terminated


def test_sigterm_stops_the_renderer_and_fails_the_job(entry):
    """Batch stops a job (a cancel, or its timeout) with SIGTERM, then SIGKILL 30 s later. In the container `run.py` is
    PID 1, which gets only the signals it handles, so it must handle SIGTERM: stop the renderer, and exit nonzero"""
    start, terminated = entry
    with start('queued') as process:
        assert process.stdout
        first = process.stdout.readline()
        process.send_signal(SIGTERM)
        out, err = process.communicate(timeout=10)
    assert [first, out, err, process.returncode, terminated.read_text() if terminated.exists() else None] == [
        'frame 1/100\n', '', 'stopped: SIGTERM\n', 143, 'terminated',
    ]


def test_a_cancelled_job_fails(entry):
    """A job that stops for a cancel fails, so Batch records it as failed (with the gateway's reason) rather than succeeded"""
    start, terminated = entry
    with start('cancelled') as process:
        out, err = process.communicate(timeout=10)
    assert [out, err, process.returncode, terminated.exists()] == ['', 'stopped: cancelled\n', 143, False]
