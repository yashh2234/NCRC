/**
 * PMC Weekly Project Schedule (format Rev 1): master schedule & Gantt, 3-week look-ahead, weekly progress & S-curve,
 * update log. One weekly update (data date) holds the whole schedule; a new update starts from the last one. Days,
 * Planned %, Actual %, Variance, Status, the Gantt and the look-ahead are worked out here from the dates and quantities.
 * Qty done / actual start / finish come from the approved DPRs whose work lines picked the activity.
 */
import { request } from './api'
import { num, type PmcProject, type ReportStatus } from './pmc'
import { addDays, weekStartOf } from './pmcWeekly'

export interface SchedActivity {
  /** A, A1, A2 … (a group has a letter) */
  id: string
  /** A group heading (PEB SHED – FOUNDATIONS & CIVIL): its dates and % are added up from its activities */
  group: boolean
  name: string
  responsible: string
  unit: string
  total_qty: string
  /** Baseline start / finish (YYYY-MM-DD); not changed after the baseline is approved */
  b_start: string
  b_finish: string
  pred: string
  /** Forecast / actual start, actual finish */
  f_start: string
  a_finish: string
  /** Qty done, cumulative (from the DPRs, or typed) */
  qty_done: string
  /** Actual % typed, for items without a quantity ('' = worked out) */
  actual: string
  critical: boolean
  remarks: string
  /** Remark printed in red (drawing missing, conflict …) */
  flag: boolean
}
export interface SchedConstraint { constraint: string; activity: string; responsible: string; needed_by: string; status: '' | 'open' | 'closed' }
export interface SchedLog { behind: string; reason: string; recovery: string; sent_on: string; remarks: string }
export interface SchedData {
  activities: SchedActivity[]
  constraints: SchedConstraint[]
  /** Schedule review: points to close before the Client approves the baseline */
  notes: string[]
  log: SchedLog
}

export interface SchedRow {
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
  log?: SchedLog
}
export interface SchedUpdate extends SchedRow { data: SchedData }
export interface SchedActuals { date: string; activities: Record<string, { qty: number; first: string; last: string; days: number }> }

export const emptyActivity = (id = '', group = false): SchedActivity => ({
  id, group, name: '', responsible: '', unit: '', total_qty: '', b_start: '', b_finish: '', pred: '', f_start: '', a_finish: '',
  qty_done: '', actual: '', critical: false, remarks: '', flag: false,
})
export const emptyConstraint = (): SchedConstraint => ({ constraint: '', activity: '', responsible: '', needed_by: '', status: '' })
const emptyLog = (): SchedLog => ({ behind: '', reason: '', recovery: '', sent_on: '', remarks: '' })

// ---------------------------------------------------------------- template (Kalyani Resources LLP, Sojat)

