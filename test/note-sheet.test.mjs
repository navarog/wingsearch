// A bird's `Native name` and its `Note` (the appendix entry a card's page shows) are not in the card
// list. They stand in scripts/transform/wingspan-note-list.xlsx, sheet `Birds`, and the notebook that
// makes the card data (scripts/transform/json-transformer.ipynb) takes them by position: row N of the
// sheet is the bird with id N. A bird's id is its place among the sorted birds, and nothing sorts the
// notes sheet, so its rows have to stand in that order by hand.
//
// A row that does not gives its note to another bird, and nothing looks wrong anywhere: the file is
// valid and every bird has what stands at its row. Five rows stood so until December 2026. They were
// in an older order of the birds (Kākāpō before Kea, where the sorted birds have it after Korimako),
// and the one note among them, Kea's entry about drawing bonus cards, was shown on Kelp Gull's page.
// The translation workbooks had the same five birds off by one and were mended earlier
// (scripts/transform/sync-i18n-sheets.py, `rekey_by_name`); this sheet had kept the old order.
//
// So this test holds the sheet and the card data to each other:
//
// - every row that has a name, a native name or a note carries the name of the bird with its id,
//   letter for letter;
// - every bird's `Note` and `Native name` in master.json are what its row holds, and nothing where it
//   has no row.
//
// It does not judge from a note's words which bird the note is about. The notebook asserts the first
// point before it takes the two columns; this is the same for the committed files, in CI, where the
// notebook never runs. The last test plants faults in copies of the sheet, in memory, and fails on one
// that the check does not find. Run with `npm run test:data`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { readWorkbook, sheetParts, unzip } from '../scripts/i18n/workbook.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const WORKBOOK = 'scripts/transform/wingspan-note-list.xlsx'
const SHEET = 'Birds'
const COLUMNS = ['Common name', 'Native name', 'Note']

/**
 * The sheet as { head, rows }: `rows` is a Map from a row's number in the sheet to what it holds,
 * { name, native, note }, for every row after the first that holds anything.
 * The reader gives the rows in the order they are written, so each is given the number the file itself
 * writes on it: a file that leaves an empty row out must not move the rows after it.
 */
const readSheet = () => {
  const bytes = fs.readFileSync(path.join(root, WORKBOOK))
  const cells = readWorkbook(bytes).get(SHEET)
  assert.ok(cells, `${WORKBOOK} has no sheet ${SHEET}`)
  const files = unzip(bytes)
  const xml = files.get(sheetParts(files).get(SHEET)).toString('utf8')
  let last = 0
  const numbers = [...xml.matchAll(/<row\b([^>]*?)\/?>/g)].map(([, tag]) => (last = Number((tag.match(/\br="(\d+)"/) || [])[1] ?? last + 1)))
  assert.equal(numbers.length, cells.length, 'the sheet has as many rows as the reader gave')
  assert.equal(new Set(numbers).size, numbers.length, 'no row number stands twice in the sheet')
  const rows = new Map()
  cells.forEach(([name = null, native = null, note = null], at) => {
    if (numbers[at] > 1 && (name !== null || native !== null || note !== null)) rows.set(numbers[at], { name, native, note })
  })
  return { head: cells[numbers.indexOf(1)], rows }
}

const birds = JSON.parse(fs.readFileSync(path.join(root, 'src/assets/data/master.json'), 'utf8'))
const { head, rows: SHEET_ROWS } = readSheet()

/** A text as it is written, with the code points of its letters outside ASCII: two names can look the same. */
const shown = text => {
  const odd = [...String(text)].filter(letter => letter.codePointAt(0) > 126).map(letter => `U+${letter.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`)
  return JSON.stringify(text) + (odd.length ? ` (${odd.join(' ')})` : '')
}
const held = value => value === undefined || value === '' ? null : value

/** The rows that do not carry the name of the bird at their position, each as a sentence that begins with its row. */
const misplaced = (rows, cards) => {
  const byId = new Map(cards.map(card => [card.id, card]))
  return [...rows].sort(([a], [b]) => a - b).flatMap(([row, { name }]) => {
    const bird = byId.get(row)
    if (name === null) return [`row ${row} has a note or a native name and no name`]
    if (!bird) return [`row ${row} is ${shown(String(name).trim())}, and no bird has the id ${row}`]
    return String(name).trim() === bird['Common name'] ? [] : [`row ${row} is ${shown(String(name).trim())}, and the bird with id ${row} is ${shown(bird['Common name'])}`]
  })
}

/** The birds whose `Note` or `Native name` in the card data is not what their row holds, each as a sentence that begins with its row. */
const notTheSheets = (rows, cards) => [...cards].sort((a, b) => a.id - b.id).flatMap(card => {
  const row = rows.get(card.id) ?? { native: null, note: null }
  return [['Note', row.note], ['Native name', row.native]].flatMap(([field, sheet]) => held(card[field]) === held(sheet) ? []
    : [`row ${card.id}, ${card['Common name']}: the card data's ${field} is ${held(card[field]) === null ? 'empty' : shown(card[field])} and the sheet's is ${held(sheet) === null ? 'empty' : shown(sheet)}`])
})

