import { useEffect, useMemo, useRef, useState } from 'react'
import { useFormDraft } from '../components/FormDraft'
import { Plus, Search, Trash2, ExternalLink, Pencil, CalendarDays, CheckSquare, Sparkles, ChevronLeft, ChevronRight, Check, LayoutGrid, Table2, FileText, Eye } from 'lucide-react'
import {
  type Tender, type TenderInput, DATE_FIELDS, URGENCY_STYLES,
  fetchTenders, nextSrNo, daysLeft, tenderUrgency, formatDate, formatTime, formatClosing, isClosed, bidAmount, formatRupees, parseAmount, expandAmounts,
} from '../lib/tenders'
import { api } from '../lib/api'
import { Req } from '../components/ui'
import { Modal } from '../components/Modal'
import { TenderPdfPicker, TenderSummaryBody, TenderSummaryModal, TenderSummaryView } from '../components/TenderSummaryModal'
import { tenderAnalysesApi, useTenderAnalyses, type TenderAnalysisResult } from '../lib/tenderAnalyses'
import { Select } from '../components/Select'
import { HistoryButton } from '../components/History'
import { showSaved } from '../lib/toast'
import { NoLink } from '../components/NoLink'
import { nodeText } from '../lib/nodeText'
import { TimeWheel } from '../components/TimeWheel'
import { ExportMenu, RowBox, SelectAllBox } from '../components/ExportMenu'
import { useRowSelection } from '../lib/useRowSelection'

type TenderField = keyof TenderInput
type ColumnKey = TenderField | 'daysLeft' | 'dates' | 'contact'

const emptyTender: TenderInput = {
  tenderId: '', title: '', department: '', contactName: '', contactDesignation: '', contactPhone: '', portal: '', location: '', value: '', bidValue: '', bidType: 'amount', emd: '-', emdDeposited: '', emdMode: '', fee: '-',
  openDate: '', preBidDate: '', queryDate: '', closingDate: '', closingTime: '', openingDate: '', eligibility: 'Pending', eligible: '',
  decision: 'Under Review', submissionStatus: 'Not Started', monitoring: '', responsible: '', requirements: '',
  tenderLink: '', driveLink: '', remarks: '',
}

// Table column order
const tableColumns: Array<[ColumnKey, string]> = [
  ['tenderId', 'Tender ID / Bid No.'], ['title', 'Tender Title / Work Description'],
  ['department', 'Department / Client'], ['contact', 'Contact Person'], ['location', 'Location'], ['daysLeft', 'Days Left'],
  ['value', 'Tender Value'], ['bidValue', 'Our Bid Value'], ['emd', 'EMD'], ['emdDeposited', 'EMD Deposited'], ['fee', 'Tender Fee'],
  ['eligibility', 'Eligibility Checked?'], ['decision', 'Decision'],
  ['tenderLink', 'Tender Link'], ['driveLink', 'Tender Document Drive Link'],
  ['dates', 'Dates'], ['responsible', 'Responsible Person'],
  ['requirements', 'Documents / Requirements'], ['portal', 'Portal'], ['remarks', 'Remarks / Next Action'],
]

const TITLE_PREVIEW_CHARS = 120
/** Tenders with these statuses move straight to the Closed tenders table (and so does any tender past its closing date). */
const PAST_STATUSES = ['Won', 'Lost', 'Not Participated']

const STATUS_BADGE: Record<string, { background: string; color: string }> = {
  'Not Started': { background: '#f1f5f9', color: '#475569' },
  'In Progress': { background: '#dbeafe', color: '#1d4ed8' },
  Submitted: { background: '#ede9fe', color: '#6d28d9' },
  Won: { background: '#dcfce7', color: '#15803d' },
  Lost: { background: '#fee2e2', color: '#b91c1c' },
  'Not Participated': { background: '#e2e8f0', color: '#334155' },
}

/** Closed: Won / Lost / Not Participated, or its closing date is over (whatever the status) */
const isPast = (t: Tender) => PAST_STATUSES.includes(t.submissionStatus) || isClosed(t)

/** Closed tenders: their result, or until one is set "No result yet" (submitted) / "Not submitted" */
function ResultBadge({ tender }: { tender: Tender }) {
  if (PAST_STATUSES.includes(tender.submissionStatus)) return <StatusBadge status={tender.submissionStatus} />
  const submitted = tender.submissionStatus === 'Submitted'
  const style = submitted ? { background: '#fef3c7', color: '#b45309' } : { background: '#f1f5f9', color: '#475569' }
  return <span style={{ ...style, display: 'inline-block', padding: '3px 10px', borderRadius: 999, fontSize: '0.75rem', fontWeight: 700, whiteSpace: 'nowrap' }}>{submitted ? 'No result yet' : 'Not submitted'}</span>
}

/** The words of the status line: a closed tender's result, otherwise its submission status */
function stateText(t: Tender, closed: boolean): string {
  if (!closed || PAST_STATUSES.includes(t.submissionStatus)) return t.submissionStatus || 'Not Started'
  return t.submissionStatus === 'Submitted' ? 'Submitted · no result yet' : 'Not submitted'
}
function stateTone(t: Tender, closed: boolean): string {
  if (closed && !PAST_STATUSES.includes(t.submissionStatus)) return t.submissionStatus === 'Submitted' ? 'amber' : 'grey'
  return STATUS_TONE[t.submissionStatus] || 'grey'
}

function StatusBadge({ status }: { status: string }) {
  const style = STATUS_BADGE[status] ?? STATUS_BADGE['Not Started']
  return <span style={{ ...style, display: 'inline-block', padding: '3px 10px', borderRadius: 999, fontSize: '0.75rem', fontWeight: 700, whiteSpace: 'nowrap' }}>{status || 'Not Started'}</span>
}

