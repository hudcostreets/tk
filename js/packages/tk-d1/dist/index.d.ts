import { type Param, type Row, type Statement, type SyncOptions, type SyncTable } from './sync.js';
export { compareValues, deltaStatements, diffRows, estimateStatements, syncStatements, type Delta, type Param, type Row, type Statement, type SyncOptions, type SyncTable, type Value, } from './sync.js';
/** What a batch's result needs: D1's `meta.rows_written` (index writes included), or `changes` where that's absent. */
export interface D1Result {
    results?: unknown[];
    meta?: {
        rows_written?: number;
        changes?: number;
    };
}
export interface D1PreparedLike {
    bind(...values: Param[]): D1PreparedLike;
}
/** A D1 binding, or anything with its `prepare` and `batch`. */
export interface D1Like {
    prepare(sql: string): D1PreparedLike;
    batch(statements: D1PreparedLike[]): Promise<D1Result[]>;
}
export interface Written {
    /** Rows written, summed over the statements. */
    written: number;
    /** Rows each statement wrote. */
    perStatement: number[];
}
/** Runs statements in one batch (one transaction on D1), and returns the rows they wrote. */
export declare function runBatch(db: D1Like, statements: readonly Statement[]): Promise<Written>;
/** Makes the scope hold exactly `rows`, in one batch, writing only what differs. */
export declare function sync(db: D1Like, t: SyncTable, rows: readonly Row[], opts?: SyncOptions): Promise<Written>;
export interface Estimate {
    inserts: number;
    updates: number;
    deletes: number;
}
/** Counts what `sync` would insert, update and delete, without writing. */
export declare function estimate(db: D1Like, t: SyncTable, rows: readonly Row[], opts?: SyncOptions): Promise<Estimate>;
//# sourceMappingURL=index.d.ts.map