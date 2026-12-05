#!/usr/bin/env node
// The bird side of a card's page, held to its record.
//
//   node scripts/bird-side/check.mjs     prints what does not hold; ends with 1 when anything does not
//
// test/bird-side.test.mjs runs the same check in CI, and runs it again on faults it plants.
//
// It reads the pages as the app is given them (src/assets/data/bird-side/<bird>.json) and does not take
// the generator's word for them. Every text of a page has to be one of three things:
//
//   a statement   with a line in record/FACTS.tsv for each passage it rests on. Words given as the book's
//                 stand in the passage letter for letter; a figure is the book's figure times the stated
//                 factor; a short plain sentence was read against its passages by a second reader, as it
//                 stands, and found to say nothing more; a note that a thing was read for and not found
//                 was read against the pages it names, as it stands, and found true.
//   a made text   with a line in record/PAGE-TEXTS.tsv, and made of what that line says: a passage of the
//                 proved data, a line of a list, a line about a picture that a second reader held against
//                 the picture, a number of a ruler.
//   a label       the site's own words: a line of labels.txt and a row of every language file.
//
// A text that is none of the three is a text outside every mark. The template writes no word and sets
// no text by a binding, and a stylesheet of the part writes none with `content`: the page's file is the
// one place a text comes from. A bar is as wide as its number says.
// The data is the data that proof/proof.py proved against the scans (data/proved.json). Every picture
// and icon is the file its list names, and every outside file has the address, the SHA-256 and the time
// of its fetching on record.
//
// Node only, no package, no request.
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { APP, AXIS_ENDS, FACT_COLUMNS, RECORD, TEXT_COLUMNS, inputs, make } from './make.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const HERE = 'scripts/bird-side'
export const PICTURES = 'src/assets/bird-side'
export const STYLES = 'src/app/bird-side'
export const TEMPLATE = `${STYLES}/bird-side.component.html`
const LANGUAGES = 'src/assets/data/i18n'

/** What may stand on a page outside every mark: the marks of a quotation, of a cut, and punctuation. */
export const LOOSE = /^[\s“”…·(),.;:—–-]*$/u
/** The marks a made text can stand under, and the attribute each has on the page. */
export const MARKS = ['source', 'alt', 'passage', 'credit', 'whose', 'conv', 'numlabel', 'looked', 'axis']
/**
 * What a stylesheet of the part may put on the page with `content`: nothing (a box that is only
 * drawn), the letter of the small "i", and the number of a fun fact.
 */
const WRITTEN_BY_A_STYLESHEET = new Set(["''", 'none', 'normal', "'i'", 'counter(fact)'])
/** The bindings that set an element's text without `{{ }}`, where neither test would read it in the template. */
const SETS_TEXT = ['textContent', 'innerText', 'innerHTML', 'outerHTML']
/** The hosts a link of the bird side may lead to. */
const LINKS = [/^https:\/\/archive\.org\/details\/[\w.-]+(\/page\/[\w-]+\/mode\/1up)?$/, /^https:\/\/game-icons\.net$/,
  /^https:\/\/creativecommons\.org\/licenses\/by\/3\.0\/$/]

const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex')
const short = text => text.length > 70 ? text.slice(0, 67) + '…' : text

/**
 * The files the check reads. `changed` lays other contents over the repository's: {path from the top
 * of the repository: text, bytes, or null for a file that is not there}. That is how a test plants a fault.
 */
export function tree(changed = {}) {
  const has = file => Object.prototype.hasOwnProperty.call(changed, file)
  const bytes = file => {
    if (has(file)) {
      if (changed[file] === null) throw new Error(`${file} is not there`)
      return Buffer.from(changed[file])
    }
    return fs.readFileSync(path.join(ROOT, file))
  }
  return {
    bytes,
    read: file => bytes(file).toString('utf8'),
    list: dir => {
      const names = new Set(fs.existsSync(path.join(ROOT, dir)) ? fs.readdirSync(path.join(ROOT, dir)) : [])
      for (const file of Object.keys(changed)) {
        if (path.dirname(file) !== dir) continue
        if (changed[file] === null) names.delete(path.basename(file))
        else names.add(path.basename(file))
      }
      return [...names].sort()
    },
  }
}

