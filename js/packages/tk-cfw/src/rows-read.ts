/**
 * D1 bills rows read, and a query whose plan looks indexed can still read a whole table: crashes' count said
 * `SEARCH crashes USING INDEX dt_severity (dt<?)` and read all 7.1M crashes on every page view. D1 can't be told to
 * refuse such a query, so count what each request reads instead, from each statement's `meta.rows_read`.
 */

/** A statement's result, as far as counting goes. D1 always returns `meta`; test fakes may not, and count as 0. */
export interface D1Counted {
  results: unknown[]
  meta?: { rows_read?: number }
}

/**
 * The parts of a D1 statement this module uses. Structural, so that any `D1PreparedStatement` fits, whichever version
 * of `@cloudflare/workers-types` it comes from, and so do fakes in tests.
 */
export interface D1Statement {
  bind(...values: unknown[]): D1Statement
  all(): Promise<D1Counted>
  run(): Promise<D1Counted>
  first(column?: string): Promise<unknown>
}

/** A D1 binding (or a session from `withSession`), as far as counting goes. */
export interface D1Like {
  prepare(sql: string): D1Statement
  batch(statements: D1Statement[]): Promise<D1Counted[]>
}

export interface QueryRows {
  sql: string
  rows_read: number
}

/** Rows read, summed over the statements run through the bindings it has wrapped. */
export class RowsRead {
  total = 0
  queries: QueryRows[] = []
  readonly #statements = new WeakMap<object, { target: D1Statement; sql: string }>()

  add(sql: string, rowsRead: number): void {
    this.total += rowsRead
    this.queries.push({ sql, rows_read: rowsRead })
  }

  /**
   * `db`, with every `all()`, `run()`, `first()` and `batch()` counted. `first()` runs as `all()`: D1 runs the whole
   * query either way, and only `all()` returns `meta`. `raw()` and `exec()` aren't counted, since D1 returns no
   * `meta` for them. A session from `withSession()` is counted too.
   */
  wrap<D extends D1Like>(db: D): D {
    const meter = this
    const statements = this.#statements
    const wrapStatement = (target: D1Statement, sql: string): D1Statement => {
      const proxy = new Proxy(target, {
        get(stmt, prop) {
          if (prop === 'bind') return (...values: unknown[]) => wrapStatement(stmt.bind(...values), sql)
          if (prop === 'all' || prop === 'run') {
            return async () => {
              const result = await stmt[prop]()
              meter.add(sql, result.meta?.rows_read ?? 0)
              return result
            }
          }
          if (prop === 'first') {
            return async (column?: string) => {
              const result = await stmt.all()
              meter.add(sql, result.meta?.rows_read ?? 0)
              const row = (result.results[0] ?? null) as Record<string, unknown> | null
              return column === undefined ? row : row?.[column] ?? null
            }
          }
          return own(stmt, prop)
        },
      })
      statements.set(proxy, { target, sql })
      return proxy
    }
    return new Proxy(db, {
      get(target, prop) {
        if (prop === 'prepare') return (sql: string) => wrapStatement(target.prepare(sql), sql)
        if (prop === 'batch') {
          return async (stmts: D1Statement[]) => {
            // D1's own `batch` gets its own statements back, not the proxies
            const known = stmts.map(s => statements.get(s) ?? { target: s, sql: '?' })
            const results = await target.batch(known.map(k => k.target))
            results.forEach((result, i) => meter.add(known[i]?.sql ?? '?', result.meta?.rows_read ?? 0))
            return results
          }
        }
        if (prop === 'withSession') {
          return (...args: unknown[]) => meter.wrap((target as unknown as { withSession(...a: unknown[]): D1Like }).withSession(...args))
        }
        return own(target, prop)
      },
    })
  }
}

function own(target: object, prop: string | symbol): unknown {
  const value: unknown = Reflect.get(target, prop)
  return typeof value === 'function' ? value.bind(target) : value
}

/** The response header that says how many D1 rows the request read. */
export const ROWS_READ_HEADER = 'X-D1-Rows-Read'

/** The rows a response says its request read (`ROWS_READ_HEADER`), for tests; `null` without the header. */
export function rowsRead(response: Response): number | null {
  const value = response.headers.get(ROWS_READ_HEADER)
  return value === null ? null : Number(value)
}

/** A request or cron run that read more rows than its budget. */
export type OverBudget = {
  rows_read: number
  budget: number
  queries: QueryRows[]
} & ({ path: string; search: string } | { cron: string })

