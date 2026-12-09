/**
 * NDT report as a list of parts (headings, paragraphs, lists, tables, pictures, page breaks), in the order of the
 * lab's Word reports: Panwaliya / Tholi House (short) and Anukampa / Bhiwadi (structural audit).
 * The print page (ndtPrint) and the Word file (ndtDocx) both draw this list, so they always match.
 */
import TEXT from '../data/ndtTexts.json'
import {
  conclusionOf, dmy, estimateAmount, estimateTotal, hcpRemark, inferenceOf, recommendationOf, rhAverage, rupees, upvCorrected, upvQuality,
  type NdtBlock, type NdtData, type NdtPicture, type NdtReportInput,
} from './ndt'

export type Run = { text: string; bold?: boolean }
export interface Cell { text: string; bold?: boolean; span?: number; align?: 'left' | 'center' | 'right' }
export type Part =
  | { t: 'title'; text: string; sub?: string }
  | { t: 'h1' | 'h2' | 'h3'; text: string }
  | { t: 'p'; runs: Run[]; justify?: boolean; indent?: boolean }
  | { t: 'list'; items: string[]; numbered?: boolean }
  | { t: 'table'; head: Cell[][]; rows: Cell[][]; widths?: number[]; note?: string; small?: boolean }
  | { t: 'pictures'; list: NdtPicture[]; perRow: 1 | 2 }
  | { t: 'sign'; name: string }
  | { t: 'break' }

const p = (text: string, o: { bold?: boolean; justify?: boolean } = {}): Part => ({ t: 'p', runs: [{ text, bold: o.bold }], justify: o.justify ?? true })
const kv = (label: string, value: string): Part => ({ t: 'p', runs: [{ text: `${label}: `, bold: true }, { text: value || '-' }], justify: false })
const paras = (text: string): Part[] => text.replace(/\r/g, '').split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean).map((x) => p(x))
const c = (text: string, o: Omit<Cell, 'text'> = {}): Cell => ({ text, ...o })

/** Chapter text from the library: "## " sub-heading, "### " step, "- " bullet, else a paragraph */
export function chapterParts(body: string): Part[] {
  const out: Part[] = []
  let bullets: string[] = []
  const flush = () => { if (bullets.length) { out.push({ t: 'list', items: bullets }); bullets = [] } }
  for (const raw of body.replace(/\r/g, '').split('\n')) {
    const line = raw.trimEnd()
    if (!line.trim()) { flush(); continue }
    if (/^\s*-\s+/.test(line)) { bullets.push(line.replace(/^\s*-\s+/, '')); continue }
    flush()
    if (line.startsWith('### ')) out.push(p(line.slice(4), { bold: true, justify: false }))
    else if (line.startsWith('## ')) out.push({ t: 'h3', text: line.slice(3) })
    else out.push(p(line.trim()))
  }
  flush()
  return out
}

const upvQualityTables = (): Part[] => [
  p('i) For Concrete (less than or equal to M25):', { bold: true, justify: false }),
  { t: 'table', head: [[c('Sl. No', { bold: true }), c('Pulse Velocity (Km/s)', { bold: true }), c('Quality of concrete', { bold: true })]],
    rows: [[c('1'), c('> 4.50'), c('Excellent')], [c('2'), c('3.50 - 4.50'), c('Good')], [c('3'), c('< 3.50'), c('Doubtful')]], widths: [15, 45, 40] },
  p('ii) For Concrete (greater than M25):', { bold: true, justify: false }),
  { t: 'table', head: [[c('Sl. No', { bold: true }), c('Pulse Velocity (Km/s)', { bold: true }), c('Quality of concrete', { bold: true })]],
    rows: [[c('1'), c('> 4.50'), c('Excellent')], [c('2'), c('3.75 - 4.50'), c('Good')], [c('3'), c('< 3.75'), c('Doubtful')]], widths: [15, 45, 40] },
]

