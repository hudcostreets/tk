/**
 * The hosted job API, for a site's Worker: signed-in visitors queue movies of the site's pages, within quotas, and
 * download them privately once rendered. The renderer is the site's own movie stack (tk's `MovieService`: an AWS Batch
 * queue behind a signed gateway), or anything else with `MovieRenderer`'s shape. From ctbk's hosted export.
 */
import { activeMovie, type MovieCapabilities, type MovieJob, type MovieRequest } from './jobs.js'
import { movieFrames } from './times.js'

export type { MovieCapabilities, MovieJob, MovieRequest }

export interface MovieIdentity {
  email: string
  admin: boolean
}
export type StoredMovie = MovieJob & { owner: string, rendererId?: string | undefined }
export interface MovieLimits {
  /** Queued or rendering, per visitor */
  activePerUser: number
  /** Submitted per visitor per UTC day */
  dailyPerUser: number
  /** Queued or rendering, for the whole site */
  activeTotal: number
}
export const MOVIE_LIMITS: MovieLimits = { activePerUser: 2, dailyPerUser: 5, activeTotal: 20 }
/** How long a job may wait for the renderer to confirm it before it counts as lost */
export const SUBMISSION_TTL_MS = 120_000

export class MovieRendererMissing extends Error {}
export class MovieSubmissionRejected extends Error {}

export interface MovieStore {
  /** Inserts the job if the quotas allow, checking and inserting at once */
  reserve(job: StoredMovie, limits: MovieLimits): Promise<boolean>
  get(id: string): Promise<StoredMovie | null>
  active(): Promise<StoredMovie[]>
  /** Updates a job, unless it has already ended in another state */
  update(job: StoredMovie): Promise<void>
}

type Progress = Pick<MovieJob, 'state' | 'frame' | 'error'>
export interface MovieRenderer {
  /** Returns the renderer's id for the job, which must be `job.id` */
  submit(job: MovieJob): Promise<string>
  status(rendererId: string): Promise<Progress>
  cancel(rendererId: string): Promise<Progress>
  /**
   * The movie: a redirect to a short-lived signed URL, or the bytes; never a permanent public object. `name` is what it
   * downloads as, without `.mp4`, already cleaned (`movieFileName`): a redirect's target must set it, since a browser
   * takes the name from the response it saves, not from the redirect
   */
  file(rendererId: string, request: Request, name: string): Promise<Response>
}

export interface MovieAudit {
  kind: 'movie.queued' | 'movie.cancelled' | 'movie.failed' | 'movie.download'
  email: string
  job: string
}

/** What the site's `validate` returns: its allowed movie, from what the page posted */
export type ValidMovie = Omit<MovieRequest, 'frames' | 'scale'> & { frames?: number | undefined, scale?: number | undefined }

export interface MovieJobsOptions {
  /** The signed-in visitor, or null */
  identify(request: Request): Promise<MovieIdentity | null>
  /**
   * The movie the page asked for, from its posted JSON, checked against the settings the site allows. Throw a message
   * fit to show for anything else: an unknown param, a size or length out of bounds
   */
  validate(input: unknown): ValidMovie
  store: MovieStore
  renderer: MovieRenderer
  audit?: ((event: MovieAudit) => Promise<void>) | undefined
  /** Where to send a visitor to sign in */
  signInUrl: string
  limits?: MovieLimits | undefined
  /**
   * The download's name, without `.mp4`, when the request names none (`?name=`, from `movieClient`'s `fileUrl`). Default
   * `movie-<id>`
   */
  filename?: ((job: MovieJob) => string) | undefined
  /** Default `/__movies` */
  base?: string | undefined
  now?: (() => number) | undefined
  id?: (() => string) | undefined
}

const MAX_BODY = 8192
const UUID = '[\\da-f]{8}-[\\da-f]{4}-[\\da-f]{4}-[\\da-f]{4}-[\\da-f]{12}'
/**
 * The basename a movie downloads as: `name` without path separators, reserved characters or controls (each run becomes
 * `-`), leading or trailing dots and spaces, or a trailing `.mp4` / `.webm` (the format adds its own), and at most 120
 * characters; `fallback` if nothing's left. The gateway cleans names the same way. From ctbk's `movieFileName`
 */
export function movieFileName(name: string | null | undefined, fallback: string): string {
  const clean = (name ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f/\\:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\.(mp4|webm)$/i, '')
    .replace(/^[.\s]+|[.\s]+$/g, '')
    .slice(0, 120)
  return clean || fallback
}

