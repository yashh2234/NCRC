/**
 * Weekly Progress Report printed like Weekly_Progress_Report_Format Rev 1: four A4 pages in the DPR's look (logo and title on
 * each page, footer with the page number, N mark faint). A page with more lines than it has room for is made a little smaller.
 * Not yet approved → DRAFT across it.
 */
import { MACHINES, MAN_CATEGORIES, blobToDataUrl, dmy, num, photoBlob, total, type PmcProject, type ReportStatus } from './pmc'
import { PMC_FIT, PMC_PRINT_CSS, bar, cbs, esc, header, pmcFooter, pmcPublicUrl, withQr } from './pmcPrint'
import { addPrintBackBar, waitingHtml } from './printBack'
import { FONT_URL } from './quotationPrint'
import {
  IMPACTS, addDays, weekDays, daysPresent, observations, variance, weekNo,
  type Wpr, type WprData,
} from './pmcWeekly'

export interface WprPrintInput {
  project: PmcProject
  report_no: string
  week_start: string
  status: ReportStatus
  prepared_by: string
  prepared_at: string | null
  reviewed_by: string
  reviewed_at: string | null
  data: WprData
  /** Approved: key of its public link, drawn as a QR on page 1 */
  public_token?: string | null
}

/** What the print needs from a saved (or not yet saved) report */
export const wprPrintInput = (project: PmcProject, r: Pick<Wpr, 'report_no' | 'week_start' | 'status' | 'submitted_by_name' | 'created_by_name' | 'submitted_at' | 'approved_by_name' | 'approved_at'> & { public_token?: string | null }, data: WprData): WprPrintInput => ({
  project, public_token: r.public_token ?? null, report_no: r.report_no, week_start: r.week_start, status: r.status, data,
  prepared_by: r.submitted_by_name || r.created_by_name, prepared_at: r.submitted_at,
  reviewed_by: r.status === 'approved' ? r.approved_by_name : '', reviewed_at: r.status === 'approved' ? r.approved_at : null,
})

const EXTRA_CSS = `
.how{margin:0 0 3mm;font-size:7pt;color:var(--muted);font-style:italic}
.sum td{height:5.6mm}
.sum td.k{width:26%;vertical-align:top}
.t td{height:5.6mm}
.mk{text-align:center;font-weight:700}
.small th{font-size:6.2pt;letter-spacing:.2px;padding:.7mm .6mm}
.small td{padding:.7mm .8mm;font-size:7.2pt}
.trades{margin-top:1.5mm;font-size:7.4pt;color:var(--text2)}
.trades b{color:#14213D}
.pct{font-weight:700}
`

const v = (s: string) => esc(s)
const filled = (o: object) => Object.values(o).some((x) => (Array.isArray(x) ? x.length : String(x ?? '').trim()))
/** The typed lines, or 2 empty ones */
const rows = <T extends object>(list: T[], make: (x: T | null, i: number) => string) => {
  const kept = list.filter(filled)
  return (kept.length ? kept.map((x, i) => make(x, i)) : [make(null, 0), make(null, 1)]).join('')
}
const cols = (widths: number[]) => `<colgroup>${widths.map((w) => `<col style="width:${w}%">`).join('')}</colgroup>`
const date = (iso: string | null) => (iso ? dmy(iso.slice(0, 10)) : '')
const shortDate = (iso: string) => { const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? `${m[3]}/${m[2]}` : iso }

