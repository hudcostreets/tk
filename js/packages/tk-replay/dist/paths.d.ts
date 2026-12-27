/**
 * Vehicles' paths, each a line with a time at each vertex, and where each vehicle is at a moment. The arrays are
 * deck.gl's binary `TripsLayer` input, so the same `Paths` draws the trails (`replayLayers`).
 */
export interface Paths {
    /** What `times` count from: epoch seconds, or any base the site picks */
    from: number;
    /** Path `i`'s vertices are `offsets[i]` to `offsets[i + 1]` */
    offsets: Uint32Array;
    /** Seconds after `from`, nondecreasing along each path. Float32 holds a day to the millisecond */
    times: Float32Array;
    /** lon, lat, lon, lat… */
    positions: Float64Array;
    /**
     * Which vehicle each path is (a bus's trips, say), for `hold`: a vehicle's paths are consecutive, in time order, and
     * one isn't held at a path's end once its next path has begun. Without it, every path is its own vehicle.
     */
    vehicles?: ArrayLike<unknown> | undefined;
}
/** Where each vehicle is at a moment. Only the first `count` entries are current; the arrays are reused */
export interface Heads {
    count: number;
    /** The path each head is on */
    paths: Uint32Array;
    /** The vertex on it each head last passed: index into `times`, and into per-vertex arrays such as colors */
    vertices: Uint32Array;
    /** lon, lat, lon, lat… */
    positions: Float64Array;
}
/**
 * Where each vehicle is at `t` (in `from`'s base): between the vertices either side of it, at a steady speed, on each
 * path that has begun and not ended. A binary search per path. Writes into `heads` when given one for paths as many.
 *
 * `hold`: seconds a vehicle stays at its path's last vertex after it. Live, the newest reports are the end of every
 * path, and a vehicle that misses one would otherwise vanish until the next. A vehicle whose next path (`vehicles`) has
 * begun isn't held.
 */
export declare function headsAt(paths: Paths, t: number, heads?: Heads, hold?: number): Heads;
/** The last time any path reaches (in `from`'s base, plus `from`), or null for no vertices */
export declare function newest({ from, offsets, times }: Paths): number | null;
/** A vertex: seconds after `from`, longitude, latitude */
export type Vertex = readonly [t: number, lon: number, lat: number];
/** `Paths` from plain arrays, one per path: for tests, demos and small data */
export declare function toPaths(from: number, paths: readonly (readonly Vertex[])[], vehicles?: ArrayLike<unknown>): Paths;
//# sourceMappingURL=paths.d.ts.map