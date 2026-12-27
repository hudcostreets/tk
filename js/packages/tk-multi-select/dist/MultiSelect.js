import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { autoUpdate, flip, FloatingFocusManager, FloatingPortal, offset, shift, size, useClick, useDismiss, useFloating, useInteractions, useRole, } from '@floating-ui/react';
import { useId, useLayoutEffect, useRef, useState, } from 'react';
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
function Row({ text, content, value, state, locked, color, active, nested, link, tip, Tip, onToggle, onSolo }) {
    const soloSwatch = (e) => {
        e.preventDefault();
        e.stopPropagation();
        onSolo();
    };
    const label = (_jsxs("label", { children: [_jsx(Checkbox, { state: state, disabled: locked, onChange: onToggle }), color && _jsx("span", { className: "tk-ms-swatch", style: { background: color }, "aria-hidden": true, onClick: soloSwatch }), content ?? _jsx("span", { className: "tk-ms-text", children: text })] }));
    return (_jsxs("div", { className: "tk-ms-row", "data-value": value, "data-active": active || undefined, "data-nested": nested || undefined, style: active && color ? { '--tk-ms-accent': color } : undefined, children: [tip && Tip ? _jsx(Tip, { content: tip, children: label }) : label, _jsx("button", { type: "button", className: "tk-ms-only", "aria-label": `Only ${text}`, onClick: onSolo, children: "only" }), link] }));
}
/** ArrowDown in the search box goes to the first checkbox that can take focus (a locked one can't). */
function firstRow(event) {
    if (event.key !== 'ArrowDown')
        return;
    const box = event.currentTarget.closest('.tk-ms-panel, .tk-ms-list')?.querySelector('input[type="checkbox"]:not(:disabled)');
    if (!box)
        return;
    event.preventDefault();
    box.focus();
}
/** Checkboxes, for items and groups of them, each with an "only" button that selects just it: in a dropdown, or in
 *  place (`inline`). */
