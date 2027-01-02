/**
 * Dates on screen read dd/mm/yyyy in the data font, on one line, wherever they are shown.
 * Most pages format with dateOf / dateTimeOf (lib/time); this catches the rest: a piece of text that is only a
 * date written 2026-12-10 or 10-12-2026 (a table cell showing the saved value) is shown 10/12/2026, and an
 * element whose whole text is a date (with or without its time) gets data-date, which theme.css gives the
 * data font and no wrapping. Typing boxes, editors and code are left alone.
 */
const YMD = /^(\d{4})-(\d{2})-(\d{2})$/
const DMY_DASH = /^(\d{2})-(\d{2})-(\d{4})$/
const SHOWN = /^\d{2}\/\d{2}\/\d{4}(,? \d{2}:\d{2}( [AP]M)?)?$/
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION', 'CODE', 'PRE', 'svg', 'TITLE'])

const real = (d: string, m: string) => Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31

function skipped(el: Element | null): boolean {
  for (let x = el; x; x = x.parentElement) {
    if (SKIP.has(x.tagName) || (x as HTMLElement).isContentEditable) return true
    if (x.hasAttribute('data-date-as-is')) return true
  }
  return false
}

function fixText(node: Text): void {
  const raw = node.nodeValue ?? ''
  if (raw.length < 10 || raw.length > 26) return
  const parent = node.parentElement
  if (!parent || skipped(parent)) return
  const text = raw.trim()
  let m = text.match(YMD)
  if (m && m[1] !== '0000' && real(m[3], m[2])) {
    node.nodeValue = raw.replace(text, `${m[3]}/${m[2]}/${m[1]}`)
  } else if ((m = text.match(DMY_DASH)) && real(m[1], m[2])) {
    node.nodeValue = raw.replace(text, `${m[1]}/${m[2]}/${m[3]}`)
  }
  if (SHOWN.test((parent.textContent ?? '').trim())) {
    if (!parent.hasAttribute('data-date')) parent.setAttribute('data-date', '')
  } else if (parent.hasAttribute('data-date')) {
    parent.removeAttribute('data-date')
  }
}

function scan(root: Node): void {
  if (root.nodeType === Node.TEXT_NODE) {
    fixText(root as Text)
    return
  }
  if (root.nodeType !== Node.ELEMENT_NODE || SKIP.has((root as Element).tagName)) return
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let n = walker.nextNode(); n; n = walker.nextNode()) fixText(n as Text)
}

/** Watches the page like installNilCells: what changed is looked at once per frame, before it is painted */
export function installDateDisplay(): void {
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return
  const pending = new Set<Node>([document.body])
  let queued = false
  const flush = () => {
    queued = false
    pending.forEach((n) => { if (n.isConnected) scan(n) })
    pending.clear()
  }
  const add = (n: Node) => {
    pending.add(n)
    if (!queued) { queued = true; requestAnimationFrame(flush) }
  }
  add(document.body)
  new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'characterData') add(r.target)
      else r.addedNodes.forEach(add)
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true })
}
