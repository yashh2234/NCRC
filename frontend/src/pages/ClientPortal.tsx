import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { LoadingScreen } from '../components/LoadingScreen'
import { ArrowLeft, Bell, BellRing, Building2, ChevronDown, ChevronRight, ClipboardList, Clock, Cloud, CloudRain, FileDown, FileText, HardHat, Home, Images, LogOut, MessageSquare, ShieldCheck, Sun, Thermometer, TriangleAlert, X } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { api, type ApiNotification } from '../lib/api'
import {
  blobToDataUrl, clientApi, dayNo, dmy, normalizeData, photoBlob, setClientPhotoSource, visitPhotoBlob,
  type ClientHome, type ClientPhoto, type ClientProject, type ClientReport,
} from '../lib/pmc'
import { openPmcPrint, pmcPhotos, pmcReportHtml, type PmcPrintInput } from '../lib/pmcPrint'
import { loadNotificationFeed } from '../lib/notificationFeed'
import { clearDeepLink, enablePush, onServiceWorkerMessage, pushApi, readDeepLink, setAppBadge, usePushState } from '../lib/pwa'
import { PmcComments } from '../components/PmcComments'
import { ScaledPreview } from '../components/ScaledPreview'
import { dateTimeOf } from '../lib/time'
import { clientWprApi, normalizeWpr, type ClientWpr } from '../lib/pmcWeekly'
import { openWprPrint, wprHtml, wprPhotos, wprPrintInput } from '../lib/pmcWeeklyPrint'
import { clientVisitApi, normalizeVisit, type ClientVisit } from '../lib/pmcVisit'
import { openVisitPrint, visitHtml, visitPhotos, visitPrintInput } from '../lib/pmcVisitPrint'
import { calcSchedule, clientScheduleApi, normalizeSchedule, overallOf, pct, STATUSES, type ClientSched } from '../lib/pmcSchedule'
import { openSchedulePrint, scheduleHtml, type SchedPrintInput } from '../lib/pmcSchedulePrint'
import { clientMprApi, normalizeMpr, type ClientMpr } from '../lib/pmcMonthly'
import { mprHtml, mprPrintInput, openMprPrint } from '../lib/pmcMonthlyPrint'
import { CHECKS, clientPourApi, elementOf, gradeOf, normalizePour, POUR_STATUS, pouredTotal, type ClientPour } from '../lib/pmcPour'
import { openPourPrint, pourHtml, pourPrintInput } from '../lib/pmcPourPrint'
import { materialsHtml, openMaterialsPrint, type MaterialFilters } from '../lib/pmcMaterialsPrint'
import { DateInput } from '../components/DateInput'

// Photos of the DPRs come from the client's own address
setClientPhotoSource()

/** The DPR sheet for the preview and the PDF */
const printInput = (r: ClientReport): PmcPrintInput => {
  const data = normalizeData(r.data, r.project)
  return {
    project: r.project, public_token: r.public_token, report_no: r.report_no, report_date: r.report_date, status: r.status, data,
    prepared_by: r.submitted_by_name || r.created_by_name, prepared_at: r.submitted_at, pours: r.pours ?? [],
  }
}

