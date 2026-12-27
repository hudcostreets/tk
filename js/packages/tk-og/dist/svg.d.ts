import { type Weight } from './text.js';
export interface TextOpts {
    /** Default: none, so the text takes the fill of the element it's in (set one on the card's `<svg>`). */
    fill?: string;
    weight?: Weight;
    anchor?: 'start' | 'middle' | 'end';
    /** An outline in this color under the glyphs, so text stays legible over bars or lines. */
    halo?: string;
    /** Degrees about `(x, y)`; negative turns counterclockwise (slanted tick labels). */
    rotate?: number;
    /** Default `'Inter'`, the face tk-og's widths are for. */
    family?: string;
}
/** `s` at `(x, y)`, its baseline's start (or middle, or end, by `anchor`), escaped. */
export declare function text(x: number, y: number, s: string, size: number, o?: TextOpts): string;
export declare function rect(x: number, y: number, w: number, h: number, fill: string): string;
export declare function line(x1: number, y1: number, x2: number, y2: number, stroke: string, width?: number): string;
/** A line through `points`, with round joins and ends. */
export declare function polyline(points: readonly (readonly [number, number])[], stroke: string, width: number): string;
/** A dot, with a 1px outline in `stroke` if given. */
export declare function circle(cx: number, cy: number, r: number, fill: string, stroke?: string): string;
//# sourceMappingURL=svg.d.ts.map