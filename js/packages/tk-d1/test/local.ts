import { DatabaseSync } from 'node:sqlite'
import type { D1Like, D1PreparedLike, Param } from '../src/index.js'

interface Prepared extends D1PreparedLike {
  sql: string
  params: Param[]
}

/** `node:sqlite` as a D1 binding: a batch is one transaction, and each statement's `meta.changes` is the rows it wrote. */
export function local(schema: string): { db: DatabaseSync; d1: D1Like } {
  const db = new DatabaseSync(':memory:')
  db.exec(schema)
  const total = () => Number((db.prepare('SELECT total_changes() AS n').get() as { n: number }).n)
  const stmt = (sql: string, params: Param[] = []): Prepared => ({ sql, params, bind: (...v) => stmt(sql, [...params, ...v]) })
  const d1: D1Like = {
    prepare: sql => stmt(sql),
    batch: async stmts => {
      db.exec('BEGIN')
      try {
        const out = (stmts as Prepared[]).map(s => {
          const before = total()
          const results = db.prepare(s.sql).all(...s.params)
          return { results, meta: { changes: total() - before } }
        })
        db.exec('COMMIT')
        return out
      } catch (e) {
        db.exec('ROLLBACK')
        throw e
      }
    },
  }
  return { db, d1 }
}
