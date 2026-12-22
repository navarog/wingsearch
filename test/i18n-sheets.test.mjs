// The workbooks the site serves to readers: every text of a language, a row a text, with who wrote it.
//
//   npm run test:data
//
// scripts/i18n/sheets.mjs makes one workbook for every language of i18n/languages.json but the one
// the site is written in. The site's build puts them into the built site, and a reader fetches one
// by a button of the site. They are in no commit, so this test makes them where it needs them.
//
// What it holds:
//
//   1. the rows of a workbook are the texts of the language's built file (and of its built rulings
//      file), each once and no other: the texts are counted here from the committed files, by this
//      test's own reading, and a row is found by its sheet, its card and its text;
//   2. what a row says of who wrote its text is what the built file's mark says, and is the line of
//      the memory that the builder takes for that text, by this test's own reading of the builder's
//      order; the credit, the source and the reading are that line's;
//   3. a language that is made up, with a text of every writer, a text that is not built, a goal, a
//      flag, a row of the interface and translated rulings: each row by name;
//   4. the same input gives the same bytes, here and in another process;
//   5. no cell is a formula, whatever a text begins with, and a text with a line break, a symbol or
//      markup reads back as it is;
//   6. the importer of the translators' workbooks refuses such a workbook, and says why;
//   7. the address of the form in a row is the address the site's own button opens for that text;
//   8. the files are the build's and nobody's ahead of time: the two build scripts make them, no
//      group of the service worker reaches them, and no file of the repository is one;
//   9. a text of the interface that is, word for word, a translation that came with the site's code
//      (a record with a `translations` block, from which a script fills the translators' empty
//      cells) says so in its note, with what the repository says of that record's translations, and
//      the first sheet counts such texts: the importer reads such a cell as the translators' own,
//      so "written by people" alone would say more than is known.
//
// A workbook is read back here with the repository's reader of workbooks. No test names a language
// of the list: each goes over the list, and the examples are of a language that stands in no file.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { asTitle, staysEnglish, lineTaken } from '../scripts/i18n/build.mjs'
import { importWorkbook, run as runImport } from '../scripts/i18n/import.mjs'
import { Memory, fromWorkbook } from '../scripts/i18n/memory.mjs'
import { FLAGS, GOAL_FIELDS, BIRD_FIELDS, BONUS_FIELDS, places, readSite } from '../scripts/i18n/site.mjs'
import { readWorkbook, sheetParts, table, unzip } from '../scripts/i18n/workbook.mjs'
import {
  ABOUT, BROUGHT, COLUMNS, ENGLISH, SERVED_FOLDER, SUGGEST, WRITTEN, beginning, broughtAt, broughtNote, correctionAddress, notTyped, run, served,
  servedLanguages, sheetsOf, stringOf, textsIn, textsOf, workbookBytes, writtenBy,
} from '../scripts/i18n/sheets.mjs'
import * as site_ from '../src/app/correction/correction-address.ts'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const at = places(root)
const site = readSite(at)
const read = file => fs.readFileSync(path.join(root, file), 'utf8')
const json = file => JSON.parse(read(file))
const list = json('i18n/languages.json')
const languages = servedLanguages(at)

/** A folder of temporary files that is gone when the test is over. */
const scratch = t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'i18n-sheets-'))
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }))
  return folder
}

// ---- a served workbook, read back ----

const unescaped = text => text.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')

/** The links of a sheet: the address each linked cell leads to, by the cell's place (`L2`). */
const linksOf = (files, part) => {
  const rels = files.get(part.replace(/([^/]+)$/, '_rels/$1.rels'))?.toString('utf8') ?? ''
  const targets = new Map([...rels.matchAll(/<Relationship Id="([^"]*)"[^>]*Target="([^"]*)"[^>]*TargetMode="External"\/>/g)]
    .map(([, id, target]) => [id, unescaped(target)]))
  return new Map([...files.get(part).toString('utf8').matchAll(/<hyperlink ref="([A-Z]+\d+)" r:id="([^"]*)"\/>/g)]
    .map(([, place, id]) => [place, targets.get(id)]))
}

/**
 * The rows of a served workbook as the repository's reader reads them: for every sheet of texts its
 * rows by the names of its columns, each with its `sheet` and the `address` its last cell leads to.
 */
const rowsOf = bytes => {
  const book = readWorkbook(bytes)
  const files = unzip(bytes)
  const parts = new Map(sheetParts(files))
  return [...book.keys()].filter(name => name !== ABOUT).flatMap(name => {
    const { columns, rows } = table(book, name)
    // The second column is named after what the sheet's rows belong to.
    assert.deepEqual(columns.map(column => column === columns[1] ? 'Card' : column), COLUMNS, `the columns of ${name}`)
    const links = linksOf(files, parts.get(name))
    return rows.map((row, index) => ({ ...row, Card: row[columns[1]], sheet: name, address: links.get(`L${index + 2}`) }))
  })
}

const aboutOf = bytes => readWorkbook(bytes).get(ABOUT).map(cells => cells[0] ?? '')

// ---- the texts of a built file, counted here ----

const SHEET = { birds: 'Birds', bonuses: 'Bonuses', goals: 'Goals' }
/** What an entry of a language file holds beside its texts: its English name, and who wrote which text. */
const NO_TEXT = ['English name', 'm', 'c', 'o']

/**
 * Whether a flag of a bird's entry is the English card's, and so no text of the language. The
 * builder gives a bird that the translators' workbook says nothing of the flags of its English
 * card, so that it goes on counting for the four bonus cards that go by a bird's name; nobody wrote
 * such a flag in the language, and `memory` has no line for it. A flag of the workbook has a line.
 */
const fromEnglishCard = (memory, part, entry, field) => {
  if (part !== 'birds' || !FLAGS.includes(field)) return false
  const line = memory.get('flag', field, entry['English name'])
  return !line || Boolean(line.orphan)
}

/**
 * Every text of a built language file and of a built rulings file, each with the sheet and the row
 * it is expected in and with what the file says of who wrote it (`machine`, `community` with the
 * credit, or nothing, which on a card's text is the printed text). `memory` is the language's: a
 * flag that it has no line for is the English card's and is left out.
 */
const textsOfFile = (file, memory, rulings = undefined) => [
  ...Object.keys(SHEET).flatMap(part => Object.entries(file[part]).flatMap(([id, entry]) => Object.entries(entry)
    .filter(([field, value]) => !NO_TEXT.includes(field) && value !== null && !fromEnglishCard(memory, part, entry, field))
    .map(([field, value]) => ({ sheet: SHEET[part], id: Number(id), card: entry['English name'], text: field, translation: value,
      mark: (entry.m ?? []).includes(field) ? 'machine' : field in (entry.c ?? {}) ? 'community' : undefined, credit: entry.c?.[field] })))),
  ...Object.entries(file.other).filter(([, entry]) => entry.Translated !== null)
    .map(([label, entry]) => ({ sheet: 'Other', id: null, english: label, text: 'Interface', translation: entry.Translated, mark: entry.m ? 'machine' : undefined })),
  ...Object.entries(rulings ?? {}).flatMap(([part, texts]) => Object.entries(texts)
    .map(([english, entry]) => ({ sheet: 'Rulings', id: null, english, text: part === 'headings' ? 'Heading' : 'Ruling', translation: entry.t,
      mark: entry.m ? 'machine' : 'c' in entry ? 'community' : undefined, credit: entry.c }))),
]

/** What tells one text from every other: where it stands, and for a text without a card its English. */
const placeOf = text => JSON.stringify(text.sheet === 'Other' || text.sheet === 'Rulings'
  ? [text.sheet, text.text, text.english] : [text.sheet, text.id, text.card, text.text])
const placeOfRow = row => placeOf({ sheet: row.sheet, id: row.Id, card: row.Card, text: row.Text, english: row.English })

// ---- the line the builder takes, by this test's own reading of its order ----

const RANK = { official: 0, community: 1, machine: 2 }
const KIND = Object.fromEntries([...BIRD_FIELDS.map(([mine, kind]) => [`Birds\u0000${mine}`, kind]), ...BONUS_FIELDS.map(([mine, kind]) => [`Bonuses\u0000${mine}`, kind]),
  ...GOAL_FIELDS.map(([mine, kind]) => [`Goals\u0000${mine}`, kind]), ...FLAGS.map(flag => [`Birds\u0000${flag}`, 'flag'])])

/**
 * The line of `memory` that a row's text is built from. A card's text can have two lines, the
 * card's own and the plain one (which counts where it was typed in for the card, or for all): the
 * printed one is taken before a person's and a person's before a machine's, and of two of one kind
 * the card's own. A machine's line of a text that stays English is not built. A memory that a
 * translation run made names the English it was made against in its first line: there a printed
 * text that was typed in for another card with the same English counts too, after a person's line
 * and before a machine's.
 */
