/** Salary: the month's sheet worked out from attendance, advances, and the fixed CTC. */
import { request } from './api'

export type PayCode = 'P' | 'H' | 'EL' | 'EH' | 'WO' | 'A'

export const PAY_CODES: Array<{ code: PayCode; label: string; short: string; pay: string; color: string; background: string }> = [
  { code: 'P', label: 'Present / On site', short: 'Present / On site', pay: 'paid', color: '#15803d', background: '#dcfce7' },
  { code: 'H', label: 'Half day (half-day leave, or fewer hours than the half day limit)', short: 'Half day', pay: '½ paid', color: '#b45309', background: '#fef3c7' },
  { code: 'EL', label: 'Extra leave (first 2 leaves or absent days of the month)', short: 'Extra leave', pay: 'paid', color: '#1d4ed8', background: '#dbeafe' },
  { code: 'EH', label: 'Extra holiday (holiday calendar)', short: 'Extra holiday', pay: 'paid', color: '#7c3aed', background: '#ede9fe' },
  { code: 'WO', label: 'Week off (Sunday)', short: 'Week off', pay: 'paid', color: '#475569', background: '#f1f5f9' },
  { code: 'A', label: 'Absent beyond 2, work from home, leave beyond 2, LWP', short: 'Absent', pay: 'not paid', color: '#b91c1c', background: '#fee2e2' },
]
/** The month grid: office staff first, then job role PMC (site staff) in a group of their own */
export function pmcGroups<T extends { pmc?: boolean }>(users: T[]): Array<{ title: string | null; users: T[] }> {
  const site = users.filter((u) => u.pmc)
  if (!site.length) return [{ title: null, users }]
  const office = users.filter((u) => !u.pmc)
  return [...(office.length ? [{ title: 'Office staff', users: office }] : []), { title: 'PMC · site staff', users: site }]
}
export const codeStyle = (code: PayCode | null) => PAY_CODES.find((c) => c.code === code) ?? { color: '#94a3b8', background: 'transparent' }

export interface SalaryDay {
  date: string
  code: PayCode | null
  status: string
  note: string | null
  in: string | null
  out: string | null
  /** Marked by hand in Edit Attendance */
  marked: { reason: string } | null
}

export interface EditMonth {
  month: string
  days_in_month: number
  users: Array<{ user_id: number; name: string; days: SalaryDay[]; count: Record<PayCode, number>; pay_days: number; self: boolean; pmc?: boolean }>
  can_edit: boolean
  leave_types: Array<{ id: number; name: string; code: string }>
}
export interface EditHistory { date: string; kind: 'mark' | 'times' | 'leave'; before: string | null; after: string | null; reason: string; by: string | null; at: string | null }

export interface Bank { account_no: string | null; ifsc: string | null; bank_name: string | null }

export interface SalaryRow {
  user_id: number
  name: string
  /** Job role PMC (site staff) */
  pmc?: boolean
  designation: string | null
  days: SalaryDay[]
  count: Record<PayCode, number>
  pay_days: number
  ctc: number | null
  fixed: { basic: number; hra: number; variable: number; basic_pct: number; hra_pct: number; variable_pct: number } | null
  earned: number | null
  basic: number | null
  hra: number | null
  variable: number | null
  advance_cut: number
  net: number | null
  advance_left: number
  bank: Bank
}

export interface SalaryMonth {
  month: string
  days_in_month: number
  complete: boolean
  before_start: boolean
  start: string
  el_per_month: number
  users: SalaryRow[]
  can_edit: boolean
  /** Full admin: advance cuts; others (salary approvers) only see, approve or send back */
  is_admin: boolean
  can_approve: boolean
  /** Approved: locked, and the sheet shown is the one approved */
  approval: { status: 'approved' | 'changes'; note: string | null; by: string | null; at: string | null } | null
  me: number
  leave_types: Array<{ id: number; name: string; code: string }>
}

