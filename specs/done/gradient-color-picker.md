# `tk-gradient`: an in-page color picker, so a stop's color previews as it's chosen

From the path session, 2026-12-29.

## Why

The editor's stop color is an `<input type="color">`, so each platform shows its own picker:
- **Android Chrome** opens a modal dialog with eight fixed swatches, "Custom", and Cancel / Set. It sends the page nothing until Set is pressed, so the ramp and the plot it colors can't change while you choose. The dialog also covers half the screen, plot included.
- **Desktop Chrome** fires `input` as you drag in its picker, so there the ramp already updates live.

A picker drawn in the page previews live everywhere. It sits under the editor, not over the plot, and can offer colors that matter here (the ramp's own) instead of red, cyan and blue.

## Design

### The picker: three OKLCH sliders, a hex field, swatches

- **Sliders** for lightness, chroma and hue, in OKLCH (the space the editor already mixes in, so equal steps look equal):
  - Each track is a gradient of the colors that slider would give, with the other two held, sampled with tk's own conversion as hex stops (not CSS `oklch()`, whose gamut mapping differs).
  - One-dimensional drags suit a thumb better than a two-dimensional saturation square.
- **A hex field**: `#rgb` or `#rrggbb`, any case, `#` optional.
- **Swatches**: by default the ramp's other stops' colors, distinct, in stop order, followed by any the site passes in `swatches`.
- **An eyedropper button** where the [EyeDropper API] exists (Chromium desktop), standing in for the native picker's.

It replaces the native input everywhere, not only on phones, so every platform behaves the same. There's no prop to get the native input back unless a site asks for one.

### In the editor

- The stop row's color input becomes a **swatch button** in the stop's color (`aria-expanded`, `aria-controls`). It opens the picker under the stop row, at the editor's full width.
- **The picker stays open while another stop is selected**, and then edits that stop. It closes when the button is pressed again, on Escape (focus returns to the button), or when its stop is removed.
- **Undo, redo or any other change to `value` while it's open updates the sliders and the hex field** to the stop's new color. That's unless the change is the picker's own echo.
- **Opening it changes nothing.** A color goes from hex to OKLCH and back only when a slider moves, so a stop's hex isn't rounded just by looking at it.

### Gestures and undo

These follow the editor's existing rules (`onGesture`; every edit is inside a `'start'` / `'end'` pair):

| What | Gesture |
|---|---|
| Dragging a slider | `pointerdown` to `pointerup` / lost capture |
| Arrow keys on a slider | first `keydown` to that key's `keyup`, repeats included |
| Typing in the hex field | focus to blur or Enter |
| A swatch, or the eyedropper's pick | one edit |

### Color math, in `core` (DOM-free, exported, tested)

- `oklch(hex): [L, C, H]`: `L` in [0, 1], `C` ≥ 0, `H` in degrees [0, 360). Grays (`C` under `GRAY`) give `H` = 0.
- `fromOklch([L, C, H]): string`: hex. **It maps into the sRGB gamut by reducing chroma**, by bisection to within 1e-4, at the same `L` and `H`. That differs from the existing `fromOklab`, which clips each channel and so shifts the hue. A picker's hue slider must keep its hue.
- `maxChroma(L, H): number`: the in-gamut edge, as used for the chroma track's extent.

### Slider state

- The picker keeps the `[L, C, H]` the user set, and emits `fromOklch` of it.
- **Chroma:** moving `L` or `H` to where that `C` is out of gamut emits the reduced color, but keeps the user's `C`. Moving back restores the original color. The chroma track runs from 0 to a fixed 0.33 (sRGB's most chromatic color, magenta, is about 0.32), and the part beyond `maxChroma(L, H)` shows as unavailable (hatched or dimmed), so the scale doesn't jump as `L` and `H` move.
- **Hue:** at `C` = 0 the hue slider keeps the last hue rather than snapping to 0, so raising chroma brings that hue back.
- **Keys:**
  - `L`: ±1% (Shift ±10%).
  - `C`: ±0.005 (Shift ±0.05).
  - `H`: ±1° (Shift ±15°), wrapping around.
  - Home and End go to the ends.
- **Speed:** the thumb follows the pointer from the picker's own state, even if the site re-renders slowly (path redraws a Plotly chart on each change, as it already does while a stop is dragged). Coalescing changes to one per animation frame is fine if a drag needs it.

### Accessibility and look

