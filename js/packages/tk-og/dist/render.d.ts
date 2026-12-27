/** Starts resvg once per isolate; callers share the start. A Worker can't compile wasm from bytes at runtime, so it
 *  imports `@resvg/resvg-wasm/index_bg.wasm` as a module and passes that; Node (tests) passes the bytes. */
export declare function ensureWasm(source: WebAssembly.Module | BufferSource): Promise<unknown>;
/** Where a site serves the fonts (Inter 400 and 600, as TTF: resvg doesn't read WOFF2), by convention. */
export declare const FONT_FILES: readonly ["/_fonts/Inter-400.ttf", "/_fonts/Inter-600.ttf"];
/** `svg` as a PNG, at its own size times `zoom`, with only `fonts` (no system fonts at the edge). Call after
 *  `ensureWasm` resolves. */
export declare function svgToPng(svg: string, fonts: Uint8Array[], zoom?: number): Uint8Array;
//# sourceMappingURL=render.d.ts.map