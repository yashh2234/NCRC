import { useCallback, useMemo, useState } from 'react'

/**
 * Ticked rows of a list (for export): one, several, or all.
 * `keys` are the rows the list can tick now (after its filters); ticks on rows no longer shown are dropped.
 */
/** `always`: the tick boxes are shown all the time (when ticks also choose what to print) */
export function useRowSelection(keys: string[], always = false) {
  const [ticked, setTicked] = useState<Set<string>>(() => new Set())
  // The tick boxes show only after Export is clicked
  const [opened, setOn] = useState(false)
  const on = always || opened

  const shown = useMemo(() => new Set(keys), [keys])
  const selected = useMemo(() => new Set([...ticked].filter((k) => shown.has(k))), [ticked, shown])

  const toggle = useCallback((key: string) => {
    setTicked((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }, [])

  const allTicked = keys.length > 0 && selected.size === keys.length
  const someTicked = selected.size > 0 && !allTicked

  const toggleAll = useCallback(() => {
    setTicked(allTicked ? new Set() : new Set(keys))
  }, [allTicked, keys])

  const clear = useCallback(() => setTicked(new Set()), [])
  const start = useCallback(() => setOn(true), [])
  const stop = useCallback(() => { setOn(false); setTicked(new Set()) }, [])

  return { selected, toggle, toggleAll, allTicked, someTicked, clear, on, start, stop, isTicked: (key: string) => selected.has(key) }
}

export type RowSelection = ReturnType<typeof useRowSelection>
