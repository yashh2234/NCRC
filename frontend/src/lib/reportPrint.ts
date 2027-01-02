/**
 * Printable lab report (TEST REPORT, Format No: NCS/TR/09), laid out like the lab's Excel formats.
 * Built from the same format definitions as the report screen, so the print shows exactly what was typed.
 * Printed by the browser (handles Hindi text; "Save as PDF" in the print dialog gives a PDF).
 */
import { EXCEL_TEMPLATE_OPTIONS, getTemplate, resolveExcelTemplateKey } from '../components/ExcelLabReportEditor'
import { LAB_FORMATS, effectiveValues, fullUlr, headerRows, type Block, type Cell, type Line, type Values } from './labFormats'
import { layoutBlocks, rowIds } from './labRows'
import { chartSvg } from './labCharts'
import { qrSvg } from './qrSvg'
import { DEFAULT_BEND, DEFAULT_REBEND, STEEL_DIAS, STEEL_GRADES, STEEL_MAX_SAMPLES, STEEL_STANDARD, steelKey, utsRequirementText } from './steel'
import { addPrintBackBar } from './printBack'
import letterHeader from '../assets/letterhead/header.jpg?inline'
import letterFooter from '../assets/letterhead/footer.jpg?inline'
import letterWatermark from '../assets/letterhead/watermark.jpg?inline'
import letterSeal from '../assets/letterhead/seal-ncs.png?inline'

type Rec = Record<string, unknown>

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] as string))
const str = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim())

/** dd/mm/yyyy for 2026-11-20 or 2026-11-20T…; other text (26/02/2024, "--") as typed */
function showDate(v: unknown): string {
  const s = str(v)
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return s
  return m[1] === '0000' ? '' : `${m[3]}/${m[2]}/${m[1]}`
}

/** Escaped text; '--' when empty; line breaks kept; ISO dates shown dd/mm/yyyy */
function text(v: unknown, dash = true): string {
  const s = showDate(v)
  return s ? esc(s).replace(/\n/g, '<br>') : dash ? '--' : ''
}

/** The cube IS code on lines: "20/(CC-M-20)" → "20" and "(CC-M-20)" under it (a "/" between them dropped);
 *  "(for CC 1:5:10) Lean Concrete" → the (…) on top and "Lean Concrete" under it; text without (…) as it is */
function splitBracket(v: unknown): string {
  const m = String(v ?? '').trim().match(/^(.*?)[\s/]*(\([^)]*\))[\s/]*(.*)$/s)
  const parts = m ? [m[1], m[2], m[3]].map((x) => x.trim()).filter(Boolean) : []
  return parts.length > 1 ? parts.map(esc).join('<br>') : text(v)
}

function lines(list: Line[] | undefined, values: Values, calc: Values): string {
  return (list ?? []).map((l) => (typeof l === 'function' ? l(values, calc) : l)).filter(Boolean).map((l) => `<p class="para">${esc(l)}</p>`).join('')
}

function table(block: Block, values: Values, calc: Values, ulrLabel = ''): string {
  const rows = block.rows ?? []
  const chart = block.chart?.(values, calc)
  const svg = chart ? chartSvg(chart) : ''
  const post = (svg ? `<div class="chart">${svg}</div>` : '') + lines(block.after, values, calc)
  const pre = (block.pageBreak ? `<div class="pg-break"></div><div class="pg-ulr">${ulrLabel}</div>` : '')
    + (block.title ? `<div class="blk-title">${esc(block.title)}</div>` : '') + lines(block.before, values, calc) + (block.heading && !block.headingRow ? `<div class="blk-head">${esc(block.heading)}</div>` : '')
  if (!rows.length) return pre + post
  const cols = (block.head?.[0] ?? rows[0] ?? []).reduce((n, c) => n + (c.cs ?? 1), 0)
  const cell = (c: Cell, tag: 'td' | 'th') => {
    const attrs = `${c.rs && c.rs > 1 ? ` rowspan="${c.rs}"` : ''}${c.cs && c.cs > 1 ? ` colspan="${c.cs}"` : ''}`
    if ('text' in c) {
      const cls = [c.left ? 'l' : '', c.bold ? 'b' : ''].filter(Boolean).join(' ')
      return `<${tag}${attrs}${cls ? ` class="${cls}"` : ''}>${esc(c.text)}</${tag}>`
    }
    if ('calc' in c) return `<td${attrs}>${text(calc[c.calc])}</td>`
    const name = c.center ? (c.bold ? 'grp c' : '') : c.wide ? 'grp' : c.left ? 'l' : ''
    const cls = name ? ` class="${name}"` : ''
    return `<td${attrs}${cls}>${c.prefix ? esc(c.prefix) : ''}${c.split ? splitBracket(values[c.in]) : text(values[c.in], !c.prefix)}</td>`
  }
  const widths = block.widths?.length === cols ? `<colgroup>${block.widths.map((w) => `<col style="width:${w}%">`).join('')}</colgroup>` : ''
  let html = pre + `<table class="res${widths ? ' fixed' : ''}">${widths}`
  // Head rows (class hd) are printed again at the top of a page the table runs on to
  if (block.heading && block.headingRow) html += `<tr class="hd"><th colspan="${cols}" class="l hrow">${esc(block.heading)}</th></tr>`
  for (const row of block.head ?? []) html += `<tr class="hd">${row.map((c) => cell(c, 'th')).join('')}</tr>`
  for (const row of rows) html += `<tr>${row.map((c) => cell(c, 'td')).join('')}</tr>`
  if (block.footKey && str(values[block.footKey])) html += `<tr><td colspan="${cols}" class="grp">${text(values[block.footKey])}</td></tr>`
  return html + '</table>' + post
}

