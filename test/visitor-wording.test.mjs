// The Danish names of the birds that had none until December 2026.
//
//   npm run test:data
//
// Six Danish birds had no Danish name, and the site showed their English names. Visitors asked for a
// name for each with the site's form for a better translation. A bird's name on this site is a
// published list's name, so each of the six is held here to the name its list gives it, letter for
// letter, and to what says where the name is from: its line of the translation memory and the credit
// on its entry of the language file.
//
// Four of the six have the name Wikidata gives the species, each on the item of the species' other
// scientific name, which the card's own item links. Two have the name of the Danish list of the
// world's birds, "Navne på alverdens fugle", whose publisher lets single names be used freely: the
// line of such a name quotes that sentence as its licence, and the note on the card's page names the
// publisher in a row of its own.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { asTitle, build, run as runBuild } from '../scripts/i18n/build.mjs'
import { Memory } from '../scripts/i18n/memory.mjs'
import { textsOf, writtenBy, WRITTEN } from '../scripts/i18n/sheets.mjs'
import { memoryCodes, places, readSite } from '../scripts/i18n/site.mjs'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const at = places(root)
const site = readSite(at)
const json = file => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'))
const codes = memoryCodes(at)
const fileOf = code => json(`src/assets/data/i18n/${code}.json`)
const memoryOf = code => Memory.load(path.join(at.memories, `${code}.jsonl`))

/**
 * The Danish list of the world's birds, as a line of the memory names it: its publisher in its own
 * words, its title with its edition and date and the address of the page it is published on, and the
 * sentence of that page by which single names may be used, word for word, with what that sentence is.
 * Nothing else of the list is in the repository.
 */
const DANISH_LIST = {
  by: 'Dansk Ornitologisk Forening, Navnegruppen',
  source: 'Navne på alverdens fugle, 3. udgave, 20. december 2024 (https://www.dof.dk/om-dof/aktiv-i-dof/grupper-og-udvalg/navnegruppen/publikationer-navnegruppen): the name the list gives ',
  licence: 'De enkelte navne kan anvendes frit, men filerne eller dele heraf må ikke gengives i anden trykt eller elektronisk form '
    + 'uden skriftlig tilladelse fra Navnegruppen. (single names; the publisher\'s own terms)',
}

/** The words of the note's row for a name from such a list; `{name}` is the list's publisher. */
const ROW = 'the bird\'s name in this language, from {name}'

/**
 * The six Danish birds that had no Danish name, as the site shows them since December 2026: the card,
 * its names in the card data, the Danish name, and where it is from.
 *
 * `item` is the Wikidata item that has the name as the species' Danish "taxon common name", with the
 * revision that was read, and `under` the scientific name that item has for the species: the card's
 * own item links it as another name of the same species (a genus that moved, or an older name).
 * `list` is the Danish list, which gives the name under the card's own scientific name; a visitor had
 * asked for another wording of each of those two (`asked`), which is shown nowhere.
 */
const NAMES = [
  { card: 457, english: 'Giant Fish Owl', scientific: 'Ketupa blakistoni', name: 'Stor Fiskeugle',
    item: 'Q1137288', revision: '2563898813', under: 'Bubo blakistoni' },
  { card: 526, english: 'Great Spotted Kiwi', scientific: 'Apteryx maxima', name: 'Stor Kiwi',
    item: 'Q730091', revision: '2563822489', under: 'Apteryx haastii' },
  { card: 530, english: 'New Zealand Fairy Tern', scientific: 'Sternula nereis davisae', name: 'Newzealandsk Alfeterne',
    list: DANISH_LIST, asked: 'Newzealandsk Terne' },
  { card: 653, english: 'Neotropic Cormorant', scientific: 'Nannopterum brasilianum', name: 'Olivenskarv',
    item: 'Q849173', revision: '2551934935', under: 'Phalacrocorax brasilianus' },
  { card: 698, english: 'Vampire Ground-Finch', scientific: 'Geospiza septentrionalis', name: 'Darwin Island-darwinfinke',
    list: DANISH_LIST, asked: 'Vampyrjordfinke' },
  { card: 705, english: 'White-Throated Magpie-Jay', scientific: 'Cyanocorax formosus', name: 'Halsbåndstopskade',
    item: 'Q958459', revision: '2534003518', under: 'Calocitta formosa' },
]

/** The publishers of the lists of names that the note on a card's page knows, as its code has them. */
const knownLists = () => {
  const code = fs.readFileSync(path.join(root, 'src/app/translation-note/translation-note.component.ts'), 'utf8')
  const found = /export const NAME_LISTS: readonly string\[\] = \[([^\]]*)\]/.exec(code)
  assert.ok(found, 'src/app/translation-note/translation-note.component.ts has the list of the publishers')
  return [...found[1].matchAll(/'((?:[^'\\]|\\.)*)'/g)].map(([, name]) => name.replace(/\\(.)/g, '$1'))
}

