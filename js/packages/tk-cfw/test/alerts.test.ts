import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { EMPTY_ALERTS, runAlerts, runRules, slackSync, type AlertState, type Rule, type Sync } from '../src/index.js'
import { fakeBucket } from './fake-bucket.js'

const rule: Rule<boolean> = { id: 'r', description: 'ok again', check: (bad) => (bad ? 'broken' : null) }
const now = new Date('2026-12-19T00:00:00Z')

const FIRED = { messages: ['broken'] }
const RESOLVED = { messages: ['broken', ':white_check_mark: *Resolved*: ok again'], thread: 'ts1' }
const FIRING = { since: '2026-12-19T00:00:00.000Z', thread: 'ts1', text: 'broken' }
const IDLE: AlertState = { pending: {}, firing: {} }

/** A `Sync` that records what it's given, and throws on the calls numbered in `fail` */
function recorder(fail: number[] = []): { posts: unknown[]; sync: Sync } {
  const posts: unknown[] = []
  let calls = 0
  return {
    posts,
    sync: async (messages, thread) => {
      if (fail.includes(calls++)) throw new Error('slack down')
      posts.push(thread ? { messages, thread } : { messages })
      return 'ts1'
    },
  }
}

/** Feed a sequence of snapshots through `runRules`; returns what was posted, and the final state. */
async function play(bads: boolean[], { fail = [], threshold }: { fail?: number[]; threshold?: number } = {}) {
  const { posts, sync } = recorder(fail)
  let state = EMPTY_ALERTS
  for (const bad of bads) state = await runRules([rule], bad, state, sync, { now, ...(threshold ? { threshold } : {}) })
  return { posts, state }
}

const errors: unknown[][] = []
beforeEach(() => {
  errors.length = 0
  vi.spyOn(console, 'error').mockImplementation((...args) => void errors.push(args))
})
afterEach(() => vi.restoreAllMocks())

test('a single bad evaluation posts nothing', async () => {
  expect(await play([true, false])).toEqual({ posts: [], state: IDLE })
})

test('bad evaluations only count in a row', async () => {
  expect(await play([true, false, true])).toEqual({ posts: [], state: { pending: { r: 1 }, firing: {} } })
})

test('fires once after two bad evaluations in a row, and stays quiet while firing', async () => {
  expect(await play([true, true, true, true])).toEqual({ posts: [FIRED], state: { pending: {}, firing: { r: FIRING } } })
})

test('fires at once with a threshold of 1', async () => {
  expect(await play([true], { threshold: 1 })).toEqual({ posts: [FIRED], state: { pending: {}, firing: { r: FIRING } } })
})

test('resolves in the same thread', async () => {
  expect(await play([true, true, false, false])).toEqual({ posts: [FIRED, RESOLVED], state: IDLE })
})

test('retries a failed post next time', async () => {
  expect(await play([true, true, true], { fail: [0] })).toEqual({ posts: [FIRED], state: { pending: {}, firing: { r: FIRING } } })
  expect(await play([true, true, false, false], { fail: [1] })).toEqual({ posts: [FIRED, RESOLVED], state: IDLE })
  expect(errors).toEqual([['alert r: Error: slack down'], ['alert r: Error: slack down']])
})

test('an empty message still fires', async () => {
  const { posts, sync } = recorder()
  const state = await runRules([{ ...rule, check: () => '' }], true, EMPTY_ALERTS, sync, { now, threshold: 1 })
  expect({ posts, state }).toEqual({ posts: [{ messages: [''] }], state: { pending: {}, firing: { r: { ...FIRING, text: '' } } } })
})

test('resolves a rule that was removed while firing, and retries if that fails', async () => {
  const { posts, sync } = recorder([0])
  const firing: AlertState = { pending: {}, firing: { r: FIRING } }
  const failed = await runRules([], false, firing, sync, { now })
  expect({ posts: [...posts], state: failed }).toEqual({ posts: [], state: firing })
  const done = await runRules([], false, failed, sync, { now })
  expect({ posts, state: done }).toEqual({
    posts: [{ messages: ['broken', ':white_check_mark: *Resolved*: `r` is no longer checked'], thread: 'ts1' }],
    state: IDLE,
  })
})

test('`runAlerts` keeps its state in the bucket', async () => {
  const { bucket, objects } = fakeBucket()
  const { posts, sync } = recorder()
  const states: unknown[] = []
  for (const bad of [true, true, false]) {
    await runAlerts(bucket, 'state/alerts.json', [rule], bad, sync, { now })
    states.push(Object.fromEntries([...objects].map(([key, text]) => [key, JSON.parse(text)])))
  }
  expect({ posts, states }).toEqual({
    posts: [FIRED, RESOLVED],
    states: [
      { 'state/alerts.json': { pending: { r: 1 }, firing: {} } },
      { 'state/alerts.json': { pending: {}, firing: { r: FIRING } } },
      { 'state/alerts.json': IDLE },
    ],
  })
})

test('`slackSync` starts a thread, then extends it', async () => {
  const calls: unknown[][] = []
  const sync = slackSync({ sync: async (...args) => { calls.push(args); return { threadId: 'ts1' } } })
  expect([await sync(['a']), await sync(['a', 'b'], 'ts1')]).toEqual(['ts1', 'ts1'])
  expect(calls).toEqual([[{ messages: ['a'] }, undefined], [{ messages: ['a', 'b'] }, { threadTs: 'ts1' }]])
})
