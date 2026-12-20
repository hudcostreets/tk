/**
 * A project's `/health`: a JSON snapshot, computed on a cron and stored in R2, so that serving it costs one read and its
 * `computed_at` going stale means the cron has stopped.
 *
 * Every snapshot has `computed_at` and `checks`, whatever else the project adds, so that status pages and watchdogs can
 * read any project's.
 */
import type { Rule } from './alerts.js';
import type { ReadBucket } from './bucket.js';
export interface Check {
    id: string;
    ok: boolean;
    /** The rule's message when it isn't OK, else its description */
    detail: string;
}
export interface Snapshot {
    /** Epoch seconds */
    computed_at: number;
}
export type Health<S extends Snapshot> = S & {
    checks: Check[];
};
/**
 * Add each rule's result to `snapshot`. These are as of this snapshot alone, while an alert waits for `threshold` bad
 * ones in a row, so a check can fail briefly with no alert.
 */
export declare function withChecks<S extends Snapshot>(rules: Rule<S>[], snapshot: S): Health<S>;
/** Respond with the snapshot stored at `key`, readable from any site. 503 if there isn't one yet. */
export declare function serveHealth(bucket: ReadBucket, key: string): Promise<Response>;
//# sourceMappingURL=health.d.ts.map