/**
 * An approved lab report as a PDF file: the same A4 letterhead pages as the print (Pages: Auto), each page a picture,
 * so a row is never split and a long report goes on to page 2 with its column heads again.
 */
import { READY, pagesPdf } from './pagesPdf'
import { buildReportHtml } from './reportPrint'

type Rec = Record<string, unknown>

/** The PDF has no letterhead lift: the footer sits at the foot of the page, as on screen */
const PDF_CSS = '<style>body{background:#fff!important}.page{margin:0!important;box-shadow:none!important}</style></head>'

export function reportPdf(type: string, report: Rec, details: Rec[], title: string): Promise<Blob> {
  const html = buildReportHtml(type, report, details)
    .replace('</head>', PDF_CSS)
    .replace('</body>', `<script>window.addEventListener('load', function () { ${READY} })</script></body>`)
  return pagesPdf(html, title, { selector: '#pages > .page' })
}
