// The lines of the translations whose numbers were set to the English card's by machine.
//
// A translated bonus card can print other points than the English one, and where it does the site
// cannot tell a local printing from a slip in the sheet (TRANSLATION_EXCEPTIONS in
// data-corrections.test.mjs lists those lines). For some of them the decision was that the line
// follows the English card until a printed card of the language is read. Such a line is then not
// what a translator wrote and not what anybody read on a card: a script wrote the English numbers
// into it, in the words the language's own cards use for such a line.
//
// i18n/aligned-with-english.json is the record of those lines: the language, the card, the field,
// the line as it was, the line as it is, the English line its numbers were taken from, the cards of
// the same language whose words it has, "aligned with English, no printed card read", and the date.
// scripts/transform/align-with-english.py reads the record and writes exactly its lines into the
// workbooks; the language files are made from the workbooks.
//
// What is held here:
//   * the record names exactly the lines that are aligned: every line of LINES below that no
//     printed card was read for, and no other;
//   * each such line is the line of the language file, and has the numbers and symbols of the
//     English card as the card data has it today, in the same order;
//   * its words are those of the cards the record names, in the same language file;
//   * the workbooks hold the lines: the script finds nothing to change, makes the change again on
//     workbooks that are as they were, part for part, and stops at a line that somebody changed.
//
// On the day a printed card is read, the line leaves the record: take its entry out of the file
// and write where the line was read beside its key in LINES. i18n/README.md says the same to
// translators.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile, spawnSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const load = path => JSON.parse(readFileSync(join(root, path), 'utf8'))

// Every line that the script has set to the English card's numbers, and what became of it:
//   null    no printed card of the language was read, and the line is on the record;
//   a text  where the line was read on a printed card of the language, and the line is off the
//           record. Say it the way PRINTED of de-asia-bonus-cards.test.mjs does: which document or
//           card, where on it, and what stands there.
// If the printed card says another line than the aligned one, the workbook follows the card (by a
// script, as align-with-english.py changes a cell), and data-corrections.test.mjs is told.
const LINES = {
  'de 1023 VP': null,
  'lt 1023 VP': null,
}

const RECORD = 'i18n/aligned-with-english.json'
const BASIS = 'aligned with English, no printed card read'
const FIELDS = ['language', 'card', 'name', 'field', 'was', 'line', 'english', 'wording', 'basis', 'date']

const key = line => `${line.language} ${line.card} ${line.field}`
// '4 - 5 Vögel: 3[point]; 6+ Vögel: 6[point]' -> 4, 5, 3, [point], 6, +, 6, [point]
const numbers = text => (String(text).match(/\d+|\+|\[[^\]]*\]/g) ?? []).join(' ')
const isDate = text => typeof text === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(text)
  && !Number.isNaN(Date.parse(text)) && new Date(text).toISOString().slice(0, 10) === text
const say = text => JSON.stringify(text ?? '')

/**
 * What is wrong with the record: a list of sentences, empty when nothing is. `english` is the
 * English bonus cards by id, `file` gives a language's file, `known` is LINES.
 */
