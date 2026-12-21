/**
 * PMC Weekly Progress Report (WPR, 7 days from the project start date). The Project Manager starts one for a week; most of it is filled
 * from that week's approved DPRs (Fill from DPRs), the rest is typed. Checked like a DPR; approved ones go to the client portal.
 * Every list starts with 2 empty lines; more are added with "+".
 */
import { request } from './api'
import {
  MACHINES, MAN_CATEGORIES, PROJECT_MANAGER, SENIOR_PM, SENIOR_SE, SITE_ENGINEER, normalizeData, num, manColumns, orderCols, total, workHours,
  type PmcData, type PmcProject, type ReportStatus,
} from './pmc'

export type Mark = '' | 'P' | 'A' | 'L' | 'V'
export interface WTeam { position: string; name: string; days: Mark[]; remarks: string }
export interface WDay { dpr_no: string; weather: string; temp: string; work: string; hours: string; safety: string; incident: string }
export interface WWork { package: string; done: string; qty: string; unit: string; cum: string; plan: string; actual: string; status: '' | 'on_time' | 'delayed' }
export interface WMilestone { name: string; baseline: string; forecast: string; status: '' | 'done' | 'on_track' | 'late'; reason: string }
/** One day of section 06: men per manpower column, machines (nos.) in MACHINES order, machine hours */
export interface WManDay { men: string[]; machines: string[]; hours: string }
export interface WMaterial { material: string; unit: string; week: string; cum: string; by: '' | 'client' | 'contractor'; rejected: string; balance: string }
export interface WQc { item: string; week: string; cum: string }
export interface WBill { contractor: string; bill_no: string; submitted: string; claimed: string; verified: string; status: '' | 'under_check' | 'sent'; remarks: string }
export interface WIssue { issue: string; raised: string; pending_with: string; impact: string[]; needed_by: string; status: '' | 'open' | 'closed' }
export interface WLook { activity: string; package: string; contractor: string; target: string; hold: '' | 'yes' | 'no'; resources: string }
/** A photo picked from one of the week's DPRs (its file stays with that DPR) */
export interface WPhoto { file: string; report_id: number | null; date: string; location: string; activity: string }

export interface WprData {
  /** Typed over the week number from commencement; '' = worked out */
  week_no: string
  contractor: string
  dpr_from: string
  dpr_to: string
  days_worked: string
  days_lost: string
  lost_reason: string
  overall: '' | 'on_track' | 'at_risk' | 'delayed'
  incidents: string
  planned_pct: string
  actual_pct: string
  week_planned_pct: string
  week_actual_pct: string
  achievements: string[]
  concerns: string[]
  decisions: string[]
  team: WTeam[]
  spm_visits: string
  spm_visit_ref: string
  days: WDay[]
  man_cols: string[]
  man: WManDay[]
  /** Week total of each manpower trade (MAN_CATEGORIES order) */
  trades: string[]
  work: WWork[]
  milestones: WMilestone[]
  materials: WMaterial[]
  qc: WQc[]
  bills: WBill[]
  issues: WIssue[]
  look: WLook[]
  photos: WPhoto[]
  /** Received by: the client's representative */
  client_rep: string
}

