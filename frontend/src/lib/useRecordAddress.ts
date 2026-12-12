import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from './api'
import { onRecordFromHistory, recordFromAddress, showRecordInAddress } from './backNav'

/**
 * The record opened in a page, kept in the address (/reports/NCS-LAB-2026-109211): set it when a record opens, null
 * when it closes. Back / Forward and a link change it, so the page opens or closes the record to match.
 */
export function useRecordAddress(page: string): [string | null, (record: string | null, replace?: boolean) => void] {
  const [record, setRecord] = useState<string | null>(() => recordFromAddress(page))
  // The record's address was added here (not opened from a link): closing it goes Back, so the list keeps one entry
  const pushed = useRef(false)
  useEffect(() => onRecordFromHistory(page, (r) => { pushed.current = false; setRecord(r) }), [page])
  const set = useCallback((next: string | null, replace = false) => {
    setRecord(next)
    if (next === null && pushed.current && recordFromAddress(page) !== null) {
      pushed.current = false
      window.history.back()
      return
    }
    pushed.current = next !== null && !replace && recordFromAddress(page) !== next
    showRecordInAddress(page, next, replace)
  }, [page])
  return [record, set]
}

type LocateKind = Parameters<typeof api.locate>[0]
export type Located = Awaited<ReturnType<typeof api.locate>>['data']

/**
 * A page whose records open by their number in the address. `onOpen` opens the record the address names (a fresh
 * load, a link, Forward), `onClose` closes it (Back). Returns `show`: call it with the number when the page opens a
 * record itself, and with null when it closes it. `replace`: the address changes without a history entry of its own
 * (a record shown in a pop-up, which Back already closes).
 */
export function useAddressedRecord(page: string, kind: LocateKind, onOpen: (found: Located, slug: string) => void, onClose: () => void) {
  const [record, set] = useRecordAddress(page)
  const shown = useRef<string | null>(null)
  const open = useRef(onOpen)
  const close = useRef(onClose)
  useEffect(() => { open.current = onOpen; close.current = onClose })

  useEffect(() => {
    if (record === shown.current) return
    if (!record) { shown.current = null; close.current(); return }
    let gone = false
    api.locate(kind, record)
      .then((r) => { if (!gone) { shown.current = record; open.current(r.data, record) } })
      .catch(() => { if (!gone) set(null, true) })
    return () => { gone = true }
  }, [record, kind, set])

  return useCallback((slug: string | null, replace = false) => {
    const next = slug ? slugOf(slug) || null : null
    shown.current = next
    set(next, replace)
  }, [set])
}

/** A number as it reads in the address: NAMO/MC/2026/03755 → NAMO-MC-2026-03755 */
export const slugOf = (v: string | number | null | undefined) => String(v ?? '').trim().replace(/[/\\\s]+/g, '-').replace(/[?#%]+/g, '')
