import { describe, expect, it } from 'vitest'
import {
  PRESETS, colorAt, contrast, crop, cssGradient, forTheme, fromOklch, isHex, lookup, maxChroma, minContrast, mix, oklch,
  parseHex, position, rampCodec, resolve, reversed, same, sameRamp, sample, toHex, valueAt, type Gradient, type Presets,
  type Scale,
} from '../src/core.js'

const BW: Gradient = { stops: [[0, '#000000'], [1, '#ffffff']] }

describe('mix', () => {
  // Each checked against Color.js 0.7.1 (`Color.mix`, clipped to sRGB), as are 3,000 random pairs in each space
  const pairs = [['#000000', '#ffffff'], ['#ff0000', '#0000ff'], ['#ff0000', '#00ff00'], ['#808080', '#ff0000']] as const
  it.each([
    ['rgb', ['#808080', '#800080', '#808000', '#c04040']],
    ['oklab', ['#636363', '#8c53a2', '#d0a800', '#c66356']],
    // A gray has no hue, so gray to red keeps red's: the same as OKLab
    ['oklch', ['#636363', '#ba00c2', '#f99500', '#c66356']],
  ] as const)('halfway, in %s', (space, want) => {
    expect(pairs.map(([a, b]) => mix(a, b, 0.5, space))).toEqual(want)
  })
})

describe('oklch, fromOklch, maxChroma', () => {
  const round = (xs: readonly number[], places: number) => xs.map(x => +x.toFixed(places))

  it('oklch: lightness, chroma and hue in degrees; a gray has chroma and hue 0', () => {
    expect(['#ff0000', '#00ff00', '#0000ff', '#ff00ff', '#ffffff', '#000000', '#808080', '#5b63b0'].map(h => round(oklch(h), 4))).toEqual([
      [0.628, 0.2577, 29.2339],
      [0.8664, 0.2948, 142.4953],
      [0.452, 0.3132, 264.052],
      [0.7017, 0.3225, 328.3634],
      [1, 0, 0],
      [0, 0, 0],
      [0.5999, 0, 0],
      [0.5296, 0.1203, 276.9878],
    ])
  })

  it('fromOklch undoes oklch exactly, on sRGB\'s corners and 20,000 random colors', () => {
    let seed = 1
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const hexes = [
      '#000000', '#ff0000', '#00ff00', '#0000ff', '#ffff00', '#00ffff', '#ff00ff', '#ffffff',
      ...Array.from({ length: 20000 }, () => toHex([rand() * 255, rand() * 255, rand() * 255])),
    ]
    expect(hexes.filter(h => fromOklch(oklch(h)) !== h)).toEqual([])
  })

  it('out of gamut, fromOklch reduces chroma to the edge, keeping lightness and hue', () => {
    const lchs: [number, number, number][] = [[0.9, 0.3, 140], [0.5, 0.33, 30], [0.95, 0.2, 250], [0.2, 0.3, 300]]
    expect(lchs.map(lch => {
      const hex = fromOklch(lch)
      const [L, C, H] = oklch(hex)
      return [hex, +L.toFixed(2), +H.toFixed(0), Math.abs(C - maxChroma(lch[0], lch[2])) < 1e-3]
    })).toEqual([
      ['#89ff6d', 0.9, 140, true],
      ['#bb0c00', 0.5, 30, true],
      ['#e2f0ff', 0.95, 250, true],
      ['#1f003e', 0.2, 300, true],
    ])
  })

  it('maxChroma: the gamut\'s edge at a lightness and hue; 0 at black and white', () => {
    const at: [number, number][] = [[0.5, 0], [0.7, 140], [0.9, 140], [0.6, 300], [0.3, 265], [0.99, 100], [0, 30], [1, 30]]
    expect(at.map(([L, H]) => +maxChroma(L, H).toFixed(4))).toEqual([0.2027, 0.2253, 0.2137, 0.2583, 0.2059, 0.0223, 0, 0])
  })

  it('isHex: #rgb or #rrggbb, the # optional, any case', () => {
    expect(['#f00', 'F00', '#ff0000', 'aBcDeF', '#ff00', '#gg0000', '', '#'].map(isHex)).toEqual([true, true, true, true, false, false, false, false])
  })
})

