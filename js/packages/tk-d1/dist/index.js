import { estimateStatements, syncStatements } from './sync.js';
export { compareValues, deltaStatements, diffRows, estimateStatements, syncStatements, } from './sync.js';
const rowsWritten = (r) => r.meta?.rows_written ?? r.meta?.changes ?? 0;
/** Runs statements in one batch (one transaction on D1), and returns the rows they wrote. */
export async function runBatch(db, statements) {
    if (!statements.length)
        return { written: 0, perStatement: [] };
    const results = await db.batch(statements.map(s => db.prepare(s.sql).bind(...s.params)));
    const perStatement = results.map(rowsWritten);
    return { written: perStatement.reduce((a, b) => a + b, 0), perStatement };
}
/** Makes the scope hold exactly `rows`, in one batch, writing only what differs. */
export function sync(db, t, rows, opts) {
    return runBatch(db, syncStatements(t, rows, opts));
}
/** Counts what `sync` would insert, update and delete, without writing. */
export async function estimate(db, t, rows, opts) {
    const stmts = estimateStatements(t, rows, opts);
    const results = await db.batch(stmts.map(s => db.prepare(s.sql).bind(...s.params)));
    const total = { inserts: 0, updates: 0, deletes: 0 };
    for (const r of results) {
        const row = r.results?.[0];
        total.inserts += Number(row?.inserts ?? 0);
        total.updates += Number(row?.updates ?? 0);
        total.deletes += Number(row?.deletes ?? 0);
    }
    return total;
}
//# sourceMappingURL=index.js.map