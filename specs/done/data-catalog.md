# `tk-catalog`: one data-catalog format, and each site's Data page showing the others'

From the njt session (`~/c/hccs/njt`), 2026-12-23.

## Context

[njt.hccs.dev/data][njt data] lists NJ TRANSIT data by mode (bus, commuter rail, light rail), and by how detailed it is:
- **Who has it:** this site, [NJ Ridership Explorer][explorer], HCCS's Drive.
- **What it covers.**
- **Where it came from.**

It also has a **PATH** section, whose three rows are hard-coded in njt's `www/src/lib/catalog.ts` and link to [pa.hccs.dev][path]. Those rows go stale whenever path's data changes, and path has no Data page to point at.

The user wants rows to cross sites. Riders don't know or care which agency runs what: Journal Square and Hoboken mix PATH, NJ TRANSIT and light rail. The aim is one "browse any transit data across HCCS sites" experience, while **each site still owns its data and its infrastructure** (this repo's rule: shared code, pinned by SHA; separate infra).

So:
- **Each site publishes its own catalog**, in one format, at a fixed URL.
- **Each site's Data page shows its own rows plus its peers'**, grouped by mode, not by site, and marks which site each row lives on.
- **The format, a validator and the table are shared here, as `tk-catalog`.** The rows are values each site passes in, and the table is the same on every site. This is the "share" case in `initial.md`.

## Requirements

### The format, `/catalog.json`

Served at each site's root, with `Access-Control-Allow-Origin: *`. A static file, written at build time from the site's own catalog module.

