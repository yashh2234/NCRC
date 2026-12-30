/**
 * PMC (below Tenders): PMC projects and their Daily Progress Reports (format NCS/PMC/F-01 Rev 0).
 * Types, the empty sheet, server calls and photos (made smaller and date-stamped in the browser).
 */
import type { DayPour } from './pmcPour'
import { BASE_URL, getToken, request } from './api'

export type ReportStatus = 'draft' | 'submitted' | 'approved' | 'returned'

export interface PmcProject {
  id: number
  short_name: string
  /** KLR: report numbers PMC/KLR/DPR/001, PMC/KLR/WPR/001, PMC/KLR/SCH/001, PMC/KLR/SPM/001 */
  code: string
  project: string
  client_name: string
  /** The contractor; new DPRs start with it */
  contractor_name: string
  pmc_name: string
  start_date: string
  site_hours: string
  agreement_ref: string
  /** The first of those who check the DPRs (shown as Project Manager) */
  project_manager_id: number | null
  project_manager: string
  /** Those who check the DPRs (one or more of the people assigned); none: an admin checks them */
  checker_ids: number[]
  checkers: string[]
  /** Everyone on the project, any job role (the one who checks the DPRs included) */
  assigned_ids: number[]
  assigned: string[]
  /** Senior Site Engineer (one of the people assigned): new DPRs start with them picked */
  senior_se_id: number | null
  senior_se: string
  client_rep: string
  work_packages: string[]
  is_active: boolean
  /** The site: checking in within the radius counts as at the office for the people assigned */
  site_lat: number | null
  site_lng: number | null
  site_radius: number
  site_link: string
  /** Manpower columns of its DPRs (Civil, Road, Others unless changed) */
  man_columns: string[]
  /** Client portal: client logins ticked for the project (job role Client) */
  client_user_ids: number[]
  /** Client portal: a Client login with one of these mobiles sees the project too (comma separated) */
  client_mobiles: string
  /** PMC months of the agreement and optional months (Monthly report: "PMC Month 2 of 3 (+2 optional)") */
  pmc_months?: number | null
  pmc_optional_months?: number | null
}
export type PmcProjectInput = Omit<PmcProject, 'id' | 'project_manager' | 'assigned' | 'checkers' | 'senior_se'>

/** `own`: a line added with "Add person" (its id): position and name are typed, not picked from the engineers */
export interface TeamRow { position: string; name: string; status: string; in: string; out: string; remarks: string; own?: string }
/**
 * `spec`: area / size / grade written after the unit, like the materials. `act`: the schedule activity (A2 …) the work is
 * for: its qty adds up into that activity's Qty Done in the Weekly Project Schedule
 */
export interface WorkRow { package: string; activity: string; location: string; qty: string; unit: string; spec: string; status: '' | 'on_time' | 'delayed'
  /** The schedule activity this line is for (its ID) and its % complete after today's work: the schedule's "Fill from DPRs" */
  act?: string; act_pct?: string }
/** One number per manpower column of the DPR (`man_cols`), in the same order */
/** `extra`: a row added in the DPR with its own name ("+ Add row"), after the standard ones */
export interface ManRow { cat: string; n: string[]; extra?: boolean }
export interface MachineRow { name: string; nos: string; hours: string; extra?: boolean }
/** `spec`: size / grade / area written after the unit (e.g. 12 mm, M25, 40 m²) */
export interface MaterialRow { material: string; challan: string; qty: string; unit: string; spec: string; by: '' | 'client' | 'contractor'; cond: '' | 'ok' | 'rejected'; remarks: string }
export interface PmcPhoto { file: string; location: string; activity: string }

export interface PmcData {
  /** Day No. typed over the one worked out from the start date; '' = from the start date */
  day_no: string
  weather: string[]
  /** The contractor on site (from the project, can be changed in the DPR) */
  contractor: string
  /** One of SAFETY_OPTIONS / INCIDENT_OPTIONS; '' in DPRs made before these were asked */
  safety: string
  incident: string
  /** Site work started / ended today ("HH:MM") */
  work_start: string
  work_end: string
  /** Temperature of the day, °C (from the site location) */
  temp_min: string
  temp_max: string
  /** Weather: site impact / remarks */
  weather_remarks: string
  team: TeamRow[]
  work: WorkRow[]
  /** The manpower columns this DPR was made with (from its project's list) */
  man_cols: string[]
  manpower: ManRow[]
  /** "Machinery on site" ticked: the machinery box is shown (hidden until then) */
  machinery_on: boolean
  machinery: MachineRow[]
  materials: MaterialRow[]
  photos: PmcPhoto[]
}

