import {
  useEffect, useRef, useState,
  type ComponentType, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactElement, type ReactNode,
} from 'react'

import {
  PRESETS, SCALES, SPACES, colorAt, contrast, cssGradient, normalHex, position, presetOf, resolve, reversed, sameRamp,
  sorted, valueAt, type Domain, type Gradient, type Presets, type Ramp, type Scale, type Space, type Stop,
} from './core.js'

const { floor, log10, max, min, round } = Math

/** A tooltip component's props, as `tk-tooltip`'s `Tooltip` takes them (and `tk-toggle`'s `Tip`). */
export interface TipProps {
  content: ReactNode
  children: ReactNode
}

/** A value to tick under the bar, e.g. a year, with an optional label. */
export interface Mark {
  value: number
  label?: ReactNode
}

/** A color the ramp should stand out from, e.g. the plot's background, with the least contrast ratio it needs. */
export interface Floor {
  name: string
  color: string
  ratio: number
}

export interface GradientEditorProps {
  /** The ramp: a gradient, or a preset's name. An edit to a preset's stops makes it a gradient. */
  value: Ramp
  onChange: (ramp: Ramp) => void
  /** Presets to pick from, in a select: `PRESETS` (viridis, inferno, …), the site's own, or both. Their stops are
   *  fractions of the bar. Without it, no select shows, and a `value` may name only one of `PRESETS`. */
  presets?: Presets | undefined
  /** Which of a themed preset's gradients to show: dark's by default */
  dark?: boolean | undefined
  /** The values at the bar's ends: `[0, 1]` by default */
  domain?: Domain | undefined
  scale?: Scale | undefined
  /** Show a select of scales, which calls this */
  onScale?: ((scale: Scale) => void) | undefined
  /** Show a select of spaces to mix in */
  spaces?: boolean | undefined
  /** Show a button that reverses the ramp */
  reverse?: boolean | undefined
  /** The default: a reset button shows while the ramp differs from it */
  initial?: Ramp | undefined
  /** Ticks under the bar, labeled or not: in place of the labels at its ends */
  marks?: readonly Mark[] | undefined
  /** Values as the site writes them: the domain's ends, and the selected stop's */
  format?: ((v: number) => string) | undefined
  /** Values snap to multiples of this from the domain's low end: by default a thousandth of the domain, down to a power
   *  of 10. Arrow keys move a stop 1% of the bar, Shift+arrows 10%, and at least a step. */
  step?: number | undefined
  /** Colors the ramp should stand out from: a mark (or, without marks, a stop) whose color is below a ratio gets a
   *  warning */
  floor?: readonly Floor[] | undefined
  /** A tooltip component, e.g. `tk-tooltip`'s `Tooltip`: without it, `title`s */
  Tip?: ComponentType<TipProps> | undefined
  /** The bar's name, for screen readers: "Color ramp" by default */
  label?: string | undefined
  className?: string | undefined
}

const pct = (p: number) => `${+(p * 100).toFixed(3)}%`

/** Digits after the point in `step`. */
function decimals(step: number): number {
  const s = String(step)
  const e = s.match(/e-(\d+)$/)
  if (e) return +e[1]!
  return s.includes('.') ? s.split('.')[1]!.length : 0
}

/** A contrast ratio to two places, rounded down, so a warning never shows one at its floor (2.47, not 2.5). */
const ratio = (r: number) => (floor(r * 100) / 100).toFixed(2)

/** A stop's warning: the color its color is closest to, if under that color's floor. */
function lowContrast(color: string, floors: readonly Floor[]): { floor: Floor, ratio: number } | undefined {
  let worst: { floor: Floor, ratio: number } | undefined
  for (const f of floors) {
    const ratio = contrast(color, f.color)
    if (ratio < f.ratio && (!worst || ratio / f.ratio < worst.ratio / worst.floor.ratio)) worst = { floor: f, ratio }
  }
  return worst
}

/** A number input that can be cleared and retyped: it shows what's typed while focused, and the value otherwise. One
 *  element for whichever stop is selected (selecting another moves focus, which drops what was typed), so typing a
 *  value past a neighbor, which moves the stop to another index, keeps focus. */
