/** One way to show times everywhere: "09:44 AM" and "01 Dec 2026, 09:44 AM" (India time). */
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

/** "01 Dec 2026, 09:44 AM"; '' when there is no date */
export function dateTimeOf(value: Date | string | number | null | undefined): string {
  const d = toDate(value)
  if (!d) return ''
  const p = parts(d, { day: '2-digit', month: 'short', year: 'numeric' })
  return `${p.day} ${p.month} ${p.year}, ${timeOf(d)}`
}

/** "18:30" (a time box value) → "06:30 PM"; anything else as written */
export function hhmmText(value: string): string {
  const m = (value || '').match(/^(\d{1,2}):(\d{2})/)
  if (!m) return value || ''
  const h = Number(m[1])
  return `${String(h % 12 || 12).padStart(2, '0')}:${m[2]} ${h < 12 ? 'AM' : 'PM'}`
}