/** The lines of one of the record's tables, as objects by column. Its cells hold no tab and no line end. */
export function table(text, columns) {
  const [head, ...lines] = text.split('\n').filter(Boolean)
  if (head !== columns.join('\t')) throw new Error('the columns are not ' + columns.join(', '))
  return lines.map(line => Object.fromEntries(line.split('\t').map((cell, k) => [columns[k], cell])))
}

/** The words of an entry of the proved data, its parts joined as the data says they join. */
function wordsOf(entry) {
  return entry.parts.reduce((out, part, k) => {
    const joins = part.joins ?? ''
    return k === 0 ? part.text : joins.includes('word') ? out + part.text : joins ? out + ' ' + part.text : out + ' … ' + part.text
  }, '')
}

/** The size of a WebP picture, from its header. */
function webpSize(b) {
  if (b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 12) !== 'WEBP') return null
  const kind = b.toString('latin1', 12, 16)
  if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]
  if (kind === 'VP8L') { const n = b.readUInt32LE(21); return [(n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1] }
  if (kind === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1]
  return null
}

const isObject = x => x !== null && typeof x === 'object' && !Array.isArray(x)
const keysAre = (x, must, may = []) => must.every(k => k in x) && Object.keys(x).every(k => must.includes(k) || may.includes(k))

/**
 * Everything a page's file holds, sorted into what it is. A string that is not part of a statement, a
 * made text or a label, and not one of the few things that are no text (an address, the name of a
 * colour or an icon), is a stray: a text outside every mark.
 */
function sort(page) {
  const found = { statements: [], agains: [], texts: [], labels: [], bars: [], pictures: [], rows: [], links: [], strays: [], loose: [] }
  const NO_TEXT = { schema: /^bird-side-page\/1$/, bird: /./, kind: /^(lives|breeds|winters|all-year)$/, colour: /^(veg|animal)$/,
    icon: /^[a-z-]+\/[a-z-]+$/, as: /^(bar|span|other)$/, card: /^common$/ }
  const walk = (x, where, key) => {
    if (Array.isArray(x)) return x.forEach((y, k) => walk(y, `${where}[${k}]`, key))
    if (typeof x === 'string') {
      if (key === 'scan' || key === 'collection' || key === 'licence') found.links.push({ where, url: x })
      else if (key === 'open' || key === 'close') found.loose.push({ where, text: x })
      else if (!(NO_TEXT[key]?.test(x))) found.strays.push({ where, text: x })
      return
    }
    if (!isObject(x)) return
    if (x.again === true && keysAre(x, ['fact', 'again', 'text'])) return found.agains.push({ where, ...x })
    if (typeof x.fact === 'string' && keysAre(x, ['fact', 'kind', 'text', 'open', 'close'], ['value', 'unit', 'info'])) {
      found.statements.push({ where, ...x })
      found.loose.push({ where, text: x.open }, { where, text: x.close })
      if (x.info) {
        if (!keysAre(x.info, ['refs', 'of'], ['looked']) || !Array.isArray(x.info.refs) || x.info.refs.some(r => typeof r !== 'string'))
          found.strays.push({ where: where + '.info', text: JSON.stringify(x.info) })
        else if (x.info.looked) walk(x.info.looked, where + '.info.looked', 'looked')
      }
      return
    }
    if (typeof x.mark === 'string' && keysAre(x, ['mark', 'key', 'text'], ['parts', 'at'])) return found.texts.push({ where, ...x })
    if (keysAre(x, ['label']) && typeof x.label === 'string') return found.labels.push({ where, label: x.label })
    if (keysAre(x, ['entry', 'end', 'width'])) return found.bars.push({ where, ...x })
    if (typeof x.figure === 'string' && typeof x.alt === 'string' && keysAre(x, ['figure', 'width', 'height', 'tall', 'alt', 'credit'], ['caption', 'note'])) {
      found.pictures.push({ where, ...x })
      found.texts.push({ where: where + '.alt', mark: 'alt', key: x.figure, text: x.alt })
      for (const k of ['caption', 'credit', 'note']) if (x[k]) walk(x[k], `${where}.${k}`, k)
      return
    }
    // a row of a ruler or of the food bar: a bar beside the number it is drawn from
    if (x.bar && (x.value || x.number)) found.rows.push({ where, bar: x.bar, number: x.value ?? x.number })
    for (const [k, v] of Object.entries(x)) {
      if (where === 'page' && k === 'icons') continue            // the glyphs of the icons: held to the fetched files below
      walk(v, `${where}.${k}`, k)
    }
  }
  walk(page, 'page')
  return found
}

