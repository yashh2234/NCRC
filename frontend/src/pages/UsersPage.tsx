import { useEffect, useState, type FormEvent } from 'react'
import { PasswordInput } from '../components/PasswordInput'
import { UserPlus, UserCog, Trash2, MonitorSmartphone, Search } from 'lucide-react'
import { Avatar } from '../components/Avatar'
import { DevicesList } from '../components/DevicesList'
import { useAuth } from '../lib/auth'
import { DataTable } from '../components/DataTable'
import type { UserFormData, UserRecord } from '../lib/types'
import { api, request } from '../lib/api'
import { CLIENT_ROLE, FEATURES, isFixedRole, JOB_ROLES, PMC_ROLE, STAFF_ROLE } from '../lib/roleConfig'
import { UserMultiSelect } from '../components/UserMultiSelect'
import { rupees, salaryApi, type Bank, type CtcRequest, type CtcRow } from '../lib/salary'
import { monthName, thisMonth } from '../lib/hr'
import { Req } from '../components/ui'
import { Modal } from '../components/Modal'
import { DateInput } from '../components/DateInput'
import { Select } from '../components/Select'
import { showSaved } from '../lib/toast'

const emptyUserForm: UserFormData = {
  username: '', email: '', password: '', password_confirmation: '',
  firstname: '', lastname: '', phone: '', gender: '1', is_active: '1',
  date_of_birth: '', is_admin: false, tracker_role: '', allowed_modules: [], pmc_project_ids: [],
}

/** Job role Client: the PMC projects to tick, asked once when the form first shows the role */
interface ClientProjectOption { id: number; short_name: string; client_name: string; is_active: boolean }
let clientProjects: Promise<ClientProjectOption[]> | null = null
const loadClientProjects = () => {
  clientProjects ??= request<{ data: ClientProjectOption[] }>('/users/client-projects').then((r) => r.data).catch((e: unknown) => { clientProjects = null; throw e })
  return clientProjects
}

/** Job role Client: which PMC projects they see (also ticked on the project as "Client logins") */
function ClientProjectsField({ value, onChange }: { value: number[]; onChange: (ids: number[]) => void }) {
  const [list, setList] = useState<ClientProjectOption[] | null>(null)
  const [failed, setFailed] = useState('')
  useEffect(() => { loadClientProjects().then(setList).catch((e: Error) => setFailed(e.message || 'Could not load the projects')) }, [])
  return (
    <div className="form-field" style={{ marginTop: 12 }}>
      <span>PMC projects this client sees</span>
      {failed ? <span style={{ color: '#b91c1c', fontSize: '0.8rem' }}>{failed}</span> : (
        <UserMultiSelect users={(list ?? []).map((p) => ({ id: p.id, name: [p.short_name, p.client_name].filter(Boolean).join(' · ') + (p.is_active ? '' : ' (closed)') }))}
          value={value} onChange={onChange} placeholder={list ? 'Choose projects' : 'Loading…'} ariaLabel="PMC projects" />
      )}
      <span style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 4, display: 'block' }}>
        They also see any project whose “Client mobiles” has their phone number. Only approved DPRs are shown.
      </span>
    </div>
  )
}

const FEATURE_GROUPS = [...new Set(FEATURES.map((f) => f.group))]

/** The salary part of the user form (full admins) */
interface SalaryForm { ctc: string; from_month: string; note: string; account_no: string; ifsc: string; bank_name: string }
const emptySalary: SalaryForm = { ctc: '', from_month: '', note: '', account_no: '', ifsc: '', bank_name: '' }
interface SalaryNow { salary: CtcRow | null; can_change: boolean; is_super: boolean; pending: CtcRequest | null; bank: Bank }

function jobRoleOf(record: UserRecord): UserFormData['tracker_role'] {
  // The role set in the form, else the one from their old group; never "admin" or "staff" (= no job role)
  const role = record.job_role || record.tracker_role
  return JOB_ROLES.find((r) => r.key === role)?.key ?? ''
}

