// Rectangles in a frame, in 0–1 units: a crop, a zoom on a video.

import type { Interp, Key } from './core.js'

const { max, min, sqrt } = Math

/** A rectangle in a frame, in 0–1 units of its width and height. */
export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

const clamp = (v: number, lo: number, hi: number) => max(lo, min(hi, v))

/** Between two rects, the center moves in a straight line and the size scales geometrically (`a^(1−e) · b^e`), so a
 *  zoom looks steady, rather than slowing as it closes in. Kept inside the frame. */
export const rect: Interp<Rect> = (a, b, e) => {
  const geo = (p: number, q: number) => p ** (1 - e) * q ** e
  const lerp = (p: number, q: number) => p + (q - p) * e
  const w = geo(a.w, b.w)
  const h = geo(a.h, b.h)
  // Both ends lie inside the frame, so the straight path does too, and the geometric size is never larger: for a linear
  // ease, clamping only absorbs rounding (an overshooting one can go past)
  const cx = lerp(a.x + a.w / 2, b.x + b.w / 2)
  const cy = lerp(a.y + a.h / 2, b.y + b.h / 2)
  return { x: clamp(cx - w / 2, 0, 1 - w), y: clamp(cy - h / 2, 0, 1 - h), w, h }
}

/** The widest rect of a track's keyframes, else `fallback`. */
export const widest = (keys: readonly Key<Rect>[], fallback: Rect): Rect =>
  keys.reduce((a, k) => k.value.w > a.w ? k.value : a, keys[0]?.value ?? fallback)

/** `r` at aspect ratio `ratio` (`w / h`, in frame units): the same center and area, shrunk to fit the frame if need be,
 *  and moved back inside it. */
export function reshape(r: Rect, ratio: number): Rect {
  const area = r.w * r.h
  let w = sqrt(area * ratio)
  let h = sqrt(area / ratio)
  const over = max(w, h, 1)
  w /= over
  h /= over
  const cx = r.x + r.w / 2
  const cy = r.y + r.h / 2
  return { x: clamp(cx - w / 2, 0, 1 - w), y: clamp(cy - h / 2, 0, 1 - h), w, h }
}