export interface PmcReportRow {
  /** Key of the public link (QR on the print); only once approved / final */
  public_token?: string | null
  id: number
  project_id: number
  report_no: string
  report_date: string
  day_no: number | null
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
  /** Comments under it (client portal) */
  comments_count?: number
}
/** A comment under an approved DPR: the client asks, the team answers */
export interface PmcComment { id: number; body: string; user_id: number; name: string; /** Written by a client login */ client: boolean; created_at: string | null }
export interface PmcReport extends PmcReportRow {
  data: PmcData
  comments?: PmcComment[]
  /** The signed pour cards of its date (from the server; shown in the DPR and on its print) */
  pours?: DayPour[]
}

export interface PmcStaff { id: number; name: string; /** Job role PMC */ pmc: boolean; /** Can open PMC (the page is ticked, or job role PMC) */ access: boolean }
export interface PmcClientLogin { id: number; name: string; phone: string }
export interface PmcIndex { projects: PmcProject[]; staff: PmcStaff[]; /** Users with job role Client */ clients: PmcClientLogin[]; me: { id: number; is_admin: boolean } }

export const WEATHER = ['Sunny', 'Cloudy', 'Rain', 'Hot / Dusty', 'Cold / Fog']
export const MAN_CATEGORIES = [
  'Engineer / Supervisor', 'Mason', 'Carpenter / Shuttering', 'Bar Bender / Fitter', 'Welder / Erector', 'Electrician / Plumber',
  'Machine Operator / Driver', 'Helper / Labour',
]
/** The columns that are always offered (ticked to show); more can be added by name */
export const MAN_COLUMNS = ['Civil', 'Road', 'PEB', 'Others']
/** DPRs made before Civil and Road were separate (19 Dec 2026) keep this one column */
export const CIVIL_ROAD = 'Civil & Road'
/** A new project's DPR: PEB not ticked */
export const DEFAULT_MAN_COLUMNS = ['Civil', 'Road', 'Others']
export const MAX_MAN_COLUMNS = 6
const colKey = (c: string) => c.trim().toLowerCase()
export const isFixedCol = (c: string) => MAN_COLUMNS.some((m) => colKey(m) === colKey(c))
/** Civil & Road (older DPRs), Civil, Road, PEB, Others (those shown) in that order, then the added ones as added; no repeats, at most 6 */
export function orderCols(list: string[]): string[] {
  const fixed = [CIVIL_ROAD, ...MAN_COLUMNS].filter((m) => list.some((x) => colKey(x) === colKey(m)))
  const added: string[] = []
  for (const c of list.map((x) => x.trim()).filter(Boolean)) {
    if (!isFixedCol(c) && colKey(c) !== colKey(CIVIL_ROAD) && !added.some((a) => colKey(a) === colKey(c))) added.push(c)
  }
  return [...fixed, ...added].slice(0, MAX_MAN_COLUMNS)
}
/** The columns a project's new DPR shows: those its last DPR showed */
export const manColumns = (project: Pick<PmcProject, 'man_columns'>) => {
  const shown = orderCols((project.man_columns ?? []).flatMap((c) => (colKey(c) === colKey(CIVIL_ROAD) ? ['Civil', 'Road'] : [c])))
  return shown.length ? shown : DEFAULT_MAN_COLUMNS
}
/** Safety observation of the day; the first is the default */
export const SAFETY_OPTIONS = ['All Safe / No Issues', 'PPE / Housekeeping Issue – Fixed', 'Unsafe Condition / Act – Fixed', 'Open Issue – Action Pending']
/** Incident log of the day; the first is the default */
export const INCIDENT_OPTIONS = ['Nil (Zero Incident)', 'Near Miss', 'First Aid Case', 'Medical / Lost Time Injury', 'Equipment / Property Damage']
/** Hours between site work started and ended, e.g. "8 h 30 min"; '' when either is missing */
export function workHours(start: string, end: string): string {
  const m = (t: string) => { const [h, mi] = t.split(':').map(Number); return Number.isFinite(h) && Number.isFinite(mi) ? h * 60 + mi : null }
  const a = m(start)
  const b = m(end)
  if (a === null || b === null) return ''
  const mins = (b - a + 1440) % 1440
  return mins ? `${Math.floor(mins / 60)} h${mins % 60 ? ` ${mins % 60} min` : ''}` : ''
}
export const MACHINES = ['JCB / Excavator', 'Hydra / Crane', 'Transit Mixer', 'Concrete Mixer', 'Vibrator / Needle', 'Roller / Compactor', 'Tractor / Dumper', 'Water Tanker']
export const STATUS_LABEL: Record<ReportStatus, { label: string; color: string; background: string }> = {
  draft: { label: 'Draft', color: '#475569', background: '#f1f5f9' },
  submitted: { label: 'To check', color: '#b45309', background: '#fef3c7' },
  approved: { label: 'Approved', color: '#047857', background: '#d1fae5' },
  returned: { label: 'Sent back', color: '#b91c1c', background: '#fee2e2' },
}

