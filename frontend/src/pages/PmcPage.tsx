import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Camera, Check, ImagePlus, Pencil, Plus, Printer, Save, Send, Trash2, Undo2, X } from 'lucide-react'
import {
  IMPACTS, MAN_CATEGORIES, QUALITY_ITEMS, STATUS_LABEL, WEATHER, dayNo, dmy, emptyData, emptyIssue, emptyMaterial, emptyPhoto, emptyPlan,
  normalizeData, otherWork, photoBlob, pmcApi, stampPhoto, todayIso, total,
  type CheckRow, type PmcData, type PmcIndex, type PmcProject, type PmcProjectInput, type PmcReport, type PmcReportRow, type Tri,
} from '../lib/pmc'
import { openPmcPrint } from '../lib/pmcPrint'
import { NoLink } from '../components/NoLink'
import { TimeWheel } from '../components/TimeWheel'
import { dateTimeOf } from '../lib/time'
import { showSaved } from '../lib/toast'

/** Opened from a bell notice: the report to show */
export const OPEN_PMC_KEY = 'open_pmc_report'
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

/** Joined buttons that work like tick boxes; one or several can be on */
function Pick<T extends string>({ options, value, onChange, multi }: {
  options: Array<{ v: T; l: string }>; value: T | T[]; onChange: (v: T | T[]) => void; multi?: boolean
}) {
  const on = (v: T) => (Array.isArray(value) ? value.includes(v) : value === v)
  return (
    <div className="pmc-seg" role="group">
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
.pmc-tbl{width:100%;border-collapse:collapse;font-size:.88rem}
.pmc-tbl th{text-align:center;font-weight:600;color:#64748b;font-size:.76rem;padding:9px 10px;background:#f8fafc;border-bottom:1px solid #e2e8f0;white-space:nowrap}
.pmc-tbl td{padding:8px 10px;border-bottom:1px solid #f1f5f9;vertical-align:middle}
.pmc-tbl tr:last-child td{border-bottom:0}
.pmc-top{display:grid;grid-template-columns:1fr auto 1fr;gap:10px;align-items:center}
.pmc-tbl{table-layout:fixed}
.pmc-tbl th:first-child{text-align:left}
.pmc-tbl .n{width:84px;text-align:center;padding-left:4px;padding-right:4px}
.pmc-tbl .n .input{text-align:center;padding:6px 4px}
.pmc-tbl tr.tot td{background:#f8fafc;font-weight:700;border-top:1px solid #e2e8f0}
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
.pmc-grid .cellx .x{flex:none;border:0;background:none;color:#94a3b8;cursor:pointer;padding:2px;border-radius:4px;display:inline-flex}
.pmc-grid .cellx .x:hover{color:#dc2626;background:#fef2f2}
@media (max-width:1000px){
  .pmc-two{grid-template-columns:1fr}
  .pmc-top{grid-template-columns:auto 1fr}.pmc-top>div:last-child{grid-column:1/-1;justify-content:center}
  .pmc-grid.hd{display:none}
  .pmc-grid{padding:10px 0}
  .pmc-work{grid-template-columns:26px 1fr 1fr 70px 70px}
  .pmc-work .pk,.pmc-work .wide,.pmc-work .st{grid-column:2/-1}
  .pmc-mat{grid-template-columns:1fr 1fr 70px 70px}
  .pmc-mat .wide{grid-column:1/-1}.pmc-mat .seg2{grid-column:span 2}
  .pmc-team{grid-template-columns:1fr 1fr}
  .pmc-team .pk,.pmc-team .wide{grid-column:1/-1}
}
`
const TRI: Array<{ v: Exclude<Tri, ''>; l: string }> = [{ v: 'yes', l: 'Yes' }, { v: 'no', l: 'No' }, { v: 'na', l: 'NA' }]

function StatusChip({ status }: { status: PmcReportRow['status'] }) {
  const s = STATUS_LABEL[status] ?? STATUS_LABEL.draft
  return <span style={{ padding: '2px 8px', borderRadius: 999, fontSize: '0.78rem', fontWeight: 600, color: s.color, background: s.background, whiteSpace: 'nowrap' }}>{s.label}</span>
}

const printInput = (project: PmcProject, r: Pick<PmcReport, 'report_no' | 'report_date' | 'status' | 'submitted_by_name' | 'created_by_name' | 'submitted_at' | 'approved_by_name' | 'approved_at' | 'data'>) => ({
  project, report_no: r.report_no, report_date: r.report_date, status: r.status, data: r.data,
  prepared_by: r.submitted_by_name || r.created_by_name, prepared_at: r.submitted_at,
  checked_by: r.status === 'approved' ? r.approved_by_name : '', checked_at: r.status === 'approved' ? r.approved_at : null,
})

const canCheck = (me: PmcIndex['me'], project: PmcProject) => me.is_admin || project.project_manager_id === me.id

/** PMC (below Tenders): projects and their Daily Progress Reports (format NCS/PMC/F-01), checked by the Project Manager */
export function PmcPage() {
  const [index, setIndex] = useState<PmcIndex | null>(null)
  const [error, setError] = useState('')
  const [projectId, setProjectId] = useState<number>(() => Number(localStorage.getItem(PROJECT_KEY)) || 0)
  const [reports, setReports] = useState<PmcReportRow[]>([])
  const [loadedFor, setLoadedFor] = useState(0)
  const [editingProject, setEditingProject] = useState<PmcProject | 'new' | null>(null)
  const [editing, setEditing] = useState<{ report: PmcReport | null; date: string; key: number } | null>(null)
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

  // Opened from a bell notice
  useEffect(() => {
    if (!index) return
    const id = Number(sessionStorage.getItem(OPEN_PMC_KEY))
    sessionStorage.removeItem(OPEN_PMC_KEY)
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
      <ReportEditor key={editing.key} project={project} me={index.me} initial={editing.report} date={editing.date}
        previous={reports.find((r) => r.report_date < editing.date) ?? null}
        onClose={() => { setEditing(null); void loadReports(project.id) }} />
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
    <div style={page}>
      <section className="surface" style={{ marginBottom: 14 }}>
        <div className="surface-heading" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div><p className="section-label">Project Management Consultancy</p><h2>PMC projects</h2></div>
          <div style={{ display: 'flex', gap: 8, marginLeft: 'auto' }}>
            {project && mayCheck ? <button type="button" className="btn btn-secondary" onClick={() => setEditingProject(project)}><Pencil size={15} /> Edit project</button> : null}
            <button type="button" className="btn btn-primary" onClick={() => setEditingProject('new')}><Plus size={16} /> New project</button>
          </div>
        </div>
        {index.projects.length === 0 ? <p className="empty-state">No projects yet. Click “New project”.</p> : (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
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
        {project ? (
          <div style={{ marginTop: 14, fontSize: '0.88rem', color: '#334155', display: 'grid', gap: 4, padding: '12px 14px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8 }}>
            <div><b>Project:</b> {project.project}</div>
            <div><b>Client:</b> {project.client_name || '-'} &nbsp;·&nbsp; <b>Client representative:</b> {project.client_rep || '-'}</div>
            <div><b>Project Manager:</b> {project.project_manager || <span style={{ color: '#b45309' }}>not set (an admin checks the DPRs)</span>} &nbsp;·&nbsp; <b>Site Engineer:</b> {project.site_engineer || '-'} &nbsp;·&nbsp; <b>Senior PM:</b> {project.senior_pm || '-'}</div>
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
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <input type="date" className="input" style={{ width: 160 }} value={newDate} max={todayIso()} onChange={(e) => setNewDate(e.target.value)} aria-label="Date of the new DPR" />
              <button type="button" className="btn btn-primary" disabled={busy || !newDate || !project.is_active} onClick={startNew}><Plus size={16} /> New DPR</button>
            </div>
          </div>
          {error ? <p style={{ color: '#b91c1c' }}>{error}</p> : null}
          <div style={{ overflowX: 'auto' }}>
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
          </div>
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
    site_hours: '9:00 AM – 6:00 PM, 7 days a week', agreement_ref: '', project_manager_id: null, site_engineer_id: null, senior_pm_id: null,
    client_rep: '', work_packages: [], is_active: true,
  })
  const [packages, setPackages] = useState(() => (project?.work_packages ?? []).join('\n'))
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
  const person = (k: 'project_manager_id' | 'site_engineer_id' | 'senior_pm_id', text: string) => (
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
    <div style={{ ...page, maxWidth: 900 }}>
      <button type="button" className="ghost-button" onClick={() => onClose(null)}><ArrowLeft size={16} /> Back</button>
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
            {text('client_rep', 'Client representative (Received by)')}
            {text('site_hours', 'Site hours')}
            {text('agreement_ref', 'Agreement clause (in “How to fill”)', 'PMC Agreement Cl. 7.1–7.2')}
          </div>
          <div style={grid(220)}>
            {person('project_manager_id', 'Project Manager (checks the DPRs)')}
            {person('site_engineer_id', 'Site Engineer (prepares the DPRs)')}
            {person('senior_pm_id', 'Senior Project Manager')}
          </div>
          <label><span style={label}>Work packages, one per line (section 2 of the DPR; an “Other” line is added)</span>
            <textarea className="input" rows={8} value={packages} onChange={(e) => setPackages(e.target.value)} /></label>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input type="checkbox" checked={f.is_active} onChange={(e) => set('is_active', e.target.checked)} /> Active (uncheck when the project is over)
          </label>
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
          <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void save()}><Save size={16} /> {saving ? 'Saving…' : 'Save project'}</button>
          {project && isAdmin ? <button type="button" className="btn btn-secondary" onClick={() => void remove()}><Trash2 size={16} /> Delete</button> : null}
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

function ReportEditor({ project, me, initial, date, previous, onClose }: {
  project: PmcProject; me: PmcIndex['me']; initial: PmcReport | null; date: string; previous: PmcReportRow | null; onClose: () => void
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
      up((x) => ({ ...x, manpower: last.manpower, machinery: last.machinery, team: x.team.map((t, i) => ({ ...t, name: t.name || last.team[i]?.name || '' })) }))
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
  const photosIn = d.photos.filter((p) => p.file).length
  const checks = (k: 'quality' | 'safety', rows: CheckRow[]) => rows.map((q, i) => (
    <div key={q.item} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', padding: '5px 0', borderBottom: '1px solid #f1f5f9' }}>
      <span style={{ flex: '1 1 220px', fontSize: '0.88rem' }}>{q.item}</span>
      {k === 'quality' && QUALITY_ITEMS[i]?.extra ? (
        <input style={{ ...cell, width: 90 }} className="input" placeholder={QUALITY_ITEMS[i].extra} value={q.extra} onChange={(e) => setRow(k, i, { extra: e.target.value })} />
      ) : null}
      <Pick options={TRI} value={q.status} onChange={(v) => setRow(k, i, { status: v as Tri })} />
    </div>
  ))

  /** Print, send / check and Save: at the top and again at the foot of the form */
  const actions = (
    <>
        <button type="button" className="btn" style={tone.print} onClick={() => void print()}><Printer size={16} /> Print / PDF</button>
        {status === 'draft' || status === 'returned' ? <button type="button" className="btn" style={tone.send} disabled={saving} onClick={() => void act('submit')}><Send size={16} /> Send for checking</button> : null}
        {status === 'submitted' && checker ? <>
          <button type="button" className="btn btn-primary" style={{ background: '#047857' }} disabled={saving} onClick={() => void act('approve')}><Check size={16} /> Approve</button>
          <button type="button" className="btn" style={tone.back} disabled={saving} onClick={() => void act('back')}><Undo2 size={16} /> Send back</button>
        </> : null}
        {!locked ? <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void save()}><Save size={16} /> {saving ? 'Saving…' : 'Save'}</button> : null}
    </>
  )

  return (
    <div style={page} className="pmc-ed">
      <style>{PMC_CSS}</style>
      <div className="pmc-top" style={{ position: 'sticky', top: 0, zIndex: 3, ...card, padding: '10px 14px', boxShadow: '0 2px 8px rgba(15,23,42,.06)' }}>
        <div><button type="button" className="ghost-button" onClick={() => { if (!dirty || window.confirm('Leave without saving your changes?')) onClose() }}><ArrowLeft size={16} /> Back</button></div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'center' }}>
          <b style={{ color: '#0b2a63', whiteSpace: 'nowrap' }}>{report?.report_no || 'New DPR'} · {dmy(reportDate)}{day !== null ? ` · Day ${day}` : ''}</b>
          <StatusChip status={status} />
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>{actions}</div>
      </div>
      {status === 'returned' && report?.return_reason ? <p style={{ ...card, borderColor: '#fecaca', background: '#fef2f2', color: '#b91c1c' }}><b>Sent back:</b> {report.return_reason}</p> : null}
      {status === 'submitted' && !checker ? <p style={{ ...card, background: '#fffbeb', borderColor: '#fde68a' }}>Waiting for {project.project_manager || 'an admin'} to check it.</p> : null}
      {status === 'approved' ? <p style={{ ...card, background: '#ecfdf5', borderColor: '#a7f3d0' }}>Approved by {report?.approved_by_name}{report?.approved_at ? `, ${dateTimeOf(new Date(report.approved_at))}` : ''}. {checker ? 'A change you save puts it back to draft.' : 'Only the Project Manager can change it now.'}</p> : null}

      <fieldset disabled={locked} style={{ border: 0, padding: 0, margin: 0 }}>
        <div style={card}>
          <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', alignItems: 'flex-start' }}>
            <label style={{ width: 180 }}><span style={label}>Date</span><input type="date" className="input" value={reportDate} max={todayIso()} onChange={(e) => { setReportDate(e.target.value); setDirty(true) }} /></label>
            <div><span style={label}>Weather</span>
              <Pick multi options={WEATHER.map((w) => ({ v: w, l: w }))} value={d.weather} onChange={(v) => up((x) => ({ ...x, weather: v as string[] }))} />
            </div>
            <div><span style={label}>Work stopped?</span>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                <Pick options={[{ v: 'no', l: 'No' }, { v: 'yes', l: 'Yes' }]} value={d.stopped} onChange={(v) => up((x) => ({ ...x, stopped: v as PmcData['stopped'] }))} />
                {d.stopped === 'yes' ? <input className="input" style={{ ...cell, width: 80 }} placeholder="hrs" value={d.stopped_hours} onChange={(e) => up((x) => ({ ...x, stopped_hours: e.target.value }))} /> : null}
              </div>
            </div>
          </div>
        </div>

        <div style={card}>
          <h3 style={head}>1 · PMC team attendance{project.site_hours ? <span style={hint}>Site hours {project.site_hours}</span> : null}</h3>
          <div className="pmc-grid pmc-team hd"><span className="l">Position</span><span>Name</span><span>Attendance</span><span>In</span><span>Out</span><span>Substitute / Remarks</span></div>
          {d.team.map((t, i) => (
            <div key={t.position} className="pmc-grid pmc-team">
              <span className="pk">{t.position}</span>
              <input className="input" placeholder="Name" aria-label={`${t.position} name`} value={t.name} onChange={(e) => setRow('team', i, { name: e.target.value })} />
              <Pick options={i < 2 ? [{ v: 'present', l: 'Present' }, { v: 'absent', l: 'Absent' }, { v: 'leave', l: 'Leave' }] : [{ v: 'visited', l: 'Visited today' }, { v: 'no_visit', l: 'No visit' }]}
                value={t.status} onChange={(v) => setRow('team', i, { status: v as string })} />
              <TimeWheel value={t.in} ariaLabel={`${t.position} in`} placeholder="In" onChange={(v) => setRow('team', i, { in: v })} />
              <TimeWheel value={t.out} ariaLabel={`${t.position} out`} placeholder="Out" onChange={(v) => setRow('team', i, { out: v })} />
              <input className="input wide" placeholder="Substitute / Remarks" aria-label="Substitute / Remarks" value={t.remarks} onChange={(e) => setRow('team', i, { remarks: e.target.value })} />
            </div>
          ))}
        </div>

        <div style={card}>
          <h3 style={head}>2 · Work done today<span style={hint}>What was done, where and how much. Leave unused rows blank.</span></h3>
          <div className="pmc-grid pmc-work hd"><span>#</span><span className="l">Work package</span><span>Activity done today</span><span>Location / Grid</span><span>Qty</span><span>Unit</span><span>Status</span></div>
          {d.work.map((w, i) => (
            <div key={i} className="pmc-grid pmc-work">
              <span className="no">{i + 1}</span>
              {w.other ? (
                <span className="pk cellx">
                  <input className="input" placeholder="Other: work package" value={w.package} onChange={(e) => setRow('work', i, { package: e.target.value })} />
                  {d.work.filter((x) => x.other).length > 1 ? <button type="button" className="x" title="Remove line" onClick={() => up((x) => ({ ...x, work: x.work.filter((_, j) => j !== i) }))}><X size={14} /></button> : null}
                </span>
              ) : <span className="pk">{w.package}</span>}
              <input className="input wide" placeholder="Activity done today" value={w.activity} onChange={(e) => setRow('work', i, { activity: e.target.value })} />
              <input className="input" placeholder="Location / Grid" value={w.location} onChange={(e) => setRow('work', i, { location: e.target.value })} />
              <input className="input" placeholder="Qty" inputMode="decimal" value={w.qty} onChange={(e) => setRow('work', i, { qty: e.target.value })} />
              <input className="input" placeholder="Unit" value={w.unit} onChange={(e) => setRow('work', i, { unit: e.target.value })} />
              <span className="st"><Pick options={[{ v: 'on_time', l: 'On time' }, { v: 'delayed', l: 'Delayed' }]} value={w.status} onChange={(v) => setRow('work', i, { status: v as 'on_time' })} /></span>
            </div>
          ))}
          <button type="button" className="ghost-button" style={addLine} onClick={() => up((x) => ({ ...x, work: [...x.work, otherWork()] }))}><Plus size={14} /> Another “Other” line</button>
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
          {d.materials.map((m, i) => (
            <div key={i} className="pmc-grid pmc-mat">
              <span className="wide cellx">
                <input className="input" placeholder="Material" value={m.material} onChange={(e) => setRow('materials', i, { material: e.target.value })} />
                {d.materials.length > 4 ? <button type="button" className="x" title="Remove line" onClick={() => up((x) => ({ ...x, materials: x.materials.filter((_, j) => j !== i) }))}><X size={14} /></button> : null}
              </span>
              <input className="input" placeholder="Challan No." value={m.challan} onChange={(e) => setRow('materials', i, { challan: e.target.value })} />
              <input className="input" placeholder="Qty" inputMode="decimal" value={m.qty} onChange={(e) => setRow('materials', i, { qty: e.target.value })} />
              <input className="input" placeholder="Unit" value={m.unit} onChange={(e) => setRow('materials', i, { unit: e.target.value })} />
              <span className="seg2"><Pick options={[{ v: 'client', l: 'Client' }, { v: 'contractor', l: 'Contractor' }]} value={m.by} onChange={(v) => setRow('materials', i, { by: v as 'client' })} /></span>
              <span className="seg2"><Pick options={[{ v: 'ok', l: 'OK' }, { v: 'rejected', l: 'Rejected' }]} value={m.cond} onChange={(v) => setRow('materials', i, { cond: v as 'ok' })} /></span>
            </div>
          ))}
          <button type="button" className="ghost-button" style={addLine} onClick={() => up((x) => ({ ...x, materials: [...x.materials, emptyMaterial()] }))}><Plus size={14} /> Another material</button>
        </div>

        <div style={card}>
          <h3 style={head}>5 · Quality & safety check<span style={hint}>One answer per line</span></h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 18 }}>
            <div><b style={{ fontSize: '0.88rem' }}>Quality</b>{checks('quality', d.quality)}
              <input className="input" style={{ ...cell, marginTop: 6 }} placeholder="Remarks" value={d.quality_remarks} onChange={(e) => up((x) => ({ ...x, quality_remarks: e.target.value }))} /></div>
            <div><b style={{ fontSize: '0.88rem' }}>Safety</b>{checks('safety', d.safety)}
              <input className="input" style={{ ...cell, marginTop: 6 }} placeholder="Remarks" value={d.safety_remarks} onChange={(e) => up((x) => ({ ...x, safety_remarks: e.target.value }))} /></div>
          </div>
        </div>

        <div style={card}>
          <h3 style={head}>6 · Issues, hold-ups & decisions needed<span style={hint}>Drawings, material, labour, weather, Client approvals</span></h3>
          {d.issues.map((x, i) => (
            <div key={i} style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', padding: '6px 0', borderBottom: '1px solid #f1f5f9' }}>
              <b style={{ fontSize: '0.85rem' }}>{i + 1}.</b>
              <input className="input" style={{ ...cell, flex: '3 1 240px' }} placeholder="Issue / hold-up" value={x.issue} onChange={(e) => setRow('issues', i, { issue: e.target.value })} />
              <Pick multi options={IMPACTS.map((m) => ({ v: m, l: m }))} value={x.impact} onChange={(v) => setRow('issues', i, { impact: v as string[] })} />
              <input className="input" style={{ ...cell, flex: '1 1 110px' }} placeholder="Action by" value={x.by} onChange={(e) => setRow('issues', i, { by: e.target.value })} />
              <input className="input" style={{ ...cell, flex: '1 1 110px' }} placeholder="Needed by" value={x.needed} onChange={(e) => setRow('issues', i, { needed: e.target.value })} />
            </div>
          ))}
          <button type="button" className="ghost-button" style={addLine} onClick={() => up((x) => ({ ...x, issues: [...x.issues, emptyIssue()] }))}><Plus size={14} /> Another issue</button>
        </div>

        <div style={card}>
          <h3 style={head}>7 · Plan for tomorrow</h3>
          {d.plan.map((x, i) => (
            <div key={i} style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', padding: '6px 0', borderBottom: '1px solid #f1f5f9' }}>
              <b style={{ fontSize: '0.85rem' }}>{i + 1}.</b>
              <input className="input" style={{ ...cell, flex: '3 1 240px' }} placeholder="Planned activity" value={x.activity} onChange={(e) => setRow('plan', i, { activity: e.target.value })} />
              <input className="input" style={{ ...cell, flex: '1 1 110px' }} placeholder="Location" value={x.location} onChange={(e) => setRow('plan', i, { location: e.target.value })} />
              <input className="input" style={{ ...cell, flex: '1 1 120px' }} placeholder="Contractor" value={x.contractor} onChange={(e) => setRow('plan', i, { contractor: e.target.value })} />
              <span style={{ fontSize: '0.8rem', color: '#475569' }}>Inspection?</span>
              <Pick options={[{ v: 'yes', l: 'Yes' }, { v: 'no', l: 'No' }]} value={x.insp} onChange={(v) => setRow('plan', i, { insp: v as 'yes' })} />
            </div>
          ))}
          <button type="button" className="ghost-button" style={addLine} onClick={() => up((x) => ({ ...x, plan: [...x.plan, emptyPlan()] }))}><Plus size={14} /> Another activity</button>
        </div>

        <div style={card}>
          <h3 style={head}>8 · Site photographs<span style={hint}>At least 4. The date and time are written on each photo. {photosIn} added.</span></h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 12 }}>
            {d.photos.map((p, i) => (
              <div key={i} style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: 8 }}>
                <b style={{ fontSize: '0.82rem' }}>Photo {i + 1}</b>
                <div style={{ margin: '6px 0' }}>
                  {p.file ? <Photo file={p.file} reportId={id} /> : (
                    <div style={{ height: 150, borderRadius: 6, background: '#f8fafc', border: '1px dashed #cbd5e1', display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'center' }}>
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
                {p.file ? <button type="button" className="ghost-button" style={{ marginTop: 4 }} onClick={() => setRow('photos', i, { file: '' })}><Trash2 size={14} /> Remove photo</button>
                  : i >= 4 ? <button type="button" className="ghost-button" style={{ marginTop: 4 }} onClick={() => up((x) => ({ ...x, photos: x.photos.filter((_, j) => j !== i) }))}><X size={14} /> Remove</button> : null}
              </div>
            ))}
          </div>
          <button type="button" className="ghost-button" style={addLine} onClick={() => up((x) => ({ ...x, photos: [...x.photos, emptyPhoto()] }))}><Plus size={14} /> Another photo</button>
        </div>
      </fieldset>
      <div style={{ ...card, padding: '14px', textAlign: 'center' }}>
        {dirty ? <div style={{ fontSize: '0.82rem', color: '#b45309', marginBottom: 8 }}>Changes not saved yet</div> : null}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>{actions}</div>
      </div>
    </div>
  )
}
