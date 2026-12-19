#!/usr/bin/env node
// Keeps the record of the flag pictures that came into src/assets/icons/i18n with their source,
// and makes those pictures from the files they were fetched as.
//
//   node scripts/flags/flags.mjs --check            the record against the files of the repository
//   node scripts/flags/flags.mjs --check <folder>   and against the fetched pages and files in <folder>
//   node scripts/flags/flags.mjs make <folder>      makes the pictures and fills in the record
//
// The record is scripts/flags/flags.json. Each flag has an entry: the language code its two files
// are named after, the country, the file page of Wikimedia Commons (title, address, when it was
// fetched, its size and SHA-256), what that page states about the file's rights (the names of its
// licence boxes, the page's own words, the notices it has beside them, and the two lines about
// rights of its "Structured data" part), the file that was fetched (address, time, size, SHA-256,
// and its own width and height), and the two pictures made of it (width, height, size, SHA-256).
//
// What a person writes into an entry is the code, the country, the two addresses, the page's
// title and the page's words. `make` writes the rest: it never writes a word of a page.
//
// <folder> holds the fetched files, which are not in the repository:
//   <folder>/pages/<name>.html   the file page, as it was fetched (<name> as in the address, without ".svg")
//   <folder>/files/<name>.svg    the file itself
//   <folder>/requests.tsv        one line a request: time_utc, address, status, bytes
// `--check <folder>` knows a fetched file by its SHA-256 and not by its name, so any folder that
// holds the files will do.
//
// This script asks no server for anything. The files were fetched by a program that names this
// repository to the server, each by its own address, one request at a time.
//
// How a picture is made (`make`): the fetched file is an SVG. ImageMagick draws it with librsvg at
// the smallest whole multiple of the file's own size that is at least 1,280 px high, on white,
// and averages that drawing down to 80 px high (`-scale`: every pixel is the plain average of the
// drawn pixels it covers, so an edge has no halo). The width is the file's own proportions at
// that height, to the nearest pixel. Nothing is drawn on the flag: no border, no rounding, no
// shadow. The .webp is written lossless, so it is that picture pixel for pixel; the .jpg is
// written at quality 95 without chroma subsampling. `--check <folder>` makes every picture again
// and compares the bytes where this machine's ImageMagick is the one the record names.
//
// test/flags.test.mjs holds the repository to `--check` and tries it on copies with one fault each.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..')
export const RECORD = 'scripts/flags/flags.json'
export const FOLDER = 'src/assets/icons/i18n'
/** Every flag picture is this many pixels high. */
export const HEIGHT = 80
/** A flag is drawn at least this many pixels high before it is averaged down: sixteen times HEIGHT. */
const DRAWN = 1280
const COMMONS_PAGE = 'https://commons.wikimedia.org/wiki/File:'
const COMMONS_FILE = 'https://upload.wikimedia.org/wikipedia/commons/'
/** A file of Wikimedia Commons as it was uploaded: not a rendition (`/thumb/`), not an older version (`/archive/`). */
const UPLOADED = /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/[0-9a-f]\/[0-9a-f]{2}\/[^/?#]+$/
/**
 * What a page may call the file's rights for the file to come in: the names its licence boxes carry
 * for programs. "PDM" is Creative Commons' Public Domain Mark 1.0, which marks a work as free of
 * known copyright; "CC0" is its waiver of every right. A box of any other name keeps the file out.
 */
export const GROUNDS = ['Public domain', 'PDM', 'CC0']
const STATES_IT = /public domain|CC0/i
/**
 * Two names more, by letter and no other: the boxes that quote an article of the copyright law of
 * the People's Republic of China, or of the Republic of China, by which the law does not apply to
 * such a work, and that close with the sentence that the work is in the public domain there.
 * Such a box counts as a public-domain box where the longer name it carries for programs begins
 * with "Public domain" and the entry quotes, among what the page states (`rights.states`), the
 * sentence the box closes with, which has the words "public domain". The entry says both under
 * `rights.exempt`, by the box's name. It is no pattern: a box of any third name keeps the file out.
 */
export const EXEMPT = ['PD-PRC-exempt', 'PD-ROC-exempt']
const BEGINS = 'Public domain'
const HAS_THE_WORDS = /public domain/i
/**
 * The two lines about rights that a file page has in its part "Structured data", as the page heads
 * them. That part is a list of statements in the form Wikidata uses, filled in by volunteers and by
 * programs apart from the page's own text. An entry quotes the values of both lines, in the page's
 * order, and an empty list where the page has no such line.
 */
export const STRUCTURED = ['copyright status', 'copyright license']

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')

/** The width of a picture HEIGHT pixels high of a flag that is `width` by `height`. */
export const widthFor = (width, height) => Math.round(HEIGHT * width / height)

/** What kind of picture these bytes are and how large, read from their own header; null for anything else. */
export function pictureSize(bytes) {
  if (bytes.length > 30 && bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP') {
    const chunk = bytes.toString('latin1', 12, 16)
    if (chunk === 'VP8 ' && bytes[23] === 0x9d && bytes[24] === 0x01 && bytes[25] === 0x2a)
      return { kind: 'webp', width: bytes.readUInt16LE(26) & 0x3fff, height: bytes.readUInt16LE(28) & 0x3fff }
    if (chunk === 'VP8L' && bytes[20] === 0x2f) {
      const bits = bytes.readUInt32LE(21)
      return { kind: 'webp', width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 }
    }
    if (chunk === 'VP8X') return { kind: 'webp', width: bytes.readUIntLE(24, 3) + 1, height: bytes.readUIntLE(27, 3) + 1 }
    return null
  }
  if (bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    // A JPEG is a row of segments; the one that starts a frame has the size.
    let at = 2
    while (at + 9 < bytes.length && bytes[at] === 0xff) {
      const marker = bytes[at + 1]
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc)
        return { kind: 'jpg', width: bytes.readUInt16BE(at + 7), height: bytes.readUInt16BE(at + 5) }
      if (marker === 0xd9 || marker === 0xda) return null
      at += 2 + bytes.readUInt16BE(at + 2)
    }
  }
  return null
}

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', sect: '§', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', ndash: '–', mdash: '—', hellip: '…' }
const unescape = text => text.replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (whole, dec, hex, name) =>
  dec ? String.fromCodePoint(Number(dec)) : hex ? String.fromCodePoint(parseInt(hex, 16)) : NAMED[name] ?? whole)

