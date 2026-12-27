# `tk-catalog`

One format for each HCCS site's list of its data, at `/catalog.json`, and the table each site's Data page shows it in, beside its peers' rows. Rows are grouped by mode (bus, commuter rail, PATH, …), not by site: a rider looking for Journal Square's data shouldn't need to know which agency or which site has it.

Each site owns its catalog. It writes it at build time, from its own module, and fetches its peers' at runtime.

```tsx
import { CatalogTable, fetchCatalog, mergeCatalogs, PeerFailed, type Catalog, type Peer } from 'tk-catalog'
import 'tk-catalog/style.css'

const PEERS: Peer[] = [{ catalog: 'https://pa.hccs.dev/catalog.json', data: 'https://pa.hccs.dev/data' }]

function DataPage() {
  const peers = useQueries({ queries: PEERS.map(p => ({ queryKey: ['catalog', p.catalog], queryFn: () => fetchCatalog(p.catalog) })) })
  const groups = mergeCatalogs(CATALOG, peers.flatMap(q => q.data ?? []), { here: { name: 'This site', url: '/files' } })
  return <>
    {peers.map((q, i) => q.isError && <PeerFailed key={i} peer={PEERS[i]!} />)}
    {groups.map(({ mode, rows }) => (
      <section key={mode.id} id={mode.id}>
        <h2>{mode.title}</h2>
        <CatalogTable rows={rows} />
      </section>
    ))}
  </>
}
```

`js/demo` shows it with two sites' catalogs: `pnpm dev` there, then http://localhost:5445/#tk-catalog.

## `/catalog.json`

```jsonc
{
  "version": 1,
  "site": { "id": "njt", "name": "NJT data", "url": "https://njt.hccs.dev", "data": "https://njt.hccs.dev/data" },
  // Where a dataset lives, when that isn't this site
  "holders": {
    "explorer": { "name": "NJ Ridership Explorer", "url": "https://njridership.jimmybot.com/" }
  },
  "datasets": [
    {
      "id": "bus-routes-monthly",  // stable, and unique within the site
      "mode": "bus",               // one of `MODES`
      "what": "Riders by route, each month: …",
      "covers": "2018–2023, 276 routes statewide",
      "source": "Public-records request (OPRA): …",
      "holder": "here",            // "here", or a key of `holders`
      "links": [
        { "label": "routes.csv", "href": "/files/data/routes.csv" },  // relative: resolved against `site.url`
        { "label": "About", "href": "https://github.com/…" }
      ]
    }
  ]
}
```

- **Serve it** at the site's root, with `Access-Control-Allow-Origin: *`, so that peers can fetch it.
- **One home per dataset:** list each dataset on the site whose subject it is, even when it's held elsewhere (the PATH files in the Explorer's repo are path's to list, not njt's). `mergeCatalogs` warns when two sites' datasets have the same first link.
- **`what`, `covers` and `source` are prose.** Structured coverage (dates, places) can come later as optional fields; a reader that doesn't know a field drops it.
- **Check your own** at build time: `parseCatalog(JSON.parse(JSON.stringify(CATALOG)))` throws for anything a peer would reject.

## Reading and merging

| | |
|---|---|
| `MODES` | The modes, with titles, in the order Data pages show them: bus, commuter rail, light rail, PATH, ferry, bike, bridges and tunnels, airports, crashes. A new mode is a new version of this package, not of the format |
| `parseCatalog(json)` | Checks a peer's catalog field by field, and resolves its relative links against its `site.url`. Throws a `CatalogError` (its `path` says where, e.g. `datasets[2].holder`) for a wrong `version`, a missing or empty field, a `holder` it doesn't list, an `id` used twice, or a link that isn't http(s). A dataset whose mode this version doesn't know is skipped with a warning, so a peer can start a new mode before everyone has upgraded |
| `fetchCatalog(url, init?)` | `fetch`, then `parseCatalog`. No hook or loading state: fetch with whatever the site uses |
| `mergeCatalogs(own, peers, options?)` | The datasets, grouped by mode in `MODES` order, with modes that have none left out. In each group the site's own rows come first, then each peer's. Each row carries its `site`, whether it's `own`, and `where`: its holder, for the Where column |
| `duplicateLinks(catalogs)` | The datasets more than one site lists, by first link |

`mergeCatalogs`'s options:

- `peerModes`: the peers' modes to show (default all). path might show only `path`, `commuter-rail` and `light-rail`. The site's own rows all show.
- `here`: the Where column for the site's own data: default `This site`, linking to `/`.

A peer's own data is named by its host in the Where column, e.g. "pa.hccs.dev", and links to its row on the peer's Data page (`<data>#<id>`).

## `CatalogTable`

One mode's rows, with columns Data, Covers, From and Where. The page renders the sections and their headings, so it keeps its own section ids.

- **Links** to other origins open in a new tab.
- **A site's own rows** have their dataset's `id` as their element `id`, so a peer's link lands on them, highlighted by `:target`. In a single-page app, call [`useLinkedRow`](#uselinkedrow) on the page so a link lands there. Keep dataset ids distinct from the page's other element ids.
- **Cards:** in less than 640 px of width (a container query, so a narrow column counts too), each row is a card: what it is, in bold, then the other three cells.
- **Rows** have `data-site` and `data-holder`, and a peer's rows have the class `tk-cat-peer`, for a site's own styles (njt dims its "not extracted yet" rows with `tr[data-holder=drive]`).

`PeerFailed` is the line for a peer whose catalog didn't load: "The list from pa.hccs.dev didn't load: see its data page."

### `useLinkedRow`

A single-page app renders its rows after the browser has looked for the URL's `#id`, so a peer's link to a row opens at the top of the page. Scrolling to the row from a script doesn't highlight it either: only navigating sets `:target`. `useLinkedRow()` takes the hash off the URL once the row exists and navigates to it, so the browser scrolls there and highlights it. Call it in the page that renders the tables; pass `false` until they're rendered, if the page fetches first (`useLinkedRow(!isLoading)`). From njt's Data page.

### Styling

Set these on the table, an ancestor, or `:root`. The defaults follow the text color.

| Variable | Default |
|---|---|
| `--tk-cat-font-size` | `0.92rem` |
| `--tk-cat-muted` | The text color at 65%: headings, the From column, `PeerFailed` |
| `--tk-cat-border` | The text color at 20% |
| `--tk-cat-holder-fg` | The text color |
| `--tk-cat-target-bg` | The text color at 8%: the row a link points at |
