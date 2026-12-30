# `tk-gradient`

Color ramps, and a React control to edit them. A ramp is a list of stops, `[value, hex]`, in the shape of a Plotly colorscale. The core gives the color at any value, mixed in OKLab, OKLCH or sRGB, along a linear, sqrt or log scale. It also has presets, themes, WCAG contrast, and a URL codec. It has no DOM, so a Worker drawing a card (`tk-og`) colors it as the page does. `GradientEditor` drags stops by mouse or touch, moves them by keys, and adds one where the bar is tapped, in the color already there. A stop's color comes from a [picker in the page](#the-color-picker), so the ramp previews as it's chosen, on a phone too.

```tsx
import { GradientEditor, PRESETS, colorAt, resolve, type Ramp } from 'tk-gradient'
import 'tk-gradient/style.css'

const [ramp, setRamp] = useState<Ramp>('viridis')
const along = { domain: [2011, 2026] as const }
const g = resolve(ramp, PRESETS, { dark, ...along })
const color = (year: number) => colorAt(g, year, along)

<GradientEditor value={ramp} onChange={setRamp} presets={PRESETS} dark={dark} domain={along.domain} step={1} reverse Tip={Tooltip} />
```

`js/demo` shows a ramp for years, as path's, and one for dollars, as jc-taxes': `pnpm dev` there, then http://localhost:5445/#tk-gradient.

## Ramps

A `Gradient` is `{ stops, space? }`. Stops are in the domain's units: a gradient for years has stops at years. The space is how colors between stops mix:
- `'oklab'` (the default): even steps in lightness, and no gray between two hues;
- `'oklch'`: around the hue wheel, the shorter way, for a run of hues;
- `'rgb'`: sRGB, as CSS gradients and most charts mix. Red to green passes through brown.

A `Ramp` is a gradient or a preset's name. Presets' stops are fractions of the bar, 0 to 1, so one preset fits any domain. A name ending `_r` is that preset reversed. A preset may be `Themed`, `{ dark, light }`, and a name keeps following the theme; stops don't. Whether an edited ramp follows the theme is the site's choice: the editor is controlled. The demo's jc-taxes ramp follows the theme while it's still that theme's default.

`PRESETS` has `viridis`, `inferno`, `magma`, `cividis` and `greys`, dark to light. Each perceptual one is 11 samples of d3-scale-chromatic's version, which mixed in OKLab come within 14/255 of it anywhere (viridis; 13 for inferno, 5 or less for the others). That's about as near as Plotly's own 10-stop scales, with few enough handles to edit. A site lists its own presets first, then `...PRESETS` if it wants them too.

| Function | |
|---|---|
| `colorAt(g, v, along?)` | The color at `v`, as `#rrggbb`: the first stop's below it, the last's above. `along` is `{ domain?, scale? }`, `[0, 1]` and `'linear'` by default. A scale changes where colors fall along the bar, not which values the stops are at. |
| `sample(g, n, along?)` | `n` colors, evenly spaced along the bar. |
| `lookup(g, along?, n?)` | A fast `v → [r, g, b]`, for coloring every feature of a map on every frame. It finds `v`'s two stops as `colorAt` does, then mixes them: exactly as `colorAt` in sRGB, and in OKLab or OKLCH between the nearest of `n` + 1 colors (256) sampled once per segment, within 1/255 on any scale, however close the stops. 100k values take about 3.5 ms, against 66–88 ms for `colorAt`, and 12–15 ms for jc-taxes' own RGB `interpolateColor`. |
| `cssGradient(g, along?, direction?)` | A `linear-gradient(…)` that matches `colorAt`. In sRGB, the stops alone. In the other spaces, a sample every 1/32 of the bar, and one at each stop. |
| `resolve(ramp, presets, { dark?, domain?, scale? })` | A ramp's gradient: a preset spread over the domain (and reversed for `_r`), in the theme's version; or the gradient itself. Throws on a name no preset has. |
| `crop(g, [from, to])` | The part of `g` from `from` to `to`, stretched over 0 to 1, as a preset's stops are. path's "hues" is `crop(PRESETS.inferno, [0.5, 0.65])`, the crimson-to-orange band that clears its contrast floors in both themes. |
| `reversed(g, along?)` | End to end the other way along the bar, keeping the colors. |
| `mix(a, b, t, space?)` | The color `t` of the way from `a` to `b`. |
| `position(v, along?)`, `valueAt(p, along?)` | Where a value sits along the bar, 0 to 1, and back. `log` is `log1p` of the distance from the domain's low end, as jc-taxes' map has it, so the low end can be 0. |
| `same(a, b)`, `sameRamp(a, b)` | Whether two gradients color alike (the same stops and space, however the hex is written), or two ramps are the same. |
| `forTheme(themed, dark)` | A `Themed` value's version for the theme. |
| `contrast(a, b)`, `luminance(hex)` | WCAG's ratio (1 to 21) and relative luminance. |
| `minContrast(g, against, n, along?)` | The lowest ratio of `n` samples against any of `against`. |

