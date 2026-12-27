import { expect, test } from 'vitest'
import { meterCronRowsRead, meterRowsRead, rowsRead, RowsRead, type D1Counted, type D1Like, type D1Statement, type OverBudget } from '../src/index.js'

/** A D1 stand-in: each SQL string has fixed rows and a fixed rows-read count. Records what `batch` was given. */
function fakeD1(tables: Record<string, { rows: Record<string, unknown>[]; read: number }>) {
  const batched: D1Statement[][] = []
  const statement = (sql: string, bound: unknown[] = []): D1Statement => {
    const result = async (): Promise<D1Counted> => {
      const table = tables[sql]
      if (!table) throw new Error(`unknown sql: ${sql}`)
      return { results: table.rows, meta: { rows_read: table.read } }
    }
    return {
      bind: (...values) => statement(sql, [...bound, ...values]),
      all: result,
      run: result,
      first: async () => { throw new Error('`first` should run as `all`') },
    }
  }
  const db = {
    prepare: (sql: string) => statement(sql),
    batch: async (stmts: D1Statement[]) => {
      batched.push(stmts)
      return Promise.all(stmts.map(s => s.all()))
    },
    withSession: () => db,
  }
  return { db, batched }
}

const TABLES = {
  'SELECT * FROM crashes WHERE cc = ?': { rows: [{ id: 1, cc: 9 }, { id: 2, cc: 9 }], read: 2 },
  'SELECT count(*) AS n FROM crashes': { rows: [{ n: 7_100_000 }], read: 7_100_000 },
  'UPDATE runs SET done = 1': { rows: [], read: 1 },
  'SELECT * FROM crashes WHERE id = ?': { rows: [], read: 1 },
}

test('`wrap` counts `all`, `run` and `first`, with the SQL of each, through `bind`', async () => {
  const meter = new RowsRead()
  const db = meter.wrap(fakeD1(TABLES).db)
  expect((await db.prepare('SELECT * FROM crashes WHERE cc = ?').bind(9).all()).results).toEqual([{ id: 1, cc: 9 }, { id: 2, cc: 9 }])
  await db.prepare('UPDATE runs SET done = 1').run()
  expect(await db.prepare('SELECT count(*) AS n FROM crashes').first('n')).toBe(7_100_000)
  expect(await db.prepare('SELECT * FROM crashes WHERE cc = ?').bind(9).first()).toEqual({ id: 1, cc: 9 })
  expect(await db.prepare('SELECT * FROM crashes WHERE id = ?').bind(3).first()).toBe(null)
  expect(meter.total).toBe(7_100_006)
  expect(meter.queries).toEqual([
    { sql: 'SELECT * FROM crashes WHERE cc = ?', rows_read: 2 },
    { sql: 'UPDATE runs SET done = 1', rows_read: 1 },
    { sql: 'SELECT count(*) AS n FROM crashes', rows_read: 7_100_000 },
    { sql: 'SELECT * FROM crashes WHERE cc = ?', rows_read: 2 },
    { sql: 'SELECT * FROM crashes WHERE id = ?', rows_read: 1 },
  ])
})

test('`batch` counts each statement, and gives D1 its own statements, not the wrappers', async () => {
  const meter = new RowsRead()
  const { db: raw, batched } = fakeD1(TABLES)
  const db = meter.wrap(raw)
  const stmts = [db.prepare('SELECT * FROM crashes WHERE cc = ?').bind(9), db.prepare('UPDATE runs SET done = 1')]
  const results = await db.batch(stmts)
  expect(results.map(r => r.meta?.rows_read)).toEqual([2, 1])
  expect(meter.queries).toEqual([
    { sql: 'SELECT * FROM crashes WHERE cc = ?', rows_read: 2 },
    { sql: 'UPDATE runs SET done = 1', rows_read: 1 },
  ])
  expect(batched.length).toBe(1)
  expect(batched[0]?.map(s => stmts.includes(s))).toEqual([false, false])
})

