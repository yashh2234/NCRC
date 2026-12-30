/**
 * Daily Progress Report printed like the format NCS/PMC/F-01 Rev 0: two A4 pages, logo and title on each page,
 * footer with the page number, the N mark faint on every page. "Save as PDF" in the print dialog gives the PDF. Not yet approved → DRAFT across it.
 */
import { fixUnit } from './units'
import { qrSvg } from './qrSvg'
import {
  SENIOR_PM, workHours, WEATHER, blobToDataUrl, dayNo, dmy, isBlankWork, photoBlob, total,
  type PmcData, type PmcProject, type ReportStatus,
} from './pmc'
import { addPrintBackBar, waitingHtml } from './printBack'
import type { DayPour } from './pmcPour'
import { COMPANIES, SERVICES } from './bills'
import { FONT_URL } from './quotationPrint'

export const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] as string))
/** A tick box with its label */
const cb = (on: boolean, label: string) => `<span class="cb${on ? ' on' : ''}">${on ? '✓' : ''}</span>${esc(label)}`
export const cbs = (list: Array<[boolean, string]>) => `<span class="cbs">${list.map(([on, l]) => `<span>${cb(on, l)}</span>`).join('')}</span>`
/** Unit and the spec typed after it, in one box: "m³ · M25" */
const unitOf = (unit: string, spec: string) => esc([fixUnit(unit), (spec ?? '').trim()].filter(Boolean).join(' · '))
/** "12°C / 26°C"; a side not written stays blank */
const tempText = (min: string, max: string) => (min.trim() || max.trim() ? [min, max].map((v) => (v.trim() ? `${esc(v.trim())}°C` : '–')).join(' / ') : '')
const blank = (v: string, width = 10) => (v.trim() ? `<u>${esc(v)}</u>` : `<span class="ln" style="width:${width}mm"></span>`)

export interface PmcPrintInput {
  project: PmcProject
  /** Approved: key of its public link, drawn as a QR on page 1 */
  public_token?: string | null
  report_no: string
  report_date: string
  status: ReportStatus
  prepared_by: string
  prepared_at: string | null
  data: PmcData
  /** The signed pour cards of its date: a short box under Work Done Today */
  pours?: DayPour[]
}

