import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { Check, CheckCircle2, Clock, Download, History, IndianRupee, Pencil, Plus, Printer, Trash2, Undo2, X } from 'lucide-react'
import { AttendanceDayEditor } from '../components/AttendanceDayEditor'
import { DateInput } from '../components/DateInput'
import { Modal } from '../components/Modal'
import { dmy, downloadCsv, monthName, thisMonth, todayIso, weekday } from '../lib/hr'
import {
  PAY_CODES, codeStyle, inWords, pmcGroups, rupees, salaryApi,
  type AdvanceRow, type Bank, type CtcList, type CtcRequest, type CtcRow, type CutRow, type PayCode, type SalaryDay, type SalaryMonth, type SalaryRow,
} from '../lib/salary'
import { showSaved } from '../lib/toast'
import { useFormDraft } from '../components/FormDraft'

export type SalaryView = 'salary' | 'salary_advances' | 'salary_ctc'

/** Salary (full admins): the monthly sheet from attendance, advances, and the fixed CTC. */
export function SalaryPage({ view }: { view: SalaryView }) {
  if (view === 'salary_advances') return <Advances />
  if (view === 'salary_ctc') return <FixedCtc />
  return <Sheet />
}

const print = (landscape: boolean) => {
  const page = document.createElement('style')
  page.textContent = `@page { size: A4 ${landscape ? 'landscape' : 'portrait'}; margin: 8mm; }`
  document.head.append(page)
  document.body.classList.add('printing-register')
  window.print()
  document.body.classList.remove('printing-register')
  page.remove()
}

const num = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))

// ─── Monthly sheet ───────────────────────────────────────────────────────