/** The words of a page: its text without the markup, then the words of its tooltips. */
export function pageWords(page) {
  const body = page.replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, ' ')
  const tooltips = [...body.matchAll(/\stitle="([^"]*)"/gi)].map(match => match[1])
  return unescape(body.replace(/<[^>]*>/g, ' ') + ' ' + tooltips.join(' '))
}

/** Words without their spaces: a page breaks its lines where it likes. */
export const squash = words => words.replace(/[\s\u200b\u200e\u200f\u2060\ufeff]+/g, '')

/** What a file page of Wikimedia Commons calls the rights of its file, in the fields its licence boxes carry for programs. */
export function pageGrounds(page) {
  const names = [...page.matchAll(/class="licensetpl(?:_|&#95;)short"[^>]*>([^<]*)</g)].map(match => unescape(match[1]).trim())
  return [...new Set(names)]
}

const strip = markup => unescape(markup.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()

/**
 * The licence boxes of a file page, in the page's order: the name each carries for programs, the
 * longer name beside it, and what the box closes with, which is the paragraph that stands before
 * the paragraph of those names (a box whose names stand in a table of their own has no such
 * paragraph, and nothing is asked of what is read for it).
 */
export function pageBoxes(page) {
  const names = [...page.matchAll(/<span\s+class="licensetpl(?:_|&#95;)short"[^>]*>([^<]*)<\/span>/g)]
  const paragraph = /<p(?=[\s>])[^>]*>/g
  return names.map((match, at) => {
    const after = page.slice(match.index + match[0].length, names[at + 1]?.index ?? page.length)
    const longer = /<span\s+class="licensetpl(?:_|&#95;)long"[^>]*>([\s\S]*?)<\/span>/.exec(after)
    const before = page.slice(0, match.index)
    const opened = [...before.matchAll(paragraph)].map(found => found.index)
    // The paragraph the names stand in is the last one opened; the one before it is closed before that.
    const own = opened.at(-1) ?? -1
    const start = opened.at(-2) ?? -1
    const end = start < 0 ? -1 : before.indexOf('</p>', start)
    return { name: unescape(match[1]).trim(), longer: longer ? strip(longer[1]) : '', closes: end < 0 || end > own ? '' : strip(before.slice(start, end)) }
  })
}

/** Where a line of a file page's part "Structured data" begins, as the pages that were read write it. */
const PANEL = /<div id=(['"])(P\d+)\1 data-mw-property=(['"])\2\3/g

/** The lines of a file page's part "Structured data": each heading as the page shows it, with the values under it. */
export function pageStructured(page) {
  const lines = {}
  const label = /<h4 class=(['"])wbmi-entity-label\1>([\s\S]*?)<\/h4>/
  const starts = [...page.matchAll(PANEL)]
  starts.forEach((start, at) => {
    // A panel runs to the next one. Its head comes first, then an item for each value.
    const [head, ...items] = page.slice(start.index, starts[at + 1]?.index ?? page.length).split(/class=(?:'wbmi-item wbmi-item-read'|"wbmi-item wbmi-item-read")/)
    const heading = strip(label.exec(head)?.[2] ?? '')
    if (heading) lines[heading] = [...(lines[heading] ?? []), ...items.map(item => strip(label.exec(item)?.[2] ?? ''))]
  })
  return lines
}

/**
 * What a page holds of structured data that the reader above did not read. A page can write that part
 * another way than the pages that were read, and would then read as a page without the lines.
 */
export function structuredUnread(page) {
  const marked = (page.match(/\bdata-mw-property=/g) ?? []).length
  const read = Object.keys(pageStructured(page)).length
  const unknown = 'the reader of that part (pageStructured) does not know how this page writes it'
  if (marked > read) return [`the fetched page marks ${marked} lines of structured data and ${read} were read: ${unknown}`]
  if (!read && /Structured data/.test(pageWords(page))) return [`the fetched page has a part "Structured data" and no line of it was read: ${unknown}`]
  return []
}

/**
 * A box that a page sets as it sets a notice and that is none: a tip on how to show the flag with
 * a border round it. It says nothing about the file's rights or its use, so no entry quotes it.
 */
const A_TIP = /^It is easy to put a border around this flag image\b/

/** The words of every box of a file page that the page marks as a notice about the use of its file. */
export function pageNotices(page) {
  const boxes = []
  for (const start of page.matchAll(/<([a-z]+)\b[^>]*\sclass="[^"]*\brestrictiontemplate\b[^"]*"[^>]*>/g)) {
    // The box ends where the element that opens it is closed.
    const walk = new RegExp(`<${start[1]}\\b|</${start[1]}\\s*>`, 'g')
    walk.lastIndex = start.index
    let [depth, end] = [0, page.length]
    for (let at = walk.exec(page); at; at = walk.exec(page)) {
      depth += at[0].startsWith('</') ? -1 : 1
      if (!depth) { end = walk.lastIndex; break }
    }
    boxes.push(strip(page.slice(start.index, end).replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, ' ')))
  }
  return boxes.filter(words => !A_TIP.test(words))
}

/** What an entry quotes of its page's structured data that says neither public domain nor CC0: "<line>: <value>". */
export function saysOtherwise(flag) {
  const structured = flag?.rights?.structured ?? {}
  return STRUCTURED.flatMap(line => (Array.isArray(structured[line]) ? structured[line] : []).filter(value => !STATES_IT.test(value)).map(value => `${line}: ${value}`))
}

/** The size an SVG says it has: its width and height where it gives both as plain numbers, else its viewBox. */
export function svgSize(svg) {
  const root = /<svg\b[^>]*>/i.exec(svg)?.[0] ?? ''
  const plain = name => new RegExp(`\\s${name}="([0-9.]+)(?:px)?"`).exec(root)?.[1]
  const [width, height] = [plain('width'), plain('height')]
  if (width && height) return { width: Number(width), height: Number(height) }
  const box = /\sviewBox="\s*[-0-9.]+[\s,]+[-0-9.]+[\s,]+([0-9.]+)[\s,]+([0-9.]+)\s*"/.exec(root)
  return box ? { width: Number(box[1]), height: Number(box[2]) } : null
}

/** What an SVG holds that could run, or read another file, while it is drawn. */
export function svgReaches(svg) {
  const found = []
  for (const [what, pattern] of [
    ['a script', /<script\b/i], ['a handler', /\son[a-z]+\s*=/i], ['a picture', /<image\b/i], ['a foreign object', /<foreignObject\b/i],
    ['an entity', /<!ENTITY/i], ['an import', /@import/i], ['a link that is not into the file itself', /\bhref\s*=\s*["'](?!#)/i],
    ['an address in a style', /url\(\s*["']?(?!#)/i], ['an instruction', /<\?(?!xml\s)/i],
  ]) if (pattern.test(svg)) found.push(what)
  return found
}

const isText = value => typeof value === 'string' && value.trim() !== ''
/** Whether two names of a file are one name: an address can write a letter as it is or as its escape. */
function sameName(one, other) {
  try {
    return decodeURIComponent(one) === decodeURIComponent(other)
  } catch {
    return one === other
  }
}
/** The title of the file page whose address ends with this name; null for a name no address can end with. */
function titleOf(name) {
  try {
    return `File:${decodeURIComponent(name).replace(/_/g, ' ')}`
  } catch {
    return null
  }
}
const isHash = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value)
const isTime = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(value)
const isCount = value => Number.isInteger(value) && value > 0

/** The record of a tree, or the reason it cannot be read. */
export function readRecord(root = ROOT) {
  const path = join(root, RECORD)
  if (!existsSync(path)) return { error: `${RECORD} is not there` }
  let record
  try {
    record = JSON.parse(readFileSync(path, 'utf8'))
  } catch (error) {
    return { error: `${RECORD} is not JSON: ${error.message}` }
  }
  if (record === null || typeof record !== 'object' || Array.isArray(record)) return { error: `${RECORD} is not a record: it holds ${JSON.stringify(record).slice(0, 40)}` }
  return { record }
}

/**
 * What is wrong between the record and the files of a tree: an empty list when nothing is.
 * It reads the record and the folder of flags and nothing else.
 */
export function faults(root = ROOT) {
  const { record, error } = readRecord(root)
  if (error) return [error]
  const found = []
  const flags = Array.isArray(record.flags) ? record.flags : (found.push('"flags" is not a list'), [])
  const before = Array.isArray(record.before) ? record.before : (found.push('"before" is not a list'), [])
  if (record.height !== HEIGHT) found.push(`"height" is ${record.height}: every flag picture is ${HEIGHT} px high`)
  if (!isText(record.tool)) found.push('"tool" does not say what made the pictures')

  const codes = flags.map(flag => flag?.code)
  for (const code of new Set(codes.filter((code, at) => codes.indexOf(code) !== at))) found.push(`${code}: two entries`)
  for (const code of codes.filter(code => before.includes(code))) found.push(`${code}: an entry, and also listed under "before"`)

  for (const flag of flags) {
    const code = flag?.code
    const say = text => found.push(`${code}: ${text}`)
    if (!isText(code) || !/^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(code)) { found.push(`an entry whose code is ${JSON.stringify(code)}`); continue }
    if (!isText(flag.country)) say('no country')

    const page = flag.page ?? {}
    if (!isText(page.address) || !page.address.startsWith(COMMONS_PAGE) || /[?#]/.test(page.address))
      say(`page.address is not a file page of Wikimedia Commons, ${COMMONS_PAGE}<name>`)
    const name = isText(page.address) ? page.address.slice(COMMONS_PAGE.length) : ''
    if (page.title !== titleOf(name)) say('page.title is not the title of the page at page.address')
    const file = flag.file ?? {}
    if (!isText(file.address) || !UPLOADED.test(file.address))
      say(`file.address is not a file of Wikimedia Commons as it was uploaded, ${COMMONS_FILE}<x>/<xy>/<name>`)
    else if (!sameName(file.address.split('/').pop(), name)) say('file.address is not the file of the page at page.address')
    for (const [what, fetched] of [['page', page], ['file', file]]) {
      if (!isTime(fetched.fetched)) say(`${what}.fetched is not the time of a request (UTC, to the second)`)
      if (!isCount(fetched.bytes)) say(`${what}.bytes is not a size`)
      if (!isHash(fetched.sha256)) say(`${what}.sha256 is not a SHA-256`)
    }
    if (!isCount(file.width) || !isCount(file.height)) say('file.width and file.height do not give the size the file says it has')

    const rights = flag.rights ?? {}
    const named = Array.isArray(rights.named) ? rights.named : []
    if (!named.length || !named.every(name => GROUNDS.includes(name) || EXEMPT.includes(name)))
      say(`rights.named is ${JSON.stringify(rights.named)}: a flag comes in where every licence box of its page is one of ${GROUNDS.join(', ')}, `
        + `or one of ${EXEMPT.join(', ')} with what rights.exempt says of such a box`)
    const states = Array.isArray(rights.states) ? rights.states : []
    if (!states.length || !states.every(isText)) say('rights.states does not quote what the page states about the rights')
    else if (!states.some(words => STATES_IT.test(words))) say('rights.states quotes no words that say public domain or CC0')
    // One of the two boxes that count by name: its longer name, and the sentence it closes with, which rights.states quotes.
    const boxes = named.filter(name => EXEMPT.includes(name))
    const exempt = rights.exempt
    if (exempt !== undefined && (exempt === null || typeof exempt !== 'object' || Array.isArray(exempt))) say('rights.exempt does not say of each such box, by its name, its longer name and the sentence it closes with')
    else if (exempt !== undefined && !boxes.length) say(`rights.exempt is there, and rights.named has neither ${EXEMPT.join(' nor ')}`)
    else {
      for (const name of Object.keys(exempt ?? {})) if (!boxes.includes(name)) say(`rights.exempt speaks of ${name}, which rights.named does not have`)
      for (const name of boxes) {
        const said = exempt?.[name]
        if (said === null || typeof said !== 'object') { say(`rights.exempt does not say, for the box ${name}, the longer name it carries for programs and the sentence it closes with`); continue }
        if (!isText(said.longer) || !said.longer.startsWith(BEGINS))
          say(`rights.exempt: the longer name of the box ${name} is ${JSON.stringify(said.longer)}, and such a box counts only where that name begins with "${BEGINS}"`)
        if (!isText(said.closes) || !HAS_THE_WORDS.test(said.closes))
          say(`rights.exempt: the sentence the box ${name} closes with is ${JSON.stringify(said.closes)}, and such a box counts only where that sentence has the words "public domain"`)
        else if (!states.includes(said.closes)) say(`rights.exempt: rights.states does not quote the sentence the box ${name} closes with`)
      }
    }
    if (!Array.isArray(rights.also) || !rights.also.every(isText)) say('rights.also is not a list of the notices the page has beside its statement')
    const structured = rights.structured ?? {}
    if (JSON.stringify(Object.keys(structured)) !== JSON.stringify(STRUCTURED) || !STRUCTURED.every(line => Array.isArray(structured[line]) && structured[line].every(isText)))
      say(`rights.structured does not quote the two lines about rights of the page's structured data, ${STRUCTURED.map(line => `"${line}"`).join(' and ')}, each as a list of its values`)

    const pictures = flag.pictures ?? {}
    if (pictures.height !== HEIGHT) say(`pictures.height is ${pictures.height}, not ${HEIGHT}`)
    if (isCount(file.width) && isCount(file.height) && pictures.width !== widthFor(file.width, file.height))
      say(`pictures.width is ${pictures.width}: a flag of ${file.width} by ${file.height} is ${widthFor(file.width, file.height)} px wide at ${HEIGHT} px high`)
    for (const kind of ['webp', 'jpg']) {
      const path = join(FOLDER, `${code}.${kind}`)
      const pinned = pictures[kind] ?? {}
      if (!isCount(pinned.bytes) || !isHash(pinned.sha256)) say(`pictures.${kind} does not pin its file by size and SHA-256`)
      if (!existsSync(join(root, path))) { say(`${path} is not there`); continue }
      const bytes = readFileSync(join(root, path))
      const size = pictureSize(bytes)
      if (size?.kind !== kind) { say(`${path} is not a ${kind === 'jpg' ? 'JPEG' : 'WebP'} picture`); continue }
      if (size.width !== pictures.width || size.height !== pictures.height)
        say(`${path} is ${size.width} by ${size.height} px, and its entry says ${pictures.width} by ${pictures.height}`)
      if (bytes.length !== pinned.bytes || sha256(bytes) !== pinned.sha256) say(`${path} is not the file its entry pins: run \`make\`, or put the file back`)
    }
  }

  // A flag file that is in the folder has its entry, or is one of the files that were there before the record.
  const known = new Set([...codes, ...before])
  const folder = join(root, FOLDER)
  for (const name of existsSync(folder) ? readdirSync(folder).sort() : (found.push(`${FOLDER} is not there`), [])) {
    const [, code, kind] = /^(.*)\.([^.]+)$/.exec(name) ?? [null, name, '']
    if (!['webp', 'jpg'].includes(kind)) found.push(`${FOLDER}/${name}: a flag is a .webp and a .jpg`)
    else if (!known.has(code)) found.push(`${FOLDER}/${name}: a flag file without an entry in ${RECORD}, which says where a flag is from`)
  }
  return found
}

/** Every file under a folder, by its SHA-256. */
function byHash(folder) {
  const files = new Map()
  const walk = at => {
    for (const entry of readdirSync(at, { withFileTypes: true })) {
      const path = join(at, entry.name)
      if (entry.isDirectory()) walk(path)
      else if (entry.isFile()) files.set(sha256(readFileSync(path)), path)
    }
  }
  walk(folder)
  return files
}

/** What a page that was fetched must hold for an entry: the lines of faults(), with nothing found as an empty list. */
export function pageFaults(flag, page) {
  const found = []
  const words = squash(pageWords(page))
  const title = unescape(/<title>([\s\S]*?)<\/title>/i.exec(page)?.[1] ?? '')
  if (!title.startsWith(flag.page.title)) found.push(`the fetched page is titled "${title}", not "${flag.page.title}"`)
  if (!page.includes(flag.file.address.replace(/^https:/, ''))) found.push(`the fetched page does not name ${flag.file.address}`)
  const rights = flag.rights ?? {}
  const [states, also, named] = [rights.states, rights.also, rights.named].map(list => Array.isArray(list) ? list : [])
  for (const [field, quotes] of [['states', states], ['also', also]])
    for (const quote of quotes)
      if (!words.includes(squash(quote))) found.push(`rights.${field}: these words are not on the fetched page: "${quote}"`)
  const grounds = pageGrounds(page)
  if (!grounds.length) found.push('the fetched page has no licence box that names the file\'s rights')
  if (JSON.stringify([...grounds].sort()) !== JSON.stringify([...named].sort()))
    found.push(`the licence boxes of the fetched page are named ${JSON.stringify(grounds)}, and rights.named says ${JSON.stringify(rights.named)}`)
  // A box that counts by its name: the page gives it the longer name the entry says, and closes it with the sentence the entry says.
  const whole = words => String(words ?? '').replace(/[\s\u00a0]+/g, ' ').trim()
  for (const box of pageBoxes(page).filter(box => EXEMPT.includes(box.name))) {
    const said = rights.exempt?.[box.name]
    if (said === null || typeof said !== 'object') { found.push(`the fetched page has a box ${box.name}, and rights.exempt does not say its longer name and the sentence it closes with`); continue }
    if (whole(box.longer) !== whole(said.longer))
      found.push(`rights.exempt: the box ${box.name} of the fetched page carries the longer name "${box.longer}", and the entry says "${said.longer}"`)
    const [closes, quoted] = [whole(box.closes), whole(said.closes)]
    // The sentence, whole: the box's last paragraph is it, or begins with it and goes on with another sentence.
    if (!quoted || !/[.!?]$/.test(quoted) || !(closes === quoted || closes.startsWith(`${quoted} `)))
      found.push(`rights.exempt: the box ${box.name} of the fetched page closes with "${box.closes.slice(0, 200)}", and the entry says "${said.closes}"`)
  }
  // Every box the page marks as a notice about the file's use is quoted, at least in part.
  const quoted = also.map(squash)
  for (const notice of pageNotices(page))
    if (!quoted.some(quote => squash(notice).includes(quote))) found.push(`rights.also quotes nothing of this notice of the fetched page: "${notice.slice(0, 120)}"`)
  found.push(...structuredUnread(page))
  const lines = pageStructured(page)
  for (const line of STRUCTURED)
    if (JSON.stringify(lines[line] ?? []) !== JSON.stringify(rights.structured?.[line] ?? null))
      found.push(`rights.structured: the fetched page's structured data says ${JSON.stringify(lines[line] ?? [])} under "${line}", and the entry says ${JSON.stringify(rights.structured?.[line])}`)
  return found
}

/** What this machine's ImageMagick is, as the record names it; null where there is none. */
export function tool() {
  try {
    const version = /^Version: (ImageMagick \S+ \S+ \S+)/m.exec(execFileSync('convert', ['-version'], { encoding: 'utf8' }))?.[1]
    const formats = execFileSync('convert', ['-list', 'format'], { encoding: 'utf8' })
    const part = (coder, library) => new RegExp(`^\\s*${coder}\\*?\\s.*\\((?:${library} )?([^)\\[]+)`, 'm').exec(formats)?.[1].trim()
    const [rsvg, webp, jpeg] = [part('SVG', 'RSVG'), part('WEBP', 'libwebp'), part('JPEG', 'libjpeg-turbo')]
    return version && rsvg && webp && jpeg ? `${version}, librsvg ${rsvg}, libwebp ${webp}, libjpeg-turbo ${jpeg}` : null
  } catch {
    return null
  }
}

/**
 * ImageMagick, with `scratch` as the folder it keeps its own temporary files in. It leaves a link there
 * for every SVG it reads, so it is handed the script's scratch folder, and the link goes with that folder.
 */
const convert = (args, scratch) => execFileSync('convert', args, {
  encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, MAGICK_TEMPORARY_PATH: scratch, MAGICK_TMPDIR: scratch, TMPDIR: scratch },
})

/** The three files draw() makes in its folder. */
const DRAWN_FILES = ['scaled.png', 'flag.webp', 'flag.jpg']

/** Takes a scratch folder away with what is in it: the drawn files and what ImageMagick left there. A link is taken away, never followed. */
function clear(scratch) {
  for (const name of readdirSync(scratch)) unlinkSync(join(scratch, name))
  rmdirSync(scratch)
}

/** Makes the two pictures of one fetched SVG into a folder; returns their bytes and the sizes that were read. */
function draw(svgPath, into) {
  const svg = readFileSync(svgPath, 'utf8')
  const reaches = svgReaches(svg)
  if (reaches.length) throw new Error(`${svgPath} holds ${reaches.join(', ')}: it is not drawn`)
  const own = svgSize(svg)
  const [width, height] = convert([svgPath, '-format', '%w %h', 'info:'], into).trim().split(' ').map(Number)
  if (!own || own.width !== width || own.height !== height)
    throw new Error(`${svgPath} says it is ${own?.width} by ${own?.height}, and ImageMagick reads ${width} by ${height}`)
  const density = String(96 * Math.ceil(DRAWN / height))
  if (Number(convert(['-background', 'none', '-density', density, svgPath, '-format', '%[fx:minima.a]', 'info:'], into)) !== 1)
    throw new Error(`${svgPath} does not cover its whole ground: the picture would show the paper it is drawn on`)
  const wide = widthFor(width, height)
  const [scaled, webp, jpg] = DRAWN_FILES.map(name => join(into, name))
  convert(['-background', 'white', '-density', density, svgPath, '-alpha', 'remove', '-alpha', 'off', '-scale', `${wide}x${HEIGHT}!`, '-strip', `PNG24:${scaled}`], into)
  convert([scaled, '-strip', '-quality', '100', '-define', 'webp:lossless=true', '-define', 'webp:method=6', webp], into)
  convert([scaled, '-strip', '-quality', '95', '-sampling-factor', '1x1', '-interlace', 'none', jpg], into)
  return { width, height, wide, webp: readFileSync(webp), jpg: readFileSync(jpg) }
}

/** What is wrong between the record and the fetched files of a folder. */
export function fetchedFaults(folder, root = ROOT) {
  const { record, error } = readRecord(root)
  if (error) return { found: [error], notes: [] }
  const found = []
  const notes = []
  if (!existsSync(folder) || !statSync(folder).isDirectory()) return { found: [`${folder} is not a folder: it is to hold the fetched pages and files`], notes }
  const files = byHash(folder)
  const mine = tool()
  const again = mine && mine === record.tool
  notes.push(again ? `the pictures are made again with ${mine}` : `the pictures are not made again: the record names ${record.tool}, and this machine has ${mine ?? 'no ImageMagick'}`)
  const scratch = again ? mkdtempSync(join(tmpdir(), 'flags-')) : null
  try {
    for (const flag of record.flags ?? []) {
      const say = text => found.push(`${flag.code}: ${text}`)
      const page = files.get(flag.page?.sha256)
      const file = files.get(flag.file?.sha256)
      if (!page) say(`no file in the folder has the SHA-256 of the page, ${flag.page?.sha256}`)
      else {
        if (statSync(page).size !== flag.page.bytes) say(`page.bytes is ${flag.page.bytes}, and the fetched page has ${statSync(page).size}`)
        pageFaults(flag, readFileSync(page, 'utf8')).forEach(say)
      }
      if (!file) { say(`no file in the folder has the SHA-256 of the file, ${flag.file?.sha256}`); continue }
      if (statSync(file).size !== flag.file.bytes) say(`file.bytes is ${flag.file.bytes}, and the fetched file has ${statSync(file).size}`)
      const svg = readFileSync(file, 'utf8')
      const own = svgSize(svg)
      if (own?.width !== flag.file.width || own?.height !== flag.file.height)
        say(`the fetched file says it is ${own?.width} by ${own?.height}, and the entry says ${flag.file.width} by ${flag.file.height}`)
      svgReaches(svg).forEach(what => say(`the fetched file holds ${what}`))
      if (!again) continue
      try {
        const made = draw(file, scratch)
        for (const kind of ['webp', 'jpg'])
          if (sha256(made[kind]) !== flag.pictures?.[kind]?.sha256) say(`${FOLDER}/${flag.code}.${kind} is not what is made of the fetched file`)
      } catch (problem) {
        say(problem.message)
      }
    }
  } finally {
    if (scratch) clear(scratch)
  }
  return { found, notes }
}

/** Makes the pictures of every entry from the fetched files and fills in what is measured. */
function make(folder) {
  const { record, error } = readRecord()
  if (error) throw new Error(error)
  const mine = tool()
  if (!mine) throw new Error('`convert` of ImageMagick, with librsvg, libwebp and libjpeg-turbo, is what makes the pictures, and it is not on this machine')
  if (!existsSync(join(folder, 'requests.tsv'))) throw new Error(`${folder} does not hold requests.tsv, the list of the requests the pages and files came by`)
  const requests = new Map(readFileSync(join(folder, 'requests.tsv'), 'utf8').split('\n').slice(1).filter(Boolean)
    .map(line => line.split('\t')).map(([time, address, status, bytes]) => [address, { time, status, bytes: Number(bytes) }]))
  const scratch = mkdtempSync(join(tmpdir(), 'flags-'))
  // Whatever stops the making, the scratch folder goes.
  try {
    for (const flag of record.flags) {
      const name = flag.page.address.slice(COMMONS_PAGE.length)
      const paths = { page: join(folder, 'pages', `${name.replace(/\.svg$/, '')}.html`), file: join(folder, 'files', name) }
      for (const what of ['page', 'file']) {
        if (!existsSync(paths[what])) throw new Error(`${flag.code}: ${paths[what]} is not there`)
        const bytes = readFileSync(paths[what])
        const request = requests.get(flag[what].address)
        if (request?.status !== '200' || request.bytes !== bytes.length)
          throw new Error(`${flag.code}: requests.tsv has no answer of ${bytes.length} bytes for ${flag[what].address}`)
        Object.assign(flag[what], { fetched: request.time, bytes: bytes.length, sha256: sha256(bytes) })
      }
      const wrong = pageFaults(flag, readFileSync(paths.page, 'utf8'))
      if (wrong.length) throw new Error(`${flag.code}: ${wrong.join('; ')}`)
      const made = draw(paths.file, scratch)
      Object.assign(flag.file, { width: made.width, height: made.height })
      flag.pictures = { width: made.wide, height: HEIGHT }
      for (const kind of ['webp', 'jpg']) {
        writeFileSync(join(ROOT, FOLDER, `${flag.code}.${kind}`), made[kind])
        flag.pictures[kind] = { bytes: made[kind].length, sha256: sha256(made[kind]) }
      }
      console.log(`${flag.code}: ${flag.country}, ${made.width} by ${made.height} drawn as ${made.wide} by ${HEIGHT} px (${made.webp.length} and ${made.jpg.length} bytes)`)
    }
  } finally {
    clear(scratch)
  }
  Object.assign(record, { height: HEIGHT, tool: mine })
  writeFileSync(join(ROOT, RECORD), JSON.stringify(record, null, 2) + '\n')
}

/** Whether the script was started as a command: also by a path that has a link in it, which Node resolves for the script and not for the argument. */
function startedAsCommand() {
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
  } catch {
    return false
  }
}

if (process.argv[1] && startedAsCommand()) {
  const [command, folder] = process.argv.slice(2)
  if (command === 'make' && folder) {
    try {
      make(folder)
    } catch (problem) {
      console.error(problem.message)
      process.exit(1)
    }
  } else if (command === '--check') {
    const found = faults()
    let notes = []
    if (folder && found.length) {
      // The fetched files are held to a record that holds together: first put right what is named.
      notes = ['the fetched pages and files were not looked at: the record is not in order yet']
    } else if (folder) {
      const fetched = fetchedFaults(folder)
      found.push(...fetched.found)
      notes = fetched.notes
    }
    const { record } = readRecord()
    for (const line of found) console.error(line)
    for (const note of notes) console.log(note)
    if (found.length) process.exit(1)
    console.log(`${record.flags.length} flags, each with its entry and its two pictures ${HEIGHT} px high${folder ? ', and each entry with its fetched page and file' : ''}`)
    // Said at every check, so that it is not read once and forgotten.
    for (const flag of record.flags)
      for (const other of saysOtherwise(flag)) console.log(`${flag.code}: the structured data of its page also says, as the entry quotes it, "${other}"`)
  } else {
    console.error('node scripts/flags/flags.mjs --check [<folder with the fetched files>] | make <folder with the fetched files>')
    process.exit(2)
  }
}
