import { useEffect, useState } from 'react'
import { BookOpen, Bot, ShieldCheck, Users } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { UsersPage } from './UsersPage'
import { AiProvidersPanel } from '../components/AiProvidersPanel'
import { AccessPanel } from '../components/AccessPanel'
import { CompanyKnowledgePanel } from '../components/CompanyKnowledgePanel'
import { useAuth } from '../lib/auth'
import { onRecordFromHistory, recordFromAddress, showRecordInAddress } from '../lib/backNav'

type Tab = 'users' | 'access' | 'ai' | 'knowledge'
const TABS: Array<{ key: Tab; label: string; icon: LucideIcon; superOnly?: boolean }> = [
  { key: 'users', label: 'Users', icon: Users },
  { key: 'access', label: 'Access & approvals', icon: ShieldCheck },
  { key: 'ai', label: 'AI keys', icon: Bot, superOnly: true },
  { key: 'knowledge', label: 'Company knowledge', icon: BookOpen, superOnly: true },
]

/**
 * Administration in tabs: Users (first), Access & approvals, and for super admins the AI keys and the company
 * knowledge. The tab is in the address (/admin/access), so a refresh, a link or Back / Forward keeps it.
 */
export function AdministrationPage() {
  const { user } = useAuth()
  const tabs = TABS.filter((t) => !t.superOnly || user?.is_admin)
  const fromAddress = (): Tab => {
    const t = recordFromAddress('admin')
    return tabs.some((x) => x.key === t) ? (t as Tab) : 'users'
  }
  const [tab, setTab] = useState<Tab>(fromAddress)
  useEffect(() => onRecordFromHistory('admin', () => setTab(fromAddress())))
  const open = (t: Tab) => { setTab(t); showRecordInAddress('admin', t === 'users' ? null : t) }

  return (
    <div>
      <div className="page-header">
        <div>
          <p className="section-label">Administration</p>
          <h2>Administration</h2>
          <p className="text-muted">People who use NCRC, what each one can open, and the AI settings.</p>
        </div>
      </div>
      <div className="task-tabs adm-tabs" role="tablist" aria-label="Administration">
        {tabs.map(({ key, label, icon: Icon }) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? 'on' : ''} onClick={() => open(key)}>
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>
      {tab === 'users' ? <UsersPage embedded /> : null}
      {tab === 'access' ? <AccessPanel /> : null}
      {tab === 'ai' ? <AiProvidersPanel /> : null}
      {tab === 'knowledge' ? <CompanyKnowledgePanel /> : null}
    </div>
  )
}
