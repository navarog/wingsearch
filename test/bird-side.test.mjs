// The part about the bird itself at the end of a card's page: every text on it has its record.
//
// What a page says about a bird comes from Wikipedia, Wikidata and old books, and each statement is
// tied to what it rests on. The pages are made and read where their pinned sources are, and come into
// the repository by one command, scripts/bird-side/take-in.py, with their record. This file holds what
// that command wrote to the record, with no source at hand:
//
//   scripts/bird-side/check.py       the repository's pages against their record (its head says what)
//   scripts/bird-side/test_check.py  the same check on faults planted in memory, one after the other:
//                                    a planted fault that the check does not name fails here, so the
//                                    check cannot quietly stop looking
//
// What needs the pinned sources is test/bird-side-sources.test.mjs, which is skipped without them.
// Both scripts are plain Python, with no package to install, and make no request.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import test from 'node:test'

const root = new URL('..', import.meta.url).pathname
const HERE = 'scripts/bird-side'
const read = file => fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8')
const python = process.env.PYTHON || 'python3'
const hasPython = spawnSync(python, ['--version']).status === 0
// On a machine without Python the tests are skipped and say so; in the workflow they never are.
const needsPython = { skip: !hasPython && !process.env.CI && `needs ${python}` }
const run = (script, args = []) => spawnSync(python, ['-I', '-B', `${HERE}/${script}`, ...args], {
  cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' },
})
const files = folder => fs.readdirSync(new URL('../' + folder, import.meta.url), { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile()).map(entry => `${entry.parentPath ?? entry.path}/${entry.name}`.slice(root.length))

test('the bird pages hold to their record', needsPython, () => {
  const done = run('check.py')
  assert.equal(done.status, 0, done.stdout + done.stderr)
  // The build's own tests of the map ran, each of them: a line that says "did not run" or a missing
  // line is a check that quietly stopped.
  for (const name of ['test_map', 'test_page_maps', 'test_borders'])
    assert.match(done.stdout, new RegExp(`build/tools/${name}\\.py \\([^)]+\\): [1-9]\\d* tests, \\d+ skipped$`, 'm'), name)
  // One test of the borders reads Natural Earth's layers, which are not in the repository. It is the
  // only one left out, and the output says so.
  assert.equal((done.stdout.match(/left out: /g) ?? []).length, process.env.NATURAL_EARTH_DIR ? 0 : 1)
})

test('every planted fault is named by the check', needsPython, () => {
  const done = run('test_check.py')
  assert.equal(done.status, 0, done.stdout + done.stderr)
  assert.doesNotMatch(done.stdout, /^NOT (FOUND|PLANTED)/m)
  const found = done.stdout.split('\n').filter(line => line.startsWith('found '))
  // What the list must go on planting, whatever else is added to it or taken from it: the five things
  // the record is there for, one fault for each kind of source, the map's mark and its strokes, a
  // second reading, and the three ways markup can run something.
  const kinds = {
    'a statement without a line': /a line of a statement taken out of the record/,
    'a line without a statement': /a line added to the record that no statement of the page says/,
    'a changed word': /a word of a statement changed on the page/,
    'a text that is neither a statement nor another text of the record': /a sentence written into the page outside every mark/,
    'a second reading that is not of the present words': /a second reading: a line changed on the page and in the record alike/,
    'a reading turned to doubt': /a second reading: the reader’s “true” on a line turned to “doubt”/,
    'a title read on other words': /a second reading: a title changed on the page and in the record alike/,
    'Wikipedia': /Wikipedia: a sentence kept as a passage/,
    'a book': /a book: exact words changed on the page and in the record alike/,
    'Wikidata, the status': /Wikidata, the status: changed on the page and in the record alike/,
    'the card': /the card: the nest changed/,
    'the map’s mark': /the map: the mark “Wikipedia” taken off/,
    'a stroke on the map': /the map: a stroke in the bird’s own rules/,
    'a border in the base': /the map: a stroke on the lands in the base the site serves/,
    'a script': /markup: a script/,
    'a handler': /markup: a handler on a button \(onclick\)/,
    'a link that runs a script': /markup: a link that runs a script \(javascript:\)/,
  }
  for (const [kind, line] of Object.entries(kinds))
    assert.ok(found.some(f => line.test(f)), `no planted fault was found for: ${kind}`)
  assert.match(done.stdout, new RegExp(`^test_check: ${found.length} faults planted, ${found.length} found$`, 'm'))
})

// Nothing of a pinned source is in the repository: not an article of Wikipedia, not an item of
// Wikidata as it was fetched, not a scan or a text layer of a book, not a layer of Natural Earth.
// take-in.py refuses such a file by its name; this holds the folders to the same names, whoever
// put a file there. (That no sentence of an article stands in a file is read where the articles
// are: scripts/bird-side/with-sources.py --scrub.)
test('no pinned source lies in the repository', () => {
  const never = [/(^|\/)sources\//, /\.geojson$/, /_djvu\.xml$/, /_scandata\.xml$/, /_w\d+\.jpg$/, /\/wikipedia\/[^/]+\.html$/, /\/natural-earth\//]
  const here = [...files(HERE), ...files('src/assets/bird-side'), ...files('src/assets/data/bird-side')]
  assert.deepEqual(here.filter(file => never.some(name => name.test(file))), [])
  // The pictures the site serves are the ones the build cut from the books' pages, byte for byte.
  for (const file of files('src/assets/bird-side').filter(name => name.endsWith('.webp'))) {
    const made = `${HERE}/build/figures/${file.split('/').pop()}`
    assert.ok(fs.existsSync(new URL('../' + made, import.meta.url)), `${file} is no picture of the build’s`)
    assert.ok(fs.readFileSync(new URL('../' + file, import.meta.url)).equals(fs.readFileSync(new URL('../' + made, import.meta.url))), file)
  }
})

// The first layout's generator and its check were Node scripts and wrote the pages of three birds.
// The pages in sections are made by the build's own generator, in Python, and come in by take-in.py.
// Two generators would be two definitions of a page.
test('one generator and one record', () => {
  for (const gone of ['make.mjs', 'check.mjs', 'labels.txt', 'specs', 'readings', 'data', 'proof'])
    assert.ok(!fs.existsSync(new URL(`../${HERE}/${gone}`, import.meta.url)), `${HERE}/${gone} is the first layout’s and is gone`)
  const manifest = JSON.parse(read(`${HERE}/taken-in.json`))
  const index = JSON.parse(read('src/assets/data/bird-side/index.json')).birds
  assert.deepEqual(Object.values(index).sort(), [...manifest.birds].sort())
  for (const slug of manifest.birds)
    for (const file of [`${HERE}/record/facts/${slug}.tsv`, `${HERE}/record/texts/${slug}.tsv`, `${HERE}/record/pages/${slug}.html`, `src/assets/data/bird-side/${slug}.json`])
      assert.ok(file in manifest.files, `${file} was written by take-in.py`)
})

// A bird's page that has the part goes on under its plate below 1200px, so the page holds the
// room of the plate's credit there as it does where the plate has a column of its own: the room of
// the narrowest column (from 1200 to 1423px). The number is written twice in the page's stylesheet,
// once for that column and once for the pages that go on. A plate import that raises the column's
// number and not the other leaves the part to move again by the difference, for the longest
// credits only, which no page of today may show: so the two are held together here.
// It is one rule, with a bird's room. No hummingbird has the part; one that had would get the
// same rule, so the room has to be enough for a hummingbird's credit too, which is the shorter one.
// e2e/bird-side.spec.ts measures the page itself.
test('under a plate the bird side has the room of the plate’s narrowest column held, to the pixel', () => {
  const sheet = read('src/app/bird-card/bird-card-detail/bird-card-detail.component.scss').replace(/^\s*\/\/.*$/gm, '')
  const rooms = media => {
    const block = sheet.split(/^@media /m).map(part => part.trim()).find(part => part.startsWith(media))
    assert.ok(block, `the page's stylesheet has no rules for ${media}`)
    return [...block.matchAll(/^\s*([^{}@]+?)\s*\{\s*--caption-room:\s*([\d.]+)px;\s*\}/gm)].map(([, selector, room]) => [selector, Number(room)])
  }
  const column = Object.fromEntries(rooms('(min-width: 1200px) and (max-width: 1423px)'))
  const under = Object.fromEntries(rooms('(max-width: 1199px)'))
  assert.deepEqual(under, {
    '.with-plate .sheet:has(> .bird-side) > .hero': column['.with-plate .sheet > .hero'],
  }, 'below 1200px a page that goes on with the bird side holds the room the plate’s column has from 1200 to 1423px')
  assert.ok(under['.with-plate .sheet:has(> .bird-side) > .hero'] > 100)
  assert.ok(column['.with-plate .sheet > .hero'] >= column['.with-plate .sheet.hummingbird > .hero'],
    'the room of a bird’s credit is enough for a hummingbird’s, so one rule holds it for either page')
})
