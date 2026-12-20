/**
 * Slack alerts on state changes: one message when a rule starts firing, and a reply in its thread when it resolves.
 */
import { getJson, putJson, type ReadBucket, type WriteBucket } from './bucket.js'

export interface Rule<S> {
  id: string
  /** What's true when the rule is OK; follows "Resolved: " */
  description: string
  /** Message when firing, or null when OK */
  check: (snapshot: S) => string | null
}

export interface Firing {
  /** ISO timestamp */
  since: string
  /** ID of the firing message (Slack's `ts`): its thread's parent */
  thread: string
  text: string
}

export interface AlertState {
  /** Consecutive bad evaluations, for rules that haven't fired yet */
  pending: Record<string, number>
  firing: Record<string, Firing>
}

export const EMPTY_ALERTS: AlertState = { pending: {}, firing: {} }

/** Post `messages` as a thread (its first message is the parent), or extend `thread`; returns the parent's ID. */
export type Sync = (messages: string[], thread?: string) => Promise<string>

export interface RunOptions {
  /** Bad evaluations in a row before a rule fires (default 2) */
  threshold?: number
  now?: Date
}

/** `Sync` for a `SlackClient` from `@open-athena/thrds`, whose channel is where alerts go. */
export const slackSync = (slack: {
  sync(thread: { messages: string[] }, options?: { threadTs?: string }): Promise<{ threadId: string }>
}): Sync => async (messages, thread) =>
  (await slack.sync({ messages }, thread === undefined ? undefined : { threadTs: thread })).threadId

const resolved = (description: string): string => `:white_check_mark: *Resolved*: ${description}`

/**
 * Evaluate `rules`, post transitions, and return the new state. A failed post leaves its rule as it was, to retry next
 * time. A rule that was removed or renamed while firing has its thread resolved.
 */
export async function runRules<S>(
  rules: Rule<S>[],
  snapshot: S,
  prev: AlertState,
  sync: Sync,
  { threshold = 2, now = new Date() }: RunOptions = {},
): Promise<AlertState> {
  const next: AlertState = { pending: {}, firing: { ...prev.firing } }
  const attempt = async (id: string, post: () => Promise<void>): Promise<void> => {
    try {
      await post()
    } catch (e) {
      console.error(`alert ${id}: ${e}`)
    }
  }
  const resolve = (id: string, { text, thread }: Firing, description: string): Promise<void> => attempt(id, async () => {
    await sync([text, resolved(description)], thread)
    delete next.firing[id]
  })

  for (const { id, description, check } of rules) {
    const text = check(snapshot)
    const firing = prev.firing[id]
    if (text !== null && !firing) {
      const count = (prev.pending[id] ?? 0) + 1
      next.pending[id] = count
      if (count < threshold) continue
      await attempt(id, async () => {
        const thread = await sync([text])
        next.firing[id] = { since: now.toISOString(), thread, text }
        delete next.pending[id]
      })
    } else if (text === null && firing) {
      await resolve(id, firing, description)
    }
  }

  const ids = new Set(rules.map(({ id }) => id))
  for (const [id, firing] of Object.entries(prev.firing)) {
    if (!ids.has(id)) await resolve(id, firing, `\`${id}\` is no longer checked`)
  }
  return next
}

/**
 * `runRules`, with its state kept as JSON at `key` in `bucket`. Runs mustn't overlap: each would post the same alert.
 * That holds for one cron that finishes before its next tick.
 */
export async function runAlerts<S>(
  bucket: ReadBucket & WriteBucket,
  key: string,
  rules: Rule<S>[],
  snapshot: S,
  sync: Sync,
  options?: RunOptions,
): Promise<AlertState> {
  const prev = await getJson<AlertState>(bucket, key) ?? EMPTY_ALERTS
  const next = await runRules(rules, snapshot, prev, sync, options)
  await putJson(bucket, key, next)
  return next
}
