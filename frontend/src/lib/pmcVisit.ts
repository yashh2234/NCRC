/**
 * PMC Senior PM Site Visit Report (Senior_PM_Site_Visit_Report Rev 1): types, the empty sheet, what a new one starts
 * with (project, latest schedule %, open actions of the last visit) and the server calls.
 */
import { request } from './api'
import { solid } from './pmcBlank'
import type { PmcProject } from './pmc'
import { weekNo, weekStartOf } from './pmcWeekly'

export type VisitStatus = 'draft' | 'final'

export interface VProgress { package: string; area: string; observed: string; as_per: '' | 'yes' | 'no' | 'na'; comments: string }
export interface VQuality { location: string; observation: string; severity: '' | 'major' | 'minor'; action: string; by: string; target: string }
export interface VSafety { observation: string; location: string; risk: '' | 'H' | 'M' | 'L'; action: string; by: string }
export interface VReview { point: string; status: '' | 'yes' | 'no'; remarks: string }
export interface VInstruction { text: string; given_to: string; target: string }
export interface VIssue { issue: string; pending_with: string; since: string; recommendation: string; needed_by: string }
export interface VPrevious { action: string; responsible: string; status: '' | 'closed' | 'open'; remarks: string }
/** `obs`: the number of the observation the photo shows */
export interface VPhoto { file: string; obs: string; location: string }

export interface VisitData {
  /** Week No. typed over the one worked out from the start date; '' = from the start date */
  week_no: string
  senior_pm: string
  arrival: string
  departure: string
  met: string[]
  client_met: string
  contractor_met: string
  overall: '' | 'satisfactory' | 'attention' | 'critical'
  planned_pct: string
  actual_pct: string
  observations: string[]
  risks: string[]
  decisions: string[]
  progress: VProgress[]
  quality: VQuality[]
  /** "Checked during visit" ticks */
  checked: string[]
  safety: VSafety[]
  /** "Site check" ticks */
  site_check: string[]
  review: VReview[]
  instructions: VInstruction[]
  issues: VIssue[]
  /** The last visit's report number */
  prev_ref: string
  previous: VPrevious[]
  photos: VPhoto[]
  pm_name: string
  client_rep: string
}

export interface VisitRow {
  /** Key of the public link (QR on the print); only once approved / final */
  public_token?: string | null
  id: number
  project_id: number
  report_no: string
  visit_date: string
  status: VisitStatus
  finalised_by_name: string
  finalised_at: string | null
  created_by_name: string
  updated_at: string | null
}
export interface Visit extends VisitRow { data: VisitData }
export interface VisitStart {
  senior_pm: string
  schedule: { report_no: string; data_date: string; planned_pct: number | null; actual_pct: number | null } | null
  last: Visit | null
}

export const MET = ['PM', 'Sr. Site Engineer', 'Site Engineer']
export const VISIT_OVERALL = [{ v: 'satisfactory', l: 'Satisfactory' }, { v: 'attention', l: 'Needs Attention' }, { v: 'critical', l: 'Critical' }] as const
/** The work packages of the format (section 02) */
export const VISIT_PACKAGES = [
  'Site Clearing, Levelling & Earthwork',
  'PEB Foundations (Footings, Pedestals, Plinth Beam)',
  'PEB Structure Erection & Sheeting',
  'PEB Industrial Flooring',
  'Machine Foundations',
  'Internal Roads',
  'Equipment (EOT Crane, Weighbridge, Transformer)',
  'Security Cabins & Utilities',
]
export const CHECKED = ['Reinforcement / cover', 'Formwork', 'Concrete pour / curing', 'Cube register', 'Levels & alignment', 'Anchor bolts', 'Material storage', 'PEB members / bolting']
export const SITE_CHECK = ['PPE', 'Excavation barricading', 'Lifting / hydra', 'Electrical', 'Housekeeping', 'Work at height', 'First aid / fire extinguisher']
export const REVIEW_POINTS = [
  'PM and Site Engineer present full time; attendance register up to date',
  'DPRs complete and sent daily; quantities and status filled',
  'Latest approved drawings in use; drawing register updated',
  'Inspection checklists / pour cards signed before every pour',
  'Material test & cube register up to date; failures escalated',
  'NCR register reviewed; overdue NCRs escalated',
  'Measurement records & RA bill verification up to date',
  'Client-supplied material register reconciled',
  'Project schedule updated; delays reported with recovery plan',
  'Weekly coordination meeting held; minutes circulated',
]

