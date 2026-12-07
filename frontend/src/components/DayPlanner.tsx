import { useCallback, useEffect, useState } from 'react'
import { CalendarClock, ChevronLeft, ChevronRight, ListTodo, Video } from 'lucide-react'
import { MyList } from './MyList'
import { myListApi } from '../lib/myList'
import { KIND_COLORS, addDays, addMonths, fromYmd, meetingsApi, monthStart, time12, todayYmd, weekStart, ymd, type Meeting } from '../lib/meetings'
import { OPEN_TASK_KEY, tasksApi, type Task } from '../lib/tasks'

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

/** My day: a month calendar to pick the day, the day's own list, and the meetings and tasks due that day */
export function DayPlanner({ onOpenTasks, onOpenMeeting }: { onOpenTasks: () => void; onOpenMeeting: (m: Meeting) => void }) {
  const today = todayYmd()
  const [day, setDay] = useState(today)
  const [month, setMonth] = useState(() => monthStart(today))
  const [counts, setCounts] = useState<Record<string, { total: number; done: number }>>({})
  const [meetings, setMeetings] = useState<Meeting[]>([])
  const [tasks, setTasks] = useState<Task[]>([])

  const loadCounts = useCallback(() => { myListApi.month(month.slice(0, 7)).then(setCounts).catch(() => setCounts({})) }, [month])
  useEffect(() => { loadCounts() }, [loadCounts])
  useEffect(() => { meetingsApi.list(day, day).then(setMeetings).catch(() => setMeetings([])) }, [day])
  useEffect(() => { tasksApi.list('mine', 'open').then(({ data }) => setTasks(data)).catch(() => setTasks([])) }, [])

  const pick = (d: string) => { setDay(d); if (d.slice(0, 7) !== month.slice(0, 7)) setMonth(monthStart(d)) }
  const from = weekStart(month)
  const days = Array.from({ length: 42 }, (_, i) => addDays(from, i))
  const shown = days.slice(35).every((d) => d.slice(0, 7) !== month.slice(0, 7)) ? days.slice(0, 35) : days
  const due = tasks.filter((t) => t.due_at && ymd(new Date(t.due_at)) === day)

  return (
    <div className="dp">
      <aside className="dp-side">
        <div className="dp-cal">
          <div className="dp-cal__head">
            <button type="button" onClick={() => setMonth(addMonths(month, -1))} aria-label="Month before"><ChevronLeft size={16} /></button>
            <strong>{fromYmd(month).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</strong>
            <button type="button" onClick={() => setMonth(addMonths(month, 1))} aria-label="Next month"><ChevronRight size={16} /></button>
          </div>
          <div className="dp-cal__grid">
            {WEEKDAYS.map((w, i) => <span key={i} className="dp-cal__dow">{w}</span>)}
            {shown.map((d) => {
              const c = counts[d]
              const allDone = c && c.total > 0 && c.done === c.total
              return (
                <button key={d} type="button" onClick={() => pick(d)}
                  className={`dp-cal__day${d === day ? ' is-picked' : ''}${d === today ? ' is-today' : ''}${d.slice(0, 7) !== month.slice(0, 7) ? ' is-other' : ''}`}
                  title={c ? `${c.done}/${c.total} done` : undefined}>
                  {fromYmd(d).getDate()}
                  {c ? <i className={allDone ? 'is-done' : undefined} /> : null}
                </button>
              )
            })}
          </div>
          <div className="dp-cal__quick">
            <button type="button" onClick={() => pick(today)}>Today</button>
            <button type="button" onClick={() => pick(addDays(today, 1))}>Tomorrow</button>
          </div>
        </div>
        <p className="dp-hint">Only you see this list. Anything not ticked moves on to the next day by itself. Drag items to put them in order; a star keeps one on top.</p>
      </aside>

      <div className="dp-main">
        <MyList day={day} onChanged={loadCounts} />

        {meetings.length || due.length ? (
          <section className="dp-also">
            <h4>Also on this day</h4>
            {meetings.map((m) => (
              <button key={m.id} type="button" className="dp-also__row" onClick={() => onOpenMeeting(m)}>
                <span className="dp-also__icon" style={{ background: KIND_COLORS[m.kind].bg, color: KIND_COLORS[m.kind].dot }}><Video size={14} /></span>
                <span className="dp-also__when">{m.allDay ? 'All day' : time12(m.startTime)}</span>
                <span className="dp-also__text">{m.title}{m.location ? <small> · {m.location}</small> : null}</span>
                {m.meetLink ? <a className="hd-join" href={m.meetLink} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}><Video size={13} /> Join</a> : null}
              </button>
            ))}
            {due.map((t) => (
              <button key={t.id} type="button" className="dp-also__row" onClick={() => { sessionStorage.setItem(OPEN_TASK_KEY, String(t.id)); onOpenTasks() }}>
                <span className="dp-also__icon" style={{ background: '#eef2ff', color: '#4f46e5' }}><ListTodo size={14} /></span>
                <span className="dp-also__when"><CalendarClock size={12} /> {new Date(t.due_at!).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</span>
                <span className="dp-also__text">{t.title}<small> · task from {t.created_by_name}</small></span>
              </button>
            ))}
          </section>
        ) : null}
      </div>
    </div>
  )
}