const filled = <T>(rows: T[], test: (r: T) => boolean) => rows.filter(test)

function rhTable(b: NdtBlock, audit: boolean): Part | null {
  const rows = filled(b.rh, (r) => !!(r.loc.trim() || r.strength.trim() || r.r.some((x) => x.trim())))
  if (!rows.length) return null
  const readings = rows.some((r) => r.r.some((x) => x.trim()))
  const remark = audit && rows.some((r) => r.remark.trim())
  const head: Cell[][] = [[
    c('S. No.', { bold: true }), c('Location', { bold: true }), c('Direction', { bold: true }),
    ...(readings ? [c('Rebound Number', { bold: true, span: 6 }), c('Avg. Rebound Number', { bold: true })] : []),
    c('Compressive Strength (N/mm²)', { bold: true }), ...(remark ? [c('Remark', { bold: true })] : []),
  ]]
  return {
    t: 'table', head, small: readings,
    widths: readings ? [6, 18, 12, 6, 6, 6, 6, 6, 6, 10, 18, ...(remark ? [12] : [])] : [8, 40, 18, 20, ...(remark ? [14] : [])],
    rows: rows.map((r, i) => [
      c(String(i + 1)), c(r.loc, { align: 'left' }), c(r.dir),
      ...(readings ? [...r.r.map((x) => c(x)), c(rhAverage(r))] : []),
      c(r.strength), ...(remark ? [c(r.remark)] : []),
    ]),
  }
}

function upvTable(b: NdtBlock, data: NdtData): Part | null {
  const rows = filled(b.upv, (r) => !!(r.loc.trim() || r.v.trim()))
  if (!rows.length) return null
  const anyCorrected = rows.some((r) => upvCorrected(r).corrected)
  return {
    t: 'table', widths: [8, 40, 16, 16, 20],
    head: [[c('S. No.', { bold: true }), c('Location', { bold: true }), c('Direction', { bold: true }), c('Velocity (Km/s)', { bold: true }), c('(Concrete Quality)', { bold: true })]],
    rows: rows.map((r, i) => {
      const { value, corrected } = upvCorrected(r)
      return [c(String(i + 1)), c(r.loc, { align: 'left' }), c(r.dir), c(value === null ? r.v : `${value.toFixed(2)}${corrected ? '*' : ''}`), c(upvQuality(r, data.grade))]
    }),
    note: anyCorrected ? '*Corrected value for Indirect Transmission or surface probing (Clause 2.4.3.2.5 of IS 516 Part 5 Sec 1 2018 - As surface probing generally yields lower pulse velocity than cross probing, an adjustment of +0.5 km/s is recommended for values greater than 3.0 km/s).' : undefined,
  }
}

function carbTable(b: NdtBlock): Part | null {
  const rows = filled(b.carb, (r) => !!r.member.trim())
  if (!rows.length) return null
  return {
    t: 'table', widths: [8, 40, 24, 12, 16],
    head: [[c('S. No.', { bold: true }), c('Member', { bold: true }), c('Carbonation result', { bold: true }), c('Depth (mm)', { bold: true }), c('Remark', { bold: true })]],
    rows: rows.map((r, i) => [c(String(i + 1)), c(r.member, { align: 'left' }), c(r.result), c(r.depth), c(r.remark)]),
  }
}

function hcpTable(b: NdtBlock): Part | null {
  const rows = filled(b.hcp, (r) => !!(r.member.trim() || r.mv.trim()))
  if (!rows.length) return null
  return {
    t: 'table', widths: [8, 42, 18, 32],
    head: [[c('S. No.', { bold: true }), c('Member', { bold: true }), c('Potential (mV, CSE)', { bold: true }), c('Corrosion probability', { bold: true })]],
    rows: rows.map((r, i) => [c(String(i + 1)), c(r.member, { align: 'left' }), c(r.mv), c(hcpRemark(r))]),
  }
}

