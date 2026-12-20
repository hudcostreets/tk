import { expect, test } from 'vitest'
import { serveHealth, withChecks, type Rule } from '../src/index.js'
import { fakeBucket } from './fake-bucket.js'

interface Disk { computed_at: number; used: number }
const RULES: Rule<Disk>[] = [
  { id: 'disk-full', description: 'disk has room', check: ({ used }) => (used > 0.9 ? `disk ${used * 100}% full` : null) },
  { id: 'disk-empty', description: 'disk has data', check: ({ used }) => (used === 0 ? 'disk empty' : null) },
]

test('`withChecks` adds every rule\'s result to the snapshot', () => {
  expect(withChecks(RULES, { computed_at: 5, used: 0.95 })).toEqual({
    computed_at: 5,
    used: 0.95,
    checks: [
      { id: 'disk-full', ok: false, detail: 'disk 95% full' },
      { id: 'disk-empty', ok: true, detail: 'disk has data' },
    ],
  })
})

const read = async (res: Response) => ({ status: res.status, headers: Object.fromEntries(res.headers), body: await res.text() })

test('`serveHealth` returns the stored snapshot', async () => {
  const { bucket } = fakeBucket({ 'state/health.json': '{"computed_at":5,"checks":[]}' })
  expect(await read(await serveHealth(bucket, 'state/health.json'))).toEqual({
    status: 200,
    headers: { 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=30', 'content-type': 'application/json' },
    body: '{"computed_at":5,"checks":[]}',
  })
})

test('`serveHealth` is a 503 before the first snapshot', async () => {
  expect(await read(await serveHealth(fakeBucket().bucket, 'state/health.json'))).toEqual({
    status: 503,
    headers: { 'content-type': 'text/plain;charset=UTF-8' },
    body: 'No health snapshot yet\n',
  })
})
