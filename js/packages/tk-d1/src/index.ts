import { estimateStatements, syncStatements, type Param, type Row, type Statement, type SyncOptions, type SyncTable } from './sync.js'

export {
  compareValues,
  deltaStatements,
  diffRows,
  estimateStatements,
  syncStatements,
  type Delta,
  type Param,
  type Row,
  type Statement,
  type SyncOptions,
  type SyncTable,
  type Value,
} from './sync.js'

/** What a batch's result needs: D1's `meta.rows_written` (index writes included), or `changes` where that's absent. */
export interface D1Result {
  results?: unknown[]
  meta?: { rows_written?: number; changes?: number }
}

export interface D1PreparedLike {
  bind(...values: Param[]): D1PreparedLike
}

/** A D1 binding, or anything with its `prepare` and `batch`. */
export interface D1Like {
  prepare(sql: string): D1PreparedLike
  batch(statements: D1PreparedLike[]): Promise<D1Result[]>
}

export interface Written {
  /** Rows written, summed over the statements. */
  written: number
  /** Rows each statement wrote. */
  perStatement: number[]
}

const rowsWritten = (r: D1Result) => r.meta?.rows_written ?? r.meta?.changes ?? 0

/** Runs statements in one batch (one transaction on D1), and returns the rows they wrote. */
export async function runBatch(db: D1Like, statements: readonly Statement[]): Promise<Written> {
  if (!statements.length) return { written: 0, perStatement: [] }
  const results = await db.batch(statements.map(s => db.prepare(s.sql).bind(...s.params)))
  const perStatement = results.map(rowsWritten)
  return { written: perStatement.reduce((a, b) => a + b, 0), perStatement }
}

/** Makes the scope hold exactly `rows`, in one batch, writing only what differs. */
export function sync(db: D1Like, t: SyncTable, rows: readonly Row[], opts?: SyncOptions): Promise<Written> {
  return runBatch(db, syncStatements(t, rows, opts))
}

export interface Estimate {
  inserts: number
  updates: number
  deletes: number
}

/** Counts what `sync` would insert, update and delete, without writing. */
export async function estimate(db: D1Like, t: SyncTable, rows: readonly Row[], opts?: SyncOptions): Promise<Estimate> {
  const stmts = estimateStatements(t, rows, opts)
  const results = await db.batch(stmts.map(s => db.prepare(s.sql).bind(...s.params)))
  const total: Estimate = { inserts: 0, updates: 0, deletes: 0 }
  for (const r of results) {
    const row = r.results?.[0] as Partial<Estimate> | undefined
    total.inserts += Number(row?.inserts ?? 0)
    total.updates += Number(row?.updates ?? 0)
    total.deletes += Number(row?.deletes ?? 0)
  }
  return total
}
