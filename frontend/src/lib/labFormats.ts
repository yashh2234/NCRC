/**
 * Lab report formats taken from the lab's Excel report sheets (Downloads, 20 Nov 2026).
 *
 * Each format describes its TEST RESULTS tables as a grid of cells:
 *   - text: fixed wording from the Excel (test names, methods, limits)
 *   - in:   a value the lab types (stored in reports.lab_data under that key)
 *   - calc: a value the Excel calculated with a formula (calculated here, never typed)
 * The report screen (LabFormatGrid) and the print (reportPrint.ts) both draw from this,
 * so what you type is exactly what prints.
 */

import { GRADING_COLORS, type ChartSpec } from './labCharts'
import { defaultIds, rowIds, type RowRef } from './labRows'

export type Values = Record<string, string>

export type Cell =
  | { text: string; rs?: number; cs?: number; left?: boolean; bold?: boolean; nm?: boolean }
  /** split: printed as the number on one line and the (…) text under it, a "/" between them dropped (cube IS code) */
  | { in: string; rs?: number; cs?: number; left?: boolean; wide?: boolean; prefix?: string; options?: string[]; nm?: boolean; center?: boolean; bold?: boolean; split?: boolean }
  | { calc: string; rs?: number; cs?: number }

export type Row = Cell[]

export interface Block {
  title?: string
  /** Section heading printed left-aligned above the table, e.g. "(A) Property of Aggregate" */
  heading?: string
  /** The heading printed as the table's first row, across all its columns (pipe formats, as the Excel) */
  headingRow?: boolean
  head?: Row[]
  rows?: Row[]
  /** Printed column widths in % (as on the lab's Excel sheet); left out, the browser sizes them */
  widths?: number[]
  /** What the add / delete icons of each row act on (null: no icons). Left out: a fixed table, see labRows */
  refs?: Array<RowRef | null>
  /** Name of a fixed table (set by layoutBlocks) */
  table?: string
  /** Test names joined with the row above (set by layoutBlocks): rows that may be joined, and rows the lab joined */
  joinable?: boolean[]
  joined?: boolean[]
  /** A line printed under the table, e.g. the water conclusion */
  footKey?: string
  /** Text lines (fixed, or worded from the values) printed before / after the table */
  before?: Line[]
  after?: Line[]
  /** Chart printed under the table (grading curve, compaction curve) */
  chart?: (v: Values, calc: Values) => ChartSpec | null
  /** Starts a new printed page (mix designs follow the Excel page layout) */
  pageBreak?: boolean
}

/** Paragraph text; a function words it from the typed and calculated values */
export type Line = string | ((v: Values, calc: Values) => string)

/** Standard report fields, in print order */
export type StdField =
  | 'customer_details' | 'agency_name' | 'reference_no' | 'material_details' | 'source_location'
  | 'work_order_no' | 'sample_date' | 'sample_tested_date' | 'sampled_by' | 'environment' | 'dispatch_date'

/** Parts: boxes side by side on one printed line (machine | capacity | calibration date) */
export interface HeaderExtra { key: string; label: string; after: StdField; parts?: Array<{ key: string; label: string; prefix?: string }> }

/** A choice above the results that sets codes, limits or factors (brick type, tile thickness) */
export interface SelectControl { key: string; label: string; options: Array<[string, string]> }

export interface CountControl { key: string; label: string; min: number; max: number }

/** A header row of a format with its own header (mix designs). Keys h_* are typed on the report screen. */
export interface HeaderItem { key: StdField | string; label: string; multiline?: boolean; fallback?: StdField; parts?: HeaderExtra['parts'] }

export interface LabFormat {
  key: string
  /** Added to the ULR No. on the print, e.g. "/GSB-III" */
  ulrSuffix?: string
  /** Wording of Note 1 when it differs (mix designs) */
  note1?: string
  /** Name on the screen when it depends on what is tested (CC Cube / CM Cube) */
  name?: (v: Values) => string
  /** Printed under TEST REPORT, e.g. "Mix Design of GSB-III" */
  subtitle?: (v: Values) => string
  /** Whole header in Excel order (mix designs); otherwise the standard 10 rows */
  header?: HeaderItem[]
  /** Labels of the two Environment lines (default Temperature / Humidity) */
  envLabels?: [string, string]
  /** Header labels that differ from DEFAULT_LABELS */
  labels?: Partial<Record<StdField, string>>
  /** Extra header rows of this format (cube: age, machine, curing); typed on the report screen */
  extras?: HeaderExtra[]
  /** Counts picked in the form (compaction points: columns); rows are added and deleted on the table */
  counts?: CountControl[]
  selects?: SelectControl[]
  /** Saved in new reports from the start */
  initial?: Values
  /** Older saved values brought to the current fields */
  normalize?: (v: Values, labData: Values) => Values
  /** Values used until the lab types something */
  defaults: (v: Values) => Values
  blocks: (v: Values) => Block[]
  /** Excel formulas */
  compute?: (v: Values) => Values
  /** Older reports: results saved in the legacy per-type tables */
  fromDetails?: (details: Array<Record<string, unknown>>) => Values
}

export const DEFAULT_LABELS: Record<StdField, string> = {
  customer_details: 'Name of Client/Dept.',
  agency_name: 'Name of Agency',
  reference_no: 'Reference No.',
  material_details: 'Material Identification Details',
  source_location: 'Source/Location',
  work_order_no: 'Work order No.',
  sample_date: 'Date of Sample Receipt',
  sample_tested_date: 'Date of Sample Tested',
  sampled_by: 'Sampled by /Condition of Sample',
  environment: 'Environment Condition',
  dispatch_date: 'Date of Issue',
}

/** Temperature / humidity print as the Environment Condition rows on every format */
export const ENV_DEFAULTS: Values = { h_temperature: '27°C', h_humidity: '65%' }

// ---------------------------------------------------------------- helpers

const t = (text: string, o: Partial<{ rs: number; cs: number; left: boolean; bold: boolean }> = {}): Cell => ({ text, ...o })
/** center: printed centred (a wide box on the screen); with bold, a centred bold group line */
const i = (key: string, o: Partial<{ rs: number; cs: number; left: boolean; wide: boolean; prefix: string; options: string[]; center: boolean; bold: boolean; split: boolean }> = {}): Cell => ({ in: key, ...o })
/** Full-width group line, e.g. "(A) CC : Compressive Strength" */
const group = (key: string, cs: number, n = 1): Cell => i(key, { cs, left: true, wide: true, prefix: `(${letter(n)}) ` })
const c = (key: string, o: Partial<{ rs: number; cs: number }> = {}): Cell => ({ calc: key, ...o })
const range = (n: number) => Array.from({ length: n }, (_, k) => k + 1)
const letter = (n: number) => String.fromCharCode(64 + n)

export function num(v: string | undefined | null): number | null {
  const s = String(v ?? '').trim()
  if (!s) return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}
const fx = (x: number | null, dp = 2) => (x === null || !Number.isFinite(x) ? '' : x.toFixed(dp))
const count = (v: Values, key: string, fallback: number) => Math.max(1, Math.round(num(v[key]) ?? fallback))
/** Icons for rows of a list */
const listRefs = (ids: number[], key: string, fallback: number): RowRef[] => ids.map((id) => ({ list: { key, id, fallback } }))
const str = (x: unknown) => (x === null || x === undefined ? '' : String(x).trim())
const avg = (xs: Array<number | null>) => {
  const ok = xs.filter((x): x is number => x !== null)
  return ok.length ? ok.reduce((a, b) => a + b, 0) / ok.length : null
}
/** Legacy rows saved '0' in unused slots */
const nz = (x: unknown) => (str(x) === '0' ? '' : str(x))

/** Sieves of a table: the Excel ones (ids 1…n) and any the lab added */
const sieveIds = (v: Values, prefix: string, sieves: unknown[]) => rowIds(v, `${prefix}_sieves`, sieves.length)
const sieveRefs = (v: Values, prefix: string, sieves: unknown[]) => listRefs(sieveIds(v, prefix, sieves), `${prefix}_sieves`, sieves.length)

/** Gradation: weight retained → % retained, cumulative %, passing % */
function gradation(v: Values, prefix: string, sieves: unknown[], totalKey: string): Values {
  const out: Values = {}
  const total = num(v[totalKey])
  let cum = 0
  for (const s of sieveIds(v, prefix, sieves)) {
    const w = num(v[`${prefix}${s}_w`])
    if (w === null || !total) continue
    const pct = (w / total) * 100
    cum += pct
    out[`${prefix}${s}_pct`] = fx(pct)
    out[`${prefix}${s}_cum`] = fx(cum)
    out[`${prefix}${s}_pass`] = fx(100 - cum)
  }
  return out
}

function gradationBlock(title: string, v: Values, prefix: string, sieves: Array<[string, string]>, totalKey: string, table: string): Block {
  const ids = sieveIds(v, prefix, sieves)
  return {
    title,
    head: [[t('IS sieve size (mm)'), t(`Weight retained in ${v[totalKey] || '—'} (gm)`), t('Weight retained in (%)'), t('Cum. weight retained in (%)'), t('Passing (%)'), t(`IS Grading As per IS 383-2016 ${table}`), t('Remarks')]],
    refs: sieveRefs(v, prefix, sieves),
    rows: ids.map((s, k) => [
      sieves[s - 1] ? t(sieves[s - 1][0]) : i(`${prefix}${s}_size`), i(`${prefix}${s}_w`), c(`${prefix}${s}_pct`), c(`${prefix}${s}_cum`), c(`${prefix}${s}_pass`),
      sieves[s - 1] ? t(sieves[s - 1][1]) : i(`${prefix}${s}_limit`),
      ...(k === 0 ? [i(`${prefix}_remarks`, { rs: ids.length })] : []),
    ]),
  }
}

/** Sieves with lower / upper limits (mix designs), with the added ones; added: limits are typed */
type Sieve3 = [string, string, string]
const sieveList = (v: Values, prefix: string, sieves: Sieve3[]) => sieveIds(v, prefix, sieves).map((id) => {
  const s = sieves[id - 1]
  return s
    ? { id, size: s[0], lo: s[1], hi: s[2], sizeCell: t(s[0]), loCell: t(s[1]), hiCell: t(s[2]) }
    : { id, size: v[`${prefix}${id}_size`] ?? '', lo: v[`${prefix}${id}_lo`] ?? '', hi: v[`${prefix}${id}_hi`] ?? '', sizeCell: i(`${prefix}${id}_size`), loCell: i(`${prefix}${id}_lo`), hiCell: i(`${prefix}${id}_hi`) }
})

/** Fixed list of tests: [S.No | name | method | result | unit | limit] style rows */
type TestRow = { no?: string; name: string; method?: string; key?: string; unit?: string; limit?: string; methodSpan?: number }

// ---------------------------------------------------------------- formats

/** Cubes of a set: 3 unless rows were added or deleted */
const cubeIds = (v: Values, set: number) => rowIds(v, `s${set}_n`, 3)

/** "As per IS Code comp. strength" (cube software.xlsx) */
const CUBE_IS_CODES = [
  '5 (for CC 1:5:10)', '7.5 (for CC 1:4:8)', '10 (for CC 1:3:6)', '15 (for CC 1:2:4)', '20 (for CC 1:1.5:3)', '25 (for CC 1:1:2)',
  '30 (for CC M-30)', '35 (for CC M-35)', '40 (for CC M-40)', '45 (for CC M-45)', '50 (for CC M-50)', '(for CC 1:5:10) Lean Concrete',
  '3.0-5.0 (for CM 1:6)', '5.0-7.5 (for CM 1:4)', '7.5-10 (for CM 1:3)', '3.5-5.0 (for CM 1:5)',
  '1.5-2.0 (for 1 Lime:2 Surkhi)', '0.50-0.70 (for 1 Lime:2 Sand )', '0.50-0.70 (for LSC)',
]

/** Concrete or cement mortar cubes: chosen by the Material Identification, kept in lab_data.cube_kind (none = CC) */
export const CUBE_MATERIALS = ['CC Cube Sample (1 Set) (150X150)', 'CM Cube Sample (1 Set) (50X50)']
const CUBE_KINDS = {
  CC: { size: '150', iscode: '20 (for CC 1:1.5:3)', title: 'TEST RESULTS (As per IS : 516 Part 1/Sec 1) 2021' },
  CM: { size: '50', iscode: '5.0-7.5 (for CM 1:4)', title: 'TEST RESULTS (As per IS : 2250 : 1981)' },
}
const cubeKind = (v: Values): 'CC' | 'CM' => (v.cube_kind === 'CM' ? 'CM' : 'CC')
const cubeGroup = (kind: string) => `${kind} : Compressive Strength`

/** Changes for lab_data when the material is picked: heading, sizes and IS code follow unless the lab typed its own */
export function cubeMaterialPatch(material: string, labData: Values, details: Array<Record<string, unknown>> = []): Values {
  const to = /^\s*CM\b/i.test(material) ? 'CM' : 'CC'
  const { values } = effectiveValues(cube, labData, details)
  const from = cubeKind(values)
  if (to === from) return {}
  const out: Values = { cube_kind: to }
  const swap = (key: string, before: string, after: string) => { if (values[key] === before) out[key] = after }
  for (const s of rowIds(values, 'n_sets', 1)) {
    swap(`s${s}_group`, cubeGroup(from), cubeGroup(to))
    swap(`s${s}_iscode`, CUBE_KINDS[from].iscode, CUBE_KINDS[to].iscode)
    for (const j of cubeIds(values, s)) for (const side of ['l', 'b']) swap(`s${s}_${j}_${side}`, CUBE_KINDS[from].size, CUBE_KINDS[to].size)
  }
  return out
}