function Sheet() {
  const [month, setMonth] = useState(thisMonth)
  const [sheet, setSheet] = useState<SalaryMonth | null>(null)
  const [error, setError] = useState('')
  const [part, setPart] = useState<'salary' | 'attendance'>('salary')
  const [detail, setDetail] = useState<SalaryRow | null>(null)
  const [cutFor, setCutFor] = useState<SalaryRow | null>(null)
  const [editing, setEditing] = useState<{ row: SalaryRow; day: SalaryDay } | null>(null)
  const [reload, setReload] = useState(0)
  const [sendingBack, setSendingBack] = useState(false)
  const [approving, setApproving] = useState(false)

  useEffect(() => {
    let current = true
    salaryApi.month(month).then((d) => { if (current) { setSheet(d); setError('') } }).catch((e: Error) => { if (current) setError(e.message) })
    return () => { current = false }
  }, [month, reload])

  const users = sheet?.users ?? []
  const approved = sheet?.approval?.status === 'approved'
  const canCut = Boolean(sheet?.is_admin) && !approved
  const approve = () => {
    if (!window.confirm(`Approve the salary of ${monthName(month)}? The sheet is locked as it is now.`)) return
    setApproving(true)
    salaryApi.approve(month).then(() => { showSaved('Approved'); setReload((n) => n + 1) }).catch((e: Error) => setError(e.message)).finally(() => setApproving(false))
  }
  const paid = users.filter((u) => u.ctc !== null)
  const sum = (pick: (u: SalaryRow) => number | null) => paid.reduce((t, u) => t + (pick(u) ?? 0), 0)
  const days = users[0]?.days ?? []

  const excel = () => {
    if (!sheet) return
    downloadCsv(`Salary ${monthName(month)}`, [
      [`NAMOTECH CON. JAIPUR · Salary · ${monthName(month)}`],
      ['S.N.', 'Name', 'Designation', 'A/C No.', 'IFSC', 'Bank', 'Present', 'Half day', 'EL', 'EH', 'WO', 'Absent', 'Pay days', 'CTC', 'Basic (fixed)', 'HRA (fixed)', 'Variable (fixed)', 'Basic', 'HRA', 'Variable', 'Earned', 'Advance cut', 'Net', 'Net in words', 'Advance left'],
      ...users.map((u, i) => [
        i + 1, u.name, u.designation ?? '', u.bank.account_no ?? '', u.bank.ifsc ?? '', u.bank.bank_name ?? '',
        u.count.P, u.count.H, u.count.EL, u.count.EH, u.count.WO, u.count.A, u.pay_days,
        u.ctc ?? '', u.fixed?.basic ?? '', u.fixed?.hra ?? '', u.fixed?.variable ?? '',
        u.basic ?? '', u.hra ?? '', u.variable ?? '', u.earned ?? '', u.advance_cut || '', u.net ?? '', u.net !== null ? inWords(u.net) : '', u.advance_left || '',
      ]),
      [],
      ['', 'Attendance'],
      ['S.N.', 'Name', ...days.map((d) => Number(d.date.slice(8)))],
      ...users.map((u, i) => [i + 1, u.name, ...u.days.map((d) => d.code ?? '')]),
    ])
  }

  return (
    <section className="surface">
      <div className="hr-bar">
        <input className="input" type="month" aria-label="Month" value={month} onChange={(e) => setMonth(e.target.value || thisMonth())} />
        <div className="tab-nav" style={{ margin: 0 }}>
          <button type="button" className={`tab-btn${part === 'salary' ? ' active' : ''}`} onClick={() => setPart('salary')}>Salary</button>
          <button type="button" className={`tab-btn${part === 'attendance' ? ' active' : ''}`} onClick={() => setPart('attendance')}>Attendance</button>
        </div>
        <span className="hr-bar__grow" />
        <button type="button" className="btn btn-outline" disabled={!users.length} onClick={excel}><Download size={15} /> Excel</button>
        <button type="button" className="btn btn-outline" disabled={!users.length} onClick={() => print(true)}><Printer size={15} /> Print</button>
      </div>
      {error ? <p className="hr-error">{error}</p> : null}
      {sheet?.before_start ? (
        <p className="hr-note hr-note--warn">Preview only. Salary is worked out in the app from {monthName(sheet.start)}; earlier months are in the Excel file, and days before attendance was kept in the app show as A.</p>
      ) : null}

      {sheet && !sheet.before_start && (sheet.complete || sheet.approval) ? (
        <div className={`hr-note ${approved ? 'hr-note--ok' : sheet.approval?.status === 'changes' ? 'hr-note--warn' : ''}`} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
          {approved ? <CheckCircle2 size={16} /> : sheet.approval ? <Undo2 size={16} /> : <Clock size={16} />}
          <span style={{ flex: 1, minWidth: 200 }}>
            {approved
              ? <>Approved by <b>{sheet.approval?.by ?? '?'}</b>{sheet.approval?.at ? ` on ${dmy(sheet.approval.at.slice(0, 10))}` : ''}. Locked: attendance, advance cuts and CTC of this month cannot be changed.</>
              : sheet.approval?.status === 'changes'
                ? <>Sent back for change by <b>{sheet.approval.by ?? '?'}</b>: “{sheet.approval.note}”</>
                : 'Waiting for approval.'}
          </span>
          {sheet.can_approve ? <>
            {!approved ? <button type="button" className="btn btn-primary" disabled={!sheet.complete || approving} onClick={approve}><CheckCircle2 size={15} /> {approving ? 'Approving…' : 'Approve'}</button> : null}
            <button type="button" className="btn btn-outline" onClick={() => setSendingBack(true)}><Undo2 size={15} /> {approved ? 'Reopen for change' : 'Send back for change'}</button>
          </> : null}
        </div>
      ) : null}
      {sendingBack ? <SendBackModal month={month} onClose={() => setSendingBack(false)} onSaved={() => { setSendingBack(false); setReload((n) => n + 1) }} /> : null}


      <div className="hr-scroll print-area">
        <p className="print-title">NAMOTECH CON. JAIPUR · {part === 'salary' ? 'Salary' : 'Attendance'} · {monthName(month)}</p>
        {part === 'salary' ? (
          <table className="data-table salary-table">
            <thead>
              <tr>
                <th rowSpan={2}>S.N.</th><th rowSpan={2} className="salary-name">Name</th><th rowSpan={2}>A/C No.</th><th rowSpan={2}>IFSC</th><th rowSpan={2}>Bank Name</th><th rowSpan={2}>Designation</th>
                <th rowSpan={2} className="num">Days</th><th rowSpan={2} className="num">CTC</th>
                <th colSpan={3} className="salary-group">Fixed</th><th colSpan={3} className="salary-group">This month</th>
                <th rowSpan={2} className="num">Advance cut</th><th rowSpan={2} className="num salary-net">Net</th><th rowSpan={2} className="num">Advance left</th>
              </tr>
              <tr><th className="num">Basic</th><th className="num">HRA</th><th className="num">Variable</th><th className="num">Basic</th><th className="num">HRA</th><th className="num">Variable</th></tr>
            </thead>
            <tbody>
              {users.map((u, i) => (
                <tr key={u.user_id}>
                  <td>{i + 1}</td>
                  <td className="salary-name"><button type="button" className="hr-link" title="Show day by day" onClick={() => setDetail(u)}>{u.name}</button></td>
                  <td>{u.bank.account_no ?? ''}</td>
                  <td>{u.bank.ifsc ?? ''}</td>
                  <td>{u.bank.bank_name ?? ''}</td>
                  <td>{u.designation ?? ''}</td>
                  <td className="num" title={(['P', 'H', 'EL', 'EH', 'WO', 'A'] as PayCode[]).map((c) => `${c} ${u.count[c]}`).join(' · ')}><b>{num(u.pay_days)}</b></td>
                  {u.ctc === null ? (
                    <td colSpan={10} className="hr-muted">No fixed CTC for this user (set it in Salary → Fixed CTC)</td>
                  ) : (
                    <>
                      <td className="num">{rupees(u.ctc, 2)}</td>
                      <td className="num">{rupees(u.fixed?.basic, 2)}</td>
                      <td className="num">{rupees(u.fixed?.hra, 2)}</td>
                      <td className="num">{rupees(u.fixed?.variable, 2)}</td>
                      <td className="num">{rupees(u.basic, 2)}</td>
                      <td className="num">{rupees(u.hra, 2)}</td>
                      <td className="num">{rupees(u.variable, 2)}</td>
                      <td className="num">
                        {canCut
                          ? <button type="button" className="hr-link" title="Advance to take back from this month" onClick={() => setCutFor(u)}>{u.advance_cut ? rupees(u.advance_cut, 2) : '—'}</button>
                          : u.advance_cut ? rupees(u.advance_cut, 2) : '—'}
                      </td>
                      <td className="num salary-net">{rupees(u.net, 2)}</td>
                      <td className="num">{u.advance_left ? rupees(u.advance_left, 2) : '—'}</td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
            {paid.length ? (
              <tfoot>
                <tr>
                  <td colSpan={7}>Total</td>
                  <td className="num">{rupees(sum((u) => u.ctc), 2)}</td>
                  <td className="num">{rupees(sum((u) => u.fixed?.basic ?? 0), 2)}</td><td className="num">{rupees(sum((u) => u.fixed?.hra ?? 0), 2)}</td><td className="num">{rupees(sum((u) => u.fixed?.variable ?? 0), 2)}</td>
                  <td className="num">{rupees(sum((u) => u.basic), 2)}</td><td className="num">{rupees(sum((u) => u.hra), 2)}</td><td className="num">{rupees(sum((u) => u.variable), 2)}</td>
                  <td className="num">{rupees(sum((u) => u.advance_cut), 2)}</td>
                  <td className="num salary-net">{rupees(sum((u) => u.net), 2)}</td><td className="num">{rupees(paid.reduce((t, u) => t + u.advance_left, 0), 2)}</td>
                </tr>
              </tfoot>
            ) : null}
          </table>
        ) : (
          <table className="hr-register salary-grid">
            <thead>
              <tr><th className="date">Name</th>{days.map((d) => <th key={d.date} title={weekday(d.date)}>{Number(d.date.slice(8))}<small>{weekday(d.date).slice(0, 2)}</small></th>)}<th>Pay days</th></tr>
            </thead>
            <tbody>
              {pmcGroups(users).map((g) => <Fragment key={g.title ?? 'all'}>
                {g.title ? <tr className="salary-grid__group"><td colSpan={days.length + 2}>{g.title}</td></tr> : null}
                {g.users.map((u) => (
                <tr key={u.user_id}>
                  <td className="date"><button type="button" className="hr-link" onClick={() => setDetail(u)}>{u.name}</button></td>
                  {u.days.map((d) => {
                    const s = codeStyle(d.code)
                    const canClick = Boolean(sheet?.can_edit) && u.user_id !== sheet?.me && d.date <= todayIso()
                    return (
                      <td key={d.date} title={[dmy(d.date), d.note, d.marked ? `marked: ${d.marked.reason}` : ''].filter(Boolean).join(' · ')}>
                        {canClick
                          ? <button type="button" className={`salary-cell${d.marked ? ' salary-cell--marked' : ''}`} style={{ color: s.color, background: s.background }} onClick={() => setEditing({ row: u, day: d })}>{d.code ?? '·'}</button>
                          : <b className={d.marked ? 'salary-cell--marked' : undefined} style={{ color: s.color, background: s.background }}>{d.code ?? '·'}</b>}
                      </td>
                    )
                  })}
                  <td><b>{num(u.pay_days)}</b></td>
                </tr>
                ))}
              </Fragment>)}
            </tbody>
          </table>
        )}
      </div>
      <Legend />

      {detail && sheet ? <DayModal row={detail} sheet={sheet} onClose={() => setDetail(null)} /> : null}
      {editing && sheet ? (
        <AttendanceDayEditor userId={editing.row.user_id} name={editing.row.name} day={editing.day} month={month} leaveTypes={sheet.leave_types}
          onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setReload((n) => n + 1) }} />
      ) : null}
      {cutFor ? <CutModal row={cutFor} month={month} onClose={() => setCutFor(null)} onSaved={() => { setCutFor(null); setReload((n) => n + 1) }} /> : null}
    </section>
  )
}

function Legend() {
  return (
    <p className="hr-muted salary-legend">
      {PAY_CODES.map((c) => <span key={c.code}><b style={{ color: c.color, background: c.background }}>{c.code}</b> {c.label} ({c.pay})</span>)}
      <span>Earned = CTC ÷ days in month × pay days; Basic 40%, HRA 20%, Variable 40%. Net = Earned − advance cut.</span>
    </p>
  )
}

function DayModal({ row, sheet, onClose }: { row: SalaryRow; sheet: SalaryMonth; onClose: () => void }) {
  return (
    <Modal title={row.name} subtitle={`${monthName(sheet.month)} · ${num(row.pay_days)} pay days of ${sheet.days_in_month}`} onClose={onClose} size="lg" footer={null}>
      <div className="salary-days">
        {row.days.map((d) => {
          const s = codeStyle(d.code)
          return (
            <div key={d.date} className="salary-day" style={{ borderColor: s.background }}>
              <small>{weekday(d.date)} {Number(d.date.slice(8))}</small>
              <b style={{ color: s.color, background: s.background }}>{d.code ?? '·'}</b>
              {d.note ? <span title={d.note}>{d.note}</span> : null}
            </div>
          )
        })}
      </div>
      {row.ctc !== null && row.fixed ? (
        <table className="data-table" style={{ marginTop: 16 }}>
          <thead><tr><th /><th className="num">Fixed (month)</th><th className="num">This month</th></tr></thead>
          <tbody>
            <tr><td>Basic {row.fixed.basic_pct}%</td><td className="num">{rupees(row.fixed.basic, 2)}</td><td className="num">{rupees(row.basic, 2)}</td></tr>
            <tr><td>HRA {row.fixed.hra_pct}%</td><td className="num">{rupees(row.fixed.hra, 2)}</td><td className="num">{rupees(row.hra, 2)}</td></tr>
            <tr><td>Variable {row.fixed.variable_pct}%</td><td className="num">{rupees(row.fixed.variable, 2)}</td><td className="num">{rupees(row.variable, 2)}</td></tr>
            <tr><td><b>CTC / Earned</b></td><td className="num"><b>{rupees(row.ctc)}</b></td><td className="num"><b>{rupees(row.earned, 2)}</b></td></tr>
            <tr><td>Advance cut</td><td /><td className="num">− {rupees(row.advance_cut)}</td></tr>
            <tr><td><b>Net</b></td><td /><td className="num"><b>{rupees(row.net, 2)}</b></td></tr>
          </tbody>
        </table>
      ) : null}
      {row.net !== null ? <p className="hr-muted" style={{ marginTop: 8 }}>{inWords(row.net)}</p> : null}
    </Modal>
  )
}

function SendBackModal({ month, onClose, onSaved }: { month: string; onClose: () => void; onSaved: () => void }) {
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  // Kept on this device until saved
  const draft = useFormDraft(`salary-send-back:${month}`, note, setNote)

  const save = () => {
    setSaving(true)
    salaryApi.sendBack(month, note.trim())
      .then(() => { draft.clear(); showSaved('Sent back'); onSaved() })
      .catch((e: Error) => { setError(e.message); setSaving(false) })
  }

  return (
    <Modal title="Send back for change" subtitle={monthName(month)} onClose={onClose} size="sm" onSave={save} saving={saving} saveDisabled={!note.trim()} saveLabel="Send back">
      {draft.banner}
      <p className="hr-muted" style={{ marginTop: 0 }}>The full admins are told. The month opens again for changes and needs approval again.</p>
      <label className="form-label" htmlFor="send-back-note">What should be changed?</label>
      <textarea id="send-back-note" className="input" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} autoFocus />
      {error ? <p className="hr-error" style={{ marginTop: 8 }}>{error}</p> : null}
    </Modal>
  )
}

function CutModal({ row, month, onClose, onSaved }: { row: SalaryRow; month: string; onClose: () => void; onSaved: () => void }) {
  const [amount, setAmount] = useState(row.advance_cut ? String(row.advance_cut) : '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const available = row.advance_left + row.advance_cut
  const draft = useFormDraft(`salary-cut:${month}-${row.user_id}`, amount, setAmount)

  const save = () => {
    setSaving(true)
    salaryApi.setCut({ user_id: row.user_id, month, amount: Number(amount) || 0 })
      .then(() => { draft.clear(); showSaved(); onSaved() })
      .catch((e: Error) => { setError(e.message); setSaving(false) })
  }

  return (
    <Modal title={`Advance cut · ${row.name}`} subtitle={monthName(month)} onClose={onClose} size="sm" onSave={save} saving={saving}>
      {draft.banner}
      <p className="hr-muted" style={{ marginTop: 0 }}>Advance still to take back: <b>{rupees(available, 2)}</b>. Earned this month: <b>{rupees(row.earned)}</b>. Leave empty or 0 to take nothing back this month.</p>
      <label className="form-label" htmlFor="cut-amount">Take back from this month (₹)</label>
      <input id="cut-amount" className="input" type="number" min={0} step="1" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
      {error ? <p className="hr-error" style={{ marginTop: 8 }}>{error}</p> : null}
    </Modal>
  )
}

// ─── Advances ────────────────────────────────────────────────────────────

function Advances() {
  const [list, setList] = useState<{ given: AdvanceRow[]; cuts: CutRow[] }>({ given: [], cuts: [] })
  const [people, setPeople] = useState<Array<{ user_id: number; name: string }>>([])
  const [error, setError] = useState('')
  const [adding, setAdding] = useState(false)

  const load = useCallback(() => {
    salaryApi.advances().then((d) => { setList(d); setError('') }).catch((e: Error) => setError(e.message))
  }, [])
  useEffect(() => {
    load()
    salaryApi.month(thisMonth()).then((m) => setPeople(m.users.map((u) => ({ user_id: u.user_id, name: u.name })))).catch(() => undefined)
  }, [load])

  const balances = useMemo(() => {
    const map = new Map<number, { name: string; given: number; taken: number }>()
    for (const a of list.given) { const b = map.get(a.user_id) ?? { name: a.name, given: 0, taken: 0 }; b.given += a.amount; map.set(a.user_id, b) }
    for (const c of list.cuts) { const b = map.get(c.user_id) ?? { name: c.name, given: 0, taken: 0 }; b.taken += c.amount; map.set(c.user_id, b) }
    return [...map.entries()].map(([id, b]) => ({ id, ...b, left: b.given - b.taken })).sort((a, b) => b.left - a.left)
  }, [list])

  const remove = (a: AdvanceRow) => {
    if (!window.confirm(`Remove the advance of ${rupees(a.amount)} given to ${a.name} on ${dmy(a.date)}?`)) return
    salaryApi.removeAdvance(a.id).then(() => { showSaved('Removed'); load() }).catch((e: Error) => window.alert(e.message))
  }

  return (
    <section className="surface">
      <div className="hr-bar">
        <p className="hr-muted" style={{ margin: 0 }}>Money given ahead of salary. Take it back month by month from the Advance cut column of the salary sheet.</p>
        <span className="hr-bar__grow" />
        <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}><Plus size={15} /> Advance given</button>
      </div>
      {error ? <p className="hr-error">{error}</p> : null}

      <h3 className="salary-h">Balance</h3>
      <div className="hr-scroll">
        <table className="data-table">
          <thead><tr><th>Name</th><th className="num">Given</th><th className="num">Taken back</th><th className="num">Left</th></tr></thead>
          <tbody>
            {balances.length ? balances.map((b) => (
              <tr key={b.id}><td>{b.name}</td><td className="num">{rupees(b.given, 2)}</td><td className="num">{rupees(b.taken, 2)}</td><td className="num"><b>{rupees(b.left, 2)}</b></td></tr>
            )) : <tr><td colSpan={4} className="hr-muted">No advances yet.</td></tr>}
          </tbody>
        </table>
      </div>

      <h3 className="salary-h">Advances given</h3>
      <div className="hr-scroll">
        <table className="data-table">
          <thead><tr><th>Date</th><th>Name</th><th className="num">Amount</th><th>Note</th><th>Entered by</th><th /></tr></thead>
          <tbody>
            {list.given.length ? list.given.map((a) => (
              <tr key={a.id}>
                <td>{dmy(a.date)}</td><td>{a.name}</td><td className="num">{rupees(a.amount, 2)}</td><td>{a.note ?? ''}</td><td>{a.by ?? ''}</td>
                <td><button type="button" className="btn btn-sm btn-outline" title="Remove (entered by mistake)" onClick={() => remove(a)}><Trash2 size={14} /></button></td>
              </tr>
            )) : <tr><td colSpan={6} className="hr-muted">None.</td></tr>}
          </tbody>
        </table>
      </div>

      <h3 className="salary-h">Taken back from salary</h3>
      <div className="hr-scroll">
        <table className="data-table">
          <thead><tr><th>Month</th><th>Name</th><th className="num">Amount</th></tr></thead>
          <tbody>
            {list.cuts.length ? list.cuts.map((c) => <tr key={`${c.user_id}-${c.month}`}><td>{monthName(c.month)}</td><td>{c.name}</td><td className="num">{rupees(c.amount, 2)}</td></tr>)
              : <tr><td colSpan={3} className="hr-muted">None.</td></tr>}
          </tbody>
        </table>
      </div>

      {adding ? <AddAdvance people={people} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); load() }} /> : null}
    </section>
  )
}

