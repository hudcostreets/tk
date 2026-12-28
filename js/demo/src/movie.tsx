import { Deck, WebMercatorViewport } from '@deck.gl/core'
import { PathLayer } from '@deck.gl/layers'
import { StrictMode, useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { movieTimes, paintDom } from 'tk-movie'
import { useMoviePage } from 'tk-movie/react'
import { headsAt, replayLayers, useMovieSeek, type Heads } from 'tk-replay'
import { BLOCKS, clockText, COLORS, LAT0, LON0, LON_STEP, STEP, streets, vehicles } from './grid.js'
import './movie.css'

/**
 * The grid of vehicles in movie mode, as a site's page would have it. The plan is in the URL: `clip=FROM-TO` (seconds
 * into the hour), `mlen` seconds of video, `cfps`; `px` is the canvas's pixel ratio, for recording from an iframe;
 * `n` vehicles. `window.__movie` is there for exporters: `tk-movie-render`, or `recordPage` from the demo page.
 */
const params = new URLSearchParams(location.search)
const [from = 300, to = 900] = (params.get('clip') ?? '300-900').split('-').map(Number)
const fps = Number(params.get('cfps') ?? 30)
const times = movieTimes(from, to, Number(params.get('mlen') ?? 5), fps)
const px = params.has('px') ? Number(params.get('px')) : undefined
const count = Number(params.get('n') ?? 60)
// Points on the sparkline of vehicles on the map
const SPARK = 60
const { cos, max, PI, sin } = Math

function Movie() {
  const root = useRef<HTMLDivElement>(null)
  const container = useRef<HTMLDivElement>(null)
  const deck = useRef<Deck | null>(null)
  const heads = useRef<Heads>(undefined)
  // The moment of the layers given to deck, for movie seeks
  const drawn = useRef<number | null>(null)
  const [t, setT] = useState(from)
  const { paths, owners } = useMemo(() => vehicles(count), [])
  const movie = useMovieSeek({ on: true, setT, ready: () => true })
  const onFrame = useRef(movie.onFrame)
  onFrame.current = movie.onFrame
  useMoviePage({ frames: times.length, fps, seek: i => movie.seek(times[i]!), draw: ctx => paintDom(ctx, root.current!) })

  useEffect(() => {
    const canvas = document.createElement('canvas')
    Object.assign(canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%' })
    container.current!.append(canvas)
    const { width, height } = container.current!.getBoundingClientRect()
    const fit = new WebMercatorViewport({ width, height }).fitBounds([[LON0, LAT0], [LON0 + (BLOCKS - 1) * LON_STEP, LAT0 + (BLOCKS - 1) * STEP]], { padding: 24 })
    const d = new Deck({
      canvas,
      initialViewState: { longitude: fit.longitude, latitude: fit.latitude, zoom: fit.zoom },
      controller: false,
      layers: [],
      useDevicePixels: px ?? true,
      onAfterRender: () => onFrame.current(drawn.current),
    })
    deck.current = d
    return () => {
      d.finalize()
      deck.current = null
      canvas.remove()
    }
  }, [])

  const pathColors = useMemo(() => {
    const colors = new Uint8Array(4 * paths.times.length)
    for (let i = 0; i < owners.length; i++) {
      for (let k = paths.offsets[i]!; k < paths.offsets[i + 1]!; k++) colors.set([...COLORS[owners[i]! % COLORS.length]!, 255], 4 * k)
    }
    return colors
  }, [paths, owners])
  const at = useMemo(() => heads.current = headsAt(paths, t, heads.current), [paths, t])
  const counts = useMemo(() => Array.from({ length: SPARK + 1 }, (_, i) => headsAt(paths, from + (to - from) * i / SPARK).count), [paths])
  const peak = max(...counts, 1)
  const cursor = 100 * (t - from) / (to - from)
  const hand = 2 * PI * t / 3600
  useEffect(() => {
    const headColors = new Uint8Array(4 * at.count)
    for (let i = 0; i < at.count; i++) headColors.set([...COLORS[owners[at.paths[i]!]! % COLORS.length]!, 255], 4 * i)
    drawn.current = t
    deck.current?.setProps({
      layers: [
        new PathLayer({ id: 'streets', data: streets, getPath: d => d as never, getColor: [128, 128, 128, 50], getWidth: 6, widthUnits: 'pixels' }),
        ...replayLayers({ paths, heads: at, t, trail: 120, pathColors, headColors, width: 3, radius: 5, outline: { color: [255, 255, 255], width: 1 } }),
      ],
    })
  }, [paths, owners, pathColors, at, t])

  return (
    <div ref={root} className="movie">
      <div ref={container} className="movie-map" />
      {/* SVG, a gradient and opacity, for `paintDom` to match */}
      <div className="movie-clock">
        <div className="movie-time">
          <svg className="movie-dial" viewBox="-10 -10 20 20">
            <circle r="9" />
            <line x2={7 * sin(hand)} y2={-7 * cos(hand)} />
          </svg>
          <b>{clockText(t)}</b>
        </div>
        <span>{at.count} on the map</span>
        <svg className="movie-spark" viewBox="0 0 100 20">
          <polyline points={counts.map((c, i) => `${i * 100 / SPARK},${20 - 14 * c / peak}`).join(' ')} />
          <line x1={cursor} x2={cursor} y1="0" y2="20" />
          <text x="100" y="0" textAnchor="end" dominantBaseline="hanging">peak {peak}</text>
        </svg>
        <div className="movie-ramp" />
        <div className="movie-ramp-labels"><span>trail: older</span><span>newer</span></div>
      </div>
      <div className="movie-credit">Made-up vehicles, tk demo</div>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<StrictMode><Movie /></StrictMode>)
