import{r as e}from"./rolldown-runtime-QTnfLwEv.js";import{s as t,t as n}from"./jsx-runtime-DSkn_uSy.js";import{u as r}from"./api-BVZ7zF4p.js";import{t as i}from"./message-square-DI87vH1H.js";import{t as a}from"./time-ibqs63rV.js";import{i as o,t as s}from"./bills-CDVS0PYW.js";import{Ot as c,St as l,_t as u,ht as d,it as f,kt as p,lr as m,lt as h,mt as g,ot as _,ut as v,w as y}from"./index-DwF-Oc9Q.js";var b=e=>String(e??``).replace(/[&<>"']/g,e=>({"&":`&amp;`,"<":`&lt;`,">":`&gt;`,'"':`&quot;`,"'":`&#39;`})[e]),x=(e,t)=>`<span class="cb${e?` on`:``}">${e?`✓`:``}</span>${b(t)}`,S=e=>`<span class="cbs">${e.map(([e,t])=>`<span>${x(e,t)}</span>`).join(``)}</span>`,C=(e,t)=>b([e,t].map(e=>(e??``).trim()).filter(Boolean).join(` · `)),w=(e,t)=>e.trim()||t.trim()?[e,t].map(e=>e.trim()?`${b(e.trim())}°C`:`–`).join(` / `):``,T=(e,t=10)=>e.trim()?`<u>${b(e)}</u>`:`<span class="ln" style="width:${t}mm"></span>`,E=`
@page{size:A4;margin:0}
*{box-sizing:border-box}
html,body{margin:0;padding:0}
:root{--brand:#092765;--accent:#D30202;--tint:#F1F4F8;--tint-2:#F8FAFC;--line:#D5DCE4;--line-2:#E7EBF0;--muted:#6A7889;--text2:#3F4B5A}
body{font-family:"Inter","Segoe UI",Roboto,Arial,sans-serif;font-size:7.9pt;line-height:1.35;color:#14213D;-webkit-print-color-adjust:exact;print-color-adjust:exact;-webkit-text-size-adjust:100%;text-size-adjust:100%}
.toolbar{position:sticky;top:0;z-index:5;display:flex;gap:10px;align-items:center;justify-content:center;padding:10px;background:#1e293b;color:#fff;font:14px system-ui,sans-serif}
.toolbar button{font:600 14px system-ui,sans-serif;padding:8px 18px;border-radius:6px;border:0;background:#2563eb;color:#fff;cursor:pointer}
.toolbar span{opacity:.8}
.sheet{position:relative;width:210mm;height:297mm;padding:11mm 12mm 7mm;background:#fff;break-after:page;page-break-after:always;overflow:hidden;display:flex;flex-direction:column}
/* The page's text: whatever room is left above the footer (made smaller to fit, never under the footer) */
.body{position:relative;flex:1 1 auto;min-height:0;overflow:hidden;z-index:1}
.sheet:last-child{break-after:auto;page-break-after:auto}
/* As on the quotations: brand bar with the red line under it */
.brandbar{position:absolute;top:0;left:0;right:0;height:4.5mm;background:var(--brand)}
.brandbar::after{content:"";position:absolute;left:0;right:0;bottom:-1.2mm;height:1.2mm;background:var(--accent)}
.header{display:flex;justify-content:space-between;align-items:flex-start;gap:6mm;padding-top:2mm}
.company{flex:1;display:flex;gap:3.5mm;align-items:flex-start;min-width:0}
.company>div{min-width:0}
.logo{width:23mm;height:17mm;object-fit:contain;object-position:left top;flex:none}
.company-name{font-size:11pt;font-weight:700;color:var(--brand);margin:0 0 .8mm;line-height:1.2;white-space:nowrap}
.company-line{color:var(--text2);font-size:7.4pt;line-height:1.35}
.doc-title{text-align:right;flex:0 0 auto;max-width:68mm}
.doc-title h1{margin:0;padding-bottom:1.2mm;border-bottom:2.5px solid var(--accent);display:inline-block;white-space:nowrap;font-size:14pt;font-weight:800;letter-spacing:1px;color:var(--brand);line-height:1.1}
.doc-title .sub{margin-top:2mm;font-size:8pt;line-height:1.35;color:var(--muted)}
.doc-title .sub b{color:#14213D;font-size:9pt}
.rule{border:0;border-top:1px solid var(--line);margin:3.5mm 0 4mm}
table{width:100%;border-collapse:collapse;table-layout:fixed}
td,th{border:1px solid var(--line);padding:.9mm 1.5mm;vertical-align:middle;word-wrap:break-word}
th{background:var(--brand);color:#fff;font-weight:600;text-align:center;font-size:7pt;text-transform:uppercase;letter-spacing:.5px;border-color:var(--brand)}
td.k{background:var(--tint);color:var(--muted);font-weight:600}
.info td{height:6.4mm}
.info td:not(.k){font-weight:600}
.sec{margin-top:5mm}
/* Section title: tinted, red stripe on the left (as the quotation's subject line) */
.bar{display:flex;align-items:baseline;gap:2.5mm;background:var(--tint);border-left:3px solid var(--accent);padding:1.5mm 3mm;margin-bottom:2mm;color:var(--brand);font-weight:700;font-size:8.6pt;text-transform:uppercase;letter-spacing:1px}
.bar .no{color:var(--accent)}
.bar em{margin-left:auto;font-weight:400;font-style:italic;font-size:7.2pt;color:var(--muted);text-transform:none;letter-spacing:0}
.c{text-align:center}
.r{text-align:right}
.nw{white-space:nowrap}
.b{font-weight:700}
.cb{display:inline-block;width:2.6mm;height:2.6mm;border:.8px solid #64748b;border-radius:.4mm;margin-right:.8mm;vertical-align:-.3mm;font-size:6.4pt;line-height:2.4mm;text-align:center;color:#fff;font-weight:900;background:#fff}
.cb.on{background:var(--brand);border-color:var(--brand)}
.cbs{display:inline-flex;flex-wrap:wrap;gap:.6mm 2.2mm;color:var(--text2)}
.cbs.col{flex-direction:column;gap:0;line-height:1.2}
.ln{display:inline-block;border-bottom:.8px solid #334155;height:3mm;vertical-align:-.6mm}
u{text-decoration:none;border-bottom:.8px solid #334155;font-weight:600}
.w td{height:7.4mm}
.mm td{height:5mm}
tr.tot td{background:var(--tint);font-weight:700;color:var(--brand)}
.two{display:grid;grid-template-columns:1fr 1fr;gap:4mm}
.ph{display:grid;grid-template-columns:1fr 1fr;border:1px solid var(--line);border-top:0}
.ph>div{border-top:1px solid var(--line)}
.ph>div:nth-child(odd){border-right:1px solid var(--line)}
.pbox{height:57mm;display:flex;align-items:center;justify-content:center;color:#94a3b8;font-style:italic;background:#fff}
.pbox img{max-width:100%;max-height:57mm;object-fit:contain;display:block}
/* Up to 4 photos have the page to themselves */
.ph.big .pbox{height:92mm}
.ph.big .pbox img{max-height:92mm}
.cap{border-top:1px solid var(--line);padding:1mm 1.6mm;font-size:7.6pt;color:var(--text2);background:var(--tint-2)}
.sig{margin-top:4mm}
.sig td{height:8mm;vertical-align:top}
/* Footer as on the quotations: light box, services in brand colour, page number */
.ft{position:relative;z-index:1;flex:none;margin-top:3mm;padding:2.2mm 4mm;border-radius:2mm;background:var(--tint);display:grid;gap:.8mm;font-size:7.4pt;color:#5B6878}
.ft .services{color:var(--brand);font-weight:600;text-align:center;letter-spacing:.3px}
.ft .services i{color:var(--accent);font-style:normal;padding:0 1.5mm}
.ft .meta{display:flex;justify-content:space-between}
.in{width:100%;transform-origin:0 0}
/* The N mark, faint, in the middle of every page */
.wm{position:absolute;left:50%;top:53%;width:115mm;transform:translate(-50%,-50%);opacity:.05;pointer-events:none;z-index:2}
.draft{position:absolute;top:42%;left:0;right:0;text-align:center;font:800 90pt Arial,sans-serif;color:rgba(211,2,2,.08);transform:rotate(-30deg);pointer-events:none;z-index:3}
@media print{.toolbar{display:none}}
@media screen{body{background:#e5e7eb}.sheet{margin:16px auto;box-shadow:0 2px 12px rgba(0,0,0,.18)}}
`,D=s.ncs;function O(e,t){return`<div class="header"><div class="company"><img class="logo" src="${t(D.logo)}" alt="" onerror="this.remove()"><div>
<div class="company-name">${b(D.name)}</div><div class="company-line">${b(D.address)}</div>
<div class="company-line">Ph: ${b(D.phones.join(` / `))} &nbsp;|&nbsp; ${b(D.email)} &nbsp;|&nbsp; ${b(D.website)}</div></div></div>
<div class="doc-title"><h1>DAILY PROGRESS REPORT</h1><div class="sub">Project Management Consultancy${e.short_name?`<br><b>${b(e.short_name)}</b>`:``}</div></div></div><hr class="rule">`}var k=``,A=e=>`<div class="ft"><div class="services">${o.map(b).join(`<i>•</i>`)}</div><div class="meta"><span>${b(k)}</span><span>Daily Progress Report</span><span>Page ${e} of 2</span></div></div>`,j=(e,t,n=``)=>`<div class="bar"><span class="no">${String(e).padStart(2,`0`)}</span><span>${b(t)}</span>${n?`<em>${b(n)}</em>`:``}</div>`;function M(e){let{project:t,data:n}=e,r=n.day_no?Number(n.day_no):h(t.start_date,e.report_date),[i,a,o]=(v(e.report_date).match(/^(\d{2})\/(\d{2})\/(\d{4})$/)??[]).slice(1),s=`<table class="info"><colgroup><col style="width:13%"><col style="width:19%"><col style="width:9%"><col style="width:22%"><col style="width:13%"><col style="width:24%"></colgroup>
<tr><td class="k">Project</td><td colspan="5">${b(t.project)}</td></tr>
<tr><td class="k">Client</td><td colspan="2">${b(t.client_name)}</td><td class="k">PMC</td><td colspan="2">${b(t.pmc_name)}</td></tr>
<tr><td class="k">Contractor</td><td colspan="5">${b(n.contractor)}</td></tr>
<tr><td class="k">Report No.</td><td>${b(e.report_no||`DPR / ______`)}</td><td class="k">Date</td><td>${i?`${i} / ${a} / ${o}`:`____ / ____ / 20____`}</td><td class="k">Day No.</td><td>${r===null?`______`:`<b>${r}</b>`} <span style="color:#64748b">(from Commencement)</span></td></tr>
<tr><td class="k">Site Work Started</td><td>${b(n.work_start)}</td><td class="k">Site Work Ended</td><td>${b(n.work_end)}</td><td class="k">Working Hours</td><td>${b(p(n.work_start,n.work_end))}</td></tr>
<tr><td class="k">Weather</td><td colspan="5">${S(f.map(e=>[n.weather.includes(e),e]))}</td></tr>
<tr><td class="k">Temp (Min / Max)</td><td>${w(n.temp_min,n.temp_max)}</td><td colspan="4" style="font-weight:400"><span style="color:var(--muted);font-weight:600">Site Impact / Remarks:</span> <b>${b(n.weather_remarks)}</b></td></tr>
<tr><td class="k">Safety Observation</td><td colspan="2">${b(n.safety)}</td><td class="k">Incident Log</td><td colspan="2">${b(n.incident)}</td></tr></table>`,l=n.team.map(e=>`<tr><td class="b">${b(e.position)}</td><td>${b(e.name)}</td><td>${e.position===`Senior Project Manager`?S([[e.status===`visited`,`Visited today`],[e.status===`no_visit`,`No visit`]]):S([[e.status===`present`,`Present`],[e.status===`absent`,`Absent`],[e.status===`leave`,`Leave`]])}</td><td class="c">${b(e.in)}</td><td class="c">${b(e.out)}</td><td>${b(e.remarks)}</td></tr>`).join(``),m=n.work.filter(e=>!d(e)),_=(m.length?m:[g()]).map((e,t)=>`<tr><td>${t+1}</td><td>${b(e.package)}</td><td>${b(e.activity)}</td><td>${b(e.location)}</td><td class="c nw">${b(e.qty)}</td><td class="c">${C(e.unit,e.spec)}</td><td>${S([[e.status===`on_time`,`On time`],[e.status===`delayed`,`Delayed`]]).replace(`cbs`,`cbs col`)}</td></tr>`).join(``),y=n.man_cols,x=n.manpower.map(e=>`<tr><td>${b(e.cat)}</td>${y.map((t,n)=>`<td class="c">${b(e.n[n]??``)}</td>`).join(``)}<td class="c b">${c(e.n)}</td></tr>`).join(``),T=`<tr class="tot"><td class="b">TOTAL</td>${y.map((e,t)=>`<td class="c b">${c(n.manpower.map(e=>e.n[t]??``))}</td>`).join(``)}<td class="c b">${c(n.manpower.flatMap(e=>e.n))}</td></tr>`,E=u,D=50/Math.max(1,y.length),k=`<table class="mm"><colgroup><col style="width:36%">${y.map(()=>`<col style="width:${D}%">`).join(``)}<col style="width:14%"></colgroup>
<tr><th>Category</th>${y.map(e=>`<th>${b(E(e))}</th>`).join(``)}<th>Total</th></tr>${x}${T}</table>`,M=n.machinery.map(e=>`<tr><td>${b(e.name)}</td><td class="c">${b(e.nos)}</td><td class="c">${b(e.hours)}</td></tr>`).join(``),P=`<tr class="tot"><td class="b">TOTAL</td><td class="c b">${c(n.machinery.map(e=>e.nos))}</td><td class="c b">${c(n.machinery.map(e=>e.hours))}</td></tr>`,F=n.materials.some(e=>(e.remarks??``).trim()),I=n.materials.map(e=>`<tr><td>${b(e.material)}</td><td>${b(e.challan)}</td><td class="c nw">${b(e.qty)}</td><td class="c">${C(e.unit,e.spec)}</td><td>${S([[e.by===`client`,`Client`],[e.by===`contractor`,`Contractor`]])}</td><td>${S([[e.cond===`ok`,`OK`],[e.cond===`rejected`,`Rejected`]])}</td>${F?`<td>${b(e.remarks)}</td>`:``}</tr>`).join(``);return`<div class="body"><div class="in">${O(t,N)}
${s}
<div class="sec">${j(1,`PMC Team Attendance`)}
<table><colgroup><col style="width:16%"><col style="width:20%"><col style="width:29%"><col style="width:7%"><col style="width:7%"><col style="width:21%"></colgroup>
<tr><th>Position</th><th>Name</th><th>Attendance</th><th>In</th><th>Out</th><th>Substitute / Remarks</th></tr>${l}</table></div>
<div class="sec">${j(2,`Work Done Today`)}
<table class="w"><colgroup><col style="width:3.5%"><col style="width:25%"><col style="width:29%"><col style="width:13%"><col style="width:8.5%"><col style="width:8.5%"><col style="width:12.5%"></colgroup>
<tr><th>#</th><th>Work Package</th><th>Activity Done Today</th><th>Location / Grid</th><th>Qty</th><th>Unit</th><th>Status</th></tr>${_}</table></div>
<div class="sec">${j(3,`Manpower & Machinery on Site`)}
${n.machinery_on?`<div class="two">${k}
<table class="mm"><colgroup><col style="width:56%"><col style="width:22%"><col style="width:22%"></colgroup><tr><th>Machinery</th><th>Nos.</th><th>Hours</th></tr>${M}${P}</table></div>`:k}</div>
<div class="sec">${j(4,`Materials Received Today`)}
<table class="mm"><colgroup>${(F?[16,12,8.5,8.5,19.5,15,20.5]:[24,15,9.5,9.5,22,19.5]).map(e=>`<col style="width:${e}%">`).join(``)}</colgroup>
<tr><th>Material</th><th>Challan No.</th><th>Qty</th><th>Unit</th><th>Supplied by</th><th>Condition</th>${F?`<th>Remarks</th>`:``}</tr>${I}</table></div></div></div>
${A(1)}`}var N=e=>e,P=`(function(){function fit(){document.querySelectorAll('.sheet .body').forEach(function(box){var el=box.querySelector('.in');if(!el)return;el.style.transform='';el.style.width='';
var room=box.clientHeight,h=el.scrollHeight;if(h>room){var s=Math.max(.55,room/h);el.style.width=(100/s)+'%';el.style.transform='scale('+s+')';var h2=el.scrollHeight*s;if(h2>room){s=s*room/h2;el.style.width=(100/s)+'%';el.style.transform='scale('+s+')'}}})}
fit();window.addEventListener('load',fit);window.addEventListener('beforeprint',fit);window.addEventListener('afterprint',fit);if(window.matchMedia)window.matchMedia('print').addListener(fit);if(document.fonts&&document.fonts.ready)document.fonts.ready.then(fit);document.querySelectorAll('img').forEach(function(i){i.addEventListener('load',fit)})})()`;function F(e,t){let{project:n,data:r}=e,i=r.photos.slice(0,4).map((e,n)=>{let r=e.file?t.get(e.file):``;return`<div><div class="pbox">${r?`<img src="${r}" alt="">`:`Photo ${n+1}`}</div><div class="cap">Photo ${n+1}:&nbsp; Location ${T(e.location,18)}&nbsp;&nbsp; Activity ${T(e.activity,26)}</div></div>`}).join(``),a=r.photos.slice(4).filter(e=>e.file&&t.get(e.file)),o=a.length?`<div class="ph" style="border-top:1px solid var(--line);margin-top:4mm">${a.map((e,n)=>`<div><div class="pbox"><img src="${t.get(e.file)}" alt=""></div><div class="cap">Photo ${n+5}:&nbsp; Location ${T(e.location,18)}&nbsp;&nbsp; Activity ${T(e.activity,26)}</div></div>`).join(``)}</div>`:``;return`<div class="body"><div class="in">${O(n,N)}
<div class="sec" style="margin-top:0">${j(5,`Site Photographs`)}<div class="ph${a.length?``:` big`}">${i}</div>${o}</div>
<table class="sig" style="width:50%;margin:6mm auto 0"><tr><th>Prepared by – Site Engineer</th></tr>
<tr><td>Name: <b>${b(e.prepared_by)}</b></td></tr>
<tr><td>Date: <b>${b((e=>e?v(e.slice(0,10)):``)(e.prepared_at))}</b></td></tr></table></div></div>
${A(2)}`}async function I(e,t){let n=new Map;return await Promise.all(e.photos.filter(e=>e.file).map(async e=>{try{n.set(e.file,await _(await l(e.file,t)))}catch{}})),n}function L(e,t){let n=window.location.origin;N=e=>`${n}/letterhead/${e}`,k=e.report_no;let r=`<div class="brandbar"></div><img class="wm" src="${N(`ncs-mark.png`)}" alt="">${e.status===`approved`?``:`<div class="draft">DRAFT</div>`}`;return`<!doctype html><html><head><meta charset="utf-8"><title>${b([`DPR`,e.report_no.replace(/^DPR\/?/,``),v(e.report_date)].filter(Boolean).join(` `))}</title><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="${y}" rel="stylesheet"><style>${E}</style></head><body>
<div class="toolbar"><button type="button" onclick="window.print()">Print / Save as PDF</button><span>Choose “Save as PDF” as the printer to get a PDF. Paper: A4, margins: none, background graphics on.</span></div>
<div class="sheet">${r}${M(e)}</div>
<div class="sheet">${r}${F(e,t)}</div>
<script>${P}<\/script>
</body></html>`}async function R(e,t,n){let i=n??window.open(``,`_blank`);if(!i){window.alert(`Allow pop-ups for this site to print the report.`);return}i.document.open(),i.document.write(`<p style="font:16px system-ui;padding:24px">Preparing the report…</p>`),i.document.close();let a=await I(e.data,t);i.document.open(),i.document.write(L(e,a)),i.document.close(),r(i),i.focus()}var z=e(t(),1),B=n();function V({comments:e,onSend:t,intro:n,clientView:r=!1}){let[o,s]=(0,z.useState)(``),[c,l]=(0,z.useState)(!1),u=async()=>{let e=o.trim();if(e){l(!0);try{await t(e),s(``)}catch(e){window.alert(e.message||`Could not send the comment`)}finally{l(!1)}}};return(0,B.jsxs)(`div`,{className:`pmc-comments`,style:{background:`#fff`,border:`1px solid rgba(0,0,0,0.09)`,borderRadius:8,padding:16,marginBottom:16},children:[(0,B.jsxs)(`h3`,{style:{margin:`0 0 4px`,fontSize:`0.98rem`,color:`#0b2a63`,display:`flex`,alignItems:`center`,gap:6},children:[(0,B.jsx)(i,{size:17}),` Comments`,e.length?` (${e.length})`:``]}),(0,B.jsx)(`p`,{style:{margin:`0 0 12px`,fontSize:`0.8rem`,color:`#64748b`},children:n}),e.length===0?(0,B.jsx)(`p`,{style:{fontSize:`0.86rem`,color:`#94a3b8`,margin:`0 0 12px`},children:`No comments yet.`}):(0,B.jsx)(`div`,{style:{display:`grid`,gap:8,marginBottom:12},children:e.map(e=>(0,B.jsxs)(`div`,{style:{justifySelf:(r?e.client:!e.client)?`end`:`start`,maxWidth:`85%`,padding:`8px 12px`,borderRadius:12,background:e.client?`#eef2fb`:`#f0fdf4`,border:`1px solid ${e.client?`#c7d2fe`:`#bbf7d0`}`},children:[(0,B.jsxs)(`div`,{style:{fontSize:`0.74rem`,color:`#64748b`,marginBottom:2},children:[(0,B.jsx)(`b`,{style:{color:`#334155`},children:e.name||(e.client?`Client`:`Namotech`)}),e.client?` · Client`:` · Namotech`,e.created_at?` · ${a(new Date(e.created_at))}`:``]}),(0,B.jsx)(`div`,{style:{whiteSpace:`pre-wrap`,fontSize:`0.9rem`,color:`#0f172a`,overflowWrap:`anywhere`},children:e.body})]},e.id))}),(0,B.jsxs)(`div`,{style:{display:`flex`,gap:8,alignItems:`flex-end`},children:[(0,B.jsx)(`textarea`,{className:`input`,rows:2,maxLength:2e3,value:o,placeholder:r?`Write a comment or question to the team`:`Write a reply to the client`,onChange:e=>s(e.target.value),style:{flex:1,minWidth:0,resize:`vertical`}}),(0,B.jsxs)(`button`,{type:`button`,className:`btn btn-primary`,disabled:c||!o.trim(),onClick:()=>void u(),children:[(0,B.jsx)(m,{size:15}),` `,c?`Sending…`:`Send`]})]})]})}export{L as i,R as n,I as r,V as t};