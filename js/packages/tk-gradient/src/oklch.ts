/**
 * OKLCH, and sRGB's gamut in it: what the color picker needs and the editor doesn't, in a module of its own so a
 * bundler puts it in the picker's chunk. `core` re-exports it.
 */

import { fromOklab, GRAY, linearFromOklab, oklab, parseHex, toHex, type RGB } from './color.js'

const { atan2, cos, hypot, max, min, PI, sin } = Math

/** OKLCH: lightness 0–1, chroma (0 for a gray, about 0.32 at most in sRGB), and hue in degrees, [0, 360). */
export type LCH = [number, number, number]

const DEG = 180 / PI

/** `hex` in OKLCH. A gray (chroma under 1e-4) has chroma 0 and hue 0. */
export function oklch(hex: string): LCH {
  const [L, a, b] = oklab(parseHex(hex))
  const C = hypot(a, b)
  if (C < GRAY) return [L, 0, 0]
  const H = atan2(b, a) * DEG
  return [L, C, H < 0 ? H + 360 : H]
}

const labOf = (L: number, C: number, H: number): RGB => [L, C * cos(H / DEG), C * sin(H / DEG)]
/** Linear channels this far past 0 or 1 are float error, not out of gamut: what OKLab's matrices lose on a round trip */
const GAMUT_SLACK = 1e-6
const inGamut = (lab: RGB) => linearFromOklab(lab).every(c => c >= -GAMUT_SLACK && c <= 1 + GAMUT_SLACK)

/** The most chroma sRGB has at lightness `L` and hue `H` (degrees): the edge of its gamut, to within 1e-5. 0 for
 *  black and white. */
export function maxChroma(L: number, H: number): number {
  if (L <= 0 || L >= 1) return 0
  // Past sRGB's most chromatic color (magenta, about 0.32)
  let [lo, hi] = [0, 0.4]
  while (hi - lo > 1e-5) {
    const c = (lo + hi) / 2
    if (inGamut(labOf(L, c, H))) lo = c
    else hi = c
  }
  return lo
}

/**
 * An OKLCH color as hex. One outside sRGB's gamut comes in by reducing its chroma, at the same lightness and hue, so a
 * picker's hue holds (`mix` clips each channel instead, which shifts the hue).
 */
export function fromOklch([L, C, H]: readonly [number, number, number]): string {
  const l = min(max(L, 0), 1)
  const c = max(C, 0)
  const lab = labOf(l, c, H)
  return toHex(fromOklab(inGamut(lab) ? lab : labOf(l, min(c, maxChroma(l, H)), H)))
}
