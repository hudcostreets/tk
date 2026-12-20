# `tk`

> Toolkit: shared pieces for small data sites and the pipelines behind them.

Building blocks that kept getting copied between [Hudson County Complete Streets][hccs] projects: web controls, site layout, status pages, alerts, scraper plumbing and infrastructure components. None of it is specific to those projects, so anything can use it.

Each project that uses it keeps its own repo, infrastructure and credentials. This repo only holds libraries, and consumers pin them by commit.

**Status:** just started. Nothing here is ready to use yet.

## Planned packages

| Package | What's in it |
|---|---|
| `tk-ui` | General React controls: multi-select, segmented toggle, tooltips |
| `tk-site` | The shell every data site repeats: header, nav, section tracking, themes, link previews, maps that zoom on scroll only once clicked |
| `tk-react` | Status-page components: feed cards, coverage timeline, incident list |
| `tk-cfw` | For Cloudflare Workers: alerts when something changes, health checks, starting GitHub Actions jobs on time, polling |
| `tk-pulumi` | Pulumi components for a scraper's buckets, KV, D1 and domains |
| `tk-deploy` | Wrangler deploys stamped with the commit, which refuse to overwrite newer code |

## Used by

Planned: [ctbk], [hudson-transit], [path], [nj-crashes].

[hccs]: https://hudcostreets.org
[ctbk]: https://github.com/hudcostreets/ctbk.dev
[hudson-transit]: https://github.com/hudcostreets/hudson-transit
[path]: https://github.com/hudcostreets/path
[nj-crashes]: https://github.com/hudcostreets/nj-crashes
