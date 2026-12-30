// Values that move between keyframes: eases, interpolation, and editing a track. No DOM or React, so a Worker can
// import it (as gify's encoder does).

const { abs, floor } = Math

/** A named ease: how a value moves through a segment, from one keyframe to the next. */
export type EaseName = 'linear' | 'smooth' | 'in' | 'out' | 'hold'
export const EASES: readonly EaseName[] = ['linear', 'smooth', 'in', 'out', 'hold']

/** A cubic Bézier, as CSS's `cubic-bezier(x1, y1, x2, y2)`: `x`s in [0, 1], `y`s may overshoot. */
export interface Bezier {
  bezier: readonly [number, number, number, number]
}

/** How a value moves through a segment. Plain data, never a function: keyframes go to Workers, storage and URLs. */
export type Ease = EaseName | Bezier

export const DEFAULT_EASE: EaseName = 'smooth'

const NAMED: Record<EaseName, (u: number) => number> = {
  linear: u => u,
  // An S-curve (cubic in-out): leaves one keyframe and arrives at the next at rest
  smooth: u => u < 0.5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2,
  in: u => u ** 3,
  out: u => 1 - (1 - u) ** 3,
  // Stays, then cuts to the next keyframe's value
  hold: u => u < 1 ? 0 : 1,
}

/** The curve's `x` or `y` at parameter `s`, for control points `p1` and `p2` (the ends are 0 and 1). */
const cubic = (p1: number, p2: number, s: number) => ((1 + 3 * p1 - 3 * p2) * s + 3 * p2 - 6 * p1) * s * s + 3 * p1 * s
const slope = (p1: number, p2: number, s: number) => (3 * (1 + 3 * p1 - 3 * p2) * s + 2 * (3 * p2 - 6 * p1)) * s + 3 * p1

/** A Bézier ease at `u`: the curve's `y` where its `x` is `u`. Newton's method, falling back to bisection. */
function bezierAt([x1, y1, x2, y2]: Bezier['bezier'], u: number): number {
  let s = u
  for (let k = 0; k < 8; k++) {
    const dx = cubic(x1, x2, s) - u
    if (abs(dx) < 1e-9) return cubic(y1, y2, s)
    const d = slope(x1, x2, s)
    if (abs(d) < 1e-9) break
    s -= dx / d
  }
  let [lo, hi] = [0, 1]
  s = u
  while (hi - lo > 1e-9) {
    const x = cubic(x1, x2, s)
    if (abs(x - u) < 1e-9) break
    if (x < u) lo = s
    else hi = s
    s = (lo + hi) / 2
  }
  return cubic(y1, y2, s)
}

/** Progress through a segment (0 to 1) → how far the value has moved (0 to 1, or past it for an overshooting
 *  Bézier). Exactly 0 at the segment's start and 1 at its end, for every ease; `u` outside [0, 1] is clamped. */
export function easeAt(ease: Ease, u: number): number {
  if (!(u > 0)) return 0
  if (u >= 1) return 1
  return typeof ease === 'string' ? NAMED[ease](u) : bezierAt(ease.bezier, u)
}

/** A value at a moment, and the ease of the segment leaving it (unused on the last keyframe). A track is a `Key[]` in
 *  time order. */
export interface Key<V> {
  t: number
  value: V
  ease: Ease
}

/** Mixes two values by eased progress `e` (0 at `a`, 1 at `b`; past them for an overshooting ease). */
export type Interp<V> = (a: V, b: V, e: number) => V

export const lerp: Interp<number> = (a, b, e) => a + (b - a) * e

/** A track's value at `t`: before the first keyframe, the first's; at or after the last, the last's; between two,
 *  mixed by the earlier one's ease. `keys` must be non-empty and in time order. */
export function valueAt<V>(keys: readonly Key<V>[], t: number, interp: Interp<V>): V {
  const j = keys.findIndex(k => k.t > t)
  if (j === 0) return keys[0]!.value
  if (j < 0) return keys[keys.length - 1]!.value
  const a = keys[j - 1]!
  const b = keys[j]!
  const e = easeAt(a.ease, (t - a.t) / (b.t - a.t))
  return e === 0 ? a.value : e === 1 ? b.value : interp(a.value, b.value, e)
}

/** Keyframes closer than this (seconds) to a time are "at" it: under half a frame at 30 fps. */
export const KEY_EPS = 0.015

/** The index of the keyframe at `t`, or -1. */
export const keyAt = <V>(keys: readonly Key<V>[], t: number): number => keys.findIndex(k => abs(k.t - t) < KEY_EPS)

/** `keys` with a keyframe at `t`, in time order. One already there (within `KEY_EPS`) takes the value, keeping its time
 *  and ease. A new one moves on as the segment it lands in did: splitting a segment, both halves keep its ease; before
 *  the first keyframe or after the last, it takes the nearest segment's (not the last keyframe's own, which no segment
 *  uses). */
export function setKey<V>(keys: readonly Key<V>[], t: number, value: V): Key<V>[] {
  const i = keyAt(keys, t)
  if (i >= 0) return keys.map((k, j) => j === i ? { ...k, value } : k)
  const j = keys.findIndex(k => k.t > t)
  const n = j < 0 ? keys.length : j
  const ease = keys[j < 0 ? n - 2 : n - 1]?.ease ?? keys[0]?.ease ?? DEFAULT_EASE
  return [...keys.slice(0, n), { t, value, ease }, ...keys.slice(n)]
}

/** The index `i` of the segment (keyframe `i` to `i + 1`) that `t` is in: at a keyframe, the one leaving it; before the
 *  first keyframe, 0; at or after the last, the last segment. -1 with fewer than two keyframes. */
export function segmentAt(times: readonly number[], t: number): number {
  if (times.length < 2) return -1
  let i = 0
  while (i < times.length - 2 && times[i + 1]! <= t + KEY_EPS) i++
  return i
}

/** `keys` with segment `i` (keyframe `i` to `i + 1`) moving by `ease`. */
export const setEase = <V>(keys: readonly Key<V>[], i: number, ease: Ease): Key<V>[] =>
  keys.map((k, j) => j === i ? { ...k, ease } : k)

/** `keys` without keyframe `i`. The segment the two around it now make keeps the earlier one's ease. */
export const removeKey = <V>(keys: readonly Key<V>[], i: number): Key<V>[] => keys.filter((_, j) => j !== i)

/** A time as `m:ss.cc`, e.g. `0:04.27`. */
export function formatTime(t: number): string {
  const cs = floor(t * 100 + 0.5)
  const m = floor(cs / 6000)
  const s = (cs % 6000) / 100
  return `${m}:${s.toFixed(2).padStart(5, '0')}`
}

export { rect, reshape, widest, type Rect } from './rect.js'
