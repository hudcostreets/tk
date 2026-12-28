import { DatabaseSync } from 'node:sqlite'
import { describe, expect, it } from 'vitest'
import {
  d1MovieStore, gatewayRenderer, MOVIE_SCHEMA, movieDisposition, movieFileName, movieJobs, MovieRendererMissing,
  MovieSubmissionRejected, signGateway,
  type MovieDatabase, type MovieIdentity, type MovieJob, type MovieRenderer, type ValidMovie,
} from '../src/worker.js'

/** D1's shape over SQLite in memory */
function sqlite(): MovieDatabase {
  const db = new DatabaseSync(':memory:')
  db.exec(MOVIE_SCHEMA)
  const statement = (sql: string, values: unknown[] = []) => ({
    bind: (...vs: unknown[]) => statement(sql, vs),
    first: async <T>() => (db.prepare(sql).get(...values as never[]) ?? null) as T | null,
    all: async <T>() => ({ results: db.prepare(sql).all(...values as never[]) as T[] }),
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...values as never[]).changes) } }),
  })
  return { prepare: sql => statement(sql) }
}

const ORIGIN = 'https://site.test'
const ids = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

/** A renderer that does what it's told: each job's progress is whatever the test sets */
function renderer() {
  const jobs = new Map<string, Pick<MovieJob, 'state' | 'frame' | 'error'>>()
  const submitted: MovieJob[] = []
  const names: string[] = []
  let fail: Error | null = null
  const r: MovieRenderer = {
    submit: async job => {
      if (fail) throw fail
      submitted.push(job)
      jobs.set(job.id, { state: 'queued', frame: 0 })
      return job.id
    },
    status: async id => {
      const job = jobs.get(id)
      if (!job) throw new MovieRendererMissing('none')
      return job
    },
    cancel: async id => {
      jobs.set(id, { ...jobs.get(id)!, state: 'cancelled' })
      return jobs.get(id)!
    },
    file: async (id, _request, name) => {
      names.push(name)
      return new Response(null, { status: 302, headers: { location: `https://bucket.test/${id}.mp4` } })
    },
  }
  return { r, jobs, submitted, names, failWith: (e: Error | null) => { fail = e } }
}

/** `?q=…` from `{ query }`: sizes and length fixed, as a site's own check would allow */
const validate = (input: unknown): ValidMovie => {
  const { query } = input as { query?: unknown }
  if (typeof query !== 'string') throw new Error('Export needs the preview query.')
  if (query.includes('bad')) throw new Error('Unsupported movie setting: bad')
  return { path: '/timelapse', query, width: 1080, height: 1350, fps: 30, seconds: 30 }
}

function setup() {
  const store = d1MovieStore(sqlite())
  const rend = renderer()
  const audit: string[] = []
  let t = Date.parse('2026-12-27T12:00:00Z')
  let n = 0
  const route = movieJobs({
    identify: async req => {
      const who = req.headers.get('x-test-user')
      return who ? { email: who, admin: who.startsWith('admin') } satisfies MovieIdentity : null
    },
    validate, store, renderer: rend.r, signInUrl: '/signin',
    audit: async e => { audit.push(`${e.kind} ${e.email} ${e.job.slice(-2)}`) },
    filename: job => `site-${job.id.slice(-2)}.mp4`,
    now: () => t, id: () => ids(++n),
  })
  const call = async (method: string, path: string, { user, body, origin = ORIGIN }: { user?: string, body?: unknown, origin?: string | null } = {}) => {
    const headers: Record<string, string> = {}
    if (user) headers['x-test-user'] = user
    if (origin) headers.origin = origin
    if (body !== undefined) headers['content-type'] = 'application/json'
    const res = await route(new Request(ORIGIN + path, { method, headers, ...body !== undefined ? { body: JSON.stringify(body) } : {} }))
    return res && [res.status, res.status === 302 ? res.headers.get('location') : await res.json()] as const
  }
  return { call, rend, audit, tick: (ms: number) => { t += ms } }
}

const queued = (n: number, query = 'clip=1-2') => ({
  id: ids(n), state: 'queued', frame: 0, path: '/timelapse', query, width: 1080, height: 1350, scale: 1, fps: 30,
  seconds: 30, frames: 900, createdAt: '2026-12-27T12:00:00.000Z',
})

