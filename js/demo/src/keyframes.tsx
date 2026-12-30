import { useRef, useState, type RefObject } from 'react'
import {
  EasePicker, Timeline, keyAt, lerp, removeKey, setKey, usePlayhead, valueAt, type Clock, type Key,
} from 'tk-keyframes'
import 'tk-keyframes/style.css'
import 'tk-toggle/style.css'
import { Tooltip } from 'tk-tooltip'

const DURATION = 10

/** A clock with no media behind it: plays in real time, looping over the trim range. */
class DemoClock implements Clock {
  private at = 0
  private since: number | null = null
  constructor(private readonly range: () => readonly [number, number]) {}
  get currentTime(): number {
    if (this.since === null) return this.at
    const [start, end] = this.range()
    const t = this.at + (performance.now() - this.since) / 1000
    if (t < end) return t
    this.at = start
    this.since = performance.now()
    return start
  }
  set currentTime(t: number) {
    this.at = t
    if (this.since !== null) this.since = performance.now()
  }
  get paused(): boolean { return this.since === null }
  pause() {
    if (this.since === null) return
    this.at = this.currentTime
    this.since = null
  }
  play() {
    if (this.since === null) this.since = performance.now()
  }
}

/** The track's value over time, under the timeline: a line from 0 (bottom) to 1 (top) */
function Sparkline({ keys }: { keys: readonly Key<number>[] }) {
  const n = 200
  const points = Array.from({ length: n + 1 }, (_, i) => {
    const t = (i / n) * DURATION
    return `${(i / n) * 100},${(1 - valueAt(keys, t, lerp)) * 40 + 4}`
  }).join(' ')
  return (
    <svg viewBox="0 0 100 48" preserveAspectRatio="none">
      <polyline points={points} fill="none" stroke="currentColor" strokeOpacity={0.6} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

/** A box whose position follows the track, re-rendering every frame (so it's kept small), with play and key buttons */
function Stage({ clock, keys, setKeys }: { clock: RefObject<Clock | null>, keys: Key<number>[], setKeys: (k: Key<number>[]) => void }) {
  const t = usePlayhead(clock)
  const c = clock.current
  const x = valueAt(keys, t, lerp)
  const at = keyAt(keys, t)
  return (
    <>
      <div className="kf-stage">
        <div className="kf-box" style={{ left: `calc(${x * 100}% - ${x * 2}em)` }} />
      </div>
      <p className="kf-buttons">
        <button type="button" onClick={() => c && (c.paused ? c.play() : c.pause())}>{c?.paused === false ? 'Pause' : 'Play'}</button>
        {at >= 0
          ? <button type="button" disabled={keys.length <= 2} onClick={() => setKeys(removeKey(keys, at))}>Remove this keyframe</button>
          : <button type="button" onClick={() => setKeys(setKey(keys, t, x))}>Keyframe here</button>}
        <span className="kf-t">{t.toFixed(2)}s · x = {x.toFixed(3)}</span>
      </p>
    </>
  )
}

export function Keyframes() {
  const [keys, setKeys] = useState<Key<number>[]>([
    { t: 1, value: 0.1, ease: 'smooth' },
    { t: 4, value: 0.9, ease: 'out' },
    { t: 7, value: 0.3, ease: 'hold' },
    { t: 8.5, value: 0.6, ease: 'linear' },
  ])
  const [range, setRange] = useState({ start: 0.5, end: 9.5 })
  const bounds = useRef(range)
  bounds.current = range
  const clock = useRef<Clock>(null)
  clock.current ??= new DemoClock(() => [bounds.current.start, bounds.current.end])
  return (
    <section>
      <p>
        A number track with four keyframes, on a clock with no media behind it. The line under the timeline is the track's
        value; the box follows it. Press or drag the timeline to scrub, drag the trim handles (or focus one and use the arrow
        keys: a frame, or a second with Shift), and press a diamond to go to its keyframe. The tinted segment is the one
        the ease buttons edit.
      </p>
      <Timeline
        clock={clock}
        duration={DURATION}
        strip={<Sparkline keys={keys} />}
        start={range.start}
        end={range.end}
        onTrim={(start, end) => setRange({ start, end })}
        marks={keys.map(k => k.t)}
      />
      <EasePicker clock={clock} keys={keys} onChange={setKeys} Tip={Tooltip} />
      <Stage clock={clock} keys={keys} setKeys={setKeys} />
    </section>
  )
}
