import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown, X } from 'lucide-react'
import { keepInside, usePopup } from '../lib/usePopup'

interface Person { id: number; name: string }

/**
 * PMC DPR: the day's engineers in one box. Opened, it has two groups: Senior Site Engineer (one, or none) and
 * Site Engineers (several). The senior is not offered again among the Site Engineers.
 */
export function EngineerPicker({ people, seniorId, engineerIds, onSenior, onEngineers, disabled, placeholder = 'Choose the engineers' }: {
  people: Person[]
  seniorId: number | null
  engineerIds: number[]
  onSenior: (id: string) => void
  onEngineers: (ids: number[]) => void
  disabled?: boolean
  placeholder?: string
}) {
  const [open, setOpen] = useState(false)
  const boxRef = useRef<HTMLButtonElement>(null)
  const popRef = useRef<HTMLDivElement>(null)
  const close = (refocus: boolean) => {
    setOpen(false)
    if (refocus) boxRef.current?.focus()
  }
  const pos = usePopup(open && !disabled, close, boxRef, popRef, 360)

  const senior = people.find((p) => p.id === seniorId) ?? null
  const engineers = people.filter((p) => p.id !== seniorId && engineerIds.includes(p.id))
  const toggle = (id: number) => onEngineers(engineerIds.includes(id) ? engineerIds.filter((x) => x !== id) : [...engineerIds, id])

  return (
    <>
      <button ref={boxRef} type="button" disabled={disabled} className={`input dd-box dd-box--chips${open ? ' dd-box--open' : ''}`} aria-haspopup="listbox" aria-expanded={open}
        aria-label="Engineers today" onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen((o) => !o) }}>
        {!senior && !engineers.length ? <span className="dd-box__empty">{placeholder}</span> : (
          <span className="dd-chips">
            {senior ? (
              <span className="dd-chip eng-chip--senior">
                {senior.name} <small>Senior</small>
                <span role="button" aria-label={`Remove ${senior.name} as Senior Site Engineer`} onClick={(e) => { e.preventDefault(); e.stopPropagation(); onSenior('') }}><X size={12} /></span>
              </span>
            ) : null}
            {engineers.map((p) => (
              <span key={p.id} className="dd-chip">
                {p.name}
                <span role="button" aria-label={`Remove ${p.name}`} onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggle(p.id) }}><X size={12} /></span>
              </span>
            ))}
          </span>
        )}
        <ChevronDown size={16} />
      </button>
      {open && !disabled && pos ? createPortal(
        <div ref={popRef} className="dd-pop" style={pos} tabIndex={-1} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') e.preventDefault() }} {...keepInside}>
          <ul role="listbox" aria-label="Engineers today">
            <li className="dd-group" role="presentation">Senior Site Engineer (one)</li>
            {people.map((p) => (
              <li key={`s${p.id}`} role="option" aria-selected={p.id === seniorId}>
                <label className="dd-tick"><input type="radio" name="pmc-senior" checked={p.id === seniorId} onChange={() => onSenior(String(p.id))} /><span>{p.name}</span></label>
              </li>
            ))}
            {seniorId ? (
              <li role="option" aria-selected={false}>
                <label className="dd-tick"><input type="radio" name="pmc-senior" checked={false} onChange={() => onSenior('')} /><span style={{ color: '#64748b' }}>None</span></label>
              </li>
            ) : null}
            <li className="dd-group" role="presentation">Site Engineers</li>
            {people.filter((p) => p.id !== seniorId).map((p) => (
              <li key={`e${p.id}`} role="option" aria-selected={engineerIds.includes(p.id)}>
                <label className="dd-tick"><input type="checkbox" checked={engineerIds.includes(p.id)} onChange={() => toggle(p.id)} /><span>{p.name}</span></label>
              </li>
            ))}
            {people.length === 0 ? <li className="dd-none">No one assigned to this project</li> : null}
          </ul>
        </div>, document.body) : null}
    </>
  )
}
