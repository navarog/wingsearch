// The German bonus cards of the Asia expansion (ids 1039 to 1049): points where a card prints
// its points, and the card's appendix entry where the dialog shows one.
//
// A bonus card draws its `VP` field where the card prints its points, and the dialog shows `Note`
// under "Appendix entry". In i18n/de.xlsx the `VP` cell of these eleven cards held the card's
// entry in the German appendix of the expansion, 94 to 597 characters of it, and `Note` was
// empty. So each of them showed that text in the place of its points, running out of the card,
// no points at all, and the English entry under "Appendix entry". Nothing noticed: the file was
// valid, and the text was German.
//
// What is held here, for the eleven:
//   * `Note` is the entry of the German appendix, character for character (by its SHA-256: it
//     was moved, not written again);
//   * `VP` is the points line the German card prints, for the two cards whose line was read on a
//     German card (PRINTED below, with where). On the other nine the workbook's cell is empty: a
//     line somebody made up is not a printed line, and it does not go into the workbook as if it
//     were one. So such a card has no points line of its own in the language file, and the site
//     shows the English one under the German name and condition, or it has a line that the file
//     itself says is not this card's printed line: a machine's (`m`), or the printed line of
//     another German card that prints the same English line (`o`). A line without such a mark is
//     taken for the card's printed line, and is a fault here;
//   * the two conditions that were read on the same cards say what the card prints.
//
// The language file is made from i18n/de.xlsx by `npm run i18n` (scripts/i18n: the workbook is
// read into the translation memory, and the file is built from it). A failure here is corrected
// in the workbook and the file is made again, never by editing the JSON.
// scripts/transform/de-asia-bonus-cards.py is how the workbook was changed, and can be run again
// on a workbook that is as it was (after a merge that brings one).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const load = path => JSON.parse(readFileSync(join(root, path), 'utf8'))
const sha256 = text => createHash('sha256').update(text, 'utf8').digest('hex')

// id -> [English name, SHA-256 of the card's entry in the German appendix, as the workbook
// writes it: <br> and <ul> for the appendix's line breaks and bullets]. The three cards of a
// kind (a Bestandswächter and a Hüter for each habitat) share one entry.
const CARDS = {
  1039: ['Avian Theriogenologist', 'e9671bef4cc757d697c9ab66b0de2777afda525d1acefe349fb6fe0138123354'],
  1040: ['Endangered Species Protector', '1a136e89d792026f7708746bf8da736318cf3594519724d4fcc6c0b648099097'],
  1041: ['Forest Population Monitor', '2f1c1c55085329ee5e48d2828886349184f4992850edbcf42637c4e121581281'],
  1042: ['Forest Ranger', '580a8d13b54468245c0e57def007eb905d84c3047a9b361f3b3fe438a0d51b20'],
  1043: ['Grassland Population Monitor', '2f1c1c55085329ee5e48d2828886349184f4992850edbcf42637c4e121581281'],
  1044: ['Grassland Ranger', '580a8d13b54468245c0e57def007eb905d84c3047a9b361f3b3fe438a0d51b20'],
  1045: ['Pellet Dissector', '24a29ec0e43566177b0c54da26b4c4ede5fa315742c56771d7d3120b4d762a33'],
  1046: ['Small Clutch Specialist', '54af788f8710d37bf439ce24b8d4397013d2390faabbd4122ecf97158f3178ff'],
  1047: ['Wetland Population Monitor', '2f1c1c55085329ee5e48d2828886349184f4992850edbcf42637c4e121581281'],
  1048: ['Wetland Ranger', '580a8d13b54468245c0e57def007eb905d84c3047a9b361f3b3fe438a0d51b20'],
  1049: ['Winter Feeder', '803cbdd630a8e2aef63d803793863e8b94c81e7727b511648cb62a89f49e5779'],
}
const IDS = Object.keys(CARDS)

