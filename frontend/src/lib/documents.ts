import { BASE_URL, getToken, request } from './api'

/** Documents page: office files kept in folders (private: opened only with a login) */

export interface DocFolder {
  id: number
  name: string
  slug: string
  description: string | null
  documents_count: number
  children: DocFolder[]
}

export interface DocFile {
  id: number
  title: string
  description: string | null
  file_name: string
  file_type: string | null
  file_extension: string | null
  file_size: number
  tags: string | null
  category_id: number | null
  created_at: string | null
  updated_at?: string | null
  category?: { id: number; name: string } | null
  created_by?: { id: number; name: string } | null
  latest_version?: { version_number: number } | null
}

export interface DocVersion {
  id: number
  version_number: number
  file_name: string
  file_size: number
  change_notes: string | null
  created_at: string | null
  created_by?: { id: number; name: string } | null
}

export interface DocFilters { search: string; createdBy: string; kind: string; from: string; to: string }

/** Folder that holds the attachments of client registrations (made by the registration screens) */
export const REGISTRATION_FOLDER = 'Client Registrations'

async function sendForm<T>(path: string, form: FormData): Promise<T> {
  const token = getToken()
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: form,
  })
  const payload = await res.json().catch(() => ({}))
  if (!res.ok) {
    const first = payload?.errors ? Object.values(payload.errors as Record<string, string[]>)[0]?.[0] : null
    throw new Error(first || payload?.message || (res.status === 413 ? 'The file is too big.' : 'Upload failed'))
  }
  return payload as T
}

async function fetchBlob(path: string): Promise<Blob> {
  const token = getToken()
  const res = await fetch(`${BASE_URL}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
  if (!res.ok) {
    const payload = await res.json().catch(() => ({}))
    throw new Error(payload?.message || 'The file could not be opened.')
  }
  return res.blob()
}

export const docsApi = {
  folders: () => request<DocFolder[]>('/documents/categories/tree'),
  createFolder: (name: string, parentId: number | null) =>
    request<DocFolder>('/documents/categories', { method: 'POST', body: JSON.stringify({ name, parent_id: parentId }) }),
  renameFolder: (id: number, name: string) =>
    request<DocFolder>(`/documents/categories/${id}`, { method: 'PUT', body: JSON.stringify({ name }) }),
  deleteFolder: (id: number) => request<null>(`/documents/categories/${id}`, { method: 'DELETE' }),

  /** Office files only (not the attachments of registrations and jobs) */
  list(f: DocFilters) {
    const qs = new URLSearchParams({ per_page: '500', office: '1' })
    if (f.search) qs.set('search', f.search)
    if (f.createdBy) qs.set('created_by', f.createdBy)
    if (f.kind) qs.set('kind', f.kind)
    if (f.from) qs.set('from', f.from)
    if (f.to) qs.set('to', f.to)
    return request<{ data: DocFile[]; total: number }>(`/documents?${qs}`)
  },
  show: (id: number) => request<DocFile & { versions: DocVersion[] }>(`/documents/${id}`),
  upload(file: File, meta: { title?: string; description?: string; tags?: string; folderId: number | null }) {
    const form = new FormData()
    form.append('file', file)
    form.append('title', (meta.title || file.name.replace(/\.[^.]+$/, '')).slice(0, 255))
    form.append('private', '1')
    if (meta.description) form.append('description', meta.description)
    if (meta.tags) form.append('tags', meta.tags)
    if (meta.folderId) form.append('category_id', String(meta.folderId))
    return sendForm<DocFile>('/documents', form)
  },
  newVersion(id: number, file: File, notes: string) {
    const form = new FormData()
    form.append('file', file)
    if (notes) form.append('change_notes', notes)
    return sendForm<DocVersion>(`/documents/${id}/versions`, form)
  },
  update: (id: number, data: { title: string; description: string | null; tags: string | null; category_id: number | null }) =>
    request<DocFile>(`/documents/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  remove: (id: number) => request<null>(`/documents/${id}`, { method: 'DELETE' }),

  previewBlob: (id: number) => fetchBlob(`/documents/${id}/preview`),
  async download(id: number, name: string, versionId?: number) {
    const blob = await fetchBlob(`/documents/${id}/download${versionId ? `/${versionId}` : ''}`)
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = name
    document.body.appendChild(a)
    a.click()
    a.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 10000)
  },
}

export function humanSize(bytes: number) {
  const u = ['B', 'KB', 'MB', 'GB']
  let i = 0
  let b = bytes || 0
  while (b >= 1024 && i < u.length - 1) { b /= 1024; i++ }
  return `${i ? b.toFixed(1) : b} ${u[i]}`
}

/** Flat list of a folder tree, with depth, for dropdowns */
export function flatFolders(nodes: DocFolder[], depth = 0): Array<DocFolder & { depth: number }> {
  return nodes.flatMap((n) => [{ ...n, depth }, ...flatFolders(n.children ?? [], depth + 1)])
}