test('each of the six Danish birds that had no name has its list\'s name, letter for letter, and says where it is from', () => {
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

    if (one.list === undefined) {
      // Wikidata's name: the line says the item, the revision that was read, that it is the item's
      // common name, the card's scientific name and the other scientific name the item stands under.
      assert.equal(line.by, 'Wikidata', `${where}: the line's credit`)
      assert.equal(line.licence, 'CC0', `${where}: the line's licence`)
      assert.ok(line.source.startsWith(`Wikidata ${one.item}, revision ${one.revision}: common name; key ${one.scientific}; `), `${where}: the line's source is ${line.source}`)
      assert.ok(line.source.includes(one.under), `${where}: the source names the scientific name the item stands under (${one.under})`)
      assert.deepEqual(entry.c, { 'Common name': 'Wikidata' }, `${where}: the entry's credit`)
    } else {
      // The Danish list's name: the line names the publisher, the list with its edition, its date and
      // its page, the scientific name the list gives the name, which is the card's own, and the
      // publisher's sentence on single names.
      assert.equal(line.by, one.list.by, `${where}: the line's credit`)
      assert.equal(line.source, one.list.source + one.scientific, `${where}: the line's source`)
      assert.equal(line.licence, one.list.licence, `${where}: the line's licence`)
      assert.deepEqual(entry.c, { 'Common name': one.list.by }, `${where}: the entry's credit`)
      // The wording a visitor asked for is another name, and the site shows the list's.
      assert.notEqual(one.asked, one.name, `${where}: the visitor's wording is the list's name`)
      assert.ok(!JSON.stringify(entry).includes(one.asked), `${where}: the entry holds the wording a visitor asked for`)
      assert.ok(!memory.sorted().some(other => other.t === one.asked), `${where}: a line of the memory holds the wording a visitor asked for`)
    }
  }
  // No Danish bird is left without a name.
  assert.deepEqual(Object.entries(file.birds).filter(([, entry]) => entry['Common name'] === null).map(([id]) => Number(id)), [])
  // And nothing else of the list is here: these two lines are the memory's only lines from it.
  const fromTheList = memory.sorted().filter(line => line.by === DANISH_LIST.by || String(line.source ?? '').includes('alverdens fugle'))
  assert.deepEqual(fromTheList.map(line => line.t).sort(), NAMES.filter(one => one.list).map(one => one.name).sort())
})