function steelTables(key: string, lab: Values): string {
  const g = STEEL_GRADES[key]
  const brand = str(lab.steel_brand)
  const get = (i: number, f: string, d = '') => str(lab[steelKey(i, f)]) || d
  const rows: Cell[][] = []
  rowIds(lab, 'steel_count', 1).slice(0, STEEL_MAX_SAMPLES).forEach((i, at) => {
    const dia = get(i, 'dia')
    const spec = STEEL_DIAS[dia]
    rows.push([{ text: `(${String.fromCharCode(65 + at)}) ${dia ? `${dia}mm dia ` : ''}${g.label} ${brand ? `${brand} ` : ''}TMT Steel`, cs: 8, left: true, bold: true }])
    rows.push([{ text: '1' }, { text: `Sample${dia ? ` ${dia} mm dia` : ''}` }, { text: get(i, 'weight', '--') }, { text: get(i, 'uts', '--') }, { text: get(i, 'proof', '--') }, { text: get(i, 'elong', '--') },
      { text: get(i, 'bend', DEFAULT_BEND), rs: 3 }, { text: get(i, 'rebend', DEFAULT_REBEND), rs: 3 }])
    rows.push([{ text: '2' }, { text: 'As per IS Code' }, { text: spec ? String(spec.weight) : '--' }, { text: utsRequirementText(g), rs: 2 }, { text: `Not less than ${g.proofMin}`, rs: 2 }, { text: String(g.elongationMin), rs: 2 }])
    rows.push([{ text: '3' }, { text: 'Permissible Limit' }, { text: spec ? `=+/- ${spec.tolerance}%` : '--' }])
  })
  if (str(lab.steel_note)) rows.push([{ text: `*** ${str(lab.steel_note)}`, cs: 8, left: true, bold: true }])
  return table({
    title: `Test Results ( ${STEEL_STANDARD} )`,
    head: [['S. No.', 'Particulars of Test', 'Weight/mtr. (kg)', 'Ultimate Tensile Stress (MPa)', '0.2% Proof Stress (MPa)', 'Elongation %', 'Bend test', 'Re-Bend Test'].map((h) => ({ text: h }))],
    rows,
  }, {}, {})
}

/** Formats without an Excel layout yet (mix designs): the screen's general table */
function generalTable(type: string, material: string, key: string, details: Rec[], lab: Values): string {
  const tpl = getTemplate(type, material, key)
  const rows = details.length ? details : [{}]
  return table({
    title: `${tpl.title} — ${tpl.standard}`,
    head: [[{ text: 'S. No.' }, ...tpl.fields.map((f) => ({ text: f.label }))]],
    rows: rows.map((r, n) => [{ text: String(n + 1) }, ...tpl.fields.map((f) => ({ text: showDate(r[f.key] ?? lab[f.key] ?? '') || '--' }))]),
  }, {}, {})
}

/** Where the QR on an approved report points: the public view on its own domain, not the software */
export const PUBLIC_REPORT_BASE = 'https://reports.namotech.in/r/'

/** QR block for approved reports that have a public link; empty otherwise */
function qrBlock(report: Rec): string {
  const token = str(report.public_token)
  if (str(report.status) !== 'Complete' || !/^[A-Za-z0-9]{16,40}$/.test(token)) return ''
  return `<div class="qr">${qrSvg(PUBLIC_REPORT_BASE + token, 19)}<div>Scan to view report</div></div>`
}

/**
 * Runs inside the report page (its source text is written there): puts the report on A4 letterhead pages, never cutting
 * a row. The report's border box has one fixed size on every page (the whole room between the letterhead header and
 * footer) and the report starts at its top. auto: the text is never made smaller, what does not fit goes on to the next
 * page; '1': all on one page, made smaller to fit. A table that runs on to the next page has its head rows printed again
 * there, under the ULR No. (every page has its "Page No 2 of 2" under the box). Mix designs keep their own page breaks (auto).
 */
