import { useState } from 'react'
import { ClipboardList, PencilLine, Plus, Printer, X } from 'lucide-react'
import { Modal } from '../components/Modal'
import { Select } from '../components/Select'
import { SITE_SHEETS, emptyFill, openSheetPrint, type SheetFill, type SiteSheet } from '../lib/siteSheets'
import type { Grade } from '../lib/ndt'

/** Reports → Site Data: the sheets filled at site before the report (Rebound Hammer, UPV), printed blank or typed first */
export function SiteDataPage() {
  const [filling, setFilling] = useState<{ sheet: SiteSheet; fill: SheetFill } | null>(null)

  return (
    <section className="docs-formats" aria-label="Site data sheets">
      <div className="docs-formats__head"><ClipboardList size={16} /> Site data sheets <small>filled in at site before the report, on the letterhead</small></div>
      <div className="docs-formats__grid">
        {SITE_SHEETS.map((sheet) => (
          <div key={sheet.key} className="docs-format">
            <div className="docs-format__name"><strong>{sheet.short}</strong><span>{sheet.sub}</span></div>
            <div className="docs-format__btns">
              <button type="button" className="btn btn-outline btn-sm" onClick={() => openSheetPrint(sheet)}><Printer size={14} /> Print blank</button>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setFilling({ sheet, fill: emptyFill(sheet) })}><PencilLine size={14} /> Fill &amp; print</button>
            </div>
          </div>
        ))}
      </div>
      {filling ? <FillSheet sheet={filling.sheet} initial={filling.fill} onClose={() => setFilling(null)} /> : null}
    </section>
  )
}

function FillSheet({ sheet, initial, onClose }: { sheet: SiteSheet; initial: SheetFill; onClose: () => void }) {
  const [fill, setFill] = useState(initial)
  const patch = (p: Partial<SheetFill>) => setFill((f) => ({ ...f, ...p }))
  const setCell = (r: number, c: number, v: string) => setFill((f) => ({ ...f, rows: f.rows.map((row, i) => i === r ? row.map((x, j) => j === c ? v : x) : row) }))
  const hasAuto = sheet.columns.some((c) => c.auto)
  const text = (label: string, key: 'jobNo' | 'location' | 'testedBy' | 'verifiedBy') => (
    <label className="ss-field"><span>{label}</span><input className="input" value={fill[key]} onChange={(e) => patch({ [key]: e.target.value })} /></label>
  )
  const date = (label: string, key: 'siteDate' | 'officeDate') => (
    <label className="ss-field"><span>{label}</span><input className="input" type="date" value={fill[key]} onChange={(e) => patch({ [key]: e.target.value })} /></label>
  )

  return (
    <Modal title={sheet.short} subtitle="Type what you have; empty rows are left out of the print" size="xl" onClose={onClose}
      onSave={() => openSheetPrint(sheet, fill)} saveLabel="Print">
      <div className="ss-grid">
        {text('Lab Job No.', 'jobNo')}
        {date('Site visit date', 'siteDate')}
        {text('Location', 'location')}
        {date('Office report date', 'officeDate')}
        {hasAuto ? (
          <label className="ss-field"><span>Concrete grade (for the grading)</span>
            <Select searchable={false} className="input" value={fill.grade} onChange={(e) => patch({ grade: e.target.value as Grade })}>
              <option value="le25">M25 and below</option>
              <option value="gt25">Above M25</option>
            </Select>
          </label>
        ) : null}
      </div>

      <div className="ss-table-wrap">
        <table className="ss-table">
          <thead><tr><th style={{ width: 44 }}>Sr.</th>{sheet.columns.map((c) => <th key={c.head}>{c.head.replace(/<br>/g, ' ')}</th>)}<th style={{ width: 36 }} /></tr></thead>
          <tbody>
            {fill.rows.map((row, r) => (
              <tr key={r}>
                <td className="ss-sr">{String(r + 1).padStart(2, '0')}.</td>
                {sheet.columns.map((c, i) => (
                  <td key={c.head}>
                    {c.options ? (
                      <Select searchable={false} className="input" value={row[i]} onChange={(e) => setCell(r, i, e.target.value)} aria-label={`${c.head} ${r + 1}`}>
                        <option value="">-</option>
                        {c.options.map((o) => <option key={o}>{o}</option>)}
                      </Select>
                    ) : (
                      <input className="input" value={row[i]} placeholder={c.auto?.(row, fill.grade) || undefined} onChange={(e) => setCell(r, i, e.target.value)} aria-label={`${c.head.replace(/<br>/g, ' ')} ${r + 1}`} />
                    )}
                  </td>
                ))}
                <td>{fill.rows.length > 1 ? <button type="button" className="icon-button" title="Remove row" aria-label={`Remove row ${r + 1}`} onClick={() => patch({ rows: fill.rows.filter((_, i) => i !== r) })}><X size={14} /></button> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" className="ghost-button" style={{ marginTop: 8 }} onClick={() => patch({ rows: [...fill.rows, sheet.columns.map(() => '')] })}><Plus size={14} /> Add row</button>
      {hasAuto ? <p className="ss-hint">Velocity and grading are worked out from the time and distance when left empty (grey). Type over them to change.</p> : null}

      <div className="ss-grid" style={{ marginTop: 14 }}>
        {text('Tested by (name)', 'testedBy')}
        {text('Verified by (name)', 'verifiedBy')}
      </div>
    </Modal>
  )
}
