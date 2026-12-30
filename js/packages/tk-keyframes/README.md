# `tk-keyframes`

Values that move between keyframes, and React controls to edit them. A track is a list of keyframes, `{ t, value, ease }`: a value at a moment, and how it moves on to the next one. The core gives a track's value at any time, through an interpolation the site picks (numbers, or a crop rect that zooms steadily), with each segment paced by its own ease. It has no DOM, so a Worker encoding frames (gify's) computes them as the page does. `Timeline` is a track over a clock (a `<video>`, or anything like one): a playhead, a strip under it, a trim range and keyframe marks, by mouse, touch or keyboard. `EasePicker` sets the ease of the segment the playhead is in.

```tsx
import { EasePicker, Timeline, lerp, setKey, valueAt, type Key } from 'tk-keyframes'
import 'tk-keyframes/style.css'

const video = useRef<HTMLVideoElement>(null)
const [keys, setKeys] = useState<Key<number>[]>([{ t: 1, value: 0, ease: 'smooth' }, { t: 4, value: 1, ease: 'linear' }])
const x = (t: number) => valueAt(keys, t, lerp)

<Timeline clock={video} duration={duration} strip={<Filmstrip />} start={start} end={end} onTrim={setTrim} marks={keys.map(k => k.t)} />
<EasePicker clock={video} keys={keys} onChange={setKeys} Tip={Tooltip} />
```

`js/demo` shows a number track on a clock with no media behind it: `pnpm dev` there, then http://localhost:5445/#tk-keyframes.

## Tracks

A `Key<V>` is `{ t, value, ease }`, with `t` in seconds. `ease` paces the segment leaving that keyframe, so the last keyframe's is unused. A track is a `Key<V>[]` in time order.

