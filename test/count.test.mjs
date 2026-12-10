// The count without cookies (src/app/count.service.ts), as far as files can show it: where the
// count addresses stand, that the site loads nothing of the counter's, what the service's code
// touches, and the words the pages say about it.
//
// The addresses are two lines of src/index.html and stand nowhere else. Emptying the first
// switches the whole count off, Birdle's and its games' with it; filling the second switches page
// views by kind on.
// Either line is the whole change, so nothing here says which state ships: each line is held to
// being empty or the one address it is for, and the browser tests read the lines of the build
// they are run on (e2e/count-lines.ts).
// What is sent, and what a page then says, is held in a browser: src/app/count.service.spec.ts
// and e2e/count.spec.ts. The fixed names of the controls and of the screens are two lists of the
// service's, and the families (which one of the site's own things it was) are the lists of
// src/app/count-families.ts, each read from the site's data; this holds the templates, the code
// and the guide's tables to those lists, and each family's members to the data.
// Run with `npm run test:data`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { dailyStrings } from '../scripts/daily/list-strings.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = file => fs.readFileSync(path.join(root, file), 'utf8')

/** This site's own counter, which counts visits, Birdle and its games, and the one the sites share for page views by kind. */
const VISITS = 'https://navarog-wingsearch.goatcounter.com/count'
const VIEWS = 'https://navarog.goatcounter.com/count'
/** A host of the counter's: where it takes counts, and where it serves its own script from. */
const COUNTER_HOST = /goatcounter\.com|zgo\.at/i

/** Every file under a folder that is text a build or a test reads. */
const TEXT = /\.(ts|mjs|js|html|scss|css|json|webmanifest|txt|md|py|sh|yml|yaml|xml|svg)$/
function filesUnder(folder) {
  const found = []
  const walk = dir => {
    for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const file = `${dir}/${entry.name}`
      if (entry.isDirectory()) walk(file)
      else if (TEXT.test(entry.name)) found.push(file)
    }
  }
  walk(folder)
  return found.sort()
}

