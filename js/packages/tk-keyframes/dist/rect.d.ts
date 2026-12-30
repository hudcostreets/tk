import type { Interp, Key } from './core.js';
/** A rectangle in a frame, in 0–1 units of its width and height. */
export interface Rect {
    x: number;
    y: number;
    w: number;
    h: number;
}
/** Between two rects, the center moves in a straight line and the size scales geometrically (`a^(1−e) · b^e`), so a
 *  zoom looks steady, rather than slowing as it closes in. Kept inside the frame. */
export declare const rect: Interp<Rect>;
/** The widest rect of a track's keyframes, else `fallback`. */
export declare const widest: (keys: readonly Key<Rect>[], fallback: Rect) => Rect;
/** `r` at aspect ratio `ratio` (`w / h`, in frame units): the same center and area, shrunk to fit the frame if need be,
 *  and moved back inside it. */
export declare function reshape(r: Rect, ratio: number): Rect;
//# sourceMappingURL=rect.d.ts.map