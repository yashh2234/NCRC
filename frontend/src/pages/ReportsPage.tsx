import { ReadMore } from '../components/ReadMore'
import { fullUlr } from '../lib/labFormats'
import { useMemo, useCallback, useEffect, useState } from 'react'
import { CheckCircle2, Eye, Mail, Pencil, Printer, Trash2 } from 'lucide-react'
import { ReportPreview } from '../components/ReportPreview'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { documentMailUrl, openMailWindow } from '../lib/mailTab'
import { SentMailsButton } from '../components/SentMails'
import { useMailCounts } from '../lib/mailCounts'
import { canUserAccess } from '../lib/roleConfig'
import { ReportEditPage } from './ReportEditPage'
import { ReportCreatePage } from './ReportCreatePage'

import type { CubeReport } from '../lib/types'
import { Modal } from '../components/Modal'
import { Pagination } from '../components/Pagination'
import { DateRangeFilter } from '../components/DateRangeFilter'
import { formatDisplayDate } from '../lib/utils'
import { Select } from '../components/Select'
import { HistoryButton } from '../components/History'
import { ExportMenu, RowBox, SelectAllBox } from '../components/ExportMenu'
import { useRowSelection } from '../lib/useRowSelection'
import { usePrintSign } from '../components/PrintSignModal'
import { useAddressedRecord } from '../lib/useRecordAddress'

interface ReportTypeInfo {
  key: string
  label: string
  total: number
  pending: number
  testing: number
  generated: number
  assigned_to_me: number
  is_template?: boolean
  is_all?: boolean
  template_key?: string
}

/** List rows also say which report type they are (needed when "All tests" or a format is selected) */
type ReportRow = CubeReport & { report_type?: string; type_label?: string; format_label?: string | null }

/** Status labels coloured like the old software (Pending orange, Complete green, Cancel red). */
const STATUS_COLORS: Record<string, string> = {
  Pending: '#f39c12',
  Testing: '#3b82f6',
  'Report Generated': '#8b5cf6',
  Complete: '#00a65a',
  Cancel: '#dd4b39',
}

/** dd/mm/yyyy, numbers only. */
const showDate = (value: string | null | undefined) => (value ? formatDisplayDate(value) : '-')

