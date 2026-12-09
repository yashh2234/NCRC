import type { ReactNode } from 'react'
import { Hourglass, LogIn } from 'lucide-react'
import { checkInLock, OPEN_BEFORE_CHECK_IN, openCheckIn, useAttendanceStatus } from '../lib/attendanceStatus'

/**
 * Before check in (or while a check in without location waits for approval) only Dashboard, Leave, My Attendance,
 * Holidays, Work Desk and the profile open; other pages say "Check in first".
 */
export function CheckInGate({ page, children }: { page: string; children: ReactNode }) {
  const { status } = useAttendanceStatus()
  const lock = checkInLock(status)
  if (lock === 'none' || OPEN_BEFORE_CHECK_IN.has(page)) return <>{children}</>
  return (
    <div className="checkin-gate">
      {lock === 'waiting' ? <Hourglass size={34} /> : <LogIn size={34} />}
      <h2>{lock === 'waiting' ? 'Waiting for approval' : 'Check in first'}</h2>
      <p>{lock === 'waiting'
        ? 'You checked in without location. This page opens once an approver accepts your check in.'
        : status?.no_timing ? 'This page opens after you check in.' : 'This page opens after you check in. Until then you can open Dashboard, Leave, My Attendance, Holidays, Work Desk and your profile.'}</p>
      {lock === 'not_in' ? <button type="button" className="btn btn-primary" onClick={openCheckIn}><LogIn size={16} /> Check in</button> : null}
    </div>
  )
}

/** The strip on top of every page until check in */
export function CheckInBanner() {
  const { status } = useAttendanceStatus()
  const lock = checkInLock(status)
  if (lock === 'none') return null
  return (
    <div className={`checkin-banner${lock === 'waiting' ? ' is-waiting' : ''}`} role="status">
      {lock === 'waiting' ? <Hourglass size={17} /> : <LogIn size={17} />}
      <span>{lock === 'waiting'
        ? <>Your check in without location is <strong>waiting for approval</strong>. Some pages open after it is approved.</>
        : status?.approval === 'rejected'
          ? <><strong>{status.approval_site ? 'Your site visit was not approved' : 'Your check in was not approved'}</strong>{status.approval_remark ? ` (${status.approval_remark})` : ''}. {status.approval_site ? 'Check in again from the office or a site.' : 'Turn on the location and check in again.'}</>
          : status?.no_timing ? <><strong>You have not checked in.</strong> PMC opens after you check in.</>
          : <><strong>You have not checked in.</strong> Only Dashboard, Leave, My Attendance, Holidays, Work Desk and your profile open until you do.</>}</span>
      {lock === 'not_in' ? <button type="button" className="btn btn-primary btn-sm" onClick={openCheckIn}>Check in</button> : null}
    </div>
  )
}
