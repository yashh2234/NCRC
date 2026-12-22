import { MessageSquare } from 'lucide-react'
import { dateTimeOf } from '../lib/time'

/** PMC report lists: a person in bold, and when given the time under it in small grey */
export function PersonCell({ name, at }: { name: string | null | undefined; at?: string | null }) {
  if (!name) return <span className="pmc-muted">-</span>
  return (
    <span className="pmc-person">
      <strong>{name}</strong>
      {at ? <small>{dateTimeOf(new Date(at))}</small> : null}
    </span>
  )
}

/** Number of client comments on a report, as a small chip */
export function CommentsChip({ count }: { count: number | null | undefined }) {
  if (!count) return null
  return <span className="pmc-comments" aria-label={`${count} client comment${count === 1 ? '' : 's'}`}><MessageSquare size={12} />{count}</span>
}