export const FOOTER_LINE = 'Namotech Consultancy, Jaipur • +91 9549519222 • info@namotech.in • www.namotech.in'
export const FORMAT_NO = 'Format NCS/PMC/F-01 Rev 0'

/** The work packages a new project starts with */
export const WORK_PACKAGES = [
  'Site Clearing, Levelling & Earthwork',
  'Excavation & Foundation Preparation',
  'Reinforcement & Shuttering Work',
  'RCC & Concrete Works',
  'Backfilling & Soil Compaction',
  'PEB Foundation & Anchor Bolt Installation',
  'Industrial Flooring & Pavement Works',
  'Road & Drainage Works',
  'Heavy Machinery & Equipment Foundations',
  'Building & Ancillary Civil Works',
  'Material Inspection & Approval',
  'Quality Control & Field Testing',
  'MEP & Electrical Works',
  'Safety, Housekeeping & Site Compliance',
  'Rectification & Rework Activities',
]

export const emptyWork = (): WorkRow => ({ package: '', activity: '', location: '', qty: '', unit: '', spec: '', status: '' })
export const emptyMaterial = (): MaterialRow => ({ material: '', challan: '', qty: '', unit: '', spec: '', by: '', cond: '', remarks: '' })
export const emptyPhoto = (): PmcPhoto => ({ file: '', location: '', activity: '' })
export const isBlankWork = (w: WorkRow) => ![w.package, w.activity, w.location, w.qty, w.unit, w.spec, w.status].some((v) => v.trim())

export const PROJECT_MANAGER = 'Project Manager'
export const SITE_ENGINEER = 'Site Engineer'
/** One of the day's engineers, picked on its own; their line comes first after the Project Manager */
export const SENIOR_SE = 'Senior Site Engineer'
export const SENIOR_PM = 'Senior Project Manager'
export const teamRow = (position: string, name: string): TeamRow => ({ position, name, status: '', in: '', out: '', remarks: '' })

export function emptyData(project: PmcProject): PmcData {
  return {
    day_no: '',
    weather: [],
    contractor: project.contractor_name ?? '',
    safety: SAFETY_OPTIONS[0],
    incident: INCIDENT_OPTIONS[0],
    work_start: '',
    work_end: '',
    temp_min: '',
    temp_max: '',
    weather_remarks: '',
    team: [
      teamRow(PROJECT_MANAGER, project.project_manager),
      // The project's Senior Site Engineer first, then the others assigned: one attendance line each
      ...(project.senior_se && project.senior_se !== project.project_manager ? [teamRow(SENIOR_SE, project.senior_se)] : []),
      ...project.assigned.filter((name) => name !== project.project_manager && name !== project.senior_se).map((name) => teamRow(SITE_ENGINEER, name)),
      teamRow(SENIOR_PM, ''),
    ],
    work: [],
    man_cols: [...manColumns(project)],
    manpower: MAN_CATEGORIES.map((cat) => ({ cat, n: manColumns(project).map(() => '') })),
    machinery_on: false,
    machinery: MACHINES.map((name) => ({ name, nos: '', hours: '' })),
    materials: [],
    photos: [emptyPhoto(), emptyPhoto(), emptyPhoto(), emptyPhoto()],
  }
}

