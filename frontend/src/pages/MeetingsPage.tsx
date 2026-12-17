import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useFormDraft } from '../components/FormDraft'
import { mayPick, useAvailability } from '../lib/availability'
import { Building2, Check, ChevronLeft, ChevronRight, Clock, ExternalLink, Link2, Mail, MapPin, Paperclip, Pencil, Plus, Users, Video, X } from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { Modal } from '../components/Modal'
import { EmailChips } from '../components/EmailChips'
import { Req } from '../components/ui'
import { DateInput } from '../components/DateInput'
import { TimeWheel } from '../components/TimeWheel'
import { showSaved, showToast } from '../lib/toast'
import {
  KIND_COLORS, MEETING_KINDS, MEETING_MAX_FILES, MEETING_MAX_MB, OPEN_MEETING_KEY, fileSize, openMeetingFile, addDays, addMonths, fromYmd, meetingsApi, minutes, monthStart, onDay, time12, todayYmd, weekStart,
  type LinkOption, type Meeting, type MeetingInput, type MeetingKind, type MeetingMail,
} from '../lib/meetings'

type View = 'month' | 'week' | 'list'
type UserOption = { id: number; name: string }

const VIEW_STORE = 'meetings_view'
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
/** Week view: the hours shown, and the height of one hour */
const DAY_FROM = 7
const DAY_TO = 22
const HOUR_PX = 48
const LIST_DAYS = 60

const KIND_ICON: Record<MeetingKind, typeof Video> = { online: Video, office: Building2, visit: MapPin }

const monthTitle = (s: string) => fromYmd(s).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
const dayTitle = (s: string) => fromYmd(s).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })
const shortDay = (s: string) => fromYmd(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })

