import { describe, expect, it } from 'vitest'
import { movieClient } from '../src/index.js'

type Call = [url: string, method: string, body: string | null]

function fake(responses: [status: number, body: unknown][]) {
  const calls: Call[] = []
  const fetcher = (async (url: string, init?: RequestInit) => {
    calls.push([url, init?.method ?? 'GET', (init?.body as string | undefined) ?? null])
    const [status, body] = responses.shift()!
    return new Response(JSON.stringify(body), { status })
  }) as typeof fetch
  return { calls, fetcher }
}

const job = { id: 'abc', state: 'queued', frame: 0 }

describe('movieClient', () => {
  it('calls the job API under its base', async () => {
    const { calls, fetcher } = fake([[200, { available: true }], [202, job], [200, job], [200, { ...job, state: 'cancelled' }]])
    const c = movieClient('/m', fetcher)
    expect(await c.capabilities()).toEqual({ available: true })
    expect(await c.submit({ query: 'a=1' })).toEqual(job)
    expect(await c.status('abc')).toEqual(job)
    expect(await c.cancel('abc')).toEqual({ ...job, state: 'cancelled' })
    expect([c.fileUrl('abc'), c.fileUrl('abc', false), c.fileUrl('abc', true, 'Rush hour/June'), c.fileUrl('abc', false, '')])
      .toEqual(['/m/jobs/abc/file?download=1', '/m/jobs/abc/file', '/m/jobs/abc/file?download=1&name=Rush+hour%2FJune', '/m/jobs/abc/file'])
    expect(calls).toEqual([
      ['/m/capabilities', 'GET', null],
      ['/m/jobs', 'POST', '{"query":"a=1"}'],
      ['/m/jobs/abc', 'GET', null],
      ['/m/jobs/abc', 'DELETE', null],
    ])
  })
  it('throws the API\'s error, but returns a job the renderer turned down', async () => {
    const { fetcher } = fake([[429, { error: 'Export limit reached.' }], [503, { ...job, state: 'failed' }], [500, 'oops']])
    const c = movieClient('/m', fetcher)
    await expect(c.submit({})).rejects.toThrow('Export limit reached.')
    expect(await c.submit({})).toEqual({ ...job, state: 'failed' })
    await expect(c.status('abc')).rejects.toThrow('Movie export: HTTP 500')
  })
})
