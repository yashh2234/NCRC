/**
 * The report weeks / PMC months of a project as a row of tiles at the top of the Weekly and Monthly lists: "Week 3 ·
 * 15 – 21 Dec", newest first, each with its report's status (or "No report"). A tile opens its report, or starts one.
 */
import { STATUS_LABEL, type ReportStatus } from '../lib/pmc'


export interface PeriodTile {
  key: string
  title: string
  dates: string
  /** The report of the period, or null */
  status: ReportStatus | null
  /** The period that has today */
  current?: boolean
}

const CSS = `
.pmc-strip{display:flex;gap:8px;overflow-x:auto;padding:2px 2px 8px;margin:0 0 12px;scrollbar-width:thin}
.pmc-strip button{flex:0 0 auto;display:grid;gap:3px;min-width:128px;padding:9px 12px;border:1px solid #e2e8f0;border-radius:10px;background:#fff;text-align:left;font:inherit;cursor:pointer}
.pmc-strip button:hover{border-color:#94a3b8;background:#f8fafc}
.pmc-strip button.now{border-color:#0b2a63;box-shadow:inset 0 0 0 1px #0b2a63}
.pmc-strip b{font-size:.86rem;color:#0b2a63}
.pmc-strip small{font-size:.76rem;color:#475569;white-space:nowrap}
.pmc-strip i{justify-self:start;font-style:normal;font-size:.7rem;font-weight:600;padding:1px 7px;border-radius:999px}
.pmc-strip i.none{color:#64748b;background:#f1f5f9}
@media (max-width:768px){.pmc-strip{margin:0 -14px 12px;padding:2px 14px 8px}.pmc-strip button{min-width:118px;min-height:64px}}
`

export function PeriodStrip({ tiles, label, disabled, onPick }: { tiles: PeriodTile[]; label: string; disabled?: boolean; onPick: (key: string) => void }) {
  if (!tiles.length) return null
  return (
    <>
      <style>{CSS}</style>
      <div className="pmc-strip" role="list" aria-label={label}>
        {tiles.map((t) => {
          const s = t.status ? STATUS_LABEL[t.status] ?? STATUS_LABEL.draft : null
          return (
            <button key={t.key} type="button" role="listitem" className={t.current ? 'now' : undefined} disabled={disabled} onClick={() => onPick(t.key)}
              title={t.status ? 'Open the report' : 'Start the report'}>
              <b>{t.title}</b>
              <small>{t.dates}</small>
              {s ? <i style={{ color: s.color, background: s.background }}>{s.label}</i> : <i className="none">No report</i>}
            </button>
          )
        })}
      </div>
    </>
  )
}
