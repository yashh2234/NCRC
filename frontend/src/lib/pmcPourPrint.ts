/**
 * Concrete Pour Card printed like Concrete_Pour_Card Rev 2: one A4 page in the PMC look. Header boxes, Part A (8 checks,
 * pour approval and its signatures, printed as on the format to sign by hand), Part B (truck by truck, totals), Part C (cube results, curing), the closing signatures.
 * The card is also the site's paper copy: before the pour, Part B and C print empty lines to write in (6 trucks, 3 cube
 * sets), as on the format. Not poured yet → DRAFT across it; poured or closed → QR of its public link.
 */
import { dmy, type PmcProject } from './pmc'
import { PMC_FIT, PMC_PRINT_CSS, bar, cbs, esc, header, pmcFooter, pmcPublicUrl, withQr } from './pmcPrint'
import { addPrintBackBar, waitingHtml } from './printBack'
import { FONT_URL } from './quotationPrint'
import { CHECKS, ELEMENTS, GRADES, hrs, trucksTotal, type Pour, type PourData, type PourStatus, type PourTruck, type PourCube } from './pmcPour'

export interface PourPrintInput {
  project: PmcProject
  report_no: string
  pour_date: string
  status: PourStatus
  decision: Pour['decision']
  decision_note: string
  submitted_by_name: string
  approved_by_name: string
  approved_at: string | null
  poured_by_name: string
  poured_at: string | null
  closed_by_name: string
  closed_at: string | null
  data: PourData
  public_token?: string | null
}

export const pourPrintInput = (project: PmcProject, r: Omit<PourPrintInput, 'project' | 'data'>, data: PourData): PourPrintInput => ({
  report_no: r.report_no, pour_date: r.pour_date, status: r.status, decision: r.decision, decision_note: r.decision_note, submitted_by_name: r.submitted_by_name,
  approved_by_name: r.approved_by_name, approved_at: r.approved_at, poured_by_name: r.poured_by_name, poured_at: r.poured_at, closed_by_name: r.closed_by_name,
  closed_at: r.closed_at, public_token: r.public_token ?? null, project, data,
})

const EXTRA_CSS = `
.hold{margin:0 0 3mm;font-size:7.4pt;color:var(--text2);line-height:1.4}
.hold b{color:var(--accent);font-style:normal}
.hold i{font-style:italic}
.info td{height:6.6mm}
.chk td{height:6.2mm}
.chk th{text-align:left}
.chk th.s,.chk td.s{text-align:center}
.appr td{background:#FFF7DB;font-weight:700;color:var(--brand);height:6.4mm}
.signs td{height:10mm;vertical-align:top;font-size:7.4pt;color:var(--text2)}
.signs td b{color:#14213D}
.t td{height:6mm}
.pc{display:grid;grid-template-columns:56% 1fr;gap:3mm;align-items:start}
.close td{height:10mm;vertical-align:top}
`
const v = (s: string | undefined) => esc(s ?? '')
const cols = (widths: number[]) => `<colgroup>${widths.map((w) => `<col style="width:${w}%">`).join('')}</colgroup>`
const blank = (s: string, mm = 14) => (s.trim() ? `<u>${esc(s)}</u>` : `<span class="ln" style="width:${mm}mm"></span>`)
const time = (s: string) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(s.trim())
  return m ? `<u>${m[1].padStart(2, '0')} : ${m[2]}</u>` : '<span class="ln" style="width:6mm"></span> : <span class="ln" style="width:6mm"></span>'
}
const day = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? dmy(iso) : '')
const dayShort = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? dmy(iso).slice(0, 5) : '__/__')
const at = (iso: string | null) => (iso ? `${dmy(iso.slice(0, 10))} ${hrs(iso)}` : '')
/** The written lines, or `n` empty ones to write in */
function lines<T extends object>(list: T[], n: number, make: (x: T | null, i: number) => string): string {
  const kept = list.filter((x) => Object.values(x).some((y) => String(y ?? '').trim()))
  return (kept.length ? kept.map((x, i) => make(x, i)) : Array.from({ length: n }, (_, i) => make(null, i))).join('')
}

