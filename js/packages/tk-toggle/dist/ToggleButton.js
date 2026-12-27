import { jsx as _jsx } from "react/jsx-runtime";
import { Face, empty } from './Toggle.js';
/** One on/off button (`aria-pressed`), drawn like one of `Toggle`'s joined buttons: for "Notes", "Annotations", ▶. */
export function ToggleButton({ pressed, onChange, label, icon, show = 'icons', tip, Tip, disabled, className, onClick, ...rest }) {
    const iconic = show === 'icons' && !empty(icon);
    const shown = tip ?? (iconic ? label : undefined);
    const tipped = !empty(shown);
    const button = (_jsx("button", { type: "button", ...rest, className: className ? `tk-tg-button ${className}` : 'tk-tg-button', "aria-pressed": pressed, "aria-disabled": disabled || undefined, "data-icon": iconic || undefined, title: tipped && !Tip && typeof shown === 'string' ? shown : undefined, onClick: event => {
            onClick?.(event);
            if (!disabled && !event.defaultPrevented)
                onChange(!pressed);
        }, children: _jsx(Face, { icon: iconic ? icon : undefined, label: label }) }));
    return tipped && Tip ? _jsx(Tip, { content: shown, children: button }) : button;
}
//# sourceMappingURL=ToggleButton.js.map