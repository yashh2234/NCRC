import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useFormDraft } from '../components/FormDraft'
import { useAddressedRecord } from '../lib/useRecordAddress'
import { UserMultiSelect } from '../components/UserMultiSelect'
import { useAvailability } from '../lib/availability'
import { AlertTriangle, CalendarClock, CheckCircle2, Download, FileText, LayoutGrid, Paperclip, Table2, Pencil, Pause, Play, Plus, Repeat, RotateCcw, Send, Trash2, Users, X } from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { Modal } from '../components/Modal'
import { Select } from '../components/Select'
import { Req } from '../components/ui'
import { Pill } from '../components/HrBits'
import { Avatar } from '../components/Avatar'
import { DateInput } from '../components/DateInput'
import { TimeWheel } from '../components/TimeWheel'
import { showSaved } from '../lib/toast'
import { stamp } from '../lib/hr'
import {
  OPEN_TASK_KEY, PRIORITIES, TASK_STATUS, WEEKDAY_SHORT, byUrgency, dayAndTime, dueText, fileSize, hmText, isOpenTask, isOverdue, repeatText, tasksApi,
  type RepeatFrequency, type Task, type TaskEvent, type TaskFile, type TaskInput, type TaskPriority, type TaskRepeat, type TaskStatus,
} from '../lib/tasks'
import { ExportMenu, RowBox, SelectAllBox } from '../components/ExportMenu'
import { useRowSelection } from '../lib/useRowSelection'

type Scope = 'mine' | 'sent' | 'all' | 'repeats'
/** The table (default) or cards grouped by urgency, like Tenders; kept on this device */
type ViewMode = 'table' | 'cards'
const VIEW_STORE = 'ncrc-tasks-view'
type UserOption = { id: number; name: string }

/** ISO → the value of a datetime-local box, in the computer's own time */
const toLocalInput = (iso: string | null) => {
  if (!iso) return ''
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}
const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : '')
const todayLocal = () => toLocalInput(new Date().toISOString()).slice(0, 10)

export function PriorityPill({ priority }: { priority: TaskPriority }) {
  const p = PRIORITIES[priority]
  return <Pill color={p.color} background={p.background}>{p.label}</Pill>
}

/** `stack` (table): "Overdue" under the date instead of beside it */
export function DueText({ task, stack = false }: { task: Pick<Task, 'due_at' | 'status'>; stack?: boolean }) {
  const late = isOverdue(task)
  return (
    <span className={`task-due${late ? ' task-due--late' : ''}`}>
      {late ? <AlertTriangle size={13} /> : <CalendarClock size={13} />} {late && stack ? <span>{dueText(task.due_at)}<small>Overdue</small></span> : <>{dueText(task.due_at)}{late ? ' · overdue' : ''}</>}
    </span>
  )
}