// The two cards that were read on a German card, and where. Both documents are the German
// publisher's (Feuerland Spiele) for "Flügelschlag – Asien", the German edition of the expansion.
// The card sets these lines in small capitals; the site writes them as it writes the other German
// cards' (`2[point] pro Vogel`), with `[point]` for the point symbol and `; ` between two columns.
// A card that is not here has no points line in the workbook. To give one a line, read it on a
// German card and put it here with where it was read.
const PRINTED = {
  1040: {
    VP: '3[point] pro Vogel',
    Condition: 'Vögel, mit denen du Bonuskarten ziehen oder werten kannst',
    read: 'the back of the box ("Rückseite"), top right corner, the right-hand one of the three bonus cards shown there, '
      + 'which is seen whole: the number 3 with the point symbol and "pro Vogel" under it; '
      + 'the condition above them ends without a full stop',
  },
  1045: {
    VP: '2 - 3 gelagerte: 3[point]; 4+ gelagerte: 6[point]',
    Condition: 'Auf Vögeln gelagerte [fish] und [rodent]',
    read: 'the rulebook ("Spielregel"), page 1, the bonus card pictured under "14 Bonuskarten": '
      + '"2 - 3 gelagerte:" over a 3 and "4+ gelagerte:" over a 6, each number with the point symbol; '
      + 'the condition is "Auf Vögeln gelagerte", a fish symbol, "und", a rodent symbol',
  },
}

/**
 * What is wrong with the eleven cards of a language file's bonuses: a list of sentences, empty
 * when nothing is. `english` is the English card data by id.
 */
const faults = (german, english) => {
  const bad = []
  for (const id of IDS) {
    const [name, entry] = CARDS[id]
    const card = german[id]
    if (!card) {
      bad.push(`${id} ${name}: the file has no such card`)
      continue
    }
    const vp = card.VP ?? ''
    const note = card.Note ?? ''
    const printed = PRINTED[id]
    // What the file says of a line that is not this card's printed line (scripts/i18n/build.mjs).
    const marked = [...(card.m ?? []), ...(card.o ?? [])].includes('VP')

    if (sha256(note) !== entry)
      bad.push(note === ''
        ? `${id} ${name}: Note is empty, so the dialog shows the English appendix entry`
        : `${id} ${name}: Note is not the card's entry in the German appendix, character for character `
          + `(${note.length} characters, SHA-256 ${sha256(note)}; the entry's is ${entry})`)

    if (sha256(vp) === entry)
      bad.push(`${id} ${name}: VP holds the card's appendix entry, ${vp.length} characters of it. It belongs in Note`)
    else if (printed && vp !== printed.VP)
      bad.push(`${id} ${name}: VP is ${JSON.stringify(vp)}, and the card prints ${JSON.stringify(printed.VP)} (${printed.read})`)
    else if (printed && marked)
      bad.push(`${id} ${name}: VP is the line the card prints, and the file marks it as a line that is not this card's printed line`)
    else if (!printed && vp !== '' && !marked)
      bad.push(`${id} ${name}: VP is ${JSON.stringify(vp)}, which was not read on a German card. `
        + 'Leave the cell empty, or read the line on a German card and add it to PRINTED in this file with where it was read')

    if (printed && card.Condition !== printed.Condition)
      bad.push(`${id} ${name}: Condition is ${JSON.stringify(card.Condition)}, and the card prints ${JSON.stringify(printed.Condition)} (${printed.read})`)

    // An empty field is drawn with the English card's: that has to be a points line.
    if (vp === '' && !/\d\[point\]/.test(english[id]?.VP ?? ''))
      bad.push(`${id} ${name}: the German card has no points line and the English card has none to show in its place`)
  }
  return bad
}

const ENGLISH = Object.fromEntries(load('src/assets/data/bonus.json').map(card => [card.id, card]))
const GERMAN = load('src/assets/data/i18n/de.json').bonuses

