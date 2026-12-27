import { describe, expect, it } from 'vitest'
import { headsAt, replayLayers, toPaths, type ReplayLayersOptions } from '../src/index.js'

const FROM = 1797717600
const paths = toPaths(FROM, [[[0, -74, 40.7], [100, -74, 40.71]], [[50, -74.1, 40.7], [150, -74.1, 40.72]], [[500, -74, 40.7], [600, -74, 40.7]]])
const pathColors = new Uint8Array(4 * 6).fill(200)
const options = (o: Partial<ReplayLayersOptions> = {}): ReplayLayersOptions => {
  const heads = headsAt(paths, FROM + 75)
  return { paths, heads, t: FROM + 75, trail: 60, pathColors, headColors: new Uint8Array(4 * heads.paths.length).fill(9), width: 3, radius: 4, ...o }
}
type Binary = { length: number, startIndices?: Uint32Array, attributes: Record<string, { value: Float64Array | Uint8Array, size: number }> }

describe('replayLayers', () => {
  it('draws trails up to `t`, and a dot per head', () => {
    const [trails, heads] = replayLayers(options())
    const [t, h] = [trails.props as Record<string, unknown>, heads.props as Record<string, unknown>]
    const [td, hd] = [t.data as Binary, h.data as Binary]
    expect({
      trails: { id: trails.id, currentTime: t.currentTime, trailLength: t.trailLength, getWidth: t.getWidth, length: td.length, startIndices: td.startIndices === paths.offsets, color: td.attributes.getColor!.value === pathColors },
      heads: { id: heads.id, length: hd.length, positions: [...hd.attributes.getPosition!.value].map(v => +v.toFixed(3)), colors: [...hd.attributes.getFillColor!.value], getRadius: h.getRadius, pickable: h.pickable, stroked: h.stroked },
    }).toEqual({
      trails: { id: 'trails', currentTime: 75, trailLength: 60, getWidth: 3, length: 3, startIndices: true, color: true },
      heads: { id: 'heads', length: 2, positions: [-74, 40.708, -74.1, 40.705], colors: Array(8).fill(9), getRadius: 4, pickable: false, stroked: false },
    })
  })
  it('takes ids, picking and an outline', () => {
    const [trails, heads] = replayLayers(options({ ids: { trails: 'bus-trails', heads: 'buses' }, pickable: true, outline: { color: [255, 255, 255], width: 1 } }))
    const h = heads.props as Record<string, unknown>
    expect([trails.id, heads.id, h.pickable, h.stroked, h.getLineWidth, h.getLineColor]).toEqual(['bus-trails', 'buses', true, true, 1, [255, 255, 255]])
  })
  it('applies other props last', () => {
    const [trails, heads] = replayLayers(options({ trailsProps: { opacity: 0.8, widthUnits: 'meters', widthMinPixels: 1.5 }, headsProps: { radiusUnits: 'meters', radiusMinPixels: 2, radiusMaxPixels: 5 } }))
    const [t, h] = [trails.props as Record<string, unknown>, heads.props as Record<string, unknown>]
    expect([t.opacity, t.widthUnits, t.widthMinPixels, t.trailLength, h.radiusUnits, h.radiusMinPixels, h.radiusMaxPixels, h.getRadius]).toEqual([0.8, 'meters', 1.5, 60, 'meters', 2, 5, 4])
  })
  it('makes the trails\' data once for a `paths` and its colors', () => {
    const data = (o: Partial<ReplayLayersOptions>) => replayLayers(options(o))[0].props.data
    const other = new Uint8Array(pathColors)
    expect([data({}) === data({ t: FROM + 90 }), data({}) === data({ pathColors: other })]).toEqual([true, false])
  })
  it('copies the heads\' positions, which the next `headsAt` rewrites', () => {
    const o = options()
    const [, heads] = replayLayers(o)
    headsAt(paths, FROM + 140, o.heads)
    expect([...(heads.props.data as unknown as Binary).attributes.getPosition!.value].map(v => +v.toFixed(3))).toEqual([-74, 40.708, -74.1, 40.705])
  })
})
