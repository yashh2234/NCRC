/**
 * PMC Monthly Progress Report (Monthly_Progress_Report Rev 1). A PMC month is 4 report weeks: month 1 = weeks 1–4 from
 * the project's start date (28 days), month 2 = weeks 5–8 … Made by itself as a Draft when the weekly report of the
 * month's last week is approved (or 2 days after the month); filled on the server from the month's DPRs, weekly reports,
 * project schedule, pour cards and last month's report (backend PmcMonthlyFill); "Fill from reports" does the same.
 * Checked like the weekly report; approved ones go to the client portal. Lists start empty (lib/pmcBlank).
 */
import { request } from './api'
import { solid } from './pmcBlank'
import { addDays } from './pmcWeekly'
import type { PmcProject, ReportStatus } from './pmc'

export interface MPackage { package: string; planned: string; actual: string; status: '' | 'on_time' | 'delayed'; remarks: string }
export interface MBill { contractor: string; contract_value: string; claimed: string; verified: string; paid: string; pending_with: string }
export interface MPlan { activity: string; by: string; target: string }
export interface MQuality { poured_m: string; poured_t: string; cubes_m: string; cubes_t: string; ncr_m: string; ncr_t: string }
export interface MSafety { acc_m: string; acc_t: string; near_m: string; near_t: string; unsafe_m: string; unsafe_t: string }
export interface MServices { dprs: string; weekly: string; visits: string; meetings: string; bills: string; md_pm: string; md_se: string }

export interface MprData {
  overall: '' | 'on_track' | 'at_risk' | 'delayed'
  planned_pct: string
  actual_pct: string
  achieved: string[]
  concerns: string[]
  decisions: string[]
  packages: MPackage[]
  bills: MBill[]
  var_submitted: string
  var_recommended: string
  var_approved: string
  forecast: string
  forecast_side: '' | 'over' | 'under'
  quality: MQuality
  safety: MSafety
  plan: MPlan[]
  services: MServices
  client_rep: string
  auto_last?: Record<string, unknown>
}

export interface MprRow {
  public_token?: string | null
  id: number
  project_id: number
  report_no: string
  month_no: number
  period_start: string
  period_end: string
  status: ReportStatus
  return_reason: string
  submitted_by: number | null
  submitted_by_name: string
  submitted_at: string | null
  approved_by_name: string
  approved_at: string | null
  created_by: number | null
  created_by_name: string
  updated_at: string | null
}
export interface Mpr extends MprRow { data: MprData }

/** What "Fill from reports" used */
export interface MprSource {
  month_no: number
  period_start: string
  period_end: string
  weekly: Array<{ id: number; report_no: string; week_start: string; status: ReportStatus }>
  dprs: number
  schedule: { report_no: string; data_date: string } | null
  pours: number
}

export const OVERALL = [{ v: 'on_track', l: 'On Track' }, { v: 'at_risk', l: 'At Risk' }, { v: 'delayed', l: 'Delayed' }] as const
export const emptyPackage = (): MPackage => ({ package: '', planned: '', actual: '', status: '', remarks: '' })
export const emptyBill = (): MBill => ({ contractor: '', contract_value: '', claimed: '', verified: '', paid: '', pending_with: '' })
export const emptyPlan = (): MPlan => ({ activity: '', by: '', target: '' })
const emptyQuality = (): MQuality => ({ poured_m: '', poured_t: '', cubes_m: '', cubes_t: '', ncr_m: '', ncr_t: '' })
const emptySafety = (): MSafety => ({ acc_m: '', acc_t: '', near_m: '', near_t: '', unsafe_m: '', unsafe_t: '' })
const emptyServices = (): MServices => ({ dprs: '', weekly: '', visits: '', meetings: '', bills: '', md_pm: '', md_se: '' })

export function emptyMpr(project: PmcProject): MprData {
  return {
    overall: '', planned_pct: '', actual_pct: '', achieved: [], concerns: [], decisions: [], packages: [], bills: [],
    var_submitted: '', var_recommended: '', var_approved: '', forecast: '', forecast_side: '',
    quality: emptyQuality(), safety: emptySafety(), plan: [], services: emptyServices(), client_rep: project.client_rep ?? '',
  }
}

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const among = <T extends string>(v: unknown, ok: readonly T[]): T | '' => (ok.includes(str(v) as T) ? (str(v) as T) : '')
function lines<T extends object>(v: unknown, make: () => T): T[] {
  return arr(v).filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === 'object')
    .map((x) => Object.fromEntries(Object.keys(make()).map((k) => [k, str(x[k])])) as T)
}
function box<T extends object>(v: unknown, make: () => T): T {
  const x = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  return Object.fromEntries(Object.keys(make()).map((k) => [k, str(x[k])])) as T
}

