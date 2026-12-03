// The comments and notes that state how big the general-rulings data is *today*: how many
// rows rulings.tsv has, how many of them are general, how many distinct ids those carry, and
// how many times they are attached to birds. Prose does not fail when the data moves, so these
// numbers kept going stale (one said 2564 attachments when there were 2032). Each sentence is
// matched by its wording: rewording one means updating its pattern here, which is the point.
//
// Only sentences meant to describe the current data are listed. Dated, past-tense figures
// ("took the fan-out to 52 rulings / 2032 attachments") are history and deliberately not pinned.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = path => readFileSync(join(root, path), 'utf8')
const json = path => JSON.parse(read(path))

// rulings.tsv: no header, five tab-separated columns, column 2 (card name) blank on a general row.
const rows = read('scripts/rulings/rulings.tsv').split('\n').filter(line => line !== '').map(line => line.split('\t'))
const general = rows.filter(row => row[2] === '')
const counted = {
  rows: rows.length,
  general: general.length,
  named: rows.length - general.length,
  generalIds: new Set(general.map(row => row[0])).size,
  // The rulings view's unit: a ruling is its id plus its text (two rows of 20201116a are one).
  distinctRulings: new Set(Object.values(json('src/assets/data/general.json')).map(row => `${row.id} ${row.text}`)).size,
  attachments: json('src/assets/data/master.json').reduce((sum, bird) => sum + bird.additionalRulings.length, 0),
}

// The notebook's code cells, joined, so a comment in one reads like any other source file.
const notebook = json('scripts/transform/json-transformer.ipynb').cells
  .filter(cell => cell.cell_type === 'code')
  .map(cell => [].concat(cell.source).join(''))
  .join('\n')

// Collapse line breaks and comment markers, so a sentence wrapped over two lines still matches.
const flatten = text => text.replace(/\n\s*(?:(?:#|\*|\/\/)(?=\s))?\s*/g, ' ')

// [file, text, pattern, the count each capture group must equal]
const notes = read('scripts/rulings/domain-knowledge.md')
const SENTENCES = [
  ['CLAUDE.md', read('CLAUDE.md'),
    /each of the (\d+) general rulings therefore repeats on many cards: grouping them back gives \*\*(\d+) distinct rulings out of (\d+) attachments\*\*/,
    ['general', 'distinctRulings', 'attachments']],
  ['scripts/rulings/domain-knowledge.md', notes,
    /`scripts\/rulings\/rulings\.tsv` \((\d+) rows/, ['rows']],
  ['scripts/rulings/domain-knowledge.md', notes,
    /\*\*(\d+) rows are general\*\* \(col 2 blank\) and \*\*(\d+) are named\*\*/, ['general', 'named']],
  ['scripts/rulings/domain-knowledge.md', notes,
    /Those (\d+) general rows carry only \*\*(\d+) distinct ids\*\*/, ['general', 'generalIds']],
  ['scripts/rulings/domain-knowledge.md', notes,
    /`general_map\.py` covers all (\d+) ids exactly/, ['generalIds']],
  ['scripts/rulings/corpus.py', read('scripts/rulings/corpus.py'),
    /(\d+) general rulings are attached to birds (\d+) times/, ['general', 'attachments']],
  ['src/app/store/card-data.ts', read('src/app/store/card-data.ts'),
    /the (\d+) of them are attached (\d+) times/, ['general', 'attachments']],
  ['scripts/transform/json-transformer.ipynb', notebook,
    /The (\d+) general rulings are attached to birds (\d+) times/, ['general', 'attachments']],
]

test('the counted totals are what the app ships', () => {
  // general.json is the general rows of rulings.tsv, one entry per row.
  assert.equal(Object.keys(json('src/assets/data/general.json')).length, counted.general)
})

for (const [file, text, pattern, names] of SENTENCES) {
  test(`${file} states ${names.map(name => `${name} = ${counted[name]}`).join(', ')}`, () => {
    const match = flatten(text).match(pattern)
    assert.ok(match, `${file} no longer has a sentence matching ${pattern}; if it was reworded, update the pattern here`)
    names.forEach((name, i) => {
      assert.equal(Number(match[i + 1]), counted[name],
        `${file} says ${match[i + 1]} for ${name} in "${match[0]}", the data has ${counted[name]}`)
    })
  })
}
