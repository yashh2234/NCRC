import { SalaryPage } from './SalaryPage'
import { canUserAccess, type AccessUser } from '../lib/roleConfig'
import { SALARY_TABS, type SalaryTab } from '../lib/hubs'

/** Salary in one place on the computer: sheet, advances and CTC as tabs (approvers only see the sheet) */
export function SalaryHub({ user, tab, onTab }: { user: AccessUser | null; tab: SalaryTab; onTab: (tab: SalaryTab) => void }) {
  const tabs = SALARY_TABS.filter(([key]) => canUserAccess(user, key))
  const shown = tabs.some(([key]) => key === tab) ? tab : tabs[0]?.[0] ?? 'salary'

  return (
    <div>
      {tabs.length > 1 ? (
        <div className="tab-nav hub-tabs">
          {tabs.map(([key, label]) => <button key={key} type="button" className={`tab-btn${shown === key ? ' active' : ''}`} onClick={() => onTab(key)}>{label}</button>)}
        </div>
      ) : null}
      <SalaryPage key={shown} view={shown} />
    </div>
  )
}
