import { Fragment, useEffect, useRef, useState } from 'react'
import { useFormDraft } from './FormDraft'
import { ArrowDown, ArrowLeft, ArrowUp, Check, Mail, MessageSquare, Paperclip, MessageSquarePlus, Plus, Printer, Save, Stamp, Trash2, X } from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { COMPANIES, money2 } from '../lib/bills'
import { openMailWindow, quotationMailUrl } from '../lib/mailTab'
import { openPrintWindow, printQuotation } from '../lib/quotationPrint'
import {
  UNITS, calcQuotation, companyGst, emptyHeading, emptyQuotationItem, itemUsed, quotationItemAmount, quotationLines, quotationToInput, quotationsApi,
  type ItemPart, type Quotation, type QuotationApproval, type QuotationInput, type QuotationItem, type RemarkBox,
} from '../lib/quotations'
import { HEAD_ROWS, groupTotals, itemNumbers, movedRow } from '../lib/itemRows'
import { canUserAccess } from '../lib/roleConfig'
import { showSaved } from '../lib/toast'
import { GroupButtons } from './BillItems'
import { Req } from './ui'
import { openInquiryFile, type InquiryFile } from '../lib/inquiries'
import { Select } from './Select'
import { ComboInput } from './ComboInput'

const card: React.CSSProperties = { position: 'relative', background: '#fff', border: '1px solid #e2e8f0', borderRadius: 10, padding: 16, marginBottom: 14 }
const grid: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }
const lbl: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.8rem', fontWeight: 600, color: '#334155' }
const area: React.CSSProperties = { width: '100%', resize: 'vertical', fontFamily: 'inherit' }

const OTHER = '__other'
/** A unit that is not in the list is typed */
const otherUnit = (it: QuotationItem) => Boolean(it.unitOther) || !UNITS.includes(it.unit)

/** The yellow remark button of a box or a row (approvers); filled amber once a remark is written */
function RemarkButton({ has, onClick, label }: { has: boolean; onClick: () => void; label: string }) {
  return (
    <button type="button" className={`icon-button q-remark${has ? ' q-remark--has' : ''}`} title={has ? `Remark on ${label}` : `Add a remark on ${label}`} aria-label={has ? `Remark on ${label}` : `Add a remark on ${label}`} onClick={onClick}>
      {has ? <MessageSquare size={14} /> : <MessageSquarePlus size={14} />}
    </button>
  )
}

