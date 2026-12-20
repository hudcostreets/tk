# `tk`: shared code for data sites and the pipelines behind them

**Status:** plan, agreed in outline 2026-12-19; nothing is implemented. Written in the njt session from a survey of [ctbk], [hbt], [path], [crashes] and njt (`~/c/hccs/{ctbk,hbt,path,crashes,njt}`). Nothing outside njt has been changed. Paths below are in those repos, so re-check them before lifting anything: other sessions are active there.

**Goal:** the same look, feel and behavior everywhere, with fixes and features pooled. **Each project keeps its own repo and its own infrastructure**, declared as code wherever possible. What's shared is libraries, pinned by SHA.

## Where things stand

| Project | Scheduled by | Alerts | Status page | If its schedule stops |
|---|---|---|---|---|
| ctbk | Cloudflare crons, EventBridge, and GHA started on time by its own `ctbk-clock` Worker | On change, with recovery | `/health` | A watchdog notices |
| hbt | 1 Cloudflare cron | Every run edits one post | None | Nobody is told |
| path | 1 GHA schedule | Every run edits one post; failures post anew | None | Nobody is told |
| crashes | 2 GHA schedules, 1 Cloudflare cron | Five separate code paths; no "resolved" | JSON only | Nobody is told |
| njt | Cloudflare crons | On change, with recovery | `/health` JSON | Nobody is told |

Two findings that shape what to share first:
- **GHA's scheduler isn't usable for anything timely.** Median lateness across seven workflows was 4-6 h in October, 7-8 h in November, and 11-14 h in December. ctbk solved this; path and crashes' GHA jobs haven't got the fix.
- **The same code has been written several times:** six Slack `chat.postMessage` wrappers, two "Polled N×" posts, three GHA failure notices, two ways of starting GHA from a Worker, and five ways of storing alert state.

## Where shared code goes

