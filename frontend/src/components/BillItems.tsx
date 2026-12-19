import { useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, FileText, Plus, Search, Trash2 } from 'lucide-react'
import { billsApi, dotDate, emptyBillHead, emptyItem, itemAmount, money2, type BillCompany, type BillInput, type BillItem, type QuotationHit } from '../lib/bills'
import { HEAD_ROWS, groupTotals, itemNumbers, movedRow, type HeadKind } from '../lib/itemRows'
import { UNITS } from '../lib/quotations'
import { ComboInput } from './ComboInput'
import { Modal } from './Modal'
import { Req } from './ui'

const card: React.CSSProperties = { background: '#fff', border: '1px solid #e2e8f0', borderRadius: 10, padding: 16, marginBottom: 14 }
const numVal = (v: string): number | '' => (v === '' ? '' : Number(v))

/** The buttons under an item table that add its title and heading rows, and the "total of each group" tick */
export function GroupButtons({ hasTitle, hasHeading, groupTotals: on, onAdd, onTotals }: {
  hasTitle: boolean
  hasHeading: boolean
  groupTotals: boolean
  onAdd: (kind: HeadKind) => void
  onTotals: (on: boolean) => void
}) {
  return (
    <>
      <button type="button" className="ghost-button" onClick={() => onAdd('heading')}><Plus size={14} /> Add heading (A, B…)</button>
      <button type="button" className="ghost-button" onClick={() => onAdd('subheading')}><Plus size={14} /> Add sub-heading</button>
      {!hasTitle ? <button type="button" className="ghost-button" title="A bold row at the top with the name of the work" onClick={() => onAdd('title')}><Plus size={14} /> Add work title</button> : null}
      {hasHeading ? (
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.85rem', color: '#334155', cursor: 'pointer' }}>
          <input type="checkbox" checked={on} onChange={(e) => onTotals(e.target.checked)} /> Print the total of each group
        </label>
      ) : null}
    </>
  )
}

/** A new row starts with the unit of the item above it */
const lastUnit = (items: BillItem[]) => [...items].reverse().find((it) => (it.kind ?? 'item') === 'item')?.unit ?? ''

