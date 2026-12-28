import { useEffect, useState, type FormEvent } from 'react'
import { PasswordInput } from '../components/PasswordInput'
import { DevicesList } from '../components/DevicesList'
import { Save, Lock } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { api, type MyProfile } from '../lib/api'
import { roleLabelOf } from '../lib/profile'
import { Avatar } from '../components/Avatar'
import { DateInput } from '../components/DateInput'
import { Select } from '../components/Select'
import { showSaved } from '../lib/toast'
import { useFormDraft } from '../components/FormDraft'

const monthName = (ym: string) => new Date(`${ym}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
const num = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))

/**
 * My profile: every user sees their details and changes their name, email, mobile, gender, date of birth and password;
 * also this month so far, and (view only) their job role and bank account.
 */
export function ProfilePage() {
  const { user, setMe } = useAuth()
  const [form, setForm] = useState(() => ({
    firstname: user?.firstname ?? '',
    lastname: user?.lastname ?? '',
    email: user?.email ?? '',
    phone: user?.phone ?? '',
    gender: String(user?.gender || 1),
    date_of_birth: user?.date_of_birth ?? '',
  }))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [pw, setPw] = useState({ new_password: '', new_password_confirmation: '' })
  const [pwSaving, setPwSaving] = useState(false)
  const [pwError, setPwError] = useState('')
  const [info, setInfo] = useState<MyProfile | null>(null)
  // My details typed are kept on this device until saved; passwords are not kept
  const draft = useFormDraft('my-profile', form, setForm)

  // Opening the page: one request, no timers
  useEffect(() => {
    void api.profile().then((r) => setInfo(r.data)).catch(() => setInfo(null))
  }, [])

  if (!user) return null

  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setSaving(true); setError('')
    try {
      const res = await api.updateProfile({ ...form, gender: Number(form.gender) })
      draft.clear()
      setMe(res.user)
      showSaved('Profile saved')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save')
    } finally {
      setSaving(false)
    }
  }

  const changePassword = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (pw.new_password !== pw.new_password_confirmation) { setPwError('The two new passwords are not the same.'); return }
    setPwSaving(true); setPwError('')
    try {
      await api.changePassword(pw)
      setPw({ new_password: '', new_password_confirmation: '' })
      showSaved('Password changed')
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'Could not change the password')
    } finally {
      setPwSaving(false)
    }
  }

  const m = info?.month

  return (
    <div className="profile-page">
      <section className="surface profile-card">
        <Avatar className="profile-avatar" name={user.name} />
        <div className="profile-card__text">
          <h2>{user.name || user.username}</h2>
          <p className="profile-card__meta">{roleLabelOf(user)}</p>
          <p className="profile-card__user">@{user.username}</p>
        </div>
      </section>

      {m ? (
        <section className="surface">
          <div className="surface-heading">
            <div>
              <p className="section-label">This month so far</p>
              <h2>{monthName(m.month)}</h2>
            </div>
          </div>
          <div className="profile-stats">
            <div className="profile-stat"><strong>{m.present}</strong><span>Present</span></div>
            <div className="profile-stat"><strong>{m.half_days}</strong><span>Half days</span></div>
            <div className="profile-stat profile-stat--bad"><strong>{m.absent}</strong><span>Absent</span></div>
            <div className="profile-stat"><strong>{num(m.paid_leave_used)}</strong><span>Paid leave used</span></div>
            <div className="profile-stat profile-stat--good"><strong>{num(m.paid_leave_left)}</strong><span>Paid leave left (of {m.paid_leave_per_month})</span></div>
            <div className="profile-stat"><strong>{num(m.paid_days)}</strong><span>Paid days</span></div>
          </div>
          <p className="profile-card__note">Counted as on the salary sheet: weekly offs and holidays ({m.offs}) are paid too. Unused paid leave does not carry to next month.</p>
        </section>
      ) : null}

      <form className="surface" onSubmit={save}>
        <div className="surface-heading">
          <div>
            <p className="section-label">My details</p>
            <h2>Name and contact</h2>
          </div>
          <button type="submit" disabled={saving}><Save size={18} />{saving ? 'Saving...' : 'Save'}</button>
        </div>
        {error ? <div className="error-banner" style={{ marginBottom: 16 }}>{error}</div> : null}
        {draft.banner}
        <div className="settings-section">
          <div className="setting-row">
            <span className="setting-label">First name</span>
            <input required value={form.firstname} onChange={(e) => setForm((f) => ({ ...f, firstname: e.target.value }))} />
          </div>
          <div className="setting-row">
            <span className="setting-label">Last name</span>
            <input value={form.lastname} onChange={(e) => setForm((f) => ({ ...f, lastname: e.target.value }))} />
          </div>
          <div className="setting-row">
            <span className="setting-label">Email</span>
            <input type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
          </div>
          <div className="setting-row">
            <span className="setting-label">Mobile number</span>
            <input inputMode="numeric" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
          </div>
          <div className="setting-row">
            <span className="setting-label">Gender</span>
            <Select value={form.gender} onChange={(e) => setForm((f) => ({ ...f, gender: e.target.value }))}><option value="1">Male</option><option value="2">Female</option></Select>
          </div>
          <div className="setting-row">
            <span className="setting-label">Date of birth</span>
            <DateInput value={form.date_of_birth} onChange={(iso) => setForm((f) => ({ ...f, date_of_birth: iso }))} ariaLabel="Date of birth" />
          </div>
        </div>
        <p className="profile-card__note">Your name shows on letters, reports and the salary sheet. You log in with your email or mobile number, so keep at least one of them.</p>
      </form>

      <section className="surface">
        <div className="surface-heading">
          <div>
            <p className="section-label">Set by an admin</p>
            <h2>Job and bank details</h2>
          </div>
        </div>
        <div className="settings-section">
          <div className="setting-row"><span className="setting-label">Username</span><span className="profile-username">{user.username}</span></div>
          <div className="setting-row"><span className="setting-label">Job role</span><span>{roleLabelOf(user)}</span></div>
          <div className="setting-row"><span className="setting-label">Bank</span><span>{info?.bank?.bank_name || '—'}</span></div>
          <div className="setting-row"><span className="setting-label">Account number</span><span>{info?.bank?.account_no || 'Not added yet'}</span></div>
          <div className="setting-row"><span className="setting-label">IFSC</span><span>{info?.bank?.ifsc || '—'}</span></div>
        </div>
        <p className="profile-card__note">Something wrong here? Ask an admin to change it.</p>
      </section>

      <form className="surface" onSubmit={changePassword}>
        <div className="surface-heading">
          <div>
            <p className="section-label">Security</p>
            <h2>Change password</h2>
          </div>
          <button type="submit" disabled={pwSaving || pw.new_password.length < 8}><Lock size={18} />{pwSaving ? 'Changing...' : 'Change'}</button>
        </div>
        {pwError ? <div className="error-banner" style={{ marginBottom: 16 }}>{pwError}</div> : null}
        <div className="settings-section">
          <div className="setting-row">
            <span className="setting-label">New password (8 or more characters)</span>
            <PasswordInput autoComplete="new-password" value={pw.new_password} onChange={(e) => setPw((c) => ({ ...c, new_password: e.target.value }))} />
          </div>
          <div className="setting-row">
            <span className="setting-label">New password again</span>
            <PasswordInput autoComplete="new-password" value={pw.new_password_confirmation} onChange={(e) => setPw((c) => ({ ...c, new_password_confirmation: e.target.value }))} />
          </div>
        </div>
      </form>

      <section className="surface">
        <div className="surface-heading">
          <div>
            <p className="section-label">Security</p>
            <h2>Your devices</h2>
          </div>
        </div>
        <p className="profile-card__note" style={{ marginTop: 0 }}>Where you are signed in now. Sign out a lost phone or a computer you no longer use.</p>
        <DevicesList />
      </section>
    </div>
  )
}