export function TasksPage() {
  const { user } = useAuth()
  const isAdmin = Boolean(user?.is_admin)
  const [scope, setScope] = useState<Scope>('all')
  const [status, setStatus] = useState<'open' | 'closed' | 'any'>('any')
  const [tasks, setTasks] = useState<Task[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)
  const [openId, setOpenId] = useState<number | null>(() => {
    const id = Number(sessionStorage.getItem(OPEN_TASK_KEY))
    sessionStorage.removeItem(OPEN_TASK_KEY)
    return id || null
  })
  const [users, setUsers] = useState<UserOption[]>([])
  useEffect(() => { api.assignableUsers(true).then(({ data }) => setUsers(data.map((u) => ({ id: u.id, name: u.name })))).catch(() => setUsers([])) }, [])

  const load = useCallback(() => {
    if (scope === 'repeats') return
    setLoading(true)
    tasksApi.list(scope, status).then(({ data }) => { setTasks(data); setError('') }).catch((e: Error) => setError(e.message)).finally(() => setLoading(false))
  }, [scope, status])
  useEffect(() => { load() }, [load])

  // An open task has its own address: /tasks/245 (its number). Shown in a pop-up, so Back keeps closing the pop-up
  const showInAddress = useAddressedRecord('tasks', 'task', (found) => setOpenId(found.id), () => setOpenId(null))
  const openTask = (id: number) => { setOpenId(id); showInAddress(String(id), true) }

  // Open tasks by urgency; done / cancelled in their own card below, newest finished first (like Past tenders)
  const doneAt = (t: Task) => new Date(t.done_at ?? t.updated_at).getTime()
  // Waiting for the check is still on the open list
  const openSorted = useMemo(() => tasks.filter((t) => isOpenTask(t) || t.status === 'checking').sort(byUrgency), [tasks])
  const closedSorted = useMemo(() => tasks.filter((t) => !isOpenTask(t) && t.status !== 'checking').sort((a, b) => doneAt(b) - doneAt(a)), [tasks])
  const sorted = useMemo(() => [...openSorted, ...closedSorted], [openSorted, closedSorted])
  const open = openSorted
  const counts = {
    open: open.length,
    overdue: open.filter(isOverdue).length,
    urgent: open.filter((t) => t.priority === 'urgent' || t.priority === 'high').length,
    progress: open.filter((t) => t.status === 'in_progress').length,
  }
  // Tick rows to export only those
  const ticks = useRowSelection(useMemo(() => sorted.map((t) => String(t.id)), [sorted]))
  // Repeating tasks is a page of its own, without the status filter and export
  const sideTab = scope === 'repeats'
  const scopes: [Scope, string][] = [['all', isAdmin ? 'All tasks' : 'All'], ['mine', 'For me'], ['sent', 'Given by me'], ...(isAdmin ? [['repeats', 'Repeating'] as [Scope, string]] : [])]
  const [repeatsKey, setRepeatsKey] = useState(0)
  const [view, setViewState] = useState<ViewMode>(() => (localStorage.getItem(VIEW_STORE) === 'cards' ? 'cards' : 'table'))
  const setView = (v: ViewMode) => { setViewState(v); localStorage.setItem(VIEW_STORE, v) }
  const renderList = (rows: Task[], closed: boolean, empty: string) => (view === 'cards' ? renderCards(rows, closed, empty) : renderTable(rows, closed, empty))

  return (
    <div className="tasks">
      <div className="hr-bar">
        <div className="task-tabs" role="tablist">
          {scopes.map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={scope === key} className={scope === key ? 'on' : ''} onClick={() => setScope(key)}>{label}</button>)}
        </div>
        {sideTab ? null : <Select className="input" aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} style={{ width: 150 }}>
          <option value="any">All</option>
          <option value="open">Open</option>
          <option value="closed">Done / cancelled</option>
        </Select>}
        <span className="hr-bar__grow" />
        {sideTab ? null : (
          <div className="tv-switch" role="group" aria-label="View">
            <button type="button" className={view === 'cards' ? 'is-on' : undefined} aria-pressed={view === 'cards'} onClick={() => setView('cards')}><LayoutGrid size={15} /> Cards</button>
            <button type="button" className={view === 'table' ? 'is-on' : undefined} aria-pressed={view === 'table'} onClick={() => setView('table')}><Table2 size={15} /> Table</button>
          </div>
        )}
        {sideTab ? null : <ExportMenu className="btn btn-outline" title="Tasks" filename="tasks" rows={sorted} rowKey={(t) => String(t.id)} selection={ticks}
          columns={[
            { label: 'Priority', value: (t) => PRIORITIES[t.priority]?.label }, { label: 'Task', value: (t) => t.title }, { label: 'Details', value: (t) => t.details },
            { label: 'From', value: (t) => t.created_by_name }, { label: 'To', value: (t) => t.assigned_to_name },
            { label: 'Finish by', value: (t) => (t.due_at ? dueText(t.due_at) : '') }, { label: 'Status', value: (t) => TASK_STATUS[t.status]?.label },
            { label: 'Updated', value: (t) => stamp(t.updated_at) },
          ]} />}
        <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}><Plus size={16} /> New task</button>
      </div>

      {scope === 'repeats' ? <RepeatList key={repeatsKey} /> : <>
      {status !== 'closed' ? (
        <div className="hr-tiles">
          <div className="hr-tile"><span>Open</span><strong>{counts.open}</strong></div>
          <div className="hr-tile"><span>Overdue</span><strong style={{ color: counts.overdue ? '#b91c1c' : undefined }}>{counts.overdue}</strong></div>
          <div className="hr-tile"><span>Urgent / high</span><strong style={{ color: counts.urgent ? '#c2410c' : undefined }}>{counts.urgent}</strong></div>
          <div className="hr-tile"><span>In progress</span><strong style={{ color: '#a16207' }}>{counts.progress}</strong></div>
        </div>
      ) : null}
      {error ? <p className="hr-error">{error}</p> : null}

      {status !== 'closed' ? (
        <section className="surface">
          <div className="surface-heading">
            <div><p className="section-label">Tasks</p><h2>Open tasks ({openSorted.length})</h2></div>
          </div>
          {renderList(openSorted, false, loading ? 'Loading…' : scope === 'mine' ? 'No open tasks for you.' : 'No open tasks.')}
        </section>
      ) : null}
      {status === 'closed' || (status === 'any' && closedSorted.length > 0) ? (
        <section className="surface" style={status === 'closed' ? undefined : { marginTop: 16 }}>
          <div className="surface-heading">
            <div><p className="section-label">Tasks</p><h2>Done tasks · Done / Cancelled ({closedSorted.length})</h2></div>
            <span style={{ fontSize: '0.8rem', color: '#64748b' }}>Done: <strong style={{ color: '#15803d' }}>{closedSorted.filter((t) => t.status === 'done').length}</strong> · Cancelled: <strong style={{ color: '#334155' }}>{closedSorted.filter((t) => t.status === 'cancelled').length}</strong></span>
          </div>
          {renderList(closedSorted, true, loading ? 'Loading…' : 'No done or cancelled tasks yet.')}
        </section>
      ) : null}
      </>}

      {creating ? <TaskForm users={users} myId={user?.id ?? 0} canRepeat={isAdmin} onClose={() => setCreating(false)}
        onSaved={(t) => { setCreating(false); showSaved(`Task sent to ${t.assigned_to_name}`); load() }}
        onRepeatSaved={(r, today) => { setCreating(false); showSaved(`${repeatText(r)}: ${r.assigned_to_name}${today ? ' · today’s task sent' : ''}`); setRepeatsKey((n) => n + 1); load() }} /> : null}
      {openId ? <TaskDetail id={openId} users={users} onClose={() => { setOpenId(null); showInAddress(null, true) }} onChanged={load} /> : null}
    </div>
  )

  /** Cards grouped by urgency (open: Overdue, Due today, Upcoming, No date); done / cancelled in one group */
  function renderCards(rows: Task[], closed: boolean, empty: string) {
    if (rows.length === 0) return <p className="tc-empty">{empty}</p>
    const groups: Array<[string, string, Task[]]> = closed
      ? [['done', 'Done / cancelled', rows]]
      : (() => {
        const pick = (f: (t: Task) => boolean) => rows.filter(f)
        const late = pick(isOverdue)
        const todays = pick((t) => !isOverdue(t) && Boolean(t.due_at) && dayAndTime(t.due_at as string)[0] === 'Today')
        const none = pick((t) => !t.due_at)
        const later = rows.filter((t) => !late.includes(t) && !todays.includes(t) && !none.includes(t))
        return [['red', 'Overdue', late], ['yellow', 'Due today', todays], ['upcoming', 'Upcoming', later], ['none', 'No date', none]] as Array<[string, string, Task[]]>
      })()
    return groups.filter(([, , list]) => list.length).map(([key, label, list]) => (
      <div key={key} className={`tc-group tc-group--${key}`}>
        <h3 className="tc-group__head"><span className="tc-group__dot" />{label} <small>({list.length})</small></h3>
        <div className="tc-grid">{list.map((t) => <TaskCard key={t.id} task={t} closed={closed} ticked={ticks.isTicked(String(t.id))} onOpen={() => openTask(t.id)} />)}</div>
      </div>
    ))
  }

  function renderTable(rows: Task[], closed: boolean, empty: string) {
    return (
        <div className="hr-scroll">
          <table className="data-table task-table" style={{ minWidth: 880 }}>
            <thead><tr><th className="tick-col"><SelectAllBox selection={ticks} /></th><th>Priority</th><th>Task</th><th>{scope === 'mine' ? 'Given by' : 'Assigned to'}</th><th>{closed ? 'Done on' : 'Finish by'}</th><th>Status</th><th>Updated</th></tr></thead>
            <tbody>
              {rows.length === 0 ? (
                <tr><td colSpan={7} className="empty-state">{empty}</td></tr>
              ) : rows.map((t) => (
                <tr key={t.id} className={`task-row${isOverdue(t) ? ' task-row--late' : ''}${ticks.isTicked(String(t.id)) ? ' row-ticked' : ''}`} onClick={() => openTask(t.id)} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') openTask(t.id) }}>
                  <td className="tick-col" onClick={(e) => e.stopPropagation()}><RowBox selection={ticks} rowKey={String(t.id)} /></td>
                  <td><PriorityPill priority={t.priority} /></td>
                  <td className="task-table__task" title={t.title}>
                    <strong className="task-title">{t.repeat_id ? <Repeat size={13} aria-label="Repeating task" style={{ display: 'inline-block', marginRight: 5, color: '#7c3aed', verticalAlign: -1 }} /> : null}{t.title}</strong>
                    {t.details ? <span className="task-snippet">{t.details}</span> : null}
                    {t.files_count ? <span className="task-files"><Paperclip size={12} /> {t.files_count}</span> : null}
                  </td>
                  <td className="task-table__who" title={scope === 'mine' ? undefined : t.assigned_to_name ?? undefined}>{scope === 'mine' ? t.created_by_name : <AssignedTo task={t} />}</td>
                  <td>{closed ? <DoneCell task={t} /> : <DueCell task={t} />}</td>
                  <td><Pill color={TASK_STATUS[t.status].color} background={TASK_STATUS[t.status].background}>{TASK_STATUS[t.status].label}</Pill></td>
                  <td><WhenCell iso={t.updated_at} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
    )
  }
}

/** One task as a card: priority and finish-by on top, the title, one line of remark, then the people, status and files */
function TaskCard({ task: t, closed, ticked, onOpen }: { task: Task; closed: boolean; ticked: boolean; onOpen: () => void }) {
  const late = isOverdue(t)
  const names = (t.assigned_to_name ?? '').split(', ').filter(Boolean)
  const st = TASK_STATUS[t.status]
  const when = closed ? (t.done_at ?? t.updated_at) : t.due_at
  return (
    <article className={`tc-card tk-card${ticked ? ' is-ticked' : ''}${late ? ' tk-card--late' : ''}`} tabIndex={0} role="button" aria-label={`Open task ${t.title}`}
      onClick={onOpen} onKeyDown={(e) => { if (e.key === 'Enter') onOpen() }}>
      <div className="tc-head">
        <PriorityPill priority={t.priority} />
        <span className={`tc-days${late ? ' tc-days--red' : closed ? ' tc-days--closed' : ''}`}>
          {when ? <>{closed ? 'Done ' : ''}{dayAndTime(when).join(' ')}</> : 'No date'}{late ? ' · overdue' : ''}
        </span>
      </div>
      <h4 className="tc-title">{t.repeat_id ? <Repeat size={13} aria-label="Repeating task" className="tk-card__repeat" /> : null}{t.title}</h4>
      {t.details ? <p className="tc-sub">{t.details.split('\n')[0]}</p> : null}
      <div className="tk-card__foot">
        <span className="tk-card__people">
          {names.slice(0, 3).map((n) => <Avatar key={n} name={n} className="tk-card__avatar" />)}
          <span className="tk-card__names">{names[0] ?? '-'}{names.length > 1 ? ` +${names.length - 1}` : ''}</span>
        </span>
        <span className="tk-card__status" style={{ color: st.color }}><i style={{ background: st.color }} />{st.label}</span>
        {t.files_count ? <span className="task-files"><Paperclip size={12} /> {t.files_count}</span> : null}
      </div>
    </article>
  )
}

/** The people doing it, one under the other (from the third on as a number), and who gave it */
function AssignedTo({ task }: { task: Task }) {
  const names = (task.assigned_to_name ?? '-').split(', ')
  return (
    <div>
      {names.slice(0, 2).map((n) => <strong key={n}>{n}</strong>)}
      {names.length > 2 ? <strong className="is-more">+{names.length - 2} more</strong> : null}
      <small>by {task.created_by_name}</small>
    </div>
  )
}

/** Table cell: the day ("21 Dec 2026", Today, Tomorrow) with the time under it, and an optional chip */
function WhenCell({ iso, tone, chip }: { iso: string | null; tone?: 'late'; chip?: React.ReactNode }) {
  if (!iso) return <span className="task-when task-when--none">No date</span>
  const [day, time] = dayAndTime(iso)
  return (
    <span className={`task-when${tone ? ` task-when--${tone}` : ''}`}>
      <strong>{day}</strong>
      <small>{time}</small>
      {chip}
    </span>
  )
}

/** Finish by in the table: red with an Overdue chip once past */
function DueCell({ task }: { task: Task }) {
  const late = isOverdue(task)
  return <WhenCell iso={task.due_at} tone={late ? 'late' : undefined} chip={late ? <em className="task-when__chip">Overdue</em> : null} />
}

/** Done on in the table, with a Late chip if after its finish-by time */
function DoneCell({ task }: { task: Task }) {
  const late = task.status === 'done' && Boolean(task.done_at && task.due_at) && new Date(task.done_at as string).getTime() > new Date(task.due_at as string).getTime()
  return <WhenCell iso={task.done_at ?? task.updated_at} chip={late ? <em className="task-when__chip">Late</em> : null} />
}

/** Files picked to attach, with a way to take one off again */
function FilePicker({ files, onChange }: { files: File[]; onChange: (files: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <div className="task-picker">
      <input ref={input} type="file" multiple hidden onChange={(e) => { onChange([...files, ...Array.from(e.target.files ?? [])].slice(0, 10)); e.target.value = '' }} />
      <button type="button" className="ghost-button" onClick={() => input.current?.click()}><Paperclip size={14} /> Attach files</button>
      {files.map((f, i) => (
        <span key={i} className="task-chip"><FileText size={13} /> {f.name} <small>{fileSize(f.size)}</small>
          <button type="button" aria-label={`Remove ${f.name}`} onClick={() => onChange(files.filter((_, k) => k !== i))}><X size={12} /></button>
        </span>
      ))}
    </div>
  )
}

/** A new task, or changing one (then without who it is for and without files) */
function TaskForm({ users, myId, task, canRepeat = false, onClose, onSaved, onRepeatSaved }: {
  users: UserOption[]; myId: number; task?: Task; canRepeat?: boolean; onClose: () => void; onSaved: (t: Task) => void
  onRepeatSaved?: (r: TaskRepeat, madeToday: boolean) => void
}) {
  // Admins: give the same task again and again
  const [repeat, setRepeat] = useState<'' | RepeatFrequency>('')
  const { user: me } = useAuth()
  const blocked = useAvailability({ checkin: true, enabled: !task })
  const canOverride = Boolean(me?.is_admin)
  const [weekdays, setWeekdays] = useState<number[]>([1])
  const [monthDay, setMonthDay] = useState(1)
  const [dueTime, setDueTime] = useState('18:00')
  const [form, setForm] = useState<TaskInput>(() => task
    ? { title: task.title, details: task.details, priority: task.priority, due_at: toLocalInput(task.due_at), assigned_to: task.assignees ?? [task.assigned_to], checker_id: task.checker_id ?? null }
    : { title: '', details: '', priority: 'normal', due_at: '', assigned_to: [], checker_id: null })
  const [files, setFiles] = useState<File[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = (patch: Partial<TaskInput>) => setForm((f) => ({ ...f, ...patch }))
  // What is typed is kept on this device until it is sent (closing the app or Back keeps it)
  const draft = useFormDraft(task ? `task:${task.id}` : 'task:new', { form, repeat, weekdays, monthDay, dueTime },
    (d) => { setForm(d.form); setRepeat(d.repeat); setWeekdays(d.weekdays); setMonthDay(d.monthDay); setDueTime(d.dueTime) }, { files: !task })

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.title.trim()) { setError('Write what the task is.'); return }
    if (!task && !form.assigned_to.length) { setError('Choose who the task is for.'); return }
    if (repeat === 'weekly' && !weekdays.length) { setError('Choose the days of the week.'); return }
    setSaving(true)
    setError('')
    if (repeat) {
      try {
        const { data, made_today } = await tasksApi.createRepeat({
          title: form.title, details: form.details, priority: form.priority, assigned_to: form.assigned_to,
          frequency: repeat, weekdays, month_day: repeat === 'monthly' ? monthDay : null, due_time: dueTime || null,
        })
        draft.clear()
        onRepeatSaved?.(data, Boolean(made_today))
      } catch (err) {
        setError((err as Error).message)
        setSaving(false)
      }
      return
    }
    try {
      const input = { ...form, due_at: fromLocalInput(form.due_at) }
      const { data } = task ? await tasksApi.update(task.id, input) : await tasksApi.create(input, files)
      draft.clear()
      onSaved(data)
    } catch (err) {
      setError((err as Error).message)
      setSaving(false)
    }
  }

  return (
    <Modal title={task ? 'Change task' : 'New task'} size="md" onClose={onClose} onSubmit={save} saving={saving} saveLabel={task ? 'Save' : repeat ? 'Start repeating' : 'Send task'}>
      <div className="task-form">
        {draft.banner}
        {error ? <p className="hr-error">{error}</p> : null}
        <label><span>Title<Req /></span><input className="input" autoFocus value={form.title} maxLength={255} placeholder="e.g. Send the soil report to the client" onChange={(e) => set({ title: e.target.value })} /></label>
        <label><span>Remark</span><textarea className="input" rows={4} value={form.details} placeholder="What to do, anything they should know" onChange={(e) => set({ details: e.target.value })} /></label>
        {!task ? (
          <label><span>Hand over to<Req /></span>
            {/* Not someone on leave or not checked in yet (a repeating task starts later; a Super admin may) */}
            <UserMultiSelect ariaLabel="Hand over to" placeholder="Choose one or more"
              users={users.map((u) => (u.id === myId ? { id: u.id, name: `${u.name} (me)` } : u))}
              value={form.assigned_to} onChange={(ids) => set({ assigned_to: ids })}
              blocked={repeat ? {} : Object.fromEntries(Object.entries(blocked).filter(([id]) => Number(id) !== myId))} canOverride={canOverride} />
            {form.assigned_to.length > 1 ? <small className="hr-muted">{repeat ? 'Each person gets their own task.' : 'One task for all of them: when one marks it done, it is done for everyone.'}</small> : null}
          </label>
        ) : null}
        {canRepeat && !task ? (
          <div className="task-repeat">
            <label><span>Repeat</span>
              <Select className="input" value={repeat} onChange={(e) => setRepeat(e.target.value as '' | RepeatFrequency)}>
                <option value="">Does not repeat</option>
                <option value="daily">Every working day</option>
                <option value="weekly">Every week on…</option>
                <option value="monthly">Every month on…</option>
              </Select>
            </label>
            {repeat === 'weekly' ? (
              <div className="task-repeat__days" role="group" aria-label="Days of the week">
                {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                  <button key={d} type="button" aria-pressed={weekdays.includes(d)} className={weekdays.includes(d) ? 'on' : ''}
                    onClick={() => setWeekdays(weekdays.includes(d) ? weekdays.filter((x) => x !== d) : [...weekdays, d])}>{WEEKDAY_SHORT[d]}</button>
                ))}
              </div>
            ) : null}
            {repeat === 'monthly' ? (
              <label><span>Date of the month</span>
                <Select className="input" value={String(monthDay)} onChange={(e) => setMonthDay(Number(e.target.value))}>
                  {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d}{d > 28 ? ' (or the last day)' : ''}</option>)}
                </Select>
              </label>
            ) : null}
            {repeat ? <p className="task-repeat__note">A new task is sent when the user checks in at the office (9:30 for users whose attendance isn’t kept). Not on Sundays, holidays, leave, work from home or site days.</p> : null}
          </div>
        ) : null}
        <div className="task-form__row task-form__row--stack">
          {repeat ? (
            <div className="task-form__prio">
              <span>Finish by (each day)</span>
              <div className="task-form__due task-form__due--time"><TimeWheel value={dueTime} ariaLabel="Finish by time" onChange={setDueTime} /></div>
            </div>
          ) : (
          <div className="task-form__prio">
            <span>Finish by</span>
            <div className="task-form__due">
              <DateInput value={form.due_at.slice(0, 10)} ariaLabel="Finish by date"
                onChange={(d) => set({ due_at: d ? `${d}T${form.due_at.slice(11, 16) || '18:00'}` : '' })} />
              <TimeWheel value={form.due_at.slice(11, 16)} ariaLabel="Finish by time"
                onChange={(t) => set({ due_at: t ? `${form.due_at.slice(0, 10) || todayLocal()}T${t}` : form.due_at.slice(0, 10) ? `${form.due_at.slice(0, 10)}T18:00` : '' })} />
            </div>
          </div>
          )}
          <div className="task-form__prio">
            <span>Priority</span>
            <div role="radiogroup" aria-label="Priority">
              {(Object.keys(PRIORITIES) as TaskPriority[]).reverse().map((p) => (
                <button key={p} type="button" role="radio" aria-checked={form.priority === p} className={form.priority === p ? 'on' : ''}
                  style={form.priority === p ? { color: PRIORITIES[p].color, background: PRIORITIES[p].background, borderColor: PRIORITIES[p].color } : undefined}
                  onClick={() => set({ priority: p })}>{PRIORITIES[p].label}</button>
              ))}
            </div>
          </div>
        </div>
        {!repeat ? (
          <label><span>Checked by <small className="hr-muted">(optional: when it is marked done, this person checks it before it counts as done)</small></span>
            <Select className="input" value={String(form.checker_id ?? '')} onChange={(e) => set({ checker_id: e.target.value ? Number(e.target.value) : null })}>
              <option value="">No check</option>
              {users.map((u) => <option key={u.id} value={u.id}>{u.id === myId ? `${u.name} (me)` : u.name}</option>)}
            </Select>
          </label>
        ) : null}
        {!task && !repeat ? <FilePicker files={files} onChange={setFiles} /> : null}
      </div>
    </Modal>
  )
}

