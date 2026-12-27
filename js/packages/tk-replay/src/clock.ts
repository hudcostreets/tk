import { useCallback, useEffect, useRef, useState } from 'react'

const { min } = Math

/** The most wall-clock time one frame may count: after a tab comes back from the background, the clock steps on from
 *  where it was rather than leaping by however long the tab was away */
export const MAX_FRAME_MS = 100

/**
 * The clock's step: `t` advanced by `dtMs` of wall-clock time (at most `MAX_FRAME_MS`) at `rate` seconds per second,
 * then passed through `next`, which skips gaps in the data (returning the time to show) or ends the replay (null).
 */
export function advance(t: number, dtMs: number, rate: number, next: (t: number) => number | null = t => t): number | null {
  return next(t + min(MAX_FRAME_MS, dtMs) / 1000 * rate)
}

export interface ReplayClock {
  /** Where to start */
  start: number
  /** Seconds of replay per second of watching */
  rate: number
  playing: boolean
  /**
   * False while the data for the current moment loads: the clock waits. A function is asked at each frame, for data that
   * depends on the time shown (an hour's file, say), which isn't known until this hook returns it
   */
  ready?: boolean | ((t: number) => boolean) | undefined
  /** The time to show for `t`: `t` itself, the start of the next stretch with data, or null past the end. Default: `t` */
  next?: ((t: number) => number | null) | undefined
  /** At the end: where to go on from, to loop. Without it the clock stops there and calls `onEnd` */
  loop?: number | undefined
  onEnd?: (() => void) | undefined
}

/** The clock's time, read when it's needed rather than rendered: the latest step or seek, before React renders it */
export interface ClockRef {
  readonly current: number
}

/**
 * A replay's clock: the time shown, advanced each animation frame while `playing` and `ready`; a setter for seeking;
 * and the time as a ref, for handlers that read it synchronously (step, scrub, a movie seek). The step is `advance`'s.
 */
export function useReplayClock({ start, rate, playing, ready = true, next, loop, onEnd }: ReplayClock): [number, (t: number) => void, ClockRef] {
  const [t, setShown] = useState(start)
  // The clock steps from here, not from state, which React may update after this frame
  const now = useRef(start)
  const seek = useCallback((t: number) => {
    now.current = t
    setShown(t)
  }, [])
  const latest = useRef({ next, loop, onEnd, ready })
  useEffect(() => { latest.current = { next, loop, onEnd, ready } })
  // Only `false` stops the loop. A function is asked each frame through `latest`, so a new one each render (an inline
  // one) doesn't restart it, which would reset `last` and lose part of a frame's step
  const waiting = ready === false
  useEffect(() => {
    if (!playing || waiting) return
    let last = performance.now()
    let frame = requestAnimationFrame(function tick(at) {
      const dt = at - last
      last = at
      const { next, loop, onEnd, ready } = latest.current
      if (typeof ready === 'function' && !ready(now.current)) {
        frame = requestAnimationFrame(tick)
        return
      }
      const to = advance(now.current, dt, rate, next) ?? loop
      if (to === undefined) {
        onEnd?.()
        return
      }
      seek(to)
      frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [playing, waiting, rate, seek])
  return [t, seek, now]
}
