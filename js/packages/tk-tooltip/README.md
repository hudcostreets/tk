# `tk-tooltip`

A React tooltip on [Floating UI]. It opens on hover and on keyboard focus, and Escape closes it. Options let the pointer move into it, pin it open with a click, target a whole table cell, or open neighbors at once. It also comes as renderers for the tooltip slots in other libraries: use-kbd's `SpeedDial` and `ShortcutsModal`, `@rdub/file-tree`, and `tk-multi-select`. A `HoverCard` opens richer content over a link: who someone is, or a small map of a place.

```tsx
import { Tooltip } from 'tk-tooltip'
import 'tk-tooltip/style.css'

<Tooltip content="Entries"><button aria-label="Entries">▲</button></Tooltip>
```

`js/demo` shows each setting: `pnpm dev` there, then http://localhost:5445.

## `Tooltip`

| Prop | |
|---|---|
| `content` | What the tip says: any React content, or a function returning it, called only while the tip is open (as a component of its own, so it may use hooks). Without it (`null`, `undefined`, `false`, `''`), `children` render alone |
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

## `HoverCard`

A card over a link, as GitHub's over user and repo links: who someone is, or a small map of a place. The pointer rests on the link (`delay`, 400 ms), or keyboard focus lands on it, and the card opens. It stays 200 ms after the pointer leaves (`closeDelay`), so the pointer can move into it, and as long as keyboard focus is in it. Tab from the link goes into an open card, and from its last link on to what follows the link. Escape closes it, and from inside the card goes back to the link. A click still goes where the link goes, and a tap does too, opening no card: so a card shouldn't hold the only copy of what it says. The page it links to should have all of it.

```tsx
import { HoverCard } from 'tk-tooltip'

<HoverCard content={() => <PersonCard id={id} />} onIntent={() => void queryClient.prefetchQuery(personQuery(id))}>
  <a href={`/people/${id}`}>{name}</a>
</HoverCard>
```

| Prop | |
|---|---|
| `content` | What the card shows. A function is called only while the card is open, as a component of its own, so it may use hooks: a query for what it shows then runs when a card opens, not for every link on the page. Without content, `children` render alone |
| `children` | What the card is about, usually a link. As with `Tooltip`, one element gets the card's ref and handlers and keeps its own. Anything else is wrapped in a focusable `<span class="tk-card-ref">` |
| `onIntent` | Called as the pointer enters (not a finger), or keyboard focus lands, before the delay ends: start fetching then, and the card opens full. It's called on each entry: with react-query, give the query a `staleTime`, or `prefetchQuery` fetches again each time |
| `placement` | `'top-start'`: above the link, aligned with its start, or below it where there's no room |
| `delay`, `closeDelay` | `400`, `200` |
| `width` | Pixels, or any CSS length: sets `--tk-card-width` (default `20em`). It narrows where the viewport has less room |
| `arrow` | Draw an arrow to the link |
| `cardProps` | Attributes for the card's element, e.g. an `aria-label`. The card is a non-modal `dialog`, and the link says it has one (`aria-haspopup`, and `aria-expanded` while it's open) |

In a `TooltipGroup`, once one of its tips or cards is open, the next card opens at once, as tips do. Otherwise a card waits its own delay, not the group's. Opening at once leaves `onIntent` no head start, so a card whose data is still on its way shows what its content shows while loading.

A focus that comes from a click or tap opens no card, as with tips: the browser doesn't count it as visible (`:focus-visible`). happy-dom does, so a test of a tap there should say otherwise, as tk-tooltip's own do. Checked with Playwright as a Pixel 7: a tap on a card's link goes there, and opens no card.

## `TooltipGroup`

Around the page, or a row of buttons, or a table: once one tip is open, moving onto another opens it at once, so scanning a row doesn't wait out the delay at each. Its `delay` replaces the tips' own (default `80`). A `HoverCard` in it keeps its own, but opens at once while another tip or card in the group is open.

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

`HoverCard`'s:

| Variable | Default |
|---|---|
| `--tk-card-width` | `20em`, or a card's `width`. It also stays inside the viewport |
| `--tk-card-bg`, `--tk-card-fg`, `--tk-card-border` | The tip's: `--tk-tip-bg`, `--tk-tip-fg`, `--tk-tip-border`, so a theme that sets those sets both |
| `--tk-card-padding`, `--tk-card-font-size`, `--tk-card-line-height`, `--tk-card-radius`, `--tk-card-shadow` | `0.75em 1em`, `0.875rem`, `1.45`, `8px`, a deeper shadow than a tip's |
| `--tk-card-z` | `--tk-tip-z` |

Classes, for anything else: `.tk-tip` (with `data-interactive`, `data-pinnable` and `data-pinned`), `.tk-tip-arrow`, `.tk-tip-ref` (with `data-pinnable`); `.tk-card`, `.tk-card-arrow`, `.tk-card-ref`.

## Size

Floating UI is most of it: about 18 kB gzipped for everything `Tooltip` uses, or 12 kB for `AnchorTooltip`'s part alone. A site that imports only `AnchorTooltip` gets the smaller one, since bundlers drop what's unused. Once any page uses `Tooltip`, though, bundlers put all of Floating UI in a chunk shared with the page that uses `AnchorTooltip`, since it's one module. Putting `AnchorTooltip` in a module of its own would save under 1 kB of that (measured with Vite 8, 2026-12-27), so it isn't split.

`HoverCard` adds about 4 kB gzipped, mostly Floating UI's focus manager, which Tab into a card needs. Only sites that import `HoverCard` get it: a bundle of `Tooltip` alone has none of it (measured with Vite 8, 2026-12-29).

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
