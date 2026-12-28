/** Attendance, time in the software, leave and the holiday calendar: types, API calls and formatting. */
import { request } from './api'
import { timeOf } from './time'
import { downloadTable } from './exportFiles'

const ZONE = 'Asia/Kolkata'

export type DayStatus = 'present' | 'wfh' | 'leave' | 'half_leave' | 'on_duty' | 'holiday' | 'weekly_off' | 'absent' | 'not_in' | 'waiting' | 'future' | 'none'

export interface LeaveOnDay { code: string; name: string; color: string; half: string | null; counts_present: boolean }

export interface AttendanceDay {
  date: string
  status: DayStatus
  off: 'holiday' | 'weekly_off' | null
  off_name: string | null
  leave: LeaveOnDay | null
  in: string | null
  out: string | null
  seconds: number
  /** Fewer worked hours than the half day limit (Settings): a half day */
  short?: boolean
  /** Minutes after the office start of the first check in; null when on time */
  late?: number | null
  auto_closed: boolean
  /** The check out time was typed by the user the next day */
  out_entered?: boolean
  corrected: boolean
  no_location: boolean
  /** Urgent work from home approved for the day (no check in) */
  wfh?: { by: string | null; reason: string } | null
}

export interface PunchPlace { lat: number | null; lng: number | null; accuracy: number | null; note: string | null; ip: string | null; meters: number | null; at_office: boolean | null; /** At the site of this PMC project */ site?: string | null; /** A photo was taken with the punch (phone app) */ selfie?: boolean }

export interface Spell {
  id: number
  date: string
  check_in_at: string
  check_out_at: string | null
  in: PunchPlace
  out: PunchPlace | null
  auto_closed: boolean
  /** The check out time was typed by the user the next day */
  out_entered?: boolean
  corrected: boolean
  /** Checked in without location: pending · approved · rejected (null: a normal check in) */
  approval?: 'pending' | 'approved' | 'rejected' | null
  approval_remark?: string | null
}

export interface AttendanceStatus {
  date: string
  /** Today marked by hand by an admin (P, H, A, EL, WO, EH): the forced check in is off */
  marked?: { code: string; reason: string | null; by: string | null } | null
  checked_in: boolean
  seconds: number
  spells: Spell[]
  forgot_on: string | null
  /** false for users who are not in the attendance lists */
  kept: boolean
  /** A working day and not checked in yet: the check in popup shows and cannot be closed */
  must_check_in?: boolean
  /** An earlier day without a check out: its time is typed before checking in */
  missed_out?: { id: number; date: string; check_in_at: string } | null
  /** Urgent work from home asked today (the latest) */
  wfh?: WfhRequest | null
  /** The office: away from it a check in is a site visit, or work from home is asked for */
  office?: { lat: number; lng: number; radius: number } | null
  /** Sites of the PMC projects the user is assigned to: checking in at one counts as at the office */
  sites?: { name: string; lat: number; lng: number; radius: number }[]
  /** Job role Staff: location only (no photo, note, site visit or work from home); check in at the office only */
  gps_only?: boolean
  /** Job role PMC: location only, from any place; no times or hours are shown */
  no_timing?: boolean
  /** "HH:mm" office end on a working day without leave: checking out before it asks for a reason */
  office_end?: string | null
  /** Checked in without location: waiting for an approver (pending), or the last one turned down (rejected) */
  approval?: 'pending' | 'approved' | 'rejected' | null
  approval_remark?: string | null
  /** The check in waiting for approval was a site visit (pages stay open) */
  approval_site?: boolean
}

/** A check in without location, waiting for an approver */
export interface CheckinRequest {
  id: number
  user_id: number
  user_name: string | null
  date: string
  check_in_at: string | null
  note: string | null
  status: 'pending' | 'approved' | 'rejected'
  remark: string | null
  decided_by: string | null
  decided_at: string | null
  /** Checked in away from the office as a site / client visit (with location); otherwise without location */
  site?: boolean
  lat?: number | null
  lng?: number | null
}

