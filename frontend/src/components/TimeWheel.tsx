import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { Clock } from 'lucide-react'

const ROW = 38
const VISIBLE = 5 // rows in view; the middle one is chosen
const HOURS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'))
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'))
const HALVES = ['AM', 'PM']

type Parts = { h: string; m: string; ap: string }

/** "18:30" → { h: '06', m: '30', ap: 'PM' } */
function split(value: string): Parts | null {
  // Only a real "HH:mm": an empty box shows the placeholder, not "12:undefined AM"
  const match = (value || '').match(/^(\d{1,2}):(\d{2})/)
  if (!match) return null
  const H = Number(match[1])
  const M = Number(match[2])
  if (H > 23 || M > 59) return null
  return { h: String(H % 12 || 12).padStart(2, '0'), m: String(M).padStart(2, '0'), ap: H >= 12 ? 'PM' : 'AM' }
}
const join = (p: Parts) => `${String((Number(p.h) % 12) + (p.ap === 'PM' ? 12 : 0)).padStart(2, '0')}:${p.m}`
const show = (value: string) => { const p = split(value); return p ? `${p.h}:${p.m} ${p.ap}` : '' }

/**
 * A typed time → "HH:mm", or null when it cannot be read.
 * Takes "10:02 pm", "10.02pm", "22:02", "1002", "10 pm", "9a", "930".
 */