function layoutReport(mode: string): void {
  const doc = document
  const src = doc.getElementById('src') as HTMLElement
  const out = doc.getElementById('pages') as HTMLElement
  const chrome = (doc.getElementById('chrome') as HTMLTemplateElement).innerHTML
  const sheet = src.querySelector('.sheet') as HTMLElement
  const inner = sheet.querySelector('.doc-in') as HTMLElement
  // Room between the letterhead header and footer (BODY_MM, given on #src)
  const avail = Number(src.getAttribute('data-body-mm') || 220) * (96 / 25.4)
  const ulr = src.getAttribute('data-ulr') || ''
  /** A row of a long merged group (one cell spanning many rows): such a group may be cut between pages */
  type Part = { rows: HTMLTableRowElement[]; idx: number }
  type Unit = { start: Element; el: Element; table?: HTMLTableElement; head?: HTMLTableRowElement[]; rows?: HTMLTableRowElement[]; part?: Part; first?: boolean; h: number; glue: boolean; brk: boolean }
  // Rows joined by a merged box move to the next page together, unless there are more than this many
  const LONG = 5
  const units: Unit[] = []
  let brk = false
  for (const child of Array.from(inner.children)) {
    if (child.classList.contains('pg-break')) { brk = true; continue }
    if (child.classList.contains('pg-ulr')) continue
    if (child.tagName === 'TABLE' && child.classList.contains('res')) {
      const table = child as HTMLTableElement
      const all = Array.from(table.rows)
      const head = all.filter((tr) => tr.classList.contains('hd'))
      const body = all.filter((tr) => !tr.classList.contains('hd'))
      if (!body.length) { units.push({ start: table, el: table, h: 0, glue: false, brk }); brk = false; continue }
      // Rows joined by a cell spanning down stay together
      let r = 0
      while (r < body.length) {
        let end = r + 1
        for (let k = r; k < end && k < body.length; k++) for (const c of Array.from(body[k].cells)) end = Math.max(end, k + c.rowSpan)
        end = Math.min(end, body.length)
        const rows = body.slice(r, end)
        const first = r === 0
        // A line across the whole table (group title) stays with the rows after it. Otherwise the rows continue
        // straight under what is above them; rows joined by a merged box that do not fit go on to the next page whole
        // (a title row: one cell across, or a title with only empty cells beside it, e.g. "(1) Precast Concrete Pipes" | Remark)
        const line = rows.length === 1 && Array.from(rows[0].cells).every((cell, x) => (x === 0 ? cell.colSpan > 1 || rows[0].cells.length === 1 : !(cell.textContent || '').trim()))
        if (rows.length > LONG) {
          // A long merged box (e.g. Age of Specimen over 15 rows): row by row, cut where the page ends (at least 2 rows on each side)
          rows.forEach((tr, k) => {
            units.push({ start: first && k === 0 ? table : tr, el: tr, table, head, rows: [tr], part: { rows, idx: k }, first: first && k === 0, h: 0, glue: k === 0 || k === rows.length - 2, brk: k === 0 && brk })
          })
        } else units.push({ start: first ? table : rows[0], el: rows[0], table, head, rows, first, h: 0, glue: line && end < body.length, brk })
        brk = false
        r = end
      }
      continue
    }
    units.push({ start: child, el: child, h: 0, glue: /\bblk-(title|head)\b/.test(child.className), brk })
    brk = false
  }
  const n = units.length
  const top = (el: Element) => el.getBoundingClientRect().top
  const innerRect = inner.getBoundingClientRect()
  units.forEach((u, k) => { u.h = (k + 1 < n ? top(units[k + 1].start) : innerRect.bottom) - top(u.start) })
  const frame = sheet.getBoundingClientRect().height - innerRect.height
  const extraLine = (html: string) => {
    inner.insertAdjacentHTML('beforeend', html)
    const el = inner.lastElementChild as HTMLElement
    const h = el.getBoundingClientRect().height
    el.remove()
    return h
  }
  const topH = extraLine('<div class="pg-top"><span>ULR</span><span>Page No 1 of 1</span></div>')
  const noH = extraLine('<div class="pg-no">Page No 1 of 1</div>')
  const headH = (u: Unit) => (u.table && u.rows && !u.first ? top(u.table.rows[u.head?.length ?? 0] ?? u.rows[0]) - top(u.table) : 0)

  /** Height of units a … b-1 on one page */
  const need = (a: number, b: number) => {
    let h = frame + (a > 0 ? topH + headH(units[a]) : 0) + noH
    for (let k = a; k < b; k++) h += units[k].h
    return h
  }
  const canEnd = (b: number) => b >= n || !units[b - 1].glue
  const pack = (cap: number): Array<[number, number]> => {
    const groups: Array<[number, number]> = []
    let a = 0
    while (a < n) {
      // Mix designs: a page of their own where the Excel starts one
      const stop = units.findIndex((u, k) => k > a && u.brk)
      const last = stop === -1 ? n : stop
      // As much as fits; when even the first rows that may stand alone do not fit, those (made smaller)
      let best = -1
      for (let e = a + 1; e <= last; e++) {
        if (!canEnd(e)) continue
        if (need(a, e) <= cap) best = e
        else { if (best === -1) best = e; break }
      }
      const b = best === -1 ? last : best
      groups.push([a, b])
      a = b
    }
    return groups
  }
  // Auto: same size always, on to the next page when full (only rows that can't be cut and don't fit one page are made smaller)
  const groups: Array<[number, number]> = mode === '1' || n < 2 ? [[0, n]] : pack(avail)
  const total = groups.length
  const most = Math.max(...groups.map(([a, b]) => need(a, b)))
  const scale = most > avail ? Math.floor((avail / most) * 1000) / 1000 : 1

  // Tables split over pages keep the column widths they have in one piece
  const split = new Set<HTMLTableElement>()
  groups.forEach(([a]) => { const u = units[a]; if (a > 0 && u.table && !u.first) split.add(u.table) })
  const widths = (table: HTMLTableElement): number[] | null => {
    const cols: number[] = []
    const busy: number[] = []
    for (const tr of Array.from(table.rows)) {
      let c = 0
      for (const cell of Array.from(tr.cells)) {
        while ((busy[c] ?? 0) > 0) c++
        if (cell.colSpan === 1 && cols[c] === undefined) cols[c] = cell.getBoundingClientRect().width
        for (let x = 0; x < cell.colSpan; x++) busy[c + x] = cell.rowSpan
        c += cell.colSpan
      }
      for (let x = 0; x < busy.length; x++) if ((busy[x] ?? 0) > 0) busy[x] -= 1
    }
    const count = busy.length
    for (let x = 0; x < count; x++) if (cols[x] === undefined) return null
    return cols.slice(0, count)
  }

  out.innerHTML = ''
  groups.forEach(([a, b], p) => {
    const pg = doc.createElement('div')
    pg.className = 'page'
    pg.innerHTML = `${chrome}<div class="p-body"><div class="sheet"><div class="doc"><div class="doc-in"></div></div></div></div>`
    const box = pg.querySelector('.doc-in') as HTMLElement
    const line = (cls: string, left: string, right: string, into: HTMLElement = box) => {
      const div = doc.createElement('div')
      div.className = cls
      div.innerHTML = '<span></span><span></span>'
      ;(div.firstChild as HTMLElement).textContent = left
      ;(div.lastChild as HTMLElement).textContent = right
      into.appendChild(div)
    }
    // Page 2 on: the ULR No. at the top (the Page No is under the box, as on every page)
    if (p > 0) line('pg-top', ulr, '')
    let from: HTMLTableElement | null = null
    let into: HTMLTableElement | null = null
    /** Rows i … j-1 of a long merged group: a merged box cut by the page is shortened, and starts again (same text) on the next page */
    const piece = (rows: HTMLTableRowElement[], i: number, j: number): HTMLTableRowElement[] => {
      const taken = new Set<string>()
      const cells: Array<{ cell: HTMLTableCellElement; r: number; col: number }> = []
      rows.forEach((tr, r) => {
        let c = 0
        for (const cell of Array.from(tr.cells)) {
          while (taken.has(`${r}:${c}`)) c++
          cells.push({ cell, r, col: c })
          for (let dr = 0; dr < cell.rowSpan; dr++) for (let dc = 0; dc < cell.colSpan; dc++) taken.add(`${r + dr}:${c + dc}`)
          c += cell.colSpan
        }
      })
      const out: HTMLTableRowElement[] = []
      for (let r = i; r < j; r++) {
        const tr = rows[r].cloneNode(false) as HTMLTableRowElement
        cells.filter((x) => x.r === r || (r === i && x.r < i && x.r + x.cell.rowSpan > i)).sort((x, y) => x.col - y.col).forEach((x) => {
          const cell = x.cell.cloneNode(true) as HTMLTableCellElement
          cell.rowSpan = Math.min(x.r + x.cell.rowSpan, j) - Math.max(x.r, i)
          tr.appendChild(cell)
        })
        out.push(tr)
      }
      return out
    }
    for (let k = a; k < b; k++) {
      const u = units[k]
      if (u.table && u.rows) {
        if (from !== u.table || !into) {
          from = u.table
          into = u.table.cloneNode(false) as HTMLTableElement
          const cg = u.table.querySelector('colgroup')
          const ws = !cg && split.has(u.table) ? widths(u.table) : null
          if (cg) into.appendChild(cg.cloneNode(true))
          else if (ws) {
            into.style.tableLayout = 'fixed'
            into.insertAdjacentHTML('afterbegin', `<colgroup>${ws.map((w) => `<col style="width:${w}px">`).join('')}</colgroup>`)
          }
          for (const tr of u.head ?? []) into.appendChild(tr.cloneNode(true))
          box.appendChild(into)
        }
        if (u.part) {
          // The rows of this group on this page
          let end = k + 1
          while (end < b && units[end].part?.rows === u.part.rows) end++
          for (const tr of piece(u.part.rows, u.part.idx, units[end - 1].part!.idx + 1)) into.appendChild(tr)
          k = end - 1
        } else for (const tr of u.rows) into.appendChild(tr.cloneNode(true))
      } else {
        from = null
        into = null
        box.appendChild(u.el.cloneNode(true))
      }
    }
    // Every page: Page No under the report's box, on the right
    line('pg-no', '', `Page No ${p + 1} of ${total}`, pg.querySelector('.p-body > .sheet') as HTMLElement)
    // The box fills the page's room (also when made smaller: taller before the zoom, so it still ends above the footer)
    const sheetBox = pg.querySelector('.p-body > .sheet') as HTMLElement
    sheetBox.style.height = `${avail / scale}px`
    if (scale < 1) sheetBox.style.setProperty('zoom', String(scale))
    out.appendChild(pg)
  })
  const count = doc.getElementById('pcount')
  if (count) count.textContent = `${total} page${total === 1 ? '' : 's'}`
  doc.querySelectorAll<HTMLElement>('[data-pages]').forEach((el) => el.classList.toggle('on', el.dataset.pages === mode))
}

