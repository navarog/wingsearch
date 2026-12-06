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
// A missing build is a failure, not a skip.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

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
