/**
 * Rendering a page in movie mode to a video with Playwright and ffmpeg: open it at the video's size, then seek and
 * screenshot each frame (`window.__movie`). For a developer's machine, and for the hosted service's AWS Batch image.
 */
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { parseArgs } from 'node:util'
import type { MoviePage } from './page.js'

export interface RenderOptions {
  url: string
  /** An `.mp4`, or a directory for one PNG per frame (`0000.png`, …), to compare two builds byte for byte */
  output: string
  /** Video pixels */
  width: number
  height: number
  /** Device pixels per CSS pixel: the page is laid out at `width / scale` by `height / scale` */
  scale: number
  /** The frames the page should have: it's an error if it says otherwise */
  frames?: number | undefined
  /** The machine's GL, rather than SwiftShader's (CPU, the same everywhere, and all a container without a GPU has) */
  gpu: boolean
  /** A browser channel, e.g. `chrome`, rather than Playwright's Chromium */
  channel?: string | undefined
  /** For the page to load, and for each seek. Default 2 minutes */
  timeoutMs: number
  /** Each frame done; by default, `frame i/n` on stderr, which the Batch runner reads for progress */
  onFrame?: ((done: number, total: number) => void) | undefined
}

export interface RenderedMovie {
  url: string
  output: string
  width: number
  height: number
  scale: number
  frames: number
  fps: number
  seconds: number
}

const USAGE = 'Usage: tk-movie-render [-w WIDTH] [-h HEIGHT] [-s SCALE] [-f FRAMES] [-g] [-c CHANNEL] [-t TIMEOUT_MS] URL OUTPUT.mp4|FRAMES_DIR'

/** `tk-movie-render --help` */
export const RENDER_HELP = `${USAGE}

Renders a page in movie mode (\`window.__movie\`) to an MP4, or to one PNG per frame in a directory. It prints
\`frame i/n\` to stderr, then the movie's plan as JSON, which it also writes beside the output (\`OUTPUT.mp4.json\`, or
\`FRAMES_DIR/movie.json\`).

  -w WIDTH       video pixels wide (default 1080)
  -h HEIGHT      video pixels high (default 1080)
  -s SCALE       device pixels per CSS pixel: the page is laid out at WIDTH/SCALE × HEIGHT/SCALE (default 1)
  -f FRAMES      the frames the page should have; anything else is an error
  -g             the machine's GL, rather than SwiftShader (WebGL on the CPU, as in a container)
  -c CHANNEL     a browser channel, e.g. chrome, rather than Playwright's Chromium
  -t TIMEOUT_MS  for the page to load, and for each seek (default 120000)
      --help     this

Needs playwright-core, and ffmpeg on PATH for an MP4.`

const positive = (value: string, name: string, integer = true): number => {
  const n = Number(value)
  if (!(n > 0) || (integer && !Number.isInteger(n))) throw new Error(`${name} must be a positive ${integer ? 'integer' : 'number'}, not ${value}`)
  return n
}

/** The page's layout size: whole CSS pixels, so that screenshots come out at exactly the video's size */
export function viewport(width: number, height: number, scale: number): { width: number, height: number } {
  const [w, h] = [width / scale, height / scale]
  if (!Number.isInteger(w) || !Number.isInteger(h)) throw new Error(`${width}×${height} at scale ${scale} isn't whole CSS pixels (${w}×${h})`)
  if (width % 2 || height % 2) throw new Error(`H.264 needs even dimensions, not ${width}×${height}`)
  return { width: w, height: h }
}

