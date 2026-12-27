# `tk-multi-select`

A React dropdown of checkboxes. Items can be gathered into groups, which can overlap (a station on two lines) or be nested among the items (Weekend over Saturday and Sunday). Every row has an "only" button. You choose what unchecking the last item does.

```tsx
import { MultiSelect } from 'tk-multi-select'
import 'tk-multi-select/style.css'

<MultiSelect
  label="Stations"
  items={[{ value: 'hob', label: 'Hoboken', color: '#4d92fb', href: '/station/hob' }, …]}
  groupSections={[{ heading: 'Lines', groups: [{ label: 'HOB–33', values: ['hob', 'chr', '33s'] }, …] }]}
  selected={stations}
  onChange={setStations}
/>
```

`js/demo` shows each setting: `pnpm dev` there, then http://localhost:5445.

## Props

| Prop | |
|---|---|
| `items` | `{ value, label?, color?, href?, tip? }`. `color` draws a swatch, which also solos the item when clicked |
| `selected`, `onChange` | `onChange` gets the new selection in `items`' order |
| `label` | Plural noun: "All Stations", "3 Stations" |
| `empty` | What unchecking the last checked item does: `'all'` (default) checks them all again, `'default'` checks `defaults`, `'lock'` won't uncheck it, `'allow'` leaves none. An empty `selected` shows as all (as `defaults` under `'default'`, as none under `'allow'`) |
| `defaults` | The app's default selection (default: all). The button looks filtered only when the selection differs from it: pass `[]` for an exclusion list |
| `groupSections` | `{ heading?, groups }[]`, above the items. A group is `{ label, values, color? }`; its checkbox shows "some" when partly selected |
| `nestedGroups` | Groups shown among the items, each where its first member would be, with its members indented under it |
| `summary` | The button's text, when it returns one. Default: "All …", "No …", the one item's label, or a count |
| `renderLink` | Draws an item's `href` (to use the app's router). Default: `<a>↗</a>` |
| `Tip` | A tooltip component, `({ content, children }) => …`, for items' `tip`s |
| `disabled`, `placement`, `className` | `className` goes on the button |
| `panelProps` | Attributes for the list, which is in a portal under `<body>`: e.g. `{ 'data-keep-pin': '' }`, for an app's click-outside handler to recognize. `className` adds to `tk-ms-panel` |

`check`, `toggle`, `locked`, `solo`, `shown`, `ordered` and `same` are the selection rules on their own, for anything else that selects this way (a legend, a map).

## Keyboard and screen readers

The button opens a non-modal dialog and focus moves into it. Tab reaches every checkbox and "only" button; Escape or a click outside closes it, and focus returns to the button. The button's name includes `label` ("Stations: 3 Stations"), so it reads right even when `summary` returns "Weekdays".

## Styling

The list is in a portal, so set these on `:root` or a theme selector, not on an ancestor of the button. Defaults follow `color-scheme`.

| Variable | Default |
|---|---|
| `--tk-ms-button-bg`, `--tk-ms-button-fg` | The button: `transparent`, and `--tk-ms-fg` if set, else `inherit` |
| `--tk-ms-button-padding` | `0.3em 0.6em` |
| `--tk-ms-bg`, `--tk-ms-fg` | The list: `Canvas`, `CanvasText` |
| `--tk-ms-border`, `--tk-ms-divider` | `currentColor` at 30%, 20% |
| `--tk-ms-hover`, `--tk-ms-active` | `currentColor` at 10%, 6% |
| `--tk-ms-muted` | `currentColor` at 60%: headings, "only" |
| `--tk-ms-only-bg` | `currentColor` at 12%: the "only" pill, which shows over an opaque `--tk-ms-hover` too |
| `--tk-ms-filtered` | The button's border while not everything is selected |
| `--tk-ms-font-size`, `--tk-ms-radius`, `--tk-ms-shadow` | `0.875rem`, `4px`, a soft shadow |
| `--tk-ms-z` | `1000` (above Leaflet's panes) |
| `--tk-ms-max-width`, `--tk-ms-max-height` | `24em`, `320px`. The list also stays inside the viewport, and long labels wrap |
| `--tk-ms-swatch-radius` | `2px`; `50%` for dots |

The rules are single classes, so an app can override them easily. That also means an app's own element rules win when they're more specific, like a themed `:root[data-theme="dark"] button` over the "only" buttons. Wrap those in `:where()`, e.g. `:where(:root[data-theme="dark"]) button`.

Classes, for anything else: `.tk-ms-button`, `.tk-ms-panel`, `.tk-ms-row` (with `data-active` for a fully selected group, `data-nested`), `.tk-ms-only`, `.tk-ms-swatch`, `.tk-ms-heading`, `.tk-ms-link`.

## Where it came from

path's `www/src/MultiSelect.tsx` and the API in pltly's `specs/controls.md`, plus ctbk's Escape and item order, and hbt's flip near the bottom of the page and locked last item. The "only" links are now buttons, so keyboard users can reach them.
