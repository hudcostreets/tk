import { Deck, type PickingInfo } from '@deck.gl/core'
import { PathLayer } from '@deck.gl/layers'
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Toggle } from 'tk-toggle'
import { drawCanvases, movieTimes } from 'tk-movie'
import type { Movie } from 'tk-movie/record'
import { headsAt, replayLayers, useMovieSeek, useReplayClock, type Heads } from 'tk-replay'
import { BLOCKS, clockText, COLORS, HOUR, LAT0, LON0, LON_STEP, STEP, streets, vehicles } from './grid.js'

/** Seconds of video a recording lasts, at this many frames a second */
const [MOVIE_S, FPS] = [10, 30]

type Rate = '30' | '60' | '180'
type Trail = '30' | '120' | '300'
type Hold = '0' | '60'

export function Replay() {
  const container = useRef<HTMLDivElement>(null)
  const deck = useRef<Deck | null>(null)
  const heads = useRef<Heads>(undefined)
  const [count, setCount] = useState<'12' | '60' | '300'>('60')
  const [rate, setRate] = useState<Rate>('60')
  const [trail, setTrail] = useState<Trail>('120')
  const [hold, setHold] = useState<Hold>('0')
  const [playing, setPlaying] = useState(true)
  const [picked, setPicked] = useState<number | null>(null)
  const [t, seek] = useReplayClock({ start: 300, rate: +rate, playing, loop: 0, next: t => t < HOUR ? t : null })
  const canvas = useRef<HTMLCanvasElement>(null)
  // The moment the layers given to deck show, for movie seeks
  const drawn = useRef<number | null>(null)
  const movie = useMovieSeek({ on: true, setT: seek, ready: () => true })
  const onFrame = useRef(movie.onFrame)
  onFrame.current = movie.onFrame

  const { paths, owners } = useMemo(() => vehicles(+count), [count])
  // A picked vehicle's trail alone, as njt's route filter does
  const pathColors = useMemo(() => {
    const colors = new Uint8Array(4 * paths.times.length)
    for (let i = 0; i < owners.length; i++) {
      const alpha = picked === null || picked === owners[i] ? 255 : 0
      for (let k = paths.offsets[i]!; k < paths.offsets[i + 1]!; k++) colors.set([...COLORS[owners[i]! % COLORS.length]!, alpha], 4 * k)
    }
    return colors
  }, [paths, owners, picked])

  useEffect(() => {
    // A canvas of each mount's own: a deck finalized before its device is ready (StrictMode's first mount) still
    // makes one into `parent`, and left there it pushes the next one aside
    const el = canvas.current = document.createElement('canvas')
    Object.assign(el.style, { position: 'absolute', inset: '0', width: '100%', height: '100%' })
    container.current!.append(el)
    const d = new Deck({
      canvas: el,
      initialViewState: { longitude: LON0 + (BLOCKS - 1) * LON_STEP / 2, latitude: LAT0 + (BLOCKS - 1) * STEP / 2, zoom: 12.9 },
      controller: true,
      layers: [],
      pickingRadius: 6,
      onClick: (info: PickingInfo) => setPicked(info.layer?.id === 'vehicles' && heads.current ? owners[heads.current.paths[info.index]!]! : null),
      onAfterRender: () => onFrame.current(drawn.current),
    })
    deck.current = d
    return () => {
      d.finalize()
      deck.current = null
      el.remove()
    }
  }, [owners])

  // Into the same arrays each frame
  const at = useMemo(() => heads.current = headsAt(paths, t, heads.current, +hold), [paths, t, hold])
  useEffect(() => {
    const headColors = new Uint8Array(4 * at.count)
    for (let i = 0; i < at.count; i++) {
      const v = owners[at.paths[i]!]!
      headColors.set([...COLORS[v % COLORS.length]!, picked === null || picked === v ? 255 : 40], 4 * i)
    }
    drawn.current = t
    deck.current?.setProps({
      layers: [
        new PathLayer({ id: 'streets', data: streets, getPath: d => d as never, getColor: [128, 128, 128, 50], getWidth: 6, widthUnits: 'pixels' }),
        ...replayLayers({
          paths, heads: at, t, trail: +trail, pathColors, headColors, width: 3, radius: 5,
          outline: { color: [255, 255, 255], width: 1 }, pickable: true, ids: { trails: 'trails', heads: 'vehicles' },
        }),
      ],
    })
  }, [paths, owners, pathColors, at, t, hold, trail, picked])

  const recorder = useRecorder({ t, rate: +rate, setPlaying, seek: movie.seek, canvas, count: () => heads.current?.count ?? 0 })
  return (
    <section>
      <h2>Vehicles on a grid</h2>
      <p>
        {count} made-up vehicles wandering for an hour, drawn by <code>headsAt</code> and <code>replayLayers</code>, timed by{' '}
        <code>useReplayClock</code>. Some go quiet for a minute or two, or stop reporting before the hour ends: <code>hold</code> keeps them on the
        map meanwhile. Click one to pick it out. <i>Record</i> makes a {MOVIE_S}-second video from here, in the browser (<code>tk-movie/record</code>).
      </p>
      <div className="row">
        <button type="button" onClick={() => setPlaying(!playing)}>{playing ? 'Pause' : 'Play'}</button>
        <input type="range" min={0} max={HOUR} value={t} onChange={e => seek(+e.target.value)} aria-label="Time" style={{ flex: 1 }} />
        <code>{clockText(t)}</code>
        <span className="replay-count">{at.count} on the map</span>
      </div>
      <div className="row">
        <Toggle legend="Vehicles" value={count} onChange={setCount} options={[{ value: '12', label: '12' }, { value: '60', label: '60' }, { value: '300', label: '300' }]} />
        <Toggle legend="Each second shows" value={rate} onChange={setRate} options={[{ value: '30', label: '30 s' }, { value: '60', label: '1 min' }, { value: '180', label: '3 min' }]} />
        <Toggle legend="Trail" value={trail} onChange={setTrail} options={[{ value: '30', label: '30 s' }, { value: '120', label: '2 min' }, { value: '300', label: '5 min' }]} />
        <Toggle legend="Hold" value={hold} onChange={setHold} options={[{ value: '0', label: 'None' }, { value: '60', label: '1 min' }]} />
      </div>
      <div ref={container} className="replay" />
      {recorder}
      <p>
        Or, as a site&rsquo;s Download button would: <a href={MOVIE_PAGE.replace(`&px=${SCALE}`, '')}>the same grid in movie mode</a>, a page with{' '}
        <code>window.__movie</code> (<code>tk-movie</code>), recorded from an iframe with <code>recordPage</code>. <code>tk-movie-render</code> renders the same page
        with Playwright and ffmpeg, as the hosted service does.
      </p>
      <MoviePageRecorder />
    </section>
  )
}

