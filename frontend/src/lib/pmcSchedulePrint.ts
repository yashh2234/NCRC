/**
 * Weekly Project Schedule printed like Weekly_Project_Schedule Rev 1 on A3 landscape: Master Schedule & Gantt,
 * 3-Week Look-ahead (the activities in the window) with constraints, Weekly Progress & S-curve, Schedule Update Log.
 * Long tables run on to the next page with their headings. Not yet approved → DRAFT across it.
 */
import { dmy, type PmcProject, type ReportStatus } from './pmc'
import { PMC_PRINT_CSS, esc, header } from './pmcPrint'
import { addPrintBackBar } from './printBack'
import { FONT_URL } from './quotationPrint'
import { SERVICES } from './bills'
import { addDays, dayName } from './pmcWeekly'
import {
  barOf, calcSchedule, ganttWeeks, inWindow, lookAheadStart, overallOf, pct, sCurveRows, sCurveSvg,
  type SchedData, type SchedRow,
} from './pmcSchedule'

export interface SchedPrintInput {
  project: PmcProject
  id: number | null
  report_no: string
  data_date: string
  status: ReportStatus
  prepared_by: string
  data: SchedData
  /** The project's other updates (S-curve and log) */
  history: SchedRow[]
}

const CSS = `
@page{size:A3 landscape;margin:8mm 9mm}
body{font-size:7.4pt}
.pg{position:relative;padding:0 2mm;break-before:page;page-break-before:always}
.pg:first-of-type{break-before:auto;page-break-before:auto}
.top{display:flex;gap:4mm;align-items:center;margin:0 0 2.5mm;flex-wrap:wrap}
.top .box{border:1px solid var(--line);padding:1mm 2.5mm;border-radius:1mm;background:var(--tint-2)}
.top .box b{color:var(--brand)}
.sch th{font-size:6.2pt;letter-spacing:.2px;padding:.8mm .5mm;vertical-align:middle}
.sch td{padding:.5mm .8mm;font-size:6.8pt;height:4.4mm}
.sch thead{display:table-header-group}
.sch tr{break-inside:avoid;page-break-inside:avoid}
.sch tr.grp td{background:#e4e9f4;font-weight:700;color:var(--brand)}
.sch td.wk{padding:0;width:6mm}
.sch td.cur{background:#fff3d6}
.b-base{background:#a9bfe6!important}
.b-act{background:#0b2a63!important}
.b-late{background:#f2a5a5!important}
.b-ms{background:#d30202!important}
.st{white-space:nowrap}
.st-late{color:#b91c1c;font-weight:700}
.st-need{color:#b45309}
.st-done{color:#047857;font-weight:700}
.red{color:#d30202;font-weight:700}
.legend{display:flex;gap:5mm;flex-wrap:wrap;margin-top:3mm;font-size:7pt;color:var(--text2)}
.legend i{display:inline-block;width:6mm;height:3mm;margin-right:1.5mm;vertical-align:-.5mm;border:1px solid var(--line)}
.notes{margin-top:2mm;font-size:7pt}
.notes b{color:var(--accent)}
.ftl{margin-top:4mm;padding:1.5mm 3mm;border-radius:1.5mm;background:var(--tint);font-size:7pt;color:#5B6878;display:flex;justify-content:space-between}
.ftl .services{color:var(--brand);font-weight:600}
.draft{position:fixed;top:40%}
@media screen{body{background:#e5e7eb}.pg{background:#fff;width:400mm;margin:16px auto;padding:10mm;box-shadow:0 2px 12px rgba(0,0,0,.18)}}
`

