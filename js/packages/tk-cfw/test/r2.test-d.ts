/** Compile-time only: Cloudflare's own types fit the interfaces here, and the handlers fit a Worker's. */
import { clock, serveHealth, type ReadBucket, type WriteBucket } from '../src/index.js'

export const accepts = (bucket: R2Bucket): ReadBucket & WriteBucket => bucket

const start = clock({ repo: 'o/r', jobs: [] })

export default {
  scheduled: async (controller) => void await start(controller, { token: undefined }),
  fetch: (_request, { BUCKET }) => serveHealth(BUCKET, 'state/health.json'),
} satisfies ExportedHandler<{ BUCKET: R2Bucket }>
