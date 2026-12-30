/**
 * PMC: materials received and work done (the usage: qty + unit of each activity), day by day, from the project's
 * approved DPRs between two dates, on the letterhead. One heading per day with both tables, then a summary of each:
 * per material and unit, and per activity and unit. "Save as PDF" gives the PDF.
 */
import { FOOTER_LINE, dmy, num, type MaterialDay, type MaterialRow, type PmcProject, type WorkDoneRow } from './pmc'
import { addPrintBackBar } from './printBack'
import { fixUnit } from './units'

export interface MaterialFilters {
  /** Part of the material's name; '' for all */
  material: string
  by: '' | 'client' | 'contractor'
  cond: '' | 'ok' | 'rejected'
}

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] as string))
const BY: Record<string, string> = { client: 'Client', contractor: 'Contractor' }
const COND: Record<string, string> = { ok: 'OK', rejected: 'Rejected' }
const round = (n: number) => String(Math.round(n * 100) / 100)

/** Work done counts as usage only with both its quantity and unit written */
const isUsage = (w: WorkDoneRow) => !!String(w.qty ?? '').trim() && !!String(w.unit ?? '').trim()

/**
 * The days left after the filters: they pick the materials received; the work done of the day stays (only its lines
 * with qty and unit). A day with neither is dropped
 */
export function filterDays(days: MaterialDay[], f: MaterialFilters): MaterialDay[] {
  const name = f.material.trim().toLowerCase()
  const keep = (m: MaterialRow) => (!name || m.material.toLowerCase().includes(name)) && (!f.by || m.by === f.by) && (!f.cond || m.cond === f.cond)
  return days.map((d) => ({ ...d, materials: d.materials.filter(keep), work: (d.work ?? []).filter(isUsage) })).filter((d) => d.materials.length || d.work.length)
}

/** The unit in the list's spelling ("Leter" → "Litre"; saved DPRs too), with its spec */
const unitText = (unit: string, spec: string) => [fixUnit(unit), (spec ?? '').trim()].filter(Boolean).join(' · ')
/** A quantity written in words ("2 trucks") is not added up */
const isText = (qty: string) => !!qty.trim() && Number.isNaN(Number(qty.replace(/,/g, '').trim()))

/** Work done per activity and unit (with its spec, e.g. M15; names compared without case): days and total quantity */
export function summariseWork(days: MaterialDay[]) {
  const rows = new Map<string, { activity: string; unit: string; days: Set<string>; qty: number; text: boolean }>()
  for (const d of days) {
    for (const w of d.work) {
      const activity = w.activity.trim() || w.package.trim()
      const unit = unitText(w.unit, w.spec)
      if (!activity && !w.qty.trim()) continue
      const key = `${activity.toLowerCase()}|${unit.toLowerCase()}`
      const row = rows.get(key) ?? { activity, unit, days: new Set<string>(), qty: 0, text: false }
      row.days.add(d.report_date)
      row.qty += num(w.qty)
      if (isText(w.qty)) row.text = true
      rows.set(key, row)
    }
  }
  return [...rows.values()].sort((a, b) => a.activity.localeCompare(b.activity))
}

/** Per material and unit (names compared without case): deliveries, quantity received, of it rejected */
export function summarise(days: MaterialDay[]) {
  const rows = new Map<string, { material: string; unit: string; count: number; qty: number; rejected: number; text: boolean }>()
  for (const d of days) {
    for (const m of d.materials) {
      const unit = fixUnit(m.unit)
      const key = `${m.material.trim().toLowerCase()}|${unit.toLowerCase()}`
      const row = rows.get(key) ?? { material: m.material.trim(), unit, count: 0, qty: 0, rejected: 0, text: false }
      row.count += 1
      row.qty += num(m.qty)
      if (m.cond === 'rejected') row.rejected += num(m.qty)
      if (isText(m.qty)) row.text = true
      rows.set(key, row)
    }
  }
  return [...rows.values()].sort((a, b) => a.material.localeCompare(b.material))
}

