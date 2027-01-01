/**
 * Make a D1 table, or a scope of one, hold exactly the given rows, writing only the rows that differ.
 *
 * Rows go to D1 as JSON parameters, read back through `json_each`, so a chunk of any number of rows is one
 * statement with a few parameters. The comparison runs in SQL against what the table holds at that moment: no
 * mirror to keep in step, and no race with a concurrent sync of the same scope when the statements run in one batch.
 */

/** A value as stored: booleans become 1 and 0, and `Uint8Array`s are BLOBs. */
export type Value = null | number | bigint | string | boolean | Uint8Array

/** A row, as its key columns' values followed by its other columns' values. */
export type Row = readonly Value[]

/** A statement's parameters: JSON text, and the scope's values. */
export type Param = null | number | bigint | string | Uint8Array

export interface Statement {
  sql: string
  params: Param[]
}

export interface SyncTable {
  /** The table's name. */
  table: string
  /**
   * Columns that identify a row within the scope. A UNIQUE index (or the primary key) must cover exactly the scope's
   * columns and these, in any order: the upsert resolves conflicts on it. They use the default BINARY collation.
   */
  key: readonly string[]
  /** The other columns the sync writes and compares. Columns not listed keep their values, or their defaults on insert. */
  cols: readonly string[]
  /** Columns held fixed, e.g. `{ scope: 'ctbk', key: 'tiles/x.pqt' }`. Only rows matching all of them are compared or deleted. */
  scope?: Readonly<Record<string, Value>>
}

export interface SyncOptions {
  /** Most bytes of row JSON per statement (default 500,000; D1 allows 2 MB per value). A longer row gets a chunk of its own. */
  maxChunkBytes?: number
}

export interface Delta {
  /** Rows to insert, or update where they differ from what's stored. */
  upserts: readonly Row[]
  /** Keys of rows to delete, each as the key columns' values. */
  deletes: readonly Row[]
}

const DEFAULT_CHUNK_BYTES = 500_000
const INT64_MIN = -(2n ** 63n)
const INT64_MAX = 2n ** 63n - 1n

const quote = (name: string) => `"${name.replaceAll('"', '""')}"`

/** A value as a statement parameter. */
function toParam(v: Value): Param {
  return typeof v === 'boolean' ? (v ? 1 : 0) : v
}

const HEX = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'))
const hex = (b: Uint8Array) => {
  let s = ''
  for (const x of b) s += HEX[x]
  return s
}

/** 0: NULL, 1: numbers, 2: text, 3: BLOBs, SQLite's order across storage classes. */
function rank(v: Value): number {
  if (v === null) return 0
  if (typeof v === 'string') return 2
  if (v instanceof Uint8Array) return 3
  return 1
}

function compareNumbers(a: number | bigint, b: number | bigint): number {
  if (typeof a === 'bigint' && typeof b === 'bigint') return a < b ? -1 : a > b ? 1 : 0
  if (typeof a === 'bigint' && Number.isInteger(b)) return compareNumbers(a, BigInt(b))
  if (typeof b === 'bigint' && Number.isInteger(a)) return compareNumbers(BigInt(a), b)
  const x = Number(a), y = Number(b)
  return x < y ? -1 : x > y ? 1 : 0
}

/** Compares strings by code point, which is UTF-8 byte order: SQLite's BINARY collation. */
function compareText(a: string, b: string): number {
  let i = 0
  while (i < a.length && i < b.length) {
    const ca = a.codePointAt(i)!, cb = b.codePointAt(i)!
    if (ca !== cb) return ca - cb
    i += ca > 0xffff ? 2 : 1
  }
  return a.length - b.length
}

function compareBytes(a: Uint8Array, b: Uint8Array): number {
  const n = Math.min(a.length, b.length)
  for (let i = 0; i < n; i++) if (a[i] !== b[i]) return a[i]! - b[i]!
  return a.length - b.length
}

/** Compares two values as SQLite does with the BINARY collation. 0 means `a IS b`. */
export function compareValues(a: Value, b: Value): number {
  const ra = rank(a), rb = rank(b)
  if (ra !== rb) return ra - rb
  switch (ra) {
    case 0: return 0
    case 1: return compareNumbers(typeof a === 'boolean' ? +a : (a as number | bigint), typeof b === 'boolean' ? +b : (b as number | bigint))
    case 2: return compareText(a as string, b as string)
    default: return compareBytes(a as Uint8Array, b as Uint8Array)
  }
}

function compareKeys(a: Row, b: Row, n: number): number {
  for (let i = 0; i < n; i++) {
    const c = compareValues(a[i]!, b[i]!)
    if (c) return c
  }
  return 0
}

