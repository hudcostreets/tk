import { useEffect, useState, type RefObject } from 'react'

/** What a timeline plays and seeks: an `HTMLMediaElement` (`<video>`, `<audio>`) is one, and so is anything with these
 *  four members (a fake clock in tests, an adapter over another player). */
export interface Clock {
  currentTime: number
  readonly paused: boolean
  pause(): void
  play(): unknown
}

/** The clock's time, read every animation frame while `enabled`. It re-renders the component that calls it on each
 *  frame the time changes, so keep that component small. */
export function usePlayhead(clock: RefObject<Clock | null>, enabled = true): number {
  const [t, setT] = useState(() => clock.current?.currentTime ?? 0)
  useEffect(() => {
    if (!enabled) return
    let raf = 0
    const tick = () => {
      const c = clock.current
      if (c) setT(c.currentTime)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [clock, enabled])
  return t
}
