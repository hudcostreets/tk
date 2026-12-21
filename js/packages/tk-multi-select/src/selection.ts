/** What unchecking the last checked item does: go back to all of them, or to the defaults; refuse; or leave none
 *  checked. */
export type Empty = 'all' | 'default' | 'lock' | 'allow'

/** A row's checkbox: all of its values selected, none, or some (a partly selected group). */
export type Check = 'on' | 'off' | 'some'

/** `values` in `all`'s order, once each, leaving out any not in `all`. */
export function ordered<T>(all: readonly T[], values: Iterable<T>): T[] {
  const set = new Set(values)
  return all.filter(v => set.has(v))
}

/** The same values, in any order. */
export function same<T>(a: readonly T[], b: readonly T[]): boolean {
  const set = new Set(b)
  return new Set(a).size === set.size && a.every(v => set.has(v))
}

/** The selection as shown. An empty one means all, or the defaults under `'default'`; under `'allow'`, none. */
export function shown<T>(all: readonly T[], selected: readonly T[], empty: Empty, defaults: readonly T[] = all): T[] {
  if (selected.length) return ordered(all, selected)
  return empty === 'allow' ? [] : empty === 'default' ? ordered(all, defaults) : [...all]
}

export function check<T>(selected: readonly T[], values: readonly T[]): Check {
  const n = values.filter(v => selected.includes(v)).length
  return n === 0 ? 'off' : n === values.length ? 'on' : 'some'
}

/** A row's checkbox clicked: its values all leave the selection if they're all in it, else they all join it. */
export function toggle<T>(
  all: readonly T[],
  selected: readonly T[],
  values: readonly T[],
  empty: Empty,
  defaults: readonly T[] = all,
): T[] {
  const next = check(selected, values) === 'on'
    ? selected.filter(v => !values.includes(v))
    : [...selected, ...values]
  if (next.length) return ordered(all, next)
  return empty === 'lock' ? ordered(all, selected) : shown(all, [], empty, defaults)
}

/** Whether a checked row can't be unchecked, because that would change nothing: under `'lock'`, it holds the whole
 *  selection; under `'all'` or `'default'`, it does, and the selection is already what an empty one becomes. */
export function locked<T>(
  all: readonly T[],
  selected: readonly T[],
  values: readonly T[],
  empty: Empty,
  defaults: readonly T[] = all,
): boolean {
  return check(selected, values) === 'on' && same(toggle(all, selected, values, empty, defaults), selected)
}

/** "only": just these values. */
export function solo<T>(all: readonly T[], values: readonly T[]): T[] {
  return ordered(all, values)
}
