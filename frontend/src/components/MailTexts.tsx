import { useEffect, useState } from 'react'
import { MessageSquareText, Plus, Trash2 } from 'lucide-react'
import { mailApi, type MailText } from '../lib/mail'

interface MailTextsProps {
  /** The selected text, or what was typed above the signature */
  getTyped: () => string
  onInsert: (html: string) => void
}

/** Ready-made replies: one click puts a saved text in the mail; loaded when the list is opened */
export function MailTexts({ getTyped, onInsert }: MailTextsProps) {
  const [open, setOpen] = useState(false)
  const [texts, setTexts] = useState<MailText[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const show = () => {
    setOpen(true)
    if (texts) return
    setError('')
    mailApi.texts().then(setTexts).catch((e: Error) => setError(e.message))
  }

  const save = async () => {
    const html = getTyped()
    if (!html) { window.alert('Write the text in the mail first (or select a part of it), then save it here.'); return }
    const name = window.prompt('Name for this ready-made reply')?.trim().slice(0, 100)
    if (!name) return
    const same = texts?.find((t) => t.name.toLowerCase() === name.toLowerCase())
    if (same && !window.confirm(`Replace the text of "${same.name}"?`)) return
    try {
      const saved = await mailApi.saveText(same?.name ?? name, html)
      setTexts((list) => [...(list ?? []).filter((t) => t.id !== saved.id), saved].sort((a, b) => a.name.localeCompare(b.name)))
    } catch (e) {
      window.alert((e as Error).message)
    }
  }

  const remove = async (text: MailText) => {
    if (!window.confirm(`Delete the ready-made reply "${text.name}"?`)) return
    try {
      await mailApi.deleteText(text.id)
      setTexts((list) => (list ?? []).filter((t) => t.id !== text.id))
    } catch (e) {
      window.alert((e as Error).message)
    }
  }

  return (
    <span className="gm-menuwrap">
      <button type="button" className="gm-iconbtn" title="Ready-made replies" aria-label="Ready-made replies" aria-haspopup="menu" aria-expanded={open} onClick={() => (open ? setOpen(false) : show())}>
        <MessageSquareText size={18} />
      </button>
      {open ? (
        <>
          <span className="gm-menuscrim" onClick={() => setOpen(false)} />
          <span className="gm-menu gm-menu--up" role="menu" aria-label="Ready-made replies">
            {error ? <span className="gm-menu__note tb-error">{error}</span>
              : !texts ? <span className="gm-menu__note">Loading…</span>
                : !texts.length ? <span className="gm-menu__note">No ready-made replies yet. Write a text in the mail and save it here.</span>
                  : texts.map((t) => (
                    <span key={t.id} className="gm-menu__row">
                      <button type="button" role="menuitem" title={`Put "${t.name}" in the mail`} onClick={() => { setOpen(false); onInsert(t.html) }}><span>{t.name}</span></button>
                      <button type="button" className="gm-menu__del" aria-label={`Delete ${t.name}`} title="Delete" onClick={() => void remove(t)}><Trash2 size={15} /></button>
                    </span>
                  ))}
            <span className="gm-menu__line" />
            <button type="button" role="menuitem" disabled={!texts} onClick={() => void save()}><Plus size={16} /> <span>Save this text as a ready-made reply</span></button>
          </span>
        </>
      ) : null}
    </span>
  )
}
