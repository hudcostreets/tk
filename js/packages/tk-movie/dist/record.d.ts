/**
 * Recording a video in the browser: each frame is sought, drawn onto a canvas of the video's size, and encoded with
 * WebCodecs into an MP4 (or WebM, where the browser can't encode H.264). No server.
 *
 * A separate entry point (`tk-movie/record`), so that pages which don't record don't load mediabunny.
 */
import { type VideoCodec } from 'mediabunny';
import type { MoviePage } from './page.js';
export interface RecordOptions {
    /** What to seek to, one per frame, in order: moments (`movieTimes`), or a `MoviePage`'s frame indices */
    times: readonly number[];
    /** Shows a moment, resolving once it's drawn: tk-replay's `useMovieSeek`'s, or a `MoviePage`'s (in an iframe, say) */
    seek: (t: number) => Promise<void>;
    /**
     * Draws the frame for `t` onto `ctx`, which is `width` by `height` and starts each frame cleared: a background, the map
     * and deck canvases (`drawCanvases`), then what the page shows as HTML (a clock, a key, the map's attribution), or all
     * of it at once with `paintDom`. A WebGL
     * canvas keeps its pixels for this only with `preserveDrawingBuffer`: deck's does by default (luma.gl's), MapLibre's
     * needs `canvasContextAttributes: { preserveDrawingBuffer: true }`, in movie mode at least.
     */
    draw: (ctx: OffscreenCanvasRenderingContext2D, t: number, frame: number) => void;
    /** Video pixels; rounded down to even numbers, as H.264 needs */
    width: number;
    height: number;
    fps: number;
    /** Default `'high'` */
    quality?: 'very-low' | 'low' | 'medium' | 'high' | 'very-high' | undefined;
    /** Called after each frame */
    onProgress?: ((done: number, total: number) => void) | undefined;
    signal?: AbortSignal | undefined;
}
export interface Movie {
    blob: Blob;
    /** `'.mp4'` or `'.webm'` */
    extension: string;
    codec: VideoCodec;
    width: number;
    height: number;
    frames: number;
}
/** WebCodecs is there, and can encode some codec this records in at this size */
export declare function canRecord(width: number, height: number): Promise<boolean>;
/** Records `times`, one frame each, into a video. Rejects if `signal` aborts, or a seek or the encoder fails */
export declare function recordMovie({ times, seek, draw, width: w, height: h, fps, quality, onProgress, signal }: RecordOptions): Promise<Movie>;
export type RecordPageOptions = Omit<RecordOptions, 'times' | 'seek' | 'draw' | 'fps'>;
/**
 * Records a page in movie mode, frame by frame, through its `draw`: e.g. `iframe.contentWindow.__movie`, for a page
 * loaded at the video's size (over `px`, its canvases' pixel ratio) and shown scaled down. Keep the iframe visible: a
 * hidden one's animation frames may be throttled, and every seek stall.
 */
export declare function recordPage(page: MoviePage, options: RecordPageOptions): Promise<Movie>;
/** Offers a recorded movie as a download, named `name` plus its extension */
export declare function saveMovie({ blob, extension }: Movie, name: string): void;
//# sourceMappingURL=record.d.ts.map