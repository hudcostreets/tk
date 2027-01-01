import { expect, test } from 'vitest'
import { compareValues, deltaStatements, diffRows, estimate, runBatch, sync, syncStatements, type Row, type SyncTable, type Value } from '../src/index.js'
import { local } from './local.js'

const RGS = 'CREATE TABLE rgs (file TEXT NOT NULL, rg INTEGER NOT NULL, start INTEGER, n INTEGER, stats TEXT, UNIQUE (file, rg))'
const rgs = (file: string): SyncTable => ({ table: 'rgs', key: ['rg'], cols: ['start', 'n', 'stats'], scope: { file } })
const A = rgs('a.pqt')

/** Row groups `from`…`to - 1`, with `stats` from `stats`. */
const rows = (from: number, to: number, stats = (i: number) => `s${i}`): Row[] =>
  Array.from({ length: to - from }, (_, j) => [from + j, (from + j) * 100, 100, stats(from + j)])

function stored(db: ReturnType<typeof local>['db'], file: string): Value[][] {
  return db.prepare('SELECT rg, start, n, stats FROM rgs WHERE file = ? ORDER BY rg').all(file)
    .map(r => [r.rg, r.start, r.n, r.stats] as Value[])
}

for (const maxChunkBytes of [500_000, 30]) {
  test(`rows written for each kind of re-sync, with chunks of at most ${maxChunkBytes} bytes`, async () => {
    const { db, d1 } = local(RGS)
    const opts = { maxChunkBytes }
    await sync(d1, rgs('b.pqt'), rows(0, 5), opts)
    const steps: [string, Row[]][] = [
      ['first', rows(0, 12)],
      ['identical', rows(0, 12)],
      ['2 changed', rows(0, 12, i => (i === 3 || i === 7 ? `t${i}` : `s${i}`))],
      ['3 added', rows(0, 15, i => (i === 3 || i === 7 ? `t${i}` : `s${i}`))],
      ['last 4 gone', rows(0, 11, i => (i === 3 || i === 7 ? `t${i}` : `s${i}`))],
      ['replayed', rows(0, 11, i => (i === 3 || i === 7 ? `t${i}` : `s${i}`))],
    ]
    const seen: [string, { inserts: number; updates: number; deletes: number }, number][] = []
    for (const [name, want] of steps) {
      const est = await estimate(d1, A, want, opts)
      const { written } = await sync(d1, A, want, opts)
      expect(stored(db, 'a.pqt')).toEqual(want)
      seen.push([name, est, written])
    }
    expect(seen).toEqual([
      ['first', { inserts: 12, updates: 0, deletes: 0 }, 12],
      ['identical', { inserts: 0, updates: 0, deletes: 0 }, 0],
      ['2 changed', { inserts: 0, updates: 2, deletes: 0 }, 2],
      ['3 added', { inserts: 3, updates: 0, deletes: 0 }, 3],
      ['last 4 gone', { inserts: 0, updates: 0, deletes: 4 }, 4],
      ['replayed', { inserts: 0, updates: 0, deletes: 0 }, 0],
    ])
    expect(stored(db, 'b.pqt')).toEqual(rows(0, 5))
  })
}

test('the statements, for two rows in one chunk', () => {
  expect(syncStatements(A, [[1, 100, 100, 's1'], [0, 0, 100, null]])).toEqual([
    {
      sql: `INSERT INTO "rgs" ("file", "rg", "start", "n", "stats") SELECT ?2, json_extract(d.value, '$[0]'), json_extract(d.value, '$[1]'), json_extract(d.value, '$[2]'), json_extract(d.value, '$[3]') FROM json_each(?1) AS d WHERE true ON CONFLICT ("file", "rg") DO UPDATE SET "start" = excluded."start", "n" = excluded."n", "stats" = excluded."stats" WHERE "rgs"."start" IS NOT excluded."start" OR "rgs"."n" IS NOT excluded."n" OR "rgs"."stats" IS NOT excluded."stats"`,
      params: ['[[0,0,100,null],[1,100,100,"s1"]]', 'a.pqt'],
    },
    {
      sql: `DELETE FROM "rgs" WHERE "file" IS ?2 AND "rg" NOT IN (SELECT json_extract(d.value, '$[0]') FROM json_each(?1) AS d)`,
      params: ['[[0,0,100,null],[1,100,100,"s1"]]', 'a.pqt'],
    },
    { sql: 'DELETE FROM "rgs" WHERE "file" IS ?2 AND ("rg" IS NULL)', params: [null, 'a.pqt'] },
  ])
})

