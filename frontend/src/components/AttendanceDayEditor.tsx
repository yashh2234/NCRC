import { useEffect, useState } from 'react'
import { Modal } from './Modal'
import { Req } from './ui'
import { clock, clock24, dmy, stamp, weekday } from '../lib/hr'
import { PAY_CODES, attendanceEditApi, codeStyle, type EditHistory, type PayCode, type SalaryDay } from '../lib/salary'
import { showSaved } from '../lib/toast'
import { TimeWheel } from './TimeWheel'
import { useFormDraft } from './FormDraft'
import { DateInput } from './DateInput'

type Mode = 'mark' | 'leave' | 'history'

const KIND: Record<EditHistory['kind'], string> = { mark: 'Day marked', times: 'Times', leave: 'Leave added' }

/**
 * Changes one day of someone's attendance (full admins and users given "Attendance"): mark the salary code, put in
 * check in / check out times, or add a leave approved at once. Each change needs a reason; the user is told.
 */
export function AttendanceDayEditor({ userId, name, day, month, leaveTypes, onClose, onSaved }: {
  userId: number
  name: string
  day: SalaryDay
  month: string
  leaveTypes: Array<{ id: number; name: string; code: string }>
  onClose: () => void
  onSaved: () => void
}) {
  const [mode, setMode] = useState<Mode>('mark')
  const [code, setCode] = useState<PayCode | ''>(day.marked ? day.code ?? '' : '')
  const [checkIn, setCheckIn] = useState(clock24(day.in))
  const [checkOut, setCheckOut] = useState(clock24(day.out))
  const [typeId, setTypeId] = useState('')
  const [to, setTo] = useState(day.date)
  const [half, setHalf] = useState<'' | 'first' | 'second'>('')
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [history, setHistory] = useState<EditHistory[] | null>(null)
  // Kept on this device until saved
  const draft = useFormDraft(`attendance-day:${userId}-${day.date}`, { mode: mode === 'history' ? 'mark' : mode, code, checkIn, checkOut, typeId, to, half, reason }, (v) => {
    setMode(v.mode); setCode(v.code); setCheckIn(v.checkIn); setCheckOut(v.checkOut); setTypeId(v.typeId); setTo(v.to); setHalf(v.half); setReason(v.reason)
  })

  useEffect(() => {
    if (mode !== 'history' || history) return
    attendanceEditApi.history(userId, month).then((h) => setHistory(h.filter((e) => e.date === day.date))).catch((e: Error) => setError(e.message))
  }, [mode, history, userId, month, day.date])

  const save = () => {
    if (!reason.trim()) { setError('Write the reason for this change.'); return }
    setError('')
    let call: Promise<unknown>
    if (mode === 'mark') {
      if (!code) { setError('Choose what to mark the day as.'); return }
      // P or H needs the check in time (check out too for a past day); saved with the same reason
      const timed = code === 'P' || code === 'H'
      if (timed && !checkIn) { setError('Enter the check in time.'); return }
      const withTimes = timed && (checkIn !== clock24(day.in) || checkOut !== clock24(day.out))
      const sameCode = Boolean(day.marked) && day.code === code
      if (sameCode && !withTimes) { setError(`This day is already marked ${code}.`); return }
      const mark = () => (sameCode ? Promise.resolve() : attendanceEditApi.mark(userId, { date: day.date, code, reason: reason.trim() }))
      call = mark().then(() => (withTimes ? attendanceEditApi.times(userId, { date: day.date, check_in: checkIn, check_out: checkOut || null, reason: reason.trim() }) : undefined))
    } else {
      if (!typeId) { setError('Choose the leave type.'); return }
      call = attendanceEditApi.leave(userId, { leave_type_id: Number(typeId), from_date: day.date, to_date: half ? day.date : to, half: half || null, reason: reason.trim() })
    }
    setSaving(true)
    call.then(() => { draft.clear(); showSaved(); onSaved() }).catch((e: Error) => { setError(e.message); setSaving(false) })
  }

  const s = codeStyle(day.code)
  return (
    <Modal
      title={`${name} · ${weekday(day.date)} ${dmy(day.date)}`}
      subtitle="Change attendance"
      onClose={onClose}
      size="md"
      onSave={mode === 'history' ? undefined : save}
      saving={saving}
      footer={mode === 'history' ? null : undefined}
    >
      {draft.banner}
      <p className="hr-muted" style={{ marginTop: 0 }}>
        Now <b style={{ color: s.color, background: s.background, padding: '1px 6px', borderRadius: 5 }}>{day.code ?? '·'}</b>
        {day.marked ? ` marked by hand (${day.marked.reason})` : ' worked out by the app'}
        {day.in ? ` · ${clock(day.in)} – ${day.out ? clock(day.out) : 'no check out'}` : ' · no check in'}
        {day.note ? ` · ${day.note}` : ''}
      </p>

      <div className="tab-nav" style={{ marginBottom: 12 }}>
        {([['mark', 'Mark the day'], ['leave', 'Add leave'], ['history', 'History']] as Array<[Mode, string]>).map(([key, label]) => (
          <button key={key} type="button" className={`tab-btn${mode === key ? ' active' : ''}`} onClick={() => { setMode(key); setError('') }}>{label}</button>
        ))}
      </div>

      {mode === 'mark' ? (
        <div className="salary-codes">
          {/* Week off comes from the calendar; a day is changed by picking another code (no going back to the app's own) */}
          {PAY_CODES.filter((c) => c.code !== 'WO').map((c) => (
            <label key={c.code} className={`salary-code-pick${code === c.code ? ' active' : ''}`}>
              <input type="radio" name="code" checked={code === c.code} onChange={() => setCode(c.code)} />
              <b style={{ color: c.color, background: c.background }}>{c.code}</b> <span>{c.short}</span>
              <em className={`salary-pay salary-pay--${c.pay === 'paid' ? 'yes' : c.pay === 'not paid' ? 'no' : 'half'}`}>{c.pay === 'paid' ? 'Paid' : c.pay === 'not paid' ? 'Unpaid' : 'Half paid'}</em>
            </label>
          ))}
          {code === 'P' || code === 'H' ? (
            <div className="form-grid-2" style={{ marginTop: 4 }}>
              <label className="form-field"><span>Check in<Req /></span><TimeWheel ariaLabel="Check in" required value={checkIn} onChange={setCheckIn} /></label>
              <label className="form-field"><span>Check out</span><TimeWheel ariaLabel="Check out" value={checkOut} onChange={setCheckOut} /></label>
              <p className="hr-muted" style={{ gridColumn: '1 / -1', margin: 0 }}>Times put in here take the place of what was recorded for this day. Without a check out, a past day ends at the office closing time.</p>
            </div>
          ) : null}
        </div>
      ) : null}

      {mode === 'leave' ? (
        <div className="form-grid-2">
          <label className="form-field"><span>Leave type<Req /></span>
            <select className="input" value={typeId} onChange={(e) => {
              const id = e.target.value
              setTypeId(id)
              // Half day: first or second half of this day; the other types are whole days
              setHalf(leaveTypes.find((t) => String(t.id) === id)?.code === 'HD' ? 'first' : '')
            }}>
              <option value="">Choose…</option>
              {leaveTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </label>
          {half ? (
            <label className="form-field"><span>Which half<Req /></span>
              <select className="input" value={half} onChange={(e) => setHalf(e.target.value as 'first' | 'second')}>
                <option value="first">First half</option><option value="second">Second half</option>
              </select>
            </label>
          ) : <label className="form-field"><span>Last day</span><DateInput min={day.date} value={to} onChange={(v) => setTo(v || day.date)} /></label>}
          <p className="hr-muted" style={{ gridColumn: '1 / -1', margin: 0 }}>Approved at once. When the month's EL is used, choose Unpaid leave.</p>
        </div>
      ) : null}

      {mode === 'history' ? (
        history === null ? <p className="hr-muted">Loading…</p> : history.length ? (
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: '0.85rem' }}>
            {history.map((h, i) => (
              <li key={i} style={{ marginBottom: 6 }}>
                <b>{KIND[h.kind]}</b>: {h.before ? `${h.before} → ` : ''}{h.after}<br />
                <span className="hr-muted">{h.reason} · {h.by ?? '?'} · {stamp(h.at)}</span>
              </li>
            ))}
          </ul>
        ) : <p className="hr-muted">No changes to this day.</p>
      ) : (
        <label className="form-field" style={{ marginTop: 12 }}>
          <span>Reason<Req /></span>
          <textarea className="input" rows={2} maxLength={400} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Told to the user, kept in the history" />
        </label>
      )}
      {error ? <p className="hr-error" style={{ marginTop: 8 }}>{error}</p> : null}
    </Modal>
  )
}
