import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Bell, Mail, LogOut, UserRound, LayoutDashboard, Check, ChevronDown, ChevronRight, ListTodo, FileText, PanelLeft, FolderOpen, Smartphone, Globe, HardHat } from 'lucide-react'
import { roleLabelOf } from '../lib/profile'
import { Avatar } from './Avatar'
import type { LucideIcon } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { api, request } from '../lib/api'
import { loadNotificationFeed, loadNotificationFeedIfChanged } from '../lib/notificationFeed'
import { PunchButton } from './PunchButton'
import { openCheckIn } from '../lib/attendanceStatus'
import { CheckInBanner } from './CheckInGate'
import { InstallButton } from './InstallButton'
import type { ModuleKey } from '../lib/types'
import { clearDeepLink, enablePush, moduleForNotification, onServiceWorkerMessage, pushApi, readDeepLink, usePushState } from '../lib/pwa'
import { inTab, unreadByTab, visibleTabs, type NotifCategory, type NotifTab } from '../lib/notifTabs'
import { showSaved } from '../lib/toast'
import { isPmcUser, isStaffUser } from '../lib/roleConfig'
import { iconMap } from './navIcons'
import { desktopForcedOnPhone } from '../mobile/useMobile'


interface NavItem {
  key: string
  label: string
}

interface NavGroup {
  label: string
  icon: LucideIcon
  items: NavItem[]
}

interface AppShellProps {
  groups: NavGroup[]
  /** Documents button left of Mail (documents.namotech.in) */
  showTenders: boolean
  /** PMC (Daily Progress Reports), right below Tenders */
  showPmc?: boolean
  showDocuments: boolean
  /** Website CMS button left of Documents (namotech.in/admin: blogs and projects) */
  showWebsiteCms: boolean
  /** Shown as the Mail button in the top bar when the user has Mail access. */
  onOpenMail?: () => void
  /** A finished tender analysis, clicked in the notifications */
  onOpenAnalysis?: (id: number) => void
  activeModule: string
  onModuleChange: (key: string) => void
  children: React.ReactNode
}

interface NotificationItem {
  id: number
  type: string
  title: string
  message: string | null
  data: Record<string, unknown> | null
  read: boolean
  created_at: string | null
  time_ago: string | null
  category?: NotifCategory
  can_mark?: boolean
}

/** The Namotech document drive (its own logins) */
const DOCUMENTS_URL = 'https://documents.namotech.in'
const WEBSITE_CMS_URL = 'https://namotech.in/admin'

const COMPACT_BREAKPOINT = 1024

function isCompactViewport() {
  return typeof window !== 'undefined' && window.innerWidth <= COMPACT_BREAKPOINT
}

const STANDALONE_TITLES: Record<string, string> = {
  dashboard: 'Dashboard',
  inquiries: 'Enquiries',
  proposals: 'Proposals',
  tenders: 'Tenders',
  pmc: 'PMC',
  tasks: 'Work Desk',
  meetings: 'Work Desk',
  profile: 'My Profile',
}

