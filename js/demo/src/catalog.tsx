import { CatalogTable, mergeCatalogs, parseCatalog, PeerFailed, useLinkedRow, type Catalog } from 'tk-catalog'
import 'tk-catalog/style.css'

/** This site's catalog, as its own module would write it */
const OWN: Catalog = {
  version: 1,
  site: { id: 'njt', name: 'NJT data', url: 'https://njt.hccs.dev/', data: 'https://njt.hccs.dev/data' },
  holders: {
    explorer: { name: 'NJ Ridership Explorer', url: 'https://njridership.jimmybot.com/' },
    drive: { name: 'HCCS Drive', url: 'https://drive.google.com/' },
  },
  datasets: [
    {
      id: 'bus-routes-fy',
      mode: 'bus',
      what: 'Riders by route, each fiscal year, with fare recovery',
      covers: 'FY2018–2026, about 266 routes statewide',
      source: 'NJ TRANSIT’s budget answers to the Legislature',
      holder: 'explorer',
      links: [{ label: 'Charts', href: 'https://njridership.jimmybot.com/overview' }, { label: 'SQLite + CSVs', href: 'https://github.com/jimmybot/njtransit-ridership' }],
    },
    {
      id: 'bus-routes-monthly',
      mode: 'bus',
      what: 'Riders by route, each month: the average weekday, Saturday and Sunday, and the month’s total',
      covers: '2018–2023, 276 routes statewide',
      source: 'Public-records request (OPRA)',
      holder: 'here',
      links: [{ label: 'routes.csv', href: '#routes.csv' }, { label: 'JSON', href: '#routes.json' }, { label: 'About', href: 'https://github.com/hudcostreets/njt' }],
    },
    {
      id: 'rail-unextracted',
      mode: 'commuter-rail',
      what: 'Not extracted yet: riders by line (FY2019)',
      covers: 'All three systems',
      source: 'Public-records requests (OPRA), as received',
      holder: 'drive',
      links: [{ label: 'Drive folder', href: 'https://drive.google.com/' }],
    },
  ],
}

/** A peer's `/catalog.json`, as fetched */
const PEER = parseCatalog({
  version: 1,
  site: { id: 'path', name: 'PATH ridership', url: 'https://pa.hccs.dev', data: '/data' },
  holders: { explorer: { name: 'NJ Ridership Explorer', url: 'https://njridership.jimmybot.com/' } },
  datasets: [
    {
      id: 'monthly',
      mode: 'path',
      what: 'Riders entering each station, each month: the total, and the average weekday, Saturday, Sunday and holiday',
      covers: 'January 2012 to the latest report, all 13 stations',
      source: 'The Port Authority’s monthly ridership reports',
      holder: 'here',
      links: [{ label: 'Charts', href: '/' }, { label: 'Parquet', href: 'https://github.com/hudcostreets/path#data' }],
    },
    {
      id: 'reports',
      mode: 'path',
      what: 'The Port Authority’s reports, as published',
      covers: 'Monthly reports 2012–2026',
      source: 'The Port Authority',
      holder: 'explorer',
      links: [{ label: 'Files', href: 'https://github.com/jimmybot/njtransit-ridership' }],
    },
  ],
})

const GROUPS = mergeCatalogs(OWN, [PEER], { here: { name: 'This site', url: '#files' } })

export function Catalogs() {
  useLinkedRow()
  return <>
    <p>
      njt's own rows, then a peer's (pa.hccs.dev), merged by mode. A peer's own data is named by its host. Narrower than
      640 px, each row is a card. A link to a row, like <a href="#bus-routes-monthly">this one</a>, highlights it,
      also on loading the page with it. A peer whose catalog didn't load:
    </p>
    <PeerFailed peer={{ catalog: 'https://bt.hccs.dev/catalog.json', data: 'https://bt.hccs.dev/data' }} />
    {GROUPS.map(({ mode, rows }) => (
      <section key={mode.id}>
        <h2>{mode.title}</h2>
        <CatalogTable rows={rows} />
      </section>
    ))}
  </>
}
