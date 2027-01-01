/**
 * Make a D1 table, or a scope of one, hold exactly the given rows, writing only the rows that differ.
 *
 * Rows go to D1 as JSON parameters, read back through `json_each`, so a chunk of any number of rows is one
 * statement with a few parameters. The comparison runs in SQL against what the table holds at that moment: no
 * mirror to keep in step, and no race with a concurrent sync of the same scope when the statements run in one batch.
 */
/** A value as stored: booleans become 1 and 0, and `Uint8Array`s are BLOBs. */
export type Value = null | number | bigint | string | boolean | Uint8Array;
/** A row, as its key columns' values followed by its other columns' values. */
export type Row = readonly Value[];
/** A statement's parameters: JSON text, and the scope's values. */
export type Param = null | number | bigint | string | Uint8Array;
export interface Statement {
    sql: string;
    params: Param[];
}
export interface SyncTable {
    /** The table's name. */
    table: string;
    /**
     * Columns that identify a row within the scope. A UNIQUE index (or the primary key) must cover exactly the scope's
     * columns and these, in any order: the upsert resolves conflicts on it. They use the default BINARY collation.
     */
    key: readonly string[];
    /** The other columns the sync writes and compares. Columns not listed keep their values, or their defaults on insert. */
    cols: readonly string[];
    /** Columns held fixed, e.g. `{ scope: 'ctbk', key: 'tiles/x.pqt' }`. Only rows matching all of them are compared or deleted. */
    scope?: Readonly<Record<string, Value>>;
}
export interface SyncOptions {
    /** Most bytes of row JSON per statement (default 500,000; D1 allows 2 MB per value). A longer row gets a chunk of its own. */
    maxChunkBytes?: number;
}
export interface Delta {
    /** Rows to insert, or update where they differ from what's stored. */
    upserts: readonly Row[];
    /** Keys of rows to delete, each as the key columns' values. */
    deletes: readonly Row[];
}
/** Compares two values as SQLite does with the BINARY collation. 0 means `a IS b`. */
export declare function compareValues(a: Value, b: Value): number;
/**
 * Statements that make the scope hold exactly `rows` ([...key, ...cols] each): new rows are inserted, rows that differ
 * are updated once, identical rows aren't written, and rows whose key isn't in `rows` are deleted. Run them in one batch.
 */
export declare function syncStatements(t: SyncTable, rows: readonly Row[], opts?: SyncOptions): Statement[];
/**
 * Statements that count what `syncStatements` would write, without writing: each returns one row of
 * `{ inserts, updates, deletes }`, for a chunk or for the rows with NULL keys.
 */
export declare function estimateStatements(t: SyncTable, rows: readonly Row[], opts?: SyncOptions): Statement[];
/**
 * Statements that write only a known difference: `upserts` through the same guarded upsert (so a stale prior state never
 * causes a needless write), and `deletes` by key. For a scope too big to send whole, diffed with `diffRows` against a
 * snapshot or mirror the caller keeps.
 */
export declare function deltaStatements(t: SyncTable, delta: Delta, opts?: SyncOptions): Statement[];
/** Compares a prior state with the desired one by key: rows that are new or differ, and keys no longer wanted. */
export declare function diffRows(t: SyncTable, prior: readonly Row[], desired: readonly Row[]): {
    upserts: Row[];
    deletes: Row[];
};
//# sourceMappingURL=sync.d.ts.map