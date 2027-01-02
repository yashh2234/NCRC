import { ReadMore } from '../components/ReadMore'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { useFormDraft } from '../components/FormDraft'
import { Plus, Pencil, Trash2, Search } from 'lucide-react'
import { Modal } from '../components/Modal'
import { ExportMenu, RowBox, SelectAllBox } from '../components/ExportMenu'
import { Req } from '../components/ui'
import { useRowSelection } from '../lib/useRowSelection'
import { showSaved } from '../lib/toast'
import { equipmentApi, dmy, nextCode, type Equipment, type EquipmentInput } from '../lib/equipment'
import { DateRangeFilter } from '../components/DateRangeFilter'
import { DateInput } from '../components/DateInput'
import { NoLink } from '../components/NoLink'

/**
 * Equipment register, kept simple: each instrument (or set, with its Nos.), its agency / client and mobile No.,
 * and the day it went out of the office and the day it came back in (both typed in its form).
 */
const blankEquipment = (): EquipmentInput => ({
  code: '', name: '', qty: 1, agency_name: '', mobile_no: '', location: '', out_date: '', in_date: '', remarks: '',
})
/** Empty strings → null for the server */
const clean = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v === '' ? null : v])) as T

export function EquipmentPage() {
  const [items, setItems] = useState<Equipment[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  // The date filter: an Out date or In date within From–To
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')

  const [form, setForm] = useState<{ id: number | null; data: EquipmentInput } | null>(null)
  const [saving, setSaving] = useState(false)
  // What is typed is kept on this device until it is saved (closing the app or Back keeps it)
  const draft = useFormDraft(form && `equipment:${form.id ?? 'new'}`, form, setForm)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setItems((await equipmentApi.list()).data)
      setError('')
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load the equipment') }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { void load() }, [load])

  // Latest added on top (the server sends them so)
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    // Out date or In date within From–To (no filter: everything)
    const inRange = (dates: Array<string | null>) => (!from && !to) || dates.some((d) => !!d && (!from || d.slice(0, 10) >= from) && (!to || d.slice(0, 10) <= to))
    return items.filter((e) =>
      inRange([e.out_date, e.in_date]) &&
      (!q || [e.code, e.name, e.agency_name, e.mobile_no, e.location, e.remarks].some((x) => (x ?? '').toLowerCase().includes(q))))
  }, [items, search, from, to])

  const ticks = useRowSelection(useMemo(() => shown.map((e) => String(e.id)), [shown]))

  const save = async (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault()
    if (!form) return
    if (form.data.out_date && form.data.in_date && form.data.in_date < form.data.out_date) { window.alert('The In date is before the Out date.'); return }
    setSaving(true)
    try {
      const data = clean({ ...form.data, qty: Number(form.data.qty) || 1 })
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
    if (!window.confirm(`Delete ${e.name}${e.code ? ` (${e.code})` : ''}?`)) return
    try { await equipmentApi.remove(e.id); showSaved('Deleted'); await load() }
    catch (err) { window.alert(err instanceof Error ? err.message : 'Could not delete') }
  }

  const setField = <K extends keyof EquipmentInput>(k: K, v: EquipmentInput[K]) => setForm((f) => (f ? { ...f, data: { ...f.data, [k]: v } } : f))
  const field = (k: keyof EquipmentInput, label: React.ReactNode, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="form-field"><span>{label}</span>
      <input value={(form?.data[k] as string | number | null) ?? ''} onChange={(e) => setField(k, e.target.value as never)} {...props} />
    </label>
  )
  const edit = (e: Equipment) => setForm({
    id: e.id,
    data: Object.fromEntries(Object.keys(blankEquipment()).map((k) => [k, e[k as keyof EquipmentInput] ?? ''])) as unknown as EquipmentInput,
  })

  return (
    <>
      <div className="page-header"><div><p className="section-label">Equipment · out of the office and back in</p></div></div>
      {error ? <div className="error-banner">{error}</div> : null}

      <div className="dt-toolbar" style={{ marginBottom: 12 }}>
        <div className="dt-toolbar__start">
          <div className="search-field dt-search">
            <Search size={15} />
            <input type="search" placeholder="Search ID, name, agency, location…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search equipment" />
          </div>
          <span className="text-muted" style={{ fontSize: '0.82rem', fontWeight: 600 }}>Out / In date</span>
          <DateRangeFilter start={from} end={to} onApply={(a, b) => { setFrom(a); setTo(b) }} onClear={() => { setFrom(''); setTo('') }} />
        </div>
        <div className="dt-toolbar__meta">
          {ticks.selected.size ? <span className="tick-count">{ticks.selected.size} ticked <button type="button" className="link-button" onClick={ticks.clear}>Clear</button></span> : null}
          <ExportMenu title="Equipment Register" filename="equipment-register" rows={shown} rowKey={(e) => String(e.id)} selection={ticks}
            columns={[
              { label: 'ID No.', value: (e) => e.code }, { label: 'Equipment', value: (e) => e.name }, { label: 'Qty / Nos.', value: (e) => e.qty },
              { label: 'Agency / Client Name', value: (e) => e.agency_name }, { label: 'Mobile No.', value: (e) => e.mobile_no },
              { label: 'Out Date', value: (e) => dmy(e.out_date) }, { label: 'In Date', value: (e) => dmy(e.in_date) },
              { label: 'Location', value: (e) => e.location }, { label: 'Remarks', value: (e) => e.remarks },
            ]} />
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setForm({ id: null, data: { ...blankEquipment(), code: nextCode(items) } })}><Plus size={14} /> Add Equipment</button>
        </div>
      </div>

      <div className="table-card">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th className="tick-col"><SelectAllBox selection={ticks} /></th>
                <th>ID No.</th><th>Equipment</th><th>Qty / Nos.</th><th>Agency / Client Name</th><th>Mobile No.</th><th>Out date</th><th>In date</th><th>Location</th><th></th>
              </tr>
            </thead>
            <tbody>
              {loading ? <tr><td colSpan={10} className="dt-empty">Loading…</td></tr>
                : shown.length === 0 ? <tr><td colSpan={10} className="dt-empty">{items.length ? 'Nothing matches the filters.' : 'No equipment yet. Click “Add Equipment”.'}</td></tr>
                : shown.map((e) => (
                  <tr key={e.id} className={ticks.isTicked(String(e.id)) ? 'row-ticked' : undefined}>
                    <td className="tick-col"><RowBox selection={ticks} rowKey={String(e.id)} /></td>
                    <td style={{ whiteSpace: 'nowrap' }}>{e.code ? <NoLink title="Open equipment" onClick={() => edit(e)}>{e.code}</NoLink> : '-'}</td>
                    <td><strong>{e.name}</strong>{e.remarks ? <div className="text-muted" style={{ fontSize: '0.76rem' }}><ReadMore text={e.remarks} title="Remarks" /></div> : null}</td>
                    <td>{e.qty || 1}</td>
                    <td>{e.agency_name || '-'}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{e.mobile_no || '-'}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{dmy(e.out_date) || '-'}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{dmy(e.in_date) || '-'}</td>
                    <td>{e.location || '-'}</td>
                    <td>
                      <div className="row-actions-inline">
                        <button className="icon-btn" type="button" title="Edit" onClick={() => edit(e)}><Pencil size={15} /></button>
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
        <Modal title={form.id ? 'Edit equipment' : 'Add equipment'} subtitle="Equipment register" size="md" onClose={() => setForm(null)} onSubmit={save} saving={saving} saveLabel={form.id ? 'Update' : 'Add'}>
          {draft.banner}
          <div className="form-grid-2">
            <div style={{ gridColumn: 'span 2' }}>{field('name', <>Equipment name<Req /></>, { required: true, maxLength: 200, autoFocus: true, placeholder: 'e.g. Cube Mould 150 mm' })}</div>
            {field('code', 'ID No.', { maxLength: 60, title: 'Filled in with the next number; change it if needed' })}
            {field('qty', <>Qty / Nos.<Req /></>, { type: 'number', min: 1, max: 100000, required: true })}
            {field('agency_name', 'Agency / Client Name', { maxLength: 200 })}
            {field('mobile_no', 'Mobile No.', { maxLength: 20, inputMode: 'tel' })}
            <label className="form-field"><span>Out date</span><DateInput value={form.data.out_date ?? ''} onChange={(v) => setField('out_date', v)} /></label>
            <label className="form-field"><span>In date</span><DateInput value={form.data.in_date ?? ''} onChange={(v) => setField('in_date', v)} /></label>
            <div style={{ gridColumn: 'span 2' }}>{field('location', 'Location', { maxLength: 150, placeholder: 'e.g. Concrete lab' })}</div>
          </div>
          <label className="form-field" style={{ marginTop: 12 }}><span>Remarks</span><textarea rows={2} value={form.data.remarks ?? ''} onChange={(e) => setField('remarks', e.target.value)} /></label>
        </Modal>
      ) : null}
    </>
  )
}
