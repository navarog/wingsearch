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
    // The names of the controls, of the screens and of what a page can meet are words that are sent, not things the code touches.
    .replace(/export const CONTROL_NAMES = \[[\s\S]*?\n\] as const/, '')
    .replace(/export const VIEW_NAMES = \[[\s\S]*?\n\] as const/, '')
    .replace(/export const STATE_NAMES = \[[\s\S]*?\n\] as const/, '')
  assert.ok(code.includes('fetch(') && code.length > 2000, 'the service\'s code was read')
  // Where the code names a screen or what a page met it names one of the two lists, in so many
  // words, or one of the three families whose members are sent alone (count-families.ts, `MET`).
  const fixed = ['VIEW_NAMES', 'STATE_NAMES'].flatMap(list =>
    [...new RegExp(`export const ${list} = \\[([\\s\\S]*?)\\n\\] as const`).exec(read('src/app/count.service.ts'))[1].matchAll(/'([^']*)'/g)]
      .map(([, name]) => name))
  const alone = [.../export const MET = \[([^\]]*)\] as const/.exec(read('src/app/count-families.ts'))[1].matchAll(/'([^']*)'/g)].map(([, name]) => name)
  const written = [...code.replace(/'birdle-[a-z-]+'|'no-(cors|store|referrer)'|'count-[a-z]+'/g, '').matchAll(/'([a-z]+(?:-[a-z]+)+)'/g)]
    .map(([, name]) => name)
  assert.deepEqual(written.filter(name => !fixed.includes(name) && !alone.includes(name)), [],
    'a name with a hyphen is written in the service outside its lists of controls, of screens and of states and its names of a game')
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
  // Of the window it hears three things, and reads nothing of what it is handed with them: that
  // the site was installed, and an error or a rejected promise that nothing caught. It asks one
  // media query, whether the page is shown by the installed app, and of the browser two marks.
  assert.deepEqual([...code.matchAll(/\bwindow\.addEventListener(?:\?\.)?\('(\w+)', (\([^)]*\)) =>/g)].map(([, heard, handed]) => `${heard} ${handed}`),
    ['appinstalled ()', 'error ()', 'unhandledrejection ()'])
  assert.deepEqual([...code.matchAll(/\bmatchMedia\('([^']*)'\)/g)].map(([, asked]) => asked), ['(display-mode: standalone)'])
  assert.deepEqual([...new Set([...code.matchAll(/\bnavigator\.(\w+)/g)].map(([, name]) => name))].sort(), ['standalone', 'webdriver'])

  // The request: no cookie either way, and no Referer header.
  for (const option of ['credentials: \'omit\'', 'referrerPolicy: \'no-referrer\'', 'method: \'POST\'', 'mode: \'no-cors\''])
    assert.ok(code.includes(option), `the request is made with ${option}`)
})

// ---- the words ----

const { strings, retired, translations } = JSON.parse(read('scripts/count/strings.json'))
const [VISITS_LINE, VIEWS_LINE, PUZZLE_LINE, BIRDLE_LINE, FOOTER_LINE, MORE] = Object.keys(strings)
/** What the cookie question said, which the site asked until a change asked on 12 Dec 2026: its two lines, its two choices, the footer's way back to it and the paragraph it once had. */
const QUESTION_ROWS = ['May Google Analytics count your visit?', 'May we count your visit?', 'Accept', 'Decline', 'Cookie settings',
  'If you accept, Google Analytics counts visits and which features get used. Your language and expansion settings are kept in cookies on this device either way.']
const LANGUAGES = fs.readdirSync(path.join(root, 'src/assets/data/i18n')).filter(name => name.endsWith('.json')).sort()
const other = language => JSON.parse(read(`src/assets/data/i18n/${language}`)).other

