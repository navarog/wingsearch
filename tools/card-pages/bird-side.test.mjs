// The part about the bird itself, at the end of some birds' pages, as the build ships it. Run after
// `npm run build-pages`, with the other tests of this folder:
//
//   npm run test:pages                  # checks dist/wingsearch
//   PAGES_DIR=.preview/wingsearch npm run test:pages
//
// What the part may cost a visitor is settled where the site is built, so it is read here from the
// build and not from the source: a bird's own file, the part's style sheet, the lands of the map and
// the pictures are fetched when a page asks for them and by nothing else. No page of the build names
// one of them, the service worker has none in a list it fetches by itself, and none is a line of the
// list every visitor's worker downloads. And the files are the repository's, byte for byte: what was
// read and passed is what is served.
//
// A language's translations of a part's texts are files of their own, a bird and a language, which
// the build makes from the language's pages memory (scripts/i18n/pages.mjs) and no commit holds. The
// last tests hold the build to them: the files of a language are what the builder makes of its memory,
// there is none of a language without one, and they are fetched by a page and by nothing else.
//
// A missing build is a failure, not a skip.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { pagesCodes, run as buildTexts } from '../../scripts/i18n/pages.mjs'
import { places } from '../../scripts/i18n/site.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const dist = resolve(root, process.env.PAGES_DIR || join('dist', 'wingsearch'))

assert.ok(existsSync(join(dist, 'index.html')), `no build at ${dist}; run npm run build-pages first`)

const DATA = join('assets', 'data', 'bird-side')
const FILES = join('assets', 'bird-side')
const OURS = /\/assets\/(data\/)?bird-side\//
const index = JSON.parse(readFileSync(join(root, 'src', DATA, 'index.json'), 'utf8'))
const birds = Object.values(index.birds).sort()

test('the build serves the repository’s files of the bird pages, byte for byte, and no other', () => {
  assert.ok(birds.length > 0, 'the index names no bird, so this check would find nothing')
  assert.deepEqual(readdirSync(join(dist, DATA)).sort(), ['index.json', ...birds.map(bird => `${bird}.json`)].sort())
  assert.deepEqual(readdirSync(join(dist, FILES)).sort(), readdirSync(join(root, 'src', FILES)).sort())
  for (const folder of [DATA, FILES]) {
    for (const name of readdirSync(join(dist, folder)))
      assert.ok(readFileSync(join(dist, folder, name)).equals(readFileSync(join(root, 'src', folder, name))), `${folder}/${name}`)
  }
  // Every picture a bird's file asks for is there, and no picture that none asks for.
  const asked = new Set()
  for (const bird of birds) {
    const { part } = JSON.parse(readFileSync(join(dist, DATA, `${bird}.json`), 'utf8'))
    for (const [, figure] of part.matchAll(/\sdata-figure="([^"]+)"/g))
      asked.add(`${figure}.webp`)
  }
  const pictures = readdirSync(join(dist, FILES)).filter(name => name.endsWith('.webp')).sort()
  assert.deepEqual(pictures, [...asked].sort())
  assert.deepEqual(readdirSync(join(dist, FILES)).filter(name => !name.endsWith('.webp')).sort(), ['map-base.svg', 'part.css'])
})

test('no page of the build names a file of the bird pages: nothing is preloaded, and nothing is asked for before a page with the part is open', () => {
  const pages = ['index.html', '404.html', ...readdirSync(dist).filter(name => name.endsWith('.html')),
    ...readdirSync(join(dist, 'card')).map(name => join('card', name))]
  assert.ok(pages.length > 800, `${pages.length} pages`)
  for (const page of new Set(pages))
    assert.doesNotMatch(readFileSync(join(dist, page), 'utf8'), /bird-side/, page)
})

