import { useCallback, useEffect, useMemo, useState } from 'react'
import { Check, CheckCircle2, Paperclip, Plus, Send, X } from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { Modal } from '../components/Modal'
import { Req } from '../components/ui'
import { Select } from '../components/Select'
import { useFormDraft } from '../components/FormDraft'
import { useAddressedRecord } from '../lib/useRecordAddress'
import { showSaved } from '../lib/toast'
import { money2 } from '../lib/bills'
import {
  OPEN_REQUEST_KEY, REQUEST_CATEGORIES, REQUEST_STATUS, openRequestFile, requestsApi,
  type RequestCategory, type RequestInput, type RequestStatus, type StaffRequest,
} from '../lib/requests'

type Scope = 'mine' | 'to_me' | 'all'
type UserOption = { id: number; name: string }

const LAST_TO = 'ncrc-request-to'
const dmy = (iso: string | null | undefined) => (iso ? iso.slice(0, 10).split('-').reverse().join('-') : '')
const fileSize = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`)

function StatusPill({ status }: { status: RequestStatus }) {
  const s = REQUEST_STATUS[status]
  return <span className="badge" style={{ color: s.color, background: s.background }}>{s.label}</span>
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
  const [statusFilter, setStatusFilter] = useState<'open' | 'all'>('open')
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

  const shown = useMemo(() => list.filter((r) => statusFilter === 'all' || r.status === 'pending' || r.status === 'approved'), [list, statusFilter])
  const opened = list.find((r) => r.id === openId) ?? null
  const replace = (r: StaffRequest) => setList((l) => l.map((x) => (x.id === r.id ? r : x)))

  return (
    <div className="page-shell">
      <div className="page-head">
        <div>
          <h1>Requests</h1>
          <p className="page-sub">Ask for an item, a purchase, money, IT help or anything else. It goes to the person you choose to approve.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}><Plus size={16} /> New request</button>
      </div>

      <div className="rq-bar">
        <div className="rq-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={scope === 'mine'} className={scope === 'mine' ? 'active' : ''} onClick={() => { setLoading(true); setScope('mine') }}>My requests</button>
          <button type="button" role="tab" aria-selected={scope === 'to_me'} className={scope === 'to_me' ? 'active' : ''} onClick={() => { setLoading(true); setScope('to_me') }}>
            Sent to me{waiting ? <span className="rq-tabs__n">{waiting}</span> : null}
          </button>
          {admin ? <button type="button" role="tab" aria-selected={scope === 'all'} className={scope === 'all' ? 'active' : ''} onClick={() => { setLoading(true); setScope('all') }}>All</button> : null}
        </div>
        <Select className="input" style={{ width: 170 }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as 'open' | 'all')} aria-label="Show">
          <option value="open">Open ones</option>
          <option value="all">All, also closed</option>
        </Select>
      </div>

      {error ? <p className="hr-error">{error}</p> : null}
      <div className="table-wrap" style={{ overflowX: 'auto' }}>
        <table className="data-table">
          <thead><tr><th>Request No.</th><th>Date</th><th>What</th><th>Kind</th><th>From</th><th>To</th><th>Amount</th><th>Needed by</th><th>Status</th></tr></thead>
          <tbody>
            {loading ? <tr><td colSpan={9} className="dt-empty">Loading…</td></tr>
              : shown.length === 0 ? <tr><td colSpan={9} className="dt-empty">{scope === 'to_me' ? 'No requests waiting for you.' : 'No requests yet. Press New request to ask for something.'}</td></tr>
              : shown.map((r) => (
                <tr key={r.id} className="rq-row" onClick={() => { setOpenId(r.id); showInAddress(r.request_no, true) }}>
                  <td style={{ whiteSpace: 'nowrap' }}><button type="button" className="link-button">{r.request_no}</button>{r.priority === 'urgent' ? <span className="rq-urgent">Urgent</span> : null}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{dmy(r.created_at)}</td>
                  <td style={{ minWidth: 220 }}><strong>{r.title}</strong>{r.attachments.length ? <Paperclip size={12} style={{ marginLeft: 6, color: '#64748b' }} /> : null}</td>
                  <td>{REQUEST_CATEGORIES[r.category]}</td>
                  <td>{r.raised_by_name ?? '-'}</td>
                  <td>{r.assigned_to_name ?? '-'}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{r.amount !== null ? `₹${money2(r.amount)}` : '-'}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{r.needed_by ? dmy(r.needed_by) : '-'}</td>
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
        .rq-bar { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px; margin: 4px 0 12px; }
        .rq-tabs { display: inline-flex; gap: 4px; padding: 4px; border-radius: 12px; background: var(--gray-100, #f1f5f9); }
        .rq-tabs button { display: inline-flex; align-items: center; gap: 6px; padding: 7px 14px; border: 0; border-radius: 9px; background: none; font: inherit; font-size: 0.88rem; font-weight: 600; color: #475569; cursor: pointer; }
        .rq-tabs button.active { background: #fff; color: #0f172a; box-shadow: 0 1px 3px rgba(15, 23, 42, 0.12); }
        .rq-tabs__n { min-width: 18px; padding: 0 6px; border-radius: 999px; background: #ef4444; color: #fff; font-size: 0.7rem; line-height: 18px; text-align: center; }
        .rq-row { cursor: pointer; }
        .rq-urgent { margin-left: 6px; padding: 1px 7px; border-radius: 999px; background: #fee2e2; color: #b91c1c; font-size: 0.68rem; font-weight: 700; }
        .rq-form { display: grid; grid-template-columns: 1fr 1fr; gap: 12px 14px; }
        .rq-form label { display: flex; flex-direction: column; gap: 5px; font-size: 0.85rem; font-weight: 600; }
        .rq-form .wide { grid-column: 1 / -1; }
        .rq-files { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
        .rq-file { display: inline-flex; align-items: center; gap: 6px; padding: 4px 6px 4px 10px; border: 1px solid #e2e8f0; border-radius: 8px; font-size: 0.82rem; background: #fff; }
        .rq-file button { border: 0; background: none; cursor: pointer; color: #64748b; display: inline-grid; place-items: center; }
        .rq-facts { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px 16px; font-size: 0.88rem; }
        .rq-facts span { display: block; color: #64748b; font-size: 0.7rem; font-weight: 600; text-transform: uppercase; margin-bottom: 2px; }
        .rq-text { margin: 14px 0 0; padding: 10px 12px; border-radius: 8px; background: #f8fafc; white-space: pre-wrap; font-size: 0.9rem; }
        .rq-history { list-style: none; margin: 14px 0 0; padding: 0; display: grid; gap: 8px; font-size: 0.84rem; }
        .rq-history li { padding-left: 12px; border-left: 2px solid #e2e8f0; }
        .rq-history small { color: #64748b; }
        .rq-decide { display: grid; gap: 8px; margin-top: 16px; padding: 12px 14px; border: 1px solid #e2e8f0; border-radius: 10px; background: #f8fafc; }
        .rq-decide__btns { display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; }
        @media (max-width: 620px) { .rq-form, .rq-facts { grid-template-columns: 1fr; } }
      `}</style>
    </div>
  )
}

