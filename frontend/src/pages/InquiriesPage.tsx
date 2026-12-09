import { Fragment, useEffect, useMemo, useState } from 'react'
import { CalendarClock, Plus, Search, Trash2, Pencil, PhoneCall, History, FileText, ChevronRight, ChevronDown, ArrowUp, ArrowDown, ArrowUpDown } from 'lucide-react'
import { DateRangeFilter } from '../components/DateRangeFilter'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { Req } from '../components/ui'
import { Dropdown } from '../components/Dropdown'
import { MultiDropdown } from '../components/MultiDropdown'
import { UserMultiSelect } from '../components/UserMultiSelect'
import { useAvailability } from '../lib/availability'
import { Modal } from '../components/Modal'
import {
  type Inquiry, type InquiryActivity, type InquiryInput, type InquiryCallInput, type InquiryStatus, type InquiryCompany, type InquiryGst,
  INQUIRY_COMPANIES, INQUIRY_GST, companyShort, gstShort,
  INQUIRY_STATUSES, CLOSED_STATUSES, WORK_CATEGORIES, ENQUIRY_SOURCES, SOURCE_DETAIL,
  statusInfo, followUpState, formatDate, formatDateTime,
} from '../lib/inquiries'
import { HistoryButton } from '../components/History'
import { showSaved } from '../lib/toast'
import { NoLink } from '../components/NoLink'
import { ExportMenu, RowBox, SelectAllBox } from '../components/ExportMenu'
import { useRowSelection } from '../lib/useRowSelection'

interface UserOption { id: number; name: string }

const emptyInquiry: InquiryInput = {
  client_name: '', mobile_no: '', email: '', source: '', source_detail: '', location: '', budget: '', company: 'llp', gst: 'excluded', work_categories: [], notes: '',
  assigned_ids: [], status: 'new', next_follow_up: null,
}

const FOLLOW_UP_STYLES = {
  overdue: { background: '#fef2f2', color: '#b91c1c', border: '#fecaca' },
  today: { background: '#fffbeb', color: '#b45309', border: '#fde68a' },
}

function StatusBadge({ status }: { status: string }) {
  const info = statusInfo(status)
  return <span style={{ background: info.background, color: info.color, display: 'inline-block', padding: '3px 10px', borderRadius: 999, fontSize: '0.75rem', fontWeight: 700, whiteSpace: 'nowrap' }}>{info.label}</span>
}

function CategoryChips({ categories }: { categories: string[] }) {
  if (categories.length === 0) return <>-</>
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, justifyContent: 'center' }}>
      {categories.map((c) => <span key={c} style={{ background: '#f1f5f9', color: '#334155', padding: '2px 8px', borderRadius: 6, fontSize: '0.74rem', fontWeight: 600, whiteSpace: 'nowrap' }}>{c}</span>)}
    </div>
  )
}

const asOption = (x: string) => ({ value: x, label: x })

type SortKey = 'received' | 'client' | 'source' | 'category' | 'handover' | 'status' | 'follow_up'
const STATUS_ORDER = Object.fromEntries(INQUIRY_STATUSES.map((x, i) => [x.key, i])) as Record<string, number>
/** What each sortable column compares by; empty values always go last */
const SORT_VALUE: Record<SortKey, (i: Inquiry) => string | number | null> = {
  received: (i) => i.received_date || null,
  client: (i) => i.client_name?.toLowerCase() || null,
  source: (i) => i.source?.toLowerCase() || null,
  category: (i) => i.work_categories[0]?.toLowerCase() ?? null,
  handover: (i) => i.assigned_to_name?.toLowerCase() || null,
  status: (i) => STATUS_ORDER[i.status] ?? 99,
  follow_up: (i) => (CLOSED_STATUSES.includes(i.status) ? null : i.next_follow_up || null),
}