const lineOf = (memory, row, stays = new Set()) => {
  const kind = KIND[`${row.sheet}\u0000${row.Text}`]
  if (row.sheet === 'Other') return memory.get('ui', row.English)
  if (kind === 'flag') return memory.get('flag', row.Text, row.Card)
  if (row.sheet === 'Goals') return kind === 'goal.name' ? memory.get(kind, row.Card) : memory.get(kind, '', row.Card)
  const english = row.English ?? ''
  const own = memory.get(kind, english, row.Card)
  const plain = english ? memory.get(kind, english) : undefined
  const typedFor = plain && (!plain.on || plain.on.includes(row.Card))
  const shared = typeof memory.header.english === 'string'
  const rank = line => line === plain && !typedFor ? (RANK.community + RANK.machine) / 2 : RANK[line.from]
  return [own, plain && (typedFor || shared) ? plain : undefined]
    .filter(line => line && !line.orphan && !(line.from === 'machine' && stays.has(`${kind}\u0000${english}`)))
    .sort((one, other) => rank(one) - rank(other))[0]
}

const SAYS = { machine: [WRITTEN.machine], community: [WRITTEN.people], official: [WRITTEN.typed, WRITTEN.printed] }

/**
 * What a row's credit says after the name of who wrote its text: nothing, or the line's licence in one
 * bracket that opens after a space and closes at the credit's end. A licence can hold brackets of its
 * own ("… (single names; the publisher's own terms)"), so the bracket is followed to where it closes.
 */
const oneBracket = rest => {
  if (rest === '') return true
  if (!rest.startsWith(' (')) return false
  let depth = 0
  for (let at = 1; at < rest.length; at++) {
    if (rest[at] === '(') depth++
    else if (rest[at] === ')' && --depth === 0) return at === rest.length - 1
  }
  return false
}

/** Holds a row to a line: the text, who wrote it, the credit, the source, the reading and the kind. */
const holdsTo = (row, line, language, where) => {
  assert.ok(line, `${where}: no line of the memory is built into it`)
  const shown = line.kind === 'name' && line.from === 'community' && !fromWorkbook(line) ? asTitle(line.t, language) : line.t
  assert.equal(row.Translation, shown, `${where}: the text`)
  assert.equal(row['Written by'], line.from === 'official' ? fromWorkbook(line) ? WRITTEN.typed : WRITTEN.printed : SAYS[line.from][0], `${where}: who wrote it`)
  assert.equal(row.Credit, line.by ? line.licence ? `${line.by} (${line.licence})` : line.by : null, `${where}: the credit`)
  assert.equal(row.Source, line.source ?? null, `${where}: the source`)
  assert.equal(row['Read by a person'], line.read ? `yes: ${[line.read.by, line.read.on, line.read.issue ? `issue ${line.read.issue}` : ''].filter(Boolean).join(', ')}`
    : line.from === 'machine' ? 'no' : null, `${where}: whether a person read it`)
  assert.equal(row.Kind, line.kind, `${where}: the kind`)
}

// =============================================================================================
// every language of the list
// =============================================================================================

test('a workbook is made for every language of the list but the one the site is written in', () => {
  assert.ok(languages.length > 0, 'the list has languages beside the site\'s own')
  assert.deepEqual(languages.map(language => language.code), list.map(language => language.code).filter(code => code !== ENGLISH))
  // The site's own language is the one the app calls its default, and it has no memory to make a workbook of.
  assert.match(read('src/app/store/languages.ts'), new RegExp(`export const DEFAULT_LANGUAGE = '${ENGLISH}'`))
  assert.ok(list.some(language => language.code === ENGLISH))
  assert.ok(!fs.existsSync(path.join(at.memories, `${ENGLISH}.jsonl`)))
})

const made = new Map(languages.map(language => [language.code, served(site, language, at)]))
const rulingsFile = code => fs.existsSync(path.join(at.rulingsFiles, `${code}.json`)) ? JSON.parse(fs.readFileSync(path.join(at.rulingsFiles, `${code}.json`), 'utf8')) : undefined

test('every text of a built language file is a row of the language\'s workbook, once, and the workbook has no row more', () => {
  for (const { code } of languages) {
    const file = json(`src/assets/data/i18n/${code}.json`)
    const memory = Memory.load(path.join(at.memories, `${code}.jsonl`))
    const texts = textsOfFile(file, memory, rulingsFile(code))
    const rows = rowsOf(made.get(code).bytes)
    assert.ok(texts.length > 0, `${code}: the language file has texts`)
    // A flag that is left out of the count is the English card's own, letter for letter.
    for (const [id, entry] of Object.entries(file.birds))
      for (const flag of FLAGS)
        if (entry[flag] !== null && entry[flag] !== undefined && fromEnglishCard(memory, 'birds', entry, flag))
          assert.equal(entry[flag], site.birds.get(id)[flag], `${code}: ${flag} of ${entry['English name']} has no line and is the English card's`)
    assert.equal(rows.length, texts.length, `${code}: as many rows as the built files have texts`)
    assert.equal(made.get(code).rows, texts.length, `${code}: the maker's own count`)
    const byPlace = new Map(rows.map(row => [placeOfRow(row), row]))
    assert.equal(byPlace.size, rows.length, `${code}: no two rows are one text`)
    for (const text of texts) {
      const row = byPlace.get(placeOf(text))
      assert.ok(row, `${code}: no row for ${placeOf(text)}`)
      assert.equal(row.Translation, text.translation, `${code}: ${placeOf(text)}`)
    }
  }
})

test('a row\'s English text is the text of the English card, and a row of the interface is a row of the template', () => {
  for (const { code } of languages) {
    for (const row of rowsOf(made.get(code).bytes)) {
      const where = `${code}: ${placeOfRow(row)}`
      if (row.sheet === 'Birds' || row.sheet === 'Bonuses') {
        const card = (row.sheet === 'Birds' ? site.birds : site.bonuses).get(String(row.Id))
        assert.equal(row.Card, card[row.sheet === 'Birds' ? 'Common name' : 'Bonus card'], `${where}: the card's English name`)
        const theirs = [...BIRD_FIELDS, ...BONUS_FIELDS].find(([mine, kind]) => mine === row.Text && kind === KIND[`${row.sheet}\u0000${row.Text}`])?.[2] ?? row.Text
        assert.equal(row.English ?? '', typeof card[theirs] === 'string' && card[theirs].trim() ? card[theirs] : '', where)
      }
      if (row.sheet === 'Goals') assert.equal(row.Card, site.goals.get(String(row.Id)), where)
      if (row.sheet === 'Other') assert.ok(site.other.includes(row.English), where)
    }
  }
})

test('what a row says of who wrote its text is the built file\'s mark, and the line of the memory that the builder takes', () => {
  // The reading of what follows a credit, tried: no licence, a licence, a licence with a bracket of its own, and what is none of these.
  assert.deepEqual(['', ' (CC0)', ' (a (b) c)', ' (a) and (b)', ' (a', ' (a))', 'x (a)', ' a (b)'].map(oneBracket), [true, true, true, false, false, false, false, false])
  for (const { code } of languages) {
    const memory = Memory.load(path.join(at.memories, `${code}.jsonl`))
    const english = path.join(at.memories, `${code}.english.jsonl`)
    const stays = fs.existsSync(english) ? staysEnglish(fs.readFileSync(english, 'utf8')) : new Set()
    const rows = new Map(rowsOf(made.get(code).bytes).map(row => [placeOfRow(row), row]))
    const counted = Object.fromEntries(Object.values(WRITTEN).map(written => [written, 0]))
    for (const text of textsOfFile(json(`src/assets/data/i18n/${code}.json`), memory, rulingsFile(code))) {
      const row = rows.get(placeOf(text)), where = `${code}: ${placeOf(text)}`
      counted[row['Written by']]++
      // The built file: a machine's text and a person's are marked, and a card's text without a mark is printed.
      assert.equal(row['Written by'] === WRITTEN.machine, text.mark === 'machine', `${where}: a machine's text, by the file's mark`)
      if (text.mark === 'community') {
        assert.equal(row['Written by'], WRITTEN.people, `${where}: a person's text, by the file's mark`)
        // The credit, and after it the line's licence in one bracket where it has one; a licence can hold brackets of its own.
        const credited = row.Credit ?? ''
        assert.ok(credited.startsWith(text.credit) && oneBracket(credited.slice(text.credit.length)),
          `${where}: the credit of the file's mark is ${JSON.stringify(text.credit)}, and the row says ${JSON.stringify(credited)}`)
      }
      const marked = ['Birds', 'Bonuses', 'Rulings'].includes(text.sheet) && KIND[`${text.sheet}\u0000${text.text}`] !== 'flag'
      if (marked && !text.mark) assert.ok(SAYS.official.includes(row['Written by']), `${where}: a text without a mark is a printed one`)
      // The memory: the line the builder takes for the text.
      if (text.sheet !== 'Rulings') holdsTo(row, lineOf(memory, row, stays), code, where)
    }
    assert.deepEqual(counted, made.get(code).by, `${code}: the counts the maker gives`)
    // The first sheet says how many texts there are of each writer that the file has: "1 text", "25 texts", "1,980 texts".
    const about = aboutOf(made.get(code).bytes).join('\n')
    for (const [written, count] of Object.entries(counted))
      if (count || written !== WRITTEN.printed)
        assert.ok(about.includes(`${written} (${String(count).replace(/\B(?=(\d{3})+$)/g, ',')} ${count === 1 ? 'text' : 'texts'})`), `${code}: ${written}: ${count}`)
    assert.doesNotMatch(about, /\(1 texts\)|\b1 texts\b/, code)
  }
  assert.deepEqual([0, 1, 2, 1980].map(textsIn), ['0 texts', '1 text', '2 texts', '1,980 texts'])
})

