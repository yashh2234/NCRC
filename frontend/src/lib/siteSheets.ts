/**
 * Documents → Blank formats: the site data sheets of the non-destructive tests, on the letterhead, as the paper
 * forms: Rebound Hammer and Ultrasonic Pulse Velocity (IS 516 Part 5 Sec 1 : 2018). Printed blank to fill in by
 * hand at site, or typed first (Lab Job No., location, dates, readings) and then printed.
 */
import { dmy, num, upvAutoQuality, type Grade, type UpvRow } from './ndt'
import { addPrintBackBar } from './printBack'

export type SheetKey = 'rebound' | 'upv'

export interface SheetColumn {
  head: string
  /** Width in % of the table (Sr. No. takes the rest) */
  width: number
  /** A fixed list to choose from when typing the sheet */
  options?: string[]
  /** Worked out from the other cells when left empty (shown as the placeholder while typing) */
  auto?: (row: string[], grade: Grade) => string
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
      { head: 'Location', width: 32 },
      { head: 'Rebound Number', width: 30 },
      { head: 'Compressive Strength (fck)<br>N/mm²', width: 30 },
    ],
  },
  {
    key: 'upv', short: 'Ultrasonic Pulse Velocity Test', title: 'Determination Of Ultra Sonic Pulse Velocity Test Data Sheet', sub: 'As per IS 516 Part V Sec I : 2018',
    method: 'IS 516 Part V Sec. I : 2018',
    columns: [
      { head: 'Test Location', width: 19 },
      { head: 'Method of Probing', width: 14, options: ['Direct', 'Semi-direct', 'Indirect'] },
      { head: 'Time Duration<br>(µS)', width: 12 },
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

export const emptyFill = (sheet: SiteSheet, rows = 4): SheetFill => ({
  jobNo: '', location: '', siteDate: '', officeDate: '', testedBy: '', verifiedBy: '', grade: 'gt25',
  rows: Array.from({ length: rows }, () => sheet.columns.map(() => '')),
})

/** The value printed in a cell: what was typed, else what is worked out from the row */
export const cellValue = (sheet: SiteSheet, row: string[], i: number, grade: Grade) =>
  row[i]?.trim() || sheet.columns[i].auto?.(row, grade) || ''

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] as string))

const CSS = `
@page{size:A4;margin:8mm 10mm 10mm}
*{box-sizing:border-box}
body{margin:0;font-family:Calibri,Carlito,'Segoe UI',Arial,sans-serif;font-size:10.5pt;color:#111;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.toolbar{position:sticky;top:0;z-index:5;display:flex;gap:10px;align-items:center;justify-content:center;padding:10px;background:#1e293b;color:#fff;font:14px system-ui,sans-serif}
.toolbar button{font:600 14px system-ui,sans-serif;padding:8px 18px;border-radius:6px;border:0;background:#2563eb;color:#fff;cursor:pointer}
.toolbar span{opacity:.8}
.page{max-width:190mm;margin:0 auto;background:#fff}
.hdr{display:block;width:100%;height:auto}
h1{margin:6mm 0 0;text-align:center;font:italic 700 14pt 'Times New Roman',Times,serif;letter-spacing:.2px}
.sub{margin:.8mm 0 6mm;text-align:center;font:10.5pt 'Times New Roman',Times,serif}
.meta{display:grid;grid-template-columns:1fr 1fr;gap:3.2mm 10mm;margin:0 0 3mm;font-weight:700;font-size:10pt}
.meta div{display:flex;align-items:flex-end;gap:2mm;white-space:nowrap}
.meta span{flex:1;min-width:20mm;border-bottom:1px solid #111;padding:0 1mm .4mm;font-weight:400}
.method{margin:0 0 5mm;font-weight:700;font-size:10pt}
.method b{font-weight:400}
table{width:100%;border-collapse:collapse;table-layout:fixed}
th,td{border:1px solid #111;padding:1.4mm 1.6mm;vertical-align:middle;word-wrap:break-word}
th{font-weight:700;text-align:center;font-size:9.6pt;text-transform:uppercase;line-height:1.2;height:20mm}
td{height:11mm;text-align:center}
td.l{text-align:left}
.sign{display:grid;grid-template-columns:1fr 1fr;margin-top:14mm;border:1px solid #111;break-inside:avoid;page-break-inside:avoid}
.sign>div{padding:2mm 3mm 3mm}
.sign>div+div{border-left:1px solid #111}
.sign p{margin:0 0 5mm;font-weight:700}
.sign p:last-child{margin:0}
.sign p span{font-weight:400}
@media print{.toolbar{display:none}}
@media screen{body{background:#e5e7eb}.page{margin:16px auto;padding:8mm 10mm 10mm;box-shadow:0 2px 12px rgba(0,0,0,.18)}}
`

