import { useState, type FormEvent } from 'react'
import { Save, Lock } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { api } from '../lib/api'
import { initialsOf, roleLabelOf } from '../lib/profile'
import { DateInput } from '../components/DateInput'
import { Select } from '../components/Select'
import { showSaved } from '../lib/toast'

/** My profile: every user sees their details and changes their email, mobile, gender, date of birth and password */
export function ProfilePage() {
  const { user, setMe } = useAuth()
  const [form, setForm] = useState(() => ({
    email: user?.email ?? '',
    phone: user?.phone ?? '',
    gender: String(user?.gender || 1),
    date_of_birth: user?.date_of_birth ?? '',
  }))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [pw, setPw] = useState({ current_password: '', new_password: '', new_password_confirmation: '' })
  const [pwSaving, setPwSaving] = useState(false)
  const [pwError, setPwError] = useState('')

  if (!user) return null

  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setSaving(true); setError('')
    try {
      const res = await api.updateProfile({ ...form, gender: Number(form.gender) })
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
      setPw({ current_password: '', new_password: '', new_password_confirmation: '' })
      showSaved('Password changed')
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'Could not change the password')
    } finally {
      setPwSaving(false)
    }
  }

  return (
    <div className="profile-page">
      <section className="surface profile-card">
        <span className="profile-avatar" aria-hidden="true">{initialsOf(user.name)}</span>
        <div>
          <h2>{user.name || user.username}</h2>
          <p className="profile-card__meta">{roleLabelOf(user)} · Username {user.username}</p>
          <p className="profile-card__note">Your name and job role are set by an admin.</p>
        </div>
      </section>

      <form className="surface" onSubmit={save}>
        <div className="surface-heading">
          <div>
            <p className="section-label">My details</p>
            <h2>Contact and personal</h2>
          </div>
          <button type="submit" disabled={saving}><Save size={18} />{saving ? 'Saving...' : 'Save'}</button>
        </div>
        {error ? <div className="error-banner" style={{ marginBottom: 16 }}>{error}</div> : null}
        <div className="settings-section">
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
        <p className="profile-card__note">You log in with your email or mobile number, so keep at least one of them.</p>
      </form>

      <form className="surface" onSubmit={changePassword}>
        <div className="surface-heading">
          <div>
            <p className="section-label">Security</p>
            <h2>Change password</h2>
          </div>
          <button type="submit" disabled={pwSaving || !pw.current_password || !pw.new_password}><Lock size={18} />{pwSaving ? 'Changing...' : 'Change'}</button>
        </div>
        {pwError ? <div className="error-banner" style={{ marginBottom: 16 }}>{pwError}</div> : null}
        <div className="settings-section">
          <div className="setting-row">
            <span className="setting-label">Current password</span>
            <input type="password" autoComplete="current-password" value={pw.current_password} onChange={(e) => setPw((c) => ({ ...c, current_password: e.target.value }))} />
          </div>
          <div className="setting-row">
            <span className="setting-label">New password (8 or more characters)</span>
            <input type="password" autoComplete="new-password" value={pw.new_password} onChange={(e) => setPw((c) => ({ ...c, new_password: e.target.value }))} />
          </div>
          <div className="setting-row">
            <span className="setting-label">New password again</span>
            <input type="password" autoComplete="new-password" value={pw.new_password_confirmation} onChange={(e) => setPw((c) => ({ ...c, new_password_confirmation: e.target.value }))} />
          </div>
        </div>
      </form>
    </div>
  )
}
