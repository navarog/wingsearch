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
// The languages of these tests' own examples are made up and stand in no file of the repository: a
// workbook of them is cells written here, and a memory of them is lines written here.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { crc32 } from 'node:zlib'
import { imported, importWorkbook, run as runImport } from '../scripts/i18n/import.mjs'
import { FIELD_ORDER, Memory, byCodePoints, fromWorkbook, ordered } from '../scripts/i18n/memory.mjs'
import { memoryCodes, places, readSite, workbookCodes } from '../scripts/i18n/site.mjs'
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
