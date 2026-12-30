import type { ComponentType, ReactElement, RefObject } from 'react'
import { Toggle, type TipProps, type ToggleOption } from 'tk-toggle'

import { usePlayhead, type Clock } from './clock.js'
import { EASES, formatTime, segmentAt, setEase, type EaseName, type Key } from './core.js'

/** Each ease's name and tip. */
export const EASE_LABELS: Readonly<Record<EaseName, { label: string, tip: string }>> = {
  linear: { label: 'Linear', tip: 'Constant speed' },
  smooth: { label: 'Smooth', tip: 'S-curve: eases out of one keyframe and into the next' },
  in: { label: 'In', tip: 'Starts slow, ends fast' },
  out: { label: 'Out', tip: 'Starts fast, ends slow' },
  hold: { label: 'Hold', tip: 'No motion: holds this keyframe, then cuts to the next' },
}

export interface EasePickerProps<V> {
  /** The clock a `Timeline` follows: the picker edits the segment its playhead is in */
  clock: RefObject<Clock | null>
  keys: readonly Key<V>[]
  onChange: (keys: Key<V>[]) => void
  /** The eases offered, in order: all five by default */
  eases?: readonly EaseName[] | undefined
  /** Times as the site writes them: `m:ss.cc` by default */
  format?: ((t: number) => string) | undefined
  /** A tooltip component, e.g. `tk-tooltip`'s `Tooltip`: without it, `title`s */
  Tip?: ComponentType<TipProps> | undefined
  /** The group's name, for screen readers: "Ease" by default */
  label?: string | undefined
  className?: string | undefined
}

/**
 * One button per ease, for the segment the playhead is in (at a keyframe, the one leaving it), and with three or more
 * keyframes, that segment's times. Nothing with fewer than two. It re-renders every frame the playhead moves.
 */
export function EasePicker<V>({
  clock, keys, onChange, eases = EASES, format = formatTime, Tip, label = 'Ease', className,
}: EasePickerProps<V>): ReactElement | null {
  const i = segmentAt(keys.map(k => k.t), usePlayhead(clock, keys.length > 1))
  if (i < 0) return null
  const ease = keys[i]!.ease
  const options: ToggleOption<EaseName>[] = eases.map(e => ({ value: e, ...EASE_LABELS[e] }))
  const spanTip = 'The ease of this segment, between two keyframes (tinted on the timeline). Move the playhead to set another\'s.'
  const span = (
    <span className="tk-kf-span" {...Tip ? {} : { title: spanTip }}>
      {format(keys[i]!.t)}–{format(keys[i + 1]!.t)}
    </span>
  )
  return (
    <div className={['tk-kf-ease', className].filter(Boolean).join(' ')}>
      <Toggle
        options={options}
        value={typeof ease === 'string' ? ease : null}
        onChange={e => onChange(setEase(keys, i, e))}
        aria-label={label}
        {...Tip ? { Tip } : {}}
      />
      {keys.length > 2 && (Tip ? <Tip content={spanTip}>{span}</Tip> : span)}
    </div>
  )
}