type T = [id: string, name: string, extra?: Partial<SchedActivity>]
const g = (id: string, name: string, responsible = ''): T => [id, name, { group: true, responsible }]
const TEMPLATE: T[] = [
  g('A', 'PEB SHED – FOUNDATIONS & CIVIL', 'Civil contractor'),
  ['A1', 'Site cleaning & levelling', { b_start: '2026-12-06', b_finish: '2026-12-15' }],
  ['A2', 'Excavation of column footings', { unit: 'Cum', total_qty: '565', b_start: '2026-12-10', b_finish: '2026-12-16' }],
  ['A3', 'Mahurat', { b_start: '2026-12-11', b_finish: '2026-12-11' }],
  ['A4', 'PCC below column footings', { unit: 'Cum', total_qty: '92', b_start: '2026-12-11', b_finish: '2026-12-17', pred: 'A2' }],
  ['A5', 'Layout marking (column footings)', { b_start: '2026-12-12', b_finish: '2026-12-18', remarks: 'Needs Client\'s Total Station grid (Cl. 13.1(f))', flag: true }],
  ['A6', 'Reinforcement – column footings', { unit: 'MT', b_start: '2026-12-13', b_finish: '2026-12-20', pred: 'A4', remarks: 'Hold: reinforcement checklist' }],
  ['A7', 'Shuttering – column footings', { unit: 'Sqm', total_qty: '540', b_start: '2026-12-12', b_finish: '2026-12-21' }],
  ['A8', 'Concreting – column footings (M25)', { unit: 'Cum', b_start: '2026-12-14', b_finish: '2026-12-25', pred: 'A6, A7', remarks: 'Hold: pour card + cubes' }],
  ['A9', 'Column / pedestal casting', { unit: 'Cum', b_start: '2026-12-20', b_finish: '2026-12-31', pred: 'A8', remarks: 'Anchor bolts normally set before pedestal pour' }],
  ['A10', 'Plinth beam – steel binding', { unit: 'MT', b_start: '2026-12-27', b_finish: '2027-01-05', pred: 'A9' }],
  ['A11', 'Plinth beam – shuttering', { unit: 'Sqm', b_start: '2026-12-29', b_finish: '2027-01-06' }],
  ['A12', 'Plinth beam – anchor bolt fixing', { unit: 'Nos', b_start: '2027-01-06', b_finish: '2027-01-11', remarks: 'CONFLICT: after PEB erection start (B4)', flag: true }],
  ['A13', 'Plinth beam – casting', { unit: 'Cum', b_start: '2027-01-08', b_finish: '2027-01-17', pred: 'A10–A12', remarks: 'CONFLICT: overlaps PEB erection', flag: true }],
  ['A14', 'Backfilling & plinth filling', { unit: 'Cum', total_qty: '612', pred: 'A13', remarks: 'Dates needed from contractor', flag: true }],
  ['A15', 'Brickwork (dado wall for wall sheeting)', { unit: 'Cum', total_qty: '130', pred: 'A13', remarks: 'Dates needed – wall sheeting depends on it', flag: true }],
  ['A16', 'Plaster & painting', { unit: 'Sqm', total_qty: '1140', pred: 'A15', remarks: 'Dates needed', flag: true }],
  g('B', 'PEB STRUCTURE – J-139', 'PEB supplier'),
  ['B1', 'Fabrication / production', { b_start: '2026-11-10', b_finish: '2026-12-09' }],
  ['B2', 'Dispatch – columns (50% built-up)', { b_start: '2026-12-10', b_finish: '2026-12-10', pred: 'B1' }],
  ['B3', 'Dispatch – balance material', { b_start: '2026-12-25', b_finish: '2026-12-25', pred: 'B1' }],
  ['B4', 'Erection of main frames', { b_start: '2027-01-05', b_finish: '2027-01-20', pred: 'A12, A13', remarks: 'Tentative as per civil work; 4–5 days grace' }],
  ['B5', 'Crane beam installation & alignment', { b_start: '2027-01-20', b_finish: '2027-01-25', pred: 'B4' }],
  ['B6', 'Roof sheeting', { unit: 'Sqm', b_start: '2027-01-22', b_finish: '2027-01-27', pred: 'B4' }],
  ['B7', 'Wall sheeting incl. finishing', { unit: 'Sqm', b_start: '2027-01-28', b_finish: '2027-02-10', pred: 'A15', remarks: 'As per brick wall' }],
  g('C', 'PEB INDUSTRIAL FLOORING', 'Civil contractor'),
  ['C1', 'Sub-grade preparation & compaction', { unit: 'Sqm', total_qty: '1400', pred: 'B6', remarks: 'Floor slab drawing still missing', flag: true }],
  ['C2', 'GSB 150 mm', { unit: 'Cum', total_qty: '208.5', pred: 'C1' }],
  ['C3', 'WMM', { unit: 'Cum', total_qty: '208.5', pred: 'C2' }],
  ['C4', 'M30 VDF flooring 150 mm with hardener', { unit: 'Sqm', total_qty: '1500', pred: 'C3', remarks: 'Hold: levels + pour card' }],
  ['C5', 'Joint cutting & PU sealant', { unit: 'Rmt', total_qty: '150', pred: 'C4' }],
  g('D', 'MACHINE FOUNDATIONS', 'Civil contractor'),
  ['D1', 'Excavation & PCC', { unit: 'Cum', total_qty: '3.5', remarks: 'Needs final equipment drawings tied to grids', flag: true }],
  ['D2', 'Reinforcement & foundation bolt template', { unit: 'MT', total_qty: '2', pred: 'D1', remarks: 'Hold: bolt template check' }],
  ['D3', 'Concreting (M25)', { unit: 'Cum', total_qty: '26', pred: 'D2' }],
  ['D4', 'Equipment placement, alignment & grouting', { pred: 'D3' }],
  g('E', 'INTERNAL ROADS', 'Civil contractor'),
  ['E1', 'Excavation & levelling', { unit: 'Sqm', b_start: '2026-12-20', b_finish: '2027-01-20' }],
  ['E2', 'Sub-grade compaction', { unit: 'Sqm', total_qty: '2867', b_start: '2027-01-18', b_finish: '2027-01-21', pred: 'E1', remarks: 'Hold: FDD test' }],
  ['E3', 'GSB 100 mm', { unit: 'Cum', total_qty: '286.7', pred: 'E2', remarks: 'In BOQ, missing in contractor schedule', flag: true }],
  ['E4', 'WMM / WBM 75 mm', { unit: 'Cum', total_qty: '215', pred: 'E3', remarks: 'In BOQ, missing in contractor schedule', flag: true }],
  ['E5', 'LDPE sheet laying', { unit: 'Sqm', b_start: '2027-01-19', b_finish: '2027-01-28', pred: 'E4' }],
  ['E6', 'PQC M30 150 mm', { unit: 'Cum', total_qty: '431', b_start: '2027-01-21', b_finish: '2027-02-21', pred: 'E5', remarks: 'Hold: pour card + cubes' }],
  ['E7', 'Kerbs', { unit: 'Rmt', total_qty: '450', pred: 'E6', remarks: 'Dates needed', flag: true }],
  ['E8', 'Stormwater side drains', { unit: 'Rmt', total_qty: '450', remarks: 'Dates needed', flag: true }],
  g('F', 'EOT CRANES (2 × 5 MT)', 'Crane supplier'),
  ['F1', 'Crane rail fixing & alignment', { pred: 'B5', remarks: 'Span / rail-level conflict with PEB under RFI', flag: true }],
  ['F2', 'Crane erection', { unit: 'Nos', total_qty: '2', pred: 'F1' }],
  ['F3', 'Load test, commissioning & handover', { unit: 'Nos', total_qty: '2', pred: 'F2' }],
  g('G', 'WEIGHBRIDGE (100 MT, 16 × 3 m)', 'Weighbridge supplier'),
  ['G1', 'Pit excavation & RCC foundation', { remarks: 'Civil drawing missing', flag: true }],
  ['G2', 'Weighbridge installation', { pred: 'G1' }],
  ['G3', 'Calibration & legal metrology stamping', { pred: 'G2' }],
  g('H', 'TRANSFORMER (500 kVA)', 'Electrical contractor'),
  ['H1', 'Plinth & soak pit', { remarks: 'Drawing missing', flag: true }],
  ['H2', 'Transformer placement & cabling', { pred: 'H1' }],
  ['H3', 'Testing, CEIG approval & charging', { pred: 'H2' }],
  g('I', 'SECURITY CABINS (2 Nos.)', 'Civil contractor'),
  ['I1', 'Foundation', { unit: 'Nos', total_qty: '2', remarks: 'Drawing missing', flag: true }],
  ['I2', 'Superstructure & roof', { unit: 'Nos', total_qty: '2', pred: 'I1' }],
  ['I3', 'Finishing & services', { unit: 'Nos', total_qty: '2', pred: 'I2' }],
  g('J', 'OTHER UTILITIES & SITE WORKS', 'As appointed'),
  ['J1', 'LT panels, cable trays, cabling & earthing'], ['J2', 'Fire protection system'], ['J3', 'Borewell & water supply'],
  ['J4', 'RO plant & water treatment'], ['J5', 'Underground utilities'], ['J6', 'Rainwater harvesting & recharge pits'],
  ['J7', 'Boundary wall & gates'], ['J8', 'Landscaping & external development'],
  g('K', 'PMC MILESTONES'),
  ['K1', 'PMC Commencement Date (both site staff deployed)', { remarks: 'Cl. 20.1 – Client confirms in writing' }],
  ['K2', 'Baseline schedule submitted (within 15 days)', { pred: 'K1', remarks: 'Cl. 6.1(i)' }],
  ['K3', 'End of initial 3-month term', { pred: 'K1', remarks: 'Cl. 20.1' }],
  ['K4', 'End of optional 2-month extension', { pred: 'K3', remarks: 'Cl. 20.2' }],
]
const TEMPLATE_NOTES = [
  'PEB erection (05-01-27) starts before anchor-bolt fixing (06–11-01) and plinth-beam casting (08–17-01). Anchor bolts must be set, surveyed and concrete cured before erection.',
  'Road: GSB and WMM/WBM layers (in BOQ and road drawing) are missing between compaction and LDPE / PQC; kerbs and drains not scheduled.',
  'Wall sheeting is \'as per brick wall\' but brickwork has no dates; flooring, machine foundations, backfilling not scheduled.',
  'Crane beam installation is fixed at 20-01-27, the same day erection completes; crane span / rail level conflict is still under RFI.',
  'Weighbridge, transformer, security cabins, EOT crane and utilities have no dates or civil drawings yet.',
  'J-139 dates are \'tentative as per civil work\' with 4–5 days grace – confirm in writing with the PEB supplier.',
]

