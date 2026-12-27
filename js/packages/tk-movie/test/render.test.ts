import { describe, expect, it } from 'vitest'
import { parseRenderArgs, viewport } from '../src/render.js'

describe('parseRenderArgs', () => {
  it('reads a size, scale and output, with defaults', () => {
    expect(parseRenderArgs(['http://localhost:1234/p?mv', 'tmp/a.mp4'])).toEqual({
      url: 'http://localhost:1234/p?mv', output: 'tmp/a.mp4', width: 1080, height: 1080, scale: 1,
      frames: undefined, gpu: false, channel: undefined, timeoutMs: 120000,
    })
    expect(parseRenderArgs(['-w', '1080', '-h', '1350', '-s', '1.5', '-f', '900', '-g', '-c', 'chrome', '-t', '5000', 'https://njt.hccs.dev/replay?mv', 'tmp/frames'])).toEqual({
      url: 'https://njt.hccs.dev/replay?mv', output: 'tmp/frames', width: 1080, height: 1350, scale: 1.5,
      frames: 900, gpu: true, channel: 'chrome', timeoutMs: 5000,
    })
  })
  it('refuses what it can\'t render', () => {
    const fail = (args: string[]) => { try { parseRenderArgs(args); return null } catch (e) { return (e as Error).message } }
    expect([
      fail(['http://x/']),
      fail(['file:///a.html', 'a.mp4']),
      fail(['-w', '0', 'http://x/', 'a.mp4']),
      fail(['-s', '1.5', '-w', '1000', 'http://x/', 'a.mp4']),
      fail(['-w', '1081', 'http://x/', 'a.mp4']),
      // Node's advice after its first sentence varies by version
      fail(['-x', 'http://x/', 'a.mp4'])?.replace(/^(Unknown option '-x'\.).*\n/, '$1 <advice>\n'),
    ]).toEqual([
      'Usage: tk-movie-render [-w WIDTH] [-h HEIGHT] [-s SCALE] [-f FRAMES] [-g] [-c CHANNEL] [-t TIMEOUT_MS] URL OUTPUT.mp4|FRAMES_DIR',
      'Use an http(s) URL, not file:///a.html',
      'Width must be a positive integer, not 0',
      '1000×1080 at scale 1.5 isn\'t whole CSS pixels (666.6666666666666×720)',
      'H.264 needs even dimensions, not 1081×1080',
      'Unknown option \'-x\'. <advice>\nUsage: tk-movie-render [-w WIDTH] [-h HEIGHT] [-s SCALE] [-f FRAMES] [-g] [-c CHANNEL] [-t TIMEOUT_MS] URL OUTPUT.mp4|FRAMES_DIR',
    ])
  })
})

describe('viewport', () => {
  it('lays the page out at the video\'s size over the scale', () => {
    expect([viewport(1080, 1080, 1.5), viewport(1920, 1080, 1), viewport(1080, 1350, 2)]).toEqual([{ width: 720, height: 720 }, { width: 1920, height: 1080 }, { width: 540, height: 675 }])
  })
})