const CSS = `
.cp{--nv:#0b2a63;--nv2:#173f8a;--sl:#93a3b2;--rd:#ff4141;--bd:#e3e8ef;min-height:100vh;min-height:100dvh;background:#f3f5f9;color:#0f172a;-webkit-tap-highlight-color:transparent}
.cp-bar{position:sticky;top:0;z-index:20;display:grid;grid-template-columns:minmax(56px,1fr) minmax(0,auto) minmax(56px,1fr);align-items:center;gap:10px;min-height:60px;padding:6px 16px;padding-top:max(6px,env(safe-area-inset-top));background:#fff;color:var(--nv);border-bottom:1px solid var(--bd);box-shadow:0 1px 3px rgba(15,23,42,.04)}
.cp-bar img{display:block;height:42px;width:auto;flex:none}
.cp-bar .ttl{min-width:0;text-align:center}
.cp-bar .cp-me{justify-self:end}
.cp-bar h1{margin:0;font-size:1rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:700;line-height:1.2;color:var(--nv)}
.cp-bar h1 small{display:block;margin-top:1px;font-weight:500;font-size:.76rem;color:#64748b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cp-ib{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:6px;flex:none;min-width:40px;height:40px;padding:0 10px;border:1px solid var(--bd);border-radius:12px;background:#fff;color:var(--nv);font:inherit;font-size:.85rem;font-weight:600;cursor:pointer}
.cp-ib:hover{background:#f3f5f9}
.cp-light .cp-ib{background:rgba(255,255,255,.14);border-color:transparent;color:#fff}
.cp-tabs{position:sticky;top:60px;z-index:15;display:flex;gap:4px;max-width:960px;margin:0 auto;padding:10px 16px 0}
.cp-tab{position:relative;display:inline-flex;align-items:center;gap:7px;padding:9px 16px;border:0;border-radius:999px;background:transparent;color:#475569;font:inherit;font-size:.9rem;font-weight:600;cursor:pointer}
.cp-tab[aria-current=page]{background:var(--nv);color:#fff}
.cp-tab .dot{position:absolute;top:0;right:0;min-width:17px;height:17px;padding:0 4px;border-radius:9px;background:var(--rd);color:#fff;font-size:.68rem;font-weight:700;line-height:17px;text-align:center}
.cp-main{max-width:960px;margin:0 auto;padding:24px 16px 32px}
.cp-card{background:#fff;border:1px solid var(--bd);border-radius:16px;padding:18px;margin-bottom:16px;box-shadow:0 1px 2px rgba(15,23,42,.03)}
.cp-card h2{margin:0 0 4px;font-size:1.05rem;color:var(--nv)}
.cp-card h3,.cp-ch{margin:0 0 14px;padding-bottom:12px;border-bottom:1px solid #eef1f5}
.cp-card h3,.cp-sec{font-size:.74rem;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:#64748b}
.cp-ch{display:flex;justify-content:space-between;align-items:center;gap:8px}
.cp-card .cp-ch h3{margin:0;padding:0;border:0}
.cp-card.flush{padding:0;overflow:hidden}
.cp-card.flush>h3{margin:0;padding:16px 18px 12px}
.cp-rows.bare{border:0;border-radius:0}
.cp-rows.bare .cp-r{padding:12px 18px}
.cp .pmc-comments-box{border-color:var(--bd)!important;border-radius:16px!important;padding:18px!important}
.cp .pmc-comments-box>h3{margin:0 0 14px!important;padding-bottom:12px;border-bottom:1px solid #eef1f5;font-size:.74rem!important;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:#64748b!important}
.cp-muted{color:#64748b;font-size:.84rem}
.cp-chips{display:flex;gap:8px;overflow-x:auto;padding:2px 0 16px;scrollbar-width:none}
.cp-chips::-webkit-scrollbar{display:none}
.cp-pchip{flex:none;max-width:70vw;padding:8px 14px;border:1px solid var(--bd);border-radius:999px;background:#fff;font:inherit;font-size:.86rem;font-weight:600;color:#334155;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cp-pchip[aria-pressed=true]{border-color:var(--nv);background:var(--nv);color:#fff}
.cp-hero{position:relative;overflow:hidden;background:linear-gradient(135deg,var(--nv),var(--nv2));color:#fff;border:0}
.cp-hero::after{content:'';position:absolute;right:-40px;top:-40px;width:150px;height:150px;border-radius:50%;background:rgba(147,163,178,.16);pointer-events:none}
.cp-hero h2{color:#fff;font-size:1.25rem}
.cp-hero .cp-muted{color:rgba(255,255,255,.78)}
.cp-facts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:14px}
.cp-fact{background:rgba(255,255,255,.12);border-radius:12px;padding:9px 10px}
.cp-fact b{display:block;font-size:1.15rem}
.cp-fact span{font-size:.72rem;opacity:.8}
.cp-meter{display:grid;gap:8px}
.cp-meter div{display:grid;grid-template-columns:62px minmax(0,1fr) 48px;align-items:center;gap:8px;font-size:.84rem}
.cp-meter i{display:block;height:10px;border-radius:6px;background:#e7ebf1;overflow:hidden}
.cp-meter i em{display:block;height:100%;border-radius:6px;background:var(--sl)}
.cp-meter .act em{background:#16a34a}
.cp-meter b{text-align:right}
.cp-seg{display:flex;gap:8px;overflow-x:auto;padding:2px 0 16px;scrollbar-width:none}
.cp-seg::-webkit-scrollbar{display:none}
.cp-seg button{flex:none;display:inline-flex;align-items:center;gap:7px;padding:8px 12px 8px 14px;border:1px solid var(--bd);border-radius:999px;background:#fff;font:inherit;font-size:.86rem;font-weight:600;color:#334155;cursor:pointer}
.cp-seg button i{font-style:normal;min-width:22px;padding:0 6px;border-radius:9px;background:#eef1f6;color:#475569;font-size:.72rem;line-height:19px;text-align:center}
.cp-seg button[aria-pressed=true]{border-color:var(--nv);background:var(--nv);color:#fff}
.cp-seg button[aria-pressed=true] i{background:rgba(255,255,255,.2);color:#fff}
.cp-rows{background:#fff;border:1px solid var(--bd);border-radius:16px;overflow:hidden}
.cp-r{display:flex;align-items:center;gap:12px;width:100%;padding:10px 12px;border:0;border-top:1px solid #eef1f5;background:none;font:inherit;color:inherit;text-align:left;cursor:pointer}
.cp-r:first-child{border-top:0}
.cp-r:hover,.cp-r:active{background:#f7f9fc}
.cp-r:disabled{opacity:.6}
.cp-r .txt{flex:1;min-width:0;display:grid;gap:2px}
.cp-r .txt b{font-size:.92rem;color:var(--nv);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cp-r .txt span{font-size:.8rem;color:#64748b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cp-r .arrow{flex:none;color:#a5b1c0}
.cp-date{flex:none;display:flex;flex-direction:column;align-items:center;justify-content:center;width:46px;height:48px;border-radius:12px;background:#eef2f9;color:var(--nv);line-height:1}
.cp-date b{font-size:1.15rem;font-weight:800}
.cp-date small{margin-top:3px;font-size:.6rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#5b6b82}
.cp-r:first-child .cp-date{background:var(--nv);color:#fff}
.cp-r:first-child .cp-date small{color:rgba(255,255,255,.75)}
.cp-chip{display:inline-flex;align-items:center;gap:4px;flex:none;padding:3px 8px;border-radius:999px;background:#eef2f9;font-size:.76rem;font-weight:600;color:var(--nv);white-space:nowrap}
.cp-pill{display:inline-block;flex:none;padding:2px 9px;border-radius:999px;font-size:.72rem;font-weight:700;background:#eef2f9;color:var(--nv);white-space:nowrap}
.cp-pill.ok{background:#dcfce7;color:#166534}.cp-pill.warn{background:#fef3c7;color:#92400e}.cp-pill.bad{background:#fee2e2;color:#b91c1c}.cp-pill.grey{background:#f1f5f9;color:#475569}
.cp-acts{display:flex;gap:8px;flex-wrap:wrap}
.cp-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:44px;padding:0 16px;border-radius:12px;border:1px solid var(--bd);background:#fff;color:var(--nv);font:inherit;font-weight:600;font-size:.88rem;cursor:pointer;text-decoration:none}
.cp-btn.primary{background:var(--nv);border-color:var(--nv);color:#fff}
.cp-btn.wide{width:100%}
.cp-mform{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px}
.cp-mform label>span{display:block;margin-bottom:5px;font-size:.78rem;font-weight:600;color:#475569}
.cp-mform .input{width:100%}
.cp-sum{position:relative;overflow:hidden;margin-bottom:16px;padding:14px 16px 20px;border-radius:18px;background:linear-gradient(135deg,var(--nv),var(--nv2));color:#fff}
.cp-sum::after{content:'';position:absolute;right:-36px;bottom:-56px;width:150px;height:150px;border-radius:50%;background:rgba(147,163,178,.16);pointer-events:none}
.cp-sum{text-align:center}
.cp-sum .row{display:grid;grid-template-columns:38px minmax(0,1fr) 38px;align-items:center;gap:10px}
.cp-sum .row .back{grid-column:1}
.cp-sum .back{display:inline-flex;align-items:center;justify-content:center;flex:none;width:38px;height:38px;border:0;border-radius:12px;background:rgba(255,255,255,.14);color:#fff;cursor:pointer}
.cp-sum .kick{grid-column:2;font-size:.74rem;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:rgba(255,255,255,.75)}
.cp-sum h2{margin:2px 0 3px;font-size:1.3rem;line-height:1.2;color:#fff}
.cp-sum .cp-facts{position:relative;z-index:1;margin-top:16px}
.cp-sum p{margin:0;font-size:.84rem;color:rgba(255,255,255,.8)}
.cp-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.cp-tile{display:flex;align-items:center;gap:10px;min-width:0;padding:10px;border-radius:12px;background:#f5f7fa}
.cp-tile .ico{display:grid;place-items:center;flex:none;width:34px;height:34px;border-radius:10px;background:#e6ecf6;color:var(--nv)}
.cp-tile.g .ico{background:#dcfce7;color:#15803d}.cp-tile.a .ico{background:#fef3c7;color:#b45309}.cp-tile.s .ico{background:#fef9c3;color:#ca8a04}.cp-tile.b .ico{background:#e0f2fe;color:#0369a1}
.cp-tile div{min-width:0}
.cp-tile span{display:block;font-size:.7rem;color:#64748b}
.cp-tile b{display:block;font-size:.88rem;line-height:1.25}
.cp-kv{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px}
.cp-kv div{background:#f5f7fa;border-radius:12px;padding:9px 11px}
.cp-kv div.tot{background:#eef2f9}
.cp-kv span{display:block;font-size:.72rem;color:#64748b}
.cp-kv b{font-size:.92rem}
.cp-lines{display:grid;gap:0;margin:0;padding:0;list-style:none}
.cp-lines li{display:grid;gap:3px;padding:12px 0;border-top:1px solid #eef1f5}
.cp-lines li:first-child{border-top:0;padding-top:0}
.cp-lines li:last-child{padding-bottom:0}
.cp-lines li b{font-size:.92rem;line-height:1.3}
.cp-lines li span{font-size:.82rem;color:#475569}
.cp-lines li .top{display:flex;justify-content:space-between;gap:10px;align-items:flex-start}
.cp-photos{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px}
.cp-photos button{display:grid;gap:4px;padding:0;border:1px solid var(--bd);border-radius:12px;background:#fff;overflow:hidden;font:inherit;text-align:left;cursor:zoom-in}
.cp-photos img{width:100%;aspect-ratio:4/3;object-fit:cover;display:block;background:#e7ebf1}
.cp-photos span{padding:4px 8px 8px;font-size:.76rem;color:#475569;line-height:1.3}
.cp-sheet summary{cursor:pointer;font-weight:600;color:var(--nv);list-style:none;display:flex;align-items:center;gap:8px}
.cp-sheet summary::-webkit-details-marker{display:none}
.cp-sheet[open] summary{margin-bottom:12px}
.cp-light{position:fixed;inset:0;z-index:60;background:rgba(8,20,45,.95);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:16px}
.cp-light img{max-width:100%;max-height:80vh;border-radius:8px}
.cp-light p{color:#e2e8f0;font-size:.9rem;margin:10px 0 0;text-align:center}
.cp-light .x{position:absolute;top:max(12px,env(safe-area-inset-top));right:12px}
.cp-notif{display:block;width:100%;padding:14px 18px;border:0;border-bottom:1px solid #eef1f5;background:#fff;text-align:left;font:inherit;cursor:pointer}
.cp-notif:last-child{border-bottom:0}
.cp-notif.unread{background:#f4f7fd;box-shadow:inset 3px 0 0 var(--nv)}
.cp-notif b{display:block;font-size:.9rem;color:#0f172a}
.cp-notif span{display:block;font-size:.82rem;color:#475569;margin-top:2px}
.cp-notif small{color:#94a3b8;font-size:.74rem}
.cp-actbar{position:sticky;bottom:0;z-index:18;display:flex;gap:8px;margin:16px -16px -32px;padding:10px 16px;padding-bottom:max(10px,env(safe-area-inset-bottom));background:none;border:0;pointer-events:none}
.cp-actbar .cp-btn{pointer-events:auto;box-shadow:0 6px 18px rgba(11,42,99,.28)}
.cp-actbar .cp-btn{flex:1}
.cp-actbar .cp-btn.side{flex:0 0 auto;min-width:56px;padding:0 14px}
.cp-nav{display:none}
.cp-me{position:relative;flex:none}
.cp-av{display:inline-flex;align-items:center;gap:8px;height:42px;padding:0 10px 0 4px;border:1px solid var(--bd);border-radius:999px;background:#fff;color:var(--nv);font:inherit;font-size:.88rem;font-weight:600;cursor:pointer}
.cp-av:hover,.cp-av[aria-expanded=true]{background:#f3f5f9}
.cp-me .ini{position:relative;display:grid;place-items:center;flex:none;width:32px;height:32px;border-radius:50%;background:var(--nv);color:#fff;font-size:.78rem;font-weight:700;letter-spacing:.02em}
.cp-me .pip{position:absolute;top:-1px;right:-1px;width:10px;height:10px;border-radius:50%;border:2px solid #fff;background:var(--rd)}
.cp-menu{position:absolute;right:0;top:calc(100% + 8px);z-index:40;width:270px;padding:6px;border:1px solid var(--bd);border-radius:16px;background:#fff;box-shadow:0 12px 32px rgba(15,23,42,.16)}
.cp-menu .who{display:flex;align-items:center;gap:10px;padding:10px 10px 12px;margin-bottom:4px;border-bottom:1px solid #eef1f5}
.cp-menu .who .ini{width:38px;height:38px;font-size:.85rem}
.cp-menu .who div{min-width:0}
.cp-menu .who b{display:block;font-size:.9rem;color:#0f172a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cp-menu .who span{font-size:.76rem;color:#64748b}
.cp-menu .item{display:flex;align-items:flex-start;gap:10px;width:100%;padding:10px;border:0;border-radius:10px;background:none;font:inherit;font-size:.88rem;font-weight:600;color:var(--nv);text-align:left;cursor:pointer}
.cp-menu .item svg{flex:none;margin-top:1px}
.cp-menu .item small{display:block;margin-top:2px;font-size:.74rem;font-weight:400;color:#64748b}
.cp-menu button.item:hover{background:#f3f5f9}
.cp-menu .item.done{color:#15803d;cursor:default}
.cp-menu .item.out{color:#b91c1c}
.cp-pick{display:grid;justify-items:center;gap:6px;padding:48px 16px;text-align:center;color:var(--sl)}
.cp-pick b{color:var(--nv)}
.cp-home{display:block}
@media (min-width:1024px){
  .cp-main,.cp-tabs{max-width:1240px}
  .cp-home{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:20px;align-items:start}
  .cp-split{display:grid;grid-template-columns:380px minmax(0,1fr);gap:20px;align-items:start}
  .cp-split .l{position:sticky;top:120px;max-height:calc(100vh - 136px);overflow:auto;padding-bottom:4px;scrollbar-width:thin}
  .cp-split .cp-actbar{margin:16px 0 0;padding:0 0 16px}
  .cp-split .cp-sum .back{display:none}
}
.cp-r.on{background:#eef2f9;box-shadow:inset 3px 0 0 var(--nv)}
@media (max-width:760px){
  .cp-bar{padding:6px 12px;padding-top:max(6px,env(safe-area-inset-top));gap:8px}
  .cp-bar img{height:38px}
  .cp-bar .lbl{display:none}
  .cp-av{padding:0 4px}
  .cp-menu{width:min(280px,calc(100vw - 24px))}
  .cp-tabs{display:none}
  .cp-main{padding:20px 16px calc(92px + env(safe-area-inset-bottom))}
  .cp-main.detail{padding-bottom:0}
  .cp-actbar{margin:16px -16px 0;padding-left:16px;padding-right:16px}
  .cp-nav{position:fixed;left:0;right:0;bottom:0;z-index:25;display:grid;grid-template-columns:repeat(4,1fr);background:#fff;border-top:1px solid var(--bd);padding:6px 0 max(6px,env(safe-area-inset-bottom));box-shadow:0 -2px 12px rgba(15,23,42,.05)}
  .cp-nav button{display:grid;justify-items:center;gap:3px;padding:0;border:0;background:none;color:#7b8798;font:inherit;font-size:.7rem;font-weight:600;cursor:pointer}
  .cp-nav .ic{position:relative;display:grid;place-items:center;width:56px;height:30px;border-radius:15px}
  .cp-nav button[aria-current=page]{color:var(--nv)}
  .cp-nav button[aria-current=page] .ic{background:#e6ecf6}
  .cp-nav button[aria-current=page] svg{stroke-width:2.4}
  .cp-nav .dot{position:absolute;top:-3px;left:calc(50% + 6px);min-width:17px;height:17px;padding:0 4px;border-radius:9px;border:2px solid #fff;background:var(--rd);color:#fff;font-size:.62rem;font-weight:700;line-height:13px;text-align:center}
  .cp-photos{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
  .cp-tiles{grid-template-columns:repeat(2,minmax(0,1fr))}
  .cp-kv{grid-template-columns:repeat(2,minmax(0,1fr))}
}
`