function AddAdvance({ people, onClose, onSaved }: { people: Array<{ user_id: number; name: string }>; onClose: () => void; onSaved: () => void }) {
  const [userId, setUserId] = useState('')
  const [date, setDate] = useState(todayIso)
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const draft = useFormDraft('salary-advance:new', { userId, date, amount, note }, (v) => { setUserId(v.userId); setDate(v.date); setAmount(v.amount); setNote(v.note) })

  const save = () => {
    if (!userId || !(Number(amount) > 0)) { setError('Choose the person and enter the amount.'); return }
    setSaving(true)
    salaryApi.addAdvance({ user_id: Number(userId), date, amount: Number(amount), note: note.trim() || null })
      .then(() => { draft.clear(); showSaved(); onSaved() })
      .catch((e: Error) => { setError(e.message); setSaving(false) })
  }

  return (
    <Modal title="Advance given" onClose={onClose} size="sm" onSave={save} saving={saving}>
      {draft.banner}
      <div className="form-group">
        <label className="form-label" htmlFor="adv-user">Person</label>
        <select id="adv-user" className="input" value={userId} onChange={(e) => setUserId(e.target.value)}>
          <option value="">Choose…</option>
          {people.map((p) => <option key={p.user_id} value={p.user_id}>{p.name}</option>)}
        </select>
      </div>
      <div className="form-group">
        <label className="form-label">Date</label>
        <DateInput value={date} ariaLabel="Date" onChange={(d) => { if (d) setDate(d) }} />
      </div>
      <div className="form-group">
        <label className="form-label" htmlFor="adv-amount">Amount (₹)</label>
        <input id="adv-amount" className="input" type="number" min={1} step="1" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </div>
      <div className="form-group">
        <label className="form-label" htmlFor="adv-note">Note</label>
        <input id="adv-note" className="input" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      {error ? <p className="hr-error">{error}</p> : null}
    </Modal>
  )
}