// The footer's one line and its link are what a page shows. The three
// sentences about what is counted stand in the service too, and no page draws them at present:
// the README's part says them (below).
test('the app holds the strings of scripts/count/strings.json, letter for letter', () => {
  assert.equal(Object.keys(strings).length, 6)
  // A string in a TypeScript file has its apostrophe escaped.
  const source = file => read(file).replaceAll('\\\'', '\'')
  for (const text of [VISITS_LINE, VIEWS_LINE, PUZZLE_LINE, FOOTER_LINE, MORE])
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
// its wording, it keeps the names: who counts without
// asking (GoatCounter), and that the last sentence is about Birdle. Birdle is a name and no row
// spells it (test/daily-words.test.mjs): the sentence has the place `{name}` for it, once, and
// no other of these rows has a place at all.
test('a translation keeps the names of its sentence, and the sentence about visits promises nothing about pages or Birdle', () => {
  const NO_PLACE = /^[^{}]*$/
  const NAMES = {
    [VISITS_LINE]: [/GoatCounter/], [VIEWS_LINE]: [NO_PLACE], [PUZZLE_LINE]: [/^[^{}]*\{name\}[^{}]*$/],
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
  assert.ok(translated >= 27, `only ${translated} translations were looked at`)
})

// The site asks no question: the count without cookies is not asked about, and nothing else on the
// site counts. What the question said is retired, row for row (the test of the retired rows below
// holds the language files to that), and no template or component draws a question, one of its
// two choices or the footer's way back to it.
test('nothing asks: the cookie question\'s rows are retired, and no file of the app draws a question, a choice or "Cookie settings"', () => {
  for (const row of QUESTION_ROWS) assert.ok(row in retired.strings, `scripts/count/strings.json lists as retired: ${row}`)
  assert.ok(!fs.existsSync(path.join(root, 'src/app/consent')), 'the folder of the question, src/app/consent, is gone')
  const draws = /app-consent|\bConsentComponent\b|cookie-settings|appWords="(Accept|Decline|Cookie settings)"|'(Accept|Decline|Cookie settings)'/
  assert.match('<button type="button" appWords="Accept"></button>', draws)
  assert.match('<app-consent></app-consent>', draws)
  assert.match('<button type="button" class="cookie-settings" appWords="Cookie settings"></button>', draws)
  const app = filesUnder('src/app').filter(file => !file.endsWith('.spec.ts'))
  assert.ok(app.length > 200, 'the files of the app were read')
  assert.deepEqual(app.filter(file => draws.test(read(file))), [], 'files of the app that draw the question, a choice or the way back to it')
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
// in, which card's page was drawn, and what a page met: an error, a visit from the installed app.
// No name says who a visitor is, and nothing typed is in any.
// No page says so: the footer has one short line. The part "What is
// counted" of the README says it, in the last line of its list, and that line is held here word
// for word. It names buttons, filters, pages, the language, the cards that are opened, errors and
// visits from the installed app, says what is never counted, and does not say that every button
// or each click is. (It named the first five until the count was told of an error and of the
// installed app: a list of what is counted that left those two out was no longer the whole list.) It goes on from the
// sentence about Birdle before it, whose "are counted too" it shares.
const USE_LINE = 'So are buttons, filters, pages, language, cards opened, errors and visits from the installed app, never who you are or what you type.'
test('the sentence about what is used is the README\'s alone: it names buttons, filters, pages, the language, the cards opened, errors and the installed app, says what never is counted, and promises no count of every button or each click', () => {
  for (const counted of ['buttons', 'filters', 'pages', 'language', 'cards opened', 'errors', 'the installed app'])
    assert.ok(USE_LINE.includes(counted), `the sentence names ${counted}`)
  assert.match(USE_LINE, /never who you are or what you type/)
  assert.match(USE_LINE, /^So are /)
  assert.match(PUZZLE_LINE, / are counted too\.$/, 'the sentence before it ends with what "So are" goes on from')
  assert.doesNotMatch(USE_LINE, /[{}]/, 'the sentence has no place to fill')
  // What an earlier sentence said is no longer true, and no sentence says it: a card's page is counted by the card's number.
  for (const text of [...Object.keys(strings), USE_LINE]) assert.doesNotMatch(text, /which card you open/, text)
  const tooMuch = /\b(every|each|all)\b|how (often|many)/i
  assert.match('every button you press', tooMuch)
  assert.match('each click is counted', tooMuch)
  assert.doesNotMatch(USE_LINE, tooMuch)

  // The README's list of what is counted for every visitor is the three sentences the service
  // holds and then this one, a line each, in that order.
  const readme = read('README.md')
  const part = readme.slice(readme.indexOf('\n## What is counted\n'))
  const list = part.slice(part.indexOf('**Counted for every visitor'), part.indexOf('**No Google Analytics.**'))
  assert.deepEqual(list.split('\n').filter(line => line.startsWith('- ')).map(line => line.slice(2)),
    [VISITS_LINE, VIEWS_LINE, PUZZLE_LINE.replace('{name}', 'Birdle'), USE_LINE])

  // No page draws it and it is no row of the sheets: the service's words are
  // the three sentences, the footer's line and its link, and no file of the app, of the browser
  // tests or of the build's tools, no language file and no translation memory holds the sentence.
  const words = /export const COUNT_WORDS = \{([\s\S]*?)\n\}/.exec(read('src/app/count.service.ts'))[1]
  assert.deepEqual([...words.matchAll(/^\s*([a-z]+): '/gm)].map(([, key]) => key), ['visits', 'views', 'puzzle', 'footer', 'more'])
  assert.ok(!(USE_LINE in strings) && !(USE_LINE in retired.strings), 'scripts/count/strings.json does not list the sentence')
  const written = [...filesUnder('src/app'), ...filesUnder('e2e'), ...filesUnder('tools')].filter(file => read(file).includes(USE_LINE))
  assert.deepEqual(written, [], 'files that write the sentence')
  for (const language of LANGUAGES) assert.ok(!(USE_LINE in other(language)), `${language} has a row for the sentence`)
  for (const memory of fs.readdirSync(path.join(root, 'i18n/tm')).filter(name => name.endsWith('.jsonl')))
    assert.ok(!read(`i18n/tm/${memory}`).includes(JSON.stringify(USE_LINE)), `i18n/tm/${memory} has a line for the sentence`)
  // The footer's line draws no sentence about what is counted.
  const drawn = read('src/app/app.component.html')
  assert.doesNotMatch(drawn, /\bcountLines\b/, 'the footer draws no sentence of countLines()')
})

// A sentence that is reworded gets a new key, and its old key leaves the sheets: its translations
// say what the site no longer says (that a game is counted at its start and its end, with the
// puzzle's number). So does a row of the cookie question, which the site asked until a change asked
// on 12 Dec 2026. scripts/count/add-strings.py takes the rows out; this holds what is built.
test('a sentence about the count that the site shows no more is in no language file, in no translation memory and nowhere in the app', () => {
  const gone = Object.keys(retired.strings)
  assert.equal(gone.length, 9)
  for (const text of gone) {
    assert.ok(!(text in strings), `listed as retired and as a string: ${text}`)
    assert.ok(retired.strings[text], `no reason for retiring: ${text}`)
    for (const language of LANGUAGES)
      assert.ok(!(text in other(language)), `${language} still has the row "${text}"; run scripts/count/add-strings.py`)
    for (const memory of fs.readdirSync(path.join(root, 'i18n/tm')).filter(name => name.endsWith('.jsonl')))
      assert.ok(!read(`i18n/tm/${memory}`).includes(JSON.stringify(text)), `i18n/tm/${memory} still has a line for "${text}"; run scripts/count/add-strings.py`)
    // A row of a word or two ("Accept") is also a part of other words, and the browser tests name it as a button that must not
    // be there: the app is held to drawing none of those by the test above, by what a template hands the lookup.
    if (text.split(' ').length < 3) continue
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

// The footer says that visits are counted, and neither it nor the sentences the README says for
// it say that the count can be looked at by a visitor.
test('no sentence about the count offers a visitor a look at the numbers', () => {
  for (const text of Object.keys(strings))
    assert.doesNotMatch(text, /dashboard|statistics|public|see the|look at|view the/i, text)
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

  for (const text of [VISITS_LINE, VIEWS_LINE, PUZZLE_LINE, FOOTER_LINE, MORE])
    assert.ok(note(text), `i18n/README.md has no row with a note for "${text}": ${lost}`)
  // A translator is told which rows a page shows: the three sentences about what is counted are
  // shown by none while the footer has its one line and the README says the rest.
  const drawn = read('src/app/app.component.html')
  for (const [text, key] of [[VISITS_LINE, 'visits'], [VIEWS_LINE, 'views'], [PUZZLE_LINE, 'puzzle']])
    assert.equal(/no page shows this sentence at present/i.test(note(text)), !new RegExp(`\\b(countLines|COUNT_WORDS\\.${key}|countWords\\.${key})\\b`).test(drawn),
      `the note of "${text}" says that no page shows the sentence exactly while the footer does not draw it`)
  assert.match(note(PUZZLE_LINE), /\{name\}/, 'the note of the sentence about Birdle tells translators to keep the place of its name')
  assert.match(note(PUZZLE_LINE), /`every guess` or `each guess`/, 'the note of the sentence about Birdle tells translators not to promise every guess')
  for (const text of Object.keys(retired.strings))
    assert.ok(!read('i18n/README.md').includes(text), `i18n/README.md still speaks of a row that is gone: "${text}"`)
  for (const row of QUESTION_ROWS) assert.equal(at(row), -1, `i18n/README.md still has a row for "${row}", which the sheets have no more`)
  assert.equal(at(MORE), at(FOOTER_LINE) + 1,
    'the words of the footer\'s link are the row after the footer\'s line, which is what the line\'s note says')

  const paragraphs = lines.filter(line => line && !line.startsWith('|'))
  assert.ok(paragraphs.some(line => line.includes(`\`${BIRDLE_LINE}\``)),
    `i18n/README.md has no paragraph that names Birdle's sentence about the count, "${BIRDLE_LINE}": ${lost}`)
  const facts = paragraphs.find(line => line.includes(`\`${FOOTER_LINE}\``) && /say exactly what the site sends/.test(line))
  assert.ok(facts, `i18n/README.md has no paragraph that says the rows of the count say exactly what the site sends: ${lost}`)
  assert.match(facts, /nothing of who can see the counts/,
    'that paragraph tells translators that the rows say nothing of who can see the counts, and that a translation should not either')
  assert.match(facts, /`every guess` or `each guess`/,
    'that paragraph tells translators that no row says every guess or each guess, and that a translation should not either')
})

// ---- the README ----

// The footer has one short line, so it does not say what is counted. Its link leads to the part
// of the README that does. That part says each of the three sentences about the count word for
// word and the sentence about what is used, each once; that the site does not use Google
// Analytics, and what becomes of what a browser still holds of it and of the question the site
// once asked; and what the site keeps on a device, which is the list the browser test of the
// walks is held to (e2e/kept-on-device.json), sentence for sentence.
const WHAT_ADDRESS = 'https://github.com/navarog/wingsearch#what-is-counted'
/** Everything the site keeps on a device: the one list, which e2e/kept-on-device.spec.ts walks the built site against. */
const KEPT = JSON.parse(read('e2e/kept-on-device.json')).kept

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
  // The browser tests read the link's address from one place, and it is this one.
  assert.ok(read('e2e/count-lines.ts').includes(`'${WHAT_ADDRESS}'`), 'e2e/count-lines.ts holds the same address')
  // No other file of the app writes it.
  assert.deepEqual(filesUnder('src/app').filter(file => read(file).includes('#what-is-counted') && !file.endsWith('.spec.ts')), ['src/app/app.component.html'])
})

test('the README\'s part "What is counted" says what is counted, each sentence once, that the site does not use Google Analytics, and what the site keeps on a device, which is the list the walks are held to', () => {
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
    [USE_LINE, 'what is counted of the use of the site'],
    [FOOTER_LINE, 'the footer\'s line'],
  ]
  for (const [sentence, what] of said) {
    assert.equal(times(sentence, part), 1, `the part says ${what} once, word for word: "${sentence}"`)
    assert.equal(times(sentence, readme), 1, `README.md says ${what} in that part and nowhere else: "${sentence}"`)
  }
  // The three sentences about the count are the app's own, which the test above holds to
  // scripts/count/strings.json: the README cannot drift from what the site would say.
  for (const sentence of [VISITS_LINE, VIEWS_LINE, PUZZLE_LINE])
    assert.ok(read('src/app/count.service.ts').replaceAll('\\\'', '\'').includes(`'${sentence}'`), sentence)

  // The part quotes nothing of the question the site asked until a change asked on 12 Dec 2026, and has no paragraph about a yes.
  for (const row of QUESTION_ROWS.filter(row => row.split(' ').length > 2)) assert.ok(!readme.includes(row), `README.md still quotes the question: "${row}"`)
  assert.doesNotMatch(part, /Counted only after a yes|if you accept|until you have answered|after you decline|"Cookie settings"/i)

  // Google Analytics is named in one paragraph: the site does not use it, since what was asked on
  // 12 Dec 2026, and a browser that still holds its cookies or an answer to the question has them
  // removed at its next visit (src/app/left-behind.spec.ts and e2e/returning-visitor.spec.ts hold
  // the removing; test/no-analytics.test.mjs and the guard of e2e/fixtures.ts that it is not used).
  const google = part.split('\n').filter(line => /Google/.test(line))
  assert.equal(google.length, 1, 'one paragraph of the part names Google')
  assert.match(google[0], /^\*\*No Google Analytics\.\*\* The site does not use Google Analytics, and asks no question about cookies\./)
  assert.match(google[0], /asked on 12 Dec 2026/, 'the paragraph says since when')
  assert.match(google[0], /has them removed at its next visit\.$/, 'the paragraph says what becomes of what a browser still holds')
  assert.equal(times('Google Analytics', readme), times('Google Analytics', google[0]), 'README.md names Google Analytics in that paragraph and nowhere else')
  // No sentence of the part says more than a test holds: none says what is never done.
  assert.doesNotMatch(part, /\bwe never\b|\bno tracking\b|\bnot tracked\b|\bdoes not track\b/i)

  // What is kept on a device is the list's sentences, in the list's order, and no other line: the
  // browser test of the walks fails on a cookie, a stored key, a cache or a worker that the list
  // lacks, so a change that keeps something new is red until the list, and with it this part, says it.
  const kept = part.slice(part.indexOf('**Kept on your device.**'), part.indexOf('The rest of this part is what exactly is sent.'))
  assert.ok(kept.length > 200, 'the part has its paragraph "Kept on your device", before the sentence that leads on to what is sent')
  const sentences = KEPT.map(({ readme }) => readme).filter(Boolean)
  assert.deepEqual(kept.split('\n').filter(line => line.startsWith('- ')).map(line => line.slice(2)), sentences,
    'the lines of "Kept on your device", against the `readme` sentences of e2e/kept-on-device.json')
  // Each cookie and each stored entry of the list has a sentence of its own that names it; only a cache has none, and the
  // sentence about the site's own files names the caches.
  for (const { kind, fits, readme } of KEPT) {
    if (kind === 'cache') { assert.equal(readme, null, `${fits}: a cache has no sentence of its own`); continue }
    const named = [...readme.matchAll(/`([^`]+)`/g)].map(([, name]) => name.replace('<set>', 'core'))
    if (kind === 'service worker') assert.match(readme, /its service worker, and copies of the site's files in the browser's caches\.$/)
    else assert.ok(named.some(name => new RegExp(fits).test(name)), `the sentence of ${kind} ${fits} names what is kept: ${readme}`)
  }
  assert.deepEqual([...new Set(KEPT.map(({ kind }) => kind))], ['cookie', 'localStorage', 'service worker', 'cache', 'sessionStorage'], 'the kinds of thing the list has')
  // A visit without a pick sets no cookie (e2e/kept-on-device.spec.ts and e2e/kept-from-the-pick.spec.ts hold it).
  assert.match(kept, /^\*\*Kept on your device\.\*\* A visit on which you pick nothing sets no cookie\./)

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

// ---- the names ----

// The fixed names are three lists of the service's: `CONTROL_NAMES`, a control a visitor uses,
// `VIEW_NAMES`, a screen that is drawn, and `STATE_NAMES`, what a page can meet without a press
// (an empty list, an error, a plate on a bird's page). A template says a control's name with
// `appCount="…"`, and the code says it with `count.used('…')`. The compiler holds the code to the list's type; it does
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
const STATES = listOf('STATE_NAMES')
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
const sectionsOf = part => [...part.matchAll(/<section[^>]*\bid="([^"]+)"/g)].map(([, id]) => id)
const leadsOf = part => [...(/<nav[^>]*class="[^"]*\bsx-jump\b[^"]*"[\s\S]*?<\/nav>/.exec(part)?.[0] ?? '').matchAll(/href="#([^"]+)"/g)]
  .map(([, id]) => id)
const SECTIONS = inOrder(parts.map(sectionsOf))
// A page's row of names has no name for a part that the page shows as not written, so no one page's row gives the
// order: the places the rows lead to are taken together, in the order of the sections, and a place that is no
// section comes after them. The test of the families holds each page's row to its own page's sections.
const LED_TO = inOrder(parts.map(leadsOf))
const JUMPS = [...SECTIONS.filter(section => LED_TO.includes(section)), ...LED_TO.filter(place => !SECTIONS.includes(place))]
const ids = file => json(file).map(card => card.id)
/** The pills under the fields of a typed range, each by its fixed label, as the table of typed-range.ts writes them. */
const pillsOf = range => {
  const table = new RegExp(`\\n {4}${range}: \\[\\n([\\s\\S]*?)\\n {4}\\],`).exec(read('src/app/store/typed-range.ts'))
  assert.ok(table, `src/app/store/typed-range.ts has a table of the pills of ${range}`)
  return [...table[1].matchAll(/label: '([^']*)'/g)].map(([, label]) => label)
}
/** The families whose member is a pill's fixed label, which has the numbers of the pill's range in it. */
const OF_PILLS = ['filter-points', 'filter-wingspan']
/** Each family's members as the site's data has them, in the data's order, and where that is. */
const FAMILIES = {
  'filter-power': [Object.keys(query.colors), 'the keys of `colors` in `defaultQuery()` of `src/app/store/view-address.ts`'],
  'filter-food': [Object.keys(query.food), 'the keys of `food` in `defaultQuery()` of `src/app/store/view-address.ts`'],
  'filter-nest': [Object.keys(query.nest), 'the keys of `nest` in `defaultQuery()` of `src/app/store/view-address.ts`'],
  'filter-beak': [[...Object.keys(query.beak), 'neither'],
    'the keys of `beak` in `defaultQuery()` of `src/app/store/view-address.ts`, and `BEAK_NEITHER` in `src/app/count-families.ts` for a beak that points neither way'],
  'filter-points': [pillsOf('points'), 'the labels of the pills of the points in `RANGE_PILLS` of `src/app/store/typed-range.ts`'],
  'filter-wingspan': [[...pillsOf('wingspan'), 'flightless'],
    'the labels of the pills of the wingspan in `RANGE_PILLS` of `src/app/store/typed-range.ts`, and `FLIGHTLESS_PRESSED` there for the button of the flightless birds'],
  'filter-expansions': [Object.keys(query.expansion), 'the keys of `expansion` in `defaultQuery()` of `src/app/store/view-address.ts`'],
  'filter-packs': [Object.keys(query.promoPack), 'the keys of `promoPack` in `defaultQuery()` of `src/app/store/view-address.ts`'],
  'filter-card-kinds': [Object.keys(query.stats).filter(key => typeof query.stats[key] === 'boolean' && key !== 'rulings'),
    'the switches of `stats` in `defaultQuery()` of `src/app/store/view-address.ts` that a tile of the card kinds has'],
  'filter-habitats': [Object.keys(query.stats.habitat), 'the keys of `stats.habitat` in `defaultQuery()` of `src/app/store/view-address.ts`'],
  'bonus-filter': [ids('src/assets/data/bonus.json'), '`id` in `src/assets/data/bonus.json`'],
  'bird-part-jump': [JUMPS, 'the sections the row of names leads to in the files of `src/assets/data/bird-side/`'],
  'bird-part-box': [SECTIONS, 'the ids of the sections in the files of `src/assets/data/bird-side/`'],
  'bird-map-switched': [[.../export type View = ([^\n]*)/.exec(read('src/app/bird-sightings/map-frame.ts'))[1].matchAll(/'([^']*)'/g)].map(([, view]) => view),
    'the type `View` of `src/app/bird-sightings/map-frame.ts`'],
  'card-page-jump': [[.../export const PAGE_PARTS = \[([^\]]*)\] as const/.exec(read('src/app/bird-card/card-page-parts.ts'))[1].matchAll(/'([^']*)'/g)].map(([, part]) => part),
    '`PAGE_PARTS` in `src/app/bird-card/card-page-parts.ts`'],
  'search-typed': [['text', 'names', 'sentence', 'nothing'], '`SEARCH_KINDS` in `src/app/count-families.ts`'],
  'bird-display': [['SILHOUETTES', 'ROBBIE', 'PLATES'].map(pack => new RegExp(`export const ${pack} = '([a-z]+)'`).exec(read('src/app/store/asset-packs.ts'))[1]),
    '`SILHOUETTES`, `ROBBIE` and `PLATES` in `src/app/store/asset-packs.ts`, the displays every build\'s list has'],
  'language-picked': [json('i18n/languages.json').map(language => language.code), '`code` in `i18n/languages.json`'],
  'first-visit-way': [['english', 'kept', 'taken'], '`FIRST_VISIT_WAYS` in `src/app/count-families.ts`, a word for each button of the line'],
  'rulings-asked': [['found', 'nothing'], '`QUESTION_OUTCOMES` in `src/app/count-families.ts`'],
  'bird-page-form': [['propose', 'correct'], '`PAGE_FORMS` in `src/app/count-families.ts`, a word for each of the two forms'],
  'link-footer': [[...read('src/app/app.component.html').matchAll(/appCount="link-footer" countOf="([^"]*)"/g)].map(([, link]) => link),
    '`FOOTER_LINKS` in `src/app/count-families.ts`, a word for each link of the footer in `src/app/app.component.html`, in the footer\'s order'],
  'link-species': [[...read('src/app/species-links/species-links.service.ts').matchAll(/label: '(eBird|All About Birds|Wikipedia)', href/g)]
    .map(([, site]) => site.toLowerCase().replaceAll(' ', '-')).filter((site, at, all) => all.indexOf(site) === at),
  '`SPECIES_SITES` in `src/app/count-families.ts`, a word for each site that `src/app/species-links/species-links.service.ts` links a bird on'],
  'link-source': [['ruling', 'scan', 'licence', 'fan-art', 'bird-part'], '`SOURCE_KINDS` in `src/app/count-families.ts`, a word for each kind of link to a source'],
  'birdle-share': [['sheet', 'copied', 'failed'], '`SHARE_WAYS` in `src/app/count-families.ts`'],
  'birdle-sheet': [['how-to-play', 'results', 'your-results'], '`BIRDLE_SHEETS` in `src/app/count-families.ts`, a word for each button that opens a sheet'],
  'view-card-bird': [ids('src/assets/data/master.json'), '`id` in `src/assets/data/master.json`'],
  'view-card-hummingbird': [ids('src/assets/data/hummingbirds.json'), '`id` in `src/assets/data/hummingbirds.json`'],
  'view-card-bonus': [ids('src/assets/data/bonus.json'), '`id` in `src/assets/data/bonus.json`'],
  'language-shown': [json('i18n/languages.json').map(language => language.code), '`code` in `i18n/languages.json`'],
  'first-visit-line': [[.../kind: ('[a-z]+'(?: \| '[a-z]+')+)\n/.exec(read('src/app/store/language-choice.ts'))[1].matchAll(/'([a-z]+)'/g)].map(([, kind]) => kind),
    'the two kinds of `FirstVisit` in `src/app/store/language-choice.ts`'],
  'view-bird-maps': [['both', 'range', 'sightings', 'none'], '`PAGE_MAPS` in `src/app/count-families.ts`'],
  'error-file': [['language', 'bird-part', 'sightings', 'plates', 'fan-art', 'species', 'rulings', 'birdle'], '`FILE_KINDS` in `src/app/count-families.ts`'],
}
const membersOf = family => FAMILIES[family][0].map(said)
/** The one family of what is drawn whose members are sent without a fixed name before them. */
const SHOWN_IN = 'language-shown'
/** The families of what a page met without a press, whose members are sent alone too: no fixed name is their total. */
const MET = ['first-visit-line', 'view-bird-maps', 'error-file']
/** The families whose member is a card's number. */
const OF_CARDS = ['bonus-filter', 'view-card-bird', 'view-card-hummingbird', 'view-card-bonus']
/** Every name the site can send beside the two paths and the names of a game. */
const EVERY_MEMBER = Object.keys(FAMILIES).flatMap(family => membersOf(family).map(member => `${family}-${member}`))

test('the fixed names are three lists of the service\'s: small letters and hyphens, no digit, no name twice, and fewer than seventy controls', () => {
  assert.ok(CONTROLS.length > 0 && VIEW_NAMES.length > 0 && STATES.length > 0, 'the lists were read')
  assert.equal(service.split('CONTROL_NAMES = [').length, 2, 'the service has one list of control names')
  assert.equal(service.split('VIEW_NAMES = [').length, 2, 'the service has one list of the names of screens')
  assert.equal(service.split('STATE_NAMES = [').length, 2, 'the service has one list of the names of what a page can meet')
  for (const name of [...CONTROLS, ...VIEW_NAMES, ...STATES]) assert.match(name, /^[a-z]+(-[a-z]+)+$/, name)
  assert.equal(new Set([...CONTROLS, ...VIEW_NAMES, ...STATES]).size, CONTROLS.length + VIEW_NAMES.length + STATES.length, 'a name stands twice in the lists')
  assert.ok(CONTROLS.length < 70, `${CONTROLS.length} names of controls: the list is to stay under seventy`)
  // The cookie question's two answers and the footer's way back to it had a name each until the question left: none is a name any more.
  for (const gone of ['consent-accepted', 'consent-declined', 'cookie-settings']) {
    assert.ok(!CONTROLS.includes(gone), `${gone} is a name of the list again`)
    assert.ok(!service.includes(`'${gone}'`), `the service writes ${gone}`)
  }
  for (const name of VIEW_NAMES) assert.match(name, /^view-/, `${name}: a screen's name begins with view-`)
  for (const name of CONTROLS) assert.doesNotMatch(name, /^view-/, `${name}: a control's name does not begin with view-`)
  // What a page met is written out, as the screens are: eight names, of which the three of a bird's page begin as a screen's does.
  assert.deepEqual(STATES, ['list-empty', 'address-unknown', 'error-app', 'app-installed', 'visit-installed', 'view-plate', 'view-no-plate', 'view-fan-art'])
  assert.match(service, /export type StateName = typeof STATE_NAMES\[number\]/)
  // The type a template or a component can hand over is made from the list, and the method takes that type,
  // with a member of the control's own family and of no other.
  assert.match(service, /export type ControlName = typeof CONTROL_NAMES\[number\]/)
  assert.match(service, /export type ViewName = typeof VIEW_NAMES\[number\]/)
  assert.match(service, /\n  used<Control extends ControlName>\(control: Control, member\?: Control extends Family \? Members\[Control\] : never\) \{/)
  // No fixed name is a name the service sends of a game or of a page at the views address.
  for (const name of [...CONTROLS, ...VIEW_NAMES, ...STATES]) assert.doesNotMatch(name, /^birdle-(try|out-of-tries|gave-up)|^wingsearch-/, name)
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
  ['src/app/app.component.html', 'link-footer', 9, 'every link of the footer says that a link of the footer was pressed, and after it which link',
    'e2e/count-met.spec.ts'],
  ['src/app/bird-card/card-page-bar/card-page-bar.component.html', 'card-page-jump', 2, 'each button of the pair "Card" and "Bird" says the pair'],
  ['src/app/daily/daily-page.component.html', 'birdle-sheet', 2, 'three buttons that open a sheet each say the sheet'],
  ['src/app/fan-art/fan-art.component.html', 'link-source', 3, 'every link to a source that shares its template with another'],
  ['src/app/first-visit/first-visit.component.html', 'first-visit-way', 3, 'line says that a button of the line was pressed, and after it which', 'e2e/count-met.spec.ts'],
  ['src/app/page-plate/page-plate.component.html', 'link-source', 4, 'every link to a source that shares its template with another'],
  ['src/app/plates/plate-credits-dialog.component.html', 'link-source', 4, 'every link to a source that shares its template with another'],
  ['src/app/ruling-finder/ruling-finder.component.html', 'card-link', 3, 'every link to a card on the rules question page says the link'],
  ['src/app/search/search.component.html', 'bonus-filter', 2, 'a bonus card that is picked as a filter says which, by its number', 'e2e/count-usage.spec.ts'],
  ['src/app/search/search.component.html', 'filter-reset', 2, 'each Reset says the name after a load of its own'],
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
  const kinds = /const kinds: \[string, number, \(\) => Promise<unknown>, string\]\[\] = \[\n([\s\S]*?)\n {4}\]\n/.exec(spec)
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
  // Each page's own row: it leads to sections of its page alone, in the page's order, and to each once.
  for (const part of parts) {
    const [sections, leads] = [sectionsOf(part), leadsOf(part)]
    assert.deepEqual(leads, sections.filter(section => leads.includes(section)),
      'a row of names that is not in the order of its page\'s sections, or that leads to a place twice or to a place that is no section of its page')
  }
  assert.match(families, /export const JUMP_SECTIONS = PART_SECTIONS\.filter\(section => section !== 'sources'\)/)
  assert.deepEqual(written('MAP_VIEWS'), FAMILIES['bird-map-switched'][0], 'the views of a bird\'s two maps, against the frame\'s own type')
  assert.deepEqual(written('CARD_KINDS'), FAMILIES['filter-card-kinds'][0], 'the kinds of card a count chip switches, against the query\'s switches')
  assert.deepEqual(written('SEARCH_KINDS'), FAMILIES['search-typed'][0])
  // The two containers of a bird's page are a list of a file of their own, which the page's bar reads too.
  assert.deepEqual(FAMILIES['card-page-jump'][0], ['card', 'bird'], 'the containers the pair of a bird\'s page leads to')
  assert.ok(families.includes('\'card-page-jump\': () => PAGE_PARTS'), 'count-families.ts reads the containers of a bird\'s page from their own list')
  // The fixed words of the code, each list against the same words here; where a file of the site
  // has the things the words stand for (the footer's links, the sites a bird is linked on, the
  // kinds of a first visit's line), the words here are read from that file.
  for (const [list, family] of [['FIRST_VISIT_WAYS', 'first-visit-way'], ['QUESTION_OUTCOMES', 'rulings-asked'], ['PAGE_FORMS', 'bird-page-form'],
    ['FOOTER_LINKS', 'link-footer'], ['SPECIES_SITES', 'link-species'], ['SOURCE_KINDS', 'link-source'], ['SHARE_WAYS', 'birdle-share'],
    ['BIRDLE_SHEETS', 'birdle-sheet'], ['FIRST_VISIT_LINES', 'first-visit-line'], ['PAGE_MAPS', 'view-bird-maps'], ['FILE_KINDS', 'error-file']])
    assert.deepEqual(written(list), FAMILIES[family][0], `${list}, the members of ${family}`)
  assert.match(families, /export const DISPLAY_PACKS = \[SILHOUETTES, ROBBIE, PLATES\] as const/)
  assert.equal(FAMILIES['link-footer'][0].length, 9, 'the footer has nine links, and each says which it is')
  assert.equal(FAMILIES['link-species'][0].length, 3, 'a bird is linked on three sites')
  // The "Bird display" list of every build is those three displays, in that order, and then the packs only a local build has.
  assert.match(read('src/app/search/search.component.ts'),
    /readonly assetPacks = \[\n\s*\{ value: SILHOUETTES, [^\n]*\n\s*\{ value: 'robbie', [^\n]*\n\s*\{ value: PLATES, [^\n]*\n\s*\.\.\.LOCAL_PACKS,/)
  // The others are read from the data where they are used, by these words.
  for (const from of ['Object.keys(query.colors)', 'Object.keys(query.food)', 'Object.keys(query.nest)', 'Object.keys(query.beak)',
    'Object.keys(query.expansion)', 'Object.keys(query.promoPack)', 'Object.keys(query.stats.habitat)', 'numbers(BonusCards)',
    'numbers(birdCards)', 'numbers(HummingbirdCards)', 'LANGUAGE_CODES'])
    assert.ok(families.includes(from), `count-families.ts reads its members from ${from}`)
  // The families, in the file's order, are the ones this test has the data for.
  const listed = [.../const VALUES: [^\n]*= \{([\s\S]*?)\n\}/.exec(families)[1].matchAll(/^\s*'([a-z-]+)': \(\) =>/gm)].map(([, family]) => family)
  assert.deepEqual(listed, Object.keys(FAMILIES))
  // Each adds to a fixed name, which is its total. The language's has none: every page load shows
  // one. Nor have the three of what a page met, which are sent alone as the fixed names of states are.
  assert.deepEqual([.../export const MET = \[([^\]]*)\] as const/.exec(families)[1].matchAll(/'([^']*)'/g)].map(([, family]) => family), MET)
  for (const family of listed)
    assert.equal([...CONTROLS, ...VIEW_NAMES].includes(family), family !== SHOWN_IN && !MET.includes(family), `${family}: a family's name is a fixed name of the lists`)
  for (const family of MET) assert.ok(!STATES.includes(family), `${family}: a family of what a page met is no fixed name of a state`)
  // What kind of search a typed text came to is read from what the list shows, and of the text only whether there is any.
  const search = read('src/app/count-search.ts').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  assert.deepEqual([...search.matchAll(/\bquery\b[?.\w]*(\(\))?/g)].map(([text]) => text).filter(text => text !== 'query'), ['query?.main?.trim()'])
  // The file reads nothing of the browser or of the visitor.
  const code = families.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  const forbidden = ['window', 'document', 'location', 'navigator', 'cookie', 'localStorage', 'sessionStorage', 'fetch', 'value', 'textContent', 'href']
  assert.deepEqual(forbidden.filter(word => new RegExp(`\\b${word}\\b`).test(code)), [], 'count-families.ts names something it has no business with')
})

// A pill under the fields of a typed range is told by its fixed label, which names the pill's own
// range: two numbers, or "up to" and "over" before one. Nothing typed is in it, and no pill's label
// is a number alone. The button for the flightless birds is told by a word.
const PILL = /^([0-9]+-[0-9]+|up-to-[0-9]+|over-[0-9]+|flightless)$/
test('a member\'s name is small letters, digits and hyphens after its family\'s name, a digit only in a card\'s number and in a pill\'s own label, and no name stands twice', () => {
  for (const family of Object.keys(FAMILIES)) {
    assert.ok(membersOf(family).length > 0, `${family} has members`)
    for (const member of membersOf(family))
      assert.match(member, OF_CARDS.includes(family) ? /^[1-9][0-9]{0,3}$/ : OF_PILLS.includes(family) ? PILL : family === SHOWN_IN ? /^[a-z]{2}(-[a-z]{2}|-[a-z]{4})?$/
        : /^[a-z]+(-[a-z]+)*$/, `${family}-${member}`)
    assert.equal(new Set(membersOf(family)).size, membersOf(family).length, `${family}: two values of the data are said the same way`)
  }
  const all = [...CONTROLS, ...VIEW_NAMES, ...STATES, ...EVERY_MEMBER]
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
  // A group of tiles hands over the value of each tile's own row of its table (`[countOf]="tile.value"`),
  // and the table has a tile for each value the data has for the family: a tile for each kind of
  // card, each habitat, each food and so on. The beak's third tile is the one value the query has no key for.
  const tables = read('src/app/search/filter-tiles.ts')
  for (const [family, table] of [['filter-card-kinds', 'KIND_TILES'], ['filter-habitats', 'HABITAT_TILES'], ['filter-food', 'FOOD_TILES'],
    ['filter-nest', 'NEST_TILES'], ['filter-power', 'POWER_TILES'], ['filter-beak', 'BEAK_TILES'], ['filter-expansions', 'EXPANSION_TILES'],
    ['filter-packs', 'PACK_TILES']]) {
    const rows = new RegExp(`export const ${table}: readonly Tile\\[\\] = \\[\\n([\\s\\S]*?)\\n\\]\\n`).exec(tables)
    assert.ok(rows, `src/app/search/filter-tiles.ts has the table ${table}`)
    assert.deepEqual([...rows[1].matchAll(/\bvalue: '([^']*)'/g)].map(([, value]) => value).sort(), [...FAMILIES[family][0]].sort(), `the tiles of ${family}`)
    assert.ok(handed.some(({ text, bound, value }) => bound && value === 'tile.value' && text.includes(`appCount="${family}"`)),
      `the tiles of ${family} hand over the value of their own row`)
    // And the row is a row of that table: the loop the tile stands in goes over a member of the
    // form that is the table itself, or the table less the tiles that no switched-on set offers.
    const template = read('src/app/search/search.component.html').split('\n')
    const at = template.findIndex(text => text.includes(`appCount="${family}"`) && text.includes('[countOf]="tile.value"'))
    assert.ok(at >= 0, `the form's template draws the tiles of ${family}`)
    const over = /@for \(tile of (\w+)(\(\))?; track tile\.value\)/.exec(template.slice(0, at).reverse().find(text => text.includes('@for (')) ?? '')
    assert.ok(over, `the tiles of ${family} are drawn by a loop over a member of the form, by each tile's value`)
    const form = read('src/app/search/search.component.ts')
    const fromTheTable = over[2]
      ? new RegExp(`\\n {2}${over[1]}\\(\\): Tile\\[\\] \\{\\n {4}return ${table}\\.filter\\(`).test(form)
      : form.includes(`\n  readonly ${over[1]} = ${table}\n`)
    assert.ok(fromTheTable, `the tiles of ${family} are drawn from ${table}: the form's ${over[1]} is that table`)
  }
  // A control that has a family says its member wherever a template hands the control over. Three do not:
  // the "Share" of Birdle, whose member is how the result went out, which the page says once it has
  // (daily-page.component.ts), the search field, whose member is what the typing came to
  // (count-search.ts), and the list of the bonus field, whose options say it.
  const without = inTemplates.filter(([, , name, text]) => FAMILIES[name] && !/\bcountOf\b/.test(text)).map(([file, , name, text]) =>
    `${file} ${name} ${/<([\w-]+)/.exec(text)?.[1] ?? ''}`)
  assert.deepEqual(without, ['src/app/daily/daily-reveal.component.html birdle-share button',
    'src/app/search/search.component.html search-typed input', 'src/app/search/search.component.html bonus-filter mat-autocomplete'])
  // A family whose members are fixed words of the code has each word written out by a template,
  // on the thing the word stands for: no word of such a list is one that nothing says.
  const writtenOut = family => [...new Set(handed.filter(({ text, bound }) => !bound && text.includes(`appCount="${family}"`)).map(({ value }) => value))].sort()
  for (const family of ['first-visit-way', 'bird-page-form', 'link-footer', 'birdle-sheet'])
    assert.deepEqual(writtenOut(family), [...FAMILIES[family][0]].sort(), `the members of ${family} that a template writes out`)
  // A link to a source says its kind in the template that draws it; the links of the part about
  // the bird are markup from a file, and its frame says theirs, by the one word the code has for it.
  assert.deepEqual(writtenOut('link-source'), FAMILIES['link-source'][0].filter(kind => kind !== 'bird-part').sort())
  assert.match(read('src/app/count-families.ts'), /export const PART_SOURCE = 'bird-part' satisfies SourceKind/)
  assert.ok(read('src/app/bird-side/bird-side.component.ts').includes("this.count.used('link-source', PART_SOURCE)"))
  // Every link to a source says a kind: a link added later without one would send the fixed name alone.
  for (const [file, line, name, text] of inTemplates.filter(([, , name]) => name === 'link-source'))
    assert.match(text, /\bcountOf="[a-z-]+"/, `${file}:${line} is a link to a source that does not say which kind`)
  // How a result of Birdle went out is one of three words the page sets, and no other.
  const page = read('src/app/daily/daily-page.component.ts')
  assert.deepEqual([...page.matchAll(/\bway(?:: ShareWay)? = '([a-z]+)'/g)].map(([, way]) => way).sort(), [...FAMILIES['birdle-share'][0]].sort())
  // What a rules question came to is one of two words, by what the page says of it and nothing of the question.
  assert.ok(read('src/app/ruling-finder/ruling-finder.component.ts').includes("const outcome: QuestionOutcome = page?.close ? 'found' : 'nothing'"))
})

// What a page met without a press is told by one call each, and each hands over a name written
// out or a word of the site's own: never an error, a request, an address or a text.
test('what a page met is told by a few calls, each with a name written out and a value of the site\'s own, and nothing of an error or an address', () => {
  const calls = method => codeFiles.filter(file => file !== 'src/app/count.service.ts').flatMap(file =>
    [...read(file).matchAll(new RegExp(`\\.${method}\\((.*?)\\)(?:\\),)?\\s*$`, 'gm'))].map(([, handed]) => `${file}: ${handed}`))
  assert.deepEqual(calls('met'), [
    'src/app/app.component.ts: \'address-unknown\'',
    'src/app/app.component.ts: \'address-unknown\'',
    'src/app/app.component.ts: \'error-file\', PUZZLE_CODE',
    'src/app/count-errors.ts: \'error-app\'',
    'src/app/count-errors.ts: \'error-file\', kind, asked',
    'src/app/first-visit/first-visit.component.ts: \'first-visit-line\', line.kind',
  ])
  // Beside the kind of a file that did not arrive the hearer says whether a card's own number was sent where the file
  // was asked for, which it reads when it is asked and not when the request ends: a file of a card's page that was asked
  // for over Birdle says something of a guessed bird, wherever the router is when it fails.
  const hearer = read('src/app/count-errors.ts')
  const heard = hearer.slice(hearer.indexOf('export const countMissingFiles'))
  assert.match(heard, /\n {2}const asked = count\.namesCards\(\)\n {2}const failed = \(\) => count\.met\('error-file', kind, asked\)\n/,
    'the hearer of failed requests reads where the router is before the request is made')
  assert.equal([...hearer.matchAll(/namesCards\(\)/g)].length, 1)
  // The service holds a file of a card's page, a second name of a link of a card's page and a control that only some
  // cards have to that answer, and the three lists are the ones written here.
  const families = read('src/app/count-families.ts')
  assert.match(families, /\nexport const CARD_FILES: readonly FileKind\[\] = \['bird-part', 'sightings', 'plates', 'fan-art', 'species', 'rulings'\]\n/)
  assert.match(families, /\nexport const CARDS_MEMBERS: readonly Family\[\] = \['link-source', 'link-species', 'bird-page-form'\]\n/)
  assert.match(families,
    /\nexport const SOME_CARDS_CONTROLS = \[\n {2}'plate-credits', 'translation-note', 'translation-english', 'ruling-original', 'correction-link',\n {2}'art-wanted-sign', 'art-wanted-form',\n\] as const\n/)
  const service = read('src/app/count.service.ts')
  assert.match(service, /\n {2}namesCards\(\): boolean \{\n {4}return !this\.fromPuzzle\n {2}\}\n/)
  assert.match(service, /if \(state === 'error-file' && OF_A_CARD\.files\.has\(member\) && !\(asked === true && this\.namesCards\(\)\)\)\n {6}return\n/)
  assert.match(service, /\n {4}const ofTheCard = this\.namesCards\(\)\n {4}if \(!ofTheCard && OF_A_CARD\.controls\.has\(control\)\)\n {6}return\n/)
  assert.match(service, /isFamily\(control\) && \(ofTheCard \|\| !OF_A_CARD\.members\.has\(control\)\) \? memberName\(control, member\) : undefined/)
  assert.deepEqual(calls('holds'), [
    'src/app/bird-card/bird-card-detail/bird-card-detail.component.ts: id, \'view-bird-maps\', mapsOf(side, seen)',
    'src/app/fan-art/fan-art.component.ts: this.card.id, \'view-fan-art\'',
  ])
  assert.deepEqual(calls('listShows'), ['src/app/count-list.ts: false', 'src/app/count-list.ts: true'])
  // A language that the visitor picks is told by its code wherever it is picked: a row of the picker and a button
  // of a first visit's line reach the form by one road, which tells the count.
  const form = read('src/app/search/search.component.html')
  assert.match(form, /<app-language-picker [^>]*\(pick\)="languageChange\(\$event\)"/)
  assert.match(form, /<app-first-visit \(pick\)="languageChange\(\$event\)"/)
  assert.match(read('src/app/search/search.component.ts'), /languageChange\(language: string\) \{\n[\s\S]*?\n {4}this\.count\.used\('language-picked', language\)\n/)
  // Every fixed name of the list is told by one of them or by the service itself, which knows a
  // card's plate from the pack's list in the bundle, hears the window and asks how the page is shown.
  const told = new Set([...calls('met'), ...calls('holds')].flatMap(call => [...call.matchAll(/'([a-z-]+)'/g)].map(([, name]) => name)))
  const byTheService = ['list-empty', 'app-installed', 'visit-installed', 'view-plate', 'view-no-plate']
  assert.deepEqual(STATES.filter(name => !told.has(name)), byTheService)
  for (const name of byTheService) assert.ok(service.includes(`'${name}'`), `the service tells ${name} itself`)
  for (const family of MET) assert.ok(told.has(family), `a call tells a member of ${family}`)
  assert.match(service, /this\.meets\(named\.plate \? 'view-plate' : 'view-no-plate'\)/)
  // Every name of what a page met leaves through one function, which holds a page load to four of
  // them before a control was used on it: no other line of the service sends into that turn.
  assert.deepEqual([...service.matchAll(/^.*Turn\.Met\).*$/gm)].map(([line]) => line.trim()), ["if (this.once(name, Turn.Met) && !this.pressed)"])
  assert.match(service, /^export const MOST_UNPRESSED = 4$/m)
  assert.match(service, /if \(this\.counted\.has\(name\) \|\| !this\.pressed && this\.unpressed >= MOST_UNPRESSED\)\n\s+return\n/)
  assert.match(read('src/app/count-families.ts'), /plate: hasPlate\(card\.id\)/, 'a card\'s plate is the pack\'s list in the bundle')

  // The handler of errors and the hearer of requests: of an error they read what kind of object
  // it is and the router's number for an address without a route, and of a request which kind of
  // file it is for. Neither names a text, a status or an address of either.
  const errors = read('src/app/count-errors.ts').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  assert.deepEqual(['message', 'stack', 'statusText', 'status', 'name', 'headers', 'body', 'toString', 'String', 'JSON', 'console', 'location', 'href']
    .filter(word => new RegExp(`\\b${word}\\b`).test(errors)), [], 'count-errors.ts names something of an error or a request it has no business with')
  assert.deepEqual([...errors.matchAll(/\brequest\.(\w+)/g)].map(([, read]) => read), ['url'], 'of a request: its address, to tell the kind of file')
  assert.ok(errors.includes('const kind = fileKind(request.url)'), 'and the address is handed to fileKind() and to nothing else')
  assert.match(read('src/app/app.module.ts'), /provideHttpClient\(COUNTED_FILES\),\n\s*COUNTED_ERRORS,/, 'the app\'s module provides both')
  // A kind of file is told by where the file is asked for: every start of an address in the
  // table is a folder or a file of the site's data, or one the site will have (a language's rulings).
  const table = /const FILES: [^\n]*= \[\n([\s\S]*?)\n\]/.exec(read('src/app/count-families.ts'))[1]
  const starts = [...table.matchAll(/\['([^']+)', '([a-z-]+)'\]/g)].map(([, start, kind]) => [start, kind])
  assert.ok(starts.length >= 8, 'the table of the files was read')
  for (const [start, kind] of starts) {
    assert.ok(FAMILIES['error-file'][0].includes(kind), `${start}: ${kind} is a kind of the list`)
    assert.ok(start === 'assets/data/rulings/' || fs.existsSync(path.join(root, 'src', start)), `${start} is no folder and no file of the site`)
    assert.ok(codeFiles.some(file => file !== 'src/app/count-families.ts' && read(file).includes(start.replace(/\/$/, ''))), `no file of the app asks for ${start}`)
  }
  // The puzzle's code is the one kind that is no file of the data: the shell says it where the code did not arrive.
  assert.deepEqual(FAMILIES['error-file'][0].filter(kind => !starts.some(([, of]) => of === kind)), ['birdle'])
  assert.match(read('src/app/app.component.ts'), /const PUZZLE_CODE: FileKind = 'birdle'/)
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

// Whether a card's page ends with the part about the bird, and whether it has a plate, is what
// `cardOf` of count-families.ts reads from the two lists of the bundle. The unit tests of the count
// need a card of each kind whatever those lists hold, so a spec can say it of a card (`tryCards`).
// Nothing a visitor loads can.
test('nothing but a spec can say of a card what the two lists of the bundle say of it', () => {
  const FILE = 'src/app/count-families.ts'
  const callers = ['src', 'e2e', 'tools', 'scripts'].flatMap(filesUnder)
    .filter(file => /\.(ts|js|mjs|cjs|html)$/.test(file) && file !== FILE)
    .filter(file => /\btryCards\b/.test(read(file)))
  assert.deepEqual(callers.filter(file => !/^src\/.*\.spec\.ts$/.test(file)), [],
    'only Karma specs may call `tryCards`: they are not part of the site a visitor loads')
  assert.ok(callers.includes('src/app/count-families.spec.ts'), `the spec beside the file tries it, found only ${callers.join(', ')}`)

  // What a spec says is kept in one place, which holds nothing until a spec says something: it is
  // written where it is made and in `tryCards`, and without an argument `tryCards` empties it again.
  // The file itself names `tryCards` where it makes it and nowhere else, so nothing in it calls it.
  const code = read(FILE).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  assert.equal([...code.matchAll(/\btryCards\b/g)].length, 1, `${FILE} names \`tryCards\` where it makes it and nowhere else`)
  assert.match(code, /^let tried: Map<number, \{ part\?: boolean, plate\?: boolean \}> \| null = null$/m,
    'on the site nothing is said of any card')
  const written = [...code.matchAll(/\btried\b(\s*:[^=\n]*)?\s*=[^=>]/g)]
  assert.equal(written.length, 2, `\`tried\` is written where it is made and in \`tryCards\`, found ${written.length} places`)
  assert.match(code, /\nexport const tryCards = \(known\?: [^\n]*\): void => \{\n {2}tried = known \? new Map\(known\) : null\n\}\n/,
    '`tryCards` is the one thing that says something of a card, and without an argument it puts the lists back')
  assert.equal([...code.matchAll(/\btried\b/g)].length, 3, '`tried` is read in one place, where `cardOf` answers')
})

// ---- the guide's tables ----

// The guide has four tables of the names: the controls (what sends each, on which page, in which
// file), the screens, what a page meets without a press, and the families with their members. They
// are what a reader of the counter's numbers goes by, so each is its list, name for name and in the
// list's order.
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

test('the guide\'s table of what a page meets is the list of those names, name for name', () => {
  const rows = tableOf('State')
  assert.deepEqual(rows.map(([name]) => plain(name)), STATES)
  for (const [name, met, when] of rows)
    assert.ok(met.length > 10 && when.length > 10, `the row of ${name} says what the page met and when it is told`)
  assert.match(guidePart, new RegExp(`\\b${STATES.length} names of what a page meets\\b`))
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
    // A family of what a page met has no fixed name before its members, and so no total: its row says none.
    assert.equal(plain(total).split(/[ ,]/)[0], family === SHOWN_IN ? '/' : MET.includes(family) ? 'none' : family,
      `${family}: the total of a family is its fixed name`)
  }
})

// Every name the site can send for a use, made here from the three lists and from the data, stands
// in exactly one row of the guide's four tables: a fixed name in its own row, a member's name in
// its family's row, where the row writes the member out or says that it is a card's number.
test('every name the site can send for a use stands in exactly one row of the guide\'s tables', () => {
  const fixed = [...tableOf('Name'), ...tableOf('Screen'), ...tableOf('State')].map(([name]) => plain(name))
  const families = tableOf('Names').map(([names, members]) => {
    const family = /^`([a-z-]+)-</.exec(names)[1]
    const written = [...members.matchAll(/`([^`]+)`/g)].map(([, member]) => member)
    // A row that writes its members out holds exactly those; a row of cards holds a number the card data has.
    return written.length ? written.map(member => `${family}-${member}`) : membersOf(family).map(member => `${family}-${member}`)
  })
  const all = [...CONTROLS, ...VIEW_NAMES, ...STATES, ...EVERY_MEMBER]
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

// The part "What is counted" of the front README tells a visitor, who comes to it by the footer's
// link, and a reader of the repository what exactly is sent. It said, while a control had one name
// and nothing beside it, that a name tells no card and not the language that was picked, and that
// a row of buttons has one name whichever button was pressed; each of the three stopped being true
// when a second name came to say which one it was. So every name the part gives as an example is
// one the site can send, it gives one of each kind, and it says none of the three.
test('the front README names what is counted with names the site can send, one of each kind, and no longer says that a name tells no card and no language', () => {
  const front = read('README.md')
  const from = front.indexOf('\n## What is counted\n')
  const to = front.indexOf('**The two switches.**')
  assert.ok(from > 0 && to > from, 'the front README has its part about the count, up to the paragraph about the two switches')
  const about = front.slice(from, to)
  const sendable = [...CONTROLS, ...VIEW_NAMES, ...STATES, ...EVERY_MEMBER]
  // The names of use are in the paragraphs from the one about the controls on; the names of a game of Birdle stand before them.
  const used = about.indexOf('**What is used.** Which controls get used is counted too')
  assert.ok(used > 0, 'the front README has its paragraph about the controls')
  assert.ok(about.indexOf('**What is drawn.**') > used, 'and after it its paragraph about what is drawn')
  assert.ok(about.indexOf('**What a page meets.**') > about.indexOf('**What is drawn.**'), 'and after that its paragraph about what a page meets')
  // From there on every word in backticks that is small letters and hyphens is given as a name.
  const examples = [...about.slice(used).matchAll(/`([a-z]+(?:-[a-z0-9]+)+)`/g)].map(([, name]) => name)
  assert.ok(examples.length >= 20, `the front README gives ${examples.length} names as examples`)
  for (const name of examples) assert.ok(sendable.includes(name), `the front README gives \`${name}\` as a name, and the site sends no such name`)
  const kinds = {
    'a control': name => CONTROLS.includes(name),
    'which button of a row': name => EVERY_MEMBER.includes(name) && /^filter-/.test(name),
    'a screen': name => VIEW_NAMES.includes(name),
    'a card by its number': name => /^view-card-[a-z]+-\d+$/.test(name),
    'the language': name => name.startsWith(`${SHOWN_IN}-`),
    'which kind of link it was': name => EVERY_MEMBER.includes(name) && /^link-(source|species|footer)-/.test(name),
    'how a result of Birdle was shared': name => EVERY_MEMBER.includes(name) && name.startsWith('birdle-share-'),
    'what a page met': name => STATES.includes(name),
    'a file that did not arrive': name => EVERY_MEMBER.includes(name) && name.startsWith('error-file-'),
  }
  for (const [kind, is] of Object.entries(kinds)) assert.ok(examples.some(is), `the front README gives no name of ${kind}`)
  for (const untrue of [/\bno card\b/, /not which card/, /not the language that was picked/, /whichever button was pressed/, /which control it was and nothing else/])
    assert.doesNotMatch(about, untrue, 'the front README says of the names what was true before a second name said which one it was')
  // What it still says a name never holds is what the guide says.
  assert.match(about, /No name holds anything that was typed, a ruling, a number a field or a step was set to or a link's address/)
  // Of what a page meets it says what is never sent, that a card over Birdle has one name
  // whichever card it is, and that nothing is sent again or later.
  assert.match(about, /No such name holds the error's text, the address or the file's name/)
  assert.match(about, /A card opened over Birdle is `birdle-card`, whichever card it is/)
  assert.match(about, /never by the language/)
  assert.match(about, /Nothing that fails is sent again or kept to be sent later/)
})
