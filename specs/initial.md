# `tk`: shared code for data sites and the pipelines behind them

**Status:** agreed 2026-12-19; cut down 2026-12-20, after comparing the code each planned package would replace. `tk-cfw`, `tk-multi-select`, `tk-tooltip`, `tk-toggle` and `tk-catalog` are built. Covers [ctbk], [hbt], [path], [crashes] and njt (`~/c/hccs/{ctbk,hbt,path,crashes,njt}`). [disky] (branch `cloud`) and [awair] (`~/c/{disky,awair}`) are there to check that nothing here only suits HCCS. Paths below are in those repos, so re-check them before lifting anything: other sessions are active there.

**Goal:** fixes and features made in one project reach the others, without any project giving up control of how it looks or runs. **Each project keeps its own repo and its own infrastructure**, declared as code wherever possible. What's shared is libraries, pinned by SHA.

## When to share, and when to copy

**Share** when the projects differ only in values they pass in (a schedule, a channel, a list of items), and the code is tricky enough to have bugs.

**Copy** when it's short, or when the differences are in structure or look. Begin each copy with `Copied from <repo>/<path>@<sha>`. A small script (not written yet) can then list what has changed at the source since, so that keeping up doesn't depend on someone noticing.

**Alternatives are welcome**, even with one user so far, if another project could plausibly want them: a new project then picks from a menu of reference implementations (lock the last item, or go back to all). **Undo it** when an option is one project's quirk, or when the options interact so much that the bugs move into them.

Copies do drift without anyone noticing. Found 2026-12-20:
- Of four multi-selects, ctbk's and disky's close on Escape, hbt's and disky's open upward near the foot of the page, and only path's has nested groups.
- The "only" links in path's, ctbk's and hbt's can't be reached by keyboard. disky's are buttons, so they can.
- hbt's and njt's tooltips don't open on keyboard focus; path's, ctbk's, disky's and awair's do.
- ctbk's `Radios` has given each option its own `name` since its first commit (2025-12-21), so arrow keys don't move between them, each is a tab stop, and a screen reader says "1 of 1". crashes' version of the same component fixed that.
- A link naming a section that doesn't exist hides path's and crashes' pages until a 5 s timeout. hbt and njt show them at once.
- ctbk sets `read_replication` on its D1 databases, to get around `pulumi-cloudflare` ≥ 6.21. crashes' eight don't have it, and its version isn't capped.

## What's shared here

Packages are named for what they do, `tk-<package>`, not for a layer such as "ui" or "site". A consumer depends on a package, not on this repo, so being in one repo costs dependents nothing.

| Package | Contents | Start from | Users |
|---|---|---|---|
| `tk-cfw` (TS, for Workers) | `alerts`: rules → change detection → Slack thread. Built | njt `workers/lib/alerts.ts` | njt; then crashes, hbt |
| | `health`: the `/health` format and route. Built | njt `workers/monitor` | njt; then any that add a `/health` |
| | `clock`: start GHA workflows on time. Built | ctbk `gbfs/clock`, disky `infra/cf/cron-dispatch` | path (since 2026-12-21); then ctbk, disky (which has two). Not crashes: its `njsp-snapshot` Worker dispatches the daily when NJSP publishes |
| | `rows-read`: the D1 rows each request reads, in a header, and logged past a per-route budget. Built | crashes `api/src/rows-read.ts` (`specs/d1-rows-read.md` step 4) | crashes; then ctbk, emoji, electeds |
| `tk-multi-select` (React) | Items, overlapping group sections, nested groups, "only" links; plus ctbk's Escape and item order, hbt's flip, and a choice of what unchecking the last item does (below) | path `www/src/MultiSelect.tsx`, with its e2e tests (`www/e2e/multi-select.spec.ts`); the API in pltly's `specs/controls.md`, which this replaces | path, ctbk, hbt, disky |
| `tk-tooltip` (React) | Hover, keyboard focus, dismiss; the renderer use-kbd's `SpeedDial` takes. Options: tips the pointer can move into (ctbk), click to pin open (disky), a table cell as the target, and neighbors swapping at once (disky) | ctbk `www/src/components/Tip.tsx`, disky `site/src/Tooltip.tsx` | ctbk, path, hbt, njt, awair, disky |
| `tk-toggle` (React) | A row of joined buttons, exactly one on. Native radios underneath (below): text or icons, a tooltip per option, disabled options. Colors come from CSS variables | njt `www/src/components/Segmented.tsx`, for the markup; hbt `www/src/components/Toggle.tsx`, for the features | hbt, path, ctbk, njt, disky; pltly's plot toggles |
| `tk-og` (TS, for Workers) | Drawing link-preview cards: font widths, text fitting, rasterizing. And caching: a card that does real work is stored globally (R2, keyed by its data's version, not the deploy), and fetches the same API URLs its page will, so the page is warm when someone clicks through (crashes' `specs/d1-rows-read.md` §3). The cards themselves stay in each project | disky `packages/pages-kit/src/og/{interMetrics,text,render}.ts`, which path's and crashes' `www/worker/og/` began as copies of | disky, path, crashes |
| `tk-catalog` (TS + React) | One `/catalog.json` format for each site's data, a validator, and the Data page's table showing a site's rows beside its peers' (`specs/done/data-catalog.md`) | njt `www/src/lib/catalog.ts`, `www/src/pages/DataPage.tsx` | njt, path; then hbt, ctbk, crashes |

