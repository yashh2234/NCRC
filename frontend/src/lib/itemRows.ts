/**
 * Rows of an item table (quotations, invoices, credit notes, performa invoices) in groups:
 * a work title, then A – Drilling in Soil with items 1, 2, 3 and B – Drilling in Rock with items 1, 2, 3.
 */

/** title: name of the whole work · heading / subheading: a full-width row over the items, without quantity, rate and amount */
export type ItemKind = 'item' | 'title' | 'heading' | 'subheading'
export type HeadKind = Exclude<ItemKind, 'item'>

export const HEAD_ROWS: Record<HeadKind, { label: string; placeholder: string; background: string }> = {
  title: { label: 'Work title', placeholder: 'Work title, e.g. Geotechnical Investigation Report for G+12 Building', background: '#f1f5f9' },
  heading: { label: 'Heading', placeholder: 'Heading, e.g. Drilling in Soil', background: '#eef2ff' },
  subheading: { label: 'Sub-heading', placeholder: 'Sub-heading, e.g. Survey', background: '#f8fafc' },
}

const letters = (n: number): string => (n > 26 ? letters(Math.floor((n - 1) / 26)) : '') + String.fromCharCode(65 + ((n - 1) % 26))

/** Numbers of the rows: headings A, B …, sub-headings A.1, A.2 …, items 1, 2, 3 … from 1 again under each heading (restart) or running on */
export function itemNumbers(items: { kind?: ItemKind }[], restart = true): string[] {
  let heading = 0
  let sub = 0
  let item = 0
  return items.map(({ kind = 'item' }) => {
    if (kind === 'title') return ''
    if (kind === 'heading') { heading += 1; sub = 0; if (restart) item = 0; return letters(heading) }
    if (kind === 'subheading') { sub += 1; return heading ? `${letters(heading)}.${sub}` : '' }
    item += 1
    return String(item)
  })
}

/** For each heading row the total of the items under it, up to the next heading; null for every other row */
export function groupTotals<T extends { kind?: ItemKind }>(items: T[], amount: (it: T) => number): (number | null)[] {
  const totals: (number | null)[] = items.map((it) => (it.kind === 'heading' ? 0 : null))
  let at = -1
  items.forEach((it, i) => {
    if (it.kind === 'heading') at = i
    else if (at >= 0 && (it.kind ?? 'item') === 'item') totals[at] = Math.round(((totals[at] ?? 0) + amount(it)) * 100) / 100
  })
  return totals
}

/** Moves the entry at `i` one place up (-1) or down (+1) */
export function movedRow<T>(rows: T[], i: number, by: -1 | 1): T[] {
  const next = [...rows]
  next.splice(i + by, 0, ...next.splice(i, 1))
  return next
}
