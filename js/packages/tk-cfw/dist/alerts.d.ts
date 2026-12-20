/**
 * Slack alerts on state changes: one message when a rule starts firing, and a reply in its thread when it resolves.
 */
import { type ReadBucket, type WriteBucket } from './bucket.js';
export interface Rule<S> {
    id: string;
    /** What's true when the rule is OK; follows "Resolved: " */
    description: string;
    /** Message when firing, or null when OK */
    check: (snapshot: S) => string | null;
}
export interface Firing {
    /** ISO timestamp */
    since: string;
    /** ID of the firing message (Slack's `ts`): its thread's parent */
    thread: string;
    text: string;
}
export interface AlertState {
    /** Consecutive bad evaluations, for rules that haven't fired yet */
    pending: Record<string, number>;
    firing: Record<string, Firing>;
}
export declare const EMPTY_ALERTS: AlertState;
/** Post `messages` as a thread (its first message is the parent), or extend `thread`; returns the parent's ID. */
export type Sync = (messages: string[], thread?: string) => Promise<string>;
export interface RunOptions {
    /** Bad evaluations in a row before a rule fires (default 2) */
    threshold?: number;
    now?: Date;
}
/** `Sync` for a `SlackClient` from `@open-athena/thrds`, whose channel is where alerts go. */
export declare const slackSync: (slack: {
    sync(thread: {
        messages: string[];
    }, options?: {
        threadTs?: string;
    }): Promise<{
        threadId: string;
    }>;
}) => Sync;
/**
 * Evaluate `rules`, post transitions, and return the new state. A failed post leaves its rule as it was, to retry next
 * time. A rule that was removed or renamed while firing has its thread resolved.
 */
export declare function runRules<S>(rules: Rule<S>[], snapshot: S, prev: AlertState, sync: Sync, { threshold, now }?: RunOptions): Promise<AlertState>;
/**
 * `runRules`, with its state kept as JSON at `key` in `bucket`. Runs mustn't overlap: each would post the same alert.
 * That holds for one cron that finishes before its next tick.
 */
export declare function runAlerts<S>(bucket: ReadBucket & WriteBucket, key: string, rules: Rule<S>[], snapshot: S, sync: Sync, options?: RunOptions): Promise<AlertState>;
//# sourceMappingURL=alerts.d.ts.map