describe('movieJobs', () => {
  it('says who can export, and passes other paths by', async () => {
    const { call } = setup()
    expect(await call('GET', '/__movies/capabilities')).toEqual([200, { available: false, mode: 'hosted', authenticationRequired: true, signInUrl: '/signin' }])
    expect(await call('GET', '/__movies/capabilities', { user: 'a@x.org' })).toEqual([200, { available: true, mode: 'hosted', authenticationRequired: false, signInUrl: '/signin', email: 'a@x.org' }])
    expect(await call('GET', '/__movies/jobs/x')).toEqual([401, { error: 'Sign in to export movies.', signInUrl: '/signin' }])
    expect(await call('GET', '/timelapse')).toBe(null)
  })

  it('queues a valid movie with the renderer, and refuses others', async () => {
    const { call, rend, audit } = setup()
    expect(await call('POST', '/__movies/jobs', { user: 'A@x.org', body: { query: 'clip=1-2' } })).toEqual([202, queued(1)])
    expect(rend.submitted).toEqual([queued(1)])
    expect(await call('POST', '/__movies/jobs', { user: 'a@x.org', body: { query: 'bad=1' } })).toEqual([400, { error: 'Unsupported movie setting: bad' }])
    expect(await call('POST', '/__movies/jobs', { user: 'a@x.org', body: { query: 'clip=1-2' }, origin: 'https://evil.test' })).toEqual([403, { error: 'Use a same-origin request.' }])
    expect(await call('POST', '/__movies/jobs', { user: 'a@x.org', body: { query: 'x'.repeat(9000) } })).toEqual([413, { error: 'Export request is too large.' }])
    expect(audit).toEqual(['movie.queued A@x.org 01'])
  })

  it('holds each visitor to two at once and five a day, and the site to twenty at once', async () => {
    const { call, rend } = setup()
    const post = (user: string) => call('POST', '/__movies/jobs', { user, body: { query: 'q' } }).then(r => r![0])
    expect([await post('a@x.org'), await post('a@x.org'), await post('a@x.org')]).toEqual([202, 202, 429])
    // Finished jobs release their places, though nobody polled them
    rend.jobs.set(ids(1), { state: 'complete', frame: 900 })
    rend.jobs.set(ids(2), { state: 'failed', frame: 3, error: 'Renderer exited with code 1' })
    expect([await post('a@x.org'), await post('a@x.org'), await post('a@x.org')]).toEqual([202, 202, 429])
    // A refused post takes an id too: the jobs are 1, 2, 4 and 5, so the next is the fifth today, and the one after over
    for (const id of [4, 5]) rend.jobs.set(ids(id), { state: 'complete', frame: 900 })
    expect([await post('a@x.org'), await post('a@x.org')]).toEqual([202, 429])
    const others = await Promise.all(Array.from({ length: 10 }, (_, i) => [post(`u${i}@x.org`), post(`u${i}@x.org`)]).flat())
    expect([others.filter(s => s === 202).length, others.filter(s => s === 429).length]).toEqual([19, 1])
  })

  it('shows, cancels and serves a visitor\'s own jobs, and nobody else\'s', async () => {
    const { call, rend, audit } = setup()
    await call('POST', '/__movies/jobs', { user: 'a@x.org', body: { query: 'q' } })
    const job = `/__movies/jobs/${ids(1)}`
    rend.jobs.set(ids(1), { state: 'rendering', frame: 450 })
    expect(await call('GET', job, { user: 'a@x.org' })).toEqual([200, { ...queued(1, 'q'), state: 'rendering', frame: 450 }])
    expect(await call('GET', job, { user: 'b@x.org' })).toEqual([404, { error: 'Export not found.' }])
    expect((await call('GET', job, { user: 'admin@x.org' }))![0]).toBe(200)
    expect(await call('GET', `${job}/file`, { user: 'a@x.org' })).toEqual([409, { error: 'Export is not complete.' }])
    rend.jobs.set(ids(1), { state: 'complete', frame: 900 })
    expect(await call('GET', `${job}/file?download=1`, { user: 'a@x.org' })).toEqual([302, `https://bucket.test/${ids(1)}.mp4`])
    expect(rend.names).toEqual(['site-01'])
    // Cancelling a finished job changes nothing
    expect(await call('DELETE', job, { user: 'a@x.org' })).toEqual([200, { ...queued(1, 'q'), state: 'complete', frame: 900 }])
    await call('POST', '/__movies/jobs', { user: 'a@x.org', body: { query: 'q' } })
    expect(await call('DELETE', `/__movies/jobs/${ids(2)}`, { user: 'a@x.org' })).toEqual([200, { ...queued(2, 'q'), state: 'cancelled' }])
    expect(audit).toEqual(['movie.queued a@x.org 01', 'movie.download a@x.org 01', 'movie.queued a@x.org 02', 'movie.cancelled a@x.org 02'])
  })

  it('names the download as asked, or as the site does, privately', async () => {
    const store = d1MovieStore(sqlite())
    const rend = renderer()
    const file = rend.r.file
    rend.r.file = async (id, request, name) => {
      await file(id, request, name)
      return new Response('mp4 bytes', { headers: { 'content-type': 'video/mp4' } })
    }
    const route = movieJobs({ identify: async () => ({ email: 'a@x.org', admin: false }), validate, store, renderer: rend.r, signInUrl: '/signin', filename: () => 'rush-hour.mp4', id: () => ids(1) })
    const post = new Request(`${ORIGIN}/__movies/jobs`, { method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json' }, body: '{"query":"q"}' })
    await route(post)
    rend.jobs.set(ids(1), { state: 'complete', frame: 900 })
    const get = async (query: string) => {
      const res = (await route(new Request(`${ORIGIN}/__movies/jobs/${ids(1)}/file${query}`)))!
      return [res.status, await res.text(), res.headers.get('content-type'), res.headers.get('cache-control'), res.headers.get('content-disposition')]
    }
    expect([await get('?download=1'), await get('?name=Caf%C3%A9%2Fdraft.mp4'), await get('?download=1&name=..')]).toEqual([
      [200, 'mp4 bytes', 'video/mp4', 'private, no-store', `attachment; filename="rush-hour.mp4"; filename*=UTF-8''rush-hour.mp4`],
      [200, 'mp4 bytes', 'video/mp4', 'private, no-store', `inline; filename="Caf_-draft.mp4"; filename*=UTF-8''Caf%C3%A9-draft.mp4`],
      [200, 'mp4 bytes', 'video/mp4', 'private, no-store', `attachment; filename="rush-hour.mp4"; filename*=UTF-8''rush-hour.mp4`],
    ])
    // The renderer gets the cleaned name, for its signed link
    expect(rend.names).toEqual(['rush-hour', 'Café-draft', 'rush-hour'])
  })

  it('cleans file names as ctbk does', () => {
    // The gateway's test (`movie/infra`) has the same cases
    expect([
      'Rush hour, June 10', '  rush/hour\\june:10?  ', 'trails only.mp4', 'trails only.WEBM', '..hidden',
      'tabs\tand\nnewlines', 'Café à 17h', '', ' .. ', null, 'x'.repeat(130),
    ].map(name => movieFileName(name, 'fallback'))).toEqual([
      'Rush hour, June 10', 'rush-hour-june-10-', 'trails only', 'trails only', 'hidden',
      'tabs-and-newlines', 'Café à 17h', 'fallback', 'fallback', 'fallback', 'x'.repeat(120),
    ])
    expect([movieDisposition(true, 'ctbk-250610T17-250610T18'), movieDisposition(false, "Café l'été (draft)")]).toEqual([
      `attachment; filename="ctbk-250610T17-250610T18.mp4"; filename*=UTF-8''ctbk-250610T17-250610T18.mp4`,
      `inline; filename="Caf_ l'_t_ (draft).mp4"; filename*=UTF-8''Caf%C3%A9%20l%27%C3%A9t%C3%A9%20%28draft%29.mp4`,
    ])
  })

  it('keeps a job whose submission may have gone through, until it expires', async () => {
    const { call, rend, tick } = setup()
    rend.failWith(new Error('timed out'))
    expect(await call('POST', '/__movies/jobs', { user: 'a@x.org', body: { query: 'q' } })).toEqual([202, { ...queued(1, 'q'), error: 'Confirming renderer submission…' }])
    tick(60_000)
    expect((await call('GET', `/__movies/jobs/${ids(1)}`, { user: 'a@x.org' }))![1]).toEqual({ ...queued(1, 'q'), error: 'Confirming renderer submission…' })
    tick(61_000)
    expect((await call('GET', `/__movies/jobs/${ids(1)}`, { user: 'a@x.org' }))![1]).toEqual({ ...queued(1, 'q'), state: 'failed', error: 'Renderer submission expired. Please export again.' })
    rend.failWith(new MovieSubmissionRejected('Movie gateway returned 400.'))
    expect(await call('POST', '/__movies/jobs', { user: 'a@x.org', body: { query: 'q' } })).toEqual([503, { ...queued(2, 'q'), createdAt: '2026-12-27T12:02:01.000Z', state: 'failed', error: 'The renderer could not start. Please try again.' }])
  })
})

describe('gatewayRenderer', () => {
  it('signs each call for its site, and maps the gateway\'s answers', async () => {
    const calls: [string, string, Record<string, string>, string | null][] = []
    const answers: [number, unknown][] = [[202, { id: ids(1) }], [200, { state: 'rendering', frame: 10 }], [200, { url: 'https://bucket.test/a.mp4?sig' }], [404, {}], [400, {}], [500, {}]]
    const fetcher = (async (url: URL, init: RequestInit) => {
      calls.push([url.href, init.method!, init.headers as Record<string, string>, (init.body as string | undefined) ?? null])
      const [status, body] = answers.shift()!
      return new Response(JSON.stringify(body), { status })
    }) as unknown as typeof fetch
    const r = gatewayRenderer({ endpoint: 'https://gw.test/', site: 'ctbk', secret: 's3cret', fetcher, now: () => 1_798_400_000_000 })
    expect(await r.submit({ ...queued(1), state: 'queued' } as MovieJob)).toBe(ids(1))
    expect(await r.status(ids(1))).toEqual({ state: 'rendering', frame: 10 })
    const file = await r.file(ids(1), new Request('https://site.test/'), 'Rush hour/2')
    expect([file.status, file.headers.get('location')]).toEqual([302, 'https://bucket.test/a.mp4?sig'])
    await expect(r.status('gone')).rejects.toBeInstanceOf(MovieRendererMissing)
    await expect(r.submit(queued(2) as MovieJob)).rejects.toBeInstanceOf(MovieSubmissionRejected)
    await expect(r.cancel(ids(1))).rejects.toThrow('Movie gateway returned 500.')

    const body = `{"id":"${ids(1)}","path":"/timelapse","query":"clip=1-2","width":1080,"height":1350,"scale":1,"fps":30,"frames":900,"seconds":30}`
    const signature = await signGateway('s3cret', 'ctbk', '1798400000', 'POST', '/jobs', body)
    expect(calls[0]).toEqual(['https://gw.test/jobs', 'POST', { 'content-type': 'application/json', 'x-movie-site': 'ctbk', 'x-movie-timestamp': '1798400000', 'x-movie-signature': signature }, body])
    expect(calls.slice(1).map(([url, method]) => `${method} ${url}`)).toEqual([
      `GET https://gw.test/jobs/${ids(1)}`, `GET https://gw.test/jobs/${ids(1)}/file?name=Rush+hour%2F2`, 'GET https://gw.test/jobs/gone', 'POST https://gw.test/jobs', `DELETE https://gw.test/jobs/${ids(1)}`,
    ])
    // The query is signed with the path
    expect(calls[2]![2]['x-movie-signature']).toBe(await signGateway('s3cret', 'ctbk', '1798400000', 'GET', `/jobs/${ids(1)}/file?name=Rush+hour%2F2`, ''))
  })
  it('signs as the gateway checks: HMAC-SHA256 of site, timestamp, method, path and query, and body', async () => {
    // The same vector is in the gateway's test (`movie/infra`)
    expect([
      await signGateway('k', 'njt', '1700000000', 'GET', '/jobs/x', ''),
      await signGateway('k', 'njt', '1700000000', 'GET', '/jobs/x/file?name=Rush+hour%2F2', ''),
    ]).toEqual([
      '9a7e74ea810a7eb5ba6b12c742b289054409b13afbc845d806d6eda57c35dbe5',
      'c820b8efdea5b3423e85774fd06972158c57b09e86b4315c4ebee80e4a5e5602',
    ])
  })
  it('refuses a gateway that isn\'t HTTPS', () => {
    expect(() => gatewayRenderer({ endpoint: 'http://gw.test/', site: 'x', secret: 'k' })).toThrow('Movie gateway must use HTTPS.')
  })
})
