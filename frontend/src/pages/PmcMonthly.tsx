/**
 * PMC Monthly Progress Reports: the list of a project's monthly reports (with the PMC months as tiles on top) and the form
 * of one (format Rev 1). Most of it is filled on the server from the month's reports ("Fill from reports"), the rest is
 * typed; every list starts empty, lines are added with "+".
 */
import { useFormDraft } from '../components/FormDraft'
import { useEffect, useState } from 'react'
import { ArrowLeft, Check, ChevronRight, Download, Pencil, Plus, Printer, Save, Send, Trash2, Undo2 } from 'lucide-react'
import { WORK_PACKAGES, todayIso, type PmcIndex, type PmcProject } from '../lib/pmc'
import { PersonCell } from '../components/PmcListCells'
import {
  OVERALL, calendarMonths, cleanMpr, emptyBill, emptyMpr, emptyPackage, emptyPlan, monthNoOf, monthPeriod, monthsOf, mprApi, normalizeMpr, projectMonths,
  type Mpr, type MprData, type MprRow, type MprSource,
} from '../lib/pmcMonthly'
import { mprPrintInput, openMprPrint } from '../lib/pmcMonthlyPrint'
import { useReasonBox } from '../components/ReasonBox'
import { Dropdown } from '../components/Dropdown'
import { NoLink } from '../components/NoLink'
import { Pick, StatusChip } from '../components/PmcUi'
import { Lines, Points } from '../components/PmcLines'
import { PeriodStrip } from '../components/PmcPeriods'
import { spanText } from '../lib/pmcBlank'
import { LINES_CSS, canCheck, card, checkersOf, head, hint, label, page, tone, useFormBack } from '../lib/pmcUi'
import { dateTimeOf } from '../lib/time'
import { useMobileLayout } from '../mobile/useMobile'
import { showSaved } from '../lib/toast'

const period = (r: Pick<MprRow, 'period_start' | 'period_end'>) => spanText(r.period_start, r.period_end)

// ---------------------------------------------------------------- list

