/**
 * PMC Concrete Pour Cards: the list of a project's cards and the form of one, in the card's 3 stages (lib/pmcPour):
 * header + Part A → pour approval → Part B (poured) → Part C → closed. A part opens only at its stage; the others show
 * what was written. Every list starts empty, lines are added with "+".
 */
import { useFormDraft } from '../components/FormDraft'
import { useEffect, useState } from 'react'
import { ArrowLeft, Check, CheckCheck, ChevronRight, Lock, MessageSquareWarning, Pencil, Plus, Printer, Save, Send, Trash2, Truck, Undo2 } from 'lucide-react'
import { dmy, longDate, todayIso, type PmcIndex, type PmcProject } from '../lib/pmc'
import { PersonCell } from '../components/PmcListCells'
import {
  CHECKS, DECISION_LABEL, ELEMENTS, GRADES, POUR_STATUS, cleanPour, emptyCube, emptyPour, emptyTruck, gradeOf, hrs, normalizePour, pourApi, pouredTotal, trucksTotal,
  type Pour, type PourData, type PourRow, type PourStatus,
} from '../lib/pmcPour'
import { openPourPrint, pourPrintInput } from '../lib/pmcPourPrint'
import { addDays } from '../lib/pmcWeekly'
import { useReasonBox } from '../components/ReasonBox'
import { DateInput } from '../components/DateInput'
import { NoLink } from '../components/NoLink'
import { Pick } from '../components/PmcUi'
import { Lines } from '../components/PmcLines'
import { LINES_CSS, canCheck, card, checkersOf, head, hint, label, page, tone, useFormBack } from '../lib/pmcUi'
import { dateTimeOf } from '../lib/time'
import { useMobileLayout } from '../mobile/useMobile'
import { showSaved } from '../lib/toast'

export function PourChip({ status }: { status: PourStatus }) {
  const s = POUR_STATUS[status] ?? POUR_STATUS.draft
  return <span style={{ padding: '2px 8px', borderRadius: 999, fontSize: '0.78rem', fontWeight: 600, color: s.color, background: s.background, whiteSpace: 'nowrap' }}>{s.label}</span>
}

const what = (r: Pick<PourRow, 'element' | 'location'>) => [r.element, r.location].filter(Boolean).join(' · ') || '-'
/** 7-day / 28-day results in, for the list */
const cubesText = (r: PourRow) => (r.status === 'poured' || r.status === 'closed' ? `7d ${r.cubes_done?.['7'] ? '✓' : '–'} · 28d ${r.cubes_done?.['28'] ? '✓' : '–'}` : '')

// ---------------------------------------------------------------- list