type Tab = 'home' | 'reports' | 'photos' | 'alerts'
type Kind = 'daily' | 'weekly' | 'monthly' | 'visits' | 'pours' | 'schedule' | 'materials'

const TEAM_STATUS: Record<string, string> = { present: 'Present', absent: 'Absent', leave: 'Leave', visited: 'Visited', no_visit: 'No visit' }
const OVERALL: Record<string, [string, string]> = { on_track: ['On track', 'ok'], at_risk: ['At risk', 'warn'], delayed: ['Delayed', 'bad'] }
const VISIT_OVERALL: Record<string, [string, string]> = { satisfactory: ['Satisfactory', 'ok'], attention: ['Needs attention', 'warn'], critical: ['Critical', 'bad'] }
const SCHED_TONE: Record<string, string> = { Completed: 'ok', 'In progress': '', Delayed: 'bad', 'Not started': 'grey', 'Dates TBC': 'grey' }

/** 09:00 → 9:00 AM (as typed when not a time) */
const hm12 = (t: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t.trim())
  if (!m) return t
  const h = Number(m[1])
  return `${h % 12 || 12}:${m[2]} ${h >= 12 ? 'PM' : 'AM'}`
}
const num = (v: string) => { const n = Number(String(v).trim()); return Number.isFinite(n) ? n : 0 }
const sum = (list: string[]) => list.reduce((s, v) => s + num(v), 0)
const todayIso = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10)
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
/** 2026-12-20 → { d: 20, m: 'Dec', y: 2026, wd: 'Sunday' } (null when not a date) */
const partsOf = (iso: string) => {
  const t = Date.parse(`${String(iso).slice(0, 10)}T00:00:00Z`)
  if (Number.isNaN(t)) return null
  const x = new Date(t)
  return { d: x.getUTCDate(), m: MONTHS[x.getUTCMonth()], y: x.getUTCFullYear(), wd: WEEKDAYS[x.getUTCDay()] }
}
/** 2026-12-20 → 20 Dec 2026 */
const longDate = (iso: string) => { const p = partsOf(iso); return p ? `${p.d} ${p.m} ${p.y}` : dmy(iso) }
/** 14 – 20 Dec 2026 (14 Nov – 2 Dec 2026 across months) */
const weekSpan = (a: string, b: string) => {
  const x = partsOf(a); const y = partsOf(b)
  if (!x || !y) return `${dmy(a)} – ${dmy(b)}`
  return x.m === y.m && x.y === y.y ? `${x.d} – ${y.d} ${y.m} ${y.y}` : `${x.d} ${x.m} – ${y.d} ${y.m} ${y.y}`
}

/** The day and month in a small block at the start of a row */
function DateBadge({ iso }: { iso: string }) {
  const p = partsOf(iso)
  return <span className="cp-date" aria-hidden="true"><b>{p ? p.d : '-'}</b><small>{p ? p.m : ''}</small></span>
}

/** One row of a report list: date block, number, a line under it, a chip */
function Row({ iso, title, sub, chip, active, disabled, onClick }: { iso: string; title: ReactNode; sub: ReactNode; chip?: ReactNode; active?: boolean; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`cp-r${active ? ' on' : ''}`} aria-current={active ? 'true' : undefined} disabled={disabled} onClick={onClick}>
      <DateBadge iso={iso} />
      <span className="txt"><b>{title}</b><span>{sub}</span></span>
      {chip ? <span className="cp-chip">{chip}</span> : null}
      <ChevronRight className="arrow" size={18} />
    </button>
  )
}

/**
 * Client portal (job role Client): their PMC projects and the approved Daily / Weekly reports and schedule updates,
 * the site photos, comments to the team, and their notices. On a phone: Home · Reports · Photos · Alerts at the
 * bottom; an open report reads as cards with Download PDF fixed at the bottom. One request when it opens; it asks
 * again when the page is shown again (no timer).
 */
export function ClientPortal() {
  const { user, logout } = useAuth()
  const [home, setHome] = useState<ClientHome | null>(null)
  const [error, setError] = useState('')
  const [projectId, setProjectId] = useState(0)
  const [tab, setTab] = useState<Tab>('home')
  const [kind, setKind] = useState<Kind>('daily')
  const [report, setReport] = useState<ClientReport | null>(null)
  const [weekly, setWeekly] = useState<ClientWpr | null>(null)
  const [sched, setSched] = useState<ClientSched | null>(null)
  const [visit, setVisit] = useState<ClientVisit | null>(null)
  const [monthly, setMonthly] = useState<ClientMpr | null>(null)
  const [pour, setPour] = useState<ClientPour | null>(null)
  const [opening, setOpening] = useState(false)
  const [notifs, setNotifs] = useState<ApiNotification[]>([])
  // On a computer a report opens beside the list (Reports tab), on a phone over it
  const wide = useWide()

  const load = useCallback(async (fresh = false) => {
    try {
      const [h, feed] = await Promise.all([clientApi.home(), loadNotificationFeed(fresh).catch(() => null)])
      setHome(h)
      setError('')
      if (feed) { setNotifs(feed.data); setAppBadge(feed.data.filter((n) => !n.read).length) }
    } catch (e) {
      setError((e as Error).message || 'Could not load your reports')
    }
  }, [])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- set after the request comes back
  useEffect(() => { void load() }, [load])
  // Shown again (back to the tab or the app): ask again, instead of a timer
  useEffect(() => {
    const onShow = () => { if (document.visibilityState === 'visible') void load(true) }
    document.addEventListener('visibilitychange', onShow)
    return () => document.removeEventListener('visibilitychange', onShow)
  }, [load])

  const project = useMemo(() => {
    const list = home?.projects ?? []
    return list.find((p) => p.id === projectId) ?? list[0] ?? null
  }, [home, projectId])

  const clearOpen = useCallback(() => { setReport(null); setWeekly(null); setVisit(null); setSched(null); setMonthly(null); setPour(null) }, [])
  const opened = useCallback(async <T extends { project_id: number }>(get: () => Promise<T>, set: (r: T) => void, missing: string, k: Kind) => {
    setOpening(true)
    try {
      const r = await get()
      clearOpen()
      set(r)
      setProjectId(r.project_id)
      // One step of Back closes the report, however many were opened beside the list
      if (window.history.state?.clientReport) window.history.replaceState({ clientReport: true }, '')
      else window.history.pushState({ clientReport: true }, '')
      if (wide) { setKind(k); setTab('reports') }
      window.scrollTo(0, 0)
    } catch (e) {
      window.alert((e as Error).message || missing)
    } finally {
      setOpening(false)
    }
  }, [clearOpen, wide])
  const openReport = useCallback((id: number) => opened(() => clientApi.get(id), setReport, 'This report is not available.', 'daily'), [opened])
  const openWeekly = useCallback((id: number) => opened(() => clientWprApi.get(id), setWeekly, 'This report is not available.', 'weekly'), [opened])
  const openSchedule = useCallback((id: number) => opened(() => clientScheduleApi.get(id), setSched, 'This schedule is not available.', 'schedule'), [opened])
  const openVisit = useCallback((id: number) => opened(() => clientVisitApi.get(id), setVisit, 'This report is not available.', 'visits'), [opened])
  const openMonthly = useCallback((id: number) => opened(() => clientMprApi.get(id), setMonthly, 'This report is not available.', 'monthly'), [opened])
  const openPour = useCallback((id: number) => opened(() => clientPourApi.get(id), setPour, 'This pour card is not available.', 'pours'), [opened])
  // Back (the phone's key or the browser's) closes the report
  useEffect(() => {
    window.addEventListener('popstate', clearOpen)
    return () => window.removeEventListener('popstate', clearOpen)
  }, [clearOpen])
  const closeReport = () => { if (window.history.state?.clientReport) window.history.back(); else clearOpen() }

  const openNotice = useCallback(async (n: ApiNotification) => {
    if (!n.read) {
      setNotifs((list) => list.map((x) => (x.id === n.id ? { ...x, read: true } : x)))
      void api.markNotificationRead(n.id).catch(() => undefined)
    }
    const id = Number(n.data?.report_id)
    const week = Number(n.data?.weekly_id)
    const sv = Number(n.data?.visit_id)
    const su = Number(n.data?.schedule_id)
    const mo = Number(n.data?.monthly_id)
    const pc = Number(n.data?.pour_id)
    if (mo) await openMonthly(mo)
    else if (pc) await openPour(pc)
    else if (su) await openSchedule(su)
    else if (sv) await openVisit(sv)
    else if (week) await openWeekly(week)
    else if (id) await openReport(id)
  }, [openReport, openWeekly, openVisit, openSchedule, openMonthly, openPour])

  // Opened from a phone notice (?nid=…), or a notice tapped while the portal is open
  useEffect(() => {
    const openFrom = async (href?: string) => {
      const link = readDeepLink(href)
      if (!link.notificationId) return
      clearDeepLink()
      const feed = await loadNotificationFeed(true).catch(() => null)
      const n = feed?.data.find((x) => x.id === link.notificationId)
      if (n) await openNotice(n)
    }
    void openFrom()
    return onServiceWorkerMessage((msg) => { if (msg.type === 'open-url' && msg.url) void openFrom(msg.url) })
  }, [openNotice])

  const unread = notifs.filter((n) => !n.read).length
  const markAll = async () => {
    setNotifs((list) => list.map((n) => ({ ...n, read: true })))
    setAppBadge(0)
    await api.markAllNotificationsRead().catch(() => undefined)
  }
  const go = (t: Tab) => { setTab(t); window.scrollTo(0, 0) }
  const showList = (k: Kind) => { setKind(k); go('reports') }

  const open = monthly ? <MonthlyView report={monthly} onBack={closeReport} />
    : pour ? <PourView report={pour} onBack={closeReport} />
    : sched ? <ScheduleView report={sched} onBack={closeReport} />
    : visit ? <VisitView report={visit} onBack={closeReport} />
      : weekly ? <WeeklyView report={weekly} onBack={closeReport} />
        : report ? <ReportView report={report} onBack={closeReport} onChange={setReport} /> : null
  // Over the page (a phone): no tabs, Download PDF at the foot
  const detail = Boolean(open) && !wide
  const openId = kind === 'daily' ? report?.id : kind === 'weekly' ? weekly?.id : kind === 'visits' ? visit?.id : kind === 'monthly' ? monthly?.id : kind === 'pours' ? pour?.id : sched?.id
  const TABS: Array<[Tab, string, ReactNode]> = [
    ['home', 'Home', <Home key="h" size={21} />],
    ['reports', 'Reports', <ClipboardList key="r" size={21} />],
    ['photos', 'Photos', <Images key="p" size={21} />],
    ['alerts', 'Alerts', <Bell key="a" size={21} />],
  ]

  let body: ReactNode
  if (detail) body = open
  else if (!home) {
    body = <div className="cp-card">{error ? <p style={{ color: '#b91c1c', margin: 0 }}>{error} <button type="button" className="cp-btn" onClick={() => void load(true)}>Retry</button></p> : <LoadingScreen inline />}</div>
  } else if (tab === 'alerts') {
    body = <AlertsTab notifs={notifs} unread={unread} onOpen={(n) => void openNotice(n)} onMarkAll={() => void markAll()} />
  } else if (!project) {
    body = (
      <div className="cp-card">
        <h2>No projects yet</h2>
        <p className="cp-muted" style={{ margin: 0 }}>Your projects will show here once Namotech links them to your login. For help, call +91 9549519222 or write to info@namotech.in.</p>
      </div>
    )
  } else {
    const chips = home.projects.length > 1 ? (
      <div className="cp-chips" role="tablist" aria-label="Your projects">
        {home.projects.map((p) => (
          <button key={p.id} type="button" className="cp-pchip" aria-pressed={project.id === p.id} onClick={() => { if (p.id !== project.id) { setProjectId(p.id); if (open) closeReport() } }}>{p.short_name}{p.is_active ? '' : ' (closed)'}</button>
        ))}
      </div>
    ) : null
    body = (
      <>
        {chips}
        {tab === 'home' ? <HomeTab project={project} opening={opening} onDaily={openReport} onWeekly={openWeekly} onVisit={openVisit} onSchedule={openSchedule} onMonthly={openMonthly} onList={showList} />
          : tab === 'reports' ? (() => {
            const list = <ReportsTab project={project} kind={kind} onKind={setKind} opening={opening} activeId={wide ? openId : undefined} onDaily={openReport} onWeekly={openWeekly} onVisit={openVisit} onSchedule={openSchedule} onMonthly={openMonthly} onPour={openPour} />
            return wide && kind !== 'materials' ? (
              <div className="cp-split">
                <div className="l">{list}</div>
                <div className="r">{open ?? (
                  <div className="cp-card cp-pick"><FileText size={30} /><b>Pick a report</b><span className="cp-muted">It opens here, beside the list.</span></div>
                )}</div>
              </div>
            ) : list
          })()
            : <PhotosTab project={project} />}
      </>
    )
  }

  return (
    <div className="cp">
      <style>{CSS}</style>
      <div className="cp-bar">
        <img src={`${import.meta.env.BASE_URL}namotech-logo.png`} alt="Namotech Consultancy" />
        <div className="ttl"><h1>{user?.name || home?.name || 'Client'}{project ? <small>{project.short_name}</small> : null}</h1></div>
        <ProfileMenu name={home?.name || user?.name || 'Client'} onLogout={() => void logout()} />
      </div>
      {detail ? null : (
        <nav className="cp-tabs" aria-label="Sections">
          {TABS.map(([k, label, icon]) => (
            <button key={k} type="button" className="cp-tab" aria-current={tab === k ? 'page' : undefined} onClick={() => go(k)}>
              {icon}{label}{k === 'alerts' && unread ? <span className="dot">{unread > 99 ? '99+' : unread}</span> : null}
            </button>
          ))}
        </nav>
      )}
      <main className={`cp-main${detail ? ' detail' : ''}`}>{body}</main>
      {detail ? null : (
        <nav className="cp-nav" aria-label="Sections">
          {TABS.map(([k, label, icon]) => (
            <button key={k} type="button" aria-current={tab === k ? 'page' : undefined} onClick={() => go(k)}>
              <span className="ic">{icon}{k === 'alerts' && unread ? <span className="dot">{unread > 99 ? '99+' : unread}</span> : null}</span><span>{label}</span>
            </button>
          ))}
        </nav>
      )}
    </div>
  )
}

