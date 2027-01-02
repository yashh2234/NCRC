import type { TrackerRole } from './types'

/**
 * Role configuration aligned with the Namotech Job Tracker Excel.
 *
 * Each role maps to:
 *   - allowedModules: which sidebar items they can see
 *   - dashboardWidgets: which dashboard sections to show
 *   - ownedStages: workflow stages this role is responsible for
 *   - label / color: display properties for the role badge
 */

export interface RoleConfig {
  label: string
  color: string
  bgColor: string
  allowedModules: string[]
  dashboardWidgets: DashboardWidget[]
  ownedStages: string[]
  description: string
}

export type DashboardWidget =
  | 'welcome'
  | 'my_queue'
  | 'my_tasks'
  | 'today_registrations'
  | 'job_metrics'
  | 'financial_snapshot'
  | 'role_queue_counts'
  | 'attention_needed'
  | 'analytics'
  | 'expense_breakdown'
  | 'payment_followups'

/** All that a user with job role Staff can open */
export const STAFF_PAGES = ['attendance', 'my_attendance', 'leave', 'holidays', 'profile'] as const
export const STAFF_ROLE = 'attendance_staff'
export const isStaffUser = (user: AccessUser | null | undefined) => Boolean(user && !user.is_admin && user.tracker_role === STAFF_ROLE)

/** Job role PMC (site people): all they can open. Check in / out from any place, without times */
export const PMC_PAGES = ['dashboard', 'tasks', 'pmc', 'profile'] as const
export const PMC_ROLE = 'pmc'
export const isPmcUser = (user: AccessUser | null | undefined) => Boolean(user && !user.is_admin && user.tracker_role === PMC_ROLE)
/** Job role Client (client portal): not staff; sees only the approved DPRs of the PMC projects linked to them */
export const CLIENT_ROLE = 'client'
export const isClientUser = (user: AccessUser | null | undefined) => Boolean(user && !user.is_admin && user.tracker_role === CLIENT_ROLE)
/** Job roles whose pages are fixed: nothing to tick (backend User::FIXED_ROLES) */
export const isFixedRole = (role: string | null | undefined) => role === STAFF_ROLE || role === PMC_ROLE || role === CLIENT_ROLE

