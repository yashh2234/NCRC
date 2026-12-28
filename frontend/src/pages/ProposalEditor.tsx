import { useEffect, useMemo, useRef, useState } from 'react'
import { useFormDraft } from '../components/FormDraft'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, ClipboardPaste, Eye, FileText, IndianRupee, Plus, Save, Search, Sparkles, Trash2 } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { request } from '../lib/api'
import {
  DEFAULT_FEE_NOTE, feeLine, feeTotal, formatFee, parsePastedProposal, proposalApi, rupeesInWords, subHeadings,
  knowledgeApi, type AiQuestion, type FeeRow, type ProposalDraft, type ProposalInput, type ProposalSection,
} from '../lib/proposals'
import { openProposalPrint } from '../lib/proposalPrint'
import { RATE_LIST } from '../data/rateList'
import { showSaved } from '../lib/toast'
import { DateInput } from '../components/DateInput'

const MARKUP_HELP = 'Blank line = new paragraph · ## Sub-heading (numbered 3.1, 3.2…) · **bold** · - bullet · 1. numbered · | a | b | table row (first row is the header)'

type Step = 1 | 2 | 3
const STEPS: Array<[Step, string]> = [[1, 'Client & site'], [2, 'Tests & fee'], [3, 'Write & check']]

/** Sections of a proposal written by hand */
const BLANK_SECTIONS: ProposalSection[] = [
  { heading: 'Background', body: '', fee: false },
  { heading: 'Scope of Work', body: '', fee: false },
  { heading: 'Professional Fee', body: 'The proposed professional fee for the above scope is:', fee: true },
  { heading: 'Terms & Conditions', body: '- Payment: 50% advance, balance on submission of the report.\n- GST extra as applicable.', fee: false },
]

const card: React.CSSProperties = { background: '#fff', border: '1px solid rgba(0,0,0,0.09)', borderRadius: 8, padding: 16, marginBottom: 14 }
const hint: React.CSSProperties = { margin: '0 0 8px', fontSize: '0.82rem', color: '#475569' }
const area: React.CSSProperties = { width: '100%', fontFamily: 'inherit', resize: 'vertical' }

/** The fee table needs a section to print in */
const withFeeSection = (f: ProposalInput): ProposalInput =>
  f.fee_rows.length && !f.sections.some((s) => s.fee)
    ? { ...f, sections: [...f.sections, { heading: 'Professional Fee', body: 'The proposed professional fee for the above scope is:', fee: true }] }
    : f