`mix` matches Color.js's `Color.mix`, clipped to sRGB, on 3,000 random pairs in each space.

## In a URL

`rampCodec({ init, presets?, space? })` returns `{ encode, decode, accepts, encodeExplicit }`, the shape of a use-prms param:

```ts
const [ramp, setRamp] = useUrlState('c', rampCodec({ init: 'shades', presets: PATH_PRESETS }))
```

| Ramp | In the URL |
|---|---|
| `init` | Nothing: `encode` returns `undefined`. |
| A preset | Its name: `?c=inferno`, `?c=inferno_r`. |
| A gradient | `value hex value hex …`, after the space if it isn't the codec's: `?c=oklch+0+5b63b0+1+8189d6`. A space is `+` in a URL, so it reads without `%` escapes. |

It also reads jc-taxes' older `value:hex,value:hex…`. Stops without a space read in the codec's `space`, `'oklab'` by default; jc-taxes passes `space: 'rgb'`, so its old links mix as they did. A value that's none of these decodes to `init`, and `accepts` says false.

## `GradientEditor`

| Prop | |
|---|---|
| `value`, `onChange` | The ramp. An edit to a preset's stops makes it a gradient. |
| `presets` | Presets to pick from, in a select. Without it, no select; `value` may still name one of `PRESETS`. |
| `dark` | Which version of a themed preset to show: dark's by default. |
| `domain`, `scale` | The values at the bar's ends (`[0, 1]`), and how values map along it (`'linear'`). |
| `onScale` | Shows a select of scales, which calls it. |
| `spaces` | Shows a select of the spaces to mix in. |
| `reverse` | Shows a button that reverses the ramp: a preset by name (`_r`), a gradient by its stops. |
| `initial` | The default: a reset button shows while the ramp differs from it. |
| `marks` | `{ value, label? }[]`: ticks under the bar, e.g. each year, labeled or not. They replace the labels at the bar's ends. A mark at an end has its label run inward, so it stays inside the bar's width. |
| `format` | Values as the site writes them: the ends, tips, and the selected stop's. |
| `step` | Values snap to multiples of it from the domain's low end. By default a thousandth of the domain, rounded down to a power of 10. |
| `floor` | `{ name, color, ratio }[]`: colors the ramp should stand out from, e.g. the background at 3:1 and a mean line at 2.5:1. Marks under one have their ticks in the warning color. Neighbors under the same floor share one ⚠, over a bracket from the first to the last, in a row under the labels; its tip says how bad it gets ("2011–2018 are under 3:1 against the background (#111111): 1.04:1 at worst, 2014 (#161616)", for `greys`). A lone one names its color ("2024 (#6068b5) is 2.47:1 against the mean line (#333333), under 2.5:1"). Without marks, the stops are checked. |
| `swatches` | Colors the color picker offers, after the ramp's other stops'. |
| `Tip` | A tooltip component, e.g. `tk-tooltip`'s `Tooltip`. Without it, `title`s. The buttons' tips get `mouseOnly`, so a tap on a phone doesn't leave one open over the editor; a handle's value tip and a ⚠'s open on touch too. A site's own `Tip` may ignore `mouseOnly`. |
| `label` | The bar's name for screen readers: "Color ramp". |
| `onGesture` | Called with `'start'` and `'end'` around a gesture, so a site can make its `onChange` calls one undo step: a drag (pointer down to up); a key held on a handle (first press to its release, or blur); typing a value (focus to blur or Enter); and in the color picker, a slider's drag or held key, or typing in its hex field (focus to blur or Enter). Every other edit is a gesture of one `onChange`, so every change comes between a `'start'` and an `'end'`, and a history that commits a step a moment after its end (undo-redo-versions waits 50 ms) can't fold the next edit into it. The two always pair, even through an unmount, and a gesture that changes nothing (a click on a handle) still sends both. |
| `undo` | `{ undo, redo, canUndo, canRedo }`, as undo-redo-versions' `useUndoable` returns it: shows ↶ and ↷, each disabled when it can't act, and handles ⌘Z and ⇧⌘Z (Ctrl+Z, Ctrl+Shift+Z, Ctrl+Y) while focus is in the editor, so the page's own don't fire too. The value field keeps its own text undo. |

A click or tap on the bar adds a stop there, in the color already there, and "+" adds one in the middle of the widest gap. A handle drags by mouse or touch; the page still scrolls on a vertical swipe across the bar. A focused handle moves 1% of the bar per arrow key and 10% with Shift, at least a `step` either way; Home and End go to the ends. Delete or Backspace removes it, down to 2 stops. Under the bar, the selected stop's color is a swatch button, which opens the color picker, and its value is an input. A stop dragged or typed past a neighbor keeps its handle, focus and selection.

