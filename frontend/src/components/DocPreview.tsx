import { Modal } from './Modal'
import { ScaledPreview } from './ScaledPreview'

/** Look at a document that is not approved yet (it is marked NOT APPROVED and does not print) */
export function DocPreview({ title, subtitle, html, onClose }: { title: string; subtitle: string; html: string; onClose: () => void }) {
  return (
    <Modal title={title} subtitle={`${subtitle} · not approved yet`} onClose={onClose} size="lg" footer={null}>
      <ScaledPreview title={title} html={html} />
    </Modal>
  )
}
