import { useEffect, useMemo, useRef, useState } from 'react'
import { useFormDraft } from '../components/FormDraft'
import { LoadingScreen } from '../components/LoadingScreen'
import { waitingHtml } from '../lib/printBack'
import { useAddressedRecord } from '../lib/useRecordAddress'
import { ArrowLeft, Camera, Check, ChevronRight, ExternalLink, GripVertical, ImagePlus, LocateFixed, MapPin, MessageSquare, Minus, Pencil, Plus, Printer, Save, Send, Trash2, Undo2, X } from 'lucide-react'
import {
  DEFAULT_MAN_COLUMNS, MAN_COLUMNS, MAX_MAN_COLUMNS, isFixedCol, orderCols, manpowerFor, PROJECT_MANAGER, SENIOR_PM, SENIOR_SE, SITE_ENGINEER, WEATHER, WORK_PACKAGES, dayNo, dmy, longDate, emptyData, emptyMaterial, emptyPhoto, emptyWork,
  NEW_PMC_KEY, coordsIn, normalizeData, isBlankWork, OPEN_PMC_KEY, photoBlob, pmcApi, stampPhoto, teamRow, todayIso, total, workHours, SAFETY_OPTIONS, INCIDENT_OPTIONS,
  type PmcData, type PmcIndex, type PmcProject, type PmcProjectInput, type PmcReport, type PmcReportRow, type TeamRow,
} from '../lib/pmc'
import { CommentsChip, PersonCell } from '../components/PmcListCells'
import { openPmcPrint } from '../lib/pmcPrint'
import { EngineerPicker } from '../components/EngineerPicker'
import { siteWeather } from '../lib/pmcWeather'
import { materialsHtml, openMaterialsPrint, type MaterialFilters } from '../lib/pmcMaterialsPrint'
import { ComboInput } from '../components/ComboInput'
import { SITE_UNITS, SITE_UNIT_HINTS, fixUnit } from '../lib/units'
import { useReasonBox } from '../components/ReasonBox'
import { moved, usePhotoDrag } from '../lib/usePhotoDrag'
import { Dropdown } from '../components/Dropdown'
import { UserMultiSelect } from '../components/UserMultiSelect'
import { NoLink } from '../components/NoLink'
import { Select } from '../components/Select'
import { DateInput } from '../components/DateInput'
import { PmcComments } from '../components/PmcComments'
import { TimeWheel } from '../components/TimeWheel'
import { dateTimeOf } from '../lib/time'
import { locate } from '../lib/hr'
import { showSaved } from '../lib/toast'
import { solid } from '../lib/pmcBlank'
import { useMobileLayout } from '../mobile/useMobile'
import { Pick, StatusChip } from '../components/PmcUi'
import { addLine, canCheck, card, cell, checkersOf, grid, head, hint, label, note, page, tone, useFormBack } from '../lib/pmcUi'
import { WeeklyEditor, WeeklyList } from './PmcWeekly'
import { OPEN_WPR_KEY, wprApi, type Wpr } from '../lib/pmcWeekly'
import { ScheduleEditor, ScheduleList } from './PmcSchedule'
import { VisitEditor, VisitList } from './PmcVisit'
import { OPEN_VISIT_KEY, visitApi, type Visit } from '../lib/pmcVisit'
import { OPEN_SCHEDULE_KEY, newScheduleData, scheduleApi, type SchedData, type SchedUpdate } from '../lib/pmcSchedule'
import { MonthlyEditor, MonthlyList } from './PmcMonthly'
import { OPEN_MPR_KEY, mprApi, type Mpr } from '../lib/pmcMonthly'
import { PourEditor, PourList } from './PmcPour'
import { OPEN_POUR_KEY, pourApi, type Pour } from '../lib/pmcPour'

const PROJECT_KEY = 'pmc_project'


/** One part of the project form: a heading and its boxes, in a light panel */
function FormSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 12, background: '#f8fafc', display: 'grid', gap: 10 }}>
      <h4 style={{ margin: 0, fontSize: '0.8rem', fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: '#0b2a63' }}>{title}</h4>
      {children}
    </section>
  )
}



/** The form's own look: joined buttons, compact tables and rows that fold on a phone */
const PMC_CSS = `
.pmc-form-row{display:grid;gap:10px;align-items:start}
.pmc-mac{display:flex;gap:8px;align-items:center;cursor:pointer;min-height:38px}
.pmc-mac input{width:18px;height:18px;flex:none;accent-color:#0b2a63;cursor:pointer}
.pmc-mac--head{padding:9px 12px;background:#f8fafc;font-weight:600;color:#0b2a63;font-size:.88rem}
.pmc-mac--head small{font-weight:400;color:#94a3b8;margin-left:auto}
.pmc-cols{flex-wrap:wrap;cursor:default;gap:6px 16px;border-bottom:1px solid #e2e8f0}
.pmc-cols label{display:inline-flex;gap:6px;align-items:center;font-weight:500;color:#334155;cursor:pointer}
.pmc-col-added{display:inline-flex;gap:4px;align-items:center;padding:1px 2px 1px 8px;border-radius:6px;background:#eff6ff;color:#1d4ed8;font-weight:600;font-size:.82rem}
.pmc-col-added .ghost-button,.pmc-col-new .ghost-button{padding:2px 5px;min-height:0;line-height:1}
.pmc-col-new{display:inline-flex;gap:4px;align-items:center}
.pmc-col-new .input{width:120px;height:28px;padding:2px 8px;font-size:.82rem}
.pmc-seg{display:inline-flex;flex-wrap:nowrap;border:1px solid #cbd5e1;border-radius:8px;overflow:hidden;background:#fff;vertical-align:middle}
.pmc-seg button{border:0;border-left:1px solid #e2e8f0;padding:9px 12px;font-size:.8rem;line-height:1.2;background:#fff;color:#334155;cursor:pointer;white-space:nowrap}
.pmc-seg button:first-child{border-left:0}
.pmc-seg button:hover{background:#f1f5f9}
.pmc-seg button[aria-pressed="true"]{background:#0b2a63;color:#fff}
.pmc-ed .input{height:38px;min-height:38px;padding:7px 10px;font-size:.86rem;width:100%;min-width:0;border-radius:6px}
.pmc-ed .input::placeholder{color:#b6c0cd}
/* Pick-or-type boxes: the text stops before the arrow, with … when it is longer */
.pmc-ed .dd-combo>.input{padding-right:30px;text-overflow:ellipsis}
.pmc-tbl{width:100%;min-width:0;border-collapse:collapse;font-size:.88rem}
.pmc-tbl th{text-align:center;font-weight:600;color:#64748b;font-size:.76rem;padding:9px 10px;background:#f8fafc;border-bottom:1px solid #e2e8f0;white-space:nowrap}
.pmc-tbl td{padding:8px 10px;border-bottom:1px solid #f1f5f9;vertical-align:middle}
.pmc-tbl tr:last-child td{border-bottom:0}
.pmc-top{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:10px;align-items:center}
/* The top bar's buttons: smaller, on one line */
.pmc-top>.pmc-acts{flex-wrap:nowrap!important}
.pmc-top>.pmc-acts .btn{min-height:34px;height:34px;padding:0 12px;font-size:.84rem;gap:6px;white-space:nowrap}
.pmc-top>.pmc-acts .btn svg{width:15px;height:15px}
.pmc-top>.pmc-title>b{overflow:hidden;text-overflow:ellipsis}
.pmc-tbl{table-layout:fixed}
.pmc-tbl th:first-child{text-align:left}
.pmc-tbl .n{width:84px;text-align:center;padding-left:4px;padding-right:4px}
.pmc-tbl th.n{white-space:normal;line-height:1.25;overflow-wrap:anywhere;vertical-align:bottom}
.pmc-tbl .n .input{text-align:center;padding:6px 4px}
.pmc-tbl tr.tot td{background:#f8fafc;font-weight:700;border-top:1px solid #e2e8f0}
.pmc-photos{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px}
.pmc-nophoto{height:150px;border-radius:6px;background:#f8fafc;border:1px dashed #cbd5e1;display:flex;gap:8px;align-items:center;justify-content:center}
.pmc-foot{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}
.pmc-foot-back{margin-right:auto}
.pmc-box{border:1px solid #e2e8f0;border-radius:8px;overflow:hidden}
.pmc-two{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:16px;align-items:start}
.pmc-grid{display:grid;gap:10px;align-items:center;padding:10px 8px;border-bottom:1px solid #f1f5f9;border-radius:6px}
.pmc-grid:not(.hd):hover{background:#f8fafc}
.pmc-grid.hd{padding:9px 8px;font-size:.74rem;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:.03em;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;margin-bottom:2px}
.pmc-grid.hd>span.l{text-align:left}
.pmc-grid.hd>span{text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pmc-work{grid-template-columns:22px minmax(0,1.4fr) minmax(0,2.1fr) minmax(0,1fr) 80px 80px 128px}
.pmc-work .sched{grid-column:2/-1;display:flex;gap:8px}
.pmc-work .sched select{flex:1;min-width:0}
.pmc-work .sched .pct{width:120px;flex:none}
.pmc-mat{grid-template-columns:minmax(0,1.7fr) minmax(0,1fr) 80px 80px 176px 132px}
.pmc-mat .rem{grid-column:1/-1}
.pmc-mat .seg2{min-width:0}.pmc-mat .seg2 .pmc-seg button{flex:1 1 auto}
.pmc-team{grid-template-columns:minmax(0,1fr) minmax(0,1.2fr) 236px 118px 118px minmax(0,1.3fr)}
.pmc-grid .pk{font-size:.84rem;font-weight:500;color:#1e293b;line-height:1.3}
.pmc-grid .no{font-size:.8rem;font-weight:600;color:#94a3b8;text-align:center}
.pmc-grid .pmc-seg{width:100%}.pmc-grid .pmc-seg button{flex:1;padding:9px 4px;font-size:.76rem}
.pmc-grid .unit{min-width:0}.pmc-grid .unit .dd-combo{min-width:0}.pmc-grid .unit .dd-combo>.input{padding-left:8px;padding-right:20px}.pmc-grid .unit .dd-combo>svg{right:4px;width:13px;height:13px}
.pmc-grid .cellx{display:flex;gap:4px;align-items:center;min-width:0}
.pmc-grid .cellx .x{flex:none;align-self:center;border:0;background:none;color:#94a3b8;cursor:pointer;padding:2px;border-radius:4px;display:inline-flex}
.pmc-grid .cellx .x:hover{color:#dc2626;background:#fef2f2}
@media (max-width:1000px){
  .pmc-two{grid-template-columns:1fr}
  .pmc-top{grid-template-columns:auto 1fr}.pmc-top>div:last-child{grid-column:1/-1;justify-content:center}
  .pmc-grid.hd{display:none}
  .pmc-grid{padding:10px 0}
  .pmc-work{grid-template-columns:26px minmax(0,1fr) minmax(0,1fr) 64px 64px}
  .pmc-work .loc{grid-column:2/4}
  .pmc-work .pk,.pmc-work .wide,.pmc-work .st,.pmc-work .spec{grid-column:2/-1}
  .pmc-mat{grid-template-columns:minmax(0,1fr) minmax(0,1fr) 64px 64px}
  .pmc-mat .chal{grid-column:1/3}
  .pmc-mat .wide,.pmc-mat .spec{grid-column:1/-1}.pmc-mat .seg2{grid-column:span 2}
  .pmc-team{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
  .pmc-team .pk,.pmc-team .wide,.pmc-team .pmc-seg,.pmc-team>.input{grid-column:1/-1}
}
@media (max-width:768px){
.pmc-assign{grid-template-columns:1fr!important}
.pmc-form-row{grid-template-columns:1fr!important}
.pmc-site-row{grid-template-columns:1fr 1fr!important}
  .pmc-ed,.pmc-page{padding:0!important}
  .pmc-page>.surface{padding:14px!important;border-radius:16px;margin-bottom:12px!important}
  .pmc-ed>fieldset>div,.pmc-ed>.pmc-end{padding:14px!important;border-radius:16px!important;margin-bottom:12px!important}
  .pmc-ed h3{font-size:1rem!important;margin-bottom:12px!important}
  .pmc-ed h3>span{display:block;margin:3px 0 0!important;line-height:1.35}
  .pmc-ed h3>.ghost-button{display:flex!important;width:100%;margin:10px 0 0!important}
  .pmc-ed .input{height:44px;border-radius:10px}
  .pmc-ed button.dd-box--chips{height:auto;min-height:44px}
  .pmc-top{position:static!important;display:flex;gap:10px;padding:10px 14px!important;border-radius:16px!important;margin-bottom:12px!important;box-shadow:none!important}
  .pmc-top>.pmc-title{flex:1;min-width:0;justify-content:space-between!important}
  .pmc-top>.pmc-title>b{white-space:normal!important;line-height:1.35}
  .pmc-top>.pmc-acts{display:none!important}
  .m-content--module .pmc-top>.pmc-back{display:none}
  .pmc-date{width:100%!important}
  .pmc-seg{max-width:100%;border-radius:10px}
  /* Forms: a choice row that does not fit wraps onto the next line as separate buttons, instead of being cut off */
  .pmc-ed .pmc-seg{display:flex;flex-wrap:wrap;gap:6px;border:0;border-radius:0;background:none;overflow:visible;width:100%}
  .pmc-ed .pmc-seg button,.pmc-ed .pmc-seg button:first-child{flex:1 1 auto;min-height:42px;border:1px solid #cbd5e1;border-radius:8px;background:#fff}
  .pmc-ed .pmc-seg button[aria-pressed="true"]{background:#0b2a63;border-color:#0b2a63;color:#fff}
  .pmc-kinds{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;border:0;border-radius:0;background:none;max-width:none;margin:0 -14px 12px!important;padding:2px 14px;scroll-padding:0 14px}
  .pmc-kinds::-webkit-scrollbar{display:none}
  .pmc-kinds button,.pmc-kinds button:first-child{flex:0 0 auto;min-height:38px;padding:0 15px;border:1px solid #cbd5e1;border-radius:999px;background:#fff;color:#334155;font-size:.86rem;font-weight:600;white-space:nowrap}
  .pmc-kinds button[aria-pressed="true"]{background:#0b2a63;border-color:#0b2a63;color:#fff}
  .pmc-grid .pmc-seg button{min-height:42px;font-size:.82rem}
  .pmc-wx{width:100%}
  .pmc-seg--many{display:flex;width:100%}
  .pmc-seg--many button{flex:1 1 auto;min-height:42px;padding:0 4px;font-size:.76rem}
  .pmc-grid:not(.hd){position:relative;gap:8px;padding:12px;margin-bottom:10px;border:1px solid #e2e8f0;border-radius:12px;background:#fbfcfe}
  .pmc-grid .cellx .x{width:40px;height:40px;align-items:center;justify-content:center}
  .pmc-team .pk:first-child{font-size:.76rem;font-weight:600;color:#64748b;margin-bottom:-4px}
  .pmc-team .pk.cellx{font-size:.98rem;font-weight:600;min-height:28px}
  .pmc-team .pk.cellx .x{position:absolute;top:6px;right:6px}
  .pmc-work{grid-template-columns:68px 68px minmax(0,1fr)}
  .pmc-work .no,.pmc-work .pk,.pmc-work .wide,.pmc-work .loc,.pmc-work .spec,.pmc-work .sched{grid-column:1/-1}
  .pmc-work .st{grid-column:auto}
  .pmc-work .no{text-align:left;font-size:.8rem;color:#64748b;line-height:24px}
  .pmc-work .no::before{content:'Work '}
  .pmc-work .cellx .x{position:absolute;top:4px;right:6px}
  .pmc-mat{grid-template-columns:minmax(0,1fr) minmax(0,1fr) 68px 68px}
  .pmc-box{border-radius:12px}
  .pmc-tbl th{padding:8px 4px;font-size:.7rem}
  .pmc-tbl td{padding:5px 4px;font-size:.86rem;line-height:1.25}
  .pmc-tbl th:first-child,.pmc-tbl td:first-child{padding-left:10px}
  .pmc-tbl .n{width:56px;padding-left:3px;padding-right:3px}
  .pmc-tbl .n .input{padding:4px 2px;height:42px}
  .pmc-photos{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
  .pmc-nophoto{flex-direction:column}
  .pmc-nophoto .btn{width:112px}
  /* Form footer: no box; Back at the left, the rest to the right as wide as their text; outlined, Save filled */
  .pmc-ed>.pmc-end{background:none!important;border:0!important;box-shadow:none!important;padding:0!important;margin-top:24px!important}
  .pmc-foot{justify-content:flex-end!important;align-items:center;gap:10px 8px}
  .pmc-foot .pmc-foot-back{margin-right:auto;min-height:42px;padding:0 6px!important;border:0!important;background:none!important;box-shadow:none!important;color:#475569;font-weight:600}
  .pmc-foot .btn{flex:0 0 auto!important;min-height:42px!important;padding:0 14px!important}
  .pmc-foot .btn-primary{flex:1 0 100%!important;min-height:46px!important;justify-content:center}
  .pmc-foot .btn:not(.btn-primary){background:#fff!important;border:1.5px solid #cbd5e1!important;box-shadow:none!important}
  .pmc-foot .pmc-b-print{border-color:#93c5fd!important;color:#1d4ed8!important}
  .pmc-foot .pmc-b-send{border-color:#fdba74!important;color:#c2410c!important}
  .pmc-foot .pmc-b-back{border-color:#fca5a5!important;color:#b91c1c!important}
  .pmc-pdf{display:none}
  .pmc-projects{flex-wrap:nowrap!important;overflow-x:auto;scrollbar-width:none;margin:0 -14px;padding:0 14px}
  .pmc-projects>button{flex:0 0 auto;max-width:82%}
  .pmc-projects>.pmc-projcard{flex:0 0 auto;max-width:88%;display:inline-flex;align-items:center;gap:4px;padding-right:6px;border:1.5px solid #0b2a63;border-radius:10px;background:#eef2fb}
  .pmc-projedit{flex:none;width:38px;height:38px;display:inline-flex;align-items:center;justify-content:center;border:1px solid #c7d2fe;border-radius:8px;background:#fff;color:#0b2a63;cursor:pointer}
  .pmc-heads>.pmc-newp{min-height:38px!important;padding:0 14px!important}
  .pmc-heads{display:grid!important;grid-template-columns:1fr 1fr;width:100%;margin:0!important}
  .pmc-heads:has(>.btn:only-child){display:flex!important;width:auto!important;margin-left:auto!important}
  .pmc-page>.surface>.surface-heading:has(.btn:only-child){flex-direction:row!important;align-items:center}
  .pmc-page>.surface>.surface-heading:has(.btn:only-child)>div{width:auto!important}
  .pmc-addline{width:100%!important;margin:4px 0 0!important}
  .pmc-photos+.pmc-addline{margin-top:10px!important}
  .pmc-page>.surface>.surface-heading:has(.pmc-new){flex-direction:column!important;align-items:stretch!important}
  .pmc-new{display:flex!important;width:100%}
  .pmc-new>.btn{flex:1;min-height:44px!important;justify-content:center}
  .pmc-page>.surface>.surface-heading>.btn-primary{width:100%;min-height:44px;justify-content:center}
  .pmc-about summary{font-weight:600;color:#0b2a63;min-height:28px;line-height:28px;cursor:pointer}
  .pmc-about dl{margin:6px 0 0;display:grid;gap:8px}
  .pmc-about dt{font-size:.74rem;color:#64748b}
  .pmc-about dd{margin:0;overflow-wrap:anywhere}
  .pmc-cards{display:grid;gap:10px}
  .pmc-card{border:1px solid #e2e8f0;border-radius:14px;background:#fff;overflow:hidden}
  .pmc-card__main{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 8px;align-items:center;width:100%;padding:12px 14px;border:0;background:none;text-align:left;font:inherit;color:#0f172a;cursor:pointer}
  .pmc-card__main:active{background:#f7f9fc}
  .pmc-card__main small{font-size:.82rem;color:#64748b;line-height:1.35}
  .pmc-card__main small.why{grid-column:1/-1;color:#b91c1c}
  .pmc-card__acts{display:flex;border-top:1px solid #eef2f7}
  .pmc-card__acts button{flex:1;display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:42px;border:0;border-left:1px solid #eef2f7;background:none;font:inherit;font-size:.84rem;font-weight:600;color:#334155;cursor:pointer}
  .pmc-card__acts button:first-child{border-left:0}
  .pmc-card__acts button.del{color:#b91c1c}
}
@media (max-width:375px){
  .pmc-tbl .n{width:44px;padding-left:2px;padding-right:2px}
  .pmc-tbl th{font-size:.62rem;letter-spacing:0}
  .pmc-tbl td{font-size:.8rem}
  .pmc-mat,.pmc-work{column-gap:6px}
  .pmc-mat{grid-template-columns:minmax(0,1fr) minmax(0,1fr) 56px 56px}
  .pmc-work{grid-template-columns:56px 56px minmax(0,1fr)}
  .pmc-grid .pmc-seg button{font-size:.76rem;padding:0 2px}
}
`


