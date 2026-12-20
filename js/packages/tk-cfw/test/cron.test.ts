import { expect, test } from 'vitest'
import { parseCron } from '../src/index.js'

test.each([
  ['15 0 * * *', '2026-12-16T00:15:00Z', true],
  ['15 0 * * *', '2026-12-16T00:16:00Z', false],
  ['15 0 * * *', '2026-12-16T01:15:00Z', false],
  ['23 * * * *', '2026-12-16T17:23:00Z', true],
  ['0 12 20 * *', '2026-12-20T12:00:00Z', true],
  ['0 12 20 * *', '2026-12-21T12:00:00Z', false],
  ['0 0 1 6 *', '2026-06-01T00:00:00Z', true],
  ['0 0 1 6 *', '2026-07-01T00:00:00Z', false],
  ['*/15 * * * *', '2026-12-16T03:45:00Z', true],
  ['*/15 * * * *', '2026-12-16T03:50:00Z', false],
  ['5/15 * * * *', '2026-12-16T03:50:00Z', true],
  ['5/15 * * * *', '2026-12-16T03:00:00Z', false],
  ['0 9-17/4 * * *', '2026-12-16T13:00:00Z', true],
  ['0 9-17/4 * * *', '2026-12-16T15:00:00Z', false],
  // 2026-12-13 was a Sunday
  ['0 0 * * 0', '2026-12-13T00:00:00Z', true],
  ['0 0 * * 7', '2026-12-13T00:00:00Z', true],
  ['0 0 * * 1', '2026-12-13T00:00:00Z', false],
  ['0 0 * * 1,3', '2026-12-16T00:00:00Z', true],
  ['0 0 1 * 1', '2026-12-14T00:00:00Z', true],
  ['0 0 1 * 1', '2026-12-01T00:00:00Z', true],
  ['0 0 1 * 1', '2026-12-15T00:00:00Z', false],
])('`%s` at %s: %s', (expr, time, fires) => {
  expect(parseCron(expr)(new Date(time))).toBe(fires)
})

test.each([
  ['15 0 * *', 'cron needs 5 fields: 15 0 * *'],
  ['61 * * * *', 'bad cron field: 61'],
  ['0 9-5 * * *', 'bad cron field: 9-5'],
  ['*/0 * * * *', 'bad cron field: */0'],
  ['0 0 * * MON', 'bad cron field: MON'],
])('rejects `%s`', (expr, message) => {
  expect(() => parseCron(expr)).toThrow(new Error(message))
})
