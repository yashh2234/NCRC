import { request } from './api'
import { addPrintBackBar } from './printBack'
import { amountWords, money2 } from './bills'
import { INTER_FAMILY, INTER_LINK } from './fonts'

/** HR letters (experience, internship, resignation, relieving) and salary slips, printed on the letterhead */

export type LetterType = 'experience' | 'internship_offer' | 'internship_certificate' | 'resignation' | 'relieving'
  | 'offer' | 'appointment' | 'salary_certificate' | 'increment' | 'warning' | 'termination' | 'settlement'

export interface HrLetter {
  id: number
  type: LetterType
  ref_no: string | null
  user_id: number | null
  person_name: string
  issued_on: string
  fields: Record<string, string | null>
  status: 'pending' | 'accepted' | 'withdrawn' | null
  created_by: string | null
  created_at: string | null
}

export interface HrPerson {
  id: number
  name: string
  gender: number | string | null
  is_active: boolean
  designation: string | null
  department: string | null
  first_day: string | null
}

export interface SalarySlip {
  user_id: number
  name: string
  designation: string | null
  department: string | null
  count: Record<string, number>
  pay_days: number | null
  ctc: number
  basic: number | null
  hra: number | null
  variable: number | null
  earned: number | null
  advance_cut: number
  net: number | null
  bank: { account_no: string | null; ifsc: string | null; bank_name: string | null } | null
  /** The month's fixed split of the CTC */
  fixed?: { basic: number; hra: number; variable: number; basic_pct: number; hra_pct: number; variable_pct: number } | null
}

export interface LetterInput {
  type: LetterType
  user_id: number | null
  person_name: string
  issued_on: string
  status?: string | null
  fields: Record<string, string>
}

export const LETTER_TYPES: Record<LetterType, { label: string; short: string; help: string }> = {
  experience: { label: 'Experience Certificate', short: 'Experience', help: 'For an employee who has left (or is leaving): designation, joining and leaving dates.' },
  internship_offer: { label: 'Internship Offer Letter', short: 'Internship offer', help: 'Offer to a student: college, period, department, stipend.' },
  internship_certificate: { label: 'Internship Certificate', short: 'Internship certificate', help: 'Given when the internship is completed.' },
  resignation: { label: 'Resignation (record & acceptance letter)', short: 'Resignation', help: 'Record an employee’s resignation and print the acceptance letter.' },
  relieving: { label: 'Relieving Letter', short: 'Relieving', help: 'Given on the last working day, after the resignation is accepted.' },
  offer: { label: 'Offer Letter', short: 'Offer', help: 'Role, CTC breakdown, joining date, probation, notice, place of posting; the candidate signs to accept.' },
  appointment: { label: 'Appointment Letter', short: 'Appointment', help: 'Issued on joining: terms of employment, confidentiality and conduct.' },
  salary_certificate: { label: 'Salary / Income Certificate', short: 'Salary certificate', help: 'For a loan, visa or rented house: designation, joining date and salary.' },
  increment: { label: 'Increment / Promotion Letter', short: 'Increment / promotion', help: 'New salary and / or designation from a date.' },
  warning: { label: 'Warning / Show-cause Letter', short: 'Warning / show-cause', help: 'What happened and when; for a show-cause, the days to reply in writing.' },
  termination: { label: 'Termination Letter', short: 'Termination', help: 'Ends the employment from a date, with the reason and notice.' },
  settlement: { label: 'Full & Final Settlement', short: 'Full & final', help: 'The final dues on exit: what is paid and what is recovered.' },
}