function parseTime(text: string): string | null {
  const t = text.trim().toLowerCase().replace(/\s+/g, ' ')
  if (!t) return null
  const m = t.match(/^(\d{1,2})(?:[:.\s]?(\d{2}))?\s*(a|am|p|pm)?\.?m?\.?$/)
  if (!m) return null
  let h = Number(m[1])
  const min = m[2] ? Number(m[2]) : 0
  const half = m[3]?.[0]
  if (min > 59) return null
  if (half) {
    if (h < 1 || h > 12) return null
    h = (h % 12) + (half === 'p' ? 12 : 0)
  } else if (h > 23) return null
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`
}

/**
 * One scrolling column, drawn like the iPhone picker: the rows curve away and fade above and below the middle band.
 * `loop`: the list repeats so it goes round endlessly (hours, minutes).
 */
function Wheel({ items, value, onChange, label, loop = false }: { items: string[]; value: string; onChange: (v: string) => void; label: string; loop?: boolean }) {
  const copies = loop ? 7 : 1
  const mid = loop ? Math.floor(copies / 2) * items.length : 0
  const rows = loop ? Array.from({ length: copies }, () => items).flat() : items
  const ref = useRef<HTMLDivElement>(null)
  const settle = useRef<number | undefined>(undefined)
  const indexOf = (v: string) => mid + Math.max(0, items.indexOf(v))
  const [top, setTop] = useState(() => indexOf(value) * ROW)

  useLayoutEffect(() => {
    if (ref.current) ref.current.scrollTop = top
  // Only when opened: scrolling sets the value itself
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const goTo = (i: number, smooth = true) => ref.current?.scrollTo({ top: i * ROW, behavior: smooth ? 'smooth' : 'auto' })
  const onScroll = () => {
    const el = ref.current
    if (!el) return
    setTop(el.scrollTop)
    window.clearTimeout(settle.current)
    settle.current = window.setTimeout(() => {
      let i = Math.max(0, Math.min(rows.length - 1, Math.round(el.scrollTop / ROW)))
      const v = rows[i]
      if (v !== value) onChange(v)
      // Far from the middle copy: jump back to the same row there (cannot be seen), so it never runs out
      if (loop && Math.abs(i - mid) > items.length * 2) {
        i = mid + (i % items.length)
        el.scrollTop = i * ROW
        setTop(i * ROW)
      } else if (Math.abs(el.scrollTop - i * ROW) > 1) goTo(i)
    }, 110)
  }
  const step = (by: number) => goTo(Math.round(top / ROW) + by)

  return (
    <div ref={ref} className="tw-wheel" role="listbox" aria-label={label} onScroll={onScroll} tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'ArrowDown') { e.preventDefault(); step(1) }
        if (e.key === 'ArrowUp') { e.preventDefault(); step(-1) }
      }}>
      {rows.map((it, i) => {
        const d = (i * ROW - top) / ROW // rows away from the middle band
        const far = Math.abs(d)
        const style: CSSProperties = far > 3.2 ? { visibility: 'hidden' } : {
          transform: `rotateX(${Math.max(-75, Math.min(75, -d * 22))}deg)`,
          opacity: Math.max(0.15, 1 - far * 0.3),
        }
        return (
          <div key={i} role="option" aria-selected={far < 0.5} className={`tw-item${far < 0.5 ? ' on' : ''}`} style={style}
            onClick={() => goTo(i)}>{it}</div>
        )
      })}
    </div>
  )
}

/** Phones: the wheels come up as a sheet from the bottom */
const isPhone = () => typeof window !== 'undefined' && window.matchMedia('(max-width: 700px)').matches
const POP_W = 280
const POP_H = 56 + ROW * VISIBLE + 44

/**
 * The one time box of the app: type the time, or open the iPhone-style wheels (hours 01–12, minutes, AM / PM).
 * `value` is "HH:mm" (24 h) or "". `required` stops the form from being sent without a time.
 */
export function TimeWheel({ value, onChange, ariaLabel = 'Time', placeholder = '--:-- --', required = false, style, onClose, pickOnly = false, chip = false }: {
  value: string; onChange: (v: string) => void; ariaLabel?: string; placeholder?: string; required?: boolean; style?: React.CSSProperties
  /** A click anywhere on the box opens the wheels; no typing */
  pickOnly?: boolean
  /** Shown as a small time badge that opens the wheels */
  chip?: boolean
  /** After the wheels close (Done, a tap outside, Escape) or a typed time is taken, e.g. to save */
  onClose?: () => void
}) {
  const [open, setOpen] = useState(false)
  const [sheet, setSheet] = useState(false)
  const [draft, setDraft] = useState<Parts>({ h: '09', m: '00', ap: 'AM' })
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)
  const [text, setText] = useState<string | null>(null) // while typing
  const box = useRef<HTMLDivElement>(null)
  const pop = useRef<HTMLDivElement>(null)

  const place = () => {
    const r = box.current?.getBoundingClientRect()
    if (!r) return
    const left = Math.max(8, Math.min(r.right - POP_W, window.innerWidth - POP_W - 8))
    const below = r.bottom + 6
    const top = below + POP_H <= window.innerHeight - 8 ? below : Math.max(8, r.top - POP_H - 6)
    setPos({ top, left })
  }

  const openWheels = () => {
    setDraft(split(value) ?? { h: '09', m: '00', ap: 'AM' })
    setSheet(isPhone())
    place()
    setOpen(true)
  }
  const finish = (keep: boolean) => {
    if (keep) onChange(join(draft))
    setOpen(false)
    onClose?.()
  }

  useEffect(() => {
    if (!open) return
    const inside = (n: EventTarget | null) => Boolean(n && ((box.current && box.current.contains(n as Node)) || (pop.current && pop.current.contains(n as Node))))
    // A tap outside takes the time shown, like Done; Escape leaves the time as it was
    const away = (e: MouseEvent) => { if (!inside(e.target)) finish(true) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); finish(false) } }
    const move = (e: Event) => { if (!inside(e.target)) place() }
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', esc, true)
    window.addEventListener('resize', move)
    window.addEventListener('scroll', move, true)
    return () => {
      document.removeEventListener('mousedown', away)
      document.removeEventListener('keydown', esc, true)
      window.removeEventListener('resize', move)
      window.removeEventListener('scroll', move, true)
    }
  // finish/place read the latest draft through the closure of this render
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, draft])

  const takeTyped = () => {
    if (text === null) return
    const t = text.trim()
    if (!t) onChange('')
    else {
      const v = parseTime(t)
      if (v) onChange(v)
    }
    setText(null)
    onClose?.()
  }

  const wheels = (
    <div ref={pop} className={`tw-pop${sheet ? ' tw-pop--sheet' : ''}`} role="dialog" aria-label={ariaLabel}
      style={sheet || !pos ? undefined : { top: pos.top, left: pos.left }}>
      <div className="tw-head">
        <button type="button" className="tw-link" onClick={() => finish(false)}>Cancel</button>
        <strong>{ariaLabel}</strong>
        <button type="button" className="tw-link tw-link--done" onClick={() => finish(true)}>Done</button>
      </div>
      <div className="tw-wheels">
        <div className="tw-band" aria-hidden />
        <Wheel label="Hour" loop items={HOURS} value={draft.h} onChange={(h) => setDraft((d) => ({ ...d, h }))} />
        <span className="tw-colon">:</span>
        <Wheel label="Minutes" loop items={MINUTES} value={draft.m} onChange={(m) => setDraft((d) => ({ ...d, m }))} />
        <Wheel label="AM or PM" items={HALVES} value={draft.ap} onChange={(ap) => setDraft((d) => ({ ...d, ap }))} />
      </div>
      {value ? <button type="button" className="tw-clear" onClick={() => { onChange(''); setOpen(false); onClose?.() }}>Clear time</button> : null}
    </div>
  )

  return (
    <div ref={box} className={`tw${chip ? ' tw--chip' : ''}`} style={style}>
      {chip ? (
        <button type="button" className="tw-chip" aria-label={`Change ${ariaLabel}`} title="Change the time" aria-expanded={open}
          onClick={() => (open ? finish(true) : openWheels())}>{show(value) || placeholder}</button>
      ) : pickOnly ? (
        <button type="button" className="input tw-box tw-box--pick" aria-label={`Choose ${ariaLabel}`} aria-expanded={open}
          onClick={() => (open ? finish(true) : openWheels())}>
          <span className={value ? 'tw-text' : 'tw-text tw-text--empty'}>{show(value) || placeholder}</span>
          <span className="tw-open" aria-hidden><Clock size={16} /></span>
        </button>
      ) : (
      <div className="input tw-box">
        <input className="tw-text" aria-label={ariaLabel} placeholder={placeholder} inputMode="text" autoComplete="off"
          value={text ?? show(value)}
          onChange={(e) => setText(e.target.value)}
          onBlur={takeTyped}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); (e.target as HTMLInputElement).blur() } }} />
        <button type="button" className="tw-open" aria-label={`Choose ${ariaLabel}`} title="Choose the time" aria-expanded={open}
          onClick={() => (open ? finish(true) : openWheels())}><Clock size={16} /></button>
      </div>
      )}
      {/* Kept for the form's own check: a required time cannot be left empty */}
      {required ? <input className="tw-req" tabIndex={-1} aria-hidden required value={value} onChange={() => undefined} /> : null}
      {open ? createPortal(
        <>
          {sheet ? <div className="tw-backdrop" onMouseDown={(e) => { e.stopPropagation(); finish(true) }} /> : null}
          {wheels}
        </>,
        document.body,
      ) : null}
    </div>
  )
}