/** A first schedule: the Kalyani list (groups and activities with their baseline), to change for the project */
export function templateSchedule(): SchedData {
  return {
    activities: TEMPLATE.map(([id, name, extra]) => ({ ...emptyActivity(id, Boolean(extra?.group)), name, ...extra })),
    constraints: [emptyConstraint(), emptyConstraint()],
    notes: [...TEMPLATE_NOTES],
    log: emptyLog(),
  }
}
/** An empty schedule (one group, one activity) */
export function blankSchedule(): SchedData {
  return { activities: [{ ...emptyActivity('A', true), name: 'GROUP' }, emptyActivity('A1')], constraints: [emptyConstraint(), emptyConstraint()], notes: ['', ''], log: emptyLog() }
}

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : [])

export function normalizeSchedule(raw: Partial<SchedData> | null | undefined): SchedData {
  const d = (raw && typeof raw === 'object' ? raw : {}) as Partial<SchedData>
  const acts = arr<Partial<SchedActivity>>(d.activities).filter((a) => a && typeof a === 'object').map((a) => {
    const base = emptyActivity()
    return {
      ...base,
      ...Object.fromEntries(Object.keys(base).filter((k) => k !== 'group' && k !== 'critical' && k !== 'flag').map((k) => [k, str((a as Record<string, unknown>)[k])])),
      group: a.group === true, critical: a.critical === true, flag: a.flag === true,
    } as SchedActivity
  })
  const cons = arr<Partial<SchedConstraint>>(d.constraints).map((c) => ({ ...emptyConstraint(), ...Object.fromEntries(Object.entries(c ?? {}).map(([k, v]) => [k, str(v)])) }) as SchedConstraint)
  while (cons.length < 2) cons.push(emptyConstraint())
  const notes = arr(d.notes).map(str)
  while (notes.length < 2) notes.push('')
  const log = (d.log && typeof d.log === 'object' ? d.log : {}) as Partial<SchedLog>
  return {
    activities: acts.length ? acts : blankSchedule().activities,
    constraints: cons, notes,
    log: { behind: str(log.behind), reason: str(log.reason), recovery: str(log.recovery), sent_on: str(log.sent_on), remarks: str(log.remarks) },
  }
}