const cube: LabFormat = {
  name: (v) => `${cubeKind(v)} Cube`,
  key: 'cc_cube',
  labels: { customer_details: 'Name & Address of Customer' },
  extras: [
    { key: 'h_age', label: 'Age of Specimen', after: 'sample_tested_date' },
    { key: 'h_machine', label: 'Details Of Machine Used', after: 'sampled_by', parts: [
      { key: 'h_machine', label: 'Machine used' }, { key: 'h_capacity', label: 'Capacity' }, { key: 'h_calibration', label: 'Calibration Dt.', prefix: 'Calibration Dt. ' },
    ] },
    { key: 'h_curing', label: 'Curing Conditions', after: 'sampled_by' },
  ],
  normalize: (v, labData) => {
    const out = { ...v }
    // Machine, capacity and calibration were one text in older reports
    const m = str(labData.h_machine).match(/^(.*?)\s*(\d+\s*kn)\s*Calibration\s*Dt\.?\s*(.*)$/i)
    if (m) Object.assign(out, { h_machine: m[1], h_capacity: labData.h_capacity ?? m[2], h_calibration: labData.h_calibration ?? m[3] })
    // The mark was one box per cube (S-1, S-2…); now one box per set keeps what the lab typed
    for (const s of rowIds(v, 'n_sets', 1)) {
      if (labData[`s${s}_mark`] !== undefined) continue
      const typed = [...new Set(cubeIds(v, s).map((j) => str(labData[`s${s}_${j}_mark`])).filter((x) => x && !/^S-\d+$/i.test(x)))]
      if (typed.length) out[`s${s}_mark`] = typed.join(' / ')
    }
    return out
  },
  defaults: (v) => {
    const d: Values = {
      n_sets: '1', h_age: '28 Days', h_machine: 'Compresive Testing Machine (Auto)', h_capacity: '2000kn', h_calibration: '25/04/2026', h_curing: 'OK',
    }
    const kind = cubeKind(v), { size, iscode } = CUBE_KINDS[kind]
    for (const s of defaultIds(v, 'n_sets')) {
      d[`s${s}_group`] = cubeGroup(kind)
      d[`s${s}_iscode`] = iscode
      cubeIds(v, s).forEach((j) => Object.assign(d, { [`s${s}_${j}_l`]: size, [`s${s}_${j}_b`]: size }))
    }
    return d
  },
  compute: (v) => {
    const out: Values = {}
    for (const s of rowIds(v, 'n_sets', 1)) {
      const strengths = cubeIds(v, s).map((j) => {
        const l = num(v[`s${s}_${j}_l`]), b = num(v[`s${s}_${j}_b`]), load = num(v[`s${s}_${j}_load`])
        const area = l !== null && b !== null ? l * b : null
        out[`s${s}_${j}_area`] = fx(area, 0)
        const strength = area && load !== null ? (load / area) * 1000 : null
        out[`s${s}_${j}_str`] = fx(strength)
        return strength
      })
      out[`s${s}_avg`] = fx(avg(strengths))
    }
    return out
  },
  blocks: (v) => [{
    title: CUBE_KINDS[cubeKind(v)].title,
    // Column widths of the Excel report (S. N … As per IS Code)
    widths: [5, 12, 6.2, 6.2, 6.7, 10.7, 10.5, 7.5, 6.2, 8.4, 8.1, 12.7],
    head: [[t('S. No.'), t('Sample Identification Mark'), t('Size of cubes', { cs: 2 }), t('Area of cubes mm2'), t('Date of Casting'), t('Date of testing'), t('Weight of Cube in gm'), t('Load (KN)'), t('Comp. Strength (N/mm2)'), t('Avg. comp. strength (N/mm2)'), t('As per IS Code comp. strength (N/mm2)')]],
    refs: rowIds(v, 'n_sets', 1).flatMap((s): RowRef[] => [{ list: { key: 'n_sets', id: s, fallback: 1 } }, ...listRefs(cubeIds(v, s), `s${s}_n`, 3)]),
    rows: rowIds(v, 'n_sets', 1).flatMap((s, n) => [
      [group(`s${s}_group`, 12, n + 1)],
      ...cubeIds(v, s).map((j, k, all): Row => [
        t(String(k + 1)), ...(k === 0 ? [i(`s${s}_mark`, { rs: all.length })] : []), i(`s${s}_${j}_l`), i(`s${s}_${j}_b`), c(`s${s}_${j}_area`),
        ...(k === 0 ? [i(`s${s}_cast`, { rs: all.length }), i(`s${s}_test`, { rs: all.length })] : []),
        i(`s${s}_${j}_wt`), i(`s${s}_${j}_load`), c(`s${s}_${j}_str`),
        ...(k === 0 ? [c(`s${s}_avg`, { rs: all.length }), i(`s${s}_iscode`, { rs: all.length, options: CUBE_IS_CODES, split: true })] : []),
      ]),
    ]),
  }],
  fromDetails: (rows) => {
    const v: Values = { n_sets: String(Math.max(1, rows.length)) }
    rows.forEach((r, k) => {
      const s = k + 1
      const side = Math.sqrt(num(str(r.size_of_cube)) ?? 0)
      if (side) for (const j of range(3)) Object.assign(v, { [`s${s}_${j}_l`]: fx(side, 1).replace(/\.0$/, ''), [`s${s}_${j}_b`]: fx(side, 1).replace(/\.0$/, '') })
      if (str(r.location)) v[`s${s}_mark`] = str(r.location)
      v[`s${s}_cast`] = str(r.date_of_casting)
      v[`s${s}_test`] = str(r.date_of_testing)
      for (const j of range(3)) v[`s${s}_${j}_load`] = nz(r[`load_${j}`])
      if (nz(r.is_code_comp_strength)) v[`s${s}_iscode`] = str(r.is_code_comp_strength)
      if (k === 0 && str(r.age_of_specimen)) v.h_age = str(r.age_of_specimen)
    })
    return v
  },
}

const core: LabFormat = {
  key: 'cc_core',
  labels: { customer_details: 'Name of Dept.', material_details: 'Material Identification', source_location: 'Name of Work', sampled_by: 'Sampled by /Condition' },
  defaults: () => ({ n_cores: '3', age: 'After 28 Days' }),
  compute: (v) => {
    const out: Values = {}
    for (const r of rowIds(v, 'n_cores', 3)) {
      const d = num(v[`r${r}_dia`]), h = num(v[`r${r}_h`]), load = num(v[`r${r}_load`])
      const area = d !== null ? (3.1429 / 4) * d * d : null
      const cf = d && h !== null ? (h / d) * 0.11 + 0.78 : null
      const measured = area && load !== null ? (load * 1000) / area : null
      const corrected = measured !== null && cf !== null ? measured * cf : null
      Object.assign(out, {
        [`r${r}_area`]: fx(area), [`r${r}_cf`]: fx(cf, 3), [`r${r}_meas`]: fx(measured),
        [`r${r}_corr`]: fx(corrected), [`r${r}_eq`]: fx(corrected !== null ? corrected * 1.25 : null),
      })
    }
    return out
  },
  blocks: (v) => {
    const ids = rowIds(v, 'n_cores', 3)
    return [{
      title: 'TEST RESULTS (As per IS : 516-1959 Part - IV RA 2018 )',
      head: [
        [t('S. No.', { rs: 2 }), t('Ht. of Core before Facing (mm)', { rs: 2 }), t('Dimension of Core after Facing', { cs: 2 }), t('Cross Sectional area'), t('Correction Factor', { rs: 2 }), t('Age of Specimen', { rs: 2 }), t('Crushing Load in KN', { rs: 2 }), t('Measured Comp. strength'), t('Corrected Comp. Strength'), t('Equivalent Cube Strength')],
        [t('Dia (mm)'), t('Height (mm)'), t('mm2'), t('N/mm2'), t('N/mm2'), t('N/mm2')],
      ],
      refs: listRefs(ids, 'n_cores', 3),
      rows: ids.map((r, k) => [
        t(String(k + 1)), i(`r${r}_ht`), i(`r${r}_dia`), i(`r${r}_h`), c(`r${r}_area`), c(`r${r}_cf`),
        ...(k === 0 ? [i('age', { rs: ids.length })] : []),
        i(`r${r}_load`), c(`r${r}_meas`), c(`r${r}_corr`), c(`r${r}_eq`),
      ]),
    }]
  },
  fromDetails: (rows) => {
    const v: Values = { n_cores: String(Math.max(1, rows.length)) }
    rows.forEach((r, k) => {
      const n = k + 1
      Object.assign(v, { [`r${n}_ht`]: str(r.ht_core_before_facing), [`r${n}_dia`]: str(r.dimension_core_facing_dia), [`r${n}_h`]: str(r.dimension_core_facing_height), [`r${n}_load`]: str(r.crushing_load) })
      if (k === 0 && str(r.age_of_specimen)) v.age = str(r.age_of_specimen)
    })
    return v
  },
}

/** Bricks software.xlsx; blank type: reports made before it keep the codes they were issued with */
const BRICK_CODES: Record<string, { std: string; dim: string; cs: string }> = {
  '': { std: '1992 RA 2016', dim: 'IS 1077:1992 RA 2016', cs: 'Min 7.5 Mpa' },
  Clay: { std: '2019', dim: 'IS 1077:2025', cs: 'Min 7.5 Mpa' },
  Flyash: { std: '2019', dim: 'IS 12894:2002 RA 2022', cs: 'Min 10.0 Mpa' },
}
const brickCodes = (v: Values) => BRICK_CODES[v.brick_type ?? ''] ?? BRICK_CODES['']
const bricks: LabFormat = {
  key: 'clay_bricks',
  labels: { material_details: 'Material Identification', sampled_by: 'Sampled by /Condition' },
  selects: [{ key: 'brick_type', label: 'Type of brick', options: [['Clay', 'Clay (IS 1077:2025, IS 3495:2019)'], ['', 'Old codes (1992 RA 2016)']] }],
  initial: { brick_type: 'Clay' },
  defaults: (v) => ({
    n_bricks: '5', eff: 'Slight', lim_l: '4600±80', lim_w: '2200±40', lim_h: '1400±40', lim_wa: '20 Max.', lim_eff: 'Moderate Max.', lim_cs: brickCodes(v).cs,
  }),
  compute: (v) => {
    const out: Values = {}
    const strengths = rowIds(v, 'n_bricks', 5).map((b) => {
      const l = num(v[`b${b}_l`]), w = num(v[`b${b}_w`]), load = num(v[`b${b}_load`])
      const s = l && w && load !== null ? (load / l / w) * 1000 : null
      out[`b${b}_str`] = fx(s)
      return s
    })
    out.cs_avg = fx(avg(strengths))
    return out
  },
  blocks: (v) => {
    const ids = rowIds(v, 'n_bricks', 5)
    const code = brickCodes(v)
    return [
      {
        title: `Test Results (As per-IS 3495 ( Parts 1 to 4 ) : ${code.std})`,
        head: [[t('S. No.'), t('Name of Test'), t('Method of Test'), t('Result'), t('Unit'), t('Limit')]],
        rows: [
          [t('1', { rs: 4 }), t('Dimension & Tolerance', { left: true }), t(code.dim, { rs: 4 }), t(''), t(''), t('')],
          [t('(i) Length', { left: true }), i('dim_l'), t('mm'), i('lim_l')],
          [t('(ii) Width', { left: true }), i('dim_w'), t('mm'), i('lim_w')],
          [t('(iii) Height', { left: true }), i('dim_h'), t('mm'), i('lim_h')],
          [t('2'), t('Water Absorption', { left: true }), t(`IS 3495 part-2 : ${code.std}`), i('wa'), t('%'), i('lim_wa')],
          [t('3'), t('Efflorescence', { left: true }), t(`IS 3495 part-3 : ${code.std}`), i('eff', { options: ['Nil', 'Slight', 'Moderate', 'Heavy', 'Serious'] }), t('-'), i('lim_eff')],
          [t('4'), t('Compressive strength', { left: true }), t(`IS 3495 part-1 : ${code.std}`), c('cs_avg'), t('N/mm2'), i('lim_cs')],
        ],
      },
      {
        head: [[t('S. No.'), t('ID Mark'), t('Length (mm)'), t('Width (mm)'), t('Load (kN)'), t('Compressive strength (N/mm2)'), t('Avg. Compressive strength in N/mm2')]],
        refs: listRefs(ids, 'n_bricks', 5),
        rows: ids.map((b, k) => [t(String(k + 1)), i(`b${b}_id`), i(`b${b}_l`), i(`b${b}_w`), i(`b${b}_load`), c(`b${b}_str`), ...(k === 0 ? [c('cs_avg', { rs: ids.length })] : [])]),
      },
    ]
  },
  fromDetails: (rows) => {
    const f = rows[0] ?? {}
    const v: Values = { n_bricks: String(Math.max(1, rows.length)), dim_l: str(f.dimension_length), dim_w: str(f.dimension_width), dim_h: str(f.dimension_height), wa: str(f.water_absorption), eff: str(f.efflorescence) }
    rows.forEach((r, k) => Object.assign(v, { [`b${k + 1}_l`]: str(r.length), [`b${k + 1}_w`]: str(r.width), [`b${k + 1}_load`]: str(r.load) }))
    return v
  },
}

/** Fly ash bricks: the same tests with IS 12894 and Min 10.0 (Bricks software.xlsx) */
const flyash: LabFormat = {
  ...bricks,
  key: 'flyash_bricks',
  selects: undefined,
  initial: undefined,
  defaults: (v) => ({ ...bricks.defaults({ ...v, brick_type: 'Flyash' }), brick_type: 'Flyash' }),
}

/** Specimens crushed on one area: interlocking tiles (×1.06) and kerb stone */
function crushFormat(key: string, o: {
  title: string; groupText: (v: Values) => string; location: (v: Values) => string; area: string; iscode: string; n: number; factor: (v: Values) => number
  head: string[]; withCollection: boolean; labels?: LabFormat['labels']
}): LabFormat {
  return {
    key,
    labels: o.labels,
    defaults: (v) => ({ n_spec: String(o.n), group: o.groupText(v), loc: o.location(v), area: o.area, iscode: o.iscode }),
    compute: (v) => {
      const out: Values = {}
      const area = num(v.area)
      const s = rowIds(v, 'n_spec', o.n).map((k) => {
        const load = num(v[`p${k}_load`])
        const x = area && load !== null ? (load / area) * 1000 * o.factor(v) : null
        out[`p${k}_str`] = fx(x)
        return x
      })
      out.avg = fx(avg(s))
      return out
    },
    blocks: (v) => {
      const ids = rowIds(v, 'n_spec', o.n)
      const n = ids.length
      return [{
        title: o.title,
        head: [o.head.map((h) => t(h))],
        refs: [null, ...listRefs(ids, 'n_spec', o.n)],
        rows: [
          [group('group', o.head.length)],
          ...ids.map((k, at): Row => [
            t(String(at + 1)),
            ...(at === 0 ? [i('loc', { rs: n }), i('area', { rs: n }), ...(o.withCollection ? [i('collect', { rs: n })] : []), i('test', { rs: n })] : []),
            i(`p${k}_load`), c(`p${k}_str`),
            ...(at === 0 ? [c('avg', { rs: n }), i('iscode', { rs: n })] : []),
          ]),
        ],
      }]
    },
  }
}

/** Correction factor by tile thickness (Interlocking Tiles Calculation sheets.xlsx): 60 = 1.06, 80 = 1.18, 100 = 1.24 */
export const tileFactor = (mm: number) => Number((mm <= 80 ? 1.06 + (mm - 60) * 0.006 : 1.18 + (mm - 80) * 0.003).toFixed(3))
const thickness = (v: Values) => Math.min(100, Math.max(60, num(v.thickness) ?? 60))

/** Interlocking 60 / 80 / 100 mm: the format sets the thickness, which can still be changed on the report */
const interlockingFormat = (mm: string): LabFormat => {
  const base = crushFormat(`interlocking_${mm}mm`, {
    title: 'TEST RESULTS : Compressive Strength of Inter locking Tiles as per IS:15658-2006',
    groupText: (v) => `Compressive Strength of Inter locking Tiles ${thickness(v)} mm Thickness.`, location: (v) => `Inter Locking Tile(${thickness(v)}mm)`,
    area: '', iscode: '30 (For M-30)', n: 8, factor: (v) => tileFactor(thickness(v)),
    head: ['S. No.', 'Shape & Location', 'Size/Area of tiles mm2', 'Date of Testing', 'Crushing Load (KN)', 'Corrected Comp. Strength (N/mm2)', 'Ave. Corrected Comp. Strength (N/mm2)', 'As per IS Code 28 days comp. strength (N/mm2)'],
    withCollection: false, labels: { customer_details: 'Name of Department', source_location: 'Name of Work' },
  })
  return {
  ...base,
  defaults: (v) => ({ ...base.defaults({ ...v, thickness: v.thickness || mm }), thickness: mm }),
  selects: [{ key: 'thickness', label: 'Thickness (correction factor)', options: range(41).map((k): [string, string] => [String(59 + k), `${59 + k} mm (CF ${tileFactor(59 + k)})`]) }],
  fromDetails: (rows) => {
    const r = rows[0]
    if (!r) return {}
    const v: Values = { loc: str(r.location), area: str(r.size), test: str(r.date_of_testing) }
    if (nz(r.is_code_comp_strength)) v.iscode = str(r.is_code_comp_strength)
    let n = 0
    for (const k of range(8)) if (nz(r[`crushing_load_${k}`])) { n = k; v[`p${k}_load`] = str(r[`crushing_load_${k}`]) }
    if (n) v.n_spec = String(n)
    return v
  },
  }
}
const [interlocking60, interlocking80, interlocking100] = ['60', '80', '100'].map(interlockingFormat)

const kerb = crushFormat('kerb_stone', {
  title: 'TEST RESULTS', groupText: () => 'C.C : Compressive Strength', location: () => 'Kerb Stone', area: '22500', iscode: '20 (for CC M-20)', n: 6, factor: () => 1,
  head: ['S. No.', 'Location', 'Size of cubes mm2', 'Date of Collection', 'Date of testing', 'Load (KN)', 'Comp. Strength (N/mm2)', 'Avg. comp. strength (N/mm2)', 'As per IS Code 28 days comp. strength (N/mm2)'],
  withCollection: true,
})