/** One test's results: a table per block, under the block's name when it has one */
function results(report: NdtReportInput, make: (b: NdtBlock) => Part | null): Part[] {
  const out: Part[] = []
  for (const b of report.data.blocks) {
    const table = make(b)
    if (!table) continue
    if (b.name.trim()) out.push(p(b.name.trim(), { bold: true, justify: false }))
    out.push(table)
  }
  return out
}

/** Audit introduction when none is typed */
export const autoIntroduction = (r: NdtReportInput) => `${r.client_name.trim() || 'The client'} has entrusted NAMOTECH CONSULTANCY SERVICES LLP with the structural audit and non-destructive testing of ${r.structure_details.trim() || 'the structure'}${r.site_location.trim() ? ` at ${r.site_location.trim()}` : ''}. The purpose of the study is to assess the present condition of the structure and the quality of the in-situ concrete, and to recommend the repair and strengthening measures needed to enhance its life and the safety of its users.`

function details(r: NdtReportInput): Part[] {
  return [
    kv('Site Location', r.site_location),
    kv('Client / Authority', r.client_name),
    kv('Structure Details', r.structure_details),
    ...(r.work_order.trim() ? [kv('Work Order', r.work_order)] : []),
  ]
}

function methodology(d: NdtData, audit: boolean): Part[] {
  const out: Part[] = []
  if (d.tests.rh || d.tests.upv) {
    out.push(p('Rebound hammer (RH) and Ultrasonic Pulse velocity (UPVT)', { bold: true, justify: false }), p(TEXT.methodIntro))
  }
  if (d.tests.rh) {
    out.push(p(TEXT.rhMethod))
    for (const [head, text] of TEXT.rhInfluences) out.push({ t: 'p', runs: [{ text: `${head}: `, bold: true }, { text }], justify: true })
  }
  if (d.tests.upv) out.push(p(TEXT.upvMethod), p(TEXT.upvQuality), ...upvQualityTables())
  if (audit && (d.tests.hcp || d.tests.carb)) out.push(p('SIGNIFICANCE AND USES', { bold: true, justify: false }), ...TEXT.significance.map((x) => p(x)))
  if (d.tests.hcp) out.push(p('HALF-CELL POTENTIAL METER TEST', { bold: true, justify: false }), p(TEXT.halfCellIntro), { t: 'list', items: TEXT.halfCellRules.map((x) => x.replace(/^\d\.\s*/, '')), numbered: true }, p(TEXT.halfCellNote))
  if (d.tests.carb) out.push(p('CARBONATION TEST', { bold: true, justify: false }), p(TEXT.carbonation))
  return out
}

const scope = (d: NdtData): string[] => [
  ...(d.tests.rh ? ['Rebound Hammer test on RC Members (As per IS 516 (Part 5) Sec. 4)'] : []),
  ...(d.tests.upv ? ['Ultrasonic Pulse Velocity test on RC Members (As per IS 516 (Part 5) Sec. 1)'] : []),
  ...(d.tests.carb ? ['Carbonation test on RC Members (As per IS 516 (Part 5) Sec. 3)'] : []),
  ...(d.tests.hcp ? ['Half-Cell Potential test on reinforcement (As per IS 516 (Part 5) Sec. 2)'] : []),
]

function conclusions(d: NdtData, n: { inf: string; con: string; rec: string }): Part[] {
  return [
    { t: 'h2', text: n.inf }, ...paras(inferenceOf(d)),
    { t: 'h2', text: n.con }, ...paras(conclusionOf(d)),
    { t: 'h2', text: n.rec }, ...paras(recommendationOf(d)),
  ]
}

