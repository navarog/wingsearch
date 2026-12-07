// The note beside a ruling (src/app/ruling-note) says that the ruling's text is the site's summary,
// that it was drafted with a language model, or edited with one, where the repository's records
// show one of the two, and where the original is. Three things about that are about files beside
// the app, and are held here:
//
// - every ruling the site shows has a source the note can give: an address of one of the sites
//   the rulings cite, written so that a browser can follow it, or the name of one of the documents
//   the rulings file names. No address is opened: they are read by their form only;
// - the card data says "drafted with a language model" and "edited with a language model" of
//   exactly the rows of rulings.tsv of which scripts/rulings/drafted.py says so, and of no other:
//   a row for which that script finds a record that a model worded its text, "drafted" where the
//   ruling came with the rulings pipeline and "edited" where it stood in the file before it and
//   its words have changed since (before-pipeline.json, pinned here, is the record of that file);
//   and the record of commits the script keeps (model-edits.json) fits the rows as they are, so
//   that a text a person edits later loses its sentence instead of keeping it;
// - the note's words are rows of the translation workbooks and of every language file.
//
// What the note says, of which ruling and when it shows is in the Karma specs
// (src/app/ruling-note/ruling-note.component.spec.ts and the specs of the four places a ruling is
// shown). Run with `npm run test:data`. Needs python3 (drafted.py is plain Python, no package).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { inflateRawSync } from 'node:zlib'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = file => fs.readFileSync(path.join(root, file), 'utf8')
const json = file => JSON.parse(read(file))
const python = process.env.PYTHON || 'python3'
const DRAFTED = 'scripts/rulings/drafted.py'

const birds = json('src/assets/data/master.json')
const hummingbirds = json('src/assets/data/hummingbirds.json')
const bonuses = json('src/assets/data/bonus.json')
const general = Object.values(json('src/assets/data/general.json'))

// ---- a source the note can give ----

// The sites the rulings cite: the publisher's own, and the three places its answers were given.
// src/app/ruling-source.pipe.ts has the name the site says for each (and a spec that fails on a
// host it does not know).
const SITES = [/(^|\.)stonemaiergames\.com$/, /(^|\.)boardgamegeek\.com$/, /(^|\.)facebook\.com$/, /(^|\.)discord\.com$/]
// The sources that are a document's name. The repository holds no address for any of them, so the
// note shows the name as it is, without a link.
const DOCUMENTS = ['Card update pack.', 'European Expansion', 'Oceania Expansion rulebook']

