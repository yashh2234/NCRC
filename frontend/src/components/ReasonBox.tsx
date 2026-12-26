import { useCallback, useRef, useState, type ReactNode } from 'react'
import { Modal } from './Modal'

/** What the reason pop-up says: title, one line on what happens, the box's label and the button */
export interface ReasonAsk {
  title: string
  note?: ReactNode
  label: string
  confirm: string
  /** A red button (unapprove, reject) */
  danger?: boolean
}

/**
 * A small pop-up asking for a reason (Send back, Unapprove), in place of the browser's prompt box. The button stays
 * greyed out until something is written. `ask()` resolves with the reason, or null when closed / cancelled; put `box`
 * in the page.
 */
export function useReasonBox(): [ReactNode, (a: ReasonAsk) => Promise<string | null>] {
  const [open, setOpen] = useState<ReasonAsk | null>(null)
  const [text, setText] = useState('')
  const done = useRef<((v: string | null) => void) | null>(null)

  const ask = useCallback((a: ReasonAsk) => new Promise<string | null>((resolve) => {
    done.current?.(null)
    done.current = resolve
    setText('')
    setOpen(a)
  }), [])
  const finish = (v: string | null) => {
    done.current?.(v)
    done.current = null
    setOpen(null)
  }
  const reason = text.trim()

  const box = open ? (
    <Modal title={open.title} size="sm" onClose={() => finish(null)} saveLabel={open.confirm} saveDisabled={!reason}
      onSubmit={(e) => { e.preventDefault(); if (reason) finish(reason) }}>
      <div className={`reason-box${open.danger ? ' reason-box--danger' : ''}`}>
        {open.note ? <p className="reason-box__note">{open.note}</p> : null}
        <label>
          <span>{open.label}</span>
          <textarea className="input" rows={4} maxLength={1000} autoFocus value={text} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && reason) { e.preventDefault(); finish(reason) } }} />
        </label>
      </div>
    </Modal>
  ) : null

  return [box, ask]
}