export const hrApi = {
  list: () => request<{ data: HrLetter[]; people: HrPerson[]; company: { name: string; address: string | null; phone: string | null }; can_salary: boolean }>('/hr-letters'),
  create: (data: LetterInput) => request<{ data: HrLetter }>('/hr-letters', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: number, data: LetterInput) => request<{ data: HrLetter }>(`/hr-letters/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  remove: (id: number) => request(`/hr-letters/${id}`, { method: 'DELETE' }),
  slips: (month: string) => request<{ month: string; days_in_month: number; before_start: boolean; approved: boolean; complete: boolean; data: SalarySlip[] }>(`/hr-letters/salary-slips?month=${month}`),
}

// ─── Letter wording ──────────────────────────────────────────────────

/** 2026-04-05 → 5th April 2026 */
export function longDate(iso: string | null | undefined): string {
  if (!iso) return '__________'
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`)
  if (Number.isNaN(d.getTime())) return iso
  const day = d.getDate()
  const sfx = day % 10 === 1 && day !== 11 ? 'st' : day % 10 === 2 && day !== 12 ? 'nd' : day % 10 === 3 && day !== 13 ? 'rd' : 'th'
  return `${day}${sfx} ${d.toLocaleDateString('en-IN', { month: 'long' })} ${d.getFullYear()}`
}

const blank = (v: string | null | undefined, fill = '__________') => (v && v.trim() ? v.trim() : fill)

function pronouns(title: string | null | undefined) {
  const t = (title ?? '').toLowerCase()
  if (t.startsWith('ms') || t.startsWith('mrs') || t.startsWith('miss')) return { he: 'she', He: 'She', his: 'her', His: 'Her', him: 'her' }
  if (t.startsWith('mr')) return { he: 'he', He: 'He', his: 'his', His: 'His', him: 'him' }
  return { he: 'they', He: 'They', his: 'their', His: 'Their', him: 'them' }
}

