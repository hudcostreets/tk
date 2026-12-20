# `tk-cfw`

Pieces for [Cloudflare Workers][workers] that watch something on a cron: Slack alerts when it breaks or recovers, and a `/health` endpoint. No dependencies.

```ts
import { SlackClient } from '@open-athena/thrds'
import { putJson, runAlerts, serveHealth, slackSync, withChecks, type Rule } from 'tk-cfw'

interface Snapshot { computed_at: number; saved_at: number }

const RULES: Rule<Snapshot>[] = [{
  id: 'stale',
  description: 'data is up to date',
  check: ({ computed_at, saved_at }) => {
    const min = Math.round((computed_at - saved_at) / 60)
    return min <= 10 ? null : `:warning: no new data for ${min} min`
  },
}]

export default {
  async scheduled(_event, { BUCKET, SLACK_BOT_TOKEN }) {
    const latest = await BUCKET.head('latest.json')
    const snapshot = { computed_at: Date.now() / 1000, saved_at: (latest?.uploaded.getTime() ?? 0) / 1000 }
    await putJson(BUCKET, 'state/health.json', withChecks(RULES, snapshot))
    const slack = new SlackClient({ token: SLACK_BOT_TOKEN, channel: 'C0123456789' })
    await runAlerts(BUCKET, 'state/alerts.json', RULES, snapshot, slackSync(slack))
  },
  fetch: (_request, { BUCKET }) => serveHealth(BUCKET, 'state/health.json'),
} satisfies ExportedHandler<{ BUCKET: R2Bucket; SLACK_BOT_TOKEN: string }>
```

## Alerts

A `Rule` returns a message when something's wrong, or null when it isn't. `runAlerts` posts that message once the rule has failed twice in a row (`threshold`), says nothing more while it keeps failing, and replies "Resolved" in the thread when it passes. If a post fails, it's retried on the next run. Removing or renaming a rule that's firing resolves its thread.

State is one JSON object in R2. Runs mustn't overlap, or each would post the same alert. `runRules` is the same thing without the storage, and `Sync` is the only thing it needs from Slack, so anything that can post and reply works.

## Health

Every project's `/health` has the same two fields, plus whatever it adds, so that one status page or watchdog can read them all:

```json
{"computed_at": 1797778428.3, "checks": [{"id": "stale", "ok": true, "detail": "data is up to date"}]}
```

`withChecks` fills in `checks` from the alert rules: `detail` is the rule's message when it fails, and its `description` when it passes. If `computed_at` is old, the cron has stopped.

[workers]: https://developers.cloudflare.com/workers/
