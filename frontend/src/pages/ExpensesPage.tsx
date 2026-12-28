import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useFormDraft } from '../components/FormDraft'
import { Plus, Pencil, Search, Trash2, ArrowDownCircle, ArrowUpCircle, Scale } from 'lucide-react'
import { DateRangeFilter } from '../components/DateRangeFilter'
import { request } from '../lib/api'
import { DataTable } from '../components/DataTable'
import { Req } from '../components/ui'
import { Modal } from '../components/Modal'
import { Select } from '../components/Select'
import { Dropdown } from '../components/Dropdown'
import { HistoryButton } from '../components/History'
import { MetricCard } from '../components/MetricCard'
import { showSaved } from '../lib/toast'
import { DateInput } from '../components/DateInput'

interface ExpenseItem {
  id: number; date: string; date_iso?: string; opening_balance: number; total_income: number; total_expenses: number
  /** Particulars: what the money was for (typed; stored in the old category column) */
  closing_balance: number; category: string; remark: string; payment_mode: string; person_name: string
}
interface ExpenseSummary { total_income: number; total_expenses: number; cash_in_hand: number }

const PAYMENT_MODES = ['', 'Cash', 'UPI', 'Bank Transfer', 'Card', 'Cheque']

type EntryType = 'expense' | 'income'

const money = (v: number) => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(v)

