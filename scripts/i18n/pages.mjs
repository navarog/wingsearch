#!/usr/bin/env node
// A language's translations of the part "The bird" of a card's page, as the files the site loads with
// a bird's page:
//
//     i18n/tm/<code>.pages.jsonl   ->  src/assets/data/bird-texts/<code>/<bird>.json   one for a bird
//
//     { "bird": "Anarhynchus frontalis", "rest": 2,
//       "texts": { "fact":  { "<a statement's English text>": { "t": "<the translation>", "m": true } },
//                  "label": { "<a title's English text>": { "t": "…", "m": true } },
//                  "area":  { "<a place's English name>": { "t": "…", "c": "Natural Earth" } } } }
//
//     node scripts/i18n/pages.mjs              every language that has a pages memory
//     node scripts/i18n/pages.mjs de           this one
//     node scripts/i18n/pages.mjs --check      write nothing; fail where a file is not what its memory builds
//     node scripts/i18n/pages.mjs --tm <folder> --out <folder>
//                                              another folder of memories, built into another folder
//     node scripts/i18n/pages.mjs --texts [<bird's file name> …]
//                                              the English texts a line can be written for, one a line
//     node scripts/i18n/pages.mjs --marked [<bird's file name> …]
//                                              every marked text of a bird's page as this reader finds it,
//                                              in the page's order, with whether a line can be written
//                                              for it there: a bird a line
//
// The part about a bird is a page that was made, read and passed where its sources are, and it comes
// into the repository by scripts/bird-side/take-in.py, in English. No word of it is changed here. A
// translation is no sentence of the site's own about a bird: it stands in the memory, beside the
// English text it was made from, and the site shows it only in the place of that English text.
//
// A line of a pages memory is a line like any other (memory.mjs):
//
//     {"kind":"page.fact","en":"<the English text>","t":"<the translation>","from":"machine","by":"…"}
//     {"kind":"page.area","en":"South Island","t":"…","from":"community","by":"Natural Earth","licence":"public domain"}
//     {"kind":"page.label","en":"The bill","ctx":"Wrybill","t":"…","from":"machine","by":"…"}
//
// Its kind is `page.` and the mark the text's element carries on the page, without `data-`: `fact` a
// statement or a figure, `label` a title, `area` a place of the map, `source` a citation, and so on
// (MARKS, below). A text is found by its kind and its English, on every bird's page that has it; a
// line with `ctx`, a card's English name, is that bird's own and is taken before the plain one, but
// a person's line is taken before a machine's whichever of the two it is.
//
// The English of a text is what its element holds, written one way: the text with `&`, `<` and `>`
// as `&amp;`, `&lt;` and `&gt;`, and the tags inside it as `<small>`, `<small class="q">`, `<b>`, `<i>`
// and their ends. So "about 12–26°" on a page is `<small class="q">about </small>12–26<small>°</small>`,
// and its translation holds the same tags, each as often: the site puts a translation through the
// part's own reader of markup, and a tag is what makes a unit's sign small. `--texts` lists every
// text in that form, and src/app/bird-side/bird-texts.ts reads a drawn page the same way.
//
// What is built into a bird's file: each English text of the bird's page that has a line, with the
// translation and who made it ("m" a machine, "c" the people, as in a language file; a text with
// neither is from a publisher's own translation). "rest" is how many of the page's texts that can
// have a line have none: the site says "not yet translated" by it.
//
// What is never built:
//   - a line whose English no bird's page has (it is counted, and built nowhere: a text is found by the
//     English of today, so a statement that was reworded is shown in English until its line follows);
//   - an `orphan`, and a machine's line of a text that i18n/tm/<code>.english.jsonl says stays English;
//   - a translation with a tag or a symbol that its English text does not have, or without a tag that
//     it has (a problem: the command fails and names the line);
//   - a line for the source's own words: a passage of Wikipedia, a book's exact words, the name of a
//     licence (NEVER, below; a problem too). They are shown as they were written, in every language;
//   - a line for a text that the page sets between quotation marks (a problem too), whatever the record
//     says it is: quoted words are the source's own. A place that Wikipedia names, in a map's legend,
//     is such a text;
//   - a line for one of the site's fixed words in a part (a problem too). Those are rows of the
//     `Other` sheet and are translated there;
//   - a line for a text without a letter, the "1,000" of a scale (a problem too): a figure is shown
//     as it was written.
//     A text can be the site's statement on one bird's page and a source's own word on another's
//     ("insects"): its line is built on the first page and not on the second, and is a problem only
//     where no page has the text as one that can be translated.
//
// Where the files cannot be written (a container that has the source to read only), the builder says
// so, leaves the files as they are and ends without a fault: a part without its file is shown in
// English.
//
// A language's pages memory may be no larger than BYTES_A_BIRD for each bird of the list (the cap): a
// memory over it is refused whole, and nothing is built of it.
//
// The files are made by the build and are not committed (`npm run i18n:pages`, which `npm start` and
// the build scripts run first). Which birds have a file is said in the language's own file, by the
// parameter HAS_PAGES, which build.mjs writes from the same memory: the site asks for the file of no
// other bird.
//
// It reads the memories, the birds' files and their record. It makes no request and needs nothing but Node.
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
// build.mjs reads this file too, for the birds a language file names: neither uses the other before it is called.
import { dump, staysEnglish } from './build.mjs'
import { Memory, byCodePoints } from './memory.mjs'
import { unfit } from './rulings.mjs'
import { places } from './site.mjs'

