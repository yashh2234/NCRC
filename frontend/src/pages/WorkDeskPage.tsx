import { useState } from 'react'
import { CalendarDays, ExternalLink, ListTodo, NotebookPen } from 'lucide-react'
import { DayPlanner } from '../components/DayPlanner'
import { TasksPage } from './TasksPage'
import { MeetingsPage } from './MeetingsPage'
import { OPEN_TASK_KEY } from '../lib/tasks'
import { OPEN_MEETING_KEY } from '../lib/meetings'
import { openPageInNewTab } from '../lib/backNav'
import { useMobileLayout } from '../mobile/useMobile'

type Tab = 'day' | 'tasks' | 'meetings'
const TAB_STORE = 'work_desk_tab'
const TABS: Array<[Tab, string, typeof ListTodo]> = [['day', 'My day', NotebookPen], ['tasks', 'Tasks', ListTodo], ['meetings', 'Meetings', CalendarDays]]

/**
 * Work Desk: my day planner, tasks and meetings in one place. Opened as Meetings (a meeting notification), or with a
 * task to show, it starts on that tab; otherwise on Tasks. `tasksOnly` (job role PMC): just the tasks.
 */
export function WorkDeskPage({ start, tasksOnly = false }: { start: 'tasks' | 'meetings'; tasksOnly?: boolean }) {
  const [tab, setTabState] = useState<Tab>(() => {
    if (start === 'meetings' || sessionStorage.getItem(OPEN_MEETING_KEY)) return 'meetings'
    if (sessionStorage.getItem(OPEN_TASK_KEY)) return 'tasks'
    // "Open in new tab" starts the new tab on the tab open there (once); otherwise always Tasks
    const once = localStorage.getItem(TAB_STORE) as Tab | null
    localStorage.removeItem(TAB_STORE)
    return once === 'day' || once === 'meetings' ? once : 'tasks'
  })
  const [mobile] = useMobileLayout()
  const setTab = (t: Tab) => setTabState(t)

  if (tasksOnly) return <div className="wd"><TasksPage /></div>

  const tabs = (
    <div className="wd-tabs" role="tablist" aria-label="Work Desk">
      {TABS.map(([key, label, Icon]) => (
        <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? 'is-on' : undefined} onClick={() => setTab(key)}>
          <Icon size={16} /> {label}
        </button>
      ))}
    </div>
  )
  // The new tab starts on the tab open here
  const newTab = mobile ? null : (
    <button type="button" className="btn btn-outline wd-newtab" title="Open in new tab" aria-label="Open in new tab" onClick={() => { localStorage.setItem(TAB_STORE, tab); openPageInNewTab('tasks') }}>
      <ExternalLink size={16} />
    </button>
  )

  // Tasks: the page tabs sit in the tasks' own bar (one bar)
  if (tab === 'tasks') return <div className="wd"><TasksPage desk={tabs} deskEnd={newTab} /></div>

  return (
    <div className="wd">
      <div className="wd-head">
        {tabs}
        {newTab}
      </div>
      {tab === 'day' ? (
        <DayPlanner onOpenTasks={() => setTab('tasks')} onOpenMeeting={(m) => { sessionStorage.setItem(OPEN_MEETING_KEY, String(m.id)); setTab('meetings') }} />
      ) : <MeetingsPage />}
    </div>
  )
}
