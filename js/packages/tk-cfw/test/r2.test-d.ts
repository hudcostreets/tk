/** Compile-time only: a real `R2Bucket` fits every bucket interface, and `serveHealth`'s response fits a Worker's. */
import { serveHealth, type ReadBucket, type WriteBucket } from '../src/index.js'

export const accepts = (bucket: R2Bucket): ReadBucket & WriteBucket => bucket

export default {
  fetch: (_request, { BUCKET }) => serveHealth(BUCKET, 'state/health.json'),
} satisfies ExportedHandler<{ BUCKET: R2Bucket }>