export function ndtParts(r: NdtReportInput): Part[] {
  const d = r.data
  const audit = r.kind === 'audit'
  const sub = [r.report_no && `Report No.: ${r.report_no}`, r.report_date && `Date: ${dmy(r.report_date)}`].filter(Boolean).join('     ')
  const out: Part[] = []

  if (!audit) {
    out.push(
      { t: 'title', text: 'NON-DESTRUCTIVE TESTING (NDT) REPORT', sub },
      { t: 'h1', text: '1.1 INTRODUCTION TO NON DESTRUCTIVE TESTING' }, ...TEXT.intro.map((x) => p(x)),
      { t: 'h1', text: '1.2 PROJECT DETAILS AND SITE LOCATION' }, ...details(r),
      { t: 'h1', text: '1.3 WORK METHODOLOGY' }, ...methodology(d, false),
      { t: 'h1', text: '1.4 SCOPE OF WORK' }, p('In order to ascertain the condition assessment of following investigative studies were carried out:'),
      p('Non-Destructive Tests to assess the quality/strength of in-situ concrete in RC Members.'), { t: 'list', items: scope(d) },
      ...conclusions(d, { inf: '1.5 INFERENCE FROM NDT RESULTS', con: '1.6 CONCLUSION', rec: '1.7 RECOMMENDATION' }),
      { t: 'sign', name: d.signatory },
      p(TEXT.disclaimer),
      { t: 'break' },
    )
    let n = 8
    if (d.tests.rh) out.push({ t: 'h1', text: `1.${n++} REBOUND HAMMER TEST RESULTS` }, ...results(r, (b) => rhTable(b, false)))
    if (d.tests.upv) out.push({ t: 'h1', text: `1.${n++} ULTRASONIC PULSE VELOCITY TEST RESULTS` }, ...results(r, (b) => upvTable(b, d)))
    if (d.photos.length) out.push({ t: 'h1', text: `1.${n} SITE PICTURES` }, { t: 'pictures', list: d.photos, perRow: 2 })
    return out
  }

  // Structural audit (Anukampa / Bhiwadi)
  out.push(
    { t: 'title', text: 'STRUCTURAL AUDIT & NON-DESTRUCTIVE TESTING (NDT) REPORT', sub },
    { t: 'h1', text: '1.0 GENERAL' },
    { t: 'h2', text: '1.1 INTRODUCTION' }, ...paras(d.introduction.trim() || autoIntroduction(r)),
    { t: 'h2', text: '1.2 SITE LOCATION' }, ...details(r),
    ...(d.site_plans.length ? [p('The details of the site & test location for the proposed project are shown in location plan attached vide Annex A.')] : []),
    { t: 'h2', text: '1.3 SCOPE OF WORK' }, p('The stipulated scope of work involved carrying out the following operations.'),
    { t: 'list', items: ['Visual Inspections.', ...scope(d).map((x) => x.replace(' test on', ' Test with analysis on')), 'Preparing and submitting comprehensive report with recommendations of measures to be taken to strengthen all structures in order to enhance its life and safety of users.'], numbered: true },
    { t: 'h2', text: '1.4 VISUAL INVESTIGATION' },
    { t: 'h3', text: '1.4.1 VISUAL INVESTIGATION OF R.C.C. STRUCTURE' }, ...TEXT.auditVisual.map((x) => p(x)),
    { t: 'h3', text: '1.4.2 FOLLOWING POINTS CONSIDERED IN STRUCTURAL AUDIT' }, { t: 'list', items: TEXT.auditAuditPoints },
    { t: 'h3', text: '1.4.3 FOLLOWING POINTS CONSIDERED IN VISUAL INSPECTION' }, { t: 'list', items: TEXT.auditInspectionPoints.map((x) => x.replace(/^[A-Z]\.\s*/, '')) },
    ...(d.visual.trim() ? [{ t: 'h3', text: '1.4.4 OBSERVATIONS AT SITE' } as Part, ...paras(d.visual)] : []),
    { t: 'h1', text: '2.0 NON-DESTRUCTIVE TESTING' },
    { t: 'h2', text: '2.1 GENERAL INTRODUCTION' }, ...TEXT.intro.map((x) => p(x)),
    { t: 'h2', text: '2.2 WORK METHODOLOGY' }, ...methodology(d, true),
    ...conclusions(d, { inf: '2.3 INFERENCE FROM NON-DESTRUCTIVE TEST RESULTS', con: '2.4 CONCLUSION', rec: '2.5 RECOMMENDATION' }),
    p(TEXT.disclaimer),
    p('References: -', { bold: true, justify: false }), { t: 'list', items: TEXT.references, numbered: true },
    { t: 'break' },
    { t: 'h1', text: '3.0 NDT TEST RESULTS' },
  )
  let s = 1
  if (d.tests.rh) out.push({ t: 'h2', text: `3.${s++} REBOUND HAMMER TEST` }, ...results(r, (b) => rhTable(b, true)))
  if (d.tests.upv) out.push({ t: 'h2', text: `3.${s++} ULTRASONIC PULSE VELOCITY TEST` }, ...results(r, (b) => upvTable(b, d)))
  if (d.tests.carb) out.push({ t: 'h2', text: `3.${s++} CARBONATION TEST` }, ...results(r, carbTable))
  if (d.tests.hcp) out.push({ t: 'h2', text: `3.${s++} HALF-CELL POTENTIAL TEST` }, ...results(r, hcpTable))
  if (d.photos.length) out.push({ t: 'h2', text: `3.${s} SITE & TESTING PHOTOGRAPHS` }, { t: 'pictures', list: d.photos, perRow: 2 })

  let chapterNo = 4
  if (d.chapters.length) {
    // Chapters in their library groups: "4.0 DETAILED REPAIR & STRENGTHENING RECOMMENDATIONS – COLUMNS & BEAMS"
    const groups = [...new Set(d.chapters.map((x) => x.group || 'General'))]
    for (const g of groups) {
      out.push({ t: 'break' }, { t: 'h1', text: `${chapterNo}.0 DETAILED REPAIR & STRENGTHENING RECOMMENDATIONS – ${g.toUpperCase()}` })
      d.chapters.filter((x) => (x.group || 'General') === g).forEach((x, i) => {
        out.push({ t: 'h2', text: `${chapterNo}.${i + 1} ${x.title.toUpperCase()}` }, ...chapterParts(x.body))
      })
      chapterNo++
    }
  }
  out.push({ t: 'h1', text: `${chapterNo}.0 CONCLUSION` }, ...paras(conclusionOf(d)), { t: 'sign', name: d.signatory })

  const estimate = d.estimate.filter((x) => x.item.trim())
  if (d.site_plans.length) out.push({ t: 'break' }, { t: 'h1', text: 'ANNEX A - SITE PLAN' }, { t: 'pictures', list: d.site_plans, perRow: 1 })
  if (estimate.length) {
    out.push({ t: 'break' }, { t: 'h1', text: `ANNEX ${d.site_plans.length ? 'B' : 'A'} - REPAIRING ESTIMATE` }, {
      t: 'table', widths: [7, 47, 10, 10, 12, 14],
      head: [[c('S. No.', { bold: true }), c('Description of Item', { bold: true }), c('Unit', { bold: true }), c('Qty', { bold: true }), c('Rate (₹)', { bold: true }), c('Amount (₹)', { bold: true })]],
      rows: [
        ...estimate.map((x, i) => {
          const amt = estimateAmount(x)
          return [c(String(i + 1)), c(x.item, { align: 'left' }), c(x.unit), c(x.qty, { align: 'right' }), c(x.rate, { align: 'right' }), c(amt === null ? '' : rupees(amt), { align: 'right' })]
        }),
        [c('Total', { bold: true, span: 5, align: 'right' }), c(rupees(estimateTotal(estimate)), { bold: true, align: 'right' })],
      ],
    })
  }
  return out
}
