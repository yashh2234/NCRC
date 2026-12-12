import{a as e,u as t}from"./api-CoBqk8yE.js";import{n,t as r}from"./fonts-B_nj3RrS.js";var i=[`contractor`,`department`,`structure`],a=(e,t)=>!(e.hidden??[]).includes(t),o=[{kind:`vetting`,label:`Vetting letter`,hint:`To a college for vetting structural designs and drawings (projects, enclosures)`},{kind:`standard`,label:`Standard letter`,hint:`Any letter on the letterhead: To, Subject, Reference, body, Authorized Signatory`}],s=[{name:`Mr. Omendra Gupta`,designation:`Partner`,mobile:`8824311122`},{name:`Mr. Saksham Gupta`,designation:`Partner`,mobile:``}],c=[`The Principal`,`Engineering College Bharatpur (formerly Government Engineering College, Bharatpur)`,`Village Shyorana, NH-11, Bharatpur, Rajasthan – 321303`].join(`
`),l=`Head of Department / Professor-in-Charge (Consultancy), Department of Civil Engineering`,u=[{text:`Structural design calculations / design basis report – 1 set`,on:!0},{text:`Structural drawings (GA, foundation, column, beam, slab details) – sheets`,on:!0},{text:`Architectural drawings`,on:!0},{text:`Soil investigation report (SBC)`,on:!1},{text:`Soft copy of analysis model (STAAD / ETABS) – on request`,on:!1}],d=[{text:`Design calculations and drawings of each project as per the list above, in separate folders`,on:!0},{text:`Soil investigation report(s), where applicable`,on:!0},{text:`Soft copy of analysis model(s) – on request`,on:!0}],f=()=>({name:``,contractor:``,department:``,structure:``});function p(){return{kind:`vetting`,reference:``,salutation:``,body:``,ref_no:``,letter_date:new Date().toISOString().slice(0,10),to_address:c,kind_attn:l,subject:``,projects:[f()],enclosures:u.map(e=>({...e})),signatory_name:`Mr. Omendra Gupta`,signatory_designation:`Partner`,signatory_mobile:`8824311122`,show_mobile:!0}}function m(){return{...p(),kind:`standard`,to_address:``,kind_attn:``,salutation:`Respected Sir,`,projects:[],enclosures:[],signatory_name:``,signatory_designation:``,signatory_mobile:``}}var h=e=>e.projects.filter(e=>e.name.trim()||e.contractor.trim()||e.department.trim()||e.structure.trim());function g(e){let t=h(e);if(t.length>1)return`Request for Vetting of Structural Design and Drawings of ${t.length} Projects (details below)`;let n=t[0]?.name.trim();return`Request for Vetting of Structural Design and Drawings${n?` – ${n}`:``}`}var _=e=>e.subject?.trim()||g(e),v=e=>{let t=(e||``).match(/^(\d{4})-(\d{2})-(\d{2})/);return t?`${t[3]}/${t[2]}/${t[1]}`:e||``},y={list:()=>e(`/vetting-letters`).then(e=>e.data),get:t=>e(`/vetting-letters/${t}`).then(e=>e.data),create:t=>e(`/vetting-letters`,{method:`POST`,body:JSON.stringify(t)}).then(e=>e.data),update:(t,n)=>e(`/vetting-letters/${t}`,{method:`PUT`,body:JSON.stringify(n)}).then(e=>e.data),remove:t=>e(`/vetting-letters/${t}`,{method:`DELETE`}),nextNumber:()=>e(`/vetting-letters/next-number`).then(e=>e.data)},b=e=>String(e??``).replace(/[&<>"']/g,e=>({"&":`&amp;`,"<":`&lt;`,">":`&gt;`,'"':`&quot;`,"'":`&#39;`})[e]),x=e=>e.split(`
`).map(e=>e.trim()).filter(Boolean).map(b).join(`<br>`),S=46,C=40,w=`
@page{size:A4;margin:0}
*{box-sizing:border-box}
html,body{margin:0;padding:0}
body{font-family:${r};font-size:10.5pt;line-height:1.35;color:#000;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.toolbar{position:sticky;top:0;z-index:5;display:flex;gap:10px;align-items:center;justify-content:center;padding:10px;background:#1e293b;color:#fff;font:14px system-ui,sans-serif}
.toolbar button{font:600 14px system-ui,sans-serif;padding:8px 18px;border-radius:6px;border:0;background:#2563eb;color:#fff;cursor:pointer}
.toolbar span{opacity:.8}
.lh{width:100%;border-collapse:collapse}.lh>*>tr>td{padding:0}
.lh-hdr{height:${S}mm;vertical-align:top}.lh-hdr img,.lh-ftr img{display:block;width:100%}
.lh-sp{height:${C}mm}
.wm{position:absolute;left:27%;top:30%;width:46%;z-index:0;pointer-events:none}
.letter{position:relative;z-index:1;padding:0 20mm}
p{margin:0 0 9pt}
.ref{display:flex;justify-content:space-between;font-weight:bold;margin-bottom:12pt}
.to{margin-bottom:9pt}
.attn,.sub{margin-bottom:9pt}
.sub{font-weight:bold}
.sub span,.attn span{font-weight:bold}
.date{margin-bottom:12pt}
.para{text-align:justify}
.details{width:100%;border-collapse:collapse;margin:2pt 0 10pt}
.details td{padding:2pt 4pt;vertical-align:top}
.details td:first-child{width:38%;font-weight:bold;padding-left:0}.details td:nth-child(2){width:3%}
.grid{width:100%;border-collapse:collapse;margin:2pt 0 10pt;font-size:11pt;line-height:1.25}
.grid th,.grid td{border:1px solid #000;padding:3pt 5pt;vertical-align:top;text-align:left}
.grid th{font-weight:bold;text-align:center;background:#f1f1f1}
.grid td:first-child{text-align:center;width:8%}
.grid tr{break-inside:avoid;page-break-inside:avoid}
.plist{margin:2pt 0 10pt;padding-left:8mm}.plist li{margin:0 0 4pt;padding-left:2mm}
.sign{margin-top:12pt;break-inside:avoid;page-break-inside:avoid}
.sign p{margin:0 0 3pt}
.sign .seal{height:20mm;margin:1mm 0 2pt}.sign .seal img{height:20mm;width:auto;display:block}
.encl{margin-top:12pt;break-inside:avoid;page-break-inside:avoid}
.encl p{margin:0 0 3pt}
.encl .item{padding-left:6mm;text-indent:-6mm;margin-left:6mm}
/* Always one A4 page: the letter is shrunk to fit between the header and the footer (fitOnePage) */
.lh-page{width:210mm;height:297mm;overflow:hidden;position:relative;background:#fff}
.lh-ftr{position:absolute;left:0;right:0;bottom:0}
@media print{.toolbar{display:none}.lh-page{height:296mm}}
@media screen{body{background:#e5e7eb}.lh-page{margin:16px auto;box-shadow:0 2px 12px rgba(0,0,0,.18)}
.lh-sp{display:none}}
`,T=`(function(){
var mm=96/25.4,room=(296-${S}-${C})*mm;
function fit(){var l=document.querySelector('.letter');if(!l)return;l.style.zoom='1';
var h=l.getBoundingClientRect().height;if(h>room)l.style.zoom=String(Math.max(.5,room/h));}
fit();window.addEventListener('load',fit);window.addEventListener('beforeprint',fit);
document.querySelectorAll('img').forEach(function(i){i.addEventListener('load',fit)});
})()`;function E(e){let t=h(e);if(t.length<=1){let e=t[0]??{name:``,contractor:``,department:``,structure:``},n=(e,t)=>`<tr><td>${e}</td><td>:</td><td>${b(t)||`–`}</td></tr>`;return`<p>With reference to the above cited subject, we are submitting the following structural design and drawings for vetting by your esteemed institution. The project details are as under:</p>
<table class="details">
${n(`Name of Work / Project`,e.name)}
${a(e,`contractor`)?n(`Name of Contractor`,e.contractor||`Not applicable`):``}
${a(e,`department`)?n(`Name of Department / Client`,e.department):``}
${a(e,`structure`)?n(`Type of Structure`,e.structure):``}
</table>
<p>We request you to kindly examine the enclosed documents and issue the vetting certificate at the earliest. Kindly also intimate the vetting charges, payment procedure and expected timeline. Our structural engineer will be available for any clarification required.</p>`}let n=[[`contractor`,`Name of Contractor (if any)`,e=>b(e.contractor)||`N.A.`],[`department`,`Name of Department`,e=>b(e.department)],[`structure`,`Type of Structure / Built-up Area`,e=>b(e.structure)]].filter(([e])=>t.some(t=>a(t,e)&&t[e].trim())),r=`<p>With reference to the above cited subject, we are submitting the structural design and drawings of the following projects for vetting by your esteemed institution:</p>`,i=`<p>We request you to kindly examine the enclosed documents and issue separate vetting certificates for each project at the earliest. Kindly intimate the vetting charges, payment procedure and expected timeline.</p>
<p>All projects shall be billed and paid separately.</p>`;if(!n.length)return`${r}
<ol class="plist">${t.map(e=>`<li>${b(e.name)}</li>`).join(``)}</ol>
${i}`;let o=t.map((e,t)=>`<tr><td>${t+1}</td><td>${b(e.name)}</td>${n.map(([t,,n])=>`<td>${a(e,t)?n(e):`–`}</td>`).join(``)}</tr>`).join(``);return`${r}
<table class="grid"><thead><tr><th>S. No.</th><th>Name of Work / Project</th>${n.map(([,e])=>`<th>${e}</th>`).join(``)}</tr></thead><tbody>${o}</tbody></table>
${i}`}var D=e=>e.replace(/\r/g,``).split(/\n\s*\n/).map(e=>e.trim()).filter(Boolean).map(e=>`<p class="para">${e.split(`
`).map(b).join(`<br>`)}</p>`).join(``);function O(e,t){return`${e.ref_no.trim()?`<div class="ref"><span>Ref. No.: ${b(e.ref_no)}</span><span>Date: ${b(v(e.letter_date))}</span></div>`:`<p class="date"><b>Date: ${b(v(e.letter_date))}</b></p>`}
<p style="margin-bottom:2pt">To,</p>
<div class="to">${x(e.to_address)}</div>
${e.subject.trim()?`<div class="sub">Subject: ${b(e.subject.trim())}</div>`:``}
${e.reference.trim()?`<div class="sub">Reference: ${x(e.reference)}</div>`:``}
${e.salutation.trim()?`<p>${b(e.salutation.trim())}</p>`:``}
${D(e.body)}
<div class="sign">
<p>Yours faithfully,</p>
<p><b>For Namotech Consultancy Services LLP</b></p>
<div class="seal"><img src="${t(`seal-ncs.png`)}" alt="" onerror="this.remove()"></div>
<p><b>Authorised Signatory</b></p>
</div>`}function k(e,t={}){let r=window.location.origin,i=e=>`${r}/letterhead/${e}`,a=e.enclosures.filter(e=>e.on&&e.text.trim()),o=e.kind===`standard`;return`<!doctype html><html><head><meta charset="utf-8"><title>${b([o?`Letter`:`Vetting letter`,e.ref_no].filter(Boolean).join(` `))}</title>${n}<style>${w}</style></head><body>
${t.toolbar===!1?``:`<div class="toolbar"><button type="button" onclick="window.print()">Print / Save as PDF</button><span>Choose “Save as PDF” as the printer to get a PDF. Paper: A4, margins: none.</span></div>`}
<div class="lh-page"><img class="wm" src="${i(`watermark.jpg`)}" alt="">
<table class="lh"><thead><tr><td class="lh-hdr"><img src="${i(`header.jpg`)}" alt="Namotech Consultancy Services LLP"></td></tr></thead>
<tfoot><tr><td><div class="lh-sp"></div></td></tr></tfoot>
<tbody><tr class="lh-body"><td><div class="letter">
${o?O(e,i):`<div class="ref"><span>Ref. No.: ${b(e.ref_no)}</span><span>Date: ${b(v(e.letter_date))}</span></div>
<p style="margin-bottom:2pt">To,</p>
<div class="to">${x(e.to_address)}</div>
${e.kind_attn.trim()?`<div class="attn"><span>Kind Attn.:</span> ${b(e.kind_attn)}</div>`:``}
<div class="sub">Sub.: ${b(_(e))}</div>
<p>Respected Sir / Madam,</p>
${E(e)}
<div class="sign">
<p>Thanking you,</p>
<p>Yours faithfully,</p>
<p><b>For Namotech Consultancy Services LLP</b></p>
<div class="seal"><img src="${i(`seal-ncs.png`)}" alt="" onerror="this.remove()"></div>
<p><b>Authorised Signatory</b></p>
${e.signatory_name.trim()?`<p>Name: ${b(e.signatory_name)}</p>`:``}
${e.signatory_designation.trim()?`<p>Designation: ${b(e.signatory_designation)}</p>`:``}
${e.show_mobile!==!1&&e.signatory_mobile.trim()?`<p>Mob.: ${b(e.signatory_mobile)}</p>`:``}
</div>
${a.length?`<div class="encl"><p><b>Encl.:</b></p>${a.map((e,t)=>`<p class="item">${t+1}. ${b(e.text)}</p>`).join(``)}</div>`:``}`}
</div></td></tr></tbody></table>
<div class="lh-ftr"><img src="${i(`footer.jpg`)}" alt=""></div></div>
<script>${T}<\/script>${t.ready?`<script>${t.ready}<\/script>`:``}
</body></html>`}function A(e,n){let r=n??window.open(``,`_blank`);if(!r){window.alert(`Allow pop-ups for this site to print the letter.`);return}r.document.open(),r.document.write(k(e)),r.document.close(),t(r),r.focus()}export{i as a,g as c,f as d,m as f,y as g,a as h,d as i,v as l,_ as m,k as n,s as o,h as p,o as r,u as s,A as t,p as u};