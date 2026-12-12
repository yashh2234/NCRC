import { Fragment, useEffect, useState } from 'react'
import { AttendanceDayEditor } from '../components/AttendanceDayEditor'
import { dmy, monthName, thisMonth, todayIso, weekday } from '../lib/hr'
import { PAY_CODES, attendanceEditApi, codeStyle, pmcGroups, type EditMonth, type SalaryDay } from '../lib/salary'

/** Edit Attendance (full admins and users given "Attendance"): everyone's days of a month; click a day to change it. */
export function AttendanceEditPage() {
  const [month, setMonth] = useState(thisMonth)
  const [sheet, setSheet] = useState<EditMonth | null>(null)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [editing, setEditing] = useState<{ userId: number; name: string; day: SalaryDay } | null>(null)

  useEffect(() => {
    let current = true
    attendanceEditApi.month(month).then((d) => { if (current) { setSheet(d); setError('') } }).catch((e: Error) => { if (current) setError(e.message) })
    return () => { current = false }
  }, [month, reload])

  const users = sheet?.users ?? []
  const days = users[0]?.days ?? []
  const today = todayIso()

  return (
    <section className="surface">
      <div className="hr-bar">
        <input className="input" type="month" aria-label="Month" value={month} onChange={(e) => setMonth(e.target.value || thisMonth())} />
        <span className="hr-bar__grow" />
      </div>
      {error ? <p className="hr-error">{error}</p> : null}
      {sheet && !sheet.can_edit ? <p className="hr-note hr-note--warn"><span>{monthName(month)} is over. Only the super admin can change it now.</span></p> : null}
      <p className="hr-muted" style={{ margin: '0 0 10px' }}>Click a day to mark it, put in check in / check out times, or add a leave. Every change needs a reason and the user is told. A dot under the code: marked by hand.</p>

      <div className="hr-scroll">
        <table className="hr-register salary-grid">
          <thead>
            <tr><th className="date">Name</th>{days.map((d) => <th key={d.date} title={weekday(d.date)}>{Number(d.date.slice(8))}<small>{weekday(d.date).slice(0, 2)}</small></th>)}<th>Pay days</th></tr>
          </thead>
          <tbody>
            {pmcGroups(users).map((g) => <Fragment key={g.title ?? 'all'}>
              {g.title ? <tr className="salary-grid__group"><td colSpan={days.length + 2}>{g.title}</td></tr> : null}
              {g.users.map((u) => (
              <tr key={u.user_id}>
                <td className="date">{u.name}{u.self ? <small className="hr-muted"> (you)</small> : null}</td>
                {u.days.map((d) => {
                  const s = codeStyle(d.code)
                  const canClick = Boolean(sheet?.can_edit) && !u.self && d.date <= today
                  const title = [dmy(d.date), d.note, d.marked ? `marked: ${d.marked.reason}` : '', u.self ? 'your own: ask for a correction' : ''].filter(Boolean).join(' · ')
                  return (
                    <td key={d.date} title={title}>
                      {canClick ? (
                        <button type="button" className={`salary-cell${d.marked ? ' salary-cell--marked' : ''}`} style={{ color: s.color, background: s.background }} onClick={() => setEditing({ userId: u.user_id, name: u.name, day: d })}>{d.code ?? '·'}</button>
                      ) : (
                        <b className={d.marked ? 'salary-cell--marked' : undefined} style={{ color: s.color, background: s.background }}>{d.code ?? '·'}</b>
                      )}
                    </td>
                  )
                })}
                <td><b>{u.pay_days}</b></td>
              </tr>
              ))}
            </Fragment>)}
          </tbody>
        </table>
      </div>
      <p className="hr-muted salary-legend">
        {PAY_CODES.map((c) => <span key={c.code}><b style={{ color: c.color, background: c.background }}>{c.code}</b> {c.label} ({c.pay})</span>)}
      </p>

      {editing && sheet ? (
        <AttendanceDayEditor userId={editing.userId} name={editing.name} day={editing.day} month={month} leaveTypes={sheet.leave_types}
          onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setReload((n) => n + 1) }} />
      ) : null}
    </section>
  )
}
