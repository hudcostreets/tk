import { esc, r1, type Weight } from './text.js'

export interface TextOpts {
  /** Default: none, so the text takes the fill of the element it's in (set one on the card's `<svg>`). */
  fill?: string
  weight?: Weight
  anchor?: 'start' | 'middle' | 'end'
  /** An outline in this color under the glyphs, so text stays legible over bars or lines. */
  halo?: string
  /** Degrees about `(x, y)`; negative turns counterclockwise (slanted tick labels). */
  rotate?: number
  /** Default `'Inter'`, the face tk-og's widths are for. */
  family?: string
}

/** `s` at `(x, y)`, its baseline's start (or middle, or end, by `anchor`), escaped. */
export function text(x: number, y: number, s: string, size: number, o: TextOpts = {}): string {
  const { fill, weight = 400, anchor = 'start', halo, rotate, family = 'Inter' } = o
  return `<text x="${r1(x)}" y="${r1(y)}" font-family="${esc(family)}" font-size="${size}" font-weight="${weight}"`
    + (fill ? ` fill="${fill}"` : '')
    + (anchor !== 'start' ? ` text-anchor="${anchor}"` : '')
    + (halo ? ` stroke="${halo}" stroke-width="4" stroke-linejoin="round" paint-order="stroke"` : '')
    + (rotate ? ` transform="rotate(${rotate} ${r1(x)} ${r1(y)})"` : '')
    + `>${esc(s)}</text>`
}

export function rect(x: number, y: number, w: number, h: number, fill: string): string {
  return `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" fill="${fill}"/>`
}

export function line(x1: number, y1: number, x2: number, y2: number, stroke: string, width = 1): string {
  return `<line x1="${r1(x1)}" y1="${r1(y1)}" x2="${r1(x2)}" y2="${r1(y2)}" stroke="${stroke}" stroke-width="${width}"/>`
}

/** A line through `points`, with round joins and ends. */
export function polyline(points: readonly (readonly [number, number])[], stroke: string, width: number): string {
  const pts = points.map(([x, y]) => `${r1(x)},${r1(y)}`).join(' ')
  return `<polyline points="${pts}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/>`
}

/** A dot, with a 1px outline in `stroke` if given. */
export function circle(cx: number, cy: number, r: number, fill: string, stroke?: string): string {
  return `<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r)}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="1"` : ''}/>`
}
