/**
 * NDT report printed on the Namotech letterhead: header repeats at the top of every page, footer at the foot of every
 * page. Draws the parts from ndtDocument, so it matches the Word file. "Save as PDF" in the print dialog gives the PDF.
 */
import { ndtParts, type Cell, type Part } from './ndtDocument'
import { blobToDataUrl, pictureBlob, type NdtPicture, type NdtReportInput } from './ndt'
import { addPrintBackBar, waitingHtml } from './printBack'
import { INTER_FAMILY, INTER_LINK } from './fonts'

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] as string))

const TOP_MM = 44
const BOTTOM_MM = 38

const CSS = `
@page{size:A4;margin:0}
*{box-sizing:border-box}
html,body{margin:0;padding:0}
body{font-family:${INTER_FAMILY};font-size:10.5pt;line-height:1.4;color:#000;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.toolbar{position:sticky;top:0;z-index:5;display:flex;gap:10px;align-items:center;justify-content:center;padding:10px;background:#1e293b;color:#fff;font:14px system-ui,sans-serif}
.toolbar button{font:600 14px system-ui,sans-serif;padding:8px 18px;border-radius:6px;border:0;background:#2563eb;color:#fff;cursor:pointer}
.toolbar span{opacity:.8}
.lh{width:100%;border-collapse:collapse}.lh>*>tr>td{padding:0}
.lh-hdr{height:${TOP_MM}mm;vertical-align:top}.lh-hdr img{display:block;width:100%}
.lh-sp{height:${BOTTOM_MM}mm}
.lh-ftr{position:fixed;left:0;right:0;bottom:0}.lh-ftr img{display:block;width:100%}
.doc{padding:0 18mm}
p{margin:0 0 7pt}
.j{text-align:justify}
.title{text-align:center;margin:2mm 0 8mm}
.title h1{font-size:16pt;margin:0 0 4pt;text-decoration:underline}
.title div{font-weight:bold}
h2.h1{font-size:13pt;margin:12pt 0 6pt}
h3.h2{font-size:12pt;margin:10pt 0 5pt}
h4.h3{font-size:12pt;margin:8pt 0 4pt;font-style:italic}
h2,h3,h4{break-after:avoid;page-break-after:avoid}
ul,ol{margin:0 0 7pt;padding-left:9mm}li{margin:0 0 3pt;text-align:justify}
table.t{width:100%;border-collapse:collapse;margin:2pt 0 9pt;font-size:11pt;line-height:1.25}
table.t.small{font-size:9.5pt}
table.t th,table.t td{border:1px solid #000;padding:3pt 4pt;vertical-align:middle;text-align:center}
table.t th{background:#f1f1f1}
table.t tr{break-inside:avoid;page-break-inside:avoid}
.note{font-size:10pt;font-style:italic;margin:-4pt 0 9pt}
.pics{display:grid;gap:6mm;margin:4pt 0 9pt}
.pics.two{grid-template-columns:1fr 1fr}
.pic{break-inside:avoid;page-break-inside:avoid;text-align:center}
.pic img{width:100%;max-height:105mm;object-fit:contain;border:1px solid #999}
.pics.one .pic img{max-height:200mm}
.pic div{font-size:10.5pt;margin-top:2pt}
.sign{margin:14pt 0 10pt;break-inside:avoid;page-break-inside:avoid}
.sign p{margin:0 0 3pt}
.sign .seal img{height:20mm;width:auto;display:block;margin:1mm 0 2pt}
.pb{break-after:page;page-break-after:always}
@media print{.toolbar{display:none}}
@media screen{body{background:#e5e7eb}.page{width:210mm;margin:16px auto;background:#fff;box-shadow:0 2px 12px rgba(0,0,0,.18);position:relative;padding-bottom:${BOTTOM_MM}mm}
.lh-ftr{position:absolute}.lh-sp{display:none}.pb{border-bottom:2px dashed #cbd5e1;margin:8mm -18mm;break-after:auto}}
`

function cellHtml(c: Cell, tag: 'td' | 'th'): string {
  const attrs = [c.span ? ` colspan="${c.span}"` : '', c.align && c.align !== 'center' ? ` style="text-align:${c.align}"` : ''].join('')
  const text = esc(c.text)
  return `<${tag}${attrs}>${c.bold && tag === 'td' ? `<b>${text}</b>` : text}</${tag}>`
}

