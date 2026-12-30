/**
 * Typing help for every text box in the app, installed once at start-up (no change needed in the forms):
 *  - the browser's spell check (red underline + right-click suggestions), off on codes / numbers / emails;
 *  - common typos fixed as soon as the word ends (space or punctuation), and the last word on leaving the box
 *    (one-word boxes never get a space); Ctrl+Z undoes the fix made while typing;
 *  - on leaving the box: names, agency / company, address and name of work in Title Case
 *    ("ram kumar" → "Ram Kumar"), remarks / notes with a capital at the start of each sentence.
 * Words already typed in capitals or mixed case (PWD, McLeod, NCS) are left as they are.
 * A box opts out with spellCheck={false}, autoCapitalize="none" / "off" or data-no-format.
 */

type Kind = 'skip' | 'title' | 'sentence' | 'plain'

/** Common English and lab / office typos → the right word (lower case) */
const TYPOS: Record<string, string> = {
  teh: 'the', hte: 'the', adn: 'and', nad: 'and', taht: 'that', thsi: 'this', wiht: 'with', whit: 'with', fro: 'for', ot: 'to',
  recieve: 'receive', recieved: 'received', reciept: 'receipt', reciepts: 'receipts', recieving: 'receiving',
  acheive: 'achieve', acheived: 'achieved', beleive: 'believe', wierd: 'weird', freind: 'friend',
  seperate: 'separate', seperately: 'separately', definately: 'definitely', occured: 'occurred', occurence: 'occurrence',
  untill: 'until', tommorow: 'tomorrow', tomorow: 'tomorrow', tommorrow: 'tomorrow', yesterady: 'yesterday',
  adress: 'address', addres: 'address', adresss: 'address', accomodation: 'accommodation', accomodate: 'accommodate',
  begining: 'beginning', calender: 'calendar', comittee: 'committee', commitee: 'committee', concious: 'conscious',
  enviroment: 'environment', existance: 'existence', foward: 'forward', goverment: 'government', govenment: 'government',
  guage: 'gauge', happend: 'happened', immediatly: 'immediately', immediatley: 'immediately', independant: 'independent',
  knowlege: 'knowledge', liason: 'liaison', maintainance: 'maintenance', maintenence: 'maintenance', millenium: 'millennium',
  neccessary: 'necessary', necesary: 'necessary', neccesary: 'necessary', noticable: 'noticeable', occassion: 'occasion',
  payed: 'paid', persue: 'pursue', posession: 'possession', prefered: 'preferred', privelege: 'privilege',
  publically: 'publicly', recomend: 'recommend', recomended: 'recommended', reccomend: 'recommend', refered: 'referred',
  relevent: 'relevant', resistence: 'resistance', responsiblity: 'responsibility', succesful: 'successful', successfull: 'successful',
  suprise: 'surprise', truely: 'truly', wich: 'which', wheather: 'whether', writting: 'writing', withing: 'within',
  comission: 'commission', commision: 'commission', completly: 'completely', contructor: 'contractor', contracter: 'contractor',
  quotaion: 'quotation', quatation: 'quotation', qoutation: 'quotation', quotaton: 'quotation', invioce: 'invoice', invoce: 'invoice',
  quantiy: 'quantity', quanity: 'quantity', qunatity: 'quantity', ammount: 'amount', amout: 'amount', balence: 'balance',
  paymnet: 'payment', payement: 'payment', advanse: 'advance', recived: 'received', sampel: 'sample', smaple: 'sample', sampels: 'samples',
  cocrete: 'concrete', concerete: 'concrete', concret: 'concrete', cemnet: 'cement', cemet: 'cement', agregate: 'aggregate', aggreagte: 'aggregate',
  bitumin: 'bitumen', bitumem: 'bitumen', reinforcment: 'reinforcement', reinforcemnt: 'reinforcement', strenght: 'strength', strengh: 'strength',
  compresive: 'compressive', compressve: 'compressive', tensil: 'tensile', moistuer: 'moisture', densiy: 'density',
  laboratary: 'laboratory', labortory: 'laboratory', laboratoy: 'laboratory', reprot: 'report', repot: 'report', resutl: 'result', reults: 'results',
  departmnet: 'department', deparment: 'department', depatment: 'department', engeneer: 'engineer', enginner: 'engineer', engineeer: 'engineer',
  constuction: 'construction', contruction: 'construction', constrution: 'construction', bulding: 'building', buliding: 'building',
  infrastucture: 'infrastructure', infrastruture: 'infrastructure', projetc: 'project', porject: 'project', requirment: 'requirement',
  requirments: 'requirements', documnet: 'document', docuemnt: 'document', attachemnt: 'attachment', attachement: 'attachment',
  sumbit: 'submit', submited: 'submitted', submition: 'submission', approvel: 'approval', aproval: 'approval', aproved: 'approved',
  dispach: 'dispatch', despatch: 'dispatch', recieveing: 'receiving', folow: 'follow', followup: 'follow-up',
  intrested: 'interested', intersted: 'interested', clinet: 'client', cleint: 'client', custmer: 'customer', cusotmer: 'customer',
  mangement: 'management', managment: 'management', manger: 'manager', comapny: 'company', compnay: 'company', privte: 'private',
  limted: 'limited', limitd: 'limited', disctrict: 'district', distict: 'district', vilage: 'village', villege: 'village',
  roda: 'road', raod: 'road', staion: 'station', opposit: 'opposite', oppsite: 'opposite',
}

