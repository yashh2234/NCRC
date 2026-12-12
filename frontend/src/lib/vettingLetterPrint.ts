/**
 * Dispatch letter for vetting, printed on the Namotech letterhead (header repeats on every page, footer at the foot of
 * each page). One project: "label : value" lines (Word template A); two or more: a table (template B), or a numbered
 * list of names when contractor, department and structure are all blank or taken out.
 * "Save as PDF" in the print dialog gives the PDF.
 */
import { dmy, filledProjects, letterSubject, shown, type OptionalField, type VettingLetterInput, type VettingProject } from './vettingLetters'
import { addPrintBackBar } from './printBack'
import { INTER_FAMILY, INTER_LINK } from './fonts'

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] as string))
const lines = (text: string) => text.split('\n').map((l) => l.trim()).filter(Boolean).map(esc).join('<br>')

/** Space of the letterhead images (A4 wide): header 41 mm, footer 35.5 mm, plus a gap */
const TOP_MM = 46
const BOTTOM_MM = 40

const CSS = `
@page{size:A4;margin:0}
*{box-sizing:border-box}
html,body{margin:0;padding:0}
body{font-family:${INTER_FAMILY};font-size:10.5pt;line-height:1.35;color:#000;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.toolbar{position:sticky;top:0;z-index:5;display:flex;gap:10px;align-items:center;justify-content:center;padding:10px;background:#1e293b;color:#fff;font:14px system-ui,sans-serif}
.toolbar button{font:600 14px system-ui,sans-serif;padding:8px 18px;border-radius:6px;border:0;background:#2563eb;color:#fff;cursor:pointer}
.toolbar span{opacity:.8}
.lh{width:100%;border-collapse:collapse}.lh>*>tr>td{padding:0}
.lh-hdr{height:${TOP_MM}mm;vertical-align:top}.lh-hdr img,.lh-ftr img{display:block;width:100%}
.lh-sp{height:${BOTTOM_MM}mm}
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
`

/** Shrinks the letter (zoom) when it would run past the footer, so it always prints on one page */
const FIT_SCRIPT = `(function(){
var mm=96/25.4,room=(296-${TOP_MM}-${BOTTOM_MM})*mm;
function fit(){var l=document.querySelector('.letter');if(!l)return;l.style.zoom='1';
var h=l.getBoundingClientRect().height;if(h>room)l.style.zoom=String(Math.max(.5,room/h));}
fit();window.addEventListener('load',fit);window.addEventListener('beforeprint',fit);
document.querySelectorAll('img').forEach(function(i){i.addEventListener('load',fit)});
})()`

