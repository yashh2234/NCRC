import { useCallback, useEffect, useMemo, useState } from 'react'
import { LoadingScreen } from '../components/LoadingScreen'
import { ArrowLeft, Bell, BellOff, BellRing, Building2, CalendarDays, ChevronRight, FileDown, Images, LogOut, MessageSquare, X } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { api, type ApiNotification } from '../lib/api'
import {
  blobToDataUrl, clientApi, dmy, normalizeData, photoBlob, setClientPhotoSource,
  type ClientHome, type ClientReport,
} from '../lib/pmc'
import { openPmcPrint, pmcPhotos, pmcReportHtml, type PmcPrintInput } from '../lib/pmcPrint'
import { loadNotificationFeed } from '../lib/notificationFeed'
import { clearDeepLink, enablePush, onServiceWorkerMessage, pushApi, readDeepLink, setAppBadge, usePushState } from '../lib/pwa'
import { PmcComments } from '../components/PmcComments'
import { ScaledPreview } from '../components/ScaledPreview'
import { dateTimeOf } from '../lib/time'
import { clientWprApi, normalizeWpr, type ClientWpr } from '../lib/pmcWeekly'
import { openWprPrint, wprHtml, wprPhotos, wprPrintInput } from '../lib/pmcWeeklyPrint'
import { clientScheduleApi, normalizeSchedule, pct, type ClientSched } from '../lib/pmcSchedule'
import { openSchedulePrint, scheduleHtml, type SchedPrintInput } from '../lib/pmcSchedulePrint'

// Photos of the DPRs come from the client's own address
setClientPhotoSource()

/** The DPR sheet for the preview and the PDF */
const printInput = (r: ClientReport): PmcPrintInput => {
  const data = normalizeData(r.data, r.project)
  return {
    project: r.project, report_no: r.report_no, report_date: r.report_date, status: r.status, data,
    prepared_by: r.submitted_by_name || r.created_by_name, prepared_at: r.submitted_at,
  }
}

