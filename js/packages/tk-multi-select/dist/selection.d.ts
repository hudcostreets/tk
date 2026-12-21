/** What unchecking the last checked item does: go back to all of them, or to the defaults; refuse; or leave none
 *  checked. */
export type Empty = 'all' | 'default' | 'lock' | 'allow';
/** A row's checkbox: all of its values selected, none, or some (a partly selected group). */
export type Check = 'on' | 'off' | 'some';
/** `values` in `all`'s order, once each, leaving out any not in `all`. */
export declare function ordered<T>(all: readonly T[], values: Iterable<T>): T[];
/** The same values, in any order. */
export declare function same<T>(a: readonly T[], b: readonly T[]): boolean;
/** The selection as shown. An empty one means all, or the defaults under `'default'`; under `'allow'`, none. */
export declare function shown<T>(all: readonly T[], selected: readonly T[], empty: Empty, defaults?: readonly T[]): T[];
export declare function check<T>(selected: readonly T[], values: readonly T[]): Check;
/** A row's checkbox clicked: its values all leave the selection if they're all in it, else they all join it. */
export declare function toggle<T>(all: readonly T[], selected: readonly T[], values: readonly T[], empty: Empty, defaults?: readonly T[]): T[];
/** Whether a checked row can't be unchecked, because that would change nothing: under `'lock'`, it holds the whole
 *  selection; under `'all'` or `'default'`, it does, and the selection is already what an empty one becomes. */
export declare function locked<T>(all: readonly T[], selected: readonly T[], values: readonly T[], empty: Empty, defaults?: readonly T[]): boolean;
/** "only": just these values. */
export declare function solo<T>(all: readonly T[], values: readonly T[]): T[];
//# sourceMappingURL=selection.d.ts.map