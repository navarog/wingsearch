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
//   scripts/bird-side/test_take_in.py  the way in itself, on a hand-over made from the repository's
//                                    own pages in a folder of temporary files, and on changed copies
//   scripts/bird-side/test_with_sources.py  the last step of the check that needs the pinned sources
//                                    (with-sources.py --scrub), on a made-up world and without them
//   scripts/bird-side/test_site_maps.py  the quicker answer the measure of a map's pixels is given to
//                                    its one costly question, against the build's own answer
//
// What needs the pinned sources is test/bird-side-sources.test.mjs, which is skipped without them.
// The scripts are plain Python, with no package to install, and make no request.
//
// A language can have translations of a part's texts, built into a file a bird by scripts/i18n/pages.mjs.
// The last tests of this file hold where those meet the part: every text a translation can stand for is
// a line of its bird's record, and nothing of the translations is the take-in's or the worker's to list.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { dump } from '../scripts/i18n/build.mjs'
import { Memory } from '../scripts/i18n/memory.mjs'
import { KIND, MARKS, NEVER, buildPages, inWords, plain, readPages } from '../scripts/i18n/pages.mjs'
import { places } from '../scripts/i18n/site.mjs'

const root = new URL('..', import.meta.url).pathname
const HERE = 'scripts/bird-side'
const read = file => fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8')
const python = process.env.PYTHON || 'python3'
const hasPython = spawnSync(python, ['--version']).status === 0
// The workflow runs this file with every other data test in its job data-checks, and by itself in the job
// bird-pages, which starts beside it. The tests that run Python are the slow ones (about half an hour
// together on one machine on 15 Dec 2026, with 713 birds), and they are left to that job: the step of data-checks
// says so with this variable (test/ci-bird-pages.test.mjs holds the workflow to setting it there and nowhere else).
const ELSEWHERE = process.env.BIRD_SIDE_RECORD === 'in-its-own-job'
// On a machine without Python the tests are skipped and say so; in the workflow's job of their own they never are.
const needsPython = { skip: ELSEWHERE ? 'run by the job bird-pages of the workflow' : !hasPython && !process.env.CI && `needs ${python}` }
// The job bird-pages runs this file as parts, side by side, and hands each its name (its matrix;
// test/ci-bird-pages-parts.test.mjs holds the workflow, this file and the script to each other). A test that
// runs a script says in its first line which kind of part runs it. The part `others` runs every such test but
// the test of the planted faults, and each part `faults-k-of-n` runs that test on share k of n of the script's
// list: of that half hour the planted faults were about three quarters, because each fault runs the check anew.
// The tests that run no script run in every part. With no part set the file runs whole, as on a desk. A part of
// another name is an error, before any test starts: a variable that switches tests off fails quietly, and a
// part whose name is mistyped must not be green.
const PART = process.env.BIRD_SIDE_PART
const SHARE = PART?.match(/^faults-([1-9]\d*)-of-([1-9]\d*)$/)?.slice(1).map(Number)
const PART_KIND = PART === undefined ? null : PART === 'others' ? 'others' : SHARE && SHARE[0] <= SHARE[1] ? 'faults' : undefined
if (PART_KIND === undefined)
  throw new Error(`${import.meta.url.split('/').slice(-2).join('/')} was given the part "${PART}", and the parts it knows are "others" and "faults-k-of-n" with 1 <= k <= n, as the matrix of the job bird-pages names them: a part of another name would run no script and be green`)
