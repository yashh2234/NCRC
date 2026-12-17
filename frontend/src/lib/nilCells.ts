/**
 * Every table cell that holds only "-" or "—" (nothing recorded) gets the class td-nil, which centres it.
 * One rule for all tables, also ones added later. Watches the page for new or changed cells; the work
 * is batched into one pass per frame and only looks at the cells that changed.
 */
const NIL = new Set(['-', '—', '–'])

function mark(td: HTMLTableCellElement) {
  const nil = NIL.has((td.textContent ?? '').trim())
  if (nil !== td.classList.contains('td-nil')) td.classList.toggle('td-nil', nil)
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