function accessSummary(record: UserRecord): string {
  if (record.is_admin) return 'Super admin'
  if ((record.job_role || record.tracker_role) === 'office_admin') return 'Admin: all but Administration & Salary'
  if ((record.job_role || record.tracker_role) === PMC_ROLE) return 'Dashboard, Tasks and PMC'
  if ((record.job_role || record.tracker_role) === CLIENT_ROLE) {
    const n = record.pmc_project_ids?.length ?? 0
    return `Client portal${n ? `: ${n} project${n === 1 ? '' : 's'} ticked` : ''}`
  }
  if (!Array.isArray(record.allowed_modules)) return 'Role defaults'
  const n = record.allowed_modules.filter((key) => FEATURES.some((f) => f.key === key)).length
  return `${n} feature${n === 1 ? '' : 's'}`
}

/** "Today", "Yesterday", "5 days ago", or the date; "Never" */
function lastSeen(at: string | null | undefined): string {
  if (!at) return 'Never'
  const d = new Date(at)
  if (Number.isNaN(d.getTime())) return '-'
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const n = Math.round((day(new Date()) - day(d)) / 86400000)
  if (n <= 0) return 'Today'
  if (n === 1) return 'Yesterday'
  if (n < 7) return `${n} days ago`
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

/** User Directory: search by name / phone / email, filter by job role and status; a row opens the user.
 * In Administration it is the Users tab (embedded: no page heading of its own). */
export function UsersPage({ embedded = false }: { embedded?: boolean } = {}) {
  const [query, setQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive' | 'super'>('active')
  const { user: me, users: userRecords, refresh, setStatus, error, clearError } = useAuth()
  const fullAdmin = Boolean(me?.is_admin)
  const [salary, setSalary] = useState<SalaryForm>(emptySalary)
  const [salaryNow, setSalaryNow] = useState<SalaryNow | null>(null)
  const [form, setForm] = useState<UserFormData>(emptyUserForm)
  const [editingId, setEditingId] = useState<number | null>(null)
  const editingSuper = Boolean(userRecords.find((u) => u.id === editingId)?.is_super_admin)
  const [localError, setLocalError] = useState('')
  const [showForm, setShowForm] = useState(false)
  // Users → Devices: where the user is signed in, with Sign out (full admins)
  const [devicesOf, setDevicesOf] = useState<UserRecord | null>(null)

  const displayError = error || localError
  const beginCreate = () => {
    setEditingId(null); setForm({ ...emptyUserForm }); setSalary(emptySalary); setSalaryNow(null)
    clearError(); setLocalError(''); setStatus('Creating user'); setShowForm(true)
  }

  const beginEdit = (record: UserRecord) => {
    const jobRole = jobRoleOf(record)
    setSalary(emptySalary); setSalaryNow(null)
    setEditingId(record.id); setForm({
      username: record.username, email: record.email ?? '', password: '', password_confirmation: '',
      firstname: record.firstname, lastname: record.lastname ?? '', phone: record.phone ?? '',
      gender: String(record.gender ?? 1), is_active: record.is_active !== false ? '1' : '0',
      date_of_birth: record.date_of_birth ?? '',
      is_admin: Boolean(record.is_admin),
      tracker_role: jobRole,
      // Not configured yet → start from what the user can open today (their role's defaults)
      allowed_modules: Array.isArray(record.allowed_modules) ? record.allowed_modules.filter((key) => FEATURES.some((f) => f.key === key)) : [],
      pmc_project_ids: record.pmc_project_ids ?? [],
    }); clearError(); setLocalError(''); setStatus('Editing user'); setShowForm(true)
  }

  const toggleFeature = (key: string) => setForm((c) => ({
    ...c,
    allowed_modules: c.allowed_modules.includes(key) ? c.allowed_modules.filter((k) => k !== key) : [...c.allowed_modules, key],
  }))

  const setAllFeatures = (on: boolean) => setForm((c) => ({ ...c, allowed_modules: on ? FEATURES.map((f) => f.key) : [] }))

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setLocalError(''); setStatus(editingId ? 'Updating user' : 'Creating user')
    try {
      const payload = { ...form, gender: Number(form.gender), is_active: form.is_active === '1', tracker_role: editingSuper ? null : form.tracker_role || null }
      const bank = { account_no: salary.account_no.trim() || null, ifsc: salary.ifsc.trim() || null, bank_name: salary.bank_name.trim() || null }
      if (editingId) {
        await api.updateUser(editingId, payload)
        if (fullAdmin && !editingSuper) {
          const ctc = Number(salary.ctc)
          if (ctc > 0 && (!salaryNow?.salary || salaryNow.can_change)) {
            await salaryApi.setCtc(editingId, { ctc, from_month: salaryNow?.salary ? salary.from_month || null : null, note: salary.note.trim() || null })
          }
          await salaryApi.saveBank(editingId, bank)
        }
      } else {
        await api.createUser({ ...payload, ...(fullAdmin ? { ctc: Number(salary.ctc) || null, ...bank } : {}) })
      }
      setForm({ ...emptyUserForm }); setEditingId(null); setShowForm(false)
      showSaved(editingId ? 'User updated' : 'User created')
      await refresh(); setStatus(editingId ? 'User updated' : 'User created')
    } catch (e) { setLocalError(e instanceof Error ? e.message : 'Unable to save user'); setStatus('Needs attention') }
  }

  const handleDelete = async (record: UserRecord) => {
    if (!window.confirm(`Delete ${record.name || record.username}?`)) return
    setLocalError(''); setStatus('Removing user')
    try {
      await api.deleteUser(record.id)
      if (editingId === record.id) { setForm({ ...emptyUserForm }); setEditingId(null); setShowForm(false) }
      await refresh(); setStatus('User removed')
    } catch (e) { setLocalError(e instanceof Error ? e.message : 'Unable to delete user'); setStatus('Needs attention') }
  }

  const q = query.trim().toLowerCase()
  const digits = q.replace(/\D/g, '')
  const shown = userRecords.filter((u) => {
    const active = u.is_active !== false
    if (statusFilter === 'active' && !active) return false
    if (statusFilter === 'inactive' && active) return false
    if (statusFilter === 'super' && !u.is_admin) return false
    if (roleFilter && (roleFilter === 'none' ? jobRoleOf(u) !== '' : jobRoleOf(u) !== roleFilter)) return false
    if (!q) return true
    return `${u.name} ${u.username} ${u.email ?? ''}`.toLowerCase().includes(q) || (digits.length >= 3 && (u.phone ?? '').replace(/\D/g, '').includes(digits))
  })
  const counts = {
    active: userRecords.filter((u) => u.is_active !== false).length,
    inactive: userRecords.filter((u) => u.is_active === false).length,
    super: userRecords.filter((u) => u.is_admin).length,
  }
  const canEdit = (u: UserRecord) => !(u.is_admin && !fullAdmin)
  const chip = (key: typeof statusFilter, label: string, n: number) => (
    <button type="button" className={`ud-chip${statusFilter === key ? ' on' : ''}`} onClick={() => setStatusFilter(statusFilter === key ? 'all' : key)} aria-pressed={statusFilter === key}>
      <b>{n}</b> {label}
    </button>
  )

  return (
    <>
      {embedded ? null : (
        <div className="page-header">
          <div>
            <p className="section-label">Administration</p>
            <h2>User Directory</h2>
          </div>
        </div>
      )}

      <div className="ud-summary">
        {chip('active', 'active', counts.active)}
        {chip('inactive', 'inactive', counts.inactive)}
        {chip('super', counts.super === 1 ? 'super admin' : 'super admins', counts.super)}
      </div>

      <div className="table-card">
        <DataTable
          searchable={false}
          exportable={false}
          showCount={false}
          resetPageKey={`${q}|${roleFilter}|${statusFilter}`}
          emptyText={userRecords.length ? 'No user matches the search or filters.' : 'No users yet.'}
          toolbarStart={(
            <>
              <div className="search-field dt-search">
                <Search size={15} />
                <input type="search" placeholder="Search name, phone, email…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search users" />
              </div>
              <Select className="input" aria-label="Job role" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} style={{ width: 170 }}>
                <option value="">All job roles</option>
                {JOB_ROLES.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
                <option value="none">No job role</option>
              </Select>
              <Select className="input" aria-label="Status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)} searchable={false} style={{ width: 140 }}>
                <option value="all">Everyone</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="super">Super admins</option>
              </Select>
            </>
          )}
          toolbarEnd={<button className="btn btn-primary" data-m-fab onClick={beginCreate} type="button"><UserPlus size={16} /> Add user</button>}
          onRowClick={(row) => { const u = userRecords.find((x) => String(x.id) === String(row.id)); if (u && canEdit(u)) beginEdit(u) }}
          columns={[
            { key: 'name', label: 'Name' }, { key: 'contact', label: 'Phone / email' },
            { key: 'group', label: 'Job role' }, { key: 'access', label: 'Access' }, { key: 'last', label: 'Last sign-in' }, { key: 'is_active', label: 'Status' },
            { key: 'actions', label: '', sortable: false },
          ]}
          rows={shown.map((record) => ({
            id: record.id,
            name: (
              <span className="ud-person">
                <Avatar className="ud-avatar" name={record.name} />
                <span><b>{record.name}</b><small>{record.username}</small></span>
              </span>
            ),
            contact: (
              <span className="ud-contact">
                <span>{record.phone || '-'}</span>
                {record.email ? <small>{record.email}</small> : null}
              </span>
            ),
            group: (() => {
              const label = JOB_ROLES.find((r) => r.key === jobRoleOf(record))?.label
              return label ? <span className="badge ud-role">{label}</span> : '-'
            })(),
            access: record.is_admin
              ? <span className="badge ud-super">Super admin</span>
              : <span className="ud-access">{accessSummary(record)}</span>,
            last: <span className="ud-last" title={record.last_login_at ? new Date(record.last_login_at).toLocaleString('en-IN') : 'Never signed in'}>{lastSeen(record.last_login_at)}</span>,
            is_active: record.is_active !== false ? <span className="badge badge-success">Active</span> : <span className="badge badge-danger">Inactive</span>,
            actions: <div className="row-actions-inline" onClick={(e) => e.stopPropagation()}>
              {/* Only a super admin changes a super admin */}
              {canEdit(record) ? <button className="icon-btn" onClick={() => beginEdit(record)} type="button" title="Edit"><UserCog size={15} /></button> : null}
              {fullAdmin ? <button className="icon-btn" onClick={() => setDevicesOf(record)} type="button" title="Signed-in devices"><MonitorSmartphone size={15} /></button> : null}
              {record.is_super_admin || (record.is_admin && !fullAdmin) ? null : <button className="icon-btn" onClick={() => void handleDelete(record)} type="button" title="Delete"><Trash2 size={15} /></button>}
            </div>,
          }))}
        />
      </div>

      {devicesOf ? (
        <Modal title={`Devices · ${devicesOf.name}`} subtitle="Where this user is signed in now" size="md" onClose={() => setDevicesOf(null)} footer={null}>
          <DevicesList userId={devicesOf.id} name={devicesOf.name} />
        </Modal>
      ) : null}

      {showForm && (
        <Modal title={editingId ? 'Edit user' : 'New user'} subtitle={editingId ? 'Update' : 'Create'} onClose={() => setShowForm(false)} onSubmit={handleSubmit} saveLabel={editingId ? 'Update User' : 'Create User'}>
              <div className="form-grid-2">
                <label className="form-field"><span>Username<Req /></span><input value={form.username} onChange={(e) => setForm((c) => ({ ...c, username: e.target.value }))} /></label>
                <label className="form-field"><span>Email</span><input type="email" placeholder="Optional if the phone is given" value={form.email} onChange={(e) => setForm((c) => ({ ...c, email: e.target.value }))} /></label>
                <label className="form-field"><span>First name<Req /></span><input value={form.firstname} onChange={(e) => setForm((c) => ({ ...c, firstname: e.target.value }))} /></label>
                <label className="form-field"><span>Last name</span><input value={form.lastname} onChange={(e) => setForm((c) => ({ ...c, lastname: e.target.value }))} /></label>
                <label className="form-field"><span>Phone</span><input placeholder="10 digit mobile, used to log in" value={form.phone} onChange={(e) => setForm((c) => ({ ...c, phone: e.target.value }))} /></label>
                <label className="form-field"><span>Gender<Req /></span>
                  <Select value={form.gender} onChange={(e) => setForm((c) => ({ ...c, gender: e.target.value }))}><option value="1">Male</option><option value="2">Female</option></Select>
                </label>
                <label className="form-field"><span>Date of birth</span><DateInput value={form.date_of_birth} onChange={(date_of_birth) => setForm((c) => ({ ...c, date_of_birth }))} /></label>
              </div>
              {editingSuper ? null : <label className="form-field" style={{ marginTop: 12 }}>
                <span>Job role</span>
                <Select value={form.tracker_role} onChange={(e) => setForm((c) => ({ ...c, tracker_role: e.target.value as UserFormData['tracker_role'] }))}>
                  <option value="">No job role</option>
                  {JOB_ROLES.map((role) => <option key={role.key} value={role.key}>{role.label}</option>)}
                </Select>
                <span style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 4, display: 'block' }}>
                  {form.tracker_role === STAFF_ROLE
                    ? 'Staff can open only My Attendance, Leave and the Holiday Calendar. No other page or approval can be given.'
                    : form.tracker_role === CLIENT_ROLE
                    ? 'Client: not staff. Logs in with the mobile number (Phone) and the password you set here, and sees only the approved Daily Progress Reports of the PMC projects linked below, with photos, PDF and comments to the team. No attendance, tasks or other pages.'
                    : form.tracker_role === PMC_ROLE
                    ? 'PMC can open only the Dashboard, Tasks and PMC. They check in and out from any place, with the location; each day they check in is a full paid day, without late, half day or approval. An admin adds their leave in Edit Attendance.'
                    : form.tracker_role === 'office_admin'
                      ? 'Admin gets every page and every approval by itself (nothing to tick), except Administration (users and access) and Salary. Their attendance is kept like everyone else’s: check in / out, leave and salary sheet. Only a Super admin manages users and sees salary.'
                      : 'A label shown with their name. It does not change which pages they can open: tick those below.'}
                </span>
              </label>}

              {form.tracker_role === CLIENT_ROLE && !editingSuper ? (
                <ClientProjectsField value={form.pmc_project_ids ?? []} onChange={(ids) => setForm((c) => ({ ...c, pmc_project_ids: ids }))} />
              ) : null}

              {fullAdmin && !editingSuper && form.tracker_role !== CLIENT_ROLE ? (
                <SalaryFields userId={editingId} value={salary} onChange={setSalary} now={salaryNow} onLoaded={(now) => {
                  setSalaryNow(now)
                  setSalary((c) => ({ ...c, account_no: now.bank.account_no ?? '', ifsc: now.bank.ifsc ?? '', bank_name: now.bank.bank_name ?? '' }))
                }} />
              ) : null}

              {isFixedRole(form.tracker_role) && !editingSuper ? null : <div style={{ marginTop: 16, border: '1px solid var(--color-border, #e2e8f0)', borderRadius: 10, padding: 14 }}>
                {/* Only a super admin can make a super admin */}
                {fullAdmin ? <label className="checkbox-label" style={{ fontWeight: 700 }}>
                  <input type="checkbox" checked={form.is_admin} disabled={editingSuper} title={editingSuper ? 'The super admin always has full access' : undefined} onChange={(e) => setForm((c) => ({ ...c, is_admin: e.target.checked }))} />
                  Super admin (full access: everything, including Administration, Salary and deleting)
                </label> : null}

                {form.is_admin ? (
                  <p style={{ fontSize: '0.8rem', color: '#64748b', margin: '8px 0 0' }}>This user can open every feature.</p>
                ) : form.tracker_role === 'office_admin' ? (
                  <p style={{ fontSize: '0.8rem', color: '#64748b', margin: '8px 0 0' }}>Job role Admin: every page and approval is given by the role, except Administration and Salary. Nothing to tick.</p>
                ) : (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '12px 0 6px' }}>
                      <strong style={{ fontSize: '0.85rem' }}>Features this user can open ({form.allowed_modules.length}/{FEATURES.length})</strong>
                      <span style={{ display: 'flex', gap: 10 }}>
                        <button type="button" className="ghost-button" style={{ fontSize: '0.78rem' }} onClick={() => setAllFeatures(true)}>Select all</button>
                        <button type="button" className="ghost-button" style={{ fontSize: '0.78rem' }} onClick={() => setAllFeatures(false)}>Clear</button>
                      </span>
                    </div>
                    {FEATURE_GROUPS.map((group) => (
                      <div key={group} style={{ marginTop: 8 }}>
                        <div style={{ fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: '#94a3b8', marginBottom: 4 }}>{group}</div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: '4px 12px' }}>
                          {FEATURES.filter((f) => f.group === group).map((feature) => (
                            <label key={feature.key} className="checkbox-label" style={{ fontSize: '0.84rem' }}>
                              <input type="checkbox" checked={form.allowed_modules.includes(feature.key)} onChange={() => toggleFeature(feature.key)} />
                              {feature.label}
                            </label>
                          ))}
                        </div>
                      </div>
                    ))}
                    <p style={{ fontSize: '0.75rem', color: '#64748b', margin: '10px 0 0' }}>Dashboard, Help, Attendance, Leave and Holidays are always available. Mail, Documents and approvals are ticked in “Access and approvals” above the user list.</p>
                  </>
                )}
              </div>}
              <label className="checkbox-label" style={{ marginTop: 12 }}>
                <input type="checkbox" checked={form.is_active === '1'} disabled={editingSuper} title={editingSuper ? 'The super admin is always active' : undefined} onChange={(e) => setForm((c) => ({ ...c, is_active: e.target.checked ? '1' : '0' }))} />
                Active
              </label>
              <div className="form-grid-2" style={{ marginTop: 12 }}>
                <label className="form-field"><span>Password{editingId ? null : <Req />}</span>
                  <PasswordInput value={form.password} onChange={(e) => setForm((c) => ({ ...c, password: e.target.value }))} placeholder={editingId ? 'Leave blank to keep' : 'Enter password'} />
                </label>
                <label className="form-field"><span>Confirm password{editingId ? null : <Req />}</span>
                  <PasswordInput value={form.password_confirmation} onChange={(e) => setForm((c) => ({ ...c, password_confirmation: e.target.value }))} />
                </label>
              </div>
              {displayError && <div className="error-banner" style={{ marginTop: 12 }}>{displayError}</div>}
        </Modal>
      )}
    </>
  )
}

