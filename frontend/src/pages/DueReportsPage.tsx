import { ReadMore } from '../components/ReadMore'
import { useMemo, useCallback, useEffect, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { DateRangeFilter } from '../components/DateRangeFilter'
import { api } from '../lib/api'
import { WorkflowStatusBadge } from '../components/WorkflowStatusBadge'
import { ExportMenu, RowBox, SelectAllBox } from '../components/ExportMenu'
import { useRowSelection } from '../lib/useRowSelection'

interface DueReport {
  iClientId: number
  uid_no: string
  received_date: string | null
  agency_name: string
  reporting_address: string
  mobile_no: string
  name_of_work: string
  sample_details: string
  total_payment: number
  advance_payment: number
  balance_dues: number
  scan_copy: string | null
  report_copy: string | null
}

function money(v: number) {
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(v)
}

function balanceColor(total: number, advance: number) {
  const balance = total - advance
  if (balance <= 0) return '#22c55e'
  if (balance < total * 0.5) return '#e8a838'
  return '#ef4444'
}

export function DueReportsPage() {
  const [data, setData] = useState<DueReport[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const params: Record<string, string> = {}
      if (startDate && endDate) { params.start_date = startDate; params.end_date = endDate }
      const res = await api.dueReports(params)
      setData(res.data)
    } catch {
      setError('Failed to load due reports')
    } finally {
      setLoading(false)
    }
  }, [startDate, endDate])

  useEffect(() => { void load() }, [load])


  // Tick rows to export only those
  const ticks = useRowSelection(useMemo(() => data.map((r) => String(r.iClientId)), [data]))

  return (
    <section className="surface">
      <div className="surface-heading">
        <div>
          <p className="section-label">Overdue</p>
          <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertTriangle size={20} color="#e8a838" />
            Due Reports
          </h2>
        </div>
      </div>

      <div className="list-toolbar">
        <div className="list-toolbar__start">
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <DateRangeFilter start={startDate} end={endDate} requireBoth onApply={(start, end) => { setStartDate(start); setEndDate(end) }} />
          </div>
        </div>
        <div className="list-toolbar__end">
          <span className="sync-pill">{data.length} {data.length === 1 ? 'record' : 'records'}</span>
          <ExportMenu className="btn btn-outline btn-sm" title="Due Reports" filename="due-reports" rows={data} rowKey={(r) => String(r.iClientId)} selection={ticks}
            columns={[
              { label: 'UID No', value: (r) => r.uid_no }, { label: 'Date', value: (r) => r.received_date }, { label: 'Agency', value: (r) => r.agency_name },
              { label: 'Address', value: (r) => r.reporting_address }, { label: 'Mobile', value: (r) => r.mobile_no }, { label: 'Work', value: (r) => r.name_of_work },
              { label: 'Sample', value: (r) => r.sample_details }, { label: 'Total', value: (r) => r.total_payment }, { label: 'Advance', value: (r) => r.advance_payment },
              { label: 'Balance', value: (r) => r.total_payment - r.advance_payment },
            ]} />
        </div>
      </div>

      {error ? <div className="error-banner">{error}</div> : null}

      {loading ? (
        <p className="empty-state">Loading due reports...</p>
      ) : data.length === 0 ? (
        <p className="empty-state">No overdue reports found. All samples have reports assigned.</p>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th className="tick-col"><SelectAllBox selection={ticks} /></th>
                <th>UID No</th>
                <th>Date</th>
                <th>Workflow</th>
                <th>Agency</th>
                <th>Mobile</th>
                <th>Work</th>
                <th>Sample</th>
                <th style={{ textAlign: 'right' }}>Total</th>
                <th style={{ textAlign: 'right' }}>Advance</th>
                <th style={{ textAlign: 'right' }}>Balance</th>
              </tr>
            </thead>
            <tbody>
              {data.map((r) => {
                const balance = r.total_payment - r.advance_payment
                return (
                  <tr key={r.iClientId} className={ticks.isTicked(String(r.iClientId)) ? 'row-ticked' : undefined}>
                    <td className="tick-col"><RowBox selection={ticks} rowKey={String(r.iClientId)} /></td>
                    <td><strong>{r.uid_no}</strong></td>
                    <td>{r.received_date ?? '-'}</td>
                    <td><WorkflowStatusBadge uidNo={r.uid_no} compact /></td>
                    <td><ReadMore text={r.agency_name} title="Agency" /></td>
                    <td>{r.mobile_no ?? '-'}</td>
                    <td><ReadMore text={r.name_of_work} title="Name of work" /></td>
                    <td><ReadMore text={r.sample_details} title="Sample" /></td>
                    <td style={{ textAlign: 'right' }}>{money(r.total_payment)}</td>
                    <td style={{ textAlign: 'right' }}>{money(r.advance_payment)}</td>
                    <td style={{ textAlign: 'right', color: balanceColor(r.total_payment, r.advance_payment), fontWeight: 600 }}>
                      {money(balance)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