// ---------------------------------------------------------------- worked out

const DAY = 86400000
const t = (iso: string) => (iso ? Date.parse(`${iso}T00:00:00Z`) : NaN)
const valid = (iso: string) => !Number.isNaN(t(iso))
export const daysBetween = (a: string, b: string) => Math.round((t(b) - t(a)) / DAY)
const round1 = (n: number) => Math.round(n * 10) / 10

export type SchedStatus = 'Dates needed' | 'Not started' | 'Late start' | 'Behind' | 'On track' | 'Completed'
export interface SchedCalc {
  start: string
  finish: string
  days: number | null
  planned: number | null
  actual: number | null
  variance: number | null
  status: SchedStatus | 'Group'
  /** 1-day activity */
  milestone: boolean
}

/** Planned % at the data date, from the baseline dates (straight line over the days) */
export function plannedAt(start: string, finish: string, date: string): number | null {
  if (!valid(start) || !valid(finish) || !valid(date)) return null
  const days = daysBetween(start, finish) + 1
  if (days <= 0) return null
  const done = daysBetween(start, date) + 1
  return Math.max(0, Math.min(100, (done / days) * 100))
}

/** Actual %: qty done of the total, else as typed, else 100 when it has an actual finish */
export function actualOf(a: SchedActivity): number | null {
  const total = num(a.total_qty)
  if (total > 0 && a.qty_done.trim()) return Math.max(0, Math.min(100, (num(a.qty_done) / total) * 100))
  if (a.actual.trim()) return Math.max(0, Math.min(100, num(a.actual)))
  if (a.a_finish) return 100
  return valid(a.b_start) ? 0 : null
}