/** What is wrong with a ruling's source, or nothing. */
const wrongWith = source => {
  if (typeof source !== 'string' || !source.trim()) return 'has no source'
  if (DOCUMENTS.includes(source)) return null
  if (!/^https?:\/\//.test(source)) return `has a source that is neither an address nor a document the test knows: ${source}`
  if (source !== source.trim() || /\s/.test(source)) return `has an address with a space in it: ${JSON.stringify(source)}`
  let address
  try {
    address = new URL(source)
  } catch {
    return `has an address a browser cannot read: ${source}`
  }
  if (address.protocol !== 'https:') return `has an address that is not https: ${source}`
  if (address.username || address.password) return `has an address with a name or a password in it: ${source}`
  if (!SITES.some(site => site.test(address.hostname))) return `has an address on a site the rulings do not cite: ${source}`
  // As it is written is how the page writes it into the link: nothing a browser would have to mend.
  if (address.href !== source) return `has an address a browser would write another way (${address.href}): ${source}`
  return null
}

/** Every ruling the site shows, with where it is shown. */
const shown = [
  ...birds.flatMap(card => (card.rulings ?? []).map(ruling => [`${card['Common name']} (${ruling.id})`, ruling])),
  ...hummingbirds.flatMap(card => (card.rulings ?? []).map(ruling => [`${card['Common name']} (${ruling.id})`, ruling])),
  ...bonuses.flatMap(card => (card.rulings ?? []).map(ruling => [`${card['Bonus card']} (${ruling.id})`, ruling])),
  ...general.map(ruling => [`the general ruling "${ruling.name}" (${ruling.id})`, ruling]),
]

test('every ruling the site shows has a source the note can give', () => {
  assert.ok(shown.length > 500, `the card data has ${shown.length} rulings`)
  const wrong = shown.map(([where, ruling]) => [where, wrongWith(ruling.source)]).filter(([, what]) => what)
  assert.deepEqual(wrong.map(([where, what]) => `${where} ${what}`), [])
  // A general ruling that a bird shows is one of the rows above, by its place: nothing else to read.
  const places = new Set(birds.flatMap(card => card.additionalRulings ?? []))
  assert.deepEqual([...places].filter(place => !general[place]), [], 'a bird names a general ruling that is not there')
})

test('and so has every row of the rulings file, shown or not', () => {
  const rows = read('scripts/rulings/rulings.tsv').split('\n').filter(line => line.trim()).map(line => line.split('\t'))
  const wrong = rows.map(row => [`${row[0]} on ${row[2] || row[1]}`, row.length === 5 ? wrongWith(row[4]) : `has ${row.length} cells`])
    .filter(([, what]) => what)
  assert.deepEqual(wrong.map(([where, what]) => `${where} ${what}`), [])
})

test('the check of a source fails on what it is there to find', () => {
  const ok = 'https://boardgamegeek.com/thread/2581347/article/36851409#36851409'
  assert.equal(wrongWith(ok), null)
  for (const document of DOCUMENTS) assert.equal(wrongWith(document), null)
  for (const [source, what] of [
    [undefined, /no source/], ['', /no source/], ['   ', /no source/],
    ['Americas rulebook', /neither an address nor a document/],
    ['boardgamegeek.com/thread/1', /neither an address nor a document/],
    ['see https://boardgamegeek.com/thread/1', /neither an address nor a document/],
    ['https://boardgamegeek.com/thread/1 ', /a space in it/],
    ['https://boardgamegeek.com/thread/1 and 2', /a space in it/],
    ['https://', /cannot read/],
    ['http://boardgamegeek.com/thread/1', /not https/],
    ['https://someone@boardgamegeek.com/thread/1', /a name or a password/],
    ['https://boardgamegeek.com.example.org/thread/1', /a site the rulings do not cite/],
    ['https://notstonemaiergames.com/', /a site the rulings do not cite/],
    ['https://BoardGameGeek.com/thread/1', /would write another way/],
    ['https://boardgamegeek.com', /would write another way/],
  ]) assert.match(String(wrongWith(source)), what, String(source))
})

// ---- which texts were drafted with a language model, and which were edited with one ----

const run = (...args) => spawnSync(python, [DRAFTED, ...args], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
const listed = run('--json')
assert.equal(listed.status, 0, `${python} ${DRAFTED} --json: ${listed.stderr || listed.error}`)
/** Every row of rulings.tsv as drafted.py reads it, with its ground or null and the sentence it gets. */
const rows = JSON.parse(listed.stdout)
/** A record shows that a model worded the row's text as it is. */
const grounded = row => row.ground !== null
const drafted = row => row.says === 'drafted'
const edited = row => row.says === 'edited'

test('the card data marks exactly the rows the records show to be drafted with a language model, or edited with one', () => {
  assert.ok(rows.some(drafted) && rows.some(edited) && rows.some(row => !row.says), 'the rows are of all three kinds')

  // A general row is a row of general.json, in the file's order.
  const generalRows = rows.filter(row => row.general)
  assert.equal(generalRows.length, general.length)
  generalRows.forEach((row, place) => {
    assert.equal(general[place].id, row.id, `general row ${place}`)
    assert.equal(general[place].modelDrafted, drafted(row), `the general ruling ${row.id} "${row.on}", drafted`)
    assert.equal(general[place].modelEdited, edited(row), `the general ruling ${row.id} "${row.on}", edited`)
  })

  // A row about a card is one of that card's rulings, in the file's order.
  const cards = new Map([
    ...birds.map(card => [card['Common name'], card]),
    ...hummingbirds.map(card => [card['Common name'], card]),
    ...bonuses.map(card => [card['Bonus card'], card]),
  ])
  const byCard = new Map()
  for (const row of rows.filter(row => !row.general)) byCard.set(row.on, [...(byCard.get(row.on) ?? []), row])
  const wrong = []
  for (const [name, own] of byCard) {
    const rulings = cards.get(name)?.rulings ?? []
    if (rulings.length !== own.length) {
      wrong.push(`${name}: ${own.length} rows of the file and ${rulings.length} rulings in the card data`)
      continue
    }
    own.forEach((row, place) => {
      const ruling = rulings[place]
      if (ruling.id !== row.id || ruling.source !== row.source) wrong.push(`${name}: ruling ${place} is ${ruling.id}, the row is ${row.id}`)
      // Each written only where it holds: a ruling with neither field is one no record speaks of.
      else if (ruling.modelDrafted !== (drafted(row) ? true : undefined) || ruling.modelEdited !== (edited(row) ? true : undefined)) {
        wrong.push(`${name} (${row.id}): the card data says drafted ${ruling.modelDrafted} and edited ${ruling.modelEdited}, ` +
          `the records say ${row.says} (${row.ground})`)
      }
    })
  }
  assert.deepEqual(wrong, [], 'run scripts/transform/run.py json-transformer')
  // And no card has rulings the file does not: every ruling of the card data was compared.
  const compared = [...byCard.values()].reduce((sum, own) => sum + own.length, 0)
  assert.equal(compared, shown.length - general.length)
})

test('every row with a sentence has a record that names a model, and no other row has one', () => {
  for (const row of rows) {
    assert.ok([null, 'proposal', 'curation', 'commit'].includes(row.ground), `${row.id}: ${row.ground}`)
    assert.ok([null, 'drafted', 'edited'].includes(row.says), `${row.id}: ${row.says}`)
    assert.equal(typeof row.shown_by === 'string' && row.shown_by.length > 0, grounded(row), `${row.id} on ${row.on}`)
    assert.ok(grounded(row) || !row.says, `${row.id} on ${row.on} has a sentence and no record`)
  }
  // The texts that one ruling shows under several cards agree, or a list that shows it once
  // (the rules question page, the list's panels) would have to choose.
  const byText = new Map()
  for (const row of rows) byText.set(`${row.id}\0${row.text}`, (byText.get(`${row.id}\0${row.text}`) ?? new Set()).add(row.says))
  assert.deepEqual([...byText].filter(([, kinds]) => kinds.size > 1).map(([text]) => text.split('\0')[0]), [])
})

// The rulings file as it stood before the pipeline. That copy never changes, so its record is
// pinned: the commit, how many rows it had, how many ruling ids, and a hash of the texts' hashes.
// drafted.py --record writes the record from git; a clone that CI makes has no history to do so.
const BEFORE = { commit: 'b2b7f4de0c', file: 'scripts/Wingspan - Rulings.tsv', rows: 186, ids: 75, texts: 106, hash: 'da02a61bac7ff01e' }
/** A text's words as before-pipeline.json hashes them: every run of spaces one space, none at the ends. */
const wordsHash = text => createHash('sha256').update(text.split(/\s+/).filter(Boolean).join(' ')).digest('hex').slice(0, 16)

test('a ruling that stood before the pipeline is never said to be drafted with a model', () => {
  const before = json('scripts/rulings/before-pipeline.json')
  assert.ok(Array.isArray(before._README) && before._README.length, 'the file says what it is')
  assert.deepEqual({
    commit: before.commit, file: before.file, rows: before.rows, ids: Object.keys(before.texts).length,
    texts: Object.values(before.texts).flat().length,
    hash: createHash('sha256').update(JSON.stringify(before.texts)).digest('hex').slice(0, 16),
  }, BEFORE, 'before-pipeline.json is not the record of the file before the pipeline: scripts/rulings/drafted.py --record writes it')

  const wrong = []
  for (const row of rows) {
    const old = before.texts[row.id]
    const expected = !grounded(row) ? null : !old ? 'drafted' : old.includes(wordsHash(row.text)) ? null : 'edited'
    if (row.says !== expected) wrong.push(`${row.id} on ${row.on}: says ${row.says}, the records give ${expected}`)
  }
  assert.deepEqual(wrong, [])
  // The rows the old file had and that stand unchanged are without a sentence, and they are many.
  const unchanged = rows.filter(row => before.texts[row.id]?.includes(wordsHash(row.text)))
  assert.ok(unchanged.length > 100 && unchanged.every(row => !row.says), `${unchanged.length} rows are the old file's words`)
  // One of them has a record all the same: its present text differs from the old one by a space.
  assert.ok(unchanged.some(grounded), 'no row with a record has the old file\'s words')
})

// The rule goes by a ruling's id, so it does not see a ruling of the old file that went into a ruling with a
// new id. The curation step can do that: a plan merges two rulings of a card into one text and keeps one id.
// Each such merge is named here and in the guide, so that the next one is looked at before its row says "drafted".
const MERGED_INTO_A_NEW_ID = [{ card: 'Yellowhammer', old: '20191204', into: '20230910' }]

test('an older ruling that a plan merged into a ruling with a new id is one the guide names', () => {
  const before = json('scripts/rulings/before-pipeline.json').texts
  const found = Object.entries(json('scripts/rulings/curation.json').plans)
    .filter(([, plan]) => plan.applied)
    .flatMap(([card, plan]) => (plan.superseded ?? []).map(gone => ({ card, old: gone.id, into: gone.merged_into })))
    .filter(merge => before[merge.old] && !before[merge.into])
  assert.deepEqual(found, MERGED_INTO_A_NEW_ID,
    'an applied plan merged a ruling of the old file into a ruling with a new id, and the note says "drafted" of its row: ' +
    'look at whether that holds, and name the row here and in CLAUDE.md')
  const guide = read('CLAUDE.md')
  for (const { card, old, into } of found) {
    assert.ok(rows.some(row => row.id === into && row.on === card && drafted(row)), `${into} on ${card} says "drafted"`)
    assert.ok(!rows.some(row => row.id === old && row.on === card), `${old} no longer stands on ${card}`)
    for (const named of [card, `\`${old}\``, `\`${into}\``]) assert.ok(guide.includes(named), `CLAUDE.md names ${named}`)
  }
})

test('the two sentences follow the record of the old file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ruling-notes-'))
  try {
    const before = json('scripts/rulings/before-pipeline.json')
    const file = path.join(dir, 'before-pipeline.json')
    const says = record => {
      fs.writeFileSync(file, JSON.stringify(record))
      const listed = run('--json', '--before', file)
      assert.equal(listed.status, 0, listed.stderr)
      return JSON.parse(listed.stdout)
    }
    // A ruling the old file is made to forget is a new one: its rows with a record are drafted.
    const one = rows.find(edited)
    const { [one.id]: forgotten, ...others } = before.texts
    assert.ok(forgotten)
    const without = says({ ...before, texts: others })
    without.forEach((row, place) => assert.equal(row.says,
      row.id === one.id && grounded(row) ? 'drafted' : rows[place].says, `${row.id} on ${row.on}`))
    // A ruling the old file is made to have had is an old one: its drafted rows are edited ones.
    const other = rows.find(drafted)
    const withIt = says({ ...before, texts: { ...before.texts, [other.id]: ['0'.repeat(16)] } })
    withIt.forEach((row, place) => assert.equal(row.says,
      row.id === other.id && drafted(rows[place]) ? 'edited' : rows[place].says, `${row.id} on ${row.on}`))
    // And one whose present words the old file is made to have had has no sentence.
    const same = says({ ...before, texts: { ...before.texts, [one.id]: [...forgotten, wordsHash(one.text)] } })
    same.forEach((row, place) => assert.equal(row.says,
      row.id === one.id && row.text === one.text ? null : rows[place].says, `${row.id} on ${row.on}`))

    // A record that is not of the script's form is refused.
    const brokenRecords = [{ ...before, texts: {} }, { ...before, texts: { ...before.texts, [one.id]: ['words'] } }, { ...before, rows: 'many' }]
    for (const broken of brokenRecords) {
      fs.writeFileSync(file, JSON.stringify(broken))
      const check = run('--check', '--before', file)
      assert.notEqual(check.status, 0, JSON.stringify(broken).slice(0, 80))
      assert.match(check.stderr, /before-pipeline\.json/)
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('the record of commits fits the rows as they are', () => {
  const check = run('--check')
  assert.equal(check.status, 0, check.stderr)

  const file = json('scripts/rulings/model-edits.json')
  assert.ok(Array.isArray(file._README) && file._README.length, 'the file says what it is')
  const seen = new Set()
  for (const record of file.rows) {
    const name = `${record.id} on ${record.on}`
    assert.deepEqual(Object.keys(record), ['id', 'on', 'text', 'commit', 'date', 'coauthor'], name)
    assert.match(record.text, /^[0-9a-f]{16}$/, name)
    assert.match(record.commit, /^[0-9a-f]{10}$/, name)
    assert.match(record.date, /^\d{4}-\d{2}-\d{2}$/, name)
    assert.ok(record.coauthor.trim(), `${name} names no co-author`)
    const key = `${record.id}\0${record.on}\0${record.text}`
    assert.ok(!seen.has(key), `${name} is recorded twice`)
    seen.add(key)
  }
  // Each record is the ground of a row, and each row on that ground has a record.
  assert.equal(rows.filter(row => row.ground === 'commit').length, file.rows.length)
})

test('a text that is edited by hand loses the sentence, and the record that no longer fits is found', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ruling-notes-'))
  try {
    // A row that stands on the record of a commit alone, with its text changed by a word.
    const place = rows.findIndex(row => row.ground === 'commit')
    assert.ok(place >= 0, 'no row stands on the record of a commit')
    const lines = read('scripts/rulings/rulings.tsv').split('\n')
    const cells = lines[place].split('\t')
    assert.equal(cells[0], rows[place].id)
    assert.equal(cells[3], rows[place].text, 'the row is written in the file as it is read')
    cells[3] += ' Edited.'
    lines[place] = cells.join('\t')
    const tsv = path.join(dir, 'rulings.tsv')
    fs.writeFileSync(tsv, lines.join('\n'))

    const changed = JSON.parse(run('--json', '--tsv', tsv).stdout)
    assert.equal(changed[place].ground, null, 'the edited text has no ground')
    assert.equal(changed[place].says, null, 'and no sentence')
    assert.equal(changed.filter(grounded).length, rows.filter(grounded).length - 1, 'and no other row changed')
    assert.equal(changed.filter(row => row.says).length, rows.filter(row => row.says).length - (rows[place].says ? 1 : 0))
    const check = run('--check', '--tsv', tsv)
    assert.notEqual(check.status, 0)
    assert.match(check.stderr, new RegExp(`${rows[place].id}@.*no row has this text any more`))

    // A record of a row that a proposal or a plan already accounts for is one too many.
    const other = rows.find(row => row.ground === 'proposal')
    const file = json('scripts/rulings/model-edits.json')
    const edits = path.join(dir, 'model-edits.json')
    fs.writeFileSync(edits, JSON.stringify({ ...file, rows: [...file.rows,
      { ...file.rows[0], id: other.id, on: other.on, text: file.rows[0].text.replace(/./g, '0') }] }))
    const stale = run('--check', '--edits', edits)
    assert.notEqual(stale.status, 0)
    assert.match(stale.stderr, /no row has this text any more/)

    // Without the record of commits the first two grounds stand, and the rows of the third have none.
    fs.writeFileSync(edits, JSON.stringify({ ...file, rows: [] }))
    const without = JSON.parse(run('--json', '--edits', edits).stdout)
    assert.equal(without.filter(row => row.ground === 'commit').length, 0)
    assert.equal(without.filter(grounded).length, rows.filter(grounded).length - file.rows.length)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

// ---- the note's words ----

/** The files inside a zip, by name. Read from its directory at the end, as a zip is meant to be read. */
const unzip = bytes => {
  let end = bytes.length - 22
  while (end >= 0 && bytes.readUInt32LE(end) !== 0x06054b50) end--
  assert.ok(end >= 0, 'the file has no zip directory')
  const files = new Map()
  let at = bytes.readUInt32LE(end + 16)
  for (let left = bytes.readUInt16LE(end + 10); left > 0; left--) {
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
const textOf = xml => [...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g)]
  .map(([, text]) => plain(text || '')).join('')
const attributes = tag => Object.fromEntries([...tag.matchAll(/([\w:]+)="([^"]*)"/g)].map(([, name, value]) => [name, plain(value)]))
/** Every text in the cells of the `Other` sheet of a workbook, where the site's own words are rows. */
const otherSheet = workbook => {
  const files = unzip(fs.readFileSync(path.join(root, 'i18n', workbook)))
  const sheets = [...files.get('xl/workbook.xml').toString('utf8').matchAll(/<sheet\b[^>]*>/g)].map(([tag]) => attributes(tag))
  const sheet = sheets.find(({ name }) => name === 'Other')
  assert.ok(sheet, `i18n/${workbook} has no sheet named Other`)
  const rels = [...files.get('xl/_rels/workbook.xml.rels').toString('utf8').matchAll(/<Relationship\b[^>]*>/g)].map(([tag]) => attributes(tag))
  const target = rels.find(({ Id }) => Id === sheet['r:id']).Target
  const xml = files.get(target.startsWith('/') ? target.slice(1) : `xl/${target}`).toString('utf8')
  const strings = files.has('xl/sharedStrings.xml')
    ? [...files.get('xl/sharedStrings.xml').toString('utf8').matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map(([, item]) => textOf(item || ''))
    : []
  const texts = new Set()
  for (const [, tag, inside = ''] of xml.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const { t } = attributes(tag)
    const value = (inside.match(/<v\b[^>]*>([\s\S]*?)<\/v>/) || [])[1]
    if (t === 'inlineStr') texts.add(textOf(inside))
    else if (t === 's' && value !== undefined) texts.add(strings[Number(value)])
  }
  return texts
}

test('the note\'s words are rows of every translation workbook and of every language file', async () => {
  const { NOTE_WORDS } = await import('../src/app/ruling-note/ruling-note-words.ts')
  const words = Object.values(NOTE_WORDS)
  assert.ok(words.length >= 6 && words.every(word => typeof word === 'string' && word.trim() === word && word), 'the words of the note')
  assert.equal(new Set(words).size, words.length, 'no word stands twice')

  const workbooks = fs.readdirSync(path.join(root, 'i18n')).filter(file => file.endsWith('.xlsx')).sort()
  assert.ok(workbooks.includes('template.xlsx') && workbooks.length > 10, `the workbooks: ${workbooks}`)
  for (const workbook of workbooks) {
    const texts = otherSheet(workbook)
    assert.deepEqual(words.filter(word => !texts.has(word)), [], `i18n/${workbook} lacks rows: run scripts/rulings/add-strings.py`)
  }
  const languages = fs.readdirSync(path.join(root, 'src/assets/data/i18n')).filter(file => file.endsWith('.json')).sort()
  assert.equal(languages.length, workbooks.length - 1, 'a language file for every workbook but the template')
  for (const language of languages) {
    const other = json(`src/assets/data/i18n/${language}`).other
    assert.deepEqual(words.filter(word => !(word in other)), [], `${language} lacks rows: run scripts/rulings/add-strings.py`)
  }

  // The component reads its words from that file and writes none of its own, so the list is whole.
  const template = read('src/app/ruling-note/ruling-note.component.html')
  const handed = [...template.matchAll(/words\(([^)]*)\)/g)].map(([, argument]) => argument.trim())
  assert.ok(handed.length >= 5, 'the template hands its words to the translation')
  assert.deepEqual(handed.filter(argument => !/^WORDS\.\w+$/.test(argument) || !(argument.slice(6) in NOTE_WORDS)), [])
  assert.deepEqual(Object.keys(NOTE_WORDS).filter(name => !handed.includes(`WORDS.${name}`)), [], 'a word nothing shows')
  // And no other text: what is left of the template without its tags, comments and bindings is punctuation.
  const literal = template.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]*>/g, '').replace(/\{\{[\s\S]*?\}\}/g, '')
    .replace(/@(if|else)\b[^{]*\{|\}|&ngsp;|info_outline/g, '').replace(/[\s:]/g, '')
  assert.equal(literal, '', 'the note\'s template holds a text that is not handed to the translation')
})
