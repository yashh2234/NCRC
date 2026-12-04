import { api, type NotificationFeed } from './api'

/**
 * The bell: list and unread count in one request. Calls made while one is on its way share it, so opening the page
 * (or a notification link) asks once. After marking something read, ask with `fresh` to get the new state.
 */
let primed: { feed: NotificationFeed; at: number } | null = null
let pending: Promise<NotificationFeed> | null = null

/** Already fetched by the page's start-up request */
export function primeNotificationFeed(feed: NotificationFeed | null | undefined) {
  if (feed) primed = { feed, at: Date.now() }
}

export function loadNotificationFeed(fresh = false): Promise<NotificationFeed> {
  if (fresh) primed = null
  else if (primed && Date.now() - primed.at < 10000) return Promise.resolve(primed.feed)
  if (!fresh && pending) return pending
  const request = api.notificationFeed().finally(() => { if (pending === request) pending = null })
  pending = request
  return request
}
