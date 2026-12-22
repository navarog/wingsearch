#!/usr/bin/env node
// A language's texts as a workbook for readers, one for every language of i18n/languages.json but
// English: every text the site shows in the language, a row a text, beside its English text and with
// who wrote it. The site serves the files, and a reader who knows the language can go through all of
// them at once.
//
//     node scripts/i18n/sheets.mjs <built site>            <built site>/translations/<code>.xlsx, every language
//     node scripts/i18n/sheets.mjs <built site> --check    write nothing; fail where a workbook there is not the one made here
//     node scripts/i18n/sheets.mjs --out <folder> de uk    these two, into another folder
//
// The workbooks are made by the site's build (`build-pages` in package.json) and are in no commit:
// a text that changes changes its line of the memory and its language file, and no binary file.
//
// A workbook has a first sheet in English, "About this file", and then the sheets of the translators'
// workbook by their names: Birds, Bonuses, Goals, Other, and Rulings where the language has
// translated rulings. Its rows are the texts of the built language file (src/assets/data/i18n/<code>.json)
// and of the built rulings file, each once and no other:
//
//     Id, Card            the card (in Other: whether the text is printed on a card or is the site's own)
//     Text                which text of it, by the name the language file and the translators' sheet have
//     English             the English text
//     Translation         the text as the site shows it
//     Written by          who wrote it, in words (WRITTEN): from the line of the memory the builder took
//     Credit, Source      the line's `by` (with its `licence`) and its `source`
//     Read by a person    the line's `read`
//     Note                what else the files say of the text: a line that is still to be confirmed
//                         (`check`), a second reading by a machine (`mcheck`), a line whose numbers a
//                         script set to the English card's (i18n/aligned-with-english.json), a printed
//                         text that was typed in for another card with the same English (the entry's
//                         `o`, in a language a translation run has gone through), a text that is a
//                         visitor's own wording, with the number of its issue (the entry's `v`), and
//                         a text of the interface that is the translation a script brings for it (BROUGHT)
//     Kind                the line's `kind`
//     Correction          the address of the form for a better translation, filled in for the row by
//                         the rules of src/app/correction/correction-address.ts
//
// The parameters of a language file are settings and no texts, so they are no rows. Neither is a
// flag that a bird has from the English card: in a language that a translation run has gone
// through, a bird that the translators' workbook says nothing of counts for the four bonus cards
// that go by a bird's name as its English card does (build.mjs), which nobody wrote in the language
// and no line of the memory holds. A flag of the workbook is a row.
//
// Nothing reads such a workbook back: a correction goes through the form. import.mjs refuses one by
// its first sheet, so that it is never taken for a translators' workbook.
//
// A cell that holds a text is a text cell: no cell of these files is a formula, whatever its text
// begins with. The same input gives the same bytes: nothing in a file says when it was made.
//
// It reads the memories, the translators' workbooks (for the order of the rows), the English card
// data, the list of languages, the record of the lines that were aligned with English and the
// records of the translations that came with the site's code (BROUGHT). It makes no request and
// needs nothing but Node.
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { crc32, deflateRawSync } from 'node:zlib'
import { build, staysEnglish, lineTaken, sharesPrinted } from './build.mjs'
import { Memory, fromWorkbook } from './memory.mjs'
import { buildRulings } from './rulings.mjs'
import { BIRD_FIELDS, BONUS_FIELDS, FLAGS, GOAL_FIELDS, PRINTED_OTHER, orderOf, places, readSite, said, workbookOf } from './site.mjs'

/** The language the site is written in: it has no memory and no workbook. */
export const ENGLISH = 'en'

/** The folder of the built site that holds the workbooks. The app asks for `translations/<code>.xlsx`. */
export const SERVED_FOLDER = 'translations'

/** The first sheet of a served workbook. No translators' workbook has a sheet of this name. */
export const ABOUT = 'About this file'

/** Why the importer does not read a served workbook: said where one stands in a translators' workbook's place. */
export const notTyped = name => `${name} is a workbook the site serves to readers, not a translators' workbook: its first sheet is `
  + `"${ABOUT}", each of its rows is a text and not a card, and nothing reads it back. A correction goes through the site's form `
  + '("Suggest a better translation"), and a printed text is typed into the translators\' workbook, which the repository has under this name.'

/** Who wrote a text, as a row says it. */
export const WRITTEN = {
  typed: 'typed in by a player from the printed edition',
  printed: 'from the printed edition or the publisher\'s rules',
  people: 'written by people',
  machine: 'machine-made',
}

/** What a line of the memory says of who wrote its text, in the words of WRITTEN. */
export const writtenBy = line => line.from === 'machine' ? WRITTEN.machine : line.from === 'community' ? WRITTEN.people
  : fromWorkbook(line) ? WRITTEN.typed : WRITTEN.printed

