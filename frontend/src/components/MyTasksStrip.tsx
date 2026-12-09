import { useCallback, useEffect, useState } from 'react'
import { ListTodo } from 'lucide-react'
import { OPEN_TASK_KEY, byUrgency, isOverdue, takePrimedMyOpenTasks, tasksApi, type Task } from '../lib/tasks'
import { DueText, PriorityPill } from '../pages/TasksPage'

const SHOWN = 5

/** Top of the dashboard: the open tasks given to me, most urgent first. Nothing shows when there are none. */
export function MyTasksStrip({ onOpen }: { onOpen: (key: string) => void }) {
  const [tasks, setTasks] = useState<Task[]>([])
  const load = useCallback(() => { tasksApi.list('mine', 'open').then(({ data }) => setTasks([...data].sort(byUrgency))).catch(() => {}) }, [])
  // No timer (the hosting allows few requests at once): loaded when the dashboard opens (after the Work Desk too,
  // so a changed task shows), and when the user comes back to the tab after 2 minutes or more
  useEffect(() => {
    const primed = takePrimedMyOpenTasks()
    if (primed) setTasks([...primed].sort(byUrgency))
    else load()
    let hidden = 0
    const back = () => {
      if (document.visibilityState !== 'visible') { hidden = Date.now(); return }
      if (hidden && Date.now() - hidden > 120000) load()
    }
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [load])

  if (!tasks.length) return null
  const late = tasks.filter(isOverdue).length
  const open = (id?: number) => {
    if (id) sessionStorage.setItem(OPEN_TASK_KEY, String(id))
    onOpen('tasks')
  }
  return (
    <section className="hd-tasks" aria-label="My open tasks">
      <div className="hd-tasks__head">
        <ListTodo size={18} color="#4f46e5" />
        <h3>My tasks</h3>
        <span className="hd-tasks__count">{tasks.length}</span>
        {late ? <span className="hd-tasks__late">{late} overdue</span> : null}
        <button type="button" className="hd-tasks__all" onClick={() => open()}>{tasks.length > SHOWN ? `See all ${tasks.length}` : 'Open Tasks'}</button>
      </div>
      <ul className="hd-tasks__list">
        {tasks.slice(0, SHOWN).map((t) => (
          <li key={t.id}>
            <button type="button" className={`hd-tasks__item${isOverdue(t) ? ' hd-tasks__item--late' : ''}`} onClick={() => open(t.id)}>
              <PriorityPill priority={t.priority} />
              <span className="hd-tasks__main">
                <strong>{t.title}</strong>
                <span>from {t.created_by_name}{t.status === 'in_progress' ? ' · in progress' : ''}</span>
              </span>
              <DueText task={t} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
