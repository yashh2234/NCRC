import { AuthProvider, useAuth } from './lib/auth'
import { LoginPage } from './pages/LoginPage'
import type { Inquiry } from './lib/inquiries'
import { AppShell } from './components/AppShell'
import { TenderAnalysesDock, TenderAnalysesProvider } from './components/TenderAnalyses'
import { useTenderAnalyses } from './lib/tenderAnalyses'
import { TENDER_SUMMARY_TAB } from './lib/tenderTab'
import { MobileApp } from './mobile/MobileApp'
import { useMobileLayout } from './mobile/useMobile'
import { Suspense, useCallback, useEffect, useRef, useState, useMemo } from 'react'
import { lazyPage, PageLoading } from './lib/lazyPage'
import { IS_MAIL_TAB, leaveMailTab, openMailTab } from './lib/mailTab'
import type { ModuleKey } from './lib/types'
import { canUserAccess, isClientUser, isPmcUser, isStaffUser } from './lib/roleConfig'
import { CheckInGate } from './components/CheckInGate'
import { onPageFromHistory, pageFromAddress, showPageInAddress } from './lib/backNav'
import { LoadingScreen } from './components/LoadingScreen'
import { Toaster } from './components/Toaster'
import { HomeDashboard } from './components/HomeDashboard'
import { PmcHome } from './components/PmcHome'
import { isAttendanceTab, isSalaryTab } from './lib/hubs'
import { Briefcase, ClipboardList, Handshake, FlaskConical, Users, ReceiptText, CalendarCheck, type LucideIcon } from 'lucide-react'

// Each page is downloaded when it is first opened (the app was one 2 MB file before anything showed)
const ClientPortal = lazyPage(() => import('./pages/ClientPortal').then((m) => ({ default: m.ClientPortal })))
const UsersPage = lazyPage(() => import('./pages/UsersPage').then((m) => ({ default: m.UsersPage })))
const RegistrationsPage = lazyPage(() => import('./pages/RegistrationsPage').then((m) => ({ default: m.RegistrationsPage })))
const BillingPage = lazyPage(() => import('./pages/BillingPage').then((m) => ({ default: m.BillingPage })))
const ReportsPage = lazyPage(() => import('./pages/ReportsPage').then((m) => ({ default: m.ReportsPage })))
const RolesPage = lazyPage(() => import('./pages/RolesPage').then((m) => ({ default: m.RolesPage })))
const ExpensesPage = lazyPage(() => import('./pages/ExpensesPage').then((m) => ({ default: m.ExpensesPage })))
const PurchaseOrdersPage = lazyPage(() => import('./pages/PurchaseOrdersPage').then((m) => ({ default: m.PurchaseOrdersPage })))
const DocumentsPage = lazyPage(() => import('./pages/DocumentsPage').then((m) => ({ default: m.DocumentsPage })))
const EquipmentPage = lazyPage(() => import('./pages/EquipmentPage').then((m) => ({ default: m.EquipmentPage })))
const HrLettersPage = lazyPage(() => import('./pages/HrLettersPage').then((m) => ({ default: m.HrLettersPage })))
const DueReportsPage = lazyPage(() => import('./pages/DueReportsPage').then((m) => ({ default: m.DueReportsPage })))
const FinalReportsPage = lazyPage(() => import('./pages/FinalReportsPage').then((m) => ({ default: m.FinalReportsPage })))
const UlrLinkPage = lazyPage(() => import('./pages/UlrLinkPage').then((m) => ({ default: m.UlrLinkPage })))
const UlrRegisterPage = lazyPage(() => import('./pages/UlrRegisterPage').then((m) => ({ default: m.UlrRegisterPage })))
const WorkflowTemplatesPage = lazyPage(() => import('./pages/WorkflowTemplatesPage').then((m) => ({ default: m.WorkflowTemplatesPage })))
const ClientsPage = lazyPage(() => import('./pages/ClientsPage').then((m) => ({ default: m.ClientsPage })))
const AnalyticsPage = lazyPage(() => import('./pages/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage })))
const QuotationsPage = lazyPage(() => import('./pages/QuotationsPage'))
const ProposalsPage = lazyPage(() => import('./pages/ProposalsPage').then((m) => ({ default: m.ProposalsPage })))
const VettingLettersPage = lazyPage(() => import('./pages/VettingLettersPage').then((m) => ({ default: m.VettingLettersPage })))
const NdtReportsPage = lazyPage(() => import('./pages/NdtReportsPage').then((m) => ({ default: m.NdtReportsPage })))
const SiteDataPage = lazyPage(() => import('./pages/SiteDataPage').then((m) => ({ default: m.SiteDataPage })))
const WorkOrdersPage = lazyPage(() => import('./pages/WorkOrdersPage'))
const OutsourcePage = lazyPage(() => import('./pages/OutsourcePage'))
const JobTypesPage = lazyPage(() => import('./pages/JobTypesPage').then((m) => ({ default: m.JobTypesPage })))
const PerformaPage = lazyPage(() => import('./pages/PerformaPage').then((m) => ({ default: m.PerformaPage })))
const PmcPage = lazyPage(() => import('./pages/PmcPage').then((m) => ({ default: m.PmcPage })))
const TenderPage = lazyPage(() => import('./pages/TenderPage').then((m) => ({ default: m.TenderPage })))
const InquiriesPage = lazyPage(() => import('./pages/InquiriesPage').then((m) => ({ default: m.InquiriesPage })))
const MyAttendancePage = lazyPage(() => import('./pages/MyAttendancePage').then((m) => ({ default: m.MyAttendancePage })))
const WorkDeskPage = lazyPage(() => import('./pages/WorkDeskPage').then((m) => ({ default: m.WorkDeskPage })))
const LeavePage = lazyPage(() => import('./pages/LeavePage').then((m) => ({ default: m.LeavePage })))
const ProfilePage = lazyPage(() => import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })))
const RequestsPage = lazyPage(() => import('./pages/RequestsPage').then((m) => ({ default: m.RequestsPage })))
const HolidaysPage = lazyPage(() => import('./pages/HolidaysPage').then((m) => ({ default: m.HolidaysPage })))
const TeamPage = lazyPage(() => import('./pages/TeamPage').then((m) => ({ default: m.TeamPage })))
const SalaryPage = lazyPage(() => import('./pages/SalaryPage').then((m) => ({ default: m.SalaryPage })))
const AttendanceEditPage = lazyPage(() => import('./pages/AttendanceEditPage').then((m) => ({ default: m.AttendanceEditPage })))
const AdministrationPage = lazyPage(() => import('./pages/AdministrationPage').then((m) => ({ default: m.AdministrationPage })))
const MailPage = lazyPage(() => import('./pages/MailPage').then((m) => ({ default: m.MailPage })))
const TenderSummaryTab = lazyPage(() => import('./pages/TenderSummaryTab').then((m) => ({ default: m.TenderSummaryTab })))
const AttendanceHub = lazyPage(() => import('./pages/AttendanceHub').then((m) => ({ default: m.AttendanceHub })))
const SalaryHub = lazyPage(() => import('./pages/SalaryHub').then((m) => ({ default: m.SalaryHub })))

