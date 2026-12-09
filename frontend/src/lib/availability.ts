/** Who cannot be given work now: on leave, or (for tasks) not checked in yet. Super admins may still pick them. */
import { useEffect, useState } from 'react'
import { request } from './api'

export interface Blocked { status: 'leave' | 'absent' | 'not_in' | 'on_site'; label: string }
export type BlockedMap = Record<number, Blocked>

/** checkin: tasks also need the person checked in today. to: leave on any day from date to to (a visit) */
export function useAvailability({ date, to, checkin = false, enabled = true }: { date?: string; to?: string; checkin?: boolean; enabled?: boolean } = {}): BlockedMap {
  const [map, setMap] = useState<BlockedMap>({})
  useEffect(() => {
    if (!enabled) return
    let live = true
    const qs = new URLSearchParams()
    if (date) qs.set('date', date)
    if (to && to !== date) qs.set('to', to)
    if (checkin) qs.set('checkin', '1')
    request<{ data: BlockedMap }>(`/users/availability?${qs}`).then((r) => { if (live) setMap(r.data ?? {}) }).catch(() => { if (live) setMap({}) })
    return () => { live = false }
  }, [date, to, checkin, enabled])
  return map
}

/** Picking a blocked person: others are stopped, a Super admin is warned and may go on */
export function mayPick(name: string, blocked: Blocked | undefined, canOverride: boolean): boolean {
  if (!blocked) return true
  if (!canOverride) {
    window.alert(`${name} cannot be given work now: ${blocked.label.toLowerCase()}.`)
    return false
  }
  return window.confirm(`${name} is ${blocked.label.toLowerCase()}. Give it to them anyway?`)
}
