import { type ComponentType, type ReactElement } from 'react';
import type { TipProps } from './GradientEditor.js';
/** The chroma slider's end: sRGB's most chromatic color, magenta, is about 0.32 */
export declare const CHROMA_MAX = 0.33;
export interface ColorPickerProps {
    /** The color, as hex */
    value: string;
    /** Called with each new color, as `#rrggbb`. During a pointer drag, at most once per animation frame. */
    onChange: (hex: string) => void;
    /** Called with `'start'` and `'end'` around each change: a slider's drag, a key held on it, typing in the hex field
     *  (focus to blur or Enter), or one swatch or eyedropper pick */
    onGesture?: ((phase: 'start' | 'end') => void) | undefined;
    /** Colors to offer as buttons, in order */
    swatches?: readonly string[] | undefined;
    /** The tooltip component for the swatches and the eyedropper, e.g. `tk-tooltip`'s `Tooltip`. Without it: `title`s. */
    Tip?: ComponentType<TipProps> | undefined;
    /** The picker's name, for screen readers: "Color" */
    label?: string | undefined;
    /** Called on Escape, e.g. to close the picker */
    onClose?: (() => void) | undefined;
    id?: string | undefined;
    className?: string | undefined;
}
/**
 * A color picker drawn in the page, so a color previews as it's chosen on every platform (Android's native one sends
 * nothing until "Set"): OKLCH lightness, chroma and hue sliders, a hex field, swatches, and an eyedropper where the
 * browser has one. The sliders keep the chroma and hue the user set: a lightness or hue where that chroma is out of
 * sRGB's gamut gives the most there is (`fromOklch`), and moving back gives the original color again.
 */
export declare function ColorPicker({ value, onChange, onGesture, swatches, Tip, label, onClose, id, className, }: ColorPickerProps): ReactElement;
//# sourceMappingURL=ColorPicker.d.ts.map