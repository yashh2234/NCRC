import { useState } from 'react'
import { MessageSquare, Send } from 'lucide-react'
import type { PmcComment } from '../lib/pmc'
import { dateTimeOf } from '../lib/time'

/**
 * Comments under an approved DPR (client portal): the client asks, the project's team answers. Both sides see the
 * same thread; each new comment sends the other side a bell and phone notice.
 */
export function PmcComments({ comments, onSend, intro, clientView = false }: {
  comments: PmcComment[]
  onSend: (body: string) => Promise<void>
  /** One line under the heading */
  intro?: string
  /** The client's own screen: their comments on the right */
  clientView?: boolean
}) {
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)

  const send = async () => {
    const body = text.trim()
    if (!body) return
    setSending(true)
    try {
      await onSend(body)
      setText('')
    } catch (e) {
      window.alert((e as Error).message || 'Could not send the comment')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="pmc-comments-box" style={{ background: '#fff', border: '1px solid rgba(0,0,0,0.09)', borderRadius: 8, padding: 16, marginBottom: 16 }}>
      <h3 style={{ margin: '0 0 4px', fontSize: '0.98rem', color: '#0b2a63', display: 'flex', alignItems: 'center', gap: 6 }}>
        <MessageSquare size={17} /> Comments{comments.length ? ` (${comments.length})` : ''}
      </h3>
      {intro ? <p style={{ margin: '0 0 12px', fontSize: '0.8rem', color: '#64748b' }}>{intro}</p> : <div style={{ height: 8 }} />}
      {comments.length === 0 ? <p style={{ fontSize: '0.86rem', color: '#94a3b8', margin: '0 0 12px' }}>No comments yet.</p> : (
        <div style={{ display: 'grid', gap: 8, marginBottom: 12 }}>
          {comments.map((c) => {
            const mine = clientView ? c.client : !c.client
            return (
              <div key={c.id} style={{
                justifySelf: mine ? 'end' : 'start', maxWidth: '85%', padding: '8px 12px', borderRadius: 12,
                background: c.client ? '#eef2fb' : '#f0fdf4', border: `1px solid ${c.client ? '#c7d2fe' : '#bbf7d0'}`,
              }}>
                <div style={{ fontSize: '0.74rem', color: '#64748b', marginBottom: 2 }}>
                  <b style={{ color: '#334155' }}>{c.name || (c.client ? 'Client' : 'Namotech')}</b>{clientView ? '' : c.client ? ' · Client' : ' · Namotech'}
                  {c.created_at ? ` · ${dateTimeOf(new Date(c.created_at))}` : ''}
                </div>
                <div style={{ whiteSpace: 'pre-wrap', fontSize: '0.9rem', color: '#0f172a', overflowWrap: 'anywhere' }}>{c.body}</div>
              </div>
            )
          })}
        </div>
      )}
      <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
        <textarea className="input" rows={2} maxLength={2000} value={text} placeholder={clientView ? 'Write a comment or question to the team' : 'Write a reply to the client'}
          onChange={(e) => setText(e.target.value)} style={{ flex: 1, minWidth: 0, resize: 'vertical' }} />
        <button type="button" className="btn btn-primary" disabled={sending || !text.trim()} onClick={() => void send()}>
          <Send size={15} /> {sending ? 'Sending…' : 'Send'}
        </button>
      </div>
    </div>
  )
}
