import { type RefObject } from 'react';
/** What a timeline plays and seeks: an `HTMLMediaElement` (`<video>`, `<audio>`) is one, and so is anything with these
 *  four members (a fake clock in tests, an adapter over another player). */
export interface Clock {
    currentTime: number;
    readonly paused: boolean;
    pause(): void;
    play(): unknown;
}
/** The clock's time, read every animation frame while `enabled`. It re-renders the component that calls it on each
 *  frame the time changes, so keep that component small. */
export declare function usePlayhead(clock: RefObject<Clock | null>, enabled?: boolean): number;
//# sourceMappingURL=clock.d.ts.map