const CSS = `
.cp{min-height:100vh;background:#f1f5f9;color:#0f172a}
.cp-bar{position:sticky;top:0;z-index:20;display:flex;align-items:center;gap:10px;padding:10px 16px;background:#0b2a63;color:#fff;box-shadow:0 1px 4px rgba(0,0,0,.15)}
.cp-bar img{height:30px;background:#fff;border-radius:6px;padding:2px 6px}
.cp-bar h1{font-size:1rem;margin:0;font-weight:700;line-height:1.2}
.cp-bar small{display:block;font-weight:400;opacity:.8;font-size:.76rem}
.cp-bar .sp{flex:1}
.cp-ib{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:6px;min-width:38px;height:38px;padding:0 10px;border:0;border-radius:10px;background:rgba(255,255,255,.12);color:#fff;font:inherit;font-size:.85rem;cursor:pointer}
.cp-ib:hover{background:rgba(255,255,255,.22)}
.cp-ib .dot{position:absolute;top:3px;right:3px;min-width:17px;height:17px;padding:0 4px;border-radius:9px;background:#ef4444;color:#fff;font-size:.68rem;font-weight:700;line-height:17px;text-align:center}
.cp-main{max-width:960px;margin:0 auto;padding:16px}
.cp-card{background:#fff;border:1px solid rgba(0,0,0,.08);border-radius:12px;padding:16px;margin-bottom:14px}
.cp-card h2{margin:0 0 4px;font-size:1.05rem;color:#0b2a63}
.cp-muted{color:#64748b;font-size:.84rem}
.cp-projects{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px}
.cp-proj{display:grid;gap:6px;text-align:left;padding:14px;border:1.5px solid #cbd5e1;border-radius:12px;background:#fff;font:inherit;color:inherit;cursor:pointer}
.cp-proj[aria-pressed=true]{border-color:#0b2a63;background:#eef2fb}
.cp-proj b{color:#0b2a63;font-size:.98rem}
.cp-list{display:grid;gap:8px;margin-top:10px}
.cp-row{display:grid;grid-template-columns:auto minmax(0,1fr) auto auto;gap:12px;align-items:center;width:100%;padding:12px 14px;border:1px solid #e2e8f0;border-radius:10px;background:#fff;font:inherit;color:inherit;text-align:left;cursor:pointer}
.cp-row:hover{background:#f8fafc}
.cp-row .no{font-weight:700;color:#0b2a63;white-space:nowrap}
.cp-chip{display:inline-flex;align-items:center;gap:4px;font-size:.78rem;color:#3730a3;white-space:nowrap}
.cp-acts{display:flex;gap:8px;flex-wrap:wrap}
.cp-btn{display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:0 14px;border-radius:10px;border:1px solid #c7d2fe;background:#eef2ff;color:#3730a3;font:inherit;font-weight:600;font-size:.88rem;cursor:pointer}
.cp-btn.primary{background:#0b2a63;border-color:#0b2a63;color:#fff}
.cp-photos{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:10px}
.cp-photos button{display:grid;gap:4px;padding:0;border:1px solid #e2e8f0;border-radius:10px;background:#fff;overflow:hidden;font:inherit;text-align:left;cursor:zoom-in}
.cp-photos img{width:100%;aspect-ratio:4/3;object-fit:cover;display:block;background:#e2e8f0}
.cp-photos span{padding:4px 8px 8px;font-size:.78rem;color:#475569}
.cp-light{position:fixed;inset:0;z-index:50;background:rgba(15,23,42,.92);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:16px}
.cp-light img{max-width:100%;max-height:82vh;border-radius:6px}
.cp-light p{color:#e2e8f0;font-size:.9rem;margin:10px 0 0;text-align:center}
.cp-light .x{position:absolute;top:12px;right:12px}
.cp-notifs{position:absolute;right:12px;top:56px;z-index:30;width:min(380px,calc(100vw - 24px));max-height:70vh;overflow:auto;background:#fff;color:#0f172a;border:1px solid #e2e8f0;border-radius:12px;box-shadow:0 12px 32px rgba(15,23,42,.2)}
.cp-notifs header{display:flex;justify-content:space-between;align-items:center;padding:10px 14px;border-bottom:1px solid #eef2f7;font-weight:700}
.cp-notifs header button{border:0;background:none;color:#3730a3;font:inherit;font-size:.8rem;cursor:pointer}
.cp-notif{display:block;width:100%;padding:10px 14px;border:0;border-bottom:1px solid #f1f5f9;background:#fff;text-align:left;font:inherit;cursor:pointer}
.cp-notif.unread{background:#f5f8ff}
.cp-notif b{display:block;font-size:.88rem}
.cp-notif span{display:block;font-size:.8rem;color:#475569;margin-top:2px}
.cp-notif small{color:#94a3b8;font-size:.74rem}
@media (max-width:640px){
  .cp-bar{padding:8px 10px;gap:6px}
  .cp-bar .lbl{display:none}
  .cp-main{padding:10px}
  .cp-row{grid-template-columns:minmax(0,1fr) auto;gap:4px 10px}
  .cp-row .date{grid-column:1}
  .cp-row .arrow{grid-row:1/3;grid-column:2}
}
`

/**
 * Client portal (job role Client): their PMC projects and the approved Daily Progress Reports, the sheet as it is
 * printed (PDF), the site photos, comments to the team, and their notices. One request when it opens; it asks again
 * when the page is shown again (no timer).
 */