const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : [])
const pad = <T>(list: T[], n: number, make: () => T) => [...list, ...Array.from({ length: Math.max(0, n - list.length) }, make)]

/** A saved sheet made whole again (missing lines filled), so older or partial data still opens */
/** The server saves empty boxes as null (Laravel's ConvertEmptyStringsToNull): they come back as '' */
const noNulls = (v: unknown): unknown => {
  if (v === null || v === undefined) return ''
  if (Array.isArray(v)) return v.map(noNulls)
  if (typeof v === 'object') return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, noNulls(x)]))
  return v
}

type LegacyMan = { civil?: string; peb?: string; others?: string }

/** The manpower of one DPR moved onto other columns (by column name), e.g. "Copy from the last DPR" */
export function manpowerFor(from: Pick<PmcData, 'man_cols' | 'manpower'>, cols: string[]): ManRow[] {
  const key = (c: string) => c.trim().toLowerCase()
  const at = (c: string) => from.man_cols.findIndex((x) => key(x) === key(c))
  // From a DPR with one Civil & Road column to separate ones: its numbers go under Civil
  const whole = cols.some((c) => key(c) === key(CIVIL_ROAD)) ? -1 : at(CIVIL_ROAD)
  const moved = (row: ManRow | undefined) => cols.map((c) => { const i = at(c) >= 0 ? at(c) : key(c) === 'civil' ? whole : -1; return i >= 0 ? row?.n[i] ?? '' : '' })
  return [
    ...MAN_CATEGORIES.map((cat) => ({ cat, n: moved(from.manpower.find((m) => m.cat === cat)) })),
    // Rows added in the DPR ("+ Add row") come along
    ...from.manpower.filter(isExtraMan).map((m) => ({ cat: m.cat, n: moved(m), extra: true })),
  ]
}

/** A manpower row added in the DPR ("+ Add row"), not one of MAN_CATEGORIES */
export const isExtraMan = (m: ManRow) => Boolean(m.extra) || !MAN_CATEGORIES.includes(m.cat)
/** A machine added in the DPR ("+ Add row"), not one of MACHINES */
export const isExtraMachine = (m: MachineRow) => Boolean(m.extra) || !MACHINES.includes(m.name)

