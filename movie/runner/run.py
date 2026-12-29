"""A Batch job of a site's `MovieService`: render the page with `tk-movie-render`, and upload the MP4 to the job's S3
prefix. From ctbk's `batch/movies/run.py`.

The gateway passes `MOVIE_JOB` (the job, base64 JSON), `MOVIE_URL` (the page), `MOVIE_BUCKET` and `MOVIE_PREFIX`
(`jobs/<id>/`). Progress goes to `progress.json` at most every 5 s, from the renderer's `frame i/n` lines; a cancel (the
gateway's `job.json` says `cancelled`) stops the renderer at the next one. Done: `movie.mp4`, `movie.json` (the
renderer's plan), then `progress.json` with `complete`, which the gateway trusts after Batch forgets the job.

A stop, by a cancel or Batch's SIGTERM (its terminate, or the job's timeout), stops the renderer and exits 143, so Batch
records the job as failed, with its reason.
"""
from base64 import b64decode
from json import dumps, loads
from os import environ
from pathlib import Path
from re import search
from signal import SIGTERM, signal
from subprocess import PIPE, STDOUT, Popen, TimeoutExpired
from sys import stderr
from tempfile import TemporaryDirectory
from time import monotonic

import boto3

RENDER = ['tk-movie-render']
PROGRESS_EVERY = 5


class Stopped(Exception):
    """A cancel, or Batch's SIGTERM"""


def stop(signum, frame) -> None:
    raise Stopped('SIGTERM')


def main() -> None:
    job = loads(b64decode(environ['MOVIE_JOB']))
    bucket, prefix = environ['MOVIE_BUCKET'], environ['MOVIE_PREFIX']
    s3 = boto3.client('s3')

    def put(name: str, value: dict) -> None:
        s3.put_object(Bucket=bucket, Key=prefix + name, Body=dumps(value).encode(), ContentType='application/json')

    def cancelled() -> bool:
        return loads(s3.get_object(Bucket=bucket, Key=prefix + 'job.json')['Body'].read())['state'] == 'cancelled'

    if cancelled():
        raise Stopped('cancelled')
    with TemporaryDirectory() as tmp:
        output = Path(tmp) / 'movie.mp4'
        args = [*RENDER, '-w', str(job['width']), '-h', str(job['height']), '-s', str(job['scale']), '-f', str(job['frames']), environ['MOVIE_URL'], str(output)]
        last = monotonic()
        with Popen(args, stdout=PIPE, stderr=STDOUT, text=True, bufsize=1) as process:
            try:
                assert process.stdout
                for line in process.stdout:
                    print(line, end='', flush=True)
                    match = search(r'^frame (\d+)/(\d+)$', line.strip())
                    if match and monotonic() - last >= PROGRESS_EVERY:
                        if cancelled():
                            raise Stopped('cancelled')
                        put('progress.json', {'frame': int(match[1])})
                        last = monotonic()
            except Stopped:
                # Well inside the 30 s Batch allows between its SIGTERM and SIGKILL
                process.terminate()
                try:
                    process.wait(timeout=10)
                except TimeoutExpired:
                    process.kill()
                raise
            code = process.wait()
        if code:
            raise RuntimeError(f'tk-movie-render exited with {code}')
        if cancelled():
            raise Stopped('cancelled')
        s3.upload_file(str(output), bucket, prefix + 'movie.mp4', ExtraArgs={'ContentType': 'video/mp4'})
        s3.upload_file(f'{output}.json', bucket, prefix + 'movie.json', ExtraArgs={'ContentType': 'application/json'})
    put('progress.json', {'frame': job['frames'], 'complete': True})


def cli() -> None:
    # As the container's PID 1, it gets only the signals it handles: without this, Batch's stop waits for its SIGKILL
    signal(SIGTERM, stop)
    try:
        main()
    except Stopped as e:
        print(f'stopped: {e}', file=stderr, flush=True)
        raise SystemExit(128 + SIGTERM)


if __name__ == '__main__':
    cli()