/** The parameter of a built language file that names the birds whose part has a file in the language. */
export const HAS_PAGES = 'Translated bird pages'

/** The cap: the bytes a language's pages memory may have for each bird of the list. */
export const BYTES_A_BIRD = 31_000

/** What a line of a pages memory is called: `page.` and the mark of its text. */
export const KIND = 'page.'

/** The marks of a text that can have a line. */
export const MARKS = ['fact', 'label', 'source', 'credit', 'whose', 'conv', 'numlabel', 'area', 'frame', 'mapnote', 'looked', 'wd', 'wikidata']

/**
 * The source's own words, which are shown as they were written in every language: the marks of such a
 * text, and the kinds of a statement that is one (the record says of each statement what it is).
 * Not among them: a word or two of Wikipedia's (`wpw`) and the word the game card prints (`card`).
 * Each can have a line where the page sets it without quotation marks, as under a food picture. A
 * text between quotation marks has none, whatever its kind (`textsOf` says which those are): the
 * places that Wikipedia names in a map's legend stand so.
 */
export const NEVER = { marks: ['passage', 'licence', 'card'], facts: ['quote', 'word', 'wpq'] }

/** The elements a text can hold. An element that holds any other is no text. */
export const INLINE = ['b', 'i', 'small']

const EVERY_MARK = [...MARKS, ...NEVER.marks]
// An element that has no end tag.
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'])
// A comment, or a tag: its name and what stands between the name and the `>`.
const TOKEN = /<!--[\s\S]*?-->|<(\/?)([A-Za-z][A-Za-z0-9-]*)((?:"[^"]*"|'[^']*'|[^<>"'])*)>/g
const ATTRIBUTE = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g
const ENTITY = /&(#[xX][0-9a-fA-F]+|#[0-9]+|[A-Za-z][A-Za-z0-9]*);/g
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: '\u00a0' }
const TAG = /<[^<>]*>/g

/** A text of a page's markup as its letters: `&amp;` is `&`. An entity this reader does not know is not guessed at. */
const decoded = text => text.replace(ENTITY, (whole, name) => {
  if (name[0] === '#') return String.fromCodePoint(/^#[xX]/.test(name) ? parseInt(name.slice(2), 16) : Number(name.slice(1)))
  if (!(name in NAMED)) throw new Error(`an entity the reader of a page does not know: ${whole}`)
  return NAMED[name]
})
const asText = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const asValue = text => asText(text).replace(/"/g, '&quot;')

/** A text without its tags, as its letters: what a reader sees of it. */
export const plain = markup => decoded(markup.replace(TAG, ''))

/** Whether a text says anything in words. A text without a letter is a figure (the "1,000" of a scale), and no line is written for it. */
export const inWords = markup => /\p{L}/u.test(plain(markup))

/**
 * The texts of a part's markup: each element that carries one mark of a text and holds nothing but
 * text and the elements of INLINE, with its mark, the mark's value and what it holds, written the one
 * way (the head of this file). src/app/bird-side/bird-texts.ts reads a drawn part by the same rule.
 *
 * A text that the page sets between quotation marks says `quoted`: an opening mark stands before its
 * element, in the run of text that ends there, with no closing mark after it (`“<span …>`, `“… <span …>`),
 * or a closing mark stands after its element before any opening one (`</span>”`, `</span> …”`).
 * Quoted words are the source's own, and no line is written for them.
 */
export const textsOf = markup => {
  const texts = []
  const open = []       // the names of the elements that are open
  const reading = []    // the marked elements among them: { mark, id, depth, parts, text, quoted }
  let closed = []       // the texts whose element the last tag closed: what follows them is not read yet
  const done = () => {
    const { mark, id, parts, text, quoted } = reading.pop()
    const en = parts.join('')
    if (!text || !en.trim()) return
    texts.push({ mark, id, en, ...(quoted ? { quoted } : {}) })
    closed.push(texts.at(-1))
  }
  const follows = between => {
    if (/^[^“]*”/.test(decoded(between))) for (const text of closed) text.quoted = true
    closed = []
  }
  let last = 0
  for (const token of markup.matchAll(TOKEN)) {
    const between = markup.slice(last, token.index)
    last = token.index + token[0].length
    follows(between)
    if (between) for (const one of reading) one.parts.push(asText(decoded(between)))
    const [whole, closing, written, rest] = token
    if (whole.startsWith('<!--')) continue
    const name = written.toLowerCase()
    if (closing) {
      // An end tag closes the nearest open element of its name, and what was opened inside it.
      const at = open.lastIndexOf(name)
      for (let depth = open.length - 1; at >= 0 && depth >= at; depth--) {
        const closed = open.pop()
        if (reading.at(-1)?.depth === depth) done()
        for (const one of reading) one.parts.push(`</${closed}>`)
      }
      continue
    }
    const attributes = [...rest.matchAll(ATTRIBUTE)].map(([, key, double, single, bare]) => [key.toLowerCase(), decoded(double ?? single ?? bare ?? '')])
    const marks = attributes.filter(([key]) => key.startsWith('data-') && EVERY_MARK.includes(key.slice('data-'.length)))
    const alone = /\/\s*$/.test(rest) || VOID.has(name)
    // Inside a text stands text and what makes a part of it small, bold or slanted: an element that
    // holds anything else, or a text of its own, is no text.
    const inline = INLINE.includes(name) && !alone && !marks.length
    for (const one of reading) {
      if (!inline) one.text = false
      one.parts.push(`<${name}${attributes.map(([key, value]) => ` ${key}="${asValue(value)}"`).join('')}>`)
    }
    if (alone) continue
    if (marks.length === 1 && name !== 'svg') {
      reading.push({ mark: marks[0][0].slice('data-'.length), id: marks[0][1], depth: open.length, parts: [], text: true,
        quoted: /“[^”]*$/.test(decoded(between)) })
    }
    open.push(name)
  }
  follows(markup.slice(last))
  return texts
}

/**
 * Why a translation may not stand in the place of its English text, or nothing: the rule of a
 * translated ruling (`unfit` in rulings.mjs: no tag and no symbol but its English text's, and no `<`
 * that is no part of such a tag), and the tags of its English text each as often, opened and closed in
 * turn. The site looks again by the same rule (`fitsText` in src/app/bird-side/bird-texts.ts), and the
 * two are held to one list of examples, src/app/bird-side/bird-texts.fixture.json.
 */
export const unfitText = (english, translation) => {
  const why = unfit(english, translation)
  if (why) return why
  const tags = text => (text.match(TAG) ?? []).sort()
  if (tags(english).join('\u0000') !== tags(translation).join('\u0000'))
    return `the translation does not have the tags of its English text, each as often: ${(english.match(TAG) ?? []).join(' ')}`
  const open = []
  for (const tag of translation.match(TAG) ?? []) {
    const name = tag.match(/^<\/?([A-Za-z0-9-]*)/)[1]
    if (!tag.startsWith('</')) open.push(name)
    else if (open.pop() !== name) return `the translation closes a tag that is not the one it opened last: ${tag}`
  }
  if (open.length) return `the translation does not close a tag it opens: <${open.at(-1)}>`
  return ''
}

const read = file => fs.readFileSync(file, 'utf8')

/**
 * The birds that have the part, each with what the builder needs of it, read when it is first asked
 * for: the cards of that bird by their English names, the texts of its page, the site's fixed words in
 * it and what the record says each statement is.
 */
export const readPages = (at = places()) => {
  const index = JSON.parse(read(path.join(at.birdSides, 'index.json'))).birds
  const cards = new Map()
  for (const file of ['master.json', 'hummingbirds.json'])
    for (const card of JSON.parse(read(path.join(at.data, file))))
      cards.set(card['Scientific name'], [...cards.get(card['Scientific name']) ?? [], card['Common name']])
  return Object.entries(index).map(([name, slug]) => {
    let page
    const bird = { name, slug, cards: cards.get(name) ?? [] }
    for (const part of ['texts', 'labels', 'kinds']) {
      Object.defineProperty(bird, part, { enumerable: true, get: () => {
        page ??= pageOf(at, slug)
        return page[part]
      } })
    }
    return bird
  })
}

const pageOf = (at, slug) => {
  const file = JSON.parse(read(path.join(at.birdSides, `${slug}.json`)))
  let texts
  try {
    texts = textsOf(file.part + file.boxes)
  } catch (error) {
    throw new Error(`${slug}: ${error.message}`)
  }
  // The record's lines of the bird's statements: a table with tabs between its cells and no quoting.
  const [head, ...rows] = read(path.join(at.record, 'facts', `${slug}.tsv`)).split('\n').filter(row => row)
  const [fact, kind] = ['fact', 'kind'].map(column => head.split('\t').indexOf(column))
  if (fact < 0 || kind < 0) throw new Error(`${slug}: the record of its statements has no column "fact" or no column "kind"`)
  const kinds = new Map(rows.map(row => row.split('\t')).map(cells => [cells[fact], cells[kind]]))
  return { texts, labels: new Set(file.labels), kinds }
}

/**
 * The texts of a bird's page, each once, in the page's order: its mark, its English, the values of its
 * marks, and why no line can be written for it on this page, or nothing. A text that stands twice on
 * a page is one text, and is the source's own where one of its places is.
 */
export const textsOn = bird => {
  const texts = new Map()
  for (const { mark, id, en, quoted } of bird.texts) {
    const key = `${mark}\u0000${en}`
    const text = texts.get(key) ?? { mark, en, ids: [], quoted: false }
    text.ids.push(id)
    text.quoted ||= !!quoted
    texts.set(key, text)
  }
  return [...texts.values()].map(({ mark, en, ids, quoted }) => ({ mark, en, ids,
    why: !MARKS.includes(mark) ? 'the text is the source’s own words, which are shown as they were written'
      : mark === 'fact' && ids.some(id => NEVER.facts.includes(bird.kinds.get(id)))
        ? `the text is the source’s own words on the page of ${bird.name}, which are shown as they were written`
        : quoted ? `the text stands between quotation marks on the page of ${bird.name}: quoted words are the source’s own, and are shown as they were written`
          : !inWords(en) ? 'the text holds no letter: a figure is shown as it was written'
            // The site's own words in a part are rows of the Other sheet, and are translated there.
            : mark === 'label' && bird.labels.has(plain(en)) ? `the text is one of the site’s fixed words on the page of ${bird.name}, which is a row of the Other sheet and is translated there`
              : '' }))
}

/** What a built text says of who made it, as a language file does. */
const built = line => ({ t: line.t, ...(line.from === 'machine' ? { m: true } : line.from === 'community' ? { c: line.by ?? '' } : {}) })
const short = text => JSON.stringify(text.length > 60 ? `${text.slice(0, 60)}…` : text)

/**
 * A pages memory as the files of the birds. `birds` are `readPages()`'s, `stays` the texts that stay
 * English (staysEnglish in build.mjs).
 *
 *   files      the built file of each bird that has a text to show, by the name of the bird's files
 *   problems   every line that was refused, with the reason: a build with a problem fails
 *   counted    the texts that were built, by who made them, the texts that can have a line and have
 *              none (`rest`), and the lines that no bird's page has (`unused`)
 */
export const buildPages = (birds, memory, stays = new Set()) => {
  const files = new Map()
  const problems = []
  const counted = { official: 0, community: 0, machine: 0, rest: 0, unused: 0 }
  const used = new Set()
  const refused = new Set()
  // A text can be a statement in the site's words on one bird's page and the source's own word on
  // another's ("insects"): its line is built on the first and not on the second. A line is refused
  // where no page has its text as one that can be translated.
  const fits = new Set()
  const never = new Map()
  const say = line => `${line.kind}${line.ctx ? ` on ${line.ctx}` : ''} ${short(line.en)}`
  const refuse = (line, why) => {
    const key = `${line.kind}\u0000${line.en}\u0000${line.ctx ?? ''}`
    if (!refused.has(key)) problems.push(`${say(line)}: ${why}`)
    refused.add(key)
  }
  for (const line of memory.sorted()) {
    const mark = line.kind.startsWith(KIND) ? line.kind.slice(KIND.length) : ''
    if (!EVERY_MARK.includes(mark)) refuse(line, 'not a kind of line a pages memory has')
    else if (NEVER.marks.includes(mark)) refuse(line, 'the text is the source’s own words, which are shown as they were written')
    else if (typeof line.t !== 'string' || !line.t.trim()) refuse(line, 'the line has no translation')
  }
  for (const bird of birds) {
    const lines = (mark, en) => [...bird.cards, undefined].map(card => memory.get(`${KIND}${mark}`, en, card)).filter(Boolean)
    const parts = new Map()
    let rest = 0
    for (const { mark, en, why } of textsOn(bird).sort((a, b) => MARKS.indexOf(a.mark) - MARKS.indexOf(b.mark) || byCodePoints(a.en, b.en))) {
      const candidates = lines(mark, en)
      candidates.forEach(line => used.add(line))
      if (!MARKS.includes(mark)) continue
      if (why) {
        for (const line of candidates) if (!never.has(line)) never.set(line, why)
        continue
      }
      candidates.forEach(line => fits.add(line))
      const stand = candidates.filter(line => !line.orphan && !refused.has(`${line.kind}\u0000${line.en}\u0000${line.ctx ?? ''}`)
        && !(line.from === 'machine' && stays.has(`${line.kind}\u0000${line.en}`)))
        .filter(line => {
          const why = unfitText(en, line.t)
          if (why) refuse(line, why)
          return !why
        })
      // A person's line before a machine's, and of two of one kind the bird's own before the plain one.
      const line = stand.find(one => one.from !== 'machine') ?? stand[0]
      if (!line) {
        rest++
        continue
      }
      counted[line.from]++
      if (!parts.has(mark)) parts.set(mark, new Map())
      parts.get(mark).set(en, built(line))
    }
    counted.rest += rest
    if (parts.size) files.set(bird.slug, new Map([['bird', bird.name], ['rest', rest], ['texts', parts]]))
  }
  for (const [line, why] of never) if (!fits.has(line)) refuse(line, why)
  counted.unused = [...memory.lines.values()].filter(line => !used.has(line) && !refused.has(`${line.kind}\u0000${line.en}\u0000${line.ctx ?? ''}`)).length
  return { files, problems, counted }
}

const pagesMemory = (memories, code) => path.join(memories, `${code}.pages.jsonl`)

/** The codes of the languages that have a pages memory, in order. */
export const pagesCodes = memories => !fs.existsSync(memories) ? [] : fs.readdirSync(memories)
  .filter(file => file.endsWith('.pages.jsonl')).map(file => file.slice(0, -'.pages.jsonl'.length)).sort()

/**
 * What a language's pages memory builds, or why it builds nothing. `birds` are `readPages()`'s; without
 * a pages memory the answer is undefined.
 */
export const pagesOf = (birds, memories, code, stays = new Set()) => {
  const file = pagesMemory(memories, code)
  if (!fs.existsSync(file)) return undefined
  const [size, cap] = [fs.statSync(file).size, BYTES_A_BIRD * birds.length]
  if (size > cap) {
    return { files: new Map(), counted: { official: 0, community: 0, machine: 0, rest: 0, unused: 0 },
      problems: [`${path.basename(file)} is ${size} bytes, and a pages memory may have ${cap} (${BYTES_A_BIRD} for each of the ${birds.length} birds that have the part): nothing is built of it`] }
  }
  const memory = Memory.load(file)
  if (memory.header.language !== code)
    throw new Error(`${path.basename(file)}: its first line says the language is ${JSON.stringify(memory.header.language)}`)
  return buildPages(birds, memory, stays)
}

/**
 * Builds the pages files of `codes` (every language with a pages memory where none is named), or with
 * `check` writes nothing. A file that no memory builds any more is taken away, and so is the folder of
 * a language that has no pages memory: the build would ship them. Returns, by language, what was built
 * and whether the files on disk were that.
 */
export const run = ({ at = places(), codes = [], check = false, memories = at.memories, out = at.pagesFiles } = {}) => {
  const result = {}
  const all = pagesCodes(memories)
  let birds
  for (const code of codes.length ? codes : all) {
    if (!all.includes(code)) throw new Error(`${code}: no pages memory (${path.relative(at.root, pagesMemory(memories, code))})`)
    birds ??= readPages(at)
    const english = path.join(memories, `${code}.english.jsonl`)
    const pages = pagesOf(birds, memories, code, fs.existsSync(english) ? staysEnglish(read(english)) : new Set())
    const folder = path.join(out, code)
    const wanted = new Map([...pages.files].map(([slug, file]) => [`${slug}.json`, dump(file)]))
    const writes = [...wanted].filter(([name, text]) => !fs.existsSync(path.join(folder, name)) || read(path.join(folder, name)) !== text)
    const gone = left(folder, name => !wanted.has(name))
    const differs = [...writes.map(([name]) => path.relative(at.root, path.join(folder, name))), ...builtNoMore(at, folder, gone)]
    const unwritten = !check && differs.length > 0 && !writable(folder)
    if (!check && !unwritten) {
      if (writes.length) fs.mkdirSync(folder, { recursive: true })
      for (const [name, text] of writes) fs.writeFileSync(path.join(folder, name), text)
      for (const name of gone) fs.unlinkSync(path.join(folder, name))
    }
    result[code] = { ...pages, differs, unwritten, bytes: [...wanted.values()].reduce((sum, text) => sum + Buffer.byteLength(text), 0) }
  }
  // The folder of a language whose pages memory is gone.
  const gone = codes.length || !fs.existsSync(out) ? []
    : fs.readdirSync(out, { withFileTypes: true }).filter(entry => entry.isDirectory() && !all.includes(entry.name)).map(entry => entry.name)
  for (const code of gone) {
    const folder = path.join(out, code)
    const files = left(folder, () => true)
    // The folder itself goes with its last file, so it is the folder above that has to take a change.
    const unwritten = !check && !(writable(folder) && writable(out))
    if (!check && !unwritten) {
      for (const name of files) fs.unlinkSync(path.join(folder, name))
      if (!fs.readdirSync(folder).length) fs.rmdirSync(folder)
    }
    result[code] = { files: new Map(), problems: [], counted: undefined, bytes: 0, differs: builtNoMore(at, folder, files), unwritten }
  }
  return result
}

/** The built files of a folder that `gone` picks: the files that are built no more. */
const left = (folder, gone) => !fs.existsSync(folder) ? [] : fs.readdirSync(folder).filter(name => name.endsWith('.json') && gone(name))
const builtNoMore = (at, folder, names) => names.map(name => `${path.relative(at.root, path.join(folder, name))} (no pages memory builds it)`)

/** What an error is called when a place cannot be written to. */
const NOT_WRITTEN = ['EROFS', 'EACCES', 'EPERM']
const notWritten = where => `The pages files could not be written (${where}). They are left as they are; a part without its file is shown in English.`

/**
 * Whether a file can be made or changed in a folder. The question is put to the nearest folder that
 * is there, and before anything is written: what a refused write is called depends on how it was
 * tried (on a file system that is mounted to be read only, making a folder with those above it is
 * refused as if a folder were missing), and "cannot be written here" is one case whatever it is called.
 */
const writable = folder => {
  let there = folder
  while (!fs.existsSync(there) && path.dirname(there) !== there) there = path.dirname(there)
  try {
    fs.accessSync(there, fs.constants.W_OK)
    return true
  } catch {
    return false
  }
}

const main = argv => {
  const value = flag => argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : undefined
  const taken = new Set(['--tm', '--out'].flatMap(flag => argv.includes(flag) ? [argv.indexOf(flag), argv.indexOf(flag) + 1] : []))
  const named = argv.filter((word, at) => !word.startsWith('--') && !taken.has(at))
  if (argv.includes('--texts') || argv.includes('--marked')) {
    const birds = readPages().filter(bird => !named.length || named.includes(bird.slug))
    const unknown = named.filter(slug => !birds.some(bird => bird.slug === slug))
    if (unknown.length) throw new Error(`no bird's files are named ${unknown.join(', ')}`)
    for (const bird of birds) {
      const texts = textsOn(bird)
      if (argv.includes('--marked')) {
        // Every marked text of the page as this reader finds it, in the page's order, with whether a
        // line can be written for it there: what the site's reader has to find too.
        const line = new Map(texts.map(({ mark, en, why }) => [`${mark}\u0000${en}`, !why]))
        console.log(JSON.stringify({ bird: bird.slug, card: bird.cards[0],
          texts: bird.texts.map(({ mark, en }) => ({ mark, en, line: line.get(`${mark}\u0000${en}`) })) }))
        continue
      }
      // Every text a line can be written for, as the head of such a line: a text that is the source's own
      // words, a text between quotation marks, a fixed word of the site's and a figure are left out.
      for (const { mark, en, why } of texts)
        if (!why) console.log(JSON.stringify({ bird: bird.slug, card: bird.cards[0], kind: `${KIND}${mark}`, en }))
    }
    return
  }
  const check = argv.includes('--check')
  const result = run({ codes: named, check,
    memories: value('--tm') ? path.resolve(value('--tm')) : undefined, out: value('--out') ? path.resolve(value('--out')) : undefined })
  let wrong = 0
  if (!Object.keys(result).length) console.log('No language has a pages memory (i18n/tm/<code>.pages.jsonl): the part about the bird is English in every language.')
  for (const [code, pages] of Object.entries(result).sort(([a], [b]) => byCodePoints(a, b))) {
    for (const problem of pages.problems) console.error(`${code}, the pages: ${problem}`)
    if (pages.problems.length) wrong++
    const by = pages.counted
    const counted = by ? `${pages.files.size} birds, ${pages.bytes} bytes; texts: ${by.official} from a publisher, ${by.community} by people, ${by.machine} by a machine; `
      + `${by.rest} texts without a line; ${by.unused} lines that no bird's page has` : 'no pages memory'
    if (!pages.differs.length) console.log(`${code}: as the pages memory builds it. ${counted}`)
    else if (pages.unwritten) console.error(`${code}: ${notWritten(`nothing can be written in ${path.join(value('--out') ?? places().pagesFiles, code)}`)} ${counted}`)
    else if (!check) console.log(`${code}: ${pages.differs.length} files written or taken away. ${counted}`)
    else {
      wrong++
      console.error(`${code}: not what the pages memory builds: ${pages.differs.slice(0, 5).join(', ')}${pages.differs.length > 5 ? `, and ${pages.differs.length - 5} more` : ''}`)
    }
  }
  if (wrong) {
    if (check) console.error('\nThe pages files are made, not written: `npm run i18n:pages` builds them.')
    process.exitCode = 1
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    main(process.argv.slice(2))
  } catch (error) {
    // Where a file cannot be written though its folder said it could (a file that is itself kept from
    // being changed), the files stay as they are too, and a part whose file is missing is shown in English.
    if (NOT_WRITTEN.includes(error.code)) {
      console.error(notWritten(error.message))
    } else {
      console.error(error.message)
      process.exitCode = 1
    }
  }
}