const faults = (record, english, file, known = LINES) => {
  if (!Array.isArray(record?.lines)) return ['the record has no list "lines"']
  const bad = []
  const seen = new Set()
  for (const line of record.lines) {
    const at = key(line)
    if (seen.has(at)) bad.push(`${at}: the line is on the record twice`)
    seen.add(at)
    if (Object.keys(line).sort().join() !== [...FIELDS].sort().join()) {
      bad.push(`${at}: the entry does not have exactly the fields ${FIELDS.join(', ')}`)
      continue
    }
    if (line.basis !== BASIS) bad.push(`${at}: "basis" is ${say(line.basis)}, and the record is of lines whose basis is ${say(BASIS)}`)
    if (!isDate(line.date)) bad.push(`${at}: "date" is ${say(line.date)}, which is not a day written as 2026-12-06`)

    const card = english[line.card]
    if (card?.['Bonus card'] !== line.name) {
      bad.push(`${at}: card ${line.card} is ${say(card?.['Bonus card'])} in the card data and ${say(line.name)} on the record: the ids have moved`)
      continue
    }
    if (card[line.field] !== line.english)
      bad.push(`${at}: the English card says ${say(card[line.field])}, and the record says the line's numbers were taken from ${say(line.english)}. `
        + 'The English card has changed: align the line again, or take it off the record')
    if (numbers(line.line) !== numbers(line.english))
      bad.push(`${at}: the record's line ${say(line.line)} does not have the numbers of the English line ${say(line.english)}`)
    if (numbers(line.was) === numbers(line.english))
      bad.push(`${at}: the line as it was, ${say(line.was)}, had the English numbers already, so nothing was aligned`)

    const cards = file(line.language)?.bonuses
    const translated = cards?.[line.card]
    if (!translated) {
      bad.push(`${at}: the language file has no such card`)
      continue
    }
    if (translated['English name'] !== line.name)
      bad.push(`${at}: card ${line.card} of the language file is ${say(translated['English name'])}: the ids have moved`)
    const now = translated[line.field] ?? ''
    if (now === line.was)
      bad.push(`${at}: the language file has the line as it was, ${say(now)}. Run scripts/transform/align-with-english.py `
        + 'and make the language files again (scripts/transform/run.py language-to-json)')
    else if (now !== line.line)
      bad.push(`${at}: the language file says ${say(now)}, and the record ${say(line.line)}. If a printed card was read, `
        + 'the line leaves the record (i18n/README.md); if the words were changed, the record\'s line follows them')

    if (!Array.isArray(line.wording) || !line.wording.length) bad.push(`${at}: "wording" names no card whose words the line has`)
    for (const other of Array.isArray(line.wording) ? line.wording : []) {
      if (english[other]?.[line.field] !== line.english)
        bad.push(`${at}: card ${other}, whose words the record says the line has, does not have the English line of card ${line.card}`)
      else if (cards[other]?.[line.field] !== line.line)
        bad.push(`${at}: the record says the line has the words of card ${other}, which says ${say(cards[other]?.[line.field])}. `
          + 'Reword the line with it, or take the card out of "wording"')
    }
  }

  // Exactly the lines that are aligned: on the record while no printed card was read, off it after.
  for (const at of seen) {
    if (!(at in known)) bad.push(`${at}: the line is on the record and not in LINES of test/aligned-with-english.test.mjs`)
    else if (known[at] !== null) bad.push(`${at}: the line is on the record, and LINES says where a printed card was read. Take its entry out of the record`)
  }
  for (const [at, read] of Object.entries(known)) {
    if (read === null && !seen.has(at))
      bad.push(`${at}: the line is not on the record, and LINES does not say where it was read on a printed card`)
    if (read !== null && (typeof read !== 'string' || read.trim().length < 30))
      bad.push(`${at}: LINES has to say where the line was read on a printed card: which document or card, where on it, what stands there`)
  }
  return bad
}

const record = load(RECORD)
const ENGLISH = Object.fromEntries(load('src/assets/data/bonus.json').map(card => [card.id, card]))
const files = {}
const languageFile = language => {
  try {
    return files[language] ??= load(`src/assets/data/i18n/${language}.json`)
  } catch {
    return undefined
  }
}

test('the record names exactly the lines that are aligned, and each says the English card\'s numbers in its language\'s words', () => {
  assert.equal(typeof record.about?.join(' '), 'string', 'the record says what it is, under "about"')
  assert.deepEqual(faults(record, ENGLISH, languageFile), [])
  // The record is not empty by accident: LINES says how many lines it has.
  assert.equal(record.lines.length, Object.values(LINES).filter(read => read === null).length)
})