export const emptyProgress = (name = ''): VProgress => ({ package: name, area: '', observed: '', as_per: '', comments: '' })
export const emptyQuality = (): VQuality => ({ location: '', observation: '', severity: '', action: '', by: '', target: '' })
export const emptySafety = (): VSafety => ({ observation: '', location: '', risk: '', action: '', by: '' })
export const emptyInstruction = (): VInstruction => ({ text: '', given_to: '', target: '' })
export const emptyVisitIssue = (): VIssue => ({ issue: '', pending_with: '', since: '', recommendation: '', needed_by: '' })
export const emptyPrevious = (): VPrevious => ({ action: '', responsible: '', status: '', remarks: '' })
export const emptyVisitPhoto = (): VPhoto => ({ file: '', obs: '', location: '' })

export function emptyVisit(project: PmcProject): VisitData {
  return {
    week_no: '', senior_pm: '', arrival: '', departure: '', met: [], client_met: '', contractor_met: '', overall: '', planned_pct: '', actual_pct: '',
    observations: [], risks: [], decisions: [],
    progress: VISIT_PACKAGES.map((p) => emptyProgress(p)),
    quality: [], checked: [], safety: [], site_check: [],
    review: REVIEW_POINTS.map((point) => ({ point, status: '', remarks: '' })),
    instructions: [], issues: [], prev_ref: '', previous: [], photos: [],
    pm_name: '', client_rep: project.client_rep ?? '',
  }
}

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const among = <T extends string>(v: unknown, ok: readonly T[]): T | '' => (ok.includes(str(v) as T) ? (str(v) as T) : '')
/** Saved lines made whole (every box a text) */
function lines<T extends object>(v: unknown, make: () => T): T[] {
  return arr(v).filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === 'object')
    .map((x) => Object.fromEntries(Object.keys(make()).map((k) => [k, str(x[k])])) as T)
}
const points = (v: unknown) => arr(v).map(str)

/** The report without its empty lines, as it is saved (the work progress lines keep their package names) */
export function cleanVisit(d: VisitData): VisitData {
  return {
    ...d, observations: solid(d.observations), risks: solid(d.risks), decisions: solid(d.decisions),
    quality: solid(d.quality), safety: solid(d.safety), instructions: solid(d.instructions), issues: solid(d.issues), previous: solid(d.previous),
    photos: d.photos.filter((p) => p.file || p.obs.trim() || p.location.trim()),
  }
}

/** A saved report made whole again (the server saves empty boxes as null) */
export function normalizeVisit(raw: Partial<VisitData> | null | undefined, project: PmcProject): VisitData {
  const base = emptyVisit(project)
  const d = (raw && typeof raw === 'object' ? raw : {}) as Partial<VisitData>
  return {
    week_no: /^\d{1,4}$/.test(str(d.week_no).trim()) ? str(d.week_no).trim() : '',
    senior_pm: str(d.senior_pm), arrival: str(d.arrival), departure: str(d.departure),
    met: arr(d.met).map(str).filter((x) => MET.includes(x)), client_met: str(d.client_met), contractor_met: str(d.contractor_met),
    overall: among(d.overall, ['satisfactory', 'attention', 'critical'] as const), planned_pct: str(d.planned_pct), actual_pct: str(d.actual_pct),
    observations: points(d.observations), risks: points(d.risks), decisions: points(d.decisions),
    progress: d.progress ? lines(d.progress, () => emptyProgress()) : base.progress,
    quality: lines(d.quality, emptyQuality), checked: arr(d.checked).map(str).filter((x) => CHECKED.includes(x)),
    safety: lines(d.safety, emptySafety), site_check: arr(d.site_check).map(str).filter((x) => SITE_CHECK.includes(x)),
    review: REVIEW_POINTS.map((point, i) => { const r = (arr(d.review)[i] ?? {}) as Partial<VReview>; return { point, status: among(r.status, ['yes', 'no'] as const), remarks: str(r.remarks) } }),
    instructions: lines(d.instructions, emptyInstruction), issues: lines(d.issues, emptyVisitIssue),
    prev_ref: str(d.prev_ref), previous: lines(d.previous, emptyPrevious), photos: lines(d.photos, emptyVisitPhoto),
    pm_name: str(d.pm_name), client_rep: str(d.client_rep),
  }
}