/** Width of the report's box on the page (A4 is 210 mm): 12 mm free each side */
const BOX_MM = 186
const SIDE_MM = (210 - BOX_MM) / 2

/** The letterhead images, A4 wide: header 40.8 mm tall (5.6 mm white above the logo, red line at its foot),
 *  footer 24.9 mm (1.7 mm white above its blue line, 4 mm white under the address line) */
const HEADER_MM = 40.8
const FOOTER_MM = 24.9
const FOOTER_LINE_MM = 1.7
/** The logo and the address line sit 5 mm from the paper edges (printers cannot print the last few mm):
 *  the header image is moved up by what it has above 5 mm, the footer image up by what it lacks */
const EDGE_MM = 5
const HEADER_TOP_MM = EDGE_MM - 5.6
const FOOTER_BOTTOM_MM = EDGE_MM - 4

/** Space the letterhead takes on every page, in mm: header + 3 mm gap; footer up to about 2 mm above its blue line */
export const LETTERHEAD_MM = { top: HEADER_TOP_MM + HEADER_MM + 3, bottom: FOOTER_BOTTOM_MM + FOOTER_MM - FOOTER_LINE_MM + 1.5 }

/** Height of the report's box on a page, between header and footer (less 0.5 mm): layoutReport reads it from #src */
const BODY_MM = Math.floor((297 - LETTERHEAD_MM.top - LETTERHEAD_MM.bottom - 0.5) * 10) / 10