const ROLE_CONFIGS: Record<TrackerRole, RoleConfig> = {
  admin: {
    label: 'Administrator',
    color: '#7c3aed',
    bgColor: '#ede9fe',
    description: 'Full access to all modules and all dashboard data',
    allowedModules: [
      'dashboard', 'tenders', 'jobs', 'inquiries', 'registrations', 'quotations', 'proposals', 'work_orders', 'outsource',
      'reports', 'ulr_add', 'ulr_register', 'ulr_links', 'final_reports', 'billing', 'due_reports',
      'admin', 'users', 'expenses', 'purchase_orders',
      'lab', 'documents', 'roles', 'permissions', 'settings', 'analytics',
      'workflow_templates', 'clients', 'job_types', 'help_guide', 'equipment', 'hr_letters',
    ],
    dashboardWidgets: [
      'welcome', 'my_tasks', 'role_queue_counts', 'job_metrics',
      'financial_snapshot', 'attention_needed', 'analytics', 'expense_breakdown',
    ],
    ownedStages: [], // sees all stages
  },
  office_admin: {
    label: 'Admin',
    color: '#7c3aed',
    bgColor: '#ede9fe',
    description: 'Every page and approval, except Administration and Salary',
    allowedModules: [
      'dashboard', 'tenders', 'jobs', 'inquiries', 'registrations', 'quotations', 'proposals', 'work_orders', 'outsource',
      'reports', 'ulr_add', 'ulr_register', 'ulr_links', 'final_reports', 'billing', 'due_reports',
      'expenses', 'purchase_orders', 'lab', 'documents', 'analytics', 'clients', 'job_types', 'help_guide', 'equipment', 'hr_letters',
    ],
    dashboardWidgets: [
      'welcome', 'my_tasks', 'role_queue_counts', 'job_metrics',
      'financial_snapshot', 'attention_needed', 'analytics', 'expense_breakdown',
    ],
    ownedStages: [],
  },

  registration: {
    label: 'Registration',
    color: '#0891b2',
    bgColor: '#ecfeff',
    description: 'Stages 1 (Registered) & 6 (Report Dispatched) — Job intake, UID generation, dispatch',
    allowedModules: [
      'dashboard', 'tenders', 'jobs', 'inquiries', 'registrations', 'quotations', 'work_orders',
      'billing', 'clients', 'due_reports', 'help_guide',
    ],
    dashboardWidgets: [
      'welcome', 'my_queue', 'my_tasks', 'today_registrations', 'job_metrics',
    ],
    ownedStages: ['1. Registered', '6. Report Dispatched'],
  },

  lab: {
    label: 'Lab & Report',
    color: '#059669',
    bgColor: '#ecfdf5',
    description: 'Stages 2 to 4 — Field/site work, sample collection, lab testing and report drafting',
    allowedModules: [
      'dashboard', 'tenders', 'jobs', 'lab', 'outsource', 'ulr_add', 'ulr_register', 'ulr_links', 'reports', 'final_reports', 'equipment', 'help_guide',
    ],
    dashboardWidgets: [
      'welcome', 'my_queue', 'my_tasks', 'job_metrics',
    ],
    ownedStages: ['2. Field/Site Work', '3. Lab Testing', '4. Report Drafting'],
  },

  /** Old role, now part of Lab & Report (kept so old data still shows a name) */
  report_staff: {
    label: 'Lab & Report',
    color: '#d97706',
    bgColor: '#fffbeb',
    description: 'Stage 4 (Report Drafting) — Report drafting & finalization',
    allowedModules: [
      'dashboard', 'tenders', 'jobs', 'reports', 'final_reports', 'ulr_add', 'ulr_register', 'ulr_links', 'help_guide',
    ],
    dashboardWidgets: [
      'welcome', 'my_queue', 'my_tasks', 'job_metrics',
    ],
    ownedStages: ['4. Report Drafting'],
  },

  accounts: {
    label: 'Accounts',
    color: '#0f766e',
    bgColor: '#f0fdfa',
    description: 'Invoices, payments, expenses and purchase orders',
    allowedModules: [
      'dashboard', 'billing', 'expenses', 'purchase_orders', 'due_reports', 'clients', 'help_guide',
    ],
    dashboardWidgets: [
      'welcome', 'my_tasks', 'financial_snapshot', 'payment_followups',
    ],
    ownedStages: ['7. Payment Pending'],
  },

  manager: {
    label: 'Manager',
    color: '#dc2626',
    bgColor: '#fef2f2',
    description: 'Stage 7 (Payment Pending) — Payment follow-up, financial oversight',
    allowedModules: [
      'dashboard', 'tenders', 'jobs', 'inquiries', 'registrations', 'billing', 'expenses',
      'purchase_orders', 'clients', 'analytics', 'due_reports', 'quotations', 'proposals',
      'work_orders', 'help_guide',
    ],
    dashboardWidgets: [
      'welcome', 'my_queue', 'my_tasks', 'role_queue_counts', 'job_metrics',
      'financial_snapshot', 'attention_needed', 'analytics', 'expense_breakdown',
      'payment_followups',
    ],
    ownedStages: ['7. Payment Pending'],
  },

  // Job role "Staff": attendance, leave and holidays only
  attendance_staff: {
    label: 'Staff',
    color: '#0e7490',
    bgColor: '#ecfeff',
    description: 'Attendance, leave and holidays only',
    allowedModules: [...STAFF_PAGES],
    dashboardWidgets: [],
    ownedStages: [],
  },

  client: {
    label: 'Client',
    color: '#9a3412',
    bgColor: '#fff7ed',
    description: 'Client portal: approved DPRs of their PMC projects',
    allowedModules: [],
    dashboardWidgets: [],
    ownedStages: [],
  },

  pmc: {
    label: 'PMC',
    color: '#0b2a63',
    bgColor: '#eef2fb',
    description: 'Dashboard, Tasks and PMC only',
    allowedModules: [...PMC_PAGES],
    dashboardWidgets: [],
    ownedStages: [],
  },

  // No job role set
  staff: {
    label: '',
    color: '#6b7280',
    bgColor: '#f3f4f6',
    description: 'General staff — basic access',
    allowedModules: [
      'dashboard', 'tenders', 'jobs', 'help_guide',
    ],
    dashboardWidgets: [
      'welcome', 'my_queue', 'my_tasks',
    ],
    ownedStages: [],
  },
}

export function getRoleConfig(role: TrackerRole): RoleConfig {
  return ROLE_CONFIGS[role] ?? ROLE_CONFIGS.staff
}

/**
 * Check if a module is allowed for the given role.
 * Admin always has access to everything.
 */
