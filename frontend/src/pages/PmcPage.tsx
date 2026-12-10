import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Camera, Check, ChevronRight, ImagePlus, Pencil, Plus, Printer, Save, Send, Trash2, Undo2, X } from 'lucide-react'
import {
  MAN_CATEGORIES, PROJECT_MANAGER, SENIOR_PM, SITE_ENGINEER, STATUS_LABEL, WEATHER, WORK_PACKAGES, dayNo, dmy, emptyData, emptyMaterial, emptyPhoto, emptyWork,
  NEW_PMC_KEY, normalizeData, isBlankWork, OPEN_PMC_KEY, photoBlob, pmcApi, stampPhoto, teamRow, todayIso, total,
  type PmcData, type PmcIndex, type PmcProject, type PmcProjectInput, type PmcReport, type PmcReportRow,
} from '../lib/pmc'
import { openPmcPrint } from '../lib/pmcPrint'
import { ComboInput } from '../components/ComboInput'
import { UserMultiSelect } from '../components/UserMultiSelect'
import { NoLink } from '../components/NoLink'
import { TimeWheel } from '../components/TimeWheel'
import { dateTimeOf } from '../lib/time'
import { showSaved } from '../lib/toast'
import { useMobileLayout } from '../mobile/useMobile'

const PROJECT_KEY = 'pmc_project'

const page: React.CSSProperties = { width: '100%', margin: '0 auto', padding: '0 24px', boxSizing: 'border-box' }
const card: React.CSSProperties = { background: '#fff', border: '1px solid rgba(0,0,0,0.09)', borderRadius: 8, padding: 18, marginBottom: 16 }
const head: React.CSSProperties = { margin: '0 0 14px', fontSize: '0.98rem', color: '#0b2a63' }
const hint: React.CSSProperties = { fontWeight: 400, fontSize: '0.8rem', color: '#64748b', marginLeft: 6 }
const cell: React.CSSProperties = { width: '100%', minWidth: 0, padding: '5px 7px', fontSize: '0.88rem' }
const grid = (min: number): React.CSSProperties => ({ display: 'grid', gridTemplateColumns: `repeat(auto-fit, minmax(${min}px, 1fr))`, gap: 8 })
/** "+ Another …" under a list: centred */
const addLine: React.CSSProperties = { display: 'flex', width: 'fit-content', margin: '12px auto 0', border: '1px dashed #cbd5e1', borderRadius: 8, padding: '7px 16px', background: '#f8fafc' }
/** Coloured boxes for the DPR's buttons */
const box = (color: string, background: string, border: string): React.CSSProperties => ({ color, background, border: `1px solid ${border}`, borderRadius: 8, fontWeight: 600 })
const tone = {
  print: box('#3730a3', '#eef2ff', '#c7d2fe'),
  send: box('#c2410c', '#fff7ed', '#fdba74'),
  back: box('#b91c1c', '#fef2f2', '#fecaca'),
}
const label: React.CSSProperties = { display: 'block', fontSize: '0.78rem', color: '#475569', marginBottom: 3 }

/**
 * Phone: Back (the bar's arrow, the phone's own key or swipe) closes the open form and shows the list, instead of leaving PMC.
 * Returns the function for the form's own Back button. `leave` says no when the user wants to stay.
 */
