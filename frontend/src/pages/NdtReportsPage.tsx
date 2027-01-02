import { ReadMore } from '../components/ReadMore'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFormDraft } from '../components/FormDraft'
import { useAddressedRecord } from '../lib/useRecordAddress'
import { ArrowDown, ArrowLeft, ArrowUp, BookOpen, Eye, FileDown, ImagePlus, Pencil, Plus, Printer, Save, Search, Trash2, X } from 'lucide-react'
import {
  CARB_RESULTS, QUALITIES, RH_DIRECTIONS, UPV_DIRECTIONS, autoConclusion, autoInference, autoRecommendation, dmy, emptyBlock, emptyCarb, emptyHcp,
  emptyReport, emptyRh, emptyUpv, estimateAmount, estimateTotal, hcpAutoRemark, ndtApi, pictureBlob, rhAverage, rupees, shrinkImage, upvAutoQuality, upvCorrected,
  type NdtBlock, type NdtData, type NdtKind, type NdtLibraryChapter, type NdtPicture, type NdtReportInput, type NdtReportRow,
} from '../lib/ndt'
import { autoIntroduction } from '../lib/ndtDocument'
import { openNdtReportPrint } from '../lib/ndtPrint'
import { useAuth } from '../lib/auth'
import { NoLink } from '../components/NoLink'
import { dateTimeOf } from '../lib/time'
import { showSaved } from '../lib/toast'
import { DateInput } from '../components/DateInput'

const card: React.CSSProperties = { background: '#fff', border: '1px solid rgba(0,0,0,0.09)', borderRadius: 8, padding: 16, marginBottom: 14 }
const area: React.CSSProperties = { width: '100%', fontFamily: 'inherit', resize: 'vertical' }
const cellInput: React.CSSProperties = { width: '100%', minWidth: 0, padding: '4px 6px', fontSize: '0.85rem' }
const hint: React.CSSProperties = { fontWeight: 400, fontSize: '0.8rem', color: '#64748b' }
const linkBtn: React.CSSProperties = { border: 0, background: 'none', padding: 0, color: '#2563eb', fontSize: '0.78rem', cursor: 'pointer' }

const KINDS: Array<{ kind: NdtKind; label: string; hint: string }> = [
  { kind: 'short', label: 'Short NDT report', hint: 'Rebound Hammer + UPV results, inference, conclusion, recommendation and site pictures' },
  { kind: 'audit', label: 'Structural audit', hint: 'Visual inspection, NDT by block, carbonation / half-cell, repair chapters, site plan and estimate' },
]

const fmtUpdated = (iso: string | null) => {
  if (!iso) return '-'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '-' : dateTimeOf(d)
}

let editorKey = 0

/** Pasted Excel cells (tabs and lines) → rows of cells; a single value gives null */
const pastedGrid = (text: string): string[][] | null => {
  if (!/[\t\n]/.test(text.trim())) return null
  return text.replace(/\r/g, '').replace(/\n$/, '').split('\n').map((line) => line.split('\t').map((x) => x.trim()))
}

