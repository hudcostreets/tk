import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useId } from 'react';
export const empty = (node) => node === undefined || node === null || node === false || node === '';
/** An option's face: its icon, naming it for screen readers, or its label. */
export function Face({ icon, label }) {
    return icon === undefined
        ? _jsx(_Fragment, { children: label })
        : _jsxs(_Fragment, { children: [_jsx("span", { className: "tk-tg-icon", "aria-hidden": true, children: icon }), _jsx("span", { className: "tk-tg-sr", children: label })] });
}
/** A row of options, at most one on: a `<fieldset>` of native radios, so arrow keys, a single tab stop and "2 of 3,
 *  selected" in screen readers come from the browser. */
export function Toggle({ options, value, onChange, legend, show = 'icons', Tip, look = 'buttons', name, className, ...rest }) {
    const id = useId();
    const group = name ?? id;
    return (_jsxs("fieldset", { ...rest, className: className ? `tk-tg ${className}` : 'tk-tg', "data-look": look, children: [!empty(legend) && _jsx("legend", { className: "tk-tg-legend", children: legend }), _jsx("div", { className: "tk-tg-options", children: options.map(o => {
                    const icon = show === 'icons' && !empty(o.icon);
                    const tip = o.tip ?? (icon ? o.label : undefined);
                    const tipped = !empty(tip);
                    const label = (_jsxs("label", { className: o.className ? `tk-tg-option ${o.className}` : 'tk-tg-option', "data-value": o.value, "data-icon": icon || undefined, title: tipped && !Tip && typeof tip === 'string' ? tip : undefined, children: [_jsx("input", { type: "radio", name: group, value: o.value, checked: o.value === value, "aria-disabled": o.disabled || undefined, onChange: () => { if (!o.disabled)
                                    onChange(o.value); } }), _jsx(Face, { icon: icon ? o.icon : undefined, label: o.label })] }, o.value));
                    return tipped && Tip ? _jsx(Tip, { content: tip, children: label }, o.value) : label;
                }) })] }));
}
//# sourceMappingURL=Toggle.js.map