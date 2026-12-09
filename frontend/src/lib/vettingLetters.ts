/**
 * Business → Dispatch Letter: letters asking a college to vet structural designs and drawings.
 * One project prints as "label : value" lines, two or more as a table (the two layouts of the Word template).
 */
import { request } from './api'

export interface VettingProject {
  name: string
  contractor: string
  department: string
  structure: string
  /** Lines taken out of this project: not shown and not printed */
  hidden?: OptionalField[]
}

/** Project lines that can be taken out of a letter */
export type OptionalField = 'contractor' | 'department' | 'structure'
export const OPTIONAL_FIELDS: OptionalField[] = ['contractor', 'department', 'structure']

/** The line is in the letter (not taken out) */
export const shown = (p: VettingProject, key: OptionalField) => !(p.hidden ?? []).includes(key)

export interface Enclosure {
  text: string
  on: boolean
}

/** vetting: letter to a college for vetting designs; standard: plain letter (subject, reference, body) */
export type LetterKind = 'vetting' | 'standard'
export const LETTER_KINDS: Array<{ kind: LetterKind; label: string; hint: string }> = [
  { kind: 'vetting', label: 'Vetting letter', hint: 'To a college for vetting structural designs and drawings (projects, enclosures)' },
  { kind: 'standard', label: 'Standard letter', hint: 'Any letter on the letterhead: To, Subject, Reference, body, Authorized Signatory' },
]

export interface VettingLetterInput {
  kind: LetterKind
  /** Standard letter: "Reference:" line under the subject (not printed when empty) */
  reference: string
  /** Standard letter: "Respected Sir," */
  salutation: string
  /** Standard letter: the text, paragraphs separated by an empty line */
  body: string
  ref_no: string
  letter_date: string
  to_address: string
  kind_attn: string
  /** "Sub.:" line typed by hand; empty = made from the projects (letterSubject) */
  subject: string
  projects: VettingProject[]
  enclosures: Enclosure[]
  signatory_name: string
  signatory_designation: string
  signatory_mobile: string
  /** false = the mobile number is kept but not printed */
  show_mobile: boolean
}

export interface VettingLetter extends VettingLetterInput {
  id: number
  updated_at: string | null
  updated_by: string | null
}

/** The two people who sign dispatch letters (Name dropdown) */
export const SIGNATORIES = [
  { name: 'Mr. Omendra Gupta', designation: 'Partner', mobile: '8824311122' },
  { name: 'Mr. Saksham Gupta', designation: 'Partner', mobile: '' },
]

export const DEFAULT_TO = [
  'The Principal',
  'Engineering College Bharatpur (formerly Government Engineering College, Bharatpur)',
  'Village Shyorana, NH-11, Bharatpur, Rajasthan – 321303',
].join('\n')

export const DEFAULT_ATTN = 'Head of Department / Professor-in-Charge (Consultancy), Department of Civil Engineering'

/** Enclosures of a letter for one project (template A) */
export const SINGLE_ENCLOSURES: Enclosure[] = [
  { text: 'Structural design calculations / design basis report – 1 set', on: true },
  { text: 'Structural drawings (GA, foundation, column, beam, slab details) – sheets', on: true },
  { text: 'Architectural drawings', on: true },
  { text: 'Soil investigation report (SBC)', on: false },
  { text: 'Soft copy of analysis model (STAAD / ETABS) – on request', on: false },
]

/** Enclosures of a letter for several projects (template B) */
export const MULTI_ENCLOSURES: Enclosure[] = [
  { text: 'Design calculations and drawings of each project as per the list above, in separate folders', on: true },
  { text: 'Soil investigation report(s), where applicable', on: true },
  { text: 'Soft copy of analysis model(s) – on request', on: true },
]

export const emptyProject = (): VettingProject => ({ name: '', contractor: '', department: '', structure: '' })

export function emptyLetter(): VettingLetterInput {
  return {
    kind: 'vetting',
    reference: '',
    salutation: '',
    body: '',
    ref_no: '',
    letter_date: new Date().toISOString().slice(0, 10),
    to_address: DEFAULT_TO,
    kind_attn: DEFAULT_ATTN,
    subject: '',
    projects: [emptyProject()],
    enclosures: SINGLE_ENCLOSURES.map((e) => ({ ...e })),
    signatory_name: 'Mr. Omendra Gupta',
    signatory_designation: 'Partner',
    signatory_mobile: '8824311122',
    show_mobile: true,
  }
}

/** A new standard letter: no projects, enclosures or signatory lines (its signature is fixed) */
export function emptyStandardLetter(): VettingLetterInput {
  return {
    ...emptyLetter(),
    kind: 'standard',
    to_address: '',
    kind_attn: '',
    salutation: 'Respected Sir,',
    projects: [],
    enclosures: [],
    signatory_name: '',
    signatory_designation: '',
    signatory_mobile: '',
  }
}

/** Projects with something typed in */
export const filledProjects = (l: Pick<VettingLetterInput, 'projects'>) =>
  l.projects.filter((p) => p.name.trim() || p.contractor.trim() || p.department.trim() || p.structure.trim())

/** "Sub.:" line made from the projects: the project's name, or how many projects */
export function autoSubject(l: Pick<VettingLetterInput, 'projects'>): string {
  const list = filledProjects(l)
  if (list.length > 1) return `Request for Vetting of Structural Design and Drawings of ${list.length} Projects (details below)`
  const name = list[0]?.name.trim()
  return `Request for Vetting of Structural Design and Drawings${name ? ` – ${name}` : ''}`
}

/** "Sub.:" line: as typed, else made from the projects */
export const letterSubject = (l: Pick<VettingLetterInput, 'projects'> & { subject?: string }): string =>
  l.subject?.trim() || autoSubject(l)

/** 2026-12-08 → 08/12/2026 */
export const dmy = (iso: string) => {
  const m = (iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso || ''
}

export const vettingApi = {
  list: () => request<{ data: VettingLetter[] }>('/vetting-letters').then((r) => r.data),
  get: (id: number) => request<{ data: VettingLetter }>(`/vetting-letters/${id}`).then((r) => r.data),
  create: (data: VettingLetterInput) => request<{ data: VettingLetter }>('/vetting-letters', { method: 'POST', body: JSON.stringify(data) }).then((r) => r.data),
  update: (id: number, data: VettingLetterInput) => request<{ data: VettingLetter }>(`/vetting-letters/${id}`, { method: 'PUT', body: JSON.stringify(data) }).then((r) => r.data),
  remove: (id: number) => request<{ message: string }>(`/vetting-letters/${id}`, { method: 'DELETE' }),
  nextNumber: () => request<{ data: string }>('/vetting-letters/next-number').then((r) => r.data),
}
