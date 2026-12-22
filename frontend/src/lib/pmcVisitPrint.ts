/**
 * Senior PM Site Visit Report printed like Senior_PM_Site_Visit_Report Rev 1: three A4 pages in the DPR's look. A page
 * with more lines than it has room for is made a little smaller. Not final → DRAFT across it.
 */
import { blobToDataUrl, dmy, visitPhotoBlob, type PmcProject } from './pmc'
import { PMC_FIT, PMC_PRINT_CSS, bar, cbs, esc, header, pmcFooter, pmcPublicUrl, withQr } from './pmcPrint'
import { addPrintBackBar, waitingHtml } from './printBack'
import { FONT_URL } from './quotationPrint'
import { CHECKED, MET, SITE_CHECK, VISIT_OVERALL, emptyVisitPhoto, visitWeek, type Visit, type VisitData, type VisitStatus } from './pmcVisit'

export interface VisitPrintInput {
  project: PmcProject
  id: number | null
  report_no: string
  visit_date: string
  status: VisitStatus
  finalised_at: string | null
  data: VisitData
  /** Final: key of its public link, drawn as a QR on page 1 */
  public_token?: string | null
}
export const visitPrintInput = (project: PmcProject, r: Pick<Visit, 'report_no' | 'visit_date' | 'status' | 'finalised_at'> & { id: number | null; public_token?: string | null }, data: VisitData): VisitPrintInput => ({
  project, public_token: r.public_token ?? null, id: r.id, report_no: r.report_no, visit_date: r.visit_date, status: r.status, finalised_at: r.finalised_at, data,
})

const TITLE = 'SENIOR PM SITE VISIT REPORT'
const EXTRA_CSS = `
.sum td.k{width:24%;vertical-align:top}
.t td{height:6mm}
.small th{font-size:6.4pt;letter-spacing:.2px;padding:.8mm .6mm}
.small td{padding:.8mm 1mm;font-size:7.4pt}
.ticks{margin-top:1.5mm;font-size:7.4pt;color:var(--muted);display:flex;gap:2.5mm}
.ticks>b{white-space:nowrap}
.sign td{height:9mm}
`
const v = (s: string | undefined) => esc(s ?? '')
const day = (s: string | undefined) => (s ? esc(dmy(s)) : '')
/** The lines with something in them, or 2 empty ones */
const rows = <T extends object>(list: T[], make: (x: T | null, i: number) => string) => {
  const kept = list.filter((x) => Object.values(x).some((y) => String(y ?? '').trim()))
  return (kept.length ? kept.map((x, i) => make(x, i)) : [make(null, 0), make(null, 1)]).join('')
}
const cols = (widths: number[]) => `<colgroup>${widths.map((w) => `<col style="width:${w}%">`).join('')}</colgroup>`
const ticks = (title: string, all: string[], on: string[]) => `<div class="ticks"><b>${esc(title)}</b>${cbs(all.map((x) => [on.includes(x), x]))}</div>`

