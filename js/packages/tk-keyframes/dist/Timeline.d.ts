import { type ReactElement, type ReactNode, type RefObject } from 'react';
import type { Clock } from './clock.js';
export interface TimelineProps {
    /** What the timeline plays and seeks: a `<video>`, or anything with its `currentTime`, `paused`, `pause()` and
     *  `play()` */
    clock: RefObject<Clock | null>;
    /** Seconds */
    duration: number;
    /** Drawn under the track, filling it: thumbnails, a spectrogram, a sparkline */
    strip?: ReactNode | undefined;
    /** A trim range, with a handle at each end: give both and `onTrim`, or none */
    start?: number | undefined;
    end?: number | undefined;
    onTrim?: ((start: number, end: number) => void) | undefined;
    /** The shortest trim, in seconds: 0.1 by default */
    minLength?: number | undefined;
    /** Keyframe times, in order: diamonds that move the playhead there. With three or more, the segment the playhead is
     *  in is tinted, which is the one an `EasePicker` edits. */
    marks?: readonly number[] | undefined;
    /** Frames per second: a trim handle's arrow keys move it a frame, and a second with Shift. 30 by default */
    fps?: number | undefined;
    /** Times as the site writes them: `m:ss.cc` by default */
    format?: ((t: number) => string) | undefined;
    /** The track's name, for screen readers: "Timeline" by default */
    label?: string | undefined;
    className?: string | undefined;
}
/**
 * A track over time: a playhead that follows the clock, a strip under it, an optional trim range, and keyframe marks.
 * A press on the track pauses and seeks, and a drag scrubs; on release, playback resumes if it was playing. A trim
 * handle drags (or moves by keys) with the playhead on it, which goes back to the range's start on release.
 */
export declare function Timeline({ clock, duration, strip, start, end, onTrim, minLength, marks, fps, format, label, className, }: TimelineProps): ReactElement;
//# sourceMappingURL=Timeline.d.ts.map