export function AppShell({ groups, showTenders, showPmc, showDocuments, showWebsiteCms, onOpenMail, onOpenAnalysis, activeModule, onModuleChange, children }: AppShellProps) {
  const { user, logout, error, setMe } = useAuth()
  const [showUserMenu, setShowUserMenu] = useState(false)
  const userMenuRef = useRef<HTMLDivElement>(null)
  const staff = isStaffUser(user)
  // Job role PMC has the tasks only, without My day and Meetings
  const deskLabel = isPmcUser(user) ? 'Tasks' : 'Work Desk'
  const [notifications, setNotifications] = useState<NotificationItem[]>([])
  const [unread, setUnread] = useState(0)
  const [showNotifs, setShowNotifs] = useState(false)
  const [notifTab, setNotifTab] = useState<NotifTab>('all')
  const notifCounts = unreadByTab(notifications)
  const shownNotifs = inTab(notifications, notifTab)
  const [drawerOpen, setDrawerOpen] = useState<boolean>(() => {
    if (isCompactViewport()) return false
    const saved = localStorage.getItem('sidebar_drawer_open')
    return saved !== null ? saved === 'true' : true
  })

  const toggleDrawer = () => {
    setFly(null)
    setDrawerOpen((prev) => {
      const next = !prev
      // Only remember the desktop preference; on small screens the drawer is an overlay
      if (!isCompactViewport()) localStorage.setItem('sidebar_drawer_open', String(next))
      return next
    })
  }

  const pageTitle = (activeModule === 'tasks' ? deskLabel : STANDALONE_TITLES[activeModule])
    ?? groups.flatMap((group) => group.items).find((item) => item.key === activeModule)?.label
    ?? 'Dashboard'
  // The page's menu icon sits in a small navy tile before its name in the top bar
  const PageIcon = activeModule === 'profile' ? UserRound : (iconMap[activeModule === 'meetings' ? 'tasks' : activeModule] || LayoutDashboard)

  const navigate = (key: string) => {
    onModuleChange(key)
    if (isCompactViewport()) setDrawerOpen(false)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isCompactViewport()) setDrawerOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(() => {
    const saved = localStorage.getItem('nav_expanded_v2')
    return saved ? new Set(JSON.parse(saved)) : new Set(['Clients', 'Reports', 'Billing', 'Office', 'HR'])
  })

  // Minimised menu (computer): pointing at a group icon shows its pages in a small panel beside it
  const mini = !drawerOpen && !isCompactViewport()
  const [fly, setFly] = useState<{ group: NavGroup; top: number; left: number } | null>(null)
  const flyTimer = useRef<number | undefined>(undefined)
  const keepFly = () => window.clearTimeout(flyTimer.current)
  const dropFly = () => { keepFly(); flyTimer.current = window.setTimeout(() => setFly(null), 180) }
  const openFly = (group: NavGroup, el: HTMLElement) => {
    keepFly()
    const r = el.getBoundingClientRect()
    const height = 46 + group.items.length * 38
    setFly({ group, left: r.right + 8, top: Math.max(8, Math.min(r.top, window.innerHeight - height - 8)) })
  }
  const notifRef = useRef<HTMLDivElement>(null)

  const toggleGroup = (label: string) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev)
      if (next.has(label)) next.delete(label)
      else next.add(label)
      localStorage.setItem('nav_expanded_v2', JSON.stringify([...next]))
      return next
    })
  }

  // Sidebar blocks below Dashboard and Work Desk (Tenders, PMC and the groups): dragged into the user's own order,
  // saved to the login (app_prefs.menu) so it follows them to any computer
  const menuOrder = user?.menu_order ?? null
  const [dragKey, setDragKey] = useState<string | null>(null)
  const [dragOrder, setDragOrder] = useState<string[] | null>(null)
  const saveMenu = (order: string[] | null) => {
    if (!user) return
    setMe({ ...user, menu_order: order })
    request('/me/menu-order', { method: 'PUT', body: JSON.stringify({ order: order ?? [] }) })
      .catch(() => { setMe({ ...user, menu_order: menuOrder }); showSaved('Could not save the menu order') })
  }
  /** While dragging: the dragged block takes the place of the one under the pointer (above it in its top half) */
  const moveOver = (overKey: string, e: React.DragEvent<HTMLDivElement>) => {
    if (!dragKey || !dragOrder || overKey === dragKey) return
    const box = e.currentTarget.getBoundingClientRect()
    const after = e.clientY > box.top + box.height / 2
    const rest = dragOrder.filter((k) => k !== dragKey)
    const at = rest.indexOf(overKey) + (after ? 1 : 0)
    const next = [...rest.slice(0, at), dragKey, ...rest.slice(at)]
    if (next.join('|') !== dragOrder.join('|')) setDragOrder(next)
  }
  const finishDrag = (save: boolean) => {
    if (save && dragOrder && dragKey) {
      const normal = defaultBlocks.join('|')
      saveMenu(dragOrder.join('|') === normal ? null : dragOrder)
    }
    setDragKey(null)
    setDragOrder(null)
  }

  /** `fresh` after marking something: do not reuse a request that was already on its way */
  const loadNotifs = useCallback(async (fresh = false) => {
    try {
      const feed = await loadNotificationFeed(fresh)
      setNotifications(feed.data)
      setUnread(feed.count)
    } catch { }
  }, [])

  /** The timer: a small check; the list is asked again only when something changed */
  const checkNotifs = useCallback(async () => {
    try {
      const feed = await loadNotificationFeedIfChanged()
      if (feed) { setNotifications(feed.data); setUnread(feed.count) }
    } catch { }
  }, [])

  useEffect(() => {
    void loadNotifs()
    // Poll so new notifications show up without reloading the page
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void checkNotifs()
    }, 60000)
    return () => window.clearInterval(timer)
  }, [loadNotifs, checkNotifs])

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setShowNotifs(false)
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) setShowUserMenu(false)
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])


  const openNotif = (n: NotificationItem) => {
    if (!n.read) void handleMarkRead(n.id); if (n.type === 'task' && Number(n.data?.task_id)) sessionStorage.setItem('open_task', String(n.data?.task_id)); if (n.type === 'meeting' && Number(n.data?.meeting_id)) sessionStorage.setItem('open_meeting', String(n.data?.meeting_id)); if (n.type === 'staff_request' && Number(n.data?.request_id)) sessionStorage.setItem('open_request', String(n.data?.request_id)); if (n.type === 'pmc_dpr' && Number(n.data?.report_id)) sessionStorage.setItem('open_pmc_report', String(n.data?.report_id)); if (n.type === 'pmc_wpr' && Number(n.data?.weekly_id)) sessionStorage.setItem('open_pmc_wpr', String(n.data?.weekly_id)); if (n.type === 'pmc_schedule' && Number(n.data?.schedule_id)) sessionStorage.setItem('open_pmc_schedule', String(n.data?.schedule_id)); if (n.type === 'pmc_visit' && Number(n.data?.visit_id)) sessionStorage.setItem('open_pmc_visit', String(n.data?.visit_id)); if (n.type === 'pmc_mpr' && Number(n.data?.monthly_id)) sessionStorage.setItem('open_pmc_mpr', String(n.data?.monthly_id)); if (n.type === 'pmc_pour' && Number(n.data?.pour_id)) sessionStorage.setItem('open_pmc_pour', String(n.data?.pour_id)); if (n.type === 'new_mail' && onOpenMail) { setShowNotifs(false); openMail() } if (n.type === 'tender_analysis' && onOpenAnalysis && Number(n.data?.analysis_id)) { setShowNotifs(false); onOpenAnalysis(Number(n.data?.analysis_id)) } const target = ({ quotation_approval: 'quotations', bill_approval: 'billing', credit_note_approval: 'credit_notes', performa_approval: 'performa', approval_needed: 'reports', leave: 'leave', attendance: user?.is_admin ? 'team' : 'my_attendance', company_knowledge: 'admin', inquiry_handover: 'inquiries', tender_responsible: 'tenders', pmc_dpr: 'pmc', pmc_wpr: 'pmc', pmc_schedule: 'pmc', pmc_visit: 'pmc', pmc_mpr: 'pmc', pmc_pour: 'pmc', task: 'tasks', meeting: 'meetings', staff_request: 'requests', salary: 'salary', salary_ctc: 'salary_ctc' } as const)[n.type as 'quotation_approval'] ?? (/^(team_|activity_|remind_)/.test(n.type) ? moduleForNotification(n.type, Boolean(user?.is_admin)) as ModuleKey | null ?? undefined : undefined); if (target) { setShowNotifs(false); navigate(target) }
  }

  // Desktop alerts: the same push as the phone, in Chrome / Edge on the computer
  const [desktopPush, setDesktopPush] = usePushState()
  const [pushReady, setPushReady] = useState(false)
  const [askHidden, setAskHidden] = useState(() => Number(localStorage.getItem('desktop_alerts_ask_after') || 0) > Date.now())
  const hideAsk = (days: number) => { localStorage.setItem('desktop_alerts_ask_after', String(Date.now() + days * 86400000)); setAskHidden(true) }
  useEffect(() => { pushApi.config().then((c) => setPushReady(Boolean(c.public_key))).catch(() => undefined) }, [])
  const turnOnDesktop = async () => {
    try {
      const config = await pushApi.config()
      if (!config.public_key) { window.alert('Desktop alerts are not set up on the server yet.'); return }
      const state = await enablePush(config.public_key)
      setDesktopPush(state)
      if (state === 'on') showSaved('Desktop alerts on')
      else if (state === 'blocked') window.alert("The browser blocked notifications. Allow them for this site (lock icon in the address bar), then try again.")
    } catch (e) { window.alert(e instanceof Error ? e.message : 'Could not turn on desktop alerts') }
  }

  // A desktop alert clicked: open its page (the app was open, or it was opened by the click)
  useEffect(() => {
    const open = (href: string) => {
      const link = readDeepLink(href)
      if (!link.notificationId && !link.type) return
      if (link.notificationId) void api.markNotificationRead(link.notificationId).then(() => loadNotifs(true)).catch(() => undefined)
      const target = link.tab ?? (link.type ? moduleForNotification(link.type, Boolean(user?.is_admin)) : null)
      if (target) navigate(target as ModuleKey)
      // "Check out reminder": open the check out
      if (link.punch) window.setTimeout(openCheckIn, 300)
      clearDeepLink()
    }
    open(window.location.href)
    return onServiceWorkerMessage((msg) => { if (msg.type === 'open-url' && msg.url) open(msg.url) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleSpam = async (n: NotificationItem, spam: boolean) => {
    try {
      const res = await api.markNotificationSpam(n.id, spam)
      showSaved(res.message)
      await loadNotifs(true)
    } catch (e) { window.alert(e instanceof Error ? e.message : 'Could not change it') }
  }

  const handleMarkRead = async (id: number) => {
    try {
      await api.markNotificationRead(id)
      await loadNotifs(true)
    } catch { }
  }

  /** Opening Mail is seeing the new mail: its notifications no longer count */
  const openMail = () => {
    onOpenMail?.()
    api.markAllNotificationsRead('new_mail').then(() => loadNotifs(true)).catch(() => undefined)
  }

  const handleMarkAllRead = async () => {
    try {
      await api.markAllNotificationsRead(undefined, notifTab === 'all' ? undefined : notifTab)
      await loadNotifs(true)
    } catch { }
  }

  const renderGroup = (group: NavGroup) => {
    const isExpanded = expandedGroups.has(group.label)
    const GroupIcon = group.icon

    // Single-item groups render as a direct nav button (no dropdown)
    if (group.items.length === 1) {
      const item = group.items[0]
      const Icon = iconMap[item.key] || LayoutDashboard
      return (
        <button
          key={group.label}
          className={activeModule === item.key ? 'active' : ''}
          onClick={() => navigate(item.key)}
          type="button"
          aria-label={group.label}
          title={mini ? group.label : undefined}
        >
          <Icon size={17} />
          {group.label}
        </button>
      )
    }

    return (
      <div key={group.label} className={group.items.some((item) => item.key === activeModule) ? 'nav-group nav-group--current' : 'nav-group'}
        onMouseEnter={mini ? (e) => openFly(group, e.currentTarget) : undefined} onMouseLeave={mini ? dropFly : undefined}>
        <button
          className="nav-group-header"
          onClick={(e) => (mini ? openFly(group, e.currentTarget) : toggleGroup(group.label))}
          type="button"
          aria-label={group.label}
          aria-haspopup={mini ? 'menu' : undefined}
        >
          <GroupIcon size={15} />
          <span>{group.label}</span>
          {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        </button>
        {isExpanded ? group.items.map((item) => {
          const Icon = iconMap[item.key] || LayoutDashboard
          return (
            <button
              className={activeModule === item.key ? 'active nav-child' : 'nav-child'}
              key={item.key}
              onClick={() => navigate(item.key)}
              type="button"
            >
              <Icon size={15} />
              {item.label}
            </button>
          )
        }) : null}
      </div>
    )
  }
  const blockList: Array<[string, React.ReactNode]> = [
    ...(showTenders ? [['tenders', (
      <button className={activeModule === 'tenders' ? 'active' : ''} onClick={() => navigate('tenders')} type="button">
        <FileText size={17} />
        Tenders
      </button>
    )] as [string, React.ReactNode]] : []),
    ...(showPmc ? [['pmc', (
      <button className={activeModule === 'pmc' ? 'active' : ''} onClick={() => navigate('pmc')} type="button">
        <HardHat size={17} />
        PMC
      </button>
    )] as [string, React.ReactNode]] : []),
    ...groups.map((group) => [`g:${group.label}`, renderGroup(group)] as [string, React.ReactNode]),
  ]
  const defaultBlocks = blockList.map(([k]) => k)
  // Saved order first; a block not in it (new, or newly allowed) keeps its normal place after them
  const wanted = dragOrder ?? menuOrder ?? defaultBlocks
  const rank = (k: string) => { const i = wanted.indexOf(k); return i < 0 ? wanted.length + defaultBlocks.indexOf(k) : i }
  const orderedBlocks = [...blockList].sort((a, b) => rank(a[0]) - rank(b[0]))

  return (
    <main className={`app-shell ${drawerOpen ? 'drawer-open' : 'drawer-closed'}`}>
      <div className="drawer-backdrop" onClick={() => setDrawerOpen(false)} aria-hidden="true" />

      <aside className="sidebar" aria-label="Main navigation">
        <div className="sidebar-brand">
          <img className="sidebar-brand__img" src={`${import.meta.env.BASE_URL}namotech-logo.png`} alt="Namotech Consultancy" />
          <img className="sidebar-brand__mark" src={`${import.meta.env.BASE_URL}favicon.png`} alt="Namotech Consultancy" />
          {/* The menu button sits right of the logo (on a phone or tablet the top bar has one too, to open the hidden menu) */}
          <button
            className="sidebar-drawer-toggle sidebar-brand__toggle"
            onClick={toggleDrawer}
            type="button"
            title={isCompactViewport() ? 'Hide menu' : drawerOpen ? 'Minimise menu (icons only)' : 'Show the full menu'}
            aria-label={isCompactViewport() ? 'Hide menu' : drawerOpen ? 'Minimise menu' : 'Show the full menu'}
            aria-expanded={drawerOpen}
          >
            <PanelLeft size={18} />
          </button>
        </div>

        <nav>
          {/* Dashboard is always at top, outside groups */}
          {staff ? null : (
            <>
              <button
                className={activeModule === 'dashboard' ? 'active' : ''}
                onClick={() => navigate('dashboard')}
                type="button"
              >
                <LayoutDashboard size={17} />
                Dashboard
              </button>
              <button
                className={activeModule === 'tasks' || activeModule === 'meetings' ? 'active' : ''}
                onClick={() => navigate('tasks')}
                type="button"
              >
                <ListTodo size={17} />
                {deskLabel}
              </button>
            </>
          )}
          {orderedBlocks.map(([key, node]) => (
            <div key={key} className={`nav-block${dragKey === key ? ' is-dragging' : ''}`} draggable
              onDragStart={(e) => { setFly(null); setDragKey(key); setDragOrder(orderedBlocks.map(([k]) => k)); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', key) }}
              onDragOver={(e) => { if (!dragKey) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; moveOver(key, e) }}
              onDrop={(e) => { e.preventDefault(); finishDrag(true) }}
              onDragEnd={() => finishDrag(false)}>
              {node}
            </div>
          ))}
          {menuOrder && !mini ? <button type="button" className="nav-reset" onClick={() => saveMenu(null)} title="Put the menu back in the normal order">Reset menu order</button> : null}
        </nav>
      </aside>
      {mini && fly ? createPortal(
        <div className="nav-flyout" role="menu" aria-label={fly.group.label} style={{ top: fly.top, left: fly.left }} onMouseEnter={keepFly} onMouseLeave={dropFly}>
          <div className="nav-flyout__title">{fly.group.label}</div>
          {fly.group.items.map((item) => {
            const Icon = iconMap[item.key] || LayoutDashboard
            return (
              <button key={item.key} type="button" role="menuitem" className={activeModule === item.key ? 'active' : ''} onClick={() => { setFly(null); navigate(item.key) }}>
                <Icon size={15} /> {item.label}
              </button>
            )
          })}
        </div>,
        document.body,
      ) : null}

      <section className="workspace">
        <header className="topbar">
          <div className="topbar__title">
            {/* Phone and tablet: the menu is hidden, so its button sits left of the page heading */}
            <button
              className="sidebar-drawer-toggle topbar__menu"
              onClick={toggleDrawer}
              type="button"
              title={isCompactViewport() ? (drawerOpen ? 'Hide menu' : 'Show menu') : drawerOpen ? 'Minimise menu (icons only)' : 'Show the full menu'}
              aria-label={isCompactViewport() ? (drawerOpen ? 'Hide menu' : 'Show menu') : drawerOpen ? 'Minimise menu' : 'Show the full menu'}
              aria-expanded={drawerOpen}
            >
              <PanelLeft size={18} />
            </button>
            <h1 className="topbar__heading">
              <span className="topbar__icon" aria-hidden="true"><PageIcon size={16} /></span>
              <span className="topbar__name">{pageTitle}</span>
            </h1>
          </div>
          <div className="topbar-actions">
            {/*
            <div ref={searchRef} style={{ position: 'relative' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{ position: 'relative', width: 260 }}>
                  <Search size={15} style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: 'var(--gray-300)' }} />
                  <input
                    type="text"
                    placeholder="Search UID, tests, clients..."
                    value={searchQuery}
                    onChange={(e) => handleSearchInput(e.target.value)}
                    style={{
                      width: '100%', paddingLeft: 40, paddingRight: 14,
                      minHeight: 38, borderRadius: 999,
                      border: '1px solid var(--color-border)',
                      background: 'var(--gray-50)',
                      fontSize: '0.84rem', outline: 'none',
                      transition: 'border-color 0.15s, box-shadow 0.15s',
                    }}
                    onFocus={(e) => { e.target.style.borderColor = 'var(--color-primary)'; e.target.style.boxShadow = '0 0 0 3px var(--color-primary-ring)' }}
                    onBlur={(e) => { e.target.style.borderColor = 'var(--color-border)'; e.target.style.boxShadow = 'none' }}
                  />
                </div>
                <button className="icon-button" onClick={() => setShowFilters(!showFilters)} type="button" title="Filters"
                  style={{ background: showFilters ? 'var(--color-primary-tint)' : undefined, color: showFilters ? 'var(--color-primary)' : undefined }}>
                  <Filter size={16} />
                </button>
              </div>

              {showFilters ? (
                <div style={{ display: 'flex', gap: 8, padding: '10px 0', flexWrap: 'wrap', alignItems: 'center' }}>
                  <input value={filterStage} onChange={e => setFilterStage(e.target.value)} placeholder="Stage" style={{ width: 110, fontSize: '0.78rem', padding: '6px 10px', borderRadius: 8, border: '1px solid var(--color-border)', background: 'var(--color-surface)' }} />
                  <div style={{ width: 150 }}><DepartmentSelector value={filterDept} onChange={setFilterDept} placeholder="Dept" /></div>
                  <DateRangeFilter start={filterDateFrom} end={filterDateTo} onApply={(start, end) => { setFilterDateFrom(start); setFilterDateTo(end) }} />
                  <button className="icon-button" onClick={() => { setFilterStage(''); setFilterDept(null); setFilterDateFrom(''); setFilterDateTo('') }} type="button" title="Clear filters"><X size={14} /></button>
                </div>
              ) : null}

              Search results dropdown
              {showResults ? (
                <div style={{
                  position: 'absolute', top: '100%', right: 0, marginTop: 8,
                  width: 420, maxHeight: 400, overflowY: 'auto',
                  background: 'var(--color-surface)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius-lg)',
                  boxShadow: 'var(--shadow-lg)',
                  zIndex: 100,
                }}>
                  {searching ? <p style={{ padding: 20, color: 'var(--gray-400)', textAlign: 'center', fontSize: '0.85rem' }}>Searching...</p>
                    : searchResults.length === 0 ? <p style={{ padding: 20, color: 'var(--gray-400)', textAlign: 'center', fontSize: '0.85rem' }}>No results found.</p>
                      : searchResults.map((r) => (
                        <div key={`${r.type}-${r.id}`}
                          style={{
                            padding: '12px 16px',
                            borderBottom: '1px solid var(--color-border-light)',
                            cursor: 'pointer',
                            transition: 'background 0.15s',
                          }}
                          onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--gray-50)')}
                          onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                          onClick={() => { setShowResults(false); setSearchQuery('') }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <strong style={{ fontSize: '0.88rem', color: 'var(--gray-900)' }}>{r.uid_no}</strong>
                            <span style={{ fontSize: '0.7rem', color: 'var(--color-primary)', background: 'var(--color-primary-tint)', padding: '2px 10px', borderRadius: 999, fontWeight: 600 }}>{r.type}</span>
                          </div>
                          <div style={{ fontSize: '0.82rem', color: 'var(--gray-600)', marginTop: 2 }}>{r.title}</div>
                          <div style={{ fontSize: '0.76rem', color: 'var(--gray-400)' }}>{r.subtitle} {r.mobile ? `| ${r.mobile}` : ''}</div>
                        </div>
                      ))}
                </div>
              ) : null}
            </div>

            */}
            {desktopForcedOnPhone() ? (
              <button className="topbar-mail topbar-phone-layout" type="button" title="Use the phone layout" aria-label="Use the phone layout"
                onClick={() => { localStorage.removeItem('force_desktop_layout'); window.location.reload() }}>
                <Smartphone size={17} /> <span>App view</span>
              </button>
            ) : null}
            <InstallButton />
            {user?.is_super_admin ? null : <PunchButton />}
            {showWebsiteCms ? (
              <a className="topbar-mail" href={WEBSITE_CMS_URL} target="_blank" rel="noopener noreferrer" title="Open the website admin (blogs and projects) in a new tab" aria-label="Website CMS">
                <Globe size={17} /> <span>Website CMS</span>
              </a>
            ) : null}
            {showDocuments ? (
              <a className="topbar-mail" href={DOCUMENTS_URL} target="_blank" rel="noopener noreferrer" title="Open Namotech Documents in a new tab" aria-label="Documents">
                <FolderOpen size={17} /> <span>Documents</span>
              </a>
            ) : null}
            {onOpenMail ? (
              <button className="topbar-mail" onClick={openMail} type="button" title="Check mails" aria-label="Check mails">
                <Mail size={17} /> <span>Mail</span>
              </button>
            ) : null}
            {/* Notifications */}
            <div ref={notifRef} className="notif-wrap">
              <button className="icon-button" onClick={() => { void loadNotifs(); setShowNotifs((s) => !s) }} type="button" title="Notifications" aria-label="Notifications">
                <Bell size={18} />
                {unread > 0 ? <span className="notif-badge" aria-label={`${unread} unread`}>{unread > 99 ? '99+' : unread}</span> : null}
              </button>
              {showNotifs ? (
                <div className="notif-panel">
                  <div className="notif-panel__top">
                  <div className="notif-panel__head">
                    <strong>Notifications</strong>
                    <span style={{ flex: 1 }} />
                    {desktopPush === 'off' ? <button className="btn btn-outline btn-xs" type="button" onClick={() => void turnOnDesktop()} title="Windows pop-ups for new notifications, also when this tab is in the background">Desktop alerts</button> : null}
                    {desktopPush === 'blocked' ? <span className="notif-head-note" title="Allow notifications for this site in the browser's address bar (the lock icon), then reload">Desktop alerts blocked</span> : null}
                    {notifCounts[notifTab] > 0 ? <button className="btn btn-outline btn-xs" onClick={() => void handleMarkAllRead()} type="button"><Check size={13} /> Mark {notifTab === 'all' ? 'all' : 'these'} read</button> : null}
                  </div>
                  <div className="notif-tabs" role="tablist">
                    {visibleTabs(notifications).map((t) => (
                      <button key={t.key} type="button" role="tab" aria-selected={notifTab === t.key} className={notifTab === t.key ? 'active' : ''} onClick={() => setNotifTab(t.key)}>
                        {t.label}{notifCounts[t.key] ? <span className="notif-tabs__n">{notifCounts[t.key]}</span> : null}
                      </button>
                    ))}
                  </div>
                  </div>
                  {notifTab === 'spam' ? <p className="notif-hint">Promotional mail and what you mark as spam. It does not ring the bell or the phone.</p> : null}
                  {shownNotifs.length === 0 ? (
                    <p className="notif-empty">{notifTab === 'spam' ? 'No spam' : notifTab === 'approvals' ? 'Nothing waiting for your approval' : "You're all caught up"}</p>
                  ) : (
                    shownNotifs.map((n) => (
                      <div key={n.id} className={`notif-item${n.read ? '' : ' unread'}${n.category === 'approvals' && !n.read ? ' notif-item--waiting' : ''}`} onClick={() => openNotif(n)}>
                        <div className="notif-item__row">
                          <strong>{n.title}</strong>
                          <span>{n.time_ago}</span>
                        </div>
                        {n.message ? <p>{n.message}</p> : null}
                        {n.can_mark ? (
                          <button type="button" className="notif-item__spam" onClick={(e) => { e.stopPropagation(); void handleSpam(n, n.category !== 'spam') }}
                            title={n.category === 'spam' ? 'Show these in the bell again' : n.type === 'new_mail' ? 'Send mail from this sender to Spam' : 'Send this kind of notification to Spam'}>
                            {n.category === 'spam' ? 'Not spam' : 'Spam'}
                          </button>
                        ) : null}
                      </div>
                    ))
                  )}
                </div>
              ) : null}
            </div>

            {/* Actions */}
            <div className="topbar-user-wrap" ref={userMenuRef}>
              <button
                className="topbar-user"
                onClick={() => setShowUserMenu((v) => !v)}
                type="button"
                title={[user?.name, roleLabelOf(user)].filter(Boolean).join(' · ')}
                aria-haspopup="menu"
                aria-expanded={showUserMenu}
              >
                <Avatar className="topbar-avatar" name={user?.name} />
                <span className="topbar-user__name">{user?.name || 'User'}</span>
                <ChevronDown size={16} />
              </button>
              {showUserMenu ? (
                <div className="topbar-user-menu" role="menu">
                  <div className="topbar-user-menu__who">
                    <strong>{user?.name || user?.username}</strong>
                    <span>{roleLabelOf(user)}</span>
                  </div>
                  <button type="button" role="menuitem" onClick={() => { setShowUserMenu(false); onModuleChange('profile') }}>
                    <UserRound size={16} /> My profile
                  </button>
                  <button type="button" role="menuitem" className="topbar-user-menu__logout" onClick={() => { setShowUserMenu(false); void logout() }}>
                    <LogOut size={16} /> Log out
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        <div className="workspace-body">
          {error ? <div className="error-banner">{error}</div> : null}

          {/* Opening the site: ask once for desktop alerts (the browser's own prompt needs a click) */}
          {pushReady && !askHidden && desktopPush === 'off' ? (
            <div className="alerts-ask" role="region" aria-label="Desktop alerts">
              <Bell size={20} />
              <div>
                <strong>Turn on desktop alerts?</strong>
                <span>A Windows pop-up for approvals, tasks and mail, even when this tab is in the background.</span>
              </div>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => void turnOnDesktop()}>Allow</button>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => hideAsk(7)}>Not now</button>
            </div>
          ) : null}
          {pushReady && !askHidden && desktopPush === 'blocked' ? (
            <div className="alerts-ask alerts-ask--blocked" role="region" aria-label="Desktop alerts">
              <Bell size={20} />
              <div>
                <strong>Desktop alerts are blocked in this browser</strong>
                <span>Click the lock icon left of the web address → Notifications → Allow, then reload this page.</span>
              </div>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => window.location.reload()}>Reload</button>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => hideAsk(30)}>Hide</button>
            </div>
          ) : null}

          {user?.is_super_admin ? null : <CheckInBanner />}
          {children}
        </div>
      </section>
    </main>
  )
}
