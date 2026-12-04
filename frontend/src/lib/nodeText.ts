import { isValidElement, type ReactNode } from 'react'

/**
 * The text a table cell shows, for export and search: walks React elements down to their strings.
 * Buttons and form controls (row actions) are left out; a `data-export` prop wins over the children.
 */
export function nodeText(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return ''
  if (typeof node === 'string') return node
  if (typeof node === 'number' || typeof node === 'bigint') return String(node)
  if (Array.isArray(node)) return node.map(nodeText).join('').replace(/\s+/g, ' ').trim()
  if (isValidElement(node)) {
    const props = node.props as Record<string, unknown>
    if (typeof props['data-export'] === 'string' || typeof props['data-export'] === 'number') return String(props['data-export'])
    if (node.type === 'button' || node.type === 'svg' || node.type === 'input' || node.type === 'select' || node.type === 'textarea') return ''
    if (node.type === 'br') return '\n'
    const inner = nodeText(props.children as ReactNode)
    // Block elements on their own line
    return node.type === 'div' || node.type === 'p' || node.type === 'li' ? `${inner}\n` : inner
  }
  return ''
}

/** nodeText with line breaks tidied */
export function cellText(node: ReactNode): string {
  return nodeText(node).split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n')
}
