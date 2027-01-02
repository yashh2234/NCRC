import { useEffect, useRef } from 'react'

/** Esc closes a hand-made popup (the shared Modal already does this itself). */
export function useEscapeClose(open: boolean, close: () => void) {
  const closeRef = useRef(close)
  useEffect(() => { closeRef.current = close })
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeRef.current() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])
}

/**
 * Props for the dark area of a view-only popup: a click on it closes the popup, but only when
 * the press also started there, so selecting text and letting go outside the box keeps it open.
 * Form popups don't use this: they close only with ✕, Cancel or Esc.
 */
export function useOutsideClose(close: () => void) {
  const pressedOutside = useRef(false)
  return {
    onMouseDown: (e: React.MouseEvent) => { pressedOutside.current = e.target === e.currentTarget },
    onClick: (e: React.MouseEvent) => {
      e.stopPropagation()
      if (pressedOutside.current && e.target === e.currentTarget) close()
      pressedOutside.current = false
    },
  }
}