/** Planned / actual as two bars */
function Meter({ planned, actual }: { planned: number | null | undefined; actual: number | null | undefined }) {
  const w = (v: number | null | undefined) => `${Math.max(0, Math.min(100, Number(v) || 0))}%`
  return (
    <div className="cp-meter">
      <div><span>Planned</span><i><em style={{ width: w(planned) }} /></i><b>{pct(planned ?? null) || '-'}</b></div>
      <div className="act"><span>Actual</span><i><em style={{ width: w(actual) }} /></i><b>{pct(actual ?? null) || '-'}</b></div>
    </div>
  )
}

function HomeTab({ project, opening, onDaily, onWeekly, onVisit, onSchedule, onMonthly, onList }: {
  project: ClientProject; opening: boolean; onDaily: (id: number) => void; onWeekly: (id: number) => void; onVisit: (id: number) => void; onSchedule: (id: number) => void
  onMonthly: (id: number) => void; onList: (k: Kind) => void
}) {
  const m = project.monthly?.[0]
  const day = project.start_date ? dayNo(project.start_date, todayIso()) : null
  const s = project.schedules?.[0]
  const w = project.weekly?.[0]
  const v = project.visits?.[0]
  const r = project.reports[0]
  return (
    <div className="cp-home">
      <div>
      <div className="cp-card cp-hero">
        <p className="cp-muted" style={{ margin: '0 0 2px', display: 'flex', alignItems: 'center', gap: 6 }}><Building2 size={15} /> {project.client_name || 'Project'}</p>
        <h2>{project.short_name}</h2>
        {project.project ? <p className="cp-muted" style={{ margin: 0 }}>{project.project}</p> : null}
        <div className="cp-facts">
          <div className="cp-fact"><b>{day && day > 0 ? day : '-'}</b><span>Day on site</span></div>
          <div className="cp-fact"><b>{project.reports.length}</b><span>Daily reports</span></div>
          <div className="cp-fact"><b>{project.weekly?.length ?? 0}</b><span>Weekly reports</span></div>
        </div>
        <p className="cp-muted" style={{ margin: '12px 0 0', fontSize: '0.8rem' }}>
          {project.start_date ? <>Started {longDate(project.start_date)}</> : null}{project.project_manager ? <>{project.start_date ? ' · ' : ''}Project Manager: {project.project_manager}</> : null}
        </p>
      </div>

      {s ? (
        <div className="cp-card">
          <h3>Progress</h3>
          <Meter planned={s.planned_pct} actual={s.actual_pct} />
          <div className="cp-rows" style={{ marginTop: 12 }}>
            <Row iso={s.data_date} disabled={opening} onClick={() => onSchedule(s.id)} title="Project schedule" sub={<>{s.report_no} · As on {longDate(s.data_date)}</>} />
          </div>
        </div>
      ) : null}
      </div>

      <div>
      <div className="cp-card flush">
      <h3>Latest reports</h3>
      {r || w || v || m ? (
        <div className="cp-rows bare">
          {r ? <Row iso={r.report_date} disabled={opening} onClick={() => onDaily(r.id)} title="Daily report" sub={<>{r.report_no} · {partsOf(r.report_date)?.wd ?? dmy(r.report_date)}</>}
            chip={r.comments_count ? <><MessageSquare size={13} /> {r.comments_count}</> : null} /> : null}
          {w ? <Row iso={w.week_start} disabled={opening} onClick={() => onWeekly(w.id)} title="Weekly report" sub={<>{w.report_no} · {weekSpan(w.week_start, w.week_end)}</>} /> : null}
          {m ? <Row iso={m.period_start} disabled={opening} onClick={() => onMonthly(m.id)} title="Monthly report" sub={<>{m.report_no} · Month {m.month_no} · {weekSpan(m.period_start, m.period_end)}</>} /> : null}
          {v ? <Row iso={v.visit_date} disabled={opening} onClick={() => onVisit(v.id)} title="Site visit report" sub={<>{v.report_no} · {longDate(v.visit_date)}</>} /> : null}
        </div>
      ) : <p className="cp-muted" style={{ margin: 0, padding: '0 18px 18px' }}>No approved daily report yet. You get a notice when one is approved.</p>}
      </div>
      <button type="button" className="cp-btn wide" onClick={() => onList('daily')}><FileText size={16} /> All reports</button>
      </div>
    </div>
  )
}

