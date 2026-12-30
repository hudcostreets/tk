# `tk-keyframes`: values that move between keyframes, and a timeline to edit them

From the gify session, 2026-12-29.

## Context

[gify] (gif.rbw.sh, `~/c/rac/gify`) turns videos into GIFs in the browser. It has a small keyframe editor for pan and zoom: keyframe the crop at a few moments, and the GIF's crop moves between them, each stretch paced by its own ease. As of gify [`cfc3e86`], that's about 300 lines across:

- [`src/lib/keyframes.ts`][kf]: the model and the math. A `Key` is `{ t, crop, ease }`, where `ease` paces the stretch leaving that keyframe. It has `cropAt`, `keyAt`, `setKey`, `segmentAt`, `setEase`, `reshape` and `widest`.
- [`src/components/TrimBar.tsx`][trimbar]: a strip (filmstrip or spectrogram) with trim handles, a playhead, keyframe diamonds that jump the playhead to them, and a tint on the stretch the playhead is in.
- [`src/components/EasePicker.tsx`][picker]: one button per ease for the stretch under the playhead, plus that stretch's times.
- [`test/keyframes.spec.ts`][tests]: unit tests for the math, and end-to-end tests that check each GIF frame against the interpolated crop.

None of it is specific to GIFs, and more uses are likely:
- **A Cars Don't Fit clip editor** (street documentation: trim, zoom in on a car or plate, caption, blur, export MP4) needs the same keyframes, timeline and eases, on more than one track.
- **`tk-movie`** could use it for camera moves. Nothing in tk animates a map's view between keyframes yet, but a movie that flies between saved views would be a `Track<View>` with this package's interpolation.
- **`tk-gradient`** is the nearest relative: values at positions along an axis, interpolated, with an editor for the stops. A keyframe track is the same idea along time.

So it belongs in tk, built the way `tk-gradient` is: a core with no DOM, and React components on top of it. gify adopts it first.

## Requirements

### Core: `tk-keyframes/core`, no DOM

- **`Ease`** must be **plain data**, never a function: gify sends its keyframes to a Web Worker, and sites may store them or put them in URLs.
  - Named: `'linear' | 'smooth' | 'in' | 'out' | 'hold'`, with gify's curves:
    - `smooth`: cubic in-out, `u < 0.5 ? 4u³ : 1 − (2 − 2u)³ / 2`;
    - `in`: `u³`;
    - `out`: `1 − (1 − u)³`;
    - `hold`: 0 until the segment ends, then 1. That's a cut.
  - Custom: `{ bezier: [x1, y1, x2, y2] }`, the same as CSS `cubic-bezier()`, including `y` outside `[0, 1]` for overshoot.
  - `easeAt(ease, u)` maps progress through a segment (0 to 1) to how far the value has moved (0 to 1). For every ease it returns exactly 0 at `u = 0` and exactly 1 at `u = 1`.
- **`Key<V> = { t: number, value: V, ease: Ease }`**. `ease` paces the segment leaving this keyframe, so the last keyframe's is unused. A track is a `Key<V>[]` in time order.
- **`Interp<V> = (a: V, b: V, e: number) => V`**, with `e` the eased progress. Provided:
  - `lerp` for numbers;
  - `rect`: gify's crop interpolation. The center moves in a straight line and the size scales geometrically (`a^(1−e) · b^e`), so a zoom looks steady instead of slowing as it closes in. The result is clamped inside the unit frame. Rects are `{ x, y, w, h }` in 0–1 units.
  - Map views need no special case: zoom levels are already logarithmic, so `lerp` on zoom is geometric scaling.
- **`valueAt(keys, t, interp)`**:
  - before the first keyframe, the first keyframe's value; at or after the last, the last's;
  - between two keyframes, `interp(a.value, b.value, easeAt(a.ease, (t − a.t) / (b.t − a.t)))`.
- **Editing**, keeping gify's semantics, which its tests pin down:
  - `KEY_EPS = 0.015` s, under half a frame at 30 fps. `keyAt(keys, t)` returns the index of the keyframe within it, or −1.
  - `setKey(keys, t, value)`:
    - if a keyframe is within `KEY_EPS` of `t`, only its value changes; its time and ease stay;
    - otherwise a new keyframe is inserted in time order. Splitting a segment, it takes that segment's ease, so both halves move as before. Before the first keyframe or after the last, it takes the nearest *segment's* ease, not the last keyframe's own (which no segment uses).
  - `segmentAt(times, t)` returns the index `i` of the segment `i → i+1` that `t` is in:
    - at a keyframe (within `KEY_EPS`), the segment leaving it;
    - before the first keyframe, 0;
    - at or after the last, the last segment;
    - −1 with fewer than two keyframes.
  - `setEase(keys, i, ease)`; `removeKey(keys, i)`. When a keyframe is removed, the merged segment keeps the earlier keyframe's ease.