/** What is still to be done after a visit: older actions not closed, its corrective and safety actions, its instructions */
export function openActions(data: VisitData): VPrevious[] {
  const out: VPrevious[] = []
  const add = (action: string, where: string, responsible: string) => {
    const text = [action.trim(), where.trim() ? `(${where.trim()})` : ''].filter(Boolean).join(' ')
    if (action.trim() && !out.some((x) => x.action.toLowerCase() === text.toLowerCase())) out.push({ ...emptyPrevious(), action: text, responsible: responsible.trim() })
  }
  data.previous.filter((x) => x.status !== 'closed').forEach((x) => add(x.action, '', x.responsible))
  data.quality.forEach((x) => add(x.action.trim() || x.observation, x.location, x.by))
  data.safety.forEach((x) => add(x.action.trim() || x.observation, x.location, x.by))
  data.instructions.forEach((x) => add(x.text, '', x.given_to))
  return out
}

const pctText = (n: number | null | undefined, kept: string) => (n === null || n === undefined ? kept : String(Math.round(n * 100) / 100))

/** The schedule's % and the last visit's open actions put in the sheet; `again`: section 08 also when it is from that visit already */
export function fillVisit(cur: VisitData, start: VisitStart, project: PmcProject, again = false): VisitData {
  const senior = cur.senior_pm.trim() || start.senior_pm
  const next: VisitData = {
    ...cur, senior_pm: senior,
    pm_name: cur.pm_name.trim() || (project.project_manager !== senior ? project.project_manager : ''),
    planned_pct: pctText(start.schedule?.planned_pct, cur.planned_pct),
    actual_pct: pctText(start.schedule?.actual_pct, cur.actual_pct),
  }
  const ref = start.last?.report_no ?? ''
  if (again || ref !== cur.prev_ref) {
    const list = start.last ? openActions(normalizeVisit(start.last.data, project)) : []
    next.prev_ref = ref
    next.previous = list
  }
  return next
}

/** Week No. of a visit from the project's start date; null before it or without one */
export function visitWeek(project: Pick<PmcProject, 'start_date'>, date: string): number | null {
  const n = project.start_date && date ? weekNo(project.start_date, weekStartOf(date, project.start_date)) : null
  return n !== null && n > 0 ? n : null
}

type Body = { project_id?: number; visit_date: string; data: VisitData }
export const visitApi = {
  list: (projectId: number) => request<{ data: VisitRow[] }>(`/pmc/projects/${projectId}/visits`).then((r) => r.data),
  start: (projectId: number, date: string) => request<{ data: VisitStart }>(`/pmc/projects/${projectId}/visit-start?date=${date}`).then((r) => r.data),
  get: (id: number) => request<{ data: Visit }>(`/pmc/visits/${id}`).then((r) => r.data),
  create: (body: Body) => request<{ data: Visit }>('/pmc/visits', { method: 'POST', body: JSON.stringify(body) }).then((r) => r.data),
  update: (id: number, body: Body) => request<{ data: Visit }>(`/pmc/visits/${id}`, { method: 'PUT', body: JSON.stringify(body) }).then((r) => r.data),
  remove: (id: number) => request<{ message: string }>(`/pmc/visits/${id}`, { method: 'DELETE' }),
  finalise: (id: number) => request<{ data: Visit }>(`/pmc/visits/${id}/finalise`, { method: 'POST' }).then((r) => r.data),
}

/** Client portal: a final visit report with its project's header */
export interface ClientVisit extends Visit { project: PmcProject }
export const clientVisitApi = {
  get: (id: number) => request<{ data: ClientVisit }>(`/client/visits/${id}`).then((r) => r.data),
}

/** Opened from a bell notice: the visit report to show */
export const OPEN_VISIT_KEY = 'open_pmc_visit'