/** "Next full hour", for a new meeting today */
function nextHour(): string {
  const now = new Date().getHours()
  // Outside office hours: 10 am
  if (now < 8 || now >= 20) return '10:00'
  const h = now + 1
  return `${String(h).padStart(2, '0')}:00`
}
const plusHour = (hhmm: string) => {
  const m = Math.min(minutes(hhmm) + 60, 23 * 60 + 59)
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

export function MeetingsPage() {
  const { user } = useAuth()
  const isAdmin = Boolean(user?.is_admin)
  const phone = typeof window !== 'undefined' && window.matchMedia('(max-width: 700px)').matches
  const [view, setView] = useState<View>(() => (localStorage.getItem(VIEW_STORE) as View | null) ?? (phone ? 'list' : 'month'))
  useEffect(() => { localStorage.setItem(VIEW_STORE, view) }, [view])
  const [cursor, setCursor] = useState(todayYmd)
  const [meetings, setMeetings] = useState<Meeting[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [onlyMine, setOnlyMine] = useState(false)
  const [users, setUsers] = useState<UserOption[]>([])
  const [shown, setShown] = useState<Meeting | null>(null)
  const [editing, setEditing] = useState<{ meeting: Meeting | null; date: string; time?: string } | null>(null)

  useEffect(() => { api.assignableUsers().then(({ data }) => setUsers(data)).catch(() => setUsers([])) }, [])

  // The days asked from the server
  const range = useMemo(() => {
    if (view === 'week') { const from = weekStart(cursor); return { from, to: addDays(from, 6) } }
    if (view === 'list') return { from: cursor, to: addDays(cursor, LIST_DAYS - 1) }
    const from = weekStart(monthStart(cursor))
    return { from, to: addDays(from, 41) }
  }, [view, cursor])

  const load = useCallback(() => {
    setLoading(true)
    meetingsApi.list(range.from, range.to)
      .then((list) => { setMeetings(list); setError('') })
      .catch((e: Error) => setError(e.message || 'Could not load the meetings'))
      .finally(() => setLoading(false))
  }, [range])
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load() }, [load])

  // From a notification or the dashboard: open that meeting
  useEffect(() => {
    const id = Number(sessionStorage.getItem(OPEN_MEETING_KEY))
    sessionStorage.removeItem(OPEN_MEETING_KEY)
    if (id) meetingsApi.get(id).then((m) => { setShown(m); setCursor(m.date) }).catch(() => showToast('This meeting is no longer on the calendar.'))
  }, [])

  const visible = useMemo(() => {
    if (!onlyMine || !user) return meetings
    return meetings.filter((m) => m.createdBy.id === user.id || m.attendees.some((a) => a.id === user.id))
  }, [meetings, onlyMine, user])

  const move = (n: number) => setCursor((c) => view === 'month' ? addMonths(c, n) : addDays(c, n * (view === 'week' ? 7 : LIST_DAYS)))
  const title = view === 'month' ? monthTitle(cursor)
    : view === 'week' ? `${shortDay(range.from)} – ${shortDay(range.to)} ${fromYmd(range.to).getFullYear()}`
    : `From ${shortDay(range.from)}`

  const saved = (m: Meeting, note: string | null) => {
    setEditing(null)
    setShown(null)
    load()
    showSaved(note ? `Saved. ${note}` : 'Meeting saved')
    setCursor((c) => (view === 'list' ? c : m.date))
  }
  const cancel = async (m: Meeting) => {
    if (!window.confirm(`Cancel "${m.title}"? Everyone in it is told.`)) return
    try {
      await meetingsApi.cancel(m.id)
      setShown(null)
      load()
      showSaved('Meeting cancelled')
    } catch (e) {
      window.alert((e as Error).message || 'Could not cancel the meeting')
    }
  }

  return (
    <div className="mt">
      <div className="mt-bar">
        <div className="mt-bar__nav">
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setCursor(todayYmd())}>Today</button>
          <button type="button" className="mt-icon" onClick={() => move(-1)} aria-label="Previous"><ChevronLeft size={18} /></button>
          <button type="button" className="mt-icon" onClick={() => move(1)} aria-label="Next"><ChevronRight size={18} /></button>
          <h2 className="mt-bar__title">{title}</h2>
          {loading ? <span className="mt-muted">Loading…</span> : null}
        </div>
        <div className="mt-bar__right">
          {isAdmin ? (
            <label className="mt-check"><input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} /> Only mine</label>
          ) : null}
          <div className="mt-views" role="tablist" aria-label="View">
            {(['month', 'week', 'list'] as View[]).map((v) => (
              <button key={v} type="button" role="tab" aria-selected={view === v} className={view === v ? 'is-on' : undefined} onClick={() => setView(v)}>{v === 'month' ? 'Month' : v === 'week' ? 'Week' : 'List'}</button>
            ))}
          </div>
          <button type="button" className="btn btn-primary" onClick={() => setEditing({ meeting: null, date: cursor >= todayYmd() ? cursor : todayYmd() })}><Plus size={16} /> New meeting</button>
        </div>
      </div>
      <div className="mt-legend">
        {MEETING_KINDS.map(([k, label]) => <span key={k}><i style={{ background: KIND_COLORS[k].dot }} />{label}</span>)}
      </div>
      {error ? <p className="mt-error">{error} <button type="button" className="ghost-button" onClick={load}>Try again</button></p> : null}

      {view === 'month' ? <MonthView from={range.from} month={cursor.slice(0, 7)} meetings={visible} onPick={setShown} onDay={(d) => setEditing({ meeting: null, date: d })} onOpenDay={(d) => { setCursor(d); setView('week') }} /> : null}
      {view === 'week' ? <WeekView from={range.from} meetings={visible} onPick={setShown} onSlot={(d, t) => setEditing({ meeting: null, date: d, time: t })} /> : null}
      {view === 'list' ? <ListView from={range.from} meetings={visible} onPick={setShown} loading={loading} /> : null}

      {shown ? <MeetingDetails meeting={shown} onClose={() => setShown(null)} onResponded={(m) => { setShown(m); setMeetings((list) => list.map((x) => (x.id === m.id ? m : x))) }} onEdit={() => { setEditing({ meeting: shown, date: shown.date }); setShown(null) }} onCancel={() => void cancel(shown)} /> : null}
      {editing ? <MeetingForm meeting={editing.meeting} date={editing.date} time={editing.time} users={users.filter((u) => u.id !== user?.id)} onClose={() => setEditing(null)} onSaved={saved} /> : null}
    </div>
  )
}

function Chip({ m, onPick, compact = false }: { m: Meeting; onPick: (m: Meeting) => void; compact?: boolean }) {
  const c = KIND_COLORS[m.kind]
  return (
    <button type="button" className={`mt-chip${compact ? ' mt-chip--compact' : ''}${m.myResponse === 'waiting' ? ' is-waiting' : ''}${m.myResponse === 'declined' ? ' is-declined' : ''}`} style={{ background: c.bg, color: c.fg }} onClick={(e) => { e.stopPropagation(); onPick(m) }} title={`${m.title} · ${m.when}${m.myResponse === 'waiting' ? ' · waiting for your reply' : ''}`}>
      {m.allDay ? null : <span className="mt-chip__time">{time12(m.startTime)}</span>}
      <span className="mt-chip__title">{m.title}</span>
    </button>
  )
}

