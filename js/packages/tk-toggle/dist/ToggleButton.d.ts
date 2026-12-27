import type { ButtonHTMLAttributes, ComponentType, ReactNode } from 'react';
import type { Show } from './show.js';
import { type TipProps } from './Toggle.js';
export interface ToggleButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onChange' | 'value' | 'disabled'> {
    /** On or off. */
    pressed: boolean;
    onChange: (pressed: boolean) => void;
    /** Its name: shown as text, and otherwise naming its icon, for screen readers and in its tip. */
    label: ReactNode;
    /** Shown instead of `label` while the button shows icons. */
    icon?: ReactNode | undefined;
    /** Icons (when it has one) or text. Default: `'icons'`. */
    show?: Show | undefined;
    /** Its tip. Default: `label`, while the icon shows. */
    tip?: ReactNode | undefined;
    /** Shows the tip. Without it, a tip that's a string becomes the button's `title`. */
    Tip?: ComponentType<TipProps> | undefined;
    /** Shown, but can't be pressed. It still takes focus (`aria-disabled`), so keyboard users reach its `tip`, which can
     *  say why. */
    disabled?: boolean | undefined;
}
/** One on/off button (`aria-pressed`), drawn like one of `Toggle`'s joined buttons: for "Notes", "Annotations", ▶. */
export declare function ToggleButton({ pressed, onChange, label, icon, show, tip, Tip, disabled, className, onClick, ...rest }: ToggleButtonProps): import("react").JSX.Element;
//# sourceMappingURL=ToggleButton.d.ts.map