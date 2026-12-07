/**
 * Puts the company sign + seal at the bottom right of chosen pages of a PDF, in the browser (pdf-lib),
 * so any PDF works whatever the server has. Rotated pages get it at the bottom right as the page is read.
 */

/** The NCS LLP sign + seal, as on quotations and invoices */
export const SEAL_URL = '/letterhead/seal-ncs.png'

/** Size and gap from the page edge, in points (72 = 1 inch): about 40 mm wide, 10 mm from the edges */
const SEAL_WIDTH = 115
const MARGIN = 28

export type PageChoice = { kind: 'all' } | { kind: 'last' } | { kind: 'first' } | { kind: 'list'; text: string }

/** "1, 3-5, 8" → [0, 2, 3, 4, 7] (0-based, in range, no repeats). Throws a readable message when wrong. */
export function parsePages(text: string, count: number): number[] {
  const out = new Set<number>()
  const parts = text.split(/[,\s]+/).map((p) => p.trim()).filter(Boolean)
  if (parts.length === 0) throw new Error('Write the page numbers, e.g. 1, 3-5.')
  for (const part of parts) {
    const m = part.match(/^(\d+)(?:-(\d+))?$/)
    if (!m) throw new Error(`"${part}" is not a page number. Write them like 1, 3-5.`)
    const from = Number(m[1])
    const to = m[2] ? Number(m[2]) : from
    if (from < 1 || to < from || to > count) throw new Error(`Page ${part} is not in this file (it has ${count} page${count === 1 ? '' : 's'}).`)
    for (let p = from; p <= to; p++) out.add(p - 1)
  }
  return [...out].sort((a, b) => a - b)
}

export function choicePages(choice: PageChoice, count: number): number[] {
  if (choice.kind === 'all') return Array.from({ length: count }, (_, i) => i)
  if (choice.kind === 'last') return [count - 1]
  if (choice.kind === 'first') return [0]
  return parsePages(choice.text, count)
}

/** How many pages the PDF has (to show in the Sign box) */
export async function pdfPageCount(bytes: ArrayBuffer): Promise<number> {
  const { PDFDocument } = await import('pdf-lib')
  const doc = await load(PDFDocument, bytes)
  return doc.getPageCount()
}

/** The PDF with the seal on the chosen pages */
export async function signPdf(bytes: ArrayBuffer, choice: PageChoice): Promise<Uint8Array> {
  const { PDFDocument, degrees } = await import('pdf-lib')
  const doc = await load(PDFDocument, bytes)
  const res = await fetch(SEAL_URL)
  if (!res.ok) throw new Error('The sign image could not be loaded.')
  const seal = await doc.embedPng(await res.arrayBuffer())
  const pages = doc.getPages()
  const w = SEAL_WIDTH
  const h = (seal.height / seal.width) * w

  for (const i of choicePages(choice, pages.length)) {
    const page = pages[i]
    const box = page.getCropBox()
    // Smaller pages (e.g. A5 receipts) get a smaller seal
    const scale = Math.min(1, Math.min(box.width, box.height) / 420)
    const sw = w * scale
    const sh = h * scale
    const m = MARGIN * scale
    const { x: bx, y: by, width: W, height: H } = box
    const rot = ((page.getRotation().angle % 360) + 360) % 360
    // Where the seal's own lower-left corner goes so it reads upright at the bottom right of the page as shown
    const place = rot === 90 ? { x: bx + W - m, y: by + H - m - sw, r: 90 }
      : rot === 180 ? { x: bx + m + sw, y: by + H - m, r: 180 }
      : rot === 270 ? { x: bx + m, y: by + m + sw, r: 270 }
      : { x: bx + W - m - sw, y: by + m, r: 0 }
    page.drawImage(seal, { x: place.x, y: place.y, width: sw, height: sh, rotate: degrees(place.r) })
  }

  return doc.save()
}

/** The PDFs joined into one, in the order given */
export async function mergePdfs(files: ArrayBuffer[]): Promise<Uint8Array> {
  const { PDFDocument } = await import('pdf-lib')
  const out = await PDFDocument.create()
  for (const bytes of files) {
    const src = await load(PDFDocument, bytes)
    const pages = await out.copyPages(src, src.getPageIndices())
    pages.forEach((p) => out.addPage(p))
  }
  return out.save()
}

async function load(PDFDocument: typeof import('pdf-lib').PDFDocument, bytes: ArrayBuffer) {
  try {
    return await PDFDocument.load(bytes, { updateMetadata: false })
  } catch (e) {
    const msg = e instanceof Error ? e.message : ''
    if (/encrypt/i.test(msg)) throw new Error('This PDF is locked with a password, so the sign cannot be put on it. Save an unlocked copy and upload that.')
    throw new Error('This file could not be read as a PDF.')
  }
}
