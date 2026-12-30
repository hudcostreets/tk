import type { ComponentType, ReactElement, RefObject } from 'react';
import { type TipProps } from 'tk-toggle';
import { type Clock } from './clock.js';
import { type EaseName, type Key } from './core.js';
/** Each ease's name and tip. */
export declare const EASE_LABELS: Readonly<Record<EaseName, {
    label: string;
    tip: string;
}>>;
export interface EasePickerProps<V> {
    /** The clock a `Timeline` follows: the picker edits the segment its playhead is in */
    clock: RefObject<Clock | null>;
    keys: readonly Key<V>[];
    onChange: (keys: Key<V>[]) => void;
    /** The eases offered, in order: all five by default */
    eases?: readonly EaseName[] | undefined;
    /** Times as the site writes them: `m:ss.cc` by default */
    format?: ((t: number) => string) | undefined;
    /** A tooltip component, e.g. `tk-tooltip`'s `Tooltip`: without it, `title`s */
    Tip?: ComponentType<TipProps> | undefined;
    /** The group's name, for screen readers: "Ease" by default */
    label?: string | undefined;
    className?: string | undefined;
}
/**
 * One button per ease, for the segment the playhead is in (at a keyframe, the one leaving it), and with three or more
 * keyframes, that segment's times. Nothing with fewer than two. It re-renders every frame the playhead moves.
 */
export declare function EasePicker<V>({ clock, keys, onChange, eases, format, Tip, label, className, }: EasePickerProps<V>): ReactElement | null;
//# sourceMappingURL=EasePicker.d.ts.map