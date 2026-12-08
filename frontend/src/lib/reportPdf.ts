/**
 * An approved lab report as a PDF file. The print flows over A4 pages by itself (on the letterhead, sides 10 mm); here
 * the same layout is cut into pages at row and block edges, so a row is never split. A one-page report sits in the
 * middle between the letterhead's header and footer, as in the print.
 */
import { READY, pagesPdf } from './pagesPdf'
import { LETTERHEAD_MM, buildReportHtml } from './reportPrint'

type Rec = Record<string, unknown>

const PX = 96 / 25.4
const BODY_HEIGHT = Math.floor((297 - LETTERHEAD_MM.top - LETTERHEAD_MM.bottom) * PX)

/** What print does to the page, for the screen layout in the hidden frame */
const SHEET_CSS = `<style>
body{background:#fff!important;padding:0!important}
.sheet{width:168mm!important;max-width:none!important;margin:0!important;padding:0!important;box-shadow:none!important;zoom:var(--fit,1)}
.pg-break{border-top:0!important;margin-top:0!important}
#pdf-page{position:relative;width:210mm;height:297mm;padding:${LETTERHEAD_MM.top}mm 21mm ${LETTERHEAD_MM.bottom}mm;background:#fff;overflow:hidden}
#pdf-page>img{position:absolute;left:0;width:100%;display:block}#pdf-hdr{top:0}#pdf-ftr{bottom:0}
#pdf-clip{width:168mm;overflow:hidden;position:relative;z-index:1}
#pdf-page>#pdf-wm{left:27%;top:34%;width:49%;z-index:0}
</style></head>`

/** Where each page starts and ends, in px from the top of the sheet */
export function pageCuts(sheet: HTMLElement, height: number): Array<[number, number]> {
  const top = sheet.getBoundingClientRect().top
  const y = (el: Element) => el.getBoundingClientRect().top - top
  const total = Math.ceil(sheet.getBoundingClientRect().height)
  const forced = Array.from(sheet.querySelectorAll('.pg-break'), y)
  // A page may end before any of these, but not between a heading and its table
  const edges = Array.from(sheet.querySelectorAll('.info tr, .res tr, .blk-title, .blk-head, .para, .chart, .foot'))
    .filter((el) => {
      const before = el.tagName === 'TR' && !el.previousElementSibling ? el.closest('table')?.previousElementSibling : el.previousElementSibling
      return !before || !/\bblk-(title|head)\b/.test(before.className)
    })
    .map(y).sort((a, b) => a - b)

  const cuts: Array<[number, number]> = []
  let start = 0
  while (start < total - 1) {
    const limit = start + height
    const must = forced.find((f) => f > start + 1 && f <= limit)
    let end = must ?? (total <= limit ? total : undefined)
    if (end === undefined) end = edges.filter((e) => e > start + 1 && e <= limit).at(-1) ?? limit
    cuts.push([start, end])
    start = end
  }
  return cuts
}

export function reportPdf(type: string, report: Rec, details: Rec[], title: string): Promise<Blob> {
  const html = buildReportHtml(type, report, details)
    .replace('</head>', SHEET_CSS)
    .replace('</body>', `<script>window.addEventListener('load', function () { ${READY} })</script></body>`)
  let cuts: Array<[number, number]> = []
  return pagesPdf(html, title, {
    showPage: (doc, n) => {
      const sheet = doc.querySelector('.sheet') as HTMLElement
      if (n === 0) {
        cuts = pageCuts(sheet, BODY_HEIGHT)
        const page = doc.createElement('div')
        page.id = 'pdf-page'
        page.innerHTML = '<div id="pdf-clip"></div>'
        // The letterhead on every page
        const hdr = doc.querySelector('.lh-hdr img'), ftr = doc.querySelector('.lh-ftr img')
        if (hdr) page.prepend(Object.assign(hdr.cloneNode() as HTMLImageElement, { id: 'pdf-hdr' }))
        if (ftr) page.append(Object.assign(ftr.cloneNode() as HTMLImageElement, { id: 'pdf-ftr' }))
        // The letterhead N behind the report
        const wm = doc.querySelector('img.wm')
        if (wm) page.prepend(Object.assign(wm.cloneNode() as HTMLImageElement, { id: 'pdf-wm', className: '' }))
        doc.body.appendChild(page)
        page.querySelector('#pdf-clip')?.appendChild(sheet)
      }
      const cut = cuts[n]
      if (!cut) return null
      const clip = doc.getElementById('pdf-clip') as HTMLElement
      clip.style.height = `${cut[1] - cut[0]}px`
      clip.style.marginTop = cuts.length === 1 ? `${Math.max(0, Math.floor((BODY_HEIGHT - (cut[1] - cut[0])) / 2))}px` : '0'
      sheet.style.setProperty('margin-top', `-${cut[0]}px`, 'important')
      return doc.getElementById('pdf-page')
    },
  })
}
