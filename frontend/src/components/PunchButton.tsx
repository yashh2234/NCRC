import { useCallback, useEffect, useState } from 'react'
import { LogIn, LogOut, MapPin, TimerReset } from 'lucide-react'
import { Modal } from './Modal'
import { Req } from './ui'
import { atSite, awayFromOffice, clock, dmy, duration, hrApi, locate, type AttendanceStatus, type DevicePlace } from '../lib/hr'
import { AwayChoice, WfhAsk, WfhWaiting, type AwayMode } from './WfhBits'
import { TimeWheel } from './TimeWheel'
import { checkInLater, OPEN_PUNCH_EVENT, PUNCH_EVENT, useAttendanceStatus, useCheckInLater } from '../lib/attendanceStatus'

/** Other parts of the page (My Attendance) reload when this is fired */
export { PUNCH_EVENT }

/** Check In / Check Out in the top bar. */
export function PunchButton() {
  // Shared with the rest of the page; asked again every 5 minutes on screen (checked in on another computer, a new day)
  const { status, loadedAt } = useAttendanceStatus()
  const [now, setNow] = useState(0)
  const [open, setOpen] = useState(false)

  const later = useCheckInLater(status?.date)

  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 30000)
    // "Check in" on the banner or a page that waits for check in
    const show = () => setOpen(true)
    window.addEventListener(OPEN_PUNCH_EVENT, show)
    return () => { window.clearInterval(tick); window.removeEventListener(OPEN_PUNCH_EVENT, show) }
  }, [])

  if (!status?.kept) return null
  const seconds = status.seconds + (status.checked_in ? Math.max(0, Math.round((Math.max(now, loadedAt) - loadedAt) / 1000)) : 0)
  // First open on a working day: check in before anything else
  const must = Boolean(status.must_check_in && !status.checked_in)
  const waiting = status.checked_in && status.approval === 'pending'

  return (
    <>
      <button className={`topbar-mail punch${status.checked_in && !waiting ? ' punch--in' : ''}`} type="button" onClick={() => setOpen(true)}
        title={status.checked_in && status.no_timing ? 'Checked in' : status.checked_in ? `Checked in · ${duration(seconds)} today` : 'Check in for today'} aria-label={status.checked_in ? 'Check out' : 'Check in'}>
        {status.checked_in ? <LogOut size={17} /> : <LogIn size={17} />}
        <span>{waiting ? (status.approval_site ? 'At site · waiting approval' : 'Waiting approval') : status.checked_in && status.no_timing ? 'Check Out' : status.checked_in && status.approval_site ? `At site · Check Out · ${duration(seconds)}` : status.checked_in ? `Check Out · ${duration(seconds)}` : status.spells.length ? 'Check In again' : 'Check In'}</span>
      </button>
      {open || (must && !later) ? <PunchModal status={status} seconds={seconds} locked={must && !open} onClose={() => setOpen(false)} /> : null}
    </>
  )
}

