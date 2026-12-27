const { round } = Math

/** Frames in a movie `seconds` long at `fps` */
export function movieFrames(seconds: number, fps: number): number {
  return round(seconds * fps)
}

/**
 * The moments for a video of `from` to `to` lasting `seconds` at `fps`: one per frame, evenly spaced, starting at `from`
 * (as njt's `movie.mjs` steps). The last is one frame's worth before `to`. For a page whose movie mode seeks by time:
 * its `seek(i)` shows `times[i]`.
 */
export function movieTimes(from: number, to: number, seconds: number, fps: number): number[] {
  const frames = movieFrames(seconds, fps)
  return Array.from({ length: frames }, (_, i) => from + i / frames * (to - from))
}