/** "gem.gov.in" or "www.x.com" -> "https://gem.gov.in": without it the browser opens it as a page of this site */
function fullUrl(value: string): string {
  const v = (value || '').trim()
  if (!v || v === '-') return ''
  return /^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v.replace(/^\/+/, '')}`
}

/** Columns whose heading and values sit in the middle */
const CENTERED: ColumnKey[] = ['responsible', 'tenderLink', 'driveLink', 'emd', 'fee', 'daysLeft', 'eligibility', 'decision', 'portal']

/** Portals known by name; anything that looks like a web address opens as it is */
const PORTAL_URLS: Record<string, string> = {
  gem: 'https://gem.gov.in', cppp: 'https://eprocure.gov.in', eprocure: 'https://eprocure.gov.in', ireps: 'https://www.ireps.gov.in',
}
function portalUrl(value: string): string {
  const v = (value || '').trim()
  if (!v || v === '-') return ''
  const known = PORTAL_URLS[v.toLowerCase().replace(/[^a-z]/g, '')]
  if (known) return known
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(v) || /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(v) ? fullUrl(v) : ''
}

function cellStyle(key: ColumnKey): React.CSSProperties {
  if (key === 'tenderLink' || key === 'driveLink') return { textAlign: 'center', whiteSpace: 'nowrap' }
  if (key === 'dates') return { whiteSpace: 'nowrap', minWidth: 150 }
  if (key === 'tenderId') return { whiteSpace: 'nowrap', paddingRight: 24 }
  if (key === 'title') return { maxWidth: 280, minWidth: 240, whiteSpace: 'normal', paddingLeft: 16 }
  return { maxWidth: key === 'requirements' || key === 'remarks' ? 280 : 160, whiteSpace: 'normal', textAlign: CENTERED.includes(key) ? 'center' : undefined }
}

function withRs(value: string) {
  const trimmed = (value || '').trim()
  if (!trimmed || trimmed === '-') return '-'
  // A plain amount ("17.90 Lakh", "1.2 Cr", "1000000", "Rs. 10,000/-") in full with commas: Rs. 17,90,000
  if (isPlainAmount(trimmed)) {
    const amount = parseAmount(trimmed)
    if (amount !== null) return formatRupees(amount)
  }
  // Free text: any lakh / crore figure in it in full too
  const text = expandAmounts(trimmed)
  return /^(rs\.?|₹)/i.test(text) ? text : `Rs. ${text}`
}

/** Closing on a card: "22 Dec, 6:00 PM" (the year only when it is not this year) */
function cardClosing(date: string, time?: string | null): string {
  const d = new Date(`${date.slice(0, 10)}T00:00:00`)
  if (Number.isNaN(d.getTime())) return date
  const day = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) })
  return time ? `${day}, ${formatTime(time)}` : day
}

/** Only a number, maybe with Rs / ₹, lakh / crore and "/-" or "only"; not text like "2% of the project cost" */
function isPlainAmount(text: string) {
  const rest = text.toLowerCase()
    .replace(/^(rs\.?|inr|₹)\s*/, '')
    .replace(/[\d,]+(\.\d+)?/, '')
    .replace(/\b(lakhs?|lacs?|l|crores?|crs?)\b\.?/, '')
    .replace(/\/-|\bonly\b|\./g, '')
    .trim()
  return rest === '' && /\d/.test(text)
}

/** The form, one step at a time; `wide` fields take the whole row */
const FORM_STEPS: Array<{ label: string; fields: Array<[TenderField, string]>; wide?: TenderField[] }> = [
  {
    label: 'Basic',
    fields: [['tenderId', 'Tender ID / Bid No.'], ['department', 'Department / Client'], ['title', 'Tender Title / Work Description'],
      ['portal', 'Portal'], ['location', 'Location'], ['tenderLink', 'Tender Link'], ['driveLink', 'Tender Document Drive Link']],
    wide: ['title'],
  },
  {
    label: 'Contact & money',
    fields: [['contactName', 'Contact Person (tender side)'], ['contactDesignation', 'Contact Designation'], ['contactPhone', 'Contact Number'],
      ['value', 'Tender Value (₹)'], ['bidValue', 'Our Bid Value'], ['emd', 'EMD (₹)'], ['emdDeposited', 'EMD Deposited?'], ['fee', 'Tender Fee (₹)']],
  },
  {
    label: 'Dates',
    fields: [['closingDate', 'Bid Submission Closing Date & Time'], ...(DATE_FIELDS.filter(([key]) => key !== 'closingDate') as Array<[TenderField, string]>)],
    wide: ['closingDate'],
  },
  {
    label: 'Our work',
    fields: [['responsible', 'Responsible People'], ['eligibility', 'Eligibility Checked?'], ['decision', 'Decision'], ['submissionStatus', 'Submission Status'],
      ['monitoring', 'Monitoring'], ['requirements', 'Documents / Requirements'], ['remarks', 'Remarks / Next Action']],
    wide: ['responsible', 'requirements', 'remarks'],
  },
]

/** Ticked as responsible on a new tender (by first name); more can be ticked, these can be unticked */
const DEFAULT_RESPONSIBLE = ['pawan', 'rohit']
const firstName = (name: string) => name.trim().split(/\s+/)[0].toLowerCase()
const joinNames = (names: string[]) => names.join(', ')
/** Closing date still to come, not yet submitted (the "Open / upcoming" card) */
const isUpcoming = (t: Tender) => Boolean(t.closingDate) && !isClosed(t) && t.submissionStatus !== 'Submitted'

const splitNames = (value: string) => Array.from(new Set((value || '').split(',').map((n) => n.trim()).filter(Boolean)))

/** The cards above the list filter it: these four by what the card counts (the others set the status filter) */
type CardFilter = '' | 'open' | 'yellow' | 'red' | 'review'

type SortKey = 'closing' | 'department' | 'value' | 'newest' | 'oldest'
const SORTS: Array<[SortKey, string]> = [
  ['closing', 'Closing soonest'], ['department', 'Department A–Z'], ['value', 'Highest value'],
  ['newest', 'Newest added'], ['oldest', 'Oldest added'],
]
const SORT_STORE = 'tender_sort'

function sortTenders(list: Tender[], by: SortKey): Tender[] {
  const copy = [...list]
  if (by === 'newest') return copy.sort((a, b) => b.id - a.id)
  if (by === 'oldest') return copy.sort((a, b) => a.id - b.id)
  if (by === 'department') return copy.sort((a, b) => (a.department || '~').localeCompare(b.department || '~', undefined, { sensitivity: 'base' }) || (daysLeft(a.closingDate) ?? 9e9) - (daysLeft(b.closingDate) ?? 9e9))
  if (by === 'value') return copy.sort((a, b) => (parseAmount(b.value || '') ?? -1) - (parseAmount(a.value || '') ?? -1))
  // Closing: still to come, soonest first; then the ones already closed, latest first; then those without a date
  const rank = (t: Tender) => {
    const days = daysLeft(t.closingDate)
    if (days === null) return [2, 0]
    return isClosed(t) ? [1, -days] : [0, days]
  }
  return copy.sort((a, b) => {
    const [ga, va] = rank(a)
    const [gb, vb] = rank(b)
    return ga - gb || va - vb || (a.closingTime || '').localeCompare(b.closingTime || '')
  })
}

/** The wide table with every column (default) or cards, one per tender; kept on this device */
type ViewMode = 'cards' | 'table'
// New name: everyone starts on the table again (the cards were the default for a while)
const VIEW_STORE = 'tender_view_v2'

/** "3 days left", "Today", "Closed", "No date" */
function daysText(t: Tender): string {
  const days = daysLeft(t.closingDate)
  if (days === null) return 'No date'
  if (isClosed(t)) return days < 0 ? `Closed ${Math.abs(days)}d ago` : 'Closed today'
  if (days === 0) return 'Today'
  return `${days} day${days === 1 ? '' : 's'} left`
}

/** Active tenders by how soon they close: red, yellow, later, submitted (waiting), no date */
type Group = 'red' | 'yellow' | 'later' | 'submitted' | 'nodate'
const GROUPS: Array<[Group, string]> = [
  ['red', 'Closing in ≤ 4 days'], ['yellow', 'Closing in 5–7 days'], ['later', 'Closing later'],
  ['submitted', 'Submitted · waiting for closing'], ['nodate', 'No closing date'],
]
function groupOf(t: Tender): Group {
  const urgency = tenderUrgency(t)
  if (urgency) return urgency
  if (t.submissionStatus === 'Submitted') return 'submitted'
  return t.closingDate ? 'later' : 'nodate'
}

/** Only watched: no closing reminders and no daily task */
const isWatched = (t: Pick<Tender, 'monitoring'>) => t.monitoring === 'Yes'
function MonitorChip() {
  return <span className="tm-chip" title="Monitoring: no reminders or tasks"><Eye size={12} /> Monitoring</span>
}

const STATUS_TONE: Record<string, string> = { 'Not Started': '', 'In Progress': 'blue', Submitted: 'violet', Won: 'green', Lost: 'red', 'Not Participated': '' }

export function TenderPage() {
  const [tenders, setTenders] = useState<Tender[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [card, setCard] = useState<CardFilter>('')
  const [sortBy, setSortBy] = useState<SortKey>(() => (localStorage.getItem(SORT_STORE) as SortKey | null) ?? 'closing')
  useEffect(() => { localStorage.setItem(SORT_STORE, sortBy) }, [sortBy])
  const [step, setStep] = useState(0)
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState(emptyTender)
  const [datesFor, setDatesFor] = useState<Tender | null>(null)
  const [titleFor, setTitleFor] = useState<Tender | null>(null)
  const [summaryFor, setSummaryFor] = useState<Tender | null>(null)
  const [view, setView] = useState<ViewMode>(() => (localStorage.getItem(VIEW_STORE) as ViewMode | null) === 'cards' ? 'cards' : 'table')
  useEffect(() => { localStorage.setItem(VIEW_STORE, view) }, [view])
  /** The tender open in the one-page view (taken from the list, so it shows every change) */
  const [viewId, setViewId] = useState<number | null>(null)
  const [viewTab, setViewTab] = useState<'details' | 'documents' | 'summary'>('details')
  const openView = (id: number) => { setViewTab('details'); setViewId(id) }
  const viewing = viewId === null ? null : tenders.find((t) => t.id === viewId) ?? null
  /** The summary window shows only the documents checklist (opened from the documents chip) */
  const [docsOnly, setDocsOnly] = useState(false)
  const { analyses, start, refresh: refreshAnalyses, openId, openHandled } = useTenderAnalyses()
  const [showAnalyse, setShowAnalyse] = useState(false)
  // Phone: once the Analyse button is scrolled away, a round one floats left of "Add tender"
  const analyseRef = useRef<HTMLButtonElement>(null)
  const [floatAnalyse, setFloatAnalyse] = useState<number | null>(null)
  useEffect(() => {
    const el = analyseRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => {
      const gone = !entry.isIntersecting && entry.boundingClientRect.top < 0 && el.offsetParent !== null
      const fab = document.querySelector<HTMLElement>('.m-fab')
      setFloatAnalyse(gone ? 16 + (fab?.offsetWidth ?? 140) + 10 : null)
    })
    observer.observe(el)
    return () => observer.disconnect()
  })
  /** The analysed PDF the form is filled from */
  const [review, setReview] = useState<TenderAnalysisResult | null>(null)
  // What is typed is kept on this device until it is saved (closing the app or Back keeps it)
  const draft = useFormDraft(showForm && `tender:${editingId ?? (review ? `analysed-${review.id}` : 'new')}`, form, setForm)
  const [showReviewSummary, setShowReviewSummary] = useState(false)

  const reload = () => fetchTenders()
    .then((list) => { setTenders(list); setError('') })
    .catch((e: Error) => setError(e.message || 'Could not load tenders'))
    .finally(() => setLoading(false))

  useEffect(() => { void reload() }, [])

  // A summary that was made in the background is on the tender now
  const finished = analyses.filter((a) => a.status === 'done' && a.tenderId !== null).map((a) => a.id).join(',')
  useEffect(() => { if (finished) void reload() }, [finished])

  const [userNames, setUserNames] = useState<string[]>([])
  useEffect(() => {
    api.assignableUsers().then(({ data }) => setUserNames(data.map((u) => u.name))).catch(() => setUserNames([]))
  }, [])
  const defaultResponsible = () => joinNames(userNames.filter((name) => DEFAULT_RESPONSIBLE.includes(firstName(name))))

  // "Check & save" / "Open summary" of the floating box or the notification
  useEffect(() => {
    if (openId === null || loading) return
    openHandled()
    tenderAnalysesApi.get(openId).then((result) => {
      if (result.tenderId !== null) {
        const tender = tenders.find((t) => t.id === result.tenderId)
        if (tender) setSummaryFor(tender)
        else window.alert('This tender is no longer in the list.')
      } else if (result.status === 'done') {
        const known = Object.fromEntries(Object.entries(result.fields).filter(([key, value]) => key in emptyTender && value)) as Partial<TenderInput>
        setEditingId(null)
        setForm({ ...emptyTender, responsible: defaultResponsible(), ...known })
        setStep(0)
        setReview(result)
        setShowReviewSummary(false)
        setShowForm(true)
      } else if (result.status === 'failed') {
        window.alert(result.error || 'The PDF could not be analysed.')
      }
    }).catch((e: Error) => window.alert(e.message || 'Could not open the analysis'))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId, loading])


  const deleteTender = async (tender: Tender) => {
    if (!window.confirm(`Delete tender ${tender.srNo} (${tender.tenderId})?`)) return
    try {
      await api.deleteTender(tender.id)
      setTenders((list) => list.filter((item) => item.id !== tender.id))
    } catch (e) {
      window.alert((e as Error).message || 'Could not delete tender')
    }
  }
  const searched = useMemo(() => tenders.filter((tender) => {
    const text = `${tender.srNo} ${tender.tenderId} ${tender.title} ${tender.department} ${tender.portal} ${tender.contactName} ${tender.contactPhone}`.toLowerCase()
    return !search || text.includes(search.toLowerCase())
  }), [tenders, search])
  // Status filter: '' = everything, '__active' / '__past' = one whole table, otherwise one exact status
  const showActive = !status || status === '__active' || (!PAST_STATUSES.includes(status) && status !== '__past')
  // An exact status (Submitted…) can be in either table: closed ones are among the closed tenders
  const showPast = !status || status !== '__active'
  const { activeTenders, pastTenders, shownTenders } = useMemo(() => {
    const sorted = sortTenders(searched, sortBy)
    const byCard = (t: Tender) => !card
      || (card === 'open' && isUpcoming(t))
      || ((card === 'yellow' || card === 'red') && tenderUrgency(t) === card)
      || (card === 'review' && t.decision === 'Under Review')
    const matches = (t: Tender) => byCard(t) && (!status || status === '__active' || status === '__past' || t.submissionStatus === status)
    const rank = (t: Tender) => ({ red: 0, yellow: 1 } as Record<string, number>)[tenderUrgency(t) ?? ''] ?? 2
    // A stable sort keeps the chosen order inside each colour
    const active = sorted.filter((t) => !isPast(t) && matches(t)).sort((a, b) => rank(a) - rank(b))
    const past = sorted.filter((t) => isPast(t) && matches(t))
    return {
      // Red (4 days or less) first, then yellow (5–7 days), then the rest; the chosen sort within each
      activeTenders: active,

      pastTenders: past,
      shownTenders: [...(showActive ? active : []), ...(showPast ? past : [])],
    }
  }, [searched, sortBy, card, status, showActive, showPast])
  // Tick rows to export only those
  const ticks = useRowSelection(useMemo(() => shownTenders.map((t) => String(t.id)), [shownTenders]))
  const upcoming = tenders.filter(isUpcoming).length
  const yellowCount = tenders.filter((t) => tenderUrgency(t) === 'yellow').length
  const redCount = tenders.filter((t) => tenderUrgency(t) === 'red').length

  const update = (key: TenderField, value: string) => setForm((previous) => ({ ...previous, [key]: value }))
  /** Monitoring on / off straight from the card, row or view: on = no reminders or tasks (open tender tasks close) */
  const [monBusy, setMonBusy] = useState<number | null>(null)
  const toggleMonitoring = async (tender: Tender) => {
    const { id, srNo: _srNo, hasSummary: _hasSummary, docsTotal: _docsTotal, docsDone: _docsDone, ...values } = tender
    const next = isWatched(tender) ? '' : 'Yes'
    setMonBusy(id)
    try {
      const { data } = await api.updateTender(id, { ...emptyTender, ...values, monitoring: next })
      setTenders((list) => list.map((t) => t.id === data.id ? data : t))
      showSaved(next ? 'Monitoring: no reminders or tasks for this tender' : 'Monitoring off: reminders and tasks are back')
    } catch (e) {
      window.alert((e as Error).message || 'Could not change Monitoring')
    } finally {
      setMonBusy(null)
    }
  }
  const openAddForm = () => {
    setEditingId(null)
    setReview(null)
    setForm({ ...emptyTender, responsible: defaultResponsible() })
    setStep(0)
    setShowForm(true)
  }

  const openEditForm = (tender: Tender) => {
    const { id, srNo: _srNo, hasSummary: _hasSummary, docsTotal: _docsTotal, docsDone: _docsDone, ...values } = tender
    setEditingId(id)
    setReview(null)
    setForm({ ...emptyTender, ...values })
    setStep(0)
    setShowForm(true)
  }

  const saveTender = async (event: React.FormEvent) => {
    event.preventDefault()
    // The required fields are on the first step, which may not be the one open
    if (!form.tenderId.trim() || !form.title.trim()) {
      setStep(0)
      window.alert('Fill in the Tender ID and the Tender Title first.')
      return
    }
    // A new tender needs its closing date (on the Dates step); old ones without it still save
    if (editingId === null && !form.closingDate) {
      setStep(FORM_STEPS.findIndex((s) => s.fields.some(([key]) => key === 'closingDate')))
      window.alert('Fill in the Bid Submission Closing Date.')
      return
    }
    // A new tender needs at least one responsible person; old ones without one still save
    if (editingId === null && !splitNames(form.responsible).length) {
      setStep(FORM_STEPS.findIndex((s) => s.fields.some(([key]) => key === 'responsible')))
      window.alert('Tick at least one Responsible Person.')
      return
    }
    setSaving(true)
    try {
      if (editingId !== null) {
        const { data } = await api.updateTender(editingId, form)
        setTenders((list) => list.map((tender) => tender.id === data.id ? data : tender))
      } else {
        const { data } = await api.createTender(review ? { ...form, analysisId: review.id } : form)
        setTenders((list) => [...list, data])
        if (review) void refreshAnalyses()
      }
      draft.clear()
      setForm(emptyTender)
      setEditingId(null)
      setReview(null)
      setShowForm(false)
      showSaved('Saved tender')
    } catch (e) {
      window.alert((e as Error).message || 'Could not save tender')
    } finally {
      setSaving(false)
    }
  }

  // Adding a tender whose Tender ID is already in the list
  const plainId = (id: string) => id.toLowerCase().replace(/[^a-z0-9]/g, '')
  const duplicate = showForm && editingId === null && plainId(form.tenderId) ? tenders.find((t) => plainId(t.tenderId) === plainId(form.tenderId)) : undefined
  const attachToDuplicate = async () => {
    if (!duplicate || !review) return
    if (duplicate.hasSummary && !window.confirm(`Replace the present summary of ${duplicate.srNo}?`)) return
    setSaving(true)
    try {
      const changed = await tenderAnalysesApi.attach(review.id, duplicate.id)
      setTenders((list) => list.map((t) => t.id === changed.id ? changed : t))
      void refreshAnalyses()
      setReview(null)
      setShowForm(false)
      setSummaryFor(changed)
    } catch (e) {
      window.alert((e as Error).message || 'Could not save the summary')
    } finally {
      setSaving(false)
    }
  }

  // Each card is a filter: [card filter, status filter]; clicking the one already on shows everything again
  const metricCards: Array<{ label: string; value: number; tone?: 'red' | 'yellow'; filter: [CardFilter, string] }> = [
    { label: 'Total tenders logged', value: tenders.length, filter: ['', ''] },
    { label: 'Open tenders', value: upcoming, filter: ['open', '__active'] },
    { label: 'Closing in 5–7 days', value: yellowCount, tone: 'yellow', filter: ['yellow', '__active'] },
    { label: 'Closing in ≤ 4 days', value: redCount, tone: 'red', filter: ['red', '__active'] },
    { label: 'Submitted', value: tenders.filter((t) => t.submissionStatus === 'Submitted').length, filter: ['', 'Submitted'] },
    { label: 'Won', value: tenders.filter((t) => t.submissionStatus === 'Won').length, filter: ['', 'Won'] },
    { label: 'Lost', value: tenders.filter((t) => t.submissionStatus === 'Lost').length, filter: ['', 'Lost'] },
    { label: 'Under review', value: tenders.filter((t) => t.decision === 'Under Review').length, filter: ['review', ''] },
  ]

  const renderCell = (tender: Tender, key: ColumnKey) => {
    if (key === 'tenderId' && tender.tenderId) return <NoLink title="Open tender" onClick={() => openView(tender.id)}>{tender.tenderId}</NoLink>
    if (key === 'daysLeft') {
      const days = daysLeft(tender.closingDate)
      const urgency = tenderUrgency(tender)
      if (days === null) return '-'
      return <span style={{ fontWeight: 700, color: urgency ? URGENCY_STYLES[urgency].color : isClosed(tender) ? '#dc2626' : '#475569' }}>{days < 0 ? `Closed (${Math.abs(days)}d ago)` : days > 0 ? days : isClosed(tender) ? 'Closed today' : 'Today'}</span>
    }
    if (key === 'dates') {
      return (
        <button type="button" className="ghost-button" onClick={() => setDatesFor(tender)} title="View all dates" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap', padding: '6px 10px', fontSize: '0.8rem' }}>
          <CalendarDays size={14} style={{ flexShrink: 0 }} /> {tender.closingDate ? <span style={{ textAlign: 'left' }}>{formatDate(tender.closingDate)}{tender.closingTime ? <small style={{ display: 'block', color: '#64748b' }}>{formatTime(tender.closingTime)}</small> : null}</span> : 'View dates'}
        </button>
      )
    }
    if (key === 'contact') {
      if (!tender.contactName && !tender.contactDesignation && !tender.contactPhone) return '-'
      return (
        <div style={{ minWidth: 130 }}>
          {tender.contactName ? <strong style={{ display: 'block' }}>{tender.contactName}</strong> : null}
          {tender.contactDesignation ? <span style={{ display: 'block', fontSize: '0.78rem', color: '#475569' }}>{tender.contactDesignation}</span> : null}
          {tender.contactPhone ? <a href={`tel:${tender.contactPhone.replace(/[^\d+]/g, '')}`} style={{ whiteSpace: 'nowrap' }}>{tender.contactPhone}</a> : null}
        </div>
      )
    }
    if (key === 'requirements') {
      const total = tender.docsTotal ?? 0
      const ready = tender.docsDone ?? 0
      return (
        <div>
          {/* With a checklist only its chip (the text is on hover); without one the text, cut to 2 lines */}
          {total ? null : tender.requirements ? (
            <span style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{tender.requirements}</span>
          ) : '-'}
          {total ? (
            <button type="button" onClick={() => { setDocsOnly(true); setSummaryFor(tender) }} style={{ display: 'flex', alignItems: 'center', gap: 5, margin: '0 auto', width: 'fit-content', padding: '2px 9px', border: 'none', borderRadius: 999, cursor: 'pointer', whiteSpace: 'nowrap', fontSize: '0.75rem', fontWeight: 700, background: ready === total ? '#dcfce7' : '#f1f5f9', color: ready === total ? '#15803d' : '#475569' }}>
              <CheckSquare size={13} /> {ready} / {total} documents
            </button>
          ) : null}
        </div>
      )
    }
    if (key === 'title') {
      const long = tender.title.length > TITLE_PREVIEW_CHARS
      return (
        <div>
          <span style={{ display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{tender.title || '-'}</span>
          {long ? <button type="button" onClick={() => setTitleFor(tender)} style={{ background: 'none', border: 'none', padding: 0, marginTop: 4, color: '#2563eb', fontWeight: 600, fontSize: '0.78rem', cursor: 'pointer' }}>Read more</button> : null}
        </div>
      )
    }
    if (key === 'bidValue') {
      const amount = bidAmount(tender)
      if (!tender.bidValue?.trim()) return '-'
      return (
        <span style={{ whiteSpace: 'nowrap' }}>
          <strong style={{ color: '#1d4ed8' }}>{amount !== null ? formatRupees(amount) : withRs(tender.bidValue)}</strong>
          {tender.bidType === 'percent' ? <span style={{ display: 'block', fontSize: '0.72rem', color: '#64748b' }}>{tender.bidValue}% of tender value</span> : null}
        </span>
      )
    }
    if (key === 'eligibility') {
      if (tender.eligibility !== 'Yes' || !tender.eligible) return tender.eligibility || '-'
      const yes = tender.eligible === 'Yes'
      return (
        <span style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
          <span>Checked</span>
          <span style={{ display: 'inline-block', padding: '3px 10px', borderRadius: 999, fontSize: '0.75rem', fontWeight: 700, whiteSpace: 'nowrap', background: yes ? '#dcfce7' : '#fee2e2', color: yes ? '#15803d' : '#b91c1c' }}>
            {yes ? 'Eligible' : 'Not eligible'}
          </span>
        </span>
      )
    }
    if (key === 'emdDeposited') {
      if (!tender.emdDeposited) return '-'
      const yes = tender.emdDeposited === 'Yes'
      return (
        <span style={{ display: 'inline-block', padding: '3px 10px', borderRadius: 999, fontSize: '0.75rem', fontWeight: 700, whiteSpace: 'nowrap', background: yes ? '#dcfce7' : '#fee2e2', color: yes ? '#15803d' : '#b91c1c' }}>
          {yes ? `Yes${tender.emdMode ? ` · ${tender.emdMode}` : ''}` : 'No'}
        </span>
      )
    }
    if (key === 'responsible') {
      const names = splitNames(tender.responsible)
      return names.length ? <span style={{ display: 'inline-flex', flexDirection: 'column', gap: 2 }}>{names.map((n) => <span key={n} style={{ whiteSpace: 'nowrap' }}>{n}</span>)}</span> : '-'
    }
    if (key === 'portal') {
      const url = portalUrl(tender.portal)
      if (!tender.portal?.trim()) return '-'
      return url ? (
        <a href={url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} style={{ color: '#1d4ed8', fontWeight: 600, textDecoration: 'underline' }}>{tender.portal}</a>
      ) : tender.portal
    }
    if (key === 'tenderLink' || key === 'driveLink') {
      const url = fullUrl(tender[key])
      return url ? (
        <a className="tender-link-btn" href={url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
          <ExternalLink size={14} /> {key === 'driveLink' ? 'Drive' : 'Open'}
        </a>
      ) : '-'
    }
    const isMoney = key === 'value' || key === 'emd' || key === 'fee'
    const isIdentifier = key === 'tenderId'
    return <span style={{ color: isIdentifier ? '#2563eb' : isMoney ? '#15803d' : undefined, fontWeight: isIdentifier || isMoney ? 700 : undefined, whiteSpace: isMoney && isPlainAmount(tender[key] || '') ? 'nowrap' : undefined, display: isMoney ? 'inline-block' : undefined, minWidth: isMoney && !isPlainAmount(tender[key] || '') ? 160 : undefined }}>{isMoney ? withRs(tender[key]) : tender[key] || '-'}</span>
  }

  const renderInput = (key: TenderField) => {
    if (key === 'closingDate') {
      return (
        <div style={{ display: 'flex', gap: 6 }}>
          <input className="input" style={{ flex: 1, minWidth: 0 }} type="date" required={editingId === null} value={form.closingDate} onChange={(e) => update('closingDate', e.target.value)} />
          <TimeWheel ariaLabel="Closing time" style={{ width: 150, flexShrink: 0 }} value={form.closingTime} onChange={(v) => update('closingTime', v)} />
        </div>
      )
    }
    if (key.endsWith('Date')) return <input className="input" type="date" value={form[key]} onChange={(e) => update(key, e.target.value)} />
    if (key === 'eligibility') {
      return (
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
          <Select searchable={false} className="input" style={{ flex: 1, minWidth: 0 }} value={form.eligibility} onChange={(e) => { const value = e.target.value; setForm((prev) => ({ ...prev, eligibility: value, eligible: value === 'Yes' ? prev.eligible : '' })) }}>
            <option>Pending</option><option>Yes</option><option>No</option>
          </Select>
          {form.eligibility === 'Yes' ? (
            <label style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4, margin: 0 }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 600, color: '#475569' }}>Are we eligible?</span>
              <Select searchable={false} className="input" value={form.eligible} onChange={(e) => update('eligible', e.target.value)} aria-label="Are we eligible?">
                <option value="">-- Select --</option>
                <option>Yes</option>
                <option>No</option>
              </Select>
            </label>
          ) : null}
        </div>
      )
    }
    if (key === 'monitoring') {
      const on = form.monitoring === 'Yes'
      return (
        <button type="button" className={`tf-monitor${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => update('monitoring', on ? '' : 'Yes')}>
          <Eye size={15} /> {on ? 'Monitoring' : 'Set to Monitoring'}
        </button>
      )
    }
    if (key === 'decision') return <Select searchable={false} className="input" value={form[key]} onChange={(e) => update(key, e.target.value)}><option>Bid</option><option>No Bid</option><option>Under Review</option></Select>
    if (key === 'submissionStatus') return <Select searchable={false} className="input" value={form[key]} onChange={(e) => update(key, e.target.value)}><option>Not Started</option><option>In Progress</option><option>Submitted</option><option>Won</option><option>Lost</option><option>Not Participated</option></Select>
    if (key === 'responsible') {
      const picked = splitNames(form.responsible)
      // An older free-text name stays, so editing a tender does not drop it
      const names = [...picked.filter((n) => !userNames.includes(n)), ...userNames]
      const toggle = (name: string) => update('responsible', joinNames(picked.includes(name) ? picked.filter((n) => n !== name) : [...picked, name]))
      return (
        <div className="tf-people" role="group" aria-label="Responsible people">
          {names.map((name) => {
            const on = picked.includes(name)
            return <button key={name} type="button" className={`tf-person${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => toggle(name)}>{on ? <Check size={13} /> : null}{name}</button>
          })}
          {names.length === 0 ? <span className="tf-hint">No users to choose from.</span> : null}
        </div>
      )
    }
    if (key === 'title' || key === 'requirements' || key === 'remarks') {
      return <textarea className="input" rows={key === 'title' ? 2 : 3} required={key === 'title'} value={form[key]} onChange={(e) => update(key, e.target.value)} style={{ resize: 'vertical' }} />
    }
    if (key === 'tenderLink' || key === 'driveLink') return <input className="input" type="url" value={form[key]} onChange={(e) => update(key, e.target.value)} placeholder="https://" />
    if (key === 'bidValue') {
      const amount = bidAmount(form)
      return (
        <>
          <div style={{ display: 'flex', gap: 6 }}>
            <input className="input" style={{ flex: 1, minWidth: 0 }} inputMode="decimal" placeholder={form.bidType === 'percent' ? 'e.g. 92.5' : 'e.g. 1250000'} value={form.bidValue} onChange={(e) => update('bidValue', e.target.value)} />
            <Select searchable={false} className="input" style={{ width: 118 }} value={form.bidType || 'amount'} onChange={(e) => update('bidType', e.target.value)} aria-label="Bid entered as">
              <option value="amount">₹ Amount</option>
              <option value="percent">% of value</option>
            </Select>
          </div>
          {form.bidValue.trim() ? (
            <small style={{ display: 'block', marginTop: 4, color: amount === null ? '#b91c1c' : '#475569' }}>
              {amount === null
                ? (form.bidType === 'percent' ? 'Enter the tender value to calculate the bid.' : 'Enter a number.')
                : `Our bid: ${formatRupees(amount)}`}
            </small>
          ) : null}
        </>
      )
    }
    if (key === 'emdDeposited') {
      return (
        <div style={{ display: 'flex', gap: 6 }}>
          <Select searchable={false} className="input" style={{ flex: 1, minWidth: 0 }} value={form.emdDeposited} onChange={(e) => { const value = e.target.value; setForm((prev) => ({ ...prev, emdDeposited: value, emdMode: value === 'Yes' ? prev.emdMode || 'Online' : '' })) }}>
            <option value="">-- Select --</option>
            <option>Yes</option>
            <option>No</option>
          </Select>
          {form.emdDeposited === 'Yes' ? (
            <Select searchable={false} className="input" style={{ flex: 1, minWidth: 0 }} value={form.emdMode || 'Online'} onChange={(e) => update('emdMode', e.target.value)} aria-label="EMD deposit mode">
              <option>Online</option>
              <option>Offline</option>
            </Select>
          ) : null}
        </div>
      )
    }
    return <input className="input" required={key === 'tenderId'} value={form[key]} onChange={(e) => update(key, e.target.value)} />
  }

  // statusAt: 'start' puts the status column before Sr. No. (past tenders), 'end' puts it before Actions (active tenders)
  const renderTable = (list: Tender[], emptyMessage: string, statusAt: 'start' | 'end') => (
    <div style={{ overflowX: 'auto' }}>
      <table className="data-table" style={{ minWidth: 1800 }}>
        <thead><tr><th className="tick-col"><SelectAllBox selection={ticks} /></th>{statusAt === 'start' ? <th style={{ textAlign: 'center' }}>Result</th> : null}<th>Tender Sr. No.</th>{tableColumns.map(([key, label]) => <th key={label} style={key === 'title' ? { paddingLeft: 16 } : CENTERED.includes(key) || key === 'dates' || key === 'value' ? { textAlign: 'center' } : undefined}>{label}</th>)}{statusAt === 'end' ? <th style={{ textAlign: 'center' }}>Submission Status</th> : null}<th style={{ textAlign: 'center' }}>Actions</th></tr></thead>
        <tbody>{list.length === 0 ? <tr><td colSpan={tableColumns.length + 4} className="empty-state">{emptyMessage}</td></tr> : list.map((tender) => {
          const urgency = tenderUrgency(tender)
          return (
            <tr key={tender.id} className={[urgency ? `tender-row--${urgency}` : '', ticks.isTicked(String(tender.id)) ? 'row-ticked' : ''].filter(Boolean).join(' ') || undefined}>
              <td className="tick-col"><RowBox selection={ticks} rowKey={String(tender.id)} /></td>
              {statusAt === 'start' ? <td style={{ textAlign: 'center' }}><ResultBadge tender={tender} />{isWatched(tender) ? <MonitorChip /> : null}</td> : null}
              <td style={{ whiteSpace: 'nowrap' }}><NoLink title="Open tender" onClick={() => openView(tender.id)}>{tender.srNo}</NoLink></td>
              {/* An empty remark's dash sits in the middle; a written one reads from the left */}
              {tableColumns.map(([key]) => <td key={key} style={{ ...cellStyle(key), ...(key === 'remarks' && !tender.remarks?.trim() ? { textAlign: 'center' } : {}) }}>{renderCell(tender, key)}</td>)}
              {statusAt === 'end' ? <td style={{ textAlign: 'center' }}><StatusBadge status={tender.submissionStatus} />{isWatched(tender) ? <MonitorChip /> : null}</td> : null}
              <td style={{ whiteSpace: 'nowrap', textAlign: 'center' }}><button className="icon-button" type="button" title={tender.hasSummary ? 'Tender summary (AI)' : 'Summarise tender PDF (AI)'} aria-label="Tender summary" onClick={() => setSummaryFor(tender)} style={tender.hasSummary ? { color: '#7c3aed', background: '#f5f3ff', borderColor: '#ddd6fe' } : undefined}><Sparkles size={16} /></button><HistoryButton type="Tender" id={tender.id} title={`Tender ${tender.srNo ?? ''}`} /><button className={`icon-button tm-toggle${isWatched(tender) ? ' is-on' : ''}`} type="button" title={isWatched(tender) ? 'Monitoring: tap to turn off' : 'Set to Monitoring: no reminders or tasks'} aria-pressed={isWatched(tender)} disabled={monBusy === tender.id} onClick={() => void toggleMonitoring(tender)}><Eye size={16} /></button><button className="icon-button" type="button" title="Edit tender" onClick={() => openEditForm(tender)}><Pencil size={16} /></button><button className="icon-button" type="button" title="Delete tender" onClick={() => void deleteTender(tender)}><Trash2 size={16} /></button></td>
            </tr>
          )
        })}</tbody>
      </table>
    </div>
  )

  const stop = (e: React.SyntheticEvent) => e.stopPropagation()
  const openDocs = (tender: Tender) => { setDocsOnly(true); setSummaryFor(tender) }

  /** One tender as a clean card: Tender ID and days left, the title, then status, closing and the people */
  const renderCard = (tender: Tender, closed: boolean) => {
    const urgency = tenderUrgency(tender)
    // First names only: "Rohit, Pawan"
    const names = splitNames(tender.responsible).map((n) => n.split(' ')[0])
    const total = tender.docsTotal ?? 0
    const ready = tender.docsDone ?? 0
    const ticked = ticks.isTicked(String(tender.id))
    const status = stateText(tender, closed)
    // Closing today is red even when already submitted
    const tone = closed ? 'closed' : daysLeft(tender.closingDate) === 0 ? 'red' : urgency ?? ''
    const days = <span className={`tc-days${tone ? ` tc-days--${tone}` : ''}`}>{daysText(tender)}</span>
    // Bottom right: Monitoring when on; submitted or closed: the days ("Closed 6d ago"), not the docs; else missing docs
    const watched = isWatched(tender)
    const settled = closed || tender.submissionStatus === 'Submitted'
    const daysBelow = settled && !watched
    return (
      <article key={tender.id} className={`tc-card tc-card--clean${ticked ? ' is-ticked' : ''}`} tabIndex={0} role="button" aria-label={`Open tender ${tender.tenderId || tender.srNo}`}
        onClick={() => openView(tender.id)} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) openView(tender.id) }}>
        <div className="tc-head">
          {ticks.on ? <span className="tc-tick" onClick={stop}><RowBox selection={ticks} rowKey={String(tender.id)} /></span> : null}
          <span className="tc-sr">{tender.tenderId || tender.srNo}</span>
          {daysBelow ? null : days}
        </div>
        <h3 className="tc-title">{tender.title || '-'}</h3>
        <div className="tc-meta">
          <span className={`tc-close${tender.closingDate ? '' : ' tc-unset'}`}><CalendarDays size={14} />{tender.closingDate ? cardClosing(tender.closingDate, tender.closingTime) : 'No closing date'}</span>
          {names.length ? <span className="tc-people">{names.join(', ')}</span> : null}
        </div>
        <div className="tc-foot">
          <span className="tc-state"><i className={`tc-dot tc-dot--${stateTone(tender, closed)}`} />{status}</span>
          {watched ? <MonitorChip /> : daysBelow ? days : total && ready < total ? <button type="button" className="tc-docs is-missing" onClick={(e) => { stop(e); openDocs(tender) }} title="Documents still missing: open the checklist"><CheckSquare size={13} /> {ready}/{total} docs</button> : null}
        </div>
      </article>
    )
  }

  const renderCards = (list: Tender[], emptyMessage: string, closed: boolean) => {
    if (list.length === 0) return <p className="tc-empty">{emptyMessage}</p>
    if (closed) return <div className="tc-grid">{list.map((t) => renderCard(t, true))}</div>
    return GROUPS.map(([group, label]) => {
      const items = list.filter((t) => groupOf(t) === group)
      if (!items.length) return null
      return (
        <div key={group} className={`tc-group tc-group--${group}`}>
          <h3 className="tc-group__head"><span className="tc-group__dot" />{label} <small>({items.length})</small></h3>
          <div className="tc-grid">{items.map((t) => renderCard(t, false))}</div>
        </div>
      )
    })
  }

  const renderList = (list: Tender[], emptyMessage: string, closed: boolean) =>
    view === 'table' ? renderTable(list, emptyMessage, closed ? 'start' : 'end') : renderCards(list, emptyMessage, closed)

  const renderTenderView = (tender: Tender) => {
    const closed = isPast(tender)
    const urgency = tenderUrgency(tender)
    const bid = bidAmount(tender)
    const portal = portalUrl(tender.portal)
    const link = fullUrl(tender.tenderLink)
    const drive = fullUrl(tender.driveLink)
    const names = splitNames(tender.responsible)
    return (
      <div className="tview">
        <div className="tview-top">
          <span className="tc-state"><i className={`tc-dot tc-dot--${stateTone(tender, closed)}`} />{stateText(tender, closed)}<span className="tc-muted"> · Decision: {tender.decision || 'Under Review'}</span></span>
          <span className="tview-top__end">
            <button type="button" className={`tm-pill${isWatched(tender) ? ' is-on' : ''}`} aria-pressed={isWatched(tender)} disabled={monBusy === tender.id}
              title={isWatched(tender) ? 'Only watched: no reminders or tasks. Tap to turn off.' : 'Only watching? No reminders or tasks.'}
              onClick={() => void toggleMonitoring(tender)}><Eye size={14} /> {isWatched(tender) ? 'Monitoring' : 'Monitor'}</button>
            <button type="button" className="tc-icon" title="Edit tender" aria-label="Edit tender" onClick={() => { setViewId(null); openEditForm(tender) }}><Pencil size={15} /></button>
            <HistoryButton type="Tender" id={tender.id} title={`Tender ${tender.srNo ?? ''}`} className="tc-icon" />
            <button type="button" className="tc-icon" title="Delete tender" aria-label="Delete tender" onClick={() => void deleteTender(tender)}><Trash2 size={15} /></button>
          </span>
        </div>
        {/* The full name scrolls with the page; the window's fixed heading stays short */}
        {tender.tenderId ? <p className="tview-id"><span>Tender ID</span><strong>{tender.tenderId}</strong></p> : null}
        <h3 className="tview-title">{tender.title || '-'}</h3>
        <p className="tview-sub">{tender.department ? <span>{tender.department}</span> : null}{tender.location ? <span>{tender.location}</span> : null}</p>

        <div className={`tview-closing tview-closing--${closed ? 'closed' : daysLeft(tender.closingDate) === 0 ? 'red' : urgency ?? (tender.closingDate ? 'open' : 'none')}`}>
          <CalendarDays size={20} />
          <span className="tview-closing__text"><small>Bid submission closes</small><strong>{formatClosing(tender)}</strong></span>
          <span className={`tc-days${closed ? ' tc-days--closed' : urgency ? ` tc-days--${urgency}` : ''}`}>{daysText(tender)}</span>
        </div>

        <div className="tview-tabs" role="tablist">
          {([['details', 'Details'], ['documents', `Documents${tender.docsTotal ? ` ${tender.docsDone ?? 0}/${tender.docsTotal}` : ''}`], ['summary', 'AI summary']] as const).map(([key, label]) => (
            <button key={key} type="button" role="tab" aria-selected={viewTab === key} className={viewTab === key ? 'is-on' : undefined} onClick={() => setViewTab(key)}>
              {label}
            </button>
          ))}
        </div>

        {viewTab === 'details' ? (() => {
          // Only what is filled in
          const filled = (list: Array<[string, React.ReactNode, boolean?]>) => list.filter(([, v]) => v !== '' && v !== '-' && v !== null && v !== undefined)
          const money = filled([
            ['Tender value', tender.value?.trim() && tender.value !== '-' ? withRs(tender.value) : '', true],
            ['Our bid value', tender.bidValue?.trim() ? `${bid !== null ? formatRupees(bid) : withRs(tender.bidValue)}${tender.bidType === 'percent' ? ` (${tender.bidValue}% of value)` : ''}` : '', true],
            ['EMD', tender.emd?.trim() && tender.emd !== '-' ? withRs(tender.emd) : '', true],
            ['EMD deposited', tender.emdDeposited ? (tender.emdDeposited === 'Yes' ? `Yes${tender.emdMode ? ` · ${tender.emdMode}` : ''}` : 'No') : ''],
            ['Tender fee', tender.fee?.trim() && tender.fee !== '-' ? withRs(tender.fee) : '', true],
          ])
          const dates = filled(DATE_FIELDS.filter(([key]) => key !== 'closingDate').map(([key, label]) => [label, tender[key] ? formatDate(tender[key]) : '']))
          const work = filled([
            ['Responsible', names.join(', ')],
            ['Eligibility checked?', tender.eligibility === 'Yes' && tender.eligible ? `Yes · ${tender.eligible === 'Yes' ? 'Eligible' : 'Not eligible'}` : tender.eligibility || 'Pending'],
            ['Decision', tender.decision || 'Under Review'],
            ['Submission status', tender.submissionStatus || 'Not Started'],
            ['Monitoring', isWatched(tender) ? 'Yes · no reminders or tasks' : ''],
          ])
          const openLink = (url: string, text: string) => <a className="tview-link" href={url} target="_blank" rel="noopener noreferrer">{text} <ExternalLink size={12} /></a>
          const contact = filled([
            ['Contact person', [tender.contactName, tender.contactDesignation].filter(Boolean).join(' · ')],
            ['Contact number', tender.contactPhone ? <a href={`tel:${tender.contactPhone.replace(/[^\d+]/g, '')}`}>{tender.contactPhone}</a> : ''],
            ['Portal', portal ? openLink(portal, tender.portal) : tender.portal?.trim() || ''],
            ['Tender link', link ? openLink(link, 'Open') : ''],
            ['Document drive', drive ? openLink(drive, 'Open') : ''],
          ])
          const block = (title: string, list: Array<[string, React.ReactNode, boolean?]>) => list.length ? (
            <section className="tview-section">
              <h4>{title}</h4>
              <dl className="tview-tiles">{list.map(([label, value, money]) => <div key={label}><dt>{label}</dt><dd className={money ? 'is-money' : undefined}>{value}</dd></div>)}</dl>
            </section>
          ) : null
          return (
            <>
              {block('Money', money)}
              {block('Dates', dates)}
              {block('Our work', work)}
              {tender.requirements?.trim() || tender.remarks?.trim() ? (
                <section className="tview-section">
                  <h4><FileText size={14} /> Notes</h4>
                  {tender.requirements?.trim() ? <div className="tview-item"><span>Documents / requirements</span><p className="tview-text">{tender.requirements}</p></div> : null}
                  {tender.remarks?.trim() ? <div className="tview-item"><span>Remarks / next action</span><p className="tview-text">{tender.remarks}</p></div> : null}
                </section>
              ) : null}
              {block('Contact & links', contact)}
            </>
          )
        })() : (
          <TenderSummaryBody key={viewTab} tender={tender} documentsOnly={viewTab === 'documents'} onShowAll={() => setViewTab('summary')}
            onChanged={(changed) => setTenders((list) => list.map((t) => t.id === changed.id ? changed : t))} />
        )}
      </div>
    )
  }

  return (
    <div>
      <div className="metric-grid\" style={{ display: 'grid', gridTemplateColumns: 'repeat(8, minmax(0, 1fr))', gap: 12, marginBottom: 16 }}>
        {metricCards.map(({ label, value, tone, filter: [cardKey, statusKey] }) => {
          const toneStyle = tone && value > 0 ? URGENCY_STYLES[tone] : null
          const on = (cardKey || statusKey) !== '' && card === cardKey && status === statusKey
          return (
            <button
              type="button"
              className={`metric-card tender-card${on ? ' is-on' : ''}`}
              key={label}
              aria-pressed={on}
              title={on ? 'Showing these: click to show all tenders' : 'Show these tenders'}
              onClick={() => { const off = on || (!cardKey && !statusKey); setCard(off ? '' : cardKey); setStatus(off ? '' : statusKey) }}
              data-urgent={toneStyle ? tone : undefined}
              style={{
                textAlign: 'left',
                cursor: 'pointer',
                font: 'inherit',
                minHeight: 78,
                padding: '12px 14px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 8,
                background: toneStyle ? toneStyle.background : '#fff',
                border: `1px solid ${toneStyle ? toneStyle.border : '#e5e7eb'}`,
                borderRadius: 10,
                boxShadow: 'none',
              }}
            >
              <span className="metric-label" style={{ color: toneStyle ? toneStyle.color : '#737373', fontSize: '0.78rem', lineHeight: 1.3 }}>{label}</span>
              <strong className="metric-value" style={{ color: toneStyle ? toneStyle.color : '#171717', fontSize: '1.35rem', lineHeight: 1, fontWeight: 650 }}>{value}</strong>
            </button>
          )
        })}
      </div>
      <style>{`
        @media (max-width: 1100px) {
          .metric-grid { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; }
        }
        @media (max-width: 620px) {
          .metric-grid { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
        }
        .tender-card { transition: box-shadow .15s, transform .15s; }
        .tender-card:hover { transform: translateY(-1px); box-shadow: 0 4px 14px rgba(0, 0, 0, 0.08) !important; }
        .tender-card.is-on { outline: 2px solid #2563eb; outline-offset: 1px; }
        .tender-row--red > td { background: ${URGENCY_STYLES.red.background} !important; }
        .tender-row--yellow > td { background: ${URGENCY_STYLES.yellow.background} !important; }
      `}</style>

      <div className="tender-filter-row" style={{ display: 'flex', gap: 10, marginBottom: 16, flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: '1 1 280px' }}><Search size={16} style={{ position: 'absolute', left: 10, top: 11, color: '#82909a' }} /><input className="input" style={{ paddingLeft: 32 }} placeholder="Search Sr. No., tender ID, title, client..." value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        <Select searchable={false} className="input" style={{ width: 250 }} value={status} onChange={(e) => { setStatus(e.target.value); setCard('') }}>
          <option value="">All Statuses</option>
          <optgroup label="Active tenders">
            <option value="__active">All active</option>
            <option>Not Started</option>
            <option>In Progress</option>
            <option>Submitted</option>
          </optgroup>
          <optgroup label="Closed tenders">
            <option value="__past">All past</option>
            <option>Won</option>
            <option>Lost</option>
            <option>Not Participated</option>
          </optgroup>
        </Select>
        <Select searchable={false} className="input tender-sort" style={{ width: 190, fontSize: '0.86rem' }} value={sortBy} onChange={(e) => setSortBy(e.target.value as SortKey)} aria-label="Sort by" title="Sort the tenders (red, then yellow, stay on top)">
          {SORTS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </Select>
        <div className="tv-switch" role="group" aria-label="Show tenders as">
          <button type="button" className={view === 'cards' ? 'is-on' : undefined} aria-pressed={view === 'cards'} onClick={() => setView('cards')}><LayoutGrid size={15} /> Cards</button>
          <button type="button" className={view === 'table' ? 'is-on' : undefined} aria-pressed={view === 'table'} onClick={() => setView('table')}><Table2 size={15} /> Table</button>
        </div>
        {/* Phone: Analyse tender on the line of the colour key (on a computer it is in the box heading) */}
        {showActive ? (
          <button ref={analyseRef} type="button" className="btn btn-outline btn-ai tender-analyse-top" onClick={() => setShowAnalyse(true)} title="Upload a tender PDF: the AI reads it and fills in the tender"><Sparkles size={16} /> Analyse tender</button>
        ) : null}
        {showActive ? (
          <button type="button" className={`tender-analyse-fab${floatAnalyse !== null ? ' is-shown' : ''}`} style={floatAnalyse !== null ? { right: floatAnalyse } : undefined}
            onClick={() => setShowAnalyse(true)} title="Analyse tender" aria-label="Analyse tender"><Sparkles size={22} /></button>
        ) : null}
      </div>
      <section className="surface" style={showActive ? undefined : { display: 'none' }}>
        <div className="surface-heading">
          <div><p className="section-label">Tender Tracker</p><h2>Active tenders ({activeTenders.length})</h2></div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <ExportMenu className="btn btn-outline" title="Tenders" filename="tenders" rows={shownTenders} rowKey={(t) => String(t.id)} selection={ticks}
              columns={[
                { label: 'Tender Sr. No.', value: (t) => t.srNo },
                ...tableColumns.map(([key, label]) => ({ label, value: (t: Tender) => (key in emptyTender ? t[key as TenderField] : nodeText(renderCell(t, key))) })),
                { label: 'Submission Status', value: (t) => t.submissionStatus },
                { label: 'Monitoring', value: (t) => (isWatched(t) ? 'Yes' : '') },
              ]} />
            <button type="button" className="btn btn-outline btn-ai tender-analyse-head" onClick={() => setShowAnalyse(true)} title="Upload a tender PDF: the AI reads it and fills in the tender"><Sparkles size={16} /> Analyse tender</button>
            <button type="button" className="btn btn-primary" onClick={openAddForm}><Plus size={16} /> Add tender</button>
          </div>
        </div>
        {error ? <p style={{ color: '#b91c1c', margin: '0 0 12px' }}>{error} <button type="button" className="ghost-button" onClick={() => { setLoading(true); void reload() }}>Retry</button></p> : null}
        {renderList(activeTenders, loading ? 'Loading tenders…' : tenders.length === 0 ? 'No tenders logged. Add the first tender to start the pipeline.' : 'No active tenders match your filters.', false)}
      </section>

      <section className="surface" style={showPast ? { marginTop: showActive ? 16 : 0 } : { display: 'none' }}>
        <div className="surface-heading">
          <div><p className="section-label">Tender Tracker</p><h2>Closed tenders ({pastTenders.length})</h2></div>
          <span style={{ fontSize: '0.8rem', color: '#64748b' }}>Won: <strong style={{ color: '#15803d' }}>{pastTenders.filter((t) => t.submissionStatus === 'Won').length}</strong> · Lost: <strong style={{ color: '#b91c1c' }}>{pastTenders.filter((t) => t.submissionStatus === 'Lost').length}</strong> · Not participated: <strong style={{ color: '#334155' }}>{pastTenders.filter((t) => t.submissionStatus === 'Not Participated').length}</strong> · No result yet: <strong style={{ color: '#b45309' }}>{pastTenders.filter((t) => t.submissionStatus === 'Submitted').length}</strong></span>
        </div>
        {renderList(pastTenders, 'No closed tenders yet. Tenders past their closing date, or marked Won, Lost or Not Participated, appear here.', true)}
      </section>

      {datesFor ? <Modal title="Tender dates" subtitle={`${datesFor.srNo} · ${datesFor.tenderId}`} onClose={() => setDatesFor(null)} size="sm">
          <p style={{ margin: '0 0 12px', color: '#475569', fontSize: '0.85rem', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{datesFor.title}</p>
          <div>
            {DATE_FIELDS.map(([key, label]) => {
              const isClosing = key === 'closingDate'
              const days = isClosing ? daysLeft(datesFor.closingDate) : null
              return (
                <div key={key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '12px 4px', borderBottom: '1px solid rgba(0,0,0,0.07)' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase', color: '#64748b' }}>{label}</span>
                  <span style={{ textAlign: 'right', whiteSpace: 'nowrap', fontWeight: isClosing ? 700 : 500, color: '#0f172a' }}>
                    {isClosing ? formatClosing(datesFor) : formatDate(datesFor[key])}
                    {days !== null ? <span style={{ display: 'block', fontSize: '0.72rem', color: '#64748b', fontWeight: 500 }}>{isClosed(datesFor) ? 'Closed' : days === 0 ? 'Today' : `${days} day${days === 1 ? '' : 's'} left`}</span> : null}
                  </span>
                </div>
              )
            })}
          </div>
      </Modal> : null}

      {viewing ? <Modal title={`Tender ${viewing.srNo}`} subtitle="Tender Tracker" onClose={() => setViewId(null)} size={960}>
          {renderTenderView(viewing)}
      </Modal> : null}

      {summaryFor ? <TenderSummaryModal tender={summaryFor} documentsOnly={docsOnly} onClose={() => { setSummaryFor(null); setDocsOnly(false) }} onChanged={(changed) => setTenders((list) => list.map((t) => t.id === changed.id ? changed : t))} /> : null}

      {showAnalyse ? <Modal title="Analyse tender" subtitle="Tender Tracker" onClose={() => setShowAnalyse(false)} size="md">
          <TenderPdfPicker
            canSplit
            title="Add a tender from its PDF"
            text="Upload the tender PDF (NIT, RFP or bid document), scanned or not. You can pick several PDFs: the parts of one tender, or different tenders. The AI reads them, makes the summary and fills in the tender details for you to check and save."
            onStart={(groups) => { groups.forEach((files) => start(files, null)); setShowAnalyse(false) }}
          />
      </Modal> : null}

      {titleFor ? <Modal title="Tender title / work description" subtitle={`${titleFor.srNo} · ${titleFor.tenderId}`} onClose={() => setTitleFor(null)} size={600}>
          <p style={{ margin: 0, color: '#1e293b', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{titleFor.title}</p>
      </Modal> : null}

      {showForm ? <Modal title={editingId !== null ? 'Edit tender' : review ? 'Check and save the analysed tender' : 'Add tender'} subtitle={`Tender Tracker · ${editingId !== null ? tenders.find((t) => t.id === editingId)?.srNo ?? '' : nextSrNo(tenders)}`} onClose={() => setShowForm(false)} size="lg" onSubmit={saveTender} saving={saving} saveLabel={editingId !== null ? 'Update tender' : 'Save tender'}
          footerLeft={(
            <div className="tf-nav">
              <button type="button" className="btn btn-outline" onClick={() => setStep((n) => n - 1)} disabled={step === 0}><ChevronLeft size={16} /> Back</button>
              {step < FORM_STEPS.length - 1 ? <button type="button" className="btn btn-outline" onClick={() => setStep((n) => n + 1)}>Next <ChevronRight size={16} /></button> : null}
            </div>
          )}>
          {draft.banner}
          {review ? (
            <div className="ta-review">
              <div className="ta-review__row">
                <Sparkles size={16} />
                <span>Filled in by AI from <strong>{review.file}</strong>. Check the dates and amounts against the document, then save. If you close this form, the analysis stays in the box at the bottom right.</span>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setShowReviewSummary((v) => !v)}>{showReviewSummary ? 'Hide summary' : 'View summary'}</button>
              </div>
              {showReviewSummary ? <div className="ta-review__summary"><div className="ts"><TenderSummaryView summary={review.summary} /></div></div> : null}
            </div>
          ) : null}
          {duplicate ? (
            <p className="ta-duplicate">
              <span>This Tender ID is already in the list as <strong>{duplicate.srNo}</strong>. Saving adds it a second time.</span>
              {review ? <button type="button" className="btn btn-outline btn-sm" disabled={saving} onClick={() => void attachToDuplicate()}>Put the summary on {duplicate.srNo} instead</button> : null}
            </p>
          ) : null}
          <ol className="tf-steps">
            {FORM_STEPS.map(({ label }, i) => (
              <li key={label}>
                <button type="button" className={`tf-step${i === step ? ' is-on' : ''}${i < step ? ' is-done' : ''}`} onClick={() => setStep(i)} aria-current={i === step ? 'step' : undefined}>
                  <span className="tf-step__n">{i < step ? <Check size={13} /> : i + 1}</span><span className="tf-step__label">{label}</span>
                </button>
              </li>
            ))}
          </ol>
          <div className="tf-grid">
            {FORM_STEPS[step].fields.map(([key, label]) => {
              const wide = FORM_STEPS[step].wide?.includes(key)
              const Wrap = key === 'responsible' || key === 'monitoring' ? 'div' : 'label'
              return (
                <Wrap key={key} className={`tf-field${wide ? ' tf-field--wide' : ''}${key === 'closingDate' ? ' tf-field--key' : ''}`}>
                  <span>{label}{key === 'tenderId' || key === 'title' || ((key === 'closingDate' || key === 'responsible') && editingId === null) ? <Req /> : null}{key === 'responsible' ? <small className="tf-hint"> · tap to tick or untick; they get a notification</small> : null}</span>
                  {renderInput(key)}
                </Wrap>
              )
            })}
          </div>
      </Modal> : null}
    </div>
  )
}
