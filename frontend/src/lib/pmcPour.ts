/**
 * PMC Concrete Pour Card (Concrete_Pour_Card Rev 2), one per pour, in 3 stages as on the card:
 * 1. header + Part A (pre-pour inspection, 8 checks) → sent for pour approval (the hold point);
 * 2. the checker decides: Approved / Approved with comments / Not approved – re-inspect;
 * 3. Part B (pour record, truck by truck) → Poured; Part C (cube results, curing) → the Project Manager closes the card.
 * Cube test reminders (7 and 28 days) are tasks made by the server. Signed cards (approved, poured, closed) show on the
 * DPR of the pour date, fill the weekly / monthly QC and appear in the client portal.
 */
import { request } from './api'
import { num, type PmcProject } from './pmc'
import { solid } from './pmcBlank'

export type PourStatus = 'draft' | 'submitted' | 'approved' | 'rejected' | 'poured' | 'closed'
export type PourDecision = '' | 'approved' | 'comments' | 'not_approved'
export type Yn = '' | 'Y' | 'N' | 'NA'

export interface PourTruck { truck: string; challan: string; qty: string; batch_time: string; arrival: string; slump: string; accepted: '' | 'Y' | 'N'; remarks: string }
export interface PourCube { id: string; d7: string; d28: string; result: '' | 'pass' | 'fail' }

export const CHECKS = [
  ['line', 'Line, level & dimensions as per latest drawing'],
  ['formwork', 'Formwork rigid, plumb & leak-proof'],
  ['rebar', 'Reinforcement as per BBS (dia, spacing, laps)'],
  ['cover', 'Cover blocks in place'],
  ['anchor', 'Anchor bolts / inserts checked with template'],
  ['clean', 'Area clean – no water or debris'],
  ['vibrators', 'Vibrators (+1 standby), slump cone & cube moulds ready'],
  ['curing', 'Curing arrangement ready'],
] as const
export type CheckKey = typeof CHECKS[number][0]

export const ELEMENTS = ['Footing', 'Pedestal', 'Plinth beam', 'Machine foundation', 'Floor slab', 'Road PQC', 'Other']
export const GRADES = ['M15 PCC', 'M20', 'M25', 'M30', 'Other']

export interface PourData {
  planned_time: string
  contractor: string
  element: string
  element_other: string
  location: string
  drawing: string
  grade: string
  grade_other: string
  mix_ref: string
  est_qty: string
  source: '' | 'rmc' | 'site'
  rmc_plant: string
  placing: '' | 'pump' | 'chute' | 'manual'
  checks: Record<CheckKey, Yn>
  cover_mm: string
  contractor_engineer: string
  trucks: PourTruck[]
  pour_start: string
  pour_end: string
  total_poured: string
  cube_sets: string
  cube_ids: string
  cold_joint: '' | 'no' | 'yes'
  cold_joint_note: string
  cubes: PourCube[]
  curing_method: '' | 'water' | 'hessian' | 'compound'
  curing_from: string
  curing_to: string
  deshutter_date: string
  defects: '' | 'none' | 'ncr'
  ncr_no: string
  close_contractor: string
}

export interface PourRow {
  public_token?: string | null
  id: number
  project_id: number
  report_no: string
  pour_date: string
  status: PourStatus
  decision: PourDecision
  decision_note: string
  submitted_by: number | null
  submitted_by_name: string
  submitted_at: string | null
  approved_by_name: string
  approved_at: string | null
  poured_by_name: string
  poured_at: string | null
  closed_by_name: string
  closed_at: string | null
  created_by: number | null
  created_by_name: string
  updated_at: string | null
  element: string
  location: string
  grade: string
  qty: string
  cubes_done: Record<string, boolean>
}
export interface Pour extends PourRow { data: PourData }

/** A signed pour card of the DPR's date (the server adds them to the DPR) */
export interface DayPour { id: number; report_no: string; status: PourStatus; element: string; location: string; grade: string; qty: string; poured: boolean }

export const POUR_STATUS: Record<PourStatus, { label: string; color: string; background: string }> = {
  draft: { label: 'Draft', color: '#475569', background: '#f1f5f9' },
  submitted: { label: 'Waiting approval', color: '#b45309', background: '#fef3c7' },
  approved: { label: 'Approved to pour', color: '#1d4ed8', background: '#dbeafe' },
  rejected: { label: 'Not approved', color: '#b91c1c', background: '#fee2e2' },
  poured: { label: 'Poured', color: '#6d28d9', background: '#ede9fe' },
  closed: { label: 'Closed', color: '#047857', background: '#d1fae5' },
}
export const DECISION_LABEL: Record<Exclude<PourDecision, ''>, string> = { approved: 'Approved', comments: 'Approved with comments', not_approved: 'Not approved – re-inspect' }

export const emptyTruck = (): PourTruck => ({ truck: '', challan: '', qty: '', batch_time: '', arrival: '', slump: '', accepted: '', remarks: '' })
export const emptyCube = (): PourCube => ({ id: '', d7: '', d28: '', result: '' })
const emptyChecks = () => Object.fromEntries(CHECKS.map(([k]) => [k, ''])) as Record<CheckKey, Yn>