export interface CtcHistory { ctc: number; from_month: string | null; note: string | null; by: string | null; at: string | null }
export interface CtcRow {
  user_id: number; name: string; designation: string | null
  /** The CTC this month */
  ctc: number
  basic_pct: number; hra_pct: number; variable_pct: number; set_at: string | null
  upcoming: Array<{ ctc: number; from_month: string }>
  history: CtcHistory[]
  bank: Bank
}
/** A CTC set by an admin other than the super admin, waiting for (or decided by) the super admin */
export interface CtcRequest {
  id: number; user_id: number; name: string | null; ctc: number; from_month: string | null; note: string | null
  status: 'pending' | 'approved' | 'rejected'; by: string | null; at: string | null
  decided_by: string | null; decided_at: string | null; remark: string | null
}
export interface CtcList { rows: CtcRow[]; without: Array<{ user_id: number; name: string; bank?: Bank }>; can_change: boolean; is_super: boolean; pending: Record<number, CtcRequest> }
export interface AdvanceRow { id: number; user_id: number; name: string; date: string; amount: number; note: string | null; by: string | null }
export interface CutRow { user_id: number; name: string; month: string; amount: number }

const json = (method: string, body?: unknown): RequestInit => ({ method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
const data = <T>(promise: Promise<{ data: T }>) => promise.then((r) => r.data)

export const attendanceEditApi = {
  month: (month: string) => data(request<{ data: EditMonth }>(`/attendance-edit/month?month=${month}`)),
  history: (userId: number, month: string) => data(request<{ data: EditHistory[] }>(`/attendance-edit/${userId}/history?month=${month}`)),
  mark: (userId: number, body: { date: string; code: PayCode | null; reason: string }) => request(`/attendance-edit/${userId}/mark`, json('POST', body)),
  times: (userId: number, body: { date: string; check_in: string; check_out: string | null; reason: string }) => request(`/attendance-edit/${userId}/times`, json('POST', body)),
  leave: (userId: number, body: { leave_type_id: number; from_date: string; to_date: string; half: 'first' | 'second' | null; reason: string }) => request(`/attendance-edit/${userId}/leave`, json('POST', body)),
}

export const salaryApi = {
  month: (month: string) => data(request<{ data: SalaryMonth }>(`/salary/month?month=${month}`)),
  structures: () => data(request<{ data: CtcList }>('/salary/structures')),
  forUser: (userId: number) => data(request<{ data: { salary: CtcRow | null; can_change: boolean; is_super: boolean; pending: CtcRequest | null; bank: Bank } }>(`/salary/user/${userId}`)),
  setCtc: (userId: number, body: { ctc: number; from_month: string | null; note: string | null }) => request<{ message: string; pending: boolean }>(`/salary/ctc/${userId}`, json('PUT', body)),
  ctcRequests: () => data(request<{ data: { rows: CtcRequest[]; can_decide: boolean } }>('/salary/ctc-requests')),
  decideCtc: (id: number, approve: boolean, remark: string) => request<{ message: string }>(`/salary/ctc-requests/${id}`, json('POST', { approve, remark: remark || null })),
  saveBank: (userId: number, bank: Bank) => request(`/salary/bank/${userId}`, json('PUT', bank)),
  advances: () => data(request<{ data: { given: AdvanceRow[]; cuts: CutRow[] } }>('/salary/advances')),
  addAdvance: (body: { user_id: number; date: string; amount: number; note: string | null }) => request('/salary/advances', json('POST', body)),
  removeAdvance: (id: number) => request(`/salary/advances/${id}`, json('DELETE')),
  setCut: (body: { user_id: number; month: string; amount: number }) => request('/salary/cuts', json('PUT', body)),
  approve: (month: string) => request('/salary/approve', json('POST', { month })),
  sendBack: (month: string, note: string) => request('/salary/send-back', json('POST', { month, note })),
}

/** ₹22,700 */
export const rupees = (n: number | null | undefined, decimals = 0) =>
  n === null || n === undefined ? '-' : `₹${n.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen']
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']
const below100 = (n: number) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ''}`)
const below1000 = (n: number) => [n >= 100 ? `${ONES[Math.floor(n / 100)]} Hundred` : '', below100(n % 100)].filter(Boolean).join(' ')

/** 20627 → "Twenty Thousand Six Hundred Twenty Seven Rupees Only" (Indian lakh / crore) */
export function inWords(amount: number): string {
  let n = Math.round(Math.abs(amount))
  if (n === 0) return 'Zero Rupees Only'
  const parts: string[] = []
  const crore = Math.floor(n / 10000000); n %= 10000000
  const lakh = Math.floor(n / 100000); n %= 100000
  const thousand = Math.floor(n / 1000); n %= 1000
  if (crore) parts.push(`${below1000(crore)} Crore`)
  if (lakh) parts.push(`${below100(lakh)} Lakh`)
  if (thousand) parts.push(`${below100(thousand)} Thousand`)
  if (n) parts.push(below1000(n))
  return `${parts.join(' ')} Rupees Only`
}
