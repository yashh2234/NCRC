import { useEffect, useRef, useState } from 'react'
import { AlertOctagon, AlertTriangle, CalendarDays, CheckSquare, FileText, Maximize2, Printer, RefreshCw, Sparkles, Upload, X } from 'lucide-react'
import { Modal } from './Modal'
import { MAX_PDF_MB, MAX_PDFS_PER_TENDER, useTenderAnalyses } from '../lib/tenderAnalyses'
import {
  checkTenderDocument, daysLeft, expandAmounts, fetchTenderSummary, formatDate, formatTime, openTenderDocument,
  type DocumentCheck, type SavedTenderSummary, type Tender, type TenderSummary,
} from '../lib/tenders'
import { printTenderSummary } from '../lib/tenderSummaryPrint'
import { dateTimeOf } from '../lib/time'
import { openTenderSummaryTab } from '../lib/tenderTab'

const LIST_SECTIONS: Array<{ key: keyof TenderSummary; title: string; checklist?: boolean }> = [
  { key: 'eligibility', title: 'Eligibility criteria' },
  { key: 'documents_required', title: 'Documents required', checklist: true },
  { key: 'scope_of_work', title: 'Scope of work' },
  { key: 'technical_requirements', title: 'Technical requirements' },
  { key: 'payment_terms', title: 'Payment terms' },
  { key: 'penalties', title: 'Penalties & securities' },
]

const FACTS: Array<[keyof TenderSummary, string]> = [
  ['tender_id', 'Tender ID'], ['department', 'Department / Client'], ['location', 'Location'], ['portal', 'Portal'],
  ['tender_value', 'Tender value'], ['emd', 'EMD'], ['emd_exemption', 'EMD exemption'], ['tender_fee', 'Tender fee'],
  ['contract_period', 'Contract period'], ['bid_validity', 'Bid validity'], ['contact', 'Contact'],
]

/** "2026-12-05" → "05 Dec 2026"; anything else is shown as written. */
function showDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? formatDate(value) : value || '-'
}

/**
 * Choose one or more PDFs and start the analysis in the background. With several PDFs and `canSplit`, the user says
 * whether they are parts of one tender (read together) or different tenders (one analysis each).
 */
