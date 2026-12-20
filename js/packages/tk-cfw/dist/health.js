/**
 * Add each rule's result to `snapshot`. These are as of this snapshot alone, while an alert waits for `threshold` bad
 * ones in a row, so a check can fail briefly with no alert.
 */
export function withChecks(rules, snapshot) {
    const checks = rules.map(({ id, description, check }) => {
        const text = check(snapshot);
        return { id, ok: text === null, detail: text ?? description };
    });
    return { ...snapshot, checks };
}
/** Respond with the snapshot stored at `key`, readable from any site. 503 if there isn't one yet. */
export async function serveHealth(bucket, key) {
    const obj = await bucket.get(key);
    if (!obj)
        return new Response('No health snapshot yet\n', { status: 503 });
    return new Response(await obj.text(), {
        headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=30', 'access-control-allow-origin': '*' },
    });
}
//# sourceMappingURL=health.js.map