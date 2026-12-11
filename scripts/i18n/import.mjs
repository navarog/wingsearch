#!/usr/bin/env node
// The translators' workbooks, read into the translation memory: i18n/<code>.xlsx -> i18n/tm/<code>.jsonl.
//
//     node scripts/i18n/import.mjs            every workbook
//     node scripts/i18n/import.mjs de uk      these two
//     node scripts/i18n/import.mjs --check    write nothing; fail where a memory is not what its workbook says
//
// A workbook is where printed text is typed in, so it is the source of the lines made here and the
// memory follows it: every cell that holds a text is a line, and a line whose cell is emptied or
// changed goes with the next run. A line that was not made from a workbook (a machine's, a visitor's
// correction) is never touched, except that a text typed into the workbook takes its place.
//
// Where one English text has several translations in a workbook (two cards with the same power, typed
// in differently), the translation that stands on the most cards is the plain line, on a tie the one
// whose first card's English name sorts first, and every other card gets a line with `ctx`. Where a
// text was typed in for some of the cards that share an English text and not for the others, the
// plain line says for which, in `on`.
//
// It reads the workbooks, the template and the English card data, and writes the memories. It makes
// no request and needs nothing but Node.
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { Memory, byCodePoints, fromWorkbook, keyOf, ordered } from './memory.mjs'
import { BIRD_FIELDS, BONUS_FIELDS, FLAGS, GOAL_FIELDS, NAMES, PRINTED_OTHER, places, readSite, said, workbookCodes, workbookOf } from './site.mjs'
import { table } from './workbook.mjs'
import { ABOUT, notTyped } from './sheets.mjs'

const SYNC = 'scripts/transform/sync-i18n-sheets.py brings a workbook in line with the card data and the template'

/**
 * The lines a workbook's cells make, the parameters its last sheet sets, and what was counted.
 * `book` is the workbook as workbook.mjs reads it and `code` the language's code.
 */
