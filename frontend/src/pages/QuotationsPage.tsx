import { ReadMore } from '../components/ReadMore'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAddressedRecord } from '../lib/useRecordAddress'
import { ClipboardCheck, Eye, Mail, Pencil, Plus, Printer, Search, Stamp, Trash2, CheckCircle2 } from 'lucide-react'
import { DateRangeFilter } from '../components/DateRangeFilter'
import { Modal } from '../components/Modal'
import { QuotationEditor } from '../components/QuotationEditor'
import { QuotationReview } from '../components/QuotationReview'
import { COMPANIES, dotDate, money2, type BillCompany } from '../lib/bills'
import { useAuth } from '../lib/auth'
import { openMailWindow, quotationMailUrl } from '../lib/mailTab'
import { SentMailsButton } from '../components/SentMails'
import { useMailCounts } from '../lib/mailCounts'
import { openPrintWindow, previewDocument, printQuotation } from '../lib/quotationPrint'
import { ScaledPreview } from '../components/ScaledPreview'
import { canUserAccess } from '../lib/roleConfig'
import {
  QUOTATION_COMPANY_KEYS, QUOTATION_STATUSES, emptyQuotation, quotationToInput, quotationsApi,
  type Quotation, type QuotationApproval, type QuotationInput, type QuotationStatus,
} from '../lib/quotations'
import { Select } from '../components/Select'
import { HistoryButton } from '../components/History'
import { NoLink } from '../components/NoLink'
import { ExportMenu, RowBox, SelectAllBox } from '../components/ExportMenu'
import { useRowSelection } from '../lib/useRowSelection'
import type { Inquiry } from '../lib/inquiries'

type Editing = { id: number | null; form: QuotationInput; approval: QuotationApproval | null; remark?: string | null; createdBy?: string | null }

const message = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback)

const companyBadge = (c: BillCompany) => (
  <span style={{ padding: '2px 8px', borderRadius: 999, fontSize: '0.72rem', fontWeight: 700, whiteSpace: 'nowrap', background: c === 'ncrc' ? '#ede9fe' : '#e0f2fe', color: c === 'ncrc' ? '#6d28d9' : '#0369a1' }}>
    {COMPANIES[c].short}
  </span>
)

/** A new quotation filled in from an enquiry ("Move to quotation"); saving it marks the enquiry Quotation Sent */
function fromEnquiry(inq: Inquiry): QuotationInput {
  const base = emptyQuotation(inq.company === 'pvt' ? 'ncrc' : 'ncs')
  return {
    ...base, inquiry_id: inq.id, client_name: inq.client_name, mobile_no: inq.mobile_no ?? '', email: inq.email ?? '',
    location: inq.location ?? '', ref_no: inq.inquiry_no ?? '', ref_date: (inq.received_date ?? '').slice(0, 10),
  }
}