/** What does not hold of the template: words written in it, and a text drawn outside every mark. */
export function templateProblems(html) {
  const out = []
  if (/\|\s*translate\b/.test(html)) out.push('the template uses `| translate`: a label goes through words(), which follows the language when its file arrives')
  const MARKED = /\[attr\.data-(fact|passage|source|credit|whose|conv|numlabel|looked|axis)\]=|\bdata-card=/
  const QUOTATION_MARKS = new Set(['x.open', 'x.close', 'p.open', 'p.close'])
  const SPOKEN = { '[alt]': ['f.alt'], '[attr.aria-label]': ['nameOf(x)', 'words(bar.label.label)', 'seen().has(f.figure) ? null : f.alt'] }
  const VOID = new Set(['img', 'br', 'hr', 'input'])
  const stack = []
  const token = /<!--[\s\S]*?-->|<\/([\w-]+)\s*>|<([\w-]+)((?:"[^"]*"|[^>"])*)>|\{\{([\s\S]*?)\}\}|@let\b[^;]*;|@(?:if|for|else if|else)\b[^{]*\{|\}|([^<{}@]+)/g
  for (const m of html.matchAll(token)) {
    const [whole, closes, opens, attributes, drawn, written] = m
    if (closes) {
      while (stack.length && stack.pop().name !== closes);
    } else if (opens) {
      for (const a of attributes.matchAll(/(\[?[\w.-]+\]?)="([^"]*)"/g)) {
        const [, name, value] = a
        const bare = name.replace(/^\[(attr\.)?|\]$/g, '')
        if (SETS_TEXT.includes(bare)) out.push(`the template sets the text of <${opens}> with ${name}: a text of the page is drawn with {{ }} inside its mark`)
        if (!['alt', 'aria-label', 'title', 'placeholder'].includes(bare)) continue
        if (!SPOKEN[name]?.includes(value)) out.push(`the template gives <${opens}> the ${bare} “${value}”, which is no statement, made text or label of the page’s file`)
      }
      if (!VOID.has(opens) && !/\/\s*$/.test(attributes))
        stack.push({ name: opens, marked: MARKED.test(attributes), label: /\bdata-label\b/.test(attributes), template: opens === 'ng-template' })
    } else if (drawn !== undefined) {
      const what = drawn.trim()
      const inner = stack[stack.length - 1]
      const scope = stack.slice(stack.findLastIndex(e => e.template) + 1)
      if (/\bwords\(/.test(what)) {
        if (!inner?.label) out.push(`the template draws the label {{${what}}} in an element that is not marked data-label`)
      } else if (!QUOTATION_MARKS.has(what) && !scope.some(e => e.marked)) {
        out.push(`the template draws {{${what}}} outside every mark`)
      }
    } else if (written !== undefined) {
      const text = written.replace(/&(ngsp|nbsp);/g, ' ')
      if (!LOOSE.test(text)) out.push(`words are written in the template: “${short(text.trim())}”. A text of the page is a statement, a made text or a label, and comes from the page’s file`)
    } else if (whole.startsWith('<!--') || whole.startsWith('@') || whole === '}') {
      continue
    }
  }
  return out
}

/** What does not hold of a stylesheet of the part: a word it writes on the page itself. */
export function stylesheetProblems(name, scss) {
  const out = []
  const rules = scss.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1')
  for (const [, written] of rules.matchAll(/(?<![\w-])content\s*:\s*([^;}]*)/g)) {
    const value = written.trim().replace(/"/g, "'")
    if (!WRITTEN_BY_A_STYLESHEET.has(value))
      out.push(`${name} writes “${short(value)}” on the page with \`content\`: a text of the page is a statement, a made text or a label, and comes from the page’s file`)
  }
  return out
}