function detailsHtml(l: VettingLetterInput): string {
  const list = filledProjects(l)
  if (list.length <= 1) {
    const p = list[0] ?? { name: '', contractor: '', department: '', structure: '' }
    const row = (label: string, value: string) => `<tr><td>${label}</td><td>:</td><td>${esc(value) || '–'}</td></tr>`
    return `<p>With reference to the above cited subject, we are submitting the following structural design and drawings for vetting by your esteemed institution. The project details are as under:</p>
<table class="details">
${row('Name of Work / Project', p.name)}
${shown(p, 'contractor') ? row('Name of Contractor', p.contractor || 'Not applicable') : ''}
${shown(p, 'department') ? row('Name of Department / Client', p.department) : ''}
${shown(p, 'structure') ? row('Type of Structure', p.structure) : ''}
</table>
<p>We request you to kindly examine the enclosed documents and issue the vetting certificate at the earliest. Kindly also intimate the vetting charges, payment procedure and expected timeline. Our structural engineer will be available for any clarification required.</p>`
  }
  // A column prints while any project still has that line; where a project took it out the cell shows –
  const cols: Array<[OptionalField, string, (p: VettingProject) => string]> = [
    ['contractor', 'Name of Contractor (if any)', (p) => esc(p.contractor) || 'N.A.'],
    ['department', 'Name of Department', (p) => esc(p.department)],
    ['structure', 'Type of Structure / Built-up Area', (p) => esc(p.structure)],
  ]
  // A column prints only while some project has it in the letter and filled in
  const used = cols.filter(([key]) => list.some((p) => shown(p, key) && p[key].trim()))
  const intro = '<p>With reference to the above cited subject, we are submitting the structural design and drawings of the following projects for vetting by your esteemed institution:</p>'
  const closing = `<p>We request you to kindly examine the enclosed documents and issue separate vetting certificates for each project at the earliest. Kindly intimate the vetting charges, payment procedure and expected timeline.</p>
<p>All projects shall be billed and paid separately.</p>`
  // Nothing but the names: a numbered list instead of a table
  if (!used.length) return `${intro}
<ol class="plist">${list.map((p) => `<li>${esc(p.name)}</li>`).join('')}</ol>
${closing}`
  const rows = list.map((p, i) => `<tr><td>${i + 1}</td><td>${esc(p.name)}</td>${used.map(([key, , cell]) => `<td>${shown(p, key) ? cell(p) : '–'}</td>`).join('')}</tr>`).join('')
  return `${intro}
<table class="grid"><thead><tr><th>S. No.</th><th>Name of Work / Project</th>${used.map(([, head]) => `<th>${head}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>
${closing}`
}

/** Standard letter body: paragraphs split at empty lines, line breaks kept inside a paragraph */
const paragraphs = (text: string) => text.replace(/\r/g, '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
  .map((p) => `<p class="para">${p.split('\n').map(esc).join('<br>')}</p>`).join('')

/** Standard letter (Date → To → Subject → Reference → salutation → body → signature), as the lab's site-visit letter */
function standardHtml(l: VettingLetterInput, img: (name: string) => string): string {
  return `${l.ref_no.trim()
    ? `<div class="ref"><span>Ref. No.: ${esc(l.ref_no)}</span><span>Date: ${esc(dmy(l.letter_date))}</span></div>`
    : `<p class="date"><b>Date: ${esc(dmy(l.letter_date))}</b></p>`}
<p style="margin-bottom:2pt">To,</p>
<div class="to">${lines(l.to_address)}</div>
${l.subject.trim() ? `<div class="sub">Subject: ${esc(l.subject.trim())}</div>` : ''}
${l.reference.trim() ? `<div class="sub">Reference: ${lines(l.reference)}</div>` : ''}
${l.salutation.trim() ? `<p>${esc(l.salutation.trim())}</p>` : ''}
${paragraphs(l.body)}
<div class="sign">
<p>Yours faithfully,</p>
<p><b>For Namotech Consultancy Services LLP</b></p>
<div class="seal"><img src="${img('seal-ncs.png')}" alt="" onerror="this.remove()"></div>
<p><b>Authorised Signatory</b></p>
</div>`
}

/** `ready`: a script run once the letter is fitted (made into a PDF for a mail) */
export function vettingLetterHtml(l: VettingLetterInput, opts: { toolbar?: boolean; ready?: string } = {}): string {
  const origin = window.location.origin
  const img = (name: string) => `${origin}/letterhead/${name}`
  const encl = l.enclosures.filter((e) => e.on && e.text.trim())
  const standard = l.kind === 'standard'
  const title = [standard ? 'Letter' : 'Vetting letter', l.ref_no].filter(Boolean).join(' ')

  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title>${INTER_LINK}<style>${CSS}</style></head><body>
${opts.toolbar === false ? '' : '<div class="toolbar"><button type="button" onclick="window.print()">Print / Save as PDF</button><span>Choose “Save as PDF” as the printer to get a PDF. Paper: A4, margins: none.</span></div>'}
<div class="lh-page"><img class="wm" src="${img('watermark.jpg')}" alt="">
<table class="lh"><thead><tr><td class="lh-hdr"><img src="${img('header.jpg')}" alt="Namotech Consultancy Services LLP"></td></tr></thead>
<tfoot><tr><td><div class="lh-sp"></div></td></tr></tfoot>
<tbody><tr class="lh-body"><td><div class="letter">
${standard ? standardHtml(l, img) : `<div class="ref"><span>Ref. No.: ${esc(l.ref_no)}</span><span>Date: ${esc(dmy(l.letter_date))}</span></div>
<p style="margin-bottom:2pt">To,</p>
<div class="to">${lines(l.to_address)}</div>
${l.kind_attn.trim() ? `<div class="attn"><span>Kind Attn.:</span> ${esc(l.kind_attn)}</div>` : ''}
<div class="sub">Sub.: ${esc(letterSubject(l))}</div>
<p>Respected Sir / Madam,</p>
${detailsHtml(l)}
<div class="sign">
<p>Thanking you,</p>
<p>Yours faithfully,</p>
<p><b>For Namotech Consultancy Services LLP</b></p>
<div class="seal"><img src="${img('seal-ncs.png')}" alt="" onerror="this.remove()"></div>
<p><b>Authorised Signatory</b></p>
${l.signatory_name.trim() ? `<p>Name: ${esc(l.signatory_name)}</p>` : ''}
${l.signatory_designation.trim() ? `<p>Designation: ${esc(l.signatory_designation)}</p>` : ''}
${l.show_mobile !== false && l.signatory_mobile.trim() ? `<p>Mob.: ${esc(l.signatory_mobile)}</p>` : ''}
</div>
${encl.length ? `<div class="encl"><p><b>Encl.:</b></p>${encl.map((e, i) => `<p class="item">${i + 1}. ${esc(e.text)}</p>`).join('')}</div>` : ''}`}
</div></td></tr></tbody></table>
<div class="lh-ftr"><img src="${img('footer.jpg')}" alt=""></div></div>
<script>${FIT_SCRIPT}</script>${opts.ready ? `<script>${opts.ready}</script>` : ''}
</body></html>`
}

/** Opens the letter in a new tab, ready to print. Pass a window opened during the click so pop-ups are allowed. */
export function openVettingLetterPrint(l: VettingLetterInput, target?: Window | null): void {
  const w = target ?? window.open('', '_blank')
  if (!w) { window.alert('Allow pop-ups for this site to print the letter.'); return }
  w.document.open()
  w.document.write(vettingLetterHtml(l))
  w.document.close()
  addPrintBackBar(w)
  w.focus()
}
