// @vitest-environment happy-dom
// @vitest-environment-options { "url": "https://njt.hccs.dev/data" }
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { CatalogTable, mergeCatalogs, parseCatalog, PeerFailed } from '../src/index.js'
import { NJT, PATH_JSON } from './fixtures.js'

afterEach(cleanup)

const groups = mergeCatalogs(NJT, [parseCatalog(PATH_JSON)], { here: { name: 'This site', url: '/files' } })

const link = (a: HTMLAnchorElement) => `${a.textContent} <${a.getAttribute('href')}>${a.target ? ` ${a.target} ${a.rel}` : ''}`

/** Each row: its element id and class, its first three cells' text, then the Where column's holder and links */
function shown(): { tr: string, cells: string[], holder: string, links: string[] }[] {
  return [...document.querySelectorAll<HTMLTableRowElement>('tbody tr')].map(tr => ({
    tr: `#${tr.id} .${tr.className} [${tr.dataset.site} ${tr.dataset.holder}]`,
    cells: [...tr.cells].slice(0, 3).map(td => td.textContent!),
    holder: link(tr.querySelector('.tk-cat-holder')!),
    links: [...tr.querySelectorAll<HTMLAnchorElement>('.tk-cat-links a')].map(link),
  }))
}

describe('CatalogTable', () => {
  it('shows the headings', () => {
    render(<CatalogTable rows={groups[0]!.rows} />)
    expect([...document.querySelectorAll('th')].map(th => th.textContent)).toEqual(['Data', 'Covers', 'From', 'Where'])
  })

  it('shows its own rows with ids, opening other sites in a new tab', () => {
    render(<CatalogTable rows={groups[0]!.rows} className="bus" />)
    expect(document.querySelector('.tk-cat')!.className).toBe('tk-cat bus')
    expect(shown()).toEqual([
      {
        tr: '#bus-routes-fy . [njt explorer]',
        cells: ['Riders by route, each fiscal year', 'FY2018–2026', 'Budget answers'],
        holder: 'NJ Ridership Explorer <https://njridership.jimmybot.com/> _blank noreferrer',
        links: ['Charts <https://njridership.jimmybot.com/overview> _blank noreferrer'],
      },
      {
        tr: '#bus-routes-monthly . [njt here]',
        cells: ['Riders by route, each month', '2018–2023', 'OPRA'],
        holder: 'This site </files>',
        links: ['routes.csv </files/data/routes.csv>', 'About <https://github.com/hudcostreets/njt> _blank noreferrer'],
      },
    ])
  })

  it('opens an absolute link to this site in the same tab', () => {
    render(<CatalogTable rows={groups[1]!.rows} />)
    expect(shown().map(({ links }) => links)).toEqual([
      ['rail-stations.json <https://njt.hccs.dev/api/schedule/latest/rail-stations.json>'],
    ])
  })

  it('names a peer’s own data by its host, and links to its row there', () => {
    render(<CatalogTable rows={groups[3]!.rows} />)
    expect(shown()).toEqual([
      {
        tr: '# .tk-cat-peer [path here]',
        cells: ['Riders entering each station, each month', '2012 to the latest report', 'Monthly ridership reports'],
        holder: 'pa.hccs.dev <https://pa.hccs.dev/data#monthly> _blank noreferrer',
        links: ['Charts <https://pa.hccs.dev/> _blank noreferrer', 'Parquet <https://github.com/hudcostreets/path#data> _blank noreferrer'],
      },
      {
        tr: '# .tk-cat-peer [path explorer]',
        cells: ['The Port Authority’s reports, as published', '2012–2026', 'The Port Authority'],
        holder: 'NJ Ridership Explorer <https://njridership.jimmybot.com/> _blank noreferrer',
        links: ['Files <https://github.com/jimmybot/njtransit-ridership/tree/trunk/data/raw> _blank noreferrer'],
      },
    ])
  })
})

describe('PeerFailed', () => {
  it('links to the peer’s Data page', () => {
    render(<PeerFailed peer={{ catalog: 'https://pa.hccs.dev/catalog.json', data: 'https://pa.hccs.dev/data' }} />)
    const p = document.querySelector('.tk-cat-failed')!
    expect([p.textContent, link(p.querySelector('a')!)]).toEqual([
      'The list from pa.hccs.dev didn’t load: see its data page.',
      'its data page <https://pa.hccs.dev/data> _blank noreferrer',
    ])
  })
})