interface NavItem {
  key: string
  label: string
}

interface NavGroup {
  label: string
  icon: LucideIcon
  items: NavItem[]
}

function AuthenticatedApp() {
  const { user } = useAuth()
  // Computer: the page in the address (/tenders) opens on refresh or from a bookmark; checked against access in Workspace
  const [activeModule, setActiveModule] = useState<ModuleKey>(() => (pageFromAddress() ?? 'dashboard') as ModuleKey)
  const showTenderPage = useCallback(() => setActiveModule('tenders' as ModuleKey), [])

  // Job role Client: the client portal only (the server refuses every other page to them)
  if (isClientUser(user)) return <Suspense fallback={<LoadingScreen />}><ClientPortal /></Suspense>

  return (
    <TenderAnalysesProvider enabled={canUserAccess(user, 'tenders')} onOpen={showTenderPage}>
      <Workspace activeModule={activeModule} setActiveModule={setActiveModule} />
    </TenderAnalysesProvider>
  )
}

interface WorkspaceProps {
  activeModule: ModuleKey
  setActiveModule: (key: ModuleKey) => void
}

function Workspace({ activeModule, setActiveModule }: WorkspaceProps) {
  const { user } = useAuth()
  const { open: openAnalysis } = useTenderAnalyses()
  const canUseMail = canUserAccess(user, 'mail')

  const trackerRole = user?.tracker_role ?? 'staff'
  const [mobile, setDesktopLayout] = useMobileLayout()

  // All possible nav groups
  const allGroups: NavGroup[] = [
    {
      label: 'Business',
      icon: Handshake,
      items: [
        { key: 'inquiries', label: 'Enquiries' },
        { key: 'quotations', label: 'Quotations' },
        { key: 'proposals', label: 'Proposals' },
        { key: 'dispatch_letter', label: 'Dispatch Letter' },
        { key: 'documents', label: 'Documents' },
      ],
    },
    {
      label: 'Clients',
      icon: ClipboardList,
      items: [
        { key: 'registrations', label: 'Client Registrations' },
        { key: 'work_orders', label: 'Work Orders' },
        { key: 'outsource', label: 'Outsource' },
      ],
    },
    {
      label: 'Reports',
      icon: FlaskConical,
      items: [
        { key: 'ulr_add', label: 'Add ULR' },
        { key: 'ulr_register', label: 'Manage ULR Register' },
        { key: 'reports', label: 'Pending Reports' },
        { key: 'final_reports', label: 'Lab Reports' },
        { key: 'site_data', label: 'Site Data' },
        { key: 'ndt_reports', label: 'NDT Reports' },
        { key: 'due_reports', label: 'UID w/o Report' },
      ],
    },
    {
      label: 'Billing',
      icon: ReceiptText,
      items: [
        { key: 'billing', label: 'Invoice' },
        { key: 'performa', label: 'Performa Invoice' },
        { key: 'credit_notes', label: 'Credit Note' },
      ],
    },
    {
      label: 'Office',
      icon: Briefcase,
      items: [
        { key: 'requests', label: 'Requests' },
        { key: 'expenses', label: 'Daily Expenses' },
        { key: 'purchase_orders', label: 'Purchase Order' },
        { key: 'equipment', label: 'Equipment Log' },
      ],
    },
    {
      label: 'HR',
      icon: CalendarCheck,
      items: [
        { key: 'my_attendance', label: 'My Attendance' },
        { key: 'leave', label: 'Leave' },
        { key: 'holidays', label: 'Holiday Calendar' },
        { key: 'team', label: 'Team Attendance' },
        { key: 'attendance_edit', label: 'Edit Attendance' },
        { key: 'salary', label: 'Salary Sheet' },
        { key: 'salary_advances', label: 'Advances' },
        { key: 'salary_ctc', label: 'Fixed CTC' },
        { key: 'hr_letters', label: 'HR Letters' },
      ],
    },
    {
      label: 'Administration',
      icon: Users,
      items: [
        { key: 'admin', label: 'Manage Users & Groups' },
      ],
    },
  ]

  // Filter nav groups by the user's feature access (per-user list, or job-role defaults)
  const groups = useMemo(() => {
    return allGroups
      .map((group) => ({
        ...group,
        items: group.items.filter((item) => canUserAccess(user, item.key)),
      }))
      .filter((group) => group.items.length > 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, trackerRole])

  // Computer menu: Attendance & Leave and Salary are one entry each under HR; their pages are tabs inside
  const deskGroups = useMemo(() => groups.map((group) => {
    if (group.label !== 'HR') return group
    const items: NavGroup['items'] = []
    if (group.items.some((i) => isAttendanceTab(i.key))) items.push({ key: 'attendance', label: 'Attendance & Leave' })
    if (group.items.some((i) => isSalaryTab(i.key))) items.push({ key: 'salary', label: 'Salary' })
    items.push(...group.items.filter((i) => !isAttendanceTab(i.key) && !isSalaryTab(i.key)))
    return { ...group, items }
  }), [groups])
  // Browser Back / Forward (computer): each page opened is a history entry with its own address
  const opened = useRef(false)
  useEffect(() => {
    // A page in the address the user may not open: the dashboard instead (the phone app's own screens start with m_)
    if (activeModule !== 'dashboard' && !activeModule.startsWith('m_') && activeModule !== 'mail' && !canUserAccess(user, activeModule)) { setActiveModule('dashboard' as ModuleKey); return }
    if (mobile) return
    showPageInAddress(activeModule, !opened.current)
    opened.current = true
  }, [activeModule, mobile, user, setActiveModule])
  useEffect(() => {
    if (mobile) return
    return onPageFromHistory((key) => setActiveModule((key === 'dashboard' || canUserAccess(user, key) ? key : 'dashboard') as ModuleKey))
  }, [mobile, user, setActiveModule])

  const deskActive = activeModule === 'attendance' || isAttendanceTab(activeModule) ? 'attendance'
    : isSalaryTab(activeModule) ? 'salary' : activeModule

  // When user clicks a module, check they have access
  const handleModuleChange = (key: string) => {
    if (canUserAccess(user, key)) {
      setBillingUid('')
      setActiveModule(key as ModuleKey)
    }
  }

  // Pages for the dashboard's quick actions: the menu, plus the pages that sit outside the menu groups
  const dashModules = useMemo(() => [
    { key: 'tasks', label: 'Work Desk' },
    ...(canUserAccess(user, 'tenders') ? [{ key: 'tenders', label: 'Tenders' }] : []),
    ...(canUserAccess(user, 'pmc') ? [{ key: 'pmc', label: 'PMC' }] : []),
    ...groups.flatMap((g) => g.items),
    ...(canUseMail ? [{ key: 'mail', label: 'Mail' }] : []),
  ], [groups, user, canUseMail])

  // "View" in the registration table's Bill column opens Billing filtered to that UID
  const [billingUid, setBillingUid] = useState('')
  const canViewBilling = canUserAccess(user, 'billing')
  const openBillingForUid = (uid: string) => {
    if (!canViewBilling) return
    setBillingUid(uid)
    setActiveModule('billing' as ModuleKey)
  }
  // "Create" in the Bill column starts a new bill for that UID
  const [createBillUid, setCreateBillUid] = useState('')
  const createBillForUid = (uid: string) => {
    if (!canViewBilling) return
    setBillingUid('')
    setCreateBillUid(uid)
    setActiveModule('billing' as ModuleKey)
  }
  const clearCreateBillUid = useCallback(() => setCreateBillUid(''), [])
  // "Move to quotation" in an enquiry opens Quotations with a new quotation filled in from it
  const [quoteFrom, setQuoteFrom] = useState<Inquiry | null>(null)
  const canQuote = canUserAccess(user, 'quotations')
  const moveToQuotation = (inquiry: Inquiry) => {
    if (!canQuote) return
    setQuoteFrom(inquiry)
    setActiveModule('quotations' as ModuleKey)
  }
  const clearQuoteFrom = useCallback(() => setQuoteFrom(null), [])

  /** The screen of a module; the same pages are used on the computer and in the phone app */
  const renderPage = (key: string): React.ReactNode => <CheckInGate page={key}><Suspense fallback={<PageLoading />}>{pageOf(key)}</Suspense></CheckInGate>
  const pageOf = (key: string): React.ReactNode => {
    if (key.startsWith('report')) return <ReportsPage defaultType={key.startsWith('report_') ? key.replace('report_', '') : undefined} />
    switch (key) {
      case 'tenders': return <TenderPage />
      case 'pmc': return <PmcPage />
      case 'admin': return <AdministrationPage />
      case 'users': return <UsersPage />
      case 'roles': return <RolesPage />
      case 'clients': return <ClientsPage />
      case 'quotations': return <QuotationsPage fromInquiry={quoteFrom} onFromInquiryHandled={clearQuoteFrom} />
      case 'proposals': return <ProposalsPage />
      case 'site_data': return <SiteDataPage />
      case 'ndt_reports': return <NdtReportsPage />
      case 'dispatch_letter': return <VettingLettersPage />
      case 'work_orders': return <WorkOrdersPage />
      case 'inquiries': return <InquiriesPage onMoveToQuotation={canQuote ? moveToQuotation : undefined} />
      // Work Desk: My day, Tasks and Meetings
      case 'tasks': return <WorkDeskPage key="tasks" start="tasks" tasksOnly={isPmcUser(user)} />
      case 'meetings': return <WorkDeskPage key="meetings" start="meetings" />
      case 'my_attendance': return <MyAttendancePage />
      case 'leave': return <LeavePage />
      case 'holidays': return <HolidaysPage />
      case 'requests': return <RequestsPage />
      case 'profile': return <ProfilePage />
      case 'team': return <TeamPage />
      case 'attendance_edit': return <AttendanceEditPage />
      case 'salary': case 'salary_advances': case 'salary_ctc': return <SalaryPage key={key} view={key} />
      case 'registrations': return <RegistrationsPage onViewBill={canViewBilling ? openBillingForUid : undefined} onCreateBill={canViewBilling ? createBillForUid : undefined} />
      case 'billing': return <BillingPage uidFilter={billingUid} onClearUidFilter={() => setBillingUid('')} createForUid={createBillUid} onCreateHandled={clearCreateBillUid} />
      case 'performa': return <PerformaPage />
      case 'credit_notes': return <BillingPage mode="credit_notes" />
      case 'expenses': return <ExpensesPage />
      case 'purchase_orders': return <PurchaseOrdersPage />
      case 'documents': return <DocumentsPage />
      case 'equipment': return <EquipmentPage />
      case 'hr_letters': return <HrLettersPage />
      case 'due_reports': return <DueReportsPage />
      case 'final_reports': return <FinalReportsPage />
      case 'outsource': return <OutsourcePage />
      case 'ulr_add': return <UlrLinkPage />
      case 'ulr_register': return <UlrRegisterPage />
      case 'analytics': return <AnalyticsPage />
      case 'workflow_templates': return <WorkflowTemplatesPage />
      case 'job_types': return <JobTypesPage />
      default: return null
    }
  }

  if (mobile) {
    const extras = isStaffUser(user) ? [] : [
      { key: 'tasks', label: isPmcUser(user) ? 'Tasks' : 'Work Desk' },
      ...(canUserAccess(user, 'tenders') ? [{ key: 'tenders', label: 'Tenders' }] : []),
      ...(canUserAccess(user, 'pmc') ? [{ key: 'pmc', label: 'PMC' }] : []),
    ]
    return (
      <>
        <MobileApp
          groups={groups}
          extras={extras}
          canMail={canUseMail}
          activeModule={activeModule}
          setActiveModule={(key) => {
            // The phone app's own screens and Mail are not features to check
            if (key === 'dashboard' || key.startsWith('m_') || (key === 'mail' && canUseMail)) setActiveModule(key as ModuleKey)
            else handleModuleChange(key)
          }}
          renderPage={renderPage}
          onOpenAnalysis={canUserAccess(user, 'tenders') ? openAnalysis : undefined}
          onUseDesktop={() => { setActiveModule('dashboard' as ModuleKey); setDesktopLayout(true) }}
        />
        <TenderAnalysesDock />
      </>
    )
  }

  return (
    <>
    <AppShell
      groups={deskGroups}
      showTenders={canUserAccess(user, 'tenders')}
      showPmc={canUserAccess(user, 'pmc')}
      showDocuments={canUserAccess(user, 'documents_site')}
      showWebsiteCms={canUserAccess(user, 'website_cms')}
      onOpenMail={canUseMail ? openMailTab : undefined}
      onOpenAnalysis={canUserAccess(user, 'tenders') ? openAnalysis : undefined}
      activeModule={deskActive as ModuleKey}
      onModuleChange={handleModuleChange}
    >
      <div className="view visible">
        <Suspense fallback={<PageLoading />}>
        {activeModule === 'dashboard' && isStaffUser(user) ? (
          <>
            {/* Staff: My day (hours, this month, leave, next holiday) above the month */}
            <HomeDashboard modules={[]} onOpen={handleModuleChange} />
            {renderPage('my_attendance')}
          </>
        ) : activeModule === 'dashboard' && isPmcUser(user) ? (
          <PmcHome onOpen={handleModuleChange} />
        ) : activeModule === 'dashboard' ? (
          <HomeDashboard modules={dashModules} onOpen={(key) => { if (key === 'mail') { if (canUseMail) openMailTab() } else handleModuleChange(key) }} />
        ) : activeModule === 'attendance' || isAttendanceTab(activeModule) ? (
          <CheckInGate page={activeModule === 'attendance' ? 'my_attendance' : activeModule}>
            <AttendanceHub user={user} tab={activeModule === 'attendance' ? 'my_attendance' : activeModule} onTab={(key) => setActiveModule(key)} />
          </CheckInGate>
        ) : isSalaryTab(activeModule) ? (
          <SalaryHub user={user} tab={activeModule} onTab={(key) => setActiveModule(key)} />
        ) : renderPage(activeModule)}
        </Suspense>
      </div>
    </AppShell>
    <TenderAnalysesDock />
    </>
  )
}

/** Mail in its own browser tab (/mail) */
function MailTab() {
  const { user } = useAuth()
  useEffect(() => { document.title = 'Mail · Namotech Software' }, [])
  if (!user) return <LoadingScreen />
  if (!canUserAccess(user, 'mail')) return <div className="loading-screen"><p>You do not have access to Mail.</p></div>
  return <Suspense fallback={<LoadingScreen />}><MailPage onBack={leaveMailTab} /></Suspense>
}

/** One tender summary in its own browser tab (/tender-summary?id=12) */
function TenderSummaryOnly({ id }: { id: number }) {
  const { user } = useAuth()
  if (!user) return <LoadingScreen />
  if (!canUserAccess(user, 'tenders')) return <div className="loading-screen"><p>You do not have access to Tenders.</p></div>
  return <Suspense fallback={<LoadingScreen />}><TenderSummaryTab id={id} /></Suspense>
}

export default function App() {
  return (
    <AuthProvider>
      <AppInner />
      <Toaster />
    </AuthProvider>
  )
}

function AppInner() {
  const { token, loading } = useAuth()

  if (loading) {
    return (
      <LoadingScreen />
    )
  }

  if (!token) {
    return <LoginPage />
  }

  if (TENDER_SUMMARY_TAB) return <TenderSummaryOnly id={TENDER_SUMMARY_TAB} />
  return IS_MAIL_TAB ? <MailTab /> : <AuthenticatedApp />
}
