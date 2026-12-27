import { Deck, type PickingInfo } from '@deck.gl/core'
import { PathLayer } from '@deck.gl/layers'
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Toggle } from 'tk-toggle'
import { headsAt, movieTimes, replayLayers, toPaths, useMovieSeek, useReplayClock, type Heads, type Vertex } from 'tk-replay'
import type { Movie } from 'tk-replay/record'

const { floor, max, min } = Math

/** A grid of streets, about 120 m apart, around Jersey City */
const [LON0, LAT0, STEP] = [-74.07, 40.72, 0.0015]
/** Longitude's steps are longer, so the blocks are square */
const LON_STEP = STEP / Math.cos(LAT0 * Math.PI / 180)
const BLOCKS = 16
const COLORS = [[217, 58, 48], [255, 153, 0], [77, 146, 251], [101, 193, 0], [154, 111, 209], [0, 166, 166]] as const
const HOUR = 3600

/** A seeded random number generator, so the vehicles go the same way each load */
function random(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 2 ** 32
  }
}

/**
 * Vehicles wandering the grid for an hour, a block every 20 to 40 seconds with a pause now and then. Some lose their
 * reports for a while (a gap between two paths of one vehicle), and some stop reporting early: what `hold` covers.
 */
function vehicles(n: number) {
  const rand = random(7)
  const paths: Vertex[][] = []
  const owners: number[] = []
  for (let v = 0; v < n; v++) {
    let [x, y] = [floor(rand() * BLOCKS), floor(rand() * BLOCKS)]
    let t = rand() * 300
    const end = HOUR - rand() * 600
    let path: Vertex[] = []
    while (t < end) {
      path.push([t, LON0 + x * LON_STEP, LAT0 + y * STEP])
      if (rand() < 0.1) {
        t += 30 + rand() * 60
        path.push([t, LON0 + x * LON_STEP, LAT0 + y * STEP])
      }
      if (rand() < 0.02 && path.length > 1) {
        // Quiet for a minute or two, then reporting again on a new path
        paths.push(path)
        owners.push(v)
        path = []
        t += 60 + rand() * 60
      }
      const dir = floor(rand() * 4)
      x = max(0, min(BLOCKS - 1, x + [1, -1, 0, 0][dir]!))
      y = max(0, min(BLOCKS - 1, y + [0, 0, 1, -1][dir]!))
      t += 20 + rand() * 20
    }
    if (path.length) {
      paths.push(path)
      owners.push(v)
    }
  }
  return { paths: toPaths(0, paths, owners), owners }
}

const streets = Array.from({ length: BLOCKS }, (_, i) => [
  [[LON0 + i * LON_STEP, LAT0], [LON0 + i * LON_STEP, LAT0 + (BLOCKS - 1) * STEP]],
  [[LON0, LAT0 + i * STEP], [LON0 + (BLOCKS - 1) * LON_STEP, LAT0 + i * STEP]],
]).flat()

/** Seconds of video a recording lasts, at this many frames a second */
const [MOVIE_S, FPS] = [10, 30]
const clockText = (t: number) => `${floor(t / 60)}:${`${floor(t % 60)}`.padStart(2, '0')}`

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
        map meanwhile. Click one to pick it out. <i>Record</i> makes a {MOVIE_S}-second video from here, in the browser (<code>tk-replay/record</code>).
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
      const { recordMovie, drawCanvases } = await import('tk-replay/record')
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
      {result && 'error' in result && <span role="alert">Couldn&rsquo;t record: {result.error}</span>}
      {result && 'url' in result && <>
        <video src={result.url} controls muted width={320} />
        <span>
          {result.movie.width}×{result.movie.height}, {result.movie.frames} frames ({result.movie.codec}),{' '}
          {(result.movie.blob.size / 1e6).toFixed(1)} MB, made in {(result.ms / 1000).toFixed(1)} s.{' '}
          <a href={result.url} download={`replay${result.movie.extension}`}>Save</a>
        </span>
      </>}
    </div>
  )
}
