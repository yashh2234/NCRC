/**
 * PMC Project Schedule as in Project_Schedule Rev 3 (Excel): baseline & progress schedule, one sheet. Each weekly update
 * (status date) holds the whole list; a new update starts from the last one. Plan days, Planned % to date, Start / Finish
 * delay and Status are worked out here exactly as the Excel does. Actual start / finish and % complete are typed, or
 * filled from the approved DPRs whose work lines picked the activity.
 */
import { BASE_URL, getToken, request } from './api'
import { num, type PmcProject, type ReportStatus } from './pmc'

export interface SchedActivity {
  /** 1, 1.1, 1.2 … M1 (a group has a whole number) */
  id: string
  /** A group heading (PEB SHED – CIVIL WORKS): its dates and % are worked out from its activities */
  group: boolean
  name: string
  responsible: string
  pred: string
  /** Baseline start / finish (YYYY-MM-DD) */
  b_start: string
  b_finish: string
  a_start: string
  a_finish: string
  /** % complete, 0–100 as typed */
  pct: string
  critical: boolean
  remarks: string
}
export interface SchedData {
  activities: SchedActivity[]
  notes: string[]
  /** R0, R1 … and its date */
  revision: string
  revision_date: string
  prepared_by: string
  reviewed_by: string
}

export interface SchedRow {
  /** Key of the public link (QR on the print); only once approved */
  public_token?: string | null
  id: number
  project_id: number
  report_no: string
  data_date: string
  status: ReportStatus
  return_reason: string
  planned_pct: number | null
  actual_pct: number | null
  submitted_by: number | null
  submitted_by_name: string
  submitted_at: string | null
  approved_by_name: string
  approved_at: string | null
  created_by: number | null
  created_by_name: string
  updated_at: string | null
}
export interface SchedUpdate extends SchedRow { data: SchedData }
/** From the approved DPRs up to the status date, per activity id */
export interface SchedActuals { date: string; activities: Record<string, { first: string; last: string; days: number; pct: number | null; done: string }> }

export const emptyActivity = (id = '', group = false): SchedActivity => ({
  id, group, name: '', responsible: '', pred: '', b_start: '', b_finish: '', a_start: '', a_finish: '', pct: '', critical: false, remarks: '',
})

// ---------------------------------------------------------------- template (Project_Schedule Rev 3)

