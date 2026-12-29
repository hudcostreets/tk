# Hosted movie export: one component, a stack per project

Status: approved by Ryan 2026-12-27; phase 1 built 2026-12-28 (see Phases for what's left). It replaces ops's `specs/movie-service.md`, a single movie service shared by every site, which ops has dropped.

## Why a stack per project

- **No shared state:**
  - each site's jobs and quotas are already in its own D1, through `tk-movie/worker`;
  - finished movies expire from S3;
  - Batch and Lambda keep nothing between jobs.
- **About $0.10 a month idle per copy:**
  - Fargate Spot and Lambda bill only while a movie renders;
  - the gateway's key goes in SSM Parameter Store, whose standard tier is free (a Secrets Manager secret is $0.40 a month);
  - what's left is the image's storage, and none if Batch pulls tk's public image (below).
- **A shared service has costs:**
  - every site would depend on a global deployment it can't see;
  - ctbk's move to `tk-movie/worker` would wait on ops, though ctbk already has a working stack;
  - one site's change (caps, paths) would redeploy every site's service.
- **Its two benefits come other ways:**
  - one image: tk's CI builds it, and projects pin it by digest, as they pin tk's JS;
  - one spend cap: each stack caps its own vCPUs, and ops's account-wide budget alerts are the backstop.

So tk ships the infrastructure as a Pulumi component, and each project runs it in its own stack, beside its own Worker.

## Layout in tk

- **`movie/infra/`**, the Python package `tk-movie-infra` (`pyproject.toml`), Python like ctbk's Pulumi:
  - `tk_movie_infra/__init__.py`: `MovieService`, a `pulumi.ComponentResource`;
  - `tk_movie_infra/gateway/handler.py`: the Lambda, which the component packages as an asset;
  - `tests/test_gateway.py`: ctbk's nine gateway tests, plus tk's signing vectors, the site check, paths, caps and file names;
  - `tests/test_component.py`: the resource graph under Pulumi's mocks: names, the vCPU cap, IAM scopes, and no Secrets Manager.
  - A project pins it in its Pulumi `requirements.txt` as `tk-movie-infra @ git+https://github.com/hudcostreets/tk@<sha>#subdirectory=movie/infra`.
- **`movie/runner/`**, the Batch image:
  - `Dockerfile`: `FROM mcr.microsoft.com/playwright:v<playwright-core's version>-noble`, with ffmpeg, python3 and boto3;
  - `tk-movie` built from this commit's source, so image `<sha8>` holds `tk-movie` at that commit;
  - `run.py`: ctbk's `batch/movies/run.py`, made generic (below), and `test_run.py`, against a stand-in renderer;
  - `smoke.html`: a three-frame movie, which the workflow renders in the image before pushing it.
- **`.github/workflows/ci.yml`** runs `pytest` in `movie/infra` (both packages' tests), beside the JS job.
- **`.github/workflows/movie-runner.yml`:** on pushes that change `movie/runner/`, `js/packages/tk-movie/` or the lockfile, and on dispatch, builds `linux/amd64`, renders `smoke.html` in it (and checks the MP4 with ffprobe), then pushes `ghcr.io/hudcostreets/tk-movie-runner:<sha8>` using `GITHUB_TOKEN`, and prints the digest to pin. No AWS role, and nothing builds the multi-GB image on a laptop. The image must be public for Batch to pull it without credentials, and it is (since 2026-12-28). GHCR packages start private, and the hudcostreets org first had to allow public packages (Settings → Packages → Package creation).

## `MovieService`

```python
from tk_movie_infra import MovieService

movies = MovieService('ctbk-mv',
    site='ctbk', origin='https://ctbk.dev', paths=['/timelapse'],
    image='ghcr.io/hudcostreets/tk-movie-runner@sha256:…',
    secret=config.require_secret('movie_gateway_secret'),
    subnets=BATCH_SUBNETS, security_groups=[BATCH_SG],   # optional
)
pulumi.export('movie_gateway_url', movies.gateway_url)
```

- **Arguments:**
  - `site`, `origin` and `paths`;
  - `caps`, a `MovieCaps`, defaulting to ctbk's: each side ≤ 1920, width × height ≤ 2,073,600, fps ≤ 60, ≤ 120 s, query ≤ 8 KiB, and scale between ¼ and 4 (the page's layout is `width / scale`);
  - `image`;
  - `secret`, an encrypted stack config value;
  - `max_vcpus`, default 4: one 4-vCPU render at a time;
  - `cpu` 4 and `memory` 8192 for the job; `timeout` 2 h;
  - `expire_days`, default 30;
  - `reserved_concurrency` for the gateway, default 2 as ctbk's;
  - `subnets` and `security_groups`. Without them, it uses the default VPC's subnets and makes an egress-only security group.
- **Resources,** each named from the component's name:
  - **S3:** private, with a public access block. It expires objects after `expire_days` and aborts multipart uploads after a day. Keys are `jobs/<id>/{job.json,progress.json,movie.mp4,movie.json}`.
  - **IAM:**
    - an execution role, with the ECS task execution policy;
    - a task role, with S3 Get and Put on `jobs/*`;
    - a gateway role, with:
      - S3 Get and Put on `jobs/*`, plus ListBucket, without which S3 reports a missing key as a 403 (ctbk found this);
      - `batch:SubmitJob` and `TagResource` on the queue and job definition;
      - `DescribeJobs`, `ListJobs` and `TerminateJob`;
      - `ssm:GetParameter` on its parameter. The `aws/ssm` key's policy already allows decrypting through SSM; check that in phase 1.
  - **CloudWatch:** a log group, kept 30 days.
  - **Batch:**
    - a Fargate Spot compute environment at `max_vcpus`;
    - a queue;
    - a job definition: x86_64, a public IP, 1 attempt, and the image.
  - **SSM:** a `SecureString` parameter, standard tier, holding the gateway key. The site's Worker gets the same value as `MOVIE_GATEWAY_SECRET`, through `wrangler secret put`, piped, never in argv.
  - **Lambda:**
    - python3.13, 30 s, 256 MB;
    - a Function URL with `authorization_type: NONE`, since the HMAC is the auth, as in ctbk's;
    - an environment naming the bucket, queue, job definition, parameter, site, origin, paths and caps.
- **Outputs:** `gateway_url`, `bucket`, `queue`, `job_definition` and `parameter_name`.

## The gateway, from ctbk's `batch/movies/gateway.py`

- **Protocol:** tk-movie's, as `gatewayRenderer` and `signGateway` speak it (README, "Hosted export").
  - `x-movie-site` must be the stack's site. The signed message starts with it.
  - The signature is the hex HMAC-SHA256 of `site\ntimestamp\nMETHOD\npath\nbody`, where `path` includes the query, if any, so the file route's `?name=` is signed too.
  - It refuses a timestamp more than 60 s off, and compares in constant time.
  - Test vectors: secret `k`, site `njt`, timestamp `1700000000`, `GET`, empty body, and
    - `/jobs/x` → `9a7e74ea810a7eb5ba6b12c742b289054409b13afbc845d806d6eda57c35dbe5`;
    - `/jobs/x/file?name=Rush+hour%2F2` → `c820b8efdea5b3423e85774fd06972158c57b09e86b4315c4ebee80e4a5e5602`.
- **`POST /jobs`** checks `path` against `paths`, the size against `caps`, that the width and height are even (H.264), that `width / scale` and `height / scale` are whole numbers, and that `frames` ≤ the caps' fps × seconds. A refusal is a 400 with the reason, which `gatewayRenderer` reports as a rejected submission.
  - It builds the URL as `origin + path + '?' + query`. The Worker never sends an origin, so a leaked key renders only that site's pages.
  - It submits Batch job `movie-<id>`, tagged `project=<site>` and `purpose=movie`. The job definition holds the timeout.
- **`GET /jobs/:id/file?name=<file name>`** presigns for 5 minutes, with `attachment; filename="…"; filename*=UTF-8''…`.
  - It cleans the name again.
  - Without one, the name is `<site>-<id>.mp4`.
- **Kept from ctbk:**
  - conditional S3 writes, so a cancel beats a stale writer;
  - the submission lease, with reconciling by job name;
  - cancel tombstones, including a cancel before submission;
  - the completion marker;
  - 120 s for a submission that never landed.
- **The key** comes from SSM once per container, and stays cached.

## The runner, from ctbk's `run.py`

- It runs `tk-movie-render -w W -h H -s SCALE -f FRAMES "$MOVIE_URL" /tmp/movie.mp4`. The gateway passes `MOVIE_URL`, `MOVIE_JOB`, `MOVIE_BUCKET` and `MOVIE_PREFIX`, so the runner builds no URLs.
- It writes progress from the renderer's `frame i/n` lines to `progress.json`, at most every 5 s.
- It checks the cancel tombstone before rendering and at each progress write, and terminates the renderer on a cancel.
- It uploads `movie.mp4`, and `movie.mp4.json` as `movie.json`. Then it writes the completion marker.
- It needs no Cloudflare credentials.

## `tk-movie/worker` changes (done)

- **The download's file name** reaches the gateway:
  - `movieJobs` reads `?name=` on the file route itself (ctbk's File name field; `movieClient`'s `fileUrl(id, download, name)` adds it). The site's `filename(job)` is the default, now without `.mp4`, and `movie-<id>` the last resort. That's simpler for a site than the planned `filename(job, request)`.
  - `movieFileName` (exported; ctbk's rules) cleans it, and `renderer.file(id, request, name)` gets the clean name.
  - `gatewayRenderer` sends it as `?name=`, and signs the path with its query.
  - Before, the name was set only on the Worker's 302 response, where it did nothing: the browser saves the presigned URL's response, which named it.
- **`content-disposition`** gets `filename*` beside `filename`: `movieDisposition`, exported, is ctbk's.

## Phases

1. **Code, no apply** (built 2026-12-28):
   - the package with its tests, the runner, and the image workflow;
   - `pulumi preview` of an example stack against the HCCS account, shown to Ryan: 22 resources to create (the stack, the component and its 20), with the default VPC's subnets and a new egress-only group, and no Secrets Manager secret;
   - the worker changes, with a dist pin.
   - The `aws/ssm` key's policy allows `kms:Decrypt` through SSM to every principal in the account (`kms:ViaService` `ssm.us-east-1.amazonaws.com`), so `ssm:GetParameter` is all the gateway needs.
   - The image's smoke render found two `tk-movie-render` bugs, both fixed in `encode`, with tests. First, ffmpeg guessed its input's format from the pipe's first 2KB, which fails when that holds several small JPEGs (the smoke page's solid colors; a real page's frames are tens of KB), so it's now told `mjpeg`. Second, when ffmpeg exited early the render waited forever: Node destroys a child's stdin on exit, and a later write neither errors nor drains. The first run hung 2½ hours before it was cancelled; the workflow now has timeouts (5 minutes for the render, 30 for the job).
   - **Moved to phase 2:** the GHCR-vs-ECR start time. Batch keeps no ctbk movie jobs from its last renders, so there's no ECR timing to compare yet. ctbk's ECR image is 1.48 GB compressed. During ctbk's switch-over, run one render on each queue and compare `startedAt - createdAt`. If the GHCR pull adds much to a render, `MovieService` gets an optional ECR repository, and the project's CI copies the image into it (`crane copy`). Measured by ctbk on 2026-12-29, on 4 vCPU / 8 GB Fargate Spot (platform 1.4.0), from ECS's task times:

     | Image | Size | Pull | Created → started |
     |---|---|---|---|
     | ctbk's ECR image, 1 job | 1.48 GB | 42.9 s (about 35 MB/s) | 78.6 s |
     | `tk-movie-runner` on GHCR, 3 jobs | 1.04 GB | 19.6, 23.5, 25.5 s (41–53 MB/s) | 44.7, 58.4, 51.9 s |

     GHCR was no slower per MB, and the smaller image started faster. With one ECR sample of a different image, this isn't a registry benchmark. But nothing argues for an ECR option, so `MovieService` has none.
2. **ctbk** (its spec, `specs/tk-movie.md` Part 4): a `MovieService` beside its live movie stack, then its Worker on `tk-movie/worker`, then the old resources retired. Each apply needs Ryan's OK. The `MovieService` is applied (2026-12-28: 20 resources created), and the preview Worker is on `tk-movie/worker`. An end-to-end export passes on runner `22c2a63d`: a render with a named download, another user's 404, and a cancel mid-render. The cancel showed two runner bugs, both fixed with tests: a cancelled job ended SUCCEEDED in Batch, and `run.py`, PID 1 in the container, ignored Batch's SIGTERM, so a stop waited for the SIGKILL 30 s later. It now handles SIGTERM, stops the renderer, and exits 143 on any stop, so Batch records a failure with its reason.
   - ctbk is on runner `bad7674e` (applied 2026-12-29, ctbk `f6a8975f`). A cancel at frame 46 of 600 (job `7067ce67`) ends FAILED in Batch, with "Cancelled by movie owner", exit 143, in one attempt. A normal render still completes.
   - Left over: that cancelled task took about 11 s to stop after the runner exited. Its log's `stopped: SIGTERM` came 0.2 s after the last frame, but ECS's `executionStoppedAt` came 11.1 s after that. A normal job's comes 0.2 s after its last line. The cause is unknown. It could be Python's shutdown; or the render's leftovers, such as the ffmpeg that `encode` kills without waiting on, or Chromium after Playwright's own SIGTERM handler closes it; or ECS's stop itself. It costs about 11 s of Spot time per cancel, and nobody waits on it, since the gateway answers `cancelled` at once. Not pursued. The cheapest probe needs no new image: a job on the queue whose command is overridden to sleep and exit on SIGTERM, terminated. If its stop also takes about 11 s, the delay is ECS's.
   - Still to come, on ctbk's schedule: moving hosted export from the preview Worker to ctbk.dev, once ctbk has a signup provider, and retiring its old movie stack, ECR repository included.
3. **njt** (a spec from tk, when it wants hosted export): its own Pulumi project with a `MovieService`, and its Worker's routes.

## Acceptance

- `pytest movie/infra` passes, the vector included.
- The image workflow publishes `tk-movie-runner:<sha8>`, and `tk-movie-render --help` runs in it.
- An example stack's `pulumi preview` lists only the component's resources, with no Secrets Manager secret.
- After ctbk's Part 4, a signed-in export on `ctbk-movies-preview` renders, and downloads under its chosen name. Cancel works, and another visitor's job is a 404.