function MonthView({ from, month, meetings, onPick, onDay: onNew, onOpenDay }: {
  from: string; month: string; meetings: Meeting[]; onPick: (m: Meeting) => void; onDay: (d: string) => void; onOpenDay: (d: string) => void
}) {
  const today = todayYmd()
  const days = Array.from({ length: 42 }, (_, i) => addDays(from, i))
  // A sixth row wholly in the next month is left out
  const shown = days.slice(35).every((d) => d.slice(0, 7) !== month) ? days.slice(0, 35) : days
  const SHOW = 3
  return (
    <div className="mt-month">
      {WEEKDAYS.map((d) => <div key={d} className="mt-month__wd">{d}</div>)}
      {shown.map((d) => {
        const list = meetings.filter((m) => onDay(m, d)).sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.startTime.localeCompare(b.startTime))
        const other = d.slice(0, 7) !== month
        return (
          <div key={d} className={`mt-day${other ? ' mt-day--other' : ''}${d === today ? ' mt-day--today' : ''}${d < today ? ' mt-day--past' : ''}`}
            onClick={() => { if (d >= today) onNew(d) }} title={d >= today ? 'Click to add a meeting on this day' : undefined}>
            <button type="button" className="mt-day__n" onClick={(e) => { e.stopPropagation(); onOpenDay(d) }} aria-label={dayTitle(d)}>{fromYmd(d).getDate()}</button>
            {list.slice(0, SHOW).map((m) => <Chip key={m.id} m={m} onPick={onPick} compact />)}
            {list.length > SHOW ? <button type="button" className="mt-more" onClick={(e) => { e.stopPropagation(); onOpenDay(d) }}>+{list.length - SHOW} more</button> : null}
          </div>
        )
      })}
    </div>
  )
}

/** Side-by-side columns for meetings that overlap */
function layoutDay(list: Meeting[]): Array<{ m: Meeting; col: number; cols: number }> {
  const sorted = [...list].sort((a, b) => a.startTime.localeCompare(b.startTime) || b.endTime.localeCompare(a.endTime))
  const out: Array<{ m: Meeting; col: number; cols: number }> = []
  let group: Array<{ m: Meeting; col: number; cols: number }> = []
  let groupEnd = -1
  const ends: number[] = []
  const close = () => { const cols = Math.max(1, ...group.map((g) => g.col + 1)); group.forEach((g) => { g.cols = cols }); out.push(...group); group = []; ends.length = 0 }
  for (const m of sorted) {
    const s = minutes(m.startTime)
    const e = Math.max(minutes(m.endTime), s + 20)
    if (s >= groupEnd && group.length) close()
    let col = ends.findIndex((end) => end <= s)
    if (col === -1) { col = ends.length; ends.push(e) } else ends[col] = e
    group.push({ m, col, cols: 1 })
    groupEnd = Math.max(groupEnd, e)
  }
  if (group.length) close()
  return out
}

