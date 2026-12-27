import { NOTDEF, RUNS, UPM, W400, W600 } from './widths.js'

/** The weights tk-og has widths for: Inter Regular and SemiBold. */
export type Weight = 400 | 600

let table: Map<number, number> | undefined

/** Code point → index into `W400` / `W600`, built on first use. */
function index(): Map<number, number> {
  if (table) return table
  table = new Map()
  let i = 0
  for (let r = 0; r < RUNS.length; r += 2) {
    for (let c = RUNS[r]!, end = c + RUNS[r + 1]!; c < end; c++) table.set(c, i++)
  }
  return table
}

/** A character's advance width, in em. One Inter lacks takes `.notdef`'s: resvg draws it as a box. */
export function charWidth(ch: string, weight: Weight = 400): number {
  const i = index().get(ch.codePointAt(0)!)
  return (i === undefined ? NOTDEF[weight] : (weight === 600 ? W600 : W400)[i]!) / UPM
}

/** `s`'s width in px at `size` px Inter: the glyphs' advance widths, without kerning, which resvg applies (it usually
 *  narrows a line by a percent or two). */
export function textWidth(s: string, size: number, weight: Weight = 400): number {
  let em = 0
  for (const ch of s) em += charWidth(ch, weight)
  return em * size
}

/** `s`, or as much of it as fits in `px` with an ellipsis after it (trailing spaces dropped before the ellipsis). */
export function clip(s: string, px: number, size: number, weight: Weight = 400): string {
  if (textWidth(s, size, weight) <= px) return s
  const chars = [...s]
  const room = px - textWidth('…', size, weight)
  let n = 0
  for (let w = 0; n < chars.length; n++) {
    w += charWidth(chars[n]!, weight) * size
    if (w > room) break
  }
  return `${chars.slice(0, n).join('').trimEnd()}…`
}

/** For SVG text and attributes: `&`, `<`, `>`, `"` and `'` escaped. */
export function esc(s: string): string {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}

/** A coordinate rounded to a tenth of a pixel, which keeps SVGs short. */
export const r1 = (n: number): number => Math.round(n * 10) / 10
