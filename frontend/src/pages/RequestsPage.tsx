import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Ban, Car, Check, CheckCircle2, Clock3, CloudUpload, FileText, IndianRupee, Inbox, Laptop, MoreHorizontal, Package, Paperclip,
  Plus, Send, ShoppingCart, ThumbsUp, X, XCircle, type LucideIcon,
} from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { Modal } from '../components/Modal'
import { Req } from '../components/ui'
import { Select } from '../components/Select'
import { Dropdown, type DropdownOption } from '../components/Dropdown'
import { useFormDraft } from '../components/FormDraft'
import { useAddressedRecord } from '../lib/useRecordAddress'
import { showSaved } from '../lib/toast'
import { money2 } from '../lib/bills'
import {
  OPEN_REQUEST_KEY, REQUEST_CATEGORIES, REQUEST_STATUS, openRequestFile, requestsApi,
  type RequestCategory, type RequestInput, type RequestStatus, type StaffRequest,
} from '../lib/requests'
import { DateInput } from '../components/DateInput'

type Scope = 'mine' | 'to_me' | 'all'
type Show = 'open' | 'all' | RequestStatus
type UserOption = { id: number; name: string }

const LAST_TO = 'ncrc-request-to'
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** 2026-12-23 → 23 Dec 2026 */
const dmy = (iso: string | null | undefined) => {
  if (!iso) return ''
  const [y, m, d] = iso.slice(0, 10).split('-')
  return `${Number(d)} ${MONTHS[Number(m) - 1] ?? m} ${y}`
}
const whenAt = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
const fileSize = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`)

/** Each kind with its icon, a short name for tiles and chips, and its colour */
const KIND: Record<RequestCategory, { icon: LucideIcon; short: string; color: string; bg: string }> = {
  item: { icon: Package, short: 'Item', color: '#1d4ed8', bg: '#dbeafe' },
  purchase: { icon: ShoppingCart, short: 'Purchase', color: '#7c3aed', bg: '#ede9fe' },
  advance: { icon: IndianRupee, short: 'Money', color: '#15803d', bg: '#dcfce7' },
  it: { icon: Laptop, short: 'IT', color: '#0e7490', bg: '#cffafe' },
  travel: { icon: Car, short: 'Travel', color: '#c2410c', bg: '#ffedd5' },
  document: { icon: FileText, short: 'Document', color: '#475569', bg: '#e2e8f0' },
  other: { icon: MoreHorizontal, short: 'Other', color: '#64748b', bg: '#f1f5f9' },
}
/** Only these kinds ask for an amount */
const WITH_AMOUNT: RequestCategory[] = ['purchase', 'advance', 'travel']
const KIND_ORDER = Object.keys(REQUEST_CATEGORIES) as RequestCategory[]

const TILES: Array<{ status: RequestStatus; icon: LucideIcon }> = [
  { status: 'pending', icon: Clock3 },
  { status: 'approved', icon: ThumbsUp },
  { status: 'done', icon: CheckCircle2 },
  { status: 'rejected', icon: XCircle },
]

function StatusPill({ status }: { status: RequestStatus }) {
  const s = REQUEST_STATUS[status]
  return <span className="rq-pill" style={{ color: s.color, background: s.background }}><i style={{ background: s.color }} />{s.label}</span>
}

function KindChip({ kind }: { kind: RequestCategory }) {
  const k = KIND[kind]
  const Icon = k.icon
  return <span className="rq-kind" style={{ color: k.color, background: k.bg }} title={REQUEST_CATEGORIES[kind]}><Icon size={13} />{k.short}</span>
}

/**
 * Requests: ask the manager (or whoever handles it) for an item, a purchase, money, IT help or anything else.
 * The one it goes to approves, rejects, marks it done or passes it on; both sides get a notification.
 */
export function RequestsPage() {
  const { user } = useAuth()
  const admin = Boolean(user?.is_admin)
  const [scope, setScope] = useState<Scope>(() => (sessionStorage.getItem(OPEN_REQUEST_KEY) ? (admin ? 'all' : 'to_me') : 'mine'))
  const [list, setList] = useState<StaffRequest[]>([])
  const [waiting, setWaiting] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [users, setUsers] = useState<UserOption[]>([])
  const [adding, setAdding] = useState(false)
  const [openId, setOpenId] = useState<number | null>(() => {
    const id = Number(sessionStorage.getItem(OPEN_REQUEST_KEY))
    sessionStorage.removeItem(OPEN_REQUEST_KEY)
    return id || null
  })
  const [show, setShow] = useState<Show>('open')
  // An open request has its own address (/requests/REQ-2026-0001): a link or a refresh opens it again
  const showInAddress = useAddressedRecord('requests', 'request', (found) => { const want: Scope = admin ? 'all' : 'to_me'; if (scope !== want && !(scope === 'mine' && !admin && list.some((r) => r.id === found.id))) { setLoading(true); setScope(want) } setOpenId(found.id) }, () => setOpenId(null))

  const load = useCallback((which: Scope) => {
    requestsApi.list(which)
      .then((r) => { setList(r.data); setWaiting(r.waiting); setError('') })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false))
  }, [])
  useEffect(() => { load(scope) }, [load, scope])
  useEffect(() => { api.assignableUsers().then(({ data }) => setUsers(data.map((u) => ({ id: u.id, name: u.name })))).catch(() => setUsers([])) }, [])
  // Opened from a notification or a link: looked for in "Sent to me" (or All), then in "My requests"
  if (openId && !loading && scope === 'to_me' && !list.some((r) => r.id === openId)) {
    setLoading(true)
    setScope('mine')
  }

  const counts = useMemo(() => {
    const c: Record<RequestStatus, number> = { pending: 0, approved: 0, rejected: 0, done: 0, cancelled: 0 }
    list.forEach((r) => { c[r.status] += 1 })
    return c
  }, [list])
  const shown = useMemo(() => list.filter((r) => (show === 'all' ? true : show === 'open' ? r.status === 'pending' || r.status === 'approved' : r.status === show)), [list, show])
  const opened = list.find((r) => r.id === openId) ?? null
  const replace = (r: StaffRequest) => setList((l) => l.map((x) => (x.id === r.id ? r : x)))
  const switchTo = (s: Scope) => { if (s === scope) return; setLoading(true); setScope(s) }

  const emptyText = show !== 'open' && show !== 'all'
    ? `No ${REQUEST_STATUS[show].label.toLowerCase()} requests here.`
    : scope === 'to_me' ? 'Nothing is waiting for you.' : scope === 'all' ? 'No requests yet.' : 'You have not asked for anything yet.'

  return (
    <div className="page-shell rq-page">
      <div className="rq-bar">
        <div className="rq-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={scope === 'mine'} className={scope === 'mine' ? 'active' : ''} onClick={() => switchTo('mine')}>My requests</button>
          <button type="button" role="tab" aria-selected={scope === 'to_me'} className={scope === 'to_me' ? 'active' : ''} onClick={() => switchTo('to_me')}>
            Sent to me{waiting ? <span className="rq-tabs__n">{waiting}</span> : null}
          </button>
          {admin ? <button type="button" role="tab" aria-selected={scope === 'all'} className={scope === 'all' ? 'active' : ''} onClick={() => switchTo('all')}>All</button> : null}
        </div>
        <div className="rq-bar__right">
          <Select className="input" style={{ width: 170 }} value={show === 'open' || show === 'all' ? show : ''} onChange={(e) => setShow((e.target.value || 'open') as Show)} aria-label="Show">
            {show !== 'open' && show !== 'all' ? <option value="">{REQUEST_STATUS[show].label} only</option> : null}
            <option value="open">Open ones</option>
            <option value="all">All, also closed</option>
          </Select>
          <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}><Plus size={16} /> New request</button>
        </div>
      </div>

      <div className="rq-tiles">
        {TILES.map(({ status, icon: Icon }) => {
          const s = REQUEST_STATUS[status]
          const on = show === status
          return (
            <button key={status} type="button" className={`rq-tile${on ? ' on' : ''}`} style={{ ['--c' as string]: s.color, ['--bg' as string]: s.background }}
              onClick={() => setShow(on ? 'open' : status)} title={on ? 'Show the open ones again' : `Show only ${s.label.toLowerCase()}`}>
              <span className="rq-tile__icon"><Icon size={18} /></span>
              <span className="rq-tile__text"><b>{loading ? '–' : counts[status]}</b><small>{s.label}</small></span>
            </button>
          )
        })}
      </div>

      {error ? <p className="hr-error">{error}</p> : null}
      <div className="rq-table">
        <table className="data-table">
          <thead><tr><th>Request No.</th><th>Date</th><th className="rq-left">What</th><th>Kind</th><th>From</th><th>To</th><th>Amount</th><th>Needed by</th><th>Status</th></tr></thead>
          <tbody>
            {loading ? <tr><td colSpan={9} className="dt-empty">Loading…</td></tr>
              : shown.length === 0 ? (
                <tr><td colSpan={9}>
                  <div className="rq-empty">
                    <span className="rq-empty__icon"><Inbox size={26} /></span>
                    <strong>{emptyText}</strong>
                    {scope === 'mine' ? <><small>Ask for an item, a purchase, money, IT help or anything else. It goes to the person you choose to approve.</small>
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => setAdding(true)}><Plus size={15} /> New request</button></> : null}
                  </div>
                </td></tr>
              )
              : shown.map((r) => (
                <tr key={r.id} className="rq-row" onClick={() => { setOpenId(r.id); showInAddress(r.request_no, true) }}>
                  <td className="rq-nowrap"><button type="button" className="link-button">{r.request_no}</button></td>
                  <td className="rq-nowrap">{dmy(r.created_at)}</td>
                  <td className="rq-left rq-what">
                    <strong>{r.title}</strong>
                    {r.priority === 'urgent' ? <span className="rq-urgent">Urgent</span> : null}
                    {r.attachments.length ? <span className="rq-clip" title={`${r.attachments.length} file(s)`}><Paperclip size={12} />{r.attachments.length}</span> : null}
                  </td>
                  <td><KindChip kind={r.category} /></td>
                  <td>{r.raised_by_name ?? '-'}</td>
                  <td>{r.assigned_to_name ?? '-'}</td>
                  <td className="rq-nowrap">{r.amount !== null ? `₹${money2(r.amount)}` : '-'}</td>
                  <td className="rq-nowrap">{r.needed_by ? dmy(r.needed_by) : '-'}</td>
                  <td><StatusPill status={r.status} /></td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      {adding ? (
        <RequestForm users={users.filter((u) => u.id !== user?.id)} onClose={() => setAdding(false)}
          onSaved={(r) => { setAdding(false); showSaved(`Sent as ${r.request_no}`); if (scope === 'mine') setList((l) => [r, ...l]); else { setLoading(true); setScope('mine') } }} />
      ) : null}
      {opened ? <RequestDetail request={opened} users={users} onClose={() => { setOpenId(null); showInAddress(null, true) }} onChanged={(r) => { replace(r); load(scope) }} /> : null}

      <style>{`
        .rq-page { display: flex; flex-direction: column; gap: 16px; }
        .rq-bar { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px; }
        .rq-bar__right { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
        .rq-tabs { display: inline-flex; gap: 4px; padding: 4px; border-radius: 12px; background: #e9eef5; }
        .rq-tabs button { display: inline-flex; align-items: center; gap: 6px; padding: 7px 16px; border: 0; border-radius: 9px; background: none; font: inherit; font-size: 0.88rem; font-weight: 600; color: #475569; cursor: pointer; }
        .rq-tabs button:hover { color: #0f172a; }
        .rq-tabs button.active { background: #fff; color: #092765; box-shadow: 0 1px 3px rgba(15, 23, 42, 0.12); }
        .rq-tabs__n { min-width: 18px; padding: 0 6px; border-radius: 999px; background: #ef4444; color: #fff; font-size: 0.7rem; line-height: 18px; text-align: center; }

        .rq-tiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
        .rq-tile { display: flex; align-items: center; gap: 12px; padding: 14px 16px; border: 1px solid #e2e8f0; border-radius: 12px; background: #fff; font: inherit; text-align: left; cursor: pointer; transition: border-color .15s, box-shadow .15s; }
        .rq-tile:hover { border-color: var(--c); }
        .rq-tile.on { border-color: var(--c); box-shadow: 0 0 0 3px var(--bg); }
        .rq-tile__icon { display: inline-grid; place-items: center; width: 38px; height: 38px; border-radius: 10px; background: var(--bg); color: var(--c); flex-shrink: 0; }
        .rq-tile__text { display: flex; flex-direction: column; line-height: 1.15; }
        .rq-tile__text b { font-size: 1.35rem; color: #0f172a; }
        .rq-tile__text small { color: #64748b; font-size: 0.8rem; font-weight: 600; }

        .rq-table { overflow-x: auto; border: 1px solid #e2e8f0; border-radius: 12px; background: #fff; }
        .rq-table .data-table { margin: 0; }
        .rq-table th, .rq-table td { text-align: center; vertical-align: middle; }
        .rq-table .rq-left { text-align: left; }
        .rq-nowrap { white-space: nowrap; }
        .rq-what { min-width: 220px; }
        .rq-row { cursor: pointer; }
        .rq-row:hover td { background: #f8fafc; }
        .rq-pill { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border-radius: 999px; font-size: 0.76rem; font-weight: 700; white-space: nowrap; }
        .rq-pill i { width: 6px; height: 6px; border-radius: 50%; }
        .rq-kind { display: inline-flex; align-items: center; gap: 5px; padding: 3px 9px; border-radius: 8px; font-size: 0.76rem; font-weight: 600; white-space: nowrap; }
        .rq-urgent { margin-left: 8px; padding: 1px 7px; border-radius: 999px; background: #fee2e2; color: #b91c1c; font-size: 0.68rem; font-weight: 700; vertical-align: 1px; }
        .rq-clip { display: inline-flex; align-items: center; gap: 2px; margin-left: 8px; color: #64748b; font-size: 0.74rem; vertical-align: 1px; }
        .rq-empty { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 36px 16px; color: #475569; }
        .rq-empty__icon { display: inline-grid; place-items: center; width: 56px; height: 56px; border-radius: 16px; background: #eef2ff; color: #092765; margin-bottom: 4px; }
        .rq-empty small { max-width: 420px; color: #64748b; font-size: 0.84rem; }
        .rq-empty .btn { margin-top: 6px; }

        .rq-form { display: grid; grid-template-columns: 1fr 1fr; gap: 14px 14px; }
        .rq-form > label, .rq-field { display: flex; flex-direction: column; gap: 6px; font-size: 0.85rem; font-weight: 600; color: #334155; }
        .rq-form .wide { grid-column: 1 / -1; }
        .rq-kinds { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
        .rq-kinds button { display: flex; align-items: center; gap: 8px; padding: 9px 10px; border: 1px solid #e2e8f0; border-radius: 10px; background: #fff; font: inherit; font-size: 0.84rem; font-weight: 600; color: #334155; cursor: pointer; }
        .rq-kinds button span { display: inline-grid; place-items: center; width: 26px; height: 26px; border-radius: 7px; flex-shrink: 0; }
        .rq-kinds button:hover { border-color: #93c5fd; }
        .rq-kinds button.on { border-color: #2563eb; background: #eff6ff; color: #1e3a8a; box-shadow: 0 0 0 2px #bfdbfe; }
        .rq-prio { display: inline-flex; padding: 3px; border-radius: 10px; background: #f1f5f9; }
        .rq-prio button { flex: 1; padding: 8px 14px; border: 0; border-radius: 8px; background: none; font: inherit; font-size: 0.85rem; font-weight: 600; color: #475569; cursor: pointer; }
        .rq-prio button.on { background: #fff; color: #0f172a; box-shadow: 0 1px 3px rgba(15, 23, 42, 0.12); }
        .rq-prio button.on.urgent { background: #dc2626; color: #fff; }
        .rq-drop { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 16px; border: 1.5px dashed #cbd5e1; border-radius: 12px; background: #f8fafc; color: #475569; font-size: 0.86rem; font-weight: 600; text-align: center; cursor: pointer; transition: border-color .15s, background .15s; }
        .rq-drop small { color: #94a3b8; font-weight: 500; }
        .rq-drop:hover, .rq-drop.over { border-color: #2563eb; background: #eff6ff; color: #1d4ed8; }
        .rq-files { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
        .rq-file { display: inline-flex; align-items: center; gap: 6px; padding: 5px 8px 5px 10px; border: 1px solid #e2e8f0; border-radius: 8px; font: inherit; font-size: 0.82rem; background: #fff; color: #334155; }
        button.rq-file { cursor: pointer; }
        button.rq-file:hover { border-color: #93c5fd; color: #1d4ed8; }
        .rq-file small { color: #94a3b8; }
        .rq-file button { border: 0; background: none; cursor: pointer; color: #64748b; display: inline-grid; place-items: center; }

        .rq-head { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 14px; }
        .rq-facts { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
        .rq-fact { padding: 10px 12px; border: 1px solid #e2e8f0; border-radius: 10px; background: #f8fafc; font-size: 0.9rem; font-weight: 600; color: #0f172a; min-width: 0; overflow-wrap: anywhere; }
        .rq-fact span { display: block; margin-bottom: 3px; color: #64748b; font-size: 0.7rem; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; }
        .rq-label { margin: 18px 0 8px; color: #64748b; font-size: 0.72rem; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; }
        .rq-text { margin: 0; padding: 10px 12px; border-radius: 10px; background: #f8fafc; white-space: pre-wrap; font-size: 0.9rem; }
        .rq-reply { margin-top: 12px; border-left: 3px solid #2563eb; background: #eff6ff; }
        .rq-line { list-style: none; margin: 0; padding: 0; }
        .rq-line li { position: relative; display: grid; grid-template-columns: 26px 1fr; gap: 10px; padding-bottom: 14px; font-size: 0.86rem; }
        .rq-line li:not(:last-child)::before { content: ''; position: absolute; left: 12px; top: 26px; bottom: 2px; width: 2px; background: #e2e8f0; }
        .rq-line__dot { display: inline-grid; place-items: center; width: 26px; height: 26px; border-radius: 50%; }
        .rq-line li.next .rq-line__dot { border: 2px dashed #cbd5e1; background: #fff; color: #94a3b8; }
        .rq-line li.next { color: #64748b; }
        .rq-line small { display: block; color: #94a3b8; font-size: 0.76rem; }
        .rq-line__note { margin-top: 4px; padding: 6px 10px; border-radius: 8px; background: #f8fafc; color: #334155; }
        .rq-decide { display: grid; gap: 10px; margin-top: 8px; padding: 14px; border: 1px solid #c7d2fe; border-radius: 12px; background: #f5f7ff; }
        .rq-decide h4 { margin: 0; font-size: 0.9rem; color: #092765; }
        .rq-decide__btns { display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; align-items: center; }
        .rq-decide__pass { display: flex; gap: 8px; align-items: center; margin-right: auto; }
        @media (max-width: 900px) { .rq-tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
        @media (max-width: 620px) { .rq-form, .rq-facts { grid-template-columns: 1fr; } .rq-kinds { grid-template-columns: repeat(2, minmax(0, 1fr)); } .rq-decide__pass { margin-right: 0; width: 100%; } }
      `}</style>
    </div>
  )
}

function RequestForm({ users, onClose, onSaved }: { users: UserOption[]; onClose: () => void; onSaved: (r: StaffRequest) => void }) {
  const last = Number(localStorage.getItem(LAST_TO)) || null
  const [form, setForm] = useState<RequestInput>(() => ({ category: 'item', title: '', details: '', amount: '', needed_by: '', priority: 'normal', assigned_to: last }))
  const [files, setFiles] = useState<File[]>([])
  const [over, setOver] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = (patch: Partial<RequestInput>) => setForm((f) => ({ ...f, ...patch }))
  // What is typed is kept on this device until it is sent (closing the app or Back keeps it)
  const draft = useFormDraft('request:new', form, setForm, { files: true })
  const toKnown = users.some((u) => u.id === form.assigned_to)
  const askAmount = WITH_AMOUNT.includes(form.category)
  // The person used last is on top, under "Last used"
  const people = useMemo<DropdownOption[]>(() => {
    const lastUser = users.find((u) => u.id === last)
    const rest = users.filter((u) => u.id !== last).map((u) => ({ value: String(u.id), label: u.name, group: lastUser ? 'Everyone' : undefined }))
    return lastUser ? [{ value: String(lastUser.id), label: lastUser.name, group: 'Last used' }, ...rest] : rest
  }, [users, last])
  const addFiles = (list: FileList | null) => { if (list?.length) setFiles((l) => [...l, ...Array.from(list)].slice(0, 10)) }

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.title.trim()) { setError('Write what you need.'); return }
    if (!form.assigned_to || !toKnown) { setError('Choose who the request goes to.'); return }
    setSaving(true)
    setError('')
    try {
      const r = await requestsApi.create({ ...form, amount: askAmount ? form.amount : '' }, files)
      localStorage.setItem(LAST_TO, String(form.assigned_to))
      draft.clear()
      onSaved(r)
    } catch (err) { setError((err as Error).message); setSaving(false) }
  }

  return (
    <Modal title="New request" subtitle="It goes to the person you choose to approve" size="md" onClose={onClose} onSubmit={save} saving={saving} saveLabel="Send request">
      {draft.banner}
      {error ? <p className="hr-error">{error}</p> : null}
      <div className="rq-form">
        <label className="wide"><span>What do you need?<Req /></span>
          <input className="input" autoFocus maxLength={255} value={form.title} placeholder="e.g. 2 new cube moulds for the lab" onChange={(e) => set({ title: e.target.value })} />
        </label>
        <div className="rq-field wide">Kind
          <div className="rq-kinds" role="radiogroup" aria-label="Kind">
            {KIND_ORDER.map((k) => {
              const K = KIND[k]
              const Icon = K.icon
              return (
                <button key={k} type="button" role="radio" aria-checked={form.category === k} className={form.category === k ? 'on' : ''} title={REQUEST_CATEGORIES[k]} onClick={() => set({ category: k })}>
                  <span style={{ background: K.bg, color: K.color }}><Icon size={15} /></span>{K.short}
                </button>
              )
            })}
          </div>
        </div>
        <div className="rq-field"><span>Send to<Req /></span>
          <Dropdown value={toKnown ? String(form.assigned_to) : ''} options={people} searchable required ariaLabel="Send to" placeholder="Choose the manager / person"
            onChange={(v) => set({ assigned_to: v ? Number(v) : null })} />
        </div>
        {askAmount ? (
          <label>Amount (₹, optional)
            <input className="input" inputMode="decimal" value={form.amount} placeholder="e.g. 4500" onChange={(e) => set({ amount: e.target.value })} />
          </label>
        ) : <span className="rq-spacer" aria-hidden="true" />}
        <label>Needed by (optional)
          <DateInput value={form.needed_by} onChange={(v) => set({ needed_by: v })} />
        </label>
        <div className="rq-field">Priority
          <div className="rq-prio" role="radiogroup" aria-label="Priority">
            <button type="button" role="radio" aria-checked={form.priority === 'normal'} className={form.priority === 'normal' ? 'on' : ''} onClick={() => set({ priority: 'normal' })}>Normal</button>
            <button type="button" role="radio" aria-checked={form.priority === 'urgent'} className={form.priority === 'urgent' ? 'on urgent' : ''} onClick={() => set({ priority: 'urgent' })}>Urgent</button>
          </div>
        </div>
        <label className="wide">Details
          <textarea className="input" rows={3} value={form.details} placeholder="Why it is needed, which one, where to deliver…" onChange={(e) => set({ details: e.target.value })} />
        </label>
        <div className="wide rq-field">Files (quote, photo, bill)
          {files.length < 10 ? (
            <label className={`rq-drop${over ? ' over' : ''}`}
              onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
              onDrop={(e) => { e.preventDefault(); setOver(false); addFiles(e.dataTransfer.files) }}>
              <CloudUpload size={22} />
              Drop files here or click to choose
              <small>Up to 10 files</small>
              <input type="file" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = '' }} />
            </label>
          ) : null}
          {files.length ? (
            <div className="rq-files">
              {files.map((f, i) => (
                <span key={`${f.name}-${i}`} className="rq-file"><Paperclip size={13} /> {f.name} <small>{fileSize(f.size)}</small>
                  <button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles((l) => l.filter((_, k) => k !== i))}><X size={13} /></button></span>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </Modal>
  )
}

/** A colour and an icon for each step of a request's history */
function stepLook(what: string): { icon: LucideIcon; color: string; bg: string } {
  if (/^Raised/.test(what)) return { icon: Send, color: '#092765', bg: '#e0e7ff' }
  if (/^Passed/.test(what)) return { icon: Send, color: '#b45309', bg: '#fef3c7' }
  if (/^Approved/.test(what)) return { icon: ThumbsUp, color: '#1d4ed8', bg: '#dbeafe' }
  if (/^Rejected/.test(what)) return { icon: XCircle, color: '#b91c1c', bg: '#fee2e2' }
  if (/^Marked done/.test(what)) return { icon: CheckCircle2, color: '#15803d', bg: '#dcfce7' }
  if (/^Cancelled/.test(what)) return { icon: Ban, color: '#64748b', bg: '#f1f5f9' }
  return { icon: Clock3, color: '#475569', bg: '#f1f5f9' }
}

function RequestDetail({ request: r, users, onClose, onChanged }: { request: StaffRequest; users: UserOption[]; onClose: () => void; onChanged: (r: StaffRequest) => void }) {
  const [reply, setReply] = useState('')
  const [passTo, setPassTo] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const open = r.status === 'pending' || r.status === 'approved'
  const passOptions = useMemo<DropdownOption[]>(() => users.filter((u) => u.id !== r.assigned_to && u.id !== r.raised_by).map((u) => ({ value: String(u.id), label: u.name })), [users, r.assigned_to, r.raised_by])

  const act = async (status: RequestStatus, assignedTo?: number) => {
    if (status === 'rejected' && !reply.trim()) { setError('Write why it is rejected.'); return }
    if (status === 'cancelled' && !window.confirm('Cancel this request?')) return
    setBusy(true)
    setError('')
    try {
      const data = await requestsApi.decide(r.id, status, reply.trim(), assignedTo)
      setReply('')
      setPassTo('')
      showSaved(assignedTo ? 'Passed on' : REQUEST_STATUS[data.status].label)
      onChanged(data)
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  return (
    <Modal title={r.title} subtitle={`${r.request_no} · ${REQUEST_CATEGORIES[r.category]}`} size="md" onClose={onClose}
      footer={(
        <>
          {r.can_cancel ? <button type="button" className="btn btn-outline mt-danger" disabled={busy} onClick={() => void act('cancelled')} style={{ marginRight: 'auto' }}><Ban size={15} /> Cancel request</button> : null}
          <button type="button" className="btn btn-outline" onClick={onClose}>Close</button>
        </>
      )}>
      <div className="rq-head">
        <StatusPill status={r.status} />
        <KindChip kind={r.category} />
        {r.priority === 'urgent' ? <span className="rq-urgent" style={{ marginLeft: 0 }}>Urgent</span> : null}
      </div>
      <div className="rq-facts">
        <div className="rq-fact"><span>From</span>{r.raised_by_name ?? '-'}</div>
        <div className="rq-fact"><span>{open ? 'Waiting with' : 'Handled by'}</span>{r.assigned_to_name ?? '-'}</div>
        <div className="rq-fact"><span>Raised on</span>{dmy(r.created_at)}</div>
        <div className="rq-fact"><span>Amount</span>{r.amount !== null ? `₹${money2(r.amount)}` : '-'}</div>
        <div className="rq-fact"><span>Needed by</span>{r.needed_by ? dmy(r.needed_by) : '-'}</div>
        <div className="rq-fact"><span>Files</span>{r.attachments.length || '-'}</div>
      </div>

      {r.details ? <><p className="rq-label">Details</p><p className="rq-text">{r.details}</p></> : null}
      {r.attachments.length ? (
        <>
          <p className="rq-label">Files</p>
          <div className="rq-files">
            {r.attachments.map((f) => (
              <button key={f.file} type="button" className="rq-file" onClick={() => void openRequestFile(r.id, f)}><Paperclip size={13} /> {f.name} <small>{fileSize(f.size)}</small></button>
            ))}
          </div>
        </>
      ) : null}
      {r.reply ? <p className="rq-text rq-reply"><b>Reply:</b> {r.reply}</p> : null}

      <p className="rq-label">Progress</p>
      <ol className="rq-line">
        {r.history.map((h, i) => {
          const look = stepLook(h.what)
          const Icon = look.icon
          return (
            <li key={i}>
              <span className="rq-line__dot" style={{ background: look.bg, color: look.color }}><Icon size={14} /></span>
              <div><b>{h.by}</b> {h.what.toLowerCase()}<small>{whenAt(h.at)}</small>{h.note ? <div className="rq-line__note">{h.note}</div> : null}</div>
            </li>
          )
        })}
        {open ? (
          <li className="next">
            <span className="rq-line__dot"><Clock3 size={14} /></span>
            <div>{r.status === 'pending' ? `Waiting for ${r.assigned_to_name ?? 'a decision'}` : `Approved, waiting to be marked done by ${r.assigned_to_name ?? 'the handler'}`}</div>
          </li>
        ) : null}
      </ol>

      {error ? <p className="hr-error" style={{ marginTop: 10 }}>{error}</p> : null}
      {r.can_decide ? (
        <div className="rq-decide">
          <h4>Your decision</h4>
          <textarea className="input" rows={2} value={reply} placeholder="Reply (needed to reject): e.g. Approved, buy from the usual shop" onChange={(e) => setReply(e.target.value)} />
          <div className="rq-decide__btns">
            {r.status === 'pending' ? (
              <>
                <div className="rq-decide__pass">
                  <Dropdown value={passTo} options={passOptions} searchable ariaLabel="Pass on to" placeholder="Pass on to…" onChange={setPassTo} style={{ width: 190 }} />
                  {passTo ? <button type="button" className="btn btn-outline" disabled={busy} onClick={() => void act('pending', Number(passTo))}><Send size={15} /> Pass on</button> : null}
                </div>
                <button type="button" className="btn btn-outline mt-danger" disabled={busy} onClick={() => void act('rejected')}><X size={15} /> Reject</button>
                <button type="button" className="btn btn-outline" disabled={busy} onClick={() => void act('approved')}><Check size={15} /> Approve</button>
              </>
            ) : null}
            <button type="button" className="btn btn-success" disabled={busy} onClick={() => void act('done')}><CheckCircle2 size={15} /> {r.status === 'pending' ? 'Approve & done' : 'Mark done'}</button>
          </div>
        </div>
      ) : null}
    </Modal>
  )
}
