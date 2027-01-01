# `tk`

> Toolkit: shared pieces for small data sites and the pipelines behind them.

Small packages for things that kept getting copied between [Hudson County Complete Streets][hccs] projects, and fixed in one copy but not the others. None of it is specific to those projects, so anything can use it.

Each project that uses it keeps its own repo, infrastructure and credentials. This repo only holds libraries, and consumers pin them by commit.

**Status:** [`tk-cfw`], [`tk-multi-select`], [`tk-tooltip`], [`tk-toggle`], [`tk-catalog`], [`tk-og`], [`tk-replay`], [`tk-movie`], [`tk-gradient`], [`tk-keyframes`] and [`tk-d1`] are built.

## Packages

| Package | What's in it |
|---|---|
| [`tk-cfw`] | For Cloudflare Workers: Slack alerts when something breaks or recovers, a `/health` endpoint, and a clock that starts GitHub Actions workflows on time |
| [`tk-d1`] | Make a D1 table, or one scope of it, hold given rows, writing only the rows that differ, with an estimate that writes nothing |
| [`tk-multi-select`] | A React dropdown of checkboxes, with groups that can overlap or nest, an "only" button per row, and a choice of what unchecking the last item does |
| [`tk-tooltip`] | A React tooltip that also opens on keyboard focus, can be pinned open or target a table cell, and fits use-kbd's and file-tree's tooltip slots |
| [`tk-toggle`] | A React row of buttons where exactly one is on: native radios, showing icons or text by a site-wide setting, with a tip per option |
| [`tk-catalog`] | One `/catalog.json` format for each site's list of its data, a validator for a peer's, and a React table showing a site's rows beside its peers', by mode |
| [`tk-og`] | For link-preview cards drawn in a Worker: Inter's widths for fitting text, SVG pieces, axis ticks, rasterizing with resvg, and serving cards cached per version |
| [`tk-replay`] | Vehicles moving along timed paths on a map: where each is at a moment, deck.gl layers for trails and dots, a playback clock, and a movie mode for recording |
| [`tk-movie`] | Videos of a map page: one movie-mode contract (`window.__movie`), recorded in the visitor's browser, rendered with Playwright and ffmpeg, or queued from a site's Worker to its own hosted renderer |
| [`tk-gradient`] | Color ramps: the color at any value, mixed in OKLab, OKLCH or sRGB on a linear, sqrt or log scale, with presets, themes, contrast checks and a URL codec, DOM-free; and a React editor for the stops, by mouse, touch or keyboard |
| [`tk-keyframes`] | Values that move between keyframes, each segment paced by its own ease (named, or a cubic Bézier), DOM-free; and a React timeline (trim range, scrubbing, keyframe marks) and ease picker |

And one Pulumi component:

| Package | What's in it |
|---|---|
| [`tk-movie-infra`] | `MovieService`, hosted movie export for one site, in the site's own stack: a Fargate Spot Batch queue running tk's [runner image][movie-runner], a private bucket, and the signed gateway `tk-movie/worker` calls. Pinned as `tk-movie-infra @ git+https://github.com/hudcostreets/tk@<sha>#subdirectory=movie/infra` |

[What's shared, what isn't, and why][plan]

## Installing

Built packages are on the [`dist`] branch. Pin one by commit, in `package.json`:

```json
"tk-cfw": "https://github.com/hudcostreets/tk#<dist commit>&path:/js/packages/tk-cfw"
```

Each [CI run] that changes a package prints the line to copy. Pin every tk package at the same commit.

To pin or repin, edit `package.json` and run `pnpm install`: `pnpm add <url>` can re-resolve unrelated packages in the lockfile.

**After repinning, restart the dev server with `--force`** (or delete `node_modules/.vite` first). Vite keeps serving its pre-bundle of the previous version, so the page runs old code while `tsc`, which reads `node_modules`, passes. hbt, njt and ctbk each hit this; ctbk's page threw on `useReplayClock`'s new third value.

## Developing

TypeScript packages are a pnpm workspace under `js/`:

```bash
cd js
pnpm install
pnpm typecheck  # also builds `dist/`
pnpm test
cd demo && pnpm dev  # http://localhost:5445: each component, in each of its settings
```

## Used by

[njt] (`tk-cfw`), [path] (`tk-cfw`, `tk-multi-select`). Planned: [ctbk], [hudson-transit], [nj-crashes].

[`tk-cfw`]: js/packages/tk-cfw
[`tk-d1`]: js/packages/tk-d1
[`tk-multi-select`]: js/packages/tk-multi-select
[`tk-tooltip`]: js/packages/tk-tooltip
[`tk-toggle`]: js/packages/tk-toggle
[`tk-catalog`]: js/packages/tk-catalog
[`tk-og`]: js/packages/tk-og
[`tk-replay`]: js/packages/tk-replay
[`tk-movie`]: js/packages/tk-movie
[`tk-gradient`]: js/packages/tk-gradient
[`tk-keyframes`]: js/packages/tk-keyframes
[`tk-movie-infra`]: movie/infra
[movie-runner]: movie/runner
[plan]: specs/initial.md
[`dist`]: https://github.com/hudcostreets/tk/tree/dist
[CI run]: https://github.com/hudcostreets/tk/actions/workflows/ci.yml
[hccs]: https://hudcostreets.org
[ctbk]: https://github.com/hudcostreets/ctbk.dev
[hudson-transit]: https://github.com/hudcostreets/hudson-transit
[path]: https://github.com/hudcostreets/path
[nj-crashes]: https://github.com/hudcostreets/nj-crashes
[njt]: https://github.com/hudcostreets/njt
