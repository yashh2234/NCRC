import { getRoleConfig } from './roleConfig'
import type { User } from './types'

/** The letters on the avatar: first and last name, else the first letter of the name */
export function initialsOf(name: string | null | undefined): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'U'
  return ((parts[0][0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

export function roleLabelOf(user: User | null | undefined): string {
  if (!user) return ''
  return user.is_super_admin ? 'Super admin' : getRoleConfig(user.tracker_role ?? 'staff').label
}