export function ProposalEditor({ id, initial, onClose, onSaved }: { id: number | null; initial: ProposalInput; onClose: () => void; onSaved: (id: number) => void }) {
  const [form, setForm] = useState<ProposalInput>(initial)
  const [savedJson, setSavedJson] = useState(() => (id ? JSON.stringify(initial) : ''))
  const [step, setStep] = useState<Step>(id || initial.sections.length ? 3 : 1)
  const [saving, setSaving] = useState(false)
  // What is typed is kept on this device until it is saved (closing the app or Back keeps it)
  const draft = useFormDraft(`proposal:${id ?? 'new'}`, form, (v) => { setForm(v); setStep(3) })
  const dirty = JSON.stringify(form) !== savedJson
  const set = <K extends keyof ProposalInput>(key: K, value: ProposalInput[K]) => setForm((f) => ({ ...f, [key]: value }))

  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault() }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const save = async () => {
    if (!form.title.trim()) { window.alert('Enter the proposal title (step 1).'); setStep(1); return }
    const data = withFeeSection(form)
    setSaving(true)
    try {
      const { data: saved } = id ? await proposalApi.update(id, data) : await proposalApi.create(data)
      setForm(data)
      setSavedJson(JSON.stringify(data))
      draft.clear()
      if (!id) onSaved(saved.id)
      showSaved('Saved proposal')
      onClose()
    } catch (e) {
      window.alert((e as Error).message || 'Could not save the proposal')
    } finally {
      setSaving(false)
    }
  }

  const close = () => {
    if (dirty && !window.confirm('You have unsaved changes. Leave without saving?')) return
    onClose()
  }

  return (
    <div style={{ maxWidth: step === 3 ? 1600 : 1000, margin: '0 auto' }}>
      {draft.banner}
      <div className="proposal-editor-head" style={{ position: 'sticky', top: 'var(--topbar-height, 72px)', zIndex: 5, display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', gap: 10, padding: '10px 0 14px', background: 'var(--color-bg, #f4f5f7)' }}>
        <button type="button" onClick={close} style={{ justifySelf: 'start', display: 'inline-flex', alignItems: 'center', gap: 6, border: 0, background: 'none', padding: 0, color: '#475569', fontWeight: 600, cursor: 'pointer' }}>
          <ArrowLeft size={16} /> Back {dirty ? <span style={{ fontSize: '0.75rem', color: '#b45309' }}>● Unsaved</span> : null}
        </button>
        <nav className="proposal-steps" aria-label="Steps">
          {STEPS.map(([n, label]) => (
            <button key={n} type="button" className={`proposal-step${step === n ? ' on' : ''}${step > n ? ' done' : ''}`} aria-current={step === n ? 'step' : undefined} onClick={() => setStep(n)}>
              <span>{step > n ? <Check size={13} /> : n}</span>{label}
            </button>
          ))}
        </nav>
        <div style={{ justifySelf: 'end', display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-outline" onClick={() => openProposalPrint(withFeeSection(form))} title="Open the letterhead pages in a new tab to print or save as PDF"><Eye size={16} /> Print / PDF</button>
          <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void save()}><Save size={16} /> {saving ? 'Saving…' : 'Save'}</button>
        </div>
      </div>

      {step === 1 ? <ClientStep form={form} set={set} onNext={() => setStep(2)} /> : null}
      {step === 2 ? <FeeStep form={form} set={set} onBack={() => setStep(1)} onNext={() => setStep(3)} /> : null}
      {step === 3 ? <WriteStep form={form} setForm={setForm} /> : null}
    </div>
  )
}

// ─── Step 1: client & site ───────────────────────────────────────────────

type Setter = <K extends keyof ProposalInput>(key: K, value: ProposalInput[K]) => void

function ClientStep({ form, set, onNext }: { form: ProposalInput; set: Setter; onNext: () => void }) {
  return (
    <>
      <div style={card}>
        <div style={{ display: 'grid', gap: 14 }}>
          <label><span>Client — search your saved clients, or type</span>
            <ClientSearch onPick={(text) => set('submitted_to', text)} />
          </label>
          <label><span>Submitted to (one line each; the first line is bold)</span>
            <textarea className="input" rows={3} placeholder={'The Secretary\nAnukampa Platina\nJaipur, Rajasthan'} value={form.submitted_to} onChange={(e) => set('submitted_to', e.target.value)} style={area} />
          </label>
          <label><span>Project / site name</span>
            <input className="input" placeholder="ANUKAMPA PLATINA, JAIPUR" value={form.project_name} onChange={(e) => set('project_name', e.target.value)} />
          </label>
          <label><span>What is the proposal for? (a few lines: the problem and the work; the AI writes from this)</span>
            <textarea className="input" rows={4} placeholder="e.g. Water leakage through the expansion joint into the basement; cracks and corroded steel in beams and columns. Visual inspection, NDT and repair methodology." value={form.brief} onChange={(e) => set('brief', e.target.value)} style={area} />
          </label>
          <label><span>Title</span>
            <input className="input" value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="PROPOSAL FOR STRUCTURAL AUDIT" />
          </label>
        </div>
      </div>

      <div style={{ ...card, background: '#f8fafc' }}>
        <p className="section-label" style={{ marginTop: 0 }}>Filled in for you — change if needed</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
          <label><span>Ref. No.</span><input className="input" placeholder="NCS/PRP/2026/10078" value={form.ref_no} onChange={(e) => set('ref_no', e.target.value)} /></label>
          <label><span>Date</span><DateInput value={form.proposal_date} onChange={(v) => set('proposal_date', v)} /></label>
          <label><span>Signatory name</span><input className="input" value={form.signatory_name} onChange={(e) => set('signatory_name', e.target.value)} /></label>
          <label><span>Signatory designation</span><input className="input" value={form.signatory_designation} onChange={(e) => set('signatory_designation', e.target.value)} /></label>
        </div>
        <details style={{ marginTop: 12 }}>
          <summary style={{ cursor: 'pointer', fontWeight: 600, color: '#334155' }}>Annexures (optional)</summary>
          <label style={{ display: 'block', marginTop: 8 }}><span>Supporting information / annexures (shown under the contents)</span>
            <textarea className="input" rows={3} placeholder="**Annexure A:** Existing Site Condition Photographs" value={form.supporting_info} onChange={(e) => set('supporting_info', e.target.value)} style={area} />
          </label>
        </details>
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 30 }}>
        <button type="button" className="btn btn-primary" onClick={onNext}>Next: Tests & fee <ArrowRight size={16} /></button>
      </div>
    </>
  )
}

interface ClientHit { id: number; company_name: string; contact_person: string | null; address: string | null; city: string | null; state: string | null }

/** Finds a saved client; picking one fills "Submitted to" */
function ClientSearch({ onPick }: { onPick: (submittedTo: string) => void }) {
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<ClientHit[]>([])
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const term = q.trim()
    if (term.length < 2) return
    let cancelled = false
    const t = window.setTimeout(() => {
      request<{ data: ClientHit[] }>(`/clients?search=${encodeURIComponent(term)}&per_page=8`)
        .then((r) => { if (!cancelled) setHits(r.data) })
        .catch(() => { if (!cancelled) setHits([]) })
    }, 250)
    return () => { cancelled = true; window.clearTimeout(t) }
  }, [q])
  const pick = (c: ClientHit) => {
    const place = [c.city, c.state].filter(Boolean).join(', ')
    onPick([c.company_name, c.address, place].map((x) => (x ?? '').trim()).filter(Boolean).join('\n'))
    setQ(c.company_name)
    setOpen(false)
  }
  const shown = q.trim().length >= 2 ? hits : []
  return (
    <div style={{ position: 'relative' }}>
      <Search size={16} style={{ position: 'absolute', left: 10, top: 11, color: '#82909a' }} />
      <input className="input" style={{ paddingLeft: 32 }} placeholder="Type 2+ letters of the client name" value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true) }} onFocus={() => setOpen(true)} onBlur={() => window.setTimeout(() => setOpen(false), 150)} />
      {open && shown.length ? (
        <ul className="proposal-hits" role="listbox">
          {shown.map((c) => (
            <li key={c.id}><button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(c)}>
              <strong>{c.company_name}</strong>
              <small>{[c.address, c.city].filter(Boolean).join(', ') || c.contact_person || ''}</small>
            </button></li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

// ─── Step 2: tests & fee ─────────────────────────────────────────────────

const ALL_TESTS = RATE_LIST.flatMap((c) => c.items.filter((i) => i.rate).map((i) => ({ ...i, category: c.category })))

function FeeStep({ form, set, onBack, onNext }: { form: ProposalInput; set: Setter; onBack: () => void; onNext: () => void }) {
  const [q, setQ] = useState('')
  const found = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
    if (!words.length) return []
    return ALL_TESTS.filter((t) => words.every((w) => `${t.name} ${t.category}`.toLowerCase().includes(w))).slice(0, 25)
  }, [q])
  const rows = form.fee_rows
  const total = feeTotal(rows)
  const setRow = (k: number, patch: Partial<FeeRow>) => set('fee_rows', rows.map((r, j) => {
    if (j !== k) return r
    const next = { ...r, ...patch }
    // Quantity or rate changed: the amount follows
    if (('qty' in patch || 'rate' in patch) && next.qty && next.rate) next.amount = Math.round(next.qty * next.rate * 100) / 100
    return next
  }))
  const add = (t: (typeof ALL_TESTS)[number]) => {
    set('fee_rows', [...rows, { description: t.name, qty: 1, unit: 'Nos.', rate: t.rate, amount: t.rate ?? 0 }])
    setQ('')
  }

  return (
    <>
      <div style={card}>
        <strong>Add tests from the rate list</strong>
        <p style={hint}>Search, click a test, then set how many. Amount = quantity × rate; you can change any number.</p>
        <div style={{ position: 'relative' }}>
          <Search size={16} style={{ position: 'absolute', left: 10, top: 11, color: '#82909a' }} />
          <input className="input" style={{ paddingLeft: 32 }} placeholder="e.g. CBR, cube, rebound hammer, core, sand…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {found.length ? (
          <ul className="proposal-tests">
            {found.map((t) => (
              <li key={`${t.category}|${t.name}`}>
                <button type="button" onClick={() => add(t)}>
                  <Plus size={14} />
                  <span><strong>{t.name}</strong><small>{t.category}</small></span>
                  <b>{formatFee(t.rate ?? 0)}</b>
                </button>
              </li>
            ))}
          </ul>
        ) : q.trim() ? <p style={{ ...hint, marginTop: 8 }}>No test found. Add your own row below.</p> : null}
      </div>

      <div style={card}>
        <strong>Professional fee</strong>
        <div style={{ overflowX: 'auto', marginTop: 10 }}>
          <table className="data-table">
            <thead><tr><th style={{ width: 40 }}>#</th><th>Description</th><th style={{ width: 80 }}>Qty</th><th style={{ width: 100 }}>Unit</th><th style={{ width: 120 }}>Rate (₹)</th><th style={{ width: 140, textAlign: 'right' }}>Amount (₹)</th><th style={{ width: 50 }} /></tr></thead>
            <tbody>
              {rows.length === 0 ? <tr><td colSpan={7} className="empty-state">No fee rows yet. Search a test above, or add your own row.</td></tr> : rows.map((r, k) => (
                <tr key={k}>
                  <td style={{ fontWeight: 700 }}>{k + 1}</td>
                  <td>
                    <input className="input" value={r.description} placeholder="e.g. Visual inspection" onChange={(e) => setRow(k, { description: e.target.value })} />
                    {r.qty && r.rate ? <small style={{ color: '#64748b' }}>Prints as: {feeLine(r)}</small> : null}
                  </td>
                  <td><input className="input" inputMode="decimal" value={r.qty ?? ''} placeholder="-" onChange={(e) => setRow(k, { qty: Number(e.target.value.replace(/[^\d.]/g, '')) || undefined })} /></td>
                  <td><input className="input" value={r.unit ?? ''} placeholder="Nos." onChange={(e) => setRow(k, { unit: e.target.value })} /></td>
                  <td><input className="input" inputMode="decimal" value={r.rate ?? ''} placeholder="-" onChange={(e) => setRow(k, { rate: Number(e.target.value.replace(/[^\d.]/g, '')) || undefined })} /></td>
                  <td><input className="input" style={{ textAlign: 'right' }} inputMode="decimal" value={r.amount || ''} placeholder="0" onChange={(e) => setRow(k, { amount: Number(e.target.value.replace(/[^\d.]/g, '')) || 0 })} /></td>
                  <td><button className="icon-button" type="button" title="Remove row" onClick={() => set('fee_rows', rows.filter((_, j) => j !== k))}><Trash2 size={15} /></button></td>
                </tr>
              ))}
              {rows.length ? (
                <tr><td /><td colSpan={4} style={{ fontWeight: 800 }}>TOTAL PROFESSIONAL FEE</td><td style={{ fontWeight: 800, textAlign: 'right', color: '#15803d' }}>{formatFee(total)}</td><td /></tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginTop: 8 }}>
          <button type="button" className="ghost-button" onClick={() => set('fee_rows', [...rows, { description: '', amount: 0 }])} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Plus size={15} /> Add own row</button>
          {rows.length ? <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#334155' }}>{rupeesInWords(total)}</span> : null}
        </div>
        <label style={{ display: 'block', marginTop: 10 }}><span>Note under the fee</span><input className="input" value={form.fee_note} onChange={(e) => set('fee_note', e.target.value)} placeholder={DEFAULT_FEE_NOTE} /></label>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 30 }}>
        <button type="button" className="btn btn-outline" onClick={onBack}><ArrowLeft size={16} /> Back</button>
        <button type="button" className="btn btn-primary" onClick={onNext}>Next: Write & check <ArrowRight size={16} /></button>
      </div>
    </>
  )
}

