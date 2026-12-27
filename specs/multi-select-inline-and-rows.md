# `tk-multi-select`: inline lists, row content, search, panel extras

From Ryan's review of crashes.hccs.dev's NJ DOT chart (crashes branch `svg`, reviewed at `http://m3:4017`). crashes has four hand-rolled multi-selects (`www/src/njdot/Checklist.tsx`, `CountyDropdown.tsx`, `MakeDropdown.tsx`, `MunicipalityDropdown.tsx`), with no "only", no groups, and their own keyboard handling. Ryan wants one MultiSelect that "handles the bones, a11y, etc., and lets users flexibly make powerful MS widgets (always-visible list of checkboxes vs. open/close dropdown, optional per-row rendering, groups, even map brushing and similar extras)". `tk-multi-select` already has the bones: groups, "only", the `empty` rules, keyboard and screen-reader support. Below is what crashes needs beyond them. crashes then replaces all four of its own with it.

## 1. Inline: the list without the dropdown

crashes shows Severity (Fatal / Injury / Other) and Victim Type (Driver / Passenger / Pedestrian / Cyclist / Unknown) as always-visible checkbox lists. Ryan wants "only" on those too, in "an always-expanded multi-select control, maybe can be unified impls?"

**Want:** the same component drawn in place: no button, no portal, the rows and group sections as they appear in the panel, in a `<fieldset>` whose `<legend>` is `label`. A prop (`inline` or `variant: 'inline' | 'dropdown'`), or a second export (`MultiSelectList`) sharing the row code. Same selection rules, "only" buttons, swatches, groups, `empty`, `disabled`. Tab order goes through the checkboxes and "only" buttons, as in the panel.

## 2. Row content: a count, or anything

crashes' Make list shows each make's statewide count ("Ford 1.2M"), most common first. Ryan: "I like the totals shown there… Maybe it should support an arbitrary component for rendering each row?"

**Want:**
- `item.detail?: ReactNode`: secondary text, right-aligned and muted (`--tk-ms-muted`), e.g. a count. This covers the common case.
- `renderItem?: ({ item, checked, defaultNode }) => ReactNode` for anything else (an icon, a sparkline). It's called per row; returning `defaultNode` keeps the stock row. It should be the same `defaultNode` hook pattern as file-tree's `renderCell`. tk keeps the checkbox, "only" and the row's hit area; the hook only draws the label part.

## 3. Search

crashes' Make list has ~200 makes, with a search box at the top of the panel that filters rows by label.

**Want:** `searchable?: boolean | number`: a filter box at the top (`true`, or only when there are more than N items). It filters items and group rows by label, case-insensitively, and focus starts in it when the panel opens. Arrow-down moves to the first row. When the box has a query, "only" and the group checkboxes act on the visible rows.

## 4. Extras in the panel, and a shared selection

Ryan also wants "map brushing and similar extras": e.g. a small map of NJ's towns above the Municipality list, where clicking or dragging over towns selects them.

**Want:** `header?: ReactNode` and `footer?: ReactNode`, drawn inside the panel (and inside the inline list), above and below the rows. Then a consumer can put a map, a "Reset" link or a note there. The selection rules are already exported (`check`, `toggle`, `solo`, …), so a map in `header` can call `onChange` with the same rules. Nothing map-specific belongs in tk.

## 5. A reason when disabled

crashes disables Victim Type while the chart stacks by Make, and will disable more as legend pins take over a filter. Today a disabled control gives no reason.

**Want:** `disabled?: boolean | string`. A string disables the control and becomes its tip: through `Tip` when given, else `title`, and `aria-describedby` either way.

## Already there, for the record

- **County groups:** crashes will group counties by their metropolitan planning organization (NJTPA's 13, DVRPC's 4, SJTPO's 4), which `groupSections` covers.
- **"All" wording:** `summary` covers "All" instead of "All Counties".
