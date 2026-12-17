import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { History } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { readDraft, removeDraft, draftStorageKey, writeDraft, type StoredDraft } from '../lib/formDraft'

/**
 * Auto-saved drafts for every form (new entries and changes).
 *
 * What is typed is kept on this device while typing (and when the app is closed, the tab is closed or Back is
 * pressed). Opening the same form again shows "Unsaved work … Restore / Discard". Saving the form clears it.
 * Kept per user and per form (`key`, e.g. "task:new" or "pmc-dpr:12"), for 14 days. Attached files are not kept.
 *
 *   const draft = useFormDraft('task:new', form, setForm)
 *   …{draft.banner}…            (at the top of the form)
 *   …saved → draft.clear()      (the form may stay open: what was saved is the new starting point)
 *
 * `key` null / false: off (the form is closed, or the record is still loading). The form's value when the key is
 * first given is its starting point: a draft is kept only when the value differs from it.
 */

const when = (at: number) => {
  const d = new Date(at)
  const today = new Date().toDateString() === d.toDateString()
  const time = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
  return today ? `today ${time}` : `${d.toLocaleDateString('en-GB').replace(/\//g, '-')} ${time}`
}

const toJson = (v: unknown) => {
  try { return JSON.stringify(v) ?? '' } catch { return '' }
}

/** A draft left from before that differs from how the form opens */
function leftOver<T>(name: string, current: string): StoredDraft<T> | null {
  const s = readDraft<T>(name)
  return s && toJson(s.v) !== current ? s : null
}

export interface FormDraft {
  /** "Unsaved work … Restore / Discard", or null */
  banner: ReactNode
  /** The form was saved: the draft is removed; what was saved is the new starting point */
  clear: () => void
}

interface Start<T> { name: string | null; base: string; pending: StoredDraft<T> | null; rebase: boolean }

export function useFormDraft<T>(key: string | null | false | undefined, value: T, apply: (v: T) => void,
  options: { files?: boolean; /** false: nothing typed yet (e.g. only filled in by itself), no draft */ dirty?: boolean } = {}): FormDraft {
  const { user } = useAuth()
  const name = key && user ? draftStorageKey(user.id, key) : null
  const current = toJson(value)

  // The form opened (or finished loading): its starting value and any draft left from before
  const [start, setStart] = useState<Start<T>>({ name: null, base: '', pending: null, rebase: false })
  let s = start
  if (s.name !== name) s = { name, base: current, pending: name ? leftOver<T>(name, current) : null, rebase: false }
  // Just saved: the saved value is the new starting point
  if (s.rebase) s = { ...s, base: current, rebase: false }
  // Typing over an old draft that was not restored replaces it
  if (s.pending && current !== s.base) s = { ...s, pending: null }
  if (s !== start) setStart(s)

  // What the timers and the closing of the form see (kept from the last render while the form was open)
  const latest = useRef({ name: null as string | null, json: '', base: '', dirty: undefined as boolean | undefined })
  const wrote = useRef(false)
  const saved = useRef(false)
  useLayoutEffect(() => {
    if (name) latest.current = { name, json: current, base: s.base, dirty: options.dirty }
  })

  const flush = useCallback(() => {
    const { name: n, json, base, dirty } = latest.current
    if (!n || saved.current || !json || dirty === false) return
    if (json === base) {
      // Changed back to how it was: no draft (one left from before stays until Restore / Discard)
      if (wrote.current) { removeDraft(n); wrote.current = false }
      return
    }
    writeDraft(n, json)
    wrote.current = true
  }, [])

  // A new form: nothing written for it yet
  useEffect(() => { wrote.current = false; saved.current = false }, [name])

  // Kept a moment after typing stops
  useEffect(() => {
    if (!name) return
    if (current !== s.base) saved.current = false
    const t = window.setTimeout(flush, 600)
    return () => window.clearTimeout(t)
  }, [current, name, flush, s.base])

  // The app / tab is closed or hidden, or the form is closed (Back, ✕): kept at once
  useEffect(() => {
    if (!name) return
    const hide = () => { if (document.visibilityState === 'hidden') flush() }
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', hide)
    return () => {
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', hide)
      flush()
    }
  }, [name, flush])

  const clear = () => {
    saved.current = true
    wrote.current = false
    if (latest.current.name) removeDraft(latest.current.name)
    setStart((x) => ({ ...x, pending: null, rebase: true }))
  }

  const restore = () => {
    if (!s.pending) return
    apply(s.pending.v)
    setStart((x) => ({ ...x, pending: null }))
  }
  const discard = () => {
    if (name) removeDraft(name)
    wrote.current = false
    setStart((x) => ({ ...x, pending: null }))
  }

  const banner = s.pending ? (
    <div className="form-draft" role="status">
      <History size={16} aria-hidden />
      <span>Unsaved work from {when(s.pending.at)}{options.files ? ' (attached files are not kept)' : ''}.</span>
      <button type="button" className="btn btn-sm btn-primary" onClick={restore}>Restore</button>
      <button type="button" className="btn btn-sm btn-outline" onClick={discard}>Discard</button>
    </div>
  ) : null

  return { banner, clear }
}
