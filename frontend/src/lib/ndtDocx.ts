/**
 * NDT report as a Word file (.docx) on the Namotech letterhead. Draws the same parts as the print page
 * (ndtDocument). The docx library is loaded only when a Word file is made.
 */
import type * as Docx from 'docx'
import { ndtParts, type Cell, type Part } from './ndtDocument'
import { pictureBlob, type NdtPicture, type NdtReportInput } from './ndt'

interface Pic { data: ArrayBuffer; type: 'jpg' | 'png'; w: number; h: number }

/** Any picture as a JPEG/PNG Word can hold, with its size in pixels */
async function toPic(blob: Blob): Promise<Pic | null> {
  try {
    const bmp = await createImageBitmap(blob)
    const { width: w, height: h } = bmp
    if (blob.type === 'image/jpeg' || blob.type === 'image/png') {
      bmp.close()
      return { data: await blob.arrayBuffer(), type: blob.type === 'image/png' ? 'png' : 'jpg', w, h }
    }
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, w, h)
    ctx.drawImage(bmp, 0, 0)
    bmp.close()
    const out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88))
    return out ? { data: await out.arrayBuffer(), type: 'jpg', w, h } : null
  } catch {
    return null
  }
}

const letterhead = async (name: string) => {
  const r = await fetch(`/letterhead/${name}`)
  return r.ok ? toPic(await r.blob()) : null
}

/** Fits w × h inside maxW × maxH (pixels at 96 dpi) */
const fit = (p: Pic, maxW: number, maxH: number) => {
  const s = Math.min(maxW / p.w, maxH / p.h, 1e9)
  return { width: Math.round(p.w * s), height: Math.round(p.h * s) }
}

const MM_PX = 96 / 25.4
const MM_TW = 1440 / 25.4
const MM_EMU = 36000

