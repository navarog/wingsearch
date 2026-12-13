// The lines of a retired sentence, and the tool that takes them out of a memory
// (scripts/count/retired-lines.mjs).
//
// A sentence about the count that the site shows no more is in no translation memory
// (test/count.test.mjs), and neither is a row that the bird display's script took out of the
// sheets (test/bird-display.test.mjs), and neither is a sentence that the daily puzzle shows no
// more (test/daily-words.test.mjs). The importer takes the line of a row that left the workbooks out of a
// memory, and only that: a line that was not made from a workbook is not the importer's to change.
// So a memory that a translation run made elsewhere, against an English that still had the
// sentence, brings a machine's line of it, and the tool here is what takes it out.
//
// Held here: no memory of the repository holds such a line; on a memory made for the test the tool
// names the line with `check` and writes nothing, takes out that line and no other, leaves a line
// of another kind with the same English, writes a memory that holds none not at all, and stops at
// a language that has no memory.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Memory, keyOf } from '../scripts/i18n/memory.mjs'
import { goneFromTheDisplay, retired, retiredOfTheCount, retiredOfThePuzzle, run } from '../scripts/count/retired-lines.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const tool = 'scripts/count/retired-lines.mjs'
const SENTENCES = retired()

test('the retired sentences are the ones scripts/count/strings.json lists, the rows the bird display\'s script took out and the ones scripts/daily/retired.json lists, and there are some of each', () => {
  const listed = JSON.parse(readFileSync(join(root, 'scripts/count/strings.json'), 'utf8')).retired.strings
  assert.deepEqual(retiredOfTheCount(), Object.keys(listed))
  assert.ok(retiredOfTheCount().length > 0)
  // The display's script names its rows in one list, which test/bird-display.test.mjs holds to the
  // title that spoke of a hidden pack. This test reads the list in its own way.
  const script = readFileSync(join(root, 'scripts/bird-display/strings.py'), 'utf8')
  const gone = goneFromTheDisplay()
  assert.ok(gone.length > 0, 'scripts/bird-display/strings.py takes no row out')
  for (const row of gone) assert.ok(script.includes(`GONE = [`) && script.includes(row), `the script does not name ${JSON.stringify(row)}`)
  assert.ok(gone.some(row => /hidden asset pack/.test(row)), 'the title that spoke of a hidden pack is not among them')
  // The puzzle's list names each sentence with why it was retired, and test/daily-words.test.mjs
  // holds the memories to having no line of one.
  const ofThePuzzle = JSON.parse(readFileSync(join(root, 'scripts/daily/retired.json'), 'utf8')).strings
  assert.deepEqual(retiredOfThePuzzle(), Object.keys(ofThePuzzle))
  assert.ok(retiredOfThePuzzle().length > 0, 'scripts/daily/retired.json lists no sentence')
  // Each sentence once, in the order of the three lists.
  assert.deepEqual(SENTENCES, [...new Set([...Object.keys(listed), ...gone, ...Object.keys(ofThePuzzle)])])
})