export interface WprRow {
  /** Key of the public link (QR on the print); only once approved / final */
  public_token?: string | null
  id: number
  project_id: number
  report_no: string
  week_start: string
  week_end: string
  week_no: number | null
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
export interface Wpr extends WprRow { data: WprData }

export interface WeekDpr { id: number; report_no: string; report_date: string; data: Partial<PmcData> }
export interface WeekDprs { week_start: string; week_end: string; dprs: WeekDpr[]; cum: { work: Record<string, number>; materials: Record<string, number> } }

export const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const QC_ITEMS = [
  'Inspections / RFIs done', 'Pour cards signed', 'Concrete poured (cum)', 'Cube sets cast', 'Cube results pass / fail',
  'Material tests done', 'Material tests failed', 'NCRs raised', 'NCRs closed', 'NCRs still open',
]
export const OVERALL = [{ v: 'on_track', l: 'On Track' }, { v: 'at_risk', l: 'At Risk' }, { v: 'delayed', l: 'Delayed' }] as const
export const IMPACTS = ['Time', 'Cost', 'Quality']

export const emptyWork = (): WWork => ({ package: '', done: '', qty: '', unit: '', cum: '', plan: '', actual: '', status: '' })
export const emptyMilestone = (): WMilestone => ({ name: '', baseline: '', forecast: '', status: '', reason: '' })
export const emptyMaterial = (): WMaterial => ({ material: '', unit: '', week: '', cum: '', by: '', rejected: '', balance: '' })
export const emptyBill = (): WBill => ({ contractor: '', bill_no: '', submitted: '', claimed: '', verified: '', status: '', remarks: '' })
export const emptyIssue = (): WIssue => ({ issue: '', raised: '', pending_with: '', impact: [], needed_by: '', status: '' })
export const emptyLook = (): WLook => ({ activity: '', package: '', contractor: '', target: '', hold: '', resources: '' })
export const emptyPhoto = (): WPhoto => ({ file: '', report_id: null, date: '', location: '', activity: '' })
export const emptyDay = (): WDay => ({ dpr_no: '', weather: '', temp: '', work: '', hours: '', safety: '', incident: '' })
const emptyMan = (cols: number): WManDay => ({ men: Array.from({ length: cols }, () => ''), machines: MACHINES.map(() => ''), hours: '' })
const teamLine = (position: string, name: string): WTeam => ({ position, name, days: DAY_NAMES.map(() => '' as Mark), remarks: '' })
const two = <T>(make: () => T): T[] => [make(), make()]

export function emptyWpr(project: PmcProject): WprData {
  const cols = manColumns(project)
  return {
    week_no: '', contractor: project.contractor_name ?? '', dpr_from: '', dpr_to: '', days_worked: '', days_lost: '', lost_reason: '',
    overall: '', incidents: '', planned_pct: '', actual_pct: '', week_planned_pct: '', week_actual_pct: '',
    achievements: ['', ''], concerns: ['', ''], decisions: ['', ''],
    team: [
      teamLine(PROJECT_MANAGER, project.project_manager),
      ...(project.senior_se && project.senior_se !== project.project_manager ? [teamLine(SENIOR_SE, project.senior_se)] : []),
      ...project.assigned.filter((n) => n !== project.project_manager && n !== project.senior_se).map((n) => teamLine(SITE_ENGINEER, n)),
      teamLine(SENIOR_PM, ''),
    ],
    spm_visits: '', spm_visit_ref: '',
    days: DAY_NAMES.map(emptyDay),
    man_cols: [...cols],
    man: DAY_NAMES.map(() => emptyMan(cols.length)),
    trades: MAN_CATEGORIES.map(() => ''),
    work: two(emptyWork),
    milestones: two(emptyMilestone),
    materials: two(emptyMaterial),
    qc: QC_ITEMS.map((item) => ({ item, week: '', cum: '' })),
    bills: two(emptyBill),
    issues: two(emptyIssue),
    look: two(emptyLook),
    photos: [emptyPhoto(), emptyPhoto(), emptyPhoto(), emptyPhoto()],
    client_rep: project.client_rep ?? '',
  }
}

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : [])
/** Each saved line made whole (missing keys filled from the empty line), at least `min` lines */
function lines<T extends object>(v: unknown, make: () => T, min = 2): T[] {
  const list = arr<Partial<T>>(v).filter((x) => x && typeof x === 'object').map((x) => {
    const base = make() as Record<string, unknown>
    for (const k of Object.keys(base)) {
      const val = (x as Record<string, unknown>)[k]
      if (val === undefined || val === null) continue
      base[k] = Array.isArray(base[k]) ? arr(val).map(str) : typeof base[k] === 'number' || base[k] === null ? (Number(val) || null) : str(val)
    }
    return base as T
  })
  while (list.length < min) list.push(make())
  return list
}
const fixed = (v: unknown, n: number) => Array.from({ length: n }, (_, i) => str(arr(v)[i]))