const printInput = (project: PmcProject, r: Pick<PmcReport, 'report_no' | 'report_date' | 'status' | 'submitted_by_name' | 'created_by_name' | 'submitted_at' | 'approved_by_name' | 'approved_at' | 'data' | 'pours'> & { public_token?: string | null }) => ({
  project, public_token: r.public_token ?? null, report_no: r.report_no, report_date: r.report_date, status: r.status, data: r.data, pours: r.pours ?? [],
  prepared_by: r.submitted_by_name || r.created_by_name, prepared_at: r.submitted_at,
})


/** PMC (below Tenders): projects and their Daily Progress Reports (format NCS/PMC/F-01), checked by the Project Manager */
export function PmcPage() {
  const [phone] = useMobileLayout()
  const [index, setIndex] = useState<PmcIndex | null>(null)
  const [error, setError] = useState('')
  const [projectId, setProjectId] = useState<number>(() => Number(localStorage.getItem(PROJECT_KEY)) || 0)
  const [reports, setReports] = useState<PmcReportRow[]>([])
  const [loadedFor, setLoadedFor] = useState(0)
  const [editingProject, setEditingProject] = useState<PmcProject | 'new' | null>(null)
  const [editing, setEditing] = useState<{ report: PmcReport | null; date: string; key: number; /** The project's work packages may have grown */ saved?: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const keyRef = useRef(0)
  // Which reports of the project are listed
  type Kind = 'daily' | 'weekly' | 'monthly' | 'visits' | 'pours' | 'schedule' | 'materials'
  const [kind, setKind] = useState<Kind>(() => {
    if (sessionStorage.getItem(OPEN_SCHEDULE_KEY)) return 'schedule'
    if (sessionStorage.getItem(OPEN_WPR_KEY)) return 'weekly'
    if (sessionStorage.getItem(OPEN_MPR_KEY)) return 'monthly'
    if (sessionStorage.getItem(OPEN_VISIT_KEY)) return 'visits'
    if (sessionStorage.getItem(OPEN_POUR_KEY)) return 'pours'
    const k = localStorage.getItem('pmc_kind')
    return k === 'weekly' || k === 'monthly' || k === 'visits' || k === 'pours' || k === 'schedule' || k === 'materials' ? k : 'daily'
  })
  const [weekly, setWeekly] = useState<{ report: Wpr | null; week: string; key: number } | null>(null)
  const [sched, setSched] = useState<{ report: SchedUpdate | null; start: SchedData | null; baseline: boolean; key: number } | null>(null)
  const [visit, setVisit] = useState<{ report: Visit | null; key: number } | null>(null)
  const [monthly, setMonthly] = useState<{ report: Mpr | null; month: number; key: number } | null>(null)
  const [pour, setPour] = useState<{ report: Pour | null; key: number } | null>(null)
  const showKind = (k: Kind) => { setKind(k); localStorage.setItem('pmc_kind', k) }
  // Phone: the tabs scroll sideways; the open one is kept in sight
  useEffect(() => {
    document.querySelector('.pmc-kinds button[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [kind])

  const loadIndex = () => pmcApi.index().then((data) => { setIndex(data); setError('') }).catch((e: Error) => setError(e.message || 'Could not load PMC'))
  useEffect(() => { void loadIndex() }, [])

  const project = useMemo(() => {
    const list = index?.projects ?? []
    return list.find((p) => p.id === projectId) ?? list.find((p) => p.is_active) ?? list[0] ?? null
  }, [index, projectId])

  const loadReports = (id: number) => {
    return pmcApi.reports(id).then(setReports).catch((e: Error) => setError(e.message || 'Could not load the reports')).finally(() => setLoadedFor(id))
  }
  useEffect(() => { if (project) { localStorage.setItem(PROJECT_KEY, String(project.id)); void loadReports(project.id) } }, [project?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // Opened from a bell notice or the PMC dashboard
  useEffect(() => {
    if (!index) return
    const id = Number(sessionStorage.getItem(OPEN_PMC_KEY))
    const newFor = Number(sessionStorage.getItem(NEW_PMC_KEY))
    sessionStorage.removeItem(OPEN_PMC_KEY)
    sessionStorage.removeItem(NEW_PMC_KEY)
    if (!id && newFor && index.projects.some((p) => p.id === newFor && p.is_active)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setProjectId(newFor)
      setEditing({ report: null, date: todayIso(), key: ++keyRef.current })
    }
    const wpr = Number(sessionStorage.getItem(OPEN_WPR_KEY))
    sessionStorage.removeItem(OPEN_WPR_KEY)
    if (wpr) {
      wprApi.get(wpr).then((r) => { setProjectId(r.project_id); setWeekly({ report: r, week: r.week_start, key: ++keyRef.current }) })
        .catch(() => window.alert('This weekly report is no longer there.'))
    }
    const sv = Number(sessionStorage.getItem(OPEN_VISIT_KEY))
    sessionStorage.removeItem(OPEN_VISIT_KEY)
    if (sv) {
      visitApi.get(sv).then((r) => {
        setProjectId(r.project_id)
        // The team reads it from the list (Print / PDF); those who make them get the form
        const p = index.projects.find((x) => x.id === r.project_id)
        if (p && canCheck(index.me, p)) setVisit({ report: r, key: ++keyRef.current })
      }).catch(() => window.alert('This site visit report is no longer there.'))
    }
    const mpr = Number(sessionStorage.getItem(OPEN_MPR_KEY))
    sessionStorage.removeItem(OPEN_MPR_KEY)
    if (mpr) {
      mprApi.get(mpr).then((r) => { setProjectId(r.project_id); setMonthly({ report: r, month: r.month_no, key: ++keyRef.current }) })
        .catch(() => window.alert('This monthly report is no longer there.'))
    }
    const pc = Number(sessionStorage.getItem(OPEN_POUR_KEY))
    sessionStorage.removeItem(OPEN_POUR_KEY)
    if (pc) {
      pourApi.get(pc).then((r) => { setProjectId(r.project_id); setPour({ report: r, key: ++keyRef.current }) })
        .catch(() => window.alert('This pour card is no longer there.'))
    }
    const su = Number(sessionStorage.getItem(OPEN_SCHEDULE_KEY))
    sessionStorage.removeItem(OPEN_SCHEDULE_KEY)
    if (su) {
      scheduleApi.get(su).then((r) => { setProjectId(r.project_id); setSched({ report: r, start: null, baseline: false, key: ++keyRef.current }) })
        .catch(() => window.alert('This schedule update is no longer there.'))
    }
    if (!id) return
    pmcApi.get(id).then((r) => { setProjectId(r.project_id); setEditing({ report: r, date: r.report_date, key: ++keyRef.current }) })
      .catch(() => window.alert('This report is no longer there.'))
  }, [index])

  const open = async (row: PmcReportRow, then: 'edit' | 'print') => {
    if (!project) return
    const target = then === 'print' ? window.open('', '_blank') : null
    setBusy(true)
    try {
      const r = await pmcApi.get(row.id)
      if (then === 'edit') setEditing({ report: r, date: r.report_date, key: ++keyRef.current })
      else await openPmcPrint(printInput(project, { ...r, data: normalizeData(r.data, project) }), r.id, target)
    } catch (e) {
      target?.close()
      window.alert((e as Error).message || 'Could not open the report')
    } finally {
      setBusy(false)
    }
  }

  // An open DPR has its own address: /pmc/1-DPR-001 (project and DPR number: numbers start again in each project)
  const showInAddress = useAddressedRecord('pmc', 'dpr',
    (found) => {
      pmcApi.get(found.id).then((r) => { setProjectId(r.project_id); setEditing({ report: r, date: r.report_date, key: ++keyRef.current }) })
        .catch((e: Error) => window.alert(e.message || 'Could not open the report'))
    },
    () => { setEditing(null); if (project) void loadReports(project.id) })
  const edit = (r: PmcReportRow) => { void open(r, 'edit'); if (project && r.report_no) showInAddress(`${project.id}-${r.report_no}`) }

  const remove = async (r: PmcReportRow) => {
    if (!window.confirm(`Delete ${r.report_no} (${dmy(r.report_date)}) and its photos? This cannot be undone.`)) return
    try {
      await pmcApi.remove(r.id)
      setReports((list) => list.filter((x) => x.id !== r.id))
    } catch (e) {
      window.alert((e as Error).message || 'Could not delete the report')
    }
  }

  const startNew = () => {
    if (!project) return
    // A new DPR is for today; its date can be changed in the form (for a day that was missed)
    const today = todayIso()
    const taken = reports.find((r) => r.report_date === today)
    if (taken && !window.confirm(`There is already a DPR for today (${taken.report_no}). Open it from the list.\n\nOK: start a DPR for another day (change its date in the form).`)) return
    setEditing({ report: null, date: today, key: ++keyRef.current })
  }

  if (!index) {
    return <div style={{ padding: 20 }}>{error ? <p style={{ color: '#b91c1c' }}>{error} <button type="button" className="ghost-button" onClick={() => void loadIndex()}>Retry</button></p> : <LoadingScreen inline />}</div>
  }

  if (weekly && project) {
    return (
      <div><style>{PMC_CSS}</style>
        <WeeklyEditor key={weekly.key} project={project} me={index.me} initial={weekly.report} weekStart={weekly.week} onClose={() => setWeekly(null)} onSaved={() => undefined} />
      </div>
    )
  }

  if (monthly && project) {
    return (
      <div><style>{PMC_CSS}</style>
        <MonthlyEditor key={monthly.key} project={project} me={index.me} initial={monthly.report} monthNo={monthly.month} onClose={() => setMonthly(null)} />
      </div>
    )
  }

  if (pour && project) {
    return (
      <div><style>{PMC_CSS}</style>
        <PourEditor key={pour.key} project={project} me={index.me} initial={pour.report} onClose={() => setPour(null)} />
      </div>
    )
  }

  if (visit && project) {
    return (
      <div><style>{PMC_CSS}</style>
        <VisitEditor key={visit.key} project={project} initial={visit.report} onClose={() => setVisit(null)} />
      </div>
    )
  }

  if (sched && project) {
    return (
      <div><style>{PMC_CSS}</style>
        <ScheduleEditor key={sched.key} project={project} me={index.me} initial={sched.report} start={sched.start} baselineApproved={sched.baseline} onClose={() => setSched(null)} onSaved={() => undefined} />
      </div>
    )
  }

  if (editing && project) {
    return (
      <ReportEditor key={editing.key} project={project} staff={index.staff} me={index.me} initial={editing.report} date={editing.date}
        previous={reports.find((r) => r.report_date < editing.date) ?? null}
        onClose={() => { setEditing(null); showInAddress(null); void loadReports(project.id); if (editing.saved) void loadIndex() }} onSaved={() => setEditing((e) => (e ? { ...e, saved: true } : e))} />
    )
  }

  if (editingProject) {
    return (
      <ProjectForm project={editingProject === 'new' ? null : editingProject} staff={index.staff} clients={index.clients ?? []} isAdmin={index.me.is_admin}
        onClose={(saved) => {
          setEditingProject(null)
          if (saved) { setProjectId(saved.id); void loadIndex() }
        }} />
    )
  }

  const mayCheck = project ? canCheck(index.me, project) : false

  return (
    <div style={page} className="pmc-page" data-m-nofab="">
      <style>{PMC_CSS}</style>
      <section className="surface" style={{ marginBottom: 14 }}>
        <div className="surface-heading" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div><p className="section-label">Project Management Consultancy</p><h2>PMC projects</h2></div>
          <div className="pmc-heads" style={{ display: 'flex', gap: 8, marginLeft: 'auto' }}>
            {project && mayCheck && !phone ? <button type="button" data-m-icon="no" className="btn btn-secondary" onClick={() => setEditingProject(project)}><Pencil size={15} /> Edit project</button> : null}
            {/* Phone: a small "+ New" in the heading; Edit is the pencil on the open project's card */}
            <button type="button" className={`btn btn-primary${phone ? ' pmc-newp' : ''}`} onClick={() => setEditingProject('new')}><Plus size={16} /> {phone ? 'New' : 'New project'}</button>
          </div>
        </div>
        {index.projects.length === 0 ? <p className="empty-state">No projects yet. Click “New project”.</p> : (
          <div className="pmc-projects" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {index.projects.map((p) => {
              const on = project?.id === p.id
              const pencil = phone && on && mayCheck
              const chip = (
                <button key={p.id} type="button" onClick={() => setProjectId(p.id)} aria-pressed={on}
                  style={{
                    textAlign: 'left', borderRadius: 10, padding: '8px 12px', cursor: 'pointer', opacity: p.is_active ? 1 : 0.6, minWidth: 0,
                    border: pencil ? 0 : `1.5px solid ${on ? '#0b2a63' : '#cbd5e1'}`, background: pencil ? 'none' : on ? '#eef2fb' : '#fff',
                  }}>
                  <b style={{ display: 'block', color: '#0b2a63' }}>{p.short_name}</b>
                  <span style={{ fontSize: '0.78rem', color: '#64748b' }}>{p.is_active ? (p.start_date ? `Started ${dmy(p.start_date)}` : 'Active') : 'Closed'}</span>
                </button>
              )
              return pencil ? (
                <span key={p.id} className="pmc-projcard">
                  {chip}
                  <button type="button" className="pmc-projedit" title="Edit project" aria-label="Edit project" onClick={() => setEditingProject(p)}><Pencil size={16} /></button>
                </span>
              ) : chip
            })}
          </div>
        )}
        {project && phone ? (
          <details className="pmc-about" style={{ marginTop: 12, fontSize: '0.88rem', color: '#334155', padding: '8px 12px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12 }}>
            <summary>Project details</summary>
            <dl>
              {[
                ['Project', project.project], ['Client', project.client_name], ['Client representative', project.client_rep],
                ['Assigned to', project.assigned.join(', ')], ['Checks the DPRs', checkersOf(project) || 'Not set (an admin checks them)'],
                ['Site location', project.site_lat !== null ? `Set, ${project.site_radius} m around` : 'Not set'],
              ].filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
            </dl>
          </details>
        ) : project ? (
          <div style={{ marginTop: 14, fontSize: '0.88rem', color: '#334155', display: 'grid', gap: 4, padding: '12px 14px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8 }}>
            <div><b>Project:</b> {project.project}</div>
            <div><b>Client:</b> {project.client_name || '-'} &nbsp;·&nbsp; <b>Client representative:</b> {project.client_rep || '-'}</div>
            <div><b>Assigned to:</b> {project.assigned.join(', ') || '-'} &nbsp;·&nbsp; <b>Checks the DPRs:</b> {checkersOf(project) || <span style={{ color: '#b45309' }}>not set (an admin checks them)</span>}</div>
            <div><b>Site location:</b> {project.site_lat !== null
              ? <><a href={`https://www.google.com/maps?q=${project.site_lat},${project.site_lng}`} target="_blank" rel="noreferrer">Open in Google Maps</a> · check in within {project.site_radius} m counts as at work</>
              : <span style={{ color: '#b45309' }}>not set</span>}</div>
          </div>
        ) : null}
      </section>

      {project ? (
        <div className="pmc-seg pmc-kinds" role="tablist" style={{ marginBottom: 10 }}>
          <button type="button" role="tab" aria-pressed={kind === 'daily'} aria-selected={kind === 'daily'} onClick={() => showKind('daily')}>{phone ? 'Daily' : 'Daily reports (DPR)'}</button>
          <button type="button" role="tab" aria-pressed={kind === 'weekly'} aria-selected={kind === 'weekly'} onClick={() => showKind('weekly')}>{phone ? 'Weekly' : 'Weekly reports (WPR)'}</button>
          <button type="button" role="tab" aria-pressed={kind === 'monthly'} aria-selected={kind === 'monthly'} onClick={() => showKind('monthly')}>{phone ? 'Monthly' : 'Monthly reports (MPR)'}</button>
          <button type="button" role="tab" aria-pressed={kind === 'visits'} aria-selected={kind === 'visits'} onClick={() => showKind('visits')}>{phone ? 'Site visits' : 'Site visit reports (SPM)'}</button>
          <button type="button" role="tab" aria-pressed={kind === 'pours'} aria-selected={kind === 'pours'} onClick={() => showKind('pours')}>{phone ? 'Pour cards' : 'Concrete pour cards'}</button>
          <button type="button" role="tab" aria-pressed={kind === 'schedule'} aria-selected={kind === 'schedule'} onClick={() => showKind('schedule')}>{phone ? 'Schedule' : 'Project schedule'}</button>
          <button type="button" role="tab" aria-pressed={kind === 'materials'} aria-selected={kind === 'materials'} onClick={() => showKind('materials')}>Materials</button>
        </div>
      ) : null}
      {project && kind === 'materials' ? (
        <section className="surface">
          <MaterialsPanel key={project.id} project={project}
            lastApproved={loadedFor === project.id ? (reports.find((r) => r.status === 'approved')?.report_date ?? '') : null} />
        </section>
      ) : project && kind === 'schedule' ? (
        <section className="surface">
          <ScheduleList key={project.id} project={project} me={index.me} busy={busy}
            onOpen={(r) => {
              setBusy(true)
              scheduleApi.list(r.project_id).then(async (list) => {
                const full = await scheduleApi.get(r.id)
                setSched({ report: full, start: null, baseline: list.some((x) => x.status === 'approved' && x.data_date < full.data_date) || full.status === 'approved', key: ++keyRef.current })
              }).catch((e: Error) => window.alert(e.message || 'Could not open the schedule')).finally(() => setBusy(false))
            }}
            onNew={(list) => {
              setBusy(true)
              newScheduleData(list).then(({ data, baselineApproved }) => setSched({ report: null, start: data, baseline: baselineApproved, key: ++keyRef.current }))
                .catch((e: Error) => window.alert(e.message || 'Could not start the update')).finally(() => setBusy(false))
            }} />
        </section>
      ) : project && kind === 'monthly' ? (
        <section className="surface">
          <MonthlyList key={project.id} project={project} me={index.me} busy={busy}
            onOpen={(r) => { setBusy(true); mprApi.get(r.id).then((full) => setMonthly({ report: full, month: full.month_no, key: ++keyRef.current })).catch((e: Error) => window.alert(e.message || 'Could not open the report')).finally(() => setBusy(false)) }}
            onNew={(month, taken) => {
              const same = taken.find((r) => r.month_no === month)
              if (same) { window.alert(`There is already a monthly report for month ${month} (${same.report_no}). Open it from the list.`); return }
              setMonthly({ report: null, month, key: ++keyRef.current })
            }} />
        </section>
      ) : project && kind === 'pours' ? (
        <section className="surface">
          <PourList key={project.id} project={project} me={index.me} busy={busy}
            onOpen={(r) => { setBusy(true); pourApi.get(r.id).then((full) => setPour({ report: full, key: ++keyRef.current })).catch((e: Error) => window.alert(e.message || 'Could not open the card')).finally(() => setBusy(false)) }}
            onNew={() => setPour({ report: null, key: ++keyRef.current })} />
        </section>
      ) : project && kind === 'visits' ? (
        <section className="surface">
          <VisitList key={project.id} project={project} me={index.me} busy={busy}
            onOpen={(r) => { setBusy(true); visitApi.get(r.id).then((full) => setVisit({ report: full, key: ++keyRef.current })).catch((e: Error) => window.alert(e.message || 'Could not open the report')).finally(() => setBusy(false)) }}
            onNew={(taken) => {
              const same = taken.find((r) => r.visit_date === todayIso())
              if (same && !window.confirm(`There is already a visit report for today (${same.report_no}). Open it from the list.\n\nOK: start one for another day (change the date in the form).`)) return
              setVisit({ report: null, key: ++keyRef.current })
            }} />
        </section>
      ) : project && kind === 'weekly' ? (
        <section className="surface">
          <WeeklyList key={project.id} project={project} me={index.me} busy={busy}
            onOpen={(r) => { setBusy(true); wprApi.get(r.id).then((full) => setWeekly({ report: full, week: full.week_start, key: ++keyRef.current })).catch((e: Error) => window.alert(e.message || 'Could not open the report')).finally(() => setBusy(false)) }}
            onNew={(week, taken) => {
              const same = taken.find((r) => r.week_start === week)
              if (same && !window.confirm(`There is already a weekly report for this week (${same.report_no}, ${dmy(same.week_start)}). Open it from the list.\n\nOK: start one for another week (change the week in the form).`)) return
              setWeekly({ report: null, week, key: ++keyRef.current })
            }} />
        </section>
      ) : project ? (
        <section className="surface">
          <div className="surface-heading" style={{ flexWrap: 'wrap', gap: 10 }}>
            <div>
              <p className="section-label">{project.short_name}</p>
              <h2>Daily Progress Reports ({reports.length})</h2>
            </div>
            <div className="pmc-new" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-primary" disabled={busy || !project.is_active} onClick={startNew}><Plus size={16} /> New DPR</button>
            </div>
          </div>
          {error ? <p style={{ color: '#b91c1c' }}>{error}</p> : null}
          {phone ? (
            <div className="pmc-cards">
              {reports.length === 0 || loadedFor !== project.id ? <p className="empty-state">{loadedFor !== project.id ? 'Loading…' : 'No DPRs yet. Tap “New DPR”.'}</p> : reports.map((r) => (
                <div key={r.id} className="pmc-card">
                  <button type="button" className="pmc-card__main" disabled={busy} onClick={() => edit(r)}>
                    <b>{r.report_no || 'DPR'} · {dmy(r.report_date)}</b>
                    <span style={{ justifySelf: 'end', display: 'inline-flex', gap: 6, alignItems: 'center' }}>{r.comments_count ? <span title="Client comments" style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: '0.78rem', fontWeight: 600, color: '#3730a3', whiteSpace: 'nowrap' }}><MessageSquare size={13} style={{ flex: 'none' }} />{r.comments_count}</span> : null}<StatusChip status={r.status} /></span>
                    <small>{[r.day_no ? `Day ${r.day_no}` : '', r.submitted_by_name || r.created_by_name].filter(Boolean).join(' · ')}{r.status === 'approved' && r.approved_by_name ? <><br />Checked by {r.approved_by_name}</> : null}</small>
                    <ChevronRight size={17} color="#94a3b8" style={{ justifySelf: 'end' }} />
                    {r.status === 'returned' && r.return_reason ? <small className="why">Sent back: {r.return_reason}</small> : null}
                  </button>
                  <div className="pmc-card__acts">
                    <button type="button" data-m-icon="no" disabled={busy} onClick={() => void open(r, 'print')}><Printer size={16} /> Print / PDF</button>
                    {r.status !== 'approved' || index.me.is_admin ? <button type="button" data-m-icon="no" className="del" onClick={() => void remove(r)}><Trash2 size={16} /> Delete</button> : null}
                  </div>
                </div>
              ))}
            </div>
          ) : <div style={{ overflowX: 'auto' }}>
            <table className="data-table pmc-table" style={{ minWidth: 760 }}>
              <thead><tr><th>Report No.</th><th>Date</th><th>Day</th><th>Status</th><th>Prepared by</th><th>Checked by</th><th>Actions</th></tr></thead>
              <tbody>
                {reports.length === 0 || loadedFor !== project.id ? (
                  <tr><td colSpan={7} className="empty-state">{loadedFor !== project.id ? 'Loading…' : 'No DPRs yet. Click “New DPR”.'}</td></tr>
                ) : reports.map((r) => (
                  <tr key={r.id}>
                    <td style={{ whiteSpace: 'nowrap' }}><NoLink title="Open" onClick={() => edit(r)}>{r.report_no || 'Open'}</NoLink></td>
                    <td style={{ whiteSpace: 'nowrap' }}>{longDate(r.report_date)}</td>
                    <td>{r.day_no ?? '-'}</td>
                    <td><span className="pmc-status"><StatusChip status={r.status} /><CommentsChip count={r.comments_count} /></span>{r.status === 'returned' && r.return_reason ? <div className="pmc-reason">{r.return_reason}</div> : null}</td>
                    <td><PersonCell name={r.submitted_by_name || r.created_by_name} /></td>
                    <td>{r.status === 'approved' ? <PersonCell name={r.approved_by_name} at={r.approved_at} /> : <span className="pmc-muted">-</span>}</td>
                    <td style={{ whiteSpace: 'nowrap' }}><span className="pmc-actions">
                      <button className="icon-button" type="button" title="Print / PDF" disabled={busy} onClick={() => void open(r, 'print')}><Printer size={16} /></button>
                      <button className="icon-button" type="button" title="Edit" disabled={busy} onClick={() => edit(r)}><Pencil size={16} /></button>
                      {r.status !== 'approved' || index.me.is_admin ? <button className="icon-button" type="button" title="Delete" onClick={() => void remove(r)}><Trash2 size={16} /></button> : null}
                    </span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>}
        </section>
      ) : null}
    </div>
  )
}

// ---------------------------------------------------------------- project

function ProjectForm({ project, staff, clients, isAdmin, onClose }: {
  project: PmcProject | null; staff: PmcIndex['staff']; clients: PmcIndex['clients']; isAdmin: boolean; onClose: (saved: PmcProject | null) => void
}) {
  const [f, setF] = useState<PmcProjectInput>(() => project ? { ...project, checker_ids: project.checker_ids ?? (project.project_manager_id ? [project.project_manager_id] : []) } : {
    short_name: '', code: '', project: '', client_name: '', contractor_name: '', pmc_name: 'Namotech Consultancy & Research Centre Pvt. Ltd.', start_date: '',
    site_hours: '9:00 AM – 6:00 PM, 7 days a week', agreement_ref: '', project_manager_id: null, checker_ids: [], assigned_ids: [], senior_se_id: null,
    client_rep: '', work_packages: [], is_active: true, site_lat: null, site_lng: null, site_radius: 200, site_link: '', man_columns: [...DEFAULT_MAN_COLUMNS],
    client_user_ids: [], client_mobiles: '', pmc_months: null, pmc_optional_months: null,
  })
  const [packages, setPackages] = useState(() => (project?.work_packages ?? WORK_PACKAGES).join('\n'))
  const [saving, setSaving] = useState(false)
  const set = <K extends keyof PmcProjectInput>(k: K, v: PmcProjectInput[K]) => setF((x) => ({ ...x, [k]: v }))
  // What is typed is kept on this device until it is saved (closing the app or Back keeps it)
  const draft = useFormDraft(`pmc-project:${project?.id ?? 'new'}`, { f, packages }, (v) => { setF(v.f); setPackages(v.packages) })

  const save = async () => {
    if (!f.short_name.trim() || !f.project.trim()) { window.alert('Write the short name and the project.'); return }
    if (!/^[A-Za-z0-9]{2,8}$/.test(f.code.trim())) { window.alert('Write the project code: 2 to 8 letters or digits, e.g. KLR. Report numbers read PMC/KLR/DPR/001.'); return }
    if (project && project.code !== f.code.trim().toUpperCase() && !window.confirm(`Report numbers of this project change to PMC/${f.code.trim().toUpperCase()}/DPR/…, /WPR/…, /SCH/… and /SPM/… (the running numbers stay). Go on?`)) return
    if ((f.site_lat === null) !== (f.site_lng === null)) { window.alert('Write both the latitude and the longitude of the site, or clear them.'); return }
    if (f.site_radius < 20 || f.site_radius > 10000) { window.alert('The site radius must be between 20 and 10000 metres.'); return }
    setSaving(true)
    try {
      const saved = await pmcApi.saveProject({ ...f, work_packages: packages.split('\n').map((x) => x.trim()).filter(Boolean) }, project?.id)
      draft.clear()
      showSaved('Project saved')
      onClose(saved)
    } catch (e) {
      window.alert((e as Error).message || 'Could not save the project')
    } finally {
      setSaving(false)
    }
  }
  const remove = async () => {
    if (!project || !window.confirm(`Delete the project ${project.short_name}?`)) return
    try { await pmcApi.deleteProject(project.id); onClose({ ...project, id: 0 }) } catch (e) { window.alert((e as Error).message) }
  }
  const back = useFormBack(() => true, () => onClose(null))
  const assignedUsers = staff.filter((s) => f.assigned_ids.includes(s.id))
  const noAccess = assignedUsers.filter((s) => !s.access)
  // Taken off the project: also no longer checks its DPRs
  const pickAssigned = (ids: number[]) => setF((x) => { const checker_ids = x.checker_ids.filter((c) => ids.includes(c)); return { ...x, assigned_ids: ids, checker_ids, project_manager_id: checker_ids[0] ?? null, senior_se_id: x.senior_se_id !== null && ids.includes(x.senior_se_id) ? x.senior_se_id : null } })
  // Those who check are on the project too; the first is shown as Project Manager
  const pickCheckers = (ids: number[]) => setF((x) => ({ ...x, checker_ids: ids, project_manager_id: ids[0] ?? null, assigned_ids: [...x.assigned_ids, ...ids.filter((id) => !x.assigned_ids.includes(id))] }))
  const text = (k: 'short_name' | 'client_name' | 'contractor_name' | 'pmc_name' | 'site_hours' | 'agreement_ref' | 'client_rep', l: string, ph = '') => (
    <label><span style={label}>{l}</span><input className="input" value={f[k]} placeholder={ph} onChange={(e) => set(k, e.target.value)} /></label>
  )

  return (
    <div style={page} className="pmc-page" data-m-nofab="">
      <style>{PMC_CSS}</style>
      <button type="button" className="ghost-button" onClick={back}><ArrowLeft size={16} /> Back</button>
      <div style={{ ...card, marginTop: 10 }}>
        <h3 style={head}>{project ? 'Edit project' : 'New PMC project'}</h3>
        {draft.banner}
        {/* The sections two side by side on a wide screen */}
        <div style={{ display: 'grid', gap: 14, gridTemplateColumns: 'repeat(auto-fit, minmax(min(560px, 100%), 1fr))', alignItems: 'start' }}>
          <FormSection title="Project">
            <div className="pmc-form-row" style={{ gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 0.7fr) minmax(0, 1fr)' }}>
              {text('short_name', 'Short name (top of the DPR) *', 'Kalyani Resources LLP, Sojat')}
              <label><span style={label}>Project code *</span><input className="input" value={f.code} placeholder="KLR" maxLength={8} title="Report numbers read PMC/KLR/DPR/001"
                onChange={(e) => set('code', e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase())} /></label>
              <label><span style={label}>Start date (Day 1)</span><DateInput value={f.start_date} ariaLabel="Start date" onChange={(v) => set('start_date', v)} /></label>
            </div>
            <div className="pmc-form-row" style={{ gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) minmax(0, 2fr)' }}>
              <label><span style={label}>PMC months</span><input className="input" inputMode="numeric" placeholder="3" value={f.pmc_months ?? ''}
                onChange={(e) => set('pmc_months', Number(e.target.value.replace(/\D/g, '').slice(0, 2)) || null)} /></label>
              <label><span style={label}>Optional months</span><input className="input" inputMode="numeric" placeholder="2" value={f.pmc_optional_months ?? ''}
                onChange={(e) => set('pmc_optional_months', Number(e.target.value.replace(/\D/g, '').slice(0, 2)) || null)} /></label>
              <p style={{ ...note, alignSelf: 'end' }}>Printed on the monthly report: “PMC Month 2 of 3 (+2 optional)”. A PMC month is 4 report weeks.</p>
            </div>
            <label><span style={label}>Project (name and site address) *</span>
              <textarea className="input" rows={2} value={f.project} onChange={(e) => set('project', e.target.value)} /></label>
          </FormSection>

          <FormSection title="Client and PMC">
            <div className="pmc-form-row" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
              {text('client_name', 'Client')}
              {text('client_rep', 'Client representative')}
              {text('site_hours', 'Site hours')}
            </div>
            <div className="pmc-form-row" style={{ gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)' }}>
              {text('contractor_name', 'Contractor')}
              {text('pmc_name', 'PMC')}
              {text('agreement_ref', 'Agreement clause', 'PMC Agreement Cl. 7.1–7.2')}
            </div>
            <p style={note}>Kept with the project for reference; it is not printed on the DPR.</p>
          </FormSection>

          <FormSection title="Team">
            <div className="pmc-form-row" style={{ gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)' }}>
              <div><span style={label}>Assigned to</span>
                <UserMultiSelect users={staff} value={f.assigned_ids} onChange={pickAssigned} placeholder="Choose one or more" ariaLabel="Assigned to" />
              </div>
              <div><span style={label}>Checks the DPRs</span>
                <UserMultiSelect users={staff} value={f.checker_ids} onChange={pickCheckers} placeholder="Not set (an admin checks)" ariaLabel="Checks the DPRs" />
              </div>
            </div>
            <div className="pmc-form-row" style={{ gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 2fr)', marginTop: 10 }}>
              <div><span style={label}>Senior Site Engineer</span>
                <Dropdown value={f.senior_se_id ? String(f.senior_se_id) : ''} onChange={(v) => set('senior_se_id', v ? Number(v) : null)} ariaLabel="Senior Site Engineer" placeholder="Not set"
                  options={[{ value: '', label: 'Not set' }, ...assignedUsers.filter((s) => s.id !== f.checker_ids[0]).map((s) => ({ value: String(s.id), label: s.name }))]} />
              </div>
            </div>
            <p style={note}>Anyone can be assigned: they write the DPRs, and checking in at the site counts as at work. Any one of those who check the DPRs can approve or send back; the first is printed as Project Manager. The Senior Site Engineer (one of those assigned) is already picked in every new DPR; it can be changed in the DPR.</p>
            {noAccess.length ? <p style={{ ...note, color: '#b45309' }}>{noAccess.map((s) => s.name).join(', ')} cannot open PMC yet: tick the page “PMC” for them in Manage Users.</p> : null}
          </FormSection>

          <FormSection title="Client portal">
            <div className="pmc-form-row" style={{ gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)' }}>
              <div><span style={label}>Client logins</span>
                <UserMultiSelect users={clients.map((c) => ({ id: c.id, name: c.phone ? `${c.name} (${c.phone})` : c.name }))} value={f.client_user_ids ?? []}
                  onChange={(ids) => set('client_user_ids', ids)} placeholder={clients.length ? 'Choose client logins' : 'No users with job role Client yet'} ariaLabel="Client logins" />
              </div>
              <label><span style={label}>Client mobiles</span>
                <input className="input" inputMode="tel" value={f.client_mobiles ?? ''} placeholder="98290 12345, 98765 43210" onChange={(e) => set('client_mobiles', e.target.value)} /></label>
            </div>
            <p style={note}>They see only the approved DPRs of this project. A Client login whose mobile is one of the client mobiles (comma separated) sees them too.</p>
          </FormSection>

          <SiteLocation f={f} set={set} />
          <FormSection title="Work packages">
            <textarea className="input" rows={8} aria-label="Work packages" value={packages} onChange={(e) => setPackages(e.target.value)} />
            <p style={note}>One per line: the list to pick from in the DPR. A new one typed in a DPR is added here.</p>
          </FormSection>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input type="checkbox" checked={f.is_active} onChange={(e) => set('is_active', e.target.checked)} /> Active (uncheck when the project is over)
          </label>
        </div>
        <div className="pmc-foot" style={{ justifyContent: 'flex-start', marginTop: 14 }}>
          <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void save()}><Save size={16} /> {saving ? 'Saving…' : 'Save project'}</button>
          {project && isAdmin ? <button type="button" data-m-icon="no" className="btn btn-secondary" onClick={() => void remove()}><Trash2 size={16} /> Delete</button> : null}
        </div>
      </div>
    </div>
  )
}

/**
 * Materials received and work done (usage) day by day, from the approved DPRs between two dates: Print / PDF.
 * The dates start at the project's start date and the last approved DPR (today when none is approved yet);
 * `lastApproved` is null while the project's DPRs are still loading, and a date picked by hand is kept.
 */
function MaterialsPanel({ project, lastApproved }: { project: PmcProject; lastApproved: string | null }) {
  const defaultTo = lastApproved || todayIso()
  const defaultFrom = project.start_date && project.start_date <= defaultTo ? project.start_date : `${defaultTo.slice(0, 8)}01`
  const [from, setFrom] = useState(defaultFrom)
  const [to, setTo] = useState(defaultTo)
  const picked = useRef(false)
  useEffect(() => {
    if (picked.current || lastApproved === null) return
    setFrom(defaultFrom)
    setTo(defaultTo)
  }, [lastApproved, defaultFrom, defaultTo])
  const [f, setF] = useState<MaterialFilters>({ material: '', by: '', cond: '' })
  const [busy, setBusy] = useState(false)
  const run = async () => {
    if (!from || !to || from > to) { window.alert('Choose the From and To dates (From first).'); return }
    const target = window.open('', '_blank')
    target?.document.write(waitingHtml('Preparing the report…'))
    setBusy(true)
    try {
      openMaterialsPrint(target, materialsHtml(project, from, to, f, await pmcApi.materials(project.id, from, to)))
    } catch (e) {
      target?.close()
      window.alert((e as Error).message || 'Could not make the report')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div>
      <div className="surface-heading" style={{ flexWrap: 'wrap', gap: 10 }}>
        <div>
          <p className="section-label">{project.short_name}</p>
          <h2>Materials report</h2>
          <p style={{ margin: '4px 0 0', fontSize: '0.8rem', color: '#64748b' }}>Materials received and work done (qty + unit), day by day, from the approved DPRs</p>
        </div>
      </div>
      <div style={{ ...grid(150), marginTop: 10, alignItems: 'end' }}>
        <label><span style={label}>From</span><DateInput value={from} max={to || undefined} onChange={(v) => { picked.current = true; setFrom(v) }} /></label>
        <label><span style={label}>To</span><DateInput value={to} min={from || undefined} onChange={(v) => { picked.current = true; setTo(v) }} /></label>
        <label><span style={label}>Material (part of the name)</span><input className="input" placeholder="All" value={f.material} onChange={(e) => setF({ ...f, material: e.target.value })} /></label>
        <label><span style={label}>Supplied by</span>
          <Select value={f.by} onChange={(e) => setF({ ...f, by: e.target.value as MaterialFilters['by'] })}>
            <option value="">All</option><option value="client">Client</option><option value="contractor">Contractor</option>
          </Select></label>
        <label><span style={label}>Condition</span>
          <Select value={f.cond} onChange={(e) => setF({ ...f, cond: e.target.value as MaterialFilters['cond'] })}>
            <option value="">All</option><option value="ok">OK</option><option value="rejected">Rejected</option>
          </Select></label>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void run()}><Printer size={16} /> {busy ? 'Preparing…' : 'Print / PDF'}</button>
      </div>
    </div>
  )
}

/** A latitude / longitude box: what is typed stays as typed ("26." too) while the number follows it */
function CoordInput({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  const [draft, setDraft] = useState(value === null ? '' : String(value))
  const [shown, setShown] = useState(value)
  if (value !== shown) {
    setShown(value)
    if (value !== (draft.trim() === '' ? null : Number(draft))) setDraft(value === null ? '' : String(value))
  }
  return <input className="input" inputMode="decimal" value={draft} onChange={(e) => {
    const t = e.target.value
    setDraft(t)
    const n = t.trim() === '' || Number.isNaN(Number(t)) ? null : Number(t)
    setShown(n)
    onChange(n)
  }} />
}

/**
 * The site's location: a Google Maps link pasted (read at once, or a short share link through the server), the
 * phone's own location at the site, or latitude / longitude typed. Free: no map service is called to show it.
 */
function SiteLocation({ f, set }: { f: PmcProjectInput; set: <K extends keyof PmcProjectInput>(k: K, v: PmcProjectInput[K]) => void }) {
  const [busy, setBusy] = useState<'' | 'link' | 'here'>('')
  const [msg, setMsg] = useState('')
  const put = (lat: number, lng: number, note: string) => { set('site_lat', lat); set('site_lng', lng); setMsg(note) }
  const readLink = async (link: string) => {
    set('site_link', link)
    setMsg('')
    if (!link.trim()) return
    const found = coordsIn(link)
    if (found) { put(found.lat, found.lng, 'Location read from the link.'); return }
    if (!/^https:\/\//i.test(link.trim())) { setMsg('Paste a Google Maps link, or type “latitude, longitude”.'); return }
    setBusy('link')
    try {
      const at = await pmcApi.geoLink(link.trim())
      put(at.lat, at.lng, 'Location read from the link.')
    } catch (e) {
      setMsg((e as Error).message || 'No location found in this link.')
    } finally {
      setBusy('')
    }
  }
  const here = async () => {
    setBusy('here')
    setMsg('')
    try {
      const p = await locate()
      put(Math.round(p.lat * 1e7) / 1e7, Math.round(p.lng * 1e7) / 1e7, `Your current location (within ${Math.round(p.accuracy)} m).`)
    } catch (e) {
      setMsg((e as Error).message)
    } finally {
      setBusy('')
    }
  }
  const has = f.site_lat !== null && f.site_lng !== null
  return (
    <div style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 12, background: '#f8fafc', display: 'grid', gap: 10 }}>
      <span style={{ ...label, marginBottom: 0, display: 'flex', gap: 6, alignItems: 'center' }}><MapPin size={15} /> Site location (geotag): the people assigned can check in here as at the office</span>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <input className="input" style={{ flex: '1 1 320px' }} placeholder="Paste a Google Maps link (Share → Copy link), or “26.1234, 73.5678”" aria-label="Google Maps link"
          value={f.site_link} onChange={(e) => set('site_link', e.target.value)} onBlur={(e) => { if (e.target.value.trim() && !has) void readLink(e.target.value) }}
          onPaste={(e) => { const t = e.clipboardData.getData('text'); if (t) { e.preventDefault(); void readLink(t) } }} />
        <button type="button" className="btn btn-secondary" disabled={busy !== ''} onClick={() => void readLink(f.site_link)}>{busy === 'link' ? 'Reading…' : 'Read link'}</button>
        <button type="button" className="btn btn-secondary" disabled={busy !== ''} onClick={() => void here()}><LocateFixed size={16} /> {busy === 'here' ? 'Finding…' : 'Use my current location'}</button>
      </div>
      <div className="pmc-site-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 140px auto', gap: 8, alignItems: 'end' }}>
        <label><span style={label}>Latitude</span><CoordInput value={f.site_lat} onChange={(v) => set('site_lat', v)} /></label>
        <label><span style={label}>Longitude</span><CoordInput value={f.site_lng} onChange={(v) => set('site_lng', v)} /></label>
        <label><span style={label}>Radius (metres)</span><input className="input" type="number" min={20} max={10000} value={f.site_radius} onChange={(e) => set('site_radius', Math.max(0, Number(e.target.value) || 0))} /></label>
        <div style={{ display: 'flex', gap: 8, paddingBottom: 2 }}>
          {has ? <a className="btn btn-secondary" href={`https://www.google.com/maps?q=${f.site_lat},${f.site_lng}`} target="_blank" rel="noreferrer"><ExternalLink size={15} /> Check on map</a> : null}
          {has ? <button type="button" className="btn btn-secondary" onClick={() => { set('site_lat', null); set('site_lng', null); set('site_link', ''); setMsg('') }}><X size={15} /> Clear</button> : null}
        </div>
      </div>
      {msg ? <span style={{ fontSize: '0.8rem', color: /found|reach|cannot|denied|Paste/i.test(msg) ? '#b45309' : '#047857' }}>{msg}</span> : null}
    </div>
  )
}

// ---------------------------------------------------------------- report

function Photo({ file, reportId }: { file: string; reportId: number | null }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    let url = ''
    let live = true
    photoBlob(file, reportId).then((b) => { if (live) { url = URL.createObjectURL(b); setSrc(url) } }).catch(() => undefined)
    return () => { live = false; if (url) URL.revokeObjectURL(url) }
  }, [file, reportId])
  return src ? <img src={src} alt="" style={{ width: '100%', height: 150, objectFit: 'cover', borderRadius: 6, display: 'block' }} /> : <div style={{ height: 150, background: '#f1f5f9', borderRadius: 6 }} />
}

function ReportEditor({ project, staff, me, initial, date, previous, onClose, onSaved }: {
  project: PmcProject; staff: PmcIndex['staff']; me: PmcIndex['me']; initial: PmcReport | null; date: string; previous: PmcReportRow | null; onClose: () => void; onSaved: () => void
}) {
  const [report, setReport] = useState<PmcReport | null>(initial)
  const [reportDate, setReportDate] = useState(date)
  const [d, setD] = useState<PmcData>(() => (initial ? normalizeData(initial.data, project) : emptyData(project)))
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState<number | null>(null)
  // The project schedule's activities: a work line can say which one it is for (and its % complete)
  const [schedActs, setSchedActs] = useState<Array<{ id: string; name: string }>>([])
  useEffect(() => {
    let live = true
    scheduleApi.activities(project.id).then((l) => { if (live) setSchedActs(l) }).catch(() => { /* no schedule: no choice */ })
    return () => { live = false }
  }, [project.id])
  const id = report?.id ?? null
  const status = report?.status ?? 'draft'
  const checker = canCheck(me, project)
  const locked = status === 'approved' && !checker
  // Site remarks: one per line (kept in weather_remarks, a line each)
  const [extraRemark, setExtraRemark] = useState(0)
  const remarkLines = [...d.weather_remarks.split('\n'), ...Array.from({ length: extraRemark }, () => '')]
  const setRemark = (k: number, v: string | null) => {
    const lines = [...remarkLines]
    if (v === null) lines.splice(k, 1)
    else lines[k] = v.replace(/\n/g, ' ')
    // Trailing empty lines stay on screen only
    let n = lines.length
    while (n > 1 && lines[n - 1] === '') n -= 1
    setExtraRemark(lines.length - n)
    up((x) => ({ ...x, weather_remarks: lines.slice(0, n).join('\n') }))
  }
  const [phone] = useMobileLayout()
  const back = useFormBack(() => !dirty || window.confirm('Leave without saving your changes?'), onClose)
  // Phone: the empty material lines wait behind "Another material"
  const [materialsOpen, setMaterialsOpen] = useState(0)
  const materialsShown = phone ? Math.max(materialsOpen, d.materials.findLastIndex((m) => Object.values(m).some(Boolean)) + 1) : d.materials.length
  const addMaterial = () => {
    setMaterialsOpen(materialsShown + 1)
    if (materialsShown >= d.materials.length) up((x) => ({ ...x, materials: [...x.materials, emptyMaterial()] }))
  }

  const up = (fn: (x: PmcData) => PmcData) => { setD((x) => fn(structuredClone(x))); setDirty(true) }
  // Send back / Unapprove: the reason in a small pop-up
  const [reasonBox, askReason] = useReasonBox()
  // Photos are put in order by dragging a card by its grip
  const drag = usePhotoDrag((from, to) => up((x) => ({ ...x, photos: moved(x.photos, from, to) })), locked || uploading !== null)
  // What is typed is kept on this device until it is saved (closing the app or Back keeps it)
  // (only once something is typed: the weather filled in on opening is not a draft)
  const draft = useFormDraft(`pmc-dpr:${initial?.id ?? `new-${project.id}`}`, { d, reportDate }, (v) => { setD(v.d); setReportDate(v.reportDate); setDirty(true) }, { dirty })
  // Min / Max temperature: only from the site's location (the weather boxes are ticked by hand) (the device GPS when the project has none)
  const [wx, setWx] = useState<{ busy: boolean; note: string; error: boolean }>({ busy: false, note: '', error: false })
  const wxFor = useRef('')
  const getWeather = async (day: string, auto = false) => {
    wxFor.current = day
    setWx({ busy: true, note: '', error: false })
    try {
      const w = await siteWeather(day, { lat: project.site_lat, lng: project.site_lng })
      if (wxFor.current !== day) return
      // On opening a new DPR it is not a change of the user's (no "leave without saving?")
      setD((x) => ({ ...x, temp_min: w.min, temp_max: w.max }))
      if (!auto) setDirty(true)
      setWx({ busy: false, note: w.from === 'site' ? 'From the site location' : 'From your GPS (the project has no site location)', error: false })
    } catch (e) {
      if (wxFor.current === day) setWx({ busy: false, note: (e as Error).message || 'Could not get the weather', error: true })
    }
  }
  // A new DPR gets the day's weather when it opens
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!initial) void getWeather(date, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const setRow = <K extends keyof PmcData>(k: K, i: number, patch: Partial<PmcData[K] extends Array<infer R> ? R : never>) =>
    up((x) => { (x[k] as unknown[])[i] = { ...(x[k] as object[])[i], ...patch }; return x })

  const save = async (quiet = false): Promise<PmcReport | null> => {
    if (status === 'approved' && !window.confirm('This DPR is approved. Saving a change puts it back to draft, and it must be checked again. Go on?')) return null
    setSaving(true)
    try {
      // Lines left empty are not saved
      const data = { ...d, work: solid(d.work), materials: solid(d.materials) }
      const body = { project_id: project.id, report_date: reportDate, data }
      const saved = id ? await pmcApi.update(id, body) : await pmcApi.create(body)
      setReport(saved)
      setD(data)
      setDirty(false)
      draft.clear()
      onSaved()
      if (!quiet) showSaved('DPR saved')
      return saved
    } catch (e) {
      window.alert((e as Error).message || 'Could not save the DPR')
      return null
    } finally {
      setSaving(false)
    }
  }

  const act = async (what: 'submit' | 'approve' | 'back' | 'unapprove') => {
    let current = report
    if (what === 'submit' && (dirty || !current)) current = await save(true)
    if (!current) return
    if (what === 'approve' && dirty) { window.alert('Save your changes first.'); return }
    let reason = ''
    const preparer = current.submitted_by_name || current.created_by_name
    if (what === 'back') {
      reason = (await askReason({ title: preparer ? `Send back to ${preparer}` : 'Send back', note: 'They get a notice with your reason, fix the DPR and send it again.', label: 'What should be changed?', confirm: 'Send back' })) ?? ''
      if (!reason) return
    }
    if (what === 'unapprove') {
      if (dirty) { window.alert('Save or undo your changes first.'); return }
      reason = (await askReason({ title: 'Unapprove DPR', note: `It goes back to checking. ${preparer || 'The Site Engineer'} gets a notice, and the client stops seeing it until it is approved again.`, label: 'Why unapprove it?', confirm: 'Unapprove', danger: true })) ?? ''
      if (!reason) return
    }
    setSaving(true)
    try {
      const r = what === 'submit' ? await pmcApi.submit(current.id) : what === 'approve' ? await pmcApi.approve(current.id)
        : what === 'unapprove' ? await pmcApi.unapprove(current.id, reason) : await pmcApi.sendBack(current.id, reason)
      setReport(r)
      showSaved(what === 'submit' ? (checkersOf(project) ? `Sent to ${checkersOf(project)} for checking` : 'Sent for checking') : what === 'approve' ? 'DPR approved' : what === 'unapprove' ? 'DPR unapproved: back to checking' : 'Sent back')
    } catch (e) {
      window.alert((e as Error).message || 'Could not do that')
    } finally {
      setSaving(false)
    }
  }

  const print = async () => {
    const target = window.open('', '_blank')
    const base = report ?? { report_no: '', status: 'draft' as const, submitted_by_name: '', created_by_name: '', submitted_at: null, approved_by_name: '', approved_at: null }
    await openPmcPrint(printInput(project, { ...base, report_date: reportDate, data: d }), id, target)
  }

  const copyLast = async () => {
    if (!previous) return
    try {
      const last = normalizeData((await pmcApi.get(previous.id)).data, project)
      up((x) => ({ ...x, manpower: manpowerFor(last, x.man_cols), machinery_on: last.machinery_on, machinery: last.machinery, team: x.team.map((t) => ({ ...t, name: t.name || last.team.find((l) => l.position === t.position)?.name || '' })) }))
      showSaved(`Manpower and machinery copied from ${previous.report_no}`)
    } catch (e) {
      window.alert((e as Error).message)
    }
  }

  const addPhoto = async (slot: number, file: File | undefined) => {
    if (!file) return
    setUploading(slot)
    try {
      const name = await pmcApi.upload(await stampPhoto(file), id)
      setRow('photos', slot, { file: name })
    } catch (e) {
      window.alert((e as Error).message || 'Could not upload the photo')
    } finally {
      setUploading(null)
    }
  }

  const autoDay = dayNo(project.start_date, reportDate)
  // Day No.: from the start date, or as typed over it
  const day = d.day_no ? Number(d.day_no) : autoDay
  // Site Engineers of the day: ticked from the people assigned to the project, one attendance line each, between the two managers
  const engineers = d.team.filter((t) => t.position === SITE_ENGINEER && !t.own)
  const senior = d.team.find((t) => t.position === SENIOR_SE && !t.own)
  const engineerUsers = staff.filter((s) => (project.assigned_ids.includes(s.id) && s.id !== project.project_manager_id) || d.team.some((t) => (t.position === SITE_ENGINEER || t.position === SENIOR_SE) && t.name === s.name))
  const seniorId = senior ? engineerUsers.find((s) => s.name === senior.name)?.id ?? null : null
  // PM, Senior SE, Site Engineers, lines of other positions (added by hand), Senior PM
  const KNOWN_POS = [PROJECT_MANAGER, SENIOR_SE, SITE_ENGINEER, SENIOR_PM]
  const order = (team: TeamRow[]) => [
    ...team.filter((t) => t.position === PROJECT_MANAGER), ...team.filter((t) => t.position === SENIOR_SE),
    ...team.filter((t) => t.position === SITE_ENGINEER), ...team.filter((t) => !KNOWN_POS.includes(t.position)), ...team.filter((t) => t.position === SENIOR_PM),
  ]
  // "Add person": a line whose position and name are typed
  const addPerson = () => up((x) => ({ ...x, team: [...x.team, { ...teamRow(SITE_ENGINEER, ''), own: `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}` }] }))
  const pickEngineers = (ids: number[]) => up((x) => {
    const sen = x.team.find((t) => t.position === SENIOR_SE)?.name
    const names = engineerUsers.filter((s) => ids.includes(s.id) && s.name !== sen).map((s) => s.name)
    const known = new Set(engineerUsers.map((s) => s.name))
    const kept = x.team.filter((t) => t.position === SITE_ENGINEER && (t.own || names.includes(t.name) || (t.name !== '' && !known.has(t.name))))
    const added = names.filter((n) => !kept.some((t) => t.name === n)).map((n) => teamRow(SITE_ENGINEER, n))
    return { ...x, team: order([...x.team.filter((t) => t.position !== SITE_ENGINEER), ...kept, ...added]) }
  })
  // Senior Site Engineer: one person; picked from the Site Engineers, their line (and what is written on it) moves up
  const pickSenior = (id: string) => up((x) => {
    const name = engineerUsers.find((s) => String(s.id) === id)?.name ?? ''
    const was = x.team.find((t) => t.position === SENIOR_SE && !t.own)
    const rest = x.team.filter((t) => t !== was && !(t.position === SITE_ENGINEER && !t.own && t.name === name))
    const line = name ? { ...(x.team.find((t) => t.position === SITE_ENGINEER && t.name === name) ?? teamRow(SENIOR_SE, name)), position: SENIOR_SE } : null
    return { ...x, team: order([...rest, ...(line ? [line] : []), ...(was && was.name !== name ? [{ ...was, position: SITE_ENGINEER }] : [])]) }
  })
  // A new DPR starts with the engineers who checked in that day (the Senior Site Engineer and the Project Manager
  // stay); their first check in is written as "In". Others can still be added from the list. Not for a saved DPR.
  useEffect(() => {
    if (id) return
    let live = true
    pmcApi.present(project.id, reportDate).then((list) => {
      if (!live) return
      const inAt = new Map(list.map((p) => [staff.find((s) => s.id === p.user_id)?.name ?? '', p.in]))
      inAt.delete('')
      const mark = (t: TeamRow): TeamRow => (t.name && inAt.has(t.name) && t.position !== SENIOR_PM ? { ...t, status: t.status || 'present', in: t.in || (inAt.get(t.name) ?? '') } : t)
      setD((x) => {
        const fixed = x.team.filter((t) => t.position !== SITE_ENGINEER || t.own)
        const engineers = engineerUsers.filter((s) => inAt.has(s.name) && !fixed.some((t) => t.name === s.name))
          .map((s) => x.team.find((t) => t.position === SITE_ENGINEER && t.name === s.name) ?? teamRow(SITE_ENGINEER, s.name))
        return { ...x, team: order([...fixed, ...engineers]).map(mark) }
      })
    }).catch(() => { /* not known: the team stays as it is */ })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, reportDate, project.id])
  // Machinery box: hidden until "Machinery on site" is ticked; unticking clears what was written
  const toggleMachinery = (on: boolean) => {
    if (!on && d.machinery.some((m) => m.nos.trim() || m.hours.trim()) && !window.confirm('Clear the machinery written in this DPR?')) return
    up((x) => ({ ...x, machinery_on: on, machinery: on ? x.machinery : x.machinery.map((m) => ({ ...m, nos: '', hours: '' })) }))
  }
  // Manpower columns: Civil, PEB and Others are ticked to show or hide; more are added by name (+) and taken off (−).
  // The project's next DPRs start with the same columns.
  const [newCol, setNewCol] = useState('')
  const setCols = (cols: string[]) => up((x) => ({ ...x, man_cols: cols, manpower: manpowerFor(x, cols) }))
  const dropOk = (c: string) => {
    const k = d.man_cols.indexOf(c)
    return !(k >= 0 && d.manpower.some((m) => (m.n[k] ?? '').trim())) || window.confirm(`Take off ${c} and clear its numbers?`)
  }
  const toggleCol = (c: string, on: boolean) => {
    if (!on && !dropOk(c)) return
    setCols(orderCols(on ? [...d.man_cols, c] : d.man_cols.filter((m) => m !== c)))
  }
  const removeCol = (c: string) => { if (dropOk(c)) setCols(d.man_cols.filter((m) => m !== c)) }
  // "+ Add row": a trade or a machine not in the list, named in this DPR (Copy from the last DPR brings it along)
  const addManRow = () => up((x) => ({ ...x, manpower: [...x.manpower, { cat: '', n: x.man_cols.map(() => ''), extra: true }] }))
  const addMachineRow = () => up((x) => ({ ...x, machinery: [...x.machinery, { name: '', nos: '', hours: '', extra: true }] }))
  const dropRow = (k: 'manpower' | 'machinery', i: number) => {
    const row = d[k][i]
    const label = 'cat' in row ? row.cat : row.name
    const filled = 'n' in row ? row.n.some((v) => v.trim()) : row.nos.trim() || row.hours.trim()
    if (filled && !window.confirm(`Delete the row ${label || '(no name)'}?`)) return
    up((x) => ({ ...x, [k]: (x[k] as unknown[]).filter((_, j) => j !== i) }))
  }
  const rowName = (value: string, placeholder: string, onChange: (v: string) => void, onDrop: () => void) => (
    <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
      <input className="input" maxLength={60} placeholder={placeholder} aria-label={placeholder} value={value} onChange={(e) => onChange(e.target.value)} style={{ minWidth: 0 }} />
      <button type="button" className="ghost-button" title="Delete the row" aria-label="Delete the row" onClick={onDrop}><X size={14} /></button>
    </span>
  )
  const addCol = () => {
    const name = newCol.trim().slice(0, 40)
    if (!name) return
    if (d.man_cols.some((m) => m.trim().toLowerCase() === name.toLowerCase())) { window.alert(`${name} is already a column.`); return }
    if (d.man_cols.length >= MAX_MAN_COLUMNS) { window.alert(`At most ${MAX_MAN_COLUMNS} columns.`); return }
    setCols(orderCols([...d.man_cols, name]))
    setNewCol('')
  }
  // Location / Grid: the project's site, then the locations already written in this DPR; "Other" types a new one
  const locations = [...new Set([project.short_name, ...d.work.map((w) => w.location.trim())].filter(Boolean))]
  // Packages typed in this DPR can be picked again on its other lines once saved
  const packages = [...new Set([...project.work_packages, ...(report ? normalizeData(report.data, project).work : []).map((w) => w.package).filter(Boolean)])]
  const removeWork = (i: number) => {
    if (!isBlankWork(d.work[i]) && !window.confirm(`Delete line ${i + 1}${d.work[i].package ? ` (${d.work[i].package})` : ''}?`)) return
    up((x) => ({ ...x, work: x.work.filter((_, j) => j !== i) }))
  }
  const photosIn = d.photos.filter((p) => p.file).length
  /** Print, send / check and Save: at the top (not on a phone) and at the foot of the form */
  const actions = (
    <>
        <button type="button" data-m-icon="no" className="btn pmc-b-print" style={tone.print} onClick={() => void print()}><Printer size={16} /> Print<span className="pmc-pdf"> / PDF</span></button>
        {status === 'draft' || status === 'returned' ? <button type="button" data-m-icon="no" className="btn pmc-b-send" style={tone.send} disabled={saving} onClick={() => void act('submit')}><Send size={16} /> Send for checking</button> : null}
        {status === 'submitted' && checker ? <>
          <button type="button" className="btn btn-primary" style={{ background: '#047857' }} disabled={saving} onClick={() => void act('approve')}><Check size={16} /> Approve</button>
          <button type="button" data-m-icon="no" className="btn pmc-b-back" style={tone.back} disabled={saving} onClick={() => void act('back')}><Undo2 size={16} /> Send back</button>
        </> : null}
        {status === 'approved' && checker && id ? <button type="button" data-m-icon="no" className="btn pmc-b-back" style={tone.back} disabled={saving} onClick={() => void act('unapprove')}><Undo2 size={16} /> Unapprove</button> : null}
        {!locked ? <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void save()}><Save size={16} /> {saving ? 'Saving…' : 'Save'}</button> : null}
    </>
  )

  return (
    <div style={page} className="pmc-ed">
      <style>{PMC_CSS}</style>
      {reasonBox}
      <div className="pmc-top" style={{ position: 'sticky', top: 0, zIndex: 3, ...card, padding: '10px 14px', boxShadow: '0 2px 8px rgba(15,23,42,.06)' }}>
        <div className="pmc-back"><button type="button" className="ghost-button" onClick={back}><ArrowLeft size={16} /> Back</button></div>
        <div className="pmc-title" style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'center' }}>
          <b style={{ color: '#0b2a63', whiteSpace: 'nowrap' }}>{report?.report_no || 'New DPR'} · {dmy(reportDate)}{day !== null ? ` · Day ${day}` : ''}</b>
          <StatusChip status={status} />
        </div>
        <div className="pmc-acts" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>{actions}</div>
      </div>
      {draft.banner}
      {status === 'returned' && report?.return_reason ? <p style={{ ...card, borderColor: '#fecaca', background: '#fef2f2', color: '#b91c1c' }}><b>Sent back:</b> {report.return_reason}</p> : null}
      {status === 'submitted' && report?.return_reason ? <p style={{ ...card, borderColor: '#fde68a', background: '#fffbeb', color: '#92400e' }}>{report.return_reason}</p> : null}
      {status === 'submitted' && !checker ? <p style={{ ...card, background: '#fffbeb', borderColor: '#fde68a' }}>Waiting for {checkersOf(project) || 'an admin'} to check it.</p> : null}
      {status === 'approved' ? <p style={{ ...card, background: '#ecfdf5', borderColor: '#a7f3d0' }}>Approved by {report?.approved_by_name}{report?.approved_at ? `, ${dateTimeOf(new Date(report.approved_at))}` : ''}. {checker ? 'A change you save puts it back to draft.' : 'Only those who check the DPRs can change it now.'}</p> : null}

      <fieldset disabled={locked} style={{ border: 0, padding: 0, margin: 0 }}>
        <div style={card}>
          <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', alignItems: 'flex-start' }}>
            <label className="pmc-date" style={{ width: 180 }}><span style={label}>Date</span><DateInput value={reportDate} max={todayIso()} onChange={(v) => { setReportDate(v); setDirty(true); if (v) void getWeather(v) }} /></label>
            <label className="pmc-date" style={{ width: 120 }}><span style={label}>Day No.{d.day_no && autoDay !== null ? <button type="button" className="ghost-button" style={{ padding: '0 4px', marginLeft: 4, fontSize: '.72rem', minHeight: 0 }} title={`From the start date: ${autoDay}`} onClick={() => up((x) => ({ ...x, day_no: '' }))}>Reset</button> : null}</span>
              <input className="input" inputMode="numeric" placeholder={autoDay !== null ? String(autoDay) : 'Day'} value={d.day_no || (autoDay !== null ? String(autoDay) : '')} aria-label="Day No."
                onChange={(e) => { const v = e.target.value.replace(/\D/g, '').slice(0, 5); up((x) => ({ ...x, day_no: v === String(autoDay ?? '') ? '' : v })) }} /></label>
            <div><span style={label}>Site Work Started</span>
              <TimeWheel pickOnly value={d.work_start} ariaLabel="Site work started" placeholder="Start" onChange={(v) => up((x) => ({ ...x, work_start: v }))} /></div>
            <div><span style={label}>Site Work Ended</span>
              <TimeWheel pickOnly value={d.work_end} ariaLabel="Site work ended" placeholder="End" onChange={(v) => up((x) => ({ ...x, work_end: v }))} />
              {workHours(d.work_start, d.work_end) ? <small style={{ display: 'block', color: '#64748b', fontSize: '.72rem', marginTop: 2 }}>Site working hours: {workHours(d.work_start, d.work_end)}</small> : null}</div>
            <div className="pmc-wx"><span style={label}>Weather</span>
              <Pick multi options={WEATHER.map((w) => ({ v: w, l: w }))} value={d.weather} onChange={(v) => up((x) => ({ ...x, weather: v as string[] }))} />
            </div>
            <div><span style={label}>Temp (Min / Max)</span>
              <span style={{ display: 'flex', gap: 8, alignItems: 'center', minHeight: 40 }}>
                <b style={{ fontSize: '.95rem' }}>{d.temp_min || d.temp_max ? `${d.temp_min || '–'}°C / ${d.temp_max || '–'}°C` : '–'}</b>
                {locked ? null : <button type="button" className="ghost-button" style={{ padding: '2px 8px', fontSize: '.78rem' }} disabled={wx.busy} title="Min / Max temperature of this day at the site, from its location" onClick={() => void getWeather(reportDate)}>
                  {wx.busy ? 'Getting…' : 'From GPS'}</button>}
              </span>
              {wx.note ? <small style={{ display: 'block', color: wx.error ? '#b91c1c' : '#64748b', fontSize: '.72rem', marginTop: 2 }}>{wx.note}</small> : null}
            </div>
            <div style={{ flex: '1 1 260px', minWidth: 0 }}><span style={label}>Site Remarks</span>
              {remarkLines.map((line, k) => (
                <div key={k} style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
                  <input className="input" style={{ flex: 1, minWidth: 0 }} maxLength={300} placeholder={k ? 'Another remark' : 'e.g. Normal working conditions; no weather delay.'} aria-label={`Site remark ${k + 1}`} value={line}
                    onChange={(e) => setRemark(k, e.target.value)} />
                  {remarkLines.length > 1 ? <button type="button" className="icon-button" title="Remove this remark" onClick={() => setRemark(k, null)}><X size={14} /></button> : null}
                </div>
              ))}
              {locked || remarkLines.length >= 10 ? null : <button type="button" className="ghost-button" style={{ padding: '2px 8px', fontSize: '.8rem' }} onClick={() => setRemark(remarkLines.length, '')}><Plus size={13} /> Another remark</button>}
            </div>
          </div>
          <div className="pmc-safety" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16, marginTop: 14 }}>
            <label><span style={label}>Contractor Name</span>
              <input className="input" maxLength={300} placeholder="Contractor on site" value={d.contractor} onChange={(e) => up((x) => ({ ...x, contractor: e.target.value }))} /></label>
            <div><span style={label}>Safety Observation</span>
              <Dropdown value={d.safety} onChange={(v) => up((x) => ({ ...x, safety: v }))} ariaLabel="Safety Observation" placeholder="Choose one"
                options={SAFETY_OPTIONS.map((o) => ({ value: o, label: o }))} /></div>
            <div><span style={label}>Incident Log</span>
              <Dropdown value={d.incident} onChange={(v) => up((x) => ({ ...x, incident: v }))} ariaLabel="Incident Log" placeholder="Choose one"
                options={INCIDENT_OPTIONS.map((o) => ({ value: o, label: o }))} /></div>
          </div>
        </div>

        <div style={card}>
          <h3 style={head}>1 · PMC team attendance</h3>
          <div className="pmc-assign" style={{ maxWidth: 820, marginBottom: 12 }}>
            <span style={label}>Engineers today</span>
            <EngineerPicker people={engineerUsers} seniorId={seniorId} engineerIds={engineerUsers.filter((s) => engineers.some((t) => t.name === s.name)).map((s) => s.id)}
              onSenior={pickSenior} onEngineers={pickEngineers} disabled={locked} />
          </div>
          <div className="pmc-grid pmc-team hd"><span className="l">Position</span><span>Name</span><span>Attendance</span><span>In</span><span>Out</span><span>Substitute / Remarks</span></div>
          {d.team.map((t, i) => (
            <div key={t.own || (t.position === SITE_ENGINEER || t.position === SENIOR_SE ? `${t.position} ${t.name} ${i}` : `${t.position} ${i}`)} className="pmc-grid pmc-team">
              {t.own ? <span className="pk"><ComboInput value={t.position} options={KNOWN_POS} other="Other position" otherPlaceholder="Type the position" placeholder="Position" ariaLabel={`Line ${i + 1} position`} onChange={(v) => setRow('team', i, { position: v })} /></span>
                : <span className="pk">{t.position}</span>}
              <span className="pk cellx">
                {!t.own && (t.position === SITE_ENGINEER || t.position === SENIOR_SE) ? <span style={{ flex: 1 }}>{t.name}</span>
                  : <input className="input" style={{ flex: 1, minWidth: 0 }} placeholder="Name" aria-label={`${t.position || `Line ${i + 1}`} name`} value={t.name} onChange={(e) => setRow('team', i, { name: e.target.value })} />}
                <button type="button" className="x" title="Remove this line" aria-label={`Remove ${t.name || t.position}`} onClick={() => up((x) => ({ ...x, team: x.team.filter((_, j) => j !== i) }))}><X size={14} /></button></span>
              <Pick options={t.position !== SENIOR_PM ? [{ v: 'present', l: 'Present' }, { v: 'absent', l: 'Absent' }, { v: 'leave', l: 'Leave' }] : [{ v: 'visited', l: 'Visited today' }, { v: 'no_visit', l: 'No visit' }]}
                value={t.status} onChange={(v) => setRow('team', i, { status: v as string })} />
              <TimeWheel pickOnly value={t.in} ariaLabel={`${t.position} in`} placeholder="In" onChange={(v) => setRow('team', i, { in: v })} />
              <TimeWheel pickOnly value={t.out} ariaLabel={`${t.position} out`} placeholder="Out" onChange={(v) => setRow('team', i, { out: v })} />
              <input className="input wide" placeholder="Substitute / Remarks" aria-label="Substitute / Remarks" value={t.remarks} onChange={(e) => setRow('team', i, { remarks: e.target.value })} />
            </div>
          ))}
          <button type="button" className="ghost-button pmc-addline" style={addLine} onClick={addPerson}><Plus size={14} /> Add person</button>
        </div>

        <div style={card}>
          <h3 style={head}>2 · Work done today<span style={hint}>Pick the work package, or Other / Custom to type a new one; it is kept for next time.</span></h3>
          <div className="pmc-grid pmc-work hd"><span>#</span><span className="l">Work package</span><span>Activity done today</span><span>Location / Grid</span><span>Qty</span><span>Unit</span><span>Status</span></div>
          {d.work.map((w, i) => (
            <div key={i} className="pmc-grid pmc-work">
              <span className="no">{i + 1}</span>
              <span className="pk cellx">
                <ComboInput value={w.package} options={packages} other="Other / Custom" otherPlaceholder="Type the work package" placeholder="Pick or type" ariaLabel={`Work package ${i + 1}`} style={{ flex: 1, minWidth: 0 }} onChange={(v) => setRow('work', i, { package: v })} />
                <button type="button" className="x" title="Delete line" aria-label={`Delete line ${i + 1}`} onClick={() => removeWork(i)}><Trash2 size={15} /></button>
              </span>
              <input className="input wide" placeholder="Activity done today" value={w.activity} onChange={(e) => setRow('work', i, { activity: e.target.value })} />
              <span className="loc"><ComboInput value={w.location} options={locations} other="Other" otherPlaceholder="Type the location / grid" placeholder="Location / Grid" ariaLabel={`Work ${i + 1} location`} style={{ minWidth: 0 }} onChange={(v) => setRow('work', i, { location: v })} /></span>
              <input className="input" placeholder="Qty" inputMode="decimal" value={w.qty} onChange={(e) => setRow('work', i, { qty: e.target.value })} />
              <span className="unit"><ComboInput value={w.unit} options={SITE_UNITS} hints={SITE_UNIT_HINTS} other={false} placeholder="Unit" ariaLabel={`Work ${i + 1} unit`} onChange={(v) => setRow('work', i, { unit: v })} onBlur={() => { if (fixUnit(w.unit) !== w.unit) setRow('work', i, { unit: fixUnit(w.unit) }) }} /></span>
              <span className="st"><Pick options={[{ v: 'on_time', l: 'On time' }, { v: 'delayed', l: 'Delayed' }]} value={w.status} onChange={(v) => setRow('work', i, { status: v as 'on_time' })} /></span>
              {schedActs.length || w.act ? (
                <span className="sched">
                  <select className="input" value={w.act ?? ''} aria-label={`Schedule activity ${i + 1}`} onChange={(e) => setRow('work', i, { act: e.target.value, ...(e.target.value ? {} : { act_pct: '' }) })}>
                    <option value="">Schedule activity (optional)</option>
                    {w.act && !schedActs.some((a) => a.id === w.act) ? <option value={w.act}>{w.act}</option> : null}
                    {schedActs.map((a) => <option key={a.id} value={a.id}>{a.id} · {a.name}</option>)}
                  </select>
                  {w.act ? <input className="input pct" inputMode="decimal" placeholder="% complete" title="% of this schedule activity complete after today's work" aria-label={`% complete ${i + 1}`}
                    value={w.act_pct ?? ''} onChange={(e) => setRow('work', i, { act_pct: e.target.value.replace(/[^\d.]/g, '').slice(0, 5) })} /> : null}
                </span>
              ) : null}
            </div>
          ))}
          <button type="button" className="ghost-button pmc-addline" style={addLine} onClick={() => up((x) => ({ ...x, work: [...x.work, emptyWork()] }))}><Plus size={14} /> Add work</button>
          {initial?.pours?.length ? (
            <div style={{ marginTop: 14, padding: '10px 12px', border: '1px solid #c7d2fe', background: '#eef2ff', borderRadius: 8, fontSize: '.86rem', color: '#1e1b4b' }}>
              <b>Concrete pours today</b> <span style={{ color: '#64748b' }}>(signed pour cards of this date; printed with the DPR)</span>
              <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                {initial.pours.map((c) => <li key={c.id}>{[c.report_no, c.element, c.location, c.grade, c.qty ? `${c.qty} cum${c.poured ? '' : ' (est.)'}` : ''].filter(Boolean).join(' · ')}</li>)}
              </ul>
            </div>
          ) : null}
        </div>

        <div style={card}>
          <h3 style={head}>3 · Manpower & machinery on site<span style={hint}>Numbers; totals are added up</span>
            {!id && previous ? <button type="button" className="ghost-button" style={{ marginLeft: 8 }} onClick={() => void copyLast()}>Copy from {previous.report_no}</button> : null}</h3>
          <div className="pmc-two">
            <div className="pmc-box" style={{ alignSelf: 'start' }}>
              <div className="pmc-mac pmc-mac--head pmc-cols">
                <span>Columns</span>
                {MAN_COLUMNS.map((c) => (
                  <label key={c}><input type="checkbox" checked={d.man_cols.includes(c)} disabled={d.man_cols.length <= 1 && d.man_cols.includes(c)} onChange={(e) => toggleCol(c, e.target.checked)} />{c}</label>
                ))}
                {d.man_cols.filter((c) => !isFixedCol(c)).map((c) => (
                  <span key={c} className="pmc-col-added">{c}
                    <button type="button" className="ghost-button" title={`Take off the column ${c}`} aria-label={`Take off the column ${c}`} disabled={d.man_cols.length <= 1} onClick={() => removeCol(c)}><Minus size={13} /></button>
                  </span>
                ))}
                {d.man_cols.length < MAX_MAN_COLUMNS ? (
                  <span className="pmc-col-new">
                    <input className="input" maxLength={40} placeholder="Other column" aria-label="New manpower column" value={newCol} onChange={(e) => setNewCol(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCol() } }} />
                    <button type="button" className="ghost-button" title="Add the column" aria-label="Add the column" disabled={!newCol.trim()} onClick={addCol}><Plus size={13} /></button>
                  </span>
                ) : null}
              </div>
              <table className="pmc-tbl" data-m-keep="">
                <thead><tr><th>Category</th>
                  {d.man_cols.map((c, k) => <th key={k} className="n">{c}</th>)}
                  <th className="n">Total</th></tr></thead>
                <tbody>
                  {d.manpower.map((m, i) => (
                    <tr key={m.extra ? `extra-${i}` : m.cat}><td>{m.extra ? rowName(m.cat, 'Other trade, e.g. Painter', (v) => setRow('manpower', i, { cat: v }), () => dropRow('manpower', i)) : m.cat}</td>
                      {d.man_cols.map((c, k) => <td key={k} className="n"><input className="input" inputMode="numeric" aria-label={`${m.cat} ${c}`} value={m.n[k] ?? ''}
                        onChange={(e) => setRow('manpower', i, { n: d.man_cols.map((_, j) => (j === k ? e.target.value : m.n[j] ?? '')) })} /></td>)}
                      <td className="n"><b>{total(m.n)}</b></td></tr>
                  ))}
                  <tr className="tot"><td>TOTAL</td>{d.man_cols.map((_, k) => <td key={k} className="n">{total(d.manpower.map((m) => m.n[k] ?? ''))}</td>)}<td className="n">{total(d.manpower.flatMap((m) => m.n))}</td></tr>
                </tbody>
              </table>
              <button type="button" className="ghost-button" style={{ marginTop: 8 }} onClick={addManRow}><Plus size={14} /> Add row</button>
            </div>
            <div className="pmc-box" style={{ alignSelf: 'start' }}>
              <label className="pmc-mac pmc-mac--head">
                <input type="checkbox" checked={d.machinery_on} onChange={(e) => toggleMachinery(e.target.checked)} />
                <span>Machinery on site</span>{d.machinery_on ? null : <small>Tick to write the machines</small>}
              </label>
              {d.machinery_on ? <table className="pmc-tbl" data-m-keep="">
                <thead><tr><th>Machinery</th><th className="n">Nos.</th><th className="n">Hours</th></tr></thead>
                <tbody>
                  {d.machinery.map((m, i) => (
                    <tr key={m.extra ? `extra-${i}` : m.name}><td>{m.extra ? rowName(m.name, 'Other machine, e.g. Boom placer', (v) => setRow('machinery', i, { name: v }), () => dropRow('machinery', i)) : m.name}</td>
                      <td className="n"><input className="input" inputMode="numeric" aria-label={`${m.name} nos`} value={m.nos} onChange={(e) => setRow('machinery', i, { nos: e.target.value })} /></td>
                      <td className="n"><input className="input" inputMode="decimal" aria-label={`${m.name} hours`} value={m.hours} onChange={(e) => setRow('machinery', i, { hours: e.target.value })} /></td></tr>
                  ))}
                  <tr className="tot"><td>TOTAL</td><td className="n">{total(d.machinery.map((m) => m.nos))}</td><td className="n">{total(d.machinery.map((m) => m.hours))}</td></tr>
                </tbody>
              </table> : null}
              {d.machinery_on ? <button type="button" className="ghost-button" style={{ marginTop: 8 }} onClick={addMachineRow}><Plus size={14} /> Add row</button> : null}
            </div>
          </div>
        </div>

        <div style={card}>
          <h3 style={head}>4 · Materials received today<span style={hint}>Check challan, quantity and quality on arrival</span></h3>
          <div className="pmc-grid pmc-mat hd"><span className="l">Material</span><span>Challan No.</span><span>Qty</span><span>Unit</span><span>Supplied by</span><span>Condition</span></div>
          {d.materials.slice(0, materialsShown).map((m, i) => (
            <div key={i} className="pmc-grid pmc-mat">
              <span className="wide cellx">
                <input className="input" placeholder="Material" value={m.material} onChange={(e) => setRow('materials', i, { material: e.target.value })} />
                <button type="button" className="x" title="Remove line" onClick={() => { up((x) => ({ ...x, materials: x.materials.filter((_, j) => j !== i) })); setMaterialsOpen((n) => Math.max(0, n - 1)) }}><X size={14} /></button>
              </span>
              <input className="input chal" placeholder="Challan No." value={m.challan} onChange={(e) => setRow('materials', i, { challan: e.target.value })} />
              <input className="input" placeholder="Qty" inputMode="decimal" value={m.qty} onChange={(e) => setRow('materials', i, { qty: e.target.value })} />
              <span className="unit"><ComboInput value={m.unit} options={SITE_UNITS} hints={SITE_UNIT_HINTS} other={false} placeholder="Unit" ariaLabel={`Material ${i + 1} unit`} onChange={(v) => setRow('materials', i, { unit: v })} onBlur={() => { if (fixUnit(m.unit) !== m.unit) setRow('materials', i, { unit: fixUnit(m.unit) }) }} /></span>
              <span className="seg2"><Pick options={[{ v: 'client', l: 'Client' }, { v: 'contractor', l: 'Contractor' }]} value={m.by} onChange={(v) => setRow('materials', i, { by: v as 'client' })} /></span>
              <span className="seg2"><Pick options={[{ v: 'ok', l: 'OK' }, { v: 'rejected', l: 'Rejected' }]} value={m.cond} onChange={(v) => setRow('materials', i, { cond: v as 'ok' })} /></span>
              <input className="input rem" placeholder="Remarks" aria-label={`Material ${i + 1} remarks`} value={m.remarks} onChange={(e) => setRow('materials', i, { remarks: e.target.value })} />
            </div>
          ))}
          <button type="button" className="ghost-button pmc-addline" style={addLine} onClick={addMaterial}><Plus size={14} /> Another material</button>
        </div>

        <div style={card}>
          <h3 style={head}>5 · Site photographs<span style={hint}>At least 4. The date and time are written on each photo. {photosIn} added.</span></h3>
          <div className="pmc-photos">
            {d.photos.map((p, i) => (
              <div key={i} {...drag.card(i)} style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: 8, ...drag.card(i).style }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}><b style={{ fontSize: '0.82rem' }}>Photo {i + 1}</b>
                  {d.photos.length > 1 ? <span {...drag.grip(i)}><GripVertical size={16} /></span> : null}</div>
                <div style={{ margin: '6px 0' }}>
                  {p.file ? <Photo key={p.file} file={p.file} reportId={id} /> : (
                    <div className="pmc-nophoto">
                      {uploading === i ? 'Uploading…' : <>
                        <label className="btn btn-secondary" style={{ cursor: 'pointer' }}><Camera size={15} /> Camera
                          <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => { void addPhoto(i, e.target.files?.[0]); e.target.value = '' }} /></label>
                        <label className="btn btn-secondary" style={{ cursor: 'pointer' }}><ImagePlus size={15} /> File
                          <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { void addPhoto(i, e.target.files?.[0]); e.target.value = '' }} /></label>
                      </>}
                    </div>
                  )}
                </div>
                <input className="input" style={{ ...cell, marginBottom: 4 }} placeholder="Location" value={p.location} onChange={(e) => setRow('photos', i, { location: e.target.value })} />
                <input className="input" style={cell} placeholder="Activity" value={p.activity} onChange={(e) => setRow('photos', i, { activity: e.target.value })} />
                {p.file ? <button type="button" data-m-icon="no" className="ghost-button" style={{ marginTop: 4 }} onClick={() => setRow('photos', i, { file: '' })}><Trash2 size={14} /> Remove photo</button>
                  : i >= 4 ? <button type="button" data-m-icon="no" className="ghost-button" style={{ marginTop: 4 }} onClick={() => up((x) => ({ ...x, photos: x.photos.filter((_, j) => j !== i) }))}><X size={14} /> Remove</button> : null}
              </div>
            ))}
          </div>
          <button type="button" className="ghost-button pmc-addline" style={addLine} onClick={() => up((x) => ({ ...x, photos: [...x.photos, emptyPhoto()] }))}><Plus size={14} /> Another photo</button>
        </div>
      </fieldset>
      {id && status === 'approved' ? (
        <PmcComments comments={report?.comments ?? []} intro="The client logins of this project see this approved DPR. Their comments and your replies are shown here; each one sends the other side a notice."
          onSend={async (body) => { setReport(await pmcApi.comment(id, body)) }} />
      ) : null}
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
