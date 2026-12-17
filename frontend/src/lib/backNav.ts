/**
 * Browser Back / Forward on the computer.
 *
 *  - Every page has its own address (/tenders, /inquiries …), and a record opened in it its own too
 *    (/reports/NCS-LAB-2026-109211): opening one adds it to the browser history, so Back goes to the one before,
 *    Forward comes back, and a refresh, a bookmark or a copied link opens the same one. Older #/page links still open.
 *  - An open pop-up (Modal) is closed by Back first, staying on the page; when something was typed in it, Back asks
 *    before closing. Pop-ups add no history entries of their own: Back is taken back to the page's entry instead.
 *
 * The phone app keeps its own Back (to the tabs, then out of the app): see MobileApp.
 */

const LEGACY = '#/'

// An older address (/#/tenders) is moved to the clean one (/tenders) before anything reads it
if (typeof window !== 'undefined' && window.location.hash.startsWith(LEGACY)) {
  const rest = window.location.hash.slice(LEGACY.length)
  window.history.replaceState(null, '', `/${rest}`)
}

/** Pages whose address is spelt differently from their key (the key stays as it is in the code and the database) */
const PATH_OF: Record<string, string> = { inquiries: 'enquiries' }
const KEY_OF: Record<string, string> = Object.fromEntries(Object.entries(PATH_OF).map(([k, v]) => [v, k]))

// An old address (/inquiries/…) is moved to the one the page is called by (/enquiries/…); old links keep working
if (typeof window !== 'undefined') {
  const [first, ...rest] = window.location.pathname.split('/').filter(Boolean)
  if (first && PATH_OF[first]) window.history.replaceState(null, '', `/${[PATH_OF[first], ...rest].join('/')}${window.location.search}${window.location.hash}`)
}

const segments = () => window.location.pathname.split('/').filter(Boolean)

/** The page key in the address, or null (no page named: the dashboard) */
export function pageFromAddress(): string | null {
  const part = decodeURIComponent(segments()[0] ?? '').trim()
  const key = KEY_OF[part] ?? part
  return /^[a-z0-9_]{1,40}$/.test(key) ? key : null
}

/** The record opened in the page (/reports/NCS-LAB-2026-109211 → NCS-LAB-2026-109211), or null */
export function recordFromAddress(page: string): string | null {
  if (pageFromAddress() !== page) return null
  const rest = segments().slice(1).map(decodeURIComponent).join('/').trim()
  return rest || null
}

const addressOf = (key: string, record?: string | null) =>
  key === 'dashboard' ? '/' : `/${PATH_OF[key] ?? key}${record ? `/${record.split('/').map(encodeURIComponent).join('/')}` : ''}`

/** Opens a page of the app in a new browser tab. Call it straight from the click (pop-up blockers). */
export function openPageInNewTab(key: string): void {
  const w = window.open(addressOf(key), '_blank')
  if (!w) window.alert('Allow pop-ups for this site to open the page in a new tab.')
}

/** Where the app was before the last Back, to put it back when Back only closed a pop-up */
let current = typeof window === 'undefined' ? '' : window.location.href
const remember = () => { current = window.location.href }

/** A page was opened: a new history entry, unless the address already shows it (it came from Back / Forward) */
export function showPageInAddress(key: string, replace = false): void {
  if ((pageFromAddress() ?? 'dashboard') === key) { remember(); return }
  if (replace) window.history.replaceState(null, '', addressOf(key))
  else window.history.pushState(null, '', addressOf(key))
  remember()
}

/** A record was opened in the page (or closed: null): its own history entry, so Back closes it */
export function showRecordInAddress(page: string, record: string | null, replace = false): void {
  if ((pageFromAddress() ?? 'dashboard') !== page || recordFromAddress(page) === record) { remember(); return }
  if (replace) window.history.replaceState(null, '', addressOf(page, record))
  else window.history.pushState(null, '', addressOf(page, record))
  remember()
}

/** Back / Forward that changed the record of this page */
export function onRecordFromHistory(page: string, go: (record: string | null) => void): () => void {
  const fn = () => { if (pageFromAddress() === page) go(recordFromAddress(page)) }
  window.addEventListener('popstate', fn)
  return () => window.removeEventListener('popstate', fn)
}

/** Back / Forward to another page; returns a remover */
export function onPageFromHistory(go: (key: string) => void): () => void {
  const fn = () => { remember(); go(pageFromAddress() ?? 'dashboard') }
  window.addEventListener('popstate', fn)
  return () => window.removeEventListener('popstate', fn)
}

// ---------------------------------------------------------------- pop-ups

interface Open { close: () => void; dirty: () => boolean }
const open: Open[] = []

/** A pop-up is open (computer only): Back closes it. Returns the call for when it goes away. */
export function closeOnBack(entry: Open): () => void {
  open.push(entry)
  return () => { const at = open.indexOf(entry); if (at >= 0) open.splice(at, 1) }
}

if (typeof window !== 'undefined') {
  // Registered before the app's own listener, so a Back that only closes a pop-up never changes the page
  window.addEventListener('popstate', (e) => {
    const top = open.at(-1)
    if (!top) return
    e.stopImmediatePropagation()
    // Stay where we were: the entry Back left is put back
    window.history.pushState(null, '', current)
    if (top.dirty() && !window.confirm('Close this window? What you typed will be lost.')) return
    top.close()
  })
}
