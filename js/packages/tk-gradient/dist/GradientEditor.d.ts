import { type ComponentType, type ReactElement, type ReactNode } from 'react';
import { type Domain, type Presets, type Ramp, type Scale } from './core.js';
/** A tooltip component's props, as `tk-tooltip`'s `Tooltip` takes them (and `tk-toggle`'s `Tip`). */
export interface TipProps {
    content: ReactNode;
    children: ReactNode;
    /** Open on a mouse's hover only. The editor sets it on its buttons' tips: a tap on a phone fires a hover that no
     *  `mouseleave` ends, which would hold the tip open over the editor. (Not `| undefined`: `tk-tooltip`'s `Tooltip`
     *  must stay assignable under `exactOptionalPropertyTypes`.) */
    mouseOnly?: boolean;
}
/** A value to tick under the bar, e.g. a year, with an optional label. */
export interface Mark {
    value: number;
    label?: ReactNode;
}
/** A color the ramp should stand out from, e.g. the plot's background, with the least contrast ratio it needs. */
export interface Floor {
    name: string;
    color: string;
    ratio: number;
}
/** What the editor needs to offer undo and redo: undo-redo-versions' `useUndoable` returns one. */
export interface Undo {
    undo: () => void;
    redo: () => void;
    canUndo: boolean;
    canRedo: boolean;
}
export interface GradientEditorProps {
    /** The ramp: a gradient, or a preset's name. An edit to a preset's stops makes it a gradient. */
    value: Ramp;
    onChange: (ramp: Ramp) => void;
    /** Presets to pick from, in a select: `PRESETS` (viridis, inferno, …), the site's own, or both. Their stops are
     *  fractions of the bar. Without it, no select shows, and a `value` may name only one of `PRESETS`. */
    presets?: Presets | undefined;
    /** Which of a themed preset's gradients to show: dark's by default */
    dark?: boolean | undefined;
    /** The values at the bar's ends: `[0, 1]` by default */
    domain?: Domain | undefined;
    scale?: Scale | undefined;
    /** Show a select of scales, which calls this */
    onScale?: ((scale: Scale) => void) | undefined;
    /** Show a select of spaces to mix in */
    spaces?: boolean | undefined;
    /** Show a button that reverses the ramp */
    reverse?: boolean | undefined;
    /** The default: a reset button shows while the ramp differs from it */
    initial?: Ramp | undefined;
    /** Ticks under the bar, labeled or not: in place of the labels at its ends */
    marks?: readonly Mark[] | undefined;
    /** Values as the site writes them: the domain's ends, and the selected stop's */
    format?: ((v: number) => string) | undefined;
    /** Values snap to multiples of this from the domain's low end: by default a thousandth of the domain, down to a power
     *  of 10. Arrow keys move a stop 1% of the bar, Shift+arrows 10%, and at least a step. */
    step?: number | undefined;
    /** Colors the ramp should stand out from: a mark (or, without marks, a stop) whose color is below a ratio gets a
     *  warning */
    floor?: readonly Floor[] | undefined;
    /** Colors the color picker offers after the ramp's own (its other stops') */
    swatches?: readonly string[] | undefined;
    /** A tooltip component, e.g. `tk-tooltip`'s `Tooltip`: without it, `title`s */
    Tip?: ComponentType<TipProps> | undefined;
    /** The bar's name, for screen readers: "Color ramp" by default */
    label?: string | undefined;
    /** Called as a gesture starts and ends (a drag, a held key, the color picker, typing a value): its `onChange` calls
     *  are one edit. Outside a gesture, each `onChange` is one. */
    onGesture?: ((phase: 'start' | 'end') => void) | undefined;
    /** Undo and redo buttons, and ⌘Z / ⇧⌘Z (Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y) while focus is in the editor */
    undo?: Undo | undefined;
    className?: string | undefined;
}
/**
 * A control for a color ramp: the bar, its stops as handles, and the selected stop's color and value. Handles drag by
 * mouse or touch, and move by arrow keys; a click or tap on the bar adds a stop in the color already there. The site
 * turns on a select of presets, a reverse button, a select of spaces, a select of scales, and a reset.
 */
export declare function GradientEditor({ value, onChange, presets: sitePresets, dark, domain, scale, onScale, spaces, reverse, initial, marks, format, step: given, floor: floors, swatches, Tip, label, onGesture, undo, className, }: GradientEditorProps): ReactElement;
//# sourceMappingURL=GradientEditor.d.ts.map