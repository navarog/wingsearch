// Checks, in a real production build, that the licence of every font the site serves is served
// with it. Run after `npm run build-pages`, with the other tests on the build:
//
//   npm run test:pages
//   PAGES_DIR=.preview/wingsearch npm run test:pages
//
// The fonts are files of the site (src/assets/fonts, and the README there, whose table this
// reads). The SIL Open Font License and the Apache License both ask that a copy of the licence
// goes wherever the font goes, and a visitor's browser is such a place. The texts are in the
// repository next to the fonts; the build puts them at assets/fonts/ (angular.json).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const dist = resolve(root, process.env.PAGES_DIR || join('dist', 'wingsearch'))
const fonts = join(root, 'src', 'assets', 'fonts')

assert.ok(existsSync(join(dist, 'index.html')), `no build at ${dist}; run npm run build-pages first`)

// Rows of the credits table:
// | `file` | font | designer | licence | `licence file` | source | package | file in the package | `sha-256` |
const credits = readFileSync(join(fonts, 'README.md'), 'utf8').split('\n')
  .map(line => line.split('|').slice(1, -1).map(cell => cell.trim().replace(/`/g, '')))
  .filter(cells => cells.length >= 6 && /\.(woff2?|otf|ttf)$/.test(cells[0]))
  .map(([file, font, , licence, licenceFile]) => ({ file, font, licence, licenceFile }))
// The family is the font's name up to the first comma: "Jost, weights 100 to 900, latin" is Jost.
const family = row => row.font.split(',')[0].replace(/ (Bold|Italic|Regular|Condensed)\b.*$/, '')
// These two ask that their full text goes with the font.
const NEEDS_TEXT = new Set(['OFL-1.1', 'Apache-2.0'])

const served = readdirSync(join(dist, 'media')).filter(file => /\.(woff2?|otf|ttf)$/.test(file))

test('every font file the build serves is in the credits table', () => {
  assert.ok(served.length > 0, 'no font files in the build\'s media/')
  const known = new Set(credits.map(row => row.file))
  assert.deepEqual(served.filter(file => !known.has(file)), [], 'font files with no row in src/assets/fonts/README.md')
})

test('the licence text of every font family is served with the site, as it is in the repository', () => {
  const families = new Map()
  for (const row of credits.filter(row => served.includes(row.file))) {
    if (!families.has(family(row))) families.set(family(row), row)
    assert.equal(row.licenceFile, families.get(family(row)).licenceFile, `${row.file}: one licence text for the family`)
  }
  // Seven families of the site's own text and cards, the three small files of signs that the part about
  // the bird brings (made from two fonts, each under its own licence text; see the README), and those
  // of other scripts: each family of the record (scripts/fonts/script-faces.json), and the font of the
  // languages' names, whose text names every family a glyph of it came from.
  const record = JSON.parse(readFileSync(join(root, 'scripts', 'fonts', 'script-faces.json'), 'utf8'))
  for (const face of record.faces) assert.ok(families.has(face.family), `${face.family}, a family of the record, is served with no licence text of its own`)
  assert.equal(families.size, 10 + record.faces.length + 1, `the families the build serves: ${[...families.keys()].join(', ')}`)
  for (const [name, row] of families) {
    if (!row.licenceFile) {
      // Creative Commons Attribution asks for the credit and for the licence's text or its address.
      assert.ok(!NEEDS_TEXT.has(row.licence), `${name}: ${row.licence} needs its text, and the credits table names none`)
      assert.equal(row.licence, 'CC-BY-4.0', name)
      // The font file names its licence itself (its name table, as two-byte characters).
      const address = Buffer.from('https://creativecommons.org/licenses/by/4.0/', 'utf16le').swap16()
      assert.ok(readFileSync(join(dist, 'media', row.file)).includes(address), `${row.file} does not name its licence`)
      continue
    }
    const built = join(dist, 'assets', 'fonts', row.licenceFile)
    assert.ok(existsSync(built), `${name}: assets/fonts/${row.licenceFile} is not in the build`)
    assert.ok(readFileSync(built).equals(readFileSync(join(fonts, row.licenceFile))), `${name}: assets/fonts/${row.licenceFile} is not the repository's text`)
    const text = readFileSync(built, 'utf8')
    if (row.licence === 'OFL-1.1') assert.match(text, /SIL OPEN FONT LICENSE Version 1\.1/, row.licenceFile)
    if (row.licence === 'Apache-2.0') assert.match(text, /Apache License\s+Version 2\.0, January 2004/, row.licenceFile)
  }
})

// The fonts themselves must not be copied to assets/fonts as well: the stylesheet asks for them
// under media/, and a second address for the same file has been downloaded twice before.
test('assets/fonts holds the licence texts and nothing else', () => {
  const texts = [...new Set(credits.map(row => row.licenceFile).filter(Boolean))].sort()
  assert.deepEqual(readdirSync(join(dist, 'assets', 'fonts')).sort(), texts)
})