/** A saved report made whole again, so older or partial data still opens */
export function normalizeWpr(raw: Partial<WprData> | null | undefined, project: PmcProject): WprData {
  const base = emptyWpr(project)
  const d = (raw && typeof raw === 'object' ? raw : {}) as Partial<WprData>
  const cols = arr<string>(d.man_cols).map(str).filter(Boolean)
  const manCols = cols.length ? cols : base.man_cols
  const texts = (v: unknown) => { const l = arr(v).map(str); while (l.length < 2) l.push(''); return l }
  const pick = <T extends string>(v: unknown, ok: readonly T[]): T | '' => (ok.includes(str(v) as T) ? (str(v) as T) : '')
  const team = arr<Partial<WTeam>>(d.team).map((t) => ({ position: str(t.position), name: str(t.name), days: fixed(t.days, 7).map((m) => pick(m, ['P', 'A', 'L', 'V'] as const)), remarks: str(t.remarks) }))
  return {
    week_no: /^\d{1,4}$/.test(str(d.week_no).trim()) ? str(d.week_no).trim() : '',
    contractor: d.contractor === undefined ? base.contractor : str(d.contractor),
    dpr_from: str(d.dpr_from), dpr_to: str(d.dpr_to), days_worked: str(d.days_worked), days_lost: str(d.days_lost), lost_reason: str(d.lost_reason),
    overall: pick(d.overall, ['on_track', 'at_risk', 'delayed'] as const), incidents: str(d.incidents),
    planned_pct: str(d.planned_pct), actual_pct: str(d.actual_pct), week_planned_pct: str(d.week_planned_pct), week_actual_pct: str(d.week_actual_pct),
    achievements: texts(d.achievements), concerns: texts(d.concerns), decisions: texts(d.decisions),
    team: team.length ? team : base.team,
    spm_visits: str(d.spm_visits), spm_visit_ref: str(d.spm_visit_ref),
    days: Array.from({ length: 7 }, (_, i) => lines<WDay>([arr(d.days)[i] ?? {}], emptyDay, 1)[0]),
    man_cols: manCols,
    man: Array.from({ length: 7 }, (_, i) => {
      const m = (arr<Partial<WManDay>>(d.man)[i] ?? {}) as Partial<WManDay>
      return { men: fixed(m.men, manCols.length), machines: fixed(m.machines, MACHINES.length), hours: str(m.hours) }
    }),
    trades: fixed(d.trades, MAN_CATEGORIES.length),
    work: lines(d.work, emptyWork),
    milestones: lines(d.milestones, emptyMilestone),
    materials: lines(d.materials, emptyMaterial),
    qc: QC_ITEMS.map((item, i) => { const q = (arr<Partial<WQc>>(d.qc)[i] ?? {}) as Partial<WQc>; return { item, week: str(q.week), cum: str(q.cum) } }),
    bills: lines(d.bills, emptyBill),
    issues: lines(d.issues, emptyIssue),
    look: lines(d.look, emptyLook),
    photos: lines(d.photos, emptyPhoto, 4),
    client_rep: d.client_rep === undefined ? base.client_rep : str(d.client_rep),
  }
}

/** Monday of the week of this date (YYYY-MM-DD) */
export function mondayOf(iso: string): string {
  const t = new Date(`${iso}T00:00:00Z`)
  if (Number.isNaN(t.getTime())) return iso
  t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7))
  return t.toISOString().slice(0, 10)
}
export function addDays(iso: string, n: number): string {
  const t = new Date(`${iso}T00:00:00Z`)
  t.setUTCDate(t.getUTCDate() + n)
  return t.toISOString().slice(0, 10)
}
/**
 * The first day of the report week that has this date: weeks run from the project's start date (start date, +7, +14 …);
 * without a start date, Monday to Sunday (as the server works it out)
 */