export function emptyPour(project: PmcProject): PourData {
  return {
    planned_time: '', contractor: project.contractor_name ?? '', element: '', element_other: '', location: '', drawing: '', grade: '', grade_other: '', mix_ref: '', est_qty: '',
    source: '', rmc_plant: '', placing: '', checks: emptyChecks(), cover_mm: '', contractor_engineer: '',
    trucks: [], pour_start: '', pour_end: '', total_poured: '', cube_sets: '', cube_ids: '', cold_joint: '', cold_joint_note: '',
    cubes: [], curing_method: '', curing_from: '', curing_to: '', deshutter_date: '', defects: '', ncr_no: '', close_contractor: '',
  }
}

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const among = <T extends string>(v: unknown, ok: readonly T[]): T | '' => (ok.includes(str(v) as T) ? (str(v) as T) : '')
function lines<T extends object>(v: unknown, make: () => T): T[] {
  return arr(v).filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === 'object')
    .map((x) => Object.fromEntries(Object.keys(make()).map((k) => [k, str(x[k])])) as T)
}

export function normalizePour(raw: Partial<PourData> | null | undefined, project: PmcProject): PourData {
  const base = emptyPour(project)
  const d = (raw && typeof raw === 'object' ? raw : {}) as Partial<PourData>
  const checks = (d.checks && typeof d.checks === 'object' ? d.checks : {}) as Record<string, unknown>
  const out = { ...base } as Record<string, unknown>
  for (const k of Object.keys(base)) {
    const v = (d as Record<string, unknown>)[k]
    if (typeof base[k as keyof PourData] === 'string' && v !== undefined) out[k] = str(v)
  }
  return {
    ...(out as unknown as PourData),
    contractor: d.contractor === undefined ? base.contractor : str(d.contractor),
    source: among(d.source, ['rmc', 'site'] as const), placing: among(d.placing, ['pump', 'chute', 'manual'] as const),
    checks: Object.fromEntries(CHECKS.map(([k]) => [k, among(checks[k], ['Y', 'N', 'NA'] as const)])) as Record<CheckKey, Yn>,
    trucks: lines(d.trucks, emptyTruck).map((t) => ({ ...t, accepted: among(t.accepted, ['Y', 'N'] as const) })),
    cold_joint: among(d.cold_joint, ['no', 'yes'] as const),
    cubes: lines(d.cubes, emptyCube).map((c) => ({ ...c, result: among(c.result, ['pass', 'fail'] as const) })),
    curing_method: among(d.curing_method, ['water', 'hessian', 'compound'] as const), defects: among(d.defects, ['none', 'ncr'] as const),
  }
}

export const cleanPour = (d: PourData): PourData => ({ ...d, trucks: solid(d.trucks), cubes: solid(d.cubes) })

/** The trucks' quantities added up ('' when none written) */
export const trucksTotal = (d: PourData) => {
  const q = d.trucks.map((t) => t.qty).filter((x) => x.trim())
  return q.length ? String(Math.round(q.reduce((s, x) => s + num(x), 0) * 1000) / 1000) : ''
}
/** Total poured: as typed, else the trucks added up */
export const pouredTotal = (d: PourData) => d.total_poured.trim() || trucksTotal(d)
export const elementOf = (d: Pick<PourData, 'element' | 'element_other'>) => (d.element === 'Other' ? d.element_other.trim() || 'Other' : d.element)
export const gradeOf = (d: Pick<PourData, 'grade' | 'grade_other'>) => (d.grade === 'Other' ? d.grade_other.trim() : d.grade)
/** "10:45 hrs" in India time from a saved time */
export const hrs = (iso: string | null) => (iso ? `${new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' })} hrs` : '')

type Body = { project_id?: number; pour_date: string; data: PourData }
export const pourApi = {
  list: (projectId: number) => request<{ data: PourRow[] }>(`/pmc/projects/${projectId}/pour-cards`).then((r) => r.data),
  get: (id: number) => request<{ data: Pour }>(`/pmc/pour-cards/${id}`).then((r) => r.data),
  create: (body: Body) => request<{ data: Pour }>('/pmc/pour-cards', { method: 'POST', body: JSON.stringify(body) }).then((r) => r.data),
  update: (id: number, body: Body) => request<{ data: Pour }>(`/pmc/pour-cards/${id}`, { method: 'PUT', body: JSON.stringify(body) }).then((r) => r.data),
  remove: (id: number) => request<{ message: string }>(`/pmc/pour-cards/${id}`, { method: 'DELETE' }),
  submit: (id: number) => request<{ data: Pour }>(`/pmc/pour-cards/${id}/submit`, { method: 'POST' }).then((r) => r.data),
  decide: (id: number, decision: Exclude<PourDecision, ''>, note: string) => request<{ data: Pour }>(`/pmc/pour-cards/${id}/decide`, { method: 'POST', body: JSON.stringify({ decision, note }) }).then((r) => r.data),
  poured: (id: number) => request<{ data: Pour }>(`/pmc/pour-cards/${id}/poured`, { method: 'POST' }).then((r) => r.data),
  close: (id: number) => request<{ data: Pour }>(`/pmc/pour-cards/${id}/close`, { method: 'POST' }).then((r) => r.data),
}

export interface ClientPour extends Pour { project: PmcProject }
export const clientPourApi = {
  get: (id: number) => request<{ data: ClientPour }>(`/client/pour-cards/${id}`).then((r) => r.data),
}

/** Opened from a bell notice: the pour card to show */
export const OPEN_POUR_KEY = 'open_pmc_pour'
