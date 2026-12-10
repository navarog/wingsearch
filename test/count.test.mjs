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
// and e2e/count.spec.ts. Run with `npm run test:data`.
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
  assert.ok(code.includes('fetch(') && code.length > 2000, 'the service\'s code was read')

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
const [HEADING, VISITS_LINE, VIEWS_LINE, PUZZLE_LINE, BIRDLE_LINE] = Object.keys(strings)
/** The heading the question has on a site that counts nothing without cookies: a row the sheets had before the count. */
const OLD_HEADING = 'May we count your visit?'
const LANGUAGES = fs.readdirSync(path.join(root, 'src/assets/data/i18n')).filter(name => name.endsWith('.json')).sort()
const other = language => JSON.parse(read(`src/assets/data/i18n/${language}`)).other

test('the app shows the strings of scripts/count/strings.json, letter for letter', () => {
  assert.equal(Object.keys(strings).length, 5)
  // A string in a TypeScript file has its apostrophe escaped.
  const source = file => read(file).replaceAll('\\\'', '\'')
  for (const text of [HEADING, VISITS_LINE, VIEWS_LINE, PUZZLE_LINE])
    assert.ok(source('src/app/count.service.ts').includes(`'${text}'`), `count.service.ts shows: ${text}`)
  // Birdle's sentence is one of the puzzle's words, which are read as the page reads them.
  assert.ok(dailyStrings().includes(BIRDLE_LINE), `daily-words.ts shows: ${BIRDLE_LINE}`)
})

test('every string is a row of every language file', () => {
  assert.equal(LANGUAGES.length, JSON.parse(read('i18n/languages.json')).length - 1, 'a language file for every language of the list but English')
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
    [HEADING]: [/Google/], [VISITS_LINE]: [/GoatCounter/], [VIEWS_LINE]: [/^[^{}]*$/], [PUZZLE_LINE]: [/^[^{}]*\{name\}[^{}]*$/], [BIRDLE_LINE]: [/^[^{}]*$/],
  }
  for (const text of [VIEWS_LINE, PUZZLE_LINE, BIRDLE_LINE]) assert.match(text, NAMES[text][0])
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

// A sentence that is reworded gets a new key, and its old key leaves the sheets: its translations
// say what the site no longer says (that a game is counted at its start and its end, with the
// puzzle's number). scripts/count/add-strings.py takes the rows out; this holds what is built.
test('a sentence about the count that the site shows no more is in no language file, in no translation memory and nowhere in the app', () => {
  const gone = Object.keys(retired.strings)
  assert.equal(gone.length, 2)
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

  for (const text of [HEADING, VISITS_LINE, VIEWS_LINE, PUZZLE_LINE])
    assert.ok(note(text), `i18n/README.md has no row with a note for "${text}": ${lost}`)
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