function pageOne(r: VisitPrintInput, img: (n: string) => string): string {
  const { project: p, data: d } = r
  const wk = d.week_no ? Number(d.week_no) : visitWeek(p, r.visit_date)
  const info = `<table class="info">${cols([14, 20, 13, 20, 13, 20])}
<tr><td class="k">Project</td><td colspan="5">${v(p.project)}</td></tr>
<tr><td class="k">Client</td><td colspan="2">${v(p.client_name)}</td><td class="k">PMC</td><td colspan="2">${v(p.pmc_name)}</td></tr>
<tr><td class="k">Report No.</td><td>${v(r.report_no || 'SPM/____')}</td><td class="k">Visit Date</td><td>${day(r.visit_date)}</td><td class="k">Week No.</td><td>${wk !== null ? `<b>${wk}</b>` : '____'} <span style="color:#64748b">(from Commencement)</span></td></tr>
<tr><td class="k">Senior PM</td><td colspan="2">${v(d.senior_pm)}</td><td class="k">Arrival / Departure</td><td colspan="2">${v(d.arrival) || '__ : __'} to ${v(d.departure) || '__ : __'}</td></tr>
<tr><td class="k">PMC Team Met</td><td colspan="2">${cbs(MET.map((m) => [d.met.includes(m), m]))}</td><td class="k">Client Rep. Met</td><td colspan="2">${v(d.client_met)}</td></tr>
<tr><td class="k">Contractor Reps Met</td><td colspan="5">${v(d.contractor_met)}</td></tr>
<tr><td class="k">Overall Assessment</td><td colspan="3">${cbs(VISIT_OVERALL.map((o) => [d.overall === o.v, o.l]))}</td><td class="k">Progress (Plan / Actual)</td><td>${v(d.planned_pct) || '__'} % / ${v(d.actual_pct) || '__'} %</td></tr></table>`
  const points = (list: string[]) => {
    const kept = list.filter((x) => x.trim())
    return (kept.length ? kept : ['', '', '']).map((x, i) => `${i + 1}. ${v(x)}`).join('<br>')
  }
  const progress = rows(d.progress, (x, i) => `<tr><td class="c">${i + 1}</td><td>${v(x?.package)}</td><td>${v(x?.area)}</td><td>${v(x?.observed)}</td><td>${cbs([[x?.as_per === 'yes', 'Yes'], [x?.as_per === 'no', 'No'], [x?.as_per === 'na', 'NA']])}</td><td>${v(x?.comments)}</td></tr>`)
  const quality = rows(d.quality, (x, i) => `<tr><td class="c">${i + 1}</td><td>${v(x?.location)}</td><td>${v(x?.observation)}</td><td>${cbs([[x?.severity === 'major', 'Major'], [x?.severity === 'minor', 'Minor']]).replace('cbs', 'cbs col')}</td><td>${v(x?.action)}</td><td>${v(x?.by)}</td><td class="c">${day(x?.target)}</td></tr>`)
  return `<div class="body"><div class="in">${header(p, img, TITLE)}
${info}
<div class="sec">${bar(1, 'Visit Summary', 'What the Client must know')}<table class="sum"><tr><td class="k">Key observations</td><td>${points(d.observations)}</td></tr>
<tr><td class="k">Main risks to cost / time / quality</td><td>${points(d.risks)}</td></tr>
<tr><td class="k">Decisions needed from Client</td><td>${points(d.decisions)}</td></tr></table></div>
<div class="sec">${bar(2, 'Progress Assessment', 'Areas walked and verified against the Project Schedule')}
<table class="t small">${cols([4, 25, 14, 22, 16, 19])}<tr><th>#</th><th>Work Package</th><th>Area / Grid inspected</th><th>Progress observed</th><th>As per schedule</th><th>Comments</th></tr>${progress}</table></div>
<div class="sec">${bar(3, 'Quality Audit Observations', 'Workmanship, materials, tests, conformity to drawings')}
<table class="t small">${cols([4, 15, 28, 9, 24, 10, 10])}<tr><th>#</th><th>Location / Element</th><th>Observation / Deficiency</th><th>Severity</th><th>Corrective action</th><th>By</th><th>Target</th></tr>${quality}</table>
${ticks('Checked during visit:', CHECKED, d.checked)}</div></div></div>`
}

function pageTwo(r: VisitPrintInput, img: (n: string) => string): string {
  const { project: p, data: d } = r
  const safety = rows(d.safety, (x, i) => `<tr><td class="c">${i + 1}</td><td>${v(x?.observation)}</td><td>${v(x?.location)}</td><td>${cbs([[x?.risk === 'H', 'H'], [x?.risk === 'M', 'M'], [x?.risk === 'L', 'L']])}</td><td>${v(x?.action)}</td><td>${v(x?.by)}</td></tr>`)
  const review = d.review.map((x, i) => `<tr><td class="c">${i + 1}</td><td>${v(x.point)}</td><td>${cbs([[x.status === 'yes', 'Yes'], [x.status === 'no', 'No']])}</td><td>${v(x.remarks)}</td></tr>`).join('')
  const given = rows(d.instructions, (x, i) => `<tr><td class="c">${i + 1}</td><td>${v(x?.text)}</td><td>${v(x?.given_to)}</td><td class="c">${day(x?.target)}</td></tr>`)
  const issues = rows(d.issues, (x, i) => `<tr><td class="c">${i + 1}</td><td>${v(x?.issue)}</td><td>${v(x?.pending_with)}</td><td class="c">${day(x?.since)}</td><td>${v(x?.recommendation)}</td><td class="c">${day(x?.needed_by)}</td></tr>`)
  const before = rows(d.previous, (x, i) => `<tr><td class="c">${i + 1}</td><td>${v(x?.action)}</td><td>${v(x?.responsible)}</td><td>${cbs([[x?.status === 'closed', 'Closed'], [x?.status === 'open', 'Open']])}</td><td>${v(x?.remarks)}</td></tr>`)
  return `<div class="body"><div class="in">${header(p, img, TITLE)}
<div class="sec" style="margin-top:0">${bar(4, 'Safety Observations', 'Cl. 6.6')}
<table class="t small">${cols([4, 32, 15, 13, 26, 10])}<tr><th>#</th><th>Observation</th><th>Location</th><th>Risk</th><th>Action required</th><th>By</th></tr>${safety}</table>
${ticks('Site check:', SITE_CHECK, d.site_check)}</div>
<div class="sec">${bar(5, 'Review of PMC Site Team & Records', 'Agreement Cl. 4.4, 5, 6, 7')}
<table class="t small">${cols([4, 52, 13, 31])}<tr><th>#</th><th>Check point</th><th>Status</th><th>Remarks / Action</th></tr>${review}</table></div>
<div class="sec">${bar(6, 'Technical Guidance & Instructions Given', 'Routine instructions only – no cost / scope change (Cl. 12.3–12.4)')}
<table class="t small">${cols([4, 64, 20, 12])}<tr><th>#</th><th>Instruction / Guidance</th><th>Given to</th><th>Target</th></tr>${given}</table></div>
<div class="sec">${bar(7, 'Pending Issues & Decisions', 'Drawings, approvals, materials, contractor performance')}
<table class="t small">${cols([4, 32, 14, 10, 29, 11])}<tr><th>#</th><th>Issue</th><th>Pending with</th><th>Since</th><th>Recommendation</th><th>Needed by</th></tr>${issues}</table></div>
<div class="sec">${bar(8, 'Status of Previous Visit Actions', d.prev_ref ? `From report ${d.prev_ref}` : '')}
<table class="t small">${cols([4, 41, 15, 16, 24])}<tr><th>#</th><th>Action from previous visit</th><th>Responsible</th><th>Status</th><th>Remarks</th></tr>${before}</table></div></div></div>`
}

