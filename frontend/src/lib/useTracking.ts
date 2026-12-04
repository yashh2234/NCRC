import { useEffect } from 'react'
import { useAuth } from './auth'
import { api, getToken } from './api'

/** Notes that a page was opened. */
export function useTracking(page?: string) {
  const { user } = useAuth()
  useEffect(() => {
    if (user && page) api.trackPage(page).catch(() => {})
  }, [user?.id, page]) // eslint-disable-line react-hooks/exhaustive-deps
}

/** "Online" and "last seen" only: no time is counted. The online dot allows 5 minutes. */
const PING_MS = 2 * 60_000
/** Without mouse, keyboard or touch for this long the software is only left open: no ping, the user shows offline */
const AWAY_MS = 60 * 60_000
const LAST_INPUT = 'ut_last_input'
const LAST_PING = 'ut_last_ping'

const read = (key: string) => Number(localStorage.getItem(key)) || 0

/**
 * Tells the server the user is here, for "online" and "last seen". All tabs share one clock (localStorage):
 * whichever tab is due sends the ping, so two open tabs send one.
 */
export function usePresence() {
  const { user } = useAuth()
  const userId = user?.id

  useEffect(() => {
    if (!userId) return
    let noted = 0
    const input = () => {
      const now = Date.now()
      if (now - noted < 5000) return
      noted = now
      localStorage.setItem(LAST_INPUT, String(now))
    }
    input()

    const ping = () => {
      const now = Date.now()
      if (now - read(LAST_PING) < PING_MS - 5000 || now - read(LAST_INPUT) > AWAY_MS) return
      localStorage.setItem(LAST_PING, String(now))
      api.trackPing().catch(() => {
        // Signed out by the admin (or the login has ended): show the login page
        if (!getToken()) window.location.reload()
      })
    }
    ping()

    const timer = window.setInterval(ping, PING_MS)
    const events = ['mousemove', 'mousedown', 'keydown', 'wheel', 'touchstart'] as const
    events.forEach((e) => window.addEventListener(e, input, { passive: true }))
    return () => {
      window.clearInterval(timer)
      events.forEach((e) => window.removeEventListener(e, input))
    }
  }, [userId])
}
