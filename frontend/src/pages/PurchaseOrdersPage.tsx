import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { useFormDraft } from '../components/FormDraft'
import { Plus, Printer, Pencil, Trash2, X } from 'lucide-react'
import { DateRangeFilter } from '../components/DateRangeFilter'
import { api, request } from '../lib/api'
import { DataTable } from '../components/DataTable'
import type { PurchaseOrder, PurchaseOrderListItem } from '../lib/types'
import { Req } from '../components/ui'
import { Modal } from '../components/Modal'
import { Dropdown } from '../components/Dropdown'
import { Select } from '../components/Select'
import { HistoryButton } from '../components/History'
import { openPurchaseOrderPrint } from '../lib/purchaseOrderPrint'
import { showSaved } from '../lib/toast'
import { NoLink } from '../components/NoLink'
import { DateInput } from '../components/DateInput'

interface POItemForm {
  description: string
  qty: string
  unit: string
  rate: string
  discount: string
}

interface POForm {
  date: string
  purchase_order: string
  vendor_id: string
  agency_name: string
  vendor_gst_no: string
  reporting_address: string
  vendor_ref_no: string
  vendor_ref_date: string
  transportation: string
  advance_amount: string
  gst_percent: string
  remark: string
  items: POItemForm[]
}

/** An approved vendor from Vendor Registration (Outsource page) */
interface VendorOption {
  id: number
  vendor_name: string
  contact_person?: string | null
  mobile?: string | null
  address?: string | null
  city?: string | null
  state?: string | null
  pincode?: string | null
  gst_no?: string | null
  work_category?: string | null
}

const GST_RATES = ['18', '12', '5', '28', '0']
const blankItem = (): POItemForm => ({ description: '', qty: '1', unit: '', rate: '', discount: '' })
const today = () => new Date().toISOString().slice(0, 10)
const emptyForm = (): POForm => ({
  date: today(), purchase_order: '', vendor_id: '', agency_name: '', vendor_gst_no: '', reporting_address: '',
  vendor_ref_no: '', vendor_ref_date: '', transportation: '', advance_amount: '', gst_percent: '18', remark: '',
  items: [blankItem()],
})

const num = (v: string | number | null | undefined) => {
  const n = parseFloat(String(v ?? ''))
  return Number.isFinite(n) ? n : 0
}
const money = (v: number) => new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v)
const itemAmount = (item: POItemForm) => Math.max(0, num(item.qty || '1') * num(item.rate) - num(item.discount))

/** Same sums as the server: GST on items + transportation; net = that + GST − advance */
function totals(f: POForm) {
  const items = f.items.reduce((sum, item) => sum + itemAmount(item), 0)
  const base = items + num(f.transportation)
  const gst = Math.round(base * num(f.gst_percent) / 100 * 100) / 100
  return { items, gst, net: base + gst - num(f.advance_amount) }
}

function vendorAddress(v: VendorOption) {
  const line = [v.city, v.state].filter(Boolean).join(', ') + (v.pincode ? ` - ${v.pincode}` : '')
  return [v.address, line.trim()].filter(Boolean).join('\n')
}

