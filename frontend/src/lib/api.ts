import type { Tender, TenderInput } from './tenders'
import { openReportPrint } from './reportPrint'
import type { NotifCategory } from './notifTabs'
import type { Inquiry, InquiryCallInput, InquiryInput } from './inquiries'
import type {
  AuditLogEntry,
  BillingItem,
  BillingRecord,
  CubeReport,
  DashboardResponse,
  LoginSession,
  PurchaseOrder,
  Registration,
  RoleSummary,
  SmsLogEntry,
  User,
  UserRecord,
  Invoice,
} from './types'

/** My profile, opened: this month so far (null when attendance isn't kept) and own bank account */
export interface MyProfile {
  kept: boolean
  month: { month: string; present: number; half_days: number; absent: number; paid_leave_used: number; offs: number; paid_days: number; paid_leave_left: number; paid_leave_per_month: number } | null
  bank: { bank_name: string | null; account_no: string | null; ifsc: string | null } | null
}

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '/api'
const configuredOrigin = BASE_URL.replace(/\/api\/?$/, '')
const developmentOrigin = import.meta.env.DEV
  ? `${window.location.protocol}//${window.location.hostname}:8000`
  : ''
export const API_ORIGIN = configuredOrigin || developmentOrigin

/**
 * The old software's first server (ncrcsw.platinawebservices.com) is offline, but the
 * same files are kept on software.namotech.in under the same path, so links are rewritten.
 */
