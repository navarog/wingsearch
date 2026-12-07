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
import { asTitle, build, dump, run as runBuild, staysEnglish } from '../scripts/i18n/build.mjs'
import { imported, importWorkbook, run as runImport } from '../scripts/i18n/import.mjs'
import { FIELD_ORDER, Memory, byCodePoints, fromWorkbook, ordered } from '../scripts/i18n/memory.mjs'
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
  assert.deepEqual(birds.get(idOf(second)), { 'English name': second, 'Common name': 'Name von leuten', 'Power text': 'Maschinentext', 'Flavor text': null, Note: null,
    ...noFlags, c: { 'Common name': 'Wikidata' }, m: ['Power text'] })
  assert.deepEqual(birds.get(idOf(third)), { 'English name': third, 'Common name': 'Maschinenname', 'Power text': 'Maschinentext', 'Flavor text': 'Von einer Leserin', Note: null,
    ...noFlags, m: ['Common name', 'Power text'], c: { 'Flavor text': 'a reader' } })
  // A card that has nothing but a machine's text is in the file all the same.
  assert.deepEqual(birds.get(idOf(fourth)), { 'English name': fourth, 'Common name': null, 'Power text': 'Maschinentext', 'Flavor text': null, Note: null, ...noFlags, m: ['Power text'] })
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

test('a card\'s own line is taken before the plain one', () => {
  const { file } = build(site, memoryOf([
    { kind: 'power', en: sharedPower, t: 'für alle', ...printed },
    { kind: 'power', en: sharedPower, ctx: second, t: 'nur hier', ...printed },
    { kind: 'power', en: sharedPower, ctx: third, t: 'von Leuten', ...people('a reader') },
  ]))
  assert.deepEqual([first, second, third, fourth].map(card => file.get('birds').get(idOf(card))['Power text']), ['für alle', 'nur hier', 'von Leuten', 'für alle'])
  assert.deepEqual(file.get('birds').get(idOf(third)).c, { 'Power text': 'a reader' })
  assert.equal('c' in file.get('birds').get(idOf(first)), false)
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
  assert.deepEqual(shared.get(idOf(third)), { 'English name': third, 'Common name': null, 'Power text': 'gedruckt', 'Flavor text': null, Note: null, ...noFlags, o: ['Power text'] })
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