type T = [id: string, name: string, responsible?: string, pred?: string, b_start?: string, b_finish?: string, critical?: boolean, remarks?: string]
const CIVIL = 'Civil contractor'
const PEB = 'PEB supplier (J-139)'
const TEMPLATE: Array<T | [string, string, 'group']> = [
  ['1', 'PEB SHED – CIVIL WORKS', 'group'],
  ['1.1', 'Site cleaning & levelling', CIVIL, '–', '2026-12-06', '2026-12-15'],
  ['1.2', 'Excavation – column footings', CIVIL, '1.1 (SS)', '2026-12-10', '2026-12-16', true, 'SBC 140 kN/sqm to be confirmed at founding level'],
  ['1.3', 'PCC – column footings', CIVIL, '1.2', '2026-12-11', '2026-12-17', true, 'Hold: excavation bottom inspection'],
  ['1.4', 'Reinforcement & shuttering – footings', CIVIL, '1.3', '2026-12-12', '2026-12-21', true, 'Hold: reinforcement checklist'],
  ['1.5', 'Concreting – footings (M25)', CIVIL, '1.4', '2026-12-14', '2026-12-25', true, 'Hold: pour card, cubes'],
  ['1.6', 'Columns / pedestals', CIVIL, '1.5', '2026-12-20', '2026-12-31', true, 'Anchor bolts normally cast in pedestals – confirm'],
  ['1.7', 'Plinth beams (steel, shuttering, casting)', CIVIL, '1.6', '2026-12-27', '2027-01-17', true],
  ['1.8', 'Anchor bolt fixing & survey check', CIVIL, '1.6', '2027-01-06', '2027-01-11', true, 'CLASH: after PEB erection start (2.4)'],
  ['1.9', 'Backfilling & plinth filling', CIVIL, '1.7', '', '', false, 'Dates awaited from contractor'],
  ['1.10', 'Brickwork – dado wall', CIVIL, '1.7', '', '', true, 'Dates awaited; wall sheeting depends on it'],
  ['1.11', 'Industrial flooring (sub-base, M30 VDF, hardener, joints)', CIVIL, '2.6', '', '', false, 'Dates awaited; floor slab drawing missing'],
  ['1.12', 'Machine foundations', CIVIL, '1.2', '', '', false, 'Equipment drawings awaited'],
  ['2', 'PEB STRUCTURE – J-139', 'group'],
  ['2.1', 'Fabrication / production', PEB, '–', '2026-11-10', '2026-12-09'],
  ['2.2', 'Dispatch – columns (50% built-up)', PEB, '2.1', '2026-12-10', '2026-12-10'],
  ['2.3', 'Dispatch – balance material', PEB, '2.1', '2026-12-25', '2026-12-25'],
  ['2.4', 'Erection of main frames', PEB, '1.7, 1.8', '2027-01-05', '2027-01-20', true, 'Tentative as per civil; 4–5 days grace'],
  ['2.5', 'Crane beams installation & alignment', PEB, '2.4', '2027-01-20', '2027-01-25', true, 'Crane span / rail level RFI open'],
  ['2.6', 'Roof sheeting', PEB, '2.4', '2027-01-22', '2027-01-27'],
  ['2.7', 'Wall sheeting & finishing', PEB, '1.10', '2027-01-28', '2027-02-10', false, 'As per brick wall'],
  ['3', 'INTERNAL ROADS', 'group'],
  ['3.1', 'Excavation & levelling', CIVIL, '–', '2026-12-20', '2027-01-20'],
  ['3.2', 'Sub-grade compaction (300 mm)', CIVIL, '3.1', '2027-01-18', '2027-01-21', true, 'Hold: FDD test'],
  ['3.3', 'GSB 100 mm', CIVIL, '3.2', '', '', true, 'Missing in contractor schedule'],
  ['3.4', 'WMM / WBM 75 mm', CIVIL, '3.3', '', '', true, 'Missing in contractor schedule'],
  ['3.5', 'LDPE sheet laying', CIVIL, '3.4', '2027-01-19', '2027-01-28'],
  ['3.6', 'PQC M30, 150 mm', CIVIL, '3.5', '2027-01-21', '2027-02-21', true, 'Hold: pour card, cubes'],
  ['3.7', 'Kerbs & side drains', CIVIL, '3.6', '', '', false, 'Dates awaited'],
  ['4', 'EQUIPMENT, UTILITIES & ANCILLARY', 'group'],
  ['4.1', 'EOT cranes 2 × 5 MT – rail, erection, load test', 'Crane supplier', '2.5', '', '', false, 'Dates awaited'],
  ['4.2', 'Weighbridge 100 MT – pit, installation, calibration', 'Supplier', '–', '', '', false, 'Civil drawing awaited'],
  ['4.3', 'Transformer 500 kVA – plinth, installation, CEIG', 'Electrical contractor', '–', '', '', false, 'Plinth drawing awaited'],
  ['4.4', 'Security cabins (2 Nos.)', CIVIL, '–', '', '', false, 'Drawing awaited'],
  ['4.5', 'LT panels, cabling & earthing', 'Electrical contractor', '2.6', '', '', false, 'Dates awaited'],
  ['4.6', 'Fire protection system', 'Fire contractor', '–', '', '', false, 'Dates awaited'],
  ['4.7', 'Water supply, RO plant & rainwater harvesting', 'As appointed', '–', '', '', false, 'Dates awaited'],
  ['5', 'KEY MILESTONES', 'group'],
  ['M1', 'PMC commencement (both site staff deployed)', 'PMC / Client', '–', '', '', false, 'Cl. 20.1 – confirm in writing'],
  ['M2', 'Baseline schedule approved by Client', 'PMC / Client', 'M1', '', '', false, 'Within 15 days of M1 (Cl. 6.1(i))'],
  ['M3', 'PEB foundations & plinth complete', CIVIL, '1.7', '2027-01-17', '2027-01-17', true],
  ['M4', 'PEB erection complete', PEB, '2.4', '2027-01-20', '2027-01-20', true],
  ['M5', 'PEB shed weather-tight (roof + wall sheeting)', PEB, '2.7', '2027-02-10', '2027-02-10'],
  ['M6', 'Internal roads complete', CIVIL, '3.6', '2027-02-21', '2027-02-21'],
]
export const SCHED_NOTES = [
  'Update every Sunday: status date, Actual Start / Finish and % Complete (from the week\'s DPRs). Fill baseline dates for \'Dates TBC\' rows once the contractor confirms.',
  'Status: Delayed = start or finish date passed without actual, or more than 15% behind planned %. Start / Finish Delay = days late (+); (n) = days early.',
  'Critical = activity on the critical path; any delay to it delays PEB handover or road completion and must be reported to the Client at once (Cl. 6.1(i), 7.4).',
  'Baseline dates are frozen once approved by the Client; changes are recorded as a new revision.',
  'Source: contractor civil & road schedule and PEB supplier J-139 dispatch & erection schedule (tentative).',
]