export const COLUMNS = ['Id', 'Card', 'Text', 'English', 'Translation', 'Written by', 'Credit', 'Source', 'Read by a person', 'Note', 'Kind', 'Correction']
const WIDTHS = [8, 30, 16, 60, 60, 40, 28, 50, 22, 40, 16, 30]
/** What the cell of the last column says; the address is the cell's link. */
export const SUGGEST = 'Suggest a better translation'

// ---- the form's address, by the rules of src/app/correction/correction-address.ts ----
// (test/i18n-sheets.test.mjs holds the two to each other.)

const ISSUES = 'https://github.com/navarog/wingsearch/issues/new'
const FORM = 'translation.yml'
const ADDRESS_LIMIT = 2000

const escaped = text => encodeURIComponent(text).replace(/[!'()*]/g, char => `%${char.charCodeAt(0).toString(16).toUpperCase()}`)

export const correctionAddress = ({ language, title = '', card = '', field = '', current = '' }) => {
  const address = withCurrent => [['template', FORM], ['title', `[${language}] ${title}`.trim()], ['language', language],
    ['card', String(card)], ['field', field], ['current', withCurrent ? current : '']]
    .filter(([name, value]) => name === 'template' || name === 'title' || name === 'language' || value !== '')
    .map(([name, value]) => `${name}=${escaped(value)}`).join('&')
  const whole = `${ISSUES}?${address(true)}`
  return whole.length < ADDRESS_LIMIT ? whole : `${ISSUES}?${address(false)}`
}

const plain = text => text.replace(/<[^<>]*>/g, '').replace(/\s+/g, ' ').trim()

export const beginning = (text, most = 60) => {
  const words = plain(text)
  if (words.length <= most) return words
  const cut = words.slice(0, most + 1)
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), most / 2)).trim()}…`
}

// ---- the texts of a language, each with the line it was built from ----

const NOTES = {
  check: 'Made from an earlier English text. A person is still to confirm it.',
  shared: 'Typed in for another card that prints the same English text.',
  aligned: 'A script set the numbers of this line to the English card\'s. No printed card of the language was read for it.',
  /** A line by people that came with an issue: the site's files mark such a text as a visitor's own wording. */
  visitor: issue => `A visitor's own wording, sent with issue #${issue} of the site's repository: it is from no printed edition and no published list.`,
}

/**
 * The records of translations that came with the site's code. Each has a `translations` block, by
 * language and English text, and a script beside it writes those into the empty cells of the
 * translators' workbooks. The importer reads such a cell as it reads every cell of the `Other`
 * sheet that no card prints, as a text of the workbook's translators, and the memory and the built
 * file know no more of it. So a row whose text is, word for word, a record's own says so in its
 * note, with what the repository says of that record's translations: `says` is the sentence,
 * `rests` the words of the repository that it rests on, each with its file, and `machine` whether
 * the record says that a machine made them. test/i18n-sheets.test.mjs holds each entry to those
 * words, and fails on a record of this kind that is not listed here.
 */
export const BROUGHT = [
  { record: 'scripts/count/strings.json', machine: true,
    says: 'That file says that its translations were made by machine and that no native speaker has read them.',
    rests: [['scripts/count/strings.json', 'They were made by machine and read back once; no native speaker has read them.']] },
  { record: 'scripts/plates/strings.json', machine: false,
    says: 'That file does not say who made its translations, and the guide beside it says that no native speaker has read them.',
    rests: [['scripts/plates/README.md', 'no native speaker has read those translations']] },
]

/** The note of a row whose text is the translation a record of BROUGHT holds for it. */
export const broughtNote = one => `This is, word for word, the translation that the site's file ${one.record} holds for this text. `
  + `A script writes that file's translations into empty cells of the translators' workbook. ${one.says}`

const credit = line => line.by ? `${line.by}${line.licence ? ` (${line.licence})` : ''}` : ''
const readBy = line => line.read
  ? `yes: ${[line.read.by, line.read.on, line.read.issue ? `issue ${line.read.issue}` : ''].filter(Boolean).join(', ')}`
  : line.from === 'machine' ? 'no' : ''
const noteOf = (line, more = []) => [line.check ? NOTES.check : '',
  line.mcheck === undefined ? '' : `A second reading by a machine: ${typeof line.mcheck === 'string' ? line.mcheck : JSON.stringify(line.mcheck)}`,
  ...more].filter(Boolean).join(' ')
/** Whether a card's text is a visitor's own wording: a line by people that came with an issue (the entry's "v"). */
const byVisitor = line => line.from === 'community' && line.issue !== undefined