function WeekView({ from, meetings, onPick, onSlot }: { from: string; meetings: Meeting[]; onPick: (m: Meeting) => void; onSlot: (d: string, t: string) => void }) {
  const today = todayYmd()
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i))
  const hours = Array.from({ length: DAY_TO - DAY_FROM }, (_, i) => DAY_FROM + i)
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => { if (scroller.current) scroller.current.scrollTop = (9 - DAY_FROM) * HOUR_PX }, [])
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const t = window.setInterval(() => setNow(new Date()), 60000); return () => window.clearInterval(t) }, [])
  const nowMin = now.getHours() * 60 + now.getMinutes()

  // A timed meeting over several days shows on each day from its start / to its end
  const timedOn = (d: string) => meetings.filter((m) => !m.allDay && onDay(m, d)).map((m) => ({
    ...m, startTime: m.date === d ? m.startTime : '00:00', endTime: m.endDate === d ? m.endTime : '23:59',
  }))
  const allDay = meetings.filter((m) => m.allDay)

  return (
    <div className="mt-week">
      <div className="mt-week__head">
        <div className="mt-week__gutter" />
        {days.map((d) => (
          <div key={d} className={`mt-week__day${d === today ? ' is-today' : ''}`}>
            <span>{WEEKDAYS[(fromYmd(d).getDay() + 6) % 7]}</span><strong>{fromYmd(d).getDate()}</strong>
          </div>
        ))}
      </div>
      {allDay.length ? (
        <div className="mt-week__allday">
          <div className="mt-week__gutter"><small>All day</small></div>
          {days.map((d) => <div key={d} className="mt-week__alldaycell">{allDay.filter((m) => onDay(m, d)).map((m) => <Chip key={m.id} m={m} onPick={onPick} compact />)}</div>)}
        </div>
      ) : null}
      <div className="mt-week__body" ref={scroller}>
        <div className="mt-week__grid" style={{ height: hours.length * HOUR_PX }}>
          <div className="mt-week__gutter">
            {hours.map((h) => <div key={h} className="mt-week__hour" style={{ height: HOUR_PX }}><small>{time12(`${String(h).padStart(2, '0')}:00`)}</small></div>)}
          </div>
          {days.map((d) => (
            <div key={d} className={`mt-week__col${d < today ? ' is-past' : ''}`}>
              {hours.map((h) => (
                <button key={h} type="button" className="mt-week__slot" style={{ height: HOUR_PX }} aria-label={`New meeting ${dayTitle(d)} ${h}:00`}
                  onClick={() => { if (d >= today) onSlot(d, `${String(h).padStart(2, '0')}:00`) }} />
              ))}
              {layoutDay(timedOn(d)).map(({ m, col, cols }) => {
                const s = Math.max(minutes(m.startTime), DAY_FROM * 60)
                const e = Math.min(Math.max(minutes(m.endTime), s + 20), DAY_TO * 60)
                if (e <= DAY_FROM * 60 || s >= DAY_TO * 60) return null
                const c = KIND_COLORS[m.kind]
                const original = meetings.find((x) => x.id === m.id)!
                return (
                  <button key={m.id} type="button" className="mt-event" onClick={() => onPick(original)} title={`${m.title} · ${original.when}`}
                    style={{ top: ((s - DAY_FROM * 60) / 60) * HOUR_PX, height: Math.max(((e - s) / 60) * HOUR_PX - 2, 18), left: `calc(${(100 / cols) * col}% + 2px)`, width: `calc(${100 / cols}% - 4px)`, background: c.bg, color: c.fg, borderLeftColor: c.dot }}>
                    <strong>{m.title}</strong>
                    <span>{time12(original.startTime)} – {time12(original.endTime)}</span>
                  </button>
                )
              })}
              {d === today && nowMin >= DAY_FROM * 60 && nowMin < DAY_TO * 60 ? <div className="mt-now" style={{ top: ((nowMin - DAY_FROM * 60) / 60) * HOUR_PX }} /> : null}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function ListView({ from, meetings, onPick, loading }: { from: string; meetings: Meeting[]; onPick: (m: Meeting) => void; loading: boolean }) {
  const days = Array.from({ length: LIST_DAYS }, (_, i) => addDays(from, i))
  const today = todayYmd()
  const groups = days.map((d) => ({ d, list: meetings.filter((m) => onDay(m, d)).sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.startTime.localeCompare(b.startTime)) })).filter((g) => g.list.length)
  if (!groups.length) return <div className="mt-empty">{loading ? 'Loading…' : 'No meetings in the next two months. Use “New meeting” to add one.'}</div>
  return (
    <div className="mt-list">
      {groups.map(({ d, list }) => (
        <section key={d} className="mt-list__day">
          <h3 className={d === today ? 'is-today' : undefined}>{d === today ? 'Today · ' : d === addDays(today, 1) ? 'Tomorrow · ' : ''}{dayTitle(d)}</h3>
          {list.map((m) => {
            const Icon = KIND_ICON[m.kind]
            const c = KIND_COLORS[m.kind]
            return (
              <div key={m.id} className="mt-row" onClick={() => onPick(m)} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') onPick(m) }}>
                <span className="mt-row__time">{m.allDay ? (m.date === m.endDate ? 'All day' : `${shortDay(m.date)} – ${shortDay(m.endDate)}`) : `${time12(m.startTime)} – ${time12(m.endTime)}`}</span>
                <span className="mt-row__icon" style={{ background: c.bg, color: c.dot }}><Icon size={15} /></span>
                <span className="mt-row__main">
                  <strong>{m.title}{m.myResponse === 'waiting' ? <em className="mt-reply-tag">Accept?</em> : m.myResponse === 'declined' ? <em className="mt-reply-tag is-declined">Declined</em> : null}</strong>
                  <small>{[m.location, m.attendees.length ? `${m.attendees.length + 1} people` : null, m.linkLabel].filter(Boolean).join(' · ')}</small>
                </span>
                {m.meetLink ? <a className="hd-join" href={m.meetLink} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}><Video size={14} /> Join</a> : null}
              </div>
            )
          })}
        </section>
      ))}
    </div>
  )
}

const REPLY_LABEL = { waiting: 'Waiting', accepted: 'Accepted', declined: 'Declined' } as const

/** The invite and update mails sent for a meeting, and whether they went */
function MeetingMails({ meetingId }: { meetingId: number }) {
  const [mails, setMails] = useState<MeetingMail[] | null>(null)
  useEffect(() => {
    let live = true
    meetingsApi.mails(meetingId).then((list) => { if (live) setMails(list) }).catch(() => { if (live) setMails([]) })
    return () => { live = false }
  }, [meetingId])
  if (!mails?.length) return null
  const label = (st: string) => (st === 'sent' ? 'Sent' : st === 'failed' ? 'Failed' : 'Sending…')
  return (
    <div className="mt-mails"><Mail size={16} />
      <div>
        {mails.map((x) => (
          <div key={x.id} className="mt-mails__row">
            <span className={`mt-mails__st is-${x.status === 'sent' ? 'sent' : x.status === 'failed' ? 'failed' : 'wait'}`}>{label(x.status)}</span>
            <span className="mt-mails__sub">{x.subject}</span>
            <small>{x.to}{x.at ? ` · ${new Date(x.at).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit' })}` : ''}</small>
            {x.error ? <small className="mt-mails__err">{x.error}</small> : null}
          </div>
        ))}
      </div>
    </div>
  )
}

function MeetingDetails({ meeting: m, onClose, onEdit, onCancel, onResponded }: {
  meeting: Meeting; onClose: () => void; onEdit: () => void; onCancel: () => void; onResponded: (m: Meeting) => void
}) {
  const c = KIND_COLORS[m.kind]
  const Icon = KIND_ICON[m.kind]
  const [opened] = useState(() => Date.now())
  const upcoming = new Date(m.end).getTime() > opened
  const [replying, setReplying] = useState(false)
  const [declining, setDeclining] = useState(false)
  const [reason, setReason] = useState('')
  const reply = async (response: 'accepted' | 'declined') => {
    if (response === 'declined' && !reason.trim()) return window.alert('Write why you cannot go.')
    setReplying(true)
    try {
      onResponded(await meetingsApi.respond(m.id, response, reason.trim()))
      setDeclining(false)
    } catch (err) {
      window.alert((err as Error).message || 'Could not send your reply')
    } finally {
      setReplying(false)
    }
  }
  return (
    <Modal title={m.title} subtitle={MEETING_KINDS.find(([k]) => k === m.kind)?.[1]} size="sm" onClose={onClose}
      footer={(
        <>
          {m.canEdit && upcoming ? <button type="button" className="btn btn-outline mt-danger" onClick={onCancel}><X size={15} /> Cancel meeting</button> : null}
          {m.canEdit ? <button type="button" className="btn btn-outline" onClick={onEdit}><Pencil size={15} /> Edit</button> : null}
          {m.myResponse && upcoming && !declining ? (
            <>
              {m.myResponse !== 'declined' ? <button type="button" className="btn btn-outline mt-danger" disabled={replying} onClick={() => setDeclining(true)}><X size={15} /> Decline</button> : null}
              {m.myResponse !== 'accepted' ? <button type="button" className="btn btn-success" disabled={replying} onClick={() => void reply('accepted')}><Check size={15} /> Accept</button> : null}
            </>
          ) : null}
          {declining ? <button type="button" className="btn btn-outline mt-danger" disabled={replying} onClick={() => void reply('declined')}><X size={15} /> Send decline</button> : null}
          <button type="button" className="btn btn-primary" onClick={onClose}>Close</button>
        </>
      )}>
      <div className="mt-detail">
        <p><Clock size={16} /> <span>{m.when}</span></p>
        {m.meetLink ? <p><Video size={16} /> <a className="hd-join mt-detail__join" href={m.meetLink} target="_blank" rel="noopener noreferrer">Join meeting</a> <small className="mt-detail__url">{m.meetLink}</small></p> : null}
        {m.location ? <p><Icon size={16} style={{ color: c.dot }} /> <span>{m.location}</span></p> : null}
        {m.linkLabel ? <p><Link2 size={16} /> <span>{m.linkLabel}</span></p> : null}
        {m.needsReply ? (
          <div className="mt-replies"><Users size={16} />
            <div>
              <span><strong>{m.createdBy.name}</strong> (organiser)</span>
              {m.attendees.filter((a) => a.id !== m.createdBy.id).map((a) => (
                <div key={a.id} className="mt-replies__row">
                  <span>{a.name}</span><b className={`mt-reply is-${a.response ?? 'waiting'}`}>{REPLY_LABEL[a.response ?? 'waiting']}</b>
                  {a.response === 'declined' && a.responseNote ? <small>{a.responseNote}</small> : null}
                </div>
              ))}
              {m.guests ? <small className="mt-detail__guests">Guests: {m.guests}</small> : null}
            </div>
          </div>
        ) : (
          <p><Users size={16} /> <span><strong>{m.createdBy.name}</strong> (organiser){m.attendees.filter((a) => a.id !== m.createdBy.id).map((a) => `, ${a.name}`).join('')}{m.guests ? <small className="mt-detail__guests">Guests: {m.guests}</small> : null}</span></p>
        )}
        {m.agenda ? <div className="mt-detail__agenda">{m.agenda}</div> : null}
        {m.attachments?.length ? (
          <div className="mt-files"><Paperclip size={16} />
            <div>
              {m.attachments.map((f) => (
                <button key={f.file} type="button" className="mt-file" title="Open the file" onClick={() => void openMeetingFile(m.id, f)}>
                  {f.name} <small>{fileSize(f.size)}</small>
                </button>
              ))}
            </div>
          </div>
        ) : null}
        <MeetingMails meetingId={m.id} />
        {m.myResponse === 'waiting' && upcoming && !declining ? <p className="mt-ask">Please accept or decline this visit.</p> : null}
        {declining ? (
          <label className="mf-field"><span>Why can't you go?</span>
            <textarea className="input" rows={2} autoFocus value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
          </label>
        ) : null}
      </div>
    </Modal>
  )
}

function MeetingForm({ meeting, date, time, users, onClose, onSaved }: {
  meeting: Meeting | null; date: string; time?: string; users: UserOption[]; onClose: () => void; onSaved: (m: Meeting, note: string | null) => void
}) {
  const start = time ?? (date === todayYmd() ? nextHour() : '10:00')
  const [form, setForm] = useState<MeetingInput>(() => meeting ? {
    title: meeting.title, kind: meeting.kind, allDay: meeting.allDay, date: meeting.date, endDate: meeting.endDate,
    startTime: meeting.startTime, endTime: meeting.endTime, location: meeting.location, meetLink: meeting.meetLink, agenda: meeting.agenda,
    guests: meeting.guests, linkType: meeting.linkType, linkId: meeting.linkId, attendees: meeting.attendees.map((a) => a.id).filter((id) => id !== meeting.createdBy.id), email: true,
  } : {
    title: '', kind: 'online', allDay: false, date, endDate: date, startTime: start, endTime: plusHour(start), location: '', meetLink: '', agenda: '',
    guests: '', linkType: null, linkId: null, attendees: [], email: true,
  })
  const [linkLabel, setLinkLabel] = useState(meeting?.linkLabel ?? '')
  const [saving, setSaving] = useState(false)
  // Files: the meeting's own (minus those taken off) and new ones, sent after the meeting is saved
  const [keptFiles, setKeptFiles] = useState(() => meeting?.attachments ?? [])
  const [newFiles, setNewFiles] = useState<File[]>([])
  const addFiles = (list: FileList | null) => {
    const picked = [...(list ?? [])]
    const big = picked.filter((f) => f.size > MEETING_MAX_MB * 1024 * 1024)
    if (big.length) window.alert(`Larger than ${MEETING_MAX_MB} MB, not added: ${big.map((f) => f.name).join(', ')}`)
    const ok = picked.filter((f) => f.size <= MEETING_MAX_MB * 1024 * 1024)
    const room = MEETING_MAX_FILES - keptFiles.length - newFiles.length
    if (ok.length > room) window.alert(`A meeting can have at most ${MEETING_MAX_FILES} files.`)
    setNewFiles((n) => [...n, ...ok.slice(0, Math.max(0, room))])
  }
  const [manyDays, setManyDays] = useState(() => Boolean(meeting && meeting.endDate !== meeting.date))
  const set = <K extends keyof MeetingInput>(key: K, value: MeetingInput[K]) => setForm((f) => ({ ...f, [key]: value }))

  const chooseKind = (kind: MeetingKind) => setForm((f) => ({ ...f, kind, allDay: kind === 'visit' && !meeting ? true : kind === 'visit' ? f.allDay : false }))
  // People on leave on a day of the meeting cannot be invited (a Super admin may)
  const { user: me } = useAuth()
  const blocked = useAvailability({ date: form.date, to: manyDays && form.endDate > form.date ? form.endDate : form.date })
  const toggle = (id: number) => {
    if (form.attendees.includes(id)) return set('attendees', form.attendees.filter((a) => a !== id))
    if (!mayPick(users.find((u) => u.id === id)?.name ?? 'This person', blocked[id], Boolean(me?.is_admin))) return
    set('attendees', [...form.attendees, id])
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.title.trim()) return window.alert('Give the meeting a title.')
    if (!form.allDay && (!form.startTime || !form.endTime)) return window.alert('Choose the start and end time, or tick All day.')
    const body: MeetingInput = { ...form, endDate: manyDays && form.endDate > form.date ? form.endDate : form.date }
    setSaving(true)
    try {
      const r = meeting ? await meetingsApi.update(meeting.id, body) : await meetingsApi.create(body)
      let saved = r.data
      const failed: string[] = []
      for (const f of (meeting?.attachments ?? []).filter((a) => !keptFiles.some((k) => k.file === a.file))) {
        try { saved = await meetingsApi.removeFile(saved.id, f.file) } catch { failed.push(`${f.name} (not removed)`) }
      }
      for (const f of newFiles) {
        try { saved = await meetingsApi.upload(saved.id, f) } catch (err) { failed.push(`${f.name}: ${(err as Error).message}`) }
      }
      if (failed.length) window.alert(`The meeting is saved, but some files had a problem:\n${failed.join('\n')}`)
      draft.clear()
      onSaved(saved, r.note)
    } catch (err) {
      window.alert((err as Error).message || 'Could not save the meeting')
    } finally {
      setSaving(false)
    }
  }

  // What is typed is kept on this device until it is saved (closing the app or Back keeps it)
  const draft = useFormDraft(`meeting:${meeting?.id ?? 'new'}`, form, setForm, { files: true })

  return (
    <Modal title={meeting ? 'Edit meeting' : 'New meeting'} subtitle="Meetings" size="md" onClose={onClose} onSubmit={submit} saving={saving} saveLabel={meeting ? 'Save changes' : form.kind === 'online' ? 'Save and invite' : 'Save'}>
      {draft.banner}
      <div className="mf">
        <label className="mf-field"><span>Title<Req /></span>
          <input className="input" autoFocus value={form.title} onChange={(e) => set('title', e.target.value)} placeholder={form.kind === 'visit' ? 'e.g. Delhi visit – site inspection' : 'e.g. Review with client'} maxLength={250} />
        </label>

        <div className="mf-kinds" role="radiogroup" aria-label="Type">
          {MEETING_KINDS.map(([k, label]) => {
            const Icon = KIND_ICON[k]
            const on = form.kind === k
            return (
              <button key={k} type="button" role="radio" aria-checked={on} className={`mf-kind${on ? ' is-on' : ''}`} onClick={() => chooseKind(k)}
                style={on ? { borderColor: KIND_COLORS[k].dot, background: KIND_COLORS[k].bg, color: KIND_COLORS[k].fg } : undefined}>
                <Icon size={16} /> {label}
              </button>
            )
          })}
        </div>

        <div className="mf-when">
          <label className="mf-field"><span>{manyDays ? 'First day' : 'Date'}</span>
            <DateInput value={form.date} onChange={(v: string) => setForm((f) => ({ ...f, date: v, endDate: f.endDate < v ? v : f.endDate }))} ariaLabel="Date" />
          </label>
          {form.allDay ? null : (
            <>
              <label className="mf-field"><span>From</span><TimeWheel value={form.startTime} ariaLabel="Start time" onChange={(v) => setForm((f) => ({ ...f, startTime: v, endTime: !f.endTime || (!manyDays && minutes(f.endTime) <= minutes(v)) ? plusHour(v) : f.endTime }))} /></label>
              <label className="mf-field"><span>To</span><TimeWheel value={form.endTime} ariaLabel="End time" onChange={(v) => set('endTime', v)} /></label>
            </>
          )}
          {manyDays ? (
            <label className="mf-field"><span>Last day</span><DateInput value={form.endDate} onChange={(v: string) => set('endDate', v)} ariaLabel="Last day" /></label>
          ) : null}
        </div>
        <div className="mf-ticks">
          <label className="mt-check"><input type="checkbox" checked={form.allDay} onChange={(e) => set('allDay', e.target.checked)} /> All day</label>
          <label className="mt-check"><input type="checkbox" checked={manyDays} onChange={(e) => { setManyDays(e.target.checked); if (e.target.checked && form.endDate <= form.date) set('endDate', addDays(form.date, 1)) }} /> More than one day</label>
        </div>

        {form.kind === 'online' ? (
          <label className="mf-field"><span>Google Meet / Zoom link</span>
            <div className="mf-row">
              <input className="input" value={form.meetLink} onChange={(e) => set('meetLink', e.target.value)} placeholder="https://meet.google.com/abc-defg-hij" />
              <a className="btn btn-outline" href="https://meet.google.com/new" target="_blank" rel="noopener noreferrer" title="Opens Google Meet: copy the link it makes and paste it here"><ExternalLink size={15} /> New Meet link</a>
            </div>
          </label>
        ) : null}
        <label className="mf-field"><span>{form.kind === 'online' ? 'Place (optional)' : form.kind === 'office' ? 'Office / address' : 'Place / site'}</span>
          <input className="input" value={form.location} onChange={(e) => set('location', e.target.value)} placeholder={form.kind === 'visit' ? 'e.g. Delhi – PWD site, Rohini' : form.kind === 'office' ? 'e.g. Manle office, 2nd floor' : ''} maxLength={250} />
        </label>

        <div className="mf-field"><span>People from the team <small className="tf-hint">· {form.kind === 'online' ? 'they get a notification, and the invite by email' : form.kind === 'visit' ? 'they get a notification and must accept the visit' : 'they get a notification'}</small></span>
          <div className="tf-people">
            {users.map((u) => {
              const on = form.attendees.includes(u.id)
              const off = blocked[u.id]
              return <button key={u.id} type="button" className={`tf-person${on ? ' is-on' : ''}${off && !on ? ' is-off' : ''}`} aria-pressed={on} title={off ? off.label : undefined} onClick={() => toggle(u.id)}>{on ? <Check size={13} /> : null}{u.name}{off ? <small className="tf-person__why"> · {off.label}</small> : null}</button>
            })}
          </div>
        </div>
        <label className="mf-field"><span>Outside guests' emails (optional)</span>
          <EmailChips value={form.guests} onChange={(v) => set('guests', v)} placeholder="Type an email and press Enter" ariaLabel="Outside guests' emails" />
        </label>

        <LinkPicker value={form.linkType && form.linkId ? { type: form.linkType, id: form.linkId, label: linkLabel } : null}
          onChange={(o) => { setForm((f) => ({ ...f, linkType: o?.type ?? null, linkId: o?.id ?? null })); setLinkLabel(o?.label ?? '') }} />

        <label className="mf-field"><span>Agenda / notes</span>
          <textarea className="input" rows={3} value={form.agenda} onChange={(e) => set('agenda', e.target.value)} style={{ resize: 'vertical' }} />
        </label>
        <div className="mf-field"><span>Files <small className="tf-hint">· any file up to {MEETING_MAX_MB} MB, at most {MEETING_MAX_FILES}; everyone on the meeting can open them</small></span>
          {keptFiles.map((f) => (
            <div key={f.file} className="mf-link"><Paperclip size={15} /> <span>{f.name} <small className="tf-hint">{fileSize(f.size)}</small></span>
              <button type="button" className="ts-file__x" onClick={() => setKeptFiles((k) => k.filter((x) => x.file !== f.file))} aria-label={`Remove ${f.name}`}><X size={14} /></button></div>
          ))}
          {newFiles.map((f, i) => (
            <div key={`${f.name}-${i}`} className="mf-link"><Paperclip size={15} /> <span>{f.name} <small className="tf-hint">{fileSize(f.size)} · added on save</small></span>
              <button type="button" className="ts-file__x" onClick={() => setNewFiles((n) => n.filter((_, k) => k !== i))} aria-label={`Remove ${f.name}`}><X size={14} /></button></div>
          ))}
          {keptFiles.length + newFiles.length < MEETING_MAX_FILES ? (
            <label className="btn btn-outline btn-sm" style={{ alignSelf: 'flex-start', cursor: 'pointer' }}>
              <Paperclip size={14} /> Attach files
              <input type="file" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = '' }} />
            </label>
          ) : null}
        </div>
        <label className="mt-check"><input type="checkbox" checked={form.email} onChange={(e) => set('email', e.target.checked)} /> {meeting ? 'Email the update to everyone (their calendar changes too)' : 'Email the calendar invite (adds it to their Google Calendar)'}</label>
      </div>
    </Modal>
  )
}