- **Rect helpers** from gify:
  - `reshape(rect, ratio)`: change aspect ratio, keeping the center and area, shrunk to fit the frame;
  - `widest(keys)`.
  - These could live in a `rect` module of the core. gify's own crop-to-pixels code stays in gify.

### React: `Timeline` and `EasePicker`

- **`Timeline`** generalizes gify's `TrimBar`:
  - **Time source:** any object with `currentTime`, `paused`, `pause()` and `play()`. An `HTMLMediaElement` qualifies, and so does a fake clock in tests and the demo; a `tk-replay` clock would need a small adapter. Pass it as a ref, as gify does.
  - **`strip` slot** for whatever is drawn under the track (thumbnails, a spectrogram, a sparkline).
  - **Optional trim range:** `start`, `end`, `onTrim`, with a minimum length (gify uses 0.1 s). Shade outside the range. Dragging a handle seeks to it; on release, the playhead returns to `start`.
  - **Scrubbing:** pointer-down on the track pauses and seeks. Release resumes playback if it was playing.
  - **Keyframe marks** (diamonds) seek on pointer-down; they're buttons named `Keyframe at <time>`. With three or more marks, tint the segment the playhead is in, using `segmentAt`, so the tint shows which stretch the ease picker edits.
  - **Performance:** the playhead and the tint follow the time source every animation frame by setting `style` directly. Playback must not re-render React. gify reads the latest marks through a ref inside its frame loop; a `useMemo` on marks fails React Compiler's lint.
  - **Keyboard,** which gify lacks and `tk-gradient`'s editor has:
    - the trim handles and marks are focusable;
    - arrows move a focused trim handle by one frame, at an `fps` prop, Shift+arrows by a second;
    - Enter on a mark seeks to it.
  - Pointer events with pointer capture, so mouse and touch work alike. `touch-action: none` on the track.
  - A **time formatter** prop; gify's shows `m:ss.cc`.
- **`EasePicker`**:
  - one button per named ease, for the segment the playhead is in, with a tip per ease;
  - with three or more keyframes, that segment's start and end times beside it;
  - nothing with fewer than two keyframes.
  - Use `tk-toggle` for the buttons if it fits. Otherwise follow `tk-gradient`'s approach: the site passes a tooltip component as a prop.
  - It re-renders as the playhead moves, so keep it small; gify's re-renders every frame through a `usePlayhead` hook. Export that hook too.
- **Styles** in `style.css` with CSS variables, like `tk-gradient`. gify's diamonds and tint are `#f5c400`; its tint is a 22% fill plus a 3px bottom edge.

### Not in v1, but don't rule them out

- **Several tracks on one timeline**, each with its own marks and color. The Cars Don't Fit editor needs crop, caption and blur tracks. Shape `Timeline`'s props so a `tracks` array can be added later without breaking changes, e.g. accept `marks` now and add `tracks` beside it.
- **A curve editor** for `{ bezier }` eases. The picker offers the named eases only.
- **A URL codec** for tracks, in the shape `tk-gradient`'s codec takes, if a site wants keyframes in its URL.

## Implementation Notes

- **Layout:** mirror `tk-gradient`. Use `js/packages/tk-keyframes/` with:
  - `src/core.ts`, with no DOM or React imports;
  - `src/Timeline.tsx` and `src/EasePicker.tsx`;
  - `src/index.ts`, re-exporting everything;
  - `src/style.css`.
  - The `exports` map is `.`, `./core` and `./style.css`, as in `tk-gradient/package.json`. React is a peer dependency.
- **Tests:** vitest, with happy-dom for components, like `tk-gradient`.
  - Port gify's unit tests from [`test/keyframes.spec.ts`][tests], keeping their exact expected values (it rounds to 4 decimal places):
    - the table of eases at 0, 0.25, 0.5 and 1;
    - `rect` halfway (`{ x: 0.0214, y: 0.0214, w: 0.7071, h: 0.7071 }` from the full frame to the top-left quadrant);
    - per-segment eases;
    - `segmentAt` at −1, 0, 1, 2 − ε/2, 2, 2.5, 3 and 4 over `[0, 2, 3]` gives `[0, 0, 0, 1, 1, 1, 1, 1]`;
    - `setKey`'s inheritance cases;
    - `reshape`.
  - Add `{ bezier }` cases: `[0, 0, 1, 1]` equals `linear`, and CSS's `ease` (`[0.25, 0.1, 0.25, 1]`) matches reference values at a few points to 1e-3. Take those from a known-good solver, e.g. by sampling the curve in Chrome with the Web Animations API; vitest has no browser.