A preset's stops are fractions of the bar, so on a domain of years they fall between years (viridis over 2012–2026 has one at 2013.4). The first edit to a preset puts its stops on the `step` grid, each in the preset's color at its new value, two that land on one value becoming one; the edit then applies, and a drag or key move carries on with the same stop. Reversing a gradient along a `sqrt` or `log` scale snaps its stops too, keeping their colors. A preset reversed stays a name (`_r`).

After an undo or redo, the selected stop stays selected if its index is still there. Focus stays where it was, if that's still in the editor and enabled; otherwise it goes to the selected stop's handle, or to the bar, so another ⌘Z still lands in the editor.

With [undo-redo-versions]' `useUndoable` (`undo-redo-versions/react`), `sameRamp` as its `equals`. Its default `debounce` is fine: each edit comes in a gesture of its own, whose `'start'` commits the one before, so two quick edits stay two steps:

```tsx
const h = useUndoable(ramp, setRamp, { equals: sameRamp })
<GradientEditor value={ramp} onChange={setRamp} onGesture={h.gesture} undo={h} … />
```

## The color picker

Three sliders, for OKLCH's lightness, chroma and hue, so equal steps look equal; a hex field; an eyedropper, where the browser has the [EyeDropper API] (Chromium on the desktop); and swatches, the ramp's other stops' colors in order, then the site's `swatches`. Each slider's track shows the colors it would give, the other two held, as tk's own conversion gives them. It replaces `<input type="color">`, whose Android dialog sends the page nothing until Set is pressed.

- **Opening it changes nothing.** A stop's hex goes to OKLCH and back only when a slider moves.
- **It keeps the chroma you set.** Where a lightness or hue has less in sRGB, the color goes to the gamut's edge, at the same lightness and hue, and moving back brings the original color back. The chroma track runs to 0.33 at any lightness and hue, hatched past the edge. At chroma 0, hue keeps its place, so more chroma brings that hue back.
- **Keys**: lightness by 1% (10% with Shift), chroma by 0.005 (0.05), hue by 1° (15°), wrapping around; Home and End go to the ends. As with the handles, the keys a slider uses don't reach the page's shortcuts.
- **Touch**: a sideways drag on a slider moves it, a tap sets it there, and a vertical swipe still scrolls the page. A drag sends at most one color a frame, and the thumb follows the finger even when the site redraws slowly.
- It **stays open** as another stop is selected, and edits that one. It closes when its button is pressed again, on Escape (focus goes back to the button), when its stop is removed, or when a preset clears the selection. An undo while it's open moves its sliders to the stop's new color.

**It loads when it's first wanted**: the editor `import()`s it when a pointer comes over the swatch button, or focus does, so a page that only shows a ramp doesn't fetch it. A bundler puts it, and the OKLCH math only it uses, in a chunk of its own.

On its own, from `tk-gradient/picker`:

```tsx
import { ColorPicker } from 'tk-gradient/picker'

<ColorPicker value={hex} onChange={setHex} onGesture={h.gesture} swatches={['#ff0000', '#00ff00']} />
```

| Prop | |
|---|---|
| `value`, `onChange` | The color, as hex; `onChange` gets `#rrggbb`. |
| `onGesture` | `'start'` and `'end'` around each change: a slider's drag (pointer down to up), a key held on one (first press to its release), typing in the hex field (focus to blur or Enter), and a swatch or the eyedropper's pick (one change). |
| `swatches` | Colors to offer as buttons, in order, duplicates dropped. |
| `Tip` | A tooltip component for the swatches and the eyedropper, given `mouseOnly`. Without it, `title`s. |
| `label` | The picker's name for screen readers: "Color" ("Stop color" in the editor). |
| `onClose` | Called on Escape. |
| `id`, `className` | On its root. |

Its math is in the core, for a site's own use: `oklch(hex)` gives `[L, C, H]` (a gray has `C` and `H` of 0); `fromOklch([L, C, H])` gives hex, bringing a color outside sRGB in by its chroma, so its hue holds (`mix` clips each channel instead); `maxChroma(L, H)` is the gamut's edge; `isHex(s)` says whether `parseHex` takes `s`.

## Styling

Set these on the editor, an ancestor, or `:root`. Defaults follow the text color.