export interface WfhRequest {
  id: number
  user_id: number
  name: string | null
  date: string
  reason: string
  status: 'pending' | 'approved' | 'rejected' | 'cancelled'
  remark: string | null
  decided_by: string | null
  decided_at: string | null
  created_at: string | null
  lat: number | null
  lng: number | null
}

const within = (o: { lat: number; lng: number; radius: number }, place: DevicePlace) => {
  const r = (x: number) => (x * Math.PI) / 180
  const h = Math.sin(r(place.lat - o.lat) / 2) ** 2 + Math.cos(r(o.lat)) * Math.cos(r(place.lat)) * Math.sin(r(place.lng - o.lng) / 2) ** 2
  const meters = 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)))
  return meters <= o.radius + Math.min(place.accuracy, o.radius)
}

/** The PMC site (of the user's projects) this place is in */
export function atSite(status: Pick<AttendanceStatus, 'sites'>, place: DevicePlace | null): string | null {
  return place ? status.sites?.find((s) => within(s, place))?.name ?? null : null
}

/**
 * Checking in here needs "site visit" or "work from home": away from the office and from every PMC site of the
 * user's, or no location at all
 */
export function awayFromOffice(status: Pick<AttendanceStatus, 'office' | 'sites'>, place: DevicePlace | null): boolean {
  const o = status.office
  const sites = status.sites ?? []
  if (!o && !sites.length) return false
  if (!place) return Boolean(o)
  return !(o && within(o, place)) && !atSite(status, place)
}

export interface Correction {
  id: number
  user_id: number
  user_name: string | null
  date: string
  check_in_at: string
  check_out_at: string | null
  reason: string
  status: 'pending' | 'approved' | 'rejected' | 'cancelled'
  remark: string | null
  decided_by: string | null
  created_at: string | null
  recorded?: Spell[]
}

export interface LeaveBalance {
  leave_type_id: number
  name: string
  code: string
  color: string
  active: boolean
  granted: boolean
  counts_present: boolean
  quota: number | null
  own_quota: number | null
  taken: number
  pending: number
  left: number | null
}

export interface LeaveType {
  id: number
  name: string
  code: string
  color: string
  yearly_days: number | null
  /** EL only: paid days a month */
  monthly_days?: number | null
  granted: boolean
  counts_present: boolean
  active: boolean
}

export interface LeaveRequest {
  id: number
  user_id: number
  user_name?: string
  leave_type_id: number
  type: string
  code: string
  color: string
  from_date: string
  to_date: string
  half: 'first' | 'second' | null
  days: number
  reason: string
  status: 'pending' | 'approved' | 'rejected' | 'cancelled'
  remark: string | null
  decided_by: string | null
  decided_at: string | null
  created_at: string | null
  left_after?: number | null
  also_away?: string[]
}

export interface LeaveInput { leave_type_id: number; from_date: string; to_date: string; half: 'first' | 'second' | null; reason: string }

export interface Holiday { id: number; date: string; name: string; type: 'holiday' | 'optional'; tentative: boolean; picked: boolean }

export interface HolidayYear {
  year: number
  today: string
  holidays: Holiday[]
  weekly_off: string[]
  away: Record<string, Array<{ name: string; half: boolean }>>
  birthdays: Array<{ date: string; name: string }>
  optional_limit: number
  optional_used: number
}

export interface TeamUserDay { user_id: number; name: string; day: AttendanceDay; spells: Spell[] }
export interface RegisterUser { user_id: number; name: string; days: AttendanceDay[] }
export interface UserDetail {
  user_id: number
  name: string
  days: AttendanceDay[]
  spells: Spell[]
  actions: Array<{ id: number; action: string; module: string | null; details: string | null; created_at: string | null }>
}
export interface LoginRow { id: number; user_id: number; name: string; device: string; ip: string | null; logged_in_at: string | null; last_seen_at: string | null; logged_out_at: string | null; signed_in: boolean; this_one: boolean }
export interface DeviceRow { id: number; device: string; ip: string | null; logged_in_at: string | null; last_seen_at: string | null; this_one: boolean }
export interface FailedLoginRow { id: number; email: string; name: string | null; device: string; ip: string | null; created_at: string }
/** The salary's paid leaves of this month (2 a month; unused ones are lost) */
export interface PaidLeave { month: string; per_month: number; used: number; left: number }

