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

## Open

- **Name**: `tk-gradient`, or `tk-colorbar`?
- **A customized ramp when the theme changes**: path applies it to both themes. jc-taxes saves one per theme in `localStorage`. Should the editor take a side, or leave it to the site?
