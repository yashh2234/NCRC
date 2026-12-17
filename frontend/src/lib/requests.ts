/** Requests to the manager (or whoever handles it): types, API calls and labels */
import { BASE_URL, getToken, request } from './api'
import { waitingHtml } from './printBack'

export type RequestStatus = 'pending' | 'approved' | 'rejected' | 'done' | 'cancelled'
export type RequestCategory = 'item' | 'purchase' | 'advance' | 'it' | 'travel' | 'document' | 'other'

/** Keep in sync with StaffRequest::CATEGORIES */
export const REQUEST_CATEGORIES: Record<RequestCategory, string> = {
  item: 'Item / material', purchase: 'Purchase', advance: 'Salary advance / money', it: 'Computer / IT',
  travel: 'Travel / vehicle', document: 'Document / letter', other: 'Other',
}

export const REQUEST_STATUS: Record<RequestStatus, { label: string; color: string; background: string }> = {
  pending: { label: 'Waiting', color: '#b45309', background: '#fef3c7' },
  approved: { label: 'Approved', color: '#1d4ed8', background: '#dbeafe' },
  rejected: { label: 'Rejected', color: '#b91c1c', background: '#fee2e2' },
  done: { label: 'Done', color: '#15803d', background: '#dcfce7' },
  cancelled: { label: 'Cancelled', color: '#64748b', background: '#f1f5f9' },
}

export interface RequestFile { file: string; name: string; size: number }

export interface StaffRequest {
  id: number
  request_no: string
  category: RequestCategory
  title: string
  details: string
  amount: number | null
  needed_by: string | null
  priority: 'normal' | 'urgent'
  status: RequestStatus
  reply: string
  raised_by: number
  raised_by_name: string | null
  assigned_to: number
  assigned_to_name: string | null
  decided_at: string | null
  created_at: string | null
  attachments: RequestFile[]
  history: Array<{ at: string; by: string; what: string; note?: string | null }>
  can_decide: boolean
  can_cancel: boolean
}

export interface RequestInput {
  category: RequestCategory; title: string; details: string; amount: string; needed_by: string; priority: 'normal' | 'urgent'; assigned_to: number | null
}

export const OPEN_REQUEST_KEY = 'open_request'

const auth = (): Record<string, string> => { const t = getToken(); return t ? { Authorization: `Bearer ${t}` } : {} }

export const requestsApi = {
  list: (scope: 'mine' | 'to_me' | 'all') => request<{ data: StaffRequest[]; waiting: number }>(`/requests?scope=${scope}`),
  async create(input: RequestInput, files: File[]): Promise<StaffRequest> {
    const body = new FormData()
    body.append('category', input.category)
    body.append('title', input.title)
    body.append('details', input.details)
    if (input.amount.trim()) body.append('amount', input.amount.replace(/[^0-9.]/g, ''))
    if (input.needed_by) body.append('needed_by', input.needed_by)
    body.append('priority', input.priority)
    if (input.assigned_to) body.append('assigned_to', String(input.assigned_to))
    files.forEach((f) => body.append('files[]', f, f.name))
    const r = await fetch(`${BASE_URL}/requests`, { method: 'POST', headers: { Accept: 'application/json', ...auth() }, body })
    const payload = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(payload.message ?? (r.status === 413 ? 'The files are too large for the server.' : 'Could not send the request'))
    return payload.data as StaffRequest
  },
  decide: (id: number, status: RequestStatus, reply = '', assignedTo?: number) =>
    request<{ data: StaffRequest }>(`/requests/${id}/decide`, { method: 'POST', body: JSON.stringify({ status, reply, assigned_to: assignedTo ?? null }) }).then((r) => r.data),
}

/** PDFs and pictures open in a new tab; other files download with their name */
export async function openRequestFile(id: number, f: RequestFile): Promise<void> {
  const inTab = /\.(pdf|jpe?g|png|gif|webp|txt)$/i.test(f.file)
  const w = inTab ? window.open('', '_blank') : null
  if (w) w.document.write(waitingHtml('Opening the file…'))
  try {
    const r = await fetch(`${BASE_URL}/requests/${id}/files/${encodeURIComponent(f.file)}`, { headers: auth() })
    if (!r.ok) throw new Error(r.status === 404 ? 'The file is not on the server.' : 'The file could not be opened.')
    const url = URL.createObjectURL(await r.blob())
    if (w) w.location.href = url
    else {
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