export const importWorkbook = (site, code, book) => {
  const name = `i18n/${code}.xlsx`
  // A workbook that the site serves to readers has the sheets' names of a translators' workbook and is none.
  if (book.has(ABOUT)) throw new Error(notTyped(name))
  const stats = { lines: 0, withCtx: 0, several: 0, fieldsOfSeveral: 0, typedForSome: 0, onlyThisEdition: 0, flags: 0, goals: 0, interface: 0 }
  const printed = sheet => ({ from: 'official', source: `${name}, sheet ${sheet}: printed edition, typed in by a player` })
  const lines = new Map()
  const put = line => {
    if (lines.has(keyOf(line))) throw new Error(`${name}: two texts for ${line.kind} ${JSON.stringify(line.en)}${line.ctx ? ` on ${line.ctx}` : ''}`)
    lines.set(keyOf(line), ordered(line))
  }
  /** The rows of a sheet by their id, each id once. */
  const rowsOf = (sheet, column) => {
    const seen = new Set()
    return table(book, sheet).rows.filter(row => row[column] !== null).map(row => {
      const id = String(row[column])
      if (seen.has(id)) throw new Error(`${name}, sheet ${sheet}: two rows for ${id}`)
      seen.add(id)
      return [id, row]
    })
  }
  /** The text of a cell, or undefined for an empty one. A number in a cell for text is a mistake. */
  const textOf = (row, column, where) => {
    const value = row[column]
    if (value === null || value === undefined) return undefined
    if (typeof value !== 'string') throw new Error(`${name}, ${where}, column ${column}: ${JSON.stringify(value)} is not text. Type it as text.`)
    return value
  }

  // Texts that have an English text beside them: by kind and English, then by translation.
  const groups = new Map()
  const alone = []
  for (const [sheet, known, fields, nameField, flags] of [['Birds', site.birds, BIRD_FIELDS, 'Common name', FLAGS], ['Bonuses', site.bonuses, BONUS_FIELDS, 'Bonus card', []]]) {
    for (const [id, row] of rowsOf(sheet, 'id')) {
      const english = known.get(id)
      const where = `sheet ${sheet}, row ${id}`
      if (!english) throw new Error(`${name}, ${where}: no card has this id. ${SYNC}.`)
      const card = english[nameField]
      if (row['English name'] !== card)
        throw new Error(`${name}, ${where}: the row is named ${JSON.stringify(row['English name'])} and the card ${JSON.stringify(card)}. ${SYNC}.`)
      for (const [mine, kind, theirs] of fields) {
        const text = textOf(row, mine, where)
        if (text === undefined) continue
        if (said(english[theirs])) {
          const key = `${kind}\u0000${english[theirs]}`
          if (!groups.has(key)) groups.set(key, { kind, en: english[theirs], sheet, texts: new Map() })
          const texts = groups.get(key).texts
          texts.set(text, [...texts.get(text) ?? [], card])
        } else {
          alone.push({ kind, en: '', ctx: card, t: text, ...printed(sheet) })
          stats.onlyThisEdition++
        }
      }
      for (const flag of flags) {
        const text = textOf(row, flag, where)
        if (text === undefined) continue
        alone.push({ kind: 'flag', en: flag, ctx: card, t: text, ...printed(sheet) })
        stats.flags++
      }
    }
  }
  for (const { kind, en, sheet, texts } of groups.values()) {
    const first = cards => [...cards].sort(byCodePoints)[0]
    const ranked = [...texts].sort(([, a], [, b]) => b.length - a.length || byCodePoints(first(a), first(b)))
    const [text, cards] = ranked[0]
    const typed = new Set(ranked.flatMap(([, on]) => on))
    const line = { kind, en, t: text, ...printed(sheet) }
    if (!NAMES.includes(kind) && site.cardsWith.get(`${kind}\u0000${en}`).some(card => !typed.has(card))) {
      line.on = cards
      stats.typedForSome++
    }
    put(line)
    stats.lines++
    if (ranked.length > 1) {
      stats.several++
      stats.fieldsOfSeveral += ranked.reduce((sum, [, on]) => sum + on.length, 0)
    }
    for (const [other, on] of ranked.slice(1))
      for (const card of on) {
        put({ kind, en, ctx: card, t: other, ...printed(sheet) })
        stats.withCtx++
      }
  }
  alone.forEach(put)

  for (const [id, row] of rowsOf('Goals', 'id')) {
    const goal = site.goals.get(id)
    if (goal === undefined || row['English name'] !== goal) throw new Error(`${name}, sheet Goals, row ${id}: not a row of the template. ${SYNC}.`)
    for (const [mine, kind] of GOAL_FIELDS) {
      const text = textOf(row, mine, `sheet Goals, row ${id}`)
      if (text === undefined) continue
      put(kind === 'goal.name' ? { kind, en: goal, t: text, ...printed('Goals') } : { kind, en: '', ctx: goal, t: text, ...printed('Goals') })
      stats.goals++
    }
  }

  for (const [label, row] of rowsOf('Other', 'English name')) {
    if (!site.other.includes(label)) throw new Error(`${name}, sheet Other: ${JSON.stringify(label)} is not a row of the template. ${SYNC}.`)
    const text = textOf(row, 'Translated', `sheet Other, row ${JSON.stringify(label)}`)
    if (text === undefined) continue
    put(PRINTED_OTHER.includes(label) ? { kind: 'ui', en: label, t: text, ...printed('Other') }
      : { kind: 'ui', en: label, t: text, from: 'community', by: 'the translators of the workbook', source: `${name}, sheet Other: a label of the site, not printed on a card` })
    stats.interface++
  }

  const parameters = Object.fromEntries(rowsOf('Parameters', 'Name').map(([parameter, row]) => [parameter, { Value: row.Value ?? null }]))
  return { lines: [...lines.values()], parameters, stats }
}

/**
 * The memory of a language after its workbook was read: the memory there was, where there was one,
 * with the workbook's lines in the place of the ones it had from the workbook.
 */
export const imported = (site, code, book, before) => {
  const { lines, parameters, stats } = importWorkbook(site, code, book)
  const file = `src/assets/data/i18n/${code}.json`
  const memory = before ?? new Memory({ site: 'wingsearch', language: code, file })
  if (memory.header.language !== code) throw new Error(`i18n/tm/${code}.jsonl: its first line says the language is ${JSON.stringify(memory.header.language)}`)
  // A memory that was made elsewhere may name no file, or the file of a code the language had before.
  memory.header = { ...memory.header, file, parameters }
  memory.replaceWorkbookLines(lines)
  return { memory, stats }
}