/** Which of a row's positions hold BLOBs: any `Uint8Array` makes its column a BLOB column, sent as hex. */
function blobColumns(rows: readonly Row[], width: number, names: readonly string[]): boolean[] {
  const blob = Array.from({ length: width }, () => false)
  for (const r of rows) for (let i = 0; i < width; i++) if (r[i] instanceof Uint8Array) blob[i] = true
  for (const r of rows) for (let i = 0; i < width; i++) {
    const v = r[i]
    if (blob[i] && v !== null && !(v instanceof Uint8Array)) throw new Error(`tk-d1: column ${names[i]} holds both BLOBs and ${typeof v}s`)
  }
  return blob
}

function encodeValue(v: Value, name: string): string {
  if (v === null) return 'null'
  if (v instanceof Uint8Array) return `"${hex(v)}"`
  switch (typeof v) {
    case 'number':
      if (!Number.isFinite(v)) throw new Error(`tk-d1: column ${name} has ${v}, which SQLite can't store`)
      // JS prints an integral double past 2^53 as an integer, which SQLite would read as a different INTEGER: keep it a REAL.
      return Number.isInteger(v) && !Number.isSafeInteger(v) ? v.toExponential() : JSON.stringify(v)
    case 'bigint':
      if (v < INT64_MIN || v > INT64_MAX) throw new Error(`tk-d1: column ${name} has ${v}, outside SQLite's 64-bit integers`)
      return v.toString()
    case 'boolean':
      return v ? '1' : '0'
    default:
      return JSON.stringify(v)
  }
}

const encodeRow = (r: Row, names: readonly string[]) => `[${r.map((v, i) => encodeValue(v, names[i]!)).join(',')}]`

function utf8Length(s: string): number {
  let n = 0
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    if (c < 0x80) n += 1
    else if (c < 0x800) n += 2
    else if (c >= 0xd800 && c < 0xdc00) { n += 4; i++ }
    else n += 3
  }
  return n
}

interface Chunk {
  json: string
  /** The first key of the next chunk, as JSON, or undefined for the last chunk. */
  next?: string
}

/** Splits sorted rows into chunks of at most `max` bytes of JSON each, a row at least per chunk. */
function chunk(rows: readonly Row[], names: readonly string[], keyLen: number, max: number): Chunk[] {
  const chunks: { rows: string[]; first: Row }[] = []
  let bytes = Infinity
  for (const r of rows) {
    const json = encodeRow(r, names)
    const n = utf8Length(json) + 1
    if (bytes + n > max) {
      chunks.push({ rows: [], first: r })
      bytes = 1
    }
    chunks.at(-1)!.rows.push(json)
    bytes += n
  }
  return chunks.map((c, i) => {
    const next = chunks[i + 1]
    const out: Chunk = { json: `[${c.rows.join(',')}]` }
    if (next) out.next = encodeRow(next.first.slice(0, keyLen), names)
    return out
  })
}

/** Checks a table's shape and rows, and returns them sorted by key. */
function prepare(t: SyncTable, rows: readonly Row[], what: 'rows' | 'keys'): Row[] {
  const width = what === 'rows' ? t.key.length + t.cols.length : t.key.length
  if (!t.key.length) throw new Error(`tk-d1: ${t.table} has no key columns`)
  const names = [...t.key, ...t.cols, ...Object.keys(t.scope ?? {})]
  const dup = names.find((n, i) => names.indexOf(n) !== i)
  if (dup !== undefined) throw new Error(`tk-d1: column ${dup} is listed twice in ${t.table}'s key, cols and scope`)
  for (const r of rows) {
    if (r.length !== width) throw new Error(`tk-d1: a row of ${t.table} has ${r.length} values, expected ${width}`)
    for (let i = 0; i < t.key.length; i++) if (r[i] === null) throw new Error(`tk-d1: a row of ${t.table} has a NULL key (${t.key[i]})`)
  }
  const sorted = [...rows].sort((a, b) => compareKeys(a, b, t.key.length))
  for (let i = 1; i < sorted.length; i++) {
    if (!compareKeys(sorted[i - 1]!, sorted[i]!, t.key.length)) {
      throw new Error(`tk-d1: two rows of ${t.table} have the key ${encodeRow(sorted[i]!.slice(0, t.key.length), t.key)}`)
    }
  }
  return sorted
}

