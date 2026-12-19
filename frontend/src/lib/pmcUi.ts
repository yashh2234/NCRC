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

/** The look of the lists (components/PmcLines) and small boxes of the Weekly and Site Visit forms */
export const LINES_CSS = `
.pmc-wtbl{width:100%;border-collapse:collapse;min-width:640px}
.pmc-wtbl th{background:#f8fafc;color:#475569;font-size:.72rem;font-weight:600;text-transform:uppercase;letter-spacing:.03em;padding:6px;border:1px solid #e2e8f0;text-align:center}
.pmc-wtbl td{border:1px solid #e2e8f0;padding:4px;vertical-align:middle}
.pmc-wtbl td.n,.pmc-wtbl td.c{text-align:center;color:#475569}
.pmc-wtbl .input{width:100%;min-width:0;padding:5px 7px;font-size:.86rem}
.pmc-wtbl textarea.input{resize:vertical;font-family:inherit}
.pmc-wtbl .pmc-seg{display:flex;width:100%;min-width:max-content;height:38px;border-radius:6px}
.pmc-wtbl .pmc-seg button{flex:1 1 auto;display:flex;align-items:center;justify-content:center;height:100%;padding:0 12px;font-size:.82rem}
.pmc-wtbl .pmc-seg button:first-child{border-left:0}
.pmc-wgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}
.pmc-mark{width:34px;height:30px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;font-weight:700;cursor:pointer;color:#94a3b8}
.pmc-mark--P{background:#dcfce7;border-color:#86efac;color:#166534}
.pmc-mark--A{background:#fee2e2;border-color:#fca5a5;color:#991b1b}
.pmc-mark--L{background:#fef3c7;border-color:#fcd34d;color:#92400e}
.pmc-mark--V{background:#e0e7ff;border-color:#a5b4fc;color:#3730a3}
.pmc-qc{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(340px,100%),1fr));gap:8px 24px}
.pmc-qc__row{display:grid;grid-template-columns:1fr 90px 90px;gap:8px;align-items:center;font-size:.88rem}
.pmc-wtop{display:flex;gap:16px;flex-wrap:wrap;align-items:flex-end}
.pmc-pct{display:flex;gap:6px}
.pmc-pct .input{width:90px}
/* Phones (iOS / Android): every line of a list is a card, its boxes labelled, two to a row */
@media (max-width:768px){
  .pmc-wtbl--cards{min-width:0;border:0}
  .pmc-wtbl--cards thead{display:none}
  .pmc-wtbl--cards,.pmc-wtbl--cards tbody{display:block;width:100%}
  .pmc-wtbl--cards tr{position:relative;display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:12px;margin-bottom:10px;border:1px solid #e2e8f0;border-radius:14px;background:#f8fafc}
  .pmc-wtbl--cards td{display:block;border:0;padding:0;min-width:0;text-align:left!important}
  .pmc-wtbl--cards td[data-label]::before{content:attr(data-label);display:block;margin-bottom:4px;font-size:.72rem;font-weight:600;color:#64748b;text-transform:uppercase;letter-spacing:.03em}
  .pmc-wtbl--cards td.wide,.pmc-wtbl--cards td.n{grid-column:1/-1}
  .pmc-wtbl--cards td.n{font-size:0;padding-right:40px}
  .pmc-wtbl--cards td.n::after{content:"Line " attr(data-no);font-size:.86rem;font-weight:700;color:#0b2a63}
  .pmc-wtbl--cards td.day{font-size:.95rem;color:#0b2a63;padding-right:40px}
  .pmc-wtbl--cards td.x{position:absolute;top:6px;right:6px}
  .pmc-wtbl--cards td.x:empty{display:none}
  .pmc-wtbl--cards .pmc-seg{display:flex;width:100%;min-width:0;height:44px;border-radius:10px}
  .pmc-wtbl--cards .pmc-seg button{flex:1;min-height:44px;padding:0 6px;font-size:.82rem}
  .pmc-wtbl--cards textarea.input{min-height:72px}
  .pmc-wtbl--team tr{grid-template-columns:repeat(7,minmax(0,1fr));gap:8px 4px}
  .pmc-wtbl--team td.c[data-label]::before{text-align:center}
  .pmc-wtbl--team td.c{text-align:center!important}
  .pmc-wtbl--team .pmc-mark{width:100%;height:40px}
  .pmc-wtbl--team td.pres{display:flex;gap:8px;align-items:center}
  .pmc-wtbl--team td.pres::before{margin:0}
  .pmc-wtbl--man tr{grid-template-columns:repeat(3,minmax(0,1fr))}
  .pmc-wtbl .input,.pmc-ed .pmc-wtop .input,.pmc-ed .pmc-wgrid .input,.pmc-ed .pmc-qc .input{font-size:16px}
  .pmc-wtop>label,.pmc-wtop>.btn{flex:1 1 140px;width:auto!important}
  .pmc-wtop>.btn{min-height:44px}
  .pmc-wtop>div{flex:1 1 100%;min-width:0}
  .pmc-pct .input{flex:1;width:auto}
  .pmc-wtop .pmc-seg{display:flex;width:100%}
  .pmc-wtop .pmc-seg button{flex:1;min-height:44px}
  .pmc-qc__row{grid-template-columns:1fr 74px 74px;padding:8px 0;border-bottom:1px solid #f1f5f9}
}
`