export function normalizeData(raw: Partial<PmcData> | null | undefined, project: PmcProject): PmcData {
  const base = emptyData(project)
  const d = (raw && typeof raw === 'object' ? noNulls(raw) : {}) as Partial<PmcData>
  const team = arr<TeamRow>(d.team).map((t) => ({ ...teamRow('', ''), ...t }))
  const machinery = base.machinery.map((b) => {
    const m = arr<Partial<MachineRow>>(d.machinery).find((x) => x.name === b.name)
    return { name: b.name, nos: String(m?.nos ?? ''), hours: String(m?.hours ?? '') }
  })
  // Machines added in the DPR ("+ Add row"): kept after the standard ones
  machinery.push(...arr<Partial<MachineRow>>(d.machinery)
    .filter((x) => x && typeof x === 'object' && (x.extra || !MACHINES.includes(String(x.name ?? ''))))
    .map((x) => ({ name: String(x.name ?? ''), nos: String(x.nos ?? ''), hours: String(x.hours ?? ''), extra: true }))
    .filter((x) => x.name.trim() || x.nos.trim() || x.hours.trim()))
  const savedCols = arr<string>(d.man_cols).map(String).filter(Boolean)
  const legacy = !savedCols.length && arr<LegacyMan>(d.manpower).some((m) => m && typeof m === 'object' && 'civil' in m)
  const picked = savedCols.length ? savedCols : legacy ? [CIVIL_ROAD, 'PEB', 'Others'] : base.man_cols
  // The fixed ones in their order (those shown), then the added ones
  const ordered = orderCols(picked)
  const cols = ordered.length ? ordered : DEFAULT_MAN_COLUMNS
  const filled = (t: TeamRow) => [t.name, t.status, t.in, t.out, t.remarks].some((v) => v.trim())
  // Before 10 Dec 2026 every DPR had all the project's packages (with `other`): the ones without any work are left out
  const work = arr<WorkRow & { other?: boolean }>(d.work)
    .filter((w) => w.other === undefined || w.activity || w.location || w.qty || w.unit || w.status || (w.other && w.package))
    .map((w): WorkRow => ({ package: w.package, activity: w.activity, location: w.location, qty: w.qty, unit: w.unit, spec: w.spec ?? '', status: w.status, act: String(w.act ?? ''), act_pct: String(w.act_pct ?? '') }))
  return {
    day_no: /^\d{1,5}$/.test(String(d.day_no ?? '').trim()) ? String(d.day_no).trim() : '',
    weather: arr<string>(d.weather).filter((w) => WEATHER.includes(w)),
    contractor: String(d.contractor ?? base.contractor),
    safety: SAFETY_OPTIONS.includes(String(d.safety ?? '')) ? String(d.safety) : '',
    incident: INCIDENT_OPTIONS.includes(String(d.incident ?? '')) ? String(d.incident) : '',
    work_start: String(d.work_start ?? ''),
    work_end: String(d.work_end ?? ''),
    temp_min: String(d.temp_min ?? ''),
    temp_max: String(d.temp_max ?? ''),
    weather_remarks: String(d.weather_remarks ?? ''),
    // Saved lines as they are (any line can be removed, more added); picked engineers without anything written are left out
    team: Array.isArray(d.team) ? team.filter((t) => t.own || (t.position !== SENIOR_SE && t.position !== SITE_ENGINEER) || filled(t)) : base.team,
    work: work.length ? work : base.work,
    man_cols: cols,
    manpower: [
      ...MAN_CATEGORIES.map((cat) => {
        const m = arr<ManRow & LegacyMan>(d.manpower).find((x) => x.cat === cat && !x.extra)
        // Before 11 Dec 2026 the three columns were fixed: civil, peb, others
        const n = Array.isArray(m?.n) ? m.n.map(String) : legacy ? [m?.civil ?? '', m?.peb ?? '', m?.others ?? ''] : []
        // Numbers are kept in the order of the columns they were saved with: matched by name
        return { cat, n: cols.map((c) => n[picked.findIndex((x) => x.trim().toLowerCase() === c.toLowerCase())] ?? '') }
      }),
      // Rows added in the DPR ("+ Add row")
      ...arr<ManRow>(d.manpower).filter((x) => x && typeof x === 'object' && Array.isArray(x.n) && (x.extra || !MAN_CATEGORIES.includes(String(x.cat ?? ''))))
        .map((x) => ({ cat: String(x.cat ?? ''), n: cols.map((c) => String(x.n[picked.findIndex((p) => p.trim().toLowerCase() === c.toLowerCase())] ?? '')), extra: true }))
        .filter((x) => x.cat.trim() || x.n.some((v) => v.trim())),
    ],
    // A DPR with any machine written in shows the box ticked
    machinery_on: d.machinery_on === true || machinery.some((m) => m.nos.trim() || m.hours.trim()),
    machinery,
    materials: arr<MaterialRow>(d.materials).filter((m) => m && typeof m === 'object').map((m) => ({ ...emptyMaterial(), ...m })),
    photos: pad(arr<PmcPhoto>(d.photos).map((x) => ({ ...emptyPhoto(), ...x })), 4, emptyPhoto),
  }
}

/** Day No. from commencement: the start date is day 1 */
export function dayNo(startDate: string, reportDate: string): number | null {
  const a = Date.parse(`${startDate}T00:00:00Z`)
  const b = Date.parse(`${reportDate}T00:00:00Z`)
  return Number.isNaN(a) || Number.isNaN(b) ? null : Math.round((b - a) / 86400000) + 1
}

