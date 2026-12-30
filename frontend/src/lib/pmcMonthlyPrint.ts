/**
 * Monthly Progress Report printed like Monthly_Progress_Report Rev 1: one A4 page in the PMC look (logo and title, sections
 * 01–06, sign-off, footer). Not yet approved → DRAFT across it; approved → QR of its public link beside the sign-off.
 */
import { dmy, num, type PmcProject, type ReportStatus } from './pmc'
import { PMC_FIT, PMC_PRINT_CSS, bar, cbs, esc, header, pmcFooter, pmcPublicUrl, withQr } from './pmcPrint'
import { addPrintBackBar, waitingHtml } from './printBack'
import { FONT_URL } from './quotationPrint'
import { printPoints, printRows } from './pmcBlank'
import { calendarMonths, monthsOf, type Mpr, type MprData } from './pmcMonthly'

export interface MprPrintInput {
  project: PmcProject
  report_no: string
  month_no: number
  period_start: string
  period_end: string
  status: ReportStatus
  prepared_by: string
  prepared_at: string | null
  approved_by: string
  approved_at: string | null
  data: MprData
  public_token?: string | null
}

export const mprPrintInput = (project: PmcProject, r: Pick<Mpr, 'report_no' | 'month_no' | 'period_start' | 'period_end' | 'status' | 'submitted_by_name' | 'created_by_name' | 'submitted_at' | 'approved_by_name' | 'approved_at'> & { public_token?: string | null }, data: MprData): MprPrintInput => ({
  project, public_token: r.public_token ?? null, report_no: r.report_no, month_no: r.month_no, period_start: r.period_start, period_end: r.period_end,
  status: r.status, data, prepared_by: r.submitted_by_name || r.created_by_name, prepared_at: r.submitted_at,
  approved_by: r.status === 'approved' ? r.approved_by_name : '', approved_at: r.status === 'approved' ? r.approved_at : null,
})

const EXTRA_CSS = `
.sum td{height:9mm;vertical-align:top}
.sum td.k{width:26%;vertical-align:middle}
.t td{height:6.4mm}
.var{display:flex;justify-content:space-between;gap:3mm;margin-top:1.2mm;font-size:7.2pt;color:var(--muted)}
.var b{color:#14213D}
.qs{display:grid;grid-template-columns:1fr 1fr;gap:2.5mm}
.svc td{height:7mm;text-align:center;font-weight:700}
.pct{font-weight:700}
`
const v = (s: string | undefined) => esc(s ?? '')
const cols = (widths: number[]) => `<colgroup>${widths.map((w) => `<col style="width:${w}%">`).join('')}</colgroup>`
const date = (iso: string | null) => (iso ? dmy(iso.slice(0, 10)) : '')
const blank = (s: string, mm = 14) => (s.trim() ? `<b>${esc(s)}</b>` : `<span class="ln" style="width:${mm}mm"></span>`)
const money = (s: string) => esc(s)
const sum = (list: string[]) => (list.some((x) => x.trim()) ? list.reduce((t, x) => t + num(x), 0).toLocaleString('en-IN', { maximumFractionDigits: 2 }) : '')

