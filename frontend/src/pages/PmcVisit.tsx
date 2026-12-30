/**
 * PMC Senior PM Site Visit Reports: the list of a project's reports and the form of one (format Rev 1). Those who check
 * the project's reports make and finalise them; the others of the team see the final ones. A new one starts with the
 * latest schedule's % and the open actions of the last visit.
 */
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Camera, Check, ChevronRight, Download, GripVertical, ImagePlus, Pencil, Plus, Printer, Save, Trash2, X } from 'lucide-react'
import { WORK_PACKAGES, dmy, pmcApi, stampPhoto, todayIso, visitPhotoBlob, type PmcIndex, type PmcProject } from '../lib/pmc'
import {
  CHECKED, MET, SITE_CHECK, VISIT_OVERALL, VISIT_PACKAGES, emptyInstruction, emptyPrevious, emptyProgress, emptyQuality, emptySafety, emptyVisit, emptyVisitIssue, emptyVisitPhoto,
  cleanVisit, fillVisit, normalizeVisit, visitApi, visitWeek, type VPhoto, type Visit, type VisitData, type VisitRow, type VisitStart,
} from '../lib/pmcVisit'
import { openVisitPrint, visitPrintInput } from '../lib/pmcVisitPrint'
import { DateInput } from '../components/DateInput'
import { useFormDraft } from '../components/FormDraft'
import { NoLink } from '../components/NoLink'
import { Lines, Points } from '../components/PmcLines'
import { Pick, StatusChip } from '../components/PmcUi'
import { TimeWheel } from '../components/TimeWheel'
import { LINES_CSS, addLine, canCheck, card, head, hint, label, page, tone, useFormBack } from '../lib/pmcUi'
import { dateTimeOf } from '../lib/time'
import { showSaved } from '../lib/toast'
import { moved, usePhotoDrag } from '../lib/usePhotoDrag'
import { useMobileLayout } from '../mobile/useMobile'

const Chip = ({ status }: { status: VisitRow['status'] }) => (status === 'final' ? <StatusChip status="approved" text="Final" /> : <StatusChip status="draft" />)

// ---------------------------------------------------------------- list