/** True, with the test skipped in words that say who runs it, in a part of another kind than the test's. */
const leftTo = (t, kind) => {
  if (!PART_KIND || PART_KIND === kind) return false
  t.skip(`run by ${kind === 'faults' ? 'the parts faults-k-of-n' : `the part ${kind}`} of the job bird-pages`)
  return true
}
/** In a part, one line for the job's log on what a test ran: a script's own output is not printed where its test passes. */
const ran = (t, script, done, line) => {
  if (PART_KIND) t.diagnostic(`part ${PART}: ${HERE}/${script} ran and said: ${done.stdout.split('\n').filter(said => line.test(said)).join(' | ')}`)
}
const run = (script, args = []) => spawnSync(python, ['-I', '-B', `${HERE}/${script}`, ...args], {
  cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' },
})
const files = folder => fs.readdirSync(new URL('../' + folder, import.meta.url), { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile()).map(entry => `${entry.parentPath ?? entry.path}/${entry.name}`.slice(root.length))

test('the bird pages hold to their record', needsPython, t => {
  if (leftTo(t, 'others')) return
  const done = run('check.py')
  assert.equal(done.status, 0, done.stdout + done.stderr)
  // The build's own tests of the map ran, each of them: a line that says "did not run" or a missing
  // line is a check that quietly stopped.
  for (const name of ['test_map', 'test_page_maps', 'test_borders'])
    assert.match(done.stdout, new RegExp(`build/tools/${name}\\.py \\([^)]+\\): [1-9]\\d* tests, \\d+ skipped$`, 'm'), name)
  // One test of the borders reads Natural Earth's layers, which are not in the repository. It is the
  // only one left out, and the output says so.
  assert.equal((done.stdout.match(/left out: /g) ?? []).length, process.env.NATURAL_EARTH_DIR ? 0 : 1)
  // A test that skips itself is named, each with its reason: "3 skipped" alone leaves a reader to work
  // out which. The ones that draw a page in a browser say who runs their measure instead.
  const skipped = [...done.stdout.matchAll(/: [1-9]\d* tests, (\d+) skipped$/gm)].reduce((sum, [, count]) => sum + Number(count), 0)
  const named = [...done.stdout.matchAll(/^ {4}skipped: (\w+) \((.+)\)$/gm)]
  assert.equal(named.length, skipped, done.stdout)
  const inABrowser = named.filter(([, , why]) => /needs a browser/.test(why))
  assert.equal(inABrowser.length, 3)
  for (const [, name, why] of inABrowser)
    assert.match(why, /scripts\/bird-side\/site-maps\.py, e2e\/bird-side\.spec\.ts/, name)
  ran(t, 'check.py', done, /^check: \d+ birds; /)
})

test('every planted fault is named by the check', needsPython, t => {
  if (leftTo(t, 'faults')) return
  // A part plants its share of the script's list: every n-th fault from the k-th, in the list's order.
  const done = run('test_check.py', SHARE ? ['--part', SHARE.join('/')] : [])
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
    'the card that prints no nest type, on a card that prints one': /the card: the build’s words for a card that prints no nest type, on the page of a card that prints one/,
    'the card that prints no nest type, in other words': /the card: other words in their place on the page of a card that prints no nest type/,
    'a name in the row for a part that is not written': /a name in the row of names for a part that is not written and shows the fixed line/,
    'a part that stands without its name in the row': /a name of a part that stands taken out of the row, on a page that shows the fixed line in another part/,
    'a part that stands, marked as not written': /a part that stands, with its statements, marked as not written and taken out of the row of names/,
    'a page without a map, with a list for the map beside it': /a page without a map: a list for the map lies beside it/,
    'a page without a map that does not say so': /a page without a map: its Range does not say that a land for the map was looked for and not found/,
    'a page with its map that says no land was found for one': /a page with its map: its Range says as well that no land was found for one/,
    'a map that no book fills, speaking of a book beside its list of what the book names and the map does not draw':
      /the map: a map that no book fills, whose box lists what the bird’s book names and the map does not draw, speaks of a book in another place of the box/,
    'such a map’s box without that list': /the map: the same box without its list, which the list for the map still names/,
    'the map’s mark': /the map: the mark “Wikipedia” taken off/,
    'a stroke on the map': /the map: a stroke in the bird’s own rules/,
    'a border in the base': /the map: a stroke on the lands in the base the site serves/,
    'a script': /markup: a script/,
    'a handler': /markup: a handler on a button \(onclick\)/,
    'a link that runs a script': /markup: a link that runs a script \(javascript:\)/,
    'a map’s style that restyles the page around the part': /markup: a rule for the page’s own bar in a map’s style/,
  }
  // A line that rests on a row of an open data set is held by the build's own module of it (build/dataset), which
  // comes in with the pages' build. With the module the faults of such a line are planted, one for each thing the
  // check holds of it; without it the script says that it planted none of them.
  if (fs.existsSync(new URL(`../${HERE}/build/dataset/anage_record.py`, import.meta.url))) {
    Object.assign(kinds, {
      'the data set: the sum in brackets': /the data set: in brackets after a figure, another number than the fixed sum of its cell/,
      'the data set: brackets without a sum': /the data set: a second unit in brackets where no sum gives one/,
      'the data set: the part, in the record': /the data set: the record has the fact in another part than the part of its kind/,
      'the data set: the part, on the page': /the data set: the statement stands in another part of the page than the part of its fact/,
      'the data set: a person': /the data set: the record writes out a “Source” that names a person/,
      'the data set: a pattern that was not read': /the data set: the record says that the line’s pattern was not read/,
      'the data set: a reading of other words': /the data set: the pattern’s reading is of other words than the pattern has today/,
      'the data set: a word of the box': /the data set: a fixed word of the line’s box that neither of the build’s lists approves/,
      'the data set: a line behind a line of another kind': /the data set: a line of the data set behind a line of another kind, for one statement/,
    })
    assert.doesNotMatch(done.stdout, /NOT planted/)
  } else {
    assert.match(done.stdout, /^test_check: the build of this repository has no module of an open data set \(build\/dataset\): the \d+ faults of a line that rests on one are NOT planted/m)
  }
  // A share has a part of the list, so what the list must go on planting is asked of the whole list, as the
  // script names it without planting anything (--list).
  const list = SHARE && run('test_check.py', ['--list'])
  const listed = list && list.stdout.split('\n').filter(Boolean)
  if (list) assert.equal(list.status, 0, list.stdout + list.stderr)
  for (const [kind, line] of Object.entries(kinds))
    assert.ok((listed ?? found).some(f => line.test(f)), `no planted fault was found for: ${kind}`)
  // And the faults this run found are the share's faults of that list, each by its words, in the list's
  // order, none missing and none more: the shares of the workflow's job are every share of one number
  // (test/ci-bird-pages-parts.test.mjs), so every fault of the list is planted and found in one of them.
  if (SHARE) {
    const [share, total] = SHARE
    const mine = listed.filter((_, i) => i % total === share - 1)
    assert.deepEqual(found.map(line => line.replace(/^found {8}(.*) \([^()\s]+\)$/, '$1')), mine.map(line => line.replace(/ {2}\[[^\][]*\]$/, '')))
    assert.match(done.stdout, new RegExp(`^test_check: share ${share} of ${total}: ${mine.length} of the list’s ${listed.length} faults\\b`, 'm'))
  }
  assert.match(done.stdout, new RegExp(`^test_check: ${found.length} faults planted, ${found.length} found$`, 'm'))
  // A fault that changes one statement, one text or one file is found only by a finding that names that
  // place: most faults are of that kind, and the test tried its own measure, a fault at one statement
  // asked for at another. A share must have its part of the 35, rounded up.
  const [, placed] = done.stdout.match(/^test_check: (\d+) of them are known by their place too/m)
  assert.ok(Number(placed) >= (SHARE ? Math.ceil(35 * found.length / listed.length) : 35) && Number(placed) <= found.length, placed)
  assert.match(done.stdout, /^test_check: a finding of the right kind at another place does not count \(tried: .+ at the statement \S+, asked for at \S+\)$/m)
  ran(t, 'test_check.py', done, /^test_check: (share \d+ of \d+: |\d+ faults planted, )/)
})

// take-in.py is the one way a page comes into the repository, and it is run by hand, on a hand-over
// that is never in a repository. So that a change to it, or to the pieces it cuts a page into, is not
// first noticed on the day a newer hand-over comes, the test makes a hand-over of the repository's
// own pages in a folder of temporary files and runs the tool on it with `--check`, which writes nothing.
test('the way in takes a hand-over of the repository’s own pages as it is, and says what a changed one changes', needsPython, t => {
  if (leftTo(t, 'others')) return
  const done = run('test_take_in.py')
  assert.equal(done.status, 0, done.stdout + done.stderr)
  assert.doesNotMatch(done.stdout, /^NOT SO/m)
  const cases = done.stdout.split('\n').filter(line => line.startsWith('ok '))
  for (const kind of [/as the repository gives it out: nothing to change/, /a word of a statement changed on a page and in the record/,
    /a page changed in its markup alone/, /a bird less/, /a page whose Range shows a note in the map’s place, without a list for the map: taken/,
    /such a page with a list for the map beside it: refused/, /a page that draws a map, without its list for the map: refused/,
    /a file that is on neither list/, /a new kind of file in a folder of its own/,
    /a book’s text layer/, /a scan’s record, a picture of a book’s page, a file in a folder of sources and a layer of the map’s source/,
    /a picture of a book’s page among the records of the scans/, /a folder of pinned sources at the top/, /a page that the record does not name/])
    assert.ok(cases.some(line => kind.test(line)), `no case of: ${kind}`)
  assert.match(done.stdout, new RegExp(`^test_take_in: ${cases.length} cases, ${cases.length} as they should be$`, 'm'))
  ran(t, 'test_take_in.py', done, /^test_take_in: \d+ cases, /)
})

