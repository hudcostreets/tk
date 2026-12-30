import { describe, expect, it } from 'vitest'
import {
  EASES, KEY_EPS, easeAt, formatTime, keyAt, lerp, rect, removeKey, reshape, segmentAt, setEase, setKey, valueAt, widest,
  type Ease, type Key, type Rect,
} from '../src/core.js'

const FULL: Rect = { x: 0, y: 0, w: 1, h: 1 }
const TOP_LEFT: Rect = { x: 0, y: 0, w: 0.5, h: 0.5 }

const round = (places: number) => (v: number) => Math.round(v * 10 ** places) / 10 ** places
/** A rect's fields to 4 places, for exact comparison (gify's tests' rounding) */
const r4 = (r: Rect) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, round(4)(v)]))

/** Two keyframes, zooming from the full frame at 0s to the top-left quadrant at 2s, by `ease`. */
const zoom = (ease: Ease): Key<Rect>[] => [{ t: 0, value: FULL, ease }, { t: 2, value: TOP_LEFT, ease }]

describe('eases (gify\'s, with their values)', () => {
  it('start at 0 and end at 1, with their own pace in between', () => {
    const at = (u: number) => Object.fromEntries(EASES.map(e => [e, round(4)(easeAt(e, u))]))
    expect([at(0), at(0.25), at(0.5), at(1)]).toEqual([
      { linear: 0, smooth: 0, in: 0, out: 0, hold: 0 },
      { linear: 0.25, smooth: 0.0625, in: 0.0156, out: 0.5781, hold: 0 },
      { linear: 0.5, smooth: 0.5, in: 0.125, out: 0.875, hold: 0 },
      { linear: 1, smooth: 1, in: 1, out: 1, hold: 1 },
    ])
  })

  it('clamp progress outside a segment', () => {
    expect(EASES.map(e => [easeAt(e, -1), easeAt(e, 2)])).toEqual(EASES.map(() => [0, 1]))
  })
})

describe('Bézier eases', () => {
  const us = [0.1, 0.25, 0.5, 0.75, 0.9]

  it('`[0, 0, 1, 1]` is linear', () => {
    expect(us.map(u => round(9)(easeAt({ bezier: [0, 0, 1, 1] }, u)))).toEqual(us)
  })

  it('match Chrome\'s `cubic-bezier()` to 1e-3 (sampled with the Web Animations API), overshoot included', () => {
    // From `Element.animate(…, { easing: 'cubic-bezier(…)' })`'s `getComputedTiming().progress`, Chrome 2026-12
    const at = (bezier: [number, number, number, number]) => us.map(u => round(3)(easeAt({ bezier }, u)))
    expect([at([0.25, 0.1, 0.25, 1]), at([0.42, 0, 0.58, 1]), at([0.34, 1.56, 0.64, 1])]).toEqual([
      [0.095, 0.409, 0.802, 0.96, 0.994],
      [0.02, 0.129, 0.5, 0.871, 0.98],
      [0.404, 0.816, 1.087, 1.06, 1.013],
    ])
  })

  it('are exactly 0 and 1 at the ends', () => {
    const b: Ease = { bezier: [0.34, 1.56, 0.64, 1] }
    expect([easeAt(b, 0), easeAt(b, 1), easeAt(b, -0.5), easeAt(b, 1.5)]).toEqual([0, 1, 0, 1])
  })
})

describe('valueAt', () => {
  it('rect: the center moves in a straight line, the size scales geometrically', () => {
    expect([
      valueAt(zoom('linear'), -1, rect),
      valueAt(zoom('linear'), 0, rect),
      valueAt(zoom('linear'), 2, rect),
      valueAt(zoom('linear'), 3, rect),
      // Halfway: size √(1 · 0.5) = 0.7071, centered at (0.5 + 0.25) / 2 = 0.375
      r4(valueAt(zoom('linear'), 1, rect)),
      // A quarter of the way, smooth has moved 1/16 of the way: size 0.5^(1/16)
      r4(valueAt(zoom('smooth'), 0.5, rect)),
      valueAt(zoom('hold'), 1.99, rect),
    ]).toEqual([
      FULL, FULL, TOP_LEFT, TOP_LEFT,
      { x: 0.0214, y: 0.0214, w: 0.7071, h: 0.7071 },
      { x: 0.0056, y: 0.0056, w: 0.9576, h: 0.9576 },
      FULL,
    ])
  })

  it('moves each segment by its first keyframe\'s ease', () => {
    const mid: Rect = { x: 0.25, y: 0.25, w: 0.5, h: 0.5 }
    // Linear zoom into the center, hold there, then cut to the top-left quadrant at 3s; the last keyframe's ease is unused
    const keys: Key<Rect>[] = [{ t: 0, value: FULL, ease: 'linear' }, { t: 2, value: mid, ease: 'hold' }, { t: 3, value: TOP_LEFT, ease: 'in' }]
    expect([r4(valueAt(keys, 1, rect)), ...[2, 2.99, 3, 4].map(t => valueAt(keys, t, rect))]).toEqual([
      { x: 0.1464, y: 0.1464, w: 0.7071, h: 0.7071 },
      mid, mid, TOP_LEFT, TOP_LEFT,
    ])
  })

  it('lerp: numbers, by a Bézier ease that overshoots', () => {
    const keys: Key<number>[] = [{ t: 0, value: 10, ease: { bezier: [0.34, 1.56, 0.64, 1] } }, { t: 1, value: 20, ease: 'linear' }]
    expect([0, 0.5, 1].map(t => round(2)(valueAt(keys, t, lerp)))).toEqual([10, 20.87, 20])
  })
})