// ─── Step 3: write the text, with the pages beside it ────────────────────

/** What the AI reads: the brief plus the client, site and fee from steps 1 and 2 */
function aiBrief(f: ProposalInput, brief = f.brief): string {
  const lines = [brief.trim()]
  if (f.submitted_to.trim()) lines.push(`Client: ${f.submitted_to.trim().replace(/\n+/g, ', ')}`)
  if (f.project_name.trim()) lines.push(`Project / site: ${f.project_name.trim()}`)
  const fees = f.fee_rows.filter((r) => r.description.trim() || r.amount)
  if (fees.length) lines.push(`Fees (use exactly these rows): ${fees.map((r) => `${feeLine(r)} = ${formatFee(r.amount)}`).join('; ')}. ${f.fee_note}`)
  return lines.filter(Boolean).join('\n')
}

function WriteStep({ form, setForm }: { form: ProposalInput; setForm: React.Dispatch<React.SetStateAction<ProposalInput>> }) {
  const { user } = useAuth()
  const [fillTab, setFillTab] = useState<'ai' | 'paste'>('ai')
  const [fillOpen, setFillOpen] = useState(form.sections.length === 0)
  const [pasted, setPasted] = useState('')
  const [generating, setGenerating] = useState<'' | 'asking' | 'writing'>('')
  const [questions, setQuestions] = useState<AiQuestion[]>([])
  const [answers, setAnswers] = useState<string[]>([])
  const [facts, setFacts] = useState<Array<{ title: string; content: string; state: '' | 'saving' | 'saved' }>>([])
  const [fillError, setFillError] = useState('')
  const [notice, setNotice] = useState('')
  const set = <K extends keyof ProposalInput>(key: K, value: ProposalInput[K]) => setForm((f) => ({ ...f, [key]: value }))
  const setSection = (i: number, patch: Partial<ProposalSection>) => setForm((f) => ({ ...f, sections: f.sections.map((s, j) => (j === i ? { ...s, ...patch } : s)) }))
  const hasFee = form.sections.some((s) => s.fee)
  const enough = aiBrief(form).length >= 10

  const applyDraft = (draft: ProposalDraft, source: string) => {
    if (!draft.sections.length) {
      setFillError(source === 'paste' ? 'No text found. Paste the proposal text first.' : 'The AI returned no sections. Add more detail in step 1 and try again.')
      return
    }
    if (form.sections.some((s) => s.heading || s.body) && !window.confirm('Replace the current sections with the new text? Client, site and fee you entered are kept.')) return
    setForm((f) => withFeeSection({
      ...f,
      title: draft.title?.trim() && (f.title.trim() === '' || f.title.trim() === 'PROPOSAL FOR' || source === 'ai') ? draft.title : f.title,
      // What was typed in steps 1 and 2 wins over the text
      project_name: f.project_name.trim() || draft.project_name?.trim() || '',
      submitted_to: f.submitted_to.trim() || draft.submitted_to?.trim() || '',
      ref_no: f.ref_no.trim() || draft.ref_no?.trim() || '',
      proposal_date: f.proposal_date || draft.proposal_date || '',
      sections: draft.sections,
      fee_rows: f.fee_rows.length ? f.fee_rows : draft.fee_rows ?? [],
      fee_note: f.fee_note.trim() || draft.fee_note?.trim() || DEFAULT_FEE_NOTE,
      supporting_info: f.supporting_info.trim() || draft.supporting_info?.trim() || '',
    }))
    setFillError('')
    setFillOpen(false)
    setNotice(`${draft.sections.length} sections written. Check them against the pages on the right, then Save.`)
  }

  const writeDraft = async (brief: string, open: string[] = []) => {
    setGenerating('writing')
    setFillError('')
    try {
      const { data } = await proposalApi.generate(brief, open)
      applyDraft(data, 'ai')
      setQuestions([])
    } catch (e) {
      setFillError((e as Error).message || 'Could not write the proposal')
    } finally {
      setGenerating('')
    }
  }

  /** First asks for what is missing; writes at once when nothing is */
  const generate = async () => {
    if (!enough) { setFillError('Write in step 1 what the proposal is for.'); return }
    setGenerating('asking')
    setFillError('')
    try {
      const list = await proposalApi.questions(aiBrief(form))
      if (list.length) {
        setQuestions(list)
        setAnswers(list.map(() => ''))
        setGenerating('')
        return
      }
    } catch (e) {
      setFillError((e as Error).message || 'Could not read the details')
      setGenerating('')
      return
    }
    await writeDraft(aiBrief(form))
  }

  /** The answers become part of the brief, so they are saved and not asked again */
  const answerAndWrite = async () => {
    const answered = questions.map((q, i) => ({ ...q, answer: answers[i].trim() })).filter((q) => q.answer)
    const open = questions.filter((_, i) => !answers[i].trim()).map((q) => q.question)
    const brief = answered.length ? `${form.brief.trim()}\n\nFurther details:\n${answered.map((q) => `- ${q.question} ${q.answer}`).join('\n')}` : form.brief
    set('brief', brief)
    setFacts(answered.filter((q) => q.company).map((q) => ({ title: q.question.slice(0, 190), content: q.answer, state: '' })))
    const rest = questions.filter((_, i) => !answers[i].trim())
    setQuestions(rest)
    setAnswers(rest.map(() => ''))
    await writeDraft(aiBrief(form, brief), open)
  }

  const saveFact = async (i: number) => {
    const patch = (changes: Partial<(typeof facts)[number]>) => setFacts((list) => list.map((f, j) => (j === i ? { ...f, ...changes } : f)))
    patch({ state: 'saving' })
    try {
      await knowledgeApi.add(facts[i].title, facts[i].content)
      patch({ state: 'saved' })
    } catch (e) {
      patch({ state: '' })
      window.alert((e as Error).message)
    }
  }

  const move = (i: number, by: number) => setForm((f) => {
    const sections = [...f.sections]
    const j = i + by
    if (j < 0 || j >= sections.length) return f
    ;[sections[i], sections[j]] = [sections[j], sections[i]]
    return { ...f, sections }
  })

  const addSection = (fee = false) => setForm((f) => ({
    ...f,
    sections: [...f.sections, fee ? { heading: 'Professional Fee', body: 'The proposed professional fee for the above scope is:', fee: true } : { heading: '', body: '', fee: false }],
  }))

  const tabBtn = (active: boolean): React.CSSProperties => ({ padding: '7px 14px', borderRadius: 8, border: '1px solid', borderColor: active ? '#2563eb' : '#cbd5e1', background: active ? '#eff6ff' : '#fff', color: active ? '#1d4ed8' : '#334155', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 })
  const busyLabel = generating === 'asking' ? 'Reading the details…' : 'Writing the proposal… (2–4 minutes)'

  return (
    <div className="proposal-write">
      <div className="proposal-write__text">
        {notice ? <p style={{ margin: '0 0 12px', padding: '8px 12px', borderRadius: 8, background: '#f0fdf4', color: '#166534', fontSize: '0.85rem' }}>{notice}</p> : null}

        <div style={{ ...card, borderColor: '#c7d2fe', background: '#fafbff' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <strong style={{ flex: 1 }}>{form.sections.length ? 'Write the text again' : 'How should the text be written?'}</strong>
            {fillOpen ? (
              <>
                <button type="button" style={tabBtn(fillTab === 'ai')} onClick={() => setFillTab('ai')}><Sparkles size={15} /> AI writes it</button>
                <button type="button" style={tabBtn(fillTab === 'paste')} onClick={() => setFillTab('paste')}><ClipboardPaste size={15} /> Paste ready text</button>
              </>
            ) : <button type="button" className="ghost-button" onClick={() => setFillOpen(true)}>Show</button>}
          </div>
          {fillOpen ? (
            <div style={{ marginTop: 12 }}>
              {fillTab === 'ai' ? (
                <>
                  <p style={hint}>The AI uses the client, site, “what is it for” and the fee rows from steps 1 and 2, and first asks for anything missing.</p>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                    <button type="button" className="btn btn-primary" disabled={Boolean(generating) || !enough} onClick={() => void generate()}><Sparkles size={16} /> {generating ? busyLabel : 'Write the proposal'}</button>
                    {!generating && !questions.length && enough ? <button type="button" className="ghost-button" onClick={() => void writeDraft(aiBrief(form))}>Write without questions</button> : null}
                    {!form.sections.length && !generating ? <button type="button" className="ghost-button" onClick={() => { setForm((f) => withFeeSection({ ...f, sections: BLANK_SECTIONS.filter((s) => !s.fee || f.fee_rows.length) })); setFillOpen(false) }} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><FileText size={15} /> I'll write it myself</button> : null}
                  </div>
                  {!enough ? <p style={{ ...hint, marginTop: 8, color: '#b45309' }}>Go back to step 1 and write what the proposal is for.</p> : null}
                  {questions.length ? (
                    <div style={{ marginTop: 14, padding: 14, border: '1px solid #c7d2fe', borderRadius: 10, background: '#fff' }}>
                      <strong>A few details would make this proposal better</strong>
                      <p style={{ ...hint, marginTop: 4 }}>Click an answer or type your own. Skip what you do not know; it is written as [to be confirmed].</p>
                      {questions.map((q, i) => (
                        <div key={q.question} className="ai-q">
                          <label style={{ fontWeight: 600 }} htmlFor={`ai-q-${i}`}>{i + 1}. {q.question}</label>
                          {q.why ? <span style={{ display: 'block', fontSize: '0.78rem', color: '#64748b' }}>{q.why}</span> : null}
                          {q.suggestions.length ? <div className="ai-q__chips">{q.suggestions.map((x) => <button key={x} type="button" className={answers[i] === x ? 'on' : ''} disabled={Boolean(generating)} onClick={() => setAnswers((a) => a.map((v, j) => (j === i ? (v === x ? '' : x) : v)))}>{x}</button>)}</div> : null}
                          <input id={`ai-q-${i}`} className="input" maxLength={1000} disabled={Boolean(generating)} value={answers[i] ?? ''} placeholder="Skip, or type the answer" onChange={(e) => setAnswers((a) => a.map((v, j) => (j === i ? e.target.value : v)))} />
                        </div>
                      ))}
                      <button type="button" className="btn btn-primary" disabled={Boolean(generating)} onClick={() => void answerAndWrite()}><Sparkles size={16} /> {generating ? busyLabel : answers.some((a) => a.trim()) ? 'Write the proposal' : 'Skip all and write'}</button>
                    </div>
                  ) : null}
                </>
              ) : (
                <>
                  <p style={hint}>Paste a finished proposal (Word, PDF or email). Numbered UPPER-CASE headings like “1. BACKGROUND” start sections, “3.1 …” lines become sub-headings, • lines become bullets.</p>
                  <textarea className="input" rows={10} value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder={'1. BACKGROUND\nBased on the preliminary visual observations...\n\n2. OBJECTIVE OF THE ASSIGNMENT\n...'} style={area} />
                  <div style={{ marginTop: 8 }}>
                    <button type="button" className="btn btn-primary" onClick={() => applyDraft(parsePastedProposal(pasted), 'paste')}><ClipboardPaste size={16} /> Format into proposal</button>
                  </div>
                </>
              )}
              {fillError ? <p style={{ margin: '10px 0 0', color: '#b91c1c', fontSize: '0.85rem' }}>{fillError}</p> : null}
            </div>
          ) : null}
        </div>

        {facts.length ? (
          <div style={{ ...card, borderColor: '#bbf7d0', background: '#f7fef9' }}>
            <div style={{ display: 'flex', alignItems: 'center' }}><strong style={{ flex: 1 }}>Remember for later proposals?</strong><button type="button" className="ghost-button" onClick={() => setFacts([])}>No, close</button></div>
            <p style={{ ...hint, marginTop: 4 }}>These answers look like facts about the company, not only this client.{user?.is_admin ? '' : ' The admin approves them before the AI uses them.'}</p>
            {facts.map((f, i) => (
              <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', padding: '6px 0' }}>
                <input className="input" style={{ flex: '1 1 200px' }} aria-label="About" disabled={f.state !== ''} maxLength={190} value={f.title} onChange={(e) => setFacts((list) => list.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
                <input className="input" style={{ flex: '2 1 260px' }} aria-label="Fact" disabled={f.state !== ''} maxLength={3000} value={f.content} onChange={(e) => setFacts((list) => list.map((x, j) => (j === i ? { ...x, content: e.target.value } : x)))} />
                <button type="button" className="btn btn-outline btn-sm" disabled={f.state !== '' || !f.title.trim() || !f.content.trim()} onClick={() => void saveFact(i)}>{f.state === 'saved' ? (user?.is_admin ? 'Saved' : 'Sent to admin') : f.state === 'saving' ? 'Saving…' : 'Save to company knowledge'}</button>
              </div>
            ))}
          </div>
        ) : null}

        {form.sections.length ? (
          <details style={{ margin: '0 0 8px', fontSize: '0.78rem', color: '#64748b' }}>
            <summary style={{ cursor: 'pointer' }}>Formatting help</summary>
            {MARKUP_HELP}. Sections are numbered automatically, and the table of contents is built from the headings.
          </details>
        ) : null}
        {form.sections.map((s, i) => {
          const subs = subHeadings(s.body)
          return (
            <div key={i} style={{ ...card, borderLeft: s.fee ? '4px solid #16a34a' : '4px solid #2563eb' }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <span style={{ fontWeight: 800, color: '#1e293b', minWidth: 24 }}>{i + 1}.</span>
                <input className="input" style={{ flex: 1, fontWeight: 700 }} placeholder="Section heading, e.g. Background" value={s.heading} onChange={(e) => setSection(i, { heading: e.target.value })} />
                <button className="icon-button" type="button" title="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={16} /></button>
                <button className="icon-button" type="button" title="Move down" disabled={i === form.sections.length - 1} onClick={() => move(i, 1)}><ArrowDown size={16} /></button>
                <button className="icon-button" type="button" title="Delete section" onClick={() => { if (window.confirm(`Delete section ${i + 1}${s.heading ? ` (${s.heading})` : ''}?`)) setForm((f) => ({ ...f, sections: f.sections.filter((_, j) => j !== i) })) }}><Trash2 size={16} /></button>
              </div>
              <textarea
                className="input"
                value={s.body}
                rows={Math.min(20, Math.max(s.fee ? 2 : 4, s.body.split('\n').length + 1))}
                placeholder={s.fee ? 'Text before the fee table' : 'Section text…'}
                onChange={(e) => setSection(i, { body: e.target.value })}
                style={{ ...area, marginTop: 10, lineHeight: 1.5 }}
              />
              {s.fee ? <p style={{ margin: '6px 0 0', fontSize: '0.78rem', color: '#15803d', fontWeight: 600 }}>The fee table from step 2 prints here ({formatFee(feeTotal(form.fee_rows))}).</p> : null}
              {subs.length ? <p style={{ margin: '6px 0 0', fontSize: '0.75rem', color: '#64748b' }}>Sub-sections: {subs.map((h, k) => `${i + 1}.${k + 1} ${h}`).join(' · ')}</p> : null}
            </div>
          )
        })}
        {form.sections.length ? (
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 30 }}>
            <button type="button" className="ghost-button" onClick={() => addSection(false)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Plus size={16} /> Add section</button>
            {!hasFee ? <button type="button" className="ghost-button" onClick={() => addSection(true)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><IndianRupee size={16} /> Add fee section</button> : null}
          </div>
        ) : null}
      </div>

      <div className="proposal-write__preview">
        <LivePreview form={form} />
      </div>
    </div>
  )
}

/** Width the letterhead pages are laid out at (A4 + a little room) */
const PAGE_PX = 840

/** The letterhead pages beside the text, redrawn shortly after typing stops */
function LivePreview({ form }: { form: ProposalInput }) {
  const box = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const [scale, setScale] = useState(0.6)
  const [height, setHeight] = useState(600)

  useEffect(() => {
    const el = box.current
    if (!el) return
    const fit = () => { setScale(Math.min(1, el.clientWidth / PAGE_PX)); setHeight(el.clientHeight) }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const t = window.setTimeout(() => {
      const w = frame.current?.contentWindow
      if (!w) return
      const y = w.scrollY
      openProposalPrint(withFeeSection(form), w, true)
      // Stay on the same page after redrawing
      window.setTimeout(() => w.scrollTo(0, y), 400)
    }, 700)
    return () => window.clearTimeout(t)
  }, [form])

  return (
    <div ref={box} className="proposal-preview" aria-label="Proposal pages preview">
      <iframe ref={frame} title="Proposal preview" style={{ width: PAGE_PX, height: height / scale, transform: `scale(${scale})`, transformOrigin: '0 0', border: 0, display: 'block' }} />
    </div>
  )
}
