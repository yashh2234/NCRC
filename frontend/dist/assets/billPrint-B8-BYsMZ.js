import{A as e,k as t,u as n}from"./api-BcfZgvko.js";import{_ as r,a as i,f as a,g as o,i as s,l as c,n as l,r as u,t as d}from"./bills-Cjo_RKBF.js";var f={title:{label:`Work title`,placeholder:`Work title, e.g. Geotechnical Investigation Report for G+12 Building`,background:`#f1f5f9`},heading:{label:`Heading`,placeholder:`Heading, e.g. Drilling in Soil`,background:`#eef2ff`},subheading:{label:`Sub-heading`,placeholder:`Sub-heading, e.g. Survey`,background:`#f8fafc`}},p=e=>(e>26?p(Math.floor((e-1)/26)):``)+String.fromCharCode(65+(e-1)%26);function m(e,t=!0){let n=0,r=0,i=0;return e.map(({kind:e=`item`})=>e===`title`?``:e===`heading`?(n+=1,r=0,t&&(i=0),p(n)):e===`subheading`?(r+=1,n?`${p(n)}.${r}`:``):(i+=1,String(i)))}function h(e,t){let n=e.map(e=>e.kind===`heading`?0:null),r=-1;return e.forEach((e,i)=>{e.kind===`heading`?r=i:r>=0&&(e.kind??`item`)===`item`&&(n[r]=Math.round(((n[r]??0)+t(e))*100)/100)}),n}function g(e,t,n){let r=[...e];return r.splice(t+n,0,...r.splice(t,1)),r}var _=e=>String(e??``).replace(/[&<>"']/g,e=>({"&":`&amp;`,"<":`&lt;`,">":`&gt;`,'"':`&quot;`,"'":`&#39;`})[e]),v=e=>{let t=Number(e);return e===``||e==null||Number.isNaN(t)?``:String(Number.isInteger(t)?t:+t.toFixed(2))},y=`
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
table.items tr.head td { background: var(--tint); color: var(--brand); font-weight: 700; font-size: 10pt; border-right: 0; }
table.items tr.subhead td { background: var(--tint-2); font-weight: 700; border-right: 0; }
table.items tr.title td { background: #fff; color: inherit; }
table.items tr.head td, table.items tr.subhead td { padding-top: 1.8mm; padding-bottom: 1.8mm; }
table.items tr.head .desc-main, table.items tr.subhead .desc-main { font-weight: 700; white-space: pre-line; }
table.items tr.subhead td.ctr { font-size: 8.8pt; padding-left: 0; padding-right: 0; white-space: nowrap; }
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
`,b=`
body.tight .rule { margin: 2.5mm 0; }
body.tight .party, body.tight .words, body.tight .bank { padding: 2.2mm 3.5mm; }
body.tight .items-wrap, body.tight .summary { margin-top: 3mm; }
body.tight table.items thead th { padding: 1.8mm 2.5mm; }
body.tight table.items td { padding: 1.2mm 2.5mm; }
body.tight table.items tr.head td, body.tight table.items tr.subhead td { padding-top: 1mm; padding-bottom: 1mm; }
body.tight table.items .desc-main, body.tight table.items .desc-sub { line-height: 1.3; }
body.tight table.items .desc-sub { margin-top: 0; }
body.tight .totals tr:not(.grand) td { padding: 1mm 2.5mm; }
body.tight .totals .grandbox { padding: 2mm 2.5mm; }
body.tight .bottom, body.tight .footer { margin-top: 2.5mm; }
body.tight .sign .seal, body.tight .sign .seal img { height: 18mm; max-height: 18mm; }
`;function x(e,t){let n=a(t?t.date:e.invoice_date).replace(/-(\d{2})(\d{2})$/,`-$2`),r=(e.invoice_no.split(`/`).pop()||e.invoice_no).trim();return[...t?[`Credit Note`,t.no.split(`/`).pop()??``,`bill no`,r]:[`bill no`,r],n?`Dt. ${n}`:``,e.client_name.split(`
`)[0].trim()].filter(Boolean).join(` `).replace(/[\\/:*?"<>|]+/g,`-`)}function S(n,f,p=!1){let g=d[n.company],y=n.company===`ncs`,b=c(n),x=window.location.origin,S=p?`performa invoice`:f?`credit note`:`invoice`,C=y&&!p,w=Math.round(b.total),T=Math.round((w-b.total)*100)/100,E=f?0:b.advance,D=w-E,O=f?[[`Credit Note No.`,f.no],[`Date`,a(f.date)],[`Against Invoice`,n.invoice_no],[`Invoice Date`,a(n.invoice_date)]].filter(([e,t],r)=>r<2||!!t||e===`Invoice Date`&&!!n.invoice_no):[[p?`Performa No.`:`Invoice No.`,n.invoice_no],[`Date`,a(n.invoice_date)]],k=`
    <div class="header">
      <div class="company">
        <img class="logo" src="${x}/letterhead/${g.logo}" alt="" onerror="this.remove()">
        <div>
          <div class="company-name">${_(g.name)}</div>
          <div class="company-line">${_(g.address)}</div>
          <div class="company-line">Ph: ${_(g.phones.join(` / `))} &nbsp;|&nbsp; ${_(g.email)}</div>
          <div class="company-line">${_(g.website)}</div>
          <div class="company-ids">
            ${g.gstin?`<span><b>GSTIN:</b> ${_(g.gstin)}</span>`:``}
            ${g.pan?`<span><b>PAN:</b> ${_(g.pan)}</span>`:``}
          </div>
        </div>
      </div>
      <div class="doc-title${p?` performa`:``}">
        <h1>${p?`PERFORMA INVOICE`:f?`CREDIT NOTE`:_(g.title)}</h1>
        ${p?``:`<div class="copy">Original for Recipient</div>`}
        <div class="docno">${O.map(([e,t])=>`<span class="k">${_(e)}</span><span class="v">${_(t)}</span>`).join(``)}</div>
      </div>
    </div>
    <hr class="rule">`,A=[];n.work_order_no.trim()&&A.push([g.orderLabel,n.work_order_no,n.work_order_date]),n.report_no.trim()&&A.push([`Report No.`,n.report_no,n.report_date]),y&&n.uid_no.trim()&&A.push([`UID No.`,n.uid_no,n.uid_date]);let j=[`<tr><td class="k">SAC Code</td><td class="v" colspan="2">${u}</td></tr>`,...A.map(([e,t,n])=>`<tr><td class="k">${_(e)}</td><td class="v">${_(t)}</td><td class="d">${n?`dt. ${_(a(n))}`:``}</td></tr>`),n.terms_of_delivery.trim()?`<tr><td class="k">Terms of Delivery</td><td class="v" colspan="2">${_(n.terms_of_delivery)}</td></tr>`:``].join(``),M=`
    <div class="parties">
      <div class="party">
        <div class="k-label">${f?`Issued To`:`Bill To`}</div>
        <div class="client-name">${_(n.client_name)}</div>
        <div class="client-addr">${_(n.client_address)}</div>
        ${n.client_gstin.trim()?`<div class="client-ids"><div><b>GSTIN</b> ${_(n.client_gstin)}</div></div>`:``}
      </div>
      <div>
        <div class="k-label">${p?`Performa Details`:f?`Credit Note Details`:`Invoice Details`}</div>
        <table class="details">${j}</table>
      </div>
    </div>`,N=n.items.filter(e=>e.description.trim()||Number(e.rate)),P=N.some(e=>e.unit?.trim()),F=6+ +!!C+ +!!P,I=m(N),L=n.group_totals?h(N,o):[],R=N.map((e,t)=>{if(e.kind&&e.kind!==`item`){let n=L[t]??null;return`<tr class="item ${e.kind===`title`?`head title`:e.kind===`heading`?`head`:`subhead`}">
      <td class="ctr">${I[t]}</td>
      <td colspan="${n===null?F-1:F-2}"><div class="desc-main">${_(e.description.trim())}</div></td>
      ${n===null?``:`<td class="num">${r(n)}</td>`}
    </tr>`}let[n,...i]=e.description.trim().split(`
`),a=i.join(`
`).trim();return`<tr class="item">
      <td class="ctr">${I[t]}</td>
      <td><div class="desc-main">${_(n)}</div>${a?`<div class="desc-sub">${_(a)}</div>`:``}</td>
      ${C?`<td class="ctr">${l}</td>`:``}
      <td class="num">${_(v(e.qty))}</td>
      ${P?`<td class="ctr">${_(e.unit??``)}</td>`:``}
      <td class="num">${r(Number(e.rate)||0)}</td>
      <td class="num">${Number(e.discount)?`${_(v(e.discount))}%`:`—`}</td>
      <td class="num">${r(o(e))}</td>
    </tr>`}).join(``),z=`
    <div class="items-wrap"><table class="items">
      <thead><tr>
        <th class="sr ctr">#</th><th>Particulars</th>${C?`<th class="ctr">HSN</th>`:``}
        <th class="num">Qty</th>${P?`<th class="ctr">Unit</th>`:``}<th class="num">Rate (₹)</th><th class="num">Disc.</th><th class="num">Amount (₹)</th>
      </tr></thead>
      <tbody>${R}<tr class="filler">${`<td></td>`.repeat(F)}</tr></tbody>
    </table></div>`,B=(e,t)=>`<tr class="muted"><td>${e}</td><td class="v">${r(t)}</td></tr>`,V=[`<tr><td>Sub Total</td><td class="v">${r(b.subtotal)}</td></tr>`];y&&V.push(B(`CGST @ 9%`,b.cgst),B(`SGST @ 9%`,b.sgst),B(`IGST @ 18%`,b.igst)),y&&!f&&V.push(`<tr class="sub"><td>Total incl. GST</td><td class="v">${r(b.subtotal+b.cgst+b.sgst+b.igst)}</td></tr>`),V.push(B(`Transportation &amp; Other Exp.`,b.transport)),T&&V.push(`<tr class="muted"><td>Round Off</td><td class="v">${T>0?``:`−`}${r(Math.abs(T))}</td></tr>`),V.push(`<tr class="grand"><td colspan="2"><div class="grandbox"><span>${f?`Total Credit`:y?`Grand Total`:p?`Total Amount`:`Invoice Total`}</span><span>₹ ${r(w)}</span></div></td></tr>`),p?V.push(`<tr class="net"><td>Net Due Amount</td><td class="v">₹ ${r(w)}</td></tr>`):f||V.push(`<tr class="after"><td>Advance Received</td><td class="v">− ${r(E)}</td></tr>`,`<tr class="net"><td>Net Amount Due</td><td class="v">₹ ${r(D)}</td></tr>`);let H=g.bank,U=p?w:D,W=g.upi&&!f?`
          <div class="upi">
            ${t(e(g.upi,U,`${p?`Performa`:`Invoice`} ${n.invoice_no}`),24)}
            <div class="t">
              <b>Scan &amp; pay with any UPI app</b>
              ${U>0?`Amount ₹ ${r(U)} is filled in.<br>`:``}
              UPI ID: <span class="id">${_(g.upi.id)}</span>
            </div>
          </div>`:``;return`<div class="page"><div class="brandbar"></div>${k}${M}${z}${`
    <div class="summary">
      <div>
        <div class="words">
          <div class="k-label" style="margin:0">${f?`Amount Credited`:`Amount Chargeable`} (in words)</div>
          <div class="val">${_(i(E?D:w))}</div>
        </div>
        <div class="bank">
          <div class="k-label">Payment Details</div>
          <table>
            <tr><td class="k">Account Name</td><td class="v">${_(H.accountName)}</td></tr>
            <tr><td class="k">Bank</td><td class="v">${_(H.name)}</td></tr>
            <tr><td class="k">A/C No.</td><td class="v">${_(H.account)}</td></tr>
            <tr><td class="k">IFSC</td><td class="v">${_(H.ifsc)}</td></tr>
            ${H.swift?`<tr><td class="k">SWIFT</td><td class="v">${_(H.swift)}</td></tr>`:``}
            <tr><td class="k">Branch</td><td class="v">${_(H.branch)}</td></tr>
          </table>
          ${W}
        </div>
      </div>
      <table class="totals">${V.join(``)}</table>
    </div>`}${`
    <div class="bottom">
      <div class="notes">${p?``:`<div class="k-label">Terms &amp; Declaration</div><div class="decl">${f?`We declare that this credit note correctly reflects the reduction in value of the services billed and that all particulars are true and correct.`:`We declare that this invoice shows the actual price of the services described and that all particulars are true and correct.`}</div>`}</div>
      <div class="sign">
        <div class="for">For ${_(g.name)}</div>
        <div class="seal">${g.seal?`<img src="${x}/letterhead/${g.seal}" alt="" onerror="this.remove()">`:``}</div>
        <div class="line">Authorised Signatory</div>
      </div>
    </div>
    <div class="footer">
      <div class="services">${s.map(_).join(`<i>•</i>`)}</div>
      <div class="meta">This is a computer-generated ${S}.</div>
    </div>`}</div>`}function C(){let e=document.documentElement,t=document.querySelector(`.page`);if(!t)return;e.style.removeProperty(`--bfit`);let n=t.querySelector(`.items-wrap`),r=e=>!!e&&e.scrollHeight>e.clientHeight+1;document.body.classList.remove(`tight`),(r(t)||r(n))&&document.body.classList.add(`tight`);let i=1;for(;(r(t)||r(n))&&i>.5;)i=Math.round((i-.03)*100)/100,e.style.setProperty(`--bfit`,String(i))}var w=`https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap`,T=e=>`Performa ${x(e).replace(/^bill no /,``)}`;function E(e,t,n,r,i=!1){return`<!doctype html><html><head><meta charset="utf-8"><title>${_((i?T(e):x(e,r))||`Invoice`)}</title>
    <link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="${w}" rel="stylesheet">
    <style>${y}${b}.page > :not(.brandbar) { zoom: var(--bfit, 1); }</style></head>
    <body class="theme-${d[e.company].theme}${t?``:` nosign`}">
      ${S(e,r,i)}
      <script>
        var fitPage = ${C.toString()};
        window.addEventListener('load', function () {
          var go = function () { fitPage(); ${n} };
          if (document.fonts && document.fonts.ready) document.fonts.ready.then(go); else go();
        });
      <\/script>
    </body></html>`}function D(e,t,n=!1){return E(e,!1,``,t,n).replace(`</head>`,`<style>
    .page::after { content: "NOT APPROVED"; position: absolute; left: 0; right: 0; top: 46%; text-align: center; transform: rotate(-30deg); font-size: 62pt; font-weight: 800; letter-spacing: 6px; color: rgba(211, 2, 2, .10); pointer-events: none; }
    html { zoom: .95; }
    @media print { body { display: none !important; } }
  </style></head>`)}function O(){let e=window.open(``,`_blank`);return e||window.alert(`Allow pop-ups for this site to preview or print the invoice.`),e}function k(e,t){e&&(e.document.open(),e.document.write(t),e.document.close(),n(e))}var A=`setTimeout(function () { window.print() }, 150)`;function j(e,t,n){k(n??O(),E(e,t,A,void 0,!0))}function M(e,t,n,r){k(r??O(),E(e,t,A,n))}export{D as a,v as c,O as d,T as f,g,m as h,x as i,M as l,h as m,w as n,_ as o,f as p,E as r,C as s,y as t,j as u};