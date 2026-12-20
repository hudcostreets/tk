/** What unchecking the last checked item does: go back to all of them, refuse, or leave none checked. */
export type Empty = 'all' | 'lock' | 'allow';
/** A row's checkbox: all of its values selected, none, or some (a partly selected group). */
export type Check = 'on' | 'off' | 'some';
/** `values` in `all`'s order, once each, leaving out any not in `all`. */
export declare function ordered<T>(all: readonly T[], values: Iterable<T>): T[];
/** The selection as shown: an empty one means all, unless `empty` is `'allow'`. */
export declare function shown<T>(all: readonly T[], selected: readonly T[], empty: Empty): T[];
export declare function check<T>(selected: readonly T[], values: readonly T[]): Check;
/** A row's checkbox clicked: its values all leave the selection if they're all in it, else they all join it. */
export declare function toggle<T>(all: readonly T[], selected: readonly T[], values: readonly T[], empty: Empty): T[];
/** Whether a row can't be unchecked: under `'lock'`, when that would leave nothing selected. */
export declare function locked<T>(selected: readonly T[], values: readonly T[], empty: Empty): boolean;
/** "only": just these values. */
export declare function solo<T>(all: readonly T[], values: readonly T[]): T[];
//# sourceMappingURL=selection.d.ts.map