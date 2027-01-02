import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useFormDraft } from '../components/FormDraft'
import { Plus, Printer, Pencil, Trash2, Search, RotateCcw, FileBadge, Wallet, Eye } from 'lucide-react'
import { DocPreview } from '../components/DocPreview'
import { Modal } from '../components/Modal'
import { Dropdown } from '../components/Dropdown'
import { ExportMenu, RowBox, SelectAllBox } from '../components/ExportMenu'
import { Req } from '../components/ui'
import { useRowSelection } from '../lib/useRowSelection'
import { softTone } from '../lib/utils'
import { showSaved } from '../lib/toast'
import { money2 } from '../lib/bills'
import {
  hrApi, letterText, printLetters, printSlips, slipsPreviewHtml, LETTER_TYPES,
  type HrLetter, type HrPerson, type LetterInput, type LetterType, type SalarySlip,
} from '../lib/hrLetters'
import { DateInput } from '../components/DateInput'

type FieldDef = { key: string; label: string; type?: 'date' | 'text' | 'area'; placeholder?: string; wide?: boolean }

/** The details asked for each kind of letter */
const FIELDS: Record<LetterType, FieldDef[]> = {
  experience: [
    { key: 'designation', label: 'Designation' }, { key: 'department', label: 'Department' },
    { key: 'joining_date', label: 'Joining date', type: 'date' }, { key: 'leaving_date', label: 'Leaving date', type: 'date' },
    { key: 'conduct', label: 'Conduct', placeholder: 'good / very good / excellent' },
    { key: 'duties', label: 'Work done (optional)', type: 'area', wide: true, placeholder: 'e.g. handled concrete and soil testing, maintained lab records and calibration.' },
  ],
  internship_offer: [
    { key: 'college', label: 'College / institute' }, { key: 'course', label: 'Course', placeholder: 'e.g. B.Tech Civil, 3rd year' },
    { key: 'department', label: 'Department' }, { key: 'mentor', label: 'Reports to', placeholder: 'e.g. Lab In-charge' },
    { key: 'start_date', label: 'From', type: 'date' }, { key: 'end_date', label: 'To', type: 'date' },
    { key: 'timing', label: 'Timing', placeholder: 'e.g. 10:00 am to 6:00 pm, Monday to Saturday' }, { key: 'stipend', label: 'Stipend per month (₹)', placeholder: 'Empty = unpaid' },
    { key: 'location', label: 'Place', placeholder: 'e.g. our Jaipur laboratory' },
    { key: 'address', label: 'Address of the student (optional)', type: 'area', wide: true },
  ],
  internship_certificate: [
    { key: 'college', label: 'College / institute' }, { key: 'course', label: 'Course' },
    { key: 'department', label: 'Department' }, { key: 'performance', label: 'Performance', placeholder: 'good / very good / excellent' },
    { key: 'start_date', label: 'From', type: 'date' }, { key: 'end_date', label: 'To', type: 'date' },
    { key: 'project', label: 'Work / project (optional)', type: 'area', wide: true, placeholder: 'e.g. testing of cement, aggregates and concrete cubes as per IS codes' },
  ],
  resignation: [
    { key: 'designation', label: 'Designation' }, { key: 'resignation_date', label: 'Resignation letter dated', type: 'date' },
    { key: 'last_working_day', label: 'Last working day', type: 'date' }, { key: 'notice_period', label: 'Notice period', placeholder: 'e.g. one month' },
    { key: 'reason', label: 'Reason (optional)', placeholder: 'e.g. personal reasons', wide: true },
  ],
  relieving: [
    { key: 'designation', label: 'Designation' }, { key: 'employee_id', label: 'Employee ID (if any)', placeholder: 'Empty = not printed' },
    { key: 'joining_date', label: 'Joining date', type: 'date' }, { key: 'last_working_day', label: 'Last working day', type: 'date' },
  ],
  offer: [
    { key: 'designation', label: 'Position (optional)', placeholder: 'Empty = "a position as decided by the company"' },
    { key: 'working_hours', label: 'Working hours a day', placeholder: '08 (Eight) hours' },
    { key: 'notice_period', label: 'Notice period', placeholder: 'one month' }, { key: 'accept_by', label: 'Return signed copy by (optional)', type: 'date' },
    { key: 'address', label: 'Address of the candidate (optional)', type: 'area', wide: true },
  ],
  appointment: [
    { key: 'designation', label: 'Designation' }, { key: 'joining_date', label: 'Joining date', type: 'date' },
    { key: 'monthly_salary', label: 'Gross salary per month (₹)', placeholder: 'Filled from HR salary when the employee is picked' },
    { key: 'basic_pct', label: 'Basic / HRA % (rest is variable pay)', placeholder: '40 / 20' },
    { key: 'working_hours', label: 'Working hours a day', placeholder: '08 hours' }, { key: 'probation', label: 'Probation', placeholder: '03 months' },
    { key: 'notice_period', label: 'Notice period', placeholder: 'one month' },
    { key: 'address', label: 'Address of the employee', type: 'area', wide: true },
  ],
  salary_certificate: [
    { key: 'designation', label: 'Designation' }, { key: 'department', label: 'Department' },
    { key: 'joining_date', label: 'Working since', type: 'date' }, { key: 'monthly_gross', label: 'Gross salary per month (₹)' },
    { key: 'ctc', label: 'CTC per year (₹)', placeholder: 'Empty = monthly × 12' }, { key: 'purpose', label: 'Purpose (optional)', placeholder: 'e.g. a home loan from SBI / visa application' },
  ],
  increment: [
    { key: 'change', label: 'What changes', placeholder: 'Increment / Promotion / Increment & Promotion' }, { key: 'effective_date', label: 'With effect from', type: 'date' },
    { key: 'old_designation', label: 'Present designation' }, { key: 'new_designation', label: 'New designation (promotion)' },
    { key: 'old_ctc', label: 'Present CTC per year (₹)' }, { key: 'new_ctc', label: 'New CTC per year (₹)' },
    { key: 'remarks', label: 'Anything more (optional)', type: 'area', wide: true },
  ],
  warning: [
    { key: 'letter_kind', label: 'Kind', placeholder: 'Warning / Show-cause' }, { key: 'designation', label: 'Designation' },
    { key: 'incident_date', label: 'Date of the incident', type: 'date' }, { key: 'reply_within', label: 'Reply within (show-cause)', placeholder: 'e.g. three days' },
    { key: 'issue', label: 'What happened', type: 'area', wide: true, placeholder: 'e.g. you were absent from the site without informing your senior for three days' },
  ],
  termination: [
    { key: 'designation', label: 'Designation' }, { key: 'termination_date', label: 'With effect from', type: 'date' },
    { key: 'reason', label: 'Reason', type: 'area', wide: true, placeholder: 'e.g. repeated absence without leave despite the warning dated …' },
    { key: 'notice', label: 'Notice (optional)', wide: true, placeholder: 'e.g. You will be paid one month’s salary in lieu of notice' },
    { key: 'dues_note', label: 'Dues note (optional)', wide: true },
  ],
  settlement: [
    { key: 'designation', label: 'Designation' }, { key: 'department', label: 'Department' },
    { key: 'joining_date', label: 'Joining date', type: 'date' }, { key: 'last_working_day', label: 'Last working day', type: 'date' },
    { key: 'earnings', label: 'Paid to the employee (one per line: item: amount)', type: 'area', wide: true, placeholder: 'Salary 1–15 Dec: 15000\nLeave encashment (6 days): 6000\nBonus: 2500' },
    { key: 'deductions', label: 'Recovered (one per line: item: amount)', type: 'area', wide: true, placeholder: 'Advance: 5000\nNotice period shortfall (10 days): 8000' },
    { key: 'paid_by', label: 'How paid (optional)', wide: true, placeholder: 'e.g. paid by bank transfer on 31.12.2026' },
  ],
}

