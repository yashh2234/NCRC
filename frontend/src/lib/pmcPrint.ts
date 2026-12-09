/**
 * Daily Progress Report printed like the format NCS/PMC/F-01 Rev 0: two A4 pages, logo and title on each page,
 * footer with the page number. "Save as PDF" in the print dialog gives the PDF. Not yet approved → DRAFT across it.
 */
import {
  FOOTER_LINE, FORMAT_NO, IMPACTS, QUALITY_ITEMS, WEATHER, blobToDataUrl, dayNo, dmy, photoBlob, total,
  type PmcData, type PmcProject, type ReportStatus,
} from './pmc'
import { addPrintBackBar } from './printBack'

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] as string))
/** A tick box with its label */
const cb = (on: boolean, label: string) => `<span class="cb${on ? ' on' : ''}">${on ? '✓' : ''}</span>${esc(label)}`
const cbs = (list: Array<[boolean, string]>) => `<span class="cbs">${list.map(([on, l]) => `<span>${cb(on, l)}</span>`).join('')}</span>`
const blank = (v: string, width = 10) => (v.trim() ? `<u>${esc(v)}</u>` : `<span class="ln" style="width:${width}mm"></span>`)

export interface PmcPrintInput {
  project: PmcProject
  report_no: string
  report_date: string
  status: ReportStatus
  prepared_by: string
  prepared_at: string | null
  checked_by: string
  checked_at: string | null
  data: PmcData
}

const CSS = `
@page{size:A4;margin:0}
*{box-sizing:border-box}
html,body{margin:0;padding:0}
body{font-family:Lato,Carlito,Calibri,'Segoe UI',Arial,sans-serif;font-size:8.2pt;line-height:1.2;color:#1f2937;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.toolbar{position:sticky;top:0;z-index:5;display:flex;gap:10px;align-items:center;justify-content:center;padding:10px;background:#1e293b;color:#fff;font:14px system-ui,sans-serif}
.toolbar button{font:600 14px system-ui,sans-serif;padding:8px 18px;border-radius:6px;border:0;background:#2563eb;color:#fff;cursor:pointer}
.toolbar span{opacity:.8}
.sheet{position:relative;width:210mm;height:297mm;padding:8mm 10mm 0;background:#fff;break-after:page;page-break-after:always;overflow:hidden}
.sheet:last-child{break-after:auto;page-break-after:auto}
.hd{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2.2px solid #c8102e;padding-bottom:2.4mm;margin-bottom:2.2mm}
.logo{display:flex;align-items:center;gap:2mm}
.logo img{height:12mm;width:auto}
.logo b{display:block;font-size:15pt;line-height:1;color:#0b2a63;font-weight:800;letter-spacing:-.2px}
.logo i{display:block;font-style:normal;font-size:7.2pt;letter-spacing:2.4px;color:#d30202;font-weight:600;margin-top:.5mm}
.logo small{display:block;font-size:5.6pt;letter-spacing:.6px;color:#334155;margin-top:1.6mm}
.tt{text-align:right}
.tt h1{margin:1mm 0 1.5mm;font-size:17pt;color:#0b2a63;font-weight:800;letter-spacing:.2px}
.tt div{color:#d30202;font-size:9pt}
.how{font-size:7.6pt;margin:0 0 2.5mm;color:#334155;font-style:italic}
.how b{color:#c8102e;font-style:normal}
table{width:100%;border-collapse:collapse;table-layout:fixed}
td,th{border:1px solid #b8c4d8;padding:.7mm 1.3mm;vertical-align:middle;word-wrap:break-word}
th{background:#e8edf6;color:#0b2a63;font-weight:700;text-align:center;font-size:8.2pt}
td.k{background:#e8edf6;color:#0b2a63;font-weight:700}
.info td{height:6.2mm}
.sec{margin-top:2.2mm}
.bar{background:#0b2a63;color:#fff;font-weight:700;font-size:9.2pt;padding:1mm 2mm;letter-spacing:.2px}
.bar em{font-weight:400;font-style:italic;font-size:7.6pt;margin-left:2mm;color:#dbe4f3}
.c{text-align:center}
.r{text-align:right}
.b{font-weight:700}
.cb{display:inline-block;width:2.6mm;height:2.6mm;border:.8px solid #475569;margin-right:.8mm;vertical-align:-.3mm;font-size:6.6pt;line-height:2.4mm;text-align:center;color:#0b2a63;font-weight:900}
.cbs{display:inline-flex;flex-wrap:wrap;gap:.6mm 2.2mm;color:#475569}
.cbs.col{flex-direction:column;gap:0;line-height:1.15}
.ln{display:inline-block;border-bottom:.8px solid #334155;height:3mm;vertical-align:-.6mm}
u{text-decoration:none;border-bottom:.8px solid #334155;font-weight:600}
.w td{height:7.4mm}
.mm td{height:5mm}
.two{display:grid;grid-template-columns:1fr 1fr;gap:2.4mm}
.ph{display:grid;grid-template-columns:1fr 1fr;border:1px solid #b8c4d8;border-top:0}
.ph>div{border-top:1px solid #b8c4d8}
.ph>div:nth-child(odd){border-right:1px solid #b8c4d8}
.pbox{height:57mm;display:flex;align-items:center;justify-content:center;color:#94a3b8;font-style:italic}
.pbox img{max-width:100%;max-height:57mm;object-fit:contain;display:block}
.cap{border-top:1px solid #b8c4d8;padding:1mm 1.6mm;font-size:7.8pt;color:#475569;background:#f8fafc}
.sig{margin-top:3mm}
.sig td{height:8mm;vertical-align:top}
.ft{position:absolute;left:10mm;right:10mm;bottom:7mm;border-top:1.4px solid #0b2a63;padding-top:1.4mm;display:flex;justify-content:space-between;font-size:7.4pt;color:#0b2a63}
.in{width:100%}
.draft{position:absolute;top:42%;left:0;right:0;text-align:center;font:800 90pt Arial,sans-serif;color:rgba(200,16,46,.08);transform:rotate(-30deg);pointer-events:none}
@media print{.toolbar{display:none}}
@media screen{body{background:#e5e7eb}.sheet{margin:16px auto;box-shadow:0 2px 12px rgba(0,0,0,.18)}}
`