export function TenderPdfPicker({ title, text, onStart, onCancel, canSplit = false }: {
  title: string
  text: string
  /** groups: each inner list is read together as one tender */
  onStart: (groups: File[][]) => void
  onCancel?: () => void
  canSplit?: boolean
}) {
  const [files, setFiles] = useState<File[]>([])
  const [together, setTogether] = useState<boolean | null>(null)
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)

  const add = (chosen: File[]) => {
    setError('')
    const bad = chosen.find((f) => !/\.pdf$/i.test(f.name))
    if (bad) return setError(`${bad.name} is not a PDF.`)
    const big = chosen.find((f) => f.size > MAX_PDF_MB * 1024 * 1024)
    if (big) return setError(`${big.name} is larger than ${MAX_PDF_MB} MB.`)
    setFiles((list) => {
      const next = [...list, ...chosen.filter((f) => !list.some((l) => l.name === f.name && l.size === f.size))]
      if (next.length > MAX_PDFS_PER_TENDER && (!canSplit || together !== false)) {
        setError(`At most ${MAX_PDFS_PER_TENDER} PDFs can be read together as one tender.`)
      }
      return next
    })
  }
  const remove = (i: number) => { setFiles((list) => list.filter((_, j) => j !== i)); setError('') }

  const several = files.length > 1
  // On a tender that is already saved, several PDFs are always parts of that tender
  const mustChoose = canSplit && several && together === null
  const asOne = !canSplit || together !== false
  const tooMany = asOne && files.length > MAX_PDFS_PER_TENDER
  const go = () => {
    if (!files.length || mustChoose || tooMany) return
    onStart(asOne ? [files] : files.map((f) => [f]))
  }

  return (
    <div className="ts-upload">
      <Sparkles size={28} />
      <h3>{title}</h3>
      <p className="ts-muted">{text}</p>
      <input ref={input} type="file" accept="application/pdf,.pdf" multiple hidden onChange={(e) => { add(Array.from(e.target.files ?? [])); e.target.value = '' }} />
      {files.length ? (
        <ul className="ts-files">
          {files.map((f, i) => (
            <li key={`${f.name}-${f.size}`} className="ts-file">
              <FileText size={14} /> <span>{f.name}</span> <small>({(f.size / 1024 / 1024).toFixed(1)} MB)</small>
              <button type="button" className="ts-file__x" onClick={() => remove(i)} aria-label={`Remove ${f.name}`} title="Remove"><X size={13} /></button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="ts-upload__row">
        <button type="button" className="btn btn-outline" onClick={() => input.current?.click()}>
          <Upload size={15} /> {files.length ? 'Add another PDF' : 'Choose PDF(s)'}
        </button>
      </div>
      {canSplit && several ? (
        <div className="ts-choice" role="radiogroup" aria-label="What are these PDFs?">
          <span>These {files.length} PDFs are:</span>
          <button type="button" role="radio" aria-checked={together === true} className={`ts-choice__opt${together === true ? ' is-on' : ''}`} onClick={() => { setTogether(true); setError('') }}>
            <strong>One tender</strong><small>e.g. NIT + bid document: read together, one tender is made</small>
          </button>
          <button type="button" role="radio" aria-checked={together === false} className={`ts-choice__opt${together === false ? ' is-on' : ''}`} onClick={() => { setTogether(false); setError('') }}>
            <strong>{files.length} different tenders</strong><small>each PDF is read on its own; you check and save each one</small>
          </button>
        </div>
      ) : !canSplit && several ? <p className="ts-muted">The {files.length} PDFs are read together as parts of this tender.</p> : null}
      {error || tooMany ? <p className="ts-error">{error || `At most ${MAX_PDFS_PER_TENDER} PDFs can be read together as one tender.`}</p> : null}
      <div className="ts-upload__row">
        <button type="button" className="btn btn-primary" onClick={go} disabled={!files.length || mustChoose || tooMany}><Sparkles size={15} /> {canSplit && together === false && several ? `Analyse ${files.length} tenders` : 'Analyse'}</button>
        {onCancel ? <button type="button" className="btn btn-outline" onClick={onCancel}>Cancel</button> : null}
      </div>
      <p className="ts-muted">It is read in the background. You can close this window and keep working; a box at the bottom right tells you when it is ready.</p>
    </div>
  )
}

interface SummaryProps {
  summary: TenderSummary
  /** Who ticked each document; without it (tender not saved yet) the list cannot be ticked */
  checks?: Array<DocumentCheck | null>
  onCheck?: (document: string, checked: boolean) => void
  /** Two columns: the reading on the left, the facts and dates on the right (the summary in its own tab) */
  wide?: boolean
  /** Only the Documents required checklist (opened from the documents chip of the tender table) */
  documentsOnly?: boolean
}

export function TenderSummaryView({ summary: s, checks, onCheck, wide = false, documentsOnly = false }: SummaryProps) {
  const done = (checks ?? []).filter(Boolean).length

  const head = (
    <>
      {s.title || s.overview ? (
        <section className="ts-box">
          <h4>Overview</h4>
          {s.title ? <h3 className="ts-title">{s.title}</h3> : null}
          {s.overview ? <p className="ts-overview">{s.overview}</p> : null}
        </section>
      ) : null}

      {s.conflicts?.length ? (
        <section className="ts-conflicts">
          <h4><AlertOctagon size={15} /> Conflicts in the document <small>({s.conflicts.length})</small></h4>
          <p>The tender says different things in different places — get these clarified (pre-bid query) before bidding.</p>
          <ul>{s.conflicts.map((item, i) => <li key={i}>{item}</li>)}</ul>
        </section>
      ) : null}

      {s.points_to_watch.length ? (
        <section className="ts-watch">
          <h4><AlertTriangle size={15} /> Points to watch <small>({s.points_to_watch.length})</small></h4>
          <ul>{s.points_to_watch.map((item, i) => <li key={i}>{item}</li>)}</ul>
        </section>
      ) : null}
    </>
  )

  const shownFacts = FACTS.filter(([key]) => s[key])
  const facts = shownFacts.length ? (
      <section className="ts-box">
        <h4>Key facts</h4>
        <div className="ts-facts">
          {shownFacts.map(([key, label]) => (
            <div key={key} className="ts-fact"><span>{label}</span><strong>{expandAmounts(s[key] as string)}</strong></div>
          ))}
        </div>
      </section>
  ) : null

  const dates = s.dates.length ? (
        <section className="ts-box">
          <h4><CalendarDays size={14} /> Key dates</h4>
          <div className="ts-facts">
            {s.dates.map((d, i) => {
              const left = /^\d{4}-\d{2}-\d{2}$/.test(d.date) ? daysLeft(d.date) : null
              return (
                <div key={i} className={`ts-fact${left !== null && left < 0 ? ' is-past' : ''}`}>
                  <span>{d.label || '-'}</span>
                  <strong>{showDate(d.date)}{d.time ? `, ${formatTime(d.time)}` : ''}</strong>
                  {left !== null ? <em className={left >= 0 && left <= 4 ? 'urgent' : undefined}>{left < 0 ? 'passed' : left === 0 ? 'today' : `${left} day${left === 1 ? '' : 's'} left`}</em> : null}
                </div>
              )
            })}
          </div>
        </section>
      ) : null

  const lists = LIST_SECTIONS.map(({ key, title, checklist }) => {
        const items = s[key] as string[]
        if (!items.length) return null
        const canTick = checklist && checks && onCheck
        return (
          <section key={key} className="ts-box ts-section">
            <h4>
              {checklist ? <CheckSquare size={15} /> : null}{title}{' '}
              {canTick ? <small className={`ts-count${done === items.length ? ' ts-count--all' : ''}`}>{done} / {items.length} ready</small> : <small>({items.length})</small>}
            </h4>
            {canTick ? (
              <ul className="ts-ticks">
                {items.map((item, i) => {
                  const check = checks[i]
                  return (
                    <li key={i} className={check ? 'done' : undefined}>
                      <label>
                        <input type="checkbox" checked={Boolean(check)} onChange={(e) => onCheck(item, e.target.checked)} />
                        <span>
                          {item}
                          {check ? <small>{check.by ?? 'Ticked'}{check.at ? ` · ${dateTimeOf(check.at)}` : ''}</small> : null}
                        </span>
                      </label>
                    </li>
                  )
                })}
              </ul>
            ) : <ul className={checklist ? 'ts-checklist' : undefined}>{items.map((item, i) => <li key={i}>{item}</li>)}</ul>}
          </section>
        )
      })

  if (documentsOnly) {
    const index = LIST_SECTIONS.findIndex(({ checklist }) => checklist)
    return lists[index] ?? <p className="ts-muted">No documents are listed in this tender's summary.</p>
  }
  if (wide) {
    return (
      <div className="ts-wide">
        <div className="ts-wide__main">{head}{lists}</div>
        <aside className="ts-wide__side">{facts}{dates}</aside>
      </div>
    )
  }
  return <>{head}{facts}{dates}{lists}</>
}

export function TenderSummaryModal({ tender, onClose, onChanged, documentsOnly = false }: { tender: Tender; onClose: () => void; onChanged: (tender: Tender) => void; documentsOnly?: boolean }) {
  // Opened from the documents chip: just the checklist, the full summary one click away
  const [onlyDocs, setOnlyDocs] = useState(documentsOnly)
  return (
    <Modal title={onlyDocs ? 'Documents required' : 'Tender summary'} subtitle={`${tender.srNo} · ${tender.tenderId || tender.title.slice(0, 60)}`} onClose={onClose} size={920}
      headerActions={(
        <button type="button" className="ui-modal__close" onClick={() => openTenderSummaryTab(tender.id)} title="Open full size in a new tab" aria-label="Open full size in a new tab">
          <Maximize2 size={18} />
        </button>
      )}>
      <TenderSummaryBody tender={tender} onChanged={onChanged} onMinimise={onClose} documentsOnly={onlyDocs} onShowAll={() => setOnlyDocs(false)} />
    </Modal>
  )
}

/** The summary of a saved tender with its upload and re-analyse controls: in the window, or full size in its own tab */
export function TenderSummaryBody({ tender, onChanged, onMinimise, wide = false, documentsOnly = false, onShowAll }: {
  tender: Tender
  onChanged: (tender: Tender) => void
  /** The window can be closed while the PDF is read */
  onMinimise?: () => void
  wide?: boolean
  documentsOnly?: boolean
  onShowAll?: () => void
}) {
  const { analyses, uploads, start, retry, dismiss } = useTenderAnalyses()
  const [saved, setSaved] = useState<SavedTenderSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showUpload, setShowUpload] = useState(false)

  const mine = analyses.filter((a) => a.tenderId === tender.id)
  const uploading = uploads.some((u) => u.tenderId === tender.id)
  const reading = mine.find((a) => a.status === 'queued' || a.status === 'running')
  const failed = mine.find((a) => a.status === 'failed')
  const done = mine.find((a) => a.status === 'done')

  useEffect(() => {
    let current = true
    fetchTenderSummary(tender.id)
      .then((data) => { if (current) { setSaved(data); setError('') } })
      .catch((e: Error) => { if (current) setError(e.message) })
      .finally(() => { if (current) setLoading(false) })
    return () => { current = false }
  }, [tender.id, done?.id])

  // It is looked at here, so it need not stay in the floating box
  useEffect(() => {
    if (done) dismiss(done.id)
  }, [done, dismiss])

  const tick = async (document: string, checked: boolean) => {
    if (!saved) return
    const before = saved
    setSaved({ ...saved, checks: saved.summary.documents_required.map((d, i) => (d === document ? (checked ? { by: null, at: null } : null) : saved.checks[i] ?? null)) })
    setError('')
    try {
      const { data, tender: changed } = await checkTenderDocument(tender.id, document, checked)
      setSaved(data)
      onChanged(changed)
    } catch (e) {
      setSaved(before)
      setError((e as Error).message)
    }
  }

  const begin = (groups: File[][]) => {
    start(groups.flat(), tender.id)
    setShowUpload(false)
  }

  return (
      <div className={`ts${wide ? ' ts--page' : ''}`}>
        {loading ? <p className="ts-muted">Loading…</p> : null}
        {error ? <p className="ts-error">{error}</p> : null}

        {uploading || reading ? (
          <div className="ts-reading">
            <RefreshCw size={16} className="ts-spin" />
            <span>{uploading ? 'Uploading the document…' : reading?.retrying && !reading.due ? `${reading.error ?? 'The AI is busy.'} It is tried again automatically.` : 'Reading the document… usually under a minute.'}</span>
            {onMinimise ? <button type="button" className="btn btn-outline btn-sm" onClick={onMinimise}>Minimise</button> : null}
          </div>
        ) : null}
        {failed && !reading && !uploading ? (
          <div className="ts-error ts-failed">
            <span>{failed.file}: {failed.error}</span>
            {failed.canRetry ? <button type="button" className="btn btn-outline btn-sm" onClick={() => retry(failed)}>Try again</button> : null}
          </div>
        ) : null}

        {!loading && !uploading && !reading && (showUpload || !saved) ? (
          <TenderPdfPicker
            title={saved ? 'Analyse a new version of the tender document' : 'Summarise the tender document'}
            text={`Upload the tender PDF (NIT, RFP or bid document). The AI reads every page — scanned pages too — and lists the key dates, EMD, eligibility, documents required and points to watch.${saved ? ' The new summary replaces this one; ticks stay on documents that are worded the same.' : ''}`}
            onStart={begin}
            onCancel={saved ? () => setShowUpload(false) : undefined}
          />
        ) : null}

        {!loading && saved && !showUpload && documentsOnly ? (
          <>
            <div className="ts-meta">
              <span>Tick each document once it is ready. Everyone sees the ticks.</span>
              <span className="ts-meta__actions">
                <button type="button" className="btn btn-outline btn-sm" onClick={onShowAll}><Sparkles size={14} /> Full summary</button>
              </span>
            </div>
            <TenderSummaryView summary={saved.summary} checks={saved.checks} onCheck={(document, checked) => void tick(document, checked)} documentsOnly />
          </>
        ) : null}

        {!loading && saved && !showUpload && !documentsOnly ? (
          <>
            <div className="ts-meta">
              <span>
                From <strong>{saved.file || 'tender document'}</strong>
                {saved.analysed_at ? ` · ${dateTimeOf(saved.analysed_at)}` : ''}
                {saved.analysed_by ? ` · by ${saved.analysed_by}` : ''}
                {(saved.documents ?? []).length === 0 ? <small style={{ display: 'block', color: '#64748b' }}>The PDF was not kept (analysed before documents were saved). Re-analyse it to keep it here.</small> : null}
              </span>
              <span className="ts-meta__actions">
                {(saved.documents ?? []).map((d) => (
                  <button key={d.n} type="button" className="btn btn-outline btn-sm" title={`Open ${d.name} in a new tab`} onClick={() => void openTenderDocument(tender.id, d.n)}>
                    <FileText size={14} /> Document{(saved.documents ?? []).length > 1 ? ` ${d.n}` : ''}
                  </button>
                ))}
                {/* Analysed before the PDFs were kept with the tender: Re-analyse keeps it from now on */}
                {(saved.documents ?? []).length === 0 ? (
                  <button type="button" className="btn btn-outline btn-sm" disabled title="This PDF was analysed before documents were kept. Re-analyse it to keep it with the tender.">
                    <FileText size={14} /> Document
                  </button>
                ) : null}
                <button type="button" className="btn btn-outline btn-sm" onClick={() => printTenderSummary(tender, saved)}><Printer size={14} /> Print</button>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setShowUpload(true)} disabled={uploading || Boolean(reading)}><RefreshCw size={14} /> Re-analyse</button>
              </span>
            </div>
            <TenderSummaryView summary={saved.summary} checks={saved.checks} onCheck={(document, checked) => void tick(document, checked)} wide={wide} />
          </>
        ) : null}
      </div>
  )
}
