import type { MovieCapabilities, MovieJob } from './jobs.js'

/** The job API (`movieJobs` in `tk-movie/worker`), from the page */
export interface MovieClient {
  capabilities(): Promise<MovieCapabilities>
  /** Queues a movie. `body` is what the site's `validate` takes, e.g. `{ query }` */
  submit(body: unknown): Promise<MovieJob>
  status(id: string): Promise<MovieJob>
  cancel(id: string): Promise<MovieJob>
  /** The finished movie, inline or as a download, named `<name>.mp4` (the site's default name without one) */
  fileUrl(id: string, download?: boolean, name?: string): string
}

export function movieClient(base = '/__movies', fetcher: typeof fetch = (...args) => fetch(...args)): MovieClient {
  const call = async <T>(path: string, init?: RequestInit): Promise<T> => {
    const response = await fetcher(base + path, { credentials: 'same-origin', ...init })
    const body = await response.json().catch(() => null) as (T & { error?: string, id?: string }) | null
    // A job the renderer turned down comes back as a failed job, with a 503
    if (!response.ok && typeof body?.id !== 'string') throw new Error(body?.error ?? `Movie export: HTTP ${response.status}`)
    return body as T
  }
  const job = (id: string) => `/jobs/${encodeURIComponent(id)}`
  return {
    capabilities: () => call('/capabilities'),
    submit: body => call('/jobs', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    status: id => call(job(id)),
    cancel: id => call(job(id), { method: 'DELETE' }),
    fileUrl: (id, download = true, name) => {
      const query = new URLSearchParams({ ...download ? { download: '1' } : {}, ...name ? { name } : {} }).toString()
      return `${base}${job(id)}/file${query ? `?${query}` : ''}`
    },
  }
}
