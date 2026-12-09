// The maps of recorded sightings, as the build ships them. Run after `npm run build-pages`, with the
// other tests of this folder:
//
//   npm run test:pages                  # checks dist/wingsearch
//   PAGES_DIR=.preview/wingsearch npm run test:pages
//
// A bird's page can show a map of recorded sightings beside its range map, in one frame. The files of
// those maps come into the repository by one command (scripts/bird-side/sightings/sightings_take_in.py),
// and what was taken in is what is served: the build has the repository's files, byte for byte, and no
// other. Made-up counts, which the tests and the pictures of the frame are made with, are in no file of
// a build, and no file outside the sightings' own folder holds a map of sightings at all, with the words
// of made-up counts or without. No page of the build names a file of the sightings or holds a piece of the frame: a page gets
// its frame when it is open and the list names its bird. And the service worker lists none of the files
// and fetches none by itself.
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

const DATA = join('assets', 'data', 'bird-sightings')
const index = JSON.parse(readFileSync(join(root, 'src', DATA, 'index.json'), 'utf8'))
const birds = Object.values(index.birds).sort()
const under = folder => readdirSync(folder, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile())
  .map(entry => join(entry.parentPath ?? entry.path, entry.name))

test('the build serves the repository’s files of the sightings, byte for byte, and no other', () => {
  assert.deepEqual(readdirSync(join(dist, DATA)).sort(), ['index.json', ...birds.map(bird => `${bird}.json`)].sort())
  for (const name of readdirSync(join(dist, DATA)))
    assert.ok(readFileSync(join(dist, DATA, name)).equals(readFileSync(join(root, 'src', DATA, name))), `${DATA}/${name}`)
  // The list names the birds by the names of their files, and each file is its bird's.
  for (const [bird, slug] of Object.entries(index.birds)) {
    const served = JSON.parse(readFileSync(join(dist, DATA, `${slug}.json`), 'utf8'))
    assert.deepEqual([served.bird, served.slug], [bird, slug])
  }
})

// What says that a map is drawn from made-up counts: the band of the tool's own pictures, the words of a
// made-up piece's heading and description, the mark in a made-up file, and the name of the program that
// writes such files for the tests.
const MADE_UP = /Made-up counts|made-up counts|"made_up"|made_up_site|MADE-UP/

test('no file of the build holds a made-up map, or says a word of made-up counts', () => {
  const texts = under(dist).filter(file => /\.(?:js|css|json|html|svg|txt|webmanifest|xml)$/.test(file))
  assert.ok(texts.length > 1000, `${texts.length} files`)
  const named = texts.filter(file => MADE_UP.test(readFileSync(file, 'utf8'))).map(file => file.slice(dist.length + 1))
  assert.deepEqual(named, [])
  // The look is alive: it finds the words in a made-up piece as the tool writes one.
  for (const made of ['<text>Made-up counts, not data</text>', '<span data-seen="made-up">(made-up counts, not data)</span>', '{"made_up": true}'])
    assert.match(made, MADE_UP)
  // And no file of the sightings is there under another name or in another folder.
  const elsewhere = under(dist).map(file => file.slice(dist.length + 1)).filter(file => /sightings|seenmap/.test(file) && !file.startsWith(DATA + '/'))
  assert.deepEqual(elsewhere, [])
})

// A made-up file can lose its words: the mark of its file, the note in its heading, its picture's
// description. What is left is still a map of sightings, and it is known by its markup: the class of its
// picture and the named texts and numbers of its piece. The site's own maps are the files of the one
// folder, which the first test holds to the repository byte for byte, and the repository's check holds
// each of those to its record. So no other file of the build may hold such markup, whatever it says of
// its counts. A script or a style sheet may name the class: it holds no piece.
const A_MAP = /seenmap|data-seen=|data-hexagon=/

test('no file of the build outside the folder of the sightings holds a map of sightings, whatever it says of its counts', () => {
  const data = under(dist).map(file => file.slice(dist.length + 1))
    .filter(file => /\.(?:json|html|svg|txt|webmanifest|xml)$/.test(file) && !file.startsWith(DATA + '/'))
  assert.ok(data.length > 1000, `${data.length} files`)
  assert.deepEqual(data.filter(file => A_MAP.test(readFileSync(join(dist, file), 'utf8'))), [])
  // The look is alive: it finds a piece as the tool writes one, and as a file of the site holds it.
  const picture = '<svg id="map-a-bird-seen" class="rangemap seenmap" viewBox="0 0 1000 500" role="img" data-frame="world" data-hexagon="10">'
  for (const piece of [picture, JSON.stringify({ piece: picture }), '<p class="seen-credit"><span data-seen="credit">Sightings: …</span></p>'])
    assert.match(piece, A_MAP)
})

test('no page of the build names a file of the sightings or holds a chip, an arrow or a second map', () => {
  const pages = ['index.html', '404.html', ...readdirSync(dist).filter(name => name.endsWith('.html')),
    ...readdirSync(join(dist, 'card')).map(name => join('card', name))]
  assert.ok(pages.length > 800, `${pages.length} pages`)
  for (const page of new Set(pages))
    assert.doesNotMatch(readFileSync(join(dist, page), 'utf8'), /bird-sightings|map-frame|mf-chip|mf-arrow|mf-view|seenmap/, page)
})

test('the service worker lists no file of the sightings and fetches none by itself', () => {
  const worker = JSON.parse(readFileSync(join(dist, 'ngsw.json'), 'utf8'))
  for (const group of worker.assetGroups) {
    assert.deepEqual(group.urls.filter(url => /sightings/.test(url)), [], group.name)
    assert.deepEqual((group.patterns ?? []).filter(pattern => /sightings/.test(pattern)), [], group.name)
  }
  assert.deepEqual(Object.keys(worker.hashTable).filter(url => /sightings/.test(url)), [])
  // They are kept as they are asked for: a data group of their own, the network first.
  const kept = worker.dataGroups.filter(group => group.patterns.some(pattern => /sightings/.test(pattern)))
  assert.equal(kept.length, 1)
  assert.equal(kept[0].strategy, 'freshness')
  const address = `/wingsearch/${DATA.split('\\').join('/')}/index.json`
  assert.ok(kept[0].patterns.some(pattern => new RegExp(`^${pattern}$`).test(address) || new RegExp(pattern).test(address)), kept[0].patterns.join(' '))
})
