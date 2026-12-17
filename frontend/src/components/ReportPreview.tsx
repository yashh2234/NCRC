import { useEffect, useState } from 'react'
import { CheckCircle2, Pencil } from 'lucide-react'
import { Modal } from './Modal'
import { ScaledPreview } from './ScaledPreview'
import { api } from '../lib/api'
import { buildReportHtml } from '../lib/reportPrint'

/**
 * A lab report that is not approved yet: looked at in the app, not printed.
 * Approvers get Approve in the window; printing comes after approval.
 */
export function ReportPreview({ type, reportId, uid, onClose, onApprove, onEdit, busy = false }: {
  type: string; reportId: number; uid: string | null | undefined; onClose: () => void; onApprove?: () => void
  /** Correct it first: opens the Reports page (the phone's Approvals) */
  onEdit?: () => void
  busy?: boolean
}) {
  const [html, setHtml] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    api.reportDetail(type, reportId)
      .then(({ report, details }) => { if (live) setHtml(buildReportHtml(type, report as Record<string, unknown>, details as Array<Record<string, unknown>>)) })
      .catch((e: Error) => { if (live) setError(e.message || 'Could not open the report') })
    return () => { live = false }
  }, [type, reportId])

  return (
    <Modal title={`Lab report ${uid ?? ''}`} subtitle="Preview · not approved yet" size="xl" onClose={onClose}
      footer={<div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" className="btn btn-outline" onClick={onClose}>Close</button>
        {onEdit ? <button type="button" className="btn btn-outline" onClick={onEdit}><Pencil size={15} /> Edit</button> : null}
        {onApprove ? <button type="button" className="btn btn-success" disabled={busy || !html} onClick={onApprove}><CheckCircle2 size={15} /> {busy ? 'Approving…' : 'Approve'}</button> : null}
      </div>}>
      {error ? <p className="error-banner">{error}</p> : html ? <ScaledPreview title={`Lab report ${uid ?? ''}`} html={html} height={640} /> : <p className="text-muted">Opening…</p>}
    </Modal>
  )
}
