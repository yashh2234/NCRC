import { useEffect, useMemo, useRef, useState } from 'react'
import { Activity, CalendarDays, ChevronDown, Hammer, LayoutGrid, MapPin, Pencil, Plus, Printer, Search, Table2, Trash2, X } from 'lucide-react'
import { Modal } from '../components/Modal'
import { Select } from '../components/Select'
import { useAuth } from '../lib/auth'
import { showSaved } from '../lib/toast'
import { useFormDraft } from '../components/FormDraft'
import { dmy, type Grade } from '../lib/ndt'
import { locate } from '../lib/hr'
import {
  SITE_SHEETS, cellValue, emptyFill, fillOf, joinReadings, openSheetPrint, sheetOf, siteSheetsApi, splitReadings,
  type SavedSheet, type SheetFill, type SheetKey, type SiteSheet,
} from '../lib/siteSheets'
import { DateInput } from '../components/DateInput'

const ICON: Record<SheetKey, typeof Hammer> = { rebound: Hammer, upv: Activity }
const SHORT: Record<SheetKey, string> = { rebound: 'Rebound Hammer', upv: 'UPV' }
type View = 'cards' | 'table'
const VIEW_STORE = 'site_data_view'
type Tile = '' | SheetKey | 'month'

const date = (iso: string) => (iso ? dmy(iso) : '-')
const thisMonth = (s: SavedSheet) => {
  const d = s.site_date || (s.created_at ?? '').slice(0, 10)
  const now = new Date()
  return d.slice(0, 7) === `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

/**
 * Reports → Site Data: the data sheets filled in at site before the report (Rebound Hammer, UPV). Saved sheets are
 * listed like Tenders (tiles, search, cards or table); each can be opened, changed, printed or deleted. Blank sheets
 * print from the toolbar.
 */
export function SiteDataPage() {
  const { user } = useAuth()
  const [sheets, setSheets] = useState<SavedSheet[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [kind, setKind] = useState<'' | SheetKey>('')
  const [tile, setTile] = useState<Tile>('')
  const [view, setView] = useState<View>(() => (localStorage.getItem(VIEW_STORE) === 'cards' ? 'cards' : 'table'))
  const [editing, setEditing] = useState<{ id: number | null; kind: SheetKey; fill: SheetFill } | null>(null)

  useEffect(() => {
    let live = true
    siteSheetsApi.list()
      .then(({ data }) => { if (live) { setSheets(data); setError('') } })
      .catch((e) => { if (live) setError((e as Error).message || 'Could not load the sheets') })
      .finally(() => { if (live) setLoading(false) })
    return () => { live = false }
  }, [])

  const pickView = (v: View) => { setView(v); localStorage.setItem(VIEW_STORE, v) }
  const canDelete = (s: SavedSheet) => Boolean(user?.is_admin) || s.created_by === user?.id

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    return sheets.filter((s) => (!kind || s.kind === kind)
      && (!tile || (tile === 'month' ? thisMonth(s) : s.kind === tile))
      && (!q || `${s.job_no} ${s.location} ${s.tested_by} ${s.verified_by} ${SHORT[s.kind]}`.toLowerCase().includes(q)))
  }, [sheets, search, kind, tile])

  const tiles: Array<[Tile, string, number]> = [
    ['', 'Total sheets', sheets.length],
    ['rebound', 'Rebound Hammer', sheets.filter((s) => s.kind === 'rebound').length],
    ['upv', 'Ultrasonic Pulse Velocity', sheets.filter((s) => s.kind === 'upv').length],
    ['month', 'This month', sheets.filter(thisMonth).length],
  ]

  const remove = async (s: SavedSheet) => {
    if (!window.confirm(`Delete the ${SHORT[s.kind]} sheet${s.job_no ? ` of ${s.job_no}` : ''}?`)) return
    try {
      await siteSheetsApi.remove(s.id)
      setSheets((list) => list.filter((x) => x.id !== s.id))
      showSaved('Sheet deleted')
    } catch (e) {
      window.alert((e as Error).message || 'Could not delete the sheet')
    }
  }
  const open = (s: SavedSheet) => setEditing({ id: s.id, kind: s.kind, fill: fillOf(s) })
  const print = (s: SavedSheet) => openSheetPrint(sheetOf(s.kind), fillOf(s))
  const readings = (s: SavedSheet) => `${s.rows.length} ${s.rows.length === 1 ? 'reading' : 'readings'}`

  const actions = (s: SavedSheet) => (
    <>
      <button type="button" className="icon-button" title="Print" aria-label="Print sheet" onClick={(e) => { e.stopPropagation(); print(s) }}><Printer size={16} /></button>
      <button type="button" className="icon-button" title="Edit" aria-label="Edit sheet" onClick={(e) => { e.stopPropagation(); open(s) }}><Pencil size={16} /></button>
      {canDelete(s) ? <button type="button" className="icon-button" title="Delete" aria-label="Delete sheet" onClick={(e) => { e.stopPropagation(); void remove(s) }}><Trash2 size={16} /></button> : null}
    </>
  )
  const kindChip = (k: SheetKey) => {
    const Icon = ICON[k]
    return <span className={`sd-kind sd-kind--${k}`}><Icon size={13} /> {SHORT[k]}</span>
  }

  const empty = loading ? 'Loading…' : sheets.length ? 'No sheet matches the search or filters.' : 'No sheets yet. Click New sheet to fill one in.'

  return (
    <div className="sd-page">
      <div className="hr-tiles sd-tiles">
        {tiles.map(([key, label, n]) => {
          const on = tile === key && key !== ''
          return (
            <button key={label} type="button" className={`hr-tile sd-tile${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => setTile(on || key === '' ? '' : key)}>
              <span>{label}</span><strong>{n}</strong>
            </button>
          )
        })}
      </div>

      {/* Search, filter, view and New sheet on the page, above the list box */}
      <div className="sd-bar">
          <div className="search-field dt-search sd-bar__search">
            <Search size={15} />
            <input type="search" placeholder="Search Lab Job No., location, names…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search sheets" />
          </div>
          <Select searchable={false} className="input" style={{ width: 210 }} value={kind} onChange={(e) => setKind(e.target.value as '' | SheetKey)} aria-label="Test">
            <option value="">All tests</option>
            {SITE_SHEETS.map((s) => <option key={s.key} value={s.key}>{s.short}</option>)}
          </Select>
          {search || kind || tile ? <button type="button" className="ghost-button" onClick={() => { setSearch(''); setKind(''); setTile('') }}><X size={14} /> Clear</button> : null}
          <span className="sd-bar__end">
            <div className="tv-switch" role="group" aria-label="View">
              <button type="button" className={view === 'cards' ? 'is-on' : undefined} aria-pressed={view === 'cards'} onClick={() => pickView('cards')}><LayoutGrid size={15} /> Cards</button>
              <button type="button" className={view === 'table' ? 'is-on' : undefined} aria-pressed={view === 'table'} onClick={() => pickView('table')}><Table2 size={15} /> Table</button>
            </div>
            <MenuButton label="New sheet" icon={<Plus size={16} />} className="btn btn-primary"
              items={SITE_SHEETS.map((s) => [s.short, () => setEditing({ id: null, kind: s.key, fill: emptyFill(s) })])} />
          </span>
      </div>

      <section className="surface">
        {error ? <p className="hr-error">{error}</p> : null}

        {view === 'table' ? (
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table sd-table">
              <thead><tr><th style={{ width: 64 }}>S. No.</th><th>Lab Job No.</th><th>Test</th><th>Location</th><th>Site visit</th><th>Office report</th><th>Readings</th><th>Tested by</th><th>Verified by</th><th style={{ textAlign: 'center' }}>Actions</th></tr></thead>
              <tbody>
                {shown.length === 0 ? <tr><td colSpan={10} className="empty-state">{empty}</td></tr> : shown.map((s, i) => (
                  <tr key={s.id} className="sd-row" onClick={() => open(s)}>
                    <td>{i + 1}</td>
                    <td><strong>{s.job_no || '-'}</strong></td>
                    <td>{kindChip(s.kind)}</td>
                    <td>{s.location || '-'}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{date(s.site_date)}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{date(s.office_date)}</td>
                    <td>{readings(s)}</td>
                    <td>{s.tested_by || '-'}</td>
                    <td>{s.verified_by || '-'}</td>
                    <td style={{ whiteSpace: 'nowrap', textAlign: 'center' }}>{actions(s)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : shown.length === 0 ? <p className="tc-empty">{empty}</p> : (
          <div className="sd-cards">
            {shown.map((s) => {
              const sheet = sheetOf(s.kind)
              // First reading of the sheet, as a taste of what is in it
              const first = s.rows[0]
              return (
                <article key={s.id} className={`sd-rec sd-rec--${s.kind}`} role="button" tabIndex={0} onClick={() => open(s)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) open(s) }} aria-label={`Open ${SHORT[s.kind]} sheet ${s.job_no}`}>
                  <div className="sd-rec__head">{kindChip(s.kind)}<span className="sd-rec__date"><CalendarDays size={13} /> {date(s.site_date)}</span></div>
                  <h3>{s.job_no || 'No Lab Job No.'}</h3>
                  <p className="sd-rec__loc">{s.location || 'No location'}</p>
                  {first ? <p className="sd-rec__first">{sheet.columns.slice(0, 3).map((_, i) => cellValue(sheet, first, i, s.grade)).filter(Boolean).join(' · ')}</p> : null}
                  <div className="sd-rec__foot">
                    <span>{readings(s)}{s.tested_by ? ` · ${s.tested_by}` : ''}</span>
                    <span className="sd-rec__actions">{actions(s)}</span>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>

      {editing ? (
        <FillSheet key={`${editing.id ?? 'new'}-${editing.kind}`} id={editing.id} kind={editing.kind} initial={editing.fill}
          onKind={editing.id === null ? (k) => setEditing({ id: null, kind: k, fill: emptyFill(sheetOf(k)) }) : undefined}
          onClose={() => setEditing(null)}
          onSaved={(saved) => {
            setSheets((list) => list.some((x) => x.id === saved.id) ? list.map((x) => x.id === saved.id ? saved : x) : [saved, ...list])
            setEditing(null)
            showSaved('Sheet saved')
          }} />
      ) : null}
    </div>
  )
}

/** A button with a small menu of choices under it */
function MenuButton({ label, icon, className, items }: { label: string; icon: React.ReactNode; className: string; items: Array<[string, () => void]> }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])
  return (
    <span className="sd-menu" ref={ref}>
      <button type="button" className={className} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>{icon} {label} <ChevronDown size={14} /></button>
      {open ? (
        <span className="sd-menu__list" role="menu">
          {items.map(([text, run]) => <button key={text} type="button" role="menuitem" onClick={() => { setOpen(false); run() }}>{text}</button>)}
        </span>
      ) : null}
    </span>
  )
}

/** A column heading as plain text (for labels) */
const plainHead = (head: string) => head.replace(/<br>/g, ' ').replace(/<[^>]+>/g, '')

function FillSheet({ id, kind, initial, onKind, onClose, onSaved }: {
  id: number | null; kind: SheetKey; initial: SheetFill; onKind?: (k: SheetKey) => void; onClose: () => void; onSaved: (s: SavedSheet) => void
}) {
  const sheet: SiteSheet = sheetOf(kind)
  const [fill, setFill] = useState(initial)
  const [saving, setSaving] = useState(false)
  // What is typed is kept on this device until saved (Back, closing the app or the window keeps it)
  const draft = useFormDraft(`site-sheet:${id ?? `new-${kind}`}`, fill, setFill)
  const patch = (p: Partial<SheetFill>) => setFill((f) => ({ ...f, ...p }))
  const setCell = (r: number, c: number, v: string) => setFill((f) => ({ ...f, rows: f.rows.map((row, i) => i === r ? row.map((x, j) => j === c ? v : x) : row) }))
  // GPS of the sheet's location: lat, long from the phone / computer
  const [locating, setLocating] = useState(false)
  const pickGps = () => {
    setLocating(true)
    locate()
      .then((p) => patch({ gps: `${p.lat.toFixed(6)}, ${p.lng.toFixed(6)}` }))
      .catch((e: Error) => window.alert(e.message))
      .finally(() => setLocating(false))
  }
  const hasAuto = sheet.columns.some((c) => c.auto)
  const text = (label: string, key: 'jobNo' | 'location' | 'testedBy' | 'verifiedBy') => (
    <label className="ss-field"><span>{label}</span><input className="input" value={fill[key]} onChange={(e) => patch({ [key]: e.target.value })} /></label>
  )
  const day = (label: string, key: 'siteDate' | 'officeDate') => (
    <label className="ss-field"><span>{label}</span><DateInput value={fill[key]} onChange={(v) => patch({ [key]: v })} /></label>
  )
  const save = async (andPrint: boolean) => {
    // Open the tab during the click so the browser allows it; it is filled once saved
    const tab = andPrint ? window.open('', '_blank') : undefined
    setSaving(true)
    try {
      const { data } = id === null ? await siteSheetsApi.create(kind, fill) : await siteSheetsApi.update(id, kind, fill)
      if (andPrint) openSheetPrint(sheet, fill, tab ?? null)
      draft.clear()
      onSaved(data)
    } catch (e) {
      tab?.close()
      window.alert((e as Error).message || 'Could not save the sheet')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title={id === null ? `New ${sheet.short} sheet` : `${sheet.short}${fill.jobNo ? ` · ${fill.jobNo}` : ''}`} subtitle="Site data sheet · empty rows are left out" size="xl" onClose={onClose}
      footer={(
        <div className="sd-modal-foot">
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="button" className="btn btn-outline" onClick={() => openSheetPrint(sheet, fill)} disabled={saving}><Printer size={16} /> Print</button>
          <button type="button" className="btn btn-outline" onClick={() => void save(false)} disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
          <button type="button" className="btn btn-primary" onClick={() => void save(true)} disabled={saving}><Printer size={16} /> Save &amp; print</button>
        </div>
      )}>
      {draft.banner}
      {onKind ? (
        <div className="sd-kinds" role="group" aria-label="Test">
          {SITE_SHEETS.map((s) => {
            const Icon = ICON[s.key]
            return (
              <button key={s.key} type="button" className={`sd-kinds__btn${s.key === kind ? ' is-on' : ''}`} aria-pressed={s.key === kind} onClick={() => { if (s.key !== kind) onKind(s.key) }}>
                <Icon size={16} /> {s.short}
              </button>
            )
          })}
        </div>
      ) : null}
      <div className="ss-grid">
        {text('Lab Job No.', 'jobNo')}
        {day('Site visit date', 'siteDate')}
        <label className="ss-field"><span>Location</span>
          <span className="ss-loc__line">
            <input className="input" value={fill.location} onChange={(e) => patch({ location: e.target.value })} />
            <button type="button" className="btn btn-outline" title="Pick the GPS location (latitude, longitude)" disabled={locating} onClick={pickGps}><MapPin size={15} /> {locating ? 'Finding…' : 'GPS'}</button>
          </span>
          {fill.gps ? <small className="ss-geo">GPS: {fill.gps} <button type="button" title="Remove the GPS" aria-label="Remove the GPS" onClick={() => patch({ gps: '' })}><X size={11} /></button></small> : null}
        </label>
        {day('Office report date', 'officeDate')}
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
          <colgroup><col style={{ width: 56 }} />{sheet.columns.map((c) => <col key={c.head} style={{ width: `${c.width}%` }} />)}<col style={{ width: 40 }} /></colgroup>
          <thead><tr><th>S. No.</th>{sheet.columns.map((c) => <th key={c.head} dangerouslySetInnerHTML={{ __html: c.head.replace(/<br>/g, ' ') }} />)}<th aria-label="Remove" /></tr></thead>
          <tbody>
            {fill.rows.map((row, r) => (
              <tr key={r}>
                <td className="ss-sr">{String(r + 1).padStart(2, '0')}.</td>
                {sheet.columns.map((c, i) => (
                  <td key={c.head} className={i === 0 ? 'ss-l' : undefined}>
                    {c.readings ? (
                      <div className="ss-readings">
                        {splitReadings(row[i], c.readings).map((v, k, all) => (
                          <input key={k} className="input" inputMode="decimal" value={v} aria-label={`${plainHead(c.head)} ${r + 1}, reading ${k + 1}`}
                            onChange={(e) => setCell(r, i, joinReadings(all.map((x, j) => (j === k ? e.target.value : x))))} />
                        ))}
                      </div>
                    ) : c.options ? (
                      <Select searchable={false} className="input" value={row[i]} onChange={(e) => setCell(r, i, e.target.value)} aria-label={`${plainHead(c.head)} ${r + 1}`}>
                        <option value="">-</option>
                        {c.options.map((o) => <option key={o}>{o}</option>)}
                      </Select>
                    ) : (
                      <input className="input" value={row[i]} placeholder={c.auto?.(row, fill.grade) || undefined} onChange={(e) => setCell(r, i, e.target.value)} aria-label={`${plainHead(c.head)} ${r + 1}`} />
                    )}
                  </td>
                ))}
                <td className="ss-x">{fill.rows.length > 1 ? <button type="button" className="icon-button" title="Remove row" aria-label={`Remove row ${r + 1}`} onClick={() => patch({ rows: fill.rows.filter((_, i) => i !== r) })}><X size={14} /></button> : null}</td>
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