/** The letter's text from its details; a blank line between paragraphs. Edited text is kept in fields.body. */
export function letterText(type: LetterType, name: string, f: Record<string, string | null | undefined>, company: string): string {
  const p = pronouns(f.title)
  const who = `${f.title ? `${f.title} ` : ''}${blank(name)}`
  const was = p.he === 'they' ? 'were' : 'was'
  const has = p.he === 'they' ? 'have' : 'has'
  switch (type) {
    case 'experience':
      return [
        `This is to certify that ${who} ${was} employed with ${company} as ${blank(f.designation)}${f.department ? ` in the ${f.department} department` : ''} from ${longDate(f.joining_date)} to ${longDate(f.leaving_date)}.`,
        f.duties?.trim() ? `During ${p.his} tenure with us, ${p.he} ${f.duties.trim()}` : '',
        `During this period ${p.his} conduct was found to be ${blank(f.conduct, 'good')}. ${p.He} ${has} been sincere and hardworking in the work assigned to ${p.him}.`,
        `We wish ${p.him} all the best in ${p.his} future endeavours.`,
      ].filter(Boolean).join('\n\n')
    case 'internship_offer':
      return [
        `Dear ${blank(name)},`,
        `With reference to your application, we are pleased to offer you an internship with ${company}${f.department ? ` in the ${f.department} department` : ''}. You are a student of ${blank(f.course)} at ${blank(f.college)}.`,
        `The internship will be from ${longDate(f.start_date)} to ${longDate(f.end_date)}${f.timing ? `, ${f.timing}` : ''}. You will report to ${blank(f.mentor, 'the Lab In-charge')}${f.location ? ` at ${f.location}` : ''}.`,
        f.stipend?.trim() ? `You will be paid a stipend of ₹${f.stipend.trim()} per month during the internship.` : 'This is an unpaid internship meant for learning and practical training.',
        `During the internship you are expected to follow the rules of the organisation and keep all company and client information confidential. Either side may end the internship with notice.`,
        `Please sign and return a copy of this letter as your acceptance. We look forward to having you with us.`,
      ].filter(Boolean).join('\n\n')
    case 'internship_certificate':
      return [
        `This is to certify that ${who}, a student of ${blank(f.course)} at ${blank(f.college)}, has completed ${p.his === 'their' ? 'their' : p.his} internship with ${company}${f.department ? ` in the ${f.department} department` : ''} from ${longDate(f.start_date)} to ${longDate(f.end_date)}.`,
        f.project?.trim() ? `During the internship ${p.he} worked on ${f.project.trim()}.` : '',
        `${p.His} performance during the internship was ${blank(f.performance, 'good')}, and ${p.he} ${was} sincere, punctual and eager to learn.`,
        `We wish ${p.him} every success in ${p.his} future.`,
      ].filter(Boolean).join('\n\n')
    case 'resignation':
      return [
        `Dear ${blank(name)},`,
        `This is to acknowledge your resignation letter dated ${longDate(f.resignation_date)} from the post of ${blank(f.designation)}${f.reason?.trim() ? `, given for ${f.reason.trim()}` : ''}.`,
        `Your resignation is accepted. Your last working day with ${company} will be ${longDate(f.last_working_day)}${f.notice_period?.trim() ? `, after a notice period of ${f.notice_period.trim()}` : ''}.`,
        `Please hand over all company property, documents and pending work to your reporting manager before your last working day. Your full and final settlement will be made as per company policy.`,
        `We thank you for your contribution and wish you success in the future.`,
      ].filter(Boolean).join('\n\n')
    case 'relieving':
      return [
        `Dear ${blank(name)},`,
        `This is with reference to your resignation dated ${longDate(f.resignation_date)}. We confirm that you are relieved from the services of ${company} at the close of working hours on ${longDate(f.last_working_day)}.`,
        `You worked with us as ${blank(f.designation)}${f.department ? ` in the ${f.department} department` : ''} from ${longDate(f.joining_date)} to ${longDate(f.last_working_day)}. You have handed over your charge and there are no dues pending against you${f.settlement?.trim() ? `; ${f.settlement.trim()}` : ''}.`,
        `We thank you for your services and wish you all the best in your future endeavours.`,
      ].filter(Boolean).join('\n\n')
    case 'offer': {
      const ctc = annualCtc(f)
      return [
        `Dear ${blank(name)},`,
        `With reference to your application and the interview you had with us, we are pleased to offer you the position of ${blank(f.designation)}${f.department ? ` in the ${f.department} department` : ''} with ${company}.`,
        `Your place of posting will be ${blank(f.location)}${f.reporting_to ? `, and you will report to ${f.reporting_to}` : ''}. You are expected to join on or before ${longDate(f.joining_date)}.`,
        `Your total cost to company (CTC) will be ₹${ctc ? money2(ctc) : '__________'} per annum${ctc ? ` (${amountWords(ctc)})` : ''}. The break-up is given below.`,
        `You will be on probation for ${blank(f.probation, 'six months')} from the date of joining. After confirmation, either side may end the employment with ${blank(f.notice_period, 'one month')}'s notice in writing, or salary in lieu of notice.`,
        `This offer is subject to the verification of your documents and references. Please sign and return a copy of this letter as your acceptance${f.accept_by ? ` by ${longDate(f.accept_by)}` : ''}. A detailed appointment letter will be given on joining.`,
        `We look forward to having you with us.`,
      ].join('\n\n')
    }
    case 'appointment': {
      const ctc = annualCtc(f)
      return [
        `Dear ${blank(name)},`,
        `We are pleased to appoint you as ${blank(f.designation)}${f.department ? ` in the ${f.department} department` : ''} of ${company} with effect from ${longDate(f.joining_date)}, on the following terms and conditions.`,
        `1. Place of posting: ${blank(f.location)}. You may be transferred to any office, laboratory or project site of the company as needed.`,
        `2. Salary: your total cost to company (CTC) will be ₹${ctc ? money2(ctc) : '__________'} per annum, paid monthly after the deductions required by law.`,
        `3. Probation: you will be on probation for ${blank(f.probation, 'six months')}, which may be extended. Your confirmation will be given in writing.`,
        `4. Working hours: ${blank(f.working_hours, '10:00 am to 6:00 pm, Monday to Saturday')}, and as the work at a site may need.`,
        `5. Notice: after confirmation either side may end this employment with ${blank(f.notice_period, 'one month')}'s notice in writing, or salary in lieu of notice. During probation the notice is ${blank(f.probation_notice, 'fifteen days')}.`,
        `6. Confidentiality: you will keep all information about the company, its clients, test results, reports, prices and methods confidential, during and after your employment, and will not share them with anyone without written permission.`,
        `7. Conduct: you will follow the rules and policies of the company, work honestly and with care, take care of company property and equipment, and not take up any other work or business while employed with us.`,
        `8. Company property: on leaving you will return all company property, documents, data and equipment with you.`,
        `Please sign the duplicate copy of this letter as your acceptance of these terms. We welcome you to ${company}.`,
      ].join('\n\n')
    }
    case 'salary_certificate': {
      const gross = Number(String(f.monthly_gross ?? '').replace(/[^0-9.]/g, '')) || 0
      const ctc = annualCtc(f) || gross * 12
      return [
        `This is to certify that ${who} ${p.he === 'they' ? 'are' : 'is'} working with ${company} as ${blank(f.designation)}${f.department ? ` in the ${f.department} department` : ''} since ${longDate(f.joining_date)}.`,
        `${p.His} present gross salary is ₹${gross ? money2(gross) : '__________'} per month${ctc ? `, and ${p.his} total cost to company (CTC) is ₹${money2(ctc)} per annum (${amountWords(ctc)})` : ''}.`,
        `This certificate is issued at ${p.his} request${f.purpose?.trim() ? ` for ${f.purpose.trim()}` : ''}, and does not create any liability on the company.`,
      ].join('\n\n')
    }
    case 'increment': {
      const kind = (f.change ?? '').toLowerCase()
      const promo = kind.includes('promotion')
      const raise = !kind || kind.includes('increment')
      const newCtc = Number(String(f.new_ctc ?? '').replace(/[^0-9.]/g, '')) || 0
      return [
        `Dear ${blank(name)},`,
        `We are happy to inform you that, in recognition of your performance and contribution, the management has decided ${promo && raise ? 'to promote you and revise your salary' : promo ? 'to promote you' : 'to revise your salary'} with effect from ${longDate(f.effective_date)}.`,
        promo ? `You are promoted from ${blank(f.old_designation)} to ${blank(f.new_designation)}.` : '',
        raise ? `Your total cost to company (CTC) is revised${f.old_ctc ? ` from ₹${money2(Number(String(f.old_ctc).replace(/[^0-9.]/g, '')) || 0)}` : ''} to ₹${newCtc ? money2(newCtc) : '__________'} per annum${newCtc ? ` (${amountWords(newCtc)})` : ''}.` : '',
        f.remarks?.trim() ? f.remarks.trim() : '',
        `All other terms of your employment remain the same. We congratulate you and look forward to your continued dedication.`,
      ].filter(Boolean).join('\n\n')
    }
    case 'warning': {
      const showCause = (f.letter_kind ?? '').toLowerCase().includes('show')
      return [
        `Dear ${blank(name)},`,
        `It has been brought to the notice of the management that${f.incident_date ? ` on ${longDate(f.incident_date)}` : ''} ${blank(f.issue, 'you did not follow the rules of the company')}.`,
        `Such conduct is not acceptable and is against the rules and discipline expected of every employee of ${company}.`,
        showCause
          ? `You are hereby asked to show cause in writing, within ${blank(f.reply_within, 'three days')} of receiving this letter, why disciplinary action should not be taken against you. If no reply is received in this time, the management will take a suitable decision without further notice.`
          : `You are hereby warned to be careful and not to repeat this in future. Any repetition will lead to strict disciplinary action, which may include termination of your services.`,
        `Please acknowledge the receipt of this letter by signing its copy.`,
      ].join('\n\n')
    }
    case 'termination':
      return [
        `Dear ${blank(name)},`,
        `This is to inform you that your services as ${blank(f.designation)} with ${company} are terminated with effect from ${longDate(f.termination_date)}${f.reason?.trim() ? `, for the following reason: ${f.reason.trim()}` : ''}.`,
        f.notice?.trim() ? `${f.notice.trim()}.` : `You will be paid salary in lieu of the notice period, as per the terms of your appointment.`,
        `Please hand over all company property, documents, data and pending work to your reporting manager immediately. Your full and final settlement will be made after the handover${f.dues_note?.trim() ? `; ${f.dues_note.trim()}` : ''}.`,
      ].filter(Boolean).join('\n\n')
    case 'settlement': {
      const pay = settlementLines(f.earnings)
      const cut = settlementLines(f.deductions)
      const net = pay.reduce((t, l) => t + l.amount, 0) - cut.reduce((t, l) => t + l.amount, 0)
      return [
        `This is the full and final settlement of ${who}, ${blank(f.designation)}${f.department ? `, ${f.department} department` : ''}, who worked with ${company} from ${longDate(f.joining_date)} to ${longDate(f.last_working_day)}.`,
        `The amounts paid and recovered are shown in the statement below. The net amount ${net >= 0 ? 'payable to the employee' : 'recoverable from the employee'} is ₹${money2(Math.abs(net))} (${amountWords(Math.abs(net))})${f.paid_by?.trim() ? `, ${f.paid_by.trim()}` : ''}.`,
        `With this payment, all dues between the employee and the company are settled and nothing more is payable by either side.`,
      ].join('\n\n')
    }
  }
}

