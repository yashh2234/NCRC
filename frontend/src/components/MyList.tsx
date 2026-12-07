import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowRight, Check, ChevronDown, Clock, GripVertical, Plus, Star, StickyNote, Trash2, X } from 'lucide-react'
import { myListApi, sortItems, type MyListChange, type MyListItem } from '../lib/myList'
import { addDays, fromYmd, time12, todayYmd } from '../lib/meetings'
import { TimeWheel } from './TimeWheel'

const dayLabel = (day: string, today: string) => {
  if (day === today) return 'Today'
  if (day === addDays(today, 1)) return 'Tomorrow'
  if (day === addDays(today, -1)) return 'Yesterday'
  return fromYmd(day).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
}
const short = (day: string) => fromYmd(day).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })

/**
 * My own list for a day, like a planner page: type a line and press Enter, tick it off. An item can have a time, a star
 * and a note, and can be dragged into place. Unticked items move on to the next day by themselves.
 * `compact` (the dashboard) has its own Today / Tomorrow switch; otherwise the day comes from the planner.
 */
export function MyList({ compact = false, day: dayProp, onChanged }: { compact?: boolean; day?: string; onChanged?: () => void }) {
  const [today, setToday] = useState(todayYmd)
  const [ownDay, setOwnDay] = useState(todayYmd)
  const day = dayProp ?? ownDay
  const [items, setItems] = useState<MyListItem[]>([])
  const [loaded, setLoaded] = useState(false)
  const [text, setText] = useState('')
  const [time, setTime] = useState('')
  const [starred, setStarred] = useState(false)
  const [open, setOpen] = useState<number | null>(null)
  const [editing, setEditing] = useState<{ id: number; text: string } | null>(null)
  const [dragId, setDragId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)

  const load = useCallback(() => {
    myListApi.list(day)
      .then((r) => { setItems(r.data); setToday(r.today); setError(''); setLoaded(true) })
      .catch((e: Error) => setError(e.message || 'Could not load your list'))
  }, [day])
  useEffect(() => { load() }, [load])

  const changed = () => onChanged?.()
  const add = async (e: React.FormEvent) => {
    e.preventDefault()
    const line = text.trim()
    if (!line) return
    setText('')
    try {
      const item = await myListApi.add(day, { text: line, time: time || null, starred })
      setItems((list) => sortItems([...list, item]))
      setTime('')
      setStarred(false)
      changed()
    } catch (err) {
      setText(line)
      setError((err as Error).message)
    }
    input.current?.focus()
  }
  const change = async (item: MyListItem, changes: MyListChange) => {
    // At once on screen; the server's answer replaces it
    setItems((list) => sortItems(list.map((i) => (i.id === item.id ? { ...i, ...changes } : i))))
    try {
      const saved = await myListApi.update(item.id, changes)
      setItems((list) => (saved.day !== day ? list.filter((i) => i.id !== item.id) : sortItems(list.map((i) => (i.id === item.id ? saved : i)))))
      if ('done' in changes || 'day' in changes) changed()
    } catch (err) {
      setError((err as Error).message)
      load()
    }
  }
  const remove = (item: MyListItem) => {
    setItems((list) => list.filter((i) => i.id !== item.id))
    myListApi.remove(item.id).then(changed).catch((err: Error) => { setError(err.message); load() })
  }
  const saveEdit = () => {
    if (!editing) return
    const item = items.find((i) => i.id === editing.id)
    const value = editing.text.trim()
    setEditing(null)
    if (item && value && value !== item.text) void change(item, { text: value })
  }
  // Drag and drop: the dragged item goes where it is dropped; the new order is saved
  const drop = (target: MyListItem) => {
    if (dragId === null || dragId === target.id) return setDragId(null)
    const moving = items.find((i) => i.id === dragId)
    setDragId(null)
    if (!moving) return
    const rest = items.filter((i) => i.id !== dragId)
    const at = rest.findIndex((i) => i.id === target.id)
    const next = [...rest.slice(0, at), moving, ...rest.slice(at)]
    setItems(next)
    myListApi.reorder(day, next.map((i) => i.id)).catch((err: Error) => { setError(err.message); load() })
  }

  const done = items.filter((i) => i.done).length
  const percent = items.length ? Math.round((done / items.length) * 100) : 0
  const past = day < today
  const label = dayLabel(day, today)

  return (
    <section className={`ml${compact ? ' ml--compact' : ''}`} aria-label="My list">
      <div className="ml-head">
        <h3>{compact ? 'My day' : label === 'Today' || label === 'Tomorrow' || label === 'Yesterday' ? `${label} · ${fromYmd(day).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}` : fromYmd(day).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</h3>
        {items.length ? <span className="ml-count">{done}/{items.length} done</span> : null}
        {compact ? (
          <div className="ml-days">
            {[today, addDays(today, 1)].map((d) => (
              <button key={d} type="button" className={d === day ? 'is-on' : undefined} onClick={() => setOwnDay(d)}>{dayLabel(d, today)}</button>
            ))}
          </div>
        ) : null}
      </div>
      {items.length ? <div className="ml-bar" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${percent}%` }} /></div> : null}
      {error ? <p className="ml-error">{error}</p> : null}

      <ul className="ml-items">
        {items.map((item) => {
          const draggable = !item.done && !compact
          return (
            <li key={item.id} className={`${item.done ? 'is-done' : ''}${dragId === item.id ? ' is-dragging' : ''}${item.starred ? ' is-starred' : ''}`}
              draggable={draggable} onDragStart={() => setDragId(item.id)} onDragEnd={() => setDragId(null)}
              onDragOver={(e) => { if (dragId !== null && !item.done) e.preventDefault() }} onDrop={() => drop(item)}>
              <div className="ml-row">
                {compact ? null : <span className={`ml-grip${draggable ? '' : ' is-off'}`} title={draggable ? 'Drag to move' : undefined}><GripVertical size={14} /></span>}
                <button type="button" className="ml-tick" onClick={() => void change(item, { done: !item.done })} aria-label={item.done ? 'Not done' : 'Done'} aria-pressed={item.done}>
                  {item.done ? <Check size={13} strokeWidth={3} /> : null}
                </button>
                {item.time ? (item.done
                  ? <span className="ml-time">{time12(item.time)}</span>
                  : <TimeWheel chip value={item.time} onChange={(v) => void change(item, { time: v || null })} ariaLabel="Time" />) : null}
                {editing?.id === item.id ? (
                  <input className="ml-edit" autoFocus value={editing.text} maxLength={500} onChange={(e) => setEditing({ id: item.id, text: e.target.value })}
                    onBlur={saveEdit} onKeyDown={(e) => { if (e.key === 'Enter') saveEdit(); if (e.key === 'Escape') setEditing(null) }} />
                ) : (
                  <span className="ml-text" onDoubleClick={() => setEditing({ id: item.id, text: item.text })} title="Double-click to change">
                    {item.text}
                    {item.note && open !== item.id ? <StickyNote size={12} className="ml-hasnote" aria-label="Has a note" /> : null}
                  </span>
                )}
                {item.fromDay && !item.done ? <small className="ml-from" title="Moved on from that day">from {short(item.fromDay)}</small> : null}
                <button type="button" className={`ml-star${item.starred ? ' is-on' : ''}`} onClick={() => void change(item, { starred: !item.starred })} aria-label={item.starred ? 'Unstar' : 'Star'} aria-pressed={item.starred} title={item.starred ? 'Starred: stays on top' : 'Star: keep on top'}>
                  <Star size={15} fill={item.starred ? 'currentColor' : 'none'} />
                </button>
                <button type="button" className={`ml-more${open === item.id ? ' is-open' : ''}`} onClick={() => setOpen(open === item.id ? null : item.id)} aria-label="Time, note and more" aria-expanded={open === item.id}><ChevronDown size={15} /></button>
              </div>
              {open === item.id ? <ItemDetails item={item} past={past} day={day} onChange={(c) => void change(item, c)} onRemove={() => remove(item)} /> : null}
            </li>
          )
        })}
      </ul>
      {loaded && !items.length ? <p className="ml-empty">{past ? 'Nothing was on this day.' : `Nothing planned for ${label === 'Today' || label === 'Tomorrow' ? label.toLowerCase() : 'this day'} yet.`}</p> : null}

      {past ? null : (
        <form className="ml-add" onSubmit={add}>
          <Plus size={16} />
          <input ref={input} value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder="Add an item and press Enter" aria-label="New item" />
          {compact ? null : (
            <>
              <span className="ml-add__time"><TimeWheel pickOnly value={time} onChange={setTime} ariaLabel="Time (optional)" placeholder="Time" /></span>
              <button type="button" className={`ml-star${starred ? ' is-on' : ''}`} onClick={() => setStarred((v) => !v)} aria-pressed={starred} title="Star it"><Star size={15} fill={starred ? 'currentColor' : 'none'} /></button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={!text.trim()}>Add</button>
            </>
          )}
        </form>
      )}
    </section>
  )
}

/** Opened under an item: its time, a note, move it to the next day, remove it */
function ItemDetails({ item, past, day, onChange, onRemove }: { item: MyListItem; past: boolean; day: string; onChange: (c: MyListChange) => void; onRemove: () => void }) {
  const [note, setNote] = useState(item.note)
  return (
    <div className="ml-details">
      <label className="ml-details__time"><Clock size={14} />
        <TimeWheel pickOnly value={item.time ?? ''} onChange={(v) => onChange({ time: v || null })} ariaLabel="Time" placeholder="No time" />
        {item.time ? <button type="button" className="ml-link" onClick={() => onChange({ time: null })}><X size={12} /> No time</button> : null}
      </label>
      <textarea className="ml-note" rows={2} value={note} maxLength={2000} placeholder="Note: details, a phone number…" onChange={(e) => setNote(e.target.value)}
        onBlur={() => { if (note.trim() !== item.note) onChange({ note: note.trim() }) }} />
      <div className="ml-details__actions">
        {!item.done && !past ? <button type="button" className="ml-link" onClick={() => onChange({ day: addDays(day, 1) })}><ArrowRight size={13} /> Move to next day</button> : null}
        <button type="button" className="ml-link ml-link--danger" onClick={onRemove}><Trash2 size={13} /> Remove</button>
      </div>
    </div>
  )
}
