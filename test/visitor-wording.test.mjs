// A visitor's own wording of a card's text, and the six Danish names that came in December 2026.
//
//   npm run test:data
//
// A visitor can send a better wording of a text with the site's form, and a wording that is the
// visitor's own, taken from no printed edition and no published list, is a line of the language's
// translation memory with the number of its issue (`issue`). The builder of the language files marks
// such a text on its card's entry, in the short form the files have for who wrote a text:
//
//     "v": {"Common name": 343}      the entry's fields that are a visitor's own wording, each with
//                                    the number of the issue it was sent with
//
// and the note on the card's page says so, with the number. A visitor's wording is shown only once it
// was read for sense and for anything that should not stand on a public page, so this test holds a
// list of its own of the wordings that are shown (SHOWN): a mark or a line that is not on the list
// fails here, in any language, and so does a listed wording without its mark or its line.
//
// Six Danish birds had no Danish name until December 2026, and the site showed their English names.
// Four have the name Wikidata gives the species, each on the item of the species' other scientific
// name, which the card's own item links; two have a visitor's own wording, because no source that may
// give a name had one. This test holds the six to their names, letter for letter, and each to what
// says where it is from: its line of the memory and the mark on its entry.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { asTitle, build, dump, run as runBuild } from '../scripts/i18n/build.mjs'
import { Memory } from '../scripts/i18n/memory.mjs'
import { textsOf, writtenBy, WRITTEN } from '../scripts/i18n/sheets.mjs'
import { BIRD_FIELDS, BONUS_FIELDS, memoryCodes, places, readSite } from '../scripts/i18n/site.mjs'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const at = places(root)
const site = readSite(at)
const json = file => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'))
const codes = memoryCodes(at)
const fileOf = code => json(`src/assets/data/i18n/${code}.json`)
const memoryOf = code => Memory.load(path.join(at.memories, `${code}.jsonl`))

/**
 * The visitor's own wordings that the site shows: the language, the card, the text and the issue the
 * wording was sent with. A wording comes onto this list only once it was read for sense and for
 * anything that should not stand on a public page; one that was refused stays off it, and its text
 * stays what it was.
 */
const SHOWN = [
  { language: 'da', card: 698, field: 'Common name', issue: 343 },
  { language: 'da', card: 530, field: 'Common name', issue: 347 },
]

/** The words of the note's row for such a text; `{issue}` is the issue's number. */
const ROW = 'a visitor\'s own wording (issue #{issue}), not from a published list'
/** What a line of the memory names such a visitor as: nobody's name, because the site knows none. */
const A_VISITOR = 'a visitor'

/**
 * The six Danish birds that had no Danish name, as the site shows them since December 2026: the card,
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
  { card: 530, english: 'New Zealand Fairy Tern', scientific: 'Sternula nereis davisae', name: 'Newzealandsk Terne', issue: 347 },
  { card: 653, english: 'Neotropic Cormorant', scientific: 'Nannopterum brasilianum', name: 'Olivenskarv',
    item: 'Q849173', revision: '2551934935', under: 'Phalacrocorax brasilianus' },
  { card: 698, english: 'Vampire Ground-Finch', scientific: 'Geospiza septentrionalis', name: 'Vampyrjordfinke', issue: 343 },
  { card: 705, english: 'White-Throated Magpie-Jay', scientific: 'Cyanocorax formosus', name: 'Halsbåndstopskade',
    item: 'Q958459', revision: '2534003518', under: 'Calocitta formosa' },
]

/** The kinds of line that are a text of a card, each with the part of a language file and the field it is built into. */
const CARD_KINDS = new Map([...BIRD_FIELDS.map(([field, kind]) => [kind, ['birds', field]]), ...BONUS_FIELDS.map(([field, kind]) => [kind, ['bonuses', field]])])
const idByName = { birds: new Map([...site.birds].map(([id, card]) => [card['Common name'], id])),
  bonuses: new Map([...site.bonuses].map(([id, card]) => [card['Bonus card'], id])) }