/** SQL for the pieces every statement shares. */
function parts(t: SyncTable, blob: boolean[]) {
  const table = quote(t.table)
  const scope = Object.entries(t.scope ?? {})
  const names = [...t.key, ...t.cols]
  /** The expression for position `i` of a JSON row in `src` (a `json_each`'s `value`, or a parameter). */
  const at = (src: string, i: number, path = `$[${i}]`) => {
    const e = `json_extract(${src}, '${path}')`
    return blob[i] ? `unhex(${e})` : e
  }
  const scopeParams = scope.map(([, v]) => toParam(v))
  /** `?2`… hold the scope's values; `?1` is always the chunk's JSON. */
  const scopeWhere = (ref: string) => scope.map(([c], i) => `${ref}${quote(c)} IS ?${i + 2}`)
  const keyList = (ref: string) => {
    const cols = t.key.map(c => `${ref}${quote(c)}`)
    return cols.length === 1 ? cols[0]! : `(${cols.join(', ')})`
  }
  const keyOf = (src: string, path: (i: number) => string) => {
    const vals = t.key.map((_, i) => at(src, i, path(i)))
    return vals.length === 1 ? vals[0]! : `(${vals.join(', ')})`
  }
  return { table, scope, names, at, scopeParams, scopeWhere, keyList, keyOf }
}

function upsert(t: SyncTable, p: ReturnType<typeof parts>, json: string): Statement {
  const cols = [...p.scope.map(([c]) => c), ...p.names].map(quote)
  const vals = [...p.scope.map((_, i) => `?${i + 2}`), ...p.names.map((_, i) => p.at('d.value', i))]
  const conflict = [...p.scope.map(([c]) => c), ...t.key].map(quote).join(', ')
  const onConflict = t.cols.length
    ? `DO UPDATE SET ${t.cols.map(c => `${quote(c)} = excluded.${quote(c)}`).join(', ')} WHERE ${t.cols.map(c => `${p.table}.${quote(c)} IS NOT excluded.${quote(c)}`).join(' OR ')}`
    : 'DO NOTHING'
  return {
    sql: `INSERT INTO ${p.table} (${cols.join(', ')}) SELECT ${vals.join(', ')} FROM json_each(?1) AS d WHERE true ON CONFLICT (${conflict}) ${onConflict}`,
    params: [json, ...p.scopeParams],
  }
}

/** The rows in chunk `i`'s key range that its rows don't have. */
function deletePredicate(t: SyncTable, p: ReturnType<typeof parts>, c: Chunk, first: boolean): { where: string; params: Param[] } {
  const params: Param[] = [c.json, ...p.scopeParams]
  const range: string[] = []
  if (!first) range.push(`${p.keyList('')} >= ${p.keyOf('?1', i => `$[0][${i}]`)}`)
  if (c.next !== undefined) {
    params.push(c.next)
    range.push(`${p.keyList('')} < ${p.keyOf(`?${params.length}`, i => `$[${i}]`)}`)
  }
  const keys = t.key.map((_, i) => p.at('d.value', i)).join(', ')
  return { where: [...p.scopeWhere(''), ...range, `${p.keyList('')} NOT IN (SELECT ${keys} FROM json_each(?1) AS d)`].join(' AND '), params }
}

/** Rows in the scope with a NULL key column: never among the rows synced, so always deleted. */
function nullKeys(t: SyncTable, p: ReturnType<typeof parts>): { where: string; params: Param[] } {
  const nulls = t.key.map(k => `${quote(k)} IS NULL`).join(' OR ')
  const scope = p.scopeWhere('')
  return scope.length
    ? { where: `${scope.join(' AND ')} AND (${nulls})`, params: [null, ...p.scopeParams] }
    : { where: nulls, params: [] }
}

/** Every row in the scope. The scope's values stay at `?2`…, with `?1` unused. */
function scopeOnly(p: ReturnType<typeof parts>): { where: string; params: Param[] } {
  const scope = p.scopeWhere('')
  return scope.length ? { where: ` WHERE ${scope.join(' AND ')}`, params: [null, ...p.scopeParams] } : { where: '', params: [] }
}

/**
 * Statements that make the scope hold exactly `rows` ([...key, ...cols] each): new rows are inserted, rows that differ
 * are updated once, identical rows aren't written, and rows whose key isn't in `rows` are deleted. Run them in one batch.
 */
export function syncStatements(t: SyncTable, rows: readonly Row[], opts: SyncOptions = {}): Statement[] {
  const sorted = prepare(t, rows, 'rows')
  const p = parts(t, blobColumns(sorted, t.key.length + t.cols.length, [...t.key, ...t.cols]))
  const chunks = chunk(sorted, p.names, t.key.length, opts.maxChunkBytes ?? DEFAULT_CHUNK_BYTES)
  if (!chunks.length) {
    const d = scopeOnly(p)
    return [{ sql: `DELETE FROM ${p.table}${d.where}`, params: d.params }]
  }
  const n = nullKeys(t, p)
  return [
    ...chunks.flatMap((c, i) => {
      const d = deletePredicate(t, p, c, i === 0)
      return [upsert(t, p, c.json), { sql: `DELETE FROM ${p.table} WHERE ${d.where}`, params: d.params }]
    }),
    { sql: `DELETE FROM ${p.table} WHERE ${n.where}`, params: n.params },
  ]
}

