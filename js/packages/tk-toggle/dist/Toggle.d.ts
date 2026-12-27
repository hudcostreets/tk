import { type ComponentType, type FieldsetHTMLAttributes, type ReactElement, type ReactNode } from 'react';
import type { Show } from './show.js';
export interface ToggleOption<V extends string> {
    value: V;
    /** The option's name: shown as text, and otherwise naming its icon, for screen readers and in its tip. */
    label: ReactNode;
    /** Shown instead of `label` while the toggle shows icons. */
    icon?: ReactNode | undefined;
    /** The option's tip. Default: `label`, while the icon shows. */
    tip?: ReactNode | undefined;
    /** Shown, but can't be picked. It still takes focus (`aria-disabled`, not `disabled`), so that keyboard users reach
     *  its `tip`, which can say why. */
    disabled?: boolean | undefined;
    /** A class for this option's `<label>`, which also has `data-value`. */
    className?: string | undefined;
}
/** A tooltip component, such as `tk-tooltip`'s `Tooltip`. */
export interface TipProps {
    content: ReactNode;
    children: ReactElement;
}
export interface ToggleProps<V extends string> extends Omit<FieldsetHTMLAttributes<HTMLFieldSetElement>, 'onChange'> {
    options: readonly ToggleOption<V>[];
    /** The option that's on. `null`, or a value no option has, leaves none on: e.g. a range picked by hand, which no
     *  preset matches. */
    value: V | null;
    onChange: (value: V) => void;
    /** The group's name, shown before the options (or above them: `--tk-tg-direction: column`). Without one, give the
     *  group an `aria-label`. */
    legend?: ReactNode | undefined;
    /** Icons (for options that have one) or text. Default: `'icons'`. */
    show?: Show | undefined;
    /** Shows each option's tip. Without it, a tip that's a string becomes the option's `title`. */
    Tip?: ComponentType<TipProps> | undefined;
    /** Joined buttons, separate pills, or the browser's own radio buttons. Default: `'buttons'`. */
    look?: 'buttons' | 'pills' | 'dots' | undefined;
    /** The radios' `name`. Default: one of React's `useId`s. */
    name?: string | undefined;
}
export declare const empty: (node: ReactNode) => boolean;
/** An option's face: its icon, naming it for screen readers, or its label. */
export declare function Face({ icon, label }: {
    icon: ReactNode;
    label: ReactNode;
}): import("react").JSX.Element;
/** A row of options, at most one on: a `<fieldset>` of native radios, so arrow keys, a single tab stop and "2 of 3,
 *  selected" in screen readers come from the browser. */
export declare function Toggle<V extends string>({ options, value, onChange, legend, show, Tip, look, name, className, ...rest }: ToggleProps<V>): import("react").JSX.Element;
//# sourceMappingURL=Toggle.d.ts.map