/**
 * The texts of a language as rows, by sheet: what the builder makes of `memory`, each text with the
 * line of the memory it was built from. `rulings` is the language's rulings memory, where it has
 * one; `aligned` are the lines of i18n/aligned-with-english.json, and `brought` the entries of
 * BROUGHT, each with its record's `translations`.
 *
 * A row is { id, card, text, english, translation, line, form, note }: `text` is the field's name in
 * the language file, `form` what the form for a better translation is told of the row. A text of
 * the interface that is a record's own translation has that record's entry as `brought`.
 */
export const textsOf = (site, memory, { order = orderOf(site), stays = new Set(), rulings = undefined, aligned = [], brought = [] } = {}) => {
  const language = memory.header.language
  const from = new Map()
  const key = (kind, card, field) => `${kind}\u0000${card}\u0000${field}`
  lineTaken.heard = (kind, card, field, line) => from.set(key(kind, card, field), line)
  let file
  try {
    // As the builder builds the committed file: a language that a translation run has gone through has its printed texts shared.
    file = build(site, memory, { order, stays, shared: sharesPrinted(memory) }).file
  } finally {
    lineTaken.heard = undefined
  }
  const lineOf = (kind, card, field, text) => {
    const line = from.get(key(kind, card, field))
    if (!line) throw new Error(`${language}: the builder named no line for ${field} of ${card} (${JSON.stringify(text)})`)
    return line
  }
  // Whether a flag of the built file is the English card's: the builder named no line for it, and
  // then it has to be the English card's own, or the file is not the builder's.
  const asEnglish = (card, flag, value, original) => {
    if (from.has(key('flag', card, flag))) return false
    if (value !== original) throw new Error(`${language}: the builder named no line for ${flag} of ${card} (${JSON.stringify(value)}), and the English card says ${JSON.stringify(original ?? null)}`)
    return true
  }
  const scripted = (id, field, text) => aligned.some(one => one.language === language && String(one.card) === String(id)
    && one.field === field && one.line === text)

  const cards = (part, fields, english, flags = []) => [...file.get(part)].flatMap(([id, entry]) => {
    const card = entry['English name']
    const made = entry.m ?? [], theirs = entry.c ?? {}, visitors = entry.v ?? {}
    const row = (field, kind, original) => {
      const line = lineOf(kind, card, field, entry[field])
      // The entry's own marks and the line the builder took say the same, or the file is not the builder's.
      const marked = made.includes(field) ? 'machine' : field in theirs || field in visitors ? 'community' : kind === 'flag' ? line.from : 'official'
      if (marked !== line.from) throw new Error(`${language}: ${field} of ${card} is marked as ${marked} and was built from a line that is ${line.from}`)
      // A visitor's wording is marked with its issue and no other text is: the two say the same as well.
      if ((field in visitors) !== (kind !== 'flag' && byVisitor(line)) || (field in visitors && visitors[field] !== line.issue))
        throw new Error(`${language}: ${field} of ${card} is ${field in visitors ? `marked as a visitor's wording of issue ${visitors[field]}` : 'not marked as a visitor\'s wording'}`
          + ` and was built from a line ${byVisitor(line) ? `of issue ${line.issue}` : 'that has no issue'}`)
      // A printed text that the builder gave the card from another card that prints the same English (the entry's "o") says so.
      return { id: Number(id), card, text: field, english: original, translation: entry[field], line,
        note: noteOf(line, [...(scripted(id, field, entry[field]) ? [NOTES.aligned] : []), ...((entry.o ?? []).includes(field) ? [NOTES.shared] : []),
          ...(field in visitors ? [NOTES.visitor(line.issue)] : [])]),
        form: { language, title: card, card: id, field, current: entry[field] } }
    }
    return [...fields.filter(([mine]) => entry[mine] !== null)
      .map(([mine, kind, original]) => row(mine, kind, said(english.get(id)[original]) ? english.get(id)[original] : '')),
    // A flag is a row where the builder took it from a line. One it named no line for is the English card's, and no text.
    ...flags.filter(flag => entry[flag] !== null && asEnglish(card, flag, entry[flag], english.get(id)[flag]) === false)
      .map(flag => row(flag, 'flag', english.get(id)[flag] ?? ''))]
  })

  const goals = [...file.get('goals')].flatMap(([id, entry]) => GOAL_FIELDS.filter(([mine]) => entry[mine] !== null).map(([mine, kind]) => {
    const goal = entry['English name']
    const line = lineOf(kind, goal, mine, entry[mine])
    // A goal's id can be a card's too: the form is told that it is a goal.
    return { id: Number(id), card: goal, text: mine, english: kind === 'goal.name' ? goal : '', translation: entry[mine], line, note: noteOf(line),
      form: { language, title: goal, card: `goal ${id}`, field: mine, current: entry[mine] } }
  }))

  const other = [...file.get('other')].filter(([, entry]) => entry.Translated !== null).map(([label, entry]) => {
    const line = lineOf('ui', label, 'Translated', entry.Translated)
    if ((entry.m === true) !== (line.from === 'machine')) throw new Error(`${language}: the interface's ${JSON.stringify(label)} is marked otherwise than its line`)
    // The translators' own by the memory, and a record's own word for word: the row says both.
    const record = line.from === 'community' && fromWorkbook(line)
      ? brought.find(one => one.translations?.[language]?.[label] === entry.Translated) : undefined
    return { id: null, card: PRINTED_OTHER.includes(label) ? 'Printed on a card or a box' : 'The site\'s own pages', text: 'Interface',
      english: label, translation: entry.Translated, line, note: noteOf(line, record ? [broughtNote(record)] : []),
      ...(record ? { brought: record } : {}),
      form: { language, title: beginning(label), field: 'A word of the site', current: entry.Translated } }
  })

  // A ruling is found by its English text, as on the site. Two lines can have one (a card's ruling
  // and a general one): the built file has the text once, and the first of them is its line.
  const ruled = []
  if (rulings) {
    const built = buildRulings(rulings, stays).file
    const parts = { ruling: 'rulings', 'ruling.general': 'rulings', 'ruling.heading': 'headings' }
    const seen = new Set()
    for (const line of rulings.sorted()) {
      const part = parts[line.kind]
      const entry = part && !line.orphan ? built.get(part).get(line.en) : undefined
      const mine = entry && entry.t === line.t && (entry.m === true) === (line.from === 'machine')
        && (line.from !== 'community' || entry.c === (line.by ?? ''))
      if (!mine || seen.has(`${part}\u0000${line.en}`)) continue
      seen.add(`${part}\u0000${line.en}`)
      const id = line.id ?? (line.ids ?? []).join(', ')
      const heading = part === 'headings'
      ruled.push({ id: null, card: id ? `Ruling ${id}` : 'Official rulings', text: heading ? 'Heading' : 'Ruling', english: line.en, translation: line.t,
        line, note: noteOf(line), form: heading
          ? { language, title: `Ruling heading: ${beginning(line.en)}`, field: 'Heading of a ruling', current: plain(line.t) }
          : { language, title: `Ruling ${id}`.trim(), card: `ruling ${id}`.trim(), field: beginning(line.en), current: plain(line.t) } })
    }
    const texts = built.get('rulings').size + built.get('headings').size
    if (ruled.length !== texts) throw new Error(`${language}: ${texts} rulings and headings are built, and ${ruled.length} were found in the rulings memory`)
  }

  return new Map([['Birds', cards('birds', BIRD_FIELDS, site.birds, FLAGS)], ['Bonuses', cards('bonuses', BONUS_FIELDS, site.bonuses)],
    ['Goals', goals], ['Other', other], ...(ruled.length ? [['Rulings', ruled]] : [])])
}

// ---- the sheets ----

/** A cell that is a link: its words, and the address they lead to. */
const link = (text, address) => ({ text, address })

const number = count => String(count).replace(/\B(?=(\d{3})+$)/g, ',')
/** So many texts, in words: "1 text", "1,086 texts". */
export const textsIn = count => `${number(count)} ${count === 1 ? 'text' : 'texts'}`

/**
 * The sheets of a language's workbook. `language` is its entry of the list of languages and `texts`
 * its texts by sheet (textsOf). A sheet is { name, widths, head, rows }, a row a list of cells, and
 * a cell a text, a number, nothing (null) or a link.
 */
export const sheetsOf = (language, texts) => {
  const all = [...texts.values()].flat()
  const count = written => all.filter(row => writtenBy(row.line) === written).length
  const named = language.english === language.name ? language.english : `${language.english} (${language.name})`
  const has = name => texts.has(name)
  // The texts of the interface that are a record's own translations (BROUGHT), and those of them
  // that the record says a machine made.
  const scripted = all.filter(row => row.brought), byMachine = scripted.filter(row => row.brought.machine)
  const [is, them, such] = scripted.length === 1 ? ['is', 'it', 'a translation'] : ['are', 'them', 'translations']
  const madeByMachine = !byMachine.length ? '' : scripted.length === 1 ? ', and it was made by machine, by the record it comes from'
    : `, and ${number(byMachine.length)} of them ${byMachine.length === 1 ? 'was' : 'were'} made by machine, by the record ${byMachine.length === 1 ? 'it comes' : 'they come'} from`
  const about = [
    [`Wingsearch in ${named}: every text, one per row`, true],
    [''],
    [`This file holds every text that Wingsearch shows in ${language.english}, each beside its English text: ${number(all.length)} texts. `
      + 'Wingsearch is an unofficial fan site for the board game Wingspan: https://navarog.github.io/wingsearch/'],
    [`Its sheets are named after the sheets of the translators' workbook: Birds, Bonuses, Goals and Other${has('Rulings') ? ', and Rulings for the translated rulings' : ''}. `
      + 'The goals are kept with the other texts, and the site shows no goal yet.'],
    ['The file is made from the site\'s own files whenever the site is built. It is for reading: nothing reads it back, and a change made in it changes nothing on the site.'],
    [''],
    ['Who wrote a text: the column "Written by"', true],
    [`${WRITTEN.typed} (${textsIn(count(WRITTEN.typed))}): the wording of the printed ${language.english} edition, on a card, on a box or in a rulebook, as a player typed it in.`],
    // No workbook of a translator holds such a text, so the line is there only for a file that has one.
    ...(count(WRITTEN.printed) ? [[`${WRITTEN.printed} (${textsIn(count(WRITTEN.printed))}): the publisher's own wording, from the place that the column "Source" names.`]] : []),
    [`${WRITTEN.people} (${textsIn(count(WRITTEN.people))}): not printed, and not marked as a machine's in the site's files. A label of the site's own pages as the translators' workbook has it, `
      + 'a name from a list that people keep, or a reader\'s correction. The column "Credit" names them.'],
    // A text that a script brought is counted with the translators' own, which is all the site's files know of it: said here, and in its row.
    ...(scripted.length ? [[`Of these, ${number(scripted.length)} ${is}, word for word, ${such} that came with the site's code: a script writes such a text into an empty cell of the translators' workbook. `
      + `No native speaker has read ${them}${madeByMachine}. `
      + `The site's files count ${them} with the translators' texts, so ${scripted.length === 1 ? 'it is' : 'they are'} not among the machine-made texts below. The column "Note" says so in each such row.`]] : []),
    [`${WRITTEN.machine} (${textsIn(count(WRITTEN.machine))}): translated by a machine, and marked so in the site's files. No person has read such a text unless the column "Read by a person" says so.`],
    [`Every machine-made text may be wrong${scripted.length ? ', and so may a text that no native speaker has read' : ''}. When in doubt, the English text counts.`],
    [''],
    ['How to send a correction', true],
    [`Every row ends with "${SUGGEST}". It opens the site's form for that text with the row filled in: you write your wording and where it is from.`],
    ['The form is on GitHub, and what is sent there is public. A printed text that was typed in wrong is corrected the same way.'],
    [link('The form with the language alone filled in', correctionAddress({ language: language.code }))],
    [''],
    ['The columns', true],
    ['Id and Card: the card the text belongs to, by its number on the site and by its English name. Text: which text of the card. '
      + 'English: the English text. Translation: the text as the site shows it.'],
    ['Credit and Source: who wrote the text and where it is from, as the site\'s files say it. Note: what else they say of it. Kind: the name the site\'s tools have for such a text.'],
    ['A word in square brackets, such as [forest], is a symbol that the site draws as a picture.'],
  ]
  const second = name => name === 'Goals' ? 'Goal' : name === 'Other' || name === 'Rulings' ? 'Part' : 'Card'
  return [
    { name: ABOUT, widths: [120], rows: about.map(([cell, bold]) => [bold ? { text: cell, bold: true } : cell]) },
    ...[...texts].map(([name, rows]) => ({
      name, widths: WIDTHS, head: COLUMNS.map(column => column === 'Card' ? second(name) : column),
      rows: rows.map(row => [row.id, row.card, row.text, row.english, row.translation, writtenBy(row.line), credit(row.line), row.line.source ?? '',
        readBy(row.line), row.note, row.line.kind, link(SUGGEST, correctionAddress(row.form))]),
    })),
  ]
}

// ---- a workbook's bytes ----

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const RELATIONSHIPS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006/relationships'
/** The most characters a cell of a spreadsheet holds. */
const MOST = 32767

const attribute = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/**
 * A text as the content of a string of the workbook. A character that XML cannot hold is written
 * the way a workbook writes it (`_x000D_`), and what would be read as such an escape has its first
 * `_` escaped; a character that is no character at all is refused.
 */
export const stringOf = text => {
  if (text.length > MOST) throw new Error(`a text of ${text.length} characters is more than a cell holds (${MOST}): ${JSON.stringify(text.slice(0, 60))}…`)
  let out = ''
  for (const letter of text.replace(/_(?=x[0-9A-Fa-f]{4}_)/g, '_x005F_')) {
    const code = letter.codePointAt(0)
    if ((code >= 0xd800 && code <= 0xdfff) || code === 0xfffe || code === 0xffff)
      throw new Error(`a text holds U+${code.toString(16).toUpperCase().padStart(4, '0')}, which no workbook can hold: ${JSON.stringify(text.slice(0, 60))}`)
    out += letter === '&' ? '&amp;' : letter === '<' ? '&lt;' : letter === '>' ? '&gt;'
      : code < 0x20 && letter !== '\n' && letter !== '\t' ? `_x${code.toString(16).toUpperCase().padStart(4, '0')}_` : letter
  }
  return out
}

const letterOf = column => column < 26 ? String.fromCharCode(65 + column) : letterOf(Math.floor(column / 26) - 1) + letterOf(column % 26)

/** A zip of `files` ([name, bytes] each), packed, with no time in it. */
const zip = files => {
  const parts = [], directory = []
  let offset = 0
  for (const [name, data] of files) {
    const named = Buffer.from(name, 'utf8')
    const packed = deflateRawSync(data, { level: 9 })
    const head = Buffer.alloc(30)
    head.writeUInt32LE(0x04034b50, 0)
    head.writeUInt16LE(20, 4)        // the version a reader needs
    head.writeUInt16LE(0x0800, 6)    // names are UTF-8
    head.writeUInt16LE(8, 8)         // deflate
    head.writeUInt16LE(0, 10)        // no time of day
    head.writeUInt16LE(0x21, 12)     // 1 January 1980, the first day a zip can name
    head.writeUInt32LE(crc32(data), 14)
    head.writeUInt32LE(packed.length, 18)
    head.writeUInt32LE(data.length, 22)
    head.writeUInt16LE(named.length, 26)
    const entry = Buffer.alloc(46)
    entry.writeUInt32LE(0x02014b50, 0)
    entry.writeUInt16LE(20, 4)
    head.copy(entry, 6, 4, 30)
    entry.writeUInt32LE(offset, 42)
    parts.push(head, named, packed)
    directory.push(entry, named)
    offset += 30 + named.length + packed.length
  }
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(files.length, 8)
  end.writeUInt16LE(files.length, 10)
  end.writeUInt32LE(directory.reduce((sum, part) => sum + part.length, 0), 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...parts, ...directory, end])
}

