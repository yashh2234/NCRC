/** One way to show dates and times everywhere: "01/12/2026", "09:44 AM" and "01/12/2026, 09:44 AM" (India time). */
const ZONE = 'Asia/Kolkata'

const parts = (d: Date, options: Intl.DateTimeFormatOptions) =>
  Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, ...options }).formatToParts(d).map((p) => [p.type, p.value]))

const toDate = (value: Date | string | number | null | undefined): Date | null => {
  if (value === null || value === undefined || value === '') return null
  const d = value instanceof Date ? value : new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}

/** "09:44 AM"; '' when there is no time */
export function timeOf(value: Date | string | number | null | undefined): string {
  const d = toDate(value)
  if (!d) return ''
  const p = parts(d, { hour: '2-digit', minute: '2-digit', hour12: true })
  return `${p.hour.padStart(2, '0')}:${p.minute} ${(p.dayPeriod ?? '').toUpperCase()}`.trim()
}

/**
 * Every date in the software reads dd/mm/yyyy: "01/12/2026".
 * "2026-12-01" (a date with no time) is that day as written, never moved by the time zone; a moment
 * ("2026-12-01T18:40:00Z", a Date) is its day in India; "01/12/2026" / "01-12-2026" come back with slashes;
 * '' when there is no date; other text as written.
 */
export function dateOf(value: Date | string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return ''
  if (typeof value === 'string') {
    const s = value.trim()
    const ymd = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/)
    if (ymd) return ymd[1] === '0000' ? '' : `${ymd[3].padStart(2, '0')}/${ymd[2].padStart(2, '0')}/${ymd[1]}`
    const dmy = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/)
    if (dmy) return `${dmy[1].padStart(2, '0')}/${dmy[2].padStart(2, '0')}/${dmy[3]}`
    // "2026-12-01 00:00:00" (a date column read as a moment): the day as written
    const sql = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T]00:00(:00)?(\.0+)?$/)
    if (sql) return `${sql[3]}/${sql[2]}/${sql[1]}`
  }
  const d = toDate(value)
  if (!d) return String(value)
  const p = parts(d, { day: '2-digit', month: '2-digit', year: 'numeric' })
  return `${p.day}/${p.month}/${p.year}`
}

/** "01/12/2026, 09:44 AM"; '' when there is no date */
export function dateTimeOf(value: Date | string | number | null | undefined): string {
  const d = toDate(value)
  if (!d) return ''
  return `${dateOf(d)}, ${timeOf(d)}`
}

/** "18:30" (a time box value) → "06:30 PM"; anything else as written */
export function hhmmText(value: string): string {
  const m = (value || '').match(/^(\d{1,2}):(\d{2})/)
  if (!m) return value || ''
  const h = Number(m[1])
  return `${String(h % 12 || 12).padStart(2, '0')}:${m[2]} ${h < 12 ? 'AM' : 'PM'}`
}
