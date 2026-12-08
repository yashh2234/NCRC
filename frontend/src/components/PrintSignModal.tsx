import { useState, type ReactNode } from 'react'
import { Modal } from './Modal'

/**
 * Lab report Print asks first: with sign (the NCS seal and signature stamped over the signatory lines) or without.
 * The print opens straight from the button click, so pop-up blockers let its tab open.
 */
export function usePrintSign(): [(print: (sign: boolean) => void) => void, ReactNode] {
  const [job, setJob] = useState<((sign: boolean) => void) | null>(null)
  const ask = (print: (sign: boolean) => void) => setJob(() => print)
  const pick = (sign: boolean) => {
    const print = job
    setJob(null)
    print?.(sign)
  }
  const modal = job ? (
    <Modal title="Print report" size="sm" onClose={() => setJob(null)} footer={(
      <>
        <button type="button" className="btn btn-outline" onClick={() => pick(false)}>Print without sign</button>
        <button type="button" className="btn btn-primary" onClick={() => pick(true)}>Print with sign</button>
      </>
    )}>
      <p style={{ margin: 0 }}>Print with the NCS LLP seal and signature over the signatory lines, or without?</p>
    </Modal>
  ) : null
  return [ask, modal]
}