test('the first sheet is in English and says what the marks mean, that a machine\'s text may be wrong and how a correction is sent', () => {
  for (const language of languages) {
    const { bytes } = made.get(language.code)
    assert.equal([...readWorkbook(bytes).keys()][0], ABOUT)
    const about = aboutOf(bytes).join('\n')
    assert.ok(about.includes(language.english), language.code)
    for (const written of [WRITTEN.typed, WRITTEN.people, WRITTEN.machine]) assert.ok(about.includes(written), `${language.code}: ${written}`)
    assert.match(about, /Every machine-made text may be wrong(, and so may a text that no native speaker has read)?\. When in doubt, the English text counts\./)
    assert.match(about, /How to send a correction/)
    assert.ok(about.includes(`"${SUGGEST}"`))
    assert.match(about, /what is sent there is public/)
    assert.match(about, /nothing reads it back/)
    // The form with the language alone filled in is one press away from the first sheet too.
    const files = unzip(bytes)
    assert.deepEqual([...linksOf(files, new Map(sheetParts(files)).get(ABOUT)).values()], [site_.correctionAddress({ language: language.code })])
  }
})

// ---- a text that came with the site's code ----

/** The files of `scripts`, one folder down, that hold translations by language: a JSON object with a `translations` block. */
const recordsOfTranslations = () => fs.readdirSync(path.join(root, 'scripts'), { withFileTypes: true }).filter(entry => entry.isDirectory())
  .flatMap(folder => fs.readdirSync(path.join(root, 'scripts', folder.name)).filter(name => name.endsWith('.json')).map(name => `scripts/${folder.name}/${name}`))
  .filter(file => {
    const text = read(file)
    if (!text.includes('"translations"')) return false
    const record = JSON.parse(text)
    return record && typeof record === 'object' && !Array.isArray(record) && typeof record.translations === 'object'
  }).sort()

test('the records of translations that came with the site\'s code are the ones the maker knows, and each note rests on the repository\'s words', () => {
  assert.deepEqual(recordsOfTranslations(), BROUGHT.map(one => one.record).sort(),
    'A record under scripts/ holds translations that a script writes into the translators\' workbooks, and BROUGHT of scripts/i18n/sheets.mjs '
    + 'does not list it (or lists one that is gone). A row with such a text says where the text is from: add the record with what the repository says of its translations.')
  for (const one of BROUGHT) {
    const about = json(one.record).translations.about
    assert.equal(typeof about, 'string', `${one.record}: its translations say what they are`)
    // A script writes them into empty cells and never over a translator's text: what the note says of the record.
    assert.match(about, /writes each into its workbook's Translated cell where that cell is empty, and never over a translator's text/, one.record)
    for (const [file, words] of one.rests) assert.ok(read(file).includes(words), `${file} no longer says ${JSON.stringify(words)}, which the note of ${one.record} rests on`)
    // "Made by machine" is said of a record's translations exactly where the record says it.
    assert.equal(/made by machine/.test(about), one.machine, `${one.record}: whether its translations were made by machine, by its own words`)
    assert.equal(/made by machine/.test(one.says), one.machine, one.record)
    assert.equal(/does not say who made/.test(one.says), !one.machine, one.record)
    assert.ok(broughtNote(one).includes(one.record) && broughtNote(one).endsWith(one.says))
  }
  // What the maker reads of them is the records' own blocks.
  assert.deepEqual(broughtAt(at).map(one => [one.record, one.translations]), BROUGHT.map(one => [one.record, json(one.record).translations]))
})

