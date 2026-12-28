# Movies: one page contract, three ways to export

Status: approved by Ryan 2026-12-27 ("Yes to all, go"). tk builds `tk-movie`; ctbk and njt adopt after. The hosted service was first planned as one shared stack in ops; Ryan then chose a stack per project, from a component in tk ([`movie-infra.md`](movie-infra.md)).

## Why

HCCS sites make videos of their maps in three ways today.
- **njt's `scripts/movie.mjs`:** Playwright and ffmpeg on Ryan's machine.
- **ctbk's local export:** Movie Studio queues a job to a Vite middleware on localhost, which runs Playwright and ffmpeg.
- **ctbk's hosted export:** a Worker with sign-in and D1 quotas, a signed Lambda gateway, an AWS Batch Fargate Spot renderer, and private S3. It's deployed to `ctbk-movies-preview` only, and waits on a Google OAuth client for sign-in.

`tk-replay/record` (tk `51eb914`) added a fourth: recording in the visitor's browser with WebCodecs.

Ryan wants the hosted export kept, and shared by every site, IaC included. Each exporter today speaks its site's own page API: ctbk's `window.__tl` (frame index, with the plan from the URL) and njt's `window.__replay` (seconds, with the plan from the caller). Factoring starts with one page contract.

## The page contract

A page in movie mode puts this on `window`:

```ts
window.__movie = {
  frames: number,                          // how many frames the movie has
  fps: number,
  seek(i: number): Promise<void>,          // shows frame i; resolves once it's fully drawn (data, deck, map tiles)
  draw?(ctx): void,                        // paints the frame shown onto a 2D context of the video's size
}
```

- **The page owns the plan.** It reads the range, length and fps from its own URL; ctbk's names are `clip`, `mlen` and `cfps`. A URL is then the whole, immutable description of a movie: the same URL gives the same frames from every exporter. That's ctbk's model, and njt moves to it.
- **`seek(i)` takes a frame index**, not a time. A time-based page maps it: `seek: i => movieSeek(times[i])`, with `times = movieTimes(from, to, seconds, fps)`.
- **`draw(ctx)` is only for recording in the browser.** A screenshot sees the page's HTML (clock, key, header, credits). A canvas recording doesn't, so the page draws those itself. Server renders ignore it.
- **Pixel ratio:** in-browser recording loads the page in an iframe at the video's size divided by a scale. A page honors `px` (its canvases' pixel ratio) in movie mode, so its canvases come out at exactly the video's size on any screen. Screenshot renders set `deviceScaleFactor` instead.
- **Readiness:** an exporter waits for `window.__movie` to exist, then seeks. ctbk's `data-tl-frame` stays for its own tests.

## `tk-movie` (new package)

- **`tk-movie`:** the contract's types (`MoviePage`), `exposeMovie(page)` (sets `window.__movie`, returns a cleanup), `movieFrames(seconds, fps)`, the job types (`MovieJob`, `MovieRequest`, `MovieCapabilities`), and a fetch client for the job API (`movieClient(base)`).
- **`tk-movie/react`:** `useMoviePage(page | null)` and `useMovieJob(client, id)`, which polls a job until it ends.
- **`tk-movie/record`:** in-browser recording, moved from `tk-replay/record`. The API is unchanged (`recordMovie`, `canRecord`, `drawCanvases`, `saveMovie`), plus `recordPage(page, options)` for a `MoviePage`. mediabunny moves with it, so tk-replay no longer installs it. tk-replay keeps `movieTimes` and `useMovieSeek`.
- **`tk-movie/worker`:** the hosted job API for a site's Worker, from ctbk's `movie-jobs.ts`, `movie-store.ts` and `batch-renderer.ts`.
  - `movieJobs({ identify, validate, store, renderer, audit, signInUrl, limits, filename })`. It serves `/__movies/capabilities`, `POST /__movies/jobs`, `GET` and `DELETE /__movies/jobs/:id`, and `/__movies/jobs/:id/file`.
  - The site supplies `validate` (its allowed params, giving `{ path, query, width, height, scale, fps, seconds }`) and `identify` (its sign-in).
  - `d1MovieStore(db)` with `MOVIE_SCHEMA`; quotas are checked atomically, as ctbk's are.
  - `gatewayRenderer({ endpoint, site, secret })` signs calls to the site's gateway (tk's `MovieService`), passing the download's name, which the gateway's S3 link sets.