/**
 * Statements that count what `syncStatements` would write, without writing: each returns one row of
 * `{ inserts, updates, deletes }`, for a chunk or for the rows with NULL keys.
 */
export function estimateStatements(t: SyncTable, rows: readonly Row[], opts: SyncOptions = {}): Statement[] {
  const sorted = prepare(t, rows, 'rows')
  const p = parts(t, blobColumns(sorted, t.key.length + t.cols.length, [...t.key, ...t.cols]))
  const chunks = chunk(sorted, p.names, t.key.length, opts.maxChunkBytes ?? DEFAULT_CHUNK_BYTES)
  if (!chunks.length) {
    const d = scopeOnly(p)
    return [{ sql: `SELECT 0 AS inserts, 0 AS updates, (SELECT count(*) FROM ${p.table}${d.where}) AS deletes`, params: d.params }]
  }
  const match = [...p.scopeWhere('s.'), ...t.key.map((k, i) => `s.${quote(k)} = ${p.at('d.value', i)}`)].join(' AND ')
  const differs = t.cols.map((c, j) => `s.${quote(c)} IS NOT ${p.at('d.value', t.key.length + j)}`).join(' OR ')
  const n = nullKeys(t, p)
  return [...chunks.map((c, i) => {
    const d = deletePredicate(t, p, c, i === 0)
    const inserts = `SELECT count(*) FROM json_each(?1) AS d WHERE NOT EXISTS (SELECT 1 FROM ${p.table} AS s WHERE ${match})`
    const updates = t.cols.length
      ? `SELECT count(*) FROM json_each(?1) AS d CROSS JOIN ${p.table} AS s ON ${match} WHERE ${differs}`
      : 'SELECT 0'
    return {
      sql: `SELECT (${inserts}) AS inserts, (${updates}) AS updates, (SELECT count(*) FROM ${p.table} WHERE ${d.where}) AS deletes`,
      params: d.params,
    }
  }), { sql: `SELECT 0 AS inserts, 0 AS updates, (SELECT count(*) FROM ${p.table} WHERE ${n.where}) AS deletes`, params: n.params }]
}

/**
 * Statements that write only a known difference: `upserts` through the same guarded upsert (so a stale prior state never
 * causes a needless write), and `deletes` by key. For a scope too big to send whole, diffed with `diffRows` against a
 * snapshot or mirror the caller keeps.
 */
export function deltaStatements(t: SyncTable, delta: Delta, opts: SyncOptions = {}): Statement[] {
  const max = opts.maxChunkBytes ?? DEFAULT_CHUNK_BYTES
  const ups = prepare(t, delta.upserts, 'rows')
  const dels = prepare(t, delta.deletes, 'keys')
  const upP = parts(t, blobColumns(ups, t.key.length + t.cols.length, [...t.key, ...t.cols]))
  const delP = parts({ ...t, cols: [] }, blobColumns(dels, t.key.length, t.key))
  const keys = t.key.map((_, i) => delP.at('d.value', i)).join(', ')
  const scope = delP.scopeWhere('')
  return [
    ...chunk(ups, upP.names, t.key.length, max).map(c => upsert(t, upP, c.json)),
    ...chunk(dels, t.key, t.key.length, max).map(c => ({
      sql: `DELETE FROM ${delP.table} WHERE ${[...scope, `${delP.keyList('')} IN (SELECT ${keys} FROM json_each(?1) AS d)`].join(' AND ')}`,
      params: [c.json, ...delP.scopeParams],
    })),
  ]
}

/** Compares a prior state with the desired one by key: rows that are new or differ, and keys no longer wanted. */
export function diffRows(t: SyncTable, prior: readonly Row[], desired: readonly Row[]): { upserts: Row[]; deletes: Row[] } {
  const n = t.key.length
  const before = prepare(t, prior, 'rows')
  const after = prepare(t, desired, 'rows')
  const upserts: Row[] = []
  const deletes: Row[] = []
  let i = 0, j = 0
  while (i < before.length || j < after.length) {
    const b = before[i], a = after[j]
    const c = !b ? 1 : !a ? -1 : compareKeys(b, a, n)
    if (c < 0) { deletes.push(b!.slice(0, n)); i++ }
    else if (c > 0) { upserts.push(a!); j++ }
    else {
      if (a!.some((v, k) => k >= n && compareValues(v, b![k]!) !== 0)) upserts.push(a!)
      i++; j++
    }
  }
  return { upserts, deletes }
}