function ReportsTab({ project, kind, onKind, opening, activeId, onDaily, onWeekly, onVisit, onSchedule, onMonthly, onPour }: {
  project: ClientProject; kind: Kind; onKind: (k: Kind) => void; opening: boolean; activeId?: number
  onDaily: (id: number) => void; onWeekly: (id: number) => void; onVisit: (id: number) => void; onSchedule: (id: number) => void
  onMonthly: (id: number) => void; onPour: (id: number) => void
}) {
  const monthly = project.monthly ?? []
  const pours = project.pours ?? []
  const weekly = project.weekly ?? []
  const visits = project.visits ?? []
  const schedules = project.schedules ?? []
  const empty = (text: string) => <div className="cp-card"><p className="cp-muted" style={{ margin: 0 }}>{text}</p></div>
  const day = (iso: string) => (project.start_date ? dayNo(project.start_date, iso) : null)
  const KINDS: Array<[Kind, string, number | null]> = [['daily', 'Daily', project.reports.length], ['weekly', 'Weekly', weekly.length], ['monthly', 'Monthly', monthly.length],
    ['visits', 'Site visits', visits.length], ['pours', 'Pour cards', pours.length], ['schedule', 'Schedule', schedules.length], ['materials', 'Materials', null]]
  // Monthly and pour cards only once the project has any; Daily, Weekly, Site visits, Schedule, Materials always
  const shown = KINDS.filter(([k, , n]) => (k !== 'monthly' && k !== 'pours') || (n ?? 0) > 0 || kind === k)
  return (
    <>
      <div className="cp-seg" role="tablist" aria-label="Report type">
        {shown.map(([k, label, n]) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => onKind(k)}>{label}{n === null ? null : <i>{n}</i>}</button>)}
      </div>
      {kind === 'daily' ? (project.reports.length ? (
        <div className="cp-rows">{project.reports.map((r) => {
          const n = day(r.report_date)
          return <Row key={r.id} iso={r.report_date} active={activeId === r.id} disabled={opening} onClick={() => onDaily(r.id)} title={r.report_no || 'Daily report'}
            sub={[partsOf(r.report_date)?.wd, n && n > 0 ? `Day ${n}` : ''].filter(Boolean).join(' · ')}
            chip={r.comments_count ? <><MessageSquare size={13} /> {r.comments_count}</> : null} />
        })}</div>
      ) : empty('No approved daily reports yet. You will get a notice when one is approved.')) : null}
      {kind === 'weekly' ? (weekly.length ? (
        <div className="cp-rows">{weekly.map((w) => (
          <Row key={w.id} iso={w.week_start} active={activeId === w.id} disabled={opening} onClick={() => onWeekly(w.id)} title={w.report_no || 'Weekly report'} sub={weekSpan(w.week_start, w.week_end)} />
        ))}</div>
      ) : empty('No approved weekly reports yet.')) : null}
      {kind === 'monthly' ? (monthly.length ? (
        <div className="cp-rows">{monthly.map((m) => (
          <Row key={m.id} iso={m.period_start} active={activeId === m.id} disabled={opening} onClick={() => onMonthly(m.id)} title={m.report_no || 'Monthly report'} sub={`Month ${m.month_no} · ${weekSpan(m.period_start, m.period_end)}`} />
        ))}</div>
      ) : empty('No approved monthly reports yet.')) : null}
      {kind === 'pours' ? (pours.length ? (
        <div className="cp-rows">{pours.map((c) => (
          <Row key={c.id} iso={c.pour_date} active={activeId === c.id} disabled={opening} onClick={() => onPour(c.id)} title={c.report_no || 'Pour card'}
            sub={[c.element, c.location, c.grade].filter(Boolean).join(' · ')} chip={c.qty ? `${c.qty} cum` : null} />
        ))}</div>
      ) : empty('No concrete pour cards yet.')) : null}
      {kind === 'visits' ? (visits.length ? (
        <div className="cp-rows">{visits.map((v) => (
          <Row key={v.id} iso={v.visit_date} active={activeId === v.id} disabled={opening} onClick={() => onVisit(v.id)} title={v.report_no || 'Site visit report'} sub={`${partsOf(v.visit_date)?.wd ?? ''} · Senior Project Manager`} />
        ))}</div>
      ) : empty('No site visit reports by the Senior Project Manager yet.')) : null}
      {kind === 'schedule' ? (schedules.length ? (
        <div className="cp-rows">{schedules.map((s) => (
          <Row key={s.id} iso={s.data_date} active={activeId === s.id} disabled={opening} onClick={() => onSchedule(s.id)} title={s.report_no || 'Schedule update'} sub={`As on ${longDate(s.data_date)}`}
            chip={s.planned_pct !== null || s.actual_pct !== null ? `${pct(s.planned_pct) || '-'} / ${pct(s.actual_pct) || '-'}` : null} />
        ))}</div>
      ) : empty('No approved schedule updates yet.')) : null}
      {kind === 'materials' ? <MaterialsCard key={project.id} project={project} /> : null}
    </>
  )
}

/**
 * Materials report: materials received and work done (qty + unit), day by day, from the approved DPRs between two
 * dates, as Print / PDF. The dates start at the project's start date and the last approved DPR (today when none).
 */