const DRAFT_CSS = '.draft{position:absolute;left:0;right:0;top:42%;z-index:9;text-align:center;transform:rotate(-32deg);font-size:120pt;font-weight:800;letter-spacing:14px;color:rgba(200,0,0,.13);pointer-events:none}'

/** Print bar of the print tab (not in the preview, PDF or QR view): just Print (the tab prints straight away) and the page count */
const TOOLBAR = `<div class="toolbar"><button type="button" onclick="window.print()">Print / Save as PDF</button>
<span id="pcount"></span><span class="hint">A4, margins: none.</span></div>`

export function buildReportHtml(type: string, report: Rec, details: Rec[], opts: { qr?: boolean; sign?: boolean; toolbar?: boolean } = {}): string {
  const lab = (report.lab_data ?? {}) as Values
  const material = str(report.material_details)
  const key = str(lab._template) || resolveExcelTemplateKey(type, material)
  const format = LAB_FORMATS[key]
  const { values, calc } = format ? effectiveValues(format, lab, details) : { values: { h_temperature: '', h_humidity: '', ...lab }, calc: {} }

  // Header rows: the format's own labels and extra rows, numbered like the Excel
  const [envT, envH] = format?.envLabels ?? ['Temperature', 'Humidity']
  const header = headerRows(format).map(({ key: field, label, fallback, parts }, n) => {
    let value: string
    let cls = field === 'customer_details' || field === 'material_details' ? ' class="b"' : ''
    if (field === 'environment') {
      const temp = str(values.h_temperature), hum = str(values.h_humidity)
      const line = (name: string, v: string) => `<div class="env"><span>${esc(name)}</span><span>${esc(v)}</span></div>`
      // Two rows with a line in between, like the Excel
      if (format && (temp || hum)) return `<tr class="env-row"><th rowspan="2">${n + 1}. ${esc(label)}</th><td>${line(envT, temp)}</td></tr><tr class="env-row"><td>${line(envH, hum)}</td></tr>`
      value = text(report.environment_condition)
    } else if (parts) {
      // Machine | capacity | calibration date: boxes on one line
      const boxes = parts.filter((p) => str(values[p.key])).map((p) => `<span>${esc(p.prefix ?? '')}${esc(showDate(values[p.key]))}</span>`)
      value = boxes.length ? `<div class="parts">${boxes.join('')}</div>` : '--'
      if (boxes.length) cls = ' class="cells"'
    } else if (field.startsWith('h_')) {
      value = text(str(values[field]) || (fallback ? report[fallback] : ''))
    } else if (field === 'sample_date' || field === 'sample_tested_date' || field === 'dispatch_date') {
      value = text(showDate(report[field]) ? `Dt. ${showDate(report[field])}` : '')
    } else if (field === 'work_order_no' && /\sDt\.?\s*\S/i.test(str(report[field]))) {
      const [, no, dt] = str(report[field]).match(/^(.*?)\s+(Dt\.?\s*.*)$/i) ?? []
      value = `<div class="wo"><span>${esc(no)}</span><span>${esc(dt)}</span></div>`
    } else {
      value = text(report[field])
    }
    return `<tr><th>${n + 1}. ${esc(label)}</th><td${cls}>${value}</td></tr>`
  }).join('')

  // ULR No. (+ format suffix, e.g. /GSB-III); repeated at the top of each page of the mix designs
  const ulrDate = showDate(report.create_date) ? report.create_date : report.dispatch_date
  const ulrLabel = text(fullUlr(report.ulr_no, ulrDate)) + (format?.ulrSuffix && str(report.ulr_no) ? esc(format.ulrSuffix) : '')
  const results = format
    ? layoutBlocks(format, values).map((b) => table(b, values, calc, ulrLabel)).join('')
    : key in STEEL_GRADES ? steelTables(key, lab) : generalTable(type, material, key, details, lab)

  const date = showDate(report.dispatch_date) || showDate(report.create_date)
  const label = format?.name?.(values) ?? EXCEL_TEMPLATE_OPTIONS.find(([k]) => k === key)?.[1] ?? ''

  // Not approved yet: DRAFT across every page (fixed boxes repeat on each printed page)
  const draft = str(report.status) !== 'Complete'

  return `<!doctype html><html><head><meta charset="utf-8"><title>${draft ? 'DRAFT ' : ''}Test Report ${esc(report.uid_no)}${label ? ` - ${esc(label)}` : ''}</title><style>
@page{size:A4;margin:0}
*{box-sizing:border-box}
body{margin:0;color:#000;background:#fff;font-family:Arial,"Nirmala UI","Mangal","Noto Sans Devanagari",sans-serif;font-size:8.4pt;line-height:1.15;-webkit-print-color-adjust:exact;print-color-adjust:exact}
/* Sizes, lines and spacing measured from the lab's Excel print (CC Cube.xlsx → PDF): a 168 mm wide sheet, every line
   0.75 pt; the frame and the line under the title are two such lines 1 px apart (drawn as single lines, never a CSS
   "double" border, which prints thick once the page is shrunk) */
.sheet{width:${BOX_MM}mm}
.doc{border:1px solid #000;padding:1px}.doc-in{border:1px solid #000}
table{width:100%;border-collapse:collapse}
td,th{border:1px solid #000;padding:2px 3px;vertical-align:middle;word-wrap:break-word}
.doc tr>:first-child{border-left:0}.doc tr>:last-child{border-right:0}.info tr:first-child>td{border-top:0}
.info th{width:34%;text-align:left;font-weight:bold}
.info td,.info th{height:5.8mm;padding:1px 3px}
.info .title{font-size:12.3pt;font-weight:bold;text-align:center;height:auto;padding:1px 3px 2px;border-bottom:0;box-shadow:inset 0 -1px 0 #000,inset 0 -2px 0 #fff,inset 0 -3px 0 #000}
.info .fmt-row td,.info .meta{border-top:0;font-weight:bold;height:5mm}.info .fmt-row td{border-bottom:0;padding-bottom:0}
.meta .row{display:flex;justify-content:space-between;align-items:flex-end;gap:12px}
.wo{display:flex;gap:0}.wo span:first-child{min-width:60%;padding-right:12px}
.env{display:flex;gap:0}.env span:first-child{min-width:34mm}
.info tr.env-row td,.info tr.env-row th{height:4.2mm;padding-top:0;padding-bottom:0}
/* Machine | capacity | calibration: lines from the row's top line to its bottom line, like table cells */
.info td.cells{padding:0;position:relative}.parts{position:absolute;inset:0;display:flex}.parts span{display:flex;align-items:center;padding:0 3px;white-space:nowrap;border-left:1px solid #000}.parts span:first-child{border-left:0;flex:1}
.b{font-weight:bold}
.sec-title{font-weight:bold;text-align:center;padding:3px;font-size:8.4pt}
.subtitle{font-size:9pt;margin-top:1px}
.blk-title{font-weight:bold;text-align:center;padding:4px 3px 3px;font-size:8.4pt;border-top:1px solid #000}
/* Straight after a table its bottom line is already there: a second line would print as one dark 2 px line */
table + .blk-title,table + .blk-head{border-top:0}
table + table tr:first-of-type>*{border-top:0}
.blk-head{font-weight:bold;padding:4px 3px 2px;font-size:7.7pt}
.para{margin:2px 3px;font-size:7.7pt;line-height:1.3}
.blk-head,.blk-title{break-after:avoid;page-break-after:avoid}
.pg-break{break-before:page;page-break-before:always;height:0}
.pg-ulr{text-align:right;font-weight:bold;font-size:7.7pt;padding:3px}
.chart{text-align:center;padding:6px 3px;break-inside:avoid;page-break-inside:avoid}
@media screen{.pg-break{border-top:2px dashed #94a3b8;margin-top:8px}}
.res + .blk-head,.res + .para{border-top:0}
.res{font-size:8.4pt;page-break-inside:auto}.res td{height:7.6mm;padding:1px 2px}
.res.fixed{table-layout:fixed}.res tr{page-break-inside:avoid}
.res th{font-size:7.7pt;font-weight:bold;text-align:center;padding:3px 2px;height:15mm;word-wrap:normal;overflow-wrap:normal}
.res.fixed td{word-wrap:normal;overflow-wrap:normal}
.res td{text-align:center}.res td.l,.res th.l{text-align:left}.res td.grp{text-align:left;font-weight:bold;font-size:7.7pt;height:5.3mm}
.foot{padding:2mm 1px 2px;page-break-inside:avoid;font-size:7.7pt}
/* Like the Excel: the three signature lines right under the table, the QR beside them, Page No on the Note: line */
.foot-top{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
/* Printed with sign: the seal stamped over the middle of the three lines, the text showing through it like ink */
.sign-box{position:relative}.sign{position:absolute;left:6mm;top:calc(50% + 3mm);height:18mm;transform:translateY(-50%);mix-blend-mode:multiply;opacity:.9;pointer-events:none}.sign-for{font-weight:bold}.sign-name{margin-top:4mm}.sign-as{font-weight:bold;margin-top:1.5mm}
.note-row{display:flex;justify-content:space-between;align-items:baseline}
.page-no{font-weight:bold;font-size:7.7pt;padding-right:2pt}
.qr{text-align:center;font-size:6pt;line-height:1.2;margin-right:2mm}.qr svg{display:block;margin:0 auto 1px}
.notes{font-size:6.1pt;margin-top:2pt}.notes p{margin:0 0 9pt}.notes .note-h{font-size:9.2pt;margin:0 0 6pt}
.end{text-align:center;font-weight:bold;font-size:8.4pt;margin-top:-2pt}
/* A4 pages on the letterhead (laid out by layoutReport): header, the N behind the report, footer; the report between */
#src{position:absolute;left:-10000px;top:0;width:${BOX_MM}mm;visibility:hidden}
.page{position:relative;width:210mm;height:297mm;overflow:hidden;background:#fff;break-after:page;page-break-after:always}
.page:last-child{break-after:auto;page-break-after:auto}
.p-hdr,.p-ftr{position:absolute;left:0;width:100%;display:block}.p-hdr{top:${HEADER_TOP_MM}mm}.p-ftr{bottom:${FOOTER_BOTTOM_MM}mm}
.p-wm{position:absolute;left:27%;top:34%;width:49%;z-index:0;pointer-events:none}
.p-body{position:absolute;top:${LETTERHEAD_MM.top}mm;left:${SIDE_MM}mm;width:${BOX_MM}mm;height:${BODY_MM}mm;z-index:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-start}
.p-body > .sheet{display:flex;flex-direction:column}.p-body > .sheet > .doc{flex:1 1 auto;display:flex;flex-direction:column}.p-body > .sheet > .doc > .doc-in{flex:1 1 auto}
.pg-top,.pg-no{display:flex;justify-content:space-between;font-weight:bold;font-size:7.7pt;padding:3px}
/* Page No under the box of every page: on the right, a little below the box */
.pg-no{justify-content:flex-end;padding:3mm 2pt 0 0}.pg-no span:first-child{display:none}
/* A table at the foot of a page: its bottom line and the box's line drawn as one (two would print as one dark line) */
.doc-in > table:last-child{margin-bottom:-1px}
.res th.hrow{height:auto;text-align:left;font-size:8.4pt;padding:4px 3px 3px}
.res td.grp.c{text-align:center}
.toolbar{position:sticky;top:0;z-index:20;display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:center;padding:10px;background:#1e293b;color:#fff;font:14px system-ui,sans-serif}
.toolbar button{font:600 14px system-ui,sans-serif;padding:8px 18px;border-radius:6px;border:0;background:#2563eb;color:#fff;cursor:pointer}
.toolbar span{opacity:.85}.toolbar .seg{display:inline-flex;align-items:center;opacity:1}.toolbar .seg b{font-weight:600;margin-right:8px}
.toolbar .seg button{background:#334155;border-radius:0;padding:8px 12px}.toolbar .seg button:first-of-type{border-radius:6px 0 0 6px}.toolbar .seg button:last-of-type{border-radius:0 6px 6px 0}
.toolbar .seg button.on{background:#fff;color:#092765}
@media screen{body{background:#e5e7eb}.page{margin:16px auto;box-shadow:0 2px 10px rgba(0,0,0,.15)}}
@media print{.toolbar,#src{display:none}}
${draft ? DRAFT_CSS : ''}</style></head><body>${opts.toolbar ? TOOLBAR : ''}
<template id="chrome"><img class="p-hdr" src="${letterHeader}" alt="Namotech Consultancy"><img class="p-wm" src="${letterWatermark}" alt=""><img class="p-ftr" src="${letterFooter}" alt="">${draft ? '<div class="draft" aria-hidden="true">DRAFT</div>' : ''}</template>
<div id="src" data-body-mm="${BODY_MM}" data-ulr="${esc(fullUlr(report.ulr_no, ulrDate) + (format?.ulrSuffix && str(report.ulr_no) ? format.ulrSuffix : ''))}">
<div class="sheet"><div class="doc"><div class="doc-in">
<table class="info">
<tr><td colspan="2" class="title">TEST REPORT${format?.subtitle ? `<div class="subtitle">${esc(format.subtitle(values))}</div>` : ''}</td></tr>
${format?.header ? '' : '<tr class="fmt-row"><td colspan="2">Format No:NCS/TR/09</td></tr>'}
<tr><td colspan="2" class="meta"><div class="row"><span class="b">${ulrLabel}</span><span class="b">Date:- ${esc(date)}</span></div></td></tr>
${header}
</table>
${results}
<div class="foot">
<div class="foot-top"><div class="sign-box">${opts.sign ? `<img class="sign" src="${letterSeal}" alt="">` : ''}
<div class="sign-for">For Namotech Consultancy Services LLP</div>
<div class="sign-name">Omendra Gupta-Managing Director</div>
<div class="sign-as">Authorized Signatory</div>
</div>${opts.qr === false ? '' : qrBlock(report)}</div>
<div class="notes"><div class="note-row"><p class="b note-h">Note:</p></div>
<p>1. ${esc(format?.note1 ?? 'Results related only to the sample (s) under test in as received condition and applicable parameter(s).')}</p>
<p>2. This Test Report shall not reproduce wholly or in part and cannot be used as evidence in the court of law without written approval of Namotech Consultancy LLP.</p>
<p>3. The sample will be stored up to one month from the date of issue of Test Report unless otherwise specified.</p></div>
<div class="end">***End of Report***</div>
</div></div></div></div>
</div><div id="pages"></div>
<script>var layoutReport = ${layoutReport.toString()};
var pagesMode = 'auto';
function setPages(m) { pagesMode = m; layoutReport(m); }
layoutReport(pagesMode);
window.addEventListener('load', function () {
  layoutReport(pagesMode);
  // Print tab: straight to the print window (Auto: runs on to page 2 when full, never made smaller)
  if (${opts.toolbar ? 'true' : 'false'}) setTimeout(function () { window.print(); }, 300);
});</script></body></html>`
}

/**
 * Opens the report print in a new tab and goes straight to the print window (the bar keeps a Print button);
 * sign: the NCS seal and signature over the signatory lines
 */
export async function openReportPrint(load: () => Promise<{ report: unknown; details: unknown[] }>, type: string, sign = false): Promise<void> {
  // Open the tab during the click so pop-up blockers allow it, then fill it
  const win = window.open('', '_blank')
  try {
    const { report, details } = await load()
    if (!win) throw new Error('Allow pop-ups for this site to print reports')
    win.document.open()
    win.document.write(buildReportHtml(type, report as Rec, details as Rec[], { sign, toolbar: true }))
    win.document.close()
    addPrintBackBar(win)
    win.focus()
  } catch (err) {
    win?.close()
    throw err
  }
}
