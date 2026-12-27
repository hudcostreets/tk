import { useCallback, useEffect, useMemo, useRef } from 'react'

/** What movie mode needs of a MapLibre or Mapbox map */
export interface MovieMap {
  loaded(): boolean
  areTilesLoaded(): boolean
  on(type: 'idle', listener: () => void): unknown
  off(type: 'idle', listener: () => void): unknown
}

/**
 * `run`, bounded: rejects after `timeoutMs` with `label` and `diagnostic()`'s state, and aborts `run`'s signal. For a
 * recorder's step that may hang, so the error says which one did and why.
 */
export async function stage<T>(label: string, run: (signal: AbortSignal) => Promise<T>, diagnostic: () => unknown, timeoutMs = 120_000): Promise<T> {
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      run(controller.signal),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`${label} timed out after ${timeoutMs}ms: ${JSON.stringify(diagnostic())}`))
          controller.abort()
        }, timeoutMs)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

export interface MovieSeekOptions {
  /** Movie mode is on: `seek` works only then */
  on: boolean
  /** Shows a moment: the clock's setter */
  setT: (t: number) => void
  /** The data for `t` is loaded. Checked at each render of the hook's component and at each frame */
  ready: (t: number) => boolean
  /** The map, once it's made. Leave it out for deck without a map: the seek then waits for nothing else after deck */
  map?: (() => MovieMap | null) | undefined
  /** For each stage. Default 2 minutes */
  timeoutMs?: number | undefined
}

export interface MovieSeek {
  /**
   * Shows `t`, resolving once it's on screen: its data loaded (`ready`), a frame of it drawn (`onFrame`), and the map's
   * tiles loaded and drawn (its `idle`). Each stage that hangs rejects, naming itself. Seeks run one at a time, in order.
   */
  seek: (t: number) => Promise<void>
  /**
   * Call from deck's `onAfterRender`, with the moment the layers it drew show, or null for a frame without data (while
   * it loads, say). Keep that moment beside the layers you give the overlay, set when you set them.
   *
   * Report `t` only for the layers `t` ends with, once `ready(t)`. If it turns ready without new layers (they didn't
   * depend on what was loading), deck has nothing new to draw, so `onAfterRender` doesn't come again: call
   * `onFrame(t)` then yourself, from a layout effect, since what's on screen is already final.
   */
  onFrame: (t: number | null) => void
}

/**
 * Movie mode, for a recorder that steps through moments and screenshots each: put `seek` on `window` for it (e.g.
 * `window.__replay = { start, seek }`), and call `onFrame` after each draw.
 */
export function useMovieSeek({ on, setT, ready, map, timeoutMs }: MovieSeekOptions): MovieSeek {
  const latest = useRef({ setT, ready, map })
  latest.current = { setT, ready, map }
  const drawn = useRef<number | null>(null)
  const waiters = useRef(new Set<() => void>())
  const notify = useCallback(() => { for (const w of [...waiters.current]) w() }, [])
  useEffect(notify)
  const onFrame = useCallback((t: number | null) => {
    drawn.current = t
    notify()
  }, [notify])

  const chain = useRef<Promise<void>>(Promise.resolve())
  const seek = useCallback((t: number): Promise<void> => {
    const waitFor = (pred: () => boolean, signal: AbortSignal) => new Promise<void>((resolve, reject) => {
      if (pred()) return resolve()
      const cleanup = () => { waiters.current.delete(w); signal.removeEventListener('abort', abort) }
      const abort = () => { cleanup(); reject(new Error('Seek aborted')) }
      const w = () => { if (pred()) { cleanup(); resolve() } }
      waiters.current.add(w)
      signal.addEventListener('abort', abort, { once: true })
    })
    const run = async () => {
      if (!on) throw new Error('Movie mode is off')
      const diagnostic = () => {
        const m = latest.current.map?.()
        return { t, ready: latest.current.ready(t), drawn: drawn.current, mapLoaded: m?.loaded() ?? null, tilesLoaded: m?.areTilesLoaded() ?? null }
      }
      const step = <T,>(label: string, run: (signal: AbortSignal) => Promise<T>) => stage(`Seek to ${t}: ${label}`, run, diagnostic, timeoutMs)
      latest.current.setT(t)
      await step('data', signal => waitFor(() => latest.current.ready(t), signal))
      await step('deck draw', signal => waitFor(() => drawn.current === t, signal))
      const { map } = latest.current
      if (!map) return
      await step('map', signal => waitFor(() => !!map(), signal))
      const m = map()!
      await step('map tiles', signal => new Promise<void>((resolve, reject) => {
        const cleanup = () => { m.off('idle', check); signal.removeEventListener('abort', abort) }
        const abort = () => { cleanup(); reject(new Error('Seek aborted')) }
        const check = () => { if (m.loaded() && m.areTilesLoaded()) { cleanup(); resolve() } }
        // Listening before checking, so as not to miss the map going idle
        m.on('idle', check)
        signal.addEventListener('abort', abort, { once: true })
        check()
      }))
    }
    const p = chain.current.then(run)
    chain.current = p.catch(() => {})
    return p
  }, [on, timeoutMs])
  return useMemo(() => ({ seek, onFrame }), [seek, onFrame])
}
