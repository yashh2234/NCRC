/**
 * Printable lab report (TEST REPORT, Format No: NCS/TR/09), laid out like the lab's Excel formats.
 * Built from the same format definitions as the report screen, so the print shows exactly what was typed.
 * Printed by the browser (handles Hindi text; "Save as PDF" in the print dialog gives a PDF).
 */
import { EXCEL_TEMPLATE_OPTIONS, getTemplate, resolveExcelTemplateKey } from '../components/ExcelLabReportEditor'
import { LAB_FORMATS, effectiveValues, fullUlr, headerRows, type Block, type Cell, type Line, type Values } from './labFormats'
import { layoutBlocks, rowIds } from './labRows'
import { chartSvg } from './labCharts'
import { qrSvg } from './qrSvg'
import { DEFAULT_BEND, DEFAULT_REBEND, STEEL_DIAS, STEEL_GRADES, STEEL_MAX_SAMPLES, STEEL_STANDARD, steelKey, utsRequirementText } from './steel'
import { addPrintBackBar } from './printBack'
import letterHeader from '../assets/letterhead/header.jpg?inline'
import letterFooter from '../assets/letterhead/footer.jpg?inline'
import letterWatermark from '../assets/letterhead/watermark.jpg?inline'
import letterSeal from '../assets/letterhead/seal-ncs.png?inline'

type Rec = Record<string, unknown>

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] as string))
const str = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim())

/** dd/mm/yyyy for 2026-11-20 or 2026-11-20T…; other text (26/02/2024, "--") as typed */
function showDate(v: unknown): string {
  const s = str(v)
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return s
  return m[1] === '0000' ? '' : `${m[3]}/${m[2]}/${m[1]}`
}

/** Escaped text; '--' when empty; line breaks kept; ISO dates shown dd/mm/yyyy */
function text(v: unknown, dash = true): string {
  const s = showDate(v)
  return s ? esc(s).replace(/\n/g, '<br>') : dash ? '--' : ''
}

function lines(list: Line[] | undefined, values: Values, calc: Values): string {
  return (list ?? []).map((l) => (typeof l === 'function' ? l(values, calc) : l)).filter(Boolean).map((l) => `<p class="para">${esc(l)}</p>`).join('')
}

function table(block: Block, values: Values, calc: Values, ulrLabel = ''): string {
  const rows = block.rows ?? []
  const chart = block.chart?.(values, calc)
  const svg = chart ? chartSvg(chart) : ''
  const post = (svg ? `<div class="chart">${svg}</div>` : '') + lines(block.after, values, calc)
  const pre = (block.pageBreak ? `<div class="pg-break"></div><div class="pg-ulr">${ulrLabel}</div>` : '')
    + (block.title ? `<div class="blk-title">${esc(block.title)}</div>` : '') + lines(block.before, values, calc) + (block.heading ? `<div class="blk-head">${esc(block.heading)}</div>` : '')
  if (!rows.length) return pre + post
  const cols = (block.head?.[0] ?? rows[0] ?? []).reduce((n, c) => n + (c.cs ?? 1), 0)
  const cell = (c: Cell, tag: 'td' | 'th') => {
    const attrs = `${c.rs && c.rs > 1 ? ` rowspan="${c.rs}"` : ''}${c.cs && c.cs > 1 ? ` colspan="${c.cs}"` : ''}`
    if ('text' in c) {
      const cls = [c.left ? 'l' : '', c.bold ? 'b' : ''].filter(Boolean).join(' ')
      return `<${tag}${attrs}${cls ? ` class="${cls}"` : ''}>${esc(c.text)}</${tag}>`
    }
    if ('calc' in c) return `<td${attrs}>${text(calc[c.calc])}</td>`
    const cls = c.wide ? ' class="grp"' : c.left ? ' class="l"' : ''
    return `<td${attrs}${cls}>${c.prefix ? esc(c.prefix) : ''}${text(values[c.in], !c.prefix)}</td>`
  }
  const widths = block.widths?.length === cols ? `<colgroup>${block.widths.map((w) => `<col style="width:${w}%">`).join('')}</colgroup>` : ''
  let html = pre + `<table class="res${widths ? ' fixed' : ''}">${widths}`
  for (const row of block.head ?? []) html += `<tr>${row.map((c) => cell(c, 'th')).join('')}</tr>`
  for (const row of rows) html += `<tr>${row.map((c) => cell(c, 'td')).join('')}</tr>`
  if (block.footKey && str(values[block.footKey])) html += `<tr><td colspan="${cols}" class="grp">${text(values[block.footKey])}</td></tr>`
  return html + '</table>' + post
}

