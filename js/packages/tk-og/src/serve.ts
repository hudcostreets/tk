import { ensureWasm, FONT_FILES, svgToPng } from './render.js'

/** The parts of a Worker's `ExecutionContext` this uses. */
export interface WaitUntil {
  waitUntil(promise: Promise<unknown>): void
}

/** The parts of a `Cache` this uses. */
export interface CardCache {
  match(key: string): Promise<Response | undefined>
  put(key: string, response: Response): Promise<void>
}

export interface ServeCardOptions {
  /** In the cache key, so a card is redrawn when this changes and never outlives its data: the data's own version
   *  where there is one (a snapshot's timestamp), else the deploy's, `env.CF_VERSION_METADATA.id`. */
  version: string
  /** The card's SVG for a URL, or `null` if the URL names no card. */
  draw: (url: URL) => Promise<string | null>
  /** The fonts' bytes: e.g. `() => assetFonts(path => env.ASSETS.fetch(new URL(path, url.origin)))`. */
  fonts: () => Promise<Uint8Array[]>
  /** resvg's wasm: `import RESVG from '@resvg/resvg-wasm/index_bg.wasm'`. */
  wasm: WebAssembly.Module | BufferSource
  /** The site's static card, relative to the request or absolute. An unfurl goes there when the URL names no card or
   *  drawing fails, so it never shows a broken image. */
  fallback: string
  /** Seconds a card is kept, at the colo and by whoever fetched it (default a day; a deploy replaces it sooner). */
  maxAge?: number
  /** Raster scale (default 1: the SVG's own size). */
  zoom?: number
  /** Default: the colo's cache, `caches.default`. */
  cache?: CardCache
  /** Default: `console.error`. */
  onError?: (error: unknown, url: URL) => void
}

const DAY = 86400
/** A failure's redirect is cached briefly, so a broken card isn't redrawn for every unfurl, nor kept long. */
const FAILED_MAX_AGE = 300

/** A card request: the colo's copy for this version if there is one, else the card drawn, rasterized and cached. No
 *  card, or any failure, redirects to `fallback`. */
export async function serveCard(request: Request, ctx: WaitUntil, o: ServeCardOptions): Promise<Response> {
  const { version, draw, fonts, wasm, maxAge = DAY, zoom = 1, onError = (e, u) => console.error(`og card ${u.pathname}${u.search}:`, e) } = o
  const cache = o.cache ?? (globalThis as unknown as { caches: { default: CardCache } }).caches.default
  const url = new URL(request.url)
  const key = new URL(url)
  key.searchParams.set('_v', version)
  const hit = await cache.match(key.toString())
  if (hit) return hit
  const fallback = new URL(o.fallback, url.origin).toString()
  try {
    const [svg, fontBufs] = await Promise.all([draw(url), fonts(), ensureWasm(wasm)])
    if (svg === null) return new Response(null, { status: 302, headers: { location: fallback } })
    // resvg's PNG is always over a plain `ArrayBuffer`
    const res = new Response(svgToPng(svg, fontBufs, zoom) as Uint8Array<ArrayBuffer>, {
      headers: { 'content-type': 'image/png', 'cache-control': `public, max-age=${maxAge}` },
    })
    ctx.waitUntil(cache.put(key.toString(), res.clone()))
    return res
  } catch (e) {
    onError(e, url)
    return new Response(null, { status: 302, headers: { location: fallback, 'cache-control': `public, max-age=${FAILED_MAX_AGE}` } })
  }
}

const loaded = new Map<string, Promise<Uint8Array[]>>()

/** The font files' bytes, fetched from the site's own assets once per isolate (again after a failure). A missing file
 *  that comes back as the SPA's `index.html` (a 200 `text/html`) counts as missing. */
export function assetFonts(fetchAsset: (path: string) => Promise<Response>, files: readonly string[] = FONT_FILES): Promise<Uint8Array[]> {
  const id = files.join('\n')
  let p = loaded.get(id)
  if (!p) {
    p = Promise.all(files.map(async f => {
      const res = await fetchAsset(f)
      const type = res.headers.get('content-type') ?? ''
      if (!res.ok || type.startsWith('text/html')) throw new Error(`${f}: HTTP ${res.status} ${type}`)
      return new Uint8Array(await res.arrayBuffer())
    }))
    p.catch(() => loaded.delete(id))
    loaded.set(id, p)
  }
  return p
}
