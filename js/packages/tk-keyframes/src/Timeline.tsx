import {
  useEffect, useRef, type KeyboardEvent, type PointerEvent, type ReactElement, type ReactNode, type RefObject,
} from 'react'

import type { Clock } from './clock.js'
import { formatTime, segmentAt } from './core.js'

const { max, min } = Math

export interface TimelineProps {
  /** What the timeline plays and seeks: a `<video>`, or anything with its `currentTime`, `paused`, `pause()` and
   *  `play()` */
  clock: RefObject<Clock | null>
  /** Seconds */
  duration: number
  /** Drawn under the track, filling it: thumbnails, a spectrogram, a sparkline */
  strip?: ReactNode | undefined
  /** A trim range, with a handle at each end: give both and `onTrim`, or none */
  start?: number | undefined
  end?: number | undefined
  onTrim?: ((start: number, end: number) => void) | undefined
  /** The shortest trim, in seconds: 0.1 by default */
  minLength?: number | undefined
  /** Keyframe times, in order: diamonds that move the playhead there. With three or more, the segment the playhead is
   *  in is tinted, which is the one an `EasePicker` edits. */
  marks?: readonly number[] | undefined
  /** Frames per second: a trim handle's arrow keys move it a frame, and a second with Shift. 30 by default */
  fps?: number | undefined
  /** Times as the site writes them: `m:ss.cc` by default */
  format?: ((t: number) => string) | undefined
  /** The track's name, for screen readers: "Timeline" by default */
  label?: string | undefined
  className?: string | undefined
}

type Drag = 'start' | 'end' | 'scrub'

/**
 * A track over time: a playhead that follows the clock, a strip under it, an optional trim range, and keyframe marks.
 * A press on the track pauses and seeks, and a drag scrubs; on release, playback resumes if it was playing. A trim
 * handle drags (or moves by keys) with the playhead on it, which goes back to the range's start on release.
 */
