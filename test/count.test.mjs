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
const [HEADING, VISITS_LINE, VIEWS_LINE, PUZZLE_LINE, BIRDLE_LINE, FOOTER_LINE, MORE] = Object.keys(strings)
/** The line the question has on a site that counts nothing without cookies: a row the sheets had before the count. */
const OLD_HEADING = 'May we count your visit?'
const LANGUAGES = fs.readdirSync(path.join(root, 'src/assets/data/i18n')).filter(name => name.endsWith('.json')).sort()
const other = language => JSON.parse(read(`src/assets/data/i18n/${language}`)).other

// The question's one line, the footer's one line and its link are what a page shows. The three
// sentences about what is counted stand in the service too, and no page draws them at present:
// the README's part says them (below).
test('the app holds the strings of scripts/count/strings.json, letter for letter', () => {
  assert.equal(Object.keys(strings).length, 7)
  // A string in a TypeScript file has its apostrophe escaped.
  const source = file => read(file).replaceAll('\\\'', '\'')
  for (const text of [HEADING, VISITS_LINE, VIEWS_LINE, PUZZLE_LINE, FOOTER_LINE, MORE])
    assert.ok(source('src/app/count.service.ts').includes(`'${text}'`), `count.service.ts holds: ${text}`)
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
// no other of these rows has a place at all.
test('a translation keeps the names of its sentence, and the sentence about visits promises nothing about pages or Birdle', () => {
  const NO_PLACE = /^[^{}]*$/
  const NAMES = {
    [HEADING]: [/Google/, NO_PLACE], [VISITS_LINE]: [/GoatCounter/], [VIEWS_LINE]: [NO_PLACE], [PUZZLE_LINE]: [/^[^{}]*\{name\}[^{}]*$/],
    [BIRDLE_LINE]: [NO_PLACE], [FOOTER_LINE]: [/GoatCounter/, NO_PLACE], [MORE]: [NO_PLACE],
  }
  for (const text of Object.keys(NAMES))
    for (const name of NAMES[text]) assert.match(text, name)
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
  assert.ok(translated >= 36, `only ${translated} translations were looked at`)
})

// The question is one line and two buttons. It asks about Google Analytics and says nothing of the
// count without cookies: the footer names the counter, in a line of its own. So the question's
// line names the counter in no language, on a site that counts and on one that does not.
test('the cookie question\'s one line does not name the counter without cookies, in English or in any translation', () => {
  const counter = /goat\s*counter/i
  let looked = 0
  for (const text of [HEADING, OLD_HEADING]) {
    assert.doesNotMatch(text, counter)
    assert.ok(text.length <= 40, `the question's line is one short line: "${text}" has ${text.length} characters`)
    for (const language of LANGUAGES) {
      const { Translated } = other(language)[text]
      if (!Translated) continue
      looked++
      assert.doesNotMatch(Translated, counter, `${language}: ${text}`)
    }
  }
  assert.ok(looked >= 18, `only ${looked} translations were looked at`)

  // And the template draws that line, the two choices and nothing else that holds words.
  const template = read('src/app/consent/consent.component.html').replace(/<!--[\s\S]*?-->/g, '')
  assert.deepEqual([...template.matchAll(/<([a-z][a-z-]*)/g)].map(([, tag]) => tag), ['mat-card', 'strong', 'div', 'button', 'button'])
  assert.doesNotMatch(template, counter)
  assert.doesNotMatch(read('src/app/consent/consent.component.scss'), /url\(/, 'the question draws no picture')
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

// The cookie question asks about Google Analytics alone, the footer says that visits are counted,
// and neither they nor the sentences the README says for them say that the count can be looked at
// by a visitor.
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

  for (const text of [HEADING, VISITS_LINE, VIEWS_LINE, PUZZLE_LINE, FOOTER_LINE, MORE])
    assert.ok(note(text), `i18n/README.md has no row with a note for "${text}": ${lost}`)
  // A translator is told which rows a page shows: the three sentences about what is counted are
  // shown by none while the footer has its one line and the README says the rest.
  const drawn = read('src/app/app.component.html') + read('src/app/consent/consent.component.html') + read('src/app/consent/consent.component.ts')
  for (const [text, key] of [[VISITS_LINE, 'visits'], [VIEWS_LINE, 'views'], [PUZZLE_LINE, 'puzzle']])
    assert.equal(/no page shows this sentence at present/i.test(note(text)), !new RegExp(`\\b(countLines|COUNT_WORDS\\.${key}|countWords\\.${key})\\b`).test(drawn),
      `the note of "${text}" says that no page shows the sentence exactly while the question and the footer do not draw it`)
  assert.match(note(HEADING), /do not name GoatCounter/, 'the note of the question\'s line tells translators not to name the counter in it')
  assert.match(note(PUZZLE_LINE), /\{name\}/, 'the note of the sentence about Birdle tells translators to keep the place of its name')
  assert.match(note(PUZZLE_LINE), /`every guess` or `each guess`/, 'the note of the sentence about Birdle tells translators not to promise every guess')
  for (const text of Object.keys(retired.strings))
    assert.ok(!read('i18n/README.md').includes(text), `i18n/README.md still speaks of a row that is gone: "${text}"`)
  assert.match(note(OLD_HEADING), /counts nothing/,
    `the row of "${OLD_HEADING}" says that it is the heading of a site that counts nothing without cookies: ${lost}`)
  assert.equal(at(HEADING), at(OLD_HEADING) + 1,
    'the line the published site shows is the row after the old line, which is what the old line\'s note says')
  assert.equal(at(MORE), at(FOOTER_LINE) + 1,
    'the words of the footer\'s link are the row after the footer\'s line, which is what the line\'s note says')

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

// ---- the README ----

// The cookie question is one line and the footer has one short line, so neither says what is
// counted. The footer's link leads to the part of the README that does, and that part says
// everything the question and the footer said before they were short: each of the three sentences
// about the count word for word, what Google Analytics counts after a yes, that nothing is asked
// of Google before an answer or after a no, and that the settings are kept in cookies either way.
// It says each once.
const WHAT_ADDRESS = 'https://github.com/navarog/wingsearch#what-is-counted'
/** What the question said under its line until it was one line: what a yes turns on, and what is kept either way. */
const AFTER_A_YES = 'If you accept, Google Analytics counts visits and which features get used.'
const EITHER_WAY = 'Your language and expansion settings are kept in cookies on this device either way.'

/** The fragment GitHub gives a heading: small letters, a hyphen for each space, nothing for what is neither a letter, a digit nor a hyphen. */
const anchor = heading => heading.trim().toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, '').replaceAll(' ', '-')

test('the footer\'s link leads to the part of the README that has its words as its heading', () => {
  assert.equal(anchor('What is counted'), 'what-is-counted')
  assert.equal(anchor('Feature request and bug report'), 'feature-request-and-bug-report')

  const headings = read('README.md').split('\n').filter(line => /^#{1,6} /.test(line)).map(line => line.replace(/^#+ /, ''))
  assert.equal(headings.filter(heading => heading === MORE).length, 1, `README.md has one part with the heading "${MORE}"`)
  assert.equal(headings.filter(heading => anchor(heading) === anchor(MORE)).length, 1, 'no other heading of README.md has the same address')
  assert.equal(WHAT_ADDRESS, `https://github.com/navarog/wingsearch#${anchor(MORE)}`)

  // The address is written in the footer's template, as the footer's other links are, and opens
  // as they do: a tab of its own that is told nothing of the page it came from.
  const footer = read('src/app/app.component.html')
  const links = [...footer.matchAll(/<a\b[^>]*>/g)].map(([link]) => link).filter(link => link.includes('countWords.more'))
  assert.equal(links.length, 1, 'the footer has one link with the words "What is counted"')
  assert.ok(links[0].includes(`href="${WHAT_ADDRESS}"`), `the link leads to ${WHAT_ADDRESS}: ${links[0]}`)
  assert.ok(links[0].includes('target="_blank"') && links[0].includes('rel="noopener noreferrer"'), `the link opens a tab of its own: ${links[0]}`)
  assert.ok(!/appAnalyticsEvent/.test(links[0]), 'the link sends no event: it is no part of what is counted')
  // The browser tests read the link's address from one place, and it is this one.
  assert.ok(read('e2e/count-lines.ts').includes(`'${WHAT_ADDRESS}'`), 'e2e/count-lines.ts holds the same address')
  // No other file of the app writes it, and the question has no link at all.
  assert.deepEqual(filesUnder('src/app').filter(file => read(file).includes('#what-is-counted') && !file.endsWith('.spec.ts')), ['src/app/app.component.html'])
  assert.doesNotMatch(read('src/app/consent/consent.component.html'), /<a\b|href/)
})

test('the README\'s part "What is counted" says everything the question and the footer said, each once', () => {
  const readme = read('README.md')
  const from = readme.indexOf(`\n## ${MORE}\n`)
  assert.ok(from >= 0, `README.md has the part "## ${MORE}"`)
  const rest = readme.slice(from + 1)
  const part = rest.slice(0, rest.indexOf('\n## ', 1) < 0 ? undefined : rest.indexOf('\n## ', 1))
  const times = (text, where) => where.split(text).length - 1

  const said = [
    [VISITS_LINE, 'what is counted of every visit'],
    [VIEWS_LINE, 'that the kind of page is counted'],
    [PUZZLE_LINE.replace('{name}', 'Birdle'), 'what is counted of Birdle'],
    [AFTER_A_YES, 'what Google Analytics counts after a yes'],
    [EITHER_WAY, 'that the language and expansion settings are kept in cookies either way'],
    [FOOTER_LINE, 'the footer\'s line'],
    [HEADING, 'the question\'s line'],
    [OLD_HEADING, 'the question\'s line on a copy that counts nothing'],
  ]
  for (const [sentence, what] of said) {
    assert.equal(times(sentence, part), 1, `the part says ${what} once, word for word: "${sentence}"`)
    assert.equal(times(sentence, readme), 1, `README.md says ${what} in that part and nowhere else: "${sentence}"`)
  }
  // The three sentences about the count are the app's own, which the test above holds to
  // scripts/count/strings.json: the README cannot drift from what the site would say.
  for (const sentence of [VISITS_LINE, VIEWS_LINE, PUZZLE_LINE])
    assert.ok(read('src/app/count.service.ts').replaceAll('\\\'', '\'').includes(`'${sentence}'`), sentence)

  // Nothing is asked of Google before an answer or after a no, said once.
  const google = part.split(/(?<=[.:])\s+/).filter(sentence => /nothing is requested from Google/i.test(sentence))
  assert.equal(google.length, 1, 'one sentence of the part says that nothing is requested from Google')
  assert.match(google[0], /until you have answered/i, 'before an answer')
  assert.match(google[0], /after you decline/i, 'after a no')
  assert.equal(times('requested from Google', readme), 1, 'README.md says it nowhere else')

  // It promises no more of a guess than the pages do, and offers no look at the numbers.
  assert.doesNotMatch(part, /\b(every|each|all)\s+(of\s+)?(the\s+|a\s+|your\s+)?(game's\s+)?(guess|guesses|try|tries|attempt)/i)
  assert.doesNotMatch(part, /dashboard|statistics page|see the (numbers|counts)/i)
  // The part is a document and cannot follow the two lines as the pages do. It names the two
  // switches and says what an empty line means, so that it is true of a build with a line emptied
  // and either line is still the whole change: nothing here holds the part to the state of the lines.
  for (const name of ['count-visits', 'count-views']) assert.ok(part.includes(`\`${name}\``), `the part names the line ${name}`)
  assert.match(part, /where a line is empty, what it switches is not counted/, 'the part says what an empty line means for what it lists')
  // No host of the counter's is written there: the addresses stand in the two lines of src/index.html.
  assert.doesNotMatch(readme, COUNTER_HOST)
})
