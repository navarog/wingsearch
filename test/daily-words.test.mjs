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
  assert.equal(languages.length, 11)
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

// Decision: no name that imitates another daily game. The heading is "Guess today's bird".
test('the puzzle is called "Guess today\'s bird" wherever it is named', () => {
  assert.equal(strings[0], 'Guess today\'s bird')
  const named = [read('src/app/daily/daily-route.ts'), read('src/app/daily/daily-share.ts'), read('tools/card-pages/card-pages.mjs')]
  for (const text of named) assert.match(text, /Guess today\\?'s bird/)
  const all = readdirSync(join(root, 'src/app/daily')).map(name => read(`src/app/daily/${name}`)).join('\n')
  assert.doesNotMatch(all, /wordle|birdle|wingdle/i)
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
