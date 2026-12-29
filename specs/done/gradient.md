# `tk-gradient`: a color ramp, and a control to edit it

From the path session, 2026-12-29.

## Why

- **path** colors its by-month plots' years (2011–2026) along a ramp: shades of one periwinkle by default, Inferno behind a "Hues" toggle (`?mv`). A toggle between two ramps is too little. Instead, a drawer should set the ramp itself: a sequence of colors to interpolate across, or a preset.
- **jc-taxes** already has such a control, `www/src/GradientEditor.tsx` with `www/src/gradient.ts` (about 400 lines), in its map's Settings panel:
  - stops at values, dragged along a bar, with a color input and a value input for the selected one;
  - add a stop (`+ Add`, or a click on the bar) and remove one (two at least);
  - a linear, sqrt or log scale over the values;
  - the stops in the URL (`?c=`), with defaults per theme and a reset.
- Any plot or map colored along an ordered dimension (years, dollar values) wants the same thing, so it belongs here rather than copied into path.

What jc-taxes' version lacks, which the shared one should have:
- **Touch.** It drags on `mousedown`/`mousemove`, so stops don't move on phones.
- **Interpolation that reads evenly.** It interpolates in RGB, so red to green passes through brown, and two hues' midpoint is grayer than either.
- **Keyboard.** The handles aren't focusable.
- **Presets**, and reversing.
- **Real tooltips** instead of `title=`.

## Core: DOM-free, so a Worker can draw the same colors on a card

- **`Gradient`**: `{ stops: [number, string][], space?: Space }`.
  - A stop's number is in the domain's units, `[0, 1]` unless the site passes a domain. Its color is hex.
  - That's a Plotly colorscale's shape, so pltly's `INFERNO` and `VIRIDIS` are gradients as they are. tk doesn't depend on pltly.
- **`Space`**: what `colorAt` interpolates in.
  - `'oklab'`, the default: even steps, no gray midpoints.
  - `'oklch'`: around the hue wheel, the shorter way. This is what "a sequence of hues" wants.
  - `'rgb'`: jc-taxes' look today.
- **`colorAt(g, v, { domain, scale })`**: the color at `v`.
  - Scales are linear, sqrt or log over `domain`, as jc-taxes' `valueToPosition` / `positionToValue`.
  - Below the first stop it's the first stop's color; above the last, the last's.
- **`sample(g, n)`** gives `n` evenly spaced colors. **`cssGradient(g)`** gives a `linear-gradient(…)` with enough sampled stops that the bar matches `colorAt` in any space.
- **Themes**: `Themed<T> = T | { dark: T, light: T }`, and `forTheme(t, dark)`. path's default ramp runs dark to light in dark mode and the other way in light mode. jc-taxes keeps a set of stops per theme.
- **Contrast**:
  - `contrast(a, b)` is the WCAG ratio.
  - `minContrast(g, against, n)` is the lowest ratio of any of `n` samples against any of the `against` colors.
  - path keeps its years at 3:1 or more against the plot's background, and 2.5:1 or more against the mean lines drawn over the bars. A site can pass that floor to the editor (below).
- **URL codec**: `{ encode, decode }`, the shape use-prms' params take, without depending on use-prms.
  - A value is a preset's name, or its stops. It should read in a URL without `%` escapes.
  - It still decodes jc-taxes' `?c=` values: `value hex value hex …`, and the older `value:hex …`.
- **Presets**: a few perceptual ramps ship (viridis, inferno, magma, cividis, greys). Sites pass their own as well, themed or not.

## Editor: `GradientEditor` (React)

- **The bar**, drawn with `cssGradient`, and the stops as handles on it.
  - Handles drag with pointer events, so mouse and touch both work, with pointer capture.
  - A click or tap on a handle selects it.
  - A click or tap on the bar between stops adds one there, in the color already at that point (jc-taxes adds gray).
- **The selected stop**:
  - its color, in a native `<input type="color">`;
  - its value, in the domain's units, shown through the site's formatter;
  - remove, while more than two stops remain.
- **Keyboard**: handles are focusable. Arrows move the focused one, Shift+arrows move it further, and Delete or Backspace removes it.
- **Controls the site turns on**:
  - preset select;
  - reverse;
  - space select;
  - scale select (jc-taxes uses it, path doesn't);
  - reset, shown only when the gradient differs from the default.
- **`marks`**: values to tick under the bar, each with a label. path ticks each year, so the bar shows the colors its bars will get.
- **Labels**: the domain's ends, through a formatter (jc-taxes' `format`, `prefix` and `metricLabel`).
- **Contrast floor**: optional `against` colors and a ratio. A mark or stop below it gets a warning, with a tip naming the color it's too close to.
- **Tips** come through a `Tip` prop, as `tk-toggle` and `tk-multi-select` take them.
- **Look** comes from `--tk-gr-*` CSS variables, as `tk-toggle`'s `--tk-tg-*`.

