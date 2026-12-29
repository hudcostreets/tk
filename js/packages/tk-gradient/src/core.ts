/**
 * `tk-gradient`'s core: color ramps, their colors at any value, presets, contrast, and a URL codec. No DOM and no
 * React, so a Worker can draw a card in the same colors as the page.
 */

export { PRESETS } from './presets.js'

const { atan2, cbrt, cos, expm1, floor, hypot, log1p, max, min, PI, round, sin, sqrt } = Math

/** A stop: a value, in the domain's units (`[0, 1]` unless a site passes a domain), and a hex color. A Plotly
 *  colorscale is a list of these, so pltly's `INFERNO` is `{ stops: INFERNO }`. */
export type Stop = readonly [number, string]

/** What colors between stops are mixed in:
 *  - `'oklab'` (the default): even steps, with no gray in the middle of two hues;
 *  - `'oklch'`: around the hue wheel, the shorter way, for a sequence of hues;
 *  - `'rgb'`: sRGB, as CSS gradients and most charts mix (red to green passes through brown). */
export type Space = 'oklab' | 'oklch' | 'rgb'
export const SPACES: readonly Space[] = ['oklab', 'oklch', 'rgb']

export interface Gradient {
  stops: readonly Stop[]
  space?: Space | undefined
}

/** How values map along the bar, between the domain's ends. `log` is `log1p` of the distance from the low end, as
 *  jc-taxes' maps have it, so the low end itself is fine. */
export type Scale = 'linear' | 'sqrt' | 'log'
export const SCALES: readonly Scale[] = ['linear', 'sqrt', 'log']

export type Domain = readonly [number, number]

/** Where values sit along the bar: the domain (`[0, 1]` by default) and the scale (`'linear'`). */
export interface Along {
  domain?: Domain | undefined
  scale?: Scale | undefined
}

const UNIT: Domain = [0, 1]

/** Where `v` sits along the bar, from 0 to 1. */
export function position(v: number, along: Along = {}): number {
  return positioner(along)(v)
}

/** `position` along one bar, with its constants worked out once */
function positioner({ domain: [lo, hi] = UNIT, scale = 'linear' }: Along = {}): (v: number) => number {
  const range = hi - lo
  if (!(range > 0)) return () => 0
  const logRange = log1p(range)
  const at = scale === 'sqrt' ? (x: number) => sqrt(x / range)
    : scale === 'log' ? (x: number) => log1p(x) / logRange
    : (x: number) => x / range
  return v => at(min(max(v - lo, 0), range))
}

/** The value at `p` along the bar (0 to 1): `position`'s inverse. The ends are the domain's own, without float noise. */
export function valueAt(p: number, { domain: [lo, hi] = UNIT, scale = 'linear' }: Along = {}): number {
  const range = hi - lo
  const q = min(max(p, 0), 1)
  if (q === 0) return lo
  if (q === 1) return hi
  switch (scale) {
    case 'sqrt': return lo + q * q * range
    case 'log': return lo + expm1(q * log1p(range))
    default: return lo + q * range
  }
}

// Colors

export type RGB = [number, number, number]

/** `#rgb` or `#rrggbb` (the `#` optional, any case) as 0–255 channels. */
export function parseHex(hex: string): RGB {
  const h = hex.startsWith('#') ? hex.slice(1) : hex
  const full = h.length === 3 ? [...h].map(c => c + c).join('') : h
  if (!/^[0-9a-f]{6}$/i.test(full)) throw new Error(`Not a hex color: ${hex}`)
  return [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16)) as RGB
}

const isHex = (s: string) => /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s)

/** 0–255 channels as `#rrggbb`, rounded and clipped. */
export function toHex([r, g, b]: readonly number[]): string {
  return `#${[r, g, b].map(c => min(max(round(c ?? 0), 0), 255).toString(16).padStart(2, '0')).join('')}`
}

/** `hex` as `#rrggbb`, lowercase. */
export const normalHex = (hex: string): string => toHex(parseHex(hex))

const toLinear = (c: number) => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
const toGamma = (c: number) => c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055

/** sRGB (0–255) to OKLab, by Björn Ottosson's matrices. */
function oklab(rgb: RGB): RGB {
  const [r, g, b] = rgb.map(c => toLinear(c / 255)) as RGB
  const l = cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
  ]
}

/** OKLab to sRGB (0–255), clipped to its gamut. */
function fromOklab([L, a, b]: RGB): RGB {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
  ].map(c => toGamma(min(max(c, 0), 1)) * 255) as RGB
}