/** A first schedule: the Kalyani list of Project_Schedule Rev 3, to change for the project */
export function templateSchedule(): SchedData {
  return {
    activities: TEMPLATE.map((r) => (r[2] === 'group'
      ? { ...emptyActivity(r[0], true), name: r[1] }
      : (([id, name, responsible = '', pred = '', b_start = '', b_finish = '', critical = false, remarks = '']: T) => ({ ...emptyActivity(id), name, responsible, pred, b_start, b_finish, critical, remarks }))(r as T))),
    notes: [...SCHED_NOTES], revision: 'R0', revision_date: '', prepared_by: '', reviewed_by: '',
  }
}
/** An empty schedule (one group, one activity) */
export function blankSchedule(): SchedData {
  return { activities: [{ ...emptyActivity('1', true), name: 'GROUP' }, emptyActivity('1.1')], notes: [...SCHED_NOTES], revision: 'R0', revision_date: '', prepared_by: '', reviewed_by: '' }
}

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : [])

export function normalizeSchedule(raw: Partial<SchedData> | null | undefined): SchedData {
  const d = (raw && typeof raw === 'object' ? raw : {}) as Partial<SchedData>
  const base = emptyActivity()
  const acts = arr<Record<string, unknown>>(d.activities).filter((a) => a && typeof a === 'object').map((a) => ({
    ...base,
    ...Object.fromEntries(Object.keys(base).filter((k) => k !== 'group' && k !== 'critical').map((k) => [k, str(a[k])])),
    group: a.group === true, critical: a.critical === true,
  }) as SchedActivity)
  return {
    activities: acts.length ? acts : blankSchedule().activities,
    notes: arr(d.notes).map(str),
    revision: str(d.revision) || 'R0', revision_date: str(d.revision_date), prepared_by: str(d.prepared_by), reviewed_by: str(d.reviewed_by),
  }
}

// ---------------------------------------------------------------- worked out (the Excel's formulas)

const DAY = 86400000
const t = (iso: string) => (iso ? Date.parse(`${iso}T00:00:00Z`) : NaN)
export const validDate = (iso: string) => /^\d{4}-\d{2}-\d{2}$/.test(iso) && !Number.isNaN(t(iso))
export const daysBetween = (a: string, b: string) => Math.round((t(b) - t(a)) / DAY)
const round1 = (n: number) => Math.round(n * 10) / 10

export type SchedStatus = 'Completed' | 'In progress' | 'Delayed' | 'Not started' | 'Dates TBC'
export const STATUSES: SchedStatus[] = ['Completed', 'In progress', 'Delayed', 'Not started', 'Dates TBC']
export interface SchedCalc {
  start: string
  finish: string
  /** Plan days (finish − start + 1) */
  days: number | null
  /** Planned % to date, 0–100 */
  planned: number | null
  /** % complete, 0–100 */
  actual: number | null
  startDelay: number | null
  finishDelay: number | null
  status: SchedStatus | null
}

/** % complete as typed, kept within 0–100; '' = not given */
export const pctOf = (a: SchedActivity): number | null => (a.pct.trim() === '' ? null : Math.max(0, Math.min(100, num(a.pct))))

