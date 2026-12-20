/**
 * Starts GitHub Actions workflows on time. GitHub's own `schedule:` often starts them hours late; a Worker's cron runs on
 * the minute, and `workflow_dispatch` starts a run within seconds.
 */
import type { Sync } from './alerts.js'
import { parseCron } from './cron.js'

export interface Job {
  /** File name in `.github/workflows/`. It needs a `workflow_dispatch:` trigger. */
  workflow: string
  /** Copied from the workflow's `schedule:` (so, UTC) */
  cron: string
  /**
   * `workflow_dispatch` inputs. One that's left out gets its default from the workflow, where a run started by
   * `schedule:` has no inputs at all.
   */
  inputs?: Record<string, string>
}

export interface ClockConfig {
  /** `owner/name` */
  repo: string
  /** Branch or tag to run on (default `main`) */
  ref?: string
  jobs: Job[]
}

export interface ClockEnv {
  /** GitHub token with "Actions: read and write" on the repo */
  token: string | undefined
  /** Where to say that a workflow couldn't be started */
  sync?: Sync | undefined
}

/** The parts of `ScheduledController` used here */
export interface Tick {
  scheduledTime: number
  noRetry(): void
}

/** Null once GitHub accepts, or what went wrong */
async function dispatch(url: string, body: unknown, token: string | undefined): Promise<string | null> {
  if (!token) return 'no GitHub token'
  try {
    const res = await fetch(`${url}/dispatches`, {
      method: 'POST',
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${token}`,
        'user-agent': 'tk-cfw',
        'x-github-api-version': '2022-11-28',
      },
      body: JSON.stringify(body),
    })
    if (res.ok) return null
    const { message } = await res.json().catch(() => ({})) as { message?: string }
    return `HTTP ${res.status}${message ? `: ${message}` : ''}`
  } catch (e) {
    return String(e)
  }
}

/**
 * Returns a cron handler that starts each job due at that minute, and returns their workflows. If some can't be started,
 * it still starts the rest, posts which and why, then throws, so that Cloudflare shows the run as failed.
 *
 * Call this at the top level of the Worker: a malformed `cron` throws here, at startup, rather than on every tick.
 */
export function clock({ repo, ref = 'main', jobs }: ClockConfig): (tick: Tick, env: ClockEnv) => Promise<string[]> {
  const parsed = jobs.map((job) => ({ ...job, isDue: parseCron(job.cron) }))
  return async (tick, { token, sync }) => {
    // A retry would start the jobs that did start a second time
    tick.noRetry()
    const time = new Date(tick.scheduledTime)
    const due = parsed.filter(({ isDue }) => isDue(time))
    const problems = await Promise.all(due.map(async ({ workflow, inputs }) => {
      const path = `${repo}/actions/workflows/${workflow}`
      const problem = await dispatch(`https://api.github.com/repos/${path}`, { ref, ...(inputs && { inputs }) }, token)
      return problem === null ? null : { workflow, problem, link: `<https://github.com/${path}|${workflow}>` }
    }))
    const failed = problems.filter((p) => p !== null)
    if (failed.length) {
      const text = failed.map(({ link, problem }) => `:x: Couldn't start ${link}: ${problem}`).join('\n')
      await sync?.([text]).catch((e: unknown) => console.error(`clock: couldn't post: ${e}`))
      throw new Error(`clock: ${failed.map(({ workflow, problem }) => `${workflow}: ${problem}`).join('; ')}`)
    }
    return due.map(({ workflow }) => workflow)
  }
}
