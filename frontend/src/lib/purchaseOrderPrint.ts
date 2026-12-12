/** Purchase order of NCS LLP, in the invoice design (logo header, navy headings, services footer), one A4 page. */
import { BILL_CSS, FONT_URL_BILL, esc, fitPage } from './billPrint'
import { COMPANIES, SERVICES, dotDate, money2 } from './bills'
import { addPrintBackBar } from './printBack'
import { rupeesInWords } from './proposals'
import type { PurchaseOrder } from './types'

const n = (v: unknown) => Number(v) || 0
const qtyText = (v: unknown) => { const q = n(v) || 1; return String(Number(q.toFixed(3))) }

function poHtml(po: PurchaseOrder): string {
  const co = COMPANIES.ncs
  const origin = window.location.origin
  const header = `
    <div class="header">
      <div class="company">
        <img class="logo" src="${origin}/letterhead/${co.logo}" alt="" onerror="this.remove()">
        <div>
          <div class="company-name">${esc(co.name)}</div>
          <div class="company-line">${esc(co.address)}</div>
          <div class="company-line">Ph: ${esc(co.phones.join(' / '))} &nbsp;|&nbsp; ${esc(co.email)}</div>
          <div class="company-line">${esc(co.website)}</div>
          <div class="company-ids"><span><b>GSTIN:</b> ${esc(co.gstin)}</span><span><b>PAN:</b> ${esc(co.pan)}</span></div>
        </div>
      </div>
      <div class="doc-title performa">
        <h1>PURCHASE ORDER</h1>
        <div class="docno"><span class="k">PO No.</span><span class="v">${esc(po.purchase_order)}</span><span class="k">Date</span><span class="v">${esc(dotDate(po.date))}</span></div>
      </div>
    </div>
    <hr class="rule">`

  const vendorRef = (po.vendor_ref_no ?? '').trim()
  const parties = `
    <div class="parties">
      <div class="party">
        <div class="k-label">Vendor</div>
        <div class="client-name">${esc(po.agency_name)}</div>
        <div class="client-addr">${esc(po.reporting_address)}</div>
        ${po.vendor_gst_no ? `<div class="client-ids"><div><b>GSTIN</b> ${esc(po.vendor_gst_no)}</div></div>` : ''}
      </div>
      <div>
        <div class="k-label">Details</div>
        <table class="details">
          ${vendorRef ? `<tr><td class="k">Vendor Ref No.</td><td class="v">${esc(vendorRef)}</td><td class="d">${po.vendor_ref_date ? `dt. ${esc(dotDate(po.vendor_ref_date))}` : ''}</td></tr>` : ''}
          <tr><td class="k">Payment Terms</td><td class="v" colspan="2">On Completion</td></tr>
          <tr><td class="k">Payment Mode</td><td class="v" colspan="2">NEFT / RTGS</td></tr>
          <tr><td class="k">HSN Code</td><td class="v" colspan="2">9983</td></tr>
        </table>
      </div>
    </div>`

  const items = (po.items ?? []).map((it, i) => `
    <tr class="item"><td class="sr ctr">${i + 1}</td><td><div class="desc-main">${esc(it.description)}</div></td>
      <td class="ctr">${esc(qtyText(it.set_count))}</td><td class="ctr">${esc(it.unit)}</td>
      <td class="num">${money2(n(it.rate))}</td><td class="num">${n(it.discount) ? money2(n(it.discount)) : '-'}</td><td class="num">${money2(n(it.amount))}</td></tr>`).join('')
  const itemsTable = `
    <div class="items-wrap"><table class="items">
      <thead><tr><th class="sr ctr">S.N</th><th>Description</th><th class="ctr">Qty</th><th class="ctr">Unit</th><th class="num">Rate</th><th class="num">Discount</th><th class="num">Amount</th></tr></thead>
      <tbody>${items}<tr class="filler"><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr></tbody>
    </table></div>`

  const gstPct = String(Number(n(po.gst_percent ?? 18).toFixed(2)))
  const line = (k: string, v: number, cls = 'muted') => `<tr class="${cls}"><td>${esc(k)}</td><td class="v">${v < 0 ? '− ' : ''}₹ ${money2(Math.abs(v))}</td></tr>`
  const totals = [
    line('Total Amount', n(po.total_amount)),
    n(po.total_discount) ? line('Discount', -n(po.total_discount)) : '',
    n(po.transportation) ? line('Transportation', n(po.transportation)) : '',
    line(`GST @ ${gstPct}%`, n(po.gst_amount)),
    n(po.advance_amount) ? line('Advance Amount', n(po.advance_amount)) : '',
    `<tr class="grand"><td colspan="2"><div class="grandbox"><span>Net Payable</span><span>₹ ${money2(n(po.net_amount))}</span></div></td></tr>`,
  ].join('')
  const remark = (po.remark ?? '').trim()
  const summary = `
    <div class="summary">
      <div>
        <div class="words"><div class="k-label">Amount in Words</div><div class="val">${esc(rupeesInWords(n(po.net_amount)))}</div></div>
        ${remark ? `<div class="bank"><div class="k-label">Remark</div><div style="white-space:pre-line">${esc(remark)}</div></div>` : ''}
      </div>
      <table class="totals">${totals}</table>
    </div>`

  const bottom = `
    <div class="bottom">
      <div class="notes"><div class="k-label">Terms</div><div>Please quote the PO No. on your invoice and delivery challan. Bill to ${esc(co.name)}, GSTIN ${esc(co.gstin)}.</div></div>
      <div class="sign">
        <div class="for">For ${esc(co.name)}</div>
        <div class="seal"></div>
        <div class="line">Authorised Signatory</div>
      </div>
    </div>
    <div class="footer">
      <div class="services">${SERVICES.map(esc).join('<i>•</i>')}</div>
      <div class="meta">This is a computer-generated purchase order.</div>
    </div>`

  return `<div class="page"><div class="brandbar"></div>${header}${parties}${itemsTable}${summary}${bottom}</div>`
}

/** Opens the purchase order ready to print. Pass a window opened during the click (pop-up blockers). */
export function openPurchaseOrderPrint(po: PurchaseOrder, target?: Window | null): void {
  const w = target ?? window.open('', '_blank')
  if (!w) { window.alert('Allow pop-ups for this site to print the purchase order.'); return }
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(`Purchase Order ${po.purchase_order ?? ''}`)}</title>
    <link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="${FONT_URL_BILL}" rel="stylesheet">
    <style>${BILL_CSS}.page > :not(.brandbar) { zoom: var(--bfit, 1); }</style></head>
    <body class="theme-llp">${poHtml(po)}
      <script>
        var fitPage = ${fitPage.toString()};
        window.addEventListener('load', function () {
          var go = function () { fitPage(); setTimeout(function () { window.print() }, 150) };
          if (document.fonts && document.fonts.ready) document.fonts.ready.then(go); else go();
        });
      </script>
    </body></html>`
  w.document.open()
  w.document.write(html)
  w.document.close()
  addPrintBackBar(w)
}