/** What the check says of a memory whose lines are the workbook's and whose file is not the one the format writes. */
export const WRITTEN_OTHERWISE = 'the lines are the ones the workbook says, and the file is not written as a memory is: '
  + 'its lines or a line\'s fields are in another order, or its line ends are not the plain ones. `npm run i18n` writes it again.'

/** What differs between two memories, one line of words for each of the first few. */
export const differences = (is, shouldBe, most = 8) => {
  const told = []
  if (JSON.stringify(is.header) !== JSON.stringify(shouldBe.header)) told.push('the header (the parameters of the workbook\'s last sheet)')
  const say = line => `${line.kind} ${JSON.stringify(line.en)}${line.ctx ? ` on ${line.ctx}` : ''}`
  for (const [key, line] of shouldBe.lines) {
    const has = is.lines.get(key)
    if (!has) told.push(`the workbook has a text the memory lacks: ${say(line)}: ${JSON.stringify(line.t)}`)
    else if (JSON.stringify(ordered(has)) !== JSON.stringify(ordered(line)))
      told.push(`${say(line)}: the workbook says ${JSON.stringify(line.t)}, the memory ${JSON.stringify(has.t)}`
        + (has.t === line.t ? ` (and they differ in ${Object.keys({ ...has, ...line }).filter(field => JSON.stringify(has[field]) !== JSON.stringify(line[field])).join(', ')})` : ''))
  }
  for (const [key, line] of is.lines)
    if (!shouldBe.lines.has(key)) told.push(`the memory has a line from the workbook that the workbook does not have: ${say(line)}: ${JSON.stringify(line.t)}`)
  return told.length > most ? [...told.slice(0, most), `and ${told.length - most} more`] : told
}

/**
 * Reads the workbooks of `codes` (all of them where none is named) and writes their memories, or
 * with `check` writes nothing. Returns, by language, what was counted and whether the memory on
 * disk was what the workbook says.
 */
export const run = ({ at = places(), codes = [], check = false } = {}) => {
  const site = readSite(at)
  const out = {}
  for (const code of codes.length ? codes : workbookCodes(at)) {
    const book = workbookOf(at.workbooks, code)
    if (!book) throw new Error(`i18n/${code}.xlsx is not there`)
    const file = path.join(at.memories, `${code}.jsonl`)
    const before = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : undefined
    const { memory, stats } = imported(site, code, book, before === undefined ? undefined : Memory.load(file))
    const text = memory.text()
    const same = text === before
    const differs = same ? [] : before === undefined ? ['there is no memory yet'] : differences(Memory.parse(before, `${code}.jsonl`), memory)
    // A file can hold the lines the workbook says and still not be the file: a memory is written one way.
    if (!same && !differs.length) differs.push(WRITTEN_OTHERWISE)
    if (!same && !check) {
      fs.mkdirSync(at.memories, { recursive: true })
      fs.writeFileSync(file, text)
    }
    const all = [...memory.lines.values()]
    out[code] = { same, differs, stats, lines: all.length, fromWorkbook: all.filter(fromWorkbook).length,
      by: Object.fromEntries(['official', 'community', 'machine'].map(writer => [writer, all.filter(line => line.from === writer && !line.orphan).length])) }
  }
  return out
}

const main = argv => {
  const check = argv.includes('--check')
  const codes = argv.filter(word => !word.startsWith('--'))
  const result = run({ codes, check })
  let wrong = 0
  for (const [code, { same, differs, stats, lines, by }] of Object.entries(result)) {
    const counted = `${lines} lines (${by.official} printed, ${by.community} by people, ${by.machine} by a machine); `
      + `${stats.several} English texts with several translations on ${stats.fieldsOfSeveral} card fields, ${stats.withCtx} lines with ctx`
    if (same) console.log(`i18n/tm/${code}.jsonl: as the workbook says. ${counted}`)
    else if (!check) console.log(`i18n/tm/${code}.jsonl: written. ${counted}`)
    else {
      wrong++
      console.error(`i18n/tm/${code}.jsonl is not what i18n/${code}.xlsx says:\n  ${differs.join('\n  ')}`)
    }
  }
  if (wrong) {
    console.error('\nThe workbook is where a printed text is changed. Run `npm run i18n`, which reads the workbooks into the memory and makes the language files again.')
    process.exitCode = 1
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    main(process.argv.slice(2))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