const SAND_SIEVES: Array<[string, string]> = [['10', '100'], ['4.75', '90-100'], ['2.36', '85-100'], ['1.18', '75-100'], ['0.6', '60-79'], ['0.3', '12-40'], ['0.15', '0-10']]
const sand: LabFormat = {
  key: 'sand',
  labels: { reference_no: 'Reference letter No.', material_details: 'Material Identification with details', source_location: 'Name of Work', environment: 'Environmental conditions' },
  defaults: () => ({ g_total: '1000', g_remarks: 'Confirm in Grade-III' }),
  compute: (v) => gradation(v, 'g', SAND_SIEVES, 'g_total'),
  blocks: (v) => [gradationBlock('TEST RESULTS — Gradation of Fine Aggregate for RCC ( As per IS 2386 (Part-1): 1963 RA 2021)', v, 'g', SAND_SIEVES, 'g_total', 'Table-9')],
  fromDetails: (rows) => {
    const v: Values = {}
    rows.forEach((r, k) => { v[`g${k + 1}_w`] = str(r.weight_retained_in_gm) })
    if (rows[0] && str(rows[0].remarks)) v.g_remarks = str(rows[0].remarks)
    return v
  },
}

function gritFormat(key: string, size: string, sieves: Array<[string, string]>, gradTitle: string): LabFormat {
  return {
    key,
    labels: { reference_no: 'Reference letter No.', material_details: 'Material Identification with details', source_location: 'Name of Work', work_order_no: 'Work Order' },
    defaults: () => ({ g_total: '10000', g_remarks: 'with in limit' }),
    compute: (v) => gradation(v, 'g', sieves, 'g_total'),
    blocks: (v) => [
      {
        title: 'TEST RESULTS',
        head: [[t('S. No.'), t('Name Of Test'), t('Test Method'), t('Result'), t('Unit')]],
        rows: [[t('1'), t(`Impact value (${size} nominal Size)`, { left: true }), t('IS 2386 part 4:1963'), i('impact'), t('%')]],
      },
      gradationBlock(gradTitle, v, 'g', sieves, 'g_total', 'Table-7'),
    ],
  }
}
const grit10 = gritFormat('grit_10mm', '10mm', [['12.5', '100'], ['10', '85-100'], ['4.75', '0-20'], ['2.36', '0-5']], 'Gradation of 10 Nominal Size Coarse Graded Aggregate ( As per IS 2386 (Part-1): 1963 RA 2021)')
const grit20 = gritFormat('grit_20mm', '20mm', [['40', '100'], ['20', '90-100'], ['10', '25-55'], ['4.75', '0-10']], 'Gradation of 20 mm Graded Coarse Aggregate ( As per IS 2386 (Part-1):1963, RA 2021)')

/** A fixed list of tests with a result column */
function testListFormat(key: string, o: {
  title: string; labels?: LabFormat['labels']; head: string[]; order: Array<'no' | 'name' | 'method' | 'result' | 'unit' | 'limit'>
  tests: TestRow[]; defaults?: Values; pre?: (v: Values) => Block[]; footKey?: string
  fromDetails?: LabFormat['fromDetails']
}): LabFormat {
  return {
    key,
    labels: o.labels,
    defaults: () => ({ ...(o.defaults ?? {}) }),
    blocks: (v) => [
      ...(o.pre?.(v) ?? []),
      {
        title: o.title,
        footKey: o.footKey,
        head: [o.head.map((h) => t(h))],
        rows: o.tests.map((r): Row => o.order.flatMap((col): Cell[] => {
          switch (col) {
            case 'no': return r.no === undefined ? [] : [t(r.no)]
            case 'name': return [t(r.name, { left: true, bold: !r.key && !r.method })]
            case 'method': return r.method === undefined ? [] : [t(r.method, r.methodSpan ? { rs: r.methodSpan } : {})]
            case 'result': return [r.key ? i(r.key) : t('')]
            case 'unit': return [t(r.unit ?? '')]
            case 'limit': return [t(r.limit ?? '')]
          }
        })),
      },
    ],
    fromDetails: o.fromDetails,
  }
}

const WATER_TESTS: Array<[string, string, string, string, string]> = [
  ['pH', 'IS 3025 (P-11): 1983', '-', '6 min.', 'ph'],
  ['Chloride', 'IS 3025 (P-32): 1988', 'mg/l', '2000 (Max.)', 'chloride'],
  ['Sulphate', 'IS 3025 (P-24): 1986', 'mg/l', '400 (Max.)', 'sulphate'],
  ['Organic Matter', 'IS 3025 (P-18): 1984', 'mg/l', '200 (Max.)', 'organic'],
  ['Inorganic Matter', 'IS 3025 (P-18): 1984', 'mg/l', '3000 (Max.)', 'inorganic'],
  ['Total Suspended Solid', 'IS 3025 (P-17): 1984', 'mg/l', '2000 (Max.)', 'suspended'],
  ['Acidity', 'IS 3025 (P-22): 1986', 'ml', '5 (Max.)', 'acidity'],
  ['Alkalinity', 'IS 3025 (P-23): 1986', 'ml', '25 (Max.)', 'alkalinity'],
]
const water = testListFormat('water', {
  title: 'TEST RESULTS',
  labels: { material_details: 'Material Identification', source_location: 'Source / Location', sampled_by: 'Sampled by /Condition' },
  head: ['S. No.', 'Name of Test', 'Method of Test', 'Test Results', 'Unit', 'Specification IS 456 : 2000'],
  order: ['no', 'name', 'method', 'result', 'unit', 'limit'],
  tests: WATER_TESTS.map(([name, method, unit, limit], k) => ({ no: String(k + 1), name, method, unit, limit, key: `w${k + 1}` })),
  defaults: { conclusion: 'The above sample confirm as per IS Specification 456-2000{Clause:5.4}' },
  footKey: 'conclusion',
  fromDetails: (rows) => {
    const v: Values = {}
    for (const r of rows) {
      const name = str(r.name_of_test).toLowerCase()
      const k = WATER_TESTS.findIndex(([, , , , match]) => {
        if (match === 'ph') return /^p\.?h(\s|$)/.test(name)
        if (match === 'organic') return name.includes('organic') && !name.includes('inorganic')
        return name.includes(match)
      })
      if (k >= 0) v[`w${k + 1}`] = str(r.result)
    }
    return v
  },
})

/** Cement: one format per type (cement software.xlsx); setting time, soundness and consistency limits are the same for all */
const CEMENT_TYPES: Array<{ key: string; code: string; fineness: string; cs: [string, string, string] }> = [
  { key: 'cement_ppc', code: 'IS 1489 (Part 1) : 2015', fineness: 'Min. 300 m2/Kg', cs: ['16', '22', '33'] },
  { key: 'cement_opc_33', code: 'IS 269 : 2015', fineness: 'Min. 225 m2/Kg', cs: ['16', '22', '33'] },
  { key: 'cement_opc_43', code: 'IS 8112:2013', fineness: 'Min. 225 m2/Kg', cs: ['23', '33', '43'] },
  { key: 'cement_opc_53', code: 'IS 12269 : 2013', fineness: 'Min. 225 m2/Kg', cs: ['27', '37', '53'] },
]
const cements = CEMENT_TYPES.map(({ key, code, fineness, cs }) => testListFormat(key, {
  title: `TEST RESULTS ( As per ${code})`,
  labels: { material_details: 'Material Identification', source_location: 'Name of Work' },
  head: ['S. No.', 'Name Of Test', 'Method of test', 'Result', 'Unit', 'Limit As per Specification'],
  order: ['no', 'name', 'method', 'result', 'unit', 'limit'],
  tests: [
    { no: '1', name: 'Consistency', method: 'IS:4031(Part-4):1988', key: 'consistency', unit: '%', limit: '--' },
    { no: '2', name: 'Setting Time', method: 'IS:4031(Part-5):1988', methodSpan: 3 },
    { no: '', name: '(i) Initial', key: 'set_initial', unit: 'Min.', limit: 'Min. 30 Min' },
    { no: '', name: '(ii) Final', key: 'set_final', unit: 'Min.', limit: 'Max. 600 Min' },
    { no: '3', name: 'Fineness Test', method: '' },
    { no: '', name: '(i) Blain Air Permeability', method: 'IS:4031(Part-2):1999', key: 'fineness', unit: 'm2/Kg', limit: fineness },
    { no: '4', name: 'Soundness Test', method: '' },
    { no: '', name: '(i) Le-Chatelier Method', method: 'IS:4031(Part-3):1988', key: 'soundness', unit: 'mm', limit: 'Max. 10mm' },
    { no: '5', name: 'Comp. Strength (3 Days)', method: 'IS:4031(Part-6):1988', methodSpan: 3, key: 'cs3', unit: 'N/mm²', limit: `Min. ${cs[0]} N/mm²` },
    { no: '', name: 'Comp. Strength (7 Days)', key: 'cs7', unit: 'N/mm²', limit: `Min. ${cs[1]} N/mm²` },
    { no: '', name: 'Comp. Strength (28 Days)', key: 'cs28', unit: 'N/mm²', limit: `Min. ${cs[2]} N/mm²` },
  ],
}))

const acc = testListFormat('acc_block', {
  title: 'TEST RESULTS As per IS : 6441 (1972)',
  labels: { customer_details: 'Name & Address of Customer' },
  head: ['S. No.', 'Parameter', 'Method of Test', 'Unit', 'Result', 'Limits as Per IS 2185-Part 3 (1984)'],
  order: ['no', 'name', 'method', 'unit', 'result', 'limit'],
  tests: [
    { no: '1', name: 'Compressive Strength', method: 'IS 6441-Part 5 (1972)', unit: 'N/mm2', key: 'cs', limit: 'Min. 4.0' },
    { no: '2', name: 'Dry Density', method: 'IS 6441-Part 1 (1972)', unit: 'Kg/m3', key: 'density', limit: '551-650' },
    { no: '3', name: 'Drying Shrinkage', method: 'IS 6441-Part 2 (1972)', unit: '%', key: 'shrinkage', limit: 'Max. 0.05' },
  ],
  defaults: { sample: 'Sample 1 : Size (600X230X230)' },
  pre: () => [{ rows: [[i('sample', { left: true, wide: true })]] }],
})

/** Floor tiles: dimension readings per specimen, permitted variation, remarks */
function tileFormat(key: string, specimens: number, tests: Array<[string, string, boolean?]>): LabFormat {
  const roman = ['I', 'II', 'III', 'IV']
  return {
    key,
    labels: { material_details: 'Material Identification', sampled_by: 'Sampled by /Condition' },
    defaults: () => Object.fromEntries(tests.map((_, k) => [`t${k + 1}_rem`, 'Passed'])),
    blocks: () => [{
      title: 'Test Results',
      head: [
        [t('S. No.', { rs: 2 }), t('Parameter', { rs: 2 }), t('Dimension', { cs: specimens }), t('Permitted Variation', { rs: 2 }), t('Remarks', { rs: 2 })],
        roman.slice(0, specimens).map((r) => t(r)),
      ],
      rows: tests.map(([name, limit, single], k): Row => [
        t(String(k + 1)), t(name, { left: true }),
        ...(single ? [i(`t${k + 1}_1`, { cs: specimens })] : range(specimens).map((s) => i(`t${k + 1}_${s}`))),
        t(limit), i(`t${k + 1}_rem`),
      ]),
    }],
  }
}
// ---------------------------------------------------------------- mix designs (multi-page Excel reports)

const MIX_DEFAULTS: Values = { h_temperature: 'As per IS Standard', h_humidity: 'As per IS Standard', h_condition: 'O.K.', h_source: 'Sample supplied by the Client.' }
const MIX_ENV: [string, string] = ['a. Room Temp', 'b. Relative Humidity']
const MIX_NOTE1 = 'Results listed refer only to the tested samples and applicable parameters. Endorsement of Product is neither inferred nor implied.'

/** Property table rows: [S.No | Parameter | Result | Limit]; a limit can span the sub-rows below it */
type Prop = { no?: string; label: string; key?: string; limit?: string; span?: number; noLimit?: boolean }
const P = (no: string, label: string, key?: string, limit?: string, span?: number): Prop => ({ no, label, key, limit, span })
const sub = (label: string, key: string, limit?: string): Prop => ({ label, key, limit, noLimit: limit === undefined })
function propRows(props: Prop[]): Row[] {
  return props.map((p) => [
    t(p.no ?? ''), t(p.label, { left: true, bold: !p.key && !!p.no }), p.key ? i(p.key) : t(''),
    ...(p.noLimit ? [] : [t(p.limit ?? '', p.span ? { rs: p.span } : {})]),
  ])
}
/** Sub-rows (a) 40 mm … for one property, e.g. specific gravity of each aggregate */
const perAggregate = (no: string, label: string, keyPrefix: string, aggs: Array<[string, string]>, limit?: string): Prop[] => [
  { no, label, limit: limit ?? '', span: limit ? aggs.length + 1 : undefined },
  ...aggs.map(([a, name], k): Prop => ({ label: `(${String.fromCharCode(97 + k)}) ${name}`, key: `${keyPrefix}_${a}`, noLimit: !!limit })),
]

/** Blend of aggregates: % passing of each × its proportion, summed = combined grading */
function blendCompute(v: Values, sieves: Sieve3[], aggs: string[]): Values {
  const out: Values = {}
  let total = 0
  for (const a of aggs) total += num(v[`pr_${a}`]) ?? 0
  out.pr_total = fx(total)
  for (const k of sieveIds(v, 'ig', sieves)) {
    let sum = 0, any = false
    for (const a of aggs) {
      const pass = num(v[`ig${k}_${a}`]), p = num(v[`pr_${a}`])
      const x = pass !== null && p !== null ? (pass * p) / 100 : null
      out[`cg${k}_${a}`] = fx(x)
      if (x !== null) { sum += x; any = true }
    }
    out[`cg${k}`] = any ? fx(sum) : ''
  }
  return out
}
/** % passing of the blend against the specification limits, like the Excel "Combined % Passing" chart */
function gradingChart(title: string, sieves: Array<{ id: number; size: string; lo: string; hi: string }>, values: (id: number) => string | undefined, names = ['Lower', 'Upper', 'Combined Grading']): Block['chart'] {
  return () => ({
    title, yLabel: '% Passing', yMin: 0, yMax: 120, categories: sieves.map((s) => s.size),
    series: [
      { name: names[0], color: GRADING_COLORS.lower, points: sieves.map((s) => num(s.lo)) },
      { name: names[1], color: GRADING_COLORS.upper, points: sieves.map((s) => num(s.hi)) },
      { name: names[2], color: GRADING_COLORS.combined, points: sieves.map((s) => num(values(s.id))) },
    ],
  })
}

/** Mark blocks (by index) as starting a new printed page */
const withBreaks = (blocks: Block[], at: number[]): Block[] => blocks.map((b, k) => (at.includes(k) ? { ...b, pageBreak: true } : b))

function gradingBlocks(v: Values, o: { aggs: Array<[string, string]>; sieves: Array<[string, string, string]>; individual: string; combined: string; limitHead: string }): Block[] {
  const sieves = sieveList(v, 'ig', o.sieves)
  const refs = sieveRefs(v, 'ig', o.sieves)
  return [
    {
      heading: o.individual,
      head: [[t('S. No.'), t('Sieve size in mm'), ...o.aggs.map(([, n]) => t(`${n} % Passing`))]],
      refs,
      rows: sieves.map((s, k) => [t(String(k + 1)), s.sizeCell, ...o.aggs.map(([a]) => i(`ig${s.id}_${a}`))]),
    },
    {
      heading: o.combined,
      head: [
        [t('S. No.', { rs: 2 }), t('Sieve Size mm', { rs: 2 }), ...o.aggs.map(([, n]) => t(n)), t('Combined Grading', { rs: 2 }), t(o.limitHead, { cs: 2 })],
        [...o.aggs.map(() => t('Proportion (%)')), t('Lower'), t('Upper')],
      ],
      chart: (x, k) => gradingChart('Combined % Passing', sieves, (n) => k[`cg${n}`])?.(x, k) ?? null,
      refs: [null, ...refs],
      rows: [
        [t(''), t('Proportion', { left: true }), ...o.aggs.map(([a]) => i(`pr_${a}`)), c('pr_total'), t(''), t('')],
        ...sieves.map((s, k): Row => [t(String(k + 1)), s.sizeCell, ...o.aggs.map(([a]) => c(`cg${s.id}_${a}`)), c(`cg${s.id}`), s.loCell, s.hiCell]),
      ],
    },
  ]
}

