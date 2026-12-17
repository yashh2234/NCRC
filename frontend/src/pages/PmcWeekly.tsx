/**
 * PMC Weekly Progress Reports: the list of a project's weekly reports and the form of one (format Rev 1). Most of it is
 * filled from the week's approved DPRs ("Fill from DPRs"), the rest is typed; every list starts with 2 lines, more with "+".
 */
import { useFormDraft } from '../components/FormDraft'
import { useEffect, useState } from 'react'
import { ArrowLeft, Check, Download, Pencil, Plus, Printer, Save, Send, Trash2, Undo2, X } from 'lucide-react'
import { MACHINES, MAN_CATEGORIES, WORK_PACKAGES, dmy, manColLabel, todayIso, total, type PmcIndex, type PmcProject } from '../lib/pmc'
import {
  DAY_NAMES, IMPACTS, OVERALL, addDays, daysPresent, dprPhotos, emptyBill, emptyIssue, emptyLook, emptyMaterial, emptyMilestone, emptyPhoto,
  emptyWork, emptyWpr, fillFromDprs, weekDays, weekStartOf, normalizeWpr, observations, variance, weekNo, wprApi,
  type Mark, type WPhoto, type WeekDprs, type Wpr, type WprData, type WprRow,
} from '../lib/pmcWeekly'
import { openWprPrint, wprPrintInput } from '../lib/pmcWeeklyPrint'
import { photoBlob } from '../lib/pmc'
import { ComboInput } from '../components/ComboInput'
import { DateInput } from '../components/DateInput'
import { NoLink } from '../components/NoLink'
import { Pick, StatusChip } from '../components/PmcUi'
import { addLine, canCheck, card, checkersOf, head, hint, label, page, tone, useFormBack } from '../lib/pmcUi'
import { dateTimeOf } from '../lib/time'
import { useMobileLayout } from '../mobile/useMobile'
import { ChevronRight } from 'lucide-react'
import { showSaved } from '../lib/toast'

const period = (r: Pick<WprRow, 'week_start' | 'week_end'>) => `${dmy(r.week_start).slice(0, 5)} – ${dmy(r.week_end)}`


// ---------------------------------------------------------------- list

