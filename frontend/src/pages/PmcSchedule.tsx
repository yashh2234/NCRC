/**
 * PMC Project Schedule (Project_Schedule Rev 3): the list of a project's weekly updates and the form of one. The list of
 * activities comes from the schedule Excel ("Pick Excel"), the Kalyani list or is typed; each week the status date,
 * actual start / finish and % complete are updated (typed, or "Fill from DPRs"). Plan days, Planned %, delays and Status
 * are worked out as in the Excel.
 */
import { useFormDraft } from '../components/FormDraft'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowLeft, ArrowUp, Check, ChevronRight, Download, FileSpreadsheet, Lock, Pencil, Plus, Printer, Save, Send, Trash2, Undo2, Unlock, Upload, X } from 'lucide-react'
import { dmy, longDate, todayIso, type PmcIndex, type PmcProject } from '../lib/pmc'
import { PersonCell } from '../components/PmcListCells'
import {
  EXCEL_HEADERS, applyActuals, blankSchedule, calcSchedule, delayText, emptyActivity, normalizeSchedule, overallOf, pct, scheduleApi,
  schedWeekNo, templateSchedule, validDate, type SchedActivity, type SchedData, type SchedRow, type SchedUpdate,
} from '../lib/pmcSchedule'
import { openSchedulePrint } from '../lib/pmcSchedulePrint'
import { downloadXlsx } from '../lib/exportFiles'
import { DateInput } from '../components/DateInput'
import { NoLink } from '../components/NoLink'
import { StatusChip } from '../components/PmcUi'
import { addLine, canCheck, card, checkersOf, head, hint, label, page, tone, useFormBack } from '../lib/pmcUi'
import { dateTimeOf } from '../lib/time'
import { useMobileLayout } from '../mobile/useMobile'
import { showSaved } from '../lib/toast'
import { useReasonBox } from '../components/ReasonBox'

// ---------------------------------------------------------------- list