### What differs on purpose, and what doesn't

Code lines, without comments, CSS or call sites. "After" is an estimate.

| | Differs on purpose | Differs by accident | Lines |
|---|---|---|---|
| Multi-select | What's listed (groups, colors, links, a tip per row) and the button's text | Escape, flipping, item order, keyboard access to "only", what unchecking everything does | 490 in 4 → ~200 |
| Tooltip | Whether the tip can be clicked into: hover into it (ctbk), or click to pin it (disky, 16 uses). Table cells as targets (disky, 11 uses; ctbk's parquet viewer and feed-health tables could use them) | Delay (0-120 ms), default side, arrow, keyboard focus | 459 in 7 → ~150 |
| Toggle | Text or icons; joined buttons or plain dots, which is only CSS | Markup, and so the keyboard and screen readers | ~290 in 6, plus disky's 11 by hand → ~60 |

- **One component each, no separate hooks.** `@floating-ui/react` already is the tooltip's logic, and the browser is the toggle's. Only the multi-select has rules of its own (groups, "only", order). They're pure functions, tested without a browser.
- **Content is passed in, and look is CSS variables.** Options as in "When to share" above.
- **Multi-select: `empty` says what unchecking the last item does.** `'all'` goes back to all (disky; path's station and crossing pickers, where an empty selection means all, which also leaves their "Deselect All" doing nothing). `'lock'` won't uncheck it (hbt). `'allow'` leaves none checked, for pages where that means something (ctbk's days allow it now, though it leaves nothing to chart). `'default'` goes back to the app's `defaults` (path's day types, whose default leaves out Holiday, could use it; path chose `'lock'`). Any checkbox, the top row's included, is disabled when clicking it would change nothing.
- **Not shared:** disky's help card (`Explain`, `HelpCard`: the bottom-left panel explaining whatever control is hovered) needs rethinking first. crashes' tooltip stays while it's on MUI.

### `tk-toggle`: native radios

A `<fieldset>` of `<input type="radio">`s, each laid invisibly over its `<label>`, as njt does. Arrow keys, a single tab stop, and "2 of 3, selected" in screen readers then come from the browser. ctbk's `Seg` and disky's are buttons with `role="radio"`, which announces a radio group but leaves out the arrow keys; hbt's and path's announce separate on/off buttons.

- `name` comes from `useId`: two groups on a page that share one act as one group.
- An arrow key selects as it moves. Where a change is slow to apply, the page should debounce it.
- A disabled radio can't take focus, so its tooltip (hbt's say why it's disabled) needs `aria-disabled` and an ignored change instead.
- use-kbd's hotkeys keep working while a radio has focus, since v0.4.0. Any bound to arrow keys would fire as well.
- Choosing any number (path's airports) is checkboxes, and a lone on/off is a button with `aria-pressed`. Neither belongs here.

### Slack messages

Every project posts to Slack, but the messages are of four kinds, and only the first is `tk-cfw`'s:

| Kind | Who | Shared as |
|---|---|---|
| Something is broken, then fixed | njt, ctbk; crashes (stale source, failing ticks, late daily); hbt (page unreachable or changed) | `tk-cfw`'s `alerts` |
| A GHA job failed | ctbk, path, crashes | One action, in `thrds` |
| Still watching, nothing new | hbt, path | `thrds` |
| News: new data, a report published, a rollback | hbt, path, crashes | Each project's own |

crashes' and hbt's alerts never say when the problem is over, and hbt's repeat with every failed check; `alerts` would fix both. crashes is the test: its state is in KV, so it would call `runRules` directly. If it needs options of its own, undo the sharing. ctbk's has grown severities, locking and a monthly report, so it stays separate. awair's go to Pushover, and repeat at growing intervals while a sensor is down. `runRules` has no Slack or R2 in it, so it would fit but for the repeats, which nobody else wants.

### `/health`

Only ctbk and njt have a status page, and the pages are about their own feeds. What's worth sharing is the format, so that one small list of checks, or one watchdog, works for any project. Only ctbk is told if its own monitoring stops.

## What goes in another library

| Piece | Where | Why |
|---|---|---|
| The "Polled N×, last at …" post (hbt, path); the GHA failure notice with streaks and recovery (ctbk `.github/actions/slack-notify`) | `thrds` | It's the Slack layer: transport, threads, app manifests |
| Hiding the page until it has scrolled to the linked section (`useRevealAtSection`, four copies) | `use-prms/sections` | The scroll spy it works with is there already |
| URL codec for sets of enums with group codes | `use-prms` (`specs/codes-param-default-groups.md`) | |
| Plot toggles: mode, #/%, labels | `pltly` (`specs/plot-kit.md`) | Only plots use them. They wrap `tk-toggle` |
| AWS Batch stack: roles, ECR repo, queue, job definitions (ctbk `infra/aws_hccs.py`, crashes `batch/infra`) | `dvx` | Both build nearly the same resources, to the names `dvx.batch` expects |

## What stays copied, or separate

| Piece | Why |
|---|---|
| Nav, themes | Short, and mostly each site's look |
| Maps that zoom on scroll only once clicked (njt and hbt `www/src/lib/focusToZoom.ts`) | Short, and still identical. Share it if a third site wants it |
| US-placed fetch proxy | 11 lines in njt |
| Cloudflare Pulumi | njt's is 32 lines. A wrapper would need as many options as the resources have. disky does share one component (`infra/cf/cfn_dashboard.py`), but between deployments of one app, which differ only in names |
| Status pages | ctbk's sections are about GBFS and pyramids, and njt has its own page. The `/health` format is what they share |
| Poll loop, missed-minute counts | Only ctbk and njt poll every minute, and they judge gaps differently |
| Deploys stamped with the commit, refusing to overwrite newer code (ctbk `gbfs/deploy.sh`) | Only ctbk has one. Share it when a second project deploys both from CI and by hand |

## What each project keeps

Its repo, Workers (including its own clock), buckets, Pulumi stack, Cloudflare token, Slack app with a `slack-manifest.yml`, and channel. This repo defines no stacks, Workers or credentials: a project's Worker is a few lines of its own config around a library call, deployed by that project under its own name.

## Which repo

One multi-package repo, for pieces too small to be worth a repo each. A package moves to its own when it needs its own roadmap: there's one session per repo, so work on packages that share one queues up. Existing SHA pins keep working after a move. `thrds`, `pyrmts`, `pltly`, `use-prms` and `use-kbd` each have a purpose and users of their own, and stay as they are.

## Why path needs the clock

GHA's scheduler isn't usable for anything timely. Median lateness across seven workflows was 4-6 h in October, 7-8 h in November, and 11-14 h in December. ctbk solved this with a Worker whose cron starts them, and path has used `clock` since 2026-12-21. crashes turned out not to need it (found 2026-12-27): since 2026-12-05 its `njsp-snapshot` Worker commits NJSP's new data hourly and dispatches the daily right away, so `daily.yml`'s own `schedule:` is only a fallback.

## Conventions

- **`/health` format:** `{"computed_at": …, "checks": [{"id", "ok", "detail"}], …project-specific}`, so the same watchdog code works everywhere.
- **Secret names:** the same thing goes by several names now. Use `CLOUDFLARE_API_TOKEN`, `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` and `SLACK_BOT_TOKEN`.
- **Slack channel:** a plain config value, since it isn't secret.
- **GHA runners:** pin `ubuntu-24.04`. `ubuntu-latest` changing versions cost crashes a daily snapshot.
- **License:** MIT.

## Order

Take one package through to a consumer pinning it before starting the next. Each adoption is a spec in the consuming project's own `specs/`.

1. **`tk-cfw`'s `alerts` and `health`:** done. njt has pinned it since 2026-12-20.
2. **`tk-cfw`'s `clock`:** published. path first: smallest change, biggest gain. Its `specs/tk-clock.md` has the steps.
3. **`tk-multi-select`:** path has pinned it since 2026-12-20. Then ctbk, hbt, disky. Then **`tk-tooltip`** (published 2026-12-22) and **`tk-toggle`** (published 2026-12-23, with a site-wide icons/text setting: `specs/done/tooltip-toggle-next.md`); path has specs to adopt both.
4. **`tk-cfw`'s `rows-read`:** published 2026-12-27, from crashes' D1 fixes. crashes swaps its own copy for it first, which runs its 35 rows-read tests against a local D1 through the shared one. Then ctbk and emoji.
5. **crashes:** `alerts`, for `njsp-snapshot`'s three problem alerts, which never say when they're over (crashes' `specs/tk-alerts.md`, 2026-12-27). No `clock` (above).
6. **`tk-og`.** Drawing and serving built (below). Its card store, in R2 so a card is drawn once globally rather than once per colo, waits on crashes' bucket decision (its notebook, #18d).
7. **`tk-catalog`:** published 2026-12-27, ahead of `tk-toggle`'s adoptions since it's small. njt first, then path, which gets its first Data page.
8. **`tk-replay`:** animated vehicles on a map, for njt's replay and live map and ctbk's ride animation. Proposed by njt's session, approved by Ryan 2026-12-27 to follow `tk-og`, built the same day (below; [`done/replay.md`](done/replay.md)). njt first, then ctbk. The varint primitives wait until both have adopted the rest.

## Built so far

- The pnpm workspace, under `js/`, modeled on [pyrmts]. CI tests and builds on every push to `main`, and publishes to the `dist` branch only what passed. Consumers pin with `&path:/js/packages/<package>`.
- `tk-multi-select` ([README](../js/packages/tk-multi-select/README.md)), and `js/demo`, a page showing each package's settings (port 5445). What changed from path's version on the way:
  - **`empty`**: `'all'`, `'default'`, `'lock'` or `'allow'`. The top row is a tri-state "All …" checkbox in every mode.
  - **`defaults`**: the button looks filtered only away from them, so path's 3-of-4 day types and its exclusion list (`[]`) don't look filtered by default. From path's adoption, as are the next two (`specs/done/multi-select-path-feedback.md`).
  - **`panelProps`**, on the list in its portal: path marks it as part of pltly's keep-pin region.
  - **Fits the viewport**: width capped at 24em and labels wrap; both caps also yield to the room Floating UI measures, so the list neither runs under a scrollbar nor off a short screen.
  - **A button and a portal** instead of `<details>`, positioned by Floating UI: Escape, outside clicks, flipping upward, focus moving in and back, and no clipping by an ancestor's `overflow`.
  - **"only" is a button**, and the button's name includes `label`.
  - **CSS variables** with defaults from `color-scheme`, instead of each project's own stylesheet.
  - **`Tip`** for a tip per item (disky), passed in, so this doesn't depend on `tk-tooltip`.
  - path's e2e tests find rows by `.station-dropdown` and `.solo-link`, which are gone. Its adoption should move them to roles and labels.
- `tk-tooltip` ([README](../js/packages/tk-tooltip/README.md)). What changed from the six copies on the way:
  - **One component with options** for what differed on purpose: `interactive` (ctbk), `pinnable` and `cell` (disky), `arrow` (path), `mouseOnly` (hbt's choice), and `TooltipGroup` for neighbors opening at once (disky).
  - **Picked, of what differed by accident:** an 80 ms delay, `top`, keyboard focus but not a click's, and a width cap that yields to the room left in the viewport.
  - **The child keeps its own `onClick` and ref** (path's fix for file-tree's controls, `d5cd519`), with the tip's ref applied last: on React 19 a child's ref is in its `props`, and awair's copy let it replace the tip's.
  - **Renderers for other libraries' slots:** `AnchorTooltip` for use-kbd's `SpeedDial`, following its `anchor` from one render to the next (path's `621345b`); `TitleTooltip` for use-kbd's `ShortcutsModal`; `Tooltip` itself fits `@rdub/file-tree`'s `tooltipRenderer` and `tk-multi-select`'s `Tip`.
  - **Floating UI's ref setters destructured** before rendering, as hbt's `2423ff0` did for `react-hooks/refs`; `tk-multi-select` too.
- `tk-toggle` ([README](../js/packages/tk-toggle/README.md)). What changed from the six sites' toggles on the way:
  - **Native radios** for all of them (njt's markup), with a choice of joined buttons or plain dots (ctbk's `Radios`), which is only CSS.
  - **Icons or text, site-wide:** each option has a `label` and may have an `icon`; `show` picks which, and the tip names an option whose icon shows (hbt's). `showSetting(key)` is the setting: the one exception to "no separate hooks", as path's spec asked. It announces a change as a `storage` event in its own tab too, so other copies of the package on the page follow it, not only other tabs.
  - **The tooltip is passed in** (`Tip`), as in `tk-multi-select`, so `tk-toggle` doesn't depend on `tk-tooltip`. That also lets a site's wrapper settings (path's arrow and pin attribute) reach the toggles' tips.
- `tk-cfw`'s `clock`. What changed from ctbk's version on the way:
  - **Inputs and branch**, from disky's. path's `daily.yml` does a dry run unless told otherwise, so without inputs it would have been started on time every day and done nothing.
  - **Malformed schedules** fail when the Worker starts, not on every tick.
  - **Retries** are turned off, since one would start again the workflows that did start.
  - **Kept from ctbk:** matching the times itself, from one every-minute cron. disky gives Cloudflare each schedule, but Cloudflare counts weekdays from Sunday = 1 and GitHub from Sunday = 0.
- `tk-cfw`'s `alerts` and `health` ([README](../js/packages/tk-cfw/README.md)). What changed from njt's version on the way:
  - **Removed or renamed rules:** one that was firing stayed in the state forever. Now its thread gets resolved, as ctbk already did.
  - **`checks`:** they come from the alert rules, so a project gets the shared `/health` format without writing anything new.
  - **Bucket types:** only the R2 methods that are used, so any version of `@cloudflare/workers-types` fits.
- `tk-cfw`'s `rows-read` ([README](../js/packages/tk-cfw/README.md#rows-read)). What changed from crashes' version on the way:
  - **`batch()` is counted**, since ctbk, emoji and electeds use it, and D1's own `batch` is given its own statements, not the wrappers. Sessions from `withSession()` are counted too.
  - **`meterRowsRead`** does what crashes' `handle` did by hand: wrap each binding, set `X-D1-Rows-Read`, and report a request over its budget. The budget can be per route, and `over` replaces the default `console.warn`. **`meterCronRowsRead`** does the same for a `scheduled` handler (ctbk's and emoji's reads are mostly in crons). Both wait for work deferred with `ctx.waitUntil` before checking the budget, since ctbk defers some of its reads.
  - **D1 types** are structural, as the bucket types are; `test/workers.test-d.ts` checks that Cloudflare's own `D1Database` fits.
- `tk-catalog` ([README](../js/packages/tk-catalog/README.md)), from njt's Data page and `specs/done/data-catalog.md`. What changed from that proposal on the way:
  - **A mode this version doesn't know** skips that dataset, with a warning, rather than rejecting the peer's whole catalog. Otherwise a peer starting a new mode would blank its rows on every site that hadn't upgraded.
  - **`peerModes`**, not `modes`: it limits only the peers' rows, so a site can't hide its own by mistake.
  - **Links are http(s) only**, since a peer's `javascript:` link would otherwise reach an `href`.
  - **A peer's own data links to its row** on the peer's Data page (`<data>#<id>`); a site's own rows carry their `id` for that.
  - **`CatalogTable` is one mode's table.** The page renders the sections, so njt keeps its section ids (`rail`, not `commuter-rail`).
  - **Cards** come from a container query, not the viewport's width.
- `tk-og` ([README](../js/packages/tk-og/README.md)), from disky's `pages-kit/src/og/` and path's and crashes' `www/worker/og/`, which began as copies of it and drifted. What changed on the way:
  - **Widths for every character Inter has** (2,849), generated from the font files tk-og ships (`scripts/inter-widths.py`). The copies had 100 or 102 characters, and guessed the rest (disky: the average lowercase width; path and crashes: 0.7 em). A character Inter lacks gets `.notdef`'s width, the box resvg draws.
  - **The fonts ship with it**, with the OFL, so the widths and the served files can't drift apart.
  - **One `niceTicks`** for disky's ticks inside a range (steps including 2.5) and path's and crashes' axes from 0 that end on a tick past the top, whole numbers only (`cover`, `minStep`). Against both on 200,000 random ranges it matches path's everywhere and disky's on every range wider than 0.001; on finer ones disky's rounding to 6 decimals gave ticks like `0.000087` for `0.0000875`, and tk-og rounds to the step instead.
  - **`serveCard`**: the three sites' `serve.ts`, with `version` the data's where a site has one, not only the deploy's, and the static card for a URL that names no card as well as for failures.
  - **Left in the sites:** cards, frames, palettes, legends, and chart layouts.
- `tk-replay` ([README](../js/packages/tk-replay/README.md)), from njt's `/replay` and live map, and ctbk's ride animation. What changed on the way:
  - **`Heads` name paths and vertices**, not njt's tracks and points, and `vehicles` is optional: without it every path is its own vehicle for `hold`.
  - **The layers take ids** (`'trails'` and `'heads'` by default), since njt tells picks apart by layer id and draws PATH trains in its own layer above.
  - **The trails' binary data is made once** per `paths` and `pathColors` pair, rather than kept in each site's `useMemo`.
  - **The clock** (`advance` and `useReplayClock`) has njt's 100 ms clamp after a background tab, which ctbk lacked, and ctbk's looping; `next` covers njt's skipping of uncaptured time.
  - **Movie seek** has ctbk's stages, each with a timeout that says which hung and why, and njt's seeking by time rather than frame index. The site reports which moment each deck frame shows (`onFrame(t)`), rather than tk-replay guessing from render order, which differs between njt (layers set in an effect) and ctbk (set during render). The site puts `seek` on `window` itself, in its recorder's shape.
  - **Videos recorded in the browser** went to `tk-movie` (below), with mediabunny, so tk-replay doesn't install it.
  - **Left in the sites:** building paths, speeds and their colors, cards, timelines, URL params, and the map.
- `tk-movie` ([README](../js/packages/tk-movie/README.md); [spec](movies.md)): videos of a map page. Ryan approved factoring ctbk's hosted export, IaC included, 2026-12-27.
  - **The contract:** `window.__movie = { frames, fps, seek(i), draw }`, with the plan in the page's URL (ctbk's model; njt moves to it).
  - **Three exporters:**
    - `tk-movie/record` (moved from tk-replay), with `recordPage` for an iframe and njt's `paintDom`;
    - `tk-movie-render`: Playwright and ffmpeg, SwiftShader by default, with PNG frames byte-identical run to run;
    - `tk-movie/worker`: ctbk's job API made generic (`movieJobs` with the site's `validate`, `d1MovieStore`, and `gatewayRenderer`, whose signature now names the site).
  - **The service** is a Pulumi component in tk, which each project runs in its own stack: [`movie-infra.md`](movie-infra.md). A shared service in ops was planned first, then dropped.
  - **The demo's movie page** (`movie.html`) is exported both by the CLI and by the iframe recorder.
  - **No dependency on tk-replay:** a page maps frames to times with tk-movie's `movieTimes`.

Before a package here depends on another: on `dist`, such a dependency names the branch, not a SHA (as in pyrmts). Pinning one package doesn't pin its sibling; only the consumer's lockfile does. No package needs one yet: `tk-multi-select` and `tk-toggle` take the tooltip as a prop. A fix isn't simple, either: a `dist` commit can't name its own SHA, and pinning the sibling at an earlier commit gives consumers a second copy of it unless they pin that commit too. A peer dependency, pinned by the consumer, is the likelier answer.

[pyrmts]: https://github.com/runsascoded/pyrmts
[ctbk]: https://github.com/hudcostreets/ctbk.dev
[hbt]: https://github.com/hudcostreets/hudson-transit
[path]: https://github.com/hudcostreets/path
[crashes]: https://github.com/hudcostreets/nj-crashes
[disky]: https://github.com/Open-Athena/disky/tree/cloud
[awair]: https://github.com/runsascoded/awair