/**
 * A video of the next `MOVIE_S` seconds of playback at the current rate, made in the browser: each frame sought, drawn
 * with the clock over it, and encoded. Then a preview, and a link to save it.
 */
function useRecorder({ t, rate, setPlaying, seek, canvas, count }: {
  t: number
  rate: number
  setPlaying: (playing: boolean) => void
  seek: (t: number) => Promise<void>
  canvas: RefObject<HTMLCanvasElement | null>
  count: () => number
}) {
  const [progress, setProgress] = useState<[done: number, total: number] | null>(null)
  const [result, setResult] = useState<{ movie: Movie, url: string, ms: number } | { error: string } | null>(null)
  const abort = useRef<AbortController>(null)
  useEffect(() => () => { if (result && 'url' in result) URL.revokeObjectURL(result.url) }, [result])

  const record = async () => {
    const el = canvas.current
    if (!el) return
    setPlaying(false)
    setResult(null)
    const controller = abort.current = new AbortController()
    const started = performance.now()
    try {
      // Loaded only when recording
      const { recordMovie } = await import('tk-movie/record')
      const ink = getComputedStyle(el).color
      const bg = getComputedStyle(document.body).backgroundColor
      const scale = Math.min(1, 1280 / el.width)
      const movie = await recordMovie({
        times: movieTimes(t, t + MOVIE_S * rate, MOVIE_S, FPS),
        seek,
        width: el.width * scale,
        height: el.height * scale,
        fps: FPS,
        draw: (ctx, t) => {
          const { width, height } = ctx.canvas
          ctx.fillStyle = bg
          ctx.fillRect(0, 0, width, height)
          drawCanvases(ctx, [el])
          // What the page shows as text, drawn in: here, the clock and the count
          ctx.font = `600 ${Math.round(height / 16)}px system-ui, sans-serif`
          ctx.fillStyle = ink
          ctx.fillText(clockText(t), height / 24, height / 10)
          ctx.font = `${Math.round(height / 28)}px system-ui, sans-serif`
          ctx.fillText(`${count()} on the map`, height / 24, height / 6.2)
        },
        onProgress: (done, total) => setProgress([done, total]),
        signal: controller.signal,
      })
      setResult({ movie, url: URL.createObjectURL(movie.blob), ms: performance.now() - started })
    } catch (e) {
      setResult(controller.signal.aborted ? null : { error: `${e instanceof Error ? e.message : e}` })
    } finally {
      setProgress(null)
      abort.current = null
    }
  }

  return (
    <div className="row replay-record">
      {progress
        ? <>
            <span>Recording: frame {progress[0]} of {progress[1]}</span>
            <progress value={progress[0]} max={progress[1]} />
            <button type="button" onClick={() => abort.current?.abort()}>Cancel</button>
          </>
        : <button type="button" onClick={() => void record()}>Record {MOVIE_S} s</button>}
      <Recorded result={result} name="replay" />
    </div>
  )
}