Whether a button opens it in a popover or drawer (path) or it sits in a settings panel (jc-taxes) is up to the site. If both end up writing the same popover, it can come back here.

## Tests

- **Core:**
  - exact hex at fixed points in each space, and at the ends and beyond them;
  - the scales' round trip;
  - the codec's round trip, plus jc-taxes' two formats decoded;
  - `minContrast` on known pairs.
- **Editor**, in the demo:
  - a mouse drag and a touch drag move a stop;
  - keyboard moves and removes one;
  - a tap on the bar adds a stop in the color already there;
  - reset appears only after a change.

## Consumers, once it's built

- **path** (its own spec, at the time): the "Hues" toggle becomes a swatch of the current ramp that opens the editor under the plot.
  - Presets: "Shades", the default, themed as today, and "Hues", Inferno over path's per-theme ranges in `www/src/year-color.ts`.
  - Its ramp goes in the URL. path's cards read that URL through the core, so the cards stay drawn in the same colors.
  - `?mv` links still open "Hues".
- **jc-taxes**: its `GradientEditor` and `gradient.ts` give way to this, and its `?c=` links keep working.

## Open, as decided

- **Name**: `tk-gradient`. In Plotly, a "colorbar" is a chart's legend, not the ramp; jc-taxes already calls it a gradient.
- **A customized ramp when the theme changes**: left to the site. The editor is controlled. A ramp that names a themed preset follows the theme; stops don't. path can keep one ramp for both themes, and jc-taxes one per theme. The demo's jc-taxes ramp follows the theme while it's still that theme's default.

## Built (2026-12-29)

`js/packages/tk-gradient`: `tk-gradient` (core and editor) and `tk-gradient/core` (no React, for Workers).

Choices made while building:
- **A `Ramp` is a gradient or a preset's name.** A name ending `_r` is that preset reversed. `resolve(ramp, presets, { dark, domain, scale })` gives the gradient. Presets' stops are fractions of the bar, so one preset fits any domain; a gradient's stops are in the domain's units.
- **`crop(g, [from, to])`**, not in the spec: path's "Hues" is `crop(PRESETS.inferno, [0.37, 1])` in dark mode and `[0.36, 0.6]` in light. Mixing is linear in each space, so a crop matches the original to within a hex digit.
- **The codec is `rampCodec({ init, presets, space })`.** Stops are written `value hex …`, with the space first unless it's the codec's: `?c=oklch+0+5b63b0+1+8189d6`. A preset is its name. jc-taxes passes `space: 'rgb'`, so its old links, without a space, mix as they did.
- **Presets have 11 stops.** That's within 14/255 of d3-scale-chromatic's tables (13 for inferno), about as near as Plotly's own 10-stop scales. 17 stops came within 9, but made 17 handles.
- **`floor` is per color**, `{ name, color, ratio }[]`, for path's two floors (3:1 against the background, 2.5:1 against the mean line). Marks are checked, or the stops when there are none. Ratios in warnings round down ("2.47:1, under 2.5:1").
- **Keys move a stop 1% of the bar (Shift: 10%), and at least a `step`.** 1% of 15 years is less than a year, so at whole years a key did nothing until this.
- **Focus and selection follow a stop** that a drag, a key or the value field moves past a neighbor, and one added. A removed stop's neighbor gets them.
- **"+"** adds a stop in the widest gap, for the keyboard. It's always shown; the other controls are opt-in.
- **The end labels give way to `marks`**, which label the same ends.

Checks:
- **`mix` against Color.js 0.7.1** (`Color.mix`, clipped to sRGB): no difference on 3,000 random pairs in each space. Its fixed points are in the tests.
- **Tests:** 45 in the package; the workspace has 280 in 30 files.
  - Three of them came from bugs that showed up in Chrome, each failing before its fix: keys at whole years, focus after a drag past a neighbor, and two pointer moves before a render. The last moved the neighbor: the stops came from the last render, while the index came from a ref.
  - A fourth, from writing the tests: the value field was keyed by the stop's index, so it remounted mid-typing when a value passed a neighbor.
- **Chrome (desktop):**
  - mouse drags on a sqrt scale ($31.6 at 56% along);
  - a click on the bar adds a stop in the color there, focused without a focus ring;
  - arrow keys at whole years;
  - `greys` warns at the years expected;
  - the theme switch flips `shades` and keeps edited stops;
  - a warning's tip;
  - a drag past two neighbors keeps the stop and focus.
- **Playwright as a Pixel 7:** a tap adds a stop; a touch drag moves one without scrolling; a vertical swipe on the bar scrolls 78 px and adds nothing.
- **Size:** 2.6 kB gzipped for the core with presets; 5.4 kB with the editor.

## path's adoption (2026-12-29)

