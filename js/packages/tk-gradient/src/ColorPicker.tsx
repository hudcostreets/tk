import {
  useEffect, useRef, useState,
  type ComponentType, type KeyboardEvent, type PointerEvent, type ReactElement, type ReactNode,
} from 'react'

import { isHex, normalHex } from './color.js'
import { fromOklch, maxChroma, oklch, type LCH } from './oklch.js'
import type { TipProps } from './GradientEditor.js'

const { abs, max, min, round } = Math

/** The chroma slider's end: sRGB's most chromatic color, magenta, is about 0.32 */
export const CHROMA_MAX = 0.33

export interface ColorPickerProps {
  /** The color, as hex */
  value: string
  /** Called with each new color, as `#rrggbb`. During a pointer drag, at most once per animation frame. */
  onChange: (hex: string) => void
  /** Called with `'start'` and `'end'` around each change: a slider's drag, a key held on it, typing in the hex field
   *  (focus to blur or Enter), or one swatch or eyedropper pick */
  onGesture?: ((phase: 'start' | 'end') => void) | undefined
  /** Colors to offer as buttons, in order */
  swatches?: readonly string[] | undefined
  /** The tooltip component for the swatches and the eyedropper, e.g. `tk-tooltip`'s `Tooltip`. Without it: `title`s. */
  Tip?: ComponentType<TipProps> | undefined
  /** The picker's name, for screen readers: "Color" */
  label?: string | undefined
  /** Called on Escape, e.g. to close the picker */
  onClose?: (() => void) | undefined
  id?: string | undefined
  className?: string | undefined
}

interface Channel {
  label: string
  /** The value's end, from 0 */
  end: number
  step: number
  /** With Shift */
  big: number
  /** Arrow keys go around (hue) */
  wraps?: boolean
  /** The value as `aria-valuenow`, and its end */
  now: (v: number) => number
  nowEnd: number
  text: (v: number) => string
}

const CHANNELS: readonly [Channel, Channel, Channel] = [
  { label: 'Lightness', end: 1, step: 0.01, big: 0.1, now: v => +(v * 100).toFixed(1), nowEnd: 100, text: v => `${round(v * 100)}%` },
  { label: 'Chroma', end: CHROMA_MAX, step: 0.005, big: 0.05, now: v => +v.toFixed(3), nowEnd: CHROMA_MAX, text: v => String(+v.toFixed(3)) },
  { label: 'Hue', end: 360, step: 1, big: 15, wraps: true, now: v => +v.toFixed(1), nowEnd: 360, text: v => `${round(v)}°` },
]

/** Samples per track */
const SAMPLES = [12, 10, 24] as const

const pct = (p: number) => `${+(p * 100).toFixed(3)}%`
const css = (stops: readonly (readonly [string, number])[]) =>
  `linear-gradient(to right, ${stops.map(([hex, p]) => `${hex} ${pct(p)}`).join(', ')})`

/** `hex` in OKLCH, keeping `hue` for a gray, which has none: raising its chroma brings that hue back */
function lchOf(hex: string, hue: number): LCH {
  const [L, C, H] = oklch(hex)
  return [L, C, C === 0 ? hue : H]
}

interface EyeDropper {
  open: () => Promise<{ sRGBHex: string }>
}
const eyeDropper = (): (new () => EyeDropper) | undefined =>
  typeof window === 'undefined' ? undefined : (window as unknown as { EyeDropper?: new () => EyeDropper }).EyeDropper

/**
 * A color picker drawn in the page, so a color previews as it's chosen on every platform (Android's native one sends
 * nothing until "Set"): OKLCH lightness, chroma and hue sliders, a hex field, swatches, and an eyedropper where the
 * browser has one. The sliders keep the chroma and hue the user set: a lightness or hue where that chroma is out of
 * sRGB's gamut gives the most there is (`fromOklch`), and moving back gives the original color again.
 */
