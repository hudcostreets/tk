# `tk-tooltip`

A React tooltip on [Floating UI]. It opens on hover and on keyboard focus, and Escape closes it. Options let the pointer move into it, pin it open with a click, target a whole table cell, or open neighbors at once. It also comes as renderers for the tooltip slots in other libraries: use-kbd's `SpeedDial` and `ShortcutsModal`, `@rdub/file-tree`, and `tk-multi-select`.

```tsx
import { Tooltip } from 'tk-tooltip'
import 'tk-tooltip/style.css'

<Tooltip content="Entries"><button aria-label="Entries">▲</button></Tooltip>
```

`js/demo` shows each setting: `pnpm dev` there, then http://localhost:5445.

## `Tooltip`

| Prop | |
|---|---|
| `content` | What the tip says: any React content. Without it (`null`, `undefined`, `false`, `''`), `children` render alone |
| `children` | What the tip is about. One element gets the tip's ref and handlers, keeping its own `onClick` and ref, so it has to pass the ref on to a DOM element; in development, a console warning names a component that doesn't (development as the bundler's `process.env.NODE_ENV` says, as for React; production builds drop the warning). Anything else (text, several elements) is wrapped in a `<span class="tk-tip-ref">` |
| `placement` | `'top'` by default, `'right'` with `cell` |
| `delay` | Milliseconds of hover before it opens: `80`. Keyboard focus opens it at once; a click's focus doesn't, since a button keeps focus after it's clicked |
| `closeDelay` | Milliseconds it stays after the pointer leaves: `0`. A little keeps a list of flush targets (user chips, say) from flickering as the pointer scans down it |
| `interactive` | The pointer can move into the tip, to select or click what's in it |
| `pinnable` | A click on the target pins the tip open, and makes it interactive. Another click, Escape or a click elsewhere lets go. The tip says so underneath (`--tk-tip-pin-hint`) |
| `cell` | The enclosing `<td>` or `<th>` is the target, so a column of tips leaves no gaps between them, and the tip goes to the right, where it doesn't cover the next row. A wrapping `<span>` can then take focus |
| `mouseOnly` | Open on a mouse's hover, not when a finger touches the target |
| `arrow` | Draw an arrow to the target |
| `maxWidth` | The widest this tip may be: pixels, or any CSS length. It sets `--tk-tip-max-width` on the tip |
| `tipProps` | Attributes for the tip's element, which is in a portal under `<body>`: e.g. `{ 'data-keep-pin': '' }`, for an app's click-outside handler to recognize. `className` adds to `tk-tip` |

On a touch screen, a tap opens a tip. After a tap, the browser sends the mouse events a click would (`mouseenter` through `click`), so the tip opens as it does on hover. It stays until a tap elsewhere sends the `mouseleave`. Checked with Playwright as a Pixel 7, on plain, focusable and `interactive` targets, inside a `TooltipGroup` and out. `mouseOnly` turns that off. A page that cancels `touchend` (some map and gesture code does) gets no such events, so its tips don't open on a tap: use `pinnable` there. Testing taps with Playwright's touch emulation (`devices['Pixel 7']`)? Send no mouse events: after a `page.mouse.move` or a `click()`, a `tap()` on that page opens no tip (only pinnable ones, through the click), though a phone, which sends no mouse moves, opens it (found by ctbk).

A disabled `<button>` gets no pointer events in some browsers. To explain why one is disabled, wrap it, or use `aria-disabled` instead.

## `TooltipGroup`

Around the page, or a row of buttons, or a table: once one tip is open, moving onto another opens it at once, so scanning a row doesn't wait out the delay at each. Its `delay` replaces the tips' own (default `80`).

## In other libraries' slots

| Slot | Props it passes | Give it |
|---|---|---|
| use-kbd `SpeedDial`'s `TooltipRenderer` | `{ title, anchor }` | `AnchorTooltip` |
| use-kbd `ShortcutsModal`'s `TooltipComponent` | `{ title, children }` | `TitleTooltip` |
| `@rdub/file-tree`'s `tooltipRenderer` | `{ content, children }` | `Tooltip` |
| `tk-multi-select`'s `Tip` | `{ content, children }` | `Tooltip` |

`AnchorTooltip` positions against the `anchor` of each render, not only the first: `SpeedDial` keeps one mounted as the pointer moves between its buttons. It's placed to the `'left'` by default, and takes `arrow`, `maxWidth` and `tipProps` too.

## `AnchorTooltip` elsewhere

It's for any tip whose hover the page tracks itself: mount it while the tip should show.

- **At a point**, e.g. in a chart: `anchor={pointAt(x, y, within)}`. Without `within`, `x` and `y` are viewport pixels (an event's `clientX`, `clientY`). With it, they're from `within`'s top left corner: in its own units when it's an SVG element (so its `viewBox` scales them), else in pixels. The point follows `within` as the page scrolls.
  ```tsx
  {hover && <AnchorTooltip anchor={pointAt(hover.x, hover.y, svgRef.current)} placement="top" title={`${hover.n} runs`} />}
  ```
- **One tip for a grid of cells**: move its `anchor` to the hovered cell. Floating UI then runs once, not once per cell. The page has to add what `Tooltip` would: Escape to close, and `aria-describedby` on the cell. For a tip per cell, with those, use `Tooltip`'s `cell` in a `TooltipGroup`.

For an app's own settings in every slot, wrap each once, e.g. `const Tip = (props: TooltipProps) => <Tooltip arrow tipProps={KEEP_PIN} {...props} />`.

## Styling

Tips are in a portal, so set these on `:root` or a theme selector. Defaults follow `color-scheme`.

| Variable | Default |
|---|---|
| `--tk-tip-bg`, `--tk-tip-fg` | `Canvas`, `CanvasText` |
| `--tk-tip-border` | `currentColor` at 25%; the arrow's border too |
| `--tk-tip-pinned-border` | `currentColor` |
| `--tk-tip-font-size`, `--tk-tip-line-height`, `--tk-tip-padding`, `--tk-tip-radius`, `--tk-tip-shadow` | `0.8rem`, `1.4`, `0.35em 0.6em`, `4px`, a soft shadow |
| `--tk-tip-max-width` | `24em`, or a tip's `maxWidth`. The tip also stays inside the viewport, and its text wraps |
| `--tk-tip-z` | `10000`: above use-kbd's modals (`9999`), and so inside its shortcuts modal, as well as `tk-multi-select`'s list (`1000`) |
| `--tk-tip-pin-hint`, `--tk-tip-unpin-hint` | `"click to pin"`, `"pinned · Esc or click elsewhere to close"`; on touch screens (`pointer: coarse`), `"tap to pin"`, `"pinned · tap elsewhere to close"`. `none` hides them |

Classes, for anything else: `.tk-tip` (with `data-interactive`, `data-pinnable` and `data-pinned`), `.tk-tip-arrow`, `.tk-tip-ref` (with `data-pinnable`).

## Size

Floating UI is most of it: about 18 kB gzipped for everything `Tooltip` uses, or 12 kB for `AnchorTooltip`'s part alone. A site that imports only `AnchorTooltip` gets the smaller one, since bundlers drop what's unused. Once any page uses `Tooltip`, though, bundlers put all of Floating UI in a chunk shared with the page that uses `AnchorTooltip`, since it's one module. Putting `AnchorTooltip` in a module of its own would save under 1 kB of that (measured with Vite 8, 2026-12-27), so it isn't split.

## Where it came from

Six copies, in ctbk, disky, path, hbt, njt and awair:
- ctbk: tips the pointer can move into.
- disky: pinning, table cells, neighbors opening at once, the width cap, and keyboard focus but not a click's.
- path: the arrow, the `SpeedDial` renderer following its anchor, and the child keeping its own handlers.

Fixed on the way:
- hbt's and njt's didn't open on keyboard focus.
- awair's put a child's own `ref` in place of the tip's, since React 19 passes a ref in `props`. A child with a ref then got a tip that wasn't positioned. path's and ctbk's would do the same on React 19; they're on 18.
- awair's `use-kbd` adapter wrapped its target in a `display: contents` span, which has no box to position against (it measures 0×0).

[Floating UI]: https://floating-ui.com/docs/react
