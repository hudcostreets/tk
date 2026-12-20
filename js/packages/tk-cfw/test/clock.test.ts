import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { clock, type ClockEnv, type Job } from '../src/index.js'

const JOBS: Job[] = [
  { workflow: 'daily.yml', cron: '0 10 * * *', inputs: { dry_run: 'false' } },
  { workflow: 'watchdog.yml', cron: '0 * * * *' },
]
const DAILY = {
  url: 'https://api.github.com/repos/o/r/actions/workflows/daily.yml/dispatches',
  method: 'POST',
  auth: 'Bearer gh',
  body: { ref: 'main', inputs: { dry_run: 'false' } },
}
const WATCHDOG = {
  url: 'https://api.github.com/repos/o/r/actions/workflows/watchdog.yml/dispatches',
  method: 'POST',
  auth: 'Bearer gh',
  body: { ref: 'main' },
}
const started = () => new Response(null, { status: 204 })
const refused = () => Response.json({ message: 'Bad credentials' }, { status: 401 })

const errors: unknown[][] = []
beforeEach(() => {
  errors.length = 0
  vi.spyOn(console, 'error').mockImplementation((...args) => void errors.push(args))
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

/** One tick: what GitHub was sent, what was posted, how often retries were turned off, and the result or error */
async function tick(
  time: string,
  { env = { token: 'gh' }, respond = started, ref }: { env?: ClockEnv; respond?: (url: string) => Response; ref?: string } = {},
) {
  const requests: unknown[] = []
  vi.stubGlobal('fetch', async (url: string, { method, headers, body }: { method: string; headers: Record<string, string>; body: string }) => {
    requests.push({ url, method, auth: headers['authorization'], body: JSON.parse(body) })
    return respond(url)
  })
  const posts: string[][] = []
  const noRetry = vi.fn()
  const start = clock({ repo: 'o/r', jobs: JOBS, ...(ref ? { ref } : {}) })
  const result = await start(
    { scheduledTime: Date.parse(time), noRetry },
    { sync: async (messages) => { posts.push(messages); return 'ts1' }, ...env },
  ).catch((e: Error) => e.message)
  return { requests, posts, result, noRetry: noRetry.mock.calls.length }
}

test('starts what is due, with its inputs, and posts nothing', async () => {
  expect(await tick('2026-12-16T10:00:00Z')).toEqual({
    requests: [DAILY, WATCHDOG], posts: [], result: ['daily.yml', 'watchdog.yml'], noRetry: 1,
  })
  expect(await tick('2026-12-16T11:00:00Z')).toEqual({ requests: [WATCHDOG], posts: [], result: ['watchdog.yml'], noRetry: 1 })
  expect(await tick('2026-12-16T10:01:00Z')).toEqual({ requests: [], posts: [], result: [], noRetry: 1 })
})

test('runs on another branch', async () => {
  expect((await tick('2026-12-16T11:00:00Z', { ref: 'prod' })).requests).toEqual([{ ...WATCHDOG, body: { ref: 'prod' } }])
})

test("one that can't be started is posted, and doesn't stop the rest", async () => {
  expect(await tick('2026-12-16T10:00:00Z', { respond: (url) => (url === DAILY.url ? refused() : started()) })).toEqual({
    requests: [DAILY, WATCHDOG],
    posts: [[":x: Couldn't start <https://github.com/o/r/actions/workflows/daily.yml|daily.yml>: HTTP 401: Bad credentials"]],
    result: 'clock: daily.yml: HTTP 401: Bad credentials',
    noRetry: 1,
  })
})

test('several are posted together', async () => {
  expect(await tick('2026-12-16T10:00:00Z', { respond: () => new Response('<html>', { status: 502 }) })).toEqual({
    requests: [DAILY, WATCHDOG],
    posts: [[
      ":x: Couldn't start <https://github.com/o/r/actions/workflows/daily.yml|daily.yml>: HTTP 502\n"
      + ":x: Couldn't start <https://github.com/o/r/actions/workflows/watchdog.yml|watchdog.yml>: HTTP 502",
    ]],
    result: 'clock: daily.yml: HTTP 502; watchdog.yml: HTTP 502',
    noRetry: 1,
  })
})

test('GitHub being unreachable, or there being no token, is posted too', async () => {
  const unreachable = await tick('2026-12-16T11:00:00Z', { respond: () => { throw new TypeError('network down') } })
  const noToken = await tick('2026-12-16T11:00:00Z', { env: { token: undefined } })
  const post = (problem: string) => [[`:x: Couldn't start <https://github.com/o/r/actions/workflows/watchdog.yml|watchdog.yml>: ${problem}`]]
  expect([unreachable, noToken]).toEqual([
    { requests: [WATCHDOG], posts: post('TypeError: network down'), result: 'clock: watchdog.yml: TypeError: network down', noRetry: 1 },
    { requests: [], posts: post('no GitHub token'), result: 'clock: watchdog.yml: no GitHub token', noRetry: 1 },
  ])
})

test('throws the same without Slack, or when Slack fails', async () => {
  const respond = refused
  const without = await tick('2026-12-16T11:00:00Z', { respond, env: { token: 'gh', sync: undefined } })
  const failing = await tick('2026-12-16T11:00:00Z', { respond, env: { token: 'gh', sync: async () => { throw new Error('slack down') } } })
  const want = { requests: [WATCHDOG], posts: [], result: 'clock: watchdog.yml: HTTP 401: Bad credentials', noRetry: 1 }
  expect([without, failing]).toEqual([want, want])
  expect(errors).toEqual([["clock: couldn't post: Error: slack down"]])
})

test('a malformed cron throws at startup', () => {
  expect(() => clock({ repo: 'o/r', jobs: [{ workflow: 'daily.yml', cron: '0 10 * *' }] })).toThrow(new Error('cron needs 5 fields: 0 10 * *'))
})
