import { initWasm, Resvg } from '@resvg/resvg-wasm';
let wasmReady = null;
/** Starts resvg once per isolate; callers share the start. A Worker can't compile wasm from bytes at runtime, so it
 *  imports `@resvg/resvg-wasm/index_bg.wasm` as a module and passes that; Node (tests) passes the bytes. */
export function ensureWasm(source) {
    wasmReady ??= initWasm(source).catch(e => {
        wasmReady = null;
        throw e;
    });
    return wasmReady;
}
/** Where a site serves the fonts (Inter 400 and 600, as TTF: resvg doesn't read WOFF2), by convention. */
export const FONT_FILES = ['/_fonts/Inter-400.ttf', '/_fonts/Inter-600.ttf'];
/** `svg` as a PNG, at its own size times `zoom`, with only `fonts` (no system fonts at the edge). Call after
 *  `ensureWasm` resolves. */
export function svgToPng(svg, fonts, zoom = 1) {
    const resvg = new Resvg(svg, {
        ...(zoom !== 1 ? { fitTo: { mode: 'zoom', value: zoom } } : {}),
        font: { fontBuffers: fonts, defaultFontFamily: 'Inter', sansSerifFamily: 'Inter', loadSystemFonts: false },
    });
    try {
        return resvg.render().asPng();
    }
    finally {
        resvg.free();
    }
}
//# sourceMappingURL=render.js.map