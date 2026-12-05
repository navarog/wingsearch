// The chips under the search box (src/app/store/sentence-search.ts) take their words from the
// `Other` sheet of the translation workbooks, and what a translator writes for one of those rows is
// also what the search box understands in that language. Thirteen of the rows are not the chips'
// alone: the daily puzzle reads the same words (`fish`, `no nest`, `Base game`), and its rows came
// into the sheet first. A row stands in the sheet once, so each of the thirteen is one translation
// for both places.
//
// Two sides each added those words, and a sheet that got them from both would hold them twice. The
// site reads the sheet into a table by the row's English text, so of two rows with the same text one
// translation is shown and the other is lost without a word, and a translator cannot know which. So:
//
// - no key stands twice in the `Other` sheet of any workbook, or in a language file made from one;
// - each of the thirteen shared rows, and each row of the chips' own, is there.
//
// The workbooks are read here as the files they are (a zip of XML), because the language files are
// JSON, and a JSON object read by a program has already lost a key that stood twice.
// Run with `npm run test:data`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { inflateRawSync } from 'node:zlib'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const WORKBOOKS = fs.readdirSync(path.join(root, 'i18n')).filter(file => file.endsWith('.xlsx')).sort()
const LANGUAGE_FILES = fs.readdirSync(path.join(root, 'src/assets/data/i18n')).filter(file => file.endsWith('.json')).sort()

// The rows the chips share with the daily puzzle: six foods, a bird without a nest, a bird without a
// power and the five sets.
const SHARED = ['invertebrate', 'seed', 'fish', 'fruit', 'rodent', 'nectar', 'no nest', 'no power',
  'Base game', 'European expansion', 'Oceania expansion', 'Asia', 'Americas expansion']
// The rows that are the chips' alone, in the order they stand in the sheet.
const OWN = ['Filter understood', 'Remove', 'Searched for', 'Searched for any of', 'Not used', 'Forest', 'Grassland', 'Wetland',
  'eats', 'no', 'not', 'only', 'wild food', 'platform nest', 'cavity nest', 'bowl nest', 'ground nest', 'star nest',
  'brown power', 'pink power', 'white power', 'teal power', 'yellow power', 'predator', 'flocking', 'hummingbirds',
  'beak facing left', 'beak facing right', 'points', 'eggs', 'food cost']

// ---- a workbook as the file it is ----

/** The files inside a zip, by name. Read from its directory at the end, as a zip is meant to be read. */
const unzip = bytes => {
  let end = bytes.length - 22
  while (end >= 0 && bytes.readUInt32LE(end) !== 0x06054b50) end--
  assert.ok(end >= 0, 'the file has no zip directory')
  const files = new Map()
  let at = bytes.readUInt32LE(end + 16)
  for (let left = bytes.readUInt16LE(end + 10); left > 0; left--) {
    assert.equal(bytes.readUInt32LE(at), 0x02014b50, 'an entry of the zip directory')
    const method = bytes.readUInt16LE(at + 10)
    const name = bytes.toString('utf8', at + 46, at + 46 + bytes.readUInt16LE(at + 28))
    const local = bytes.readUInt32LE(at + 42)
    const start = local + 30 + bytes.readUInt16LE(local + 26) + bytes.readUInt16LE(local + 28)
    const data = bytes.subarray(start, start + bytes.readUInt32LE(at + 20))
    assert.ok(method === 0 || method === 8, `${name} is stored in a way this test does not read (${method})`)
    files.set(name, method === 0 ? Buffer.from(data) : inflateRawSync(data))
    at += 46 + bytes.readUInt16LE(at + 28) + bytes.readUInt16LE(at + 30) + bytes.readUInt16LE(at + 32)
  }
  return files
}

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'' }
const plain = text => text.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_, entity) =>
  entity[0] !== '#' ? NAMED[entity] : String.fromCodePoint(entity[1] === 'x' ? parseInt(entity.slice(2), 16) : Number(entity.slice(1))))
/** The text of a string of a workbook: its runs, without the reading aids a Japanese sheet can carry. */
const textOf = xml => [...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g)]
  .map(([, text]) => plain(text || '')).join('')