/** The lines of a page that hold a count address, as [name, address]. */
const countLines = html => [...html.matchAll(/<meta name="(count-[a-z]+)"([^>]*)>/g)]
  .map(([, name, rest]) => [name, (/\scontent="([^"]*)"/.exec(rest) || [, ''])[1]])

test('src/index.html has the two lines, once each: the visits address is this site\'s or empty, the views address the shared one or empty', () => {
  const lines = countLines(read('src/index.html'))
  assert.deepEqual(lines.map(([name]) => name), ['count-visits', 'count-views'])
  const [[, visits], [, views]] = lines
  assert.ok(['', VISITS].includes(visits),
    `count-visits is "${visits}": it is this site's own address, ${VISITS}, or empty, which switches the count off`)
  assert.ok(['', VIEWS].includes(views),
    `count-views is "${views}": it is ${VIEWS}, or empty while page views by kind are not counted`)
})

test('the count addresses stand in those two lines and nowhere else in what the site is built from', () => {
  const html = read('src/index.html')
  const set = countLines(html).filter(([, address]) => address).length
  assert.equal((html.match(new RegExp(COUNTER_HOST, 'gi')) || []).length, set,
    'src/index.html names a host of the counter outside its two lines')

  const built = [...filesUnder('src'), ...filesUnder('tools'), 'angular.json', 'ngsw-config.json', 'package.json']
  const named = built.filter(file => file !== 'src/index.html' && COUNTER_HOST.test(read(file)))
  assert.deepEqual(named, [], 'a host of the counter is named outside src/index.html: the address belongs in its two lines, '
    + 'which is what makes one line switch the count off')
})

// The count is one request the service makes. The counter's own script (count.js) is not on the
// site: it would read the address and the title, and it would be code from another host.
test('no page loads a script from another host, and nothing of the counter\'s own script is in the source', () => {
  const html = read('src/index.html')
  assert.deepEqual(html.match(/<script[^>]+src="(?:https?:)?\/\/[^"]*"/g) || [], [], 'src/index.html loads a script from another host')
  const marks = /data-goatcounter|goatcounter\.count|window\.goatcounter|count\.js/
  assert.deepEqual(filesUnder('src').filter(file => marks.test(read(file))), [])
})

// The browser tests show the same by what is sent and kept. This reads the code, for the day a
// line is added that a test's visit does not reach.
test('the service is the one place that sends a count, and its code touches no cookie, no storage and nothing of the address but the host', () => {
  const app = filesUnder('src/app').filter(file => file.endsWith('.ts') && !file.endsWith('.spec.ts'))
  const takers = app.filter(file => /inject\(COUNT_ADDRESSES\)/.test(read(file)))
  assert.deepEqual(takers, ['src/app/count.service.ts'], 'the count addresses are handed to the service alone')

  // The code without its comments and without the words it is given to show.
  const code = read('src/app/count.service.ts')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/([^:])\/\/ .*$/gm, '$1')
    .replace(/export const COUNT_WORDS = \{[\s\S]*?\n\}/, '')
    // The names of the controls and of the screens are words that are sent, not things the code touches.
    .replace(/export const CONTROL_NAMES = \[[\s\S]*?\n\] as const/, '')
    .replace(/export const VIEW_NAMES = \[[\s\S]*?\n\] as const/, '')
  assert.ok(code.includes('fetch(') && code.length > 2000, 'the service\'s code was read')
  // Where the code names a screen it names one of the list, in so many words.
  const views = [.../export const VIEW_NAMES = \[([\s\S]*?)\n\] as const/.exec(read('src/app/count.service.ts'))[1].matchAll(/'([^']*)'/g)]
    .map(([, name]) => name)
  const written = [...code.replace(/'birdle-[a-z-]+'|'no-(cors|store|referrer)'|'count-[a-z]+'/g, '').matchAll(/'([a-z]+(?:-[a-z]+)+)'/g)]
    .map(([, name]) => name)
  assert.deepEqual(written.filter(name => !views.includes(name)), [],
    'a name with a hyphen is written in the service outside its lists of controls and of screens and its names of a game')
  // A member's name is made by count-families.ts, from a list: the service puts none together but the kind of a card's page.
  assert.deepEqual([...code.matchAll(/`[^`]*\$\{[^`]*`/g)].map(([text]) => text).filter(text => /-/.test(text) && !/^`\$\{address\}/.test(text)),
    ['`birdle-try-${number}-${solved ? \'successful\' : \'unsuccessful\'}`', '`view-card-${named.kind}`', '`${SITE}-view-${kind}`'])

  const forbidden = ['cookie', 'localStorage', 'sessionStorage', 'indexedDB', 'caches', 'sendBeacon', 'XMLHttpRequest', 'createElement',
    'title', 'href', 'search', 'hash', 'userAgent', 'language', 'screen', 'innerWidth']
  const used = forbidden.filter(word => new RegExp(`\\b${word}\\b`).test(code))
  assert.deepEqual(used, [], 'the service names something it has no business with')

  // Of the page's own address: its host name, to tell the published site, and its origin, to tell
  // a visitor who came from this host. Of the page the visitor came from, `cameFrom` keeps the host.
  const ofLocation = [...new Set([...code.matchAll(/\blocation\.(\w+)/g)].map(([, name]) => name))].sort()
  assert.deepEqual(ofLocation, ['hostname', 'origin'])
  const ofDocument = [...new Set([...code.matchAll(/\bdocument\.(\w+)/g)].map(([, name]) => name))].sort()
  assert.deepEqual(ofDocument, ['addEventListener', 'querySelector', 'referrer', 'removeEventListener', 'visibilityState'])

  // The request: no cookie either way, and no Referer header.
  for (const option of ['credentials: \'omit\'', 'referrerPolicy: \'no-referrer\'', 'method: \'POST\'', 'mode: \'no-cors\''])
    assert.ok(code.includes(option), `the request is made with ${option}`)
})

// ---- the words ----

const { strings, retired, translations } = JSON.parse(read('scripts/count/strings.json'))
const [HEADING, VISITS_LINE, VIEWS_LINE, PUZZLE_LINE, CONTROLS_LINE, BIRDLE_LINE] = Object.keys(strings)
/** The heading the question has on a site that counts nothing without cookies: a row the sheets had before the count. */
const OLD_HEADING = 'May we count your visit?'
const LANGUAGES = fs.readdirSync(path.join(root, 'src/assets/data/i18n')).filter(name => name.endsWith('.json')).sort()
const other = language => JSON.parse(read(`src/assets/data/i18n/${language}`)).other

test('the app shows the strings of scripts/count/strings.json, letter for letter', () => {
  assert.equal(Object.keys(strings).length, 6)
  // A string in a TypeScript file has its apostrophe escaped.
  const source = file => read(file).replaceAll('\\\'', '\'')
  for (const text of [HEADING, VISITS_LINE, VIEWS_LINE, PUZZLE_LINE, CONTROLS_LINE])
    assert.ok(source('src/app/count.service.ts').includes(`'${text}'`), `count.service.ts shows: ${text}`)
  // Birdle's sentence is one of the puzzle's words, which are read as the page reads them.
  assert.ok(dailyStrings().includes(BIRDLE_LINE), `daily-words.ts shows: ${BIRDLE_LINE}`)
})

test('every string is a row of every language file', () => {
  assert.equal(LANGUAGES.length, 11)
  for (const language of LANGUAGES) {
    const missing = Object.keys(strings).filter(text => !(text in other(language)))
    assert.deepEqual(missing, [], `${language} has no row for these; run scripts/count/add-strings.py`)
  }
})

// A translation of these sentences is a statement to a visitor about what is counted. Whatever
// its wording, it keeps the names: who is asked about (Google Analytics), who counts without
// asking (GoatCounter), and that the last sentence is about Birdle. Birdle is a name and no row
// spells it (test/daily-words.test.mjs): the sentence has the place `{name}` for it, once, and
// the sentence about kinds of pages has no place at all.
test('a translation keeps the names of its sentence, and the sentence about visits promises nothing about pages or Birdle', () => {
  const NAMES = {
    [HEADING]: [/Google/], [VISITS_LINE]: [/GoatCounter/], [VIEWS_LINE]: [/^[^{}]*$/], [PUZZLE_LINE]: [/^[^{}]*\{name\}[^{}]*$/],
    [CONTROLS_LINE]: [/^[^{}]*$/], [BIRDLE_LINE]: [/^[^{}]*$/],
  }
  for (const text of [VIEWS_LINE, PUZZLE_LINE, CONTROLS_LINE, BIRDLE_LINE]) assert.match(text, NAMES[text][0])
  let translated = 0
  for (const language of LANGUAGES) {
    const rows = other(language)
    for (const [text, names] of Object.entries(NAMES)) {
      const { Translated } = rows[text]
      if (!Translated) continue
      translated++
      for (const name of names) assert.match(Translated, name, `${language}: ${text}`)
    }
    const visits = rows[VISITS_LINE].Translated
    if (visits) assert.doesNotMatch(visits, /Birdle|\{name\}/, `${language}: the sentence about visits`)
  }
  assert.ok(translated >= 18, `only ${translated} translations were looked at`)
})

// What the site sends of a game is a name for a guess, by its number and by whether it solved the
// puzzle, and a name for how a game ended. What the counter makes of a name it is sent again is
// the counter's own: it can count a visitor once for it. So the sentences say that guesses are
// counted, and none says that every one is.
test('no sentence about the count promises more than that something is counted: none says every guess or each guess', () => {
  const tooMuch = /\b(every|each|all)\s+(of\s+)?(the\s+|a\s+|your\s+)?(game's\s+)?(guess|guesses|try|tries|attempt)/i
  assert.match('each guess is counted', tooMuch)
  assert.match('Every guess of a game', tooMuch)
  assert.match('all your guesses', tooMuch)
  for (const text of Object.keys(strings)) assert.doesNotMatch(text, tooMuch, text)
  for (const text of [PUZZLE_LINE, BIRDLE_LINE]) {
    assert.match(text, /guess/, text)
    // No name the site sends holds the puzzle's number or a bird, and no sentence speaks of either as counted.
    assert.doesNotMatch(text, /puzzle's number|number of the puzzle/i, text)
  }
  assert.match(BIRDLE_LINE, /No bird, nothing typed/)
})

// Of the use of the site it sends names, each once for a page that is loaded: which control was
// used, which choice of a filter it was, which screen was drawn, which language the site is shown
// in and which card's page was drawn. No name says who a visitor is, and nothing typed is in any.
// So the sentence names buttons, filters, pages, the language and the cards that are opened, says
// what is never counted, and does not say that every button or each click is. It goes on from the
// sentence about Birdle before it, whose "are counted too" it shares.
test('the sentence about what is used names buttons, filters, pages, the language and the cards opened, says what never is counted, and promises no count of every button or each click', () => {
  for (const counted of ['buttons', 'filters', 'pages', 'language', 'cards opened']) assert.ok(CONTROLS_LINE.includes(counted), `the sentence names ${counted}`)
  assert.match(CONTROLS_LINE, /never who you are or what you type/)
  assert.match(CONTROLS_LINE, /^So are /)
  assert.match(PUZZLE_LINE, / are counted too\.$/, 'the sentence before it ends with what "So are" goes on from')
  // What the sentence before this one said is no longer true, and no sentence says it: a card's page is counted by the card's number.
  for (const text of Object.keys(strings)) assert.doesNotMatch(text, /which card you open/, text)
  const tooMuch = /\b(every|each|all)\b|how (often|many)/i
  assert.match('every button you press', tooMuch)
  assert.match('each click is counted', tooMuch)
  assert.doesNotMatch(CONTROLS_LINE, tooMuch)
  // It stands last in the question and in the footer, after the sentence about Birdle.
  const words = /export const COUNT_WORDS = \{([\s\S]*?)\n\}/.exec(read('src/app/count.service.ts'))[1]
  assert.deepEqual([...words.matchAll(/^\s*([a-z]+): '/gm)].map(([, key]) => key), ['heading', 'visits', 'views', 'puzzle', 'controls'])
})

// A sentence that is reworded gets a new key, and its old key leaves the sheets: its translations
// say what the site no longer says (that a game is counted at its start and its end, with the
// puzzle's number). scripts/count/add-strings.py takes the rows out; this holds what is built.
test('a sentence about the count that the site shows no more is in no language file, in no translation memory and nowhere in the app', () => {
  const gone = Object.keys(retired.strings)
  assert.equal(gone.length, 3)
  for (const text of gone) {
    assert.ok(!(text in strings), `listed as retired and as a string: ${text}`)
    assert.ok(retired.strings[text], `no reason for retiring: ${text}`)
    for (const language of LANGUAGES)
      assert.ok(!(text in other(language)), `${language} still has the row "${text}"; run scripts/count/add-strings.py`)
    for (const memory of fs.readdirSync(path.join(root, 'i18n/tm')).filter(name => name.endsWith('.jsonl')))
      assert.ok(!read(`i18n/tm/${memory}`).includes(JSON.stringify(text)), `i18n/tm/${memory} still has a line for "${text}"; run scripts/count/add-strings.py`)
    const escaped = text.replaceAll('\'', '\\\'')
    const shown = [...filesUnder('src/app'), ...filesUnder('e2e'), ...filesUnder('tools')]
      .filter(file => read(file).includes(text) || read(file).includes(escaped))
    assert.deepEqual(shown, [], `still written: ${text}`)
  }
})

test('the translations that came with the strings are in the language files, unless a translator has written another', () => {
  for (const [language, sentences] of Object.entries(translations)) {
    if (language === 'about') continue
    const rows = other(`${language}.json`)
    for (const [text, translation] of Object.entries(sentences))
      assert.ok(rows[text].Translated, `${language} shows this in English, though strings.json has "${translation}" for it: ${text}`)
  }
})

// One sentence of the cookie question is about Google Analytics and one about the count. The
// heading asks about the first alone while the second is switched on, and no sentence of either
// says that the count can be looked at by a visitor.
test('no sentence about the count offers a visitor a look at the numbers', () => {
  for (const text of Object.keys(strings))
    assert.doesNotMatch(text, /dashboard|statistics|public|see the|look at|view the/i, text)
})

// The question has one of two headings, by the first of the two lines. A browser test that finds
// it by a heading of its own passes on the build of one state and fails on the day a line is
// changed, and a test written against a site that counted nothing fails the day it meets this one
// (merge after merge of master brought such a test). e2e/count-lines.ts reads the lines of the
// build under test, and is the one file of the browser tests that writes the headings.
test('no browser test writes the cookie question\'s heading itself: each asks e2e/count-lines.ts for it', () => {
  const lines = read('e2e/count-lines.ts')
  for (const heading of [HEADING, OLD_HEADING])
    assert.ok(lines.includes(`'${heading}'`), `e2e/count-lines.ts holds the heading "${heading}"`)
  const own = filesUnder('e2e')
    .filter(file => /\.(ts|mjs)$/.test(file) && file !== 'e2e/count-lines.ts')
    .flatMap(file => read(file).split('\n')
      .map((text, at) => [HEADING, OLD_HEADING].some(heading => text.includes(heading)) ? `${file}:${at + 1}` : '')
      .filter(Boolean))
  assert.deepEqual(own, [], 'a browser test that names the heading itself: import QUESTION from e2e/count-lines.ts in its place')
})

// A translator reads i18n/README.md beside the sheet. The rows of the count have notes there, and
// two paragraphs: where Birdle's sentence stands and what it says, and that these rows say exactly
// what the site sends, promise no count of every guess and say nothing of who can see the counts. The strings tool writes the workbooks and the
// language files and not this file, so a merge that takes the whole folder from another branch
// takes the notes away without a word (one did).
test('i18n/README.md has a note for each row of the count, and tells translators to keep each fact and to say nothing of who sees the counts', () => {
  const lines = read('i18n/README.md').split('\n')
  const at = text => lines.findIndex(line => line.startsWith(`| ${text}|`))
  const note = text => at(text) < 0 ? '' : lines[at(text)].slice(`| ${text}|`.length).replace(/\|\s*$/, '').trim()
  const lost = 'a merge takes the workbooks and the language files from the other side, never this file'

  for (const text of [HEADING, VISITS_LINE, VIEWS_LINE, PUZZLE_LINE, CONTROLS_LINE])
    assert.ok(note(text), `i18n/README.md has no row with a note for "${text}": ${lost}`)
  assert.match(note(CONTROLS_LINE), /every button or each click/, 'the note of the sentence about the controls tells translators not to promise every button')
  assert.match(note(PUZZLE_LINE), /\{name\}/, 'the note of the sentence about Birdle tells translators to keep the place of its name')
  assert.match(note(PUZZLE_LINE), /`every guess` or `each guess`/, 'the note of the sentence about Birdle tells translators not to promise every guess')
  for (const text of Object.keys(retired.strings))
    assert.ok(!read('i18n/README.md').includes(text), `i18n/README.md still speaks of a row that is gone: "${text}"`)
  assert.match(note(OLD_HEADING), /counts nothing/,
    `the row of "${OLD_HEADING}" says that it is the heading of a site that counts nothing without cookies: ${lost}`)
  assert.equal(at(HEADING), at(OLD_HEADING) + 1,
    'the heading the published site shows is the row after the old heading, which is what the old heading\'s note says')

  const paragraphs = lines.filter(line => line && !line.startsWith('|'))
  assert.ok(paragraphs.some(line => line.includes(`\`${BIRDLE_LINE}\``)),
    `i18n/README.md has no paragraph that names Birdle's sentence about the count, "${BIRDLE_LINE}": ${lost}`)
  const facts = paragraphs.find(line => line.includes(`\`${HEADING}\``) && /say exactly what the site sends/.test(line))
  assert.ok(facts, `i18n/README.md has no paragraph that says the rows of the count say exactly what the site sends: ${lost}`)
  assert.match(facts, /nothing of who can see the counts/,
    'that paragraph tells translators that the rows say nothing of who can see the counts, and that a translation should not either')
  assert.match(facts, /`every guess` or `each guess`/,
    'that paragraph tells translators that no row says every guess or each guess, and that a translation should not either')
})

// ---- the names ----

// The fixed names are two lists of the service's: `CONTROL_NAMES`, a control a visitor uses, and
// `VIEW_NAMES`, a screen that is drawn. A template says a control's name with `appCount="…"`, and
// the code says it with `count.used('…')`. The compiler holds the code to the list's type; it does
// not look at a template's attribute while the templates are not checked strictly, and the service
// sends nothing for a string that is no name. So this reads every template and every file of code,
// and holds each name that is written to the list and the list to the names that are written.
//
// A family says which one of the site's own things it was: the food of the row of foods, the card
// whose page is drawn. Its members are a list of src/app/count-families.ts, read there from the
// site's data. This reads the same data by itself, and holds the guide's table of the families,
// the members a template writes out and the lists that are written in code to it.
const service = read('src/app/count.service.ts')
const listOf = name => [...new RegExp(`export const ${name} = \\[([\\s\\S]*?)\\n\\] as const`).exec(service)[1].matchAll(/^\s*'([^']*)',$/gm)]
  .map(([, written]) => written)
const CONTROLS = listOf('CONTROL_NAMES')
const VIEW_NAMES = listOf('VIEW_NAMES')
const appFiles = filesUnder('src/app').concat(filesUnder('src/ai-pack'))
const templates = appFiles.filter(file => file.endsWith('.html'))
const codeFiles = appFiles.filter(file => file.endsWith('.ts') && !file.endsWith('.spec.ts'))
/** Every name a template hands the directive, as [file, line, name, the line's text]. */
const inTemplates = templates.flatMap(file => read(file).split('\n')
  .flatMap((text, at) => [...text.matchAll(/\bappCount="([^"]*)"/g)].map(([, name]) => [file, at + 1, name, text])))
/** Every name the code hands the service, as [file, line, name]: a call of `used(` with a string, or with two to choose from. */
const inCode = codeFiles.filter(file => file !== 'src/app/count.directive.ts' && file !== 'src/app/count.service.ts')
  .flatMap(file => read(file).split('\n').flatMap((text, at) => [...text.matchAll(/\.used\(([^)]*)\)/g)]
    .flatMap(([, handed]) => [...handed.matchAll(/'([^']*)'/g)].map(([, name]) => [file, at + 1, name]))))

// ---- the families, from the data ----

const json = file => JSON.parse(read(file))
/** A member as a name says it: small letters, digits and hyphens. The app's own rule is `said` in count-families.ts. */
const said = member => String(member).replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
/** The search form as a first visit shows it: an object written out in view-address.ts, read here as the object it is. */
const query = new Function(`return (${/export const defaultQuery = \(\): SearchQuery => \((\{[\s\S]*?\n\})\)/.exec(read('src/app/store/view-address.ts'))[1]})`)()
/** The parts about a bird the site serves: the ids of their sections, and the places the row of names at their top leads to. */
const parts = fs.readdirSync(path.join(root, 'src/assets/data/bird-side')).filter(name => name.endsWith('.json') && name !== 'index.json')
  .map(name => json(`src/assets/data/bird-side/${name}`).part)
const inOrder = found => [...new Set(found.flat())]
const SECTIONS = inOrder(parts.map(part => [...part.matchAll(/<section[^>]*\bid="([^"]+)"/g)].map(([, id]) => id)))
const JUMPS = inOrder(parts.map(part => [...(/<nav[^>]*class="[^"]*\bsx-jump\b[^"]*"[\s\S]*?<\/nav>/.exec(part)?.[0] ?? '').matchAll(/href="#([^"]+)"/g)]
  .map(([, id]) => id)))
const ids = file => json(file).map(card => card.id)
/** Each family's members as the site's data has them, in the data's order, and where that is. */
const FAMILIES = {
  'filter-power': [Object.keys(query.colors), 'the keys of `colors` in `defaultQuery()` of `src/app/store/view-address.ts`'],
  'filter-food': [Object.keys(query.food), 'the keys of `food` in `defaultQuery()` of `src/app/store/view-address.ts`'],
  'filter-nest': [Object.keys(query.nest), 'the keys of `nest` in `defaultQuery()` of `src/app/store/view-address.ts`'],
  'filter-beak': [Object.keys(query.beak), 'the keys of `beak` in `defaultQuery()` of `src/app/store/view-address.ts`'],
  'filter-expansions': [Object.keys(query.expansion), 'the keys of `expansion` in `defaultQuery()` of `src/app/store/view-address.ts`'],
  'filter-packs': [Object.keys(query.promoPack), 'the keys of `promoPack` in `defaultQuery()` of `src/app/store/view-address.ts`'],
  'filter-card-kinds': [Object.keys(query.stats).filter(key => typeof query.stats[key] === 'boolean' && key !== 'rulings'),
    'the switches of `stats` in `defaultQuery()` of `src/app/store/view-address.ts` that a count chip has'],
  'filter-habitats': [Object.keys(query.stats.habitat), 'the keys of `stats.habitat` in `defaultQuery()` of `src/app/store/view-address.ts`'],
  'bonus-filter': [ids('src/assets/data/bonus.json'), '`id` in `src/assets/data/bonus.json`'],
  'bird-part-jump': [JUMPS, 'the sections the row of names leads to in the files of `src/assets/data/bird-side/`'],
  'bird-part-box': [SECTIONS, 'the ids of the sections in the files of `src/assets/data/bird-side/`'],
  'bird-map-switched': [[.../export type View = ([^\n]*)/.exec(read('src/app/bird-sightings/map-frame.ts'))[1].matchAll(/'([^']*)'/g)].map(([, view]) => view),
    'the type `View` of `src/app/bird-sightings/map-frame.ts`'],
  'search-typed': [['text', 'names', 'sentence', 'nothing'], '`SEARCH_KINDS` in `src/app/count-families.ts`'],
  'view-card-bird': [ids('src/assets/data/master.json'), '`id` in `src/assets/data/master.json`'],
  'view-card-hummingbird': [ids('src/assets/data/hummingbirds.json'), '`id` in `src/assets/data/hummingbirds.json`'],
  'view-card-bonus': [ids('src/assets/data/bonus.json'), '`id` in `src/assets/data/bonus.json`'],
  'language-shown': [json('i18n/languages.json').map(language => language.code), '`code` in `i18n/languages.json`'],
}
const membersOf = family => FAMILIES[family][0].map(said)
/** The one family whose members are sent without a fixed name before them. */
const SHOWN_IN = 'language-shown'
/** The families whose member is a card's number. */
const OF_CARDS = ['bonus-filter', 'view-card-bird', 'view-card-hummingbird', 'view-card-bonus']
/** Every name the site can send beside the two paths and the names of a game. */
const EVERY_MEMBER = Object.keys(FAMILIES).flatMap(family => membersOf(family).map(member => `${family}-${member}`))

test('the fixed names are two lists of the service\'s: small letters and hyphens, no digit, no name twice, and fewer than sixty controls', () => {
  assert.ok(CONTROLS.length > 0 && VIEW_NAMES.length > 0, 'the lists were read')
  assert.equal(service.split('CONTROL_NAMES = [').length, 2, 'the service has one list of control names')
  assert.equal(service.split('VIEW_NAMES = [').length, 2, 'the service has one list of the names of screens')
  for (const name of [...CONTROLS, ...VIEW_NAMES]) assert.match(name, /^[a-z]+(-[a-z]+)+$/, name)
  assert.equal(new Set([...CONTROLS, ...VIEW_NAMES]).size, CONTROLS.length + VIEW_NAMES.length, 'a name stands twice in the lists')
  assert.ok(CONTROLS.length < 60, `${CONTROLS.length} names of controls: the list is to stay under sixty`)
  for (const name of VIEW_NAMES) assert.match(name, /^view-/, `${name}: a screen's name begins with view-`)
  for (const name of CONTROLS) assert.doesNotMatch(name, /^view-/, `${name}: a control's name does not begin with view-`)
  // The type a template or a component can hand over is made from the list, and the method takes that type,
  // with a member of the control's own family and of no other.
  assert.match(service, /export type ControlName = typeof CONTROL_NAMES\[number\]/)
  assert.match(service, /export type ViewName = typeof VIEW_NAMES\[number\]/)
  assert.match(service, /\n  used<Control extends ControlName>\(control: Control, member\?: Control extends Family \? Members\[Control\] : never\) \{/)
  // No fixed name is a name the service sends of a game or of a page at the views address.
  for (const name of [...CONTROLS, ...VIEW_NAMES]) assert.doesNotMatch(name, /^birdle-(try|out-of-tries|gave-up)|^wingsearch-/, name)
})

test('every name a template or a component hands over is a name of the list, written out, and every name of the list is handed over by one', () => {
  for (const [file, line, name] of [...inTemplates, ...inCode])
    assert.ok(CONTROLS.includes(name), `${file}:${line} hands over "${name}", which is no name of the service's list`)
  const handedOver = new Set([...inTemplates, ...inCode].map(([, , name]) => name))
  assert.deepEqual(CONTROLS.filter(name => !handedOver.has(name)), [], 'names of the list that no template and no component hands over')

  // A name is written where it is handed over: a binding or a value put together in code could be any string.
  for (const file of templates)
    assert.doesNotMatch(read(file), /\[appCount\]|\[attr\.appCount\]|appCount="[^"]*\{\{/, `${file} binds appCount: write the name as plain text`)
  const counted = templates.flatMap(file => read(file).match(/\bappCount\b/g) ?? []).length
  assert.equal(counted, inTemplates.length, 'an appCount in a template that is not followed by a name in quotes')
  // In code the name is written out, alone or as one of two to choose from. What may follow it is a
  // value the code has from the site's data: a variable or a call, never a string, written or put together.
  for (const file of codeFiles.filter(file => file !== 'src/app/count.service.ts' && file !== 'src/app/count.directive.ts'))
    for (const [whole, handed] of read(file).matchAll(/\.used\((.*)\)\s*$/gm))
      assert.match(handed, /^'[a-z-]+'(, [\w.]+(\([\w.,() ]*\))?)?$|^[^?']+\? '[a-z-]+' : '[a-z-]+'$/,
        `${file} hands the count something that is not a name written out and a value of the site's own: ${whole}`)
  // The directive hands over its two inputs, and is the one place that does so for a template.
  const directive = read('src/app/count.directive.ts')
  assert.match(directive, /@Input\(\{ required: true \}\) appCount: ControlName/)
  assert.match(directive, /@Input\(\) countOf: unknown/)
  assert.deepEqual([...directive.matchAll(/\.used\(([^)]*)\)/g)].map(([, handed]) => handed), ['this.appCount', 'this.appCount, this.countOf as never'])
})

// A name is sent once for a page load. Where a template puts one name on several elements, each of
// them is held to the name only by a press that is the name's first use after a load: pressed
// after another of them, an element that has lost the name, or has another's, sends nothing either
// way. So every such template stands here, with the number of its elements that carry the name and
// the browser test that presses each of them after a load of its own. An element that joins one of
// them, or a template that becomes one, fails here. This test cannot see a press, so the list is
// changed by whoever has made that test press the element too.
// The two of the bonus field are one press: the list hears that a card was picked and the option
// says which card it was, so a pick is both, and the test picks a card after a load of its own
// and holds the field's name and, after it, the card's number.
const SEVERAL_OF_ONE_NAME = [
  ['src/app/daily/daily-page.component.html', 'birdle-sheet', 2, 'three buttons that open a sheet each say the sheet'],
  ['src/app/fan-art/fan-art.component.html', 'link-source', 3, 'every link to a source that shares its template with another'],
  ['src/app/page-plate/page-plate.component.html', 'link-source', 3, 'every link to a source that shares its template with another'],
  ['src/app/plates/plate-credits-dialog.component.html', 'link-source', 3, 'every link to a source that shares its template with another'],
  ['src/app/ruling-finder/ruling-finder.component.html', 'card-link', 3, 'every link to a card on the rules question page says the link'],
  ['src/app/search/search.component.html', 'bonus-filter', 2, 'a bonus card that is picked as a filter says which, by its number', 'e2e/count-usage.spec.ts'],
  ['src/app/stats/stats.component.html', 'filter-card-kinds', 3, 'the handles of the sliders, the count chips and the sets'],
  ['src/app/stats/stats.component.html', 'filter-habitats', 3, 'the handles of the sliders, the count chips and the sets'],
]
test('a template that puts one name on several elements is one of a list, and a browser test presses each of its elements after a load of its own', () => {
  const elements = new Map()
  for (const [file, , name] of inTemplates) elements.set(`${file} ${name}`, (elements.get(`${file} ${name}`) ?? 0) + 1)
  const several = [...elements].filter(([, count]) => count > 1).map(([at, count]) => [...at.split(' '), count]).sort()
  assert.deepEqual(several, SEVERAL_OF_ONE_NAME.map(([file, name, count]) => [file, name, count]),
    'the templates that put one name on several elements, each with the number of those elements: '
    + 'press an element that is new here after a page load of its own in e2e/count-controls.spec.ts, and then change this list')
  const spec = read('e2e/count-controls.spec.ts')
  for (const [file, name, , title, tests = 'e2e/count-controls.spec.ts'] of SEVERAL_OF_ONE_NAME)
    assert.ok(read(tests).includes(title), `${tests} has no test "${title} …", which is to press each element of ${file} that says ${name}`)
  // The test of the links tries as many links as those three templates have.
  const links = SEVERAL_OF_ONE_NAME.filter(([, name]) => name === 'link-source').reduce((sum, [, , count]) => sum + count, 0)
  const kinds = /const kinds: \[string, number, \(\) => Promise<unknown>\]\[\] = \[\n([\s\S]*?)\n {4}\]\n/.exec(spec)
  assert.ok(kinds, 'the test of the links has its list of kinds')
  assert.equal(kinds[1].split('\n').filter(line => /^ {6}\['/.test(line)).length, links, 'the kinds of link the test presses, against the links of the three templates')
})

// What a control's element holds is a visitor's: the words typed into a field, the card a tile
// shows, the address of a link. The directive reads the kind of element it stands on, to know what
// using it is, and nothing else of it.
test('the directive reads nothing of its element but the kind of element it is', () => {
  const code = read('src/app/count.directive.ts').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  assert.deepEqual([...new Set([...code.matchAll(/\bthis\.host\.(\w+)/g)].map(([, name]) => name))].sort(),
    ['addEventListener', 'removeEventListener', 'tagName'])
  const forbidden = ['value', 'textContent', 'innerText', 'innerHTML', 'href', 'title', 'dataset', 'getAttribute', 'id', 'className', 'target',
    'location', 'cookie', 'localStorage', 'sessionStorage', 'document', 'window', 'event']
  assert.deepEqual(forbidden.filter(word => new RegExp(`\\b${word}\\b`).test(code)), [], 'the directive names something it has no business with')
})

// ---- which one: the members ----

test('a family is a fixed name and the values the site\'s data has for it: the lists of count-families.ts are the data\'s', () => {
  const families = read('src/app/count-families.ts')
  const written = name => [...new RegExp(`export const ${name} = \\[([\\s\\S]*?)\\] as const`).exec(families)[1].matchAll(/'([^']*)'/g)].map(([, value]) => value)
  // The lists that are written out in code, each against where the site keeps the thing.
  assert.deepEqual(written('PART_SECTIONS'), SECTIONS, 'the sections of a bird\'s part, against the ids the birds\' files give their sections')
  assert.deepEqual(SECTIONS.filter(section => section !== 'sources'), JUMPS, 'the row of names leads to every section but the sources')
  assert.match(families, /export const JUMP_SECTIONS = PART_SECTIONS\.filter\(section => section !== 'sources'\)/)
  assert.deepEqual(written('MAP_VIEWS'), FAMILIES['bird-map-switched'][0], 'the views of a bird\'s two maps, against the frame\'s own type')
  assert.deepEqual(written('CARD_KINDS'), FAMILIES['filter-card-kinds'][0], 'the kinds of card a count chip switches, against the query\'s switches')
  assert.deepEqual(written('SEARCH_KINDS'), FAMILIES['search-typed'][0])
  // The others are read from the data where they are used, by these words.
  for (const from of ['Object.keys(query.colors)', 'Object.keys(query.food)', 'Object.keys(query.nest)', 'Object.keys(query.beak)',
    'Object.keys(query.expansion)', 'Object.keys(query.promoPack)', 'Object.keys(query.stats.habitat)', 'numbers(BonusCards)',
    'numbers(birdCards)', 'numbers(HummingbirdCards)', 'LANGUAGE_CODES'])
    assert.ok(families.includes(from), `count-families.ts reads its members from ${from}`)
  // The families, in the file's order, are the ones this test has the data for.
  const listed = [.../const VALUES: [^\n]*= \{([\s\S]*?)\n\}/.exec(families)[1].matchAll(/^\s*'([a-z-]+)': \(\) =>/gm)].map(([, family]) => family)
  assert.deepEqual(listed, Object.keys(FAMILIES))
  // Each adds to a fixed name, which is its total. The language's has none: every page load shows one.
  for (const family of listed)
    assert.equal([...CONTROLS, ...VIEW_NAMES].includes(family), family !== SHOWN_IN, `${family}: a family's name is a fixed name of the lists`)
  // What kind of search a typed text came to is read from what the list shows, and of the text only whether there is any.
  const search = read('src/app/count-search.ts').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  assert.deepEqual([...search.matchAll(/\bquery\b[?.\w]*(\(\))?/g)].map(([text]) => text).filter(text => text !== 'query'), ['query?.main?.trim()'])
  // The file reads nothing of the browser or of the visitor.
  const code = families.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  const forbidden = ['window', 'document', 'location', 'navigator', 'cookie', 'localStorage', 'sessionStorage', 'fetch', 'value', 'textContent', 'href']
  assert.deepEqual(forbidden.filter(word => new RegExp(`\\b${word}\\b`).test(code)), [], 'count-families.ts names something it has no business with')
})

test('a member\'s name is small letters, digits and hyphens after its family\'s name, a digit only in a card\'s number, and no name stands twice', () => {
  for (const family of Object.keys(FAMILIES)) {
    assert.ok(membersOf(family).length > 0, `${family} has members`)
    for (const member of membersOf(family))
      assert.match(member, OF_CARDS.includes(family) ? /^[1-9][0-9]{0,3}$/ : family === SHOWN_IN ? /^[a-z]{2}$/ : /^[a-z]+(-[a-z]+)*$/, `${family}-${member}`)
    assert.equal(new Set(membersOf(family)).size, membersOf(family).length, `${family}: two values of the data are said the same way`)
  }
  const all = [...CONTROLS, ...VIEW_NAMES, ...EVERY_MEMBER]
  assert.deepEqual(all.filter((name, at) => all.indexOf(name) !== at), [], 'a member\'s name that is also a fixed name, or another member\'s')
})

// A template hands a member over beside the control's name: `countOf`, as a value the template has
// from the component's own lists (`[countOf]="button.food"`) or written out (`countOf="birds"`).
// Never a text put together, and never on a control that has no family.
test('a template hands a member over on a control that has a family, as a value of the site\'s own: written out or a plain path, never put together', () => {
  const handed = templates.flatMap(file => read(file).split('\n').flatMap((text, at) =>
    [...text.matchAll(/(\[countOf\]|\bcountOf)="([^"]*)"/g)].map(([, how, value]) => ({ file, line: at + 1, text, bound: how === '[countOf]', value }))))
  assert.ok(handed.length >= 10, 'the templates that hand a member over were read')
  assert.equal(templates.flatMap(file => read(file).match(/\bcountOf\b/g) ?? []).length, handed.length, 'a countOf that is not followed by a value in quotes')
  for (const { file, line, text, bound, value } of handed) {
    const control = /\bappCount="([^"]*)"/.exec(text)?.[1]
    assert.ok(control, `${file}:${line} hands a member over on a line that names no control: write countOf beside appCount`)
    assert.ok(FAMILIES[control], `${file}:${line} hands a member over with ${control}, which has no family`)
    if (bound) assert.match(value, /^[A-Za-z_]\w*(\.[A-Za-z_]\w*)*$/, `${file}:${line} puts a member together: ${value}`)
    else assert.ok(FAMILIES[control][0].includes(value), `${file}:${line} writes out "${value}", which the data does not have for ${control}`)
  }
  // Every value the chips write out, between them: a chip for each kind of card and each habitat.
  for (const family of ['filter-card-kinds', 'filter-habitats'])
    assert.deepEqual(handed.filter(({ text, bound }) => !bound && text.includes(`appCount="${family}"`)).map(({ value }) => value).sort(),
      [...FAMILIES[family][0]].sort(), `the chips of ${family}`)
  // A control that has a family says its member wherever a template hands the control over. Two do not:
  // the search field, whose member is what the typing came to (count-search.ts), and the list of the
  // bonus field, whose options say it.
  const without = inTemplates.filter(([, , name, text]) => FAMILIES[name] && !/\bcountOf\b/.test(text)).map(([file, , name, text]) =>
    `${file} ${name} ${/<([\w-]+)/.exec(text)?.[1] ?? ''}`)
  assert.deepEqual(without, ['src/app/search/search.component.html search-typed input', 'src/app/search/search.component.html bonus-filter mat-autocomplete'])
})

test('the app tells the count what is drawn and which language the site is shown in from two places, and nothing of an address but a card\'s number', () => {
  const shell = read('src/app/app.component.ts')
  assert.deepEqual([...shell.matchAll(/this\.count\.drawn\(([^\n]*)\)\n/g)].map(([, handed]) => handed),
    ['pageKind(opened), cardNumber(opened)', 'pageKind(event.urlAfterRedirects), cardNumber(event.urlAfterRedirects)'])
  const drawn = codeFiles.filter(file => /\.drawn\(/.test(read(file)) && file !== 'src/app/count.service.ts')
  assert.deepEqual(drawn, ['src/app/app.component.ts'])
  const shown = codeFiles.filter(file => /\.shownIn\(/.test(read(file)) && file !== 'src/app/count.service.ts')
  assert.deepEqual(shown, ['src/app/count-shown.ts'])
  assert.match(read('src/app/app.module.ts'), /provideAppInitializer\(\(\) => inject\(CountShown\)\.follow\(\)\)/, 'the app starts CountShown')
  // The number is read from the address as digits after /card/, and from nothing else of it: what the
  // router takes for a parameter of that segment (`;x=1`) is read past and not read.
  assert.ok(read('src/app/count-families.ts').includes("/^\\/card\\/([1-9][0-9]{0,5})(?:;[^/?#]*)?(?:[?#]|$)/.exec(url || '')?.[1]"),
    'count-families.ts reads a card\'s number as the digits after /card/')
})

// ---- the guide's tables ----

// The guide has three tables of the names: the controls (what sends each, on which page, in which
// file), the screens, and the families with their members. They are what a reader of the counter's
// numbers goes by, so each is its list, name for name and in the list's order.
const guide = read('CLAUDE.md')
const guideFrom = guide.indexOf('\n### The count without cookies\n')
const guidePart = guide.slice(guideFrom, guide.indexOf('\n### ', guideFrom + 5))
/** The rows of the table whose first heading is this, as cells. */
const tableOf = heading => {
  const lines = guidePart.split('\n')
  const at = lines.findIndex(line => line.startsWith(`| ${heading} |`))
  assert.ok(at >= 0, `the guide has a table that begins with "${heading}"`)
  const rows = []
  for (let next = at + 2; next < lines.length && lines[next].startsWith('|'); next++)
    rows.push(lines[next].split('|').slice(1, -1).map(cell => cell.trim()))
  return rows
}
const plain = cell => cell.replaceAll('`', '')

test('the guide\'s table of the controls is the list, name for name, and each row names a file that hands the name over', () => {
  assert.ok(guideFrom > 0 && guidePart.length > 1000, 'the guide has the part "The count without cookies"')
  const rows = tableOf('Name')
  assert.deepEqual(rows.map(([name]) => plain(name)), CONTROLS, 'the names of the guide\'s table, in its order, against the service\'s list')
  for (const [name, control, where, files] of rows) {
    assert.ok(control.length > 10 && where.length > 3, `the row of ${name} says what sends it and where`)
    const named = [...files.matchAll(/`([^`]+)`/g)].map(([, file]) => file)
    assert.ok(named.length > 0, `the row of ${name} names a file`)
    for (const file of named) {
      assert.ok(fs.existsSync(path.join(root, file)), `the row of ${name} names ${file}, which is no file`)
      assert.ok([...inTemplates, ...inCode].some(([at, , handed]) => at === file && handed === plain(name)), `${file} does not hand over ${name}`)
    }
    const every = [...new Set([...inTemplates, ...inCode].filter(([, , handed]) => handed === plain(name)).map(([file]) => file))].sort()
    assert.deepEqual([...named].sort(), every, `the files that hand over ${name}`)
  }
  assert.match(guidePart, new RegExp(`\\b${CONTROLS.length} names\\b`), 'the guide says how many names the list of controls has')
})

test('the guide\'s table of the screens is the list of their names, name for name', () => {
  const rows = tableOf('Screen')
  assert.deepEqual(rows.map(([name]) => plain(name)), VIEW_NAMES)
  for (const [name, drawn, reached] of rows)
    assert.ok(drawn.length > 10 && reached.length > 10, `the row of ${name} says what is drawn and how it is reached`)
})

// A row of the table of families: the names as a pattern (`filter-food-<food>`), how many members
// and, where they are few, each written out, where the members come from, and the fixed name that
// is the family's total. The numbers and the members are the data's.
test('the guide\'s table of the families has each family\'s members as the data has them, how many, where they come from and their total', () => {
  const rows = tableOf('Names')
  assert.deepEqual(rows.map(([names]) => /^`([a-z-]+)-<[a-z' ]+>`$/.exec(names)?.[1]), Object.keys(FAMILIES), 'the families of the guide\'s table, in the order of count-families.ts')
  for (const [names, members, from, total] of rows) {
    const family = /^`([a-z-]+)-</.exec(names)[1]
    const [values, where] = FAMILIES[family]
    assert.equal(Number(/^(\d+)\b/.exec(members)?.[1]), values.length, `${family}: the guide says how many members the data has`)
    const written = [...members.matchAll(/`([^`]+)`/g)].map(([, member]) => member)
    if (values.length <= 12) assert.deepEqual(written, membersOf(family), `${family}: the members the guide writes out, against the data`)
    else assert.deepEqual(written, [], `${family}: its members are too many to write out`)
    assert.equal(from, where.replace(/^./, first => first.toUpperCase()), `${family}: where the members come from`)
    assert.equal(plain(total).split(/[ ,]/)[0], family === SHOWN_IN ? '/' : family, `${family}: the total of a family is its fixed name`)
  }
})

// Every name the site can send for a use, made here from the two lists and from the data, stands
// in exactly one row of the guide's three tables: a fixed name in its own row, a member's name in
// its family's row, where the row writes the member out or says that it is a card's number.
test('every name the site can send for a use stands in exactly one row of the guide\'s tables', () => {
  const fixed = [...tableOf('Name'), ...tableOf('Screen')].map(([name]) => plain(name))
  const families = tableOf('Names').map(([names, members]) => {
    const family = /^`([a-z-]+)-</.exec(names)[1]
    const written = [...members.matchAll(/`([^`]+)`/g)].map(([, member]) => member)
    // A row that writes its members out holds exactly those; a row of cards holds a number the card data has.
    return written.length ? written.map(member => `${family}-${member}`) : membersOf(family).map(member => `${family}-${member}`)
  })
  const all = [...CONTROLS, ...VIEW_NAMES, ...EVERY_MEMBER]
  assert.ok(all.length > 900, `${all.length} names were made`)
  for (const name of all) {
    const rows = fixed.filter(row => row === name).length + families.filter(row => row.includes(name)).length
    assert.equal(rows, 1, `${name} stands in ${rows} rows of the guide's tables`)
  }
  // And the tables hold no name that cannot be sent.
  assert.deepEqual([...fixed, ...families.flat()].filter(name => !all.includes(name)), [])
  // The guide says how many there are of each, from the same lists.
  assert.match(guidePart, new RegExp(`\\b${VIEW_NAMES.length} names of screens\\b`))
  assert.match(guidePart, new RegExp(`\\b${Object.keys(FAMILIES).length} families\\b`))
})

// The front README tells a reader of the repository what is counted. It said, while a control had
// one name and nothing beside it, that a name tells no card and not the language that was picked,
// and that a row of buttons has one name whichever button was pressed; each of the three stopped
// being true when a second name came to say which one it was. So every name the README gives as an
// example is one the site can send, it gives one of each kind, and it says none of the three.
test('the front README names what is counted with names the site can send, one of each kind, and no longer says that a name tells no card and no language', () => {
  const front = read('README.md')
  const from = front.indexOf('Every visit to the published site is counted without cookies')
  const to = front.indexOf('Google Analytics is separate')
  assert.ok(from > 0 && to > from, 'the front README has its paragraphs about the count, up to the one about Google Analytics')
  const about = front.slice(from, to)
  const sendable = [...CONTROLS, ...VIEW_NAMES, ...EVERY_MEMBER]
  // The names of use are in the paragraphs from the one about the controls on; the names of a game of Birdle stand before them.
  const used = about.indexOf('Which controls get used is counted too')
  assert.ok(used > 0, 'the front README has its paragraph about the controls')
  const examples = [...about.slice(used).matchAll(/`((?:filter|card|link|view|language|search|bird|bonus|rules|birdle-link|birdle-sheet|birdle-hint|birdle-share)[a-z0-9-]*)`/g)]
    .map(([, name]) => name)
  assert.ok(examples.length >= 8, `the front README gives ${examples.length} names as examples`)
  for (const name of examples) assert.ok(sendable.includes(name), `the front README gives \`${name}\` as a name, and the site sends no such name`)
  const kinds = {
    'a control': name => CONTROLS.includes(name),
    'which button of a row': name => EVERY_MEMBER.includes(name) && /^filter-/.test(name),
    'a screen': name => VIEW_NAMES.includes(name),
    'a card by its number': name => /^view-card-[a-z]+-\d+$/.test(name),
    'the language': name => name.startsWith(`${SHOWN_IN}-`),
  }
  for (const [kind, is] of Object.entries(kinds)) assert.ok(examples.some(is), `the front README gives no name of ${kind}`)
  for (const untrue of [/\bno card\b/, /not which card/, /not the language that was picked/, /whichever button was pressed/, /which control it was and nothing else/])
    assert.doesNotMatch(about, untrue, 'the front README says of the names what was true before a second name said which one it was')
  // What it still says a name never holds is what the guide says.
  assert.match(about, /No name holds anything that was typed, a ruling, a value a slider was set to or a link's address/)
})