export default function QuotationsPage({ fromInquiry, onFromInquiryHandled }: { fromInquiry?: Inquiry | null; onFromInquiryHandled?: () => void } = {}) {
  const [list, setList] = useState<Quotation[]>([])
  const mailCounts = useMailCounts('quotation', list.map((q) => q.id))
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<'' | QuotationStatus>('')
  const [company, setCompany] = useState<'' | BillCompany>('')
  const [choosing, setChoosing] = useState(false)
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [editing, setEditing] = useState<Editing | null>(null)
  const [printing, setPrinting] = useState<{ quotation: Quotation; mail: boolean } | null>(null)
  const { user } = useAuth()
  const canMail = canUserAccess(user, 'mail')
  const canApprove = canUserAccess(user, 'quotation_approve')
  const [onlyWaiting, setOnlyWaiting] = useState(false)
  const [reviewing, setReviewing] = useState<Quotation | null>(null)
  const [previewing, setPreviewing] = useState<Quotation | null>(null)
  const [approving, setApproving] = useState<number | null>(null)
  const [version, setVersion] = useState(0)
  const reload = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => {
    if (!fromInquiry) return
    setEditing({ id: null, form: fromEnquiry(fromInquiry), approval: null })
    onFromInquiryHandled?.()
  }, [fromInquiry, onFromInquiryHandled])

  useEffect(() => {
    let cancelled = false
    quotationsApi.list()
      .then((res) => { if (!cancelled) { setList(res.data); setError('') } })
      .catch((e) => { if (!cancelled) setError(message(e, 'Could not load quotations')) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [version])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return list.filter((r) =>
      (!company || r.company === company) &&
      (!onlyWaiting || r.approval !== 'approved') &&
      (!status || r.status === status) &&
      (!start || r.date >= start) && (!end || r.date <= end) &&
      (!q || [r.quotation_no, r.client_name, r.subject, r.location, r.mobile_no].some((v) => (v ?? '').toLowerCase().includes(q))))
  }, [list, search, company, status, start, end, onlyWaiting])
  const waiting = list.filter((r) => r.approval !== 'approved').length
  const showEditor = (r: Quotation) => setEditing({ id: r.id, form: quotationToInput(r), approval: r.approval, remark: r.approval_remark, createdBy: r.created_by_name })
  // An open quotation has its own address: /quotations/NCS-2026-1058 (by its number)
  const showInAddress = useAddressedRecord('quotations', 'quotation',
    (found) => { quotationsApi.get(found.id).then((res) => showEditor(res.data)).catch((e) => setError(message(e, 'Could not open the quotation'))) },
    () => { setEditing(null); reload() })
  const openEditor = (r: Quotation) => { showEditor(r); showInAddress(r.quotation_no || null) }

  const changeStatus = async (row: Quotation, next: QuotationStatus) => {
    try {
      const { data } = await quotationsApi.setStatus(row.id, next)
      setList((rows) => rows.map((r) => (r.id === data.id ? data : r)))
    } catch (e) {
      window.alert(message(e, 'Could not change the status'))
    }
  }

  const remove = async (row: Quotation) => {
    if (!window.confirm(`Delete quotation ${row.quotation_no} (${row.client_name})?`)) return
    try {
      await quotationsApi.remove(row.id)
      reload()
    } catch (e) {
      window.alert(message(e, 'Could not delete'))
    }
  }

  /** The tick: approves straight away */
  const approve = async (row: Quotation) => {
    setApproving(row.id)
    try {
      const { data } = await quotationsApi.approve(row)
      setList((rows) => rows.map((r) => (r.id === data.id ? data : r)))
    } catch (e) {
      window.alert(message(e, 'Could not approve'))
    } finally {
      setApproving(null)
    }
  }

  /** With / without sign is asked only when the company has a seal */
  const print = (row: Quotation) => {
    if (COMPANIES[row.company].seal) { setPrinting({ quotation: row, mail: false }); return }
    const w = openPrintWindow()
    if (w) printQuotation(w, quotationToInput(row), false)
  }

  const mail = (row: Quotation) => {
    if (COMPANIES[row.company].seal) setPrinting({ quotation: row, mail: true })
    else openMailWindow(quotationMailUrl(row.id, false))
  }

  // Back from the mail tab: a mailed draft is Sent now
  useEffect(() => {
    window.addEventListener('focus', reload)
    return () => window.removeEventListener('focus', reload)
  }, [reload])

  // Tick rows to export only those
  const ticks = useRowSelection(useMemo(() => filtered.map((r) => String(r.id)), [filtered]))

  if (editing) {
    return (
      <QuotationEditor
        key={editing.id ?? 'new'}
        id={editing.id}
        initial={editing.form}
        approval={editing.approval}
        approvalRemark={editing.remark}
        createdByName={editing.createdBy}
        others={list}
        onClose={(changed) => { setEditing(null); showInAddress(null); if (changed) reload() }}
      />
    )
  }

  return (
    <div>
      <div className="list-toolbar">
        <div className="list-toolbar__start">
        <div style={{ position: 'relative', flex: '1 1 260px' }}>
          <Search size={16} style={{ position: 'absolute', left: 10, top: 11, color: '#82909a' }} />
          <input className="input" style={{ paddingLeft: 32 }} aria-label="Search quotations" placeholder="Search quotation no., client, subject, location, mobile..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Select className="input" style={{ width: 160 }} aria-label="Filter by company" value={company} onChange={(e) => setCompany(e.target.value as '' | BillCompany)}>
          <option value="">All companies</option>
          {QUOTATION_COMPANY_KEYS.map((c) => <option key={c} value={c}>{COMPANIES[c].short}</option>)}
        </Select>
        <Select className="input" style={{ width: 150 }} aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value as '' | QuotationStatus)}>
          <option value="">All status</option>
          {QUOTATION_STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
        </Select>
        <DateRangeFilter start={start} end={end} onApply={(s, e) => { setStart(s); setEnd(e) }} onClear={() => { setStart(''); setEnd('') }} />
      </div>
        <div className="list-toolbar__end">
          <span className="sync-pill">{filtered.length} {filtered.length === 1 ? 'record' : 'records'}</span>
            {waiting || onlyWaiting ? <button type="button" className={`btn ${onlyWaiting ? 'btn-primary' : 'btn-outline'}`} onClick={() => setOnlyWaiting((v) => !v)}><ClipboardCheck size={16} /> Not approved ({waiting})</button> : null}
            <ExportMenu className="btn btn-outline" title="Quotations" filename="quotations" rows={filtered} rowKey={(r) => String(r.id)} selection={ticks}
              columns={[
                { label: 'Quotation No', value: (r) => r.quotation_no }, { label: 'Date', value: (r) => dotDate(r.date) },
                { label: 'Company', value: (r) => COMPANIES[r.company]?.short }, { label: 'Client', value: (r) => r.client_name },
                { label: 'Subject', value: (r) => r.subject }, { label: 'Site / Location', value: (r) => r.location },
                { label: 'Sub Total', value: (r) => r.total_amount }, { label: 'Discount', value: (r) => r.discount }, { label: 'GST', value: (r) => r.tax_amount },
                { label: 'Transport', value: (r) => r.transport }, { label: 'Total', value: (r) => r.net_amount }, { label: 'Status', value: (r) => r.status },
              ]} />
            <button type="button" className="btn btn-primary" onClick={() => setChoosing(true)}><Plus size={16} /> Create Quotation</button>
          </div>
      </div>

      <section className="surface">
        <div className="surface-heading">
          <div><p className="section-label">Clients</p><h2>Quotations ({filtered.length})</h2></div>
          
        </div>
        {error ? <p style={{ color: '#b91c1c', margin: '0 0 12px' }}>{error} <button type="button" className="ghost-button" onClick={() => { setLoading(true); reload() }}>Retry</button></p> : null}
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table data-table--tight" style={{ minWidth: 1000 }}>
            <thead>
              <tr><th className="tick-col"><SelectAllBox selection={ticks} /></th><th>Quotation No</th><th>Date</th><th>Company</th><th>Client</th><th>Subject</th><th style={{ textAlign: 'right' }}>Total</th><th>Status</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={9} className="empty-state">{loading ? 'Loading quotations…' : list.length === 0 ? 'No quotations yet. Click “Create Quotation” to make the first one.' : 'No quotations match the filters.'}</td></tr>
              ) : filtered.map((r) => (
                <tr key={r.id} className={ticks.isTicked(String(r.id)) ? 'row-ticked' : undefined}>
                  <td className="tick-col"><RowBox selection={ticks} rowKey={String(r.id)} /></td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <NoLink title="Open quotation" onClick={() => openEditor(r)}>{r.quotation_no}</NoLink>
                    {r.approval !== 'approved' ? (
                      <div title={r.approval_remark ?? ''} style={{ maxWidth: 190, overflow: 'hidden', textOverflow: 'ellipsis', fontSize: '0.72rem', fontWeight: 600, color: r.approval === 'returned' ? '#b91c1c' : '#92400e' }}>
                        {r.approval === 'returned' ? `Sent back: ${r.approval_remark ?? ''}` : `Waiting for approval${r.approval_requested_by_name ? ` · ${r.approval_requested_by_name}` : ''}`}
                      </div>
                    ) : null}
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>{dotDate(r.date)}</td>
                  <td>{companyBadge(r.company)}</td>
                  <td style={{ minWidth: 120, maxWidth: 260, whiteSpace: 'normal' }}><ReadMore text={r.client_name} title="Client" /></td>
                  <td style={{ minWidth: 120, maxWidth: 320, whiteSpace: 'normal' }}><ReadMore text={r.subject} title="Subject" />{r.location ? <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{r.location}</div> : null}</td>
                  <td style={{ textAlign: 'right', fontWeight: 600, whiteSpace: 'nowrap' }}>₹{money2(r.net_amount)}{r.gst_mode === 'extra' ? <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 500 }}>+ GST</div> : null}</td>
                  <td>
                    <Select className="input" aria-label={`Status of ${r.quotation_no}`} value={r.status} onChange={(e) => void changeStatus(r, e.target.value as QuotationStatus)}
                      style={{ width: 118, minHeight: 32, padding: '2px 8px', fontSize: '0.8rem', fontWeight: 600, background: '#fff', color: '#0f172a' }}>
                      {QUOTATION_STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                    </Select>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {r.approval !== 'approved' ? (
                      <>
                        {canApprove ? <button className="icon-button" type="button" title="Approve" disabled={approving === r.id} onClick={() => void approve(r)}><CheckCircle2 size={16} /></button> : null}
                        <button className="icon-button" type="button" title={canApprove ? 'Preview, see changes, send back' : 'Preview'} onClick={() => (canApprove ? setReviewing(r) : setPreviewing(r))}><Eye size={16} /></button>
                      </>
                    ) : (
                      <>
                        <button className="icon-button" type="button" title="Print / PDF" onClick={() => print(r)}><Printer size={16} /></button>
                        {canMail ? <button className="icon-button" type="button" title="Mail PDF" onClick={() => mail(r)}><Mail size={16} /></button> : null}
                        <SentMailsButton type="quotation" id={r.id} count={mailCounts[r.id]} title={`Quotation ${r.quotation_no ?? ''}`} />
                      </>
                    )}
                    <HistoryButton type="Quotation" id={r.id} title={`Quotation ${r.quotation_no ?? ''} · ${r.client_name ?? ''}`} />
                    <button className="icon-button" type="button" title="Edit" onClick={() => openEditor(r)}><Pencil size={16} /></button>
                    <button className="icon-button" type="button" title="Delete" onClick={() => void remove(r)}><Trash2 size={16} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {choosing ? (
        <Modal title="Create Quotation" subtitle="Which company is this quotation from?" onClose={() => setChoosing(false)} size="sm" footer={null}>
          <div style={{ display: 'grid', gap: 12 }}>
            {QUOTATION_COMPANY_KEYS.map((c) => (
              <button key={c} type="button" onClick={() => { setChoosing(false); setEditing({ id: null, form: emptyQuotation(c), approval: null }) }}
                style={{ textAlign: 'left', padding: '14px 16px', borderRadius: 10, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}>
                <div style={{ fontWeight: 700, fontSize: '1rem', color: '#0f172a' }}>{COMPANIES[c].short}</div>
                <div style={{ fontSize: '0.8rem', color: '#475569', marginTop: 2 }}>{COMPANIES[c].name} · {c === 'ncs' ? 'GST @ 18%' : 'Without GST'}</div>
              </button>
            ))}
          </div>
        </Modal>
      ) : null}

      {reviewing ? (
        <QuotationReview
          quotation={reviewing}
          onClose={() => setReviewing(null)}
          onEdit={() => { openEditor(reviewing); setReviewing(null) }}
          onDone={(q) => { setList((rows) => rows.map((r) => (r.id === q.id ? q : r))); setReviewing(null) }}
        />
      ) : null}

      {previewing ? (
        <Modal title="Quotation preview" subtitle={`${previewing.quotation_no} · ${previewing.client_name} · not approved yet`} onClose={() => setPreviewing(null)} size="lg" footer={null}>
          <ScaledPreview title="Quotation preview" html={previewDocument(quotationToInput(previewing))} />
        </Modal>
      ) : null}

      {printing ? <PrintChooser quotation={printing.quotation} mail={printing.mail} onClose={() => setPrinting(null)} /> : null}
    </div>
  )
}

const choiceBtn: React.CSSProperties = { flex: 1, padding: '12px 14px', borderRadius: 10, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer', fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }

function PrintChooser({ quotation, mail, onClose }: { quotation: Quotation; mail: boolean; onClose: () => void }) {
  const go = (withSign: boolean) => {
    if (mail) openMailWindow(quotationMailUrl(quotation.id, withSign))
    else {
      const w = openPrintWindow()
      if (w) printQuotation(w, quotationToInput(quotation), withSign)
    }
    onClose()
  }
  return (
    <Modal title={mail ? 'Mail Quotation' : 'Print Quotation'} subtitle={`${quotation.quotation_no} · ${quotation.client_name}`} onClose={onClose} size="sm" footer={null}>
      <div style={{ display: 'flex', gap: 10 }}>
        <button type="button" style={{ ...choiceBtn, borderColor: '#2563eb', color: '#1d4ed8' }} onClick={() => go(true)}><Stamp size={18} /> With Sign</button>
        <button type="button" style={choiceBtn} onClick={() => go(false)}>{mail ? <Mail size={18} /> : <Printer size={18} />} Without Sign</button>
      </div>
    </Modal>
  )
}
