/** On the computer, Attendance & Leave and Salary are one menu entry each, with their pages as tabs */
export const ATTENDANCE_TABS = [
  ['my_attendance', 'My Attendance'], ['team', 'Team'], ['attendance_edit', 'Edit'], ['leave', 'Leave'], ['holidays', 'Holidays'],
] as const
export type AttendanceTab = (typeof ATTENDANCE_TABS)[number][0]
export const isAttendanceTab = (key: string): key is AttendanceTab => ATTENDANCE_TABS.some(([k]) => k === key)

export const SALARY_TABS = [['salary', 'Salary Sheet'], ['salary_advances', 'Advances'], ['salary_ctc', 'Fixed CTC']] as const
export type SalaryTab = (typeof SALARY_TABS)[number][0]
export const isSalaryTab = (key: string): key is SalaryTab => SALARY_TABS.some(([k]) => k === key)