An `Ease` is plain data, never a function, since keyframes go to Workers, storage and URLs:
- a name: `'linear'`, `'smooth'` (cubic in-out: at rest at both ends), `'in'` (cubic: starts slow), `'out'` (ends slow), or `'hold'` (stays, then cuts to the next keyframe's value);
- `{ bezier: [x1, y1, x2, y2] }`, as CSS's `cubic-bezier()`, with `y`s past 0 or 1 to overshoot. It matches Chrome's to 1e-3.

| Function | |
|---|---|
| `easeAt(ease, u)` | Progress through a segment (0 to 1) → how far the value has moved: exactly 0 at the start and 1 at the end, for every ease. |
| `valueAt(keys, t, interp)` | The track's value at `t`: the first keyframe's before it, the last's from it on, and between two, `interp(a, b, easeAt(a.ease, …))`. |
| `lerp` | Numbers. A map's zoom is already logarithmic, so `lerp` on it scales steadily. |
| `rect` | `{ x, y, w, h }` in 0–1 units: the center moves in a straight line and the size scales geometrically (`a^(1−e) · b^e`), so a zoom doesn't slow as it closes in; kept inside the frame. |
| `setKey(keys, t, value)` | A keyframe at `t`. One already within `KEY_EPS` (0.015 s, under half a frame at 30 fps) takes the value, keeping its time and ease. A new one moves on as the segment it lands in did: splitting a segment, both halves keep its ease; past either end, it takes the nearest segment's. |
| `keyAt(keys, t)` | The index of the keyframe within `KEY_EPS` of `t`, or -1. |
| `segmentAt(times, t)` | The segment `i` (keyframe `i` to `i + 1`) that `t` is in: at a keyframe, the one leaving it; before the first, 0; from the last on, the last. -1 with fewer than two keyframes. |
| `setEase(keys, i, ease)`, `removeKey(keys, i)` | Segment `i`'s ease; a track without keyframe `i`, whose merged segment keeps the earlier keyframe's ease. |
| `reshape(rect, ratio)`, `widest(keys, fallback)` | A rect at another aspect ratio, keeping its center and area, shrunk to fit the frame; a track's widest rect. |
| `formatTime(t)` | `m:ss.cc`, e.g. `0:04.27`. |

`tk-keyframes/core` has all of these, with no DOM or React: its types check against ES2022 alone.

## `Timeline`

| Prop | |
|---|---|
| `clock` | A ref to what plays: a `<video>` or `<audio>`, or anything with `currentTime`, `paused`, `pause()` and `play()` (a fake clock in tests; an adapter over a `tk-replay` clock). |
| `duration` | Seconds. |
| `strip` | Drawn under the track, filling it: thumbnails, a spectrogram, a sparkline. |
| `start`, `end`, `onTrim` | A trim range, with a handle at each end; outside it is shaded. Without them, no range. |
| `minLength` | The shortest trim: 0.1 s. |
| `marks` | Keyframe times, in order: diamonds, buttons named "Keyframe at 0:01.90", that move the playhead there. With three or more, the segment the playhead is in is tinted: the one `EasePicker` edits. |
| `fps` | A focused trim handle moves a frame per arrow key (30 fps by default), a second with Shift; Home and End take it as far as it goes. |
| `format` | Times as the site writes them: `formatTime`. |
| `label` | The track's name for screen readers: "Timeline". |

A press on the track pauses and seeks, and a drag scrubs; on release, playback resumes if it was playing. A trim handle ("Trim start", "Trim end": sliders) drags with the playhead on it, which goes back to the range's start on release, and a press focuses it, so its keys work next. Pointer events with capture, and `touch-action: none` on the track, so mouse and touch work alike.

The playhead and the tint follow the clock every animation frame by setting their style: playback doesn't re-render React.

## `EasePicker`

One button per ease (a `tk-toggle` `Toggle`: radios named Linear, Smooth, In, Out and Hold, with tips) for the segment the playhead is in, and with three or more keyframes, that segment's times. Nothing with fewer than two keyframes; no button on for a Bézier ease. Props: `clock`, `keys`, `onChange` (the track with that segment's new ease), `eases` (which to offer, in order), `format`, `Tip` (e.g. `tk-tooltip`'s `Tooltip`; without it, `title`s), `label` ("Ease"). It re-renders every frame the playhead moves, through `usePlayhead(clock)`, which a site can use too: keep the component calling it small.

The ease buttons are radios: a site whose keyboard shortcuts skip any focused `<input>` should skip only text fields, or its shortcuts stop after a click on an ease (see tk-toggle's README).

## Styling

Set these on the timeline, an ancestor, or `:root`. `tk-keyframes/style.css` `@import`s `tk-toggle/style.css`, for the ease buttons, so a site needn't depend on tk-toggle itself; a bundler that resolves CSS `@import`s from packages (Vite does) is needed.

| Variable | Default |
|---|---|
| `--tk-kf-height`, `--tk-kf-radius` | `48px`, `6px` |
| `--tk-kf-bg`, `--tk-kf-border` | `currentColor` at 8% and 25% |
| `--tk-kf-shade` | `rgb(0 0 0 / 0.6)`: outside the trim range |
| `--tk-kf-accent` | `#3b82f6`: the trim range's edges and handles |
| `--tk-kf-key` | `#f5c400`: diamonds, and the tint (22%, with a 3px bottom edge) |
| `--tk-kf-playhead` | `#fff` |
| `--tk-kf-focus` | `Highlight`: a focused handle or diamond |
| `--tk-kf-mono`, `--tk-kf-muted`, `--tk-kf-fg` | The times: `ui-monospace`, `currentColor` at 65%, and the length's color |

A diamond's rule is `.tk-kf .tk-kf-mark`, two classes, so a site's own `button` styles (`.app button`) don't give it padding, a border or a background; a site styling buttons with more than that has to undo it there.

Classes: `.tk-kf`, `.tk-kf-track`, `.tk-kf-strip`, `.tk-kf-shade`, `.tk-kf-range`, `.tk-kf-seg`, `.tk-kf-playhead`, `.tk-kf-handle` (with `data-end`), `.tk-kf-mark`, `.tk-kf-times`, `.tk-kf-length`, `.tk-kf-ease`, `.tk-kf-span`.

## Not yet

- Several tracks on one timeline, each with its own marks and color (a clip editor's crop, caption and blur): a `tracks` prop can go beside `marks` without a breaking change.
- A curve editor for `{ bezier }` eases: the picker offers the named ones.
- A URL codec for tracks.

## Size

Gzipped, with React left out (Vite 8, 2026-12-29): 1.0 kB for `easeAt`, `valueAt`, `rect`, `setKey` and `segmentAt`, which a Worker importing `tk-keyframes/core` gets; 3.7 kB with `Timeline` and `EasePicker`, `tk-toggle` included.

## Where it came from

gify's `keyframes.ts` (the model, `cropAt`'s rect interpolation, `setKey` and `segmentAt`, with their tests' values), `TrimBar.tsx` and `EasePicker.tsx`, at gify [`cfc3e86`]. Here it's generic over the value, eases can be Béziers, and the timeline has keys.

[`cfc3e86`]: https://github.com/runsascoded/gify/commit/cfc3e86