export function ScheduleList({ project, me, busy, onOpen, onNew }: {
  project: PmcProject; me: PmcIndex['me']; busy: boolean; onOpen: (r: SchedRow) => void; onNew: (list: SchedRow[]) => void
}) {
  const [list, setList] = useState<SchedRow[] | null>(null)
  const [error, setError] = useState('')
  const [printing, setPrinting] = useState(0)
  const [phone] = useMobileLayout()
  useEffect(() => {
    let live = true
    scheduleApi.list(project.id).then((l) => { if (live) { setList(l); setError('') } }).catch((e: Error) => { if (live) setError(e.message || 'Could not load the schedule') })
    return () => { live = false }
  }, [project.id])

  const print = async (r: SchedRow) => {
    const target = window.open('', '_blank')
    setPrinting(r.id)
    try {
      const full = await scheduleApi.get(r.id)
      openSchedulePrint({ project, public_token: full.public_token, report_no: full.report_no, data_date: full.data_date, status: full.status, data: normalizeSchedule(full.data) }, target)
    } catch (e) {
      target?.close()
      window.alert((e as Error).message || 'Could not open the schedule')
    } finally {
      setPrinting(0)
    }
  }
  const remove = async (r: SchedRow) => {
    if (!window.confirm(`Delete ${r.report_no} (${dmy(r.data_date)})? This cannot be undone.`)) return
    try {
      await scheduleApi.remove(r.id)
      setList((l) => (l ?? []).filter((x) => x.id !== r.id))
    } catch (e) {
      window.alert((e as Error).message || 'Could not delete the update')
    }
  }
  const fig = (r: SchedRow) => (r.planned_pct !== null || r.actual_pct !== null ? `${pct(r.planned_pct) || '-'} / ${pct(r.actual_pct) || '-'}` : '-')

  return (
    <>
      <div className="surface-heading" style={{ flexWrap: 'wrap', gap: 10 }}>
        <div>
          <p className="section-label">{project.short_name}</p>
          <h2>Project Schedule ({list?.length ?? 0})</h2>
        </div>
        <button type="button" className="btn btn-primary" disabled={busy || !project.is_active || !list} onClick={() => onNew(list ?? [])}><Plus size={16} /> {list?.length ? 'New weekly update' : 'Make the schedule'}</button>
      </div>
      {error ? <p style={{ color: '#b91c1c' }}>{error}</p> : null}
      {phone ? (
        <div className="pmc-cards">
          {!list || list.length === 0 ? <p className="empty-state">{!list ? 'Loading…' : 'No schedule yet. Tap “Make the schedule”.'}</p> : list.map((r) => (
            <div key={r.id} className="pmc-card">
              <button type="button" className="pmc-card__main" disabled={busy} onClick={() => onOpen(r)}>
                <b>{r.report_no || 'SU'} · {dmy(r.data_date)}</b>
                <span style={{ justifySelf: 'end' }}><StatusChip status={r.status} /></span>
                <small>Planned / actual {fig(r)}{r.submitted_by_name || r.created_by_name ? ` · ${r.submitted_by_name || r.created_by_name}` : ''}</small>
                <ChevronRight size={17} color="#94a3b8" style={{ justifySelf: 'end' }} />
                {r.status === 'returned' && r.return_reason ? <small className="why">Sent back: {r.return_reason}</small> : null}
              </button>
              <div className="pmc-card__acts">
                <button type="button" data-m-icon="no" disabled={busy} onClick={() => onOpen(r)}><Pencil size={16} /> Edit</button>
                <button type="button" data-m-icon="no" disabled={printing === r.id} onClick={() => void print(r)}><Printer size={16} /> Print / PDF</button>
                {r.status !== 'approved' || me.is_admin ? <button type="button" data-m-icon="no" className="del" onClick={() => void remove(r)}><Trash2 size={16} /> Delete</button> : null}
              </div>
            </div>
          ))}
        </div>
      ) : <div style={{ overflowX: 'auto' }}>
        <table className="data-table pmc-table" style={{ minWidth: 720 }}>
          <thead><tr><th>Update No.</th><th>Status date</th><th>Planned / actual</th><th>Status</th><th>Prepared by</th><th>Checked by</th><th>Actions</th></tr></thead>
          <tbody>
            {!list || list.length === 0 ? (
              <tr><td colSpan={7} className="empty-state">{!list ? 'Loading…' : 'No schedule yet. Click “Make the schedule” and pick the schedule Excel.'}</td></tr>
            ) : list.map((r) => (
              <tr key={r.id}>
                <td style={{ whiteSpace: 'nowrap' }}><NoLink title="Open" onClick={() => onOpen(r)}>{r.report_no || 'Open'}</NoLink></td>
                <td style={{ whiteSpace: 'nowrap' }}>{longDate(r.data_date)}</td>
                <td>{fig(r)}</td>
                <td><StatusChip status={r.status} />{r.status === 'returned' && r.return_reason ? <div className="pmc-reason">{r.return_reason}</div> : null}</td>
                <td><PersonCell name={r.submitted_by_name || r.created_by_name} /></td>
                <td>{r.status === 'approved' ? <PersonCell name={r.approved_by_name} at={r.approved_at} /> : <span className="pmc-muted">-</span>}</td>
                <td style={{ whiteSpace: 'nowrap' }}><span className="pmc-actions">
                  <button className="icon-button" type="button" title="Edit" disabled={busy} onClick={() => onOpen(r)}><Pencil size={16} /></button>
                  <button className="icon-button" type="button" title="Print / PDF" disabled={printing === r.id} onClick={() => void print(r)}><Printer size={16} /></button>
                  {r.status !== 'approved' || me.is_admin ? <button className="icon-button" type="button" title="Delete" onClick={() => void remove(r)}><Trash2 size={16} /></button> : null}
                </span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>}
    </>
  )
}

// ---------------------------------------------------------------- form

const STATUS_TONE: Record<string, string> = { Completed: '#047857', 'In progress': '#1d4ed8', Delayed: '#b91c1c', 'Not started': '#475569', 'Dates TBC': '#b45309' }

export function ScheduleEditor({ project, me, initial, start, baselineApproved, onClose, onSaved }: {
  project: PmcProject; me: PmcIndex['me']; initial: SchedUpdate | null
  /** A new update: its first data */
  start: SchedData | null
  /** An update of this project is approved: the baseline dates are locked until unlocked */
  baselineApproved: boolean
  onClose: () => void; onSaved: () => void
}) {
  const [report, setReport] = useState<SchedUpdate | null>(initial)
  const [date, setDate] = useState(initial?.data_date ?? todayIso())
  const [d, setD] = useState<SchedData>(() => (initial ? normalizeSchedule(initial.data) : start ?? blankSchedule()))
  const [dirty, setDirty] = useState(!initial)
  const [saving, setSaving] = useState(false)
  const [filling, setFilling] = useState(false)
  const [reading, setReading] = useState(false)
  const [baseOpen, setBaseOpen] = useState(!baselineApproved)
  const fileRef = useRef<HTMLInputElement>(null)
  const id = report?.id ?? null
  const status = report?.status ?? 'draft'
  const checker = canCheck(me, project)
  const locked = status === 'approved' && !checker
  const back = useFormBack(() => !dirty || window.confirm('Leave without saving your changes?'), onClose)
  const up = (fn: (x: SchedData) => SchedData) => { setD((x) => fn(structuredClone(x))); setDirty(true) }
  // Send back: the reason in a small pop-up
  const [reasonBox, askReason] = useReasonBox()
  // What is typed is kept on this device until it is saved (closing the app or Back keeps it)
  const draft = useFormDraft(`pmc-schedule:${initial?.id ?? `new-${project.id}`}`, { d, date }, (v) => { setD(v.d); setDate(v.date); setDirty(true) }, { dirty })
  const setAct = (i: number, patch: Partial<SchedActivity>) => up((x) => { x.activities[i] = { ...x.activities[i], ...patch }; return x })

  const calc = useMemo(() => calcSchedule(d.activities, date), [d.activities, date])
  const all = useMemo(() => overallOf(d.activities, calc), [d.activities, calc])
  const wk = schedWeekNo(d.activities, project, date)
  const empty = d.activities.every((a) => !a.name.trim() || a.name === 'GROUP')

  const fill = async () => {
    setFilling(true)
    try {
      const x = await scheduleApi.actuals(project.id, date)
      const n = Object.keys(x.activities).length
      if (!n) { window.alert(`No approved DPR up to ${dmy(date)} has a work line with a schedule activity picked.\n\nIn the DPR, pick the "Schedule activity" on each work line (and its % complete); only approved DPRs are used.`); return }
      up((s) => ({ ...s, activities: applyActuals(s.activities, x) }))
      showSaved(`Filled ${n} activit${n === 1 ? 'y' : 'ies'} from the approved DPRs`)
    } catch (e) {
      window.alert((e as Error).message || 'Could not get the DPRs')
    } finally {
      setFilling(false)
    }
  }

  const pickExcel = async (file: File | undefined) => {
    if (!file) return
    if (!empty && !window.confirm('Replace the whole list of activities with the one in this Excel? Its baseline dates, actual dates and % complete are used.')) return
    setReading(true)
    try {
      const x = await scheduleApi.importExcel(project.id, file)
      up((s) => ({ ...s, activities: x.activities, notes: x.notes.length ? x.notes : s.notes }))
      showSaved(`${x.activities.filter((a) => !a.group).length} activities read from the Excel`)
    } catch (e) {
      window.alert((e as Error).message || 'Could not read the Excel')
    } finally {
      setReading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const downloadExcel = () => {
    const rows = d.activities.map((a, i) => {
      const c = calc[i]
      return a.group
        ? [a.id, a.name, '', '', c.days !== null ? String(c.days) : '', dmy(c.start), dmy(c.finish), '', '', pct(c.actual), pct(c.planned), '', '', '', '', '']
        : [a.id, a.name, a.responsible, a.pred, c.days !== null ? String(c.days) : '', dmy(a.b_start), dmy(a.b_finish), dmy(a.a_start), dmy(a.a_finish),
          a.pct.trim() ? `${a.pct}%` : '', pct(c.planned), delayText(c.startDelay), delayText(c.finishDelay), c.status ?? '', a.critical ? 'Y' : 'N', a.remarks]
    })
    downloadXlsx({ title: 'Project Schedule', headers: EXCEL_HEADERS, rows, filename: `Project Schedule ${project.short_name} ${dmy(date)}`, textCols: [0, 3] })
  }

  const save = async (quiet = false): Promise<SchedUpdate | null> => {
    if (!validDate(date)) { window.alert('Type the status date first.'); return null }
    if (status === 'approved' && !window.confirm('This update is approved. Saving a change puts it back to draft, and it must be checked again. Go on?')) return null
    setSaving(true)
    try {
      const body = { project_id: project.id, data_date: date, planned_pct: all.planned, actual_pct: all.actual, data: d }
      const saved = id ? await scheduleApi.update(id, body) : await scheduleApi.create(body)
      setReport(saved)
      setDirty(false)
      draft.clear()
      onSaved()
      if (!quiet) showSaved('Schedule saved')
      return saved
    } catch (e) {
      window.alert((e as Error).message || 'Could not save the schedule')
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
      const preparer = current.submitted_by_name || current.created_by_name
      reason = (await askReason({ title: preparer ? `Send back to ${preparer}` : 'Send back', note: 'They get a notice with your reason, fix the update and send it again.', label: 'What should be changed?', confirm: 'Send back' })) ?? ''
      if (!reason) return
    }
    setSaving(true)
    try {
      const r = what === 'submit' ? await scheduleApi.submit(current.id) : what === 'approve' ? await scheduleApi.approve(current.id) : await scheduleApi.sendBack(current.id, reason)
      setReport(r)
      onSaved()
      showSaved(what === 'submit' ? (checkersOf(project) ? `Sent to ${checkersOf(project)} for checking` : 'Sent for checking') : what === 'approve' ? 'Schedule approved' : 'Sent back')
    } catch (e) {
      window.alert((e as Error).message || 'Could not do that')
    } finally {
      setSaving(false)
    }
  }

  const print = () => openSchedulePrint({ project, public_token: status === 'approved' ? report?.public_token : null, report_no: report?.report_no ?? '', data_date: date, status, data: d })

  const move = (i: number, by: -1 | 1) => up((x) => {
    const j = i + by
    if (j < 0 || j >= x.activities.length) return x
    ;[x.activities[i], x.activities[j]] = [x.activities[j], x.activities[i]]
    return x
  })
  /** The next ID under a row: 1.3 → 1.4, M2 → M3, a group 2 → 2.1 */
  const nextId = (a: SchedActivity) => {
    if (a.group) return `${a.id}.1`
    const m = a.id.match(/^(.*?)(\d+)$/)
    return m ? `${m[1]}${Number(m[2]) + 1}` : ''
  }
  const insert = (i: number, group = false) => up((x) => {
    const after = x.activities[i]
    const row = group ? { ...emptyActivity(String(x.activities.filter((a) => a.group).length + 1), true) } : emptyActivity(after ? nextId(after) : '')
    x.activities.splice(i + 1, 0, row)
    return x
  })
  const remove = (i: number) => {
    const a = d.activities[i]
    if ((a.name.trim() || a.b_start) && !window.confirm(`Remove ${a.id} ${a.name}?`)) return
    up((x) => { x.activities.splice(i, 1); return x })
  }
  const pctIn = (v: string) => v.replace(/[^\d.]/g, '').slice(0, 5)
  const dateBox = (value: string, on: (v: string) => void, aria: string, disabled = false) => (
    <DateInput value={value} disabled={disabled} ariaLabel={aria} onChange={(v) => on(v)} />
  )

  const actions = (
    <>
      <button type="button" data-m-icon="no" className="btn pmc-b-print" style={tone.print} onClick={print}><Printer size={16} /> Print<span className="pmc-pdf"> / PDF</span></button>
      {status === 'draft' || status === 'returned' ? <button type="button" data-m-icon="no" className="btn pmc-b-send" style={tone.send} disabled={saving} onClick={() => void act('submit')}><Send size={16} /> Send for checking</button> : null}
      {status === 'submitted' && checker ? <>
        <button type="button" className="btn btn-primary" style={{ background: '#047857' }} disabled={saving} onClick={() => void act('approve')}><Check size={16} /> Approve</button>
        <button type="button" data-m-icon="no" className="btn pmc-b-back" style={tone.back} disabled={saving} onClick={() => void act('back')}><Undo2 size={16} /> Send back</button>
      </> : null}
      {!locked ? <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void save()}><Save size={16} /> {saving ? 'Saving…' : 'Save'}</button> : null}
    </>
  )
  const kpi = (title: string, value: string | number, color?: string) => <div className="pmc-kpi"><small>{title}</small><b style={color ? { color } : undefined}>{value}</b></div>

  return (
    <div style={page} className="pmc-ed">
      <style>{SCHED_CSS}</style>
      {reasonBox}
      <div className="pmc-top" style={{ position: 'sticky', top: 0, zIndex: 3, ...card, padding: '10px 14px', boxShadow: '0 2px 8px rgba(15,23,42,.06)' }}>
        <div className="pmc-back"><button type="button" className="ghost-button" onClick={back}><ArrowLeft size={16} /> Back</button></div>
        <div className="pmc-title" style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'center' }}>
          <b style={{ color: '#0b2a63', whiteSpace: 'nowrap' }}>{report?.report_no || 'New schedule update'} · {dmy(date)}{wk !== null ? ` · Week ${wk}` : ''}</b>
          <StatusChip status={status} />
        </div>
        <div className="pmc-acts" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>{actions}</div>
      </div>
      {draft.banner}
      {status === 'returned' && report?.return_reason ? <p style={{ ...card, borderColor: '#fecaca', background: '#fef2f2', color: '#b91c1c' }}><b>Sent back:</b> {report.return_reason}</p> : null}
      {status === 'submitted' && !checker ? <p style={{ ...card, background: '#fffbeb', borderColor: '#fde68a' }}>Waiting for {checkersOf(project) || 'an admin'} to check it.</p> : null}
      {status === 'approved' ? <p style={{ ...card, background: '#ecfdf5', borderColor: '#a7f3d0' }}>Approved by {report?.approved_by_name}{report?.approved_at ? `, ${dateTimeOf(new Date(report.approved_at))}` : ''}. The client sees it in the client portal. {checker ? 'A change you save puts it back to draft.' : 'Only those who check it can change it now.'}</p> : null}

      <fieldset disabled={locked} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <div style={card}>
          <div className="pmc-stop">
            <label style={{ width: 190 }}><span style={label}>Status date (weekly cut-off)</span><DateInput value={date} ariaLabel="Status date" onChange={(v) => { if (v) { setDate(v); setDirty(true) } }} /></label>
            <button type="button" className="btn btn-secondary" disabled={filling} onClick={() => void fill()} title="Actual start / finish and % complete from the approved DPRs up to the status date"><Download size={15} /> {filling ? 'Filling…' : 'Fill from DPRs'}</button>
            <button type="button" className="btn btn-secondary" disabled={reading} onClick={() => fileRef.current?.click()} title="The schedule Excel (Project_Schedule format)"><Upload size={15} /> {reading ? 'Reading…' : 'Pick Excel'}</button>
            <input ref={fileRef} type="file" accept=".xlsx" hidden onChange={(e) => void pickExcel(e.target.files?.[0])} />
            <button type="button" className="btn btn-secondary" onClick={downloadExcel}><FileSpreadsheet size={15} /> Download Excel</button>
          </div>
          {empty ? (
            <div className="pmc-start">
              <b>Start the schedule</b>
              <span>Pick the schedule Excel (the Project_Schedule format: ID, Activity, Responsible, Predecessor, Baseline start / finish …), or start from the Kalyani list and change it here.</span>
              <div>
                <button type="button" className="btn btn-primary" disabled={reading} onClick={() => fileRef.current?.click()}><Upload size={15} /> Pick Excel</button>
                <button type="button" className="btn btn-secondary" onClick={() => up((s) => ({ ...templateSchedule(), prepared_by: s.prepared_by, reviewed_by: s.reviewed_by }))}>Start from the Kalyani list</button>
              </div>
            </div>
          ) : null}
          <div className="pmc-kpis">
            {kpi('Week No.', wk ?? '-')}
            {kpi('Planned progress', pct(all.planned) || '-')}
            {kpi('Actual progress', pct(all.actual) || '-', all.actual !== null && all.planned !== null && all.actual < all.planned ? '#b91c1c' : '#047857')}
            {kpi('Completed', all.counts.Completed, STATUS_TONE.Completed)}
            {kpi('In progress', all.counts['In progress'], STATUS_TONE['In progress'])}
            {kpi('Delayed', all.counts.Delayed, STATUS_TONE.Delayed)}
            {kpi('Critical delayed', all.criticalDelayed, STATUS_TONE.Delayed)}
            {kpi('Dates awaited', all.counts['Dates TBC'], STATUS_TONE['Dates TBC'])}
          </div>
        </div>

        <div style={card}>
          <h3 style={{ ...head, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>Baseline &amp; progress schedule
            <span style={hint}>Type the actual dates and % complete each week · Plan days, Planned %, delays and Status are worked out</span>
            {baselineApproved ? <button type="button" className="ghost-button" style={{ marginLeft: 'auto', fontSize: '.8rem' }}
              onClick={() => { if (baseOpen || window.confirm('The baseline was approved by the Client. Change the baseline dates only as a new revision (write it below). Unlock them?')) setBaseOpen(!baseOpen) }}>
              {baseOpen ? <><Lock size={14} /> Lock baseline</> : <><Unlock size={14} /> Unlock baseline</>}</button> : null}
          </h3>
          <div style={{ overflowX: 'auto' }}>
            <table className="pmc-stbl">
              <thead><tr>
                <th style={{ width: 44 }}>ID</th><th style={{ minWidth: 320 }}>Activity</th><th style={{ minWidth: 180 }}>Responsible</th><th style={{ minWidth: 100 }}>Predecessor</th>
                <th style={{ width: 48 }}>Plan days</th><th style={{ width: 128 }}>Baseline start</th><th style={{ width: 128 }}>Baseline finish</th>
                <th style={{ width: 128 }}>Actual start</th><th style={{ width: 128 }}>Actual finish</th><th style={{ width: 66 }}>% Complete</th><th style={{ width: 58 }}>Planned %</th>
                <th style={{ width: 52 }}>Start delay</th><th style={{ width: 52 }}>Finish delay</th><th style={{ width: 92 }}>Status</th><th style={{ width: 50 }}>Critical</th><th style={{ minWidth: 180 }}>Remarks / Hold point</th><th style={{ width: 96 }} />
              </tr></thead>
              <tbody>
                {d.activities.map((a, i) => {
                  const c = calc[i]
                  const tools = (
                    <td className="x">
                      <button type="button" className="icon-button" title="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={13} /></button>
                      <button type="button" className="icon-button" title="Move down" disabled={i === d.activities.length - 1} onClick={() => move(i, 1)}><ArrowDown size={13} /></button>
                      <button type="button" className="icon-button" title="Add an activity under this" onClick={() => insert(i)}><Plus size={13} /></button>
                      <button type="button" className="icon-button" title="Remove" onClick={() => remove(i)}><X size={13} /></button>
                    </td>
                  )
                  if (a.group) {
                    return (
                      <tr key={i} className="grp">
                        <td data-label="Group" className="c" style={{ fontWeight: 700 }}>{a.id}</td>
                        <td colSpan={3} className="wide" data-label="Group"><input className="input" value={a.name} aria-label="Group name" onChange={(e) => setAct(i, { name: e.target.value })} /></td>
                        <td className="c" data-label="Plan days">{c.days ?? ''}</td>
                        <td className="c" data-label="Start">{dmy(c.start)}</td><td className="c" data-label="Finish">{dmy(c.finish)}</td>
                        <td className="c hide-phone" /><td className="c hide-phone" />
                        <td className="c" data-label="% Complete">{pct(c.actual)}</td><td className="c" data-label="Planned %">{pct(c.planned)}</td>
                        <td colSpan={5} className="hide-phone" />
                        {tools}
                      </tr>
                    )
                  }
                  return (
                    <tr key={i}>
                      <td data-label="ID" className="c" style={{ fontWeight: 600, color: '#475569', whiteSpace: 'nowrap' }}>{a.id}</td>
                      <td className="wide" data-label="Activity"><input className="input" value={a.name} aria-label={`Activity ${a.id}`} onChange={(e) => setAct(i, { name: e.target.value })} /></td>
                      <td data-label="Responsible"><input className="input" value={a.responsible} aria-label={`Responsible ${a.id}`} onChange={(e) => setAct(i, { responsible: e.target.value })} /></td>
                      <td data-label="Predecessor"><input className="input" value={a.pred} aria-label={`Predecessor ${a.id}`} onChange={(e) => setAct(i, { pred: e.target.value })} /></td>
                      <td className="c" data-label="Plan days">{c.days ?? ''}</td>
                      <td data-label="Baseline start">{dateBox(a.b_start, (v) => setAct(i, { b_start: v }), `Baseline start ${a.id}`, !baseOpen)}</td>
                      <td data-label="Baseline finish">{dateBox(a.b_finish, (v) => setAct(i, { b_finish: v }), `Baseline finish ${a.id}`, !baseOpen)}</td>
                      <td data-label="Actual start">{dateBox(a.a_start, (v) => setAct(i, { a_start: v }), `Actual start ${a.id}`)}</td>
                      <td data-label="Actual finish">{dateBox(a.a_finish, (v) => setAct(i, { a_finish: v, pct: v ? '100' : a.pct }), `Actual finish ${a.id}`)}</td>
                      <td data-label="% Complete"><input className="input" inputMode="decimal" value={a.pct} placeholder="0" aria-label={`% complete ${a.id}`} onChange={(e) => setAct(i, { pct: pctIn(e.target.value) })} /></td>
                      <td className="c" data-label="Planned %">{pct(c.planned)}</td>
                      <td className="c" data-label="Start delay">{delayText(c.startDelay)}</td>
                      <td className="c" data-label="Finish delay">{delayText(c.finishDelay)}</td>
                      <td className="c" data-label="Status"><b style={{ color: STATUS_TONE[c.status ?? ''] ?? '#475569', fontSize: '.8rem', whiteSpace: 'nowrap' }}>{c.status}</b></td>
                      <td className="c" data-label="Critical"><input type="checkbox" checked={a.critical} aria-label={`Critical ${a.id}`} onChange={(e) => setAct(i, { critical: e.target.checked })} /></td>
                      <td className="wide" data-label="Remarks / Hold point"><input className="input" value={a.remarks} aria-label={`Remarks ${a.id}`} onChange={(e) => setAct(i, { remarks: e.target.value })} /></td>
                      {tools}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button type="button" className="ghost-button" style={addLine} onClick={() => insert(d.activities.length - 1)}><Plus size={14} /> Another activity</button>
            <button type="button" className="ghost-button" style={addLine} onClick={() => insert(d.activities.length - 1, true)}><Plus size={14} /> Another group</button>
          </div>
        </div>

        <div style={card}>
          <h3 style={head}>Notes<span style={hint}>Printed under the schedule</span></h3>
          {d.notes.map((n, i) => (
            <div key={i} style={{ display: 'flex', gap: 6, marginBottom: 6, alignItems: 'flex-start' }}>
              <span style={{ width: 22, paddingTop: 8, color: '#64748b', fontSize: '.85rem' }}>{i + 1}.</span>
              <textarea className="input" rows={2} style={{ flex: 1, resize: 'vertical', fontFamily: 'inherit' }} value={n} aria-label={`Note ${i + 1}`} onChange={(e) => up((x) => { x.notes[i] = e.target.value; return x })} />
              <button type="button" className="icon-button" title="Remove" onClick={() => up((x) => { x.notes.splice(i, 1); return x })}><X size={14} /></button>
            </div>
          ))}
          <button type="button" className="ghost-button" style={addLine} onClick={() => up((x) => ({ ...x, notes: [...x.notes, ''] }))}><Plus size={14} /> Another note</button>
          <div className="pmc-sgrid" style={{ marginTop: 16 }}>
            <label><span style={label}>Prepared by – PMC Project Manager</span><input className="input" value={d.prepared_by} onChange={(e) => up((x) => ({ ...x, prepared_by: e.target.value }))} /></label>
            <label><span style={label}>Reviewed by – PMC Senior Project Manager</span><input className="input" value={d.reviewed_by} onChange={(e) => up((x) => ({ ...x, reviewed_by: e.target.value }))} /></label>
            <label><span style={label}>Revision</span><input className="input" placeholder="R0" value={d.revision} onChange={(e) => up((x) => ({ ...x, revision: e.target.value }))} /></label>
            <label><span style={label}>Revision date</span><DateInput value={d.revision_date} ariaLabel="Revision date" onChange={(v) => up((x) => ({ ...x, revision_date: v }))} /></label>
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

const SCHED_CSS = `
.pmc-stop{display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end}
.pmc-start{display:grid;gap:8px;margin-top:14px;padding:14px;border:1px dashed #93c5fd;border-radius:10px;background:#eff6ff;color:#1e3a8a;font-size:.88rem}
.pmc-start div{display:flex;gap:8px;flex-wrap:wrap}
.pmc-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:8px;margin-top:14px}
.pmc-kpi{border:1px solid #e2e8f0;border-radius:8px;padding:8px 10px;background:#f8fafc}
.pmc-kpi small{display:block;font-size:.7rem;color:#64748b;text-transform:uppercase;letter-spacing:.03em}
.pmc-kpi b{font-size:1.15rem;color:#0b2a63}
.pmc-sgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr));gap:10px}
.pmc-stbl{width:100%;border-collapse:collapse;min-width:1500px}
.pmc-stbl th{background:#f8fafc;color:#475569;font-size:.68rem;font-weight:600;text-transform:uppercase;letter-spacing:.03em;padding:6px 4px;border:1px solid #e2e8f0;text-align:center;position:sticky;top:0}
.pmc-stbl td{border:1px solid #e2e8f0;padding:3px;vertical-align:middle;font-size:.84rem}
.pmc-stbl td.c{text-align:center;color:#475569}
.pmc-stbl tr.grp td{background:#eef2fb;font-weight:700;color:#0b2a63}
.pmc-stbl tr.grp .input{font-weight:700;color:#0b2a63;background:#f8fafc}
.pmc-stbl .input{width:100%;min-width:0;padding:4px 6px;font-size:.84rem}
.pmc-stbl input[type=date].input{padding:4px 3px;font-size:.8rem}
.pmc-stbl input:disabled{background:#f1f5f9;color:#64748b}
.pmc-stbl td.x{white-space:nowrap;text-align:center}
.pmc-stbl td.x .icon-button{width:22px;height:22px;padding:0}
@media (max-width:768px){
  .pmc-stbl{min-width:0;border:0}
  .pmc-stbl thead{display:none}
  .pmc-stbl,.pmc-stbl tbody{display:block;width:100%}
  .pmc-stbl tr{position:relative;display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:12px;padding-top:40px;margin-bottom:10px;border:1px solid #e2e8f0;border-radius:14px;background:#f8fafc}
  .pmc-stbl tr.grp{background:#eef2fb}
  .pmc-stbl td{display:block;border:0;padding:0;min-width:0;text-align:left!important}
  .pmc-stbl td[data-label]::before{content:attr(data-label);display:block;margin-bottom:4px;font-size:.72rem;font-weight:600;color:#64748b;text-transform:uppercase;letter-spacing:.03em}
  .pmc-stbl td.wide{grid-column:1/-1}
  .pmc-stbl td.hide-phone{display:none}
  .pmc-stbl td.x{position:absolute;top:6px;right:6px}
  .pmc-stbl td.x .icon-button{width:30px;height:30px}
  .pmc-stbl .input{font-size:16px;min-height:40px}
  .pmc-stop>label,.pmc-stop>.btn{flex:1 1 140px;width:auto!important;min-height:44px}
}
`