/** Every visitor's mark of a language file: the language, the card, the field and the issue's number. */
const marksOf = (code, file) => ['birds', 'bonuses'].flatMap(part => Object.entries(file[part]).flatMap(([id, entry]) =>
  Object.entries(entry.v ?? {}).map(([field, issue]) => ({ language: code, card: Number(id), field, issue }))))

/**
 * Every line of a memory that has an issue, as the mark it has to be built into; a line that no
 * card's entry can carry a mark for (a word of the interface, a flag, a goal) is told as it is.
 */
const linesOf = (code, memory) => memory.sorted().filter(line => line.issue !== undefined).map(line => {
  const [part, field] = CARD_KINDS.get(line.kind) ?? []
  const card = part ? idByName[part].get(line.ctx ?? line.en) : undefined
  return card === undefined ? { language: code, line: `${line.kind} ${JSON.stringify(line.en)}`, issue: line.issue }
    : { language: code, card: Number(card), field, issue: line.issue }
})

const inOrder = list => [...list].sort((a, b) => JSON.stringify([a.language, a.card, a.field]).localeCompare(JSON.stringify([b.language, b.card, b.field])))

// =============================================================================================
// the six Danish names
// =============================================================================================

test('each of the six Danish birds that had no name has its name, letter for letter, and says where it is from', () => {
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

    if (one.issue === undefined) {
      // Wikidata's name: the line says the item, the revision that was read, that it is the item's
      // common name, the card's scientific name and the other scientific name the item stands under.
      assert.equal(line.by, 'Wikidata', `${where}: the line's credit`)
      assert.equal(line.licence, 'CC0', `${where}: the line's licence`)
      assert.equal(line.issue, undefined, `${where}: a list's name has no issue`)
      assert.ok(line.source.startsWith(`Wikidata ${one.item}, revision ${one.revision}: common name; key ${one.scientific}; `), `${where}: the line's source is ${line.source}`)
      assert.ok(line.source.includes(one.under), `${where}: the source names the scientific name the item stands under (${one.under})`)
      assert.deepEqual(entry.c, { 'Common name': 'Wikidata' }, `${where}: the entry's credit`)
      assert.equal(entry.v, undefined, `${where}: no visitor's mark`)
    } else {
      // A visitor's own wording: the line names nobody, has the issue's number and no licence, and
      // the entry has the visitor's mark in the place of a credit.
      assert.equal(line.by, A_VISITOR, `${where}: the line names nobody`)
      assert.equal(line.issue, one.issue, `${where}: the line's issue`)
      assert.equal(line.licence, undefined, `${where}: a visitor's wording has no licence`)
      assert.match(line.source, new RegExp(`issue ${one.issue}\\b`), `${where}: the line's source names its issue`)
      assert.deepEqual(entry.v, { 'Common name': one.issue }, `${where}: the entry's mark`)
      assert.equal(entry.c, undefined, `${where}: a visitor's wording is nobody's credit`)
      assert.ok(SHOWN.some(shown => shown.language === 'da' && shown.card === one.card && shown.issue === one.issue), `${where}: the wording is on the list of the shown ones`)
    }
  }
  // And no Danish bird is left without a name.
  assert.deepEqual(Object.entries(file.birds).filter(([, entry]) => entry['Common name'] === null).map(([id]) => Number(id)), [])
})

// =============================================================================================
// the list of the wordings that are shown
// =============================================================================================

