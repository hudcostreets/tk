# `tk-replay`: animated vehicles on a map, for njt's replay and ctbk's ride animation

**Status:** built 2026-12-27 ([README](../../js/packages/tk-replay/README.md)), lifted from njt at `4694e31` and ctbk at `904a5675`. Proposed the same day by njt's session. Adoption specs go to njt, then ctbk.

## As built, against the sketch below

- **`Heads`** are `{ count, paths, vertices, positions }`: njt's `tracks` and `points`, renamed for rides as well as buses. `Paths.vehicles` is optional, and `hold`'s next-trip rule uses it.
- **`replayLayers`** takes `outline: { color, width }` rather than a bare color, and `ids: { trails, heads }`, since njt tells picks apart by layer id ('buses', 'path-trains') and adds its own layer above. A heads pick's `index` indexes `heads.paths`, as njt's picking needs.
- **`useReplayClock`** takes `start` and returns `[t, seek]`. It steps from a ref, so a seek and the end are seen within the same frame. `ready` may be a function of `t`, asked at each frame: njt's readiness comes from a query on `hourOf(t)`, which can't exist before the hook returns `t`. Only `false` stops the loop. A function is read each frame, so an inline one doesn't restart the loop every render, which would reset its timer and run slow. njt found that during its adoption. `advance` defaults `next` to identity.
- **Movie seek** is `useMovieSeek({ on, setT, ready, map, timeoutMs })` → `{ seek, onFrame }`, not `movieSeek({ name, … })`.
  - The site reports the moment each deck frame shows, `onFrame(t)`, from `onAfterRender`. tk-replay can't tell from render order alone: njt sets its layers in an effect and ctbk during render, so the same check would race in one or the other.
  - The map stage waits for `idle` with tiles loaded, as ctbk's does.
  - The site puts `seek` on `window` itself, as `__replay` or `__tl`, by time or frame index. `stage()` is ctbk's `captureStage`, exported for a site's own steps.
- **Varints**: not yet, per Order 3.
- **Recording in the browser** (`tk-replay/record`), added at Ryan's request the same day, so visitors can download videos. ctbk renders its videos outside the browser instead: Playwright and ffmpeg on localhost, or AWS Batch behind sign-in on a preview Worker. `recordMovie` seeks each frame, draws it onto an `OffscreenCanvas` (the site draws its HTML overlays itself), and encodes it with WebCodecs and mediabunny, as H.264 in MP4 or VP9/AV1 in WebM. It's a separate entry point, so mediabunny loads only for recording. `useMovieSeek`'s `map` became optional for deck without a map. In the demo, Chrome recorded 300 frames at 1280×588 in 7 s (1.8 MB), and cancelled cleanly part way.
- **Demo**: `js/demo#tk-replay`, made-up vehicles on a square street grid with play and pause, a time slider, the vehicle count, rate, trail, `hold`, and click-to-pick (which hides the other trails through `pathColors` alpha). Checked in Chrome: 61 fps with 279 vehicles, and `hold` keeps quiet ones on (at 58:20, 6 on the map becomes 12).

## Why

Two sites animate vehicles over a map, and wrote it twice:
- **njt** `/replay` and, since `7e62da8`, the home page's live map: every NJ TRANSIT bus, from GPS reports.
- **ctbk** `/timelapse?anim=1`: every Citi Bike ride, from station to station.

The two differ in what the vehicles are, but not in how they're drawn: paths with a time at each vertex, a dot where each vehicle is at `t`, a fading trail behind it, a clock that advances some minutes per second, and a movie mode that a recorder steps through frame by frame. Some differences are accidental, the kind `initial.md` lists. ctbk's clock doesn't clamp the jump after a tab comes back from the background, which njt's does (`ReplayPage.tsx`: `min(.1, dt)`). njt's movie seek has no timeouts, while ctbk's staged waits do (`www/src/components/timelapse/movieCapture.ts`).

## What's shared, and what isn't

