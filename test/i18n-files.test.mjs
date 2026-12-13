// The translation memory beside the translators' workbooks, and the files the site loads from it.
//
//   npm run test:data
//
// A printed text is typed into a workbook (i18n/<code>.xlsx). scripts/i18n/import.mjs reads the
// workbooks into the memory (i18n/tm/<code>.jsonl, one line a text), where a line also says who wrote
// it. A workbook and its memory are two copies of the same texts, so this test holds them to each
// other: a cell that was changed without the importer being run, and a line of the memory that was
// changed by hand, each fail here. It tries that on copies with one fault each, so that a check that
// stopped looking fails too.
//
// scripts/i18n/build.mjs makes the files the site loads (src/assets/data/i18n/<code>.json) from the
// memory. They are committed, so they are a third copy, and this test holds each to being, byte for
// byte, what the builder makes. It also holds what the builder does with a line by who wrote it.
//
// A language's translated rulings are a memory of their own (i18n/tm/<code>.rulings.jsonl), built
// into a file of their own that the site asks for when a ruling is first shown. This test holds the
// builder to what such a file may hold, the files to the memories, and the English rulings, which
// every translation is found by, to being the ones they were.
//
// A language's translations of the part "The bird" of a card's page are a memory of their own as well
// (i18n/tm/<code>.pages.jsonl). scripts/i18n/pages.mjs builds a file a bird of it, with the site: those
// files are not committed. This test holds that builder to what a file may hold, with a fault planted
// for each thing it refuses, to the cap on a memory's size, and to giving the same bytes twice; and
// the language files to naming the birds that have a file.
//
// The languages of these tests' own examples are made up and stand in no file of the repository: a
// workbook of them is cells written here, and a memory of them is lines written here.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { crc32 } from 'node:zlib'
import { asTitle, build, dump, run as runBuild, staysEnglish } from '../scripts/i18n/build.mjs'
import { WRITTEN_OTHERWISE, imported, importWorkbook, run as runImport } from '../scripts/i18n/import.mjs'
import { FIELD_ORDER, Memory, byCodePoints, fromWorkbook, ordered } from '../scripts/i18n/memory.mjs'
import {
  BYTES_A_BIRD, HAS_PAGES, INLINE, KIND as PAGE_KIND, MARKS as PAGE_MARKS, NEVER, buildPages, inWords, pagesCodes, pagesOf, plain,
  readPages, run as runPages, textsOf, unfitText,
} from '../scripts/i18n/pages.mjs'
import { HAS_RULINGS, buildRulings, unfit } from '../scripts/i18n/rulings.mjs'
import { FLAGS, memoryCodes, places, readSite, workbookCodes } from '../scripts/i18n/site.mjs'
import { readWorkbook, sheetParts, table, unzip } from '../scripts/i18n/workbook.mjs'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const at = places(root)
const site = readSite(at)
const read = file => fs.readFileSync(path.join(root, file), 'utf8')

// ---- a workbook with one cell changed, as a file ----

/** A zip of `files` (a Map of name to bytes), each stored as it is. */
const zip = files => {
  const parts = [], directory = []
  let offset = 0
  for (const [name, data] of files) {
    const named = Buffer.from(name, 'utf8')
    const head = Buffer.alloc(30)
    head.writeUInt32LE(0x04034b50, 0)
    head.writeUInt16LE(20, 4)
    head.writeUInt16LE(0x0800, 6)
    head.writeUInt32LE(crc32(data), 14)
    head.writeUInt32LE(data.length, 18)
    head.writeUInt32LE(data.length, 22)
    head.writeUInt16LE(named.length, 26)
    const entry = Buffer.alloc(46)
    entry.writeUInt32LE(0x02014b50, 0)
    entry.writeUInt16LE(20, 4)
    entry.writeUInt16LE(20, 6)
    head.copy(entry, 8, 6, 30)
    entry.writeUInt32LE(offset, 42)
    parts.push(head, named, data)
    directory.push(entry, named)
    offset += 30 + named.length + data.length
  }
  const end = Buffer.alloc(22)
  const size = directory.reduce((sum, part) => sum + part.length, 0)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(files.size, 8)
  end.writeUInt16LE(files.size, 10)
  end.writeUInt32LE(size, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...parts, ...directory, end])
}

const escaped = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const letterOf = column => column < 26 ? String.fromCharCode(65 + column) : letterOf(Math.floor(column / 26) - 1) + letterOf(column % 26)

/**
 * The workbook `bytes` with another text in one cell: the cell of `column` in the row of `sheet`
 * whose first cell is `id`. `text` null empties the cell. The cell has to be written in the sheet.
 */
const withCell = (bytes, sheet, id, column, text) => {
  const files = unzip(bytes)
  const part = sheetParts(files).get(sheet)
  const cells = readWorkbook(bytes).get(sheet)
  const letter = letterOf(cells[0].indexOf(column))
  const number = cells.findIndex(row => String(row[0]) === String(id)) + 1
  assert.ok(number > 0 && cells[0].includes(column), `${sheet} has a row ${id} and a column ${column}`)
  let found = 0
  const xml = files.get(part).toString('utf8').replace(new RegExp(`<c r="${letter}${number}"([^>]*?)(?:/>|>[\\s\\S]*?</c>)`), () => {
    found++
    return text === null ? `<c r="${letter}${number}" />` : `<c r="${letter}${number}" t="inlineStr"><is><t>${escaped(text)}</t></is></c>`
  })
  assert.equal(found, 1, `the cell ${letter}${number} of ${sheet} is written in the sheet`)
  files.set(part, Buffer.from(xml, 'utf8'))
  const changed = zip(files)
  const now = table(readWorkbook(changed), sheet).rows.find(row => String(Object.values(row)[0]) === String(id))[column]
  assert.equal(now, text, 'the changed workbook reads as it was changed')
  return changed
}

/** A folder of temporary files that is gone when the test is over. */
const scratch = t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'i18n-files-'))
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }))
  return folder
}

/**
 * A copy of the workbooks' folder with the template, the workbook of one language (`book`, or the
 * repository's) and that language's memory (`memory`, or the repository's), and where they are.
 */
const copyOf = (t, code, { book, memory } = {}) => {
  const folder = scratch(t)
  fs.mkdirSync(path.join(folder, 'tm'))
  fs.copyFileSync(path.join(at.workbooks, 'template.xlsx'), path.join(folder, 'template.xlsx'))
  fs.writeFileSync(path.join(folder, `${code}.xlsx`), book ?? fs.readFileSync(path.join(at.workbooks, `${code}.xlsx`)))
  fs.writeFileSync(path.join(folder, 'tm', `${code}.jsonl`), memory ?? fs.readFileSync(path.join(at.memories, `${code}.jsonl`)))
  return { ...at, workbooks: folder, memories: path.join(folder, 'tm') }
}

// ---- a made-up language ----

/** The cells of a workbook of a made-up language: the template's rows, with `texts` typed in. */
const madeUpWorkbook = ({ birds = {}, bonuses = {}, other = {}, parameters = {} } = {}) => {
  const sheet = (name, key, typed) => {
    const [head, ...rows] = site.template.get(name)
    return [head, ...rows.map(cells => {
      const mine = typed[String(cells[head.indexOf(key)])]
      return mine ? head.map((column, index) => column in mine ? mine[column] : cells[index]) : cells
    })]
  }
  return new Map([['Birds', sheet('Birds', 'English name', birds)], ['Bonuses', sheet('Bonuses', 'English name', bonuses)],
    ['Goals', site.template.get('Goals')], ['Other', sheet('Other', 'English name', other)], ['Parameters', sheet('Parameters', 'Name', parameters)]])
}

const english = name => [...site.birds.values()].find(card => card['Common name'] === name)

// =============================================================================================
// the memory and the workbooks
// =============================================================================================

test('every workbook has a memory, and the memory is what the importer makes of the workbook', () => {
  assert.deepEqual(workbookCodes(at).filter(code => !memoryCodes(at).includes(code)), [],
    'a workbook without a memory: run `npm run i18n`')
  const result = runImport({ at, check: true })
  const wrong = Object.entries(result).filter(([, { same }]) => !same).map(([code, { differs }]) => `i18n/tm/${code}.jsonl:\n    ${differs.join('\n    ')}`)
  assert.deepEqual(wrong, [], 'a memory is not what its workbook says. The workbook is where a printed text is changed: '
    + 'run `npm run i18n`, which reads the workbooks into the memory and makes the language files again')
  for (const code of memoryCodes(at)) {
    if (workbookCodes(at).includes(code)) continue
    // A language without a workbook has no printed text typed in, so none of its lines can say so.
    const lines = [...Memory.load(path.join(at.memories, `${code}.jsonl`)).lines.values()].filter(fromWorkbook)
    assert.deepEqual(lines.map(line => line.source), [], `i18n/tm/${code}.jsonl names a workbook that is not there`)
  }
})

test('the command says the same, and writes nothing', () => {
  const before = memoryCodes(at).map(code => read(`i18n/tm/${code}.jsonl`))
  const ran = spawnSync(process.execPath, [path.join(root, 'scripts/i18n/import.mjs'), '--check'], { encoding: 'utf8' })
  assert.equal(ran.status, 0, ran.stdout + ran.stderr)
  assert.deepEqual(memoryCodes(at).map(code => read(`i18n/tm/${code}.jsonl`)), before)
})

test('a memory is written the one way the format has', () => {
  for (const code of memoryCodes(at)) {
    const name = `i18n/tm/${code}.jsonl`
    const text = read(name)
    const memory = Memory.parse(text, name)
    assert.equal(memory.text(), text, `${name} is not written as the tools write it (the order of its lines or of a line's fields, or a space)`)
    assert.ok(!text.includes('\r'), `${name} has line ends of two characters`)
    assert.equal(memory.header.site, 'wingsearch', name)
    assert.equal(memory.header.language, code, `${name}: the header names the language of the file's name`)
    assert.equal(memory.header.file, `src/assets/data/i18n/${code}.json`, name)
    for (const line of memory.lines.values()) {
      const said = `${name}: ${line.kind} ${JSON.stringify(line.en)}`
      assert.deepEqual(Object.keys(line).filter(field => !FIELD_ORDER.includes(field) && field !== 'ids'), [], `${said} has a field the format does not have`)
      if (line.from === 'official') assert.ok(line.source, `${said}: a printed text says where it is printed`)
      if (line.from !== 'official') assert.ok(line.by, `${said}: a text that is not printed says who wrote it`)
      // A text with no English beside it, and a flag, hang on one card.
      if (line.en === '' || line.kind === 'flag') assert.ok(line.ctx, `${said} names its card`)
    }
  }
})

test('no checkout gives a memory other line ends than the tools write', () => {
  // A memory is held to its bytes, and a checkout that writes line ends of two characters (git's
  // core.autocrlf, on Windows) would hand every test above a file that is not the one committed.
  const pinned = read('.gitattributes').split('\n').filter(line => line.trim() && !line.startsWith('#')).map(line => line.trim().split(/\s+/))
  assert.deepEqual(pinned.find(([pattern]) => pattern === 'i18n/tm/*.jsonl'), ['i18n/tm/*.jsonl', 'text', 'eol=lf'])
  // The files built from the memories are pinned with the rest of the data.
  assert.deepEqual(pinned.find(([pattern]) => pattern === 'src/assets/data/**/*.json'), ['src/assets/data/**/*.json', 'text', 'eol=lf'])
})