export function ReportsPage({ defaultType }: { defaultType?: string }) {
  const [types, setTypes] = useState<ReportTypeInfo[]>([])
  const [activeType, setActiveType] = useState<string>(defaultType || '')
  const [reports, setReports] = useState<ReportRow[]>([])
  const mailCounts = useMailCounts('report', reports.map((r) => r.iReportId))
  const [loading, setLoading] = useState(true)
  const [localError, setLocalError] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [lastPage, setLastPage] = useState(1)
  const [totalRecords, setTotalRecords] = useState(0)
  const [removing, setRemoving] = useState<ReportRow | null>(null)
  const { user } = useAuth()
  const canMail = canUserAccess(user, 'mail')
  const canApprove = canUserAccess(user, 'report_approve')
  const [approving, setApproving] = useState<ReportRow | null>(null)
  const [approvingBusy, setApprovingBusy] = useState(false)
  const [removingBusy, setRemovingBusy] = useState(false)
  const [editing, setEditing] = useState<{ id: number; type: string } | null>(null)
  // "All tests" and format selections mix types, so each row acts with its own report type
  const rowType = (report: ReportRow) => report.report_type || activeType
  const [showCreate, setShowCreate] = useState(false)
  // Not approved yet: a preview in the app (no draft print)
  const [previewing, setPreviewing] = useState<ReportRow | null>(null)
  // Print asks first: with sign or without
  const [askSign, signModal] = usePrintSign()
  const handlePrint = (report: ReportRow) => askSign(async (sign) => {
    try {
      await api.printLabReport(rowType(report), report.iReportId, sign)
    } catch {
      setLocalError('Failed to print report')
    }
  })

  const loadTypes = useCallback(async () => {
    try {
      const data = await api.reportTypes()
      setTypes(data.data)
      if (data.data.length > 0 && !activeType && !defaultType) {
        setActiveType(data.data[0].key)
      }
    } catch {
      setLocalError('Failed to load types')
    }
  }, [activeType, defaultType])

  useEffect(() => {
    if (defaultType && defaultType !== activeType) {
      setActiveType(defaultType)
    }
  }, [defaultType])

  const loadReports = useCallback(async () => {
    if (!activeType) return
    setLoading(true)
    try {
      const params = new URLSearchParams()
      // Not approved only: approved reports are in Lab Reports (final_reports)
      params.set('status', statusFilter || 'open')
      if (startDate) params.set('start_date', startDate)
      if (endDate) params.set('end_date', endDate)
      if (search.trim()) params.set('search', search.trim())
      params.set('page', String(page))
      const data = await api.reports(`${activeType}?${params.toString()}` as any)
      setReports(data.data)
      setLastPage(data.last_page)
      setTotalRecords(data.count)
    } catch {
      setLocalError('Unable to load reports')
    } finally {
      setLoading(false)
    }
  }, [activeType, statusFilter, startDate, endDate, search, page])

  useEffect(() => { void loadTypes() }, [loadTypes])
  useEffect(() => { void loadReports() }, [loadReports])

  // An open report has its own address: /reports/NCS-LAB-2026-109211 (by its ULR; r-3172 before it has one)
  const showInAddress = useAddressedRecord(defaultType ? `report_${defaultType}` : 'reports', 'report',
    (found) => setEditing({ id: found.id, type: found.type || activeType }),
    () => { setEditing(null); void loadReports() })
  const openReport = (report: ReportRow) => {
    setEditing({ id: report.iReportId, type: rowType(report) })
    showInAddress(fullUlr(report.ulr_no, report.create_date) || `r-${report.iReportId}`)
  }

  // Old software: trash button -> "Remove Report / Do you really want to remove?"
  const confirmRemove = async () => {
    if (!removing) return
    setRemovingBusy(true)
    try {
      await api.deleteReport(rowType(removing), removing.iReportId)
      setRemoving(null)
      await loadTypes()
      await loadReports()
    } catch {
      setLocalError('Failed to remove report')
    } finally {
      setRemovingBusy(false)
    }
  }

  const confirmApprove = async () => {
    if (!approving) return
    setApprovingBusy(true)
    try {
      await api.approveReport(approving.iReportId)
      setApproving(null)
      setLocalError('')
      await loadTypes()
      await loadReports()
    } catch (e) {
      setApproving(null)
      setLocalError(e instanceof Error && e.message ? e.message : 'Could not approve the report')
    } finally {
      setApprovingBusy(false)
    }
  }

  const activeTypeInfo = types.find((t) => t.key === activeType)
  const isCube = activeType === 'cc_cube'
  const mixed = activeType === 'all' || activeType.startsWith('template:')

  const statusSteps = ['Pending', 'Testing', 'Report Generated']

  // Tick rows to export only those; with none ticked every page of the list is exported
  const ticks = useRowSelection(useMemo(() => reports.map((r) => String(r.iReportId)), [reports]))
  const fetchAllReports = async () => {
    const all: ReportRow[] = []
    for (let p = 1, last = 1; p <= last; p += 1) {
      const params = new URLSearchParams()
      // Not approved only: approved reports are in Lab Reports (final_reports)
      params.set('status', statusFilter || 'open')
      if (startDate) params.set('start_date', startDate)
      if (endDate) params.set('end_date', endDate)
      if (search.trim()) params.set('search', search.trim())
      params.set('page', String(p))
      params.set('per_page', '500')
      const data = await api.reports(`${activeType}?${params.toString()}`)
      all.push(...(data.data as ReportRow[]))
      last = data.last_page
    }
    return all
  }

  if (showCreate) {
    return (
      <ReportCreatePage
        types={types}
        defaultType={activeType}
        onBack={() => setShowCreate(false)}
        onCreated={() => { setShowCreate(false); void loadTypes(); void loadReports() }}
      />
    )
  }

  if (editing) {
    return <ReportEditPage type={editing.type} reportId={editing.id} onBack={() => { setEditing(null); showInAddress(null); void loadReports() }} />
  }

  return (
    <div>
      <div style={{ minWidth: 0 }}>
        {/* Test type, search, status and dates in one box */}
        <section>
          <div className="list-toolbar">
        <div className="list-toolbar__start">
          <Select
            value={activeType}
            onChange={(event) => { setActiveType(event.target.value); setPage(1) }}
            aria-label="Select lab test"
            style={{ flex: '0 1 220px', minWidth: 170, padding: '8px 10px', border: '1px solid #e2e8f0', borderRadius: 6, background: '#fff', fontSize: '0.82rem' }}
          >
            <option value="" disabled>Select a test</option>
            {types.map((type) => (
              <option key={type.key} value={type.key}>
                {type.label}
              </option>
            ))}
          </Select>
          <input
            type="search"
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1) }}
            placeholder="Search reports"
            aria-label="Search reports"
            style={{ flex: '1 1 200px', minWidth: 160, padding: '8px 10px', border: '1px solid #e2e8f0', borderRadius: 6, fontSize: '0.82rem' }}
          />
          <Select
            value={statusFilter}
            onChange={e => { setStatusFilter(e.target.value); setPage(1) }}
            aria-label="Filter reports by status"
            style={{ flex: '0 1 190px', minWidth: 150, padding: '8px 10px', border: '1px solid #e2e8f0', borderRadius: 6, background: '#fff', fontSize: '0.82rem' }}
          >
            <option value="">All pending</option>
            {statusSteps.map(step => {
              const count = step === 'Pending'
                ? activeTypeInfo?.pending
                : step === 'Testing'
                  ? activeTypeInfo?.testing
                  : step === 'Report Generated'
                    ? activeTypeInfo?.generated
                    : undefined
              return <option key={step} value={step}>{step === 'Complete' ? 'Approved' : step}{count !== undefined ? ` (${count})` : ''}</option>
            })}
          </Select>
          <DateRangeFilter start={startDate} end={endDate} onApply={(start, end) => { setStartDate(start); setEndDate(end); setPage(1) }} />
          {(statusFilter || search) && (
            <button type="button" onClick={() => { setStartDate(''); setEndDate(''); setStatusFilter(''); setSearch(''); setPage(1) }} style={{ flex: '0 0 auto', padding: '8px 10px', borderRadius: 6, border: '1px solid #d0d7de', background: 'transparent', fontSize: '0.82rem', cursor: 'pointer' }}>
              Clear
            </button>
          )}
          </div>
        <div className="list-toolbar__end">
          <span className="sync-pill">{totalRecords} {totalRecords === 1 ? 'record' : 'records'}</span>
              <ExportMenu className="btn btn-outline" title={`${activeTypeInfo?.label ?? 'Lab'} Reports`} filename="lab-reports" rows={reports} rowKey={(r) => String(r.iReportId)} selection={ticks} fetchAll={fetchAllReports}
                columns={[
                  { label: 'UID No', value: (r) => r.uid_no }, { label: 'ULR No', value: (r) => fullUlr(r.ulr_no, r.create_date) },
                  { label: 'Date', value: (r) => showDate(r.create_date) },
                  ...(mixed ? [{ label: 'Test', value: (r: ReportRow) => r.format_label || r.type_label }] : []),
                  { label: 'Name & Address', value: (r) => r.customer_details }, { label: 'Agency Name', value: (r) => r.agency_name },
                  ...(isCube ? [{ label: 'Date of casting', value: (r: ReportRow) => showDate(r.date_of_casting) }, { label: 'Date of testing', value: (r: ReportRow) => showDate(r.date_of_testing) }] : []),
                  { label: 'Reference No.', value: (r) => r.reference_no }, { label: 'Material Details', value: (r) => r.material_details },
                  { label: 'Location', value: (r) => r.source_location }, { label: 'Work order No.', value: (r) => r.work_order_no },
                  { label: 'Sample Date', value: (r) => showDate(r.sample_date) }, { label: 'Sample Tested Date', value: (r) => showDate(r.sample_tested_date) },
                  { label: 'Status', value: (r) => (r.status === 'Complete' ? 'Approved' : r.status) },
                ]} />
              <button type="button" className="btn btn-primary" onClick={() => setShowCreate(true)} style={{ whiteSpace: 'nowrap' }}>+ Add lab report</button>
            </div>
      </div>
        </section>

        <section className="surface" style={{ width: '100%', boxSizing: 'border-box' }}>
          <div className="surface-heading">
            <div>
              <p className="section-label">{activeTypeInfo?.label ?? 'Reports'}</p>
              <h2>Pending Reports</h2>
            </div>
            
          </div>

          {localError ? <div className="error-banner">{localError}</div> : null}

        {loading ? (
          <p className="empty-state">Loading reports...</p>
        ) : reports.length === 0 ? (
          <p className="empty-state">No {activeTypeInfo?.is_all ? '' : `${activeTypeInfo?.label?.toLowerCase() ?? ''} `}reports found.</p>
        ) : (
          <div className="table-card">
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th className="tick-col"><SelectAllBox selection={ticks} /></th>
                    <th>UID No</th>
                    <th>ULR No</th>
                    <th>Date</th>
                    {mixed ? <th>Test</th> : null}
                    <th>Name &amp; Address</th>
                    <th>Agency Name</th>
                    {isCube ? <th style={{ textAlign: 'center' }}>Date of casting</th> : null}
                    {isCube ? <th style={{ textAlign: 'center' }}>Date of testing</th> : null}
                    <th style={{ textAlign: 'center' }}>Reference No.</th>
                    <th style={{ textAlign: 'center' }}>Material Details</th>
                    <th style={{ textAlign: 'center' }}>Location</th>
                    <th style={{ textAlign: 'center' }}>Work order No.</th>
                    <th style={{ textAlign: 'center' }}>Sample Date</th>
                    <th style={{ textAlign: 'center' }}>Sample Tested Date</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'center' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {reports.map((report) => {
                    const color = STATUS_COLORS[report.status ?? ''] ?? '#64748b'
                    return (
                      <tr key={report.iReportId} className={ticks.isTicked(String(report.iReportId)) ? 'row-ticked' : undefined}>
                        <td className="tick-col"><RowBox selection={ticks} rowKey={String(report.iReportId)} /></td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <button type="button" onClick={() => openReport(report)} title="Open report" style={{ background: 'none', border: 0, padding: 0, color: 'var(--color-primary, #2563eb)', fontWeight: 600, cursor: 'pointer', font: 'inherit' }}>
                            {report.uid_no}
                          </button>
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>{fullUlr(report.ulr_no, report.create_date) || '-'}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>{showDate(report.create_date)}</td>
                        {mixed ? <td style={{ whiteSpace: 'nowrap' }}>{report.format_label || report.type_label || '-'}</td> : null}
                        <td style={{ minWidth: 180 }}><ReadMore text={report.customer_details} title="Name & Address" /></td>
                        <td style={{ minWidth: 140 }}><ReadMore text={report.agency_name} title="Agency Name" /></td>
                        {isCube ? <td style={{ whiteSpace: 'nowrap', textAlign: 'center' }}>{showDate(report.date_of_casting)}</td> : null}
                        {isCube ? <td style={{ whiteSpace: 'nowrap', textAlign: 'center' }}>{showDate(report.date_of_testing)}</td> : null}
                        <td style={{ textAlign: 'center' }}>{report.reference_no || '-'}</td>
                        <td><ReadMore text={report.material_details} title="Material Details" /></td>
                        <td style={{ minWidth: 240 }}><ReadMore text={report.source_location} title="Location" /></td>
                        <td style={{ textAlign: 'center' }}>{report.work_order_no || '-'}</td>
                        <td style={{ whiteSpace: 'nowrap', textAlign: 'center' }}>{showDate(report.sample_date)}</td>
                        <td style={{ whiteSpace: 'nowrap', textAlign: 'center' }}>{showDate(report.sample_tested_date)}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <span className="status-tag" style={{ background: `${color}1f`, color, border: `1px solid ${color}55` }}>{report.status === 'Complete' ? 'Approved' : report.status || '-'}</span>
                        </td>
                        <td style={{ whiteSpace: 'nowrap', textAlign: 'center' }}>
                          <div style={{ display: 'inline-flex', gap: 6 }}>
                            {canApprove && report.status !== 'Complete' && report.status !== 'Cancel' ? <button className="icon-button" onClick={() => setApproving(report)} type="button" title="Approve report" aria-label={`Approve report ${report.uid_no}`}><CheckCircle2 size={16} /></button> : null}
                            {report.status === 'Complete'
                              ? <button className="icon-button" onClick={() => void handlePrint(report)} type="button" title="Print report" aria-label={`Print report ${report.uid_no}`}><Printer size={16} /></button>
                              : <button className="icon-button" onClick={() => setPreviewing(report)} type="button" title="Preview (not approved yet)" aria-label={`Preview report ${report.uid_no}`}><Eye size={16} /></button>}
                            {canMail && report.status === 'Complete' ? <button className="icon-button" onClick={() => openMailWindow(documentMailUrl('report', report.iReportId, false, rowType(report)))} type="button" title="Mail PDF" aria-label={`Mail report ${report.uid_no}`}><Mail size={16} /></button> : null}
                            <SentMailsButton type="report" id={report.iReportId} count={mailCounts[report.iReportId]} title={`Lab report ${report.uid_no ?? ''}`} />
                            <HistoryButton type="Report" id={report.iReportId} title={`Lab report ${report.uid_no ?? ''}`} />
                            <button className="icon-button" onClick={() => openReport(report)} type="button" title="Edit report" aria-label={`Edit report ${report.uid_no}`}><Pencil size={16} /></button>
                            <button className="icon-button" onClick={() => setRemoving(report)} type="button" title="Remove report" aria-label={`Remove report ${report.uid_no}`}><Trash2 size={16} /></button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {!loading && totalRecords > 0 ? (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginTop: 18 }}>
            <span style={{ fontSize: '0.82rem', color: '#64748b' }}>
              Showing {totalRecords === 0 ? 0 : ((page - 1) * 50) + 1}-{Math.min(page * 50, totalRecords)} of {totalRecords} records
            </span>
            <Pagination page={page} lastPage={lastPage} onChange={setPage} />
          </div>
        ) : null}
        </section>
      </div>

      {previewing ? (
        <ReportPreview type={rowType(previewing)} reportId={previewing.iReportId} uid={previewing.uid_no} onClose={() => setPreviewing(null)}
          onApprove={canApprove && previewing.status !== 'Cancel' ? () => { setApproving(previewing); setPreviewing(null) } : undefined} />
      ) : null}
      {approving ? (
        <Modal title="Approve Report" size="sm" onClose={() => setApproving(null)} onSave={() => void confirmApprove()} saveLabel="Approve" cancelLabel="Close" saving={approvingBusy}>
          <p style={{ margin: 0 }}>Approve the report for UID <strong>{approving.uid_no}</strong>? It then moves to Lab Reports and prints without DRAFT, with its QR code.</p>
        </Modal>
      ) : null}

      {removing ? (
        <Modal title="Remove Report" size="sm" onClose={() => setRemoving(null)} onSave={() => void confirmRemove()} saveLabel="Remove" cancelLabel="Close" saving={removingBusy}>
          <p style={{ margin: 0 }}>Do you really want to remove the report for UID <strong>{removing.uid_no}</strong>? This deletes it and its test data.</p>
        </Modal>
      ) : null}
      {signModal}
    </div>
  )
}