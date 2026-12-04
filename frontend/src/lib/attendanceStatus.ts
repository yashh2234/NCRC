import { useEffect, useState } from 'react'
import { hrApi, type AttendanceStatus } from './hr'

/** Fired after a check in / check out; everything showing the status (and My Attendance) reloads */
export const PUNCH_EVENT = 'attendance-changed'

/**
 * One check-in status for the whole page. The top-bar button and the phone's cards, sheets and check-in screen all
 * read it, so opening the app or coming back to it asks the server once instead of once per component.
 */
interface Snapshot { status: AttendanceStatus | null; loadedAt: number }

let snapshot: Snapshot = { status: null, loadedAt: 0 }
let pending: Promise<void> | null = null
let pendingSince = 0
const listeners = new Set<(s: Snapshot) => void>()

const publish = (next: Snapshot) => {
  snapshot = next
  listeners.forEach((fn) => fn(next))
}

/** Asks the server again. Calls made together (several components at once) share one request; `force` after a punch. */
export function reloadAttendanceStatus(force = false): Promise<void> {
  if (!force && pending && Date.now() - pendingSince < 1000) return pending
  pendingSince = Date.now()
  const request = hrApi.status()
    .then((status) => publish({ status, loadedAt: Date.now() }))
    .catch(() => undefined)
    .finally(() => { if (pending === request) pending = null })
  pending = request
  return request
}

// One listener for the page (not one per component): a punch always asks again, even if a request is running
if (typeof window !== 'undefined') {
  window.addEventListener(PUNCH_EVENT, () => { if (listeners.size) void reloadAttendanceStatus(true) })
}

/** Status already fetched by the page's first request (the start-up bundle) */
export function primeAttendanceStatus(status: AttendanceStatus | null | undefined) {
  if (status) publish({ status, loadedAt: Date.now() })
}

/**
 * The shared status. `whenShown`: also ask again when the page comes back on screen (the phone);
 * `pollMs`: and every so often while it is on screen (the computer: checked in somewhere else, a new day).
 */
export function useAttendanceStatus({ whenShown = false, pollMs = 0 }: { whenShown?: boolean; pollMs?: number } = {}) {
  const [state, setState] = useState(snapshot)

  useEffect(() => {
    listeners.add(setState)
    // Fresh enough when another component (or the start-up bundle) has just loaded it
    if (Date.now() - snapshot.loadedAt > 5000) void reloadAttendanceStatus()
    const shown = () => { if (document.visibilityState === 'visible' && Date.now() - snapshot.loadedAt > 5000) void reloadAttendanceStatus() }
    if (whenShown) document.addEventListener('visibilitychange', shown)
    const poll = pollMs ? window.setInterval(() => { if (document.visibilityState === 'visible') void reloadAttendanceStatus() }, pollMs) : 0
    return () => {
      listeners.delete(setState)
      if (whenShown) document.removeEventListener('visibilitychange', shown)
      if (poll) window.clearInterval(poll)
    }
  }, [whenShown, pollMs])

  return { status: state.status, loadedAt: state.loadedAt, reload: reloadAttendanceStatus }
}