export function ClientPortal() {
  const { user, logout } = useAuth()
  const [home, setHome] = useState<ClientHome | null>(null)
  const [error, setError] = useState('')
  const [projectId, setProjectId] = useState(0)
  const [report, setReport] = useState<ClientReport | null>(null)
  const [weekly, setWeekly] = useState<ClientWpr | null>(null)
  const [sched, setSched] = useState<ClientSched | null>(null)
  const [opening, setOpening] = useState(false)
  const [notifs, setNotifs] = useState<ApiNotification[]>([])
  const [showNotifs, setShowNotifs] = useState(false)

  const load = useCallback(async (fresh = false) => {
    try {
      const [h, feed] = await Promise.all([clientApi.home(), loadNotificationFeed(fresh).catch(() => null)])
      setHome(h)
      setError('')
      if (feed) { setNotifs(feed.data); setAppBadge(feed.data.filter((n) => !n.read).length) }
    } catch (e) {
      setError((e as Error).message || 'Could not load your reports')
    }
  }, [])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- set after the request comes back
  useEffect(() => { void load() }, [load])
  // Shown again (back to the tab or the app): ask again, instead of a timer
  useEffect(() => {
    const onShow = () => { if (document.visibilityState === 'visible') void load(true) }
    document.addEventListener('visibilitychange', onShow)
    return () => document.removeEventListener('visibilitychange', onShow)
  }, [load])

  const project = useMemo(() => {
    const list = home?.projects ?? []
    return list.find((p) => p.id === projectId) ?? list[0] ?? null
  }, [home, projectId])

  const openReport = useCallback(async (id: number) => {
    setOpening(true)
    try {
      const r = await clientApi.get(id)
      setReport(r)
      setProjectId(r.project_id)
      window.history.pushState({ clientReport: id }, '')
      window.scrollTo(0, 0)
    } catch (e) {
      window.alert((e as Error).message || 'This report is not available.')
    } finally {
      setOpening(false)
    }
  }, [])
  const openWeekly = useCallback(async (id: number) => {
    setOpening(true)
    try {
      const r = await clientWprApi.get(id)
      setWeekly(r)
      setProjectId(r.project_id)
      window.history.pushState({ clientReport: id }, '')
      window.scrollTo(0, 0)
    } catch (e) {
      window.alert((e as Error).message || 'This report is not available.')
    } finally {
      setOpening(false)
    }
  }, [])
  const openSchedule = useCallback(async (id: number) => {
    setOpening(true)
    try {
      const r = await clientScheduleApi.get(id)
      setSched(r)
      setProjectId(r.project_id)
      window.history.pushState({ clientReport: id }, '')
      window.scrollTo(0, 0)
    } catch (e) {
      window.alert((e as Error).message || 'This schedule is not available.')
    } finally {
      setOpening(false)
    }
  }, [])
  // Back (the phone's key or the browser's) closes the report
  useEffect(() => {
    const onPop = () => { setReport(null); setWeekly(null); setSched(null) }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
  const closeReport = () => { if (window.history.state?.clientReport) window.history.back(); else { setReport(null); setWeekly(null); setSched(null) } }

  const openNotice = useCallback(async (n: ApiNotification) => {
    setShowNotifs(false)
    if (!n.read) {
      setNotifs((list) => list.map((x) => (x.id === n.id ? { ...x, read: true } : x)))
      void api.markNotificationRead(n.id).catch(() => undefined)
    }
    const id = Number(n.data?.report_id)
    const week = Number(n.data?.weekly_id)
    const su = Number(n.data?.schedule_id)
    if (su) await openSchedule(su)
    else if (week) await openWeekly(week)
    else if (id) await openReport(id)
  }, [openReport, openWeekly, openSchedule])

  // Opened from a phone notice (?nid=…), or a notice tapped while the portal is open
  useEffect(() => {
    const openFrom = async (href?: string) => {
      const link = readDeepLink(href)
      if (!link.notificationId) return
      clearDeepLink()
      const feed = await loadNotificationFeed(true).catch(() => null)
      const n = feed?.data.find((x) => x.id === link.notificationId)
      if (n) await openNotice(n)
    }
    void openFrom()
    return onServiceWorkerMessage((msg) => { if (msg.type === 'open-url' && msg.url) void openFrom(msg.url) })
  }, [openNotice])

  const unread = notifs.filter((n) => !n.read).length
  const markAll = async () => {
    setNotifs((list) => list.map((n) => ({ ...n, read: true })))
    setAppBadge(0)
    await api.markAllNotificationsRead().catch(() => undefined)
  }

  return (
    <div className="cp">
      <style>{CSS}</style>
      <div className="cp-bar">
        <img src={`${import.meta.env.BASE_URL}namotech-logo.png`} alt="Namotech" />
        <h1>Client portal<small>{home?.name || user?.name || ''}</small></h1>
        <span className="sp" />
        <PhoneAlerts />
        <button type="button" className="cp-ib" title="Notices" aria-label="Notices" onClick={() => setShowNotifs((x) => !x)}>
          <Bell size={18} />{unread ? <span className="dot">{unread > 99 ? '99+' : unread}</span> : null}
        </button>
        <button type="button" className="cp-ib" title="Log out" onClick={() => { if (window.confirm('Log out?')) void logout() }}>
          <LogOut size={17} /><span className="lbl">Log out</span>
        </button>
        {showNotifs ? (
          <div className="cp-notifs">
            <header>Notices{unread ? <button type="button" onClick={() => void markAll()}>Mark all read</button> : null}</header>
            {notifs.length === 0 ? <p className="cp-muted" style={{ padding: 14, margin: 0 }}>No notices yet.</p> : notifs.slice(0, 50).map((n) => (
              <button key={n.id} type="button" className={`cp-notif${n.read ? '' : ' unread'}`} onClick={() => void openNotice(n)}>
                <b>{n.title}</b>{n.message ? <span>{n.message}</span> : null}<small>{n.time_ago || (n.created_at ? dateTimeOf(new Date(n.created_at)) : '')}</small>
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <main className="cp-main" onClick={() => showNotifs && setShowNotifs(false)}>
        {sched ? <ScheduleView report={sched} onBack={closeReport} /> : weekly ? <WeeklyView report={weekly} onBack={closeReport} /> : report ? <ReportView report={report} onBack={closeReport} onChange={setReport} /> : !home ? (
          <div className="cp-card">{error ? <p style={{ color: '#b91c1c', margin: 0 }}>{error} <button type="button" className="cp-btn" onClick={() => void load(true)}>Retry</button></p> : <LoadingScreen inline />}</div>
        ) : home.projects.length === 0 ? (
          <div className="cp-card">
            <h2>No projects yet</h2>
            <p className="cp-muted" style={{ margin: 0 }}>Your projects will show here once Namotech links them to your login. For help, call +91 9549519222 or write to info@namotech.in.</p>
          </div>
        ) : (
          <>
            {home.projects.length > 1 ? (
              <div className="cp-card">
                <h2>Your projects</h2>
                <div className="cp-projects" style={{ marginTop: 10 }}>
                  {home.projects.map((p) => (
                    <button key={p.id} type="button" className="cp-proj" aria-pressed={project?.id === p.id} onClick={() => setProjectId(p.id)}>
                      <b>{p.short_name}</b>
                      <span className="cp-muted">{p.reports.length} report{p.reports.length === 1 ? '' : 's'}{p.reports[0] ? ` · latest ${dmy(p.reports[0].report_date)}` : ''}{p.is_active ? '' : ' · Closed'}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            {project ? (
              <div className="cp-card">
                <p className="cp-muted" style={{ margin: '0 0 2px', display: 'flex', alignItems: 'center', gap: 6 }}><Building2 size={15} /> {project.client_name || 'Project'}</p>
                <h2>{project.short_name}</h2>
                <p className="cp-muted" style={{ margin: '0 0 4px' }}>{project.project}</p>
                <p className="cp-muted" style={{ margin: 0 }}>
                  {project.start_date ? <>Started {dmy(project.start_date)}</> : null}{project.project_manager ? <> · Project Manager: {project.project_manager}</> : null}
                </p>
                {project.schedules?.length ? (
                  <>
                    <h3 style={{ margin: '16px 0 0', fontSize: '0.95rem', color: '#0b2a63' }}>Project Schedule ({project.schedules.length})</h3>
                    <div className="cp-list">
                      {project.schedules.map((s) => (
                        <button key={s.id} type="button" className="cp-row" disabled={opening} onClick={() => void openSchedule(s.id)}>
                          <span className="no">{s.report_no || 'SU'}</span>
                          <span className="date" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><CalendarDays size={15} color="#64748b" /> {dmy(s.data_date)}</span>
                          <span className="cp-chip">{s.planned_pct !== null || s.actual_pct !== null ? `${pct(s.planned_pct) || '-'} / ${pct(s.actual_pct) || '-'}` : null}</span>
                          <ChevronRight className="arrow" size={18} color="#94a3b8" />
                        </button>
                      ))}
                    </div>
                  </>
                ) : null}
                {project.weekly?.length ? (
                  <>
                    <h3 style={{ margin: '16px 0 0', fontSize: '0.95rem', color: '#0b2a63' }}>Weekly Progress Reports ({project.weekly.length})</h3>
                    <div className="cp-list">
                      {project.weekly.map((w) => (
                        <button key={w.id} type="button" className="cp-row" disabled={opening} onClick={() => void openWeekly(w.id)}>
                          <span className="no">{w.report_no || 'WPR'}</span>
                          <span className="date" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><CalendarDays size={15} color="#64748b" /> {dmy(w.week_start).slice(0, 5)} – {dmy(w.week_end)}</span>
                          <span />
                          <ChevronRight className="arrow" size={18} color="#94a3b8" />
                        </button>
                      ))}
                    </div>
                  </>
                ) : null}
                <h3 style={{ margin: '16px 0 0', fontSize: '0.95rem', color: '#0b2a63' }}>Daily Progress Reports ({project.reports.length})</h3>
                {project.reports.length === 0 ? <p className="cp-muted">No approved reports yet. You will get a notice when one is approved.</p> : (
                  <div className="cp-list">
                    {project.reports.map((r) => (
                      <button key={r.id} type="button" className="cp-row" disabled={opening} onClick={() => void openReport(r.id)}>
                        <span className="no">{r.report_no || 'DPR'}</span>
                        <span className="date" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><CalendarDays size={15} color="#64748b" /> {dmy(r.report_date)}</span>
                        <span className="cp-chip">{r.comments_count ? <><MessageSquare size={14} /> {r.comments_count}</> : null}</span>
                        <ChevronRight className="arrow" size={18} color="#94a3b8" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : null}
          </>
        )}
      </main>
    </div>
  )
}

/** One approved project schedule update: the sheet as printed and Download PDF */
function ScheduleView({ report, onBack }: { report: ClientSched; onBack: () => void }) {
  const input = useMemo<SchedPrintInput>(() => ({ project: report.project, report_no: report.report_no, data_date: report.data_date, status: report.status, data: normalizeSchedule(report.data) }), [report])
  const html = useMemo(() => scheduleHtml(input).replace('</style>', '.toolbar{display:none!important}</style>'), [input])
  return (
    <>
      <button type="button" className="cp-btn" style={{ marginBottom: 12 }} onClick={onBack}><ArrowLeft size={16} /> All reports</button>
      <div className="cp-card">
        <p className="cp-muted" style={{ margin: 0 }}>{report.project.short_name}</p>
        <h2>Project Schedule · {report.report_no} · {dmy(report.data_date)}</h2>
        <p className="cp-muted" style={{ margin: '0 0 12px' }}>Planned {pct(report.planned_pct) || '-'} · Actual {pct(report.actual_pct) || '-'} · Approved{report.approved_by_name ? ` by ${report.approved_by_name}` : ''}{report.approved_at ? `, ${dateTimeOf(new Date(report.approved_at))}` : ''}</p>
        <div className="cp-acts"><button type="button" className="cp-btn primary" onClick={() => openSchedulePrint(input, window.open('', '_blank'))}><FileDown size={16} /> Download PDF</button></div>
      </div>
      <div className="cp-card"><ScaledPreview title={`Schedule ${report.report_no}`} html={html} height={640} /></div>
    </>
  )
}

/** One approved Weekly Progress Report: the sheet as printed and Download PDF */
function WeeklyView({ report, onBack }: { report: ClientWpr; onBack: () => void }) {
  const input = useMemo(() => wprPrintInput(report.project, report, normalizeWpr(report.data, report.project)), [report])
  const [html, setHtml] = useState('')
  useEffect(() => {
    let live = true
    void wprPhotos(input.data).then((pics) => {
      if (live) setHtml(wprHtml(input, pics).replace('</style>', '.toolbar{display:none!important}</style>'))
    })
    return () => { live = false }
  }, [input])
  return (
    <>
      <button type="button" className="cp-btn" style={{ marginBottom: 12 }} onClick={onBack}><ArrowLeft size={16} /> All reports</button>
      <div className="cp-card">
        <p className="cp-muted" style={{ margin: 0 }}>{report.project.short_name}</p>
        <h2>{report.report_no} · {dmy(report.week_start).slice(0, 5)} – {dmy(report.week_end)}{report.week_no ? <span className="cp-muted" style={{ fontWeight: 400 }}> · Week {report.week_no}</span> : null}</h2>
        <p className="cp-muted" style={{ margin: '0 0 12px' }}>Approved{report.approved_by_name ? ` by ${report.approved_by_name}` : ''}{report.approved_at ? `, ${dateTimeOf(new Date(report.approved_at))}` : ''}</p>
        <div className="cp-acts"><button type="button" className="cp-btn primary" onClick={() => void openWprPrint(input, window.open('', '_blank'))}><FileDown size={16} /> Download PDF</button></div>
      </div>
      <div className="cp-card">
        {html ? <ScaledPreview title={`${report.report_no} ${dmy(report.week_start)}`} html={html} height={640} /> : <LoadingScreen inline text="Preparing the report…" />}
      </div>
    </>
  )
}

/** One approved DPR: the sheet as printed, Download PDF, the photos bigger, and comments */
function ReportView({ report, onBack, onChange }: { report: ClientReport; onBack: () => void; onChange: (r: ClientReport) => void }) {
  const input = useMemo(() => printInput(report), [report])
  const [html, setHtml] = useState('')
  const [shown, setShown] = useState<{ src: string; caption: string } | null>(null)
  const photos = input.data.photos.filter((p) => p.file)

  useEffect(() => {
    let live = true
    void pmcPhotos(input.data, report.id).then((pics) => {
      // The preview without the sheet's own print bar
      if (live) setHtml(pmcReportHtml(input, pics).replace('</style>', '.toolbar{display:none!important}</style>'))
    })
    return () => { live = false }
  }, [input, report.id])

  const download = () => void openPmcPrint(input, report.id, window.open('', '_blank'))
  const zoom = async (file: string, caption: string) => {
    try { setShown({ src: await blobToDataUrl(await photoBlob(file, report.id)), caption }) } catch { window.alert('The photo could not be loaded.') }
  }

  return (
    <>
      <button type="button" className="cp-btn" style={{ marginBottom: 12 }} onClick={onBack}><ArrowLeft size={16} /> All reports</button>
      <div className="cp-card">
        <p className="cp-muted" style={{ margin: 0 }}>{report.project.short_name}</p>
        <h2>{report.report_no} · {dmy(report.report_date)}{report.day_no ? <span className="cp-muted" style={{ fontWeight: 400 }}> · Day {report.day_no}</span> : null}</h2>
        <p className="cp-muted" style={{ margin: '0 0 12px' }}>Approved{report.approved_by_name ? ` by ${report.approved_by_name}` : ''}{report.approved_at ? `, ${dateTimeOf(new Date(report.approved_at))}` : ''}</p>
        <div className="cp-acts">
          <button type="button" className="cp-btn primary" onClick={download}><FileDown size={16} /> Download PDF</button>
          {photos.length ? <a className="cp-btn" href="#cp-photos"><Images size={16} /> Photos ({photos.length})</a> : null}
          <a className="cp-btn" href="#cp-comments"><MessageSquare size={16} /> Comments{report.comments?.length ? ` (${report.comments.length})` : ''}</a>
        </div>
        <p className="cp-muted" style={{ margin: '8px 0 0', fontSize: '0.76rem' }}>Download PDF opens the report ready to print: choose “Save as PDF”.</p>
      </div>

      <div className="cp-card">
        {html ? <ScaledPreview title={`${report.report_no} ${dmy(report.report_date)}`} html={html} height={640} /> : <LoadingScreen inline text="Preparing the report…" />}
      </div>

      {photos.length ? (
        <div className="cp-card" id="cp-photos">
          <h2 style={{ marginBottom: 10 }}>Site photographs</h2>
          <div className="cp-photos">
            {photos.map((p, i) => {
              const caption = [`Photo ${input.data.photos.indexOf(p) + 1}`, p.location, p.activity].filter(Boolean).join(' · ')
              return (
                <button key={p.file} type="button" onClick={() => void zoom(p.file, caption)}>
                  <Thumb file={p.file} reportId={report.id} alt={caption} />
                  <span>{caption || `Photo ${i + 1}`}</span>
                </button>
              )
            })}
          </div>
        </div>
      ) : null}

      <div id="cp-comments">
        <PmcComments clientView comments={report.comments ?? []}
          intro="Questions or remarks on this report go to the Project Manager and the site team. You get a notice when they reply."
          onSend={async (body) => { onChange(await clientApi.comment(report.id, body)) }} />
      </div>

      {shown ? (
        <div className="cp-light" role="dialog" aria-label="Photo" onClick={() => setShown(null)}>
          <button type="button" className="cp-ib x" aria-label="Close" onClick={() => setShown(null)}><X size={20} /></button>
          <img src={shown.src} alt={shown.caption} />
          {shown.caption ? <p>{shown.caption}</p> : null}
        </div>
      ) : null}
    </>
  )
}

function Thumb({ file, reportId, alt }: { file: string; reportId: number; alt: string }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    let url = ''
    let live = true
    photoBlob(file, reportId).then((b) => { if (live) { url = URL.createObjectURL(b); setSrc(url) } }).catch(() => undefined)
    return () => { live = false; if (url) URL.revokeObjectURL(url) }
  }, [file, reportId])
  return src ? <img src={src} alt={alt} loading="lazy" /> : <img alt="" />
}

/** Phone alerts on this device: a notice when a report is approved or the team replies */
function PhoneAlerts() {
  const [state, setState] = usePushState()
  const [busy, setBusy] = useState(false)
  if (!state || state === 'unsupported' || state === 'on') return null
  const turnOn = async () => {
    if (state === 'blocked') { window.alert('Notifications are blocked for this site. Allow them in the browser’s site settings, then try again.'); return }
    setBusy(true)
    try {
      const config = await pushApi.config()
      if (!config.public_key) { window.alert('Phone alerts are not set up yet.'); return }
      setState(await enablePush(config.public_key))
    } catch (e) {
      window.alert((e as Error).message || 'Could not turn on alerts')
    } finally {
      setBusy(false)
    }
  }
  return (
    <button type="button" className="cp-ib" disabled={busy} title="Get a notice on this device when a report is approved" onClick={() => void turnOn()}>
      {state === 'blocked' ? <BellOff size={17} /> : <BellRing size={17} />}<span className="lbl">Alerts</span>
    </button>
  )
}
