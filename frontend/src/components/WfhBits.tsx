import { useEffect, useState } from 'react'
import { Building2, Clock, House, X } from 'lucide-react'
import { clock, hrApi, type AttendanceStatus, type DevicePlace, type WfhRequest } from '../lib/hr'

/** The same event as PunchButton's: the check in reloads its status */
const RELOAD = 'attendance-changed'

export type AwayMode = 'site' | 'wfh' | null

/** Away from the office (or without location): a site visit, or urgent work from home that an admin approves */
export function AwayChoice({ status, mode, onMode }: { status: AttendanceStatus; mode: AwayMode; onMode: (m: AwayMode) => void }) {
  const rejected = status.wfh?.status === 'rejected' ? status.wfh : null
  return (
    <div className="wfh-choice">
      <p className="wfh-choice__lead">You are not at the office. Where are you working?</p>
      <button type="button" className={`wfh-opt${mode === 'site' ? ' on' : ''}`} aria-pressed={mode === 'site'} onClick={() => onMode('site')}>
        <Building2 size={18} />
        <span><strong>At site / client visit</strong><small>Write the site or client below. An admin approves it; the day counts once approved. No tasks until you check out.</small></span>
      </button>
      <button type="button" className={`wfh-opt wfh-opt--home${mode === 'wfh' ? ' on' : ''}`} aria-pressed={mode === 'wfh'} disabled={Boolean(rejected)} onClick={() => onMode('wfh')}>
        <House size={18} />
        <span>
          <strong>Work from home</strong>
          <small>{rejected ? `Not approved today${rejected.remark ? `: ${rejected.remark}` : ''}` : 'An admin approves it first. Not counted as present.'}</small>
        </span>
      </button>
    </div>
  )
}

/** The reason for work from home, sent to the admins */
export function WfhAsk({ place }: { place: DevicePlace | null }) {
  const [reason, setReason] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const send = async () => {
    setSending(true)
    setError('')
    try {
      await hrApi.askWfh({ reason: reason.trim(), ...(place ?? {}) })
      window.dispatchEvent(new Event(RELOAD))
    } catch (e) { setError((e as Error).message); setSending(false) }
  }
  return (
    <div className="wfh-ask">
      <label>
        <span>What work do you need to do? (needed)</span>
        <textarea className="input" rows={3} maxLength={1000} value={reason} autoFocus placeholder="e.g. Client needs the revised report today" onChange={(e) => setReason(e.target.value)} />
      </label>
      {error ? <p className="hr-error" role="alert">{error}</p> : null}
      <button type="button" className="btn btn-primary wfh-send" disabled={sending || !reason.trim()} onClick={() => void send()}>
        <House size={16} /> {sending ? 'Sending…' : 'Send to admin for approval'}
      </button>
    </div>
  )
}

/** Waiting for an admin; it opens by itself once approved */
export function WfhWaiting({ request }: { request: WfhRequest }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // Look again every 20 seconds, so the software opens soon after the approval
  useEffect(() => {
    const t = window.setInterval(() => { if (document.visibilityState === 'visible') window.dispatchEvent(new Event(RELOAD)) }, 20000)
    return () => window.clearInterval(t)
  }, [])
  const cancel = async () => {
    setBusy(true)
    try { await hrApi.cancelWfh(request.id); window.dispatchEvent(new Event(RELOAD)) } catch (e) { setError((e as Error).message); setBusy(false) }
  }
  return (
    <div className="wfh-wait">
      <div className="wfh-wait__icon"><Clock size={22} /></div>
      <strong>Work from home sent · waiting for approval</strong>
      <p>“{request.reason}”</p>
      <small>Sent {request.created_at ? clock(request.created_at) : ''}. The software opens by itself once an admin approves.</small>
      {error ? <p className="hr-error" role="alert">{error}</p> : null}
      <button type="button" className="ghost-button" disabled={busy} onClick={() => void cancel()}><X size={14} /> Cancel request and check in instead</button>
    </div>
  )
}