test('the sentences the daily puzzle shows no more are read from its list, and a tree without the list has none', () => {
  const folder = mkdtempSync(join(tmpdir(), 'retired-lines-'))
  try {
    const scripts = join(folder, 'scripts/daily')
    mkdirSync(scripts, { recursive: true })
    // No list, no sentence: a tree from before the puzzle retired one.
    assert.deepEqual(retiredOfThePuzzle(folder), [])
    writeFileSync(join(scripts, 'retired.json'), JSON.stringify({ about: 'made up', strings: { 'One sentence.': 'why', 'Another\'s sentence.': 'why' } }))
    assert.deepEqual(retiredOfThePuzzle(folder), ['One sentence.', 'Another\'s sentence.'])
    writeFileSync(join(scripts, 'retired.json'), JSON.stringify({ about: 'made up' }))
    assert.throws(() => retiredOfThePuzzle(folder), /no `strings`/)
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})

test('the rows the bird display\'s script took out are read as the script writes them', () => {
  const folder = mkdtempSync(join(tmpdir(), 'retired-lines-'))
  try {
    const scripts = join(folder, 'scripts/bird-display')
    mkdirSync(scripts, { recursive: true })
    // No script, no row: a tree from before the display's change.
    assert.deepEqual(goneFromTheDisplay(folder), [])
    writeFileSync(join(scripts, 'strings.py'), 'SHOWN = ["A line"]\nGONE = [\'One row\', "Another\\\'s row"]\n')
    assert.deepEqual(goneFromTheDisplay(folder), ['One row', 'Another\'s row'])
    writeFileSync(join(scripts, 'strings.py'), 'SHOWN = ["A line"]\n')
    assert.throws(() => goneFromTheDisplay(folder), /no list `GONE = \[\.\.\.\]`/)
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})

test('no memory of the repository holds a line of a retired sentence', () => {
  const memories = readdirSync(join(root, 'i18n/tm')).filter(name => /^[A-Za-z0-9-]+\.jsonl$/.test(name))
  assert.ok(memories.length > 0)
  const found = run({ check: true })
  assert.deepEqual(Object.keys(found).sort(), memories.map(name => name.replace(/\.jsonl$/, '')).sort(), 'every memory is looked at')
  for (const [code, lines] of Object.entries(found))
    assert.deepEqual(lines, [], `i18n/tm/${code}.jsonl: run node ${tool} ${code}`)
  const done = spawnSync(process.execPath, [tool, '--check'], { cwd: root, encoding: 'utf8' })
  assert.equal(done.status, 0, done.stdout + done.stderr)
  assert.match(done.stdout, /no memory holds a line of a retired sentence/)
})

/** A memory of a language that is made up, in a folder of the test's own, with `more` lines beside two that stay. */
const memoryWith = (folder, more) => {
  const memory = new Memory({ site: 'wingsearch', language: 'zz', file: 'src/assets/data/i18n/zz.json', english: 'made up for the test' })
  const lines = [
    { kind: 'ui', en: 'Close', t: 'Zzz', from: 'machine' },
    // The same English under another kind is no line of the interface, and stays.
    { kind: 'bird.flavor', en: SENTENCES[0], t: 'Zzz zzz', from: 'machine' },
    ...more,
  ]
  for (const line of lines) memory.lines.set(keyOf(line), line)
  const file = join(folder, 'zz.jsonl')
  writeFileSync(file, memory.text())
  return file
}

test('on a memory that holds such lines the tool names each with `check` and writes nothing, and without it takes out those lines and no other', () => {
  const folder = mkdtempSync(join(tmpdir(), 'retired-lines-'))
  try {
    const clean = readFileSync(memoryWith(folder, []), 'utf8')
    const brought = [
      { kind: 'ui', en: SENTENCES[0], t: 'Zzz zzz zzz', from: 'machine' },
      // Whoever wrote it: a translation of a sentence the site no longer says is in no memory.
      { kind: 'ui', en: SENTENCES[SENTENCES.length - 1], t: 'Zz', from: SENTENCES.length > 1 ? 'community' : 'machine' },
      // A sentence of each list: the bird display's and the daily puzzle's too.
      { kind: 'ui', en: goneFromTheDisplay()[0], t: 'Zzzz', from: 'machine' },
      { kind: 'ui', en: retiredOfThePuzzle()[0], t: 'Zzzzz', from: 'machine' },
    ].filter((line, at, all) => all.findIndex(other => other.en === line.en) === at)
    const file = memoryWith(folder, brought)
    const before = readFileSync(file, 'utf8')
    assert.notEqual(before, clean)

    const checked = run({ memories: folder, check: true })
    assert.deepEqual(checked.zz.map(line => line.en).sort(), brought.map(line => line.en).sort())
    assert.equal(readFileSync(file, 'utf8'), before, '`check` wrote the memory')

    const taken = run({ memories: folder, codes: ['zz'] })
    assert.deepEqual(taken.zz.map(line => line.en).sort(), brought.map(line => line.en).sort())
    assert.equal(readFileSync(file, 'utf8'), clean, 'the memory is not the memory without those lines, byte for byte')

    // A second run finds nothing, and does not write the file.
    const written = statSync(file).mtimeMs
    assert.deepEqual(run({ memories: folder }), { zz: [] })
    assert.equal(statSync(file).mtimeMs, written, 'a memory that holds no such line was written')
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})

test('the tool stops at a language that has no memory', () => {
  const folder = mkdtempSync(join(tmpdir(), 'retired-lines-'))
  try {
    memoryWith(folder, [])
    assert.throws(() => run({ memories: folder, codes: ['yy'] }), /yy: no memory/)
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})
