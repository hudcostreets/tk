/** The most wall-clock time one frame may count: after a tab comes back from the background, the clock steps on from
 *  where it was rather than leaping by however long the tab was away */
export declare const MAX_FRAME_MS = 100;
/**
 * The clock's step: `t` advanced by `dtMs` of wall-clock time (at most `MAX_FRAME_MS`) at `rate` seconds per second,
 * then passed through `next`, which skips gaps in the data (returning the time to show) or ends the replay (null).
 */
export declare function advance(t: number, dtMs: number, rate: number, next?: (t: number) => number | null): number | null;
export interface ReplayClock {
    /** Where to start */
    start: number;
    /** Seconds of replay per second of watching */
    rate: number;
    playing: boolean;
    /**
     * False while the data for the current moment loads: the clock waits. A function is asked at each frame, for data that
     * depends on the time shown (an hour's file, say), which isn't known until this hook returns it
     */
    ready?: boolean | ((t: number) => boolean) | undefined;
    /** The time to show for `t`: `t` itself, the start of the next stretch with data, or null past the end. Default: `t` */
    next?: ((t: number) => number | null) | undefined;
    /** At the end: where to go on from, to loop. Without it the clock stops there and calls `onEnd` */
    loop?: number | undefined;
    onEnd?: (() => void) | undefined;
}
/** The clock's time, read when it's needed rather than rendered: the latest step or seek, before React renders it */
export interface ClockRef {
    readonly current: number;
}
/**
 * A replay's clock: the time shown, advanced each animation frame while `playing` and `ready`; a setter for seeking;
 * and the time as a ref, for handlers that read it synchronously (step, scrub, a movie seek). The step is `advance`'s.
 */
export declare function useReplayClock({ start, rate, playing, ready, next, loop, onEnd }: ReplayClock): [number, (t: number) => void, ClockRef];
//# sourceMappingURL=clock.d.ts.map