/** Kinds no longer made from a card (old ones are still listed and printed) */
const NO_NEW_CARD: LetterType[] = ['resignation', 'salary_certificate', 'settlement']

const TITLES = ['Mr.', 'Ms.', 'Mrs.', '']
const today = () => new Date().toISOString().slice(0, 10)
const lastMonth = () => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return d.toISOString().slice(0, 7) }
const dmy = (iso: string | null | undefined) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '')
const STATUS_TONE: Record<string, string> = { pending: '#d97706', accepted: '#16a34a', withdrawn: '#64748b' }

export function HrLettersPage() {
  const [tab, setTab] = useState<'letters' | 'slips'>('letters')
  const [letters, setLetters] = useState<HrLetter[]>([])
  const [people, setPeople] = useState<HrPerson[]>([])
  const [company, setCompany] = useState('Namotech Consultancy Services LLP')
  const [canSalary, setCanSalary] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [stamp, setStamp] = useState(true)
  const [form, setForm] = useState<{ id: number | null; data: LetterInput; edited: boolean } | null>(null)
  const [saving, setSaving] = useState(false)
  /** The form was sent with “Save & print” */
  const printAfter = useRef(false)
  // What is typed is kept on this device until it is saved (closing the app or Back keeps it)
  const draft = useFormDraft(form && `hr-letter:${form.id ?? `new-${form.data.type}`}`, form, setForm)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await hrApi.list()
      setLetters(res.data); setPeople(res.people); setCanSalary(res.can_salary)
      if (res.company?.name) setCompany(res.company.name)
      setError('')
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load') }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { void load() }, [load])

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    return letters.filter((l) => (!typeFilter || l.type === typeFilter) && (!q || [l.person_name, l.ref_no, l.fields?.designation, l.fields?.college].some((x) => (x ?? '').toLowerCase().includes(q))))
  }, [letters, search, typeFilter])
  const ticks = useRowSelection(useMemo(() => shown.map((l) => String(l.id)), [shown]))

  const personOptions = useMemo(() => [
    { value: '', label: 'Not in the software (intern / former employee): type the name' },
    ...people.map((p) => ({ value: String(p.id), label: `${p.name}${p.designation ? ` · ${p.designation}` : ''}${p.is_active ? '' : ' (inactive)'}`, group: p.is_active ? 'Employees' : 'Inactive' })),
  ], [people])

  const startNew = (type: LetterType, from?: HrLetter) => {
    const f: Record<string, string> = { title: 'Mr.', signatory_name: '', signatory_designation: '' }
    // The signatory of the company's offer / appointment letter format (can be changed)
    if (type === 'offer') Object.assign(f, { signatory_name: 'Omendra Gupta', signatory_designation: 'Partner / Authorized Signatory' })
    if (type === 'appointment') Object.assign(f, { signatory_name: 'Omendra Gupta', signatory_designation: 'Managing Director' })
    if (from) {
      Object.entries(from.fields ?? {}).forEach(([k, v]) => { if (k !== 'body' && v) f[k] = v })
      if (type === 'experience' && from.fields?.last_working_day) f.leaving_date = from.fields.last_working_day
      // From a resignation: the joining date of the employee (first attendance), when it was not typed
      const first = people.find((pp) => pp.id === from.user_id)?.first_day
      if (first && !f.joining_date && FIELDS[type].some((d) => d.key === 'joining_date')) f.joining_date = first
    }
    setForm({ id: null, edited: false, data: { type, user_id: from?.user_id ?? null, person_name: from?.person_name ?? '', issued_on: type === 'resignation' && from ? from.issued_on : today(), status: type === 'resignation' ? 'accepted' : null, fields: f } })
  }

  const pickPerson = (id: string) => setForm((x) => {
    if (!x) return x
    const p = people.find((pp) => String(pp.id) === id)
    if (!p) return { ...x, data: { ...x.data, user_id: null } }
    const fields = { ...x.data.fields }
    if (p.designation && !fields.designation) fields.designation = p.designation
    if (p.department && !fields.department) fields.department = p.department
    if (p.first_day && !fields.joining_date && FIELDS[x.data.type].some((d) => d.key === 'joining_date')) fields.joining_date = p.first_day
    // Appointment letter: the monthly salary and its split from HR salary (still editable)
    if (x.data.type === 'appointment' && p.salary) {
      if (!fields.monthly_salary) fields.monthly_salary = String(p.salary.monthly)
      if (!fields.basic_pct) fields.basic_pct = `${Number(p.salary.basic_pct)} / ${Number(p.salary.hra_pct)}`
    }
    return { ...x, data: { ...x.data, user_id: p.id, person_name: p.name, fields } }
  })

  const setFieldValue = (key: string, value: string) => setForm((x) => (x ? { ...x, data: { ...x.data, fields: { ...x.data.fields, [key]: value } } } : x))
  const generated = form ? letterText(form.data.type, form.data.person_name, form.data.fields, company) : ''
  const bodyValue = form ? (form.edited ? form.data.fields.body ?? '' : generated) : ''

  const save = async (ev: FormEvent<HTMLFormElement>, thenPrint: boolean) => {
    ev.preventDefault()
    if (!form) return
    setSaving(true)
    try {
      const fields = { ...form.data.fields }
      if (form.edited && fields.body?.trim() && fields.body.trim() !== generated.trim()) fields.body = fields.body.trim()
      else delete fields.body
      const data = { ...form.data, person_name: form.data.person_name.trim(), fields }
      const res = form.id ? await hrApi.update(form.id, data) : await hrApi.create(data)
      draft.clear()
      setForm(null)
      showSaved(form.id ? 'Letter updated' : `Saved as ${res.data.ref_no}`)
      if (thenPrint) printLetters([res.data], company, stamp)
      await load()
    } catch (e) { window.alert(e instanceof Error ? e.message : 'Could not save') }
    finally { setSaving(false) }
  }

  const remove = async (l: HrLetter) => {
    if (!window.confirm(`Delete ${l.ref_no ?? 'this letter'} (${l.person_name})?`)) return
    try { await hrApi.remove(l.id); showSaved('Deleted'); await load() } catch (e) { window.alert(e instanceof Error ? e.message : 'Could not delete') }
  }

  const ticked = shown.filter((l) => ticks.isTicked(String(l.id)))

  return (
    <>
      {error ? <div className="error-banner">{error}</div> : null}

      <div className="tab-nav hub-tabs" role="tablist">
        <button type="button" role="tab" className={`tab-btn${tab === 'letters' ? ' active' : ''}`} aria-selected={tab === 'letters'} onClick={() => setTab('letters')}><FileBadge size={15} /> Letters & certificates</button>
        {canSalary ? <button type="button" role="tab" className={`tab-btn${tab === 'slips' ? ' active' : ''}`} aria-selected={tab === 'slips'} onClick={() => setTab('slips')}><Wallet size={15} /> Salary slips</button> : null}
      </div>

      {tab === 'slips' && canSalary ? <SalarySlips company={company} stamp={stamp} setStamp={setStamp} /> : (
        <>
          <div className="hr-new-grid">
            {(Object.keys(LETTER_TYPES) as LetterType[]).filter((t) => !NO_NEW_CARD.includes(t)).map((t) => (
              <button key={t} type="button" className="hr-new-card" onClick={() => startNew(t)}>
                <Plus size={16} /><strong>{LETTER_TYPES[t].label}</strong><small>{LETTER_TYPES[t].help}</small>
              </button>
            ))}
          </div>

          <div className="dt-toolbar dt-toolbar--box" style={{ margin: '14px 0 12px' }}>
            <div className="dt-toolbar__start">
              <div className="search-field dt-search"><Search size={15} /><input type="search" placeholder="Search name, Ref. No.…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search letters" /></div>
              <div style={{ width: 230 }}>
                <Dropdown value={typeFilter} onChange={setTypeFilter} filter={Boolean(typeFilter)} ariaLabel="Kind"
                  options={[{ value: '', label: 'All kinds' }, ...(Object.keys(LETTER_TYPES) as LetterType[]).map((t) => ({ value: t, label: LETTER_TYPES[t].label }))]} />
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.84rem' }}><input type="checkbox" checked={stamp} onChange={(e) => setStamp(e.target.checked)} /> Print with stamp</label>
            </div>
            <div className="dt-toolbar__meta">
              {ticks.selected.size ? <span className="tick-count">{ticks.selected.size} ticked <button type="button" className="link-button" onClick={ticks.clear}>Clear</button></span> : null}
              <ExportMenu title="HR Letters" filename="hr-letters" rows={shown} rowKey={(l) => String(l.id)} selection={ticks}
                columns={[
                  { label: 'Ref. No.', value: (l) => l.ref_no }, { label: 'Date', value: (l) => dmy(l.issued_on) }, { label: 'Kind', value: (l) => LETTER_TYPES[l.type]?.label },
                  { label: 'Name', value: (l) => l.person_name }, { label: 'Designation', value: (l) => l.fields?.designation },
                  { label: 'From / Joining', value: (l) => dmy(l.fields?.joining_date || l.fields?.start_date) },
                  { label: 'To / Last day', value: (l) => dmy(l.fields?.leaving_date || l.fields?.last_working_day || l.fields?.end_date) },
                  { label: 'Status', value: (l) => l.status }, { label: 'Made by', value: (l) => l.created_by },
                ]} />
              <button type="button" className="btn btn-outline btn-sm" disabled={!ticked.length} onClick={() => printLetters(ticked, company, stamp)} title="Tick letters to print them together"><Printer size={14} /> Print ticked</button>
            </div>
          </div>

          <div className="table-card"><div className="table-wrap"><table className="data-table">
            <thead><tr><th className="tick-col"><SelectAllBox selection={ticks} /></th><th>Ref. No.</th><th>Date</th><th>Kind</th><th>Name</th><th>Details</th><th>Made by</th><th></th></tr></thead>
            <tbody>
              {loading ? <tr><td colSpan={8} className="dt-empty">Loading…</td></tr>
                : shown.length === 0 ? <tr><td colSpan={8} className="dt-empty">{letters.length ? 'Nothing matches.' : 'No letters yet. Choose a kind of letter above.'}</td></tr>
                : shown.map((l) => (
                  <tr key={l.id} className={ticks.isTicked(String(l.id)) ? 'row-ticked' : undefined}>
                    <td className="tick-col"><RowBox selection={ticks} rowKey={String(l.id)} /></td>
                    <td className="mono">{l.ref_no}</td>
                    <td className="mono">{dmy(l.issued_on)}</td>
                    <td>{LETTER_TYPES[l.type]?.short ?? l.type}{l.status ? <> <span className="badge" style={softTone(STATUS_TONE[l.status] ?? '#64748b')}>{l.status}</span></> : null}</td>
                    <td><strong>{l.person_name}</strong>{l.fields?.designation ? <div className="text-muted" style={{ fontSize: '0.76rem' }}>{l.fields.designation}</div> : null}</td>
                    <td className="text-muted" style={{ fontSize: '0.8rem' }}>{
                      l.type === 'experience' ? `${dmy(l.fields?.joining_date)} – ${dmy(l.fields?.leaving_date)}`
                        : l.type.startsWith('internship') ? `${l.fields?.college ?? ''} · ${dmy(l.fields?.start_date)} – ${dmy(l.fields?.end_date)}`
                        : `Last day ${dmy(l.fields?.last_working_day)}`
                    }</td>
                    <td>{l.created_by ?? '-'}</td>
                    <td><div className="row-actions-inline">
                      <button className="btn btn-outline btn-xs" type="button" onClick={() => printLetters([l], company, stamp)}><Printer size={13} /> Print</button>
                      {l.type === 'resignation' && l.status === 'accepted' ? <>
                        <button className="btn btn-outline btn-xs" type="button" onClick={() => startNew('relieving', l)} title="Relieving letter for this resignation">Relieving</button>
                        <button className="btn btn-outline btn-xs" type="button" onClick={() => startNew('experience', l)} title="Experience certificate">Experience</button>
                      </> : null}
                      {l.type === 'internship_offer' ? <button className="btn btn-outline btn-xs" type="button" onClick={() => startNew('internship_certificate', l)} title="Completion certificate for this intern">Certificate</button> : null}
                      <button className="icon-btn" type="button" title="Edit" onClick={() => setForm({ id: l.id, edited: Boolean(l.fields?.body), data: { type: l.type, user_id: l.user_id, person_name: l.person_name, issued_on: l.issued_on, status: l.status, fields: Object.fromEntries(Object.entries(l.fields ?? {}).map(([k, v]) => [k, v ?? ''])) } })}><Pencil size={15} /></button>
                      <button className="icon-btn" type="button" title="Delete" onClick={() => void remove(l)}><Trash2 size={15} /></button>
                    </div></td>
                  </tr>
                ))}
            </tbody>
          </table></div></div>
        </>
      )}

      {form ? (
        <Modal title={`${form.id ? 'Edit' : 'New'} ${LETTER_TYPES[form.data.type].label}`} subtitle={form.id ? 'The Ref. No. stays the same' : 'Gets the next Ref. No. when saved'} size="lg"
          onClose={() => setForm(null)} onSubmit={(e) => { const print = printAfter.current; printAfter.current = false; void save(e, print) }} saving={saving} saveLabel="Save"
          footerLeft={<button type="submit" className="btn btn-outline" disabled={saving} onClick={() => { printAfter.current = true }}><Printer size={15} /> Save & print</button>}>
          {draft.banner}
          <div className="form-grid-2">
            <div className="form-field"><span>Employee</span><Dropdown value={form.data.user_id ? String(form.data.user_id) : ''} options={personOptions} onChange={pickPerson} searchable /></div>
            <div style={{ display: 'grid', gridTemplateColumns: '90px 1fr', gap: 8 }}>
              <div className="form-field"><span>Title</span><Dropdown value={form.data.fields.title ?? ''} onChange={(v) => setFieldValue('title', v)} options={TITLES.map((t) => ({ value: t, label: t || '—' }))} /></div>
              <label className="form-field"><span>Name<Req /></span><input required maxLength={150} value={form.data.person_name} onChange={(e) => setForm({ ...form, data: { ...form.data, person_name: e.target.value } })} /></label>
            </div>
            <label className="form-field"><span>{form.data.type === 'resignation' ? 'Date of this letter' : 'Letter date'}<Req /></span><DateInput required value={form.data.issued_on} onChange={(v) => setForm({ ...form, data: { ...form.data, issued_on: v } })} /></label>
            {form.data.type === 'resignation' ? (
              <div className="form-field"><span>Resignation</span>
                <Dropdown value={form.data.status ?? 'pending'} onChange={(v) => setForm({ ...form, data: { ...form.data, status: v } })}
                  options={[{ value: 'pending', label: 'Received, not decided yet' }, { value: 'accepted', label: 'Accepted' }, { value: 'withdrawn', label: 'Withdrawn' }]} />
              </div>
            ) : null}
            {FIELDS[form.data.type].map((d) => (
              <label key={d.key} className="form-field" style={d.wide ? { gridColumn: '1 / -1' } : undefined}><span>{d.label}</span>
                {d.type === 'area'
                  ? <textarea rows={2} value={form.data.fields[d.key] ?? ''} placeholder={d.placeholder} onChange={(e) => setFieldValue(d.key, e.target.value)} />
                  : <input type={d.type === 'date' ? 'date' : 'text'} value={form.data.fields[d.key] ?? ''} placeholder={d.placeholder} onChange={(e) => setFieldValue(d.key, e.target.value)} />}
              </label>
            ))}
            <label className="form-field"><span>Signed by</span><input value={form.data.fields.signatory_name ?? ''} placeholder="Authorised Signatory" onChange={(e) => setFieldValue('signatory_name', e.target.value)} /></label>
            <label className="form-field"><span>Signatory’s designation</span><input value={form.data.fields.signatory_designation ?? ''} placeholder="e.g. Partner / HR Manager" onChange={(e) => setFieldValue('signatory_designation', e.target.value)} /></label>
          </div>
          <div className="form-field" style={{ marginTop: 14 }}>
            <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>Letter text {form.edited ? <em className="text-muted" style={{ fontWeight: 400 }}>(changed by hand)</em> : <em className="text-muted" style={{ fontWeight: 400 }}>(made from the details above; you can change it)</em>}</span>
              {form.edited ? <button type="button" className="link-button" onClick={() => setForm({ ...form, edited: false, data: { ...form.data, fields: { ...form.data.fields, body: '' } } })}><RotateCcw size={12} /> Back to the standard text</button> : null}
            </span>
            <textarea rows={11} value={bodyValue} style={{ fontFamily: 'inherit', fontSize: '0.95rem', lineHeight: 1.5 }}
              onChange={(e) => setForm({ ...form, edited: true, data: { ...form.data, fields: { ...form.data.fields, body: e.target.value } } })} />
          </div>
        </Modal>
      ) : null}
    </>
  )
}