test('chunks own key ranges; an integral double past 2^53 stays a REAL', () => {
  const T: SyncTable = { table: 't', key: ['a', 'b'], cols: ['v'] }
  expect(syncStatements(T, [[1, 'x', 2 ** 60], [2, 'y', 3], [3, 'z', null]], { maxChunkBytes: 20 })).toEqual([
    { sql: `INSERT INTO "t" ("a", "b", "v") SELECT json_extract(d.value, '$[0]'), json_extract(d.value, '$[1]'), json_extract(d.value, '$[2]') FROM json_each(?1) AS d WHERE true ON CONFLICT ("a", "b") DO UPDATE SET "v" = excluded."v" WHERE "t"."v" IS NOT excluded."v"`, params: ['[[1,"x",1.152921504606847e+18]]'] },
    { sql: `DELETE FROM "t" WHERE ("a", "b") < (json_extract(?2, '$[0]'), json_extract(?2, '$[1]')) AND ("a", "b") NOT IN (SELECT json_extract(d.value, '$[0]'), json_extract(d.value, '$[1]') FROM json_each(?1) AS d)`, params: ['[[1,"x",1.152921504606847e+18]]', '[2,"y"]'] },
    { sql: `INSERT INTO "t" ("a", "b", "v") SELECT json_extract(d.value, '$[0]'), json_extract(d.value, '$[1]'), json_extract(d.value, '$[2]') FROM json_each(?1) AS d WHERE true ON CONFLICT ("a", "b") DO UPDATE SET "v" = excluded."v" WHERE "t"."v" IS NOT excluded."v"`, params: ['[[2,"y",3]]'] },
    { sql: `DELETE FROM "t" WHERE ("a", "b") >= (json_extract(?1, '$[0][0]'), json_extract(?1, '$[0][1]')) AND ("a", "b") < (json_extract(?2, '$[0]'), json_extract(?2, '$[1]')) AND ("a", "b") NOT IN (SELECT json_extract(d.value, '$[0]'), json_extract(d.value, '$[1]') FROM json_each(?1) AS d)`, params: ['[[2,"y",3]]', '[3,"z"]'] },
    { sql: `INSERT INTO "t" ("a", "b", "v") SELECT json_extract(d.value, '$[0]'), json_extract(d.value, '$[1]'), json_extract(d.value, '$[2]') FROM json_each(?1) AS d WHERE true ON CONFLICT ("a", "b") DO UPDATE SET "v" = excluded."v" WHERE "t"."v" IS NOT excluded."v"`, params: ['[[3,"z",null]]'] },
    { sql: `DELETE FROM "t" WHERE ("a", "b") >= (json_extract(?1, '$[0][0]'), json_extract(?1, '$[0][1]')) AND ("a", "b") NOT IN (SELECT json_extract(d.value, '$[0]'), json_extract(d.value, '$[1]') FROM json_each(?1) AS d)`, params: ['[[3,"z",null]]'] },
    { sql: 'DELETE FROM "t" WHERE "a" IS NULL OR "b" IS NULL', params: [] },
  ])
})

test('an empty sync deletes the whole scope, and nothing else', async () => {
  const { db, d1 } = local(RGS)
  await sync(d1, A, rows(0, 4))
  await sync(d1, rgs('b.pqt'), rows(0, 2))
  expect(syncStatements(A, [])).toEqual([{ sql: 'DELETE FROM "rgs" WHERE "file" IS ?2', params: [null, 'a.pqt'] }])
  expect(await estimate(d1, A, [])).toEqual({ inserts: 0, updates: 0, deletes: 4 })
  expect((await sync(d1, A, [])).written).toBe(4)
  expect(stored(db, 'a.pqt')).toEqual([])
  expect(stored(db, 'b.pqt')).toEqual(rows(0, 2))
  expect(syncStatements({ table: 'rgs', key: ['file', 'rg'], cols: [] }, [])).toEqual([{ sql: 'DELETE FROM "rgs"', params: [] }])
})

/** Keys whose order by code point (SQLite's BINARY) differs from JS's default order by UTF-16 unit: U+E000 sorts before U+1F600 in SQLite, after it in JS. */
const KEYS = ['a', 'z', 'é', '\uE000', '😀', '😀a', '']