| Variable | Default |
|---|---|
| `--tk-gr-bar-height`, `--tk-gr-radius` | `1.5em`, `4px` |
| `--tk-gr-border` | `currentColor` at 25%, around the bar |
| `--tk-gr-handle-width`, `--tk-gr-handle-border` | `0.75em`, `white` |
| `--tk-gr-selected` | `Highlight`: the outline of the selected handle, and of a focused one |
| `--tk-gr-mark-fg` | `currentColor` at 75%: marks and the end labels |
| `--tk-gr-warn` | `#e0a000`: the ⚠, its bracket, and the ticks of marks under a floor |
| `--tk-gr-gap`, `--tk-gr-font-size` | `0.5em`, `0.85em` |
| `--tk-gr-control-bg`, `--tk-gr-control-fg` | tk-toggle's `--tk-tg-bg` and `--tk-tg-fg`, else `transparent` and `inherit`: the buttons, selects and value input |
| `--tk-gr-control-border`, `--tk-gr-control-radius` | `--tk-tg-border`, `--tk-tg-radius`, else `currentColor` at 40%, `4px` |
| `--tk-gr-control-hover-bg`, `--tk-gr-control-focus` | `--tk-tg-hover-bg`, `--tk-tg-focus`, else `currentColor` at 10%, `currentColor` |
| `--tk-gr-control-padding`, `--tk-gr-control-font-size` | `0.2em 0.5em`; `--tk-tg-font-size`, else inherited |
| `--tk-gr-control-disabled-opacity` | `--tk-tg-disabled-opacity`, else `0.4` |
| `--tk-gr-swatch-width`, `--tk-gr-swatch-height` | `2.2em`, `1.6em`: the stop's color button |
| `--tk-gr-picker-bg`, `--tk-gr-picker-padding` | `transparent`, `0.3em 0.6em 0.6em`: the color picker's box |
| `--tk-gr-picker-label-width` | `5.2em`: the sliders' labels |
| `--tk-gr-picker-target`, `--tk-gr-picker-thumb` | `44px`, `24px`: a slider's height to touch, and its thumb |
| `--tk-gr-picker-track`, `--tk-gr-picker-track-radius` | `14px`, `7px` |
| `--tk-gr-picker-past` | `rgb(128 128 128 / 0.7)`: the hatching past the gamut's edge, on the chroma track |
| `--tk-gr-picker-swatch` | `1.8em`: the picker's swatches |
| `--tk-gr-invalid`, `--tk-gr-mono` | `#e5484d`, `ui-monospace, monospace`: the hex field's border while what's typed isn't a color, and its font |

The controls fall back to tk-toggle's variables, so a site that styles its toggles (as path does) gets matching controls without more CSS. The rules are single classes, so a site's own rules override them easily.

Classes, for anything else: `.tk-gr`, `.tk-gr-controls`, `.tk-gr-bar`, `.tk-gr-handle` (with `data-selected`), `.tk-gr-marks`, `.tk-gr-mark` (with `data-low-contrast`, and `data-end` at an end), `.tk-gr-control`, `.tk-gr-warnings`, `.tk-gr-warn-run` (with `data-end` for a lone one at an end), `.tk-gr-warn`, `.tk-gr-ends`, `.tk-gr-stop`, `.tk-gr-swatch`, `.tk-gr-stop-value`; in the picker, `.tk-gr-picker`, `.tk-gr-pk-channel`, `.tk-gr-pk-label`, `.tk-gr-pk-slider`, `.tk-gr-pk-track`, `.tk-gr-pk-past`, `.tk-gr-pk-thumb`, `.tk-gr-pk-row`, `.tk-gr-pk-hex`, `.tk-gr-pk-dropper`, `.tk-gr-pk-swatches`, `.tk-gr-pk-swatch`.

## Size

Gzipped, with React left out (Vite 8, 2026-12-29): 2.7 kB for `colorAt`, `cssGradient`, `resolve` and `rampCodec` with the presets, which a Worker importing `tk-gradient/core` gets; 7.4 kB with the editor. The color picker is 3.3 kB more, in its own chunk, fetched when it's first wanted.

## Where it came from

jc-taxes' `GradientEditor.tsx` and `gradient.ts` (stops, the scales, the `?c=` codec, a mouse-dragged bar), and path's `year-color.ts` (themed shades, inferno over per-theme ranges, and the contrast floors its years are checked against).

Changed on the way:
- **OKLab by default**, rather than sRGB: even steps, and no muddy middle between two hues. jc-taxes' ramps keep sRGB through `space: 'rgb'`.
- **Pointer events with capture**, so a handle drags by touch, and keeps dragging past the bar's ends. jc-taxes' listened for the mouse only.
- **A new stop takes the color already there**, not gray, so adding one doesn't change the ramp.
- **Keys**: each handle is a slider, which a screen reader announces with its value.
- **A color picker in the page**, in place of `<input type="color">`: on Android, that opens a dialog that covers the plot and sends nothing until Set, so the ramp couldn't preview.

[undo-redo-versions]: https://github.com/runsascoded/undo-redo-versions
[EyeDropper API]: https://developer.mozilla.org/en-US/docs/Web/API/EyeDropper_API
