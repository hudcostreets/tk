/** What movie mode needs of a MapLibre or Mapbox map */
export interface MovieMap {
    loaded(): boolean;
    areTilesLoaded(): boolean;
    on(type: 'idle', listener: () => void): unknown;
    off(type: 'idle', listener: () => void): unknown;
}
/**
 * `run`, bounded: rejects after `timeoutMs` with `label` and `diagnostic()`'s state, and aborts `run`'s signal. For a
 * recorder's step that may hang, so the error says which one did and why.
 */
export declare function stage<T>(label: string, run: (signal: AbortSignal) => Promise<T>, diagnostic: () => unknown, timeoutMs?: number): Promise<T>;
export interface MovieSeekOptions {
    /** Movie mode is on: `seek` works only then */
    on: boolean;
    /** Shows a moment: the clock's setter */
    setT: (t: number) => void;
    /** The data for `t` is loaded. Checked at each render of the hook's component and at each frame */
    ready: (t: number) => boolean;
    /** The map, once it's made. Leave it out for deck without a map: the seek then waits for nothing else after deck */
    map?: (() => MovieMap | null) | undefined;
    /** For each stage. Default 2 minutes */
    timeoutMs?: number | undefined;
}
export interface MovieSeek {
    /**
     * Shows `t`, resolving once it's on screen: its data loaded (`ready`), a frame of it drawn (`onFrame`), and the map's
     * tiles loaded and drawn (its `idle`). Each stage that hangs rejects, naming itself. Seeks run one at a time, in order.
     */
    seek: (t: number) => Promise<void>;
    /**
     * Call from deck's `onAfterRender`, with the moment the layers it drew show, or null for a frame without data (while
     * it loads, say). Keep that moment beside the layers you give the overlay, set when you set them.
     *
     * Report `t` only for the layers `t` ends with, once `ready(t)`. If it turns ready without new layers (they didn't
     * depend on what was loading), deck has nothing new to draw, so `onAfterRender` doesn't come again: call
     * `onFrame(t)` then yourself, from a layout effect, since what's on screen is already final.
     */
    onFrame: (t: number | null) => void;
}
/**
 * Movie mode, for a recorder that steps through moments and screenshots each: put `seek` on `window` for it (e.g.
 * `window.__replay = { start, seek }`), and call `onFrame` after each draw.
 */
export declare function useMovieSeek({ on, setT, ready, map, timeoutMs }: MovieSeekOptions): MovieSeek;
//# sourceMappingURL=movie.d.ts.map