test('text keys sort as SQLite sorts them, so chunk ranges agree with SQLite', async () => {
  const { db, d1 } = local('CREATE TABLE names (k TEXT PRIMARY KEY, v INTEGER)')
  const T: SyncTable = { table: 'names', key: ['k'], cols: ['v'] }
  const all: Row[] = KEYS.map((k, i) => [k, i])
  const opts = { maxChunkBytes: 1 }
  expect((await sync(d1, T, all, opts)).written).toBe(7)
  const order = db.prepare('SELECT k FROM names ORDER BY k').all().map(r => r.k)
  expect(order).toEqual(['', 'a', 'z', 'é', '\uE000', '😀', '😀a'])
  expect([...KEYS].sort((a, b) => compareValues(a, b))).toEqual(order)
  expect([...KEYS].sort()).toEqual(['', 'a', 'z', 'é', '😀', '😀a', '\uE000'])
  expect(syncStatements(T, all, opts).length).toBe(15)
  expect((await sync(d1, T, all, opts)).written).toBe(0)
  const less = all.filter(([k]) => k !== '\uE000')
  expect((await sync(d1, T, less, opts)).written).toBe(1)
  expect(db.prepare('SELECT k, v FROM names ORDER BY k').all().map(r => [r.k, r.v])).toEqual(
    [['', 6], ['a', 0], ['z', 1], ['é', 2], ['😀', 4], ['😀a', 5]],
  )
})

test('a composite key, and a stored row with a NULL key column, which is always deleted', async () => {
  const { db, d1 } = local('CREATE TABLE t (a INTEGER, b TEXT, v TEXT, UNIQUE (a, b))')
  const T: SyncTable = { table: 't', key: ['a', 'b'], cols: ['v'] }
  db.prepare('INSERT INTO t VALUES (1, NULL, ?), (NULL, NULL, ?)').run('x', 'y')
  const want: Row[] = [[1, 'a', 'p'], [1, 'b', 'q'], [2, 'a', 'r']]
  for (const maxChunkBytes of [500_000, 1]) {
    expect(await estimate(d1, T, want, { maxChunkBytes })).toEqual(
      maxChunkBytes === 1 ? { inserts: 0, updates: 0, deletes: 0 } : { inserts: 3, updates: 0, deletes: 2 },
    )
    expect((await sync(d1, T, want, { maxChunkBytes })).written).toBe(maxChunkBytes === 1 ? 0 : 5)
    expect(db.prepare('SELECT a, b, v FROM t ORDER BY a, b').all().map(r => [r.a, r.b, r.v])).toEqual(want)
  }
  db.prepare('INSERT INTO t VALUES (2, NULL, ?)').run('z')
  expect((await sync(d1, T, want, { maxChunkBytes: 1 })).written).toBe(1)
})

test('key-only rows: inserted once, never updated', async () => {
  const { db, d1 } = local('CREATE TABLE tags (file TEXT, tag TEXT, PRIMARY KEY (file, tag))')
  const T: SyncTable = { table: 'tags', key: ['tag'], cols: [], scope: { file: 'f' } }
  expect((await sync(d1, T, [['x'], ['y']])).written).toBe(2)
  expect((await sync(d1, T, [['y'], ['x']])).written).toBe(0)
  expect((await sync(d1, T, [['y'], ['z']])).written).toBe(2)
  expect(db.prepare('SELECT tag FROM tags ORDER BY tag').all().map(r => r.tag)).toEqual(['y', 'z'])
})

/** Deterministic doubles across many magnitudes, signs and digit counts. */
const doubles = Array.from({ length: 300 }, (_, i) => Math.sin(i + 1) * 10 ** ((i % 61) - 30) * (i % 7 === 0 ? -1 : 1))

