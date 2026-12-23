import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { autoUpdate, flip, FloatingFocusManager, FloatingPortal, offset, shift, size, useClick, useDismiss, useFloating, useInteractions, useRole, } from '@floating-ui/react';
import { useLayoutEffect, useRef, useState, } from 'react';
import { check, locked, ordered, same, shown, solo, toggle } from './selection.js';
const cls = (...names) => names.filter(Boolean).join(' ');
function Checkbox({ state, disabled, onChange }) {
    const ref = useRef(null);
    useLayoutEffect(() => {
        if (ref.current)
            ref.current.indeterminate = state === 'some';
    }, [state]);
    return _jsx("input", { ref: ref, type: "checkbox", checked: state === 'on', disabled: disabled, onChange: onChange });
}
function Row({ text, state, locked, color, active, nested, link, tip, Tip, onToggle, onSolo }) {
    const soloSwatch = (e) => {
        e.preventDefault();
        e.stopPropagation();
        onSolo();
    };
    const label = (_jsxs("label", { children: [_jsx(Checkbox, { state: state, disabled: locked, onChange: onToggle }), color && _jsx("span", { className: "tk-ms-swatch", style: { background: color }, "aria-hidden": true, onClick: soloSwatch }), text] }));
    return (_jsxs("div", { className: "tk-ms-row", "data-active": active || undefined, "data-nested": nested || undefined, style: active && color ? { '--tk-ms-accent': color } : undefined, children: [tip && Tip ? _jsx(Tip, { content: tip, children: label }) : label, _jsx("button", { type: "button", className: "tk-ms-only", "aria-label": `Only ${text}`, onClick: onSolo, children: "only" }), link] }));
}
/** A dropdown of checkboxes: items, and groups of them, each with an "only" button that selects just it. */
export function MultiSelect({ items, selected: given, onChange, label, empty = 'all', defaults, groupSections, nestedGroups, summary, disabled = false, renderLink = item => _jsx("a", { className: "tk-ms-link", href: item.href, "aria-label": `Open ${item.label ?? item.value}`, children: "\u2197" }), Tip, placement = 'bottom-start', className, panelProps: { className: panelClass, style: panelStyle, ...panelRest } = {}, }) {
    const [isOpen, setOpen] = useState(false);
    const open = isOpen && !disabled;
    const { refs: { setReference, setFloating }, floatingStyles, context } = useFloating({
        open,
        onOpenChange: setOpen,
        placement,
        middleware: [
            offset(4),
            flip({ padding: 8 }),
            shift({ padding: 8 }),
            // The room the list has, under the `--tk-ms-max-*` caps: unlike `100vw`, it leaves out the scrollbar.
            size({
                padding: 8,
                apply({ availableWidth, availableHeight, elements: { floating } }) {
                    floating.style.setProperty('--tk-ms-room-width', `${Math.max(0, availableWidth)}px`);
                    floating.style.setProperty('--tk-ms-room-height', `${Math.max(0, availableHeight)}px`);
                },
            }),
        ],
        whileElementsMounted: autoUpdate,
    });
    const { getReferenceProps, getFloatingProps } = useInteractions([
        useClick(context),
        useDismiss(context),
        useRole(context, { role: 'dialog' }),
    ]);
    const all = items.map(i => i.value);
    const base = defaults === undefined ? all : ordered(all, defaults);
    const selected = shown(all, given, empty, base);
    const textOf = (v) => items.find(i => i.value === v)?.label ?? v;
    const n = selected.length;
    const text = n === all.length ? `All ${label}` : n === 0 ? `No ${label}` : n === 1 ? textOf(selected[0]) : `${n} ${label}`;
    const row = (key, text, values, extra = {}) => {
        const state = check(selected, values);
        return (_jsx(Row, { text: text, state: state, locked: locked(all, selected, values, empty, base), Tip: Tip, onToggle: () => onChange(toggle(all, selected, values, empty, base)), onSolo: () => onChange(solo(all, values)), ...extra }, key));
    };
    const groupRow = (g) => row(`group:${g.label}`, g.label, g.values, {
        color: g.color,
        active: check(selected, g.values) === 'on',
    });
    const itemRow = (item, nested = false) => row(item.value, item.label ?? item.value, [item.value], {
        color: item.color,
        nested,
        link: item.href === undefined ? undefined : renderLink(item),
        tip: item.tip,
    });
    const sections = groupSections?.filter(s => s.groups.length) ?? [];
    const allState = check(selected, all);
    return (_jsxs(_Fragment, { children: [_jsxs("button", { type: "button", ref: setReference, className: cls('tk-ms-button', className), disabled: disabled, "data-filtered": !same(selected, base) || undefined, ...getReferenceProps(), children: [_jsxs("span", { className: "tk-ms-sr", children: [label, ": "] }), summary?.(selected) ?? text, _jsx("span", { className: "tk-ms-caret", "aria-hidden": true, children: "\u25BE" })] }), open && (_jsx(FloatingPortal, { children: _jsx(FloatingFocusManager, { context: context, modal: false, children: _jsxs("div", { ref: setFloating, ...getFloatingProps({
                            ...panelRest,
                            className: cls('tk-ms-panel', panelClass),
                            style: { ...panelStyle, ...floatingStyles },
                            'aria-label': label,
                        }), children: [_jsxs("label", { className: "tk-ms-all", children: [_jsx(Checkbox, { state: allState, disabled: locked(all, selected, all, empty, base), onChange: () => onChange(toggle(all, selected, all, empty, base)) }), "All ", label] }), sections.map((s, i) => (_jsxs("div", { className: "tk-ms-section", role: "group", "aria-label": s.heading, children: [s.heading && _jsx("div", { className: "tk-ms-heading", "aria-hidden": true, children: s.heading }), s.groups.map(groupRow)] }, s.heading ?? i))), _jsxs("div", { className: "tk-ms-section", role: "group", "aria-label": label, children: [sections.some(s => s.heading) && _jsx("div", { className: "tk-ms-heading", "aria-hidden": true, children: label }), items.flatMap(item => {
                                        const group = nestedGroups?.find(g => g.values.includes(item.value));
                                        if (!group)
                                            return [itemRow(item)];
                                        const members = items.filter(i => group.values.includes(i.value));
                                        return members[0] === item ? [groupRow(group), ...members.map(m => itemRow(m, true))] : [];
                                    })] })] }) }) }))] }));
}
//# sourceMappingURL=MultiSelect.js.map