export function isModuleAllowed(role: TrackerRole, moduleKey: string): boolean {
  if (role === 'admin') return true
  const config = getRoleConfig(role)
  return config.allowedModules.includes(moduleKey)
}

// ─── Per-user feature access ────────────────────────────────────────────

/** Pages an admin can switch on per user in the user form (with BOX_FEATURES: backend User::FEATURE_KEYS). */
export const FEATURES: Array<{ key: string; label: string; group: string }> = [
  { key: 'tenders', label: 'Tenders', group: 'General' },
  { key: 'pmc', label: 'PMC (Daily Progress Reports)', group: 'General' },
  { key: 'inquiries', label: 'Enquiries', group: 'Clients' },
  { key: 'proposals', label: 'Proposals', group: 'Clients' },
  { key: 'dispatch_letter', label: 'Dispatch Letter (vetting)', group: 'Clients' },
  { key: 'registrations', label: 'Client Registrations', group: 'Clients' },
  { key: 'quotations', label: 'Quotations', group: 'Clients' },
  { key: 'work_orders', label: 'Work Orders', group: 'Clients' },
  { key: 'outsource', label: 'Outsource', group: 'Clients' },
  { key: 'reports', label: 'Pending Reports', group: 'Reports' },
  { key: 'ulr_add', label: 'Add ULR', group: 'Reports' },
  { key: 'ulr_register', label: 'ULR Register', group: 'Reports' },
  { key: 'final_reports', label: 'Lab Reports', group: 'Reports' },
  { key: 'ndt_reports', label: 'NDT Reports', group: 'Reports' },
  { key: 'due_reports', label: 'UID w/o Report', group: 'Reports' },
  { key: 'billing', label: 'Invoice', group: 'Billing' },
  { key: 'expenses', label: 'Daily Expenses', group: 'Office' },
  { key: 'purchase_orders', label: 'Purchase Order', group: 'Office' },
  { key: 'documents', label: 'Documents (office files)', group: 'Office' },
  { key: 'equipment', label: 'Equipment Log Sheet', group: 'Office' },
  { key: 'hr_letters', label: 'HR Letters & Salary Slips', group: 'HR' },
  { key: 'admin', label: 'Administration (manage users)', group: 'Admin' },
]

/** Switched on per user in the "Access and approvals" table (backend User::BOX_KEYS); the first two are opened, the others approved. */
export const BOX_FEATURES = [
  { key: 'mail', label: 'Mail', help: 'Can open Mail. Sees the Mail button, reads and sends from the office mailbox, and gets a bell notification when new mail arrives.' },
  { key: 'documents_site', label: 'Documents', help: 'Sees the Documents button. It opens documents.namotech.in in a new tab, where users sign in with their document login.' },
  { key: 'website_cms', label: 'Website CMS', help: 'Sees the Website CMS button. It opens namotech.in/admin in a new tab, where blogs and projects are put on the website (with the website login).' },
  { key: 'attendance_view', label: 'Watch attendance', help: 'Can see everyone’s attendance (Team Attendance: Today, the monthly register and each person’s days). Cannot change it, decide work from home, or see logins and settings.' },
  { key: 'quotation_approve', label: 'Quotations', help: 'Can approve quotations. Quotations made or changed by others wait for approval; until then they cannot be printed or mailed. Also needs access to Quotations.' },
  { key: 'report_approve', label: 'Lab reports', help: 'Can approve lab reports. Until approved a report prints with DRAFT across it and cannot be mailed; a changed one needs approval again. Also needs access to Pending Reports.' },
  { key: 'bill_approve', label: 'Invoices', help: 'Can approve invoices, performa invoices and credit notes. What others make or change waits for approval; recording a payment does not. Also needs access to Invoice.' },
  { key: 'leave_approve', label: 'Leave', help: 'Can approve leave. Nobody decides their own.' },
  { key: 'salary_approve', label: 'Salary', help: 'Sees the monthly Salary Sheet and approves it once the month is over (that locks the month), or sends it back for change with a reason. Cannot change CTC, advances or bank details.' },
  { key: 'attendance_edit', label: 'Attendance', help: 'Can change other people’s attendance (Edit Attendance): mark a day, put in check in / out times, add leave. Not their own; a month that is over only the super admin.' },
] as const

export type BoxFeature = (typeof BOX_FEATURES)[number]['key']

const FEATURE_KEYS = new Set(FEATURES.map((f) => f.key))

