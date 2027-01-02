/**
 * Reports → Site Data: the site data sheets of the non-destructive tests, with the company header and footer as on
 * quotations: Rebound Hammer and Ultrasonic Pulse Velocity (IS 516 Part 5 Sec 1 : 2018). Printed blank to fill in by
 * hand at site, or typed first (Lab Job No., location, dates, readings), saved and printed.
 */
import { dmy, num, upvAutoQuality, type Grade, type UpvRow } from './ndt'
import { addPrintBackBar } from './printBack'
import { request } from './api'
import { COMPANIES, SERVICES } from './bills'
import { FONT_URL } from './quotationPrint'

export type SheetKey = 'rebound' | 'upv'

export interface SheetColumn {
  head: string
  /** Width in % of the table (Sr. No. takes the rest) */
  width: number
  /** A fixed list to choose from when typing the sheet */
  options?: string[]
  /** Worked out from the other cells when left empty (shown as the placeholder while typing) */
  auto?: (row: string[], grade: Grade) => string
  /** Several readings in one cell (small boxes side by side), kept joined by "|" */
  readings?: number
}

export interface SiteSheet {
  key: SheetKey
  title: string
  /** Under the title, in brackets */
  sub: string
  /** Short name for the button / tile */
  short: string
  /** Line under the job details, e.g. the test method */
  method?: string
  columns: SheetColumn[]
}

/** Velocity (km/s) = distance (mm) / time (µs), 2 decimals */
const velocity = (row: string[]) => {
  const t = num(row[2])
  const d = num(row[3])
  return t && d ? (d / t).toFixed(2) : ''
}

export const SITE_SHEETS: SiteSheet[] = [
  {
    key: 'rebound', short: 'Rebound Hammer Test', title: 'DETERMINATION OF REBOUND HAMMER TEST', sub: 'NON-DESTRUCTIVE TEST',
    columns: [
      { head: 'Location', width: 27 },
      { head: 'Rebound Number', width: 45, readings: 9 },
      { head: 'Compressive Strength (fck)<br>N/mm²', width: 20 },
    ],
  },
  {
    key: 'upv', short: 'Ultrasonic Pulse Velocity Test', title: 'Determination Of Ultra Sonic Pulse Velocity Test Data Sheet', sub: 'As per IS 516 Part V Sec I : 2018',
    method: 'IS 516 Part V Sec. I : 2018',
    columns: [
      { head: 'Test Location', width: 19 },
      { head: 'Method of Probing', width: 14, options: ['Direct', 'Semi-direct', 'Indirect'] },
      { head: 'Time Duration<br>(<span class="nc">µs</span>)', width: 12 },
      { head: 'Distance Between Probes<br>(mm)', width: 14 },
      { head: 'Ultrasonic Pulse Velocity<br>(km/sec)', width: 15, auto: (row) => velocity(row) },
      {
        head: 'Concrete Quality Grading', width: 18,
        auto: (row, grade) => {
          const v = row[4]?.trim() || velocity(row)
          return v ? upvAutoQuality({ loc: '', dir: (row[1] || 'Direct') as UpvRow['dir'], v, quality: '' }, grade) : ''
        },
      },
    ],
  },
]

export interface SheetFill {
  jobNo: string
  location: string
  /** GPS of the location: "lat, long" */
  gps: string
  siteDate: string
  officeDate: string
  testedBy: string
  verifiedBy: string
  /** For the UPV grading: M25 and below / above M25 */
  grade: Grade
  rows: string[][]
}

/** Rows of a blank sheet: room to write at site */
export const BLANK_ROWS = 10

export const emptyFill = (sheet: SiteSheet, rows = 1): SheetFill => ({
  jobNo: '', location: '', gps: '', siteDate: '', officeDate: '', testedBy: '', verifiedBy: '', grade: 'gt25',
  rows: Array.from({ length: rows }, () => sheet.columns.map(() => '')),
})

/** The readings of a cell with several boxes (an older single value is the first) */
export const splitReadings = (value: string | undefined, n: number): string[] => {
  const parts = (value ?? '').split('|')
  return Array.from({ length: n }, (_, k) => parts[k] ?? '')
}
export const joinReadings = (parts: string[]): string => (parts.some((v) => v.trim()) ? parts.map((v) => v.trim()).join('|') : '')

/** The value printed in a cell: what was typed, else what is worked out from the row */
export const cellValue = (sheet: SiteSheet, row: string[], i: number, grade: Grade) =>
  row[i]?.trim() || sheet.columns[i].auto?.(row, grade) || ''

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] as string))

/** Short name on the print: header title and file name */
const PRINT_TITLE: Record<SheetKey, [string, string]> = {
  rebound: ['REBOUND HAMMER TEST', 'Site data sheet · Non-destructive test'],
  upv: ['ULTRASONIC PULSE VELOCITY', 'Site data sheet · IS 516 (Part 5/Sec 1) : 2018'],
}