// ─── Fixed CTC ───────────────────────────────────────────────────────────

const STATUS_PILL: Record<CtcRequest['status'], { text: string; bg: string; fg: string }> = {
  pending: { text: 'Waiting', bg: '#fef3c7', fg: '#92400e' },
  approved: { text: 'Approved', bg: '#dcfce7', fg: '#166534' },
  rejected: { text: 'Rejected', bg: '#fee2e2', fg: '#991b1b' },
}
const ctcWhen = (r: { from_month: string | null }) => (r.from_month ? `from ${monthName(r.from_month)}` : 'first CTC')

function FixedCtc() {
  const [list, setList] = useState<CtcList>({ rows: [], without: [], can_change: false, is_super: false, pending: {} })
  const [requests, setRequests] = useState<{ rows: CtcRequest[]; can_decide: boolean }>({ rows: [], can_decide: false })
  const [error, setError] = useState('')
  const [bankFor, setBankFor] = useState<BankTarget | null>(null)
  const [ctcFor, setCtcFor] = useState<{ user_id: number; name: string; row: CtcRow | null } | null>(null)
  const [open, setOpen] = useState<number | null>(null)
  const [busy, setBusy] = useState<number | null>(null)
  const load = useCallback(() => {
    Promise.all([salaryApi.structures(), salaryApi.ctcRequests()])
      .then(([d, r]) => { setList(d); setRequests(r); setError('') })
      .catch((e: Error) => setError(e.message))
  }, [])
  useEffect(load, [load])

  const decide = (r: CtcRequest, approve: boolean) => {
    let remark = ''
    if (approve) {
      if (!window.confirm(`Approve ${rupees(r.ctc)} a month for ${r.name} (${ctcWhen(r)})?`)) return
    } else {
      const answer = window.prompt(`Reject the CTC of ${r.name}? Reason (optional):`, '')
      if (answer === null) return
      remark = answer.trim()
    }
    setBusy(r.id)
    salaryApi.decideCtc(r.id, approve, remark)
      .then((res) => { showSaved(res.message); load() })
      .catch((e: Error) => setError(e.message))
      .finally(() => setBusy(null))
  }
  const waiting = requests.rows.filter((r) => r.status === 'pending')
  const decided = requests.rows.filter((r) => r.status !== 'pending')

  return (
    <section className="surface">
      {error ? <p className="hr-error">{error}</p> : null}

      {waiting.length ? (
        <div className="hr-note hr-note--warn" style={{ display: 'block' }}>
          <b>{list.is_super ? 'Waiting for your approval' : 'Waiting for the super admin'} ({waiting.length})</b>
          {waiting.map((r) => (
            <div key={r.id} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 8 }}>
              <span style={{ flex: 1, minWidth: 220 }}>
                <b>{r.name}</b> · {rupees(r.ctc)} / month · {ctcWhen(r)}
                <small className="hr-muted" style={{ display: 'block' }}>Set by {r.by ?? '?'} on {dmy(r.at)}{r.note ? ` · ${r.note}` : ''}</small>
              </span>
              {requests.can_decide ? (
                <span style={{ whiteSpace: 'nowrap' }}>
                  <button type="button" className="btn btn-sm btn-primary" disabled={busy === r.id} onClick={() => decide(r, true)}><Check size={14} /> Approve</button>{' '}
                  <button type="button" className="btn btn-sm btn-outline" disabled={busy === r.id} onClick={() => decide(r, false)}><X size={14} /> Reject</button>
                </span>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      <div className="hr-scroll">
        <table className="data-table">
          <thead>
            <tr><th>Name</th><th>Designation</th><th className="num">CTC / month</th><th className="num">Basic</th><th className="num">HRA</th><th className="num">Variable</th><th>A/C No.</th><th>IFSC</th><th>Bank</th><th>Set on</th><th /></tr>
          </thead>
          <tbody>
            {list.rows.length ? list.rows.map((r) => {
              const asked = list.pending[r.user_id]
              return (
                <Fragment key={r.user_id}>
                  <tr>
                    <td>{r.name}</td><td>{r.designation ?? ''}</td>
                    <td className="num">
                      <b>{rupees(r.ctc)}</b>
                      {r.upcoming.map((u) => <small key={u.from_month} className="hr-muted" style={{ display: 'block' }}>{rupees(u.ctc)} from {monthName(u.from_month)}</small>)}
                      {asked ? <small style={{ display: 'block', color: '#92400e' }}>{rupees(asked.ctc)} {ctcWhen(asked)} · waiting</small> : null}
                    </td>
                    <td className="num">{rupees((r.ctc * r.basic_pct) / 100, 2)}</td>
                    <td className="num">{rupees((r.ctc * r.hra_pct) / 100, 2)}</td>
                    <td className="num">{rupees((r.ctc * r.variable_pct) / 100, 2)}</td>
                    <td>{r.bank.account_no ?? ''}</td><td>{r.bank.ifsc ?? ''}</td><td>{r.bank.bank_name ?? ''}</td>
                    <td>{dmy(r.set_at)}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {r.history.length > 1 ? <button type="button" className="btn btn-sm btn-outline" title="CTC history" onClick={() => setOpen(open === r.user_id ? null : r.user_id)}><History size={14} /></button> : null}{' '}
                      {list.can_change ? <button type="button" className="btn btn-sm btn-outline" title={list.is_super ? 'Change the CTC' : 'Change the CTC (goes for approval)'} onClick={() => setCtcFor({ user_id: r.user_id, name: r.name, row: r })}><IndianRupee size={14} /></button> : null}{' '}
                      <button type="button" className="btn btn-sm btn-outline" title="Bank details" onClick={() => setBankFor(r)}><Pencil size={14} /></button>
                    </td>
                  </tr>
                  {open === r.user_id ? (
                    <tr><td colSpan={11} style={{ background: '#f8fafc' }}>
                      {r.history.map((h, i) => (
                        <div key={i} style={{ fontSize: '0.8rem' }}>
                          <b>{rupees(h.ctc)}</b> {h.from_month ? `from ${monthName(h.from_month)}` : 'first CTC'} · set {dmy(h.at)}{h.by ? ` by ${h.by}` : ''}{h.note ? ` · ${h.note}` : ''}
                        </div>
                      ))}
                    </td></tr>
                  ) : null}
                </Fragment>
              )
            }) : null}
            {list.without.map((u) => {
              const asked = list.pending[u.user_id]
              return (
                <tr key={`n${u.user_id}`}>
                  <td>{u.name}</td><td />
                  <td className="num">
                    <span className="hr-pill" style={{ background: '#fef3c7', color: '#92400e' }}>Not set</span>
                    {asked ? <small style={{ display: 'block', color: '#92400e' }}>{rupees(asked.ctc)} · waiting</small> : null}
                  </td>
                  <td /><td /><td />
                  <td>{u.bank?.account_no ?? ''}</td><td>{u.bank?.ifsc ?? ''}</td><td>{u.bank?.bank_name ?? ''}</td>
                  <td />
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <button type="button" className="btn btn-sm btn-primary" title="Set the CTC" onClick={() => setCtcFor({ user_id: u.user_id, name: u.name, row: null })}><IndianRupee size={14} /> Set</button>{' '}
                    <button type="button" className="btn btn-sm btn-outline" title="Bank details" onClick={() => setBankFor({ user_id: u.user_id, name: u.name, bank: u.bank ?? { account_no: null, ifsc: null, bank_name: null } })}><Pencil size={14} /></button>
                  </td>
                </tr>
              )
            })}
            {!list.rows.length && !list.without.length ? <tr><td colSpan={11} className="hr-muted">No users yet.</td></tr> : null}
          </tbody>
        </table>
      </div>

      {decided.length ? (
        <>
          <h3 style={{ fontSize: '0.9rem', margin: '18px 0 6px' }}>Decided in the last 30 days</h3>
          {decided.map((r) => {
            const pill = STATUS_PILL[r.status]
            return (
              <div key={r.id} style={{ fontSize: '0.82rem', padding: '4px 0' }}>
                <span className="hr-pill" style={{ background: pill.bg, color: pill.fg }}>{pill.text}</span>{' '}
                <b>{r.name}</b> · {rupees(r.ctc)} / month · {ctcWhen(r)} · set by {r.by ?? '?'}
                <span className="hr-muted"> · {r.decided_by ?? '?'} on {dmy(r.decided_at)}{r.remark ? ` · ${r.remark}` : ''}</span>
              </div>
            )
          })}
        </>
      ) : null}
      {bankFor ? <BankModal row={bankFor} onClose={() => setBankFor(null)} onSaved={() => { setBankFor(null); load() }} /> : null}
      {ctcFor ? <CtcModal target={ctcFor} direct={list.is_super} onClose={() => setCtcFor(null)} onSaved={() => { setCtcFor(null); load() }} /> : null}
    </section>
  )
}

function CtcModal({ target, direct, onClose, onSaved }: { target: { user_id: number; name: string; row: CtcRow | null }; direct: boolean; onClose: () => void; onSaved: () => void }) {
  const first = target.row === null
  const [ctc, setCtc] = useState('')
  const [from, setFrom] = useState(thisMonth)
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const draft = useFormDraft(`salary-ctc:${target.user_id}`, { ctc, from, note }, (v) => { setCtc(v.ctc); setFrom(v.from); setNote(v.note) })
  const save = () => {
    if (!(Number(ctc) > 0)) { setError('Enter the monthly CTC.'); return }
    setSaving(true)
    salaryApi.setCtc(target.user_id, { ctc: Number(ctc), from_month: first ? null : from, note: note.trim() || null })
      .then((res) => { draft.clear(); showSaved(res.pending ? 'Sent to the super admin for approval' : 'CTC saved'); onSaved() })
      .catch((e: Error) => { setError(e.message); setSaving(false) })
  }
  return (
    <Modal title={`${first ? 'Set CTC' : 'Change CTC'} · ${target.name}`} subtitle={first ? undefined : `Now ${rupees(target.row?.ctc)} / month`} onClose={onClose} size="sm" onSave={save} saving={saving} saveLabel={direct ? 'Save' : 'Send for approval'}>
      {draft.banner}
      <div className="form-group">
        <label className="form-label" htmlFor="ctc-amount">CTC / month (₹)</label>
        <input id="ctc-amount" className="input" type="number" min={1} value={ctc} onChange={(e) => setCtc(e.target.value)} autoFocus />
      </div>
      {first ? null : (
        <div className="form-group">
          <label className="form-label" htmlFor="ctc-from">From month</label>
          <input id="ctc-from" className="input" type="month" value={from} onChange={(e) => setFrom(e.target.value || thisMonth())} />
        </div>
      )}
      <div className="form-group">
        <label className="form-label" htmlFor="ctc-note">Reason</label>
        <input id="ctc-note" className="input" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder={first ? 'e.g. joining salary' : 'e.g. yearly raise'} />
      </div>
      <p className="hr-muted" style={{ margin: 0 }}>Split Basic 40% · HRA 20% · Variable 40%.{direct ? '' : ' The super admin approves it before it counts.'}</p>
      {error ? <p className="hr-error" style={{ marginTop: 8 }}>{error}</p> : null}
    </Modal>
  )
}

type BankTarget = { user_id: number; name: string; bank: Bank }

function BankModal({ row, onClose, onSaved }: { row: BankTarget; onClose: () => void; onSaved: () => void }) {
  const [bank, setBank] = useState<Bank>(row.bank)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const draft = useFormDraft(`salary-bank:${row.user_id}`, bank, setBank)
  const field = (key: keyof Bank, label: string) => (
    <div className="form-group">
      <label className="form-label" htmlFor={`bank-${key}`}>{label}</label>
      <input id={`bank-${key}`} className="input" value={bank[key] ?? ''} onChange={(e) => setBank({ ...bank, [key]: e.target.value })} />
    </div>
  )
  const save = () => {
    setSaving(true)
    salaryApi.saveBank(row.user_id, { account_no: bank.account_no?.trim() || null, ifsc: bank.ifsc?.trim() || null, bank_name: bank.bank_name?.trim() || null }).then(() => { draft.clear(); showSaved(); onSaved() }).catch((e: Error) => { setError(e.message); setSaving(false) })
  }

  return (
    <Modal title={`Bank details · ${row.name}`} onClose={onClose} size="sm" onSave={save} saving={saving}>
      {draft.banner}
      {field('account_no', 'Account number')}
      {field('ifsc', 'IFSC')}
      {field('bank_name', 'Bank name')}
      {error ? <p className="hr-error">{error}</p> : null}
    </Modal>
  )
}