function useFormBack(leave: () => boolean, close: () => void): () => void {
  const [phone] = useMobileLayout()
  const latest = useRef({ leave, close })
  useEffect(() => { latest.current = { leave, close } })
  useEffect(() => {
    if (!phone) return
    const push = () => window.history.pushState({ mobileScreen: 'pmc_form' }, '')
    if (window.history.state?.mobileScreen !== 'pmc_form') push()
    const onPop = () => {
      if (latest.current.leave()) latest.current.close()
      else push()
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [phone])
  return () => {
    if (window.history.state?.mobileScreen === 'pmc_form') window.history.back()
    else if (leave()) close()
  }
}

/** Joined buttons that work like tick boxes; one or several can be on */
function Pick<T extends string>({ options, value, onChange, multi }: {
  options: Array<{ v: T; l: string }>; value: T | T[]; onChange: (v: T | T[]) => void; multi?: boolean
}) {
  const on = (v: T) => (Array.isArray(value) ? value.includes(v) : value === v)
  return (
    <div className={`pmc-seg${multi ? ' pmc-seg--many' : ''}`} role="group">
      {options.map((o) => (
        <button key={o.v} type="button" aria-pressed={on(o.v)}
          onClick={() => {
            if (multi && Array.isArray(value)) onChange(on(o.v) ? value.filter((x) => x !== o.v) : [...value, o.v])
            else onChange((on(o.v) ? '' : o.v) as T)
          }}>
          {o.l}
        </button>
      ))}
    </div>
  )
}

/** The form's own look: joined buttons, compact tables and rows that fold on a phone */
const PMC_CSS = `
.pmc-seg{display:inline-flex;flex-wrap:nowrap;border:1px solid #cbd5e1;border-radius:8px;overflow:hidden;background:#fff;vertical-align:middle}
.pmc-seg button{border:0;border-left:1px solid #e2e8f0;padding:9px 12px;font-size:.8rem;line-height:1.2;background:#fff;color:#334155;cursor:pointer;white-space:nowrap}
.pmc-seg button:first-child{border-left:0}
.pmc-seg button:hover{background:#f1f5f9}
.pmc-seg button[aria-pressed="true"]{background:#0b2a63;color:#fff}
.pmc-ed .input{height:38px;min-height:38px;padding:7px 10px;font-size:.86rem;width:100%;min-width:0;border-radius:6px}
.pmc-ed .input::placeholder{color:#b6c0cd}
.pmc-tbl{width:100%;min-width:0;border-collapse:collapse;font-size:.88rem}
.pmc-tbl th{text-align:center;font-weight:600;color:#64748b;font-size:.76rem;padding:9px 10px;background:#f8fafc;border-bottom:1px solid #e2e8f0;white-space:nowrap}
.pmc-tbl td{padding:8px 10px;border-bottom:1px solid #f1f5f9;vertical-align:middle}
.pmc-tbl tr:last-child td{border-bottom:0}
.pmc-top{display:grid;grid-template-columns:1fr auto 1fr;gap:10px;align-items:center}
.pmc-tbl{table-layout:fixed}
.pmc-tbl th:first-child{text-align:left}
.pmc-tbl .n{width:84px;text-align:center;padding-left:4px;padding-right:4px}
.pmc-tbl .n .input{text-align:center;padding:6px 4px}
.pmc-tbl tr.tot td{background:#f8fafc;font-weight:700;border-top:1px solid #e2e8f0}
.pmc-photos{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px}
.pmc-nophoto{height:150px;border-radius:6px;background:#f8fafc;border:1px dashed #cbd5e1;display:flex;gap:8px;align-items:center;justify-content:center}
.pmc-foot{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}
.pmc-box{border:1px solid #e2e8f0;border-radius:8px;overflow:hidden}
.pmc-two{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:16px;align-items:start}
.pmc-grid{display:grid;gap:10px;align-items:center;padding:10px 8px;border-bottom:1px solid #f1f5f9;border-radius:6px}
.pmc-grid:not(.hd):hover{background:#f8fafc}
.pmc-grid.hd{padding:9px 8px;font-size:.74rem;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:.03em;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;margin-bottom:2px}
.pmc-grid.hd>span.l{text-align:left}
.pmc-grid.hd>span{text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pmc-work{grid-template-columns:22px minmax(0,1.4fr) minmax(0,2.3fr) minmax(0,1.1fr) 70px 70px 128px}
.pmc-mat{grid-template-columns:minmax(0,2fr) minmax(0,1fr) 70px 70px 150px 128px}
.pmc-team{grid-template-columns:minmax(0,1fr) minmax(0,1.2fr) 236px 118px 118px minmax(0,1.3fr)}
.pmc-grid .pk{font-size:.84rem;font-weight:500;color:#1e293b;line-height:1.3}
.pmc-grid .no{font-size:.8rem;font-weight:600;color:#94a3b8;text-align:center}
.pmc-grid .pmc-seg{width:100%}.pmc-grid .pmc-seg button{flex:1;padding:9px 4px;font-size:.76rem}
.pmc-grid .cellx{display:flex;gap:4px;align-items:center;min-width:0}
.pmc-grid .cellx .x{flex:none;align-self:center;border:0;background:none;color:#94a3b8;cursor:pointer;padding:2px;border-radius:4px;display:inline-flex}
.pmc-grid .cellx .x:hover{color:#dc2626;background:#fef2f2}
@media (max-width:1000px){
  .pmc-two{grid-template-columns:1fr}
  .pmc-top{grid-template-columns:auto 1fr}.pmc-top>div:last-child{grid-column:1/-1;justify-content:center}
  .pmc-grid.hd{display:none}
  .pmc-grid{padding:10px 0}
  .pmc-work{grid-template-columns:26px minmax(0,1fr) minmax(0,1fr) 64px 64px}
  .pmc-work .loc{grid-column:2/4}
  .pmc-work .pk,.pmc-work .wide,.pmc-work .st{grid-column:2/-1}
  .pmc-mat{grid-template-columns:minmax(0,1fr) minmax(0,1fr) 64px 64px}
  .pmc-mat .chal{grid-column:1/3}
  .pmc-mat .wide{grid-column:1/-1}.pmc-mat .seg2{grid-column:span 2}
  .pmc-team{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
  .pmc-team .pk,.pmc-team .wide,.pmc-team .pmc-seg,.pmc-team>.input{grid-column:1/-1}
}
@media (max-width:768px){
  .pmc-ed,.pmc-page{padding:0!important}
  .pmc-page>.surface{padding:14px!important;border-radius:16px;margin-bottom:12px!important}
  .pmc-ed>fieldset>div,.pmc-ed>.pmc-end{padding:14px!important;border-radius:16px!important;margin-bottom:12px!important}
  .pmc-ed h3{font-size:1rem!important;margin-bottom:12px!important}
  .pmc-ed h3>span{display:block;margin:3px 0 0!important;line-height:1.35}
  .pmc-ed h3>.ghost-button{display:flex!important;width:100%;margin:10px 0 0!important}
  .pmc-ed .input{height:44px;border-radius:10px}
  .pmc-ed button.dd-box--chips{height:auto;min-height:44px}
  .pmc-top{position:static!important;display:flex;gap:10px;padding:10px 14px!important;border-radius:16px!important;margin-bottom:12px!important;box-shadow:none!important}
  .pmc-top>.pmc-title{flex:1;min-width:0;justify-content:space-between!important}
  .pmc-top>.pmc-title>b{white-space:normal!important;line-height:1.35}
  .pmc-top>.pmc-acts{display:none!important}
  .m-content--module .pmc-top>.pmc-back{display:none}
  .pmc-date{width:100%!important}
  .pmc-seg{max-width:100%;border-radius:10px}
  .pmc-grid .pmc-seg button{min-height:42px;font-size:.82rem}
  .pmc-wx{width:100%}
  .pmc-seg--many{display:flex;width:100%}
  .pmc-seg--many button{flex:1 1 auto;min-height:42px;padding:0 4px;font-size:.76rem}
  .pmc-grid:not(.hd){position:relative;gap:8px;padding:12px;margin-bottom:10px;border:1px solid #e2e8f0;border-radius:12px;background:#fbfcfe}
  .pmc-grid .cellx .x{width:40px;height:40px;align-items:center;justify-content:center}
  .pmc-team .pk:first-child{font-size:.76rem;font-weight:600;color:#64748b;margin-bottom:-4px}
  .pmc-team .pk.cellx{font-size:.98rem;font-weight:600;min-height:28px}
  .pmc-team .pk.cellx .x{position:absolute;top:6px;right:6px}
  .pmc-work{grid-template-columns:68px 68px minmax(0,1fr)}
  .pmc-work .no,.pmc-work .pk,.pmc-work .wide,.pmc-work .loc{grid-column:1/-1}
  .pmc-work .st{grid-column:auto}
  .pmc-work .no{text-align:left;font-size:.8rem;color:#64748b;line-height:24px}
  .pmc-work .no::before{content:'Work '}
  .pmc-work .cellx .x{position:absolute;top:4px;right:6px}
  .pmc-mat{grid-template-columns:minmax(0,1fr) minmax(0,1fr) 68px 68px}
  .pmc-box{border-radius:12px}
  .pmc-tbl th{padding:8px 4px;font-size:.7rem}
  .pmc-tbl td{padding:5px 4px;font-size:.86rem;line-height:1.25}
  .pmc-tbl th:first-child,.pmc-tbl td:first-child{padding-left:10px}
  .pmc-tbl .n{width:56px;padding-left:3px;padding-right:3px}
  .pmc-tbl .n .input{padding:4px 2px;height:42px}
  .pmc-photos{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
  .pmc-nophoto{flex-direction:column}
  .pmc-nophoto .btn{width:112px}
  .pmc-foot .btn{flex:1 1 40%!important;min-height:46px!important;padding:0 8px!important}
  .pmc-projects{flex-wrap:nowrap!important;overflow-x:auto;scrollbar-width:none;margin:0 -14px;padding:0 14px}
  .pmc-projects>button{flex:0 0 auto;max-width:82%}
  .pmc-heads{display:grid!important;grid-template-columns:1fr 1fr;width:100%;margin:0!important}
  .pmc-heads:has(>.btn:only-child){display:flex!important;width:auto!important;margin-left:auto!important}
  .pmc-page>.surface>.surface-heading:has(.btn:only-child){flex-direction:row!important;align-items:center}
  .pmc-page>.surface>.surface-heading:has(.btn:only-child)>div{width:auto!important}
  .pmc-addline{width:100%!important;margin:4px 0 0!important}
  .pmc-photos+.pmc-addline{margin-top:10px!important}
  .pmc-new{display:grid!important;grid-template-columns:minmax(0,1fr) auto;width:100%}
  .pmc-new>.input{width:100%!important;height:44px;border-radius:10px}
  .pmc-new>.btn{min-height:44px!important}
  .pmc-about summary{font-weight:600;color:#0b2a63;min-height:28px;line-height:28px;cursor:pointer}
  .pmc-about dl{margin:6px 0 0;display:grid;gap:8px}
  .pmc-about dt{font-size:.74rem;color:#64748b}
  .pmc-about dd{margin:0;overflow-wrap:anywhere}
  .pmc-cards{display:grid;gap:10px}
  .pmc-card{border:1px solid #e2e8f0;border-radius:14px;background:#fff;overflow:hidden}
  .pmc-card__main{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 8px;align-items:center;width:100%;padding:12px 14px;border:0;background:none;text-align:left;font:inherit;color:#0f172a;cursor:pointer}
  .pmc-card__main:active{background:#f7f9fc}
  .pmc-card__main small{font-size:.82rem;color:#64748b;line-height:1.35}
  .pmc-card__main small.why{grid-column:1/-1;color:#b91c1c}
  .pmc-card__acts{display:flex;border-top:1px solid #eef2f7}
  .pmc-card__acts button{flex:1;display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:42px;border:0;border-left:1px solid #eef2f7;background:none;font:inherit;font-size:.84rem;font-weight:600;color:#334155;cursor:pointer}
  .pmc-card__acts button:first-child{border-left:0}
  .pmc-card__acts button.del{color:#b91c1c}
}
@media (max-width:375px){
  .pmc-tbl .n{width:44px;padding-left:2px;padding-right:2px}
  .pmc-tbl th{font-size:.62rem;letter-spacing:0}
  .pmc-tbl td{font-size:.8rem}
  .pmc-mat,.pmc-work{column-gap:6px}
  .pmc-mat{grid-template-columns:minmax(0,1fr) minmax(0,1fr) 56px 56px}
  .pmc-work{grid-template-columns:56px 56px minmax(0,1fr)}
  .pmc-grid .pmc-seg button{font-size:.76rem;padding:0 2px}
}
`

function StatusChip({ status }: { status: PmcReportRow['status'] }) {
  const s = STATUS_LABEL[status] ?? STATUS_LABEL.draft
  return <span style={{ padding: '2px 8px', borderRadius: 999, fontSize: '0.78rem', fontWeight: 600, color: s.color, background: s.background, whiteSpace: 'nowrap' }}>{s.label}</span>
}

const printInput = (project: PmcProject, r: Pick<PmcReport, 'report_no' | 'report_date' | 'status' | 'submitted_by_name' | 'created_by_name' | 'submitted_at' | 'approved_by_name' | 'approved_at' | 'data'>) => ({
  project, report_no: r.report_no, report_date: r.report_date, status: r.status, data: r.data,
  prepared_by: r.submitted_by_name || r.created_by_name, prepared_at: r.submitted_at,
})

const canCheck = (me: PmcIndex['me'], project: PmcProject) => me.is_admin || project.project_manager_id === me.id

/** PMC (below Tenders): projects and their Daily Progress Reports (format NCS/PMC/F-01), checked by the Project Manager */
export function PmcPage() {
  const [phone] = useMobileLayout()
  const [index, setIndex] = useState<PmcIndex | null>(null)
  const [error, setError] = useState('')
  const [projectId, setProjectId] = useState<number>(() => Number(localStorage.getItem(PROJECT_KEY)) || 0)
  const [reports, setReports] = useState<PmcReportRow[]>([])
  const [loadedFor, setLoadedFor] = useState(0)
  const [editingProject, setEditingProject] = useState<PmcProject | 'new' | null>(null)
  const [editing, setEditing] = useState<{ report: PmcReport | null; date: string; key: number; /** The project's work packages may have grown */ saved?: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const [newDate, setNewDate] = useState(todayIso())
  const keyRef = useRef(0)

  const loadIndex = () => pmcApi.index().then((data) => { setIndex(data); setError('') }).catch((e: Error) => setError(e.message || 'Could not load PMC'))
  useEffect(() => { void loadIndex() }, [])

  const project = useMemo(() => {
    const list = index?.projects ?? []
    return list.find((p) => p.id === projectId) ?? list.find((p) => p.is_active) ?? list[0] ?? null
  }, [index, projectId])

  const loadReports = (id: number) => {
    return pmcApi.reports(id).then(setReports).catch((e: Error) => setError(e.message || 'Could not load the reports')).finally(() => setLoadedFor(id))
  }
  useEffect(() => { if (project) { localStorage.setItem(PROJECT_KEY, String(project.id)); void loadReports(project.id) } }, [project?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // Opened from a bell notice or the PMC dashboard
  useEffect(() => {
    if (!index) return
    const id = Number(sessionStorage.getItem(OPEN_PMC_KEY))
    const newFor = Number(sessionStorage.getItem(NEW_PMC_KEY))
    sessionStorage.removeItem(OPEN_PMC_KEY)
    sessionStorage.removeItem(NEW_PMC_KEY)
    if (!id && newFor && index.projects.some((p) => p.id === newFor && p.is_active)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setProjectId(newFor)
      setEditing({ report: null, date: todayIso(), key: ++keyRef.current })
    }
    if (!id) return
    pmcApi.get(id).then((r) => { setProjectId(r.project_id); setEditing({ report: r, date: r.report_date, key: ++keyRef.current }) })
      .catch(() => window.alert('This report is no longer there.'))
  }, [index])

  const open = async (row: PmcReportRow, then: 'edit' | 'print') => {
    if (!project) return
    const target = then === 'print' ? window.open('', '_blank') : null
    setBusy(true)
    try {
      const r = await pmcApi.get(row.id)
      if (then === 'edit') setEditing({ report: r, date: r.report_date, key: ++keyRef.current })
      else await openPmcPrint(printInput(project, { ...r, data: normalizeData(r.data, project) }), r.id, target)
    } catch (e) {
      target?.close()
      window.alert((e as Error).message || 'Could not open the report')
    } finally {
      setBusy(false)
    }
  }

  const remove = async (r: PmcReportRow) => {
    if (!window.confirm(`Delete ${r.report_no} (${dmy(r.report_date)}) and its photos? This cannot be undone.`)) return
    try {
      await pmcApi.remove(r.id)
      setReports((list) => list.filter((x) => x.id !== r.id))
    } catch (e) {
      window.alert((e as Error).message || 'Could not delete the report')
    }
  }

  const startNew = () => {
    if (!project) return
    const taken = reports.find((r) => r.report_date === newDate)
    if (taken) { window.alert(`There is already a DPR for ${dmy(newDate)} (${taken.report_no}). Open that one instead.`); return }
    setEditing({ report: null, date: newDate, key: ++keyRef.current })
  }

  if (!index) {
    return <div style={{ padding: 20 }}>{error ? <p style={{ color: '#b91c1c' }}>{error} <button type="button" className="ghost-button" onClick={() => void loadIndex()}>Retry</button></p> : 'Loading…'}</div>
  }

  if (editing && project) {
    return (
      <ReportEditor key={editing.key} project={project} staff={index.staff} me={index.me} initial={editing.report} date={editing.date}
        previous={reports.find((r) => r.report_date < editing.date) ?? null}
        onClose={() => { setEditing(null); void loadReports(project.id); if (editing.saved) void loadIndex() }} onSaved={() => setEditing((e) => (e ? { ...e, saved: true } : e))} />
    )
  }

  if (editingProject) {
    return (
      <ProjectForm project={editingProject === 'new' ? null : editingProject} staff={index.staff} isAdmin={index.me.is_admin}
        onClose={(saved) => {
          setEditingProject(null)
          if (saved) { setProjectId(saved.id); void loadIndex() }
        }} />
    )
  }

  const toCheck = project ? reports.filter((r) => r.status === 'submitted').length : 0
  const mayCheck = project ? canCheck(index.me, project) : false

  return (
    <div style={page} className="pmc-page" data-m-nofab="">
      <style>{PMC_CSS}</style>
      <section className="surface" style={{ marginBottom: 14 }}>
        <div className="surface-heading" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div><p className="section-label">Project Management Consultancy</p><h2>PMC projects</h2></div>
          <div className="pmc-heads" style={{ display: 'flex', gap: 8, marginLeft: 'auto' }}>
            {project && mayCheck ? <button type="button" data-m-icon="no" className="btn btn-secondary" onClick={() => setEditingProject(project)}><Pencil size={15} /> Edit project</button> : null}
            <button type="button" className="btn btn-primary" onClick={() => setEditingProject('new')}><Plus size={16} /> New project</button>
          </div>
        </div>
        {index.projects.length === 0 ? <p className="empty-state">No projects yet. Click “New project”.</p> : (
          <div className="pmc-projects" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {index.projects.map((p) => (
              <button key={p.id} type="button" onClick={() => setProjectId(p.id)} aria-pressed={project?.id === p.id}
                style={{
                  textAlign: 'left', borderRadius: 10, padding: '8px 12px', cursor: 'pointer', opacity: p.is_active ? 1 : 0.6,
                  border: `1.5px solid ${project?.id === p.id ? '#0b2a63' : '#cbd5e1'}`, background: project?.id === p.id ? '#eef2fb' : '#fff',
                }}>
                <b style={{ display: 'block', color: '#0b2a63' }}>{p.short_name}</b>
                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>{p.is_active ? (p.start_date ? `Started ${dmy(p.start_date)}` : 'Active') : 'Closed'}</span>
              </button>
            ))}
          </div>
        )}
        {project && phone ? (
          <details className="pmc-about" style={{ marginTop: 12, fontSize: '0.88rem', color: '#334155', padding: '8px 12px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12 }}>
            <summary>Project details</summary>
            <dl>
              {[
                ['Project', project.project], ['Client', project.client_name], ['Client representative', project.client_rep],
                ['Project Manager', project.project_manager || 'Not set (an admin checks the DPRs)'], ['Site Engineers', project.site_engineers.join(', ')], ['Senior PM', project.senior_pm],
              ].filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
            </dl>
          </details>
        ) : project ? (
          <div style={{ marginTop: 14, fontSize: '0.88rem', color: '#334155', display: 'grid', gap: 4, padding: '12px 14px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8 }}>
            <div><b>Project:</b> {project.project}</div>
            <div><b>Client:</b> {project.client_name || '-'} &nbsp;·&nbsp; <b>Client representative:</b> {project.client_rep || '-'}</div>
            <div><b>Project Manager:</b> {project.project_manager || <span style={{ color: '#b45309' }}>not set (an admin checks the DPRs)</span>} &nbsp;·&nbsp; <b>Site Engineers:</b> {project.site_engineers.join(', ') || '-'} &nbsp;·&nbsp; <b>Senior PM:</b> {project.senior_pm || '-'}</div>
          </div>
        ) : null}
      </section>

      {project ? (
        <section className="surface">
          <div className="surface-heading" style={{ flexWrap: 'wrap', gap: 10 }}>
            <div>
              <p className="section-label">{project.short_name}</p>
              <h2>Daily Progress Reports ({reports.length}){toCheck && mayCheck ? <span style={{ ...hint, color: '#b45309', fontWeight: 600 }}>{toCheck} to check</span> : null}</h2>
            </div>
            <div className="pmc-new" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <input type="date" className="input" style={{ width: 160 }} value={newDate} max={todayIso()} onChange={(e) => setNewDate(e.target.value)} aria-label="Date of the new DPR" />
              <button type="button" className="btn btn-primary" disabled={busy || !newDate || !project.is_active} onClick={startNew}><Plus size={16} /> New DPR</button>
            </div>
          </div>
          {error ? <p style={{ color: '#b91c1c' }}>{error}</p> : null}
          {phone ? (
            <div className="pmc-cards">
              {reports.length === 0 || loadedFor !== project.id ? <p className="empty-state">{loadedFor !== project.id ? 'Loading…' : 'No DPRs yet. Pick the date and tap “New DPR”.'}</p> : reports.map((r) => (
                <div key={r.id} className="pmc-card">
                  <button type="button" className="pmc-card__main" disabled={busy} onClick={() => void open(r, 'edit')}>
                    <b>{r.report_no || 'DPR'} · {dmy(r.report_date)}</b>
                    <StatusChip status={r.status} />
                    <small>{[r.day_no ? `Day ${r.day_no}` : '', r.submitted_by_name || r.created_by_name].filter(Boolean).join(' · ')}{r.status === 'approved' && r.approved_by_name ? <><br />Checked by {r.approved_by_name}</> : null}</small>
                    <ChevronRight size={17} color="#94a3b8" style={{ justifySelf: 'end' }} />
                    {r.status === 'returned' && r.return_reason ? <small className="why">Sent back: {r.return_reason}</small> : null}
                  </button>
                  <div className="pmc-card__acts">
                    <button type="button" data-m-icon="no" disabled={busy} onClick={() => void open(r, 'print')}><Printer size={16} /> Print / PDF</button>
                    {r.status !== 'approved' || index.me.is_admin ? <button type="button" data-m-icon="no" className="del" onClick={() => void remove(r)}><Trash2 size={16} /> Delete</button> : null}
                  </div>
                </div>
              ))}
            </div>
          ) : <div style={{ overflowX: 'auto' }}>
            <table className="data-table" style={{ minWidth: 760 }}>
              <thead><tr><th>Report No.</th><th>Date</th><th>Day</th><th>Status</th><th>Prepared by</th><th>Checked by</th><th>Actions</th></tr></thead>
              <tbody>
                {reports.length === 0 || loadedFor !== project.id ? (
                  <tr><td colSpan={7} className="empty-state">{loadedFor !== project.id ? 'Loading…' : 'No DPRs yet. Pick the date and click “New DPR”.'}</td></tr>
                ) : reports.map((r) => (
                  <tr key={r.id}>
                    <td style={{ whiteSpace: 'nowrap' }}><NoLink title="Open" onClick={() => void open(r, 'edit')}>{r.report_no || 'Open'}</NoLink></td>
                    <td style={{ whiteSpace: 'nowrap' }}>{dmy(r.report_date)}</td>
                    <td>{r.day_no ?? '-'}</td>
                    <td><StatusChip status={r.status} />{r.status === 'returned' && r.return_reason ? <div style={{ fontSize: '0.75rem', color: '#b91c1c', maxWidth: 220 }}>{r.return_reason}</div> : null}</td>
                    <td>{r.submitted_by_name || r.created_by_name || '-'}</td>
                    <td>{r.status === 'approved' ? `${r.approved_by_name}${r.approved_at ? `, ${dateTimeOf(new Date(r.approved_at))}` : ''}` : '-'}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <button className="icon-button" type="button" title="Print / PDF" disabled={busy} onClick={() => void open(r, 'print')}><Printer size={16} /></button>
                      <button className="icon-button" type="button" title="Edit" disabled={busy} onClick={() => void open(r, 'edit')}><Pencil size={16} /></button>
                      {r.status !== 'approved' || index.me.is_admin ? <button className="icon-button" type="button" title="Delete" onClick={() => void remove(r)}><Trash2 size={16} /></button> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>}
        </section>
      ) : null}
    </div>
  )
}

// ---------------------------------------------------------------- project

function ProjectForm({ project, staff, isAdmin, onClose }: {
  project: PmcProject | null; staff: PmcIndex['staff']; isAdmin: boolean; onClose: (saved: PmcProject | null) => void
}) {
  const [f, setF] = useState<PmcProjectInput>(() => project ? { ...project } : {
    short_name: '', project: '', client_name: '', pmc_name: 'Namotech Consultancy & Research Centre Pvt. Ltd.', start_date: '',
    site_hours: '9:00 AM – 6:00 PM, 7 days a week', agreement_ref: '', project_manager_id: null, site_engineer_ids: [], senior_pm_id: null,
    client_rep: '', work_packages: [], is_active: true,
  })
  const [packages, setPackages] = useState(() => (project?.work_packages ?? WORK_PACKAGES).join('\n'))
  const [saving, setSaving] = useState(false)
  const set = <K extends keyof PmcProjectInput>(k: K, v: PmcProjectInput[K]) => setF((x) => ({ ...x, [k]: v }))

  const save = async () => {
    if (!f.short_name.trim() || !f.project.trim()) { window.alert('Write the short name and the project.'); return }
    setSaving(true)
    try {
      const saved = await pmcApi.saveProject({ ...f, work_packages: packages.split('\n').map((x) => x.trim()).filter(Boolean) }, project?.id)
      showSaved('Project saved')
      onClose(saved)
    } catch (e) {
      window.alert((e as Error).message || 'Could not save the project')
    } finally {
      setSaving(false)
    }
  }
  const remove = async () => {
    if (!project || !window.confirm(`Delete the project ${project.short_name}?`)) return
    try { await pmcApi.deleteProject(project.id); onClose({ ...project, id: 0 }) } catch (e) { window.alert((e as Error).message) }
  }
  const back = useFormBack(() => true, () => onClose(null))
  const person = (k: 'project_manager_id' | 'senior_pm_id', text: string) => (
    <label><span style={label}>{text}</span>
      <select className="input" value={f[k] ?? ''} onChange={(e) => set(k, e.target.value ? Number(e.target.value) : null)}>
        <option value="">-</option>
        {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
    </label>
  )
  const text = (k: 'short_name' | 'client_name' | 'pmc_name' | 'site_hours' | 'agreement_ref' | 'client_rep', l: string, ph = '') => (
    <label><span style={label}>{l}</span><input className="input" value={f[k]} placeholder={ph} onChange={(e) => set(k, e.target.value)} /></label>
  )

  return (
    <div style={{ ...page, maxWidth: 900 }} className="pmc-page" data-m-nofab="">
      <style>{PMC_CSS}</style>
      <button type="button" className="ghost-button" onClick={back}><ArrowLeft size={16} /> Back</button>
      <div style={{ ...card, marginTop: 10 }}>
        <h3 style={head}>{project ? 'Edit project' : 'New PMC project'}</h3>
        <div style={{ display: 'grid', gap: 10 }}>
          <div style={grid(240)}>
            {text('short_name', 'Short name (top of the DPR) *', 'Kalyani Resources LLP, Sojat')}
            <label><span style={label}>Start date (Day 1)</span><input type="date" className="input" value={f.start_date} onChange={(e) => set('start_date', e.target.value)} /></label>
          </div>
          <label><span style={label}>Project (name and site address) *</span>
            <textarea className="input" rows={2} value={f.project} onChange={(e) => set('project', e.target.value)} /></label>
          <div style={grid(240)}>
            {text('client_name', 'Client')}
            {text('pmc_name', 'PMC')}
            {text('client_rep', 'Client representative')}
            {text('site_hours', 'Site hours')}
            {text('agreement_ref', 'Agreement clause (in “How to fill”)', 'PMC Agreement Cl. 7.1–7.2')}
          </div>
          <div style={grid(220)}>
            {person('project_manager_id', 'Project Manager (checks the DPRs)')}
            {person('senior_pm_id', 'Senior Project Manager')}
          </div>
          <div><span style={label}>Site Engineers (prepare the DPRs; users with the job role PMC)</span>
            <UserMultiSelect users={staff.filter((s) => s.pmc || f.site_engineer_ids.includes(s.id))} value={f.site_engineer_ids} onChange={(ids) => set('site_engineer_ids', ids)}
              placeholder="Choose one or more" ariaLabel="Site Engineers" />
            {staff.some((s) => s.pmc) ? null : <span style={{ ...label, color: '#b45309', marginTop: 4 }}>No user has the job role PMC yet. An admin sets it in Manage Users.</span>}
          </div>
          <label><span style={label}>Work packages, one per line (the list to pick from in the DPR; a new one typed in a DPR is added here)</span>
            <textarea className="input" rows={8} value={packages} onChange={(e) => setPackages(e.target.value)} /></label>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input type="checkbox" checked={f.is_active} onChange={(e) => set('is_active', e.target.checked)} /> Active (uncheck when the project is over)
          </label>
        </div>
        <div className="pmc-foot" style={{ justifyContent: 'flex-start', marginTop: 14 }}>
          <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void save()}><Save size={16} /> {saving ? 'Saving…' : 'Save project'}</button>
          {project && isAdmin ? <button type="button" data-m-icon="no" className="btn btn-secondary" onClick={() => void remove()}><Trash2 size={16} /> Delete</button> : null}
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- report

function Photo({ file, reportId }: { file: string; reportId: number | null }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    let url = ''
    let live = true
    photoBlob(file, reportId).then((b) => { if (live) { url = URL.createObjectURL(b); setSrc(url) } }).catch(() => undefined)
    return () => { live = false; if (url) URL.revokeObjectURL(url) }
  }, [file, reportId])
  return src ? <img src={src} alt="" style={{ width: '100%', height: 150, objectFit: 'cover', borderRadius: 6, display: 'block' }} /> : <div style={{ height: 150, background: '#f1f5f9', borderRadius: 6 }} />
}

function ReportEditor({ project, staff, me, initial, date, previous, onClose, onSaved }: {
  project: PmcProject; staff: PmcIndex['staff']; me: PmcIndex['me']; initial: PmcReport | null; date: string; previous: PmcReportRow | null; onClose: () => void; onSaved: () => void
}) {
  const [report, setReport] = useState<PmcReport | null>(initial)
  const [reportDate, setReportDate] = useState(date)
  const [d, setD] = useState<PmcData>(() => (initial ? normalizeData(initial.data, project) : emptyData(project)))
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState<number | null>(null)
  const id = report?.id ?? null
  const status = report?.status ?? 'draft'
  const checker = canCheck(me, project)
  const locked = status === 'approved' && !checker
  const [phone] = useMobileLayout()
  const back = useFormBack(() => !dirty || window.confirm('Leave without saving your changes?'), onClose)
  // Phone: the empty material lines wait behind "Another material"
  const [materialsOpen, setMaterialsOpen] = useState(1)
  const materialsShown = phone ? Math.max(materialsOpen, d.materials.findLastIndex((m) => Object.values(m).some(Boolean)) + 1) : d.materials.length
  const addMaterial = () => {
    setMaterialsOpen(materialsShown + 1)
    if (materialsShown >= d.materials.length) up((x) => ({ ...x, materials: [...x.materials, emptyMaterial()] }))
  }

  const up = (fn: (x: PmcData) => PmcData) => { setD((x) => fn(structuredClone(x))); setDirty(true) }
  const setRow = <K extends keyof PmcData>(k: K, i: number, patch: Partial<PmcData[K] extends Array<infer R> ? R : never>) =>
    up((x) => { (x[k] as unknown[])[i] = { ...(x[k] as object[])[i], ...patch }; return x })

  const save = async (quiet = false): Promise<PmcReport | null> => {
    if (status === 'approved' && !window.confirm('This DPR is approved. Saving a change puts it back to draft, and it must be checked again. Go on?')) return null
    setSaving(true)
    try {
      const body = { project_id: project.id, report_date: reportDate, data: d }
      const saved = id ? await pmcApi.update(id, body) : await pmcApi.create(body)
      setReport(saved)
      setDirty(false)
      onSaved()
      if (!quiet) showSaved('DPR saved')
      return saved
    } catch (e) {
      window.alert((e as Error).message || 'Could not save the DPR')
      return null
    } finally {
      setSaving(false)
    }
  }

  const act = async (what: 'submit' | 'approve' | 'back') => {
    let current = report
    if (what === 'submit' && (dirty || !current)) current = await save(true)
    if (!current) return
    if (what === 'approve' && dirty) { window.alert('Save your changes first.'); return }
    let reason = ''
    if (what === 'back') {
      reason = (window.prompt('What should the Site Engineer change?') ?? '').trim()
      if (!reason) return
    }
    setSaving(true)
    try {
      const r = what === 'submit' ? await pmcApi.submit(current.id) : what === 'approve' ? await pmcApi.approve(current.id) : await pmcApi.sendBack(current.id, reason)
      setReport(r)
      showSaved(what === 'submit' ? (project.project_manager ? `Sent to ${project.project_manager} for checking` : 'Sent for checking') : what === 'approve' ? 'DPR approved' : 'Sent back')
    } catch (e) {
      window.alert((e as Error).message || 'Could not do that')
    } finally {
      setSaving(false)
    }
  }

  const print = async () => {
    const target = window.open('', '_blank')
    const base = report ?? { report_no: '', status: 'draft' as const, submitted_by_name: '', created_by_name: '', submitted_at: null, approved_by_name: '', approved_at: null }
    await openPmcPrint(printInput(project, { ...base, report_date: reportDate, data: d }), id, target)
  }

  const copyLast = async () => {
    if (!previous) return
    try {
      const last = normalizeData((await pmcApi.get(previous.id)).data, project)
      up((x) => ({ ...x, manpower: last.manpower, machinery: last.machinery, team: x.team.map((t) => ({ ...t, name: t.name || last.team.find((l) => l.position === t.position)?.name || '' })) }))
      showSaved(`Manpower and machinery copied from ${previous.report_no}`)
    } catch (e) {
      window.alert((e as Error).message)
    }
  }

  const addPhoto = async (slot: number, file: File | undefined) => {
    if (!file) return
    setUploading(slot)
    try {
      const name = await pmcApi.upload(await stampPhoto(file), id)
      setRow('photos', slot, { file: name })
    } catch (e) {
      window.alert((e as Error).message || 'Could not upload the photo')
    } finally {
      setUploading(null)
    }
  }

  const day = dayNo(project.start_date, reportDate)
  // Site Engineers of the day: ticked in the list (job role PMC), one attendance line each, between the two managers
  const engineers = d.team.filter((t) => t.position === SITE_ENGINEER)
  const engineerUsers = staff.filter((s) => s.pmc || engineers.some((t) => t.name === s.name))
  const pickEngineers = (ids: number[]) => up((x) => {
    const names = engineerUsers.filter((s) => ids.includes(s.id)).map((s) => s.name)
    const known = new Set(engineerUsers.map((s) => s.name))
    const kept = x.team.filter((t) => t.position === SITE_ENGINEER && (names.includes(t.name) || (t.name !== '' && !known.has(t.name))))
    const added = names.filter((n) => !kept.some((t) => t.name === n)).map((n) => teamRow(SITE_ENGINEER, n))
    return { ...x, team: [...x.team.filter((t) => t.position === PROJECT_MANAGER), ...kept, ...added, ...x.team.filter((t) => t.position === SENIOR_PM)] }
  })
  // Packages typed in this DPR can be picked again on its other lines once saved
  const packages = [...new Set([...project.work_packages, ...(report ? normalizeData(report.data, project).work : []).map((w) => w.package).filter(Boolean)])]
  const removeWork = (i: number) => {
    if (!isBlankWork(d.work[i]) && !window.confirm(`Delete line ${i + 1}${d.work[i].package ? ` (${d.work[i].package})` : ''}?`)) return
    up((x) => { const work = x.work.filter((_, j) => j !== i); return { ...x, work: work.length ? work : [emptyWork()] } })
  }
  const photosIn = d.photos.filter((p) => p.file).length
  /** Print, send / check and Save: at the top (not on a phone) and at the foot of the form */
  const actions = (
    <>
        <button type="button" data-m-icon="no" className="btn" style={tone.print} onClick={() => void print()}><Printer size={16} /> Print / PDF</button>
        {status === 'draft' || status === 'returned' ? <button type="button" data-m-icon="no" className="btn" style={tone.send} disabled={saving} onClick={() => void act('submit')}><Send size={16} /> Send for checking</button> : null}
        {status === 'submitted' && checker ? <>
          <button type="button" className="btn btn-primary" style={{ background: '#047857' }} disabled={saving} onClick={() => void act('approve')}><Check size={16} /> Approve</button>
          <button type="button" data-m-icon="no" className="btn" style={tone.back} disabled={saving} onClick={() => void act('back')}><Undo2 size={16} /> Send back</button>
        </> : null}
        {!locked ? <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void save()}><Save size={16} /> {saving ? 'Saving…' : 'Save'}</button> : null}
    </>
  )

  return (
    <div style={page} className="pmc-ed">
      <style>{PMC_CSS}</style>
      <div className="pmc-top" style={{ position: 'sticky', top: 0, zIndex: 3, ...card, padding: '10px 14px', boxShadow: '0 2px 8px rgba(15,23,42,.06)' }}>
        <div className="pmc-back"><button type="button" className="ghost-button" onClick={back}><ArrowLeft size={16} /> Back</button></div>
        <div className="pmc-title" style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'center' }}>
          <b style={{ color: '#0b2a63', whiteSpace: 'nowrap' }}>{report?.report_no || 'New DPR'} · {dmy(reportDate)}{day !== null ? ` · Day ${day}` : ''}</b>
          <StatusChip status={status} />
        </div>
        <div className="pmc-acts" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>{actions}</div>
      </div>
      {status === 'returned' && report?.return_reason ? <p style={{ ...card, borderColor: '#fecaca', background: '#fef2f2', color: '#b91c1c' }}><b>Sent back:</b> {report.return_reason}</p> : null}
      {status === 'submitted' && !checker ? <p style={{ ...card, background: '#fffbeb', borderColor: '#fde68a' }}>Waiting for {project.project_manager || 'an admin'} to check it.</p> : null}
      {status === 'approved' ? <p style={{ ...card, background: '#ecfdf5', borderColor: '#a7f3d0' }}>Approved by {report?.approved_by_name}{report?.approved_at ? `, ${dateTimeOf(new Date(report.approved_at))}` : ''}. {checker ? 'A change you save puts it back to draft.' : 'Only the Project Manager can change it now.'}</p> : null}

      <fieldset disabled={locked} style={{ border: 0, padding: 0, margin: 0 }}>
        <div style={card}>
          <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', alignItems: 'flex-start' }}>
            <label className="pmc-date" style={{ width: 180 }}><span style={label}>Date</span><input type="date" className="input" value={reportDate} max={todayIso()} onChange={(e) => { setReportDate(e.target.value); setDirty(true) }} /></label>
            <div className="pmc-wx"><span style={label}>Weather</span>
              <Pick multi options={WEATHER.map((w) => ({ v: w, l: w }))} value={d.weather} onChange={(v) => up((x) => ({ ...x, weather: v as string[] }))} />
            </div>
          </div>
        </div>

        <div style={card}>
          <h3 style={head}>1 · PMC team attendance{project.site_hours ? <span style={hint}>Site hours {project.site_hours}</span> : null}</h3>
          <div style={{ maxWidth: 560, marginBottom: 12 }}><span style={label}>Site Engineers today</span>
            <UserMultiSelect users={engineerUsers} value={engineerUsers.filter((s) => engineers.some((t) => t.name === s.name)).map((s) => s.id)} onChange={pickEngineers}
              disabled={locked} placeholder="Choose one or more" ariaLabel="Site Engineers today" />
          </div>
          <div className="pmc-grid pmc-team hd"><span className="l">Position</span><span>Name</span><span>Attendance</span><span>In</span><span>Out</span><span>Substitute / Remarks</span></div>
          {d.team.map((t, i) => (
            <div key={t.position === SITE_ENGINEER ? `${t.position} ${i}` : t.position} className="pmc-grid pmc-team">
              <span className="pk">{t.position}</span>
              {t.position === SITE_ENGINEER ? (
                <span className="pk cellx"><span style={{ flex: 1 }}>{t.name}</span>
                  <button type="button" className="x" title="Remove" aria-label={`Remove ${t.name}`} onClick={() => up((x) => ({ ...x, team: x.team.filter((_, j) => j !== i) }))}><X size={14} /></button></span>
              ) : <input className="input" placeholder="Name" aria-label={`${t.position} name`} value={t.name} onChange={(e) => setRow('team', i, { name: e.target.value })} />}
              <Pick options={t.position !== SENIOR_PM ? [{ v: 'present', l: 'Present' }, { v: 'absent', l: 'Absent' }, { v: 'leave', l: 'Leave' }] : [{ v: 'visited', l: 'Visited today' }, { v: 'no_visit', l: 'No visit' }]}
                value={t.status} onChange={(v) => setRow('team', i, { status: v as string })} />
              <TimeWheel pickOnly value={t.in} ariaLabel={`${t.position} in`} placeholder="In" onChange={(v) => setRow('team', i, { in: v })} />
              <TimeWheel pickOnly value={t.out} ariaLabel={`${t.position} out`} placeholder="Out" onChange={(v) => setRow('team', i, { out: v })} />
              <input className="input wide" placeholder="Substitute / Remarks" aria-label="Substitute / Remarks" value={t.remarks} onChange={(e) => setRow('team', i, { remarks: e.target.value })} />
            </div>
          ))}
        </div>

        <div style={card}>
          <h3 style={head}>2 · Work done today<span style={hint}>Pick the work package, or Other / Custom to type a new one; it is kept for next time.</span></h3>
          <div className="pmc-grid pmc-work hd"><span>#</span><span className="l">Work package</span><span>Activity done today</span><span>Location / Grid</span><span>Qty</span><span>Unit</span><span>Status</span></div>
          {d.work.map((w, i) => (
            <div key={i} className="pmc-grid pmc-work">
              <span className="no">{i + 1}</span>
              <span className="pk cellx">
                <ComboInput value={w.package} options={packages} other="Other / Custom" otherPlaceholder="Type the work package" placeholder="Pick or type" ariaLabel={`Work package ${i + 1}`} style={{ flex: 1, minWidth: 0 }} onChange={(v) => setRow('work', i, { package: v })} />
                <button type="button" className="x" title="Delete line" aria-label={`Delete line ${i + 1}`} onClick={() => removeWork(i)}><Trash2 size={15} /></button>
              </span>
              <input className="input wide" placeholder="Activity done today" value={w.activity} onChange={(e) => setRow('work', i, { activity: e.target.value })} />
              <input className="input loc" placeholder="Location / Grid" value={w.location} onChange={(e) => setRow('work', i, { location: e.target.value })} />
              <input className="input" placeholder="Qty" inputMode="decimal" value={w.qty} onChange={(e) => setRow('work', i, { qty: e.target.value })} />
              <input className="input" placeholder="Unit" value={w.unit} onChange={(e) => setRow('work', i, { unit: e.target.value })} />
              <span className="st"><Pick options={[{ v: 'on_time', l: 'On time' }, { v: 'delayed', l: 'Delayed' }]} value={w.status} onChange={(v) => setRow('work', i, { status: v as 'on_time' })} /></span>
            </div>
          ))}
          <button type="button" className="ghost-button pmc-addline" style={addLine} onClick={() => up((x) => ({ ...x, work: [...x.work, emptyWork()] }))}><Plus size={14} /> Add work</button>
        </div>

        <div style={card}>
          <h3 style={head}>3 · Manpower & machinery on site<span style={hint}>Numbers; totals are added up</span>
            {!id && previous ? <button type="button" className="ghost-button" style={{ marginLeft: 8 }} onClick={() => void copyLast()}>Copy from {previous.report_no}</button> : null}</h3>
          <div className="pmc-two">
            <div className="pmc-box">
              <table className="pmc-tbl" data-m-keep="">
                <thead><tr><th>Category</th><th className="n">Civil</th><th className="n">PEB</th><th className="n">Others</th><th className="n">Total</th></tr></thead>
                <tbody>
                  {d.manpower.map((m, i) => (
                    <tr key={m.cat}><td>{MAN_CATEGORIES[i]}</td>
                      {(['civil', 'peb', 'others'] as const).map((k) => <td key={k} className="n"><input className="input" inputMode="numeric" aria-label={`${m.cat} ${k}`} value={m[k]} onChange={(e) => setRow('manpower', i, { [k]: e.target.value })} /></td>)}
                      <td className="n"><b>{total([m.civil, m.peb, m.others])}</b></td></tr>
                  ))}
                  <tr className="tot"><td>TOTAL</td>{(['civil', 'peb', 'others'] as const).map((k) => <td key={k} className="n">{total(d.manpower.map((m) => m[k]))}</td>)}<td className="n">{total(d.manpower.flatMap((m) => [m.civil, m.peb, m.others]))}</td></tr>
                </tbody>
              </table>
            </div>
            <div className="pmc-box">
              <table className="pmc-tbl" data-m-keep="">
                <thead><tr><th>Machinery</th><th className="n">Nos.</th><th className="n">Hours</th></tr></thead>
                <tbody>
                  {d.machinery.map((m, i) => (
                    <tr key={m.name}><td>{m.name}</td>
                      <td className="n"><input className="input" inputMode="numeric" aria-label={`${m.name} nos`} value={m.nos} onChange={(e) => setRow('machinery', i, { nos: e.target.value })} /></td>
                      <td className="n"><input className="input" inputMode="decimal" aria-label={`${m.name} hours`} value={m.hours} onChange={(e) => setRow('machinery', i, { hours: e.target.value })} /></td></tr>
                  ))}
                  <tr className="tot"><td>TOTAL</td><td className="n">{total(d.machinery.map((m) => m.nos))}</td><td className="n">{total(d.machinery.map((m) => m.hours))}</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div style={card}>
          <h3 style={head}>4 · Materials received today<span style={hint}>Check challan, quantity and quality on arrival</span></h3>
          <div className="pmc-grid pmc-mat hd"><span className="l">Material</span><span>Challan No.</span><span>Qty</span><span>Unit</span><span>Supplied by</span><span>Condition</span></div>
          {d.materials.slice(0, materialsShown).map((m, i) => (
            <div key={i} className="pmc-grid pmc-mat">
              <span className="wide cellx">
                <input className="input" placeholder="Material" value={m.material} onChange={(e) => setRow('materials', i, { material: e.target.value })} />
                {d.materials.length > 4 ? <button type="button" className="x" title="Remove line" onClick={() => up((x) => ({ ...x, materials: x.materials.filter((_, j) => j !== i) }))}><X size={14} /></button> : null}
              </span>
              <input className="input chal" placeholder="Challan No." value={m.challan} onChange={(e) => setRow('materials', i, { challan: e.target.value })} />
              <input className="input" placeholder="Qty" inputMode="decimal" value={m.qty} onChange={(e) => setRow('materials', i, { qty: e.target.value })} />
              <input className="input" placeholder="Unit" value={m.unit} onChange={(e) => setRow('materials', i, { unit: e.target.value })} />
              <span className="seg2"><Pick options={[{ v: 'client', l: 'Client' }, { v: 'contractor', l: 'Contractor' }]} value={m.by} onChange={(v) => setRow('materials', i, { by: v as 'client' })} /></span>
              <span className="seg2"><Pick options={[{ v: 'ok', l: 'OK' }, { v: 'rejected', l: 'Rejected' }]} value={m.cond} onChange={(v) => setRow('materials', i, { cond: v as 'ok' })} /></span>
            </div>
          ))}
          <button type="button" className="ghost-button pmc-addline" style={addLine} onClick={addMaterial}><Plus size={14} /> Another material</button>
        </div>

        <div style={card}>
          <h3 style={head}>5 · Site photographs<span style={hint}>At least 4. The date and time are written on each photo. {photosIn} added.</span></h3>
          <div className="pmc-photos">
            {d.photos.map((p, i) => (
              <div key={i} style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: 8 }}>
                <b style={{ fontSize: '0.82rem' }}>Photo {i + 1}</b>
                <div style={{ margin: '6px 0' }}>
                  {p.file ? <Photo file={p.file} reportId={id} /> : (
                    <div className="pmc-nophoto">
                      {uploading === i ? 'Uploading…' : <>
                        <label className="btn btn-secondary" style={{ cursor: 'pointer' }}><Camera size={15} /> Camera
                          <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => { void addPhoto(i, e.target.files?.[0]); e.target.value = '' }} /></label>
                        <label className="btn btn-secondary" style={{ cursor: 'pointer' }}><ImagePlus size={15} /> File
                          <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { void addPhoto(i, e.target.files?.[0]); e.target.value = '' }} /></label>
                      </>}
                    </div>
                  )}
                </div>
                <input className="input" style={{ ...cell, marginBottom: 4 }} placeholder="Location" value={p.location} onChange={(e) => setRow('photos', i, { location: e.target.value })} />
                <input className="input" style={cell} placeholder="Activity" value={p.activity} onChange={(e) => setRow('photos', i, { activity: e.target.value })} />
                {p.file ? <button type="button" data-m-icon="no" className="ghost-button" style={{ marginTop: 4 }} onClick={() => setRow('photos', i, { file: '' })}><Trash2 size={14} /> Remove photo</button>
                  : i >= 4 ? <button type="button" data-m-icon="no" className="ghost-button" style={{ marginTop: 4 }} onClick={() => up((x) => ({ ...x, photos: x.photos.filter((_, j) => j !== i) }))}><X size={14} /> Remove</button> : null}
              </div>
            ))}
          </div>
          <button type="button" className="ghost-button pmc-addline" style={addLine} onClick={() => up((x) => ({ ...x, photos: [...x.photos, emptyPhoto()] }))}><Plus size={14} /> Another photo</button>
        </div>
      </fieldset>
      <div className="pmc-end" style={{ ...card, padding: '14px', textAlign: 'center' }}>
        {dirty ? <div style={{ fontSize: '0.82rem', color: '#b45309', marginBottom: 8 }}>Changes not saved yet</div> : null}
        <div className="pmc-foot">{actions}</div>
      </div>
    </div>
  )
}