export function Timeline({
  clock, duration, strip, start, end, onTrim, minLength = 0.1, marks = [], fps = 30, format = formatTime,
  label = 'Timeline', className,
}: TimelineProps): ReactElement {
  const trim = onTrim !== undefined && start !== undefined && end !== undefined
  const range = { start: start ?? 0, end: end ?? duration }
  const track = useRef<HTMLDivElement>(null)
  const playhead = useRef<HTMLDivElement>(null)
  const segment = useRef<HTMLDivElement>(null)
  // What the frame loop and a drag read: the latest props, and the range as of the last edit (which may not have
  // rendered yet)
  const latest = useRef({ marks, duration, range })
  useEffect(() => {
    latest.current = { marks, duration, range: { ...range } }
  })
  const drag = useRef<{ kind: Drag, wasPlaying: boolean } | null>(null)

  // The playhead and the tint follow the clock every frame by setting their style, so playback doesn't re-render React
  useEffect(() => {
    let raf = 0
    const tick = () => {
      const c = clock.current
      if (c) {
        const { marks, duration } = latest.current
        const t = c.currentTime
        if (playhead.current) playhead.current.style.left = pct(t, duration)
        const seg = segment.current
        const i = segmentAt(marks, t)
        if (seg && i >= 0) {
          seg.style.left = pct(marks[i]!, duration)
          seg.style.width = pct(marks[i + 1]! - marks[i]!, duration)
        }
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [clock])

  const timeAt = (x: number) => {
    const box = track.current!.getBoundingClientRect()
    return max(0, min(duration, box.width ? ((x - box.left) / box.width) * duration : 0))
  }
  /** Move a trim end, or the playhead, to `t`: a trim end takes the playhead with it */
  function apply(kind: Drag, t: number) {
    const c = clock.current
    if (kind === 'scrub') {
      if (c) c.currentTime = t
      return
    }
    const r = latest.current.range
    if (kind === 'start') r.start = max(0, min(t, r.end - minLength))
    else r.end = min(duration, max(t, r.start + minLength))
    onTrim?.(r.start, r.end)
    if (c) c.currentTime = r[kind]
  }
  function down(kind: Drag, e: PointerEvent<HTMLElement>) {
    e.stopPropagation()
    // No text selection or focus change from the press; a trim handle takes focus itself, so its keys work next
    e.preventDefault()
    if (kind !== 'scrub') e.currentTarget.focus()
    const c = clock.current
    drag.current = { kind, wasPlaying: c ? !c.paused : false }
    c?.pause()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    apply(kind, timeAt(e.clientX))
  }
  function move(e: PointerEvent<HTMLElement>) {
    if (drag.current) apply(drag.current.kind, timeAt(e.clientX))
  }
  function up() {
    const d = drag.current
    drag.current = null
    const c = clock.current
    if (!d || !c) return
    if (d.kind !== 'scrub') c.currentTime = latest.current.range.start
    if (d.wasPlaying) void c.play()
  }
  /** A trim handle's keys: a frame per arrow, a second with Shift; Home and End to the furthest it can go */
  function onHandleKey(kind: 'start' | 'end', e: KeyboardEvent<HTMLElement>) {
    const by = e.shiftKey ? 1 : 1 / fps
    const at = latest.current.range[kind]
    const to = ({
      ArrowLeft: at - by, ArrowDown: at - by, ArrowRight: at + by, ArrowUp: at + by, Home: 0, End: duration,
    } as Record<string, number>)[e.key]
    if (to === undefined) return
    e.preventDefault()
    e.stopPropagation()
    apply(kind, to)
  }
  function seek(t: number) {
    const c = clock.current
    if (!c) return
    c.pause()
    c.currentTime = t
  }

  const handle = (kind: 'start' | 'end') => (
    <div
      className="tk-kf-handle"
      data-end={kind}
      role="slider"
      tabIndex={0}
      aria-label={kind === 'start' ? 'Trim start' : 'Trim end'}
      aria-valuemin={kind === 'start' ? 0 : range.start + minLength}
      aria-valuemax={kind === 'start' ? range.end - minLength : duration}
      aria-valuenow={range[kind]}
      aria-valuetext={format(range[kind])}
      style={{ left: pct(range[kind], duration) }}
      onPointerDown={e => down(kind, e)}
      onKeyDown={e => onHandleKey(kind, e)}
    />
  )
  return (
    <div className={['tk-kf', className].filter(Boolean).join(' ')}>
      <div
        ref={track}
        className="tk-kf-track"
        role="group"
        aria-label={label}
        onPointerDown={e => down('scrub', e)}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      >
        {strip !== undefined && <div className="tk-kf-strip">{strip}</div>}
        {trim && (
          <>
            <div className="tk-kf-shade" style={{ left: 0, width: pct(range.start, duration) }} />
            <div className="tk-kf-shade" style={{ left: pct(range.end, duration), right: 0 }} />
            <div className="tk-kf-range" style={{ left: pct(range.start, duration), width: pct(range.end - range.start, duration) }} />
          </>
        )}
        {marks.length > 2 && <div ref={segment} className="tk-kf-seg" />}
        <div ref={playhead} className="tk-kf-playhead" />
        {marks.map((t, i) => (
          <button
            key={i}
            type="button"
            className="tk-kf-mark"
            aria-label={`Keyframe at ${format(t)}`}
            style={{ left: pct(t, duration) }}
            onPointerDown={e => {
              e.stopPropagation()
              seek(t)
            }}
            onClick={() => seek(t)}
          />
        ))}
        {trim && handle('start')}
        {trim && handle('end')}
      </div>
      {trim && (
        <div className="tk-kf-times">
          <span>{format(range.start)}</span>
          <span className="tk-kf-length">{(range.end - range.start).toFixed(2)}s</span>
          <span>{format(range.end)}</span>
        </div>
      )}
    </div>
  )
}

const pct = (t: number, duration: number) => `${duration > 0 ? (t / duration) * 100 : 0}%`
