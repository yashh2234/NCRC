import { initialsOf } from '../lib/profile'

/** The user's initials in a circle */
export function Avatar({ name, className }: { name: string | null | undefined; className: string }) {
  return <span className={className} aria-hidden="true">{initialsOf(name)}</span>
}
