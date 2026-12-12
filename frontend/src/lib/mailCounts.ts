import { useEffect, useState } from 'react'
import { mailApi, type SentDocType } from './mail'

/** How many mails were sent from each record of a list ({} without Mail access) */
export function useMailCounts(type: SentDocType, ids: number[]): Record<number, number> {
  const [counts, setCounts] = useState<Record<number, number>>({})
  const key = ids.join(',')
  useEffect(() => {
    if (!key) return
    let live = true
    mailApi.documentCounts(type, key.split(',').map(Number))
      .then((c) => { if (live) setCounts(Object.fromEntries(Object.entries(c).map(([id, n]) => [Number(id), Number(n)]))) })
      .catch(() => { /* no Mail access: no counts */ })
    return () => { live = false }
  }, [type, key])
  return counts
}