function RequestForm({ users, onClose, onSaved }: { users: UserOption[]; onClose: () => void; onSaved: (r: StaffRequest) => void }) {
  const [form, setForm] = useState<RequestInput>(() => {
    const last = Number(localStorage.getItem(LAST_TO))
    return { category: 'item', title: '', details: '', amount: '', needed_by: '', priority: 'normal', assigned_to: last || null }
  })
  const [files, setFiles] = useState<File[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = (patch: Partial<RequestInput>) => setForm((f) => ({ ...f, ...patch }))
  // What is typed is kept on this device until it is sent (closing the app or Back keeps it)
  const draft = useFormDraft('request:new', form, setForm, { files: true })
  const toKnown = users.some((u) => u.id === form.assigned_to)

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.title.trim()) { setError('Write what you need.'); return }
    if (!form.assigned_to || !toKnown) { setError('Choose who the request goes to.'); return }
    setSaving(true)
    setError('')
    try {
      const r = await requestsApi.create(form, files)
      localStorage.setItem(LAST_TO, String(form.assigned_to))
      draft.clear()
      onSaved(r)
    } catch (err) { setError((err as Error).message); setSaving(false) }
  }

  return (
    <Modal title="New request" size="md" onClose={onClose} onSubmit={save} saving={saving} saveLabel="Send request">
      {draft.banner}
      {error ? <p className="hr-error">{error}</p> : null}
      <div className="rq-form">
        <label className="wide">What do you need?<Req />
          <input className="input" autoFocus maxLength={255} value={form.title} placeholder="e.g. 2 new cube moulds for the lab" onChange={(e) => set({ title: e.target.value })} />
        </label>
        <label>Kind
          <Select className="input" value={form.category} onChange={(e) => set({ category: e.target.value as RequestCategory })}>
            {(Object.keys(REQUEST_CATEGORIES) as RequestCategory[]).map((k) => <option key={k} value={k}>{REQUEST_CATEGORIES[k]}</option>)}
          </Select>
        </label>
        <label>Send to<Req />
          <Select className="input" value={toKnown ? String(form.assigned_to) : ''} onChange={(e) => set({ assigned_to: e.target.value ? Number(e.target.value) : null })}>
            <option value="">Choose the manager / person</option>
            {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </Select>
        </label>
        <label>Amount (₹, optional)
          <input className="input" inputMode="decimal" value={form.amount} placeholder="e.g. 4500" onChange={(e) => set({ amount: e.target.value })} />
        </label>
        <label>Needed by (optional)
          <input className="input" type="date" value={form.needed_by} onChange={(e) => set({ needed_by: e.target.value })} />
        </label>
        <label className="wide">Details
          <textarea className="input" rows={4} value={form.details} placeholder="Why it is needed, which one, where to deliver…" onChange={(e) => set({ details: e.target.value })} />
        </label>
        <label className="wide" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, fontWeight: 500 }}>
          <input type="checkbox" checked={form.priority === 'urgent'} onChange={(e) => set({ priority: e.target.checked ? 'urgent' : 'normal' })} /> Urgent
        </label>
        <div className="wide rq-files">
          {files.map((f, i) => (
            <span key={`${f.name}-${i}`} className="rq-file"><Paperclip size={13} /> {f.name} <small>{fileSize(f.size)}</small>
              <button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles((l) => l.filter((_, k) => k !== i))}><X size={13} /></button></span>
          ))}
          {files.length < 10 ? (
            <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer', flexDirection: 'row' }}>
              <Paperclip size={14} /> Attach files (quote, photo, bill)
              <input type="file" multiple hidden onChange={(e) => { setFiles((l) => [...l, ...Array.from(e.target.files ?? [])].slice(0, 10)); e.target.value = '' }} />
            </label>
          ) : null}
        </div>
      </div>
    </Modal>
  )
}