const rowsOf = faults => [...new Set(faults.map(fault => Number(fault.match(/^row (\d+)/)[1])))]

test('the notes sheet is read as three columns, and the card data as birds with an id', () => {
  assert.deepEqual(head.slice(0, 3), COLUMNS, `the first row of ${SHEET} names its columns`)
  assert.ok([...SHEET_ROWS.values()].some(row => row.note !== null), 'the sheet has a note')
  assert.ok([...SHEET_ROWS.values()].some(row => row.native !== null), 'the sheet has a native name')
  assert.ok(birds.length > 0 && birds.every(card => Number.isInteger(card.id) && typeof card['Common name'] === 'string'), 'every bird has an id and a name')
  assert.equal(new Set(birds.map(card => card.id)).size, birds.length, 'no id stands twice')
})

test('every row of the notes sheet carries the name of the bird with its id', () => {
  assert.deepEqual(misplaced(SHEET_ROWS, birds), [],
    `${WORKBOOK}, sheet ${SHEET}, is taken by position: put its rows in the order of the sorted birds, each named as the card list names it`)
})

test('every bird\'s appendix entry and native name are what its row of the notes sheet holds', () => {
  assert.deepEqual(notTheSheets(SHEET_ROWS, birds), [],
    'master.json is made from the notes sheet by scripts/transform/run.py json-transformer: run it after a change of the sheet')
})

test('the check finds a row that is moved, a note that is moved, a name that only looks the same, and a row no bird has', () => {
  const sorted = [...SHEET_ROWS.keys()].sort((a, b) => a - b)
  const copy = () => new Map([...SHEET_ROWS].map(([row, value]) => [row, { ...value }]))
  // A row with a note whose next row has none, and both hold a bird: moving one of them shows.
  const first = sorted.find(row => SHEET_ROWS.get(row).note !== null && SHEET_ROWS.has(row + 1) && SHEET_ROWS.get(row + 1).note === null)
  assert.ok(first, 'the sheet has a row with a note before a row without one')
  const plant = (label, change, namesAt, valuesAt) => {
    const rows = copy()
    change(rows)
    assert.deepEqual(rowsOf(misplaced(rows, birds)), namesAt, `${label}: the rows whose name is not their bird's`)
    assert.deepEqual(rowsOf(notTheSheets(rows, birds)), valuesAt, `${label}: the birds whose note is not their row's`)
  }

  plant('the sheet as it is', () => {}, [], [])
  plant('two rows swapped', rows => {
    const [a, b] = [rows.get(first), rows.get(first + 1)]
    rows.set(first, b).set(first + 1, a)
  }, [first, first + 1], [first, first + 1])
  // Five rows turned by one, as rows 298 to 302 stood: the last bird's row first, and each row with what it holds.
  const run = sorted.find(row => [0, 1, 2, 3, 4].every(n => SHEET_ROWS.has(row + n) && SHEET_ROWS.get(row + n).native === null)
    && [0, 1, 2, 3, 4].filter(n => SHEET_ROWS.get(row + n).note !== null).join() === '0')
  assert.ok(run, 'the sheet has five rows in a run, without a native name, of which only the first has a note')
  plant('five rows turned by one', rows => {
    const turned = [4, 0, 1, 2, 3].map(n => SHEET_ROWS.get(run + n))
    turned.forEach((value, n) => rows.set(run + n, { ...value }))
  }, [run, run + 1, run + 2, run + 3, run + 4], [run, run + 1])
  plant('a note moved to the next row, under names that stay', rows => {
    rows.get(first + 1).note = rows.get(first).note
    rows.get(first).note = null
  }, [], [first, first + 1])
  const nativeAt = sorted.find(row => SHEET_ROWS.get(row).native !== null && SHEET_ROWS.has(row + 1) && SHEET_ROWS.get(row + 1).native === null)
  assert.ok(nativeAt, 'the sheet has a row with a native name before a row without one')
  plant('a native name moved to the next row', rows => {
    rows.get(nativeAt + 1).native = rows.get(nativeAt).native
    rows.get(nativeAt).native = null
  }, [], [nativeAt, nativeAt + 1])
  // The Cyrillic letter that one of the five names was written with: it is drawn as the Latin one.
  const withO = sorted.find(row => String(SHEET_ROWS.get(row).name).includes('o'))
  plant('a name written with a Cyrillic letter in the place of a Latin one', rows => {
    rows.get(withO).name = String(rows.get(withO).name).replace('o', '\u043e')
  }, [withO], [])
  plant('a name with a space after it, which the notebook takes off', rows => {
    rows.get(first).name = `${rows.get(first).name} `
  }, [], [])
  const free = Math.max(...birds.map(card => card.id), ...sorted) + 1
  plant('a named row that no bird has', rows => {
    rows.set(free, { name: 'No Such Bird', native: null, note: null })
  }, [free], [])
  plant('a note in a row without a name', rows => {
    rows.get(first).name = null
  }, [first], [])
  plant('a note in the card data that the sheet does not have', rows => {
    rows.get(first).note = null
  }, [], [first])
})
