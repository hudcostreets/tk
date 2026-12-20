import { parseCron } from './cron.js';
/** Null once GitHub accepts, or what went wrong */
async function dispatch(url, body, token) {
    if (!token)
        return 'no GitHub token';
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
        });
        if (res.ok)
            return null;
        const { message } = await res.json().catch(() => ({}));
        return `HTTP ${res.status}${message ? `: ${message}` : ''}`;
    }
    catch (e) {
        return String(e);
    }
}
/**
 * Returns a cron handler that starts each job due at that minute, and returns their workflows. If some can't be started,
 * it still starts the rest, posts which and why, then throws, so that Cloudflare shows the run as failed.
 *
 * Call this at the top level of the Worker: a malformed `cron` throws here, at startup, rather than on every tick.
 */
export function clock({ repo, ref = 'main', jobs }) {
    const parsed = jobs.map((job) => ({ ...job, isDue: parseCron(job.cron) }));
    return async (tick, { token, sync }) => {
        // A retry would start the jobs that did start a second time
        tick.noRetry();
        const time = new Date(tick.scheduledTime);
        const due = parsed.filter(({ isDue }) => isDue(time));
        const problems = await Promise.all(due.map(async ({ workflow, inputs }) => {
            const path = `${repo}/actions/workflows/${workflow}`;
            const problem = await dispatch(`https://api.github.com/repos/${path}`, { ref, ...(inputs && { inputs }) }, token);
            return problem === null ? null : { workflow, problem, link: `<https://github.com/${path}|${workflow}>` };
        }));
        const failed = problems.filter((p) => p !== null);
        if (failed.length) {
            const text = failed.map(({ link, problem }) => `:x: Couldn't start ${link}: ${problem}`).join('\n');
            await sync?.([text]).catch((e) => console.error(`clock: couldn't post: ${e}`));
            throw new Error(`clock: ${failed.map(({ workflow, problem }) => `${workflow}: ${problem}`).join('; ')}`);
        }
        return due.map(({ workflow }) => workflow);
    };
}
//# sourceMappingURL=clock.js.map