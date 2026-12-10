// The daily puzzle's words and the files beside them that a spec in the browser cannot read.
//
// Every sentence the puzzle shows goes through the site's translation, and a translator only ever
// sees the rows of the `Other` sheet. So each sentence has to be a row there, in the template and
// in every language: scripts/daily/add-strings.py adds them, and this fails until it has run.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { dailyStrings } from '../scripts/daily/list-strings.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = path => readFileSync(join(root, path), 'utf8')
const strings = dailyStrings()
const languages = readdirSync(join(root, 'src/assets/data/i18n')).filter(name => name.endsWith('.json'))
// TranslatePipe reads a key with its no-break spaces as plain ones.
const plain = key => key.replace(/[  ᠎ - ​  　]/g, ' ')

test('every sentence of the daily puzzle is a row of every language file', () => {
  assert.ok(strings.length > 100, `only ${strings.length} strings found`)
  assert.equal(languages.length, JSON.parse(read('i18n/languages.json')).length - 1, 'a language file for every language of the list but English')
  for (const language of languages) {
    const other = new Set(Object.keys(JSON.parse(read(`src/assets/data/i18n/${language}`)).other).map(plain))
    const missing = strings.filter(string => !other.has(string))
    assert.deepEqual(missing, [], `${language} has no row for these; run scripts/daily/add-strings.py`)
  }
})

// A sentence with a place in it is filled in after it is translated. A translation that lost the
// place, or spelt it another way, would print the braces.
test('a translation keeps the places of its sentence', () => {
  const places = text => (text.match(/\{\w+\}/g) || []).sort()
  for (const language of languages) {
    const other = JSON.parse(read(`src/assets/data/i18n/${language}`)).other
    for (const [key, { Translated }] of Object.entries(other)) {
      if (!Translated || !strings.includes(plain(key))) continue
      assert.deepEqual(places(Translated), places(key), `${language}: ${key}`)
    }
  }
})

// The page's templates take their words from daily-words.ts, so that the list above is complete:
// a sentence written straight into a template would never reach a translator.
test('the daily puzzle\'s templates hold no sentence of their own', () => {
  const dir = 'src/app/daily'
  for (const name of readdirSync(join(root, dir)).filter(file => file.endsWith('.html'))) {
    const text = read(`${dir}/${name}`)
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/\{\{[\s\S]*?\}\}/g, '')
      // The lines of the control flow: `@if (...) {`, `} @else {`, `}`.
      .replace(/^\s*[@}].*$/gm, '')
      .replace(/<[^>]*>/g, '')
    assert.deepEqual(text.match(/[A-Za-z]{3,}/g) || [], [], `${name} has text of its own`)
  }
})

// The puzzle is called Birdle. A name is the same in every language: it is no row of the sheets,
// so no translation can change it, and a sentence that holds it has the place `{name}` for it.
// "Guess today's bird", the line that says what Birdle is, is a row like any other.
test('the puzzle is called Birdle where it names itself, and the name is no row of the translation', () => {
  const route = read('src/app/daily/daily-route.ts')
  assert.match(route, /export const DAILY_NAME = 'Birdle'\n/)
  assert.match(route, /export const DAILY_TITLE = 'Birdle – a daily Wingspan puzzle \| Wingsearch'\n/)
  assert.match(read('tools/card-pages/card-pages.mjs'), /export const DAILY_NAME = 'Birdle'\n/)

  assert.equal(strings[0], 'Guess today\'s bird')
  assert.ok(strings.includes('How to play {name}'), 'the help is headed with a place for the name')
  assert.deepEqual(strings.filter(string => /birdle/i.test(string)), [], 'a sentence that spells the name out')
  for (const language of languages) {
    const other = JSON.parse(read(`src/assets/data/i18n/${language}`)).other
    const spelt = Object.entries(other).filter(row => /birdle/i.test(row.join(' ')))
    assert.deepEqual(spelt, [], `${language} has a row that spells the name out`)
  }

  // The three templates that show the name take it from the constant, not from a sentence.
  assert.match(read('src/app/daily/daily-page.component.html'), /<h1>\{\{ name \}\}<\/h1>/)
  assert.match(read('src/app/daily/daily-link.component.html'), /<span class="name">\{\{ name \}\}<\/span>/)
  assert.match(read('src/app/daily/daily-help.component.html'), /w\(words\.howToPlayName, \{ name \}\)/)
})

// "Wordle" is another publisher's name. The site says what the puzzle is in its own words and
// prints that name nowhere, in no language. (tools/card-pages/build-output.test.mjs looks through
// the built site as well.)
test('nothing the site is built from spells out the name of another publisher\'s game', () => {
  const TEXT = /\.(ts|html|scss|css|json|webmanifest|txt|svg|xml|mjs|js)$/
  const under = dir => readdirSync(join(root, dir), { withFileTypes: true, recursive: true })
    .filter(entry => entry.isFile() && TEXT.test(entry.name))
    .map(entry => join(entry.parentPath, entry.name))
  const files = [...under('src'), join(root, 'tools/card-pages/card-pages.mjs'), join(root, 'tools/card-pages/card-previews.mjs')]
  assert.ok(files.length > 150, `only ${files.length} files looked through`)
  assert.ok(files.some(file => file.endsWith('de.json')) && files.some(file => file.endsWith('daily-words.ts')))
  assert.deepEqual(files.filter(file => /wordle/i.test(readFileSync(file, 'utf8'))).map(file => file.slice(root.length + 1)), [])
})

// The schedule file is read by Node as it is (scripts/daily/pin-schedule.mjs), so it may import
// nothing that only the bundler can resolve.
test('the schedule can be read outside the app, and its pins are in step with the script', async () => {
  const schedule = await import('../src/app/daily/daily-schedule.ts')
  const birds = JSON.parse(read('src/assets/data/master.json'))
  const pinned = JSON.parse(read('src/app/daily/daily-schedule.pinned.json'))
  const pool = schedule.poolOf(birds)
  assert.equal(pool.length, pinned.birds)
  const picks = schedule.schedule(pool, pinned.picks.length)
  assert.deepEqual(picks.map((key, index) => schedule.pinOf(index + 1, key)), pinned.picks)
  // Long enough that the pins outlast the first three rounds of the pool.
  assert.ok(pinned.picks.length >= 3 * pool.length)
})