/** Every row at the status date; a group from its activities (weighted by their plan days, as the Excel's column Q) */
export function calcSchedule(acts: SchedActivity[], date: string): SchedCalc[] {
  const today = validDate(date) ? date : ''
  const out: SchedCalc[] = acts.map((a) => {
    if (a.group) return { start: '', finish: '', days: null, planned: null, actual: null, startDelay: null, finishDelay: null, status: null }
    const s = validDate(a.b_start) ? a.b_start : ''
    const f = validDate(a.b_finish) ? a.b_finish : ''
    const days = s && f ? daysBetween(s, f) + 1 : null
    let planned: number | null = null
    if (s && today) planned = t(today) < t(s) ? 0 : !f || t(today) >= t(f) ? 100 : ((daysBetween(s, today) + 1) / (days ?? 1)) * 100
    const actual = pctOf(a)
    const as = validDate(a.a_start) ? a.a_start : ''
    const af = validDate(a.a_finish) ? a.a_finish : ''
    const startDelay = !s ? null : as ? daysBetween(s, as) : today && t(today) > t(s) ? daysBetween(s, today) : null
    const finishDelay = !f ? null : af ? daysBetween(f, af) : today && t(today) > t(f) ? daysBetween(f, today) : null
    let status: SchedStatus
    if (af || (actual ?? 0) >= 100) status = 'Completed'
    else if (!s) status = 'Dates TBC'
    else if (today && f && t(today) > t(f)) status = 'Delayed'
    else if (today && t(today) > t(s) && !as) status = 'Delayed'
    else if (as && (actual ?? 0) < (planned ?? 0) - 15) status = 'Delayed'
    else if (as) status = 'In progress'
    else status = 'Not started'
    return { start: s, finish: f, days, planned, actual, startDelay, finishDelay, status }
  })
  acts.forEach((a, i) => {
    if (!a.group) return
    const kids: number[] = []
    for (let j = i + 1; j < acts.length && !acts[j].group; j += 1) kids.push(j)
    const starts = kids.map((j) => out[j].start).filter(Boolean).sort()
    const finishes = kids.map((j) => out[j].finish).filter(Boolean).sort()
    const start = starts[0] ?? ''
    const finish = finishes[finishes.length - 1] ?? ''
    const w = kids.reduce((sum, j) => sum + (out[j].days ?? 0), 0)
    out[i] = {
      ...out[i], start, finish, days: start && finish ? daysBetween(start, finish) + 1 : null,
      planned: w ? kids.reduce((sum, j) => sum + (out[j].days ?? 0) * (out[j].planned ?? 0), 0) / w : null,
      actual: w ? kids.reduce((sum, j) => sum + (out[j].days ?? 0) * (out[j].actual ?? 0), 0) / w : null,
    }
  })
  return out
}

export interface SchedOverall { planned: number | null; actual: number | null; counts: Record<SchedStatus, number>; criticalDelayed: number }
/** Planned / actual progress of the whole schedule (weighted by plan days) and the count of each status */
export function overallOf(acts: SchedActivity[], calc: SchedCalc[]): SchedOverall {
  const rows = acts.map((a, i) => ({ a, c: calc[i] })).filter(({ a }) => !a.group)
  const w = rows.reduce((s, { c }) => s + (c.days ?? 0), 0)
  const counts = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<SchedStatus, number>
  rows.forEach(({ c }) => { if (c.status) counts[c.status] += 1 })
  return {
    planned: w ? round1(rows.reduce((s, { c }) => s + (c.days ?? 0) * (c.planned ?? 0), 0) / w) : null,
    actual: w ? round1(rows.reduce((s, { c }) => s + (c.days ?? 0) * (c.actual ?? 0), 0) / w) : null,
    counts, criticalDelayed: rows.filter(({ a, c }) => a.critical && c.status === 'Delayed').length,
  }
}

/** Week No. of the status date: from the project's start date, else the earliest baseline start */
export function schedWeekNo(acts: SchedActivity[], project: Pick<PmcProject, 'start_date'>, date: string): number | null {
  const first = (validDate(project.start_date ?? '') ? project.start_date : acts.map((a) => a.b_start).filter(validDate).sort()[0]) ?? ''
  if (!first || !validDate(date)) return null
  return Math.max(1, Math.floor(daysBetween(first, date) / 7) + 1)
}

export const pct = (n: number | null | undefined) => (n === null || n === undefined || Number.isNaN(n) ? '' : `${Math.round(n)}%`)
/** Days late (+n), on time (0) or early ((n)), as in the Excel */
export const delayText = (n: number | null) => (n === null ? '' : n < 0 ? `(${-n})` : String(n))

