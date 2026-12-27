import { ensureWasm, FONT_FILES, svgToPng } from './render.js';
const DAY = 86400;
/** A failure's redirect is cached briefly, so a broken card isn't redrawn for every unfurl, nor kept long. */
const FAILED_MAX_AGE = 300;
/** A card request: the colo's copy for this version if there is one, else the card drawn, rasterized and cached. No
 *  card, or any failure, redirects to `fallback`. */
export async function serveCard(request, ctx, o) {
    const { version, draw, fonts, wasm, maxAge = DAY, zoom = 1, onError = (e, u) => console.error(`og card ${u.pathname}${u.search}:`, e) } = o;
    const cache = o.cache ?? globalThis.caches.default;
    const url = new URL(request.url);
    const key = new URL(url);
    key.searchParams.set('_v', version);
    const hit = await cache.match(key.toString());
    if (hit)
        return hit;
    const fallback = new URL(o.fallback, url.origin).toString();
    try {
        const [svg, fontBufs] = await Promise.all([draw(url), fonts(), ensureWasm(wasm)]);
        if (svg === null)
            return new Response(null, { status: 302, headers: { location: fallback } });
        // resvg's PNG is always over a plain `ArrayBuffer`
        const res = new Response(svgToPng(svg, fontBufs, zoom), {
            headers: { 'content-type': 'image/png', 'cache-control': `public, max-age=${maxAge}` },
        });
        ctx.waitUntil(cache.put(key.toString(), res.clone()));
        return res;
    }
    catch (e) {
        onError(e, url);
        return new Response(null, { status: 302, headers: { location: fallback, 'cache-control': `public, max-age=${FAILED_MAX_AGE}` } });
    }
}
const loaded = new Map();
/** The font files' bytes, fetched from the site's own assets once per isolate (again after a failure). A missing file
 *  that comes back as the SPA's `index.html` (a 200 `text/html`) counts as missing. */
export function assetFonts(fetchAsset, files = FONT_FILES) {
    const id = files.join('\n');
    let p = loaded.get(id);
    if (!p) {
        p = Promise.all(files.map(async (f) => {
            const res = await fetchAsset(f);
            const type = res.headers.get('content-type') ?? '';
            if (!res.ok || type.startsWith('text/html'))
                throw new Error(`${f}: HTTP ${res.status} ${type}`);
            return new Uint8Array(await res.arrayBuffer());
        }));
        p.catch(() => loaded.delete(id));
        loaded.set(id, p);
    }
    return p;
}
//# sourceMappingURL=serve.js.map