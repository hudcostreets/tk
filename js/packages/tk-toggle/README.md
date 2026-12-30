# `tk-toggle`

A React row of options, at most one on: a `<fieldset>` of native radios, each laid invisibly over its label. Arrow keys, a single tab stop, and "2 of 3, selected" in screen readers come from the browser. Options show an icon or text, by a site-wide setting, and each can have a tip. `ToggleButton` is one on/off button in the same look.

```tsx
import { Toggle } from 'tk-toggle'
import 'tk-toggle/style.css'

<Toggle
  aria-label="Plot mode"
  options={[
    { value: 'lines', label: 'Lines', icon: <LinesIcon /> },
    { value: 'stack', label: 'Stacked', icon: <StackIcon />, tip: 'Stacked bars' },
  ]}
  value={mode}
  onChange={setMode}
  Tip={Tooltip}
/>
```

`js/demo` shows each setting: `pnpm dev` there, then http://localhost:5445/#tk-toggle.

## `Toggle`

| Prop | |
|---|---|
| `options` | `{ value, label, icon?, tip?, disabled?, className? }`, below |
| `value`, `onChange` | The option that's on, and what picking another does. Picking the one that's on, or a disabled one, does nothing. `null`, or a value no option has, leaves none on: a range picked by hand, which no preset matches, say. Tab then stops on the first option, and a click or an arrow key picks one |
| `legend` | The group's name, shown before the options, or above them (`--tk-tg-direction: column`). Without one, give the group an `aria-label` |
| `show` | `'icons'` (the default) or `'text'`: usually the site's setting, below |
| `Tip` | A tooltip component, `({ content, children }) => …`, such as `tk-tooltip`'s `Tooltip` or a site's wrapper of it. It wraps the option's `<label>`; the `aria-describedby` it adds goes on the radio, so a screen reader reads the tip with the option. Without one, a tip that's a string becomes the option's `title` |
| `look` | `'buttons'` (the default): joined buttons. `'pills'`: separate buttons, with a gap between them, wrapping when the row is full. `'dots'`: the browser's own radio buttons |
| `name` | The radios' `name`. Default: from React's `useId` |

Anything else, such as `className`, `aria-label`, `disabled` (the whole group) or `data-*`, goes on the `<fieldset>`.

| Option field | |
|---|---|
| `value` | A string |
| `label` | The option's name: any React content. Shown as text; while the icon shows, it names the option for screen readers and is its tip. For a second line, such as a period's hours, put it in the label and style it, e.g. `label: <span className="period">Peak <small>6–10 am</small></span>` with `.period small { display: block }` |
| `icon` | Shown instead of `label` while `show` is `'icons'`. Options without one always show their label |
| `tip` | The option's tip, instead of `label`. Shown whichever `show` is |
| `disabled` | Shown, but can't be picked. Its `tip` can say why, and still opens on hover, and on keyboard focus: the radio is `aria-disabled`, not `disabled`, so arrow keys still reach it, and screen readers say it's unavailable. Better than leaving an option out: a toggle that keeps its options keeps its width, so the buttons don't move under the pointer |
| `className` | A class for the option's `<label>`, which also has `data-value` |

A picked option keeps focus, on its radio, an `<input>`. A site whose keyboard shortcuts skip any focused `<input>` (so typing in a field doesn't fire them) stops taking them after a click on an option. Skip only text fields: `<input>`s other than checkbox, radio, range, color and button types, `<textarea>`, `<select>` and `[contenteditable]` (found by gify).

## `ToggleButton`

One on/off button, `<button aria-pressed>`, drawn like one of the joined buttons: a "Notes" or "Annotations" switch, or ▶.

```tsx
<ToggleButton label="Play" icon={<PlayIcon />} pressed={playing} onChange={setPlaying} Tip={Tooltip} />
```

| Prop | |
|---|---|
| `pressed`, `onChange` | On or off, and what a click does: `onChange(!pressed)` |
| `label`, `icon`, `tip`, `show`, `Tip` | As for an option: the icon shows while `show` is `'icons'` (the default), `label` names it, and `tip` (or `label`, while the icon shows) is its tip |
| `disabled` | Shown, but can't be pressed. Like a disabled option, it's `aria-disabled`, so it still takes focus and its tip can say why |

Anything else goes on the `<button>`. Its own `onClick` runs first, and `event.preventDefault()` there cancels the change.

## Icons or text, site-wide

`showSetting(key)` keeps the setting in `localStorage` under the site's `key`, and `useShow()` gives it to a component. Make one per site, and wrap `Toggle` once:

```tsx
import { showSetting, Toggle as TkToggle, type ToggleProps } from 'tk-toggle'
import { Tooltip } from './Tooltip'

export const show = showSetting('hbt:control-style')

export function Toggle<V extends string>(props: ToggleProps<V>) {
  return <TkToggle Tip={Tooltip} show={show.useShow()} {...props} />
}
```

A call can still pass its own `show`. The setting also has `get()`, `set('icons' | 'text')`, `toggle()` and `subscribe(listener)`, for the site's own controls. With [use-kbd]:

```tsx
useAction('controls:show', {
  label: 'Buttons: icons / text', group: 'Controls', keywords: ['icons', 'text', 'labels', 'buttons'],
  defaultBindings: ['shift+i'], handler: show.toggle,
})

const to = show.useShow() === 'icons' ? 'text' : 'icons'
const action: SpeedDialAction = { key: 'show', label: `Show button ${to} (Shift+I)`, icon: <ShowIcon to={to} />, onClick: show.toggle }
```

A change reaches the site's other tabs, and every copy of this package on the page (a site's own and one bundled by another library, say): it's announced as a `storage` event in this tab too. Where `localStorage` can't be written, as in some private windows, it still works in this tab. A stored value other than `'icons'` or `'text'` reads as the fallback, `showSetting(key, fallback)`: `'icons'` by default.