export const PMC_PRINT_CSS = `
@page{size:A4;margin:0}
*{box-sizing:border-box}
html,body{margin:0;padding:0}
:root{--brand:#092765;--accent:#D30202;--tint:#F1F4F8;--tint-2:#F8FAFC;--line:#D5DCE4;--line-2:#E7EBF0;--muted:#6A7889;--text2:#3F4B5A}
body{font-family:"Inter","Segoe UI",Roboto,Arial,sans-serif;font-size:7.9pt;line-height:1.35;color:#14213D;-webkit-print-color-adjust:exact;print-color-adjust:exact;-webkit-text-size-adjust:100%;text-size-adjust:100%}
.toolbar{position:sticky;top:0;z-index:5;display:flex;gap:10px;align-items:center;justify-content:center;padding:10px;background:#1e293b;color:#fff;font:14px system-ui,sans-serif}
.toolbar button{font:600 14px system-ui,sans-serif;padding:8px 18px;border-radius:6px;border:0;background:#2563eb;color:#fff;cursor:pointer}
.toolbar span{opacity:.8}
.sheet{position:relative;width:210mm;height:297mm;padding:11mm 12mm 7mm;background:#fff;break-after:page;page-break-after:always;overflow:hidden;display:flex;flex-direction:column}
/* The page's text: whatever room is left above the footer (made smaller to fit, never under the footer) */
.body{position:relative;flex:1 1 auto;min-height:0;overflow:hidden;z-index:1}
.sheet:last-child{break-after:auto;page-break-after:auto}
/* As on the quotations: brand bar with the red line under it */
.brandbar{position:absolute;top:0;left:0;right:0;height:4.5mm;background:var(--brand)}
.brandbar::after{content:"";position:absolute;left:0;right:0;bottom:-1.2mm;height:1.2mm;background:var(--accent)}
.header{display:flex;justify-content:space-between;align-items:flex-start;gap:6mm;padding-top:2mm}
.company{flex:1;display:flex;gap:3.5mm;align-items:flex-start;min-width:0}
.company>div{min-width:0}
.logo{width:23mm;height:17mm;object-fit:contain;object-position:left top;flex:none}
.company-name{font-size:11pt;font-weight:700;color:var(--brand);margin:0 0 .8mm;line-height:1.2;white-space:nowrap}
.company-line{color:var(--text2);font-size:7.4pt;line-height:1.35}
.doc-title{text-align:right;flex:0 0 auto}
.doc-title h1.long{font-size:12.5pt;letter-spacing:.6px}
.doc-title h1{margin:0;padding-bottom:1.2mm;border-bottom:2.5px solid var(--accent);display:inline-block;white-space:nowrap;font-size:14pt;font-weight:800;letter-spacing:1px;color:var(--brand);line-height:1.1}
.doc-title .sub{margin-top:2mm;font-size:8pt;line-height:1.35;color:var(--muted)}
.doc-title .sub b{color:#14213D;font-size:9pt}
.rule{border:0;border-top:1px solid var(--line);margin:3.5mm 0 4mm}
.hqr{flex:none;text-align:center;font-size:5.6pt;line-height:1.15;color:var(--muted);margin-top:-1mm}
.hqr svg{display:block;margin:0 auto .6mm}
.sigqr{display:flex;align-items:center;justify-content:space-between;gap:5mm;margin-top:6mm;break-inside:avoid}
.sigqr--center{position:relative;justify-content:center}
.sigqr--center>.sqr{position:absolute;right:0;top:50%;transform:translateY(-50%)}
.sigqr>table,.sigqr>.sigs{flex:1 1 auto;margin-top:0!important}
.sqr{flex:none;text-align:center;font-size:6pt;line-height:1.2;color:var(--muted)}
.sqr svg{display:block;margin:0 auto .8mm}
table{width:100%;border-collapse:collapse;table-layout:fixed}
td,th{border:1px solid var(--line);padding:.9mm 1.5mm;vertical-align:middle;word-wrap:break-word}
th{background:var(--brand);color:#fff;font-weight:600;text-align:center;font-size:7pt;text-transform:uppercase;letter-spacing:.5px;border-color:var(--brand)}
td.k{background:var(--tint);color:var(--muted);font-weight:600}
.info td{height:6.4mm}
.info td:not(.k){font-weight:600}
.sec{margin-top:5mm}
/* Section title: tinted, red stripe on the left (as the quotation's subject line) */
.bar{display:flex;align-items:baseline;gap:2.5mm;background:var(--tint);border-left:3px solid var(--accent);padding:1.5mm 3mm;margin-bottom:2mm;color:var(--brand);font-weight:700;font-size:8.6pt;text-transform:uppercase;letter-spacing:1px}
.bar .no{color:var(--accent)}
.bar em{margin-left:auto;font-weight:400;font-style:italic;font-size:7.2pt;color:var(--muted);text-transform:none;letter-spacing:0}
.c{text-align:center}
.r{text-align:right}
.nw{white-space:nowrap}
.b{font-weight:700}
.cb{display:inline-block;width:2.6mm;height:2.6mm;border:.8px solid #64748b;border-radius:.4mm;margin-right:.8mm;vertical-align:-.3mm;font-size:6.4pt;line-height:2.4mm;text-align:center;color:#fff;font-weight:900;background:#fff}
.cb.on{background:var(--brand);border-color:var(--brand)}
.cbs{display:inline-flex;flex-wrap:wrap;gap:.6mm 2.2mm;color:var(--text2)}
.cbs.col{flex-direction:column;gap:0;line-height:1.2}
.ln{display:inline-block;border-bottom:.8px solid #334155;height:3mm;vertical-align:-.6mm}
u{text-decoration:none;border-bottom:.8px solid #334155;font-weight:600}
.w td{height:7.4mm}
.mm td{height:5mm}
tr.tot td{background:var(--tint);font-weight:700;color:var(--brand)}
.two{display:grid;grid-template-columns:1fr 1fr;gap:4mm}
.ph{display:grid;grid-template-columns:1fr 1fr;border:1px solid var(--line);border-top:0}
.ph>div{border-top:1px solid var(--line)}
.ph>div:nth-child(odd){border-right:1px solid var(--line)}
.pbox{height:57mm;display:flex;align-items:center;justify-content:center;color:#94a3b8;font-style:italic;background:#fff}
.pbox img{max-width:100%;max-height:57mm;object-fit:contain;display:block}
/* Up to 4 photos have the page to themselves */
.ph.big .pbox{height:92mm}
.ph.big .pbox img{max-height:92mm}
.cap{border-top:1px solid var(--line);padding:1mm 1.6mm;font-size:7.6pt;color:var(--text2);background:var(--tint-2)}
.sig{margin-top:4mm}
.sig td{height:8mm;vertical-align:top}
.sig--daily td{height:8.5mm;vertical-align:middle}
/* Footer as on the quotations: light box, services in brand colour, page number */
.ft{position:relative;z-index:1;flex:none;margin-top:3mm;padding:2.2mm 4mm;border-radius:2mm;background:var(--tint);display:grid;gap:.8mm;font-size:7.4pt;color:#5B6878}
.ft .services{color:var(--brand);font-weight:600;text-align:center;letter-spacing:.3px}
.ft .services i{color:var(--accent);font-style:normal;padding:0 1.5mm}
.ft .meta{display:flex;justify-content:space-between}
.in{width:100%;transform-origin:0 0}
/* The N mark, faint, in the middle of every page */
.wm{position:absolute;left:50%;top:53%;width:115mm;transform:translate(-50%,-50%);opacity:.05;pointer-events:none;z-index:2}
.draft{position:absolute;top:42%;left:0;right:0;text-align:center;font:800 90pt Arial,sans-serif;color:rgba(211,2,2,.08);transform:rotate(-30deg);pointer-events:none;z-index:3}
@media print{.toolbar{display:none}}
@media screen{body{background:#e5e7eb}.sheet{margin:16px auto;box-shadow:0 2px 12px rgba(0,0,0,.18)}}
`

