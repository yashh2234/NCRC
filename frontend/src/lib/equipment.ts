import { request } from './api'

export type EquipmentStatus = 'working' | 'under_repair' | 'out_of_service'

export interface Equipment {
  id: number
  code: string | null
  name: string
  /** Nos. of it (Cube Moulde: 12) */
  qty: number
  agency_name: string | null
  mobile_no: string | null
  location: string | null
  purchase_date: string | null
  status: EquipmentStatus
  remarks: string | null
  /** The day it went out of the office, and the day it came back in */
  out_date: string | null
  in_date: string | null
}

export type EquipmentInput = Pick<Equipment, 'code' | 'name' | 'qty' | 'agency_name' | 'mobile_no' | 'location' | 'out_date' | 'in_date' | 'remarks'>

export const STATUS_LABELS: Record<EquipmentStatus, { label: string; color: string }> = {
  working: { label: 'Working', color: '#16a34a' },
  under_repair: { label: 'Under repair', color: '#d97706' },
  out_of_service: { label: 'Out of service', color: '#64748b' },
}

export const equipmentApi = {
  list: () => request<{ data: Equipment[]; today: string; people: Array<{ id: number; name: string }> }>('/equipment'),
  create: (data: EquipmentInput) => request<{ data: Equipment }>('/equipment', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: number, data: EquipmentInput) => request<{ data: Equipment }>(`/equipment/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  remove: (id: number) => request(`/equipment/${id}`, { method: 'DELETE' }),
}

/** The next ID No. after the highest one of the latest series: NCS/EQ/002 -> NCS/EQ/003 (at least 3 digits) */
export function nextCode(items: Array<Pick<Equipment, 'id' | 'code'>>): string {
  const coded = items.flatMap((e) => {
    const m = /^(.*?)(\d+)\s*$/.exec((e.code ?? '').trim())
    return m ? [{ id: e.id, prefix: m[1], n: m[2] }] : []
  })
  if (!coded.length) return 'NCS/EQ/001'
  const prefix = coded.reduce((a, b) => (b.id > a.id ? b : a)).prefix
  const same = coded.filter((c) => c.prefix === prefix)
  const max = Math.max(...same.map((c) => Number(c.n)))
  const digits = Math.max(3, ...same.map((c) => c.n.length))
  return prefix + String(max + 1).padStart(digits, '0')
}

export const dmy = (iso: string | null | undefined) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '')