function page(r: PourPrintInput, img: (n: string) => string): string {
  const { project: p, data: d } = r
  const elementOther = d.element === 'Other' ? blank(d.element_other, 16) : '<span class="ln" style="width:16mm"></span>'
  const gradeOther = d.grade === 'Other' ? blank(d.grade_other, 10) : '<span class="ln" style="width:10mm"></span>'
  const info = `<table class="info">${cols([15, 47, 15, 23])}
<tr><td class="k">Project</td><td>${v(p.project)}</td><td class="k">Pour Card No.</td><td>${v(r.report_no || 'PC/____')} &nbsp; Date: ${day(r.pour_date) ? `<b>${day(r.pour_date)}</b>` : '__/__/20__'}</td></tr>
<tr><td class="k">Contractor</td><td>${v(d.contractor)}</td><td class="k">Planned Start</td><td>${time(d.planned_time)} hrs</td></tr>
<tr><td class="k">Element</td><td colspan="3">${cbs(ELEMENTS.filter((e) => e !== 'Other').map((e) => [d.element === e, e]))} ${cbs([[d.element === 'Other', 'Other']])} ${elementOther}</td></tr>
<tr><td class="k">Location / Grid</td><td>${v(d.location)}</td><td class="k">Drawing No. / Rev.</td><td>${v(d.drawing)}</td></tr>
<tr><td class="k">Concrete Grade</td><td>${cbs(GRADES.filter((g) => g !== 'Other').map((g) => [d.grade === g, g]))} ${cbs([[d.grade === 'Other', '']])}${gradeOther} &nbsp; Mix design ref.: ${blank(d.mix_ref, 14)}</td><td class="k">Est. Quantity</td><td>${blank(d.est_qty, 12)} cum</td></tr>
<tr><td class="k">Source</td><td>${cbs([[d.source === 'rmc', 'RMC – plant:']])} ${blank(d.source === 'rmc' ? d.rmc_plant : '', 18)} &nbsp; ${cbs([[d.source === 'site', 'Site batching / mixer']])}</td><td class="k">Placing Method</td><td>${cbs([[d.placing === 'pump', 'Pump'], [d.placing === 'chute', 'Chute'], [d.placing === 'manual', 'Manual']])}</td></tr></table>`

  const yn = (k: typeof CHECKS[number][0]) => cbs([[d.checks[k] === 'Y', 'Y'], [d.checks[k] === 'N', 'N'], [d.checks[k] === 'NA', 'NA']])
  const label = (k: string, l: string) => (k === 'cover' ? `Cover blocks ${blank(d.cover_mm, 8)} mm in place` : esc(l))
  const left = CHECKS.slice(0, 4)
  const right = CHECKS.slice(4)
  const checks = left.map(([k, l], i) => `<tr><td>${label(k, l)}</td><td class="s">${yn(k)}</td><td>${label(right[i][0], right[i][1])}</td><td class="s">${yn(right[i][0])}</td></tr>`).join('')
  // Exactly as Concrete_Pour_Card Rev 2. The software has no pour approval step (28 Dec 2026): on new cards the approval
  // row and its signatures print empty, to be filled by hand; cards approved before show their decision
  const decision = `<tr class="appr"><td colspan="4">POUR APPROVAL: &nbsp; ${cbs([[r.decision === 'approved', 'Approved']])} &nbsp; ${cbs([[r.decision === 'comments', 'Approved with comments:']])} ${blank(r.decision === 'comments' ? r.decision_note : '', 60)} &nbsp; ${cbs([[r.decision === 'not_approved', 'Not approved – re-inspect']])}</td></tr>`
  const approvedTime = r.approved_at ? `<u>${esc(hrs(r.approved_at).replace(' hrs', '').replace(':', ' : '))}</u>` : '<span class="ln" style="width:6mm"></span> : <span class="ln" style="width:6mm"></span>'
  const signs = `<table class="signs" style="border-top:0">${cols([25, 25, 28, 22])}<tr><td>Contractor Engineer<br><br>Sign: ${blank(d.contractor_engineer, 22)}</td><td>PMC Site Engineer<br><br>Sign: ${blank(r.submitted_by_name, 22)}</td><td>PMC Project Manager<br><br>Sign: ${blank(r.approved_by_name, 22)}</td><td>Time of approval<br><br>${approvedTime} hrs</td></tr></table>`

  const truck = (x: PourTruck | null, i: number) => `<tr><td class="c">${i + 1}</td><td>${v(x?.truck)}</td><td>${v(x?.challan)}</td><td class="c">${v(x?.qty)}</td><td class="c">${v(x?.batch_time)}</td><td class="c">${v(x?.arrival)}</td><td class="c">${v(x?.slump)}</td><td class="c">${cbs([[x?.accepted === 'Y', 'Y'], [x?.accepted === 'N', 'N']])}</td><td>${v(x?.remarks)}</td></tr>`
  const trucks = lines(d.trucks, 6, truck)
  const total = trucksTotal(d)
  const est = d.est_qty.trim() ? esc(d.est_qty) : '______'
  const record = `<table class="t">${cols([4, 15, 13, 9, 11, 11, 8, 10, 19])}<tr><th>#</th><th>Truck / Batch No.</th><th>Challan No.</th><th>Qty (cum)</th><th>Batching time</th><th>Arrival time</th><th>Slump (mm)</th><th>Accepted</th><th>Remarks</th></tr>
${trucks}<tr class="tot"><td></td><td>TOTAL</td><td></td><td class="c">${esc(total)}</td><td></td><td></td><td></td><td></td><td></td></tr></table>
<table class="info" style="border-top:0">${cols([17, 33, 20, 30])}
<tr><td class="k">Pour start / finish</td><td>${time(d.pour_start)} &nbsp;to&nbsp; ${time(d.pour_end)}</td><td class="k">Total poured (cum)</td><td>${blank(d.total_poured.trim() || total, 14)} (est. ${est})</td></tr>
<tr><td class="k">Cubes cast</td><td>${blank(d.cube_sets, 8)} sets &nbsp; IDs: ${blank(d.cube_ids, 22)}</td><td class="k">Interruption / cold joint</td><td>${cbs([[d.cold_joint === 'no', 'No'], [d.cold_joint === 'yes', 'Yes:']])} ${blank(d.cold_joint === 'yes' ? d.cold_joint_note : '', 18)}</td></tr></table>`

  const cube = (x: PourCube | null) => `<tr><td>${v(x?.id)}</td><td class="c">${v(x?.d7)}</td><td class="c">${v(x?.d28)}</td><td class="c">${cbs([[x?.result === 'pass', 'Pass'], [x?.result === 'fail', 'Fail']])}</td></tr>`
  const cubes = `<table class="t">${cols([28, 22, 22, 28])}<tr><th>Cube set ID</th><th>7-day (N/mm²)</th><th>28-day (N/mm²)</th><th>Result</th></tr>${lines(d.cubes, 3, cube)}</table>`
  const curing = `<table class="t">${cols([45, 55])}<tr><th>Curing & de-shuttering</th><th>Entry</th></tr>
<tr><td>Curing method</td><td>${cbs([[d.curing_method === 'water', 'Water'], [d.curing_method === 'hessian', 'Hessian'], [d.curing_method === 'compound', 'Compound']])}</td></tr>
<tr><td>Curing from / to</td><td>${dayShort(d.curing_from)} &nbsp;to&nbsp; ${dayShort(d.curing_to)}</td></tr>
<tr><td>De-shuttering date</td><td>${day(d.deshutter_date) || '__/__/20__'}</td></tr>
<tr><td>Surface defects</td><td>${cbs([[d.defects === 'none', 'None'], [d.defects === 'ncr', 'NCR No.']])} ${blank(d.defects === 'ncr' ? d.ncr_no : '', 10)}</td></tr></table>`

  const close = `<table class="sig close" style="margin-top:0">${cols([33.3, 33.3, 33.4])}<tr><th>Contractor</th><th>PMC Site Engineer</th><th>PMC Project Manager (Card Closed)</th></tr>
<tr><td>Name / Sign / Date: <b>${v(d.close_contractor)}</b></td><td>Name / Sign / Date: <b>${v(r.poured_by_name)}</b>${r.poured_at ? ` · ${esc(dmy(r.poured_at.slice(0, 10)))}` : ''}</td><td>Name / Sign / Date: <b>${v(r.closed_by_name)}</b>${r.closed_at ? ` · ${esc(at(r.closed_at))}` : ''}</td></tr></table>`

  return `<div class="body"><div class="in">${header(p, img, 'CONCRETE POUR CARD')}
<p class="hold"><b>Hold point:</b> <i>No concrete is poured until Part A is complete and the PMC signs the approval (PMC Agreement Cl. 6.5). Contractor raises the card at least 24 hours before the pour; one card per pour.</i></p>
${info}
<div class="sec">${bar(1, 'Part A – Pre-pour Inspection', "8 key checks – any 'No' must be closed before approval")}
<table class="chk">${cols([38, 12, 38, 12])}<tr><th>Formwork & Reinforcement</th><th class="s">Status</th><th>Embedments & Readiness</th><th class="s">Status</th></tr>${checks}${decision}</table>${signs}</div>
<div class="sec">${bar(2, 'Part B – Pour Record', 'Check every truck / batch before discharge')}${record}</div>
<div class="sec">${bar(3, 'Part C – Cube Results & Curing', 'Fill when results come; attach lab reports')}<div class="pc">${cubes}${curing}</div></div>
<div class="sec">${withQr(close, pmcPublicUrl('p', r.public_token))}</div></div></div>`
}