test('a memory that a merge left its marks in says so', () => {
  const rows = read('i18n/tm/de.jsonl').split('\n')
  const marked = [...rows.slice(0, 3), '<<<<<<< HEAD', rows[3], '=======', rows[4], '>>>>>>> theirs', ...rows.slice(5)].join('\n')
  assert.throws(() => Memory.parse(marked, 'i18n/tm/de.jsonl'), /^Error: i18n\/tm\/de\.jsonl, line 4: a merge left its marks in the memory\. Take one side's file whole, then run `npm run i18n`\.$/)
  assert.doesNotThrow(() => Memory.parse(rows.join('\n'), 'i18n/tm/de.jsonl'))
})

test('the lines of a memory are in the order of their code points, as the format sorts them', () => {
  // U+FF5E sorts before U+1F426 by code points and after it by UTF-16 units.
  assert.ok(byCodePoints('～', '🐦') < 0 && '～' > '🐦')
  assert.ok(byCodePoints('a', 'ab') < 0 && byCodePoints('b', 'ab') > 0 && byCodePoints('ab', 'ab') === 0)
  const memory = new Memory({ site: 'wingsearch', language: 'zz' })
  for (const en of ['🐦', '～', 'b', 'a']) memory.lines.set(en, { kind: 'ui', en, t: en, from: 'machine', by: 'a model' })
  assert.deepEqual(memory.sorted().map(line => line.en), ['a', 'b', '～', '🐦'])
  assert.deepEqual(Object.keys(ordered({ orphan: true, t: 'x', by: 'a', en: 'e', kind: 'ui', from: 'machine', ids: [1], ctx: null })),
    ['kind', 'en', 't', 'from', 'by', 'orphan', 'ids'])
})

test('a cell changed in a workbook, and a line changed in a memory, are each found', async t => {
  const code = 'de'
  const book = fs.readFileSync(path.join(at.workbooks, `${code}.xlsx`))
  const memory = read(`i18n/tm/${code}.jsonl`)
  const row = table(readWorkbook(book), 'Birds').rows.find(one => one['Common name'] && one['Power text'])
  const card = row['English name']
  const check = where => runImport({ at: where, codes: [code], check: true })[code]

  await t.test('as they are, nothing is found', () => {
    assert.deepEqual(check(copyOf(t, code)).differs, [])
  })

  await t.test('a changed cell', () => {
    const found = check(copyOf(t, code, { book: withCell(book, 'Birds', row.id, 'Common name', `${row['Common name']} (changed)`) }))
    assert.equal(found.same, false)
    assert.equal(found.differs.length, 1, found.differs.join('\n'))
    assert.match(found.differs[0], new RegExp(`name "${card}"`))
    assert.ok(found.differs[0].includes(`the workbook says ${JSON.stringify(`${row['Common name']} (changed)`)}, the memory ${JSON.stringify(row['Common name'])}`), found.differs[0])
  })

  await t.test('an emptied cell', () => {
    const found = check(copyOf(t, code, { book: withCell(book, 'Birds', row.id, 'Common name', null) }))
    assert.equal(found.differs.length, 1, found.differs.join('\n'))
    assert.match(found.differs[0], /the memory has a line from the workbook that the workbook does not have/)
    assert.ok(found.differs[0].includes(JSON.stringify(card)), found.differs[0])
  })

  await t.test('a cell of the interface', () => {
    const label = table(readWorkbook(book), 'Other').rows.find(one => one.Translated)['English name']
    const found = check(copyOf(t, code, { book: withCell(book, 'Other', label, 'Translated', 'anders') }))
    assert.equal(found.differs.length, 1, found.differs.join('\n'))
    assert.ok(found.differs[0].startsWith(`ui ${JSON.stringify(label)}`), found.differs[0])
  })

  await t.test('a changed line of printed text', () => {
    const line = `"kind":"name","en":${JSON.stringify(card)},"t":${JSON.stringify(row['Common name'])},"from":"official"`
    assert.equal(memory.split(line).length, 2, 'the memory has the line of that cell')
    const found = check(copyOf(t, code, { memory: memory.replace(line, line.replace(JSON.stringify(row['Common name']), '"Von Hand"')) }))
    assert.equal(found.differs.length, 1, found.differs.join('\n'))
    assert.ok(found.differs[0].includes(`the workbook says ${JSON.stringify(row['Common name'])}, the memory "Von Hand"`), found.differs[0])
  })

  await t.test('a line taken out, and a line of printed text that no cell has', () => {
    const lines = memory.split('\n')
    const at_ = lines.findIndex(line => line.startsWith(`{"kind":"name","en":${JSON.stringify(card)},`))
    const without = check(copyOf(t, code, { memory: lines.filter((_, index) => index !== at_).join('\n') }))
    assert.equal(without.differs.length, 1, without.differs.join('\n'))
    assert.match(without.differs[0], /the workbook has a text the memory lacks/)
    const extra = JSON.stringify({ kind: 'ui', en: 'A text no sheet has', t: 'x', from: 'official', source: `i18n/${code}.xlsx, sheet Other: printed edition, typed in by a player` })
    const more = check(copyOf(t, code, { memory: `${memory}${extra}\n` }))
    assert.equal(more.differs.length, 1, more.differs.join('\n'))
    assert.match(more.differs[0], /the memory has a line from the workbook that the workbook does not have/)
  })

  await t.test('who wrote a line, changed', () => {
    const line = `"kind":"name","en":${JSON.stringify(card)},"t":${JSON.stringify(row['Common name'])},"from":"official"`
    const found = check(copyOf(t, code, { memory: memory.replace(line, line.replace('"official"', '"community","by":"somebody"')) }))
    assert.equal(found.differs.length, 1, found.differs.join('\n'))
    assert.match(found.differs[0], /they differ in from, by/)
  })

  await t.test('the workbook\'s lines in another order, and with other line ends: the check says so, and the command writes the file again', () => {
    const [header, one, two, ...rest] = memory.split('\n')
    for (const [what, text] of [['two lines in each other\'s place', [header, two, one, ...rest].join('\n')], ['line ends of two characters', memory.replace(/\n/g, '\r\n')]]) {
      const where = copyOf(t, code, { memory: text })
      const found = check(where)
      assert.equal(found.same, false, what)
      assert.deepEqual(found.differs, [WRITTEN_OTHERWISE], what)
      assert.match(found.differs[0], /`npm run i18n` writes it again/)
      runImport({ at: where, codes: [code] })
      assert.equal(fs.readFileSync(path.join(where.memories, `${code}.jsonl`), 'utf8'), memory, what)
    }
  })

  await t.test('a line that stands twice is the reader\'s to refuse, by its place, and the check\'s sentence does not name it', () => {
    const [header, one, ...rest] = memory.split('\n')
    assert.throws(() => check(copyOf(t, code, { memory: [header, one, one, ...rest].join('\n') })), /line 3: a second line for /)
    assert.doesNotMatch(WRITTEN_OTHERWISE, /twice/)
  })

  await t.test('a line that is not from a workbook is left alone, and the importer writes the memory right', () => {
    const machine = JSON.stringify({ kind: 'ui', en: 'A text no sheet has', t: 'x', from: 'machine', by: 'a model', run: 'a run' })
    const where = copyOf(t, code, { book: withCell(book, 'Birds', row.id, 'Common name', 'Neu getippt'), memory: `${memory}${machine}\n` })
    assert.equal(check(where).differs.length, 1)
    assert.equal(runImport({ at: where, codes: [code] })[code].same, false)
    const written = Memory.load(path.join(where.memories, `${code}.jsonl`))
    assert.equal(written.get('name', card).t, 'Neu getippt')
    assert.equal(written.get('ui', 'A text no sheet has').from, 'machine')
    assert.deepEqual(check(where).differs, [], 'a second run changes nothing')
  })
})

test('the importer: one line for a text, the card\'s own line where a card reads otherwise', () => {
  // Two cards with one English power text: the Barn Owl's kind, which several owls and hawks share.
  const shared = [...site.cardsWith].find(([key, cards]) => key.startsWith('power\u0000') && cards.length >= 3)
  const [, power] = shared[0].split('\u0000')
  const [first, second, third, ...others] = shared[1]
  const book = madeUpWorkbook({ birds: {
    [first]: { 'Common name': 'Erste', 'Power text': 'so', Anatomist: 'X' },
    [second]: { 'Power text': 'so' },
    [third]: { 'Power text': 'anders' },
  }, other: { 'GAME END': { Translated: 'Ende' }, Reset: { Translated: 'Zurück' } }, parameters: { 'Show bonus cards match symbols': { Value: true } } })
  const { lines, parameters, stats } = importWorkbook(site, 'zz', book)
  const by = (kind, en, ctx) => lines.find(line => line.kind === kind && line.en === en && (line.ctx ?? '') === (ctx ?? ''))
  const printed = sheet => ({ from: 'official', source: `i18n/zz.xlsx, sheet ${sheet}: printed edition, typed in by a player` })

  assert.deepEqual(by('name', first), { kind: 'name', en: first, t: 'Erste', ...printed('Birds') })
  // The wording on the most cards is the plain line, and says for which cards it was typed in when
  // those are not all the cards that print this English.
  assert.deepEqual(by('power', power), { kind: 'power', en: power, t: 'so', ...printed('Birds'), ...(others.length ? { on: [first, second] } : {}) })
  assert.deepEqual(by('power', power, third), { kind: 'power', en: power, ctx: third, t: 'anders', ...printed('Birds') })
  assert.deepEqual(by('flag', 'Anatomist', first), { kind: 'flag', en: 'Anatomist', ctx: first, t: 'X', ...printed('Birds') })
  // A row of the Other sheet that a card or a box prints is printed text; a label of the site's own
  // pages was written by the workbook's translators.
  assert.deepEqual(by('ui', 'GAME END'), { kind: 'ui', en: 'GAME END', t: 'Ende', ...printed('Other') })
  assert.deepEqual(by('ui', 'Reset'), { kind: 'ui', en: 'Reset', t: 'Zurück', from: 'community', by: 'the translators of the workbook',
    source: 'i18n/zz.xlsx, sheet Other: a label of the site, not printed on a card' })
  assert.deepEqual(parameters, { 'Show bonus cards match symbols': { Value: true } })
  assert.equal(lines.length, 6)
  assert.deepEqual({ several: stats.several, fields: stats.fieldsOfSeveral, ctx: stats.withCtx }, { several: 1, fields: 3, ctx: 1 })

  // On a tie the wording whose first card's name sorts first is the plain one.
  const tie = importWorkbook(site, 'zz', madeUpWorkbook({ birds: { [second]: { 'Power text': 'b' }, [first]: { 'Power text': 'a' } } })).lines
  const plain = [first, second].sort(byCodePoints)[0] === first ? 'a' : 'b'
  assert.equal(tie.find(line => line.kind === 'power' && !line.ctx).t, plain)
})

test('the importer refuses a workbook that is out of step with the cards', () => {
  const card = english('Acorn Woodpecker')
  const renamed = madeUpWorkbook()
  renamed.set('Birds', renamed.get('Birds').map(cells => cells[1] === card['Common name'] ? cells.map((cell, index) => index === 1 ? 'Acorn Woodpeker' : index === 4 ? 'Eichelspecht' : cell) : cells))
  assert.throws(() => importWorkbook(site, 'zz', renamed), /i18n\/zz\.xlsx, sheet Birds, row \d+: the row is named "Acorn Woodpeker" and the card "Acorn Woodpecker"\. scripts\/transform\/sync-i18n-sheets\.py/)
  assert.throws(() => importWorkbook(site, 'zz', madeUpWorkbook({ birds: { [card['Common name']]: { 'Power text': 3 } } })), /column Power text: 3 is not text/)
  const twice = madeUpWorkbook()
  twice.set('Other', [...twice.get('Other'), twice.get('Other')[1]])
  assert.throws(() => importWorkbook(site, 'zz', twice), /sheet Other: two rows for/)
  const unknown = madeUpWorkbook()
  unknown.set('Other', [...unknown.get('Other'), ['A text the template lacks', 'x']])
  assert.throws(() => importWorkbook(site, 'zz', unknown), /"A text the template lacks" is not a row of the template/)
})

test('a text typed into a workbook takes the place of a machine\'s, and never the other way', () => {
  const card = english('Acorn Woodpecker')
  const before = new Memory({ site: 'wingsearch', language: 'zz' })
  const machine = (kind, en, t) => ({ kind, en, t, from: 'machine', by: 'a model', run: 'a run', glossary: 1 })
  for (const line of [machine('name', card['Common name'], 'maschinenspecht'), machine('power', card['Power text'], 'Maschinentext'),
    { kind: 'flavor', en: card['Flavor text'], t: 'Von Leuten', from: 'community', by: 'somebody', issue: 7 }])
    before.lines.set(`${line.kind}\u0000${line.en}\u0000`, line)
  const book = madeUpWorkbook({ birds: { [card['Common name']]: { 'Common name': 'Gedruckter Specht' } } })
  const { memory } = imported(site, 'zz', book, before)
  assert.equal(memory.get('name', card['Common name']).from, 'official')
  assert.equal(memory.get('name', card['Common name']).t, 'Gedruckter Specht')
  assert.equal(memory.get('power', card['Power text']).t, 'Maschinentext', 'a machine\'s line that no cell speaks for stays')
  assert.equal(memory.get('flavor', card['Flavor text']).by, 'somebody', 'and so does a line by people')
  // The cell is emptied again: the printed line goes, and nothing brings the machine's back.
  const emptied = imported(site, 'zz', madeUpWorkbook(), memory).memory
  assert.equal(emptied.get('name', card['Common name']), undefined)
  assert.equal(emptied.lines.size, 2)
})

test('a memory that was made elsewhere is given the file it is built into, and keeps what else its first line says', () => {
  // As a translation run writes one for a language the site does not have yet: no file, no parameters,
  // and the commit of the English it was run against.
  const elsewhere = () => new Memory({ site: 'wingsearch', language: 'zz', english: 'a commit' })
  const { memory } = imported(site, 'zz', madeUpWorkbook(), elsewhere())
  assert.deepEqual(memory.header, { tm: 1, site: 'wingsearch', language: 'zz', english: 'a commit', file: 'src/assets/data/i18n/zz.json',
    parameters: { 'Show bonus cards match symbols': { Value: null } } })
  // And for a language whose code was another one when the memory was made.
  const renamed = new Memory({ site: 'wingsearch', language: 'zz', file: 'src/assets/data/i18n/zy.json' })
  assert.equal(imported(site, 'zz', madeUpWorkbook(), renamed).memory.header.file, 'src/assets/data/i18n/zz.json')
  // A memory of another language under this language's name is a mistake, and nothing is made of it.
  assert.throws(() => imported(site, 'zy', madeUpWorkbook(), elsewhere()), /i18n\/tm\/zy\.jsonl: its first line says the language is "zz"/)
})

// =============================================================================================
// the language files
// =============================================================================================

const languageFiles = () => fs.readdirSync(at.languageFiles).filter(file => file.endsWith('.json')).map(file => file.slice(0, -'.json'.length)).sort()

test('every language file is what the builder makes of its memory, byte for byte', () => {
  assert.deepEqual(languageFiles(), memoryCodes(at), 'src/assets/data/i18n/<code>.json: one for every memory, and none without')
  const wrong = Object.entries(runBuild({ at, check: true })).filter(([, { differs }]) => differs.length).map(([, { differs }]) => differs).flat()
  assert.deepEqual(wrong, [], 'a language file is not what its memory builds. The files are made, not written: '
    + 'run `npm run i18n`, which reads the workbooks into the memory and builds the files again')
})

test('the builder\'s command says the same, and writes nothing', () => {
  const before = languageFiles().map(code => read(`src/assets/data/i18n/${code}.json`))
  const ran = spawnSync(process.execPath, [path.join(root, 'scripts/i18n/build.mjs'), '--check'], { encoding: 'utf8' })
  assert.equal(ran.status, 0, ran.stdout + ran.stderr)
  assert.deepEqual(languageFiles().map(code => read(`src/assets/data/i18n/${code}.json`)), before)
})

test('a language file that was changed by hand is found', t => {
  const folder = scratch(t)
  for (const code of ['de', 'uk']) fs.copyFileSync(path.join(at.languageFiles, `${code}.json`), path.join(folder, `${code}.json`))
  // A language that has translated rulings has a second file, which the builder holds as well.
  for (const code of ['de', 'uk']) {
    const rulings = path.join(at.rulingsFiles, `${code}.json`)
    if (!fs.existsSync(rulings)) continue
    fs.mkdirSync(path.join(folder, 'rulings'), { recursive: true })
    fs.copyFileSync(rulings, path.join(folder, 'rulings', `${code}.json`))
  }
  const check = () => Object.fromEntries(Object.entries(runBuild({ at, out: folder, codes: ['de', 'uk'], check: true })).map(([code, { differs }]) => [code, differs.length]))
  assert.deepEqual(check(), { de: 0, uk: 0 })
  // One letter of one text, and nothing else.
  const file = path.join(folder, 'uk.json')
  const text = fs.readFileSync(file, 'utf8')
  const name = JSON.parse(text).birds[Object.keys(JSON.parse(text).birds)[0]]['Common name']
  const written = JSON.stringify(name).replace(/[\u007f-\uffff]/g, unit => `\\u${unit.charCodeAt(0).toString(16).padStart(4, '0')}`)
  assert.ok(text.includes(written))
  fs.writeFileSync(file, text.replace(written, `${written.slice(0, -1)}x"`))
  assert.deepEqual(check(), { de: 0, uk: 1 })
  // Built again, it is the file it was.
  runBuild({ at, out: folder, codes: ['uk'] })
  assert.equal(fs.readFileSync(file, 'utf8'), text)
})

test('a built file is written as the language files always were', () => {
  const file = new Map([['birds', new Map([['10', { 'English name': 'Ö', n: null, m: ['a', 'b'], c: { x: '"' } }], ['2', { t: 'line\nbreak \u{1f426}\u007f' }]])],
    ['goals', new Map()], ['parameters', new Map([['p', { Value: false }], ['q', { Value: 0 }]])]])
  // The keys in the order they were put in (a plain object would list 2 before 10), two spaces a
  // level, nothing but ASCII, and no line end after the last brace.
  assert.equal(dump(file), ['{', '  "birds": {', '    "10": {', '      "English name": "\\u00d6",', '      "n": null,', '      "m": [', '        "a",', '        "b"',
    '      ],', '      "c": {', '        "x": "\\""', '      }', '    },', '    "2": {', '      "t": "line\\nbreak \\ud83d\\udc26\\u007f"', '    }', '  },',
    '  "goals": {},', '  "parameters": {', '    "p": {', '      "Value": false', '    },', '    "q": {', '      "Value": 0', '    }', '  }', '}'].join('\n'))
  assert.deepEqual(JSON.parse(dump(file)).birds['2'], { t: 'line\nbreak \u{1f426}\u007f' })
})

// ---- who wrote a text: a made-up language ----

const idOf = name => String(english(name).id)
const memoryOf = lines => {
  const memory = new Memory({ site: 'wingsearch', language: 'zz', parameters: { 'Show bonus cards match symbols': { Value: false } } })
  for (const line of lines) {
    const key = `${line.kind}\u0000${line.en}\u0000${line.ctx ?? ''}`
    assert.ok(!memory.lines.has(key), `the example has ${line.kind} ${line.en} once`)
    memory.lines.set(key, line)
  }
  // What is built is built from the memory as its file holds it.
  return Memory.parse(memory.text())
}
const printed = { from: 'official', source: 'i18n/zz.xlsx, sheet Birds: printed edition, typed in by a player' }
const machine = { from: 'machine', by: 'a model', run: 'a run', glossary: 1 }
const people = by => ({ from: 'community', by })
const noFlags = Object.fromEntries(FLAGS.map(flag => [flag, null]))
/** The English card's four flags: what a bird that the workbook says nothing of counts by. */
const englishFlags = name => Object.fromEntries(FLAGS.map(flag => [flag, english(name)[flag] ?? null]))

// Three cards that print one English power text, and more that print it too.
const [sharedPower, [first, second, third, fourth]] = (() => {
  const [key, cards] = [...site.cardsWith].find(([one, all]) => one.startsWith('power\u0000') && all.length >= 4)
  return [key.split('\u0000')[1], cards]
})()

test('a built entry says who wrote each of its texts, in the short form', () => {
  const memory = memoryOf([
    { kind: 'name', en: first, t: 'Gedruckter Name', ...printed },
    { kind: 'name', en: second, t: 'name von leuten', ...people('Wikidata'), licence: 'CC0' },
    { kind: 'name', en: third, t: 'Maschinenname', ...machine },
    { kind: 'power', en: sharedPower, t: 'Maschinentext', ...machine },
    { kind: 'flavor', en: english(first)['Flavor text'], t: 'Gedruckt', ...printed },
    { kind: 'flavor', en: english(third)['Flavor text'], t: 'Von einer Leserin', ...people('a reader'), issue: 12 },
    { kind: 'flag', en: 'Anatomist', ctx: first, t: 'X', ...printed },
    { kind: 'ui', en: 'GAME END', t: 'Ende', from: 'official', source: 'i18n/zz.xlsx, sheet Other: printed edition, typed in by a player' },
    { kind: 'ui', en: 'Reset', t: 'Zurück', from: 'community', by: 'the translators of the workbook', source: 'i18n/zz.xlsx, sheet Other: a label of the site, not printed on a card' },
    { kind: 'ui', en: 'Language', t: 'Sprache', ...machine },
  ])
  const { file, counted } = build(site, memory)
  const birds = file.get('birds')
  // A printed text has no mark; a machine's fields are listed; a field by people names them.
  assert.deepEqual(birds.get(idOf(first)), { 'English name': first, 'Common name': 'Gedruckter Name', 'Power text': 'Maschinentext', 'Flavor text': 'Gedruckt', Note: null,
    ...noFlags, Anatomist: 'X', m: ['Power text'] })
  // A name from a list that people keep gets its capital here; the memory keeps the list's letters.
  // The workbook says nothing of the second, the third and the fourth card: their flags are the English card's.
  assert.deepEqual(birds.get(idOf(second)), { 'English name': second, 'Common name': 'Name von leuten', 'Power text': 'Maschinentext', 'Flavor text': null, Note: null,
    ...englishFlags(second), c: { 'Common name': 'Wikidata' }, m: ['Power text'] })
  assert.deepEqual(birds.get(idOf(third)), { 'English name': third, 'Common name': 'Maschinenname', 'Power text': 'Maschinentext', 'Flavor text': 'Von einer Leserin', Note: null,
    ...englishFlags(third), m: ['Common name', 'Power text'], c: { 'Flavor text': 'a reader' } })
  // A card that has nothing but a machine's text is in the file all the same.
  assert.deepEqual(birds.get(idOf(fourth)), { 'English name': fourth, 'Common name': null, 'Power text': 'Maschinentext', 'Flavor text': null, Note: null, ...englishFlags(fourth), m: ['Power text'] })
  // The interface: a row a machine translated says so, a row by the workbook's translators does not.
  assert.deepEqual(file.get('other').get('GAME END'), { Translated: 'Ende' })
  assert.deepEqual(file.get('other').get('Reset'), { Translated: 'Zurück' })
  assert.deepEqual(file.get('other').get('Language'), { Translated: 'Sprache', m: true })
  assert.deepEqual(file.get('other').get('Expansions'), { Translated: null })
  assert.deepEqual([...file.get('other').keys()], site.other, 'every row of the template is in the file, in the template\'s order')
  assert.deepEqual(Object.fromEntries(file.get('parameters')), { 'Show bonus cards match symbols': { Value: false } })
  assert.deepEqual([...file.keys()], ['birds', 'bonuses', 'goals', 'other', 'parameters'])
  assert.equal(file.get('bonuses').size + file.get('goals').size, 0)
  assert.equal(counted.machine, birds.size + 2)
  // And the file as the site is given it reads back the same.
  assert.deepEqual(JSON.parse(dump(file)).birds[idOf(third)], birds.get(idOf(third)))
})

test('a bird that the workbook says nothing of counts for the four bonus cards as its English card does', () => {
  // The four flags are cells of the workbook, and the site takes them from the language file for
  // every bird the file has an entry for. Before a run's texts a bird without a cell had no entry
  // and counted by its English name; with them it has one, and must go on counting as it did.
  const counts = [...site.birds.values()].filter(card => FLAGS.some(flag => card[flag]) && String(card['Flavor text'] ?? '').trim() !== '')
  const [a, b, c, d, e] = counts.map(card => card['Common name'])
  assert.ok(e, 'the English cards have five birds that count for one of the four bonus cards')
  const flavor = name => english(name)['Flavor text']
  const other = FLAGS.find(flag => !english(b)[flag])
  assert.ok(other, 'the second bird does not count for every one of the four')
  const lines = [
    // a: a machine's text and nothing of the workbook.
    { kind: 'flavor', en: flavor(a), t: 'von der Maschine', ...machine },
    // b: a printed text of the workbook, and one flag there, which is not one of the English card's.
    { kind: 'flavor', en: flavor(b), t: 'gedruckt', ...printed },
    { kind: 'flag', en: other, ctx: b, t: 'X', ...printed },
    // c: a printed text of the workbook and no flag: the cells are empty, so the bird counts for none.
    { kind: 'flavor', en: flavor(c), t: 'gedruckt, ohne Kreuz', ...printed },
    // d: a flag of the workbook and a machine's text: the workbook speaks of the bird.
    { kind: 'flag', en: other, ctx: d, t: 'X', ...printed },
    { kind: 'flavor', en: flavor(d), t: 'von der Maschine', ...machine },
    // e: no line at all.
  ]
  const birds = build(site, memoryOf(lines)).file.get('birds')
  const flags = name => Object.fromEntries(FLAGS.map(flag => [flag, birds.get(idOf(name))[flag]]))
  assert.deepEqual(flags(a), englishFlags(a), 'a bird with a machine\'s text alone has the English card\'s flags')
  assert.ok(FLAGS.some(flag => flags(a)[flag] === 'X'))
  assert.deepEqual(flags(b), { ...noFlags, [other]: 'X' }, 'a bird of the workbook has the workbook\'s flags and no other')
  assert.deepEqual(flags(c), noFlags, 'an empty cell of the workbook says that the bird does not count')
  assert.deepEqual(flags(d), { ...noFlags, [other]: 'X' }, 'a flag of the workbook is the workbook speaking of the bird')
  assert.equal(birds.has(idOf(e)), false, 'a bird without a line is not in the file: the English flags alone make no entry')
  // A printed text that was typed in for another card (shared, "o") is not the workbook speaking of this one.
  const [key, cards] = [...site.cardsWith].find(([one, all]) => one.startsWith('power\u0000') && all.length >= 2 && all.some(name => FLAGS.some(flag => english(name)[flag])))
  const counting = cards.find(name => FLAGS.some(flag => english(name)[flag]))
  const typedFor = cards.find(name => name !== counting)
  const shared = build(site, memoryOf([{ kind: 'power', en: key.split('\u0000')[1], t: 'gedruckt', ...printed, on: [typedFor] }]), { shared: true }).file.get('birds')
  assert.deepEqual(shared.get(idOf(counting)).o, ['Power text'])
  assert.deepEqual(Object.fromEntries(FLAGS.map(flag => [flag, shared.get(idOf(counting))[flag]])), englishFlags(counting))
  assert.deepEqual(Object.fromEntries(FLAGS.map(flag => [flag, shared.get(idOf(typedFor))[flag]])), noFlags, 'the card it was typed in for is the workbook\'s')
})

test('a card\'s own line is taken before the plain one', () => {
  const flavor = english(third)['Flavor text']
  const { file } = build(site, memoryOf([
    { kind: 'power', en: sharedPower, t: 'für alle', ...printed },
    { kind: 'power', en: sharedPower, ctx: second, t: 'nur hier', ...printed },
    { kind: 'flavor', en: flavor, t: 'von Leuten, für alle', ...people('a reader') },
    { kind: 'flavor', en: flavor, ctx: third, t: 'von Leuten, nur hier', ...people('another reader') },
  ]))
  assert.deepEqual([first, second, third, fourth].map(card => file.get('birds').get(idOf(card))['Power text']), ['für alle', 'nur hier', 'für alle', 'für alle'])
  assert.equal(file.get('birds').get(idOf(third))['Flavor text'], 'von Leuten, nur hier')
  assert.deepEqual(file.get('birds').get(idOf(third)).c, { 'Flavor text': 'another reader' })
  assert.equal('c' in file.get('birds').get(idOf(first)), false)
})

test('a line by people of a card\'s own does not stand where a printed text was typed in for the card', () => {
  // Where most cards read alike the workbook's text of a card is the plain line, and a line from
  // elsewhere under the card's own name has another key: the importer leaves it in the memory. The
  // builder takes the printed text all the same, where it was typed in for the card.
  const lines = [
    { kind: 'power', en: sharedPower, t: 'gedruckt', ...printed, on: [first, second] },
    { kind: 'power', en: sharedPower, ctx: first, t: 'von Leuten', ...people('a reader') },
    { kind: 'power', en: sharedPower, ctx: third, t: 'von Leuten', ...people('a reader') },
  ]
  const power = file => [first, second, third, fourth].map(card => file.get('birds').get(idOf(card))?.['Power text'])
  const { file } = build(site, memoryOf(lines))
  assert.deepEqual(power(file), ['gedruckt', 'gedruckt', 'von Leuten', undefined])
  assert.equal('c' in file.get('birds').get(idOf(first)), false, 'a printed text has no mark')
  // The printed text was not typed in for the third card: there the line by people stands, and says whose it is.
  assert.deepEqual(file.get('birds').get(idOf(third)).c, { 'Power text': 'a reader' })
  // With `shared` too, where the printed text of another card is the fourth card's and not the third's.
  const shared = build(site, memoryOf(lines), { shared: true }).file
  assert.deepEqual(power(shared), ['gedruckt', 'gedruckt', 'von Leuten', 'gedruckt'])
  assert.deepEqual(shared.get('birds').get(idOf(fourth)).o, ['Power text'])
  // A printed text that was typed in for every card that prints its English stands on every one.
  const all = build(site, memoryOf([{ ...lines[0], on: undefined }, lines[2]])).file
  assert.deepEqual(power(all), ['gedruckt', 'gedruckt', 'gedruckt', 'gedruckt'])
  assert.ok(!dump(all).includes('von Leuten'))

  // And from a workbook, through the importer: the line from elsewhere stays in the memory, and the
  // text typed into the workbook is the one that is built.
  const before = new Memory({ site: 'wingsearch', language: 'zz' })
  for (const line of lines.slice(1)) before.lines.set(`${line.kind}\u0000${line.en}\u0000${line.ctx}`, line)
  const { memory } = imported(site, 'zz', madeUpWorkbook({ birds: { [first]: { 'Power text': 'getippt' }, [second]: { 'Power text': 'getippt' } } }), before)
  assert.equal(memory.get('power', sharedPower, first).t, 'von Leuten', 'the importer changes no line that is not from a workbook')
  assert.deepEqual(memory.get('power', sharedPower).on, [first, second])
  assert.deepEqual(power(build(site, Memory.parse(memory.text())).file), ['getippt', 'getippt', 'von Leuten', undefined])
})

test('a line whose English no card has any more is not built', () => {
  const { file } = build(site, memoryOf([
    { kind: 'name', en: first, t: 'Verwaist', ...machine, orphan: true },
    { kind: 'power', en: sharedPower, ctx: second, t: 'verwaist', ...machine, orphan: true },
    { kind: 'power', en: sharedPower, t: 'gilt', ...machine },
    { kind: 'power', en: `${sharedPower} (as it once read)`, t: 'alt', ...machine },
    { kind: 'ui', en: 'Reset', t: 'verwaist', ...machine, orphan: true },
  ]))
  assert.equal(file.get('birds').get(idOf(first))['Common name'], null)
  assert.equal(file.get('birds').get(idOf(second))['Power text'], 'gilt', 'an orphan of the card\'s own gives way to the plain line')
  assert.deepEqual(file.get('other').get('Reset'), { Translated: null })
  assert.ok(!dump(file).includes('alt'), 'a text is found by the English of today')
})

test('a text that the list says stays English is not built from a machine\'s line', () => {
  const lines = [
    { kind: 'power', en: sharedPower, t: 'Maschinentext', ...machine },
    { kind: 'name', en: first, t: 'Maschinenname', ...machine },
    { kind: 'name', en: second, t: 'Gedruckter Name', ...printed },
    { kind: 'ui', en: 'Reset', t: 'Maschine', ...machine },
  ]
  const list = [{ kind: 'power', en: sharedPower, why: 'the English tells apart two words the printed edition words the same', run: 'a run', glossary: 1, rule: 'collision' },
    { kind: 'name', en: second, why: 'a reason' }, { kind: 'ui', en: 'Reset', why: 'a reason' }].map(line => JSON.stringify(line)).join('\n')
  const stays = staysEnglish(`${list}\n`)
  assert.equal(stays.size, 3)
  const without = build(site, memoryOf(lines)).file
  assert.equal(without.get('birds').get(idOf(third))['Power text'], 'Maschinentext')
  const { file, counted } = build(site, memoryOf(lines), { stays })
  assert.equal(file.get('birds').has(idOf(third)), false, 'a card whose only text stays English has no entry')
  assert.deepEqual(file.get('birds').get(idOf(first)), { 'English name': first, 'Common name': 'Maschinenname', 'Power text': null, 'Flavor text': null, Note: null, ...noFlags, m: ['Common name'] })
  // The list is about what a machine may not translate: a printed text stands.
  assert.equal(file.get('birds').get(idOf(second))['Common name'], 'Gedruckter Name')
  assert.deepEqual(file.get('other').get('Reset'), { Translated: null })
  assert.ok(counted.staysEnglish > 0)
})

test('a machine\'s line never stands where a printed text or a text by people does', () => {
  // A memory holds one line under a key, so the two can only meet as a card's own line and the plain
  // one. The card's own line is taken first, but not a machine's before a person's.
  const other = english(first)['Flavor text']
  const { file } = build(site, memoryOf([
    { kind: 'power', en: sharedPower, t: 'gedruckt', ...printed },
    { kind: 'power', en: sharedPower, ctx: first, t: 'Maschine', ...machine },
    { kind: 'flavor', en: other, t: 'von Leuten', ...people('a reader') },
    { kind: 'flavor', en: other, ctx: first, t: 'Maschine', ...machine },
    { kind: 'name', en: second, ctx: second, t: 'Maschine', ...machine },
    { kind: 'name', en: second, t: 'Gedruckt', ...printed },
  ]))
  assert.deepEqual(file.get('birds').get(idOf(first)), { 'English name': first, 'Common name': null, 'Power text': 'gedruckt', 'Flavor text': 'von Leuten', Note: null,
    ...noFlags, c: { 'Flavor text': 'a reader' } })
  assert.equal(file.get('birds').get(idOf(second))['Common name'], 'Gedruckt')
  assert.ok(!dump(file).includes('Maschine'))
  // A printed text that was typed in for other cards only is not this card's: there the machine's stands.
  const some = build(site, memoryOf([
    { kind: 'power', en: sharedPower, t: 'gedruckt', ...printed, on: [second] },
    { kind: 'power', en: sharedPower, ctx: first, t: 'Maschine', ...machine },
  ])).file
  assert.deepEqual([first, second, third].map(card => some.get('birds').get(idOf(card))?.['Power text']), ['Maschine', 'gedruckt', undefined])
})

test('a printed text is given to the cards it was typed in for, and with `shared` to every card that prints its English', () => {
  const memory = memoryOf([{ kind: 'power', en: sharedPower, t: 'gedruckt', ...printed, on: [first, second] }])
  const typed = build(site, memory).file.get('birds')
  assert.deepEqual([first, second, third, fourth].map(card => typed.has(idOf(card))), [true, true, false, false])
  const shared = build(site, memory, { shared: true }).file.get('birds')
  assert.equal(shared.get(idOf(first)).o, undefined)
  // The workbook says nothing of the third card itself, so its flags are the English card's.
  assert.deepEqual(shared.get(idOf(third)), { 'English name': third, 'Common name': null, 'Power text': 'gedruckt', 'Flavor text': null, Note: null, ...englishFlags(third), o: ['Power text'] })
})

test('a name gets its capital by the rules of its language', () => {
  assert.equal(asTitle('tyranovec zelenavý', 'cs'), 'Tyranovec zelenavý')
  assert.equal(asTitle('Already', 'de'), 'Already')
  assert.equal(asTitle('ızgara', 'tr'), 'Izgara')
  assert.equal(asTitle('ibis', 'tr'), 'İbis')
  assert.equal(asTitle('ibis', 'de'), 'Ibis')
  assert.equal(asTitle('ijsvogel', 'nl'), 'IJsvogel')
  assert.equal(asTitle('ijsvogel', 'nl-BE'), 'IJsvogel')
  assert.equal(asTitle('ʻakepa', 'en'), 'ʻakepa')
  assert.equal(asTitle('', 'de'), '')
})

test('the order of a file\'s rows is the order of the language\'s workbook', () => {
  // Rows that were added to a workbook later stand at its end, whatever their id: a file built in the
  // order of the ids would be the same texts and another file.
  // Read from the file's text: a program's reading lists keys that are numbers in rising order.
  const text = read('src/assets/data/i18n/de.json')
  const de = [...text.slice(text.indexOf('\n  "birds": {'), text.indexOf('\n  "bonuses": {')).matchAll(/^ {4}"(\d+)": \{$/gm)].map(([, id]) => id)
  assert.equal(de.length, Object.keys(JSON.parse(text).birds).length)
  const rows = table(readWorkbook(fs.readFileSync(path.join(at.workbooks, 'de.xlsx'))), 'Birds').rows.map(row => String(row.id))
  assert.deepEqual(de, rows.filter(id => de.includes(id)))
  assert.notDeepEqual(de, [...de].sort((a, b) => a - b), 'and that is not the order of the ids')
})

// =============================================================================================
// a language's rulings
// =============================================================================================

const json = file => JSON.parse(read(file))
const general = json('src/assets/data/general.json')
// A ruling written about a card, with a link to a card and a symbol in it, and two general rulings.
const linked = json('src/assets/data/master.json').flatMap(card => card.rulings ?? [])
  .find(ruling => /<strong applink="[^"]*">/.test(ruling.text) && /\[[a-z-]+\]/.test(ruling.text))
const [link] = linked.text.match(/<strong applink="[^"]*">/)
const [symbol] = linked.text.match(/\[[a-z-]+\]/)
const [one, two, three] = Object.values(general).filter(ruling => ruling.name && ruling.text !== linked.text)

const rulingsOf = lines => {
  const memory = new Memory({ site: 'wingsearch', language: 'zz', part: 'rulings' })
  for (const line of lines) memory.lines.set(`${line.kind}\u0000${line.en}\u0000${line.ctx ?? ''}`, line)
  return Memory.parse(memory.text())
}
const rulebook = { from: 'official', source: 'the rulebook of the edition' }

test('a rulings memory is built into translations by their English text, each with who made it', () => {
  const { file, problems, count } = buildRulings(rulingsOf([
    { kind: 'ruling', en: linked.text, id: linked.id, t: `Zzz ${link}die Karte</strong> ${symbol}`, ...machine },
    { kind: 'ruling.general', en: one.text, id: one.id, t: 'Zzz von Leuten', ...people('a reader'), issue: 7 },
    { kind: 'ruling.general', en: two.text, id: two.id, t: 'Zzz aus dem Regelheft', ...rulebook },
    { kind: 'ruling.heading', en: one.name, t: 'Zzz Kopf', ...machine },
  ]))
  assert.deepEqual(problems, [])
  assert.equal(count, 4)
  assert.deepEqual([...file.keys()], ['rulings', 'headings'])
  // A machine's text says so, a text by people names them, a publisher's text has no mark.
  assert.deepEqual(Object.fromEntries(file.get('rulings')), {
    [linked.text]: { t: `Zzz ${link}die Karte</strong> ${symbol}`, m: true },
    [one.text]: { t: 'Zzz von Leuten', c: 'a reader' },
    [two.text]: { t: 'Zzz aus dem Regelheft' },
  })
  assert.deepEqual(Object.fromEntries(file.get('headings')), { [one.name]: { t: 'Zzz Kopf', m: true } })
  // As the site is given it: ASCII only, like a language file, and it reads back the same.
  const text = dump(file)
  assert.match(text, /^\{\n {2}"rulings": \{\n {4}"/)
  assert.doesNotMatch(text, /[^\n -~]/)
  assert.deepEqual(JSON.parse(text).rulings[one.text], { t: 'Zzz von Leuten', c: 'a reader' })
  // No id is in the file: a ruling is found by what it says, and one id can stand on several texts.
  assert.doesNotMatch(text, new RegExp(`"${linked.id}"`))
})

test('an orphan and a text that stays English are no part of a rulings file', () => {
  const lines = [
    { kind: 'ruling.general', en: one.text, id: one.id, t: 'Zzz verwaist', ...machine, orphan: true },
    { kind: 'ruling.general', en: two.text, id: two.id, t: 'Zzz bleibt Englisch', ...machine },
    { kind: 'ruling.general', en: three.text, id: three.id, t: 'Zzz von Leuten', ...people('a reader') },
    { kind: 'ruling.heading', en: two.name, t: 'Zzz Kopf', ...machine },
  ]
  const stays = staysEnglish([{ kind: 'ruling.general', en: two.text }, { kind: 'ruling.general', en: three.text }].map(row => JSON.stringify(row)).join('\n'))
  const { file, problems, count } = buildRulings(rulingsOf(lines), stays)
  assert.deepEqual(problems, [])
  // The list is about a machine's lines: a text by people stands.
  assert.deepEqual([...file.get('rulings').keys()], [three.text])
  assert.deepEqual([...file.get('headings').keys()], [two.name])
  assert.equal(count, 2)
  // Without the list the machine's line is built, and the orphan still is not.
  assert.deepEqual([...buildRulings(rulingsOf(lines)).file.get('rulings').keys()].sort(), [two.text, three.text].sort())
})

test('a translated ruling has the markup and the symbols of its English text and no other', async t => {
  const built = line => buildRulings(rulingsOf([{ kind: 'ruling', en: linked.text, id: linked.id, ...machine, ...line }]))
  const refused = (line, why) => {
    const { file, problems, count } = built(line)
    assert.equal(count, 0, 'the line is not built')
    assert.equal(file.get('rulings').size + file.get('headings').size, 0)
    assert.equal(problems.length, 1)
    assert.match(problems[0], why)
    assert.ok(problems[0].startsWith(`${line.kind ?? 'ruling'} ${linked.id} `), 'the problem names the line')
  }
  await t.test('as its English has them, it is built', () => {
    assert.deepEqual(built({ t: `${symbol} Zzz ${link}Karte</strong>` }).problems, [])
    assert.deepEqual(built({ t: 'Zzz, ohne Verweis und ohne Symbol' }).problems, [], 'a translation need not use them')
  })
  await t.test('a tag of its own', () => refused({ t: 'Zzz <img src="x" onerror="alert(1)">' }, /markup its English text does not have: <img src="x" onerror="alert\(1\)">$/))
  await t.test('a link to another card', () => refused({ t: `Zzz ${link.replace(/\d+/, '99999')}Karte</strong>` }, /markup its English text does not have: <strong applink="\/card\/99999">$/))
  await t.test('a link out of the site', () => refused({ t: 'Zzz <a href="https://example.com">hier</a>' }, /markup its English text does not have: <a href="https:\/\/example.com"> <\/a>$/))
  await t.test('a symbol of its own', () => refused({ t: 'Zzz [kein-symbol]' }, /a symbol its English text does not have: \[kein-symbol\]$/))
  // A tag that is opened and not closed holds no tag to find. The page writes a picture in the place
  // of the symbol after it, and that picture's own markup closes the tag: the page then holds it.
  const notClosed = /the translation has a `<` that is no part of a tag of its English text/
  await t.test('a tag that is not closed, before a symbol', () => refused({ t: `Zzz <img src=x onerror=alert(1) ${symbol}` }, notClosed))
  await t.test('a tag that is not closed, at the text\'s end', () => refused({ t: `Zzz ${symbol} <img src=x onerror=alert(1)` }, notClosed))
  await t.test('a tag of its English text that is not closed', () => refused({ t: `Zzz ${link.slice(0, -1)} onclick=alert(1) ${symbol}` }, notClosed))
  await t.test('a less-than sign', () => refused({ t: 'Zzz 3 < 5' }, notClosed))
  await t.test('a greater-than sign, and a less-than sign as a page writes it, are built', () => {
    assert.deepEqual(built({ t: 'Zzz >65 cm, und 3 > 2' }).problems, [])
    assert.deepEqual(built({ t: 'Zzz &lt;65 cm' }).problems, [])
  })
  await t.test('a heading is held to the same', () => {
    const heading = translation => buildRulings(rulingsOf([{ kind: 'ruling.heading', en: one.name, t: translation, ...machine }]))
    assert.match(heading('Zzz <b').problems[0], notClosed)
    assert.match(heading('Zzz <b>Kopf</b>').problems[0], /markup its English text does not have: <b> <\/b>$/)
    assert.equal(heading('Zzz > Kopf').count, 1)
  })
  await t.test('no translation', () => refused({ t: '  ' }, /the line has no translation$/))
  await t.test('a kind that is no ruling', () => refused({ kind: 'power', t: 'Zzz' }, /not a kind of line a rulings memory has$/))
  await t.test('two translations of one English text', () => {
    const { file, problems } = buildRulings(rulingsOf([
      { kind: 'ruling', en: one.text, id: one.id, t: 'Zzz so', ...machine },
      { kind: 'ruling.general', en: one.text, id: one.id, t: 'Zzz anders', ...machine },
    ]))
    assert.equal(file.get('rulings').size, 1)
    assert.match(problems[0], /this English text has two translations/)
    // The same translation under both kinds is one text.
    assert.deepEqual(buildRulings(rulingsOf([
      { kind: 'ruling', en: one.text, id: one.id, t: 'Zzz so', ...machine },
      { kind: 'ruling.general', en: one.text, id: one.id, t: 'Zzz so', ...machine },
    ])).problems, [])
  })
})

test('the builder and the site take a translated ruling by one rule: the examples the two share', () => {
  // The site looks at a translation again when the rulings file arrives, because the file is data.
  // Two copies of a rule can come apart, so both are held to one list: this test holds the builder's,
  // and src/app/ruling-texts.service.spec.ts the site's.
  const { english, translations } = json('src/app/ruling-texts.fixture.json')
  assert.ok(translations.filter(one => one.fits).length > 2 && translations.filter(one => !one.fits).length > 2)
  assert.equal(new Set(translations.map(one => one.text)).size, translations.length, 'an example that stands twice')
  for (const { what, text, fits } of translations) {
    assert.equal(unfit(english, text) === '', fits, `${what}: ${JSON.stringify(text)}`)
    // And as a line of a memory: built, or named as a problem.
    const { count, problems } = buildRulings(rulingsOf([{ kind: 'ruling', en: english, id: 'an-id', t: text, ...machine }]))
    assert.deepEqual([count, problems.length], fits ? [1, 0] : [0, 1], what)
  }
  // The example the rule was once blind to is on the list.
  assert.ok(translations.some(one => !one.fits && /<img[^>]*\[[a-z-]+\]$/.test(one.text)), 'a tag that is not closed, before a symbol')
  const spec = read('src/app/ruling-texts.service.spec.ts')
  assert.match(spec, /import Fixture from '\.\/ruling-texts\.fixture\.json'/)
  assert.match(spec, /expect\(fits\(english, one\.text\)\)\.withContext\(one\.what\)\.toBe\(one\.fits\)/, 'the site\'s spec tries every example')
  assert.match(read('src/app/ruling-texts.service.ts'), /fits\(english, row\.t\)/, 'and the site asks the rule of every row of a rulings file')
})

test('every English ruling and heading fits the rule as its own translation', () => {
  // A translation may not hold a `<` that is no part of a tag of its English text. An English text
  // with a bare `<` could then have no translation that says the same; it is written `&lt;` there too.
  const texts = new Set([...Object.values(general), ...['master.json', 'hummingbirds.json', 'bonus.json'].flatMap(file => json(`src/assets/data/${file}`))
    .flatMap(card => card.rulings ?? [])].flatMap(ruling => [ruling.text, ruling.name]).filter(Boolean))
  assert.ok(texts.size > 400)
  assert.deepEqual([...texts].filter(text => unfit(text, text)), [])
  assert.deepEqual([...texts].filter(text => text.replace(/<[^<>]*>/g, '').includes('<')), [], 'an English ruling with a `<` that opens no tag')
  // Such a text would not fit, also where a tag follows the sign: a tag is one `<` and the next `>`.
  assert.match(unfit('Zzz 3 < 5 <i>so</i>', 'Zzz 3 < 5 <i>so</i>'), /a `<` that is no part of a tag/)
  assert.equal(unfit('Zzz 3 &lt; 5 <i>so</i>', 'Zzz 3 &lt; 5 <i>so</i>'), '')
})

test('the builder writes a language\'s rulings file, and the language file says that there is one', async t => {
  const folder = scratch(t)
  const memories = path.join(folder, 'tm'), out = path.join(folder, 'out')
  fs.mkdirSync(memories)
  const language = path.join(out, 'zz.json'), rulings = path.join(out, 'rulings', 'zz.json')
  fs.writeFileSync(path.join(memories, 'zz.jsonl'), memoryOf([{ kind: 'name', en: first, t: 'Zzz Name', ...machine }]).text())
  const write = lines => fs.writeFileSync(path.join(memories, 'zz.rulings.jsonl'), rulingsOf(lines).text())
  const builds = (options = {}) => runBuild({ at, memories, out, codes: ['zz'], ...options }).zz
  const parameters = () => JSON.parse(fs.readFileSync(language, 'utf8')).parameters

  await t.test('without a rulings memory: no rulings file, and nothing in the language file', () => {
    assert.equal(builds().rulings, 0)
    assert.deepEqual(parameters(), { 'Show bonus cards match symbols': { Value: false } })
    assert.equal(fs.existsSync(rulings), false)
  })
  await t.test('with one: the file, and the parameter', () => {
    write([{ kind: 'ruling.general', en: one.text, id: one.id, t: 'Zzz', ...machine }, { kind: 'ruling.heading', en: one.name, t: 'Zzz Kopf', ...machine }])
    assert.deepEqual(builds({ check: true }).differs.sort(), ['zz.json', 'rulings/zz.json'].map(name => path.relative(root, path.join(out, name))).sort(), 'a check says what is not built yet')
    assert.equal(fs.existsSync(rulings), false, 'and writes nothing')
    assert.equal(builds().rulings, 2)
    assert.deepEqual(parameters(), { 'Show bonus cards match symbols': { Value: false }, [HAS_RULINGS]: { Value: true } })
    assert.deepEqual(JSON.parse(fs.readFileSync(rulings, 'utf8')), { rulings: { [one.text]: { t: 'Zzz', m: true } }, headings: { [one.name]: { t: 'Zzz Kopf', m: true } } })
    assert.deepEqual(builds({ check: true }).differs, [], 'built, a second run finds nothing to do')
  })
  await t.test('a rulings file that was changed by hand is found', () => {
    const text = fs.readFileSync(rulings, 'utf8')
    fs.writeFileSync(rulings, text.replace('"Zzz"', '"Zzy"'))
    assert.deepEqual(builds({ check: true }).differs, [path.relative(root, rulings)])
    builds()
    assert.equal(fs.readFileSync(rulings, 'utf8'), text)
  })
  await t.test('a line that is refused fails the command, which names it', () => {
    write([{ kind: 'ruling.general', en: one.text, id: one.id, t: 'Zzz <b>fett</b>', ...machine }, { kind: 'ruling.heading', en: one.name, t: 'Zzz Kopf', ...machine }])
    const ran = spawnSync(process.execPath, [path.join(root, 'scripts/i18n/build.mjs'), 'zz', '--tm', memories, '--out', out], { encoding: 'utf8' })
    assert.equal(ran.status, 1, ran.stdout + ran.stderr)
    assert.match(ran.stderr, /zz, a ruling that is not built: ruling\.general \S+ .*markup its English text does not have: <b> <\/b>/)
    assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(rulings, 'utf8')).rulings), [], 'and the line is in no file')
  })
  await t.test('a memory that builds nothing, and a memory that is gone: the file goes, and the parameter with it', () => {
    write([{ kind: 'ruling.general', en: one.text, id: one.id, t: 'Zzz', ...machine, orphan: true }])
    assert.deepEqual(builds({ check: true }).differs.map(name => name.replace(/ \(.*/, '')).sort(),
      ['zz.json', 'rulings/zz.json'].map(name => path.relative(root, path.join(out, name))).sort())
    assert.equal(builds().rulings, 0)
    assert.equal(fs.existsSync(rulings), false)
    assert.deepEqual(parameters(), { 'Show bonus cards match symbols': { Value: false } })
    write([{ kind: 'ruling.general', en: one.text, id: one.id, t: 'Zzz', ...machine }])
    builds()
    assert.equal(fs.existsSync(rulings), true)
    fs.unlinkSync(path.join(memories, 'zz.rulings.jsonl'))
    builds()
    assert.equal(fs.existsSync(rulings), false)
    assert.equal(HAS_RULINGS in parameters(), false)
  })
})

const rulingsMemories = () => fs.readdirSync(at.memories).filter(file => file.endsWith('.rulings.jsonl')).map(file => file.slice(0, -'.rulings.jsonl'.length)).sort()
const rulingsFiles = () => fs.existsSync(at.rulingsFiles) ? fs.readdirSync(at.rulingsFiles).sort() : []

test('the rulings files are the ones the rulings memories build, and each language file says whether it has one', () => {
  // What a rulings file holds is held with the language files, above: the builder's check reads both.
  const built = rulingsMemories().filter(code => buildRulings(Memory.load(path.join(at.memories, `${code}.rulings.jsonl`))).count)
  assert.deepEqual(rulingsMemories().filter(code => !memoryCodes(at).includes(code)), [], 'a rulings memory of a language that has no memory')
  assert.deepEqual(rulingsFiles(), built.map(code => `${code}.json`), 'src/assets/data/rulings holds a file for every rulings memory that builds anything, and nothing else')
  for (const code of memoryCodes(at))
    assert.equal(HAS_RULINGS in json(`src/assets/data/i18n/${code}.json`).parameters, built.includes(code),
      `${code}: the language file says "${HAS_RULINGS}" exactly where the language has a rulings file`)
  for (const code of rulingsMemories())
    assert.deepEqual(buildRulings(Memory.load(path.join(at.memories, `${code}.rulings.jsonl`))).problems, [], `i18n/tm/${code}.rulings.jsonl has a line that is not built`)
})

test('the site asks for a rulings file where the builder writes it, in a language whose file says it has one', () => {
  const service = read('src/app/ruling-texts.service.ts')
  assert.ok(service.includes(`parameters?.['${HAS_RULINGS}']?.Value`), 'the site reads the parameter the builder writes')
  assert.equal(path.relative(path.join(root, 'src'), at.rulingsFiles).split(path.sep).join('/'), 'assets/data/rulings')
  assert.ok(service.includes('`assets/data/rulings/${language}.json`'), 'and asks for the file in the folder the builder writes to')
  // Every `.json` beside the language files is read as a language file, by the site's tests and its
  // scripts, which is why the rulings have a folder of their own.
  assert.notEqual(at.rulingsFiles, at.languageFiles)
  // The four places that draw a ruling ask the service for its text and for whether it is English.
  for (const [template, texts, headings] of [['bird-card/bird-card-detail/bird-card-detail.component.html', 1, 1], ['bonus-card/bonus-card-detail/bonus-card-detail.component.html', 1, 0],
    ['ruling-card/ruling-card.component.html', 1, 1], ['ruling-finder/ruling-finder.component.html', 1, 1]]) {
    const html = read(`src/app/${template}`).replace(/<!--[\s\S]*?-->/g, '')
    const count = pattern => (html.match(pattern) ?? []).length
    assert.equal(count(/\[appEnglish\]="rulingTexts\.inEnglish\((\w+)\.text\)" \[innerHTML\]="rulingTexts\.text\(\1\.text\) \| iconize \| safe"/g), texts, `${template}: a ruling's text`)
    assert.equal(count(/\[appEnglish\]="rulingTexts\.headingInEnglish\((\w+)\.name\)" \[innerHTML\]="rulingTexts\.heading\(\1\.name\) \| iconize"/g), headings, `${template}: a ruling's heading`)
    // And none draws a ruling's text or heading past the service.
    assert.equal(count(/\[innerHTML\]="(?:ruling|card|entry)\.(?:text|name) /g), 0, `${template}: a ruling drawn without the service`)
    // Under a ruling that is shown in translation, and under no other, the way to its English text,
    // which is the official one: the same ruling's text, handed over as the card data has it.
    assert.equal(count(/@if \(!rulingTexts\.inEnglish\((\w+)\.text\)\) \{\s*<app-ruling-original \[text\]="\1\.text"><\/app-ruling-original>\s*\}/g), texts,
      `${template}: "English original" under a ruling that is not shown in English`)
    assert.equal(count(/<app-ruling-original/g), texts, `${template}: "English original" in no other place`)
  }
})

// The English rulings: every general ruling as general.json has it, and every ruling written about a
// card under that card's English name, in the files' order. Which birds a general ruling reaches is
// not part of it: that changes with every new bird.
const englishRulings = () => {
  const of = (file, name) => json(`src/assets/data/${file}`).filter(card => card.rulings?.length).map(card => [card[name], card.rulings])
  return createHash('sha256').update(JSON.stringify({ general, birds: [...of('master.json', 'Common name'), ...of('hummingbirds.json', 'Common name')],
    bonuses: of('bonus.json', 'Bonus card') })).digest('hex')
}
const ENGLISH_RULINGS = '83a3f8c2a95ea630f5f8668d489fabe809a49dc45a95eced974ab706fb7af304'

test('the English rulings are the ones they were', () => {
  assert.equal(englishRulings(), ENGLISH_RULINGS, 'A ruling was changed, added or taken out. If that was meant, put the new hash into ENGLISH_RULINGS. '
    + 'A translated ruling is found by its English text, so in every language that has a rulings memory (i18n/tm/<code>.rulings.jsonl) '
    + 'a ruling whose text was changed is shown in English until its line has followed.')
})

// ---- the texts of the part about the bird: a pages memory ----
//
// A language's translations of the part "The bird" of a card's page are a memory of their own
// (i18n/tm/<code>.pages.jsonl), which scripts/i18n/pages.mjs builds into a file a bird. Those files are
// made with the site and are not committed, so nothing here reads one that the repository holds: a
// test builds from lines it writes, for birds it finds on the list by what their pages hold. A batch
// of pages changes none of them.

const allPages = readPages(at)
/** The first text of the birds' pages that `fits`, with its bird. A bird's page is read when it is first looked at. */
const pageText = (fits, what) => {
  for (const bird of allPages) {
    const text = bird.texts.find(one => fits(one, bird))
    if (text) return { bird, ...text }
  }
  assert.fail(`no bird's page has ${what}: the test needs another example`)
}
// The source's own words: a statement the record calls so, and a text that the page sets between quotation marks.
const sourcesOwn = (text, bird) => !!text.quoted || (text.mark === 'fact' && NEVER.facts.includes(bird.kinds.get(text.id)))
// A text that stands twice on a page is one text, and is the source's own where one of its places is.
const canHaveALine = ({ mark, en }, bird) => PAGE_MARKS.includes(mark) && inWords(en)
  && !bird.texts.some(one => one.mark === mark && one.en === en && sourcesOwn(one, bird)) && !(mark === 'label' && bird.labels.has(plain(en)))
const plainFact = pageText((text, bird) => text.mark === 'fact' && !text.en.includes('<') && bird.kinds.get(text.id) === 'say', 'a statement without a tag')
const taggedFact = pageText((text, bird) => text.mark === 'fact' && /<small/.test(text.en) && canHaveALine(text, bird), 'a statement with a tag')
const ownTitle = pageText((text, bird) => text.mark === 'label' && canHaveALine(text, bird), 'a title of its own')
const fixedWord = pageText((text, bird) => text.mark === 'label' && inWords(text.en) && bird.labels.has(plain(text.en)), 'a fixed word')
const aPlace = pageText(text => text.mark === 'area' && inWords(text.en), 'a place of the map')
const aPassage = pageText(text => text.mark === 'passage', 'a passage')
const ownWords = pageText((text, bird) => text.mark === 'fact' && NEVER.facts.includes(bird.kinds.get(text.id)), 'a statement that is the source\'s own words')
const aFigure = pageText(text => text.mark === 'label' && !inWords(text.en), 'a figure of a scale')
// A place that Wikipedia names in a map's legend stands between quotation marks; its word under a food picture does not.
const wikipediasWord = (text, bird) => text.mark === 'fact' && bird.kinds.get(text.id) === 'wpw'
const quotedWord = pageText((text, bird) => wikipediasWord(text, bird) && text.quoted, 'a word of Wikipedia\'s between quotation marks')
const plainWord = pageText((text, bird) => wikipediasWord(text, bird) && canHaveALine(text, bird), 'a word of Wikipedia\'s without quotation marks')

const pagesMemoryOf = lines => {
  const memory = new Memory({ site: 'wingsearch', language: 'zz', part: 'pages' })
  for (const line of lines) memory.lines.set(`${line.kind}\u0000${line.en}\u0000${line.ctx ?? ''}`, line)
  return Memory.parse(memory.text())
}
const lineFor = (text, more) => ({ kind: `${PAGE_KIND}${text.mark}`, en: text.en, ...more })
/** A translation that keeps what its English text holds in tags: a word before it. */
const zzz = text => `Zzz ${text.en}`
const naturalEarth = { from: 'community', by: 'Natural Earth', licence: 'public domain' }

/** The folders of the repository, with a list of the birds that names `birds` alone. */
const withBirds = (t, birds) => {
  const folder = scratch(t)
  fs.writeFileSync(path.join(folder, 'index.json'), JSON.stringify({ birds: Object.fromEntries(birds.map(bird => [bird.name, bird.slug])) }))
  for (const bird of birds) fs.copyFileSync(path.join(at.birdSides, `${bird.slug}.json`), path.join(folder, `${bird.slug}.json`))
  return { ...at, birdSides: folder }
}

test('the builder and the site read a part\'s texts, and take a translation, by one rule: the examples the two share', () => {
  const { markup, texts, quoted, english, translations } = json('src/app/bird-side/bird-texts.fixture.json')
  // What an element holds is the key a translation is found by, so the two readers have to write it one way.
  assert.deepEqual(textsOf(markup).map(({ mark, en }) => ({ mark, en })), texts)
  // Which of them stand between quotation marks is the builder's to know: it writes no line's text into a file for such a text.
  assert.deepEqual(textsOf(markup).filter(text => text.quoted).map(text => text.en), quoted)
  assert.ok(quoted.length >= 3 && texts.some(text => text.mark === 'fact' && !quoted.includes(text.en) && !text.en.includes('<')))
  assert.ok(texts.some(text => text.en.includes('<small')) && texts.some(text => text.en.includes('&amp;')) && texts.some(text => text.en.includes(' ')))
  assert.ok(translations.filter(one => one.fits).length > 2 && translations.filter(one => !one.fits).length > 5)
  assert.equal(new Set(translations.map(one => one.text)).size, translations.length, 'an example that stands twice')
  for (const { what, text, fits } of translations)
    assert.equal(unfitText(english, text) === '', fits, `${what}: ${JSON.stringify(text)}`)
  // The rule of a translated ruling is part of it, and every example that rule refuses is refused here.
  for (const { what, text } of translations.filter(one => unfit(english, one.text)))
    assert.notEqual(unfitText(english, text), '', what)
  const spec = read('src/app/bird-side/bird-side.spec.ts')
  assert.match(spec, /import Fixture from '\.\/bird-texts\.fixture\.json'/)
  assert.match(spec, /expect\(fitsText\(Fixture\.english, one\.text\)\)\.withContext\(one\.what\)\.toBe\(one\.fits\)/, 'the site\'s spec tries every translation')
  assert.match(spec, /expect\(textsIn\(nodes\)\.map\(\(\{ mark, english \}\) => \(\{ mark, en: english \}\)\)\)\.toEqual\(Fixture\.texts\)/, 'and reads the same texts')
  // The two lists of marks, and of what a text can hold, are one.
  const site = read('src/app/bird-side/bird-texts.ts')
  const listed = name => JSON.parse(site.match(new RegExp(`export const ${name} = (\\[[^\\]]*\\])`))[1].replace(/'/g, '"'))
  assert.deepEqual(listed('TEXT_MARKS'), PAGE_MARKS)
  assert.deepEqual(listed('NEVER_MARKS'), NEVER.marks)
  assert.deepEqual(listed('INLINE'), INLINE)
})

test('a pages memory is built into a file a bird: each text by its English, with who made it', () => {
  const birds = [...new Set([plainFact.bird, taggedFact.bird, ownTitle.bird, aPlace.bird])]
  const lines = [
    lineFor(plainFact, { t: 'Zzz, ein Satz.', ...machine }),
    lineFor(taggedFact, { t: zzz(taggedFact), ...machine }),
    lineFor(ownTitle, { t: 'Zzz Titel', ...people('Vogelfreunde Köln') }),
    lineFor(aPlace, { t: 'Zzz Ort', ...naturalEarth }),
  ]
  const { files, problems, counted } = buildPages(birds, pagesMemoryOf(lines))
  assert.deepEqual(problems, [])
  const built = slug => JSON.parse(dump(files.get(slug)))
  assert.deepEqual(built(plainFact.bird.slug).texts.fact[plainFact.en], { t: 'Zzz, ein Satz.', m: true })
  assert.deepEqual(built(taggedFact.bird.slug).texts.fact[taggedFact.en], { t: zzz(taggedFact), m: true })
  assert.deepEqual(built(ownTitle.bird.slug).texts.label[ownTitle.en], { t: 'Zzz Titel', c: 'Vogelfreunde Köln' })
  // A place's name from the map's own data set is a line by people, with who it is by: no machine made it.
  assert.deepEqual(built(aPlace.bird.slug).texts.area[aPlace.en], { t: 'Zzz Ort', c: 'Natural Earth' })
  for (const bird of birds) {
    const file = built(bird.slug)
    assert.equal(file.bird, bird.name)
    // What a file holds is texts of that bird's page that can have a line, and `rest` is how many of them it lacks.
    const can = new Set(bird.texts.filter(text => canHaveALine(text, bird)).map(text => `${text.mark}\u0000${text.en}`))
    const has = Object.entries(file.texts).flatMap(([mark, texts]) => Object.keys(texts).map(en => `${mark}\u0000${en}`))
    assert.deepEqual(has.filter(key => !can.has(key)), [])
    assert.equal(file.rest, can.size - has.length, bird.slug)
    assert.ok(file.rest > 0)
    assert.deepEqual(Object.keys(file.texts), PAGE_MARKS.filter(mark => mark in file.texts), 'the marks in the one order')
  }
  assert.ok(counted.machine >= 2 && counted.community >= 2 && counted.official === 0)
  // A bird none of whose texts has a line has no file.
  assert.equal(buildPages(birds, pagesMemoryOf([lineFor(plainFact, { t: 'Zzz', ...machine })])).files.size, 1)
})

test('a text is found on every bird\'s page that has it; a bird\'s own line before the plain one, a person\'s before a machine\'s', () => {
  // A text that the pages of two birds have: the name of a source, as a rule.
  const first = allPages[0]
  const second = allPages.find(bird => bird !== first && bird.texts.some(text => first.texts.some(one => canHaveALine(one, first) && one.mark === text.mark && one.en === text.en)))
  const shared = first.texts.find(one => canHaveALine(one, first) && second.texts.some(text => one.mark === text.mark && one.en === text.en))
  const of = (lines, bird) => JSON.parse(dump(buildPages([first, second], pagesMemoryOf(lines)).files.get(bird.slug))).texts[shared.mark][shared.en]
  const plainLine = lineFor(shared, { t: 'Zzz für alle', ...machine })
  assert.deepEqual([of([plainLine], first), of([plainLine], second)], [{ t: 'Zzz für alle', m: true }, { t: 'Zzz für alle', m: true }])
  const own = lineFor(shared, { ctx: second.cards[0], t: 'Zzz nur hier', ...machine })
  assert.deepEqual([of([plainLine, own], first), of([plainLine, own], second)], [{ t: 'Zzz für alle', m: true }, { t: 'Zzz nur hier', m: true }])
  // A machine's line of a bird's own does not stand where people wrote the plain one.
  const byPeople = lineFor(shared, { t: 'Zzz von Menschen', ...people('Vogelfreunde Köln') })
  assert.deepEqual(of([byPeople, own], second), { t: 'Zzz von Menschen', c: 'Vogelfreunde Köln' })
  // A line of a card that is not the bird's is no line of its page.
  const elsewhere = lineFor(plainFact, { ctx: 'No Such Bird', t: 'Zzz', ...machine })
  const { files, counted } = buildPages([plainFact.bird], pagesMemoryOf([elsewhere]))
  assert.deepEqual([files.size, counted.unused], [0, 1])
})

test('what a pages memory does not build: a line no page has, an orphan, a text that stays English', () => {
  const birds = [plainFact.bird]
  const builds = (lines, stays) => buildPages(birds, pagesMemoryOf(lines), stays)
  const good = lineFor(plainFact, { t: 'Zzz', ...machine })
  // A statement that was reworded: its line is the line of a text that no page has any more. It is
  // built nowhere, counted, and no problem: the text is shown in English until its line has followed.
  const reworded = { ...good, en: `${plainFact.en} And then some.` }
  const { files, problems, counted } = builds([good, reworded])
  assert.deepEqual([problems, counted.unused, counted.machine], [[], 1, 1])
  assert.deepEqual(Object.keys(JSON.parse(dump(files.get(plainFact.bird.slug))).texts.fact), [plainFact.en])
  assert.deepEqual([builds([reworded]).files.size, builds([reworded]).counted.unused], [0, 1])
  assert.equal(builds([{ ...good, orphan: true }]).files.size, 0)
  // The list of what stays English holds for a machine's line, and not for a line people wrote.
  const stays = staysEnglish(`${JSON.stringify({ kind: good.kind, en: good.en })}\n`)
  assert.equal(builds([good], stays).files.size, 0)
  assert.equal(builds([{ ...good, ...people('Vogelfreunde Köln') }], stays).files.size, 1)
})

test('a line that a pages memory may not have is refused, and named: each planted fault', async t => {
  const birds = [...new Set([plainFact, taggedFact, ownTitle, fixedWord, aPassage, ownWords, aFigure].map(text => text.bird))]
  const problemsOf = lines => buildPages(birds, pagesMemoryOf(lines))
  const refused = (line, why) => {
    const { files, problems } = problemsOf([line])
    assert.equal(problems.length, 1, JSON.stringify(problems))
    assert.match(problems[0], why)
    assert.ok(problems[0].startsWith(`${line.kind} `), 'the problem names the line')
    assert.equal(files.size, 0, 'and the line is in no file')
  }
  await t.test('the fault-free lines pass', () => {
    assert.deepEqual(problemsOf([lineFor(plainFact, { t: 'Zzz', ...machine }), lineFor(taggedFact, { t: zzz(taggedFact), ...machine })]).problems, [])
  })
  await t.test('a tag its English text lacks', () => refused(lineFor(plainFact, { t: 'Zzz <b>fett</b>', ...machine }), /markup its English text does not have: <b> <\/b>/))
  await t.test('a tag that is opened and not closed', () => refused(lineFor(plainFact, { t: 'Zzz <img src=x onerror=alert(1)', ...machine }), /a `<` that is no part of a tag/))
  await t.test('without a tag its English text has', () => refused(lineFor(taggedFact, { t: `Zzz ${plain(taggedFact.en)}`, ...machine }), /does not have the tags of its English text, each as often/))
  await t.test('its tags closed out of turn', () => {
    const [open] = taggedFact.en.match(/<small[^>]*>/)
    const turned = taggedFact.en.replace(open, '\u0000').replace('</small>', open).replace('\u0000', '</small>')
    assert.notEqual(turned, taggedFact.en)
    refused(lineFor(taggedFact, { t: turned, ...machine }), /closes a tag that is not the one it opened last/)
  })
  await t.test('a symbol its English text lacks', () => refused(lineFor(plainFact, { t: 'Zzz [egg]', ...machine }), /a symbol its English text does not have: \[egg\]/))
  await t.test('no translation', () => refused(lineFor(plainFact, { t: ' ', ...machine }), /has no translation/))
  await t.test('a passage: the source\'s own words', () => refused(lineFor(aPassage, { t: 'Zzz', ...machine }), /the source’s own words, which are shown as they were written/))
  await t.test('a statement that is a book\'s or an article\'s own words', () => refused(lineFor(ownWords, { t: zzz(ownWords), ...machine }), /the source’s own words on the page of /))
  await t.test('a text between quotation marks, whatever the record calls it', () => {
    const line = lineFor(quotedWord, { t: zzz(quotedWord), ...machine })
    const { files, problems } = buildPages([quotedWord.bird], pagesMemoryOf([line]))
    assert.equal(files.size, 0)
    assert.equal(problems.length, 1, JSON.stringify(problems))
    assert.match(problems[0], /^page\.fact .*: the text stands between quotation marks on the page of .*: quoted words are the source’s own/)
  })
  await t.test('a fixed word of the site\'s', () => refused(lineFor(fixedWord, { t: 'Zzz', ...machine }), /one of the site’s fixed words .* row of the Other sheet/))
  await t.test('a figure', () => refused(lineFor(aFigure, { t: 'Zzz', ...machine }), /holds no letter: a figure is shown as it was written/))
  await t.test('a kind that is none of a pages memory', () => {
    refused({ kind: 'ruling', en: plainFact.en, t: 'Zzz', ...machine }, /not a kind of line a pages memory has/)
    refused({ kind: 'page.heading', en: plainFact.en, t: 'Zzz', ...machine }, /not a kind of line a pages memory has/)
  })
  await t.test('a refused line beside a good one: the good one is built', () => {
    const { files, problems } = problemsOf([lineFor(plainFact, { t: 'Zzz', ...machine }), lineFor(aPassage, { t: 'Zzz', ...machine })])
    assert.equal(problems.length, 1)
    assert.deepEqual([...files.keys()], [plainFact.bird.slug])
  })
})

test('a text that is the site\'s statement on one page and a source\'s own word on another is built on the first alone', t => {
  // "insects" is such a text: a word of this site's on some pages and a quoted word on others.
  let found
  for (const bird of allPages) {
    const own = bird.texts.find(text => text.mark === 'fact' && NEVER.facts.includes(bird.kinds.get(text.id)))
    const other = own && allPages.find(one => one !== bird && one.texts.some(text => text.mark === 'fact' && text.en === own.en && canHaveALine(text, one)))
    if (other) {
      found = { own, bird, other }
      break
    }
  }
  if (!found) return t.diagnostic('no text of the pages is of both kinds today')
  const line = lineFor(found.own, { t: zzz(found.own), ...machine })
  const { files, problems } = buildPages([found.bird, found.other], pagesMemoryOf([line]))
  assert.deepEqual(problems, [])
  assert.deepEqual([...files.keys()], [found.other.slug])
  // Where the one page that has it has it as the source's word, the line is a problem.
  assert.equal(buildPages([found.bird], pagesMemoryOf([line])).problems.length, 1)
})

test('a word of Wikipedia\'s has a line where the page sets it without quotation marks, and none on a page that quotes it', () => {
  // Under a food picture the word stands as the page's own; in a map's legend it stands between quotation marks.
  const line = lineFor(plainWord, { t: zzz(plainWord), ...machine })
  const { files, problems } = buildPages([plainWord.bird], pagesMemoryOf([line]))
  assert.deepEqual(problems, [])
  assert.deepEqual(JSON.parse(dump(files.get(plainWord.bird.slug))).texts.fact[plainWord.en], { t: zzz(plainWord), m: true })
  // The same line beside a page that quotes its text: built on the first page alone, and no problem.
  const quotes = allPages.find(bird => bird !== plainWord.bird && bird.texts.some(text => text.mark === 'fact' && text.en === plainWord.en && text.quoted))
  if (quotes) assert.deepEqual([...buildPages([plainWord.bird, quotes], pagesMemoryOf([line])).files.keys()], [plainWord.bird.slug])
  // A text that one page has both ways is quoted words there, and has no line on that page.
  const both = { ...quotedWord.bird, texts: [...quotedWord.bird.texts, { mark: 'fact', id: 'planted', en: quotedWord.en }] }
  both.kinds = new Map([...quotedWord.bird.kinds, ['planted', 'say']])
  assert.equal(buildPages([both], pagesMemoryOf([lineFor(quotedWord, { t: zzz(quotedWord), ...machine })])).files.size, 0)
  // The reader, on the forms a page writes: the marks stand outside the element, with or without words left out.
  const read = markup => textsOf(markup).map(text => [text.en, !!text.quoted])
  assert.deepEqual(read('<li>“<span class="st" data-fact="a">Alaska</span>”<span class="tie"> <button>i</button></span></li>'), [['Alaska', true]])
  assert.deepEqual(read('<p>“… <span data-fact="a">a rising whistle</span> …”</p>'), [['a rising whistle', true]])
  assert.deepEqual(read('<p>“<span data-fact="a">Total length 3 inches</span> …”</p>'), [['Total length 3 inches', true]])
  assert.deepEqual(read('<p>He said “no”. <span data-fact="a">Plain words</span> and “yes”.</p>'), [['Plain words', false]])
  assert.deepEqual(read('<p><span data-fact="a">It says “far” there.</span></p>'), [['It says “far” there.', false]])
  assert.deepEqual(read('<p>“<span data-fact="a">One</span>” and <span data-fact="b">two</span></p>'), [['One', true], ['two', false]])
  // The second statement of one quotation has no opening mark before it: the closing mark after it says it.
  assert.deepEqual(read('<p>“<span data-fact="a">One call</span>, then <span data-fact="b">another call</span>”</p>'), [['One call', true], ['another call', true]])
  // And a statement before a quotation is none: the mark after it opens one.
  assert.deepEqual(read('<p><span data-fact="a">Plain words</span> “and quoted ones”</p>'), [['Plain words', false]])
})

test('where nothing can be written the builder says so, leaves the files as they are and fails nothing', t => {
  const folder = scratch(t)
  const memories = path.join(folder, 'tm')
  fs.mkdirSync(memories)
  const own = text => lineFor(text, { ctx: text.bird.cards[0], t: zzz(text), ...machine })
  const write = line => fs.writeFileSync(path.join(memories, 'zz.pages.jsonl'), pagesMemoryOf([line]).text())
  write(own(plainFact))
  const command = (out, ...more) => spawnSync(process.execPath, [path.join(root, 'scripts/i18n/pages.mjs'), 'zz', ...more, '--tm', memories, '--out', out], { encoding: 'utf8' })
  // A folder without its write bit stands in for a source that a container has to read only.
  const closed = []
  const close = made => {
    fs.mkdirSync(made, { recursive: true })
    fs.chmodSync(made, 0o555)
    closed.push(made)
    return made
  }
  try {
    // Whoever may write there all the same (root) cannot try this.
    const probe = close(path.join(folder, 'probe'))
    let refused
    try {
      fs.writeFileSync(path.join(probe, 'file'), '')
    } catch (error) {
      refused = error.code
    }
    if (!refused) return t.skip('this user writes into a folder without its write bit, so a folder that cannot be written to cannot be made here')
    assert.equal(refused, 'EACCES')
    const said = /^zz: The pages files could not be written \(nothing can be written in .*\)\. They are left as they are; a part without its file is shown in English\./
    // The language's folder is not there yet, which is every checkout that never built the files.
    const fresh = close(path.join(folder, 'fresh'))
    let ran = command(fresh)
    assert.equal(ran.status, 0, ran.stdout + ran.stderr)
    assert.match(ran.stderr, said)
    assert.deepEqual(fs.readdirSync(fresh), [])
    // The folder is there, with a file of an older build: the file stays as it is.
    const older = path.join(folder, 'older')
    assert.equal(command(older).status, 0)
    const file = path.join(older, 'zz', `${plainFact.bird.slug}.json`)
    const before = fs.readFileSync(file, 'utf8')
    write({ ...own(plainFact), t: `Zzz Zzz ${plainFact.en}` })
    close(path.join(older, 'zz'))
    ran = command(older)
    assert.equal(ran.status, 0, ran.stdout + ran.stderr)
    assert.match(ran.stderr, said)
    assert.equal(fs.readFileSync(file, 'utf8'), before)
    // A check is still a check there: it writes nowhere, and says that the files are not what the memory builds.
    assert.equal(command(older, '--check').status, 1)
    // With nothing to write, the builder has nothing to say of the folder.
    write(own(plainFact))
    ran = command(older)
    assert.equal(ran.status, 0)
    assert.match(ran.stdout, /^zz: as the pages memory builds it\./)
    // A fault of the memory is still a fault where nothing can be written.
    write({ ...own(plainFact), t: 'Zzz <b>fett</b>' })
    assert.equal(command(fresh).status, 1)
  } finally {
    // Before the folder of temporary files is taken away.
    for (const made of closed) fs.chmodSync(made, 0o755)
  }
  // The builder asks before it writes, and takes a refused write by any of its names for the one case.
  const builder = read('scripts/i18n/pages.mjs')
  assert.match(builder, /const unwritten = !check && differs\.length > 0 && !writable\(folder\)/)
  assert.match(builder, /const NOT_WRITTEN = \['EROFS', 'EACCES', 'EPERM'\]/)
})

test('a pages memory over the cap is refused whole', t => {
  const folder = scratch(t)
  const birds = [plainFact.bird, taggedFact.bird]
  const cap = BYTES_A_BIRD * birds.length
  const file = path.join(folder, 'zz.pages.jsonl')
  const good = lineFor(plainFact, { t: 'Zzz', ...machine })
  const padded = size => {
    const lines = [good]
    for (let k = 0; Buffer.byteLength(pagesMemoryOf(lines).text()) < size; k++)
      lines.push({ kind: 'page.fact', en: `A sentence that no page has, number ${k}. ${'Zzz '.repeat(200)}`, t: 'Zzz', ...machine })
    return pagesMemoryOf(lines).text()
  }
  // Under the cap: built.
  fs.writeFileSync(file, padded(cap - 2000).slice(0, -1) + '\n')
  assert.ok(fs.statSync(file).size <= cap)
  assert.equal(pagesOf(birds, folder, 'zz').files.size, 1)
  // Over it: nothing is built, and the problem says both numbers.
  fs.writeFileSync(file, padded(cap + 1))
  assert.ok(fs.statSync(file).size > cap)
  const over = pagesOf(birds, folder, 'zz')
  assert.equal(over.files.size, 0)
  assert.equal(over.problems.length, 1)
  assert.match(over.problems[0], new RegExp(`zz\\.pages\\.jsonl is ${fs.statSync(file).size} bytes, and a pages memory may have ${cap} \\(${BYTES_A_BIRD} for each of the 2 birds`))
  // The cap is one number, a bird: with a bird more on the list the same memory is under it.
  assert.equal(pagesOf([...birds, ownTitle.bird, aPlace.bird, aPassage.bird].filter((bird, k, all) => all.indexOf(bird) === k).concat(allPages.slice(-3)), folder, 'zz').problems.length, 0)
  assert.equal([...read('scripts/i18n/pages.mjs').matchAll(/BYTES_A_BIRD = /g)].length, 1, 'the cap is written once')
  t.diagnostic(`the cap is ${BYTES_A_BIRD} bytes a bird: ${BYTES_A_BIRD * allPages.length} bytes for the ${allPages.length} birds of the list today`)
  // A memory that says it is another language's is refused.
  fs.writeFileSync(file, pagesMemoryOf([good]).text().replace('"language":"zz"', '"language":"yy"'))
  assert.throws(() => pagesOf(birds, folder, 'zz'), /its first line says the language is "yy"/)
  // Without a pages memory there is nothing to say.
  assert.equal(pagesOf(birds, folder, 'yy'), undefined)
})

test('the builder writes a file a bird, the same bytes twice, and the language file names the birds', async t => {
  // The birds of three texts, a bird that has one line of its own, and a bird none of whose texts has a line.
  const [lone, without] = allPages.filter(bird => ![plainFact.bird, taggedFact.bird, aPlace.bird].includes(bird))
  const birds = [...new Set([plainFact.bird, taggedFact.bird, aPlace.bird]), lone]
  const some = withBirds(t, [...birds, without])
  const folder = scratch(t)
  const memories = path.join(folder, 'tm'), out = path.join(folder, 'pages'), files = path.join(folder, 'language')
  fs.mkdirSync(memories)
  fs.writeFileSync(path.join(memories, 'zz.jsonl'), memoryOf([{ kind: 'name', en: first, t: 'Zzz Name', ...machine }]).text())
  const lines = [lineFor(lone.texts.find(text => canHaveALine(text, lone)), { ctx: lone.cards[0], t: 'Zzz allein', ...machine }),
    lineFor(plainFact, { t: 'Zzz', ...machine }), lineFor(taggedFact, { t: zzz(taggedFact), ...machine }), lineFor(aPlace, { t: 'Zzz Ort', ...naturalEarth })]
  const write = rows => fs.writeFileSync(path.join(memories, 'zz.pages.jsonl'), pagesMemoryOf(rows).text())
  const builds = (options = {}) => runPages({ at: some, memories, out, ...options })
  const built = () => fs.existsSync(path.join(out, 'zz')) ? fs.readdirSync(path.join(out, 'zz')).sort() : []
  const parameters = () => JSON.parse(fs.readFileSync(path.join(files, 'zz.json'), 'utf8')).parameters
  const language = () => runBuild({ at: some, memories, out: files, codes: ['zz'] }).zz

  await t.test('without a pages memory: no file, and nothing in the language file', () => {
    assert.deepEqual(builds(), {})
    assert.deepEqual([language().pages, built(), HAS_PAGES in parameters()], [0, [], false])
  })
  await t.test('with one: a check says what is not built yet, and writes nothing', () => {
    write(lines)
    const { zz } = builds({ check: true })
    assert.deepEqual(zz.differs.sort(), birds.map(bird => path.relative(root, path.join(out, 'zz', `${bird.slug}.json`))).sort())
    assert.deepEqual(built(), [])
  })
  await t.test('built: a file for each bird that has a text, and for no other', () => {
    const { zz } = builds()
    assert.deepEqual(zz.problems, [])
    assert.deepEqual(built(), birds.map(bird => `${bird.slug}.json`).sort())
    assert.equal(zz.bytes, built().reduce((sum, name) => sum + fs.statSync(path.join(out, 'zz', name)).size, 0))
    assert.deepEqual(builds({ check: true }).zz.differs, [], 'a second run finds nothing to do')
    const file = JSON.parse(fs.readFileSync(path.join(out, 'zz', `${plainFact.bird.slug}.json`), 'utf8'))
    assert.deepEqual(Object.keys(file), ['bird', 'rest', 'texts'])
    assert.deepEqual(file.texts.fact[plainFact.en], { t: 'Zzz', m: true })
  })
  await t.test('the same bytes twice, into another folder', () => {
    const again = path.join(folder, 'again')
    builds({ out: again })
    for (const name of built())
      assert.ok(fs.readFileSync(path.join(again, 'zz', name)).equals(fs.readFileSync(path.join(out, 'zz', name))), name)
    assert.deepEqual(fs.readdirSync(path.join(again, 'zz')).sort(), built())
    // As a built file is written: ASCII alone, two spaces a level, no line end after the last brace.
    const text = fs.readFileSync(path.join(out, 'zz', built()[0]), 'utf8')
    assert.match(text, /^\{\n  "bird": "[^"]+",\n  "rest": \d+,\n  "texts": \{\n/)
    // eslint-disable-next-line no-control-regex
    assert.ok(/^[\x00-\x7f]*\}$/.test(text))
  })
  await t.test('the language file names exactly the birds that have a file', () => {
    assert.equal(language().pages, birds.length)
    // In the order of the list of the birds.
    assert.deepEqual(parameters()[HAS_PAGES], { Value: birds.map(bird => bird.slug) })
    assert.deepEqual([...parameters()[HAS_PAGES].Value].sort(), built().map(name => name.slice(0, -'.json'.length)))
  })
  await t.test('a file that was changed by hand is found, and made again', () => {
    const file = path.join(out, 'zz', `${plainFact.bird.slug}.json`)
    const text = fs.readFileSync(file, 'utf8')
    fs.writeFileSync(file, text.replace('"Zzz"', '"Zzy"'))
    assert.deepEqual(builds({ check: true }).zz.differs, [path.relative(root, file)])
    builds()
    assert.equal(fs.readFileSync(file, 'utf8'), text)
  })
  await t.test('a bird whose texts have no line any more: its file goes, and its name with it', () => {
    write(lines.slice(1))
    const stale = path.relative(root, path.join(out, 'zz', `${lone.slug}.json`))
    assert.deepEqual(builds({ check: true }).zz.differs, [`${stale} (no pages memory builds it)`])
    assert.equal(fs.existsSync(path.join(out, 'zz', `${lone.slug}.json`)), true, 'a check takes nothing away')
    builds()
    assert.deepEqual(built(), birds.filter(bird => bird !== lone).map(bird => `${bird.slug}.json`).sort())
    language()
    assert.deepEqual([...parameters()[HAS_PAGES].Value].sort(), built().map(name => name.slice(0, -'.json'.length)))
  })
  await t.test('a line that is refused: the language file names no bird for it, and the builder of the language files says so', () => {
    write([lineFor(plainFact, { t: 'Zzz <b>fett</b>', ...machine })])
    const { zz } = builds()
    assert.equal(zz.problems.length, 1)
    assert.deepEqual(built(), [])
    const told = language()
    assert.deepEqual([told.pages, told.pagesProblems.length, HAS_PAGES in parameters()], [0, 1, false])
  })
  await t.test('a pages memory that is gone: the language\'s folder goes', () => {
    write(lines)
    builds()
    assert.equal(built().length, birds.length)
    // A file that is no built file stays where it is, and the folder with it.
    fs.unlinkSync(path.join(memories, 'zz.pages.jsonl'))
    assert.deepEqual(builds({ check: true }).zz.differs.length, birds.length)
    builds()
    assert.equal(fs.existsSync(path.join(out, 'zz')), false)
    language()
    assert.equal(HAS_PAGES in parameters(), false)
  })
})

test('the command builds the pages files of a folder of memories, and fails on a line it refuses', t => {
  const folder = scratch(t)
  const memories = path.join(folder, 'tm'), out = path.join(folder, 'pages')
  fs.mkdirSync(memories)
  const command = (...more) => spawnSync(process.execPath, [path.join(root, 'scripts/i18n/pages.mjs'), ...more, '--tm', memories, '--out', out], { encoding: 'utf8' })
  // No memory: the command says so and is content. That is the repository today, and what a build runs first.
  let ran = command()
  assert.equal(ran.status, 0, ran.stderr)
  assert.match(ran.stdout, /No language has a pages memory/)
  assert.equal(fs.existsSync(out), false)
  // Each line its bird's own, so that the files are these birds' and no other's.
  const own = text => lineFor(text, { ctx: text.bird.cards[0], t: zzz(text), ...machine })
  fs.writeFileSync(path.join(memories, 'zz.pages.jsonl'), pagesMemoryOf([own(plainFact), own(taggedFact)]).text())
  ran = command('zz')
  assert.equal(ran.status, 0, ran.stdout + ran.stderr)
  const birds = [...new Set([plainFact.bird.slug, taggedFact.bird.slug])].sort()
  assert.deepEqual(fs.readdirSync(path.join(out, 'zz')).sort(), birds.map(slug => `${slug}.json`))
  assert.match(ran.stdout, new RegExp(`^zz: ${birds.length} files written or taken away\\. ${birds.length} birds, \\d+ bytes; texts: 0 from a publisher, 0 by people, 2 by a machine; \\d+ texts without a line; 0 lines that no bird's page has\\n$`))
  assert.equal(command('--check').status, 0)
  fs.writeFileSync(path.join(memories, 'zz.pages.jsonl'), pagesMemoryOf([own(plainFact), { ...own(taggedFact), t: `Zzz <b>fett</b> ${plain(taggedFact.en)}` }]).text())
  ran = command()
  assert.equal(ran.status, 1, ran.stdout + ran.stderr)
  assert.match(ran.stderr, /^zz, the pages: page\.fact on .* markup its English text does not have: <b> <\/b>$/m)
  assert.deepEqual(fs.readdirSync(path.join(out, 'zz')), [`${plainFact.bird.slug}.json`], 'the refused line is in no file')
  // The list a line is written from names no text that may not have one.
  const listed = spawnSync(process.execPath, [path.join(root, 'scripts/i18n/pages.mjs'), '--texts', plainFact.bird.slug], { encoding: 'utf8' }).stdout
    .split('\n').filter(Boolean).map(line => JSON.parse(line))
  const can = plainFact.bird.texts.filter(text => canHaveALine(text, plainFact.bird))
  assert.deepEqual(listed.map(text => [text.bird, text.card, text.kind, text.en]),
    can.filter((text, k) => can.findIndex(one => one.mark === text.mark && one.en === text.en) === k)
      .map(text => [plainFact.bird.slug, plainFact.bird.cards[0], `${PAGE_KIND}${text.mark}`, text.en]))
  // And the list of every marked text the reader finds on a page, in the page's order, says of each whether
  // a line can be written for it there: the browser tests hold the site's reader to it.
  const marked = spawnSync(process.execPath, [path.join(root, 'scripts/i18n/pages.mjs'), '--marked', quotedWord.bird.slug], { encoding: 'utf8' }).stdout
    .split('\n').filter(Boolean).map(line => JSON.parse(line))
  assert.deepEqual(marked.map(bird => [bird.bird, bird.card]), [[quotedWord.bird.slug, quotedWord.bird.cards[0]]])
  assert.deepEqual(marked[0].texts, quotedWord.bird.texts.map(text => ({ mark: text.mark, en: text.en, line: canHaveALine(text, quotedWord.bird) })))
  assert.ok(marked[0].texts.some(text => text.line) && marked[0].texts.some(text => !text.line && text.en === quotedWord.en))
})

const pagesMemories = () => pagesCodes(at.memories)

test('the pages files are made with the site and are not committed; each language file names the birds its pages memory builds', t => {
  // A pages memory is committed, and what it builds is not: the files are made by `npm run i18n:pages`,
  // which every script that builds or serves the site runs first.
  const scripts = json('package.json').scripts
  assert.equal(scripts['i18n:pages'], 'node scripts/i18n/pages.mjs')
  for (const name of ['start', 'build', 'build-local', 'build-pages', 'build-preview'])
    assert.ok(scripts[name].startsWith('npm run i18n:pages && ng '), `npm run ${name} builds the pages files first`)
  assert.equal(path.relative(root, at.pagesFiles).split(path.sep).join('/'), 'src/assets/data/bird-texts')
  assert.ok(read('.gitignore').split('\n').includes('/src/assets/data/bird-texts/'), '.gitignore names the folder of the pages files')
  const tracked = spawnSync('git', ['ls-files', '--', 'src/assets/data/bird-texts'], { cwd: root, encoding: 'utf8' })
  if (tracked.status === 0) assert.equal(tracked.stdout, '', 'a built pages file is committed')
  else t.diagnostic('git was not asked which files are committed: it is not there, or this is no checkout')
  // A folder of its own: every `.json` beside the language files is read as a language file, and the
  // folders of the part itself are the take-in's, which takes out of them what a hand-over does not give.
  for (const other of [at.languageFiles, at.rulingsFiles, at.birdSides])
    assert.equal(path.relative(other, at.pagesFiles).startsWith('..'), true)
  // The site asks for a bird's file where the builder writes it, of a bird the language file names.
  const service = read('src/app/bird-side/bird-texts.service.ts')
  assert.ok(service.includes(`export const HAS_PAGES = '${HAS_PAGES}'`), 'the site reads the parameter the builder writes')
  assert.ok(service.includes('`assets/data/bird-texts/${language}/${slug}.json`'), 'and asks for the file in the folder the builder writes to')
  // What the language files say, held to the pages memories of the repository, whichever there are.
  assert.deepEqual(pagesMemories().filter(code => !memoryCodes(at).includes(code)), [], 'a pages memory of a language that has no memory')
  for (const code of memoryCodes(at)) {
    const named = json(`src/assets/data/i18n/${code}.json`).parameters[HAS_PAGES]?.Value
    const pages = pagesOf(allPages, at.memories, code)
    assert.deepEqual(pages?.problems ?? [], [], `i18n/tm/${code}.pages.jsonl has a line that is not built`)
    assert.deepEqual(named, pages?.files.size ? [...pages.files.keys()] : undefined,
      `${code}: the language file names under "${HAS_PAGES}" exactly the birds whose part the pages memory builds a file of`)
  }
  t.diagnostic(`languages with a pages memory: ${pagesMemories().join(', ') || 'none'}`)
})
