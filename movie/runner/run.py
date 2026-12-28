"""A Batch job of a site's `MovieService`: render the page with `tk-movie-render`, and upload the MP4 to the job's S3
prefix. From ctbk's `batch/movies/run.py`.

The gateway passes `MOVIE_JOB` (the job, base64 JSON), `MOVIE_URL` (the page), `MOVIE_BUCKET` and `MOVIE_PREFIX`
(`jobs/<id>/`). Progress goes to `progress.json` at most every 5 s, from the renderer's `frame i/n` lines; a cancel (the
gateway's `job.json` says `cancelled`) stops the renderer at the next one. Done: `movie.mp4`, `movie.json` (the
renderer's plan), then `progress.json` with `complete`, which the gateway trusts after Batch forgets the job.
"""
from base64 import b64decode
from json import dumps, loads
from os import environ
from pathlib import Path
from re import search
from subprocess import PIPE, STDOUT, Popen
from tempfile import TemporaryDirectory
from time import monotonic

import boto3

RENDER = ['tk-movie-render']
PROGRESS_EVERY = 5


def main() -> None:
    job = loads(b64decode(environ['MOVIE_JOB']))
    bucket, prefix = environ['MOVIE_BUCKET'], environ['MOVIE_PREFIX']
    s3 = boto3.client('s3')

    def put(name: str, value: dict) -> None:
        s3.put_object(Bucket=bucket, Key=prefix + name, Body=dumps(value).encode(), ContentType='application/json')

    def cancelled() -> bool:
        return loads(s3.get_object(Bucket=bucket, Key=prefix + 'job.json')['Body'].read())['state'] == 'cancelled'

    if cancelled():
        return
    with TemporaryDirectory() as tmp:
        output = Path(tmp) / 'movie.mp4'
        args = [*RENDER, '-w', str(job['width']), '-h', str(job['height']), '-s', str(job['scale']), '-f', str(job['frames']), environ['MOVIE_URL'], str(output)]
        last = monotonic()
        with Popen(args, stdout=PIPE, stderr=STDOUT, text=True, bufsize=1) as process:
            assert process.stdout
            for line in process.stdout:
                print(line, end='', flush=True)
                match = search(r'^frame (\d+)/(\d+)$', line.strip())
                if match and monotonic() - last >= PROGRESS_EVERY:
                    if cancelled():
                        process.terminate()
                        process.wait(timeout=30)
                        return
                    put('progress.json', {'frame': int(match[1])})
                    last = monotonic()
            code = process.wait()
        if code:
            raise RuntimeError(f'tk-movie-render exited with {code}')
        if cancelled():
            return
        s3.upload_file(str(output), bucket, prefix + 'movie.mp4', ExtraArgs={'ContentType': 'video/mp4'})
        s3.upload_file(f'{output}.json', bucket, prefix + 'movie.json', ExtraArgs={'ContentType': 'application/json'})
    put('progress.json', {'frame': job['frames'], 'complete': True})


if __name__ == '__main__':
    main()
