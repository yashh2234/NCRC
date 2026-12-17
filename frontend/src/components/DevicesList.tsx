import { useCallback, useEffect, useState } from 'react'
import { LogOut, Monitor, Smartphone } from 'lucide-react'
import { api } from '../lib/api'
import { hrApi } from '../lib/hr'
import { dateTimeOf } from '../lib/time'

interface Row { id: number; device: string; ip: string | null; since: string | null; seen: string | null; here: boolean }

const isPhone = (device: string) => /android|iphone|ipad|mobile/i.test(device)

/**
 * Where someone is signed in now, each with Sign out, and "Sign out of all other devices".
 * `userId`: an admin looking at a user (Users → Devices); without it: the user's own devices (My profile).
 */
export function DevicesList({ userId, name }: { userId?: number; name?: string }) {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<number | 'all' | null>(null)

  const load = useCallback(async () => {
    try {
      const list: Row[] = userId
        ? (await hrApi.devices(userId)).map((d) => ({ id: d.id, device: d.device, ip: d.ip, since: d.logged_in_at, seen: d.last_seen_at, here: d.this_one }))
        : (await api.sessions()).data.filter((s) => s.signed_in ?? s.active)
          .map((s) => ({ id: s.id, device: s.device || 'Unknown device', ip: s.ip_address, since: s.logged_in_at, seen: s.last_seen_at, here: Boolean(s.current) }))
      setRows(list)
      setError('')
    } catch (e) {
      setError((e as Error).message || 'Could not load the devices')
    }
  }, [userId])
  // eslint-disable-next-line react-hooks/set-state-in-effect -- set after the request comes back
  useEffect(() => { void load() }, [load])

  const signOut = async (row: Row) => {
    if (!window.confirm(`Sign out ${row.device}${userId && name ? ` of ${name}` : ''}?`)) return
    setBusy(row.id)
    try {
      if (userId) await hrApi.signOutSession(row.id)
      else await api.revokeSession(row.id)
      await load()
    } catch (e) { window.alert((e as Error).message || 'Could not sign out') } finally { setBusy(null) }
  }
  const signOutAll = async () => {
    if (!window.confirm(userId ? `Sign ${name ?? 'this user'} out of every device?` : 'Sign out of all your other devices? This one stays signed in.')) return
    setBusy('all')
    try {
      if (userId) await hrApi.signOutUser(userId)
      else await api.signOutOtherSessions()
      await load()
    } catch (e) { window.alert((e as Error).message || 'Could not sign out') } finally { setBusy(null) }
  }

  if (error) return <p className="hr-error">{error}</p>
  if (!rows) return <p className="text-muted">Loading…</p>
  const others = rows.filter((r) => !r.here)
  return (
    <div className="devices">
      {rows.length === 0 ? <p className="text-muted" style={{ margin: 0 }}>Not signed in on any device.</p> : rows.map((r) => (
        <div key={r.id} className="devices__row">
          {isPhone(r.device) ? <Smartphone size={20} /> : <Monitor size={20} />}
          <div>
            <strong>{r.device}{r.here ? <span className="devices__here">This device</span> : null}</strong>
            <span>{[r.seen ? `Last seen ${dateTimeOf(r.seen)}` : '', r.since ? `signed in ${dateTimeOf(r.since)}` : '', r.ip ? `IP ${r.ip}` : ''].filter(Boolean).join(' · ')}</span>
          </div>
          {r.here ? null : <button type="button" className="btn btn-outline btn-sm" disabled={busy !== null} onClick={() => void signOut(r)}>{busy === r.id ? 'Signing out…' : 'Sign out'}</button>}
        </div>
      ))}
      {others.length ? (
        <button type="button" className="btn btn-outline btn-sm devices__all" disabled={busy !== null} onClick={() => void signOutAll()}>
          <LogOut size={15} /> {busy === 'all' ? 'Signing out…' : userId ? 'Sign out of all devices' : 'Sign out of all other devices'}
        </button>
      ) : null}
    </div>
  )
}
