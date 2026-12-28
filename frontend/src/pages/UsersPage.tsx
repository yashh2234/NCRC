import { useEffect, useState, type FormEvent } from 'react'
import { PasswordInput } from '../components/PasswordInput'
import { UserPlus, UserCog, Trash2, MonitorSmartphone, Search } from 'lucide-react'
import { Avatar } from '../components/Avatar'
import { DevicesList, LoginLock } from '../components/DevicesList'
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
import { useFormDraft } from '../components/FormDraft'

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

/** The three lists of the Users tab: staff users, client portal logins and PMC (site) people */
type Kind = 'users' | 'clients' | 'pmc'
const KINDS: Array<{ key: Kind; label: string; add: string; noun: string }> = [
  { key: 'users', label: 'Users', add: 'Add user', noun: 'user' },
  { key: 'clients', label: 'Clients', add: 'Add client', noun: 'client' },
  { key: 'pmc', label: 'PMC', add: 'Add PMC', noun: 'PMC' },
]
const kindOf = (record: UserRecord): Kind => {
  const role = record.job_role || record.tracker_role
  return role === CLIENT_ROLE ? 'clients' : role === PMC_ROLE ? 'pmc' : 'users'
}
/** Job roles of the Users list (Client and PMC have their own lists) */
const USER_JOB_ROLES = JOB_ROLES.filter((r) => r.key !== CLIENT_ROLE && r.key !== PMC_ROLE)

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

/** User Directory: search by name / phone / email, filter by job role and status; a row opens the user.
 * In Administration it is the Users tab (embedded: no page heading of its own). */