/** NCS LLP's header, as on its quotations (no GSTIN / PAN on a site report) */
const CO = COMPANIES.ncs
/** Where the QR on an approved PMC print points: the public view on its own domain (d daily, w weekly, v site visit, s schedule, m monthly, p pour card) */
export const PMC_PUBLIC_BASE = 'https://reports.namotech.in/'
export const pmcPublicUrl = (kind: 'd' | 'w' | 'v' | 's' | 'm' | 'p', token: string | null | undefined) =>
  token && /^[A-Za-z0-9]{16,40}$/.test(token) ? `${PMC_PUBLIC_BASE}${kind}/${token}` : ''

/** The sign-off box with the QR of the public link at the right edge (approved prints); `center` keeps a narrow box in the middle of the page */
export function withQr(sign: string, url: string, center = false): string {
  return url ? `<div class="sigqr${center ? ' sigqr--center' : ''}">${sign}<div class="sqr">${qrSvg(url, 20)}Scan to view</div></div>` : sign
}

/** The print's header; `qr` (a public link) adds its QR code at the right */
export function header(p: PmcProject, img: (n: string) => string, title = 'DAILY PROGRESS REPORT', qr = ''): string {
  return `<div class="header"><div class="company"><img class="logo" src="${img(CO.logo)}" alt="" onerror="this.remove()"><div>
<div class="company-name">${esc(CO.name)}</div><div class="company-line">${esc(CO.address)}</div>
<div class="company-line">Ph: ${esc(CO.phones.join(' / '))} &nbsp;|&nbsp; ${esc(CO.email)} &nbsp;|&nbsp; ${esc(CO.website)}</div></div></div>
<div class="doc-title"><h1${title.length > 21 ? ' class="long"' : ''}>${esc(title)}</h1><div class="sub">Project Management Consultancy${p.short_name ? `<br><b>${esc(p.short_name)}</b>` : ''}</div></div>${qr ? `<div class="hqr">${qrSvg(qr, 16)}Scan to view</div>` : ''}</div><hr class="rule">`
}
let footerNo = ''
/** The footer of a PMC print page: services, report number, name and page number */
export const pmcFooter = (no: string, name: string, page: number, pages: number) => `<div class="ft"><div class="services">${SERVICES.map(esc).join('<i>•</i>')}</div><div class="meta"><span>${esc(no)}</span><span>${esc(name)}</span><span>Page ${page} of ${pages}</span></div></div>`
const footer = (page: number) => pmcFooter(footerNo, 'Daily Progress Report', page, 2)
export const bar = (no: number, title: string, hint = '') => `<div class="bar"><span class="no">${String(no).padStart(2, '0')}</span><span>${esc(title)}</span>${hint ? `<em>${esc(hint)}</em>` : ''}</div>`