/** Below this chroma a color has no hue to speak of (a gray), and takes the other end's, as CSS does. */
const GRAY = 1e-4

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** The color `t` of the way from `a` to `b`, mixed in `space`. */
export function mix(a: string, b: string, t: number, space: Space = 'oklab'): string {
  return toHex(mixRGB(parseHex(a), parseHex(b), t, space))
}

/** `mix`, on 0–255 channels, unrounded */
function mixRGB(x: RGB, y: RGB, t: number, space: Space): RGB {
  if (space === 'rgb') return x.map((c, i) => lerp(c, y[i]!, t)) as RGB
  const [p, q] = [oklab(x), oklab(y)]
  if (space === 'oklab') return fromOklab(p.map((c, i) => lerp(c, q[i]!, t)) as RGB)
  const [c1, c2] = [hypot(p[1], p[2]), hypot(q[1], q[2])]
  let [h1, h2] = [atan2(p[2], p[1]), atan2(q[2], q[1])]
  if (c1 < GRAY) h1 = h2
  if (c2 < GRAY) h2 = h1
  // The shorter way around
  let dh = h2 - h1
  if (dh > PI) dh -= 2 * PI
  if (dh < -PI) dh += 2 * PI
  const [L, C, h] = [lerp(p[0], q[0], t), lerp(c1, c2, t), h1 + dh * t]
  return fromOklab([L, C * cos(h), C * sin(h)])
}

// Gradients

/** The stops in order of value. */
export function sorted(g: Gradient): Stop[] {
  return [...g.stops].sort((a, b) => a[0] - b[0])
}

/** The color at `v`: the first stop's below it, the last's above. Between two stops, it's mixed in the gradient's
 *  space, by how far `v` is between them along the bar (so a scale changes where colors fall, not which values the
 *  stops are at). */
export function colorAt(g: Gradient, v: number, along: Along = {}): string {
  const stops = sorted(g)
  const first = stops[0], last = stops[stops.length - 1]
  if (!first || !last) throw new Error('A gradient needs a stop')
  if (!(v > first[0])) return normalHex(first[1])
  if (v >= last[0]) return normalHex(last[1])
  const i = stops.findIndex(([value]) => value >= v)
  const [[v0, c0], [v1, c1]] = [stops[i - 1]!, stops[i]!]
  const at = positioner(along)
  const [p0, p1] = [at(v0), at(v1)]
  const t = p1 > p0 ? (at(v) - p0) / (p1 - p0) : 1
  return mix(c0, c1, t, g.space)
}

/** `n` colors, evenly spaced along the bar, from end to end (one: the middle's). */
export function sample(g: Gradient, n: number, along: Along = {}): string[] {
  if (n < 1) return []
  if (n === 1) return [colorAt(g, valueAt(0.5, along), along)]
  return Array.from({ length: n }, (_, i) => colorAt(g, valueAt(i / (n - 1), along), along))
}

/** A fast `v → [r, g, b]`, for coloring many things on every frame (a map's parcels). It finds `v`'s two stops as
 *  `colorAt` does, then mixes them: in sRGB exactly as `colorAt` does, and in OKLab or OKLCH between the nearest two of
 *  `n` + 1 colors sampled once per segment. So it matches `colorAt` in sRGB, and comes within 1/255 per channel in the
 *  others, on any scale, however close the stops; about 20 times faster than `colorAt`, which returns hex. Each call
 *  returns a new array. */
export function lookup(g: Gradient, along: Along = {}, n = 256): (v: number) => RGB {
  const stops = sorted(g)
  const last = stops.length - 1
  if (last < 0) throw new Error('A gradient needs a stop')
  const space = g.space ?? 'oklab'
  const at = positioner(along)
  const vs = stops.map(([v]) => v)
  const ps = vs.map(at)
  const cs = stops.map(([, c]) => parseHex(c))
  // Each segment's colors at `n` + 1 evenly spaced points: how far a mix bends doesn't depend on the segment's length.
  // None in sRGB, where it's straight.
  const m = max(1, round(n))
  const tables = space === 'rgb' ? undefined : cs.slice(1).map((c1, k) =>
    Array.from({ length: m + 1 }, (_, j) => mixRGB(cs[k]!, c1, j / m, space)))
  return v => {
    if (!(v > vs[0]!)) return [...cs[0]!]
    if (v >= vs[last]!) return [...cs[last]!]
    let k = 0
    while (vs[k + 1]! < v) k++
    const p0 = ps[k]!, p1 = ps[k + 1]!
    let t = p1 > p0 ? (at(v) - p0) / (p1 - p0) : 1
    let a = cs[k]!, b = cs[k + 1]!
    if (tables) {
      const table = tables[k]!, x = t * m, j = min(floor(x), m - 1)
      a = table[j]!
      b = table[j + 1]!
      t = x - j
    }
    return [round(a[0] + (b[0] - a[0]) * t), round(a[1] + (b[1] - a[1]) * t), round(a[2] + (b[2] - a[2]) * t)]
  }
}

