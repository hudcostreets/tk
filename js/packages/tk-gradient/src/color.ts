/**
 * Hex colors and OKLab: the conversions `tk-gradient`'s core and its color picker share. `core` re-exports the public
 * ones.
 */

const { cbrt, max, min, round } = Math

export type RGB = [number, number, number]

/** `#rgb` or `#rrggbb` (the `#` optional, any case) as 0–255 channels. */
export function parseHex(hex: string): RGB {
  const h = hex.startsWith('#') ? hex.slice(1) : hex
  const full = h.length === 3 ? [...h].map(c => c + c).join('') : h
  if (!/^[0-9a-f]{6}$/i.test(full)) throw new Error(`Not a hex color: ${hex}`)
  return [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16)) as RGB
}

/** Whether `s` is `#rgb` or `#rrggbb` (the `#` optional, any case), as `parseHex` takes. */
export const isHex = (s: string): boolean => /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s)

/** 0–255 channels as `#rrggbb`, rounded and clipped. */
export function toHex([r, g, b]: readonly number[]): string {
  return `#${[r, g, b].map(c => min(max(round(c ?? 0), 0), 255).toString(16).padStart(2, '0')).join('')}`
}

/** `hex` as `#rrggbb`, lowercase. */
export const normalHex = (hex: string): string => toHex(parseHex(hex))

export const toLinear = (c: number) => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
const toGamma = (c: number) => c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055

/** sRGB (0–255) to OKLab, by Björn Ottosson's matrices. */
export function oklab(rgb: RGB): RGB {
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

/** OKLab to linear sRGB (0–1), unclipped: a channel outside 0–1 is outside sRGB's gamut. */
export function linearFromOklab([L, a, b]: RGB): RGB {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
  ]
}

/** OKLab to sRGB (0–255), each channel clipped to its gamut. */
export function fromOklab(lab: RGB): RGB {
  return linearFromOklab(lab).map(c => toGamma(min(max(c, 0), 1)) * 255) as RGB
}

/** Below this chroma a color has no hue to speak of (a gray), and takes the other end's, as CSS does. */
export const GRAY = 1e-4