export function ColorPicker({
  value, onChange, onGesture, swatches = [], Tip, label = 'Color', onClose, id, className,
}: ColorPickerProps): ReactElement {
  const shown = normalHex(value)
  const [lch, setLch] = useState<LCH>(() => lchOf(shown, 0))
  const latest = useRef(lch)
  latest.current = lch
  // The color the picker last sent or was given. A `value` that differs is someone else's change (an undo, another
  // stop): the sliders follow it. One that matches is the picker's own, coming back.
  const known = useRef(shown)
  const [seen, setSeen] = useState(shown)
  if (seen !== shown) {
    setSeen(shown)
    if (shown !== known.current) {
      known.current = shown
      setLch(lchOf(shown, lch[2]))
    }
  }

  const change = useRef(onChange)
  change.current = onChange
  const report = useRef(onGesture)
  report.current = onGesture
  const open = useRef(false)
  const pending = useRef<string | null>(null)
  const frame = useRef(0)
  function send(hex: string) {
    if (hex === known.current) return
    known.current = hex
    change.current(hex)
  }
  function flush() {
    if (frame.current) cancelAnimationFrame(frame.current)
    frame.current = 0
    const hex = pending.current
    pending.current = null
    if (hex !== null) send(hex)
  }
  function begin() {
    if (open.current) return
    open.current = true
    report.current?.('start')
  }
  function finish() {
    flush()
    if (!open.current) return
    open.current = false
    report.current?.('end')
  }
  useEffect(() => finish, [])
  /** A change on its own: a swatch, or the eyedropper's pick */
  function single(hex: string) {
    finish()
    setLch(lchOf(hex, latest.current[2]))
    report.current?.('start')
    send(hex)
    report.current?.('end')
  }

  /** Set channel `i`: the thumb moves at once, and the color goes out now (keys) or by the next frame (a drag, so a
   *  site that redraws slowly doesn't hold the thumb back) */
  function set(i: 0 | 1 | 2, v: number, soon: boolean) {
    const next = [...latest.current] as LCH
    next[i] = v
    latest.current = next
    setLch(next)
    const hex = fromOklch(next)
    if (!soon) {
      flush()
      send(hex)
      return
    }
    pending.current = hex
    if (!frame.current) frame.current = requestAnimationFrame(flush)
  }

  const [L, C, H] = lch
  const color = fromOklch(lch)
  const edge = maxChroma(L, H)
  const sample = (n: number, at: (t: number) => LCH) => Array.from({ length: n + 1 }, (_, k) => [fromOklch(at(k / n)), k / n] as const)
  const tracks = [
    css(sample(SAMPLES[0], t => [t, C, H])),
    css([...sample(SAMPLES[1], t => [L, t * edge, H]).map(([hex, p]) => [hex, p * edge / CHROMA_MAX] as const), [fromOklch([L, edge, H]), 1]]),
    css(sample(SAMPLES[2], t => [L, C, t * 360])),
  ]

  const [typing, setTyping] = useState<string | null>(null)
  // Its tips are all on buttons: on a mouse's hover only, so a tap on a phone doesn't leave one open
  const tip = (content: ReactNode, child: ReactElement<Record<string, unknown>>, key?: string) =>
    Tip ? <Tip key={key} content={content} mouseOnly>{child}</Tip> : child
  const offered = [...new Set(swatches.map(normalHex))]
  const Dropper = eyeDropper()

  return (
    <div
      id={id}
      className={['tk-gr-picker', className].filter(Boolean).join(' ')}
      role="group"
      aria-label={label}
      onKeyDown={e => {
        if (e.key !== 'Escape' || !onClose) return
        e.preventDefault()
        e.stopPropagation()
        finish()
        onClose()
      }}
    >
      {CHANNELS.map((ch, i) => (
        <Slider
          key={ch.label}
          channel={ch}
          value={lch[i]!}
          track={tracks[i]!}
          {...i === 1 ? { past: edge / CHROMA_MAX } : {}}
          color={color}
          onValue={(v, soon) => set(i as 0 | 1 | 2, v, soon)}
          onStart={begin}
          onEnd={finish}
        />
      ))}
      <div className="tk-gr-pk-row">
        <input
          className="tk-gr-control tk-gr-pk-hex"
          aria-label="Hex"
          spellCheck={false}
          autoComplete="off"
          maxLength={7}
          value={typing ?? color}
          aria-invalid={typing !== null && !isHex(typing) ? true : undefined}
          onFocus={() => {
            setTyping(color)
            begin()
          }}
          onChange={e => {
            const text = e.target.value
            setTyping(text)
            if (!isHex(text)) return
            begin()
            const hex = normalHex(text)
            setLch(lchOf(hex, latest.current[2]))
            flush()
            send(hex)
          }}
          onKeyDown={e => {
            if (e.key !== 'Enter') return
            finish()
            if (typing !== null && isHex(typing)) setTyping(normalHex(typing))
          }}
          onBlur={() => {
            setTyping(null)
            finish()
          }}
        />
        {Dropper && tip('Pick a color from the screen', (
          <button
            type="button"
            className="tk-gr-control tk-gr-pk-dropper"
            aria-label="Pick a color from the screen"
            {...Tip ? {} : { title: 'Pick a color from the screen' }}
            onClick={async () => {
              try {
                const { sRGBHex } = await new Dropper().open()
                if (isHex(sRGBHex)) single(normalHex(sRGBHex))
              } catch (e) {
                // Escape, or a click away: the user changed their mind
                if ((e as Error).name !== 'AbortError') throw e
              }
            }}
          >
            <svg viewBox="0 0 16 16" width="1em" height="1em" aria-hidden="true">
              <path fill="currentColor" d="M13.4 1.3a1.8 1.8 0 0 0-2.6 0L9 3.1 8.3 2.4 7.2 3.5l1 1-5.6 5.6-.5 2.6-.8.8 1.2 1.2.8-.8 2.6-.5 5.6-5.6 1 1 1.1-1.1-.7-.7 1.8-1.8a1.8 1.8 0 0 0 0-2.6l-1-1zM5.3 12.6l-1.7.3.3-1.7 5.4-5.4 1.4 1.4-5.4 5.4z" />
            </svg>
          </button>
        ))}
        {offered.length > 0 && (
          <div className="tk-gr-pk-swatches" role="group" aria-label="Swatches">
            {offered.map(hex => tip(hex, (
              <button
                key={hex}
                type="button"
                className="tk-gr-pk-swatch"
                aria-label={hex}
                {...Tip ? {} : { title: hex }}
                style={{ background: hex }}
                onClick={() => single(hex)}
              />
            ), hex))}
          </div>
        )}
      </div>
    </div>
  )
}

