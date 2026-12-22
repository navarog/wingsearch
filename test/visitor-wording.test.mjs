// The Danish names of the birds that had none until December 2026.
//
//   npm run test:data
//
// Six Danish birds had no Danish name, and the site showed their English names. Visitors asked for a
// name for each with the site's form for a better translation. A bird's name on this site is a
// published list's name, so each of them is held here to the name its list gives it, letter for
// letter, and to what says where the name is from: its line of the translation memory and the credit
// on its entry of the language file.
//
// Four of the six have the name Wikidata gives the species, each on the item of the species' other
// scientific name, which the card's own item links.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { asTitle, run as runBuild } from '../scripts/i18n/build.mjs'
import { Memory } from '../scripts/i18n/memory.mjs'
import { textsOf, writtenBy, WRITTEN } from '../scripts/i18n/sheets.mjs'
import { places, readSite } from '../scripts/i18n/site.mjs'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const at = places(root)
const site = readSite(at)
const json = file => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'))
const fileOf = code => json(`src/assets/data/i18n/${code}.json`)
const memoryOf = code => Memory.load(path.join(at.memories, `${code}.jsonl`))

/**
 * The Danish birds that had no Danish name, as the site shows them since December 2026: the card,
 * its names in the card data, the Danish name, and where it is from. `item` is the Wikidata item that
 * has the name as the species' Danish "taxon common name", with the revision that was read, and
 * `under` the scientific name that item has for the species: the card's own item links it as another
 * name of the same species (a genus that moved, or an older name).
 */
const NAMES = [
  { card: 457, english: 'Giant Fish Owl', scientific: 'Ketupa blakistoni', name: 'Stor Fiskeugle',
    item: 'Q1137288', revision: '2563898813', under: 'Bubo blakistoni' },
  { card: 526, english: 'Great Spotted Kiwi', scientific: 'Apteryx maxima', name: 'Stor Kiwi',
    item: 'Q730091', revision: '2563822489', under: 'Apteryx haastii' },
  { card: 653, english: 'Neotropic Cormorant', scientific: 'Nannopterum brasilianum', name: 'Olivenskarv',
    item: 'Q849173', revision: '2551934935', under: 'Phalacrocorax brasilianus' },
  { card: 705, english: 'White-Throated Magpie-Jay', scientific: 'Cyanocorax formosus', name: 'Halsbåndstopskade',
    item: 'Q958459', revision: '2534003518', under: 'Calocitta formosa' },
]

test('each Danish bird that had no name has its list\'s name, letter for letter, and says where it is from', () => {
  const file = fileOf('da')
  const memory = memoryOf('da')
  const cards = [...json('src/assets/data/master.json'), ...json('src/assets/data/hummingbirds.json')]
  for (const one of NAMES) {
    const where = `card ${one.card}, ${one.english}`
    // Ids are positions in the card list: the card with this number is still this bird.
    const card = cards.find(found => found.id === one.card)
    assert.equal(card?.['Common name'], one.english, `${where}: the card data's name for this number`)
    assert.equal(card['Scientific name'], one.scientific, `${where}: the card data's scientific name`)

    const entry = file.birds[one.card]
    assert.equal(entry?.['English name'], one.english, `${where}: the entry's English name`)
    assert.equal(entry['Common name'], one.name, `${where}: the Danish name`)
    // Nothing else of the card moved: its power and its flavor text are a machine's, as they were.
    assert.deepEqual(entry.m, ['Power text', 'Flavor text'], `${where}: the texts a machine translated`)

    const line = memory.get('name', one.english)
    assert.ok(line, `${where}: no line of the memory has its name`)
    // The memory keeps the letters of its source, and the builder puts a capital on the first one.
    assert.equal(asTitle(line.t, 'da'), one.name, `${where}: the built name is the line's, with its first letter a capital`)
    assert.equal(line.t, one.name, `${where}: the line's own letters`)
    assert.equal(line.from, 'community', `${where}: who wrote the line`)
    assert.equal(line.read, undefined, `${where}: no person's reading is claimed for the line`)
    assert.equal(line.issue, undefined, `${where}: a list's name is no visitor's correction`)

    // Wikidata's name: the line says the item, the revision that was read, that it is the item's
    // common name, the card's scientific name and the other scientific name the item stands under.
    assert.equal(line.by, 'Wikidata', `${where}: the line's credit`)
    assert.equal(line.licence, 'CC0', `${where}: the line's licence`)
    assert.ok(line.source.startsWith(`Wikidata ${one.item}, revision ${one.revision}: common name; key ${one.scientific}; `), `${where}: the line's source is ${line.source}`)
    assert.ok(line.source.includes(one.under), `${where}: the source names the scientific name the item stands under (${one.under})`)
    assert.deepEqual(entry.c, { 'Common name': 'Wikidata' }, `${where}: the entry's credit`)
  }
})

test('the spreadsheet of the language says of each such name who gave it', () => {
  const danish = textsOf(site, memoryOf('da')).get('Birds')
  for (const one of NAMES) {
    const found = danish.find(text => text.id === one.card && text.text === 'Common name')
    assert.equal(found?.translation, one.name, `card ${one.card}`)
    assert.equal(writtenBy(found.line), WRITTEN.people, `card ${one.card}`)
    assert.equal(found.line.by, 'Wikidata', `card ${one.card}`)
  }
})

test('the committed Danish file is what its memory builds', () => {
  assert.deepEqual(runBuild({ at, codes: ['da'], check: true }).da.differs, [])
})