/** Samples between stops in `cssGradient`: enough that a CSS gradient, which mixes in sRGB, matches `colorAt`. */
const CSS_SAMPLES = 32

const pct = (p: number) => `${+(p * 100).toFixed(3)}%`

/** A CSS `linear-gradient(…)` of the gradient along the bar, matching `colorAt`. In sRGB, the stops are enough: CSS mixes
 *  there too, linearly in position, as `colorAt` does. In the other spaces, it samples between them. */
export function cssGradient(g: Gradient, along: Along = {}, direction = 'to right'): string {
  const stops = sorted(g)
  if (!stops.length) throw new Error('A gradient needs a stop')
  const at = stops.map(([v]) => position(v, along))
  const points = g.space === 'rgb'
    ? stops.map(([, c], i) => [at[i]!, normalHex(c)] as const)
    : [...new Set([...at, ...Array.from({ length: CSS_SAMPLES + 1 }, (_, k) => k / CSS_SAMPLES)])]
      .sort((a, b) => a - b)
      .map(p => [p, colorAt(g, valueAt(p, along), along)] as const)
  return `linear-gradient(${direction}, ${points.map(([p, c]) => `${c} ${pct(p)}`).join(', ')})`
}

/** The gradient end to end the other way along the bar, its stops' colors kept. */
export function reversed(g: Gradient, along: Along = {}): Gradient {
  const stops = sorted(g).reverse().map(([v, c]) => [valueAt(1 - position(v, along), along), c] as const)
  return { ...g, stops }
}

/** The part of `g` from `from` to `to` (in its stops' units), stretched over 0 to 1, as a preset's stops are: e.g.
 *  inferno without its darkest third is `crop(PRESETS.inferno, [0.37, 1])`. The ends are stops in the colors `colorAt`
 *  gives there; mixing is linear in each space, so between them it's `g`'s colors, to within a hex digit's rounding. */
export function crop(g: Gradient, [from, to]: Domain): Gradient {
  const span = to - from
  if (!(span > 0)) throw new Error(`Can't crop to [${from}, ${to}]`)
  const inside = sorted(g).filter(([v]) => v > from && v < to)
  const ends = [[from, colorAt(g, from)] as const, ...inside, [to, colorAt(g, to)] as const]
  return { ...g, stops: ends.map(([v, c]) => [(v - from) / span, normalHex(c)] as const) }
}

/** Whether two gradients color every value alike: the same stops, in the same space. */
export function same(a: Gradient, b: Gradient): boolean {
  const [x, y] = [sorted(a), sorted(b)]
  return (a.space ?? 'oklab') === (b.space ?? 'oklab')
    && x.length === y.length
    && x.every(([v, c], i) => v === y[i]![0] && normalHex(c) === normalHex(y[i]![1]))
}

// Themes

/** A value for both themes, or one each. */
export type Themed<T> = T | { dark: T, light: T }

function isThemed<T>(t: Themed<T>): t is { dark: T, light: T } {
  return typeof t === 'object' && t !== null && 'dark' in t && 'light' in t
}

export function forTheme<T>(t: Themed<T>, dark: boolean): T {
  return isThemed(t) ? (dark ? t.dark : t.light) : t
}

// Presets, and ramps that name them

/** Named gradients whose stops are fractions of the bar, 0 to 1, spread along it whatever the domain and scale. */
export type Presets = Readonly<Record<string, Themed<Gradient>>>

/** A gradient, or a preset's name: `'inferno'`, or `'inferno_r'` for it reversed. A name keeps following a themed
 *  preset when the theme changes; stops don't. */
export type Ramp = string | Gradient

const REVERSED = '_r'

