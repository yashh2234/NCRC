import { ReadMore } from '../components/ReadMore'
import { useEffect, useMemo, useState } from 'react'
import { useFormDraft } from '../components/FormDraft'
import { ArrowLeft, Eye, EyeOff, Mail, Pencil, Plus, Printer, Save, Search, Trash2, X } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { canUserAccess } from '../lib/roleConfig'
import { SentMailsButton } from '../components/SentMails'
import { useMailCounts } from '../lib/mailCounts'
import { documentMailUrl, openMailWindow } from '../lib/mailTab'
import {
  LETTER_KINDS, MULTI_ENCLOSURES, OPTIONAL_FIELDS, SIGNATORIES, SINGLE_ENCLOSURES, autoSubject, dmy, shown, type OptionalField, emptyLetter, emptyProject, emptyStandardLetter, filledProjects, letterSubject, vettingApi,
  type LetterKind, type VettingLetter, type VettingLetterInput, type VettingProject,
} from '../lib/vettingLetters'
import { openVettingLetterPrint, vettingLetterHtml } from '../lib/vettingLetterPrint'
import { NoLink } from '../components/NoLink'
import { dateTimeOf } from '../lib/time'
import { showSaved } from '../lib/toast'
import { DateInput } from '../components/DateInput'

const card: React.CSSProperties = { background: '#fff', border: '1px solid rgba(0,0,0,0.09)', borderRadius: 8, padding: 16, marginBottom: 14 }
const area: React.CSSProperties = { width: '100%', fontFamily: 'inherit', resize: 'vertical' }

const fmtUpdated = (iso: string | null) => {
  if (!iso) return '-'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '-' : dateTimeOf(d)
}

/** Only the fields that are saved (not id / updated_*) */
const formOf = (l: VettingLetter): VettingLetterInput => {
  const blank = emptyLetter()
  const standard = l.kind === 'standard'
  return {
    kind: standard ? 'standard' : 'vetting', reference: l.reference ?? '', salutation: l.salutation ?? '', body: l.body ?? '',
    ref_no: l.ref_no, letter_date: l.letter_date, to_address: l.to_address, kind_attn: l.kind_attn, subject: l.subject ?? '',
    projects: l.projects.length || standard ? l.projects : blank.projects, enclosures: l.enclosures,
    signatory_name: l.signatory_name, signatory_designation: l.signatory_designation, signatory_mobile: l.signatory_mobile,
    show_mobile: l.show_mobile ?? true,
  }
}

let editorKey = 0

const FIELD_HINTS: Record<OptionalField, string> = {
  contractor: 'M/s. ………',
  department: 'Executive Engineer, ……… Department',
  structure: 'e.g. G+3 RCC framed building / steel shed',
}

const fieldLabel = (key: OptionalField, many: boolean) =>
  key === 'contractor' ? 'Name of Contractor'
    : key === 'department' ? 'Name of Department / Client'
      : `Type of Structure${many ? ' / Built-up Area' : ''}`

