/**
 * D1 bills rows read, and a query whose plan looks indexed can still read a whole table: crashes' count said
 * `SEARCH crashes USING INDEX dt_severity (dt<?)` and read all 7.1M crashes on every page view. D1 can't be told to
 * refuse such a query, so count what each request reads instead, from each statement's `meta.rows_read`.
 */

/** A statement's result, as far as counting goes. */
export interface D1Counted {
  results: unknown[]
  meta: { rows_read: number }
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
              meter.add(sql, result.meta.rows_read)
              return result
            }
          }
          if (prop === 'first') {
            return async (column?: string) => {
              const result = await stmt.all()
              meter.add(sql, result.meta.rows_read)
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
            results.forEach((result, i) => meter.add(known[i]?.sql ?? '?', result.meta.rows_read))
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

/** A request that read more rows than its budget. */
export interface OverBudget {
  path: string
  search: string
  rows_read: number
  budget: number
  queries: QueryRows[]
}

export interface MeterOptions<E> {
  /** The env's D1 bindings to count. */
  bindings: readonly (keyof E & string)[]
  /** Rows a request may read: one number, or per request, e.g. by route. 50,000 by default. */
  budget?: number | ((url: URL) => number)
  /** What to do with a request over its budget. By default, `console.warn` it as one line of JSON, for Workers Logs. */
  over?: (report: OverBudget) => void
}

export const DEFAULT_ROWS_BUDGET = 50_000

/**
 * `handle`, counting the D1 rows each request reads through `bindings`: every response says how many
 * (`ROWS_READ_HEADER`), and a request over its budget is reported, with each query's count. `ctx` is optional, so tests
 * can call it with a request and an env alone.
 */
export function meterRowsRead<E extends object, C = unknown>(
  handle: (request: Request, env: E, ctx: C) => Promise<Response>,
  { bindings, budget = DEFAULT_ROWS_BUDGET, over = warn }: MeterOptions<E>,
): (request: Request, env: E, ctx?: C) => Promise<Response> {
  return async (request, env, ctx) => {
    const meter = new RowsRead()
    const metered = { ...env }
    for (const name of bindings) metered[name] = meter.wrap(env[name] as D1Like) as E[typeof name]
    const response = withHeader(await handle(request, metered, ctx as C), ROWS_READ_HEADER, String(meter.total))
    const url = new URL(request.url)
    const limit = typeof budget === 'number' ? budget : budget(url)
    if (meter.total > limit) {
      over({ path: url.pathname, search: url.search, rows_read: meter.total, budget: limit, queries: meter.queries })
    }
    return response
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
