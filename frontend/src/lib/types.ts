/** Job role: only a label. 'staff' is the inside name for "no job role" */
export type TrackerRole = 'admin' | 'office_admin' | 'registration' | 'lab' | 'report_staff' | 'accounts' | 'manager' | 'staff' | 'attendance_staff' | 'pmc' | 'client'

export interface User {
  id: number
  username: string
  /** Optional: a user without one logs in with the mobile number */
  email: string | null
  firstname: string
  lastname: string
  phone: string
  gender: number
  date_of_birth?: string | null
  is_admin: boolean
  /** The system's own account: no attendance and leave of its own */
  is_super_admin?: boolean
  name: string
  tracker_role: TrackerRole
  /** Features this user can open; null = not configured, use job-role defaults */
  allowed_modules?: string[] | null
  groups: Array<{ id: number; group_name: string }>
  permissions: string[]
  /** The user's own order of the sidebar blocks ('tenders', 'pmc', 'g:Business' …); null = the normal order */
  menu_order?: string[] | null
}

export interface LoginSession {
  id: number
  user_id: number
  ip_address: string | null
  user_agent: string | null
  logged_in_at: string | null
  logged_out_at: string | null
  last_seen_at: string | null
  active: boolean
  /** This browser / phone */
  current?: boolean
  /** "Chrome on Windows" */
  device?: string
  /** Still signed in there (its login is open) */
  signed_in?: boolean
}

export interface FinancialSnapshot {
  total_billed: number
  total_received: number
  outstanding: number
  avg_job_value: number
  active_job_value: number
}

export interface AttentionNeeded {
  overdue_jobs: number
  stuck_jobs: number
  reports_awaiting: number
  payment_followup: number
}

export interface MyQueueItem {
  id: number
  uid_no: string
  title: string | null
  description: string | null
  priority: string
  status: string
  current_stage: string
  current_stage_slug: string
  client_name: string
  assigned_to: string
  days_at_stage: number
  is_overdue: boolean
  due_at: string | null
  created_at: string | null
}

export interface DashboardResponse {
  page_title: string
  is_admin: boolean
  user_role: TrackerRole
  metrics: Record<string, number>
  role_queue_counts: Record<string, number>
  all_stage_counts?: Record<string, number>
  financial_snapshot: FinancialSnapshot | null
  attention_needed: AttentionNeeded | null
  modules: string[]
}

export interface RoleSummary {
  id: number
  name: string
  users_count: number
  permissions: string[]
  permissions_count: number
}

export interface UserRecord {
  id: number
  /** Job role Client: their PMC projects (client portal) */
  pmc_project_ids?: number[]
  /** In the list: a client's ticked PMC projects, or the projects a staff member is assigned to (with their role) */
  projects?: Array<{ id: number; short_name: string; project: string; is_active: boolean; role?: string }>
  /** User 1: listed only for full admins; always a full admin, active, never deleted */
  is_super_admin?: boolean
  username: string
  /** Optional: a user without one logs in with the mobile number */
  email: string | null
  firstname: string
  lastname: string
  phone: string
  gender: number
  is_admin: boolean
  is_active?: boolean
  name: string
  group: { id: number; group_name: string; permissions: string[] } | null
  groups: Array<{ id: number; group_name: string }>
  permissions: string[]
  last_login_at: string | null
  tracker_role?: TrackerRole
  /** Job role saved on the user (null = derived from legacy group) */
  job_role?: Exclude<TrackerRole, 'admin'> | null
  allowed_modules?: string[] | null
  date_of_birth?: string | null
}

export interface UserFormData {
  date_of_birth: string
  username: string
  email: string
  password: string
  password_confirmation: string
  firstname: string
  lastname: string
  phone: string
  gender: string
  is_active?: string
  is_admin: boolean
  /** '' = no job role */
  tracker_role: Exclude<TrackerRole, 'admin' | 'staff'> | ''
  allowed_modules: string[]
  /** Job role Client: the PMC projects whose approved DPRs they see */
  pmc_project_ids?: number[]
}

