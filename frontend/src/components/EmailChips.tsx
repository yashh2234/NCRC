import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { request } from '../lib/api'

/**
 * Email addresses as chips: type an address and press Enter, comma or space (or leave the box) and it becomes a
 * chip; Backspace in an empty box takes the last one off. Suggests people from the address book (the team,
 * clients, vendors, enquiries and whom you mailed before). The value stays a plain "a@x.com, B <b@y.com>" text,
 * so the forms and the server read it as before.
 */
export interface BookEntry { email: string; name: string; kind: string }

let book: Promise<BookEntry[]> | null = null
function loadBook(): Promise<BookEntry[]> {
  book ??= request<{ data: BookEntry[] }>('/address-book').then((r) => r.data).catch(() => { book = null; return [] })
  return book
}

const EMAIL = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/

/** Splits an address list on , and ; outside "quotes" and <brackets> */
function splitAddresses(text: string): string[] {
  const out: string[] = []
  let cur = ''
  let quote = false
  let angle = false
  for (const ch of text) {
    if (ch === '"') quote = !quote
    if (!quote && ch === '<') angle = true
    if (!quote && ch === '>') angle = false
    if (!quote && !angle && (ch === ',' || ch === ';' || ch === '\n')) {
      if (cur.trim()) out.push(cur.trim())
      cur = ''
    } else cur += ch
  }
  if (cur.trim()) out.push(cur.trim())
  return out
}

/** "Name <a@b.c>" → a@b.c; a bare address as it is */
function addressOf(part: string): string {
  const m = /<([^>]+)>\s*$/.exec(part)
  return (m ? m[1] : part).trim()
}

const label = (part: string) => {
  const m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(part)
  return m && m[1] ? m[1] : part
}

const join = (parts: string[]) => parts.join(', ')

/** A typed piece split into addresses; "a@x.com b@y.com" (spaces, no names) gives two */
function pieces(text: string): string[] {
  return splitAddresses(text).flatMap((p) => (p.includes('<') ? [p] : p.split(/\s+/).filter(Boolean)))
}

export function EmailChips({ value, onChange, id, placeholder, autoFocus, required, className, ariaLabel }: {
  value: string
  onChange: (value: string) => void
  id?: string
  placeholder?: string
  autoFocus?: boolean
  required?: boolean
  className?: string
  ariaLabel?: string
}) {
  const parts = useMemo(() => splitAddresses(value), [value])
  const [text, setText] = useState('')
  const [entries, setEntries] = useState<BookEntry[]>([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const listId = useId()

  useEffect(() => {
    let live = true
    void loadBook().then((list) => { if (live) setEntries(list) })
    return () => { live = false }
  }, [])

  const have = useMemo(() => new Set(parts.map((p) => addressOf(p).toLowerCase())), [parts])
  const q = text.trim().toLowerCase()
  const matches = useMemo(() => (q.length < 1 ? [] : entries
    .filter((e) => !have.has(e.email) && (e.email.includes(q) || e.name.toLowerCase().includes(q)))
    .sort((a, b) => Number(!a.email.startsWith(q) && !a.name.toLowerCase().startsWith(q)) - Number(!b.email.startsWith(q) && !b.name.toLowerCase().startsWith(q)))
    .slice(0, 8)), [entries, have, q])

  const addParts = (more: string[]) => {
    const next = [...parts]
    for (const p of more) {
      const a = addressOf(p).toLowerCase()
      if (a && !next.some((x) => addressOf(x).toLowerCase() === a)) next.push(p)
    }
    if (next.length !== parts.length) onChange(join(next))
  }
  const commit = () => {
    if (text.trim()) addParts(pieces(text))
    setText('')
    setOpen(false)
  }
  const pick = (e: BookEntry) => {
    const name = e.name && !/[,;<>"]/.test(e.name) ? e.name : e.name ? `"${e.name.replace(/["<>]/g, '')}"` : ''
    addParts([name ? `${name} <${e.email}>` : e.email])
    setText('')
    setOpen(false)
    input.current?.focus()
  }
  const remove = (i: number) => onChange(join(parts.filter((_, k) => k !== i)))

  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (open && matches.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault()
      setActive((a) => (a + (e.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length)
      return
    }
    if (e.key === 'Enter' || e.key === ',' || e.key === ';' || (e.key === 'Tab' && text.trim())) {
      if (e.key === 'Enter' && !text.trim()) return
      e.preventDefault()
      if (open && matches[active]) pick(matches[active])
      else commit()
      return
    }
    if (e.key === ' ' && EMAIL.test(text.trim())) { e.preventDefault(); commit(); return }
    if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); return }
    if (e.key === 'Backspace' && !text && parts.length) remove(parts.length - 1)
  }

  return (
    <div className={`email-chips${className ? ` ${className}` : ''}`} onClick={() => input.current?.focus()}>
      {parts.map((p, i) => {
        const bad = !EMAIL.test(addressOf(p))
        return (
          <span key={`${p}-${i}`} className={`email-chip${bad ? ' is-bad' : ''}`} title={bad ? `"${addressOf(p)}" is not a valid email address` : addressOf(p)}>
            {label(p)}
            <button type="button" aria-label={`Remove ${addressOf(p)}`} onClick={(e) => { e.stopPropagation(); remove(i) }}><X size={12} /></button>
          </span>
        )
      })}
      <input ref={input} id={id} value={text} autoFocus={autoFocus} autoComplete="off" aria-label={ariaLabel}
        placeholder={parts.length ? '' : placeholder} required={required && !parts.length}
        role="combobox" aria-expanded={open && matches.length > 0} aria-controls={listId}
        onChange={(e) => {
          const v = e.target.value
          // Pasted or typed separators make chips straight away
          if (/[,;\n]/.test(v)) { addParts(pieces(v)); setText(''); setOpen(false); return }
          setText(v); setOpen(true); setActive(0)
        }}
        onPaste={(e) => {
          const pasted = e.clipboardData.getData('text')
          if (/[,;\n\s]/.test(pasted.trim())) { e.preventDefault(); addParts(pieces(text + pasted)); setText('') }
        }}
        onKeyDown={onKey}
        onBlur={commit} />
      {open && matches.length ? (
        <ul className="email-chips__list" id={listId} role="listbox">
          {matches.map((m, i) => (
            <li key={m.email} role="option" aria-selected={i === active} className={i === active ? 'is-active' : ''}
              onMouseDown={(e) => { e.preventDefault(); pick(m) }} onMouseEnter={() => setActive(i)}>
              <strong>{m.name || m.email}</strong>
              <span>{m.name ? m.email : ''}<small>{m.kind}</small></span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
