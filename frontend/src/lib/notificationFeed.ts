import { api, type NotificationFeed } from './api'

/**
 * The bell: list and unread count in one request. Calls made while one is on its way share it, so opening the page
 * (or a notification link) asks once. After marking something read, ask with `fresh` to get the new state.
 */
let primed: { feed: NotificationFeed; at: number } | null = null
let pending: Promise<NotificationFeed> | null = null
/** The stamp that came with the last feed */
let lastStamp: string | undefined
const remember = (feed: NotificationFeed) => { if (feed.stamp) lastStamp = feed.stamp; return feed }

/** Already fetched by the page's start-up request */
export function primeNotificationFeed(feed: NotificationFeed | null | undefined) {
  if (feed) { primed = { feed, at: Date.now() }; remember(feed) }
}

export function loadNotificationFeed(fresh = false): Promise<NotificationFeed> {
  if (fresh) primed = null
  else if (primed && Date.now() - primed.at < 10000) return Promise.resolve(primed.feed)
  if (!fresh && pending) return pending
  const request = api.notificationFeed().then(remember).finally(() => { if (pending === request) pending = null })
  pending = request
  return request
}

/**
 * For the timers: a small request that tells whether anything changed; the feed (up to 150 notifications) is asked
 * again only then. null = nothing changed.
 */
export async function loadNotificationFeedIfChanged(): Promise<NotificationFeed | null> {
  const { stamp } = await api.notificationState()
  if (lastStamp !== undefined && stamp === lastStamp) return null
  const feed = await loadNotificationFeed(true)
  window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED))
  return feed
}

/** Sent when the timer found new (or read) notifications: e.g. My Tasks loads again (a task given or changed) */
export const NOTIFICATIONS_CHANGED = 'notifications-changed'
