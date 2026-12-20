/** What unchecking the last checked item does: go back to all of them, refuse, or leave none checked. */
export type Empty = 'all' | 'lock' | 'allow'

/** A row's checkbox: all of its values selected, none, or some (a partly selected group). */
export type Check = 'on' | 'off' | 'some'

/** `values` in `all`'s order, once each, leaving out any not in `all`. */
export function ordered<T>(all: readonly T[], values: Iterable<T>): T[] {
  const set = new Set(values)
  return all.filter(v => set.has(v))
}

/** The selection as shown: an empty one means all, unless `empty` is `'allow'`. */
export function shown<T>(all: readonly T[], selected: readonly T[], empty: Empty): T[] {
  return selected.length || empty === 'allow' ? ordered(all, selected) : [...all]
}

export function check<T>(selected: readonly T[], values: readonly T[]): Check {
  const n = values.filter(v => selected.includes(v)).length
  return n === 0 ? 'off' : n === values.length ? 'on' : 'some'
}

/** A row's checkbox clicked: its values all leave the selection if they're all in it, else they all join it. */
export function toggle<T>(all: readonly T[], selected: readonly T[], values: readonly T[], empty: Empty): T[] {
  const next = check(selected, values) === 'on'
    ? selected.filter(v => !values.includes(v))
    : [...selected, ...values]
  if (next.length) return ordered(all, next)
  return empty === 'all' ? [...all] : empty === 'lock' ? ordered(all, selected) : []
}

/** Whether a row can't be unchecked: under `'lock'`, when that would leave nothing selected. */
export function locked<T>(selected: readonly T[], values: readonly T[], empty: Empty): boolean {
  return empty === 'lock' && selected.length > 0 && selected.every(v => values.includes(v))
}

/** "only": just these values. */
export function solo<T>(all: readonly T[], values: readonly T[]): T[] {
  return ordered(all, values)
}
