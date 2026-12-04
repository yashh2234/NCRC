import { useCallback, useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react'
import { File as FileIcon, Upload, Search, Trash2, Download, Eye, X, MoreHorizontal } from 'lucide-react'
import { DataTable } from '../components/DataTable'
import { Modal } from '../components/Modal'
import { Dropdown } from '../components/Dropdown'
import { DateRangeFilter } from '../components/DateRangeFilter'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { showSaved } from '../lib/toast'
import { docsApi, humanSize, type DocFile, type DocFilters } from '../lib/documents'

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
  const [options, setOptions] = useState<DocFile | null>(null)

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
  const removeDoc = async (doc: DocFile) => {
    if (!window.confirm(`Delete “${doc.title}”? This cannot be undone.`)) return
    try { await docsApi.remove(doc.id); setOptions(null); showSaved('File deleted'); await loadDocs() }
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
        toolbarAfterExport={<button type="button" className="btn btn-primary btn-sm" onClick={() => openUpload()}><Upload size={14} /> Upload</button>}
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
              {canDelete(doc) ? <button className="icon-btn" type="button" title="More" aria-label="More" onClick={() => setOptions(doc)}><MoreHorizontal size={15} /></button> : null}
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

      {options ? (
        <Modal title={options.title} subtitle={`${options.file_name} · ${humanSize(options.file_size)} · uploaded by ${options.created_by?.name ?? '-'} on ${fmtDate(options.created_at)}`} size="sm" onClose={() => setOptions(null)}
          footer={<div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-outline" onClick={() => setOptions(null)}>Close</button>
            <button type="button" className="btn btn-danger" onClick={() => void removeDoc(options)}><Trash2 size={15} /> Delete file</button>
          </div>}>
          <p className="text-muted" style={{ margin: 0 }}>Delete this file if it was uploaded by mistake. Only the person who uploaded it or an administrator can delete it.</p>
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
