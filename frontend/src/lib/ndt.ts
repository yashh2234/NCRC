/**
 * Business → NDT Report: short NDT reports (Rebound Hammer + UPV, as Panwaliya / Tholi House) and structural audits
 * (blocks, carbonation, half-cell, repair chapters, estimate, as Anukampa / Bhiwadi). Types, server calls, the
 * calculations (average rebound, UPV quality, half-cell) and the inference / conclusion / recommendation worded
 * from the results.
 */
import { BASE_URL, getToken, request } from './api'

export type NdtKind = 'short' | 'audit'
export type Grade = 'le25' | 'gt25'
export type UpvQuality = 'Excellent' | 'Good' | 'Doubtful' | 'Poor'

export interface RhRow { loc: string; dir: string; r: string[]; strength: string; remark: string }
export interface UpvRow { loc: string; dir: 'Direct' | 'Indirect' | 'Semi-direct'; v: string; quality: string }
export interface CarbRow { member: string; result: string; depth: string; remark: string }
export interface HcpRow { member: string; mv: string; remark: string }
export interface NdtBlock { name: string; rh: RhRow[]; upv: UpvRow[]; carb: CarbRow[]; hcp: HcpRow[] }
export interface NdtPicture { file: string; caption: string }
export interface NdtChapterPick { title: string; group: string; body: string }
export interface EstimateRow { item: string; unit: string; qty: string; rate: string }

export interface NdtData {
  grade: Grade
  tests: { rh: boolean; upv: boolean; carb: boolean; hcp: boolean }
  blocks: NdtBlock[]
  /** Audit: site-specific introduction and what was seen at site */
  introduction: string
  visual: string
  /** Empty = worded from the results */
  inference: string
  conclusion: string
  recommendation: string
  chapters: NdtChapterPick[]
  estimate: EstimateRow[]
  site_plans: NdtPicture[]
  photos: NdtPicture[]
  signatory: string
}

export interface NdtReportInput {
  kind: NdtKind
  report_no: string
  report_date: string
  client_id: number | null
  client_name: string
  site_location: string
  structure_details: string
  work_order: string
  data: NdtData
}

export interface NdtReport extends NdtReportInput { id: number; updated_at: string | null }
export type NdtReportRow = Omit<NdtReport, 'data'>

export interface NdtLibraryChapter { id: number; key: string | null; group: string; title: string; body: string; sort: number }

export const RH_DIRECTIONS = ['Horizontal', 'Vertically Upward', 'Vertically Downward']
export const UPV_DIRECTIONS: UpvRow['dir'][] = ['Direct', 'Indirect', 'Semi-direct']
export const CARB_RESULTS = ['Carbonation observed', 'Carbonation not observed']
export const QUALITIES: UpvQuality[] = ['Excellent', 'Good', 'Doubtful', 'Poor']
export const SIGNATORY = 'Mr. Omendra Gupta'

export const emptyRh = (): RhRow => ({ loc: '', dir: 'Horizontal', r: ['', '', '', '', '', ''], strength: '', remark: '' })
export const emptyUpv = (): UpvRow => ({ loc: '', dir: 'Direct', v: '', quality: '' })
export const emptyCarb = (): CarbRow => ({ member: '', result: 'Carbonation observed', depth: '', remark: '' })
export const emptyHcp = (): HcpRow => ({ member: '', mv: '', remark: '' })
export const emptyBlock = (name = ''): NdtBlock => ({ name, rh: [emptyRh()], upv: [emptyUpv()], carb: [], hcp: [] })

export function emptyData(kind: NdtKind): NdtData {
  const audit = kind === 'audit'
  return {
    grade: 'le25',
    tests: { rh: true, upv: true, carb: audit, hcp: false },
    blocks: [audit ? { ...emptyBlock('Block A'), carb: [emptyCarb()] } : emptyBlock()],
    introduction: '', visual: '', inference: '', conclusion: '', recommendation: '',
    chapters: [], estimate: audit ? [{ item: '', unit: '', qty: '', rate: '' }] : [], site_plans: [], photos: [],
    signatory: SIGNATORY,
  }
}

export function emptyReport(kind: NdtKind): NdtReportInput {
  return {
    kind, report_no: '', report_date: new Date().toISOString().slice(0, 10), client_id: null, client_name: '',
    site_location: '', structure_details: '', work_order: '', data: emptyData(kind),
  }
}

