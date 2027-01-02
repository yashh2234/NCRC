import { ReadMore } from '../components/ReadMore'
import { useEffect, useMemo, useState } from 'react'
import { waitingHtml } from '../lib/printBack'
import { useAddressedRecord } from '../lib/useRecordAddress'
import { Copy, Pencil, Plus, Printer, Search, Trash2 } from 'lucide-react'
import { emptyProposal, formatFee, longDate, nextRefNo, proposalApi, type ProposalInput, type ProposalSummary } from '../lib/proposals'
import { openProposalPrint } from '../lib/proposalPrint'
import { HistoryButton } from '../components/History'
import { NoLink } from '../components/NoLink'
import { dateTimeOf } from '../lib/time'
import { ProposalEditor } from './ProposalEditor'
import { ExportMenu, RowBox, SelectAllBox } from '../components/ExportMenu'
import { useRowSelection } from '../lib/useRowSelection'

/** Each opened editor gets a fresh key, so it starts from the loaded data. */
let editorKey = 0
const nextEditorKey = () => ++editorKey

const fmtUpdated = (iso: string | null) => {
  if (!iso) return '-'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '-' : dateTimeOf(d)
}

export function ProposalsPage() {
  const [list, setList] = useState<ProposalSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  // null = list view; otherwise the proposal being edited (id null = new / not yet saved)
  const [editing, setEditing] = useState<{ id: number | null; form: ProposalInput; key: number } | null>(null)
  const [opening, setOpening] = useState(false)

  const reload = () => proposalApi.list()
    .then(({ data }) => { setList(data); setError('') })
    .catch((e: Error) => setError(e.message || 'Could not load proposals'))
    .finally(() => setLoading(false))
  useEffect(() => { void reload() }, [])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return q ? list.filter((p) => `${p.ref_no} ${p.title} ${p.project_name} ${p.submitted_to}`.toLowerCase().includes(q)) : list
  }, [list, search])
  // Tick rows to export only those
  const ticks = useRowSelection(useMemo(() => filtered.map((p) => String(p.id)), [filtered]))

  const load = async (id: number) => {
    const { data } = await proposalApi.get(id)
    const blank = emptyProposal()
    // Only the editable fields (not id / total / updated_*)
    const form = Object.fromEntries(Object.keys(blank).map((k) => [k, data[k as keyof ProposalInput] ?? blank[k as keyof ProposalInput]]))
    return form as unknown as ProposalInput
  }

  const openEditor = async (id: number, copy = false) => {
    setOpening(true)
    try {
      const form = await load(id)
      setEditing(copy ? { id: null, form: { ...form, ref_no: '', proposal_date: new Date().toISOString().slice(0, 10) }, key: nextEditorKey() } : { id, form, key: nextEditorKey() })
    } catch (e) {
      window.alert((e as Error).message || 'Could not open the proposal')
    } finally {
      setOpening(false)
    }
  }

  /** New: next Ref. No., today's date and the signatory of the latest proposal */
  const startNew = async () => {
    setOpening(true)
    const form = emptyProposal()
    form.ref_no = nextRefNo(list.map((p) => p.ref_no ?? ''))
    try {
      if (list[0]) {
        const { data } = await proposalApi.get(list[0].id)
        if (data.signatory_name) form.signatory_name = data.signatory_name
        if (data.signatory_designation) form.signatory_designation = data.signatory_designation
      }
    } catch { /* the defaults stay */ }
    setOpening(false)
    setEditing({ id: null, form, key: nextEditorKey() })
  }

  const print = async (id: number) => {
    // Open the window first so the browser does not block it as a pop-up.
    const w = window.open('', '_blank')
    if (!w) { window.alert('Allow pop-ups for this site to print the proposal.'); return }
    w.document.write(waitingHtml('Loading proposal…'))
    try {
      openProposalPrint(await load(id), w)
    } catch (e) {
      w.close()
      window.alert((e as Error).message || 'Could not load the proposal')
    }
  }

  const remove = async (p: ProposalSummary) => {
    if (!window.confirm(`Delete proposal ${p.ref_no || p.title}? This cannot be undone.`)) return
    try {
      await proposalApi.remove(p.id)
      setList((items) => items.filter((x) => x.id !== p.id))
    } catch (e) {
      window.alert((e as Error).message || 'Could not delete the proposal')
    }
  }

  // An open proposal has its own address: /proposals/NCS-PROP-2026-012 (by its ref no.)
  const showInAddress = useAddressedRecord('proposals', 'proposal',
    (found) => void openEditor(found.id),
    () => { setEditing(null); setLoading(true); void reload() })
  const edit = (p: ProposalSummary) => { void openEditor(p.id); showInAddress(p.ref_no || null) }

  if (editing) {
    return (
      <ProposalEditor
        key={editing.key}
        id={editing.id}
        initial={editing.form}
        onClose={() => { setEditing(null); showInAddress(null); setLoading(true); void reload() }}
        onSaved={(id) => setEditing((cur) => (cur ? { ...cur, id } : cur))}
      />
    )
  }

  return (
    <div>
      <div className="list-toolbar">
        <div className="list-toolbar__start">
        <div style={{ position: 'relative', flex: '1 1 280px' }}>
          <Search size={16} style={{ position: 'absolute', left: 10, top: 11, color: '#82909a' }} />
          <input className="input" style={{ paddingLeft: 32 }} placeholder="Search ref. no., title, project, client..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>
        <div className="list-toolbar__end">
          <span className="sync-pill">{filtered.length} {filtered.length === 1 ? 'record' : 'records'}</span>
            <ExportMenu className="btn btn-outline" title="Proposals" filename="proposals" rows={filtered} rowKey={(p) => String(p.id)} selection={ticks}
              columns={[
                { label: 'Ref. No.', value: (p) => p.ref_no }, { label: 'Date', value: (p) => (p.proposal_date ? longDate(p.proposal_date) : '') },
                { label: 'Title', value: (p) => p.title }, { label: 'Project / Site', value: (p) => p.project_name }, { label: 'Submitted To', value: (p) => p.submitted_to },
                { label: 'Fee', value: (p) => p.total }, { label: 'Last updated', value: (p) => [fmtUpdated(p.updated_at), p.updated_by].filter(Boolean).join(' · ') },
              ]} />
            <button type="button" className="btn btn-primary" disabled={opening} onClick={() => void startNew()}><Plus size={16} /> New proposal</button>
          </div>
      </div>
      <section className="surface">
        <div className="surface-heading">
          <div><p className="section-label">Clients</p><h2>Proposals ({filtered.length})</h2></div>
          
        </div>
        {error ? <p style={{ color: '#b91c1c', margin: '0 0 12px' }}>{error} <button type="button" className="ghost-button" onClick={() => { setLoading(true); void reload() }}>Retry</button></p> : null}
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table" style={{ minWidth: 900 }}>
            <thead><tr><th className="tick-col"><SelectAllBox selection={ticks} /></th><th>Ref. No.</th><th>Date</th><th>Title</th><th>Project / Site</th><th>Submitted To</th><th style={{ textAlign: 'right' }}>Fee</th><th>Last updated</th><th>Actions</th></tr></thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={9} className="empty-state">{loading ? 'Loading proposals…' : list.length === 0 ? 'No proposals yet. Click “New proposal” to write the first one.' : 'No proposals match your search.'}</td></tr>
              ) : filtered.map((p) => (
                <tr key={p.id} className={ticks.isTicked(String(p.id)) ? 'row-ticked' : undefined}>
                  <td className="tick-col"><RowBox selection={ticks} rowKey={String(p.id)} /></td>
                  <td style={{ whiteSpace: 'nowrap' }}><NoLink title="Open proposal" onClick={() => { if (!opening) edit(p) }}>{p.ref_no || 'Open'}</NoLink></td>
                  <td style={{ whiteSpace: 'nowrap' }}>{p.proposal_date ? longDate(p.proposal_date) : '-'}</td>
                  <td style={{ minWidth: 260, maxWidth: 380, whiteSpace: 'normal' }}><ReadMore text={p.title} title="Title" /></td>
                  <td style={{ whiteSpace: 'normal', maxWidth: 220 }}><ReadMore text={p.project_name} title="Project / Site" /></td>
                  <td style={{ whiteSpace: 'pre-line', maxWidth: 200, fontSize: '0.82rem', color: '#475569' }}><ReadMore text={p.submitted_to} title="Submitted To" /></td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap', fontWeight: 700, color: '#15803d' }}>{p.total ? formatFee(p.total) : '-'}</td>
                  <td style={{ whiteSpace: 'nowrap', fontSize: '0.8rem', color: '#64748b' }}>{fmtUpdated(p.updated_at)}{p.updated_by ? <span style={{ display: 'block' }}>{p.updated_by}</span> : null}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <HistoryButton type="Proposal" id={p.id} title={`Proposal ${p.ref_no ?? ''}`} />
                    <button className="icon-button" type="button" title="Edit" disabled={opening} onClick={() => edit(p)}><Pencil size={16} /></button>
                    <button className="icon-button" type="button" title="Preview / print" onClick={() => void print(p.id)}><Printer size={16} /></button>
                    <button className="icon-button" type="button" title="Make a copy as a new proposal" disabled={opening} onClick={() => void openEditor(p.id, true)}><Copy size={16} /></button>
                    <button className="icon-button" type="button" title="Delete" onClick={() => void remove(p)}><Trash2 size={16} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