/** Words that stay small inside a Title Case name / address / work name (not the first word) */
const SMALL = new Set(['a', 'an', 'the', 'and', 'or', 'of', 'in', 'on', 'at', 'to', 'for', 'by', 'from', 'with', 'via', 'upto', 'near'])

/** Short forms written in capitals in a Title Case box */
const UPPER = new Set(['llp', 'ncs', 'ncrc', 'pwd', 'cpwd', 'nhai', 'nh', 'mdr', 'rcc', 'pcc', 'psu', 'gst', 'mp', 'cg',
  'pmgsy', 'mprdc', 'mprrda', 'rrda', 'phed', 'mes', 'nhidcl', 'irb', 'ncl', 'secl', 'ntpc', 'bhel', 'iit', 'nit', 'iocl', 'ongc', 'aiims', 'llc'])

const SKIP_WORDS = /\b(e-?mail|mail|gst|gstin|pan|uid|ulr|url|link|website|web|password|user ?name|username|login|code|ifsc|account|a\/c|mobile|phone|contact no|whatsapp|pin|pincode|search|amount|rate|price|qty|quantity|no\.?|number|id|ref|hsn|sac|otp|token|key|time|date|year|percent|%|₹)\b/
const TITLE_WORDS = /\b(name|agency|company|client|customer|firm|address|department|location|city|town|district|village|state|designation|contact person|person|work|project|site|vendor|party|consignee|organisation|organization)\b/
const SENTENCE_WORDS = /\b(remark|remarks|note|notes|description|reason|comment|comments|subject|purpose|message|details|scope|next action)\b/

const SKIP_TYPES = new Set(['email', 'url', 'password', 'number', 'tel', 'search', 'date', 'time', 'datetime-local', 'month', 'week', 'color', 'file', 'hidden', 'range', 'checkbox', 'radio'])

type Box = HTMLInputElement | HTMLTextAreaElement

function isBox(el: EventTarget | null): el is Box {
  return el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && !SKIP_TYPES.has(el.type))
}

/** What the box is for, from its label, aria-label, name or placeholder */
function labelOf(el: Box): string {
  const own = el.labels?.[0]?.textContent ?? ''
  let near = ''
  if (!own) {
    // A label just before the box in the same block (forms that do not wrap the input in <label>)
    const prev = el.previousElementSibling ?? el.parentElement?.previousElementSibling
    if (prev && /^(LABEL|SPAN|DIV|P|SMALL|STRONG)$/.test(prev.tagName) && (prev.textContent ?? '').length < 60) near = prev.textContent ?? ''
  }
  return [own, near, el.getAttribute('aria-label'), el.getAttribute('name'), el.getAttribute('placeholder')].filter(Boolean).join(' ').toLowerCase()
}

const kinds = new WeakMap<Box, Kind>()

function kindOf(el: Box): Kind {
  const known = kinds.get(el)
  if (known) return known
  let kind: Kind
  const mode = el.getAttribute('inputmode')
  const cap = el.getAttribute('autocapitalize')
  if (el.readOnly || el.disabled || el.hasAttribute('data-no-format') || el.getAttribute('spellcheck') === 'false'
    || cap === 'none' || cap === 'off' || mode === 'numeric' || mode === 'decimal' || mode === 'email' || mode === 'tel' || mode === 'url'
    || el.closest('[role="combobox"], [role="listbox"], [data-no-format], .cm-editor, [contenteditable="true"]')) {
    kind = 'skip'
  } else {
    const label = labelOf(el)
    const isText = el instanceof HTMLTextAreaElement
    const named = /\b(name of work|work name|address)\b/.test(label)
    if (SENTENCE_WORDS.test(label) && !named) kind = 'sentence'
    else if (SKIP_WORDS.test(label) && !named) kind = 'skip'
    else if (TITLE_WORDS.test(label)) kind = 'title'
    else kind = isText ? 'sentence' : 'plain'
  }
  kinds.set(el, kind)
  return kind
}

