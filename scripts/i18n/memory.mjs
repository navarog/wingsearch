// The translation memory: one file per language, i18n/tm/<code>.jsonl, and one more for the rulings,
// i18n/tm/<code>.rulings.jsonl. The first line is the header; every other line is one text.
//
//     {"tm":1,"site":"wingsearch","language":"de","file":"src/assets/data/i18n/de.json","parameters":{…}}
//     {"kind":"power","en":"<English text>","t":"<text in the language>","from":"official","source":"…"}
//     {"kind":"power","en":"<English text>","ctx":"<a card's English name>","t":"…","from":"official",…}
//
// The key of a line is its `kind`, its English text and, where it has one, its `ctx`. A line without
// `ctx` is the text of every card that has this English; a line with `ctx` is the text of that one
// card, and a card's own line is taken before the plain one (but for who wrote the two: `pick` in
// build.mjs has the order).
//
// `from` says who wrote the text:
//     official    a printed edition or a publisher's rulebook (`source`)
//     community   people (`by`; `licence` where it is a data set; `issue` for a visitor's correction)
//     machine     a model (`by` the model, `run`, `glossary` the glossary's version)
//
// Other fields a line can have:
//     on        the cards the text was typed in for, where those are not all the cards with this English
//     was       the English this text was made from, where the English was edited afterwards
//     check     true on such a carried line until a person has confirmed or corrected it
//     orphan    true on a line whose English no card or screen has any more; it is never built
//     mcheck    what a second reading by a machine made of a machine line
//     read      a person's reading of this line: {"by", "on", "issue"}
//     id        a ruling's id on the site (`ids` where one text stands under several)
//
// Lines are sorted by kind, then English text, then `ctx`, each by its code points, and written one a
// line with their fields in one order, so that a change to a text is a change to one line.
import fs from 'node:fs'
import path from 'node:path'

export const FIELD_ORDER = ['kind', 'en', 'ctx', 'id', 't', 'from', 'source', 'by', 'licence', 'issue', 'run', 'glossary',
  'on', 'was', 'check', 'mcheck', 'read', 'orphan']

/** The three answers to "who wrote this". A person's line is never replaced by a machine's. */
export const WRITERS = ['official', 'community', 'machine']

/** A line with its fields in the memory's order and without the ones that hold nothing. */
export const ordered = line => {
  const out = {}
  for (const field of FIELD_ORDER)
    if (line[field] !== undefined && line[field] !== null) out[field] = line[field]
  for (const [field, value] of Object.entries(line))
    if (!(field in out) && value !== undefined && value !== null) out[field] = value
  return out
}

/** What tells one line from every other: its kind, its English text and its card, where it has one. */
export const keyOf = line => `${line.kind}\u0000${line.en}\u0000${line.ctx ?? ''}`

// A text's place among others by its code points. JavaScript compares strings by their UTF-16 units,
// which puts a character outside the first plane before the last characters of that plane.
const unit = code => code < 0xd800 ? code : code < 0xe000 ? code + 0x2000 : code - 0x800
export const byCodePoints = (a, b) => {
  const shorter = Math.min(a.length, b.length)
  for (let at = 0; at < shorter; at++) {
    const mine = a.charCodeAt(at), theirs = b.charCodeAt(at)
    if (mine !== theirs) return unit(mine) - unit(theirs)
  }
  return a.length - b.length
}

const inOrder = (a, b) => byCodePoints(a.kind, b.kind) || byCodePoints(a.en, b.en) || byCodePoints(a.ctx ?? '', b.ctx ?? '')

/** Whether a line was made from a cell of a translators' workbook: its source names the workbook. */
export const fromWorkbook = line => String(line.source ?? '').startsWith('i18n/')

export class Memory {
  /** `header` is the first line's object; a new memory is given `{ site, language }` and more. */
  constructor(header) {
    this.header = { tm: 1, ...header }
    this.lines = new Map()
  }

  /** The memory a file's text holds. `name` is said in an error. */
  static parse(text, name = 'the memory') {
    const rows = text.split('\n').filter(row => row.trim()).map((row, at) => {
      // A merge that could not put two sides together leaves its marks in the file.
      if (/^(<{7}|={7}|>{7})/.test(row))
        throw new Error(`${name}, line ${at + 1}: a merge left its marks in the memory. Take one side's file whole, then run \`npm run i18n\`.`)
      try {
        return JSON.parse(row)
      } catch (error) {
        throw new Error(`${name}, line ${at + 1}: ${error.message}`)
      }
    })
    if (!rows.length || rows[0].tm !== 1) throw new Error(`${name}: the first line is not a memory's header`)
    const memory = new Memory(rows[0])
    rows.slice(1).forEach((line, at) => {
      for (const field of ['kind', 'en', 't', 'from'])
        if (typeof line[field] !== 'string') throw new Error(`${name}, line ${at + 2}: no "${field}"`)
      if (!WRITERS.includes(line.from)) throw new Error(`${name}, line ${at + 2}: "from" is ${JSON.stringify(line.from)}`)
      if (memory.lines.has(keyOf(line))) throw new Error(`${name}, line ${at + 2}: a second line for ${line.kind} ${JSON.stringify(line.en)}`
        + (line.ctx ? ` on ${line.ctx}` : ''))
      memory.lines.set(keyOf(line), line)
    })
    return memory
  }

  static load(file) {
    return Memory.parse(fs.readFileSync(file, 'utf8'), path.basename(file))
  }

  /** The lines in the order they are written in. */
  sorted() {
    return [...this.lines.values()].map(ordered).sort(inOrder)
  }

  /** The file's text: the header, then a line for every text. */
  text() {
    return [this.header, ...this.sorted()].map(row => `${JSON.stringify(row)}\n`).join('')
  }

  get(kind, en, ctx) {
    return this.lines.get(keyOf({ kind, en, ctx }))
  }

  /** The line of a text on a card: the card's own first, else the plain one. Never an orphan. */
  lookup(kind, en, card) {
    for (const ctx of card ? [card, ''] : ['']) {
      const line = this.get(kind, en, ctx)
      if (line && !line.orphan) return line
    }
    return undefined
  }

  /**
   * Puts in what the workbook says now. Every line that was made from a workbook goes, and `lines`,
   * the importer's, take their place: the workbook is where printed text lives. A line by a machine or
   * by people that is not from a workbook stays, except under a key the workbook now has a text for.
   * (A line that was carried to a changed English text, `was`, stays too: a person is still to read it.)
   */
  replaceWorkbookLines(lines) {
    for (const [key, line] of this.lines)
      if (fromWorkbook(line) && !line.was) this.lines.delete(key)
    for (const line of lines) this.lines.set(keyOf(line), ordered(line))
  }
}