function pageOne(r: WprPrintInput, img: (n: string) => string): string {
  const { project: p, data: d } = r
  const DAY_NAMES = weekDays(r.week_start)
  const wk = d.week_no ? Number(d.week_no) : weekNo(p.start_date, r.week_start)
  const end = addDays(r.week_start, 6)
  const info = `<table class="info">${cols([14, 20, 13, 20, 13, 20])}
<tr><td class="k">Project</td><td colspan="5">${v(p.project)}</td></tr>
<tr><td class="k">Client</td><td colspan="2">${v(p.client_name)}</td><td class="k">PMC</td><td colspan="2">${v(p.pmc_name)}</td></tr>
<tr><td class="k">Contractor(s)</td><td colspan="5">${v(d.contractor)}</td></tr>
<tr><td class="k">Report No.</td><td>${v(r.report_no || 'WPR/____')}</td><td class="k">Week No.</td><td>${wk !== null ? `<b>${wk}</b>` : '____'} <span style="color:#64748b">(from Commencement)</span></td><td class="k">Period</td><td>${shortDate(r.week_start)} to ${dmy(end)}</td></tr>
<tr><td class="k">DPRs Covered</td><td>${d.dpr_from || d.dpr_to ? `${v(d.dpr_from)} to ${v(d.dpr_to)}` : ''}</td><td class="k">Days Worked</td><td>${d.days_worked ? `${v(d.days_worked)} / 7` : '__ / 7'}</td><td class="k">Days Lost</td><td>${v(d.days_lost)}${d.lost_reason ? ` (${v(d.lost_reason)})` : ''}</td></tr>
<tr><td class="k">Overall Status</td><td colspan="3">${cbs([[d.overall === 'on_track', 'On Track'], [d.overall === 'at_risk', 'At Risk'], [d.overall === 'delayed', 'Delayed']])}</td><td class="k">Incidents (week)</td><td>${d.incidents === '0' ? '0 (Nil)' : v(d.incidents)}</td></tr>
<tr><td class="k">Overall Progress</td><td colspan="3">Planned <span class="pct">${v(d.planned_pct) || '__'} %</span> &nbsp; Actual <span class="pct">${v(d.actual_pct) || '__'} %</span> &nbsp; Variance <span class="pct">${variance(d.planned_pct, d.actual_pct) || '__'} %</span></td>
<td class="k">This Week</td><td>Planned <span class="pct">${v(d.week_planned_pct) || '__'} %</span> &nbsp; Actual <span class="pct">${v(d.week_actual_pct) || '__'} %</span></td></tr></table>`

  const points = (list: string[]) => {
    const kept = list.filter((x) => x.trim())
    return (kept.length ? kept : ['', '']).map((x, i) => `${i + 1}. ${v(x)}`).join('<br>')
  }
  const summary = `<table class="sum"><tr><td class="k">Key achievements this week</td><td>${points(d.achievements)}</td></tr>
<tr><td class="k">Main concerns / risks</td><td>${points(d.concerns)}</td></tr>
<tr><td class="k">Decisions needed from Client</td><td>${points(d.decisions)}</td></tr></table>`

  const team = d.team.map((t) => `<tr><td class="b">${v(t.position)}</td><td>${v(t.name)}</td>${t.days.map((m) => `<td class="mk">${m}</td>`).join('')}<td class="c b">${t.position === 'Senior Project Manager' ? `Visits: ${v(d.spm_visits) || '__'}` : `${daysPresent(t)} / 7`}</td><td>${t.position === 'Senior Project Manager' && d.spm_visit_ref ? `Visit report: ${v(d.spm_visit_ref)}${t.remarks ? `; ${v(t.remarks)}` : ''}` : v(t.remarks)}</td></tr>`).join('')

  const days = d.days.map((x, i) => `<tr><td class="b">${DAY_NAMES[i]}</td><td class="c">${shortDate(addDays(r.week_start, i))}</td><td>${v(x.dpr_no)}</td><td>${v(x.weather)}</td><td class="c">${v(x.temp)}</td><td class="c nw">${v(x.work)}</td><td class="c">${v(x.hours)}</td><td>${v(x.safety)}</td><td>${v(x.incident)}</td></tr>`).join('')
  const dayTotal = `<tr class="tot"><td colspan="7" class="b">TOTAL</td><td>Observations: ${observations(d.days)}</td><td>Nos.: ${v(d.incidents) || '0'}</td></tr>`

  return `<div class="body"><div class="in">${header(p, img, 'WEEKLY PROGRESS REPORT')}
${info}
<div class="sec">${bar(1, 'Executive Summary', 'Short points')}${summary}</div>
<div class="sec">${bar(2, 'PMC Team Attendance', 'From DPR 01 · P = Present, A = Absent, L = Leave, V = Visited')}
<table class="t small">${cols([17, 17, 5, 5, 5, 5, 5, 5, 5, 11, 20])}<tr><th>Position</th><th>Name</th>${DAY_NAMES.map((n) => `<th>${n}</th>`).join('')}<th>Days present</th><th>Substitute / Remarks</th></tr>${team}</table></div>
<div class="sec">${bar(3, 'Site Conditions & Safety – Day by Day', 'From DPR header')}
<table class="t small">${cols([6, 7, 10, 12, 10, 12, 7, 19, 17])}<tr><th>Day</th><th>Date</th><th>DPR No.</th><th>Weather</th><th>Temp Min / Max</th><th>Work Start – End</th><th>Hours</th><th>Safety Observation</th><th>Incident</th></tr>${days}${dayTotal}</table></div></div></div>`
}