/** Rows that fit: the first page (with the details) and the pages after it; the last page also holds the signatures */
const FIRST_ROWS = 13
const NEXT_ROWS = 19

const CSS = `
@page{size:A4;margin:0}
*{box-sizing:border-box}
html,body{margin:0;padding:0}
body{font-family:Arial,Helvetica,"Nirmala UI",sans-serif;font-size:9.4pt;color:#1F2937;-webkit-print-color-adjust:exact;print-color-adjust:exact;
  --brand:#092765;--brand-2:#1C3F8A;--accent:#D30202;--tint:#EEF2F9;--line:#C9D3E3}
.toolbar{position:sticky;top:0;z-index:5;display:flex;gap:10px;align-items:center;justify-content:center;padding:10px;background:#1e293b;color:#fff;font:14px system-ui,sans-serif}
.toolbar button{font:600 14px system-ui,sans-serif;padding:8px 18px;border-radius:6px;border:0;background:#2563eb;color:#fff;cursor:pointer}
.toolbar span{opacity:.8}
.page{position:relative;width:210mm;height:297mm;padding:11mm 12mm 0;background:#fff;overflow:hidden}
.page+.page{break-before:page}
.brandbar{position:absolute;top:0;left:0;right:0;height:4.5mm;background:var(--brand)}
.brandbar::after{content:"";position:absolute;left:0;right:0;bottom:-1.2mm;height:1.2mm;background:var(--accent)}
.header{display:flex;justify-content:space-between;align-items:flex-start;gap:6mm}
.company{display:flex;gap:4mm;align-items:flex-start;min-width:0;flex:1}
.logo{width:26mm;height:20mm;object-fit:contain;object-position:left top;flex:none}
.company-name{font-size:13pt;font-weight:700;color:var(--brand);margin:0 0 1mm;line-height:1.2}
.company-line{color:#3F4B5A;font-size:8.4pt;line-height:1.45}
.doc-title{text-align:right;flex:none;max-width:52%}
.doc-title h1{margin:0;padding-bottom:1.2mm;border-bottom:2.5px solid var(--accent);display:inline-block;font-size:13pt;font-weight:800;letter-spacing:1px;color:var(--brand);line-height:1.15}
.doc-title p{margin:1.6mm 0 0;font-size:8.4pt;color:#3F4B5A}
.rule{border:0;border-top:1px solid var(--line);margin:4mm 0}
.page-head{display:flex;justify-content:space-between;align-items:baseline;padding:1mm 0 2mm;margin-bottom:4mm;border-bottom:1px solid var(--line);font-size:9pt;color:#3F4B5A}
.page-head b{color:var(--brand);font-size:10pt}
.details{display:grid;grid-template-columns:1fr 1fr;border:1px solid var(--line);border-radius:2mm;overflow:hidden;margin-bottom:4mm}
.details div{padding:2mm 3.5mm;min-height:12.5mm;border-top:1px solid var(--line)}
.details div:nth-child(-n+2){border-top:0}
.details div:nth-child(even){border-left:1px solid var(--line)}
.details div.wide{grid-column:1/-1;border-left:0}
.details span{display:block;font-size:7.4pt;font-weight:700;color:var(--brand);text-transform:uppercase;letter-spacing:.8px;margin-bottom:1mm}
.details b{font-size:10pt;font-weight:600;color:#111827}
table.grid{width:100%;border-collapse:collapse;table-layout:fixed}
table.grid th{background:var(--brand);color:#fff;font-weight:600;font-size:7.4pt;text-transform:uppercase;letter-spacing:.2px;line-height:1.25;padding:2mm 1.2mm;border:1px solid var(--brand);border-left-color:rgba(255,255,255,.55);border-right-color:rgba(255,255,255,.55);text-align:center;white-space:normal;overflow-wrap:break-word;hyphens:auto}
table.grid th:first-child{border-left-color:var(--brand)}table.grid th:last-child{border-right-color:var(--brand)}
/* Rebound Number: 9 boxes side by side in the cell */
table.grid td.rd-cell{padding:0}
.rd{display:grid;grid-template-columns:repeat(9,1fr);height:100%;min-height:10.2mm}
.rd span{display:flex;align-items:center;justify-content:center;border-left:1px solid var(--line);font-size:9pt}
.rd span:first-child{border-left:0}
.geo{display:block;font-style:normal;font-size:7.6pt;font-weight:500;color:#3F4B5A;margin-top:.6mm}
/* µs stays small (capitals would print it as MS) */
.nc{text-transform:none}
table.grid td{border:1px solid var(--line);height:10.2mm;padding:1mm 2mm;text-align:center;font-size:9.6pt;word-wrap:break-word}
table.grid td.l{text-align:left}
table.grid td.sr{color:#5B6878;background:var(--tint);font-weight:600}
table.grid tbody tr:nth-child(even) td:not(.sr){background:#FAFBFD}
.sign{display:grid;grid-template-columns:1fr 1fr;gap:5mm;margin-top:6mm;break-inside:avoid}
.sign>div{border:1px solid var(--line);border-radius:2mm;padding:2.5mm 3.5mm}
.sign h4{margin:0 0 3mm;font-size:7.8pt;font-weight:700;color:var(--brand);text-transform:uppercase;letter-spacing:1px}
.sign p{display:flex;align-items:flex-end;gap:2mm;margin:0 0 3.2mm;font-weight:600;font-size:9pt}
.sign p:last-child{margin:0}
.sign p i{flex:1;min-height:6mm;border-bottom:1px solid #9AA8BD;font-style:normal;font-weight:500;padding:0 1mm .4mm}
.footer{position:absolute;left:12mm;right:12mm;bottom:7mm;padding:2.2mm 4mm;border-radius:2mm;background:var(--tint);display:grid;gap:1mm;font-size:7.8pt;color:#5B6878}
.footer .services{color:var(--brand);font-weight:600;text-align:center;letter-spacing:.3px}
.footer .services i{color:var(--accent);font-style:normal;padding:0 1.5mm}
.footer .meta{display:flex;justify-content:space-between}
@media screen{body{background:#e5e7eb}.page{margin:16px auto;box-shadow:0 2px 12px rgba(0,0,0,.18)}}
@media print{.toolbar{display:none}}
`

