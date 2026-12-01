import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Clock, X } from 'lucide-react'

const ROW = 36
const HOURS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'))
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'))
const HALVES = ['AM', 'PM']

/** "18:30" → { h: '06', m: '30', ap: 'PM' } */
function split(value: string) {
  // Only a real "HH:mm": an empty box shows the placeholder, not "12:undefined AM"
  const match = (value || '').match(/^(\d{1,2}):(\d{2})/)
  if (!match) return null
  const H = Number(match[1])
  const M = Number(match[2])
  if (H > 23 || M > 59) return null
  return { h: String(H % 12 || 12).padStart(2, '0'), m: String(M).padStart(2, '0'), ap: H >= 12 ? 'PM' : 'AM' }
}
const join = (h: string, m: string, ap: string) => `${String((Number(h) % 12) + (ap === 'PM' ? 12 : 0)).padStart(2, '0')}:${m}`

/** One scrolling column; the row in the middle band is the chosen one */
function Wheel({ items, value, onChange, label }: { items: string[]; value: string; onChange: (v: string) => void; label: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const settle = useRef<number | undefined>(undefined)
  useLayoutEffect(() => {
    const i = items.indexOf(value)
    if (ref.current && i >= 0) ref.current.scrollTop = i * ROW
  // Only when opened: scrolling sets the value itself
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const onScroll = () => {
    window.clearTimeout(settle.current)
    settle.current = window.setTimeout(() => {
      const el = ref.current
      if (!el) return
      const i = Math.max(0, Math.min(items.length - 1, Math.round(el.scrollTop / ROW)))
      if (items[i] !== value) onChange(items[i])
      el.scrollTo({ top: i * ROW, behavior: 'smooth' })
    }, 90)
  }
  return (
    <div ref={ref} className="tw-wheel" role="listbox" aria-label={label} onScroll={onScroll} tabIndex={0}
      onKeyDown={(e) => {
        const i = items.indexOf(value)
        const next = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : -1
        if (next >= 0 && next < items.length) { e.preventDefault(); onChange(items[next]); ref.current?.scrollTo({ top: next * ROW, behavior: 'smooth' }) }
      }}>
      {items.map((it, i) => (
        <div key={it} role="option" aria-selected={it === value} className={`tw-item${it === value ? ' on' : ''}`}
          onClick={() => { onChange(it); ref.current?.scrollTo({ top: i * ROW, behavior: 'smooth' }) }}>{it}</div>
      ))}
    </div>
  )
}

/** Phones: the wheels come up as a sheet from the bottom */
const isPhone = () => typeof window !== 'undefined' && window.matchMedia('(max-width: 700px)').matches

/**
 * The one time box of the app: hours 01–12, minutes 00–59 and AM / PM on scroll wheels, then Done.
 * `value` is "HH:mm" (24 h) or "". `required` stops the form from being sent without a time.
 */
export function TimeWheel({ value, onChange, ariaLabel = 'Time', placeholder = '--:-- --', required = false, style, onClose }: {
  value: string; onChange: (v: string) => void; ariaLabel?: string; placeholder?: string; required?: boolean; style?: React.CSSProperties
  /** After the wheels close (Done, a tap outside, Escape), e.g. to save */
  onClose?: () => void
}) {
  const [open, setOpen] = useState(false)
  const closeRef = useRef(onClose)
  useEffect(() => { closeRef.current = onClose })
  const wasOpen = useRef(false)
  useEffect(() => {
    if (wasOpen.current && !open) closeRef.current?.()
    wasOpen.current = open
  }, [open])
  const [sheet, setSheet] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const parts = split(value) ?? { h: '06', m: '00', ap: 'PM' }
  const set = (p: Partial<typeof parts>) => { const n = { ...parts, ...p }; onChange(join(n.h, n.m, n.ap)) }

  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc) }
  }, [open])

  const shown = split(value)
  return (
    <div ref={box} className="tw" style={style}>
      <button type="button" className="input tw-box" aria-label={ariaLabel} aria-expanded={open}
        onClick={() => { if (!open && !value) onChange(join(parts.h, parts.m, parts.ap)); setSheet(isPhone()); setOpen((o) => !o) }}>
        <span className={shown ? '' : 'tw-ph'}>{shown ? `${shown.h}:${shown.m} ${shown.ap}` : placeholder}</span>
        <Clock size={16} />
      </button>
      {/* Kept for the form's own check: a required time cannot be left empty */}
      {required ? <input className="tw-req" tabIndex={-1} aria-hidden required value={value} onChange={() => undefined} /> : null}
      {open && sheet ? <div className="tw-backdrop" onClick={() => setOpen(false)} /> : null}
      {open ? (
        <div className={`tw-pop${sheet ? ' tw-pop--sheet' : ''}`} role="dialog" aria-label={ariaLabel}>
          {sheet ? <strong className="tw-title">{ariaLabel}</strong> : null}
          <div className="tw-wheels">
            <div className="tw-band" aria-hidden />
            <Wheel label="Hour" items={HOURS} value={parts.h} onChange={(h) => set({ h })} />
            <span className="tw-colon">:</span>
            <Wheel label="Minutes" items={MINUTES} value={parts.m} onChange={(m) => set({ m })} />
            <Wheel label="AM or PM" items={HALVES} value={parts.ap} onChange={(ap) => set({ ap })} />
          </div>
          <div className="tw-foot">
            {value ? <button type="button" className="ghost-button" onClick={() => { onChange(''); setOpen(false) }}><X size={14} /> Clear</button> : <span />}
            <button type="button" className="btn btn-primary" onClick={() => setOpen(false)}>Done</button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