/** The sheet as a page; no fill = blank with BLANK_ROWS rows to write in */
export function sheetHtml(sheet: SiteSheet, fill?: SheetFill): string {
  const img = `${window.location.origin}/letterhead/header.jpg`
  const srWidth = 100 - sheet.columns.reduce((t, c) => t + c.width, 0)
  const cols = `<colgroup><col style="width:${srWidth}%">${sheet.columns.map((c) => `<col style="width:${c.width}%">`).join('')}</colgroup>`
  const head = `<tr><th>Sr. No.</th>${sheet.columns.map((c) => `<th>${c.head}</th>`).join('')}</tr>`
  const rows = fill ? fill.rows.filter((r) => r.some((v) => v.trim())) : []
  const lines = fill && rows.length ? rows : Array.from({ length: fill ? 4 : BLANK_ROWS }, () => sheet.columns.map(() => ''))
  const body = lines.map((row, n) => `<tr><td>${String(n + 1).padStart(2, '0')}.</td>${sheet.columns.map((_, i) => `<td${i === 0 ? ' class="l"' : ''}>${esc(fill ? cellValue(sheet, row, i, fill.grade) : '')}</td>`).join('')}</tr>`).join('')
  const line = (v: string) => `<span>${esc(v) || '&nbsp;'}</span>`
  const date = (iso: string | undefined) => (iso ? dmy(iso) : '')
  const title = [sheet.short, fill?.jobNo.trim()].filter(Boolean).join(' · ')
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>${CSS}</style></head><body>
<div class="toolbar"><button type="button" onclick="window.print()">Print / Save as PDF</button><span>Choose “Save as PDF” as the printer to get a PDF. Paper: A4.</span></div>
<div class="page">
<img class="hdr" src="${img}" alt="Namotech Consultancy Services LLP">
<h1>${esc(sheet.title)}</h1>
<p class="sub">[${esc(sheet.sub)}]</p>
<div class="meta">
<div>Lab Job No. :${line(fill?.jobNo ?? '')}</div><div>(i) Site Visit Date :${line(date(fill?.siteDate))}</div>
<div>Location :${line(fill?.location ?? '')}</div><div>(ii) Office Report Date :${line(date(fill?.officeDate))}</div>
</div>
${sheet.method ? `<p class="method">Test method used for this test :- <b>${esc(sheet.method)}</b></p>` : '<div style="height:3mm"></div>'}
<table>${cols}${head}${body}</table>
<div class="sign">
<div><p>Tested By:</p><p>Sign.:</p><p>Name: <span>${esc(fill?.testedBy ?? '')}</span></p></div>
<div><p>Verified By:</p><p>Sign.:</p><p>Name: <span>${esc(fill?.verifiedBy ?? '')}</span></p></div>
</div>
</div></body></html>`
}

/** Opens the sheet in a new tab, ready to print */
export function openSheetPrint(sheet: SiteSheet, fill?: SheetFill): void {
  const w = window.open('', '_blank')
  if (!w) { window.alert('Allow pop-ups for this site to print the sheet.'); return }
  w.document.open()
  w.document.write(sheetHtml(sheet, fill))
  w.document.close()
  addPrintBackBar(w)
  w.focus()
}
