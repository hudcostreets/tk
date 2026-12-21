# `tk-multi-select`: gaps found adopting it in path

From path's session, 2026-12-20. path swapped its five pickers and its baseline "disruptions excluded" dropdown to `tk-multi-select` (dist `3a2c019`; path's `specs/done/tk-multi-select.md` has the details). It works, with these four workarounds or gaps.

## 1. Apps can't mark the list's portal

pltly unpins a plot's soloed trace on any click outside elements marked `data-pltly-keep-pin`. path's old dropdowns sat inside rows with that attribute; the package's list renders in a Floating UI portal under `<body>`, so a click in it unpinned first. With only Christopher St selected, unchecking it gave "all but Christopher" (`?s=-c`), not all stations.

path works around it with a `MutationObserver` on `<body>` that adds `data-pltly-keep-pin` to each `[data-floating-ui-portal]` as it appears (`www/src/floating-keep-pin.ts`). Either fix would replace that:

- A prop for the list's container: extra attributes (e.g. `panelProps`), or a portal `root` to render into.
- pltly treating Floating UI portals as inside its keep-pin region (a pltly spec, if that's the better home).

## 2. "only" shares its background with the row's hover

`.tk-ms-only`'s background is `--tk-ms-hover`, so with an opaque hover color the pill vanishes into the hovered row. path overrides it in `plot.scss`. It needs its own variable (e.g. `--tk-ms-only-bg`), defaulting to something visible on a hovered row. path's `button` rules also outrank `.tk-ms-only`; a slightly more specific selector, or `:where()` on path's side, would settle that.

## 3. No width cap on the list

Labels never wrap and the panel has no `max-width`, so path's disruption notes made the list ~436px wide, past a 390px phone. path caps `.tk-ms-panel` and lets labels wrap. A default `max-width: min(<something>, calc(100vw - 16px))` with wrapping labels would cover it.

## 4. Default state looks filtered

The "filtered" border shows whenever not every item is selected. path's Day Types default to 3 of 4 (Holiday off), so the default view looks filtered. A prop for the default selection (border only when the value differs from it), or one to turn the border off, would fix it.

## Also from path

- path uses `empty="lock"` for Day Types (the last one can't be unchecked, as its entries-vs-exits chips behave); `'all'` would select Holiday too, which isn't path's default. If `empty` grows a "reset to default" mode, that would fit too.

## Done (tk, 2026-12-20)

1. **`panelProps`:** attributes for the list's element, `data-*` included, merged through Floating UI's `getFloatingProps` (`className` adds to `tk-ms-panel`; `style` yields to the list's position). path can pass `panelProps={{ 'data-pltly-keep-pin': '' }}` to each picker. Its `MutationObserver` can go unless its own `Tooltip`s need it. Not changed in pltly: a prop is enough here, and pltly can't tell which portals belong to a plot's controls.
2. **`--tk-ms-only-bg`**, default `currentColor` at 12%, no longer tied to `--tk-ms-hover`, so the pill shows over an opaque hovered row (checked with path's `#3a3a5a`). The specificity isn't raised: path's `:root[data-theme] button` rules are (0,2,1), and beating them would make every override need (0,3,0). It's the same clash path's comment on MUI's selected tint works around. The README says to wrap such rules in `:where()`. In path, that is `:where(:root[data-theme="dark"]) button`, which would let both `.tk-ms-only` and MUI's classes win.
3. **Width:** `max-width: min(var(--tk-ms-max-width, 24em), <room>)` with wrapping labels; `max-height` likewise. `<room>` is measured by Floating UI's `size` middleware, not `100vw`: at a 300px desktop viewport `100vw - 16px` ran 7px under the scrollbar and scrolled the page sideways. Checked at 300 and 390px wide and 800×300.
4. **`defaults`** (default: all): `data-filtered` only when the selection differs from them, as sets. Pass `[]` for the exclusion list. And `empty="default"`, which resets to `defaults` when the last item is unchecked, and is the top row's action when everything is checked.

Also: `locked` is now "a checked row whose click would change nothing", for any `empty`, and takes `(all, selected, values, empty, defaults?)`. path doesn't import it.