/** Proctor points: OMC / MDD = moisture and density of the highest dry density */
function compactionCompute(v: Values): Values {
  const n = count(v, 'n_points', 4)
  let best: { mc: string; dd: number } | null = null
  for (const p of range(n)) {
    const dd = num(v[`dd${p}`])
    if (dd !== null && (!best || dd > best.dd)) best = { mc: v[`mc${p}`] ?? '', dd }
  }
  return { omc: best?.mc ?? '', mdd: best ? String(best.dd) : '' }
}
const compactionBlock = (v: Values, heading: string): Block => ({
  heading,
  chart: (x) => ({
    title: 'Moisture Content – Dry Density', yLabel: 'Maximum Dry Density (gm/cc)', xLabel: 'Optimum Moisture Content (%)',
    xValues: range(count(x, 'n_points', 4)).map((p) => num(x[`mc${p}`])),
    series: [{ name: 'Dry Density', color: GRADING_COLORS.lower, points: range(count(x, 'n_points', 4)).map((p) => num(x[`dd${p}`])) }],
  }),
  head: [[t('S. No.'), t('Particulars'), t('Unit'), ...range(count(v, 'n_points', 4)).map((p) => t(`Point ${p}`))]],
  rows: [
    [t('1'), t('Moisture Content', { left: true }), t('(%)'), ...range(count(v, 'n_points', 4)).map((p) => i(`mc${p}`))],
    [t('2'), t('Dry Density', { left: true }), t('(g/cc)'), ...range(count(v, 'n_points', 4)).map((p) => i(`dd${p}`))],
  ],
})

const mixHeader = (rows: Array<[string, string, boolean?]>): HeaderItem[] =>
  rows.map(([key, label, multiline]) => ({ key, label, multiline, ...(key === 'h_materials' ? { fallback: 'material_details' as StdField } : {}) }))

const GSB_AGGS: Array<[string, string]> = [['40', 'Aggregate (40 mm)'], ['20', 'Aggregate (20 mm)'], ['10', 'Aggregate (10 mm)'], ['sand', 'Sand']]
const GSB_SIEVES: Array<[string, string, string]> = [['53', '100', '100'], ['26.5', '55', '75'], ['4.75', '10', '30'], ['0.075', '0', '5']]
const gsb: LabFormat = {
  key: 'gsb_iii_mix',
  ulrSuffix: '/GSB-III',
  note1: MIX_NOTE1,
  subtitle: () => 'Mix Design of GSB-III',
  envLabels: MIX_ENV,
  header: mixHeader([
    ['customer_details', 'Name of Department'], ['agency_name', 'Name of Client'], ['reference_no', 'Letter Reference'],
    ['source_location', 'Name of Work'], ['h_source', 'Source'], ['h_materials', 'Material Identification', true],
    ['work_order_no', 'Work Order No.'], ['sample_date', 'Date of Sample Receipt'], ['sample_tested_date', 'Date of Sample Tested'],
    ['dispatch_date', 'Date of Issue'], ['h_method', 'Method of test'], ['h_condition', 'Condition of sample when Received'], ['environment', 'Environment condition'],
  ]),
  counts: [{ key: 'n_points', label: 'Compaction points', min: 3, max: 6 }],
  defaults: () => ({
    ...MIX_DEFAULTS, n_points: '4', h_method: 'As per MoRTH specification', pi: 'NPI',
    h_materials: 'Aggregate: 40mm (50 kg.)\nAggregate: 20mm (50 kg.)\nAggregate: 10mm (50 kg.)\nStone Dust Sand: 50 kg',
    pr_40: '35', pr_20: '25', pr_10: '22', pr_sand: '18',
  }),
  compute: (v) => ({ ...blendCompute(v, GSB_SIEVES, GSB_AGGS.map(([a]) => a)), ...compactionCompute(v) }),
  blocks: (v) => [
    {
      pageBreak: true,
      heading: '(A) Property of Aggregate',
      head: [[t('S. No.'), t('Parameter'), t('Result'), t('As per MoRTH Specification Table- 400-2')]],
      rows: propRows([
        P('1', 'Impact value (%)', 'impact', 'Max. 40 %'), P('2', 'Liquid Limit', 'll', 'Max. 25'), P('3', 'Plastic Index', 'pi', 'Max. 6'),
        ...perAggregate('4', 'Specific gravity', 'sg', [['40', '40 mm'], ['20', '20 mm'], ['10', '10 mm'], ['sand', 'Sand']]),
        ...perAggregate('5', 'Water Absorption', 'wa', [['40', '40 mm'], ['20', '20 mm'], ['10', '10 mm'], ['sand', 'Sand']], 'Max. 2 %'),
      ]),
    },
    ...withBreaks(gradingBlocks(v, { aggs: GSB_AGGS, sieves: GSB_SIEVES, individual: '(B) Grading of individual aggregates', combined: '(C) Combine grading (Percentage Passing)', limitHead: 'As per MoRTH specification Cumulative % by Weight of total aggregate passing Table 400-1' }), [1]),
    { ...compactionBlock(v, 'Moisture Content & Dry Density (Proctor)'), pageBreak: true },
    {
      heading: '(D) Moisture Content & Density of GSB-III',
      head: [[t('S. No.'), t('Particulars'), t('Result')]],
      rows: [
        [t('1'), t('Optimum Moisture Content % (OMC)', { left: true }), c('omc')],
        [t('2'), t('Maximum Dry Density (g/cc) (MDD)', { left: true }), c('mdd')],
        [t('3'), t('CBR Value at 98 % Dry Density', { left: true }), i('cbr')],
      ],
    },
  ],
}

const WMM_AGGS: Array<[string, string]> = [['40', 'Aggregate (40 mm)'], ['20', 'Aggregate (20 mm)'], ['10', 'Aggregate (10 mm)'], ['6', 'Aggregate (6 mm)'], ['dust', 'Stone Dust']]
const WMM_SIEVES: Array<[string, string, string]> = [['53', '100', '100'], ['45', '95', '100'], ['22.4', '60', '80'], ['11.2', '40', '60'], ['4.75', '25', '40'], ['2.36', '15', '30'], ['0.6', '8', '22'], ['0.075', '0', '5']]
const wmm: LabFormat = {
  key: 'wmm_mix',
  ulrSuffix: '/WMM',
  note1: MIX_NOTE1,
  subtitle: () => 'Mix Design of WMM',
  envLabels: MIX_ENV,
  header: mixHeader([
    ['customer_details', 'Name of Dept.'], ['agency_name', 'Name of Agency'], ['reference_no', 'Reference No.'], ['source_location', 'Name of work'],
    ['h_materials', 'Material Identification', true], ['work_order_no', 'Work Order No.'], ['h_source', 'Source of Material'],
    ['sample_date', 'Date of Sample Receipt'], ['sample_tested_date', 'Date of Sample Tested'], ['dispatch_date', 'Date of Issue'],
    ['h_method', 'Method of test'], ['h_condition', 'Condition of sample when Received'], ['environment', 'Environment condition'],
  ]),
  counts: [{ key: 'n_points', label: 'Compaction points', min: 3, max: 6 }],
  defaults: () => ({
    ...MIX_DEFAULTS, n_points: '4', h_method: 'As per MoRTH specification', pl: '--', pi: 'NPI', att_code: '-', att_pl: 'NPI', att_pi: 'NPI',
    h_materials: 'Aggregate: 40mm (50 kg.)\nAggregate: 20mm (50 kg.)\nAggregate: 10mm (50 kg.)\nCrushed Dust: 50 kg',
    pr_40: '28', pr_20: '19', pr_10: '18', pr_6: '20', pr_dust: '15',
  }),
  compute: (v) => ({ ...blendCompute(v, WMM_SIEVES, WMM_AGGS.map(([a]) => a)), ...compactionCompute(v) }),
  blocks: (v) => [
    {
      pageBreak: true,
      heading: '(A) Property of Aggregate',
      head: [[t('S. No.'), t('Parameter'), t('Result'), t('As per MORTH Specification Table- 400-12')]],
      rows: propRows([
        P('1', 'Impact value (%)', 'impact', 'Max. 30 %'), P('2', 'Elongation Index and Flakiness Index (Combined)', 'eifi', 'Max. 30%'),
        P('3', 'Liquid limit %', 'll', 'Max. 25%'), sub('Plastic Limit %', 'pl', ''), sub('Plasticity Index (PI) % (Stone Dust)', 'pi', 'Max. 6'),
        ...perAggregate('4', 'Specific gravity', 'sg', [['40', '40 mm'], ['20', '20 mm'], ['10', '10 mm'], ['6', '6 mm'], ['dust', 'Stone Dust']]),
        ...perAggregate('5', 'Water Absorption', 'wa', [['40', '40 mm'], ['20', '20 mm'], ['10', '10 mm'], ['6', '6 mm'], ['dust', 'Stone Dust']], 'Max. 2 %'),
      ]),
    },
    ...withBreaks(gradingBlocks(v, { aggs: WMM_AGGS, sieves: WMM_SIEVES, individual: '(B) Grading of individual aggregates', combined: '(C) Combine grading (Percentage Passing)', limitHead: 'As per MoRTH specification Cumulative % by Weight of total aggregate passing Table 400-13' }), [0]),
    { ...compactionBlock(v, 'Moisture Content & Dry Density (Proctor)'), pageBreak: true },
    {
      pageBreak: true,
      heading: '(D) Moisture Content & Density of WMM',
      head: [[t('S. No.'), t('Particulars'), t('Result')]],
      rows: [[t('1'), t('Optimum Moisture Content %', { left: true }), c('omc')], [t('2'), t('Density (gm/cc)', { left: true }), c('mdd')]],
    },
    {
      heading: "(E) Atterberg's limits of WMM",
      head: [[t('S. No.'), t('Code no of sample'), t('L.L (%)'), t('P.L (%)'), t('P.I (%)')]],
      rows: [[t('1'), i('att_code'), i('att_ll'), i('att_pl'), i('att_pi')]],
    },
  ],
}

// ---------------------------------------------------------------- GSB / WBM / WMM test reports
// One sample tested (not a mix design), as on the lab's sheets NCS 106304 / 106769 / 106635 / 104779 (GSB I–IV),
// 102310 / 107781 / 107055 (WBM I–III) and 107091 (WMM), Downloads 30 Dec 2026.

/** [name, method, result key, unit, specification] */
type AggTest = [string, string, string, string, string]
const AGG_TESTS: AggTest[] = [
  ['Liquid Limit (%)', 'IS 2720 P-5:1983', 'll', '%', 'Max.25'],
  ['Plastic limit (%)', 'IS 2720 P-5:1983', 'pl', '%', '-'],
  ['Plastic Index (%)', 'IS 2720 P-5:1983', 'pi', '%', 'Max. 6'],
  ['Impact Value', 'IS 2386 P-4:1983', 'impact', '%', 'Max. 40'],
  ['Optimum Moisture Content', 'IS 2720 P-8:1983', 'omc', '%', '---'],
  ['Maximum Dry Density', 'IS 2720 P-8:1983', 'mdd', 'g/cc', '---'],
  ['CBR at 98% dry density', 'IS 2720 P-16:1983', 'cbr', '%', 'Min 30%'],
]
const WMM_TESTS: AggTest[] = [
  ['Maximum Dry Density', 'IS 2720 P-8:1983', 'mdd', 'g/cc', '-'],
  ['Optimum Moisture Content', 'IS 2720 P-8:1983', 'omc', '%', '-'],
  ['CBR at 98% dry density', 'IS 2720 P-16:1983', 'cbr', '%', 'Min 30%'],
  ['Impact Value', 'IS 2386 P-4:1983', 'impact', '%', 'Max. 40'],
  ['Liquid limit', 'IS 2720 P-5:1985', 'll', '%', '25 Max.'],
  ['Plastic limit', 'IS 2720 P-5:1985', 'pl', '%', '-'],
  ['Plasticity Index', 'IS 2720 P-5:1985', 'pi', '%', '6 Max.'],
]
const AGG_TEST_DEFAULTS: Values = { pl: 'NPI', pi: 'NPI' }
const AGG_SPEC_HEAD = 'As per MORTH Specification Table- 400-2'

function aggTestBlock(o: { title?: string; heading?: string; tests: AggTest[]; unit?: boolean; specHead: string }): Block {
  return {
    title: o.title,
    heading: o.heading,
    head: [[t('S. No.'), t('Parameter'), t('Method Of Test'), t('Result'), ...(o.unit ? [t('Unit')] : []), t(o.specHead)]],
    rows: o.tests.map(([name, method, key, unit, spec], k): Row => [t(String(k + 1)), t(name, { left: true }), t(method), i(key), ...(o.unit ? [t(unit)] : []), t(spec)]),
  }
}

const GSB_TEST_LABELS: LabFormat['labels'] = {
  customer_details: 'Name of Dept.', reference_no: 'Reference letter No.', material_details: 'Material Identification',
  source_location: 'Name of Work', work_order_no: 'Work Order No.', sampled_by: 'Sampled by / Condition',
}

/** GSB grade: Part A tests; Part B (page 2) the combined grading as % passing, typed as on the sheet, with its chart */
function gsbTestFormat(grade: string, sieves: Sieve3[]): LabFormat {
  return {
    key: `gsb_${grade.toLowerCase()}`,
    ulrSuffix: `/GSB-${grade}`,
    note1: MIX_NOTE1,
    labels: GSB_TEST_LABELS,
    defaults: () => ({ ...AGG_TEST_DEFAULTS }),
    blocks: (v) => {
      const list = sieveList(v, 'gp', sieves)
      return [
        aggTestBlock({ heading: '(A) Property of Aggregate', tests: AGG_TESTS, specHead: AGG_SPEC_HEAD }),
        {
          pageBreak: true,
          heading: '( B ) Grading ( Percentage Passing )',
          head: [
            [t('S.No', { rs: 2 }), t('Sieve Size mm', { rs: 2 }), t('Combined Grading', { rs: 2 }), t(`Grade table ( 400-1) G-${grade}`, { cs: 2 })],
            [t('Lower'), t('Upper')],
          ],
          refs: sieveRefs(v, 'gp', sieves),
          rows: list.map((s, k): Row => [t(String(k + 1)), s.sizeCell, i(`gp${s.id}`), s.loCell, s.hiCell]),
          chart: (x) => gradingChart('Combined % Passing', sieveList(x, 'gp', sieves), (id) => x[`gp${id}`])?.(x, {}) ?? null,
        },
      ]
    },
  }
}
const gsbI = gsbTestFormat('I', [['75', '100', '100'], ['53', '80', '100'], ['26.5', '55', '90'], ['9.5', '35', '65'], ['4.75', '25', '55'], ['2.36', '20', '40'], ['0.425', '10', '15'], ['0.075', '0', '5']])
const gsbII = gsbTestFormat('II', [['53', '100', '100'], ['26.5', '70', '100'], ['9.5', '50', '80'], ['4.75', '40', '65'], ['2.36', '30', '50'], ['0.425', '10', '15'], ['0.075', '0', '5']])
const gsbIII = gsbTestFormat('III', [['53', '100', '100'], ['26.5', '55', '75'], ['4.75', '10', '30'], ['0.075', '0', '5']])
const gsbIV = gsbTestFormat('IV', [['53', '100', '100'], ['26.5', '50', '80'], ['4.75', '15', '35'], ['0.075', '0', '5']])

