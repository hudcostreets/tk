# `tk-movie`

Videos of a map page. A page in movie mode offers one contract, `window.__movie`, and it can be exported three ways:

- **In the visitor's browser** (`tk-movie/record`): seek, paint and encode each frame with WebCodecs into an MP4. No server.
- **With Playwright and ffmpeg** (`tk-movie-render`): on a developer's machine, or in a container.
- **Hosted** (`tk-movie/worker`): signed-in visitors queue a movie from the site's Worker. The shared HCCS movie service (an AWS Batch queue behind a signed gateway, in the [ops] repo) runs `tk-movie-render`, and the visitor downloads the movie privately.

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
- **`seek(i)` takes a frame index.** A page that seeks by time (tk-replay's `useMovieSeek`) maps `i` with `movieTimes(from, to, seconds, fps)`, which gives one moment per frame from `from`, as njt's `movie.mjs` does. `seek` resolves once the frame is fully drawn: its data, deck's layers, and the map's tiles.
- **`draw(ctx)`** paints the frame shown onto a 2D context the video's size. A screenshot sees the page's HTML (the clock, key and map credits), but a canvas recording doesn't.
  - `paintDom(ctx, root)` paints an element's subtree where the browser laid it out: backgrounds with their corner radius, canvases, and text, word by word. It's from njt. It skips borders, shadows, images, transforms and z-index.
  - `drawCanvases(ctx, [mapCanvas, deckCanvas])` draws canvases alone, each over the whole frame.
  - Draw after a seek: deck's canvas is 300×150 until its first draw.
- **Pixels.** A WebGL canvas keeps its pixels for `drawImage` only with `preserveDrawingBuffer`. Deck's does by default (luma.gl). MapLibre's needs `canvasContextAttributes: { preserveDrawingBuffer: true }`, in movie mode at least.
- **Exporters differ in what they see.** A screenshot (`tk-movie-render`) shows everything the page shows; `draw` shows only what it paints. So check a page's movie mode in both.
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
- **`canRecord(width, height)`** says whether this browser can encode that size, to show a Record button only where it works.
- **`recordMovie({ times, seek, draw, width, height, fps, … })`** is the general form: any list of seek targets, and a `draw(ctx, t, frame)` of your own.
- **Speed:** the demo's movie page records 150 frames at 1280×720 in under 4 s in Chrome.

## `tk-movie-render`

```sh
tk-movie-render [-w 1080] [-h 1080] [-s SCALE] [-f FRAMES] [-g] [-c CHANNEL] [-t TIMEOUT_MS] URL OUT.mp4|DIR
```

`--help` lists the options. It opens the page at `w/s × h/s` CSS pixels, with `deviceScaleFactor: s`, and waits for `window.__movie`. Then, for each frame, it seeks and screenshots. The JPEGs go to ffmpeg (libx264, CRF 20, yuv420p, faststart); given a directory instead, it writes PNGs (`0000.png`, …), which are byte for byte the same from run to run, for comparing two builds.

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
  validate: input => ({ path: '/timelapse', ...checkQuery(input) }),   // the site's allowed params, size, length
  store: d1MovieStore(env.DB),                                          // MOVIE_SCHEMA, as a migration
  renderer: gatewayRenderer({ endpoint: env.MOVIE_GATEWAY_URL, site: 'ctbk', secret: env.MOVIE_GATEWAY_SECRET }),
  signInUrl: '/signin',
  filename: job => `ctbk-${job.id}.mp4`,
})
return await route(request) ?? env.ASSETS.fetch(request)
```

- **Routes:** under `/__movies/`: `capabilities`, `POST jobs`, `GET` and `DELETE jobs/<id>`, and `GET jobs/<id>/file`, which redirects to a signed S3 link that lasts 5 minutes.
- **Ownership:** visitors are identified before any job is looked up. They see only their own jobs; another visitor's job gets the same 404 as a missing one, and admins see all. Changes must come from the same origin.
- **Quotas** (`MOVIE_LIMITS`): 2 active jobs per visitor, 5 a day per visitor, and 20 active for the site. They're checked in the same statement as the insert, so two requests at once can't both get through. Finished jobs give back their place even when no tab is polling them.
- **Submissions that may have gone through** (a timeout, say) stay pollable for 2 minutes before they count as lost. A submission the renderer turned down fails at once.
- **The page:** `movieClient()` from `tk-movie` calls these routes, and `useMovieJob(client, id)` from `tk-movie/react` polls a job until it ends.
- **The gateway protocol** (`signGateway`): each call carries `x-movie-site`, `x-movie-timestamp`, and `x-movie-signature`, a hex HMAC-SHA256 under the site's secret of `site\ntimestamp\nMETHOD\npath\nbody`. The gateway builds the page's URL from the site's configured origin and allowed paths, so a leaked secret can render only that site's pages.

## Where it came from

The hosted job API is ctbk's (`www/server/movie-jobs.ts`, `movie-store.ts`, `batch-renderer.ts`), generalized for any site. `tk-movie-render` is njt's `scripts/movie.mjs` with ctbk's SwiftShader setup, and `paintDom` is njt's. See [`specs/movies.md`](../../../specs/movies.md).

[ops]: https://github.com/hudcostreets/ops
[mediabunny]: https://mediabunny.dev
