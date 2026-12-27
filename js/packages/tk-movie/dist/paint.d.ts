import type { MovieContext } from './page.js';
/**
 * Paints an element, and what's in it, onto a 2D context where the browser laid it out: backgrounds (with their corner
 * radius), canvases, and text. Enough for a movie frame (`MoviePage.draw`): the map's and deck's canvases, a clock, a key,
 * the credits. Not borders, shadows, images, transforms or z-index: it paints in document order. From njt.
 *
 * `scale` is canvas pixels per CSS pixel: by default, the context's width over `root`'s. `root`'s top left goes at the
 * context's. Draw after a seek: deck's canvas is 300×150 until deck's first draw.
 */
export declare function paintDom(ctx: MovieContext, root: Element, scale?: number): void;
/** Draws each canvas over the whole frame, scaled to fit it exactly: e.g. a map's, then deck's over it */
export declare function drawCanvases(ctx: MovieContext, canvases: readonly (HTMLCanvasElement | null | undefined)[]): void;
//# sourceMappingURL=paint.d.ts.map