/** Sieve analysis by weight: weight retained of the 10 kg sample → % retained, cumulative %, passing % */
function weightGradingBlock(v: Values, o: { heading: string; sieves: Sieve3[]; rangeHead: string; lo?: string; hi?: string; remarks: string }): Block {
  const list = sieveList(v, 'g', o.sieves)
  return {
    heading: o.heading,
    head: [
      [t('IS sieve size (mm)', { rs: 2 }), t('Weight retained in (gm)', { rs: 2 }), t('Weight retained in (%)', { rs: 2 }), t('Cum. weight retained in (%)', { rs: 2 }), t('Passing (%)', { rs: 2 }), t(o.rangeHead, { cs: 2 }), t('Remarks', { rs: 2 })],
      [t(o.lo ?? 'Lower'), t(o.hi ?? 'Higher')],
    ],
    refs: sieveRefs(v, 'g', o.sieves),
    rows: list.map((s, k): Row => [s.sizeCell, i(`g${s.id}_w`), c(`g${s.id}_pct`), c(`g${s.id}_cum`), c(`g${s.id}_pass`), s.loCell, s.hiCell, ...(k === 0 ? [i(o.remarks, { rs: list.length })] : [])]),
  }
}

const WBM_LABELS: LabFormat['labels'] = {
  agency_name: 'Name of Agency.', reference_no: 'Reference letter No.', material_details: 'Material Identification',
  source_location: 'Source / Location', sampled_by: 'Sampled by/Condition of Sample',
}

/** WBM grade: the tests and the sieve analysis on one page */
function wbmTestFormat(grade: string, sieves: Sieve3[], heading: string, rangeHead: string): LabFormat {
  return {
    key: `wbm_${grade.toLowerCase()}`,
    labels: WBM_LABELS,
    defaults: () => ({ ...AGG_TEST_DEFAULTS, g_total: '10000', g_remarks: 'Conforming' }),
    compute: (v) => gradation(v, 'g', sieves, 'g_total'),
    blocks: (v) => [
      aggTestBlock({ title: 'Test Results', tests: AGG_TESTS, specHead: AGG_SPEC_HEAD }),
      weightGradingBlock(v, { heading, sieves, rangeHead, remarks: 'g_remarks' }),
    ],
  }
}
// WBM Grade-I sieves and limits as on NCS 102310
const wbmI = wbmTestFormat('I', [['75', '100', '100'], ['63', '90', '100'], ['53', '25', '75'], ['45', '0', '15'], ['22.4', '0', '5']],
  'Particle size distribution aggregate Total Wt. =10 Kg   (WBM-Grade-I)', 'Range as per IS MORTH Table No. 400-9')
const wbmII = wbmTestFormat('II', [['90', '100', '100'], ['63', '90', '100'], ['53', '25', '75'], ['45', '0', '15'], ['22.4', '0', '5']],
  'Combined grading ( Percentage Passing )', 'As per IRC-19:2005 specification Cumulative % by Weight of total aggregate passing Grade II')
const wbmIII = wbmTestFormat('III', [['63', '100', '100'], ['53', '95', '100'], ['45', '65', '90'], ['22.4', '0', '10'], ['11.2', '0', '5']],
  'Combined grading ( Percentage Passing )', 'As per IRC-19:2005 specification Cumulative % by Weight of total aggregate passing Grade III')

/** WMM: tests and gradation of the 10 kg sample on page 1, the grading chart on page 2 */
const wmmTest: LabFormat = {
  key: 'wmm_test',
  ulrSuffix: '/WMM',
  labels: { customer_details: 'Name of Dept.', reference_no: 'Reference letter No.', material_details: 'Material Identification with details', source_location: 'Name of Work', work_order_no: 'Work Order No.' },
  defaults: () => ({ ...AGG_TEST_DEFAULTS, g_total: '10000', g_remarks: 'Ok' }),
  compute: (v) => gradation(v, 'g', WMM_SIEVES, 'g_total'),
  blocks: (v) => [
    aggTestBlock({ title: 'Test Results', tests: WMM_TESTS, unit: true, specHead: 'Specification (MORTH)' }),
    weightGradingBlock(v, { heading: 'WMM Gradation of Agg. Wt 10.0 kg (As per Morth Table No 400-13)', sieves: WMM_SIEVES, rangeHead: 'Grading As per Morth Section table No 400-13', lo: 'Min', hi: 'Max', remarks: 'g_remarks' }),
    { pageBreak: true, chart: (x, k) => gradingChart('Combined % Passing', sieveList(x, 'g', WMM_SIEVES), (id) => k[`g${id}_pass`])?.(x, k) ?? null },
  ],
}

const BM_AGGS: Array<[string, string]> = [['20', 'Agg. (20mm)'], ['10', 'Aggregate (10mm)'], ['sand', 'Sand']]
const BM_SIEVES: Array<[string, string, string]> = [['26.5mm', '100', '100'], ['19mm', '90', '100'], ['13.2mm', '56', '88'], ['4.75mm', '16', '36'], ['2.36 mm', '4', '19'], ['300 micron', '2', '10'], ['75 micron', '0', '8']]
const bm2: LabFormat = {
  key: 'bm_ii_mix',
  subtitle: () => 'Mix Design of BM-II',
  envLabels: MIX_ENV,
  header: mixHeader([
    ['customer_details', 'Name of Client'], ['agency_name', 'Name of Agency'], ['reference_no', 'Letter Reference'], ['source_location', 'Name of Work'],
    ['h_source', 'Source'], ['h_materials', 'Material Identification', true], ['work_order_no', 'Work Order No.'],
    ['sample_date', 'Date of Sample Receipt'], ['sample_tested_date', 'Date of Sample Testing'], ['dispatch_date', 'Date of Issue'],
    ['h_method', 'Method of test'], ['h_condition', 'Condition of sample when Received'], ['environment', 'Environment condition'],
  ]),
  defaults: () => ({
    ...MIX_DEFAULTS, h_method: 'As per MORTH specification Revision- V', n_cdm: '4', bit_type: 'VG-30', b_duct: 'Not Rupture',
    h_materials: 'Aggregate: 20mm (50 kg.)\nAggregate: 10mm (50 kg.)\nStone Dust: 50 kg\nBitumen VG-30',
    pr_20: '50', pr_10: '30', pr_sand: '20', ap_20: '48', ap_10: '29', ap_bit: '3.4', ap_sand: '19.6',
  }),
  compute: (v) => {
    const out = blendCompute(v, BM_SIEVES, BM_AGGS.map(([a]) => a))
    const parts = ['ap_20', 'ap_10', 'ap_bit', 'ap_sand'].map((k) => num(v[k]))
    out.ap_total = parts.some((x) => x !== null) ? fx(parts.reduce<number>((a, b) => a + (b ?? 0), 0)) : ''
    out.cdm_avg = fx(avg(rowIds(v, 'n_cdm', 4).map((k) => num(v[`cdm${k}`]))), 3)
    return out
  },
  blocks: (v) => [
    {
      pageBreak: true,
      title: 'Mix Design of Bituminous Macadam',
      before: ['INTRODUCTION', 'Mix design Procedure for Bitumen Macadam (BM) is largely a Matter of Selecting and Proportioning Materials to obtain the desired Properties in the Finished Construction. Method of Mix Design is adopted for achieving the above objective.'],
      heading: '(A) Grading Composition of Bituminous Macadam: (grading-2) as per MoRTH',
      head: [[t('S. No.'), t('Sieve Size'), t('As per MORTH specification Cumulative % by Weight of total aggregate passing Table 500-7')]],
      refs: sieveRefs(v, 'ig', BM_SIEVES),
      rows: sieveList(v, 'ig', BM_SIEVES).map((s, k) => [t(String(k + 1)), s.sizeCell, t(s.lo === s.hi ? s.lo : `${s.lo}-${s.hi}`)]),
    },
    {
      heading: '(B) Property of Coarse Aggregate',
      head: [[t('S. No.'), t('Parameter'), t('Result'), t('As per MORTH Specification')]],
      rows: propRows([
        P('1', 'Impact value (%) 20mm', 'impact', 'Max. 30 %'), P('2', 'Elongation Index and Flakiness Index (Combined)', 'eifi', 'Max. 35%'),
        P('3', 'Stripping', 'stripping', 'Min. 95% Retained Coating.'),
        ...perAggregate('4', 'Water absorption', 'wa', [['20', '20 mm'], ['10', '10 mm'], ['sand', 'Sand']], 'Max. 2%'),
        ...perAggregate('5', 'Specific gravity', 'sg', [['20', '20 mm'], ['10', '10 mm'], ['sand', 'Sand']]),
      ]),
    },
    {
      pageBreak: true,
      heading: `(B.1) Bitumen (${v.bit_type || 'VG-30'}) Test Result`,
      head: [[t('S. No.'), t('Name of Test'), t('Observation'), t('Requirement As per IS: 73')]],
      rows: propRows([
        P('(a)', 'Penetration Value in mm', 'b_pen', 'Min 45'), P('(b)', 'Specific Gravity', 'b_sg', '--'), P('(c)', 'Ductility, Value in mm', 'b_duct', 'Min. 40'),
        P('(d)', 'Softening Point, Value in ºC', 'b_soft', 'Min. 47'), P('(e)', '(a) Kinematic Viscosity (cSt)', 'b_kin', 'Min. 350'), P('', '(b) Absolute Viscosity (Poise)', 'b_abs', '2400-3600'),
      ]),
    },
    {
      ...gradingBlocks(v, { aggs: BM_AGGS, sieves: BM_SIEVES, individual: '(C) Selection of aggregates to be used in the mix', combined: '', limitHead: '' })[0],
      before: ['The aggregate of nominal size 20mm, 10mm and Sand are blended in suitable proportions to satisfy the selected grading. The percentage of each type of aggregates depends on the individual gradation; the grading of individual aggregates are given below:'],
    },
    {
      ...gradingBlocks(v, { aggs: BM_AGGS, sieves: BM_SIEVES, individual: '', combined: '(D) Determination of proportion of each type of aggregates — Combined Grading Percentage Passing', limitHead: 'Selected MORTH limits' })[1],
      before: [(x) => `The proportioning of various size of aggregates is done by trial and error method from grading of individual types of aggregates; the blend proportion are ${x.pr_20 || '—'}% : ${x.pr_10 || '—'}% : ${x.pr_sand || '—'}%. The combined grading along with limits of selected grading is given below:`],
    },
    {
      pageBreak: true,
      heading: '(E) Aggregate proportion of Bituminous Macadam',
      head: [[t('Grit Size'), t('Grit 20 mm'), t('Grit 10 mm'), t(`Bitumen (${v.bit_type || 'VG-30'})`), t('Sand'), t('Total')]],
      rows: [[t('%'), i('ap_20'), i('ap_10'), i('ap_bit'), i('ap_sand'), c('ap_total')]],
      after: [(x) => `(F) Type of Bitumen : ${x.bit_type || ''}`],
    },
    {
      heading: '(G) CDM of Bituminous Macadam',
      head: [[t('S. No.'), t(`CDM At ${v.ap_bit || '—'} % (Bitumen ${v.bit_type || 'VG-30'}) (gm/cc)`), t('Avg. Density (gm/cc)')]],
      refs: listRefs(rowIds(v, 'n_cdm', 4), 'n_cdm', 4),
      rows: rowIds(v, 'n_cdm', 4).map((k, at, all) => [t(String(at + 1)), i(`cdm${k}`), ...(at === 0 ? [c('cdm_avg', { rs: all.length })] : [])]),
    },
  ],
}

