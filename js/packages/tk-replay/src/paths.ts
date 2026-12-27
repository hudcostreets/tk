/**
 * Vehicles' paths, each a line with a time at each vertex, and where each vehicle is at a moment. The arrays are
 * deck.gl's binary `TripsLayer` input, so the same `Paths` draws the trails (`replayLayers`).
 */

const { max } = Math

export interface Paths {
  /** What `times` count from: epoch seconds, or any base the site picks */
  from: number
  /** Path `i`'s vertices are `offsets[i]` to `offsets[i + 1]` */
  offsets: Uint32Array
  /** Seconds after `from`, nondecreasing along each path. Float32 holds a day to the millisecond */
  times: Float32Array
  /** lon, lat, lon, lat… */
  positions: Float64Array
  /**
   * Which vehicle each path is (a bus's trips, say), for `hold`: a vehicle's paths are consecutive, in time order, and
   * one isn't held at a path's end once its next path has begun. Without it, every path is its own vehicle.
   */
  vehicles?: ArrayLike<unknown> | undefined
}

/** Where each vehicle is at a moment. Only the first `count` entries are current; the arrays are reused */
export interface Heads {
  count: number
  /** The path each head is on */
  paths: Uint32Array
  /** The vertex on it each head last passed: index into `times`, and into per-vertex arrays such as colors */
  vertices: Uint32Array
  /** lon, lat, lon, lat… */
  positions: Float64Array
}

/**
 * Where each vehicle is at `t` (in `from`'s base): between the vertices either side of it, at a steady speed, on each
 * path that has begun and not ended. A binary search per path. Writes into `heads` when given one for paths as many.
 *
 * `hold`: seconds a vehicle stays at its path's last vertex after it. Live, the newest reports are the end of every
 * path, and a vehicle that misses one would otherwise vanish until the next. A vehicle whose next path (`vehicles`) has
 * begun isn't held.
 */
export function headsAt(paths: Paths, t: number, heads?: Heads, hold = 0): Heads {
  const { from, offsets, times, positions, vehicles } = paths
  const n = offsets.length - 1
  const out = heads?.paths.length === n
    ? heads
    : { count: 0, paths: new Uint32Array(n), vertices: new Uint32Array(n), positions: new Float64Array(2 * n) }
  const s = t - from
  let count = 0
  for (let i = 0; i < n; i++) {
    let lo = offsets[i]!
    let hi = offsets[i + 1]! - 1
    if (hi < lo || s < times[lo]!) continue
    if (s >= times[hi]!) {
      // A path that runs on into the same vehicle's next ends where that one starts, so isn't held
      const next = vehicles && i + 1 < n && vehicles[i + 1] === vehicles[i] && s >= times[offsets[i + 1]!]!
      if (s - times[hi]! >= hold || next) continue
      out.paths[count] = i
      out.vertices[count] = hi
      out.positions[2 * count] = positions[2 * hi]!
      out.positions[2 * count + 1] = positions[2 * hi + 1]!
      count++
      continue
    }
    while (hi - lo > 1) {
      const mid = (lo + hi) >>> 1
      if (times[mid]! <= s) lo = mid
      else hi = mid
    }
    const f = (s - times[lo]!) / (times[hi]! - times[lo]!)
    out.paths[count] = i
    out.vertices[count] = lo
    out.positions[2 * count] = positions[2 * lo]! + f * (positions[2 * hi]! - positions[2 * lo]!)
    out.positions[2 * count + 1] = positions[2 * lo + 1]! + f * (positions[2 * hi + 1]! - positions[2 * lo + 1]!)
    count++
  }
  out.count = count
  return out
}

/** The last time any path reaches (in `from`'s base, plus `from`), or null for no vertices */
export function newest({ from, offsets, times }: Paths): number | null {
  let last = -Infinity
  for (let i = 1; i < offsets.length; i++) if (offsets[i]! > offsets[i - 1]!) last = max(last, times[offsets[i]! - 1]!)
  return last === -Infinity ? null : from + last
}

/** A vertex: seconds after `from`, longitude, latitude */
export type Vertex = readonly [t: number, lon: number, lat: number]

/** `Paths` from plain arrays, one per path: for tests, demos and small data */
export function toPaths(from: number, paths: readonly (readonly Vertex[])[], vehicles?: ArrayLike<unknown>): Paths {
  const offsets = new Uint32Array(paths.length + 1)
  paths.forEach((p, i) => { offsets[i + 1] = offsets[i]! + p.length })
  const total = offsets[paths.length]!
  const times = new Float32Array(total)
  const positions = new Float64Array(2 * total)
  let k = 0
  for (const p of paths) {
    for (const [t, lon, lat] of p) {
      times[k] = t
      positions[2 * k] = lon
      positions[2 * k + 1] = lat
      k++
    }
  }
  return { from, offsets, times, positions, ...vehicles ? { vehicles } : {} }
}