function statusOf(a: SchedActivity, planned: number | null, actual: number | null, date: string): SchedStatus {
  if (!valid(a.b_start) || !valid(a.b_finish)) return 'Dates needed'
  if ((actual ?? 0) >= 100 || a.a_finish) return 'Completed'
  if (t(date) < t(a.b_start)) return 'Not started'
  if (!a.f_start && !(actual ?? 0)) return 'Late start'
  if (planned !== null && actual !== null && actual + 0.5 < planned) return 'Behind'
  return 'On track'
}

/** Every row worked out at the data date; a group from its activities (weighted by their days) */
export function calcSchedule(acts: SchedActivity[], date: string): SchedCalc[] {
  const out: SchedCalc[] = acts.map((a) => {
    if (a.group) return { start: '', finish: '', days: null, planned: null, actual: null, variance: null, status: 'Group', milestone: false }
    const ok = valid(a.b_start) && valid(a.b_finish)
    const days = ok ? daysBetween(a.b_start, a.b_finish) + 1 : null
    const planned = ok ? plannedAt(a.b_start, a.b_finish, date) : null
    const actual = actualOf(a)
    return {
      start: a.b_start, finish: a.b_finish, days, planned, actual,
      variance: planned !== null && actual !== null ? actual - planned : null,
      status: statusOf(a, planned, actual, date), milestone: days === 1,
    }
  })
  acts.forEach((a, i) => {
    if (!a.group) return
    const kids: number[] = []
    for (let j = i + 1; j < acts.length && !acts[j].group; j += 1) kids.push(j)
    const dated = kids.filter((j) => out[j].days)
    if (!dated.length) return
    const start = dated.map((j) => out[j].start).sort()[0]
    const finish = dated.map((j) => out[j].finish).sort().slice(-1)[0]
    const w = dated.reduce((s, j) => s + (out[j].days ?? 0), 0)
    const planned = dated.reduce((s, j) => s + (out[j].days ?? 0) * (out[j].planned ?? 0), 0) / w
    const actual = dated.reduce((s, j) => s + (out[j].days ?? 0) * (out[j].actual ?? 0), 0) / w
    out[i] = { ...out[i], start, finish, days: daysBetween(start, finish) + 1, planned, actual, variance: actual - planned }
  })
  return out
}