/** M-30 gradation tables: weight retained → %, cumulative, passing; IS lower / higher limits */
function m30Grad(title: string, prefix: string, sieves: Array<[string, string, string]>, v: Values): Block {
  const list = sieveList(v, prefix, sieves)
  return {
    heading: title.replace('{total}', v[`${prefix}_total`] || '—'),
    chart: (x, k) => gradingChart('% Passing', list, (n) => k[`${prefix}${n}_pass`], ['Lower', 'Higher', 'Passing (%)'])?.(x, k) ?? null,
    head: [
      [t('IS sieve size (mm)', { rs: 2 }), t('Weight retained in (gm)', { rs: 2 }), t('Weight retained in (%)', { rs: 2 }), t('Cum. weight retained in (%)', { rs: 2 }), t('Passing (%)', { rs: 2 }), t('Range as per IS', { cs: 2 }), t('Remarks', { rs: 2 })],
      [t('Lower'), t('Higher')],
    ],
    refs: sieveRefs(v, prefix, sieves),
    rows: list.map((s, k): Row => [s.sizeCell, i(`${prefix}${s.id}_w`), c(`${prefix}${s.id}_pct`), c(`${prefix}${s.id}_cum`), c(`${prefix}${s.id}_pass`), s.loCell, s.hiCell, ...(k === 0 ? [i(`${prefix}_remarks`, { rs: list.length })] : [])]),
  }
}
const FA_SIEVES: Array<[string, string, string]> = [['10', '100', '100'], ['4.75', '90', '100'], ['2.36', '75', '100'], ['1.18', '55', '90'], ['0.6', '35', '59'], ['0.3', '8', '30'], ['0.15', '0', '12']]
const C10_SIEVES: Array<[string, string, string]> = [['12.5', '100', '100'], ['10', '85', '100'], ['4.75', '0', '20'], ['2.36', '0', '5']]
const C20_SIEVES: Array<[string, string, string]> = [['40', '100', '100'], ['20', '85', '100'], ['10', '0', '20'], ['4.75', '0', '5']]
/** All-in aggregate sieves: % passing of each aggregate from its own table (above its largest sieve: 100) */
const AI_SIEVES: Array<{ size: string; lo: string; hi: string; fa: string; c10: string; c20: string }> = [
  { size: '40', lo: '100', hi: '100', fa: '100', c10: '100', c20: 'c201_pass' },
  { size: '20', lo: '95', hi: '100', fa: '100', c10: '100', c20: 'c202_pass' },
  { size: '4.75', lo: '30', hi: '50', fa: 'fa2_pass', c10: 'c103_pass', c20: 'c204_pass' },
  { size: '0.6', lo: '10', hi: '35', fa: 'fa5_pass', c10: '', c20: '' },
  { size: '0.15', lo: '0', hi: '6', fa: 'fa7_pass', c10: '', c20: '' },
]
const AI_LIMITS = AI_SIEVES.map((s): Sieve3 => [s.size, s.lo, s.hi])
/** A sieve the lab added: the three weighted values are typed */
const AI_TYPED = { fa: '', c10: '', c20: '' }
const m30: LabFormat = {
  key: 'm30_mix',
  subtitle: (v) => `CONCRETE MIX DESIGN ${v.grade || 'M-30'} ( REF STANDARD- IS -456: 2000 & IS:10262-2019 )`,
  header: mixHeader([
    ['customer_details', 'Name of Department'], ['agency_name', 'Name of Client'], ['reference_no', 'Letter Reference'], ['source_location', 'Name of Work'],
    ['sampled_by', 'Sampled by /Condition of Sample'], ['h_materials', 'Material Identification', true], ['sample_date', 'Date of Sample Receipt'],
    ['sample_tested_date', 'Date of Sample Testing'], ['dispatch_date', 'Date of Issue'], ['work_order_no', 'Work order No.'],
  ]),
  extras: [{ key: 'grade', label: 'Grade of concrete', after: 'material_details' }, { key: 'cement_brand', label: 'Cement', after: 'material_details' }],
  defaults: () => ({
    grade: 'M-30', fck: '30', cement_brand: 'Wonder Cement (43g OPC)', fa_type: 'M- Sand', ca_type: 'Crusher produced',
    h_materials: 'Aggregate: 20mm (50 kg.)\nAggregate: 10mm (50 kg.)\nFine Aggregate: M- Sand 50 kg\nCement: 1 Bag (50 kg.)\nWonder Cement (43g OPC)\nAdmixture Sika NS4',
    fm20: '-', fm10: '-', fmfa: '-', imp_fa: '-',
    fa_total: '5000', c10_total: '10000', c20_total: '10000', fa_remarks: 'Conforming', c10_remarks: 'Conforming', c20_remarks: 'Conforming',
    ai_fa: '40', ai_10: '28', ai_20: '32',
    max_agg: '20 mm', slump_req: '25-75 mm (Pumpable)', qc: 'Good', exposure: 'Moderate', fm_c: '0', fm_f: '0',
    t_factor: '1.65', s_dev: '5', wc_max: '0.45', water_table: '186', sand_pct: '40', water: '164', wc: '0.40', cement_min: '300',
    adm_pct: '0.95', bag: '50',
  }),
  compute: (v) => {
    const out: Values = { ...gradation(v, 'fa', FA_SIEVES, 'fa_total'), ...gradation(v, 'c10', C10_SIEVES, 'c10_total'), ...gradation(v, 'c20', C20_SIEVES, 'c20_total') }
    const val = (k: string) => (k === '100' ? 100 : num(out[k] ?? v[k]))
    // All-in aggregate: weighted passing; sieves an aggregate was not graded on are typed (weighted) values
    const pr = { fa: num(v.ai_fa), c10: num(v.ai_10), c20: num(v.ai_20) }
    out.ai_total = fx((pr.fa ?? 0) + (pr.c10 ?? 0) + (pr.c20 ?? 0))
    for (const id of sieveIds(v, 'ai', AI_SIEVES)) {
      const s = AI_SIEVES[id - 1] ?? AI_TYPED
      let sum = 0, any = false
      for (const a of ['fa', 'c10', 'c20'] as const) {
        const typed = s[a] === ''
        const x = typed ? num(v[`ai${id}_${a}`]) : (() => { const p = val(s[a]); return p !== null && pr[a] !== null ? (p * (pr[a] as number)) / 100 : null })()
        if (!typed) out[`ai${id}_${a}`] = fx(x)
        if (x !== null) { sum += x; any = true }
      }
      out[`ai${id}`] = any ? fx(sum) : ''
    }
    // Copies of test data used in the design
    Object.assign(out, { d_sgc: v.c_sg ?? '', d_imp: v.imp20 ?? '', d_sg20: v.sg20 ?? '', d_sg10: v.sg10 ?? '', d_sgfa: v.sgfa ?? '', d_wa20: v.wa20 ?? '', d_wa10: v.wa10 ?? '', d_wafa: v.wafa ?? '' })
    const fck = num(v.fck), tf = num(v.t_factor), sd = num(v.s_dev)
    out.target = fck !== null && tf !== null && sd !== null ? fx(fck + tf * sd) : ''
    const water = num(v.water), wc = num(v.wc), sgc = num(v.c_sg)
    const cement = water !== null && wc ? water / wc : null
    out.cement = fx(cement, 0)
    const min = num(v.cement_min)
    out.cement_check = cement !== null && min !== null ? (cement >= min ? `${fx(cement, 0)} Kg/m3 is greater than ${min} Kg/m3, Hence O.K.` : `${fx(cement, 0)} Kg/m3 is less than ${min} Kg/m3 — increase cement`) : ''
    // IS 10262 volumes per m3 of concrete
    const volCement = cement !== null && sgc ? cement / sgc / 1000 : null
    const volWater = water !== null ? water / 1000 : null
    const volAgg = volCement !== null && volWater !== null ? 1 - (volCement + volWater) : null
    Object.assign(out, { vol_a: '1', vol_b: fx(volCement, 3), vol_c: fx(volWater, 3), vol_d: fx(volAgg, 3) })
    const mass = (sg: string | undefined, p: number | null) => { const g = num(sg); return volAgg !== null && g !== null && p !== null ? (volAgg * 1000 * g * p) / 100 : null }
    const msand = mass(v.sgfa, pr.fa), m10 = mass(v.sg10, pr.c10), m20 = mass(v.sg20, pr.c20)
    const adm = num(v.adm_pct)
    Object.assign(out, {
      tm_water: fx(water, 0), tm_cement: fx(cement, 0), tm_sand: fx(msand), tm_10: fx(m10), tm_20: fx(m20), tm_adm: fx(cement !== null && adm !== null ? (cement * adm) / 100 : null, 3),
    })
    const a7 = avg([1, 2, 3].map((k) => num(v[`cs7_${k}`]))), a28 = avg([1, 2, 3].map((k) => num(v[`cs28_${k}`])))
    out.avg7 = fx(a7)
    out.avg28 = fx(a28)
    // Per bag of cement
    const bag = num(v.bag)
    const f = bag !== null && cement ? bag / cement : null
    const per = (x: number | null) => fx(f !== null && x !== null ? x * f : null)
    Object.assign(out, { bg_water: per(water), bg_cement: fx(bag, 0), bg_sand: per(msand), bg_10: per(m10), bg_20: per(m20), bg_adm: fx(bag !== null && adm !== null ? (bag * adm) / 100 : null, 3) })
    return out
  },
  blocks: (v) => {
    const grade = v.grade || 'M-30'
    const two = (label: string, cell: Cell, unit = ''): Row => [t(label, { left: true }), cell, t(unit)]
    const trialHead = (title: string): Row[] => [
      [t('S. No.', { rs: 2 }), t(title, { cs: 7 }), t('7/28 days compressive strength (N/mm²)', { cs: 3 }), t('Avg. 7/28 days comp. Str. (N/mm²)', { rs: 2 })],
      [t('Water (liter)'), t('Cement (Kg)'), t('M-Sand (Kg)'), t('10 mm (kg)'), t('20mm (Kg)'), t(`Admixture @ ${v.adm_pct || '—'} % Wt. of Cement (Lit)`), t('Slump'), t('1'), t('2'), t('3')],
    ]
    const trialRows = (p: string): Row[] => [
      [t('7 days'), c(`${p}_water`, { rs: 2 }), c(`${p}_cement`, { rs: 2 }), c(`${p}_sand`, { rs: 2 }), c(`${p}_10`, { rs: 2 }), c(`${p}_20`, { rs: 2 }), c(`${p}_adm`, { rs: 2 }), i('slump', { rs: 2 }), i('cs7_1'), i('cs7_2'), i('cs7_3'), c('avg7')],
      [t('28 days'), i('cs28_1'), i('cs28_2'), i('cs28_3'), c('avg28')],
    ]
    return [
      {
        heading: '1. Method of test',
        rows: [
          [t('IS:2386 (Pt-1,3,4), IS:516, IS:4031, IS:8112 (Pt-4,5,6 & 11), IS: 10262: 2019, IS:9013-1978 Reaf. 2017 SP-23', { cs: 2, left: true })],
          ...['Water cement ratio.', 'Aggregate cement ratio.', 'Properties of aggregate.', 'Maximum size of aggregate.', 'Workability of green concrete', 'Method of placing', 'Compaction.', 'Curing of concrete']
            .map((x, k): Row => [t(String(k + 1)), t(x, { left: true })]),
        ],
        after: ['Design of concrete mix is a complex task because of vast variation in properties of constituent materials. Design of mix requires complete knowledge of constituent materials. The mix designer should be well versed with the properties of constituent materials and also what deviations are possible at site.'],
      },
      {
        pageBreak: true,
        heading: '2. INFORMATION REGARDING WORK',
        rows: [
          [t(`The work includes design of ${grade} grade concrete mix from the cement, aggregate and admixture supplied by the Client. The brief description of material is as given below.`, { cs: 2, left: true })],
          [t('Brief specification of material supplied by the client.', { cs: 2, bold: true })],
          [t('Sand'), i('fa_type', { left: true })],
          [t('Coarse aggregate'), i('ca_type', { left: true })],
          [t('Following tests on aggregate were conducted in NCS laboratory to assess its properties', { cs: 2, bold: true })],
          ...['Specific gravity.', 'Water absorption.', 'Particle size distribution of fine aggregate.', 'Particle size distribution of coarse aggregate.', 'Particle size distribution on mixed aggregate with respect to their chosen proportions.']
            .map((x, k): Row => [t(String(k + 1)), t(x, { left: true })]),
          [t('3. SCOPE OF WORK', { bold: true }), t('Design proportions of various ingredients of concrete as per IS: 10262-2019 to achieve the desired target strength and conducting following tests on Aggregate and concrete to assess its suitability for intended purpose.', { left: true })],
          ...['Specific gravity of fine aggregate.', 'Water absorption of fine aggregate.', 'Particle size distribution of fine aggregate.', 'Specific gravity of coarse aggregate.', 'Water absorption of coarse aggregate.', 'Particle size distribution of coarse aggregate, individual and combined.', 'Particle size distribution of all in one aggregate.', 'Slump test.', '7/28 days compressive strength']
            .map((x, k): Row => [t(String(k + 1)), t(x, { left: true })]),
          [t('The result obtained as per IS 2386 are presented in Table-1, Table-2, Table-3. Trial mixes are tabulated along with test on green and set concrete in Table-5.', { cs: 2, left: true })],
        ],
      },
      {
        pageBreak: true,
        heading: `1. Cement : ${v.cement_brand || ''} — TEST RESULTS ( As per IS 8112:2013)`,
        head: [[t('S. No.'), t('Name Of Test'), t('Method of test'), t('Result'), t('Unit'), t('Limit As per Specification')]],
        rows: [
          [t('1'), t('Specific Gravity', { left: true }), t('IS:4031(Part-11):1988'), i('c_sg'), t('-'), t('-')],
          [t('2'), t('Consistency', { left: true }), t('IS:4031(Part-4):1988'), i('c_cons'), t('%'), t('-')],
          [t('3'), t('Setting Time', { left: true, bold: true }), t('IS:4031(Part-5):1988', { rs: 3 }), t(''), t(''), t('')],
          [t(''), t('(i) Initial', { left: true }), i('c_init'), t('Min.'), t('Min. 30')],
          [t(''), t('(ii) Final', { left: true }), i('c_final'), t('Min.'), t('Max. 600')],
          [t('4'), t('Fineness Test', { left: true, bold: true }), t(''), t(''), t(''), t('-')],
          [t(''), t('(i) Blain Air Permeability', { left: true }), t('IS:4031(Part-2):1999'), i('c_fine'), t('m2/Kg'), t('Min. 300 m2/Kg')],
          [t('5'), t('Soundness Test', { left: true, bold: true }), t(''), t(''), t(''), t('')],
          [t(''), t('(i) Le-Chatelier Method', { left: true }), t('IS:4031(Part-3):1988'), i('c_sound'), t('mm'), t('Max. 10mm')],
          [t('6'), t('Comp. Strength (7 Days)', { left: true }), t('IS:4031(Part-6):1988', { rs: 2 }), i('c_cs7'), t('N/mm²'), t('Min. 33 N/mm²')],
          [t(''), t('Comp. Strength (28 Days)', { left: true }), i('c_cs28'), t('N/mm²'), t('Min. 43 N/mm²')],
        ],
      },
      {
        heading: '2. PHYSICAL PROPERTIES OF AGGREGATES (COARSE/FINE)',
        head: [[t('S. No.'), t('Name Of Test'), t('Method of test'), t('20mm'), t('10mm'), t('M- Sand'), t('Requirement')]],
        rows: [
          [t('a'), t('Specific Gravity', { left: true }), t('As Per IS :2386 pt-3'), i('sg20'), i('sg10'), i('sgfa'), t('')],
          [t('b'), t('Impact Value (%)', { left: true }), t('As Per IS :2386 pt-4'), i('imp20'), i('imp10'), i('imp_fa'), t('Max. 30')],
          [t('c'), t('Water Absorption (%)', { left: true }), t('As Per IS :2386 pt-3'), i('wa20'), i('wa10'), i('wafa'), t('')],
          [t('d'), t('Free Surface Moisture (%)', { left: true }), t('As Per IS :2386 pt-3'), i('fm20'), i('fm10'), i('fmfa'), t('')],
        ],
      },
      { ...m30Grad('Table No-1 : Particle size distribution of fine aggregate Total Wt. = {total} gm (Range as per IS Zone-II)', 'fa', FA_SIEVES, v), pageBreak: true },
      { ...m30Grad('Table No-2 : Particle size distribution of 10mm coarse aggregate Total Wt. = {total} gm', 'c10', C10_SIEVES, v) },
      { ...m30Grad('Table No-3 : Particle size distribution of 20mm coarse aggregate Total Wt. = {total} gm', 'c20', C20_SIEVES, v), pageBreak: true },
      {
        heading: 'Table No-4 : All-in-Aggregate Total (20mm, 10mm, Sand)',
        chart: (x, k) => gradingChart('% Passing', sieveList(x, 'ai', AI_LIMITS), (n) => k[`ai${n}`], ['Lower', 'Higher', 'Combine'])?.(x, k) ?? null,
        head: [
          [t('IS sieve size (mm)', { rs: 2 }), t('Fine Aggregate'), t('10mm Aggregate'), t('20mm Aggregate'), t('Combine', { rs: 2 }), t('Range as per IS', { cs: 2 })],
          [t('Proportion (%)'), t('Proportion (%)'), t('Proportion (%)'), t('Lower'), t('Higher')],
        ],
        refs: [null, ...sieveRefs(v, 'ai', AI_SIEVES)],
        rows: [
          [t('Proportion', { left: true }), i('ai_fa'), i('ai_10'), i('ai_20'), c('ai_total'), t(''), t('')],
          ...sieveList(v, 'ai', AI_LIMITS).map((s): Row => [
            s.sizeCell,
            ...(['fa', 'c10', 'c20'] as const).map((a) => ((AI_SIEVES[s.id - 1] ?? AI_TYPED)[a] === '' ? i(`ai${s.id}_${a}`) : c(`ai${s.id}_${a}`))),
            c(`ai${s.id}`), s.loCell, s.hiCell,
          ]),
        ],
      },
      {
        pageBreak: true,
        heading: `Design of mix ${grade} — (a) Design stipulations`,
        rows: [
          two('Characteristic strength', i('fck'), 'N/mm²'), two('Maximum size of aggregate', i('max_agg')), two('Degree of workability (Slump)', i('slump_req')),
          two('Degree of quality control', i('qc')), two('Type of weather exposure', i('exposure')),
        ],
      },
      {
        heading: '(b) Test Data for Materials',
        rows: [
          two('Specific gravity of cement', c('d_sgc')), two('Impact of coarse aggregate', c('d_imp')), two('Specific gravity of 20mm aggregate', c('d_sg20')),
          two('Specific gravity of 10mm coarse aggregate', c('d_sg10')), two('Specific gravity of fine aggregate', c('d_sgfa')),
          two('Water Absorption of 20mm Coarse Aggregate', c('d_wa20')), two('Water Absorption of 10mm Coarse Aggregate', c('d_wa10')), two('Water Absorption of fine Aggregate', c('d_wafa')),
          two('Free surface moisture of coarse aggregate', i('fm_c')), two('Free surface moisture of fine aggregate', i('fm_f')),
        ],
        after: ['Particle size distribution coarse aggregate conforms to range listed in IS: 10262:2019.', 'Particle size distribution fine aggregate conforming to zone II of IS 383:2016.'],
      },
      {
        heading: '(c) Target mean Strength',
        rows: [two('t', i('t_factor')), two('s', i('s_dev')), two('Target strength = fck + t × s', c('target'), 'N/mm²'), two('(d) From table 5 of IS 456 Maximum water cement ratio', i('wc_max'))],
      },
      {
        heading: '(e) Water and sand content — (f) Cement content = Water content / W/C ratio',
        rows: [
          two('Water content/cum for target strength (table)', i('water_table'), 'liter'), two('Sand content as percentage of total aggregate', i('sand_pct'), '%'),
          two('Water adopted', i('water'), 'Lit'), two('W/C ratio adopted', i('wc')), two('Cement content', c('cement'), 'Kg/m3'),
          two(`Minimum cement content for "${v.exposure || ''}" exposure (Table 5 of IS 456)`, i('cement_min'), 'Kg/m3'),
        ],
        after: [(_x, k) => k.cement_check || ''],
      },
      {
        pageBreak: true,
        heading: '(g) Mix Calculations',
        rows: [
          two('A. Volume of concrete', c('vol_a'), 'm3'), two('B. Volume of cement = (Mass of cement / Specific gravity of cement) × 1/1000', c('vol_b'), 'm3'),
          two('C. Volume of water = (Mass of water / Specific gravity of water) × 1/1000', c('vol_c'), 'm3'), two('D. Volume of all aggregate = A − (B + C)', c('vol_d'), 'm3'),
        ],
      },
      {
        heading: `Table-4 : Trial mix ${grade}`,
        head: trialHead('Quantity of Material / Cum of Concrete in Kg'),
        rows: trialRows('tm'),
        after: ['6. REPORT:-', (_x, k) => `The Avg. strength of three cubes tested for 7/28 days ${k.avg7 || '—'}/${k.avg28 || '—'} N/mm².`],
      },
      {
        heading: `7. RECOMMENDATIONS — Table-5 : Recommended mix proportions for ${grade} concrete (Quantities of material per ${v.bag || '—'} kg bag of cement)`,
        head: trialHead('Quantity of Material per bag of Cement in Kg'),
        rows: trialRows('bg'),
      },
    ]
  },
}