/** CTC and bank details in the user form. The super admin's CTC is saved at once; another admin's goes to the super admin for approval. */
function SalaryFields({ userId, value, onChange, now, onLoaded }: {
  userId: number | null
  value: SalaryForm
  onChange: (v: SalaryForm) => void
  now: SalaryNow | null
  onLoaded: (now: SalaryNow) => void
}) {
  const [error, setError] = useState('')
  const [changing, setChanging] = useState(false)
  useEffect(() => {
    if (!userId) return
    let current = true
    salaryApi.forUser(userId).then((d) => { if (current) onLoaded(d) }).catch((e: Error) => { if (current) setError(e.message) })
    return () => { current = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId])
  const set = (key: keyof SalaryForm, v: string) => onChange({ ...value, [key]: v })
  const hasCtc = Boolean(now?.salary)
  const { user: me } = useAuth()
  const direct = now ? now.is_super : Boolean(me?.is_super_admin)
  const waiting = now?.pending ?? null
  const loading = userId !== null && now === null && !error

  return (
    <div style={{ marginTop: 16, border: '1px solid var(--color-border, #e2e8f0)', borderRadius: 10, padding: 14 }}>
      <strong style={{ fontSize: '0.9rem' }}>Salary</strong>
      {error ? <div className="error-banner" style={{ marginTop: 8 }}>{error}</div> : null}
      {loading ? <p style={{ fontSize: '0.8rem', color: '#64748b' }}>Loading…</p> : hasCtc && now?.salary ? (
        <div style={{ marginTop: 8, fontSize: '0.85rem' }}>
          <div>CTC <b>{rupees(now.salary.ctc)}</b> / month
            {now.salary.upcoming.map((u) => <span key={u.from_month} style={{ color: '#64748b' }}> · {rupees(u.ctc)} from {monthName(u.from_month)}</span>)}
          </div>
          {waiting ? <div style={{ color: '#92400e', fontSize: '0.8rem', marginTop: 4 }}>Waiting for the super admin: {rupees(waiting.ctc)} / month{waiting.from_month ? ` from ${monthName(waiting.from_month)}` : ''}{waiting.by ? ` · set by ${waiting.by}` : ''}</div> : null}
          {now.can_change ? (changing ? (
            <div className="form-grid-2" style={{ marginTop: 10 }}>
              <label className="form-field"><span>New CTC / month (₹)<Req /></span><input type="number" min={1} value={value.ctc} onChange={(e) => set('ctc', e.target.value)} /></label>
              <label className="form-field"><span>From month<Req /></span><input type="month" value={value.from_month} onChange={(e) => set('from_month', e.target.value)} /></label>
              <label className="form-field" style={{ gridColumn: '1 / -1' }}><span>Reason</span><input maxLength={300} value={value.note} onChange={(e) => set('note', e.target.value)} placeholder="e.g. yearly raise" /></label>
              <p style={{ gridColumn: '1 / -1', fontSize: '0.75rem', color: '#64748b', margin: 0 }}>Months before keep the old CTC.{direct ? '' : ' Goes to the super admin for approval when you save.'}</p>
            </div>
          ) : (
            <button type="button" className="ghost-button" style={{ fontSize: '0.8rem', marginTop: 6 }} onClick={() => { setChanging(true); onChange({ ...value, from_month: thisMonth() }) }}>Change CTC{direct ? '' : ' (needs approval)'}</button>
          )) : null}
        </div>
      ) : (
        <div className="form-grid-2" style={{ marginTop: 8 }}>
          <label className="form-field"><span>CTC / month (₹)</span><input type="number" min={1} value={value.ctc} onChange={(e) => set('ctc', e.target.value)} /></label>
          <p style={{ fontSize: '0.75rem', color: '#64748b', margin: 'auto 0 6px' }}>Optional: leave it empty to add it later in Salary → Fixed CTC. Split Basic 40% · HRA 20% · Variable 40%.{direct ? '' : ' Goes to the super admin for approval.'}</p>
          {waiting ? <p style={{ gridColumn: '1 / -1', color: '#92400e', fontSize: '0.8rem', margin: 0 }}>Waiting for the super admin: {rupees(waiting.ctc)} / month{waiting.by ? ` · set by ${waiting.by}` : ''}</p> : null}
        </div>
      )}
      <div className="form-grid-2" style={{ marginTop: 10 }}>
        <label className="form-field"><span>Bank account no.</span><input value={value.account_no} onChange={(e) => set('account_no', e.target.value)} /></label>
        <label className="form-field"><span>IFSC</span><input value={value.ifsc} onChange={(e) => set('ifsc', e.target.value.toUpperCase())} /></label>
        <label className="form-field"><span>Bank name</span><input value={value.bank_name} onChange={(e) => set('bank_name', e.target.value)} /></label>
      </div>
    </div>
  )
}
