/** Drafts of forms kept on this device: see components/FormDraft (useFormDraft) */
const PREFIX = 'ncrc-draft:'
const KEEP_DAYS = 14
const MAX_SIZE = 400_000

export interface StoredDraft<T> { v: T; at: number }

export const draftStorageKey = (userId: number | string, key: string) => `${PREFIX}${userId}:${key}`

export function readDraft<T>(name: string): StoredDraft<T> | null {
  try {
    const raw = window.localStorage.getItem(name)
    if (!raw) return null
    const s = JSON.parse(raw) as StoredDraft<T>
    if (!s || typeof s.at !== 'number' || Date.now() - s.at > KEEP_DAYS * 86400000) { window.localStorage.removeItem(name); return null }
    return s
  } catch { return null }
}

export function writeDraft(name: string, json: string): void {
  try {
    if (json.length > MAX_SIZE) return
    window.localStorage.setItem(name, `{"at":${Date.now()},"v":${json}}`)
  } catch { /* storage full or blocked: no draft */ }
}

export function removeDraft(name: string): void {
  try { window.localStorage.removeItem(name) } catch { /* ignore */ }
}

/** Old drafts (over 14 days) are removed once when the app starts */
export function sweepOldDrafts(): void {
  try {
    for (let i = window.localStorage.length - 1; i >= 0; i--) {
      const k = window.localStorage.key(i)
      if (k?.startsWith(PREFIX)) readDraft(k)
    }
  } catch { /* ignore */ }
}