const tile22 = tileFormat('chequered_tile_22mm', 4, [
  ['Length', '± 0.4 %'], ['Width', '± 0.2 %'], ['Thickness', '± 4 %'], ['Straightness', '± 0.15 %'], ['Surface flatness', '± 0.22 %'],
  ['Surface quality', '1 defect in 20', true], ['Water Absorption', 'Less than 20 %'],
])
const floorTile = tileFormat('verified_floor_tile', 1, [
  ['Length', '± 0.4 %'], ['Width', '± 0.1 %'], ['Straightness', '--'], ['Surface flatness', '--'],
  ['Water Absorption', 'Less than 0.5 %'], ['Hardness', 'For Commercial Application 7 Min. For Home 5 Min.'],
])

const SOIL_TESTS: Array<[string, string, string, string, string]> = [
  ['1', 'Optimum Moisture Content (OMC)', 'IS 2720 P-8:1983', '%', 'omc'],
  ['2', 'Maximum Dry Density (MDD)', 'IS 2720 P-8:1983', 'g/cc', 'mdd'],
  ['3', 'Liquid Limit (LL)', 'IS 2720 P-5:1985', '%', 'll'],
  ['', 'Plastic Limit (PL)', 'IS 2720 P-5:1985', '%', 'pl'],
  ['', 'Plastic Index (PI)', 'IS 2720 P-5:1985', '%', 'pi'],
  ['4', '4 days Soaked CBR (%)', 'IS 2720 P-16:1987', '%', 'cbr'],
]
const soil: LabFormat = {
  key: 'soil_omc_mdd_cbr',
  labels: { material_details: 'Material Identification', source_location: 'Name of Work', sampled_by: 'Sampled by/Condition' },
  defaults: () => ({ n_samples: '3' }),
  compute: (v) => {
    const out: Values = {}
    for (const s of rowIds(v, 'n_samples', 3)) {
      const parts = ['gravel', 'coarse', 'medium', 'fine'].map((p) => num(v[`s${s}_${p}`]))
      out[`s${s}_silt`] = parts.some((p) => p !== null) ? fx(100 - parts.reduce<number>((a, b) => a + (b ?? 0), 0)) : ''
    }
    return out
  },
  blocks: (v) => {
    const ids = rowIds(v, 'n_samples', 3)
    return [
      {
        title: 'Grain Size Analysis : As per IS 2720 -IV',
        head: [[t('S. No.'), t('Gravel (%) (4.75mm)'), t('Coarse Sand (%) (2 mm)'), t('Medium Sand (%) (0.425 mm)'), t('Fine Sand (%) (0.075 mm)'), t('Silt & Clay (%) (PAN)')]],
        refs: listRefs(ids, 'n_samples', 3),
        rows: ids.map((s, k) => [t(String(k + 1)), i(`s${s}_gravel`), i(`s${s}_coarse`), i(`s${s}_medium`), i(`s${s}_fine`), c(`s${s}_silt`)]),
      },
      ...ids.map((s, k): Block => ({
        title: `Sample No. ${k + 1}`,
        head: [[t('S. No.'), t('Test Parameter'), t('Method of Test'), t('Test Results'), t('Unit')]],
        rows: SOIL_TESTS.map(([no, name, method, unit, key]) => [t(no), t(name, { left: true }), t(method), i(`s${s}_${key}`), t(unit)]),
      })),
    ]
  },
}

/** Bitumen Sample and Bitumen Core Density; others can be typed */
const BITUMEN_TESTS = ['BC', 'DBM', 'PMC', 'Seal', 'Cold Mix'].map((m) => `Bitumen Content (${m})`)

const bitumenLoose: LabFormat = {
  key: 'bitumen_sample_dbm_bc',
  labels: { customer_details: 'Name of Dept.', reference_no: 'Reference letter No.', material_details: 'Material Identification', sampled_by: 'Sampled by /Condition' },
  defaults: (v) => {
    const d: Values = { n_rows: '2' }
    for (const r of defaultIds(v, 'n_rows')) Object.assign(d, { [`r${r}_name`]: r % 2 ? 'Bitumen Content (BC)' : 'Bitumen Content (DBM)', [`r${r}_method`]: 'IRC SP- 11' })
    return d
  },
  blocks: (v) => [{
    title: 'Test Results',
    head: [[t('S. No.'), t('Name of Test'), t('Date of Sampling'), t('Method of Test'), t('Bitumen Content'), t('Unit')]],
    refs: listRefs(rowIds(v, 'n_rows', 2), 'n_rows', 2),
    rows: rowIds(v, 'n_rows', 2).map((r, k) => [t(String(k + 1)), i(`r${r}_name`, { left: true, options: BITUMEN_TESTS }), i(`r${r}_date`), i(`r${r}_method`), i(`r${r}_result`), t('%')]),
  }],
  fromDetails: (rows) => {
    const v: Values = { n_rows: String(Math.max(1, rows.length)) }
    rows.forEach((r, k) => Object.assign(v, { [`r${k + 1}_name`]: str(r.name_of_test), [`r${k + 1}_date`]: str(r.date_of_sampling), [`r${k + 1}_method`]: str(r.mathod_of_test), [`r${k + 1}_result`]: str(r.result) }))
    return v
  },
}

const dbmDensity: LabFormat = {
  key: 'dbm_bc_density',
  labels: bitumenLoose.labels,
  defaults: (v) => {
    const d: Values = { n_rows: '6', method: 'ASTM D 2726, IRC SP II' }
    for (const r of defaultIds(v, 'n_rows')) d[`r${r}_name`] = r % 2 ? 'Bitumen Content (DBM)' : 'Bitumen Content (BC)'
    return d
  },
  blocks: (v) => {
    const ids = rowIds(v, 'n_rows', 6)
    return [{
      title: 'Test Results',
      head: [[t('S. No.'), t('Name of Test'), t('Thickness'), t('Date of Sampling'), t('Method of Test'), t('Density (%)'), t('Result'), t('Unit')]],
      refs: listRefs(ids, 'n_rows', 6),
      rows: ids.map((r, k) => [t(String(k + 1)), i(`r${r}_name`, { left: true, options: BITUMEN_TESTS }), i(`r${r}_thick`), i(`r${r}_date`), ...(k === 0 ? [i('method', { rs: ids.length })] : []), i(`r${r}_density`), i(`r${r}_result`), t('%')]),
    }]
  },
  fromDetails: (rows) => {
    const v: Values = { n_rows: String(Math.max(1, rows.length)) }
    rows.forEach((r, k) => Object.assign(v, { [`r${k + 1}_name`]: str(r.name_of_test), [`r${k + 1}_thick`]: str(r.thickness), [`r${k + 1}_date`]: str(r.date_of_sampling), [`r${k + 1}_density`]: str(r.density), [`r${k + 1}_result`]: str(r.result) }))
    if (rows[0] && str(rows[0].mathod_of_test)) v.method = str(rows[0].mathod_of_test)
    return v
  },
}

function coverFormat(key: string, title: string, groupText: string, location: string, observation: string, typeField: string): LabFormat {
  return {
    key,
    labels: { customer_details: 'Name of Dept.', reference_no: 'Reference letter No.', material_details: 'Material Identification', sampled_by: 'Sampled by/Condition' },
    defaults: (v) => {
      const d: Values = { n_rows: '1', group: groupText }
      for (const r of defaultIds(v, 'n_rows')) Object.assign(d, { [`r${r}_loc`]: location, [`r${r}_dia`]: '300', [`r${r}_obs`]: observation, [`r${r}_rem`]: 'OK' })
      return d
    },
    blocks: (v) => [{
      title,
      head: [[t('S. No.'), t('Location'), t('Dia of Plat mm'), t('Date of Sample Collection'), t('Date of testing'), t('Applying of Load (KN)'), t('Observation'), t('Remark')]],
      refs: [null, ...listRefs(rowIds(v, 'n_rows', 1), 'n_rows', 1)],
      rows: [
        [group('group', 8)],
        ...rowIds(v, 'n_rows', 1).map((r, k): Row => [t(String(k + 1)), i(`r${r}_loc`), i(`r${r}_dia`), i(`r${r}_collect`), i(`r${r}_test`), i(`r${r}_load`), i(`r${r}_obs`), i(`r${r}_rem`)]),
      ],
    }],
    fromDetails: (rows) => {
      const v: Values = { n_rows: String(Math.max(1, rows.length)) }
      if (rows[0] && str(rows[0][typeField])) v.group = str(rows[0][typeField])
      rows.forEach((r, k) => Object.assign(v, {
        [`r${k + 1}_loc`]: str(r.location), [`r${k + 1}_dia`]: str(r.dia_of_plat), [`r${k + 1}_collect`]: str(r.date_of_sample_collection),
        [`r${k + 1}_test`]: str(r.date_of_testing), [`r${k + 1}_load`]: str(r.applying_of_load), [`r${k + 1}_obs`]: str(r.observation), [`r${k + 1}_rem`]: str(r.remark),
      }))
      return v
    },
  }
}
const ferro = coverFormat('fcdc_ferro_cover', 'TEST RESULTS (As per IS : 12592-2002, Ferro Cover)', 'Cover FCDC Class AA Loading (1000X800)', '', 'Cracks Not found', 'cover_type')
const manhole = coverFormat('main_hole_cover_hd20', 'TEST RESULTS (As per IS : 12592-2002, Manhole Cover)', 'Main Hole Ring & Cover HD', 'SFRC Mainhole cover', 'Crack Not found', 'hole_type')

/**
 * Precast concrete pipes NP2 / NP3 / NP4 (IS 458), as on the lab's pipe report sheets (NCS 103029, 103193, 103453).
 * kN / linear m (load to produce the 0.25 mm crack) for every size, from the lab's "NP Pipe load.xlsx": [dia, NP2, NP3, NP4].
 */
const PIPE_LOADS: Array<[string, string, string, string]> = [
  ['80', '10.05', '13', '22.1'], ['100', '10.05', '13', '22.1'], ['150', '10.79', '13.7', '23.3'], ['200', '11.77', '14.5', '24.6'],
  ['225', '12.26', '14.8', '25.2'], ['250', '12.55', '15', '25.5'], ['300', '13.48', '15.5', '26.4'], ['350', '14.46', '16.77', '29.8'],
  ['400', '15.45', '19.16', '33.9'], ['450', '16.18', '21.56', '36.9'], ['500', '17.16', '23.95', '40'], ['600', '18.88', '28.74', '46.3'],
  ['700', '20.35', '33.53', '52.2'], ['800', '21.57', '38.32', '59.3'], ['900', '22.8', '43.11', '66.3'], ['1000', '24.27', '47.9', '72.6'],
  ['1100', '25.5', '52.69', '80.4'], ['1200', '26.97', '57.48', '88.3'], ['1400', '29.42', '67.06', '99.1'], ['1600', '32.12', '76.64', '109.9'],
  ['1800', '35.06', '86.22', '120.7'], ['2000', '37.76', '95.8', '131.5'], ['2200', '40.21', '105.38', '142.2'], ['2400', '', '114.96', '155'],
  ['2600', '', '124.54', '166.7'],
]
/** Lengths (m) used on the lab's earlier reports; other sizes: 2.5 m below 450 mm, 3 m from 450 mm */
const PIPE_LENGTHS: Record<'NP2' | 'NP3' | 'NP4', Record<string, string>> = {
  NP2: { 200: '2.5', 250: '2.5', 300: '2.5', 450: '3', 600: '3' },
  NP3: { 200: '2.5', 300: '3', 450: '3', 600: '3', 1000: '3' },
  NP4: { 200: '1.25', 300: '3', 450: '3', 600: '3', 900: '1.25' },
}
type PipeClass = keyof typeof PIPE_LENGTHS
/** [dia mm, tolerance ± mm, length m, kN / linear m] of each size of a class */
type PipeCode = [string, string, string, string]
const pipeCodes = (cls: PipeClass, legacy: boolean): PipeCode[] => PIPE_LOADS
  .map(([dia, ...kn]): PipeCode => {
    const d = Number(dia)
    const tol = d <= 300 ? '3' : d <= 600 ? '5' : '10'
    // Reports made before the load sheet: NP4 200 mm with 26.4 kN/m, as on NCS 103193
    const load = legacy && cls === 'NP4' && dia === '200' ? '26.4' : kn[['NP2', 'NP3', 'NP4'].indexOf(cls)]
    return [dia, tol, PIPE_LENGTHS[cls][dia] ?? (d < 450 ? '2.5' : '3'), load]
  })
  .filter((r) => r[3] !== '')
/** New pipe reports carry this, so the older ones keep the values they were made with */
const PIPE_VERSION = '2'
const PIPE_OTHER = 'other'
/** Required load = length × kN / linear m, cut to 2 decimals (2.5 × 11.77 = 29.42); at least one decimal, as the Excel (33.0) */
const pipeLoad = (len: number, kn: number) => {
  const s = String(Math.floor(len * kn * 100 + 1e-6) / 100)
  return s.includes('.') ? s : `${s}.0`
}

/**
 * The code values of the picked size; another size: what was typed. Length and kN / linear m are typed (filled from
 * the code for a size in the list, kept per size); the required load is always length × kN / linear m.
 */
function pipeCode(cls: PipeClass, v: Values) {
  const row = pipeCodes(cls, v.pipe_v !== PIPE_VERSION).find((r) => r[0] === (v.pipe_dia || PIPE_DEFAULT_DIA))
  const lenKey = row ? `len_${row[0]}` : 'o_len'
  const knKey = row ? `kn_${row[0]}` : 'o_kn'
  const lenText = v[lenKey] ?? row?.[2] ?? ''
  const knText = v[knKey] ?? row?.[3] ?? ''
  const len = num(lenText)
  const kn = num(knText)
  const load = len !== null && kn !== null ? pipeLoad(len, kn) : ''
  // Diameter, its "As per code" text and the title line are typed too (filled from the code, kept per size)
  const size = row ? row[0] : 'o'
  const typed = { diaKey: `dia_${size}`, codeKey: `code_${size}`, titleKey: `title_${size}` }
  if (row) return { table: true, dia: v[typed.diaKey] ?? row[0], tol: row[1], len: lenText, kn: knText, load, lenKey, knKey, lenDefault: row[2], knDefault: row[3], ...typed, diaDefault: row[0], codeDefault: `${row[0]}mm  ± ${row[1]}mm` }
  return { table: false, dia: v.o_dia ?? '', tol: v.o_tol ?? '', len: lenText, kn: knText, load, lenKey, knKey, lenDefault: '', knDefault: '', ...typed, diaDefault: '', codeDefault: '' }
}