function steelTables(key: string, lab: Values): string {
  const g = STEEL_GRADES[key]
  const brand = str(lab.steel_brand)
  const get = (i: number, f: string, d = '') => str(lab[steelKey(i, f)]) || d
  const rows: Cell[][] = []
  rowIds(lab, 'steel_count', 1).slice(0, STEEL_MAX_SAMPLES).forEach((i, at) => {
    const dia = get(i, 'dia')
    const spec = STEEL_DIAS[dia]
    rows.push([{ text: `(${String.fromCharCode(65 + at)}) ${dia ? `${dia}mm dia ` : ''}${g.label} ${brand ? `${brand} ` : ''}TMT Steel`, cs: 8, left: true, bold: true }])
    rows.push([{ text: '1' }, { text: `Sample${dia ? ` ${dia} mm dia` : ''}` }, { text: get(i, 'weight', '--') }, { text: get(i, 'uts', '--') }, { text: get(i, 'proof', '--') }, { text: get(i, 'elong', '--') },
      { text: get(i, 'bend', DEFAULT_BEND), rs: 3 }, { text: get(i, 'rebend', DEFAULT_REBEND), rs: 3 }])
    rows.push([{ text: '2' }, { text: 'As per IS Code' }, { text: spec ? String(spec.weight) : '--' }, { text: utsRequirementText(g), rs: 2 }, { text: `Not less than ${g.proofMin}`, rs: 2 }, { text: String(g.elongationMin), rs: 2 }])
    rows.push([{ text: '3' }, { text: 'Permissible Limit' }, { text: spec ? `=+/- ${spec.tolerance}%` : '--' }])
  })
  if (str(lab.steel_note)) rows.push([{ text: `*** ${str(lab.steel_note)}`, cs: 8, left: true, bold: true }])
  return table({
    title: `Test Results ( ${STEEL_STANDARD} )`,
    head: [['S.no', 'Particulars of Test', 'Weight/mtr. (kg)', 'Ultimate Tensile Stress (MPa)', '0.2% Proof Stress (MPa)', 'Elongation %', 'Bend test', 'Re-Bend Test'].map((h) => ({ text: h }))],
    rows,
  }, {}, {})
}

/** Formats without an Excel layout yet (mix designs): the screen's general table */
function generalTable(type: string, material: string, key: string, details: Rec[], lab: Values): string {
  const tpl = getTemplate(type, material, key)
  const rows = details.length ? details : [{}]
  return table({
    title: `${tpl.title} — ${tpl.standard}`,
    head: [[{ text: 'S. No.' }, ...tpl.fields.map((f) => ({ text: f.label }))]],
    rows: rows.map((r, n) => [{ text: String(n + 1) }, ...tpl.fields.map((f) => ({ text: showDate(r[f.key] ?? lab[f.key] ?? '') || '--' }))]),
  }, {}, {})
}

/** Where the QR on an approved report points: the public view on its own domain, not the software */
export const PUBLIC_REPORT_BASE = 'https://reports.namotech.in/r/'

/** QR block for approved reports that have a public link; empty otherwise */
function qrBlock(report: Rec): string {
  const token = str(report.public_token)
  if (str(report.status) !== 'Complete' || !/^[A-Za-z0-9]{16,40}$/.test(token)) return ''
  return `<div class="qr">${qrSvg(PUBLIC_REPORT_BASE + token, 19)}<div>Scan to view report</div></div>`
}

