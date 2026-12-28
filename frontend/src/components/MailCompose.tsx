import { useEffect, useRef, useState } from 'react'
import { useFormDraft } from './FormDraft'
import { EmailChips } from './EmailChips'
import { MailTexts } from './MailTexts'
import { Loader2, Maximize2, Minimize2, Minus, Paperclip, Save, Send, Trash2, X } from 'lucide-react'
import { formatSize, mailApi, type MailAttachment, type OutboxMail } from '../lib/mail'
import { MailEditor, type MailEditorHandle } from './MailEditor'

/** An attachment that stays on the mail server: carried over from a forwarded mail or a saved draft */
export interface KeptAttachment extends MailAttachment { folder: string; uid: number }

export interface MailDraft {
  title: string
  to: string
  cc: string
  bcc: string
  subject: string
  html: string
  kept: KeptAttachment[]
  /** New files already attached, e.g. the PDF of a quotation */
  files?: File[]
  /** This quotation becomes Sent when the mail is out */
  quotationId?: number
  /** The document attached as PDF; the server checks that it is approved */
  doc?: { type: string; id: number }
  replyUid?: number
  replyFolder?: string
  /** Set when it was opened from the Drafts folder */
  draftUid?: number
  /** Path of the Drafts folder, with draftUid */
  draftFolder?: string
  /** Not saved yet: it came back by Undo send */
  unsaved?: boolean
}

interface MailComposeProps {
  draft: MailDraft
  from: string
  onClose: () => void
  /** The mail is in the outbox and goes out in the background; `written` opens it again on Undo */
  onQueued: (mail: OutboxMail, written: MailDraft) => void
  /** The Drafts folder changed */
  onDraftSaved: () => void
}

const MAX_FILE = 20 * 1024 * 1024
/** New files per save; the server refuses a bigger upload */
const MAX_UPLOAD = 22 * 1024 * 1024
const MAX_REQUEST = 24 * 1024 * 1024

/** Saving by itself: this long after the last change, and not more often than the gap (docs/SERVER-LIMITS.md) */
const SAVE_AFTER_MS = 8_000
const SAVE_GAP_MS = 30_000
/** With big attachments every save copies them again */
const SAVE_GAP_BIG_MS = 3 * 60_000
const BIG_FILES = 3 * 1024 * 1024

