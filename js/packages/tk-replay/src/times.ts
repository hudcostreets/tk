const { round } = Math

/**
 * The moments for a video of `from` to `to` lasting `seconds` at `fps`: one per frame, evenly spaced, starting at `from`
 * (as njt's `movie.mjs` steps). The last is one frame's worth before `to`.
 */
export function movieTimes(from: number, to: number, seconds: number, fps: number): number[] {
  const frames = round(seconds * fps)
  return Array.from({ length: frames }, (_, i) => from + i / frames * (to - from))
}