export interface SchedOverall { planned: number | null; actual: number | null; variance: number | null; behind: number; behindList: string }
/** Overall % of all activities with dates (weighted by their days); activities behind / late start */
export function overallOf(acts: SchedActivity[], calc: SchedCalc[]): SchedOverall {
  const rows = acts.map((a, i) => ({ a, c: calc[i] })).filter(({ a, c }) => !a.group && c.days)
  const w = rows.reduce((s, { c }) => s + (c.days ?? 0), 0)
  const late = acts.map((a, i) => ({ a, c: calc[i] })).filter(({ a, c }) => !a.group && (c.status === 'Late start' || c.status === 'Behind'))
  const critical = late.filter(({ a }) => a.critical)
  const planned = w ? round1(rows.reduce((s, { c }) => s + (c.days ?? 0) * (c.planned ?? 0), 0) / w) : null
  const actual = w ? round1(rows.reduce((s, { c }) => s + (c.days ?? 0) * (c.actual ?? 0), 0) / w) : null
  return {
    planned, actual, variance: planned !== null && actual !== null ? round1(actual - planned) : null, behind: late.length,
    behindList: (critical.length ? critical : late).map(({ a }) => `${a.id} ${a.name}`.trim()).join('; '),
  }
}

/** Overall planned % at a date from the baseline only (the S-curve's planned line) */
export function plannedOverallAt(acts: SchedActivity[], date: string): number | null {
  const rows = acts.filter((a) => !a.group && valid(a.b_start) && valid(a.b_finish))
  const w = rows.reduce((s, a) => s + daysBetween(a.b_start, a.b_finish) + 1, 0)
  if (!w) return null
  return round1(rows.reduce((s, a) => s + (daysBetween(a.b_start, a.b_finish) + 1) * (plannedAt(a.b_start, a.b_finish, date) ?? 0), 0) / w)
}

export const pct = (n: number | null | undefined, sign = false) => (n === null || n === undefined || Number.isNaN(n) ? '' : `${sign && n > 0 ? '+' : ''}${Math.round(n)}%`)

/** The Gantt's weeks: from the project's week 1 (or the earliest baseline) to the last finish, 16 to 30 weeks */
export function ganttWeeks(acts: SchedActivity[], project: Pick<PmcProject, 'start_date'>, date: string): string[] {
  const starts = acts.filter((a) => valid(a.b_start)).map((a) => a.b_start).sort()
  const finishes = acts.flatMap((a) => [a.b_finish, a.a_finish]).filter(valid).sort()
  const first = project.start_date ? weekStartOf(project.start_date, project.start_date) : weekStartOf(starts[0] ?? date, '')
  const last = [finishes[finishes.length - 1] ?? date, date].sort()[1]
  const n = Math.max(16, Math.min(30, Math.floor(daysBetween(first, last) / 7) + 1))
  return Array.from({ length: n }, (_, i) => addDays(first, i * 7))
}

/** A cell of the Gantt (a week) or the look-ahead (a day): base = baseline, act = actual progress, late, ms = milestone */
export function barOf(a: SchedActivity, c: SchedCalc, from: string, to: string, date: string): '' | 'base' | 'act' | 'late' | 'ms' {
  if (a.group || !c.start) return ''
  const overlap = (s: string, f: string) => valid(s) && valid(f) && t(s) <= t(to) && t(f) >= t(from)
  const actEnd = a.a_finish || date
  if (a.f_start && overlap(a.f_start, actEnd) && t(from) <= t(date)) return 'act'
  if (!overlap(c.start, c.finish)) return ''
  if (c.milestone) return 'ms'
  if ((c.status === 'Late start' || c.status === 'Behind') && t(from) <= t(date)) return 'late'
  return 'base'
}