/** Always available to every signed-in user. */
const ALWAYS_ALLOWED = ['dashboard', 'profile', 'help_guide', 'tasks', 'meetings', 'requests', 'attendance', 'my_attendance', 'leave', 'holidays']

/** Job role Admin: every page and approval except Administration and Salary (the server adds them; see User::effectiveModules) */
export const OFFICE_ADMIN_ROLE = 'office_admin'

/** Job roles selectable per user (Super admin, full access, is the separate switch). */
export const JOB_ROLES: Array<{ key: Exclude<TrackerRole, 'admin' | 'staff'>; label: string }> = [
  { key: 'office_admin', label: 'Admin' },
  { key: 'registration', label: 'Registration' },
  { key: 'lab', label: 'Lab & Report' },
  { key: 'accounts', label: 'Accounts' },
  { key: 'manager', label: 'Manager' },
  { key: 'pmc', label: 'PMC (site)' },
  { key: 'attendance_staff', label: 'Staff (attendance only)' },
  { key: 'client', label: 'Client (client portal)' },
]

export interface AccessUser {
  is_admin?: boolean
  is_super_admin?: boolean
  tracker_role?: TrackerRole
  allowed_modules?: string[] | null
}

/** The feature keys a user starts with if no per-user list has been saved yet (their job role's defaults). */
export function defaultFeaturesForRole(role: TrackerRole): string[] {
  return getRoleConfig(role).allowedModules.filter((key) => FEATURE_KEYS.has(key))
}

/**
 * Can this user open the given module?
 * Full admins see everything; everyone else opens the pages ticked for them (plus the basic pages).
 * The job role is only a label: it never gives access.
 */
export function canUserAccess(user: AccessUser | null | undefined, requestedKey: string): boolean {
  if (!user) return false
  // Credit notes come from cancelled invoices: same access as Invoice. So have performa invoices
  // Site Data (the NDT site sheets): same access as NDT Reports
  const moduleKey = requestedKey === 'credit_notes' || requestedKey === 'performa' ? 'billing' : requestedKey === 'site_data' ? 'ndt_reports' : requestedKey
  if (moduleKey === 'my_attendance' && user.is_super_admin) return false
  if (isStaffUser(user)) return (STAFF_PAGES as readonly string[]).includes(moduleKey)
  // The PMC team mailbox (pmc@namotech.in) opens Mail for them: the server sends 'mail' when it is added
  if (isPmcUser(user)) return (PMC_PAGES as readonly string[]).includes(moduleKey) || (moduleKey === 'mail' && Array.isArray(user.allowed_modules) && user.allowed_modules.includes('mail'))
  if (ALWAYS_ALLOWED.includes(moduleKey)) return true
  if (user.is_admin) return true
  // Salary approvers see the month's sheet (not advances or CTC)
  if (moduleKey === 'salary' && Array.isArray(user.allowed_modules) && user.allowed_modules.includes('salary_approve')) return true
  // Attendance watchers see Team Attendance (Today and the register only)
  if (moduleKey === 'team' && Array.isArray(user.allowed_modules) && user.allowed_modules.includes('attendance_view')) return true
  return Array.isArray(user.allowed_modules) && user.allowed_modules.includes(moduleKey)
}

/**
 * Check if a dashboard widget should be shown for the given role.
 */
export function shouldShowWidget(role: TrackerRole, widget: DashboardWidget): boolean {
  const config = getRoleConfig(role)
  return config.dashboardWidgets.includes(widget)
}

/**
 * Get human-readable stage names that a role owns.
 */
export function getRoleStageNames(role: TrackerRole): string[] {
  const config = getRoleConfig(role)
  return config.ownedStages
}

/**
 * Priority color mapping for queue items.
 */
export function getPriorityColor(priority: string): { color: string; bg: string } {
  switch (priority?.toLowerCase()) {
    case 'high': return { color: '#dc2626', bg: '#fef2f2' }
    case 'medium': return { color: '#d97706', bg: '#fffbeb' }
    case 'low': return { color: '#059669', bg: '#ecfdf5' }
    default: return { color: '#6b7280', bg: '#f3f4f6' }
  }
}

/**
 * Get the default queue filter tab for a logged-in user role.
 */
export function getUserDefaultRoleTab(role?: TrackerRole): string {
  if (!role) return 'all'
  switch (role) {
    case 'registration': return 'registration'
    case 'lab': return 'lab'
    case 'report_staff': return 'lab'
    case 'manager': return 'manager'
    case 'admin': return 'all'
    default: return 'all'
  }
}
