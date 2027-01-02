import { dateTimeOf } from './time'
import { columnAlign } from './tableFormat'
/**
 * Excel (.xlsx) and Word (.docx) files made in the browser, without a library:
 * both are zip files of XML parts. The zip is "stored" (not compressed), which every
 * Excel / Word / LibreOffice version opens.
 */

export interface ExportTable {
  /** Heading on the Word page and the Excel sheet name */
  title: string
  headers: string[]
  rows: string[][]
  /** File name without extension */
  filename: string
  /** Columns kept as text in Excel even when they look like numbers (IDs such as 1.10) */
  textCols?: number[]
}

// ─── zip (stored) ─────────────────────────────────────────────────────

const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

function crc32(data: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function zip(files: Record<string, string>): Blob {
  const enc = new TextEncoder()
  const parts: Uint8Array[] = []
  const central: Uint8Array[] = []
  let offset = 0
  const now = new Date()
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()

  for (const [name, text] of Object.entries(files)) {
    const nameBytes = enc.encode(name)
    const data = enc.encode(text)
    const crc = crc32(data)

    const local = new DataView(new ArrayBuffer(30))
    local.setUint32(0, 0x04034b50, true)
    local.setUint16(4, 20, true)
    local.setUint16(6, 0x0800, true) // UTF-8 names
    local.setUint16(8, 0, true) // stored
    local.setUint16(10, dosTime, true)
    local.setUint16(12, dosDate, true)
    local.setUint32(14, crc, true)
    local.setUint32(18, data.length, true)
    local.setUint32(22, data.length, true)
    local.setUint16(26, nameBytes.length, true)
    local.setUint16(28, 0, true)
    parts.push(new Uint8Array(local.buffer), nameBytes, data)

    const dir = new DataView(new ArrayBuffer(46))
    dir.setUint32(0, 0x02014b50, true)
    dir.setUint16(4, 20, true)
    dir.setUint16(6, 20, true)
    dir.setUint16(8, 0x0800, true)
    dir.setUint16(10, 0, true)
    dir.setUint16(12, dosTime, true)
    dir.setUint16(14, dosDate, true)
    dir.setUint32(16, crc, true)
    dir.setUint32(20, data.length, true)
    dir.setUint32(24, data.length, true)
    dir.setUint16(28, nameBytes.length, true)
    dir.setUint32(42, offset, true)
    central.push(new Uint8Array(dir.buffer), nameBytes)

    offset += 30 + nameBytes.length + data.length
  }

  const centralSize = central.reduce((s, p) => s + p.length, 0)
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(8, Object.keys(files).length, true)
  end.setUint16(10, Object.keys(files).length, true)
  end.setUint32(12, centralSize, true)
  end.setUint32(16, offset, true)

  return new Blob([...parts, ...central, new Uint8Array(end.buffer)] as BlobPart[])
}

// ─── helpers ──────────────────────────────────────────────────────────

const xml = (s: string) => s
  // characters XML 1.0 does not allow
  // eslint-disable-next-line no-control-regex
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

const safeName = (s: string) => s.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'export'
const stamp = () => new Date().toISOString().slice(0, 10)

/** "1,23,456.50" / "₹ 1,200" → 123456.5 / 1200; anything else (dates, UIDs, phone numbers) stays text */
function asNumber(v: string): number | null {
  const t = v.replace(/^₹\s*/, '').trim()
  if (!/^-?(\d{1,3}(,\d{2,3})*|\d+)(\.\d+)?$/.test(t)) return null
  const plain = t.replace(/,/g, '')
  // Long digit strings and leading zeros are ids / phone numbers, not amounts
  if (/^-?0\d/.test(plain) || plain.replace(/[-.]/g, '').length > 12) return null
  const n = Number(plain)
  return Number.isFinite(n) ? n : null
}

function colName(i: number): string {
  let s = ''
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s
  return s
}

// ─── Excel ────────────────────────────────────────────────────────────

export function downloadXlsx(t: ExportTable) {
  const widths = t.headers.map((h, i) => Math.min(60, Math.max(8, h.length + 2, ...t.rows.map((r) => (r[i] ?? '').length + 2))))
  // Same alignment as on screen (lib/tableFormat): text left, amounts right, dates / numbers / codes centred
  const aligns = t.headers.map((h, i) => columnAlign(h, t.rows.map((r) => r[i] ?? '')))
  const TEXT = { l: 0, c: 3, r: 4 } as const
  const NUM = { l: 2, c: 5, r: 2 } as const
  // Each heading over its values: left / centred / right
  const HEAD = { l: 6, c: 1, r: 7 } as const
  const cell = (v: string, ref: string, style: number, col = -1) => {
    const align = aligns[col] ?? 'l'
    if (style === 1) return `<c r="${ref}" t="inlineStr" s="${HEAD[align]}"><is><t xml:space="preserve">${xml(v)}</t></is></c>`
    const n = t.textCols?.includes(col) ? null : asNumber(v)
    if (n !== null) return `<c r="${ref}" s="${NUM[align]}"><v>${n}</v></c>`
    return `<c r="${ref}" t="inlineStr" s="${TEXT[align]}"><is><t xml:space="preserve">${xml(v)}</t></is></c>`
  }
  const rowXml = (values: string[], r: number, style: number) =>
    `<row r="${r}">${values.map((v, i) => cell(v ?? '', `${colName(i)}${r}`, style, i)).join('')}</row>`

  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>
<sheetData>${rowXml(t.headers, 1, 1)}${t.rows.map((r, i) => rowXml(r, i + 2, 0)).join('')}</sheetData>
${t.headers.length ? `<autoFilter ref="A1:${colName(t.headers.length - 1)}${t.rows.length + 1}"/>` : ''}
</worksheet>`

  const sheetName = xml(safeName(t.title).replace(/[[\]]/g, '').slice(0, 31))
  const files: Record<string, string> = {
    '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`,
    '_rels/.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`,
    'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets><sheet name="${sheetName}" sheetId="1" r:id="rId1"/></sheets>
${t.headers.length ? `<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'${sheetName.replace(/'/g, "''")}'!$A$1:$${colName(t.headers.length - 1)}$${t.rows.length + 1}</definedName></definedNames>` : ''}
</workbook>`,
    'xl/_rels/workbook.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`,
    'xl/worksheets/sheet1.xml': sheet,
    // Styles (Arial 9): 0 text left (wrapped), 1 header (bold, centred, grey fill), 2 number right with thousands separator,
    // 3 text centred, 4 text right, 5 number centred (counts, years), 6 header left, 7 header right
    'xl/styles.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.##"/></numFmts>
<fonts count="2"><font><sz val="9"/><name val="Arial"/></font><font><b/><sz val="9"/><name val="Arial"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE8EEF5"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFBFBFBF"/></left><right style="thin"><color rgb="FFBFBFBF"/></right><top style="thin"><color rgb="FFBFBFBF"/></top><bottom style="thin"><color rgb="FFBFBFBF"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="8">
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="top"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top"/></xf>
<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`,
  }
  download(zip(files), `${safeName(t.filename)}_${stamp()}.xlsx`)
}

// ─── Word ─────────────────────────────────────────────────────────────

export function downloadDocx(t: ExportTable) {
  // Many columns: landscape A4
  const landscape = t.headers.length > 5
  const pageW = landscape ? 16838 : 11906
  const pageH = landscape ? 11906 : 16838
  const margin = 720
  const usable = pageW - margin * 2
  const weights = t.headers.map((h, i) => Math.min(40, Math.max(4, h.length, ...t.rows.slice(0, 200).map((r) => Math.min(40, (r[i] ?? '').length)))))
  const total = weights.reduce((s, w) => s + w, 0) || 1
  const widths = weights.map((w) => Math.floor((w / total) * usable))
  const fontSize = 18 // half-points: Arial 9 pt, the same in every print and export
  const FONT = '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial" w:eastAsia="Arial"/>'
  // Same alignment as on screen (lib/tableFormat): text and unique numbers left, amounts right, dates / counts centred;
  // each heading over its values
  const JC = { l: 'left', c: 'center', r: 'right' } as const
  const aligns = t.headers.map((h, i) => columnAlign(h, t.rows.map((r) => r[i] ?? '')))

  const para = (text: string, bold: boolean, jc: string) => {
    const runs = (text || '').split('\n').map((line, i) =>
      `${i ? '<w:br/>' : ''}<w:t xml:space="preserve">${xml(line)}</w:t>`).join('')
    return `<w:p><w:pPr><w:spacing w:before="0" w:after="0"/><w:jc w:val="${jc}"/></w:pPr><w:r><w:rPr>${FONT}${bold ? '<w:b/>' : ''}<w:sz w:val="${fontSize}"/><w:szCs w:val="${fontSize}"/></w:rPr>${runs}</w:r></w:p>`
  }
  const row = (values: string[], header: boolean) =>
    `<w:tr>${header ? '<w:trPr><w:tblHeader/></w:trPr>' : '<w:trPr><w:cantSplit/></w:trPr>'}${values.map((v, i) =>
      `<w:tc><w:tcPr><w:tcW w:w="${widths[i]}" w:type="dxa"/>${header ? '<w:shd w:val="clear" w:color="auto" w:fill="E8EEF5"/>' : ''}<w:vAlign w:val="${header ? 'center' : 'top'}"/></w:tcPr>${para(v ?? '', header, JC[aligns[i] ?? 'l'])}</w:tc>`).join('')}</w:tr>`

  const border = (side: string) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="999999"/>`
  const body = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:body>
<w:p><w:pPr><w:spacing w:after="60"/></w:pPr><w:r><w:rPr>${FONT}<w:b/><w:sz w:val="30"/></w:rPr><w:t xml:space="preserve">${xml(t.title)}</w:t></w:r></w:p>
<w:p><w:pPr><w:spacing w:after="160"/></w:pPr><w:r><w:rPr>${FONT}<w:color w:val="666666"/><w:sz w:val="18"/></w:rPr><w:t xml:space="preserve">${xml(`${t.rows.length} ${t.rows.length === 1 ? 'record' : 'records'} · exported ${dateTimeOf(new Date())}`)}</w:t></w:r></w:p>
<w:tbl>
<w:tblPr><w:tblW w:w="${usable}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(border).join('')}</w:tblBorders><w:tblCellMar><w:top w:w="40" w:type="dxa"/><w:left w:w="70" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar></w:tblPr>
<w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>
${row(t.headers, true)}${t.rows.map((r) => row(r, false)).join('')}
</w:tbl>
<w:p/>
<w:sectPr><w:pgSz w:w="${pageW}" w:h="${pageH}"${landscape ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="${margin}" w:right="${margin}" w:bottom="${margin}" w:left="${margin}" w:header="400" w:footer="400" w:gutter="0"/></w:sectPr>
</w:body>
</w:document>`

  const files: Record<string, string> = {
    '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`,
    '_rels/.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`,
    'word/document.xml': body,
  }
  download(zip(files), `${safeName(t.filename)}_${stamp()}.docx`)
}

/** CSV, kept for those who want it (opens in Excel too) */
export function downloadCsv(t: ExportTable) {
  const q = (v: string) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const csv = [t.headers.map(q).join(','), ...t.rows.map((r) => r.map(q).join(','))].join('\r\n')
  download(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }), `${safeName(t.filename)}_${stamp()}.csv`)
}

export type ExportFormat = 'xlsx' | 'docx' | 'csv'

export function downloadTable(format: ExportFormat, t: ExportTable) {
  if (format === 'xlsx') downloadXlsx(t)
  else if (format === 'docx') downloadDocx(t)
  else downloadCsv(t)
}