path is on dist `c7071cb` (path `1d3edf7`, local). A "Colors" button with a swatch of the ramp opens the editor inline. Its "hues" is `crop(PRESETS.inferno, [0.5, 0.65])`, the crimson-to-orange band that clears both of its floors in both themes. A bare `?mv` decodes to "hues", for old links, and its Worker's cards read the same param. It needed no API changes. Two layout notes, both taken:
- **End labels overflowed:** marks at the bar's ends were centered on them, so half of each label stuck out, and was clipped at phone width. Now a mark at an end (`data-end`) runs its label inward. As a Pixel 7, 2011 and 2026 sit 5 px inside the editor.
- **Native controls** looked off beside path's styled ones, in dark mode especially. Each button, select and the value input now has the class `tk-gr-control`, styled by `--tk-gr-control-*` variables that fall back to tk-toggle's `--tk-tg-*`. A site that styles its toggles gets matching controls.

Then path was on dist `23a6e53` (path `97bc4a8`, local), and both fixes worked, but inward end labels exposed a new overlap. With `?mv=viridis` every year has a ⚠, so an end's label ran across its neighbor's tick, where that neighbor's ⚠ was drawn. Fixed by moving warnings out of the labels:
- **Warnings have a row of their own**, under the labels, reserved whenever `floor` is given, so a preset that starts failing doesn't shift the layout.
- **Neighbors under the same floor share one ⚠**, over a bracket from the first to the last. Its tip gives the range, the floor and the worst ("2011–2018 are under 3:1 against the background (#111111): 1.04:1 at worst, 2014 (#161616)"). A lone one keeps the old message, and at an end it runs inward.
- **Each mark under a floor has its tick in the warning color**, so which years fail still shows without the tips.

As a Pixel 7 and at desktop width, in dark mode, viridis and greys each show two ⚠s, with no label or ⚠ overlapping another.

path is on dist `ecd52ae` (path `60c2546`, local). Its check, with viridis at 1280 px in dark mode and as a Pixel 7 in light mode: two runs (2012–2016 and 2021–2026), one ⚠ each, nothing overlapping. Its e2e test, which looks for the first and last `.tk-gr-mark[data-low-contrast]`, passes. Nothing pending from path.


## jc-taxes (2026-12-29)

Spec written at jc-taxes' `specs/tk-gradient.md`, and jc-taxes told to implement it. Its map colors every parcel through `interpolateColor` on each recolor, including each frame of a year tween. `colorAt` in `'rgb'` gives exactly the same colors, but about 4.5× slower (100k values: 63–69 ms, against 12–15). So tk `2684a68` added `lookup(g, along?, n = 4096)`, which samples once and takes the nearest: about 2 ms per 100k, within 1/255. The benchmark is `tmp/gradient-jct/bench.mjs`. jc-taxes' pin is dist `e6bb1b4`.

jc-taxes, adopting on its branch `tk-gradient`, found three things at `e6bb1b4`, each fixed test-first:
- **A handle's keys reached the page's shortcuts.** The handle prevented their default but didn't stop them, and jc-taxes' use-kbd pans the map by arrows from a `keydown` listener on `window`. Now the keys a handle uses (arrows, Home, End, Delete, Backspace) stop there, as a slider's should; others still reach the page. Checked in Chrome on the demo too.
- **`lookup` was within 1/255 only at each mode's default scale.** With uniform samples along the bar, stops close together on a linear bar spanned few samples: 5/255 for jc-taxes' lot totals on linear, 6/255 in OKLab. Now it finds a value's stops as `colorAt` does (so it agrees when stops lie past the domain, too), then mixes exactly in sRGB (no difference from `colorAt` at all), and in OKLab or OKLCH between samples taken per segment, 256 each, since how far a mix bends doesn't depend on the segment's length. Within 1/255 everywhere; 100k values in about 3.5 ms.
- **`valueAt(1)` on log was 299.9999999999999** for a domain ending at 300 (`expm1(log1p(300))`), which showed in a handle's `aria-valuenow`. Now `valueAt` returns the domain's own ends at 0 and 1.

jc-taxes adopted it at dist `c86a3f7` (its local branch `tk-gradient`, on `issue-3`: `acdd63f` the adoption, `ceaf214` its spec moved to `specs/done/`; not pushed). Its checks:
- It deleted `gradient.ts` and `GradientEditor.tsx`. `www/src/ramps.ts` holds its defaults and `cParam`, which wraps `rampCodec` (`space: 'rgb'`) in its `l` prefix. The map colors through `lookup`.
- An e2e test with a `window` `keydown` listener fails at `e6bb1b4` and passes at `c86a3f7`. Its wrapper is gone.
- `lookup` differs from its old `interpolateColor` by 0/255 on every ramp, in both themes and all three scales.
- Year tween in lot view: median frame interval 31.5–31.7 ms, against 32.2–33.3 before.
- 47 e2e tests pass, including Pixel 7 touch.

Both planned adopters are on it.