function pageTwo(r: WprPrintInput, img: (n: string) => string): string {
  const { project: p, data: d } = r
  const DAY_NAMES = weekDays(r.week_start)
  const work = rows(d.work, (w, i) => `<tr><td class="c">${i + 1}</td><td>${v(w?.package ?? '')}</td><td>${v(w?.done ?? '')}</td><td class="c nw">${v(w?.qty ?? '')}</td><td class="c">${v(w?.unit ?? '')}</td><td class="c nw">${v(w?.cum ?? '')}</td><td class="c">${v(w?.plan ?? '')}</td><td class="c">${v(w?.actual ?? '')}</td><td>${cbs([[w?.status === 'on_time', 'On time'], [w?.status === 'delayed', 'Delayed']]).replace('cbs', 'cbs col')}</td></tr>`)
  const ms = rows(d.milestones, (m) => {
    const late = m && m.baseline && m.forecast ? Math.round((Date.parse(m.forecast) - Date.parse(m.baseline)) / 86400000) : null
    return `<tr><td>${v(m?.name ?? '')}</td><td class="c">${m?.baseline ? dmy(m.baseline) : ''}</td><td class="c">${m?.forecast ? dmy(m.forecast) : ''}</td><td class="c">${late !== null && !Number.isNaN(late) && late > 0 ? late : late === null || Number.isNaN(late) ? '' : '0'}</td><td>${cbs([[m?.status === 'done', 'Done'], [m?.status === 'on_track', 'On track'], [m?.status === 'late', 'Late']])}</td><td>${v(m?.reason ?? '')}</td></tr>`
  })
  const mc = d.man_cols
  const shown = MACHINES.map((name, k) => ({ name, k })).filter(({ k }) => d.man.some((x) => (x.machines[k] ?? '').trim()))
  const machines = shown.length ? shown : MACHINES.slice(0, 4).map((name, k) => ({ name, k }))
  const dayMen = (i: number) => total(d.man[i].men)
  const dayMac = (i: number) => total(machines.map(({ k }) => d.man[i].machines[k] ?? ''))
  const manRows = DAY_NAMES.map((n, i) => `<tr><td class="b">${n}</td>${mc.map((_, k) => `<td class="c">${v(d.man[i].men[k] ?? '')}</td>`).join('')}<td class="c b">${dayMen(i)}</td>${machines.map(({ k }) => `<td class="c">${v(d.man[i].machines[k] ?? '')}</td>`).join('')}<td class="c b">${dayMac(i)}</td><td class="c">${v(d.man[i].hours)}</td></tr>`).join('')
  const worked = DAY_NAMES.filter((_, i) => d.days[i].dpr_no || d.man[i].men.some((x) => x.trim())).length || 1
  const sum = (vals: string[]) => total(vals)
  const avg = (vals: string[]) => (vals.some((x) => x.trim()) ? String(Math.round((vals.reduce((t, x) => t + num(x), 0) / worked) * 10) / 10) : '')
  const colVals = (fn: (i: number) => string) => DAY_NAMES.map((_, i) => fn(i))
  const line = (label: string, f: (vals: string[]) => string) => `<tr class="tot"><td class="b">${label}</td>${mc.map((_, k) => `<td class="c">${f(colVals((i) => d.man[i].men[k] ?? ''))}</td>`).join('')}<td class="c">${f(colVals(dayMen))}</td>${machines.map(({ k }) => `<td class="c">${f(colVals((i) => d.man[i].machines[k] ?? ''))}</td>`).join('')}<td class="c">${f(colVals(dayMac))}</td><td class="c">${f(colVals((i) => d.man[i].hours))}</td></tr>`
  const n = mc.length + machines.length + 4
  const w = Math.floor((92 / (n - 1)) * 10) / 10
  const trades = MAN_CATEGORIES.map((c, i) => `${esc(c)} <b>${v(d.trades[i]) || '__'}</b>`).join(' &nbsp; ')
  return `<div class="body"><div class="in">${header(p, img, 'WEEKLY PROGRESS REPORT')}
<div class="sec" style="margin-top:0">${bar(4, 'Work Package Progress', 'From DPR 02 + Project Schedule')}
<table class="t small">${cols([3.5, 20, 29, 8, 7, 8.5, 7, 7, 10])}<tr><th>#</th><th>Work Package</th><th>Work done this week</th><th>Qty (week)</th><th>Unit</th><th>Cum. Qty</th><th>Plan %</th><th>Actual %</th><th>Status</th></tr>${work}</table></div>
<div class="sec">${bar(5, 'Key Milestones', 'Baseline from contractor & supplier schedules')}
<table class="t small">${cols([26, 10, 10, 7, 23, 24])}<tr><th>Milestone</th><th>Baseline</th><th>Forecast</th><th>Days late</th><th>Status</th><th>Reason / Recovery action</th></tr>${ms}</table></div>
<div class="sec">${bar(6, 'Manpower & Machinery – Day by Day', 'From DPR 03 (TOTAL rows)')}
<table class="t small">${cols([8, ...Array.from({ length: n - 1 }, () => w)])}<tr><th>Day</th>${mc.map((c) => `<th>${esc(c)}</th>`).join('')}<th>Total men</th>${machines.map(({ name }) => `<th>${esc(name)}</th>`).join('')}<th>Total machines</th><th>Machine hours</th></tr>
${manRows}${line('TOTAL', sum)}${line('AVG / DAY', avg)}</table>
<div class="trades"><b>Manpower by trade (week total):</b> ${trades}</div></div></div></div>`
}

