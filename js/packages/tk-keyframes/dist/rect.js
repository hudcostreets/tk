// Rectangles in a frame, in 0–1 units: a crop, a zoom on a video.
const { max, min, sqrt } = Math;
const clamp = (v, lo, hi) => max(lo, min(hi, v));
/** Between two rects, the center moves in a straight line and the size scales geometrically (`a^(1−e) · b^e`), so a
 *  zoom looks steady, rather than slowing as it closes in. Kept inside the frame. */
export const rect = (a, b, e) => {
    const geo = (p, q) => p ** (1 - e) * q ** e;
    const lerp = (p, q) => p + (q - p) * e;
    const w = geo(a.w, b.w);
    const h = geo(a.h, b.h);
    // Both ends lie inside the frame, so the straight path does too, and the geometric size is never larger: for a linear
    // ease, clamping only absorbs rounding (an overshooting one can go past)
    const cx = lerp(a.x + a.w / 2, b.x + b.w / 2);
    const cy = lerp(a.y + a.h / 2, b.y + b.h / 2);
    return { x: clamp(cx - w / 2, 0, 1 - w), y: clamp(cy - h / 2, 0, 1 - h), w, h };
};
/** The widest rect of a track's keyframes, else `fallback`. */
export const widest = (keys, fallback) => keys.reduce((a, k) => k.value.w > a.w ? k.value : a, keys[0]?.value ?? fallback);
/** `r` at aspect ratio `ratio` (`w / h`, in frame units): the same center and area, shrunk to fit the frame if need be,
 *  and moved back inside it. */
export function reshape(r, ratio) {
    const area = r.w * r.h;
    let w = sqrt(area * ratio);
    let h = sqrt(area / ratio);
    const over = max(w, h, 1);
    w /= over;
    h /= over;
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    return { x: clamp(cx - w / 2, 0, 1 - w), y: clamp(cy - h / 2, 0, 1 - h), w, h };
}
//# sourceMappingURL=rect.js.map