/**
 * Empty lines of the PMC report lists: a list starts with none ("+" adds one), every line can be taken off, and lines left
 * empty are not saved and not printed.
 */

/** Nothing written in it: every box empty (a number or a tick counts as written) */
export function isBlank(x: unknown): boolean {
  if (x === null || x === undefined) return true
  if (typeof x === 'string') return !x.trim()
  if (Array.isArray(x)) return x.every(isBlank)
  if (typeof x === 'object') return Object.values(x as Record<string, unknown>).every(isBlank)
  return false
}

/** The lines with something written */
export const solid = <T>(list: T[]): T[] => list.filter((x) => !isBlank(x))

/** A print table's lines: the written ones, or one "Nil" line across the table when there are none */
export function printRows<T extends object>(list: T[], make: (x: T | null, i: number) => string): string {
  const kept = solid(list)
  if (kept.length) return kept.map((x, i) => make(x, i)).join('')
  const span = (make(null, 0).match(/<td/g) ?? []).length || 1
  return `<tr><td colspan="${span}" class="c" style="color:#64748b;font-style:italic">Nil</td></tr>`
}

/** Short points for a print: numbered, or "Nil" */
export function printPoints(list: string[], esc: (s: string) => string): string {
  const kept = list.filter((x) => x.trim())
  return kept.length ? kept.map((x, i) => `${i + 1}. ${esc(x)}`).join('<br>') : '<span style="color:#64748b;font-style:italic">Nil</span>'
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const parts = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '')
  return m ? { d: Number(m[3]), m: MONTHS[Number(m[2]) - 1], y: m[1] } : null
}
/** 1 – 7 Dec 2026 · 29 Dec – 4 Jan 2027 · 29 Dec 2026 – 4 Jan 2027 (without the year: `year` false) */
export function spanText(a: string, b: string, year = true): string {
  const x = parts(a)
  const y = parts(b)
  if (!x || !y) return `${a} – ${b}`
  const end = `${y.d} ${y.m}${year ? ` ${y.y}` : ''}`
  if (x.y !== y.y) return `${x.d} ${x.m}${year ? ` ${x.y}` : ''} – ${end}`
  return x.m === y.m ? `${x.d} – ${end}` : `${x.d} ${x.m} – ${end}`
}