function pageThree(r: WprPrintInput, img: (n: string) => string): string {
  const { project: p, data: d } = r
  const mat = rows(d.materials, (m) => `<tr><td>${v(m?.material ?? '')}</td><td class="c">${v(m?.unit ?? '')}</td><td class="c">${v(m?.week ?? '')}</td><td class="c">${v(m?.cum ?? '')}</td><td>${cbs([[m?.by === 'client', 'Client'], [m?.by === 'contractor', 'Contractor']])}</td><td class="c">${v(m?.rejected ?? '')}</td><td class="c">${v(m?.balance ?? '')}</td></tr>`)
  const half = Math.ceil(d.qc.length / 2)
  const qc = Array.from({ length: half }, (_, i) => {
    const a = d.qc[i]
    const b = d.qc[i + half]
    return `<tr><td>${v(a.item)}</td><td class="c">${v(a.week)}</td><td class="c">${v(a.cum)}</td><td>${b ? v(b.item) : ''}</td><td class="c">${b ? v(b.week) : ''}</td><td class="c">${b ? v(b.cum) : ''}</td></tr>`
  }).join('')
  const bills = rows(d.bills, (b) => `<tr><td>${v(b?.contractor ?? '')}</td><td>${v(b?.bill_no ?? '')}</td><td class="c">${b?.submitted ? dmy(b.submitted) : ''}</td><td class="r">${v(b?.claimed ?? '')}</td><td class="r">${v(b?.verified ?? '')}</td><td>${cbs([[b?.status === 'under_check', 'Under check'], [b?.status === 'sent', 'Sent']])}</td><td>${v(b?.remarks ?? '')}</td></tr>`)
  const issues = rows(d.issues, (x, i) => `<tr><td class="c">${i + 1}</td><td>${v(x?.issue ?? '')}</td><td class="c">${x?.raised ? dmy(x.raised) : ''}</td><td>${v(x?.pending_with ?? '')}</td><td>${cbs(IMPACTS.map((m) => [Boolean(x?.impact.includes(m)), m]))}</td><td class="c">${x?.needed_by ? dmy(x.needed_by) : ''}</td><td>${cbs([[x?.status === 'open', 'Open'], [x?.status === 'closed', 'Closed']])}</td></tr>`)
  const look = rows(d.look, (x, i) => `<tr><td class="c">${i + 1}</td><td>${v(x?.activity ?? '')}</td><td>${v(x?.package ?? '')}</td><td>${v(x?.contractor ?? '')}</td><td class="c">${v(x?.target ?? '')}</td><td>${cbs([[x?.hold === 'yes', 'Yes'], [x?.hold === 'no', 'No']])}</td><td>${v(x?.resources ?? '')}</td></tr>`)
  return `<div class="body"><div class="in">${header(p, img, 'WEEKLY PROGRESS REPORT')}
<div class="sec" style="margin-top:0">${bar(7, 'Materials Received This Week', 'From DPR 04, added up by material')}
<table class="t small">${cols([24, 9, 11, 12, 20, 11, 13])}<tr><th>Material</th><th>Unit</th><th>Received (week)</th><th>Cum. received</th><th>Supplied by</th><th>Rejected qty</th><th>Client material balance at site</th></tr>${mat}</table></div>
<div class="sec">${bar(8, 'Quality Control Summary', 'From pour cards, test register & NCR register')}
<table class="t small">${cols([30, 10, 10, 30, 10, 10])}<tr><th>Inspections & Concrete</th><th>Week</th><th>Cum.</th><th>Tests & Non-conformance</th><th>Week</th><th>Cum.</th></tr>${qc}</table></div>
<div class="sec">${bar(9, 'Contractor Billing & Cost Status', 'Cl. 6.3 & 7.3')}
<table class="t small">${cols([18, 11, 11, 12, 14, 17, 17])}<tr><th>Contractor</th><th>RA Bill No.</th><th>Submitted on</th><th>Claimed (₹)</th><th>Verified & recommended (₹)</th><th>Status</th><th>Remarks</th></tr>${bills}</table></div>
<div class="sec">${bar(10, 'Issues, Hindrances & Decisions Required', 'Drawings, approvals, materials, labour, weather, payments')}
<table class="t small">${cols([4, 30, 10, 14, 19, 10, 13])}<tr><th>#</th><th>Issue / Decision needed</th><th>Raised on</th><th>Pending with</th><th>Impact</th><th>Needed by</th><th>Status</th></tr>${issues}</table></div>
<div class="sec">${bar(11, 'Look-ahead – Next Week', 'Activities, target qty and inspections to book')}
<table class="t small">${cols([4, 26, 16, 14, 11, 12, 17])}<tr><th>#</th><th>Planned activity</th><th>Work package</th><th>Contractor</th><th>Target qty</th><th>Inspection / Hold point</th><th>Resources needed</th></tr>${look}</table></div></div></div>`
}

