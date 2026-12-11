import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, ChevronRight, HardHat, LogIn, LogOut, Plus, RefreshCw } from 'lucide-react'
import { openCheckIn, useAttendanceStatus } from '../lib/attendanceStatus'
import { dmy, NEW_PMC_KEY, OPEN_PMC_KEY, pmcApi, STATUS_LABEL, type PmcHomeData, type PmcReportRow } from '../lib/pmc'
import { NOTIFICATIONS_CHANGED } from '../lib/notificationFeed'
import { MyTasksStrip } from './MyTasksStrip'

function Chip({ status }: { status: PmcReportRow['status'] | null }) {
  const s = status ? STATUS_LABEL[status] ?? STATUS_LABEL.draft : { label: 'Not made', color: '#b91c1c', background: '#fee2e2' }
  return <span className="pmc-home__chip" style={{ color: s.color, background: s.background }}>{s.label}</span>
}

/**
 * Dashboard of the job role PMC: check in / out (no times), my tasks, today's DPR of each of my projects, and the
 * DPRs that wait for me (sent back, or to approve). `phone`: the phone's home has its own check in card.
 */
export function PmcHome({ onOpen, phone = false }: { onOpen: (module: string) => void; phone?: boolean }) {
  const [data, setData] = useState<PmcHomeData | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  // No timer: on opening, with Refresh, and when the bell's check finds something new (a DPR sent, approved, sent back)
  const load = useCallback(() => {
    setLoading(true)
    pmcApi.home().then((d) => { setData(d); setError('') }).catch((e: Error) => setError(e.message || 'Could not load your projects')).finally(() => setLoading(false))
  }, [])
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
    window.addEventListener(NOTIFICATIONS_CHANGED, load)
    return () => window.removeEventListener(NOTIFICATIONS_CHANGED, load)
  }, [load])

  const openReport = (id: number) => {
    sessionStorage.removeItem(NEW_PMC_KEY)
    sessionStorage.setItem(OPEN_PMC_KEY, String(id))
    onOpen('pmc')
  }
  const newReport = (projectId: number) => {
    sessionStorage.removeItem(OPEN_PMC_KEY)
    sessionStorage.setItem(NEW_PMC_KEY, String(projectId))
    onOpen('pmc')
  }

  return (
    <div className={`hd pmc-home${phone ? ' hd--phone' : ''}`}>
      {phone ? null : <PunchCard />}
      <MyTasksStrip onOpen={onOpen} />
      {error ? <p role="alert" className="hd-error">{error} <button type="button" className="hd-link" onClick={load}>Try again</button></p> : null}
      {!data && loading ? <div className="hd-card hd-card--skeleton" /> : null}

      {data?.waiting.length ? (
        <section className="hd-card">
          <div className="hd-card__head"><h3>DPRs waiting for you ({data.waiting.length})</h3></div>
          <ul className="pmc-home__list">
            {data.waiting.map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => openReport(r.id)}>
                  <span className="pmc-home__main">
                    <strong>{r.report_no} · {dmy(r.report_date)}</strong>
                    <span>{r.project}</span>
                    <span>{r.status === 'returned' ? `Sent back: ${r.return_reason || 'no reason written'}` : `To approve${r.submitted_by_name ? `, from ${r.submitted_by_name}` : ''}`}</span>
                  </span>
                  <Chip status={r.status} /><ChevronRight size={17} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {data ? (
        <section className="hd-card">
          <div className="hd-card__head">
            <h3>Today's DPR · {dmy(data.date)}</h3>
            <button type="button" className="hd-icon-btn" title="Refresh" aria-label="Refresh" disabled={loading} onClick={load}><RefreshCw size={16} className={loading ? 'hd-spin' : undefined} /></button>
          </div>
          {data.projects.length ? (
            <ul className="pmc-home__list">
              {data.projects.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => (p.report ? openReport(p.report.id) : newReport(p.id))}>
                    <HardHat size={19} color="#0b2a63" />
                    <span className="pmc-home__main"><strong>{p.short_name}</strong><span>{p.role}{p.report ? ` · ${p.report.report_no}` : ''}</span></span>
                    <Chip status={p.report?.status ?? null} />
                    {p.report ? <ChevronRight size={17} /> : <span className="pmc-home__new"><Plus size={15} /> Make DPR</span>}
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="hd-muted">You are not assigned to any active project. An admin or the one who checks the DPRs adds you in PMC, Edit project (Assigned to).</p>}
        </section>
      ) : null}
    </div>
  )
}

/** Computer: the same check in as the top bar button, large and without times */
function PunchCard() {
  const { status } = useAttendanceStatus()
  if (!status?.kept) return null
  const done = status.spells.length > 0
  return (
    <section className={`hd-card pmc-home__punch${done ? ' is-in' : ''}`}>
      <span className="pmc-home__main">
        <strong>{done ? <><CheckCircle2 size={19} /> Present today</> : 'Not checked in yet'}</strong>
        <span>{status.checked_in ? 'You are checked in.' : done ? 'You have checked out.' : 'Check in from the site. Your location is saved with it.'}</span>
      </span>
      <button type="button" className={`btn ${status.checked_in ? 'btn-outline' : 'btn-primary'}`} onClick={openCheckIn}>
        {status.checked_in ? <><LogOut size={16} /> Check Out</> : <><LogIn size={16} /> {done ? 'Check In again' : 'Check In'}</>}
      </button>
    </section>
  )
}
