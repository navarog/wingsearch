// The lines of the translations whose numbers were set to the English card's by machine.
//
// A translated bonus card can print other points than the English one, and where it does the site
// cannot tell a local printing from a slip in the sheet (TRANSLATION_EXCEPTIONS in
// data-corrections.test.mjs lists those lines). For some of them the decision was that the line
// follows the English card until a printed card of the language is read. Such a line is then not
// what a translator wrote and not what anybody read on a card: a script wrote the English numbers
// into it, in the words the language's own cards use for such a line. The same holds for a line
// that repeated the English card's and was corrected with it, with no card of its language read.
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
// translators. Those two steps are all it takes, whichever line it is and when the record is empty
// after it: the faults this file plants, and the lines it has the script write and stop at, are in
// records made up here. The tests that read the record itself name none of its lines but through
// LINES: they hold it to LINES, to the language files and to the workbooks, for whatever it lists.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile, spawnSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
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
//
// The Portuguese Photographer said the English card's 3 and 7 and was set to 3 and 6 in the commit
// that corrected the English card, on the day before the record was kept. It is the same kind of
// line, so it is listed.
const LINES = {
  'de 1023 VP': null,
  'lt 1023 VP': null,
  'pt-BR 1023 VP': null,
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

// The two steps of the guides, tried on the record as it is: each of its lines leaves it, and then
// all of them, with a reading written beside the key. (A reading made up here: no card was read.)
const READING = 'made up for this test: the rulebook of the language, page 12, the bonus card pictured there, a 3 under the first band and a 6 under the second'
const without = (lines, gone) => ({
  record: { ...record, lines: lines.filter(line => !gone.includes(line)) },
  known: { ...LINES, ...Object.fromEntries(gone.map(line => [key(line), READING])) },
})
const leavings = () => [...record.lines.map(line => [line]), record.lines].map(gone => [gone.map(key).join(', ') || 'no line', without(record.lines, gone)])

test('a line leaves the record by the two steps the guides give: its entry out, where it was read beside its key', () => {
  for (const [what, left] of leavings())
    assert.deepEqual(faults(left.record, ENGLISH, languageFile, left.known), [], `without ${what}`)
})

// ---- The check, tried on a record made up for it --------------------------------------------------
// Made-up cards in made-up languages: nothing below is a line of the record, so the record can
// gain a line, lose one or be empty and these plants are the same.
const madeUp = () => {
  const says = {
    xx: (first, second) => `2 - 3 Dinge: ${first}[point]; 4+ Dinge: ${second}[point]`,
    yy: (first, second) => `2–3 daiktai: ${first}[point]; 4+ daiktai: ${second}[point]`,
    zz: (first, second) => `2 a 3 coisas: ${first}[point]; 4+ coisas: ${second}[point]`,
  }
  // Three cards with one English line, as Photographer has two sisters, and one with another.
  const cards = [[2001, 'Stand-in Collector', 5, 9], [2002, 'Stand-in Keeper', 5, 9], [2003, 'Stand-in Sorter', 5, 9], [2004, 'Stand-in Counter', 4, 8]]
  const english = Object.fromEntries(cards.map(([id, name, first, second]) =>
    [id, { id, 'Bonus card': name, VP: `2 to 3 things: ${first}[point]; 4+ things: ${second}[point]` }]))
  const file = language => ({
    bonuses: Object.fromEntries(cards.map(([id, name, first, second]) => [id, { 'English name': name, VP: says[language](first, second) }])),
  })
  const entry = language => ({
    language, card: 2001, name: 'Stand-in Collector', field: 'VP',
    was: says[language](4, 8), line: says[language](5, 9), english: english[2001].VP,
    wording: [2002, 2003], basis: BASIS, date: '2026-12-06',
  })
  return {
    record: { about: ['A record made up for a test.'], lines: [entry('xx'), entry('yy')] },
    english,
    files: { xx: file('xx'), yy: file('yy'), zz: file('zz') },
    known: { 'xx 2001 VP': null, 'yy 2001 VP': null },
    entry,
  }
}
const found = made => faults(made.record, made.english, language => made.files[language], made.known)

test('the check finds each fault planted in a made-up record, in its language files, in its English cards or in its list of lines', () => {
  assert.deepEqual(found(madeUp()), [], 'the made-up record as it is made')
  const reading = 'the rulebook of the language, page 12, the bonus card pictured under its heading: "2 - 3 Dinge:" over a 5 and "4+ Dinge:" over a 9'

  // Each: what is changed, and the sentences the check has to answer with, in their order.
  const planted = {
    'a line as it was, in the language file': [({ files, record }) => {
      files.xx.bonuses[2001].VP = record.lines[0].was
    }, /^xx 2001 VP: the language file has the line as it was, "2 - 3 Dinge: 4\[point\]; 4\+ Dinge: 8\[point\]"/],
    'the other line as it was, in the language file': [({ files, record }) => {
      files.yy.bonuses[2001].VP = record.lines[1].was
    }, /^yy 2001 VP: the language file has the line as it was, "2–3 daiktai: 4\[point\]; 4\+ daiktai: 8\[point\]"/],
    'one number of a line changed in the language file': [({ files }) => {
      files.yy.bonuses[2001].VP = '2–3 daiktai: 5[point]; 4+ daiktai: 8[point]'
    }, /^yy 2001 VP: the language file says "2–3 daiktai: 5\[point\]; 4\+ daiktai: 8\[point\]", and the record/],
    'a line that the language file does not have': [({ files }) => {
      files.xx.bonuses[2001].VP = null
    }, /^xx 2001 VP: the language file says "", and the record/],
    'a card gone from the language file': [({ files }) => { delete files.yy.bonuses[2001] }, /^yy 2001 VP: the language file has no such card/],
    'a language without a file': [({ files }) => { delete files.yy }, /^yy 2001 VP: the language file has no such card/],
    'a line of the record with other numbers than the English card, written into the language file too': [({ record, files }) => {
      record.lines[0].line = files.xx.bonuses[2001].VP = '2 - 3 Dinge: 5[point]; 4+ Dinge: 8[point]'
    }, /^xx 2001 VP: the record's line .* does not have the numbers of the English line/,
    /^xx 2001 VP: the record says the line has the words of card 2002/, /^xx 2001 VP: the record says the line has the words of card 2003/],
    'the counts of another card': [({ record, files }) => {
      record.lines[1].line = files.yy.bonuses[2001].VP = '3–4 daiktai: 5[point]; 5+ daiktai: 9[point]'
    }, /^yy 2001 VP: the record's line .* does not have the numbers of the English line/, /words of card 2002/, /words of card 2003/],
    'a point symbol lost': [({ record, files }) => {
      record.lines[0].line = files.xx.bonuses[2001].VP = '2 - 3 Dinge: 5[point]; 4+ Dinge: 9'
    }, /^xx 2001 VP: the record's line .* does not have the numbers of the English line/, /words of card 2002/, /words of card 2003/],
    'the English card changed since': [({ english }) => {
      english[2001].VP = '2 to 3 things: 5[point]; 4+ things: 8[point]'
    }, /^xx 2001 VP: the English card says "2 to 3 things: 5\[point\]; 4\+ things: 8\[point\]"/, /^yy 2001 VP: the English card says/],
    'a line that had the English numbers before': [({ record }) => {
      record.lines[0].was = '2-3 Dinge: 5[point]; 4+ Dinge: 9[point]'
    }, /^xx 2001 VP: the line as it was, .*, had the English numbers already/],
    'words that are not those of the language\'s other cards': [({ record, files }) => {
      record.lines[0].line = files.xx.bonuses[2001].VP = '2 bis 3 Dinge: 5[point]; 4+ Dinge: 9[point]'
    }, /^xx 2001 VP: the record says the line has the words of card 2002, which says "2 - 3 Dinge: 5\[point\]; 4\+ Dinge: 9\[point\]"/, /words of card 2003/],
    'words taken from a card with another English line': [({ record }) => {
      record.lines[1].wording = [2002, 2004]
    }, /^yy 2001 VP: card 2004, whose words the record says the line has, does not have the English line of card 2001/],
    'no card named for the words': [({ record }) => { record.lines[0].wording = [] }, /^xx 2001 VP: "wording" names no card/],
    'another basis': [({ record }) => {
      record.lines[0].basis = 'read on a printed card'
    }, /^xx 2001 VP: "basis" is "read on a printed card"/],
    'no date': [({ record }) => { record.lines[1].date = '' }, /^yy 2001 VP: "date" is ""/],
    'a day that is none': [({ record }) => { record.lines[1].date = '2026-02-30' }, /^yy 2001 VP: "date" is "2026-02-30"/],
    'a field more': [({ record }) => { record.lines[0].checked = true }, /^xx 2001 VP: the entry does not have exactly the fields/],
    'a field less': [({ record }) => { delete record.lines[0].was }, /^xx 2001 VP: the entry does not have exactly the fields/],
    'the ids moved under the record': [({ english }) => {
      english[2001]['Bonus card'] = 'Stand-in Counter'
    }, /^xx 2001 VP: card 2001 is "Stand-in Counter" in the card data and "Stand-in Collector" on the record/, /^yy 2001 VP: card 2001 is "Stand-in Counter"/],
    'the ids moved under a language file': [({ files }) => {
      files.xx.bonuses[2001]['English name'] = 'Stand-in Counter'
    }, /^xx 2001 VP: card 2001 of the language file is "Stand-in Counter"/],
    'a line twice': [({ record }) => { record.lines.push(structuredClone(record.lines[0])) }, /^xx 2001 VP: the line is on the record twice/],
    'a line taken off the record, and no reading written': [({ record }) => {
      record.lines.splice(0, 1)
    }, /^xx 2001 VP: the line is not on the record, and LINES does not say where it was read/],
    'the record emptied': [({ record }) => { record.lines = [] }, /^xx 2001 VP: the line is not on the record/, /^yy 2001 VP: the line is not on the record/],
    'a reading written, and the line still on the record': [({ known }) => {
      known['yy 2001 VP'] = reading
    }, /^yy 2001 VP: the line is on the record, and LINES says where a printed card was read/],
    'a reading that says nothing': [({ record, known }) => {
      record.lines.splice(0, 1)
      known['xx 2001 VP'] = 'on a card'
    }, /^xx 2001 VP: LINES has to say where the line was read/],
    'a line on the record that the list does not know': [({ record, entry }) => {
      record.lines.push(entry('zz'))
    }, /^zz 2001 VP: the line is on the record and not in LINES/],
    'no list of lines': [({ record }) => { delete record.lines }, /^the record has no list "lines"$/],
  }
  for (const [what, [plant, ...expected]] of Object.entries(planted)) {
    const made = madeUp()
    plant(made)
    const answers = found(made)
    assert.equal(answers.length, expected.length, `${what}: ${JSON.stringify(answers, null, 2)}`)
    expected.forEach((sentence, i) => assert.match(answers[i], sentence, what))
  }

  // And what is no fault. The day a printed card is read: the entry out of the record, the reading
  // into the list. For one line, and for the last one, which leaves the record empty.
  const one = madeUp()
  one.record.lines.splice(0, 1)
  one.known['xx 2001 VP'] = reading
  assert.deepEqual(found(one), [], 'one line read on a printed card')
  const both = madeUp()
  both.record.lines = []
  both.known = { 'xx 2001 VP': reading, 'yy 2001 VP': reading }
  assert.deepEqual(found(both), [], 'every line read on a printed card')
  // And a line more, in a language the record did not have yet.
  const third = madeUp()
  third.record.lines.push(third.entry('zz'))
  third.known['zz 2001 VP'] = null
  assert.deepEqual(found(third), [], 'a third line aligned')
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

// The repository has nothing in Node that reads or writes a workbook, so the three things the tests
// below do with a copy of one are in Python, with the script's own reader and writer of a cell:
//   parts <workbook>                           the SHA-256 of every part of the file, unpacked
//   get <workbook> <card> <column>             the text of the cell of the card's row of the Bonuses sheet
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
def cell_of(card, header):
    rows = list(cells.ROW.finditer(xml))
    columns = {value(cell): column for column, cell in align.cells_of(xml, rows[0]).items()}
    row = [row for row in rows[1:] if value(align.cells_of(xml, row)[columns['id']]) == card][0]
    return align.cells_of(xml, row)[columns[header]]
if command == 'get':
    sys.stdout.write(value(cell_of(*rest)))
    sys.exit(0)
for card, header, text in zip(rest[0::3], rest[1::3], rest[2::3]):
    cell = cell_of(card, header)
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

/** Copies of the workbooks of some languages, in a folder of their own, and what to ask of them. */
const copies = languages => {
  const folder = mkdtempSync(join(tmpdir(), 'aligned-with-english-'))
  const workbook = language => join(folder, `${language}.xlsx`)
  const fresh = () => languages.forEach(language => copyFileSync(join(root, `i18n/${language}.xlsx`), workbook(language)))
  fresh()
  return {
    folder, workbook, fresh,
    bytes: () => languages.map(language => readFileSync(workbook(language))),
    parts: async () => Object.fromEntries(await Promise.all(languages.map(async language => [language, await tool('parts', workbook(language))]))),
    remove: () => rmSync(folder, { recursive: true, force: true }),
  }
}
const same = (before, after) => before.every((bytes, i) => bytes.equals(after[i]))
const times = (text, what) => text.match(what)?.length ?? 0
const literal = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Puts the lines back to what they were in the copies; the name of each line's cell, by its key. */
const putBack = async (work, lines) => {
  const cell = {}
  for (const line of lines)
    cell[key(line)] = (await tool('set', work.workbook(line.language), String(line.card), line.field, line.was)).trim()
  return cell
}

/**
 * What the script has to do with lines that are as they were in `work`'s copies, whose record is
 * `args` (nothing for the record itself): say so and write nothing with --check, write each line
 * and no other cell, leave every part of every workbook but those cells as it was (`expected` is
 * the copies' parts with the lines in them), and find nothing to change in a second run.
 */
const writesThem = async (work, lines, cell, expected, args = []) => {
  const languages = new Set(lines.map(line => line.language))
  const planted = work.bytes()
  const check = await run(script, '--workbooks', work.folder, ...args, '--check')
  assert.equal(check.code, 1, `--check on workbooks with something to change: ${check.stdout}${check.stderr}`)
  assert.ok(same(planted, work.bytes()), '--check wrote a workbook')

  const changed = await run(script, '--workbooks', work.folder, ...args)
  assert.equal(changed.code, 0, changed.stderr)
  for (const line of lines) {
    const said = `Bonuses!${cell[key(line)]} (card ${line.card}, ${line.name}): '${line.was}' -> '${line.line}'`
    assert.ok(changed.stdout.includes(said), `${said}\n${changed.stdout}`)
    assert.equal(await tool('get', work.workbook(line.language), String(line.card), line.field), line.line)
  }
  assert.equal(times(changed.stdout, / -> /g), lines.length, `the script wrote another cell too: ${changed.stdout}`)
  assert.match(changed.stdout, /now make the language files again: scripts\/transform\/run\.py language-to-json/)
  assert.deepEqual(await work.parts(), expected, 'a part of a workbook is not what it was but for the lines')

  // And once more: the change is made, and the script leaves the workbooks alone.
  const made = work.bytes()
  const once = await run(script, '--workbooks', work.folder, ...args)
  assert.equal(once.code, 0, once.stderr)
  assert.equal(times(once.stdout, /nothing to change/g), languages.size, once.stdout)
  assert.ok(same(made, work.bytes()), 'the second run wrote a workbook')
}

// ---- The script and the record as it is ------------------------------------------------------------
const LANGUAGES = [...new Set(record.lines.map(line => line.language))].sort()
const NO_LINE = /the record lists no line, so there is nothing to write/

test('the workbooks hold the lines of the record: the script that writes them finds nothing to change', needsPython, async () => {
  const done = await run(script, '--check')
  assert.equal(done.code, 0, `${done.stdout}${done.stderr}\nRun ${script}, then scripts/transform/run.py language-to-json`)
  for (const language of LANGUAGES) assert.ok(done.stdout.includes(`i18n/${language}.xlsx: nothing to change`), done.stdout)
  if (!LANGUAGES.length) assert.match(done.stdout, NO_LINE)
})

test('the script is content with the record after any of its lines has left it, and after all of them have', needsPython, async () => {
  const folder = mkdtempSync(join(tmpdir(), 'aligned-with-english-'))
  try {
    for (const [what, left] of leavings()) {
      writeFileSync(join(folder, 'record.json'), JSON.stringify(left.record))
      const done = await run(script, '--check', '--record', join(folder, 'record.json'))
      assert.equal(done.code, 0, `without ${what}: ${done.stdout}${done.stderr}`)
      if (!left.record.lines.length) assert.match(done.stdout, NO_LINE, `without ${what}`)
    }
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})

test('the script writes the lines of the record again into workbooks that are as they were, and the committed workbooks come out', needsPython, async () => {
  const work = copies(LANGUAGES)
  try {
    const committed = await work.parts()

    // On the workbooks as they are committed: nothing to do, and no file is written.
    const before = work.bytes()
    const again = await run(script, '--workbooks', work.folder)
    assert.equal(again.code, 0, again.stderr)
    assert.equal(times(again.stdout, /nothing to change/g), LANGUAGES.length, again.stdout)
    assert.ok(same(before, work.bytes()), 'a workbook with nothing to change was written anyway')
    // A record that lists no line any more has nothing to put back.
    if (!record.lines.length) return assert.match(again.stdout, NO_LINE)

    // Every line of the record put back to what it was.
    const cell = await putBack(work, record.lines)
    const asItWas = await work.parts()
    for (const language of LANGUAGES) {
      const [now, then] = [asItWas[language].split('\n'), committed[language].split('\n')]
      const differing = now.filter((part, i) => part !== then[i])
      assert.equal(now.length, then.length, language)
      assert.equal(differing.length, 1, `${language}: the lines of the record are in one part of the workbook`)
      assert.match(differing[0], / xl\/worksheets\/sheet\d+\.xml$/)
    }
    // Part for part what is committed: the record's lines as they are there, and nothing else touched.
    await writesThem(work, record.lines, cell, committed)
  } finally {
    work.remove()
  }
})

// ---- The script, tried on a record made up for it --------------------------------------------------
// What the script does is tried on a record of this file's own, so that the record can lose a line
// or all of them and these tests still try all of it. The workbooks have to be real ones, so the
// made-up record is about two of them and a card of theirs, each chosen by a rule and not by name:
// the first two workbooks, and the last bonus card that has a points line in both and is on no
// line of the record. Its English line and both translated lines are made up, in copies.
const standIn = () => {
  // A points line that was typed into the language's workbook: the cell the script is to write is
  // there. A line that a machine translated, or the line of another card, is in no cell (the language
  // file marks both: `m`, `o`), and a workbook that is a copy of the template has no such cell at all.
  const typed = (language, id) => {
    const card = languageFile(language)?.bonuses?.[id]
    return !!card?.VP && ![...(card.m ?? []), ...(card.o ?? [])].includes('VP')
  }
  const onRecord = new Set(record.lines.map(line => line.card))
  const cards = Object.keys(ENGLISH).map(Number).sort((a, b) => b - a).filter(id => !onRecord.has(id))
  // The first two workbooks, by name, that have such a line.
  const languages = readdirSync(join(root, 'i18n')).map(name => /^([A-Za-z-]+)\.xlsx$/.exec(name)?.[1]).filter(name => name && name !== 'template').sort()
    .filter(language => cards.some(id => typed(language, id))).slice(0, 2)
  const card = cards.find(id => languages.every(language => typed(language, id)))
  assert.ok(languages.length === 2 && card, 'the made-up record needs two workbooks and a bonus card with a points line in both')
  const english = '2 to 3 things: 5[point]; 4+ things: 9[point]'
  const says = [(first, second) => `2 - 3 Dinge: ${first}[point]; 4+ Dinge: ${second}[point]`, (first, second) => `2–3 daiktai: ${first}[point]; 4+ daiktai: ${second}[point]`]
  const lines = languages.map((language, i) => ({
    language, card, name: ENGLISH[card]['Bonus card'], field: 'VP',
    was: says[i](4, 8), line: says[i](5, 9), english, wording: [card], basis: BASIS, date: '2026-12-06',
  }))
  return {
    languages, lines,
    record: { about: ['A record made up for a test.'], lines },
    english: Object.values(ENGLISH).map(other => other.id === card ? { ...other, VP: english } : other),
  }
}

/** The made-up record and its English cards as files beside the copies; the script's arguments for them. */
const written = (work, made, { inRecord, inEnglish } = {}) => {
  const [record, english] = [structuredClone(made.record), structuredClone(made.english)]
  inRecord?.(record)
  inEnglish?.(english.find(card => card.id === made.lines[0].card))
  writeFileSync(join(work.folder, 'record.json'), JSON.stringify(record))
  writeFileSync(join(work.folder, 'bonus.json'), JSON.stringify(english))
  return ['--record', join(work.folder, 'record.json'), '--english', join(work.folder, 'bonus.json')]
}

test('the script writes the lines of a made-up record into copies of two workbooks, and writes nothing else', needsPython, async () => {
  const made = standIn()
  const work = copies(made.languages)
  try {
    const args = written(work, made)
    // What has to come out: the copies with the made-up lines in them, and every other part as it is.
    for (const line of made.lines) await tool('set', work.workbook(line.language), String(line.card), line.field, line.line)
    const expected = await work.parts()
    const before = work.bytes()
    const nothing = await run(script, '--workbooks', work.folder, ...args)
    assert.equal(nothing.code, 0, nothing.stderr)
    assert.equal(times(nothing.stdout, /nothing to change/g), made.languages.length, nothing.stdout)
    assert.ok(same(before, work.bytes()), 'a workbook with nothing to change was written anyway')

    const cell = await putBack(work, made.lines)
    assert.notDeepEqual(await work.parts(), expected)
    await writesThem(work, made.lines, cell, expected, args)

    // A record that lists no line: nothing to write, said so, and no workbook is touched.
    await putBack(work, made.lines)
    const planted = work.bytes()
    const empty = await run(script, '--workbooks', work.folder, ...written(work, made, { inRecord: record => { record.lines = [] } }))
    assert.equal(empty.code, 0, empty.stderr)
    assert.match(empty.stdout, NO_LINE)
    assert.ok(same(planted, work.bytes()), 'a workbook was written for a record without lines')
  } finally {
    work.remove()
  }
})

test('the script stops at a line in neither state and at a record it may not write, names what it found and writes no workbook', needsPython, async () => {
  const made = standIn()
  const work = copies(made.languages)
  try {
    const [first, ...others] = made.lines
    /**
     * A run on fresh copies that has to stop: `cells` are written into the first line's workbook
     * before it, `inRecord` and `inEnglish` change the made-up record and its English cards. The
     * first line is in its workbook and every other line's workbook is as it was, so that there is
     * something to write: a script that stops has to leave those as they are too.
     */
    const stops = async ({ cells = [], ...changes }, message) => {
      work.fresh()
      await tool('set', work.workbook(first.language), String(first.card), first.field, first.line, ...cells)
      await putBack(work, others)
      const args = written(work, made, changes)
      const planted = work.bytes()
      const done = await run(script, '--workbooks', work.folder, ...args)
      assert.equal(done.code, 2, `${message}: ${done.stdout}${done.stderr}`)
      assert.match(done.stderr, message)
      assert.ok(same(planted, work.bytes()), `${message}: a workbook was written`)
    }
    const id = String(first.card)

    // A line that somebody changed since: not written over, and not taken for aligned.
    await stops({ cells: [id, first.field, first.was.replace('8[point]', '7[point]')] },
      /Bonuses![A-Z]+\d+ is neither the line this script changes nor the line of the record: '.*7\[point\]'/)
    await stops({ cells: [id, first.field, first.line + ' *'] }, /is neither the line this script changes nor the line of the record/)
    // The ids moved under the sheet.
    await stops({ cells: [id, 'English name', 'Somebody Else'] },
      new RegExp(`Bonuses![A-Z]+\\d+ is 'Somebody Else', and card ${id} is '${literal(first.name)}'`))
    // A record the script may not write: other numbers than the English card, an English card that
    // has changed, another basis, a language without a workbook, a card that is no bonus card.
    await stops({ inRecord: changed => { changed.lines[0].line = first.line.replace('9[point]', '8[point]') } },
      /does not have the numbers of the English line/)
    await stops({ inEnglish: card => { card[first.field] = first.english.replace('9[point]', '8[point]') } },
      /the English card says '.*8\[point\]', and the record says its numbers were taken from/)
    await stops({ inEnglish: card => { card['Bonus card'] = 'Somebody Else' } }, /the ids have moved/)
    await stops({ inRecord: changed => { changed.lines[0].basis = 'read on a printed card' } }, /"basis" is 'read on a printed card'/)
    await stops({ inRecord: changed => { changed.lines[0].language = 'xx' } }, /xx\.xlsx: the record names a language that has no workbook/)
    await stops({ inRecord: changed => { changed.lines[0].card = 23 } }, /the card data has no bonus card 23/)
    await stops({ inRecord: changed => { delete changed.lines[0].date } }, /does not have exactly the fields/)
  } finally {
    work.remove()
  }
})