/** Business → NDT Report: short NDT reports and structural audits, printed on the letterhead or made as a Word file */
export function NdtReportsPage() {
  const [list, setList] = useState<NdtReportRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<{ id: number | null; form: NdtReportInput; key: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const [choosing, setChoosing] = useState(false)

  const reload = () => ndtApi.list()
    .then((data) => { setList(data); setError('') })
    .catch((e: Error) => setError(e.message || 'Could not load the reports'))
    .finally(() => setLoading(false))
  useEffect(() => { void reload() }, [])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return list
    return list.filter((r) => [r.report_no, r.client_name, r.site_location, r.structure_details, r.work_order].join(' ').toLowerCase().includes(q))
  }, [list, search])

  const startNew = async (kind: NdtKind) => {
    setChoosing(false)
    setBusy(true)
    const form = emptyReport(kind)
    try { form.report_no = await ndtApi.nextNumber() } catch { form.report_no = '' }
    setBusy(false)
    setEditing({ id: null, form, key: ++editorKey })
  }

  const open = async (row: NdtReportRow, then: 'edit' | 'print' | 'word') => {
    // The print tab is opened during the click, so pop-up blockers allow it
    const target = then === 'print' ? window.open('', '_blank') : null
    setBusy(true)
    try {
      const { id, kind, report_no, report_date, client_id, client_name, site_location, structure_details, work_order, data } = await ndtApi.get(row.id)
      const form: NdtReportInput = { kind, report_no, report_date, client_id, client_name, site_location, structure_details, work_order, data }
      if (then === 'edit') setEditing({ id, form, key: ++editorKey })
      else if (then === 'print') await openNdtReportPrint(form, id, target)
      else await (await import('../lib/ndtDocx')).downloadNdtDocx(form, id)
    } catch (e) {
      target?.close()
      window.alert((e as Error).message || 'Could not open the report')
    } finally {
      setBusy(false)
    }
  }

  // An open report has its own address: /ndt_reports/NCS-NDT-2026-014 (by its report number)
  const showInAddress = useAddressedRecord('ndt_reports', 'ndt',
    (found) => void open({ id: found.id } as NdtReportRow, 'edit'),
    () => { setEditing(null); setLoading(true); void reload() })
  const edit = (r: NdtReportRow) => { void open(r, 'edit'); showInAddress(r.report_no || null) }

  const remove = async (r: NdtReportRow) => {
    if (!window.confirm(`Delete report ${r.report_no || ''} and its photos? This cannot be undone.`)) return
    try {
      await ndtApi.remove(r.id)
      setList((items) => items.filter((x) => x.id !== r.id))
    } catch (e) {
      window.alert((e as Error).message || 'Could not delete the report')
    }
  }

  if (editing) {
    return <ReportEditor key={editing.key} id={editing.id} initial={editing.form} onClose={() => { setEditing(null); showInAddress(null); setLoading(true); void reload() }} />
  }

  return (
    <div>
      <div className="list-toolbar">
        <div className="list-toolbar__start">
        <div style={{ position: 'relative', flex: '1 1 280px' }}>
          <Search size={16} style={{ position: 'absolute', left: 10, top: 11, color: '#82909a' }} />
          <input className="input" style={{ paddingLeft: 32 }} placeholder="Search report no., client, site, structure..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>
        <div className="list-toolbar__end">
          <span className="sync-pill">{filtered.length} {filtered.length === 1 ? 'record' : 'records'}</span>
          <button type="button" className="btn btn-primary" disabled={busy} aria-expanded={choosing} onClick={() => setChoosing((c) => !c)}><Plus size={16} /> New report</button>
        </div>
      </div>
      <section className="surface">
        <div className="surface-heading">
          <div><p className="section-label">Business</p><h2>NDT Reports ({filtered.length})</h2></div>
        </div>
        {choosing ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10, margin: '0 0 14px' }} role="group" aria-label="Choose the kind of report">
            {KINDS.map((k) => (
              <button key={k.kind} type="button" disabled={busy} onClick={() => void startNew(k.kind)}
                style={{ textAlign: 'left', border: '1px solid #cbd5e1', borderRadius: 10, padding: '12px 14px', background: '#fff', cursor: 'pointer' }}>
                <b style={{ display: 'block', marginBottom: 4 }}>{k.label}</b>
                <span style={{ fontSize: '0.8rem', color: '#64748b' }}>{k.hint}</span>
              </button>
            ))}
          </div>
        ) : null}
        {error ? <p style={{ color: '#b91c1c', margin: '0 0 12px' }}>{error} <button type="button" className="ghost-button" onClick={() => { setLoading(true); void reload() }}>Retry</button></p> : null}
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table" style={{ minWidth: 900 }}>
            <thead><tr><th>Report No.</th><th>Date</th><th>Kind</th><th>Client / Authority</th><th>Site</th><th>Last updated</th><th>Actions</th></tr></thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={7} className="empty-state">{loading ? 'Loading reports…' : list.length === 0 ? 'No reports yet. Click “New report” to make the first one.' : 'No reports match your search.'}</td></tr>
              ) : filtered.map((r) => (
                <tr key={r.id}>
                  <td style={{ whiteSpace: 'nowrap' }}><NoLink title="Open report" onClick={() => edit(r)}>{r.report_no || 'Open'}</NoLink></td>
                  <td style={{ whiteSpace: 'nowrap' }}>{dmy(r.report_date ?? '') || '-'}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{r.kind === 'audit' ? 'Structural audit' : 'Short NDT'}</td>
                  <td style={{ whiteSpace: 'normal', maxWidth: 260 }}><ReadMore text={r.client_name} title="Client / Authority" /></td>
                  <td style={{ whiteSpace: 'normal', maxWidth: 300, fontSize: '0.85rem', color: '#475569' }}><ReadMore text={r.site_location} title="Site" /></td>
                  <td style={{ whiteSpace: 'nowrap', fontSize: '0.8rem', color: '#64748b' }}>{fmtUpdated(r.updated_at)}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <button className="icon-button" type="button" title="Print / PDF" disabled={busy} onClick={() => void open(r, 'print')}><Printer size={16} /></button>
                    <button className="icon-button" type="button" title="Edit" disabled={busy} onClick={() => edit(r)}><Pencil size={16} /></button>
                    <button className="icon-button" type="button" title="Word file (.docx)" disabled={busy} onClick={() => void open(r, 'word')}><FileDown size={16} /></button>
                    <button className="icon-button" type="button" title="Delete" onClick={() => void remove(r)}><Trash2 size={16} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

// ---------------------------------------------------------------- editor

function ReportEditor({ id, initial, onClose }: { id: number | null; initial: NdtReportInput; onClose: () => void }) {
  const [form, setForm] = useState<NdtReportInput>(initial)
  const [savedJson] = useState(() => (id ? JSON.stringify(initial) : ''))
  const [saving, setSaving] = useState(false)
  const [making, setMaking] = useState(false)
  const dirty = JSON.stringify(form) !== savedJson
  // What is typed is kept on this device until it is saved (closing the app or Back keeps it)
  const draft = useFormDraft(`ndt:${id ?? 'new'}`, form, setForm)
  const audit = form.kind === 'audit'
  const d = form.data
  const set = <K extends keyof NdtReportInput>(key: K, value: NdtReportInput[K]) => setForm((f) => ({ ...f, [key]: value }))
  const setData = <K extends keyof NdtData>(key: K, value: NdtData[K]) => setForm((f) => ({ ...f, data: { ...f.data, [key]: value } }))
  const setBlock = (i: number, fn: (b: NdtBlock) => NdtBlock) => setForm((f) => ({ ...f, data: { ...f.data, blocks: f.data.blocks.map((b, n) => (n === i ? fn(b) : b)) } }))

  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault() }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const save = async () => {
    setSaving(true)
    try {
      if (id) await ndtApi.update(id, form)
      else await ndtApi.create(form)
      draft.clear()
      showSaved('Saved report')
      onClose()
    } catch (e) {
      window.alert((e as Error).message || 'Could not save the report')
    } finally {
      setSaving(false)
    }
  }

  const close = () => {
    if (dirty && !window.confirm('You have unsaved changes. Leave without saving?')) return
    onClose()
  }

  const word = async () => {
    setMaking(true)
    try { await (await import('../lib/ndtDocx')).downloadNdtDocx(form, id) } catch (e) { window.alert((e as Error).message || 'Could not make the Word file') } finally { setMaking(false) }
  }

  const tests: Array<[keyof NdtData['tests'], string]> = [['rh', 'Rebound Hammer'], ['upv', 'Ultrasonic Pulse Velocity'], ['carb', 'Carbonation'], ['hcp', 'Half-Cell Potential']]

  return (
    <div style={{ maxWidth: 1400, margin: '0 auto' }}>
      {draft.banner}
      <div style={{ position: 'sticky', top: 'var(--topbar-height, 72px)', zIndex: 5, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '10px 0 14px', background: 'var(--color-bg, #f4f5f7)' }}>
        <button type="button" onClick={close} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, border: 0, background: 'none', padding: 0, color: '#475569', fontWeight: 600, cursor: 'pointer' }}>
          <ArrowLeft size={16} /> Back <span style={{ fontWeight: 400, color: '#64748b' }}>· {audit ? 'Structural audit' : 'Short NDT report'}</span> {dirty ? <span style={{ fontSize: '0.75rem', color: '#b45309' }}>● Unsaved</span> : null}
        </button>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-outline" onClick={() => void openNdtReportPrint(form, id, window.open('', '_blank'))} title="Open the report on the letterhead in a new tab to print or save as PDF"><Eye size={16} /> Print / PDF</button>
          <button type="button" className="btn btn-outline" disabled={making} onClick={() => void word()}><FileDown size={16} /> {making ? 'Making…' : 'Word'}</button>
          <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void save()}><Save size={16} /> {saving ? 'Saving…' : 'Save'}</button>
        </div>
      </div>

      <div style={card}>
        <h3 style={{ margin: '0 0 10px', fontSize: '1rem' }}>Project details</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
          <label><span>Report No.</span><input className="input" placeholder="NCS/NDT/2026/001" value={form.report_no} onChange={(e) => set('report_no', e.target.value)} /></label>
          <label><span>Date</span><DateInput value={form.report_date} onChange={(v) => set('report_date', v)} /></label>
          <label><span>Work order <span style={hint}>(optional)</span></span><input className="input" value={form.work_order} onChange={(e) => set('work_order', e.target.value)} /></label>
        </div>
        <ClientPicker form={form} setForm={setForm} />
        <label style={{ display: 'block', marginTop: 12 }}><span>Site Location</span>
          <textarea className="input" rows={2} value={form.site_location} onChange={(e) => set('site_location', e.target.value)} style={area} />
        </label>
        <label style={{ display: 'block', marginTop: 12 }}><span>Structure Details</span>
          <input className="input" placeholder="e.g. G+2 RCC framed building" value={form.structure_details} onChange={(e) => set('structure_details', e.target.value)} />
        </label>
      </div>

      <div style={card}>
        <h3 style={{ margin: '0 0 10px', fontSize: '1rem' }}>Tests and grade</h3>
        <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'center' }}>
          {tests.filter(([k]) => audit || k === 'rh' || k === 'upv' || d.tests[k]).map(([k, label]) => (
            <label key={k} style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
              <input type="checkbox" checked={d.tests[k]} onChange={(e) => setData('tests', { ...d.tests, [k]: e.target.checked })} /> {label}
            </label>
          ))}
          <label style={{ display: 'inline-flex', gap: 8, alignItems: 'center', marginLeft: 'auto' }}>
            <span>Concrete grade (for UPV quality)</span>
            <select className="input" style={{ width: 'auto' }} value={d.grade} onChange={(e) => setData('grade', e.target.value === 'gt25' ? 'gt25' : 'le25')}>
              <option value="le25">M25 and below (Good from 3.50)</option>
              <option value="gt25">Above M25 (Good from 3.75)</option>
            </select>
          </label>
        </div>
      </div>

      {audit ? (
        <div style={card}>
          <h3 style={{ margin: '0 0 10px', fontSize: '1rem' }}>Introduction and visual inspection</h3>
          <AutoText label="1.1 Introduction" value={d.introduction} auto={autoIntroduction(form)} onChange={(v) => setData('introduction', v)} rows={4} />
          <label style={{ display: 'block', marginTop: 12 }}><span>Observations at site <span style={hint}>(printed as 1.4.4 when written; the standard visual inspection text is printed anyway)</span></span>
            <textarea className="input" rows={5} value={d.visual} onChange={(e) => setData('visual', e.target.value)} style={area} placeholder="e.g. Cracks were observed in the beams of the first floor; spalling of cover concrete and exposed reinforcement in ……" />
          </label>
        </div>
      ) : null}

      {d.blocks.map((b, i) => (
        <BlockCard key={i} index={i} block={b} data={d} audit={audit} count={d.blocks.length}
          onChange={(fn) => setBlock(i, fn)}
          onRemove={() => { if (window.confirm(`Delete ${b.name || `block ${i + 1}`} and all its readings?`)) setData('blocks', d.blocks.filter((_, n) => n !== i)) }}
          onMove={(dir) => { const to = i + dir; if (to < 0 || to >= d.blocks.length) return; const next = [...d.blocks]; [next[i], next[to]] = [next[to], next[i]]; setData('blocks', next) }} />
      ))}
      <button type="button" className="btn btn-outline" style={{ marginBottom: 14 }}
        onClick={() => setData('blocks', [...d.blocks, { ...emptyBlock(audit ? `Block ${String.fromCharCode(65 + d.blocks.length)}` : ''), carb: d.tests.carb ? [emptyCarb()] : [], hcp: d.tests.hcp ? [emptyHcp()] : [] }])}>
        <Plus size={16} /> Add block
      </button>

      <div style={card}>
        <h3 style={{ margin: '0 0 4px', fontSize: '1rem' }}>Inference, conclusion and recommendation</h3>
        <p style={{ ...hint, margin: '0 0 10px' }}>Written from the results. Change the text to write your own; “Use automatic” goes back to the written one.</p>
        <AutoText label="Inference from the results" value={d.inference} auto={autoInference(d)} onChange={(v) => setData('inference', v)} rows={6} />
        <AutoText label="Conclusion" value={d.conclusion} auto={autoConclusion(d)} onChange={(v) => setData('conclusion', v)} rows={6} />
        <AutoText label="Recommendation" value={d.recommendation} auto={autoRecommendation(d)} onChange={(v) => setData('recommendation', v)} rows={4} />
      </div>

      {audit ? <ChapterPicker data={d} setData={setData} /> : null}

      <PictureCard title="Site & testing photographs" help="Printed two to a row with their captions." list={d.photos} reportId={id} onChange={(v) => setData('photos', v)} />
      {audit ? <PictureCard title="Annex A – Site plan" help="Location plan of the site and test locations, one to a page." list={d.site_plans} reportId={id} onChange={(v) => setData('site_plans', v)} /> : null}
      {audit ? <EstimateCard data={d} setData={setData} annex={d.site_plans.length ? 'B' : 'A'} /> : null}

      <div style={card}>
        <label><span>Signatory name <span style={hint}>(under “Authorized Signatory”)</span></span>
          <input className="input" value={d.signatory} onChange={(e) => setData('signatory', e.target.value)} />
        </label>
      </div>
    </div>
  )
}

