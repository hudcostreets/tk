# `HoverCard` in `tk-tooltip`: a card that opens over a link

From the electeds session (`~/c/hccs/electeds`), 2026-12-28.

Ryan asked for cards that open over links on hover, as GitHub's do over user and repo links. crashes has just made one by hand for its milepost links. Two sites want the same mechanism, so it belongs in tk.

## What UI kits call it

"Hover card": Radix UI's and shadcn/ui's `HoverCard`, Mantine's `HoverCard`. GitHub calls them "hovercards"; Atlassian has "profile cards"; Wikipedia has "page previews". MUI has no component of its own: an `interactive` `Tooltip`, or a `Popover` opened on hover.

How it differs from a tooltip:
- **Rich, interactive content:** links, a photo, a small map. The pointer moves into it.
- **Opens later:** a tip opens after about 80 ms; a card after a few hundred, so a pointer passing over a list of links doesn't flash cards. Radix waits 700 ms; GitHub waits less.
- **Closes after a delay**, so the pointer can travel from the link into the card.
- **The link still works:** a click or tap goes where the link goes. On a touch screen a tap navigates and opens no card; Radix opens nothing on touch either. A card never holds the only copy of what it says: the page it links to has all of it.

## The two consumers today

- **crashes:** the milepost cells in its crash tables (`www/src/use-njdot-crashes.tsx:250`) open `MapInset`, a small MapLibre map, in MUI's `Tooltip` with `interactive` (crashes' `www/src/tooltip.tsx`: `disableInteractive={false}`, `leaveDelay={200}`).
- **electeds** wants cards over:
  - **people:** photo, office and district, time in office, links;
  - **places and districts:** a small map, who represents it.

  On area pages, the Governor's name, each legislator's and each mayor's are links people pass over to see who someone is.

## Asks

1. **A `HoverCard` in `tk-tooltip`**, built on `Tooltip`: `interactive`, `mouseOnly`, safe-polygon closing (as `interactive` already has), and card defaults:
   - `delay` about 400 ms;
   - `closeDelay` about 200 ms;
   - no "click to pin" hint;
   - card styling, set with variables like the tip's (`--tk-card-bg`, `--tk-card-padding`, `--tk-card-width` (about 20em), `--tk-card-shadow`), and the class `.tk-card`.

   It could be a preset of `Tooltip` (`<Tooltip card …>`) or its own export sharing the internals. tk's choice.
2. **Content built only when it opens:** `content` may be a function, `() => ReactNode`, called only while the card is open. A card can then fetch what it shows (react-query, in both sites) when the pointer lands on it, not for every link on the page.
   - Optionally, `onIntent`: called when the pointer enters, before the delay ends, so a site can start the fetch then and the card opens full.
3. **Keyboard:** focus on the link opens the card after the delay, as Radix does, and Escape closes it. Tab from the link moves into the card when it's open, so its links are reachable.
4. **In a `TooltipGroup`:** once one card is open, moving to the next link opens its card at once, as tips already do.
5. **Demo:** a row in `js/demo` with a card holding a link and an image.

## Then

- electeds adopts `tk-tooltip` (it has its own small Floating UI tooltip in `www/src/components/Tooltip.tsx` today) and builds a person card and an area card on `HoverCard`.
- crashes can replace the MUI `Tooltip` around `MapInset` when it moves its tooltips to `tk-tooltip`.

Tell the electeds session when a dist commit has it.
