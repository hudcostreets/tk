/**
 * Slack alerts on state changes: one message when a rule starts firing, and a reply in its thread when it resolves.
 */
import { getJson, putJson } from './bucket.js';
export const EMPTY_ALERTS = { pending: {}, firing: {} };
/** `Sync` for a `SlackClient` from `@open-athena/thrds`, whose channel is where alerts go. */
export const slackSync = (slack) => async (messages, thread) => (await slack.sync({ messages }, thread === undefined ? undefined : { threadTs: thread })).threadId;
const resolved = (description) => `:white_check_mark: *Resolved*: ${description}`;
/**
 * Evaluate `rules`, post transitions, and return the new state. A failed post leaves its rule as it was, to retry next
 * time. A rule that was removed or renamed while firing has its thread resolved.
 */
export async function runRules(rules, snapshot, prev, sync, { threshold = 2, now = new Date() } = {}) {
    const next = { pending: {}, firing: { ...prev.firing } };
    const attempt = async (id, post) => {
        try {
            await post();
        }
        catch (e) {
            console.error(`alert ${id}: ${e}`);
        }
    };
    const resolve = (id, { text, thread }, description) => attempt(id, async () => {
        await sync([text, resolved(description)], thread);
        delete next.firing[id];
    });
    for (const { id, description, check } of rules) {
        const text = check(snapshot);
        const firing = prev.firing[id];
        if (text !== null && !firing) {
            const count = (prev.pending[id] ?? 0) + 1;
            next.pending[id] = count;
            if (count < threshold)
                continue;
            await attempt(id, async () => {
                const thread = await sync([text]);
                next.firing[id] = { since: now.toISOString(), thread, text };
                delete next.pending[id];
            });
        }
        else if (text === null && firing) {
            await resolve(id, firing, description);
        }
    }
    const ids = new Set(rules.map(({ id }) => id));
    for (const [id, firing] of Object.entries(prev.firing)) {
        if (!ids.has(id))
            await resolve(id, firing, `\`${id}\` is no longer checked`);
    }
    return next;
}
/**
 * `runRules`, with its state kept as JSON at `key` in `bucket`. Runs mustn't overlap: each would post the same alert.
 * That holds for one cron that finishes before its next tick.
 */
export async function runAlerts(bucket, key, rules, snapshot, sync, options) {
    const prev = await getJson(bucket, key) ?? EMPTY_ALERTS;
    const next = await runRules(rules, snapshot, prev, sync, options);
    await putJson(bucket, key, next);
    return next;
}
//# sourceMappingURL=alerts.js.map