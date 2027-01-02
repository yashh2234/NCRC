import{n as e}from"./time-BT2RuTPY.js";var t=(()=>{let e=new Uint32Array(256);for(let t=0;t<256;t++){let n=t;for(let e=0;e<8;e++)n=n&1?3988292384^n>>>1:n>>>1;e[t]=n>>>0}return e})();function n(e){let n=4294967295;for(let r=0;r<e.length;r++)n=t[(n^e[r])&255]^n>>>8;return(n^4294967295)>>>0}function r(e){let t=new TextEncoder,r=[],i=[],a=0,o=new Date,s=o.getHours()<<11|o.getMinutes()<<5|o.getSeconds()>>1,c=o.getFullYear()-1980<<9|o.getMonth()+1<<5|o.getDate();for(let[o,l]of Object.entries(e)){let e=t.encode(o),u=t.encode(l),d=n(u),f=new DataView(new ArrayBuffer(30));f.setUint32(0,67324752,!0),f.setUint16(4,20,!0),f.setUint16(6,2048,!0),f.setUint16(8,0,!0),f.setUint16(10,s,!0),f.setUint16(12,c,!0),f.setUint32(14,d,!0),f.setUint32(18,u.length,!0),f.setUint32(22,u.length,!0),f.setUint16(26,e.length,!0),f.setUint16(28,0,!0),r.push(new Uint8Array(f.buffer),e,u);let p=new DataView(new ArrayBuffer(46));p.setUint32(0,33639248,!0),p.setUint16(4,20,!0),p.setUint16(6,20,!0),p.setUint16(8,2048,!0),p.setUint16(10,0,!0),p.setUint16(12,s,!0),p.setUint16(14,c,!0),p.setUint32(16,d,!0),p.setUint32(20,u.length,!0),p.setUint32(24,u.length,!0),p.setUint16(28,e.length,!0),p.setUint32(42,a,!0),i.push(new Uint8Array(p.buffer),e),a+=30+e.length+u.length}let l=i.reduce((e,t)=>e+t.length,0),u=new DataView(new ArrayBuffer(22));return u.setUint32(0,101010256,!0),u.setUint16(8,Object.keys(e).length,!0),u.setUint16(10,Object.keys(e).length,!0),u.setUint32(12,l,!0),u.setUint32(16,a,!0),new Blob([...r,...i,new Uint8Array(u.buffer)])}var i=e=>e.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,``).replace(/&/g,`&amp;`).replace(/</g,`&lt;`).replace(/>/g,`&gt;`).replace(/"/g,`&quot;`);function a(e,t){let n=URL.createObjectURL(e),r=document.createElement(`a`);r.href=n,r.download=t,document.body.appendChild(r),r.click(),r.remove(),setTimeout(()=>URL.revokeObjectURL(n),2e3)}var o=e=>e.replace(/[\\/:*?"<>|]+/g,`-`).trim()||`export`,s=()=>new Date().toISOString().slice(0,10);function c(e){let t=e.replace(/^₹\s*/,``).trim();if(!/^-?(\d{1,3}(,\d{2,3})*|\d+)(\.\d+)?$/.test(t))return null;let n=t.replace(/,/g,``);if(/^-?0\d/.test(n)||n.replace(/[-.]/g,``).length>12)return null;let r=Number(n);return Number.isFinite(r)?r:null}function l(e){let t=``;for(let n=e+1;n>0;n=Math.floor((n-1)/26))t=String.fromCharCode(65+(n-1)%26)+t;return t}function u(e){let t=e.headers.map((t,n)=>Math.min(60,Math.max(8,t.length+2,...e.rows.map(e=>(e[n]??``).length+2)))),n=(t,n,r,a=-1)=>{let o=e.textCols?.includes(a)?null:c(t);return o===null?`<c r="${n}" t="inlineStr" s="${r}"><is><t xml:space="preserve">${i(t)}</t></is></c>`:`<c r="${n}" s="${r===1?1:2}"><v>${o}</v></c>`},u=(e,t,r)=>`<row r="${t}">${e.map((e,i)=>n(e??``,`${l(i)}${t}`,r,i)).join(``)}</row>`,d=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<cols>${t.map((e,t)=>`<col min="${t+1}" max="${t+1}" width="${e}" customWidth="1"/>`).join(``)}</cols>
<sheetData>${u(e.headers,1,1)}${e.rows.map((e,t)=>u(e,t+2,0)).join(``)}</sheetData>
${e.headers.length?`<autoFilter ref="A1:${l(e.headers.length-1)}${e.rows.length+1}"/>`:``}
</worksheet>`,f=i(o(e.title).replace(/[[\]]/g,``).slice(0,31));a(r({"[Content_Types].xml":`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`,"_rels/.rels":`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`,"xl/workbook.xml":`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets><sheet name="${f}" sheetId="1" r:id="rId1"/></sheets>
${e.headers.length?`<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'${f.replace(/'/g,`''`)}'!$A$1:$${l(e.headers.length-1)}$${e.rows.length+1}</definedName></definedNames>`:``}
</workbook>`,"xl/_rels/workbook.xml.rels":`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`,"xl/worksheets/sheet1.xml":d,"xl/styles.xml":`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.##"/></numFmts>
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE8EEF5"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFBFBFBF"/></left><right style="thin"><color rgb="FFBFBFBF"/></right><top style="thin"><color rgb="FFBFBFBF"/></top><bottom style="thin"><color rgb="FFBFBFBF"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="3">
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`}),`${o(e.filename)}_${s()}.xlsx`)}function d(t){let n=t.headers.length>5,c=n?16838:11906,l=n?11906:16838,u=c-720*2,d=t.headers.map((e,n)=>Math.min(40,Math.max(4,e.length,...t.rows.slice(0,200).map(e=>Math.min(40,(e[n]??``).length))))),f=d.reduce((e,t)=>e+t,0)||1,p=d.map(e=>Math.floor(e/f*u)),m=t.headers.length>9?14:t.headers.length>6?16:18,h=(e,t=!1)=>{let n=(e||``).split(`
`).map((e,t)=>`${t?`<w:br/>`:``}<w:t xml:space="preserve">${i(e)}</w:t>`).join(``);return`<w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr><w:r><w:rPr>${t?`<w:b/>`:``}<w:sz w:val="${m}"/><w:szCs w:val="${m}"/></w:rPr>${n}</w:r></w:p>`},g=(e,t)=>`<w:tr>${t?`<w:trPr><w:tblHeader/></w:trPr>`:`<w:trPr><w:cantSplit/></w:trPr>`}${e.map((e,n)=>`<w:tc><w:tcPr><w:tcW w:w="${p[n]}" w:type="dxa"/>${t?`<w:shd w:val="clear" w:color="auto" w:fill="E8EEF5"/>`:``}</w:tcPr>${h(e??``,t)}</w:tc>`).join(``)}</w:tr>`;a(r({"[Content_Types].xml":`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`,"_rels/.rels":`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`,"word/document.xml":`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:body>
<w:p><w:pPr><w:spacing w:after="60"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="30"/></w:rPr><w:t xml:space="preserve">${i(t.title)}</w:t></w:r></w:p>
<w:p><w:pPr><w:spacing w:after="160"/></w:pPr><w:r><w:rPr><w:color w:val="666666"/><w:sz w:val="18"/></w:rPr><w:t xml:space="preserve">${i(`${t.rows.length} ${t.rows.length===1?`record`:`records`} · exported ${e(new Date)}`)}</w:t></w:r></w:p>
<w:tbl>
<w:tblPr><w:tblW w:w="${u}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>${[`top`,`left`,`bottom`,`right`,`insideH`,`insideV`].map(e=>`<w:${e} w:val="single" w:sz="4" w:space="0" w:color="999999"/>`).join(``)}</w:tblBorders><w:tblCellMar><w:top w:w="40" w:type="dxa"/><w:left w:w="70" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar></w:tblPr>
<w:tblGrid>${p.map(e=>`<w:gridCol w:w="${e}"/>`).join(``)}</w:tblGrid>
${g(t.headers,!0)}${t.rows.map(e=>g(e,!1)).join(``)}
</w:tbl>
<w:p/>
<w:sectPr><w:pgSz w:w="${c}" w:h="${l}"${n?` w:orient="landscape"`:``}/><w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="720" w:header="400" w:footer="400" w:gutter="0"/></w:sectPr>
</w:body>
</w:document>`}),`${o(t.filename)}_${s()}.docx`)}function f(e){let t=e=>`"${String(e??``).replace(/"/g,`""`)}"`,n=[e.headers.map(t).join(`,`),...e.rows.map(e=>e.map(t).join(`,`))].join(`\r
`);a(new Blob([`﻿`+n],{type:`text/csv;charset=utf-8`}),`${o(e.filename)}_${s()}.csv`)}function p(e,t){e===`xlsx`?u(t):e===`docx`?d(t):f(t)}export{u as n,p as t};