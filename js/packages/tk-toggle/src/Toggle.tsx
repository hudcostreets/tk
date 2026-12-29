import {
  forwardRef, useId, type ComponentType, type FieldsetHTMLAttributes, type InputHTMLAttributes, type LabelHTMLAttributes,
  type ReactElement, type ReactNode,
} from 'react'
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
  /** A class for this option's `<label>`, which also has `data-value`. */
  className?: string | undefined
}

/** A tooltip component, such as `tk-tooltip`'s `Tooltip`. */
export interface TipProps {
  content: ReactNode
  children: ReactElement
}

export interface ToggleProps<V extends string> extends Omit<FieldsetHTMLAttributes<HTMLFieldSetElement>, 'onChange'> {
  options: readonly ToggleOption<V>[]
  /** The option that's on. `null`, or a value no option has, leaves none on: e.g. a range picked by hand, which no
   *  preset matches. */
  value: V | null
  onChange: (value: V) => void
  /** The group's name, shown before the options (or above them: `--tk-tg-direction: column`). Without one, give the
   *  group an `aria-label`. */
  legend?: ReactNode | undefined
  /** Icons (for options that have one) or text. Default: `'icons'`. */
  show?: Show | undefined
  /** Shows each option's tip. Without it, a tip that's a string becomes the option's `title`. */
  Tip?: ComponentType<TipProps> | undefined
  /** Joined buttons, separate pills, or the browser's own radio buttons. Default: `'buttons'`. */
  look?: 'buttons' | 'pills' | 'dots' | undefined
  /** The radios' `name`. Default: one of React's `useId`s. */
  name?: string | undefined
}

export const empty = (node: ReactNode) => node === undefined || node === null || node === false || node === ''

/** An option's face: its icon, naming it for screen readers, or its label. */
export function Face({ icon, label }: { icon: ReactNode, label: ReactNode }) {
  return icon === undefined
    ? <>{label}</>
    : <>
      <span className="tk-tg-icon" aria-hidden>{icon}</span>
      <span className="tk-tg-sr">{label}</span>
    </>
}

interface OptionProps extends LabelHTMLAttributes<HTMLLabelElement> {
  input: InputHTMLAttributes<HTMLInputElement>
}

/** An option's `<label>`, with its radio first. A `Tip` adds its props here, as to any child it wraps; its
 *  `aria-describedby` goes on the radio, which a screen reader announces, rather than on the label. The styles find the
 *  radio by its class, not as any `:checked` or `:disabled` inside the label. */
const Option = forwardRef<HTMLLabelElement, OptionProps>(function Option({ input, children, 'aria-describedby': describedBy, ...label }, ref) {
  return (
    <label ref={ref} {...label}>
      <input {...input} className="tk-tg-radio" aria-describedby={describedBy} />
      {children}
    </label>
  )
})

/** A row of options, at most one on: a `<fieldset>` of native radios, so arrow keys, a single tab stop and "2 of 3,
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
            <Option
              key={o.value}
              className={o.className ? `tk-tg-option ${o.className}` : 'tk-tg-option'}
              data-value={o.value}
              data-icon={icon || undefined}
              title={tipped && !Tip && typeof tip === 'string' ? tip : undefined}
              input={{
                type: 'radio',
                name: group,
                value: o.value,
                checked: o.value === value,
                'aria-disabled': o.disabled || undefined,
                onChange: () => { if (!o.disabled) onChange(o.value) },
              }}
            >
              <Face icon={icon ? o.icon : undefined} label={o.label} />
            </Option>
          )
          return tipped && Tip ? <Tip key={o.value} content={tip}>{label}</Tip> : label
        })}
      </div>
    </fieldset>
  )
}