- **Demo:** a section in `js/demo` showing a `Timeline` driven by a fake clock, three keyframes on a number track, and the `EasePicker`, with a box whose position follows `valueAt`.
- **What stays in gify:** the crop box UI (`CropBox`, `KeyedCrop`), pixel geometry, the encoder, and the filmstrip and spectrogram strips.
- **gify's adoption** happens in gify's own session, after this package lands. That session will:
  - pin `tk-keyframes` by `dist` commit;
  - replace `src/lib/keyframes.ts`'s generic parts, `TrimBar` and `EasePicker` with tk's, keeping `widest` and crop-specific code if they don't move;
  - keep its end-to-end tests as they are: same button names, `.key-mark` / `.key-seg` / `.seg-span` classes, or updated selectors.
  - So **keep gify's accessible names**: `Keyframe at 0:01.90`, the ease radios named `Linear`, `Smooth`, `In`, `Out`, `Hold`, and `Trim start` / `Trim end` on the handles.

## Acceptance Criteria

- `cd js && pnpm typecheck && pnpm test` passes, including the ported gify tests, with identical expected values.
- `tk-keyframes/core` imports in a Worker: no DOM or React types in its `.d.ts`.
- **Demo** (`cd js/demo && pnpm dev`, http://localhost:5445):
  - the `Timeline` scrubs, trims and jumps to marks by mouse, touch (DevTools mobile mode or Playwright `Pixel 7`) and keyboard;
  - the tint follows the playhead between marks during playback without React re-renders (check with the React DevTools profiler);
  - the `EasePicker` edits the segment under the playhead.
- The README's package table lists `tk-keyframes`.
- When built, **message the gify session** (`SendMessage`; find it with `ListAgents`, project `~/c/rac/gify`). Include the `dist` commit to pin, and anything that differs from gify's API: renamed functions, `value` in place of `crop`, prop names.

[gify]: https://github.com/runsascoded/gify
[`cfc3e86`]: https://github.com/runsascoded/gify/commit/cfc3e86
[kf]: https://github.com/runsascoded/gify/blob/cfc3e86/src/lib/keyframes.ts
[trimbar]: https://github.com/runsascoded/gify/blob/cfc3e86/src/components/TrimBar.tsx
[picker]: https://github.com/runsascoded/gify/blob/cfc3e86/src/components/EasePicker.tsx
[tests]: https://github.com/runsascoded/gify/blob/cfc3e86/test/keyframes.spec.ts

## Outcome (2026-12-29)

Built as `js/packages/tk-keyframes`, with 29 tests: gify's core tests ported with their exact values, Bézier eases checked against Chrome's, and the components on a fake clock. The demo's `#tk-keyframes` section has a number track on a clock with no media.

What gify's adoption should know (its names → tk's):
- `Key` is `{ t, value, ease }`: `crop` is now `value`. `cropAt(keys, t)` is `valueAt(keys, t, rect)`. `EASES` is a list of names, with `easeAt(ease, u)` for the curves. `widest(keys, fallback)`, `reshape`, `setKey`, `segmentAt`, `setEase` and `KEY_EPS` keep their behavior. `removeKey` and `{ bezier }` eases are new.
- `TrimBar` → `Timeline`: `videoRef` → `clock` (any ref to a `<video>` works), `setTrim` → `onTrim`, and `strip` and `marks` as before. `tall` is gone: set `--tk-kf-height` (gify's tall track was 72px).
- `EasePicker`: `videoRef` → `clock`, and `setKeys(f)` → `onChange(keys)`, called with the whole track.
- `usePlayhead(clock, enabled)` and `formatTime` (gify's `fmtTime`) are exported.
- Accessible names are kept: "Keyframe at 0:01.90", "Trim start" and "Trim end" (now sliders, focusable), and the ease radios Linear, Smooth, In, Out and Hold. Classes are tk's: `.key-mark` → `.tk-kf-mark`, `.key-seg` → `.tk-kf-seg`, `.seg-span` → `.tk-kf-span`.
- The ease buttons are tk-toggle's `Toggle`, so tk-keyframes depends on tk-toggle. It's the first package in tk to depend on another. `stage-dist.sh` rewrites the dependency to `#dist&path:/js/packages/tk-toggle`. pnpm resolves that to the dist head at install time and locks it: a scratch consumer pinned at dist `dd1c215` got tk-toggle at `dd1c215` too. A site imports only `tk-keyframes/style.css`, which `@import`s tk-toggle's. Under pnpm, a site can't import `tk-toggle/style.css` without depending on tk-toggle itself.

Added beyond the spec:
- A press on a trim handle focuses it, so its arrow keys work next. A press on the track keeps `preventDefault`, so focus stays where it was.
- `tsconfig.core.json` for tk-keyframes and tk-gradient: their cores typecheck against ES2022 alone, with no DOM, in `pnpm typecheck`. That proves "imports in a Worker".

Checked in Chrome on the demo: playback moves the tint and the picker from segment to segment, a press on a diamond seeks, a scrub drag works, Hold flattens its segment, and a dragged trim handle takes ←/Shift+→. At Pixel 7 width, through Playwright, a touch swipe on the track scrubs without scrolling the page, a trim handle drags by touch, and a tap on a diamond seeks.

Not checked: the React DevTools profiler. A test wraps the timeline in a `<Profiler>` and finds no commits across clock frames.
