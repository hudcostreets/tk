/**
 * Whether a cron expression fires at a UTC minute, read as GitHub reads `schedule:`: days of the week count from
 * Sunday = 0 (Cloudflare's count from Sunday = 1), and if both kinds of day are restricted, either can match. Numbers
 * only, no names. Throws if the expression is malformed.
 */
export declare function parseCron(expr: string): (time: Date) => boolean;
//# sourceMappingURL=cron.d.ts.map