/**
 * Runs inside the report page (its source text is written there): one A4 page per report. When the sheet is taller than
 * the printable area it is shrunk (CSS zoom, used when printing and in the PDF) until it fits. Mix designs, which are
 * several pages in the Excel too, keep their pages.
 */
function fitOnePage(): void {
  const doc = document
  const fit = () => {
    const root = doc.documentElement
    const sheet = doc.querySelector('.sheet') as HTMLElement | null
    root.style.removeProperty('--fit')
    if (!sheet || doc.querySelector('.pg-break')) return
    // Measured at the print width (168 mm, like the Excel sheet), as the print lays it out
    const keep = sheet.getAttribute('style')
    sheet.style.cssText += ';width:168mm;max-width:none;padding:0;margin:0;box-shadow:none'
    const mm = 96 / 25.4
    const height = sheet.getBoundingClientRect().height
    if (keep === null) sheet.removeAttribute('style'); else sheet.setAttribute('style', keep)
    // A4 less the letterhead header (44 mm with its gap), footer (26 mm) and its print lift (6 mm): keep in step with LETTERHEAD_MM, PRINT_LIFT_MM
    const room = (297 - 44 - 26 - 6 - 2) * mm
    if (height > room) root.style.setProperty('--fit', String(Math.max(0.5, Math.floor((room / height) * 1000) / 1000)))
  }
  fit()
  window.addEventListener('load', fit)
  window.addEventListener('beforeprint', fit)
}

/** Space the letterhead takes on every page, in mm (A4 wide images): header 41 (red line at its foot) + 3 gap; footer 25 with its blue line 2 mm from its top, + 1 gap, so the report sits 3 mm inside each line and centred between them */
export const LETTERHEAD_MM = { top: 44, bottom: 26 }

/** In print the footer sits this far above the paper edge: printers cannot print the last few mm and cut the address line */
const PRINT_LIFT_MM = 6

const DRAFT_CSS = '.draft{position:fixed;left:0;right:0;top:42%;z-index:9;text-align:center;transform:rotate(-32deg);font-size:120pt;font-weight:800;letter-spacing:14px;color:rgba(200,0,0,.13);pointer-events:none}'

