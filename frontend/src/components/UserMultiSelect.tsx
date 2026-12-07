import { MultiDropdown } from './MultiDropdown'
import { mayPick, type BlockedMap } from '../lib/availability'

export interface PersonOption { id: number; name: string }

/**
 * Several people for a handover (enquiries, tasks, registrations): a dropdown with tick boxes, the chosen ones as chips.
 * People in `blocked` (on leave, not checked in) show why; only a Super admin (canOverride) may still pick them.
 */
export function UserMultiSelect({ users, value, onChange, placeholder = 'Not handed over', disabled, ariaLabel = 'Handover to', blocked = {}, canOverride = false }: {
  users: PersonOption[]; value: number[]; onChange: (ids: number[]) => void; placeholder?: string; disabled?: boolean; ariaLabel?: string
  blocked?: BlockedMap; canOverride?: boolean
}) {
  return (
    <MultiDropdown chips ariaLabel={ariaLabel} placeholder={placeholder} disabled={disabled} emptyText="No users"
      options={users.map((u) => ({ value: String(u.id), label: u.name, note: blocked[u.id]?.label }))}
      isChosen={(v) => value.includes(Number(v))}
      onToggle={(v) => {
        const id = Number(v)
        if (value.includes(id)) return onChange(value.filter((x) => x !== id))
        const user = users.find((u) => u.id === id)
        if (mayPick(user?.name ?? 'This person', blocked[id], canOverride)) onChange([...value, id])
      }}
      onClear={() => onChange([])} />
  )
}
