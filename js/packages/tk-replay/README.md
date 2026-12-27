# `tk-replay`

Vehicles moving along timed paths on a map, drawn with [deck.gl]: buses replayed from their GPS reports, or bike rides from station to station. The map stays each site's own (MapLibre, react-map-gl, or a bare `Deck`), and so do the vehicles' colors, cards and controls.

- [Paths](#paths): each vehicle's path, with a time at each vertex.
- [`headsAt`](#headsat): where each vehicle is at a moment.
- [`replayLayers`](#replaylayers): the trails and the dots, for a deck.gl overlay.
- [`useReplayClock`](#usereplayclock): playback, some minutes per second.
- [`useMovieSeek`](#usemovieseek): a movie mode, for exporting a video frame by frame with [tk-movie].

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

`useReplayClock({ start, rate, playing, ready?, next?, loop?, onEnd? })` returns `[t, seek, tRef]`. While `playing` and `ready`, `t` advances each animation frame by `rate` seconds per second of watching.

- **`ready`**: false while the data for `t` loads; the clock waits. Pass a function of `t` when what's loaded depends on the time shown, as an hour's file does: it's asked at each frame, so it can read a query made from the `t` this hook returns. An inline function is fine: a new one each render doesn't restart the loop.
- **`next(t)`**: the time to show for `t`. Return `t`, the start of the next stretch with data (to skip a gap), or null past the end.
- **`loop`**: where to go on from, at the end. Without it the clock stops and calls `onEnd`.
- **`tRef`**: the time as a ref, which a step or seek updates before React renders it. For handlers that read the time synchronously: step buttons, a scrubber, a movie seek.

A frame counts at most 100 ms, so after a tab comes back from the background the clock steps on from where it was rather than leaping ahead. So when frames take longer than that, playback slows rather than catching up: in headless SwiftShader, ctbk's clock covered three quarters of the time it should have. Movie exports seek each frame, so they aren't affected. `advance(t, dtMs, rate, next)` is the step, for use without React.

## `useMovieSeek`

For exporting a video frame by frame: [tk-movie]'s render CLI, its hosted service, or recording in the browser. `useMovieSeek({ on, setT, ready, map, timeoutMs? })` returns `{ seek, onFrame }`:

- **`seek(t)`** shows `t` and resolves once it's on screen. That's when its data is loaded (`ready(t)`), deck has drawn a frame of it, and the map's tiles are loaded and drawn (its `idle`). A stage that hangs rejects after `timeoutMs` (2 minutes by default), naming itself and the state it was waiting on. Seeks run one at a time.
- **`onFrame(t)`**: call it from deck's `onAfterRender` with the moment the drawn layers show, or null for a frame without data. Keep that moment beside the layers you give the overlay, set when you set them.
  - **Report `t` only for the layers `t` ends with**, once `ready(t)`. Reported for earlier layers, a seek could resolve before deck draws the final ones.
  - **If `ready(t)` turns true without new layers** (they didn't depend on what was loading), deck has nothing new to draw, and `onAfterRender` doesn't come again. Call `onFrame(t)` yourself then, from a layout effect: what's on screen is already final. ctbk hit this with layers made while it waited on a movie's totals.

`map` is optional: without one (deck alone, as in the demo), a seek resolves once deck has drawn.

It seeks by time; [tk-movie]'s page contract (`window.__movie`) seeks by frame. Map one to the other with the plan from the page's URL:

```ts
const times = movieTimes(from, to, seconds, fps)   // tk-movie
const movie = useMovieSeek({ on: movieMode, setT: seek, ready: t => loadedHour === hourOf(t), map: () => mapRef.current })
useMoviePage(movieMode ? { frames: times.length, fps, seek: i => movie.seek(times[i]), draw: ctx => paintDom(ctx, root) } : null)
```

`stage(label, run, diagnostic, timeoutMs)` is the timeout behind each stage, for a site's own steps (fetching a day's data before a seek, say).

## Where it came from

njt's bus replay and live map (`headsAt`, `hold`, the binary trails, the clock's tab clamp, seeking by time) and ctbk's ride animation (the staged seek with a timeout at each stage). See [`specs/done/replay.md`](../../../specs/done/replay.md).

[deck.gl]: https://deck.gl
[tk-movie]: ../tk-movie
