/**
 * Starts GitHub Actions workflows on time. GitHub's own `schedule:` often starts them hours late; a Worker's cron runs on
 * the minute, and `workflow_dispatch` starts a run within seconds.
 */
import type { Sync } from './alerts.js';
export interface Job {
    /** File name in `.github/workflows/`. It needs a `workflow_dispatch:` trigger. */
    workflow: string;
    /** Copied from the workflow's `schedule:` (so, UTC) */
    cron: string;
    /**
     * `workflow_dispatch` inputs. One that's left out gets its default from the workflow, where a run started by
     * `schedule:` has no inputs at all.
     */
    inputs?: Record<string, string>;
}
export interface ClockConfig {
    /** `owner/name` */
    repo: string;
    /** Branch or tag to run on (default `main`) */
    ref?: string;
    jobs: Job[];
}
export interface ClockEnv {
    /** GitHub token with "Actions: read and write" on the repo */
    token: string | undefined;
    /** Where to say that a workflow couldn't be started */
    sync?: Sync | undefined;
}
/** The parts of `ScheduledController` used here */
export interface Tick {
    scheduledTime: number;
    noRetry(): void;
}
/**
 * Returns a cron handler that starts each job due at that minute, and returns their workflows. If some can't be started,
 * it still starts the rest, posts which and why, then throws, so that Cloudflare shows the run as failed.
 *
 * Call this at the top level of the Worker: a malformed `cron` throws here, at startup, rather than on every tick.
 */
export declare function clock({ repo, ref, jobs }: ClockConfig): (tick: Tick, env: ClockEnv) => Promise<string[]>;
//# sourceMappingURL=clock.d.ts.map