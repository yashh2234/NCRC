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
  /** This month's salary and its split (only sent to salary approvers) */
  salary?: { monthly: number; basic_pct: number; hra_pct: number; variable_pct: number } | null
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
  relieving: { label: 'Relieving Letter', short: 'Relieving', help: 'Accepts the resignation and relieves the employee from the last working day.' },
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
      // The company's relieving letter format (Relieving_Letter_Format.docx)
      return [
        `Dear ${who},`,
        `This letter is issued to formally confirm that we have received your resignation and the same has been accepted by the management of ${company}.`,
        `This is to confirm that you were employed with the Company from ${longDate(f.joining_date)}. Pursuant to the acceptance of your resignation, you are hereby relieved from all your duties and responsibilities with effect from the close of business hours on ${longDate(f.last_working_day)}.`,
        `We acknowledge and appreciate the services and contributions made by you during your tenure with the Company.`,
        `We further confirm that you have completed the necessary handover of your duties and the applicable exit formalities, including the return of Company assets, wherever applicable.`,
        `We wish you every success and all the very best in your future career and endeavours.`,
      ].join('\n\n')
    case 'offer':
      // The company's offer letter format (Offer_Letter.docx)
      return [
        `Dear ${who},`,
        `We are pleased to inform you that ${company}, Jaipur, is offering you an opportunity to join our organization.`,
        `Your employment shall be subject to the following terms and conditions:`,
        `1. Designation and Responsibilities: You will be appointed to ${f.designation?.trim() ? `the position of ${f.designation.trim()}` : 'a position as decided by the company'}. You will be responsible for performing all duties and responsibilities assigned to you with honesty, dedication and professional efficiency.`,
        `2. Salary and Allowances: The detailed structure of your salary and allowances will be mentioned in your Appointment Letter. All applicable statutory deductions shall be made in accordance with prevailing government rules and regulations.`,
        `3. Provident Fund (PF) and Employee State Insurance (ESI): You shall be provided with PF and ESI benefits, subject to applicable statutory provisions and eligibility. Employee contributions shall be deducted as per applicable rules.`,
        `4. Working Hours: The company's daily working hours shall be ${blank(f.working_hours, '08 (Eight) hours')} per day. You are required to follow the office timings, attendance rules and all work-related instructions prescribed by the company.`,
        `5. Leave and Holidays: You shall be entitled to leave and holidays in accordance with the company's leave policy and applicable labour laws.`,
        `6. Confidentiality and Discipline: You shall maintain strict confidentiality regarding all company documents, client information, technical details and other business-related information. You must follow all company policies, rules and disciplinary guidelines.`,
        `7. Performance and Responsibilities: Your work and performance shall be reviewed periodically by the management. You may also be assigned additional duties and responsibilities as per the company's requirements.`,
        `8. Termination of Employment: Either party may terminate the employment by providing ${blank(f.notice_period, 'one month')}'s prior written notice or payment in lieu of the notice period, subject to company policy and applicable laws.`,
        `9. Acceptance of Offer: You are requested to carefully read the terms and conditions of this offer letter and return a duly signed copy${f.accept_by ? ` by ${longDate(f.accept_by)}` : ''} as confirmation of your acceptance.`,
        `We believe that your dedication, hard work and professional skills will contribute positively to the growth of our organization.`,
        `We wish you a successful and rewarding career with ${company}.`,
      ].join('\n\n')
    case 'appointment': {
      // The company's appointment letter format (Appointment_Letter.docx); [Salary table] is printed as the table
      const gross = monthlySalary(f)
      return [
        `Dear ${who},`,
        `We are pleased to inform you that, following your successful selection, you are hereby appointed as ${blank(f.designation)} at ${company}, subject to the terms and conditions mentioned below.`,
        `1. Appointment & Joining\nYour appointment shall be effective from ${longDate(f.joining_date)}. You shall be responsible for performing all duties and responsibilities assigned to you with honesty, dedication, professionalism and efficiency.`,
        `2. Salary & Remuneration\nYour gross monthly salary shall be ₹${gross ? money2(gross) : '__________'} (${gross ? amountWords(gross) : 'Rupees __________ Only'}). The salary structure is as follows:`,
        SALARY_TABLE,
        `Variable Pay shall be payable in accordance with the company's policies, performance evaluation and applicable conditions.`,
        `3. Provident Fund (PF) & Employee State Insurance (ESI)\nEPF and ESI deductions shall be made from the employee's salary in accordance with applicable labour laws and statutory provisions. Both employee and employer contributions towards EPF and ESI shall be governed by the applicable statutory rules.`,
        `4. Working Hours\nThe normal working hours of the company shall be ${blank(f.working_hours, '08 hours')} per day. You shall be required to follow the working schedule, attendance rules and workplace instructions prescribed by the company.`,
        `5. Probation Period\nThe initial ${blank(f.probation, '03 months')} of your employment shall be considered a probation period. During this period, your performance, conduct and work efficiency will be evaluated. Your employment shall be confirmed by the company based on satisfactory performance.`,
        `6. Leave & Attendance\nYou shall be entitled to leave in accordance with the company's leave policy and applicable labour laws. Compliance with attendance rules, punctuality and working hours shall be mandatory.`,
        `7. Confidentiality & Company Property\nYou shall maintain strict confidentiality regarding all business information, company documents, client details and other confidential information. You shall not disclose or misuse any confidential information or company property without proper authorization.`,
        `8. Notice Period & Termination\nIn case of resignation or termination of employment, either party shall provide ${blank(f.notice_period, 'one month')}'s prior written notice or payment in lieu of the notice period, in accordance with company policy and applicable laws.`,
        `9. Company Rules & Discipline\nYou shall comply with all rules, regulations, policies, instructions and the code of conduct issued by the company from time to time. Any misconduct, negligence or violation of company policies may result in appropriate disciplinary action.`,
        `We expect you to perform your duties with utmost sincerity, dedication and commitment and contribute positively towards the growth and success of the organization.`,
        `We wish you a successful and rewarding career with ${company}.`,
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

/** A paragraph that is only this is printed as the appointment letter's salary table */
export const SALARY_TABLE = '[Salary table]'

/** Appointment letter: the gross monthly salary (older letters kept a yearly CTC) */
export function monthlySalary(f: Record<string, string | null | undefined>): number {
  const n = (v: string | null | undefined) => Number(String(v ?? '').replace(/[^0-9.]/g, '')) || 0
  return n(f.monthly_salary) || Math.round(n(f.ctc) / 12 * 100) / 100
}

/** "40 / 20" → Basic 40 %, HRA 20 %, the rest variable pay */
function salarySplit(f: Record<string, string | null | undefined>): { basic: number; hra: number; variable: number } {
  const [b, h] = String(f.basic_pct ?? '').split('/').map((x) => Number(x.replace(/[^0-9.]/g, '')))
  const basic = b > 0 && b <= 100 ? b : 40
  const hra = h >= 0 && h <= 100 - basic && String(f.basic_pct ?? '').includes('/') ? h : 20
  return { basic, hra, variable: Math.max(0, 100 - basic - hra) }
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
  .toolbar .seg { display: inline-flex; gap: 0; align-items: center; margin-left: 8px; }
  .toolbar .seg b { font-weight: 600; margin-right: 8px; opacity: .85; }
  .toolbar .seg button { background: #334155; border-radius: 0; padding: 8px 12px; }
  .toolbar .seg button:first-of-type { border-radius: 6px 0 0 6px; }
  .toolbar .seg button:last-of-type { border-radius: 0 6px 6px 0; }
  .toolbar .seg button.on { background: #fff; color: #092765; }
  #src { display: none; }
  .page { position: relative; width: 210mm; height: 297mm; margin: 16px auto; background: #fff; overflow: hidden; box-shadow: 0 2px 12px rgba(0,0,0,.18); page-break-after: always; break-after: page; }
  .page:last-child { page-break-after: auto; break-after: auto; }
  .hdr { position: absolute; top: 0; left: 0; width: 100%; }
  .wm { position: absolute; left: 27%; top: 34%; width: 49%; z-index: 0; }
  .ftr { position: absolute; bottom: 0; left: 0; width: 100%; }
  .stamp { position: absolute; left: 150px; top: 34px; width: 112px; z-index: 2; opacity: .92; pointer-events: none; }
  .content { position: absolute; top: 180px; left: 96px; right: 96px; bottom: 150px; z-index: 1; }
  .in { display: flex; flex-direction: column; height: 100%; }
  .measuring .in { height: auto; }
  .measuring .sign { margin-top: 0 !important; }
  .pno { position: absolute; right: 96px; bottom: 128px; font-size: 11px; color: #6A7889; z-index: 1; }
  .meta { display: flex; justify-content: space-between; margin-bottom: 22px; color: #14213D; }
  .title { text-align: center; font-weight: 700; color: #092765; letter-spacing: .08em; margin: 0 0 22px; font-size: 16px; }
  .title::after { content: ''; display: block; width: 56px; height: 3px; background: #D30202; margin: 6px auto 0; border-radius: 2px; }
  .to { margin-bottom: 14px; }
  .subject { font-weight: 700; color: #092765; }
  p { margin: 0 0 12px; text-align: justify; }
  .clause { display: block; font-weight: 700; color: #092765; text-align: left; }
  b.lead { color: #092765; }
  .sign { position: relative; margin-top: auto; padding-top: 18px; }
  .sign .for { font-weight: bold; color: #092765; }
  .sign .gap { height: 64px; }
  .sign .gap-s { height: 26px; }
  .sign .sl { margin-top: 8px; }
  /* Offer / relieving: the signature is written on a line, so the stamp goes to the right of the lines */
  .sign.side .stamp { left: 360px; top: 30px; }
  .facts > div { margin-bottom: 6px; }
  .facts { margin-bottom: 14px; }
  table.slip.salary { width: 86%; margin-left: auto !important; margin-right: auto !important; }
  table.slip.salary tr:first-child th { background: #1F4E79; border-color: #1F4E79; }
  table.slip.salary tr:last-child th { background: #D9EAF7; color: #000; }
  .accept { margin-top: 18px; padding-top: 10px; border-top: 1px dashed #777; font-size: 14px; }
  .accept .acc-h { font-weight: 700; color: #092765; letter-spacing: .06em; margin-bottom: 6px; }
  .accept .acc-row { display: flex; justify-content: space-between; gap: 16px; margin-top: 22px; }
  .accept .acc-lines { margin-top: 18px; display: grid; gap: 10px; }
  table.slip { width: 100%; border-collapse: collapse; font-size: 14px; }
  table.slip td, table.slip th { border: 1px solid #D5DCE4; padding: 5px 8px; }
  table.slip th { background: #F1F4F8; color: #092765; text-align: left; }
  table.slip tr:first-child th { background: #092765; color: #fff; border-color: #092765; }
  table.slip td.r, table.slip th.r { text-align: right; }
  .slip-info td:nth-child(odd) { width: 22%; background: #f6f7f9; font-weight: bold; }
  .net { margin-top: 12px; padding: 8px 10px; border: 1.5px solid #000; font-size: 15px; }
  .note { margin-top: 16px; font-size: 12.5px; color: #333; text-align: center; }
  @media print { html, body { background: #fff; } .toolbar { display: none; } .page { margin: 0; box-shadow: none; } .pno { color: #6A7889; } }
`

/**
 * Runs in the print window: puts each letter's blocks on A4 letterhead pages, so nothing is cut off.
 * auto: one page if it fits, else as many as needed (a block is never split); '1': all on one page, made
 * smaller when it does not fit; '2': spread over two pages at the best break, made smaller if needed.
 * Every page has the full letterhead, and "Page 1 of 2" when a letter has more than one.
 */
function layoutPages(mode: string): void {
  const out = document.getElementById('pages') as HTMLElement
  const chrome = (document.getElementById('chrome') as HTMLTemplateElement).innerHTML
  out.innerHTML = ''
  let total = 0
  const makePage = () => {
    const pg = document.createElement('div')
    pg.className = 'page'
    pg.innerHTML = `${chrome}<div class="content"><div class="in"></div></div><div class="pno"></div>`
    out.appendChild(pg)
    return pg
  }
  document.querySelectorAll<HTMLElement>('#src > .letter').forEach((letter) => {
    const blocks = Array.from(letter.children) as HTMLElement[]
    // Measure every block at full size on a page of its own
    const probe = makePage()
    probe.classList.add('measuring')
    const avail = (probe.querySelector('.content') as HTMLElement).clientHeight
    const box = probe.querySelector('.in') as HTMLElement
    const hs = blocks.map((b) => {
      const c = b.cloneNode(true) as HTMLElement
      box.appendChild(c)
      const cs = getComputedStyle(c)
      const h = c.getBoundingClientRect().height + (parseFloat(cs.marginTop) || 0) + (parseFloat(cs.marginBottom) || 0)
      box.removeChild(c)
      return h
    })
    out.removeChild(probe)
    const sum = (a: number, b: number) => hs.slice(a, b).reduce((t, h) => t + h, 0)
    let groups: Array<[number, number]> = []
    if (mode === '1' || blocks.length < 2) groups = [[0, blocks.length]]
    else if (mode === '2') {
      let best = 1
      let bestMax = Infinity
      for (let k = 1; k < blocks.length; k++) {
        const m = Math.max(sum(0, k), sum(k, blocks.length))
        if (m < bestMax) { bestMax = m; best = k }
      }
      groups = [[0, best], [best, blocks.length]]
    } else {
      const pack = (cap: number) => {
        const gs: Array<[number, number]> = []
        let start = 0
        let used = 0
        hs.forEach((h, i) => {
          if (i > start && used + h > cap) { gs.push([start, i]); start = i; used = 0 }
          used += h
        })
        gs.push([start, blocks.length])
        return gs
      }
      groups = pack(avail)
      // A page saved by making the text a little smaller (to 90 %): e.g. only the signature left for the last page
      const tighter = pack(avail / 0.9)
      if (tighter.length < groups.length) groups = tighter
    }
    // '2' and a letter of more than one page in auto: the same size on every page
    const need = Math.max(...groups.map(([a, b]) => sum(a, b)))
    const scale = need > avail ? (avail / need) * 0.99 : 1
    groups.forEach(([a, b], i) => {
      const pg = makePage()
      const inner = pg.querySelector('.in') as HTMLElement
      blocks.slice(a, b).forEach((bl) => inner.appendChild(bl.cloneNode(true)))
      if (scale < 1) {
        inner.style.setProperty('zoom', String(scale))
        inner.style.height = `${avail / scale}px`
      }
      if (groups.length > 1) (pg.querySelector('.pno') as HTMLElement).textContent = `Page ${i + 1} of ${groups.length}`
    })
    total += groups.length
  })
  const count = document.getElementById('pcount')
  if (count) count.textContent = `${total} page${total === 1 ? '' : 's'}`
  document.querySelectorAll<HTMLElement>('[data-pages]').forEach((b) => b.classList.toggle('on', b.dataset.pages === mode))
}

/** The pages on the letterhead as one HTML document; `toolbar`: the Print bar (not in an in-app preview) */
function docHtml(title: string, pages: string[], stamp: boolean, toolbar: boolean) {
  const img = (name: string) => `${window.location.origin}/letterhead/${name}`
  const chrome = `<img class="hdr" src="${img('header.jpg')}" alt=""><img class="wm" src="${img('watermark.jpg')}" alt=""><img class="ftr" src="${img('footer.jpg')}" alt="">`
  // The stamp goes once, beside the signature (not on every page)
  const signed = (p: string) => (stamp ? p.replace(/<div class="sign( [^"]*)?">/, (m) => `${m}<img class="stamp" src="${img('stamp.png')}" alt="">`) : p)
  const bar = `<div class="toolbar"><button type="button" onclick="window.print()">Print / Save as PDF</button>
    <span class="seg"><b>Pages:</b><button type="button" data-pages="auto" onclick="setPages('auto')">Auto</button><button type="button" data-pages="1" onclick="setPages('1')">Fit on 1 page</button><button type="button" data-pages="2" onclick="setPages('2')">2 pages</button></span>
    <span id="pcount"></span><span>A4, margins: none.</span></div>`
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title>${INTER_LINK}<style>${CSS}</style></head><body>
    ${toolbar ? bar : ''}
    <template id="chrome">${chrome}</template>
    <div id="src">${pages.map((p) => `<div class="letter">${signed(p)}</div>`).join('')}</div>
    <div id="pages"></div>
    <script>
      var layoutPages = ${layoutPages.toString()};
      var pagesMode = 'auto';
      function setPages(m) { pagesMode = m; layoutPages(m); }
      layoutPages(pagesMode);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { layoutPages(pagesMode); });
      window.addEventListener('load', function () { layoutPages(pagesMode); });
    </script>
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

/**
 * The letter text as paragraphs. "1. Heading" on its own line above the text is printed as a bold heading,
 * "1. Heading: text" with the heading in bold, and a [Salary table] paragraph as the appointment salary table.
 */
function paras(text: string, f: Record<string, string | null | undefined> = {}): string {
  return text.split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean).map((t) => {
    if (t === SALARY_TABLE) return salaryTable(f)
    const lines = t.split('\n')
    if (/^\d+\.\s/.test(lines[0]) && lines.length > 1 && lines[0].length <= 80) {
      return `<p><span class="clause">${esc(lines[0])}</span>${lines.slice(1).map(esc).join('<br>')}</p>`
    }
    const lead = /^(\d+\.\s[^:\n]{3,70}:)\s*/.exec(t)
    if (lead) return `<p><b class="lead">${esc(lead[1])}</b> ${esc(t.slice(lead[0].length)).replace(/\n/g, '<br>')}</p>`
    return `<p>${esc(t).replace(/\n/g, '<br>')}</p>`
  }).join('')
}

/** Appointment letter: the gross monthly salary split into Basic, HRA and Variable Pay */
function salaryTable(f: Record<string, string | null | undefined>): string {
  const gross = monthlySalary(f)
  const s = salarySplit(f)
  const amt = (pct: number) => (gross ? `₹${money2(Math.round(gross * pct) / 100)}` : '₹__________')
  const basic = gross ? Math.round(gross * s.basic) / 100 : 0
  const hra = gross ? Math.round(gross * s.hra) / 100 : 0
  return `<table class="slip salary" style="margin:0 0 12px"><tr><th>Salary Components</th><th class="r">Monthly Amount</th></tr>
    <tr><td>Basic Salary (${s.basic}%)</td><td class="r">${amt(s.basic)}</td></tr>
    <tr><td>HRA (${s.hra}%)</td><td class="r">${amt(s.hra)}</td></tr>
    <tr><td>Variable Pay (${s.variable}%)</td><td class="r">${gross ? `₹${money2(Math.round((gross - basic - hra) * 100) / 100)}` : '₹__________'}</td></tr>
    <tr><th>Total Gross Monthly Salary</th><th class="r">${gross ? `₹${money2(gross)}` : '₹__________'}</th></tr></table>`
}
const dmy = (iso: string | null | undefined) => (iso ? iso.slice(0, 10).split('-').reverse().join('.') : '')
/** The company's formats write the date as 28/12/2026 */
const slashDate = (iso: string | null | undefined) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '')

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
      warning: 'I have received this letter.',
      settlement: 'I have received the amount above in full and final settlement, and have no further claim on the company.',
    }
    const who = `${f.title ? `${f.title} ` : ''}${l.person_name}`
    const heading = l.type === 'warning' && (f.letter_kind ?? '').toLowerCase().includes('show') ? 'SHOW-CAUSE NOTICE'
      : l.type === 'increment' ? ((f.change ?? '').toLowerCase().includes('promotion') ? ((f.change ?? '').toLowerCase().includes('increment') ? 'PROMOTION & SALARY REVISION LETTER' : 'PROMOTION LETTER') : 'SALARY INCREMENT LETTER')
      : LETTER_HEADINGS[l.type]
    const signName = f.signatory_name?.trim() ?? ''
    const signDesig = f.signatory_designation?.trim() ?? ''
    const forCo = `<div class="for">For ${esc(company.toUpperCase())}</div>`
    const date = esc(slashDate(l.issued_on))

    // Offer, appointment and relieving letters: the company's own formats (the Word files), line for line
    if (l.type === 'offer') {
      const bodyHtml = paras(body, f)
        .replace(`Dear ${esc(who)},`, `Dear <b>${esc(who)},</b>`)
        .replace(`${esc(company)}, Jaipur`, `<b>${esc(company)}, Jaipur</b>`)
      return `<div class="title">${heading}</div>
        <div class="meta"><span><b>Date:</b> ${date}</span></div>
        <div class="to"><b>To,</b><br><b>${esc(who)}</b>${f.address?.trim() ? `<br>${esc(f.address).replace(/\n/g, '<br>')}` : ''}</div>
        <p class="subject">Subject: Offer of Employment</p>
        ${bodyHtml}
        <div class="sign side">${forCo}<div class="gap-s"></div>
          <div>Authorized Signature: ______________________</div>
          <div class="sl">${esc(signName || '______________________')}</div>
          ${signDesig ? `<div>${esc(signDesig)}</div>` : ''}<div>Jaipur, Rajasthan</div></div>
        <div class="accept"><div class="acc-h">EMPLOYEE ACCEPTANCE</div>
          I, ${esc(who)}, hereby confirm that I have read, understood and accepted all the terms and conditions mentioned in this offer letter.
          <div class="acc-lines"><span>Employee Signature: ______________________</span><span>Date: ______________________</span></div></div>`
    }
    if (l.type === 'appointment') {
      return `<div class="title">${heading}</div>
        <div class="meta"><span><b>Letter No.:</b> ${esc(l.ref_no ?? '')}</span><span><b>Date:</b> ${date}</span></div>
        <div class="to">To,<br><b>${esc(who)}</b><br>Address: ${f.address?.trim() ? esc(f.address).replace(/\n/g, '<br>') : '______________________________________'}</div>
        <p class="subject">Subject: Appointment Letter</p>
        ${paras(body, f)}
        <div class="sign">${forCo}<div>Jaipur, Rajasthan</div><div class="gap"></div>
          <div>Authorized Signatory</div><div><b>${esc(signName || '______________________')}</b></div>${signDesig ? `<div>${esc(signDesig)}</div>` : ''}</div>
        <div class="accept"><div class="acc-h">EMPLOYEE ACCEPTANCE</div>
          I, ${esc(who)}, hereby acknowledge that I have read, understood and accepted all the terms and conditions mentioned in this appointment letter.
          <div class="acc-lines"><span>Employee's Signature: ______________________________</span><span>Name: ${esc(who)}</span><span>Date: ______________________________</span></div></div>`
    }
    if (l.type === 'relieving') {
      return `<div class="title">${heading}</div>
        <div class="facts">
          <div><b>Date:</b> ${date}</div>
          <div><b>Employee Name:</b> ${esc(who)}</div>
          <div><b>Designation:</b> ${esc(blank(f.designation))}</div>
          ${f.employee_id?.trim() ? `<div><b>Employee ID:</b> ${esc(f.employee_id.trim())}</div>` : ''}
          <div><b>Subject:</b> Acceptance of Resignation and Relieving from Services</div>
        </div>
        ${paras(body, f)}
        <div class="sign side"><div>Yours sincerely,</div><div class="for" style="margin-top:12px">For ${esc(company.toUpperCase())}</div>
          <div>Authorized Signatory</div>
          <div class="sl">Name: ${esc(signName || '__________________________')}</div>
          <div class="sl">Designation: ${esc(signDesig || '_____________________')}</div>
          <div class="sl">Signature: _______________________</div>
          ${stamp ? '' : '<div class="sl">Company Seal</div>'}</div>`
    }

    const accept = acceptText[l.type]
      ? `<div class="accept">${esc(acceptText[l.type])}<br><br>Name: ${esc(l.person_name)} &nbsp;&nbsp; Signature: ____________________ &nbsp;&nbsp; Date: ______________</div>` : ''
    const meta = `<div class="meta"><span>Ref. No.: <b>${esc(l.ref_no ?? '')}</b></span><span>Date: <b>${esc(dmy(l.issued_on))}</b></span></div>`
    const signer = `<b>${esc(signName || 'Authorised Signatory')}</b>${signDesig ? `<br>${esc(signDesig)}` : ''}`
    return `${meta}<div class="title">${heading}</div>
      ${to}
      ${paras(body, f)}
      ${l.type === 'settlement' ? settlementTable(f) : ''}
      <div class="sign"><div class="for">For ${esc(company)}</div><div class="gap"></div>
        <div>${signer}</div></div>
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
