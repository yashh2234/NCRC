/**
 * Public report page on reports.namotech.in (built separately, see vite.public.config.ts).
 * Opened from the QR code on an approved report: /r/{token} → the full lab report, as printed;
 * /d|w|v|s/{token} → a PMC report (daily, weekly, site visit, schedule update), as printed, with its photos.
 * Talks only to /api/public/… on its own domain; nothing else of the software is reachable.
 */
import { buildReportHtml } from './lib/reportPrint'
import { normalizeData, setPublicPhotoSource, type PmcProject, type PmcReport } from './lib/pmc'
import { pmcPhotos, pmcReportHtml } from './lib/pmcPrint'
import { normalizeWpr, type Wpr } from './lib/pmcWeekly'
import { wprHtml, wprPhotos, wprPrintInput } from './lib/pmcWeeklyPrint'
import { normalizeVisit, type Visit } from './lib/pmcVisit'
import { visitHtml, visitPhotos, visitPrintInput } from './lib/pmcVisitPrint'
import { normalizeSchedule, type SchedUpdate } from './lib/pmcSchedule'
import { scheduleHtml } from './lib/pmcSchedulePrint'
import { normalizeMpr, type Mpr } from './lib/pmcMonthly'
import { mprHtml, mprPrintInput } from './lib/pmcMonthlyPrint'
import { normalizePour, type Pour } from './lib/pmcPour'
import { pourHtml, pourPrintInput } from './lib/pmcPourPrint'

type Rec = Record<string, unknown>

function showMessage(title: string, body: string): void {
  const root = document.getElementById('root')
  if (!root) return
  root.innerHTML = ''
  const box = document.createElement('div')
  box.className = 'msg'
  const h = document.createElement('h1')
  h.textContent = title
  const p = document.createElement('p')
  p.textContent = body
  box.append(h, p)
  root.append(box)
}

/** Writes the report page over this one: A4-wide viewport, phones show the whole sheet scaled (pinch to zoom) */
function writePage(html: string, width: number): void {
  document.open()
  document.write(html
    .replace('<head>', `<head><meta name="viewport" content="width=${width}"><meta name="robots" content="noindex, nofollow">`)
    // No print bar: the page is for reading
    .replace('</style>', '.toolbar{display:none!important}</style>'))
  document.close()
}

type Kind = 'd' | 'w' | 'v' | 's' | 'm' | 'p'

/** A PMC report from its QR: the same sheet as the PDF */
async function pmc(kind: Kind, token: string): Promise<void> {
  const res = await fetch(`/api/public/pmc/${kind}/${token}`, { headers: { Accept: 'application/json' } })
  if (res.status === 404) {
    showMessage('Report not found', 'This report link is not valid, or the report is no longer approved. Please contact Namotech Consultancy Services LLP.')
    return
  }
  if (!res.ok) throw new Error(String(res.status))
  const r = ((await res.json()) as { data: Rec }).data as Rec & { project: PmcProject }
  setPublicPhotoSource(kind, token)
  if (kind === 'd') {
    const d = r as unknown as PmcReport & { project: PmcProject }
    const data = normalizeData(d.data, d.project)
    const input = { project: d.project, public_token: d.public_token, report_no: d.report_no, report_date: d.report_date, status: d.status, data, prepared_by: d.submitted_by_name || d.created_by_name, prepared_at: d.submitted_at, pours: d.pours ?? [] }
    writePage(pmcReportHtml(input, await pmcPhotos(data, d.id)), 840)
  } else if (kind === 'w') {
    const w = r as unknown as Wpr & { project: PmcProject }
    const input = wprPrintInput(w.project, w, normalizeWpr(w.data, w.project))
    writePage(wprHtml(input, await wprPhotos(input.data)), 840)
  } else if (kind === 'v') {
    const v = r as unknown as Visit & { project: PmcProject }
    const input = visitPrintInput(v.project, v, normalizeVisit(v.data, v.project))
    writePage(visitHtml(input, await visitPhotos(input)), 840)
  } else if (kind === 'm') {
    const m = r as unknown as Mpr & { project: PmcProject }
    writePage(mprHtml(mprPrintInput(m.project, m, normalizeMpr(m.data, m.project))), 840)
  } else if (kind === 'p') {
    const c = r as unknown as Pour & { project: PmcProject }
    writePage(pourHtml(pourPrintInput(c.project, c, normalizePour(c.data, c.project))), 840)
  } else {
    const s = r as unknown as SchedUpdate & { project: PmcProject }
    writePage(scheduleHtml({ project: s.project, public_token: s.public_token, report_no: s.report_no, data_date: s.data_date, status: s.status, data: normalizeSchedule(s.data) }), 1160)
  }
}

async function main(): Promise<void> {
  const path = window.location.pathname
  const pm = path.match(/^\/([dwvsmp])\/([A-Za-z0-9]{16,40})\/?$/)
  if (pm) {
    try {
      await pmc(pm[1] as Kind, pm[2])
    } catch {
      showMessage('Could not load the report', 'Please check your internet connection and scan again.')
    }
    return
  }
  const token = path.match(/^\/r\/([A-Za-z0-9]{16,40})\/?$/)?.[1]
  if (!token) {
    showMessage('Namotech Consultancy Services LLP', 'Scan the QR code on a report to view it.')
    return
  }
  try {
    const res = await fetch(`/api/public/reports/${token}`, { headers: { Accept: 'application/json' } })
    if (res.status === 404) {
      showMessage('Report not found', 'This report link is not valid, or the report is no longer approved. Please contact Namotech Consultancy Services LLP.')
      return
    }
    if (!res.ok) throw new Error(String(res.status))
    const data = (await res.json()) as { type: string; report: Rec; details: Rec[] }
    // The report page replaces this one (same layout as the print, QR included)
    document.open()
    // A4-wide viewport: phones show the whole sheet scaled to the screen (pinch to zoom)
    const html = buildReportHtml(data.type, data.report, data.details)
      .replace('<head>', '<head><meta name="viewport" content="width=840"><meta name="robots" content="noindex, nofollow">')
    document.write(html)
    document.close()
  } catch {
    showMessage('Could not load the report', 'Please check your internet connection and scan again.')
  }
}

void main()
