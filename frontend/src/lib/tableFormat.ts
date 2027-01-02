/**
 * One format for every list table (table.data-table; DataTable adds the class itself):
 *   each column's values aligned by what the column holds, and its heading over them the same way:
 *   names, text and unique numbers (UID, Quotation / Invoice / ULR / Ref. No) left; amounts right;
 *   dates, counts, pills (status, company), and action buttons centred. Headings start centred (CSS) until judged.
 * Columns are judged from the heading first, then from the cells, so a whole column lines up the same way.
 * Cells holding a box to type in are left alone (editor grids). A table inside .fmt-keep is left as it is
 * (Client Registrations). Watches the page like lib/nilCells: one pass per frame, only tables that changed.
 */

export type Kind = 'l' | 'c' | 'r'
const CLASS: Record<Kind, string> = { l: 'ta-l', c: 'ta-c', r: 'ta-r' }
const ALL = Object.values(CLASS)

// A record's own number: UID, ULR, Quotation No, Ref. No... (not a phone number or a week / serial count)
const NUMBER_HEAD = /(^|\b)(uid|ulr|no|nos|number|ref|code|id)(\b|$)/
const NOT_NUMBER_HEAD = /mobile|phone|contact|week|\bsr\b|\bs\.?\s?n|serial|pin|days?\b/
// Heading words: centred things first (so "Received Date", "Pay Mode" stay centred), then money
const CENTRE_HEAD = /(^|\b)(uid|ulr|s\.?\s?no|no|nos|number|ref|code|date|dates|time|day|days|dob|status|stage|mobile|phone|contact no|qty|quantity|count|age|sla|priority|mode|unit|units|grade|year|month|period|hours|hrs|pages|version|approval|action|actions|id|pin|gstin|pan|%)(\b|$)/
const MONEY_HEAD = /(amount|total|advance|received|due|dues|balance|paid|spent|salary|rate|price|gst|net|value|cost|fee|fees|payment|income|expense|deduction|pay|₹)/
const NIL = new Set(['', '-', '—', '–', 'na', 'n/a', 'nil'])