export interface StageLog {
  id: number
  registration_id?: number
  uid_no?: string
  stage_set: string
  from_person?: string
  to_person?: string
  note?: string
  created_at: string
}

export interface Registration {
  id: number
  uid_no: string
  received_date: string | null
  agency_name: string
  reporting_address: string
  mobile_no: string
  client_email?: string
  name_of_work: string
  work_order_no?: string
  reference?: string
  client_reference?: string
  work?: string
  report_status?: string
  sample_details: string
  sample_details_1?: string
  sample_details_2?: string
  sample_details_3?: string
  sample_details_4?: string
  /** JSON list of samples with their test sub-types, qty and rate. */
  sample_items?: string
  new_back?: string
  new_back_1?: string
  new_back_2?: string
  new_back_3?: string
  new_back_4?: string
  total_payment: number
  advance_payment: number
  balance_dues: number
  payment_followup: string | null
  payment_received_date?: string
  financial_remark: string | null
  mode_of_payment: string | null
  gst_no?: string
  sample_nos?: string
  remark: string | null
  qty: string | null
  qty_1?: string
  qty_2?: string
  qty_3?: string
  qty_4?: string
  witness?: string
  sample_test?: string
  sample_remark?: string
  report_no?: string
  field_person_name?: string
  prepared_date?: string
  dispatch_date?: string
  assign_to: string | null
  report_copy: string | null
  scan_copy?: string
  scan_copy_1?: string
  scan_copy_2?: string
  scan_copy_3?: string
  scan_copy_4?: string
  scan_copy_5?: string
  scan_copy_6?: string
  scan_copy_7?: string
  scan_copy_8?: string
  scan_copy_9?: string
  status: string
  color?: string
  current_stage?: string
  currently_with?: string
  priority?: string
  target_date?: string
  payment_status?: string
  is_draft?: boolean
  days_at_stage?: number
  stage_logs?: StageLog[]
}

export interface RegistrationFormData {
  uid_no: string
  received_date: string
  agency_name: string
  reporting_address: string
  mobile_no: string
  client_email?: string
  name_of_work: string
  work_order_no?: string
  reference?: string
  client_reference?: string
  work?: string
  report_status?: string
  sample_details: string
  sample_details_1?: string
  sample_details_2?: string
  sample_details_3?: string
  sample_details_4?: string
  /** JSON list of samples with their test sub-types, qty and rate. */
  sample_items?: string
  new_back?: string
  new_back_1?: string
  new_back_2?: string
  new_back_3?: string
  new_back_4?: string
  total_payment: string
  advance_payment: string
  balance_dues: string
  payment_followup: string
  payment_received_date?: string
  financial_remark?: string
  mode_of_payment?: string
  gst_no?: string
  sample_nos?: string
  remark: string
  qty: string
  qty_1?: string
  qty_2?: string
  qty_3?: string
  qty_4?: string
  witness?: string
  sample_test?: string
  sample_remark?: string
  report_no?: string
  field_person_name?: string
  prepared_date?: string
  dispatch_date?: string
  assign_to: string
  current_stage?: string
  currently_with?: string
  priority?: string
  target_date?: string
  payment_status?: string
  is_draft?: boolean
  handover_note?: string
  scan_copy?: string
  scan_copy_1?: string
  scan_copy_2?: string
  scan_copy_3?: string
  scan_copy_4?: string
  scan_copy_5?: string
  scan_copy_6?: string
  scan_copy_7?: string
  scan_copy_8?: string
  scan_copy_9?: string
  stage_logs?: StageLog[]
}

export interface CubeReport {
  iReportId: number
  uid_no: string
  create_date: string | null
  customer_details: string
  agency_name: string
  reference_no: string | null
  material_details: string | null
  source_location: string | null
  work_order_no: string | null
  sample_date: string | null
  sample_tested_date: string | null
  status: string
  ulr_no?: string | null
  date_of_casting?: string | null
  date_of_testing?: string | null
}