function pageOne(r: PmcPrintInput): string {
  const { project: p, data: d } = r
  const day = d.day_no ? Number(d.day_no) : dayNo(p.start_date, r.report_date)
  const [mDay, mMonth, mYear] = (dmy(r.report_date).match(/^(\d{2})\/(\d{2})\/(\d{4})$/) ?? []).slice(1)
  const info = `<table class="info"><colgroup><col style="width:13%"><col style="width:19%"><col style="width:9%"><col style="width:22%"><col style="width:13%"><col style="width:24%"></colgroup>
<tr><td class="k">Project</td><td colspan="5">${esc(p.project)}</td></tr>
<tr><td class="k">Client</td><td colspan="2">${esc(p.client_name)}</td><td class="k">PMC</td><td colspan="2">${esc(p.pmc_name)}</td></tr>
<tr><td class="k">Contractor</td><td colspan="5">${esc(d.contractor)}</td></tr>
<tr><td class="k">Report No.</td><td>${esc(r.report_no || 'DPR / ______')}</td><td class="k">Date</td><td>${mDay ? `${mDay} / ${mMonth} / ${mYear}` : '____ / ____ / 20____'}</td><td class="k">Day No.</td><td>${day !== null ? `<b>${day}</b>` : '______'} <span style="color:#64748b">(from Commencement)</span></td></tr>
<tr><td class="k">Site Work Started</td><td>${esc(d.work_start)}</td><td class="k">Site Work Ended</td><td>${esc(d.work_end)}</td><td class="k">Working Hours</td><td>${esc(workHours(d.work_start, d.work_end))}</td></tr>
<tr><td class="k">Weather</td><td colspan="5">${cbs(WEATHER.map((w) => [d.weather.includes(w), w]))}</td></tr>
<tr><td class="k">Temp (Min / Max)</td><td>${tempText(d.temp_min, d.temp_max)}</td><td colspan="4" style="font-weight:400"><span style="color:var(--muted);font-weight:600">Site Remarks:</span> <b>${d.weather_remarks.split('\n').filter((x) => x.trim()).map(esc).join('<br>')}</b></td></tr>
<tr><td class="k">Safety Observation</td><td colspan="2">${esc(d.safety)}</td><td class="k">Incident Log</td><td colspan="2">${esc(d.incident)}</td></tr></table>`

  const team = d.team.map((t) => `<tr><td class="b">${esc(t.position)}</td><td>${esc(t.name)}</td><td>${t.position !== SENIOR_PM
    ? cbs([[t.status === 'present', 'Present'], [t.status === 'absent', 'Absent'], [t.status === 'leave', 'Leave']])
    : cbs([[t.status === 'visited', 'Visited today'], [t.status === 'no_visit', 'No visit']])}</td><td class="c">${esc(t.in)}</td><td class="c">${esc(t.out)}</td><td>${esc(t.remarks)}</td></tr>`).join('')

  const done = d.work.filter((w) => !isBlankWork(w))
  const work = !done.length ? '<tr><td colspan="7" class="c" style="color:#64748b;font-style:italic">Nil</td></tr>' : done.map((w, i) => `<tr><td>${i + 1}</td><td>${esc(w.package)}</td><td>${esc(w.activity)}</td><td>${esc(w.location)}</td><td class="c nw">${esc(w.qty)}</td><td class="c">${unitOf(w.unit, w.spec)}</td><td>${cbs([[w.status === 'on_time', 'On time'], [w.status === 'delayed', 'Delayed']]).replace('cbs', 'cbs col')}</td></tr>`).join('')

  const cols = d.man_cols
  const man = d.manpower.map((m) => `<tr><td>${esc(m.cat)}</td>${cols.map((_, k) => `<td class="c">${esc(m.n[k] ?? '')}</td>`).join('')}<td class="c b">${total(m.n)}</td></tr>`).join('')
  const manTotal = `<tr class="tot"><td class="b">TOTAL</td>${cols.map((_, k) => `<td class="c b">${total(d.manpower.map((m) => m.n[k] ?? ''))}</td>`).join('')}<td class="c b">${total(d.manpower.flatMap((m) => m.n))}</td></tr>`
  const colWidth = 50 / Math.max(1, cols.length)
  // Machinery not ticked: no machinery table, and manpower takes the whole width
  const manTable = `<table class="mm"><colgroup><col style="width:36%">${cols.map(() => `<col style="width:${colWidth}%">`).join('')}<col style="width:14%"></colgroup>
<tr><th>Category</th>${cols.map((c) => `<th>${esc(c)}</th>`).join('')}<th>Total</th></tr>${man}${manTotal}</table>`
  const mac = d.machinery.map((m) => `<tr><td>${esc(m.name)}</td><td class="c">${esc(m.nos)}</td><td class="c">${esc(m.hours)}</td></tr>`).join('')
  const macTotal = `<tr class="tot"><td class="b">TOTAL</td><td class="c b">${total(d.machinery.map((m) => m.nos))}</td><td class="c b">${total(d.machinery.map((m) => m.hours))}</td></tr>`

  // Remarks column only when a material has remarks
  const matRem = d.materials.some((m) => (m.remarks ?? '').trim())
  const matDone = d.materials.filter((m) => [m.material, m.challan, m.qty, m.unit, m.spec, m.by, m.cond, m.remarks].some((x) => String(x ?? '').trim()))
  const pours = r.pours?.length ? `<div style="margin-top:1.5mm;padding:1.2mm 2mm;border:1px solid var(--line);background:var(--tint-2);font-size:7.4pt"><b style="color:var(--brand)">Concrete pours today:</b> ${r.pours.map((c) => esc([c.report_no, c.element, c.location, c.grade, c.qty ? `${c.qty} cum${c.poured ? '' : ' (est.)'}` : ''].filter(Boolean).join(' · '))).join(' &nbsp;|&nbsp; ')}</div>` : ''
  const mat = !matDone.length ? `<tr><td colspan="${matRem ? 7 : 6}" class="c" style="color:#64748b;font-style:italic">Nil</td></tr>` : matDone.map((m) => `<tr><td>${esc(m.material)}</td><td>${esc(m.challan)}</td><td class="c nw">${esc(m.qty)}</td><td class="c">${unitOf(m.unit, m.spec)}</td><td>${cbs([[m.by === 'client', 'Client'], [m.by === 'contractor', 'Contractor']])}</td><td>${cbs([[m.cond === 'ok', 'OK'], [m.cond === 'rejected', 'Rejected']])}</td>${matRem ? `<td>${esc(m.remarks)}</td>` : ''}</tr>`).join('')

  return `<div class="body"><div class="in">${header(p, imgOf)}
${info}
<div class="sec">${bar(1, 'PMC Team Attendance')}
<table><colgroup><col style="width:16%"><col style="width:20%"><col style="width:29%"><col style="width:7%"><col style="width:7%"><col style="width:21%"></colgroup>
<tr><th>Position</th><th>Name</th><th>Attendance</th><th>In</th><th>Out</th><th>Substitute / Remarks</th></tr>${team}</table></div>
<div class="sec">${bar(2, 'Work Done Today')}
<table class="w"><colgroup><col style="width:3.5%"><col style="width:25%"><col style="width:29%"><col style="width:13%"><col style="width:8.5%"><col style="width:8.5%"><col style="width:12.5%"></colgroup>
<tr><th>#</th><th>Work Package</th><th>Activity Done Today</th><th>Location / Grid</th><th>Qty</th><th>Unit</th><th>Status</th></tr>${work}</table>${pours}</div>
<div class="sec">${bar(3, 'Manpower & Machinery on Site')}
${d.machinery_on ? `<div class="two">${manTable}
<table class="mm"><colgroup><col style="width:56%"><col style="width:22%"><col style="width:22%"></colgroup><tr><th>Machinery</th><th>Nos.</th><th>Hours</th></tr>${mac}${macTotal}</table></div>` : manTable}</div>
<div class="sec">${bar(4, 'Materials Received Today')}
<table class="mm"><colgroup>${(matRem ? [16, 12, 8.5, 8.5, 19.5, 15, 20.5] : [24, 15, 9.5, 9.5, 22, 19.5]).map((w) => `<col style="width:${w}%">`).join('')}</colgroup>
<tr><th>Material</th><th>Challan No.</th><th>Qty</th><th>Unit</th><th>Supplied by</th><th>Condition</th>${matRem ? '<th>Remarks</th>' : ''}</tr>${mat}</table></div></div></div>
${footer(1)}`
}