export async function downloadNdtDocx(r: NdtReportInput, reportId: number | null): Promise<void> {
  const D = await import('docx')
  const { AlignmentType, BorderStyle, Document, Footer, Header, HeadingLevel, HorizontalPositionRelativeFrom, ImageRun, LevelFormat, Packer, PageBreak,
    Paragraph, ShadingType, Table, TableCell, TableRow, TextRun, VerticalAlign, VerticalPositionRelativeFrom, WidthType } = D

  const files = [...new Set([...r.data.photos, ...r.data.site_plans].map((x) => x.file))]
  const [header, footer, seal, ...loaded] = await Promise.all([
    letterhead('header.jpg'), letterhead('footer.jpg'), letterhead('seal-ncs.png'),
    ...files.map((f) => pictureBlob(f, reportId).then(toPic).catch(() => null)),
  ])
  const pics = new Map(files.map((f, i) => [f, loaded[i]]))

  const PAGE_W_MM = 210
  const SIDE_MM = 18
  const headerMm = header ? (PAGE_W_MM * header.h) / header.w : 0
  const footerMm = footer ? (PAGE_W_MM * footer.h) / footer.w : 0
  const pageImage = (p: Pic, topMm: number) => new ImageRun({
    type: p.type, data: p.data,
    transformation: { width: Math.round(PAGE_W_MM * MM_PX), height: Math.round(((PAGE_W_MM * p.h) / p.w) * MM_PX) },
    floating: {
      horizontalPosition: { relative: HorizontalPositionRelativeFrom.PAGE, offset: 0 },
      verticalPosition: { relative: VerticalPositionRelativeFrom.PAGE, offset: Math.round(topMm * MM_EMU) },
      behindDocument: true, allowOverlap: true,
    },
  })

  const run = (text: string, bold?: boolean, size?: number) => new TextRun({ text, bold, size, color: '000000' })
  const thin = { style: BorderStyle.SINGLE, size: 4, color: '000000' }
  const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }
  const align = (a?: Cell['align']) => (a === 'left' ? AlignmentType.LEFT : a === 'right' ? AlignmentType.RIGHT : AlignmentType.CENTER)
  let listNo = 0

  const cell = (c: Cell, head: boolean, size: number, width?: number) => new TableCell({
    columnSpan: c.span, verticalAlign: VerticalAlign.CENTER,
    width: width ? { size: width, type: WidthType.PERCENTAGE } : undefined,
    shading: head ? { type: ShadingType.CLEAR, color: 'auto', fill: 'F1F1F1' } : undefined,
    borders: { top: thin, bottom: thin, left: thin, right: thin },
    margins: { top: 40, bottom: 40, left: 70, right: 70 },
    children: [new Paragraph({ alignment: align(c.align), children: [run(c.text, head || c.bold, size)] })],
  })

  const picturesTable = (list: NdtPicture[], perRow: 1 | 2): Docx.Table => {
    const maxW = perRow === 1 ? (PAGE_W_MM - 2 * SIDE_MM) * MM_PX : 82 * MM_PX
    const maxH = (perRow === 1 ? 190 : 100) * MM_PX
    const rows: Docx.TableRow[] = []
    for (let i = 0; i < list.length; i += perRow) {
      const group = list.slice(i, i + perRow)
      while (group.length < perRow) group.push({ file: '', caption: '' })
      rows.push(new TableRow({
        cantSplit: true,
        children: group.map((x) => {
          const p = x.file ? pics.get(x.file) : null
          return new TableCell({
            width: { size: 100 / perRow, type: WidthType.PERCENTAGE },
            borders: { top: none, bottom: none, left: none, right: none },
            margins: { top: 80, bottom: 120, left: 60, right: 60 },
            children: [
              new Paragraph({ alignment: AlignmentType.CENTER, children: p ? [new ImageRun({ type: p.type, data: p.data, transformation: fit(p, maxW, maxH) })] : [] }),
              ...(x.caption.trim() ? [new Paragraph({ alignment: AlignmentType.CENTER, children: [run(x.caption, false, 21)] })] : []),
            ],
          })
        }),
      }))
    }
    return new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows })
  }

  const blocks = (part: Part): Array<Docx.Paragraph | Docx.Table> => {
    switch (part.t) {
      case 'title': return [
        new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 80 }, children: [new TextRun({ text: part.text, bold: true, size: 32, underline: {} })] }),
        ...(part.sub ? [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 300 }, children: [run(part.sub, true)] })] : []),
      ]
      case 'h1': return [new Paragraph({ heading: HeadingLevel.HEADING_1, keepNext: true, spacing: { before: 240, after: 120 }, children: [run(part.text, true, 26)] })]
      case 'h2': return [new Paragraph({ heading: HeadingLevel.HEADING_2, keepNext: true, spacing: { before: 200, after: 100 }, children: [run(part.text, true, 24)] })]
      case 'h3': return [new Paragraph({ heading: HeadingLevel.HEADING_3, keepNext: true, spacing: { before: 160, after: 80 }, children: [new TextRun({ text: part.text, bold: true, italics: true, size: 24, color: '000000' })] })]
      case 'p': return [new Paragraph({
        alignment: part.justify ? AlignmentType.JUSTIFIED : AlignmentType.LEFT, spacing: { after: 140 },
        children: part.runs.map((x) => run(x.text, x.bold)),
      })]
      case 'list': {
        const instance = ++listNo
        return part.items.map((x) => new Paragraph({
          alignment: AlignmentType.JUSTIFIED, spacing: { after: 60 },
          numbering: { reference: part.numbered ? 'ndt-num' : 'ndt-bullet', level: 0, instance },
          children: [run(x)],
        }))
      }
      case 'table': {
        const size = part.small ? 18 : 21
        const w = part.widths
        let col = 0
        const row = (cells: Cell[], head: boolean) => {
          col = 0
          return new TableRow({
            tableHeader: head, cantSplit: true,
            children: cells.map((c) => {
              const width = w ? w.slice(col, col + (c.span ?? 1)).reduce((a, b) => a + b, 0) : undefined
              col += c.span ?? 1
              return cell(c, head, size, width)
            }),
          })
        }
        return [
          new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [...part.head.map((x) => row(x, true)), ...part.rows.map((x) => row(x, false))] }),
          new Paragraph({ spacing: { after: 120 }, children: part.note ? [new TextRun({ text: part.note, italics: true, size: 20 })] : [] }),
        ]
      }
      case 'pictures': return [picturesTable(part.list, part.perRow), new Paragraph({ children: [] })]
      case 'sign': return [
        new Paragraph({ spacing: { before: 280, after: 60 }, keepNext: true, children: [run('For NAMOTECH CONSULTANCY SERVICES LLP', true)] }),
        ...(seal ? [new Paragraph({ keepNext: true, children: [new ImageRun({ type: seal.type, data: seal.data, transformation: fit(seal, 400, 20 * MM_PX) })] })] : []),
        new Paragraph({ spacing: { after: 40 }, keepNext: !!part.name.trim(), children: [run('Authorized Signatory', true)] }),
        ...(part.name.trim() ? [new Paragraph({ spacing: { after: 200 }, children: [run(part.name)] })] : []),
      ]
      case 'break': return [new Paragraph({ children: [new PageBreak()] })]
    }
  }

  const doc = new Document({
    creator: 'Namotech Consultancy Services LLP',
    title: ['NDT Report', r.report_no].filter(Boolean).join(' '),
    styles: { default: { document: { run: { font: 'Times New Roman', size: 24 } } } },
    numbering: {
      config: [
        { reference: 'ndt-num', levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 567, hanging: 340 } } } }] },
        { reference: 'ndt-bullet', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 567, hanging: 340 } } } }] },
      ],
    },
    sections: [{
      properties: {
        page: {
          size: { width: Math.round(PAGE_W_MM * MM_TW), height: Math.round(297 * MM_TW) },
          margin: {
            top: Math.round((headerMm + 4) * MM_TW), bottom: Math.round((footerMm + 4) * MM_TW),
            left: Math.round(SIDE_MM * MM_TW), right: Math.round(SIDE_MM * MM_TW), header: 0, footer: 0,
          },
        },
      },
      headers: { default: new Header({ children: [new Paragraph({ children: header ? [pageImage(header, 0)] : [] })] }) },
      footers: { default: new Footer({ children: [new Paragraph({ children: footer ? [pageImage(footer, 297 - footerMm)] : [] })] }) },
      children: ndtParts(r).flatMap(blocks),
    }],
  })

  const blob = await Packer.toBlob(doc)
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${(r.report_no || 'NDT Report').replace(/[\\/:*?"<>|]+/g, '-')}.docx`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
