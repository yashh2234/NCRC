import { useEffect, useState } from 'react'
import { Clock, MapPin, Users, Video } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { OPEN_MEETING_KEY, meetingsApi, todayYmd, type Meeting } from '../lib/meetings'

const BEFORE = 10 * 60_000

/**
 * At the top of Home, from 10 minutes before a meeting of yours until it ends: its title, time, people and a big
 * Join button. Today's meetings are fetched once (again every 15 minutes while the page is open); the clock in
 * between runs on the device, so this asks the server nothing extra.
 */
export function JoinNowCard({ onOpen }: { onOpen: (module: string) => void }) {
  const { user } = useAuth()
  const [list, setList] = useState<Meeting[]>([])
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    let live = true
    const load = () => {
      if (document.visibilityState !== 'visible') return
      const day = todayYmd()
      meetingsApi.list(day, day).then((m) => { if (live) setList(m) }).catch(() => undefined)
    }
    load()
    const fetchTimer = window.setInterval(load, 15 * 60_000)
    const tick = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => { live = false; window.clearInterval(fetchTimer); window.clearInterval(tick) }
  }, [])

  const me = user?.id
  const shown = list.filter((m) => !m.allDay
    && (m.createdBy.id === me || m.attendees.some((a) => a.id === me))
    && m.myResponse !== 'declined'
    && new Date(m.start).getTime() - BEFORE <= now && new Date(m.end).getTime() > now)
  if (!shown.length) return null

  const open = (m: Meeting) => { sessionStorage.setItem(OPEN_MEETING_KEY, String(m.id)); onOpen('meetings') }
  return (
    <div className="join-now">
      {shown.map((m) => {
        const mins = Math.round((new Date(m.start).getTime() - now) / 60_000)
        const people = [m.createdBy.name, ...m.attendees.filter((a) => a.id !== m.createdBy.id).map((a) => a.name)]
        return (
          <section key={m.id} className="join-now__card">
            <span className={`join-now__badge${mins <= 0 ? ' is-live' : ''}`}>{mins <= 0 ? 'Now' : `In ${mins} min`}</span>
            <button type="button" className="join-now__title" onClick={() => open(m)}>{m.title}</button>
            <p><Clock size={14} /> {m.when}</p>
            {m.location ? <p><MapPin size={14} /> {m.location}</p> : null}
            <p title={people.join(', ')}><Users size={14} /> {people.slice(0, 4).join(', ')}{people.length > 4 ? ` +${people.length - 4}` : ''}</p>
            <div className="join-now__actions">
              {m.meetLink
                ? <a className="btn btn-primary join-now__join" href={m.meetLink} target="_blank" rel="noopener noreferrer"><Video size={17} /> Join meeting</a>
                : <button type="button" className="btn btn-primary join-now__join" onClick={() => open(m)}>Open meeting</button>}
            </div>
          </section>
        )
      })}
    </div>
  )
}