function PunchModal({ status, seconds, locked = false, onClose }: { status: AttendanceStatus; seconds: number; locked?: boolean; onClose: () => void }) {
  const out = status.checked_in
  const gpsOnly = Boolean(status.gps_only)
  const missed = out ? null : status.missed_out ?? null
  const [leftAt, setLeftAt] = useState('')
  const [place, setPlace] = useState<DevicePlace | null>(null)
  const [looking, setLooking] = useState(true)
  /** The best reading so far while the phone is still finding the location (metres) */
  const [live, setLive] = useState<number | null>(null)
  const [problem, setProblem] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [mode, setMode] = useState<AwayMode>(null)
  // Away from the office: a site visit (checked in) or urgent work from home (asked; not checked in)
  const away = !out && !looking && awayFromOffice(status, place)
  // Job role PMC away from the office and their sites: may check in, but it waits for approval
  const pmcAway = gpsOnly && Boolean(status.no_timing) && away
  const siteName = !out && !looking ? atSite(status, place) : null
  const waiting = !out && status.wfh?.status === 'pending' ? status.wfh : null

  const find = useCallback(() => {
    setLooking(true)
    setProblem('')
    setLive(null)
    locate((p) => setLive(p.accuracy)).then(setPlace).catch((e: Error) => setProblem(e.message)).finally(() => setLooking(false))
  }, [])
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { find() }, [find])

  const save = async () => {
    setSaving(true)
    setError('')
    try {
      await hrApi.punch({ action: out ? 'out' : 'in', ...(place ?? {}), ...(note.trim() && !gpsOnly ? { note: note.trim() } : {}), ...(missed ? { missed_out: leftAt } : {}), ...(away && !gpsOnly ? { mode: 'site' as const } : {}) })
      window.dispatchEvent(new Event(PUNCH_EVENT))
      onClose()
    } catch (e) {
      setError((e as Error).message)
      setSaving(false)
    }
  }

  if (waiting) {
    return (
      <Modal title="Work from home" subtitle={dmy(status.date)} size="sm" onClose={onClose} footer={null} locked={locked}>
        <WfhWaiting request={waiting} />
      </Modal>
    )
  }

  const asking = away && mode === 'wfh'
  // Staff: location only; away from the office they cannot check in (and may close the daily popup)
  // Checking out never waits for the location (GPS off or not found): only the check in must be at the office
  const blocked = gpsOnly ? (out ? looking : looking || !place || Boolean(missed && !leftAt) || (away && !pmcAway)) : null
  return (
    <Modal title={locked ? 'Good morning! Check in for today' : out ? 'Check out' : 'Check in'} subtitle={dmy(status.date)} size="sm" onClose={onClose} onSave={() => void save()} saving={saving}
      footer={asking ? null : undefined}
      saveDisabled={blocked ?? (looking || (!out && !place && !note.trim()) || Boolean(missed && !leftAt) || (away && (mode !== 'site' || !note.trim())))} saveLabel={out ? 'Check Out' : 'Check In'} locked={locked && !(gpsOnly && away)}>
      {missed ? (
        <label className="hr-note hr-note--warn" style={{ display: 'grid', gap: 6, marginBottom: 12 }}>
          <span><TimerReset size={15} style={{ verticalAlign: '-2px' }} /> You did not check out on <strong>{dmy(missed.date)}</strong> (checked in {clock(missed.check_in_at)}). What time did you leave?<Req /></span>
          <TimeWheel ariaLabel="Time you left" required value={leftAt} onChange={setLeftAt} style={{ maxWidth: 180 }} />
        </label>
      ) : status.forgot_on && !out ? (
        <p className="hr-note hr-note--warn"><TimerReset size={15} /> <span>You did not check out on {dmy(status.forgot_on)}. If the time is wrong, ask for a correction in My Attendance.</span></p>
      ) : null}
      {status.spells.length && !status.no_timing ? <p style={{ margin: '0 0 12px', fontSize: '0.88rem' }}>Today: {status.spells.map((s) => `${clock(s.check_in_at)} – ${s.check_out_at ? clock(s.check_out_at) : 'now'}`).join(', ')} · <strong>{duration(seconds)}</strong></p> : null}
      <p className={`hr-note ${place ? 'hr-note--ok' : problem ? 'hr-note--warn' : ''}`}>
        <MapPin size={15} />
        <span>{looking ? `Finding your location…${live !== null ? ` (within about ${live} m so far)` : ''}` : place ? `${siteName ? `At the site of ${siteName}. ` : ''}Location found (within about ${place.accuracy} m). It is saved with your ${out ? 'check out' : 'check in'}.` : out ? `${problem} You can still check out.` : problem}</span>
        {!looking && !place ? <button type="button" className="ghost-button" onClick={find}>Try again</button> : null}
      </p>
      {pmcAway ? <p className="hr-note hr-note--warn"><MapPin size={15} /> <span>You are not at the office or at the site of your projects. You can check in, but it waits for approval by an admin.</span></p>
        : gpsOnly && away ? <p className="hr-note hr-note--warn"><MapPin size={15} /> <span>You are not at the office. Check in when you reach the office.</span></p> : null}
      {away && !gpsOnly ? <AwayChoice status={status} mode={mode} onMode={setMode} /> : null}
      {gpsOnly ? null : asking ? <WfhAsk place={place} /> : away && mode !== 'site' ? null : (
        <label style={{ display: 'block', marginTop: 12 }}><span>{away ? 'Which site or client? (needed)' : !out && !place && !looking ? 'Where are you working today? (needed without location)' : 'Note (optional), e.g. site name'}</span>
          <input className="input" maxLength={250} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
      )}
      {error ? <p role="alert" style={{ color: '#b91c1c', margin: '10px 0 0' }}>{error}</p> : null}
{status.marked ? <p className="hr-note" style={{ marginTop: 10 }}><span>Today is marked <b>{status.marked.code}</b>{status.marked.by ? ` by ${status.marked.by}` : ''}{status.marked.reason ? `: ${status.marked.reason}` : ''}.</span></p> : null}
      {!out && status.approval === 'rejected' ? <p className="hr-note hr-note--warn" style={{ marginTop: 10 }}><MapPin size={15} /> <span>{status.approval_site ? 'Your site visit was not approved' : 'Your check in without location was not approved'}{status.approval_remark ? `: ${status.approval_remark}` : ''}. {status.approval_site ? 'It does not count for the day.' : 'Turn on the location and check in again.'}</span></p> : null}
      {!out && !gpsOnly && !looking && !place ? <p className="hr-note" style={{ marginTop: 10 }}>Without location your check in waits for approval by an admin.</p> : null}
      {locked ? <button type="button" className="checkin-later" onClick={() => checkInLater(status.date)}>{status.no_timing ? 'Not now' : 'Not now (apply for leave, see tasks)'}</button> : null}
    </Modal>
  )
}