/** Annual CTC: typed, or the monthly break-up × 12 */
export function annualCtc(f: Record<string, string | null | undefined>): number {
  const n = (v: string | null | undefined) => Number(String(v ?? '').replace(/[^0-9.]/g, '')) || 0
  return n(f.ctc) || (n(f.basic) + n(f.hra) + n(f.allowances)) * 12
}

/** "Salary for December: 15000" lines → items with amounts */
export function settlementLines(text: string | null | undefined): Array<{ label: string; amount: number }> {
  return String(text ?? '').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const m = /^(.*?)[\s:=–-]+₹?\s*([0-9][0-9,]*(?:\.[0-9]+)?)\s*$/.exec(l)
    return m ? { label: m[1].trim(), amount: Number(m[2].replace(/,/g, '')) || 0 } : { label: l, amount: 0 }
  })
}

/** Heading printed above the text */
export const LETTER_HEADINGS: Record<LetterType, string> = {
  experience: 'EXPERIENCE CERTIFICATE',
  internship_offer: 'INTERNSHIP OFFER LETTER',
  internship_certificate: 'INTERNSHIP CERTIFICATE',
  resignation: 'RESIGNATION ACCEPTANCE LETTER',
  relieving: 'RELIEVING LETTER',
  offer: 'OFFER LETTER',
  appointment: 'APPOINTMENT LETTER',
  salary_certificate: 'SALARY CERTIFICATE',
  increment: 'SALARY REVISION / PROMOTION LETTER',
  warning: 'WARNING LETTER',
  termination: 'TERMINATION LETTER',
  settlement: 'FULL & FINAL SETTLEMENT STATEMENT',
}

