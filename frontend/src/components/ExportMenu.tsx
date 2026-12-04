import { useRef, useState, type MouseEvent } from 'react'
import { createPortal } from 'react-dom'
import { Download, FileSpreadsheet, FileText, FileDown, X } from 'lucide-react'
import { keepInside, usePopup } from '../lib/usePopup'
import { downloadTable, type ExportFormat } from '../lib/exportFiles'
import type { RowSelection } from '../lib/useRowSelection'

export interface ExportColumn<T> {
  label: string
  value: (row: T) => unknown
}

interface Props<T> {
  /** Heading in the Word file and the Excel sheet name */
  title: string
  filename: string
  columns: Array<ExportColumn<T>>
  /** The rows the list shows now (after its search and filters) */
  rows: T[]
  rowKey: (row: T) => string
  /** Ticked rows: when some are ticked only those are exported */
  selection?: RowSelection
  /** A list loaded one page at a time from the server: loads every row for "all" */
  fetchAll?: () => Promise<T[]>
  className?: string
}

const text = (v: unknown): string => {
  if (v === null || v === undefined || v === false) return ''
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : ''
  return String(v).trim()
}

/** Export button: Excel / Word / CSV of the ticked rows, or of all rows when none is ticked. */
export function ExportMenu<T>({ title, filename, columns, rows, rowKey, selection, fetchAll, className }: Props<T>) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const box = useRef<HTMLButtonElement>(null)
  const pop = useRef<HTMLDivElement>(null)
  const pos = usePopup(open, () => setOpen(false), box, pop, 250)

  const ticked = selection?.selected.size ?? 0
  const scope = ticked ? `${ticked} ticked ${ticked === 1 ? 'row' : 'rows'}` : fetchAll ? 'All rows (every page)' : `All ${rows.length} ${rows.length === 1 ? 'row' : 'rows'}`

  const run = async (format: ExportFormat) => {
    setOpen(false)
    setBusy(true)
    try {
      let list = rows
      if (ticked && selection) list = rows.filter((r) => selection.selected.has(rowKey(r)))
      else if (fetchAll) list = await fetchAll()
      if (list.length === 0) { window.alert('There is nothing to export.'); return }
      downloadTable(format, {
        title,
        filename,
        headers: columns.map((c) => c.label),
        rows: list.map((r) => columns.map((c) => text(c.value(r)))),
      })
      selection?.stop()
    } catch (e) {
      window.alert(e instanceof Error ? e.message : 'Could not export')
    } finally {
      setBusy(false)
    }
  }

  const item = (format: ExportFormat, icon: React.ReactNode, label: string, hint: string) => (
    <li role="menuitem" onClick={(e: MouseEvent) => { e.stopPropagation(); void run(format) }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: 9 }}>{icon}<span>{label}<br /><small style={{ color: '#64748b' }}>{hint}</small></span></span>
    </li>
  )

  return (
    <>
      <button ref={box} className={className ?? 'btn btn-outline btn-sm'} type="button" disabled={busy}
        onClick={(e) => { e.stopPropagation(); selection?.start(); setOpen((o) => !o) }} aria-haspopup="menu" aria-expanded={open}
        title={ticked ? `Export the ${ticked} ticked rows` : 'Export all rows (tick rows to export only those)'}>
        <Download size={14} /> {busy ? 'Exporting…' : ticked ? `Export (${ticked})` : 'Export'}
      </button>
      {selection?.on && !open ? (
        <button type="button" className="icon-button" title="Hide the tick boxes" aria-label="Hide the tick boxes" onClick={(e) => { e.stopPropagation(); selection.stop() }}><X size={15} /></button>
      ) : null}
      {open && pos ? createPortal(
        <div ref={pop} className="dd-pop" style={pos} {...keepInside}>
          <ul role="menu" aria-label="Export">
            <li className="dd-group" role="presentation">{scope}</li>
            {item('xlsx', <FileSpreadsheet size={16} color="#15803d" />, 'Excel (.xlsx)', 'Sheet with filters')}
            {item('docx', <FileText size={16} color="#1d4ed8" />, 'Word (.docx)', 'Table, ready to print')}
            {item('csv', <FileDown size={16} color="#64748b" />, 'CSV', 'Plain text, any program')}
          </ul>
          {selection ? (
            <div className="dd-foot" style={{ color: '#64748b' }}>
              {ticked ? <button type="button" className="link-button" onClick={selection.clear}>Clear ticks (export all)</button> : 'Or tick rows in the list, then Export again, to export only those.'}
              {' · '}<button type="button" className="link-button" onClick={() => { selection.stop(); setOpen(false) }}>Hide tick boxes</button>
            </div>
          ) : null}
        </div>,
        document.body,
      ) : null}
    </>
  )
}

/** Tick box for the header row: all shown rows */
export function SelectAllBox({ selection, label = 'Tick all rows' }: { selection: RowSelection; label?: string }) {
  if (!selection.on) return null
  return (
    <input type="checkbox" className="row-tick" aria-label={label} title={label}
      checked={selection.allTicked}
      ref={(el) => { if (el) el.indeterminate = selection.someTicked }}
      onChange={selection.toggleAll} onClick={(e) => e.stopPropagation()} />
  )
}

/** Tick box for one row */
export function RowBox({ selection, rowKey, label = 'Tick this row' }: { selection: RowSelection; rowKey: string; label?: string }) {
  if (!selection.on) return null
  return (
    <input type="checkbox" className="row-tick" aria-label={label}
      checked={selection.isTicked(rowKey)}
      onChange={() => selection.toggle(rowKey)} onClick={(e) => e.stopPropagation()} />
  )
}
