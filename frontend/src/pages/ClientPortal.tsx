import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { LoadingScreen } from '../components/LoadingScreen'
import { ArrowLeft, Bell, BellOff, BellRing, Building2, CalendarDays, ChevronRight, ClipboardList, FileDown, FileText, Home, Images, LogOut, MessageSquare, X } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { api, type ApiNotification } from '../lib/api'
import {
  blobToDataUrl, clientApi, dayNo, dmy, normalizeData, photoBlob, setClientPhotoSource, visitPhotoBlob,
  type ClientHome, type ClientPhoto, type ClientProject, type ClientReport,
} from '../lib/pmc'
import { openPmcPrint, pmcPhotos, pmcReportHtml, type PmcPrintInput } from '../lib/pmcPrint'
import { loadNotificationFeed } from '../lib/notificationFeed'
import { clearDeepLink, enablePush, onServiceWorkerMessage, pushApi, readDeepLink, setAppBadge, usePushState } from '../lib/pwa'
import { PmcComments } from '../components/PmcComments'
import { ScaledPreview } from '../components/ScaledPreview'
import { dateTimeOf } from '../lib/time'
import { clientWprApi, normalizeWpr, type ClientWpr } from '../lib/pmcWeekly'
import { openWprPrint, wprHtml, wprPhotos, wprPrintInput } from '../lib/pmcWeeklyPrint'
import { clientVisitApi, normalizeVisit, type ClientVisit } from '../lib/pmcVisit'
import { openVisitPrint, visitHtml, visitPhotos, visitPrintInput } from '../lib/pmcVisitPrint'
import { calcSchedule, clientScheduleApi, normalizeSchedule, overallOf, pct, STATUSES, type ClientSched } from '../lib/pmcSchedule'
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
.cp{min-height:100vh;min-height:100dvh;background:#f1f5f9;color:#0f172a;-webkit-tap-highlight-color:transparent}
.cp-bar{position:sticky;top:0;z-index:20;display:flex;align-items:center;gap:10px;padding:10px 16px;padding-top:max(10px,env(safe-area-inset-top));background:#0b2a63;color:#fff;box-shadow:0 1px 4px rgba(0,0,0,.15)}
.cp-bar img{height:30px;background:#fff;border-radius:6px;padding:2px 6px}
.cp-bar h1{font-size:1rem;margin:0;font-weight:700;line-height:1.2;min-width:0}
.cp-bar h1 small{display:block;font-weight:400;opacity:.8;font-size:.76rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cp-bar .sp{flex:1}
.cp-ib{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:6px;min-width:40px;height:40px;padding:0 10px;border:0;border-radius:10px;background:rgba(255,255,255,.12);color:#fff;font:inherit;font-size:.85rem;cursor:pointer}
.cp-ib:hover{background:rgba(255,255,255,.22)}
.cp-tabs{position:sticky;top:60px;z-index:15;display:flex;gap:4px;max-width:960px;margin:0 auto;padding:10px 16px 0}
.cp-tab{position:relative;display:inline-flex;align-items:center;gap:7px;padding:9px 16px;border:0;border-radius:999px;background:transparent;color:#475569;font:inherit;font-size:.9rem;font-weight:600;cursor:pointer}
.cp-tab[aria-current=page]{background:#0b2a63;color:#fff}
.cp-tab .dot,.cp-ib .dot{position:absolute;top:2px;right:2px;min-width:17px;height:17px;padding:0 4px;border-radius:9px;background:#ef4444;color:#fff;font-size:.68rem;font-weight:700;line-height:17px;text-align:center}
.cp-main{max-width:960px;margin:0 auto;padding:16px 16px 32px}
.cp-card{background:#fff;border:1px solid rgba(15,23,42,.08);border-radius:14px;padding:16px;margin-bottom:12px;box-shadow:0 1px 2px rgba(15,23,42,.04)}
.cp-card h2{margin:0 0 4px;font-size:1.05rem;color:#0b2a63}
.cp-card h3{margin:0 0 10px;font-size:.8rem;letter-spacing:.04em;text-transform:uppercase;color:#64748b}
.cp-muted{color:#64748b;font-size:.84rem}
.cp-chips{display:flex;gap:8px;overflow-x:auto;padding:2px 0 12px;scrollbar-width:none}
.cp-chips::-webkit-scrollbar{display:none}
.cp-pchip{flex:none;max-width:70vw;padding:9px 14px;border:1.5px solid #cbd5e1;border-radius:999px;background:#fff;font:inherit;font-size:.86rem;font-weight:600;color:#334155;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cp-pchip[aria-pressed=true]{border-color:#0b2a63;background:#0b2a63;color:#fff}
.cp-hero{background:linear-gradient(135deg,#0b2a63,#1e40af);color:#fff;border:0}
.cp-hero h2{color:#fff;font-size:1.2rem}
.cp-hero .cp-muted{color:rgba(255,255,255,.78)}
.cp-facts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:14px}
.cp-fact{background:rgba(255,255,255,.12);border-radius:10px;padding:8px 10px}
.cp-fact b{display:block;font-size:1.1rem}
.cp-fact span{font-size:.72rem;opacity:.8}
.cp-meter{display:grid;gap:8px}
.cp-meter div{display:grid;grid-template-columns:70px minmax(0,1fr) 48px;align-items:center;gap:8px;font-size:.84rem}
.cp-meter i{display:block;height:10px;border-radius:6px;background:#e2e8f0;overflow:hidden}
.cp-meter i em{display:block;height:100%;border-radius:6px;background:#94a3b8}
.cp-meter .act em{background:#16a34a}
.cp-meter b{text-align:right}
.cp-open{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:4px 10px;width:100%;padding:12px 14px;border:1px solid #e2e8f0;border-radius:12px;background:#fff;font:inherit;color:inherit;text-align:left;cursor:pointer}
.cp-open:hover{background:#f8fafc}
.cp-open b{color:#0b2a63}
.cp-open small{grid-column:1;color:#64748b;font-size:.8rem}
.cp-open svg.arrow{grid-row:1/3;grid-column:2}
.cp-seg{display:flex;gap:4px;padding:4px;margin-bottom:12px;background:#e2e8f0;border-radius:12px}
.cp-seg button{flex:1 1 auto;padding:9px 4px;border:0;border-radius:9px;background:transparent;font:inherit;font-size:.84rem;font-weight:600;color:#475569;cursor:pointer}
.cp-seg button[aria-pressed=true]{background:#fff;color:#0b2a63;box-shadow:0 1px 2px rgba(15,23,42,.12)}
.cp-list{display:grid;gap:8px}
.cp-row{display:grid;grid-template-columns:auto minmax(0,1fr) auto auto;gap:12px;align-items:center;width:100%;padding:13px 14px;border:1px solid #e2e8f0;border-radius:12px;background:#fff;font:inherit;color:inherit;text-align:left;cursor:pointer}
.cp-row:hover{background:#f8fafc}
.cp-row .no{font-weight:700;color:#0b2a63;white-space:nowrap}
.cp-chip{display:inline-flex;align-items:center;gap:4px;font-size:.78rem;color:#3730a3;white-space:nowrap}
.cp-pill{display:inline-block;padding:2px 9px;border-radius:999px;font-size:.74rem;font-weight:700;background:#eef2ff;color:#3730a3}
.cp-pill.ok{background:#dcfce7;color:#166534}.cp-pill.warn{background:#fef3c7;color:#92400e}.cp-pill.bad{background:#fee2e2;color:#b91c1c}.cp-pill.grey{background:#f1f5f9;color:#475569}
.cp-acts{display:flex;gap:8px;flex-wrap:wrap}
.cp-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:42px;padding:0 14px;border-radius:10px;border:1px solid #c7d2fe;background:#eef2ff;color:#3730a3;font:inherit;font-weight:600;font-size:.88rem;cursor:pointer;text-decoration:none}
.cp-btn.primary{background:#0b2a63;border-color:#0b2a63;color:#fff}
.cp-head{display:flex;align-items:center;gap:10px;margin-bottom:12px}
.cp-head h2{margin:0;font-size:1.05rem;color:#0b2a63;line-height:1.25}
.cp-back{display:inline-flex;align-items:center;justify-content:center;flex:none;width:40px;height:40px;border:1px solid #cbd5e1;border-radius:10px;background:#fff;color:#0b2a63;cursor:pointer}
.cp-kv{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px}
.cp-kv div{background:#f8fafc;border-radius:10px;padding:8px 10px}
.cp-kv span{display:block;font-size:.72rem;color:#64748b}
.cp-kv b{font-size:.92rem}
.cp-lines{display:grid;gap:0;margin:0;padding:0;list-style:none}
.cp-lines li{display:grid;gap:2px;padding:10px 0;border-top:1px solid #f1f5f9}
.cp-lines li:first-child{border-top:0;padding-top:0}
.cp-lines li b{font-size:.92rem}
.cp-lines li span{font-size:.82rem;color:#475569}
.cp-lines li .top{display:flex;justify-content:space-between;gap:8px;align-items:baseline}
.cp-photos{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px}
.cp-photos button{display:grid;gap:4px;padding:0;border:1px solid #e2e8f0;border-radius:12px;background:#fff;overflow:hidden;font:inherit;text-align:left;cursor:zoom-in}
.cp-photos img{width:100%;aspect-ratio:4/3;object-fit:cover;display:block;background:#e2e8f0}
.cp-photos span{padding:4px 8px 8px;font-size:.76rem;color:#475569;line-height:1.3}
.cp-sheet summary{cursor:pointer;font-weight:600;color:#0b2a63;list-style:none;display:flex;align-items:center;gap:8px}
.cp-sheet summary::-webkit-details-marker{display:none}
.cp-sheet[open] summary{margin-bottom:12px}
.cp-light{position:fixed;inset:0;z-index:60;background:rgba(15,23,42,.94);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:16px}
.cp-light img{max-width:100%;max-height:80vh;border-radius:6px}
.cp-light p{color:#e2e8f0;font-size:.9rem;margin:10px 0 0;text-align:center}
.cp-light .x{position:absolute;top:max(12px,env(safe-area-inset-top));right:12px}
.cp-notif{display:block;width:100%;padding:12px 14px;border:0;border-bottom:1px solid #f1f5f9;background:#fff;text-align:left;font:inherit;cursor:pointer}
.cp-notif:last-child{border-bottom:0}
.cp-notif.unread{background:#f5f8ff;box-shadow:inset 3px 0 0 #2563eb}
.cp-notif b{display:block;font-size:.9rem}
.cp-notif span{display:block;font-size:.82rem;color:#475569;margin-top:2px}
.cp-notif small{color:#94a3b8;font-size:.74rem}
.cp-actbar{position:sticky;bottom:0;z-index:18;display:flex;gap:8px;margin:12px -16px -32px;padding:10px 16px;padding-bottom:max(10px,env(safe-area-inset-bottom));background:rgba(255,255,255,.96);backdrop-filter:blur(6px);border-top:1px solid #e2e8f0}
.cp-actbar .cp-btn{flex:1}
.cp-nav{display:none}
@media (max-width:760px){
  .cp-bar{padding:8px 12px;padding-top:max(8px,env(safe-area-inset-top));gap:8px}
  .cp-bar .lbl{display:none}
  .cp-tabs{display:none}
  .cp-main{padding:12px 12px calc(84px + env(safe-area-inset-bottom))}
  .cp-main.detail{padding-bottom:0}
  .cp-actbar{margin:12px -12px 0;padding-left:12px;padding-right:12px}
  .cp-nav{position:fixed;left:0;right:0;bottom:0;z-index:25;display:grid;grid-template-columns:repeat(4,1fr);background:#fff;border-top:1px solid #e2e8f0;padding-bottom:env(safe-area-inset-bottom);box-shadow:0 -2px 10px rgba(15,23,42,.06)}
  .cp-nav button{position:relative;display:grid;justify-items:center;gap:3px;padding:9px 0 8px;border:0;background:none;color:#64748b;font:inherit;font-size:.7rem;font-weight:600;cursor:pointer}
  .cp-nav button[aria-current=page]{color:#0b2a63}
  .cp-nav button[aria-current=page] svg{stroke-width:2.4}
  .cp-nav .dot{position:absolute;top:4px;left:calc(50% + 4px);min-width:16px;height:16px;padding:0 4px;border-radius:8px;background:#ef4444;color:#fff;font-size:.64rem;line-height:16px}
  .cp-row{grid-template-columns:minmax(0,1fr) auto;gap:4px 10px}
  .cp-row .date{grid-column:1}
  .cp-row .arrow{grid-row:1/3;grid-column:2}
  .cp-photos{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
}
`

type Tab = 'home' | 'reports' | 'photos' | 'alerts'
type Kind = 'daily' | 'weekly' | 'visits' | 'schedule'

const TEAM_STATUS: Record<string, string> = { present: 'Present', absent: 'Absent', leave: 'Leave', visited: 'Visited', no_visit: 'No visit' }
const OVERALL: Record<string, [string, string]> = { on_track: ['On track', 'ok'], at_risk: ['At risk', 'warn'], delayed: ['Delayed', 'bad'] }
const VISIT_OVERALL: Record<string, [string, string]> = { satisfactory: ['Satisfactory', 'ok'], attention: ['Needs attention', 'warn'], critical: ['Critical', 'bad'] }
const SCHED_TONE: Record<string, string> = { Completed: 'ok', 'In progress': '', Delayed: 'bad', 'Not started': 'grey', 'Dates TBC': 'grey' }

/** 09:00 → 9:00 AM (as typed when not a time) */
const hm12 = (t: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t.trim())
  if (!m) return t
  const h = Number(m[1])
  return `${h % 12 || 12}:${m[2]} ${h >= 12 ? 'PM' : 'AM'}`
}
const num = (v: string) => { const n = Number(String(v).trim()); return Number.isFinite(n) ? n : 0 }
const sum = (list: string[]) => list.reduce((s, v) => s + num(v), 0)
const todayIso = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10)

/**
 * Client portal (job role Client): their PMC projects and the approved Daily / Weekly reports and schedule updates,
 * the site photos, comments to the team, and their notices. On a phone: Home · Reports · Photos · Alerts at the
 * bottom; an open report reads as cards with Download PDF fixed at the bottom. One request when it opens; it asks
 * again when the page is shown again (no timer).
 */
export function ClientPortal() {
  const { user, logout } = useAuth()
  const [home, setHome] = useState<ClientHome | null>(null)
  const [error, setError] = useState('')
  const [projectId, setProjectId] = useState(0)
  const [tab, setTab] = useState<Tab>('home')
  const [kind, setKind] = useState<Kind>('daily')
  const [report, setReport] = useState<ClientReport | null>(null)
  const [weekly, setWeekly] = useState<ClientWpr | null>(null)
  const [sched, setSched] = useState<ClientSched | null>(null)
  const [visit, setVisit] = useState<ClientVisit | null>(null)
  const [opening, setOpening] = useState(false)
  const [notifs, setNotifs] = useState<ApiNotification[]>([])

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

  const opened = useCallback(async <T extends { project_id: number }>(get: () => Promise<T>, set: (r: T) => void, missing: string) => {
    setOpening(true)
    try {
      const r = await get()
      set(r)
      setProjectId(r.project_id)
      window.history.pushState({ clientReport: true }, '')
      window.scrollTo(0, 0)
    } catch (e) {
      window.alert((e as Error).message || missing)
    } finally {
      setOpening(false)
    }
  }, [])
  const openReport = useCallback((id: number) => opened(() => clientApi.get(id), setReport, 'This report is not available.'), [opened])
  const openWeekly = useCallback((id: number) => opened(() => clientWprApi.get(id), setWeekly, 'This report is not available.'), [opened])
  const openSchedule = useCallback((id: number) => opened(() => clientScheduleApi.get(id), setSched, 'This schedule is not available.'), [opened])
  const openVisit = useCallback((id: number) => opened(() => clientVisitApi.get(id), setVisit, 'This report is not available.'), [opened])
  // Back (the phone's key or the browser's) closes the report
  useEffect(() => {
    const onPop = () => { setReport(null); setWeekly(null); setVisit(null); setSched(null) }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
  const closeReport = () => { if (window.history.state?.clientReport) window.history.back(); else { setReport(null); setWeekly(null); setVisit(null); setSched(null) } }

  const openNotice = useCallback(async (n: ApiNotification) => {
    if (!n.read) {
      setNotifs((list) => list.map((x) => (x.id === n.id ? { ...x, read: true } : x)))
      void api.markNotificationRead(n.id).catch(() => undefined)
    }
    const id = Number(n.data?.report_id)
    const week = Number(n.data?.weekly_id)
    const sv = Number(n.data?.visit_id)
    const su = Number(n.data?.schedule_id)
    if (su) await openSchedule(su)
    else if (sv) await openVisit(sv)
    else if (week) await openWeekly(week)
    else if (id) await openReport(id)
  }, [openReport, openWeekly, openVisit, openSchedule])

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
  const go = (t: Tab) => { setTab(t); window.scrollTo(0, 0) }
  const showList = (k: Kind) => { setKind(k); go('reports') }

  const detail = Boolean(sched || visit || weekly || report)
  const TABS: Array<[Tab, string, ReactNode]> = [
    ['home', 'Home', <Home key="h" size={21} />],
    ['reports', 'Reports', <ClipboardList key="r" size={21} />],
    ['photos', 'Photos', <Images key="p" size={21} />],
    ['alerts', 'Alerts', <Bell key="a" size={21} />],
  ]

  let body: ReactNode
  if (sched) body = <ScheduleView report={sched} onBack={closeReport} />
  else if (visit) body = <VisitView report={visit} onBack={closeReport} />
  else if (weekly) body = <WeeklyView report={weekly} onBack={closeReport} />
  else if (report) body = <ReportView report={report} onBack={closeReport} onChange={setReport} />
  else if (!home) {
    body = <div className="cp-card">{error ? <p style={{ color: '#b91c1c', margin: 0 }}>{error} <button type="button" className="cp-btn" onClick={() => void load(true)}>Retry</button></p> : <LoadingScreen inline />}</div>
  } else if (tab === 'alerts') {
    body = <AlertsTab notifs={notifs} unread={unread} onOpen={(n) => void openNotice(n)} onMarkAll={() => void markAll()} />
  } else if (!project) {
    body = (
      <div className="cp-card">
        <h2>No projects yet</h2>
        <p className="cp-muted" style={{ margin: 0 }}>Your projects will show here once Namotech links them to your login. For help, call +91 9549519222 or write to info@namotech.in.</p>
      </div>
    )
  } else {
    const chips = home.projects.length > 1 ? (
      <div className="cp-chips" role="tablist" aria-label="Your projects">
        {home.projects.map((p) => (
          <button key={p.id} type="button" className="cp-pchip" aria-pressed={project.id === p.id} onClick={() => setProjectId(p.id)}>{p.short_name}{p.is_active ? '' : ' (closed)'}</button>
        ))}
      </div>
    ) : null
    body = (
      <>
        {chips}
        {tab === 'home' ? <HomeTab project={project} opening={opening} onDaily={openReport} onWeekly={openWeekly} onVisit={openVisit} onSchedule={openSchedule} onList={showList} />
          : tab === 'reports' ? <ReportsTab project={project} kind={kind} onKind={setKind} opening={opening} onDaily={openReport} onWeekly={openWeekly} onVisit={openVisit} onSchedule={openSchedule} />
            : <PhotosTab project={project} />}
      </>
    )
  }

  return (
    <div className="cp">
      <style>{CSS}</style>
      <div className="cp-bar">
        <img src={`${import.meta.env.BASE_URL}namotech-logo.png`} alt="Namotech" />
        <h1>Client portal<small>{project?.short_name || home?.name || user?.name || ''}</small></h1>
        <span className="sp" />
        <PhoneAlerts />
        <button type="button" className="cp-ib" title="Log out" aria-label="Log out" onClick={() => { if (window.confirm('Log out?')) void logout() }}>
          <LogOut size={17} /><span className="lbl">Log out</span>
        </button>
      </div>
      {detail ? null : (
        <nav className="cp-tabs" aria-label="Sections">
          {TABS.map(([k, label, icon]) => (
            <button key={k} type="button" className="cp-tab" aria-current={tab === k ? 'page' : undefined} onClick={() => go(k)}>
              {icon}{label}{k === 'alerts' && unread ? <span className="dot">{unread > 99 ? '99+' : unread}</span> : null}
            </button>
          ))}
        </nav>
      )}
      <main className={`cp-main${detail ? ' detail' : ''}`}>{body}</main>
      {detail ? null : (
        <nav className="cp-nav" aria-label="Sections">
          {TABS.map(([k, label, icon]) => (
            <button key={k} type="button" aria-current={tab === k ? 'page' : undefined} onClick={() => go(k)}>
              {icon}<span>{label}</span>{k === 'alerts' && unread ? <span className="dot">{unread > 99 ? '99+' : unread}</span> : null}
            </button>
          ))}
        </nav>
      )}
    </div>
  )
}

/** Planned / actual as two bars */
function Meter({ planned, actual }: { planned: number | null | undefined; actual: number | null | undefined }) {
  const w = (v: number | null | undefined) => `${Math.max(0, Math.min(100, Number(v) || 0))}%`
  return (
    <div className="cp-meter">
      <div><span>Planned</span><i><em style={{ width: w(planned) }} /></i><b>{pct(planned ?? null) || '-'}</b></div>
      <div className="act"><span>Actual</span><i><em style={{ width: w(actual) }} /></i><b>{pct(actual ?? null) || '-'}</b></div>
    </div>
  )
}

function HomeTab({ project, opening, onDaily, onWeekly, onVisit, onSchedule, onList }: {
  project: ClientProject; opening: boolean; onDaily: (id: number) => void; onWeekly: (id: number) => void; onVisit: (id: number) => void; onSchedule: (id: number) => void; onList: (k: Kind) => void
}) {
  const day = project.start_date ? dayNo(project.start_date, todayIso()) : null
  const s = project.schedules?.[0]
  const w = project.weekly?.[0]
  const v = project.visits?.[0]
  const r = project.reports[0]
  return (
    <>
      <div className="cp-card cp-hero">
        <p className="cp-muted" style={{ margin: '0 0 2px', display: 'flex', alignItems: 'center', gap: 6 }}><Building2 size={15} /> {project.client_name || 'Project'}</p>
        <h2>{project.short_name}</h2>
        {project.project ? <p className="cp-muted" style={{ margin: 0 }}>{project.project}</p> : null}
        <div className="cp-facts">
          <div className="cp-fact"><b>{day && day > 0 ? day : '-'}</b><span>Day on site</span></div>
          <div className="cp-fact"><b>{project.reports.length}</b><span>Daily reports</span></div>
          <div className="cp-fact"><b>{project.weekly?.length ?? 0}</b><span>Weekly reports</span></div>
        </div>
        <p className="cp-muted" style={{ margin: '12px 0 0', fontSize: '0.8rem' }}>
          {project.start_date ? <>Started {dmy(project.start_date)}</> : null}{project.project_manager ? <>{project.start_date ? ' · ' : ''}Project Manager: {project.project_manager}</> : null}
        </p>
      </div>

      {s ? (
        <div className="cp-card">
          <h3>Progress</h3>
          <Meter planned={s.planned_pct} actual={s.actual_pct} />
          <button type="button" className="cp-open" style={{ marginTop: 12 }} disabled={opening} onClick={() => onSchedule(s.id)}>
            <b>Project schedule {s.report_no}</b><small>As on {dmy(s.data_date)}</small><ChevronRight className="arrow" size={18} color="#94a3b8" />
          </button>
        </div>
      ) : null}

      <div className="cp-card">
        <h3>Latest reports</h3>
        <div className="cp-list">
          {r ? (
            <button type="button" className="cp-open" disabled={opening} onClick={() => onDaily(r.id)}>
              <b>Daily report · {dmy(r.report_date)}</b><small>{r.report_no}{r.comments_count ? ` · ${r.comments_count} comment${r.comments_count === 1 ? '' : 's'}` : ''}</small><ChevronRight className="arrow" size={18} color="#94a3b8" />
            </button>
          ) : <p className="cp-muted" style={{ margin: 0 }}>No approved daily report yet. You get a notice when one is approved.</p>}
          {w ? (
            <button type="button" className="cp-open" disabled={opening} onClick={() => onWeekly(w.id)}>
              <b>Weekly report · {dmy(w.week_start).slice(0, 5)} – {dmy(w.week_end)}</b><small>{w.report_no}</small><ChevronRight className="arrow" size={18} color="#94a3b8" />
            </button>
          ) : null}
          {v ? (
            <button type="button" className="cp-open" disabled={opening} onClick={() => onVisit(v.id)}>
              <b>Site visit report · {dmy(v.visit_date)}</b><small>{v.report_no}</small><ChevronRight className="arrow" size={18} color="#94a3b8" />
            </button>
          ) : null}
        </div>
        <div className="cp-acts" style={{ marginTop: 12 }}>
          <button type="button" className="cp-btn" onClick={() => onList('daily')}><FileText size={16} /> All reports</button>
        </div>
      </div>
    </>
  )
}

function ReportsTab({ project, kind, onKind, opening, onDaily, onWeekly, onVisit, onSchedule }: {
  project: ClientProject; kind: Kind; onKind: (k: Kind) => void; opening: boolean
  onDaily: (id: number) => void; onWeekly: (id: number) => void; onVisit: (id: number) => void; onSchedule: (id: number) => void
}) {
  const weekly = project.weekly ?? []
  const visits = project.visits ?? []
  const schedules = project.schedules ?? []
  const empty = (text: string) => <p className="cp-muted" style={{ margin: '8px 2px' }}>{text}</p>
  return (
    <>
      <div className="cp-seg" role="tablist" aria-label="Report type">
        <button type="button" aria-pressed={kind === 'daily'} onClick={() => onKind('daily')}>Daily ({project.reports.length})</button>
        <button type="button" aria-pressed={kind === 'weekly'} onClick={() => onKind('weekly')}>Weekly ({weekly.length})</button>
        <button type="button" aria-pressed={kind === 'visits'} onClick={() => onKind('visits')}>Visits ({visits.length})</button>
        <button type="button" aria-pressed={kind === 'schedule'} onClick={() => onKind('schedule')}>Schedule ({schedules.length})</button>
      </div>
      <div className="cp-list">
        {kind === 'daily' ? (project.reports.length ? project.reports.map((r) => (
          <button key={r.id} type="button" className="cp-row" disabled={opening} onClick={() => onDaily(r.id)}>
            <span className="no">{r.report_no || 'DPR'}</span>
            <span className="date" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><CalendarDays size={15} color="#64748b" /> {dmy(r.report_date)}</span>
            <span className="cp-chip">{r.comments_count ? <><MessageSquare size={14} /> {r.comments_count}</> : null}</span>
            <ChevronRight className="arrow" size={18} color="#94a3b8" />
          </button>
        )) : empty('No approved daily reports yet. You will get a notice when one is approved.')) : null}
        {kind === 'weekly' ? (weekly.length ? weekly.map((w) => (
          <button key={w.id} type="button" className="cp-row" disabled={opening} onClick={() => onWeekly(w.id)}>
            <span className="no">{w.report_no || 'WPR'}</span>
            <span className="date" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><CalendarDays size={15} color="#64748b" /> {dmy(w.week_start).slice(0, 5)} – {dmy(w.week_end)}</span>
            <span />
            <ChevronRight className="arrow" size={18} color="#94a3b8" />
          </button>
        )) : empty('No approved weekly reports yet.')) : null}
        {kind === 'visits' ? (visits.length ? visits.map((v) => (
          <button key={v.id} type="button" className="cp-row" disabled={opening} onClick={() => onVisit(v.id)}>
            <span className="no">{v.report_no || 'SPM'}</span>
            <span className="date" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><CalendarDays size={15} color="#64748b" /> {dmy(v.visit_date)}</span>
            <span />
            <ChevronRight className="arrow" size={18} color="#94a3b8" />
          </button>
        )) : empty('No site visit reports by the Senior Project Manager yet.')) : null}
        {kind === 'schedule' ? (schedules.length ? schedules.map((s) => (
          <button key={s.id} type="button" className="cp-row" disabled={opening} onClick={() => onSchedule(s.id)}>
            <span className="no">{s.report_no || 'SU'}</span>
            <span className="date" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><CalendarDays size={15} color="#64748b" /> {dmy(s.data_date)}</span>
            <span className="cp-chip">{s.planned_pct !== null || s.actual_pct !== null ? `${pct(s.planned_pct) || '-'} / ${pct(s.actual_pct) || '-'}` : null}</span>
            <ChevronRight className="arrow" size={18} color="#94a3b8" />
          </button>
        )) : empty('No approved schedule updates yet.')) : null}
      </div>
    </>
  )
}

/** A photo opened full screen */
function Lightbox({ shown, onClose }: { shown: { src: string; caption: string }; onClose: () => void }) {
  return (
    <div className="cp-light" role="dialog" aria-label="Photo" onClick={onClose}>
      <button type="button" className="cp-ib x" aria-label="Close" onClick={onClose}><X size={20} /></button>
      <img src={shown.src} alt={shown.caption} />
      {shown.caption ? <p>{shown.caption}</p> : null}
    </div>
  )
}

const zoomed = async (file: string, reportId: number, caption: string, set: (v: { src: string; caption: string }) => void, load = photoBlob) => {
  try { set({ src: await blobToDataUrl(await load(file, reportId)), caption }) } catch { window.alert('The photo could not be loaded.') }
}

function PhotosTab({ project }: { project: ClientProject }) {
  const [state, setState] = useState<{ id: number; photos: ClientPhoto[] | null; error: string }>({ id: 0, photos: null, error: '' })
  const [shown, setShown] = useState<{ src: string; caption: string } | null>(null)
  // 24 at a time ("Show more"): each photo is a request of its own
  const [limit, setLimit] = useState(24)
  useEffect(() => {
    let live = true
    clientApi.photos(project.id)
      .then((photos) => { if (live) setState({ id: project.id, photos, error: '' }) })
      .catch((e: Error) => { if (live) setState({ id: project.id, photos: [], error: e.message || 'Could not load the photos' }) })
    return () => { live = false }
  }, [project.id])
  const photos = state.id === project.id ? state.photos : null
  return (
    <div className="cp-card">
      <h3>Site photographs</h3>
      {state.error ? <p style={{ color: '#b91c1c', margin: 0 }}>{state.error}</p> : !photos ? <LoadingScreen inline text="Loading photos…" /> : photos.length === 0 ? (
        <p className="cp-muted" style={{ margin: 0 }}>No photos yet. They come with the approved daily reports.</p>
      ) : (
        <div className="cp-photos">
          {photos.slice(0, limit).map((p) => {
            const caption = [dmy(p.report_date), p.location, p.activity].filter(Boolean).join(' · ')
            return (
              <button key={`${p.report_id}-${p.file}`} type="button" onClick={() => void zoomed(p.file, p.report_id, caption, setShown)}>
                <Thumb file={p.file} reportId={p.report_id} alt={caption} />
                <span>{caption}</span>
              </button>
            )
          })}
        </div>
      )}
      {photos && photos.length > limit ? <div className="cp-acts" style={{ marginTop: 12 }}><button type="button" className="cp-btn" onClick={() => setLimit((n) => n + 24)}>Show more ({photos.length - limit})</button></div> : null}
      {shown ? <Lightbox shown={shown} onClose={() => setShown(null)} /> : null}
    </div>
  )
}

function AlertsTab({ notifs, unread, onOpen, onMarkAll }: { notifs: ApiNotification[]; unread: number; onOpen: (n: ApiNotification) => void; onMarkAll: () => void }) {
  return (
    <div className="cp-card" style={{ padding: 0, overflow: 'hidden' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 14px', borderBottom: '1px solid #eef2f7' }}>
        <b>Notices</b>
        {unread ? <button type="button" className="cp-btn" style={{ minHeight: 34 }} onClick={onMarkAll}>Mark all read</button> : null}
      </div>
      {notifs.length === 0 ? <p className="cp-muted" style={{ padding: 14, margin: 0 }}>No notices yet. You get one when a report is approved or the team replies.</p> : notifs.slice(0, 80).map((n) => (
        <button key={n.id} type="button" className={`cp-notif${n.read ? '' : ' unread'}`} onClick={() => onOpen(n)}>
          <b>{n.title}</b>{n.message ? <span>{n.message}</span> : null}<small>{n.time_ago || (n.created_at ? dateTimeOf(new Date(n.created_at)) : '')}</small>
        </button>
      ))}
    </div>
  )
}

/** Back, the title, and what is under it */
function DetailHead({ title, sub, onBack }: { title: ReactNode; sub: ReactNode; onBack: () => void }) {
  return (
    <div className="cp-head">
      <button type="button" className="cp-back" aria-label="Back" onClick={onBack}><ArrowLeft size={18} /></button>
      <div style={{ minWidth: 0 }}><h2>{title}</h2><div className="cp-muted">{sub}</div></div>
    </div>
  )
}

/** The sheet as printed, shown only when asked (it is big on a phone) */
function PrintedSheet({ title, html }: { title: string; html: () => Promise<string> | string }) {
  const [open, setOpen] = useState(false)
  const [doc, setDoc] = useState('')
  useEffect(() => {
    if (!open || doc) return
    let live = true
    void Promise.resolve(html()).then((h) => { if (live) setDoc(h.replace('</style>', '.toolbar{display:none!important}</style>')) })
    return () => { live = false }
  }, [open, doc, html])
  return (
    <details className="cp-card cp-sheet" onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary><FileText size={16} /> The printed report <span className="cp-muted" style={{ fontWeight: 400 }}>(tap to show)</span></summary>
      {open ? (doc ? <ScaledPreview title={title} html={doc} height={640} /> : <LoadingScreen inline text="Preparing the report…" />) : null}
    </details>
  )
}

/** Download PDF, fixed at the foot of an open report */
function ActionBar({ onPdf, extra }: { onPdf: () => void; extra?: ReactNode }) {
  return (
    <div className="cp-actbar">
      {extra}
      <button type="button" className="cp-btn primary" onClick={onPdf}><FileDown size={17} /> Download PDF</button>
    </div>
  )
}

/** One approved project schedule update: progress, status counts, the delayed and running activities, and the PDF */
function ScheduleView({ report, onBack }: { report: ClientSched; onBack: () => void }) {
  const input = useMemo<SchedPrintInput>(() => ({ project: report.project, report_no: report.report_no, data_date: report.data_date, status: report.status, data: normalizeSchedule(report.data) }), [report])
  const calc = useMemo(() => calcSchedule(input.data.activities, report.data_date), [input, report.data_date])
  const all = useMemo(() => overallOf(input.data.activities, calc), [input, calc])
  const rows = input.data.activities.map((a, i) => ({ a, c: calc[i] })).filter(({ a }) => !a.group)
  const delayed = rows.filter(({ c }) => c.status === 'Delayed')
  const running = rows.filter(({ c }) => c.status === 'In progress')
  const html = useCallback(() => scheduleHtml(input), [input])
  const line = ({ a, c }: (typeof rows)[number]) => (
    <li key={a.id}>
      <div className="top"><b>{a.id} · {a.name}</b>{c.actual !== null ? <span className="cp-pill">{pct(c.actual)}</span> : null}</div>
      <span>{[c.finish ? `Finish ${dmy(c.finish)}` : '', c.finishDelay ? `${c.finishDelay} day${c.finishDelay === 1 ? '' : 's'} late` : '', a.responsible].filter(Boolean).join(' · ')}</span>
    </li>
  )
  return (
    <>
      <DetailHead onBack={onBack} title={<>Project schedule · {report.report_no}</>}
        sub={<>As on {dmy(report.data_date)} · Approved{report.approved_by_name ? ` by ${report.approved_by_name}` : ''}</>} />
      <div className="cp-card">
        <h3>Overall progress</h3>
        <Meter planned={report.planned_pct ?? all.planned} actual={report.actual_pct ?? all.actual} />
        <div className="cp-acts" style={{ marginTop: 12 }}>
          {STATUSES.filter((st) => all.counts[st]).map((st) => <span key={st} className={`cp-pill ${SCHED_TONE[st] ?? ''}`}>{st}: {all.counts[st]}</span>)}
        </div>
      </div>
      {delayed.length ? <div className="cp-card"><h3>Delayed ({delayed.length})</h3><ul className="cp-lines">{delayed.map(line)}</ul></div> : null}
      {running.length ? <div className="cp-card"><h3>In progress ({running.length})</h3><ul className="cp-lines">{running.map(line)}</ul></div> : null}
      {input.data.notes.filter(Boolean).length ? <div className="cp-card"><h3>Notes</h3><ul className="cp-lines">{input.data.notes.filter(Boolean).map((n, i) => <li key={i}><span>{n}</span></li>)}</ul></div> : null}
      <PrintedSheet title={`Schedule ${report.report_no}`} html={html} />
      <ActionBar onPdf={() => openSchedulePrint(input, window.open('', '_blank'))} />
    </>
  )
}

/** One approved Weekly Progress Report: progress, highlights, issues, the coming weeks, photos and the PDF */
function WeeklyView({ report, onBack }: { report: ClientWpr; onBack: () => void }) {
  const input = useMemo(() => wprPrintInput(report.project, report, normalizeWpr(report.data, report.project)), [report])
  const d = input.data
  const html = useCallback(async () => wprHtml(input, await wprPhotos(input.data)), [input])
  const [shown, setShown] = useState<{ src: string; caption: string } | null>(null)
  const overall = OVERALL[d.overall]
  const list = (title: string, items: string[]) => (items.filter((x) => x.trim()).length ? (
    <div className="cp-card"><h3>{title}</h3><ul className="cp-lines">{items.filter((x) => x.trim()).map((x, i) => <li key={i}><span style={{ color: '#0f172a', fontSize: '.9rem' }}>{x}</span></li>)}</ul></div>
  ) : null)
  const work = d.work.filter((w) => w.package || w.done)
  const issues = d.issues.filter((x) => x.issue.trim())
  const look = d.look.filter((x) => x.activity.trim())
  const photos = d.photos.filter((p) => p.file && p.report_id)
  return (
    <>
      <DetailHead onBack={onBack} title={<>Weekly report · {report.report_no}</>}
        sub={<>{dmy(report.week_start).slice(0, 5)} – {dmy(report.week_end)}{report.week_no ? ` · Week ${report.week_no}` : ''} · Approved{report.approved_by_name ? ` by ${report.approved_by_name}` : ''}</>} />
      <div className="cp-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <h3 style={{ margin: 0 }}>Progress</h3>{overall ? <span className={`cp-pill ${overall[1]}`}>{overall[0]}</span> : null}
        </div>
        <Meter planned={d.planned_pct ? num(d.planned_pct) : null} actual={d.actual_pct ? num(d.actual_pct) : null} />
        <div className="cp-kv" style={{ marginTop: 12 }}>
          {d.week_planned_pct || d.week_actual_pct ? <div><span>This week</span><b>{d.week_actual_pct || '-'}% of {d.week_planned_pct || '-'}%</b></div> : null}
          {d.days_worked ? <div><span>Days worked</span><b>{d.days_worked}</b></div> : null}
          {d.days_lost ? <div><span>Days lost</span><b>{d.days_lost}{d.lost_reason ? ` · ${d.lost_reason}` : ''}</b></div> : null}
          {d.incidents ? <div><span>Incidents</span><b>{d.incidents}</b></div> : null}
        </div>
      </div>
      {list('Achievements', d.achievements)}
      {list('Concerns', d.concerns)}
      {list('Decisions needed', d.decisions)}
      {work.length ? (
        <div className="cp-card"><h3>Work this week</h3><ul className="cp-lines">{work.map((w, i) => (
          <li key={i}><div className="top"><b>{w.package || 'Work'}</b>{w.actual ? <span className="cp-pill">{w.actual}%</span> : null}</div>
            <span>{[w.done, w.qty ? `${w.qty} ${w.unit}` : ''].filter(Boolean).join(' · ')}</span></li>
        ))}</ul></div>
      ) : null}
      {issues.length ? (
        <div className="cp-card"><h3>Issues</h3><ul className="cp-lines">{issues.map((x, i) => (
          <li key={i}><div className="top"><b>{x.issue}</b>{x.status ? <span className={`cp-pill ${x.status === 'closed' ? 'ok' : 'warn'}`}>{x.status === 'closed' ? 'Closed' : 'Open'}</span> : null}</div>
            <span>{[x.pending_with ? `With ${x.pending_with}` : '', x.needed_by ? `Needed by ${dmy(x.needed_by)}` : ''].filter(Boolean).join(' · ')}</span></li>
        ))}</ul></div>
      ) : null}
      {look.length ? (
        <div className="cp-card"><h3>Coming weeks</h3><ul className="cp-lines">{look.map((x, i) => (
          <li key={i}><b>{x.activity}</b><span>{[x.package, x.target ? `Target ${dmy(x.target)}` : ''].filter(Boolean).join(' · ')}</span></li>
        ))}</ul></div>
      ) : null}
      {photos.length ? (
        <div className="cp-card"><h3>Photos</h3><div className="cp-photos">{photos.map((p) => {
          const caption = [dmy(p.date), p.location, p.activity].filter(Boolean).join(' · ')
          return <button key={`${p.report_id}-${p.file}`} type="button" onClick={() => void zoomed(p.file, p.report_id as number, caption, setShown)}><Thumb file={p.file} reportId={p.report_id as number} alt={caption} /><span>{caption}</span></button>
        })}</div></div>
      ) : null}
      <PrintedSheet title={`${report.report_no} ${dmy(report.week_start)}`} html={html} />
      <ActionBar onPdf={() => void openWprPrint(input, window.open('', '_blank'))} />
      {shown ? <Lightbox shown={shown} onClose={() => setShown(null)} /> : null}
    </>
  )
}

/** One Senior PM Site Visit Report: assessment, summary, findings, issues, photos and the PDF */
function VisitView({ report, onBack }: { report: ClientVisit; onBack: () => void }) {
  const input = useMemo(() => visitPrintInput(report.project, report, normalizeVisit(report.data, report.project)), [report])
  const d = input.data
  const html = useCallback(async () => visitHtml(input, await visitPhotos(input)), [input])
  const [shown, setShown] = useState<{ src: string; caption: string } | null>(null)
  const overall = VISIT_OVERALL[d.overall]
  const points = (title: string, items: string[]) => {
    const kept = items.filter((x) => x.trim())
    return kept.length ? <div className="cp-card"><h3>{title}</h3><ul className="cp-lines">{kept.map((x, i) => <li key={i}><span style={{ color: '#0f172a', fontSize: '.9rem' }}>{x}</span></li>)}</ul></div> : null
  }
  const lines = (title: string, items: Array<{ head: string; pill?: [string, string]; sub: string[] }>) => (items.length ? (
    <div className="cp-card"><h3>{title}</h3><ul className="cp-lines">{items.map((x, i) => (
      <li key={i}><div className="top"><b>{x.head}</b>{x.pill ? <span className={`cp-pill ${x.pill[1]}`}>{x.pill[0]}</span> : null}</div><span>{x.sub.filter(Boolean).join(' · ')}</span></li>
    ))}</ul></div>
  ) : null)
  const RISK: Record<string, [string, string]> = { H: ['High', 'bad'], M: ['Medium', 'warn'], L: ['Low', 'grey'] }
  const photos = d.photos.filter((p) => p.file)
  return (
    <>
      <DetailHead onBack={onBack} title={<>Site visit report · {report.report_no}</>} sub={<>{dmy(report.visit_date)}{d.senior_pm ? ` · ${d.senior_pm}, Senior Project Manager` : ''}</>} />
      <div className="cp-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <h3 style={{ margin: 0 }}>Overall assessment</h3>{overall ? <span className={`cp-pill ${overall[1]}`}>{overall[0]}</span> : null}
        </div>
        <Meter planned={d.planned_pct ? num(d.planned_pct) : null} actual={d.actual_pct ? num(d.actual_pct) : null} />
      </div>
      {points('Key observations', d.observations)}
      {points('Main risks', d.risks)}
      {points('Decisions needed from you', d.decisions)}
      {lines('Progress', d.progress.filter((x) => x.observed.trim() || x.as_per || x.comments.trim()).map((x) => ({
        head: x.package || 'Work', pill: x.as_per === 'yes' ? ['On schedule', 'ok'] : x.as_per === 'no' ? ['Not on schedule', 'bad'] : undefined, sub: [x.area, x.observed, x.comments],
      })))}
      {lines('Quality', d.quality.filter((x) => x.observation.trim()).map((x) => ({
        head: x.observation, pill: x.severity ? (x.severity === 'major' ? ['Major', 'bad'] : ['Minor', 'warn']) : undefined, sub: [x.location, x.action, x.by ? `By ${x.by}` : '', x.target ? `Target ${dmy(x.target)}` : ''],
      })))}
      {lines('Safety', d.safety.filter((x) => x.observation.trim()).map((x) => ({ head: x.observation, pill: RISK[x.risk], sub: [x.location, x.action, x.by ? `By ${x.by}` : ''] })))}
      {lines('Pending issues', d.issues.filter((x) => x.issue.trim()).map((x) => ({
        head: x.issue, sub: [x.pending_with ? `With ${x.pending_with}` : '', x.recommendation, x.needed_by ? `Needed by ${dmy(x.needed_by)}` : ''],
      })))}
      {photos.length ? (
        <div className="cp-card"><h3>Photos</h3><div className="cp-photos">{photos.map((p) => {
          const caption = [p.obs ? `Obs. ${p.obs}` : '', p.location].filter(Boolean).join(' · ')
          return <button key={p.file} type="button" onClick={() => void zoomed(p.file, report.id, caption, setShown, visitPhotoBlob)}><Thumb file={p.file} reportId={report.id} alt={caption} load={visitPhotoBlob} /><span>{caption}</span></button>
        })}</div></div>
      ) : null}
      <PrintedSheet title={`${report.report_no} ${dmy(report.visit_date)}`} html={html} />
      <ActionBar onPdf={() => void openVisitPrint(input, window.open('', '_blank'))} />
      {shown ? <Lightbox shown={shown} onClose={() => setShown(null)} /> : null}
    </>
  )
}

/** One approved DPR as cards (weather, team, work, manpower, materials, photos), comments, the printed sheet and the PDF */
function ReportView({ report, onBack, onChange }: { report: ClientReport; onBack: () => void; onChange: (r: ClientReport) => void }) {
  const input = useMemo(() => printInput(report), [report])
  const d = input.data
  const html = useCallback(async () => pmcReportHtml(input, await pmcPhotos(input.data, report.id)), [input, report.id])
  const [shown, setShown] = useState<{ src: string; caption: string } | null>(null)
  const photos = d.photos.filter((p) => p.file)
  const team = d.team.filter((t) => t.name.trim())
  const work = d.work.filter((w) => w.activity || w.package || w.qty)
  const man = d.manpower.map((m) => ({ cat: m.cat, n: sum(m.n) })).filter((m) => m.n > 0)
  const machines = d.machinery_on ? d.machinery.filter((m) => num(m.nos) > 0 || num(m.hours) > 0) : []
  const materials = d.materials.filter((m) => m.material.trim())
  const remarks = d.weather_remarks.split('\n').filter((x) => x.trim())

  return (
    <>
      <DetailHead onBack={onBack} title={<>Daily report · {dmy(report.report_date)}</>}
        sub={<>{report.report_no}{report.day_no ? ` · Day ${report.day_no}` : ''} · Approved{report.approved_by_name ? ` by ${report.approved_by_name}` : ''}{report.approved_at ? `, ${dateTimeOf(new Date(report.approved_at))}` : ''}</>} />

      <div className="cp-card">
        <h3>The day on site</h3>
        <div className="cp-kv">
          {d.weather.length ? <div><span>Weather</span><b>{d.weather.join(', ')}</b></div> : null}
          {d.temp_min || d.temp_max ? <div><span>Temperature</span><b>{d.temp_min || '-'}° – {d.temp_max || '-'}°C</b></div> : null}
          {d.work_start || d.work_end ? <div><span>Work hours</span><b>{hm12(d.work_start) || '-'} – {hm12(d.work_end) || '-'}</b></div> : null}
          {d.contractor ? <div><span>Contractor</span><b>{d.contractor}</b></div> : null}
          {d.safety ? <div><span>Safety</span><b>{d.safety}</b></div> : null}
          {d.incident ? <div><span>Incidents</span><b>{d.incident}</b></div> : null}
        </div>
        {remarks.length ? <ul className="cp-lines" style={{ marginTop: 12 }}>{remarks.map((x, i) => <li key={i}><span style={{ color: '#0f172a' }}>{x}</span></li>)}</ul> : null}
      </div>

      {work.length ? (
        <div className="cp-card">
          <h3>Work done ({work.length})</h3>
          <ul className="cp-lines">
            {work.map((w, i) => (
              <li key={i}>
                <div className="top"><b>{w.activity || w.package}</b>{w.status ? <span className={`cp-pill ${w.status === 'delayed' ? 'bad' : 'ok'}`}>{w.status === 'delayed' ? 'Delayed' : 'On time'}</span> : null}</div>
                <span>{[w.activity ? w.package : '', w.location, w.qty ? `${w.qty} ${w.unit}${w.spec ? ` ${w.spec}` : ''}` : ''].filter(Boolean).join(' · ')}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {man.length || machines.length ? (
        <div className="cp-card">
          <h3>Manpower & machinery</h3>
          <div className="cp-kv">
            {man.length ? <div style={{ background: '#eef2ff' }}><span>Manpower</span><b>{man.reduce((s, m) => s + m.n, 0)} on site</b></div> : null}
            {man.map((m) => <div key={m.cat}><span>{m.cat}</span><b>{m.n}</b></div>)}
            {machines.map((m, i) => <div key={`m${i}`}><span>{m.name}</span><b>{m.nos || '-'} nos{m.hours ? ` · ${m.hours} h` : ''}</b></div>)}
          </div>
        </div>
      ) : null}

      {materials.length ? (
        <div className="cp-card">
          <h3>Materials received</h3>
          <ul className="cp-lines">
            {materials.map((m, i) => (
              <li key={i}>
                <div className="top"><b>{m.material}</b>{m.cond ? <span className={`cp-pill ${m.cond === 'rejected' ? 'bad' : 'ok'}`}>{m.cond === 'rejected' ? 'Rejected' : 'OK'}</span> : null}</div>
                <span>{[m.qty ? `${m.qty} ${m.unit}${m.spec ? ` ${m.spec}` : ''}` : '', m.by ? `By ${m.by}` : '', m.challan ? `Challan ${m.challan}` : ''].filter(Boolean).join(' · ')}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {team.length ? (
        <div className="cp-card">
          <h3>PMC team</h3>
          <ul className="cp-lines">
            {team.map((t, i) => (
              <li key={i}><div className="top"><b>{t.name}</b>{t.status ? <span className={`cp-pill ${t.status === 'present' || t.status === 'visited' ? 'ok' : 'grey'}`}>{TEAM_STATUS[t.status] ?? t.status}</span> : null}</div><span>{t.position}</span></li>
            ))}
          </ul>
        </div>
      ) : null}

      {photos.length ? (
        <div className="cp-card" id="cp-photos">
          <h3>Site photographs ({photos.length})</h3>
          <div className="cp-photos">
            {photos.map((p, i) => {
              const caption = [`Photo ${d.photos.indexOf(p) + 1}`, p.location, p.activity].filter(Boolean).join(' · ')
              return (
                <button key={p.file} type="button" onClick={() => void zoomed(p.file, report.id, caption, setShown)}>
                  <Thumb file={p.file} reportId={report.id} alt={caption} />
                  <span>{caption || `Photo ${i + 1}`}</span>
                </button>
              )
            })}
          </div>
        </div>
      ) : null}

      <PrintedSheet title={`${report.report_no} ${dmy(report.report_date)}`} html={html} />

      <div id="cp-comments">
        <PmcComments clientView comments={report.comments ?? []}
          intro="Questions or remarks on this report go to the Project Manager and the site team. You get a notice when they reply."
          onSend={async (body) => { onChange(await clientApi.comment(report.id, body)) }} />
      </div>

      <ActionBar onPdf={() => void openPmcPrint(input, report.id, window.open('', '_blank'))}
        extra={<a className="cp-btn" href="#cp-comments" style={{ flex: '0 0 auto' }} aria-label="Comments"><MessageSquare size={17} />{report.comments?.length ? ` ${report.comments.length}` : ''}</a>} />

      {shown ? <Lightbox shown={shown} onClose={() => setShown(null)} /> : null}
    </>
  )
}

/** A photo, asked for only once it scrolls into view (each photo is a request: the server allows few at once) */
function Thumb({ file, reportId, alt, load = photoBlob }: { file: string; reportId: number; alt: string; load?: typeof photoBlob }) {
  const [src, setSrc] = useState('')
  // Old browsers without IntersectionObserver: at once
  const [near, setNear] = useState(() => typeof window !== 'undefined' && !('IntersectionObserver' in window))
  const box = useRef<HTMLImageElement>(null)
  useEffect(() => {
    const el = box.current
    if (!el || near) return
    const seen = new IntersectionObserver((list) => { if (list.some((e) => e.isIntersecting)) { setNear(true); seen.disconnect() } }, { rootMargin: '200px' })
    seen.observe(el)
    return () => seen.disconnect()
  }, [near])
  useEffect(() => {
    if (!near) return
    let url = ''
    let live = true
    load(file, reportId).then((b) => { if (live) { url = URL.createObjectURL(b); setSrc(url) } }).catch(() => undefined)
    return () => { live = false; if (url) URL.revokeObjectURL(url) }
  }, [near, file, reportId, load])
  return src ? <img src={src} alt={alt} /> : <img ref={box} alt="" />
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