/** The look-ahead: 3 weeks (21 days) from the week of the data date; an activity is in the window when its dates fall in it */
export function lookAheadStart(date: string, project: Pick<PmcProject, 'start_date'>) { return weekStartOf(date, project.start_date) }
export function inWindow(a: SchedActivity, c: SchedCalc, start: string): boolean {
  if (a.group) return false
  const end = addDays(start, 20)
  const s = a.f_start || c.start
  const f = a.a_finish || c.finish
  return valid(s) && valid(f) && t(s) <= t(end) && t(f) >= t(start)
}

/** For a new update: the activities that changed name in the DPRs keep their link (ids); actuals filled from the DPRs */
export function applyActuals(acts: SchedActivity[], actuals: SchedActuals): SchedActivity[] {
  return acts.map((a) => {
    const x = actuals.activities[a.id]
    if (a.group || !x) return a
    const total = num(a.total_qty)
    const qty = Math.round(x.qty * 1000) / 1000
    const done = total > 0 && qty >= total
    return { ...a, qty_done: x.qty ? String(qty) : a.qty_done, f_start: a.f_start || x.first, a_finish: a.a_finish || (done ? x.last : '') }
  })
}

export interface SCurveRow { label: string; start: string; end: string; plannedCum: number | null; actualCum: number | null; plannedWeek: number | null; actualWeek: number | null; variance: number | null; remarks: string }
/**
 * Weekly progress & S-curve: for each week of the Gantt, planned cum. % from the baseline at the week's end, actual cum. %
 * from the last update of that week (this one as it is being written)
 */
export function sCurveRows(acts: SchedActivity[], weeks: string[], history: SchedRow[], current: { id: number | null; data_date: string; actual: number | null; remarks: string }): SCurveRow[] {
  const ups = [...history.filter((h) => h.id !== current.id).map((h) => ({ date: h.data_date, actual: h.actual_pct, remarks: h.log?.remarks ?? '' })),
    { date: current.data_date, actual: current.actual, remarks: current.remarks }].filter((u) => valid(u.date)).sort((x, y) => x.date.localeCompare(y.date))
  let prevP: number | null = 0
  let prevA: number | null = 0
  return weeks.map((ws, i) => {
    const we = addDays(ws, 6)
    const plannedCum = plannedOverallAt(acts, we)
    const inWeek = ups.filter((u) => u.date >= ws && u.date <= we)
    const last = inWeek[inWeek.length - 1]
    const actualCum = last && last.actual !== null && last.actual !== undefined ? Number(last.actual) : null
    const row: SCurveRow = {
      label: `W${i + 1}`, start: ws, end: we, plannedCum,
      actualCum,
      plannedWeek: plannedCum !== null && prevP !== null ? round1(plannedCum - prevP) : null,
      actualWeek: actualCum !== null && prevA !== null ? round1(actualCum - prevA) : null,
      variance: plannedCum !== null && actualCum !== null ? round1(actualCum - plannedCum) : null,
      remarks: last?.remarks ?? '',
    }
    prevP = plannedCum
    if (actualCum !== null) prevA = actualCum
    return row
  })
}