export function UsersPage({ embedded = false }: { embedded?: boolean } = {}) {
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<Kind>('users')
  /** The list the open form belongs to (a client gets the short form, PMC no job role or ticks) */
  const [formKind, setFormKind] = useState<Kind>('users')
  const [roleFilter, setRoleFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive' | 'super'>('all')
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
  // What is typed is kept on this device until saved (passwords are not kept). Editing with the salary part: once its
  // CTC and bank details have loaded, so the loaded values are the starting point.
  const salaryShown = fullAdmin && !editingSuper && formKind !== 'clients'
  const draft = useFormDraft(showForm && (!editingId || !salaryShown || salaryNow !== null) && `user:${editingId ?? `new-${formKind}`}`,
    { form: { ...form, password: '', password_confirmation: '' }, salary }, (v) => {
      setForm((c) => ({ ...v.form, password: c.password, password_confirmation: c.password_confirmation })); setSalary(v.salary)
    })
  const beginCreate = () => {
    setEditingId(null); setFormKind(kind)
    setForm({ ...emptyUserForm, tracker_role: kind === 'clients' ? CLIENT_ROLE : kind === 'pmc' ? PMC_ROLE : '' })
    setSalary(emptySalary); setSalaryNow(null)
    clearError(); setLocalError(''); setStatus('Creating user'); setShowForm(true)
  }

  const beginEdit = (record: UserRecord) => {
    const jobRole = jobRoleOf(record)
    setFormKind(record.is_super_admin ? 'users' : kindOf(record))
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
      // Client (short form): logs in with the mobile; the username is made from it on a new client
      const client = formKind === 'clients'
      const mobile = form.phone.replace(/\D/g, '').slice(-10)
      if (client && mobile.length !== 10) throw new Error('Enter the 10 digit mobile number of the client (used to log in).')
      const base = client ? { ...form, username: editingId ? form.username : `c${mobile}`, tracker_role: CLIENT_ROLE as UserFormData['tracker_role'] } : form
      const payload = { ...base, gender: Number(base.gender), is_active: base.is_active === '1', tracker_role: editingSuper ? null : base.tracker_role || null }
      const bank = { account_no: salary.account_no.trim() || null, ifsc: salary.ifsc.trim() || null, bank_name: salary.bank_name.trim() || null }
      if (editingId) {
        await api.updateUser(editingId, payload)
        if (fullAdmin && !editingSuper && !client) {
          const ctc = Number(salary.ctc)
          if (ctc > 0 && (!salaryNow?.salary || salaryNow.can_change)) {
            await salaryApi.setCtc(editingId, { ctc, from_month: salaryNow?.salary ? salary.from_month || null : null, note: salary.note.trim() || null })
          }
          await salaryApi.saveBank(editingId, bank)
        }
      } else {
        await api.createUser({ ...payload, ...(fullAdmin && !client ? { ctc: Number(salary.ctc) || null, ...bank } : {}) })
      }
      draft.clear()
      setForm({ ...emptyUserForm }); setEditingId(null); setShowForm(false)
      const noun = KINDS.find((k) => k.key === formKind)?.noun ?? 'user'
      showSaved(`${noun.charAt(0).toUpperCase()}${noun.slice(1)} ${editingId ? 'updated' : 'created'}`)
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
  const counts = { users: 0, clients: 0, pmc: 0 }
  userRecords.forEach((u) => { counts[kindOf(u)] += 1 })
  const shown = userRecords.filter((u) => {
    if (kindOf(u) !== kind) return false
    const active = u.is_active !== false
    if (statusFilter === 'active' && !active) return false
    if (statusFilter === 'inactive' && active) return false
    if (statusFilter === 'super' && !u.is_admin) return false
    if (kind === 'users' && roleFilter && (roleFilter === 'none' ? jobRoleOf(u) !== '' : jobRoleOf(u) !== roleFilter)) return false
    if (!q) return true
    return `${u.name} ${u.username} ${u.email ?? ''}`.toLowerCase().includes(q) || (digits.length >= 3 && (u.phone ?? '').replace(/\D/g, '').includes(digits))
  })
  const canEdit = (u: UserRecord) => !(u.is_admin && !fullAdmin)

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

      {/* Users · Clients · PMC: each its own list and Add button */}
      <div className="ud-kinds" role="tablist" aria-label="Kind of login">
        {KINDS.map((k) => (
          <button key={k.key} type="button" role="tab" aria-selected={kind === k.key} className={kind === k.key ? 'on' : ''}
            onClick={() => { setKind(k.key); setRoleFilter('') }}>
            {k.label}<span>{counts[k.key]}</span>
          </button>
        ))}
      </div>

      {/* Search, filters and Add user on the page, above the table box */}
      <div className="ud-bar">
              <div className="search-field dt-search">
                <Search size={15} />
                <input type="search" placeholder="Search name, phone, email…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search users" />
              </div>
              {kind === 'users' ? <Select className="input" aria-label="Job role" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} style={{ width: 170 }}>
                <option value="">All job roles</option>
                {USER_JOB_ROLES.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
                <option value="none">No job role</option>
              </Select> : null}
              <Select className="input" aria-label="Status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)} searchable={false} style={{ width: 140 }}>
                <option value="all">Everyone</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                {kind === 'users' ? <option value="super">Super admins</option> : null}
              </Select>
              <button className="btn btn-primary ud-bar__add" data-m-fab onClick={beginCreate} type="button"><UserPlus size={16} /> {KINDS.find((k) => k.key === kind)?.add}</button>
      </div>

      <div className="table-card ud-table">
        <DataTable
          searchable={false}
          exportable={false}
          showHeader={false}
          resetPageKey={`${kind}|${q}|${roleFilter}|${statusFilter}`}
          emptyText={counts[kind] ? 'Nothing matches the search or filters.' : kind === 'clients' ? 'No clients yet. Add client gives a client a login to the client portal.' : kind === 'pmc' ? 'No PMC people yet.' : 'No users yet.'}
          onRowClick={(row) => { const u = userRecords.find((x) => String(x.id) === String(row.id)); if (u && canEdit(u)) beginEdit(u) }}
          columns={[
            { key: 'name', label: 'Name', align: 'left', headAlign: 'center' }, { key: 'contact', label: 'Phone / email', align: 'center' },
            ...(kind === 'users' ? [{ key: 'group', label: 'Job role', align: 'center' as const }] : []),
            { key: 'access', label: kind === 'users' ? 'Access' : 'Projects', align: 'center' }, { key: 'is_active', label: 'Status', align: 'center' },
            { key: 'actions', label: '', sortable: false, align: 'center' },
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
                {record.phone ? <span>{record.phone}</span> : null}
                {record.email ? (record.phone ? <small>{record.email}</small> : <span>{record.email}</span>) : null}
                {record.phone || record.email ? null : <span>-</span>}
              </span>
            ),
            group: (() => {
              const label = JOB_ROLES.find((r) => r.key === jobRoleOf(record))?.label
              return label ? <span className="badge ud-role">{label}</span> : '-'
            })(),
            access: record.is_admin
              ? <span className="badge ud-super">Super admin</span>
              : kind !== 'users'
                // Clients: the projects ticked for the portal; PMC: the projects they are assigned to, with their role
                ? (record.projects?.length
                  ? <span className="ud-projects">{record.projects.map((p) => (
                    <span key={p.id} className={p.is_active ? undefined : 'is-closed'} title={[p.project, p.role, p.is_active ? '' : 'closed'].filter(Boolean).join(' · ')}>
                      <b>{p.short_name || p.project}</b>
                    </span>
                  ))}</span>
                  : <span className="ud-access">{kind === 'clients' ? 'No project ticked' : 'Not assigned to a project'}</span>)
                : <span className="ud-access">{accessSummary(record)}</span>,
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
          <LoginLock userId={devicesOf.id} name={devicesOf.name} />
          <DevicesList userId={devicesOf.id} name={devicesOf.name} />
        </Modal>
      ) : null}

      {showForm && (
        <Modal title={`${editingId ? 'Edit' : 'New'} ${KINDS.find((k) => k.key === formKind)?.noun ?? 'user'}`} subtitle={formKind === 'clients' ? 'Login to the client portal' : formKind === 'pmc' ? 'PMC (site): Dashboard, Tasks and PMC' : editingId ? 'Update' : 'Create'}
          onClose={() => setShowForm(false)} onSubmit={handleSubmit} saveLabel={editingId ? 'Update' : 'Create'}>
              {draft.banner}
              {formKind === 'clients' ? (<>
                {/* Client: the short form; the username is made from the mobile, and the job role is Client */}
                <div className="form-grid-2">
                  <label className="form-field"><span>First name<Req /></span><input value={form.firstname} placeholder="Client / contact person" onChange={(e) => setForm((c) => ({ ...c, firstname: e.target.value }))} /></label>
                  <label className="form-field"><span>Last name (optional)</span><input value={form.lastname} onChange={(e) => setForm((c) => ({ ...c, lastname: e.target.value }))} /></label>
                  <label className="form-field"><span>Mobile<Req /></span><input inputMode="numeric" placeholder="10 digit mobile, used to log in" value={form.phone} onChange={(e) => setForm((c) => ({ ...c, phone: e.target.value }))} /></label>
                  <label className="form-field"><span>Email (optional)</span><input type="email" value={form.email} onChange={(e) => setForm((c) => ({ ...c, email: e.target.value }))} /></label>
                </div>
                <p style={{ fontSize: '0.78rem', color: '#64748b', margin: '8px 0 0' }}>Not staff. Logs in with this mobile and the password below, and sees only the approved reports of the PMC projects ticked here, with photos, PDF and comments to the team.</p>
              </>) : <div className="form-grid-2">
                <label className="form-field"><span>Username<Req /></span><input value={form.username} onChange={(e) => setForm((c) => ({ ...c, username: e.target.value }))} /></label>
                <label className="form-field"><span>Email</span><input type="email" placeholder="Optional if the phone is given" value={form.email} onChange={(e) => setForm((c) => ({ ...c, email: e.target.value }))} /></label>
                <label className="form-field"><span>First name<Req /></span><input value={form.firstname} onChange={(e) => setForm((c) => ({ ...c, firstname: e.target.value }))} /></label>
                <label className="form-field"><span>Last name</span><input value={form.lastname} onChange={(e) => setForm((c) => ({ ...c, lastname: e.target.value }))} /></label>
                <label className="form-field"><span>Phone</span><input placeholder="10 digit mobile, used to log in" value={form.phone} onChange={(e) => setForm((c) => ({ ...c, phone: e.target.value }))} /></label>
                <label className="form-field"><span>Gender<Req /></span>
                  <Select value={form.gender} onChange={(e) => setForm((c) => ({ ...c, gender: e.target.value }))}><option value="1">Male</option><option value="2">Female</option></Select>
                </label>
                <label className="form-field"><span>Date of birth</span><DateInput value={form.date_of_birth} onChange={(date_of_birth) => setForm((c) => ({ ...c, date_of_birth }))} /></label>
              </div>}
              {formKind === 'pmc' && !editingSuper ? (
                <p style={{ fontSize: '0.78rem', color: '#64748b', margin: '12px 0 0' }}>PMC can open only the Dashboard, Tasks and PMC. They check in and out from any place, with the location; each day they check in is a full paid day, without late, half day or approval. An admin adds their leave in Edit Attendance.</p>
              ) : null}
              {editingSuper || formKind !== 'users' ? null : <label className="form-field" style={{ marginTop: 12 }}>
                <span>Job role</span>
                <Select value={form.tracker_role} onChange={(e) => setForm((c) => ({ ...c, tracker_role: e.target.value as UserFormData['tracker_role'] }))}>
                  <option value="">No job role</option>
                  {USER_JOB_ROLES.map((role) => <option key={role.key} value={role.key}>{role.label}</option>)}
                </Select>
                <span style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 4, display: 'block' }}>
                  {form.tracker_role === STAFF_ROLE
                    ? 'Staff can open only My Attendance, Leave and the Holiday Calendar. No other page or approval can be given.'
                    : form.tracker_role === 'office_admin'
                      ? 'Admin gets every page and every approval by itself (nothing to tick), except Administration (users and access) and Salary. Their attendance is kept like everyone else’s: check in / out, leave and salary sheet. Only a Super admin manages users and sees salary.'
                      : 'A label shown with their name. It does not change which pages they can open: tick those below.'}
                </span>
              </label>}

              {formKind === 'clients' && !editingSuper ? (
                <ClientProjectsField value={form.pmc_project_ids ?? []} onChange={(ids) => setForm((c) => ({ ...c, pmc_project_ids: ids }))} />
              ) : null}

              {fullAdmin && !editingSuper && formKind !== 'clients' ? (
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
