// The words of the site's new look (scripts/look/strings.json): every word and sentence that the
// new look shows or says to a screen reader and that was no row of the translators' sheets before.
// They are rows before a page shows them, so that a part of the new look finds its texts in the
// lookup and in every language's workbook from its first day, and writes no workbook itself.
//
// scripts/look/add-strings.py adds the rows; this holds what it leaves:
//
//   - the file lists each string once, with a note for whoever translates it, and no two strings
//     differ only in the kind of space they hold (the lookup reads those as one row);
//   - every string is a row of the `Other` sheet of i18n/template.xlsx and of every language's
//     workbook, once, and a key of `other` in every language file;
//   - none is also the English name of a row of another sheet (a bird, a bonus card, a goal or a
//     parameter), where a second translation of the same words would stand.
//
// That a text the site shows is a row is held by test/interface-words.test.mjs, for every text of
// the site; a row that no page shows yet is in use here.
// The workbooks are read as the files they are, by the repository's own reader.
// Run with `npm run test:data`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { readWorkbook, table } from '../scripts/i18n/workbook.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = file => fs.readFileSync(path.join(root, file), 'utf8')
const LIST = 'scripts/look/strings.json'
const SCRIPT = 'scripts/look/add-strings.py'

/** A key as the lookup and the script that adds rows read it: any kind of space is a space. */
const folded = text => String(text).replace(/[\u00A0\u1680\u180e\u2000-\u200a\u200b\u202f\u205f\u3000]/g, ' ').replace(/\s+/g, ' ').trim()

/**
 * The strings of the file as they are written, one for each line of its `strings`, in order.
 * A program that reads JSON keeps one of two entries with the same key and says nothing, so the
 * keys are read from the text.
 */
function written(text) {
  const from = text.indexOf('"strings": {')
  assert.ok(from > 0, `${LIST} has its strings under "strings"`)
  const lines = text.slice(from).split('\n').slice(1)
  const keys = []
  for (const line of lines) {
    if (/^ {2}\}/.test(line)) break
    const entry = /^ {4}("(?:[^"\\]|\\.)*"): /.exec(line)
    assert.ok(entry, `${LIST} writes a string a line, as "the string": "its note"; this line is something else: ${line.slice(0, 80)}`)
    keys.push(JSON.parse(entry[1]))
  }
  return keys
}

/** What is wrong with a list of keys as it is written: a key twice, or two that the lookup reads as one. */
function twice(keys) {
  const seen = new Map()
  const found = []
  for (const key of keys) {
    const as = folded(key)
    if (seen.has(as)) found.push(seen.get(as) === key ? `listed twice: "${key}"` : `two strings that differ only in their spaces: "${seen.get(as)}" and "${key}"`)
    seen.set(as, key)
  }
  return found
}

const TEXT = read(LIST)
const { about, strings } = JSON.parse(TEXT)
const KEYS = written(TEXT)
const WORKBOOKS = fs.readdirSync(path.join(root, 'i18n')).filter(name => name.endsWith('.xlsx')).sort()
const LANGUAGES = fs.readdirSync(path.join(root, 'src/assets/data/i18n')).filter(name => name.endsWith('.json')).sort()
const book = name => readWorkbook(fs.readFileSync(path.join(root, 'i18n', name)))

test('scripts/look/strings.json lists each string once, with a note for whoever translates it', () => {
  assert.ok(about && about.includes(SCRIPT), `${LIST} says what it is and names the script that adds its rows`)
  assert.ok(KEYS.length > 50, `${KEYS.length} strings were read`)
  assert.deepEqual(KEYS, Object.keys(strings), 'the strings as they are written are the strings a program reads: none stands twice')
  assert.deepEqual(twice(KEYS), [])
  for (const [text, note] of Object.entries(strings)) {
    assert.equal(text, text.trim(), `a string begins or ends with a space: "${text}"`)
    assert.ok(typeof note === 'string' && note.trim().length > 20, `no note says where this string stands: "${text}"`)
    // A place is a name in braces; a brace that opens no place would be shown as it is written.
    assert.equal(text.replace(/\{[a-z]+\}/g, '').match(/[{}]/), null, `a brace that is no place: "${text}"`)
  }
  assert.ok(fs.existsSync(path.join(root, SCRIPT)), `${SCRIPT} is the script that adds the rows`)
})