type Result = { movie: Movie, url: string, ms: number } | { error: string } | null

/** A recording's preview, size and save link, or why it failed */
function Recorded({ result, name }: { result: Result, name: string }) {
  if (!result) return null
  if ('error' in result) return <span role="alert">Couldn&rsquo;t record: {result.error}</span>
  const { movie, url, ms } = result
  return <>
    {/* The video's own Download names the file after its object URL: the Save link names it */}
    <video src={url} controls controlsList="nodownload" muted width={320} />
    <span>
      {movie.width}×{movie.height}, {movie.frames} frames ({movie.codec}), {(movie.blob.size / 1e6).toFixed(1)} MB, made in {(ms / 1000).toFixed(1)} s.{' '}
      <a href={url} download={`${name}${movie.extension}`}>Save</a>
    </span>
  </>
}

/** The movie page (`movie.html`), at the video's size over `SCALE`, its canvases at `px=SCALE` */
const [MOVIE_W, MOVIE_H, SCALE] = [1280, 720, 2]
const MOVIE_PAGE = `/movie.html?clip=300-900&mlen=5&cfps=30&px=${SCALE}`
/** The iframe is shown this wide while it records: kept visible, so its animation frames aren't throttled */
const SHOWN_W = 320

/**
 * Recording a page in movie mode from an iframe, as a site's Download button would: its `window.__movie`, through
 * `recordPage`, which seeks each frame and has the page paint it (`paintDom`: deck's canvas, the clock, the credit).
 */
export function MoviePageRecorder() {
  const frame = useRef<HTMLIFrameElement>(null)
  const [recording, setRecording] = useState(false)
  const [progress, setProgress] = useState<[done: number, total: number] | null>(null)
  const [result, setResult] = useState<Result>(null)
  const abort = useRef<AbortController>(null)
  useEffect(() => () => { if (result && 'url' in result) URL.revokeObjectURL(result.url) }, [result])

  const record = async () => {
    const controller = abort.current = new AbortController()
    const started = performance.now()
    try {
      const win = frame.current!.contentWindow!
      for (let i = 0; !win.__movie; i++) {
        if (i > 300) throw new Error('The movie page didn\'t start movie mode')
        controller.signal.throwIfAborted()
        await new Promise(r => setTimeout(r, 100))
      }
      const { recordPage } = await import('tk-movie/record')
      const movie = await recordPage(win.__movie, { width: MOVIE_W, height: MOVIE_H, onProgress: (done, total) => setProgress([done, total]), signal: controller.signal })
      setResult({ movie, url: URL.createObjectURL(movie.blob), ms: performance.now() - started })
    } catch (e) {
      setResult(controller.signal.aborted ? null : { error: `${e instanceof Error ? e.message : e}` })
    } finally {
      setRecording(false)
      setProgress(null)
      abort.current = null
    }
  }

  const k = SHOWN_W / (MOVIE_W / SCALE)
  return (
    <div className="row replay-record">
      {recording
        ? <>
            <span>{progress ? `Recording the movie page: frame ${progress[0]} of ${progress[1]}` : 'Loading the movie page'}</span>
            {progress && <progress value={progress[0]} max={progress[1]} />}
            <button type="button" onClick={() => abort.current?.abort()}>Cancel</button>
          </>
        : <button type="button" onClick={() => { setResult(null); setRecording(true) }}>Record the movie page</button>}
      {recording && (
        <div className="movie-frame" style={{ width: SHOWN_W, height: MOVIE_H / SCALE * k }}>
          <iframe ref={frame} src={MOVIE_PAGE} title="Movie page" width={MOVIE_W / SCALE} height={MOVIE_H / SCALE} style={{ transform: `scale(${k})` }} onLoad={() => void record()} />
        </div>
      )}
      <Recorded result={result} name="movie-page" />
    </div>
  )
}