function pageFour(r: WprPrintInput, img: (n: string) => string, photos: Map<string, string>): string {
  const { project: p, data: d } = r
  const blank = (s: string, mm: number) => (s.trim() ? `<u>${esc(s)}</u>` : `<span class="ln" style="width:${mm}mm"></span>`)
  const pics = d.photos.slice(0, 4).map((x, i) => {
    const src = x.file ? photos.get(`${x.report_id}/${x.file}`) : ''
    return `<div><div class="pbox">${src ? `<img src="${src}" alt="">` : `Photo ${i + 1}`}</div><div class="cap">Photo ${i + 1}:&nbsp; Date ${blank(x.date ? dmy(x.date) : '', 14)}&nbsp; Location ${blank(x.location, 16)}&nbsp; Activity ${blank(x.activity, 22)}</div></div>`
  }).join('')
  return `<div class="body"><div class="in">${header(p, img, 'WEEKLY PROGRESS REPORT')}
<div class="sec" style="margin-top:0">${bar(12, 'Key Photographs of the Week', 'Date-stamped photos from the DPRs')}<div class="ph big">${pics}</div></div>
${withQr(`<table class="sig" style="margin-top:6mm">${cols([33.3, 33.3, 33.4])}<tr><th>Prepared by – Project Manager</th><th>Reviewed by – Senior Project Manager</th><th>Received by – Client Representative</th></tr>
<tr><td>Name: <b>${v(r.prepared_by)}</b></td><td>Name: <b>${v(r.reviewed_by)}</b></td><td>Name: <b>${v(d.client_rep)}</b></td></tr>
<tr><td>Date: <b>${esc(date(r.prepared_at))}</b></td><td>Date: <b>${esc(date(r.reviewed_at))}</b></td><td>Date:</td></tr></table>`, pmcPublicUrl('w', r.public_token))}</div></div>`
}