/** Admins: the repeating tasks, with pause / resume and stop */
function RepeatList() {
  const [list, setList] = useState<TaskRepeat[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(0)
  const load = useCallback(() => { tasksApi.repeats().then(({ data }) => { setList(data); setError('') }).catch((e: Error) => setError(e.message)) }, [])
  useEffect(() => { load() }, [load])

  const run = async (id: number, job: () => Promise<unknown>) => {
    setBusy(id)
    try { await job(); load() } catch (e) { window.alert((e as Error).message) } finally { setBusy(0) }
  }

  return (
    <section className="surface">
      {error ? <p className="hr-error">{error}</p> : null}
      <div className="hr-scroll">
        <table className="data-table" style={{ minWidth: 880 }}>
          <thead><tr><th>Task</th><th>For</th><th>Repeats</th><th>Finish by</th><th>Made / done</th><th>Last sent</th><th>Status</th><th /></tr></thead>
          <tbody>
            {!list ? <tr><td colSpan={8} className="empty-state">Loading…</td></tr>
              : list.length === 0 ? <tr><td colSpan={8} className="empty-state">No repeating tasks. Make one with New task → Repeat.</td></tr>
                : list.map((r) => (
                  <tr key={r.id} style={r.active ? undefined : { opacity: 0.6 }}>
                    <td style={{ maxWidth: 320 }}><PriorityPill priority={r.priority} /> <strong className="task-title" style={{ display: 'inline' }}>{r.title}</strong>{r.details ? <span className="task-snippet">{r.details}</span> : null}</td>
                    <td style={{ whiteSpace: 'nowrap' }}><strong>{r.assigned_to_name}</strong></td>
                    <td style={{ whiteSpace: 'nowrap' }}><Repeat size={13} style={{ verticalAlign: -2, marginRight: 5, color: '#7c3aed' }} />{repeatText(r)}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{hmText(r.due_time) || '-'}</td>
                    <td>{r.made} / <span style={{ color: '#15803d', fontWeight: 700 }}>{r.done}</span></td>
                    <td className="hr-muted" style={{ whiteSpace: 'nowrap' }}>{r.last_made_on ? r.last_made_on.split('-').reverse().join('-') : '-'}</td>
                    <td><Pill color={r.active ? '#15803d' : '#64748b'} background={r.active ? '#dcfce7' : '#f1f5f9'}>{r.active ? 'Running' : 'Paused'}</Pill></td>
                    <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                      <button type="button" className="btn btn-outline btn-sm" disabled={busy === r.id} onClick={() => void run(r.id, () => tasksApi.setRepeatActive(r.id, !r.active))}>
                        {r.active ? <><Pause size={14} /> Pause</> : <><Play size={14} /> Resume</>}
                      </button>{' '}
                      <button type="button" className="btn btn-outline btn-sm" style={{ color: '#b91c1c' }} disabled={busy === r.id}
                        onClick={() => { if (window.confirm(`Stop repeating "${r.title}"? Tasks already sent stay.`)) void run(r.id, () => tasksApi.removeRepeat(r.id)) }}><Trash2 size={14} /> Stop</button>
                    </td>
                  </tr>
                ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function FileLink({ file }: { file: TaskFile }) {
  const [error, setError] = useState('')
  return (
    <span className="task-chip task-chip--file">
      <button type="button" onClick={() => tasksApi.download(file).catch((e: Error) => setError(e.message))} title="Download"><Download size={13} /> {file.name}</button>
      <small>{fileSize(file.size)}</small>
      {error ? <small style={{ color: '#b91c1c' }}>{error}</small> : null}
    </span>
  )
}

function eventText(e: TaskEvent): React.ReactNode {
  const d = e.data ?? {}
  switch (e.type) {
    case 'created': return <>gave the task to <strong>{d.to_name}</strong></>
    case 'handover': if (d.added_names || d.removed_names) return <>{d.added_names ? <>added <strong>{d.added_names}</strong></> : null}{d.added_names && d.removed_names ? ' and ' : null}{d.removed_names ? <>removed <strong>{d.removed_names}</strong></> : null}{d.status ? <> and set it to <strong>{TASK_STATUS[d.status].label}</strong></> : null}</>
      return <>handed it over from <strong>{d.from_name}</strong> to <strong>{d.to_name}</strong>{d.status ? <> and set it to <strong>{TASK_STATUS[d.status].label}</strong></> : null}</>
    case 'status': return <>set it to <strong>{d.status ? TASK_STATUS[d.status].label : ''}</strong></>
    case 'edited': return <>changed the {(d.changed ?? []).map((c) => ({ title: 'title', details: 'remark', priority: 'priority', due_at: 'date', checker: 'checker' } as Record<string, string>)[c] ?? c).join(', ')}</>
    default: return 'wrote an update'
  }
}

function TaskDetail({ id, users, onClose, onChanged }: { id: number; users: UserOption[]; onClose: () => void; onChanged: () => void }) {
  const { user } = useAuth()
  const blocked = useAvailability({ checkin: true })
  const [task, setTask] = useState<Task | null>(null)
  const [error, setError] = useState('')
  const [body, setBody] = useState('')
  const [files, setFiles] = useState<File[]>([])
  // The people ticked but not saved yet; null: as they are
  const [picked, setPicked] = useState<number[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(false)

  useEffect(() => { tasksApi.get(id).then(({ data }) => setTask(data)).catch((e: Error) => setError(e.message)) }, [id])

  const send = async (status?: TaskStatus) => {
    if (!task) return
    setBusy(true)
    setError('')
    try {
      const { data } = await tasksApi.act(task.id, { body: body.trim(), status }, files)
      setTask(data)
      setBody('')
      setFiles([])
      showSaved(status ? TASK_STATUS[status].label : 'Update sent')
      onChanged()
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  // Who does it: today's people are ticked; anyone can be added or taken off, at least one stays
  const current = (task ? task.assignees ?? [task.assigned_to] : []).filter((x) => users.some((u) => u.id === x))
  const people = picked ?? current
  const namesOf = (ids: number[]) => ids.map((x) => users.find((u) => u.id === x)?.name).filter(Boolean).join(', ')
  const added = people.filter((x) => !current.includes(x))
  const removed = current.filter((x) => !people.includes(x))
  const peopleChanged = added.length > 0 || removed.length > 0
  const savePeople = async () => {
    if (!task || !people.length) return
    setBusy(true)
    setError('')
    try {
      const { data } = await tasksApi.act(task.id, { handover_to: people }, [])
      setTask(data)
      setPicked(null)
      showSaved(`Assigned to ${data.assigned_to_name}`)
      onChanged()
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  const remove = async () => {
    if (!task || !window.confirm('Delete this task and its files?')) return
    try { await tasksApi.remove(task.id); showSaved('Task deleted'); onChanged(); onClose() } catch (e) { setError((e as Error).message) }
  }

  if (editing && task) {
    return <TaskForm users={users} myId={0} task={task} onClose={() => setEditing(false)} onSaved={(t) => { setTask({ ...task, ...t }); setEditing(false); showSaved('Task changed'); onChanged() }} />
  }

  const canWrite = Boolean(body.trim() || files.length)
  return (
    <Modal title={task ? task.title : 'Task'} subtitle={task ? <>Given by {task.created_by_name}</> : null} size="lg" onClose={onClose} footer={null}>
      {!task ? <p className="hr-muted">{error || 'Loading…'}</p> : (
        <div className="task-detail">
          <div className="task-meta">
            <PriorityPill priority={task.priority} />
            <Pill color={TASK_STATUS[task.status].color} background={TASK_STATUS[task.status].background}>{TASK_STATUS[task.status].label}</Pill>
            <DueText task={task} />
            <span className="hr-bar__grow" />
            {task.can_manage ? <>
              <button type="button" className="ghost-button" onClick={() => setEditing(true)}><Pencil size={14} /> Change</button>
              <button type="button" className="ghost-button" onClick={() => void remove()} style={{ color: '#b91c1c' }}><Trash2 size={14} /> Delete</button>
            </> : null}
          </div>
          {task.details ? <div className="task-remark">{task.details}</div> : null}
          {error ? <p className="hr-error">{error}</p> : null}

          <div className="task-people">
            <span className="task-people__label"><Users size={15} /> Assigned to</span>
            {task.can_run && isOpenTask(task) ? (
              <div className="task-people__pick">
                <UserMultiSelect ariaLabel="Assigned to" placeholder="Choose at least one person" users={users} value={people} onChange={setPicked} disabled={busy}
                  blocked={Object.fromEntries(Object.entries(blocked).filter(([x]) => !current.includes(Number(x))))} canOverride={Boolean(user?.is_admin)} />
              </div>
            ) : <strong>{task.assigned_to_name}</strong>}
            {peopleChanged && task.can_run && isOpenTask(task) ? (
              <div className="task-people__save">
                <span>
                  {added.length ? <span className="is-add">Add: {namesOf(added)}</span> : null}
                  {removed.length ? <span className="is-off">Remove: {namesOf(removed)}</span> : null}
                  {people.length ? null : <span>Choose at least one person.</span>}
                </span>
                <button type="button" className="ghost-button" disabled={busy} onClick={() => setPicked(null)}>Undo</button>
                <button type="button" className="btn btn-primary" disabled={busy || !people.length} onClick={() => void savePeople()}>Save people</button>
              </div>
            ) : null}
          </div>

          {task.checker_id ? (
            <div className="task-people">
              <span className="task-people__label"><CheckCircle2 size={15} /> Checked by</span>
              <strong>{task.checker_name ?? '—'}</strong>
              {task.status === 'checking' ? <small className="hr-muted">· waiting for the check</small> : task.checked_at ? <small className="hr-muted">· checked {stamp(task.checked_at)}</small> : null}
            </div>
          ) : null}
          {task.can_check ? (
            <div className="task-check">
              <strong>This task waits for your check.</strong>
              <span>Accept it as done, or write below what is to be corrected and send it back.</span>
              <div className="task-check__btns">
                <button type="button" className="btn btn-outline" disabled={busy} onClick={() => { if (!body.trim()) { setError('Write what is to be corrected, then press Send back.'); return } void send('open') }}><RotateCcw size={15} /> Send back</button>
                <button type="button" className="btn btn-success" disabled={busy} onClick={() => void send('done')}><CheckCircle2 size={15} /> Accept · Done</button>
              </div>
            </div>
          ) : null}

          <ol className="task-timeline">
            {(task.events ?? []).map((e) => (
              <li key={e.id} className={`task-ev task-ev--${e.type}`}>
                <span className="task-ev__dot" />
                <div>
                  <div className="task-ev__head"><strong>{e.user_name ?? 'Someone'}</strong> {eventText(e)} <time>{stamp(e.created_at)}</time></div>
                  {e.body ? <div className="task-ev__body">{e.body}</div> : null}
                  {e.files.length ? <div className="task-ev__files">{e.files.map((f) => <FileLink key={f.id} file={f} />)}</div> : null}
                </div>
              </li>
            ))}
          </ol>

          <div className="task-reply">
            <textarea className="input" rows={3} value={body} placeholder={isOpenTask(task) ? 'Write an update…' : 'Write a note…'} onChange={(e) => setBody(e.target.value)} />
            <div className="task-actions">
              <FilePicker files={files} onChange={setFiles} />
              <span className="hr-bar__grow" />
              <button type="button" className="btn btn-outline" disabled={busy || !canWrite} onClick={() => void send()}><Send size={15} /> Send update</button>
            </div>
          </div>
          {task.can_run || task.can_manage ? (
            <div className="task-actions task-actions--status">
              {task.can_manage && isOpenTask(task) ? <button type="button" className="ghost-button" style={{ color: '#b91c1c' }} disabled={busy} onClick={() => { if (window.confirm('Cancel this task?')) void send('cancelled') }}>Cancel task</button> : null}
              <span className="hr-bar__grow" />
              {task.can_run && task.status === 'open' ? <button type="button" className="btn btn-outline" disabled={busy} onClick={() => void send('in_progress')}>Start working</button> : null}
              {task.can_run && isOpenTask(task) ? <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void send('done')}><CheckCircle2 size={15} /> {task.checker_id && task.checker_id !== user?.id ? `Mark done · send to ${task.checker_name ?? 'checker'}` : 'Mark done'}</button> : null}
              {task.can_run && task.status === 'checking' && !task.can_check ? <span className="hr-muted">Waiting for {task.checker_name ?? 'the checker'} to check it</span> : null}
              {task.can_run && !isOpenTask(task) && task.status !== 'checking' ? <button type="button" className="btn btn-outline" disabled={busy} onClick={() => void send('open')}><RotateCcw size={15} /> Open again</button> : null}
            </div>
          ) : null}
        </div>
      )}
    </Modal>
  )
}