/** The S-curve as an SVG (planned light blue, actual dark blue) */
export function sCurveSvg(rows: SCurveRow[], width = 760, height = 300): string {
  const L = 44, R = 130, T = 16, B = 30
  const w = width - L - R, h = height - T - B
  const x = (i: number) => L + (rows.length > 1 ? (i / (rows.length - 1)) * w : w / 2)
  const y = (v: number) => T + h - (Math.max(0, Math.min(100, v)) / 100) * h
  const line = (vals: Array<number | null>) => vals.map((v, i) => (v === null ? null : `${x(i).toFixed(1)},${y(v).toFixed(1)}`)).filter(Boolean).join(' ')
  const grid = Array.from({ length: 11 }, (_, k) => k * 10).map((v) => `<line x1="${L}" x2="${L + w}" y1="${y(v)}" y2="${y(v)}" stroke="#e2e8f0"/><text x="${L - 6}" y="${y(v) + 3}" font-size="9" text-anchor="end" fill="#64748b">${v}%</text>`).join('')
  const labels = rows.map((r, i) => `<text x="${x(i)}" y="${T + h + 16}" font-size="9" text-anchor="middle" fill="#64748b">${r.label}</text>`).join('')
  const actual = rows.map((r) => r.actualCum)
  const dots = actual.map((v, i) => (v === null ? '' : `<circle cx="${x(i)}" cy="${y(v)}" r="2.6" fill="#0b2a63"/>`)).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="100%" style="max-width:${width}px;display:block">${grid}${labels}
<polyline fill="none" stroke="#9fb6e3" stroke-width="2.5" points="${line(rows.map((r) => r.plannedCum))}"/>
<polyline fill="none" stroke="#0b2a63" stroke-width="2.5" points="${line(actual)}"/>${dots}
<line x1="${L + w + 14}" x2="${L + w + 34}" y1="${T + 20}" y2="${T + 20}" stroke="#9fb6e3" stroke-width="3"/><text x="${L + w + 40}" y="${T + 23}" font-size="10" fill="#334155">Planned cum. %</text>
<line x1="${L + w + 14}" x2="${L + w + 34}" y1="${T + 38}" y2="${T + 38}" stroke="#0b2a63" stroke-width="3"/><text x="${L + w + 40}" y="${T + 41}" font-size="10" fill="#334155">Actual cum. %</text></svg>`
}

type Body = { project_id?: number; data_date: string; planned_pct: number | null; actual_pct: number | null; data: SchedData }
export const scheduleApi = {
  list: (projectId: number) => request<{ data: SchedRow[] }>(`/pmc/projects/${projectId}/schedule`).then((r) => r.data),
  activities: (projectId: number) => request<{ data: Array<{ id: string; name: string; unit: string }> }>(`/pmc/projects/${projectId}/schedule-activities`).then((r) => r.data),
  actuals: (projectId: number, date: string) => request<{ data: SchedActuals }>(`/pmc/projects/${projectId}/schedule-actuals?date=${date}`).then((r) => r.data),
  get: (id: number) => request<{ data: SchedUpdate }>(`/pmc/schedule/${id}`).then((r) => r.data),
  create: (body: Body) => request<{ data: SchedUpdate }>('/pmc/schedule', { method: 'POST', body: JSON.stringify(body) }).then((r) => r.data),
  update: (id: number, body: Body) => request<{ data: SchedUpdate }>(`/pmc/schedule/${id}`, { method: 'PUT', body: JSON.stringify(body) }).then((r) => r.data),
  remove: (id: number) => request<{ message: string }>(`/pmc/schedule/${id}`, { method: 'DELETE' }),
  submit: (id: number) => request<{ data: SchedUpdate }>(`/pmc/schedule/${id}/submit`, { method: 'POST' }).then((r) => r.data),
  approve: (id: number) => request<{ data: SchedUpdate }>(`/pmc/schedule/${id}/approve`, { method: 'POST' }).then((r) => r.data),
  sendBack: (id: number, reason: string) => request<{ data: SchedUpdate }>(`/pmc/schedule/${id}/send-back`, { method: 'POST', body: JSON.stringify({ reason }) }).then((r) => r.data),
}

/** Client portal: an approved update with its project and the approved updates up to it */
export interface ClientSched extends SchedUpdate { project: PmcProject; history: SchedRow[] }
export const clientScheduleApi = {
  get: (id: number) => request<{ data: ClientSched }>(`/client/schedule/${id}`).then((r) => r.data),
}

/** Opened from a bell notice: the schedule update to show */
export const OPEN_SCHEDULE_KEY = 'open_pmc_schedule'