/** `Content-Disposition` for `<name>.mp4`: an ASCII `filename` for old clients, and the exact name as `filename*` */
export function movieDisposition(attachment: boolean, name: string): string {
  const file = `${name}.mp4`
  const ascii = file.replace(/[^\x20-\x7e]|["\\]/g, '_')
  const exact = encodeURIComponent(file).replace(/['()]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
  return `${attachment ? 'attachment' : 'inline'}; filename="${ascii}"; filename*=UTF-8''${exact}`
}

const json = (value: unknown, status = 200) => Response.json(value, { status, headers: { 'cache-control': 'no-store' } })
const publicJob = ({ owner: _owner, rendererId: _rendererId, ...job }: StoredMovie): MovieJob => job

async function readBody(request: Request): Promise<Uint8Array | null> {
  const reader = request.body?.getReader()
  if (!reader) return new Uint8Array()
  const chunks: Uint8Array[] = []
  let bytes = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    bytes += value.length
    if (bytes > MAX_BODY) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
  const raw = new Uint8Array(bytes)
  let offset = 0
  for (const chunk of chunks) {
    raw.set(chunk, offset)
    offset += chunk.length
  }
  return raw
}

/**
 * The routes under `base`: `capabilities`, `POST jobs`, and `GET` or `DELETE jobs/<id>` and `GET jobs/<id>/file`.
 * Returns null for any other path. Visitors are identified before any job is looked up, see only their own jobs (an
 * admin sees all), and change them only from the same origin.
 */
export function movieJobs(o: MovieJobsOptions): (request: Request) => Promise<Response | null> {
  const { identify, validate, store, renderer, audit = async () => {}, signInUrl, limits = MOVIE_LIMITS, base = '/__movies', now = Date.now, id = () => crypto.randomUUID() } = o
  const filename = o.filename ?? (job => `movie-${job.id}`)
  const jobPath = new RegExp(`^${base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/jobs/(${UUID})(/file)?$`)

  const refresh = async (job: StoredMovie): Promise<StoredMovie> => {
    if (!activeMovie(job)) return job
    let status: Progress
    try {
      status = await renderer.status(job.rendererId ?? job.id)
    } catch (e) {
      if (!(e instanceof MovieRendererMissing)) throw e
      if (now() - Date.parse(job.createdAt) < SUBMISSION_TTL_MS) return job
      status = { state: 'failed', frame: 0, error: 'Renderer submission expired. Please export again.' }
    }
    if (!Number.isInteger(status.frame) || status.frame < 0 || status.frame > job.frames) throw new Error('Renderer returned invalid progress.')
    await store.update({ ...job, ...status })
    return await store.get(job.id) ?? { ...job, ...status }
  }

  return async request => {
    const url = new URL(request.url)
    if (!url.pathname.startsWith(`${base}/`)) return null
    const identity = await identify(request)
    if (url.pathname === `${base}/capabilities` && request.method === 'GET') {
      const capabilities: MovieCapabilities = { available: !!identity, mode: 'hosted', authenticationRequired: !identity, signInUrl, ...identity ? { email: identity.email } : {} }
      return json(capabilities)
    }
    if (!identity) return json({ error: 'Sign in to export movies.', signInUrl }, 401)
    if (!['GET', 'HEAD'].includes(request.method) && (request.headers.get('origin') !== url.origin || request.headers.get('sec-fetch-site') === 'cross-site')) {
      return json({ error: 'Use a same-origin request.' }, 403)
    }

    if (request.method === 'POST' && url.pathname === `${base}/jobs`) {
      if (!request.headers.get('content-type')?.startsWith('application/json')) return json({ error: 'Use a JSON export request.' }, 415)
      if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY) return json({ error: 'Export request is too large.' }, 413)
      const raw = await readBody(request)
      if (!raw) return json({ error: 'Export request is too large.' }, 413)
      let movie: ValidMovie
      try {
        movie = validate(JSON.parse(new TextDecoder().decode(raw)))
      } catch (e) {
        return json({ error: e instanceof SyntaxError ? 'Use a JSON export request.' : (e as Error).message }, 400)
      }
      // Finished jobs release their quota even when no tab is polling them
      for (const pending of await store.active()) await refresh(pending)
      const jobId = id()
      const job: StoredMovie = {
        id: jobId, rendererId: jobId, owner: identity.email.toLowerCase(), state: 'queued', frame: 0,
        path: movie.path, query: movie.query, width: movie.width, height: movie.height, scale: movie.scale ?? 1,
        fps: movie.fps, seconds: movie.seconds, frames: movie.frames ?? movieFrames(movie.seconds, movie.fps),
        createdAt: new Date(now()).toISOString(),
      }
      if (!await store.reserve({ ...job }, limits)) return json({ error: 'Export limit reached. Wait for running exports or try again tomorrow.' }, 429)
      try {
        const submitted = await renderer.submit(publicJob(job))
        if (submitted !== job.id) throw new Error('Renderer returned an unexpected job identity.')
        await store.update(job)
      } catch (e) {
        // Turned down: failed. Anything else (a timeout, say) may have gone through, so the job stays pollable
        const rejected = e instanceof MovieSubmissionRejected
        job.state = rejected ? 'failed' : 'queued'
        job.error = rejected ? 'The renderer could not start. Please try again.' : 'Confirming renderer submission…'
        await store.update(job)
        await audit({ kind: rejected ? 'movie.failed' : 'movie.queued', email: identity.email, job: job.id })
        return json(publicJob(job), rejected ? 503 : 202)
      }
      await audit({ kind: 'movie.queued', email: identity.email, job: job.id })
      return json(publicJob(job), 202)
    }

    const match = jobPath.exec(url.pathname)
    if (!match) return json({ error: 'Export not found.' }, 404)
    let job = await store.get(match[1]!)
    // The same answer for an absent job and another visitor's
    if (!job || (!identity.admin && job.owner !== identity.email.toLowerCase())) return json({ error: 'Export not found.' }, 404)
    if (!['GET', 'DELETE'].includes(request.method) || (request.method === 'DELETE' && match[2])) return json({ error: 'Method not allowed.' }, 405)
    job = await refresh(job)
    if (request.method === 'DELETE') {
      if (activeMovie(job)) {
        job = { ...job, ...await renderer.cancel(job.rendererId ?? job.id) }
        await store.update(job)
        job = await store.get(job.id) ?? job
        if (job.state === 'cancelled') await audit({ kind: 'movie.cancelled', email: identity.email, job: job.id })
      }
      return json(publicJob(job))
    }
    if (!match[2]) return json(publicJob(job))
    if (job.state !== 'complete' || !job.rendererId) return json({ error: 'Export is not complete.' }, 409)
    await audit({ kind: 'movie.download', email: identity.email, job: job.id })
    const name = movieFileName(url.searchParams.get('name'), movieFileName(filename(publicJob(job)), `movie-${job.id}`))
    const result = await renderer.file(job.rendererId, request, name)
    const headers = new Headers(result.headers)
    headers.set('cache-control', 'private, no-store')
    headers.set('content-disposition', movieDisposition(url.searchParams.has('download'), name))
    return new Response(result.body, { status: result.status, headers })
  }
}

/** The narrow part of D1 used, so the store also runs against SQLite in tests */
interface Statement {
  bind(...values: unknown[]): Statement
  first<T>(): Promise<T | null>
  all<T>(): Promise<{ results: T[] }>
  run(): Promise<{ meta: { changes?: number } }>
}
export interface MovieDatabase {
  prepare(sql: string): Statement
}

/** The table `d1MovieStore` uses: run it as a migration */
export const MOVIE_SCHEMA = `CREATE TABLE IF NOT EXISTS movie_jobs (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('queued', 'rendering', 'complete', 'failed', 'cancelled')),
  created_at TEXT NOT NULL,
  job TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS movie_jobs_owner_created ON movie_jobs (owner, created_at);
CREATE INDEX IF NOT EXISTS movie_jobs_state ON movie_jobs (state);
`

/** Jobs in D1 (`MOVIE_SCHEMA`), with the quotas checked in the same statement as the insert */
export function d1MovieStore(db: MovieDatabase): MovieStore {
  return {
    async reserve(job, limits) {
      const day = job.createdAt.slice(0, 10)
      const nextDay = new Date(Date.parse(day) + 86_400_000).toISOString()
      // One statement, so that two requests at once can't both pass a check made before either inserts
      const result = await db.prepare(`INSERT INTO movie_jobs (id, owner, state, created_at, job)
        SELECT ?, ?, ?, ?, ? WHERE
        (SELECT COUNT(*) FROM movie_jobs WHERE owner = ? AND state IN ('queued', 'rendering')) < ? AND
        (SELECT COUNT(*) FROM movie_jobs WHERE owner = ? AND created_at >= ? AND created_at < ?) < ? AND
        (SELECT COUNT(*) FROM movie_jobs WHERE state IN ('queued', 'rendering')) < ?`)
        .bind(job.id, job.owner, job.state, job.createdAt, JSON.stringify(job), job.owner, limits.activePerUser,
          job.owner, day, nextDay, limits.dailyPerUser, limits.activeTotal).run()
      return result.meta.changes === 1
    },
    async get(id) {
      const row = await db.prepare('SELECT job FROM movie_jobs WHERE id = ?').bind(id).first<{ job: string }>()
      return row ? JSON.parse(row.job) as StoredMovie : null
    },
    async active() {
      const rows = await db.prepare("SELECT job FROM movie_jobs WHERE state IN ('queued', 'rendering') ORDER BY created_at LIMIT 20").all<{ job: string }>()
      return rows.results.map(row => JSON.parse(row.job) as StoredMovie)
    },
    async update(job) {
      await db.prepare("UPDATE movie_jobs SET state = ?, job = ? WHERE id = ? AND (state IN ('queued', 'rendering') OR state = ?)")
        .bind(job.state, JSON.stringify(job), job.id, job.state).run()
    },
  }
}

const hex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map(n => n.toString(16).padStart(2, '0')).join('')

/**
 * The gateway's signature: hex HMAC-SHA256, under the site's secret, of `site\ntimestamp\nMETHOD\npath\nbody`, where
 * `path` includes the query, if any (`/jobs/<id>/file?name=…`)
 */
export async function signGateway(secret: string, site: string, timestamp: string, method: string, path: string, body: string): Promise<string> {
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(`${site}\n${timestamp}\n${method}\n${path}\n${body}`)))
}

export interface GatewayOptions {
  /** The site's movie gateway (HTTPS; `MovieService`'s `gateway_url`): configuration, never from the browser */
  endpoint: string
  /** The site's name, which the gateway checks against its own */
  site: string
  secret: string
  fetcher?: typeof fetch | undefined
  now?: (() => number) | undefined
}

/** The site's movie stack (tk's `MovieService`), through its signed gateway */
export function gatewayRenderer({ endpoint, site, secret, fetcher = (...args) => fetch(...args), now = Date.now }: GatewayOptions): MovieRenderer {
  const base = new URL(endpoint)
  if (base.protocol !== 'https:') throw new Error('Movie gateway must use HTTPS.')
  const call = async <T>(path: string, method = 'GET', value?: unknown): Promise<T> => {
    const body = value === undefined ? '' : JSON.stringify(value)
    const timestamp = String(Math.floor(now() / 1000))
    const url = new URL(path, base)
    const signature = await signGateway(secret, site, timestamp, method, url.pathname + url.search, body)
    const response = await fetcher(url, {
      method,
      signal: AbortSignal.timeout(15_000),
      headers: { 'content-type': 'application/json', 'x-movie-site': site, 'x-movie-timestamp': timestamp, 'x-movie-signature': signature },
      ...body ? { body } : {},
    })
    if (response.status === 404) throw new MovieRendererMissing('Movie renderer has no submission record.')
    if (!response.ok) {
      const message = `Movie gateway returned ${response.status}.`
      if (method === 'POST' && response.status >= 400 && response.status < 500) throw new MovieSubmissionRejected(message)
      throw new Error(message)
    }
    return await response.json() as T
  }
  const job = (id: string) => `/jobs/${encodeURIComponent(id)}`
  return {
    submit: async ({ id, path, query, width, height, scale, fps, frames, seconds }) =>
      (await call<{ id: string }>('/jobs', 'POST', { id, path, query, width, height, scale, fps, frames, seconds })).id,
    status: id => call(job(id)),
    cancel: id => call(job(id), 'DELETE'),
    // The gateway signs the S3 link to download as `<name>.mp4`
    file: async (id, _request, name) => {
      const { url } = await call<{ url: string }>(`${job(id)}/file?${new URLSearchParams({ name })}`)
      if (new URL(url).protocol !== 'https:') throw new Error('Invalid movie download URL.')
      return new Response(null, { status: 302, headers: { location: url } })
    },
  }
}