test('a bird\'s name that people gave is the name of a list the note knows, in every language', () => {
  assert.ok(codes.includes('da') && codes.length > 20, 'every language with a memory is read')
  const lists = knownLists()
  assert.deepEqual(lists, [DANISH_LIST.by], 'the publishers the note knows')
  for (const code of codes) {
    const memory = memoryOf(code)
    for (const line of memory.sorted()) {
      if (line.kind !== 'name' || line.from !== 'community') continue
      const where = `${code}, ${JSON.stringify(line.en)}`
      // A name by people is a data set's: it says whose, where it stands there and on what terms.
      assert.ok(line.by === 'Wikidata' || lists.includes(line.by), `${where}: the note would call the name of ${JSON.stringify(line.by)} a translation by players. `
        + 'If it is the name of a published list, add the list\'s publisher to NAME_LISTS of src/app/translation-note/translation-note.component.ts and its terms to this test. '
        + 'If players worded the name themselves, the note\'s row for it is the players\' row, and this test is to be widened for such a name on purpose')
      assert.ok(String(line.source ?? '').trim() !== '' && String(line.licence ?? '').trim() !== '', `${where}: a list's name without its source or its licence`)
      if (line.by === 'Wikidata') assert.equal(line.licence, 'CC0', `${where}: Wikidata's licence`)
      else assert.deepEqual([code, line.licence], ['da', DANISH_LIST.licence], `${where}: the terms of ${line.by}`)
    }
    // And the credit on an entry is its line's: a name's credit is Wikidata or such a publisher.
    for (const [id, entry] of Object.entries(fileOf(code).birds)) {
      const credit = entry.c?.['Common name']
      if (credit !== undefined) assert.ok(credit === 'Wikidata' || lists.includes(credit), `${code}, card ${id}: the name's credit is ${JSON.stringify(credit)}`)
    }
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
const listed = key => ({ from: 'community', by: DANISH_LIST.by, source: DANISH_LIST.source + key, licence: DANISH_LIST.licence })

test('the builder credits a list\'s name to its publisher, as it credits Wikidata\'s and a text by players', () => {
  const memory = made([
    { kind: 'name', en: first, t: 'navn fra en liste', ...listed(bird(first)['Scientific name']) },
    { kind: 'flavor', en: bird(first)['Flavor text'], t: 'En maskines tekst', from: 'machine', by: 'a model' },
    { kind: 'name', en: second, t: 'navn fra Wikidata', from: 'community', by: 'Wikidata', licence: 'CC0' },
    { kind: 'flavor', en: bird(third)['Flavor text'], t: 'Af spillere', from: 'community', by: 'Fuglevenner' },
  ])
  const { file } = build(site, memory)
  const one = file.get('birds').get(String(bird(first).id))
  // The name has the capital every name from elsewhere than a workbook gets, and its publisher's credit.
  assert.equal(one['Common name'], 'Navn fra en liste')
  assert.deepEqual(one.c, { 'Common name': DANISH_LIST.by })
  assert.deepEqual(one.m, ['Flavor text'])
  // The entry says who, and nothing of the list's page or of its terms.
  assert.ok(!JSON.stringify(one).includes('dof.dk') && !JSON.stringify(one).includes('anvendes frit'))
  assert.deepEqual(file.get('birds').get(String(bird(second).id)).c, { 'Common name': 'Wikidata' })
  assert.deepEqual(file.get('birds').get(String(bird(third).id)).c, { 'Flavor text': 'Fuglevenner' })

  // A printed name that was typed in for the card stands before a list's, as before any line by people.
  const printed = build(site, made([
    { kind: 'name', en: first, t: 'Trykt navn', from: 'official', source: 'i18n/zz.xlsx, sheet Birds: printed edition, typed in by a player' },
    { kind: 'name', en: first, ctx: first, t: 'navn fra en liste', ...listed(bird(first)['Scientific name']) },
  ])).file.get('birds').get(String(bird(first).id))
  assert.equal(printed['Common name'], 'Trykt navn')
  assert.equal('c' in printed, false)
})

test('the spreadsheet of the language says of each such name who gave it, and on what terms', () => {
  const danish = textsOf(site, memoryOf('da')).get('Birds')
  for (const one of NAMES) {
    const found = danish.find(text => text.id === one.card && text.text === 'Common name')
    assert.equal(found?.translation, one.name, `card ${one.card}`)
    assert.equal(writtenBy(found.line), WRITTEN.people, `card ${one.card}`)
    assert.equal(found.line.by, one.list ? one.list.by : 'Wikidata', `card ${one.card}`)
    assert.equal(found.line.licence, one.list ? one.list.licence : 'CC0', `card ${one.card}`)
  }
})

test('the committed Danish file is what its memory builds', () => {
  assert.deepEqual(runBuild({ at, codes: ['da'], check: true }).da.differs, [])
})

// =============================================================================================
// the tests' own names
// =============================================================================================

/**
 * The names that a test credits to the list's publisher, by the file that does so. Each is made up for
 * its test and is no bird's name: it begins with "Listen", German for "of a list", so that it says
 * what it is. So the two Danish names above are the only names of the list in the repository, in a
 * test too. (The builder's test above gives its made-up language "navn fra en liste", which is no
 * name either.)
 */
const MADE_UP = {
  'e2e/translated-cards.ts': ['Listenfink'],
  'src/app/store/app.reducer.spec.ts': ['Listenadler'],
  'src/app/translation-note/translation-note.component.spec.ts': ['Listeneule'],
}

/** Where a file credits a bird's name to the list's publisher, in each way a test writes the publisher. */
const CREDITED = /c:\s*\{\s*'Common name':\s*(?:NAME_LISTS\[\d+\]|PUBLISHER|publisher|'Dansk Ornitologisk Forening, Navnegruppen')\s*\}/g

/** The name such a place credits, where it is written out beside it: the last `'Common name': '…'` before it, in the same card. */
const creditedName = (text, at) => {
  const before = text.slice(Math.max(0, at - 600), at)
  const found = [...before.matchAll(/'Common name':\s*('(?:[^'\\]|\\.)*'|[^,}\n]+)/g)].pop()
  return found && found[1].startsWith('\'') ? found[1].slice(1, -1) : null
}

/** What `MADE_UP` is held to, for the files as they are and for a planted fault. */
const madeUpFaults = (texts, made = MADE_UP) => {
  const faults = []
  const crediting = Object.keys(texts).filter(file => texts[file].match(CREDITED)).sort()
  if (JSON.stringify(crediting) !== JSON.stringify(Object.keys(made).sort())) {
    faults.push(`the files that credit a name to the list's publisher are ${crediting.join(', ')}`)
  }
  for (const [file, names] of Object.entries(made)) {
    const text = texts[file] ?? ''
    const places = [...text.matchAll(CREDITED)]
    if (places.length !== names.length) faults.push(`${file} credits ${places.length} names to the list's publisher, and ${names.length} are named here`)
    for (const name of names) {
      if (!/^Listen[a-zäöü]+$/.test(name)) faults.push(`${file}: ${name} does not say that it is made up`)
      if (!text.includes(`'${name}'`)) faults.push(`${file} does not have the made-up name ${name}`)
    }
    for (const place of places) {
      const name = creditedName(text, place.index)
      if (name !== null && !names.includes(name)) faults.push(`${file} credits ${JSON.stringify(name)} to the list's publisher, which is not a name made up for the test`)
    }
  }
  return faults
}

test('a name that a test credits to the list\'s publisher is made up for the test, and is no bird\'s name', () => {
  const under = (folder, fits) => fs.readdirSync(path.join(root, folder), { recursive: true })
    .map(name => `${folder}/${name.split(path.sep).join('/')}`).filter(fits)
  // Every data test but this one, which holds the planted lines the look is tried on below.
  const own = `test/${path.basename(fileURLToPath(import.meta.url))}`
  const files = [...under('src/app', name => name.endsWith('.ts')), ...under('e2e', name => /\.(ts|mjs)$/.test(name)),
    ...under('test', name => name.endsWith('.mjs') && name !== own)]
  assert.ok(files.length > 300, 'the app\'s code and specs, the browser tests and the data tests are read')
  const texts = Object.fromEntries(files.map(file => [file, fs.readFileSync(path.join(root, file), 'utf8')]))
  assert.deepEqual(madeUpFaults(texts), [])

  // No made-up name is a name the site has for a bird, in any language.
  const names = new Set([...json('src/assets/data/master.json'), ...json('src/assets/data/hummingbirds.json')].map(card => card['Common name']))
  for (const code of codes) for (const entry of Object.values(fileOf(code).birds)) names.add(entry['Common name'])
  for (const name of Object.values(MADE_UP).flat()) assert.ok(!names.has(name), `${name} is a bird's name on the site`)

  // The look is tried on one fault of each kind, planted in the texts in memory. The planted words are
  // no bird's names either: "Anderer Name" and "Noch ein Name" stand for a name that is not made up.
  const spec = 'src/app/translation-note/translation-note.component.spec.ts'
  const planted = change => madeUpFaults({ ...texts, ...change })
  // Another name in a made-up name's place, credited to the publisher.
  assert.match(planted({ [spec]: texts[spec].replace('\'Listeneule\'', '\'Anderer Name\'') }).join('\n'),
    /does not have the made-up name Listeneule[^]*credits "Anderer Name" to the list's publisher/)
  // A second card with such a credit, and a credit in a file that is not named here.
  assert.match(planted({ [spec]: `${texts[spec]}\nconst MORE = { 'Common name': 'Noch ein Name', c: { 'Common name': NAME_LISTS[0] } }\n` }).join('\n'),
    /credits 2 names[^]*credits "Noch ein Name"/)
  assert.match(planted({ 'e2e/more.spec.ts': 'const card = { c: { \'Common name\': PUBLISHER } }' }).join('\n'), /the files that credit a name[^]*e2e\/more\.spec\.ts/)
  // A made-up name that does not say what it is.
  assert.match(madeUpFaults(texts, { ...MADE_UP, [spec]: ['Name'] }).join('\n'), /Name does not say that it is made up/)
})

// =============================================================================================
// the note's row
// =============================================================================================

test('the note\'s row for a list\'s name is a text of the site in every language, and Danish has its words', () => {
  // The note says it through the lookup, with the publisher in its place.
  const words = fs.readFileSync(path.join(root, 'src/app/language-words.ts'), 'utf8')
  assert.ok(words.includes(`list: '${ROW.replace(/'/g, '\\\'')}'`), 'src/app/language-words.ts has the row\'s words')
  assert.ok(site.other.includes(ROW), 'the row is a row of the template\'s Other sheet')
  for (const code of codes) {
    const row = fileOf(code).other[ROW]
    assert.ok(row, `${code}: the language file has the row`)
    if (code === 'da') continue
    // English until a translator words it: no other language gained a text with it.
    assert.deepEqual(row, { Translated: null }, `${code}: the row`)
  }
  // The Danish words came with the row. A machine wrote them, and the file says so.
  const danish = 'fuglens navn på dette sprog, fra {name}'
  assert.deepEqual(fileOf('da').other[ROW], { Translated: danish, m: true })
  const line = memoryOf('da').get('ui', ROW)
  assert.deepEqual({ t: line.t, from: line.from }, { t: danish, from: 'machine' })
})