/** "ram kumar" → "Ram Kumar"; words with a capital or a digit already in them are kept */
export function titleCase(text: string): string {
  let first = true
  return text.replace(/[A-Za-z][A-Za-z']*/g, (word, offset: number, all: string) => {
    const atStart = first || /[\n(,:;/-]\s*$/.test(all.slice(Math.max(0, offset - 3), offset))
    first = false
    if (word !== word.toLowerCase()) return word
    const prev = all[offset - 1]
    if (prev && /[0-9]/.test(prev)) return word // 12th, 2nd
    if (UPPER.has(word)) return word.toUpperCase()
    if (!atStart && SMALL.has(word)) return word
    return word[0].toUpperCase() + word.slice(1)
  })
}

/** A capital at the start of each sentence and line; a lone "i" becomes "I" */
export function sentenceCase(text: string): string {
  return text
    .replace(/(^|[.!?]\s+|\n\s*)([a-z])/g, (_m, before: string, letter: string) => before + letter.toUpperCase())
    .replace(/(^|\s)i(?=[\s.,!?']|$)/g, '$1I')
}

function setValue(el: Box, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, value)
  el.dispatchEvent(new Event('input', { bubbles: true })) // React sees it as typed
}

function matchCase(typed: string, right: string): string {
  if (typed.length > 1 && typed === typed.toUpperCase()) return right.toUpperCase()
  if (typed[0] === typed[0].toUpperCase()) return right[0].toUpperCase() + right.slice(1)
  return right
}

/** After a space or punctuation: the word just finished, if it is a known typo, is replaced */
function onInput(event: Event) {
  const e = event as InputEvent
  const el = e.target
  if (!isBox(el) || e.inputType !== 'insertText' || !e.data || !/^[\s.,;:!?)]$/.test(e.data)) return
  if (kindOf(el) === 'skip') return
  const caret = el.selectionStart
  if (caret === null || caret !== el.selectionEnd) return
  const before = el.value.slice(0, caret - 1)
  // A whole word only: not part of an email, link, code or number
  const match = /(^|[\s("'])([A-Za-z]{2,})$/.exec(before)
  if (!match) return
  const typed = match[2]
  const right = TYPOS[typed.toLowerCase()]
  if (!right || right === typed.toLowerCase()) return
  const start = caret - 1 - typed.length
  const replacement = matchCase(typed, right)
  // Through the browser's own typing, so Ctrl+Z brings the typed word back
  el.setSelectionRange(start, caret - 1)
  const done = document.execCommand('insertText', false, replacement)
  if (!done) {
    setValue(el, el.value.slice(0, start) + replacement + el.value.slice(caret - 1))
  }
  const after = start + replacement.length + 1
  el.setSelectionRange(after, after)
}

function onFocusIn(event: Event) {
  const el = event.target
  if (!isBox(el)) return
  // Codes and numbers get no red underline; everything else does
  if (kindOf(el) === 'skip') {
    if (el.getAttribute('spellcheck') === null) el.spellcheck = false
  } else if (el.getAttribute('spellcheck') === null) {
    el.spellcheck = true
  }
}

/** The last word, when the box is left right after it (no space typed after it), if it is a known typo */
function fixLastWord(value: string): string {
  const match = /(^|[\s("'])([A-Za-z]{2,})$/.exec(value)
  const right = match ? TYPOS[match[2].toLowerCase()] : undefined
  if (!match || !right || right === match[2].toLowerCase()) return value
  return value.slice(0, value.length - match[2].length) + matchCase(match[2], right)
}

function onFocusOut(event: Event) {
  const el = event.target
  if (!isBox(el) || !el.value) return
  const kind = kindOf(el)
  if (kind === 'skip') return
  const fixed = fixLastWord(el.value)
  const next = kind === 'title' ? titleCase(fixed) : kind === 'sentence' ? sentenceCase(fixed) : fixed
  if (next !== el.value) setValue(el, next)
}

let installed = false

export function installTextAssist() {
  if (installed || typeof document === 'undefined') return
  installed = true
  document.addEventListener('input', onInput)
  document.addEventListener('focusin', onFocusIn)
  document.addEventListener('focusout', onFocusOut)
}
