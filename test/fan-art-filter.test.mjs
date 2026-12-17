// The Fan Art Pack filter is hidden behind one flag, `FAN_ART_FILTER` in
// src/app/store/fan-art-filter.ts. The specs in the browser hold what the site does with the flag
// off and with it on. This holds what they cannot see, because it is about the files:
//
// - The flag is one line, and it is no setting. The file that holds it reads nothing (no address,
//   no cookie, no stored value), and the only thing that can make the app answer differently from
//   the line is `tryFanArtFilter`, which nothing but a spec calls. So nothing a visitor does can
//   bring the filter back, and one line can.
// - Every door of the filter asks the flag: the switch in the panel, the address, the sentence
//   search and the reducer. The switch's template is drawn only where the flag says so.
// - What the flag hides is still there for the day it is set: the card data's three columns, the
//   strings in every language file and the switch's icon.
// Run with `npm run test:data`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = file => fs.readFileSync(path.join(root, file), 'utf8')
/** Every file under a folder of the repository, as paths from its root. */
const filesUnder = folder => fs.readdirSync(path.join(root, folder), { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile())
  .map(entry => path.relative(root, path.join(entry.parentPath, entry.name)))
/** TypeScript without its comments. The files read here have no `//` or `/*` inside a string. */
const code = text => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '')

const FLAG_FILE = 'src/app/store/fan-art-filter.ts'
const TEMPLATE = 'src/app/search/search.component.html'
const flag = code(read(FLAG_FILE))

test('the flag is one line that says true or false', () => {
  const lines = flag.split('\n').filter(line => /\bFAN_ART_FILTER(\s*:\s*\w+)?\s*=[^=>]/.test(line))

  assert.equal(lines.length, 1, `one line sets the flag, found ${lines.length}: ${lines.join(' | ')}`)
  assert.match(lines[0], /^export const FAN_ART_FILTER: boolean = (true|false)$/,
    'the flag is a plain `true` or `false`, so that the browser tests and a reader can take it from the line')
})

test('the file that holds the flag reads nothing, so the flag is not a setting', () => {
  assert.doesNotMatch(flag, /\b(import|require)\b/, 'the file imports something: it could read a setting through it')
  for (const word of ['location', 'document', 'window', 'globalThis', 'navigator', 'history', 'cookie', 'localStorage', 'sessionStorage',
    'indexedDB', 'URL', 'URLSearchParams', 'process', 'environment', 'fetch'])
    assert.doesNotMatch(flag, new RegExp(`\\b${word}\\b`), `the file names \`${word}\`: the flag must not depend on anything a visitor can set`)

  // What the app is answered is the flag, until `tryFanArtFilter` says otherwise, and nothing else writes it.
  assert.match(flag, /^let shown = FAN_ART_FILTER$/m, 'the answer starts as the flag')
  assert.match(flag, /^export const fanArtFilter = \(\): boolean => shown$/m, 'the app is answered what `shown` holds')
  const written = [...flag.matchAll(/\bshown\s*=[^=>]/g)]
  assert.equal(written.length, 2, `\`shown\` is written where it is made and in \`tryFanArtFilter\`, found ${written.length} places`)
  assert.match(flag, /export const tryFanArtFilter = \(on: boolean = FAN_ART_FILTER\): void => \{\s*shown = on\s*\}/,
    '`tryFanArtFilter` is the one thing that changes the answer, and without an argument it puts the flag back')
})

test('nothing but a spec can try the filter the other way', () => {
  const callers = ['src', 'e2e', 'tools', 'scripts'].flatMap(filesUnder)
    .filter(file => /\.(ts|js|mjs|cjs|html)$/.test(file) && file !== FLAG_FILE)
    .filter(file => /\btryFanArtFilter\b/.test(read(file)))
  const notSpecs = callers.filter(file => !/^src\/.*\.spec\.ts$/.test(file))

  assert.ok(callers.length >= 5, `the specs of the filter try it both ways, found only ${callers.join(', ')}`)
  assert.deepEqual(notSpecs, [], 'only Karma specs may call `tryFanArtFilter`: they are not part of the site a visitor loads')
})

