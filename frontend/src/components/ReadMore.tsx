import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Modal } from './Modal'

/**
 * Long text in a table cell: at most 2 lines, then a blue "Read more" that opens the whole text in a
 * pop-up (closes with ✕, Esc or a click outside the box). The link shows only when the text is cut.
 * The pop-up is put on the page body, so a click in it never counts as a click on the table row.
 */
export function ReadMore({ text, title = 'Details', children }: { text: string | null | undefined; title?: ReactNode; children?: ReactNode }) {
  const full = (text ?? '').trim()
  const box = useRef<HTMLSpanElement>(null)
  const [cut, setCut] = useState(false)
  const [open, setOpen] = useState(false)

  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const check = () => setCut(el.scrollHeight > el.clientHeight + 1)
    check()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(check)
    ro.observe(el)
    return () => ro.disconnect()
  }, [full])

  if (!full && !children) return <>-</>
  return (
    <span className="read-more">
      <span ref={box} className="read-more__text">{children ?? full}</span>
      {cut ? (
        <button type="button" className="read-more__btn" onClick={(e) => { e.stopPropagation(); setOpen(true) }}>Read more</button>
      ) : null}
      {open ? createPortal(
        <div onClick={(e) => e.stopPropagation()}>
          <Modal title={title} onClose={() => setOpen(false)} size="sm" closeOnOutside>
            <p className="read-more__full">{full}</p>
          </Modal>
        </div>,
        document.body,
      ) : null}
    </span>
  )
}