describe('colorAt', () => {
  it('is the first stop\'s color below it, the last\'s above, and mixed between', () => {
    expect([-1, 0, 0.5, 1, 2].map(v => colorAt(BW, v))).toEqual(['#000000', '#000000', '#636363', '#ffffff', '#ffffff'])
  })

  it('takes stops in any order, and any hex', () => {
    expect(colorAt({ stops: [[1, '#FFF'], [0, '000']], space: 'rgb' }, 0.5)).toBe('#808080')
  })

  it('places values by the scale: a sqrt scale puts 25 of 100 halfway', () => {
    const g: Gradient = { stops: [[0, '#000000'], [100, '#ffffff']], space: 'rgb' }
    const domain = [0, 100] as const
    expect(['linear', 'sqrt'].map(scale => colorAt(g, 25, { domain, scale: scale as 'linear' | 'sqrt' }))).toEqual(['#404040', '#808080'])
  })
})

describe('scales', () => {
  it('`valueAt` undoes `position`, on each scale', () => {
    const domain = [10, 1010] as const
    const values = [10, 20, 260, 1010]
    expect((['linear', 'sqrt', 'log'] as const).map(scale => values.map(v => +valueAt(position(v, { domain, scale }), { domain, scale }).toFixed(9))))
      .toEqual([values, values, values])
  })

  it("gives the domain's ends exactly at 0 and 1, and past them (log's `expm1(log1p(300))` is 299.9999999999999)", () => {
    expect((['linear', 'sqrt', 'log'] as const).map(scale => [-1, 0, 1, 2].map(p => valueAt(p, { domain: [0, 300], scale }))))
      .toEqual([[0, 0, 300, 300], [0, 0, 300, 300], [0, 0, 300, 300]])
  })

  it('places the domain\'s middle at half on a linear scale, `√½` on sqrt, and `log1p(50) / log1p(100)` on log', () => {
    const domain = [0, 100] as const
    expect((['linear', 'sqrt', 'log'] as const).map(scale => +position(50, { domain, scale }).toFixed(4))).toEqual([0.5, 0.7071, 0.8519])
  })
})

