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
//   scripts/bird-side/test_site_maps.py  the quicker answer the measure of a map's pixels is given to
//                                    its one costly question, against the build's own answer
//
// What needs the pinned sources is test/bird-side-sources.test.mjs, which is skipped without them.
// The scripts are plain Python, with no package to install, and make no request.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

const root = new URL('..', import.meta.url).pathname
const HERE = 'scripts/bird-side'
const read = file => fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8')
const python = process.env.PYTHON || 'python3'
const hasPython = spawnSync(python, ['--version']).status === 0
// The workflow runs this file twice: with every other data test in its build job, and by itself in the job
// bird-pages, which starts beside the build. The tests that run Python read every page of the part, so they
// grow with the birds, and they are left to that job: the build job's step says so with this variable
// (test/ci-bird-pages.test.mjs holds the workflow to setting it there and nowhere else).
const ELSEWHERE = process.env.BIRD_SIDE_RECORD === 'in-its-own-job'
// On a machine without Python the tests are skipped and say so; in the workflow's job of their own they never are.
const needsPython = { skip: ELSEWHERE ? 'run by the job bird-pages of the workflow' : !hasPython && !process.env.CI && `needs ${python}` }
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
  // A test that skips itself is named, each with its reason: "3 skipped" alone leaves a reader to work
  // out which. The ones that draw a page in a browser say who runs their measure instead.
  const skipped = [...done.stdout.matchAll(/: [1-9]\d* tests, (\d+) skipped$/gm)].reduce((sum, [, count]) => sum + Number(count), 0)
  const named = [...done.stdout.matchAll(/^ {4}skipped: (\w+) \((.+)\)$/gm)]
  assert.equal(named.length, skipped, done.stdout)
  const inABrowser = named.filter(([, , why]) => /needs a browser/.test(why))
  assert.equal(inABrowser.length, 3)
  for (const [, name, why] of inABrowser)
    assert.match(why, /scripts\/bird-side\/site-maps\.py, e2e\/bird-side\.spec\.ts/, name)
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
    'a map’s style that restyles the page around the part': /markup: a rule for the page’s own bar in a map’s style/,
  }
  for (const [kind, line] of Object.entries(kinds))
    assert.ok(found.some(f => line.test(f)), `no planted fault was found for: ${kind}`)
  assert.match(done.stdout, new RegExp(`^test_check: ${found.length} faults planted, ${found.length} found$`, 'm'))
  // A fault that changes one statement, one text or one file is found only by a finding that names that
  // place: most faults are of that kind, and the test tried its own measure, a fault at one statement
  // asked for at another.
  const [, placed] = done.stdout.match(/^test_check: (\d+) of them are known by their place too/m)
  assert.ok(Number(placed) >= 35 && Number(placed) <= found.length, placed)
  assert.match(done.stdout, /^test_check: a finding of the right kind at another place does not count \(tried: .+ at the statement \S+, asked for at \S+\)$/m)
})

// take-in.py is the one way a page comes into the repository, and it is run by hand, on a hand-over
// that is never in a repository. So that a change to it, or to the pieces it cuts a page into, is not
// first noticed on the day a newer hand-over comes, the test makes a hand-over of the repository's
// own pages in a folder of temporary files and runs the tool on it with `--check`, which writes nothing.
test('the way in takes a hand-over of the repository’s own pages as it is, and says what a changed one changes', needsPython, () => {
  const done = run('test_take_in.py')
  assert.equal(done.status, 0, done.stdout + done.stderr)
  assert.doesNotMatch(done.stdout, /^NOT SO/m)
  const cases = done.stdout.split('\n').filter(line => line.startsWith('ok '))
  for (const kind of [/as the repository gives it out: nothing to change/, /a word of a statement changed on a page and in the record/,
    /a page changed in its markup alone/, /a bird less/, /a file that is on neither list/, /a new kind of file in a folder of its own/,
    /a book’s text layer/, /a scan’s record, a picture of a book’s page, a file in a folder of sources and a layer of the map’s source/,
    /a picture of a book’s page among the records of the scans/, /a folder of pinned sources at the top/, /a page that the record does not name/])
    assert.ok(cases.some(line => kind.test(line)), `no case of: ${kind}`)
  assert.match(done.stdout, new RegExp(`^test_take_in: ${cases.length} cases, ${cases.length} as they should be$`, 'm'))
})

// site-maps.py hands the build's measure of a map's pixels the pictures a browser test took. What is
// compared on a map is worked out by the build's tool, and nearly all of that work is one question,
// which paths hold this point, which the build answers by going round each ring whole. The tool answers
// it from bands of each ring's edges, in a fraction of the time. An answer that differed from the build's
// would make the measure one of other edges: test_site_maps.py holds the two to each other, on rings
// made up for it, on the base's own, and on the edges the build's function finds with either.
test('the measure of a map’s pixels is told which paths hold a point as the build’s own tool tells it', needsPython, () => {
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

// A bird's page that has the part goes on under its plate below 860px, so the page holds the
// room of the plate's credit there as it does where the plate has a column of its own, from 860px.
// The number is written twice in the page's stylesheet, once for that column and once for the pages
// that go on. A plate import that raises the column's number and not the other leaves the part to
// move again by the difference, for the longest credits only, which no page of today may show: so
// the two are held together here.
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
  const column = Object.fromEntries(rooms('(min-width: 860px)'))
  const under = Object.fromEntries(rooms('(max-width: 859px)'))
  assert.deepEqual(under, {
    '.with-plate .bird-box:has(> .bird-side) > .hero': column['.with-plate .bird-box > .hero'],
  }, 'below 860px a page that goes on with the bird side holds the room the plate’s column has from 860px')
  assert.ok(under['.with-plate .bird-box:has(> .bird-side) > .hero'] > 100)
  assert.ok(column['.with-plate .bird-box > .hero'] >= column['.with-plate .hummingbird .bird-box > .hero'],
    'the room of a bird’s credit is enough for a hummingbird’s, so one rule holds it for either page')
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
  const service = (read('src/app/bird-side/bird-side.service.ts') + read('src/app/bird-side/bird-side.component.ts'))
    .replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  const asked = [...service.matchAll(/[`']((?:assets|media)\/[^`']+)[`']/g)].map(([, address]) => address).sort()
  assert.deepEqual(asked, [
    'assets/bird-side/${place.dataset.figure}.webp',
    'assets/bird-side/map-base.svg',
    'assets/bird-side/part.css',
    'assets/data/bird-side/${this.birds[scientificName]}.json',
  ])
})

// The browser tests of the part go over every bird in a test a bird. A hook for all the tests of a file
// (`beforeAll`, `afterAll` at the file's top) makes the runner hand that file's tests to its workers and to the
// workflow's shards in a few large pieces and not one by one, and those tests would then run one after the
// other in a few workers of a few shards. So the file has no such hook; one inside a `describe` is another matter.
// A browser test that needs the page a bird was handed over as asks the check for it (--pages). A page holds the
// lands of its map, so the pages of every bird together are as many megabytes as there are birds: a test is handed
// the pages it names, and the browser tests name them.
test('the check writes the passed pages that are asked for, each by its SHA-256, and none for a bird without a page', needsPython, () => {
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