function header(p: PmcProject, img: (n: string) => string): string {
  return `<div class="hd"><div class="logo"><img src="${img('ncs-mark.png')}" alt=""><div><b>Namotech</b><i>CONSULTANCY</i><small>Engineering | Design | Audits | Testing</small></div></div>
<div class="tt"><h1>DAILY PROGRESS REPORT</h1><div>Project Management Consultancy${p.short_name ? `&nbsp; | &nbsp;${esc(p.short_name)}` : ''}</div></div></div>`
}
const footer = (page: number) => `<div class="ft"><span>${esc(FOOTER_LINE)}</span><span>${esc(FORMAT_NO)}&nbsp; | &nbsp;Page ${page} of 2</span></div>`
const bar = (no: number, title: string, hint = '') => `<div class="bar">${no}&nbsp; ${esc(title)}${hint ? `<em>${esc(hint)}</em>` : ''}</div>`
const tri = (v: string) => cbs([[v === 'yes', 'Yes'], [v === 'no', 'No'], [v === 'na', 'NA']])

function pageOne(r: PmcPrintInput): string {
  const { project: p, data: d } = r
  const day = dayNo(p.start_date, r.report_date)
  const [mDay, mMonth, mYear] = (dmy(r.report_date).match(/^(\d{2})\/(\d{2})\/(\d{4})$/) ?? []).slice(1)
  const info = `<table class="info"><colgroup><col style="width:13%"><col style="width:19%"><col style="width:9%"><col style="width:22%"><col style="width:13%"><col style="width:24%"></colgroup>
<tr><td class="k">Project</td><td colspan="5">${esc(p.project)}</td></tr>
<tr><td class="k">Client</td><td colspan="2">${esc(p.client_name)}</td><td class="k">PMC</td><td colspan="2">${esc(p.pmc_name)}</td></tr>
<tr><td class="k">Report No.</td><td>${esc(r.report_no || 'DPR / ______')}</td><td class="k">Date</td><td>${mDay ? `${mDay} / ${mMonth} / ${mYear}` : '____ / ____ / 20____'}</td><td class="k">Day No.</td><td>${day !== null ? `<b>${day}</b>` : '______'} <span style="color:#64748b">(from Commencement)</span></td></tr>
<tr><td class="k">Weather</td><td colspan="3">${cbs(WEATHER.map((w) => [d.weather.includes(w), w]))}</td><td class="k">Work stopped?</td><td>${cbs([[d.stopped === 'no', 'No'], [d.stopped === 'yes', 'Yes:']])} ${blank(d.stopped === 'yes' ? d.stopped_hours : '', 8)} hrs</td></tr></table>`

  const team = d.team.map((t, i) => `<tr><td class="b">${esc(t.position)}</td><td>${esc(t.name)}</td><td>${i < 2
    ? cbs([[t.status === 'present', 'Present'], [t.status === 'absent', 'Absent'], [t.status === 'leave', 'Leave']])
    : cbs([[t.status === 'visited', 'Visited today'], [t.status === 'no_visit', 'No visit']])}</td><td class="c">${esc(t.in)}</td><td class="c">${esc(t.out)}</td><td>${esc(t.remarks)}</td></tr>`).join('')

  const work = d.work.map((w, i) => `<tr><td>${i + 1}</td><td>${w.other ? `Other: ${blank(w.package, 30)}` : esc(w.package)}</td><td>${esc(w.activity)}</td><td>${esc(w.location)}</td><td class="c">${esc(w.qty)}</td><td class="c">${esc(w.unit)}</td><td>${cbs([[w.status === 'on_time', 'On time'], [w.status === 'delayed', 'Delayed']]).replace('cbs', 'cbs col')}</td></tr>`).join('')

  const man = d.manpower.map((m) => `<tr><td>${esc(m.cat)}</td><td class="c">${esc(m.civil)}</td><td class="c">${esc(m.peb)}</td><td class="c">${esc(m.others)}</td><td class="c b">${total([m.civil, m.peb, m.others])}</td></tr>`).join('')
  const manTotal = `<tr><td class="b">TOTAL</td><td class="c b">${total(d.manpower.map((m) => m.civil))}</td><td class="c b">${total(d.manpower.map((m) => m.peb))}</td><td class="c b">${total(d.manpower.map((m) => m.others))}</td><td class="c b">${total(d.manpower.flatMap((m) => [m.civil, m.peb, m.others]))}</td></tr>`
  const mac = d.machinery.map((m) => `<tr><td>${esc(m.name)}</td><td class="c">${esc(m.nos)}</td><td class="c">${esc(m.hours)}</td></tr>`).join('')
  const macTotal = `<tr><td class="b">TOTAL</td><td class="c b">${total(d.machinery.map((m) => m.nos))}</td><td class="c b">${total(d.machinery.map((m) => m.hours))}</td></tr>`

  const mat = d.materials.map((m) => `<tr><td>${esc(m.material)}</td><td>${esc(m.challan)}</td><td class="c">${esc(m.qty)}</td><td class="c">${esc(m.unit)}</td><td>${cbs([[m.by === 'client', 'Client'], [m.by === 'contractor', 'Contractor']])}</td><td>${cbs([[m.cond === 'ok', 'OK'], [m.cond === 'rejected', 'Rejected']])}</td></tr>`).join('')

  return `<div class="in">${header(p, imgOf)}
<p class="how"><b>How to fill:</b> Tick the boxes, write quantities with units, leave unused rows blank. Attach at least 4 date-stamped photos. Site Engineer prepares, Project Manager checks, then email it to the Client's representative the same day${p.agreement_ref ? ` (${esc(p.agreement_ref)})` : ''}.</p>
${info}
<div class="sec">${bar(1, 'PMC TEAM ATTENDANCE', p.site_hours ? `Site hours ${p.site_hours}` : '')}
<table><colgroup><col style="width:16%"><col style="width:20%"><col style="width:29%"><col style="width:7%"><col style="width:7%"><col style="width:21%"></colgroup>
<tr><th>Position</th><th>Name</th><th>Attendance</th><th>In</th><th>Out</th><th>Substitute / Remarks</th></tr>${team}</table></div>
<div class="sec">${bar(2, 'WORK DONE TODAY', 'Write what was done, where and how much')}
<table class="w"><colgroup><col style="width:3.5%"><col style="width:28%"><col style="width:31%"><col style="width:13%"><col style="width:6%"><col style="width:6%"><col style="width:12.5%"></colgroup>
<tr><th>#</th><th>Work Package</th><th>Activity Done Today</th><th>Location / Grid</th><th>Qty</th><th>Unit</th><th>Status</th></tr>${work}</table></div>
<div class="sec">${bar(3, 'MANPOWER & MACHINERY ON SITE', 'Write numbers; total at the bottom')}
<div class="two"><table class="mm"><colgroup><col style="width:36%"><col style="width:18%"><col style="width:18%"><col style="width:14%"><col style="width:14%"></colgroup>
<tr><th>Category</th><th>Civil Contractor</th><th>PEB Contractor</th><th>Others</th><th>Total</th></tr>${man}${manTotal}</table>
<table class="mm"><colgroup><col style="width:56%"><col style="width:22%"><col style="width:22%"></colgroup><tr><th>Machinery</th><th>Nos.</th><th>Hours</th></tr>${mac}${macTotal}</table></div></div>
<div class="sec">${bar(4, 'MATERIALS RECEIVED TODAY', 'Check challan, quantity and quality on arrival')}
<table class="mm"><colgroup><col style="width:24%"><col style="width:16%"><col style="width:8%"><col style="width:8%"><col style="width:24%"><col style="width:20%"></colgroup>
<tr><th>Material</th><th>Challan No.</th><th>Qty</th><th>Unit</th><th>Supplied by</th><th>Condition</th></tr>${mat}</table></div></div>
${footer(1)}`
}

