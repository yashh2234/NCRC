/**
 * Keyboard moves between the boxes of any table (lab report test tables, site data sheets, bill / quotation
 * items, attendance...): Ctrl + ↑ ↓ ← → goes to the box in the cell above / below / left / right, and Enter in a
 * box goes to the box below, like Excel. Plain arrows still move inside the text; Tab / Shift+Tab as before.
 * Works from where the cells are drawn, so merged cells (rowspan / colspan) move the way they look.
 */
type Dir = 'up' | 'down' | 'left' | 'right'

const ARROWS: Record<string, Dir> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }
const FIELDS = 'input, textarea, select'
const SKIP_TYPES = new Set(['hidden', 'checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'image', 'range', 'color'])

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement

function isBox(el: Element | null): el is Field {
  if (!el || !el.matches(FIELDS)) return false
  if (el instanceof HTMLInputElement && SKIP_TYPES.has(el.type)) return false
  return !(el as Field).disabled
}

function shown(el: HTMLElement) {
  return el.offsetParent !== null || el.getClientRects().length > 0
}

/** The box to go to from `from`, or null when there is no cell that way */
function next(from: Field, dir: Dir): Field | null {
  const cell = from.closest('td, th')
  const table = cell?.closest('table')
  if (!cell || !table) return null
  const cur = cell.getBoundingClientRect()
  const me = from.getBoundingClientRect()
  const cx = me.left + me.width / 2
  const cy = me.top + me.height / 2
  let best: Field | null = null
  let bestScore = Infinity
  for (const el of table.querySelectorAll<HTMLElement>(FIELDS)) {
    if (el === from || !isBox(el) || !shown(el)) continue
    // A box in a table inside this one's cell belongs to that table
    const c = el.closest('td, th')
    if (!c || c.closest('table') !== table) continue
    const r = el.getBoundingClientRect()
    const box = c === cell ? r : c.getBoundingClientRect()
    let gap: number, off: number
    if (dir === 'right' || dir === 'left') {
      // In the same row: its cell spans this box's middle line
      if (cy < box.top - 1 || cy > box.bottom + 1) continue
      gap = dir === 'right' ? (c === cell ? r.left - me.right : box.left - cur.right) : (c === cell ? me.left - r.right : cur.left - box.right)
      off = Math.abs(r.top + r.height / 2 - cy)
    } else {
      // In the same column: its cell spans this box's middle
      if (cx < box.left - 1 || cx > box.right + 1) continue
      gap = dir === 'down' ? (c === cell ? r.top - me.bottom : box.top - cur.bottom) : (c === cell ? me.top - r.bottom : cur.top - box.bottom)
      off = Math.abs(r.left + r.width / 2 - cx)
    }
    if (gap < -2) continue
    const score = gap * 1000 + off
    if (score < bestScore) { bestScore = score; best = el as Field }
  }
  return best
}

function go(to: Field) {
  to.focus()
  to.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  // Typing replaces what is there, as in Excel; the text stays (select() only marks it)
  if (to instanceof HTMLInputElement || to instanceof HTMLTextAreaElement) {
    try { to.select() } catch { /* number / date boxes have no selection */ }
  }
}

export function installCellKeys() {
  // Capture: before the box's own keys (a dropdown box uses plain ↑ ↓ for its list)
  document.addEventListener('keydown', (e) => {
    const dir = ARROWS[e.key]
    if (!dir || !e.ctrlKey || e.altKey || e.shiftKey || e.metaKey) return
    const from = document.activeElement
    if (!isBox(from) || !from.closest('td, th')) return
    const to = next(from, dir)
    if (!to) return
    e.preventDefault()
    e.stopPropagation()
    go(to)
  }, true)

  // Bubble: only when the box did not use Enter itself (a dropdown box picks its option with it)
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.defaultPrevented || e.ctrlKey || e.altKey || e.shiftKey || e.metaKey || e.isComposing) return
    const from = document.activeElement
    if (!(from instanceof HTMLInputElement) || !isBox(from) || !from.closest('td, th')) return
    const to = next(from, 'down')
    if (!to) return
    e.preventDefault()
    go(to)
  })
}