function page(r: MprPrintInput, img: (n: string) => string): string {
  const { project: p, data: d } = r
  const of = monthsOf(p) || 'of ____'
  const info = `<table class="info">${cols([14, 22, 11, 21, 14, 18])}
<tr><td class="k">Project</td><td colspan="5">${v(p.project)}</td></tr>
<tr><td class="k">Report No.</td><td>${v(r.report_no || 'MPR/____')}</td><td class="k">Month</td><td>${esc(calendarMonths(r.period_start, r.period_end))} <span style="color:#64748b;font-weight:400">(${esc(dmy(r.period_start).slice(0, 5))} – ${esc(dmy(r.period_end))})</span></td><td class="k">PMC Month</td><td><b>${r.month_no}</b> ${esc(of)}</td></tr>
<tr><td class="k">Overall Status</td><td colspan="3">${cbs([[d.overall === 'on_track', 'On Track'], [d.overall === 'at_risk', 'At Risk'], [d.overall === 'delayed', 'Delayed']])}</td><td class="k">Progress Plan / Actual</td><td><span class="pct">${v(d.planned_pct) || '____'} %</span> / <span class="pct">${v(d.actual_pct) || '____'} %</span></td></tr></table>`

  const summary = `<table class="sum"><tr><td class="k">Achieved this month</td><td>${printPoints(d.achieved, esc)}</td></tr>
<tr><td class="k">Concerns / delays</td><td>${printPoints(d.concerns, esc)}</td></tr>
<tr><td class="k">Decisions needed from Client</td><td>${printPoints(d.decisions, esc)}</td></tr></table>`

  const packages = printRows(d.packages, (x, i) => `<tr><td class="c">${i + 1}</td><td>${v(x?.package)}</td><td class="c">${v(x?.planned)}</td><td class="c">${v(x?.actual)}</td><td>${cbs([[x?.status === 'on_time', 'On time'], [x?.status === 'delayed', 'Delayed']])}</td><td>${v(x?.remarks)}</td></tr>`)

  const bills = printRows(d.bills, (x) => `<tr><td>${v(x?.contractor)}</td><td class="r">${money(x?.contract_value ?? '')}</td><td class="r">${money(x?.claimed ?? '')}</td><td class="r">${money(x?.verified ?? '')}</td><td class="r">${money(x?.paid ?? '')}</td><td>${v(x?.pending_with)}</td></tr>`)
  const total = `<tr class="tot"><td>TOTAL</td><td class="r">${sum(d.bills.map((b) => b.contract_value))}</td><td class="r">${sum(d.bills.map((b) => b.claimed))}</td><td class="r">${sum(d.bills.map((b) => b.verified))}</td><td class="r">${sum(d.bills.map((b) => b.paid))}</td><td></td></tr>`
  const side = d.forecast_side === 'over' ? '<b>over</b> / under' : d.forecast_side === 'under' ? 'over / <b>under</b>' : 'over / under'
  const variations = `<div class="var"><span>Variations this month: Submitted ₹ ${blank(d.var_submitted)} &nbsp; Recommended ₹ ${blank(d.var_recommended)} &nbsp; Approved by Client ₹ ${blank(d.var_approved)}</span><span>Forecast final cost vs budget: ₹ ${blank(d.forecast)} (${side})</span></div>`

  const q = d.quality
  const s = d.safety
  const qs = `<div class="qs"><table class="t">${cols([58, 21, 21])}<tr><th>Quality</th><th>Month</th><th>To date</th></tr>
<tr><td>Concrete poured (cum)</td><td class="c">${v(q.poured_m)}</td><td class="c">${v(q.poured_t)}</td></tr>
<tr><td>Cube results – pass / fail</td><td class="c">${v(q.cubes_m)}</td><td class="c">${v(q.cubes_t)}</td></tr>
<tr><td>NCRs raised / open</td><td class="c">${v(q.ncr_m)}</td><td class="c">${v(q.ncr_t)}</td></tr></table>
<table class="t">${cols([58, 21, 21])}<tr><th>Safety</th><th>Month</th><th>To date</th></tr>
<tr><td>Accidents / injuries</td><td class="c">${v(s.acc_m)}</td><td class="c">${v(s.acc_t)}</td></tr>
<tr><td>Near misses</td><td class="c">${v(s.near_m)}</td><td class="c">${v(s.near_t)}</td></tr>
<tr><td>Unsafe acts reported / closed</td><td class="c">${v(s.unsafe_m)}</td><td class="c">${v(s.unsafe_t)}</td></tr></table></div>`

  const plan = printRows(d.plan, (x, i) => `<tr><td class="c">${i + 1}</td><td>${v(x?.activity)}</td><td>${v(x?.by)}</td><td class="c">${x?.target ? (/^\d{4}-\d{2}-\d{2}$/.test(x.target) ? dmy(x.target) : v(x.target)) : ''}</td></tr>`)

  const sv = d.services
  const services = `<table class="t svc">${cols([15, 17, 17, 17, 15, 19])}<tr><th>DPRs</th><th>Weekly reports</th><th>Senior PM visits</th><th>Weekly meetings</th><th>Bills verified</th><th>PMC man-days (PM / SE)</th></tr>
<tr><td>${v(sv.dprs) || '____'}</td><td>${v(sv.weekly) || '____'}</td><td>${v(sv.visits) || '____'}</td><td>${v(sv.meetings) || '____'}</td><td>${v(sv.bills) || '____'}</td><td>${v(sv.md_pm) || '____'} / ${v(sv.md_se) || '____'}</td></tr></table>`

  const sign = `<table class="sig" style="margin-top:0">${cols([33.3, 33.3, 33.4])}<tr><th>Prepared by – Project Manager</th><th>Approved by – Senior PM</th><th>Received by – Client</th></tr>
<tr><td>Name / Sign / Date: <b>${v(r.prepared_by)}</b>${r.period_end || r.prepared_at ? ` · ${esc(date(r.period_end || r.prepared_at))}` : ''}</td><td>Name / Sign / Date: <b>${v(r.approved_by)}</b>${r.approved_at ? ` · ${esc(date(r.approved_at))}` : ''}</td><td>Name / Sign / Date: <b>${v(d.client_rep)}</b></td></tr></table>`

  return `<div class="body"><div class="in">${header(p, img, 'MONTHLY PROGRESS REPORT')}
${info}
<div class="sec">${bar(1, 'Summary')}${summary}</div>
<div class="sec">${bar(2, 'Work Package Progress', 'From the Project Schedule')}
<table class="t">${cols([4, 36, 11, 11, 16, 22])}<tr><th>#</th><th>Work Package</th><th>Planned %</th><th>Actual %</th><th>Status</th><th>Remarks</th></tr>${packages}</table></div>
<div class="sec">${bar(3, 'Contractor Billing', 'Amounts in ₹, excluding GST')}
<table class="t">${cols([20, 15, 15, 15, 15, 20])}<tr><th>Contractor</th><th>Contract value</th><th>Claimed to date</th><th>Verified to date</th><th>Paid to date</th><th>Pending with</th></tr>${bills}${total}</table>${variations}</div>
<div class="sec">${bar(4, 'Quality & Safety')}${qs}</div>
<div class="sec">${bar(5, 'Plan for Next Month')}
<table class="t">${cols([4, 64, 20, 12])}<tr><th>#</th><th>Activity / Milestone</th><th>By</th><th>Target</th></tr>${plan}</table></div>
<div class="sec">${bar(6, 'PMC Services This Month', 'Supports the monthly PMC invoice (Cl. 9.2)')}${services}</div>
<div class="sec">${withQr(sign, pmcPublicUrl('m', r.public_token))}</div></div></div>`
}

