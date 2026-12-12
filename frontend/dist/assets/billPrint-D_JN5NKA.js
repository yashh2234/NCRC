import{O as e,k as t,u as n}from"./api-BhP-rPlW.js";import{a as r,c as i,d as a,h as o,i as s,m as c,n as l,r as u,t as d}from"./bills-cyy0v47Z.js";var f=e=>String(e??``).replace(/[&<>"']/g,e=>({"&":`&amp;`,"<":`&lt;`,">":`&gt;`,'"':`&quot;`,"'":`&#39;`})[e]),p=e=>{let t=Number(e);return e===``||e==null||Number.isNaN(t)?``:String(Number.isInteger(t)?t:+t.toFixed(2))},m=`
@page { size: A4; margin: 0; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
.theme-llp  { --brand: #092765; --brand-2: #1C3F8A; --accent: #D30202; --steel: #93A3B2;
              --tint: #F1F4F8; --tint-2: #F8FAFC; --line: #D5DCE4; --line-2: #E7EBF0;
              --bar: linear-gradient(90deg, #092765 0%, #092765 100%); }
.theme-ncrc { --brand: #0042FF; --brand-2: #0033C4; --accent: #CF0707; --steel: #8FA2C8;
              --tint: #EEF3FF; --tint-2: #F7F9FF; --line: #D3DDF5; --line-2: #E6ECFA;
              --bar: linear-gradient(90deg, #0042FF 0%, #6A2BA8 55%, #CF0707 100%); }
body { font-family: "Inter", "Segoe UI", Roboto, Arial, sans-serif; font-size: 10pt; line-height: 1.45; color: #14213D;
       -webkit-print-color-adjust: exact; print-color-adjust: exact; background: #e5e7eb; }
.page { width: 210mm; height: 297mm; padding: 11mm 12mm 8mm; margin: 12px auto; background: #fff;
        position: relative; display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 2px 12px rgba(0,0,0,.15); }
.brandbar { position: absolute; top: 0; left: 0; right: 0; height: 4.5mm; background: var(--bar); }
.brandbar::after { content: ""; position: absolute; left: 0; right: 0; bottom: -1.2mm; height: 1.2mm; background: var(--accent); }
.theme-ncrc .brandbar::after { display: none; }
.k-label { font-size: 7.8pt; font-weight: 700; color: var(--brand); text-transform: uppercase; letter-spacing: 1.2px; margin-bottom: 1.8mm; }

.header { display: flex; justify-content: space-between; align-items: flex-start; gap: 8mm; padding-top: 3mm; }
.company { display: flex; gap: 5mm; align-items: flex-start; }
.company > div { min-width: 0; }
.logo { width: 32mm; height: 24mm; object-fit: contain; object-position: left top; flex: none; }
.theme-ncrc .logo { width: 40mm; height: 22mm; }
.company-name { font-size: 14.5pt; font-weight: 700; color: var(--brand); margin: 0 0 1.2mm; line-height: 1.2; }
.company-line { color: #3F4B5A; font-size: 9pt; }
.company-ids { margin-top: 1.6mm; font-size: 9pt; }
.company-ids span + span { margin-left: 5mm; }

.doc-title { text-align: right; flex: none; }
.doc-title h1 { margin: 0; padding-bottom: 1.4mm; border-bottom: 2.5px solid var(--accent); display: inline-block;
                font-size: 22pt; font-weight: 800; letter-spacing: 2.5px; color: var(--brand); line-height: 1.1; }
.doc-title.performa { display: flex; flex-direction: column; align-items: flex-end; }
.doc-title.performa h1 { font-size: 16pt; letter-spacing: 1.2px; white-space: nowrap; }
.doc-title .copy { font-size: 8pt; color: #6A7889; text-transform: uppercase; letter-spacing: 1px; margin-top: 1.5mm; }
.doc-title .docno { margin-top: 4mm; display: inline-grid; grid-template-columns: auto auto; gap: 1mm 5mm; text-align: left; font-size: 9.5pt; }
.doc-title .docno .k { color: #6A7889; }
.doc-title .docno .v { font-weight: 700; }

.rule { border: 0; border-top: 1px solid var(--line); margin: 4mm 0 4mm; }

.parties { display: grid; grid-template-columns: 1fr 1fr; gap: 7mm; }
.party { background: var(--tint); border-radius: 2mm; padding: 3.2mm 4mm; }
.client-name { font-size: 12pt; font-weight: 700; margin-bottom: 1mm; }
.client-addr { color: #3F4B5A; white-space: pre-line; }
.client-ids { margin-top: 2.5mm; display: grid; gap: .6mm; font-size: 9.3pt; }
.client-ids b { font-weight: 600; color: #6A7889; display: inline-block; min-width: 14mm; }

.details { width: 100%; border-collapse: collapse; font-size: 9.3pt; }
.details td { padding: 1.5mm 2mm; border-bottom: 1px solid var(--line-2); vertical-align: top; }
.details td.k { color: #6A7889; width: 36%; white-space: nowrap; }
.details td.v { font-weight: 600; }
.details td.d { color: #3F4B5A; text-align: right; white-space: nowrap; }
.details tr:last-child td { border-bottom: 0; }

.items-wrap { flex: 1; display: flex; flex-direction: column; margin-top: 5mm; min-height: 28mm;
              border: 1px solid var(--line); border-radius: 2mm; overflow: hidden; }
table.items { width: 100%; height: 100%; border-collapse: collapse; font-size: 9.6pt; flex: 1; }
table.items thead th { background: var(--brand); color: #fff; font-weight: 600; font-size: 8.4pt; text-transform: uppercase;
  letter-spacing: .6px; padding: 2.8mm 2.5mm; text-align: left; height: 1px; }
table.items td { padding: 3mm 2.5mm; vertical-align: top; border-right: 1px solid var(--line-2); height: 1px; }
table.items td:last-child, table.items th:last-child { border-right: 0; }
table.items tbody tr.item + tr.item td { border-top: 1px solid var(--line-2); }
table.items tr.filler td { height: auto; padding: 0; }
table.items .num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
table.items .ctr { text-align: center; }
table.items .sr { width: 10mm; }
table.items .desc-main { font-weight: 600; }
table.items .desc-sub { color: #5B6878; font-size: 8.8pt; margin-top: .8mm; white-space: pre-line; }

.summary { display: grid; grid-template-columns: 1fr 80mm; gap: 8mm; margin-top: 5mm; align-items: start; }
.words { background: var(--tint); border-radius: 2mm; padding: 3.2mm 4mm; }
.words .val { font-weight: 600; font-size: 10.3pt; margin-top: .6mm; }
.bank { margin-top: 3mm; border: 1px solid var(--line); border-radius: 2mm; padding: 3.2mm 4mm; }
.bank table { border-collapse: collapse; font-size: 9.3pt; }
.bank td { padding: .7mm 0; vertical-align: top; }
.bank td.k { color: #6A7889; width: 30mm; }
.bank td.v { font-weight: 600; }
.upi { display: flex; align-items: center; gap: 3.5mm; margin-top: 2.5mm; padding-top: 2.5mm; border-top: 1px dashed var(--line); }
.upi svg { flex: none; display: block; }
.upi .t { font-size: 8.6pt; color: #3F4B5A; line-height: 1.45; }
.upi .t b { display: block; color: var(--brand); font-size: 9.4pt; }
.upi .id { font-weight: 600; color: #1F2937; word-break: break-all; }
.totals { width: 100%; border-collapse: collapse; font-size: 9.8pt; font-variant-numeric: tabular-nums; }
.totals td { padding: 1.7mm 2.5mm; }
.totals td.v { text-align: right; white-space: nowrap; }
.totals tr.muted td { color: #3F4B5A; }
.totals tr.sub td { font-weight: 700; border-top: 1.5px solid var(--brand); }
.totals tr.grand td { padding: 1mm 0; }
.totals .grandbox { display: flex; justify-content: space-between; background: var(--brand); color: #fff; font-weight: 700;
                    font-size: 12pt; padding: 3mm 2.5mm; border-radius: 2mm; }
.totals tr.after td { font-size: 9.3pt; color: #3F4B5A; }
.totals tr.net td { font-weight: 700; font-size: 11pt; border-top: 1.5px solid var(--brand); color: var(--brand); }

.bottom { display: grid; grid-template-columns: 1fr 66mm; gap: 8mm; margin-top: 4mm; align-items: end; }
.notes { font-size: 8.6pt; color: #3F4B5A; }
.notes .decl { margin-top: 3mm; font-style: italic; }
.sign { text-align: center; }
.sign .for { font-size: 9.2pt; font-weight: 600; }
.sign .seal { height: 22mm; margin: 1mm auto 0; display: flex; align-items: center; justify-content: center; }
.sign .seal img { max-height: 22mm; max-width: 54mm; }
.sign .line { border-top: 1px solid #14213D; margin-top: 1mm; padding-top: 1.2mm; font-size: 9pt; color: #3F4B5A; }
body.nosign .sign .seal img { visibility: hidden; }

.footer { margin-top: 4mm; padding: 2.4mm 4mm; flex: none; border-radius: 2mm; background: var(--tint); display: grid; gap: 1mm; font-size: 8pt; color: #5B6878; }
.footer .services { color: var(--brand); font-weight: 600; text-align: center; letter-spacing: .3px; }
.footer .services i { color: var(--accent); font-style: normal; padding: 0 1.5mm; }
.footer .meta { text-align: center; }


@media print {
  body { background: #fff; }
  .page { margin: 0; box-shadow: none; }
}
`;function h(e,t){let n=a(t?t.date:e.invoice_date).replace(/-(\d{2})(\d{2})$/,`-$2`),r=(e.invoice_no.split(`/`).pop()||e.invoice_no).trim();return[...t?[`Credit Note`,t.no.split(`/`).pop()??``,`bill no`,r]:[`bill no`,r],n?`Dt. ${n}`:``,e.client_name.split(`
`)[0].trim()].filter(Boolean).join(` `).replace(/[\\/:*?"<>|]+/g,`-`)}function g(n,m,h=!1){let g=d[n.company],_=n.company===`ncs`,v=i(n),y=window.location.origin,b=h?`performa invoice`:m?`credit note`:`invoice`,x=_&&!h,S=Math.round(v.total),C=Math.round((S-v.total)*100)/100,w=m?0:v.advance,T=S-w,E=m?[[`Credit Note No.`,m.no],[`Date`,a(m.date)],[`Against Invoice`,n.invoice_no],[`Invoice Date`,a(n.invoice_date)]].filter(([e,t],r)=>r<2||!!t||e===`Invoice Date`&&!!n.invoice_no):[[h?`Performa No.`:`Invoice No.`,n.invoice_no],[`Date`,a(n.invoice_date)]],D=`
    <div class="header">
      <div class="company">
        <img class="logo" src="${y}/letterhead/${g.logo}" alt="" onerror="this.remove()">
        <div>
          <div class="company-name">${f(g.name)}</div>
          <div class="company-line">${f(g.address)}</div>
          <div class="company-line">Ph: ${f(g.phones.join(` / `))} &nbsp;|&nbsp; ${f(g.email)}</div>
          <div class="company-line">${f(g.website)}</div>
          <div class="company-ids">
            ${g.gstin?`<span><b>GSTIN:</b> ${f(g.gstin)}</span>`:``}
            ${g.pan?`<span><b>PAN:</b> ${f(g.pan)}</span>`:``}
          </div>
        </div>
      </div>
      <div class="doc-title${h?` performa`:``}">
        <h1>${h?`PERFORMA INVOICE`:m?`CREDIT NOTE`:f(g.title)}</h1>
        ${h?``:`<div class="copy">Original for Recipient</div>`}
        <div class="docno">${E.map(([e,t])=>`<span class="k">${f(e)}</span><span class="v">${f(t)}</span>`).join(``)}</div>
      </div>
    </div>
    <hr class="rule">`,O=[];n.work_order_no.trim()&&O.push([g.orderLabel,n.work_order_no,n.work_order_date]),n.report_no.trim()&&O.push([`Report No.`,n.report_no,n.report_date]),_&&n.uid_no.trim()&&O.push([`UID No.`,n.uid_no,n.uid_date]);let k=[`<tr><td class="k">SAC Code</td><td class="v" colspan="2">${u}</td></tr>`,...O.map(([e,t,n])=>`<tr><td class="k">${f(e)}</td><td class="v">${f(t)}</td><td class="d">${n?`dt. ${f(a(n))}`:``}</td></tr>`),n.terms_of_delivery.trim()?`<tr><td class="k">Terms of Delivery</td><td class="v" colspan="2">${f(n.terms_of_delivery)}</td></tr>`:``].join(``),A=`
    <div class="parties">
      <div class="party">
        <div class="k-label">${m?`Issued To`:`Bill To`}</div>
        <div class="client-name">${f(n.client_name)}</div>
        <div class="client-addr">${f(n.client_address)}</div>
        ${n.client_gstin.trim()?`<div class="client-ids"><div><b>GSTIN</b> ${f(n.client_gstin)}</div></div>`:``}
      </div>
      <div>
        <div class="k-label">${h?`Performa Details`:m?`Credit Note Details`:`Invoice Details`}</div>
        <table class="details">${k}</table>
      </div>
    </div>`,j=n.items.filter(e=>e.description.trim()||Number(e.rate)),M=x?7:6,N=j.map((e,t)=>{let[n,...r]=e.description.trim().split(`
`),i=r.join(`
`).trim();return`<tr class="item">
      <td class="ctr">${t+1}</td>
      <td><div class="desc-main">${f(n)}</div>${i?`<div class="desc-sub">${f(i)}</div>`:``}</td>
      ${x?`<td class="ctr">${l}</td>`:``}
      <td class="num">${f(p(e.qty))}</td>
      <td class="num">${o(Number(e.rate)||0)}</td>
      <td class="num">${Number(e.discount)?`${f(p(e.discount))}%`:`—`}</td>
      <td class="num">${o(c(e))}</td>
    </tr>`}).join(``),P=`
    <div class="items-wrap"><table class="items">
      <thead><tr>
        <th class="sr ctr">#</th><th>Particulars</th>${x?`<th class="ctr">HSN</th>`:``}
        <th class="num">Qty</th><th class="num">Rate (₹)</th><th class="num">Disc.</th><th class="num">Amount (₹)</th>
      </tr></thead>
      <tbody>${N}<tr class="filler">${`<td></td>`.repeat(M)}</tr></tbody>
    </table></div>`,F=(e,t)=>`<tr class="muted"><td>${e}</td><td class="v">${o(t)}</td></tr>`,I=[`<tr><td>Sub Total</td><td class="v">${o(v.subtotal)}</td></tr>`];_&&I.push(F(`CGST @ 9%`,v.cgst),F(`SGST @ 9%`,v.sgst),F(`IGST @ 18%`,v.igst)),_&&!m&&I.push(`<tr class="sub"><td>Total incl. GST</td><td class="v">${o(v.subtotal+v.cgst+v.sgst+v.igst)}</td></tr>`),I.push(F(`Transportation &amp; Other Exp.`,v.transport)),C&&I.push(`<tr class="muted"><td>Round Off</td><td class="v">${C>0?``:`−`}${o(Math.abs(C))}</td></tr>`),I.push(`<tr class="grand"><td colspan="2"><div class="grandbox"><span>${m?`Total Credit`:_?`Grand Total`:h?`Total Amount`:`Invoice Total`}</span><span>₹ ${o(S)}</span></div></td></tr>`),h?I.push(`<tr class="net"><td>Net Due Amount</td><td class="v">₹ ${o(S)}</td></tr>`):m||I.push(`<tr class="after"><td>Advance Received</td><td class="v">− ${o(w)}</td></tr>`,`<tr class="net"><td>Net Amount Due</td><td class="v">₹ ${o(T)}</td></tr>`);let L=g.bank,R=h?S:T,z=g.upi&&!m?`
          <div class="upi">
            ${e(t(g.upi,R,`${h?`Performa`:`Invoice`} ${n.invoice_no}`),24)}
            <div class="t">
              <b>Scan &amp; pay with any UPI app</b>
              ${R>0?`Amount ₹ ${o(R)} is filled in.<br>`:``}
              UPI ID: <span class="id">${f(g.upi.id)}</span>
            </div>
          </div>`:``;return`<div class="page"><div class="brandbar"></div>${D}${A}${P}${`
    <div class="summary">
      <div>
        <div class="words">
          <div class="k-label" style="margin:0">${m?`Amount Credited`:`Amount Chargeable`} (in words)</div>
          <div class="val">${f(r(w?T:S))}</div>
        </div>
        <div class="bank">
          <div class="k-label">Payment Details</div>
          <table>
            <tr><td class="k">Account Name</td><td class="v">${f(L.accountName)}</td></tr>
            <tr><td class="k">Bank</td><td class="v">${f(L.name)}</td></tr>
            <tr><td class="k">A/C No.</td><td class="v">${f(L.account)}</td></tr>
            <tr><td class="k">IFSC</td><td class="v">${f(L.ifsc)}</td></tr>
            ${L.swift?`<tr><td class="k">SWIFT</td><td class="v">${f(L.swift)}</td></tr>`:``}
            <tr><td class="k">Branch</td><td class="v">${f(L.branch)}</td></tr>
          </table>
          ${z}
        </div>
      </div>
      <table class="totals">${I.join(``)}</table>
    </div>`}${`
    <div class="bottom">
      <div class="notes">${h?``:`<div class="k-label">Terms &amp; Declaration</div><div class="decl">${m?`We declare that this credit note correctly reflects the reduction in value of the services billed and that all particulars are true and correct.`:`We declare that this invoice shows the actual price of the services described and that all particulars are true and correct.`}</div>`}</div>
      <div class="sign">
        <div class="for">For ${f(g.name)}</div>
        <div class="seal">${g.seal?`<img src="${y}/letterhead/${g.seal}" alt="" onerror="this.remove()">`:``}</div>
        <div class="line">Authorised Signatory</div>
      </div>
    </div>
    <div class="footer">
      <div class="services">${s.map(f).join(`<i>•</i>`)}</div>
      <div class="meta">This is a computer-generated ${b}.</div>
    </div>`}</div>`}function _(){let e=document.documentElement,t=document.querySelector(`.page`);if(!t)return;e.style.removeProperty(`--bfit`);let n=t.querySelector(`.items-wrap`),r=e=>!!e&&e.scrollHeight>e.clientHeight+1,i=1;for(;(r(t)||r(n))&&i>.5;)i=Math.round((i-.03)*100)/100,e.style.setProperty(`--bfit`,String(i))}var v=`https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap`,y=e=>`Performa ${h(e).replace(/^bill no /,``)}`;function b(e,t,n,r,i=!1){return`<!doctype html><html><head><meta charset="utf-8"><title>${f((i?y(e):h(e,r))||`Invoice`)}</title>
    <link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="${v}" rel="stylesheet">
    <style>${m}.page > :not(.brandbar) { zoom: var(--bfit, 1); }</style></head>
    <body class="theme-${d[e.company].theme}${t?``:` nosign`}">
      ${g(e,r,i)}
      <script>
        var fitPage = ${_.toString()};
        window.addEventListener('load', function () {
          var go = function () { fitPage(); ${n} };
          if (document.fonts && document.fonts.ready) document.fonts.ready.then(go); else go();
        });
      <\/script>
    </body></html>`}function x(e,t,n=!1){return b(e,!1,``,t,n).replace(`</head>`,`<style>
    .page::after { content: "NOT APPROVED"; position: absolute; left: 0; right: 0; top: 46%; text-align: center; transform: rotate(-30deg); font-size: 62pt; font-weight: 800; letter-spacing: 6px; color: rgba(211, 2, 2, .10); pointer-events: none; }
    html { zoom: .95; }
    @media print { body { display: none !important; } }
  </style></head>`)}function S(){let e=window.open(``,`_blank`);return e||window.alert(`Allow pop-ups for this site to preview or print the invoice.`),e}function C(e,t){e&&(e.document.open(),e.document.write(t),e.document.close(),n(e))}var w=`setTimeout(function () { window.print() }, 150)`;function T(e,t,n){C(n??S(),b(e,t,w,void 0,!0))}function E(e,t,n,r){C(r??S(),b(e,t,w,n))}export{x as a,p as c,S as d,y as f,h as i,E as l,v as n,f as o,b as r,_ as s,m as t,T as u};