let imgOf = (n: string) => n

/** A page with more text than the format has room for is made a little smaller, so the DPR stays on 2 sheets */
const FIT = `(function(){function fit(){var t=document.createElement('div');t.style.cssText='position:absolute;height:100mm;visibility:hidden';document.body.appendChild(t);var mm=t.offsetHeight/100;t.remove();
document.querySelectorAll('.sheet .in').forEach(function(el){el.style.zoom='';var room=(297-8-15)*mm,h=el.scrollHeight;if(h>room)el.style.zoom=String(Math.max(.6,room/h))})}
fit();window.addEventListener('load',fit);document.querySelectorAll('img').forEach(function(i){i.addEventListener('load',fit)})})()`

function pageTwo(r: PmcPrintInput, photos: Map<string, string>): string {
  const { project: p, data: d } = r
  const quality = d.quality.map((q, i) => {
    const extra = QUALITY_ITEMS[i]?.extra
    return `<tr><td>${esc(q.item)}${extra ? `&nbsp; ${extra}: ${blank(q.extra, 10)}` : ''}</td><td>${tri(q.status)}</td></tr>`
  }).join('')
  const safety = d.safety.map((s) => `<tr><td>${esc(s.item)}</td><td>${tri(s.status)}</td></tr>`).join('')
  const issues = d.issues.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.issue)}</td><td>${cbs(IMPACTS.map((m) => [x.impact.includes(m), m]))}</td><td>${esc(x.by)}</td><td>${esc(x.needed)}</td></tr>`).join('')
  const plan = d.plan.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.activity)}</td><td>${esc(x.location)}</td><td>${esc(x.contractor)}</td><td>${cbs([[x.insp === 'yes', 'Yes'], [x.insp === 'no', 'No']])}</td></tr>`).join('')
  const pics = d.photos.slice(0, 4).map((x, i) => {
    const src = x.file ? photos.get(x.file) : ''
    return `<div><div class="pbox">${src ? `<img src="${src}" alt="">` : `Photo ${i + 1}`}</div><div class="cap">Photo ${i + 1}:&nbsp; Location ${blank(x.location, 22)}&nbsp;&nbsp; Activity ${blank(x.activity, 34)}</div></div>`
  }).join('')
  const extraPics = d.photos.slice(4).filter((x) => x.file && photos.get(x.file))
  const more = extraPics.length ? `<div class="ph" style="border-top:1px solid #b8c4d8;margin-top:2mm">${extraPics.map((x, i) => `<div><div class="pbox"><img src="${photos.get(x.file)}" alt=""></div><div class="cap">Photo ${i + 5}:&nbsp; Location ${blank(x.location, 22)}&nbsp;&nbsp; Activity ${blank(x.activity, 34)}</div></div>`).join('')}</div>` : ''
  const date = (iso: string | null) => (iso ? dmy(iso.slice(0, 10)) : '')
  return `<div class="in">${header(p, imgOf)}
<div class="sec" style="margin-top:0">${bar(5, 'QUALITY & SAFETY CHECK', 'Tick one box per line')}
<div class="two"><table class="mm"><colgroup><col style="width:64%"><col style="width:36%"></colgroup><tr><th>Quality</th><th>Status</th></tr>${quality}<tr><td class="k">Remarks:</td><td>${esc(d.quality_remarks)}</td></tr></table>
<table class="mm"><colgroup><col style="width:64%"><col style="width:36%"></colgroup><tr><th>Safety</th><th>Status</th></tr>${safety}<tr><td class="k">Remarks:</td><td>${esc(d.safety_remarks)}</td></tr></table></div></div>
<div class="sec">${bar(6, 'ISSUES, HOLD-UPS & DECISIONS NEEDED', 'Drawings, material, labour, weather, Client approvals')}
<table class="w"><colgroup><col style="width:3.5%"><col style="width:40%"><col style="width:25%"><col style="width:15%"><col style="width:16.5%"></colgroup>
<tr><th>#</th><th>Issue / Hold-up</th><th>Impact</th><th>Action by</th><th>Needed by</th></tr>${issues}</table></div>
<div class="sec">${bar(7, 'PLAN FOR TOMORROW')}
<table class="mm"><colgroup><col style="width:3.5%"><col style="width:40%"><col style="width:16%"><col style="width:20%"><col style="width:20.5%"></colgroup>
<tr><th>#</th><th>Planned Activity</th><th>Location</th><th>Contractor</th><th>Inspection Needed?</th></tr>${plan}</table></div>
<div class="sec">${bar(8, 'SITE PHOTOGRAPHS', 'Date-stamped photos; one line caption each')}<div class="ph">${pics}</div>${more}</div>
<table class="sig"><colgroup><col style="width:33.3%"><col style="width:33.3%"><col style="width:33.4%"></colgroup>
<tr><th style="background:#0b2a63;color:#fff">Prepared by – Site Engineer</th><th style="background:#0b2a63;color:#fff">Checked by – Project Manager</th><th style="background:#0b2a63;color:#fff">Received by – Client Representative</th></tr>
<tr><td>Name: <b>${esc(r.prepared_by)}</b></td><td>Name: <b>${esc(r.checked_by)}</b></td><td>Name: <b>${esc(p.client_rep)}</b></td></tr>
<tr><td>Sign: <span style="display:inline-block;width:24mm"></span> Date: ${esc(date(r.prepared_at))}</td><td>Sign: <span style="display:inline-block;width:24mm"></span> Date: ${esc(date(r.checked_at))}</td><td>Sign: <span style="display:inline-block;width:24mm"></span> Date:</td></tr></table></div>
${footer(2)}`
}

