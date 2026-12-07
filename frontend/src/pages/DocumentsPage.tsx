import { useCallback, useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react'
import { File as FileIcon, Upload, Search, Trash2, Download, Eye, X, Stamp, Combine, ArrowUp, ArrowDown } from 'lucide-react'
import { DataTable } from '../components/DataTable'
import { Modal } from '../components/Modal'
import { Dropdown } from '../components/Dropdown'
import { DateRangeFilter } from '../components/DateRangeFilter'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { showSaved } from '../lib/toast'
import { docsApi, humanSize, type DocFile, type DocFilters } from '../lib/documents'
import { SEAL_URL, choicePages, mergePdfs, pdfPageCount, signPdf, type PageChoice } from '../lib/pdfSign'
import { useRowSelection } from '../lib/useRowSelection'

const EXT_COLORS: Record<string, string> = {
  pdf: '#dc2626', doc: '#2563eb', docx: '#2563eb', xls: '#15803d', xlsx: '#15803d', csv: '#15803d',
  ppt: '#ea580c', pptx: '#ea580c', jpg: '#d97706', jpeg: '#d97706', png: '#d97706', gif: '#d97706', webp: '#d97706',
  zip: '#7c3aed', rar: '#7c3aed', txt: '#64748b', dwg: '#0891b2',
}
const extColor = (ext: string | null | undefined) => EXT_COLORS[(ext ?? '').toLowerCase()] ?? '#64748b'
const MAX_MB = 50
const fmtDate = (s: string | null | undefined) => (s ? new Date(s).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-')

const KINDS = [
  { value: '', label: 'All file types' }, { value: 'pdf', label: 'PDF' }, { value: 'image', label: 'Pictures' },
  { value: 'word', label: 'Word / text' }, { value: 'excel', label: 'Excel' }, { value: 'slides', label: 'PowerPoint' },
  { value: 'zip', label: 'Zip' }, { value: 'other', label: 'Other' },
]

type UploadRow = { file: File; title: string; status: 'waiting' | 'uploading' | 'done' | 'failed'; error?: string }

/** Documents: office files. Upload, search and filter; each file can be previewed or downloaded. */
/** All pages / last / first / these pages, for putting the company sign */
function PageChoiceField({ kind, list, onKind, onList, name }: { kind: PageChoice['kind']; list: string; onKind: (k: PageChoice['kind']) => void; onList: (v: string) => void; name: string }) {
  return (
    <>
      {([['all', 'All pages'], ['last', 'Last page'], ['first', 'First page'], ['list', 'These pages']] as Array<[PageChoice['kind'], string]>).map(([k, label]) => (
        <label key={k} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
          <input type="radio" name={name} checked={kind === k} onChange={() => onKind(k)} /> {label}
          {k === 'list' ? <input className="input" style={{ flex: 1 }} placeholder="e.g. 1, 3-5" value={list} onFocus={() => onKind('list')} onChange={(e) => { onList(e.target.value); onKind('list') }} /> : null}
        </label>
      ))}
    </>
  )
}

export function DocumentsPage() {
  const { user } = useAuth()
  const [docs, setDocs] = useState<DocFile[]>([])
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState<DocFilters>({ search: '', createdBy: '', kind: '', from: '', to: '' })
  const [people, setPeople] = useState<Array<{ id: number; name: string }>>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [uploadOpen, setUploadOpen] = useState(false)
  const [uploadRows, setUploadRows] = useState<UploadRow[]>([])
  const [uploadDesc, setUploadDesc] = useState('')
  const [uploading, setUploading] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  const [preview, setPreview] = useState<{ doc: DocFile; url: string | null; error?: string } | null>(null)
  // Sign: the company seal at the bottom right of the chosen pages of a PDF, saved as its new version
  const [signing, setSigning] = useState<{ doc: DocFile; bytes: ArrayBuffer | null; pages: number; error?: string } | null>(null)
  const [pageKind, setPageKind] = useState<PageChoice['kind']>('all')
  const [pageList, setPageList] = useState('')
  const [signBusy, setSignBusy] = useState(false)
  // Merge: tick PDFs in the list, put them in order, and save them as one new PDF (optionally with the sign)
  const ticks = useRowSelection(docs.map((d) => String(d.id)))
  const [merge, setMerge] = useState<{ docs: DocFile[]; title: string; sign: boolean } | null>(null)
  const [mergeBusy, setMergeBusy] = useState(false)

  const loadDocs = useCallback(async () => {
    setLoading(true)
    try {
      const res = await docsApi.list(filters)
      setDocs(res.data)
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load documents')
    } finally {
      setLoading(false)
    }
  }, [filters])

  useEffect(() => { void loadDocs() }, [loadDocs])
  useEffect(() => { api.assignableUsers().then(({ data }) => setPeople(data.map((u) => ({ id: u.id, name: u.name })))).catch(() => setPeople([])) }, [])

  // Search as you type (after a short pause)
  useEffect(() => {
    const t = window.setTimeout(() => setFilters((f) => (f.search === search.trim() ? f : { ...f, search: search.trim() })), 350)
    return () => window.clearTimeout(t)
  }, [search])

  const filtersOn = Boolean(filters.search || filters.createdBy || filters.kind || filters.from || filters.to)

  // ── Upload ──
  const addFiles = (files: FileList | File[]) => {
    const list = Array.from(files)
    setUploadRows((prev) => [...prev, ...list.map((file): UploadRow => (
      file.size > MAX_MB * 1024 * 1024
        ? { file, title: file.name, status: 'failed', error: `Bigger than ${MAX_MB} MB` }
        : { file, title: file.name.replace(/\.[^.]+$/, ''), status: 'waiting' }
    ))])
  }
  const openUpload = (files?: FileList | File[]) => {
    setUploadRows([])
    setUploadDesc('')
    setUploadOpen(true)
    if (files) addFiles(files)
  }
  const runUpload = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const todo = uploadRows.filter((r) => r.status === 'waiting' || (r.status === 'failed' && !r.error?.startsWith('Bigger')))
    if (todo.length === 0) { setUploadOpen(false); return }
    setUploading(true)
    let ok = 0
    for (const row of todo) {
      setUploadRows((prev) => prev.map((r) => (r.file === row.file ? { ...r, status: 'uploading', error: undefined } : r)))
      try {
        await docsApi.upload(row.file, { title: row.title.trim(), description: uploadDesc.trim(), folderId: null })
        ok++
        setUploadRows((prev) => prev.map((r) => (r.file === row.file ? { ...r, status: 'done' } : r)))
      } catch (err) {
        setUploadRows((prev) => prev.map((r) => (r.file === row.file ? { ...r, status: 'failed', error: err instanceof Error ? err.message : 'Failed' } : r)))
      }
    }
    setUploading(false)
    await loadDocs()
    if (ok === todo.length) {
      setUploadOpen(false)
      showSaved(ok === 1 ? 'File uploaded' : `${ok} files uploaded`)
    }
  }
  const onDropPage = (e: DragEvent) => {
    if (!e.dataTransfer.files.length) return
    e.preventDefault()
    setDragOver(false)
    if (uploadOpen) addFiles(e.dataTransfer.files)
    else openUpload(e.dataTransfer.files)
  }

  // ── Files ──
  const openPreview = async (doc: DocFile) => {
    setPreview({ doc, url: null })
    try {
      const blob = await docsApi.previewBlob(doc.id)
      setPreview({ doc, url: URL.createObjectURL(blob) })
    } catch (e) {
      setPreview({ doc, url: null, error: e instanceof Error ? e.message : 'Could not open the file' })
    }
  }
  const closePreview = () => {
    if (preview?.url) URL.revokeObjectURL(preview.url)
    setPreview(null)
  }
  const download = async (doc: DocFile) => {
    try { await docsApi.download(doc.id, doc.file_name) }
    catch (e) { window.alert(e instanceof Error ? e.message : 'Could not download') }
  }
  // Delete: only the person who uploaded the file, or an admin (the server checks it too)
  const canDelete = (doc: DocFile) => Boolean(user?.is_admin || (doc.created_by?.id && doc.created_by.id === user?.id))
  const isPdf = (doc: DocFile) => doc.file_extension?.toLowerCase() === 'pdf' || doc.file_type === 'application/pdf'
  const openSign = async (doc: DocFile) => {
    setPageKind('all')
    setPageList('')
    setSigning({ doc, bytes: null, pages: 0 })
    try {
      const bytes = await (await docsApi.previewBlob(doc.id)).arrayBuffer()
      setSigning({ doc, bytes, pages: await pdfPageCount(bytes.slice(0)) })
    } catch (e) {
      setSigning({ doc, bytes: null, pages: 0, error: e instanceof Error ? e.message : 'Could not open the file' })
    }
  }
  const saveSigned = async () => {
    if (!signing?.bytes) return
    const choice: PageChoice = pageKind === 'list' ? { kind: 'list', text: pageList } : { kind: pageKind }
    let pages: number[]
    try { pages = choicePages(choice, signing.pages) } catch (e) { window.alert((e as Error).message); return }
    setSignBusy(true)
    try {
      const out = await signPdf(signing.bytes.slice(0), choice)
      const name = signing.doc.file_name.toLowerCase().endsWith('.pdf') ? signing.doc.file_name : `${signing.doc.file_name}.pdf`
      const which = pages.length === signing.pages ? 'all pages' : `page${pages.length === 1 ? '' : 's'} ${pages.map((i) => i + 1).join(', ')}`
      await docsApi.newVersion(signing.doc.id, new File([out as BlobPart], name, { type: 'application/pdf' }), `Signed with the company seal on ${which}`)
      setSigning(null)
      showSaved('Signed · saved as a new version')
      await loadDocs()
    } catch (e) {
      window.alert(e instanceof Error ? e.message : 'Could not sign the file')
    } finally {
      setSignBusy(false)
    }
  }
  const openMerge = () => {
    const picked = docs.filter((d) => ticks.isTicked(String(d.id)))
    const notPdf = picked.filter((d) => !isPdf(d))
    if (notPdf.length) { window.alert(`Only PDF files can be merged. Untick: ${notPdf.map((d) => d.title).join(', ')}`); return }
    if (picked.length < 2) { window.alert('Tick at least two PDFs to merge.'); return }
    setPageKind('last')
    setPageList('')
    setMerge({ docs: picked, title: `Merged - ${picked[0].title}`.slice(0, 255), sign: false })
  }
  const moveMerge = (i: number, by: number) => setMerge((m) => {
    if (!m) return m
    const list = [...m.docs]
    const j = i + by
    if (j < 0 || j >= list.length) return m
    ;[list[i], list[j]] = [list[j], list[i]]
    return { ...m, docs: list }
  })
  const saveMerge = async () => {
    if (!merge) return
    if (!merge.title.trim()) { window.alert('Give the merged file a name.'); return }
    const choice: PageChoice = pageKind === 'list' ? { kind: 'list', text: pageList } : { kind: pageKind }
    setMergeBusy(true)
    try {
      const files = await Promise.all(merge.docs.map(async (d) => (await docsApi.previewBlob(d.id)).arrayBuffer()))
      let out = await mergePdfs(files)
      if (merge.sign) {
        const bytes = out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer
        choicePages(choice, await pdfPageCount(bytes.slice(0)))
        out = await signPdf(bytes, choice)
      }
      const title = merge.title.trim()
      const name = `${title.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'merged'}.pdf`
      await docsApi.upload(new File([out as BlobPart], name, { type: 'application/pdf' }), { title, folderId: merge.docs[0].category_id ?? null,
        description: `Merged from: ${merge.docs.map((d) => d.title).join(', ')}${merge.sign ? ' · with the company sign' : ''}` })
      setMerge(null)
      ticks.stop()
      showSaved('Merged PDF saved')
      await loadDocs()
    } catch (e) {
      window.alert(e instanceof Error ? e.message : 'Could not merge the files')
    } finally {
      setMergeBusy(false)
    }
  }
  const removeDoc = async (doc: DocFile) => {
    if (!window.confirm(`Delete “${doc.title}”? This cannot be undone.`)) return
    try { await docsApi.remove(doc.id); showSaved('File deleted'); await loadDocs() }
    catch (e) { window.alert(e instanceof Error ? e.message : 'Could not delete') }
  }

  return (
    <div onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDragOver(true) } }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setDragOver(false) }} onDrop={onDropPage}>
      {error ? <div className="error-banner">{error}</div> : null}

      <DataTable
        filename="documents"
        exportTitle="Documents"
        searchable={false}
        showCount={false}
        selection={ticks}
        resetPageKey={JSON.stringify(filters)}
        emptyText={loading ? 'Loading…' : filtersOn ? 'No file matches.' : 'No files yet. Click Upload, or drop files on this page.'}
        toolbarTop={
          <div className="dt-toolbar__start" style={{ flexWrap: 'wrap' }}>
            <DateRangeFilter start={filters.from} end={filters.to} onApply={(from, to) => setFilters((f) => ({ ...f, from, to }))} />
            <div style={{ width: 220 }}>
              <Dropdown value={filters.createdBy} filter={Boolean(filters.createdBy)} ariaLabel="Uploaded by" searchable
                options={[{ value: '', label: 'Uploaded by: anyone' }, ...people.map((p) => ({ value: String(p.id), label: p.name }))]}
                onChange={(v) => setFilters((f) => ({ ...f, createdBy: v }))} />
            </div>
            <div style={{ width: 170 }}>
              <Dropdown value={filters.kind} filter={Boolean(filters.kind)} ariaLabel="File type" options={KINDS}
                onChange={(v) => setFilters((f) => ({ ...f, kind: v }))} />
            </div>
            {filtersOn ? <button type="button" className="ghost-button" onClick={() => { setSearch(''); setFilters({ search: '', createdBy: '', kind: '', from: '', to: '' }) }}><X size={14} /> Clear</button> : null}
          </div>
        }
        toolbarStart={
          <div className="search-field dt-search" style={{ flex: 1, minWidth: 320, maxWidth: 'none' }}>
            <Search size={15} />
            <input type="search" placeholder="Search files…" value={search} aria-label="Search files" onChange={(e) => setSearch(e.target.value)} />
          </div>
        }
        toolbarAfterExport={<div style={{ display: 'flex', gap: 8 }}>
          {ticks.on ? <>
            <button type="button" className="btn btn-primary btn-sm" onClick={openMerge} disabled={ticks.selected.size < 2} title={ticks.selected.size < 2 ? 'Tick at least two PDFs' : undefined}><Combine size={14} /> Merge {ticks.selected.size || ''} PDFs</button>
            <button type="button" className="icon-button" title="Stop merging (hide the tick boxes)" aria-label="Stop merging" onClick={ticks.stop}><X size={15} /></button>
          </> : <button type="button" className="btn btn-outline btn-sm" title="Tick PDFs and join them into one" onClick={ticks.start}><Combine size={14} /> Merge PDFs</button>}
          <button type="button" className="btn btn-primary btn-sm" onClick={() => openUpload()}><Upload size={14} /> Upload</button>
        </div>}
        columns={[
          { key: 'title', label: 'Name' },
          { key: 'by', label: 'Uploaded by' },
          { key: 'date', label: 'Date' },
          { key: 'actions', label: '' },
        ]}
        rows={loading ? [] : docs.map((doc) => ({
          id: doc.id,
          title: (
            <button type="button" className="docs-name" onClick={() => void openPreview(doc)} title={doc.file_name}>
              <FileIcon size={16} color={extColor(doc.file_extension)} />
              <span><strong>{doc.title}</strong></span>
            </button>
          ),
          by: doc.created_by?.name ?? '-',
          date: <span className="mono">{fmtDate(doc.created_at)}</span>,
          actions: (
            <div className="row-actions-inline">
              <button className="btn btn-outline btn-xs" type="button" onClick={() => void openPreview(doc)}><Eye size={14} /> Preview</button>
              <button className="btn btn-outline btn-xs" type="button" onClick={() => void download(doc)}><Download size={14} /> Download</button>
              {isPdf(doc) && canDelete(doc) ? <button className="btn btn-outline btn-xs" type="button" title="Put the company sign at the bottom right of the pages" onClick={() => void openSign(doc)}><Stamp size={14} /> Sign</button> : null}
              {canDelete(doc) ? <button className="icon-btn" type="button" title="Delete file (only the person who uploaded it or an admin)" aria-label="Delete file" onClick={() => void removeDoc(doc)}><Trash2 size={15} /></button> : null}
            </div>
          ),
        }))}
      />

      {dragOver && !uploadOpen ? <div className="docs-drop" aria-hidden="true"><Upload size={36} /><strong>Drop the files to upload</strong></div> : null}

      {uploadOpen ? (
        <Modal title="Upload files" subtitle="Documents" size="md" onClose={() => { if (!uploading) setUploadOpen(false) }} onSubmit={runUpload}
          saving={uploading} saveLabel={uploading ? 'Uploading…' : `Upload${uploadRows.length ? ` ${uploadRows.filter((r) => r.status !== 'done').length}` : ''}`}
          saveDisabled={uploading || !uploadRows.some((r) => r.status === 'waiting' || (r.status === 'failed' && !r.error?.startsWith('Bigger')))}>
          <div className={`docs-dropzone${dragOver ? ' over' : ''}`} onClick={() => fileInput.current?.click()} role="button" tabIndex={0}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') fileInput.current?.click() }}>
            <input ref={fileInput} type="file" multiple hidden onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = '' }} />
            <Upload size={26} />
            <strong>Drop files here, or click to choose</strong>
            <small>PDF, Word, Excel, pictures, drawings… up to {MAX_MB} MB each</small>
          </div>
          {uploadRows.length ? (
            <ul className="docs-upload-list">
              {uploadRows.map((r, i) => (
                <li key={`${r.file.name}-${i}`}>
                  <FileIcon size={15} color={extColor(r.file.name.split('.').pop())} />
                  <input value={r.title} disabled={r.status === 'done' || uploading} aria-label="Name"
                    onChange={(e) => setUploadRows((prev) => prev.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
                  <small>{humanSize(r.file.size)}</small>
                  <span className={`docs-upload-status docs-upload-status--${r.status}`} title={r.error}>{r.status === 'failed' ? r.error ?? 'Failed' : r.status === 'done' ? 'Done' : r.status === 'uploading' ? 'Uploading…' : ''}</span>
                  {r.status !== 'uploading' && r.status !== 'done' && !uploading ? (
                    <button type="button" className="icon-btn" title="Remove" onClick={() => setUploadRows((prev) => prev.filter((_, j) => j !== i))}><X size={14} /></button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
          <label className="form-field" style={{ marginTop: 12 }}><span>Note</span><input value={uploadDesc} onChange={(e) => setUploadDesc(e.target.value)} placeholder="Optional, for all these files" /></label>
        </Modal>
      ) : null}

      {signing ? (
        <Modal title={`Sign · ${signing.doc.title}`} subtitle={`${signing.doc.file_name}${signing.pages ? ` · ${signing.pages} page${signing.pages === 1 ? '' : 's'}` : ''}`} size="sm" onClose={() => { if (!signBusy) setSigning(null) }}
          footer={<div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-outline" disabled={signBusy} onClick={() => setSigning(null)}>Cancel</button>
            <button type="button" className="btn btn-primary" disabled={signBusy || !signing.bytes} onClick={() => void saveSigned()}><Stamp size={15} /> {signBusy ? 'Signing…' : 'Sign and save'}</button>
          </div>}>
          {signing.error ? <p className="error-banner">{signing.error}</p>
            : !signing.bytes ? <p className="text-muted">Opening…</p>
            : (
              <div style={{ display: 'grid', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <img src={SEAL_URL} alt="Company sign and seal" style={{ height: 54, border: '1px solid #e5e7eb', borderRadius: 8, padding: 4, background: '#fff' }} />
                  <span className="text-muted" style={{ fontSize: '0.84rem' }}>NCS LLP sign and seal, put at the bottom right of the pages.</span>
                </div>
                <strong style={{ fontSize: '0.86rem' }}>Which pages?</strong>
                <PageChoiceField name="sign-pages" kind={pageKind} list={pageList} onKind={setPageKind} onList={setPageList} />
                <p className="text-muted" style={{ margin: 0, fontSize: '0.8rem' }}>The signed file is saved as the newest version; the one without the sign stays in its version history.</p>
              </div>
            )}
        </Modal>
      ) : null}

      {merge ? (
        <Modal title="Merge PDFs" subtitle={`${merge.docs.length} files, joined in this order`} size="sm" onClose={() => { if (!mergeBusy) setMerge(null) }}
          footer={<div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-outline" disabled={mergeBusy} onClick={() => setMerge(null)}>Cancel</button>
            <button type="button" className="btn btn-primary" disabled={mergeBusy} onClick={() => void saveMerge()}><Combine size={15} /> {mergeBusy ? 'Merging…' : 'Merge and save'}</button>
          </div>}>
          <div style={{ display: 'grid', gap: 10 }}>
            <ol style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 6 }}>
              {merge.docs.map((d, i) => (
                <li key={d.id}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={d.file_name}>{d.title}</span>
                    <button type="button" className="icon-btn" title="Move up" disabled={i === 0} onClick={() => moveMerge(i, -1)}><ArrowUp size={14} /></button>
                    <button type="button" className="icon-btn" title="Move down" disabled={i === merge.docs.length - 1} onClick={() => moveMerge(i, 1)}><ArrowDown size={14} /></button>
                  </div>
                </li>
              ))}
            </ol>
            <label className="form-field"><span>Name of the merged file</span><input value={merge.title} maxLength={255} onChange={(e) => setMerge({ ...merge, title: e.target.value })} /></label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontWeight: 600 }}>
              <input type="checkbox" checked={merge.sign} onChange={(e) => setMerge({ ...merge, sign: e.target.checked })} /> Put the company sign
              <img src={SEAL_URL} alt="" style={{ height: 28 }} />
            </label>
            {merge.sign ? <div style={{ display: 'grid', gap: 8, paddingLeft: 24 }}><PageChoiceField name="merge-pages" kind={pageKind} list={pageList} onKind={setPageKind} onList={setPageList} /></div> : null}
            <p className="text-muted" style={{ margin: 0, fontSize: '0.8rem' }}>Saved as a new file in Documents; the files it was made from stay as they are.</p>
          </div>
        </Modal>
      ) : null}

      {preview ? (
        <Modal title={preview.doc.title} subtitle={`${preview.doc.file_name} · ${humanSize(preview.doc.file_size)}`} size="xl" onClose={closePreview}
          footer={<div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-outline" onClick={closePreview}>Close</button>
            <button type="button" className="btn btn-primary" onClick={() => void download(preview.doc)}><Download size={15} /> Download</button>
          </div>}>
          <div className="docs-preview">
            {preview.error ? <p className="error-banner">{preview.error}</p>
              : !preview.url ? <p className="text-muted">Opening…</p>
              : preview.doc.file_type?.startsWith('image/') ? <img src={preview.url} alt={preview.doc.title} />
              : preview.doc.file_type === 'application/pdf' || preview.doc.file_type?.startsWith('text/') ? <iframe src={preview.url} title={preview.doc.title} />
              : (
                <div className="docs-preview__none">
                  <FileIcon size={56} color={extColor(preview.doc.file_extension)} />
                  <p>This kind of file opens in its own program. Download it to open.</p>
                </div>
              )}
          </div>
        </Modal>
      ) : null}
    </div>
  )
}
