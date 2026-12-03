/** The bell's tabs: what waits for my approval, what happened to my work, mail, office activity and spam. */

export type NotifCategory = 'approvals' | 'updates' | 'mail' | 'activity' | 'spam'
export type NotifTab = 'all' | NotifCategory

export const NOTIF_TABS: Array<{ key: NotifTab; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'approvals', label: 'Approvals' },
  { key: 'updates', label: 'Updates' },
  { key: 'mail', label: 'Mail' },
  { key: 'activity', label: 'Activity' },
  { key: 'spam', label: 'Spam' },
]

export interface SortedNotification {
  id: number
  read: boolean
  category?: NotifCategory
  can_mark?: boolean
}

const categoryOf = (n: SortedNotification): NotifCategory => n.category ?? 'updates'

/**
 * The notifications of a tab. All = everything but spam, with unread approvals on top (they wait for me);
 * the rest stays newest first.
 */
export function inTab<T extends SortedNotification>(items: T[], tab: NotifTab): T[] {
  if (tab !== 'all') return items.filter((n) => categoryOf(n) === tab)
  const kept = items.filter((n) => categoryOf(n) !== 'spam')
  const waiting = kept.filter((n) => !n.read && categoryOf(n) === 'approvals')
  return [...waiting, ...kept.filter((n) => !waiting.includes(n))]
}

/** Unread per tab (spam is counted on its own tab only) */
export function unreadByTab(items: SortedNotification[]): Record<NotifTab, number> {
  const out: Record<NotifTab, number> = { all: 0, approvals: 0, updates: 0, mail: 0, activity: 0, spam: 0 }
  for (const n of items) {
    if (n.read) continue
    const c = categoryOf(n)
    out[c] += 1
    if (c !== 'spam') out.all += 1
  }
  return out
}

/** Tabs worth showing: All always, the others when they have something */
export function visibleTabs(items: SortedNotification[]): typeof NOTIF_TABS {
  const has = new Set(items.map(categoryOf))
  return NOTIF_TABS.filter((t) => t.key === 'all' || has.has(t.key as NotifCategory))
}