let imgOf = (n: string) => n

/** A page with more text than the format has room for is made a little smaller, so the DPR stays on 2 sheets */
export const PMC_FIT = `(function(){function fit(){document.querySelectorAll('.sheet .body').forEach(function(box){var el=box.querySelector('.in');if(!el)return;el.style.transform='';el.style.width='';
var room=box.clientHeight,h=el.scrollHeight;if(h>room){var s=Math.max(.55,room/h);el.style.width=(100/s)+'%';el.style.transform='scale('+s+')';var h2=el.scrollHeight*s;if(h2>room){s=s*room/h2;el.style.width=(100/s)+'%';el.style.transform='scale('+s+')'}}})}
fit();window.addEventListener('load',fit);window.addEventListener('beforeprint',fit);window.addEventListener('afterprint',fit);if(window.matchMedia)window.matchMedia('print').addListener(fit);if(document.fonts&&document.fonts.ready)document.fonts.ready.then(fit);document.querySelectorAll('img').forEach(function(i){i.addEventListener('load',fit)})})()`

function pageTwo(r: PmcPrintInput, photos: Map<string, string>): string {
  const { project: p, data: d } = r
  const pics = d.photos.slice(0, 4).map((x, i) => {
    const src = x.file ? photos.get(x.file) : ''
    return `<div><div class="pbox">${src ? `<img src="${src}" alt="">` : `Photo ${i + 1}`}</div><div class="cap">Photo ${i + 1}:&nbsp; Location ${blank(x.location, 18)}&nbsp;&nbsp; Activity ${blank(x.activity, 26)}</div></div>`
  }).join('')
  const extraPics = d.photos.slice(4).filter((x) => x.file && photos.get(x.file))
  const more = extraPics.length ? `<div class="ph" style="border-top:1px solid var(--line);margin-top:4mm">${extraPics.map((x, i) => `<div><div class="pbox"><img src="${photos.get(x.file)}" alt=""></div><div class="cap">Photo ${i + 5}:&nbsp; Location ${blank(x.location, 18)}&nbsp;&nbsp; Activity ${blank(x.activity, 26)}</div></div>`).join('')}</div>` : ''
  const date = (iso: string | null) => (iso ? dmy(iso.slice(0, 10)) : '')
  return `<div class="body"><div class="in">${header(p, imgOf)}
<div class="sec" style="margin-top:0">${bar(5, 'Site Photographs')}<div class="ph${extraPics.length ? '' : ' big'}">${pics}</div>${more}</div>
${withQr(`<table class="sig sig--daily" style="width:40%;flex:0 0 40%;margin:6mm auto 0"><tr><th>Prepared by – Site Engineer</th></tr>
<tr><td>Name: <b>${esc(r.prepared_by)}</b></td></tr>
<tr><td>Date: <b>${esc(date(r.report_date || r.prepared_at))}</b></td></tr></table>`, pmcPublicUrl('d', r.public_token), true)}</div></div>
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
  footerNo = r.report_no
  const draft = `<div class="brandbar"></div><img class="wm" src="${imgOf('ncs-mark.png')}" alt="">${r.status !== 'approved' ? '<div class="draft">DRAFT</div>' : ''}`
  const title = ['DPR', r.report_no.replace(/^DPR\/?/, ''), dmy(r.report_date)].filter(Boolean).join(' ')
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="${FONT_URL}" rel="stylesheet"><style>${PMC_PRINT_CSS}</style></head><body>
<div class="toolbar"><button type="button" onclick="window.print()">Print / Save as PDF</button><span>Choose “Save as PDF” as the printer to get a PDF. Paper: A4, margins: none, background graphics on.</span></div>
<div class="sheet">${draft}${pageOne(r)}</div>
<div class="sheet">${draft}${pageTwo(r, photos)}</div>
<script>${PMC_FIT}</script>
</body></html>`
}

/** Opens the DPR in a new tab, ready to print. Pass a window opened during the click so pop-ups are allowed. */
export async function openPmcPrint(r: PmcPrintInput, reportId: number | null, target?: Window | null): Promise<void> {
  const w = target ?? window.open('', '_blank')
  if (!w) { window.alert('Allow pop-ups for this site to print the report.'); return }
  w.document.open()
  w.document.write(waitingHtml('Preparing the report…'))
  w.document.close()
  const photos = await pmcPhotos(r.data, reportId)
  w.document.open()
  w.document.write(pmcReportHtml(r, photos))
  w.document.close()
  addPrintBackBar(w)
  w.focus()
}