/** A text box showing the automatic text until something else is typed */
function AutoText({ label, value, auto, onChange, rows }: { label: string; value: string; auto: string; onChange: (v: string) => void; rows: number }) {
  return (
    <label style={{ display: 'block', marginBottom: 12 }}>
      <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
        <span>{label} {value.trim() ? <span style={{ ...hint, color: '#b45309' }}>(your text)</span> : <span style={hint}>(automatic)</span>}</span>
        {value.trim() ? <button type="button" style={linkBtn} onClick={(e) => { e.preventDefault(); onChange('') }}>Use automatic</button> : null}
      </span>
      <textarea className="input" rows={rows} value={value.trim() ? value : auto} onChange={(e) => onChange(e.target.value === auto ? '' : e.target.value)} style={area} />
    </label>
  )
}

/** Client typed, or picked from Clients (fills the site from the client's address while it is empty) */
function ClientPicker({ form, setForm }: { form: NdtReportInput; setForm: React.Dispatch<React.SetStateAction<NdtReportInput>> }) {
  const [found, setFound] = useState<Array<{ id: number; name: string; address: string }>>([])
  const [focus, setFocus] = useState(false)
  const timer = useRef<number | undefined>(undefined)

  const type = (v: string) => {
    setForm((f) => ({ ...f, client_name: v, client_id: null }))
    window.clearTimeout(timer.current)
    if (v.trim().length < 2) { setFound([]); return }
    timer.current = window.setTimeout(() => { ndtApi.clients(v.trim()).then(setFound).catch(() => setFound([])) }, 350)
  }
  useEffect(() => () => window.clearTimeout(timer.current), [])

  return (
    <label style={{ display: 'block', marginTop: 12, position: 'relative' }}>
      <span>Client / Authority {form.client_id ? <span style={{ ...hint, color: '#15803d' }}>(from Clients)</span> : <span style={hint}>(type, or pick from Clients)</span>}</span>
      <input className="input" value={form.client_name} onChange={(e) => type(e.target.value)} onFocus={() => setFocus(true)} onBlur={() => window.setTimeout(() => setFocus(false), 200)} autoComplete="off" />
      {focus && found.length ? (
        <div style={{ position: 'absolute', left: 0, right: 0, top: '100%', zIndex: 20, background: '#fff', border: '1px solid #cbd5e1', borderRadius: 8, boxShadow: '0 6px 18px rgba(0,0,0,.12)', maxHeight: 260, overflowY: 'auto' }}>
          {found.map((c) => (
            <button key={c.id} type="button" onMouseDown={(e) => e.preventDefault()}
              onClick={() => { setForm((f) => ({ ...f, client_id: c.id, client_name: c.name, site_location: f.site_location.trim() ? f.site_location : c.address })); setFound([]) }}
              style={{ display: 'block', width: '100%', textAlign: 'left', border: 0, borderBottom: '1px solid #f1f5f9', background: '#fff', padding: '8px 10px', cursor: 'pointer' }}>
              <b style={{ fontSize: '0.88rem' }}>{c.name}</b>{c.address ? <span style={{ display: 'block', fontSize: '0.78rem', color: '#64748b' }}>{c.address}</span> : null}
            </button>
          ))}
        </div>
      ) : null}
    </label>
  )
}