| Piece | Share? | From |
|---|---|---|
| **Paths**: the data model below | Share | njt `DecodedTracks` (`workers/lib/tracks.ts`), which is deck.gl's binary `TripsLayer` input already |
| **`headsAt(paths, t, out?, hold?)`**: where each vehicle is at `t`, with a binary search per path, written into reused typed arrays; `hold` keeps a vehicle at its last vertex for that long (live maps) | Share | njt `www/src/lib/replay.ts`; ctbk's `rideHead` (`components/timelapse/rideLayers.ts`) does the same per ride |
| **`replayLayers(...)`**: a `TripsLayer` of trails plus a `ScatterplotLayer` of heads, from typed arrays (`startIndices`, per-vertex colors, `positionFormat: 'XY'`), pickable by head index | Share | njt `www/src/components/ReplayMap.tsx`. ctbk builds JS objects for each 15-minute bucket and recomputes colors every frame (`updateTriggers` include `seconds`, for its 3 h fade) |
| **Clock**: rAF, sim-seconds per second, waits while data loads, clamps a background tab's jump, skips gaps through a `next(t)` the page passes in, stops at the end | Share | njt `ReplayPage.tsx`, plus ctbk's looping (`useTimelapse.ts`) |
| **Movie seek**: `window.__<name>.seek(t)` resolves once the data for `t` is loaded, deck has drawn it (`onAfterRender`), and the map's tiles have loaded; a timeout at each stage says which one hung | Share | ctbk `movieCapture.ts` (stages, timeouts, `data-tl-frame`), njt `useMovie` (seek by epoch seconds, not frame index) |
| **Varint columns**: the writer and reader of unsigned, zigzag and delta varints, behind a magic number and a JSON header | Share the primitives only | njt `Varints` / `decodeTracks`; ctbk `ctbk/ride_animation.py` writes the same kind of columns from Python. The file layouts stay each site's own |
| Recorder (Playwright + ffmpeg) | Not here: `scrns` | ctbk's `scripts/render-timelapse.mjs` already uses scrns; njt's `scripts/movie.mjs` is its own |
| Building paths | Each site's own | njt: GPS repair (`cleanRuns`), space-time Douglas-Peucker (`simplify`), an hourly Worker. ctbk: station-indexed rides, round-trip loops, OSRM routes, a Python builder on Batch |
| Colors, keys, cards, timeline, URL params | Each site's own | Speed bins and a pinned card that follows the bus (njt); bike or rider type, no picking (ctbk). Timelines differ in look: copy, per "When to share" |
| ctbk's station-count timelapse | Not part of this | Values lerped between bins at fixed points: no paths |

### Paths

```ts
interface Paths {
  /** What `times` count from: epoch seconds, or any base the site picks (ctbk's local-as-UTC works) */
  from: number
  /** Path `i`'s vertices are `offsets[i]` to `offsets[i + 1]` */
  offsets: Uint32Array
  /** Seconds after `from`, nondecreasing along each path. Float32 holds a day to the millisecond */
  times: Float32Array
  /** lon, lat, lon, lat… */
  positions: Float64Array
}
```

Anything else about a path (bus, route, trip, bike type, speeds) stays in the site's own arrays, indexed the same way. `headsAt` returns path and vertex indices, so a site looks its colors and cards up itself.

ctbk's rides become paths of two vertices, or of a routed path's vertices timed at constant speed. That's what `ridePaths` does now, but into typed arrays instead of objects. Round trips keep their 3-vertex loop.

## API sketch

Functions, not components: ctbk draws through react-map-gl's `useControl(MapboxOverlay)`, njt through its own `MapboxOverlay` on an imperative MapLibre map, so the map stays each site's own.

```ts
headsAt(paths: Paths, t: number, out?: Heads, hold?: number): Heads
replayLayers(o: {
  id: string, paths: Paths, heads: Heads, t: number, trail: number,
  pathColors: Uint8Array,   // RGBA per vertex
  headColors: Uint8Array,   // RGBA per head
  width: number, radius: number, outline?: [number, number, number], pickable?: boolean,
}): Layer[]
advance(t: number, dtMs: number, rate: number, next: (t: number) => number | null): number | null   // pure; the clock's step
useReplayClock(o: { rate: number, playing: boolean, ready: boolean, next, onEnd, loop? }): [number, (t: number) => void]
movieSeek(o: { name: string, ready: (t: number) => boolean, map: { areTilesLoaded(): boolean, triggerRepaint(): void }, timeoutMs? }): { onFrame(): void }
```

`useReplayClock` is a hook, against "no separate hooks". It's the second exception, after `tk-toggle`'s `showSetting`, because a clock is state over time. `advance` is the logic, and is tested without a browser.

## Versions

| | ctbk | njt |
|---|---|---|
| React | 18.3 | 19.2 |
| deck.gl | 9.4.0 | 9.4.2 |
| maplibre-gl | 5.24.0 | 5.24.2 |

deck.gl and MapLibre are peer dependencies (`^9.4`, `^5`), and React too (`^18.2 || ^19`), as in the other packages.

## Order

1. **njt first**, since its code is already in this shape: `headsAt`, `replayLayers` and the clock come out of `replay.ts`, `ReplayMap.tsx` and `ReplayPage.tsx`, and njt's tests (`www/test/replay.test.ts`) move here with them. njt's live map (`www/src/components/LiveBuses.tsx`) is the second use, through `hold`.
2. **ctbk**: rides into `Paths` in `rideAnimation.ts`'s decoder, then `replayLayers` in `rideLayers.ts`, then the clock (which brings the tab-jump clamp), then movie seek. Its 3 h fade becomes per-vertex alpha, computed once per day instead of per frame.
3. **Varint primitives** last, and only if both sites still want them once the rest is shared. Each site's file layout stays its own: njt's `NJTT` hours and ctbk's `CTRA` days.

Each adoption is a spec in the site's own `specs/`.

## Acceptance

- `headsAt`, `advance` and the varint primitives have unit tests, njt's carried over. `hold` covers a path whose next one (same vehicle, next trip) starts where it ends.
- `js/demo` gets a page: a few synthetic vehicles on a blank map, with play and pause, rate, trail and `hold`.
- njt's `/replay` and live map look and behave the same on the shared code (same frames from `scripts/movie.mjs` for a fixed `?mv` range).
- ctbk's animation matches its current output frame for frame (`scripts/render-timelapse.mjs` on one day), apart from the background-tab fix.