export async function pmcPhotos(data: PmcData, reportId: number | null): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  await Promise.all(data.photos.filter((x) => x.file).map(async (x) => {
    try { out.set(x.file, await blobToDataUrl(await photoBlob(x.file, reportId))) } catch { /* left out of the print */ }
  }))
  return out
}

export function pmcReportHtml(r: PmcPrintInput, photos: Map<string, string>): string {
  const origin = window.location.origin
  imgOf = (name: string) => `${origin}/letterhead/${name}`
  const draft = r.status !== 'approved' ? '<div class="draft">DRAFT</div>' : ''
  const title = ['DPR', r.report_no.replace(/^DPR\/?/, ''), dmy(r.report_date)].filter(Boolean).join(' ')
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>${CSS}</style></head><body>
<div class="toolbar"><button type="button" onclick="window.print()">Print / Save as PDF</button><span>Choose “Save as PDF” as the printer to get a PDF. Paper: A4, margins: none, background graphics on.</span></div>
<div class="sheet">${draft}${pageOne(r)}</div>
<div class="sheet">${draft}${pageTwo(r, photos)}</div>
<script>${FIT}</script>
</body></html>`
}

/** Opens the DPR in a new tab, ready to print. Pass a window opened during the click so pop-ups are allowed. */
export async function openPmcPrint(r: PmcPrintInput, reportId: number | null, target?: Window | null): Promise<void> {
  const w = target ?? window.open('', '_blank')
  if (!w) { window.alert('Allow pop-ups for this site to print the report.'); return }
  w.document.open()
  w.document.write('<p style="font:16px system-ui;padding:24px">Preparing the report…</p>')
  w.document.close()
  const photos = await pmcPhotos(r.data, reportId)
  w.document.open()
  w.document.write(pmcReportHtml(r, photos))
  w.document.close()
  addPrintBackBar(w)
  w.focus()
}
