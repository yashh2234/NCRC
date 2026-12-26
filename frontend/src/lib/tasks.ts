/** Tasks one user gives another: types, API calls and labels. */
import { BASE_URL, getToken, request } from './api'
import { timeOf } from './time'

export type TaskPriority = 'low' | 'normal' | 'high' | 'urgent'
/** checking: marked done, waiting for the checker */
export type TaskStatus = 'open' | 'in_progress' | 'checking' | 'done' | 'cancelled'

export interface TaskFile { id: number; name: string; size: number; mime: string | null }

export interface TaskEvent {
  id: number
  type: 'created' | 'update' | 'status' | 'handover' | 'edited'
  body: string | null
  data: { to?: number; to_name?: string; from_name?: string; /** Some people stayed: who came and who was taken off */ added_names?: string; removed_names?: string; from?: TaskStatus; status?: TaskStatus; changed?: string[]; priority?: TaskPriority; due_at?: string | null } | null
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
  /** Everyone doing it (given or handed over to several people); assigned_to_name then lists them all */
  assignees?: number[]
  assigned_to_name: string | null
  /** Made by a repeating task */
  repeat_id?: number | null
  files_count: number
  created_at: string
  updated_at: string
  done_at: string | null
  /** Who checks it when it is marked done (optional) */
  checker_id?: number | null
  checker_name?: string | null
  checked_at?: string | null
  /** I am the checker and it waits for my check */
  can_check?: boolean
  /** Gave it, or an admin: changes the title, remark, priority and date; cancels; deletes */
  can_manage: boolean
  /** Doing it, gave it, or an admin: changes the status and hands it over */
  can_run: boolean
  events?: TaskEvent[]
  files?: TaskFile[]
}

export type RepeatFrequency = 'daily' | 'weekly' | 'monthly'

/** A task an admin gives again and again; a new task is made each morning it falls on */
export interface TaskRepeat {
  id: number
  title: string
  details: string
  priority: TaskPriority
  assigned_to: number
  assigned_to_name: string | null
  created_by_name: string | null
  frequency: RepeatFrequency
  /** 0 = Sunday … 6 = Saturday */
  weekdays: number[]
  month_day: number | null
  /** "HH:mm" Indian time */
  due_time: string | null
  starts_on: string
  active: boolean
  last_made_on: string | null
  made: number
  done: number
}

export interface TaskRepeatInput {
  title: string
  details: string
  priority: TaskPriority
  /** Each person gets a repeat of their own */
  assigned_to: number[]
  frequency: RepeatFrequency
  weekdays: number[]
  month_day: number | null
  due_time: string | null
}

export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`

/** "Every working day", "Every Mon, Thu", "Every month on the 5th" */
export function repeatText(r: Pick<TaskRepeat, 'frequency' | 'weekdays' | 'month_day'>) {
  if (r.frequency === 'daily') return 'Every working day'
  if (r.frequency === 'weekly') return `Every ${[...r.weekdays].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => WEEKDAY_SHORT[d]).join(', ')}`
  return `Every month on the ${ordinal(r.month_day ?? 1)}`
}

/** "18:30" → "6:30 pm" */
export function hmText(hm: string | null) {
  if (!hm) return ''
  const [h, m] = hm.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'pm' : 'am'}`
}

export interface TaskInput { title: string; details: string; priority: TaskPriority; due_at: string; /** One or more people, who do it together */ assigned_to: number[]; /** Checks it before it counts as done */ checker_id?: number | null }

export const PRIORITIES: Record<TaskPriority, { label: string; color: string; background: string; rank: number }> = {
  urgent: { label: 'Urgent', color: '#b91c1c', background: '#fee2e2', rank: 0 },
  high: { label: 'High', color: '#c2410c', background: '#ffedd5', rank: 1 },
  normal: { label: 'Normal', color: '#1d4ed8', background: '#dbeafe', rank: 2 },
  low: { label: 'Low', color: '#475569', background: '#f1f5f9', rank: 3 },
}

export const TASK_STATUS: Record<TaskStatus, { label: string; color: string; background: string }> = {
  open: { label: 'Not started', color: '#1d4ed8', background: '#dbeafe' },
  in_progress: { label: 'In progress', color: '#a16207', background: '#fef3c7' },
  checking: { label: 'Waiting check', color: '#7c3aed', background: '#ede9fe' },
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
/** For a table cell: ["21 Dec 2026" | "Today" | "Tomorrow", "06:00 PM"] in India time */
export function dayAndTime(iso: string): [string, string] {
  const d = new Date(iso)
  const zone = 'Asia/Kolkata'
  const day = (x: Date) => x.toLocaleDateString('en-CA', { timeZone: zone })
  const now = new Date()
  const label = day(d) === day(now) ? 'Today' : day(d) === day(new Date(now.getTime() + 86400000)) ? 'Tomorrow'
    : d.toLocaleDateString('en-GB', { timeZone: zone, day: 'numeric', month: 'short', year: 'numeric' })
  return [label, timeOf(d)]
}

export function dueText(iso: string | null): string {
  if (!iso) return 'No date'
  const d = new Date(iso)
  const zone = 'Asia/Kolkata'
  const day = (x: Date) => x.toLocaleDateString('en-CA', { timeZone: zone })
  const time = timeOf(d)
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

/** My open tasks, already fetched by the page's start-up request (used once, within a minute) */
let primedMine: { data: Task[]; at: number } | null = null
export function primeMyOpenTasks(data: Task[] | null | undefined) {
  if (data) primedMine = { data, at: Date.now() }
}
export function takePrimedMyOpenTasks(): Task[] | null {
  const primed = primedMine
  primedMine = null
  return primed && Date.now() - primed.at < 60000 ? primed.data : null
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
    for (const to of input.assigned_to) form.append('assigned_to[]', String(to))
    if (input.checker_id) form.append('checker_id', String(input.checker_id))
    files.forEach((f) => form.append('files[]', f))
    return postForm<{ data: Task }>('/tasks', form)
  },
  update: (id: number, input: Omit<TaskInput, 'assigned_to'>) =>
    request<{ data: Task }>(`/tasks/${id}`, { method: 'PUT', body: JSON.stringify({ ...input, due_at: input.due_at || null, checker_id: input.checker_id ?? null }) }),
  act(id: number, change: { body?: string; status?: TaskStatus; handover_to?: number[] }, files: File[]) {
    const form = new FormData()
    if (change.body) form.append('body', change.body)
    if (change.status) form.append('status', change.status)
    // One or more people: they become the ones doing it
    for (const to of change.handover_to ?? []) form.append('handover_to[]', String(to))
    files.forEach((f) => form.append('files[]', f))
    return postForm<{ data: Task }>(`/tasks/${id}/act`, form)
  },
  remove: (id: number) => request<{ message: string }>(`/tasks/${id}`, { method: 'DELETE' }),
  repeats: () => request<{ data: TaskRepeat[] }>('/tasks/repeats'),
  createRepeat: (input: TaskRepeatInput) => request<{ data: TaskRepeat; made_today: number | null }>('/tasks/repeats', { method: 'POST', body: JSON.stringify(input) }),
  setRepeatActive: (id: number, active: boolean) => request<{ data: TaskRepeat }>(`/tasks/repeats/${id}`, { method: 'PUT', body: JSON.stringify({ active }) }),
  removeRepeat: (id: number) => request<{ message: string }>(`/tasks/repeats/${id}`, { method: 'DELETE' }),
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