export const num = (v: string): number => {
  const n = Number(String(v).replace(/,/g, '').trim())
  return Number.isFinite(n) ? n : 0
}
/** A column total, blank when nothing is written in it */
export const total = (values: string[]): string => (values.some((v) => v.trim()) ? String(Math.round(values.reduce((t, v) => t + num(v), 0) * 100) / 100) : '')

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** "2026-12-11" → "11 Dec 2026" (the report lists) */
export const longDate = (iso: string | null | undefined) => {
  const m = (iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/)
  return m ? `${m[3]} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : iso || '-'
}

export const dmy = (iso: string) => {
  const m = (iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso || ''
}
/** Opened from a bell notice or the PMC dashboard: the report to show */
export const OPEN_PMC_KEY = 'open_pmc_report'
/** From the PMC dashboard: the project to start today's DPR for */
export const NEW_PMC_KEY = 'new_pmc_report'

/** The dashboard of job role PMC */
export interface PmcHomeData {
  date: string
  projects: Array<{ id: number; short_name: string; role: string; report: Pick<PmcReportRow, 'id' | 'report_no' | 'status'> | null }>
  /** Sent back to me, or waiting for my approval */
  waiting: Array<Pick<PmcReportRow, 'id' | 'report_no' | 'report_date' | 'status' | 'return_reason' | 'submitted_by_name'> & { project: string }>
}

export const todayIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// ---------------------------------------------------------------- photos

/**
 * A site photo made at most 1600 px on its longer side, with the date and time it was taken written in the corner
 * (the format asks for date-stamped photos). The file's time is used; for a camera photo that is when it was taken.
 */
export async function stampPhoto(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) return file
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const t = new Date(file.lastModified || Date.now())
    const stamp = `${String(t.getDate()).padStart(2, '0')}/${String(t.getMonth() + 1).padStart(2, '0')}/${t.getFullYear()} ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`
    const size = Math.max(14, Math.round(canvas.width / 32))
    ctx.font = `bold ${size}px system-ui, sans-serif`
    ctx.textAlign = 'right'
    ctx.textBaseline = 'bottom'
    ctx.lineWidth = Math.max(2, size / 6)
    ctx.strokeStyle = 'rgba(0,0,0,0.85)'
    ctx.fillStyle = '#ffb000'
    ctx.strokeText(stamp, canvas.width - size * 0.6, canvas.height - size * 0.5)
    ctx.fillText(stamp, canvas.width - size * 0.6, canvas.height - size * 0.5)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85))
    return blob ?? file
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Client portal: photos come from the client's own address (approved DPRs of their projects only) */
let clientPhotos = false
export const setClientPhotoSource = () => { clientPhotos = true }
/** Public report page (reports.namotech.in, from the QR): photos through the report's public link, on that domain (never the software's) */
let publicPhotos: { kind: 'd' | 'w' | 'v' | 's' | 'm' | 'p'; token: string } | null = null
export const setPublicPhotoSource = (kind: 'd' | 'w' | 'v' | 's' | 'm' | 'p', token: string) => { publicPhotos = { kind, token } }
const publicPhotoUrl = (file: string, reportId: number | null) => publicPhotos
  ? `/api/public/pmc/${publicPhotos.kind}/${publicPhotos.token}/files/${encodeURIComponent(file)}${reportId && publicPhotos.kind === 'w' ? `?report=${reportId}` : ''}`
  : ''

/** Photos are fetched 3 at a time: each is a PHP process on the shared server (docs/SERVER-LIMITS.md) */
let running = 0
const waiting: Array<() => void> = []
async function fetchPhoto(url: string, headers: Record<string, string>): Promise<Blob> {
  if (running >= 3) await new Promise<void>((go) => waiting.push(go))
  running++
  try {
    const r = await fetch(url, { headers })
    if (!r.ok) throw new Error('The photo could not be loaded')
    return await r.blob()
  } finally {
    running--
    waiting.shift()?.()
  }
}

/** Photos are private: fetched with the login, kept in memory while the page is open */
const blobCache = new Map<string, Promise<Blob>>()
export function photoBlob(file: string, reportId: number | null): Promise<Blob> {
  const key = `${reportId ?? 'new'}/${file}`
  let p = blobCache.get(key)
  if (!p) {
    const token = getToken()
    const url = publicPhotoUrl(file, reportId) || (clientPhotos && reportId
      ? `${BASE_URL}/client/reports/${reportId}/files/${encodeURIComponent(file)}`
      : `${BASE_URL}/pmc/files/${encodeURIComponent(file)}${reportId ? `?report=${reportId}` : ''}`)
    p = fetchPhoto(url, token && !publicPhotos ? { Authorization: `Bearer ${token}` } : {})
    p.catch(() => blobCache.delete(key))
    blobCache.set(key, p)
  }
  return p
}

/** A photo of a Senior PM Site Visit Report (`visitId` null: not saved yet), kept in memory like the DPRs' */
export function visitPhotoBlob(file: string, visitId: number | null): Promise<Blob> {
  const key = `visit-${visitId ?? 'new'}/${file}`
  let p = blobCache.get(key)
  if (!p) {
    const token = getToken()
    const name = encodeURIComponent(file)
    const url = publicPhotoUrl(file, visitId) || (!visitId ? `${BASE_URL}/pmc/files/${name}` : `${BASE_URL}/${clientPhotos ? 'client' : 'pmc'}/visits/${visitId}/files/${name}`)
    p = fetchPhoto(url, token && !publicPhotos ? { Authorization: `Bearer ${token}` } : {})
    p.catch(() => blobCache.delete(key))
    blobCache.set(key, p)
  }
  return p
}

export const blobToDataUrl = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(String(reader.result))
  reader.onerror = () => reject(new Error('The photo could not be read'))
  reader.readAsDataURL(blob)
})

/** Coordinates read from a Google Maps link, or "lat, lng" typed; null when none are in it (a short link: ask the server) */
export function coordsIn(text: string): { lat: number; lng: number } | null {
  let t = text
  try { t = decodeURIComponent(text) } catch { /* keep as typed */ }
  const n = '(-?\\d{1,3}\\.\\d+)'
  const patterns = [`!3d${n}!4d${n}`, `[?&](?:q|query|ll|center|destination|daddr)=(?:loc:)?\\s*${n}\\s*,\\s*\\+?${n}`, `@${n},${n}`, `/(?:search|place|dir)/${n},\\s*\\+?${n}`, `^\\s*${n}\\s*,\\s*${n}\\s*$`]
  for (const p of patterns) {
    const m = new RegExp(p).exec(t)
    if (m && Math.abs(+m[1]) <= 90 && Math.abs(+m[2]) <= 180) return { lat: Math.round(+m[1] * 1e7) / 1e7, lng: Math.round(+m[2] * 1e7) / 1e7 }
  }
  return null
}

/** A day of the Materials report: materials received, and the work done today (its qty + unit is the usage) */
export type WorkDoneRow = Pick<WorkRow, 'package' | 'activity' | 'location' | 'qty' | 'unit' | 'spec' | 'status'>
export interface MaterialDay { report_no: string; report_date: string; materials: MaterialRow[]; work: WorkDoneRow[] }

// ---------------------------------------------------------------- server

type ReportBody = { project_id?: number; report_date: string; data: PmcData }

export const pmcApi = {
  home: () => request<{ data: PmcHomeData }>('/pmc/home').then((r) => r.data),
  index: () => request<{ data: PmcIndex }>('/pmc').then((r) => r.data),
  saveProject: (p: PmcProjectInput, id?: number) =>
    request<{ data: PmcProject }>(id ? `/pmc/projects/${id}` : '/pmc/projects', { method: id ? 'PUT' : 'POST', body: JSON.stringify(p) }).then((r) => r.data),
  /** The project's people who checked in on a day, with their first check in (HH:MM) */
  present: (projectId: number, date: string) =>
    request<{ data: Array<{ user_id: number; in: string }> }>(`/pmc/projects/${projectId}/present?date=${date}`).then((r) => r.data),
  /** Materials received and work done, day by day, from the approved DPRs between two dates */
  materials: (projectId: number, from: string, to: string) =>
    request<{ data: MaterialDay[] }>(`/pmc/projects/${projectId}/materials?from=${from}&to=${to}`).then((r) => r.data),
  /** The coordinates in a Google Maps link (a short share link is followed on the server) */
  geoLink: (url: string) => request<{ data: { lat: number; lng: number } }>('/pmc/geo-link', { method: 'POST', body: JSON.stringify({ url }) }).then((r) => r.data),
  deleteProject: (id: number) => request<{ message: string }>(`/pmc/projects/${id}`, { method: 'DELETE' }),
  reports: (projectId: number) => request<{ data: PmcReportRow[] }>(`/pmc/projects/${projectId}/reports`).then((r) => r.data),
  get: (id: number) => request<{ data: PmcReport }>(`/pmc/reports/${id}`).then((r) => r.data),
  create: (body: ReportBody) => request<{ data: PmcReport }>('/pmc/reports', { method: 'POST', body: JSON.stringify(body) }).then((r) => r.data),
  update: (id: number, body: ReportBody) => request<{ data: PmcReport }>(`/pmc/reports/${id}`, { method: 'PUT', body: JSON.stringify(body) }).then((r) => r.data),
  remove: (id: number) => request<{ message: string }>(`/pmc/reports/${id}`, { method: 'DELETE' }),
  submit: (id: number) => request<{ data: PmcReport }>(`/pmc/reports/${id}/submit`, { method: 'POST' }).then((r) => r.data),
  approve: (id: number) => request<{ data: PmcReport }>(`/pmc/reports/${id}/approve`, { method: 'POST' }).then((r) => r.data),
  /** Approved → To check again, with a reason (the preparer is told; the client stops seeing it) */
  unapprove: (id: number, reason: string) =>
    request<{ data: PmcReport }>(`/pmc/reports/${id}/unapprove`, { method: 'POST', body: JSON.stringify({ reason }) }).then((r) => r.data),
  /** The team answers the client under an approved DPR */
  comment: (id: number, body: string) =>
    request<{ data: PmcReport }>(`/pmc/reports/${id}/comments`, { method: 'POST', body: JSON.stringify({ body }) }).then((r) => r.data),
  sendBack: (id: number, reason: string) =>
    request<{ data: PmcReport }>(`/pmc/reports/${id}/send-back`, { method: 'POST', body: JSON.stringify({ reason }) }).then((r) => r.data),
  async upload(blob: Blob, reportId: number | null): Promise<string> {
    const body = new FormData()
    body.append('file', blob, 'photo.jpg')
    if (reportId) body.append('report_id', String(reportId))
    const token = getToken()
    const response = await fetch(`${BASE_URL}/pmc/files`, {
      method: 'POST', headers: { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body,
    })
    const json = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(json?.message || 'The photo could not be uploaded')
    return String(json.data.file)
  },
}

// ---------------------------------------------------------------- client portal

export interface ClientReportRow { id: number; report_no: string; report_date: string; approved_at: string | null; comments_count: number }
export interface ClientProject {
  id: number; short_name: string; project: string; client_name: string; start_date: string; project_manager: string; is_active: boolean
  /** Approved DPRs, newest first */
  reports: ClientReportRow[]
  /** Approved Weekly Progress Reports, newest week first */
  weekly?: Array<{ id: number; report_no: string; week_start: string; week_end: string; approved_at: string | null }>
  /** Final Senior PM Site Visit Reports, newest first */
  visits?: Array<{ id: number; report_no: string; visit_date: string; finalised_at: string | null }>
  /** Approved project schedule updates, newest first */
  schedules?: Array<{ id: number; report_no: string; data_date: string; planned_pct: number | null; actual_pct: number | null; approved_at: string | null }>
  /** Approved Monthly Progress Reports, newest month first */
  monthly?: Array<{ id: number; report_no: string; month_no: number; period_start: string; period_end: string; approved_at: string | null }>
  /** Concrete pour cards approved to pour, poured or closed, newest pour first */
  pours?: Array<DayPour & { pour_date: string }>
}
export interface ClientHome { name: string; projects: ClientProject[] }
export interface ClientPhoto { report_id: number; report_no: string; report_date: string; file: string; location: string; activity: string }
/** An approved DPR as the client sees it, with its project's header */
export interface ClientReport extends PmcReport { project: PmcProject }

export const clientApi = {
  home: () => request<{ data: ClientHome }>('/client/home').then((r) => r.data),
  get: (id: number) => request<{ data: ClientReport }>(`/client/reports/${id}`).then((r) => r.data),
  /** Photos tab: the site photos of the project's latest approved DPRs */
  photos: (projectId: number) => request<{ data: ClientPhoto[] }>(`/client/projects/${projectId}/photos`).then((r) => r.data),
  /** Materials report: materials received and work done, day by day, from the project's approved DPRs */
  materials: (projectId: number, from: string, to: string) =>
    request<{ data: MaterialDay[] }>(`/client/projects/${projectId}/materials?from=${from}&to=${to}`).then((r) => r.data),
  comment: (id: number, body: string) =>
    request<{ data: ClientReport }>(`/client/reports/${id}/comments`, { method: 'POST', body: JSON.stringify({ body }) }).then((r) => r.data),
}