export function pourHtml(r: PourPrintInput): string {
  const origin = window.location.origin
  const img = (name: string) => `${origin}/letterhead/${name}`
  const signed = r.status === 'approved' || r.status === 'poured' || r.status === 'closed'
  const marks = `<div class="brandbar"></div><img class="wm" src="${img('ncs-mark.png')}" alt="">${signed ? '' : '<div class="draft">DRAFT</div>'}`
  const no = r.report_no || 'PC/____'
  const title = ['Pour card', r.report_no.replace(/^.*PC\/?/, 'PC '), day(r.pour_date)].filter(Boolean).join(' ')
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="${FONT_URL}" rel="stylesheet"><style>${PMC_PRINT_CSS}${EXTRA_CSS}</style></head><body>
<div class="toolbar"><button type="button" onclick="window.print()">Print / Save as PDF</button><span>Choose “Save as PDF” as the printer to get a PDF. Paper: A4, margins: none, background graphics on.</span></div>
<div class="sheet">${marks}${page(r, img)}${pmcFooter(no, 'Concrete Pour Card', 1, 1)}</div>
<script>${PMC_FIT}</script>
</body></html>`
}

export function openPourPrint(r: PourPrintInput, target?: Window | null): void {
  const w = target ?? window.open('', '_blank')
  if (!w) { window.alert('Allow pop-ups for this site to print the card.'); return }
  w.document.open()
  w.document.write(waitingHtml('Preparing the card…'))
  w.document.close()
  w.document.open()
  w.document.write(pourHtml(r))
  w.document.close()
  addPrintBackBar(w)
  w.focus()
}
