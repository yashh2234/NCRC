import { HolidaysPage } from './HolidaysPage'
import { LeavePage } from './LeavePage'
import { MyAttendancePage } from './MyAttendancePage'
import { TeamPage, Corrections } from './TeamPage'
import { AttendanceEditPage } from './AttendanceEditPage'
import { canUserAccess, type AccessUser } from '../lib/roleConfig'
import { ATTENDANCE_TABS, type AttendanceTab } from '../lib/hubs'

/** Attendance & Leave in one place on the computer: the pages as tabs, only those the user can open */
export function AttendanceHub({ user, tab, onTab }: { user: AccessUser | null; tab: AttendanceTab; onTab: (tab: AttendanceTab) => void }) {
  const tabs = ATTENDANCE_TABS.filter(([key]) => canUserAccess(user, key))
  const shown = tabs.some(([key]) => key === tab) ? tab : tabs[0]?.[0]

  return (
    <div>
      {tabs.length > 1 ? (
        <div className="tab-nav hub-tabs">
          {tabs.map(([key, label]) => <button key={key} type="button" className={`tab-btn${shown === key ? ' active' : ''}`} onClick={() => onTab(key)}>{label}</button>)}
        </div>
      ) : null}
      {shown === 'my_attendance' ? <MyAttendancePage /> : null}
      {shown === 'team' ? <TeamPage /> : null}
      {shown === 'attendance_edit' ? (
        <>
          <AttendanceEditPage />
          {/* Admins decide corrections in Team; users given "Attendance" do it here */}
          {user?.is_admin ? null : <div style={{ marginTop: 16 }}><Corrections onWaiting={() => undefined} /></div>}
        </>
      ) : null}
      {shown === 'leave' ? <LeavePage /> : null}
      {shown === 'holidays' ? <HolidaysPage /> : null}
    </div>
  )
}
