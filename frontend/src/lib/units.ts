/**
 * Site units of the PMC DPR (work done, materials received): the list the Unit boxes offer, and the corrector that
 * turns a misspelt or differently written unit into the list's spelling ("Leter", "ltr" → "Litre"; "cum", "m3" → "m³"),
 * so the Materials report adds the same unit up on one line. Used when a Unit box is left and when printing, so DPRs
 * saved before are corrected on the print (what was saved is not changed). A unit not known here stays as typed.
 */

export const SITE_UNITS = ['Nos', 'Kg', 'MT', 'Bags', 'Litre', 'm³', 'm²', 'Rmt', 'Mtr', 'Cft', 'Sqft', 'Brass', 'Trip', 'Set', 'LS']

/** Second line in the list; typing it finds the unit too ("cum" finds m³) */
export const SITE_UNIT_HINTS: Record<string, string> = {
  Nos: 'Numbers', Kg: 'Kilogram', MT: 'Metric tonne', Litre: 'Ltr', 'm³': 'Cum · cubic metre', 'm²': 'Sqm · square metre',
  Rmt: 'Running metre', Mtr: 'Metre', Cft: 'Cubic feet', Sqft: 'Square feet', LS: 'Lump sum',
}

/** Written forms (lower case, without spaces, dots and hyphens) → the list's unit */
const ALIASES: Record<string, string> = {}
const add = (unit: string, forms: string[]) => { for (const f of [unit, ...forms]) ALIASES[key(f)] = unit }
function key(s: string): string {
  return s.toLowerCase().replace(/[\s.\-_]/g, '').replace(/³/g, '3').replace(/²/g, '2')
}

add('Nos', ['no', 'nos', 'number', 'numbers', 'nuber', 'numbr', 'noss'])
add('Kg', ['kg', 'kgs', 'kilo', 'kilos', 'kilogram', 'kilograms', 'kilogramme', 'kilogrammes', 'killogram', 'kilogarm', 'kilgram', 'klg'])
add('MT', ['mt', 'ton', 'tons', 'tonne', 'tonnes', 'metricton', 'metrictonne', 'metrictons', 'tone', 'tonn'])
add('Bags', ['bag', 'bags', 'bage', 'bages', 'bgs', 'bg'])
add('Litre', ['litre', 'litres', 'liter', 'liters', 'leter', 'leters', 'letre', 'letres', 'lter', 'ltre', 'litr', 'liitre', 'litter', 'ltr', 'ltrs', 'lit', 'lt', 'lts'])
add('m³', ['m3', 'cum', 'cumt', 'cumtr', 'cubicmeter', 'cubicmeters', 'cubicmetre', 'cubicmetres', 'cubicmtr', 'mcube', 'cubic'])
add('m²', ['m2', 'sqm', 'sqmt', 'sqmtr', 'sqmeter', 'sqmetre', 'squaremeter', 'squaremeters', 'squaremetre', 'squaremetres'])
add('Rmt', ['rmt', 'rm', 'rmtr', 'runningmeter', 'runningmetre', 'runningmeters', 'runningmetres'])
add('Mtr', ['m', 'mtr', 'mtrs', 'meter', 'meters', 'metre', 'metres', 'meeter', 'metr'])
add('Cft', ['cft', 'cuft', 'cubicfeet', 'cubicfoot', 'cubicft'])
add('Sqft', ['sqft', 'sft', 'squarefeet', 'squarefoot', 'sqfeet'])
add('Brass', ['brass', 'bras', 'brs'])
add('Trip', ['trip', 'trips', 'trp'])
add('Set', ['set', 'sets'])
add('LS', ['ls', 'lumpsum'])

/** The list's spelling of a unit; a unit it does not know is returned as typed (trimmed) */
export function fixUnit(unit: string | null | undefined): string {
  const typed = String(unit ?? '').trim()
  return ALIASES[key(typed)] ?? typed
}