test('a session from `withSession` is counted too', async () => {
  const meter = new RowsRead()
  const db = meter.wrap(fakeD1(TABLES).db)
  await db.withSession().prepare('UPDATE runs SET done = 1').run()
  expect(meter.total).toBe(1)
})

interface Env { CRASHES_DB: D1Like; OTHER_DB: D1Like; NAME: string }

function handler(sql: keyof typeof TABLES) {
  return async (_request: Request, env: Env) => {
    const { results } = await env.CRASHES_DB.prepare(sql).all()
    await env.OTHER_DB.prepare('UPDATE runs SET done = 1').run()
    return Response.json(results)
  }
}

const env = (): Env => ({ CRASHES_DB: fakeD1(TABLES).db, OTHER_DB: fakeD1(TABLES).db, NAME: 'crashes' })

test('`meterRowsRead` says how many rows each request read, over every binding named', async () => {
  const reports: OverBudget[] = []
  const handle = meterRowsRead(handler('SELECT * FROM crashes WHERE cc = ?'), { bindings: ['CRASHES_DB', 'OTHER_DB'], over: r => reports.push(r) })
  const res = await handle(new Request('https://api.test/crashes?cc=9'), env())
  expect(rowsRead(res)).toBe(3)
  expect(await res.json()).toEqual([{ id: 1, cc: 9 }, { id: 2, cc: 9 }])
  expect(reports).toEqual([])
})

test('`meterRowsRead` reports a request over its route\'s budget, with each query', async () => {
  const reports: OverBudget[] = []
  const handle = meterRowsRead(handler('SELECT count(*) AS n FROM crashes'), {
    bindings: ['CRASHES_DB', 'OTHER_DB'],
    budget: url => (url.pathname === '/count' ? 25_000 : 100),
    over: r => reports.push(r),
  })
  const res = await handle(new Request('https://api.test/count?before=2026-01-01'), env())
  expect(rowsRead(res)).toBe(7_100_001)
  expect(reports).toEqual([{
    path: '/count',
    search: '?before=2026-01-01',
    rows_read: 7_100_001,
    budget: 25_000,
    queries: [
      { sql: 'SELECT count(*) AS n FROM crashes', rows_read: 7_100_000 },
      { sql: 'UPDATE runs SET done = 1', rows_read: 1 },
    ],
  }])
})

test('`meterRowsRead` copies a response whose headers can\'t change', async () => {
  const handle = meterRowsRead(async () => Response.redirect('https://elsewhere.test/', 302), { bindings: [] })
  const res = await handle(new Request('https://api.test/'), env())
  expect({ status: res.status, location: res.headers.get('location'), rows: rowsRead(res) }).toEqual({ status: 302, location: 'https://elsewhere.test/', rows: 0 })
})

test('`rowsRead` is null without the header', () => {
  expect(rowsRead(new Response('x'))).toBe(null)
})

const later = () => new Promise(resolve => setTimeout(resolve, 5))

/** An `ExecutionContext` stand-in that keeps what's passed to `waitUntil`. */
function fakeCtx() {
  const waits: Promise<unknown>[] = []
  return { ctx: { waitUntil: (p: Promise<unknown>) => { waits.push(p) } }, drain: async () => { for (let i = 0; i < waits.length; i++) await waits[i] } }
}

test('`meterRowsRead` counts work deferred with `waitUntil` toward the budget, not the header', async () => {
  const reports: OverBudget[] = []
  const handle = meterRowsRead(async (_request: Request, env: Env, ctx: { waitUntil(p: Promise<unknown>): void }) => {
    await env.CRASHES_DB.prepare('UPDATE runs SET done = 1').run()
    // Deferred work that defers more in turn, as a cache write might. It starts later, as a real query would finish
    ctx.waitUntil(later().then(() => env.CRASHES_DB.prepare('SELECT * FROM crashes WHERE cc = ?').bind(9).all()).then(() => {
      ctx.waitUntil(env.CRASHES_DB.prepare('SELECT count(*) AS n FROM crashes').all())
    }))
    return new Response('ok')
  }, { bindings: ['CRASHES_DB'], budget: 100, over: r => reports.push(r) })
  const { ctx, drain } = fakeCtx()
  const res = await handle(new Request('https://api.test/cached'), env(), ctx)
  expect(rowsRead(res)).toBe(1)
  expect(reports).toEqual([])
  await drain()
  expect(reports).toEqual([{
    path: '/cached',
    search: '',
    rows_read: 7_100_003,
    budget: 100,
    queries: [
      { sql: 'UPDATE runs SET done = 1', rows_read: 1 },
      { sql: 'SELECT * FROM crashes WHERE cc = ?', rows_read: 2 },
      { sql: 'SELECT count(*) AS n FROM crashes', rows_read: 7_100_000 },
    ],
  }])
})