test('a visitor\'s wording stands only where it is listed here, with its mark and its line, in every language', () => {
  assert.ok(codes.includes('da') && codes.length > 20, 'every language with a memory is read')
  const marks = [], lines = []
  for (const code of codes) {
    const file = fileOf(code)
    marks.push(...marksOf(code, file))
    lines.push(...linesOf(code, memoryOf(code)))
    for (const part of ['birds', 'bonuses']) for (const [id, entry] of Object.entries(file[part])) for (const [field, issue] of Object.entries(entry.v ?? {})) {
      const where = `${code}, card ${id}, ${field}`
      assert.ok(Number.isInteger(issue) && issue > 0, `${where}: the mark holds the issue's number, and holds ${JSON.stringify(issue)}`)
      assert.ok(typeof entry[field] === 'string' && entry[field].trim() !== '', `${where}: a mark on a field without a text`)
      // One text has one writer: a visitor's wording is no machine's, no list's and no other card's.
      assert.ok(!(entry.m ?? []).includes(field) && !(field in (entry.c ?? {})) && !(entry.o ?? []).includes(field), `${where}: the field is marked a second way`)
    }
  }
  // No mark without its line and no line without its mark: the two are the same list, and it is the list of this test.
  assert.deepEqual(inOrder(marks), inOrder(SHOWN), 'the visitor\'s marks of the language files are the wordings listed here')
  assert.deepEqual(inOrder(lines), inOrder(SHOWN), 'the lines of the memories that have an issue are the wordings listed here')
  // A line with an issue names nobody and claims no person's reading.
  for (const code of codes) for (const line of memoryOf(code).sorted().filter(one => one.issue !== undefined)) {
    assert.equal(line.from, 'community', `${code}, ${line.en}: a line with an issue is a line by people`)
    assert.equal(line.by, A_VISITOR, `${code}, ${line.en}: who a visitor's line names`)
    assert.equal(line.read, undefined, `${code}, ${line.en}: no person's reading`)
  }
})

// =============================================================================================
// the builder, on a language that is made up
// =============================================================================================

const made = lines => {
  const memory = new Memory({ site: 'wingsearch', language: 'zz' })
  for (const line of lines) memory.lines.set(`${line.kind}\u0000${line.en}\u0000${line.ctx ?? ''}`, line)
  // What is built is built from the memory as its file holds it.
  return Memory.parse(memory.text())
}
const [first, second, third] = [...site.birds.values()].filter(card => String(card['Flavor text'] ?? '').trim() !== '').map(card => card['Common name'])
const bird = name => [...site.birds.values()].find(card => card['Common name'] === name)
const bonus = [...site.bonuses.values()].find(card => card.Condition)
const visitor = issue => ({ from: 'community', by: A_VISITOR, source: `issue ${issue}: a visitor's own wording`, issue })

test('the builder marks a line that has an issue as a visitor\'s wording, with the issue\'s number and nobody\'s name', () => {
  const memory = made([
    { kind: 'name', en: first, t: 'navn fra en besøgende', ...visitor(7) },
    { kind: 'flavor', en: bird(first)['Flavor text'], t: 'En maskines tekst', from: 'machine', by: 'a model' },
    { kind: 'name', en: second, t: 'navn fra en liste', from: 'community', by: 'Wikidata', licence: 'CC0' },
    { kind: 'flavor', en: bird(third)['Flavor text'], t: 'Af spillere', from: 'community', by: 'Fuglevenner' },
    { kind: 'bonus.condition', en: bonus.Condition, ctx: bonus['Bonus card'], t: 'En besøgendes betingelse', ...visitor(9) },
  ])
  const { file } = build(site, memory)
  const one = file.get('birds').get(String(bird(first).id))
  // The name has the capital every name from elsewhere than a workbook gets, the mark its issue.
  assert.equal(one['Common name'], 'Navn fra en besøgende')
  assert.deepEqual(one.v, { 'Common name': 7 })
  assert.deepEqual(one.m, ['Flavor text'])
  assert.equal('c' in one, false, 'a visitor\'s wording is not credited as people\'s')
  // A list's name and a text by players are credited as they were, and have no visitor's mark.
  assert.deepEqual(file.get('birds').get(String(bird(second).id)).c, { 'Common name': 'Wikidata' })
  assert.deepEqual(file.get('birds').get(String(bird(third).id)).c, { 'Flavor text': 'Fuglevenner' })
  assert.equal('v' in file.get('birds').get(String(bird(second).id)) || 'v' in file.get('birds').get(String(bird(third).id)), false)
  // A bonus card's text is marked under the name the language file has for it.
  assert.deepEqual(file.get('bonuses').get(String(bonus.id)).v, { Condition: 9 })
  // The file as the site is given it reads back the same, and its cards name no visitor and claim
  // no reading by a person: the mark is the issue's number and nothing else.
  const cards = JSON.parse(dump(file))
  assert.deepEqual(cards.birds[bird(first).id].v, { 'Common name': 7 })
  const said = JSON.stringify([cards.birds, cards.bonuses])
  assert.ok(!said.includes(A_VISITOR) && !said.includes('"read"') && !said.includes('"issue"'), 'the built cards name no visitor and claim no reading')

  // A printed text that was typed in for the card stands before a visitor's wording, as before any line by people.
  const printed = build(site, made([
    { kind: 'name', en: first, t: 'Trykt navn', from: 'official', source: 'i18n/zz.xlsx, sheet Birds: printed edition, typed in by a player' },
    { kind: 'name', en: first, ctx: first, t: 'navn fra en besøgende', ...visitor(7) },
  ])).file.get('birds').get(String(bird(first).id))
  assert.equal(printed['Common name'], 'Trykt navn')
  assert.equal('v' in printed, false)
})