test('the reading finds a string that stands twice, and two that differ only in the kind of space', () => {
  const file = keys => `{\n  "about": "a list",\n  "strings": {\n${keys.map(key => `    ${JSON.stringify(key)}: "a note"`).join(',\n')}\n  }\n}\n`
  assert.deepEqual(written(file(['Filters', 'Hide filters'])), ['Filters', 'Hide filters'])
  assert.deepEqual(twice(written(file(['Filters', 'Hide filters']))), [])
  assert.deepEqual(twice(written(file(['Filters', 'Hide filters', 'Filters']))), ['listed twice: "Filters"'])
  assert.equal(Object.keys(JSON.parse(file(['Filters', 'Hide filters', 'Filters'])).strings).length, 2, 'a program that reads the file sees two strings')
  assert.deepEqual(twice(written(file(['{n} cards', '{n}\u00A0cards']))), ['two strings that differ only in their spaces: "{n} cards" and "{n}\u00A0cards"'])
  assert.throws(() => written('{\n  "about": "a list",\n  "strings": {\n    "Filters": "a note", "Hide filters": "a note",\n    two on a line\n  }\n}\n'), /this line is something else/)
})

test('every string is a row of the Other sheet of the template and of every language\'s workbook, once', () => {
  assert.ok(WORKBOOKS.includes('template.xlsx') && WORKBOOKS.length === LANGUAGES.length + 1,
    `${WORKBOOKS.length} workbooks: the template and one for each of the ${LANGUAGES.length} language files`)
  for (const name of WORKBOOKS) {
    const rows = table(book(name), 'Other').rows.map(row => folded(row['English name']))
    const missing = KEYS.filter(text => !rows.includes(folded(text)))
    assert.deepEqual(missing, [], `i18n/${name} has no row for these; run ${SCRIPT}`)
    const more = KEYS.filter(text => rows.filter(row => row === folded(text)).length > 1)
    assert.deepEqual(more, [], `i18n/${name} has more than one row for these`)
  }
})

test('every string is a key of every language file', () => {
  assert.ok(LANGUAGES.length >= 11, `${LANGUAGES.length} language files`)
  for (const language of LANGUAGES) {
    const { other } = JSON.parse(read(`src/assets/data/i18n/${language}`))
    const missing = KEYS.filter(text => !(text in other))
    assert.deepEqual(missing, [], `src/assets/data/i18n/${language} has no key for these; run ${SCRIPT}`)
  }
})

// A row of another sheet is a card's, a goal's or a parameter's, found by its English name. A
// string of the interface with the same words would be a second place for one translation.
test('no string is also the English name of a row of another sheet', () => {
  const NAMED_BY = { Birds: 'English name', Bonuses: 'English name', Goals: 'English name', Parameters: 'Name' }
  const mine = new Set(KEYS.map(folded))
  for (const name of WORKBOOKS) {
    const sheets = book(name)
    assert.deepEqual([...sheets.keys()].sort(), ['Birds', 'Bonuses', 'Goals', 'Other', 'Parameters'], `the sheets of i18n/${name}`)
    for (const [sheet, column] of Object.entries(NAMED_BY)) {
      const { columns, rows } = table(sheets, sheet)
      assert.ok(columns.includes(column), `the sheet ${sheet} of i18n/${name} names its rows in the column "${column}"`)
      const both = rows.map(row => folded(row[column])).filter(text => mine.has(text))
      assert.deepEqual(both, [], `i18n/${name}: also a row of the sheet ${sheet}`)
    }
  }
})
