# `tk-og`

Link-preview cards ([`og:image`][og]) drawn on request in a [Cloudflare Worker][workers]: an SVG built from your data, rasterized with [resvg] and cached. tk-og has the parts every card needs; the cards themselves stay in each site.

- [Text](#text): Inter's widths, to fit text before drawing it, and clipping with an ellipsis.
- [SVG](#svg): `text`, `rect`, `line`, `polyline`, `circle`.
- [Axes](#axes): round ticks, and labels pushed apart.
- [Rendering](#rendering): SVG to PNG.
- [Serving](#serving): a card per URL, cached per version, with a static card to fall back to.

```ts
import RESVG from '@resvg/resvg-wasm/index_bg.wasm'
import { assetFonts, clip, rect, serveCard, text } from 'tk-og'

const W = 1200, H = 630, PAD = 56

async function draw(url: URL): Promise<string | null> {
  const station = url.searchParams.get('station')
  if (!station) return null  // the static card
  const title = clip(`${station}: weekday entries by hour`, W - 2 * PAD, 42, 600)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" fill="#e6edf3">`
    + rect(0, 0, W, H, '#0d1117')
    + text(PAD, 112, title, 42, { weight: 600 })
    + '</svg>'
}

export default {
  fetch(request, env, ctx) {
    const url = new URL(request.url)
    if (url.pathname !== '/og.png') return env.ASSETS.fetch(request)
    return serveCard(request, ctx, {
      version: env.CF_VERSION_METADATA.id,
      draw,
      fonts: () => assetFonts(path => env.ASSETS.fetch(new URL(path, url.origin))),
      wasm: RESVG,
      fallback: '/og.jpg',
    })
  },
} satisfies ExportedHandler<{ ASSETS: Fetcher; CF_VERSION_METADATA: WorkerVersionMetadata }>
```

`@resvg/resvg-wasm` (2.6) is a peer dependency: add it to the site. Wrangler imports the `.wasm` file as a module, which is how a Worker gets wasm (it can't compile it from bytes).

## Fonts

resvg at the edge has no system fonts: it draws only the fonts you pass, as TTF or OTF (not WOFF2). tk-og's widths are for the two files in [`fonts/`](fonts): Inter 4.001, Regular and SemiBold, by Rasmus Andersson, under the [SIL Open Font License](fonts/OFL.txt). Serve those files (by default at `/_fonts/Inter-400.ttf` and `/_fonts/Inter-600.ttf`, `FONT_FILES`), for instance by copying them into the site's `public/_fonts/`; other versions of Inter have other widths.

`assetFonts` fetches them from the site's own assets once per isolate. A file that's missing usually comes back as the single-page app's `index.html` with status 200, so `text/html` counts as missing.

## Text

`textWidth(s, size, weight)` is the text's width in px, from Inter's advance widths: 2,849 characters, everything Inter has. A character Inter lacks (漢, emoji) gets `.notdef`'s width, since resvg draws it as a box. Kerning isn't counted, so resvg draws text a percent or two narrower than this says, never wider: text measured to fit, fits.

`clip(s, px, size, weight)` returns `s`, or as much of it as fits in `px` followed by `…`. `esc` escapes text for SVG (`text` calls it for you), and `r1` rounds a coordinate to a tenth of a pixel.

## SVG

Each returns a string of SVG; join them inside an `<svg>`.

| | |
|---|---|
| `text(x, y, s, size, { fill, weight, anchor, halo, rotate, family })` | `s` with its baseline at `y`, escaped. Without `fill` it takes the `<svg>`'s, so a card can set its ink once. `halo`: an outline in that color under the glyphs, for labels over lines. `rotate`: degrees about `(x, y)` |
| `rect(x, y, w, h, fill)` | |
| `line(x1, y1, x2, y2, stroke, width = 1)` | |
| `polyline(points, stroke, width)` | Round joins and ends, no fill |
| `circle(cx, cy, r, fill, stroke?)` | `stroke`: a 1px outline, e.g. in the background's color to separate dots from a line |

## Axes

`niceTicks(lo, hi, { n, steps, minStep, cover })` gives round ticks for an axis: a step from `steps` (default `[1, 2, 2.5, 5]`) times a power of ten, at least `(hi - lo) / n` (default `n` 6). By default the ticks are inside `[lo, hi]`. With `cover`, they extend to the ticks around `lo` and `hi`, so an axis ends on a tick; `minStep: 1` keeps counts from stepping by fractions.

```ts
niceTicks(-0.3, 1.1)  // [-0.25, 0, 0.25, 0.5, 0.75, 1]
niceTicks(0, 47, { n: 5, steps: [1, 2, 5], cover: true, minStep: 1 })  // [0, 10, 20, 30, 40, 50]
```

`spread(ps, gap, lo, hi)` moves positions (labels at the ends of lines, say) at least `gap` apart and inside `[lo, hi]`, keeping their order.

## Rendering

`ensureWasm(wasm)` starts resvg once per isolate; `svgToPng(svg, fonts, zoom = 1)` then rasterizes, at the SVG's size times `zoom`. `serveCard` calls both.

## Serving

`serveCard(request, ctx, options)` answers a card request:

1. The colo's cache, keyed by the URL plus `version`. Pass the data's version where there is one (a snapshot's timestamp), so a card is redrawn when its data changes and not on every deploy; otherwise the deploy's, `env.CF_VERSION_METADATA.id`.
2. Otherwise `draw(url)`, rasterized, returned with `cache-control: public, max-age=86400` (`maxAge`), and cached after the response is sent (`ctx.waitUntil`).
3. `draw` returning `null` (the URL names no card) redirects to `fallback`, the site's static card. So does any failure, logged by `onError` (default `console.error`), with the redirect cached for 5 minutes so a broken card isn't redrawn for every unfurl.

A card that does real work (queries, an API) should fetch the same API URLs its page will, so it shares the page's cache, and whoever clicks through finds the page warm.

[og]: https://ogp.me
[workers]: https://developers.cloudflare.com/workers/
[resvg]: https://github.com/thx/resvg-js