test('values written directly compare equal to the same values synced: floats, bigints, NULLs, booleans, BLOBs', async () => {
  const { db, d1 } = local('CREATE TABLE v (k INTEGER PRIMARY KEY, f REAL, i INTEGER, t TEXT, b BLOB)')
  const T: SyncTable = { table: 'v', key: ['k'], cols: ['f', 'i', 't', 'b'] }
  const big = 2n ** 62n + 1n
  const want: Row[] = doubles.map((f, k) => [k, f, k % 3 ? big - BigInt(k) : null, k % 5 ? `t${k}` : null, k % 4 ? new Uint8Array([k % 256, 0, 255]) : null])
  want.push([1000, 0.1, true, 'é😀"\\\n', new Uint8Array([])])
  const insert = db.prepare('INSERT INTO v VALUES (?, ?, ?, ?, ?)')
  for (const r of want) insert.run(...r.map(v => (typeof v === 'boolean' ? +v : v)) as (number | bigint | string | null | Uint8Array)[])
  expect(await estimate(d1, T, want)).toEqual({ inserts: 0, updates: 0, deletes: 0 })
  expect((await sync(d1, T, want)).written).toBe(0)
  const read = db.prepare('SELECT i FROM v WHERE k = 1')
  read.setReadBigInts(true)
  expect(read.get()).toEqual({ i: big - 1n })
  const next = want.map(r => [...r])
  next[1]![2] = null
  next[3]![3] = 'changed'
  next[5]![4] = new Uint8Array([5, 0, 254])
  next[0]![1] = doubles[0]! * 2
  expect((await sync(d1, T, next)).written).toBe(4)
  expect((await sync(d1, T, next)).written).toBe(0)
})

test('an integral double past 2^53 matches what a binding wrote, in REAL, INTEGER, NUMERIC and untyped columns', async () => {
  const x = -7.682546613236669e16
  const seen: [string, { inserts: number; updates: number; deletes: number }, number, number][] = []
  for (const type of ['REAL', 'INTEGER', 'NUMERIC', '']) {
    const { db, d1 } = local(`CREATE TABLE v (k INTEGER PRIMARY KEY, f ${type})`)
    db.prepare('INSERT INTO v VALUES (1, ?), (2, ?)').run(x, 2 ** 60)
    const T: SyncTable = { table: 'v', key: ['k'], cols: ['f'] }
    const want: Row[] = [[1, x], [2, 2 ** 60]]
    const est = await estimate(d1, T, want)
    const { written } = await sync(d1, T, want)
    const found = Number((db.prepare('SELECT count(*) AS n FROM v WHERE f IN (?, ?)').get(x, 2 ** 60) as { n: number }).n)
    seen.push([type || 'untyped', est, written, found])
  }
  const none = { inserts: 0, updates: 0, deletes: 0 }
  expect(seen).toEqual([['REAL', none, 0, 2], ['INTEGER', none, 0, 2], ['NUMERIC', none, 0, 2], ['untyped', none, 0, 2]])
})

test('a stale prior state costs no extra writes: the upsert still compares with what is stored', async () => {
  const { db, d1 } = local(RGS)
  await sync(d1, A, rows(0, 10))
  const prior = rows(0, 8, i => (i === 5 ? 'old' : `s${i}`))
  const want = rows(0, 10, i => (i === 2 ? 'new' : `s${i}`)).filter(([rg]) => rg !== 6)
  const delta = diffRows(A, prior, want)
  expect(delta).toEqual({ upserts: [[2, 200, 100, 'new'], [5, 500, 100, 's5'], [8, 800, 100, 's8'], [9, 900, 100, 's9']], deletes: [[6]] })
  expect((await runBatch(d1, deltaStatements(A, delta))).perStatement).toEqual([1, 1])
  expect(stored(db, 'a.pqt')).toEqual(want)
})

test('bad rows throw before anything is written', () => {
  const T: SyncTable = { table: 't', key: ['k'], cols: ['v'] }
  expect(() => syncStatements(T, [['a', 1], ['a', 2]])).toThrow('tk-d1: two rows of t have the key ["a"]')
  expect(() => syncStatements(T, [[null, 1]])).toThrow('tk-d1: a row of t has a NULL key (k)')
  expect(() => syncStatements(T, [['a']])).toThrow('tk-d1: a row of t has 1 values, expected 2')
  expect(() => syncStatements(T, [['a', NaN]])).toThrow("tk-d1: column v has NaN, which SQLite can't store")
  expect(() => syncStatements(T, [['a', 2n ** 63n]])).toThrow("tk-d1: column v has 9223372036854775808, outside SQLite's 64-bit integers")
  expect(() => syncStatements(T, [['a', new Uint8Array([1])], ['b', 'x']])).toThrow('tk-d1: column v holds both BLOBs and strings')
  expect(() => syncStatements({ ...T, scope: { v: 1 } }, [])).toThrow("tk-d1: column v is listed twice in t's key, cols and scope")
  expect(() => syncStatements({ ...T, key: [] }, [])).toThrow('tk-d1: t has no key columns')
})