export function mprHtml(r: MprPrintInput): string {
  const origin = window.location.origin
  const img = (name: string) => `${origin}/letterhead/${name}`
  const marks = `<div class="brandbar"></div><img class="wm" src="${img('ncs-mark.png')}" alt="">${r.status !== 'approved' ? '<div class="draft">DRAFT</div>' : ''}`
  const no = r.report_no || 'MPR/____'
  const title = ['MPR', r.report_no.replace(/^.*MPR\/?/, ''), `Month ${r.month_no}`].filter(Boolean).join(' ')
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="${FONT_URL}" rel="stylesheet"><style>${PMC_PRINT_CSS}${EXTRA_CSS}</style></head><body>
<div class="toolbar"><button type="button" onclick="window.print()">Print / Save as PDF</button><span>Choose “Save as PDF” as the printer to get a PDF. Paper: A4, margins: none, background graphics on.</span></div>
<div class="sheet">${marks}${page(r, img)}${pmcFooter(no, 'Monthly Progress & Cost Report', 1, 1)}</div>
<script>${PMC_FIT}</script>
</body></html>`
}

export function openMprPrint(r: MprPrintInput, target?: Window | null): void {
  const w = target ?? window.open('', '_blank')
  if (!w) { window.alert('Allow pop-ups for this site to print the report.'); return }
  w.document.open()
  w.document.write(waitingHtml('Preparing the report…'))
  w.document.close()
  w.document.open()
  w.document.write(mprHtml(r))
  w.document.close()
  addPrintBackBar(w)
  w.focus()
}
