/** Tasks one user gives another: types, API calls and labels. */
import { BASE_URL, getToken, request } from './api'

export type TaskPriority = 'low' | 'normal' | 'high' | 'urgent'
export type TaskStatus = 'open' | 'in_progress' | 'done' | 'cancelled'

export interface TaskFile { id: number; name: string; size: number; mime: string | null }

export interface TaskEvent {
  id: number
  type: 'created' | 'update' | 'status' | 'handover' | 'edited'
  body: string | null
  data: { to?: number; to_name?: string; from_name?: string; from?: TaskStatus; status?: TaskStatus; changed?: string[]; priority?: TaskPriority; due_at?: string | null } | null
  user_name: string | null
  created_at: string
  files: TaskFile[]
}

export interface Task {
  id: number
  title: string
  details: string
  priority: TaskPriority
  due_at: string | null
  status: TaskStatus
  created_by: number
  created_by_name: string | null
  assigned_to: number
  assigned_to_name: string | null
  files_count: number
  created_at: string
  updated_at: string
  done_at: string | null
  /** Gave it, or an admin: changes the title, remark, priority and date; cancels; deletes */
  can_manage: boolean
  /** Doing it, gave it, or an admin: changes the status and hands it over */
  can_run: boolean
  events?: TaskEvent[]
  files?: TaskFile[]
}

export interface TaskInput { title: string; details: string; priority: TaskPriority; due_at: string; assigned_to: number | '' }

export const PRIORITIES: Record<TaskPriority, { label: string; color: string; background: string; rank: number }> = {
  urgent: { label: 'Urgent', color: '#b91c1c', background: '#fee2e2', rank: 0 },
  high: { label: 'High', color: '#c2410c', background: '#ffedd5', rank: 1 },
  normal: { label: 'Normal', color: '#1d4ed8', background: '#dbeafe', rank: 2 },
  low: { label: 'Low', color: '#475569', background: '#f1f5f9', rank: 3 },
}

export const TASK_STATUS: Record<TaskStatus, { label: string; color: string; background: string }> = {
  open: { label: 'Open', color: '#1d4ed8', background: '#dbeafe' },
  in_progress: { label: 'In progress', color: '#a16207', background: '#fef3c7' },
  done: { label: 'Done', color: '#15803d', background: '#dcfce7' },
  cancelled: { label: 'Cancelled', color: '#64748b', background: '#f1f5f9' },
}

export const isOpenTask = (t: Pick<Task, 'status'>) => t.status === 'open' || t.status === 'in_progress'
export const isOverdue = (t: Pick<Task, 'status' | 'due_at'>) => isOpenTask(t) && Boolean(t.due_at) && new Date(t.due_at as string).getTime() < Date.now()

/** Urgent first, then the nearest date to finish by, then the newest */
export const byUrgency = (a: Task, b: Task) =>
  PRIORITIES[a.priority].rank - PRIORITIES[b.priority].rank
  || (a.due_at ? new Date(a.due_at).getTime() : Infinity) - (b.due_at ? new Date(b.due_at).getTime() : Infinity)
  || b.id - a.id

/** "Today 05:30 pm", "Tomorrow 10:00 am", "05-12-2026 10:00 am" */
export function dueText(iso: string | null): string {
  if (!iso) return 'No date'
  const d = new Date(iso)
  const zone = 'Asia/Kolkata'
  const day = (x: Date) => x.toLocaleDateString('en-CA', { timeZone: zone })
  const time = d.toLocaleTimeString('en-IN', { timeZone: zone, hour: '2-digit', minute: '2-digit', hour12: true })
  const now = new Date()
  const tomorrow = new Date(now.getTime() + 86400000)
  if (day(d) === day(now)) return `Today ${time}`
  if (day(d) === day(tomorrow)) return `Tomorrow ${time}`
  const [y, m, dd] = day(d).split('-')
  return `${dd}-${m}-${y} ${time}`
}

export const fileSize = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)

/** The task form sends files, so it goes as multipart, not JSON */
async function postForm<T>(path: string, form: FormData): Promise<T> {
  const token = getToken()
  const res = await fetch(`${BASE_URL}${path}`, { method: 'POST', headers: { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: form })
  const payload = await res.json().catch(() => ({}))
  if (!res.ok) {
    const first = payload.errors ? Object.values(payload.errors as Record<string, string[]>)[0]?.[0] : null
    throw new Error(res.status === 413 ? 'The files are too large to send together.' : first || payload.message || 'Could not save the task.')
  }
  return payload as T
}

export const tasksApi = {
  list: (scope: 'mine' | 'sent' | 'all', status: 'open' | 'closed' | 'any') => request<{ data: Task[] }>(`/tasks?scope=${scope}&status=${status}`),
  get: (id: number) => request<{ data: Task }>(`/tasks/${id}`),
  create(input: TaskInput, files: File[]) {
    const form = new FormData()
    form.append('title', input.title)
    form.append('details', input.details)
    form.append('priority', input.priority)
    if (input.due_at) form.append('due_at', input.due_at)
    form.append('assigned_to', String(input.assigned_to))
    files.forEach((f) => form.append('files[]', f))
    return postForm<{ data: Task }>('/tasks', form)
  },
  update: (id: number, input: Omit<TaskInput, 'assigned_to'>) =>
    request<{ data: Task }>(`/tasks/${id}`, { method: 'PUT', body: JSON.stringify({ ...input, due_at: input.due_at || null }) }),
  act(id: number, change: { body?: string; status?: TaskStatus; handover_to?: number }, files: File[]) {
    const form = new FormData()
    if (change.body) form.append('body', change.body)
    if (change.status) form.append('status', change.status)
    if (change.handover_to) form.append('handover_to', String(change.handover_to))
    files.forEach((f) => form.append('files[]', f))
    return postForm<{ data: Task }>(`/tasks/${id}/act`, form)
  },
  remove: (id: number) => request<{ message: string }>(`/tasks/${id}`, { method: 'DELETE' }),
  /** Files are private: fetched with the login, then saved */
  async download(file: TaskFile) {
    const token = getToken()
    const res = await fetch(`${BASE_URL}/tasks/files/${file.id}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
    if (!res.ok) throw new Error('The file could not be downloaded.')
    const url = URL.createObjectURL(await res.blob())
    const a = document.createElement('a')
    a.href = url
    a.download = file.name
    document.body.appendChild(a)
    a.click()
    a.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 10000)
  },
}

/** The dashboard and notifications open a task on the Tasks page */
export const OPEN_TASK_KEY = 'open_task'