test('`meterCronRowsRead` reports a run over its budget, by its time, deferred work included', async () => {
  const reports: OverBudget[] = []
  const scheduled = meterCronRowsRead(async (_controller: { cron: string; scheduledTime: number }, env: Env, ctx: { waitUntil(p: Promise<unknown>): void }) => {
    await env.CRASHES_DB.prepare('SELECT * FROM crashes WHERE cc = ?').bind(9).all()
    ctx.waitUntil(env.OTHER_DB.prepare('UPDATE runs SET done = 1').run())
  }, {
    bindings: ['CRASHES_DB', 'OTHER_DB'],
    // A minutely cron that does more on the hour
    budget: ({ scheduledTime }) => (new Date(scheduledTime).getUTCMinutes() === 0 ? 1_000 : 2),
    over: r => reports.push(r),
  })
  const hourly = fakeCtx()
  await scheduled({ cron: '* * * * *', scheduledTime: Date.UTC(2026, 11, 27, 16, 0) }, env(), hourly.ctx)
  await hourly.drain()
  const minutely = fakeCtx()
  await scheduled({ cron: '* * * * *', scheduledTime: Date.UTC(2026, 11, 27, 16, 23) }, env(), minutely.ctx)
  expect(reports).toEqual([])
  await minutely.drain()
  expect(reports).toEqual([{
    cron: '* * * * *',
    rows_read: 3,
    budget: 2,
    queries: [
      { sql: 'SELECT * FROM crashes WHERE cc = ?', rows_read: 2 },
      { sql: 'UPDATE runs SET done = 1', rows_read: 1 },
    ],
  }])
})

test('without a context, `meterCronRowsRead` checks the budget as soon as the run ends', async () => {
  const reports: OverBudget[] = []
  const scheduled = meterCronRowsRead(async (_controller: { cron: string }, env: Env) => {
    await env.CRASHES_DB.prepare('SELECT count(*) AS n FROM crashes').all()
  }, { bindings: ['CRASHES_DB'], over: r => reports.push(r) })
  await scheduled({ cron: '* * * * *' }, env())
  expect(reports.map(r => r.rows_read)).toEqual([7_100_000])
})

test('a binding the env lacks is skipped', async () => {
  const handle = meterRowsRead(async (_request: Request, env: { DB?: D1Like }) => new Response(env.DB ? 'db' : 'none'), { bindings: ['DB'] })
  const res = await handle(new Request('https://api.test/'), {})
  expect({ body: await res.text(), rows: rowsRead(res) }).toEqual({ body: 'none', rows: 0 })
})

test('a result without `meta`, as from a test fake, counts as 0 rows', async () => {
  const meter = new RowsRead()
  const statement: D1Statement = { bind: () => statement, all: async () => ({ results: [{ id: 1 }] }), run: async () => ({ results: [] }), first: async () => null }
  const fake: D1Like = { prepare: () => statement, batch: async () => [{ results: [] }] }
  const db = meter.wrap(fake)
  expect(await db.prepare('SELECT id FROM t').first('id')).toBe(1)
  await db.batch([db.prepare('DELETE FROM t')])
  expect(meter.queries).toEqual([{ sql: 'SELECT id FROM t', rows_read: 0 }, { sql: 'DELETE FROM t', rows_read: 0 }])
})
