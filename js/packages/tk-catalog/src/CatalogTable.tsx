import type { ReactElement } from 'react'
import { host, type Link, type Peer, type Row } from './catalog.js'

/** Another origin's links open in a new tab; this site's own don't */
function external(href: string): { target?: '_blank', rel?: 'noreferrer' } {
  const here = typeof location === 'undefined' ? undefined : location.href
  let other: boolean
  try {
    other = here ? new URL(href, here).origin !== new URL(here).origin : /^https?:/.test(href)
  } catch {
    other = false
  }
  return other ? { target: '_blank', rel: 'noreferrer' } : {}
}

const A = ({ href, label, className }: Link & { className?: string }) => (
  <a className={className} href={href} {...external(href)}>{label}</a>
)

function CatalogRow({ id, what, covers, source, holder, links, site, own, where }: Row) {
  return (
    <tr id={own ? id : undefined} className={own ? undefined : 'tk-cat-peer'} data-site={site.id} data-holder={holder}>
      <td className="tk-cat-what">{what}</td>
      <td className="tk-cat-covers">{covers}</td>
      <td className="tk-cat-source">{source}</td>
      <td className="tk-cat-where">
        <A className="tk-cat-holder" href={where.url} label={where.name} />
        <span className="tk-cat-links">{links.map((link, i) => <A key={i} {...link} />)}</span>
      </td>
    </tr>
  )
}

export interface CatalogTableProps {
  /** One mode's rows, from `mergeCatalogs` */
  rows: readonly Row[]
  className?: string
}

/**
 * One mode's datasets: what each is, what it covers, where it comes from, and who holds it, with its links. The
 * site's own rows have their dataset's `id` as their element `id`, so a peer can link to them. Below 640 px of width,
 * each row is a card.
 */
export function CatalogTable({ rows, className }: CatalogTableProps): ReactElement {
  return (
    <div className={className ? `tk-cat ${className}` : 'tk-cat'}>
      <table className="tk-cat-table">
        <thead><tr><th>Data</th><th>Covers</th><th>From</th><th>Where</th></tr></thead>
        <tbody>{rows.map(row => <CatalogRow key={`${row.site.id}#${row.id}`} {...row} />)}</tbody>
      </table>
    </div>
  )
}

/** A peer whose catalog didn't load: one line, linking to its Data page */
export function PeerFailed({ peer: { data } }: { peer: Peer }): ReactElement {
  return (
    <p className="tk-cat-failed">
      The list from {host(data)} didn&rsquo;t load: see <A href={data} label="its data page" />.
    </p>
  )
}