/** What does not hold, as a list of sentences; empty when everything holds. */
export function problems(t = tree()) {
  const out = []
  const json = file => JSON.parse(t.read(file))

  // ---- the lists and the data ----
  let all
  try {
    all = inputs(t.read, t.list)
  } catch (error) {
    return [`the specs, the data or the lists cannot be read: ${error.message}`]
  }
  const { works, books, files, pictures, icons, readings } = all

  // the pages and the record are what the generator makes of them
  let made = {}
  try {
    made = make(all)
  } catch (error) {
    out.push(`the generator stops: ${error.message}`)
  }
  const present = file => { try { return t.read(file) } catch { return null } }
  for (const [file, text] of Object.entries(made))
    if (present(file) !== text) out.push(`${file} is not what scripts/bird-side/make.mjs writes from the specs and the data: run it, and read what changes`)
  for (const name of t.list(APP)) if (!(`${APP}/${name}` in made)) out.push(`${APP}/${name} is a file of no bird that has a spec`)

  // the data is the data that was proved against the scans
  const proved = json(`${HERE}/data/proved.json`).files
  const dataFiles = t.list(`${HERE}/data`).filter(name => name !== 'proved.json')
  for (const name of dataFiles) {
    if (!proved[name]) out.push(`data/${name} was never proved against the scans: run proof/proof.py --record`)
    else if (sha256(t.bytes(`${HERE}/data/${name}`)) !== proved[name])
      out.push(`data/${name} is not the file that was proved against the scans: a passage, a figure or a page in it was changed. Run proof/proof.py --record, which refuses what is not in the scan`)
  }
  for (const name of Object.keys(proved)) if (!dataFiles.includes(name)) out.push(`data/proved.json names ${name}, which is not there`)

  // every outside file has its address, its SHA-256 and the time it was fetched
  const fetched = (what, f) => {
    if (!/^https:\/\//.test(f.url ?? '') || !/^[0-9a-f]{64}$/.test(f.sha256 ?? '') || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(f.fetched ?? '') || !(f.bytes > 0))
      out.push(`${what} has no full line of its fetching (address, SHA-256, size, time): a file without one does not go in`)
  }
  for (const [name, f] of Object.entries(files)) fetched(`sources.json: ${name}`, f)
  for (const [name, f] of Object.entries(icons)) fetched(`icons.json: ${name}`, f)
  const licence = json(`${HERE}/icons.json`).licence
  fetched('icons.json: the licence text', { ...licence, url: licence.from })
  for (const [name, p] of Object.entries(pictures)) {
    fetched(`pictures.json: the page picture ${name} is cut from`, p.made_from ?? {})
    if (files[p.made_from?.file]?.sha256 !== p.made_from?.sha256) out.push(`pictures.json: ${name} is cut from a page picture that sources.json does not list under the same SHA-256`)
    if (p.ground?.holds !== true) out.push(`pictures.json: ${name} has no ground on which it is in the public domain`)
  }

  // the pictures and the icons are the files their lists name, and there is no other
  for (const [name, p] of Object.entries(pictures)) {
    let bytes
    try { bytes = t.bytes(`${PICTURES}/${p.file}`) } catch { out.push(`the picture ${p.file} (${name}) is not in ${PICTURES}`); continue }
    if (sha256(bytes) !== p.sha256 || bytes.length !== p.bytes) out.push(`${PICTURES}/${p.file} is not the picture pictures.json records for ${name} (another SHA-256 or size)`)
    const size = webpSize(bytes)
    if (!size || size[0] !== p.size[0] || size[1] !== p.size[1]) out.push(`${PICTURES}/${p.file} is not a WebP of ${p.size.join('×')}, the size pictures.json gives`)
  }
  const pictureFiles = new Set(Object.values(pictures).map(p => p.file))
  for (const name of t.list(PICTURES)) if (!pictureFiles.has(name)) out.push(`${PICTURES}/${name} is a picture without a line in pictures.json: no source, no licence, no fetching on record`)
  const iconFiles = new Set(Object.values(icons).map(i => i.file))
  for (const [name, i] of Object.entries(icons)) {
    let svg
    try { svg = t.bytes(`${HERE}/icons/${i.file}`) } catch { out.push(`the icon ${i.file} (${name}) is not in ${HERE}/icons`); continue }
    if (sha256(svg) !== i.sha256) out.push(`icons/${i.file} is not the file that was fetched (another SHA-256)`)
    // the collection draws a black square and, over it, the glyph in white: the page draws the glyph
    const paths = [...svg.toString('utf8').matchAll(/<path\b[^>]*\bd="([^"]*)"/g)].map(m => m[1])
    if (paths.length !== 2 || paths[1] !== i.glyph) out.push(`icons.json: the glyph of ${name} is not the path of icons/${i.file}, unchanged`)
    if (!i.author || i.licence !== licence.name) out.push(`icons.json: ${name} does not name its maker and the licence ${licence.name}`)
  }
  for (const name of t.list(`${HERE}/icons`)) {
    if (name === licence.file) { if (sha256(t.bytes(`${HERE}/icons/${name}`)) !== licence.sha256) out.push('icons/license.txt is not the licence text that was fetched') }
    else if (!iconFiles.has(name)) out.push(`icons/${name} is a file without a line in icons.json`)
  }

  // ---- the record ----
  let factRows = []
  let textRows = []
  try {
    factRows = table(t.read(`${RECORD}/FACTS.tsv`), FACT_COLUMNS)
    textRows = table(t.read(`${RECORD}/PAGE-TEXTS.tsv`), TEXT_COLUMNS)
  } catch (error) {
    out.push(`the record cannot be read: ${error.message}`)
  }

  // ---- the pages ----
  const index = json(`${APP}/index.json`).birds
  const cards = new Set([...json('src/assets/data/master.json'), ...json('src/assets/data/hummingbirds.json')].map(c => c['Scientific name']))
  const labels = new Map()
  for (const [bird, file] of Object.entries(index)) {
    const say = message => out.push(`${bird}: ${message}`)
    if (!cards.has(bird)) say('no card has this scientific name, so no page would show this bird side')
    const data = all.data[bird]
    if (!data) { say('has a page and no spec'); continue }
    const entry = ref => {
      const from = ref.startsWith('C') && ref.includes(':') ? all.compare : data
      const id = ref.slice(ref.indexOf(':') + 1)
      const e = /^C?H:/.test(ref) ? from.headings.find(h => h.id === id) : from.items.find(i => i.id === id)
      if (!e || e.heading === undefined || e.of) return e
      return { ...e, of: from.headings.find(h => h.id === e.heading)?.of }
    }
    const page = json(`${APP}/${file}.json`)
    const found = sort(page)
    const rowsOf = new Map()
    for (const row of factRows.filter(r => r.bird === bird)) rowsOf.set(row.fact, [...(rowsOf.get(row.fact) ?? []), row])

    for (const s of found.strays) say(`a text outside every mark: “${short(s.text)}” (${s.where}) is no statement, no made text and no label`)
    for (const l of found.loose) if (!LOOSE.test(l.text)) say(`“${short(l.text)}” (${l.where}) stands outside its statement’s mark and is more than a quotation mark or a mark of a cut`)
    for (const l of found.links) if (!LINKS.some(rx => rx.test(l.url))) say(`the link ${l.url} (${l.where}) leads where no link of the bird side may`)
    for (const l of found.labels) labels.set(l.label, bird)

    // a statement and its lines
    const statementOf = new Map()
    for (const s of found.statements) {
      if (statementOf.has(s.fact)) say(`two statements carry the id ${s.fact}`)
      statementOf.set(s.fact, s)
      const rows = rowsOf.get(s.fact)
      if (!rows) { say(`the statement “${short(s.text)}” (${s.fact}) has no line in FACTS.tsv`); continue }
      if (rows[0].shown !== s.text) say(`${s.fact} is shown as “${short(s.text)}” and recorded as “${short(rows[0].shown)}”: a changed word`)
      if (rows[0].kind !== s.kind) say(`${s.fact} is shown as a ${s.kind} and recorded as a ${rows[0].kind}`)
      if (s.kind === 'number' && `${s.value}${s.unit}` !== s.text) say(`the figure and the unit of ${s.fact} are not its text`)
      if (s.info && s.kind !== 'none' && s.info.refs.join(' ') !== rows.map(r => r.entry).join(' '))
        say(`the box of ${s.fact} shows the passages ${s.info.refs.join(', ') || 'none'}; its lines record ${rows.map(r => r.entry).join(', ')}`)
      for (const ref of s.info?.refs ?? []) if (!page.passages?.[ref]) say(`the box of ${s.fact} has no passage ${ref} to show`)
      if (s.kind === 'none') {
        const note = s.info?.looked?.text
        const reading = readings.notFound.find(r => r.bird === bird && r.fact === s.fact && r.note === note)
        if (!note) say(`“${short(s.text)}” (${s.fact}) does not say what was read for it`)
        else if (reading?.verdict !== 'true') say(`the note behind “${short(s.text)}” (${s.fact}) was not read against the pages it names as it stands, or was not found true (readings/not-found.json)`)
      }
    }
    for (const [fact, rows] of rowsOf) if (!statementOf.has(fact)) say(`FACTS.tsv has ${rows.length === 1 ? 'a line' : 'lines'} for ${fact}, which is no statement of the page`)
    for (const a of found.agains) {
      const s = statementOf.get(a.fact)
      if (s?.kind !== 'number' || !s.text.endsWith(a.text)) say(`“${a.text}” beside a bar repeats ${a.fact}, which does not say that`)
    }

    // each line against the proved data
    for (const row of factRows.filter(r => r.bird === bird && r.kind !== 'none')) {
      const e = entry(row.entry)
      if (!e) { say(`the line of ${row.fact} names the entry ${row.entry}, which the proved data does not hold`); continue }
      const passage = wordsOf(e)
      if (row.passage !== passage) say(`the passage recorded for ${row.fact} is not the passage of ${row.entry} in the proved data`)
      if (row.text_layer_sha256 !== files[row.text_layer_file]?.sha256) say(`the line of ${row.fact} names a text layer that sources.json does not list under that SHA-256`)
      const first = row.passage_no.startsWith('1 of')
      if ((row.kind === 'quote' || row.kind === 'word') && first && !passage.includes(row.shown))
        say(`“${short(row.shown)}” (${row.fact}) is given as the book’s words and does not stand in its passage letter for letter`)
      if (row.kind === 'number') {
        const q = e.qualifier ? e.qualifier + ' ' : ''
        const c = e.conversion
        const figure = Number(String(e.value).replace('·', '.'))
        const wanted = c ? `${q}${c.value} ${c.unit}` : e.unit === 'per cent' ? `${q}${e.value}%` : `${q}${e.value} ${e.unit}`
        if (row.shown !== wanted) say(`${row.fact} shows “${row.shown}”; the book’s figure makes “${wanted}”`)
        if (c && !(Math.abs(figure * c.factor - Number(c.value)) <= 0.5 / 10 ** c.decimals + 1e-9))
          say(`${row.fact}: ${e.value} ${e.unit} times ${c.factor} is not ${c.value} ${c.unit}`)
      }
      if (row.kind === 'say' && first) {
        const on = rowsOf.get(row.fact).map(r => ({ entry: r.entry, words: wordsOf(entry(r.entry) ?? { parts: [{ text: '' }] }) }))
        const reading = readings.sentences.find(r => r.bird === bird && r.fact === row.fact && r.sentence === row.shown)
        if (!reading || JSON.stringify(reading.passages) !== JSON.stringify(on))
          say(`the plain sentence “${short(row.shown)}” (${row.fact}) was not read against its passages as it stands (readings/plain-sentences.json): a sentence that was reworded, or rests on other passages, is read again`)
        else if (reading.verdict !== 'nothing more')
          say(`the plain sentence “${short(row.shown)}” (${row.fact}) was read against its passages and not found to say nothing more: ${reading.verdict}`)
      }
    }

    // a made text and its line, and what it is made of
    const lineOf = x => [x.mark, x.key, x.text].join('\t')
    const recorded = new Set(textRows.filter(r => r.bird === bird).map(lineOf))
    const shown = new Set(found.texts.map(lineOf))
    for (const x of found.texts) {
      if (!MARKS.includes(x.mark)) { say(`“${short(x.text)}” stands under the mark ${x.mark}, which is no mark`); continue }
      if (!recorded.has(lineOf(x))) say(`the ${x.mark} text “${short(x.text)}” (${x.key}) has no line in PAGE-TEXTS.tsv`)
      if (x.parts && x.parts.join('') !== x.text) say(`the parts of the ${x.mark} text “${short(x.text)}” are not that text`)
      const e = ['passage', 'whose', 'conv', 'numlabel'].includes(x.mark) ? entry(x.key) : null
      const holds = {
        passage: () => e && x.text === wordsOf(e),
        whose: () => e && [e.by && `Words of ${e.by}.`, e.of && `The book says this ${e.of}.`].includes(x.text),
        conv: () => e && x.text.startsWith(`The book’s own figure: ${e.qualifier ? e.qualifier + ' ' : ''}${e.value} ${e.unit}.`)
          && (!e.conversion || x.text.endsWith(` × ${e.conversion.factor} = ${e.conversion.value} ${e.conversion.unit}.`)),
        numlabel: () => e && x.text === e.label,
        looked: () => readings.notFound.some(r => r.bird === bird && r.fact === x.key && r.note === x.text && r.verdict === 'true'),
        alt: () => readings.pictures.some(r => r.figure === x.key && r.text === x.text && r.agrees === true),
        credit: () => readings.pictures.some(r => r.figure === x.key && r.text === x.text && r.agrees === true)
          || x.text === `Public domain: ${pictures[x.key]?.ground?.says.split(';')[0]}.`,
        axis: () => {
          const tick = /^(eats|built) (\d)\/5 of (\d+)$/.exec(x.key)
          if (!tick) return /^(eats|built) unit$/.test(x.key) && x.text === (x.key.startsWith('eats') ? '%' : 'cm')
          const [, part, k, end] = tick
          return x.text === String(end * k / 5) && x.at === k * 20 && (part === 'eats' ? end === '100' : AXIS_ENDS.includes(Number(end)))
        },
        source: () => {
          if (x.key === 'icons') {
            const makers = [...new Set(Object.keys(page.icons ?? {}).map(i => icons[i]?.author))].sort()
            return x.text === `Food icons by ${makers.join(' and ')}, from game-icons.net, licence CC BY 3.0; shown in the page’s ink.`
          }
          const w = works[x.key]
          return !!w && (x.text === w.cite || x.text === w.year || x.text === `${w.cite}, ${w.year}` || x.text.startsWith(`${w.author}, ${w.title}`) && x.text.includes(w.year))
        },
      }[x.mark]()
      if (!holds) {
        say({
          passage: `the passage “${short(x.text)}” (${x.key}) is not the passage of that entry in the proved data`,
          whose: `“${short(x.text)}” (${x.key}) is not what the proved data says of whose words these are`,
          conv: `“${short(x.text)}” (${x.key}) is not the book’s figure with its conversion`,
          numlabel: `“${short(x.text)}” (${x.key}) is not what the proved data says the figure measures`,
          looked: `the note “${short(x.text)}” (${x.key}) was not read against the pages it names as it stands, or was not found true (readings/not-found.json)`,
          alt: `the description “${short(x.text)}” of the picture ${x.key} was not held against the picture as it stands, or does not agree with it (readings/pictures.json)`,
          credit: `the line “${short(x.text)}” under the picture ${x.key} was not held against the picture as it stands, or does not agree with it (readings/pictures.json)`,
          axis: `the ruler’s “${x.text}” (${x.key}) is not a number of that ruler`,
          source: `the source line “${short(x.text)}” (${x.key}) is not made of the list of works or of icons`,
        }[x.mark])
      }
    }
    for (const row of textRows.filter(r => r.bird === bird)) if (!shown.has(lineOf(row))) say(`PAGE-TEXTS.tsv has the ${row.mark} line “${short(row.text)}” (${row.key}), which the page does not show`)

    // a bar is as wide as its number says, on a ruler that holds every bar and no longer one than needed
    const amountOf = ref => { const e = entry(ref); return e ? Number(e.conversion ? e.conversion.value : e.value) : NaN }
    for (const b of found.bars) {
      const amount = amountOf(b.entry)
      const wide = Number(b.width)
      if (!(Math.abs(wide - 100 * amount / b.end) <= 0.006)) say(`the bar of ${b.entry} is ${b.width}% of its ruler; its number, ${amount} of ${b.end}, is ${(100 * amount / b.end).toFixed(2)}%`)
    }
    for (const r of found.rows) {
      const s = r.number.again ? statementOf.get(r.number.fact) : r.number
      if (rowsOf.get(s?.fact)?.[0]?.entry !== r.bar.entry) say(`a bar is drawn from ${r.bar.entry} and stands beside the number of another entry (${r.where})`)
    }
    const ruler = page.built?.ruler?.rows?.map(r => r.bar) ?? []
    const longest = Math.max(...ruler.map(b => amountOf(b.entry)))
    if (ruler.some(b => b.end !== AXIS_ENDS.find(end => end >= longest))) say('the ruler of “How it’s built” does not end at the first of its fixed ends that holds every bar')
    if (page.built?.ruler?.axis?.ticks?.some(tick => !tick.key.endsWith(` of ${ruler[0]?.end}`))) say('the numbers under the ruler of “How it’s built” are not that ruler’s')
    for (const b of [...(page.eats?.bar?.parts ?? []), ...(page.eats?.shares?.rows ?? [])]) if (b.bar.end !== 100) say(`the share ${b.bar.entry} is not drawn on a ruler of 100 per cent`)

    // a picture is the file its list names, at its size
    for (const p of found.pictures) {
      const listed = pictures[p.figure]
      if (!listed || listed.file !== `${p.figure}.webp` || listed.size[0] !== p.width || listed.size[1] !== p.height) say(`the picture ${p.figure} is not a picture of pictures.json at the size it gives`)
      if (!p.alt.trim()) say(`the picture ${p.figure} has no description`)
    }
    // an icon is the glyph of its fetched file
    for (const [name, glyph] of Object.entries(page.icons ?? {})) if (icons[name]?.glyph !== glyph) say(`the icon ${name} is not the glyph icons.json holds`)
    for (const x of [...(page.eats?.tiles ?? []), ...(page.eats?.shares?.rows ?? [])]) if (!page.icons?.[x.icon]) say(`the page has no glyph for its icon ${x.icon}`)

    // each "i" and its box have a name of their own: the first words of the statement
    const names = new Map()
    for (const s of found.statements.filter(x => x.info)) {
      const start = s.info.of.replace(/ \(\d+\)$/, '').replace(/…$/, '')
      if (!start || !s.text.startsWith(start)) say(`the “i” of ${s.fact} is named “${short(s.info.of)}”, which is not how its statement begins`)
      if (names.has(s.info.of)) say(`two “i” carry the same name, “${short(s.info.of)}” (${names.get(s.info.of)} and ${s.fact})`)
      names.set(s.info.of, s.fact)
    }
  }
  for (const spec of all.specs) if (!index[spec.bird]) out.push(`${spec.bird} has a spec and is not in ${APP}/index.json`)

  // ---- the labels ----
  const listed = t.read(`${HERE}/labels.txt`).split('\n').filter(line => line.trim() && !line.startsWith('#'))
  for (const [label, bird] of labels) if (!listed.includes(label)) out.push(`${bird}: “${short(label)}” is shown as a label and is not in labels.txt: a text that is not the site’s own frame is a statement, with its record`)
  for (const label of listed) if (!labels.has(label)) out.push(`labels.txt has “${short(label)}”, which no page shows`)
  if (new Set(listed).size !== listed.length) out.push('labels.txt has a label twice')
  // as the app looks a label up: every kind of space is a plain one
  const plain = text => text.replace(/[\u00A0\u1680\u180e\u2000-\u200b\u202f\u205f\u3000]/g, ' ').replace(/\s+/g, ' ').trim()
  for (const name of t.list(LANGUAGES).filter(f => f.endsWith('.json'))) {
    const rows = new Set(Object.keys(json(`${LANGUAGES}/${name}`).other).map(plain))
    const missing = listed.filter(label => !rows.has(plain(label)))
    if (missing.length) out.push(`${LANGUAGES}/${name} has no row for ${missing.length} label(s), the first “${short(missing[0])}”: add the row to the Other sheet of i18n/template.xlsx, run scripts/transform/sync-i18n-sheets.py, then the language notebook`)
  }

  // ---- the template and the stylesheets ----
  out.push(...templateProblems(t.read(TEMPLATE)))
  for (const name of t.list(STYLES).filter(file => file.endsWith('.scss'))) out.push(...stylesheetProblems(`${STYLES}/${name}`, t.read(`${STYLES}/${name}`)))
  return out
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const found = problems()
  for (const line of found) console.error('- ' + line)
  console.log(found.length ? `${found.length} thing(s) do not hold` : 'the bird side holds to its record')
  process.exit(found.length ? 1 : 0)
}
