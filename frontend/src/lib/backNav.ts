/**
 * Browser Back / Forward on the computer.
 *
 *  - Every page has its own address (#/tenders, #/inquiries …): opening a page adds it to the browser history, so Back
 *    goes to the page before, Forward comes back, and a refresh or a bookmark opens the same page.
 *  - An open pop-up (Modal) is closed by Back first, staying on the page; when something was typed in it, Back asks
 *    before closing. Pop-ups add no history entries of their own: Back is taken back to the page's entry instead.
 *
 * The phone app keeps its own Back (to the tabs, then out of the app): see MobileApp.
 */

const PREFIX = '#/'

/** The page key in the address, or null (no page named: the dashboard) */
export function pageFromAddress(): string | null {
  const hash = window.location.hash
  if (!hash.startsWith(PREFIX)) return null
  const key = decodeURIComponent(hash.slice(PREFIX.length).split('?')[0]).trim()
  return /^[a-z0-9_]{1,40}$/.test(key) ? key : null
}

const addressOf = (key: string) => `${window.location.pathname}${window.location.search}${key === 'dashboard' ? '' : PREFIX + key}`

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