export function PourList({ project, me, busy, onOpen, onNew }: {
  project: PmcProject; me: PmcIndex['me']; busy: boolean; onOpen: (r: PourRow) => void; onNew: () => void
}) {
  const [list, setList] = useState<PourRow[] | null>(null)
  const [error, setError] = useState('')
  const [printing, setPrinting] = useState(0)
  const [phone] = useMobileLayout()
  useEffect(() => {
    let live = true
    pourApi.list(project.id).then((l) => { if (live) { setList(l); setError('') } }).catch((e: Error) => { if (live) setError(e.message || 'Could not load the pour cards') })
    return () => { live = false }
  }, [project.id])

  const print = async (r: PourRow) => {
    const target = window.open('', '_blank')
    setPrinting(r.id)
    try {
      const full = await pourApi.get(r.id)
      openPourPrint(pourPrintInput(project, full, normalizePour(full.data, project)), target)
    } catch (e) {
      target?.close()
      window.alert((e as Error).message || 'Could not open the card')
    } finally {
      setPrinting(0)
    }
  }
  const remove = async (r: PourRow) => {
    if (!window.confirm(`Delete pour card ${r.report_no} (${what(r)})? This cannot be undone.`)) return
    try {
      await pourApi.remove(r.id)
      setList((l) => (l ?? []).filter((x) => x.id !== r.id))
    } catch (e) {
      window.alert((e as Error).message || 'Could not delete the card')
    }
  }
  const mayDelete = (r: PourRow) => me.is_admin || ['draft', 'rejected', 'submitted'].includes(r.status)
  const waiting = (list ?? []).filter((r) => r.status === 'submitted').length

  return (
    <>
      <div className="surface-heading" style={{ flexWrap: 'wrap', gap: 10 }}>
        <div>
          <p className="section-label">{project.short_name}</p>
          <h2>Concrete Pour Cards ({list?.length ?? 0})</h2>
        </div>
        <button type="button" className="btn btn-primary" disabled={busy || !project.is_active || !list} onClick={onNew}><Plus size={16} /> New pour card</button>
      </div>
      <p style={{ margin: '0 0 12px', fontSize: '.84rem', color: '#64748b' }}>One card per pour, raised at least 24 hours before it. No concrete is poured until Part A is complete and the pour is approved.{waiting && canCheck(me, project) ? <b style={{ color: '#b45309' }}> {waiting} waiting for your approval.</b> : null}</p>
      {error ? <p style={{ color: '#b91c1c' }}>{error}</p> : null}
      {phone ? (
        <div className="pmc-cards">
          {!list || list.length === 0 ? <p className="empty-state">{!list ? 'Loading…' : 'No pour cards yet. Tap “New pour card”.'}</p> : list.map((r) => (
            <div key={r.id} className="pmc-card">
              <button type="button" className="pmc-card__main" disabled={busy} onClick={() => onOpen(r)}>
                <b>{r.report_no || 'PC'} · {r.pour_date ? dmy(r.pour_date) : 'No date'}</b>
                <span style={{ justifySelf: 'end' }}><PourChip status={r.status} /></span>
                <small>{what(r)}{r.grade ? ` · ${r.grade}` : ''}{r.qty ? ` · ${r.qty} cum` : ''}{cubesText(r) ? <><br />Cubes {cubesText(r)}</> : null}</small>
                <ChevronRight size={17} color="#94a3b8" style={{ justifySelf: 'end' }} />
                {r.status === 'rejected' && r.decision_note ? <small className="why">Not approved: {r.decision_note}</small> : null}
              </button>
              <div className="pmc-card__acts">
                <button type="button" data-m-icon="no" disabled={busy} onClick={() => onOpen(r)}><Pencil size={16} /> Open</button>
                <button type="button" data-m-icon="no" disabled={printing === r.id} onClick={() => void print(r)}><Printer size={16} /> Print / PDF</button>
                {mayDelete(r) ? <button type="button" data-m-icon="no" className="del" onClick={() => void remove(r)}><Trash2 size={16} /> Delete</button> : null}
              </div>
            </div>
          ))}
        </div>
      ) : <div style={{ overflowX: 'auto' }}>
        <table className="data-table pmc-table" style={{ minWidth: 860 }}>
          <thead><tr><th>Card No.</th><th>Pour date</th><th>Element / Location</th><th>Grade</th><th>Qty (cum)</th><th>Status</th><th>Cubes</th><th>Raised by</th><th>Actions</th></tr></thead>
          <tbody>
            {!list || list.length === 0 ? (
              <tr><td colSpan={9} className="empty-state">{!list ? 'Loading…' : 'No pour cards yet. Click “New pour card”.'}</td></tr>
            ) : list.map((r) => (
              <tr key={r.id}>
                <td style={{ whiteSpace: 'nowrap' }}><NoLink title="Open" onClick={() => onOpen(r)}>{r.report_no || 'Open'}</NoLink></td>
                <td style={{ whiteSpace: 'nowrap' }}>{r.pour_date ? longDate(r.pour_date) : '-'}</td>
                <td>{what(r)}</td>
                <td>{r.grade || '-'}</td>
                <td>{r.qty || '-'}</td>
                <td><PourChip status={r.status} />{r.status === 'rejected' && r.decision_note ? <div className="pmc-reason">{r.decision_note}</div> : null}</td>
                <td style={{ whiteSpace: 'nowrap' }}>{cubesText(r) || <span className="pmc-muted">-</span>}</td>
                <td><PersonCell name={r.submitted_by_name || r.created_by_name} /></td>
                <td style={{ whiteSpace: 'nowrap' }}><span className="pmc-actions">
                  <button className="icon-button" type="button" title="Open" disabled={busy} onClick={() => onOpen(r)}><Pencil size={16} /></button>
                  <button className="icon-button" type="button" title="Print / PDF" disabled={printing === r.id} onClick={() => void print(r)}><Printer size={16} /></button>
                  {mayDelete(r) ? <button className="icon-button" type="button" title="Delete" onClick={() => void remove(r)}><Trash2 size={16} /></button> : null}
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

/** Y / N / NA of one check */
function YesNo({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <Pick options={[{ v: 'Y', l: 'Y' }, { v: 'N', l: 'N' }, { v: 'NA', l: 'NA' }]} value={value} onChange={(v) => onChange(v as string)} />
}

/** A part of the card not open at this stage: what is written, greyed, with why */
function Closed({ why }: { why: string }) {
  return <p style={{ display: 'flex', gap: 6, alignItems: 'center', margin: '0 0 12px', fontSize: '.82rem', color: '#64748b' }}><Lock size={14} /> {why}</p>
}

export function PourEditor({ project, me, initial, onClose }: { project: PmcProject; me: PmcIndex['me']; initial: Pour | null; onClose: () => void }) {
  const [card_, setCard] = useState<Pour | null>(initial)
  const [date, setDate] = useState(initial?.pour_date ?? addDays(todayIso(), 1))
  const [d, setD] = useState<PourData>(() => (initial ? normalizePour(initial.data, project) : emptyPour(project)))
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const id = card_?.id ?? null
  const status: PourStatus = card_?.status ?? 'draft'
  const checker = canCheck(me, project)
  // What can be changed at this stage
  const editA = status === 'draft' || status === 'rejected'
  const editB = status === 'approved' || status === 'poured' || (status === 'closed' && checker)
  const editC = status === 'poured' || (status === 'closed' && checker)
  const back = useFormBack(() => !dirty || window.confirm('Leave without saving your changes?'), onClose)
  const up = (fn: (x: PourData) => PourData) => { setD((x) => fn(structuredClone(x))); setDirty(true) }
  const set = <K extends keyof PourData>(k: K, v: PourData[K]) => up((x) => ({ ...x, [k]: v }))
  const [reasonBox, askReason] = useReasonBox()
  const draft = useFormDraft(`pmc-pour:${initial?.id ?? `new-${project.id}`}`, { d, date }, (v) => { setD(v.d); setDate(v.date); setDirty(true) }, { dirty })

  const save = async (quiet = false): Promise<Pour | null> => {
    setSaving(true)
    try {
      const data = cleanPour(d)
      const body = { project_id: project.id, pour_date: date, data }
      const saved = id ? await pourApi.update(id, body) : await pourApi.create(body)
      setCard(saved)
      setD(normalizePour(saved.data, project))
      setDirty(false)
      draft.clear()
      if (!quiet) showSaved('Pour card saved')
      return saved
    } catch (e) {
      window.alert((e as Error).message || 'Could not save the card')
      return null
    } finally {
      setSaving(false)
    }
  }

  const run = async (fn: (c: Pour) => Promise<Pour>, done: string, saveFirst = true) => {
    let current = card_
    if (saveFirst && (dirty || !current)) current = await save(true)
    if (!current) return
    setSaving(true)
    try {
      const r = await fn(current)
      setCard(r)
      setD(normalizePour(r.data, project))
      showSaved(done)
    } catch (e) {
      window.alert((e as Error).message || 'Could not do that')
    } finally {
      setSaving(false)
    }
  }

  const submit = () => {
    const no = CHECKS.filter(([k]) => d.checks[k] === 'N').map(([, l]) => l)
    if (no.length && !window.confirm(`These checks are “No”:\n\n• ${no.join('\n• ')}\n\nA “No” must be closed before the pour can be approved. Send it anyway?`)) return
    void run((c) => pourApi.submit(c.id), checkersOf(project) ? `Sent to ${checkersOf(project)} for pour approval` : 'Sent for pour approval')
  }
  const decide = async (decision: 'approved' | 'comments' | 'not_approved') => {
    if (dirty) { window.alert('Save your changes first.'); return }
    let note = ''
    if (decision !== 'approved') {
      const by = card_?.submitted_by_name
      note = (await askReason(decision === 'comments'
        ? { title: 'Approve with comments', note: `${by || 'The site engineer'} sees your comments; they are printed on the card.`, label: 'Comments', confirm: 'Approve' }
        : { title: by ? `Not approved – back to ${by}` : 'Not approved – re-inspect', note: 'They get a notice with your reason, fix Part A and send it again.', label: 'What must be fixed before the re-inspection?', confirm: 'Not approved' })) ?? ''
      if (!note) return
    }
    void run((c) => pourApi.decide(c.id, decision, note), decision === 'not_approved' ? 'Sent back for re-inspection' : 'Pour approved', false)
  }
  const poured = () => {
    if (!pouredTotal(d)) { window.alert('Fill Part B first: the trucks with their quantity, or the total poured (cum).'); return }
    if (!window.confirm(`Mark the card poured (${pouredTotal(d)} cum)? Cube test tasks follow 7 and 28 days after ${dmy(date)}.`)) return
    void run((c) => pourApi.poured(c.id), 'Marked poured')
  }
  const close = () => {
    if (!window.confirm('Close the card? The client sees it in the client portal.')) return
    void run((c) => pourApi.close(c.id), 'Pour card closed')
  }
  const print = () => {
    const base = card_ ?? { report_no: '', status: 'draft' as const, decision: '' as const, decision_note: '', submitted_by_name: '', approved_by_name: '', approved_at: null, poured_by_name: '', poured_at: null, closed_by_name: '', closed_at: null }
    openPourPrint(pourPrintInput(project, { ...base, pour_date: date, public_token: card_?.public_token ?? null }, d), window.open('', '_blank'))
  }

  const n = (v: string) => v.replace(/[^\d.,]/g, '')
  const mayEdit = editA || editB || editC

  const actions = (
    <>
      <button type="button" data-m-icon="no" className="btn" style={tone.print} onClick={print}><Printer size={16} /> Print / PDF</button>
      {editA ? <button type="button" data-m-icon="no" className="btn" style={tone.send} disabled={saving} onClick={submit}><Send size={16} /> Send for pour approval</button> : null}
      {status === 'submitted' && checker ? <>
        <button type="button" className="btn btn-primary" style={{ background: '#047857' }} disabled={saving} onClick={() => void decide('approved')}><Check size={16} /> Approve</button>
        <button type="button" data-m-icon="no" className="btn" style={tone.send} disabled={saving} onClick={() => void decide('comments')}><MessageSquareWarning size={16} /> Approve with comments</button>
        <button type="button" data-m-icon="no" className="btn" style={tone.back} disabled={saving} onClick={() => void decide('not_approved')}><Undo2 size={16} /> Not approved</button>
      </> : null}
      {status === 'approved' ? <button type="button" data-m-icon="no" className="btn" style={tone.send} disabled={saving} onClick={poured}><Truck size={16} /> Mark poured</button> : null}
      {status === 'poured' && checker ? <button type="button" className="btn btn-primary" style={{ background: '#047857' }} disabled={saving} onClick={close}><CheckCheck size={16} /> Close card</button> : null}
      {mayEdit ? <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void save()}><Save size={16} /> {saving ? 'Saving…' : 'Save'}</button> : null}
    </>
  )

  const banner = (() => {
    const note = card_?.decision_note
    if (status === 'rejected') return <p style={{ ...card, borderColor: '#fecaca', background: '#fef2f2', color: '#b91c1c' }}><b>Not approved – re-inspect:</b> {note} <span style={{ color: '#7f1d1d' }}>Fix Part A and send it again.</span></p>
    if (status === 'submitted') return <p style={{ ...card, background: '#fffbeb', borderColor: '#fde68a' }}>{checker ? 'Check Part A and decide: the concrete is not poured until you approve.' : `Waiting for ${checkersOf(project) || 'an admin'} to approve the pour. No concrete before the approval.`}</p>
    if (status === 'approved' || status === 'poured' || status === 'closed') {
      const by = card_?.approved_by_name
      return (
        <p style={{ ...card, background: '#ecfdf5', borderColor: '#a7f3d0' }}>
          <b>{card_?.decision ? DECISION_LABEL[card_.decision as keyof typeof DECISION_LABEL] : 'Approved'}</b>{by ? ` by ${by}` : ''}{card_?.approved_at ? `, ${dateTimeOf(new Date(card_.approved_at))}` : ''}{note ? `: ${note}` : '.'}
          {status === 'approved' ? ' Fill Part B on pour day, then Mark poured.' : status === 'poured' ? ` Poured${card_?.poured_by_name ? ` (${card_.poured_by_name})` : ''}. Fill Part C when the cube results come${checker ? ', then Close card.' : '; the Project Manager closes the card.'}` : ` Closed${card_?.closed_by_name ? ` by ${card_.closed_by_name}` : ''}${card_?.closed_at ? `, ${dateTimeOf(new Date(card_.closed_at))}` : ''}. The client sees it in the client portal.`}
        </p>
      )
    }
    return null
  })()

  const tTotal = trucksTotal(d)

  return (
    <div style={page} className="pmc-ed">
      <style>{LINES_CSS}{`.pmc-chk{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(420px,100%),1fr));gap:8px 24px}
.pmc-chk>div{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:6px 0;border-bottom:1px solid #f1f5f9;font-size:.88rem}
.pmc-chk>div.no{color:#b91c1c}
.pmc-chk .pmc-seg button{min-width:44px}
.pmc-off{opacity:.62}
@media (max-width:768px){.pmc-chk>div{flex-wrap:wrap}.pmc-chk .pmc-seg{width:100%}.pmc-chk .pmc-seg button{flex:1;min-height:42px}}`}</style>
      {reasonBox}
      <div className="pmc-top" style={{ position: 'sticky', top: 0, zIndex: 3, ...card, padding: '10px 14px', boxShadow: '0 2px 8px rgba(15,23,42,.06)' }}>
        <div className="pmc-back"><button type="button" className="ghost-button" onClick={back}><ArrowLeft size={16} /> Back</button></div>
        <div className="pmc-title" style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'center' }}>
          <b style={{ color: '#0b2a63', whiteSpace: 'nowrap' }}>{card_?.report_no || 'New pour card'}{date ? ` · ${dmy(date)}` : ''}</b>
          <PourChip status={status} />
        </div>
        <div className="pmc-acts" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>{actions}</div>
      </div>
      {draft.banner}
      {banner}

      <div style={card}>
        <p style={{ margin: '0 0 12px', fontSize: '.82rem', color: '#475569' }}><b style={{ color: '#b91c1c' }}>Hold point:</b> <i>No concrete is poured until Part A is complete and the PMC signs the approval. Contractor raises the card at least 24 hours before the pour; one card per pour.</i></p>
        {!editA ? <Closed why="Header and Part A are locked once sent for pour approval." /> : null}
        <fieldset disabled={!editA} className={editA ? undefined : 'pmc-off'} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
          <div className="pmc-wgrid">
            <label><span style={label}>Date of pour *</span><DateInput value={date} ariaLabel="Date of pour" onChange={(v) => { setDate(v); setDirty(true) }} /></label>
            <label><span style={label}>Planned start (hrs)</span><input className="input" type="time" value={d.planned_time} onChange={(e) => set('planned_time', e.target.value)} /></label>
            <label style={{ gridColumn: 'span 2' }}><span style={label}>Contractor</span><input className="input" value={d.contractor} onChange={(e) => set('contractor', e.target.value)} /></label>
          </div>
          <div style={{ marginTop: 12 }}><span style={label}>Element *</span>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <Pick options={ELEMENTS.map((e) => ({ v: e, l: e }))} value={d.element} onChange={(v) => set('element', v as string)} />
              {d.element === 'Other' ? <input className="input" style={{ maxWidth: 220 }} placeholder="Which element" value={d.element_other} onChange={(e) => set('element_other', e.target.value)} /> : null}
            </div></div>
          <div className="pmc-wgrid" style={{ marginTop: 12 }}>
            <label style={{ gridColumn: 'span 2' }}><span style={label}>Location / Grid *</span><input className="input" placeholder="Grid A1–A4, footing F3" value={d.location} onChange={(e) => set('location', e.target.value)} /></label>
            <label style={{ gridColumn: 'span 2' }}><span style={label}>Drawing No. / Rev.</span><input className="input" value={d.drawing} onChange={(e) => set('drawing', e.target.value)} /></label>
          </div>
          <div style={{ marginTop: 12 }}><span style={label}>Concrete grade *</span>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <Pick options={GRADES.map((g) => ({ v: g, l: g }))} value={d.grade} onChange={(v) => set('grade', v as string)} />
              {d.grade === 'Other' ? <input className="input" style={{ maxWidth: 140 }} placeholder="M35" value={d.grade_other} onChange={(e) => set('grade_other', e.target.value)} /> : null}
            </div></div>
          <div className="pmc-wgrid" style={{ marginTop: 12 }}>
            <label><span style={label}>Mix design ref.</span><input className="input" value={d.mix_ref} onChange={(e) => set('mix_ref', e.target.value)} /></label>
            <label><span style={label}>Est. quantity (cum) *</span><input className="input" inputMode="decimal" value={d.est_qty} onChange={(e) => set('est_qty', n(e.target.value))} /></label>
            <div><span style={label}>Source</span><Pick options={[{ v: 'rmc', l: 'RMC' }, { v: 'site', l: 'Site batching / mixer' }]} value={d.source} onChange={(v) => set('source', v as PourData['source'])} /></div>
            {d.source === 'rmc' ? <label><span style={label}>RMC plant</span><input className="input" value={d.rmc_plant} onChange={(e) => set('rmc_plant', e.target.value)} /></label> : null}
            <div><span style={label}>Placing method</span><Pick options={[{ v: 'pump', l: 'Pump' }, { v: 'chute', l: 'Chute' }, { v: 'manual', l: 'Manual' }]} value={d.placing} onChange={(v) => set('placing', v as PourData['placing'])} /></div>
          </div>
        </fieldset>
      </div>

      <div style={card} className={editA ? undefined : 'pmc-off'}>
        <h3 style={head}>01 · Part A – Pre-pour inspection<span style={hint}>8 key checks – any “No” must be closed before approval</span></h3>
        <fieldset disabled={!editA} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
          <div className="pmc-chk">
            {CHECKS.map(([k, l]) => (
              <div key={k} className={d.checks[k] === 'N' ? 'no' : undefined}>
                <span>{k === 'cover' ? <>Cover blocks <input className="input" style={{ width: 64, display: 'inline-block', height: 32, padding: '4px 6px' }} inputMode="numeric" placeholder="mm" aria-label="Cover in mm" value={d.cover_mm} onChange={(e) => set('cover_mm', n(e.target.value))} /> mm in place</> : l}</span>
                <YesNo value={d.checks[k]} onChange={(v) => up((x) => { x.checks[k] = v as PourData['checks'][typeof k]; return x })} />
              </div>
            ))}
          </div>
          <label style={{ display: 'block', maxWidth: 320, marginTop: 14 }}><span style={label}>Contractor engineer (signs Part A)</span><input className="input" value={d.contractor_engineer} onChange={(e) => set('contractor_engineer', e.target.value)} /></label>
        </fieldset>
        <p style={{ margin: '12px 0 0', fontSize: '.82rem', color: '#475569' }}>
          <b>Pour approval:</b> {card_?.decision ? DECISION_LABEL[card_.decision as keyof typeof DECISION_LABEL] : status === 'submitted' ? 'waiting' : 'not asked yet'}
          {card_?.submitted_by_name ? ` · PMC Site Engineer: ${card_.submitted_by_name}` : ''}{card_?.approved_by_name ? ` · PMC Project Manager: ${card_.approved_by_name}` : ''}{card_?.approved_at ? ` · Time of approval: ${hrs(card_.approved_at)}` : ''}
        </p>
      </div>

      <div style={card} className={editB ? undefined : 'pmc-off'}>
        <h3 style={head}>02 · Part B – Pour record<span style={hint}>Check every truck / batch before discharge</span></h3>
        {!editB ? <Closed why={status === 'closed' ? 'The card is closed.' : 'Opens once the pour is approved (the hold point).'} /> : null}
        <fieldset disabled={!editB} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
          <Lines rows={d.trucks} onChange={(l) => set('trucks', l)} make={emptyTruck} addLabel="Another truck / batch"
            cols={[
              { key: 'truck', label: 'Truck / batch no.', width: 130 },
              { key: 'challan', label: 'Challan no.', width: 110 },
              { key: 'qty', label: 'Qty (cum)', width: 80, kind: 'num' },
              { key: 'batch_time', label: 'Batching time', width: 90, placeholder: 'HH:MM' },
              { key: 'arrival', label: 'Arrival time', width: 90, placeholder: 'HH:MM' },
              { key: 'slump', label: 'Slump (mm)', width: 80, kind: 'num' },
              { key: 'accepted', label: 'Accepted', width: 110, options: [{ v: 'Y', l: 'Y' }, { v: 'N', l: 'N' }] },
              { key: 'remarks', label: 'Remarks', width: 160 },
            ]} />
          <div className="pmc-wgrid" style={{ marginTop: 14 }}>
            <label><span style={label}>Pour start</span><input className="input" type="time" value={d.pour_start} onChange={(e) => set('pour_start', e.target.value)} /></label>
            <label><span style={label}>Pour finish</span><input className="input" type="time" value={d.pour_end} onChange={(e) => set('pour_end', e.target.value)} /></label>
            <label><span style={label}>Total poured (cum){tTotal ? ` · trucks ${tTotal}` : ''}</span><input className="input" inputMode="decimal" placeholder={tTotal || ''} value={d.total_poured} onChange={(e) => set('total_poured', n(e.target.value))} /></label>
            <label><span style={label}>Cube sets cast</span><input className="input" inputMode="numeric" value={d.cube_sets} onChange={(e) => set('cube_sets', n(e.target.value))} /></label>
            <label style={{ gridColumn: 'span 2' }}><span style={label}>Cube set IDs</span><input className="input" placeholder="C-21, C-22" value={d.cube_ids} onChange={(e) => set('cube_ids', e.target.value)} /></label>
            <div><span style={label}>Interruption / cold joint</span><Pick options={[{ v: 'no', l: 'No' }, { v: 'yes', l: 'Yes' }]} value={d.cold_joint} onChange={(v) => set('cold_joint', v as PourData['cold_joint'])} /></div>
            {d.cold_joint === 'yes' ? <label><span style={label}>Cold joint: where / why</span><input className="input" value={d.cold_joint_note} onChange={(e) => set('cold_joint_note', e.target.value)} /></label> : null}
          </div>
          {d.est_qty && pouredTotal(d) ? <p style={{ ...hint, marginLeft: 0, marginTop: 8 }}>Poured {pouredTotal(d)} cum of {d.est_qty} cum estimated · grade {gradeOf(d) || '-'}</p> : null}
        </fieldset>
      </div>

      <div style={card} className={editC ? undefined : 'pmc-off'}>
        <h3 style={head}>03 · Part C – Cube results & curing<span style={hint}>Fill when results come; attach lab reports</span></h3>
        {!editC ? <Closed why={status === 'closed' ? 'The card is closed.' : 'Opens once the card is marked poured.'} /> : null}
        <fieldset disabled={!editC} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
          <Lines rows={d.cubes} onChange={(l) => set('cubes', l)} make={emptyCube} addLabel="Another cube set" numbered={false}
            cols={[
              { key: 'id', label: 'Cube set ID', width: 140 },
              { key: 'd7', label: '7-day (N/mm²)', width: 110, kind: 'num' },
              { key: 'd28', label: '28-day (N/mm²)', width: 110, kind: 'num' },
              { key: 'result', label: 'Result', width: 150, options: [{ v: 'pass', l: 'Pass' }, { v: 'fail', l: 'Fail' }] },
            ]} />
          <div className="pmc-wgrid" style={{ marginTop: 14 }}>
            <div><span style={label}>Curing method</span><Pick options={[{ v: 'water', l: 'Water' }, { v: 'hessian', l: 'Hessian' }, { v: 'compound', l: 'Compound' }]} value={d.curing_method} onChange={(v) => set('curing_method', v as PourData['curing_method'])} /></div>
            <label><span style={label}>Curing from</span><DateInput value={d.curing_from} ariaLabel="Curing from" onChange={(v) => set('curing_from', v)} /></label>
            <label><span style={label}>Curing to</span><DateInput value={d.curing_to} ariaLabel="Curing to" onChange={(v) => set('curing_to', v)} /></label>
            <label><span style={label}>De-shuttering date</span><DateInput value={d.deshutter_date} ariaLabel="De-shuttering date" onChange={(v) => set('deshutter_date', v)} /></label>
            <div><span style={label}>Surface defects</span><Pick options={[{ v: 'none', l: 'None' }, { v: 'ncr', l: 'NCR' }]} value={d.defects} onChange={(v) => set('defects', v as PourData['defects'])} /></div>
            {d.defects === 'ncr' ? <label><span style={label}>NCR No.</span><input className="input" value={d.ncr_no} onChange={(e) => set('ncr_no', e.target.value)} /></label> : null}
            <label><span style={label}>Contractor (closing sign)</span><input className="input" value={d.close_contractor} onChange={(e) => set('close_contractor', e.target.value)} /></label>
          </div>
        </fieldset>
      </div>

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
