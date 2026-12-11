/**
 * PMC: materials received, day by day, from the project's approved DPRs between two dates, on the letterhead.
 * One heading per day with its materials, then a summary per material and unit. "Save as PDF" gives the PDF.
 */
import { FOOTER_LINE, dmy, num, type MaterialDay, type MaterialRow, type PmcProject } from './pmc'
import { addPrintBackBar } from './printBack'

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

/** The days left after the filters (a day without any material left is dropped) */
export function filterDays(days: MaterialDay[], f: MaterialFilters): MaterialDay[] {
  const name = f.material.trim().toLowerCase()
  const keep = (m: MaterialRow) => (!name || m.material.toLowerCase().includes(name)) && (!f.by || m.by === f.by) && (!f.cond || m.cond === f.cond)
  return days.map((d) => ({ ...d, materials: d.materials.filter(keep) })).filter((d) => d.materials.length)
}

/** Per material and unit (names compared without case): deliveries, quantity received, of it rejected */
export function summarise(days: MaterialDay[]) {
  const rows = new Map<string, { material: string; unit: string; count: number; qty: number; rejected: number; text: boolean }>()
  for (const d of days) {
    for (const m of d.materials) {
      const key = `${m.material.trim().toLowerCase()}|${m.unit.trim().toLowerCase()}`
      const row = rows.get(key) ?? { material: m.material.trim(), unit: m.unit.trim(), count: 0, qty: 0, rejected: 0, text: false }
      row.count += 1
      row.qty += num(m.qty)
      if (m.cond === 'rejected') row.rejected += num(m.qty)
      // A quantity that is not a number ("2 trucks") is not added up
      if (m.qty.trim() && Number.isNaN(Number(m.qty.replace(/,/g, '').trim()))) row.text = true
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
h2{font-size:11pt;color:#0b2a63;margin:5mm 0 2mm}
.none{padding:8mm;text-align:center;color:#64748b;font-style:italic;border:1px dashed #b8c4d8}
.ft{margin-top:6mm;border-top:1.4px solid #0b2a63;padding-top:1.4mm;font-size:7.4pt;color:#0b2a63}
@media print{.toolbar{display:none}}
@media screen{body{background:#e5e7eb}.page{margin:16px auto;padding:10mm;box-shadow:0 2px 12px rgba(0,0,0,.18)}}
`

export function materialsHtml(project: PmcProject, from: string, to: string, f: MaterialFilters, all: MaterialDay[]): string {
  const days = filterDays(all, f)
  const img = `${window.location.origin}/letterhead/ncs-mark.png`
  const filters = [f.material.trim() ? `Material: “${f.material.trim()}”` : '', f.by ? `Supplied by: ${BY[f.by]}` : '', f.cond ? `Condition: ${COND[f.cond]}` : ''].filter(Boolean)
  // Remarks column only when some material in the report has remarks
  const rem = days.some((d) => d.materials.some((m) => (m.remarks ?? '').trim()))
  const cols = `<colgroup>${(rem ? [4, 20, 12, 8, 15, 11, 10, 20] : [4, 30, 16, 9, 16, 13, 12]).map((w) => `<col style="width:${w}%">`).join('')}</colgroup>`
  const head = `<tr><th>#</th><th>Material</th><th>Challan No.</th><th>Qty</th><th>Unit</th><th>Supplied by</th><th>Condition</th>${rem ? '<th>Remarks</th>' : ''}</tr>`
  const body = days.map((d) => `<div class="day"><div class="bar"><span>${esc(dmy(d.report_date))}</span><em>${esc(d.report_no)} · ${d.materials.length} ${d.materials.length === 1 ? 'entry' : 'entries'}</em></div>
<table>${cols}${head}${d.materials.map((m, i) => `<tr${m.cond === 'rejected' ? ' class="rej"' : ''}><td class="c">${i + 1}</td><td>${esc(m.material)}</td><td>${esc(m.challan)}</td><td class="r">${esc(m.qty)}</td><td class="c">${esc([m.unit, m.spec ?? ''].map((v) => v.trim()).filter(Boolean).join(' · '))}</td><td class="c">${esc(BY[m.by] ?? '')}</td><td class="c">${esc(COND[m.cond] ?? '')}</td>${rem ? `<td>${esc(m.remarks ?? '')}</td>` : ''}</tr>`).join('')}</table></div>`).join('')
  const sum = summarise(days)
  const summary = sum.length ? `<h2>Summary, ${esc(dmy(from))} to ${esc(dmy(to))}</h2>
<table><colgroup><col style="width:5%"><col style="width:37%"><col style="width:12%"><col style="width:14%"><col style="width:16%"><col style="width:16%"></colgroup>
<tr><th>#</th><th>Material</th><th>Unit</th><th>Deliveries</th><th>Qty received</th><th>Of it rejected</th></tr>
${sum.map((s, i) => `<tr><td class="c">${i + 1}</td><td>${esc(s.material)}</td><td class="c">${esc(s.unit)}</td><td class="c">${s.count}</td><td class="r b">${round(s.qty)}${s.text ? ' *' : ''}</td><td class="r">${s.rejected ? round(s.rejected) : '-'}</td></tr>`).join('')}</table>
${sum.some((s) => s.text) ? '<p style="font-size:7.6pt;color:#64748b">* Some quantities were written in words and are not added up; see the days above.</p>' : ''}` : ''
  const title = `Materials ${project.short_name} ${dmy(from)} to ${dmy(to)}`
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>${CSS}</style></head><body>
<div class="toolbar"><button type="button" onclick="window.print()">Print / Save as PDF</button><span>Choose “Save as PDF” as the printer to get a PDF.</span></div>
<div class="page">
<div class="hd"><div class="logo"><img src="${img}" alt=""><div><b>Namotech</b><i>CONSULTANCY</i></div></div>
<div class="tt"><h1>MATERIALS RECEIVED</h1><div>Project Management Consultancy${project.short_name ? `&nbsp; | &nbsp;${esc(project.short_name)}` : ''}</div></div></div>
<div class="meta"><span><b>Project:</b> ${esc(project.project)}</span><span><b>Client:</b> ${esc(project.client_name || '-')}</span>
<span><b>Period:</b> ${esc(dmy(from))} to ${esc(dmy(to))}</span><span><b>From:</b> approved DPRs (${days.length} ${days.length === 1 ? 'day' : 'days'})</span>${filters.length ? `<span><b>Filter:</b> ${esc(filters.join(' · '))}</span>` : ''}</div>
${body || '<div class="none">No materials in the approved DPRs of this period.</div>'}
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
