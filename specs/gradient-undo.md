# `tk-gradient`: undo and redo in the editor, and edited presets' stops on the step grid

From the path session, 2026-12-29.

## Why

- **Undo.** In path's year-colors editor (`?mv`), a mis-dragged stop or a slip on the reverse button can't be taken back. The only way out is reset, which drops every edit. The browser's Back button doesn't help either: path writes `?mv` with `replaceState`, as it does every control's state. Making `?mv` push history entries would be the wrong fix:
  - Back would also leave the page, one step past the first edit.
  - It would undo whichever control changed last, anywhere on the page.
  - It would cover only what's in the URL.
  - It wouldn't help sites whose ramp isn't in the URL at all.
- **Off-grid stops.** A preset's stops are fractions of the bar. When an edit turns a preset into stops, the stops land on the domain's values as they fall:
  - path's `hues` over 2012–2026 has a stop at 2021.333…;
  - `viridis` over the same years has stops at 2013.4, 2014.8, ….

  The handle shows its value rounded to the step, but it sits between years, and `?mv` carries the fractions.

## Design: the editor reports gestures; the site holds the history

The history lives outside the editor, in [undo-redo-versions]' `useUndoable(value, setValue)` (its `specs/use-undoable.md`), or in whatever the site uses:
- **It survives the editor unmounting.** path unmounts the editor when its panel closes.
- **The site chooses the scope**: the ramp alone, or the ramp with other state.
- **tk-gradient takes no dependency.** The undo handle is a structural type.

The editor does two things:
1. **Reports gesture boundaries**, so one drag becomes one undo step, not one step per pointer move.
2. **Shows ↶ ↷ and binds ⌘Z** inside itself, when the site passes an undo handle.

## API

```ts
/** What the editor needs to offer undo: `useUndoable`'s return value satisfies it */
export interface Undo {
  undo: () => void
  redo: () => void
  canUndo: boolean
  canRedo: boolean
}

export interface GradientEditorProps {
  // …
  /** Called as a gesture starts and ends: its `onChange` calls are one edit. Outside a gesture, each `onChange` is one */
  onGesture?: ((phase: 'start' | 'end') => void) | undefined
  /** Undo and redo buttons, and ⌘Z / ⇧⌘Z (Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y) while focus is in the editor */
  undo?: Undo | undefined
}
```

A site wires it like this:

```tsx
const h = useUndoable(ramp, setRamp)
<GradientEditor value={ramp} onChange={setRamp} onGesture={h.gesture} undo={h} … />
```

## Gestures

Each of these is one gesture, from `'start'` to `'end'`, with any number of `onChange` calls between:

| What | Starts | Ends |
|---|---|---|
| Dragging a handle | `pointerdown` on it | `pointerup` or `pointercancel` |
| Moving a handle by keys | the first arrow, Home or End `keydown` (repeats included) | that key's `keyup`, or blur |
| The color input | its first `input` after focus | the native `change` event (the picker closes), or blur |
| The number field | focus | blur, or Enter |

- A gesture that sends no `onChange` (a click on a handle without moving it) still sends `'start'` and `'end'`. The hook commits nothing when the value didn't change.
- Every other edit is a single `onChange` outside any gesture, and so one step: a click on the bar, add, remove (button or Delete), reverse, preset, space, and reset.
- `'start'` and `'end'` always pair, even if the editor unmounts mid-gesture: send `'end'` in the unmount cleanup.
- Without `onGesture`, nothing changes from today.

## Undo and redo in the editor

With `undo` set:
- **Buttons.** ↶ and ↷ in `.tk-gr-controls`, after reset, with tips "Undo (⌘Z)" and "Redo (⇧⌘Z)". The tips use Ctrl on platforms other than macOS. Each button is disabled when it can't act.
- **Keys.** `keydown` on the editor's root handles the undo and redo shortcuts with `preventDefault` and `stopPropagation`, so a page's own ⌘Z doesn't also fire. The exception is the number field: there, the input's native text undo wins.
- **Selection.** After undo or redo, the selected stop stays selected if its index still exists; otherwise nothing is selected. Focus stays in the editor: on the selected handle if there is one, otherwise on the button pressed or on the bar. That way a second ⌘Z still lands in the editor.

## Edited presets snap to the step

When an edit turns a named preset into stops (any edit while `value` is a preset's name, except reverse, which keeps it a name with `_r`):
- Snap every stop to the step grid with the editor's `snap`, and color it by the preset at its new value (`colorAt(g, v, along)`). The colors at the grid's values, such as each year's, stay the preset's.
- Where two stops snap to one value, keep one.
- Then apply the edit. The stop being edited keeps its identity: a drag or key move continues on the same handle.

Reversing stops on a `sqrt` or `log` scale lands them off the grid too, so `reversed`'s result is snapped the same way. A linear scale over a domain whose ends are on the grid already stays on it.

## Tests

Exact equality, in `test/GradientEditor.test.tsx`'s style. Record `onGesture`'s phases and `onChange`'s ramps in order.

- Drag: `pointerdown`, three moves to new values, `pointerup` gives `['start', 'end']`, with three changes between.
- Held key: three ArrowRight `keydown`s (the last two with `repeat: true`), then `keyup`, gives `['start', 'end']` and three changes. Two separate presses give two pairs.
- Color input: two `input` events, then `change`, gives one pair around two changes.
- Number field: focus, type `2015`, blur gives one pair.
- Bar click, add, remove, reverse and preset each give one change and no gesture calls.
- Unmount mid-drag sends `'end'`.
- `undo` prop: the buttons are disabled to match `canUndo` and `canRedo`. ⌘Z on a focused handle calls `undo` once, and ⇧⌘Z calls `redo` once. ⌘Z in the number field calls neither. After an undo that removes the focused handle, focus is still inside the editor.
- Without `undo`, no buttons render, and ⌘Z on a handle isn't prevented.
- Snapping:
  - Setup: `value: 'viridis'`, `domain: [2012, 2026]`, `step: 1`.
  - Focus the second handle (at 2013.4) and set its color to `#ff0000` through the color input.
  - The changed ramp's stops are a literal list at 2012, 2013, 2015, 2016, 2018, 2019, 2020, 2022, 2023, 2025 and 2026. Each is viridis' color at that year, written out, except 2013's, which is `#ff0000`.
  - Over `domain: [2012, 2015]`, the 11 stops come out as one per year, 4 in all.

## Done when

- Released, with the README's props table updated (`onGesture`, `undo`, the snapping rule).
- path is told the SHA, so it can wire `useUndoable` into its year-colors editor once undo-redo-versions' hook is released too. The two can land in either order: `onGesture` and `undo` are unused until a site passes them.

[undo-redo-versions]: https://github.com/runsascoded/undo-redo-versions
