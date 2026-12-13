#!/usr/bin/env node
// The lines of a retired sentence, taken out of the translation memories.
//
// A sentence about the count that the site shows no more leaves the translators' sheets
// (strings.json, `retired`): add-strings.py takes its row out of every workbook, and the importer
// then takes the row's line out of the language's memory. The importer changes no line that was
// not made from a workbook. So a memory that a translation run made elsewhere, against an English
// that still had the sentence, brings a machine's line of it. No file is built from such a line,
// and test/count.test.mjs fails on it all the same: a translation of a retired sentence says what
// the site no longer does, and is in no memory.
//
// The same holds for a row that the bird display's script took out of the sheets
// (scripts/bird-display/strings.py, `GONE`): test/bird-display.test.mjs fails on a memory that
// holds a line of it. Those rows are retired sentences here as well.
//
// And for a sentence that the daily puzzle shows no more (scripts/daily/retired.json):
// test/daily-words.test.mjs fails on a memory that holds a line of it.
//
//     node scripts/count/retired-lines.mjs            every memory: takes those lines out, and names each
//     node scripts/count/retired-lines.mjs de uk      these two
//     node scripts/count/retired-lines.mjs --check    writes nothing; fails where a memory holds such a line
//
// It takes out the lines of the interface (`ui`) whose English is a retired sentence, whoever wrote
// them, and no other line; a memory that holds none is not written. Run it when memories were
// brought in from elsewhere, before or after `npm run i18n`: the importer leaves such a line alone
// and the builder builds nothing from it. It needs Node and nothing else, makes no request and calls
// no model.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Memory, keyOf } from '../i18n/memory.mjs'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')

/** The retired sentences about the count (strings.json). */
export const retiredOfTheCount = (at = root) =>
  Object.keys(JSON.parse(fs.readFileSync(path.join(at, 'scripts/count/strings.json'), 'utf8')).retired.strings)

/**
 * The rows the bird display's script took out of the sheets: the texts of its `GONE = [...]`,
 * each written there in single or in double quotes. A script without the list has none.
 */
export const goneFromTheDisplay = (at = root) => {
  const file = path.join(at, 'scripts/bird-display/strings.py')
  if (!fs.existsSync(file)) return []
  const list = /^GONE = \[([^\]]*)\]/m.exec(fs.readFileSync(file, 'utf8'))
  if (!list) throw new Error('scripts/bird-display/strings.py: no list `GONE = [...]` of the rows it takes out')
  return [...list[1].matchAll(/'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"/g)].map(text => (text[1] ?? text[2]).replace(/\\(.)/g, '$1'))
}

/**
 * The sentences the daily puzzle shows no more (scripts/daily/retired.json, `strings`). A tree
 * without the list has none.
 */
export const retiredOfThePuzzle = (at = root) => {
  const file = path.join(at, 'scripts/daily/retired.json')
  if (!fs.existsSync(file)) return []
  const { strings } = JSON.parse(fs.readFileSync(file, 'utf8'))
  if (!strings || typeof strings !== 'object' || Array.isArray(strings)) throw new Error('scripts/daily/retired.json: no `strings`, the sentences with why each was retired')
  return Object.keys(strings)
}

/** Every retired sentence, each once: the count's, then the bird display's, then the daily puzzle's. */
export const retired = (at = root) => [...new Set([...retiredOfTheCount(at), ...goneFromTheDisplay(at), ...retiredOfThePuzzle(at)])]

/** The languages that have a memory in `memories`: `<code>.jsonl`, and not a list beside it. */
const codesIn = memories => fs.readdirSync(memories).map(name => /^([A-Za-z0-9-]+)\.jsonl$/.exec(name)?.[1]).filter(Boolean).sort()

/**
 * Takes the lines of the retired sentences out of the memories of `codes` (every memory where none
 * is named), or with `check` writes nothing. Returns, by language, the lines it found.
 */
export const run = ({ at = root, memories = path.join(at, 'i18n/tm'), codes = [], check = false, sentences = retired(at) } = {}) => {
  const found = {}
  for (const code of codes.length ? codes : codesIn(memories)) {
    const file = path.join(memories, `${code}.jsonl`)
    if (!fs.existsSync(file)) throw new Error(`${code}: no memory (${path.relative(at, file)})`)
    const memory = Memory.load(file)
    const lines = [...memory.lines.values()].filter(line => line.kind === 'ui' && sentences.includes(line.en))
    found[code] = lines.map(line => ({ en: line.en, from: line.from }))
    if (!lines.length || check) continue
    for (const line of lines) memory.lines.delete(keyOf(line))
    fs.writeFileSync(file, memory.text())
  }
  return found
}

const main = argv => {
  const check = argv.includes('--check')
  const found = run({ codes: argv.filter(word => !word.startsWith('--')), check })
  let held = 0
  for (const [code, lines] of Object.entries(found)) {
    for (const line of lines) {
      held++
      console[check ? 'error' : 'log'](`i18n/tm/${code}.jsonl: ${check ? 'holds' : 'taken out'} a line by ${line.from} of the retired sentence ${JSON.stringify(line.en)}`)
    }
  }
  if (!held) console.log(`no memory holds a line of a retired sentence (${Object.keys(found).length} memories)`)
  process.exit(check && held ? 1 : 0)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2))