export interface HrSettings {
  weekly_off: number[]
  saturdays_off: number[]
  optional_limit: number
  hidden_users: number[]
  office_lat: number | null
  office_lng: number | null
  office_radius: number
  daily_summary: boolean
  /** Fewer worked hours than this on a working day = half day */
  half_day_hours: number
  /** HH:MM; checking in after it is "late" for the admins */
  office_start: string
  /** HH:MM; checking out before it on a working day is "left early" for the admins */
  office_end: string
}

const json = (method: string, body?: unknown): RequestInit => ({ method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
const data = <T>(promise: Promise<{ data: T }>) => promise.then((r) => r.data)

export const hrApi = {
  status: () => data(request<{ data: AttendanceStatus }>('/attendance/status')),
  punch: (body: { action: 'in' | 'out'; lat?: number; lng?: number; accuracy?: number; note?: string; /** data URL from the phone camera */ selfie?: string; /** HH:MM left on the day without a check out */ missed_out?: string; /** away from the office: a site visit */ mode?: 'site' }) => data(request<{ data: Spell }>('/attendance/punch', json('POST', body))),
  month: (month: string) => data(request<{ data: { days: AttendanceDay[]; spells: Spell[]; corrections: Correction[] } }>(`/attendance/month?month=${month}`)),
  requestCorrection: (body: { date: string; check_in: string; check_out: string; reason: string }) => data(request<{ data: Correction }>('/attendance/corrections', json('POST', body))),
  withdrawCorrection: (id: number) => request<{ message: string }>(`/attendance/corrections/${id}`, json('DELETE')),

  leave: (year: number) => data(request<{ data: { balances: LeaveBalance[]; requests: LeaveRequest[]; paid_leave?: PaidLeave } }>(`/leave?year=${year}`)),
  leaveDays: (from: string, to: string, half: string | null) => request<{ days: number }>(`/leave/preview?from_date=${from}&to_date=${to}${half ? `&half=${half}` : ''}`).then((r) => r.days),
  applyLeave: (body: LeaveInput) => data(request<{ data: LeaveRequest }>('/leave', json('POST', body))),
  cancelLeave: (id: number) => data(request<{ data: LeaveRequest }>(`/leave/${id}/cancel`, json('POST'))),
  teamLeave: (year: number) => data(request<{ data: LeaveRequest[] }>(`/leave/team?year=${year}`)),
  decideLeave: (id: number, approve: boolean, remark: string) => data(request<{ data: LeaveRequest }>(`/leave/${id}/decide`, json('POST', { approve, remark: remark || null }))),
  teamBalances: (year: number) => request<{ types: LeaveType[]; data: Array<{ user_id: number; name: string; balances: LeaveBalance[] }> }>(`/leave/team-balances?year=${year}`),
  setQuota: (body: { user_id: number; leave_type_id: number; year: number; days: number | null }) => data(request<{ data: LeaveBalance[] }>('/leave/quota', json('PUT', body))),
  deleteLeaveType: (id: number) => request<{ message: string }>(`/leave/types/${id}`, json('DELETE')),
  saveLeaveType: (id: number | null, body: Omit<LeaveType, 'id'>) => data(request<{ data: LeaveType }>(id ? `/leave/types/${id}` : '/leave/types', json(id ? 'PUT' : 'POST', body))),

  holidays: (year: number) => data(request<{ data: HolidayYear }>(`/holidays?year=${year}`)),
  saveHoliday: (id: number | null, body: { date: string; name: string; type: string; tentative: boolean }) => data(request<{ data: Holiday }>(id ? `/holidays/${id}` : '/holidays', json(id ? 'PUT' : 'POST', body))),
  deleteHoliday: (id: number) => request<{ message: string }>(`/holidays/${id}`, json('DELETE')),
  pickHoliday: (id: number, on: boolean) => request<{ message: string }>(`/holidays/${id}/pick`, json('POST', { on })),

  today: (date: string) => data(request<{ data: { date: string; users: TeamUserDay[]; corrections: number } }>(`/team/today${date ? `?date=${date}` : ''}`)),
  register: (month: string) => data(request<{ data: { from: string; to: string; users: RegisterUser[] } }>(`/team/register?month=${month}`)),
  work: (from: string, to: string) => data(request<{ data: { columns: string[]; users: Array<{ user_id: number; name: string; attendance: boolean; counts: Record<string, number> }> } }>(`/team/work?from=${from}&to=${to}`)),
  user: (id: number, from: string, to: string) => data(request<{ data: UserDetail }>(`/team/users/${id}?from=${from}&to=${to}`)),
  logins: (from: string, to: string) => data(request<{ data: { sessions: LoginRow[]; failed: FailedLoginRow[] } }>(`/team/logins?from=${from}&to=${to}`)),
  signOutSession: (id: number) => request<{ message: string }>(`/team/sessions/${id}/sign-out`, json('POST')),
  signOutUser: (id: number) => request<{ message: string }>(`/team/users/${id}/sign-out`, json('POST')),
  /** Seconds the user still waits after too many wrong passwords (0: not locked), and Unlock */
  loginLock: (id: number) => request<{ data: { wait_seconds: number } }>(`/team/users/${id}/login-lock`).then((r) => r.data.wait_seconds),
  unlockLogin: (id: number) => request<{ message: string }>(`/team/users/${id}/unlock-login`, json('POST')),
  /** Where a user is signed in now (Users → Devices) */
  devices: (userId: number) => data(request<{ data: DeviceRow[] }>(`/team/users/${userId}/devices`)),
  corrections: () => data(request<{ data: Correction[] }>('/team/corrections')),
  askWfh: (body: { reason: string; lat?: number; lng?: number; accuracy?: number }) => data(request<{ data: WfhRequest }>('/attendance/wfh', json('POST', body))),
  cancelWfh: (id: number) => data(request<{ data: WfhRequest }>(`/attendance/wfh/${id}`, { method: 'DELETE' })),
  checkinRequests: (date: string) => data(request<{ data: CheckinRequest[] }>(`/team/checkins${date ? `?date=${date}` : ''}`)),
  decideCheckin: (id: number, approve: boolean, remark: string) => data(request<{ data: CheckinRequest }>(`/team/checkins/${id}`, json('POST', { approve, remark: remark || null }))),
  wfhRequests: (date: string) => data(request<{ data: WfhRequest[] }>(`/team/wfh${date ? `?date=${date}` : ''}`)),
  decideWfh: (id: number, approve: boolean, remark: string) => data(request<{ data: WfhRequest }>(`/team/wfh/${id}`, json('POST', { approve, remark: remark || null }))),
  decideCorrection: (id: number, approve: boolean, remark: string) => request<{ message: string }>(`/team/corrections/${id}`, json('POST', { approve, remark: remark || null })),
  settings: () => request<{ data: HrSettings; users: Array<{ id: number; name: string }> }>('/team/settings'),
  saveSettings: (body: HrSettings) => data(request<{ data: HrSettings }>('/team/settings', json('PUT', body))),
}

// ─── Dates and times (Indian) ────────────────────────────────────────────

/** Today in India, yyyy-mm-dd */
export const todayIso = () => new Date().toLocaleDateString('en-CA', { timeZone: ZONE })
export const thisMonth = () => todayIso().slice(0, 7)

export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** 2026-11-26 → 26-11-2026 */
export const dmy = (iso: string | null | undefined) => (iso ? iso.slice(0, 10).split('-').reverse().join('-') : '-')

const part = (iso: string, options: Intl.DateTimeFormatOptions) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { ...options, timeZone: 'UTC' })
export const weekday = (iso: string) => part(iso, { weekday: 'short' })
export const monthName = (month: string) => part(`${month}-01`, { month: 'long', year: 'numeric' })

/** 09:32 AM */
export function clock(iso: string | null | undefined): string {
  if (!iso) return '-'
  return timeOf(iso)
}

/** 09:32 (24 hours, for a time box) */
export function clock24(iso: string | null | undefined): string {
  if (!iso) return ''
  return new Date(iso).toLocaleTimeString('en-GB', { timeZone: ZONE, hour: '2-digit', minute: '2-digit' })
}

/** 26-11-2026 09:32 am */
export const stamp = (iso: string | null | undefined) => (iso ? `${dmy(new Date(iso).toLocaleDateString('en-CA', { timeZone: ZONE }))} ${clock(iso)}` : '-')

/** 27000 → 7h 30m */
export function duration(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  if (minutes < 1) return seconds > 0 ? '<1m' : '0m'
  const h = Math.floor(minutes / 60)
  return h ? `${h}h ${String(minutes % 60).padStart(2, '0')}m` : `${minutes}m`
}

/** 7.5 → "7.5", 3 → "3" */
export const num = (n: number) => String(Math.round(n * 10) / 10)

// ─── Labels ──────────────────────────────────────────────────────────────

export const DAY_STATUS: Record<DayStatus, { label: string; code: string; color: string; background: string }> = {
  present: { label: 'Present', code: 'P', color: '#15803d', background: '#dcfce7' },
  wfh: { label: 'WFH (urgent)', code: 'WFH', color: '#6d28d9', background: '#ede9fe' },
  leave: { label: 'On leave', code: 'L', color: '#1d4ed8', background: '#dbeafe' },
  half_leave: { label: 'Half day leave', code: '½L', color: '#1d4ed8', background: '#eff6ff' },
  on_duty: { label: 'On duty', code: 'OD', color: '#0e7490', background: '#cffafe' },
  holiday: { label: 'Holiday', code: 'H', color: '#b45309', background: '#fef3c7' },
  weekly_off: { label: 'Weekly off', code: 'WO', color: '#64748b', background: '#f1f5f9' },
  absent: { label: 'Absent', code: 'A', color: '#b91c1c', background: '#fee2e2' },
  not_in: { label: 'Not checked in', code: '–', color: '#b45309', background: '#fffbeb' },
  waiting: { label: 'Check in waiting for approval', code: 'W', color: '#b45309', background: '#fef3c7' },
  future: { label: '', code: '', color: '#94a3b8', background: 'transparent' },
  none: { label: 'Not kept', code: '·', color: '#94a3b8', background: 'transparent' },
}

/** What the register shows for a day: P, CL, ½CL+P, H … */
export function dayCode(d: AttendanceDay): string {
  if (d.status === 'leave') return d.leave?.code ?? 'L'
  if (d.status === 'half_leave') return `½${d.leave?.code ?? 'L'}`
  if (d.status === 'on_duty') return d.leave?.code ?? 'OD'
  if (d.status === 'present') return d.leave?.half ? `P ½${d.leave.code}` : d.off ? `P/${d.off === 'holiday' ? 'H' : 'WO'}` : d.short ? '½P' : 'P'
  return DAY_STATUS[d.status].code
}

export const REQUEST_STATUS = {
  pending: { label: 'Waiting', color: '#b45309', background: '#fef3c7' },
  approved: { label: 'Approved', color: '#15803d', background: '#dcfce7' },
  rejected: { label: 'Not approved', color: '#b91c1c', background: '#fee2e2' },
  cancelled: { label: 'Cancelled', color: '#64748b', background: '#f1f5f9' },
} as const

const MODULE_NAMES: Record<string, string> = {
  dashboard: 'Dashboard', inquiries: 'Enquiries', proposals: 'Proposals', ndt_reports: 'NDT Report', site_data: 'Site Data', dispatch_letter: 'Dispatch Letter', tenders: 'Tenders', pmc: 'PMC', registrations: 'Client Registrations', quotations: 'Quotations',
  work_orders: 'Work Orders', outsource: 'Outsource', ulr_add: 'Add ULR', ulr_register: 'ULR Register', reports: 'Lab Reports', final_reports: 'Final Reports',
  billing: 'Invoice', performa: 'Performa Invoice', credit_notes: 'Credit Note', due_reports: 'UID w/o Report', expenses: 'Daily Expenses', purchase_orders: 'Purchase Order',
  admin: 'Administration', mail: 'Mail', tasks: 'Work Desk', meetings: 'Work Desk', my_attendance: 'My Attendance', leave: 'Leave', holidays: 'Holiday Calendar', team: 'Team Attendance', requests: 'Requests',
}
export const moduleName = (key: string) => MODULE_NAMES[key] ?? key.replace(/_/g, ' ')

export const mapUrl = (p: PunchPlace) => (p.lat !== null && p.lng !== null ? `https://www.google.com/maps?q=${p.lat},${p.lng}` : '')

/** "At office" / "1.2 km from office" / "Location" */
/** `site`: a check in, where away from the office means a site / client visit (its place is in the note) */
export function placeText(p: PunchPlace, site = false): string {
  if (p.lat === null) return p.note ? 'No location' : '-'
  if (p.at_office) return 'At office'
  if (p.site) return `At site · ${p.site}`
  const far = p.meters === null ? '' : p.meters < 1000 ? `${p.meters} m from office` : `${(p.meters / 1000).toFixed(1)} km from office`
  if (site && p.at_office === false) return far ? `On site · ${far}` : 'On site'
  return far || 'Location'
}

// ─── Location of the device ──────────────────────────────────────────────

export interface DevicePlace { lat: number; lng: number; accuracy: number }

/** Good enough to stop listening (metres) */
const GOOD_FIX = 30
/** The longest the app waits for a better fix (ms) */
const FIX_WAIT = 20000

/**
 * Asks the browser for the location; rejects with a message for the user.
 * The first reading of a phone often comes from Wi-Fi or towers (hundreds of metres off) and GPS follows a few
 * seconds later, so it keeps listening up to 20 s and keeps the best one, stopping at once within 30 m.
 * `onProgress` gets each better reading (to show "within about … m" while it waits).
 */
export function locate(onProgress?: (place: DevicePlace) => void): Promise<DevicePlace> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) { reject(new Error('This browser cannot give the location.')); return }
    let best: DevicePlace | null = null
    let done = false
    let watch: number | null = null
    const finish = () => {
      if (done) return
      done = true
      if (watch !== null) navigator.geolocation.clearWatch(watch)
      window.clearTimeout(timer)
      if (best) resolve(best)
      else reject(new Error('The location could not be found. Turn on GPS / location and try again.'))
    }
    const timer = window.setTimeout(finish, FIX_WAIT)
    watch = navigator.geolocation.watchPosition(
      ({ coords }) => {
        const place = { lat: coords.latitude, lng: coords.longitude, accuracy: Math.round(coords.accuracy) }
        if (!best || place.accuracy < best.accuracy) {
          best = place
          onProgress?.(place)
        }
        if (place.accuracy <= GOOD_FIX) finish()
      },
      (e) => {
        if (e.code === e.PERMISSION_DENIED) {
          done = true
          if (watch !== null) navigator.geolocation.clearWatch(watch)
          window.clearTimeout(timer)
          reject(new Error('The location is blocked for this site. Allow it in the browser (lock icon next to the address).'))
        }
        // Other errors (no fix yet, a slow GPS): keep waiting until the time is up
      },
      { enableHighAccuracy: true, timeout: FIX_WAIT, maximumAge: 0 },
    )
  })
}

// ─── Excel (CSV) ─────────────────────────────────────────────────────────

/** A real Excel file (.xlsx): the first row is the heading row. */
export function downloadCsv(name: string, rows: Array<Array<string | number>>): void {
  const [head = [], ...body] = rows
  downloadTable('xlsx', {
    title: name,
    filename: name,
    headers: head.map((v) => String(v ?? '')),
    rows: body.map((r) => r.map((v) => (v === null || v === undefined ? '' : String(v)))),
  })
}