export function WeeklyList({ project, me, busy, onOpen, onNew }: {
  project: PmcProject; me: PmcIndex['me']; busy: boolean; onOpen: (r: WprRow) => void; onNew: (weekStart: string, taken: WprRow[]) => void
}) {
  const [list, setList] = useState<WprRow[] | null>(null)
  const [error, setError] = useState('')
  const [printing, setPrinting] = useState(0)
  const [phone] = useMobileLayout()
  useEffect(() => {
    let live = true
    wprApi.list(project.id).then((l) => { if (live) { setList(l); setError('') } }).catch((e: Error) => { if (live) setError(e.message || 'Could not load the weekly reports') })
    return () => { live = false }
  }, [project.id])

  const print = async (r: WprRow) => {
    const target = window.open('', '_blank')
    setPrinting(r.id)
    try {
      const full = await wprApi.get(r.id)
      await openWprPrint(wprPrintInput(project, full, normalizeWpr(full.data, project)), target)
    } catch (e) {
      target?.close()
      window.alert((e as Error).message || 'Could not open the report')
    } finally {
      setPrinting(0)
    }
  }
  const remove = async (r: WprRow) => {
    if (!window.confirm(`Delete ${r.report_no} (${period(r)})? This cannot be undone.`)) return
    try {
      await wprApi.remove(r.id)
      setList((l) => (l ?? []).filter((x) => x.id !== r.id))
    } catch (e) {
      window.alert((e as Error).message || 'Could not delete the report')
    }
  }
  // The last full week is the usual one to report; this week when the project started this week
  // or last week has its report already
  const thisWeek = weekStartOf(todayIso(), project.start_date)
  const prevWeek = addDays(thisWeek, -7)
  const lastWeek = (project.start_date && prevWeek < project.start_date) || (list ?? []).some((r) => r.week_start === prevWeek) ? thisWeek : prevWeek
  const toCheck = (list ?? []).filter((r) => r.status === 'submitted').length

  return (
    <>
      <div className="surface-heading" style={{ flexWrap: 'wrap', gap: 10 }}>
        <div>
          <p className="section-label">{project.short_name}</p>
          <h2>Weekly Progress Reports ({list?.length ?? 0}){toCheck && canCheck(me, project) ? <span style={{ ...hint, color: '#b45309', fontWeight: 600 }}>{toCheck} to check</span> : null}</h2>
        </div>
        <button type="button" className="btn btn-primary" disabled={busy || !project.is_active || !list} onClick={() => onNew(lastWeek, list ?? [])}><Plus size={16} /> New weekly report</button>
      </div>
      {error ? <p style={{ color: '#b91c1c' }}>{error}</p> : null}
      {phone ? (
        <div className="pmc-cards">
          {!list || list.length === 0 ? <p className="empty-state">{!list ? 'Loading…' : 'No weekly reports yet. Tap “New weekly report”.'}</p> : list.map((r) => (
            <div key={r.id} className="pmc-card">
              <button type="button" className="pmc-card__main" disabled={busy} onClick={() => onOpen(r)}>
                <b>{r.report_no || 'WPR'} · {period(r)}</b>
                <span style={{ justifySelf: 'end' }}><StatusChip status={r.status} /></span>
                <small>{[r.week_no ? `Week ${r.week_no}` : '', r.submitted_by_name || r.created_by_name].filter(Boolean).join(' · ')}{r.status === 'approved' && r.approved_by_name ? <><br />Checked by {r.approved_by_name}</> : null}</small>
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
        <table className="data-table" style={{ minWidth: 720 }}>
          <thead><tr><th>Report No.</th><th>Week</th><th>Week No.</th><th>Status</th><th>Prepared by</th><th>Checked by</th><th>Actions</th></tr></thead>
          <tbody>
            {!list || list.length === 0 ? (
              <tr><td colSpan={7} className="empty-state">{!list ? 'Loading…' : 'No weekly reports yet. Click “New weekly report”.'}</td></tr>
            ) : list.map((r) => (
              <tr key={r.id}>
                <td style={{ whiteSpace: 'nowrap' }}><NoLink title="Open" onClick={() => onOpen(r)}>{r.report_no || 'Open'}</NoLink></td>
                <td style={{ whiteSpace: 'nowrap' }}>{period(r)}</td>
                <td>{r.week_no ?? '-'}</td>
                <td><StatusChip status={r.status} />{r.status === 'returned' && r.return_reason ? <div style={{ fontSize: '0.75rem', color: '#b91c1c', maxWidth: 220 }}>{r.return_reason}</div> : null}</td>
                <td>{r.submitted_by_name || r.created_by_name || '-'}</td>
                <td>{r.status === 'approved' ? `${r.approved_by_name}${r.approved_at ? `, ${dateTimeOf(new Date(r.approved_at))}` : ''}` : '-'}</td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <button className="icon-button" type="button" title="Edit" disabled={busy} onClick={() => onOpen(r)}><Pencil size={16} /></button>
                  <button className="icon-button" type="button" title="Print / PDF" disabled={printing === r.id} onClick={() => void print(r)}><Printer size={16} /></button>
                  {r.status !== 'approved' || me.is_admin ? <button className="icon-button" type="button" title="Delete" onClick={() => void remove(r)}><Trash2 size={16} /></button> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>}
    </>
  )
}

// ---------------------------------------------------------------- form

type Col<T> = { key: keyof T & string; label: string; width: number | string; kind?: 'text' | 'num' | 'date' | 'area' | 'package'; options?: ReadonlyArray<{ v: string; l: string }>; multi?: boolean; placeholder?: string }

/** A list of lines as a table of boxes; "+" adds a line, × takes one off (2 stay) */
function Lines<T extends object>({ rows, cols, onChange, make, addLabel, packages, numbered = true }: {
  rows: T[]; cols: Array<Col<T>>; onChange: (rows: T[]) => void; make: () => T; addLabel: string; packages?: string[]; numbered?: boolean
}) {
  const set = (i: number, k: keyof T, value: unknown) => onChange(rows.map((r, j) => (j === i ? { ...r, [k]: value } : r)))
  return (
    <>
      <div style={{ overflowX: 'auto' }}>
        <table className="pmc-wtbl pmc-wtbl--cards">
          <thead><tr>{numbered ? <th style={{ width: 30 }}>#</th> : null}{cols.map((c) => <th key={c.key} style={{ width: c.width }}>{c.label}</th>)}<th style={{ width: 34 }} /></tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                {numbered ? <td className="n" data-no={i + 1}>{i + 1}</td> : null}
                {cols.map((c, ci) => {
                  const wide = ci === 0 || c.kind === 'area' || c.kind === 'package' || Boolean(c.options) ? 'wide' : undefined
                  const value = (r as Record<string, unknown>)[c.key]
                  const aria = `${c.label} ${i + 1}`
                  if (c.options) {
                    return <td key={c.key} className={wide} data-label={c.label}><Pick multi={c.multi} options={c.options as Array<{ v: string; l: string }>} value={(c.multi ? value : String(value ?? '')) as string | string[]} onChange={(x) => set(i, c.key, x)} /></td>
                  }
                  if (c.kind === 'date') return <td key={c.key} className={wide} data-label={c.label}><DateInput value={String(value ?? '')} ariaLabel={aria} onChange={(x) => set(i, c.key, x)} /></td>
                  if (c.kind === 'package') {
                    return <td key={c.key} className={wide} data-label={c.label}><ComboInput value={String(value ?? '')} options={packages ?? []} other="Other / Custom" otherPlaceholder="Type the work package" placeholder="Pick or type" ariaLabel={aria} onChange={(x) => set(i, c.key, x)} /></td>
                  }
                  if (c.kind === 'area') return <td key={c.key} className={wide} data-label={c.label}><textarea className="input" rows={2} aria-label={aria} placeholder={c.placeholder} value={String(value ?? '')} onChange={(e) => set(i, c.key, e.target.value)} /></td>
                  return <td key={c.key} className={wide} data-label={c.label}><input className="input" aria-label={aria} placeholder={c.placeholder} inputMode={c.kind === 'num' ? 'decimal' : undefined} value={String(value ?? '')} onChange={(e) => set(i, c.key, e.target.value)} /></td>
                })}
                <td className="x">{rows.length > 2 ? <button type="button" className="icon-button" title="Remove line" onClick={() => onChange(rows.filter((_, j) => j !== i))}><X size={14} /></button> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" className="ghost-button" style={addLine} onClick={() => onChange([...rows, make()])}><Plus size={14} /> {addLabel}</button>
    </>
  )
}

/** Short points (executive summary): 2 to start, more with "+" */
function Points({ title, list, onChange }: { title: string; list: string[]; onChange: (l: string[]) => void }) {
  return (
    <div>
      <span style={label}>{title}</span>
      {list.map((x, i) => (
        <div key={i} style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 6 }}>
          <b style={{ width: 18, color: '#64748b' }}>{i + 1}.</b>
          <input className="input" value={x} aria-label={`${title} ${i + 1}`} onChange={(e) => onChange(list.map((y, j) => (j === i ? e.target.value : y)))} />
          {list.length > 2 ? <button type="button" className="icon-button" title="Remove" onClick={() => onChange(list.filter((_, j) => j !== i))}><X size={14} /></button> : null}
        </div>
      ))}
      <button type="button" className="ghost-button" style={{ padding: '2px 8px', fontSize: '.8rem' }} onClick={() => onChange([...list, ''])}><Plus size={13} /> Another point</button>
    </div>
  )
}

function Thumb({ photo }: { photo: WPhoto }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    let url = ''
    if (photo.file && photo.report_id) photoBlob(photo.file, photo.report_id).then((b) => { url = URL.createObjectURL(b); setSrc(url) }).catch(() => setSrc(''))
    return () => { if (url) URL.revokeObjectURL(url) }
  }, [photo.file, photo.report_id])
  return src ? <img src={src} alt="" style={{ width: '100%', height: 130, objectFit: 'cover', borderRadius: 6, display: 'block' }} /> : <div className="pmc-nophoto" style={{ height: 130 }}>{photo.file ? 'Loading…' : 'No photo'}</div>
}

const MARKS: Mark[] = ['P', 'A', 'L', 'V']
const DAY_FIELDS = { dpr_no: 'DPR No.', weather: 'Weather', temp: 'Temp Min / Max', work: 'Work start – end', hours: 'Hours', safety: 'Safety observation', incident: 'Incident' } as const

export function WeeklyEditor({ project, me, initial, weekStart, onClose, onSaved }: {
  project: PmcProject; me: PmcIndex['me']; initial: Wpr | null; weekStart: string; onClose: () => void; onSaved: () => void
}) {
  const [report, setReport] = useState<Wpr | null>(initial)
  const [week, setWeek] = useState(initial?.week_start ?? weekStart)
  const [d, setD] = useState<WprData>(() => (initial ? normalizeWpr(initial.data, project) : emptyWpr(project)))
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [source, setSource] = useState<WeekDprs | null>(null)
  const [filling, setFilling] = useState(false)
  const id = report?.id ?? null
  const status = report?.status ?? 'draft'
  const checker = canCheck(me, project)
  const locked = status === 'approved' && !checker
  const back = useFormBack(() => !dirty || window.confirm('Leave without saving your changes?'), onClose)
  const up = (fn: (x: WprData) => WprData) => { setD((x) => fn(structuredClone(x))); setDirty(true) }
  // What is typed is kept on this device until it is saved (closing the app or Back keeps it)
  const draft = useFormDraft(`pmc-wpr:${initial?.id ?? `new-${project.id}`}`, { d, week }, (v) => { setD(v.d); setWeek(v.week); setDirty(true) }, { dirty })
  const set = <K extends keyof WprData>(k: K, v: WprData[K]) => up((x) => ({ ...x, [k]: v }))
  const packages = project.work_packages?.length ? project.work_packages : WORK_PACKAGES

  const fill = async (start: string, ask: boolean) => {
    if (ask && !window.confirm('Fill the header counts, team attendance, day by day, work done, manpower and materials again from this week’s approved DPRs? What you typed in those parts is replaced; the rest stays.')) return
    setFilling(true)
    try {
      const w = await wprApi.weekDprs(project.id, start)
      setSource(w)
      setD((x) => fillFromDprs(x, w, project))
      setDirty(true)
      if (!w.dprs.length) {
        if (ask) window.alert(`No approved DPRs in the week ${dmy(w.week_start)} – ${dmy(w.week_end)}.\n\nOnly approved DPRs are used. Change the week above, or approve the week's DPRs first.`)
      } else if (ask) showSaved(`Filled from ${w.dprs.length} approved DPR${w.dprs.length > 1 ? 's' : ''}`)
    } catch (e) {
      window.alert((e as Error).message || 'Could not get the week’s DPRs')
    } finally {
      setFilling(false)
    }
  }
  // A new report is filled from its week's DPRs when it opens; an open one only loads them for its photos
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!initial) void fill(week, false)
    else wprApi.weekDprs(project.id, week).then(setSource).catch(() => { /* photos only */ })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const changeWeek = (v: string) => {
    if (!v) return
    const monday = weekStartOf(v, project.start_date)
    setWeek(monday)
    setDirty(true)
    if (!initial || window.confirm('Fill this report again from the DPRs of the new week?')) void fill(monday, false)
  }

  const save = async (quiet = false): Promise<Wpr | null> => {
    if (status === 'approved' && !window.confirm('This report is approved. Saving a change puts it back to draft, and it must be checked again. Go on?')) return null
    setSaving(true)
    try {
      const body = { project_id: project.id, week_start: week, data: d }
      const saved = id ? await wprApi.update(id, body) : await wprApi.create(body)
      setReport(saved)
      setDirty(false)
      draft.clear()
      onSaved()
      if (!quiet) showSaved('Weekly report saved')
      return saved
    } catch (e) {
      window.alert((e as Error).message || 'Could not save the report')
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
      reason = (window.prompt('What should the Project Manager change?') ?? '').trim()
      if (!reason) return
    }
    setSaving(true)
    try {
      const r = what === 'submit' ? await wprApi.submit(current.id) : what === 'approve' ? await wprApi.approve(current.id) : await wprApi.sendBack(current.id, reason)
      setReport(r)
      onSaved()
      showSaved(what === 'submit' ? (checkersOf(project) ? `Sent to ${checkersOf(project)} for checking` : 'Sent for checking') : what === 'approve' ? 'Weekly report approved' : 'Sent back')
    } catch (e) {
      window.alert((e as Error).message || 'Could not do that')
    } finally {
      setSaving(false)
    }
  }

  const print = async () => {
    const target = window.open('', '_blank')
    const base = report ?? { report_no: '', status: 'draft' as const, submitted_by_name: '', created_by_name: '', submitted_at: null, approved_by_name: '', approved_at: null }
    await openWprPrint(wprPrintInput(project, { ...base, week_start: week }, d), target)
  }

  const days7 = weekDays(week)
  const rawWeek = weekNo(project.start_date, week)
  // A week before the start date has no number
  const autoWeek = rawWeek !== null && rawWeek > 0 ? rawWeek : null
  const wk = d.week_no ? Number(d.week_no) : autoWeek
  const choices = source ? dprPhotos(source, project) : []
  const pickPhoto = (slot: number, value: string) => up((x) => {
    const found = choices.find((c) => `${c.report_id}/${c.file}` === value)
    x.photos[slot] = found ? { ...found } : emptyPhoto()
    return x
  })
  const n = (v: string) => v.replace(/[^\d.,-]/g, '')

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
      <style>{WEEKLY_CSS}</style>
      <div className="pmc-top" style={{ position: 'sticky', top: 0, zIndex: 3, ...card, padding: '10px 14px', boxShadow: '0 2px 8px rgba(15,23,42,.06)' }}>
        <div className="pmc-back"><button type="button" className="ghost-button" onClick={back}><ArrowLeft size={16} /> Back</button></div>
        <div className="pmc-title" style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'center' }}>
          <b style={{ color: '#0b2a63', whiteSpace: 'nowrap' }}>{report?.report_no || 'New weekly report'} · {dmy(week).slice(0, 5)} – {dmy(addDays(week, 6))}{wk !== null ? ` · Week ${wk}` : ''}</b>
          <StatusChip status={status} />
        </div>
        <div className="pmc-acts" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>{actions}</div>
      </div>
      {draft.banner}
      {status === 'returned' && report?.return_reason ? <p style={{ ...card, borderColor: '#fecaca', background: '#fef2f2', color: '#b91c1c' }}><b>Sent back:</b> {report.return_reason}</p> : null}
      {status === 'submitted' && !checker ? <p style={{ ...card, background: '#fffbeb', borderColor: '#fde68a' }}>Waiting for {checkersOf(project) || 'an admin'} to check it.</p> : null}
      {status === 'approved' ? <p style={{ ...card, background: '#ecfdf5', borderColor: '#a7f3d0' }}>Approved by {report?.approved_by_name}{report?.approved_at ? `, ${dateTimeOf(new Date(report.approved_at))}` : ''}. The client sees it in the client portal. {checker ? 'A change you save puts it back to draft.' : 'Only those who check the reports can change it now.'}</p> : null}

      <fieldset disabled={locked} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <div style={card}>
          <div className="pmc-wtop">
            <label style={{ width: 190 }}><span style={label}>Week (7 days from the start date)</span><DateInput value={week} ariaLabel="Week" onChange={changeWeek} /></label>
            <label style={{ width: 110 }}><span style={label}>Week No.</span>
              <input className="input" inputMode="numeric" placeholder={autoWeek !== null ? String(autoWeek) : ''} value={d.week_no || (autoWeek !== null ? String(autoWeek) : '')}
                onChange={(e) => { const v = e.target.value.replace(/\D/g, '').slice(0, 4); set('week_no', v === String(autoWeek ?? '') ? '' : v) }} /></label>
            <button type="button" className="btn btn-secondary" disabled={filling} onClick={() => void fill(week, true)} title="From this week's approved DPRs"><Download size={15} /> {filling ? 'Filling…' : 'Fill from DPRs'}</button>
            <span style={{ ...hint, marginLeft: 0, color: source && !source.dprs.length ? '#b45309' : undefined }}>{source ? (source.dprs.length ? `${source.dprs.length} approved DPR${source.dprs.length === 1 ? '' : 's'} this week (${source.dprs.map((r) => r.report_no).join(', ')})` : 'No approved DPRs in this week: only approved DPRs are used. Choose another week or approve the DPRs first.') : ''}</span>
          </div>
          <div className="pmc-wgrid" style={{ marginTop: 14 }}>
            <label style={{ gridColumn: 'span 2' }}><span style={label}>Contractor(s)</span><input className="input" value={d.contractor} onChange={(e) => set('contractor', e.target.value)} /></label>
            <label><span style={label}>DPRs covered: from</span><input className="input" value={d.dpr_from} onChange={(e) => set('dpr_from', e.target.value)} /></label>
            <label><span style={label}>to</span><input className="input" value={d.dpr_to} onChange={(e) => set('dpr_to', e.target.value)} /></label>
            <label><span style={label}>Days worked (of 7)</span><input className="input" inputMode="numeric" value={d.days_worked} onChange={(e) => set('days_worked', n(e.target.value))} /></label>
            <label><span style={label}>Days lost</span><input className="input" inputMode="numeric" value={d.days_lost} onChange={(e) => set('days_lost', n(e.target.value))} /></label>
            <label><span style={label}>Days lost: reason</span><input className="input" placeholder="Weather / other" value={d.lost_reason} onChange={(e) => set('lost_reason', e.target.value)} /></label>
            <label><span style={label}>Incidents (week)</span><input className="input" inputMode="numeric" placeholder="0 = Nil" value={d.incidents} onChange={(e) => set('incidents', n(e.target.value))} /></label>
          </div>
          <div className="pmc-wtop" style={{ marginTop: 14 }}>
            <div><span style={label}>Overall Status</span><Pick options={OVERALL.map((o) => ({ v: o.v, l: o.l }))} value={d.overall} onChange={(v) => set('overall', v as WprData['overall'])} /></div>
            <div><span style={label}>Overall progress % (Planned / Actual){variance(d.planned_pct, d.actual_pct) ? <b style={{ marginLeft: 6, color: variance(d.planned_pct, d.actual_pct).startsWith('-') ? '#b91c1c' : '#047857' }}>Variance {variance(d.planned_pct, d.actual_pct)} %</b> : null}</span>
              <span className="pmc-pct"><input className="input" placeholder="Planned" inputMode="decimal" value={d.planned_pct} onChange={(e) => set('planned_pct', n(e.target.value))} />
                <input className="input" placeholder="Actual" inputMode="decimal" value={d.actual_pct} onChange={(e) => set('actual_pct', n(e.target.value))} /></span></div>
            <div><span style={label}>Progress this week % (Planned / Actual)</span>
              <span className="pmc-pct"><input className="input" placeholder="Planned" inputMode="decimal" value={d.week_planned_pct} onChange={(e) => set('week_planned_pct', n(e.target.value))} />
                <input className="input" placeholder="Actual" inputMode="decimal" value={d.week_actual_pct} onChange={(e) => set('week_actual_pct', n(e.target.value))} /></span></div>
          </div>
        </div>

        <div style={card}>
          <h3 style={head}>01 · Executive summary<span style={hint}>Short points</span></h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
            <Points title="Key achievements this week" list={d.achievements} onChange={(l) => set('achievements', l)} />
            <Points title="Main concerns / risks" list={d.concerns} onChange={(l) => set('concerns', l)} />
            <Points title="Decisions needed from Client" list={d.decisions} onChange={(l) => set('decisions', l)} />
          </div>
        </div>

        <div style={card}>
          <h3 style={head}>02 · PMC team attendance<span style={hint}>From the DPRs · P Present, A Absent, L Leave, V Visited (tap to change)</span></h3>
          <div style={{ overflowX: 'auto' }}>
            <table className="pmc-wtbl pmc-wtbl--cards pmc-wtbl--team">
              <thead><tr><th style={{ width: 150 }}>Position</th><th style={{ width: 150 }}>Name</th>{days7.map((x) => <th key={x} style={{ width: 44 }}>{x}</th>)}<th style={{ width: 70 }}>Present</th><th>Substitute / Remarks</th><th style={{ width: 34 }} /></tr></thead>
              <tbody>
                {d.team.map((t, i) => (
                  <tr key={i}>
                    <td className="wide" data-label="Position"><input className="input" value={t.position} aria-label={`Position ${i + 1}`} onChange={(e) => up((x) => { x.team[i].position = e.target.value; return x })} /></td>
                    <td className="wide" data-label="Name"><input className="input" value={t.name} aria-label={`Name ${i + 1}`} onChange={(e) => up((x) => { x.team[i].name = e.target.value; return x })} /></td>
                    {t.days.map((m, k) => (
                      <td key={k} className="c" data-label={days7[k]}><button type="button" className={`pmc-mark pmc-mark--${m || 'none'}`} aria-label={`${t.name || t.position} ${days7[k]}`}
                        onClick={() => up((x) => { const cur = MARKS.indexOf(x.team[i].days[k] as Mark); x.team[i].days[k] = cur === MARKS.length - 1 ? '' : MARKS[cur + 1]; return x })}>{m || '–'}</button></td>
                    ))}
                    <td className="c wide pres" data-label="Days present"><b>{daysPresent(t)} / 7</b></td>
                    <td className="wide" data-label="Substitute / Remarks"><input className="input" value={t.remarks} aria-label={`Remarks ${i + 1}`} onChange={(e) => up((x) => { x.team[i].remarks = e.target.value; return x })} /></td>
                    <td className="x">{d.team.length > 1 ? <button type="button" className="icon-button" title="Remove line" onClick={() => up((x) => ({ ...x, team: x.team.filter((_, j) => j !== i) }))}><X size={14} /></button> : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 10, alignItems: 'flex-end' }}>
            <button type="button" className="ghost-button" style={{ ...addLine, margin: 0 }} onClick={() => up((x) => ({ ...x, team: [...x.team, { position: 'Site Engineer', name: '', days: DAY_NAMES.map(() => '' as Mark), remarks: '' }] }))}><Plus size={14} /> Another person</button>
            <label style={{ width: 150 }}><span style={label}>Senior PM visits</span><input className="input" inputMode="numeric" value={d.spm_visits} onChange={(e) => set('spm_visits', n(e.target.value))} /></label>
            <label style={{ width: 200 }}><span style={label}>Visit report no.</span><input className="input" value={d.spm_visit_ref} onChange={(e) => set('spm_visit_ref', e.target.value)} /></label>
          </div>
        </div>

        <div style={card}>
          <h3 style={head}>03 · Site conditions & safety – day by day<span style={hint}>From the DPR headers · Observations: {observations(d.days)}</span></h3>
          <div style={{ overflowX: 'auto' }}>
            <table className="pmc-wtbl pmc-wtbl--cards">
              <thead><tr><th style={{ width: 70 }}>Day</th><th style={{ width: 110 }}>DPR No.</th><th>Weather</th><th style={{ width: 100 }}>Temp Min / Max</th><th style={{ width: 120 }}>Work start – end</th><th style={{ width: 70 }}>Hours</th><th>Safety observation</th><th>Incident</th></tr></thead>
              <tbody>
                {d.days.map((x, i) => (
                  <tr key={i}>
                    <td className="wide day"><b>{days7[i]}</b> <small style={{ color: '#64748b' }}>{dmy(addDays(week, i)).slice(0, 5)}</small></td>
                    {(['dpr_no', 'weather', 'temp', 'work', 'hours', 'safety', 'incident'] as const).map((k) => (
                      <td key={k} className={k === 'safety' || k === 'incident' || k === 'weather' ? 'wide' : undefined} data-label={DAY_FIELDS[k]}><input className="input" aria-label={`${days7[i]} ${DAY_FIELDS[k]}`} value={x[k]} onChange={(e) => up((y) => { y.days[i][k] = e.target.value; return y })} /></td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div style={card}>
          <h3 style={head}>04 · Work package progress<span style={hint}>Work done and quantities from the DPRs (Cum. = all approved DPRs to the week’s end); Plan % from the Project Schedule</span></h3>
          <Lines rows={d.work} onChange={(l) => set('work', l)} make={emptyWork} addLabel="Another work package" packages={packages}
            cols={[
              { key: 'package', label: 'Work package', width: 210, kind: 'package' },
              { key: 'done', label: 'Work done this week', width: 260, kind: 'area' },
              { key: 'qty', label: 'Qty (week)', width: 80, kind: 'num' },
              { key: 'unit', label: 'Unit', width: 70 },
              { key: 'cum', label: 'Cum. qty', width: 80, kind: 'num' },
              { key: 'plan', label: 'Plan %', width: 70, kind: 'num' },
              { key: 'actual', label: 'Actual %', width: 70, kind: 'num' },
              { key: 'status', label: 'Status', width: 170, options: [{ v: 'on_time', l: 'On time' }, { v: 'delayed', l: 'Delayed' }] },
            ]} />
        </div>

        <div style={card}>
          <h3 style={head}>05 · Key milestones<span style={hint}>Baseline from the contractor & supplier schedules; days late from the forecast</span></h3>
          <Lines rows={d.milestones} onChange={(l) => set('milestones', l)} make={emptyMilestone} addLabel="Another milestone"
            cols={[
              { key: 'name', label: 'Milestone', width: 240 },
              { key: 'baseline', label: 'Baseline', width: 150, kind: 'date' },
              { key: 'forecast', label: 'Forecast', width: 150, kind: 'date' },
              { key: 'status', label: 'Status', width: 230, options: [{ v: 'done', l: 'Done' }, { v: 'on_track', l: 'On track' }, { v: 'late', l: 'Late' }] },
              { key: 'reason', label: 'Reason / recovery action', width: 240 },
            ]} />
        </div>

        <div style={card}>
          <h3 style={head}>06 · Manpower & machinery – day by day<span style={hint}>From the DPRs (TOTAL rows)</span></h3>
          <div style={{ overflowX: 'auto' }}>
            <table className="pmc-wtbl pmc-wtbl--cards pmc-wtbl--man">
              <thead><tr><th style={{ width: 60 }}>Day</th>{d.man_cols.map((c) => <th key={c} style={{ width: 70 }}>{manColLabel(c)}</th>)}<th style={{ width: 60 }}>Men</th>{MACHINES.map((m) => <th key={m} style={{ width: 70 }}>{m}</th>)}<th style={{ width: 70 }}>Machine hours</th></tr></thead>
              <tbody>
                {d.man.map((x, i) => (
                  <tr key={i}>
                    <td className="wide day"><b>{days7[i]}</b></td>
                    {x.men.map((v, k) => <td key={k} data-label={manColLabel(d.man_cols[k])}><input className="input" inputMode="numeric" aria-label={`${days7[i]} ${d.man_cols[k]}`} value={v} onChange={(e) => up((y) => { y.man[i].men[k] = n(e.target.value); return y })} /></td>)}
                    <td className="c" data-label="Men"><b>{total(x.men)}</b></td>
                    {x.machines.map((v, k) => <td key={k} data-label={MACHINES[k]}><input className="input" inputMode="numeric" aria-label={`${days7[i]} ${MACHINES[k]}`} value={v} onChange={(e) => up((y) => { y.man[i].machines[k] = n(e.target.value); return y })} /></td>)}
                    <td data-label="Machine hours"><input className="input" inputMode="decimal" aria-label={`${days7[i]} machine hours`} value={x.hours} onChange={(e) => up((y) => { y.man[i].hours = n(e.target.value); return y })} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <span style={{ ...label, marginTop: 12 }}>Manpower by trade (week total)</span>
          <div className="pmc-wgrid">
            {MAN_CATEGORIES.map((c, i) => (
              <label key={c}><span style={{ ...label, fontSize: '.72rem' }}>{c}</span><input className="input" inputMode="numeric" value={d.trades[i]} onChange={(e) => up((y) => { y.trades[i] = n(e.target.value); return y })} /></label>
            ))}
          </div>
        </div>

        <div style={card}>
          <h3 style={head}>07 · Materials received this week<span style={hint}>From the DPRs, added up by material</span></h3>
          <Lines rows={d.materials} onChange={(l) => set('materials', l)} make={emptyMaterial} addLabel="Another material"
            cols={[
              { key: 'material', label: 'Material', width: 200 },
              { key: 'unit', label: 'Unit', width: 80 },
              { key: 'week', label: 'Received (week)', width: 100, kind: 'num' },
              { key: 'cum', label: 'Cum. received', width: 100, kind: 'num' },
              { key: 'by', label: 'Supplied by', width: 190, options: [{ v: 'client', l: 'Client' }, { v: 'contractor', l: 'Contractor' }] },
              { key: 'rejected', label: 'Rejected qty', width: 90, kind: 'num' },
              { key: 'balance', label: 'Client material balance at site', width: 140 },
            ]} />
        </div>

        <div style={card}>
          <h3 style={head}>08 · Quality control summary<span style={hint}>From pour cards, test register & NCR register</span></h3>
          <div className="pmc-qc">
            {d.qc.map((q, i) => (
              <div key={q.item} className="pmc-qc__row">
                <span>{q.item}</span>
                <input className="input" placeholder="Week" inputMode="decimal" aria-label={`${q.item} week`} value={q.week} onChange={(e) => up((y) => { y.qc[i].week = e.target.value; return y })} />
                <input className="input" placeholder="Cum." inputMode="decimal" aria-label={`${q.item} cumulative`} value={q.cum} onChange={(e) => up((y) => { y.qc[i].cum = e.target.value; return y })} />
              </div>
            ))}
          </div>
        </div>

        <div style={card}>
          <h3 style={head}>09 · Contractor billing & cost status<span style={hint}>Cl. 6.3 & 7.3</span></h3>
          <Lines rows={d.bills} onChange={(l) => set('bills', l)} make={emptyBill} addLabel="Another bill"
            cols={[
              { key: 'contractor', label: 'Contractor', width: 180 },
              { key: 'bill_no', label: 'RA bill no.', width: 100 },
              { key: 'submitted', label: 'Submitted on', width: 150, kind: 'date' },
              { key: 'claimed', label: 'Claimed (₹)', width: 110, kind: 'num' },
              { key: 'verified', label: 'Verified & recommended (₹)', width: 130, kind: 'num' },
              { key: 'status', label: 'Status', width: 200, options: [{ v: 'under_check', l: 'Under check' }, { v: 'sent', l: 'Sent' }] },
              { key: 'remarks', label: 'Remarks', width: 180 },
            ]} />
        </div>

        <div style={card}>
          <h3 style={head}>10 · Issues, hindrances & decisions required<span style={hint}>Drawings, approvals, materials, labour, weather, payments</span></h3>
          <Lines rows={d.issues} onChange={(l) => set('issues', l)} make={emptyIssue} addLabel="Another issue"
            cols={[
              { key: 'issue', label: 'Issue / decision needed', width: 260, kind: 'area' },
              { key: 'raised', label: 'Raised on', width: 150, kind: 'date' },
              { key: 'pending_with', label: 'Pending with', width: 140 },
              { key: 'impact', label: 'Impact', width: 220, options: IMPACTS.map((m) => ({ v: m, l: m })), multi: true },
              { key: 'needed_by', label: 'Needed by', width: 150, kind: 'date' },
              { key: 'status', label: 'Status', width: 160, options: [{ v: 'open', l: 'Open' }, { v: 'closed', l: 'Closed' }] },
            ]} />
        </div>

        <div style={card}>
          <h3 style={head}>11 · Look-ahead – next week<span style={hint}>Activities, target qty and inspections to book</span></h3>
          <Lines rows={d.look} onChange={(l) => set('look', l)} make={emptyLook} addLabel="Another activity" packages={packages}
            cols={[
              { key: 'activity', label: 'Planned activity', width: 240 },
              { key: 'package', label: 'Work package', width: 200, kind: 'package' },
              { key: 'contractor', label: 'Contractor', width: 150 },
              { key: 'target', label: 'Target qty', width: 100 },
              { key: 'hold', label: 'Inspection / hold point', width: 140, options: [{ v: 'yes', l: 'Yes' }, { v: 'no', l: 'No' }] },
              { key: 'resources', label: 'Resources needed', width: 180 },
            ]} />
        </div>

        <div style={card}>
          <h3 style={head}>12 · Key photographs of the week<span style={hint}>Pick 4 from the photos of the week’s approved DPRs</span></h3>
          <div className="pmc-photos">
            {d.photos.slice(0, 4).map((p, i) => (
              <div key={i} style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: 8 }}>
                <b style={{ fontSize: '0.82rem' }}>Photo {i + 1}</b>
                <div style={{ margin: '6px 0' }}><Thumb photo={p} /></div>
                <select className="input" aria-label={`Photo ${i + 1}`} value={p.file ? `${p.report_id}/${p.file}` : ''} onChange={(e) => pickPhoto(i, e.target.value)} style={{ marginBottom: 4 }}>
                  <option value="">{choices.length ? 'Choose a photo' : 'No DPR photos this week'}</option>
                  {p.file && !choices.some((c) => c.file === p.file && c.report_id === p.report_id) ? <option value={`${p.report_id}/${p.file}`}>Picked photo ({dmy(p.date)})</option> : null}
                  {choices.map((c, k) => <option key={`${c.report_id}/${c.file}`} value={`${c.report_id}/${c.file}`}>{dmy(c.date)} · {c.activity || c.location || `Photo ${k + 1}`}</option>)}
                </select>
                <input className="input" style={{ marginBottom: 4 }} placeholder="Location" value={p.location} onChange={(e) => up((y) => { y.photos[i].location = e.target.value; return y })} />
                <input className="input" placeholder="Activity" value={p.activity} onChange={(e) => up((y) => { y.photos[i].activity = e.target.value; return y })} />
              </div>
            ))}
          </div>
          <label style={{ display: 'block', maxWidth: 320, marginTop: 14 }}><span style={label}>Received by – Client representative</span><input className="input" value={d.client_rep} onChange={(e) => set('client_rep', e.target.value)} /></label>
        </div>
      </fieldset>

      <div className="pmc-end" style={{ ...card, padding: '14px', textAlign: 'center' }}>
        {dirty ? <div style={{ fontSize: '0.82rem', color: '#b45309', marginBottom: 8 }}>Changes not saved yet</div> : null}
        <div className="pmc-foot">
          <button type="button" className="ghost-button pmc-foot-back" onClick={back}><ArrowLeft size={16} /> Back</button>
          {actions}
        </div>
      </div>
    </div>
  )
}

const WEEKLY_CSS = `
.pmc-wtbl{width:100%;border-collapse:collapse;min-width:640px}
.pmc-wtbl th{background:#f8fafc;color:#475569;font-size:.72rem;font-weight:600;text-transform:uppercase;letter-spacing:.03em;padding:6px;border:1px solid #e2e8f0;text-align:center}
.pmc-wtbl td{border:1px solid #e2e8f0;padding:4px;vertical-align:middle}
.pmc-wtbl td.n,.pmc-wtbl td.c{text-align:center;color:#475569}
.pmc-wtbl .input{width:100%;min-width:0;padding:5px 7px;font-size:.86rem}
.pmc-wtbl textarea.input{resize:vertical;font-family:inherit}
.pmc-wtbl .pmc-seg{display:flex;width:100%;min-width:max-content;height:38px;border-radius:6px}
.pmc-wtbl .pmc-seg button{flex:1 1 auto;display:flex;align-items:center;justify-content:center;height:100%;padding:0 12px;font-size:.82rem}
.pmc-wtbl .pmc-seg button:first-child{border-left:0}
.pmc-wgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}
.pmc-mark{width:34px;height:30px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;font-weight:700;cursor:pointer;color:#94a3b8}
.pmc-mark--P{background:#dcfce7;border-color:#86efac;color:#166534}
.pmc-mark--A{background:#fee2e2;border-color:#fca5a5;color:#991b1b}
.pmc-mark--L{background:#fef3c7;border-color:#fcd34d;color:#92400e}
.pmc-mark--V{background:#e0e7ff;border-color:#a5b4fc;color:#3730a3}
.pmc-qc{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(340px,100%),1fr));gap:8px 24px}
.pmc-qc__row{display:grid;grid-template-columns:1fr 90px 90px;gap:8px;align-items:center;font-size:.88rem}
.pmc-wtop{display:flex;gap:16px;flex-wrap:wrap;align-items:flex-end}
.pmc-pct{display:flex;gap:6px}
.pmc-pct .input{width:90px}
/* Phones (iOS / Android): every line of a list is a card, its boxes labelled, two to a row */
@media (max-width:768px){
  .pmc-wtbl--cards{min-width:0;border:0}
  .pmc-wtbl--cards thead{display:none}
  .pmc-wtbl--cards,.pmc-wtbl--cards tbody{display:block;width:100%}
  .pmc-wtbl--cards tr{position:relative;display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:12px;margin-bottom:10px;border:1px solid #e2e8f0;border-radius:14px;background:#f8fafc}
  .pmc-wtbl--cards td{display:block;border:0;padding:0;min-width:0;text-align:left!important}
  .pmc-wtbl--cards td[data-label]::before{content:attr(data-label);display:block;margin-bottom:4px;font-size:.72rem;font-weight:600;color:#64748b;text-transform:uppercase;letter-spacing:.03em}
  .pmc-wtbl--cards td.wide,.pmc-wtbl--cards td.n{grid-column:1/-1}
  .pmc-wtbl--cards td.n{font-size:0;padding-right:40px}
  .pmc-wtbl--cards td.n::after{content:"Line " attr(data-no);font-size:.86rem;font-weight:700;color:#0b2a63}
  .pmc-wtbl--cards td.day{font-size:.95rem;color:#0b2a63;padding-right:40px}
  .pmc-wtbl--cards td.x{position:absolute;top:6px;right:6px}
  .pmc-wtbl--cards td.x:empty{display:none}
  .pmc-wtbl--cards .pmc-seg{display:flex;width:100%;min-width:0;height:44px;border-radius:10px}
  .pmc-wtbl--cards .pmc-seg button{flex:1;min-height:44px;padding:0 6px;font-size:.82rem}
  .pmc-wtbl--cards textarea.input{min-height:72px}
  .pmc-wtbl--team tr{grid-template-columns:repeat(7,minmax(0,1fr));gap:8px 4px}
  .pmc-wtbl--team td.c[data-label]::before{text-align:center}
  .pmc-wtbl--team td.c{text-align:center!important}
  .pmc-wtbl--team .pmc-mark{width:100%;height:40px}
  .pmc-wtbl--team td.pres{display:flex;gap:8px;align-items:center}
  .pmc-wtbl--team td.pres::before{margin:0}
  .pmc-wtbl--man tr{grid-template-columns:repeat(3,minmax(0,1fr))}
  .pmc-wtbl .input,.pmc-ed .pmc-wtop .input,.pmc-ed .pmc-wgrid .input,.pmc-ed .pmc-qc .input{font-size:16px}
  .pmc-wtop>label,.pmc-wtop>.btn{flex:1 1 140px;width:auto!important}
  .pmc-wtop>.btn{min-height:44px}
  .pmc-wtop>div{flex:1 1 100%}
  .pmc-pct .input{flex:1;width:auto}
  .pmc-wtop .pmc-seg{display:flex;width:100%}
  .pmc-wtop .pmc-seg button{flex:1;min-height:44px}
  .pmc-qc__row{grid-template-columns:1fr 74px 74px;padding:8px 0;border-bottom:1px solid #f1f5f9}
}
`
