// @vitest-environment happy-dom
// @vitest-environment-options { "url": "https://njt.hccs.dev/data?mode=bus#bus-monthly" }
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useLinkedRow } from '../src/index.js'

afterEach(cleanup)

/** The navigations `useLinkedRow` makes: `history.replaceState`'s URLs, then `location.replace`'s */
function navigations(page: () => void): string[] {
  const calls: string[] = []
  const state = vi.spyOn(history, 'replaceState').mockImplementation((_s, _t, url) => { calls.push(`replaceState ${url}`) })
  const replace = vi.spyOn(location, 'replace').mockImplementation(url => { calls.push(`replace ${url}`) })
  try {
    page()
  } finally {
    state.mockRestore()
    replace.mockRestore()
  }
  return calls
}

function Page({ rows, ready }: { rows: string[], ready?: boolean }) {
  useLinkedRow(ready)
  return <table><tbody>{rows.map(id => <tr key={id} id={id}><td>{id}</td></tr>)}</tbody></table>
}

describe('useLinkedRow', () => {
  it("navigates to the hash again once its row exists, so the browser scrolls there and sets `:target`", () => {
    expect(navigations(() => render(<Page rows={['bus-monthly', 'bus-fy']} />))).toEqual([
      'replaceState /data?mode=bus',
      'replace #bus-monthly',
    ])
  })

  it('waits for `ready`, then runs once', () => {
    expect(navigations(() => {
      const { rerender } = render(<Page rows={[]} ready={false} />)
      rerender(<Page rows={['bus-monthly']} ready />)
      rerender(<Page rows={['bus-monthly', 'bus-fy']} ready />)
    })).toEqual(['replaceState /data?mode=bus', 'replace #bus-monthly'])
  })

  it('does nothing when no row has that id', () => {
    expect(navigations(() => render(<Page rows={['rail']} />))).toEqual([])
  })
})
