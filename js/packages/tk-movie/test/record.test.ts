// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { movieFrames, movieTimes } from '../src/index.js'
import { canRecord, recordMovie, recordPage } from '../src/record.js'

describe('movieTimes', () => {
  it('spaces one moment per frame from `from`, stopping a frame short of `to`', () => {
    expect([movieTimes(0, 100, 1, 4), movieTimes(1000, 1003, 0.5, 6), movieTimes(0, 10, 0, 30)]).toEqual([[0, 25, 50, 75], [1000, 1001, 1002], []])
    expect([movieFrames(30, 30), movieFrames(2.5, 24), movieFrames(0.1, 25)]).toEqual([900, 60, 3])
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
  it('needs a page with `draw` to record it', () => {
    expect(() => recordPage({ frames: 3, fps: 30, seek: async () => {} }, { width: 100, height: 100 })).toThrow('This page can\'t be recorded in the browser: its movie mode has no `draw`')
  })
})