test('a text that is a record\'s own translation says so in its row, no other row does, and the first sheet counts such texts', () => {
  const records = BROUGHT.map(one => ({ ...one, translations: json(one.record).translations }))
  let noted = 0, byMachine = 0
  for (const { code } of languages) {
    // By this test's own reading: the texts of the built file's interface that a record has word for word.
    const other = json(`src/assets/data/i18n/${code}.json`).other
    const expected = new Map(Object.entries(other).filter(([, entry]) => entry.Translated !== null && entry.Translated !== undefined)
      .map(([label, entry]) => [label, records.find(one => one.translations[code]?.[label] === entry.Translated)]).filter(([, record]) => record))
    const rows = rowsOf(made.get(code).bytes)
    for (const row of rows) {
      const record = row.sheet === 'Other' ? expected.get(row.English) : undefined
      const where = `${code}: ${placeOfRow(row)}`
      if (record) {
        assert.equal(row.Note, broughtNote(record), where)
        // The memory's word for the line stays, and the note beside it says what else is known.
        assert.equal(row['Written by'], WRITTEN.people, where)
        assert.equal(row['Read by a person'], null, where)
      } else assert.ok(!String(row.Note ?? '').includes('word for word'), `${where}: a note of a record on a text that is none of its translations`)
    }
    assert.equal(rows.filter(row => String(row.Note ?? '').includes('word for word')).length, expected.size, code)
    assert.equal(made.get(code).brought, expected.size, `${code}: the count the maker gives`)
    const machine = [...expected.values()].filter(record => record.machine).length
    noted += expected.size
    byMachine += machine
    // The first sheet: how many of the texts "written by people" are such, how many of those a machine made, and that they may be wrong.
    const about = aboutOf(made.get(code).bytes).join('\n')
    if (expected.size) {
      assert.ok(expected.size > 1 && machine > 1, `${code}: the sentence is held here as it reads of several texts; the made-up language has it of one`)
      assert.ok(about.includes(`Of these, ${expected.size} are, word for word, translations that came with the site's code`), code)
      assert.ok(about.includes(`No native speaker has read them, and ${machine} of them were made by machine, by the record they come from.`), code)
      assert.ok(about.includes('so they are not among the machine-made texts below. The column "Note" says so in each such row.'), code)
      assert.ok(about.includes('Every machine-made text may be wrong, and so may a text that no native speaker has read.'), code)
      assert.ok(expected.size <= made.get(code).by[WRITTEN.people], code)
    } else {
      assert.doesNotMatch(about, /came with the site's code|no native speaker/i, code)
      assert.ok(about.includes('Every machine-made text may be wrong. When in doubt, the English text counts.'), code)
    }
    // No first sheet says that people wrote the labels: it says where they stand.
    assert.doesNotMatch(about, /that the translators wrote/, code)
  }
  // The records bring translations today, so the check above was of something.
  assert.ok(noted > 0 && byMachine > 0 && byMachine < noted, `${noted} texts of the records, ${byMachine} of them a machine's`)
})

test('the address in a row is the address the site\'s own button opens for that text', () => {
  let rows = 0
  for (const { code } of languages) {
    for (const row of rowsOf(made.get(code).bytes)) {
      rows++
      assert.equal(row.Correction, SUGGEST)
      const current = row.Translation
      // What the note on a card's texts hands the form: the language, the card's English name, its id, the field and the text shown.
      // A ruling's row is told what the note beside a translated ruling hands it (the site's own `rulingCorrection`), by the id its
      // row names; a heading has no button on the site, and its row says that it is one, with its words as that function reads them.
      const ruling = row.sheet === 'Rulings' ? site_.rulingCorrection(code, String(row.Card).replace(/^Ruling /, ''), row.English, row.Translation) : undefined
      if (ruling && row.Text === 'Ruling') assert.match(String(row.Card), /^Ruling \S+$/, `${code}: ${placeOfRow(row)}: the row names one ruling`)
      const told = row.sheet === 'Birds' || row.sheet === 'Bonuses' ? { language: code, title: row.Card, card: row.Id, field: row.Text, current }
        : row.sheet === 'Goals' ? { language: code, title: row.Card, card: `goal ${row.Id}`, field: row.Text, current }
          : ruling ? row.Text === 'Heading' ? { language: code, title: `Ruling heading: ${site_.beginning(row.English)}`, field: 'Heading of a ruling', current: ruling.current } : ruling
            : { language: code, title: site_.beginning(row.English), field: 'A word of the site', current }
      assert.equal(row.address, site_.correctionAddress(told), `${code}: ${placeOfRow(row)}`)
      assert.ok(row.address.length < site_.ADDRESS_LIMIT)
    }
  }
  assert.ok(rows > 0)
})

test('the maker\'s copy of the form\'s address is the site\'s, whatever it is told', () => {
  const texts = ['', 'x', 'Zzz [forest] <b>fett</b> & "so"', 'アボットカツオドリ #1 + 2 = 100%?\nx', 'ก'.repeat(300), `it's (a) *star*!`, 'x'.repeat(1900), 'x'.repeat(5000)]
  for (const current of texts) {
    for (const about of [{ language: 'zz' }, { language: 'zz-Zzzz', title: 'A (card\'s) name', card: 12, field: 'Power text' }, { language: 'zz', title: 'Ruling 1', card: 'ruling 1', field: 'x y' }])
      assert.equal(correctionAddress({ ...about, current }), site_.correctionAddress({ ...about, current }), JSON.stringify([about, current.slice(0, 20)]))
    assert.equal(beginning(current), site_.beginning(current))
  }
  assert.equal(beginning('<b>Bold</b> words and a <span applink="/card/12">link</span>  to   a card.'), 'Bold words and a link to a card.')
})

// =============================================================================================
// a made-up language
// =============================================================================================

const ZZ = { code: 'zz', name: 'Zzzisch', english: 'Zzzish', dir: 'ltr', state: 'listed' }
const typed = sheet => ({ from: 'official', source: `i18n/${ZZ.code}.xlsx, sheet ${sheet}: printed edition, typed in by a player` })
const machine = { from: 'machine', by: 'a model', run: 'a run', glossary: 1 }
const people = by => ({ from: 'community', by })

const memoryOf = (lines, header = { parameters: { 'Show bonus cards match symbols': { Value: false } } }) => {
  const memory = new Memory({ site: 'wingsearch', language: ZZ.code, ...header })
  for (const line of lines) {
    const key = `${line.kind}\u0000${line.en}\u0000${line.ctx ?? ''}`
    assert.ok(!memory.lines.has(key), `the example has ${line.kind} ${line.en} once`)
    memory.lines.set(key, line)
  }
  // What is built is built from the memory as its file holds it.
  return Memory.parse(memory.text())
}

const english = name => [...site.birds.values()].find(card => card['Common name'] === name)
// Four cards that print one English power text, and the cards that print it with them.
const [sharedPower, sharing] = (() => {
  const [key, cards] = [...site.cardsWith].find(([one, all]) => one.startsWith('power\u0000') && all.length >= 4)
  return [key.split('\u0000')[1], cards]
})()
const [first, second, third, fourth] = sharing
const bonus = [...site.bonuses.values()].find(card => card.VP && card.Condition)
const [goalId, goal] = [...site.goals][0]
const general = Object.values(json('src/assets/data/general.json')).filter(ruling => ruling.name)
const [one, two, three] = general

const LINES = [
  { kind: 'name', en: first, t: 'Gedruckter Name', ...typed('Birds') },
  { kind: 'name', en: second, t: 'name von leuten', ...people('Wikidata'), licence: 'CC0' },
  { kind: 'name', en: third, t: 'Maschinenname', ...machine, read: { by: 'a reader', on: '2026-12-01', issue: 31 } },
  // One power for every card that prints it, by a machine, and the printed one where it was typed in for a card.
  { kind: 'power', en: sharedPower, t: 'Maschinentext', ...machine },
  { kind: 'power', en: sharedPower, ctx: first, t: 'Gedruckter Text', ...typed('Birds') },
  { kind: 'flavor', en: english(first)['Flavor text'], t: 'Vom Verlag', from: 'official', source: 'the publisher\'s page of the edition' },
  { kind: 'flavor', en: english(third)['Flavor text'], t: 'Von einer Leserin', ...people('a reader'), issue: 12, was: 'An earlier English text.', check: true },
  { kind: 'flavor', en: english(fourth)['Flavor text'], t: 'Zweimal gelesen', ...machine, mcheck: 'the same meaning' },
  // Never built: a text whose English no card has any more, and a machine's line of a text that stays English.
  { kind: 'flavor', en: 'A text that no card prints any more.', t: 'Verwaist', ...machine, orphan: true },
  { kind: 'flavor', en: english(second)['Flavor text'], t: 'Bleibt englisch', ...machine },
  { kind: 'flag', en: FLAGS[0], ctx: first, t: 'X', ...typed('Birds') },
  { kind: 'bonus.name', en: bonus['Bonus card'], t: 'Bonuskarte', ...typed('Bonuses') },
  // The card's own line: other bonus cards print the same points.
  { kind: 'bonus.vp', en: bonus.VP, ctx: bonus['Bonus card'], t: '=1+1 [point]', ...machine },
  { kind: 'goal.name', en: goal, t: 'Ein Ziel', ...typed('Goals') },
  { kind: 'goal.condition', en: '', ctx: goal, t: 'Eine Bedingung', ...typed('Goals') },
  { kind: 'ui', en: 'GAME END', t: 'SPIELENDE', ...typed('Other') },
  { kind: 'ui', en: 'Reset', t: 'Zurück', ...people('the translators of the workbook'), source: `i18n/${ZZ.code}.xlsx, sheet Other: a label of the site, not printed on a card` },
  { kind: 'ui', en: 'Language', t: 'Sprache', ...machine },
]
const RULINGS = [
  { kind: 'ruling.general', en: one.text, id: one.id, t: 'Zzz von einer Maschine', ...machine },
  { kind: 'ruling.general', en: two.text, id: two.id, t: 'Zzz von Leuten', ...people('a reader'), issue: 7 },
  { kind: 'ruling.general', en: three.text, id: three.id, t: 'Zzz aus dem Regelheft', from: 'official', source: 'the rulebook of the edition' },
  { kind: 'ruling.heading', en: one.name, t: 'Zzz Kopf', ...machine },
]
const rulingsOf = lines => {
  const memory = new Memory({ site: 'wingsearch', language: ZZ.code, part: 'rulings' })
  for (const line of lines) memory.lines.set(`${line.kind}\u0000${line.en}\u0000${line.ctx ?? ''}`, line)
  return Memory.parse(memory.text())
}
const STAYS = staysEnglish(JSON.stringify({ kind: 'flavor', en: english(second)['Flavor text'] }))
const ALIGNED = [{ language: ZZ.code, card: bonus.id, field: 'VP', line: '=1+1 [point]' }]

const madeUp = (lines = LINES, more = {}) => {
  const texts = textsOf(site, memoryOf(lines), { stays: STAYS, rulings: rulingsOf(RULINGS), aligned: ALIGNED, ...more })
  const sheets = sheetsOf(ZZ, texts)
  return { texts, sheets, bytes: workbookBytes(sheets) }
}

test('a made-up language: a text of every writer is a row that says so, and a text that is not built is no row', () => {
  const rows = rowsOf(madeUp().bytes)
  const row = (sheet, card, text) => {
    const found = rows.filter(one => one.sheet === sheet && one.Card === card && one.Text === text)
    assert.equal(found.length, 1, `${sheet}, ${card}, ${text}: ${found.length} rows`)
    const { Id, English, Translation, Credit, Source, Note, Kind } = found[0]
    return { Id, English, Translation, by: found[0]['Written by'], Credit, Source, read: found[0]['Read by a person'], Note, Kind }
  }
  const id = name => english(name).id
  // Printed, typed into the workbook by a player.
  assert.deepEqual(row('Birds', first, 'Common name'), { Id: id(first), English: first, Translation: 'Gedruckter Name', by: 'typed in by a player from the printed edition',
    Credit: null, Source: typed('Birds').source, read: null, Note: null, Kind: 'name' })
  // By people: the credit with its licence. The name has the capital the site shows it with.
  assert.deepEqual(row('Birds', second, 'Common name'), { Id: id(second), English: second, Translation: 'Name von leuten', by: 'written by people',
    Credit: 'Wikidata (CC0)', Source: null, read: null, Note: null, Kind: 'name' })
  // By a machine, and read by a person since.
  assert.deepEqual(row('Birds', third, 'Common name'), { Id: id(third), English: third, Translation: 'Maschinenname', by: 'machine-made',
    Credit: 'a model', Source: null, read: 'yes: a reader, 2026-12-01, issue 31', Note: null, Kind: 'name' })
  // The machine's power on every card that prints its English, but for the card the printed one was typed in for.
  assert.deepEqual(row('Birds', first, 'Power text'), { Id: id(first), English: sharedPower, Translation: 'Gedruckter Text', by: 'typed in by a player from the printed edition',
    Credit: null, Source: typed('Birds').source, read: null, Note: null, Kind: 'power' })
  for (const card of sharing.slice(1))
    assert.deepEqual(row('Birds', card, 'Power text'), { Id: id(card), English: sharedPower, Translation: 'Maschinentext', by: 'machine-made',
      Credit: 'a model', Source: null, read: 'no', Note: null, Kind: 'power' })
  // The publisher's own text from somewhere else than a workbook.
  assert.deepEqual(row('Birds', first, 'Flavor text'), { Id: id(first), English: english(first)['Flavor text'], Translation: 'Vom Verlag',
    by: 'from the printed edition or the publisher\'s rules', Credit: null, Source: 'the publisher\'s page of the edition', read: null, Note: null, Kind: 'flavor' })
  // A reader's correction that was made from an earlier English text, and a machine's line that a machine read again.
  assert.deepEqual(row('Birds', third, 'Flavor text'), { Id: id(third), English: english(third)['Flavor text'], Translation: 'Von einer Leserin', by: 'written by people',
    Credit: 'a reader', Source: null, read: null, Note: 'Made from an earlier English text. A person is still to confirm it.', Kind: 'flavor' })
  assert.deepEqual(row('Birds', fourth, 'Flavor text'), { Id: id(fourth), English: english(fourth)['Flavor text'], Translation: 'Zweimal gelesen', by: 'machine-made',
    Credit: 'a model', Source: null, read: 'no', Note: 'A second reading by a machine: the same meaning', Kind: 'flavor' })
  // A flag is a text of its card: whether the bird counts for a bonus card by its name in the language.
  assert.deepEqual(row('Birds', first, FLAGS[0]), { Id: id(first), English: english(first)[FLAGS[0]] ?? null, Translation: 'X', by: 'typed in by a player from the printed edition',
    Credit: null, Source: typed('Birds').source, read: null, Note: null, Kind: 'flag' })
  // A bonus card, with a line whose numbers a script set to the English card's.
  assert.deepEqual(row('Bonuses', bonus['Bonus card'], 'Name'), { Id: bonus.id, English: bonus['Bonus card'], Translation: 'Bonuskarte', by: 'typed in by a player from the printed edition',
    Credit: null, Source: typed('Bonuses').source, read: null, Note: null, Kind: 'bonus.name' })
  assert.deepEqual(row('Bonuses', bonus['Bonus card'], 'VP'), { Id: bonus.id, English: bonus.VP, Translation: '=1+1 [point]', by: 'machine-made', Credit: 'a model', Source: null, read: 'no',
    Note: 'A script set the numbers of this line to the English card\'s. No printed card of the language was read for it.', Kind: 'bonus.vp' })
  // A goal: the site shows none, and its texts are rows all the same.
  assert.deepEqual(row('Goals', goal, 'Name'), { Id: Number(goalId), English: goal, Translation: 'Ein Ziel', by: 'typed in by a player from the printed edition',
    Credit: null, Source: typed('Goals').source, read: null, Note: null, Kind: 'goal.name' })
  assert.deepEqual(row('Goals', goal, 'Condition'), { Id: Number(goalId), English: null, Translation: 'Eine Bedingung', by: 'typed in by a player from the printed edition',
    Credit: null, Source: typed('Goals').source, read: null, Note: null, Kind: 'goal.condition' })
  // The interface: a word printed on a card, a label the translators wrote, a machine's.
  const word = label => rows.filter(one => one.sheet === 'Other' && one.English === label).map(one => [one.Card, one.Text, one.Translation, one['Written by'], one.Credit])
  assert.deepEqual(word('GAME END'), [['Printed on a card or a box', 'Interface', 'SPIELENDE', 'typed in by a player from the printed edition', null]])
  assert.deepEqual(word('Reset'), [['The site\'s own pages', 'Interface', 'Zurück', 'written by people', 'the translators of the workbook']])
  assert.deepEqual(word('Language'), [['The site\'s own pages', 'Interface', 'Sprache', 'machine-made', 'a model']])
  // The rulings, by who translated each.
  const ruling = text => rows.filter(one => one.sheet === 'Rulings' && one.English === text).map(one => [one.Card, one.Text, one.Translation, one['Written by'], one.Credit, one.Source, one.Kind])
  assert.deepEqual(ruling(one.text), [[`Ruling ${one.id}`, 'Ruling', 'Zzz von einer Maschine', 'machine-made', 'a model', null, 'ruling.general']])
  assert.deepEqual(ruling(two.text), [[`Ruling ${two.id}`, 'Ruling', 'Zzz von Leuten', 'written by people', 'a reader', null, 'ruling.general']])
  assert.deepEqual(ruling(three.text), [[`Ruling ${three.id}`, 'Ruling', 'Zzz aus dem Regelheft', 'from the printed edition or the publisher\'s rules', null, 'the rulebook of the edition', 'ruling.general']])
  assert.deepEqual(ruling(one.name), [['Official rulings', 'Heading', 'Zzz Kopf', 'machine-made', 'a model', null, 'ruling.heading']])
  // And nothing else: the orphan, the text that stays English and the machine's power where a printed one stands are no rows.
  assert.equal(rows.length, 3 + sharing.length + 3 + 1 + 2 + 2 + 3 + 4)
  for (const gone of ['Verwaist', 'Bleibt englisch']) assert.ok(!rows.some(one => one.Translation === gone), gone)
  assert.equal(rows.filter(one => one.Translation === 'Maschinentext').length, sharing.length - 1)
  // The parameters are settings and no texts.
  assert.ok(!rows.some(one => /Show bonus cards/.test(JSON.stringify(one))))
})

test('a made-up language: a label that a made-up record brought says so, and a label that was worded anew, a machine\'s and a printed one do not', () => {
  const label = (rows, english) => rows.filter(one => one.sheet === 'Other' && one.English === english).map(one => [one.Translation, one['Written by'], one.Note])
  const record = (translations, machine = true) => ({ record: 'scripts/zz/strings.json', machine,
    says: machine ? 'That file says that a machine made them.' : 'That file does not say who made them.', translations: { [ZZ.code]: translations, yy: { Reset: 'Zurück' } } })
  const noteOf = one => `This is, word for word, the translation that the site's file ${one.record} holds for this text. `
    + `A script writes that file's translations into empty cells of the translators' workbook. ${one.says}`
  // The record has the text of all three labels: only the one that the memory has as the translators' own is its row.
  const all = record({ Reset: 'Zurück', Language: 'Sprache', 'GAME END': 'SPIELENDE' })
  assert.equal(broughtNote(all), noteOf(all))
  const withIt = madeUp(LINES, { brought: [all] })
  const rows = rowsOf(withIt.bytes)
  assert.deepEqual(label(rows, 'Reset'), [['Zurück', WRITTEN.people, noteOf(all)]])
  assert.deepEqual(label(rows, 'Language'), [['Sprache', WRITTEN.machine, null]])
  assert.deepEqual(label(rows, 'GAME END'), [['SPIELENDE', WRITTEN.typed, null]])
  assert.equal(rows.filter(row => String(row.Note ?? '').includes('word for word')).length, 1)
  // The first sheet, of one such text, and of one that the record does not call a machine's.
  const about = aboutOf(withIt.bytes).join('\n')
  assert.ok(about.includes(`${WRITTEN.people} (4 texts)`), about)
  assert.ok(about.includes('Of these, 1 is, word for word, a translation that came with the site\'s code: a script writes such a text into an empty cell of the translators\' workbook. '
    + 'No native speaker has read it, and it was made by machine, by the record it comes from. '
    + 'The site\'s files count it with the translators\' texts, so it is not among the machine-made texts below. The column "Note" says so in each such row.'), about)
  const unsaid = record({ Reset: 'Zurück' }, false)
  const aboutUnsaid = aboutOf(madeUp(LINES, { brought: [unsaid] }).bytes).join('\n')
  assert.ok(aboutUnsaid.includes('No native speaker has read it. The site\'s files count it with the translators\' texts'), aboutUnsaid)
  assert.deepEqual(label(rowsOf(madeUp(LINES, { brought: [unsaid] }).bytes), 'Reset'), [['Zurück', WRITTEN.people, noteOf(unsaid)]])
  // A label that a translator has worded anew is no longer the record's, and neither is one of another language's block.
  for (const other of [record({ Reset: 'Zurücksetzen' }), record({}), { ...all, translations: { yy: all.translations[ZZ.code] } }]) {
    const without = madeUp(LINES, { brought: [other] })
    assert.deepEqual(label(rowsOf(without.bytes), 'Reset'), [['Zurück', WRITTEN.people, null]])
    assert.doesNotMatch(aboutOf(without.bytes).join('\n'), /came with the site's code|no native speaker/i)
  }
  // Several texts of a record, one of them a machine's by its record.
  const second = { ...record({ Language: 'Sprache' }, false), record: 'scripts/zz/more.json' }
  const both = madeUp(LINES.map(line => line.en === 'Language' ? { ...line, ...people('the translators of the workbook'), source: `i18n/${ZZ.code}.xlsx, sheet Other`, run: undefined, glossary: undefined } : line),
    { brought: [record({ Reset: 'Zurück' }), second] })
  assert.ok(aboutOf(both.bytes).join('\n').includes('Of these, 2 are, word for word, translations that came with the site\'s code: a script writes such a text into an empty cell of the translators\' workbook. '
    + 'No native speaker has read them, and 1 of them was made by machine, by the record it comes from. '
    + 'The site\'s files count them with the translators\' texts, so they are not among the machine-made texts below.'))
  assert.deepEqual(label(rowsOf(both.bytes), 'Language'), [['Sprache', WRITTEN.people, noteOf(second)]])
  // Without a record the workbook is the one it always was.
  assert.ok(madeUp().bytes.equals(madeUp(LINES, { brought: [] }).bytes))
  // One text of a writer is "1 text".
  const one = aboutOf(madeUp(LINES.filter(line => line.from !== 'community' || line.en === 'Reset'), { rulings: undefined }).bytes).join('\n')
  assert.ok(one.includes(`${WRITTEN.people} (1 text): not printed`), one)
  assert.doesNotMatch(one, /1 texts/)
})

test('a made-up language: the rows are the texts of the file the builder makes, and the address of a ruling\'s row is the site\'s', async () => {
  const { build, dump } = await import('../scripts/i18n/build.mjs')
  const { buildRulings } = await import('../scripts/i18n/rulings.mjs')
  const file = JSON.parse(dump(build(site, memoryOf(LINES), { stays: STAYS }).file))
  const rulings = JSON.parse(dump(buildRulings(rulingsOf(RULINGS), STAYS).file))
  const memory = memoryOf(LINES)
  const texts = textsOfFile(file, memory, rulings)
  const rows = rowsOf(madeUp().bytes)
  assert.deepEqual(rows.map(placeOfRow).sort(), texts.map(placeOf).sort())
  for (const text of texts) {
    const row = rows.find(one => placeOfRow(one) === placeOf(text))
    assert.equal(row.Translation, text.translation)
    assert.equal(row['Written by'] === WRITTEN.machine, text.mark === 'machine', placeOf(text))
    assert.equal(row['Written by'] === WRITTEN.people && text.sheet !== 'Other', text.mark === 'community', placeOf(text))
    if (text.sheet !== 'Rulings') holdsTo(row, lineOf(memory, row, STAYS), ZZ.code, placeOf(text))
  }
  // All three kinds are in it, and the fourth, which no language of the list has today.
  assert.deepEqual([...new Set(rows.map(row => row['Written by']))].sort(), Object.values(WRITTEN).sort())
  for (const line of RULINGS.filter(line => line.kind !== 'ruling.heading')) {
    const row = rows.find(one => one.sheet === 'Rulings' && one.English === line.en)
    assert.equal(row.address, site_.correctionAddress(site_.rulingCorrection(ZZ.code, line.id, line.en, line.t)))
  }
})

test('a made-up language: a flag that a bird has from the English card is in the built file and is no row', async () => {
  const { build, dump } = await import('../scripts/i18n/build.mjs')
  // A bird that counts for one of the four bonus cards in English, and that the made-up workbook says nothing of.
  const outside = [...site.birds.values()].find(card => FLAGS.some(flag => typeof card[flag] === 'string' && card[flag].trim())
    && !sharing.includes(card['Common name']) && !LINES.some(line => line.en === card['Common name'] || line.ctx === card['Common name']))
  assert.ok(outside, 'a bird with a flag on its English card')
  const name = outside['Common name']
  const flags = FLAGS.filter(flag => typeof outside[flag] === 'string' && outside[flag].trim())
  const lines = [...LINES, { kind: 'name', en: name, t: 'Maschinenvogel', ...machine }]
  // The built file: the bird has an entry for its name, and with it the English card's flags.
  const entry = JSON.parse(dump(build(site, memoryOf(lines), { stays: STAYS }).file)).birds[outside.id]
  assert.equal(entry['Common name'], 'Maschinenvogel')
  for (const flag of FLAGS) assert.equal(entry[flag], flags.includes(flag) ? outside[flag] : null, flag)
  // The workbook: the name is a row, by a machine, and none of those flags is.
  const rows = rowsOf(madeUp(lines).bytes).filter(row => row.sheet === 'Birds' && row.Card === name)
  assert.deepEqual(rows.map(row => [row.Text, row['Written by']]), [['Common name', WRITTEN.machine]])
  // A flag of the workbook is still a row, and with one of its own the bird has no flag of the English card's.
  const own = [...lines, { kind: 'flag', en: flags[0], ctx: name, t: 'X', ...typed('Birds') }]
  const typedIn = JSON.parse(dump(build(site, memoryOf(own), { stays: STAYS }).file)).birds[outside.id]
  for (const flag of FLAGS) assert.equal(typedIn[flag], flag === flags[0] ? 'X' : null, flag)
  assert.deepEqual(rowsOf(madeUp(own).bytes).filter(row => row.sheet === 'Birds' && row.Card === name).map(row => [row.Text, row['Written by']]).sort(),
    [['Common name', WRITTEN.machine], [flags[0], WRITTEN.typed]].sort())
  // Without the bird's line nothing of it is in the file, as before.
  assert.equal(JSON.parse(dump(build(site, memoryOf(LINES), { stays: STAYS }).file)).birds[outside.id], undefined)
})

test('a made-up language that a translation run has gone through: a printed text typed in for one card is a row of every card that prints its English, and says so', () => {
  // The printed power, typed in for the first of the cards that print it, and no line of anybody else for it.
  const lines = [...LINES.filter(line => line.kind !== 'power'), { kind: 'power', en: sharedPower, t: 'Gedruckter Text', ...typed('Birds'), on: [first] }]
  const powers = memory => rowsOf(workbookBytes(sheetsOf(ZZ, textsOf(site, memory, { stays: STAYS, rulings: rulingsOf(RULINGS), aligned: ALIGNED }))))
    .filter(row => row.sheet === 'Birds' && row.Text === 'Power text')
  // A memory that is its workbook's: the card the text was typed in for, and no other.
  assert.deepEqual(powers(memoryOf(lines)).map(row => [row.Card, row.Translation, row.Note]), [[first, 'Gedruckter Text', null]])
  // A run's memory names the English it was made against, and the builder then gives the text to every card that prints it.
  const run = { english: 'the commit of the English the run was made against', parameters: { 'Show bonus cards match symbols': { Value: false } } }
  const memory = memoryOf(lines, run)
  assert.equal(memory.header.english, run.english)
  const rows = powers(memory)
  assert.deepEqual(rows.map(row => row.Card).sort(), [...sharing].sort())
  for (const row of rows) {
    assert.equal(row.Translation, 'Gedruckter Text', row.Card)
    assert.equal(row['Written by'], WRITTEN.typed, row.Card)
    assert.equal(row.Note, row.Card === first ? null : 'Typed in for another card that prints the same English text.', row.Card)
    holdsTo(row, lineOf(memory, row, STAYS), ZZ.code, row.Card)
  }
  // A person's line for one of those cards stands before the shared text, and a machine's after it.
  const more = memoryOf([...lines, { kind: 'power', en: sharedPower, ctx: second, t: 'Von Leuten', ...people('a reader') },
    { kind: 'power', en: sharedPower, ctx: third, t: 'Maschinentext', ...machine }], run)
  const by = Object.fromEntries(powers(more).map(row => [row.Card, row]))
  assert.deepEqual([by[second].Translation, by[second]['Written by']], ['Von Leuten', WRITTEN.people])
  assert.deepEqual([by[third].Translation, by[third]['Written by'], by[third].Note], ['Gedruckter Text', WRITTEN.typed, 'Typed in for another card that prints the same English text.'])
  for (const row of Object.values(by)) holdsTo(row, lineOf(more, row, STAYS), ZZ.code, row.Card)
})

test('a mark that is not its line\'s is refused: the maker stops where the file and the memory say two things', () => {
  // The fault: a text that the built file marks as a machine's, of which the memory then says that people wrote it.
  // The builder and the maker read the same lines, so the test makes a line that answers the builder one way and the
  // maker another: a machine's while the builder runs (the maker listens to the builder just then), people's after.
  const twoFaced = (memory, wanted) => {
    const [key, line] = [...memory.lines].find(([, one]) => wanted(one))
    memory.lines.set(key, Object.defineProperty({ ...line }, 'from', { enumerable: true, get: () => lineTaken.heard ? 'machine' : 'community' }))
    return line
  }
  const ofACard = memoryOf(LINES)
  const power = twoFaced(ofACard, line => line.from === 'machine' && line.kind === 'power')
  assert.throws(() => textsOf(site, ofACard, { stays: STAYS }),
    new RegExp(`${ZZ.code}: Power text of .* is marked as machine and was built from a line that is community`), power.en)
  const ofTheSite = memoryOf(LINES)
  const word = twoFaced(ofTheSite, line => line.from === 'machine' && line.kind === 'ui')
  assert.throws(() => textsOf(site, ofTheSite, { stays: STAYS }), /the interface's .* is marked otherwise than its line/, word.en)
  // As the memory is, the maker goes through, and it leaves the builder's ear as it found it.
  assert.doesNotThrow(() => textsOf(site, memoryOf(LINES), { stays: STAYS }))
  assert.equal(lineTaken.heard, undefined)
  // What a row says of a line is said in one place, and it says each kind of line by its own words.
  assert.equal(writtenBy({ from: 'machine' }), WRITTEN.machine)
  assert.equal(writtenBy({ from: 'community', by: 'x' }), WRITTEN.people)
  assert.equal(writtenBy({ from: 'official', source: `i18n/${ZZ.code}.xlsx, sheet Birds` }), WRITTEN.typed)
  assert.equal(writtenBy({ from: 'official', source: 'a rulebook' }), WRITTEN.printed)
})

// =============================================================================================
// the bytes
// =============================================================================================

test('the same input gives the same bytes: twice here, and in another process', t => {
  const folder = scratch(t), other = scratch(t)
  const once = run({ at, out: folder })
  assert.deepEqual(Object.values(once.result).map(one => one.same), languages.map(() => false), 'the first run writes every file')
  assert.deepEqual(fs.readdirSync(folder).sort(), languages.map(language => `${language.code}.xlsx`).sort())
  const twice = run({ at, out: folder, check: true })
  assert.deepEqual(Object.values(twice.result).map(one => one.same), languages.map(() => true), 'the second finds each as it makes it')
  assert.deepEqual(twice.strangers, [])
  for (const { code } of languages) assert.ok(fs.readFileSync(path.join(folder, `${code}.xlsx`)).equals(made.get(code).bytes), code)
  // The command, in a process of its own.
  const command = spawnSync(process.execPath, [path.join(root, 'scripts', 'i18n', 'sheets.mjs'), '--out', other], { encoding: 'utf8' })
  assert.equal(command.status, 0, command.stderr)
  for (const { code } of languages) assert.ok(fs.readFileSync(path.join(other, `${code}.xlsx`)).equals(made.get(code).bytes), `${code}, made by the command`)
  // Nothing in a file says when it was made: every entry of the zip has the one date a zip can always name.
  for (const { code } of languages) {
    const bytes = made.get(code).bytes
    for (let offset = bytes.indexOf(Buffer.from('PK\u0001\u0002', 'latin1')); offset !== -1; offset = bytes.indexOf(Buffer.from('PK\u0001\u0002', 'latin1'), offset + 4))
      assert.deepEqual([bytes.readUInt16LE(offset + 12), bytes.readUInt16LE(offset + 14)], [0, 0x21], `${code}: the time and the date of an entry`)
  }
})

test('the command checks a folder: a changed workbook and a file that is no language\'s are named, and nothing is written', t => {
  const folder = scratch(t)
  run({ at, out: folder })
  const [{ code }] = languages
  const file = path.join(folder, `${code}.xlsx`)
  fs.writeFileSync(file, Buffer.concat([fs.readFileSync(file), Buffer.from('x')]))
  fs.writeFileSync(path.join(folder, 'left-over.xlsx'), 'x')
  const before = fs.readFileSync(file)
  const command = spawnSync(process.execPath, [path.join(root, 'scripts', 'i18n', 'sheets.mjs'), '--out', folder, '--check'], { encoding: 'utf8' })
  assert.equal(command.status, 1)
  assert.match(command.stderr, new RegExp(`${code}\\.xlsx is not the workbook that is made of the memory`))
  assert.match(command.stderr, /left-over\.xlsx is no workbook of a language of i18n\/languages\.json/)
  assert.ok(fs.readFileSync(file).equals(before), '--check writes nothing')
  // A folder that is no built site is not written into.
  const empty = scratch(t)
  const nowhere = spawnSync(process.execPath, [path.join(root, 'scripts', 'i18n', 'sheets.mjs'), empty], { encoding: 'utf8' })
  assert.equal(nowhere.status, 1)
  assert.match(nowhere.stderr, /holds no built site/)
  assert.deepEqual(fs.readdirSync(empty), [])
})

test('a workbook is made of the list as it is: a language more is a workbook more, and a language without a memory stops the maker', t => {
  // A copy of the workbooks' folder with a list of its own: one language of the repository's and one that is made up.
  const folder = scratch(t), out = scratch(t)
  const [{ code }] = languages
  fs.mkdirSync(path.join(folder, 'tm'))
  for (const name of ['template.xlsx', `${code}.xlsx`, 'aligned-with-english.json'].filter(name => fs.existsSync(path.join(at.workbooks, name))))
    fs.copyFileSync(path.join(at.workbooks, name), path.join(folder, name))
  // The language's memory as the repository has it: its texts, and where it has them its rulings and the texts that stay English.
  for (const name of [`${code}.jsonl`, `${code}.rulings.jsonl`, `${code}.english.jsonl`].filter(name => fs.existsSync(path.join(at.memories, name))))
    fs.copyFileSync(path.join(at.memories, name), path.join(folder, 'tm', name))
  fs.writeFileSync(path.join(folder, 'tm', `${ZZ.code}.jsonl`), memoryOf(LINES).text())
  fs.writeFileSync(path.join(folder, 'tm', `${ZZ.code}.rulings.jsonl`), rulingsOf(RULINGS).text())
  fs.writeFileSync(path.join(folder, 'tm', `${ZZ.code}.english.jsonl`), `${JSON.stringify({ kind: 'flavor', en: english(second)['Flavor text'] })}\n`)
  const mine = { ...at, workbooks: folder, memories: path.join(folder, 'tm') }
  fs.writeFileSync(path.join(folder, 'languages.json'), JSON.stringify([list.find(language => language.code === code), list.find(language => language.code === ENGLISH), ZZ]))
  const { result } = run({ at: mine, out })
  assert.deepEqual(Object.keys(result), [code, ZZ.code])
  assert.deepEqual(fs.readdirSync(out).sort(), [`${code}.xlsx`, `${ZZ.code}.xlsx`].sort())
  assert.ok(fs.readFileSync(path.join(out, `${code}.xlsx`)).equals(made.get(code).bytes))
  // The made-up language's has the sheet of its rulings, and its counts.
  assert.deepEqual(result[ZZ.code].sheets, [ABOUT, 'Birds', 'Bonuses', 'Goals', 'Other', 'Rulings'])
  assert.equal(result[ZZ.code].by[WRITTEN.machine], rowsOf(fs.readFileSync(path.join(out, `${ZZ.code}.xlsx`))).filter(row => row['Written by'] === WRITTEN.machine).length)
  assert.ok(result[ZZ.code].by[WRITTEN.machine] > 0 && result[ZZ.code].by[WRITTEN.people] > 0 && result[ZZ.code].by[WRITTEN.typed] > 0)
  assert.ok(aboutOf(fs.readFileSync(path.join(out, `${ZZ.code}.xlsx`))).join('\n').includes('and Rulings for the translated rulings'))
  // A language of the list that has no memory is no silent gap.
  fs.writeFileSync(path.join(folder, 'languages.json'), JSON.stringify([ZZ, { ...ZZ, code: 'yy' }]))
  assert.throws(() => run({ at: mine, out }), /yy is a language of i18n\/languages\.json and has no memory/)
})

// ---- texts that a spreadsheet could take for something else ----

const AWKWARD = ['=1+1', '+49 30 12345', '-5 [point]', '@name', '=HYPERLINK("https://example.invalid","x")', 'two\nlines', '[forest] <b>bold</b> & <i applink="/card/2">a link</i>',
  ' a space before and after ', '"quoted" \'and\' so', 'a\ttab', '日本語 ё ї ū 𝄞', 'TRUE', '12', '1e5', '0012']

test('a text is a text in its cell and never a formula, whatever it begins with', () => {
  const lines = AWKWARD.map((t, index) => ({ kind: 'flavor', en: [...site.birds.values()].filter(card => card['Flavor text'])[index]['Flavor text'], t, ...machine }))
  const { bytes } = madeUp(lines, { rulings: undefined, stays: new Set() })
  const rows = rowsOf(bytes)
  // Read back by the repository's reader, each is the text it was, to the letter.
  assert.deepEqual(rows.map(row => row.Translation).sort(), [...AWKWARD].sort())
  assert.ok(rows.every(row => typeof row.Translation === 'string'))
  // In the file: no cell has a formula, and every cell that holds a text names a string of the workbook's list.
  const files = unzip(bytes)
  const sheets = [...files.keys()].filter(name => /^xl\/worksheets\/sheet\d+\.xml$/.test(name))
  assert.ok(sheets.length >= 5)
  for (const name of sheets) {
    const xml = files.get(name).toString('utf8')
    assert.doesNotMatch(xml, /<f[\s>/]/, `${name} has a formula`)
    const cells = [...xml.matchAll(/<c r="([A-Z]+)(\d+)"([^>]*)>(.*?)<\/c>/g)]
    assert.ok(cells.length > 0)
    for (const [, column, , attributes, inner] of cells) {
      // The one column of numbers is a card's id; every other cell is a string.
      if (column === 'A' && !/t="s"/.test(attributes)) assert.match(inner, /^<v>\d+<\/v>$/, name)
      else assert.match(`${attributes}>${inner}`, /t="s" s="\d">\s*<v>\d+<\/v>$/, `${name}: a cell of column ${column}`)
    }
  }
  // The strings themselves: each awkward text stands there as letters.
  const strings = files.get('xl/sharedStrings.xml').toString('utf8')
  for (const text of ['=1+1', '+49 30 12345', '-5 [point]', '@name']) assert.ok(strings.includes(`<t xml:space="preserve">${text}</t>`), text)
  assert.ok(strings.includes('<t xml:space="preserve">[forest] &lt;b&gt;bold&lt;/b&gt; &amp; &lt;i applink="/card/2"&gt;a link&lt;/i&gt;</t>'))
  // No definition of the workbook is a formula over a text either: the names it defines are the filters' ranges.
  const defined = [...files.get('xl/workbook.xml').toString('utf8').matchAll(/<definedName name="([^"]*)"[^>]*>([^<]*)<\/definedName>/g)]
  assert.ok(defined.length > 0)
  for (const [, name, range] of defined) {
    assert.equal(name, '_xlnm._FilterDatabase')
    assert.match(range, /^'[^']+'!\$A\$1:\$L\$\d+$/)
  }
})

test('a text that no workbook can hold stops the maker and is named', () => {
  assert.equal(stringOf('a < b & c > d'), 'a &lt; b &amp; c &gt; d')
  assert.equal(stringOf('bell\u0007'), 'bell_x0007_')
  // Letters that a workbook would read as such an escape are kept as letters. (The repository's reader reads no escape, so it is held here.)
  assert.equal(stringOf('_x000D_'), '_x005F_x000D_')
  assert.equal(stringOf('two\nlines\tand a tab'), 'two\nlines\tand a tab')
  assert.throws(() => stringOf('half \ud83d of a pair'), /U\+D83D, which no workbook can hold/)
  assert.throws(() => stringOf('x'.repeat(32768)), /more than a cell holds/)
  assert.throws(() => madeUp([{ kind: 'flavor', en: english(first)['Flavor text'], t: 'x'.repeat(40000), ...machine }]), /more than a cell holds/)
})

// =============================================================================================
// the importer
// =============================================================================================

test('the importer refuses a workbook the site serves, and says why', t => {
  const [{ code }] = languages
  const { bytes } = made.get(code)
  // As the importer's function is handed it.
  assert.throws(() => importWorkbook(site, code, readWorkbook(bytes)), new Error(notTyped(`i18n/${code}.xlsx`)))
  assert.match(notTyped(`i18n/${code}.xlsx`), /is a workbook the site serves to readers, not a translators' workbook/)
  assert.match(notTyped(`i18n/${code}.xlsx`), /A correction goes through the site's form/)
  // And as the command meets it: in the place of the translators' workbook, with nothing written.
  const folder = scratch(t)
  fs.mkdirSync(path.join(folder, 'tm'))
  fs.copyFileSync(path.join(at.workbooks, 'template.xlsx'), path.join(folder, 'template.xlsx'))
  fs.writeFileSync(path.join(folder, `${code}.xlsx`), bytes)
  fs.copyFileSync(path.join(at.memories, `${code}.jsonl`), path.join(folder, 'tm', `${code}.jsonl`))
  const before = fs.readFileSync(path.join(folder, 'tm', `${code}.jsonl`))
  assert.throws(() => runImport({ at: { ...at, workbooks: folder, memories: path.join(folder, 'tm') }, codes: [code] }),
    /is a workbook the site serves to readers, not a translators' workbook: its first sheet is "About this file"/)
  assert.ok(fs.readFileSync(path.join(folder, 'tm', `${code}.jsonl`)).equals(before), 'the memory is as it was')
  // No translators' workbook has a sheet of that name, so none is refused by it.
  for (const name of fs.readdirSync(at.workbooks).filter(file => file.endsWith('.xlsx')))
    assert.ok(!readWorkbook(fs.readFileSync(path.join(at.workbooks, name))).has(ABOUT), name)
})

// =============================================================================================
// where the files are made, and who is given one
// =============================================================================================

test('the site\'s build makes the workbooks, and no file of the repository is one', () => {
  const scripts = json('package.json').scripts
  // After the pages and their pictures, into the folder that is deployed and into the preview's.
  assert.match(scripts['build-pages'], /&& node scripts\/i18n\/sheets\.mjs dist\/wingsearch$/)
  assert.match(scripts['build-preview'], /&& node scripts\/i18n\/sheets\.mjs \.preview\/wingsearch$/)
  // The folder is the one the app asks for.
  assert.match(read('src/app/language-sheet/language-sheet-address.ts'), new RegExp(`export const SHEETS_FOLDER = '${SERVED_FOLDER}'`))
  // Nothing under src holds a workbook: the build copies what is there, and a workbook there would be a second copy that nothing makes again.
  const workbooks = fs.readdirSync(path.join(root, 'src'), { recursive: true }).filter(name => String(name).endsWith('.xlsx'))
  assert.deepEqual(workbooks, [])
  assert.ok(!fs.existsSync(path.join(root, 'src', SERVED_FOLDER)))
})

/**
 * Whether a pattern of the service worker's configuration fits an address, as Angular reads such a
 * pattern (`globToRegex` of @angular/service-worker/config): by its parts between the slashes, `**`
 * any folders, `*` anything but a slash, `?` one such character, and brackets as they are written.
 */
const fits = (pattern, address) => {
  const parts = pattern.replace(/^!/, '').split('/')
  const regex = parts.map((part, index) => part === '**' ? index < parts.length - 1 ? '(?:.+\\/)?' : '.*'
    : part.replace(/\./g, '\\.').replace(/\+/g, '\\+').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]') + (index < parts.length - 1 ? '\\/' : '')).join('')
  return new RegExp(`^${regex}$`).test(address)
}

/** The groups of a configuration that reach an address: by a pattern of their files or of their addresses, and not taken out again. */
const reaching = (config, address) => [...config.assetGroups.map(group => [group.name, group.installMode ?? 'prefetch', [...group.resources.files ?? [], ...group.resources.urls ?? []]]),
  ...(config.dataGroups ?? []).map(group => [group.name, 'data', group.urls])]
  .filter(([, , patterns]) => patterns.some(pattern => !pattern.startsWith('!') && fits(pattern, address))
    && !patterns.some(pattern => pattern.startsWith('!') && fits(pattern, address)))
  .map(([name, mode]) => `${name} (${mode})`)

test('no group of the service worker reaches a workbook: none is fetched ahead of time, and none is kept', () => {
  const config = json('ngsw-config.json')
  const address = `/${SERVED_FOLDER}/${ZZ.code}.xlsx`
  assert.deepEqual(reaching(config, address), [])
  // The reading is held to addresses whose groups are known, so that a reading that fits nothing fails.
  assert.deepEqual(reaching(config, '/main-ABC123.js'), ['app (prefetch)'])
  assert.deepEqual(reaching(config, `/assets/data/i18n/${ZZ.code}.json`), ['assets (lazy)'])
  assert.deepEqual(reaching(config, '/assets/cards/birds-plates/12.webp').filter(name => !name.endsWith('(data)')), [])
  // The planted fault of the third kind: the workbooks named in a group the worker fetches by itself.
  const planted = structuredClone(config)
  planted.assetGroups.find(group => group.installMode === 'prefetch' && group.name !== 'app').resources.files.push(`/${SERVED_FOLDER}/**`)
  assert.equal(reaching(planted, address).length, 1)
  assert.match(reaching(planted, address)[0], /\(prefetch\)$/)
  const typed_ = structuredClone(config)
  typed_.assetGroups.find(group => group.name === 'assets').resources.files.push('/**/*.xlsx')
  assert.deepEqual(reaching(typed_, address), ['assets (lazy)'])
})