export function MailCompose({ draft, from, onClose, onQueued, onDraftSaved }: MailComposeProps) {
  const [form, setForm] = useState({ to: draft.to, cc: draft.cc, bcc: draft.bcc, subject: draft.subject })
  const [showCc, setShowCc] = useState(Boolean(draft.cc))
  const [showBcc, setShowBcc] = useState(Boolean(draft.bcc))
  const [files, setFiles] = useState<File[]>(draft.files ?? [])
  const [kept, setKept] = useState(draft.kept)
  const [draftUid, setDraftUid] = useState(draft.draftUid)
  const [draftFolder, setDraftFolder] = useState(draft.draftFolder)
  const [busy, setBusy] = useState<'' | 'send' | 'draft'>('')
  const [progress, setProgress] = useState(0)
  const [dirty, setDirty] = useState(Boolean(draft.unsaved))
  /** Send or close was chosen while the draft was being saved: done right after it */
  const [next, setNext] = useState<'' | 'send' | 'close'>('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const editor = useRef<MailEditorHandle>(null)
  /** Grows with every change, so a save knows whether something was written meanwhile */
  const changes = useRef(0)
  /** The last change the timer below saw, and when */
  const seen = useRef({ changes: 0, at: 0 })
  const savedAt = useRef(0)
  /** The Drafts folder is not what the list shows any more */
  const draftsStale = useRef(false)

  // Mail has its own browser tab: closing it must not lose what was written
  useEffect(() => {
    if (!dirty && !busy) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty, busy])

  /** The text as typed, for the copy kept on this device; a restored copy opens the editor again with it */
  const [html, setHtml] = useState(draft.html)
  const [editorKey, setEditorKey] = useState(0)
  const touch = () => { changes.current += 1; setDirty(true); setNotice(''); setHtml(editor.current?.getHtml() ?? '') }
  // Besides the Drafts folder on the mail server (saved by itself while writing): a copy on this device, for when the
  // server could not be reached or the app was closed before it saved. Files are not kept in it.
  const local = useFormDraft(`mail:${draft.draftUid ?? 'new'}`, { form, html }, (v) => {
    setForm(v.form); setHtml(v.html); setEditorKey((k) => k + 1)
    if (v.form.cc) setShowCc(true)
    if (v.form.bcc) setShowBcc(true)
    changes.current += 1; setDirty(true)
  })
  const set = (key: keyof typeof form, value: string) => { setForm((f) => ({ ...f, [key]: value })); touch() }

  const addFiles = (added: File[]) => {
    const big = added.filter((f) => f.size > MAX_FILE)
    if (big.length) window.alert(`Maximum 20 MB per file. Not added: ${big.map((f) => f.name).join(', ')}`)
    const next = [...files, ...added.filter((f) => f.size <= MAX_FILE)]
    if (next.reduce((s, f) => s + f.size, 0) > MAX_UPLOAD) {
      window.alert('The new files are more than 22 MB together. Save the draft first and then add the rest, or share a link.')
      return
    }
    setFiles(next)
    touch()
  }

  const payload = () => {
    const data = new FormData()
    data.append('to', form.to)
    data.append('cc', form.cc)
    data.append('bcc', form.bcc)
    data.append('subject', form.subject)
    data.append('html', editor.current?.getHtml() ?? '')
    if (draft.replyUid) {
      data.append('reply_uid', String(draft.replyUid))
      data.append('reply_folder', draft.replyFolder ?? 'INBOX')
    }
    if (draftUid) data.append('draft_uid', String(draftUid))
    if (draft.quotationId) data.append('quotation_id', String(draft.quotationId))
    if (draft.doc) {
      data.append('doc_type', draft.doc.type)
      data.append('doc_id', String(draft.doc.id))
    }
    files.forEach((file) => data.append('attachments[]', file))
    kept.forEach((a, i) => {
      data.append(`keep[${i}][folder]`, a.folder)
      data.append(`keep[${i}][uid]`, String(a.uid))
      data.append(`keep[${i}][part]`, a.part)
    })
    return data
  }

  /** Files and the text with its pictures travel together */
  const tooLarge = () => {
    const bytes = files.reduce((sum, f) => sum + f.size, 0) + (editor.current?.getHtml().length ?? 0)
    return bytes > MAX_REQUEST ? `The new files and the pictures in the text are ${formatSize(bytes)} together; ${formatSize(MAX_REQUEST)} can be uploaded at once.` : ''
  }

  /** `auto`: saved by itself while writing, so a problem is only a note and is tried again later */
  const saveDraft = async (auto = false): Promise<boolean> => {
    const problem = tooLarge()
    if (problem) {
      if (auto) setNotice('Not saved by itself: the files are too large together.')
      else setError(`${problem} Remove some files, save the draft, then add them.`)
      return false
    }
    const atStart = changes.current
    const uploaded = files
    savedAt.current = Date.now()
    setBusy('draft')
    setProgress(0)
    if (!auto) setError('')
    try {
      const saved = await mailApi.saveDraft(payload(), setProgress)
      // Everything attached now lives in the saved draft
      if (saved.uid) {
        const uid = saved.uid
        setDraftUid(uid)
        setDraftFolder(saved.folder)
        setKept(saved.attachments.map((a) => ({ ...a, folder: saved.folder, uid })))
        setFiles((now) => now.filter((f) => !uploaded.includes(f)))
      }
      if (changes.current === atStart) { setDirty(false); local.clear() }
      setNotice('Draft saved.')
      if (auto) draftsStale.current = true
      else { draftsStale.current = false; onDraftSaved() }
      return true
    } catch (err) {
      if (auto) setNotice('Draft not saved yet. Trying again soon.')
      else setError((err as Error).message)
      return false
    } finally {
      setBusy('')
    }
  }

  // Looks every few seconds whether there is something to save; the server is asked only then
  const autoSave = useRef<() => void>(() => undefined)
  useEffect(() => {
    autoSave.current = () => {
      if (!dirty || busy || next) return
      const now = Date.now()
      if (seen.current.changes !== changes.current) seen.current = { changes: changes.current, at: now }
      const attached = [...files, ...kept].reduce((sum, a) => sum + a.size, 0)
      if (now - seen.current.at < SAVE_AFTER_MS || now - savedAt.current < (attached > BIG_FILES ? SAVE_GAP_BIG_MS : SAVE_GAP_MS)) return
      void saveDraft(true)
    }
  })
  useEffect(() => {
    const timer = window.setInterval(() => autoSave.current(), 2000)
    return () => window.clearInterval(timer)
  }, [])

  const sendNow = async () => {
    const problem = tooLarge()
    if (problem) { setError(`${problem} Remove some files, save the draft, add them and then send.`); return }
    setBusy('send')
    setProgress(0)
    setError('')
    const written: MailDraft = { ...draft, ...form, html: editor.current?.getHtml() ?? '', files, kept, draftUid, draftFolder, unsaved: true }
    try {
      const queued = await mailApi.send(payload(), setProgress)
      local.clear()
      onQueued(queued, written)
    } catch (err) {
      setError((err as Error).message)
      setBusy('')
    }
  }

  const leave = () => {
    if (draftsStale.current) onDraftSaved()
    onClose()
  }

  /** Closing keeps what was written, as in Gmail; if it cannot be saved the window stays */
  const closeNow = async () => {
    if (!dirty) leave()
    else if (await saveDraft()) onClose()
  }

  useEffect(() => {
    if (!next || busy) return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNext('')
    void (next === 'send' ? sendNow() : closeNow())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [next, busy])

  const send = (e: React.FormEvent) => {
    e.preventDefault()
    if (busy === 'send' || next) return
    if (!form.subject.trim() && !window.confirm('Send this message without a subject?')) return
    setNext('send')
  }

  const close = () => { if (busy !== 'send' && !next) setNext('close') }

  const discard = async () => {
    if (busy) return
    if (!draftUid || !draftFolder) {
      if (!dirty || window.confirm('Discard this mail?')) { local.clear(); leave() }
      return
    }
    if (!window.confirm('Discard this mail? Its draft goes to Trash.')) return
    setBusy('draft')
    try {
      await mailApi.remove(draftFolder, draftUid)
      local.clear()
      onDraftSaved()
      onClose()
    } catch (err) {
      setError(`The draft could not be discarded: ${(err as Error).message}`)
      setBusy('')
    }
  }

  const [mode, setMode] = useState<'normal' | 'min' | 'max'>('normal')
  const title = form.subject.trim() || draft.title
  const field = (id: 'to' | 'cc' | 'bcc', label: string, props: { placeholder?: string; autoFocus?: boolean; required?: boolean } = {}, after?: React.ReactNode) => (
    <div className="gm-compose__field">
      <label htmlFor={`gm-${id}`}>{label}</label>
      <EmailChips id={`gm-${id}`} className="gm-compose__chips" value={form[id]} onChange={(v) => set(id, v)} {...props} />
      {after}
    </div>
  )

  return (
    <>
      {mode === 'max' ? <div className="gm-compose-backdrop" onClick={() => setMode('normal')} /> : null}
      <form className={`gm-compose gm-compose--${mode}`} onSubmit={send} role="dialog" aria-label={title}>
        <header className="gm-compose__head" onClick={() => setMode(mode === 'min' ? 'normal' : 'min')}>
          <span className="gm-compose__title">{title}</span>
          <button type="button" aria-label={mode === 'min' ? 'Open' : 'Minimise'} title={mode === 'min' ? 'Open' : 'Minimise'}
            onClick={(e) => { e.stopPropagation(); setMode(mode === 'min' ? 'normal' : 'min') }}><Minus size={16} /></button>
          <button type="button" aria-label={mode === 'max' ? 'Exit full screen' : 'Full screen'} title={mode === 'max' ? 'Exit full screen' : 'Full screen'}
            onClick={(e) => { e.stopPropagation(); setMode(mode === 'max' ? 'normal' : 'max') }}>{mode === 'max' ? <Minimize2 size={14} /> : <Maximize2 size={14} />}</button>
          <button type="button" aria-label="Close" title="Save & close"
            onClick={(e) => { e.stopPropagation(); setMode('normal'); close() }}><X size={16} /></button>
        </header>

        <div className="gm-compose__body">
          {error ? <p className="gm-compose__error" role="alert">{error}</p> : null}
          {local.banner}
          <div className="gm-compose__field gm-compose__field--from"><label>From</label><span>{from}</span></div>
          {field('to', 'To', { required: true, placeholder: 'Recipients', autoFocus: !draft.to }, (
            <span className="gm-compose__toggles">
              {!showCc ? <button type="button" onClick={() => setShowCc(true)}>Cc</button> : null}
              {!showBcc ? <button type="button" onClick={() => setShowBcc(true)}>Bcc</button> : null}
            </span>
          ))}
          {showCc ? field('cc', 'Cc') : null}
          {showBcc ? field('bcc', 'Bcc') : null}
          <div className="gm-compose__field">
            <input aria-label="Subject" placeholder="Subject" value={form.subject} onChange={(e) => set('subject', e.target.value)} />
          </div>
          <div className="gm-compose__editor">
            <MailEditor key={editorKey} ref={editor} initialHtml={html} autoFocus={Boolean(draft.to)} onChange={touch} />
          </div>
          {files.length || kept.length ? (
            <div className="gm-compose__files">
              {kept.map((a) => (
                <span key={`${a.uid}-${a.part}`} className="gm-filechip">
                  <Paperclip size={13} /> <span>{a.name}</span> <small>{formatSize(a.size)}</small>
                  <button type="button" aria-label={`Remove ${a.name}`} disabled={Boolean(busy)} onClick={() => { setKept(kept.filter((k) => k !== a)); touch() }}><X size={13} /></button>
                </span>
              ))}
              {files.map((file, i) => (
                <span key={`${file.name}-${i}`} className="gm-filechip">
                  <Paperclip size={13} /> <span>{file.name}</span> <small>{formatSize(file.size)}</small>
                  <button type="button" aria-label={`Remove ${file.name}`} disabled={Boolean(busy)} onClick={() => { setFiles(files.filter((_, j) => j !== i)); touch() }}><X size={13} /></button>
                </span>
              ))}
            </div>
          ) : null}
        </div>

        <footer className="gm-compose__foot">
          <button type="submit" className="gm-send" disabled={busy === 'send' || Boolean(next)}>
            {next === 'send' ? 'Sending…' : busy === 'send' ? (progress < 100 ? `Uploading ${progress}%` : 'Sending…') : <><Send size={15} /> Send</>}
          </button>
          <label className="gm-iconbtn" title="Attach files" aria-label="Attach files">
            <Paperclip size={18} />
            <input type="file" multiple hidden onChange={(e) => { addFiles(Array.from(e.target.files ?? [])); e.target.value = '' }} />
          </label>
          <MailTexts getTyped={() => editor.current?.getTyped() ?? ''} onInsert={(html) => editor.current?.insert(html)} />
          <button type="button" className="gm-iconbtn" title="Save draft" aria-label="Save draft" onClick={() => void saveDraft()} disabled={Boolean(busy)}>
            {busy === 'draft' ? <Loader2 size={18} className="tb-spin" /> : <Save size={18} />}
          </button>
          <span className="gm-compose__notice">{busy === 'draft' ? (progress < 100 ? `Saving… ${progress}%` : 'Saving…') : notice}</span>
          <span className="tb-spacer" />
          <button type="button" className="gm-iconbtn" title="Discard" aria-label="Discard" onClick={() => void discard()} disabled={Boolean(busy)}><Trash2 size={18} /></button>
        </footer>
      </form>
    </>
  )
}
