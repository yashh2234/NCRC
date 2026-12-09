/**
 * PMC (below Tenders): PMC projects and their Daily Progress Reports (format NCS/PMC/F-01 Rev 0).
 * Types, the empty sheet, server calls and photos (made smaller and date-stamped in the browser).
 */
import { BASE_URL, getToken, request } from './api'

export type Tri = '' | 'yes' | 'no' | 'na'
export type ReportStatus = 'draft' | 'submitted' | 'approved' | 'returned'

export interface PmcProject {
  id: number
  short_name: string
  project: string
  client_name: string
  pmc_name: string
  start_date: string
  site_hours: string
  agreement_ref: string
  project_manager_id: number | null
  site_engineer_id: number | null
  senior_pm_id: number | null
  project_manager: string
  site_engineer: string
  senior_pm: string
  client_rep: string
  work_packages: string[]
  is_active: boolean
}
export type PmcProjectInput = Omit<PmcProject, 'id' | 'project_manager' | 'site_engineer' | 'senior_pm'>

export interface TeamRow { position: string; name: string; status: string; in: string; out: string; remarks: string }
export interface WorkRow { package: string; other?: boolean; activity: string; location: string; qty: string; unit: string; status: '' | 'on_time' | 'delayed' }
export interface ManRow { cat: string; civil: string; peb: string; others: string }
export interface MachineRow { name: string; nos: string; hours: string }
export interface MaterialRow { material: string; challan: string; qty: string; unit: string; by: '' | 'client' | 'contractor'; cond: '' | 'ok' | 'rejected' }
export interface CheckRow { item: string; status: Tri; extra: string }
export interface IssueRow { issue: string; impact: string[]; by: string; needed: string }
export interface PlanRow { activity: string; location: string; contractor: string; insp: '' | 'yes' | 'no' }
export interface PmcPhoto { file: string; location: string; activity: string }

export interface PmcData {
  weather: string[]
  stopped: '' | 'no' | 'yes'
  stopped_hours: string
  team: TeamRow[]
  work: WorkRow[]
  manpower: ManRow[]
  machinery: MachineRow[]
  materials: MaterialRow[]
  quality: CheckRow[]
  quality_remarks: string
  safety: CheckRow[]
  safety_remarks: string
  issues: IssueRow[]
  plan: PlanRow[]
  photos: PmcPhoto[]
}

export interface PmcReportRow {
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
}
export interface PmcReport extends PmcReportRow { data: PmcData }

export interface PmcStaff { id: number; name: string }
export interface PmcIndex { projects: PmcProject[]; staff: PmcStaff[]; me: { id: number; is_admin: boolean } }

export const WEATHER = ['Sunny', 'Cloudy', 'Rain', 'Hot / Dusty', 'Cold / Fog']
export const MAN_CATEGORIES = [
  'Engineer / Supervisor', 'Mason', 'Carpenter / Shuttering', 'Bar Bender / Fitter', 'Welder / Erector', 'Electrician / Plumber',
  'Machine Operator / Driver', 'Helper / Labour',
]
export const MACHINES = ['JCB / Excavator', 'Hydra / Crane', 'Transit Mixer', 'Concrete Mixer', 'Vibrator / Needle', 'Roller / Compactor', 'Tractor / Dumper', 'Water Tanker']
/** extra: what the line asks for besides the tick (cube sets, NCR number) */
export const QUALITY_ITEMS: Array<{ item: string; extra?: string }> = [
  { item: 'Latest approved drawings used' },
  { item: 'Inspection done before concreting (pour card signed)' },
  { item: 'Concrete cubes cast', extra: 'Sets' },
  { item: 'Curing done on previous pours' },
  { item: 'Material test done today' },
  { item: 'NCR raised today', extra: 'No.' },
]
export const SAFETY_ITEMS = [
  'Helmets, shoes & jackets worn', 'Excavations / pits barricaded', 'Lifting work safe (hydra / crane)', 'Electrical connections safe',
  'Housekeeping & access clear', 'Any accident / near miss today',
]
export const IMPACTS = ['Time', 'Cost', 'Quality']
export const STATUS_LABEL: Record<ReportStatus, { label: string; color: string; background: string }> = {
  draft: { label: 'Draft', color: '#475569', background: '#f1f5f9' },
  submitted: { label: 'To check', color: '#b45309', background: '#fef3c7' },
  approved: { label: 'Approved', color: '#047857', background: '#d1fae5' },
  returned: { label: 'Sent back', color: '#b91c1c', background: '#fee2e2' },
}

export const FOOTER_LINE = 'Namotech Consultancy, Jaipur • +91 9549519222 • info@namotech.in • www.namotech.in'
export const FORMAT_NO = 'Format NCS/PMC/F-01 Rev 0'

const emptyWork = (pkg: string, other = false): WorkRow => ({ package: pkg, other, activity: '', location: '', qty: '', unit: '', status: '' })
export const emptyMaterial = (): MaterialRow => ({ material: '', challan: '', qty: '', unit: '', by: '', cond: '' })
export const emptyIssue = (): IssueRow => ({ issue: '', impact: [], by: '', needed: '' })
export const emptyPlan = (): PlanRow => ({ activity: '', location: '', contractor: '', insp: '' })
export const emptyPhoto = (): PmcPhoto => ({ file: '', location: '', activity: '' })
export const otherWork = () => emptyWork('', true)

