import { request } from './api'
import { addPrintBackBar } from './printBack'

export type EquipmentStatus = 'working' | 'under_repair' | 'out_of_service'

export interface Equipment {
  id: number
  code: string | null
  name: string
  make: string | null
  model: string | null
  serial_no: string | null
  range_capacity: string | null
  least_count: string | null
  location: string | null
  purchase_date: string | null
  calibration_agency: string | null
  certificate_no: string | null
  last_calibration_date: string | null
  calibration_due_date: string | null
  calibration_frequency_months: number | null
  status: EquipmentStatus
  remarks: string | null
  logs_count: number
  last_used: string | null
  due_in_days: number | null
  due_state: 'none' | 'ok' | 'soon' | 'overdue'
}

export interface EquipmentLog {
  id: number
  equipment_id: number
  log_date: string
  start_time: string | null
  end_time: string | null
  used_by: number | null
  used_by_name: string | null
  uid_no: string | null
  test_name: string | null
  condition_before: string | null
  condition_after: string | null
  remarks: string | null
}

export interface Calibration {
  id: number
  kind: 'calibration' | 'maintenance' | 'repair'
  done_on: string
  next_due_on: string | null
  agency: string | null
  certificate_no: string | null
  result: string | null
  cost: number | null
  remarks: string | null
}

export type EquipmentInput = Omit<Equipment, 'id' | 'logs_count' | 'last_used' | 'due_in_days' | 'due_state'>
export type LogInput = Omit<EquipmentLog, 'id' | 'equipment_id'>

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
  logs: (id: number, from: string, to: string) => request<{ data: EquipmentLog[] }>(`/equipment/${id}/logs?from=${from}&to=${to}`),
  addLog: (id: number, data: LogInput) => request<{ data: EquipmentLog }>(`/equipment/${id}/logs`, { method: 'POST', body: JSON.stringify(data) }),
  updateLog: (logId: number, data: LogInput) => request<{ data: EquipmentLog }>(`/equipment/logs/${logId}`, { method: 'PUT', body: JSON.stringify(data) }),
  removeLog: (logId: number) => request(`/equipment/logs/${logId}`, { method: 'DELETE' }),
  calibrations: (id: number) => request<{ data: Calibration[] }>(`/equipment/${id}/calibrations`),
  addCalibration: (id: number, data: Partial<Calibration>) => request<{ data: Calibration }>(`/equipment/${id}/calibrations`, { method: 'POST', body: JSON.stringify(data) }),
  removeCalibration: (calId: number) => request(`/equipment/calibrations/${calId}`, { method: 'DELETE' }),
}

export const dmy = (iso: string | null | undefined) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '')

/** "10:00"–"11:30" → "1 h 30 m" */
export function duration(start: string | null, end: string | null): string {
  if (!start || !end) return ''
  const [h1, m1] = start.split(':').map(Number)
  const [h2, m2] = end.split(':').map(Number)
  const mins = h2 * 60 + m2 - (h1 * 60 + m1)
  if (!(mins > 0)) return ''
  return mins >= 60 ? `${Math.floor(mins / 60)} h${mins % 60 ? ` ${mins % 60} m` : ''}` : `${mins} m`
}

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] as string))

/**
 * The log sheet of one instrument for a period, ready to print (A4 landscape),
 * with blank lines at the end for entries written by hand.
 */
export function printLogSheet(e: Equipment, logs: EquipmentLog[], period: string, company: string) {
  const w = window.open('', '_blank')
  if (!w) { window.alert('Allow pop-ups for this site to print the log sheet.'); return }
  const blanks = Math.max(0, 18 - logs.length)
  const row = (l: EquipmentLog, i: number) => `<tr>
    <td class="c">${i + 1}</td><td class="c">${esc(dmy(l.log_date))}</td><td class="c">${esc(l.start_time ?? '')}</td><td class="c">${esc(l.end_time ?? '')}</td>
    <td class="c">${esc(duration(l.start_time, l.end_time))}</td><td>${esc(l.used_by_name ?? '')}</td><td>${esc(l.uid_no ?? '')}</td><td>${esc(l.test_name ?? '')}</td>
    <td class="c">${esc(l.condition_before ?? '')}</td><td class="c">${esc(l.condition_after ?? '')}</td><td>${esc(l.remarks ?? '')}</td><td></td></tr>`
  const info = (label: string, value: string | null | undefined) => `<td class="k">${label}</td><td>${esc(value || '—')}</td>`
  w.document.open()
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Log Sheet – ${esc(e.code ? `${e.code} ` : '')}${esc(e.name)}</title>
<style>
  @page { size: A4 landscape; margin: 10mm; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 16px; font: 11px/1.35 Arial, Helvetica, sans-serif; color: #111; }
  .toolbar { margin-bottom: 12px; } .toolbar button { padding: 6px 14px; font: inherit; cursor: pointer; }
  h1 { margin: 0; font-size: 16px; text-align: center; text-transform: uppercase; }
  h2 { margin: 2px 0 10px; font-size: 13px; text-align: center; letter-spacing: .08em; }
  table { width: 100%; border-collapse: collapse; }
  .info td { padding: 3px 6px; border: 1px solid #999; }
  .info td.k { width: 12%; background: #f1f1f1; font-weight: 700; white-space: nowrap; }
  .log { margin-top: 10px; }
  .log th, .log td { border: 1px solid #777; padding: 4px 5px; height: 22px; vertical-align: top; }
  .log th { background: #eee; font-size: 10px; text-transform: uppercase; }
  .log thead { display: table-header-group; }
  .log tr { page-break-inside: avoid; }
  .c { text-align: center; white-space: nowrap; }
  .sign { display: flex; justify-content: space-between; margin-top: 28px; font-weight: 700; }
  @media print { .toolbar { display: none; } body { padding: 0; } }
</style></head><body>
<div class="toolbar"><button onclick="window.print()">Print / Save as PDF</button></div>
<h1>${esc(company)}</h1>
<h2>EQUIPMENT LOG SHEET · ${esc(period)}</h2>
<table class="info">
  <tr>${info('Equipment', e.name)}${info('ID No.', e.code)}${info('Make / Model', [e.make, e.model].filter(Boolean).join(' / '))}${info('Serial No.', e.serial_no)}</tr>
  <tr>${info('Range', e.range_capacity)}${info('Least count', e.least_count)}${info('Location', e.location)}${info('Calibrated on', dmy(e.last_calibration_date))}</tr>
  <tr>${info('Calibration due', dmy(e.calibration_due_date))}${info('Agency', e.calibration_agency)}${info('Certificate No.', e.certificate_no)}${info('Status', STATUS_LABELS[e.status]?.label)}</tr>
</table>
<table class="log">
  <thead><tr><th style="width:3%">S.No</th><th style="width:7%">Date</th><th style="width:5%">Start</th><th style="width:5%">End</th><th style="width:6%">Duration</th>
  <th style="width:12%">Used by</th><th style="width:8%">UID No.</th><th>Test / Purpose</th><th style="width:6%">Before</th><th style="width:6%">After</th><th style="width:14%">Remarks</th><th style="width:8%">Sign</th></tr></thead>
  <tbody>${logs.map(row).join('')}${Array.from({ length: blanks }, () => `<tr>${'<td></td>'.repeat(12)}</tr>`).join('')}</tbody>
</table>
<div class="sign"><span>Checked by (Lab In-charge)</span><span>Technical Manager</span></div>
</body></html>`)
  w.document.close()
  addPrintBackBar(w)
}
