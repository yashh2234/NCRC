/** Styles and helpers shared by the PMC Daily and Weekly report screens */
import { useEffect, useRef } from 'react'
import type { PmcIndex, PmcProject } from './pmc'
import { useMobileLayout } from '../mobile/useMobile'

export const page: React.CSSProperties = { width: '100%', margin: '0 auto', padding: '0 24px', boxSizing: 'border-box' }
export const card: React.CSSProperties = { background: '#fff', border: '1px solid rgba(0,0,0,0.09)', borderRadius: 8, padding: 18, marginBottom: 16 }
export const head: React.CSSProperties = { margin: '0 0 14px', fontSize: '0.98rem', color: '#0b2a63' }
export const hint: React.CSSProperties = { fontWeight: 400, fontSize: '0.8rem', color: '#64748b', marginLeft: 6 }
export const cell: React.CSSProperties = { width: '100%', minWidth: 0, padding: '5px 7px', fontSize: '0.88rem' }
export const grid = (min: number): React.CSSProperties => ({ display: 'grid', gridTemplateColumns: `repeat(auto-fit, minmax(${min}px, 1fr))`, gap: 8 })
/** "+ Another …" under a list: centred */
export const addLine: React.CSSProperties = { display: 'flex', width: 'fit-content', margin: '12px auto 0', border: '1px dashed #cbd5e1', borderRadius: 8, padding: '7px 16px', background: '#f8fafc' }
/** Coloured boxes for the DPR's buttons */
export const box = (color: string, background: string, border: string): React.CSSProperties => ({ color, background, border: `1px solid ${border}`, borderRadius: 8, fontWeight: 600 })
export const tone = {
  print: box('#3730a3', '#eef2ff', '#c7d2fe'),
  send: box('#c2410c', '#fff7ed', '#fdba74'),
  back: box('#b91c1c', '#fef2f2', '#fecaca'),
}
export const label: React.CSSProperties = { display: 'block', fontSize: '0.78rem', color: '#475569', marginBottom: 3 }
/** A short explanation under the boxes of a form section */
export const note: React.CSSProperties = { margin: 0, fontSize: '0.76rem', color: '#64748b' }

/**
 * Phone: Back (the bar's arrow, the phone's own key or swipe) closes the open form and shows the list, instead of leaving PMC.
 * Returns the function for the form's own Back button. `leave` says no when the user wants to stay.
 */
export function useFormBack(leave: () => boolean, close: () => void): () => void {
  const [phone] = useMobileLayout()
  const latest = useRef({ leave, close })
  useEffect(() => { latest.current = { leave, close } })
  useEffect(() => {
    if (!phone) return
    const push = () => window.history.pushState({ mobileScreen: 'pmc_form' }, '')
    if (window.history.state?.mobileScreen !== 'pmc_form') push()
    const onPop = () => {
      if (latest.current.leave()) latest.current.close()
      else push()
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [phone])
  return () => {
    if (window.history.state?.mobileScreen === 'pmc_form') window.history.back()
    else if (leave()) close()
  }
}

export const canCheck = (me: PmcIndex['me'], project: PmcProject) => me.is_admin || (project.checker_ids ?? []).includes(me.id)
/** Who checks the DPRs, for the screen */
export const checkersOf = (project: PmcProject) => (project.checkers?.length ? project.checkers : [project.project_manager].filter(Boolean)).join(', ')
