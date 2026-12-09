import { useEffect, useState } from 'react'
import { Camera, MapPin } from 'lucide-react'
import { BASE_URL, getToken } from '../lib/api'
import { Modal } from './Modal'
import { Req } from './ui'
import { REQUEST_STATUS, clock, clock24, dmy, hrApi, mapUrl, placeText, type AttendanceDay, type LeaveRequest, type PunchPlace, type Spell } from '../lib/hr'
import { showSaved } from '../lib/toast'
import { TimeWheel } from './TimeWheel'

export function Pill({ color, background, children }: { color: string; background: string; children: React.ReactNode }) {
  return <span className="hr-pill" style={{ color, background }}>{children}</span>
}

export function RequestPill({ status }: { status: LeaveRequest['status'] }) {
  const s = REQUEST_STATUS[status]
  return <Pill color={s.color} background={s.background}>{s.label}</Pill>
}

/** "At office" with a link to the map, and the note written at check in / out */
/** `site`: the check in side (away from the office = a site visit) */
export function Place({ place, site = false }: { place: PunchPlace; site?: boolean }) {
  const url = mapUrl(place)
  const text = placeText(place, site)
  const title = [place.accuracy !== null ? `within about ${place.accuracy} m` : '', place.ip ? `IP ${place.ip}` : ''].filter(Boolean).join(' · ')
  return (
    <span style={{ fontSize: '0.78rem', color: place.at_office === false ? '#b45309' : '#475569' }} title={title}>
      {url ? <a href={url} target="_blank" rel="noreferrer" style={{ color: 'inherit', display: 'inline-flex', alignItems: 'center', gap: 3 }}><MapPin size={12} /> {text}</a> : text}
      {place.note ? <span style={{ display: 'block', color: '#64748b' }}>{place.note}</span> : null}
    </span>
  )
}

/** The photo taken with a punch in the phone app (private: loaded with the login, not a public link) */
export function SelfieButton({ spellId, side, at }: { spellId: number; side: 'in' | 'out'; at: string }) {
  const [url, setUrl] = useState<string | null>(null)
  const [error, setError] = useState('')
  const open = async () => {
    setError('')
    try {
      const res = await fetch(`${BASE_URL}/attendance/${spellId}/selfie/${side}`, { headers: { Authorization: `Bearer ${getToken() ?? ''}` } })
      if (!res.ok) throw new Error('The photo could not be loaded.')
      setUrl(URL.createObjectURL(await res.blob()))
    } catch (e) { setError((e as Error).message) }
  }
  const close = () => { if (url) URL.revokeObjectURL(url); setUrl(null) }
  return (
    <>
      <button type="button" className="ghost-button" onClick={() => void open()} title={`Photo at ${side === 'in' ? 'check in' : 'check out'}`} aria-label={`Photo at ${side === 'in' ? 'check in' : 'check out'}`}
        style={{ display: 'inline-flex', alignItems: 'center', gap: 3, padding: '0 4px', minHeight: 0, fontSize: '0.78rem', color: '#2563eb' }}>
        <Camera size={13} /> photo
      </button>
      {error ? <span style={{ fontSize: '0.75rem', color: '#b91c1c' }}>{error}</span> : null}
      {url ? (
        <Modal title={side === 'in' ? 'Check in photo' : 'Check out photo'} subtitle={`${dmy(at)} ${clock(at)}`} size="sm" onClose={close}>
          <img src={url} alt="Punch photo" style={{ display: 'block', width: '100%', maxWidth: 360, margin: '0 auto', borderRadius: 8 }} />
        </Modal>
      ) : null}
    </>
  )
}

/** "4h 07m" late, or "25m" */
const lateText = (minutes: number) => (minutes >= 60 ? `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m` : `${minutes}m`)

