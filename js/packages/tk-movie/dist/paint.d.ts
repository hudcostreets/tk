import type { MovieContext } from './page.js';
type Box = {
    left: number;
    top: number;
    width: number;
    height: number;
};
/** Splits on commas outside parentheses: `rgb(1, 2, 3) 0%, red` → `['rgb(1, 2, 3) 0%', 'red']` */
export declare function splitTop(css: string): string[];
export interface GradientLine {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    stops: [number, string][];
}
/**
 * A CSS `linear-gradient(…)` over `box`, as a canvas gradient's line and stops: a side (`to right`) or an angle, and color
 * stops with optional `%` or `px` positions. Null for anything else: a corner, a repeating or radial gradient.
 */
export declare function linearGradient(css: string, box: Box): GradientLine | null;
/**
 * Paints an element, and what's in it, onto a 2D context where the browser laid it out, for a movie frame
 * (`MoviePage.draw`): canvases (a map's, deck's), backgrounds with their corner radius, linear-gradient backgrounds (a
 * color key), text word by word, and inline SVG (a sparkline, a clock face): shapes with their fill and stroke, and
 * `<text>` at its `x` and `y` with its anchor and baseline. Opacity multiplies down the tree.
 *
 * Not borders, shadows, images, filters, transforms on HTML, z-index (it paints in document order), radial gradients, or
 * SVG's `<use>`, `<image>`, gradients, patterns, clip paths and `<tspan>` positions. A `backdrop-filter` can't be painted:
 * turn it off in movie mode, so that `draw` and a screenshot agree. From njt, with ctbk's SVG, gradients and opacity.
 *
 * `scale` is canvas pixels per CSS pixel: by default, the context's width over `root`'s. `root`'s top left goes at the
 * context's. Draw after a seek: deck's canvas is 300×150 until deck's first draw.
 */
export declare function paintDom(ctx: MovieContext, root: Element, scale?: number): void;
/** Draws each canvas over the whole frame, scaled to fit it exactly: e.g. a map's, then deck's over it */
export declare function drawCanvases(ctx: MovieContext, canvases: readonly (HTMLCanvasElement | null | undefined)[]): void;
export {};
//# sourceMappingURL=paint.d.ts.map