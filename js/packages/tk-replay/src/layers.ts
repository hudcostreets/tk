import type { Layer } from '@deck.gl/core'
import { TripsLayer, type TripsLayerProps } from '@deck.gl/geo-layers'
import { ScatterplotLayer, type ScatterplotLayerProps } from '@deck.gl/layers'
import type { Heads, Paths } from './paths.js'

export type Color = readonly [number, number, number] | readonly [number, number, number, number]

export interface ReplayLayersOptions {
  paths: Paths
  /** `headsAt(paths, t, …)`'s, filtered as the site likes (keep `count` and the arrays in step) */
  heads: Heads
  /** The moment shown, in `paths.from`'s base plus `from` (epoch seconds, if `from` is) */
  t: number
  /** Seconds of path behind each vehicle, fading out */
  trail: number
  /** RGBA for each vertex, 0–255: a trail's color along it. Alpha 0 hides a path's trail. Keep the same array while it's
   *  unchanged: the trails' buffers are rebuilt only for a new `paths` or `pathColors` */
  pathColors: Uint8Array
  /** RGBA for each head, 0–255, in `heads`' order */
  headColors: Uint8Array
  /** Trail width, px */
  width: number
  /** Head radius, px */
  radius: number
  /** A ring around each head, e.g. in the background's color to separate overlapping dots */
  outline?: { color: Color, width: number } | undefined
  /** Heads can be hovered and clicked; a pick's `index` is the head's, in `heads`. Default false */
  pickable?: boolean | undefined
  /** The two layers' ids, for picking and for adding layers beside them. Default `'trails'` and `'heads'` */
  ids?: { trails?: string | undefined, heads?: string | undefined } | undefined
  /** Any other props for each layer, applied last: e.g. `opacity`, or radii in meters with pixel limits */
  trailsProps?: Partial<TripsLayerProps> | undefined
  headsProps?: Partial<ScatterplotLayerProps> | undefined
}

/** deck.gl's binary `TripsLayer` data for a `Paths` and its colors, made once per pair */
const tripsData = new WeakMap<Paths, WeakMap<Uint8Array, object>>()
function trips(paths: Paths, colors: Uint8Array): object {
  let byColors = tripsData.get(paths)
  if (!byColors) tripsData.set(paths, byColors = new WeakMap())
  let data = byColors.get(colors)
  if (!data) {
    data = {
      length: paths.offsets.length - 1,
      startIndices: paths.offsets,
      attributes: {
        getPath: { value: paths.positions, size: 2 },
        getTimestamps: { value: paths.times, size: 1 },
        getColor: { value: colors, size: 4, normalized: true },
      },
    }
    byColors.set(colors, data)
  }
  return data
}

/**
 * The trails (a `TripsLayer`) and the heads (a `ScatterplotLayer`) at `t`, from typed arrays, for a `MapboxOverlay` or a
 * `Deck`. Spread them into the overlay's `layers`, with any of the site's own after them.
 */
export function replayLayers(o: ReplayLayersOptions): [Layer, Layer] {
  const { paths, heads, t, trail, pathColors, headColors, width, radius, outline, pickable = false, ids = {}, trailsProps, headsProps } = o
  return [
    new TripsLayer<unknown>({
      id: ids.trails ?? 'trails',
      data: trips(paths, pathColors) as never,
      _pathType: 'open',
      positionFormat: 'XY',
      currentTime: t - paths.from,
      trailLength: trail,
      fadeTrail: true,
      widthUnits: 'pixels',
      getWidth: width,
      capRounded: true,
      jointRounded: true,
      ...trailsProps as object,
    }),
    new ScatterplotLayer<unknown>({
      id: ids.heads ?? 'heads',
      data: {
        length: heads.count,
        attributes: {
          // A copy: `heads`' arrays are rewritten by the next `headsAt`, perhaps before deck draws this frame
          getPosition: { value: heads.positions.slice(0, 2 * heads.count), size: 2 },
          getFillColor: { value: headColors.subarray(0, 4 * heads.count), size: 4, normalized: true },
        },
      } as never,
      positionFormat: 'XY',
      radiusUnits: 'pixels',
      getRadius: radius,
      ...outline
        ? { stroked: true, lineWidthUnits: 'pixels' as const, getLineWidth: outline.width, getLineColor: outline.color as never, updateTriggers: { getLineColor: [outline.color.join()] } }
        : {},
      pickable,
      ...headsProps as object,
    }),
  ]
}