function NumberField({ value, onValue, step, domain: [lo, hi], label }: {
  value: number, onValue: (v: number) => void, step: number, domain: Domain, label: string,
}) {
  const [text, setText] = useState<string | null>(null)
  const shown = text ?? String(+value.toFixed(decimals(step)))
  return (
    <input
      type="number"
      className="tk-gr-control"
      aria-label={label}
      value={shown}
      step={step}
      min={lo}
      max={hi}
      onFocus={() => setText(shown)}
      onBlur={() => setText(null)}
      onChange={e => {
        setText(e.target.value)
        const v = e.target.valueAsNumber
        if (Number.isFinite(v)) onValue(min(max(v, lo), hi))
      }}
    />
  )
}

/**
 * A control for a color ramp: the bar, its stops as handles, and the selected stop's color and value. Handles drag by
 * mouse or touch, and move by arrow keys; a click or tap on the bar adds a stop in the color already there. The site
 * turns on a select of presets, a reverse button, a select of spaces, a select of scales, and a reset.
 */
export function GradientEditor({
  value, onChange, presets: sitePresets, dark = true, domain = [0, 1], scale = 'linear', onScale, spaces = false,
  reverse = false, initial, marks, format, step: given, floor: floors = [], Tip, label = 'Color ramp', className,
}: GradientEditorProps): ReactElement {
  const along = { domain, scale }
  const [lo, hi] = domain
  const step = given ?? 10 ** floor(log10((hi - lo) / 1000 || 1))
  const fmt = format ?? ((v: number) => String(+v.toFixed(decimals(step))))
  const presets = sitePresets ?? PRESETS
  const g = resolve(value, presets, { dark, ...along })
  const stops = sorted(g)
  const named = typeof value === 'string' ? presetOf(value, presets) : undefined

  const [selected, setSelected] = useState<number | null>(null)
  const bar = useRef<HTMLDivElement>(null)
  const handles = useRef<(HTMLElement | null)[]>([])
  const dragging = useRef<number | null>(null)
  // The stops as of the last edit: pointer moves can come faster than renders, and the next must see the last's result
  const latest = useRef(stops)
  latest.current = stops
  // After a stop moves past a neighbor, or one is added or removed, focus goes to its handle
  const refocus = useRef<number | null>(null)
  useEffect(() => {
    if (refocus.current === null) return
    handles.current[refocus.current]?.focus()
    refocus.current = null
  })
  const current = selected !== null && selected < stops.length ? selected : null

  const snap = (v: number) => +(lo + round((min(max(v, lo), hi) - lo) / step) * step).toFixed(decimals(step))
  const valueAtX = (x: number) => {
    const box = bar.current!.getBoundingClientRect()
    return snap(valueAt(box.width ? (x - box.left) / box.width : 0, along))
  }

  /** Replace or add (`i` = `null`) a stop, and select it where it lands. */
  function put(i: number | null, stop: Stop): number {
    const base = latest.current
    const next = i === null ? [...base, stop] : base.map((s, j) => j === i ? stop : s)
    const ordered = sorted({ stops: next })
    latest.current = ordered
    const at = ordered.indexOf(stop)
    onChange({ stops: ordered, ...g.space ? { space: g.space } : {} })
    setSelected(at)
    return at
  }
  /** Remove a stop, and select and focus its neighbor (the one before it, at the end). */
  function remove(i: number) {
    if (stops.length <= 2) return
    onChange({ ...g, stops: stops.filter((_, j) => j !== i) })
    const next = min(i, stops.length - 2)
    setSelected(next)
    refocus.current = next
  }
  /** Add a stop in the widest gap along the bar, in the color already there. */
  function add() {
    const at = stops.map(([v]) => position(v, along))
    const ends = [0, ...at, 1]
    let gap = 0
    for (let k = 1; k < ends.length; k++) if (ends[k]! - ends[k - 1]! > ends[gap + 1]! - ends[gap]!) gap = k - 1
    const v = snap(valueAt((ends[gap]! + ends[gap + 1]!) / 2, along))
    refocus.current = put(null, [v, colorAt(g, v, along)])
  }

  /** `child` with a tip, if the site gave a `Tip` (the child has a `title` otherwise). `key`: in a list */
  const tip = (content: ReactNode, child: ReactElement<Record<string, unknown>>, key?: number) =>
    Tip ? <Tip key={key} content={content}>{child}</Tip> : child

  function onBarClick(e: MouseEvent<HTMLDivElement>) {
    if (e.target !== e.currentTarget) return
    const v = valueAtX(e.clientX)
    refocus.current = put(null, [v, colorAt(g, v, along)])
  }
  function onHandleDown(i: number, e: PointerEvent<HTMLElement>) {
    e.currentTarget.setPointerCapture?.(e.pointerId)
    dragging.current = i
    setSelected(i)
  }
  function onHandleMove(e: PointerEvent<HTMLElement>) {
    const i = dragging.current
    if (i === null) return
    const v = valueAtX(e.clientX)
    const [was, c] = latest.current[i]!
    if (v === was) return
    const at = put(i, [v, c])
    // Past a neighbor, the stop has another handle: focus follows it, as the keys' does (the capture stays put)
    if (at !== i) refocus.current = at
    dragging.current = at
  }
  function onHandleUp() {
    dragging.current = null
  }
  /** A slider's keys are its own: they don't reach the page's shortcuts (jc-taxes pans its map by arrows) */
  function onHandleKey(i: number, e: KeyboardEvent<HTMLElement>) {
    const [v, c] = stops[i]!
    const by = e.shiftKey ? 0.1 : 0.01
    const p = position(v, along)
    const to = ({
      ArrowLeft: p - by, ArrowDown: p - by, ArrowRight: p + by, ArrowUp: p + by, Home: 0, End: 1,
    } as Record<string, number>)[e.key]
    if (to !== undefined) {
      e.preventDefault()
      e.stopPropagation()
      // At least a step, where a share of the bar is less (15 years at whole years: 1% is 0.15)
      let next = snap(valueAt(to, along))
      if (next === v && to !== p) next = snap(v + (to > p ? step : -step))
      refocus.current = put(i, [next, c])
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      e.stopPropagation()
      remove(i)
    }
  }

  /** A mark at an end of the bar: its label sits inside the bar's width, rather than centered on the end */
  const end = (v: number) => {
    const p = position(v, along)
    return p <= 0 ? 'start' : p >= 1 ? 'end' : undefined
  }

  // Warnings: on the marks, or without them on the stops. Neighbors under the same floor share one ⚠, so dense marks
  // (a year each) don't crowd the labels
  const checked = [...marks ?? stops.map(([v]) => ({ value: v }))].sort((a, b) => a.value - b.value).map(m => {
    const color = colorAt(g, m.value, along)
    return { ...m, color, low: lowContrast(color, floors) }
  })
  type Checked = (typeof checked)[number]
  const runs: Checked[][] = []
  checked.forEach((m, k) => {
    if (!m.low) return
    if (checked[k - 1]?.low?.floor === m.low.floor) runs.at(-1)!.push(m)
    else runs.push([m])
  })
  const against = (f: Floor) => `${f.name} (${normalHex(f.color)})`
  function warning(run: Checked[]): string {
    const worst = run.reduce((a, b) => b.low!.ratio < a.low!.ratio ? b : a)
    const { floor: f, ratio: r } = worst.low!
    return run.length === 1
      ? `${fmt(worst.value)} (${worst.color}) is ${ratio(r)}:1 against ${against(f)}, under ${f.ratio}:1`
      : `${fmt(run[0]!.value)}–${fmt(run.at(-1)!.value)} are under ${f.ratio}:1 against ${against(f)}: ${ratio(r)}:1 at worst, ${fmt(worst.value)} (${worst.color})`
  }

  const showPresets = Object.keys(sitePresets ?? {}).length > 0
  const reset = initial !== undefined && !sameRamp(value, initial)
  const stop = current === null ? undefined : stops[current]
  return (
    <div className={['tk-gr', className].filter(Boolean).join(' ')}>
      <div className="tk-gr-controls">
        {showPresets && (
          <label>
            <span>Preset</span>
            <select className="tk-gr-control" value={named?.name ?? ''} onChange={e => { setSelected(null); onChange(e.target.value) }}>
              {!named && <option value="" disabled>Custom</option>}
              {Object.keys(presets).map(name => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
        )}
        {reverse && tip('Reverse the ramp', (
          <button
            type="button"
            className="tk-gr-control"
            aria-label="Reverse"
            {...Tip ? {} : { title: 'Reverse the ramp' }}
            onClick={() => {
              setSelected(s => s === null ? null : stops.length - 1 - s)
              onChange(named ? (named.reversed ? named.name : `${named.name}_r`) : reversed(g, along))
            }}
          >⇄</button>
        ))}
        {spaces && (
          <label>
            <span>Mix in</span>
            <select className="tk-gr-control" value={g.space ?? 'oklab'} onChange={e => onChange({ stops, space: e.target.value as Space })}>
              {SPACES.map(s => <option key={s} value={s}>{s === 'rgb' ? 'sRGB' : s === 'oklab' ? 'OKLab' : 'OKLCH'}</option>)}
            </select>
          </label>
        )}
        {onScale && (
          <label>
            <span>Scale</span>
            <select className="tk-gr-control" value={scale} onChange={e => onScale(e.target.value as Scale)}>
              {SCALES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
        )}
        {tip('Add a stop', <button type="button" className="tk-gr-control" aria-label="Add a stop" {...Tip ? {} : { title: 'Add a stop' }} onClick={add}>+</button>)}
        {reset && tip('Back to the default', (
          <button type="button" className="tk-gr-control" aria-label="Reset" {...Tip ? {} : { title: 'Back to the default' }} onClick={() => onChange(initial)}>↺</button>
        ))}
      </div>

      <div ref={bar} className="tk-gr-bar" role="group" aria-label={label} style={{ background: cssGradient(g, along) }} onClick={onBarClick}>
        {stops.map(([v, c], i) => tip(fmt(v), (
          <span
            key={i}
            ref={el => { handles.current[i] = el }}
            className="tk-gr-handle"
            role="slider"
            tabIndex={0}
            aria-label={`Stop ${i + 1} of ${stops.length}, ${normalHex(c)}`}
            aria-valuemin={lo}
            aria-valuemax={hi}
            aria-valuenow={v}
            aria-valuetext={fmt(v)}
            {...Tip ? {} : { title: fmt(v) }}
            {...i === current ? { 'data-selected': '' } : {}}
            style={{ left: pct(position(v, along)), background: normalHex(c) }}
            onPointerDown={e => onHandleDown(i, e)}
            onPointerMove={onHandleMove}
            onPointerUp={onHandleUp}
            onPointerCancel={onHandleUp}
            onClick={e => e.stopPropagation()}
            onFocus={() => setSelected(i)}
            onKeyDown={e => onHandleKey(i, e)}
          />
        ), i))}
      </div>

      {marks?.length ? (
        <div className="tk-gr-marks">
          {checked.map((m, k) => (
            <span
              key={k}
              className="tk-gr-mark"
              {...m.low ? { 'data-low-contrast': '' } : {}}
              {...end(m.value) ? { 'data-end': end(m.value) } : {}}
              style={{ left: pct(position(m.value, along)) }}
            >
              {'label' in m ? m.label : null}
            </span>
          ))}
        </div>
      ) : null}

      {floors.length > 0 && (
        <div className="tk-gr-warnings">
          {runs.map((run, k) => {
            const [p0, p1] = [position(run[0]!.value, along), position(run.at(-1)!.value, along)]
            const text = warning(run)
            const at = p1 <= 0 ? 'start' : p0 >= 1 ? 'end' : undefined
            return (
              <span key={k} className="tk-gr-warn-run" {...at ? { 'data-end': at } : {}} style={{ left: pct(p0), width: pct(p1 - p0) }}>
                {tip(text, <span className="tk-gr-warn" role="img" aria-label={text} {...Tip ? {} : { title: text }}>⚠</span>)}
              </span>
            )
          })}
        </div>
      )}

      {!marks?.length && (
        <div className="tk-gr-ends">
          <span>{fmt(lo)}</span>
          <span>{fmt(hi)}</span>
        </div>
      )}

      {stop && current !== null && (
        <div className="tk-gr-stop">
          <input type="color" aria-label="Stop color" value={normalHex(stop[1])} onChange={e => put(current, [stop[0], e.target.value])} />
          <NumberField
            label="Stop value"
            value={stop[0]}
            onValue={v => put(current, [snap(v), stop[1]])}
            step={step}
            domain={domain}
          />
          {format && format(stop[0]) !== String(stop[0]) && <span className="tk-gr-stop-value">{format(stop[0])}</span>}
          {tip('Remove this stop', (
            <button
              type="button"
              className="tk-gr-control"
              aria-label="Remove this stop"
              {...Tip ? {} : { title: 'Remove this stop' }}
              disabled={stops.length <= 2}
              onClick={() => remove(current)}
            >×</button>
          ))}
        </div>
      )}
    </div>
  )
}
