/** `values` in `all`'s order, once each, leaving out any not in `all`. */
export function ordered(all, values) {
    const set = new Set(values);
    return all.filter(v => set.has(v));
}
/** The selection as shown: an empty one means all, unless `empty` is `'allow'`. */
export function shown(all, selected, empty) {
    return selected.length || empty === 'allow' ? ordered(all, selected) : [...all];
}
export function check(selected, values) {
    const n = values.filter(v => selected.includes(v)).length;
    return n === 0 ? 'off' : n === values.length ? 'on' : 'some';
}
/** A row's checkbox clicked: its values all leave the selection if they're all in it, else they all join it. */
export function toggle(all, selected, values, empty) {
    const next = check(selected, values) === 'on'
        ? selected.filter(v => !values.includes(v))
        : [...selected, ...values];
    if (next.length)
        return ordered(all, next);
    return empty === 'all' ? [...all] : empty === 'lock' ? ordered(all, selected) : [];
}
/** Whether a row can't be unchecked: under `'lock'`, when that would leave nothing selected. */
export function locked(selected, values, empty) {
    return empty === 'lock' && selected.length > 0 && selected.every(v => values.includes(v));
}
/** "only": just these values. */
export function solo(all, values) {
    return ordered(all, values);
}
//# sourceMappingURL=selection.js.map