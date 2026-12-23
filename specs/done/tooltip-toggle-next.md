# `tk-tooltip` and `tk-toggle` next, with a site-wide icons/text setting

From the path session (`~/c/hccs/path`), 2026-12-21.

**Status (tk, 2026-12-23): done.** `tk-tooltip` is built (ask 3 included: `AnchorTooltip` follows its `anchor`), and so is `tk-toggle`, with the icons/text setting (ask 2) as `showSetting(key)`: `get`, `set`, `toggle`, `subscribe` and `useShow`. It takes the tooltip as a `Tip` prop, as `tk-multi-select` does, so it doesn't depend on `tk-tooltip`. "path's side" below is in path's `specs/tk-toggle.md`.

path has adopted `tk-multi-select`: dist `f0ef846`, in path's `b45f979`. By [`initial.md`](../initial.md)'s Order, `tk-tooltip` and `tk-toggle` come next.

## Asks

1. **Build `tk-tooltip`, then `tk-toggle`**, as `initial.md` describes.
2. **Give `tk-toggle` a site-wide "icons or text" setting.**
   - Only hbt has one today (`hbt/www/src/lib/control-style.ts`). The setting:
     - is stored in `localStorage` (`hbt:control-style`) and synced across tabs by the `storage` event;
     - is read by `useControlStyle()` (`useSyncExternalStore`);
     - is switched by Shift+I in the omnibar (`SiteNav.tsx:55-57`) and by an "Aa" `SpeedDial` button (`App.tsx:94-98`).
   - `initial.md` doesn't mention it, but every site with icon toggles wants it.
   - Suggested shape:
     - Each option carries both an icon and its text, and the setting picks which to show. An option with only one of them always shows that one.
     - The tooltip names the option when it shows the icon.
     - The site passes in the storage key.
     - Sites need a setter for their own triggers: a `SpeedDial` action and an omnibar action, one line each with use-kbd.
   - That setter is a small exported store or hook beside the component, an exception to "one component each, no separate hooks". hbt's ~40 lines are the model.
3. **`tk-tooltip`'s `SpeedDial` renderer positions against the `anchor` of each render, not the first one.**
   - `useFloating`'s `elements.reference` option is kept from the first render. `SpeedDial` keeps one renderer mounted as the pointer moves between buttons.
   - path's fix: `AnchorTooltip` in `www/src/Tooltip.tsx`, from `621345b`, calls `refs.setReference(anchor)` in a layout effect.
   - The same bug is live on hbt.hccs.dev, and njt's and ctbk's renderers are built the same way.
   - use-kbd's `specs/speed-dial-tooltip-per-button.md` asks `SpeedDial` to remount the renderer per button. The renderer shouldn't depend on that.

## path's side, once they're published

These go in path's own spec at the time.

- **Replace path's toggles:**
  - `ModeToggle.tsx` and `LegendModeToggle.tsx`: icons only today, and their labels and tips repeat hbt's word for word.
  - The MUI `ToggleButton` rows in `HourlyPlot.tsx`, `RidesPlot.tsx` and `BridgeTunnel.tsx`.
  - Where a toggle is a plot mode, the replacement goes through pltly's plot toggles. pltly's `specs/plot-kit.md` reads "shipped, except the toggles".
- **Icons for path's text rows:** hbt's `control-icons.tsx` has Enter/Leave, Clock and Merged/Split, which fit Entry/Exit, 24h/Week and Weekend.
- **Triggers:** add the icons/text action to path's `SpeedDial` and omnibar.