// with-sources.py runs by hand, where the pinned sources are, and its last step (--scrub) is what reads a
// change for a sentence of an article before the change is committed. So that a change to that step, or
// to what the build's check of a hand-over asks of the folder it is given, is not first noticed on the day
// the step is run beside the sources, test_with_sources.py tries the step on a made-up world of two
// made-up birds, in a folder of temporary files, with the tools of the repository's own copy of the build.
// The build keeps, a file a page, a record of the lines that were read a second time for a short sentence
// of another bird's article (the record of plain sentences), and a tool that reads it; both come with a
// hand-over. Without the tool the script cannot try what the record lets through: it tries one case in
// their place and says in a line `note` that the cases of the record were not run. Which of the two forms
// it must answer in is looked up here, in the repository, so the script cannot leave the cases of the
// record out unseen on the day a hand-over brings the tool.
test('the step that reads what is about to be committed for an article’s sentences holds on a made-up world, without the pinned sources', needsPython, t => {
  if (leftTo(t, 'others')) return
  const done = run('test_with_sources.py')
  assert.equal(done.status, 0, done.stdout + done.stderr)
  assert.doesNotMatch(done.stdout, /^NOT SO/m)
  const lines = done.stdout.split('\n')
  const cases = lines.filter(line => line.startsWith('ok '))
  const has = kind => cases.some(line => kind.test(line))
  // What the step holds whatever build the repository has: a file of the site's own is read by its new
  // lines, a marked block is let through there, and a folder of sources in the build stops the step.
  for (const kind of [/a sentence of an article among the new lines of a file of the site’s own is named/,
    /the same sentence in a line that the commit already has is not read/,
    /Wikipedia’s own words as the table shows them in a marked block are let through in a file of the site’s own/,
    /a folder of sources in the repository’s build stops the step/])
    assert.ok(has(kind), `no case of: ${kind}`)
  // The cases of the record of plain sentences, where the repository holds the tool that reads it; where
  // it holds none, the one case that stands in their place, and the script's word that they were not run.
  const ofTheRecord = [/the line is let through in the spec and in the table, and is counted; what the take-in makes is not read a second time/,
    /without the record of plain sentences the same line is named, in the spec and in the table/,
    /a file of the record that is not what the take-in makes is read in \(b\), whole, and the statement is named there/,
    /a spec and a file of the build’s record that are not what the take-in makes are read whole: no traceback, and the line is named/]
  const inTheirPlace = /\(a build of before the eleventh\) the short sentence of another bird’s article is named, in the spec and in the table/
  const notes = lines.filter(line => line.startsWith('note '))
  const tool = `${HERE}/build/tools/sections_plain.py`
  if (fs.existsSync(new URL(`../${tool}`, import.meta.url))) {
    for (const kind of ofTheRecord)
      assert.ok(has(kind), `the repository holds ${tool}, and the script ran no case of: ${kind}`)
    assert.ok(!has(inTheirPlace), `the repository holds ${tool}, and the script ran the case of a build without it`)
    assert.deepEqual(notes, [], `the repository holds ${tool}, and the script says that something was not run`)
  } else {
    assert.ok(has(inTheirPlace), `the repository holds no ${tool}, and the script ran no case of: ${inTheirPlace}`)
    for (const kind of ofTheRecord)
      assert.ok(!has(kind), `the repository holds no ${tool}, and the script ran a case of the record: ${kind}`)
    assert.equal(notes.length, 1, `the repository holds no ${tool}, so the script says once that the cases of the record were not run:\n${done.stdout}`)
    assert.match(notes[0], /\(no scripts\/bird-side\/build\/tools\/sections_plain\.py\): the cases of the record of plain sentences were NOT run$/)
  }
  assert.match(done.stdout, new RegExp(`^test_with_sources: ${cases.length} cases, ${cases.length} as they should be$`, 'm'))
  ran(t, 'test_with_sources.py', done, /^test_with_sources: \d+ cases, /)
})

