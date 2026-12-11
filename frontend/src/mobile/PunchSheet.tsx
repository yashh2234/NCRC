import { useCallback, useEffect, useState } from 'react'
import { House, MapPin, TimerReset, X } from 'lucide-react'
import { atSite, awayFromOffice, clock, dmy, duration, hrApi, locate, type AttendanceStatus, type DevicePlace } from '../lib/hr'
import { WfhAsk, WfhWaiting } from '../components/WfhBits'
import { PUNCH_EVENT } from '../components/PunchButton'
import { TimeWheel } from '../components/TimeWheel'
import { checkInLater } from '../lib/attendanceStatus'

/** Check in / out from the phone: by location only (no photo) */
export function PunchSheet({ status, seconds, locked = false, onClose }: { status: AttendanceStatus; seconds: number; /** The daily check in: cannot be closed */ locked?: boolean; onClose: () => void }) {
  const out = status.checked_in
  const gpsOnly = Boolean(status.gps_only)
  const missed = out ? null : status.missed_out ?? null
  const [leftAt, setLeftAt] = useState('')
  const [place, setPlace] = useState<DevicePlace | null>(null)
  const [looking, setLooking] = useState(true)
  const [placeProblem, setPlaceProblem] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [asking, setAsking] = useState(false)
  // Away from the office (or no location): no check in, only urgent work from home (an admin approves it)
  const away = !out && !looking && awayFromOffice(status, place)
  // Job role PMC away from the office and their sites: may check in, but it waits for approval
  const pmcAway = gpsOnly && Boolean(status.no_timing) && away
  const siteName = !out && !looking ? atSite(status, place) : null
  const wfhOnly = away && !gpsOnly
  const rejected = status.wfh?.status === 'rejected' ? status.wfh : null
  const waiting = !out && status.wfh?.status === 'pending' ? status.wfh : null

  const findPlace = useCallback(() => {
    setLooking(true)
    setPlaceProblem('')
    locate().then(setPlace).catch((e: Error) => setPlaceProblem(e.message)).finally(() => setLooking(false))
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    findPlace()
  }, [findPlace])

  const canSave = gpsOnly
    ? !saving && !looking && place !== null && (!missed || leftAt !== '') && (!away || pmcAway)
    : !saving && !looking && !away && (out || place !== null) && (!missed || leftAt !== '')

  // Checking out before the office end time: confirm, with a reason (the admins see it)
  const nowHm = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' })
  const early = Boolean(out && status.office_end && nowHm < status.office_end)
  const endText = (() => {
    const [h, m] = (status.office_end ?? '').split(':').map(Number)
    return Number.isFinite(h) ? `${String(h % 12 || 12).padStart(2, '0')}:${String(m || 0).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}` : ''
  })()
  const ready = canSave && (!early || note.trim() !== '')

  const save = async () => {
    setSaving(true)
    setError('')
    try {
      await hrApi.punch({
        action: out ? 'out' : 'in',
        ...(place ?? {}),
        ...(note.trim() && (!gpsOnly || early) ? { note: note.trim() } : {}),
        ...(missed ? { missed_out: leftAt } : {}),
      })
      window.dispatchEvent(new Event(PUNCH_EVENT))
      if ('vibrate' in navigator) navigator.vibrate(40)
      onClose()
    } catch (e) {
      setError((e as Error).message)
      setSaving(false)
    }
  }

  // Staff away from the office cannot check in, so the daily popup can be closed
  const closable = !locked || (gpsOnly && away && !pmcAway)

  if (waiting) {
    return (
      <div className="m-sheet-backdrop" role="dialog" aria-modal="true" aria-label="Work from home">
        <div className="m-sheet">
          <div className="m-sheet__head">
            <div><h2>Work from home</h2><p>{dmy(status.date)}</p></div>
            {locked ? null : <button type="button" className="m-icon-btn" onClick={onClose} aria-label="Close"><X size={20} /></button>}
          </div>
          <div className="m-sheet__body"><WfhWaiting request={waiting} /></div>
        </div>
      </div>
    )
  }

  return (
    <div className="m-sheet-backdrop" role="dialog" aria-modal="true" aria-label={out ? 'Check out' : 'Check in'}>
      <div className="m-sheet">
        <div className="m-sheet__head">
          <div>
            <h2>{locked ? 'Check in for today' : out ? 'Check out' : 'Check in'}</h2>
            <p>{dmy(status.date)}{status.spells.length && !status.no_timing ? ` · ${duration(seconds)} today` : ''}</p>
          </div>
          {closable ? <button type="button" className="m-icon-btn" onClick={onClose} aria-label="Close"><X size={20} /></button> : null}
        </div>

        <div className="m-sheet__body">
          {missed ? (
            <label className="m-field m-note m-note--warn" style={{ display: 'grid', gap: 6 }}>
              <span><TimerReset size={16} style={{ verticalAlign: '-3px' }} /> You did not check out on <strong>{dmy(missed.date)}</strong> (checked in {clock(missed.check_in_at)}). What time did you leave? (needed)</span>
              <TimeWheel ariaLabel="Time you left" required value={leftAt} onChange={setLeftAt} />
            </label>
          ) : status.forgot_on && !out ? (
            <p className="m-note m-note--warn"><TimerReset size={16} /> <span>You did not check out on {dmy(status.forgot_on)}. Ask for a correction in My Attendance if the time is wrong.</span></p>
          ) : null}
          {status.spells.length && !status.no_timing ? <p className="m-muted">Today: {status.spells.map((s) => `${clock(s.check_in_at)} – ${s.check_out_at ? clock(s.check_out_at) : 'now'}`).join(', ')}</p> : null}


          <p className={`m-note ${place && !away ? 'm-note--ok' : placeProblem || away ? 'm-note--warn' : ''}`}>
            <MapPin size={16} />
            <span>{looking ? 'Finding your location…' : place ? (away ? `Outside the office${status.sites?.length ? ' and your sites' : ''} (location within about ${place.accuracy} m).` : `${siteName ? `At the site of ${siteName}. ` : ''}Location found (within about ${place.accuracy} m).`) : placeProblem}</span>
            {!looking && (!place || away) ? <button type="button" className="m-link" onClick={findPlace}>Try again</button> : null}
          </p>

          {pmcAway ? <p className="m-note m-note--warn"><MapPin size={16} /> <span>You are not at the office or at the site of your projects. You can check in, but it waits for approval by an admin.</span></p>
            : gpsOnly && away ? <p className="m-note m-note--warn"><MapPin size={16} /> <span>You are not at the office. Check in when you reach the office.</span></p> : null}
          {wfhOnly ? (
            <div className="wfh-choice">
              <p className="wfh-choice__lead">You are not at the office, so you cannot check in. Check in when you reach the office, or ask for work from home.</p>
              {asking ? <WfhAsk place={place} /> : (
                <button type="button" className="wfh-opt wfh-opt--home" disabled={Boolean(rejected)} onClick={() => setAsking(true)}>
                  <House size={18} />
                  <span>
                    <strong>Work From Home</strong>
                    <small>{rejected ? `Not approved today${rejected.remark ? `: ${rejected.remark}` : ''}` : 'An admin approves it first. Not counted as present.'}</small>
                  </span>
                </button>
              )}
            </div>
          ) : null}
          {early ? <>
            <p className="m-note m-note--warn"><TimerReset size={16} /> <span>Office ends at <strong>{endText}</strong>. Check out early?</span></p>
            <label className="m-field">
              <span>Why are you leaving early? (needed)</span>
              <input maxLength={250} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. site visit, doctor, family work" />
            </label>
          </> : gpsOnly || away ? null : <label className="m-field">
            <span>Note (optional)</span>
            <input maxLength={250} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>}
          {error ? <p className="m-error" role="alert">{error}</p> : null}
          {!out && status.approval === 'rejected' ? <p className="m-error">{status.approval_site ? 'Your site visit was not approved' : 'Your check in without location was not approved'}{status.approval_remark ? `: ${status.approval_remark}` : ''}. {status.approval_site ? 'It does not count for the day.' : 'Turn on the location and check in again.'}</p> : null}
          {locked ? <button type="button" className="checkin-later" onClick={() => checkInLater(status.date)}>{status.no_timing ? 'Not now' : 'Not now (apply for leave, see tasks)'}</button> : null}
        </div>

        {wfhOnly ? null : <div className="m-sheet__foot">
          <button type="button" className={`m-btn m-btn--block ${out ? 'm-btn--danger' : 'm-btn--primary'}`} disabled={!ready} onClick={() => void save()}>
            {saving ? 'Saving…' : early ? 'Check Out Early' : out ? 'Check Out' : 'Check In'}
          </button>
        </div>}
      </div>
    </div>
  )
}