/** The sheet on its pages; no fill = blank with BLANK_ROWS rows to write in */
export function sheetHtml(sheet: SiteSheet, fill?: SheetFill): string {
  const co = COMPANIES.ncs
  const origin = window.location.origin
  const [title, sub] = PRINT_TITLE[sheet.key]
  const date = (iso: string | undefined) => (iso ? dmy(iso) : '')
  const val = (v: string) => (v.trim() ? `<b>${esc(v)}</b>` : '')
  const jobNo = fill?.jobNo.trim() ?? ''

  // Rows: the typed ones (empty left out), or empty rows to write in
  const typed = fill ? fill.rows.filter((r) => r.some((v) => v.trim())) : []
  const lines = typed.length ? typed : Array.from({ length: fill ? 4 : BLANK_ROWS }, () => sheet.columns.map(() => ''))
  const chunks: string[][][] = [lines.slice(0, FIRST_ROWS)]
  for (let i = FIRST_ROWS; i < lines.length; i += NEXT_ROWS) chunks.push(lines.slice(i, i + NEXT_ROWS))

  const srWidth = 100 - sheet.columns.reduce((t, c) => t + c.width, 0)
  const cols = `<colgroup><col style="width:${srWidth}%">${sheet.columns.map((c) => `<col style="width:${c.width}%">`).join('')}</colgroup>`
  const head = `<thead><tr><th>S.<br>No.</th>${sheet.columns.map((c) => `<th>${c.head}</th>`).join('')}</tr></thead>`
  let n = 0
  const table = (rows: string[][]) => `<table class="grid">${cols}${head}<tbody>${rows.map((row) => {
    n += 1
    return `<tr><td class="sr">${String(n).padStart(2, '0')}</td>${sheet.columns.map((c, i) => {
      if (c.readings) return `<td class="rd-cell"><div class="rd">${splitReadings(fill ? row[i] : '', c.readings).map((v) => `<span>${esc(v)}</span>`).join('')}</div></td>`
      const text = esc(fill ? cellValue(sheet, row, i, fill.grade) : '')
      return `<td${i === 0 ? ' class="l"' : ''}>${text}</td>`
    }).join('')}</tr>`
  }).join('')}</tbody></table>`

  const header = `<div class="header">
<div class="company"><img class="logo" src="${origin}/letterhead/${co.logo}" alt="" onerror="this.remove()"><div>
<div class="company-name">${esc(co.name)}</div>
<div class="company-line">${esc(co.address)}</div>
<div class="company-line">Ph: ${esc(co.phones.join(' / '))} &nbsp;|&nbsp; ${esc(co.email)} &nbsp;|&nbsp; ${esc(co.website)}</div>
</div></div>
<div class="doc-title"><h1>${esc(title)}</h1><p>${esc(sub)}</p></div>
</div><hr class="rule">`
  const details = `<div class="details">
<div><span>Lab Job No.</span>${val(jobNo)}</div><div><span>(i) Site Visit Date</span>${val(date(fill?.siteDate))}</div>
<div><span>Location</span>${val(fill?.location ?? '')}${fill?.gps?.trim() ? `<i class="geo">GPS: ${esc(fill.gps)}</i>` : ''}</div><div><span>(ii) Office Report Date</span>${val(date(fill?.officeDate))}</div>
${sheet.method ? `<div class="wide"><span>Test method used for this test</span><b>${esc(sheet.method)}</b>${fill && sheet.columns.some((c) => c.auto) ? ` &nbsp;·&nbsp; Grading for concrete ${fill.grade === 'le25' ? 'M25 and below' : 'above M25'}` : ''}</div>` : ''}
</div>`
  const sign = `<div class="sign">
<div><h4>Tested By</h4><p>Sign.:<i></i></p><p>Name:<i>${esc(fill?.testedBy ?? '')}</i></p></div>
<div><h4>Verified By</h4><p>Sign.:<i></i></p><p>Name:<i>${esc(fill?.verifiedBy ?? '')}</i></p></div>
</div>`
  const pages = chunks.map((rows, i) => {
    const last = i === chunks.length - 1
    const top = i === 0 ? header + details : `<div class="page-head"><b>${esc(co.name)}</b><span>${esc(title)}${jobNo ? ` &nbsp;·&nbsp; Lab Job No. <strong>${esc(jobNo)}</strong>` : ''}</span></div>`
    return `<div class="page"><div class="brandbar"></div>${top}${table(rows)}${last ? sign : ''}
<div class="footer"><div class="services">${SERVICES.map(esc).join('<i>•</i>')}</div>
<div class="meta"><span>${jobNo ? `Lab Job No. ${esc(jobNo)}` : esc(sheet.short)}</span><span>Site data sheet</span><span>Page ${i + 1} of ${chunks.length}</span></div></div></div>`
  }).join('')
  const fileTitle = [sheet.short, jobNo].filter(Boolean).join(' ').replace(/[\\/:*?"<>|]+/g, '-')
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(fileTitle)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="${FONT_URL}" rel="stylesheet">
<style>${CSS}</style></head><body>
<div class="toolbar"><button type="button" onclick="window.print()">Print / Save as PDF</button><span>Choose “Save as PDF” as the printer to get a PDF. Paper: A4, margins: none.</span></div>
${pages}
</body></html>`
}

/** Opens the sheet in a new tab, ready to print; pass a tab opened during the click when the print waits for a save */
export function openSheetPrint(sheet: SiteSheet, fill?: SheetFill, target?: Window | null): void {
  const w = target === undefined ? window.open('', '_blank') : target
  if (!w) { window.alert('Allow pop-ups for this site to print the sheet.'); return }
  w.document.open()
  w.document.write(sheetHtml(sheet, fill))
  w.document.close()
  addPrintBackBar(w)
  w.focus()
}

// ---------------------------------------------------------------- saved sheets

export interface SavedSheet {
  id: number
  kind: SheetKey
  job_no: string
  location: string
  gps: string
  site_date: string
  office_date: string
  grade: Grade
  rows: string[][]
  tested_by: string
  verified_by: string
  created_by: number | null
  created_by_name: string | null
  created_at: string | null
  updated_at: string | null
}

export const sheetOf = (kind: SheetKey) => SITE_SHEETS.find((s) => s.key === kind) ?? SITE_SHEETS[0]

/** A saved sheet in the form (at least one row to type in) */
export function fillOf(s: SavedSheet): SheetFill {
  const sheet = sheetOf(s.kind)
  const rows = s.rows.map((r) => sheet.columns.map((_, i) => r[i] ?? ''))
  if (!rows.length) rows.push(sheet.columns.map(() => ''))
  return { jobNo: s.job_no, location: s.location, gps: s.gps ?? '', siteDate: s.site_date, officeDate: s.office_date, testedBy: s.tested_by, verifiedBy: s.verified_by, grade: s.grade, rows }
}

const payload = (kind: SheetKey, f: SheetFill) => JSON.stringify({
  kind, job_no: f.jobNo, location: f.location, gps: f.gps ?? '', site_date: f.siteDate || null, office_date: f.officeDate || null, grade: f.grade,
  rows: f.rows.filter((r) => r.some((v) => v.trim())), tested_by: f.testedBy, verified_by: f.verifiedBy,
})

export const siteSheetsApi = {
  list: () => request<{ data: SavedSheet[] }>('/site-sheets'),
  create: (kind: SheetKey, f: SheetFill) => request<{ data: SavedSheet }>('/site-sheets', { method: 'POST', body: payload(kind, f) }),
  update: (id: number, kind: SheetKey, f: SheetFill) => request<{ data: SavedSheet }>(`/site-sheets/${id}`, { method: 'PUT', body: payload(kind, f) }),
  remove: (id: number) => request<{ message: string }>(`/site-sheets/${id}`, { method: 'DELETE' }),
}