**`thrds`** (Python and TS) stays the Slack layer: transport, threads, app manifests. It gains the message patterns that exist more than once:
- The "Polled N×, last at …" post, edited in place (hbt, path).
- The GHA failure notice with streaks and recovery, as a reusable action (from ctbk's `.github/actions/slack-notify`).

**This repo** holds reusable components (UI, pipelines, IaC), not tied to scrapers or to HCCS: any project can depend on it, as on any other library. It's public, so projects outside the org can pin it too. Packages are named `tk-<package>`: `tk-ui`, `tk-cfw` and so on.

| Package | Contents | Start from |
|---|---|---|
| `cfw` (TS) | `poll`: heartbeat, sampling loop, change detection, tick records | njt `workers/poller`, ctbk `gbfs/worker` |
| | `health`: snapshot, gap counting, `/health` route | njt `workers/monitor/health.ts`, ctbk `gbfs/api/src/health.ts` |
| | `alerts`: rules → change detection → Slack thread | njt `workers/lib/alerts.ts`, ctbk `gbfs/api/src/alerts.ts` |
| | `clock`: start this repo's own GHA workflows on time | ctbk `gbfs/clock`, crashes `njsp-snapshot/src/github.ts` |
| | `us-fetch`: US-placed fetch proxy | njt `workers/fetcher`, ctbk `gbfs/fetcher` |
| `ui` (TS) | General React controls, usable without the rest: `MultiSelect` (items, overlapping group sections, nested groups, "only" links), a segmented toggle (`Seg`), tooltips. `react`, `site` and pltly's plot toggles build on it | path `www/src/MultiSelect.tsx`; ctbk's and hbt's ports of path's picker; the API in pltly's `specs/controls.md`, which moves here |
| `react` (TS) | Status-page components: feed cards, coverage timeline, incident list | ctbk `/health`, `pyrmts-react`'s `<CoverTimeline>` |
| `site` (TS) | The shell every data site repeats: header, nav, section tracking, themes, tooltips, keyboard actions, link-preview tags and cards | hbt `www/`, njt `www/` (copied from it) |
| | Maps that zoom on scroll only once clicked, and let go when the page scrolls on | njt `www/src/lib/focusToZoom.ts`; replaces hbt's two copies, in `GeoSankey` and `NycFlowMap` |
| `pulumi` (Python) | Components for a scraper's footprint (buckets, KV, D1, custom domains) | `ctbk/infra`, `crashes/infra`, njt `infra` |
| `deploy` | Wrangler deploy stamped with the git SHA, refusing to overwrite newer code | ctbk `gbfs/deploy.sh` |

Not all of it is equally shareable:

| Piece | Would use it | Verdict |
|---|---|---|
| Alerts on change, in threads | all 5 | Yes, first. njt's version is 60 lines with nothing NJT-specific in it |
| Starting GHA jobs on time | ctbk, path, crashes | Yes. One config list per project |
| GHA failure notice | ctbk, path, crashes | Yes, in `thrds` |
| Site shell | hbt, njt, then others | Yes. njt's tooltip and section-tracking files are identical copies of hbt's |
| General controls (`ui`) | path, ctbk, hbt, njt; pltly's plot toggles | Yes. path's picker already has two ports (ctbk, hbt), and a fourth use within path (day types) |
| `/health` | all 5 | The format, page components and gap counting, yes. What counts as healthy stays in each project |
| Poll loop | ctbk, njt | Last, if at all. The other three check once a day, so there are only two users |

It defines no stacks, Workers or credentials itself. A project's Worker becomes a few lines of its own config around a library call, deployed by that project under its own name. `pyrmts-pulumi` already works this way: it exports components, and the consumer owns the stack.

Why a new repo, rather than adding to one of these:
- `pyrmts` is about pyramids, which hbt, path and crashes don't have.
- `thrds` is about chat, and is used by projects that don't scrape anything.
- `pltly` is about plots, and none of the controls is plot-specific. Its plot toggles depend on `ui`, not the reverse.
- One multi-package repo keeps `cfw`, `react` and `pulumi` in step, since they share the `/health` format.

A monorepo of the projects themselves would also pool the code, but it would couple their deploys, CI and history for little more than pinned SHAs already give.

## What each project keeps

Its repo, Workers (including its own clock), buckets, Pulumi stack, Cloudflare token, Slack app with a `slack-manifest.yml`, and channel.

## Conventions to settle along the way

- **`/health` format:** `{"computed_at": …, "checks": [{"id", "ok", "detail"}], …project-specific}`, so the same components and watchdog code work everywhere.
- **Secret names:** the same thing goes by several names now. Use `CLOUDFLARE_API_TOKEN`, `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` and `SLACK_BOT_TOKEN`.
- **Slack channel:** a plain config value, since it isn't secret.
- **GHA runners:** pin `ubuntu-24.04`. `ubuntu-latest` changing versions cost crashes a daily snapshot.

## Order

1. **Extract `cfw`'s `alerts` and `health` from njt and ctbk**, with njt as its first user. njt's versions are small, tested, and were written with nothing NJT-specific in the parts to be shared.
2. **path:** add a clock and the shared failure notice. Smallest change, biggest gain.
3. **`react` status page**, from ctbk's; njt is its second user.
4. **hbt and crashes:** replace their Slack and dispatch code. crashes has the most to delete.
5. **`site`**, from hbt's and njt's.
6. **ctbk:** swap its originals for the library, last, since it's the most complex and works today.

`ui` depends on none of the above and can go any time: path's `MultiSelect` is ready to lift, with e2e tests (`www/e2e/multi-select.spec.ts`). Its URL codec (set-of-enums codes with a default other than "all", and group codes like `e` = Saturday + Sunday) goes to use-prms as `codesParam` options instead (`~/c/js/use-prms/specs/codes-param-default-groups.md`).

Each step is a spec in the consuming project's own `specs/`.

## First session

1. Commit this spec as is, then set up the workspace. [pyrmts] is the model: pnpm packages under `js/packages/`, uv ones under `python/`, and a GHA workflow that publishes built packages to a `dist` branch, which consumers pin by SHA with `&path:/js/packages/<package>`.
2. Lift one small package end to end, through to one consumer pinning it, before starting a second. Either is ready:
   - `tk-cfw`'s `alerts` and `health`, from njt's `workers/lib/alerts.ts` and `workers/monitor/health.ts`, with njt as the first user.
   - `tk-site`'s click-to-zoom, from njt's `www/src/lib/focusToZoom.ts`. It's one file that needs only MapLibre. hbt is the user that gains most, since it replaces two copies that have drifted apart.

## To decide

- **License.** None of the source repos has one. Without it, people outside these projects can read this code but have no clear right to reuse it. The pyrmts packages say MIT in their `package.json`.
- **`react` and `ui` both hold React components.** A clearer name for the first would be `tk-health` or `tk-status`.

[pyrmts]: https://github.com/runsascoded/pyrmts
[ctbk]: https://github.com/hudcostreets/ctbk.dev
[hbt]: https://github.com/hudcostreets/hudson-transit
[path]: https://github.com/hudcostreets/path
[crashes]: https://github.com/hudcostreets/nj-crashes
