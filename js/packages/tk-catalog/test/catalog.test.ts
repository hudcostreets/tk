import { afterEach, describe, expect, it, vi } from 'vitest'
import { duplicateLinks, fetchCatalog, mergeCatalogs, MODES, parseCatalog, type Catalog, type Group } from '../src/index.js'
import { NJT, PATH_JSON } from './fixtures.js'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const PATH: Catalog = {
  version: 1,
  site: { id: 'path', name: 'PATH ridership', url: 'https://pa.hccs.dev/', data: 'https://pa.hccs.dev/data' },
  holders: { explorer: { name: 'NJ Ridership Explorer', url: 'https://njridership.jimmybot.com/' } },
  datasets: [
    {
      id: 'monthly',
      what: 'Riders entering each station, each month',
      covers: '2012 to the latest report',
      source: 'Monthly ridership reports',
      holder: 'here',
      links: [{ label: 'Charts', href: 'https://pa.hccs.dev/' }, { label: 'Parquet', href: 'https://github.com/hudcostreets/path#data' }],
      mode: 'path',
    },
    {
      id: 'reports',
      what: 'The Port Authority’s reports, as published',
      covers: '2012–2026',
      source: 'The Port Authority',
      holder: 'explorer',
      links: [{ label: 'Files', href: 'https://github.com/jimmybot/njtransit-ridership/tree/trunk/data/raw' }],
      mode: 'path',
    },
    {
      id: 'hblr-transfers',
      what: 'Transfers to light rail',
      covers: '2019',
      source: 'Survey',
      holder: 'here',
      links: [{ label: 'CSV', href: 'https://pa.hccs.dev/transfers.csv' }],
      mode: 'light-rail',
    },
  ],
}

/** `structuredClone` of the fixture, changed by `edit` */
function edited(edit: (json: any) => void): unknown {
  const json = structuredClone(PATH_JSON)
  edit(json)
  return json
}

function error(json: unknown): string | null {
  try {
    parseCatalog(json)
    return null
  } catch (e) {
    return `${(e as Error).name}: ${(e as Error).message}`
  }
}

describe('parseCatalog', () => {
  it('resolves links against the site, and drops fields it doesn’t know', () => {
    expect(parseCatalog(PATH_JSON)).toEqual(PATH)
  })

  it('takes a catalog with no holders', () => {
    const json = edited(j => {
      delete j.holders
      j.datasets = j.datasets.filter((d: { holder: string }) => d.holder === 'here')
    })
    expect(parseCatalog(json)).toEqual({ ...PATH, holders: {}, datasets: [PATH.datasets[0], PATH.datasets[2]] })
  })

  it('says what’s wrong, and where', () => {
    const cases: [string, unknown][] = [
      ['not an object', []],
      ['another version', edited(j => { j.version = 2 })],
      ['no version', edited(j => { delete j.version })],
      ['no site', edited(j => { delete j.site })],
      ['a relative site URL', edited(j => { j.site.url = '/path' })],
      ['a field missing', edited(j => { delete j.datasets[1].what })],
      ['an empty field', edited(j => { j.datasets[0].covers = '' })],
      ['a holder it doesn’t list', edited(j => { j.datasets[0].holder = 'drive' })],
      ['a holder named "here"', edited(j => { j.holders.here = { name: 'x', url: 'https://x.org' } })],
      ['an id twice', edited(j => { j.datasets[2].id = 'monthly' })],
      ['a javascript: link', edited(j => { j.datasets[2].links[0].href = 'javascript:alert(1)' })],
      ['a link that isn’t a URL', edited(j => { j.datasets[0].links[1].href = 'https://' })],
      ['links not a list', edited(j => { j.datasets[1].links = 'Files' })],
      ['no datasets', edited(j => { delete j.datasets })],
    ]
    expect(cases.map(([name, json]) => [name, error(json)])).toEqual([
      ['not an object', 'CatalogError: catalog: not an object'],
      ['another version', 'CatalogError: version: 2, not 1'],
      ['no version', 'CatalogError: version: undefined, not 1'],
      ['no site', 'CatalogError: site: missing'],
      ['a relative site URL', 'CatalogError: site.url: not a URL: "/path"'],
      ['a field missing', 'CatalogError: datasets[1].what: missing'],
      ['an empty field', 'CatalogError: datasets[0].covers: not a string, or empty'],
      ['a holder it doesn’t list', 'CatalogError: datasets[0].holder: "drive" isn\'t in holders'],
      ['a holder named "here"', 'CatalogError: holders.here: "here" means the site itself'],
      ['an id twice', 'CatalogError: datasets[2].id: "monthly" is listed twice'],
      ['a javascript: link', 'CatalogError: datasets[2].links[0].href: not http(s): "javascript:alert(1)"'],
      ['a link that isn’t a URL', 'CatalogError: datasets[0].links[1].href: not a URL: "https://"'],
      ['links not a list', 'CatalogError: datasets[1].links: not a list'],
      ['no datasets', 'CatalogError: datasets: missing'],
    ])
  })

  it('skips a dataset whose mode is newer than it, with a warning', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const json = edited(j => { j.datasets[2].mode = 'gondola' })
    expect(parseCatalog(json).datasets).toEqual(PATH.datasets.slice(0, 2))
    expect(warn.mock.calls).toEqual([
      ['tk-catalog: skipping path\'s "hblr-transfers": mode "gondola" is newer than this version of tk-catalog'],
    ])
  })
})