// The looks a cell can have: plain, a heading, a link. Every one is set at its cell's top and broken at its column's width.
const LOOKS = { plain: 0, bold: 1, link: 2 }
const STYLES = `${HEAD}<styleSheet xmlns="${MAIN}">`
  + '<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font>'
  + '<font><u/><sz val="11"/><color rgb="FF1D5F8A"/><name val="Calibri"/></font></fonts>'
  + '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>'
  + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
  + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
  + `<cellXfs count="3">${[0, 1, 2].map(font => `<xf numFmtId="0" fontId="${font}" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1">`
    + '<alignment vertical="top" wrapText="1"/></xf>').join('')}</cellXfs>`
  + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'

/**
 * The bytes of a workbook with these sheets (sheetsOf). Every text is a string of the workbook's
 * list of strings, and a cell that holds one says so (`t="s"`): no cell has a formula.
 */
export const workbookBytes = sheets => {
  const strings = new Map()
  let uses = 0
  const stringAt = text => {
    uses++
    if (!strings.has(text)) strings.set(text, strings.size)
    return strings.get(text)
  }
  const files = []
  const parts = sheets.map((sheet, at) => {
    const links = []
    const cell = (value, column, row, look = LOOKS.plain) => {
      const place = `${letterOf(column)}${row}`
      if (value === null || value === undefined || value === '') return ''
      if (typeof value === 'number') return `<c r="${place}" s="${look}"><v>${value}</v></c>`
      if (typeof value === 'object') {
        if (value.address) links.push([place, value.address])
        return `<c r="${place}" t="s" s="${value.bold ? LOOKS.bold : value.address ? LOOKS.link : look}"><v>${stringAt(value.text)}</v></c>`
      }
      return `<c r="${place}" t="s" s="${look}"><v>${stringAt(String(value))}</v></c>`
    }
    const rows = [...(sheet.head ? [sheet.head.map((name, column) => cell(name, column, 1, LOOKS.bold))] : []),
      ...sheet.rows.map((cells, row) => cells.map((value, column) => cell(value, column, row + (sheet.head ? 2 : 1))))]
    const last = `${letterOf(sheet.widths.length - 1)}${Math.max(rows.length, 1)}`
    const xml = `${HEAD}<worksheet xmlns="${MAIN}" xmlns:r="${RELATIONSHIPS}"><dimension ref="A1:${last}"/>`
      + `<sheetViews><sheetView workbookViewId="0"${at === 0 ? ' tabSelected="1"' : ''}>`
      + (sheet.head ? '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' : '') + '</sheetView></sheetViews>'
      + '<sheetFormatPr defaultRowHeight="15"/>'
      + `<cols>${sheet.widths.map((width, column) => `<col min="${column + 1}" max="${column + 1}" width="${width}" customWidth="1"/>`).join('')}</cols>`
      + `<sheetData>${rows.map((cells, row) => `<row r="${row + 1}">${cells.join('')}</row>`).join('')}</sheetData>`
      + (sheet.head ? `<autoFilter ref="A1:${last}"/>` : '')
      + (links.length ? `<hyperlinks>${links.map(([place], link_) => `<hyperlink ref="${place}" r:id="rId${link_ + 1}"/>`).join('')}</hyperlinks>` : '')
      + '</worksheet>'
    files.push([`xl/worksheets/sheet${at + 1}.xml`, xml])
    if (links.length) files.push([`xl/worksheets/_rels/sheet${at + 1}.xml.rels`, `${HEAD}<Relationships xmlns="${PACKAGE}">`
      + links.map(([, address], link_) => `<Relationship Id="rId${link_ + 1}" Type="${RELATIONSHIPS}/hyperlink" Target="${attribute(address)}" TargetMode="External"/>`).join('')
      + '</Relationships>'])
    return { name: sheet.name, filtered: sheet.head ? last : '' }
  })
  const quoted = name => `'${name.replace(/'/g, '\'\'')}'`
  const filters = parts.map((part, at) => part.filtered
    ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${at}" hidden="1">${attribute(quoted(part.name))}!$A$1:$${part.filtered.replace(/(\d+)$/, '$$$1')}</definedName>` : '').join('')
  const book = [
    ['[Content_Types].xml', `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
      + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
      + parts.map((_, at) => `<Override PartName="/xl/worksheets/sheet${at + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')
      + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
      + '<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/></Types>'],
    ['_rels/.rels', `${HEAD}<Relationships xmlns="${PACKAGE}"><Relationship Id="rId1" Type="${RELATIONSHIPS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${RELATIONSHIPS}"><bookViews><workbookView activeTab="0"/></bookViews>`
      + `<sheets>${parts.map((part, at) => `<sheet name="${attribute(part.name)}" sheetId="${at + 1}" r:id="rId${at + 1}"/>`).join('')}</sheets>`
      + (filters ? `<definedNames>${filters}</definedNames>` : '') + '</workbook>'],
    ['xl/_rels/workbook.xml.rels', `${HEAD}<Relationships xmlns="${PACKAGE}">`
      + parts.map((_, at) => `<Relationship Id="rId${at + 1}" Type="${RELATIONSHIPS}/worksheet" Target="worksheets/sheet${at + 1}.xml"/>`).join('')
      + `<Relationship Id="rId${parts.length + 1}" Type="${RELATIONSHIPS}/styles" Target="styles.xml"/>`
      + `<Relationship Id="rId${parts.length + 2}" Type="${RELATIONSHIPS}/sharedStrings" Target="sharedStrings.xml"/></Relationships>`],
    ['xl/styles.xml', STYLES],
    ['xl/sharedStrings.xml', `${HEAD}<sst xmlns="${MAIN}" count="${uses}" uniqueCount="${strings.size}">`
      + [...strings.keys()].map(text => `<si><t xml:space="preserve">${stringOf(text)}</t></si>`).join('') + '</sst>'],
  ]
  return zip([...book, ...files].map(([name, xml]) => [name, Buffer.from(xml, 'utf8')]))
}

