import { toPaths, type Vertex } from 'tk-replay'

const { floor, max, min } = Math

/** A grid of streets, about 120 m apart, around Jersey City */
export const [LON0, LAT0, STEP] = [-74.07, 40.72, 0.0015]
/** Longitude's steps are longer, so the blocks are square */
export const LON_STEP = STEP / Math.cos(LAT0 * Math.PI / 180)
export const BLOCKS = 16
export const COLORS = [[217, 58, 48], [255, 153, 0], [77, 146, 251], [101, 193, 0], [154, 111, 209], [0, 166, 166]] as const
export const HOUR = 3600

/** A seeded random number generator, so the vehicles go the same way each load */
function random(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 2 ** 32
  }
}

/**
 * Vehicles wandering the grid for an hour, a block every 20 to 40 seconds with a pause now and then. Some lose their
 * reports for a while (a gap between two paths of one vehicle), and some stop reporting early: what `hold` covers.
 */
export function vehicles(n: number) {
  const rand = random(7)
  const paths: Vertex[][] = []
  const owners: number[] = []
  for (let v = 0; v < n; v++) {
    let [x, y] = [floor(rand() * BLOCKS), floor(rand() * BLOCKS)]
    let t = rand() * 300
    const end = HOUR - rand() * 600
    let path: Vertex[] = []
    while (t < end) {
      path.push([t, LON0 + x * LON_STEP, LAT0 + y * STEP])
      if (rand() < 0.1) {
        t += 30 + rand() * 60
        path.push([t, LON0 + x * LON_STEP, LAT0 + y * STEP])
      }
      if (rand() < 0.02 && path.length > 1) {
        // Quiet for a minute or two, then reporting again on a new path
        paths.push(path)
        owners.push(v)
        path = []
        t += 60 + rand() * 60
      }
      const dir = floor(rand() * 4)
      x = max(0, min(BLOCKS - 1, x + [1, -1, 0, 0][dir]!))
      y = max(0, min(BLOCKS - 1, y + [0, 0, 1, -1][dir]!))
      t += 20 + rand() * 20
    }
    if (path.length) {
      paths.push(path)
      owners.push(v)
    }
  }
  return { paths: toPaths(0, paths, owners), owners }
}

export const streets = Array.from({ length: BLOCKS }, (_, i) => [
  [[LON0 + i * LON_STEP, LAT0], [LON0 + i * LON_STEP, LAT0 + (BLOCKS - 1) * STEP]],
  [[LON0, LAT0 + i * STEP], [LON0 + (BLOCKS - 1) * LON_STEP, LAT0 + i * STEP]],
]).flat()

export const clockText = (t: number) => `${floor(t / 60)}:${`${floor(t % 60)}`.padStart(2, '0')}`