export function buildReportHtml(type: string, report: Rec, details: Rec[], opts: { qr?: boolean; sign?: boolean } = {}): string {
  const lab = (report.lab_data ?? {}) as Values
  const material = str(report.material_details)
  const key = str(lab._template) || resolveExcelTemplateKey(type, material)
  const format = LAB_FORMATS[key]
  const { values, calc } = format ? effectiveValues(format, lab, details) : { values: { h_temperature: '', h_humidity: '', ...lab }, calc: {} }

  // Header rows: the format's own labels and extra rows, numbered like the Excel
  const [envT, envH] = format?.envLabels ?? ['Temperature', 'Humidity']
  const header = headerRows(format).map(({ key: field, label, fallback, parts }, n) => {
    let value: string
    let cls = field === 'customer_details' || field === 'material_details' ? ' class="b"' : ''
    if (field === 'environment') {
      const temp = str(values.h_temperature), hum = str(values.h_humidity)
      const line = (name: string, v: string) => `<div class="env"><span>${esc(name)}</span><span>${esc(v)}</span></div>`
      // Two rows with a line in between, like the Excel
      if (format && (temp || hum)) return `<tr class="env-row"><th rowspan="2">${n + 1}. ${esc(label)}</th><td>${line(envT, temp)}</td></tr><tr class="env-row"><td>${line(envH, hum)}</td></tr>`
      value = text(report.environment_condition)
    } else if (parts) {
      // Machine | capacity | calibration date: boxes on one line
      const boxes = parts.filter((p) => str(values[p.key])).map((p) => `<span>${esc(p.prefix ?? '')}${esc(showDate(values[p.key]))}</span>`)
      value = boxes.length ? `<div class="parts">${boxes.join('')}</div>` : '--'
      if (boxes.length) cls = ' class="cells"'
    } else if (field.startsWith('h_')) {
      value = text(str(values[field]) || (fallback ? report[fallback] : ''))
    } else if (field === 'sample_date' || field === 'sample_tested_date' || field === 'dispatch_date') {
      value = text(showDate(report[field]) ? `Dt. ${showDate(report[field])}` : '')
    } else if (field === 'work_order_no' && /\sDt\.?\s*\S/i.test(str(report[field]))) {
      const [, no, dt] = str(report[field]).match(/^(.*?)\s+(Dt\.?\s*.*)$/i) ?? []
      value = `<div class="wo"><span>${esc(no)}</span><span>${esc(dt)}</span></div>`
    } else {
      value = text(report[field])
    }
    return `<tr><th>${n + 1}. ${esc(label)}</th><td${cls}>${value}</td></tr>`
  }).join('')

  // ULR No. (+ format suffix, e.g. /GSB-III); repeated at the top of each page of the mix designs
  const ulrDate = showDate(report.create_date) ? report.create_date : report.dispatch_date
  const ulrLabel = text(fullUlr(report.ulr_no, ulrDate)) + (format?.ulrSuffix && str(report.ulr_no) ? esc(format.ulrSuffix) : '')
  const results = format
    ? layoutBlocks(format, values).map((b) => table(b, values, calc, ulrLabel)).join('')
    : key in STEEL_GRADES ? steelTables(key, lab) : generalTable(type, material, key, details, lab)

  const date = showDate(report.dispatch_date) || showDate(report.create_date)
  const label = format?.name?.(values) ?? EXCEL_TEMPLATE_OPTIONS.find(([k]) => k === key)?.[1] ?? ''

  // Mix designs run over several pages (their own page breaks); the rest is one page, "Page No 1 of 1" like the Excel
  const pages = (results.match(/class="pg-break"/g) ?? []).length + 1

  // Not approved yet: DRAFT across every page (fixed boxes repeat on each printed page)
  const draft = str(report.status) !== 'Complete'

  return `<!doctype html><html><head><meta charset="utf-8"><title>${draft ? 'DRAFT ' : ''}Test Report ${esc(report.uid_no)}${label ? ` - ${esc(label)}` : ''}</title><style>
@page{size:A4;margin:0}
*{box-sizing:border-box}
body{margin:0;color:#000;background:#fff;font-family:Arial,"Nirmala UI","Mangal","Noto Sans Devanagari",sans-serif;font-size:8.4pt;line-height:1.15;-webkit-print-color-adjust:exact;print-color-adjust:exact}
/* Sizes, lines and spacing measured from the lab's Excel print (CC Cube.xlsx → PDF): a 168 mm wide sheet, every line
   0.75 pt; the frame and the line under the title are two such lines 1 px apart (drawn as single lines, never a CSS
   "double" border, which prints thick once the page is shrunk) */
.sheet{width:168mm}
.doc{border:1px solid #000;padding:1px}.doc-in{border:1px solid #000}
table{width:100%;border-collapse:collapse}
td,th{border:1px solid #000;padding:2px 3px;vertical-align:middle;word-wrap:break-word}
.doc tr>:first-child{border-left:0}.doc tr>:last-child{border-right:0}.info tr:first-child>td{border-top:0}
.info th{width:34%;text-align:left;font-weight:bold}
.info td,.info th{height:5.8mm;padding:1px 3px}
.info .title{font-size:12.3pt;font-weight:bold;text-align:center;height:auto;padding:1px 3px 2px;border-bottom:0;box-shadow:inset 0 -1px 0 #000,inset 0 -2px 0 #fff,inset 0 -3px 0 #000}
.info .fmt-row td,.info .meta{border-top:0;font-weight:bold;height:5mm}.info .fmt-row td{border-bottom:0;padding-bottom:0}
.meta .row{display:flex;justify-content:space-between;align-items:flex-end;gap:12px}
.wo{display:flex;gap:0}.wo span:first-child{min-width:60%;padding-right:12px}
.env{display:flex;gap:0}.env span:first-child{min-width:34mm}
.info tr.env-row td,.info tr.env-row th{height:4.2mm;padding-top:0;padding-bottom:0}
/* Machine | capacity | calibration: lines from the row's top line to its bottom line, like table cells */
.info td.cells{padding:0;position:relative}.parts{position:absolute;inset:0;display:flex}.parts span{display:flex;align-items:center;padding:0 3px;white-space:nowrap;border-left:1px solid #000}.parts span:first-child{border-left:0;flex:1}
.b{font-weight:bold}
.sec-title{font-weight:bold;text-align:center;padding:3px;font-size:8.4pt}
.subtitle{font-size:9pt;margin-top:1px}
.blk-title{font-weight:bold;text-align:center;padding:4px 3px 3px;font-size:8.4pt;border-top:1px solid #000}
/* Straight after a table its bottom line is already there: a second line would print as one dark 2 px line */
table + .blk-title,table + .blk-head{border-top:0}
table + table tr:first-child>*{border-top:0}
.blk-head{font-weight:bold;padding:4px 3px 2px;font-size:7.7pt}
.para{margin:2px 3px;font-size:7.7pt;line-height:1.3}
.blk-head,.blk-title{break-after:avoid;page-break-after:avoid}
.pg-break{break-before:page;page-break-before:always;height:0}
.pg-ulr{text-align:right;font-weight:bold;font-size:7.7pt;padding:3px}
.chart{text-align:center;padding:6px 3px;break-inside:avoid;page-break-inside:avoid}
@media screen{.pg-break{border-top:2px dashed #94a3b8;margin-top:8px}}
.res + .blk-head,.res + .para{border-top:0}
.res{font-size:8.4pt;page-break-inside:auto}.res td{height:7.6mm;padding:1px 2px}
.res.fixed{table-layout:fixed}.res tr{page-break-inside:avoid}
.res th{font-size:7.7pt;font-weight:bold;text-align:center;padding:3px 2px;height:15mm;word-wrap:normal;overflow-wrap:normal}
.res.fixed td{word-wrap:normal;overflow-wrap:normal}
.res td{text-align:center}.res td.l,.res th.l{text-align:left}.res td.grp{text-align:left;font-weight:bold;font-size:7.7pt;height:5.3mm}
.foot{padding:2mm 1px 2px;page-break-inside:avoid;font-size:7.7pt}
/* Like the Excel: the three signature lines right under the table, the QR beside them, Page No on the Note: line */
.foot-top{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
/* Printed with sign: the seal stamped over the middle of the three lines, the text showing through it like ink */
.sign-box{position:relative}.sign{position:absolute;left:8mm;top:50%;height:14mm;transform:translateY(-50%);mix-blend-mode:multiply;opacity:.9;pointer-events:none}.sign-for{font-weight:bold}.sign-name{margin-top:4mm}.sign-as{font-weight:bold;margin-top:1.5mm}
.note-row{display:flex;justify-content:space-between;align-items:baseline}
.page-no{font-weight:bold;font-size:7.7pt;padding-right:2pt}
.qr{text-align:center;font-size:6pt;line-height:1.2}.qr svg{display:block;margin:0 auto 1px}
.notes{font-size:6.1pt;margin-top:2pt}.notes p{margin:0 0 9pt}.notes .note-h{font-size:9.2pt;margin:0 0 6pt}
.end{text-align:center;font-weight:bold;font-size:8.4pt;margin-top:-2pt}
/* The letterhead N in the middle of the page behind the report, as on the letter pad (fixed in print: on every page) */
.wm{position:absolute;left:27%;top:50%;width:49%;transform:translateY(-50%);z-index:0;pointer-events:none}.lh-page{position:relative}.lh{position:relative;z-index:1}
/* Letterhead: header repeats at the top of each page (table head), footer fixed at the foot of each page */
.lh{width:100%;border-collapse:collapse}.lh>*>tr>td{border:0;padding:0}
.lh-hdr img,.lh-ftr img{display:block;width:100%}
.lh-hdr{height:${LETTERHEAD_MM.top}mm;vertical-align:top}.lh-sp{height:${LETTERHEAD_MM.bottom + PRINT_LIFT_MM}mm}
/* The report in the middle of the letterhead: across, and down between header and footer */
.lh-body>td{padding:0!important;vertical-align:middle}.sheet{margin:0 auto}
@media print{.wm{position:fixed;top:34%;transform:none}.sheet{zoom:var(--fit,1)}.lh-ftr{position:fixed;left:0;right:0;bottom:${PRINT_LIFT_MM}mm}.lh-body>td{height:${297 - LETTERHEAD_MM.top - LETTERHEAD_MM.bottom - PRINT_LIFT_MM - 1}mm}}
@media screen{body{background:#e5e7eb;padding:16px}.lh-page{max-width:210mm;margin:0 auto;background:#fff;box-shadow:0 2px 10px rgba(0,0,0,.15)}
.lh-sp{display:none}.lh-hdr{height:auto;padding-bottom:3mm!important}.lh-body>td{padding:0 0 3mm!important}}
${draft ? DRAFT_CSS : ''}</style></head><body>${draft ? '<div class="draft" aria-hidden="true">DRAFT</div>' : ''}<div class="lh-page"><img class="wm" src="${letterWatermark}" alt=""><table class="lh"><thead><tr><td class="lh-hdr"><img src="${letterHeader}" alt="Namotech Consultancy"></td></tr></thead>
<tfoot><tr><td><div class="lh-sp"></div></td></tr></tfoot><tbody><tr class="lh-body"><td>
<div class="sheet"><div class="doc"><div class="doc-in">
<table class="info">
<tr><td colspan="2" class="title">TEST REPORT${format?.subtitle ? `<div class="subtitle">${esc(format.subtitle(values))}</div>` : ''}</td></tr>
${format?.header ? '' : '<tr class="fmt-row"><td colspan="2">Format No:NCS/TR/09</td></tr>'}
<tr><td colspan="2" class="meta"><div class="row"><span class="b">${ulrLabel}</span><span class="b">Date:- ${esc(date)}</span></div></td></tr>
${header}
</table>
${results}
<div class="foot">
<div class="foot-top"><div class="sign-box">${opts.sign ? `<img class="sign" src="${letterSeal}" alt="">` : ''}
<div class="sign-for">For Namotech Consultancy Services LLP</div>
<div class="sign-name">Omendra Gupta-Managing Director</div>
<div class="sign-as">Authorized Signatory</div>
</div>${opts.qr === false ? '' : qrBlock(report)}</div>
<div class="notes"><div class="note-row"><p class="b note-h">Note:</p>${pages === 1 ? '<span class="page-no">Page No 1 of 1</span>' : ''}</div>
<p>1. ${esc(format?.note1 ?? 'Results related only to the sample (s) under test in as received condition and applicable parameter(s).')}</p>
<p>2. This Test Report shall not reproduce wholly or in part and cannot be used as evidence in the court of law without written approval of Namotech Consultancy LLP.</p>
<p>3. The sample will be stored up to one month from the date of issue of Test Report unless otherwise specified.</p></div>
<div class="end">***End of Report***</div>
</div></div></div></div>
</td></tr></tbody></table><div class="lh-ftr"><img src="${letterFooter}" alt=""></div></div><script>(${fitOnePage.toString()})()</script></body></html>`
}

/** Opens the report print in a new tab and shows the print dialog; sign: the NCS seal and signature over the signatory lines */
export async function openReportPrint(load: () => Promise<{ report: unknown; details: unknown[] }>, type: string, sign = false): Promise<void> {
  // Open the tab during the click so pop-up blockers allow it, then fill it
  const win = window.open('', '_blank')
  try {
    const { report, details } = await load()
    if (!win) throw new Error('Allow pop-ups for this site to print reports')
    win.document.open()
    win.document.write(buildReportHtml(type, report as Rec, details as Rec[], { sign }))
    win.document.close()
    addPrintBackBar(win)
    win.focus()
    win.setTimeout(() => win.print(), 400)
  } catch (err) {
    win?.close()
    throw err
  }
}