const CSS = `
@page{size:A4;margin:12mm 10mm 14mm}
*{box-sizing:border-box}
body{margin:0;font-family:Lato,Carlito,Calibri,'Segoe UI',Arial,sans-serif;font-size:9pt;line-height:1.25;color:#1f2937;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.toolbar{position:sticky;top:0;z-index:5;display:flex;gap:10px;align-items:center;justify-content:center;padding:10px;background:#1e293b;color:#fff;font:14px system-ui,sans-serif}
.toolbar button{font:600 14px system-ui,sans-serif;padding:8px 18px;border-radius:6px;border:0;background:#2563eb;color:#fff;cursor:pointer}
.toolbar span{opacity:.8}
.page{max-width:190mm;margin:0 auto;background:#fff}
.hd{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2.2px solid #c8102e;padding-bottom:2.4mm;margin-bottom:3mm}
.logo{display:flex;align-items:center;gap:2mm}
.logo img{height:12mm;width:auto}
.logo b{display:block;font-size:15pt;line-height:1;color:#0b2a63;font-weight:800}
.logo i{display:block;font-style:normal;font-size:7.2pt;letter-spacing:2.4px;color:#d30202;font-weight:600;margin-top:.5mm}
.tt{text-align:right}
.tt h1{margin:1mm 0 1.5mm;font-size:16pt;color:#0b2a63;font-weight:800}
.tt div{color:#d30202;font-size:9pt}
.meta{display:flex;flex-wrap:wrap;gap:1mm 6mm;margin:0 0 3mm;color:#334155}
.meta b{color:#0b2a63}
table{width:100%;border-collapse:collapse;table-layout:fixed}
td,th{border:1px solid #b8c4d8;padding:1mm 1.6mm;vertical-align:middle;word-wrap:break-word}
th{background:#e8edf6;color:#0b2a63;font-weight:700;text-align:center;font-size:8.4pt}
.c{text-align:center}
.r{text-align:right}
.b{font-weight:700}
.day{break-inside:avoid;page-break-inside:avoid;margin-bottom:3mm}
.bar{background:#0b2a63;color:#fff;font-weight:700;font-size:9.4pt;padding:1.2mm 2mm;display:flex;justify-content:space-between}
.bar em{font-weight:400;font-style:normal;color:#dbe4f3}
.rej td{color:#b91c1c}
.sub{font-weight:700;color:#0b2a63;font-size:8.6pt;margin:1.6mm 0 .8mm}
.nil td{color:#64748b;font-style:italic;text-align:center}
h2{font-size:11pt;color:#0b2a63;margin:5mm 0 2mm}
.none{padding:8mm;text-align:center;color:#64748b;font-style:italic;border:1px dashed #b8c4d8}
.ft{margin-top:6mm;border-top:1.4px solid #0b2a63;padding-top:1.4mm;font-size:7.4pt;color:#0b2a63}
@media print{.toolbar{display:none}}
@media screen{body{background:#e5e7eb}.page{margin:16px auto;padding:10mm;box-shadow:0 2px 12px rgba(0,0,0,.18)}}
`

