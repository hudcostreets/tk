import type { Layer } from '@deck.gl/core';
import { type TripsLayerProps } from '@deck.gl/geo-layers';
import { type ScatterplotLayerProps } from '@deck.gl/layers';
import type { Heads, Paths } from './paths.js';
export type Color = readonly [number, number, number] | readonly [number, number, number, number];
export interface ReplayLayersOptions {
    paths: Paths;
    /** `headsAt(paths, t, …)`'s, filtered as the site likes (keep `count` and the arrays in step) */
    heads: Heads;
    /** The moment shown, in `paths.from`'s base plus `from` (epoch seconds, if `from` is) */
    t: number;
    /** Seconds of path behind each vehicle, fading out */
    trail: number;
    /** RGBA for each vertex, 0–255: a trail's color along it. Alpha 0 hides a path's trail. Keep the same array while it's
     *  unchanged: the trails' buffers are rebuilt only for a new `paths` or `pathColors` */
    pathColors: Uint8Array;
    /** RGBA for each head, 0–255, in `heads`' order */
    headColors: Uint8Array;
    /** Trail width, px */
    width: number;
    /** Head radius, px */
    radius: number;
    /** A ring around each head, e.g. in the background's color to separate overlapping dots */
    outline?: {
        color: Color;
        width: number;
    } | undefined;
    /** Heads can be hovered and clicked; a pick's `index` is the head's, in `heads`. Default false */
    pickable?: boolean | undefined;
    /** The two layers' ids, for picking and for adding layers beside them. Default `'trails'` and `'heads'` */
    ids?: {
        trails?: string | undefined;
        heads?: string | undefined;
    } | undefined;
    /** Any other props for each layer, applied last: e.g. `opacity`, or radii in meters with pixel limits */
    trailsProps?: Partial<TripsLayerProps> | undefined;
    headsProps?: Partial<ScatterplotLayerProps> | undefined;
}
/**
 * The trails (a `TripsLayer`) and the heads (a `ScatterplotLayer`) at `t`, from typed arrays, for a `MapboxOverlay` or a
 * `Deck`. Spread them into the overlay's `layers`, with any of the site's own after them.
 */
export declare function replayLayers(o: ReplayLayersOptions): [Layer, Layer];
//# sourceMappingURL=layers.d.ts.map