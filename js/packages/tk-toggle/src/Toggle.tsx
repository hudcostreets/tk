import { useId, type ComponentType, type FieldsetHTMLAttributes, type ReactElement, type ReactNode } from 'react'
import type { Show } from './show.js'

export interface ToggleOption<V extends string> {
  value: V
  /** The option's name: shown as text, and otherwise naming its icon, for screen readers and in its tip. */
  label: ReactNode
  /** Shown instead of `label` while the toggle shows icons. */
  icon?: ReactNode | undefined
  /** The option's tip. Default: `label`, while the icon shows. */
  tip?: ReactNode | undefined
  /** Shown, but can't be picked. It still takes focus (`aria-disabled`, not `disabled`), so that keyboard users reach
   *  its `tip`, which can say why. */
  disabled?: boolean | undefined
}

/** A tooltip component, such as `tk-tooltip`'s `Tooltip`. */
export interface TipProps {
  content: ReactNode
  children: ReactElement
}

export interface ToggleProps<V extends string> extends Omit<FieldsetHTMLAttributes<HTMLFieldSetElement>, 'onChange'> {
  options: readonly ToggleOption<V>[]
  value: V
  onChange: (value: V) => void
  /** The group's name, shown before the options (or above them: `--tk-tg-direction: column`). Without one, give the
   *  group an `aria-label`. */
  legend?: ReactNode | undefined
  /** Icons (for options that have one) or text. Default: `'icons'`. */
  show?: Show | undefined
  /** Shows each option's tip. Without it, a tip that's a string becomes the option's `title`. */
  Tip?: ComponentType<TipProps> | undefined
  /** Joined buttons, or the browser's own radio buttons in a row. Default: `'buttons'`. */
  look?: 'buttons' | 'dots' | undefined
  /** The radios' `name`. Default: one of React's `useId`s. */
  name?: string | undefined
}

const empty = (node: ReactNode) => node === undefined || node === null || node === false || node === ''

/** A row of options, exactly one on: a `<fieldset>` of native radios, so arrow keys, a single tab stop and "2 of 3,
 *  selected" in screen readers come from the browser. */
export function Toggle<V extends string>({
  options, value, onChange, legend, show = 'icons', Tip, look = 'buttons', name, className, ...rest
}: ToggleProps<V>) {
  const id = useId()
  const group = name ?? id
  return (
    <fieldset {...rest} className={className ? `tk-tg ${className}` : 'tk-tg'} data-look={look}>
      {!empty(legend) && <legend className="tk-tg-legend">{legend}</legend>}
      <div className="tk-tg-options">
        {options.map(o => {
          const icon = show === 'icons' && !empty(o.icon)
          const tip = o.tip ?? (icon ? o.label : undefined)
          const tipped = !empty(tip)
          const label = (
            <label
              key={o.value}
              className="tk-tg-option"
              data-icon={icon || undefined}
              title={tipped && !Tip && typeof tip === 'string' ? tip : undefined}
            >
              <input
                type="radio"
                name={group}
                value={o.value}
                checked={o.value === value}
                aria-disabled={o.disabled || undefined}
                onChange={() => { if (!o.disabled) onChange(o.value) }}
              />
              {icon
                ? <>
                  <span className="tk-tg-icon" aria-hidden>{o.icon}</span>
                  <span className="tk-tg-sr">{o.label}</span>
                </>
                : o.label}
            </label>
          )
          return tipped && Tip ? <Tip key={o.value} content={tip}>{label}</Tip> : label
        })}
      </div>
    </fieldset>
  )
}
