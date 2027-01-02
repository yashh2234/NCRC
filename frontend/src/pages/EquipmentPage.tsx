import { ReadMore } from '../components/ReadMore'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { useFormDraft } from '../components/FormDraft'
import { Plus, Pencil, Trash2, Search, ClipboardList, Wrench, Printer, Gauge, AlertTriangle, CalendarClock, CheckCircle2 } from 'lucide-react'
import { Modal } from '../components/Modal'
import { Dropdown } from '../components/Dropdown'
import { ComboInput } from '../components/ComboInput'
import { MetricCard } from '../components/MetricCard'
import { ExportMenu, RowBox, SelectAllBox } from '../components/ExportMenu'
import { Req } from '../components/ui'
import { useRowSelection } from '../lib/useRowSelection'
import { softTone } from '../lib/utils'
import { showSaved } from '../lib/toast'
import { request } from '../lib/api'
import {
  equipmentApi, printLogSheet, STATUS_LABELS, dmy, duration,
  type Calibration, type Equipment, type EquipmentInput, type EquipmentLog, type EquipmentStatus, type LogInput,
} from '../lib/equipment'
import { DateInput } from '../components/DateInput'

const blankEquipment = (): EquipmentInput => ({
  code: '', name: '', make: '', model: '', serial_no: '', range_capacity: '', least_count: '', location: '', purchase_date: '',
  calibration_agency: '', certificate_no: '', last_calibration_date: '', calibration_due_date: '', calibration_frequency_months: 12,
  status: 'working', remarks: '',
})
const nowTime = () => new Date().toTimeString().slice(0, 5)
const today = () => new Date().toISOString().slice(0, 10)
const monthOf = (iso: string) => iso.slice(0, 7)
const monthRange = (m: string) => {
  const [y, mo] = m.split('-').map(Number)
  const last = new Date(y, mo, 0).getDate()
  return [`${m}-01`, `${m}-${String(last).padStart(2, '0')}`]
}
const monthLabel = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
/** Empty strings → null for the server */
const clean = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v === '' ? null : v])) as T

const DUE_TONE: Record<Equipment['due_state'], string> = { none: '#64748b', ok: '#16a34a', soon: '#d97706', overdue: '#dc2626' }

