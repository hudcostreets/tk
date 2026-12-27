// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { movieTimes } from '../src/index.js'
import { canRecord, recordMovie } from '../src/record.js'

describe('movieTimes', () => {
  it('spaces one moment per frame from `from`, stopping a frame short of `to`', () => {
    expect([movieTimes(0, 100, 1, 4), movieTimes(1000, 1003, 0.5, 6), movieTimes(0, 10, 0, 30)]).toEqual([[0, 25, 50, 75], [1000, 1001, 1002], []])
  })
})

// Encoding itself needs WebCodecs, which happy-dom lacks: it's checked in Chrome, on the demo page
describe('without WebCodecs', () => {
  it('says it can\'t record, and why', async () => {
    const o = { times: [0], seek: async () => {}, draw: () => {}, width: 100, height: 100, fps: 30 }
    expect(await canRecord(100, 100)).toBe(false)
    await expect(recordMovie(o)).rejects.toThrow('This browser can\'t encode video (no WebCodecs)')
    await expect(recordMovie({ ...o, times: [] })).rejects.toThrow('Nothing to record')
  })
})