/** Particulars of an invoice, credit note or performa invoice */
export function BillItems({ form, required = false, withQuotation = false, onChange }: {
  form: BillInput
  required?: boolean
  /** "Fill from quotation" is offered */
  withQuotation?: boolean
  onChange: (patch: Partial<BillInput>) => void
}) {
  const [picking, setPicking] = useState(false)
  const [note, setNote] = useState('')
  const items = form.items
  const numbers = itemNumbers(items)
  const totals = groupTotals(items, itemAmount)
  const setItem = (i: number, patch: Partial<BillItem>) => onChange({ items: items.map((it, idx) => (idx === i ? { ...it, ...patch } : it)) })

  const rowButtons = (i: number, what: string) => (
    <td style={{ whiteSpace: 'nowrap' }}>
      <button className="icon-button" type="button" title="Move up" disabled={i === 0} onClick={() => onChange({ items: movedRow(items, i, -1) })}><ArrowUp size={14} /></button>
      <button className="icon-button" type="button" title="Move down" disabled={i === items.length - 1} onClick={() => onChange({ items: movedRow(items, i, 1) })}><ArrowDown size={14} /></button>
      {items.length > 1 ? <button className="icon-button" type="button" title={`Remove ${what}`} onClick={() => onChange({ items: items.filter((_, idx) => idx !== i) })}><Trash2 size={15} /></button> : null}
    </td>
  )

  const fill = async (hit: QuotationHit) => {
    if (items.some((it) => it.description.trim() || Number(it.rate)) && !window.confirm('Replace the particulars typed here with those of the quotation?')) return
    const { data } = await billsApi.fromQuotation(hit.id)
    onChange({
      client_name: data.client_name || form.client_name,
      client_address: data.client_address || form.client_address,
      client_gstin: data.client_gstin || form.client_gstin,
      items: data.items.map((it) => ({ ...it, hsn: emptyItem(form.company).hsn, discount: '' })),
      group_totals: data.group_totals,
      transport: data.transport || '',
    })
    setNote([
      `Filled from ${data.quotation_no}.`,
      data.discount ? `Its discount of ₹${money2(data.discount)} is not filled in: enter it as Dis. % on the items.` : '',
      data.transport_gst && data.transport ? 'The quotation charges GST on transport; here transport is added after GST, so the total is lower.' : '',
    ].filter(Boolean).join(' '))
    setPicking(false)
  }

  return (
    <div style={card}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
        <p className="section-label" style={{ margin: 0 }}>Particulars</p>
        {withQuotation ? <button type="button" className="btn btn-outline" onClick={() => setPicking(true)}><FileText size={15} /> Fill from quotation</button> : null}
      </div>
      {note ? <p role="status" style={{ margin: '0 0 10px', padding: '8px 12px', borderRadius: 8, background: '#eff6ff', color: '#1e40af', fontSize: '0.85rem' }}>{note}</p> : null}
      <div style={{ overflowX: 'auto' }}>
        <table className="data-table data-table--tight" style={{ minWidth: 960 }}>
          <thead>
            <tr>
              <th style={{ width: 44 }}>Sr.</th><th>Particular{required ? <Req /> : null}</th><th style={{ width: 100 }}>Quantity</th><th style={{ width: 125 }}>Unit</th>
              <th style={{ width: 120 }}>Rate (Per Unit)</th><th style={{ width: 80 }}>Dis. %</th><th style={{ width: 120, textAlign: 'right' }}>Amount</th><th style={{ width: 130 }}></th>
            </tr>
          </thead>
          <tbody>
            {items.map((it, i) => {
              const kind = it.kind ?? 'item'
              if (kind !== 'item') {
                const row = HEAD_ROWS[kind]
                return (
                  <tr key={i} style={{ background: row.background }}>
                    <td style={{ fontWeight: 700, color: '#1d4ed8' }}>{numbers[i]}</td>
                    <td colSpan={5}><input className="input" value={it.description} aria-label={row.label} placeholder={row.placeholder} onChange={(e) => setItem(i, { description: e.target.value })} style={{ width: '100%', fontWeight: 700 }} /></td>
                    <td style={{ textAlign: 'right', fontWeight: 700 }}>{form.group_totals && totals[i] !== null ? money2(totals[i] ?? 0) : null}</td>
                    {rowButtons(i, row.label.toLowerCase())}
                  </tr>
                )
              }
              return (
                <tr key={i}>
                  <td>{numbers[i]}</td>
                  <td><textarea className="input" rows={2} value={it.description} aria-label={`Particular ${i + 1}`} onChange={(e) => setItem(i, { description: e.target.value })} style={{ width: '100%', minWidth: 220, resize: 'vertical', fontFamily: 'inherit' }} /></td>
                  <td><input className="input" type="number" min={0} step="any" value={it.qty} aria-label={`Quantity ${i + 1}`} onChange={(e) => setItem(i, { qty: numVal(e.target.value) })} /></td>
                  <td><ComboInput value={it.unit ?? ''} options={UNITS} ariaLabel={`Unit ${i + 1}`} placeholder="Unit" otherPlaceholder="Type unit" onChange={(unit) => setItem(i, { unit: unit.slice(0, 50) })} /></td>
                  <td><input className="input" type="number" min={0} step="any" value={it.rate} aria-label={`Rate ${i + 1}`} onChange={(e) => setItem(i, { rate: numVal(e.target.value) })} /></td>
                  <td><input className="input" type="number" min={0} max={100} step="any" value={it.discount} aria-label={`Discount ${i + 1}`} onChange={(e) => setItem(i, { discount: numVal(e.target.value) })} /></td>
                  <td style={{ textAlign: 'right', fontWeight: 600 }}>{money2(itemAmount(it))}</td>
                  {rowButtons(i, 'row')}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 8 }}>
        <button type="button" className="ghost-button" onClick={() => onChange({ items: [...items, { ...emptyItem(form.company), unit: lastUnit(items) }] })}><Plus size={14} /> Add row</button>
        <GroupButtons hasTitle={items.some((it) => it.kind === 'title')} hasHeading={items.some((it) => it.kind === 'heading')} groupTotals={form.group_totals}
          onAdd={(kind) => onChange({ items: kind === 'title' ? [emptyBillHead(kind), ...items] : [...items, emptyBillHead(kind)] })} onTotals={(on) => onChange({ group_totals: on })} />
      </div>
      <p style={{ margin: '8px 0 0', fontSize: '0.78rem', color: '#64748b' }}>New rows come at the end; move them with the arrows. Items number from 1 again under each heading. The Unit column prints only when a unit is filled in.</p>
      {picking ? <PickQuotation company={form.company} onClose={() => setPicking(false)} onPick={fill} /> : null}
    </div>
  )
}

function PickQuotation({ company, onClose, onPick }: { company: BillCompany; onClose: () => void; onPick: (hit: QuotationHit) => Promise<void> }) {
  const [search, setSearch] = useState('')
  const [rows, setRows] = useState<QuotationHit[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const q = search.trim()

  useEffect(() => {
    let cancelled = false
    const timer = window.setTimeout(() => {
      billsApi.quotations(company, q)
        .then((res) => { if (!cancelled) { setRows(res.data); setError('') } })
        .catch((e) => { if (!cancelled) setError(e instanceof Error ? e.message : 'Could not load the quotations') })
    }, q ? 300 : 0)
    return () => { cancelled = true; window.clearTimeout(timer) }
  }, [company, q])

  const pick = async (hit: QuotationHit) => {
    setBusy(true)
    try {
      await onPick(hit)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not open the quotation')
    }
    setBusy(false)
  }

  return (
    <Modal title="Fill from quotation" subtitle="Approved quotations, newest first" onClose={onClose} size="md" footer={null}>
      <div style={{ position: 'relative', marginBottom: 12 }}>
        <Search size={16} style={{ position: 'absolute', left: 10, top: 11, color: '#82909a' }} />
        <input className="input" autoFocus style={{ paddingLeft: 32 }} aria-label="Search quotations" placeholder="Search quotation no., client or subject" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      {error ? <p role="alert" style={{ margin: '0 0 10px', color: '#b91c1c', fontSize: '0.85rem' }}>{error}</p> : null}
      <div style={{ display: 'grid', gap: 6, maxHeight: '50vh', overflowY: 'auto' }}>
        {(rows ?? []).map((r) => (
          <button key={r.id} type="button" disabled={busy} onClick={() => void pick(r)} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, textAlign: 'left', padding: '9px 12px', border: '1px solid #e2e8f0', borderRadius: 8, background: '#fff', cursor: 'pointer' }}>
            <span style={{ minWidth: 0 }}>
              <b style={{ color: '#1d4ed8' }}>{r.quotation_no}</b> <span style={{ color: '#64748b', fontSize: '0.8rem' }}>{dotDate(r.date)}</span>
              <span style={{ display: 'block', fontSize: '0.85rem', color: '#334155' }}>{r.client_name}{r.subject ? ` · ${r.subject}` : ''}</span>
            </span>
            <b style={{ whiteSpace: 'nowrap' }}>₹{money2(r.net_amount)}</b>
          </button>
        ))}
        {rows && !rows.length ? <p style={{ margin: 0, color: '#64748b' }}>No approved quotation found.</p> : null}
        {!rows && !error ? <p style={{ margin: 0, color: '#64748b' }}>Loading…</p> : null}
      </div>
    </Modal>
  )
}
