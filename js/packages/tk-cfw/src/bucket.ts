/**
 * The parts of an R2 binding this package uses. Structural, so that any `R2Bucket` fits, whichever version of
 * `@cloudflare/workers-types` it comes from, and so do in-memory fakes in tests.
 */
export interface ReadBucket {
  get(key: string): Promise<{ text(): Promise<string> } | null>
}

export interface WriteBucket {
  put(key: string, value: string, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>
}

export async function getJson<T>(bucket: ReadBucket, key: string): Promise<T | null> {
  const obj = await bucket.get(key)
  return obj && JSON.parse(await obj.text()) as T
}

export async function putJson(bucket: WriteBucket, key: string, value: unknown): Promise<void> {
  await bucket.put(key, JSON.stringify(value), { httpMetadata: { contentType: 'application/json' } })
}