// ---- the languages of the list ----

const json = file => JSON.parse(fs.readFileSync(file, 'utf8'))

/** The languages that have a workbook: every language of the list but English. `at` are the folders of `places()`. */
export const servedLanguages = at => json(path.join(at.workbooks, 'languages.json')).filter(language => language.code !== ENGLISH)

/** The entries of BROUGHT, each with the `translations` of its record under `at.root`. A checkout without a record has none of its notes. */
export const broughtAt = at => BROUGHT.filter(one => fs.existsSync(path.join(at.root, one.record)))
  .map(one => ({ ...one, translations: json(path.join(at.root, one.record)).translations ?? {} }))

/**
 * The workbook of one language of the list: its sheets, its bytes and what was counted. `site` is
 * the English side (readSite) and `at` the folders it was read from.
 */
export const served = (site, language, at = site.at) => {
  const code = language.code
  const beside = name => path.join(at.memories, `${code}.${name}`)
  if (!fs.existsSync(beside('jsonl'))) throw new Error(`${code} is a language of i18n/languages.json and has no memory (${path.relative(at.root, beside('jsonl'))})`)
  const memory = Memory.load(beside('jsonl'))
  if (memory.header.language !== code) throw new Error(`${path.relative(at.root, beside('jsonl'))}: its first line says the language is ${JSON.stringify(memory.header.language)}`)
  const stays = fs.existsSync(beside('english.jsonl')) ? staysEnglish(fs.readFileSync(beside('english.jsonl'), 'utf8')) : new Set()
  const record = path.join(at.workbooks, 'aligned-with-english.json')
  const texts = textsOf(site, memory, { order: orderOf(site, workbookOf(at.workbooks, code)), stays,
    rulings: fs.existsSync(beside('rulings.jsonl')) ? Memory.load(beside('rulings.jsonl')) : undefined,
    aligned: fs.existsSync(record) ? json(record).lines : [], brought: broughtAt(at) })
  const sheets = sheetsOf(language, texts)
  const all = [...texts.values()].flat()
  return { texts, sheets, bytes: workbookBytes(sheets), rows: all.length, brought: all.filter(row => row.brought).length,
    by: Object.fromEntries(Object.values(WRITTEN).map(written => [written, all.filter(row => writtenBy(row.line) === written).length])) }
}