export function emptyData(project: PmcProject): PmcData {
  return {
    weather: [],
    stopped: '',
    stopped_hours: '',
    team: [
      { position: 'Project Manager', name: project.project_manager, status: '', in: '', out: '', remarks: '' },
      { position: 'Site Engineer', name: project.site_engineer, status: '', in: '', out: '', remarks: '' },
      { position: 'Senior Project Manager', name: project.senior_pm, status: '', in: '', out: '', remarks: '' },
    ],
    work: [...project.work_packages.map((p) => emptyWork(p)), emptyWork('', true)],
    manpower: MAN_CATEGORIES.map((cat) => ({ cat, civil: '', peb: '', others: '' })),
    machinery: MACHINES.map((name) => ({ name, nos: '', hours: '' })),
    materials: [emptyMaterial(), emptyMaterial(), emptyMaterial(), emptyMaterial()],
    quality: QUALITY_ITEMS.map((q) => ({ item: q.item, status: '', extra: '' })),
    quality_remarks: '',
    safety: SAFETY_ITEMS.map((item) => ({ item, status: '', extra: '' })),
    safety_remarks: '',
    issues: [emptyIssue(), emptyIssue(), emptyIssue()],
    plan: [emptyPlan(), emptyPlan(), emptyPlan()],
    photos: [emptyPhoto(), emptyPhoto(), emptyPhoto(), emptyPhoto()],
  }
}

const str = (v: unknown) => (typeof v === 'string' ? v : v === null || v === undefined ? '' : String(v))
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

export function normalizeData(raw: Partial<PmcData> | null | undefined, project: PmcProject): PmcData {
  const base = emptyData(project)
  const d = (raw && typeof raw === 'object' ? noNulls(raw) : {}) as Partial<PmcData>
  const team = arr<TeamRow>(d.team)
  return {
    weather: arr<string>(d.weather).filter((w) => WEATHER.includes(w)),
    stopped: d.stopped === 'yes' || d.stopped === 'no' ? d.stopped : '',
    stopped_hours: str(d.stopped_hours),
    team: base.team.map((b, i) => ({ ...b, ...(team[i] ?? {}), position: b.position })),
    work: arr<WorkRow>(d.work).length ? arr<WorkRow>(d.work).map((w) => ({ ...emptyWork(''), ...w })) : base.work,
    manpower: base.manpower.map((b) => ({ ...b, ...(arr<ManRow>(d.manpower).find((m) => m.cat === b.cat) ?? {}) })),
    machinery: base.machinery.map((b) => ({ ...b, ...(arr<MachineRow>(d.machinery).find((m) => m.name === b.name) ?? {}) })),
    materials: pad(arr<MaterialRow>(d.materials).map((m) => ({ ...emptyMaterial(), ...m })), 4, emptyMaterial),
    quality: base.quality.map((b, i) => ({ ...b, ...(arr<CheckRow>(d.quality)[i] ?? {}), item: b.item })),
    quality_remarks: str(d.quality_remarks),
    safety: base.safety.map((b, i) => ({ ...b, ...(arr<CheckRow>(d.safety)[i] ?? {}), item: b.item })),
    safety_remarks: str(d.safety_remarks),
    issues: pad(arr<IssueRow>(d.issues).map((x) => ({ ...emptyIssue(), ...x, impact: arr<string>(x.impact) })), 3, emptyIssue),
    plan: pad(arr<PlanRow>(d.plan).map((x) => ({ ...emptyPlan(), ...x })), 3, emptyPlan),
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

export const dmy = (iso: string) => {
  const m = (iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso || ''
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

/** Photos are private: fetched with the login, kept in memory while the page is open */
const blobCache = new Map<string, Promise<Blob>>()
export function photoBlob(file: string, reportId: number | null): Promise<Blob> {
  const key = `${reportId ?? 'new'}/${file}`
  let p = blobCache.get(key)
  if (!p) {
    const token = getToken()
    p = fetch(`${BASE_URL}/pmc/files/${encodeURIComponent(file)}${reportId ? `?report=${reportId}` : ''}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }).then((r) => {
      if (!r.ok) throw new Error('The photo could not be loaded')
      return r.blob()
    })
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

// ---------------------------------------------------------------- server

type ReportBody = { project_id?: number; report_date: string; data: PmcData }

export const pmcApi = {
  index: () => request<{ data: PmcIndex }>('/pmc').then((r) => r.data),
  saveProject: (p: PmcProjectInput, id?: number) =>
    request<{ data: PmcProject }>(id ? `/pmc/projects/${id}` : '/pmc/projects', { method: id ? 'PUT' : 'POST', body: JSON.stringify(p) }).then((r) => r.data),
  deleteProject: (id: number) => request<{ message: string }>(`/pmc/projects/${id}`, { method: 'DELETE' }),
  reports: (projectId: number) => request<{ data: PmcReportRow[] }>(`/pmc/projects/${projectId}/reports`).then((r) => r.data),
  get: (id: number) => request<{ data: PmcReport }>(`/pmc/reports/${id}`).then((r) => r.data),
  create: (body: ReportBody) => request<{ data: PmcReport }>('/pmc/reports', { method: 'POST', body: JSON.stringify(body) }).then((r) => r.data),
  update: (id: number, body: ReportBody) => request<{ data: PmcReport }>(`/pmc/reports/${id}`, { method: 'PUT', body: JSON.stringify(body) }).then((r) => r.data),
  remove: (id: number) => request<{ message: string }>(`/pmc/reports/${id}`, { method: 'DELETE' }),
  submit: (id: number) => request<{ data: PmcReport }>(`/pmc/reports/${id}/submit`, { method: 'POST' }).then((r) => r.data),
  approve: (id: number) => request<{ data: PmcReport }>(`/pmc/reports/${id}/approve`, { method: 'POST' }).then((r) => r.data),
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