- **`tk-movie-render`** (a bin): the generic renderer, for local use and for the Batch image.
  - Usage: `tk-movie-render [-w 1080] [-h 1080] [-s SCALE] [-f FRAMES] URL OUT.mp4|DIR`.
  - It opens the page at `w/s × h/s` with `deviceScaleFactor: s`, waits for `window.__movie`, checks `frames` against `-f` if given, then seeks and screenshots each frame.
  - It pipes JPEGs to ffmpeg (libx264, CRF 20, yuv420p, faststart), as njt's `movie.mjs` does, or writes PNGs into a directory for byte-for-byte comparisons. ctbk found the MP4s came out full range (yuvj420p), carried through from Chrome's JPEGs; ffmpeg now converts them to limited range.
  - It prints `frame i/n` lines, which the Batch runner reads for progress, and writes `OUT.json` with the plan.
  - It uses SwiftShader (CPU) WebGL by default, as ctbk's renderer does on Fargate; `--gpu` uses the machine's GL.
  - `playwright-core` is a peer dependency; ffmpeg must be on `PATH`.

## The gateway protocol (tk's client, each project's Lambda)

- **Signing:** each call has `x-movie-site: <site>`, `x-movie-timestamp: <unix s>` and `x-movie-signature`. The signature is the hex HMAC-SHA256, under that site's secret, of `<site>\n<timestamp>\n<METHOD>\n<path>\n<body>`. Requests older than 60 s are refused.
- **`POST /jobs`** takes `{ id, path, query, width, height, scale, fps, frames, seconds }`.
  - The gateway accepts `path` only from the site's allowlist.
  - It builds the URL from the site's configured origin. The Worker never sends an origin, so a leaked secret renders only that site's own pages.
  - It submits Batch job `movie-<site>-<id>` and returns `{ id }`.
- **`GET /jobs/:id`** and **`DELETE /jobs/:id`** return `{ state, frame, error? }`.
- **`GET /jobs/:id/file`** returns `{ url }`: a presigned S3 URL, good for 5 minutes, with the file name `<site>-<id>.mp4`.
- **404** means there's no submission record. ctbk's recovery semantics carry over: deterministic job names, S3 submission leases, conditional writes, cancel tombstones and completion markers.
- **Objects:** `s3://<bucket>/<site>/jobs/<id>/`.

## The service: a stack per project

Each project runs tk's `MovieService` Pulumi component in its own stack: a Fargate Spot queue capped in vCPUs, a job definition, a gateway Lambda, a private bucket with 30-day expiry, a log group, and its key in SSM Parameter Store. Quotas and job records stay in the site's own D1, through `tk-movie/worker`. tk's CI builds the one runner image (a Playwright base, ffmpeg, `tk-movie` and ctbk's `run.py` made generic), and projects pin it by digest. See [`movie-infra.md`](movie-infra.md), which says why nothing here is shared.

## Order

1. tk: `tk-movie`, with the recorder moved out of tk-replay, the worker module, the render CLI, the demo's movie page, and tests. Tell njt the pin. **Done.**
   - Checked: the CLI rendered the demo's movie page to a 3.000 s, 1280×720 H.264 MP4 (90 frames, 15 s, system Chrome through `-c chrome`, SwiftShader). Its PNG frames came out byte-identical across two runs, and a frame-count mismatch exits 1.
   - In Chrome, `recordPage` recorded the same page from a visible iframe at `px=2`: 5 s at 1280×720, 150 frames in 3.6 s. `paintDom` drew the clock box and text.
   - njt's `paintDom` came with it, at njt's suggestion.
   - ctbk's `paintPage` (inline SVG, linear gradients, opacity) then replaced its body, with tabular numbers placed character by character, each centered in its cell (njt saw a gap after a left-aligned 1). On the demo's movie page at frame 75, its clock box went from 3,224 pixels off a screenshot (a channel off by more than 32) to 206, and its SVG dial and gradient key from 440 and 796 to 0.
2. tk: the `MovieService` component, the gateway, the runner image ([`movie-infra.md`](movie-infra.md)).
3. ctbk: Parts 1–3 of its spec are done (`__movie`, export in the browser, local export on `tk-movie-render`). Part 4 puts a `MovieService` in its own stack and moves its Worker to `tk-movie/worker`, with Ryan's OK on each apply.
4. njt: the contract in movie mode and in-browser recording are done. Hosted export, its own `MovieService` stack, when it wants it.