/** Certificates are "To whomsoever"; letters are addressed to the person */
const ADDRESSED: Record<LetterType, boolean> = { experience: false, internship_offer: true, internship_certificate: false, resignation: true, relieving: true, offer: true, appointment: true, salary_certificate: false, increment: true, warning: true, termination: true, settlement: false }

// ─── Printing on the letterhead ──────────────────────────────────────

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] as string))

const CSS = `
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #e5e7eb; }
  body { font-family: ${INTER_FAMILY}; font-size: 14px; line-height: 1.5; color: #000; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .toolbar { position: sticky; top: 0; z-index: 5; display: flex; gap: 10px; align-items: center; justify-content: center; padding: 10px; background: #1e293b; color: #fff; font: 14px system-ui, sans-serif; }
  .toolbar button { font: 600 14px system-ui, sans-serif; padding: 8px 18px; border-radius: 6px; border: 0; background: #2563eb; color: #fff; cursor: pointer; }
  .toolbar span { opacity: .8; }
  .page { position: relative; width: 210mm; height: 297mm; margin: 16px auto; background: #fff; overflow: hidden; box-shadow: 0 2px 12px rgba(0,0,0,.18); page-break-after: always; break-after: page; }
  .page:last-child { page-break-after: auto; break-after: auto; }
  .hdr { position: absolute; top: 0; left: 0; width: 100%; }
  .wm { position: absolute; left: 27%; top: 34%; width: 49%; z-index: 0; }
  .ftr { position: absolute; bottom: 0; left: 0; width: 100%; }
  .stamp { position: absolute; left: 96px; bottom: 150px; width: 130px; z-index: 2; opacity: .92; }
  .content { position: absolute; top: 180px; left: 96px; right: 96px; bottom: 150px; z-index: 1; display: flex; flex-direction: column; }
  .meta { display: flex; justify-content: space-between; margin-bottom: 26px; }
  .title { text-align: center; font-weight: bold; text-decoration: underline; letter-spacing: .04em; margin: 0 0 22px; }
  .to { margin-bottom: 18px; }
  p { margin: 0 0 14px; text-align: justify; }
  .sign { margin-top: auto; padding-top: 18px; }
  .sign .for { font-weight: bold; }
  .sign .gap { height: 64px; }
  .accept { margin-top: 18px; padding-top: 10px; border-top: 1px dashed #777; font-size: 14px; }
  table.slip { width: 100%; border-collapse: collapse; font-size: 14px; }
  table.slip td, table.slip th { border: 1px solid #555; padding: 5px 8px; }
  table.slip th { background: #eef2f7; text-align: left; }
  table.slip td.r, table.slip th.r { text-align: right; }
  .slip-info td:nth-child(odd) { width: 22%; background: #f6f7f9; font-weight: bold; }
  .net { margin-top: 12px; padding: 8px 10px; border: 1.5px solid #000; font-size: 15px; }
  .note { margin-top: 16px; font-size: 12.5px; color: #333; text-align: center; }
  @media print { html, body { background: #fff; } .toolbar { display: none; } .page { margin: 0; box-shadow: none; } }
`

