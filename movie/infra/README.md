# tk-movie-infra

Hosted movie export for one site, as a Pulumi component that runs in the site's own stack. It's the server side of [`tk-movie/worker`]: the site's Worker keeps jobs and quotas in its D1, and calls this stack's gateway to render, poll, cancel and download.

- **S3:** a private bucket for `jobs/<id>/{job.json,progress.json,movie.mp4,movie.json}`, which expire after `expire_days`.
- **Batch:** a Fargate Spot queue capped at `max_vcpus`, running tk's runner image ([`movie/runner`]), which renders with `tk-movie-render` and uploads the MP4.
- **The gateway:** a Lambda with a Function URL, which checks each call's HMAC with the site's key (kept in SSM Parameter Store, standard tier: free), the page's path against `paths`, and the size against `caps`. It builds the page's URL from `origin`, so a leaked key renders only that site's pages.

Idle, a copy costs about nothing: Batch and Lambda bill only while a movie renders, and the image is pulled from GHCR. Why each site runs its own, rather than sharing one: tk's [`specs/movie-infra.md`].

## Use

In the project's Pulumi `requirements.txt`:

```
tk-movie-infra @ git+https://github.com/hudcostreets/tk@<sha>#subdirectory=movie/infra
```

```python
import pulumi
from tk_movie_infra import MovieService

config = pulumi.Config()
movies = MovieService('ctbk-mv',
    site='ctbk', origin='https://ctbk.dev', paths=['/timelapse'],
    image='ghcr.io/hudcostreets/tk-movie-runner@sha256:…',
    secret=config.require_secret('movie_gateway_secret'),
)
pulumi.export('movie_gateway_url', movies.gateway_url)
```

The site's Worker then uses `gatewayRenderer({ endpoint: <movie_gateway_url>, site: 'ctbk', secret: env.MOVIE_GATEWAY_SECRET })`, with the same key put by `wrangler secret put MOVIE_GATEWAY_SECRET`, piped, never in argv.

**Arguments:**
- `site`: the name the Worker signs as (`x-movie-site`); also the `project` tag on every resource and job.
- `origin` (`https://host`) and `paths`: the pages it will render.
- `image`: tk's runner, `ghcr.io/hudcostreets/tk-movie-runner:<sha8>` or, better, `@sha256:<digest>`.
- `secret`: the gateway's key, an encrypted stack config value (`pulumi config set --secret`).
- `caps`: a `MovieCaps`; ctbk's limits by default: each side ≤ 1920 px, ≤ 1920 × 1080 px in all, ≤ 60 fps, ≤ 120 s, scale between ¼ and 4, query ≤ 8 KiB.
- `max_vcpus` (4), `cpu` (4) and `memory` (8192 MiB): by default, one render at a time.
- `timeout` (2 h), `expire_days` (30), `reserved_concurrency` (2, for the gateway).
- `subnets` and `security_groups`: where jobs run. Without them, the default VPC's subnets, and a new egress-only group.

**Outputs:** `gateway_url`, `bucket`, `queue`, `job_definition` and `parameter_name`.

## The gateway's protocol

`tk-movie/worker`'s `signGateway` and `gatewayRenderer` speak it:
- Headers `x-movie-site`, `x-movie-timestamp` (Unix seconds, within 60 s) and `x-movie-signature`: the hex HMAC-SHA256 of `site\ntimestamp\nMETHOD\npath?query\nbody`, with `?query` only when there is one.
- `POST /jobs` with `{id, path, query, width, height, scale, fps, frames, seconds}` queues Batch job `movie-<id>`. 202 when queued, 200 when it already was, 400 with the reason for anything out of bounds.
- `GET /jobs/<id>`: `{state, frame, error?}`. `DELETE /jobs/<id>` cancels, even before the job arrives.
- `GET /jobs/<id>/file?name=<name>`: `{url}`, an S3 link good for 5 minutes, which downloads as `<name>.mp4` (default `<site>-<id>.mp4`).

## Develop

```bash
cd movie/infra
uv sync --extra test
pytest    # this package's tests, and the runner's
```

[`tk-movie/worker`]: ../../js/packages/tk-movie/README.md
[`movie/runner`]: ../runner
[`specs/movie-infra.md`]: ../../specs/movie-infra.md
