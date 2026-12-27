import { describe, expect, it } from 'vitest'
import { niceTicks, spread } from '../src/index.js'

describe('niceTicks', () => {
  it('round ticks inside the range, by default', () => {
    expect([niceTicks(0, 100), niceTicks(-0.3, 1.1), niceTicks(3, 47, { n: 5 }), niceTicks(3, 47, { n: 4 })]).toEqual([
      [0, 20, 40, 60, 80, 100],
      [-0.25, 0, 0.25, 0.5, 0.75, 1],
      [10, 20, 30, 40],
      // A step at least the range over `n`: 44 / 4 = 11 rounds up to 20
      [20, 40],
    ])
  })

  it('rounds ticks to their step, however fine', () => {
    expect([niceTicks(0.0000214, 0.0000316, { n: 5 }), niceTicks(0.1, 0.7, { n: 6 })]).toEqual([
      [0.0000225, 0.000025, 0.0000275, 0.00003],
      [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7],
    ])
  })

  it('an axis from 0 that ends on a tick past the top, stepping by whole numbers (path\'s and crashes\' `ticks`)', () => {
    const axis = (max: number) => niceTicks(0, max, { n: 5, steps: [1, 2, 5], cover: true, minStep: 1 })
    expect([axis(47), axis(3), axis(0.4), axis(0), axis(1234)]).toEqual([
      [0, 10, 20, 30, 40, 50],
      [0, 1, 2, 3],
      [0, 1],
      [0, 1],
      [0, 500, 1000, 1500],
    ])
  })
})

describe('spread', () => {
  it('pushes labels apart, keeps them inside the range, and keeps their order', () => {
    expect([
      spread([100, 102, 300], 10, 0, 400),
      spread([398, 395], 10, 0, 400),
      spread([0, -5], 10, 0, 400),
    ]).toEqual([
      [100, 110, 300],
      [400, 390],
      [10, 0],
    ])
  })
})
