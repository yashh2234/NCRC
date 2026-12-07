import { RATE_LIST } from '../data/rateList'
import { dateTimeOf } from './time'

/** Call pipeline, in order. Keep in sync with Inquiry::STATUSES in the backend. */
export const INQUIRY_STATUSES = [
  { key: 'new', label: 'New', background: '#f1f5f9', color: '#475569' },
  { key: 'no_answer', label: 'Called – No Answer', background: '#fef3c7', color: '#b45309' },
  { key: 'interested', label: 'Called – Interested', background: '#dbeafe', color: '#1d4ed8' },
  { key: 'follow_up', label: 'Follow-up', background: '#ede9fe', color: '#6d28d9' },
  { key: 'quotation_sent', label: 'Quotation Sent', background: '#cffafe', color: '#0e7490' },
  { key: 'won', label: 'Converted', background: '#dcfce7', color: '#15803d' },
  { key: 'lost', label: 'Not Interested', background: '#fee2e2', color: '#b91c1c' },
] as const

export type InquiryStatus = typeof INQUIRY_STATUSES[number]['key']

/** Statuses that close an inquiry (no more follow-ups expected). */
export const CLOSED_STATUSES: InquiryStatus[] = ['won', 'lost']

export function statusInfo(status: string) {
  return INQUIRY_STATUSES.find((s) => s.key === status) ?? INQUIRY_STATUSES[0]
}

/** Work categories = the sample test categories used in Client Registration. */
export const WORK_CATEGORIES: string[] = RATE_LIST.map((c) => c.category)

/** Where enquiries come from. Keep in sync with Inquiry::SOURCES in the backend. */
export const ENQUIRY_SOURCES = [
  'Website', 'Phone Call', 'WhatsApp', 'Email', 'LinkedIn', 'Instagram / Facebook', 'Google Search / Maps', 'Reference',
  'Existing Client', 'Walk-in', 'Tender / Government Portal', 'IndiaMART / Justdial', 'Exhibition / Event', 'Site Visit / Field Staff', 'Other',
]

/** Question for the detail box of sources that need one */
export const SOURCE_DETAIL: Record<string, string> = {
  Reference: 'Referred by',
  'Tender / Government Portal': 'Portal name',
  'Exhibition / Event': 'Event name',
  'Site Visit / Field Staff': 'Staff / site',
  Other: 'Which source',
}

export interface InquiryActivity {
  id: number
  status: InquiryStatus | null
  remark: string | null
  next_follow_up: string | null
  assigned_to_name: string | null
  user_name: string | null
  created_at: string | null
}

export interface Inquiry {
  id: number
  inquiry_no: string
  client_name: string
  mobile_no: string
  email: string
  source: string
  source_detail: string
  location: string
  budget: string
  company: InquiryCompany
  gst: InquiryGst
  work_categories: string[]
  notes: string
  status: InquiryStatus
  next_follow_up: string | null
  received_date: string | null
  assigned_to: number | null
  /** Everyone it is handed over to */
  assigned_ids: number[]
  /** All their names, "Rohit, Pawan" */
  assigned_to_name: string | null
  created_by_name: string | null
  created_at: string | null
  updated_at: string | null
  activities?: InquiryActivity[]
}

/** Which company the enquiry is for */
export type InquiryCompany = 'llp' | 'pvt'
/** Whether the rate / budget includes GST */
export type InquiryGst = 'excluded' | 'included'
export const INQUIRY_COMPANIES: { value: InquiryCompany; label: string; short: string }[] = [
  { value: 'llp', label: 'NCS LLP', short: 'LLP' },
  { value: 'pvt', label: 'NCRC Pvt Ltd', short: 'Pvt Ltd' },
]
export const INQUIRY_GST: { value: InquiryGst; label: string; short: string }[] = [
  { value: 'excluded', label: 'GST Excluded', short: 'excl. GST' },
  { value: 'included', label: 'GST Included', short: 'incl. GST' },
]
export const companyShort = (c: InquiryCompany | undefined) => INQUIRY_COMPANIES.find((x) => x.value === c)?.short ?? 'LLP'
export const gstShort = (g: InquiryGst | undefined) => INQUIRY_GST.find((x) => x.value === g)?.short ?? 'excl. GST'

export interface InquiryInput {
  client_name: string
  mobile_no: string
  email: string
  source: string
  source_detail: string
  location: string
  budget: string
  company: InquiryCompany
  gst: InquiryGst
  work_categories: string[]
  notes: string
  assigned_ids: number[]
  status: InquiryStatus
  next_follow_up: string | null
}

export interface InquiryCallInput {
  status: InquiryStatus
  remark: string
  next_follow_up: string | null
  assigned_ids: number[]
}

export function todayIso(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** 'overdue' | 'today' | null for an open inquiry's next follow-up date. */
export function followUpState(inquiry: Pick<Inquiry, 'status' | 'next_follow_up'>): 'overdue' | 'today' | null {
  if (!inquiry.next_follow_up || CLOSED_STATUSES.includes(inquiry.status)) return null
  const today = todayIso()
  if (inquiry.next_follow_up < today) return 'overdue'
  if (inquiry.next_follow_up === today) return 'today'
  return null
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '-'
  const d = new Date(value.length === 10 ? `${value}T00:00:00` : value)
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '-'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return value
  return dateTimeOf(d)
}