/** Business → Dispatch Letter: letters asking a college to vet structural designs and drawings */
export function VettingLettersPage() {
  const [list, setList] = useState<VettingLetter[]>([])
  const { user } = useAuth()
  // Mailed as PDF from info@ (the Mail tab opens with it attached); the mails and their replies are listed on the letter
  const canMail = canUserAccess(user, 'mail')
  const mailCounts = useMailCounts('dispatch_letter', list.map((l) => l.id))
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<{ id: number | null; form: VettingLetterInput; key: number } | null>(null)
  const [opening, setOpening] = useState(false)
  // "New letter" first asks which template
  const [choosing, setChoosing] = useState(false)

  const reload = () => vettingApi.list()
    .then((data) => { setList(data); setError('') })
    .catch((e: Error) => setError(e.message || 'Could not load the letters'))
    .finally(() => setLoading(false))
  useEffect(() => { void reload() }, [])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return list
    return list.filter((l) => [l.ref_no, l.to_address, l.subject, l.body, ...l.projects.flatMap((p) => [p.name, p.contractor, p.department])].join(' ').toLowerCase().includes(q))
  }, [list, search])

  /** New: next Ref. No., today, and the signatory of the latest letter */
  const startNew = async (kind: LetterKind = 'vetting') => {
    setChoosing(false)
    setOpening(true)
    const form = kind === 'standard' ? emptyStandardLetter() : emptyLetter()
    const last = list.find((l) => l.kind !== 'standard')
    if (kind === 'vetting' && last?.signatory_name) {
      form.signatory_name = last.signatory_name
      form.signatory_designation = last.signatory_designation
      form.signatory_mobile = last.signatory_mobile
      form.show_mobile = last.show_mobile ?? true
    }
    try { form.ref_no = await vettingApi.nextNumber() } catch { form.ref_no = '' }
    setOpening(false)
    setEditing({ id: null, form, key: ++editorKey })
  }

  const remove = async (l: VettingLetter) => {
    if (!window.confirm(`Delete letter ${l.ref_no || ''}? This cannot be undone.`)) return
    try {
      await vettingApi.remove(l.id)
      setList((items) => items.filter((x) => x.id !== l.id))
    } catch (e) {
      window.alert((e as Error).message || 'Could not delete the letter')
    }
  }

  if (editing) {
    return (
      <LetterEditor
        key={editing.key}
        id={editing.id}
        initial={editing.form}
        onClose={() => { setEditing(null); setLoading(true); void reload() }}
      />
    )
  }

  return (
    <div>
      <div className="list-toolbar">
        <div className="list-toolbar__start">
        <div style={{ position: 'relative', flex: '1 1 280px' }}>
          <Search size={16} style={{ position: 'absolute', left: 10, top: 11, color: '#82909a' }} />
          <input className="input" style={{ paddingLeft: 32 }} placeholder="Search ref. no., project, contractor, department, college..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>
        <div className="list-toolbar__end">
          <span className="sync-pill">{filtered.length} {filtered.length === 1 ? 'record' : 'records'}</span>
          <button type="button" className="btn btn-primary" disabled={opening} aria-expanded={choosing} onClick={() => setChoosing((c) => !c)}><Plus size={16} /> New letter</button>
        </div>
      </div>
      <section className="surface">
        <div className="surface-heading">
          <div><p className="section-label">Business</p><h2>Dispatch Letters ({filtered.length})</h2></div>
        </div>
        {choosing ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10, margin: '0 0 14px' }} role="group" aria-label="Choose the template">
            {LETTER_KINDS.map((k) => (
              <button key={k.kind} type="button" disabled={opening} onClick={() => void startNew(k.kind)}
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
            <thead><tr><th>Ref. No.</th><th>Date</th><th>Type</th><th>Project(s) / Subject</th><th>Department / Client</th><th>To</th><th>Last updated</th><th>Actions</th></tr></thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={8} className="empty-state">{loading ? 'Loading letters…' : list.length === 0 ? 'No letters yet. Click “New letter” to make the first one.' : 'No letters match your search.'}</td></tr>
              ) : filtered.map((l) => {
                const projects = filledProjects(l)
                return (
                  <tr key={l.id}>
                    <td style={{ whiteSpace: 'nowrap' }}><NoLink title="Open letter" onClick={() => setEditing({ id: l.id, form: formOf(l), key: ++editorKey })}>{l.ref_no || 'Open'}</NoLink></td>
                    <td style={{ whiteSpace: 'nowrap' }}>{dmy(l.letter_date) || '-'}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{l.kind === 'standard' ? 'Standard' : 'Vetting'}</td>
                    <td style={{ minWidth: 260, maxWidth: 380, whiteSpace: 'normal' }}>
                      <ReadMore title="Project(s) / Subject" text={l.kind === 'standard' ? l.subject : projects.length > 1 ? `${projects.length} projects: ${projects.map((p) => p.name).join('; ')}` : projects[0]?.name}>
                        {l.kind === 'standard' ? l.subject || '-' : projects.length > 1 ? <><b>{projects.length} projects:</b> {projects.map((p) => p.name).join('; ')}</> : projects[0]?.name || '-'}
                      </ReadMore>
                    </td>
                    <td style={{ whiteSpace: 'normal', maxWidth: 220 }}><ReadMore text={[...new Set(projects.map((p) => p.department).filter(Boolean))].join('; ')} title="Department / Client" /></td>
                    <td style={{ whiteSpace: 'normal', maxWidth: 220, fontSize: '0.82rem', color: '#475569' }}><ReadMore text={l.to_address.split('\n').filter(Boolean).join(', ')} title="To" /></td>
                    <td style={{ whiteSpace: 'nowrap', fontSize: '0.8rem', color: '#64748b' }}>{fmtUpdated(l.updated_at)}{l.updated_by ? <span style={{ display: 'block' }}>{l.updated_by}</span> : null}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <button className="icon-button" type="button" title="Print / PDF" onClick={() => openVettingLetterPrint(formOf(l))}><Printer size={16} /></button>
                      {canMail ? <button className="icon-button" type="button" title="Mail the letter as PDF (from info@namotech.in)" onClick={() => openMailWindow(documentMailUrl('dispatch_letter', l.id))}><Mail size={16} /></button> : null}
                      <SentMailsButton type="dispatch_letter" id={l.id} count={mailCounts[l.id]} title={`Letter ${l.ref_no || ''}`} />
                      <button className="icon-button" type="button" title="Edit" onClick={() => setEditing({ id: l.id, form: formOf(l), key: ++editorKey })}><Pencil size={16} /></button>
                      <button className="icon-button" type="button" title="Delete" onClick={() => void remove(l)}><Trash2 size={16} /></button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

const sameList = (a: { text: string; on: boolean }[], b: { text: string; on: boolean }[]) =>
  a.length === b.length && a.every((e, i) => e.text === b[i].text && e.on === b[i].on)

function LetterEditor({ id, initial, onClose }: { id: number | null; initial: VettingLetterInput; onClose: () => void }) {
  const [form, setForm] = useState<VettingLetterInput>(initial)
  const [savedJson] = useState(() => (id ? JSON.stringify(initial) : ''))
  const [saving, setSaving] = useState(false)
  const dirty = JSON.stringify(form) !== savedJson
  // What is typed is kept on this device until it is saved (closing the app or Back keeps it)
  const draft = useFormDraft(`vetting-letter:${id ?? 'new'}`, form, setForm)
  const set = <K extends keyof VettingLetterInput>(key: K, value: VettingLetterInput[K]) => setForm((f) => ({ ...f, [key]: value }))

  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault() }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  /** Projects changed; the enclosures follow the layout (one project or several) while they are still the default ones */
  const setProjects = (projects: VettingProject[]) => setForm((f) => {
    const many = projects.length > 1
    let enclosures = f.enclosures
    if (many && sameList(f.enclosures, SINGLE_ENCLOSURES)) enclosures = MULTI_ENCLOSURES.map((e) => ({ ...e }))
    if (!many && sameList(f.enclosures, MULTI_ENCLOSURES)) enclosures = SINGLE_ENCLOSURES.map((e) => ({ ...e }))
    return { ...f, projects, enclosures }
  })
  const setProject = (i: number, key: keyof VettingProject, value: string) =>
    setForm((f) => ({ ...f, projects: f.projects.map((p, n) => (n === i ? { ...p, [key]: value } : p)) }))

  const setHidden = (i: number, key: OptionalField, hide: boolean) =>
    setForm((f) => ({ ...f, projects: f.projects.map((p, n) => {
      if (n !== i) return p
      const hidden = (p.hidden ?? []).filter((k) => k !== key)
      return { ...p, hidden: hide ? [...hidden, key] : hidden }
    }) }))

  /** Name picked: fills that person's designation and mobile */
  const pickSigner = (name: string) => {
    const p = SIGNATORIES.find((x) => x.name === name)
    if (!p) return
    setForm((f) => ({ ...f, signatory_name: p.name, signatory_designation: p.designation, signatory_mobile: p.mobile }))
  }
  // A name saved before the dropdown (not one of the two) stays selectable
  const signerNames = SIGNATORIES.map((p) => p.name)
  if (form.signatory_name && !signerNames.includes(form.signatory_name)) signerNames.push(form.signatory_name)

  const standard = form.kind === 'standard'

  const save = async () => {
    if (standard && !form.body.trim()) { window.alert('Write the body of the letter.'); return }
    if (!standard && !filledProjects(form).some((p) => p.name.trim())) { window.alert('Enter the name of work of at least one project.'); return }
    setSaving(true)
    try {
      if (id) await vettingApi.update(id, form)
      else await vettingApi.create(form)
      draft.clear()
      showSaved('Saved letter')
      onClose()
    } catch (e) {
      window.alert((e as Error).message || 'Could not save the letter')
    } finally {
      setSaving(false)
    }
  }

  const close = () => {
    if (dirty && !window.confirm('You have unsaved changes. Leave without saving?')) return
    onClose()
  }

  const preview = useMemo(() => vettingLetterHtml(form, { toolbar: false }), [form])
  const many = form.projects.length > 1
  const { user } = useAuth()
  const canMail = canUserAccess(user, 'mail')

  return (
    <div style={{ maxWidth: 1600, margin: '0 auto' }}>
      {draft.banner}
      <div style={{ position: 'sticky', top: 'var(--topbar-height, 72px)', zIndex: 5, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '10px 0 14px', background: 'var(--color-bg, #f4f5f7)' }}>
        <button type="button" onClick={close} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, border: 0, background: 'none', padding: 0, color: '#475569', fontWeight: 600, cursor: 'pointer' }}>
          <ArrowLeft size={16} /> Back {dirty ? <span style={{ fontSize: '0.75rem', color: '#b45309' }}>● Unsaved</span> : null}
        </button>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-outline" onClick={() => openVettingLetterPrint(form)} title="Open the letter on the letterhead in a new tab to print or save as PDF"><Eye size={16} /> Print / PDF</button>
          {id && canMail ? <button type="button" className="btn btn-outline" title="Mail the saved letter as PDF (from info@namotech.in)"
            onClick={() => { if (dirty) { window.alert('Save the letter first: the saved letter is mailed.'); return } openMailWindow(documentMailUrl('dispatch_letter', id)) }}><Mail size={16} /> Mail</button> : null}
          <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void save()}><Save size={16} /> {saving ? 'Saving…' : 'Save'}</button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 560px), 1fr))', gap: 16, alignItems: 'start' }}>
        <div>
          <div style={card}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
              <label><span>Ref. No.</span><input className="input" placeholder="NCS/LLP/DL/2026-27/001" value={form.ref_no} onChange={(e) => set('ref_no', e.target.value)} /></label>
              <label><span>Date</span><DateInput value={form.letter_date} onChange={(v) => set('letter_date', v)} /></label>
            </div>
            <label style={{ display: 'block', marginTop: 12 }}><span>To (one line each)</span>
              <textarea className="input" rows={3} value={form.to_address} onChange={(e) => set('to_address', e.target.value)} style={area} />
            </label>
            {standard ? (
              <>
                <label style={{ display: 'block', marginTop: 12 }}><span>Subject</span>
                  <textarea className="input" rows={2} value={form.subject} onChange={(e) => set('subject', e.target.value)} style={area} placeholder="e.g. Certificate of Site Visit and Inspection – ………" />
                </label>
                <label style={{ display: 'block', marginTop: 12 }}><span>Reference <span style={{ fontWeight: 400, color: '#64748b' }}>(not printed when empty)</span></span>
                  <textarea className="input" rows={2} value={form.reference} onChange={(e) => set('reference', e.target.value)} style={area} placeholder="e.g. RFP No. ……… dated ………" />
                </label>
                <label style={{ display: 'block', marginTop: 12 }}><span>Salutation</span>
                  <input className="input" value={form.salutation} onChange={(e) => set('salutation', e.target.value)} placeholder="Respected Sir," />
                </label>
                <label style={{ display: 'block', marginTop: 12 }}><span>Body <span style={{ fontWeight: 400, color: '#64748b' }}>(leave an empty line between paragraphs)</span></span>
                  <textarea className="input" rows={14} value={form.body} onChange={(e) => set('body', e.target.value)} style={area} />
                </label>
                <p style={{ margin: '12px 0 0', fontSize: '0.8rem', color: '#64748b' }}>Ends with: Yours faithfully, For NAMOTECH CONSULTANCY SERVICES LLP, sign + seal, Authorized Signatory.</p>
              </>
            ) : null}
            {standard ? null : <>
            <label style={{ display: 'block', marginTop: 12 }}><span>Kind Attn.</span>
              <input className="input" value={form.kind_attn} onChange={(e) => set('kind_attn', e.target.value)} />
            </label>
            <label style={{ display: 'block', marginTop: 12 }}>
              <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                Sub.
                {form.subject.trim() ? <button type="button" onClick={() => set('subject', '')} style={{ border: 0, background: 'none', padding: 0, color: '#2563eb', fontSize: '0.78rem', cursor: 'pointer' }} title="Go back to the subject made from the projects">Use automatic</button> : null}
              </span>
              {/* Shows the automatic subject until something is typed; clearing it brings the automatic one back */}
              <textarea className="input" rows={2} value={letterSubject(form)} onChange={(e) => set('subject', e.target.value === autoSubject(form) ? '' : e.target.value)} style={area} />
            </label>
            </>}
          </div>

          {standard ? null : <>
          <div style={card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <h3 style={{ margin: 0, fontSize: '1rem' }}>Projects ({form.projects.length})</h3>
              <span style={{ fontSize: '0.8rem', color: '#64748b' }}>{many ? 'Several projects: printed as a table' : 'One project: printed as lines'}</span>
            </div>
            {form.projects.map((p, i) => (
              <div key={i} style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 12, marginBottom: 10, background: '#f8fafc' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <b style={{ fontSize: '0.85rem' }}>Project {i + 1}</b>
                  {/* Every project can be deleted; the only one left is emptied instead */}
                  <button type="button" className="btn btn-outline" title="Delete this project" style={{ color: '#dc2626', padding: '4px 10px', fontSize: '0.8rem' }}
                    onClick={() => setProjects(form.projects.length > 1 ? form.projects.filter((_, n) => n !== i) : [emptyProject()])}>
                    <Trash2 size={14} /> Delete
                  </button>
                </div>
                <div style={{ display: 'grid', gap: 10 }}>
                  <label><span>Name of Work / Project{many ? ' & location' : ''}</span>
                    <textarea className="input" rows={2} placeholder="Construction of ……… at ………" value={p.name} onChange={(e) => setProject(i, 'name', e.target.value)} style={area} />
                  </label>
                  {/* Contractor, department, structure: each can be taken out of the letter (✕) and added back */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
                    {OPTIONAL_FIELDS.filter((key) => shown(p, key)).map((key) => (
                      <label key={key} style={key === 'structure' ? { gridColumn: '1 / -1' } : undefined}>
                        <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          {fieldLabel(key, many)}
                          <button type="button" title="Take this line out of the letter" onClick={(e) => { e.preventDefault(); setHidden(i, key, true) }}
                            style={{ display: 'inline-flex', border: 0, background: 'none', padding: 2, color: '#dc2626', cursor: 'pointer' }}><X size={14} /></button>
                        </span>
                        <input className="input" placeholder={FIELD_HINTS[key]} value={p[key]} onChange={(e) => setProject(i, key, e.target.value)} />
                      </label>
                    ))}
                  </div>
                  {OPTIONAL_FIELDS.some((key) => !shown(p, key)) ? (
                    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: '0.8rem' }}>
                      {OPTIONAL_FIELDS.filter((key) => !shown(p, key)).map((key) => (
                        <button key={key} type="button" onClick={() => setHidden(i, key, false)} style={{ border: 0, background: 'none', padding: 0, color: '#2563eb', cursor: 'pointer' }}>
                          + Add back {fieldLabel(key, many)}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            ))}
            <button type="button" className="btn btn-outline" onClick={() => setProjects([...form.projects, emptyProject()])}><Plus size={16} /> Add project</button>
          </div>

          <div style={card}>
            <h3 style={{ margin: '0 0 8px', fontSize: '1rem' }}>Enclosures <span style={{ fontWeight: 400, fontSize: '0.8rem', color: '#64748b' }}>(only ticked ones print)</span></h3>
            {form.enclosures.map((e, i) => (
              <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6 }}>
                <input type="checkbox" checked={e.on} onChange={(ev) => set('enclosures', form.enclosures.map((x, n) => (n === i ? { ...x, on: ev.target.checked } : x)))} title="Print this enclosure" />
                <input className="input" style={{ flex: 1 }} value={e.text} onChange={(ev) => set('enclosures', form.enclosures.map((x, n) => (n === i ? { ...x, text: ev.target.value } : x)))} />
                <button type="button" className="icon-button" title="Remove" onClick={() => set('enclosures', form.enclosures.filter((_, n) => n !== i))}><X size={16} /></button>
              </div>
            ))}
            <button type="button" className="btn btn-outline" onClick={() => set('enclosures', [...form.enclosures, { text: '', on: true }])}><Plus size={16} /> Add enclosure</button>
          </div>

          <div style={card}>
            <h3 style={{ margin: '0 0 8px', fontSize: '1rem' }}>Authorised signatory</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
              <label><span>Name</span>
                <select className="input" value={form.signatory_name} onChange={(e) => pickSigner(e.target.value)}>
                  {form.signatory_name ? null : <option value="">— Choose —</option>}
                  {signerNames.map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
              <label><span>Designation</span><input className="input" value={form.signatory_designation} onChange={(e) => set('signatory_designation', e.target.value)} /></label>
              <label>
                <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  Mobile{form.show_mobile ? '' : ' (hidden)'}
                  <button type="button" title={form.show_mobile ? 'Hide the mobile number in the letter' : 'Show the mobile number in the letter'}
                    onClick={(e) => { e.preventDefault(); set('show_mobile', !form.show_mobile) }}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 4, border: 0, background: 'none', padding: 0, color: '#2563eb', fontSize: '0.78rem', cursor: 'pointer' }}>
                    {form.show_mobile ? <><EyeOff size={14} /> Hide</> : <><Eye size={14} /> Show</>}
                  </button>
                </span>
                <input className="input" value={form.signatory_mobile} onChange={(e) => set('signatory_mobile', e.target.value)} style={form.show_mobile ? undefined : { color: '#94a3b8', textDecoration: 'line-through' }} />
              </label>
            </div>
          </div>
          </>}
        </div>

        <div style={{ position: 'sticky', top: 'calc(var(--topbar-height, 72px) + 60px)' }}>
          <p className="section-label" style={{ margin: '0 0 6px' }}>Preview</p>
          <iframe title="Letter preview" srcDoc={preview} style={{ width: '100%', height: 'calc(100vh - 200px)', minHeight: 500, border: '1px solid #cbd5e1', borderRadius: 10, background: '#e5e7eb' }} />
        </div>
      </div>
    </div>
  )
}
