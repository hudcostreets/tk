# `tk-replay`

Vehicles moving along timed paths on a map, drawn with [deck.gl]: buses replayed from their GPS reports, or bike rides from station to station. The map stays each site's own (MapLibre, react-map-gl, or a bare `Deck`), and so do the vehicles' colors, cards and controls.

- [Paths](#paths): each vehicle's path, with a time at each vertex.
- [`headsAt`](#headsat): where each vehicle is at a moment.
- [`replayLayers`](#replaylayers): the trails and the dots, for a deck.gl overlay.
- [`useReplayClock`](#usereplayclock): playback, some minutes per second.
- [`useMovieSeek`](#usemovieseek): a movie mode, for a recorder that screenshots moment by moment.
- [`tk-replay/record`](#recording-a-video-tk-replayrecord): recording a video in the browser, for visitors to download.

```tsx
import { MapboxOverlay } from '@deck.gl/mapbox'
import { headsAt, replayLayers, useReplayClock, type Heads } from 'tk-replay'

const [t, seek] = useReplayClock({ start: paths.from, rate: 180, playing, onEnd: () => setPlaying(false), next: t => t < end ? t : null })
const heads = useRef<Heads>(undefined)
useEffect(() => {
  const at = heads.current = headsAt(paths, t, heads.current)
  overlay.setProps({
    layers: [
      ...replayLayers({ paths, heads: at, t, trail: 120, pathColors, headColors: colorsOf(at), width: 3, radius: 4, pickable: true }),
      // Your own layers, above
    ],
  })
}, [paths, t])
```

The demo (`js/demo`, `pnpm dev`, then http://localhost:5445/#tk-replay) has made-up vehicles on a street grid, with the controls below.

## Paths

```ts
interface Paths {
  from: number            // what `times` count from: epoch seconds, or any base
  offsets: Uint32Array    // path i's vertices are offsets[i] to offsets[i + 1]
  times: Float32Array     // seconds after `from`, nondecreasing along each path
  positions: Float64Array // lon, lat, lon, lat…
  vehicles?: ArrayLike<unknown>  // which vehicle each path is, for `hold`
}
```

These are deck.gl's binary `TripsLayer` input, so the trails draw from the same arrays. Float32 holds a day of seconds to the millisecond. Anything else about a path (route, trip, bike type, speeds) stays in the site's own arrays, indexed the same way, per path or per vertex.

`toPaths(from, [[[t, lon, lat], …], …], vehicles?)` builds one from plain arrays, for tests and small data.

`newest(paths)` is the last time any path reaches (plus `from`), or null.

## `headsAt`

`headsAt(paths, t, heads?, hold = 0)` returns where each vehicle is at `t` (in `from`'s base, plus `from`): between the vertices either side of `t`, at a steady speed, for each path that has begun and not ended. It does a binary search per path. Pass the last result back as `heads` to reuse its arrays.

```ts
interface Heads {
  count: number            // only the first `count` entries are current
  paths: Uint32Array       // the path each head is on
  vertices: Uint32Array    // the vertex it last passed: index into per-vertex arrays (speeds, colors)
  positions: Float64Array  // lon, lat, …
}
```

`hold` keeps a vehicle at its path's last vertex for that many seconds after it. Live, the newest reports are the end of every path, so a vehicle that misses one report would otherwise vanish until the next. With `vehicles` given, a vehicle whose next path has begun isn't held at the end of the one before. A site may filter `heads` in place (njt shows one route), keeping `count` and the arrays in step.

## `replayLayers`

`replayLayers(options)` returns `[trails, heads]`: a `TripsLayer` and a `ScatterplotLayer`, from typed arrays, for a `MapboxOverlay` or a `Deck`. Spread them into its `layers`, with any of your own after them.

| Option | |
|---|---|
| `paths`, `heads`, `t` | As above |
| `trail` | Seconds of path behind each vehicle, fading out |
| `pathColors` | RGBA (0–255) for each vertex. Alpha 0 hides a path's trail, e.g. to show one route. The trails' buffers are rebuilt only for a new `paths` or `pathColors`, so keep the same array while it's unchanged |
| `headColors` | RGBA for each head, in `heads`' order |
| `width`, `radius` | Trail width and dot radius, in pixels |
| `outline` | `{ color, width }`: a ring around each dot |
| `pickable` | Dots can be hovered and clicked. A pick's `index` is the head's: `heads.paths[info.index]` is its path |
| `ids` | `{ trails, heads }`: the layers' ids, `'trails'` and `'heads'` by default. Name them to tell picks apart from your own layers' |
| `trailsProps`, `headsProps` | Any other props for each layer, applied last: `opacity`, or a radius in meters with pixel limits (ctbk's `radiusUnits: 'meters'`, `radiusMinPixels: 2`, `radiusMaxPixels: 5`) |

The dots' positions are copied into the layer, since the next `headsAt` rewrites `heads`' arrays.

## `useReplayClock`

`useReplayClock({ start, rate, playing, ready?, next?, loop?, onEnd? })` returns `[t, seek]`. While `playing` and `ready`, `t` advances each animation frame by `rate` seconds per second of watching.

- **`ready`**: false while the data for `t` loads; the clock waits. Pass a function of `t` when what's loaded depends on the time shown, as an hour's file does: it's asked at each frame, so it can read a query made from the `t` this hook returns. An inline function is fine: a new one each render doesn't restart the loop.
- **`next(t)`**: the time to show for `t`. Return `t`, the start of the next stretch with data (to skip a gap), or null past the end.
- **`loop`**: where to go on from, at the end. Without it the clock stops and calls `onEnd`.

A frame counts at most 100 ms, so after a tab comes back from the background the clock steps on from where it was rather than leaping ahead. `advance(t, dtMs, rate, next)` is the step, for use without React.

## `useMovieSeek`

For a recorder (Playwright, [scrns]) that steps through moments and screenshots each. `useMovieSeek({ on, setT, ready, map, timeoutMs? })` returns `{ seek, onFrame }`:

- **`seek(t)`** shows `t` and resolves once it's on screen. That's when its data is loaded (`ready(t)`), deck has drawn a frame of it, and the map's tiles are loaded and drawn (its `idle`). A stage that hangs rejects after `timeoutMs` (2 minutes by default), naming itself and the state it was waiting on. Seeks run one at a time.
- **`onFrame(t)`**: call it from deck's `onAfterRender` with the moment the drawn layers show, or null for a frame without data. Keep that moment beside the layers you give the overlay, set when you set them.

`map` is optional: without one (deck alone, as in the demo), a seek resolves once deck has drawn.

Put `seek` on `window` for the recorder in whatever shape it expects:

```ts
const movie = useMovieSeek({ on: movieMode, setT: seek, ready: t => loadedHour === hourOf(t), map: () => mapRef.current })
useEffect(() => {
  if (!movieMode) return
  window.__replay = { start, seek: movie.seek }
  return () => { delete window.__replay }
}, [movieMode, movie.seek])
```

`stage(label, run, diagnostic, timeoutMs)` is the timeout behind each stage, for a site's own steps (fetching a day's data before a seek, say).

## Recording a video (`tk-replay/record`)

A visitor's browser can make the video itself. It seeks each frame, draws it onto a canvas of the video's size, and encodes it with WebCodecs into an MP4 (H.264), or a WebM where the browser can't encode H.264. There's no server, sign-in or queue. It's a separate entry point, so pages load [mediabunny], the muxer, only when they record; `await import('tk-replay/record')` loads it on first use.

```ts
const { recordMovie, drawCanvases, saveMovie } = await import('tk-replay/record')
const video = await recordMovie({
  times: movieTimes(from, to, 30, 30),   // 30 s at 30 fps
  seek: movie.seek,                      // useMovieSeek's
  width: 1080, height: 1080, fps: 30,
  draw: (ctx, t) => {
    ctx.fillStyle = background
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height)
    drawCanvases(ctx, [map.getCanvas(), deckCanvas])
    drawClock(ctx, t)                    // and the key, and the map's attribution
  },
  onProgress: (done, total) => setProgress(done / total),
  signal: abort.signal,
})
saveMovie(video, 'rush-hour')            // or show video.blob in a <video> first
```

- **`times`**: one moment per frame. `movieTimes(from, to, seconds, fps)` spaces them evenly from `from`, as njt's `movie.mjs` does.
- **`draw`** gets a cleared canvas for each frame, after its seek. A screenshot would capture the page as shown, but here only canvases come through. Draw anything the page shows as HTML yourself: the clock, the key, a header, the map's attribution. To keep their pixels for `drawImage`, deck's canvas preserves its drawing buffer by default. MapLibre's needs `canvasContextAttributes: { preserveDrawingBuffer: true }`.
- **Size** is independent of the screen: the canvases are scaled to fill the frame. To record at a size or aspect other than the page's, record a movie-mode copy of the page at that size, in a hidden iframe, through its `seek` (as ctbk's Movie Studio previews in an iframe).
- **`canRecord(width, height)`** says whether this browser can encode it, to show or hide a Record button. Current Chrome, Edge, Safari and Firefox have WebCodecs.
- **Speed**: the demo records 300 frames at 1280×588 in about 7 seconds. A map page is slower, since each frame waits for its tiles.

## Where it came from

njt's bus replay and live map (`headsAt`, `hold`, the binary trails, the clock's tab clamp, seeking by time) and ctbk's ride animation (the staged seek with a timeout at each stage). See [`specs/done/replay.md`](../../../specs/done/replay.md).

[deck.gl]: https://deck.gl
[scrns]: https://www.npmjs.com/package/scrns
[mediabunny]: https://mediabunny.dev
