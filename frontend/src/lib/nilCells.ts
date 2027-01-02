/**
 * Every table cell that holds only dashes ("-", "--", "---", "—", nothing recorded) gets the class td-nil:
 * light grey and centred, and its dash is shown as "---", the same in every table, also ones added later.
 * Watches the page for new or changed cells; the work is batched into one pass per frame and only looks
 * at the cells that changed. (Only the screen: exports and prints keep their own text.)
 */
const NIL = /^[-—–]{1,3}$/
const SHOWN = '---'

function mark(td: HTMLTableCellElement) {
  const text = (td.textContent ?? '').trim()
  // A cell with a button or box in it is never "nothing recorded" (e.g. a "-" remove button)
  const nil = NIL.test(text) && !td.querySelector('button, input, select, textarea, a')
  if (nil !== td.classList.contains('td-nil')) td.classList.toggle('td-nil', nil)
  // Show the dash as "---" (React sets the text again itself when the value changes)
  if (nil && text !== SHOWN) {
    const walk = document.createTreeWalker(td, NodeFilter.SHOW_TEXT)
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (NIL.test((n.nodeValue ?? '').trim())) { n.nodeValue = SHOWN; break }
    }
  }
}

export function installNilCells() {
  if (typeof MutationObserver === 'undefined') return
  const pending = new Set<HTMLTableCellElement>()
  let queued = false
  const flush = () => {
    queued = false
    pending.forEach((td) => { if (td.isConnected) mark(td) })
    pending.clear()
  }
  const add = (node: Node | null, deep = false) => {
    if (!node) return
    const el = node instanceof Element ? node : node.parentElement
    if (!el) return
    const cell = el.closest('td')
    if (cell) pending.add(cell)
    if (deep) {
      el.querySelectorAll('td').forEach((td) => pending.add(td))
    }
    if (!queued && pending.size) { queued = true; requestAnimationFrame(flush) }
  }
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'attributes') { if (m.target instanceof HTMLTableCellElement && m.target.tagName === 'TD') add(m.target) }
      else if (m.type === 'characterData') add(m.target)
      else { add(m.target); m.addedNodes.forEach((n) => add(n, true)) }
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class'] })
}