test('every door of the filter asks the flag', () => {
  // The four places that could show or apply the filter, and what each does with the answer.
  const doors = {
    'src/app/search/search.component.ts': /get hasFanArtFilter\(\): boolean \{\s*return fanArtFilter\(\)\s*\}[\s\S]*toggleFanArt\(\) \{\s*if \(!this\.hasFanArtFilter\)\s*return\b/,
    'src/app/store/app.reducer.ts': /const fanArtOnly = fanArtFilter\(\) && !!query\.fanArt\b/,
    'src/app/store/view-address.ts': /fanArtFilter\(\) \|\| !asked\.query\.fanArt \? asked :[\s\S]*if \(!fanArtFilter\(\)\)\s*query\.fanArt = false/,
    'src/app/store/sentence-search.ts': /TERMS\.filter\(\(\{ filter \}\) => fanArt \|\| !filter\.fanArt\)[\s\S]*vocabulary\.fanArt !== fanArtFilter\(\)/,
    // No door of the filter, and it reads the filter's field: the rule that says whether a filter for a bird
    // is set, by which the bonus cards and the hummingbirds leave the list. The hidden filter is none.
    'src/app/store/bird-filter.ts': /fanArt: \{ set: query => fanArtFilter\(\) && !!query\.fanArt\b/,
  }
  for (const [file, asks] of Object.entries(doors)) {
    const text = code(read(file))
    assert.match(text, /import \{ fanArtFilter \} from '\.{1,2}\/(store\/)?fan-art-filter'/, `${file} no longer imports the flag's answer`)
    assert.match(text, asks, `${file} no longer asks the flag where it did`)
  }

  // Nothing in the app reads the constant past the answer the specs can change, or the filter's query field past these doors.
  const app = filesUnder('src/app').filter(file => file.endsWith('.ts') && !file.endsWith('.spec.ts') && file !== FLAG_FILE)
  assert.deepEqual(app.filter(file => /\bFAN_ART_FILTER\b/.test(code(read(file)))), [],
    'the app asks `fanArtFilter()`, never the constant: a spec that tries the filter the other way would not reach such a place')
  assert.deepEqual(app.filter(file => /\.fanArt\b(?!Cards)/.test(code(read(file)))).sort(), Object.keys(doors).sort(),
    'a file reads the query\'s `fanArt` that is not one of the filter\'s doors: it has to ask the flag, and be named here')
})

test('the switch is in the template only where the flag says so', () => {
  const template = read(TEMPLATE)
  const start = template.indexOf('@if (hasFanArtFilter) {')
  assert.ok(start >= 0, 'the form no longer draws the switch under `@if (hasFanArtFilter)`')
  // The block's end: the brace that closes the one `@if` opened. Every `{` inside it has its `}`.
  let depth = 0
  let end = template.indexOf('{', start)
  for (; end < template.length; end++) {
    if (template[end] === '{') depth++
    if (template[end] === '}' && --depth === 0) break
  }
  const block = template.slice(start, end + 1)
  const rest = (template.slice(0, start) + template.slice(end + 1)).replace(/<!--[\s\S]*?-->/g, '')

  for (const part of ['class="fan-art-wrapper"', 'fan-art-toggle', 'role="button"', 'tabindex="0"', '(click)="toggleFanArt()"',
    'fan-art-count', '<mat-icon>palette</mat-icon>', '\'Fan Art Pack\' | translate'])
    assert.ok(block.includes(part), `the switch under the flag has lost ${part}`)
  assert.doesNotMatch(rest, /fan.?art|palette/i, 'something of the switch is drawn outside the flag\'s `@if`')
})

test('what the flag hides is kept for the day it is set', () => {
  // The card data: the pack is recorded on the regular bird's row.
  const birds = JSON.parse(read('src/assets/data/master.json'))
  const inPack = birds.filter(bird => bird['Fan Art Pack?'])
  assert.equal(inPack.length, 255, 'the birds that have a Fan Art Pack card')
  assert.ok(inPack.every(bird => bird['Fan Art flavor text'] && bird['Fan art beak direction']),
    'every one of them has the Fan Art card\'s flavour text and beak direction')
  assert.match(read('src/app/store/fan-art.ts'), /export const hasFanArtCard\b/, 'the helpers that read those columns')

  // The strings, as rows of every language file: the switch's two and the three of a bird's page.
  const languages = fs.readdirSync(path.join(root, 'src/assets/data/i18n')).filter(file => file.endsWith('.json'))
  assert.equal(languages.length, JSON.parse(read('i18n/languages.json')).length - 1, 'a language file for every language of the list but English')
  for (const language of languages) {
    const { other } = JSON.parse(read(`src/assets/data/i18n/${language}`))
    for (const row of ['Fan Art Pack', 'Birds with a Fan Art Pack card', 'Fan Art card', 'Regular card', 'The beak filter uses the regular card.'])
      assert.ok(row in other, `${language} has lost the row "${row}"`)
  }

  // The switch's icon stays in the icon font.
  assert.ok(read('src/assets/fonts/material-icons.list').split('\n').includes('palette'), 'the switch\'s icon in the icon font\'s list')
})