export function ExpensesPage() {
  const [items, setItems] = useState<ExpenseItem[]>([])
  const [summary, setSummary] = useState<ExpenseSummary>({ total_income: 0, total_expenses: 0, cash_in_hand: 0 })
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [entryType, setEntryType] = useState<EntryType>('expense')
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const [category, setCategory] = useState('')
  const [amount, setAmount] = useState('')
  const [paymentMode, setPaymentMode] = useState('Cash')
  const [remark, setRemark] = useState('')
  const [personName, setPersonName] = useState('')
  const [localError, setLocalError] = useState('')
  const [formError, setFormError] = useState('')
  // What is typed is kept on this device until it is saved (closing the app or Back keeps it)
  const draft = useFormDraft(showForm && `cash-book:${editingId ?? 'new'}`, { entryType, date, category, amount, paymentMode, remark, personName },
    (v) => { setEntryType(v.entryType); setDate(v.date); setCategory(v.category); setAmount(v.amount); setPaymentMode(v.paymentMode); setRemark(v.remark); setPersonName(v.personName) })
  const [[startDate, endDate], setRange] = useState<string[]>(['', ''])
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  // Ask the server after typing stops
  useEffect(() => { const t = window.setTimeout(() => setQuery(search.trim()), 300); return () => window.clearTimeout(t) }, [search])
  const [typeFilter, setTypeFilter] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const params: Record<string, string> = {}
      if (startDate) params.start_date = startDate
      if (endDate) params.end_date = endDate
      if (query) params.q = query
      if (typeFilter) params.type = typeFilter
      const qs = new URLSearchParams(params).toString()
      const data = await request<{ data: ExpenseItem[]; summary: ExpenseSummary }>(`/expenses${qs ? '?' + qs : ''}`)
      setItems(data.data); setSummary(data.summary)
      setLocalError('')
    } catch { setLocalError('Unable to load expenses') }
    finally { setLoading(false) }
  }, [startDate, endDate, query, typeFilter])

  useEffect(() => { void load() }, [load])

  const resetForm = () => {
    setEntryType('expense'); setDate(new Date().toISOString().slice(0, 10)); setCategory(''); setAmount('')
    setPaymentMode('Cash'); setRemark(''); setPersonName(''); setEditingId(null); setFormError('')
  }

  const beginEdit = (item: ExpenseItem) => {
    const income = item.total_income > 0 && !item.total_expenses
    setEditingId(item.id); setDate(item.date_iso ?? item.date); setCategory(item.category ?? '')
    setEntryType(income ? 'income' : 'expense')
    setAmount(String(income ? item.total_income : item.total_expenses || ''))
    setPaymentMode(item.payment_mode ?? ''); setRemark(item.remark ?? ''); setPersonName(item.person_name ?? '')
    setFormError(''); setShowForm(true)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!(parseFloat(amount) > 0)) { setFormError('Enter the amount.'); return }
    setSaving(true); setFormError('')
    try {
      const payload = {
        date, category, payment_mode: paymentMode, remark, person_name: personName,
        total_income: entryType === 'income' ? amount : '0',
        total_expenses: entryType === 'expense' ? amount : '0',
      }
      if (editingId) await request(`/expenses/${editingId}`, { method: 'PUT', body: JSON.stringify(payload) })
      else await request('/expenses', { method: 'POST', body: JSON.stringify(payload) })
      draft.clear(); setShowForm(false); resetForm(); showSaved(editingId ? 'Entry updated' : 'Entry saved'); await load()
    } catch (e) { setFormError(e instanceof Error ? e.message : 'Could not save') }
    finally { setSaving(false) }
  }

  const handleDelete = async (item: ExpenseItem) => {
    if (!confirm(`Delete this entry (${item.category}, ₹${money(item.total_expenses || item.total_income)})?`)) return
    try { await request(`/expenses/${item.id}`, { method: 'DELETE' }); showSaved('Entry deleted'); await load() }
    catch { setLocalError('Failed to delete') }
  }

  const periodLabel = startDate || endDate ? 'In the chosen period' : 'All entries'
  const net = summary.total_income - summary.total_expenses

  return (
    <>
      <div className="page-header">
        <div>
          <p className="section-label">Finance · office cash book</p>
        </div>
      </div>

      {localError && <div className="error-banner">{localError}</div>}

      <div className="metric-grid" style={{ marginBottom: 14 }}>
        <MetricCard label="Spent" value={`₹${money(summary.total_expenses)}`} detail={periodLabel} icon={ArrowUpCircle} />
        <MetricCard label="Received" value={`₹${money(summary.total_income)}`} detail={periodLabel} icon={ArrowDownCircle} />
        <MetricCard label="Net" value={`${net < 0 ? '−' : ''}₹${money(Math.abs(net))}`} detail="Received − spent" icon={Scale} />
      </div>

      <DataTable
        filename="daily-expenses"
        exportTitle="Daily Expenses"
        columns={[
          { key: 'date', label: 'Date' }, { key: 'category', label: 'Particulars' },
          { key: 'income', label: 'Received', align: 'right' }, { key: 'expenses', label: 'Spent', align: 'right' },
          { key: 'closing', label: 'Balance', align: 'right' }, { key: 'payment', label: 'Mode' },
          { key: 'person', label: 'Paid to / by' }, { key: 'remark', label: 'Remark' },
          { key: 'actions', label: '', sortable: false },
        ]}
        rows={loading ? [] : items.map((item) => ({
          id: item.id,
          date: <span className="mono">{item.date}</span>,
          category: item.category,
          income: item.total_income ? <span className="mono" style={{ color: '#15803d' }}>{money(item.total_income)}</span> : '',
          expenses: item.total_expenses ? <span className="mono" style={{ color: '#b91c1c' }}>{money(item.total_expenses)}</span> : '',
          closing: <span className="mono">{money(item.closing_balance)}</span>,
          payment: item.payment_mode,
          person: item.person_name,
          remark: <span className="text-muted">{item.remark}</span>,
          actions: <div className="row-actions-inline">
            <HistoryButton className="icon-btn" type="DailyExpense" id={item.id} title={`Expense ${item.category ?? ''}`} />
            <button className="icon-btn" onClick={() => beginEdit(item)} type="button" title="Edit"><Pencil size={15} /></button>
            <button className="icon-btn" onClick={() => void handleDelete(item)} type="button" title="Delete"><Trash2 size={15} /></button>
          </div>,
        }))}
        exportable
        showCount={false}
        resetPageKey={`${startDate}|${endDate}|${query}|${typeFilter}`}
        emptyText={loading ? 'Loading...' : 'No entries in this period.'}
        toolbarTop={
          <div className="dt-toolbar__start" style={{ flexWrap: 'wrap' }}>
            <DateRangeFilter start={startDate} end={endDate} onApply={(start, end) => setRange([start, end])} />
            <div style={{ width: 260, position: 'relative' }}>
              <Search size={15} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
              <input className="input" style={{ paddingLeft: 30 }} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search particulars, person, remark" aria-label="Search" />
            </div>
            <div style={{ width: 200, flexShrink: 0 }}>
              <Dropdown value={typeFilter} onChange={setTypeFilter} filter={Boolean(typeFilter)} ariaLabel="Type"
                options={[{ value: '', label: 'Spent & received' }, { value: 'expense', label: 'Spent only' }, { value: 'income', label: 'Received only' }]} />
            </div>
          </div>
        }
        toolbarAfterExport={<button className="btn btn-primary btn-sm" onClick={() => { resetForm(); setShowForm(true) }} type="button"><Plus size={14} /> Add Entry</button>}
      />

      {showForm && (
        <Modal title={editingId ? 'Edit entry' : 'New cash book entry'} subtitle={editingId ? 'Update' : 'Record'} onClose={() => { setShowForm(false); resetForm() }} onSubmit={handleSubmit} saveLabel={saving ? 'Saving…' : editingId ? 'Update' : 'Save'}>
          {draft.banner}
          <div className="task-tabs" role="tablist" style={{ marginBottom: 14 }}>
            {(['expense', 'income'] as const).map((t) => (
              <button key={t} type="button" role="tab" aria-selected={entryType === t} className={entryType === t ? 'on' : ''}
                onClick={() => setEntryType(t)}>
                {t === 'expense' ? 'Money spent' : 'Money received'}
              </button>
            ))}
          </div>
          <div className="form-grid-2">
            <label className="form-field"><span>Date<Req /></span><DateInput value={date} onChange={(v) => setDate(v)} required /></label>
            <label className="form-field"><span>Amount (₹)<Req /></span><input type="number" min="0" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} required autoFocus /></label>
            <label className="form-field"><span>Particulars<Req /></span>
              <input value={category} onChange={(e) => setCategory(e.target.value)} required maxLength={222}
                placeholder={entryType === 'income' ? 'e.g. Report payment, UID 2188' : 'e.g. Petrol for site visit'} />
            </label>
            <label className="form-field"><span>Payment mode</span>
              <Select value={paymentMode} onChange={(e) => setPaymentMode(e.target.value)}>{PAYMENT_MODES.map((m) => <option key={m} value={m}>{m || 'Select Mode'}</option>)}</Select>
            </label>
            <label className="form-field"><span>{entryType === 'income' ? 'Received from' : 'Paid to / by'}</span><input value={personName} onChange={(e) => setPersonName(e.target.value)} maxLength={222} /></label>
            <label className="form-field"><span>Remark</span><input value={remark} onChange={(e) => setRemark(e.target.value)} maxLength={222} placeholder={entryType === 'income' ? 'e.g. UID 2188' : ''} /></label>
          </div>
          {formError && <div className="error-banner" style={{ marginTop: 12 }}>{formError}</div>}
        </Modal>
      )}
    </>
  )
}
