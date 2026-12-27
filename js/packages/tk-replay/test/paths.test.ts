import { describe, expect, it } from 'vitest'
import { headsAt, newest, toPaths, type Paths, type Vertex } from '../src/index.js'

const FROM = 1797717600
// About 111 m per .001° of latitude
const north = (...points: [t: number, millidegrees: number][]): Vertex[] => points.map(([t, d]) => [t, -74.05, 40.7 + d / 1000])
const at = (paths: Paths, t: number, hold?: number) => {
  const { count, paths: ps, vertices, positions } = headsAt(paths, FROM + t, undefined, hold)
  return Array.from({ length: count }, (_, i) => ({ path: ps[i], vertex: vertices[i], lat: +positions[2 * i + 1]!.toFixed(4) }))
}

describe('headsAt', () => {
  const moving = toPaths(FROM, [north([0, 0], [100, 10], [200, 10]), north([150, 0], [160, 1])])
  it('puts each vehicle part way along, and only while its path lasts', () => {
    expect([50, 155, 200].map(t => at(moving, t))).toEqual([
      [{ path: 0, vertex: 0, lat: 40.705 }],
      [{ path: 0, vertex: 1, lat: 40.71 }, { path: 1, vertex: 3, lat: 40.7005 }],
      [],
    ])
  })
  // Vehicle 1's second path starts where its first ends, at 100
  const trips = [north([0, 0], [100, 10]), north([100, 10], [130, 13]), north([0, 0], [50, 5])]
  it('holds a vehicle at its last vertex for `hold` seconds, unless its next path has begun', () => {
    const paths = toPaths(FROM, trips, ['1', '1', '2'])
    expect([40, 100, 109, 140, 189, 190].map(t => at(paths, t, 60).map(({ path, lat }) => ({ path, lat })))).toEqual([
      [{ path: 0, lat: 40.704 }, { path: 2, lat: 40.704 }],
      [{ path: 1, lat: 40.71 }, { path: 2, lat: 40.705 }],
      [{ path: 1, lat: 40.7109 }, { path: 2, lat: 40.705 }],
      [{ path: 1, lat: 40.713 }],
      [{ path: 1, lat: 40.713 }],
      [],
    ])
  })
  it('holds every path, without `vehicles`', () => {
    expect(at(toPaths(FROM, trips), 100, 60)).toEqual([
      { path: 0, vertex: 1, lat: 40.71 },
      { path: 1, vertex: 2, lat: 40.71 },
      { path: 2, vertex: 5, lat: 40.705 },
    ])
  })
  it('skips empty paths', () => {
    expect(at(toPaths(FROM, [[], north([0, 0], [10, 1])]), 5)).toEqual([{ path: 1, vertex: 0, lat: 40.7005 }])
  })
  it('reuses `heads` for as many paths, and replaces it otherwise', () => {
    const heads = headsAt(moving, FROM + 50)
    expect([headsAt(moving, FROM + 155, heads) === heads, heads.count, headsAt(toPaths(FROM, [north([0, 0], [10, 1])]), FROM, heads) === heads])
      .toEqual([true, 2, false])
  })
})

describe('newest', () => {
  it('is the last time any path reaches', () => {
    expect([newest(toPaths(FROM, [north([0, 0], [100, 10]), north([20, 0], [130, 5]), []])), newest(toPaths(FROM, []))]).toEqual([FROM + 130, null])
  })
})