export function weekStartOf(iso: string, startDate: string): string {
  const a = Date.parse(`${startDate}T00:00:00Z`)
  const b = Date.parse(`${iso}T00:00:00Z`)
  if (!startDate || Number.isNaN(a) || Number.isNaN(b)) return mondayOf(iso)
  return addDays(startDate, Math.floor((b - a) / (7 * 86400000)) * 7)
}
/** Mon, Tue … of a date */
export const dayName = (iso: string) => DAY_NAMES[(new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7] ?? ''
/** The 7 day names of a report week, from its first day */
export const weekDays = (weekStart: string) => Array.from({ length: 7 }, (_, i) => dayName(addDays(weekStart, i)))

/** Week No. from commencement: the week starting on the start date is week 1 */
export function weekNo(startDate: string, weekStart: string): number | null {
  if (!startDate || !weekStart) return null
  const a = Date.parse(`${startDate}T00:00:00Z`)
  const b = Date.parse(`${weekStart}T00:00:00Z`)
  return Number.isNaN(a) || Number.isNaN(b) ? null : Math.floor((b - a) / (7 * 86400000)) + 1
}
const round = (n: number) => String(Math.round(n * 1000) / 1000)
const key = (a: string, b: string) => `${a.trim().toLowerCase()}|${b.trim().toLowerCase()}`
const isNil = (incident: string) => !incident.trim() || /^nil/i.test(incident.trim())
const MARK: Record<string, Mark> = { present: 'P', absent: 'A', leave: 'L', visited: 'V' }

/** Variance (actual − planned), '' when one is missing */
export function variance(planned: string, actual: string): string {
  if (!planned.trim() || !actual.trim()) return ''
  const v = Math.round((num(actual) - num(planned)) * 100) / 100
  return v > 0 ? `+${v}` : String(v)
}

/** Photos of the week's DPRs, to pick from */
export function dprPhotos(week: WeekDprs, project: PmcProject): WPhoto[] {
  return week.dprs.flatMap((r) => normalizeData(r.data, project).photos.filter((p) => p.file)
    .map((p) => ({ file: p.file, report_id: r.id, date: r.report_date, location: p.location, activity: p.activity })))
}

/**
 * What comes from the week's approved DPRs: header counts, team attendance, day by day conditions, work done,
 * manpower / machinery and materials. Typed parts (summary, percentages, milestones, QC, bills, issues, look-ahead) are kept;
 * Plan % / Actual % / Status of a work line stay with the same package and unit.
 */
export function fillFromDprs(cur: WprData, week: WeekDprs, project: PmcProject): WprData {
  const byDate = new Map(week.dprs.map((r) => [r.report_date, { ...r, d: normalizeData(r.data, project) }]))
  const dates = DAY_NAMES.map((_, i) => addDays(week.week_start, i))
  const list = dates.map((dt) => byDate.get(dt) ?? null)
  const found = list.filter((x): x is NonNullable<typeof x> => x !== null)

  const days: WDay[] = list.map((r) => {
    if (!r) return emptyDay()
    const d = r.d
    return {
      dpr_no: r.report_no, weather: d.weather.join(', '),
      temp: d.temp_min || d.temp_max ? `${d.temp_min || '–'} / ${d.temp_max || '–'}` : '',
      work: d.work_start || d.work_end ? `${d.work_start || '–'} – ${d.work_end || '–'}` : '',
      hours: workHours(d.work_start, d.work_end), safety: d.safety, incident: d.incident,
    }
  })

  // Team: every name in the week's DPRs, in the order PM, Senior SE, Site Engineers, Senior PM
  const order = [PROJECT_MANAGER, SENIOR_SE, SITE_ENGINEER, SENIOR_PM]
  const team: WTeam[] = []
  found.forEach((r) => {
    const i = dates.indexOf(r.report_date)
    r.d.team.forEach((t) => {
      if (!t.name.trim() && t.position !== PROJECT_MANAGER && t.position !== SENIOR_PM) return
      let line = team.find((x) => x.position === t.position && x.name === t.name)
      if (!line) { line = teamLine(t.position, t.name); team.push(line) }
      if (MARK[t.status]) line.days[i] = MARK[t.status]
      if (t.remarks.trim() && !line.remarks.includes(t.remarks.trim())) line.remarks = [line.remarks, t.remarks.trim()].filter(Boolean).join('; ')
    })
  })
  team.sort((a, b) => order.indexOf(a.position) - order.indexOf(b.position))
  const keptTeam = team.length ? team : cur.team

  // Work: one line per package and unit
  const work: WWork[] = []
  found.forEach((r) => r.d.work.forEach((w) => {
    if (!w.package.trim() && !w.activity.trim() && !w.qty.trim()) return
    let line = work.find((x) => key(x.package, x.unit) === key(w.package, w.unit))
    if (!line) {
      const was = cur.work.find((x) => key(x.package, x.unit) === key(w.package, w.unit))
      line = { ...emptyWork(), package: w.package.trim(), unit: w.unit.trim(), plan: was?.plan ?? '', actual: was?.actual ?? '', status: was?.status ?? '' }
      work.push(line)
    }
    const act = [w.activity.trim(), w.location.trim() ? `(${w.location.trim()})` : ''].filter(Boolean).join(' ')
    if (act && !line.done.split('; ').includes(act)) line.done = [line.done, act].filter(Boolean).join('; ')
    if (w.qty.trim()) line.qty = round(num(line.qty) + num(w.qty))
    if (w.status === 'delayed') line.status = 'delayed'
    else if (w.status === 'on_time' && !line.status) line.status = 'on_time'
  }))
  work.forEach((w) => { const c = week.cum.work[key(w.package, w.unit)]; if (c !== undefined) w.cum = round(c) })

  // Manpower columns of the week (all its DPRs'), men per column per day, machines per day
  const cols = orderCols([...new Set(found.flatMap((r) => r.d.man_cols))])
  const manCols = cols.length ? cols : cur.man_cols
  const man: WManDay[] = list.map((r) => {
    if (!r) return emptyMan(manCols.length)
    const d = r.d
    return {
      men: manCols.map((c) => { const k = d.man_cols.findIndex((x) => x.trim().toLowerCase() === c.trim().toLowerCase()); return k < 0 ? '' : total(d.manpower.map((m) => m.n[k] ?? '')) }),
      machines: MACHINES.map((name) => d.machinery.find((m) => m.name === name)?.nos ?? ''),
      hours: total(d.machinery.map((m) => m.hours)),
    }
  })
  const trades = MAN_CATEGORIES.map((cat) => total(found.flatMap((r) => r.d.manpower.find((m) => m.cat === cat)?.n ?? [])))

  // Materials: one line per material and unit
  const materials: WMaterial[] = []
  found.forEach((r) => r.d.materials.forEach((m) => {
    if (!m.material.trim()) return
    let line = materials.find((x) => key(x.material, x.unit) === key(m.material, m.unit))
    if (!line) {
      const was = cur.materials.find((x) => key(x.material, x.unit) === key(m.material, m.unit))
      line = { ...emptyMaterial(), material: m.material.trim(), unit: m.unit.trim(), balance: was?.balance ?? '' }
      materials.push(line)
    }
    if (m.qty.trim()) line.week = round(num(line.week) + num(m.qty))
    if (m.cond === 'rejected' && m.qty.trim()) line.rejected = round(num(line.rejected) + num(m.qty))
    if (!line.by && m.by) line.by = m.by
  }))
  materials.forEach((m) => { const c = week.cum.materials[key(m.material, m.unit)]; if (c !== undefined) m.cum = round(c) })

  const pad = <T>(l: T[], make: () => T) => { while (l.length < 2) l.push(make()); return l }
  const photos = cur.photos.some((p) => p.file) ? cur.photos : (() => {
    const all = dprPhotos(week, project).slice(0, 4)
    while (all.length < 4) all.push(emptyPhoto())
    return all
  })()
  const last = found[found.length - 1]
  return {
    ...cur,
    contractor: last?.d.contractor || cur.contractor,
    dpr_from: found[0]?.report_no ?? '', dpr_to: last?.report_no ?? '',
    days_worked: String(found.length),
    incidents: String(found.filter((r) => !isNil(r.d.incident)).length),
    team: keptTeam,
    spm_visits: String(keptTeam.filter((t) => t.position === SENIOR_PM).reduce((n, t) => n + t.days.filter((m) => m === 'V').length, 0) || ''),
    days, man_cols: manCols, man, trades,
    work: pad(work.length ? work : cur.work, emptyWork),
    materials: pad(materials.length ? materials : cur.materials, emptyMaterial),
    photos,
  }
}

/** Days present (P or V) of a team line */
export const daysPresent = (t: WTeam) => t.days.filter((m) => m === 'P' || m === 'V').length
/** Safety observations other than "All Safe" in the week */
export const observations = (days: WDay[]) => days.filter((d) => d.safety.trim() && !/^all safe/i.test(d.safety.trim())).length

type Body = { project_id?: number; week_start: string; data: WprData }
export const wprApi = {
  list: (projectId: number) => request<{ data: WprRow[] }>(`/pmc/projects/${projectId}/weekly`).then((r) => r.data),
  weekDprs: (projectId: number, weekStart: string) => request<{ data: WeekDprs }>(`/pmc/projects/${projectId}/week-dprs?week_start=${weekStart}`).then((r) => r.data),
  get: (id: number) => request<{ data: Wpr }>(`/pmc/weekly/${id}`).then((r) => r.data),
  create: (body: Body) => request<{ data: Wpr }>('/pmc/weekly', { method: 'POST', body: JSON.stringify(body) }).then((r) => r.data),
  update: (id: number, body: Body) => request<{ data: Wpr }>(`/pmc/weekly/${id}`, { method: 'PUT', body: JSON.stringify(body) }).then((r) => r.data),
  remove: (id: number) => request<{ message: string }>(`/pmc/weekly/${id}`, { method: 'DELETE' }),
  submit: (id: number) => request<{ data: Wpr }>(`/pmc/weekly/${id}/submit`, { method: 'POST' }).then((r) => r.data),
  approve: (id: number) => request<{ data: Wpr }>(`/pmc/weekly/${id}/approve`, { method: 'POST' }).then((r) => r.data),
  sendBack: (id: number, reason: string) => request<{ data: Wpr }>(`/pmc/weekly/${id}/send-back`, { method: 'POST', body: JSON.stringify({ reason }) }).then((r) => r.data),
}

/** Client portal: an approved weekly report with its project's header */
export interface ClientWpr extends Wpr { project: PmcProject }
export const clientWprApi = {
  get: (id: number) => request<{ data: ClientWpr }>(`/client/weekly/${id}`).then((r) => r.data),
}

/** Opened from a bell notice: the weekly report to show */
export const OPEN_WPR_KEY = 'open_pmc_wpr'
