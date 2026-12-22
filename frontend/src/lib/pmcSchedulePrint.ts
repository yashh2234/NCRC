/**
 * Project Schedule printed like Project_Schedule Rev 3 (Excel) on A4 landscape: status date, week no., planned / actual
 * progress and the status counts, then the baseline & progress table, notes and the Prepared / Reviewed boxes. A long
 * table runs on to the next page with its heading. Not yet approved → DRAFT across it.
 */
import { dmy, type PmcProject, type ReportStatus } from './pmc'
import { PMC_PRINT_CSS, esc, header, pmcPublicUrl, withQr } from './pmcPrint'
import { addPrintBackBar } from './printBack'
import { FONT_URL } from './quotationPrint'
import { SERVICES } from './bills'
import { calcSchedule, delayText, overallOf, pct, schedWeekNo, type SchedData } from './pmcSchedule'

export interface SchedPrintInput {
  project: PmcProject
  report_no: string
  data_date: string
  status: ReportStatus
  data: SchedData
  /** Approved: key of its public link, drawn as a QR */
  public_token?: string | null
}

const CSS = `
@page{size:A4 landscape;margin:8mm 8mm 10mm}
body{font-size:7.2pt}
.pg{position:relative;padding:0 1mm}
.sub2{display:flex;justify-content:space-between;align-items:baseline;margin:0 0 2mm;gap:4mm}
.sub2 b{color:var(--brand);font-size:9pt;letter-spacing:.4px}
.sub2 em{color:var(--muted);font-size:7pt}
.kpi{display:grid;grid-template-columns:1.6fr .7fr 1fr 1fr .9fr .9fr .9fr 1fr .9fr;gap:1.5mm;margin:0 0 2.5mm}
.kpi div{border:1px solid var(--line);border-radius:1mm;padding:1mm 1.5mm;background:var(--tint-2)}
.kpi small{display:block;color:var(--muted);font-size:6.2pt;text-transform:uppercase;letter-spacing:.3px}
.kpi b{font-size:9.5pt;color:var(--brand)}
.kpi .late b{color:#b91c1c}
.sch th{font-size:6pt;letter-spacing:.2px;padding:.8mm .4mm;vertical-align:middle;word-break:normal;overflow-wrap:normal;hyphens:none}
.sch td.c{white-space:nowrap}
.sch td{padding:.5mm .8mm;font-size:6.8pt}
.sch thead{display:table-header-group}
.sch tr{break-inside:avoid;page-break-inside:avoid}
.sch tr.grp td{background:#e4e9f4;font-weight:700;color:var(--brand)}
.st-Completed{color:#047857;font-weight:700}
.st-Delayed{color:#b91c1c;font-weight:700}
.st-In{color:#1d4ed8;font-weight:600}
.st-Dates{color:#b45309}
.crit{color:#b91c1c;font-weight:700}
.notes{margin-top:2.5mm;font-size:6.8pt;line-height:1.4;break-inside:avoid}
.notes b{color:var(--brand)}
.sigs{display:grid;grid-template-columns:1fr 1fr;gap:8mm;margin-top:4mm;break-inside:avoid}
.sigs div{border:1px solid var(--line);border-radius:1mm;padding:2mm 3mm;min-height:14mm}
.sigs small{display:block;color:var(--muted);font-size:6.4pt;text-transform:uppercase;letter-spacing:.3px;margin-bottom:1mm}
.ftl{margin-top:3mm;padding:1.2mm 3mm;border-radius:1.5mm;background:var(--tint);font-size:6.6pt;color:#5B6878;display:flex;justify-content:space-between;gap:4mm}
.ftl .services{color:var(--brand);font-weight:600}
.draft{position:fixed;top:40%}
@media screen{body{background:#e5e7eb}.pg{background:#fff;width:281mm;margin:16px auto;padding:8mm;box-shadow:0 2px 12px rgba(0,0,0,.18)}}
`

const v = (s: string) => esc(s)
const d = (iso: string) => (iso ? dmy(iso) : '')