// Ids are positional: a card data file made again can move them, and the hashes above would then
// be asked of other cards.
test('the eleven ids are still the eleven cards', () => {
  assert.equal(IDS.length, 11)
  for (const id of IDS) {
    assert.equal(ENGLISH[id]?.['Bonus card'], CARDS[id][0], `card ${id} of bonus.json`)
    assert.equal(ENGLISH[id].Set, 'asia', `the set of card ${id}`)
    assert.equal(GERMAN[id]?.['English name'], CARDS[id][0], `card ${id} of de.json`)
  }
})

test('de: each of the eleven has its appendix entry as its note, and a points line of its own only where one was read on a German card', () => {
  assert.deepEqual(faults(GERMAN, ENGLISH), [],
    'correct each in i18n/de.xlsx and make the file again (scripts/transform/run.py language-to-json)')
})

// The check is tried on copies of the file with one thing wrong in each: what the file was like
// before, and the ways it could go wrong again.
test('the check finds each fault planted in a copy of the file', () => {
  const copy = () => structuredClone(GERMAN)
  const entryOf = id => GERMAN[id].Note
  // A line as a workbook's cell gives it: with no mark that says it is not the card's printed line.
  const typed = (card, line) => Object.assign(card, { VP: line, m: (card.m ?? []).filter(field => field !== 'VP'), o: (card.o ?? []).filter(field => field !== 'VP') })
  const planted = {
    'the appendix entry in the place of the points, as it was': [german => {
      german[1039].VP = entryOf(1039)
      german[1039].Note = null
    }, /^1039 .*Note is empty/, /^1039 .*VP holds the card's appendix entry, 261 characters/],
    'the appendix entry in both places': [german => { german[1048].VP = entryOf(1048) }, /^1048 .*VP holds the card's appendix entry/],
    'one letter of an entry changed': [german => { german[1046].Note = entryOf(1046).replace('Ei', 'ei') }, /^1046 .*character for character/],
    'a blank after an entry': [german => { german[1049].Note = entryOf(1049) + ' ' }, /^1049 .*character for character/],
    'the entry of another card': [german => { german[1041].Note = entryOf(1042) }, /^1041 .*character for character/],
    'no entry': [german => { delete german[1045].Note }, /^1045 .*Note is empty/],
    'a points line that nobody read on a card': [german => {
      typed(german[1042], '3 Vögel in Folge: 3[point]; 4 Vögel in Folge: 5[point]; 5 Vögel in Folge: 8[point]')
    }, /^1042 .*was not read on a German card/],
    'the English line written into the German file': [german => { typed(german[1049], ENGLISH[1049].VP) }, /^1049 .*was not read on a German card/],
    'a line of the nine that has lost the mark that says whose it is': [german => {
      typed(german[1041], german[1041].VP || '2 - 3 Arten: 3[point]; 4 Arten: 5[point]; 5 Arten: 8[point]')
    }, /^1041 .*was not read on a German card/],
    'a printed line marked as a machine\'s': [german => { german[1040].m = ['VP'] }, /^1040 .*the file marks it as a line that is not this card's printed line/],
    'a printed line with other points': [german => { german[1040].VP = '2[point] pro Vogel' }, /^1040 .*the card prints "3\[point\] pro Vogel"/],
    'a printed line lost': [german => { german[1045].VP = null }, /^1045 .*VP is "", and the card prints/],
    'the full stop back on a condition': [german => { german[1040].Condition += '.' }, /^1040 .*Condition is /],
    'words where the card prints symbols': [german => {
      german[1045].Condition = 'Auf Vögeln gelagerte Fisch- und Nager-Futtermarker'
    }, /^1045 .*Condition is /],
    'a card gone from the file': [german => { delete german[1044] }, /^1044 .*no such card/],
  }
  for (const [what, [plant, ...expected]] of Object.entries(planted)) {
    const german = copy()
    plant(german)
    const found = faults(german, ENGLISH)
    assert.equal(found.length, expected.length, `${what}: ${JSON.stringify(found)}`)
    expected.forEach((sentence, i) => assert.match(found[i], sentence, what))
  }
  // And an English card without points, under a German card that leaves the line to it.
  const english = structuredClone(ENGLISH)
  english[1043].VP = ''
  const german = copy()
  typed(german[1043], null)
  assert.match(faults(german, english).join('\n'), /^1043 .*the English card has none to show in its place$/)
})

// ---- The workbook, and the script that changed it -------------------------------------------------
const script = 'scripts/transform/de-asia-bonus-cards.py'
const python = process.env.PYTHON || 'python3'
const hasPython = spawnSync(python, ['--version']).status === 0
// Where there is no Python these are skipped, as the other tests that run a script of scripts/
// are. In CI they are not: there a missing Python is a failure.
const needsPython = { skip: !hasPython && !process.env.CI && `needs ${python}` }

const run = (...args) => new Promise(resolve => execFile(python, args, { cwd: root, timeout: 120000 },
  (error, stdout, stderr) => resolve({ code: error ? error.code : 0, stdout, stderr })))

// The repository has nothing in Node that writes a workbook, so the two things the tests below do
// to a copy of it are in Python, with the script's own reader and writer of a cell:
//   parts <workbook>                  the SHA-256 of every part of the file, unpacked
//   set <workbook> <cell> <text> ...  writes the texts into the cells of the Bonuses sheet ('' empties one)
const WORKBOOK_TOOL = `
import hashlib, importlib.util, io, re, sys, zipfile
spec = importlib.util.spec_from_file_location('cards', sys.argv[1])
cards = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cards)
command, workbook, rest = sys.argv[2], sys.argv[3], sys.argv[4:]
with zipfile.ZipFile(workbook) as source:
    infos = source.infolist()
    parts = {info.filename: source.read(info.filename) for info in infos}
if command == 'parts':
    for name in sorted(parts):
        print(hashlib.sha256(parts[name]).hexdigest(), name)
    sys.exit(0)
part = cards.sheet_part(parts)
xml = parts[part].decode('utf-8')
for ref, text in zip(rest[0::2], rest[1::2]):
    found = re.search(r'<c\\b[^>]*\\br="%s"[^>]*?(?:/>|>.*?</c>)' % ref, xml, re.S)
    if found is None:
        sys.exit('the sheet has no cell ' + ref)
    style = cards.attributes(found.group(0).split('>')[0]).get('s')
    cell = cards.text_cell(ref, style, text) if text else cards.empty_cell(ref, style)
    xml = xml[:found.start()] + cell + xml[found.end():]
parts[part] = xml.encode('utf-8')
out = io.BytesIO()
with zipfile.ZipFile(out, 'w') as target:
    for info in infos:
        target.writestr(info, parts[info.filename])
open(workbook, 'wb').write(out.getvalue())
`
const tool = async (...args) => {
  const done = await run('-c', WORKBOOK_TOOL, join(root, script), ...args)
  assert.equal(done.code, 0, done.stderr)
  return done.stdout
}

test('the workbook holds what the language file holds: the script that made the change finds nothing to change', needsPython, async () => {
  const done = await run(script, '--check')
  assert.equal(done.code, 0, `${done.stdout}${done.stderr}\nIf the workbook is right, the script's CARDS, PRINTED and CONDITIONS are behind this file's`)
  assert.match(done.stdout, /nothing to change/)
})

// The rows of the sheet follow the ids: card 1039 is in row 41.
const row = id => Number(id) - 998

test('the script makes the change again on a workbook that is as it was, and writes nothing else', needsPython, async () => {
  const folder = mkdtempSync(join(tmpdir(), 'de-asia-bonus-'))
  try {
    const workbook = join(folder, 'de.xlsx')
    copyFileSync(join(root, 'i18n/de.xlsx'), workbook)
    const committed = await tool('parts', workbook)

    // Run on the workbook as it is committed: nothing to do, and the file is not written.
    const before = readFileSync(workbook)
    const again = await run(script, workbook)
    assert.equal(again.code, 0, again.stderr)
    assert.match(again.stdout, /nothing to change/)
    assert.ok(readFileSync(workbook).equals(before), 'a workbook with nothing to change was written anyway')

    // Every one of the eleven rows put back to what it was: the entry in VP, Note empty, and the
    // two conditions as the workbook had them.
    const asItWas = IDS.flatMap(id => [`G${row(id)}`, GERMAN[id].Note, `H${row(id)}`, ''])
    await tool('set', workbook, ...asItWas,
      'E42', 'Vögel, mit denen du Bonuskarten ziehen oder werten kannst.',
      'E47', 'Auf Vögeln gelagerte Fisch- und Nager-Futtermarker')
    assert.notEqual(await tool('parts', workbook), committed)

    const check = await run(script, workbook, '--check')
    assert.equal(check.code, 1, `--check on a workbook with something to change: ${check.stdout}${check.stderr}`)
    assert.notEqual(await tool('parts', workbook), committed, '--check wrote the workbook')

    const changed = await run(script, workbook)
    assert.equal(changed.code, 0, changed.stderr)
    for (const id of IDS) {
      assert.ok(changed.stdout.includes(`Bonuses!G${row(id)} -> Bonuses!H${row(id)}: the appendix entry, ${GERMAN[id].Note.length} characters`), `${id}: ${changed.stdout}`)
      assert.ok(changed.stdout.includes(PRINTED[id] ? `Bonuses!G${row(id)}: '${PRINTED[id].VP}'` : `Bonuses!G${row(id)}: empty`), `${id}: ${changed.stdout}`)
    }
    assert.match(changed.stdout, /Bonuses!E42: .* -> 'Vögel, mit denen du Bonuskarten ziehen oder werten kannst'/)
    assert.match(changed.stdout, /Bonuses!E47: .* -> 'Auf Vögeln gelagerte \[fish\] und \[rodent\]'/)
    // Part for part what is committed: the eleven rows as they are there, and nothing else touched.
    assert.equal(await tool('parts', workbook), committed)
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})

test('the script stops at a row that is in neither state, names the cell and writes nothing', needsPython, async () => {
  const folder = mkdtempSync(join(tmpdir(), 'de-asia-bonus-'))
  try {
    const workbook = join(folder, 'de.xlsx')
    const stops = async (cells, message) => {
      copyFileSync(join(root, 'i18n/de.xlsx'), workbook)
      await tool('set', workbook, ...cells)
      const planted = readFileSync(workbook)
      const done = await run(script, workbook)
      assert.equal(done.code, 2, `${cells[0]}: ${done.stdout}${done.stderr}`)
      assert.match(done.stderr, message)
      assert.ok(readFileSync(workbook).equals(planted), `${cells[0]}: the workbook was written`)
    }
    // An entry that somebody changed since: not moved without a word, and not taken for moved.
    await stops(['G46', GERMAN[1044].Note.replace('Vögel', 'Vogel'), 'H46', ''], /Bonuses!G46 and Bonuses!H46 are in neither state/)
    await stops(['H41', GERMAN[1039].Note + ' Mehr.'], /Bonuses!G41 and Bonuses!H41 are in neither state/)
    // A points line on one of the nine, and another line than the printed one.
    await stops(['G51', '4 - 6 Futter: 4[point]; 7+ Futter: 7[point]'], /Bonuses!G51 and Bonuses!H51 are in neither state/)
    await stops(['G42', '2[point] pro Vogel'], /Bonuses!G42 and Bonuses!H42 are in neither state/)
    // A condition that is neither the old text nor the printed one.
    await stops(['E47', 'Auf Vögeln gelagerte [fish]'], /Bonuses!E47 is neither the text this script corrects nor the corrected one/)
    // The ids moved under the sheet.
    await stops(['B41', 'Winter Feeder'], /Bonuses!B41 is 'Winter Feeder', and card 1039 is 'Avian Theriogenologist'/)
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})
