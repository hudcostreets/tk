/** Frames in a movie `seconds` long at `fps` */
export declare function movieFrames(seconds: number, fps: number): number;
/**
 * The moments for a video of `from` to `to` lasting `seconds` at `fps`: one per frame, evenly spaced, starting at `from`
 * (as njt's `movie.mjs` steps). The last is one frame's worth before `to`. For a page whose movie mode seeks by time:
 * its `seek(i)` shows `times[i]`.
 */
export declare function movieTimes(from: number, to: number, seconds: number, fps: number): number[];
//# sourceMappingURL=times.d.ts.map