const MOVED_FILE_HOSTS: Array<[RegExp, string]> = [
  [/^(https?:)?\/\/ncrcsw\.platinawebservices\.com\//i, 'https://software.namotech.in/'],
]

export function resolveFileUrl(filePath: string): string {
  let value = filePath.trim()
  for (const [pattern, replacement] of MOVED_FILE_HOSTS) value = value.replace(pattern, replacement)
  if (/^(https?:)?\/\//i.test(value)) return value

  const normalized = value.replace(/^\/+/, '')
  if (normalized.startsWith('assets/')) {
    return `${API_ORIGIN}/${normalized}`
  }

  return `${API_ORIGIN}/${normalized.startsWith('storage/') ? normalized : `storage/${normalized}`}`
}

function getToken(): string | null {
  return window.localStorage.getItem('legacy_erp_token')
}

function setToken(token: string | null): void {
  if (token) {
    window.localStorage.setItem('legacy_erp_token', token)
  } else {
    window.localStorage.removeItem('legacy_erp_token')
  }
}

/** Stays with this browser, so a login from a new device can be noticed */
function deviceId(): string {
  let id = window.localStorage.getItem('device_id')
  if (!id) {
    id = Array.from(window.crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')
    window.localStorage.setItem('device_id', id)
  }
  return id
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken()
  const response = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      Accept: 'application/json',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  })

  const payload = await response.json().catch(() => ({}))

  if (!response.ok) {
    if (response.status === 401) {
      setToken(null)
    }
    // The status and the answer go with the error (e.g. wait_seconds after too many wrong passwords)
    throw Object.assign(new Error(payload.message ?? 'Request failed'), { status: response.status, data: payload })
  }

  return payload as T
}

export interface BootPart { status: number; body: unknown }
export interface ApiNotification { id: number; type: string; title: string; message: string | null; data: Record<string, unknown> | null; read: boolean; created_at: string | null; time_ago: string | null; category?: NotifCategory; can_mark?: boolean }
export interface NotificationFeed { data: ApiNotification[]; count: number; stamp?: string }

export const api = {
  forgotPassword(email: string): Promise<{ message: string }> {
    return request('/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    })
  },

  resetPassword(email: string, code: string, password: string, password_confirmation: string): Promise<{ message: string }> {
    return request('/reset-password', {
      method: 'POST',
      body: JSON.stringify({ email, code, password, password_confirmation }),
    })
  },


  login(email: string, password: string): Promise<{ token: string; user: User }> {
    return request('/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, device_id: deviceId() }),
    })
  },

  logout(): Promise<{ message: string }> {
    return request('/logout', { method: 'POST' })
  },

  me(): Promise<{ user: User }> {
    return request('/me')
  },

  sessions(): Promise<{ data: LoginSession[]; active_count: number }> {
    return request('/sessions')
  },

  /** My profile → Your devices: sign out every other device (this one stays) */
  signOutOtherSessions(): Promise<{ message: string }> {
    return request('/sessions/sign-out-others', { method: 'POST' })
  },

  revokeSession(sessionId: number): Promise<{ message: string }> {
    return request(`/sessions/${sessionId}`, { method: 'DELETE' })
  },

  dashboardSummary(): Promise<DashboardResponse> {
    return request('/dashboard/summary')
  },

  myQueue(): Promise<{ role: string; queue: import('./types').MyQueueItem[]; total: number }> {
    return request('/dashboard/my-queue')
  },

  roles(): Promise<{ data: RoleSummary[] }> {
    return request('/roles')
  },

  users(): Promise<{ data: UserRecord[] }> {
    return request('/users')
  },
  /** `tasks`: for giving tasks (also users with job role PMC) */
  assignableUsers(tasks = false): Promise<{ data: Array<{ id: number; name: string; tracker_role?: string }> }> {
    return request(`/users/assignable${tasks ? '?tasks=1' : ''}`)
  },

  createUser(data: Record<string, unknown>): Promise<{ message: string; user: UserRecord }> {
    return request('/users', { method: 'POST', body: JSON.stringify(data) })
  },

  updateUser(id: number, data: Record<string, unknown>): Promise<{ message: string; user: UserRecord }> {
    return request(`/users/${id}`, { method: 'PUT', body: JSON.stringify(data) })
  },

  deleteUser(id: number): Promise<{ message: string }> {
    return request(`/users/${id}`, { method: 'DELETE' })
  },

  registrations(): Promise<{ data: Registration[] }> {
    return request('/registrations')
  },

  createRegistration(data: Record<string, unknown>): Promise<{ message: string; registration: Registration }> {
    return request('/registrations', { method: 'POST', body: JSON.stringify(data) })
  },

  updateRegistration(id: number, data: Record<string, unknown>): Promise<{ message: string; registration: Registration }> {
    return request(`/registrations/${id}`, { method: 'PUT', body: JSON.stringify(data) })
  },

  billingDue(): Promise<{ data: BillingItem[] }> {
    return request('/billing/due')
  },

  billingDueAttached(): Promise<{ data: BillingItem[] }> {
    return request('/billing/due-attached')
  },

  billingNotUpdated(): Promise<{ data: BillingItem[] }> {
    return request('/billing/not-updated')
  },

  billingList(params?: Record<string, string>): Promise<{ data: BillingRecord[] }> {
    const qs = params ? '?' + new URLSearchParams(params).toString() : ''
    return request(`/billing${qs}`)
  },

  createBilling(data: Record<string, unknown>): Promise<{ message: string; data: BillingRecord }> {
    return request('/billing', { method: 'POST', body: JSON.stringify(data) })
  },

  updateBilling(id: number, data: Record<string, unknown>): Promise<{ message: string; data: BillingRecord }> {
    return request(`/billing/${id}`, { method: 'PUT', body: JSON.stringify(data) })
  },

  deleteBilling(id: number): Promise<{ message: string }> {
    return request(`/billing/${id}`, { method: 'DELETE' })
  },

  updateRegistrationBilling(id: number, data: Record<string, unknown>): Promise<{ message: string; data: Record<string, unknown> }> {
    return request(`/billing/registration/${id}`, { method: 'PUT', body: JSON.stringify(data) })
  },

  sendSms(id: number): Promise<{ message: string }> {
    return request('/billing/send-sms', { method: 'POST', body: JSON.stringify({ id }) })
  },

  sendAllSms(): Promise<{ message: string }> {
    return request('/billing/send-all-sms', { method: 'POST' })
  },

  smsLog(): Promise<{ data: SmsLogEntry[] }> {
    return request('/billing/sms-log')
  },

  reportTypes(): Promise<{ data: Array<{ key: string; label: string; total: number; pending: number; testing: number; generated: number; assigned_to_me: number }> }> {
    return request('/reports/types')
  },

  reports(type: string): Promise<{ data: CubeReport[]; type: string; count: number; page: number; per_page: number; last_page: number }> {
    return request(`/reports/${type}`)
  },

  reportDetail(type: string, reportId: number): Promise<{ report: unknown; details: unknown[] }> {
    return request(`/reports/${type}/${reportId}`)
  },

  updateReport(type: string, reportId: number, data: any): Promise<{ message: string; report: any }> {
    return request(`/reports/${type}/${reportId}`, { method: 'PUT', body: JSON.stringify(data) })
  },

  /** Opens the lab report print (laid out like the lab's Excel formats) in a new tab with the print dialog */
  printLabReport(type: string, reportId: number, sign = false): Promise<void> {
    return openReportPrint(() => this.reportDetail(type, reportId), type, sign)
  },

  createCubeReport(data: Record<string, unknown>): Promise<{ message: string }> {
    return request('/reports/cube', { method: 'POST', body: JSON.stringify(data) })
  },

  createLabReport(type: string, data: Record<string, unknown>): Promise<{ message: string; iReportId: number }> {
    return request(`/reports/${type}/create`, { method: 'POST', body: JSON.stringify(data) })
  },

  deleteReport(type: string, reportId: number): Promise<{ message: string }> {
    return request(`/reports/${type}/${reportId}`, { method: 'DELETE' })
  },

  approveReport(reportId: number): Promise<{ message: string }> {
    return request(`/reports/${reportId}/approve`, { method: 'POST' })
  },

  cancelReport(reportId: number, remark?: string): Promise<{ message: string }> {
    return request(`/reports/${reportId}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ cancel_remark: remark ?? '' }),
    })
  },

  assignReport(reportId: number, assignedTo: number): Promise<{ message: string; status: string }> {
    return request(`/reports/${reportId}/assign`, {
      method: 'POST',
      body: JSON.stringify({ assigned_to: assignedTo }),
    })
  },

  startTesting(reportId: number): Promise<{ message: string }> {
    return request(`/reports/${reportId}/start-testing`, { method: 'POST' })
  },

  generateReport(reportId: number): Promise<{ message: string }> {
    return request(`/reports/${reportId}/generate-report`, { method: 'POST' })
  },

  reportTimeline(reportId: number): Promise<{ data: Array<{ event: string; timestamp: string | null; icon: string; user?: string }> }> {
    return request(`/reports/${reportId}/timeline`)
  },

  myAssigned(): Promise<{ data: CubeReport[]; count: number }> {
    return request('/lab/assigned')
  },

  profile(): Promise<{ data: MyProfile }> {
    return request('/auth/profile')
  },

  updateProfile(data: { firstname: string; lastname: string; email: string; phone: string; gender: number; date_of_birth: string }): Promise<{ message: string; user: User }> {
    return request('/auth/profile', { method: 'PUT', body: JSON.stringify(data) })
  },

  changePassword(data: { current_password?: string; new_password: string; new_password_confirmation: string }): Promise<{ message: string }> {
    return request('/auth/change-password', { method: 'POST', body: JSON.stringify(data) })
  },

  notifications(): Promise<{ data: ApiNotification[] }> {
    return request('/notifications')
  },

  unreadCount(): Promise<{ count: number }> {
    return request('/notifications/unread-count')
  },

  /** The list and the unread count in one request */
  notificationFeed(): Promise<NotificationFeed> {
    return request('/notifications/feed')
  },

  /** Changes when a notification arrives or is read anywhere: the feed is asked again only then */
  notificationState(): Promise<{ stamp: string }> {
    return request('/notifications/state')
  },

  /** Opening the page: each part as the single request would have answered it (status 403: not for this user) */
  bootstrap(): Promise<{ parts: Record<'me' | 'summary' | 'roles' | 'users' | 'registrations' | 'billing_due' | 'sessions' | 'notifications' | 'attendance' | 'push' | 'my_tasks', BootPart> }> {
    return request('/bootstrap')
  },

  markNotificationRead(id: number): Promise<{ message: string }> {
    return request(`/notifications/${id}/read`, { method: 'POST' })
  },

  /** Only those of one type, or of one tab of the bell, when given */
  markAllNotificationsRead(type?: string, category?: NotifCategory): Promise<{ message: string }> {
    return request('/notifications/read-all', { method: 'POST', body: JSON.stringify({ ...(type ? { type } : {}), ...(category ? { category } : {}) }) })
  },

  /** Its sender (mail) or kind goes to Spam from now on, or comes back */
  markNotificationSpam(id: number, spam: boolean): Promise<{ message: string }> {
    return request(`/notifications/${id}/spam`, { method: 'POST', body: JSON.stringify({ spam }) })
  },


  search(q: string): Promise<{ data: Array<{ type: string; id: number; uid_no: string; title: string; subtitle: string; mobile: string | null }> }> {
    return request(`/search?q=${encodeURIComponent(q)}`)
  },

  invoices(params?: Record<string, string>): Promise<{ data: Invoice[]; total: number; current_page: number; last_page: number }> {
    const qs = params ? '?' + new URLSearchParams(params).toString() : ''
    return request(`/invoices${qs}`)
  },

  invoice(id: number): Promise<{ data: Invoice }> {
    return request(`/invoices/${id}`)
  },

  createInvoice(data: Record<string, unknown>): Promise<{ message: string; data: Invoice }> {
    return request('/invoices', { method: 'POST', body: JSON.stringify(data) })
  },

  updateInvoice(id: number, data: Record<string, unknown>): Promise<{ message: string; data: Invoice }> {
    return request(`/invoices/${id}`, { method: 'PUT', body: JSON.stringify(data) })
  },

  deleteInvoice(id: number): Promise<{ message: string }> {
    return request(`/invoices/${id}`, { method: 'DELETE' })
  },

  printInvoice(id: number): Promise<{ html: string }> {
    return request(`/invoices/${id}/print`)
  },

  purchaseOrders(params?: Record<string, string>): Promise<{ data: PurchaseOrder[] }> {
    const qs = params ? '?' + new URLSearchParams(params).toString() : ''
    return request(`/purchase-orders${qs}`)
  },

  /** The record a page address names (/reports/NCS-LAB-2026-109211): its id (and report type, DPR project) */
  locate(kind: 'report' | 'ndt' | 'quotation' | 'proposal' | 'bill' | 'dpr' | 'task' | 'inquiry' | 'request', slug: string): Promise<{ data: { id: number; type?: string; project_id?: number } }> {
    return request(`/locate/${kind}/${encodeURIComponent(slug)}`)
  },

  purchaseOrder(id: number): Promise<{ data: PurchaseOrder }> {
    return request(`/purchase-orders/${id}`)
  },

  createPurchaseOrder(data: Record<string, unknown>): Promise<{ message: string; data: PurchaseOrder }> {
    return request('/purchase-orders', { method: 'POST', body: JSON.stringify(data) })
  },

  updatePurchaseOrder(id: number, data: Record<string, unknown>): Promise<{ message: string; data: PurchaseOrder }> {
    return request(`/purchase-orders/${id}`, { method: 'PUT', body: JSON.stringify(data) })
  },

  deletePurchaseOrder(id: number): Promise<{ message: string }> {
    return request(`/purchase-orders/${id}`, { method: 'DELETE' })
  },

  nextPurchaseOrderNumber(date?: string): Promise<{ number: string }> {
    return request(`/purchase-orders/next-number${date ? `?date=${encodeURIComponent(date)}` : ''}`)
  },

  printPurchaseOrder(id: number): Promise<{ html: string }> {
    return request(`/purchase-orders/${id}/print`)
  },

  auditLogs(params?: Record<string, string>): Promise<{ data: AuditLogEntry[] }> {
    const qs = params ? '?' + new URLSearchParams(params).toString() : ''
    return request(`/audit-logs${qs}`)
  },

  printReport(type: string, id: number): Promise<{ report: Record<string, unknown>; details: Record<string, unknown>[]; company: Record<string, unknown> | null }> {
    return request(`/reports/${type}/${id}/print`)
  },

  dueReports(params?: Record<string, string>): Promise<{ data: Array<{ iClientId: number; uid_no: string; received_date: string | null; agency_name: string; reporting_address: string; mobile_no: string; name_of_work: string; sample_details: string; total_payment: number; advance_payment: number; balance_dues: number; scan_copy: string | null; report_copy: string | null }> }> {
    const qs = params ? '?' + new URLSearchParams(params).toString() : ''
    return request(`/due-reports${qs}`)
  },

  finalReports(params?: Record<string, string>): Promise<{ data: Array<{ iReportId: number; uid_no: string; create_date: string | null; agency_name: string; report_type: string; report_type_label: string; status: string; material_details: string | null; reference_no: string | null }> }> {
    const qs = params ? '?' + new URLSearchParams(params).toString() : ''
    return request(`/final-reports${qs}`)
  },

  deleteFinalReport(id: number): Promise<{ message: string }> {
    return request(`/final-reports/${id}`, { method: 'DELETE' })
  },

  tenders(): Promise<{ data: Tender[] }> {
    return request('/tenders')
  },

  createTender(data: TenderInput & { analysisId?: number }): Promise<{ data: Tender }> {
    return request('/tenders', { method: 'POST', body: JSON.stringify(data) })
  },

  updateTender(id: number, data: TenderInput): Promise<{ data: Tender }> {
    return request(`/tenders/${id}`, { method: 'PUT', body: JSON.stringify(data) })
  },

  deleteTender(id: number): Promise<{ message: string }> {
    return request(`/tenders/${id}`, { method: 'DELETE' })
  },

  importTenders(tenders: Array<Partial<Tender>>): Promise<{ imported: number; skipped: number }> {
    return request('/tenders/import', { method: 'POST', body: JSON.stringify({ tenders }) })
  },

  inquiries(): Promise<{ data: Inquiry[] }> {
    return request('/inquiries')
  },

  inquiry(id: number): Promise<{ data: Inquiry }> {
    return request(`/inquiries/${id}`)
  },

  createInquiry(data: InquiryInput): Promise<{ data: Inquiry }> {
    return request('/inquiries', { method: 'POST', body: JSON.stringify(data) })
  },

  updateInquiry(id: number, data: InquiryInput): Promise<{ data: Inquiry }> {
    return request(`/inquiries/${id}`, { method: 'PUT', body: JSON.stringify(data) })
  },

  logInquiryCall(id: number, data: InquiryCallInput): Promise<{ data: Inquiry }> {
    return request(`/inquiries/${id}/activities`, { method: 'POST', body: JSON.stringify(data) })
  },

  deleteInquiry(id: number): Promise<{ message: string }> {
    return request(`/inquiries/${id}`, { method: 'DELETE' })
  },

  ulrLinks(): Promise<{ data: Array<{ id: number; uid_no: string; ulr_no: string; date: string; name_of_department: string; name_of_agency: string; name_of_project: string; sample_details: string; qty: string; parameters: string; testing_period: string; sample_received_date: string | null; report_dispatch_date: string | null; bill_details: string; signature_remark: string }> }> {
    return request('/ulr-links')
  },

  ulrLinksFiltered(params: Record<string, string>): Promise<{ data: Array<{ id: number; uid_no: string; ulr_no: string; date: string; name_of_department: string; name_of_agency: string; name_of_project: string; sample_details: string; qty: string; parameters: string; testing_period: string; sample_received_date: string | null; report_dispatch_date: string | null; bill_details: string; signature_remark: string }> }> {
    const qs = new URLSearchParams(params).toString()
    return request(`/ulr-links?${qs}`)
  },

  ulrLinksExport(params?: Record<string, string>): Promise<{ data: Array<{ id: number; uid_no: string; ulr_no: string; date: string; name_of_agency: string; name_of_project: string; sample_details: string }> }> {
    const qs = params ? '?' + new URLSearchParams(params).toString() : ''
    return request(`/ulr-links/export${qs}`)
  },

  createUlrLink(data: Record<string, unknown>): Promise<{ message: string; ulr_no: string }> {
    return request('/ulr-links', { method: 'POST', body: JSON.stringify(data) })
  },

  updateUlrLink(id: number, data: Record<string, unknown>): Promise<{ message: string }> {
    return request(`/ulr-links/${id}`, { method: 'PUT', body: JSON.stringify(data) })
  },

  deleteUlrLink(id: number): Promise<{ message: string }> {
    return request(`/ulr-links/${id}`, { method: 'DELETE' })
  },

  ulrClientDetails(uid_no: string): Promise<{ data: { uid_no: string; agency_name: string; reporting_address?: string; name_of_work: string; sample_details: string; work_order_no?: string; reference?: string | null; test_categories?: string } | null }> {
    return request('/ulr-links/client-details', { method: 'POST', body: JSON.stringify({ uid_no }) })
  },

  searchRegistrationUids(q: string): Promise<{ data: Array<{ uid_no: string; agency_name: string; reporting_address?: string; name_of_work: string; sample_details: string }> }> {
    return request(`/registrations/search-customers?q=${encodeURIComponent(q)}`)
  },

  ulrDropdown(date?: string): Promise<{ data: Array<{ id: number; ulr_no: string; uid_no: string | null; is_assigned: boolean; label: string }> }> {
    const qs = date ? `?date=${encodeURIComponent(date)}` : ''
    return request(`/ulr-links/dropdown${qs}`)
  },

  ulrRegister(params?: Record<string, string>): Promise<{
    data: Array<{ id: number; date: string; ulr_no: string; uid_no: string; name_of_department: string; name_of_agency: string; name_of_project: string; sample_details: string }>
    total: number
    filtered: number
  }> {
    const qs = params ? '?' + new URLSearchParams(params).toString() : ''
    return request(`/ulr-links/register${qs}`)
  },

  stores(): Promise<{ data: Array<{ id: number; name: string; active: number }> }> {
    return request('/stores')
  },

  createStore(data: { name: string }): Promise<{ message: string }> {
    return request('/stores', { method: 'POST', body: JSON.stringify(data) })
  },

  updateStore(id: number, data: { name: string; active: number }): Promise<{ message: string }> {
    return request(`/stores/${id}`, { method: 'PUT', body: JSON.stringify(data) })
  },

  deleteStore(id: number): Promise<{ message: string }> {
    return request(`/stores/${id}`, { method: 'DELETE' })
  },

  searchCustomers(q: string): Promise<{ data: Array<{ iClientId: number; uid_no: string; agency_name: string; reporting_address: string; mobile_no: string; name_of_work: string }> }> {
    return request(`/registrations/search-customers?q=${encodeURIComponent(q)}`)
  },

  exportReports(type: string, startDate?: string, endDate?: string): Promise<{ data: Array<{ iReportId: number; uid_no: string; agency_name: string; material_details: string; status: string; create_date: string }> }> {
    const params = new URLSearchParams()
    if (startDate) params.set('start_date', startDate)
    if (endDate) params.set('end_date', endDate)
    const qs = params.toString() ? `?${params}` : ''
    return request(`/reports/${type}/export${qs}`)
  },

  dashboardCashSummary(): Promise<{ today_cash_total: number; today_received_total: number; month_cash_total: number }> {
    return request('/dashboard/cash-summary')
  },

  monthlyExpenses(): Promise<{ data: Array<{ category: string; total: number }> }> {
    return request('/expenses/monthly-summary')
  },

  reapproveReport(reportId: number): Promise<{ message: string; status: string }> {
    return request(`/reports/${reportId}/reapprove`, { method: 'POST' })
  },

  saveObservations(type: string, reportId: number, data: Record<string, unknown>): Promise<{ message: string }> {
    return request(`/reports/${type}/${reportId}/observations`, { method: 'POST', body: JSON.stringify(data) })
  },

  registrationHistory(id: number): Promise<{ data: Array<{ event: string; timestamp: string; icon: string; user?: string }>; uid_no: string }> {
    return request(`/registrations/${id}/history`)
  },

  deleteDocument(id: number | string): Promise<unknown> {
    return request(`/documents/${id}`, { method: 'DELETE' })
  },

  removeRegistrationAttachment(registrationId: number | string, field: string): Promise<{ message: string }> {
    return request(`/registrations/${registrationId}/attachments/${field}`, { method: 'DELETE' })
  },

  /** Year's ULR list (e.g. NCS 2026.xlsx: ULR No. + Date) → date-wise ULR pool of the Add ULR page */
  async importUlrList(file: File): Promise<{ message: string; added: number; moved: number; unchanged: number; linked_kept: number }> {
    const body = new FormData()
    body.append('file', file)
    const token = getToken()
    const response = await fetch(`${BASE_URL}/ulr-links/import`, {
      method: 'POST',
      headers: { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body,
    })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(payload.message ?? 'Import failed')
    return payload
  },

  uploadRegistrationScan(formData: FormData, onProgress?: (percent: number) => void): Promise<{ message: string; path: string; url: string }> {
    const token = getToken()
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest()
      xhr.open('POST', `${BASE_URL}/registrations/upload-scan`)
      xhr.setRequestHeader('Accept', 'application/json')
      if (token) xhr.setRequestHeader('Authorization', 'Bearer ' + token)
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100))
      }
      xhr.onload = () => {
        const payload = JSON.parse(xhr.responseText || '{}')
        if (xhr.status >= 200 && xhr.status < 300) resolve(payload)
        else reject(new Error(payload.message ?? 'Upload failed'))
      }
      xhr.onerror = () => reject(new Error('Upload failed'))
      xhr.send(formData)
    })
  },
  jobs(params?: Record<string, string>): Promise<{ data: Array<{ id: number; uid_no: string; title: string; status: string; current_stage: { name: string; slug: string; color: string } | null; assigned_to: number | null; created_at: string }> }> {
    const qs = params ? '?' + new URLSearchParams(params).toString() : ''
    return request(`/jobs${qs}`)
  },

  jobByUid(uidNo: string): Promise<{ data: Array<{ id: number; uid_no: string; status: string; current_stage: { name: string; slug: string; color: string } | null }> }> {
    return request(`/jobs?search=${encodeURIComponent(uidNo)}&per_page=1`)
  },

  jobTimeline(jobId: number): Promise<{ data: Array<{ id: number; action: string; from_stage: { name: string } | null; to_stage: { name: string } | null; user: { name: string } | null; notes: string | null; created_at: string }> }> {
    return request(`/jobs/${jobId}/timeline`)
  },
}

export { getToken, setToken, request, BASE_URL }