const v = (s: string) => esc(s)
const d2 = (iso: string) => (iso ? dmy(iso).replace(/\/(\d{2})(\d{2})$/, '-$2').replace(/\//g, '-') : '')
const dShort = (iso: string) => { const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? `${m[3]}-${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(m[2]) - 1]}` : iso }
const stClass = (s: string) => (s === 'Late start' || s === 'Behind' ? 'st-late' : s === 'Dates needed' ? 'st-need' : s === 'Completed' ? 'st-done' : '')

export function scheduleHtml(r: SchedPrintInput): string {
  const { project: p, data: d } = r
  const origin = window.location.origin
  const img = (name: string) => `${origin}/letterhead/${name}`
  const calc = calcSchedule(d.activities, r.data_date)
  const all = overallOf(d.activities, calc)
  const weeks = ganttWeeks(d.activities, p, r.data_date)
  const curWeek = weeks.findIndex((w) => r.data_date >= w && r.data_date <= addDays(w, 6))
  const foot = (name: string) => `<div class="ftl"><span>${esc(r.report_no || 'Schedule update')} · ${esc(p.short_name)}</span><span class="services">${SERVICES.map(esc).join(' • ')}</span><span>${esc(name)}</span></div>`
  const wkNo = curWeek >= 0 ? curWeek + 1 : ''

  // Master schedule & Gantt
  const rows = d.activities.map((a, i) => {
    const c = calc[i]
    const cells = weeks.map((w, k) => { const b = barOf(a, c, w, addDays(w, 6), r.data_date); return `<td class="wk${k === curWeek ? ' cur' : ''}${b ? ` b-${b}` : ''}"></td>` }).join('')
    if (a.group) {
      return `<tr class="grp"><td>${v(a.id)}</td><td>${v(a.name)}</td><td>${v(a.responsible)}</td><td></td><td></td><td class="c">${d2(c.start)}</td><td class="c">${d2(c.finish)}</td><td class="c">${c.days ?? ''}</td><td></td><td></td><td></td><td></td><td class="c">${pct(c.actual)}</td><td class="c">${pct(c.planned)}</td><td class="c">${pct(c.variance, true)}</td><td></td><td></td><td></td>${cells}</tr>`
    }
    return `<tr><td>${v(a.id)}</td><td>${v(a.name)}</td><td>${v(a.responsible)}</td><td class="c">${v(a.unit)}</td><td class="r">${v(a.total_qty)}</td><td class="c">${d2(a.b_start)}</td><td class="c">${d2(a.b_finish)}</td><td class="c">${c.days ?? ''}</td><td class="c">${v(a.pred)}</td><td class="c">${d2(a.f_start)}</td><td class="c">${d2(a.a_finish)}</td><td class="r">${v(a.qty_done)}</td><td class="c">${c.status === 'Dates needed' ? '' : pct(c.actual)}</td><td class="c">${pct(c.planned)}</td><td class="c">${c.status === 'Dates needed' ? '' : pct(c.variance, true)}</td><td class="st ${stClass(c.status)}">${v(String(c.status))}</td><td class="c">${a.critical ? 'Yes' : ''}</td><td class="${a.flag ? 'red' : ''}">${v(a.remarks)}</td>${cells}</tr>`
  }).join('')
  const gw = weeks.length
  const master = `<section class="pg">${header(p, img, 'WEEKLY PROJECT SCHEDULE')}
<div class="bar"><span class="no">01</span><span>Master Schedule & Gantt</span><em>Updated weekly; baseline from the contractors' schedules</em></div>
<div class="top"><span class="box">Data date <b>${dmy(r.data_date)} (${dayName(r.data_date)})</b></span><span class="box">Week No. <b>${wkNo}</b></span><span class="box">Update No. <b>${v(r.report_no)}</b></span><span class="box">Prepared by <b>${v(r.prepared_by)}</b></span>
<span class="box">Overall: Planned <b>${pct(all.planned)}</b> | Actual <b>${pct(all.actual)}</b> | Variance <b>${pct(all.variance, true)}</b></span><span class="box">Activities behind / late <b>${all.behind}</b></span></div>
<table class="sch"><colgroup><col style="width:2.2%"><col style="width:13%"><col style="width:5.6%"><col style="width:2.4%"><col style="width:3%"><col style="width:3.6%"><col style="width:3.6%"><col style="width:2.2%"><col style="width:3.2%"><col style="width:3.6%"><col style="width:3.6%"><col style="width:3%"><col style="width:2.6%"><col style="width:2.8%"><col style="width:3%"><col style="width:4.4%"><col style="width:2.4%"><col style="width:12%">${weeks.map(() => `<col style="width:${(19.8 / gw).toFixed(2)}%">`).join('')}</colgroup>
<thead><tr><th>ID</th><th>Activity</th><th>Responsible</th><th>Unit</th><th>Total qty</th><th>Baseline start</th><th>Baseline finish</th><th>Days</th><th>Predecessor</th><th>Forecast / actual start</th><th>Actual finish</th><th>Qty done (cum.)</th><th>Actual %</th><th>Planned %</th><th>Variance</th><th>Status</th><th>Critical</th><th>Remarks / Interface</th>${weeks.map((w, k) => `<th title="${dShort(w)}">W${k + 1}<br>${dShort(w)}</th>`).join('')}</tr></thead>
<tbody>${rows}</tbody></table>
<div class="legend"><span><i class="b-base"></i>Baseline (planned)</span><span><i class="b-act"></i>Actual progress</span><span><i class="b-late"></i>Behind / late start</span><span><i class="b-ms"></i>Milestone (1 day)</span><span><i style="background:#fff3d6"></i>Current week (data date)</span></div>
${d.notes.some((n) => n.trim()) ? `<div class="notes"><b>Schedule review – points to close before the Client approves the baseline:</b><br>${d.notes.filter((n) => n.trim()).map((n, i) => `${i + 1}. ${v(n)}`).join('<br>')}</div>` : ''}
${foot('Master Schedule & Gantt')}</section>`

  // 3-week look-ahead
  const la = lookAheadStart(r.data_date, p)
  const days = Array.from({ length: 21 }, (_, i) => addDays(la, i))
  const laRows = d.activities.map((a, i) => ({ a, c: calc[i], i })).filter(({ a, c, i }) => {
    if (!a.group) return inWindow(a, c, la)
    for (let j = i + 1; j < d.activities.length && !d.activities[j].group; j += 1) if (inWindow(d.activities[j], calc[j], la)) return true
    return false
  }).map(({ a, c }) => {
    const cells = days.map((day) => { const b = barOf(a, c, day, day, r.data_date); return `<td class="wk${day === r.data_date ? ' cur' : ''}${b ? ` b-${b}` : ''}"></td>` }).join('')
    return a.group
      ? `<tr class="grp"><td>${v(a.id)}</td><td>${v(a.name)}</td><td>${v(a.responsible)}</td><td class="c">${d2(c.start)}</td><td class="c">${d2(c.finish)}</td><td>Group</td>${cells}</tr>`
      : `<tr><td>${v(a.id)}</td><td>${v(a.name)}</td><td>${v(a.responsible)}</td><td class="c">${d2(a.f_start || c.start)}</td><td class="c">${d2(a.a_finish || c.finish)}</td><td class="st ${stClass(String(c.status))}">${v(String(c.status))}</td>${cells}</tr>`
  }).join('')
  const cons = d.constraints.filter((x) => Object.values(x).some((y) => String(y).trim()))
  const consRows = (cons.length ? cons : d.constraints.slice(0, 2)).map((x, i) => `<tr><td class="c">${i + 1}</td><td>${v(x.constraint)}</td><td class="c">${v(x.activity)}</td><td>${v(x.responsible)}</td><td class="c">${d2(x.needed_by)}</td><td>${x.status === 'open' ? 'Open' : x.status === 'closed' ? 'Closed' : ''}</td></tr>`).join('')
  const look = `<section class="pg">${header(p, img, '3-WEEK LOOK-AHEAD')}
<div class="bar"><span class="no">02</span><span>Weekly look-ahead (from data date)</span><em>For the weekly coordination meeting (Cl. 6.7(b)); the activities in the window</em></div>
<table class="sch"><colgroup><col style="width:3%"><col style="width:20%"><col style="width:10%"><col style="width:5%"><col style="width:5%"><col style="width:6%">${days.map(() => '<col style="width:2.43%">').join('')}</colgroup>
<thead><tr><th rowspan="2">ID</th><th rowspan="2">Activity</th><th rowspan="2">Responsible</th><th rowspan="2">Start</th><th rowspan="2">Finish</th><th rowspan="2">Status</th>${[0, 1, 2].map((k) => `<th colspan="7">Week ${k + 1} · ${dShort(days[k * 7])}</th>`).join('')}</tr>
<tr>${days.map((day) => `<th>${dayName(day).slice(0, 2)}<br>${day.slice(8)}</th>`).join('')}</tr></thead><tbody>${laRows || '<tr><td colspan="27" class="c">No activities in these 3 weeks</td></tr>'}</tbody></table>
<div class="bar" style="margin-top:4mm"><span>Constraints to clear before work starts</span><em>Drawings, material, labour, approvals, inspections</em></div>
<table class="sch" style="width:65%"><colgroup><col style="width:5%"><col style="width:45%"><col style="width:12%"><col style="width:16%"><col style="width:11%"><col style="width:11%"></colgroup>
<thead><tr><th>#</th><th>Constraint</th><th>Activity ID</th><th>Responsible</th><th>Needed by</th><th>Status</th></tr></thead><tbody>${consRows}</tbody></table>
${foot('3-Week Look-ahead')}</section>`

  // Weekly progress & S-curve
  const curve = sCurveRows(d.activities, weeks, r.history, { id: r.id, data_date: r.data_date, actual: all.actual, remarks: d.log.remarks })
  const curveRows = curve.map((x) => `<tr><td class="c b">${x.label}</td><td class="c">${dmy(x.start)}</td><td class="c">${dmy(x.end)}</td><td class="c">${pct(x.plannedCum)}</td><td class="c">${pct(x.actualCum)}</td><td class="c">${pct(x.plannedWeek)}</td><td class="c">${pct(x.actualWeek)}</td><td class="c">${pct(x.variance, true)}</td><td>${v(x.remarks)}</td></tr>`).join('')
  const progress = `<section class="pg">${header(p, img, 'WEEKLY PROGRESS & S-CURVE')}
<div class="bar"><span class="no">03</span><span>Planned vs actual – week by week</span><em>Planned % from the baseline dates; actual % from each weekly update (overall)</em></div>
<table class="sch" style="width:75%"><colgroup><col style="width:6%"><col style="width:10%"><col style="width:10%"><col style="width:9%"><col style="width:9%"><col style="width:9%"><col style="width:9%"><col style="width:8%"><col style="width:30%"></colgroup>
<thead><tr><th>Week</th><th>Week start</th><th>Week end</th><th>Planned cum. %</th><th>Actual cum. %</th><th>Planned this week %</th><th>Actual this week %</th><th>Variance</th><th>Remarks / Key delays</th></tr></thead><tbody>${curveRows}</tbody></table>
<div style="margin-top:5mm;width:75%;border:1px solid var(--line);padding:3mm"><div style="text-align:center;font-weight:700;color:var(--brand);margin-bottom:2mm">S-Curve – Planned vs Actual (cumulative)</div>${sCurveSvg(curve)}</div>
${foot('Weekly Progress & S-Curve')}</section>`

  // Update log
  const ups = [...r.history.filter((h) => h.id !== r.id).map((h) => ({ no: h.report_no, date: h.data_date, planned: h.planned_pct, actual: h.actual_pct, log: h.log })),
    { no: r.report_no || 'This update', date: r.data_date, planned: all.planned, actual: all.actual, log: { ...d.log, behind: all.behindList } }]
    .sort((x, y) => x.date.localeCompare(y.date))
  const logRows = ups.map((u, i) => `<tr><td class="c">${i + 1}</td><td class="c">${v(u.no)}</td><td class="c">${dmy(u.date)}</td><td class="c">${pct(u.planned)}</td><td class="c">${pct(u.actual)}</td><td>${v(u.log?.behind ?? '')}</td><td>${v(u.log?.reason ?? '')}</td><td>${v(u.log?.recovery ?? '')}</td><td class="c">${u.log?.sent_on ? dmy(u.log.sent_on) : ''}</td></tr>`).join('')
  const log = `<section class="pg">${header(p, img, 'SCHEDULE UPDATE LOG')}
<div class="bar"><span class="no">04</span><span>Revision history</span><em>One line per weekly update</em></div>
<table class="sch" style="width:80%"><colgroup><col style="width:4%"><col style="width:8%"><col style="width:8%"><col style="width:7%"><col style="width:7%"><col style="width:24%"><col style="width:17%"><col style="width:17%"><col style="width:8%"></colgroup>
<thead><tr><th>Sr.</th><th>Update No.</th><th>Data date</th><th>Planned %</th><th>Actual %</th><th>Critical activities behind</th><th>Reason</th><th>Recovery plan</th><th>Sent to client on</th></tr></thead><tbody>${logRows}</tbody></table>
${foot('Schedule Update Log')}</section>`

  const title = ['Schedule', r.report_no.replace(/^SU\/?/, 'SU '), dmy(r.data_date)].filter(Boolean).join(' ')
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="${FONT_URL}" rel="stylesheet"><style>${PMC_PRINT_CSS}${CSS}</style></head><body>
<div class="toolbar"><button type="button" onclick="window.print()">Print / Save as PDF</button><span>Paper: A3 landscape, background graphics on. Choose “Save as PDF” to get a PDF.</span></div>
${r.status !== 'approved' ? '<div class="draft">DRAFT</div>' : ''}
${master}${look}${progress}${log}
</body></html>`
}

/** Opens the schedule in a new tab, ready to print. Pass a window opened during the click so pop-ups are allowed. */
export function openSchedulePrint(r: SchedPrintInput, target?: Window | null): void {
  const w = target ?? window.open('', '_blank')
  if (!w) { window.alert('Allow pop-ups for this site to print the schedule.'); return }
  w.document.open()
  w.document.write(scheduleHtml(r))
  w.document.close()
  addPrintBackBar(w)
  w.focus()
}
