import { describe, expect, it } from 'vitest'
import { assetFonts, serveCard, type CardCache, type ServeCardOptions } from '../src/index.js'
import { FONTS, pngSize, WASM } from './fixtures.js'

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="63"><rect width="120" height="63" fill="#123"/></svg>'

/** A cache in a `Map`, which keeps the keys it was given. */
function memCache(): CardCache & { keys: string[] } {
  const m = new Map<string, Response>()
  return {
    keys: [],
    async match(key) { return m.get(key)?.clone() },
    async put(key, res) { this.keys.push(key); m.set(key, res) },
  }
}

/** Serves a card request, then waits for what it deferred (the cache write). */
async function serve(url: string, o: Partial<ServeCardOptions> & { cache: CardCache }) {
  const waits: Promise<unknown>[] = []
  const res = await serveCard(new Request(url), { waitUntil: p => { waits.push(p) } }, {
    version: 'v1',
    draw: async () => SVG,
    fonts: async () => FONTS,
    wasm: WASM,
    fallback: '/og.png',
    ...o,
  })
  await Promise.all(waits)
  return res
}

const URL1 = 'https://pa.hccs.dev/og/hourly.png?station=hob'

describe('serveCard', () => {
  it('draws a card once per version: later requests get the cached one', async () => {
    const cache = memCache()
    const drawn: string[] = []
    const draw = async (url: URL) => { drawn.push(url.search); return SVG }
    const first = await serve(URL1, { cache, draw })
    const again = await serve(URL1, { cache, draw })
    await serve(URL1, { cache, draw, version: 'v2' })
    expect([
      first.status, first.headers.get('content-type'), first.headers.get('cache-control'),
      pngSize(new Uint8Array(await first.arrayBuffer())),
      again.status, pngSize(new Uint8Array(await again.arrayBuffer())),
      drawn, cache.keys,
    ]).toEqual([
      200, 'image/png', 'public, max-age=86400',
      [120, 63],
      200, [120, 63],
      ['?station=hob', '?station=hob'],
      [`${URL1}&_v=v1`, `${URL1}&_v=v2`],
    ])
  })

  it('redirects to the static card when the URL names no card, and briefly caches a failure\'s redirect', async () => {
    const cache = memCache()
    const errors: string[] = []
    const none = await serve(URL1, { cache, draw: async () => null })
    const failed = await serve(URL1, {
      cache,
      draw: async () => { throw new Error('no such station') },
      onError: (e, url) => errors.push(`${url.pathname}: ${(e as Error).message}`),
    })
    expect([
      [none.status, none.headers.get('location'), none.headers.get('cache-control')],
      [failed.status, failed.headers.get('location'), failed.headers.get('cache-control')],
      errors, cache.keys,
    ]).toEqual([
      [302, 'https://pa.hccs.dev/og.png', null],
      [302, 'https://pa.hccs.dev/og.png', 'public, max-age=300'],
      ['/og/hourly.png: no such station'], [],
    ])
  })
})

describe('assetFonts', () => {
  const ttf = () => new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'font/ttf' } })

  it('fetches each file once per isolate', async () => {
    const fetched: string[] = []
    const load = () => assetFonts(async path => { fetched.push(path); return ttf() }, ['/a.ttf', '/b.ttf'])
    const [a, b] = [await load(), await load()]
    expect([a.map(f => [...f]), a === b, fetched]).toEqual([[[1, 2, 3], [1, 2, 3]], true, ['/a.ttf', '/b.ttf']])
  })

  it("treats the SPA's index.html as missing, and tries again after a failure", async () => {
    let shell = true
    const load = () => assetFonts(async () => shell ? new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } }) : ttf(), ['/c.ttf'])
    const failure = await load().then(() => 'loaded', (e: Error) => e.message)
    shell = false
    expect([failure, (await load()).map(f => [...f])]).toEqual(['/c.ttf: HTTP 200 text/html', [[1, 2, 3]]])
  })
})
