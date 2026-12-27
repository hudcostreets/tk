/** Compile-time only: Cloudflare's own types fit the interfaces here, and the handlers fit a Worker's. */
import { clock, meterCronRowsRead, meterRowsRead, RowsRead, serveHealth, type ReadBucket, type WriteBucket } from '../src/index.js'

export const accepts = (bucket: R2Bucket): ReadBucket & WriteBucket => bucket

const start = clock({ repo: 'o/r', jobs: [] })

export default {
  scheduled: async (controller) => void await start(controller, { token: undefined }),
  fetch: (_request, { BUCKET }) => serveHealth(BUCKET, 'state/health.json'),
} satisfies ExportedHandler<{ BUCKET: R2Bucket }>

export const acceptsD1 = (db: D1Database): D1Database => new RowsRead().wrap(db)
export const metered = meterRowsRead(async (_request: Request, env: { DB: D1Database }) => Response.json(await env.DB.prepare('SELECT 1').first()), { bindings: ['DB'] })
export const handler = { fetch: metered } satisfies ExportedHandler<{ DB: D1Database }>
export const cronHandler = { scheduled: meterCronRowsRead(async (_controller: ScheduledController, _env: { DB: D1Database }, _ctx: ExecutionContext) => {}, { bindings: ['DB'] }) } satisfies ExportedHandler<{ DB: D1Database }>