/** About a client, enquiry or tender (optional): type to search */
function LinkPicker({ value, onChange }: { value: LinkOption | null; onChange: (o: LinkOption | null) => void }) {
  const [q, setQ] = useState('')
  const [options, setOptions] = useState<LinkOption[]>([])
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    const t = window.setTimeout(() => { meetingsApi.linkOptions(q).then(setOptions).catch(() => setOptions([])) }, 250)
    return () => window.clearTimeout(t)
  }, [q, open])
  if (value) {
    return (
      <div className="mf-field"><span>About</span>
        <div className="mf-link"><Link2 size={15} /> <span>{value.label || 'Linked record'}</span><button type="button" className="ts-file__x" onClick={() => onChange(null)} aria-label="Remove link"><X size={14} /></button></div>
      </div>
    )
  }
  return (
    <div className="mf-field mf-linkpick"><span>About a client, enquiry or tender (optional)</span>
      <input className="input" value={q} onChange={(e) => { setQ(e.target.value); setOpen(true) }} onFocus={() => setOpen(true)} onBlur={() => window.setTimeout(() => setOpen(false), 200)} placeholder="Type a name, enquiry no. or tender ID" />
      {open && options.length ? (
        <ul className="mf-options">
          {options.map((o) => <li key={`${o.type}-${o.id}`}><button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { onChange(o); setQ(''); setOpen(false) }}>{o.label}</button></li>)}
        </ul>
      ) : null}
    </div>
  )
}

