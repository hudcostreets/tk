# `tk-movie`

Videos of a map page. A page in movie mode offers one contract, `window.__movie`, and it can be exported three ways:

- **In the visitor's browser** (`tk-movie/record`): seek, paint and encode each frame with WebCodecs into an MP4. No server.
- **With Playwright and ffmpeg** (`tk-movie-render`): on a developer's machine, or in a container.
- **Hosted** (`tk-movie/worker`): signed-in visitors queue a movie from the site's Worker. The site's own movie stack (an AWS Batch queue behind a signed gateway, from tk's `MovieService` component; see [`specs/movie-infra.md`]) runs `tk-movie-render`, and the visitor downloads the movie privately.

Each way gives the same frames from the same URL.

- [The page contract](#the-page-contract)
- [Recording in the browser](#recording-in-the-browser-tk-movierecord)
- [`tk-movie-render`](#tk-movie-render)
- [Hosted export](#hosted-export-tk-movieworker)

## The page contract

```ts
window.__movie = {
  frames: number,                // how many frames the movie has
  fps: number,
  seek(i): Promise<void>,        // shows frame i; resolves once it's fully drawn
  draw?(ctx): void,              // paints the frame shown, for recording in the browser
}
```

In React, `useMoviePage(page | null)` (from `tk-movie/react`) puts it there. Elsewhere, `exposeMovie(page)` does, and returns a function that takes it off.

- **The page owns the plan.** It reads the range, length and fps from its own URL, e.g. ctbk's `clip=FROM-TO&mlen=30&cfps=30`. A URL is then the whole movie: the server queue stores it, and any exporter gets the same frames from it.
- **Expose it once the plan is final.** Exporters read `frames` and `fps` once, before recording. ctbk's `len` sets the speed only after a data load, so its page, exposed at mount, said 5,400 frames and then 1,800. Pass `null` to `useMoviePage` until both are final. `tk-movie-render` reads them again after seeking frame 0, and fails if they changed.
- **`seek(i)` takes a frame index.** A page that seeks by time (tk-replay's `useMovieSeek`) maps `i` with `movieTimes(from, to, seconds, fps)`, which gives one moment per frame from `from`, as njt's `movie.mjs` does. `seek` resolves once the frame is fully drawn: its data, deck's layers, and the map's tiles.
- **`draw(ctx)`** paints the frame shown onto a 2D context the video's size. A screenshot sees the page's HTML (the clock, key and map credits), but a canvas recording doesn't.
  - `paintDom(ctx, root)` paints an element's subtree where the browser laid it out:
    - canvases;
    - backgrounds, with their corner radius, and linear gradients (a color key);
    - text, word by word. A canvas can't use a font's tabular figures, so text with `tabular-nums` goes character by character, each centered in the cell the layout gave it, as fonts center a tabular 1;
    - inline SVG (a sparkline, a clock face): shapes with their fill, stroke, caps, joins and dashes, non-scaling strokes, and `<text>` at its `x` and `y` with its anchor and baseline;
    - opacity, multiplied down the tree.

    It skips borders, shadows, images, filters, transforms on HTML, z-index (it paints in document order), radial gradients, and SVG's `<use>`, `<image>`, gradients, clip paths and `<tspan>` positions. It's njt's, with ctbk's SVG, gradients and opacity. On the demo's movie page, its frames differ from screenshots by anti-aliasing.
  - `drawCanvases(ctx, [mapCanvas, deckCanvas])` draws canvases alone, each over the whole frame.
  - Draw after a seek: deck's canvas is 300×150 until its first draw.
- **Pixels.** A WebGL canvas keeps its pixels for `drawImage` only with `preserveDrawingBuffer`. Deck's does by default (luma.gl). MapLibre's needs `canvasContextAttributes: { preserveDrawingBuffer: true }`, in movie mode at least.
- **Exporters differ in what they see.** A screenshot (`tk-movie-render`) shows everything the page shows; `draw` shows only what it paints. So check a page's movie mode in both.
  - **Behind the root:** `paintDom` paints `root` and what's in it, not the body's background behind it. Give `root` a background, or that part of the frame is black.
  - **Backdrop filters:** a canvas can't blur what's behind a box. Turn `backdrop-filter` off in movie mode, so that frames match screenshots: ctbk's `.movieHeader { backdrop-filter: none }`.
  - **Hidden controls:** a rule that hides a map control in movie mode can lose to the map library's own, more specific rule. njt's `.movie .maplibregl-ctrl-attrib-button { display: none }` lost to MapLibre's `.maplibregl-ctrl-attrib.maplibregl-compact .maplibregl-ctrl-attrib-button`. The (i) then covered "OpenStreetMap" in screenshots, while `paintDom`, which skips background images, drew frames without it. Match the library's selector, or turn the control off in movie mode (MapLibre's `attributionControl: { compact: false }`).
- **`px`:** in movie mode, a page should take its canvases' pixel ratio from `px` (MapLibre's `pixelRatio`, deck's `useDevicePixels`), so an iframe recording gets canvases at exactly the video's size on any screen.

## Recording in the browser (`tk-movie/record`)

`tk-movie/record` is its own entry point, so pages load [mediabunny], the muxer, only when someone records.

```ts
const { recordPage, saveMovie } = await import('tk-movie/record')
// A visible iframe of the page in movie mode at the video's size over a scale, its canvases at `px` = that scale
const video = await recordPage(iframe.contentWindow.__movie, {
  width: 1080, height: 1080,
  onProgress: (done, total) => setProgress(done / total),
  signal: abort.signal,
})
saveMovie(video, 'rush-hour')    // or show `video.blob` in a <video> first
```

- **The iframe:** show it scaled down (`transform: scale(…)` leaves its layout and canvases alone), and keep it visible. A hidden iframe's animation frames may be throttled, and then every seek stalls.
- **The output:** an MP4 (H.264) where the browser encodes it, else a WebM (VP9, AV1 or VP8).
- **A preview:** a `<video>` of `URL.createObjectURL(video.blob)` has its own Download, which names the file after the object URL (`<uuid>.mp4`), as ctbk found. Give it `controlsList="nodownload"`, and save with `saveMovie` or a link with a `download` name.
- **`canRecord(width, height)`** says whether this browser can encode that size, to show a Record button only where it works.
- **`recordMovie({ times, seek, draw, width, height, fps, … })`** is the general form: any list of seek targets, and a `draw(ctx, t, frame)` of your own.
- **Speed:** the demo's movie page records 150 frames at 1280×720 in under 4 s in Chrome.
- **Size:** `quality` is `'high'` by default. The browser's encoder takes more bytes than x264 for the same frames: on ctbk's page, 60 frames at 480×600 came to 3.4 MB, and `tk-movie-render`'s x264 (CRF 20) to 1.9 MB. Where the encoder works by bitrate, `'medium'` is about half the bitrate of `'high'`.

## `tk-movie-render`

```sh
tk-movie-render [-w 1080] [-h 1080] [-s SCALE] [-f FRAMES] [-g] [-c CHANNEL] [-t TIMEOUT_MS] URL OUT.mp4|DIR
```

`--help` lists the options. It opens the page at `w/s × h/s` CSS pixels, with `deviceScaleFactor: s`, and waits for `window.__movie`. Then, for each frame, it seeks and screenshots. The JPEGs go to ffmpeg (libx264, CRF 20, yuv420p, faststart), converted from the JPEGs' full range to the usual limited range, which players expect; given a directory instead, it writes PNGs (`0000.png`, …), which are byte for byte the same from run to run, for comparing two builds.

- **Progress:** it prints `frame i/n` to stderr, and writes the plan to `OUT.mp4.json` (or `DIR/movie.json`).
- **`-f`:** the frames the page should have; anything else is an error.
- **GL:** by default it uses SwiftShader (WebGL on the CPU), as a container without a GPU must. `-g` uses the machine's GL.
- **Browser:** `-c chrome` uses an installed Chrome instead of Playwright's Chromium.
- **Needs:** `playwright-core` (a peer dependency) and ffmpeg on `PATH`.
- **From code:** `renderMovie(options)` from `tk-movie/render`.

## Hosted export (`tk-movie/worker`)

In the site's Worker:

```ts
import { d1MovieStore, gatewayRenderer, movieJobs } from 'tk-movie/worker'

const route = movieJobs({
  identify: async req => { const a = await gate.authenticate(req); return a ? { email: a.email, admin: a.admin } : null },
  validate: input => ({ path: '/timelapse', ...checkQuery(input) }),   // the site's allowed params with movie mode's, size, length
  store: d1MovieStore(env.DB),                                          // MOVIE_SCHEMA, as a migration
  renderer: gatewayRenderer({ endpoint: env.MOVIE_GATEWAY_URL, site: 'ctbk', secret: env.MOVIE_GATEWAY_SECRET }),
  signInUrl: '/signin',
  filename: job => `ctbk-${job.id}`,                                    // when the visitor names none
})
return await route(request) ?? env.ASSETS.fetch(request)
```

- **The page's URL** is `origin + path + '?' + query`, exactly as `validate` returns them: nothing adds movie mode. So `query` must carry the page's movie-mode params (ctbk's `mv=1`), or the page never exposes `__movie`, and the job fails when `tk-movie-render`'s 2-minute load timeout runs out (found by ctbk).
- **`frames`:** if `validate` returns none, it's `movieFrames(seconds, fps)`, which is `round(seconds × fps)`. A page that counts its frames another way should return its own count, since `tk-movie-render -f` fails a job whose page disagrees. ctbk's page makes `ceil(bins / step)`: 211 frames for 60 bins at `mlen=7.01`, where `round(7.01 × 30)` is 210 (found by ctbk).
- **Routes:** under `/__movies/`: `capabilities`, `POST jobs`, `GET` and `DELETE jobs/<id>`, and `GET jobs/<id>/file`, which redirects to a signed S3 link that lasts 5 minutes.
- **The download's name:** `?name=` on the file route (`fileUrl(id, true, name)`), else the site's `filename(job)`, else `movie-<id>`. `movieFileName` cleans it (no path separators, reserved characters or controls, ≤ 120 characters), and `movieDisposition` sends it as `filename*` too, so accents survive. The renderer gets the cleaned name: the gateway signs the S3 link to download under it, since a browser names a file after the response it saves, not the redirect before it.
- **Ownership:** visitors are identified before any job is looked up. They see only their own jobs; another visitor's job gets the same 404 as a missing one, and admins see all. Changes must come from the same origin.
- **Quotas** (`MOVIE_LIMITS`): 2 active jobs per visitor, 5 a day per visitor, and 20 active for the site. They're checked in the same statement as the insert, so two requests at once can't both get through. Finished jobs give back their place even when no tab is polling them.
- **Submissions that may have gone through** (a timeout, say) stay pollable for 2 minutes before they count as lost. A submission the renderer turned down fails at once.
- **The page:** `movieClient()` from `tk-movie` calls these routes, and `useMovieJob(client, id)` from `tk-movie/react` polls a job until it ends.
- **The gateway protocol** (`signGateway`): each call carries `x-movie-site`, `x-movie-timestamp`, and `x-movie-signature`, a hex HMAC-SHA256 under the site's secret of `site\ntimestamp\nMETHOD\npath\nbody`, where `path` includes the query, if any. The gateway builds the page's URL from the site's configured origin and allowed paths, so a leaked secret can render only that site's pages.
- **The gateway** is tk's: [`movie/infra`], a Pulumi component (`MovieService`) that each site runs in its own stack, with the runner image tk's CI builds ([`movie/runner`]).

## Where it came from

The hosted job API is ctbk's (`www/server/movie-jobs.ts`, `movie-store.ts`, `batch-renderer.ts`), generalized for any site. `tk-movie-render` is njt's `scripts/movie.mjs` with ctbk's SwiftShader setup. `paintDom` is njt's, with ctbk's SVG, gradients and opacity (`www/src/lib/paintPage.ts`). See [`specs/movies.md`](../../../specs/movies.md).

[`specs/movie-infra.md`]: ../../../specs/movie-infra.md
[`movie/infra`]: ../../../movie/infra
[`movie/runner`]: ../../../movie/runner
[mediabunny]: https://mediabunny.dev
