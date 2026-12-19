/** Lists of lines and short points, shared by the PMC Weekly report and the Senior PM Site Visit Report forms */
import { Plus, X } from 'lucide-react'
import { addLine, label } from '../lib/pmcUi'
import { ComboInput } from './ComboInput'
import { DateInput } from './DateInput'
import { Pick } from './PmcUi'

type Col<T> = { key: keyof T & string; label: string; width: number | string; kind?: 'text' | 'num' | 'date' | 'area' | 'package'; options?: ReadonlyArray<{ v: string; l: string }>; multi?: boolean; placeholder?: string }

/** A list of lines as a table of boxes; "+" adds a line, × takes one off (2 stay) */
export function Lines<T extends object>({ rows, cols, onChange, make, addLabel, packages, numbered = true }: {
  rows: T[]; cols: Array<Col<T>>; onChange: (rows: T[]) => void; make: () => T; addLabel: string; packages?: string[]; numbered?: boolean
}) {
  const set = (i: number, k: keyof T, value: unknown) => onChange(rows.map((r, j) => (j === i ? { ...r, [k]: value } : r)))
  return (
    <>
      <div style={{ overflowX: 'auto' }}>
        <table className="pmc-wtbl pmc-wtbl--cards">
          <thead><tr>{numbered ? <th style={{ width: 30 }}>#</th> : null}{cols.map((c) => <th key={c.key} style={{ width: c.width }}>{c.label}</th>)}<th style={{ width: 34 }} /></tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                {numbered ? <td className="n" data-no={i + 1}>{i + 1}</td> : null}
                {cols.map((c, ci) => {
                  const wide = ci === 0 || c.kind === 'area' || c.kind === 'package' || Boolean(c.options) ? 'wide' : undefined
                  const value = (r as Record<string, unknown>)[c.key]
                  const aria = `${c.label} ${i + 1}`
                  if (c.options) {
                    return <td key={c.key} className={wide} data-label={c.label}><Pick multi={c.multi} options={c.options as Array<{ v: string; l: string }>} value={(c.multi ? value : String(value ?? '')) as string | string[]} onChange={(x) => set(i, c.key, x)} /></td>
                  }
                  if (c.kind === 'date') return <td key={c.key} className={wide} data-label={c.label}><DateInput value={String(value ?? '')} ariaLabel={aria} onChange={(x) => set(i, c.key, x)} /></td>
                  if (c.kind === 'package') {
                    return <td key={c.key} className={wide} data-label={c.label}><ComboInput value={String(value ?? '')} options={packages ?? []} other="Other / Custom" otherPlaceholder="Type the work package" placeholder="Pick or type" ariaLabel={aria} onChange={(x) => set(i, c.key, x)} /></td>
                  }
                  if (c.kind === 'area') return <td key={c.key} className={wide} data-label={c.label}><textarea className="input" rows={2} aria-label={aria} placeholder={c.placeholder} value={String(value ?? '')} onChange={(e) => set(i, c.key, e.target.value)} /></td>
                  return <td key={c.key} className={wide} data-label={c.label}><input className="input" aria-label={aria} placeholder={c.placeholder} inputMode={c.kind === 'num' ? 'decimal' : undefined} value={String(value ?? '')} onChange={(e) => set(i, c.key, e.target.value)} /></td>
                })}
                <td className="x">{rows.length > 2 ? <button type="button" className="icon-button" title="Remove line" onClick={() => onChange(rows.filter((_, j) => j !== i))}><X size={14} /></button> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" className="ghost-button" style={addLine} onClick={() => onChange([...rows, make()])}><Plus size={14} /> {addLabel}</button>
    </>
  )
}

/** Short points (executive summary): 2 to start, more with "+" */
export function Points({ title, list, onChange }: { title: string; list: string[]; onChange: (l: string[]) => void }) {
  return (
    <div>
      <span style={label}>{title}</span>
      {list.map((x, i) => (
        <div key={i} style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 6 }}>
          <b style={{ width: 18, color: '#64748b' }}>{i + 1}.</b>
          <input className="input" value={x} aria-label={`${title} ${i + 1}`} onChange={(e) => onChange(list.map((y, j) => (j === i ? e.target.value : y)))} />
          {list.length > 2 ? <button type="button" className="icon-button" title="Remove" onClick={() => onChange(list.filter((_, j) => j !== i))}><X size={14} /></button> : null}
        </div>
      ))}
      <button type="button" className="ghost-button" style={{ padding: '2px 8px', fontSize: '.8rem' }} onClick={() => onChange([...list, ''])}><Plus size={13} /> Another point</button>
    </div>
  )
}
