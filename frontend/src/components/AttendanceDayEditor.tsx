import { useEffect, useState } from 'react'
import { Modal } from './Modal'
import { Req } from './ui'
import { clock, clock24, dmy, stamp, weekday } from '../lib/hr'
import { PAY_CODES, attendanceEditApi, codeStyle, type EditHistory, type PayCode, type SalaryDay } from '../lib/salary'
import { showSaved } from '../lib/toast'
import { TimeWheel } from './TimeWheel'

type Mode = 'mark' | 'times' | 'leave' | 'history'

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

  useEffect(() => {
    if (mode !== 'history' || history) return
    attendanceEditApi.history(userId, month).then((h) => setHistory(h.filter((e) => e.date === day.date))).catch((e: Error) => setError(e.message))
  }, [mode, history, userId, month, day.date])

  const save = () => {
    if (!reason.trim()) { setError('Write the reason for this change.'); return }
    setError('')
    let call: Promise<unknown>
    if (mode === 'mark') {
      call = attendanceEditApi.mark(userId, { date: day.date, code: code || null, reason: reason.trim() })
    } else if (mode === 'times') {
      if (!checkIn) { setError('Enter the check in time.'); return }
      call = attendanceEditApi.times(userId, { date: day.date, check_in: checkIn, check_out: checkOut || null, reason: reason.trim() })
    } else {
      if (!typeId) { setError('Choose the leave type.'); return }
      call = attendanceEditApi.leave(userId, { leave_type_id: Number(typeId), from_date: day.date, to_date: half ? day.date : to, half: half || null, reason: reason.trim() })
    }
    setSaving(true)
    call.then(() => { showSaved(); onSaved() }).catch((e: Error) => { setError(e.message); setSaving(false) })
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
      <p className="hr-muted" style={{ marginTop: 0 }}>
        Now <b style={{ color: s.color, background: s.background, padding: '1px 6px', borderRadius: 5 }}>{day.code ?? '·'}</b>
        {day.marked ? ` marked by hand (${day.marked.reason})` : ' worked out by the app'}
        {day.in ? ` · ${clock(day.in)} – ${day.out ? clock(day.out) : 'no check out'}` : ' · no check in'}
        {day.note ? ` · ${day.note}` : ''}
      </p>

      <div className="tab-nav" style={{ marginBottom: 12 }}>
        {([['mark', 'Mark the day'], ['times', 'Check in / out'], ['leave', 'Add leave'], ['history', 'History']] as Array<[Mode, string]>).map(([key, label]) => (
          <button key={key} type="button" className={`tab-btn${mode === key ? ' active' : ''}`} onClick={() => { setMode(key); setError('') }}>{label}</button>
        ))}
      </div>

      {mode === 'mark' ? (
        <div className="salary-codes">
          {PAY_CODES.map((c) => (
            <label key={c.code} className={`salary-code-pick${code === c.code ? ' active' : ''}`}>
              <input type="radio" name="code" checked={code === c.code} onChange={() => setCode(c.code)} />
              <b style={{ color: c.color, background: c.background }}>{c.code}</b> <span>{c.label} · {c.pay}</span>
            </label>
          ))}
          <label className={`salary-code-pick${code === '' ? ' active' : ''}`}>
            <input type="radio" name="code" checked={code === ''} onChange={() => setCode('')} />
            <b>Auto</b> <span>As the app works it out from check in, leave and holidays</span>
          </label>
        </div>
      ) : null}

      {mode === 'times' ? (
        <div className="form-grid-2">
          <label className="form-field"><span>Check in<Req /></span><TimeWheel ariaLabel="Check in" required value={checkIn} onChange={setCheckIn} /></label>
          <label className="form-field"><span>Check out</span><TimeWheel ariaLabel="Check out" value={checkOut} onChange={setCheckOut} /></label>
          <p className="hr-muted" style={{ gridColumn: '1 / -1', margin: 0 }}>These times take the place of what was recorded for this day. A check out before the check in is taken as the next morning.</p>
        </div>
      ) : null}

      {mode === 'leave' ? (
        <div className="form-grid-2">
          <label className="form-field"><span>Leave type<Req /></span>
            <select className="input" value={typeId} onChange={(e) => setTypeId(e.target.value)}>
              <option value="">Choose…</option>
              {leaveTypes.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.code})</option>)}
            </select>
          </label>
          <label className="form-field"><span>Half day</span>
            <select className="input" value={half} onChange={(e) => setHalf(e.target.value as '' | 'first' | 'second')}>
              <option value="">Full day</option><option value="first">First half</option><option value="second">Second half</option>
            </select>
          </label>
          {half ? null : <label className="form-field"><span>Last day</span><input type="date" min={day.date} value={to} onChange={(e) => setTo(e.target.value || day.date)} /></label>}
          <p className="hr-muted" style={{ gridColumn: '1 / -1', margin: 0 }}>Approved at once. The first 2 leave days of a month are paid as EL, the rest as A.</p>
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