export function normalizeMpr(raw: Partial<MprData> | null | undefined, project: PmcProject): MprData {
  const base = emptyMpr(project)
  const d = (raw && typeof raw === 'object' ? raw : {}) as Partial<MprData>
  return {
    overall: among(d.overall, ['on_track', 'at_risk', 'delayed'] as const), planned_pct: str(d.planned_pct), actual_pct: str(d.actual_pct),
    achieved: arr(d.achieved).map(str), concerns: arr(d.concerns).map(str), decisions: arr(d.decisions).map(str),
    packages: lines(d.packages, emptyPackage).map((p) => ({ ...p, status: among(p.status, ['on_time', 'delayed'] as const) })),
    bills: lines(d.bills, emptyBill),
    var_submitted: str(d.var_submitted), var_recommended: str(d.var_recommended), var_approved: str(d.var_approved), forecast: str(d.forecast),
    forecast_side: among(d.forecast_side, ['over', 'under'] as const),
    quality: box(d.quality, emptyQuality), safety: box(d.safety, emptySafety), plan: lines(d.plan, emptyPlan), services: box(d.services, emptyServices),
    client_rep: d.client_rep === undefined ? base.client_rep : str(d.client_rep),
    ...(d.auto_last && typeof d.auto_last === 'object' ? { auto_last: d.auto_last } : {}),
  }
}

/** The report without its empty lines, as it is saved */
export const cleanMpr = (d: MprData): MprData => ({
  ...d, achieved: solid(d.achieved), concerns: solid(d.concerns), decisions: solid(d.decisions), packages: solid(d.packages), bills: solid(d.bills), plan: solid(d.plan),
})

/** A PMC month: 28 days (4 report weeks) from the start date */
export const MONTH_DAYS = 28
export function monthPeriod(startDate: string, monthNo: number): { start: string; end: string; weeks: [number, number] } {
  const start = addDays(startDate, (monthNo - 1) * MONTH_DAYS)
  return { start, end: addDays(start, MONTH_DAYS - 1), weeks: [monthNo * 4 - 3, monthNo * 4] }
}
/** The PMC month that has this date; null before the start date or without one */
export function monthNoOf(startDate: string, iso: string): number | null {
  const a = Date.parse(`${startDate}T00:00:00Z`)
  const b = Date.parse(`${iso}T00:00:00Z`)
  if (!startDate || Number.isNaN(a) || Number.isNaN(b) || b < a) return null
  return Math.floor((b - a) / (MONTH_DAYS * 86400000)) + 1
}
/** PMC months from month 1 to the one that has `upto` (oldest first, at most 60) */
export function projectMonths(startDate: string, upto: string): Array<{ no: number; start: string; end: string; weeks: [number, number] }> {
  const last = monthNoOf(startDate, upto) ?? 0
  return Array.from({ length: Math.min(60, last) }, (_, i) => ({ no: i + 1, ...monthPeriod(startDate, i + 1) }))
}
/** "of 3 (+2 optional)" from the project's PMC months */
export const monthsOf = (p: Pick<PmcProject, 'pmc_months' | 'pmc_optional_months'>) =>
  p.pmc_months ? `of ${p.pmc_months}${p.pmc_optional_months ? ` (+${p.pmc_optional_months} optional)` : ''}` : ''
/** Calendar months a period covers: "Dec 2026" or "Dec 2026 – Jan 2027" */
export function calendarMonths(a: string, b: string): string {
  const name = (iso: string) => { const t = new Date(`${iso}T00:00:00Z`); return Number.isNaN(t.getTime()) ? '' : t.toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }) }
  const x = name(a)
  const y = name(b)
  return x === y ? x : `${x} – ${y}`
}

type Body = { project_id?: number; month_no: number; data: MprData }
export const mprApi = {
  list: (projectId: number) => request<{ data: MprRow[] }>(`/pmc/projects/${projectId}/monthly`).then((r) => r.data),
  fill: (projectId: number, monthNo: number, data: MprData) => request<{ data: { data: Partial<MprData>; source: MprSource } }>(`/pmc/projects/${projectId}/monthly-fill`, { method: 'POST', body: JSON.stringify({ month_no: monthNo, data }) }).then((r) => r.data),
  get: (id: number) => request<{ data: Mpr }>(`/pmc/monthly/${id}`).then((r) => r.data),
  create: (body: Body) => request<{ data: Mpr }>('/pmc/monthly', { method: 'POST', body: JSON.stringify(body) }).then((r) => r.data),
  update: (id: number, body: Body) => request<{ data: Mpr }>(`/pmc/monthly/${id}`, { method: 'PUT', body: JSON.stringify(body) }).then((r) => r.data),
  remove: (id: number) => request<{ message: string }>(`/pmc/monthly/${id}`, { method: 'DELETE' }),
  submit: (id: number) => request<{ data: Mpr }>(`/pmc/monthly/${id}/submit`, { method: 'POST' }).then((r) => r.data),
  approve: (id: number) => request<{ data: Mpr }>(`/pmc/monthly/${id}/approve`, { method: 'POST' }).then((r) => r.data),
  sendBack: (id: number, reason: string) => request<{ data: Mpr }>(`/pmc/monthly/${id}/send-back`, { method: 'POST', body: JSON.stringify({ reason }) }).then((r) => r.data),
}

export interface ClientMpr extends Mpr { project: PmcProject }
export const clientMprApi = {
  get: (id: number) => request<{ data: ClientMpr }>(`/client/monthly/${id}`).then((r) => r.data),
}

/** Opened from a bell notice: the monthly report to show */
export const OPEN_MPR_KEY = 'open_pmc_mpr'