export interface MeterOptions<E, K> {
  /** The env's D1 bindings to count. One the env lacks is skipped. */
  bindings: readonly (keyof E & string)[]
  /** Rows a run may read: one number, or per run (from the request's URL, or the cron's controller). 50,000 by default. */
  budget?: number | ((key: K) => number)
  /** What to do with a run over its budget. By default, `console.warn` it as one line of JSON, for Workers Logs. */
  over?: (report: OverBudget) => void
}

export const DEFAULT_ROWS_BUDGET = 50_000

/** The parts of an `ExecutionContext` this module uses. */
interface WaitUntil {
  waitUntil(promise: Promise<unknown>): void
}

/**
 * A run of a handler: the env with its D1 bindings counted, and a context whose `waitUntil` work is tracked, so that
 * `settled` resolves once that work has finished, including work it started in turn.
 */
function meter<E extends object, C>(env: E, ctx: C | undefined, bindings: readonly (keyof E & string)[]) {
  const rows = new RowsRead()
  const metered = { ...env }
  // A binding the env lacks (an optional one) is left out
  for (const name of bindings) if (env[name]) metered[name] = rows.wrap(env[name] as unknown as D1Like) as E[typeof name]
  const pending: Promise<unknown>[] = []
  const waits = (c: unknown): c is WaitUntil => typeof (c as WaitUntil | undefined)?.waitUntil === 'function'
  const context = waits(ctx)
    ? new Proxy(ctx, {
      get(target, prop) {
        if (prop === 'waitUntil') {
          return (promise: Promise<unknown>) => {
            pending.push(promise)
            target.waitUntil(promise)
          }
        }
        return own(target, prop)
      },
    })
    : ctx
  async function settled(): Promise<void> {
    for (let done = 0; done < pending.length;) {
      const batch = pending.slice(done)
      done = pending.length
      await Promise.allSettled(batch)
    }
  }
  /** Run `check` now, or, if the handler deferred work with `waitUntil`, once that work has finished. */
  function after(check: () => void): void {
    if (pending.length && waits(ctx)) ctx.waitUntil(settled().then(check))
    else check()
  }
  return { rows, metered, context: context as C, after }
}

/**
 * `handle`, counting the D1 rows each request reads through `bindings`. Every response says how many it had read by
 * the time it was sent (`ROWS_READ_HEADER`). A request over its budget is reported, with each query's count, once any
 * work it deferred with `ctx.waitUntil` has finished too. `ctx` is optional, so tests can call it with a request and an
 * env alone.
 */
export function meterRowsRead<E extends object, C = unknown>(
  handle: (request: Request, env: E, ctx: C) => Promise<Response>,
  { bindings, budget = DEFAULT_ROWS_BUDGET, over = warn }: MeterOptions<E, URL>,
): (request: Request, env: E, ctx?: C) => Promise<Response> {
  return async (request, env, ctx) => {
    const { rows, metered, context, after } = meter(env, ctx, bindings)
    const response = withHeader(await handle(request, metered, context), ROWS_READ_HEADER, String(rows.total))
    const url = new URL(request.url)
    const limit = typeof budget === 'number' ? budget : budget(url)
    after(() => {
      if (rows.total > limit) over({ path: url.pathname, search: url.search, rows_read: rows.total, budget: limit, queries: rows.queries })
    })
    return response
  }
}

/**
 * A `scheduled` handler, counting the D1 rows each run reads through `bindings`, including work it deferred with
 * `ctx.waitUntil`. A run over its budget is reported, with each query's count. `budget` gets the controller, so it can
 * depend on the cron (a Worker with several) or the time (a minutely cron that does more on the hour).
 */
export function meterCronRowsRead<E extends object, S extends { cron: string }, C = unknown>(
  handle: (controller: S, env: E, ctx: C) => Promise<void>,
  { bindings, budget = DEFAULT_ROWS_BUDGET, over = warn }: MeterOptions<E, S>,
): (controller: S, env: E, ctx?: C) => Promise<void> {
  return async (controller, env, ctx) => {
    const { rows, metered, context, after } = meter(env, ctx, bindings)
    await handle(controller, metered, context)
    const limit = typeof budget === 'number' ? budget : budget(controller)
    after(() => {
      if (rows.total > limit) over({ cron: controller.cron, rows_read: rows.total, budget: limit, queries: rows.queries })
    })
  }
}

function warn(report: OverBudget): void {
  console.warn(JSON.stringify({ msg: 'd1 rows read over budget', ...report }))
}

/** `response` with `name` set; copied first if its headers can't change (one from `fetch()`, or a redirect). */
function withHeader(response: Response, name: string, value: string): Response {
  try {
    response.headers.set(name, value)
    return response
  } catch {
    const copy = new Response(response.body, response)
    copy.headers.set(name, value)
    return copy
  }
}
