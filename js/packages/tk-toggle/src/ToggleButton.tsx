import type { ButtonHTMLAttributes, ComponentType, ReactNode } from 'react'
import type { Show } from './show.js'
import { Face, empty, type TipProps } from './Toggle.js'

export interface ToggleButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onChange' | 'value' | 'disabled'> {
  /** On or off. */
  pressed: boolean
  onChange: (pressed: boolean) => void
  /** Its name: shown as text, and otherwise naming its icon, for screen readers and in its tip. */
  label: ReactNode
  /** Shown instead of `label` while the button shows icons. */
  icon?: ReactNode | undefined
  /** Icons (when it has one) or text. Default: `'icons'`. */
  show?: Show | undefined
  /** Its tip. Default: `label`, while the icon shows. */
  tip?: ReactNode | undefined
  /** Shows the tip. Without it, a tip that's a string becomes the button's `title`. */
  Tip?: ComponentType<TipProps> | undefined
  /** Shown, but can't be pressed. It still takes focus (`aria-disabled`), so keyboard users reach its `tip`, which can
   *  say why. */
  disabled?: boolean | undefined
}

/** One on/off button (`aria-pressed`), drawn like one of `Toggle`'s joined buttons: for "Notes", "Annotations", ▶. */
export function ToggleButton({
  pressed, onChange, label, icon, show = 'icons', tip, Tip, disabled, className, onClick, ...rest
}: ToggleButtonProps) {
  const iconic = show === 'icons' && !empty(icon)
  const shown = tip ?? (iconic ? label : undefined)
  const tipped = !empty(shown)
  const button = (
    <button
      type="button"
      {...rest}
      className={className ? `tk-tg-button ${className}` : 'tk-tg-button'}
      aria-pressed={pressed}
      aria-disabled={disabled || undefined}
      data-icon={iconic || undefined}
      title={tipped && !Tip && typeof shown === 'string' ? shown : undefined}
      onClick={event => {
        onClick?.(event)
        if (!disabled && !event.defaultPrevented) onChange(!pressed)
      }}
    >
      <Face icon={iconic ? icon : undefined} label={label} />
    </button>
  )
  return tipped && Tip ? <Tip content={shown}>{button}</Tip> : button
}