/**
 * Makes the workbooks of `codes` (every language of the list but English where none is named) into
 * `out`, or with `check` writes nothing. Returns, by language, what was counted and whether the
 * file in `out` was the one made here; `strangers` are files of `out` that are no language's workbook.
 */
export const run = ({ at = places(), out, codes = [], check = false } = {}) => {
  const site = readSite(at)
  const list = servedLanguages(at)
  const unknown = codes.filter(code => !list.some(language => language.code === code))
  if (unknown.length) throw new Error(`${unknown.join(', ')}: no language of i18n/languages.json that has a workbook`)
  const result = {}
  for (const language of list.filter(one => !codes.length || codes.includes(one.code))) {
    const made = served(site, language, at)
    const file = path.join(out, `${language.code}.xlsx`)
    const same = fs.existsSync(file) && fs.readFileSync(file).equals(made.bytes)
    if (!same && !check) {
      fs.mkdirSync(out, { recursive: true })
      fs.writeFileSync(file, made.bytes)
    }
    result[language.code] = { same, file, rows: made.rows, by: made.by, brought: made.brought, bytes: made.bytes.length, sheets: made.sheets.map(sheet => sheet.name) }
  }
  const strangers = fs.existsSync(out) ? fs.readdirSync(out).filter(name => !list.some(language => name === `${language.code}.xlsx`)).sort() : []
  return { result, strangers }
}