/** The pages on the letterhead as one HTML document; `toolbar`: the Print bar (not in an in-app preview) */
function docHtml(title: string, pages: string[], stamp: boolean, toolbar: boolean) {
  const img = (name: string) => `${window.location.origin}/letterhead/${name}`
  const chrome = `<img class="hdr" src="${img('header.jpg')}" alt=""><img class="wm" src="${img('watermark.jpg')}" alt="">${stamp ? `<img class="stamp" src="${img('stamp.png')}" alt="">` : ''}<img class="ftr" src="${img('footer.jpg')}" alt="">`
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title>${INTER_LINK}<style>${CSS}</style></head><body>
    ${toolbar ? '<div class="toolbar"><button type="button" onclick="window.print()">Print / Save as PDF</button><span>Paper: A4, margins: none. Choose “Save as PDF” to get a PDF.</span></div>' : ''}
    ${pages.map((p) => `<div class="page">${chrome}<div class="content">${p}</div></div>`).join('')}
  </body></html>`
}

function openPrint(title: string, pages: string[], stamp: boolean) {
  const w = window.open('', '_blank')
  if (!w) { window.alert('Allow pop-ups for this site to print.'); return }
  w.document.open()
  w.document.write(docHtml(title, pages, stamp, true))
  w.document.close()
  addPrintBackBar(w)
}

const paras = (text: string) => text.split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean).map((t) => `<p>${esc(t).replace(/\n/g, '<br>')}</p>`).join('')
const dmy = (iso: string | null | undefined) => (iso ? iso.slice(0, 10).split('-').reverse().join('.') : '')

/** Offer letter: monthly and yearly CTC break-up */
function ctcTable(f: Record<string, string | null | undefined>): string {
  const n = (v: string | null | undefined) => Number(String(v ?? '').replace(/[^0-9.]/g, '')) || 0
  const rows: Array<[string, number]> = [['Basic', n(f.basic)], ['HRA', n(f.hra)], ['Other allowances', n(f.allowances)]].filter(([, v]) => v) as Array<[string, number]>
  if (!rows.length) return ''
  const month = rows.reduce((t, [, v]) => t + v, 0)
  return `<table class="slip" style="margin:0 0 14px"><tr><th>Component</th><th class="r">Per month (₹)</th><th class="r">Per year (₹)</th></tr>
    ${rows.map(([k, v]) => `<tr><td>${k}</td><td class="r">${money2(v)}</td><td class="r">${money2(v * 12)}</td></tr>`).join('')}
    <tr><th>Total (CTC)</th><th class="r">${money2(month)}</th><th class="r">${money2(month * 12)}</th></tr></table>`
}

/** Full & final: what is paid and what is recovered */
function settlementTable(f: Record<string, string | null | undefined>): string {
  const pay = settlementLines(f.earnings)
  const cut = settlementLines(f.deductions)
  const tp = pay.reduce((t, l) => t + l.amount, 0)
  const tc = cut.reduce((t, l) => t + l.amount, 0)
  const rows = Math.max(pay.length, cut.length, 1)
  const cell = (l?: { label: string; amount: number }) => (l ? `<td>${esc(l.label)}</td><td class="r">${money2(l.amount)}</td>` : '<td></td><td></td>')
  return `<table class="slip" style="margin:0 0 10px"><tr><th>Paid to the employee</th><th class="r">₹</th><th>Recovered</th><th class="r">₹</th></tr>
    ${Array.from({ length: rows }, (_, i) => `<tr>${cell(pay[i])}${cell(cut[i])}</tr>`).join('')}
    <tr><th>Total</th><th class="r">${money2(tp)}</th><th>Total</th><th class="r">${money2(tc)}</th></tr></table>
    <div class="net" style="margin:0 0 14px"><b>Net ${tp - tc >= 0 ? 'payable' : 'recoverable'}: ₹${money2(Math.abs(tp - tc))}</b></div>`
}

export function printLetters(letters: HrLetter[], company: string, stamp: boolean) {
  const pages = letters.map((l) => {
    const f = l.fields ?? {}
    const body = f.body?.trim() ? f.body : letterText(l.type, l.person_name, f, company)
    const addressed = ADDRESSED[l.type]
    const to = addressed
      ? `<div class="to">To,<br><b>${esc(`${f.title ? `${f.title} ` : ''}${l.person_name}`)}</b>${f.address?.trim() ? `<br>${esc(f.address).replace(/\n/g, '<br>')}` : ''}</div>`
      : `<div class="title" style="text-decoration:none;font-size:14.5px;margin-bottom:10px">TO WHOMSOEVER IT MAY CONCERN</div>`
    const acceptText: Partial<Record<LetterType, string>> = {
      internship_offer: 'I accept the internship on the terms above.',
      offer: 'I accept this offer on the terms above and will join on the date given.',
      appointment: 'I have read and understood the terms of this appointment and accept them.',
      warning: 'I have received this letter.',
      settlement: 'I have received the amount above in full and final settlement, and have no further claim on the company.',
    }
    const accept = acceptText[l.type]
      ? `<div class="accept">${esc(acceptText[l.type])}<br><br>Name: ${esc(l.person_name)} &nbsp;&nbsp; Signature: ____________________ &nbsp;&nbsp; Date: ______________</div>` : ''
    const heading = l.type === 'warning' && (f.letter_kind ?? '').toLowerCase().includes('show') ? 'SHOW-CAUSE NOTICE'
      : l.type === 'increment' ? ((f.change ?? '').toLowerCase().includes('promotion') ? ((f.change ?? '').toLowerCase().includes('increment') ? 'PROMOTION & SALARY REVISION LETTER' : 'PROMOTION LETTER') : 'SALARY INCREMENT LETTER')
      : LETTER_HEADINGS[l.type]
    return `<div class="meta"><span>Ref. No.: <b>${esc(l.ref_no ?? '')}</b></span><span>Date: <b>${esc(dmy(l.issued_on))}</b></span></div>
      <div class="title">${heading}</div>
      ${to}
      ${paras(body)}
      ${l.type === 'offer' ? ctcTable(f) : ''}
      ${l.type === 'settlement' ? settlementTable(f) : ''}
      <div class="sign"><div class="for">For ${esc(company)}</div><div class="gap"></div>
        <div><b>${esc(f.signatory_name?.trim() || 'Authorised Signatory')}</b>${f.signatory_designation?.trim() ? `<br>${esc(f.signatory_designation)}` : ''}</div></div>
      ${accept}`
  })
  openPrint(letters.length === 1 ? `${LETTER_HEADINGS[letters[0].type]} – ${letters[0].person_name}` : 'HR Letters', pages, stamp)
}

const monthLong = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })

function slipPages(slips: SalarySlip[], month: string, daysInMonth: number, company: string, approved: boolean) {
  return slips.map((s) => {
    const deductions = Number(s.advance_cut || 0)
    const leaves = Object.entries(s.count ?? {}).filter(([, n]) => n).map(([code, n]) => `${code} ${n}`).join(', ')
    return `<div class="title">SALARY SLIP · ${esc(monthLong(month).toUpperCase())}</div>
      <table class="slip slip-info">
        <tr><td>Employee name</td><td>${esc(s.name)}</td><td>Month</td><td>${esc(monthLong(month))}</td></tr>
        <tr><td>Designation</td><td>${esc(s.designation ?? '—')}</td><td>Days in month</td><td>${daysInMonth}</td></tr>
        <tr><td>Department</td><td>${esc(s.department ?? '—')}</td><td>Paid days</td><td>${s.pay_days ?? '—'}</td></tr>
        <tr><td>Bank</td><td>${esc(s.bank?.bank_name ?? '—')}</td><td>Account No.</td><td>${esc(s.bank?.account_no ?? '—')}</td></tr>
        <tr><td>IFSC</td><td>${esc(s.bank?.ifsc ?? '—')}</td><td>Attendance</td><td style="font-size:12.5px">${esc(leaves || '—')}</td></tr>
      </table>
      <table class="slip" style="margin-top:14px">
        <tr><th>Earnings</th><th class="r">Amount (₹)</th><th>Deductions</th><th class="r">Amount (₹)</th></tr>
        <tr><td>Basic</td><td class="r">${money2(s.basic ?? 0)}</td><td>Advance recovery</td><td class="r">${money2(deductions)}</td></tr>
        <tr><td>HRA</td><td class="r">${money2(s.hra ?? 0)}</td><td></td><td></td></tr>
        <tr><td>Other allowances</td><td class="r">${money2(s.variable ?? 0)}</td><td></td><td></td></tr>
        <tr><th>Gross earnings</th><th class="r">${money2(s.earned ?? 0)}</th><th>Total deductions</th><th class="r">${money2(deductions)}</th></tr>
      </table>
      <div class="net"><b>Net pay: ₹${money2(s.net ?? 0)}</b><br>${esc(amountWords(s.net ?? 0))}</div>
      <p style="margin-top:10px;font-size:13px">Fixed monthly CTC: ₹${money2(s.ctc)}. Earnings are for the paid days of the month.</p>
      <div class="note">${approved ? 'This is a computer-generated salary slip.' : 'DRAFT – the salary of this month is not approved yet.'}</div>
      <div class="sign"><div class="for">For ${esc(company)}</div><div class="gap"></div><div><b>Authorised Signatory</b></div></div>`
  })
}

const slipsTitle = (slips: SalarySlip[], month: string) => (slips.length === 1 ? `Salary Slip ${monthLong(month)} – ${slips[0].name}` : `Salary Slips ${monthLong(month)}`)

/** Salary slips of an approved month (or a month typed by hand), to print */
export function printSlips(slips: SalarySlip[], month: string, daysInMonth: number, company: string, stamp: boolean, approved: boolean) {
  const pages = slipPages(slips, month, daysInMonth, company, approved)
  openPrint(slips.length === 1 ? `Salary Slip ${monthLong(month)} – ${slips[0].name}` : `Salary Slips ${monthLong(month)}`, pages, stamp)
}

/** Salary slips of a month not approved yet: only looked at in the app, not printed */
export function slipsPreviewHtml(slips: SalarySlip[], month: string, daysInMonth: number, company: string, stamp: boolean) {
  return docHtml(slipsTitle(slips, month), slipPages(slips, month, daysInMonth, company, false), stamp, false)
}