// The check is tried on copies of the record, of the data and of LINES with one thing wrong in each.
test('the check finds each fault planted in a copy of the record, of the language files, of the English cards or of LINES', () => {
  const [german, lithuanian] = ['de 1023 VP', 'lt 1023 VP'].map(at => record.lines.findIndex(line => key(line) === at))
  assert.ok(german >= 0 && lithuanian >= 0, 'this test plants its faults in the two Photographer lines')
  const reading = 'the German rulebook, page 12, the bonus card pictured under "Bonuskarten": "4 - 5 Vögel:" over a 3 and "6+ Vögel:" over a 6'

  // Each: what is changed, and the sentences the check has to answer with, in their order.
  const planted = {
    'the German line as it was, in the language file': [({ files }) => {
      files.de.bonuses[1023].VP = record.lines[german].was
    }, /^de 1023 VP: the language file has the line as it was, "4 - 5 Vögel: 4\[point\]; 6\+ Vögel: 7\[point\]"/],
    'the Lithuanian line as it was, in the language file': [({ files }) => {
      files.lt.bonuses[1023].VP = record.lines[lithuanian].was
    }, /^lt 1023 VP: the language file has the line as it was, "4–5 paukščiai: 4\[point\]; 6\+ paukščiai: 7\[point\]"/],
    'one number of a line changed in the language file': [({ files }) => {
      files.lt.bonuses[1023].VP = '4–5 paukščiai: 3[point]; 6+ paukščiai: 7[point]'
    }, /^lt 1023 VP: the language file says "4–5 paukščiai: 3\[point\]; 6\+ paukščiai: 7\[point\]", and the record/],
    'a line that the language file does not have': [({ files }) => {
      files.de.bonuses[1023].VP = null
    }, /^de 1023 VP: the language file says "", and the record/],
    'a card gone from the language file': [({ files }) => { delete files.lt.bonuses[1023] }, /^lt 1023 VP: the language file has no such card/],
    'a line of the record with other numbers than the English card, written into the language file too': [({ record, files }) => {
      record.lines[german].line = files.de.bonuses[1023].VP = '4 - 5 Vögel: 3[point]; 6+ Vögel: 7[point]'
    }, /^de 1023 VP: the record's line .* does not have the numbers of the English line/,
    /^de 1023 VP: the record says the line has the words of card 1018/, /^de 1023 VP: the record says the line has the words of card 1022/],
    'the bird counts of another card': [({ record, files }) => {
      record.lines[lithuanian].line = files.lt.bonuses[1023].VP = '5–6 paukščiai: 3[point]; 7+ paukščiai: 6[point]'
    }, /^lt 1023 VP: the record's line .* does not have the numbers of the English line/, /words of card 1018/, /words of card 1022/],
    'a point symbol lost': [({ record, files }) => {
      record.lines[german].line = files.de.bonuses[1023].VP = '4 - 5 Vögel: 3[point]; 6+ Vögel: 6'
    }, /^de 1023 VP: the record's line .* does not have the numbers of the English line/, /words of card 1018/, /words of card 1022/],
    'the English card changed since': [({ english }) => {
      english[1023].VP = '4 to 5 birds: 3[point]; 6+ birds: 7[point]'
    }, /^de 1023 VP: the English card says "4 to 5 birds: 3\[point\]; 6\+ birds: 7\[point\]"/, /^lt 1023 VP: the English card says/],
    'a line that had the English numbers before': [({ record }) => {
      record.lines[german].was = '4-5 Vögel: 3[point]; 6+ Vögel: 6[point]'
    }, /^de 1023 VP: the line as it was, .*, had the English numbers already/],
    'words that are not those of the language\'s other cards': [({ record, files }) => {
      record.lines[german].line = files.de.bonuses[1023].VP = '4 bis 5 Vögel: 3[point]; 6+ Vögel: 6[point]'
    }, /^de 1023 VP: the record says the line has the words of card 1018, which says "4 - 5 Vögel: 3\[point\]; 6\+ Vögel: 6\[point\]"/, /words of card 1022/],
    'words taken from a card with another English line': [({ record }) => {
      record.lines[lithuanian].wording = [1018, 1024]
    }, /^lt 1023 VP: card 1024, whose words the record says the line has, does not have the English line of card 1023/],
    'no card named for the words': [({ record }) => { record.lines[german].wording = [] }, /^de 1023 VP: "wording" names no card/],
    'another basis': [({ record }) => {
      record.lines[german].basis = 'read on a printed card'
    }, /^de 1023 VP: "basis" is "read on a printed card"/],
    'no date': [({ record }) => { record.lines[lithuanian].date = '' }, /^lt 1023 VP: "date" is ""/],
    'a day that is none': [({ record }) => { record.lines[lithuanian].date = '2026-02-30' }, /^lt 1023 VP: "date" is "2026-02-30"/],
    'a field more': [({ record }) => { record.lines[german].checked = true }, /^de 1023 VP: the entry does not have exactly the fields/],
    'a field less': [({ record }) => { delete record.lines[german].was }, /^de 1023 VP: the entry does not have exactly the fields/],
    'the ids moved under the record': [({ english }) => {
      english[1023]['Bonus card'] = 'Platform Builder'
    }, /^de 1023 VP: card 1023 is "Platform Builder" in the card data and "Photographer" on the record/, /^lt 1023 VP: card 1023 is "Platform Builder"/],
    'the ids moved under a language file': [({ files }) => {
      files.de.bonuses[1023]['English name'] = 'Platform Builder'
    }, /^de 1023 VP: card 1023 of the language file is "Platform Builder"/],
    'a line twice': [({ record }) => { record.lines.push(structuredClone(record.lines[german])) }, /^de 1023 VP: the line is on the record twice/],
    'a line taken off the record, and no reading written': [({ record }) => {
      record.lines.splice(german, 1)
    }, /^de 1023 VP: the line is not on the record, and LINES does not say where it was read/],
    'the record emptied': [({ record }) => { record.lines = [] }, /^de 1023 VP: the line is not on the record/, /^lt 1023 VP: the line is not on the record/],
    'a reading written, and the line still on the record': [({ known }) => {
      known['lt 1023 VP'] = reading
    }, /^lt 1023 VP: the line is on the record, and LINES says where a printed card was read/],
    'a reading that says nothing': [({ record, known }) => {
      record.lines.splice(german, 1)
      known['de 1023 VP'] = 'on a card'
    }, /^de 1023 VP: LINES has to say where the line was read/],
    'a line on the record that LINES does not know': [({ record, files }) => {
      // Card 1018 has the same English line; say that its German line was aligned too.
      record.lines.push({ ...record.lines[german], card: 1018, name: ENGLISH[1018]['Bonus card'], wording: [1022] })
      assert.equal(files.de.bonuses[1018].VP, record.lines[german].line)
    }, /^de 1018 VP: the line is on the record and not in LINES/],
    'no list of lines': [({ record }) => { delete record.lines }, /^the record has no list "lines"$/],
  }
  for (const [what, [plant, ...expected]] of Object.entries(planted)) {
    const copy = {
      record: structuredClone(record),
      english: structuredClone(ENGLISH),
      files: { de: structuredClone(languageFile('de')), lt: structuredClone(languageFile('lt')) },
      known: { ...LINES },
    }
    plant(copy)
    const found = faults(copy.record, copy.english, language => copy.files[language], copy.known)
    assert.equal(found.length, expected.length, `${what}: ${JSON.stringify(found, null, 2)}`)
    expected.forEach((sentence, i) => assert.match(found[i], sentence, what))
  }

  // And the day a printed card is read: the entry out of the record, the reading into LINES.
  const read = structuredClone(record)
  read.lines.splice(german, 1)
  assert.deepEqual(faults(read, ENGLISH, languageFile, { ...LINES, 'de 1023 VP': reading }), [])
})

// ---- The workbooks, and the script that writes the record's lines into them ----------------------
const script = 'scripts/transform/align-with-english.py'
const python = process.env.PYTHON || 'python3'
const hasPython = spawnSync(python, ['--version']).status === 0
// Where there is no Python these are skipped, as the other tests that run a script of scripts/
// are. In CI they are not: there a missing Python is a failure.
const needsPython = { skip: !hasPython && !process.env.CI && `needs ${python}` }

const run = (...args) => new Promise(resolve => execFile(python, args, { cwd: root, timeout: 120000 },
  (error, stdout, stderr) => resolve({ code: error ? error.code : 0, stdout, stderr })))

// The repository has nothing in Node that writes a workbook, so the two things the tests below do
// to a copy of one are in Python, with the script's own reader and writer of a cell:
//   parts <workbook>                           the SHA-256 of every part of the file, unpacked
//   set <workbook> <card> <column> <text> ...  writes the texts into the cells of the cards' rows of
//                                              the Bonuses sheet, and prints each cell's name
const WORKBOOK_TOOL = `
import hashlib, importlib.util, sys, zipfile
spec = importlib.util.spec_from_file_location('align', sys.argv[1])
align = importlib.util.module_from_spec(spec)
spec.loader.exec_module(align)
cells = align.cells
command, workbook, rest = sys.argv[2], sys.argv[3], sys.argv[4:]
with zipfile.ZipFile(workbook) as source:
    infos = source.infolist()
    parts = {info.filename: source.read(info.filename) for info in infos}
if command == 'parts':
    for name in sorted(parts):
        print(hashlib.sha256(parts[name]).hexdigest(), name)
    sys.exit(0)
part = cells.sheet_part(parts)
xml = parts[part].decode('utf-8')
strings = cells.shared_strings(parts)
value = lambda cell: cells.value_of((cell.group(1), cell.group(2)), strings)
for card, header, text in zip(rest[0::3], rest[1::3], rest[2::3]):
    rows = list(cells.ROW.finditer(xml))
    columns = {value(cell): column for column, cell in align.cells_of(xml, rows[0]).items()}
    row = [row for row in rows[1:] if value(align.cells_of(xml, row)[columns['id']]) == card][0]
    cell = align.cells_of(xml, row)[columns[header]]
    tag = cells.attributes(cell.group(1))
    xml = xml[:cell.start()] + cells.text_cell(tag['r'], tag.get('s'), text) + xml[cell.end():]
    print(tag['r'])
parts[part] = xml.encode('utf-8')
align.write(workbook, infos, parts)
`
const tool = async (...args) => {
  const done = await run('-c', WORKBOOK_TOOL, join(root, script), ...args)
  assert.equal(done.code, 0, done.stderr)
  return done.stdout
}

const LANGUAGES = [...new Set(record.lines.map(line => line.language))].sort()

/** Copies of the workbooks the record names, in a folder of their own, and what to ask of them. */
const copies = () => {
  const folder = mkdtempSync(join(tmpdir(), 'aligned-with-english-'))
  const workbook = language => join(folder, `${language}.xlsx`)
  const fresh = () => LANGUAGES.forEach(language => copyFileSync(join(root, `i18n/${language}.xlsx`), workbook(language)))
  fresh()
  return {
    folder, workbook, fresh,
    bytes: () => LANGUAGES.map(language => readFileSync(workbook(language))),
    parts: async () => Object.fromEntries(await Promise.all(LANGUAGES.map(async language => [language, await tool('parts', workbook(language))]))),
    remove: () => rmSync(folder, { recursive: true, force: true }),
  }
}
const same = (before, after) => before.every((bytes, i) => bytes.equals(after[i]))

test('the workbooks hold the lines of the record: the script that writes them finds nothing to change', needsPython, async () => {
  const done = await run(script, '--check')
  assert.equal(done.code, 0, `${done.stdout}${done.stderr}\nRun ${script}, then scripts/transform/run.py language-to-json`)
  for (const language of LANGUAGES) assert.ok(done.stdout.includes(`i18n/${language}.xlsx: nothing to change`), done.stdout)
})

test('the script writes the lines again into workbooks that are as they were, and writes nothing else', needsPython, async () => {
  const work = copies()
  try {
    const committed = await work.parts()

    // On the workbooks as they are committed: nothing to do, and no file is written.
    const before = work.bytes()
    const again = await run(script, '--workbooks', work.folder)
    assert.equal(again.code, 0, again.stderr)
    assert.equal(again.stdout.match(/nothing to change/g)?.length, LANGUAGES.length, again.stdout)
    assert.ok(same(before, work.bytes()), 'a workbook with nothing to change was written anyway')

    // Every line of the record put back to what it was.
    const cell = {}
    for (const line of record.lines)
      cell[key(line)] = (await tool('set', work.workbook(line.language), String(line.card), line.field, line.was)).trim()
    const asItWas = await work.parts()
    for (const language of LANGUAGES) {
      const [now, then] = [asItWas[language].split('\n'), committed[language].split('\n')]
      const differing = now.filter((part, i) => part !== then[i])
      assert.equal(now.length, then.length, language)
      assert.equal(differing.length, 1, `${language}: the lines of the record are in one part of the workbook`)
      assert.match(differing[0], / xl\/worksheets\/sheet\d+\.xml$/)
    }

    const planted = work.bytes()
    const check = await run(script, '--workbooks', work.folder, '--check')
    assert.equal(check.code, 1, `--check on workbooks with something to change: ${check.stdout}${check.stderr}`)
    assert.ok(same(planted, work.bytes()), '--check wrote a workbook')

    const changed = await run(script, '--workbooks', work.folder)
    assert.equal(changed.code, 0, changed.stderr)
    for (const line of record.lines) {
      const said = `Bonuses!${cell[key(line)]} (card ${line.card}, ${line.name}): '${line.was}' -> '${line.line}'`
      assert.ok(changed.stdout.includes(said), `${said}\n${changed.stdout}`)
    }
    assert.equal(changed.stdout.match(/ -> /g).length, record.lines.length, `the script wrote another cell too: ${changed.stdout}`)
    assert.match(changed.stdout, /now make the language files again: scripts\/transform\/run\.py language-to-json/)
    // Part for part what is committed: the record's lines as they are there, and nothing else touched.
    assert.deepEqual(await work.parts(), committed)

    // And once more: the change is made, and the script leaves the workbooks alone.
    const made = work.bytes()
    const once = await run(script, '--workbooks', work.folder)
    assert.equal(once.code, 0, once.stderr)
    assert.ok(same(made, work.bytes()), 'the second run wrote a workbook')
  } finally {
    work.remove()
  }
})

test('the script stops at a line in neither state and at a record it may not write, names what it found and writes no workbook', needsPython, async () => {
  const work = copies()
  try {
    const first = record.lines[0]
    const others = record.lines.filter(line => line.language !== first.language)
    /**
     * A run on fresh copies that has to stop: `cells` are written into the first line's workbook
     * before it, `change` is done to a copy of the record or of the English cards. Every other
     * line's workbook is put back to what it was, so that there is something to write: a script
     * that stops has to leave those as they are too.
     */
    const stops = async ({ cells = [], inRecord, inEnglish }, message) => {
      work.fresh()
      if (cells.length) await tool('set', work.workbook(first.language), ...cells)
      for (const line of others) await tool('set', work.workbook(line.language), String(line.card), line.field, line.was)
      const args = ['--workbooks', work.folder]
      if (inRecord) {
        const changed = structuredClone(record)
        inRecord(changed)
        writeFileSync(join(work.folder, 'record.json'), JSON.stringify(changed))
        args.push('--record', join(work.folder, 'record.json'))
      }
      if (inEnglish) {
        const changed = structuredClone(Object.values(ENGLISH))
        inEnglish(changed.find(card => card.id === first.card))
        writeFileSync(join(work.folder, 'bonus.json'), JSON.stringify(changed))
        args.push('--english', join(work.folder, 'bonus.json'))
      }
      const planted = work.bytes()
      const done = await run(script, ...args)
      assert.equal(done.code, 2, `${message}: ${done.stdout}${done.stderr}`)
      assert.match(done.stderr, message)
      assert.ok(same(planted, work.bytes()), `${message}: a workbook was written`)
    }
    const id = String(first.card)

    // A line that somebody changed since: not written over, and not taken for aligned.
    await stops({ cells: [id, first.field, first.was.replace('7[point]', '8[point]')] },
      /Bonuses![A-Z]+\d+ is neither the line this script changes nor the line of the record: '.*8\[point\]'/)
    await stops({ cells: [id, first.field, first.line + ' *'] }, /is neither the line this script changes nor the line of the record/)
    // The ids moved under the sheet.
    await stops({ cells: [id, 'English name', 'Platform Builder'] },
      new RegExp(`Bonuses![A-Z]+\\d+ is 'Platform Builder', and card ${id} is '${first.name}'`))
    // A record the script may not write: other numbers than the English card, an English card that
    // has changed, another basis, a language without a workbook, a card that is no bonus card.
    await stops({ inRecord: changed => { changed.lines[0].line = first.line.replace('6[point]', '7[point]') } },
      /does not have the numbers of the English line/)
    await stops({ inEnglish: card => { card[first.field] = first.english.replace('6[point]', '7[point]') } },
      /the English card says '.*7\[point\]', and the record says its numbers were taken from/)
    await stops({ inEnglish: card => { card['Bonus card'] = 'Platform Builder' } }, /the ids have moved/)
    await stops({ inRecord: changed => { changed.lines[0].basis = 'read on a printed card' } }, /"basis" is 'read on a printed card'/)
    await stops({ inRecord: changed => { changed.lines[0].language = 'xx' } }, /xx\.xlsx: the record names a language that has no workbook/)
    await stops({ inRecord: changed => { changed.lines[0].card = 23 } }, /the card data has no bonus card 23/)
    await stops({ inRecord: changed => { delete changed.lines[0].date } }, /does not have exactly the fields/)
  } finally {
    work.remove()
  }
})