describe('editing', () => {
  it('segmentAt: the segment the playhead is in; at a keyframe, the one leaving it', () => {
    const times = [0, 2, 3]
    expect([
      [-1, 0, 1, 2 - KEY_EPS / 2, 2, 2.5, 3, 4].map(t => segmentAt(times, t)),
      [segmentAt([], 1), segmentAt([1], 1)],
    ]).toEqual([[0, 0, 0, 1, 1, 1, 1, 1], [-1, -1]])
  })

  it('setEase sets one segment\'s ease', () => {
    expect(setEase(zoom('smooth'), 0, 'hold')).toEqual([{ t: 0, value: FULL, ease: 'hold' }, { t: 2, value: TOP_LEFT, ease: 'smooth' }])
  })

  it('setKey inserts in time order, or replaces the value of the keyframe at that time', () => {
    const a: Key<Rect> = { t: 0, value: FULL, ease: 'linear' }
    const b: Key<Rect> = { t: 2, value: TOP_LEFT, ease: 'out' }
    const mid: Rect = { x: 0.1, y: 0.1, w: 0.8, h: 0.8 }
    expect([
      // Splitting a segment: both halves keep its ease
      setKey([a, b], 1, mid),
      // Within `KEY_EPS` of a keyframe: that one, keeping its time and ease
      setKey([a, b], 2 - KEY_EPS / 2, mid),
      // Past either end: the nearest segment's ease (not the last keyframe's own, which no segment used)
      setKey([a, b], 3, mid),
      setKey([b], -1, mid),
      setKey([], 1, mid),
    ]).toEqual([
      [a, { t: 1, value: mid, ease: 'linear' }, b],
      [a, { t: 2, value: mid, ease: 'out' }],
      [a, b, { t: 3, value: mid, ease: 'linear' }],
      [{ t: -1, value: mid, ease: 'out' }, b],
      [{ t: 1, value: mid, ease: 'smooth' }],
    ])
  })

  it('keyAt finds a keyframe within `KEY_EPS`; removeKey leaves the merged segment the earlier one\'s ease', () => {
    const keys: Key<number>[] = [{ t: 0, value: 0, ease: 'in' }, { t: 1, value: 5, ease: 'hold' }, { t: 2, value: 10, ease: 'out' }]
    expect([
      [1 + KEY_EPS / 2, 1 + KEY_EPS * 2, 2].map(t => keyAt(keys, t)),
      removeKey(keys, 1),
      valueAt(removeKey(keys, 1), 1, lerp),
    ]).toEqual([
      [1, -1, 2],
      [{ t: 0, value: 0, ease: 'in' }, { t: 2, value: 10, ease: 'out' }],
      1.25,
    ])
  })
})

describe('rects', () => {
  it('reshape keeps the center and area, fitting the frame', () => {
    expect([
      r4(reshape({ x: 0.25, y: 0.25, w: 0.5, h: 0.5 }, 2)),
      // The full frame at 2:1 would overflow: shrunk to fit, then centered
      r4(reshape(FULL, 2)),
    ]).toEqual([{ x: 0.1464, y: 0.3232, w: 0.7071, h: 0.3536 }, { x: 0, y: 0.25, w: 1, h: 0.5 }])
  })

  it('widest: the keyframes\' widest rect, else the fallback', () => {
    expect([widest(zoom('linear'), TOP_LEFT), widest([], TOP_LEFT)]).toEqual([FULL, TOP_LEFT])
  })
})

it('formatTime: `m:ss.cc`', () => {
  expect([0, 1.9, 4.267, 59.996, 61.5, 600].map(formatTime)).toEqual(['0:00.00', '0:01.90', '0:04.27', '1:00.00', '1:01.50', '10:00.00'])
})
