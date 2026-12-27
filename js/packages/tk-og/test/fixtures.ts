import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

export const WASM = readFileSync(require.resolve('@resvg/resvg-wasm/index_bg.wasm'))
// A path, not a `URL`: the Workers types' `URL` isn't Node's
const here = (rel: string) => decodeURIComponent(new URL(rel, import.meta.url).pathname)
export const FONTS = [400, 600].map(w => new Uint8Array(readFileSync(here(`../fonts/Inter-${w}.ttf`))))

/** A PNG's width and height, from its IHDR chunk. */
export function pngSize(png: Uint8Array): [number, number] {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength)
  return [view.getUint32(16), view.getUint32(20)]
}
