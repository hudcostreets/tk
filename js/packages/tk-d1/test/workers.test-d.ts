/** Compile-time only: a D1 binding fits `D1Like`. */
import { estimate, sync, type D1Like } from '../src/index.js'

export const accepts = (db: D1Database): D1Like => db
export const syncs = (db: D1Database) => sync(db, { table: 't', key: ['k'], cols: ['v'] }, [['a', 1]])
export const estimates = (db: D1Database) => estimate(db, { table: 't', key: ['k'], cols: ['v'] }, [['a', 1]])
