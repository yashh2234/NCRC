/**
 * Drag to reorder the photo cards of the PMC forms (DPR, Site Visit, Weekly), with a mouse or a finger: the card is
 * picked up by its grip (pointer events, so it works on a phone too), the card under the pointer is marked, and on
 * release the photo (with what is written under it) moves to that place. Near the top / bottom of the screen the page
 * scrolls while dragging.
 */
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'

export function usePhotoDrag(onMove: (from: number, to: number) => void, disabled = false) {
  const [from, setFrom] = useState<number | null>(null)
  const [over, setOver] = useState<number | null>(null)
  const state = useRef<{ from: number; over: number | null; y: number } | null>(null)
  const move = useRef(onMove)
  useEffect(() => { move.current = onMove })

  useEffect(() => {
    if (from === null) return
    const at = (x: number, y: number) => {
      const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-photo-i]')
      return el ? Number(el.dataset.photoI) : null
    }
    const onPointerMove = (e: PointerEvent) => {
      if (!state.current) return
      state.current.y = e.clientY
      const i = at(e.clientX, e.clientY)
      state.current.over = i
      setOver(i)
    }
    const end = (drop: boolean) => {
      const s = state.current
      state.current = null
      setFrom(null)
      setOver(null)
      if (drop && s && s.over !== null && s.over !== s.from) move.current(s.from, s.over)
    }
    const onUp = () => end(true)
    const onCancel = () => end(false)
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') end(false) }
    // The page scrolls when the pointer is held near the top or the bottom
    const timer = window.setInterval(() => {
      const y = state.current?.y
      if (y === undefined) return
      const edge = 70
      if (y < edge) window.scrollBy(0, -Math.ceil((edge - y) / 4))
      else if (y > window.innerHeight - edge) window.scrollBy(0, Math.ceil((y - (window.innerHeight - edge)) / 4))
    }, 16)
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onCancel)
    window.addEventListener('keydown', onKey)
    document.body.style.userSelect = 'none'
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onCancel)
      window.removeEventListener('keydown', onKey)
      document.body.style.userSelect = ''
    }
  }, [from])

  /** Spread on the photo card */
  const card = (i: number): { 'data-photo-i': number; style: CSSProperties } => ({
    'data-photo-i': i,
    style: {
      opacity: from === i ? 0.45 : 1,
      outline: over === i && from !== null && from !== i ? '2px dashed #2563eb' : undefined,
      outlineOffset: 2,
      transition: 'opacity .12s',
    },
  })

  /** Spread on the grip (the handle the card is dragged by) */
  const grip = (i: number) => ({
    title: 'Drag to move this photo',
    'aria-label': `Drag photo ${i + 1} to move it`,
    style: { touchAction: 'none', cursor: disabled ? 'default' : from === i ? 'grabbing' : 'grab', display: 'inline-flex', padding: 6, margin: -6, borderRadius: 6, color: disabled ? '#cbd5e1' : '#64748b' } as CSSProperties,
    onPointerDown: (e: ReactPointerEvent) => {
      if (disabled || e.button > 0) return
      e.preventDefault()
      state.current = { from: i, over: i, y: e.clientY }
      setFrom(i)
      setOver(i)
    },
  })

  return { card, grip, dragging: from !== null }
}

/** The list with the item at `from` moved to `to` */
export function moved<T>(list: T[], from: number, to: number): T[] {
  const next = [...list]
  const [x] = next.splice(from, 1)
  next.splice(to, 0, x)
  return next
}