const PIPE_DEFAULT_DIA = '200'

function pipeFormat(cls: PipeClass): LabFormat {
  // Load test rows of a new report: 1 (A) on the NP2 / NP4 sheets, 3 (a, b, c) on the NP3 sheet; older reports had 3
  const loadRows = cls === 'NP3' ? 3 : 1
  const remarks = (v: Values): Values => {
    const code = pipeCode(cls, v)
    const out: Values = {}
    const dia = num(code.dia)
    const tol = num(code.tol)
    const found = rowIds(v, 'd_n', 3).map((id) => num(v[`d${id}`])).filter((x): x is number => x !== null)
    // Ok from the start; Not Ok when a finding is outside the code tolerance; can be typed over
    out.d_rem = found.length && dia !== null && tol !== null && !found.every((x) => Math.abs(x - dia) <= tol + 1e-9) ? 'Not Ok' : 'Ok'
    const req = num(code.load)
    const loads = rowIds(v, 'l_n', 3).map((id) => num(v[`l${id}`])).filter((x): x is number => x !== null)
    // Filled from the start with length × kN / linear m; can be typed over
    if (req !== null) {
      out.l_rem = loads.every((x) => x >= req)
        ? `All Observation is greater than ${code.load} kN  Hence Ok`
        : `Observation is less than ${code.load} kN  Hence Not Ok`
    }
    if (code.table) {
      out[code.lenKey] = code.lenDefault
      out[code.knKey] = code.knDefault
      out[code.diaKey] = code.diaDefault
      out[code.codeKey] = code.codeDefault
    }
    out[code.titleKey] = `(1) Precast Concrete Pipes : ${code.dia || '—'}mm, ${cls}`
    return out
  }
  const letters = (k: number) => String.fromCharCode(97 + k)
  // Load rows: A, B… on the NP2 / NP4 sheets
  const loadLetters = (k: number) => (cls === 'NP3' ? letters(k) : letters(k).toUpperCase())
  return {
    key: `pipe_${cls.toLowerCase()}`,
    name: () => `Pipe ${cls}`,
    initial: { pipe_v: PIPE_VERSION, ...(loadRows !== 3 ? { l_n: String(loadRows) } : {}) },
    labels: {
      customer_details: 'Name of Client', agency_name: 'Name of Dept.', reference_no: 'Reference No.', material_details: 'Material Identification Details',
      source_location: 'Source/Location', work_order_no: 'Work Order No', sample_date: 'Date of sample receipt', sample_tested_date: 'Date of sample tested',
      sampled_by: 'Sampled by/Condition of Sample',
    },
    selects: [{ key: 'pipe_dia', label: `Pipe diameter (${cls})`, options: [...pipeCodes(cls, false).map((r): [string, string] => [r[0], `${r[0]} mm  (± ${r[1]} mm, ${r[2]} m, ${r[3]} kN/m → ${pipeLoad(Number(r[2]), Number(r[3]))} kN)`]), [PIPE_OTHER, 'Other size (type the code values)']] }],
    defaults: (v) => ({ pipe_dia: PIPE_DEFAULT_DIA, ...remarks(v) }),
    blocks: (v) => {
      const code = pipeCode(cls, v)
      const dIds = rowIds(v, 'd_n', 3)
      const lIds = rowIds(v, 'l_n', 3)
      const diaCell = code.table ? i(code.diaKey, { rs: dIds.length }) : i('o_dia', { rs: dIds.length })
      const tolCell = code.table ? i(code.codeKey, { rs: dIds.length }) : i('o_tol', { rs: dIds.length, prefix: '± ' })
      // The title line (size and class) is typed as well, printed bold: centred across (A); in (B) on the left over
      // the first 4 columns, the Remark column its own empty box (as the Excel)
      const titleA: Row = [i(code.titleKey, { cs: 5, wide: true, center: true, bold: true })]
      const titleB: Row = [i(code.titleKey, { cs: 4, left: true, wide: true }), t('')]
      const lenCell = i(code.lenKey, { rs: lIds.length })
      const knCell = i(code.knKey, { rs: lIds.length })
      return [
        {
          title: 'Test Results as per IS Code :  458-2021',
          heading: '( A )  Dimension : Diameter',
          headingRow: true,
          widths: [8, 18, 24, 22, 28],
          head: [[t('S. No.'), t('Diameter    (mm)'), t('As Per Code'), t('Finding  (mm)'), t('Remark')]],
          refs: [null, ...listRefs(dIds, 'd_n', 3)],
          rows: [
            titleA,
            ...dIds.map((id, k): Row => [t(letters(k)), ...(k === 0 ? [diaCell, tolCell] : []), i(`d${id}`), ...(k === 0 ? [i('d_rem', { rs: dIds.length })] : [])]),
          ],
        },
        {
          heading: '( B )  Load Test : To Produce 0.25mm Crack',
          headingRow: true,
          widths: [8, 18, 24, 22, 28],
          head: [[t('S. No.'), t('Length (meter)'), t('As Per Code  (in kN/Linear mtr)'), t('Crack Observed at Load (kN)'), t('Remark')]],
          refs: [null, ...listRefs(lIds, 'l_n', 3)],
          rows: [
            titleB,
            // Remark centred and wrapped, not bold (as the Excel)
            ...lIds.map((id, k): Row => [t(loadLetters(k)), ...(k === 0 ? [lenCell, knCell] : []), i(`l${id}`), ...(k === 0 ? [i('l_rem', { rs: lIds.length, wide: true, center: true })] : [])]),
          ],
          after: code.table ? [] : [() => (code.load ? `Required load = ${code.kn} kN/m × ${code.len} m = ${code.load} kN` : 'Type the length and kN / linear m of this size.')],
        },
      ]
    },
  }
}
const pipeNp2 = pipeFormat('NP2')
const pipeNp3 = pipeFormat('NP3')
const pipeNp4 = pipeFormat('NP4')

/** HDPE pipe (IS 4984), as on NCS 100848: the 4 tests with their limits typed per pipe; more tests can be added */
const HDPE_TESTS: Array<[string, string, string, string]> = [
  ['Permissible Working Pressure', ' IS-4984: 2016', 'Mpa', 'Max. 0.60 Mpa'],
  ['Outside Diameter', ' IS-4984: 2016', 'mm', '110+0.7 mm'],
  ['Wall Thickness', ' IS-4984: 2016', 'mm', '6.5 to 7.3 mm'],
  ['Density', ' IS-7328: 2026', 'Kg/m3', '930 to 960 Kg/m3'],
]
const hdpePipe: LabFormat = {
  key: 'hdpe_pipe',
  labels: {
    customer_details: 'Name of Dept.', agency_name: 'Name of  Agency', reference_no: 'Reference letter No.', material_details: 'Material Identification',
    source_location: 'Source/Location', work_order_no: 'Work Order No', sample_date: 'Date of Sample Receipt', sample_tested_date: 'Date of Sample Tested',
    sampled_by: 'Sampled by/Condition',
  },
  defaults: () => Object.fromEntries(HDPE_TESTS.flatMap(([name, method, unit, limit], k) => [
    [`h${k + 1}_name`, name], [`h${k + 1}_method`, method.trim()], [`h${k + 1}_unit`, unit], [`h${k + 1}_limit`, limit],
  ])),
  blocks: (v) => {
    const ids = rowIds(v, 'h_n', HDPE_TESTS.length)
    return [{
      title: 'TEST RESULTS (As Per IS-4984: 2016)',
      widths: [7, 27, 18, 14, 10, 24],
      head: [[t('S. No.'), t('Name of Test'), t('Method of Test '), t('Test Results'), t('Unit'), t('Limits as Per Specification')]],
      refs: listRefs(ids, 'h_n', HDPE_TESTS.length),
      rows: ids.map((id, k): Row => [t(String(k + 1)), i(`h${id}_name`, { left: true }), i(`h${id}_method`), i(`h${id}_result`), i(`h${id}_unit`), i(`h${id}_limit`)]),
    }]
  },
}

export const LAB_FORMATS: Record<string, LabFormat> = Object.fromEntries(
  [cube, core, bricks, flyash, interlocking60, interlocking80, interlocking100, kerb, sand, grit10, grit20, water, ...cements, acc, tile22, floorTile, soil, bitumenLoose, dbmDensity, ferro, manhole, gsb, wmm, gsbI, gsbII, gsbIII, gsbIV, wbmI, wbmII, wbmIII, wmmTest, bm2, m30, pipeNp2, pipeNp3, pipeNp4, hdpePipe].map((f) => [f.key, f]),
)

export const hasLabFormat = (key: string | undefined | null): key is string => !!key && key in LAB_FORMATS

/** Defaults ← older saved rows ← what the lab typed; plus the calculated cells */
export function effectiveValues(format: LabFormat, labData: Values, details: Array<Record<string, unknown>> = []): { values: Values; calc: Values } {
  // The edit screen's stand-in row ({ set_count }) is not a saved result
  const rows = details.filter((d) => Object.keys(d).length > 1)
  const legacy = rows.length && format.fromDetails ? stripEmpty(format.fromDetails(rows)) : {}
  const base = { ...ENV_DEFAULTS, ...format.defaults({ ...legacy, ...labData }) }
  const all = { ...base, ...legacy, ...labData }
  const values = format.normalize?.(all, labData) ?? all
  return { values, calc: format.compute?.(values) ?? {} }
}

function stripEmpty(v: Values): Values {
  return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== ''))
}

/** Header rows of a format, in print order */
export function headerRows(format: LabFormat | undefined): HeaderItem[] {
  if (format?.header) return format.header
  const order: StdField[] = ['customer_details', 'agency_name', 'reference_no', 'material_details', 'source_location', 'work_order_no', 'sample_date', 'sample_tested_date', 'sampled_by', 'environment']
  const rows: HeaderItem[] = []
  for (const key of order) {
    if (key === 'environment') for (const e of (format?.extras ?? []).filter((x) => x.after === 'sampled_by')) rows.push({ key: e.key, label: e.label, parts: e.parts })
    rows.push({ key, label: format?.labels?.[key] ?? DEFAULT_LABELS[key] })
    if (key !== 'sampled_by') for (const e of (format?.extras ?? []).filter((x) => x.after === key)) rows.push({ key: e.key, label: e.label, parts: e.parts })
  }
  return rows
}

/** CC Cube create: the legacy cube rows (Lab Reports list shows their dates) from the grid */
export function cubeSetsFromGrid(labData: Values): Array<Record<string, string>> {
  const { values, calc } = effectiveValues(cube, labData)
  return rowIds(values, 'n_sets', 1).map((s) => {
    const [j1, j2, j3] = cubeIds(values, s)
    return {
    location: values[`s${s}_mark`] ?? '',
    size_of_cube: calc[`s${s}_${j1}_area`]?.replace(/\.00$/, '') ?? '',
    date_of_casting: values[`s${s}_cast`] ?? '',
    date_of_testing: values[`s${s}_test`] ?? '',
    age_of_specimen: values.h_age ?? '',
    load_1: values[`s${s}_${j1}_load`] ?? '', load_2: values[`s${s}_${j2}_load`] ?? '', load_3: values[`s${s}_${j3}_load`] ?? '',
    comp_strength_1: calc[`s${s}_${j1}_str`] ?? '', comp_strength_2: calc[`s${s}_${j2}_str`] ?? '', comp_strength_3: calc[`s${s}_${j3}_str`] ?? '',
    avg_comp_strength: calc[`s${s}_avg`] ?? '',
    is_code_comp_strength: values[`s${s}_iscode`] ?? '',
    }
  })
}

// ---------------------------------------------------------------- ULR No.

/** 120018 → NCS/LAB/2026/120018 (year of the report); numbers already written in full stay as they are */
export function fullUlr(ulr: unknown, date?: unknown): string {
  const no = str(ulr)
  if (!/^\d+[A-Z]*$/i.test(no)) return no
  const year = str(date).match(/\d{4}/)?.[0]
  return `NCS/LAB/${year && year !== '0000' ? year : new Date().getFullYear()}/${no}`
}

/**
 * Material Identification Details a new report starts with, worded as on the lab's Excel sheets (Downloads, 28 Dec 2026),
 * without brands (typed per sample). Formats without a sheet follow the same pattern. Always editable on the report.
 */
const MATERIAL_TEXT: Record<string, string> = {
  acc_block: 'AAC Block Sample , Size (600X230X230,115)',
  bitumen_sample_dbm_bc: 'Bitumen Sample (2 Nos) (BC & DBM)',
  dbm_bc_density: 'Bitumen Sample (3 Core)',
  bm_ii_mix: 'Aggregate: 20mm (50 kg.)',
  m30_mix: 'Aggregate: 20mm (50 kg.)',
  gsb_iii_mix: 'Aggregate: 40mm (50 kg.)',
  wmm_mix: 'Aggregate: 40mm (50 kg.)',
  gsb_i: 'GSB Grade-I (1 Bag)',
  gsb_ii: 'GSB Grade-II (1 Bag)',
  gsb_iii: 'GSB Grade-III (1 Bag)',
  gsb_iv: 'GSB Grade-IV (1 Bag)',
  wbm_i: 'WBM Sample (1 Bag) Grade-I',
  wbm_ii: 'WBM Sample (1 Bag) Grade-II',
  wbm_iii: 'WBM Sample (1 Bag) Grade-III',
  wmm_test: 'WMM (2 Bag)',
  cc_core: 'Concrete Core (3 Nos)',
  cc_cube: CUBE_MATERIALS[0],
  cement_ppc: 'Cement PPC (1 Bag)',
  cement_opc_33: 'Cement OPC-33 (1 Bag)',
  cement_opc_43: 'Cement OPC-43 (1 Bag)',
  cement_opc_53: 'Cement OPC-53 (1 Bag)',
  chequered_tile_22mm: 'Chequered Precast Tiles (250mm X 250mm X 22mm)',
  clay_bricks: 'Clay Bricks (20 Nos.)',
  flyash_bricks: 'Fly Ash Bricks (20 Nos.)',
  fcdc_ferro_cover: 'Ferro Cover (FCDC) (1 Set)',
  grit_10mm: 'Agg. 10mm (1 Bag)',
  grit_20mm: 'Agg. 20mm (1 Bag)',
  interlocking_60mm: 'Interlocking Tiles (60mm)',
  interlocking_80mm: 'Interlocking Tiles (80mm)',
  interlocking_100mm: 'Interlocking Tiles (100mm)',
  kerb_stone: 'Kerb Stone (6 Nos.)',
  main_hole_cover_hd20: 'SFRC Main Hole Cover (HD-20)',
  hdpe_pipe: 'HDPE Pipe PN-6, PE-80 (Dia 110mm)',
  sand: 'Sand (1 Bag)',
  soil_omc_mdd_cbr: 'SOIL (3 Bag)',
  verified_floor_tile: 'Vertified Tiles (600mm X 600mm)',
  water: 'Const. Water Sample (5 ltr)',
}

/** The Material Identification text of a format; pipes follow the picked diameter ("RCC Pipe (300 mm Dia) NP-3") */
export function materialText(key: string, labData: Values = {}): string {
  const pipe = key.match(/^pipe_np([234])$/)
  if (pipe) {
    const dia = labData.pipe_dia === PIPE_OTHER ? str(labData.o_dia) : labData.pipe_dia || PIPE_DEFAULT_DIA
    return dia ? `RCC Pipe (${dia} mm Dia) NP-${pipe[1]}` : `RCC Pipe NP-${pipe[1]}`
  }
  const steel = key.match(/^steel_fe(\d+)(d?)$/)
  if (steel) return `Steel Fe-${steel[1]}${steel[2].toUpperCase()} (8mm)`
  return MATERIAL_TEXT[key] ?? ''
}