export interface CubeFormData {
  uid_no: string
  ulr_no: string
  customer_details: string
  agency_name: string
  reference_no: string
  material_details: string
  source_location: string
  work_order_no: string
  sample_date: string
  sample_tested_date: string
  sampled_by: string
  environment_condition: string
}

export interface BillingItem extends Registration {}

export interface BillingRecord {
  id: number
  uid_no: string
  bill_no: string
  bill_amount: number
  advance_amount: number
  mode_of_payment: string | null
  amount_received: number
  amount_received_date: string | null
  due_amount: number
  discount: number
  payment_followup: string | null
  remark: string | null
  created_date: string | null
  agency_name: string | null
  mobile_no: string | null
}

export interface SmsLogEntry {
  id: number
  iClientId: number
  sent_date: string | null
  balance_amount: number
  advance_amount: number
  total_amount: number
  agency_name: string | null
  mobile_no: string | null
  uid_no: string | null
}

export interface Invoice {
  iInvoiceId: number
  date: string
  invoice_no: string
  work_order_no: string | null
  work_order_date: string | null
  report_no: string | null
  report_date: string | null
  agency_name: string | null
  reporting_address: string | null
  agency_gst: string | null
  agency_state: string | null
  terms_of_delivery: string | null
  total_amount: number
  total_discount: number
  transportation: number
  sgst_amount: number
  cgst_amount: number
  gst_amount: number
  net_amount: number
  advance_amount: number
  user_id: number
  created_at: string | null
  updated_at: string | null
  items: InvoiceListItem[]
  user?: { id: number; name: string }
}

export interface InvoiceListItem {
  iIlid: number
  iInvoiceId: number
  description: string | null
  unit: string | null
  rate: number
  discount: number
  amount: number
  set_count: number
}

export interface AuditLogEntry {
  id: number
  user_id: number | null
  user_name: string
  action: string
  model_type: string | null
  model_id: number | null
  description: string | null
  old_values: Record<string, unknown> | null
  new_values: Record<string, unknown> | null
  ip_address: string | null
  created_at: string | null
}

export interface PurchaseOrder {
  iPurchaseorderId: number
  date: string
  purchase_order: string
  agency_name: string | null
  vendor_id?: number | null
  vendor_gst_no?: string | null
  gst_percent?: number | string | null
  reporting_address: string | null
  vendor_ref_no: string | null
  vendor_ref_date: string | null
  total_amount: number
  total_discount: number
  transportation: number
  advance_amount: number
  gst_amount: number
  net_amount: number
  remark: string | null
  user_id: number
  items: PurchaseOrderListItem[]
  user?: { id: number; name: string }
}

export interface PurchaseOrderListItem {
  iPlid: number
  iPurchaseorderId: number
  description: string | null
  unit: string | null
  rate: number
  discount: number
  amount: number
  set_count: number | string | null
}

export type ModuleKey = 'dashboard' | 'tasks' | 'meetings' | 'tenders' | 'pmc' | 'admin' | 'lab' | 'users' | 'roles' | 'permissions' | 'clients' | 'inquiries' | 'quotations' | 'proposals' | 'ndt_reports' | 'site_data' | 'dispatch_letter' | 'work_orders' | 'registrations' | 'billing' | 'performa' | 'credit_notes' | 'reports' | 'expenses' | 'purchase_orders' | 'invoices' | 'due_reports' | 'final_reports' | 'dispatches' | 'outsource' | 'ulr_add' | 'ulr_register' | 'ulr_links' | 'stores' | 'settings' | 'audit' | 'analytics' | 'workflow_templates' | 'jobs' | 'documents' | 'job_types' | 'help_guide' | 'mail' | 'my_attendance' | 'leave' | 'holidays' | 'team' | 'salary' | 'salary_advances' | 'salary_ctc' | 'attendance_edit' | 'attendance' | 'equipment' | 'hr_letters' | 'requests'