export function materialsHtml(project: Pick<PmcProject, 'short_name' | 'project' | 'client_name'>, from: string, to: string, f: MaterialFilters, all: MaterialDay[]): string {
  const days = filterDays(all, f)
  const img = `${window.location.origin}/letterhead/ncs-mark.png`
  const filters = [f.material.trim() ? `Material: “${f.material.trim()}”` : '', f.by ? `Supplied by: ${BY[f.by]}` : '', f.cond ? `Condition: ${COND[f.cond]}` : ''].filter(Boolean)
  // Remarks column only when some material in the report has remarks
  const rem = days.some((d) => d.materials.some((m) => (m.remarks ?? '').trim()))
  const cols = `<colgroup>${(rem ? [4, 20, 12, 8, 15, 11, 10, 20] : [4, 30, 16, 9, 16, 13, 12]).map((w) => `<col style="width:${w}%">`).join('')}</colgroup>`
  const head = `<tr><th>#</th><th>Material</th><th>Challan No.</th><th>Qty</th><th>Unit</th><th>Supplied by</th><th>Condition</th>${rem ? '<th>Remarks</th>' : ''}</tr>`
  const received = (d: MaterialDay) => `<div class="sub">Materials received</div><table>${cols}${head}${d.materials.length ? d.materials.map((m, i) => `<tr${m.cond === 'rejected' ? ' class="rej"' : ''}><td class="c">${i + 1}</td><td>${esc(m.material)}</td><td>${esc(m.challan)}</td><td class="r">${esc(m.qty)}</td><td class="c">${esc(unitText(m.unit, m.spec))}</td><td class="c">${esc(BY[m.by] ?? '')}</td><td class="c">${esc(COND[m.cond] ?? '')}</td>${rem ? `<td class="c">${esc(m.remarks ?? '')}</td>` : ''}</tr>`).join('') : `<tr class="nil"><td colspan="${rem ? 8 : 7}">NA</td></tr>`}</table>`
  const workCols = '<colgroup><col style="width:4%"><col style="width:22%"><col style="width:30%"><col style="width:20%"><col style="width:10%"><col style="width:14%"></colgroup>'
  const workDone = (d: MaterialDay) => `<div class="sub">Work done (usage)</div><table>${workCols}<tr><th>#</th><th>Work Package</th><th>Activity</th><th>Location / Grid</th><th>Qty</th><th>Unit</th></tr>${d.work.length ? d.work.map((w: WorkDoneRow, i) => `<tr><td class="c">${i + 1}</td><td>${esc(w.package)}</td><td>${esc(w.activity)}</td><td>${esc(w.location)}</td><td class="r">${esc(w.qty)}</td><td class="c">${esc(unitText(w.unit, w.spec))}</td></tr>`).join('') : '<tr class="nil"><td colspan="6">NA</td></tr>'}</table>`
  const entries = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
  const body = days.map((d) => `<div class="day"><div class="bar"><span>${esc(dmy(d.report_date))}</span><em>${esc(d.report_no)} · ${entries(d.materials.length, 'material', 'materials')} · ${entries(d.work.length, 'work line', 'work lines')}</em></div>
${received(d)}${workDone(d)}</div>`).join('')
  const sum = summarise(days)
  const work = summariseWork(days)
  const workSummary = work.length ? `<div class="sub" style="margin-top:3mm">Work done (usage) per activity and unit</div>
<table><colgroup><col style="width:5%"><col style="width:47%"><col style="width:18%"><col style="width:12%"><col style="width:18%"></colgroup>
<tr><th>#</th><th>Activity</th><th>Unit</th><th>Days</th><th>Total qty</th></tr>
${work.map((w, i) => `<tr><td class="c">${i + 1}</td><td>${esc(w.activity)}</td><td class="c">${esc(w.unit)}</td><td class="c">${w.days.size}</td><td class="r b">${round(w.qty)}${w.text ? ' *' : ''}</td></tr>`).join('')}</table>` : ''
  const textNote = sum.some((s) => s.text) || work.some((w) => w.text) ? '<p style="font-size:7.6pt;color:#64748b">* Some quantities were written in words and are not added up; see the days above.</p>' : ''
  const summary = sum.length || work.length ? `<h2>Summary, ${esc(dmy(from))} to ${esc(dmy(to))}</h2>
${sum.length ? `<div class="sub">Materials received per material and unit</div>
<table><colgroup><col style="width:5%"><col style="width:37%"><col style="width:12%"><col style="width:14%"><col style="width:16%"><col style="width:16%"></colgroup>
<tr><th>#</th><th>Material</th><th>Unit</th><th>Deliveries</th><th>Qty received</th><th>Of it rejected</th></tr>
${sum.map((s, i) => `<tr><td class="c">${i + 1}</td><td>${esc(s.material)}</td><td class="c">${esc(s.unit)}</td><td class="c">${s.count}</td><td class="r b">${round(s.qty)}${s.text ? ' *' : ''}</td><td class="r">${s.rejected ? round(s.rejected) : '-'}</td></tr>`).join('')}</table>` : ''}
${workSummary}${textNote}` : ''
  const title = `Materials ${project.short_name} ${dmy(from)} to ${dmy(to)}`
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>${CSS}</style></head><body>
<div class="toolbar"><button type="button" onclick="window.print()">Print / Save as PDF</button><span>Choose “Save as PDF” as the printer to get a PDF.</span></div>
<div class="page">
<div class="hd"><div class="logo"><img src="${img}" alt=""><div><b>Namotech</b><i>CONSULTANCY</i></div></div>
<div class="tt"><h1>MATERIALS REPORT</h1><div>Project Management Consultancy${project.short_name ? `&nbsp; | &nbsp;${esc(project.short_name)}` : ''}</div></div></div>
<div class="meta"><span><b>Project:</b> ${esc(project.project)}</span><span><b>Client:</b> ${esc(project.client_name || '-')}</span>
<span><b>Period:</b> ${esc(dmy(from))} to ${esc(dmy(to))}</span><span><b>From:</b> approved DPRs (${days.length} ${days.length === 1 ? 'day' : 'days'})</span>${filters.length ? `<span><b>Filter:</b> ${esc(filters.join(' · '))}</span>` : ''}</div>
${body || '<div class="none">No materials or work done in the approved DPRs of this period.</div>'}
${summary}
<div class="ft">${esc(FOOTER_LINE)}</div>
</div></body></html>`
}

/** Opens the report in a new tab. Pass a window opened during the click so pop-ups are allowed. */
export function openMaterialsPrint(w: Window | null, html: string): void {
  if (!w) { window.alert('Allow pop-ups for this site to print the report.'); return }
  w.document.open()
  w.document.write(html)
  w.document.close()
  addPrintBackBar(w)
  w.focus()
}