const DATE = /^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}(,?\s+\d{1,2}:\d{2}(\s?[ap]m)?)?$/i
const MONEY = /^(₹|rs\.?)\s?-?[\d,]+(\.\d+)?$|^-?\d{1,3}(,\d{2,3})+(\.\d{2})?$|^-?\d+\.\d{2}$/i
const NUMBER = /^-?[\d,]*\.?\d+\s?%?$/
const CODE = /^(?=[^\s]*\d)[A-Za-z0-9][A-Za-z0-9/_.#-]*$/

function headText(th: Element | undefined): string {
  return (th?.textContent ?? '').replace(/\s+/g, ' ').trim().toLowerCase()
}

/** What one cell's text looks like: a date / count (centre), an amount (right), a code like NCS/2026/1058 or other text (left) */
export function textKind(raw: string): Kind | null {
  const text = raw.replace(/\s+/g, ' ').trim()
  if (NIL.has(text.toLowerCase())) return null
  if (DATE.test(text)) return 'c'
  if (MONEY.test(text)) return 'r'
  if (NUMBER.test(text)) return 'c'
  return 'l'
}

/** A unique number: letters or slashes with digits (NAMO/MC/2027/00001, INV-12), not a plain count */
const isCode = (t: string) => CODE.test(t.trim()) && !DATE.test(t.trim()) && /[A-Za-z/]/.test(t) && /\d/.test(t)

/** A pill: a short coloured label, marked by a badge class or drawn with its own rounded background */
function isPill(td: HTMLTableCellElement): boolean {
  if (td.querySelector('.badge, .status-tag, .status-pill, .pill, .sync-pill, [class*="badge"], [class*="-tag"]')) return true
  const el = td.children.length === 1 ? td.children[0] : null
  return el instanceof HTMLElement && el.tagName === 'SPAN' && Boolean(el.style.borderRadius) && Boolean(el.style.background || el.style.backgroundColor)
}

function cellKind(td: HTMLTableCellElement): Kind | null {
  const text = (td.textContent ?? '').replace(/\s+/g, ' ').trim()
  const kind = textKind(text)
  if (kind !== 'l') return kind
  // A status / company pill, or only buttons
  if (text.length <= 24 && isPill(td)) return 'c'
  if (td.querySelector('button, a') && text.length <= 3) return 'c'
  return 'l'
}

/** How a whole column lines up, from its heading first, then from its cells (also used by the Excel / Word exports) */
export function columnAlign(heading: string, texts: string[], kinds: Array<Kind | null> = texts.map(textKind)): Kind {
  const head = heading.replace(/\s+/g, ' ').trim().toLowerCase()
  const known = kinds.filter((k): k is Kind => k !== null)
  // Unique numbers start at the left, like text (a column of plain counts, e.g. Week No. 12, stays centred)
  if (head && NUMBER_HEAD.test(head) && !NOT_NUMBER_HEAD.test(head)) {
    if (texts.some((t) => isCode(t) || t.trim().length > 24)) return 'l'
    if (known.length && known.every((k) => k === 'c')) return 'c'
  }
  if (texts.length && texts.every((t) => !t.trim() || NIL.has(t.trim().toLowerCase()) || isCode(t))) {
    if (texts.some((t) => isCode(t))) return 'l'
  }
  // e.g. a "Status" column that also holds remarks: long text reads better from the left
  if (head && CENTRE_HEAD.test(head)) return texts.some((t) => t.trim().length > 40) ? 'l' : 'c'
  // Amounts (and words like "Paid") right; a column of sentences that only sounds like money stays left
  // (only when the column holds amounts: "Paid to / by" with names is text)
  if (head && MONEY_HEAD.test(head) && texts.some((t) => MONEY.test(t.trim()) || NUMBER.test(t.trim()))) {
    return texts.some((t) => t.trim().length > 24 && !MONEY.test(t.trim())) ? 'l' : 'r'
  }
  if (!known.length) return 'c'
  if (known.includes('l')) return 'l'
  if (known.every((k) => k === 'r')) return 'r'
  return 'c'
}

/** The heading cells of the last header row, one per column (colspans spread). */
function headCells(table: HTMLTableElement): Element[] {
  const rows = table.tHead?.rows
  if (!rows || !rows.length) return []
  const out: Element[] = []
  for (const th of Array.from(rows[rows.length - 1].cells)) for (let i = 0; i < th.colSpan; i++) out.push(th)
  return out
}

function formatTable(table: HTMLTableElement) {
  if (table.closest('.fmt-keep') || table.classList.contains('m-cardtable')) return
  const heads = headCells(table)
  const body = Array.from(table.tBodies).flatMap((b) => Array.from(b.rows))
  const cols: HTMLTableCellElement[][] = []
  const CONTROL = 'input:not([type=checkbox]):not([type=radio]), select, textarea, [contenteditable="true"], button.dd-box'
  // A cell with one dropdown in a list row (e.g. a Status picker) lines up centred; rows with two boxes or more are an editor grid, left alone
  const picker = new Set<HTMLTableCellElement>()
  for (const tr of body) {
    const cells = Array.from(tr.cells)
    if (cells.some((c) => c.colSpan > 1)) continue
    const withControl = cells.filter((td) => td.querySelector(CONTROL))
    if (withControl.length > 1) continue
    cells.forEach((td, i) => {
      if (td.tagName !== 'TD' || td.classList.contains('tick-col')) return
      if (withControl.includes(td)) picker.add(td)
      ;(cols[i] ??= []).push(td)
    })
  }
  cols.forEach((cells, i) => {
    if (!cells) return
    // (a dropdown's text is all its choices: not counted)
    const texts = cells.map((td) => (picker.has(td) ? '' : (td.textContent ?? '').replace(/\s+/g, ' ').trim()))
    const kind = columnAlign(headText(heads[i]), texts, cells.map((td) => (picker.has(td) ? 'c' : cellKind(td))))
    const cls = CLASS[kind]
    // The heading sits over its values the same way (a group heading spanning columns stays centred)
    const th = heads[i]
    if (th instanceof HTMLTableCellElement && th.colSpan === 1 && !th.classList.contains('tick-col')
      && !(th.classList.contains(cls) && ALL.every((c) => c === cls || !th.classList.contains(c)))) {
      th.classList.remove(...ALL)
      th.classList.add(cls)
    }
    for (const td of cells) {
      if (td.classList.contains(cls) && ALL.every((c) => c === cls || !td.classList.contains(c))) continue
      td.classList.remove(...ALL)
      td.classList.add(cls)
    }
  })
}

export function installTableFormat() {
  if (typeof MutationObserver === 'undefined') return
  const pending = new Set<HTMLTableElement>()
  let queued = false
  const flush = () => {
    queued = false
    pending.forEach((t) => { if (t.isConnected) formatTable(t) })
    pending.clear()
  }
  const add = (node: Node | null, deep = false) => {
    const el = node instanceof Element ? node : node?.parentElement
    if (!el) return
    const table = el.closest('table.data-table')
    if (table instanceof HTMLTableElement) pending.add(table)
    if (deep) el.querySelectorAll('table.data-table').forEach((t) => pending.add(t as HTMLTableElement))
    if (!queued && pending.size) { queued = true; requestAnimationFrame(flush) }
  }
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'attributes') { if (m.target instanceof HTMLTableCellElement) add(m.target) }
      else if (m.type === 'characterData') add(m.target)
      else if (m.type === 'childList') { add(m.target); m.addedNodes.forEach((n) => add(n, true)) }
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class'] })
}
