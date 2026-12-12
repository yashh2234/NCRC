import{a as e,u as t}from"./api-CaNRsxPr.js";var n=[`contractor`,`department`,`structure`],r=(e,t)=>!(e.hidden??[]).includes(t),i=[{kind:`vetting`,label:`Vetting letter`,hint:`To a college for vetting structural designs and drawings (projects, enclosures)`},{kind:`standard`,label:`Standard letter`,hint:`Any letter on the letterhead: To, Subject, Reference, body, Authorized Signatory`}],a=[{name:`Mr. Omendra Gupta`,designation:`Partner`,mobile:`8824311122`},{name:`Mr. Saksham Gupta`,designation:`Partner`,mobile:``}],o=[`The Principal`,`Engineering College Bharatpur (formerly Government Engineering College, Bharatpur)`,`Village Shyorana, NH-11, Bharatpur, Rajasthan – 321303`].join(`
`),s=`Head of Department / Professor-in-Charge (Consultancy), Department of Civil Engineering`,c=[{text:`Structural design calculations / design basis report – 1 set`,on:!0},{text:`Structural drawings (GA, foundation, column, beam, slab details) – sheets`,on:!0},{text:`Architectural drawings`,on:!0},{text:`Soil investigation report (SBC)`,on:!1},{text:`Soft copy of analysis model (STAAD / ETABS) – on request`,on:!1}],l=[{text:`Design calculations and drawings of each project as per the list above, in separate folders`,on:!0},{text:`Soil investigation report(s), where applicable`,on:!0},{text:`Soft copy of analysis model(s) – on request`,on:!0}],u=()=>({name:``,contractor:``,department:``,structure:``});function d(){return{kind:`vetting`,reference:``,salutation:``,body:``,ref_no:``,letter_date:new Date().toISOString().slice(0,10),to_address:o,kind_attn:s,subject:``,projects:[u()],enclosures:c.map(e=>({...e})),signatory_name:`Mr. Omendra Gupta`,signatory_designation:`Partner`,signatory_mobile:`8824311122`,show_mobile:!0}}function f(){return{...d(),kind:`standard`,to_address:``,kind_attn:``,salutation:`Respected Sir,`,projects:[],enclosures:[],signatory_name:``,signatory_designation:``,signatory_mobile:``}}var p=e=>e.projects.filter(e=>e.name.trim()||e.contractor.trim()||e.department.trim()||e.structure.trim());function m(e){let t=p(e);if(t.length>1)return`Request for Vetting of Structural Design and Drawings of ${t.length} Projects (details below)`;let n=t[0]?.name.trim();return`Request for Vetting of Structural Design and Drawings${n?` – ${n}`:``}`}var h=e=>e.subject?.trim()||m(e),g=e=>{let t=(e||``).match(/^(\d{4})-(\d{2})-(\d{2})/);return t?`${t[3]}/${t[2]}/${t[1]}`:e||``},_={list:()=>e(`/vetting-letters`).then(e=>e.data),get:t=>e(`/vetting-letters/${t}`).then(e=>e.data),create:t=>e(`/vetting-letters`,{method:`POST`,body:JSON.stringify(t)}).then(e=>e.data),update:(t,n)=>e(`/vetting-letters/${t}`,{method:`PUT`,body:JSON.stringify(n)}).then(e=>e.data),remove:t=>e(`/vetting-letters/${t}`,{method:`DELETE`}),nextNumber:()=>e(`/vetting-letters/next-number`).then(e=>e.data)},v=e=>String(e??``).replace(/[&<>"']/g,e=>({"&":`&amp;`,"<":`&lt;`,">":`&gt;`,'"':`&quot;`,"'":`&#39;`})[e]),y=e=>e.split(`
`).map(e=>e.trim()).filter(Boolean).map(v).join(`<br>`),b=46,x=40,S=`
@page{size:A4;margin:0}
*{box-sizing:border-box}
html,body{margin:0;padding:0}
body{font-family:'Times New Roman',Times,serif;font-size:12pt;line-height:1.35;color:#000;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.toolbar{position:sticky;top:0;z-index:5;display:flex;gap:10px;align-items:center;justify-content:center;padding:10px;background:#1e293b;color:#fff;font:14px system-ui,sans-serif}
.toolbar button{font:600 14px system-ui,sans-serif;padding:8px 18px;border-radius:6px;border:0;background:#2563eb;color:#fff;cursor:pointer}
.toolbar span{opacity:.8}
.lh{width:100%;border-collapse:collapse}.lh>*>tr>td{padding:0}
.lh-hdr{height:${b}mm;vertical-align:top}.lh-hdr img,.lh-ftr img{display:block;width:100%}
.lh-sp{height:${x}mm}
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
`,C=`(function(){
var mm=96/25.4,room=(296-${b}-${x})*mm;
function fit(){var l=document.querySelector('.letter');if(!l)return;l.style.zoom='1';
var h=l.getBoundingClientRect().height;if(h>room)l.style.zoom=String(Math.max(.5,room/h));}
fit();window.addEventListener('load',fit);window.addEventListener('beforeprint',fit);
document.querySelectorAll('img').forEach(function(i){i.addEventListener('load',fit)});
})()`;function w(e){let t=p(e);if(t.length<=1){let e=t[0]??{name:``,contractor:``,department:``,structure:``},n=(e,t)=>`<tr><td>${e}</td><td>:</td><td>${v(t)||`–`}</td></tr>`;return`<p>With reference to the above cited subject, we are submitting the following structural design and drawings for vetting by your esteemed institution. The project details are as under:</p>
<table class="details">
${n(`Name of Work / Project`,e.name)}
${r(e,`contractor`)?n(`Name of Contractor`,e.contractor||`Not applicable`):``}
${r(e,`department`)?n(`Name of Department / Client`,e.department):``}
${r(e,`structure`)?n(`Type of Structure`,e.structure):``}
</table>
<p>We request you to kindly examine the enclosed documents and issue the vetting certificate at the earliest. Kindly also intimate the vetting charges, payment procedure and expected timeline. Our structural engineer will be available for any clarification required.</p>`}let n=[[`contractor`,`Name of Contractor (if any)`,e=>v(e.contractor)||`N.A.`],[`department`,`Name of Department`,e=>v(e.department)],[`structure`,`Type of Structure / Built-up Area`,e=>v(e.structure)]].filter(([e])=>t.some(t=>r(t,e)&&t[e].trim())),i=`<p>With reference to the above cited subject, we are submitting the structural design and drawings of the following projects for vetting by your esteemed institution:</p>`,a=`<p>We request you to kindly examine the enclosed documents and issue separate vetting certificates for each project at the earliest. Kindly intimate the vetting charges, payment procedure and expected timeline.</p>
<p>All projects shall be billed and paid separately.</p>`;if(!n.length)return`${i}
<ol class="plist">${t.map(e=>`<li>${v(e.name)}</li>`).join(``)}</ol>
${a}`;let o=t.map((e,t)=>`<tr><td>${t+1}</td><td>${v(e.name)}</td>${n.map(([t,,n])=>`<td>${r(e,t)?n(e):`–`}</td>`).join(``)}</tr>`).join(``);return`${i}
<table class="grid"><thead><tr><th>S. No.</th><th>Name of Work / Project</th>${n.map(([,e])=>`<th>${e}</th>`).join(``)}</tr></thead><tbody>${o}</tbody></table>
${a}`}var T=e=>e.replace(/\r/g,``).split(/\n\s*\n/).map(e=>e.trim()).filter(Boolean).map(e=>`<p class="para">${e.split(`
`).map(v).join(`<br>`)}</p>`).join(``);function E(e,t){return`${e.ref_no.trim()?`<div class="ref"><span>Ref. No.: ${v(e.ref_no)}</span><span>Date: ${v(g(e.letter_date))}</span></div>`:`<p class="date"><b>Date: ${v(g(e.letter_date))}</b></p>`}
<p style="margin-bottom:2pt">To,</p>
<div class="to">${y(e.to_address)}</div>
${e.subject.trim()?`<div class="sub">Subject: ${v(e.subject.trim())}</div>`:``}
${e.reference.trim()?`<div class="sub">Reference: ${y(e.reference)}</div>`:``}
${e.salutation.trim()?`<p>${v(e.salutation.trim())}</p>`:``}
${T(e.body)}
<div class="sign">
<p>Yours faithfully,</p>
<p><b>For NAMOTECH CONSULTANCY SERVICES LLP</b></p>
<div class="seal"><img src="${t(`seal-ncs.png`)}" alt="" onerror="this.remove()"></div>
<p><b>Authorized Signatory</b></p>
</div>`}function D(e,t={}){let n=window.location.origin,r=e=>`${n}/letterhead/${e}`,i=e.enclosures.filter(e=>e.on&&e.text.trim()),a=e.kind===`standard`;return`<!doctype html><html><head><meta charset="utf-8"><title>${v([a?`Letter`:`Vetting letter`,e.ref_no].filter(Boolean).join(` `))}</title><style>${S}</style></head><body>
${t.toolbar===!1?``:`<div class="toolbar"><button type="button" onclick="window.print()">Print / Save as PDF</button><span>Choose “Save as PDF” as the printer to get a PDF. Paper: A4, margins: none.</span></div>`}
<div class="lh-page"><img class="wm" src="${r(`watermark.jpg`)}" alt="">
<table class="lh"><thead><tr><td class="lh-hdr"><img src="${r(`header.jpg`)}" alt="Namotech Consultancy Services LLP"></td></tr></thead>
<tfoot><tr><td><div class="lh-sp"></div></td></tr></tfoot>
<tbody><tr class="lh-body"><td><div class="letter">
${a?E(e,r):`<div class="ref"><span>Ref. No.: ${v(e.ref_no)}</span><span>Date: ${v(g(e.letter_date))}</span></div>
<p style="margin-bottom:2pt">To,</p>
<div class="to">${y(e.to_address)}</div>
${e.kind_attn.trim()?`<div class="attn"><span>Kind Attn.:</span> ${v(e.kind_attn)}</div>`:``}
<div class="sub">Sub.: ${v(h(e))}</div>
<p>Respected Sir / Madam,</p>
${w(e)}
<div class="sign">
<p>Thanking you,</p>
<p>Yours faithfully,</p>
<p><b>For: Namotech Consultancy Services LLP</b></p>
<div class="seal"><img src="${r(`seal-ncs.png`)}" alt="" onerror="this.remove()"></div>
<p><b>Authorised Signatory</b></p>
${e.signatory_name.trim()?`<p>Name: ${v(e.signatory_name)}</p>`:``}
${e.signatory_designation.trim()?`<p>Designation: ${v(e.signatory_designation)}</p>`:``}
${e.show_mobile!==!1&&e.signatory_mobile.trim()?`<p>Mob.: ${v(e.signatory_mobile)}</p>`:``}
</div>
${i.length?`<div class="encl"><p><b>Encl.:</b></p>${i.map((e,t)=>`<p class="item">${t+1}. ${v(e.text)}</p>`).join(``)}</div>`:``}`}
</div></td></tr></tbody></table>
<div class="lh-ftr"><img src="${r(`footer.jpg`)}" alt=""></div></div>
<script>${C}<\/script>${t.ready?`<script>${t.ready}<\/script>`:``}
</body></html>`}function O(e,n){let r=n??window.open(``,`_blank`);if(!r){window.alert(`Allow pop-ups for this site to print the letter.`);return}r.document.open(),r.document.write(D(e)),r.document.close(),t(r),r.focus()}export{n as a,m as c,u as d,f,_ as g,r as h,l as i,g as l,h as m,D as n,a as o,p,i as r,c as s,O as t,d as u};