describe('sample and cssGradient', () => {
  it('`sample` spaces colors evenly along the bar', () => {
    expect(sample(BW, 3)).toEqual(['#000000', '#636363', '#ffffff'])
  })

  it('in sRGB, a CSS gradient is the stops, where they fall along the bar', () => {
    const g: Gradient = { stops: [[0, '#000000'], [25, '#ff0000'], [100, '#ffffff']], space: 'rgb' }
    expect(cssGradient(g, { domain: [0, 100], scale: 'sqrt' })).toBe('linear-gradient(to right, #000000 0%, #ff0000 50%, #ffffff 100%)')
  })

  it('in OKLab, it samples every 1/32 of the bar, and at each stop', () => {
    const css = cssGradient({ stops: [[0, '#000000'], [0.3, '#ff0000'], [1, '#ffffff']] })
    const points = [...css.matchAll(/(#[0-9a-f]{6}) ([\d.]+)%/g)].map(([, color, at]) => [color, +at!])
    expect([points.length, points[0], points.find(([, at]) => at === 30), points.at(-1)])
      .toEqual([34, ['#000000', 0], ['#ff0000', 30], ['#ffffff', 100]])
  })
})

describe('lookup', () => {
  it('gives the end stops outside them, and the first for `NaN`', () => {
    expect([0, 0.5, 1, 2, -1, NaN].map(lookup(BW, {}, 2))).toEqual([
      [0, 0, 0], [99, 99, 99], [255, 255, 255], [255, 255, 255], [0, 0, 0], [0, 0, 0],
    ])
  })

  /** The largest channel difference between `lookup` and `colorAt`, over 20k values from below the domain to past it */
  function worst(g: Gradient, along: { domain: readonly [number, number], scale: Scale }, n?: number) {
    const at = lookup(g, along, n)
    const [lo, hi] = along.domain
    let d = 0
    for (let i = 0; i < 20_000; i++) {
      const v = lo + (i / 19_999) ** 3 * (hi - lo) * 1.05 - (hi - lo) * 0.01
      const [a, b] = [at(v), parseHex(colorAt(g, v, along))]
      d = Math.max(d, ...a.map((c, k) => Math.abs(c - b[k]!)))
    }
    return d
  }
  const SCALES3 = ['linear', 'sqrt', 'log'] as const

  it("in sRGB, matches `colorAt` exactly, on any scale (jc-taxes' light ramp for lot totals, stops 2% of a linear bar apart)", () => {
    const g: Gradient = { stops: [[0, '#ffffff'], [10e3, '#ff4747'], [50e3, '#e6be00'], [800e3, '#00d600']], space: 'rgb' }
    // Stops past the domain's end: between 20 and 25, `colorAt` gives the stop at 25's color, not the last's
    const past: Gradient = { stops: [[0, '#000000'], [12, '#ff0000'], [25, '#00ff00'], [30, '#0000ff']], space: 'rgb' }
    expect([SCALES3.map(scale => worst(g, { domain: [0, 2e6], scale })), SCALES3.map(scale => worst(past, { domain: [0, 20], scale }))])
      .toEqual([[0, 0, 0], [0, 0, 0]])
  })

  it('in OKLab and OKLCH, is within 1/255 of `colorAt`, on any scale', () => {
    const g: Gradient = { stops: [[0, '#ffffff'], [10e3, '#ff4747'], [50e3, '#e6be00'], [800e3, '#00d600']] }
    const viridis = resolve('viridis', PRESETS, { domain: [0, 2e6], scale: 'log' })
    expect([
      SCALES3.map(scale => worst(g, { domain: [0, 2e6], scale })),
      SCALES3.map(scale => worst({ ...g, space: 'oklch' }, { domain: [0, 2e6], scale })),
      SCALES3.map(scale => worst(viridis, { domain: [0, 2e6], scale })),
    ]).toEqual([[1, 1, 1], [1, 1, 1], [0, 0, 0]])
  })
})

describe('crop', () => {
  it('stretches a part over 0 to 1, with stops at its ends in the colors there', () => {
    const g: Gradient = { stops: [[0, '#000000'], [0.5, '#ff0000'], [1, '#ffffff']], space: 'rgb' }
    expect(crop(g, [0.25, 1])).toEqual({ stops: [[0, '#800000'], [1 / 3, '#ff0000'], [1, '#ffffff']], space: 'rgb' })
  })

  it('colors as the original does, in OKLab, to within a hex digit', () => {
    const [from, to] = [0.37, 1]
    const cropped = crop(PRESETS.inferno, [from, to])
    const worst = Math.max(...Array.from({ length: 101 }, (_, i) => i / 100).flatMap(p => {
      const [a, b] = [colorAt(cropped, p), colorAt(PRESETS.inferno, from + p * (to - from))]
      return [1, 3, 5].map(k => Math.abs(parseInt(a.slice(k, k + 2), 16) - parseInt(b.slice(k, k + 2), 16)))
    }))
    expect([cropped.stops.length, worst]).toEqual([8, 1])
  })
})

describe('reversed, same, forTheme', () => {
  it('reverses along the bar, keeping colors', () => {
    const g: Gradient = { stops: [[0, '#000000'], [30, '#ff0000'], [100, '#ffffff']] }
    expect(reversed(g, { domain: [0, 100] }).stops).toEqual([[0, '#ffffff'], [70, '#ff0000'], [100, '#000000']])
  })

  it('`same`: the same stops in the same space, however written', () => {
    expect([
      same(BW, { stops: [[1, '#FFF'], [0, '#000']], space: 'oklab' }),
      same(BW, { ...BW, space: 'rgb' }),
      sameRamp('inferno', 'inferno'),
      sameRamp('inferno', BW),
    ]).toEqual([true, false, true, false])
  })

  it('`forTheme` picks a theme\'s value, or the one value', () => {
    expect([forTheme({ dark: 'a', light: 'b' }, true), forTheme({ dark: 'a', light: 'b' }, false), forTheme(BW, false)])
      .toEqual(['a', 'b', BW])
  })
})

describe('resolve', () => {
  const presets: Presets = { bw: BW, shades: { dark: { stops: [[0, '#5b63b0'], [1, '#8189d6']] }, light: { stops: [[0, '#8189d6'], [1, '#5b63b0']] } } }
  const along = { domain: [2011, 2026] as const }

  it('spreads a preset along the bar, whatever the domain; `_r` reverses it', () => {
    expect([resolve('bw', presets, along).stops, resolve('bw_r', presets, along).stops]).toEqual([
      [[2011, '#000000'], [2026, '#ffffff']],
      [[2011, '#ffffff'], [2026, '#000000']],
    ])
  })

  it('follows a themed preset\'s theme, and returns a gradient as it is', () => {
    expect([resolve('shades', presets, { dark: false }).stops[0], resolve(BW, presets)]).toEqual([[0, '#8189d6'], BW])
  })

  it('throws on a name no preset has', () => {
    expect(() => resolve('nope', presets)).toThrow('No preset named nope')
  })
})

describe('contrast', () => {
  it('is WCAG\'s ratio', () => {
    expect([contrast('#000000', '#ffffff'), contrast('#ffffff', '#ffffff'), +contrast('#777777', '#ffffff').toFixed(2)]).toEqual([21, 1, 4.48])
  })

  it('`minContrast` is the lowest of any sample against any color', () => {
    expect([minContrast(BW, ['#000000'], 3), +minContrast(BW, ['#808080'], 2).toFixed(2)]).toEqual([1, 3.95])
  })
})

describe('rampCodec', () => {
  const presets = PRESETS
  const codec = rampCodec({ init: 'viridis', presets })

  it('leaves the default out of the URL', () => {
    expect([codec.encode('viridis'), codec.decode(undefined)]).toEqual([undefined, 'viridis'])
  })

  it('writes a preset\'s name, reversed or not', () => {
    expect(['inferno', 'inferno_r'].map(r => [codec.encode(r), codec.decode(codec.encode(r))])).toEqual([['inferno', 'inferno'], ['inferno_r', 'inferno_r']])
  })

  it('writes stops as `value hex …`, after a space that isn\'t the default, and reads them back', () => {
    const g: Gradient = { stops: [[1, '#8189D6'], [0.1 + 0.2, '#5b63b0']], space: 'oklch' }
    const encoded = codec.encode(g)!
    expect([encoded, codec.decode(encoded), new URLSearchParams({ c: encoded }).toString()]).toEqual([
      'oklch 0.3 5b63b0 1 8189d6',
      { stops: [[0.3, '#5b63b0'], [1, '#8189d6']], space: 'oklch' },
      'c=oklch+0.3+5b63b0+1+8189d6',
    ])
  })

  it('reads jc-taxes\' links, both formats, as sRGB when told', () => {
    const jc = rampCodec({ init: BW, space: 'rgb' })
    const want: Gradient = { stops: [[0, '#606060'], [3.8, '#ff0000'], [92.6, '#00ff00']], space: 'rgb' }
    expect([jc.decode('0 606060 3.8 ff0000 92.6 00ff00'), jc.decode('0:606060,3.8:ff0000,92.6:00ff00'), jc.encode(want)])
      .toEqual([want, want, '0 606060 3.8 ff0000 92.6 00ff00'])
  })

  it('falls back to the default on anything else', () => {
    const bad = ['nope', '0 606060 3.8', '0 zzzzzz', 'x 606060', '']
    expect([bad.map(s => codec.decode(s)), bad.map(s => codec.accepts(s))]).toEqual([bad.map(() => 'viridis'), bad.map(() => false)])
  })
})

describe('PRESETS', () => {
  it('run from 0 to 1, dark to light', () => {
    expect(Object.entries(PRESETS).map(([name, g]) => [name, g.stops[0], g.stops.at(-1)])).toEqual([
      ['viridis', [0, '#440154'], [1, '#fde725']],
      ['inferno', [0, '#000004'], [1, '#fcffa4']],
      ['magma', [0, '#000004'], [1, '#fcfdbf']],
      ['cividis', [0, '#002051'], [1, '#fdea45']],
      ['greys', [0, '#000000'], [1, '#ffffff']],
    ])
  })
})
