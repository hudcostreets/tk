import { describe, expect, it } from 'vitest'
import { charWidth, clip, esc, textWidth } from '../src/index.js'

// At 2048 px, a width is Inter's advance in font units (2048 to the em), exactly
const UNITS = 2048

describe('textWidth', () => {
  it("sums Inter's advance widths, per weight, for any character Inter has", () => {
    expect([
      textWidth('Hi', UNITS), textWidth('Hi', UNITS, 600),
      textWidth('é Δ…', UNITS), textWidth('é Δ…', UNITS, 600),
    ]).toEqual([
      1522 + 496, 1527 + 536,
      1194 + 576 + 1395 + 1770, 1211 + 516 + 1479 + 1958,
    ])
  })

  it("counts a character Inter lacks as `.notdef`, the box resvg draws for it", () => {
    expect([charWidth('漢'), charWidth('🚲', 600), textWidth('H漢', UNITS)]).toEqual([1344 / 2048, 1344 / 2048, 1522 + 1344])
  })
})

describe('clip', () => {
  const SIZE = 20
  it('keeps text that fits', () => {
    expect(clip('Hoboken', 1000, SIZE)).toBe('Hoboken')
  })

  it('cuts text to what fits with an ellipsis, dropping spaces before it', () => {
    expect([
      clip('Hoboken Terminal', textWidth('Hoboken…', SIZE) + 0.01, SIZE),
      clip('Hoboken Terminal', textWidth('Hoboken …', SIZE) + 0.01, SIZE),
      clip('Hoboken Terminal', textWidth('Hoboken T…', SIZE, 600) + 0.01, SIZE, 600),
      clip('Hoboken', 1, SIZE),
    ]).toEqual(['Hoboken…', 'Hoboken…', 'Hoboken T…', '…'])
  })
})

describe('esc', () => {
  it('escapes what SVG text and attributes need', () => {
    expect(esc(`A&B <i> "x" 'y'`)).toBe('A&amp;B &lt;i&gt; &quot;x&quot; &#39;y&#39;')
  })
})