export function EquipmentPage() {
  const [items, setItems] = useState<Equipment[]>([])
  const [people, setPeople] = useState<Array<{ id: number; name: string }>>([])
  const [company, setCompany] = useState('Namotech Consultancy Services LLP')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [dueFilter, setDueFilter] = useState('')

  const [form, setForm] = useState<{ id: number | null; data: EquipmentInput } | null>(null)
  const [saving, setSaving] = useState(false)
  const [sheet, setSheet] = useState<Equipment | null>(null)
  // What is typed is kept on this device until it is saved (closing the app or Back keeps it)
  const draft = useFormDraft(form && `equipment:${form.id ?? 'new'}`, form, setForm)
  const [cal, setCal] = useState<Equipment | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await equipmentApi.list()
      setItems(res.data)
      setPeople(res.people)
      setError('')
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load the equipment') }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { void load() }, [load])
  useEffect(() => { request<{ data?: { company_name?: string } | null }>('/settings/company').then((c) => { if (c?.data?.company_name) setCompany(c.data.company_name) }).catch(() => undefined) }, [])

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    return items.filter((e) =>
      (!statusFilter || e.status === statusFilter) &&
      (!dueFilter || e.due_state === dueFilter) &&
      (!q || [e.code, e.name, e.make, e.model, e.serial_no, e.location, e.calibration_agency].some((x) => (x ?? '').toLowerCase().includes(q))))
  }, [items, search, statusFilter, dueFilter])

  const ticks = useRowSelection(useMemo(() => shown.map((e) => String(e.id)), [shown]))
  const counts = useMemo(() => ({
    working: items.filter((e) => e.status === 'working').length,
    soon: items.filter((e) => e.due_state === 'soon').length,
    overdue: items.filter((e) => e.due_state === 'overdue').length,
  }), [items])
  const locations = useMemo(() => [...new Set(items.map((e) => e.location).filter(Boolean) as string[])].sort(), [items])

  const save = async (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault()
    if (!form) return
    setSaving(true)
    try {
      const data = clean({ ...form.data, calibration_frequency_months: form.data.calibration_frequency_months ? Number(form.data.calibration_frequency_months) : null })
      if (form.id) await equipmentApi.update(form.id, data)
      else await equipmentApi.create(data)
      draft.clear()
      setForm(null)
      showSaved(form.id ? 'Equipment updated' : 'Equipment added')
      await load()
    } catch (e) { window.alert(e instanceof Error ? e.message : 'Could not save') }
    finally { setSaving(false) }
  }

  const remove = async (e: Equipment) => {
    if (!window.confirm(`Delete ${e.name}${e.code ? ` (${e.code})` : ''}? Its log sheet and calibration history are deleted too.`)) return
    try { await equipmentApi.remove(e.id); showSaved('Deleted'); await load() }
    catch (err) { window.alert(err instanceof Error ? err.message : 'Could not delete') }
  }

  const setField = <K extends keyof EquipmentInput>(k: K, v: EquipmentInput[K]) => setForm((f) => (f ? { ...f, data: { ...f.data, [k]: v } } : f))
  // A calibration date and a frequency give the due date
  const setCalibrated = (date: string) => setForm((f) => {
    if (!f) return f
    const months = Number(f.data.calibration_frequency_months)
    let due = f.data.calibration_due_date
    if (date && months > 0) {
      const d = new Date(`${date}T00:00:00`)
      d.setMonth(d.getMonth() + months)
      d.setDate(d.getDate() - 1)
      due = d.toISOString().slice(0, 10)
    }
    return { ...f, data: { ...f.data, last_calibration_date: date, calibration_due_date: due } }
  })

  const field = (k: keyof EquipmentInput, label: React.ReactNode, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="form-field"><span>{label}</span>
      <input value={(form?.data[k] as string | number | null) ?? ''} onChange={(e) => setField(k, e.target.value as never)} {...props} />
    </label>
  )

  return (
    <>
      <div className="page-header"><div><p className="section-label">Lab · instruments, log sheets and calibration</p></div></div>
      {error ? <div className="error-banner">{error}</div> : null}

      <div className="metric-grid" style={{ marginBottom: 14 }}>
        <MetricCard label="Instruments" value={items.length} detail={`${counts.working} working`} icon={Gauge} />
        <MetricCard label="Calibration due" value={counts.soon} detail="In the next 30 days" icon={CalendarClock} />
        <MetricCard label="Overdue" value={counts.overdue} detail="Calibration date passed" icon={AlertTriangle} />
        <MetricCard label="Logged uses" value={items.reduce((s, e) => s + (e.logs_count || 0), 0)} detail="All log sheet entries" icon={CheckCircle2} />
      </div>

      <div className="dt-toolbar dt-toolbar--box" style={{ marginBottom: 12 }}>
        <div className="dt-toolbar__start">
          <div className="search-field dt-search">
            <Search size={15} />
            <input type="search" placeholder="Search ID, name, make, location…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search equipment" />
          </div>
          <div style={{ width: 160 }}>
            <Dropdown value={statusFilter} onChange={setStatusFilter} filter={Boolean(statusFilter)} ariaLabel="Status"
              options={[{ value: '', label: 'All statuses' }, ...Object.entries(STATUS_LABELS).map(([value, s]) => ({ value, label: s.label }))]} />
          </div>
          <div style={{ width: 190 }}>
            <Dropdown value={dueFilter} onChange={setDueFilter} filter={Boolean(dueFilter)} ariaLabel="Calibration"
              options={[{ value: '', label: 'Any calibration' }, { value: 'overdue', label: 'Overdue' }, { value: 'soon', label: 'Due in 30 days' }, { value: 'ok', label: 'Calibrated' }, { value: 'none', label: 'No due date' }]} />
          </div>
        </div>
        <div className="dt-toolbar__meta">
          {ticks.selected.size ? <span className="tick-count">{ticks.selected.size} ticked <button type="button" className="link-button" onClick={ticks.clear}>Clear</button></span> : null}
          <ExportMenu title="Equipment Register" filename="equipment-register" rows={shown} rowKey={(e) => String(e.id)} selection={ticks}
            columns={[
              { label: 'ID No.', value: (e) => e.code }, { label: 'Equipment', value: (e) => e.name },
              { label: 'Make', value: (e) => e.make }, { label: 'Model', value: (e) => e.model }, { label: 'Serial No.', value: (e) => e.serial_no },
              { label: 'Range', value: (e) => e.range_capacity }, { label: 'Least Count', value: (e) => e.least_count }, { label: 'Location', value: (e) => e.location },
              { label: 'Calibrated On', value: (e) => dmy(e.last_calibration_date) }, { label: 'Calibration Due', value: (e) => dmy(e.calibration_due_date) },
              { label: 'Agency', value: (e) => e.calibration_agency }, { label: 'Certificate No.', value: (e) => e.certificate_no },
              { label: 'Status', value: (e) => STATUS_LABELS[e.status]?.label }, { label: 'Last Used', value: (e) => dmy(e.last_used) },
            ]} />
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setForm({ id: null, data: blankEquipment() })}><Plus size={14} /> Add Equipment</button>
        </div>
      </div>

      <div className="table-card">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th className="tick-col"><SelectAllBox selection={ticks} /></th>
                <th>ID No.</th><th>Equipment</th><th>Range / LC</th><th>Location</th><th>Calibrated</th><th>Due</th><th>Status</th><th>Last used</th><th></th>
              </tr>
            </thead>
            <tbody>
              {loading ? <tr><td colSpan={10} className="dt-empty">Loading…</td></tr>
                : shown.length === 0 ? <tr><td colSpan={10} className="dt-empty">{items.length ? 'Nothing matches the filters.' : 'No equipment yet. Click “Add Equipment”.'}</td></tr>
                : shown.map((e) => (
                  <tr key={e.id} className={ticks.isTicked(String(e.id)) ? 'row-ticked' : undefined}>
                    <td className="tick-col"><RowBox selection={ticks} rowKey={String(e.id)} /></td>
                    <td className="mono">{e.code || '-'}</td>
                    <td><strong>{e.name}</strong>{e.make || e.model ? <div className="text-muted" style={{ fontSize: '0.76rem' }}>{[e.make, e.model, e.serial_no ? `S/N ${e.serial_no}` : ''].filter(Boolean).join(' · ')}</div> : null}</td>
                    <td>{[e.range_capacity, e.least_count ? `LC ${e.least_count}` : ''].filter(Boolean).join(' · ') || '-'}</td>
                    <td>{e.location || '-'}</td>
                    <td className="mono">{dmy(e.last_calibration_date) || '-'}</td>
                    <td>{e.calibration_due_date
                      ? <span className="badge" style={softTone(DUE_TONE[e.due_state])} title={e.due_in_days != null ? (e.due_in_days < 0 ? `${-e.due_in_days} days overdue` : `in ${e.due_in_days} days`) : ''}>{dmy(e.calibration_due_date)}</span>
                      : '-'}</td>
                    <td><span className="badge" style={softTone(STATUS_LABELS[e.status]?.color ?? '#64748b')}>{STATUS_LABELS[e.status]?.label ?? e.status}</span></td>
                    <td className="mono">{dmy(e.last_used) || '-'}</td>
                    <td>
                      <div className="row-actions-inline">
                        <button className="btn btn-outline btn-xs" type="button" onClick={() => setSheet(e)} title="Log sheet: who used it, when, for which test"><ClipboardList size={13} /> Log sheet</button>
                        <button className="icon-btn" type="button" title="Calibration & maintenance" onClick={() => setCal(e)}><Wrench size={15} /></button>
                        <button className="icon-btn" type="button" title="Edit" onClick={() => setForm({ id: e.id, data: { ...blankEquipment(), ...Object.fromEntries(Object.entries(e).filter(([k]) => k in blankEquipment()).map(([k, v]) => [k, v ?? ''])) } as EquipmentInput })}><Pencil size={15} /></button>
                        <button className="icon-btn" type="button" title="Delete" onClick={() => void remove(e)}><Trash2 size={15} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>

      {form ? (
        <Modal title={form.id ? 'Edit equipment' : 'Add equipment'} subtitle="Equipment register" size="lg" onClose={() => setForm(null)} onSubmit={save} saving={saving} saveLabel={form.id ? 'Update' : 'Add'}>
          {draft.banner}
          <div className="form-grid-2">
            {field('name', <>Equipment name<Req /></>, { required: true, maxLength: 200, autoFocus: true, placeholder: 'e.g. Compression Testing Machine' })}
            {field('code', 'ID No.', { maxLength: 60, placeholder: 'e.g. NCS/EQ/001' })}
            {field('make', 'Make', { maxLength: 120 })}
            {field('model', 'Model', { maxLength: 120 })}
            {field('serial_no', 'Serial No.', { maxLength: 120 })}
            {field('range_capacity', 'Range / capacity', { maxLength: 120, placeholder: 'e.g. 0–2000 kN' })}
            {field('least_count', 'Least count', { maxLength: 60 })}
            <label className="form-field"><span>Location</span><ComboInput options={locations} value={form.data.location ?? ''} onChange={(v) => setField('location', v)} other={false} placeholder="e.g. Concrete lab" /></label>
            {field('purchase_date', 'Purchase date', { type: 'date' })}
            <div className="form-field"><span>Status</span>
              <Dropdown value={form.data.status} onChange={(v) => setField('status', v as EquipmentStatus)} options={Object.entries(STATUS_LABELS).map(([value, s]) => ({ value, label: s.label }))} />
            </div>
          </div>
          <div style={{ margin: '18px 0 8px', fontWeight: 700, fontSize: '0.86rem' }}>Calibration</div>
          <div className="form-grid-2">
            <label className="form-field"><span>Calibrated on</span><DateInput value={form.data.last_calibration_date ?? ''} onChange={(v) => setCalibrated(v)} /></label>
            {field('calibration_frequency_months', 'Every (months)', { type: 'number', min: 1, max: 120 })}
            {field('calibration_due_date', 'Calibration due', { type: 'date' })}
            {field('calibration_agency', 'Calibration agency', { maxLength: 200 })}
            {field('certificate_no', 'Certificate No.', { maxLength: 120 })}
          </div>
          <label className="form-field" style={{ marginTop: 12 }}><span>Remarks</span><textarea rows={2} value={form.data.remarks ?? ''} onChange={(e) => setField('remarks', e.target.value)} /></label>
        </Modal>
      ) : null}

      {sheet ? <LogSheetModal equipment={sheet} people={people} company={company} onClose={() => { setSheet(null); void load() }} /> : null}
      {cal ? <CalibrationModal equipment={cal} onClose={() => { setCal(null); void load() }} /> : null}
    </>
  )
}

// ─── Log sheet of one instrument ─────────────────────────────────────

const blankLog = (): LogInput => ({ log_date: today(), start_time: nowTime(), end_time: '', used_by: null, used_by_name: '', uid_no: '', test_name: '', condition_before: 'OK', condition_after: 'OK', remarks: '' })

function LogSheetModal({ equipment, people, company, onClose }: { equipment: Equipment; people: Array<{ id: number; name: string }>; company: string; onClose: () => void }) {
  const [month, setMonth] = useState(monthOf(today()))
  const [logs, setLogs] = useState<EquipmentLog[]>([])
  const [loading, setLoading] = useState(true)
  const [entry, setEntry] = useState<{ id: number | null; data: LogInput } | null>(null)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [from, to] = monthRange(month)
      setLogs((await equipmentApi.logs(equipment.id, from, to)).data)
    } catch { setLogs([]) }
    finally { setLoading(false) }
  }, [equipment.id, month])
  useEffect(() => { void load() }, [load])

  const ticks = useRowSelection(useMemo(() => logs.map((l) => String(l.id)), [logs]), true)
  const peopleOptions = useMemo(() => [{ value: '', label: 'Someone else (type the name)' }, ...people.map((p) => ({ value: String(p.id), label: p.name }))], [people])

  const saveEntry = async () => {
    if (!entry) return
    if (!entry.data.log_date) { window.alert('Enter the date.'); return }
    if (!entry.data.used_by && !entry.data.used_by_name?.trim()) { window.alert('Choose who used it.'); return }
    setSaving(true)
    try {
      const data = clean(entry.data)
      if (entry.id) await equipmentApi.updateLog(entry.id, data)
      else await equipmentApi.addLog(equipment.id, data)
      setEntry(null)
      showSaved('Saved')
      if (monthOf(entry.data.log_date) !== month) setMonth(monthOf(entry.data.log_date))
      else await load()
    } catch (e) { window.alert(e instanceof Error ? e.message : 'Could not save') }
    finally { setSaving(false) }
  }

  const removeEntry = async (l: EquipmentLog) => {
    if (!window.confirm('Delete this entry?')) return
    try { await equipmentApi.removeLog(l.id); await load() } catch (e) { window.alert(e instanceof Error ? e.message : 'Could not delete') }
  }

  const set = <K extends keyof LogInput>(k: K, v: LogInput[K]) => setEntry((x) => (x ? { ...x, data: { ...x.data, [k]: v } } : x))
  const printRows = ticks.selected.size ? logs.filter((l) => ticks.isTicked(String(l.id))) : logs

  return (
    <Modal title={`Log sheet · ${equipment.name}`} subtitle={[equipment.code, equipment.location].filter(Boolean).join(' · ') || 'Equipment log'} size="xl" onClose={onClose} footer={null}>
      <div className="dt-toolbar" style={{ marginBottom: 10 }}>
        <div className="dt-toolbar__start">
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.84rem' }}>Month
            <input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} style={{ width: 170 }} />
          </label>
          <span className="sync-pill">{logs.length} {logs.length === 1 ? 'entry' : 'entries'}</span>
        </div>
        <div className="dt-toolbar__meta">
          <ExportMenu title={`Log Sheet ${equipment.code ? `${equipment.code} ` : ''}${equipment.name} ${monthLabel(month)}`} filename={`log-sheet-${equipment.code || equipment.name}-${month}`}
            rows={logs} rowKey={(l) => String(l.id)} selection={ticks}
            columns={[
              { label: 'UID No.', value: (l) => l.uid_no }, { label: 'Date', value: (l) => dmy(l.log_date) }, { label: 'Start', value: (l) => l.start_time }, { label: 'End', value: (l) => l.end_time },
              { label: 'Duration', value: (l) => duration(l.start_time, l.end_time) }, { label: 'Used by', value: (l) => l.used_by_name },
              { label: 'Test / Purpose', value: (l) => l.test_name },
              { label: 'Before', value: (l) => l.condition_before }, { label: 'After', value: (l) => l.condition_after }, { label: 'Remarks', value: (l) => l.remarks },
            ]} />
          <button type="button" className="btn btn-outline btn-sm" onClick={() => printLogSheet(equipment, printRows, monthLabel(month), company)}
            title={ticks.selected.size ? 'Print the ticked entries' : 'Print the month’s log sheet (with blank lines to fill by hand)'}><Printer size={14} /> Print</button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setEntry({ id: null, data: blankLog() })}><Plus size={14} /> New entry</button>
        </div>
      </div>

      {entry ? (
        <div className="surface" style={{ padding: 12, marginBottom: 12, border: '1px solid var(--color-primary-ring, #bfd3fe)' }}>
          <div className="form-grid-2" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
            <label className="form-field"><span>Date<Req /></span><DateInput value={entry.data.log_date} onChange={(v) => set('log_date', v)} /></label>
            <label className="form-field"><span>Start</span><input type="time" value={entry.data.start_time ?? ''} onChange={(e) => set('start_time', e.target.value)} /></label>
            <label className="form-field"><span>End</span>
              <span style={{ display: 'flex', gap: 4 }}>
                <input type="time" value={entry.data.end_time ?? ''} onChange={(e) => set('end_time', e.target.value)} />
                <button type="button" className="btn btn-outline btn-xs" onClick={() => set('end_time', nowTime())} title="Now">Now</button>
              </span>
            </label>
            <div className="form-field"><span>Used by<Req /></span>
              <Dropdown value={entry.data.used_by ? String(entry.data.used_by) : ''} options={peopleOptions} searchable
                onChange={(v) => setEntry((x) => (x ? { ...x, data: { ...x.data, used_by: v ? Number(v) : null, used_by_name: v ? people.find((p) => String(p.id) === v)?.name ?? '' : x.data.used_by_name } } : x))} />
            </div>
            {!entry.data.used_by ? <label className="form-field"><span>Name</span><input value={entry.data.used_by_name ?? ''} onChange={(e) => set('used_by_name', e.target.value)} maxLength={150} /></label> : null}
            <label className="form-field"><span>UID No.</span><input value={entry.data.uid_no ?? ''} onChange={(e) => set('uid_no', e.target.value)} maxLength={60} /></label>
            <label className="form-field" style={{ gridColumn: 'span 2' }}><span>Test / purpose</span><input value={entry.data.test_name ?? ''} onChange={(e) => set('test_name', e.target.value)} maxLength={200} placeholder="e.g. Compressive strength of cubes" /></label>
            <div className="form-field"><span>Condition before</span><Dropdown value={entry.data.condition_before ?? ''} onChange={(v) => set('condition_before', v || null)} options={[{ value: 'OK', label: 'OK' }, { value: 'Not OK', label: 'Not OK' }, { value: '', label: '—' }]} /></div>
            <div className="form-field"><span>Condition after</span><Dropdown value={entry.data.condition_after ?? ''} onChange={(v) => set('condition_after', v || null)} options={[{ value: 'OK', label: 'OK' }, { value: 'Not OK', label: 'Not OK' }, { value: '', label: '—' }]} /></div>
            <label className="form-field" style={{ gridColumn: 'span 2' }}><span>Remarks</span><input value={entry.data.remarks ?? ''} onChange={(e) => set('remarks', e.target.value)} maxLength={500} /></label>
          </div>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 10 }}>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setEntry(null)}>Cancel</button>
            <button type="button" className="btn btn-primary btn-sm" disabled={saving} onClick={() => void saveEntry()}>{saving ? 'Saving…' : entry.id ? 'Update entry' : 'Add entry'}</button>
          </div>
        </div>
      ) : null}

      <div className="table-card">
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th className="tick-col"><SelectAllBox selection={ticks} /></th><th>UID No.</th><th>Date</th><th>Time</th><th>Used by</th><th>Test / Purpose</th><th>Before</th><th>After</th><th>Remarks</th><th></th></tr></thead>
            <tbody>
              {loading ? <tr><td colSpan={10} className="dt-empty">Loading…</td></tr>
                : logs.length === 0 ? <tr><td colSpan={10} className="dt-empty">No entries in {monthLabel(month)}.</td></tr>
                : logs.map((l) => (
                  <tr key={l.id} className={ticks.isTicked(String(l.id)) ? 'row-ticked' : undefined}>
                    <td className="tick-col"><RowBox selection={ticks} rowKey={String(l.id)} /></td>
                    <td className="mono">{l.uid_no || '-'}</td>
                    <td className="mono">{dmy(l.log_date)}</td>
                    <td className="mono">{[l.start_time, l.end_time].filter(Boolean).join('–')}{duration(l.start_time, l.end_time) ? <div className="text-muted" style={{ fontSize: '0.74rem' }}>{duration(l.start_time, l.end_time)}</div> : null}</td>
                    <td>{l.used_by_name || '-'}</td>
                    <td><ReadMore text={l.test_name} title="Test / Purpose" /></td>
                    <td><span className="badge" style={softTone(l.condition_before === 'Not OK' ? '#dc2626' : '#16a34a')}>{l.condition_before || '-'}</span></td>
                    <td><span className="badge" style={softTone(l.condition_after === 'Not OK' ? '#dc2626' : '#16a34a')}>{l.condition_after || '-'}</span></td>
                    <td className="text-muted"><ReadMore text={l.remarks} title="Remarks" /></td>
                    <td><div className="row-actions-inline">
                      <button className="icon-btn" type="button" title="Edit" onClick={() => setEntry({ id: l.id, data: { log_date: l.log_date, start_time: l.start_time ?? '', end_time: l.end_time ?? '', used_by: l.used_by, used_by_name: l.used_by_name ?? '', uid_no: l.uid_no ?? '', test_name: l.test_name ?? '', condition_before: l.condition_before ?? '', condition_after: l.condition_after ?? '', remarks: l.remarks ?? '' } })}><Pencil size={15} /></button>
                      <button className="icon-btn" type="button" title="Delete" onClick={() => void removeEntry(l)}><Trash2 size={15} /></button>
                    </div></td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
    </Modal>
  )
}

// ─── Calibration & maintenance history ───────────────────────────────

function CalibrationModal({ equipment, onClose }: { equipment: Equipment; onClose: () => void }) {
  const [list, setList] = useState<Calibration[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [f, setF] = useState({ kind: 'calibration', done_on: today(), next_due_on: '', agency: equipment.calibration_agency ?? '', certificate_no: '', result: 'Satisfactory', cost: '', remarks: '' })

  const load = useCallback(async () => {
    setLoading(true)
    try { setList((await equipmentApi.calibrations(equipment.id)).data) } catch { setList([]) }
    finally { setLoading(false) }
  }, [equipment.id])
  useEffect(() => { void load() }, [load])

  const add = async (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault()
    setSaving(true)
    try {
      await equipmentApi.addCalibration(equipment.id, clean({ ...f, cost: f.cost === '' ? null : Number(f.cost) } as unknown as Partial<Calibration>))
      showSaved('Saved')
      setF((x) => ({ ...x, certificate_no: '', remarks: '', cost: '', next_due_on: '' }))
      await load()
    } catch (e) { window.alert(e instanceof Error ? e.message : 'Could not save') }
    finally { setSaving(false) }
  }
  const remove = async (c: Calibration) => {
    if (!window.confirm('Delete this record?')) return
    try { await equipmentApi.removeCalibration(c.id); await load() } catch (e) { window.alert(e instanceof Error ? e.message : 'Could not delete') }
  }

  return (
    <Modal title={`Calibration & maintenance · ${equipment.name}`} subtitle={equipment.code ?? undefined} size="lg" onClose={onClose} onSubmit={add} saving={saving} saveLabel="Add record" cancelLabel="Close">
      <div className="form-grid-2" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
        <div className="form-field"><span>Kind</span>
          <Dropdown value={f.kind} onChange={(v) => setF({ ...f, kind: v })} options={[{ value: 'calibration', label: 'Calibration' }, { value: 'maintenance', label: 'Maintenance' }, { value: 'repair', label: 'Repair' }]} />
        </div>
        <label className="form-field"><span>Done on<Req /></span><DateInput required value={f.done_on} onChange={(v) => setF({ ...f, done_on: v })} /></label>
        <label className="form-field"><span>Next due</span><DateInput value={f.next_due_on} onChange={(v) => setF({ ...f, next_due_on: v })} title={equipment.calibration_frequency_months ? `Empty: ${equipment.calibration_frequency_months} months later` : ''} /></label>
        <label className="form-field"><span>Agency</span><input value={f.agency} onChange={(e) => setF({ ...f, agency: e.target.value })} maxLength={200} /></label>
        <label className="form-field"><span>Certificate No.</span><input value={f.certificate_no} onChange={(e) => setF({ ...f, certificate_no: e.target.value })} maxLength={120} /></label>
        <label className="form-field"><span>Result</span><input value={f.result} onChange={(e) => setF({ ...f, result: e.target.value })} maxLength={60} /></label>
        <label className="form-field"><span>Cost (₹)</span><input type="number" min="0" step="any" value={f.cost} onChange={(e) => setF({ ...f, cost: e.target.value })} /></label>
        <label className="form-field" style={{ gridColumn: 'span 2' }}><span>Remarks</span><input value={f.remarks} onChange={(e) => setF({ ...f, remarks: e.target.value })} maxLength={500} /></label>
      </div>
      <p className="text-muted" style={{ fontSize: '0.78rem', margin: '8px 0 12px' }}>A calibration record also updates the instrument’s calibration date, due date, agency and certificate.</p>
      <table className="data-table">
        <thead><tr><th>Kind</th><th>Done on</th><th>Next due</th><th>Agency</th><th>Certificate</th><th>Result</th><th>Cost</th><th></th></tr></thead>
        <tbody>
          {loading ? <tr><td colSpan={8} className="text-muted">Loading…</td></tr>
            : list.length === 0 ? <tr><td colSpan={8} className="text-muted">No records yet.</td></tr>
            : list.map((c) => (
              <tr key={c.id}>
                <td style={{ textTransform: 'capitalize' }}>{c.kind}</td><td className="mono">{dmy(c.done_on)}</td><td className="mono">{dmy(c.next_due_on) || '-'}</td>
                <td>{c.agency || '-'}</td><td>{c.certificate_no || '-'}</td><td>{c.result || '-'}</td><td className="mono">{c.cost != null ? `₹${c.cost}` : '-'}</td>
                <td><button className="icon-btn" type="button" title="Delete" onClick={() => void remove(c)}><Trash2 size={15} /></button></td>
              </tr>
            ))}
        </tbody>
      </table>
    </Modal>
  )
}