export function VisitList({ project, me, busy, onOpen, onNew }: {
  project: PmcProject; me: PmcIndex['me']; busy: boolean; onOpen: (r: VisitRow) => void; onNew: (taken: VisitRow[]) => void
}) {
  const [list, setList] = useState<VisitRow[] | null>(null)
  const [error, setError] = useState('')
  const [printing, setPrinting] = useState(0)
  const [phone] = useMobileLayout()
  const mine = canCheck(me, project)
  useEffect(() => {
    let live = true
    visitApi.list(project.id).then((l) => { if (live) { setList(l); setError('') } }).catch((e: Error) => { if (live) setError(e.message || 'Could not load the visit reports') })
    return () => { live = false }
  }, [project.id])

  const print = async (r: VisitRow) => {
    const target = window.open('', '_blank')
    setPrinting(r.id)
    try {
      const full = await visitApi.get(r.id)
      await openVisitPrint(visitPrintInput(project, full, normalizeVisit(full.data, project)), target)
    } catch (e) {
      target?.close()
      window.alert((e as Error).message || 'Could not open the report')
    } finally {
      setPrinting(0)
    }
  }
  const remove = async (r: VisitRow) => {
    if (!window.confirm(`Delete ${r.report_no} (${dmy(r.visit_date)}) and its photos? This cannot be undone.`)) return
    try {
      await visitApi.remove(r.id)
      setList((l) => (l ?? []).filter((x) => x.id !== r.id))
    } catch (e) {
      window.alert((e as Error).message || 'Could not delete the report')
    }
  }
  const mayDelete = (r: VisitRow) => (r.status === 'final' ? me.is_admin : mine)
  // Those who do not make them read the printed report
  const open = (r: VisitRow) => (mine ? onOpen(r) : void print(r))
  const none = !list ? 'Loading…' : mine ? 'No site visit reports yet. Click “New visit report”.' : 'No final site visit reports yet.'

  return (
    <>
      <div className="surface-heading" style={{ flexWrap: 'wrap', gap: 10 }}>
        <div>
          <p className="section-label">{project.short_name}</p>
          <h2>Senior PM Site Visit Reports ({list?.length ?? 0})</h2>
        </div>
        {mine ? <button type="button" className="btn btn-primary" disabled={busy || !project.is_active || !list} onClick={() => onNew(list ?? [])}><Plus size={16} /> New visit report</button> : null}
      </div>
      {error ? <p style={{ color: '#b91c1c' }}>{error}</p> : null}
      {phone ? (
        <div className="pmc-cards">
          {!list?.length ? <p className="empty-state">{none}</p> : list.map((r) => (
            <div key={r.id} className="pmc-card">
              <button type="button" className="pmc-card__main" disabled={busy} onClick={() => open(r)}>
                <b>{r.report_no || 'SPM'} · {dmy(r.visit_date)}</b>
                <span style={{ justifySelf: 'end' }}><Chip status={r.status} /></span>
                <small>{[visitWeek(project, r.visit_date) ? `Week ${visitWeek(project, r.visit_date)}` : '', r.finalised_by_name || r.created_by_name].filter(Boolean).join(' · ')}</small>
                <ChevronRight size={17} color="#94a3b8" style={{ justifySelf: 'end' }} />
              </button>
              <div className="pmc-card__acts">
                {mine ? <button type="button" data-m-icon="no" disabled={busy} onClick={() => onOpen(r)}><Pencil size={16} /> Edit</button> : null}
                <button type="button" data-m-icon="no" disabled={printing === r.id} onClick={() => void print(r)}><Printer size={16} /> Print / PDF</button>
                {mayDelete(r) ? <button type="button" data-m-icon="no" className="del" onClick={() => void remove(r)}><Trash2 size={16} /> Delete</button> : null}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table" style={{ minWidth: 720 }}>
            <thead><tr><th>Report No.</th><th>Visit date</th><th>Week No.</th><th>Status</th><th>Made by</th><th>Finalised by</th><th>Actions</th></tr></thead>
            <tbody>
              {!list?.length ? <tr><td colSpan={7} className="empty-state">{none}</td></tr> : list.map((r) => (
                <tr key={r.id}>
                  <td style={{ whiteSpace: 'nowrap' }}><NoLink title="Open" onClick={() => open(r)}>{r.report_no || 'Open'}</NoLink></td>
                  <td style={{ whiteSpace: 'nowrap' }}>{dmy(r.visit_date)}</td>
                  <td>{visitWeek(project, r.visit_date) ?? '-'}</td>
                  <td><Chip status={r.status} /></td>
                  <td>{r.created_by_name || '-'}</td>
                  <td>{r.status === 'final' ? `${r.finalised_by_name}${r.finalised_at ? `, ${dateTimeOf(new Date(r.finalised_at))}` : ''}` : '-'}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {mine ? <button className="icon-button" type="button" title="Edit" disabled={busy} onClick={() => onOpen(r)}><Pencil size={16} /></button> : null}
                    <button className="icon-button" type="button" title="Print / PDF" disabled={printing === r.id} onClick={() => void print(r)}><Printer size={16} /></button>
                    {mayDelete(r) ? <button className="icon-button" type="button" title="Delete" onClick={() => void remove(r)}><Trash2 size={16} /></button> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}

// ---------------------------------------------------------------- form

function Photo({ file, visitId }: { file: string; visitId: number | null }) {
  const [src, setSrc] = useState('')
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let url = ''
    let live = true
    visitPhotoBlob(file, visitId).then((b) => { if (live) { url = URL.createObjectURL(b); setSrc(url) } }).catch(() => { if (live) setFailed(true) })
    return () => { live = false; if (url) URL.revokeObjectURL(url) }
  }, [file, visitId])
  return src ? <img src={src} alt="" style={{ width: '100%', height: 150, objectFit: 'cover', borderRadius: 6, display: 'block' }} /> : <div className="pmc-nophoto">{failed ? 'The photo could not be loaded' : 'Loading…'}</div>
}

/** A line of tick boxes ("Checked during visit", "Site check") */
function Ticks({ title, all, on, onChange }: { title: string; all: string[]; on: string[]; onChange: (l: string[]) => void }) {
  return (
    <div className="pmc-ticks" role="group" aria-label={title}>
      <b>{title}</b>
      {all.map((x) => (
        <label key={x}><input type="checkbox" checked={on.includes(x)} onChange={(e) => onChange(e.target.checked ? [...on, x] : on.filter((y) => y !== x))} />{x}</label>
      ))}
    </div>
  )
}

export function VisitEditor({ project, initial, onClose }: { project: PmcProject; initial: Visit | null; onClose: () => void }) {
  const [report, setReport] = useState<Visit | null>(initial)
  const [date, setDate] = useState(initial?.visit_date ?? todayIso())
  const [d, setD] = useState<VisitData>(() => (initial ? normalizeVisit(initial.data, project) : emptyVisit(project)))
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState<number | null>(null)
  const [filling, setFilling] = useState(false)
  // A new report is first filled from the last visit; what is typed is kept as a draft from then on
  const [ready, setReady] = useState(Boolean(initial))
  const [from, setFrom] = useState<VisitStart | null>(null)
  const asked = useRef(0)
  const id = report?.id ?? null
  const status = report?.status ?? 'draft'
  const back = useFormBack(() => !dirty || window.confirm('Leave without saving your changes?'), onClose)
  const up = (fn: (x: VisitData) => VisitData) => { setD((x) => fn(structuredClone(x))); setDirty(true) }
  // Photos are put in order by dragging a card by its grip
  const drag = usePhotoDrag((from, to) => up((x) => ({ ...x, photos: moved(x.photos, from, to) })), uploading !== null)
  const set = <K extends keyof VisitData>(k: K, v: VisitData[K]) => up((x) => ({ ...x, [k]: v }))
  const draft = useFormDraft(ready ? `pmc-visit:${initial?.id ?? `new-${project.id}`}` : null, { d, date }, (v) => { setD(v.d); setDate(v.date); setDirty(true) }, { dirty })
  const packages = [...new Set([...VISIT_PACKAGES, ...(project.work_packages?.length ? project.work_packages : WORK_PACKAGES)])]

  const fill = async (day: string, again: boolean) => {
    const turn = ++asked.current
    setFilling(true)
    try {
      const start = await visitApi.start(project.id, day)
      if (turn !== asked.current) return
      setFrom(start)
      setD((x) => fillVisit(x, start, project, again))
      if (again) { setDirty(true); showSaved(start.last ? `Filled from ${start.last.report_no}` : 'No earlier final visit report') }
    } catch (e) {
      if (turn === asked.current) window.alert((e as Error).message || 'Could not get the last visit')
    } finally {
      if (turn === asked.current) { setFilling(false); setReady(true) }
    }
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect, react-hooks/exhaustive-deps -- once, when a new report opens
  useEffect(() => { if (!initial) void fill(date, false) }, [])

  const changeDate = (v: string) => {
    if (!v) return
    setDate(v)
    setDirty(true)
    // Another last visit and schedule may be the ones before this date
    if (!id) void fill(v, false)
  }
  const fillAgain = () => {
    if (window.confirm('Put the latest approved schedule’s % and the last visit’s open actions (section 08) in again? What you typed in those parts is replaced; the rest stays.')) void fill(date, true)
  }

  const save = async (quiet = false): Promise<Visit | null> => {
    if (status === 'final' && !window.confirm('This report is final. Saving a change puts it back to draft: the client does not see it until you finalise it again. Go on?')) return null
    setSaving(true)
    try {
      const data = cleanVisit(d)
      const body = { project_id: project.id, visit_date: date, data }
      const saved = id ? await visitApi.update(id, body) : await visitApi.create(body)
      setReport(saved)
      setD(data)
      setDirty(false)
      draft.clear()
      if (!quiet) showSaved('Site visit report saved')
      return saved
    } catch (e) {
      window.alert((e as Error).message || 'Could not save the report')
      return null
    } finally {
      setSaving(false)
    }
  }
  const finalise = async () => {
    if (!d.senior_pm.trim()) { window.alert('Write the Senior PM’s name.'); return }
    if (!d.overall) { window.alert('Pick the overall assessment.'); return }
    if (!window.confirm('Finalise this report? The project team gets a notice, and the client sees it in the client portal.')) return
    const current = dirty || !report ? await save(true) : report
    if (!current) return
    setSaving(true)
    try {
      setReport(await visitApi.finalise(current.id))
      showSaved('Site visit report finalised')
    } catch (e) {
      window.alert((e as Error).message || 'Could not finalise the report')
    } finally {
      setSaving(false)
    }
  }
  const print = () => void openVisitPrint(visitPrintInput(project, {
    id, report_no: report?.report_no ?? '', visit_date: date, status: dirty ? 'draft' : status, finalised_at: report?.finalised_at ?? null,
    public_token: dirty ? null : report?.public_token,
  }, d), window.open('', '_blank'))

  const setPhoto = (i: number, p: Partial<VPhoto>) => up((x) => { x.photos[i] = { ...x.photos[i], ...p }; return x })
  const addPhoto = async (i: number, file: File | undefined) => {
    if (!file) return
    setUploading(i)
    try {
      setPhoto(i, { file: await pmcApi.upload(await stampPhoto(file), null) })
    } catch (e) {
      window.alert((e as Error).message || 'Could not upload the photo')
    } finally {
      setUploading(null)
    }
  }

  const autoWeek = visitWeek(project, date)
  const wk = d.week_no || (autoWeek !== null ? String(autoWeek) : '')
  const pct = (v: string) => v.replace(/[^\d.]/g, '')
  const sched = from?.schedule

  const actions = (
    <>
      <button type="button" data-m-icon="no" className="btn pmc-b-print" style={tone.print} onClick={print}><Printer size={16} /> Print<span className="pmc-pdf"> / PDF</span></button>
      <button type="button" className="btn btn-primary" disabled={saving || uploading !== null} onClick={() => void save()}><Save size={16} /> {saving ? 'Saving…' : 'Save'}</button>
      {status === 'draft' || dirty ? <button type="button" data-m-icon="no" className="btn btn-primary" style={{ background: '#047857' }} disabled={saving || uploading !== null} onClick={() => void finalise()}><Check size={16} /> Finalise</button> : null}
    </>
  )

  return (
    <div style={page} className="pmc-ed">
      <style>{LINES_CSS}{VISIT_CSS}</style>
      <div className="pmc-top" style={{ position: 'sticky', top: 0, zIndex: 3, ...card, padding: '10px 14px', boxShadow: '0 2px 8px rgba(15,23,42,.06)' }}>
        <div className="pmc-back"><button type="button" className="ghost-button" onClick={back}><ArrowLeft size={16} /> Back</button></div>
        <div className="pmc-title" style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'center' }}>
          <b style={{ color: '#0b2a63', whiteSpace: 'nowrap' }}>{report?.report_no || 'New site visit report'} · {dmy(date)}{wk ? ` · Week ${wk}` : ''}</b>
          <Chip status={status} />
        </div>
        <div className="pmc-acts" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>{actions}</div>
      </div>
      {draft.banner}
      {status === 'final' ? <p style={{ ...card, background: '#ecfdf5', borderColor: '#a7f3d0' }}>Finalised by {report?.finalised_by_name}{report?.finalised_at ? `, ${dateTimeOf(new Date(report.finalised_at))}` : ''}. The client sees it in the client portal. A change you save puts it back to draft.</p> : null}

      <fieldset style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <div style={card}>
          <div className="pmc-wtop">
            <label style={{ width: 170 }}><span style={label}>Visit date</span><DateInput value={date} ariaLabel="Visit date" onChange={changeDate} /></label>
            <label style={{ width: 100 }}><span style={label}>Week No.</span>
              <input className="input" inputMode="numeric" value={wk} onChange={(e) => { const v = e.target.value.replace(/\D/g, '').slice(0, 4); set('week_no', v === String(autoWeek ?? '') ? '' : v) }} /></label>
            <div className="pmc-time"><span style={label}>Arrival</span><TimeWheel pickOnly value={d.arrival} ariaLabel="Arrival" placeholder="Arrival" onChange={(v) => set('arrival', v)} /></div>
            <div className="pmc-time"><span style={label}>Departure</span><TimeWheel pickOnly value={d.departure} ariaLabel="Departure" placeholder="Departure" onChange={(v) => set('departure', v)} /></div>
            <button type="button" data-m-icon="no" className="btn btn-secondary" disabled={filling} onClick={fillAgain}><Download size={15} /> {filling ? 'Filling…' : 'Fill from last visit'}</button>
          </div>
          <div className="pmc-wgrid" style={{ marginTop: 14, gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))' }}>
            <label><span style={label}>Senior PM</span><input className="input" value={d.senior_pm} onChange={(e) => set('senior_pm', e.target.value)} /></label>
            <label><span style={label}>Client representative met</span><input className="input" value={d.client_met} onChange={(e) => set('client_met', e.target.value)} /></label>
            <label><span style={label}>Contractor representatives met</span><input className="input" value={d.contractor_met} onChange={(e) => set('contractor_met', e.target.value)} /></label>
          </div>
          <div className="pmc-wtop" style={{ marginTop: 14 }}>
            <div><span style={label}>PMC team met</span><Pick multi options={MET.map((m) => ({ v: m, l: m }))} value={d.met} onChange={(v) => set('met', v as string[])} /></div>
            <div><span style={label}>Overall assessment</span><Pick options={VISIT_OVERALL.map((o) => ({ v: o.v, l: o.l }))} value={d.overall} onChange={(v) => set('overall', v as VisitData['overall'])} /></div>
            <div><span style={label}>Progress % (Plan / Actual){sched ? <span style={hint}>from {sched.report_no}, {dmy(sched.data_date)}</span> : null}</span>
              <span className="pmc-pct"><input className="input" placeholder="Plan" aria-label="Planned %" inputMode="decimal" value={d.planned_pct} onChange={(e) => set('planned_pct', pct(e.target.value))} />
                <input className="input" placeholder="Actual" aria-label="Actual %" inputMode="decimal" value={d.actual_pct} onChange={(e) => set('actual_pct', pct(e.target.value))} /></span></div>
          </div>
        </div>

        <div style={card}>
          <h3 style={head}>01 · Visit summary<span style={hint}>Short points: what the client must know</span></h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))', gap: 16 }}>
            <Points title="Key observations" list={d.observations} onChange={(l) => set('observations', l)} />
            <Points title="Main risks to cost / time / quality" list={d.risks} onChange={(l) => set('risks', l)} />
            <Points title="Decisions needed from Client" list={d.decisions} onChange={(l) => set('decisions', l)} />
          </div>
        </div>

        <div style={card}>
          <h3 style={head}>02 · Progress assessment<span style={hint}>Areas walked and verified against the Project Schedule</span></h3>
          <Lines rows={d.progress} onChange={(l) => set('progress', l)} make={() => emptyProgress()} addLabel="Another work package" packages={packages}
            cols={[
              { key: 'package', label: 'Work package', width: 260, kind: 'package' },
              { key: 'area', label: 'Area / grid inspected', width: 150 },
              { key: 'observed', label: 'Progress observed', width: 240, kind: 'area' },
              { key: 'as_per', label: 'As per schedule', width: 160, options: [{ v: 'yes', l: 'Yes' }, { v: 'no', l: 'No' }, { v: 'na', l: 'NA' }] },
              { key: 'comments', label: 'Comments', width: 200, kind: 'area' },
            ]} />
        </div>

        <div style={card}>
          <h3 style={head}>03 · Quality audit observations<span style={hint}>Workmanship, materials, tests, conformity to drawings</span></h3>
          <Lines rows={d.quality} onChange={(l) => set('quality', l)} make={emptyQuality} addLabel="Another observation"
            cols={[
              { key: 'location', label: 'Location / element', width: 160 },
              { key: 'observation', label: 'Observation / deficiency', width: 240, kind: 'area' },
              { key: 'severity', label: 'Severity', width: 150, options: [{ v: 'major', l: 'Major' }, { v: 'minor', l: 'Minor' }] },
              { key: 'action', label: 'Corrective action', width: 220, kind: 'area' },
              { key: 'by', label: 'By', width: 130 },
              { key: 'target', label: 'Target', width: 150, kind: 'date' },
            ]} />
          <Ticks title="Checked during visit" all={CHECKED} on={d.checked} onChange={(l) => set('checked', l)} />
        </div>

        <div style={card}>
          <h3 style={head}>04 · Safety observations<span style={hint}>Risk: H High, M Medium, L Low</span></h3>
          <Lines rows={d.safety} onChange={(l) => set('safety', l)} make={emptySafety} addLabel="Another observation"
            cols={[
              { key: 'observation', label: 'Observation', width: 260, kind: 'area' },
              { key: 'location', label: 'Location', width: 160 },
              { key: 'risk', label: 'Risk', width: 140, options: [{ v: 'H', l: 'H' }, { v: 'M', l: 'M' }, { v: 'L', l: 'L' }] },
              { key: 'action', label: 'Action required', width: 240, kind: 'area' },
              { key: 'by', label: 'By', width: 130 },
            ]} />
          <Ticks title="Site check" all={SITE_CHECK} on={d.site_check} onChange={(l) => set('site_check', l)} />
        </div>

        <div style={card}>
          <h3 style={head}>05 · Review of PMC site team & records<span style={hint}>The client sees this section too</span></h3>
          {d.review.map((r, i) => (
            <div key={r.point} className="pmc-rev">
              <span><b>{i + 1}.</b> {r.point}</span>
              <Pick options={[{ v: 'yes', l: 'Yes' }, { v: 'no', l: 'No' }]} value={r.status} onChange={(v) => up((x) => { x.review[i].status = v as 'yes'; return x })} />
              <input className="input" placeholder="Remarks / action" aria-label={`Remarks ${i + 1}`} value={r.remarks} onChange={(e) => up((x) => { x.review[i].remarks = e.target.value; return x })} />
            </div>
          ))}
        </div>

        <div style={card}>
          <h3 style={head}>06 · Technical guidance & instructions given<span style={hint}>Routine instructions only: no cost / scope change</span></h3>
          <Lines rows={d.instructions} onChange={(l) => set('instructions', l)} make={emptyInstruction} addLabel="Another instruction"
            cols={[
              { key: 'text', label: 'Instruction / guidance', width: 420, kind: 'area' },
              { key: 'given_to', label: 'Given to', width: 180 },
              { key: 'target', label: 'Target', width: 150, kind: 'date' },
            ]} />
        </div>

        <div style={card}>
          <h3 style={head}>07 · Pending issues & decisions<span style={hint}>Drawings, approvals, materials, contractor performance</span></h3>
          <Lines rows={d.issues} onChange={(l) => set('issues', l)} make={emptyVisitIssue} addLabel="Another issue"
            cols={[
              { key: 'issue', label: 'Issue', width: 260, kind: 'area' },
              { key: 'pending_with', label: 'Pending with', width: 150 },
              { key: 'since', label: 'Since', width: 150, kind: 'date' },
              { key: 'recommendation', label: 'Recommendation', width: 240, kind: 'area' },
              { key: 'needed_by', label: 'Needed by', width: 150, kind: 'date' },
            ]} />
        </div>

        <div style={card}>
          <h3 style={head}>08 · Status of previous visit actions<span style={hint}>{d.prev_ref ? `Open actions from ${d.prev_ref}` : 'No earlier final visit report'}</span></h3>
          <Lines rows={d.previous} onChange={(l) => set('previous', l)} make={emptyPrevious} addLabel="Another action"
            cols={[
              { key: 'action', label: 'Action from previous visit', width: 340, kind: 'area' },
              { key: 'responsible', label: 'Responsible', width: 160 },
              { key: 'status', label: 'Status', width: 160, options: [{ v: 'closed', l: 'Closed' }, { v: 'open', l: 'Open' }] },
              { key: 'remarks', label: 'Remarks', width: 220 },
            ]} />
        </div>

        <div style={card}>
          <h3 style={head}>09 · Photographs<span style={hint}>The date and time are written on each photo. Obs. No.: the observation it shows</span></h3>
          <div className="pmc-photos">
            {d.photos.map((p, i) => (
              <div key={i} {...drag.card(i)} style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: 8, ...drag.card(i).style }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}><b style={{ fontSize: '0.82rem' }}>Photo {i + 1}</b>
                  {d.photos.length > 1 ? <span {...drag.grip(i)}><GripVertical size={16} /></span> : null}</div>
                <div style={{ margin: '6px 0' }}>
                  {p.file ? <Photo key={p.file} file={p.file} visitId={id} /> : (
                    <div className="pmc-nophoto">
                      {uploading === i ? 'Uploading…' : <>
                        <label className="btn btn-secondary" style={{ cursor: 'pointer' }}><Camera size={15} /> Camera
                          <input type="file" accept="image/*" capture="environment" hidden disabled={uploading !== null} onChange={(e) => { void addPhoto(i, e.target.files?.[0]); e.target.value = '' }} /></label>
                        <label className="btn btn-secondary" style={{ cursor: 'pointer' }}><ImagePlus size={15} /> File
                          <input type="file" accept="image/jpeg,image/png,image/webp" hidden disabled={uploading !== null} onChange={(e) => { void addPhoto(i, e.target.files?.[0]); e.target.value = '' }} /></label>
                      </>}
                    </div>
                  )}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '90px 1fr', gap: 6 }}>
                  <input className="input" placeholder="Obs. No." aria-label={`Photo ${i + 1} observation number`} value={p.obs} onChange={(e) => setPhoto(i, { obs: e.target.value })} />
                  <input className="input" placeholder="Location" aria-label={`Photo ${i + 1} location`} value={p.location} onChange={(e) => setPhoto(i, { location: e.target.value })} />
                </div>
                {p.file ? <button type="button" data-m-icon="no" className="ghost-button" style={{ marginTop: 4 }} onClick={() => setPhoto(i, { file: '' })}><Trash2 size={14} /> Remove photo</button>
                  : <button type="button" data-m-icon="no" className="ghost-button" style={{ marginTop: 4 }} disabled={uploading !== null} onClick={() => up((x) => ({ ...x, photos: x.photos.filter((_, j) => j !== i) }))}><X size={14} /> Remove</button>}
              </div>
            ))}
          </div>
          <button type="button" className="ghost-button pmc-addline" style={addLine} onClick={() => up((x) => ({ ...x, photos: [...x.photos, emptyVisitPhoto()] }))}><Plus size={14} /> Another photo</button>
          <div className="pmc-wgrid" style={{ marginTop: 14, gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))' }}>
            <label><span style={label}>Project Manager (noted)</span><input className="input" value={d.pm_name} onChange={(e) => set('pm_name', e.target.value)} /></label>
            <label><span style={label}>Client representative (received)</span><input className="input" value={d.client_rep} onChange={(e) => set('client_rep', e.target.value)} /></label>
          </div>
        </div>
      </fieldset>

      <div className="pmc-end" style={{ ...card, padding: '14px', textAlign: 'center' }}>
        {dirty ? <div style={{ fontSize: '0.82rem', color: '#b45309', marginBottom: 8 }}>Changes not saved yet</div> : null}
        <div className="pmc-foot">
          <button type="button" data-m-icon="no" className="ghost-button pmc-foot-back" onClick={back}><ArrowLeft size={16} /> Back</button>
          {actions}
        </div>
      </div>
    </div>
  )
}

const VISIT_CSS = `
.pmc-ticks{display:flex;flex-wrap:wrap;gap:8px 18px;align-items:center;margin-top:14px;font-size:.86rem;color:#334155}
.pmc-ticks b{color:#0b2a63}
.pmc-ticks label{display:inline-flex;gap:6px;align-items:center;cursor:pointer}
.pmc-ticks input{width:18px;height:18px;flex:none;accent-color:#0b2a63}
.pmc-time{width:140px}
.pmc-rev{display:grid;grid-template-columns:minmax(0,1.4fr) auto minmax(0,1fr);gap:12px;align-items:center;padding:8px 0;border-bottom:1px solid #f1f5f9;font-size:.88rem}
.pmc-rev .pmc-seg button{min-width:56px}
@media (max-width:768px){
  .pmc-ticks{display:grid;grid-template-columns:1fr 1fr;gap:4px 10px}
  .pmc-ticks b{grid-column:1/-1}
  .pmc-ticks label{min-height:40px}
  .pmc-wtop>.pmc-time{flex:1 1 140px;width:auto}
  .pmc-rev{grid-template-columns:minmax(0,1fr) auto;gap:8px;padding:12px 0}
  .pmc-rev .input{grid-column:1/-1;font-size:16px}
  .pmc-rev .pmc-seg button{min-height:42px}
}
`