function SalarySlips({ company, stamp, setStamp }: { company: string; stamp: boolean; setStamp: (v: boolean) => void }) {
  const [month, setMonth] = useState(lastMonth)
  const [res, setRes] = useState<Awaited<ReturnType<typeof hrApi.slips>> | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    setLoading(true)
    hrApi.slips(month).then((r) => { setRes(r); setError('') }).catch((e) => { setRes(null); setError(e instanceof Error ? e.message : 'Could not load') }).finally(() => setLoading(false))
  }, [month])

  // A month before salary was worked out in the software: full month from the CTC, figures changed by hand
  const byHand = Boolean(res?.before_start && !res.approved)
  const [edits, setEdits] = useState<Record<number, { pay_days?: string; earned?: string; advance_cut?: string }>>({})
  const slips = useMemo(() => (res?.data ?? []).map((s): SalarySlip => {
    const e = byHand ? edits[s.user_id] : undefined
    if (!e) return s
    const days = res?.days_in_month ?? 30
    const payDays = e.pay_days !== undefined ? Number(e.pay_days) || 0 : (s.pay_days ?? days)
    const earned = e.earned !== undefined ? Number(e.earned) || 0 : Math.round(s.ctc * payDays / days * 100) / 100
    const cut = e.advance_cut !== undefined ? Number(e.advance_cut) || 0 : s.advance_cut
    const basic = s.fixed ? Math.round(earned * s.fixed.basic_pct) / 100 : s.basic
    const hra = s.fixed ? Math.round(earned * s.fixed.hra_pct) / 100 : s.hra
    return { ...s, pay_days: payDays, earned, basic, hra, variable: Math.round((earned - (basic ?? 0) - (hra ?? 0)) * 100) / 100, advance_cut: cut, net: Math.round((earned - cut) * 100) / 100 }
  }), [res, edits, byHand])
  // Printing only once the month is approved (or for an old month typed by hand); before that, a preview in the app
  const canPrint = Boolean(res?.approved || byHand)
  const [previewing, setPreviewing] = useState<SalarySlip[] | null>(null)
  const open = (list: SalarySlip[]) => {
    if (!res) return
    if (canPrint) printSlips(list, month, res.days_in_month, company, stamp, true)
    else setPreviewing(list)
  }
  const edit = (id: number, key: 'pay_days' | 'earned' | 'advance_cut', value: string) => setEdits((all) => {
    const mine = { ...all[id], [key]: value }
    if (key === 'pay_days') delete mine.earned // gross follows the paid days again
    return { ...all, [id]: mine }
  })
  const ticks = useRowSelection(useMemo(() => slips.map((s) => String(s.user_id)), [slips]), true)
  const chosen = ticks.selected.size ? slips.filter((s) => ticks.isTicked(String(s.user_id))) : slips

  return (
    <>
      {error ? <div className="error-banner">{error}</div> : null}
      {res && !res.approved && !res.before_start ? <div className="alerts-ask" style={{ marginBottom: 12 }}><Wallet size={18} /><div><strong>{res.complete ? 'This month’s salary is not approved yet.' : 'This month is not over yet.'}</strong><span>The slips can only be previewed now. Approve the month on the Salary Sheet to print them.</span></div></div> : null}
      {byHand ? <p className="text-muted" style={{ margin: '0 0 10px', fontSize: '0.84rem' }}>This month was before salary was worked out in the software: each slip starts as a full month from the fixed CTC. Change paid days, gross or advance cut below before printing (changes are not saved).</p> : null}
      <div className="dt-toolbar dt-toolbar--box" style={{ marginBottom: 12 }}>
        <div className="dt-toolbar__start">
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.84rem' }}>Month <input type="month" value={month} onChange={(e) => { if (e.target.value) { setMonth(e.target.value); setEdits({}) } }} style={{ width: 170 }} /></label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.84rem' }}><input type="checkbox" checked={stamp} onChange={(e) => setStamp(e.target.checked)} /> Print with stamp</label>
        </div>
        <div className="dt-toolbar__meta">
          {ticks.selected.size ? <span className="tick-count">{ticks.selected.size} ticked <button type="button" className="link-button" onClick={ticks.clear}>Clear</button></span> : null}
          <ExportMenu title={`Salary ${month}`} filename={`salary-slips-${month}`} rows={slips} rowKey={(s) => String(s.user_id)} selection={ticks}
            columns={[
              { label: 'Employee', value: (s) => s.name }, { label: 'Designation', value: (s) => s.designation }, { label: 'Paid days', value: (s) => s.pay_days },
              { label: 'Fixed CTC', value: (s) => s.ctc }, { label: 'Basic', value: (s) => s.basic }, { label: 'HRA', value: (s) => s.hra }, { label: 'Other', value: (s) => s.variable },
              { label: 'Gross', value: (s) => s.earned }, { label: 'Advance recovery', value: (s) => s.advance_cut }, { label: 'Net pay', value: (s) => s.net },
              { label: 'Bank', value: (s) => s.bank?.bank_name }, { label: 'Account No.', value: (s) => s.bank?.account_no }, { label: 'IFSC', value: (s) => s.bank?.ifsc },
            ]} />
          <button type="button" className="btn btn-primary btn-sm" disabled={!slips.length} onClick={() => open(chosen as SalarySlip[])}>
            {canPrint ? <Printer size={14} /> : <Eye size={14} />} {ticks.selected.size ? `${canPrint ? 'Print' : 'Preview'} ${ticks.selected.size} slip${ticks.selected.size > 1 ? 's' : ''}` : canPrint ? 'Print all slips' : 'Preview all slips'}
          </button>
        </div>
      </div>
      <div className="table-card"><div className="table-wrap"><table className="data-table">
        <thead><tr><th className="tick-col"><SelectAllBox selection={ticks} /></th><th>Employee</th><th>Paid days</th><th style={{ textAlign: 'right' }}>Gross</th><th style={{ textAlign: 'right' }}>Advance cut</th><th style={{ textAlign: 'right' }}>Net pay</th><th>Bank</th><th></th></tr></thead>
        <tbody>
          {loading ? <tr><td colSpan={8} className="dt-empty">Loading…</td></tr>
            : slips.length === 0 ? <tr><td colSpan={8} className="dt-empty">No salaries for this month (set the fixed CTC on the Salary page).</td></tr>
            : slips.map((s) => (
              <tr key={s.user_id} className={ticks.isTicked(String(s.user_id)) ? 'row-ticked' : undefined}>
                <td className="tick-col"><RowBox selection={ticks} rowKey={String(s.user_id)} /></td>
                <td><strong>{s.name}</strong>{s.designation ? <div className="text-muted" style={{ fontSize: '0.76rem' }}>{s.designation}</div> : null}</td>
                {byHand ? <>
                  <td className="mono"><input type="number" min={0} max={res?.days_in_month} step={0.5} aria-label={`Paid days of ${s.name}`} style={{ width: 70 }} value={edits[s.user_id]?.pay_days ?? String(s.pay_days ?? '')} onChange={(e) => edit(s.user_id, 'pay_days', e.target.value)} /> / {res?.days_in_month}</td>
                  <td style={{ textAlign: 'right' }}><input type="number" min={0} step={0.01} aria-label={`Gross of ${s.name}`} style={{ width: 110, textAlign: 'right' }} value={edits[s.user_id]?.earned ?? String(s.earned ?? 0)} onChange={(e) => edit(s.user_id, 'earned', e.target.value)} /></td>
                  <td style={{ textAlign: 'right' }}><input type="number" min={0} step={0.01} aria-label={`Advance cut of ${s.name}`} style={{ width: 100, textAlign: 'right' }} value={edits[s.user_id]?.advance_cut ?? String(s.advance_cut ?? 0)} onChange={(e) => edit(s.user_id, 'advance_cut', e.target.value)} /></td>
                </> : <>
                  <td className="mono">{s.pay_days ?? '-'} / {res?.days_in_month}</td>
                  <td className="mono" style={{ textAlign: 'right' }}>{money2(s.earned ?? 0)}</td>
                  <td className="mono" style={{ textAlign: 'right' }}>{money2(s.advance_cut ?? 0)}</td>
                </>}
                <td className="mono" style={{ textAlign: 'right' }}><strong>{money2(s.net ?? 0)}</strong></td>
                <td className="text-muted" style={{ fontSize: '0.8rem' }}>{[s.bank?.bank_name, s.bank?.account_no].filter(Boolean).join(' · ') || '-'}</td>
                <td><button className="btn btn-outline btn-xs" type="button" onClick={() => open([s])}>{canPrint ? <><Printer size={13} /> Slip</> : <><Eye size={13} /> Preview</>}</button></td>
              </tr>
            ))}
        </tbody>
      </table></div></div>
      {previewing && res ? <DocPreview title={previewing.length === 1 ? `Salary slip · ${previewing[0].name}` : 'Salary slips'} subtitle={month}
        html={slipsPreviewHtml(previewing, month, res.days_in_month, company, stamp)} onClose={() => setPreviewing(null)} /> : null}
    </>
  )
}