const main = argv => {
  const check = argv.includes('--check')
  const taken_ = new Set(argv.includes('--out') ? [argv.indexOf('--out'), argv.indexOf('--out') + 1] : [])
  const words = argv.filter((word, at) => !word.startsWith('--') && !taken_.has(at))
  const folder = argv.includes('--out') ? argv[argv.indexOf('--out') + 1] : words.length ? path.join(words.shift(), SERVED_FOLDER) : undefined
  if (!folder) throw new Error('Which built site? `node scripts/i18n/sheets.mjs dist/wingsearch` writes dist/wingsearch/translations/<code>.xlsx; `--out <folder>` names another folder.')
  if (!argv.includes('--out') && !fs.existsSync(path.join(path.dirname(folder), 'index.html')))
    throw new Error(`${path.dirname(folder)} holds no built site (no index.html). The workbooks are made after \`ng build\`.`)
  const started = Date.now()
  const { result, strangers } = run({ out: path.resolve(folder), codes: words, check })
  let wrong = 0, bytes = 0
  for (const [code, made] of Object.entries(result)) {
    bytes += made.bytes
    const counted = `${made.rows} texts (${Object.entries(made.by).filter(([, count]) => count).map(([written, count]) => `${count} ${written}`).join(', ') || 'none'}`
      + `${made.brought ? `; ${made.brought} of them as a script brought them` : ''}), ${made.bytes} bytes`
    if (made.same) console.log(`${code}.xlsx: as it is made. ${counted}`)
    else if (!check) console.log(`${code}.xlsx: written. ${counted}`)
    else {
      wrong++
      console.error(`${path.join(folder, `${code}.xlsx`)} is not the workbook that is made of the memory`)
    }
  }
  for (const name of strangers) {
    wrong++
    console.error(`${path.join(folder, name)} is no workbook of a language of i18n/languages.json`)
  }
  console.log(`sheets: ${Object.keys(result).length} workbooks, ${bytes} bytes in all, in ${Date.now() - started} ms`)
  if (wrong) process.exitCode = 1
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    main(process.argv.slice(2))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