```jsonc
{
  "version": 1,
  "site": { "id": "njt", "name": "NJT data", "url": "https://njt.hccs.dev", "data": "https://njt.hccs.dev/data" },
  "holders": {
    // Where a row's data lives, when that isn't this site
    "explorer": { "name": "NJ Ridership Explorer", "url": "https://njridership.jimmybot.com/" },
    "drive": { "name": "HCCS Drive", "url": "https://drive.google.com/drive/folders/…" }
  },
  "datasets": [
    {
      "id": "bus-routes-monthly",           // stable, unique within the site; a peer links to `<data>#<id>`
      "mode": "bus",                        // from the shared vocabulary below
      "what": "Riders by route, each month: …",
      "covers": "2018–2023, 276 routes statewide",
      "source": "Public-records request (OPRA): …",
      "holder": "here",                     // "here", or a key of `holders`
      "links": [
        { "label": "routes.csv", "href": "/files/data/routes.csv" },  // relative → resolved against `site.url`
        { "label": "About", "href": "https://github.com/…" }
      ]
    }
  ]
}
```

- **`mode`**: a fixed vocabulary in `tk-catalog`.
  - Start with `bus`, `commuter-rail`, `light-rail`, `path`, `ferry`, `bike`, `bridges-tunnels`, `crashes`.
  - Add to it as sites join. That's a minor version of the package, not of the format.
  - Each mode has a display title and a default order.
- **One home per dataset:** each dataset is listed by the site whose subject it is, even when it's held elsewhere.
  - Once path publishes, the PATH rows move to path's catalog. That includes the PATH files held in the Explorer's repo. njt drops them.
  - The validator warns when two fetched catalogs list the same first link.
- **Free text stays free text.** `what`, `covers` and `source` are prose, as on njt's page today.
  - Structured coverage (an ISO interval, a place) can come later, as optional fields. Those would map onto schema.org `Dataset`, for search engines' dataset indexes.
  - Leave room for that rather than build it now.

### The package, `js/packages/tk-catalog`

- **Types:** `Catalog`, `Dataset`, `Link`, `Holder`, `Mode`, and `MODES` (the vocabulary, titles, order).
- **`parseCatalog(json): Catalog`**, which validates a peer's JSON.
  - Peers are other sites, fetched at runtime, so check every field.
  - Reject an unknown `version`.
  - Resolve relative `href`s against `site.url`.
  - Hand-written, or with a small dependency if tk already has one. No schema library just for this.
- **`mergeCatalogs(own, peers, { modes? })`**: datasets grouped by mode in `MODES` order, own rows first in each group, each tagged with its site.
  - `modes` limits which modes a site shows. path might show only `path`, `commuter-rail` and `light-rail`.
- **`<CatalogTable>`**: njt's table, with columns Data / Covers / From / Where.
  - Rows become cards at ≤ 640 px (njt's `www/src/App.scss` `.catalog`).
  - Off-site links open in a new tab.
  - A peer's row names its site in the Where column, e.g. "pa.hccs.dev · Charts · Sheet".
  - Colors come from CSS variables, as in the other tk packages.
  - `Tip` is passed in, as in `tk-multi-select`, if it needs one at all.
- **Fetching peers is the site's job,** with its own TanStack Query or whatever it uses.
  - `tk-catalog` exports `fetchCatalog(url): Promise<Catalog>` (fetch + `parseCatalog`).
  - It has no hook and no fetching state, the same rule as the other packages.
  - A peer that fails to load shows as one line linking to its Data page, not as a missing section.

### Where the peers come from

Each site lists the peer catalogs it shows, as a config value. It does not discover them. An HCCS-wide registry can wait until there are more than three or four sites.

## Implementation notes

- Start from njt's `www/src/lib/catalog.ts` (types and rows) and `www/src/pages/DataPage.tsx` (the table, 60 lines). They were written for one site. What changes:
  - `holder: 'here' | 'explorer' | 'path' | 'drive'` becomes `"here"` or a key of the catalog's own `holders`;
  - `Mode.id` becomes the shared `mode`;
  - each row gets an `id`.
- **Runtime fetch vs. a build-time snapshot.** I'd fetch at runtime: Data pages aren't search-critical, and a peer's update then shows at once.
  - Each site's link-preview titles only need its own section codes. njt's `?p=` codes are per mode (`sections.ts`), so they keep working when a mode merges rows from several sites.
  - If the tk session or the user prefers build-time snapshots (no CORS, works when a peer is down), `mergeCatalogs` doesn't change. Only the site's fetching does.
- `js/demo` gets a Catalog page, with two fake sites' catalogs merged.
- **Order:** after `tk-toggle`'s adoptions, per `initial.md`. It's small. Add a row to `initial.md`'s package table and to "Order".

## Adoption (each a spec in the consuming repo)

1. **njt:**
   - write `/catalog.json` from `catalog.ts` at build time (next to `scripts/data.ts`, which already writes `/data/index.json`);
   - add the CORS header;
   - render with `<CatalogTable>`;
   - show path's catalog.
2. **path:**
   - publish its rows: monthly and hourly ridership, the Sheet, the Parquet files, and the Port Authority PDFs and NTD files in the Explorer's repo;
   - add a Data page that shows njt's rail and light-rail rows next to its own.

   Then njt deletes its hard-coded PATH section.
3. **hbt, ctbk, crashes,** when each wants a Data page.

## Acceptance criteria

- Unit tests, by exact equality:
  - `parseCatalog` on a valid catalog, on each kind of invalid one (wrong version, unknown mode, unknown holder, missing field), and on relative-href resolution;
  - `mergeCatalogs` on two sites' catalogs, with and without `modes`.
- `<CatalogTable>` in `js/demo`, checked at desktop width and on a phone (Playwright `devices['Pixel 7']`).
- Published to `dist`, with a consumer spec written for njt.


## As built (2026-12-27)

`js/packages/tk-catalog`, published to `dist`; njt's adoption spec is `njt/specs/tk-catalog.md`. Decisions on the way, beyond the above:

- **An unknown mode** skips that dataset with a warning, rather than rejecting the catalog: a peer that starts a mode before every site has upgraded shouldn't blank its other rows. Wrong version, missing fields, unknown holders, ids used twice and non-http(s) links still reject it, with a `CatalogError` naming where.
- **`mergeCatalogs(own, peers, { peerModes, here })`**: `peerModes` limits only peers' rows; `here` is the Where column for the site's own data (njt: `This site`, `/files`).
- **A peer's own data** shows its host ("pa.hccs.dev") and links to `<data>#<id>`. A site's own rows carry the dataset `id` as their element id, highlighted by `:target`.
- **`CatalogTable` renders one mode's rows**; the page renders sections and headings, keeping its own ids. `PeerFailed` is the one line for a peer that didn't load; `Peer` (`{ catalog, data }`) is how a site lists them.
- **`duplicateLinks`** compares first links as absolute URLs, so a site's own relative links compare too. `mergeCatalogs` warns for each.
- **Cards** below 640 px of the table's container, not the viewport.

[njt data]: https://njt.hccs.dev/data
[explorer]: https://njridership.jimmybot.com/
[path]: https://pa.hccs.dev
