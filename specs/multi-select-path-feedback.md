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