export function MultiSelect({ items, selected: given, onChange, label, empty = 'all', defaults, groupSections, nestedGroups, summary, disabled = false, inline = false, legend, renderItem, searchable = false, header, footer, renderLink = item => _jsx("a", { className: "tk-ms-link", href: item.href, "aria-label": `Open ${item.label ?? item.value}`, children: "\u2197" }), Tip, onOpenChange, placement = 'bottom-start', className, panelProps: { className: panelClass, style: panelStyle, ...panelRest } = {}, }) {
    const off = Boolean(disabled);
    const reason = typeof disabled === 'string' && disabled ? disabled : undefined;
    const reasonId = useId();
    const [isOpen, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const search = useRef(null);
    const open = isOpen && !off;
    const { refs: { setReference, setFloating }, floatingStyles, context } = useFloating({
        open,
        onOpenChange(next) {
            setOpen(next);
            if (!next)
                setQuery('');
            onOpenChange?.(next);
        },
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
        useClick(context, { enabled: !off }),
        useDismiss(context),
        useRole(context, { role: 'dialog' }),
    ]);
    const all = items.map(i => i.value);
    const base = defaults === undefined ? all : ordered(all, defaults);
    const selected = shown(all, given, empty, base);
    const textOf = (v) => items.find(i => i.value === v)?.label ?? v;
    const n = selected.length;
    const text = n === all.length ? `All ${label}` : n === 0 ? `No ${label}` : n === 1 ? textOf(selected[0]) : `${n} ${label}`;
    const hasSearch = searchable === true || (typeof searchable === 'number' && items.length > searchable);
    const q = hasSearch ? query.trim().toLowerCase() : '';
    const matches = (name) => !q || name.toLowerCase().includes(q);
    const row = (key, text, values, extra = {}) => {
        const state = check(selected, values);
        return (_jsx(Row, { text: text, state: state, locked: locked(all, selected, values, empty, base), Tip: Tip, onToggle: () => onChange(toggle(all, selected, values, empty, base)), onSolo: () => onChange(solo(all, values)), ...extra }, key));
    };
    const groupRow = (g) => row(`group:${g.label}`, g.label, g.values, {
        color: g.color,
        active: check(selected, g.values) === 'on',
        tip: g.tip,
    });
    const itemRow = (item, nested = false) => {
        const name = item.label ?? item.value;
        const defaultNode = (_jsxs(_Fragment, { children: [_jsx("span", { className: "tk-ms-text", children: name }), item.detail !== undefined && item.detail !== null && _jsx("span", { className: "tk-ms-detail", children: item.detail })] }));
        return row(item.value, name, [item.value], {
            content: renderItem ? renderItem({ item, checked: selected.includes(item.value), defaultNode }) : defaultNode,
            value: item.value,
            color: item.color,
            nested,
            link: item.href === undefined ? undefined : renderLink(item),
            tip: item.tip,
        });
    };
    const sections = (groupSections ?? [])
        .map(s => ({ ...s, groups: s.groups.filter(g => matches(g.label)) }))
        .filter(s => s.groups.length);
    // The items shown, with nested groups' rows among them. A nested group whose label matches shows all its members.
    const visible = [];
    const itemRows = items.flatMap(item => {
        const group = nestedGroups?.find(g => g.values.includes(item.value));
        if (!group) {
            if (!matches(item.label ?? item.value))
                return [];
            visible.push(item.value);
            return [itemRow(item)];
        }
        const members = items.filter(i => group.values.includes(i.value));
        if (members[0] !== item)
            return [];
        const whole = matches(group.label);
        const shownMembers = members.filter(m => whole || matches(m.label ?? m.value));
        if (!shownMembers.length)
            return [];
        visible.push(...shownMembers.map(m => m.value));
        return [groupRow(group), ...shownMembers.map(m => itemRow(m, true))];
    });
    const allValues = q ? visible : all;
    const allState = check(selected, allValues);
    const body = (_jsxs(_Fragment, { children: [header !== undefined && header !== null && _jsx("div", { className: "tk-ms-header", children: header }), hasSearch && (_jsx("input", { ref: search, type: "search", className: "tk-ms-search", placeholder: "Search", "aria-label": `Search ${label}`, value: query, onChange: e => setQuery(e.target.value), onKeyDown: firstRow })), q && !visible.length && !sections.length
                ? _jsx("div", { className: "tk-ms-none", children: "No matches" })
                : (_jsxs("div", { className: "tk-ms-row tk-ms-all", children: [_jsxs("label", { children: [_jsx(Checkbox, { state: allState, disabled: locked(all, selected, allValues, empty, base), onChange: () => onChange(toggle(all, selected, allValues, empty, base)) }), q ? 'All matching' : `All ${label}`] }), q && visible.length > 0 && (_jsx("button", { type: "button", className: "tk-ms-only", "aria-label": `Only the ${label} matching`, onClick: () => onChange(solo(all, visible)), children: "only" }))] })), sections.map((s, i) => (_jsxs("div", { className: "tk-ms-section", role: "group", "aria-label": s.heading, children: [s.heading && _jsx("div", { className: "tk-ms-heading", "aria-hidden": true, children: s.heading }), s.groups.map(groupRow)] }, s.heading ?? i))), itemRows.length > 0 && (
            // A group of its own only beside group sections: otherwise it's the whole list, already named `label`
            _jsxs("div", { className: "tk-ms-section", ...(groupSections ?? []).some(s => s.groups.length) ? { role: 'group', 'aria-label': label } : {}, children: [sections.some(s => s.heading) && _jsx("div", { className: "tk-ms-heading", "aria-hidden": true, children: label }), itemRows] })), footer !== undefined && footer !== null && _jsx("div", { className: "tk-ms-footer", children: footer })] }));
    const why = reason && _jsx("span", { id: reasonId, className: "tk-ms-sr", children: reason });
    const tipped = (el) => (reason && Tip ? _jsx(Tip, { content: reason, children: el }) : el);
    if (inline) {
        return (_jsxs(_Fragment, { children: [tipped(_jsxs("fieldset", { className: cls('tk-ms-list', className), disabled: off, title: reason && !Tip ? reason : undefined, "aria-describedby": reason ? reasonId : undefined, children: [_jsx("legend", { className: "tk-ms-legend", children: legend ?? label }), body] })), why] }));
    }
    return (_jsxs(_Fragment, { children: [tipped(_jsxs("button", { type: "button", ref: setReference, className: cls('tk-ms-button', className), disabled: off && !reason, "aria-disabled": reason ? true : undefined, "aria-describedby": reason ? reasonId : undefined, title: reason && !Tip ? reason : undefined, "data-filtered": !same(selected, base) || undefined, ...getReferenceProps(), children: [_jsxs("span", { className: "tk-ms-sr", children: [label, ": "] }), summary?.(selected) ?? text, _jsx("span", { className: "tk-ms-caret", "aria-hidden": true, children: "\u25BE" })] })), why, open && (_jsx(FloatingPortal, { children: _jsx(FloatingFocusManager, { context: context, modal: false, ...hasSearch ? { initialFocus: search } : {}, children: _jsx("div", { ref: setFloating, ...getFloatingProps({
                            ...panelRest,
                            className: cls('tk-ms-panel', panelClass),
                            style: { ...panelStyle, ...floatingStyles },
                            'aria-label': label,
                        }), children: body }) }) }))] }));
}
//# sourceMappingURL=MultiSelect.js.map