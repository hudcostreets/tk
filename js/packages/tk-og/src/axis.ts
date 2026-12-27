const { ceil, floor, log10, max } = Math

export interface TicksOpts {
  /** About how many steps (default 6). */
  n?: number
  /** Step sizes per power of ten (default `[1, 2, 2.5, 5]`). */
  steps?: readonly number[]
  /** The smallest step: `1` for counts, so an axis never steps by a fraction. */
  minStep?: number
  /** Extend past `lo` and `hi` to the ticks around them, for an axis that ends on a tick (default: ticks inside). */
  cover?: boolean
}

/** Round ticks over `[lo, hi]`: a step from `steps` × 10^k, about `n` of them. An empty range (`hi <= lo`) counts as
 *  one `minStep` (or 1) wide. */
export function niceTicks(lo: number, hi: number, { n = 6, steps = [1, 2, 2.5, 5], minStep, cover = false }: TicksOpts = {}): number[] {
  if (!(hi > lo)) hi = lo + (minStep ?? 1)
  const raw = (hi - lo) / n
  const mag = 10 ** floor(log10(raw))
  let step = [...steps, 10].map(m => m * mag).find(s => s >= raw * (1 - 1e-9))!
  if (minStep !== undefined) step = max(step, minStep)
  const first = (cover ? floor(lo / step + 1e-9) : ceil(lo / step - 1e-9)) * step
  const last = cover ? ceil(hi / step - 1e-9) * step : hi
  // Rounded to the step's precision (2.5 × 10^k needs a digit more), so 0.1 + 0.2 is 0.3
  const digits = max(0, ceil(-log10(step) - 1e-9) + 1)
  const out: number[] = []
  // `|| 0`: a tick at a `lo` just under zero would label `-0`
  for (let i = 0, v = first; v <= last + step * 1e-9; v = first + ++i * step) out.push(Number(v.toFixed(digits)) || 0)
  return out
}

/** Labels' positions (y's, or x's) pushed at least `gap` apart and kept inside `[lo, hi]`, in their original order:
 *  for labels at the ends of lines that would overlap. */
export function spread(ps: readonly number[], gap: number, lo: number, hi: number): number[] {
  const order = ps.map((p, i) => [p, i] as const).sort((a, b) => a[0] - b[0])
  const out = order.map(([p]) => p)
  for (let k = 1; k < out.length; k++) out[k] = max(out[k]!, out[k - 1]! + gap)
  const over = out.length ? out[out.length - 1]! - hi : 0
  if (over > 0) {
    for (let k = out.length - 1; k >= 0; k--) out[k] = Math.min(out[k]! - over, k < out.length - 1 ? out[k + 1]! - gap : Infinity)
  }
  for (let k = 0; k < out.length; k++) out[k] = max(out[k]!, lo + k * gap)
  const res = new Array<number>(ps.length)
  order.forEach(([, i], k) => { res[i] = out[k]! })
  return res
}
