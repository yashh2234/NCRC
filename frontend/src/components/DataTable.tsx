import { useMemo, useState, type ReactNode } from 'react'

import { Search } from 'lucide-react'
import { Pagination } from './Pagination'
import { ReadMore } from './ReadMore'
import { ExportMenu, RowBox, SelectAllBox } from './ExportMenu'
import { cellText } from '../lib/nodeText'
import { useRowSelection, type RowSelection } from '../lib/useRowSelection'

interface DataTableColumn {
  key: string
  label: string
  sortable?: boolean
  align?: 'left' | 'center' | 'right'
  /** Heading only (the cells keep `align`) */
  headAlign?: 'left' | 'center' | 'right'
  /** Fixed column width in px (keeps short columns like amounts narrow). */
  width?: number
  /** Centred even where the one table format would put it left / right: the heading only, or heading and cells */
  keepCentre?: 'head' | 'both'
}

interface DataTableProps {
  columns: DataTableColumn[]
  rows: Array<Record<string, ReactNode>>
  pageSize?: number
  exportable?: boolean
  searchable?: boolean
  showHeader?: boolean
  filename?: string
  /** Heading of the exported Word file / Excel sheet (default: the file name) */
  exportTitle?: string
  onRowClick?: (row: Record<string, ReactNode>) => void
  /** Whenever this value changes (e.g. outside filters change), the table jumps back to page 1. */
  resetPageKey?: string | number
  /** Extra filters shown in the same toolbar row, before the search box. */
  toolbarStart?: ReactNode
  /** Page buttons shown at the right end of the toolbar (e.g. Add / Export). */
  toolbarEnd?: ReactNode
  /** Buttons shown after the built-in Export CSV (e.g. a "New …" button). */
  toolbarAfterExport?: ReactNode
  /** An extra row of filters above the search row, inside the same box. */
  toolbarTop?: ReactNode
  /** Heading row shown inside the table box, above the column headers. */
  tableHeader?: ReactNode
  /** Show the "N records" pill (default: only with keepFormat, i.e. Client Registrations; the other lists have none). */
  showCount?: boolean
  /** Text when there are no rows (e.g. "Loading..."). */
  emptyText?: string
  /** Ticks kept by the page (its own Export button); rows are matched by their `id` */
  selection?: RowSelection
  /** Keep this table's own look (Client Registrations): no centred headings, no boxed toolbar, no Read more */
  keepFormat?: boolean
}

/** Plain text this long is cut to 2 lines with "Read more" */
const LONG_TEXT = 70