test('the service worker fetches nothing of the bird pages by itself and lists none of their files', () => {
  const { assetGroups, dataGroups, hashTable } = JSON.parse(readFileSync(join(dist, 'ngsw.json'), 'utf8'))
  assert.deepEqual(Object.keys(hashTable).filter(url => OURS.test(url)), [])
  for (const group of assetGroups) {
    assert.deepEqual(group.urls.filter(url => OURS.test(url)), [], group.name)
    for (const pattern of group.patterns)
      assert.ok(birds.every(bird => !new RegExp(pattern).test(`/wingsearch/${DATA}/${bird}.json`)), `${group.name}: ${pattern}`)
    // The three files of signs are fonts of the part alone: kept once a page has asked for one.
    if (group.installMode === 'prefetch')
      assert.deepEqual(group.urls.filter(url => /bird-side/.test(url)), [], group.name)
  }
  // Kept as they are seen, and asked anew while there is a connection: a page that was passed again is shown.
  const kept = dataGroups.filter(group => group.patterns.some(pattern => new RegExp(pattern).test(`/wingsearch/${DATA}/${birds[0]}.json`)))
  assert.equal(kept.length, 1)
  assert.equal(kept[0].strategy, 'freshness')
  for (const address of [`${FILES}/part.css`, `${FILES}/map-base.svg`, ...birds.map(bird => `${DATA}/${bird}.json`)])
    assert.ok(kept[0].patterns.some(pattern => new RegExp(pattern).test(`/wingsearch/${address}`)), address)
})

// ---- the part's texts in a language ----

const TEXTS = join('assets', 'data', 'bird-texts')
const OUR_TEXTS = /\/assets\/data\/bird-texts\//

test('the build holds a language’s texts of the part exactly as the builder makes them of its pages memory, and none of a language without one', t => {
  const at = places(root)
  const languages = pagesCodes(at.memories)
  // What the builder would write into the build's folder, without writing: a file that differs, lacks or is left over is named.
  const built = buildTexts({ at, check: true, out: join(dist, TEXTS) })
  for (const [language, pages] of Object.entries(built)) {
    assert.deepEqual(pages.problems, [], `${language}: a line of the pages memory that is not built`)
    assert.deepEqual(pages.differs, [], `${language}: the build’s files are not what the pages memory builds (npm run i18n:pages, then build)`)
  }
  const served = existsSync(join(dist, TEXTS)) ? readdirSync(join(dist, TEXTS)).sort() : []
  assert.deepEqual(served, languages.filter(language => built[language].files.size), 'a folder for each language whose pages memory builds a file, and no other')
  for (const language of served) {
    assert.deepEqual(readdirSync(join(dist, TEXTS, language)).sort(), [...built[language].files.keys()].map(bird => `${bird}.json`).sort(), language)
    // The language's own file names exactly those birds: the site asks for the file of no other.
    const named = JSON.parse(readFileSync(join(dist, 'assets', 'data', 'i18n', `${language}.json`), 'utf8')).parameters['Translated bird pages']?.Value ?? []
    assert.deepEqual([...named].sort(), [...built[language].files.keys()].sort(), language)
  }
  // A language file names birds only where the build has their files.
  for (const file of readdirSync(join(dist, 'assets', 'data', 'i18n')).filter(name => name.endsWith('.json'))) {
    const named = JSON.parse(readFileSync(join(dist, 'assets', 'data', 'i18n', file), 'utf8')).parameters?.['Translated bird pages']
    assert.equal(named !== undefined, served.includes(file.slice(0, -'.json'.length)), file)
  }
  t.diagnostic(`languages with texts of the part in this build: ${served.join(', ') || 'none'}`)
})

test('no page of the build names a file of the part’s texts, and the service worker lists none and fetches none by itself', () => {
  const pages = ['index.html', '404.html', ...readdirSync(dist).filter(name => name.endsWith('.html')),
    ...readdirSync(join(dist, 'card')).map(name => join('card', name))]
  for (const page of new Set(pages))
    assert.doesNotMatch(readFileSync(join(dist, page), 'utf8'), /bird-texts/, page)
  const { assetGroups, dataGroups, hashTable } = JSON.parse(readFileSync(join(dist, 'ngsw.json'), 'utf8'))
  assert.deepEqual(Object.keys(hashTable).filter(url => OUR_TEXTS.test(url)), [])
  // A bird's file in a language, as the site asks for it.
  const address = `/wingsearch/assets/data/bird-texts/de/${birds[0]}.json`
  for (const group of assetGroups) {
    assert.deepEqual(group.urls.filter(url => OUR_TEXTS.test(url)), [], group.name)
    for (const pattern of group.patterns)
      assert.ok(!new RegExp(pattern).test(address), `${group.name}: ${pattern}`)
  }
  const kept = dataGroups.filter(group => group.patterns.some(pattern => new RegExp(pattern).test(address)))
  assert.equal(kept.length, 1)
  assert.equal(kept[0].name, 'bird-texts')
  assert.equal(kept[0].strategy, 'freshness')
})