function partHtml(part: Part, pic: (p: NdtPicture) => string, img: (n: string) => string): string {
  switch (part.t) {
    case 'title': return `<div class="title"><h1>${esc(part.text)}</h1>${part.sub ? `<div>${esc(part.sub)}</div>` : ''}</div>`
    case 'h1': return `<h2 class="h1">${esc(part.text)}</h2>`
    case 'h2': return `<h3 class="h2">${esc(part.text)}</h3>`
    case 'h3': return `<h4 class="h3">${esc(part.text)}</h4>`
    case 'p': return `<p${part.justify ? ' class="j"' : ''}>${part.runs.map((r) => (r.bold ? `<b>${esc(r.text)}</b>` : esc(r.text))).join('')}</p>`
    case 'list': return `<${part.numbered ? 'ol' : 'ul'}>${part.items.map((x) => `<li>${esc(x)}</li>`).join('')}</${part.numbered ? 'ol' : 'ul'}>`
    case 'table': {
      const cols = part.widths ? `<colgroup>${part.widths.map((w) => `<col style="width:${w}%">`).join('')}</colgroup>` : ''
      return `<table class="t${part.small ? ' small' : ''}">${cols}<thead>${part.head.map((r) => `<tr>${r.map((c) => cellHtml(c, 'th')).join('')}</tr>`).join('')}</thead>
<tbody>${part.rows.map((r) => `<tr>${r.map((c) => cellHtml(c, 'td')).join('')}</tr>`).join('')}</tbody></table>${part.note ? `<p class="note">${esc(part.note)}</p>` : ''}`
    }
    case 'pictures': return `<div class="pics ${part.perRow === 1 ? 'one' : 'two'}">${part.list.map((x) => `<div class="pic"><img src="${pic(x)}" alt="">${x.caption.trim() ? `<div>${esc(x.caption)}</div>` : ''}</div>`).join('')}</div>`
    case 'sign': return `<div class="sign"><p><b>For NAMOTECH CONSULTANCY SERVICES LLP</b></p><div class="seal"><img src="${img('seal-ncs.png')}" alt="" onerror="this.remove()"></div><p><b>Authorized Signatory</b></p>${part.name.trim() ? `<p>${esc(part.name)}</p>` : ''}</div>`
    case 'break': return '<div class="pb"></div>'
  }
}

/** Every picture of the report as a data URL (they are private, so they can't be linked) */
export async function loadPictures(r: NdtReportInput, reportId: number | null): Promise<Map<string, string>> {
  const files = [...r.data.photos, ...r.data.site_plans].map((x) => x.file)
  const out = new Map<string, string>()
  await Promise.all(files.map(async (f) => {
    try { out.set(f, await blobToDataUrl(await pictureBlob(f, reportId))) } catch { /* left out of the print */ }
  }))
  return out
}

export function ndtReportHtml(r: NdtReportInput, pictures: Map<string, string>): string {
  const origin = window.location.origin
  const img = (name: string) => `${origin}/letterhead/${name}`
  const pic = (x: NdtPicture) => pictures.get(x.file) ?? ''
  const body = ndtParts(r).map((part) => partHtml(part, pic, img)).join('\n')
  const title = ['NDT Report', r.report_no].filter(Boolean).join(' ')
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title>${INTER_LINK}<style>${CSS}</style></head><body>
<div class="toolbar"><button type="button" onclick="window.print()">Print / Save as PDF</button><span>Choose “Save as PDF” as the printer to get a PDF. Paper: A4, margins: none.</span></div>
<div class="page">
<table class="lh"><thead><tr><td class="lh-hdr"><img src="${img('header.jpg')}" alt="Namotech Consultancy Services LLP"></td></tr></thead>
<tfoot><tr><td><div class="lh-sp"></div></td></tr></tfoot>
<tbody><tr><td><div class="doc">
${body}
</div></td></tr></tbody></table>
<div class="lh-ftr"><img src="${img('footer.jpg')}" alt=""></div>
</div>
</body></html>`
}

/** Opens the report in a new tab, ready to print. Pass a window opened during the click so pop-ups are allowed. */
export async function openNdtReportPrint(r: NdtReportInput, reportId: number | null, target?: Window | null): Promise<void> {
  const w = target ?? window.open('', '_blank')
  if (!w) { window.alert('Allow pop-ups for this site to print the report.'); return }
  w.document.open()
  w.document.write(waitingHtml('Preparing the report…'))
  w.document.close()
  const pictures = await loadPictures(r, reportId)
  w.document.open()
  w.document.write(ndtReportHtml(r, pictures))
  w.document.close()
  addPrintBackBar(w)
  w.focus()
}
