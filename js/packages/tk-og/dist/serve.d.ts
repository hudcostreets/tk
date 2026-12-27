/** The parts of a Worker's `ExecutionContext` this uses. */
export interface WaitUntil {
    waitUntil(promise: Promise<unknown>): void;
}
/** The parts of a `Cache` this uses. */
export interface CardCache {
    match(key: string): Promise<Response | undefined>;
    put(key: string, response: Response): Promise<void>;
}
export interface ServeCardOptions {
    /** In the cache key, so a card is redrawn when this changes and never outlives its data: the data's own version
     *  where there is one (a snapshot's timestamp), else the deploy's, `env.CF_VERSION_METADATA.id`. */
    version: string;
    /** The card's SVG for a URL, or `null` if the URL names no card. */
    draw: (url: URL) => Promise<string | null>;
    /** The fonts' bytes: e.g. `() => assetFonts(path => env.ASSETS.fetch(new URL(path, url.origin)))`. */
    fonts: () => Promise<Uint8Array[]>;
    /** resvg's wasm: `import RESVG from '@resvg/resvg-wasm/index_bg.wasm'`. */
    wasm: WebAssembly.Module | BufferSource;
    /** The site's static card, relative to the request or absolute. An unfurl goes there when the URL names no card or
     *  drawing fails, so it never shows a broken image. */
    fallback: string;
    /** Seconds a card is kept, at the colo and by whoever fetched it (default a day; a deploy replaces it sooner). */
    maxAge?: number;
    /** Raster scale (default 1: the SVG's own size). */
    zoom?: number;
    /** Default: the colo's cache, `caches.default`. */
    cache?: CardCache;
    /** Default: `console.error`. */
    onError?: (error: unknown, url: URL) => void;
}
/** A card request: the colo's copy for this version if there is one, else the card drawn, rasterized and cached. No
 *  card, or any failure, redirects to `fallback`. */
export declare function serveCard(request: Request, ctx: WaitUntil, o: ServeCardOptions): Promise<Response>;
/** The font files' bytes, fetched from the site's own assets once per isolate (again after a failure). A missing file
 *  that comes back as the SPA's `index.html` (a 200 `text/html`) counts as missing. */
export declare function assetFonts(fetchAsset: (path: string) => Promise<Response>, files?: readonly string[]): Promise<Uint8Array[]>;
//# sourceMappingURL=serve.d.ts.map