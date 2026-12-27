/**
 * D1 bills rows read, and a query whose plan looks indexed can still read a whole table: crashes' count said
 * `SEARCH crashes USING INDEX dt_severity (dt<?)` and read all 7.1M crashes on every page view. D1 can't be told to
 * refuse such a query, so count what each request reads instead, from each statement's `meta.rows_read`.
 */
/** A statement's result, as far as counting goes. D1 always returns `meta`; test fakes may not, and count as 0. */
export interface D1Counted {
    results: unknown[];
    meta?: {
        rows_read?: number;
    };
}
/**
 * The parts of a D1 statement this module uses. Structural, so that any `D1PreparedStatement` fits, whichever version
 * of `@cloudflare/workers-types` it comes from, and so do fakes in tests.
 */
export interface D1Statement {
    bind(...values: unknown[]): D1Statement;
    all(): Promise<D1Counted>;
    run(): Promise<D1Counted>;
    first(column?: string): Promise<unknown>;
}
/** A D1 binding (or a session from `withSession`), as far as counting goes. */
export interface D1Like {
    prepare(sql: string): D1Statement;
    batch(statements: D1Statement[]): Promise<D1Counted[]>;
}
export interface QueryRows {
    sql: string;
    rows_read: number;
}
/** Rows read, summed over the statements run through the bindings it has wrapped. */
export declare class RowsRead {
    #private;
    total: number;
    queries: QueryRows[];
    add(sql: string, rowsRead: number): void;
    /**
     * `db`, with every `all()`, `run()`, `first()` and `batch()` counted. `first()` runs as `all()`: D1 runs the whole
     * query either way, and only `all()` returns `meta`. `raw()` and `exec()` aren't counted, since D1 returns no
     * `meta` for them. A session from `withSession()` is counted too.
     */
    wrap<D extends D1Like>(db: D): D;
}
/** The response header that says how many D1 rows the request read. */
export declare const ROWS_READ_HEADER = "X-D1-Rows-Read";
/** The rows a response says its request read (`ROWS_READ_HEADER`), for tests; `null` without the header. */
export declare function rowsRead(response: Response): number | null;
/** A request or cron run that read more rows than its budget. */
export type OverBudget = {
    rows_read: number;
    budget: number;
    queries: QueryRows[];
} & ({
    path: string;
    search: string;
} | {
    cron: string;
});
export interface MeterOptions<E, K> {
    /** The env's D1 bindings to count. One the env lacks is skipped. */
    bindings: readonly (keyof E & string)[];
    /** Rows a run may read: one number, or per run (from the request's URL, or the cron's controller). 50,000 by default. */
    budget?: number | ((key: K) => number);
    /** What to do with a run over its budget. By default, `console.warn` it as one line of JSON, for Workers Logs. */
    over?: (report: OverBudget) => void;
}
export declare const DEFAULT_ROWS_BUDGET = 50000;
/**
 * `handle`, counting the D1 rows each request reads through `bindings`. Every response says how many it had read by
 * the time it was sent (`ROWS_READ_HEADER`). A request over its budget is reported, with each query's count, once any
 * work it deferred with `ctx.waitUntil` has finished too. `ctx` is optional, so tests can call it with a request and an
 * env alone.
 */
export declare function meterRowsRead<E extends object, C = unknown>(handle: (request: Request, env: E, ctx: C) => Promise<Response>, { bindings, budget, over }: MeterOptions<E, URL>): (request: Request, env: E, ctx?: C) => Promise<Response>;
/**
 * A `scheduled` handler, counting the D1 rows each run reads through `bindings`, including work it deferred with
 * `ctx.waitUntil`. A run over its budget is reported, with each query's count. `budget` gets the controller, so it can
 * depend on the cron (a Worker with several) or the time (a minutely cron that does more on the hour).
 */
export declare function meterCronRowsRead<E extends object, S extends {
    cron: string;
}, C = unknown>(handle: (controller: S, env: E, ctx: C) => Promise<void>, { bindings, budget, over }: MeterOptions<E, S>): (controller: S, env: E, ctx?: C) => Promise<void>;
//# sourceMappingURL=rows-read.d.ts.map