function MaterialsCard({ project }: { project: ClientProject }) {
  const defaultTo = project.reports.reduce((m, r) => (r.report_date > m ? r.report_date : m), '') || todayIso()
  const [from, setFrom] = useState(project.start_date && project.start_date <= defaultTo ? project.start_date : `${defaultTo.slice(0, 8)}01`)
  const [to, setTo] = useState(defaultTo)
  const [f, setF] = useState<MaterialFilters>({ material: '', by: '', cond: '' })
  const [busy, setBusy] = useState(false)
  const run = async () => {
    if (!from || !to || from > to) { window.alert('Choose the From and To dates (From first).'); return }
    const target = window.open('', '_blank')
    target?.document.write('<!doctype html><title>Materials report</title><p style="font:15px system-ui;padding:24px;color:#475569">Preparing the report…</p>')
    setBusy(true)
    try {
      openMaterialsPrint(target, materialsHtml(project, from, to, f, await clientApi.materials(project.id, from, to)))
    } catch (e) {
      target?.close()
      window.alert((e as Error).message || 'Could not make the report')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="cp-card">
      <h2>Materials report</h2>
      <p className="cp-muted" style={{ margin: '0 0 14px' }}>Materials received and work done (qty + unit), day by day, from the approved daily reports</p>
      <div className="cp-mform">
        <label><span>From</span><DateInput value={from} max={to || undefined} ariaLabel="From" onChange={setFrom} /></label>
        <label><span>To</span><DateInput value={to} min={from || undefined} ariaLabel="To" onChange={setTo} /></label>
        <label><span>Material (part of the name)</span><input className="input" placeholder="All" value={f.material} onChange={(e) => setF({ ...f, material: e.target.value })} /></label>
        <label><span>Supplied by</span>
          <select className="input" value={f.by} onChange={(e) => setF({ ...f, by: e.target.value as MaterialFilters['by'] })}>
            <option value="">All</option><option value="client">Client</option><option value="contractor">Contractor</option>
          </select></label>
        <label><span>Condition</span>
          <select className="input" value={f.cond} onChange={(e) => setF({ ...f, cond: e.target.value as MaterialFilters['cond'] })}>
            <option value="">All</option><option value="ok">OK</option><option value="rejected">Rejected</option>
          </select></label>
      </div>
      <button type="button" className="cp-btn primary wide" style={{ marginTop: 16 }} disabled={busy} onClick={() => void run()}><FileDown size={17} /> {busy ? 'Preparing…' : 'Print / PDF'}</button>
    </div>
  )
}

/** A photo opened full screen */
function Lightbox({ shown, onClose }: { shown: { src: string; caption: string }; onClose: () => void }) {
  return (
    <div className="cp-light" role="dialog" aria-label="Photo" onClick={onClose}>
      <button type="button" className="cp-ib x" aria-label="Close" onClick={onClose}><X size={20} /></button>
      <img src={shown.src} alt={shown.caption} />
      {shown.caption ? <p>{shown.caption}</p> : null}
    </div>
  )
}

const zoomed = async (file: string, reportId: number, caption: string, set: (v: { src: string; caption: string }) => void, load = photoBlob) => {
  try { set({ src: await blobToDataUrl(await load(file, reportId)), caption }) } catch { window.alert('The photo could not be loaded.') }
}

function PhotosTab({ project }: { project: ClientProject }) {
  const [state, setState] = useState<{ id: number; photos: ClientPhoto[] | null; error: string }>({ id: 0, photos: null, error: '' })
  const [shown, setShown] = useState<{ src: string; caption: string } | null>(null)
  // 24 at a time ("Show more"): each photo is a request of its own
  const [limit, setLimit] = useState(24)
  useEffect(() => {
    let live = true
    clientApi.photos(project.id)
      .then((photos) => { if (live) setState({ id: project.id, photos, error: '' }) })
      .catch((e: Error) => { if (live) setState({ id: project.id, photos: [], error: e.message || 'Could not load the photos' }) })
    return () => { live = false }
  }, [project.id])
  const photos = state.id === project.id ? state.photos : null
  return (
    <div className="cp-card">
      <h3>Site photographs</h3>
      {state.error ? <p style={{ color: '#b91c1c', margin: 0 }}>{state.error}</p> : !photos ? <LoadingScreen inline text="Loading photos…" /> : photos.length === 0 ? (
        <p className="cp-muted" style={{ margin: 0 }}>No photos yet. They come with the approved daily reports.</p>
      ) : (
        <div className="cp-photos">
          {photos.slice(0, limit).map((p) => {
            const caption = [dmy(p.report_date), p.location, p.activity].filter(Boolean).join(' · ')
            return (
              <button key={`${p.report_id}-${p.file}`} type="button" onClick={() => void zoomed(p.file, p.report_id, caption, setShown)}>
                <Thumb file={p.file} reportId={p.report_id} alt={caption} />
                <span>{caption}</span>
              </button>
            )
          })}
        </div>
      )}
      {photos && photos.length > limit ? <div className="cp-acts" style={{ marginTop: 12 }}><button type="button" className="cp-btn" onClick={() => setLimit((n) => n + 24)}>Show more ({photos.length - limit})</button></div> : null}
      {shown ? <Lightbox shown={shown} onClose={() => setShown(null)} /> : null}
    </div>
  )
}

function AlertsTab({ notifs, unread, onOpen, onMarkAll }: { notifs: ApiNotification[]; unread: number; onOpen: (n: ApiNotification) => void; onMarkAll: () => void }) {
  return (
    <div className="cp-card" style={{ padding: 0, overflow: 'hidden' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 18px', borderBottom: '1px solid #eef1f5' }}>
        <b>Notices</b>
        {unread ? <button type="button" className="cp-btn" style={{ minHeight: 34 }} onClick={onMarkAll}>Mark all read</button> : null}
      </div>
      {notifs.length === 0 ? <p className="cp-muted" style={{ padding: 18, margin: 0 }}>No notices yet. You get one when a report is approved or the team replies.</p> : notifs.slice(0, 80).map((n) => (
        <button key={n.id} type="button" className={`cp-notif${n.read ? '' : ' unread'}`} onClick={() => onOpen(n)}>
          <b>{n.title}</b>{n.message ? <span>{n.message}</span> : null}<small>{n.time_ago || (n.created_at ? dateTimeOf(new Date(n.created_at)) : '')}</small>
        </button>
      ))}
    </div>
  )
}

/** The navy summary at the top of an open report: back, the kind, the date, the number */
function DetailHead({ kind, title, sub, onBack, children }: { kind: string; title: ReactNode; sub: ReactNode; onBack: () => void; children?: ReactNode }) {
  return (
    <div className="cp-sum">
      <div className="row">
        <button type="button" className="back" aria-label="Back" onClick={onBack}><ArrowLeft size={18} /></button>
        <span className="kick">{kind}</span>
      </div>
      <h2>{title}</h2>
      <p>{sub}</p>
      {children}
    </div>
  )
}

/** A small fact with an icon (weather, hours, safety …) */
function Tile({ icon, label, value, tone = '' }: { icon: ReactNode; label: string; value: ReactNode; tone?: string }) {
  return <div className={`cp-tile ${tone}`}><span className="ico">{icon}</span><div><span>{label}</span><b>{value}</b></div></div>
}

/** The sheet as printed, shown only when asked (it is big on a phone) */
function PrintedSheet({ title, html }: { title: string; html: () => Promise<string> | string }) {
  const [open, setOpen] = useState(false)
  const [doc, setDoc] = useState('')
  useEffect(() => {
    if (!open || doc) return
    let live = true
    void Promise.resolve(html()).then((h) => { if (live) setDoc(h.replace('</style>', '.toolbar{display:none!important}</style>')) })
    return () => { live = false }
  }, [open, doc, html])
  return (
    <details className="cp-card cp-sheet" onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary><FileText size={16} /> The printed report <span className="cp-muted" style={{ fontWeight: 400 }}>(tap to show)</span></summary>
      {open ? (doc ? <ScaledPreview title={title} html={doc} height={640} /> : <LoadingScreen inline text="Preparing the report…" />) : null}
    </details>
  )
}

/** Download PDF, fixed at the foot of an open report */
function ActionBar({ onPdf, extra }: { onPdf: () => void; extra?: ReactNode }) {
  return (
    <div className="cp-actbar">
      {extra}
      <button type="button" className="cp-btn primary" onClick={onPdf}><FileDown size={17} /> Download PDF</button>
    </div>
  )
}

/** One approved project schedule update: progress, status counts, the delayed and running activities, and the PDF */
function ScheduleView({ report, onBack }: { report: ClientSched; onBack: () => void }) {
  const input = useMemo<SchedPrintInput>(() => ({ project: report.project, public_token: report.public_token, report_no: report.report_no, data_date: report.data_date, status: report.status, data: normalizeSchedule(report.data) }), [report])
  const calc = useMemo(() => calcSchedule(input.data.activities, report.data_date), [input, report.data_date])
  const all = useMemo(() => overallOf(input.data.activities, calc), [input, calc])
  const rows = input.data.activities.map((a, i) => ({ a, c: calc[i] })).filter(({ a }) => !a.group)
  const delayed = rows.filter(({ c }) => c.status === 'Delayed')
  const running = rows.filter(({ c }) => c.status === 'In progress')
  const html = useCallback(() => scheduleHtml(input), [input])
  const line = ({ a, c }: (typeof rows)[number]) => (
    <li key={a.id}>
      <div className="top"><b>{a.id} · {a.name}</b>{c.actual !== null ? <span className="cp-pill">{pct(c.actual)}</span> : null}</div>
      <span>{[c.finish ? `Finish ${dmy(c.finish)}` : '', c.finishDelay ? `${c.finishDelay} day${c.finishDelay === 1 ? '' : 's'} late` : '', a.responsible].filter(Boolean).join(' · ')}</span>
    </li>
  )
  return (
    <>
      <DetailHead onBack={onBack} kind="Project schedule" title={<>As on {longDate(report.data_date)}</>} sub={report.report_no} />
      <div className="cp-card">
        <h3>Overall progress</h3>
        <Meter planned={report.planned_pct ?? all.planned} actual={report.actual_pct ?? all.actual} />
        <div className="cp-acts" style={{ marginTop: 12 }}>
          {STATUSES.filter((st) => all.counts[st]).map((st) => <span key={st} className={`cp-pill ${SCHED_TONE[st] ?? ''}`}>{st}: {all.counts[st]}</span>)}
        </div>
      </div>
      {delayed.length ? <div className="cp-card"><h3>Delayed ({delayed.length})</h3><ul className="cp-lines">{delayed.map(line)}</ul></div> : null}
      {running.length ? <div className="cp-card"><h3>In progress ({running.length})</h3><ul className="cp-lines">{running.map(line)}</ul></div> : null}
      {input.data.notes.filter(Boolean).length ? <div className="cp-card"><h3>Notes</h3><ul className="cp-lines">{input.data.notes.filter(Boolean).map((n, i) => <li key={i}><span>{n}</span></li>)}</ul></div> : null}
      <PrintedSheet title={`Schedule ${report.report_no}`} html={html} />
      <ActionBar onPdf={() => openSchedulePrint(input, window.open('', '_blank'))} />
    </>
  )
}

/** One approved Weekly Progress Report: progress, highlights, issues, the coming weeks, photos and the PDF */
function WeeklyView({ report, onBack }: { report: ClientWpr; onBack: () => void }) {
  const input = useMemo(() => wprPrintInput(report.project, report, normalizeWpr(report.data, report.project)), [report])
  const d = input.data
  const html = useCallback(async () => wprHtml(input, await wprPhotos(input.data)), [input])
  const [shown, setShown] = useState<{ src: string; caption: string } | null>(null)
  const overall = OVERALL[d.overall]
  const list = (title: string, items: string[]) => (items.filter((x) => x.trim()).length ? (
    <div className="cp-card"><h3>{title}</h3><ul className="cp-lines">{items.filter((x) => x.trim()).map((x, i) => <li key={i}><span style={{ color: '#0f172a', fontSize: '.9rem' }}>{x}</span></li>)}</ul></div>
  ) : null)
  const work = d.work.filter((w) => w.package || w.done)
  const issues = d.issues.filter((x) => x.issue.trim())
  const look = d.look.filter((x) => x.activity.trim())
  const photos = d.photos.filter((p) => p.file && p.report_id)
  return (
    <>
      <DetailHead onBack={onBack} kind="Weekly report" title={weekSpan(report.week_start, report.week_end)}
        sub={<>{report.report_no}{report.week_no ? ` · Week ${report.week_no}` : ''}</>} />
      <div className="cp-card">
        <div className="cp-ch">
          <h3>Progress</h3>{overall ? <span className={`cp-pill ${overall[1]}`}>{overall[0]}</span> : null}
        </div>
        <Meter planned={d.planned_pct ? num(d.planned_pct) : null} actual={d.actual_pct ? num(d.actual_pct) : null} />
        <div className="cp-kv" style={{ marginTop: 12 }}>
          {d.week_planned_pct || d.week_actual_pct ? <div><span>This week</span><b>{d.week_actual_pct || '-'}% of {d.week_planned_pct || '-'}%</b></div> : null}
          {d.days_worked ? <div><span>Days worked</span><b>{d.days_worked}</b></div> : null}
          {d.days_lost ? <div><span>Days lost</span><b>{d.days_lost}{d.lost_reason ? ` · ${d.lost_reason}` : ''}</b></div> : null}
          {d.incidents ? <div><span>Incidents</span><b>{d.incidents}</b></div> : null}
        </div>
      </div>
      {list('Achievements', d.achievements)}
      {list('Concerns', d.concerns)}
      {list('Decisions needed', d.decisions)}
      {work.length ? (
        <div className="cp-card"><h3>Work this week</h3><ul className="cp-lines">{work.map((w, i) => (
          <li key={i}><div className="top"><b>{w.package || 'Work'}</b>{w.actual ? <span className="cp-pill">{w.actual}%</span> : null}</div>
            <span>{[w.done, w.qty ? `${w.qty} ${w.unit}` : ''].filter(Boolean).join(' · ')}</span></li>
        ))}</ul></div>
      ) : null}
      {issues.length ? (
        <div className="cp-card"><h3>Issues</h3><ul className="cp-lines">{issues.map((x, i) => (
          <li key={i}><div className="top"><b>{x.issue}</b>{x.status ? <span className={`cp-pill ${x.status === 'closed' ? 'ok' : 'warn'}`}>{x.status === 'closed' ? 'Closed' : 'Open'}</span> : null}</div>
            <span>{[x.pending_with ? `With ${x.pending_with}` : '', x.needed_by ? `Needed by ${dmy(x.needed_by)}` : ''].filter(Boolean).join(' · ')}</span></li>
        ))}</ul></div>
      ) : null}
      {look.length ? (
        <div className="cp-card"><h3>Coming weeks</h3><ul className="cp-lines">{look.map((x, i) => (
          <li key={i}><b>{x.activity}</b><span>{[x.package, x.target ? `Target ${dmy(x.target)}` : ''].filter(Boolean).join(' · ')}</span></li>
        ))}</ul></div>
      ) : null}
      {photos.length ? (
        <div className="cp-card"><h3>Photos</h3><div className="cp-photos">{photos.map((p) => {
          const caption = [dmy(p.date), p.location, p.activity].filter(Boolean).join(' · ')
          return <button key={`${p.report_id}-${p.file}`} type="button" onClick={() => void zoomed(p.file, p.report_id as number, caption, setShown)}><Thumb file={p.file} reportId={p.report_id as number} alt={caption} /><span>{caption}</span></button>
        })}</div></div>
      ) : null}
      <PrintedSheet title={`${report.report_no} ${dmy(report.week_start)}`} html={html} />
      <ActionBar onPdf={() => void openWprPrint(input, window.open('', '_blank'))} />
      {shown ? <Lightbox shown={shown} onClose={() => setShown(null)} /> : null}
    </>
  )
}

/** One Senior PM Site Visit Report: assessment, summary, findings, issues, photos and the PDF */
function VisitView({ report, onBack }: { report: ClientVisit; onBack: () => void }) {
  const input = useMemo(() => visitPrintInput(report.project, report, normalizeVisit(report.data, report.project)), [report])
  const d = input.data
  const html = useCallback(async () => visitHtml(input, await visitPhotos(input)), [input])
  const [shown, setShown] = useState<{ src: string; caption: string } | null>(null)
  const overall = VISIT_OVERALL[d.overall]
  const points = (title: string, items: string[]) => {
    const kept = items.filter((x) => x.trim())
    return kept.length ? <div className="cp-card"><h3>{title}</h3><ul className="cp-lines">{kept.map((x, i) => <li key={i}><span style={{ color: '#0f172a', fontSize: '.9rem' }}>{x}</span></li>)}</ul></div> : null
  }
  const lines = (title: string, items: Array<{ head: string; pill?: [string, string]; sub: string[] }>) => (items.length ? (
    <div className="cp-card"><h3>{title}</h3><ul className="cp-lines">{items.map((x, i) => (
      <li key={i}><div className="top"><b>{x.head}</b>{x.pill ? <span className={`cp-pill ${x.pill[1]}`}>{x.pill[0]}</span> : null}</div><span>{x.sub.filter(Boolean).join(' · ')}</span></li>
    ))}</ul></div>
  ) : null)
  const RISK: Record<string, [string, string]> = { H: ['High', 'bad'], M: ['Medium', 'warn'], L: ['Low', 'grey'] }
  const photos = d.photos.filter((p) => p.file)
  return (
    <>
      <DetailHead onBack={onBack} kind="Site visit report" title={longDate(report.visit_date)}
        sub={<>{report.report_no}{d.senior_pm ? ` · ${d.senior_pm}, Senior Project Manager` : ''}</>} />
      <div className="cp-card">
        <div className="cp-ch">
          <h3>Overall assessment</h3>{overall ? <span className={`cp-pill ${overall[1]}`}>{overall[0]}</span> : null}
        </div>
        <Meter planned={d.planned_pct ? num(d.planned_pct) : null} actual={d.actual_pct ? num(d.actual_pct) : null} />
      </div>
      {points('Key observations', d.observations)}
      {points('Main risks', d.risks)}
      {points('Decisions needed from you', d.decisions)}
      {lines('Progress', d.progress.filter((x) => x.observed.trim() || x.as_per || x.comments.trim()).map((x) => ({
        head: x.package || 'Work', pill: x.as_per === 'yes' ? ['On schedule', 'ok'] : x.as_per === 'no' ? ['Not on schedule', 'bad'] : undefined, sub: [x.area, x.observed, x.comments],
      })))}
      {lines('Quality', d.quality.filter((x) => x.observation.trim()).map((x) => ({
        head: x.observation, pill: x.severity ? (x.severity === 'major' ? ['Major', 'bad'] : ['Minor', 'warn']) : undefined, sub: [x.location, x.action, x.by ? `By ${x.by}` : '', x.target ? `Target ${dmy(x.target)}` : ''],
      })))}
      {lines('Safety', d.safety.filter((x) => x.observation.trim()).map((x) => ({ head: x.observation, pill: RISK[x.risk], sub: [x.location, x.action, x.by ? `By ${x.by}` : ''] })))}
      {lines('Pending issues', d.issues.filter((x) => x.issue.trim()).map((x) => ({
        head: x.issue, sub: [x.pending_with ? `With ${x.pending_with}` : '', x.recommendation, x.needed_by ? `Needed by ${dmy(x.needed_by)}` : ''],
      })))}
      {photos.length ? (
        <div className="cp-card"><h3>Photos</h3><div className="cp-photos">{photos.map((p) => {
          const caption = [p.obs ? `Obs. ${p.obs}` : '', p.location].filter(Boolean).join(' · ')
          return <button key={p.file} type="button" onClick={() => void zoomed(p.file, report.id, caption, setShown, visitPhotoBlob)}><Thumb file={p.file} reportId={report.id} alt={caption} load={visitPhotoBlob} /><span>{caption}</span></button>
        })}</div></div>
      ) : null}
      <PrintedSheet title={`${report.report_no} ${dmy(report.visit_date)}`} html={html} />
      <ActionBar onPdf={() => void openVisitPrint(input, window.open('', '_blank'))} />
      {shown ? <Lightbox shown={shown} onClose={() => setShown(null)} /> : null}
    </>
  )
}

/** One approved Monthly Progress Report: progress, highlights, packages, quality, safety, next month and the PDF */
function MonthlyView({ report, onBack }: { report: ClientMpr; onBack: () => void }) {
  const input = useMemo(() => mprPrintInput(report.project, report, normalizeMpr(report.data, report.project)), [report])
  const d = input.data
  const html = useCallback(() => mprHtml(input), [input])
  const overall = OVERALL[d.overall]
  const list = (title: string, items: string[]) => (items.filter((x) => x.trim()).length ? (
    <div className="cp-card"><h3>{title}</h3><ul className="cp-lines">{items.filter((x) => x.trim()).map((x, i) => <li key={i}><span style={{ color: '#0f172a', fontSize: '.9rem' }}>{x}</span></li>)}</ul></div>
  ) : null)
  const packages = d.packages.filter((x) => x.package.trim())
  const plan = d.plan.filter((x) => x.activity.trim())
  const q = d.quality
  const s = d.safety
  const pair = (m: string, t: string) => `${m || '0'} / ${t || '0'}`
  return (
    <>
      <DetailHead onBack={onBack} kind="Monthly report" title={weekSpan(report.period_start, report.period_end)} sub={<>{report.report_no} · Month {report.month_no}</>} />
      <div className="cp-card">
        <div className="cp-ch"><h3>Progress</h3>{overall ? <span className={`cp-pill ${overall[1]}`}>{overall[0]}</span> : null}</div>
        <Meter planned={d.planned_pct ? num(d.planned_pct) : null} actual={d.actual_pct ? num(d.actual_pct) : null} />
      </div>
      {list('Achieved this month', d.achieved)}
      {list('Key concerns', d.concerns)}
      {list('Decisions needed from you', d.decisions)}
      {packages.length ? (
        <div className="cp-card"><h3>Work packages</h3><ul className="cp-lines">{packages.map((x, i) => (
          <li key={i}><div className="top"><b>{x.package}</b>{x.status ? <span className={`cp-pill ${x.status === 'delayed' ? 'bad' : 'ok'}`}>{x.status === 'delayed' ? 'Delayed' : 'On time'}</span> : null}</div>
            <span>{[x.planned ? `Planned ${x.planned}%` : '', x.actual ? `Actual ${x.actual}%` : '', x.remarks].filter(Boolean).join(' · ')}</span></li>
        ))}</ul></div>
      ) : null}
      <div className="cp-card">
        <h3>Quality &amp; safety <span className="cp-muted" style={{ fontWeight: 400, fontSize: '.8rem' }}>(this month / to date)</span></h3>
        <div className="cp-kv">
          <div><span>Concrete poured (cum)</span><b>{pair(q.poured_m, q.poured_t)}</b></div>
          <div><span>Cube tests</span><b>{pair(q.cubes_m, q.cubes_t)}</b></div>
          <div><span>NCRs raised</span><b>{pair(q.ncr_m, q.ncr_t)}</b></div>
          <div><span>Accidents</span><b>{pair(s.acc_m, s.acc_t)}</b></div>
          <div><span>Near misses</span><b>{pair(s.near_m, s.near_t)}</b></div>
          <div><span>Unsafe acts noted</span><b>{pair(s.unsafe_m, s.unsafe_t)}</b></div>
        </div>
      </div>
      {plan.length ? (
        <div className="cp-card"><h3>Next month</h3><ul className="cp-lines">{plan.map((x, i) => (
          <li key={i}><b>{x.activity}</b><span>{[x.by ? `By ${x.by}` : '', x.target ? `Target ${dmy(x.target)}` : ''].filter(Boolean).join(' · ')}</span></li>
        ))}</ul></div>
      ) : null}
      <PrintedSheet title={`${report.report_no} Month ${report.month_no}`} html={html} />
      <ActionBar onPdf={() => openMprPrint(input, window.open('', '_blank'))} />
    </>
  )
}

/** One concrete pour card: what was poured, the pre-pour checks, the cube results and the PDF */
function PourView({ report, onBack }: { report: ClientPour; onBack: () => void }) {
  const input = useMemo(() => pourPrintInput(report.project, report, normalizePour(report.data, report.project)), [report])
  const d = input.data
  const html = useCallback(() => pourHtml(input), [input])
  const st = POUR_STATUS[report.status]
  const qty = pouredTotal(d)
  const cubes = d.cubes.filter((c) => c.id.trim() || c.d7.trim() || c.d28.trim() || c.result)
  const no = CHECKS.filter(([k]) => d.checks[k] === 'N')
  return (
    <>
      <DetailHead onBack={onBack} kind="Concrete pour card" title={longDate(report.pour_date)} sub={<>{report.report_no}{st ? ` · ${st.label}` : ''}</>} />
      <div className="cp-card">
        <div className="cp-kv">
          <div><span>Element</span><b>{elementOf(d) || '-'}</b></div>
          <div><span>Location / grid</span><b>{d.location || '-'}</b></div>
          <div><span>Grade</span><b>{gradeOf(d) || '-'}</b></div>
          <div><span>{qty ? 'Poured (cum)' : 'Estimated (cum)'}</span><b>{qty || d.est_qty || '-'}</b></div>
          {d.pour_start || d.pour_end ? <div><span>Pour time</span><b>{[hm12(d.pour_start), hm12(d.pour_end)].filter(Boolean).join(' – ')}</b></div> : null}
          {d.contractor ? <div><span>Contractor</span><b>{d.contractor}</b></div> : null}
        </div>
      </div>
      <div className="cp-card">
        <h3>Pre-pour checks</h3>
        <p className="cp-muted" style={{ margin: 0 }}>{no.length ? `Not ready: ${no.map(([, l]) => l).join('; ')}.` : 'All pre-pour checks passed.'}</p>
      </div>
      {cubes.length ? (
        <div className="cp-card"><h3>Cube tests (N/mm²)</h3><ul className="cp-lines">{cubes.map((c, i) => (
          <li key={i}><div className="top"><b>{c.id || `Set ${i + 1}`}</b>{c.result ? <span className={`cp-pill ${c.result === 'pass' ? 'ok' : 'bad'}`}>{c.result === 'pass' ? 'Pass' : 'Fail'}</span> : null}</div>
            <span>{[c.d7 ? `7 days ${c.d7}` : '7 days awaited', c.d28 ? `28 days ${c.d28}` : '28 days awaited'].join(' · ')}</span></li>
        ))}</ul></div>
      ) : null}
      <PrintedSheet title={`${report.report_no} ${dmy(report.pour_date)}`} html={html} />
      <ActionBar onPdf={() => openPourPrint(input, window.open('', '_blank'))} />
    </>
  )
}

/** One approved DPR as cards (weather, team, work, manpower, materials, photos), comments, the printed sheet and the PDF */
function ReportView({ report, onBack, onChange }: { report: ClientReport; onBack: () => void; onChange: (r: ClientReport) => void }) {
  const input = useMemo(() => printInput(report), [report])
  const d = input.data
  const html = useCallback(async () => pmcReportHtml(input, await pmcPhotos(input.data, report.id)), [input, report.id])
  const [shown, setShown] = useState<{ src: string; caption: string } | null>(null)
  const photos = d.photos.filter((p) => p.file)
  const team = d.team.filter((t) => t.name.trim())
  const work = d.work.filter((w) => w.activity || w.package || w.qty)
  const man = d.manpower.map((m) => ({ cat: m.cat, n: sum(m.n) })).filter((m) => m.n > 0)
  const machines = d.machinery_on ? d.machinery.filter((m) => num(m.nos) > 0 || num(m.hours) > 0) : []
  const materials = d.materials.filter((m) => m.material.trim())
  const remarks = d.weather_remarks.split('\n').filter((x) => x.trim())
  const weather = d.weather.join(', ')
  const wet = /rain|storm|drizzle|shower/i.test(weather)

  return (
    <>
      <DetailHead onBack={onBack} kind="Daily report" title={<>{partsOf(report.report_date)?.wd ? `${partsOf(report.report_date)?.wd}, ` : ''}{longDate(report.report_date)}</>}
        sub={<>{report.report_no}{report.day_no ? ` · Day ${report.day_no}` : ''}</>} />

      <div className="cp-card">
        <h3>The day on site</h3>
        <div className="cp-tiles">
          {d.weather.length ? <Tile tone={wet ? 'b' : 's'} icon={wet ? <CloudRain size={18} /> : /cloud|overcast/i.test(weather) ? <Cloud size={18} /> : <Sun size={18} />} label="Weather" value={weather} /> : null}
          {d.temp_min || d.temp_max ? <Tile icon={<Thermometer size={18} />} label="Temperature" value={<>{d.temp_min || '-'}° – {d.temp_max || '-'}°C</>} /> : null}
          {d.work_start || d.work_end ? <Tile icon={<Clock size={18} />} label="Work hours" value={<>{hm12(d.work_start) || '-'} – {hm12(d.work_end) || '-'}</>} /> : null}
          {d.contractor ? <Tile icon={<HardHat size={18} />} label="Contractor" value={d.contractor} /> : null}
          {d.safety ? <Tile tone="g" icon={<ShieldCheck size={18} />} label="Safety" value={d.safety} /> : null}
          {d.incident ? <Tile tone={/^\s*(nil|no|none)\b/i.test(d.incident) ? 'g' : 'a'} icon={<TriangleAlert size={18} />} label="Incidents" value={d.incident} /> : null}
        </div>
        {remarks.length ? <ul className="cp-lines" style={{ marginTop: 12 }}>{remarks.map((x, i) => <li key={i}><span style={{ color: '#0f172a' }}>{x}</span></li>)}</ul> : null}
      </div>

      {work.length ? (
        <div className="cp-card">
          <h3>Work done ({work.length})</h3>
          <ul className="cp-lines">
            {work.map((w, i) => (
              <li key={i}>
                <div className="top"><b>{w.activity || w.package}</b>{w.status ? <span className={`cp-pill ${w.status === 'delayed' ? 'bad' : 'ok'}`}>{w.status === 'delayed' ? 'Delayed' : 'On time'}</span> : null}</div>
                <span>{[w.activity ? w.package : '', w.location, w.qty ? `${w.qty} ${w.unit}${w.spec ? ` ${w.spec}` : ''}` : ''].filter(Boolean).join(' · ')}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {man.length || machines.length ? (
        <div className="cp-card">
          <h3>Manpower & machinery</h3>
          <div className="cp-kv">
            {man.length ? <div className="tot"><span>Manpower</span><b>{man.reduce((s, m) => s + m.n, 0)} on site</b></div> : null}
            {man.map((m) => <div key={m.cat}><span>{m.cat}</span><b>{m.n}</b></div>)}
            {machines.map((m, i) => <div key={`m${i}`}><span>{m.name}</span><b>{m.nos || '-'} nos{m.hours ? ` · ${m.hours} h` : ''}</b></div>)}
          </div>
        </div>
      ) : null}

      {materials.length ? (
        <div className="cp-card">
          <h3>Materials received</h3>
          <ul className="cp-lines">
            {materials.map((m, i) => (
              <li key={i}>
                <div className="top"><b>{m.material}</b>{m.cond ? <span className={`cp-pill ${m.cond === 'rejected' ? 'bad' : 'ok'}`}>{m.cond === 'rejected' ? 'Rejected' : 'OK'}</span> : null}</div>
                <span>{[m.qty ? `${m.qty} ${m.unit}${m.spec ? ` ${m.spec}` : ''}` : '', m.by ? `By ${m.by}` : '', m.challan ? `Challan ${m.challan}` : ''].filter(Boolean).join(' · ')}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {team.length ? (
        <div className="cp-card">
          <h3>PMC team</h3>
          <ul className="cp-lines">
            {team.map((t, i) => (
              <li key={i}><div className="top"><b>{t.name}</b>{t.status ? <span className={`cp-pill ${t.status === 'present' || t.status === 'visited' ? 'ok' : 'grey'}`}>{TEAM_STATUS[t.status] ?? t.status}</span> : null}</div><span>{t.position}</span></li>
            ))}
          </ul>
        </div>
      ) : null}

      {photos.length ? (
        <div className="cp-card" id="cp-photos">
          <h3>Site photographs ({photos.length})</h3>
          <div className="cp-photos">
            {photos.map((p, i) => {
              const caption = [`Photo ${d.photos.indexOf(p) + 1}`, p.location, p.activity].filter(Boolean).join(' · ')
              return (
                <button key={p.file} type="button" onClick={() => void zoomed(p.file, report.id, caption, setShown)}>
                  <Thumb file={p.file} reportId={report.id} alt={caption} />
                  <span>{caption || `Photo ${i + 1}`}</span>
                </button>
              )
            })}
          </div>
        </div>
      ) : null}

      <PrintedSheet title={`${report.report_no} ${dmy(report.report_date)}`} html={html} />

      <div id="cp-comments">
        <PmcComments clientView comments={report.comments ?? []}
          onSend={async (body) => { onChange(await clientApi.comment(report.id, body)) }} />
      </div>

      <ActionBar onPdf={() => void openPmcPrint(input, report.id, window.open('', '_blank'))} />

      {shown ? <Lightbox shown={shown} onClose={() => setShown(null)} /> : null}
    </>
  )
}

/** A photo, asked for only once it scrolls into view (each photo is a request: the server allows few at once) */
function Thumb({ file, reportId, alt, load = photoBlob }: { file: string; reportId: number; alt: string; load?: typeof photoBlob }) {
  const [src, setSrc] = useState('')
  // Old browsers without IntersectionObserver: at once
  const [near, setNear] = useState(() => typeof window !== 'undefined' && !('IntersectionObserver' in window))
  const box = useRef<HTMLImageElement>(null)
  useEffect(() => {
    const el = box.current
    if (!el || near) return
    const seen = new IntersectionObserver((list) => { if (list.some((e) => e.isIntersecting)) { setNear(true); seen.disconnect() } }, { rootMargin: '200px' })
    seen.observe(el)
    return () => seen.disconnect()
  }, [near])
  useEffect(() => {
    if (!near) return
    let url = ''
    let live = true
    load(file, reportId).then((b) => { if (live) { url = URL.createObjectURL(b); setSrc(url) } }).catch(() => undefined)
    return () => { live = false; if (url) URL.revokeObjectURL(url) }
  }, [near, file, reportId, load])
  return src ? <img src={src} alt={alt} /> : <img ref={box} alt="" />
}

/** The client's initials in a round button; its menu: who is signed in, phone notices on this device, Log out */
function ProfileMenu({ name, onLogout }: { name: string; onLogout: () => void }) {
  const [open, setOpen] = useState(false)
  const [state, setState] = usePushState()
  const [busy, setBusy] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', down)
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('pointerdown', down); document.removeEventListener('keydown', key) }
  }, [open])
  const initials = name.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?'
  const turnOn = async () => {
    if (state === 'blocked') { window.alert('Notices are blocked for this site. Allow them in the browser’s site settings, then try again.'); return }
    setBusy(true)
    try {
      const config = await pushApi.config()
      if (!config.public_key) { window.alert('Phone notices are not set up yet.'); return }
      setState(await enablePush(config.public_key))
    } catch (e) {
      window.alert((e as Error).message || 'Could not turn on notices')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="cp-me" ref={box}>
      <button type="button" className="cp-av" aria-haspopup="menu" aria-expanded={open} title="Account" onClick={() => setOpen((o) => !o)}>
        <span className="ini">{initials}{state === 'off' ? <span className="pip" aria-label="Phone notices are off" /> : null}</span>
        <ChevronDown className="lbl" size={16} />
      </button>
      {open ? (
        <div className="cp-menu" role="menu">
          <div className="who"><span className="ini">{initials}</span><div><b>{name}</b><span>Client login</span></div></div>
          {state === 'on' ? <div className="item done"><BellRing size={17} /><div>Phone notices are on<small>You get a notice when a report is approved</small></div></div>
            : state === 'off' || state === 'blocked' ? (
              <button type="button" role="menuitem" className="item" disabled={busy} onClick={() => void turnOn()}>
                <BellRing size={17} /><div>Turn on phone notices<small>Get a notice when a report is approved</small></div>
              </button>
            ) : null}
          <button type="button" role="menuitem" className="item out" onClick={() => { setOpen(false); if (window.confirm('Log out?')) onLogout() }}><LogOut size={17} /><div>Log out</div></button>
        </div>
      ) : null}
    </div>
  )
}

/** True on a computer screen (two columns) */
function useWide() {
  const q = '(min-width: 1024px)'
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches)
  useEffect(() => {
    const m = window.matchMedia(q)
    const on = () => setWide(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return wide
}