export function scheduleHtml(r: SchedPrintInput): string {
  const { project: p, data } = r
  const origin = window.location.origin
  const img = (name: string) => `${origin}/letterhead/${name}`
  const calc = calcSchedule(data.activities, r.data_date)
  const all = overallOf(data.activities, calc)
  const wk = schedWeekNo(data.activities, p, r.data_date)

  const rows = data.activities.map((a, i) => {
    const c = calc[i]
    if (a.group) {
      return `<tr class="grp"><td class="c">${v(a.id)}</td><td colspan="3">${v(a.name)}</td><td class="c">${c.days ?? ''}</td><td class="c">${d(c.start)}</td><td class="c">${d(c.finish)}</td><td></td><td></td><td class="c">${pct(c.actual)}</td><td class="c">${pct(c.planned)}</td><td colspan="5"></td></tr>`
    }
    const st = c.status ?? ''
    return `<tr><td class="c">${v(a.id)}</td><td>${v(a.name)}</td><td>${v(a.responsible)}</td><td class="c">${v(a.pred)}</td><td class="c">${c.days ?? ''}</td><td class="c">${d(a.b_start)}</td><td class="c">${d(a.b_finish)}</td><td class="c">${d(a.a_start)}</td><td class="c">${d(a.a_finish)}</td><td class="c">${pct(c.actual)}</td><td class="c">${pct(c.planned)}</td><td class="c">${delayText(c.startDelay)}</td><td class="c">${delayText(c.finishDelay)}</td><td class="st-${st.split(' ')[0]}">${v(st)}</td><td class="c${a.critical ? ' crit' : ''}">${a.critical ? 'Y' : 'N'}</td><td>${v(a.remarks)}</td></tr>`
  }).join('')
  const notes = data.notes.filter((n) => n.trim())
  const widths = [3, 16, 7, 5.4, 3.6, 6.2, 6.2, 6.2, 6.2, 4.6, 4.8, 4.2, 4.2, 6, 3.8, 12.6]

  const body = `<section class="pg">${header(p, img, 'PROJECT SCHEDULE')}
<div class="sub2"><b>BASELINE &amp; PROGRESS SCHEDULE</b><em>PMC Agreement Cl. 6.1 – updated weekly</em></div>
<div class="kpi"><div><small>Status date</small><b>${d(r.data_date)}</b></div><div><small>Week No.</small><b>${wk ?? ''}</b></div>
<div><small>Planned progress</small><b>${pct(all.planned)}</b></div><div><small>Actual progress</small><b>${pct(all.actual)}</b></div>
<div><small>Completed</small><b>${all.counts.Completed}</b></div><div><small>In progress</small><b>${all.counts['In progress']}</b></div>
<div class="late"><small>Delayed</small><b>${all.counts.Delayed}</b></div><div class="late"><small>Critical delayed</small><b>${all.criticalDelayed}</b></div>
<div><small>Dates awaited</small><b>${all.counts['Dates TBC']}</b></div></div>
<table class="sch"><colgroup>${widths.map((w) => `<col style="width:${w}%">`).join('')}</colgroup>
<thead><tr><th>ID</th><th>Activity</th><th>Responsible</th><th>Predecessor</th><th>Plan days</th><th>Baseline start</th><th>Baseline finish</th><th>Actual start</th><th>Actual finish</th><th>% Complete</th><th>Planned % to date</th><th>Start delay (days)</th><th>Finish delay (days)</th><th>Status</th><th>Critical</th><th>Remarks / Hold point</th></tr></thead>
<tbody>${rows}</tbody></table>
${notes.length ? `<div class="notes"><b>Notes</b><br>${notes.map((n, i) => `${i + 1}. ${v(n)}`).join('<br>')}</div>` : ''}
${withQr(`<div class="sigs"><div><small>Prepared by – PMC Project Manager</small>${v(data.prepared_by)}</div><div><small>Reviewed by – PMC Senior Project Manager</small>${v(data.reviewed_by)}</div></div>`, pmcPublicUrl('s', r.public_token))}
<div class="ftl"><span>${esc(r.report_no || 'Schedule update')} · Revision ${esc(data.revision || 'R0')}${data.revision_date ? ` · ${d(data.revision_date)}` : ''}</span><span class="services">${SERVICES.map(esc).join(' • ')}</span><span>${esc(p.short_name)}</span></div>
</section>`

  const title = ['Project schedule', r.report_no.replace(/^SU\/?/, 'SU '), d(r.data_date)].filter(Boolean).join(' ')
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="${FONT_URL}" rel="stylesheet"><style>${PMC_PRINT_CSS}${CSS}</style></head><body>
<div class="toolbar"><button type="button" onclick="window.print()">Print / Save as PDF</button><span>Paper: A4 landscape, background graphics on. Choose “Save as PDF” to get a PDF.</span></div>
${r.status !== 'approved' ? '<div class="draft">DRAFT</div>' : ''}
${body}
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