function pageThree(r: VisitPrintInput, img: (n: string) => string, photos: Map<string, string>): string {
  const { project: p, data: d } = r
  const line = (s: string, mm: number) => (s.trim() ? `<u>${esc(s)}</u>` : `<span class="ln" style="width:${mm}mm"></span>`)
  const list = d.photos.filter((x) => x.file)
  while (list.length < 2) list.push(emptyVisitPhoto())
  const pics = list.map((x, i) => {
    const src = photos.get(x.file)
    return `<div><div class="pbox">${src ? `<img src="${src}" alt="">` : `Photo ${i + 1}`}</div><div class="cap">Photo ${i + 1}:&nbsp; Obs. No. ${line(x.obs, 8)}&nbsp;&nbsp; Location ${line(x.location, 24)}</div></div>`
  }).join('')
  const done = r.status === 'final' && r.finalised_at ? dmy(r.finalised_at.slice(0, 10)) : ''
  return `<div class="body"><div class="in">${header(p, img, TITLE)}
<div class="sec" style="margin-top:0">${bar(9, 'Photographs', 'Date-stamped; linked to the observation number')}<div class="ph${list.length > 4 ? '' : ' big'}">${pics}</div></div>
${withQr(`<table class="sig sign" style="margin-top:6mm">${cols([33.3, 33.3, 33.4])}<tr><th>Senior Project Manager</th><th>Project Manager (Noted)</th><th>Client Representative (Received)</th></tr>
<tr><td>Name: <b>${v(d.senior_pm)}</b></td><td>Name: <b>${v(d.pm_name)}</b></td><td>Name: <b>${v(d.client_rep)}</b></td></tr>
<tr><td>Sign:</td><td>Sign:</td><td>Sign:</td></tr>
<tr><td>Date: <b>${esc(done)}</b></td><td>Date:</td><td>Date:</td></tr></table>`, pmcPublicUrl('v', r.public_token))}</div></div>`
}

/** The photos as data URLs, by file */
export async function visitPhotos(r: VisitPrintInput): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  await Promise.all(r.data.photos.filter((x) => x.file).map(async (x) => {
    try { out.set(x.file, await blobToDataUrl(await visitPhotoBlob(x.file, r.id))) } catch { /* left out of the print */ }
  }))
  return out
}

export function visitHtml(r: VisitPrintInput, photos: Map<string, string>): string {
  const img = (name: string) => `${window.location.origin}/letterhead/${name}`
  const marks = `<div class="brandbar"></div><img class="wm" src="${img('ncs-mark.png')}" alt="">${r.status !== 'final' ? '<div class="draft">DRAFT</div>' : ''}`
  const title = [r.report_no || 'Site Visit Report', dmy(r.visit_date)].join(' ')
  const pages = [pageOne(r, img), pageTwo(r, img), pageThree(r, img, photos)]
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="${FONT_URL}" rel="stylesheet"><style>${PMC_PRINT_CSS}${EXTRA_CSS}</style></head><body>
<div class="toolbar"><button type="button" onclick="window.print()">Print / Save as PDF</button><span>Choose “Save as PDF” as the printer to get a PDF. Paper: A4, margins: none, background graphics on.</span></div>
${pages.map((body, i) => `<div class="sheet">${marks}${body}${pmcFooter(r.report_no || 'SPM/____', 'Senior PM Site Visit Report', i + 1, pages.length)}</div>`).join('\n')}
<script>${PMC_FIT}</script>
</body></html>`
}

/** Opens the report in a new tab, ready to print. Pass a window opened during the click so pop-ups are allowed. */
export async function openVisitPrint(r: VisitPrintInput, target?: Window | null): Promise<void> {
  const w = target ?? window.open('', '_blank')
  if (!w) { window.alert('Allow pop-ups for this site to print the report.'); return }
  w.document.open()
  w.document.write(waitingHtml('Preparing the report…'))
  w.document.close()
  const photos = await visitPhotos(r)
  w.document.open()
  w.document.write(visitHtml(r, photos))
  w.document.close()
  addPrintBackBar(w)
  w.focus()
}