function RequestDetail({ request: r, users, onClose, onChanged }: { request: StaffRequest; users: UserOption[]; onClose: () => void; onChanged: (r: StaffRequest) => void }) {
  const [reply, setReply] = useState('')
  const [passTo, setPassTo] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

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
    <Modal title={r.title} subtitle={`${r.request_no} · ${REQUEST_CATEGORIES[r.category]}`} size="md" onClose={onClose} footer={null}>
      <div className="rq-facts">
        <div><span>Status</span><StatusPill status={r.status} />{r.priority === 'urgent' ? <span className="rq-urgent">Urgent</span> : null}</div>
        <div><span>From</span>{r.raised_by_name}</div>
        <div><span>With</span>{r.assigned_to_name}</div>
        <div><span>Raised on</span>{dmy(r.created_at)}</div>
        <div><span>Amount</span>{r.amount !== null ? `₹${money2(r.amount)}` : '-'}</div>
        <div><span>Needed by</span>{r.needed_by ? dmy(r.needed_by) : '-'}</div>
      </div>
      {r.details ? <p className="rq-text">{r.details}</p> : null}
      {r.attachments.length ? (
        <div className="rq-files" style={{ marginTop: 12 }}>
          {r.attachments.map((f) => (
            <button key={f.file} type="button" className="rq-file" onClick={() => void openRequestFile(r.id, f)}><Paperclip size={13} /> {f.name} <small>{fileSize(f.size)}</small></button>
          ))}
        </div>
      ) : null}
      {r.reply ? <p className="rq-text" style={{ background: '#eff6ff' }}><b>Reply:</b> {r.reply}</p> : null}
      <ol className="rq-history">
        {r.history.map((h, i) => (
          <li key={i}><b>{h.by}</b> {h.what.toLowerCase()} <small>· {new Date(h.at).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit' })}</small>{h.note ? <div>{h.note}</div> : null}</li>
        ))}
      </ol>
      {error ? <p className="hr-error" style={{ marginTop: 10 }}>{error}</p> : null}
      {r.can_decide ? (
        <div className="rq-decide">
          <textarea className="input" rows={2} value={reply} placeholder="Reply (needed to reject): e.g. Approved, buy from the usual shop" onChange={(e) => setReply(e.target.value)} />
          <div className="rq-decide__btns">
            {r.status === 'pending' ? (
              <>
                <Select className="input" style={{ width: 190 }} value={passTo} onChange={(e) => setPassTo(e.target.value)} aria-label="Pass on to">
                  <option value="">Pass on to…</option>
                  {users.filter((u) => u.id !== r.assigned_to && u.id !== r.raised_by).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                </Select>
                {passTo ? <button type="button" className="btn btn-outline" disabled={busy} onClick={() => void act('pending', Number(passTo))}><Send size={15} /> Pass on</button> : null}
                <button type="button" className="btn btn-outline mt-danger" disabled={busy} onClick={() => void act('rejected')}><X size={15} /> Reject</button>
                <button type="button" className="btn btn-outline" disabled={busy} onClick={() => void act('approved')}><Check size={15} /> Approve</button>
              </>
            ) : null}
            <button type="button" className="btn btn-success" disabled={busy} onClick={() => void act('done')}><CheckCircle2 size={15} /> {r.status === 'pending' ? 'Approve & done' : 'Mark done'}</button>
          </div>
        </div>
      ) : null}
      <div className="rq-decide__btns" style={{ marginTop: 14 }}>
        {r.can_cancel ? <button type="button" className="btn btn-outline mt-danger" disabled={busy} onClick={() => void act('cancelled')}>Cancel request</button> : null}
        <button type="button" className="btn btn-primary" onClick={onClose}>Close</button>
      </div>
    </Modal>
  )
}