/** Saved data with any missing part filled in (older saves, hand-made JSON) */
export function normalizeData(kind: NdtKind, raw: Partial<NdtData> | null | undefined): NdtData {
  const base = emptyData(kind)
  const d = { ...base, ...(raw ?? {}) } as NdtData
  d.tests = { ...base.tests, ...(raw?.tests ?? {}) }
  d.blocks = (raw?.blocks?.length ? raw.blocks : base.blocks).map((b) => ({
    name: b.name ?? '',
    rh: (b.rh ?? []).map((r) => ({ ...emptyRh(), ...r, r: [...(r.r ?? []), '', '', '', '', '', ''].slice(0, 6) })),
    upv: (b.upv ?? []).map((r) => ({ ...emptyUpv(), ...r })),
    carb: (b.carb ?? []).map((r) => ({ ...emptyCarb(), ...r })),
    hcp: (b.hcp ?? []).map((r) => ({ ...emptyHcp(), ...r })),
  }))
  for (const key of ['chapters', 'estimate', 'site_plans', 'photos'] as const) if (!Array.isArray(d[key])) (d as unknown as Record<string, unknown[]>)[key] = []
  return d
}

// ---------------------------------------------------------------- calculations

export const num = (v: string | undefined | null): number | null => {
  const s = String(v ?? '').trim()
  if (!s) return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

/** Average rebound number of the typed readings, 2 decimals */
export function rhAverage(row: RhRow): string {
  const xs = row.r.map(num).filter((x): x is number => x !== null)
  return xs.length ? (xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(2) : ''
}

/**
 * Velocity used for the quality: indirect (surface) readings above 3.0 km/s get +0.5 km/s
 * (Clause 2.4.3.2.5 of IS 516 Part 5 Sec 1 : 2018, the * note of the report).
 */
export function upvCorrected(row: UpvRow): { value: number | null; corrected: boolean } {
  const v = num(row.v)
  if (v === null) return { value: null, corrected: false }
  return row.dir === 'Indirect' && v > 3.0 ? { value: Number((v + 0.5).toFixed(2)), corrected: true } : { value: v, corrected: false }
}

/** IS 516 (Part 5/Sec 1): > 4.5 Excellent, from 3.5 (M25 and below) or 3.75 (above M25) Good, below that Doubtful, below 3.0 Poor */
export function upvAutoQuality(row: UpvRow, grade: Grade): UpvQuality | '' {
  const { value } = upvCorrected(row)
  if (value === null) return ''
  if (value > 4.5) return 'Excellent'
  if (value >= (grade === 'gt25' ? 3.75 : 3.5)) return 'Good'
  if (value >= 3.0) return 'Doubtful'
  return 'Poor'
}
export const upvQuality = (row: UpvRow, grade: Grade): string => row.quality.trim() || upvAutoQuality(row, grade)

/** Half-cell potential (mV, CSE) → corrosion probability, IS 516 (Part 5/Sec 2) : 2021 */
export function hcpAutoRemark(row: HcpRow): string {
  const mv = num(row.mv)
  if (mv === null) return ''
  const v = mv / 1000
  if (v > -0.2) return 'No corrosion (90% probability)'
  if (v >= -0.35) return 'Corrosion uncertain'
  return 'Corrosion likely (90% probability)'
}
export const hcpRemark = (row: HcpRow): string => row.remark.trim() || hcpAutoRemark(row)

export const estimateAmount = (r: EstimateRow): number | null => {
  const q = num(r.qty)
  const rate = num(r.rate)
  return q !== null && rate !== null ? Math.round(q * rate * 100) / 100 : null
}
export const estimateTotal = (rows: EstimateRow[]) => rows.reduce((t, r) => t + (estimateAmount(r) ?? 0), 0)
export const rupees = (x: number) => x.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

// ---------------------------------------------------------------- worded from the results

const filledRh = (d: NdtData) => d.blocks.flatMap((b) => b.rh).filter((r) => r.loc.trim() || r.strength.trim() || r.r.some((x) => x.trim()))
const filledUpv = (d: NdtData) => d.blocks.flatMap((b) => b.upv).filter((r) => r.loc.trim() || r.v.trim())
const filledCarb = (d: NdtData) => d.blocks.flatMap((b) => b.carb).filter((r) => r.member.trim())
const filledHcp = (d: NdtData) => d.blocks.flatMap((b) => b.hcp).filter((r) => r.member.trim() || r.mv.trim())

/** "35 Good, 2 Doubtful and 4 Poor" */
function countText(counts: Record<string, number>): string {
  const parts = Object.entries(counts).filter(([, n]) => n > 0).map(([k, n]) => `${String(n).padStart(2, '0')} ${k}`)
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0] ?? ''
}

function upvCounts(d: NdtData): Record<string, number> {
  const counts: Record<string, number> = { Excellent: 0, Good: 0, Doubtful: 0, Poor: 0 }
  for (const r of filledUpv(d)) {
    const q = upvQuality(r, d.grade)
    if (q) counts[q] = (counts[q] ?? 0) + 1
  }
  return counts
}

function rhRange(d: NdtData): { n: number; min: number; max: number } | null {
  const rows = filledRh(d)
  const xs = rows.map((r) => num(r.strength)).filter((x): x is number => x !== null)
  return xs.length ? { n: rows.length, min: Math.min(...xs), max: Math.max(...xs) } : null
}

/** Satisfactory when every UPV location is Good or Excellent */
export function satisfactory(d: NdtData): boolean {
  const c = upvCounts(d)
  return c.Doubtful + c.Poor === 0 && c.Good + c.Excellent > 0
}

/** The quality most locations show (ties go to the worse one) */
function overallQuality(d: NdtData): string {
  const c = upvCounts(d)
  return [...QUALITIES].reverse().reduce((best, q) => (c[q] > (c[best] ?? -1) ? q : best), 'Poor' as UpvQuality)
}

export function autoInference(d: NdtData): string {
  const out: string[] = []
  const rh = rhRange(d)
  const rhRows = filledRh(d)
  if (d.tests.rh && rh) {
    out.push(`The Rebound Hammer Test was conducted at ${rh.n} selected locations to assess the surface hardness and estimate the compressive strength of the concrete. The estimated compressive strength values obtained from the test ranged from ${rh.min} MPa to ${rh.max} MPa.`)
  } else if (d.tests.rh && rhRows.length) {
    // Strength written as a grade ("Poor Grade")
    const grades: Record<string, number> = {}
    for (const r of rhRows) if (r.strength.trim()) grades[r.strength.trim()] = (grades[r.strength.trim()] ?? 0) + 1
    const list = Object.entries(grades)
    if (list.length === 1) out.push(`The Rebound Hammer test results indicate that all ${rhRows.length} tested locations show ${list[0][0].toLowerCase()} concrete strength.`)
    else if (list.length) out.push(`The Rebound Hammer test results indicate ${countText(grades)} locations.`)
  }
  const upv = filledUpv(d)
  if (d.tests.upv && upv.length) {
    out.push(satisfactory(d)
      ? `However, The Ultrasonic Pulse Velocity (UPV) Test was conducted at ${upv.length} selected locations to assess the quality and uniformity of concrete. The test results obtained at all ${upv.length} locations were found satisfactory, indicating good ultrasonic pulse transmission through the concrete.`
      : `However, UPVT results indicate ${countText(upvCounts(d))} concrete quality locations.`)
  }
  const carb = filledCarb(d)
  if (d.tests.carb && carb.length) {
    const seen = carb.filter((r) => /not/i.test(r.result) === false && /observed/i.test(r.result)).length
    out.push(seen ? `From the result of the Carbonation Test, carbonation was observed in ${seen} of ${carb.length} tested members, indicating loss of protection to the reinforcement.` : `From the result of the Carbonation Test, no carbonation was observed in the ${carb.length} tested members.`)
  }
  const hcp = filledHcp(d)
  if (d.tests.hcp && hcp.length) {
    const c: Record<string, number> = {}
    for (const r of hcp) { const k = hcpRemark(r); if (k) c[k] = (c[k] ?? 0) + 1 }
    out.push(`From the Half-Cell Potential Test at ${hcp.length} location${hcp.length === 1 ? "" : "s"}: ${Object.entries(c).map(([k, n]) => `${n} ${k.toLowerCase()}`).join(', ')}.`)
  }
  return out.join('\n\n')
}

export function autoConclusion(d: NdtData): string {
  const upv = filledUpv(d)
  const rh = rhRange(d)
  const out: string[] = []
  if (rh) out.push(`The estimated compressive strength obtained from the Rebound Hammer Test ranges between ${rh.min} MPa and ${rh.max} MPa. These results are indicative only and should not be considered as the actual compressive strength of concrete.`)
  if (upv.length) {
    if (satisfactory(d)) {
      out.push(`Based on the UPVT and rebound hammer test results, the concrete quality is found to be in the “ Good” category as per IS 516 (Part 5/Sec 1): 2018.The UPVT test results indicate that, the concrete quality at all ${upv.length} tested locations is found to be satisfactory, with no significant indications of internal defects or discontinuities observed during testing.`)
    } else {
      const c = upvCounts(d)
      const bad = countText({ doubtful: c.Doubtful, poor: c.Poor })
      out.push(`Based on the UPVT and rebound hammer test results, the concrete quality is found to be in the “ ${overallQuality(d)}” category as per IS 516 (Part 5/Sec 1): 2018.The UPVT test results indicate that, ${bad} responses, suggesting an unsatisfactory test performance. The findings indicate that the subject requires further evaluation, improvement, and appropriate remedial measures.`)
    }
  }
  return out.join('\n\n')
}

export function autoRecommendation(d: NdtData): string {
  const n = filledUpv(d).length || filledRh(d).length
  return satisfactory(d)
    ? `Based on the results of NDT tests (Rebound Hammer and UPVT) the concrete condition at the ${n} tested locations is generally satisfactory. No immediate concern is indicated by the reported test results. Final assessment should be based on structural design requirements and engineering evaluation.`
    : 'Based on the results of NDT tests (Rebound Hammer and UPVT) the overall concrete strength is found to be Unsatisfactory. The results indicate a need for focused intervention, continuous monitoring, and reassessment to improve performance and achieve better outcomes.'
}

export const inferenceOf = (d: NdtData) => d.inference.trim() || autoInference(d)
export const conclusionOf = (d: NdtData) => d.conclusion.trim() || autoConclusion(d)
export const recommendationOf = (d: NdtData) => d.recommendation.trim() || autoRecommendation(d)

/** 2026-12-08 → 08/12/2026 */
export const dmy = (iso: string) => {
  const m = (iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso || ''
}

// ---------------------------------------------------------------- pictures

/** A phone photo made at most 1600 px on its longer side (JPEG), so reports stay light */
export async function shrinkImage(file: File): Promise<Blob> {
  if (file.size <= 300 * 1024) return file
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
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85))
    return blob && blob.size < file.size ? blob : file
  } catch {
    return file
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Photos are private: fetched with the login, kept in memory while the page is open */
const blobCache = new Map<string, Promise<Blob>>()
export function pictureBlob(file: string, reportId: number | null): Promise<Blob> {
  const key = `${reportId ?? 'new'}/${file}`
  let p = blobCache.get(key)
  if (!p) {
    const token = getToken()
    p = fetch(`${BASE_URL}/ndt-reports/files/${encodeURIComponent(file)}${reportId ? `?report=${reportId}` : ''}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }).then((r) => {
      if (!r.ok) throw new Error('The picture could not be loaded')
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
  reader.onerror = () => reject(new Error('The picture could not be read'))
  reader.readAsDataURL(blob)
})

// ---------------------------------------------------------------- server

export const ndtApi = {
  list: () => request<{ data: NdtReportRow[] }>('/ndt-reports').then((r) => r.data),
  get: (id: number) => request<{ data: NdtReport }>(`/ndt-reports/${id}`).then(({ data: r }): NdtReport => ({
    id: r.id, updated_at: r.updated_at, kind: r.kind === 'audit' ? 'audit' : 'short', client_id: r.client_id ?? null,
    report_no: r.report_no ?? '', report_date: r.report_date ?? '', client_name: r.client_name ?? '', site_location: r.site_location ?? '',
    structure_details: r.structure_details ?? '', work_order: r.work_order ?? '', data: normalizeData(r.kind, r.data),
  })),
  create: (data: NdtReportInput) => request<{ data: NdtReport }>('/ndt-reports', { method: 'POST', body: JSON.stringify(data) }).then((r) => r.data),
  update: (id: number, data: NdtReportInput) => request<{ data: NdtReport }>(`/ndt-reports/${id}`, { method: 'PUT', body: JSON.stringify(data) }).then((r) => r.data),
  remove: (id: number) => request<{ message: string }>(`/ndt-reports/${id}`, { method: 'DELETE' }),
  nextNumber: () => request<{ data: string }>('/ndt-reports/next-number').then((r) => r.data),
  clients: (q: string) => request<{ data: Array<{ id: number; name: string; address: string }> }>(`/ndt-reports/clients?q=${encodeURIComponent(q)}`).then((r) => r.data),
  chapters: () => request<{ data: NdtLibraryChapter[] }>('/ndt-chapters').then((r) => r.data),
  saveChapter: (c: Pick<NdtLibraryChapter, 'group' | 'title' | 'body'> & { id?: number }) =>
    request<{ data: NdtLibraryChapter }>(c.id ? `/ndt-chapters/${c.id}` : '/ndt-chapters', { method: c.id ? 'PUT' : 'POST', body: JSON.stringify(c) }).then((r) => r.data),
  deleteChapter: (id: number) => request<{ message: string }>(`/ndt-chapters/${id}`, { method: 'DELETE' }),
  async upload(blob: Blob, reportId: number | null): Promise<string> {
    const body = new FormData()
    body.append('file', blob, 'photo.jpg')
    if (reportId) body.append('report_id', String(reportId))
    const token = getToken()
    const response = await fetch(`${BASE_URL}/ndt-reports/files`, {
      method: 'POST', headers: { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body,
    })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(payload.message ?? 'Upload failed')
    return payload.data.file as string
  },
}
