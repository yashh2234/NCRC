/** Pieces shared by the PMC Daily and Weekly report screens: styles, status chip, joined buttons, Back on a phone */
import { STATUS_LABEL, type ReportStatus } from '../lib/pmc'

/** Joined buttons that work like tick boxes; one or several can be on */
export function Pick<T extends string>({ options, value, onChange, multi }: {
  options: Array<{ v: T; l: string }>; value: T | T[]; onChange: (v: T | T[]) => void; multi?: boolean
}) {
  const on = (v: T) => (Array.isArray(value) ? value.includes(v) : value === v)
  return (
    <div className={`pmc-seg${multi ? ' pmc-seg--many' : ''}`} role="group">
      {options.map((o) => (
        <button key={o.v} type="button" aria-pressed={on(o.v)}
          onClick={() => {
            if (multi && Array.isArray(value)) onChange(on(o.v) ? value.filter((x) => x !== o.v) : [...value, o.v])
            else onChange((on(o.v) ? '' : o.v) as T)
          }}>
          {o.l}
        </button>
      ))}
    </div>
  )
}

export function StatusChip({ status, text }: { status: ReportStatus; /** Another word than the usual one */ text?: string }) {
  const s = STATUS_LABEL[status] ?? STATUS_LABEL.draft
  return <span style={{ padding: '2px 8px', borderRadius: 999, fontSize: '0.78rem', fontWeight: 600, color: s.color, background: s.background, whiteSpace: 'nowrap' }}>{text ?? s.label}</span>
}