/** One check in → check out: the times on top, where and the photo below. `late` is in minutes, for the first check in of the day */
/** The punch photo as a small picture; a click shows it large (private: loaded with the login) */
export function SelfieThumb({ spellId, side, at }: { spellId: number; side: 'in' | 'out'; at: string }) {
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [big, setBig] = useState(false)
  useEffect(() => {
    let gone = false
    let made: string | null = null
    fetch(`${BASE_URL}/attendance/${spellId}/selfie/${side}`, { headers: { Authorization: `Bearer ${getToken() ?? ''}` } })
      .then((res) => (res.ok ? res.blob() : Promise.reject(new Error('no photo'))))
      .then((blob) => { if (!gone) { made = URL.createObjectURL(blob); setUrl(made) } })
      .catch(() => { if (!gone) setFailed(true) })
    return () => { gone = true; if (made) URL.revokeObjectURL(made) }
  }, [spellId, side])
  const label = side === 'in' ? 'Check in photo' : 'Check out photo'
  return (
    <>
      <button type="button" className="hr-thumb" title={`${label}, ${clock(at)}`} aria-label={label} disabled={!url} onClick={() => setBig(true)}>
        {url ? <img src={url} alt="" /> : failed ? <Camera size={15} /> : null}
      </button>
      {big && url ? (
        <Modal title={label} subtitle={`${dmy(at)} ${clock(at)}`} size="sm" onClose={() => setBig(false)}>
          <img src={url} alt={label} style={{ display: 'block', width: '100%', maxWidth: 360, margin: '0 auto', borderRadius: 8 }} />
        </Modal>
      ) : null}
    </>
  )
}

export function SpellLine({ spell, late }: { spell: Spell; late?: number | null }) {
  const outMark = spell.auto_closed ? <Pill color="#b45309" background="#fef3c7">no check out</Pill>
    : spell.out_entered ? <Pill color="#1d4ed8" background="#dbeafe">entered later</Pill> : null
  return (
    <div className="hr-spell">
      <div className="hr-spell__side">
        <span className="hr-spell__label">In</span>
        <span className="hr-spell__time">
          <strong>{clock(spell.check_in_at)}</strong>
          {late ? <Pill color="#b91c1c" background="#fee2e2">Late {lateText(late)}</Pill> : null}
          {spell.corrected ? <Pill color="#6d28d9" background="#ede9fe">corrected</Pill> : null}
        </span>
        <span className="hr-spell__place"><Place place={spell.in} site />{spell.in.selfie ? <SelfieButton spellId={spell.id} side="in" at={spell.check_in_at} /> : null}</span>
      </div>
      {spell.check_out_at || outMark ? <div className="hr-spell__side">
        <span className="hr-spell__label">Out</span>
        <span className="hr-spell__time">
          {spell.check_out_at ? <strong>{clock(spell.check_out_at)}</strong> : null}
          {outMark}
        </span>
        {spell.check_out_at && !outMark && spell.out && !spell.corrected ? (
          <span className="hr-spell__place"><Place place={spell.out} />{spell.out.selfie ? <SelfieButton spellId={spell.id} side="out" at={spell.check_out_at} /> : null}</span>
        ) : null}
      </div> : null}
    </div>
  )
}

/** A user asks for other check in / check out times of a day. */
export function CorrectionModal({ day, onClose, onSaved }: { day: Pick<AttendanceDay, 'date' | 'in' | 'out'>; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({ date: day.date, check_in: clock24(day.in), check_out: clock24(day.out), reason: '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }))

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      await hrApi.requestCorrection(form)
      showSaved('Request sent')
      onSaved()
    } catch (err) {
      setError((err as Error).message)
      setSaving(false)
    }
  }

  return (
    <Modal title="Ask for an attendance correction" subtitle={dmy(form.date)} size="sm" onClose={onClose} onSubmit={save} saving={saving} saveLabel="Send to admin">
      <div className="hr-form">
        <label><span>Check in<Req /></span><TimeWheel ariaLabel="Check in" required value={form.check_in} onChange={(check_in) => set({ check_in })} /></label>
        <label><span>Check out</span><TimeWheel ariaLabel="Check out" value={form.check_out} onChange={(check_out) => set({ check_out })} /></label>
        <label className="wide"><span>Reason<Req /></span><textarea className="input" required rows={3} maxLength={480} value={form.reason} onChange={(e) => set({ reason: e.target.value })} placeholder="e.g. Forgot to check out; was at the site till 6:30 pm" /></label>
      </div>
      {error ? <p role="alert" className="hr-error" style={{ margin: '10px 0 0' }}>{error}</p> : null}
    </Modal>
  )
}