interface SliderProps {
  channel: Channel
  value: number
  /** The track's background */
  track: string
  /** Where, along the track, the values that can't be shown start (chroma past the gamut's edge) */
  past?: number
  /** The thumb's */
  color: string
  /** `soon`: from a drag, so the color can go out by the next frame */
  onValue: (v: number, soon: boolean) => void
  onStart: () => void
  onEnd: () => void
}

/** How far a touch moves sideways before it's a drag, not the start of a scroll (px) */
const SLOP = 4

/**
 * One OKLCH channel: drags by mouse or touch (the whole row is the target, 44px tall), and moves by arrow keys. A touch
 * changes nothing until it moves sideways or lifts as a tap, so a vertical swipe across the picker scrolls the page.
 */
function Slider({ channel: ch, value, track, past, color, onValue, onStart, onEnd }: SliderProps): ReactElement {
  const bar = useRef<HTMLDivElement>(null)
  const drag = useRef<{ id: number, x: number, started: boolean } | null>(null)
  const held = useRef<string | null>(null)
  const at = (x: number) => {
    const r = bar.current!.getBoundingClientRect()
    return min(max((x - r.left) / r.width, 0), 1) * ch.end
  }
  const startAt = (d: { started: boolean }, x: number) => {
    d.started = true
    onStart()
    onValue(at(x), true)
  }
  /** `x`: where the pointer lifted. A touch that lifts there without having moved is a tap, which sets the value there */
  const stop = (x?: number) => {
    const d = drag.current
    if (d === null) return
    drag.current = null
    if (!d.started && x === undefined) return
    if (!d.started) startAt(d, x!)
    onEnd()
  }
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]
    let v: number
    if (by !== undefined) {
      v = value + by * (e.shiftKey ? ch.big : ch.step)
      v = ch.wraps ? (v % ch.end + ch.end) % ch.end : min(max(v, 0), ch.end)
    } else if (e.key === 'Home') v = 0
    else if (e.key === 'End') v = ch.end
    else return
    // A slider's keys are its own: they don't reach the page's shortcuts (jc-taxes pans its map by arrows)
    e.preventDefault()
    e.stopPropagation()
    if (held.current === null) {
      held.current = e.key
      onStart()
    }
    onValue(v, false)
  }
  const release = () => {
    if (held.current === null) return
    held.current = null
    onEnd()
  }
  return (
    <div className="tk-gr-pk-channel">
      <span className="tk-gr-pk-label" aria-hidden="true">{ch.label}</span>
      <div
        className="tk-gr-pk-slider"
        role="slider"
        tabIndex={0}
        aria-label={ch.label}
        aria-valuemin={0}
        aria-valuemax={ch.nowEnd}
        aria-valuenow={ch.now(value)}
        aria-valuetext={ch.text(value)}
        onPointerDown={e => {
          if (e.button !== 0) return
          // No text selection; focus goes to the slider, so its keys work next
          e.preventDefault()
          e.currentTarget.focus()
          e.currentTarget.setPointerCapture?.(e.pointerId)
          const d = { id: e.pointerId, x: e.clientX, started: false }
          drag.current = d
          if (e.pointerType !== 'touch') startAt(d, e.clientX)
        }}
        onPointerMove={(e: PointerEvent<HTMLDivElement>) => {
          const d = drag.current
          if (d?.id !== e.pointerId) return
          if (d.started) onValue(at(e.clientX), true)
          else if (abs(e.clientX - d.x) > SLOP) startAt(d, e.clientX)
        }}
        onPointerUp={e => { if (drag.current?.id === e.pointerId) stop(e.clientX) }}
        onPointerCancel={() => stop()}
        onLostPointerCapture={() => stop()}
        onKeyDown={onKeyDown}
        onKeyUp={e => { if (e.key === held.current) release() }}
        onBlur={release}
      >
        <div ref={bar} className="tk-gr-pk-track" style={{ background: track }}>
          {past !== undefined && past < 1 && <div className="tk-gr-pk-past" style={{ left: pct(past) }} />}
          <div className="tk-gr-pk-thumb" style={{ left: pct(value / ch.end), background: color }} />
        </div>
      </div>
    </div>
  )
}