export function parseRenderArgs(argv: string[]): RenderOptions {
  const { values, positionals } = (() => {
    try {
      return parseArgs({
        args: argv,
        allowPositionals: true,
        options: {
          width: { type: 'string', short: 'w', default: '1080' },
          height: { type: 'string', short: 'h', default: '1080' },
          scale: { type: 'string', short: 's', default: '1' },
          frames: { type: 'string', short: 'f' },
          gpu: { type: 'boolean', short: 'g', default: false },
          channel: { type: 'string', short: 'c' },
          timeout: { type: 'string', short: 't', default: '120000' },
        },
      })
    } catch (e) {
      throw new Error(`${e instanceof Error ? e.message : e}\n${USAGE}`)
    }
  })()
  const [url, output] = positionals
  if (!url || !output || positionals.length > 2) throw new Error(USAGE)
  if (!/^https?:\/\//.test(url)) throw new Error(`Use an http(s) URL, not ${url}`)
  const options: RenderOptions = {
    url,
    output,
    width: positive(values.width, 'Width'),
    height: positive(values.height, 'Height'),
    scale: positive(values.scale, 'Scale', false),
    frames: values.frames === undefined ? undefined : positive(values.frames, 'Frames'),
    gpu: values.gpu,
    channel: values.channel,
    timeoutMs: positive(values.timeout, 'Timeout'),
  }
  viewport(options.width, options.height, options.scale)
  return options
}

/**
 * Pipes images into `ffmpeg …args`, and fails as soon as it exits. Node destroys a child's stdin when it exits, and a
 * write after that neither errors nor drains: so wait on the exit as well as the pipe, or a render waits forever
 */
export async function encode(images: AsyncIterable<Uint8Array>, args: string[], command = 'ffmpeg'): Promise<void> {
  const ffmpeg = spawn(command, args, { stdio: ['pipe', 'inherit', 'inherit'] })
  let gone = false
  const closed = new Promise<number | null>((resolve, reject) => {
    ffmpeg.once('error', e => { gone = true; reject(e) })
    ffmpeg.once('close', code => { gone = true; resolve(code) })
  })
  // Settled below; meanwhile a spawn error mustn't go unhandled
  const settled = closed.then(() => {}, () => {})
  // EPIPE, when it exits mid-write: how it exited says why
  ffmpeg.stdin.on('error', () => {})
  let early = false
  try {
    for await (const image of images) {
      if (!gone && !ffmpeg.stdin.write(image)) await Promise.race([once(ffmpeg.stdin, 'drain').catch(() => {}), settled])
      if (gone) {
        early = true
        break
      }
    }
  } catch (e) {
    ffmpeg.kill()
    throw e
  }
  ffmpeg.stdin.end()
  const code = await closed
  const how = code === null ? `on ${ffmpeg.signalCode}` : `with ${code}`
  if (early) throw new Error(`${command} exited ${how} before its last frame`)
  if (code !== 0) throw new Error(`${command} exited ${how}`)
}

/** WebGL on the CPU, where there may be no GPU (Fargate); newer Chrome needs the last flag to allow it */
const SWIFTSHADER = ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']

export async function renderMovie(o: RenderOptions): Promise<RenderedMovie> {
  const { chromium } = await import('playwright-core')
  const video = o.output.endsWith('.mp4')
  const onFrame = o.onFrame ?? ((done, total) => console.error(`frame ${done}/${total}`))
  const browser = await chromium.launch({ ...o.channel ? { channel: o.channel } : {}, args: o.gpu ? [] : SWIFTSHADER })
  try {
    const page = await browser.newPage({ viewport: viewport(o.width, o.height, o.scale), deviceScaleFactor: o.scale })
    page.setDefaultTimeout(o.timeoutMs)
    page.on('pageerror', e => console.error(`Page error: ${e.message}`))
    await page.goto(o.url)
    await page.waitForFunction(() => window.__movie, null, { timeout: o.timeoutMs })
    const plan = () => page.evaluate(() => ({ frames: window.__movie!.frames, fps: window.__movie!.fps }))
    const { frames, fps } = await plan()
    if (!Number.isInteger(frames) || frames < 1 || !(fps > 0)) throw new Error(`The page's movie has ${frames} frames at ${fps} fps`)
    if (o.frames !== undefined && frames !== o.frames) throw new Error(`The page's movie has ${frames} frames, not ${o.frames}`)
    // Frame 0 waits for the page's data. A plan that changes then (a length that depends on the data) would be recorded wrong
    await page.evaluate(() => (window.__movie as MoviePage).seek(0))
    const after = await plan()
    if (after.frames !== frames || after.fps !== fps) {
      throw new Error(`The page's movie went from ${frames} frames at ${fps} fps to ${after.frames} at ${after.fps} on its first seek: expose \`__movie\` once they're final`)
    }

    // One frame per call, once the page says it's drawn
    async function* shots(type: 'jpeg' | 'png') {
      for (let i = 0; i < frames; i++) {
        await page.evaluate(i => (window.__movie as MoviePage).seek(i), i)
        yield await page.screenshot(type === 'png' ? { type } : { type, quality: 95 })
        onFrame(i + 1, frames)
      }
    }
    if (video) {
      await mkdir(dirname(o.output), { recursive: true })
      await encode(shots('jpeg'), [
        // JPEGs, said rather than guessed: ffmpeg guesses from the pipe's first 2KB, which fails when that holds several
        '-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', `${fps}`, '-i', '-',
        // Chrome's JPEGs are full range, which ffmpeg would otherwise carry through (yuvj420p): convert to the usual, limited
        '-vf', 'scale=out_range=tv',
        '-c:v', 'libx264', '-crf', '20', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', o.output,
      ])
    } else {
      await mkdir(o.output, { recursive: true })
      let i = 0
      for await (const png of shots('png')) await writeFile(`${o.output}/${String(i++).padStart(4, '0')}.png`, png)
    }
    const movie: RenderedMovie = { url: o.url, output: o.output, width: o.width, height: o.height, scale: o.scale, frames, fps, seconds: frames / fps }
    await writeFile(video ? `${o.output}.json` : `${o.output}/movie.json`, `${JSON.stringify(movie, null, 2)}\n`)
    return movie
  } finally {
    await browser.close()
  }
}