/** Fill from the DPRs: actual start (first day), % complete (latest), actual finish (the day it reached 100%); typed values kept */
export function applyActuals(acts: SchedActivity[], actuals: SchedActuals): SchedActivity[] {
  return acts.map((a) => {
    const x = actuals.activities[a.id.trim()]
    if (a.group || !x) return a
    return {
      ...a,
      a_start: a.a_start || x.first,
      pct: x.pct !== null && x.pct !== undefined ? String(Math.round(x.pct)) : a.pct,
      a_finish: a.a_finish || x.done || '',
    }
  })
}

// ---------------------------------------------------------------- Excel

/** The columns of the Excel (Download Excel / Pick Excel) */
export const EXCEL_HEADERS = ['ID', 'Activity', 'Responsible', 'Predecessor', 'Plan days', 'Baseline start', 'Baseline finish', 'Actual start', 'Actual finish', '% Complete', 'Planned % to date', 'Start delay (days)', 'Finish delay (days)', 'Status', 'Critical', 'Remarks / Hold point']

type Body = { project_id?: number; data_date: string; planned_pct: number | null; actual_pct: number | null; data: SchedData }
export const scheduleApi = {
  list: (projectId: number) => request<{ data: SchedRow[] }>(`/pmc/projects/${projectId}/schedule`).then((r) => r.data),
  activities: (projectId: number) => request<{ data: Array<{ id: string; name: string }> }>(`/pmc/projects/${projectId}/schedule-activities`).then((r) => r.data),
  actuals: (projectId: number, date: string) => request<{ data: SchedActuals }>(`/pmc/projects/${projectId}/schedule-actuals?date=${date}`).then((r) => r.data),
  /** Reads a schedule Excel (Project_Schedule format) into activities */
  async importExcel(projectId: number, file: File): Promise<{ activities: SchedActivity[]; notes: string[] }> {
    const body = new FormData()
    body.append('file', file)
    const token = getToken()
    const response = await fetch(`${BASE_URL}/pmc/projects/${projectId}/schedule-import`, {
      method: 'POST', headers: { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body,
    })
    const json = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(json?.message || 'The Excel could not be read')
    return { activities: (json.data?.activities ?? []).map((a: Partial<SchedActivity>) => ({ ...emptyActivity(), ...a })), notes: json.data?.notes ?? [] }
  },
  get: (id: number) => request<{ data: SchedUpdate }>(`/pmc/schedule/${id}`).then((r) => r.data),
  create: (body: Body) => request<{ data: SchedUpdate }>('/pmc/schedule', { method: 'POST', body: JSON.stringify(body) }).then((r) => r.data),
  update: (id: number, body: Body) => request<{ data: SchedUpdate }>(`/pmc/schedule/${id}`, { method: 'PUT', body: JSON.stringify(body) }).then((r) => r.data),
  remove: (id: number) => request<{ message: string }>(`/pmc/schedule/${id}`, { method: 'DELETE' }),
  submit: (id: number) => request<{ data: SchedUpdate }>(`/pmc/schedule/${id}/submit`, { method: 'POST' }).then((r) => r.data),
  approve: (id: number) => request<{ data: SchedUpdate }>(`/pmc/schedule/${id}/approve`, { method: 'POST' }).then((r) => r.data),
  sendBack: (id: number, reason: string) => request<{ data: SchedUpdate }>(`/pmc/schedule/${id}/send-back`, { method: 'POST', body: JSON.stringify({ reason }) }).then((r) => r.data),
}

/** The data of a new update: the last update's list (progress kept), or an empty list to fill from the Excel */
export async function newScheduleData(list: SchedRow[]): Promise<{ data: SchedData; fromLast: boolean; baselineApproved: boolean }> {
  const last = [...list].sort((a, b) => b.data_date.localeCompare(a.data_date))[0]
  if (!last) return { data: blankSchedule(), fromLast: false, baselineApproved: false }
  const full = await scheduleApi.get(last.id)
  return { data: normalizeSchedule(full.data), fromLast: true, baselineApproved: list.some((r) => r.status === 'approved') }
}

/** Client portal: an approved update with its project */
export interface ClientSched extends SchedUpdate { project: PmcProject }
export const clientScheduleApi = {
  get: (id: number) => request<{ data: ClientSched }>(`/client/schedule/${id}`).then((r) => r.data),
}

/** Opened from a bell notice: the schedule update to show */
export const OPEN_SCHEDULE_KEY = 'open_pmc_schedule'