/** The picked photos as data URLs, by "dpr id/file" */
export async function wprPhotos(data: WprData): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  await Promise.all(data.photos.slice(0, 4).filter((x) => x.file && x.report_id).map(async (x) => {
    try { out.set(`${x.report_id}/${x.file}`, await blobToDataUrl(await photoBlob(x.file, x.report_id))) } catch { /* left out of the print */ }
  }))
  return out
}

export function wprHtml(r: WprPrintInput, photos: Map<string, string>): string {
  const origin = window.location.origin
  const img = (name: string) => `${origin}/letterhead/${name}`
  const marks = `<div class="brandbar"></div><img class="wm" src="${img('ncs-mark.png')}" alt="">${r.status !== 'approved' ? '<div class="draft">DRAFT</div>' : ''}`
  const no = r.report_no || 'WPR/____'
  const title = ['WPR', r.report_no.replace(/^WPR\/?/, ''), dmy(r.week_start)].filter(Boolean).join(' ')
  const pages = [pageOne(r, img), pageTwo(r, img), pageThree(r, img), pageFour(r, img, photos)]
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="${FONT_URL}" rel="stylesheet"><style>${PMC_PRINT_CSS}${EXTRA_CSS}</style></head><body>
<div class="toolbar"><button type="button" onclick="window.print()">Print / Save as PDF</button><span>Choose “Save as PDF” as the printer to get a PDF. Paper: A4, margins: none, background graphics on.</span></div>
${pages.map((body, i) => `<div class="sheet">${marks}${body}${pmcFooter(no, 'Weekly Progress Report', i + 1, pages.length)}</div>`).join('\n')}
<script>${PMC_FIT}</script>
</body></html>`
}

/** Opens the report in a new tab, ready to print. Pass a window opened during the click so pop-ups are allowed. */
export async function openWprPrint(r: WprPrintInput, target?: Window | null): Promise<void> {
  const w = target ?? window.open('', '_blank')
  if (!w) { window.alert('Allow pop-ups for this site to print the report.'); return }
  w.document.open()
  w.document.write(waitingHtml('Preparing the report…'))
  w.document.close()
  const photos = await wprPhotos(r.data)
  w.document.open()
  w.document.write(wprHtml(r, photos))
  w.document.close()
  addPrintBackBar(w)
  w.focus()
}