// site-maps.py hands the build's measure of a map's pixels the pictures a browser test took. What is
// compared on a map is worked out by the build's tool, and nearly all of that work is one question,
// which paths hold this point, which the build answers by going round each ring whole. The tool answers
// it from bands of each ring's edges, in a fraction of the time. An answer that differed from the build's
// would make the measure one of other edges: test_site_maps.py holds the two to each other, on rings
// made up for it, on the base's own, and on the edges the build's function finds with either.
test('the measure of a map’s pixels is told which paths hold a point as the build’s own tool tells it', needsPython, t => {
  if (leftTo(t, 'others')) return
  const done = run('test_site_maps.py')
  assert.equal(done.status, 0, done.stdout + done.stderr)
  assert.doesNotMatch(done.stdout, /^NOT SO/m)
  const cases = done.stdout.split('\n').filter(line => line.startsWith('ok '))
  for (const kind of [/the build’s own way is in place until the quicker one is asked for, which hands the build’s back/,
    /rings made up for the test: every point gets the build’s answer, at the heights where an edge begins, ends or changes its band/,
    /a ring whose points are not whole numbers, and a point that has no height, are left to the build’s way/,
    /the base’s own rings: points beside their corners, .+ get the build’s answer/,
    /the edges of all the lands, as the measure finds them before its first picture, are the same lists either way/,
    /the edges of a page’s areas, .+ are the same lists either way/])
    assert.ok(cases.some(line => kind.test(line)), `no case of: ${kind}`)
  assert.match(done.stdout, new RegExp(`^test_site_maps: ${cases.length} cases, ${cases.length} as they should be$`, 'm'))
  ran(t, 'test_site_maps.py', done, /^test_site_maps: \d+ cases, /)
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

// A bird's page that has the part goes on under its plate below 860px, so a page that had to be
// shown before its plate's credit came holds the room of that credit there, as it does where the
// plate has a column of its own, from 860px. (A page that is shown with its credit holds none.)
// The number is written twice in the page's stylesheet, once for that column and once for the pages
// that go on. A plate import that raises the column's number and not the other leaves the part to
// move again by the difference, for the longest credits only, which no page of today may show: so
// the two are held together here.
// It is one rule, with a bird's room. No hummingbird has the part; one that had would get the
// same rule, so the room has to be enough for a hummingbird's credit too, which is the shorter one.
// e2e/bird-side.spec.ts measures the page itself.
/** The rooms the page's stylesheet holds for a plate's credit under one media query: [selector, pixels]. */
const captionRooms = media => {
  const sheet = read('src/app/bird-card/bird-card-detail/bird-card-detail.component.scss').replace(/^\s*\/\/.*$/gm, '')
  const block = sheet.split(/^@media /m).map(part => part.trim()).find(part => part.startsWith(media))
  assert.ok(block, `the page's stylesheet has no rules for ${media}`)
  return [...block.matchAll(/^\s*([^{}@]+?)\s*\{\s*--caption-room:\s*([\d.]+)px;\s*\}/gm)].map(([, selector, room]) => [selector, Number(room)])
}
test('under a plate the bird side has the room of the plate’s narrowest column held, to the pixel', () => {
  const rooms = captionRooms
  const column = Object.fromEntries(rooms('(min-width: 860px)'))
  const under = Object.fromEntries(rooms('(max-width: 859px)'))
  assert.deepEqual(under, {
    '.with-plate .bird-box:has(> .bird-side) > .hero': column['.with-plate .bird-box > .hero'],
  }, 'below 860px a page that goes on with the bird side holds the room the plate’s column has from 860px')
  assert.ok(under['.with-plate .bird-box:has(> .bird-side) > .hero'] > 100)
  assert.ok(column['.with-plate .bird-box > .hero'] >= column['.with-plate .hummingbird .bird-box > .hero'],
    'the room of a bird’s credit is enough for a hummingbird’s, so one rule holds it for either page')
})

// The notes say that room in pixels, for a bird's page and for a hummingbird's, in more than one place: where they
// tell the look of a card's page and where they tell the plate of a bird's page. A plate import that raises the
// room raises the number in the stylesheet, and a place of the notes that kept the old number said a room the page
// does not hold (one did: 322px, when the room had become 381px). So every place of the notes that says the two
// rooms is held to the stylesheet's two numbers.
test('the notes say the room a page holds for a plate’s credit as the stylesheet has it, in every place that says it', () => {
  const column = Object.fromEntries(captionRooms('(min-width: 860px)'))
  const [bird, hummingbird] = [column['.with-plate .bird-box > .hero'], column['.with-plate .hummingbird .bird-box > .hero']]
  assert.ok(bird > 100 && hummingbird > 100, 'the stylesheet holds a room for a bird’s credit and one for a hummingbird’s')
  const problems = notes => {
    const said = [...notes.replace(/\s+/g, ' ').matchAll(/(\d+)px on a bird's page and (\d+)px on a hummingbird's/g)]
    return [
      ...(said.length >= 2 ? [] : [`CLAUDE.md says the two rooms in ${said.length} places, and it said them in two`]),
      ...said.filter(([, a, b]) => Number(a) !== bird || Number(b) !== hummingbird)
        .map(([words]) => `CLAUDE.md says "${words}", and the page holds ${bird}px and ${hummingbird}px`),
    ]
  }
  const notes = read('CLAUDE.md')
  assert.deepEqual(problems(notes), [])
  // And the rule can fail: on the notes with the room of an earlier pack in one place, and without one of the places.
  const first = notes.replace(/\s+/g, ' ').match(/(\d+)px on a bird's page and \d+px on a hummingbird's/)
  const stale = notes.replace(/\s+/g, ' ').replace(first[0], first[0].replace(first[1], String(bird - 59)))
  assert.deepEqual(problems(stale), [`CLAUDE.md says "${bird - 59}px on a bird's page and ${hummingbird}px on a hummingbird's", and the page holds ${bird}px and ${hummingbird}px`])
  assert.match(problems(notes.replace(/\s+/g, ' ').replace(first[0], 'a room')).join('\n'), /says the two rooms in 1 places/)
})

// ---- the site's frame around the part ----

// The part reaches the page as markup. The app reads it into a document of its own and holds every
// element and attribute to its lists before anything is moved into the page (bird-side-markup.ts);
// the check reads the same markup by its lists before a commit can be merged. Two lists that differ
// are a part that passes here and is refused in a visitor's browser, or the other way round.
test('the app lets in the markup the check lets in: the two lists are one', () => {
  const app = read('src/app/bird-side/bird-side-markup.ts')
  const check = read(`${HERE}/check.py`)
  const namesIn = text => [...text.matchAll(/'([^']+)'/g)].map(([, name]) => name).sort()
  const listOfApp = name => namesIn(app.match(new RegExp(`export const ${name} = new Set\\(\\[([^\\]]+)\\]\\)`))[1])
  const listOfCheck = name => namesIn(check.match(new RegExp(`^${name} = \\{([^}]+)\\}`, 'm'))[1])
  assert.deepEqual(listOfApp('ELEMENTS'), listOfCheck('TAGS'))
  assert.deepEqual(listOfApp('ATTRIBUTES'), listOfCheck('ATTRIBUTES'))
  assert.ok(listOfApp('ELEMENTS').length > 20 && listOfApp('ATTRIBUTES').length > 20)
  // No handler and no address but a link's among the attributes; no element that runs or frames anything.
  assert.deepEqual(listOfApp('ATTRIBUTES').filter(name => /^on|^src|^action$|^formaction$|^xlink/.test(name)), [])
  assert.deepEqual(listOfApp('ELEMENTS').filter(name => /^(script|iframe|object|embed|link|meta|base|form|input|foreignobject)$/.test(name)), [])
  // The style an element may carry, as one pattern: the app's string is the check's, written twice there.
  const style = app.match(/const A_STYLE = '([^']+)'/)[1].replaceAll('\\\\', '\\')
  assert.equal(check.split(style).length - 1, 2, 'the style an element may carry is not the one the check allows')
  // A map's own style sheet, which holds for the whole page: where a rule may begin, what it may set and
  // to what. The app's three are the check's.
  assert.deepEqual(listOfApp('MAP_PROPERTIES'), listOfCheck('MAP_PROPERTIES'))
  assert.ok(listOfApp('MAP_PROPERTIES').length >= 8)
  assert.deepEqual(listOfApp('MAP_PROPERTIES').filter(name => /position|inset|^top$|^left$|content|font|visibility|opacity|transform|z-index|^--/.test(name)), [])
  for (const [inApp, inCheck] of [['A_MAP_SELECTOR', 'MAP_SELECTOR'], ['A_MAP_VALUE', 'MAP_VALUE'], ['A_MAP_ID', 'MAP_ID']]) {
    const pattern = app.match(new RegExp(`const ${inApp} = '([^']+)'`))[1].replaceAll('\\\\', '\\')
    assert.ok(check.includes(`${inCheck} = re.compile(r'${pattern}')`), `${inApp} is not the check’s ${inCheck}`)
  }
  const never = app.match(/const NEVER_IN_A_STYLE = \/(.+)\/i$/m)[1]
  assert.ok(check.includes(`NEVER_IN_A_STYLE = r'${never}'`), 'what a map’s style may never hold is not what the check refuses')
  // Both look for those words in the style with every map's own id read as "#map" (a bird's name is in the id, and
  // "url" in "curlew"), and in nothing else: each has the one place where it reads a style for them.
  assert.ok(app.includes(`if (NEVER_IN_A_STYLE.test(css.replace(MAP_ID, '#map')))`), 'the app does not read a map’s style for those words as the check does')
  assert.ok(check.includes(`never = re.search(NEVER_IN_A_STYLE, MAP_ID.sub('#map', css), re.I)`), 'the check does not read a map’s style for those words as the app does')
  assert.equal(app.split('NEVER_IN_A_STYLE').length - 1, 2)
  assert.equal(check.split('NEVER_IN_A_STYLE').length - 1, 2)
  // And the app does not hand the markup to Angular as HTML, nor switch its guard off for it.
  // (Read without its comments, which say why.)
  for (const file of files('src/app/bird-side').filter(name => name.endsWith('.ts') && !name.endsWith('.spec.ts'))) {
    const code = read(file).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    assert.doesNotMatch(code, /innerHTML|outerHTML|insertAdjacentHTML|bypassSecurityTrust|DomSanitizer|document\.write/, file)
  }
})

// The part's style sheet is the build's, with its rules for a width of the window moved to where the
// part is as wide on the site: the site's page takes more of the window than the page it was made
// on. The number is the difference of what stands beside the part on either: on the site the ground
// beside the page, the edge of the page's container and the room inside it (the three measures of
// the page's frame), on the build's page its sheet's padding. Read here from both.
test('the part’s break points are moved by what the site’s sheet takes more than the build’s page', () => {
  const pieces = read(`${HERE}/pieces.py`)
  const more = Number(pieces.match(/^SHEET_TAKES_MORE = (\d+)$/m)[1])
  const phone = Number(pieces.match(/^PHONE_EM = ([\d.]+)$/m)[1])
  const site = read('src/app/bird-card/card-page-frame.scss')
  const built = read(`${HERE}/build/page/page.css`)
  const sides = rule => {
    const [, margin] = rule.match(/margin:\s*\d+px (\d+|auto)(?:px)?/)
    const [, padding] = rule.match(/padding:\s*\d+px (\d+)px/)
    return [margin, Number(padding)]
  }
  // The three measures of the site's frame, up to a phone's width and from a pixel more.
  const measures = rule => Object.fromEntries([...rule.matchAll(/--(page-side|box-edge|box-side): (\d+)px;/g)].map(([, name, px]) => [name, Number(px)]))
  const narrow = measures(site.match(/^\.card-page\.detail-container \{([^}]+)\}/m)[1])
  const wider = { ...narrow, ...measures(site.match(/@media \(min-width: 761px\) \{\s*\.card-page\.detail-container \{([^}]+)\}/)[1]) }
  assert.deepEqual(Object.keys(narrow), ['page-side', 'box-edge', 'box-side'], 'the frame names its three measures')
  const beside = ({ 'page-side': ground, 'box-edge': edge, 'box-side': room }) => ground + edge + room
  assert.ok(wider['page-side'] > narrow['page-side'] && wider['box-side'] > narrow['box-side'], 'from 761px the frame has its wider measures')
  const wide = built.match(/^\.sheet \{([^}]+)/m)[1]
  const [marginBuilt, paddingBuilt] = sides(wide)
  assert.equal(marginBuilt, 'auto')
  assert.equal(2 * beside(wider) - 2 * paddingBuilt, more)
  // On a phone the part is as far from the window's edge on both, and both change at the same width.
  const [, phoneBuilt] = built.match(/@media \(max-width: 47\.5em\) \{[^{}]*(?:\{[^{}]*\}[^{}]*)*\.sheet \{ margin: 0; padding: 14px (\d+)px 28px;/)
  assert.equal(beside(narrow), Number(phoneBuilt))
  assert.equal(phone * 16, 760)
  // On a wide screen the build's sheet is 1152px at the most and the part 1064px; the site's sheet is
  // wider where a plate has a column of its own, so the part is held to that width by the frame.
  const [, widest] = wide.match(/max-width: (\d+)px/)
  const frame = read('src/app/bird-side/bird-side.component.scss')
  assert.equal(Number(frame.match(/^\s*max-width: (\d+)px;$/m)[1]), Number(widest) - 2 * paddingBuilt)
  // What the site serves has no rule for a width left as the build wrote it, from the phone's width up.
  const served = read('src/assets/bird-side/part.css')
  // (A rule for the width of a box of the page, `@container`, is about the part and needs nothing.)
  const widths = [...served.matchAll(/@media([^{]*)\{/g)]
    .flatMap(([, rule]) => [...rule.matchAll(/\((?:min|max)-width: ([^()]*(?:\([^()]*\))?)\)/g)].map(([, width]) => width))
  assert.ok(widths.length > 8)
  for (const width of widths) {
    const em = Number(width.match(/([\d.]+)em/)[1])
    assert.equal(width, em >= phone ? `calc(${em}em + ${more}px)` : `${em}em`)
  }
})

// A page that is held back is laid out and not shown (`visibility: hidden` on what the sheet holds).
// A rule of the part that set `visibility` would draw a piece of it through that.
test('nothing in the part’s style sheets sets visibility', () => {
  for (const file of ['src/assets/bird-side/part.css', 'src/app/bird-side/bird-side.component.scss'])
    assert.doesNotMatch(read(file).replace(/\/\/.*$/gm, ''), /visibility\s*:/, file)
})

// Four kinds of sign in the pages are in none of the site's text fonts. The build made three small
// fonts for them from two open families; the site serves those files, with the families' licences.
test('the signs’ fonts the site serves are the build’s, byte for byte, with their licences', () => {
  const bytes = file => fs.readFileSync(new URL('../' + file, import.meta.url))
  const fonts = files(`${HERE}/build/page/fonts`).filter(name => /bird-side-signs-[a-z0-9-]+\.otf$/.test(name))
  assert.ok(fonts.length >= 3)
  const frame = read('src/app/bird-side/bird-side.component.scss')
  for (const font of fonts) {
    const name = font.split('/').pop()
    assert.ok(bytes(`src/assets/fonts/${name}`).equals(bytes(font)), name)
    assert.ok(frame.includes(`url('../../assets/fonts/${name}')`), `${name} is declared by no rule of the part’s frame`)
  }
  for (const text of ['Cantarell-OFL.txt', 'SourceCodePro-OFL.txt'])
    assert.ok(bytes(`src/assets/fonts/${text}`).equals(bytes(`${HERE}/build/tools/fonts/${text}`)), text)
  // The fonts are no rule of the site's own style sheet: there they would be in the style every page
  // of every card is served with.
  assert.doesNotMatch(read('src/_fonts.scss') + read('src/styles.scss'), /bird-side-signs|Bird Side/)
})

// The site's own words in a part are the lines of the approved list. Each is a row of every language
// file (scripts/bird-side/add-labels.py adds them), so that a translator has it; a page's own texts,
// its titles among them, are no rows, and the site hands the translation only what a page's file
// names. A title that happened to be a row some language has translated would otherwise change its
// language in the middle of an English page.
test('the fixed words of the pages are rows of every language file, and a page names no other for the translation', t => {
  const approved = read(`${HERE}/build/page/sections/labels-approved.txt`).split('\n').filter(line => line)
  assert.ok(approved.length > 70)
  // A line that rests on a row of an open data set brings fixed words of its own, which the build approves in
  // the list of the data set's module: its lines are rows as well, but for those with a place in them, which are
  // patterns that the build fills and that stand on no page (scripts/bird-side/pieces.py, approved_words).
  const ofTheDataSet = `${HERE}/build/dataset/anage-words-approved.txt`
  if (fs.existsSync(new URL('../' + ofTheDataSet, import.meta.url)))
    approved.push(...read(ofTheDataSet).split('\n').filter(line => line && !/\{[a-z0-9_]+\}/.test(line) && !approved.includes(line)))
  const languages = files('src/assets/data/i18n').filter(name => name.endsWith('.json'))
  assert.ok(languages.length >= 11)
  for (const language of languages) {
    const rows = JSON.parse(read(language)).other
    assert.deepEqual(approved.filter(line => !(line in rows)), [], `${language}: run scripts/bird-side/add-labels.py`)
  }
  const manifest = JSON.parse(read(`${HERE}/taken-in.json`))
  const drawn = new Set()
  for (const slug of manifest.birds) {
    const page = JSON.parse(read(`src/assets/data/bird-side/${slug}.json`))
    assert.deepEqual(page.labels.filter(label => !approved.includes(label)), [], slug)
    page.labels.forEach(label => drawn.add(label))
  }
  // Three lines of the list are the words of the frame a page was made in, around the part: the site
  // has its own frame and draws none of them.
  const frame = [
    'In the game',
    'The card, its numbers, its power, its bonus cards and the rulings stand here, as on the live page.',
    '×',
  ]
  assert.deepEqual(frame.filter(line => !approved.includes(line)), [], 'the frame’s words have left the list')
  assert.deepEqual(frame.filter(line => drawn.has(line)), [], 'a page of the site draws a word of the frame it was made in')
  // The list is the build's, for every page it can make, and the pages come in batches: a unit that no
  // figure has yet, or the sentence of a page without a status, is a row before a page draws it. Such
  // lines are said here and not pinned, so that the batch that draws one changes nothing in this file.
  const waiting = approved.filter(line => !drawn.has(line) && !frame.includes(line))
  t.diagnostic(`${waiting.length} of the ${approved.length} fixed words are drawn by no page yet: ${waiting.map(line => line.length > 40 ? line.slice(0, 40) + '…' : line).join(' | ')}`)
})

// A file for each bird, and at 747 birds a file for each of them. Listed among the files the service
// worker keeps by their hash, each would be a line of ngsw.json, which every visitor's worker
// downloads. So they are a data group, kept as they are seen, and no group fetches one ahead of time.
test('the service worker lists no file of the bird pages and fetches none ahead of time', () => {
  const { assetGroups, dataGroups } = JSON.parse(read('ngsw-config.json'))
  const ours = ['/assets/bird-side/**', '/assets/data/bird-side/**']
  for (const group of assetGroups) {
    const named = group.resources.files.filter(pattern => /bird-side/.test(pattern))
    if (group.resources.files.includes('/assets/**'))
      assert.deepEqual(named, ours.map(pattern => '!' + pattern), `${group.name}: the files under assets, without the bird pages’`)
    else
      assert.deepEqual(named, [], group.name)
  }
  const group = dataGroups.filter(data => data.urls.some(url => /bird-side/.test(url)))
  assert.equal(group.length, 1)
  assert.deepEqual(group[0].urls, ours)
  assert.equal(group[0].cacheConfig.strategy, 'freshness')
  // Nothing of it is named by the page every visit begins with.
  assert.doesNotMatch(read('src/index.html'), /bird-side/)
  // And the app asks for a bird's own file, the style sheet and the lands by these addresses and no other.
  // The texts of a part in a language are no file of the part's: they are asked for by a service of their own (below).
  const service = fs.readdirSync(new URL('../src/app/bird-side', import.meta.url)).filter(name => name.endsWith('.ts') && !name.endsWith('.spec.ts')).sort()
    .map(name => read(`src/app/bird-side/${name}`)).join('\n')
    .replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  const asked = [...service.matchAll(/[`']((?:assets|media)\/[^`']+)[`']/g)].map(([, address]) => address).sort()
  assert.deepEqual(asked, [
    'assets/bird-side/${place.dataset.figure}.webp',
    'assets/bird-side/map-base.svg',
    'assets/bird-side/part.css',
    'assets/data/bird-side/${this.birds[scientificName]}.json',
    'assets/data/bird-texts/${language}/${slug}.json',
  ])
})

// ---- the part's texts in a language ----
//
// A language can have translations of a part's texts: a memory, i18n/tm/<code>.pages.jsonl, which
// scripts/i18n/pages.mjs builds into a file a bird (test/i18n-files.test.mjs holds the builder). The part
// itself stays what the take-in wrote, in English, and the site shows a translation only in the place of
// the English text it was made from. What is held here is where the two meet: that a text a translation
// can stand for is a line of the bird's record, that nothing of the translations is the take-in's or the
// worker's to list, and that an English part asks for the fonts it asked for.

const table = file => {
  const [head, ...rows] = read(file).split('\n').filter(row => row)
  const columns = head.split('\t')
  return rows.map(row => Object.fromEntries(row.split('\t').map((cell, k) => [columns[k], cell])))
}
const squeezed = text => text.replace(/\s+/g, ' ').trim()

/**
 * The English texts of a bird's built file that are no line of the bird's record: a statement is the
 * `shown` of a line of its statements, a title of the page's own a line of its texts under `name`, and any
 * other text a line of its texts under its mark.
 */
const notOfTheRecord = (slug, file) => {
  const shown = new Set(table(`${HERE}/record/facts/${slug}.tsv`).map(row => squeezed(row.shown)))
  const lines = new Set(table(`${HERE}/record/texts/${slug}.tsv`).map(row => `${row.mark}\u0000${squeezed(row.text)}`))
  return Object.entries(file.texts).flatMap(([mark, texts]) => Object.keys(texts).filter(en => {
    const said = squeezed(plain(en))
    return !(mark === 'fact' ? shown.has(said) : lines.has(`${mark === 'label' ? 'name' : `data-${mark}`}\u0000${said}`))
  }).map(en => `${mark}: ${en}`))
}

/** A bird's part and its boxes as its file has them. */
const markupOf = slug => {
  const file = JSON.parse(read(`src/assets/data/bird-side/${slug}.json`))
  return file.part + file.boxes
}

/** The texts of a bird's built file that the bird's page sets between quotation marks. */
const quotedIn = (bird, file) => bird.texts.filter(text => text.quoted && file.texts[text.mark]?.[text.en]).map(text => `${text.mark}: ${text.en}`)

test('every English text that a bird’s file of texts in a language can hold is a text of that bird’s record', t => {
  const birds = readPages()
  // A made-up memory with a line for every text the builder lists, each its bird's own: what it builds
  // is every text a real memory can build.
  const memory = new Memory({ site: 'wingsearch', language: 'zz', part: 'pages' })
  let listed = 0
  for (const bird of birds) {
    // A text that stands twice on a page is one text, and is the source's own where one of its places is: a
    // statement that the record calls so, or a text that the page sets between quotation marks.
    const sourcesOwn = new Set(bird.texts.filter(text => text.quoted || (text.mark === 'fact' && NEVER.facts.includes(bird.kinds.get(text.id))))
      .map(text => `${text.mark}\u0000${text.en}`))
    for (const { mark, en } of bird.texts) {
      if (!MARKS.includes(mark) || !inWords(en) || sourcesOwn.has(`${mark}\u0000${en}`) || (mark === 'label' && bird.labels.has(plain(en)))) continue
      const line = { kind: `${KIND}${mark}`, en, ctx: bird.cards[0], t: `Zzz ${en}`, from: 'machine', by: 'a model' }
      memory.lines.set(`${line.kind}\u0000${line.en}\u0000${line.ctx}`, line)
      listed++
    }
  }
  const { files, problems, counted } = buildPages(birds, memory)
  assert.deepEqual(problems, [])
  assert.deepEqual([...files.keys()].sort(), birds.map(bird => bird.slug).sort(), 'every bird that has the part has texts a line can be written for')
  assert.deepEqual([counted.rest, counted.unused], [0, 0])
  const built = slug => JSON.parse(dump(files.get(slug)))
  let texts = 0
  let betweenMarks = 0
  for (const bird of birds) {
    const file = built(bird.slug)
    // No text of a file stands between quotation marks on the bird's page: quoted words are the source's own.
    // The page's markup is read here once more, in the form it writes them in a map's legend and under a
    // book's words (`“<span … data-fact="…">…</span>”`), apart from the builder's reader.
    assert.deepEqual(quotedIn(bird, file), [], `${bird.slug}: a text that the page sets between quotation marks`)
    const written = [...markupOf(bird.slug).matchAll(/“<([a-z]+)\b[^<>]*\sdata-fact="([^"]*)"[^<>]*>[^<>]*<\/\1>”/g)].map(([, , id]) => id)
    const called = new Set(bird.texts.filter(text => text.mark === 'fact' && text.quoted).map(text => text.id))
    assert.deepEqual(written.filter(id => !called.has(id)), [], `${bird.slug}: a statement between quotation marks that the builder's reader does not call quoted`)
    betweenMarks += written.length
    assert.deepEqual(notOfTheRecord(bird.slug, file), [], `${bird.slug}: a text that is no line of the bird’s record`)
    texts += Object.values(file.texts).reduce((sum, of) => sum + Object.keys(of).length, 0)
    // The source's own words are in no file: a passage, a licence's name, and a statement that the record says is one.
    assert.deepEqual(Object.keys(file.texts).filter(mark => NEVER.marks.includes(mark)), [], bird.slug)
    const own = new Set(table(`${HERE}/record/facts/${bird.slug}.tsv`).filter(row => NEVER.facts.includes(row.kind)).map(row => squeezed(row.shown)))
    const quoted = new Set(bird.texts.filter(text => text.mark === 'fact' && NEVER.facts.includes(bird.kinds.get(text.id))).map(text => text.en))
    assert.deepEqual(Object.keys(file.texts.fact ?? {}).filter(en => quoted.has(en)), [], `${bird.slug}: a statement that is a source’s own words`)
    assert.ok([...quoted].every(en => own.has(squeezed(plain(en)))), `${bird.slug}: what the record calls a source’s own words`)
    // And none of the site's fixed words, which are rows of the Other sheet.
    assert.deepEqual(Object.keys(file.texts.label ?? {}).filter(en => bird.labels.has(plain(en))), [], bird.slug)
  }
  assert.equal(texts, counted.machine)
  assert.ok(betweenMarks > 0, 'no page sets a statement between quotation marks: the look above has nothing to read')
  t.diagnostic(`${texts} texts of ${birds.length} birds can have a line (${listed} listed; a text that stands twice on a page is one)`)
  t.diagnostic(`${betweenMarks} statements stand between quotation marks, and none of them is in a file`)
  // The look finds a planted text: a file with a statement and a title that the record does not have.
  const some = birds[0]
  const planted = built(some.slug)
  planted.texts.fact = { ...planted.texts.fact, 'A statement the record does not have.': { t: 'Zzz', m: true } }
  planted.texts.label = { ...planted.texts.label, 'A title of no page': { t: 'Zzz', m: true } }
  assert.deepEqual(notOfTheRecord(some.slug, planted), ['fact: A statement the record does not have.', 'label: A title of no page'])
  // And a text under another mark than its line's.
  const [mark, of] = Object.entries(built(some.slug).texts).find(([name]) => name !== 'fact' && name !== 'label')
  assert.deepEqual(notOfTheRecord(some.slug, { texts: { fact: { [Object.keys(of)[0]]: { t: 'Zzz' } } } }), [`fact: ${Object.keys(of)[0]}`], mark)
  // And a quoted place planted in a file: a bird whose map's legend quotes a place that Wikipedia names.
  const legend = birds.find(bird => bird.texts.some(text => text.quoted && bird.kinds.get(text.id) === 'wpw'))
  const place = legend.texts.find(text => text.quoted && legend.kinds.get(text.id) === 'wpw').en
  const withPlace = built(legend.slug)
  withPlace.texts.fact = { ...withPlace.texts.fact, [place]: { t: 'Zzz', m: true } }
  assert.deepEqual(quotedIn(legend, withPlace), [`fact: ${place}`])
})

test('the guide of the take-in names the step that makes the language files again', () => {
  // A language's file names the birds whose page has a text of its pages memory (the builder of the
  // language files writes the list from the memory and the birds' files), so a take-in can change it.
  const guide = squeezed(read(`${HERE}/README.md`))
  const newer = guide.slice(guide.indexOf('**A newer hand-over**'))
  assert.match(newer.slice(0, newer.indexOf('A file of a hand-over')),
    /once a language has a pages memory \(`i18n\/tm\/<code>\.pages\.jsonl`\), run `npm run i18n` as well/)
  // And that is the command that writes the list.
  assert.match(JSON.parse(read('package.json')).scripts.i18n, /scripts\/i18n\/build\.mjs/)
  assert.match(read('scripts/i18n/build.mjs'), /HAS_PAGES/)
})

test('the part’s texts in a language are none of the take-in’s files', () => {
  const TEXTS = 'src/assets/data/bird-texts'
  assert.equal(path.relative(root, places(root).pagesFiles).split(path.sep).join('/'), TEXTS)
  // The take-in owns its folders whole, and takes out of them what a hand-over does not give. Which they
  // are is written in pieces.py, as names that stand for a place: read here as it is written there.
  const pieces = read(`${HERE}/pieces.py`)
  const named = {}
  for (const [, name, from, more] of pieces.matchAll(/^([A-Z_]+) = (?:([A-Z_]+) \+ )?'([^']*)'$/gm)) named[name] = (from ? named[from] : '') + more
  const listOf = name => pieces.match(new RegExp(`^${name} = \\(([^)]*)\\)$`, 'm'))[1].split(',').map(item => item.trim())
    .map(item => /^[A-Z_]+$/.test(item) ? named[item] : item.replace(/^([A-Z_]+) \+ '([^']*)'$/, (whole, from, more) => named[from] + more))
  const [folders, single] = [listOf('OWNED'), listOf('OWNED_FILES')]
  assert.ok(folders.length >= 5 && folders.every(folder => /^(scripts|src)\/[a-z/-]+$/.test(folder)), folders.join(' '))
  assert.ok(single.length >= 3 && single.every(file => /^scripts\/bird-side\/[\w.-]+$/.test(file)), single.join(' '))
  for (const ours of [TEXTS, 'scripts/i18n', 'i18n/tm']) {
    assert.deepEqual(folders.filter(folder => ours === folder || ours.startsWith(folder + '/') || folder.startsWith(ours + '/')), [], ours)
    assert.deepEqual(single.filter(file => file.startsWith(ours + '/')), [], ours)
  }
  const takenIn = JSON.parse(read(`${HERE}/taken-in.json`))
  assert.deepEqual(Object.keys(takenIn.files).filter(file => /bird-texts|^scripts\/i18n\/|^i18n\//.test(file)), [])
  // What the builder of the texts reads of the part is the take-in's, and it writes into none of it.
  const builder = read('scripts/i18n/pages.mjs')
  // It writes a bird's file into the folder of its language and takes a stale one away, and nothing else:
  // each of those lines names the folder it was handed to write to, and none a place of the part.
  const WRITES = /fs\.(writeFileSync|mkdirSync|unlinkSync|rmdirSync|rmSync|renameSync|copyFileSync|appendFileSync|cpSync)\((folder|file|path\.join\(folder, name\))?/g
  const writes = [...builder.matchAll(WRITES)]
  assert.deepEqual(writes.map(([, how]) => how), ['mkdirSync', 'writeFileSync', 'unlinkSync', 'unlinkSync', 'rmdirSync'])
  assert.deepEqual(writes.filter(([, , where]) => !where), [], 'a write that does not name the folder it was handed')
  assert.match(builder, /const folder = path\.join\(out, code\)/)
})

test('the service worker lists no file of the part’s texts in a language and fetches none ahead of time', () => {
  const { assetGroups, dataGroups } = JSON.parse(read('ngsw-config.json'))
  const ours = '/assets/data/bird-texts/**'
  for (const group of assetGroups) {
    const named = group.resources.files.filter(pattern => /bird-texts/.test(pattern))
    // A file a bird and a language: listed by hash, each would be a line of the list every visitor's worker downloads.
    if (group.resources.files.includes('/assets/**')) assert.deepEqual(named, ['!' + ours], `${group.name}: the files under assets, without the texts`)
    else assert.deepEqual(named, [], group.name)
    assert.ok(group.installMode !== 'prefetch' || !group.resources.files.some(pattern => pattern === '/assets/**' || pattern.startsWith('/assets/data')),
      `${group.name} fetches by itself and reaches the data`)
  }
  const group = dataGroups.filter(data => data.urls.some(url => /bird-texts/.test(url)))
  assert.equal(group.length, 1)
  assert.deepEqual(group[0].urls, [ours])
  assert.equal(group[0].cacheConfig.strategy, 'freshness')
  // Room for the file of every bird in a visitor's language.
  const cards = ['master.json', 'hummingbirds.json'].reduce((sum, file) => sum + JSON.parse(read(`src/assets/data/${file}`)).length, 0)
  assert.ok(group[0].cacheConfig.maxSize >= cards, `${group[0].cacheConfig.maxSize} entries for ${cards} cards`)
  assert.doesNotMatch(read('src/index.html'), /bird-texts/)
})

// The headings of a part are set in the part's own list of faces. The site's first face for headings has
// the Latin letters alone, and its second, which has Cyrillic letters, is declared for every character. So
// the second stands in the list after the part's space: before it, it took the space, and every visitor's
// English page asked for its file. e2e/bird-texts.spec.ts reads which face draws what.
test('the part’s headings take the site’s second face after the part’s own space', () => {
  const sheet = read('src/app/bird-side/bird-side.component.scss').replace(/\/\/.*$/gm, '')
  const [, head] = sheet.match(/--head: ([^;]+);/)
  // After the two faces the list names the script's property, as every list of the site does: a fixed word of
  // the part in a script that has a family of its own is drawn by that family (test/fonts.test.mjs reads the list too).
  assert.deepEqual(head.replace(/var\(([^)]*)\)/, (_, inside) => `var(${inside.replace(',', ' or')})`).split(',').map(face => face.trim()),
    ['CardenioModernBold', '\'Bird Side Head Space\'', 'AmaticSCBold', 'var(--script-name-face or sans-serif)', 'sans-serif'])
  assert.equal([...sheet.matchAll(/--head:/g)].length, 1)
  // The two faces are the site's own, by the names its style sheet gives them, and the second has no range of its own.
  const faces = read('src/styles.scss')
  for (const face of ['CardenioModernBold', 'AmaticSCBold'])
    assert.match(faces, new RegExp(`font-family: ${face};`), face)
  const amatic = faces.match(/@font-face \{[^}]*font-family: AmaticSCBold;[^}]*\}/)[0]
  assert.doesNotMatch(amatic, /unicode-range/, 'the second face has a range now: the order of the list can be thought over')
  // The part's own style sheet, which the take-in writes, is not where this is said.
  assert.doesNotMatch(read('src/assets/bird-side/part.css'), /AmaticSCBold/)
})

// The browser tests of the part go over every bird in a test a bird. A hook for all the tests of a file
// (`beforeAll`, `afterAll` at the file's top) makes the runner hand that file's tests to its workers and to the
// workflow's shards in a few large pieces and not one by one, and those tests would then run one after the
// other in a few workers of a few shards. So the file has no such hook; one inside a `describe` is another matter.
// A browser test that needs the page a bird was handed over as asks the check for it (--pages). A page holds the
// lands of its map, so the pages of every bird together are as many megabytes as there are birds: a test is handed
// the pages it names, and the browser tests name them.
test('the check writes the passed pages that are asked for, each by its SHA-256, and none for a bird without a page', needsPython, t => {
  if (leftTo(t, 'others')) return
  const manifest = JSON.parse(read(`${HERE}/taken-in.json`))
  const [first, last] = [manifest.birds[0], manifest.birds.at(-1)]
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'bird-side-pages-'))
  try {
    const two = run('check.py', ['--pages', folder, first, last])
    assert.equal(two.status, 0, two.stdout + two.stderr)
    assert.deepEqual(fs.readdirSync(folder).sort(), [`${first}.html`, `${last}.html`].sort())
    for (const slug of [first, last]) {
      const page = fs.readFileSync(path.join(folder, `${slug}.html`))
      assert.equal(createHash('sha256').update(page).digest('hex'), manifest.pages[slug].sha256, slug)
    }
    const none = run('check.py', ['--pages', folder, 'no-such-bird'])
    assert.equal(none.status, 2, none.stdout + none.stderr)
    assert.match(none.stdout, /no-such-bird/)
    assert.equal(fs.readdirSync(folder).length, 2, 'a bird without a page writes nothing')
    ran(t, 'check.py --pages', two, /^check: wrote /)
  } finally {
    fs.rmSync(folder, { recursive: true, force: true })
  }
  const spec = read('e2e/bird-side.spec.ts')
  assert.match(spec, /'--pages', folder, \.\.\.slugs\]/, 'the browser tests name the pages they ask for')
  assert.doesNotMatch(spec, /'--pages', \w+\]/, 'no browser test asks for the pages of every bird')
})

test('the browser tests of the part have no hook for all the tests of their file', () => {
  const spec = read('e2e/bird-side.spec.ts')
  assert.match(spec, /^for \(const \[index, \{ slug, id, name \}\] of BIRDS\.entries\(\)\) \{\n {2}test\(/m, 'a test a bird')
  assert.deepEqual(spec.match(/^test\.(beforeAll|afterAll)\(/mg) ?? [], [])
})