/** A preset's name, and whether the ramp reverses it, or `undefined` for a name no preset has. */
export function presetOf(name: string, presets: Presets): { name: string, reversed: boolean } | undefined {
  if (Object.hasOwn(presets, name)) return { name, reversed: false }
  const base = name.slice(0, -REVERSED.length)
  return name.endsWith(REVERSED) && Object.hasOwn(presets, base) ? { name: base, reversed: true } : undefined
}

export interface Resolve extends Along {
  /** Which of a themed preset's gradients: dark's by default */
  dark?: boolean | undefined
}

/** The gradient a ramp stands for: a preset's spread along the bar (and reversed for `_r`), or the ramp itself. */
export function resolve(ramp: Ramp, presets: Presets, { dark = true, ...along }: Resolve = {}): Gradient {
  if (typeof ramp !== 'string') return ramp
  const named = presetOf(ramp, presets)
  if (!named) throw new Error(`No preset named ${ramp}`)
  const g = forTheme(presets[named.name]!, dark)
  const spread = { ...g, stops: g.stops.map(([p, c]) => [valueAt(p, along), c] as const) }
  return named.reversed ? reversed(spread, along) : spread
}

/** Whether two ramps are the same: the same name, or gradients that are `same`. */
export function sameRamp(a: Ramp, b: Ramp): boolean {
  return typeof a === 'string' || typeof b === 'string' ? a === b : same(a, b)
}

// Contrast

/** WCAG's relative luminance. */
export function luminance(hex: string): number {
  const [r, g, b] = parseHex(hex).map(c => toLinear(c / 255)) as RGB
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG's contrast ratio, 1 to 21. */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)]
  return (max(x, y) + 0.05) / (min(x, y) + 0.05)
}

/** The lowest ratio of any of `n` samples along the bar against any of `against`. */
export function minContrast(g: Gradient, against: readonly string[], n: number, along: Along = {}): number {
  return min(...sample(g, n, along).flatMap(c => against.map(a => contrast(c, a))))
}

// URL

/** use-prms' param shape (without depending on it): `undefined` is a param absent from the URL. */
export interface Codec<T> {
  encode: (value: T) => string | undefined
  decode: (encoded: string | undefined) => T
  accepts: (encoded: string) => boolean
  encodeExplicit: (value: T) => string
}

export interface CodecOptions {
  /** The ramp when the URL has none, which then encodes as none */
  init: Ramp
  /** Preset names the URL may carry */
  presets?: Presets | undefined
  /** The space of stops whose value names none: `'oklab'`, or `'rgb'` for links from before spaces (jc-taxes'). */
  space?: Space | undefined
}

/** A number as short as it reads: no float noise, no exponent for everyday values. */
const num = (v: number) => String(+v.toPrecision(8))

/** A ramp in a URL, readable without `%` escapes (spaces are `+`): a preset's name (`inferno`, `inferno_r`), or the
 *  stops as `value hex value hex …`, after the space if it isn't the codec's (`oklch 0 5b63b0 1 8189d6`). It also
 *  reads jc-taxes' older `value:hex value:hex …`. */
export function rampCodec({ init, presets = {}, space: implied = 'oklab' }: CodecOptions): Codec<Ramp> {
  function encodeExplicit(ramp: Ramp): string {
    if (typeof ramp === 'string') return ramp
    const space = ramp.space ?? 'oklab'
    const stops = sorted(ramp).flatMap(([v, c]) => [num(v), normalHex(c).slice(1)])
    return [...space === implied ? [] : [space], ...stops].join(' ')
  }
  function parse(s: string): Ramp | undefined {
    if (presetOf(s, presets)) return s
    let tokens = s.trim().split(/[\s,]+/).filter(Boolean)
    let space = implied
    if (SPACES.includes(tokens[0] as Space)) {
      space = tokens[0] as Space
      tokens = tokens.slice(1)
    }
    const pairs = tokens.some(t => t.includes(':'))
      ? tokens.map(t => t.split(':'))
      : tokens.length % 2 ? [] : tokens.flatMap((t, i) => i % 2 ? [] : [[t, tokens[i + 1]!]])
    const stops = pairs.flatMap(([v, c]) => v && c && Number.isFinite(+v) && isHex(c) ? [[+v, normalHex(c)] as const] : [])
    if (!stops.length || stops.length !== pairs.length) return undefined
    return space === 'oklab' ? { stops } : { stops, space }
  }
  return {
    encode: ramp => sameRamp(ramp, init) ? undefined : encodeExplicit(ramp),
    decode: s => s === undefined ? init : parse(s) ?? init,
    accepts: s => parse(s) !== undefined,
    encodeExplicit,
  }
}