/** onMoveToQuotation: opens Quotations with a new quotation filled in from the enquiry (only for people who can open Quotations) */
export function InquiriesPage({ onMoveToQuotation }: { onMoveToQuotation?: (inquiry: Inquiry) => void } = {}) {
  const { user } = useAuth()
  const myId = user?.id ?? null
  // People on leave today cannot be handed an enquiry (a Super admin may)
  const blocked = useAvailability()
  const canOverride = Boolean(user?.is_admin)

  const [inquiries, setInquiries] = useState<Inquiry[]>([])
  const [users, setUsers] = useState<UserOption[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [handoverFilter, setHandoverFilter] = useState('')
  const [sourceFilter, setSourceFilter] = useState('')
  const [dueOnly, setDueOnly] = useState(false)
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' } | null>(null)
  // Call history opened under a row: loaded when opened, not with the list
  const [openHistory, setOpenHistory] = useState<number | null>(null)
  const [histories, setHistories] = useState<Record<number, InquiryActivity[] | 'error'>>({})

  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState<InquiryInput>(emptyInquiry)
  const [saving, setSaving] = useState(false)

  const [detail, setDetail] = useState<Inquiry | null>(null)
  const [call, setCall] = useState<InquiryCallInput>({ status: 'no_answer', remark: '', next_follow_up: null, assigned_ids: [] })

  const reload = () => api.inquiries()
    .then(({ data }) => { setInquiries(data); setError('') })
    .catch((e: Error) => setError(e.message || 'Could not load enquiries'))
    .finally(() => setLoading(false))

  useEffect(() => {
    void reload()
    api.assignableUsers().then(({ data }) => setUsers(data)).catch(() => setUsers([]))
  }, [])

  const filtered = useMemo(() => inquiries.filter((inq) => {
    if (statusFilter === 'open' ? CLOSED_STATUSES.includes(inq.status) : statusFilter && inq.status !== statusFilter) return false
    if (sourceFilter === 'none' ? inq.source : sourceFilter && inq.source !== sourceFilter) return false
    if (categoryFilter && !inq.work_categories.includes(categoryFilter)) return false
    const people = inq.assigned_ids ?? []
    if (handoverFilter === 'me' ? myId === null || !people.includes(myId) : handoverFilter === 'none' ? people.length > 0 : handoverFilter && !people.includes(Number(handoverFilter))) return false
    if (dueOnly && !followUpState(inq)) return false
    if (fromDate && (!inq.received_date || inq.received_date < fromDate)) return false
    if (toDate && (!inq.received_date || inq.received_date > toDate)) return false
    if (search) {
      const text = `${inq.inquiry_no} ${inq.client_name} ${inq.mobile_no} ${inq.email} ${inq.source} ${inq.source_detail} ${inq.location} ${inq.budget} ${inq.notes} ${inq.assigned_to_name ?? ''}`.toLowerCase()
      if (!text.includes(search.toLowerCase())) return false
    }
    return true
  }).sort((a, b) => {
    if (!sort) return 0
    const x = SORT_VALUE[sort.key](a), y = SORT_VALUE[sort.key](b)
    if (x === y) return 0
    if (x === null) return 1
    if (y === null) return -1
    return (x < y ? -1 : 1) * (sort.dir === 'asc' ? 1 : -1)
  }), [inquiries, statusFilter, categoryFilter, sourceFilter, handoverFilter, dueOnly, fromDate, toDate, search, myId, sort])

  const sortBy = (key: SortKey) => setSort((cur) => (cur?.key !== key ? { key, dir: key === 'received' ? 'desc' : 'asc' } : cur.dir === (key === 'received' ? 'desc' : 'asc') ? { key, dir: cur.dir === 'asc' ? 'desc' : 'asc' } : null))
  const SortHead = ({ k, label, center }: { k: SortKey; label: string; center?: boolean }) => {
    const on = sort?.key === k
    const Icon = !on ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown
    return (
      <th className={center ? 'inq-c' : undefined} aria-sort={on ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
        <button type="button" className="inq-sort" onClick={() => sortBy(k)} title={`Sort by ${label.toLowerCase()}`}>
          {label} <Icon size={12} style={{ opacity: on ? 1 : 0.35 }} />
        </button>
      </th>
    )
  }

  const toggleHistory = (id: number) => {
    if (openHistory === id) { setOpenHistory(null); return }
    setOpenHistory(id)
    if (Array.isArray(histories[id])) return
    api.inquiry(id).then(({ data }) => setHistories((h) => ({ ...h, [id]: data.activities ?? [] })))
      .catch(() => setHistories((h) => ({ ...h, [id]: 'error' })))
  }

  const dueCount = inquiries.filter((i) => followUpState(i)).length
  // Tick rows to export only those
  const ticks = useRowSelection(useMemo(() => filtered.map((i) => String(i.id)), [filtered]))
  const wonCount = inquiries.filter((i) => i.status === 'won').length
  const lostCount = inquiries.filter((i) => i.status === 'lost').length
  // Converted out of all closed enquiries (converted + not interested)
  const conversion = wonCount + lostCount > 0 ? Math.round((wonCount / (wonCount + lostCount)) * 100) : null
  const metricCards: Array<{ label: string; value: number; onClick: () => void; tone?: 'overdue'; note?: string }> = [
    { label: 'Total enquiries', value: inquiries.length, onClick: () => { setStatusFilter(''); setDueOnly(false) } },
    { label: 'New (not called)', value: inquiries.filter((i) => i.status === 'new').length, onClick: () => { setStatusFilter('new'); setDueOnly(false) } },
    { label: 'Follow-ups due', value: dueCount, tone: 'overdue', onClick: () => { setStatusFilter(''); setDueOnly(true) } },
    { label: 'Handed over to me', value: inquiries.filter((i) => myId !== null && (i.assigned_ids ?? []).includes(myId) && !CLOSED_STATUSES.includes(i.status)).length, onClick: () => { setHandoverFilter('me'); setStatusFilter('open'); setDueOnly(false) } },
    { label: 'Interested / Quoted', value: inquiries.filter((i) => ['interested', 'follow_up', 'quotation_sent'].includes(i.status)).length, onClick: () => { setStatusFilter('open'); setDueOnly(false) } },
    { label: 'Converted', value: wonCount, note: conversion !== null ? `${conversion}% rate` : undefined, onClick: () => { setStatusFilter('won'); setDueOnly(false) } },
    { label: 'Not Interested', value: lostCount, onClick: () => { setStatusFilter('lost'); setDueOnly(false) } },
  ]

  const updateForm = <K extends keyof InquiryInput>(key: K, value: InquiryInput[K]) => setForm((prev) => ({ ...prev, [key]: value }))

  const closeForm = () => setShowForm(false)
  const closeDetail = () => setDetail(null)

  const openAdd = () => { setEditingId(null); setForm(emptyInquiry); setShowForm(true) }
  const openEdit = (inq: Inquiry) => {
    setEditingId(inq.id)
    setForm({
      client_name: inq.client_name, mobile_no: inq.mobile_no, email: inq.email, source: inq.source, source_detail: inq.source_detail, location: inq.location, budget: inq.budget,
      company: inq.company ?? 'llp', gst: inq.gst ?? 'excluded',
      work_categories: inq.work_categories, notes: inq.notes, assigned_ids: inq.assigned_ids ?? [],
      status: inq.status, next_follow_up: inq.next_follow_up,
    })
    setShowForm(true)
  }

  const replaceInList = (inq: Inquiry) => setInquiries((list) => list.map((i) => i.id === inq.id ? { ...inq, activities: undefined } : i))

  const saveInquiry = async (event: React.FormEvent) => {
    event.preventDefault()
    // "Move to quotation" is a second submit button: save the enquiry, then open the quotation
    const toQuotation = (event.nativeEvent as SubmitEvent).submitter?.dataset.quote === '1'
    setSaving(true)
    try {
      const payload = { ...form, next_follow_up: form.next_follow_up || null }
      if (editingId !== null) {
        const { data } = await api.updateInquiry(editingId, payload)
        replaceInList(data)
        if (toQuotation && onMoveToQuotation) { setShowForm(false); onMoveToQuotation(data); return }
      } else {
        const { data } = await api.createInquiry(payload)
        setInquiries((list) => [data, ...list])
      }
      setShowForm(false)
      showSaved('Saved enquiry')
    } catch (e) {
      window.alert((e as Error).message || 'Could not save enquiry')
    } finally {
      setSaving(false)
    }
  }

  const deleteInquiry = async (inq: Inquiry) => {
    if (!window.confirm(`Delete enquiry ${inq.inquiry_no} (${inq.client_name})?`)) return
    try {
      await api.deleteInquiry(inq.id)
      setInquiries((list) => list.filter((i) => i.id !== inq.id))
      if (detail?.id === inq.id) setDetail(null)
    } catch (e) {
      window.alert((e as Error).message || 'Could not delete enquiry')
    }
  }

  const openCall = (inq: Inquiry) => {
    setDetail(inq)
    setCall({ status: inq.status === 'new' ? 'no_answer' : inq.status, remark: '', next_follow_up: null, assigned_ids: inq.assigned_ids ?? [] })
    api.inquiry(inq.id).then(({ data }) => setDetail((cur) => cur?.id === data.id ? data : cur)).catch(() => undefined)
  }

  const saveCall = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!detail) return
    setSaving(true)
    try {
      const { data } = await api.logInquiryCall(detail.id, { ...call, next_follow_up: call.next_follow_up || null })
      setDetail(data)
      replaceInList(data)
      if (data.activities) setHistories((h) => ({ ...h, [data.id]: data.activities ?? [] }))
      setCall((c) => ({ ...c, remark: '', next_follow_up: null }))
    } catch (e) {
      window.alert((e as Error).message || 'Could not save call')
    } finally {
      setSaving(false)
    }
  }

  const filtersActive = search || statusFilter || categoryFilter || sourceFilter || handoverFilter || dueOnly || fromDate || toDate

  // Converted and Not interested sit in their own table below, like Past tenders
  const openList = filtered.filter((i) => !CLOSED_STATUSES.includes(i.status))
  const closedList = filtered.filter((i) => CLOSED_STATUSES.includes(i.status))
  const pickedClosed = CLOSED_STATUSES.includes(statusFilter as InquiryStatus)
  const showOpen = !pickedClosed
  const showClosed = statusFilter !== 'open' && (pickedClosed || (!statusFilter && closedList.length > 0))

  const renderTable = (list: typeof filtered, empty: string) => (
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table inq-table" style={{ minWidth: 1420 }}>
              <thead>
                <tr>
                  <th className="tick-col"><SelectAllBox selection={ticks} /></th><SortHead k="received" label="Enquiry No. / Date" /><SortHead k="client" label="Client Name" /><th>Client Number</th><SortHead k="source" label="Source" center /><th>Location</th><th className="inq-c">Rate / Price / Budget</th><th className="inq-c">Company / GST</th>
                  <SortHead k="category" label="Work Category" center /><th>Notes</th><SortHead k="handover" label="Handover To" /><SortHead k="status" label="Status" center /><SortHead k="follow_up" label="Next Follow-up" center /><th className="inq-c">Actions</th>
                </tr>
              </thead>
              <tbody>
                {list.length === 0 ? (
                  <tr><td colSpan={14} className="empty-state">{empty}</td></tr>
                ) : list.map((inq) => {
                  const due = followUpState(inq)
                  const history = histories[inq.id]
                  return (
                    <Fragment key={inq.id}>
                    <tr className={[due ? `inq-row--${due}` : '', ticks.isTicked(String(inq.id)) ? 'row-ticked' : ''].filter(Boolean).join(' ') || undefined}>
                      <td className="tick-col"><RowBox selection={ticks} rowKey={String(inq.id)} /></td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <button type="button" className="inq-expand" aria-expanded={openHistory === inq.id} title={openHistory === inq.id ? 'Hide follow-up history' : 'Show follow-up history'} onClick={() => toggleHistory(inq.id)}>
                          {openHistory === inq.id ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                        </button>
                        <NoLink title="Open enquiry" onClick={() => openEdit(inq)}>{inq.inquiry_no}</NoLink>
                        <div style={{ fontSize: '0.74rem', color: '#64748b' }}>{formatDate(inq.received_date)}</div>
                      </td>
                      <td style={{ fontWeight: 600, minWidth: 140 }}>{inq.client_name}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>{inq.mobile_no ? <a href={`tel:${inq.mobile_no.replace(/\s+/g, '')}`}>{inq.mobile_no}</a> : '-'}{inq.email ? <a href={`mailto:${inq.email}`} style={{ display: 'block', fontSize: '0.76rem' }}>{inq.email}</a> : null}</td>
                      <td className="inq-c" style={{ maxWidth: 150, whiteSpace: 'normal' }}>{inq.source || <span style={{ color: '#94a3b8' }}>Not recorded</span>}{inq.source_detail ? <div style={{ fontSize: '0.76rem', color: '#64748b' }}>{inq.source_detail}</div> : null}</td>
                      <td style={{ maxWidth: 160, whiteSpace: 'normal' }}>{inq.location || '-'}</td>
                      <td className="inq-c" style={{ color: '#15803d', fontWeight: 700, whiteSpace: 'nowrap' }}>{inq.budget || '-'}</td>
                      <td className="inq-c" style={{ whiteSpace: 'nowrap' }}>
                        <span style={{ fontWeight: 600 }}>{companyShort(inq.company)}</span>
                        <div style={{ fontSize: '0.76rem', color: inq.gst === 'included' ? '#15803d' : '#64748b' }}>{gstShort(inq.gst)}</div>
                      </td>
                      <td className="inq-c" style={{ maxWidth: 220, whiteSpace: 'normal' }}><CategoryChips categories={inq.work_categories} /></td>
                      <td style={{ maxWidth: 240, whiteSpace: 'normal' }}><span style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }} title={inq.notes}>{inq.notes || '-'}</span></td>
                      <td style={{ fontWeight: myId !== null && (inq.assigned_ids ?? []).includes(myId) ? 700 : undefined }}>{inq.assigned_to_name || '-'}</td>
                      <td className="inq-c"><StatusBadge status={inq.status} /></td>
                      <td className="inq-c" style={{ whiteSpace: 'nowrap', fontWeight: due ? 700 : undefined, color: due ? FOLLOW_UP_STYLES[due].color : undefined }}>
                        {CLOSED_STATUSES.includes(inq.status) ? '-' : formatDate(inq.next_follow_up)}
                        {due ? <div style={{ fontSize: '0.72rem' }}>{due === 'overdue' ? 'Overdue' : 'Today'}</div> : null}
                      </td>
                      <td className="inq-c" style={{ whiteSpace: 'nowrap' }}>
                        <button className="icon-button" type="button" title="Log call / view history" onClick={() => openCall(inq)}><PhoneCall size={16} /></button>
                        <HistoryButton type="Inquiry" id={inq.id} title={`Enquiry ${inq.inquiry_no ?? ''} · ${inq.client_name ?? ''}`} />
                        <button className="icon-button" type="button" title="Edit enquiry" onClick={() => openEdit(inq)}><Pencil size={16} /></button>
                        <button className="icon-button" type="button" title="Delete enquiry" onClick={() => void deleteInquiry(inq)}><Trash2 size={16} /></button>
                      </td>
                    </tr>
                    {openHistory === inq.id ? (
                      <tr className="inq-history-row">
                        <td colSpan={14}>
                          {history === undefined ? <span className="inq-history-empty">Loading…</span>
                            : history === 'error' ? <span className="inq-history-empty">Could not load the history.</span>
                            : history.length === 0 ? <span className="inq-history-empty">No calls logged yet.</span>
                            : (
                              <ol className="inq-history">
                                {history.map((a) => (
                                  <li key={a.id}>
                                    <span className="inq-history__when">{formatDateTime(a.created_at)}</span>
                                    <span className="inq-history__who">{a.user_name || '-'}</span>
                                    {a.status ? <StatusBadge status={a.status} /> : null}
                                    <span className="inq-history__remark">{a.remark || <em style={{ color: '#94a3b8' }}>No remark</em>}</span>
                                    {a.next_follow_up ? <span className="inq-history__next">Next: {formatDate(a.next_follow_up)}</span> : null}
                                    {a.assigned_to_name ? <span className="inq-history__next">Handover: {a.assigned_to_name}</span> : null}
                                  </li>
                                ))}
                              </ol>
                            )}
                        </td>
                      </tr>
                    ) : null}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
  )

  return (
    <div>
      <div className="inq-metric-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 12, marginBottom: 16 }}>
        {metricCards.map(({ label, value, tone, onClick, note }) => {
          const toneStyle = tone && value > 0 ? FOLLOW_UP_STYLES[tone] : null
          return (
            <button type="button" key={label} onClick={onClick} className="metric-card" data-urgent={toneStyle ? tone : undefined} style={{ minHeight: 96, padding: '16px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, textAlign: 'left', cursor: 'pointer', background: toneStyle ? toneStyle.background : '#fff', border: `1px solid ${toneStyle ? toneStyle.border : 'rgba(0, 0, 0, 0.08)'}`, borderRadius: 8, boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04), 0 2px 8px rgba(0, 0, 0, 0.03)' }}>
              <span style={{ color: toneStyle ? toneStyle.color : '#737373', fontSize: '0.78rem', lineHeight: 1.3 }}>{label}</span>
              <strong style={{ color: toneStyle ? toneStyle.color : '#171717', fontSize: '1.6rem', lineHeight: 1, fontWeight: 750 }}>{value}{note ? <small style={{ marginLeft: 6, fontSize: '0.72rem', fontWeight: 600, color: '#15803d' }} title="Converted out of all closed enquiries (converted + not interested)">{note}</small> : null}</strong>
            </button>
          )
        })}
      </div>
      <style>{`
        @media (max-width: 1100px) { .inq-metric-grid { grid-template-columns: repeat(4, minmax(0, 1fr)) !important; } }
        @media (max-width: 620px) { .inq-metric-grid { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; } .inq-form-grid { grid-template-columns: 1fr !important; } }
        .inq-row--overdue > td { background: ${FOLLOW_UP_STYLES.overdue.background} !important; }
        .inq-row--today > td { background: ${FOLLOW_UP_STYLES.today.background} !important; }
        .inq-table .inq-c { text-align: center; }
        .inq-sort { all: unset; cursor: pointer; display: inline-flex; align-items: center; gap: 4px; font: inherit; white-space: nowrap; }
        .inq-sort:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; border-radius: 4px; }
        .inq-expand { border: none; background: none; padding: 2px; margin-right: 2px; cursor: pointer; color: #64748b; vertical-align: middle; border-radius: 4px; }
        .inq-expand:hover { background: #f1f5f9; color: #0f172a; }
        .inq-history-row > td { background: #f8fafc !important; padding: 10px 16px 12px 48px !important; }
        .inq-history-empty { color: #94a3b8; font-size: 0.84rem; }
        .inq-history { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
        .inq-history li { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; font-size: 0.82rem; border-left: 2px solid #cbd5e1; padding-left: 10px; }
        .inq-history__when { color: #64748b; white-space: nowrap; min-width: 130px; }
        .inq-history__who { font-weight: 600; white-space: nowrap; }
        .inq-history__remark { color: #1e293b; flex: 1 1 260px; }
        .inq-history__next { color: #475569; white-space: nowrap; font-size: 0.78rem; }
        .inq-status-pill { border: 1px solid rgba(0,0,0,0.12); background: #fff; border-radius: 999px; padding: 6px 12px; font-size: 0.8rem; font-weight: 600; cursor: pointer; }
      `}</style>

      <div className="dd-filters">
        <div className="dd-filters__search">
          <Search size={16} />
          <input className="input" placeholder="Search client, number, location, notes…" aria-label="Search enquiries" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Dropdown filter searchable={false} ariaLabel="Status" value={statusFilter} onChange={setStatusFilter}
          options={[{ value: '', label: 'All statuses' }, { value: 'open', label: 'Open' }, ...INQUIRY_STATUSES.map((x) => ({ value: x.key as string, label: x.label as string }))]} />
        <Dropdown filter ariaLabel="Work category" value={categoryFilter} onChange={setCategoryFilter}
          options={[{ value: '', label: 'All work categories' }, ...WORK_CATEGORIES.map(asOption)]} />
        <Dropdown filter ariaLabel="Source" value={sourceFilter} onChange={setSourceFilter}
          options={[{ value: '', label: 'All sources' }, ...ENQUIRY_SOURCES.map(asOption), { value: 'none', label: 'Not recorded' }]} />
        <Dropdown filter ariaLabel="Handover" value={handoverFilter} onChange={setHandoverFilter}
          options={[{ value: '', label: 'Handover: anyone' }, { value: 'me', label: 'Handed over to me' }, { value: 'none', label: 'Not handed over' }, ...users.map((u) => ({ value: String(u.id), label: u.name }))]} />
        <DateRangeFilter start={fromDate} end={toDate} onApply={(a, b) => { setFromDate(a); setToDate(b) }} onClear={() => { setFromDate(''); setToDate('') }} />
        <button type="button" className={`input dd-box dd-toggle${dueOnly ? ' dd-box--set' : ''}`} aria-pressed={dueOnly} onClick={() => setDueOnly((d) => !d)}><CalendarClock size={16} /> Follow-ups due</button>
        {filtersActive ? <button type="button" className="ghost-button" onClick={() => { setSearch(''); setStatusFilter(''); setCategoryFilter(''); setSourceFilter(''); setHandoverFilter(''); setDueOnly(false); setFromDate(''); setToDate('') }}>Clear</button> : null}
      </div>

      <section className="surface">
        <div className="surface-heading">
          <div><p className="section-label">Enquiry</p><h2>Open enquiries ({openList.length})</h2></div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <ExportMenu className="btn btn-outline" title="Enquiries" filename="enquiries" rows={filtered} rowKey={(i) => String(i.id)} selection={ticks}
              columns={[
                { label: 'Enquiry No.', value: (i) => i.inquiry_no }, { label: 'Received', value: (i) => formatDate(i.received_date) },
                { label: 'Client Name', value: (i) => i.client_name }, { label: 'Mobile', value: (i) => i.mobile_no }, { label: 'Email', value: (i) => i.email },
                { label: 'Source', value: (i) => [i.source, i.source_detail].filter(Boolean).join(' - ') }, { label: 'Location', value: (i) => i.location },
                { label: 'Rate / Price / Budget', value: (i) => i.budget }, { label: 'Work Category', value: (i) => i.work_categories.join(', ') },
                { label: 'Notes', value: (i) => i.notes }, { label: 'Handover To', value: (i) => i.assigned_to_name },
                { label: 'Status', value: (i) => INQUIRY_STATUSES.find((x) => x.key === i.status)?.label ?? i.status },
                { label: 'Next Follow-up', value: (i) => (CLOSED_STATUSES.includes(i.status) ? '' : formatDate(i.next_follow_up)) },
              ]} />
            <button type="button" className="btn btn-primary" onClick={openAdd}><Plus size={16} /> Add enquiry</button>
          </div>
        </div>

        {error ? <p style={{ color: '#b91c1c', margin: '0 0 12px' }}>{error} <button type="button" className="ghost-button" onClick={() => { setLoading(true); void reload() }}>Retry</button></p> : null}

        {showOpen ? renderTable(openList, loading ? 'Loading enquiries…' : inquiries.length === 0 ? 'No enquiries yet. Add the first enquiry.' : 'No open enquiries match your filters.') : null}
      </section>

      {showClosed ? (
        <section className="surface" style={{ marginTop: 16 }}>
          <div className="surface-heading">
            <div><p className="section-label">Enquiry</p><h2>Closed enquiries · Converted / Not interested ({closedList.length})</h2></div>
          </div>
          {renderTable(closedList, 'No converted or not interested enquiries match your filters.')}
        </section>
      ) : null}

      {showForm ? (
        <Modal
          title={editingId !== null ? 'Edit enquiry' : 'Add enquiry'}
          subtitle={`Enquiry${editingId !== null ? ` · ${inquiries.find((i) => i.id === editingId)?.inquiry_no ?? ''}` : ''}`}
          onClose={closeForm}
          size={760}
          onSubmit={saveInquiry}
          footer={
            <>
              <div className="ui-modal__footer-left"><button type="button" className="btn btn-outline" onClick={closeForm} disabled={saving}>Cancel</button></div>
              {editingId !== null && onMoveToQuotation ? <button type="submit" data-quote="1" className="btn btn-outline" disabled={saving}><FileText size={16} /> Move to quotation</button> : null}
              <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving…' : editingId !== null ? 'Update enquiry' : 'Save enquiry'}</button>
            </>
          }
        >
            <div className="inq-form-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <label><span>Client Name<Req /></span><input className="input" required value={form.client_name} onChange={(e) => updateForm('client_name', e.target.value)} /></label>
              <label>Client Number<input className="input" type="tel" inputMode="numeric" value={form.mobile_no} onChange={(e) => updateForm('mobile_no', e.target.value.replace(/\D/g, ''))} placeholder="Mobile number (digits only)" /></label>
              <label>Client Email<input className="input" type="email" value={form.email} onChange={(e) => updateForm('email', e.target.value.trim())} placeholder="name@company.com" /></label>
              <label><span>Source{editingId === null ? <Req /> : null}</span>
                <Dropdown ariaLabel="Source" required={editingId === null} value={form.source} placeholder={editingId === null ? 'How did they reach us?' : 'Not recorded'} options={ENQUIRY_SOURCES.map(asOption)}
                  onChange={(source) => setForm((f) => ({ ...f, source, source_detail: SOURCE_DETAIL[source] ? f.source_detail : '' }))} />
              </label>
              {SOURCE_DETAIL[form.source] ? <label>{SOURCE_DETAIL[form.source]}<input className="input" maxLength={200} value={form.source_detail} onChange={(e) => updateForm('source_detail', e.target.value)} /></label> : null}
              <label>Location<input className="input" value={form.location} onChange={(e) => updateForm('location', e.target.value)} /></label>
              <label>Rate / Price / Budget<input className="input" value={form.budget} onChange={(e) => updateForm('budget', e.target.value)} placeholder="e.g. ₹25,000" /></label>
              <label>Company
                <Dropdown ariaLabel="Company" value={form.company} options={INQUIRY_COMPANIES.map(({ value, label }) => ({ value, label }))}
                  onChange={(company) => updateForm('company', company as InquiryCompany)} />
              </label>
              <label>GST
                <Dropdown ariaLabel="GST" value={form.gst} options={INQUIRY_GST.map(({ value, label }) => ({ value, label }))}
                  onChange={(gst) => updateForm('gst', gst as InquiryGst)} />
              </label>
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={{ display: 'block', marginBottom: 4 }}>Work Category</label>
                <MultiDropdown chips ariaLabel="Work category" placeholder="Select work categories" options={WORK_CATEGORIES.map((c) => ({ value: c }))} isChosen={(c) => form.work_categories.includes(c)}
                  onToggle={(c) => updateForm('work_categories', form.work_categories.includes(c) ? form.work_categories.filter((x) => x !== c) : [...form.work_categories, c])}
                  onClear={() => updateForm('work_categories', [])} />
              </div>
              <label>Handover To<UserMultiSelect users={users} value={form.assigned_ids} onChange={(ids) => updateForm('assigned_ids', ids)} blocked={blocked} canOverride={canOverride} /></label>
              <label>Status
                <Dropdown ariaLabel="Status" value={form.status} onChange={(v) => updateForm('status', v as InquiryStatus)} options={INQUIRY_STATUSES.map((x) => ({ value: x.key, label: x.label }))} />
              </label>
              <label>Next Follow-up Date<input className="input" type="date" value={form.next_follow_up ?? ''} onChange={(e) => updateForm('next_follow_up', e.target.value || null)} /></label>
              <label style={{ gridColumn: '1 / -1' }}>Notes<textarea className="input" rows={3} value={form.notes} onChange={(e) => updateForm('notes', e.target.value)} style={{ resize: 'vertical' }} /></label>
            </div>
        </Modal>
      ) : null}

      {detail ? (
        <Modal
          title={detail.client_name}
          subtitle={`${detail.inquiry_no} · ${formatDate(detail.received_date)}`}
          onClose={closeDetail}
          size={720}
          onSubmit={saveCall}
          saving={saving}
          saveLabel="Save call"
        >

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, marginBottom: 16, fontSize: '0.85rem' }}>
              <div><div style={{ color: '#64748b', fontSize: '0.72rem', textTransform: 'uppercase', fontWeight: 600 }}>Number</div>{detail.mobile_no ? <a href={`tel:${detail.mobile_no.replace(/\s+/g, '')}`} style={{ fontWeight: 700 }}>{detail.mobile_no}</a> : '-'}</div>
              {detail.email ? <div><div style={{ color: '#64748b', fontSize: '0.72rem', textTransform: 'uppercase', fontWeight: 600 }}>Email</div><a href={`mailto:${detail.email}`} style={{ overflowWrap: 'anywhere' }}>{detail.email}</a></div> : null}
              <div><div style={{ color: '#64748b', fontSize: '0.72rem', textTransform: 'uppercase', fontWeight: 600 }}>Source</div>{detail.source ? `${detail.source}${detail.source_detail ? ` (${detail.source_detail})` : ''}` : 'Not recorded'}</div>
              <div><div style={{ color: '#64748b', fontSize: '0.72rem', textTransform: 'uppercase', fontWeight: 600 }}>Location</div>{detail.location || '-'}</div>
              <div><div style={{ color: '#64748b', fontSize: '0.72rem', textTransform: 'uppercase', fontWeight: 600 }}>Budget</div>{detail.budget || '-'}</div>
              <div><div style={{ color: '#64748b', fontSize: '0.72rem', textTransform: 'uppercase', fontWeight: 600 }}>Company / GST</div>{companyShort(detail.company)} · {gstShort(detail.gst)}</div>
              <div><div style={{ color: '#64748b', fontSize: '0.72rem', textTransform: 'uppercase', fontWeight: 600 }}>Status</div><StatusBadge status={detail.status} /></div>
              <div style={{ gridColumn: '1 / -1' }}><div style={{ color: '#64748b', fontSize: '0.72rem', textTransform: 'uppercase', fontWeight: 600, marginBottom: 4 }}>Work Category</div><CategoryChips categories={detail.work_categories} /></div>
              {detail.notes ? <div style={{ gridColumn: '1 / -1' }}><div style={{ color: '#64748b', fontSize: '0.72rem', textTransform: 'uppercase', fontWeight: 600 }}>Notes</div><p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{detail.notes}</p></div> : null}
            </div>

            <div style={{ border: '1px solid rgba(0,0,0,0.08)', borderRadius: 8, padding: 14, background: '#f8fafc' }}>
              <strong style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10 }}><PhoneCall size={16} /> Log a call / update status</strong>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
                {INQUIRY_STATUSES.filter((s) => s.key !== 'new').map((s) => {
                  const active = call.status === s.key
                  return (
                    <button type="button" key={s.key} className="inq-status-pill" onClick={() => setCall((c) => ({ ...c, status: s.key }))} style={active ? { background: s.background, color: s.color, borderColor: s.color } : undefined}>{s.label}</button>
                  )
                })}
              </div>
              <div className="inq-form-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <label>Next Follow-up Date<input className="input" type="date" value={call.next_follow_up ?? ''} disabled={CLOSED_STATUSES.includes(call.status)} onChange={(e) => setCall((c) => ({ ...c, next_follow_up: e.target.value || null }))} /></label>
                <label>Handover To<UserMultiSelect users={users} value={call.assigned_ids} onChange={(ids) => setCall((c) => ({ ...c, assigned_ids: ids }))} blocked={blocked} canOverride={canOverride} /></label>
                <label style={{ gridColumn: '1 / -1' }}>Remark<textarea className="input" rows={2} value={call.remark} onChange={(e) => setCall((c) => ({ ...c, remark: e.target.value }))} placeholder="What did the client say?" style={{ resize: 'vertical' }} /></label>
              </div>
            </div>

            <h3 style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.95rem', margin: '18px 0 8px' }}><History size={16} /> Call history</h3>
            {!detail.activities ? <p style={{ color: '#94a3b8', fontSize: '0.85rem' }}>Loading…</p> : detail.activities.length === 0 ? <p style={{ color: '#94a3b8', fontSize: '0.85rem' }}>No calls logged yet.</p> : (
              <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                {detail.activities.map((a) => (
                  <li key={a.id} style={{ borderLeft: '2px solid #e2e8f0', padding: '0 0 14px 14px', position: 'relative' }}>
                    <span style={{ position: 'absolute', left: -6, top: 4, width: 10, height: 10, borderRadius: 999, background: a.status ? statusInfo(a.status).color : '#94a3b8' }} />
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, fontSize: '0.8rem', color: '#64748b' }}>
                      <span>{formatDateTime(a.created_at)}</span>
                      <span>· {a.user_name ?? 'Unknown user'}</span>
                      {a.status ? <StatusBadge status={a.status} /> : null}
                    </div>
                    {a.remark ? <p style={{ margin: '4px 0 0', whiteSpace: 'pre-wrap', fontSize: '0.88rem' }}>{a.remark}</p> : null}
                    {a.assigned_to_name ? <p style={{ margin: '4px 0 0', fontSize: '0.8rem', color: '#334155' }}>Handed over to <strong>{a.assigned_to_name}</strong></p> : null}
                    {a.next_follow_up ? <p style={{ margin: '4px 0 0', fontSize: '0.8rem', color: '#334155' }}>Next follow-up: <strong>{formatDate(a.next_follow_up)}</strong></p> : null}
                  </li>
                ))}
              </ol>
            )}
        </Modal>
      ) : null}
    </div>
  )
}
