import type { ReadBucket, WriteBucket } from '../src/index.js'

/** An in-memory R2 bucket */
export function fakeBucket(contents: Record<string, string> = {}) {
  const objects = new Map(Object.entries(contents))
  const bucket: ReadBucket & WriteBucket = {
    get: async (key) => {
      const text = objects.get(key)
      return text === undefined ? null : { text: async () => text }
    },
    put: async (key, value) => void objects.set(key, value),
  }
  return { bucket, objects }
}
