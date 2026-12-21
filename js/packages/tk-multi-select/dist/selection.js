/** `values` in `all`'s order, once each, leaving out any not in `all`. */
export function ordered(all, values) {
    const set = new Set(values);
    return all.filter(v => set.has(v));
}
/** The same values, in any order. */
export function same(a, b) {
    const set = new Set(b);
    return new Set(a).size === set.size && a.every(v => set.has(v));
}
/** The selection as shown. An empty one means all, or the defaults under `'default'`; under `'allow'`, none. */
export function shown(all, selected, empty, defaults = all) {
    if (selected.length)
        return ordered(all, selected);
    return empty === 'allow' ? [] : empty === 'default' ? ordered(all, defaults) : [...all];
}
export function check(selected, values) {
    const n = values.filter(v => selected.includes(v)).length;
    return n === 0 ? 'off' : n === values.length ? 'on' : 'some';
}
/** A row's checkbox clicked: its values all leave the selection if they're all in it, else they all join it. */
export function toggle(all, selected, values, empty, defaults = all) {
    const next = check(selected, values) === 'on'
        ? selected.filter(v => !values.includes(v))
        : [...selected, ...values];
    if (next.length)
        return ordered(all, next);
    return empty === 'lock' ? ordered(all, selected) : shown(all, [], empty, defaults);
}
/** Whether a checked row can't be unchecked, because that would change nothing: under `'lock'`, it holds the whole
 *  selection; under `'all'` or `'default'`, it does, and the selection is already what an empty one becomes. */
export function locked(all, selected, values, empty, defaults = all) {
    return check(selected, values) === 'on' && same(toggle(all, selected, values, empty, defaults), selected);
}
/** "only": just these values. */
export function solo(all, values) {
    return ordered(all, values);
}
//# sourceMappingURL=selection.js.map