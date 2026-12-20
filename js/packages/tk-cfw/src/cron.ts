/** Bounds of the five fields: minute, hour, day of month, month, day of week (0 and 7 are both Sunday) */
const BOUNDS = [[0, 59], [0, 23], [1, 31], [1, 12], [0, 7]] as const

/** The values a field allows, or null for `*`. Takes `*`, `a`, `a-b`, any of those with a step (`/n`), and lists. */
function parseField(field: string, [lo, hi]: readonly [number, number]): Set<number> | null {
  if (field === '*') return null
  const out = new Set<number>()
  for (const part of field.split(',')) {
    const m = /^(?:\*|(\d+)(?:-(\d+))?)(?:\/(\d+))?$/.exec(part)
    if (!m) throw new Error(`bad cron field: ${field}`)
    const [, a, b, n] = m
    const from = a === undefined ? lo : +a
    const to = b !== undefined ? +b : a === undefined || n !== undefined ? hi : from
    const step = n === undefined ? 1 : +n
    if (from < lo || to > hi || from > to || step < 1) throw new Error(`bad cron field: ${field}`)
    for (let v = from; v <= to; v += step) out.add(v)
  }
  return out
}

/**
 * Whether a cron expression fires at a UTC minute, read as GitHub reads `schedule:`: days of the week count from
 * Sunday = 0 (Cloudflare's count from Sunday = 1), and if both kinds of day are restricted, either can match. Numbers
 * only, no names. Throws if the expression is malformed.
 */
export function parseCron(expr: string): (time: Date) => boolean {
  const fields = expr.trim().split(/\s+/)
  if (fields.length !== 5) throw new Error(`cron needs 5 fields: ${expr}`)
  const [minute, hour, date, month, weekday] = fields.map((f, i) => parseField(f, BOUNDS[i]!)) as
    [Set<number> | null, Set<number> | null, Set<number> | null, Set<number> | null, Set<number> | null]
  if (weekday?.has(7)) weekday.add(0)
  const has = (set: Set<number> | null, v: number): boolean => set === null || set.has(v)
  return (t) => {
    const dateOk = has(date, t.getUTCDate())
    const weekdayOk = has(weekday, t.getUTCDay())
    const dayOk = date && weekday ? dateOk || weekdayOk : dateOk && weekdayOk
    return dayOk && has(minute, t.getUTCMinutes()) && has(hour, t.getUTCHours()) && has(month, t.getUTCMonth() + 1)
  }
}