/** A remark: an approver writes it here; the user who prepared the quotation reads it and marks it done */
function RemarkNote({ text, canEdit, preparer, onChange, onClose, inRow = false }: { text: string; canEdit: boolean; preparer: string; onChange: (text: string) => void; onClose: () => void; /** Under a row of items: no gap of its own */ inRow?: boolean }) {
  const box: React.CSSProperties = { margin: inRow ? 0 : '0 0 12px', padding: '8px 10px 8px 12px', borderRadius: 8, background: '#fffbeb', border: '1px solid #fde68a', borderLeft: '4px solid #f59e0b', color: '#78350f', fontSize: '0.86rem' }
  const head: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#92400e' }
  if (canEdit) {
    return (
      <div style={box}>
        <div style={{ ...head, marginBottom: 6 }}>
          <MessageSquare size={13} /> <span style={{ flex: 1 }}>Remark{preparer ? ` for ${preparer}` : ''}</span>
          <button type="button" className="icon-button" title="Remove remark" aria-label="Remove remark" onClick={() => { onChange(''); onClose() }} style={{ width: 26, height: 26, minWidth: 0, minHeight: 0, padding: 0, display: 'inline-grid', placeItems: 'center' }}><Trash2 size={13} /></button>
        </div>
        <textarea className="input" rows={2} autoFocus={!text} value={text} placeholder="e.g. Check the rates with the site team before sending" onChange={(e) => onChange(e.target.value)} style={{ ...area, background: '#fff' }} />
        <span style={{ display: 'block', marginTop: 4, fontSize: '0.74rem', color: '#a16207' }}>Not printed. {preparer || 'The user who prepared it'} is told when you save.</span>
      </div>
    )
  }
  return (
    <div role="note" style={{ ...box, display: 'flex', alignItems: 'flex-start', gap: 10 }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={head}><MessageSquare size={13} /> Remark from admin</div>
        <span style={{ display: 'block', marginTop: 2, whiteSpace: 'pre-wrap' }}>{text}</span>
      </div>
      <button type="button" className="ghost-button" title="Done: the remark goes away when you save" onClick={() => onChange('')} style={{ flex: 'none', display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.78rem' }}><Check size={14} /> Done</button>
    </div>
  )
}

const REF_NA = 'NA'

type TextKey ='client_name' | 'client_gstin' | 'contact_person' | 'mobile_no' | 'email' | 'location' | 'ref_no' | 'signatory_name' | 'signatory_designation'

interface QuotationEditorProps {
  id: number | null
  initial: QuotationInput
  /** null for a new one */
  approval: QuotationApproval | null
  approvalRemark?: string | null
  /** Who made it: "Prepared by" when it was left blank */
  createdByName?: string | null
  /** All quotations, to copy sections from */
  others: Quotation[]
  onClose: (changed: boolean) => void
}

export function QuotationEditor({ id, initial, approval: initialApproval, approvalRemark, createdByName, onClose }: QuotationEditorProps) {
  const { user } = useAuth()
  // Prepared by: picked from the users; it starts as whoever made the quotation
  const [form, setForm] = useState<QuotationInput>(() => ({ ...initial, gst_mode: companyGst(initial.company), prepared_by: initial.prepared_by || (id ? createdByName ?? '' : user?.name ?? '') }))
  const [users, setUsers] = useState<string[]>([])
  useEffect(() => { api.assignableUsers().then(({ data }) => setUsers(data.map((u) => u.name))).catch(() => setUsers([])) }, [])
  /** The users, and the name already on it even if that user has left */
  const preparers = [...new Set([form.prepared_by, ...users].filter(Boolean))]
  const [savedId, setSavedId] = useState<number | null>(id)
  const idRef = useRef(id)
  const [saving, setSaving] = useState(false)
  const [changed, setChanged] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [notice, setNotice] = useState('')
  // What is typed is kept on this device until it is saved (closing the app or Back keeps it)
  const draft = useFormDraft(`quotation:${id ?? `new-${initial.company}`}`, form, (v) => { setForm(v); setDirty(true) })
  const [error, setError] = useState('')
  const savedText = useRef('Saved')
  /** Typed by hand: stop replacing with the suggestion */
  const manualNo = useRef(Boolean(id))
  const canMail = canUserAccess(user, 'mail')
  const canApprove = canUserAccess(user, 'quotation_approve')
  const [approval, setApproval] = useState(initialApproval)
  const isNcs = form.company === 'ncs'
  /** Made before GST was fixed at 18%: opening it shows the new total, so say so before it is saved */
  const [gstChanged, setGstChanged] = useState(Boolean(id) && initial.gst_mode !== companyGst(initial.company))
  const t = calcQuotation(form)

  const patch = (changes: Partial<QuotationInput>) => {
    setForm((f) => ({ ...f, ...changes }))
    setDirty(true)
  }
  const setItem = (i: number, changes: Partial<QuotationItem>) => patch({ items: form.items.map((it, idx) => (idx === i ? { ...it, ...changes } : it)) })
  const setPart = (i: number, p: number, changes: Partial<ItemPart>) => setItem(i, { extra: form.items[i].extra.map((part, idx) => (idx === p ? { ...part, ...changes } : part)) })
  const addRow = (row: QuotationItem) => patch({ items: [...form.items, row] })
  const numbers = itemNumbers(form.items, form.restart_numbers)
  const groups = groupTotals(form.items, quotationItemAmount)
  const numVal = (v: string): number | '' => (v === '' ? '' : Number(v))

  // Client Ref.: an enquiry No. picked from the list (searched by No. or client), NA, or typed
  const [enquiries, setEnquiries] = useState<{ no: string; client: string }[]>([])
  useEffect(() => { api.inquiries().then(({ data }) => setEnquiries(data.map((q) => ({ no: q.inquiry_no, client: q.client_name })))).catch(() => setEnquiries([])) }, [])
  const refOptions = [REF_NA, ...enquiries.map((q) => q.no)]
  const refHints = Object.fromEntries(enquiries.map((q) => [q.no, q.client]))

  // Remarks of the admins: on each box, and on each row of items
  const [openRemarks, setOpenRemarks] = useState<Set<string>>(() => new Set())
  const toggleRemark = (key: string, open: boolean) => setOpenRemarks((s) => { const n = new Set(s); if (open) n.add(key); else n.delete(key); return n })
  const setRemark = (box: RemarkBox, text: string) => patch({ remarks: { ...form.remarks, [box]: text } })
  const remarkShown = (box: RemarkBox) => Boolean(form.remarks[box]) || (canApprove && openRemarks.has(box))
  /** The box's heading; the remark button sits outside the box, at its right edge */
  const boxHead = (box: RemarkBox | null, title: string, extra?: React.ReactNode) => (
    <>
      {canApprove && box ? <span className="q-remark-slot"><RemarkButton has={Boolean(form.remarks[box]?.trim())} label={title} onClick={() => toggleRemark(box, !remarkShown(box))} /></span> : null}
      {extra ? (
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10 }}>
          <p className="section-label" style={{ margin: 0 }}>{title}</p>
          {extra}
        </div>
      ) : <p className="section-label" style={{ marginTop: 0 }}>{title}</p>}
    </>
  )
  const boxRemark = (box: RemarkBox) => (remarkShown(box) ? (
    <RemarkNote text={form.remarks[box] ?? ''} canEdit={canApprove} preparer={form.prepared_by} onChange={(text) => setRemark(box, text)} onClose={() => toggleRemark(box, false)} />
  ) : null)
  const rowRemarkShown = (it: QuotationItem, i: number) => Boolean(it.remark) || (canApprove && openRemarks.has(`row:${i}`))

  // Suggest the next number; its year follows the quotation date
  useEffect(() => {
    if (manualNo.current) return
    let cancelled = false
    quotationsApi.nextNumber(form.company, form.date)
      .then((res) => { if (!cancelled && !manualNo.current) setForm((f) => ({ ...f, quotation_no: res.data })) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [form.company, form.date])

  const showError = (text: string) => {
    setError(text)
    setNotice('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const check = (): string => {
    if (!form.client_name.trim()) return 'Enter the client name.'
    if (!form.date) return 'Enter the quotation date.'
    const used = form.items.filter((it) => it.kind === 'item' && itemUsed(it))
    if (!used.length) return 'Add at least one item.'
    if (used.some((it) => !it.description.trim())) return 'Enter the description of work for every item.'
    if (t.discount > t.subtotal) return 'Discount cannot be more than the sub total.'
    return ''
  }

  const save = async (): Promise<QuotationInput | null> => {
    const problem = check()
    if (problem) { showError(problem); return null }
    setSaving(true)
    setError('')
    setNotice('')
    try {
      // The suggested number may have been used meanwhile on another computer: the server then gives the next free one
      const payload = manualNo.current ? form : { ...form, quotation_no: '' }
      const { data } = savedId ? await quotationsApi.update(savedId, payload) : await quotationsApi.create(payload)
      const saved = quotationToInput(data)
      setApproval(data.approval)
      setSavedId(data.id)
      idRef.current = data.id
      manualNo.current = true
      setForm(saved)
      setChanged(true)
      setDirty(false)
      draft.clear()
      setGstChanged(false)
      savedText.current = data.approval === 'pending' ? `Saved ${data.quotation_no}. Sent for approval.` : `Saved ${data.quotation_no}`
      return saved
    } catch (e) {
      showError(e instanceof Error ? e.message : 'Could not save the quotation')
      return null
    } finally {
      setSaving(false)
    }
  }

  /** Saved: back to the list, which says so at the top */
  const done = () => {
    showSaved(savedText.current)
    onClose(true)
  }

  const saveAndClose = async () => {
    if (await save()) done()
  }

  /** The window opens straight from the click (pop-up blockers) and is filled once the quotation is saved */
  const saveAndPrint = async (withSign: boolean) => {
    const problem = check()
    if (problem) { showError(problem); return }
    const w = openPrintWindow()
    // Others only get here with an approved quotation they did not change
    const saved = canApprove ? await save() : form
    if (!w) return
    if (saved) printQuotation(w, saved, withSign)
    else w.close()
    if (saved && canApprove) done()
  }

  /** The mail is written in a tab of its own: opened from the click, filled once the quotation is saved */
  const saveAndMail = async (withSign: boolean) => {
    const problem = check()
    if (problem) { showError(problem); return }
    const w = openMailWindow()
    const saved = canApprove ? await save() : form
    if (!w) return
    if (saved && idRef.current) w.location.href = quotationMailUrl(idRef.current, withSign)
    else w.close()
    if (saved && canApprove) done()
  }


  const close = () => {
    if (dirty && !window.confirm('Leave without saving the changes?')) return
    onClose(changed)
  }

  const text = (label: React.ReactNode, key: TextKey, placeholder = '') => (
    <label style={lbl}><span>{label}</span><input className="input" type={key === 'email' ? 'email' : 'text'} value={form[key]} placeholder={placeholder} onChange={(e) => patch({ [key]: e.target.value })} /></label>
  )

  const rowButtons = (i: number, removeTitle: string) => (
    <>
      {canApprove ? <RemarkButton has={Boolean(form.items[i].remark?.trim())} label={`row ${numbers[i] || i + 1}`} onClick={() => toggleRemark(`row:${i}`, !rowRemarkShown(form.items[i], i))} /> : null}
      <button className="icon-button" type="button" title="Move up" disabled={i === 0} onClick={() => patch({ items: movedRow(form.items, i, -1) })}><ArrowUp size={14} /></button>
      <button className="icon-button" type="button" title="Move down" disabled={i === form.items.length - 1} onClick={() => patch({ items: movedRow(form.items, i, 1) })}><ArrowDown size={14} /></button>
      {form.items.length > 1 ? <button className="icon-button" type="button" title={removeTitle} onClick={() => patch({ items: form.items.filter((_, idx) => idx !== i) })}><Trash2 size={14} /></button> : null}
    </>
  )

  // Amount summary in the same order as the print
  const summaryRows: [string, string][] = [['Sub Total', money2(t.subtotal)], ...quotationLines(form, money2).map(([k, v]): [string, string] => [k, v])]
  /** What an approver saves is approved; the others print and mail only what is approved and saved */
  const locked = !canApprove && (approval !== 'approved' || dirty || gstChanged)

  return (
    <div className={canApprove ? 'q-editor q-editor--remarks' : 'q-editor'} style={{ maxWidth: canApprove ? 1200 : 1150, margin: '0 auto' }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', gap: 10, padding: '6px 0 24px' }}>
        <button type="button" onClick={close} style={{ justifySelf: 'start', display: 'inline-flex', alignItems: 'center', gap: 6, border: 0, background: 'none', padding: 0, color: '#475569', fontWeight: 600, cursor: 'pointer' }}><ArrowLeft size={16} /> Back</button>
        <h2 style={{ margin: 0, fontSize: '1.1rem', textAlign: 'center' }}>
          {savedId ? `Quotation ${form.quotation_no}` : 'New quotation'}
          <span style={{ marginLeft: 8, padding: '2px 8px', borderRadius: 999, fontSize: '0.72rem', fontWeight: 700, background: isNcs ? '#e0f2fe' : '#ede9fe', color: isNcs ? '#0369a1' : '#6d28d9' }}>{COMPANIES[form.company].short}</span>
          {dirty ? <span style={{ marginLeft: 8, fontSize: '0.75rem', color: '#b45309', fontWeight: 600 }}>● Unsaved</span> : null}
        </h2>
        <span />
      </div>
      {!canApprove && (Object.values(form.remarks).some(Boolean) || form.items.some((it) => it.remark)) ? (
        <p style={{ margin: '0 0 12px', padding: '8px 12px', borderRadius: 8, background: '#fffbeb', color: '#92400e', fontSize: '0.85rem' }}>
          The admin left remarks below, in yellow. Correct what they say, press <strong>Done</strong> on each, and save.
        </p>
      ) : null}
      {draft.banner}
      {form.inquiry_id ? <EnquiryFilesStrip inquiryId={form.inquiry_id} /> : null}
      {notice ? <p style={{ margin: '0 0 12px', padding: '8px 12px', borderRadius: 8, background: '#f0fdf4', color: '#166534', fontSize: '0.85rem' }}>{notice}</p> : null}
      {error ? <p role="alert" style={{ margin: '0 0 12px', padding: '8px 12px', borderRadius: 8, background: '#fef2f2', color: '#b91c1c', fontSize: '0.85rem' }}>{error}</p> : null}

      {approval === 'pending' && !canApprove ? <p style={{ margin: '0 0 12px', padding: '8px 12px', borderRadius: 8, background: '#fffbeb', color: '#92400e', fontSize: '0.85rem' }}>Waiting for approval. It can be printed and mailed after that.</p> : null}
      {approval === 'returned' ? <p style={{ margin: '0 0 12px', padding: '8px 12px', borderRadius: 8, background: '#fef2f2', color: '#b91c1c', fontSize: '0.85rem' }}>Sent back: <strong>{approvalRemark || 'please correct it'}</strong>{canApprove ? '' : '. Correct it and save; it then goes for approval again.'}</p> : null}
      {approval !== null && approval !== 'approved' && canApprove ? <p style={{ margin: '0 0 12px', padding: '8px 12px', borderRadius: 8, background: '#eff6ff', color: '#1e40af', fontSize: '0.85rem' }}>This quotation is not approved yet. Saving it approves it.</p> : null}
      {gstChanged ? <p style={{ margin: '0 0 12px', padding: '8px 12px', borderRadius: 8, background: '#fffbeb', color: '#92400e', fontSize: '0.85rem' }}>This quotation was saved without 18% GST. The total below includes it, and saving will change the quotation. Go back without saving to keep it as it was.</p> : null}


      <div style={card}>
        {boxHead('quotation', 'Quotation')}
        {boxRemark('quotation')}
        <div style={grid}>
          <label style={lbl}>Quotation No.
            <input className="input" value={form.quotation_no} placeholder={isNcs ? 'NCS/QUO/2026/1058' : 'NCRC/QUO/2026/0001'} onChange={(e) => { manualNo.current = true; patch({ quotation_no: e.target.value }) }} />
          </label>
          <label style={lbl}><span>Date<Req /></span>
            <input className="input" type="date" value={form.date} onChange={(e) => patch({ date: e.target.value })} />
          </label>
          {text('Site / Location', 'location', 'Chauhtan, Barmer (Rajasthan)')}
          <label style={lbl}><span>Client Ref. / Enquiry No.</span>
            <ComboInput value={form.ref_no} options={refOptions} hints={refHints} ariaLabel="Client Ref. / Enquiry No." placeholder="Search enquiry No. or client, NA, or Other"
              onChange={(ref_no) => patch({ ref_no })} />
          </label>
          <label style={lbl}>Ref. Dated<input className="input" type="date" value={form.ref_date} onChange={(e) => patch({ ref_date: e.target.value })} /></label>
          <label style={lbl}>Prepared By
            <Select className="input" value={form.prepared_by} aria-label="Prepared by" onChange={(e) => patch({ prepared_by: e.target.value })}>
              {preparers.map((name) => <option key={name} value={name}>{name}</option>)}
            </Select>
          </label>
        </div>
      </div>

      <div style={card}>
        {boxHead('client', 'Quotation to')}
        {boxRemark('client')}
        <div style={grid}>
          {text(<>Client Name<Req /></>, 'client_name')}
          {text('Contact Person', 'contact_person')}
          {text('Phone', 'mobile_no')}
          {text('Email', 'email')}
          {text('Client GSTIN', 'client_gstin')}
        </div>
        <label style={{ ...lbl, marginTop: 12 }}>Address
          <textarea className="input" rows={2} value={form.client_address} onChange={(e) => patch({ client_address: e.target.value })} style={area} />
        </label>
      </div>

      <div style={card}>
        {boxHead('subject', 'Subject and introduction')}
        {boxRemark('subject')}
        <label style={lbl}>Subject
          <input className="input" value={form.subject} placeholder="Soil Investigation" onChange={(e) => patch({ subject: e.target.value })} />
        </label>
        <label style={{ ...lbl, marginTop: 12 }}>Introduction (optional, printed above the items)
          <textarea className="input" rows={2} value={form.intro} onChange={(e) => patch({ intro: e.target.value })} style={area} />
        </label>
      </div>

      <div style={card}>
        {boxHead(null, 'Description of work')}
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table data-table--tight" style={{ minWidth: 960 }}>
            <thead>
              <tr>
                <th style={{ width: 40 }}>Sr.</th><th>Description<Req /></th><th style={{ width: 110 }}>UOM</th><th style={{ width: 100 }}>Qty</th>
                <th style={{ width: 120 }}>Rate</th><th style={{ width: 85 }}>Included</th><th style={{ width: 120, textAlign: 'right' }}>Amount</th><th style={{ width: canApprove ? 170 : 130 }}></th>
              </tr>
            </thead>
            <tbody>
              {form.items.map((it, i) => <Fragment key={i}>{it.kind !== 'item' ? (
                <tr key={i} className={rowRemarkShown(it, i) ? 'q-row--remark' : undefined} style={{ background: HEAD_ROWS[it.kind].background }}>
                  <td style={{ fontWeight: 700, color: '#1d4ed8' }}>{numbers[i]}</td>
                  <td colSpan={5}>
                    <input className="input" value={it.description} aria-label={HEAD_ROWS[it.kind].label} placeholder={HEAD_ROWS[it.kind].placeholder}
                      onChange={(e) => setItem(i, { description: e.target.value })} style={{ width: '100%', fontWeight: 700, fontSize: it.kind === 'subheading' ? '0.875rem' : '0.95rem' }} />
                  </td>
                  <td style={{ textAlign: 'right', fontWeight: 700 }}>{form.group_totals && groups[i] !== null ? money2(groups[i] ?? 0) : null}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{rowButtons(i, `Remove ${HEAD_ROWS[it.kind].label.toLowerCase()}`)}</td>
                </tr>
              ) : (
                <tr key={i} className={rowRemarkShown(it, i) ? 'q-row--remark' : undefined} style={{ verticalAlign: 'top' }}>
                  <td>{numbers[i]}</td>
                  <td style={{ minWidth: 220 }}>
                    <input className="input" value={it.description} aria-label={`Item ${i + 1} title`} placeholder="Title (bold)" onChange={(e) => setItem(i, { description: e.target.value })} style={{ width: '100%', fontWeight: 600, marginBottom: 6 }} />
                    <textarea className="input" rows={2} value={it.details} aria-label={`Item ${i + 1} details`} placeholder="Details (small grey text, optional)" onChange={(e) => setItem(i, { details: e.target.value })} style={area} />
                    {it.extra.map((part, p) => (
                      <div key={p} style={{ marginTop: 8, paddingLeft: 10, borderLeft: '3px solid #c7d2fe' }}>
                        <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
                          <input className="input" value={part.title} aria-label={`Item ${numbers[i]} heading ${p + 2}`} placeholder="Heading (bold)" onChange={(e) => setPart(i, p, { title: e.target.value })} style={{ flex: 1, minWidth: 0, fontWeight: 600 }} />
                          <button className="icon-button" type="button" title="Remove this heading" onClick={() => setItem(i, { extra: it.extra.filter((_, idx) => idx !== p) })}><X size={14} /></button>
                        </div>
                        <textarea className="input" rows={2} value={part.details} aria-label={`Item ${numbers[i]} text ${p + 2}`} placeholder="Text under the heading (optional)" onChange={(e) => setPart(i, p, { details: e.target.value })} style={area} />
                      </div>
                    ))}
                    <button type="button" onClick={() => setItem(i, { extra: [...it.extra, { title: '', details: '' }] })} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 6, padding: 0, border: 0, background: 'none', color: '#2563eb', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer' }}><Plus size={13} /> Add item in this row</button>
                  </td>
                  <td>
                    <Select className="input" value={otherUnit(it) ? OTHER : it.unit} aria-label={`Item ${i + 1} unit`}
                      onChange={(e) => setItem(i, e.target.value === OTHER ? { unit: '', unitOther: true } : { unit: e.target.value, unitOther: false })}>
                      {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                      <option value={OTHER}>Other…</option>
                    </Select>
                    {otherUnit(it) ? <input className="input" value={it.unit} maxLength={50} autoFocus={it.unitOther && !it.unit} aria-label={`Item ${i + 1} other unit`} placeholder="Type unit" onChange={(e) => setItem(i, { unit: e.target.value, unitOther: true })} style={{ marginTop: 6 }} /> : null}
                  </td>
                  <td><input className="input" type="number" min={0} step="any" value={it.quantity} aria-label={`Item ${i + 1} quantity`} onChange={(e) => setItem(i, { quantity: numVal(e.target.value) })} /></td>
                  <td><input className="input" type="number" min={0} step="any" value={it.included ? '' : it.rate} disabled={it.included} aria-label={`Item ${i + 1} rate`} onChange={(e) => setItem(i, { rate: numVal(e.target.value) })} /></td>
                  <td style={{ textAlign: 'center' }}><input type="checkbox" checked={it.included} aria-label={`Item ${i + 1} included, no charge`} title="Prints “Included” instead of a rate" onChange={(e) => setItem(i, { included: e.target.checked })} /></td>
                  <td style={{ textAlign: 'right', fontWeight: 600 }}>{it.included ? <i style={{ color: '#64748b', fontWeight: 500 }}>Included</i> : money2(quotationItemAmount(it))}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {rowButtons(i, 'Remove item')}
                  </td>
                </tr>
              )}
              {rowRemarkShown(it, i) ? (
                <tr className="q-row-remark" style={{ background: it.kind === 'item' ? undefined : HEAD_ROWS[it.kind].background }}>
                  <td />
                  <td colSpan={6}>
                    <RemarkNote inRow text={it.remark ?? ''} canEdit={canApprove} preparer={form.prepared_by} onChange={(remark) => setItem(i, { remark })} onClose={() => toggleRemark(`row:${i}`, false)} />
                  </td>
                  <td />
                </tr>
              ) : null}
              </Fragment>)}
            </tbody>
          </table>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 8 }}>
          <button type="button" className="ghost-button" onClick={() => addRow(emptyQuotationItem())}><Plus size={14} /> Add row</button>
          <GroupButtons hasTitle={form.items.some((it) => it.kind === 'title')} hasHeading={form.items.some((it) => it.kind === 'heading')} groupTotals={form.group_totals}
            onAdd={(kind) => patch({ items: kind === 'title' ? [emptyHeading(kind), ...form.items] : [...form.items, emptyHeading(kind)] })} onTotals={(on) => patch({ group_totals: on })} />
        </div>
        <p style={{ margin: '8px 0 0', fontSize: '0.78rem', color: '#64748b' }}>New rows come at the end; move them with the arrows.</p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 14 }}>
        <div style={card}>
          {boxHead(null, 'Amounts')}
          <div style={grid}>
            <label style={lbl}>Discount (₹)<input className="input" type="number" min={0} step="any" value={form.discount} onChange={(e) => patch({ discount: numVal(e.target.value) })} /></label>
            <label style={lbl}>Transportation incl. Toll<input className="input" type="number" min={0} step="any" value={form.transport} onChange={(e) => patch({ transport: numVal(e.target.value) })} /></label>
            {isNcs ? (
              <label style={lbl}>GST on transportation
                <Select className="input" value={form.transport_gst ? 'yes' : 'no'} onChange={(e) => patch({ transport_gst: e.target.value === 'yes' })}>
                  <option value="no">No (added after GST)</option>
                  <option value="yes">Yes (added before GST)</option>
                </Select>
              </label>
            ) : null}
          </div>
          <div style={{ marginTop: 14, fontSize: '0.92rem', border: '1px solid #e2e8f0', borderRadius: 8, overflow: 'hidden' }}>
            {summaryRows.map(([k, v]) => (
              <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '7px 12px', borderBottom: '1px solid #f1f5f9' }}>
                <span style={{ color: '#475569' }}>{k}</span><span style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{v}</span>
              </div>
            ))}
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '10px 12px', background: '#eff6ff' }}>
              <span style={{ fontWeight: 700 }}>{t.grandLabel}</span>
              <span style={{ fontWeight: 800, fontSize: '1.05rem', color: '#1d4ed8', whiteSpace: 'nowrap' }}>₹{money2(t.grand)}</span>
            </div>
          </div>
          <p style={{ margin: '8px 0 0', fontSize: '0.8rem', color: '#64748b' }}>{t.words}</p>
        </div>

        <div style={card}>
          {boxHead('payment', 'Payment terms and signature')}
          {boxRemark('payment')}
          <label style={lbl}>Payment Terms
            <textarea className="input" rows={3} value={form.payment_terms} onChange={(e) => patch({ payment_terms: e.target.value })} style={area} />
          </label>
          {isNcs ? (
            <div style={{ ...grid, marginTop: 12 }}>
              {text('Signatory Name', 'signatory_name')}
              {text('Designation', 'signatory_designation')}
            </div>
          ) : null}
          <label style={{ ...lbl, marginTop: 12 }}><span style={{ whiteSpace: 'nowrap' }}>Notes <span style={{ fontWeight: 400, color: '#64748b' }}>(printed under Payment Terms)</span></span>
            <textarea className="input" rows={2} value={form.notes} placeholder="e.g. Rates valid for 30 days. Sampling by the client." onChange={(e) => patch({ notes: e.target.value })} style={area} />
          </label>
        </div>
      </div>


      {/* For the office only: never printed, and changing it does not need a new approval */}
      <div style={{ ...card, borderColor: '#fde68a', background: '#fffdf5' }}>
        <label style={lbl}><span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><MessageSquare size={14} style={{ color: '#b45309' }} /> Remarks <span style={{ fontWeight: 400, color: '#92400e' }}>(for office only, not printed)</span></span>
          <textarea className="input" rows={2} value={form.office_remark} placeholder="e.g. Client asked for 5% less; call back on Monday" onChange={(e) => patch({ office_remark: e.target.value })} style={area} />
        </label>
      </div>

      <div className="q-actions" style={card}>
        <div className="q-actions__grid">
          {canMail ? (
            <div className="q-actions__group">
              <div className="q-actions__head"><Mail size={15} /> Mail PDF</div>
              <div className="q-actions__btns">
                {COMPANIES[form.company].seal ? <button type="button" className="btn btn-outline" disabled={saving || locked} onClick={() => void saveAndMail(true)}><Stamp size={16} /> With Sign</button> : null}
                <button type="button" className="btn btn-outline" disabled={saving || locked} onClick={() => void saveAndMail(false)}><Mail size={16} /> {COMPANIES[form.company].seal ? 'Without Sign' : 'Mail'}</button>
              </div>
            </div>
          ) : null}
          <div className="q-actions__group">
            <div className="q-actions__head"><Printer size={15} /> Print / PDF</div>
            <div className="q-actions__btns">
              {COMPANIES[form.company].seal ? <button type="button" className="btn btn-outline" disabled={saving || locked} onClick={() => void saveAndPrint(true)}><Stamp size={16} /> With Sign</button> : null}
              <button type="button" className="btn btn-outline" disabled={saving || locked} onClick={() => void saveAndPrint(false)}><Printer size={16} /> {COMPANIES[form.company].seal ? 'Without Sign' : 'Print'}</button>
            </div>
          </div>
        </div>
        {locked ? <p className="q-actions__note">{approval === 'approved' ? 'Save the changes first. After approval it can be printed and mailed.' : 'It can be printed and mailed after approval.'}</p> : null}
        <button type="button" className="btn btn-primary q-actions__save" disabled={saving} onClick={() => void saveAndClose()}>
          <Save size={16} /> {saving ? 'Saving…' : canApprove ? (approval !== null && approval !== 'approved' ? 'Save and approve' : 'Save') : 'Save and send for approval'}
        </button>
      </div>
    </div>
  )
}

/** The files on the enquiry this quotation was made from: drawings, the client's letter, photos */
function EnquiryFilesStrip({ inquiryId }: { inquiryId: number }) {
  const [files, setFiles] = useState<InquiryFile[]>([])
  useEffect(() => {
    let live = true
    api.inquiry(inquiryId).then(({ data }) => { if (live) setFiles(data.attachments ?? []) }).catch(() => undefined)
    return () => { live = false }
  }, [inquiryId])
  if (!files.length) return null
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, margin: '0 0 12px', padding: '8px 12px', border: '1px solid #e2e8f0', borderRadius: 10, background: '#f8fafc', fontSize: '0.82rem' }}>
      <strong style={{ color: '#475569' }}>Enquiry files:</strong>
      {files.map((f) => (
        <button key={f.file} type="button" className="btn btn-outline btn-xs" title="Open the file" onClick={() => void openInquiryFile(inquiryId, f)}><Paperclip size={12} /> {f.name}</button>
      ))}
    </div>
  )
}
