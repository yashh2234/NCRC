import { useEffect, useState } from 'react'
import { ExternalLink, Inbox, MailCheck } from 'lucide-react'
import { Modal } from './Modal'
import { mailApi, type DocumentMail, type SentDocType } from '../lib/mail'
import { mailOpenUrl, mailSearchUrl } from '../lib/mailTab'

/** Beside a record's Mail button: the number of mails sent from it; opens their list */
export function SentMailsButton({ type, id, count, title }: { type: SentDocType; id: number; count: number | undefined; title: string }) {
  const [open, setOpen] = useState(false)
  if (!count) return null
  return (
    <>
      <button type="button" className="icon-button sent-mails-btn" title={`${count} mail${count > 1 ? 's' : ''} sent: open to reply`} aria-label={`Mails sent for ${title}`} onClick={() => setOpen(true)}>
        <MailCheck size={16} /><small>{count}</small>
      </button>
      {open ? <SentMailsModal type={type} id={id} title={title} onClose={() => setOpen(false)} /> : null}
    </>
  )
}

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }) : '')
const bareSubject = (s: string) => s.replace(/^\s*((re|fwd?)\s*:\s*)+/i, '').trim()

/** The mails sent from one record: open one in Mail in this tab (its conversation, to reply; Back returns to the record), or see the replies in the Inbox */
export function SentMailsModal({ type, id, title, onClose }: { type: SentDocType; id: number; title: string; onClose: () => void }) {
  const [rows, setRows] = useState<DocumentMail[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    mailApi.forDocument(type, id).then(setRows).catch((e: Error) => setError(e.message))
  }, [type, id])

  return (
    <Modal title="Mails sent" subtitle={title} size="lg" onClose={onClose} footer={null}>
      {error ? <p className="hr-error">{error}</p> : rows === null ? <p className="hr-muted">Loading…</p> : rows.length === 0 ? <p className="hr-muted">No mail has been sent from this yet.</p> : (
        <div className="sent-mails">
          {rows.map((m) => (
            <div key={m.id} className="sent-mails__row">
              <div className="sent-mails__text">
                <strong>{m.subject || '(no subject)'}</strong>
                <span>To: {m.to || '-'}</span>
                <small>{when(m.sent_at)}{m.by ? ` · by ${m.by}` : ''}</small>
              </div>
              <div className="sent-mails__actions">
                <button type="button" className="btn btn-outline" disabled={!m.can_open} title={m.can_open ? 'Opens this mail in Mail: Reply / Reply all' : 'Sent from another mail account'}
                  onClick={() => window.location.assign(mailOpenUrl(m.message_id))}><ExternalLink size={14} /> Open & reply</button>
                <button type="button" className="btn btn-outline" title="The Inbox searched for this subject: the client's replies"
                  onClick={() => window.location.assign(mailSearchUrl(bareSubject(m.subject)))}><Inbox size={14} /> Replies</button>
              </div>
            </div>
          ))}
          <p className="hr-muted" style={{ margin: '4px 0 0', fontSize: '.8rem' }}>A reply written from Mail to one of these is listed here too.</p>
        </div>
      )}
    </Modal>
  )
}
