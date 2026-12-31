# `tk-cfw`

Pieces for [Cloudflare Workers][workers] that run on a cron and watch something: [Slack alerts](#alerts) when it breaks or recovers, and a [`/health`](#health) endpoint. Also a [clock](#clock) that starts GitHub workflows on time, and a count of the [D1 rows](#rows-read) each request reads. No dependencies.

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

## Clock

GitHub starts `schedule:` workflows hours late when it's busy, and skips some. A Worker's cron runs on the minute, so let one start them:

```ts
import { SlackClient } from '@open-athena/thrds'
import { clock, slackSync } from 'tk-cfw'

const start = clock({
  repo: 'me/my-repo',
  jobs: [{ workflow: 'daily.yml', cron: '0 10 * * *', inputs: { dry_run: 'false' } }],
})

export default {
  scheduled: async (controller, { GH_DISPATCH_TOKEN, SLACK_BOT_TOKEN }) => {
    const slack = new SlackClient({ token: SLACK_BOT_TOKEN, channel: 'C0123456789' })
    await start(controller, { token: GH_DISPATCH_TOKEN, sync: slackSync(slack) })
  },
} satisfies ExportedHandler<{ GH_DISPATCH_TOKEN: string; SLACK_BOT_TOKEN: string }>
```

- **Worker cron:** `crons = ["* * * * *"]`, whatever the jobs' own times are. Don't copy those into `wrangler.toml`: Cloudflare counts days of the week from Sunday = 1, and GitHub from Sunday = 0.
- **Token:** a fine-grained one, for that repo only, with "Actions: read and write". If the Slack message says `HTTP 401: Bad credentials`, it has probably expired.
- **Inputs:** a workflow started this way gets its inputs' defaults, unlike one started by `schedule:`. If those defaults are for manual runs, such as a dry run, set them here.
- **Keep the workflow's `schedule:`** as a fallback if running twice is harmless. Give it a `concurrency` group, so that the late run waits its turn.

## Rows read

D1 bills rows read, and a query whose plan looks indexed can still read a whole table. crashes' count said `SEARCH crashes USING INDEX dt_severity (dt<?)`, and read all 7.1M crashes on every page view. D1 can't be told to refuse such a query, so count what each request reads:

```ts
import { meterCronRowsRead, meterRowsRead } from 'tk-cfw'

export default {
  fetch: meterRowsRead(handle, {
    bindings: ['CRASHES_DB', 'VEHICLES_DB'],
    budget: url => (url.pathname === '/crashes/count' ? 25_000 : 5_000),
  }),
  scheduled: meterCronRowsRead(tick, { bindings: ['CRASHES_DB'], budget: 20_000 }),
} satisfies ExportedHandler<Env>
```

- **Every response** says how many rows its request had read when it was sent, in `X-D1-Rows-Read`.
- **A request or cron run over its budget** is logged as one line of JSON, with each query's SQL and count (or passed to `over`). Work deferred with `ctx.waitUntil` counts toward the budget: the check waits for it. Turn on Workers Logs (`[observability]`) to keep those lines. Reading them through the API (the telemetry query endpoint) takes a token with Workers Observability Read; without it, an account-owned token gets a 403, code 10104 (found by ctbk). The dashboard's Logs tab needs nothing more.
- **In tests**, run a page's real requests against production's schema in a local D1 (wrangler's `getPlatformProxy`), and check `rowsRead(response)` against the budget. A test catches a bad plan before it ships; the log catches what tests missed. If the Worker's main module can't be imported under Node (it imports `cloudflare:workers` or a `.wasm`), wrap the handler in `meterRowsRead` or `meterCronRowsRead` in the test itself, with the budget function exported from production code, so the test checks the real budget (found by emoji).
- **Anywhere else:** `const rows = new RowsRead()`, use `rows.wrap(env.DB)` in place of `env.DB`, then read `rows.total` and `rows.queries`.

`all()`, `run()`, `first()` and `batch()` are counted, and so are sessions from `withSession()`. `first()` runs as `all()`, since only `all()` returns D1's `meta`, and D1 reads the same rows either way. `raw()` and `exec()` aren't counted: D1 returns no `meta` for them.

[workers]: https://developers.cloudflare.com/workers/