// ---------------------------------------------------------------- results of one block

type Col<R> = { key: string; head: string; width?: number; get: (r: R) => string; put: (r: R, v: string) => R }

/** Rows of a test: inputs per column, Excel cells can be pasted into any cell (fills down and across) */
function GridTable<R>({ rows, cols, make, onChange, extra }: {
  rows: R[]; cols: Col<R>[]; make: () => R; onChange: (rows: R[]) => void
  extra?: Array<{ head: string; cell: (r: R, i: number) => React.ReactNode; width?: number }>
}) {
  const paste = (e: React.ClipboardEvent, ri: number, ci: number) => {
    const grid = pastedGrid(e.clipboardData.getData('text'))
    if (!grid) return
    e.preventDefault()
    const next = [...rows]
    grid.forEach((line, dr) => {
      const at = ri + dr
      let row = next[at] ?? make()
      line.forEach((v, dc) => { const col = cols[ci + dc]; if (col) row = col.put(row, v) })
      next[at] = row
    })
    onChange(next)
  }
  return (
    <div style={{ overflowX: 'auto' }}>
      <table className="data-table" style={{ minWidth: 640 }}>
        <thead><tr><th style={{ width: 36 }}>#</th>{cols.map((c) => <th key={c.key} style={c.width ? { width: c.width } : undefined}>{c.head}</th>)}{extra?.map((x) => <th key={x.head} style={x.width ? { width: x.width } : undefined}>{x.head}</th>)}<th style={{ width: 36 }} /></tr></thead>
        <tbody>
          {rows.map((r, ri) => (
            <tr key={ri}>
              <td style={{ color: '#64748b' }}>{ri + 1}</td>
              {cols.map((c, ci) => (
                <td key={c.key} style={{ padding: 3 }}>
                  <ColInput col={c} row={r} onPaste={(e) => paste(e, ri, ci)} onChange={(v) => onChange(rows.map((x, n) => (n === ri ? c.put(x, v) : x)))} />
                </td>
              ))}
              {extra?.map((x) => <td key={x.head} style={{ padding: 3 }}>{x.cell(r, ri)}</td>)}
              <td style={{ padding: 3 }}><button type="button" className="icon-button" title="Delete row" onClick={() => onChange(rows.filter((_, n) => n !== ri))}><X size={14} /></button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <button type="button" className="btn btn-outline" style={{ marginTop: 6, padding: '4px 10px', fontSize: '0.8rem' }} onClick={() => onChange([...rows, make()])}><Plus size={14} /> Add row</button>
    </div>
  )
}

const OPTIONS: Record<string, string[]> = { dir: RH_DIRECTIONS, udir: UPV_DIRECTIONS, result: CARB_RESULTS }
function ColInput<R>({ col, row, onChange, onPaste }: { col: Col<R>; row: R; onChange: (v: string) => void; onPaste: (e: React.ClipboardEvent) => void }) {
  const options = OPTIONS[col.key]
  if (options) {
    return <select className="input" style={cellInput} value={col.get(row)} onChange={(e) => onChange(e.target.value)} onPaste={onPaste}>{options.map((o) => <option key={o}>{o}</option>)}</select>
  }
  return <input className="input" style={cellInput} value={col.get(row)} onChange={(e) => onChange(e.target.value)} onPaste={onPaste} />
}

function BlockCard({ index, block: b, data, audit, count, onChange, onRemove, onMove }: {
  index: number; block: NdtBlock; data: NdtData; audit: boolean; count: number
  onChange: (fn: (b: NdtBlock) => NdtBlock) => void; onRemove: () => void; onMove: (dir: -1 | 1) => void
}) {
  const readingCols = [0, 1, 2, 3, 4, 5].map((n): Col<NdtBlock['rh'][number]> => ({
    key: `r${n}`, head: `R${n + 1}`, width: 58, get: (r) => r.r[n], put: (r, v) => ({ ...r, r: r.r.map((x, k) => (k === n ? v : x)) }),
  }))
  const section = (title: string, node: React.ReactNode) => (
    <div style={{ marginTop: 14 }}><b style={{ fontSize: '0.9rem' }}>{title}</b><div style={{ marginTop: 6 }}>{node}</div></div>
  )
  return (
    <div style={card}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <label style={{ flex: '1 1 260px' }}><span>Block / building name <span style={hint}>{count > 1 || audit ? '(printed above its tables)' : '(optional; for several blocks)'}</span></span>
          <input className="input" value={b.name} placeholder={audit ? 'Block A' : ''} onChange={(e) => onChange((x) => ({ ...x, name: e.target.value }))} />
        </label>
        {count > 1 ? (
          <div style={{ display: 'flex', gap: 4, alignSelf: 'flex-end' }}>
            <button type="button" className="icon-button" title="Move up" disabled={index === 0} onClick={() => onMove(-1)}><ArrowUp size={16} /></button>
            <button type="button" className="icon-button" title="Move down" disabled={index === count - 1} onClick={() => onMove(1)}><ArrowDown size={16} /></button>
            <button type="button" className="icon-button" title="Delete block" onClick={onRemove}><Trash2 size={16} /></button>
          </div>
        ) : null}
      </div>
      <p style={{ ...hint, margin: '6px 0 0' }}>Tip: copy cells from Excel and paste them into the first cell: they fill the rows and columns.</p>

      {data.tests.rh ? section('Rebound Hammer', (
        <GridTable rows={b.rh} make={emptyRh} onChange={(rh) => onChange((x) => ({ ...x, rh }))}
          cols={[
            { key: 'loc', head: 'Location', width: 200, get: (r) => r.loc, put: (r, v) => ({ ...r, loc: v }) },
            { key: 'dir', head: 'Direction', width: 150, get: (r) => r.dir, put: (r, v) => ({ ...r, dir: v }) },
            ...readingCols,
            { key: 'strength', head: 'Strength (N/mm²)', width: 110, get: (r) => r.strength, put: (r, v) => ({ ...r, strength: v }) },
            ...(audit ? [{ key: 'remark', head: 'Remark', width: 140, get: (r: NdtBlock['rh'][number]) => r.remark, put: (r: NdtBlock['rh'][number], v: string) => ({ ...r, remark: v }) }] : []),
          ]}
          extra={[{ head: 'Avg. RN', width: 70, cell: (r) => <span style={{ fontSize: '0.85rem' }}>{rhAverage(r) || '–'}</span> }]} />
      )) : null}

      {data.tests.upv ? section('Ultrasonic Pulse Velocity', (
        <GridTable rows={b.upv} make={emptyUpv} onChange={(upv) => onChange((x) => ({ ...x, upv }))}
          cols={[
            { key: 'loc', head: 'Location', width: 240, get: (r) => r.loc, put: (r, v) => ({ ...r, loc: v }) },
            { key: 'udir', head: 'Direction', width: 130, get: (r) => r.dir, put: (r, v) => ({ ...r, dir: (UPV_DIRECTIONS as string[]).includes(v) ? (v as typeof r.dir) : r.dir }) },
            { key: 'v', head: 'Velocity (km/s)', width: 110, get: (r) => r.v, put: (r, v) => ({ ...r, v }) },
          ]}
          extra={[{
            head: 'Quality', width: 190, cell: (r, i) => {
              const auto = upvAutoQuality(r, data.grade)
              const { value, corrected } = upvCorrected(r)
              return (
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <select className="input" style={{ ...cellInput, color: r.quality ? '#b45309' : undefined }} value={r.quality}
                    onChange={(e) => onChange((x) => ({ ...x, upv: x.upv.map((y, n) => (n === i ? { ...y, quality: e.target.value } : y)) }))}>
                    <option value="">Auto{auto ? `: ${auto}` : ''}</option>
                    {QUALITIES.map((q) => <option key={q}>{q}</option>)}
                  </select>
                  {corrected && value !== null ? <span title="Indirect reading above 3.0: +0.5 km/s" style={{ fontSize: '0.75rem', color: '#64748b', whiteSpace: 'nowrap' }}>{value.toFixed(2)}*</span> : null}
                </div>
              )
            },
          }]} />
      )) : null}

      {data.tests.carb ? section('Carbonation', (
        <GridTable rows={b.carb} make={emptyCarb} onChange={(carb) => onChange((x) => ({ ...x, carb }))}
          cols={[
            { key: 'member', head: 'Member', width: 240, get: (r) => r.member, put: (r, v) => ({ ...r, member: v }) },
            { key: 'result', head: 'Result', width: 200, get: (r) => r.result, put: (r, v) => ({ ...r, result: v }) },
            { key: 'depth', head: 'Depth (mm)', width: 90, get: (r) => r.depth, put: (r, v) => ({ ...r, depth: v }) },
            { key: 'remark', head: 'Remark', get: (r) => r.remark, put: (r, v) => ({ ...r, remark: v }) },
          ]} />
      )) : null}

      {data.tests.hcp ? section('Half-Cell Potential', (
        <GridTable rows={b.hcp} make={emptyHcp} onChange={(hcp) => onChange((x) => ({ ...x, hcp }))}
          cols={[
            { key: 'member', head: 'Member', width: 240, get: (r) => r.member, put: (r, v) => ({ ...r, member: v }) },
            { key: 'mv', head: 'Potential (mV)', width: 110, get: (r) => r.mv, put: (r, v) => ({ ...r, mv: v }) },
          ]}
          extra={[{
            head: 'Corrosion probability', cell: (r, i) => (
              <input className="input" style={{ ...cellInput, color: r.remark ? '#b45309' : undefined }} value={r.remark} placeholder={hcpAutoRemark(r) || 'Automatic from the potential'}
                onChange={(e) => onChange((x) => ({ ...x, hcp: x.hcp.map((y, n) => (n === i ? { ...y, remark: e.target.value } : y)) }))} />
            ),
          }]} />
      )) : null}
    </div>
  )
}

// ---------------------------------------------------------------- repair chapters

function ChapterPicker({ data, setData }: { data: NdtData; setData: <K extends keyof NdtData>(key: K, value: NdtData[K]) => void }) {
  const { user } = useAuth()
  const [library, setLibrary] = useState<NdtLibraryChapter[]>([])
  const [error, setError] = useState('')
  const [managing, setManaging] = useState(false)
  const load = () => ndtApi.chapters().then((x) => { setLibrary(x); setError('') }).catch((e: Error) => setError(e.message || 'Could not load the chapters'))
  useEffect(() => { void load() }, [])

  const groups = [...new Set(library.map((c) => c.group))]
  const ticked = (c: NdtLibraryChapter) => data.chapters.some((x) => x.title === c.title && x.group === c.group)
  /** Ticked chapters in library order; ones no longer in the library stay at the end */
  const toggle = (c: NdtLibraryChapter, on: boolean) => {
    const keep = data.chapters.filter((x) => !(x.title === c.title && x.group === c.group))
    const all = on ? [...keep, { title: c.title, group: c.group, body: c.body }] : keep
    const pos = (x: { title: string; group: string }) => {
      const i = library.findIndex((l) => l.title === x.title && l.group === x.group)
      return i < 0 ? 1e6 : i
    }
    setData('chapters', [...all].sort((a, b) => pos(a) - pos(b)))
  }
  const orphans = data.chapters.filter((x) => !library.some((l) => l.title === x.title && l.group === x.group))

  return (
    <div style={card}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
        <h3 style={{ margin: 0, fontSize: '1rem' }}>Repair & strengthening chapters <span style={hint}>({data.chapters.length} ticked)</span></h3>
        {user?.is_admin ? <button type="button" className="btn btn-outline" style={{ padding: '4px 10px', fontSize: '0.8rem' }} onClick={() => setManaging((m) => !m)}><BookOpen size={14} /> {managing ? 'Close library' : 'Edit library'}</button> : null}
      </div>
      <p style={{ ...hint, margin: '0 0 10px' }}>Ticked chapters print after the results, in their groups. The text is copied into this report when ticked; later library changes don’t change it.</p>
      {error ? <p style={{ color: '#b91c1c' }}>{error}</p> : null}
      {managing ? <ChapterLibrary library={library} reload={load} /> : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 14 }}>
          {groups.map((g) => (
            <div key={g}>
              <b style={{ fontSize: '0.88rem' }}>{g}</b>
              {library.filter((c) => c.group === g).map((c) => (
                <label key={c.id} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', margin: '6px 0', fontSize: '0.86rem', fontWeight: 400 }}>
                  <input type="checkbox" checked={ticked(c)} onChange={(e) => toggle(c, e.target.checked)} style={{ marginTop: 3 }} /> {c.title}
                </label>
              ))}
            </div>
          ))}
          {orphans.length ? (
            <div>
              <b style={{ fontSize: '0.88rem' }}>No longer in the library</b>
              {orphans.map((x) => (
                <label key={`${x.group}/${x.title}`} style={{ display: 'flex', gap: 8, margin: '6px 0', fontSize: '0.86rem', fontWeight: 400 }}>
                  <input type="checkbox" checked onChange={() => setData('chapters', data.chapters.filter((y) => y !== x))} /> {x.title}
                </label>
              ))}
            </div>
          ) : null}
        </div>
      )}
    </div>
  )
}

