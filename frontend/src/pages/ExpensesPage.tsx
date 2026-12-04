import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Plus, Pencil, Trash2, ArrowDownCircle, ArrowUpCircle, Wallet, Scale } from 'lucide-react'
import { DateRangeFilter } from '../components/DateRangeFilter'
import { request } from '../lib/api'
import { DataTable } from '../components/DataTable'
import { Req } from '../components/ui'
import { Modal } from '../components/Modal'
import { Select } from '../components/Select'
import { Dropdown } from '../components/Dropdown'
import { ComboInput } from '../components/ComboInput'
import { HistoryButton } from '../components/History'
import { MetricCard } from '../components/MetricCard'
import { showSaved } from '../lib/toast'

interface ExpenseItem {
  id: number; date: string; date_iso?: string; opening_balance: number; total_income: number; total_expenses: number
  closing_balance: number; category: string; remark: string; payment_mode: string; person_name: string
}
interface ExpenseSummary { total_income: number; total_expenses: number; cash_in_hand: number }

const EXPENSE_CATEGORIES = [
  'Site Exp', 'Corier and Speed Post', 'Convence and Transportation',
  'Survey Exp', 'DD and tendor Exp', 'Omendra Gupta Current ac',
  'Office Maintenance', 'Refreshment', 'stationary',
  'Machine and Car Repairing', 'Lab Testing Exp', 'Audit Expenses',
  'Telephone/Water/Electricity Exp', 'Printor and Computer Repairing exp',
  'Printing Exp', 'Cash advance', 'Salary', 'Other Exp',
]
const INCOME_CATEGORIES = ['Report Payment Received', 'Survey Payment Received', 'Other Payment Received']
const PAYMENT_MODES = ['', 'Cash', 'UPI', 'Bank Transfer', 'Card', 'Cheque']

type EntryType = 'expense' | 'income'

const money = (v: number) => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(v)

export function ExpensesPage() {
  const [items, setItems] = useState<ExpenseItem[]>([])
  const [summary, setSummary] = useState<ExpenseSummary>({ total_income: 0, total_expenses: 0, cash_in_hand: 0 })
  const [usedCategories, setUsedCategories] = useState<string[]>([])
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
  const [[startDate, endDate], setRange] = useState<string[]>(['', ''])
  const [categoryFilter, setCategoryFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const params: Record<string, string> = {}
      if (startDate) params.start_date = startDate
      if (endDate) params.end_date = endDate
      if (categoryFilter) params.category = categoryFilter
      if (typeFilter) params.type = typeFilter
      const qs = new URLSearchParams(params).toString()
      const data = await request<{ data: ExpenseItem[]; summary: ExpenseSummary; categories?: string[] }>(`/expenses${qs ? '?' + qs : ''}`)
      setItems(data.data); setSummary(data.summary); setUsedCategories(data.categories ?? [])
      setLocalError('')
    } catch { setLocalError('Unable to load expenses') }
    finally { setLoading(false) }
  }, [startDate, endDate, categoryFilter, typeFilter])

  useEffect(() => { void load() }, [load])

  const formCategories = useMemo(() => {
    const base = entryType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES
    const extra = usedCategories.filter((c) => !EXPENSE_CATEGORIES.includes(c) && !INCOME_CATEGORIES.includes(c) && (entryType === 'income') === /receiv|income/i.test(c))
    return [...base, ...extra]
  }, [entryType, usedCategories])

  const filterCategories = useMemo(() => [
    { value: '', label: 'All categories' },
    ...[...new Set([...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES, ...usedCategories])].sort((a, b) => a.localeCompare(b)).map((c) => ({ value: c, label: c })),
  ], [usedCategories])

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
      setShowForm(false); resetForm(); showSaved(editingId ? 'Entry updated' : 'Entry saved'); await load()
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
        <MetricCard label="Cash in hand" value={`₹${money(summary.cash_in_hand)}`} detail="Balance after the latest entry" icon={Wallet} />
      </div>

      <DataTable
        filename="daily-expenses"
        exportTitle="Daily Expenses"
        columns={[
          { key: 'date', label: 'Date' }, { key: 'category', label: 'Category' },
          { key: 'income', label: 'Received', align: 'right' }, { key: 'expenses', label: 'Spent', align: 'right' },
          { key: 'closing', label: 'Balance', align: 'right' }, { key: 'payment', label: 'Mode' },
          { key: 'person', label: 'Person' }, { key: 'remark', label: 'Remark' },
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
        resetPageKey={`${startDate}|${endDate}|${categoryFilter}|${typeFilter}`}
        emptyText={loading ? 'Loading...' : 'No entries in this period.'}
        toolbarTop={
          <div className="dt-toolbar__start" style={{ flexWrap: 'wrap' }}>
            <DateRangeFilter start={startDate} end={endDate} onApply={(start, end) => setRange([start, end])} />
            <div style={{ width: 230 }}><Dropdown value={categoryFilter} options={filterCategories} onChange={setCategoryFilter} filter={Boolean(categoryFilter)} ariaLabel="Category" /></div>
            <div style={{ width: 160 }}>
              <Dropdown value={typeFilter} onChange={setTypeFilter} filter={Boolean(typeFilter)} ariaLabel="Type"
                options={[{ value: '', label: 'Spent & received' }, { value: 'expense', label: 'Spent only' }, { value: 'income', label: 'Received only' }]} />
            </div>
          </div>
        }
        toolbarAfterExport={<button className="btn btn-primary btn-sm" onClick={() => { resetForm(); setShowForm(true) }} type="button"><Plus size={14} /> Add Entry</button>}
      />

      {showForm && (
        <Modal title={editingId ? 'Edit entry' : 'New cash book entry'} subtitle={editingId ? 'Update' : 'Record'} onClose={() => { setShowForm(false); resetForm() }} onSubmit={handleSubmit} saveLabel={saving ? 'Saving…' : editingId ? 'Update' : 'Save'}>
          <div className="task-tabs" role="tablist" style={{ marginBottom: 14 }}>
            {(['expense', 'income'] as const).map((t) => (
              <button key={t} type="button" role="tab" aria-selected={entryType === t} className={entryType === t ? 'on' : ''}
                onClick={() => { setEntryType(t); if (!formCategories.includes(category)) setCategory('') }}>
                {t === 'expense' ? 'Money spent' : 'Money received'}
              </button>
            ))}
          </div>
          <div className="form-grid-2">
            <label className="form-field"><span>Date<Req /></span><input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></label>
            <label className="form-field"><span>Amount (₹)<Req /></span><input type="number" min="0" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} required autoFocus /></label>
            <label className="form-field"><span>Category<Req /></span>
              <ComboInput other={false} options={formCategories} value={category} onChange={setCategory} required placeholder="Select or type" />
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
