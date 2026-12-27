import type { Catalog } from '../src/index.js'

/** A site's own catalog, as its module writes it: relative links, not parsed */
export const NJT: Catalog = {
  version: 1,
  site: { id: 'njt', name: 'NJT data', url: 'https://njt.hccs.dev/', data: 'https://njt.hccs.dev/data' },
  holders: {
    explorer: { name: 'NJ Ridership Explorer', url: 'https://njridership.jimmybot.com/' },
  },
  datasets: [
    {
      id: 'bus-routes-fy',
      mode: 'bus',
      what: 'Riders by route, each fiscal year',
      covers: 'FY2018–2026',
      source: 'Budget answers',
      holder: 'explorer',
      links: [{ label: 'Charts', href: 'https://njridership.jimmybot.com/overview' }],
    },
    {
      id: 'bus-routes-monthly',
      mode: 'bus',
      what: 'Riders by route, each month',
      covers: '2018–2023',
      source: 'OPRA',
      holder: 'here',
      links: [{ label: 'routes.csv', href: '/files/data/routes.csv' }, { label: 'About', href: 'https://github.com/hudcostreets/njt' }],
    },
    {
      id: 'rail-stations',
      mode: 'commuter-rail',
      what: 'Trains per hour at each station',
      covers: 'Today’s schedule',
      source: 'Schedules',
      holder: 'here',
      links: [{ label: 'rail-stations.json', href: 'https://njt.hccs.dev/api/schedule/latest/rail-stations.json' }],
    },
  ],
}

/** A peer's `/catalog.json`, as fetched */
export const PATH_JSON = {
  version: 1,
  site: { id: 'path', name: 'PATH ridership', url: 'https://pa.hccs.dev', data: '/data' },
  holders: {
    explorer: { name: 'NJ Ridership Explorer', url: 'https://njridership.jimmybot.com/' },
  },
  datasets: [
    {
      id: 'monthly',
      mode: 'path',
      what: 'Riders entering each station, each month',
      covers: '2012 to the latest report',
      source: 'Monthly ridership reports',
      holder: 'here',
      links: [{ label: 'Charts', href: '/' }, { label: 'Parquet', href: 'https://github.com/hudcostreets/path#data' }],
      // A field this version doesn't know: dropped
      coverage: { start: '2012-01' },
    },
    {
      id: 'reports',
      mode: 'path',
      what: 'The Port Authority’s reports, as published',
      covers: '2012–2026',
      source: 'The Port Authority',
      holder: 'explorer',
      links: [{ label: 'Files', href: 'https://github.com/jimmybot/njtransit-ridership/tree/trunk/data/raw' }],
    },
    {
      id: 'hblr-transfers',
      mode: 'light-rail',
      what: 'Transfers to light rail',
      covers: '2019',
      source: 'Survey',
      holder: 'here',
      links: [{ label: 'CSV', href: 'transfers.csv' }],
    },
  ],
}
