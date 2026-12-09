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

// ─── Before check in ─────────────────────────────────────────────────

/** Fired to open the check in (from the banner or a "Check in first" page) */
export const OPEN_PUNCH_EVENT = 'open-check-in'
export const openCheckIn = () => window.dispatchEvent(new Event(OPEN_PUNCH_EVENT))

/** "Not now" on the daily check in: closed for this day in this tab; the pages stay limited until check in */
const LATER_KEY = 'checkin_later'
const LATER_EVENT = 'checkin-later'
export function checkInLater(date: string) {
  sessionStorage.setItem(LATER_KEY, date)
  window.dispatchEvent(new Event(LATER_EVENT))
}
export function useCheckInLater(date: string | undefined) {
  const [day, setDay] = useState(() => sessionStorage.getItem(LATER_KEY))
  useEffect(() => {
    const on = () => setDay(sessionStorage.getItem(LATER_KEY))
    window.addEventListener(LATER_EVENT, on)
    return () => window.removeEventListener(LATER_EVENT, on)
  }, [])
  return Boolean(date && day === date)
}

/** Pages that open before check in (or while a check in without location waits for approval) */
export const OPEN_BEFORE_CHECK_IN = new Set(['dashboard', 'leave', 'my_attendance', 'holidays', 'tasks', 'profile'])

/**
 * Limited until check in: a working day without a check in, or a check in without location not approved yet.
 * 'none' when attendance is not kept for the user (e.g. the super admin) or they are checked in.
 */
export function checkInLock(status: AttendanceStatus | null): 'none' | 'not_in' | 'waiting' {
  if (!status?.kept) return 'none'
  // A site visit waiting for approval only waits for pay; a check in without location also locks pages
  if (status.checked_in) return status.approval === 'pending' && !status.approval_site ? 'waiting' : 'none'
  return status.must_check_in ? 'not_in' : 'none'
}