- Each slider is `role="slider"`, labeled "Lightness", "Chroma" or "Hue", with `aria-valuetext` such as "62%", "0.12" or "245°".
- The hex field is `aria-invalid` while what's typed doesn't parse. On blur it reverts to the current color.
- Swatches are buttons labeled with their hex.
- Thumbs at least 24px, with touch targets of 44px (padding).
- Styled through `--tk-gr-*` variables, like the rest of the editor, in both themes.

### Also exported

`ColorPicker` itself (`{ value, onChange, onGesture?, swatches?, Tip?, label? }`), for a site to use alone.

## Tests

In `test/GradientEditor.test.tsx`'s style (happy-dom, mocked `getBoundingClientRect`), with exact equality and literal hexes and numbers.

Core:
- `oklch` of a fixed list of hexes, and `fromOklch` back to the same hexes.
- `fromOklch` of out-of-gamut inputs keeps `H` (checked through `oklch` of the result) and is within 1e-3 of `maxChroma`.
- `maxChroma` at a few `(L, H)` pairs.

Picker:
- Opening on `#5b63b0` emits nothing. The sliders' `aria-valuenow` are literals.
- Lightness ArrowRight: `['start', 'end']` around one change, to a literal hex. A held key (repeats) is one pair.
- A pointer drag along the hue track: one pair around its changes, ending at a literal hex.
- Gamut: from a saturated color, raise `L` near 1 (the emitted chroma is clamped), then lower it back (the original hex returns).
- Gray: set `C` to 0, move `H`, raise `C`: the hue comes back from before.
- Hex field: `#f00` gives `#ff0000`; an invalid entry sets `aria-invalid` and changes nothing; blur reverts the text.
- Swatches: the default list is the other stops' colors in order, then the site's. A tap is one edit.
- EyeDropper: with `window.EyeDropper` mocked, the button shows and a pick of `{ sRGBHex: '#123456' }` is one edit. Without it, no button.
- With the picker open, a `value` change (an undo) updates the sliders. Escape closes it and focuses the swatch button. Removing the stop closes it.

## Done when

- Released, with the README's props table (`swatches`) and a section on the picker. The native input is gone.
- path and jc-taxes are told the dist SHA.
  - path will pin it, and add a phone-emulation e2e test checking that the plot's bar color changes during a hue drag, before release.
  - jc-taxes gets the picker on its next pin bump, with nothing to change.

[EyeDropper API]: https://developer.mozilla.org/en-US/docs/Web/API/EyeDropper_API

## Outcome

Built as designed, in `ColorPicker.tsx`, with the editor's swatch button in place of `<input type="color">`.

- **Lazy**: the editor `import()`s the picker when a pointer comes over the swatch button, or focus does, and renders it in `Suspense`. Its OKLCH math lives in `src/oklch.ts`, which only the picker imports, so a bundler puts it in the picker's chunk; `src/color.ts` holds the hex and OKLab conversions both use. `core` re-exports `oklch`, `fromOklch`, `maxChroma` and `isHex`, and nothing in the index pulls the picker in. In an app build (Rollup, as path's Vite 5): the editor went from 7053 to 7386 B gzipped (the swatch button, the lazy wiring, and a little glue for the shared helpers), the picker is a 3255 B chunk of its own, and `core` alone is 2669 B.
- **`tk-gradient/picker`** exports `ColorPicker`, with `onClose`, `id` and `className` besides the spec's props (the editor uses them for Escape and `aria-controls`).
- **Different from the spec**:
  - `maxChroma` bisects to 1e-5, not 1e-4, and allows 1e-6 of float error in each linear channel, so every sRGB hex round-trips through `oklch` and `fromOklch` (20,000 random colors and the corners, in a test).
  - A touch on a slider sets nothing until it moves more than 4px sideways, or lifts as a tap, so a vertical swipe across the picker scrolls the page.
  - It also closes when the selection clears (a preset chosen), rather than reopening with the next stop selected.
  - A slider's `'start'` goes out at pointer down or the first keydown, as the table says, so a move that changes nothing (hue at chroma 0) is an empty pair, as a click on a handle already is.
- **Verified**:
  - 90 tests in tk-gradient: 36 for the core (the conversions, round trips, out-of-gamut colors, and `maxChroma`), 14 for the picker, and the editor's tests rewritten to edit colors through the hex field.
  - Desktop Chrome: a hue drag and the bar, ⌘Z and ⇧⌘Z with the sliders following, typing a hex, and Escape from a slider or the hex field.
  - Pixel 7 emulation (Playwright, touch by CDP): a vertical swipe starting on the hue track scrolled the page 163px and changed nothing, and during a sideways drag the swatch, the hex field and the bar changed with it (188°, then 77°).