export function PurchaseOrdersPage() {
  const [orders, setOrders] = useState<PurchaseOrder[]>([])
  const [vendors, setVendors] = useState<VendorOption[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState<POForm>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [localError, setLocalError] = useState('')
  const [formError, setFormError] = useState('')
  // What is typed is kept on this device until it is saved (closing the app or Back keeps it)
  const draft = useFormDraft(showForm && `purchase-order:${editingId ?? 'new'}`, form, setForm)
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const params: Record<string, string> = {}
      if (startDate) params.start_date = startDate
      if (endDate) params.end_date = endDate
      const data = await api.purchaseOrders(params)
      setOrders(data.data)
      setLocalError('')
    } catch {
      setLocalError('Unable to load purchase orders')
    } finally {
      setLoading(false)
    }
  }, [startDate, endDate])

  useEffect(() => { void load() }, [load])
  useEffect(() => { request<VendorOption[]>('/vendors/list').then(setVendors).catch(() => setVendors([])) }, [])

  const sums = useMemo(() => totals(form), [form])
  const vendorOptions = useMemo(() => [
    { value: '', label: 'Not in the vendor list (type below)' },
    ...vendors.map((v) => ({ value: String(v.id), label: v.vendor_name + (v.work_category ? ` · ${v.work_category}` : '') })),
  ], [vendors])

  const setField = <K extends keyof POForm>(field: K, value: POForm[K]) => setForm((prev) => ({ ...prev, [field]: value }))

  const pickVendor = (id: string) => {
    const v = vendors.find((x) => String(x.id) === id)
    setForm((prev) => v
      ? { ...prev, vendor_id: id, agency_name: v.vendor_name, vendor_gst_no: v.gst_no ?? '', reporting_address: vendorAddress(v) || prev.reporting_address }
      : { ...prev, vendor_id: '' })
  }

  const updateItem = (index: number, field: keyof POItemForm, value: string) => {
    setForm((prev) => ({ ...prev, items: prev.items.map((item, i) => (i === index ? { ...item, [field]: value } : item)) }))
  }
  const addItem = () => setForm((prev) => ({ ...prev, items: [...prev.items, blankItem()] }))
  const removeItem = (index: number) => setForm((prev) => (prev.items.length <= 1 ? prev : { ...prev, items: prev.items.filter((_, i) => i !== index) }))

  const beginCreate = async () => {
    setEditingId(null)
    setFormError('')
    const fresh = emptyForm()
    setForm(fresh)
    setShowForm(true)
    try {
      const res = await api.nextPurchaseOrderNumber(fresh.date)
      setForm((prev) => (prev.purchase_order ? prev : { ...prev, purchase_order: res.number }))
    } catch { /* the server gives the number on save */ }
  }

  const beginEdit = (po: PurchaseOrder) => {
    setEditingId(po.iPurchaseorderId)
    setFormError('')
    setForm({
      date: po.date ?? today(),
      purchase_order: po.purchase_order ?? '',
      vendor_id: po.vendor_id ? String(po.vendor_id) : '',
      agency_name: po.agency_name ?? '',
      vendor_gst_no: po.vendor_gst_no ?? '',
      reporting_address: po.reporting_address ?? '',
      vendor_ref_no: po.vendor_ref_no ?? '',
      vendor_ref_date: po.vendor_ref_date ?? '',
      transportation: num(po.transportation) ? String(po.transportation) : '',
      advance_amount: num(po.advance_amount) ? String(po.advance_amount) : '',
      gst_percent: po.gst_percent != null && po.gst_percent !== '' ? String(num(po.gst_percent)) : '18',
      remark: po.remark ?? '',
      items: po.items && po.items.length > 0
        ? po.items.map((item: PurchaseOrderListItem) => ({
            description: item.description ?? '',
            qty: String(num(item.set_count) || 1),
            unit: item.unit ?? '',
            rate: String(item.rate ?? ''),
            discount: num(item.discount) ? String(item.discount) : '',
          }))
        : [blankItem()],
    })
    setShowForm(true)
  }

  const closeForm = () => { setShowForm(false); setEditingId(null) }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFormError('')
    const items = form.items.filter((item) => item.description.trim() || num(item.rate))
    if (items.length === 0) { setFormError('Add at least one item.'); return }
    if (items.some((item) => !item.description.trim())) { setFormError('Every item needs a description.'); return }
    setSaving(true)
    try {
      const payload = {
        date: form.date,
        purchase_order: form.purchase_order.trim(),
        vendor_id: form.vendor_id ? Number(form.vendor_id) : null,
        agency_name: form.agency_name.trim(),
        vendor_gst_no: form.vendor_gst_no.trim() || null,
        reporting_address: form.reporting_address.trim() || null,
        vendor_ref_no: form.vendor_ref_no.trim() || null,
        vendor_ref_date: form.vendor_ref_date || null,
        transportation: num(form.transportation),
        advance_amount: num(form.advance_amount),
        gst_percent: num(form.gst_percent),
        remark: form.remark.trim() || null,
        items: items.map((item) => ({ description: item.description.trim(), qty: num(item.qty || '1'), unit: item.unit.trim() || null, rate: num(item.rate), discount: num(item.discount) })),
      }
      if (editingId) await api.updatePurchaseOrder(editingId, payload)
      else await api.createPurchaseOrder(payload)
      draft.clear()
      closeForm()
      showSaved(editingId ? 'Purchase order updated' : 'Purchase order created')
      await load()
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Failed to save purchase order')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (po: PurchaseOrder) => {
    if (!window.confirm(`Delete purchase order ${po.purchase_order}?`)) return
    try {
      await api.deletePurchaseOrder(po.iPurchaseorderId)
      if (editingId === po.iPurchaseorderId) closeForm()
      showSaved('Purchase order deleted')
      await load()
    } catch (e) {
      setLocalError(e instanceof Error ? e.message : 'Failed to delete purchase order')
    }
  }

  // In the invoice design, with NCS LLP's current address
  const handlePrint = async (id: number) => {
    const w = window.open('', '_blank')
    try {
      const { data } = await api.purchaseOrder(id)
      openPurchaseOrderPrint(data, w)
    } catch {
      w?.close()
      setLocalError('Failed to load print view')
    }
  }

  const cell: React.CSSProperties = { width: '100%', border: 'none', padding: '6px 4px', fontSize: '0.82rem', background: 'transparent' }
  const th: React.CSSProperties = { padding: '8px 6px', fontSize: '0.7rem', textTransform: 'uppercase' }

  return (
    <>
      <div className="page-header">
        <div>
          <p className="section-label">Procurement</p>
        </div>
      </div>

      {localError && <div className="error-banner">{localError}</div>}

      <DataTable
        columns={[
          { key: 'date', label: 'Date' },
          { key: 'purchase_order', label: 'PO No' },
          { key: 'agency_name', label: 'Vendor' },
          { key: 'reporting_address', label: 'Address' },
          { key: 'vendor_ref_no', label: 'Vendor Ref' },
          { key: 'vendor_ref_date', label: 'Ref Date' },
          { key: 'total_amount', label: 'Items Total', align: 'right' },
          { key: 'net_amount', label: 'Net Amount', align: 'right' },
          { key: 'actions', label: '', sortable: false },
        ]}
        rows={loading ? [] : orders.map((po) => ({
          id: po.iPurchaseorderId,
          date: <span className="mono">{po.date ?? '-'}</span>,
          agency_name: po.agency_name ?? '-',
          reporting_address: <span className="text-muted">{po.reporting_address ?? '-'}</span>,
          purchase_order: <NoLink title="Open purchase order" onClick={() => beginEdit(po)}>{po.purchase_order}</NoLink>,
          vendor_ref_no: po.vendor_ref_no ?? '-',
          vendor_ref_date: <span className="mono">{po.vendor_ref_date ?? '-'}</span>,
          total_amount: <span className="mono">{money(num(po.total_amount))}</span>,
          net_amount: <span className="mono"><strong>{money(num(po.net_amount))}</strong></span>,
          actions: <div className="row-actions-inline">
            <button className="icon-btn" onClick={() => void handlePrint(po.iPurchaseorderId)} type="button" title="Print"><Printer size={15} /></button>
            <HistoryButton className="icon-btn" type="PurchaseOrder" id={po.iPurchaseorderId} title={`Purchase order ${po.purchase_order ?? ''}`} />
            <button className="icon-btn" onClick={() => beginEdit(po)} type="button" title="Edit"><Pencil size={15} /></button>
            <button className="icon-btn" onClick={() => void handleDelete(po)} type="button" title="Delete"><Trash2 size={15} /></button>
          </div>,
        }))}
        exportable={true}
        filename="purchase-orders"
        exportTitle="Purchase Orders"
        showCount={false}
        emptyText={loading ? 'Loading...' : 'No records found.'}
        toolbarStart={<DateRangeFilter start={startDate} end={endDate} onApply={(start, end) => { setStartDate(start); setEndDate(end) }} />}
        toolbarAfterExport={<button className="btn btn-primary btn-sm" onClick={() => void beginCreate()} type="button"><Plus size={14} /> New Purchase Order</button>}
      />

      {showForm && (
        <Modal title={editingId ? 'Edit Purchase Order' : 'New Purchase Order'} subtitle={editingId ? 'Update' : 'Create'} onClose={closeForm} size="lg" onSubmit={handleSubmit} saveLabel={saving ? 'Saving…' : editingId ? 'Update PO' : 'Create PO'}>
          {draft.banner}
          <div className="form-grid-2">
            <label className="form-field"><span>Date<Req /></span><DateInput value={form.date} onChange={(v) => setField('date', v)} required /></label>
            <label className="form-field"><span>PO No</span><input value={form.purchase_order} onChange={(e) => setField('purchase_order', e.target.value)} placeholder="Given on save" /></label>
          </div>

          <div className="form-field" style={{ marginTop: 12 }}>
            <span>Vendor (from Vendor Registration)</span>
            <Dropdown value={form.vendor_id} options={vendorOptions} onChange={pickVendor} searchable placeholder="Choose a registered vendor" />
          </div>
          <div className="form-grid-2" style={{ marginTop: 12 }}>
            <label className="form-field"><span>Vendor / Agency Name<Req /></span><input value={form.agency_name} onChange={(e) => setField('agency_name', e.target.value)} required /></label>
            <label className="form-field"><span>Vendor GSTIN</span><input value={form.vendor_gst_no} onChange={(e) => setField('vendor_gst_no', e.target.value.toUpperCase())} maxLength={15} /></label>
          </div>
          <label className="form-field" style={{ marginTop: 12 }}><span>Address</span><textarea value={form.reporting_address} onChange={(e) => setField('reporting_address', e.target.value)} rows={2} maxLength={222} /></label>
          <div className="form-grid-2" style={{ marginTop: 12 }}>
            <label className="form-field"><span>Vendor Ref No</span><input value={form.vendor_ref_no} onChange={(e) => setField('vendor_ref_no', e.target.value)} /></label>
            <label className="form-field"><span>Vendor Ref Date</span><DateInput value={form.vendor_ref_date} onChange={(v) => setField('vendor_ref_date', v)} /></label>
          </div>

          <div style={{ marginTop: 20, marginBottom: 8 }}><strong style={{ fontSize: '0.84rem' }}>Items</strong></div>
          <div style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', marginBottom: 12, overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ background: 'var(--surface-sunken)' }}>
                  <th style={{ ...th, textAlign: 'left' }}>Description</th>
                  <th style={{ ...th, textAlign: 'right', width: 60 }}>Qty</th>
                  <th style={{ ...th, textAlign: 'center', width: 64 }}>Unit</th>
                  <th style={{ ...th, textAlign: 'right', width: 90 }}>Rate</th>
                  <th style={{ ...th, textAlign: 'right', width: 80 }}>Disc (₹)</th>
                  <th style={{ ...th, textAlign: 'right', width: 100 }}>Amount</th>
                  <th style={{ ...th, width: 32 }}></th>
                </tr>
              </thead>
              <tbody>
                {form.items.map((item, index) => (
                  <tr key={index} style={{ borderTop: '1px solid var(--color-border-light)' }}>
                    <td style={{ padding: 2 }}><input value={item.description} onChange={(e) => updateItem(index, 'description', e.target.value)} placeholder="Item / work description" maxLength={222} style={cell} /></td>
                    <td style={{ padding: 2 }}><input type="number" min="0" step="any" value={item.qty} onChange={(e) => updateItem(index, 'qty', e.target.value)} style={{ ...cell, textAlign: 'right' }} /></td>
                    <td style={{ padding: 2 }}><input value={item.unit} onChange={(e) => updateItem(index, 'unit', e.target.value)} placeholder="Nos" style={{ ...cell, textAlign: 'center' }} /></td>
                    <td style={{ padding: 2 }}><input type="number" min="0" step="any" value={item.rate} onChange={(e) => updateItem(index, 'rate', e.target.value)} placeholder="0" style={{ ...cell, textAlign: 'right' }} /></td>
                    <td style={{ padding: 2 }}><input type="number" min="0" step="any" value={item.discount} onChange={(e) => updateItem(index, 'discount', e.target.value)} placeholder="0" style={{ ...cell, textAlign: 'right' }} /></td>
                    <td style={{ padding: 2 }}><span className="mono" style={{ display: 'block', padding: '6px 4px', textAlign: 'right' }}>{money(itemAmount(item))}</span></td>
                    <td style={{ padding: 2 }}><button className="icon-btn" onClick={() => removeItem(index)} type="button" title="Remove" disabled={form.items.length <= 1} style={{ width: 28, height: 28 }}><X size={14} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button className="ghost-button" onClick={addItem} type="button" style={{ width: '100%', fontSize: '0.82rem', borderTop: '1px solid var(--color-border)', borderRadius: 0 }}>+ Add Item</button>
          </div>

          <div className="form-grid-2">
            <label className="form-field"><span>Transportation (₹)</span><input type="number" min="0" step="any" value={form.transportation} onChange={(e) => setField('transportation', e.target.value)} placeholder="0" /></label>
            <label className="form-field"><span>GST rate</span>
              <Select value={form.gst_percent} onChange={(e) => setField('gst_percent', e.target.value)}>
                {GST_RATES.map((r) => <option key={r} value={r}>{r === '0' ? 'No GST' : `${r}%`}</option>)}
              </Select>
            </label>
            <label className="form-field"><span>Advance paid (₹)</span><input type="number" min="0" step="any" value={form.advance_amount} onChange={(e) => setField('advance_amount', e.target.value)} placeholder="0" /></label>
            <div className="form-field">
              <span>Totals</span>
              <div style={{ fontSize: '0.82rem', lineHeight: 1.6, padding: '4px 2px' }}>
                <div>Items: <span className="mono">₹{money(sums.items)}</span></div>
                <div>GST {num(form.gst_percent)}%: <span className="mono">₹{money(sums.gst)}</span></div>
                <div><strong>Net payable: <span className="mono">₹{money(sums.net)}</span></strong></div>
              </div>
            </div>
          </div>
          <label className="form-field" style={{ marginTop: 12 }}><span>Remark</span><textarea value={form.remark} onChange={(e) => setField('remark', e.target.value)} rows={2} maxLength={500} /></label>

          {formError && <div className="error-banner" style={{ marginTop: 12 }}>{formError}</div>}
        </Modal>
      )}
    </>
  )
}