test('the spreadsheet of a language says of a visitor\'s wording that it is one, with its issue', () => {
  const rows = textsOf(site, made([
    { kind: 'name', en: first, t: 'navn fra en besøgende', ...visitor(7) },
    { kind: 'name', en: second, t: 'navn fra en liste', from: 'community', by: 'Wikidata', licence: 'CC0' },
  ])).get('Birds')
  const row = name => rows.find(one => one.card === name && one.text === 'Common name')
  assert.equal(writtenBy(row(first).line), WRITTEN.people)
  assert.match(row(first).note, /A visitor's own wording, sent with issue #7\b/)
  assert.equal(row(first).line.read, undefined, 'no person\'s reading is claimed')
  assert.equal(row(second).note, '', 'a list\'s name has no such note')

  // And of the Danish names as they are committed.
  const danish = textsOf(site, memoryOf('da')).get('Birds')
  for (const one of NAMES) {
    const found = danish.find(text => text.id === one.card && text.text === 'Common name')
    assert.equal(found?.translation, one.name, `card ${one.card}`)
    if (one.issue === undefined) assert.equal(found.note, '', `card ${one.card}: a name from Wikidata has no note`)
    else assert.match(found.note, new RegExp(`A visitor's own wording, sent with issue #${one.issue}\\b`), `card ${one.card}`)
  }
})

test('the committed Danish file is what its memory builds', () => {
  assert.deepEqual(runBuild({ at, codes: ['da'], check: true }).da.differs, [])
})

// =============================================================================================
// the note's row
// =============================================================================================

test('the note\'s row for a visitor\'s wording is a text of the site in every language, and Danish has its words', () => {
  // The note says it through the lookup, with the issue's number in its place.
  const words = fs.readFileSync(path.join(root, 'src/app/language-words.ts'), 'utf8')
  assert.ok(words.includes(`visitor: '${ROW.replace(/'/g, '\\\'')}'`), 'src/app/language-words.ts has the row\'s words')
  assert.ok(site.other.includes(ROW), 'the row is a row of the template\'s Other sheet')
  for (const code of codes) {
    const row = fileOf(code).other[ROW]
    assert.ok(row, `${code}: the language file has the row`)
    if (code === 'da') continue
    // English until a translator words it: no other language gained a text with it.
    assert.deepEqual(row, { Translated: null }, `${code}: the row`)
  }
  // The Danish words came with the row. A machine wrote them, and the file says so.
  const danish = 'en besøgendes eget forslag (issue #{issue}), ikke fra en udgivet liste'
  assert.deepEqual(fileOf('da').other[ROW], { Translated: danish, m: true })
  const line = memoryOf('da').get('ui', ROW)
  assert.deepEqual({ t: line.t, from: line.from }, { t: danish, from: 'machine' })
  assert.equal(line.issue, undefined)
})