export interface WorkflowTemplate {
  id: number
  name: string
  description: string | null
  is_active: boolean
  created_by: number | null
  created_at: string | null
  updated_at: string | null
  stages?: WorkflowStage[]
  transitions?: WorkflowTransition[]
}

export interface WorkflowStage {
  id: number
  template_id: number
  name: string
  slug: string
  sort_order: number
  assigned_role_id: number | null
  sla_hours: number | null
  is_start: boolean
  is_end: boolean
  color: string
  created_at: string | null
  updated_at: string | null
}

export interface WorkflowTransition {
  id: number
  template_id: number
  from_stage_id: number
  to_stage_id: number
  name: string
  permission_name: string | null
  requires_approval: boolean
  created_at: string | null
  updated_at: string | null
  from_stage?: WorkflowStage
  to_stage?: WorkflowStage
}

export interface Sample {
  id: number
  job_id: number
  sample_name: string | null
  sample_type: string | null
  description: string | null
  quantity: string | null
  unit: string | null
  condition: string | null
  received_date: string | null
  collected_by: number | null
  remarks: string | null
  created_at: string | null
  updated_at: string | null
}

export interface Job {
  id: number
  workflow_template_id: number | null
  current_stage_id: number | null
  uid_no: string
  title: string | null
  description: string | null
  priority: string
  status: string
  client_id: number | null
  assigned_to: number | null
  created_by: number | null
  updated_by: number | null
  started_at: string | null
  completed_at: string | null
  due_at: string | null
  created_at: string | null
  updated_at: string | null
  deleted_at: string | null
  current_stage?: WorkflowStage | null
  workflow_template?: WorkflowTemplate | null
  assigned_user?: { id: number; name: string } | null
  client?: { id: number; company_name: string } | null
  active_stage_tracking?: JobStageTracking | null
  timeline?: JobTimelineEntry[]
  stage_tracking?: JobStageTracking[]
  samples?: Sample[]
  assignments?: JobAssignment[]
}

export interface JobTimelineEntry {
  id: number
  job_id: number
  from_stage_id: number | null
  to_stage_id: number | null
  action: string
  user_id: number | null
  notes: string | null
  metadata: Record<string, unknown> | null
  created_at: string | null
  user?: { id: number; name: string } | null
  from_stage?: WorkflowStage | null
  to_stage?: WorkflowStage | null
}

export interface Inquiry {
  id: number
  inquiry_no: string
  client_name: string
  agency_name: string | null
  mobile_no: string | null
  email: string | null
  inquiry_type: string
  scope_of_work: string | null
  priority: string
  status: string
  notes: string | null
  received_date: string
  assigned_to: number | null
  created_by: number | null
  created_at: string | null
}

export interface Quotation {
  id: number
  quotation_no: string
  client_name: string
  agency_name: string | null
  contact_person: string | null
  mobile_no: string | null
  email: string | null
  valid_until: string | null
  total_amount: number | null
  status: string
  notes: string | null
  created_by: number | null
  created_at: string | null
}

export interface WorkOrder {
  id: number
  work_order_no: string
  client_name: string
  agency_name: string | null
  scope_of_work: string | null
  due_date: string | null
  total_amount: number | null
  status: string
  notes: string | null
  created_by: number | null
  created_at: string | null
}

export interface JobAssignment {
  id: number
  job_id: number
  department_id: number | null
  assigned_to: number | null
  assigned_by: number | null
  assignment_type: 'internal' | 'outsource'
  vendor_id: number | null
  priority: string
  due_date: string | null
  started_at: string | null
  completed_at: string | null
  status: string
  notes: string | null
  created_at: string | null
  department?: { id: number; name: string } | null
  assigned_user?: { id: number; name: string } | null
  vendor?: { id: number; vendor_name: string } | null
}

export interface JobStageTracking {
  id: number
  job_id: number
  stage_id: number
  entered_at: string | null
  exited_at: string | null
  sla_deadline: string | null
  is_overdue: boolean
  overdue_minutes: number
  created_at: string | null
  updated_at: string | null
  stage?: WorkflowStage | null
}
