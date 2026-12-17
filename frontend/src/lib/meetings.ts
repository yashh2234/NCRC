/** The office calendar: meetings and visits */
import { waitingHtml } from './printBack'
import { BASE_URL, getToken, request } from './api'

export type MeetingKind = 'online' | 'office' | 'visit'
export type MeetingLinkType = 'client' | 'inquiry' | 'tender'

export interface Meeting {
  id: number
  title: string
  kind: MeetingKind
  allDay: boolean
  /** ISO, Indian time */
  start: string
  end: string
  /** YYYY-MM-DD of the first day, and of the last day (inclusive) */
  date: string
  endDate: string
  /** HH:mm; '' when all day */
  startTime: string
  endTime: string
  /** "Thu 10 Dec, 11:00 – 12:00" */
  when: string
  location: string
  meetLink: string
  agenda: string
  guests: string
  linkType: MeetingLinkType | null
  linkId: number | null
  linkLabel: string | null
  /** response: for a visit, what each person replied (waiting until they accept or decline); null for other meetings */
  attendees: Array<{ id: number; name: string; response: MeetingResponse | null; responseNote: string }>
  createdBy: { id: number; name: string }
  canEdit: boolean
  /** A site / outstation visit: the people on it accept or decline it */
  needsReply: boolean
  /** The viewer's own reply to a visit they are on (null: not asked) */
  myResponse: MeetingResponse | null
  /** Files attached by the organiser; everyone on the meeting can open them */
  attachments: MeetingFile[]
}

export interface MeetingFile { file: string; name: string; size: number }

export const MEETING_MAX_FILES = 10
export const MEETING_MAX_MB = 20

/** "1.2 MB", "350 KB" */
export const fileSize = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`)

const OPENS_IN_TAB = /\.(pdf|jpe?g|png|gif|webp|txt)$/i

/** PDFs, pictures and text open in a new tab; other files download with their name */
export async function openMeetingFile(meetingId: number, f: MeetingFile): Promise<void> {
  const inTab = OPENS_IN_TAB.test(f.file)
  const w = inTab ? window.open('', '_blank') : null
  if (w) w.document.write(waitingHtml('Opening the file…'))
  try {
    const token = getToken()
    const r = await fetch(`${BASE_URL}/meetings/${meetingId}/attachments/${encodeURIComponent(f.file)}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
    if (!r.ok) throw new Error(r.status === 404 ? 'The file is not on the server.' : 'The file could not be opened.')
    const url = URL.createObjectURL(await r.blob())
    if (w) {
      w.location.href = url
    } else {
      const a = document.createElement('a')
      a.href = url
      a.download = f.name
      document.body.appendChild(a)
      a.click()
      a.remove()
    }
    setTimeout(() => URL.revokeObjectURL(url), 10 * 60_000)
  } catch (e) {
    w?.close()
    window.alert((e as Error).message)
  }
}

async function uploadMeetingFile(meetingId: number, file: File): Promise<Meeting> {
  const body = new FormData()
  body.append('file', file, file.name)
  const token = getToken()
  const r = await fetch(`${BASE_URL}/meetings/${meetingId}/attachments`, {
    method: 'POST', headers: { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body,
  })
  const payload = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(payload.message ?? (r.status === 413 ? 'The file is too large for the server.' : 'Upload failed'))
  return payload.data as Meeting
}

export type MeetingResponse = 'waiting' | 'accepted' | 'declined'

export interface MeetingInput {
  title: string
  kind: MeetingKind
  allDay: boolean
  date: string
  endDate: string
  startTime: string
  endTime: string
  location: string
  meetLink: string
  agenda: string
  guests: string
  linkType: MeetingLinkType | null
  linkId: number | null
  attendees: number[]
  /** Email the calendar invite (online meetings only) */
  email: boolean
}

export interface LinkOption { type: MeetingLinkType; id: number; label: string }

export const MEETING_KINDS: Array<[MeetingKind, string]> = [['online', 'Online meeting'], ['office', 'Office meeting'], ['visit', 'Site / outstation visit']]

/** Colours of the kinds, as on the calendar */
export const KIND_COLORS: Record<MeetingKind, { bg: string; fg: string; dot: string }> = {
  online: { bg: '#e0f2fe', fg: '#075985', dot: '#0284c7' },
  office: { bg: '#ede9fe', fg: '#5b21b6', dot: '#7c3aed' },
  visit: { bg: '#fef3c7', fg: '#92400e', dot: '#d97706' },
}

/** A meeting to open when the Meetings page shows (from a notification or the dashboard) */
export const OPEN_MEETING_KEY = 'open_meeting'

export interface MeetingMail { id: number; subject: string; to: string; status: string; error: string | null; at: string | null }

export const meetingsApi = {
  mails: (id: number) => request<{ data: MeetingMail[] }>(`/meetings/${id}/mails`).then((r) => r.data),
  list: (from: string, to: string) => request<{ data: Meeting[] }>(`/meetings?from=${from}&to=${to}`).then((r) => r.data),
  get: (id: number) => request<{ data: Meeting }>(`/meetings/${id}`).then((r) => r.data),
  create: (data: MeetingInput) => request<{ data: Meeting; note: string | null }>('/meetings', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: number, data: MeetingInput) => request<{ data: Meeting; note: string | null }>(`/meetings/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  respond: (id: number, response: 'accepted' | 'declined', note = '') => request<{ data: Meeting }>(`/meetings/${id}/respond`, { method: 'POST', body: JSON.stringify({ response, note }) }).then((r) => r.data),
  cancel: (id: number) => request<{ message: string }>(`/meetings/${id}`, { method: 'DELETE' }),
  upload: uploadMeetingFile,
  removeFile: (id: number, file: string) => request<{ data: Meeting }>(`/meetings/${id}/attachments/${encodeURIComponent(file)}`, { method: 'DELETE' }).then((r) => r.data),
  linkOptions: (q: string) => request<{ data: LinkOption[] }>(`/meetings/link-options?q=${encodeURIComponent(q)}`).then((r) => r.data),
}

// ─── Dates (all as local YYYY-MM-DD strings; the office is in India) ───

export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const fromYmd = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
export const addDays = (s: string, n: number) => { const d = fromYmd(s); d.setDate(d.getDate() + n); return ymd(d) }
export const todayYmd = () => ymd(new Date())
/** Monday of the week of the day */
export const weekStart = (s: string) => { const d = fromYmd(s); const back = (d.getDay() + 6) % 7; d.setDate(d.getDate() - back); return ymd(d) }
export const monthStart = (s: string) => `${s.slice(0, 7)}-01`
export const addMonths = (s: string, n: number) => { const d = fromYmd(monthStart(s)); d.setMonth(d.getMonth() + n); return ymd(d) }

/** Does the meeting fall on this day? */
export const onDay = (m: Meeting, day: string) => m.date <= day && m.endDate >= day

/** "09:30" → minutes since midnight */
export const minutes = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m }

/** "14:30" → "2:30 pm" */
export function time12(hhmm: string): string {
  if (!hhmm) return ''
  const [h, m] = hhmm.split(':').map(Number)
  return `${((h + 11) % 12) + 1}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`
}