function ChapterLibrary({ library, reload }: { library: NdtLibraryChapter[]; reload: () => Promise<void> }) {
  const [edit, setEdit] = useState<{ id?: number; group: string; title: string; body: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const groups = [...new Set(library.map((c) => c.group))]

  const save = async () => {
    if (!edit || !edit.group.trim() || !edit.title.trim()) { window.alert('Give the chapter a group and a title.'); return }
    setSaving(true)
    try { await ndtApi.saveChapter(edit); await reload(); setEdit(null) } catch (e) { window.alert((e as Error).message || 'Could not save the chapter') } finally { setSaving(false) }
  }
  const remove = async (c: NdtLibraryChapter) => {
    if (!window.confirm(`Delete the chapter “${c.title}” from the library? Reports that already have it keep their copy.`)) return
    try { await ndtApi.deleteChapter(c.id); await reload() } catch (e) { window.alert((e as Error).message || 'Could not delete the chapter') }
  }

  if (edit) {
    return (
      <div style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 12, background: '#f8fafc' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(180px, 1fr) 3fr', gap: 10 }}>
          <label><span>Group</span><input className="input" list="ndt-groups" value={edit.group} onChange={(e) => setEdit({ ...edit, group: e.target.value })} /></label>
          <label><span>Title</span><input className="input" value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></label>
        </div>
        <datalist id="ndt-groups">{groups.map((g) => <option key={g} value={g} />)}</datalist>
        <label style={{ display: 'block', marginTop: 10 }}><span>Text <span style={hint}>(“## ” sub-heading, “### ” bold step, “- ” bullet; empty line between paragraphs)</span></span>
          <textarea className="input" rows={16} value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} style={{ ...area, fontFamily: 'ui-monospace, monospace', fontSize: '0.82rem' }} />
        </label>
        <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
          <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void save()}><Save size={16} /> {saving ? 'Saving…' : 'Save chapter'}</button>
          <button type="button" className="btn btn-outline" onClick={() => setEdit(null)}>Cancel</button>
        </div>
      </div>
    )
  }
  return (
    <div>
      <button type="button" className="btn btn-outline" style={{ marginBottom: 8 }} onClick={() => setEdit({ group: groups[0] ?? '', title: '', body: '' })}><Plus size={16} /> New chapter</button>
      <table className="data-table">
        <thead><tr><th>Group</th><th>Title</th><th style={{ width: 90 }} /></tr></thead>
        <tbody>
          {library.map((c) => (
            <tr key={c.id}>
              <td style={{ whiteSpace: 'nowrap' }}>{c.group}</td>
              <td>{c.title}</td>
              <td style={{ whiteSpace: 'nowrap' }}>
                <button type="button" className="icon-button" title="Edit" onClick={() => setEdit({ id: c.id, group: c.group, title: c.title, body: c.body })}><Pencil size={16} /></button>
                <button type="button" className="icon-button" title="Delete" onClick={() => void remove(c)}><Trash2 size={16} /></button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// ---------------------------------------------------------------- pictures and estimate

function Thumb({ file, reportId }: { file: string; reportId: number | null }) {
  const [url, setUrl] = useState('')
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true
    let made = ''
    pictureBlob(file, reportId).then((b) => { if (alive) { made = URL.createObjectURL(b); setUrl(made) } }).catch(() => { if (alive) setFailed(true) })
    return () => { alive = false; if (made) URL.revokeObjectURL(made) }
  }, [file, reportId])
  return (
    <div style={{ height: 150, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f1f5f9', borderRadius: 6, overflow: 'hidden' }}>
      {url ? <img src={url} alt="" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} /> : <span style={hint}>{failed ? 'Could not load' : 'Loading…'}</span>}
    </div>
  )
}

function PictureCard({ title, help, list, reportId, onChange }: { title: string; help: string; list: NdtPicture[]; reportId: number | null; onChange: (v: NdtPicture[]) => void }) {
  const [uploading, setUploading] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  // Uploads finish one by one; each adds to the latest list
  const latest = useRef(list)
  useEffect(() => { latest.current = list }, [list])

  const add = async (files: FileList | null) => {
    if (!files?.length) return
    const picked = [...files].filter((f) => /^image\/(jpeg|png|webp)$/.test(f.type))
    if (picked.length < files.length) window.alert('Only JPG, PNG or WebP pictures can be added.')
    setUploading(picked.length)
    for (const f of picked) {
      try {
        const file = await ndtApi.upload(await shrinkImage(f), reportId)
        latest.current = [...latest.current, { file, caption: f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/^(IMG|DSC|WA)\s*\d+.*$/i, '') }]
        onChange(latest.current)
      } catch (e) {
        window.alert(`${f.name}: ${(e as Error).message || 'Upload failed'}`)
      }
      setUploading((n) => n - 1)
    }
    if (input.current) input.current.value = ''
  }

  const move = (i: number, dir: -1 | 1) => {
    const to = i + dir
    if (to < 0 || to >= list.length) return
    const next = [...list]; [next[i], next[to]] = [next[to], next[i]]
    onChange(next)
  }

  return (
    <div style={card}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 4 }}>
        <h3 style={{ margin: 0, fontSize: '1rem' }}>{title} <span style={hint}>({list.length})</span></h3>
        <button type="button" className="btn btn-outline" disabled={uploading > 0} onClick={() => input.current?.click()}><ImagePlus size={16} /> {uploading ? `Uploading ${uploading}…` : 'Add pictures'}</button>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => void add(e.target.files)} />
      </div>
      <p style={{ ...hint, margin: '0 0 10px' }}>{help} Large photos are made smaller before upload.</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 12 }}>
        {list.map((x, i) => (
          <div key={x.file} style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: 8 }}>
            <Thumb file={x.file} reportId={reportId} />
            <input className="input" style={{ ...cellInput, marginTop: 6 }} placeholder="Caption" value={x.caption} onChange={(e) => onChange(list.map((y, n) => (n === i ? { ...y, caption: e.target.value } : y)))} />
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}>
              <span>
                <button type="button" className="icon-button" title="Move earlier" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={14} /></button>
                <button type="button" className="icon-button" title="Move later" disabled={i === list.length - 1} onClick={() => move(i, 1)}><ArrowDown size={14} /></button>
              </span>
              <button type="button" className="icon-button" title="Remove (deleted when the report is saved)" onClick={() => onChange(list.filter((_, n) => n !== i))}><Trash2 size={14} /></button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function EstimateCard({ data, setData, annex }: { data: NdtData; setData: <K extends keyof NdtData>(key: K, value: NdtData[K]) => void; annex: string }) {
  const rows = data.estimate
  const put = (i: number, key: 'item' | 'unit' | 'qty' | 'rate', v: string) => setData('estimate', rows.map((r, n) => (n === i ? { ...r, [key]: v } : r)))
  const paste = (e: React.ClipboardEvent, ri: number, ci: number) => {
    const grid = pastedGrid(e.clipboardData.getData('text'))
    if (!grid) return
    e.preventDefault()
    const keys = ['item', 'unit', 'qty', 'rate'] as const
    const next = [...rows]
    grid.forEach((line, dr) => {
      const row = { ...(next[ri + dr] ?? { item: '', unit: '', qty: '', rate: '' }) }
      line.forEach((v, dc) => { const k = keys[ci + dc]; if (k) row[k] = k === 'qty' || k === 'rate' ? v.replace(/[,₹\s]/g, '') : v })
      next[ri + dr] = row
    })
    setData('estimate', next)
  }
  return (
    <div style={card}>
      <h3 style={{ margin: '0 0 4px', fontSize: '1rem' }}>Annex {annex} – Repairing estimate <span style={hint}>(amount = qty × rate; not printed when empty)</span></h3>
      <div style={{ overflowX: 'auto' }}>
        <table className="data-table" style={{ minWidth: 760 }}>
          <thead><tr><th style={{ width: 36 }}>#</th><th>Description of item</th><th style={{ width: 80 }}>Unit</th><th style={{ width: 90 }}>Qty</th><th style={{ width: 110 }}>Rate (₹)</th><th style={{ width: 130 }}>Amount (₹)</th><th style={{ width: 36 }} /></tr></thead>
          <tbody>
            {rows.map((r, i) => {
              const amt = estimateAmount(r)
              return (
                <tr key={i}>
                  <td style={{ color: '#64748b' }}>{i + 1}</td>
                  <td style={{ padding: 3 }}><textarea className="input" rows={2} style={{ ...cellInput, ...area }} value={r.item} onChange={(e) => put(i, 'item', e.target.value)} onPaste={(e) => paste(e, i, 0)} /></td>
                  <td style={{ padding: 3 }}><input className="input" style={cellInput} value={r.unit} onChange={(e) => put(i, 'unit', e.target.value)} onPaste={(e) => paste(e, i, 1)} /></td>
                  <td style={{ padding: 3 }}><input className="input" style={cellInput} inputMode="decimal" value={r.qty} onChange={(e) => put(i, 'qty', e.target.value)} onPaste={(e) => paste(e, i, 2)} /></td>
                  <td style={{ padding: 3 }}><input className="input" style={cellInput} inputMode="decimal" value={r.rate} onChange={(e) => put(i, 'rate', e.target.value)} onPaste={(e) => paste(e, i, 3)} /></td>
                  <td style={{ textAlign: 'right' }}>{amt === null ? '–' : rupees(amt)}</td>
                  <td style={{ padding: 3 }}><button type="button" className="icon-button" title="Delete row" onClick={() => setData('estimate', rows.filter((_, n) => n !== i))}><X size={14} /></button></td>
                </tr>
              )
            })}
            <tr><td colSpan={5} style={{ textAlign: 'right', fontWeight: 700 }}>Total</td><td style={{ textAlign: 'right', fontWeight: 700 }}>{rupees(estimateTotal(rows))}</td><td /></tr>
          </tbody>
        </table>
      </div>
      <button type="button" className="btn btn-outline" style={{ marginTop: 6, padding: '4px 10px', fontSize: '0.8rem' }} onClick={() => setData('estimate', [...rows, { item: '', unit: '', qty: '', rate: '' }])}><Plus size={14} /> Add row</button>
    </div>
  )
}