export function MonthlyList({ project, me, busy, onOpen, onNew }: {
  project: PmcProject; me: PmcIndex['me']; busy: boolean; onOpen: (r: MprRow) => void; onNew: (monthNo: number, taken: MprRow[]) => void
}) {
  const [list, setList] = useState<MprRow[] | null>(null)
  const [error, setError] = useState('')
  const [printing, setPrinting] = useState(0)
  const [phone] = useMobileLayout()
  useEffect(() => {
    let live = true
    mprApi.list(project.id).then((l) => { if (live) { setList(l); setError('') } }).catch((e: Error) => { if (live) setError(e.message || 'Could not load the monthly reports') })
    return () => { live = false }
  }, [project.id])

  const print = async (r: MprRow) => {
    const target = window.open('', '_blank')
    setPrinting(r.id)
    try {
      const full = await mprApi.get(r.id)
      openMprPrint(mprPrintInput(project, full, normalizeMpr(full.data, project)), target)
    } catch (e) {
      target?.close()
      window.alert((e as Error).message || 'Could not open the report')
    } finally {
      setPrinting(0)
    }
  }
  const remove = async (r: MprRow) => {
    if (!window.confirm(`Delete ${r.report_no} (Month ${r.month_no}, ${period(r)})? This cannot be undone.`)) return
    try {
      await mprApi.remove(r.id)
      setList((l) => (l ?? []).filter((x) => x.id !== r.id))
    } catch (e) {
      window.alert((e as Error).message || 'Could not delete the report')
    }
  }
  const nowMonth = monthNoOf(project.start_date, todayIso())
  // The last full month is the usual one to report (this one in month 1, or when the last one has its report)
  const lastFull = nowMonth && nowMonth > 1 && !(list ?? []).some((r) => r.month_no === nowMonth - 1) ? nowMonth - 1 : nowMonth
  const tiles = projectMonths(project.start_date, todayIso()).reverse().map((m) => ({
    key: String(m.no), title: `Month ${m.no}`, dates: `Weeks ${m.weeks[0]}–${m.weeks[1]} · ${spanText(m.start, m.end, false)}`, current: m.no === nowMonth,
    status: (list ?? []).find((r) => r.month_no === m.no)?.status ?? null,
  }))
  const pick = (key: string) => {
    const r = (list ?? []).find((x) => x.month_no === Number(key))
    if (r) onOpen(r)
    else if (project.is_active) onNew(Number(key), list ?? [])
  }

  return (
    <>
      <div className="surface-heading" style={{ flexWrap: 'wrap', gap: 10 }}>
        <div>
          <p className="section-label">{project.short_name}</p>
          <h2>Monthly Progress Reports ({list?.length ?? 0})</h2>
        </div>
        <button type="button" className="btn btn-primary" disabled={busy || !project.is_active || !list || !lastFull} onClick={() => lastFull && onNew(lastFull, list ?? [])}><Plus size={16} /> New monthly report</button>
      </div>
      {!project.start_date ? <p style={{ color: '#b45309' }}>Set the project’s start date (Edit project): PMC months count from it, 4 report weeks each.</p> : null}
      {error ? <p style={{ color: '#b91c1c' }}>{error}</p> : null}
      {list ? <PeriodStrip tiles={tiles} label="PMC months" disabled={busy} onPick={pick} /> : null}
      {phone ? (
        <div className="pmc-cards">
          {!list || list.length === 0 ? <p className="empty-state">{!list ? 'Loading…' : 'No monthly reports yet. A Draft is made when the last weekly report of a month is approved.'}</p> : list.map((r) => (
            <div key={r.id} className="pmc-card">
              <button type="button" className="pmc-card__main" disabled={busy} onClick={() => onOpen(r)}>
                <b>{r.report_no || 'MPR'} · Month {r.month_no}</b>
                <span style={{ justifySelf: 'end' }}><StatusChip status={r.status} /></span>
                <small>{period(r)} · {r.submitted_by_name || r.created_by_name}{r.status === 'approved' && r.approved_by_name ? <><br />Checked by {r.approved_by_name}</> : null}</small>
                <ChevronRight size={17} color="#94a3b8" style={{ justifySelf: 'end' }} />
                {r.status === 'returned' && r.return_reason ? <small className="why">Sent back: {r.return_reason}</small> : null}
              </button>
              <div className="pmc-card__acts">
                <button type="button" data-m-icon="no" disabled={busy} onClick={() => onOpen(r)}><Pencil size={16} /> Edit</button>
                <button type="button" data-m-icon="no" disabled={printing === r.id} onClick={() => void print(r)}><Printer size={16} /> Print / PDF</button>
                {r.status !== 'approved' || me.is_admin ? <button type="button" data-m-icon="no" className="del" onClick={() => void remove(r)}><Trash2 size={16} /> Delete</button> : null}
              </div>
            </div>
          ))}
        </div>
      ) : <div style={{ overflowX: 'auto' }}>
        <table className="data-table pmc-table" style={{ minWidth: 720 }}>
          <thead><tr><th>Report No.</th><th>PMC month</th><th>Period</th><th>Status</th><th>Prepared by</th><th>Checked by</th><th>Actions</th></tr></thead>
          <tbody>
            {!list || list.length === 0 ? (
              <tr><td colSpan={7} className="empty-state">{!list ? 'Loading…' : 'No monthly reports yet. A Draft is made when the last weekly report of a month is approved, or click “New monthly report”.'}</td></tr>
            ) : list.map((r) => (
              <tr key={r.id}>
                <td style={{ whiteSpace: 'nowrap' }}><NoLink title="Open" onClick={() => onOpen(r)}>{r.report_no || 'Open'}</NoLink></td>
                <td style={{ whiteSpace: 'nowrap' }}>Month {r.month_no} <span className="pmc-muted">· Weeks {r.month_no * 4 - 3}–{r.month_no * 4}</span></td>
                <td style={{ whiteSpace: 'nowrap' }}>{period(r)}</td>
                <td><StatusChip status={r.status} />{r.status === 'returned' && r.return_reason ? <div className="pmc-reason">{r.return_reason}</div> : null}</td>
                <td><PersonCell name={r.submitted_by_name || r.created_by_name} /></td>
                <td>{r.status === 'approved' ? <PersonCell name={r.approved_by_name} at={r.approved_at} /> : <span className="pmc-muted">-</span>}</td>
                <td style={{ whiteSpace: 'nowrap' }}><span className="pmc-actions">
                  <button className="icon-button" type="button" title="Edit" disabled={busy} onClick={() => onOpen(r)}><Pencil size={16} /></button>
                  <button className="icon-button" type="button" title="Print / PDF" disabled={printing === r.id} onClick={() => void print(r)}><Printer size={16} /></button>
                  {r.status !== 'approved' || me.is_admin ? <button className="icon-button" type="button" title="Delete" onClick={() => void remove(r)}><Trash2 size={16} /></button> : null}
                </span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>}
    </>
  )
}

// ---------------------------------------------------------------- form

export function MonthlyEditor({ project, me, initial, monthNo, onClose }: {
  project: PmcProject; me: PmcIndex['me']; initial: Mpr | null; monthNo: number; onClose: () => void
}) {
  const [report, setReport] = useState<Mpr | null>(initial)
  const [month, setMonth] = useState(initial?.month_no ?? monthNo)
  const [d, setD] = useState<MprData>(() => (initial ? normalizeMpr(initial.data, project) : emptyMpr(project)))
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [source, setSource] = useState<MprSource | null>(null)
  const [filling, setFilling] = useState(false)
  const id = report?.id ?? null
  const status = report?.status ?? 'draft'
  const checker = canCheck(me, project)
  const locked = status === 'approved' && !checker
  const back = useFormBack(() => !dirty || window.confirm('Leave without saving your changes?'), onClose)
  const up = (fn: (x: MprData) => MprData) => { setD((x) => fn(structuredClone(x))); setDirty(true) }
  const [reasonBox, askReason] = useReasonBox()
  const draft = useFormDraft(`pmc-mpr:${initial?.id ?? `new-${project.id}`}`, { d, month }, (v) => { setD(v.d); setMonth(v.month); setDirty(true) }, { dirty })
  const set = <K extends keyof MprData>(k: K, v: MprData[K]) => up((x) => ({ ...x, [k]: v }))
  const packages = project.work_packages?.length ? project.work_packages : WORK_PACKAGES
  const p = project.start_date ? monthPeriod(project.start_date, month) : null

  const fill = async (no: number, ask: boolean) => {
    if (ask && !window.confirm('Fill progress, work packages, billing to date, quality, safety and PMC services again from this month’s reports? What you typed in those parts is replaced.\n\nSummary points and the plan for next month are filled too, unless you changed them: then they stay as you wrote them.')) return
    setFilling(true)
    try {
      const { data, source: s } = await mprApi.fill(project.id, no, d)
      setSource(s)
      setD(normalizeMpr(data, project))
      setDirty(true)
      if (ask) showSaved(s.dprs ? `Filled from ${s.dprs} DPRs and ${s.weekly.length} weekly report${s.weekly.length === 1 ? '' : 's'}` : 'No approved DPRs in this month yet')
    } catch (e) {
      window.alert((e as Error).message || 'Could not fill the report')
    } finally {
      setFilling(false)
    }
  }
  // A new report is filled from its month when it opens
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!initial) void fill(month, false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const changeMonth = (v: string) => {
    const no = Number(v)
    if (!no) return
    setMonth(no)
    setDirty(true)
    if (!initial || window.confirm('Fill this report again from the reports of the new month?')) void fill(no, false)
  }

  const save = async (quiet = false): Promise<Mpr | null> => {
    if (status === 'approved' && !window.confirm('This report is approved. Saving a change puts it back to draft, and it must be checked again. Go on?')) return null
    setSaving(true)
    try {
      const data = cleanMpr(d)
      const body = { project_id: project.id, month_no: month, data }
      const saved = id ? await mprApi.update(id, body) : await mprApi.create(body)
      setReport(saved)
      setD(data)
      setDirty(false)
      draft.clear()
      if (!quiet) showSaved('Monthly report saved')
      return saved
    } catch (e) {
      window.alert((e as Error).message || 'Could not save the report')
      return null
    } finally {
      setSaving(false)
    }
  }

  const act = async (what: 'submit' | 'approve' | 'back') => {
    let current = report
    if (what === 'submit' && (dirty || !current)) current = await save(true)
    if (!current) return
    if (what === 'approve' && dirty) { window.alert('Save your changes first.'); return }
    let reason = ''
    if (what === 'back') {
      const preparer = current.submitted_by_name || current.created_by_name
      reason = (await askReason({ title: preparer ? `Send back to ${preparer}` : 'Send back', note: 'They get a notice with your reason, fix the report and send it again.', label: 'What should be changed?', confirm: 'Send back' })) ?? ''
      if (!reason) return
    }
    setSaving(true)
    try {
      const r = what === 'submit' ? await mprApi.submit(current.id) : what === 'approve' ? await mprApi.approve(current.id) : await mprApi.sendBack(current.id, reason)
      setReport(r)
      showSaved(what === 'submit' ? (checkersOf(project) ? `Sent to ${checkersOf(project)} for checking` : 'Sent for checking') : what === 'approve' ? 'Monthly report approved' : 'Sent back')
    } catch (e) {
      window.alert((e as Error).message || 'Could not do that')
    } finally {
      setSaving(false)
    }
  }

  const print = () => {
    if (!p) return
    const base = report ?? { report_no: '', status: 'draft' as const, submitted_by_name: '', created_by_name: '', submitted_at: null, approved_by_name: '', approved_at: null }
    openMprPrint(mprPrintInput(project, { ...base, month_no: month, period_start: p.start, period_end: p.end }, d), window.open('', '_blank'))
  }

  const upto = [todayIso(), p?.end ?? ''].sort()[1]
  const months = project.start_date ? projectMonths(project.start_date, upto).reverse() : []
  const n = (v: string) => v.replace(/[^\d.,/ -]/g, '')
  const of = monthsOf(project)

  const actions = (
    <>
      <button type="button" data-m-icon="no" className="btn pmc-b-print" style={tone.print} onClick={print}><Printer size={16} /> Print<span className="pmc-pdf"> / PDF</span></button>
      {status === 'draft' || status === 'returned' ? <button type="button" data-m-icon="no" className="btn pmc-b-send" style={tone.send} disabled={saving} onClick={() => void act('submit')}><Send size={16} /> Send for checking</button> : null}
      {status === 'submitted' && checker ? <>
        <button type="button" className="btn btn-primary" style={{ background: '#047857' }} disabled={saving} onClick={() => void act('approve')}><Check size={16} /> Approve</button>
        <button type="button" data-m-icon="no" className="btn pmc-b-back" style={tone.back} disabled={saving} onClick={() => void act('back')}><Undo2 size={16} /> Send back</button>
      </> : null}
      {!locked ? <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void save()}><Save size={16} /> {saving ? 'Saving…' : 'Save'}</button> : null}
    </>
  )

  const pair = (title: string, rows: Array<[string, keyof MprData['quality'] | keyof MprData['safety'], keyof MprData['quality'] | keyof MprData['safety']]>, part: 'quality' | 'safety') => (
    <div>
      <span style={{ ...label, fontWeight: 700, color: '#0b2a63' }}>{title}</span>
      <div className="pmc-qc" style={{ gridTemplateColumns: '1fr' }}>
        {rows.map(([name, m, t]) => (
          <div key={name} className="pmc-qc__row">
            <span>{name}</span>
            <input className="input" placeholder="Month" aria-label={`${name} month`} value={(d[part] as unknown as Record<string, string>)[m]} onChange={(e) => up((x) => { (x[part] as unknown as Record<string, string>)[m] = n(e.target.value); return x })} />
            <input className="input" placeholder="To date" aria-label={`${name} to date`} value={(d[part] as unknown as Record<string, string>)[t]} onChange={(e) => up((x) => { (x[part] as unknown as Record<string, string>)[t] = n(e.target.value); return x })} />
          </div>
        ))}
      </div>
    </div>
  )

  return (
    <div style={page} className="pmc-ed">
      <style>{LINES_CSS}</style>
      {reasonBox}
      <div className="pmc-top" style={{ position: 'sticky', top: 0, zIndex: 3, ...card, padding: '10px 14px', boxShadow: '0 2px 8px rgba(15,23,42,.06)' }}>
        <div className="pmc-back"><button type="button" className="ghost-button" onClick={back}><ArrowLeft size={16} /> Back</button></div>
        <div className="pmc-title" style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'center' }}>
          <b style={{ color: '#0b2a63', whiteSpace: 'nowrap' }}>{report?.report_no || 'New monthly report'} · Month {month}{p ? ` · ${spanText(p.start, p.end)}` : ''}</b>
          <StatusChip status={status} />
        </div>
        <div className="pmc-acts" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>{actions}</div>
      </div>
      {draft.banner}
      {status === 'returned' && report?.return_reason ? <p style={{ ...card, borderColor: '#fecaca', background: '#fef2f2', color: '#b91c1c' }}><b>Sent back:</b> {report.return_reason}</p> : null}
      {status === 'submitted' && !checker ? <p style={{ ...card, background: '#fffbeb', borderColor: '#fde68a' }}>Waiting for {checkersOf(project) || 'an admin'} to check it.</p> : null}
      {status === 'approved' ? <p style={{ ...card, background: '#ecfdf5', borderColor: '#a7f3d0' }}>Approved by {report?.approved_by_name}{report?.approved_at ? `, ${dateTimeOf(new Date(report.approved_at))}` : ''}. The client sees it in the client portal. {checker ? 'A change you save puts it back to draft.' : 'Only those who check the reports can change it now.'}</p> : null}

      <fieldset disabled={locked} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <div style={card}>
          <div className="pmc-wtop">
            <div style={{ width: 330 }}><span style={label}>PMC month (4 report weeks)</span>
              <Dropdown value={String(month)} ariaLabel="PMC month" onChange={changeMonth}
                options={months.map((m) => ({ value: String(m.no), label: `Month ${m.no} · Weeks ${m.weeks[0]}–${m.weeks[1]} · ${spanText(m.start, m.end)}` }))} /></div>
            <button type="button" className="btn btn-secondary" disabled={filling || !p} onClick={() => void fill(month, true)} title="From this month's DPRs, weekly reports, schedule and pour cards"><Download size={15} /> {filling ? 'Filling…' : 'Fill from reports'}</button>
            <span style={{ ...hint, marginLeft: 0 }}>
              {p ? `${calendarMonths(p.start, p.end)} · ` : ''}{of ? `PMC month ${month} ${of}` : 'PMC months not set (Edit project)'}
              {source ? ` · ${source.dprs} approved DPRs, ${source.weekly.length} weekly report${source.weekly.length === 1 ? '' : 's'}${source.weekly.length ? ` (${source.weekly.map((w) => w.report_no).join(', ')})` : ''}${source.schedule ? `, schedule ${source.schedule.report_no}` : ', no schedule'}${source.pours ? `, ${source.pours} pour card${source.pours === 1 ? '' : 's'}` : ''}` : ''}
            </span>
          </div>
          <div className="pmc-wtop" style={{ marginTop: 14 }}>
            <div><span style={label}>Overall Status</span><Pick options={OVERALL.map((o) => ({ v: o.v, l: o.l }))} value={d.overall} onChange={(v) => set('overall', v as MprData['overall'])} /></div>
            <div><span style={label}>Progress % (Plan / Actual)</span>
              <span className="pmc-pct"><input className="input" placeholder="Plan" inputMode="decimal" value={d.planned_pct} onChange={(e) => set('planned_pct', n(e.target.value))} />
                <input className="input" placeholder="Actual" inputMode="decimal" value={d.actual_pct} onChange={(e) => set('actual_pct', n(e.target.value))} /></span></div>
          </div>
        </div>

        <div style={card}>
          <h3 style={head}>01 · Summary<span style={hint}>Short points</span></h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
            <Points title="Achieved this month" list={d.achieved} onChange={(l) => set('achieved', l)} />
            <Points title="Concerns / delays" list={d.concerns} onChange={(l) => set('concerns', l)} />
            <Points title="Decisions needed from Client" list={d.decisions} onChange={(l) => set('decisions', l)} />
          </div>
        </div>

        <div style={card}>
          <h3 style={head}>02 · Work package progress<span style={hint}>From the Project Schedule at the month’s end</span></h3>
          <Lines rows={d.packages} onChange={(l) => set('packages', l)} make={emptyPackage} addLabel="Another work package" packages={packages}
            cols={[
              { key: 'package', label: 'Work package', width: 260, kind: 'package' },
              { key: 'planned', label: 'Planned %', width: 90, kind: 'num' },
              { key: 'actual', label: 'Actual %', width: 90, kind: 'num' },
              { key: 'status', label: 'Status', width: 190, options: [{ v: 'on_time', l: 'On time' }, { v: 'delayed', l: 'Delayed' }] },
              { key: 'remarks', label: 'Remarks', width: 240 },
            ]} />
        </div>

        <div style={card}>
          <h3 style={head}>03 · Contractor billing<span style={hint}>Amounts in ₹, excluding GST · claimed / verified to date from the weekly reports’ bills; rows and contract values from last month</span></h3>
          <Lines rows={d.bills} onChange={(l) => set('bills', l)} make={emptyBill} addLabel="Another contractor" numbered={false}
            cols={[
              { key: 'contractor', label: 'Contractor', width: 200 },
              { key: 'contract_value', label: 'Contract value', width: 120, kind: 'num' },
              { key: 'claimed', label: 'Claimed to date', width: 120, kind: 'num' },
              { key: 'verified', label: 'Verified to date', width: 120, kind: 'num' },
              { key: 'paid', label: 'Paid to date', width: 120, kind: 'num' },
              { key: 'pending_with', label: 'Pending with', width: 160 },
            ]} />
          <div className="pmc-wgrid" style={{ marginTop: 14 }}>
            <label><span style={label}>Variations this month: Submitted ₹</span><input className="input" inputMode="decimal" value={d.var_submitted} onChange={(e) => set('var_submitted', n(e.target.value))} /></label>
            <label><span style={label}>Recommended ₹</span><input className="input" inputMode="decimal" value={d.var_recommended} onChange={(e) => set('var_recommended', n(e.target.value))} /></label>
            <label><span style={label}>Approved by Client ₹</span><input className="input" inputMode="decimal" value={d.var_approved} onChange={(e) => set('var_approved', n(e.target.value))} /></label>
            <label><span style={label}>Forecast final cost vs budget ₹</span><input className="input" inputMode="decimal" value={d.forecast} onChange={(e) => set('forecast', n(e.target.value))} /></label>
            <div><span style={label}>Over / under budget</span><Pick options={[{ v: 'over', l: 'Over' }, { v: 'under', l: 'Under' }]} value={d.forecast_side} onChange={(v) => set('forecast_side', v as MprData['forecast_side'])} /></div>
          </div>
        </div>

        <div style={card}>
          <h3 style={head}>04 · Quality & safety<span style={hint}>Concrete and cubes from the pour cards, NCRs from the weekly reports, safety from the DPRs</span></h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(340px, 100%), 1fr))', gap: 16 }}>
            {pair('Quality', [['Concrete poured (cum)', 'poured_m', 'poured_t'], ['Cube results – pass / fail', 'cubes_m', 'cubes_t'], ['NCRs raised / open', 'ncr_m', 'ncr_t']], 'quality')}
            {pair('Safety', [['Accidents / injuries', 'acc_m', 'acc_t'], ['Near misses', 'near_m', 'near_t'], ['Unsafe acts reported / closed', 'unsafe_m', 'unsafe_t']], 'safety')}
          </div>
        </div>

        <div style={card}>
          <h3 style={head}>05 · Plan for next month<span style={hint}>Activities of the project schedule due in the next 4 weeks</span></h3>
          <Lines rows={d.plan} onChange={(l) => set('plan', l)} make={emptyPlan} addLabel="Another activity"
            cols={[
              { key: 'activity', label: 'Activity / milestone', width: 340 },
              { key: 'by', label: 'By', width: 180 },
              { key: 'target', label: 'Target', width: 160, kind: 'date' },
            ]} />
        </div>

        <div style={card}>
          <h3 style={head}>06 · PMC services this month<span style={hint}>Supports the monthly PMC invoice (Cl. 9.2) · counted from the reports, meetings typed</span></h3>
          <div className="pmc-wgrid">
            {([['dprs', 'DPRs'], ['weekly', 'Weekly reports'], ['visits', 'Senior PM visits'], ['meetings', 'Weekly meetings'], ['bills', 'Bills verified'], ['md_pm', 'PMC man-days (PM)'], ['md_se', 'PMC man-days (SE)']] as const).map(([k, l]) => (
              <label key={k}><span style={label}>{l}</span><input className="input" inputMode="numeric" value={d.services[k]} onChange={(e) => up((x) => { x.services[k] = n(e.target.value); return x })} /></label>
            ))}
          </div>
          <label style={{ display: 'block', maxWidth: 320, marginTop: 14 }}><span style={label}>Received by – Client</span><input className="input" value={d.client_rep} onChange={(e) => set('client_rep', e.target.value)} /></label>
        </div>
      </fieldset>

      <div className="pmc-end" style={{ ...card, padding: '14px', textAlign: 'center' }}>
        {dirty ? <div style={{ fontSize: '0.82rem', color: '#b45309', marginBottom: 8 }}>Changes not saved yet</div> : null}
        <div className="pmc-foot">
          <button type="button" data-m-icon="no" className="ghost-button pmc-foot-back" onClick={back}><ArrowLeft size={16} /> Back</button>
          {actions}
        </div>
      </div>
    </div>
  )
}
