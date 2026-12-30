/** A named ease: how a value moves through a segment, from one keyframe to the next. */
export type EaseName = 'linear' | 'smooth' | 'in' | 'out' | 'hold';
export declare const EASES: readonly EaseName[];
/** A cubic Bézier, as CSS's `cubic-bezier(x1, y1, x2, y2)`: `x`s in [0, 1], `y`s may overshoot. */
export interface Bezier {
    bezier: readonly [number, number, number, number];
}
/** How a value moves through a segment. Plain data, never a function: keyframes go to Workers, storage and URLs. */
export type Ease = EaseName | Bezier;
export declare const DEFAULT_EASE: EaseName;
/** Progress through a segment (0 to 1) → how far the value has moved (0 to 1, or past it for an overshooting
 *  Bézier). Exactly 0 at the segment's start and 1 at its end, for every ease; `u` outside [0, 1] is clamped. */
export declare function easeAt(ease: Ease, u: number): number;
/** A value at a moment, and the ease of the segment leaving it (unused on the last keyframe). A track is a `Key[]` in
 *  time order. */
export interface Key<V> {
    t: number;
    value: V;
    ease: Ease;
}
/** Mixes two values by eased progress `e` (0 at `a`, 1 at `b`; past them for an overshooting ease). */
export type Interp<V> = (a: V, b: V, e: number) => V;
export declare const lerp: Interp<number>;
/** A track's value at `t`: before the first keyframe, the first's; at or after the last, the last's; between two,
 *  mixed by the earlier one's ease. `keys` must be non-empty and in time order. */
export declare function valueAt<V>(keys: readonly Key<V>[], t: number, interp: Interp<V>): V;
/** Keyframes closer than this (seconds) to a time are "at" it: under half a frame at 30 fps. */
export declare const KEY_EPS = 0.015;
/** The index of the keyframe at `t`, or -1. */
export declare const keyAt: <V>(keys: readonly Key<V>[], t: number) => number;
/** `keys` with a keyframe at `t`, in time order. One already there (within `KEY_EPS`) takes the value, keeping its time
 *  and ease. A new one moves on as the segment it lands in did: splitting a segment, both halves keep its ease; before
 *  the first keyframe or after the last, it takes the nearest segment's (not the last keyframe's own, which no segment
 *  uses). */
export declare function setKey<V>(keys: readonly Key<V>[], t: number, value: V): Key<V>[];
/** The index `i` of the segment (keyframe `i` to `i + 1`) that `t` is in: at a keyframe, the one leaving it; before the
 *  first keyframe, 0; at or after the last, the last segment. -1 with fewer than two keyframes. */
export declare function segmentAt(times: readonly number[], t: number): number;
/** `keys` with segment `i` (keyframe `i` to `i + 1`) moving by `ease`. */
export declare const setEase: <V>(keys: readonly Key<V>[], i: number, ease: Ease) => Key<V>[];
/** `keys` without keyframe `i`. The segment the two around it now make keeps the earlier one's ease. */
export declare const removeKey: <V>(keys: readonly Key<V>[], i: number) => Key<V>[];
/** A time as `m:ss.cc`, e.g. `0:04.27`. */
export declare function formatTime(t: number): string;
export { rect, reshape, widest, type Rect } from './rect.js';
//# sourceMappingURL=core.d.ts.map