## Styling

Set these on the toggle, an ancestor, or `:root`. Defaults follow the text color, with hbt's and njt's blue for the option that's on.

| Variable | Default |
|---|---|
| `--tk-tg-on-bg`, `--tk-tg-on-fg` | `#4a6fa5`, `#fff`: the option that's on (the dot's color, with `look="dots"`) |
| `--tk-tg-on-border` | `--tk-tg-on-bg`: the border of a pill that's on, and of a pressed `ToggleButton` |
| `--tk-tg-bg`, `--tk-tg-fg` | `transparent`, `inherit` |
| `--tk-tg-hover-bg` | `currentColor` at 10% |
| `--tk-tg-border` | `currentColor` at 40%, around the row and between options, or around each pill |
| `--tk-tg-focus` | `currentColor`: the outline of a focused option |
| `--tk-tg-font-size`, `--tk-tg-radius` | `0.875rem`, `4px` |
| `--tk-tg-pill-radius`, `--tk-tg-pills-gap` | `--tk-tg-radius`, `0.3em`: each pill's corners, and the gap between pills |
| `--tk-tg-white-space` | `nowrap`. `normal` lets a long label wrap in a narrow row, instead of being cut off |
| `--tk-tg-padding`, `--tk-tg-icon-padding` | `0.3em 0.6em` for text, `0.3em 0.45em` for icons |
| `--tk-tg-disabled-opacity` | `0.4` |
| `--tk-tg-direction`, `--tk-tg-align`, `--tk-tg-gap` | `row`, `center`, `0.4em`: the legend and the options. `column` puts the legend above |
| `--tk-tg-options-direction` | `row`. `column` stacks the options, in any look; joined buttons then have dividers between rows |
| `--tk-tg-legend-font-size`, `--tk-tg-legend-fg` | `0.85em`, `inherit` |
| `--tk-tg-dots-gap` | `0.8em`, between options with `look="dots"` |

The rules are single classes, so an app can override them easily. That also means an app's own `button` rules win where they're more specific: Vite's starter CSS has `button:hover { border-color }` and themed `button` colors, which gave path's `ToggleButton`s a purple hover border and hid their pressed color. Wrap such rules in `:where()` (`:where(button:hover)`), or leave tk's buttons out (`button:not(.tk-tg-button)`, as path does).

Classes, for anything else: `.tk-tg` (with `data-look`), `.tk-tg-legend`, `.tk-tg-options`, `.tk-tg-option` (with `data-value`, and `data-icon` while it shows its icon), `.tk-tg-radio` (each option's radio, which the rules for on, off, disabled and focused key on), `.tk-tg-icon`, `.tk-tg-button` (with `aria-pressed`).

Put another control beside a toggle, not in an option's label: a `<label>` may hold no control but its own, and in the buttons and pills looks the radio covers its option, so a control in it wouldn't get clicks. crashes' holiday picker sits beside its Columns toggle. To share the row's width equally, as njt's do: `.tk-tg-option { flex: 1 1 0 }`.

The joined buttons' dividers are a 1px shadow on each option's leading edges, which the row clips at its border. They don't depend on the options being siblings, so a `Tip` may wrap each option in an element of its own.

## Where it came from

Six sites' toggles: njt's `Segmented` (the native radios), hbt's `Toggle` (icons or text, tips, disabled options, and the setting in `lib/control-style.ts`), ctbk's `Seg` and `Radios` (the dots), path's MUI `ToggleButtonGroup`s, and disky's by hand.

Changed on the way:
- **Native radios** for all of them. ctbk's `Seg` and disky's are buttons with `role="radio"`, which announces a radio group without the arrow keys; hbt's and path's announce separate buttons, pressed or not.
- **The setting reaches other copies of the package** on the page, not only other tabs: hbt's updated its own listeners directly, which another copy wouldn't hear.
- **The tooltip is passed in**, as in `tk-multi-select`, rather than this package depending on `tk-tooltip`. A site's tips then look the same everywhere, wrapper settings included (path's arrow and pin attribute).

[use-kbd]: https://github.com/runsascoded/use-kbd