const attributes = tag => Object.fromEntries([...tag.matchAll(/([\w:]+)="([^"]*)"/g)].map(([, name, value]) => [name, plain(value)]))

/** The name of the file that holds a sheet. */
const sheetFile = (files, sheet) => {
  const sheets = [...files.get('xl/workbook.xml').toString('utf8').matchAll(/<sheet\b[^>]*>/g)].map(([tag]) => attributes(tag))
  const found = sheets.find(({ name }) => name === sheet)
  assert.ok(found, `the workbook has no sheet named ${sheet}`)
  const rels = [...files.get('xl/_rels/workbook.xml.rels').toString('utf8').matchAll(/<Relationship\b[^>]*>/g)].map(([tag]) => attributes(tag))
  const target = rels.find(({ Id }) => Id === found['r:id']).Target
  return target.startsWith('/') ? target.slice(1) : `xl/${target}`
}

/** The rows of a sheet, each as its cells by column letter. */
const rowsOf = (files, sheet) => {
  const strings = files.has('xl/sharedStrings.xml')
    ? [...files.get('xl/sharedStrings.xml').toString('utf8').matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map(([, item]) => textOf(item || ''))
    : []
  const xml = files.get(sheetFile(files, sheet)).toString('utf8')
  return [...xml.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)].map(([, row]) => {
    const cells = {}
    for (const [, tag, inside = ''] of (row || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const { r, t } = attributes(tag)
      assert.ok(r, 'a cell says where it stands')
      const value = (inside.match(/<v\b[^>]*>([\s\S]*?)<\/v>/) || [])[1]
      cells[r.replace(/\d+$/, '')] = t === 'inlineStr' ? textOf(inside) : value === undefined ? '' : t === 's' ? strings[Number(value)] : plain(value)
    }
    return cells
  })
}

/** A key as the site looks it up: the translation is found by this text (TranslatePipe). */
const asLookedUp = key => key.replace(/[\u00A0\u1680\u180e\u2000-\u200a\u200b\u202f\u205f\u3000]/g, ' ').trim()

/** The keys of the `Other` sheet of a workbook, in the sheet's order: its column `English name`. */
const keysOfSheet = files => {
  const [head, ...rows] = rowsOf(files, 'Other')
  const column = Object.keys(head).find(letter => head[letter].trim() === 'English name')
  assert.ok(column, 'the Other sheet has a column named English name')
  return rows.map(row => asLookedUp(row[column] || '')).filter(Boolean)
}

/** The keys of `other` in a language file, read from its text: a program's reading has each key once. */
const keysOfFile = text => {
  const from = text.indexOf('\n  "other": {\n')
  assert.ok(from >= 0, 'the file has a part named other')
  const part = text.slice(from, text.indexOf('\n  }', from + 1))
  const keys = [...part.matchAll(/^ {4}("(?:[^"\\]|\\.)*"): /gm)].map(([, key]) => asLookedUp(JSON.parse(key)))
  // The scan has found every key there is, or it would prove nothing.
  const read = Object.keys(JSON.parse(text).other).map(asLookedUp)
  assert.deepEqual([...new Set(keys)].sort(), [...new Set(read)].sort(), 'the keys read from the text are the keys of the file')
  return keys
}

const twice = keys => [...new Set(keys.filter((key, at) => keys.indexOf(key) !== at))]
const lacking = keys => [...SHARED, ...OWN].filter(key => !keys.includes(key))

const SHEETS = WORKBOOKS.map(file => [`i18n/${file}`, keysOfSheet(unzip(fs.readFileSync(path.join(root, 'i18n', file))))])
const FILES = LANGUAGE_FILES.map(file =>
  [`src/assets/data/i18n/${file}`, keysOfFile(fs.readFileSync(path.join(root, 'src/assets/data/i18n', file), 'utf8'))])

test('the lists of this test name each row once, and the sheets are there to read', () => {
  assert.equal(SHARED.length, 13)
  assert.deepEqual(twice([...SHARED, ...OWN]), [])
  assert.ok(WORKBOOKS.includes('template.xlsx'), 'the template is one of the workbooks')
  assert.equal(WORKBOOKS.length, LANGUAGE_FILES.length + 1, 'a workbook for each language file, and the template')
  for (const [file, keys] of [...SHEETS, ...FILES]) assert.ok(keys.length >= SHARED.length + OWN.length, `${file} was read: ${keys.length} rows`)
})

test('no key stands twice in the Other sheet of a workbook', () => {
  const doubled = SHEETS.filter(([, keys]) => twice(keys).length).map(([file, keys]) => `${file}: ${twice(keys).join(', ')}`)
  assert.deepEqual(doubled, [],
    'a row of the Other sheet stands twice; the site keeps one translation of the two. Take out the second row in each workbook named here, '
    + 'run scripts/transform/sync-i18n-sheets.py and make the language files again (scripts/transform/run.py language-to-json)')
})

test('no key stands twice in the other part of a language file', () => {
  const doubled = FILES.filter(([, keys]) => twice(keys).length).map(([file, keys]) => `${file}: ${twice(keys).join(', ')}`)
  assert.deepEqual(doubled, [], 'the language files are made from the workbooks: correct the workbook and make the file again')
})

test('the thirteen rows the chips share with the daily puzzle, and the chips\' own, are in every workbook and every language file', () => {
  const short = [...SHEETS, ...FILES].filter(([, keys]) => lacking(keys).length).map(([file, keys]) => `${file}: ${lacking(keys).join(', ')}`)
  assert.deepEqual(short, [],
    'a chip under the search box has no row to be translated in; add the row to the Other sheet of i18n/template.xlsx, '
    + 'run scripts/transform/sync-i18n-sheets.py, then scripts/transform/run.py language-to-json')
})

// The check has to see a doubled row where there is one. This reads the template with one of the
// shared rows standing a second time at the end of the sheet, as a merge of two sides that each
// added it would leave it, and with the same row in a language file's text.
test('a row that stands twice is seen, in a workbook and in a language file', () => {
  const files = unzip(fs.readFileSync(path.join(root, 'i18n/template.xlsx')))
  const name = sheetFile(files, 'Other')
  const xml = files.get(name).toString('utf8')
  const rows = rowsOf(files, 'Other')
  const at = rows.findIndex(row => Object.values(row).includes('fish'))
  const row = [...xml.matchAll(/<row\b[^>]*?(?:\/>|>[\s\S]*?<\/row>)/g)][at][0]
  files.set(name, Buffer.from(xml.replace('</sheetData>', `${row}</sheetData>`)))
  assert.deepEqual(twice(keysOfSheet(files)), ['fish'])

  const text = fs.readFileSync(path.join(root, 'src/assets/data/i18n/de.json'), 'utf8')
  const end = text.indexOf('\n  }', text.indexOf('\n  "other": {\n') + 1)
  const again = `${text.slice(0, end)},\n    "fish": {\n      "Translated": null\n    }${text.slice(end)}`
  assert.equal(Object.keys(JSON.parse(again).other).length, Object.keys(JSON.parse(text).other).length, 'a program reads the key once')
  assert.deepEqual(twice(keysOfFile(again)), ['fish'])
})
