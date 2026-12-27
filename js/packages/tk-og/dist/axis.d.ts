export interface TicksOpts {
    /** About how many steps (default 6). */
    n?: number;
    /** Step sizes per power of ten (default `[1, 2, 2.5, 5]`). */
    steps?: readonly number[];
    /** The smallest step: `1` for counts, so an axis never steps by a fraction. */
    minStep?: number;
    /** Extend past `lo` and `hi` to the ticks around them, for an axis that ends on a tick (default: ticks inside). */
    cover?: boolean;
}
/** Round ticks over `[lo, hi]`: a step from `steps` × 10^k, about `n` of them. An empty range (`hi <= lo`) counts as
 *  one `minStep` (or 1) wide. */
export declare function niceTicks(lo: number, hi: number, { n, steps, minStep, cover }?: TicksOpts): number[];
/** Labels' positions (y's, or x's) pushed at least `gap` apart and kept inside `[lo, hi]`, in their original order:
 *  for labels at the ends of lines that would overlap. */
export declare function spread(ps: readonly number[], gap: number, lo: number, hi: number): number[];
//# sourceMappingURL=axis.d.ts.map