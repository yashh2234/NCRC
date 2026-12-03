import { useCallback, useEffect, useRef, useState } from 'react'
import { Camera, House, MapPin, RefreshCw, TimerReset, X } from 'lucide-react'
import { awayFromOffice, clock, dmy, duration, hrApi, locate, type AttendanceStatus, type DevicePlace } from '../lib/hr'
import { WfhAsk, WfhWaiting } from '../components/WfhBits'
import { PUNCH_EVENT } from '../components/PunchButton'
import { TimeWheel } from '../components/TimeWheel'

/** Smaller photo: enough to see the face, small enough for a weak signal */
const MAX_SIDE = 640

/** Check in / out from the phone: location and a front-camera photo */
export function PunchSheet({ status, seconds, locked = false, onClose }: { status: AttendanceStatus; seconds: number; /** The daily check in: cannot be closed */ locked?: boolean; onClose: () => void }) {
  const out = status.checked_in
  const gpsOnly = Boolean(status.gps_only)
  const missed = out ? null : status.missed_out ?? null
  const [leftAt, setLeftAt] = useState('')
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [camera, setCamera] = useState<'starting' | 'live' | 'failed'>('starting')
  const [cameraProblem, setCameraProblem] = useState('')
  const [photo, setPhoto] = useState<string | null>(null)
  const [place, setPlace] = useState<DevicePlace | null>(null)
  const [looking, setLooking] = useState(true)
  const [placeProblem, setPlaceProblem] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [asking, setAsking] = useState(false)
  // Away from the office (or no location): no check in and no photo, only urgent work from home (an admin approves it)
  const away = !out && !looking && awayFromOffice(status, place)
  const wfhOnly = away && !gpsOnly
  const rejected = status.wfh?.status === 'rejected' ? status.wfh : null
  /** The camera runs only while a check in with a photo is possible */
  const wantCamera = useRef(true)
  const waiting = !out && status.wfh?.status === 'pending' ? status.wfh : null

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
  }, [])

  const startCamera = useCallback(async () => {
    setCamera('starting')
    setCameraProblem('')
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('This phone browser cannot use the camera here.')
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 960 } }, audio: false })
      if (!wantCamera.current) { stream.getTracks().forEach((t) => t.stop()); return }
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play().catch(() => undefined)
      }
      setCamera('live')
    } catch (e) {
      const name = (e as DOMException).name
      setCameraProblem(name === 'NotAllowedError'
        ? 'The camera is blocked for this app. Allow it in the phone settings, or check in with a note.'
        : (e as Error).message || 'The camera could not start.')
      setCamera('failed')
    }
  }, [])

  const findPlace = useCallback(() => {
    setLooking(true)
    setPlaceProblem('')
    locate().then(setPlace).catch((e: Error) => setPlaceProblem(e.message)).finally(() => setLooking(false))
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    findPlace()
    return stopCamera
  }, [findPlace, stopCamera])

  // Camera on at the office, off away from it
  useEffect(() => {
    wantCamera.current = !gpsOnly && !wfhOnly
    if (!wantCamera.current) { stopCamera(); return }
    if (!streamRef.current && !photo) void startCamera()
  }, [gpsOnly, wfhOnly, photo, startCamera, stopCamera])

  const take = () => {
    const video = videoRef.current
    if (!video || !video.videoWidth) return
    const scale = Math.min(1, MAX_SIDE / Math.max(video.videoWidth, video.videoHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(video.videoWidth * scale)
    canvas.height = Math.round(video.videoHeight * scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    // Mirror back, so the saved photo is not reversed
    ctx.translate(canvas.width, 0)
    ctx.scale(-1, 1)
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
    setPhoto(canvas.toDataURL('image/jpeg', 0.72))
    stopCamera()
  }

  const retake = () => {
    setPhoto(null)
    void startCamera()
  }

  // A photo is needed; without a working camera a note says why
  const needsNote = camera === 'failed' && !photo
  const canSave = gpsOnly
    ? !saving && !looking && place !== null && (!missed || leftAt !== '') && !away
    : !saving && !looking && !away && (photo !== null || (needsNote && note.trim() !== '')) && (out || place !== null) && (!missed || leftAt !== '')

  const save = async () => {
    setSaving(true)
    setError('')
    try {
      await hrApi.punch({
        action: out ? 'out' : 'in',
        ...(place ?? {}),
        ...(note.trim() && !gpsOnly ? { note: note.trim() } : {}),
        ...(photo && !gpsOnly ? { selfie: photo } : {}),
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
  const closable = !locked || (gpsOnly && away)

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
            <p>{dmy(status.date)}{status.spells.length ? ` · ${duration(seconds)} today` : ''}</p>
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
          {status.spells.length ? <p className="m-muted">Today: {status.spells.map((s) => `${clock(s.check_in_at)} – ${s.check_out_at ? clock(s.check_out_at) : 'now'}`).join(', ')}</p> : null}

          {gpsOnly || wfhOnly ? null : <>
          <div className="m-camera">
            {photo ? <img src={photo} alt="Your photo" /> : <video ref={videoRef} playsInline muted autoPlay />}
            {camera === 'starting' && !photo ? <span className="m-camera__msg">Starting camera…</span> : null}
            {camera === 'failed' && !photo ? <span className="m-camera__msg">{cameraProblem}</span> : null}
          </div>
          <div className="m-row-buttons">
            {photo ? (
              <button type="button" className="m-btn m-btn--ghost" onClick={retake}><RefreshCw size={16} /> Retake</button>
            ) : camera === 'failed' ? (
              <button type="button" className="m-btn m-btn--ghost" onClick={() => void startCamera()}><RefreshCw size={16} /> Try camera again</button>
            ) : (
              <button type="button" className="m-btn m-btn--ghost" onClick={take} disabled={camera !== 'live'}><Camera size={16} /> Take photo</button>
            )}
          </div>
          </>}

          <p className={`m-note ${place && !away ? 'm-note--ok' : placeProblem || away ? 'm-note--warn' : ''}`}>
            <MapPin size={16} />
            <span>{looking ? 'Finding your location…' : place ? (away ? `Outside the office (location within about ${place.accuracy} m).` : `Location found (within about ${place.accuracy} m).`) : placeProblem}</span>
            {!looking && (!place || away) ? <button type="button" className="m-link" onClick={findPlace}>Try again</button> : null}
          </p>

          {gpsOnly && away ? <p className="m-note m-note--warn"><MapPin size={16} /> <span>You are not at the office. Check in when you reach the office.</span></p> : null}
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
          {gpsOnly || away ? null : <label className="m-field">
            <span>{needsNote ? 'Why no photo? (needed)' : 'Note (optional)'}</span>
            <input maxLength={250} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>}
          {error ? <p className="m-error" role="alert">{error}</p> : null}
        </div>

        {wfhOnly ? null : <div className="m-sheet__foot">
          <button type="button" className={`m-btn m-btn--block ${out ? 'm-btn--danger' : 'm-btn--primary'}`} disabled={!canSave} onClick={() => void save()}>
            {saving ? 'Saving…' : out ? 'Check Out' : 'Check In'}
          </button>
        </div>}
      </div>
    </div>
  )
}
