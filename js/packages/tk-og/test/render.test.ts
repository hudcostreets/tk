import { Resvg } from '@resvg/resvg-wasm'
import { beforeAll, describe, expect, it } from 'vitest'
import { ensureWasm, svgToPng, text, textWidth } from '../src/index.js'
import { FONTS, pngSize, WASM } from './fixtures.js'

beforeAll(() => ensureWasm(WASM))

const card = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">${body}</svg>`

describe('svgToPng', () => {
  it('rasterizes at the SVG\'s size, times `zoom`', () => {
    const svg = card(text(56, 112, 'Hoboken', 42, { fill: '#000', weight: 600 }))
    const png = svgToPng(svg, FONTS)
    expect([[...png.slice(1, 4)].map(c => String.fromCharCode(c)).join(''), pngSize(png), pngSize(svgToPng(svg, FONTS, 2))])
      .toEqual(['PNG', [1200, 630], [2400, 1260]])
  })

  it("draws text about as wide as `textWidth` says: kerning and side bearings take a few percent off", () => {
    // The ink's width, as resvg lays the text out with tk-og's fonts
    const ink = (s: string, size: number, weight: 400 | 600) => {
      const r = new Resvg(card(text(0, 100, s, size, { fill: '#000', weight })), {
        font: { fontBuffers: FONTS, defaultFontFamily: 'Inter', loadSystemFonts: false },
      })
      try { return r.getBBox()!.width } finally { r.free() }
    }
    const ratios = (['Hoboken Terminal', 'World Trade Center', '33rd Street · 2026'] as const).flatMap(s =>
      ([400, 600] as const).map(w => ink(s, 40, w) / textWidth(s, 40, w)))
    expect(ratios.every(r => r > 0.95 && r <= 1)).toBe(true)
  })
})