export function DataTable({
  columns,
  rows,
  pageSize = 15,
  exportable = true,
  searchable = true,
  showHeader = true,
  filename = 'export',
  exportTitle,
  onRowClick,
  resetPageKey,
  toolbarStart,
  toolbarEnd,
  toolbarAfterExport,
  toolbarTop,
  tableHeader,
  showCount,
  emptyText = 'No records found.',
  selection: outerSelection,
  keepFormat = false,
}: DataTableProps) {
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [lastResetKey, setLastResetKey] = useState(resetPageKey)
  if (resetPageKey !== lastResetKey) {
    setLastResetKey(resetPageKey)
    setPage(1)
  }

  // Each row's key: its `id` when it has one, else its place in the list
  const keyed = useMemo(() => rows.map((row, i) => ({ row, key: row.id != null && row.id !== '' ? String(row.id) : `#${i}` })), [rows])

  const filtered = useMemo(() => {
    if (!search.trim()) return keyed
    const q = search.toLowerCase()
    return keyed.filter(({ row }) =>
      String(row.searchText ?? '').toLowerCase().includes(q) ||
      columns.some((col) => cellText(row[col.key]).toLowerCase().includes(q)),
    )
  }, [keyed, search, columns])

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const pageRows = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  // Tick rows to export only those; none ticked = all rows after the search
  const filteredKeys = useMemo(() => filtered.map((r) => r.key), [filtered])
  const ownSelection = useRowSelection(filteredKeys)
  const selection = outerSelection ?? ownSelection
  const exportColumns = useMemo(() => columns
    .filter((c) => c.key !== 'actions' && c.label.trim() !== '')
    .map((c) => ({ label: c.label, value: (r: { row: Record<string, ReactNode> }) => cellText(r.row[c.key]) })), [columns])
  const tickCol = exportable || Boolean(outerSelection)

  return (
    <div className={keepFormat ? 'dt fmt-keep' : 'dt'}>
      {showHeader && (() => {
        // Search, filters, count and buttons sit in one white box above the table
        const boxed = !keepFormat || Boolean(toolbarStart || toolbarEnd || toolbarAfterExport || toolbarTop)
        const row = (
        <div className={`dt-toolbar${boxed && !toolbarTop ? ' dt-toolbar--box' : ''}`}>
          <div className="dt-toolbar__start">
            {searchable ? (
              <div className="search-field dt-search">
                <Search size={15} />
                <input
                  type="search"
                  placeholder="Search records..."
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); setPage(1) }}
                />
              </div>
            ) : null}
            {toolbarStart}
          </div>

          <div className="dt-toolbar__meta">
            {toolbarEnd}
            {tickCol && selection.selected.size ? (
              <span className="tick-count">{selection.selected.size} ticked <button type="button" className="link-button" onClick={selection.clear}>Clear</button></span>
            ) : null}
            {(showCount ?? keepFormat) ? (
              <span className="sync-pill">
                {filtered.length} {filtered.length === 1 ? 'record' : 'records'}
              </span>
            ) : null}

            {exportable ? (
              <ExportMenu title={exportTitle ?? filename.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())} filename={filename}
                columns={exportColumns} rows={filtered} rowKey={(r) => r.key} selection={selection} />
            ) : null}
            {toolbarAfterExport}
          </div>
        </div>
        )
        return toolbarTop ? (
          <div className="dt-toolbar--box dt-toolbar-stack">
            <div className="dt-toolbar">{toolbarTop}</div>
            {row}
          </div>
        ) : row
      })()}

      <div className="table-card">
        {tableHeader ? <div className="dt-table-header">{tableHeader}</div> : null}
        <div className="table-wrap">
          <table className={keepFormat ? undefined : 'data-table'}>
            <thead>
              <tr>
                {tickCol ? <th className="tick-col"><SelectAllBox selection={selection} label="Tick all rows (every page)" /></th> : null}
                {columns.map((col) => (
                  <th key={col.key} className={col.keepCentre ? 'th-c' : undefined} style={col.headAlign || col.align || col.width ? { textAlign: col.headAlign ?? col.align, width: col.width, minWidth: col.width, maxWidth: col.width, whiteSpace: col.width ? 'normal' : undefined } : undefined}>{col.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pageRows.length === 0 ? (
                <tr>
                  <td colSpan={columns.length + (tickCol ? 1 : 0)} className="dt-empty">
                    {emptyText}
                  </td>
                </tr>
              ) : (
                pageRows.map(({ row, key }) => (
                  <tr
                    key={key}
                    onClick={() => onRowClick?.(row)}
                    className={[onRowClick ? 'dt-row-clickable' : '', tickCol && selection.isTicked(key) ? 'row-ticked' : ''].filter(Boolean).join(' ') || undefined}
                  >
                    {tickCol ? <td className="tick-col"><RowBox selection={selection} rowKey={key} /></td> : null}
                    {columns.map((col) => (
                      <td key={col.key} className={col.keepCentre === 'both' ? 'td-c' : undefined} style={col.align || col.width ? { textAlign: col.align, width: col.width, minWidth: col.width, maxWidth: col.width } : undefined}>
                        {!keepFormat && typeof row[col.key] === 'string' && (row[col.key] as string).length > LONG_TEXT
                          ? <ReadMore text={row[col.key] as string} title={col.label} /> : row[col.key]}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 ? (
          <div className="dt-pagination">
            <span>
              Page {safePage} of {totalPages} · {filtered.length} records
            </span>

            <Pagination page={safePage} lastPage={totalPages} onChange={setPage} />
          </div>
        ) : null}
      </div>
    </div>
  )
}