/** Each group's mode, then each row: its site and id, and its Where column */
const shape = (groups: Group[]) => groups.map(({ mode, rows }) => [
  mode.title,
  rows.map(({ site, id, own, where }) => `${own ? 'own' : 'peer'} ${site.id}#${id}: ${where.name} <${where.url}>`),
])

describe('MODES', () => {
  it('are in the order Data pages show them', () => {
    expect(MODES.map(m => `${m.id}: ${m.title}`)).toEqual([
      'bus: Bus', 'commuter-rail: Commuter rail', 'light-rail: Light rail', 'path: PATH', 'ferry: Ferry', 'bike: Bike',
      'bridges-tunnels: Bridges and tunnels', 'airports: Airports', 'crashes: Crashes',
    ])
  })
})

describe('mergeCatalogs', () => {
  it('groups by mode, own rows first', () => {
    expect(shape(mergeCatalogs(NJT, [PATH], { here: { name: 'This site', url: '/files' } }))).toEqual([
      ['Bus', [
        'own njt#bus-routes-fy: NJ Ridership Explorer <https://njridership.jimmybot.com/>',
        'own njt#bus-routes-monthly: This site </files>',
      ]],
      ['Commuter rail', [
        'own njt#rail-stations: This site </files>',
      ]],
      ['Light rail', [
        'peer path#hblr-transfers: pa.hccs.dev <https://pa.hccs.dev/data#hblr-transfers>',
      ]],
      ['PATH', [
        'peer path#monthly: pa.hccs.dev <https://pa.hccs.dev/data#monthly>',
        'peer path#reports: NJ Ridership Explorer <https://njridership.jimmybot.com/>',
      ]],
    ])
  })

  it('shows only the peers’ modes asked for, and all of its own', () => {
    expect(shape(mergeCatalogs(PATH, [NJT], { peerModes: ['commuter-rail', 'light-rail'] }))).toEqual([
      ['Commuter rail', [
        'peer njt#rail-stations: njt.hccs.dev <https://njt.hccs.dev/data#rail-stations>',
      ]],
      ['Light rail', [
        'own path#hblr-transfers: This site </>',
      ]],
      ['PATH', [
        'own path#monthly: This site </>',
        'own path#reports: NJ Ridership Explorer <https://njridership.jimmybot.com/>',
      ]],
    ])
  })

  it('carries each row’s fields through', () => {
    const [, , light] = mergeCatalogs(NJT, [PATH])
    expect(light!.rows).toEqual([{
      ...PATH.datasets[2],
      site: PATH.site,
      own: false,
      where: { name: 'pa.hccs.dev', url: 'https://pa.hccs.dev/data#hblr-transfers' },
    }])
  })

  it('warns about a dataset two sites list', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const own: Catalog = {
      ...NJT,
      datasets: [...NJT.datasets, { ...PATH.datasets[1]!, id: 'path-reports' }],
    }
    expect(duplicateLinks([own, PATH])).toEqual([{
      href: 'https://github.com/jimmybot/njtransit-ridership/tree/trunk/data/raw',
      datasets: ['njt#path-reports', 'path#reports'],
    }])
    mergeCatalogs(own, [PATH])
    expect(warn.mock.calls).toEqual([
      ['tk-catalog: njt#path-reports and path#reports have the same first link, https://github.com/jimmybot/njtransit-ridership/tree/trunk/data/raw: each dataset should have one home'],
    ])
  })

  it('compares a site’s own relative links by their full URL', () => {
    const peer: Catalog = { ...PATH, datasets: [{ ...PATH.datasets[0]!, links: [{ label: 'CSV', href: 'https://njt.hccs.dev/files/data/routes.csv' }] }] }
    expect(duplicateLinks([NJT, peer])).toEqual([{
      href: 'https://njt.hccs.dev/files/data/routes.csv',
      datasets: ['njt#bus-routes-monthly', 'path#monthly'],
    }])
  })
})

describe('fetchCatalog', () => {
  it('fetches and parses', async () => {
    const fetch = vi.fn(async () => Response.json(PATH_JSON))
    vi.stubGlobal('fetch', fetch)
    expect(await fetchCatalog('https://pa.hccs.dev/catalog.json')).toEqual(PATH)
    expect(fetch.mock.calls).toEqual([['https://pa.hccs.dev/catalog.json', undefined]])
  })

  it('throws for an HTTP error', async () => {
    vi.stubGlobal('fetch', async () => new Response('', { status: 404, statusText: 'Not Found' }))
    await expect(fetchCatalog('https://pa.hccs.dev/catalog.json')).rejects.toThrow(new Error('https://pa.hccs.dev/catalog.json: 404 Not Found'))
  })
})
