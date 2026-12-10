// Checks, in a real production build, the list of the picture files of the historical plates that
// are offered under a Creative Commons ShareAlike licence. Run after `npm run build-pages`, with the
// other tests on the build:
//
//   npm run test:pages
//   PAGES_DIR=.preview/wingsearch npm run test:pages
//
// A picture that was cut from a source under a ShareAlike licence is offered by this site under a
// ShareAlike licence too. No other picture of the pack is, and nothing else of the site changes
// licence with such a file. So the files are named one by one, in src/assets/cards/birds-plates/share-alike.txt, which
// scripts/plates/import-plates.py writes from the records (test/plates.test.mjs holds it to them).
// A licence goes where its file goes, so the list is served beside the pictures. Here the build is
// held to it: the build serves the repository's list byte for byte, every file the list names is a
// file of the build, and every plate whose credit in the build names an offered licence has its
// card's picture in the list, and no other plate has.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const dist = resolve(root, process.env.PAGES_DIR || join('dist', 'wingsearch'))

assert.ok(existsSync(join(dist, 'index.html')), `no build at ${dist}; run npm run build-pages first`)

const LIST = 'assets/cards/birds-plates/share-alike.txt'
const pack = join(dist, 'assets', 'cards', 'birds-plates')
/** The list's rows: its lines of fields, which are separated by tabs. */
const rowsOf = list => list.split('\n').filter(line => line.includes('\t')).map(line => line.split('\t'))

test('the build serves the list of the picture files under a ShareAlike licence as the repository has it', () => {
  assert.ok(existsSync(join(dist, LIST)), `the build has no ${LIST}`)
  assert.ok(readFileSync(join(dist, LIST)).equals(readFileSync(join(root, 'src', LIST))), `${LIST} is not the repository's file`)
})

test('the list names exactly the pictures of the plates whose credit names an offered licence, and each is a file of the build', () => {
  const rows = rowsOf(readFileSync(join(dist, LIST), 'utf8'))
  const credits = JSON.parse(readFileSync(join(dist, 'assets', 'data', 'plates.json'), 'utf8')).plates
  const offered = Object.keys(credits).filter(id => credits[id].licence?.offered)
  for (const [file, card] of rows) {
    assert.match(file, /^(large\/)?\d+\.webp$/, `${file}: not a picture of the pack`)
    assert.equal(file.replace(/^large\//, ''), `${card}.webp`, `${file}: not the picture of card ${card}`)
    assert.ok(existsSync(join(pack, file)), `${file} is listed and is no file of the build`)
    assert.ok(credits[card]?.licence?.offered, `${file} is listed, and the credit of card ${card} names no licence its picture is offered under`)
  }
  // Every such plate has its card's picture in the list, and its larger picture where the build has one.
  const listed = new Set(rows.map(([file]) => file))
  for (const id of offered) {
    assert.ok(listed.has(`${id}.webp`), `card ${id}: its credit names an offered licence, and ${id}.webp is not in the list`)
    assert.equal(listed.has(`large/${id}.webp`), existsSync(join(pack, 'large', `${id}.webp`)), `card ${id}: its larger picture and the list`)
  }
  // A ShareAlike source and an offered licence go together: neither without the other.
  for (const [id, credit] of Object.entries(credits))
    assert.equal(credit.licence?.name === 'CC BY-SA', credit.licence?.offered !== undefined, `card ${id}: a ShareAlike licence and the licence its picture is offered under`)
  assert.equal(/^No picture of this folder is under such a licence today\.$/m.test(readFileSync(join(dist, LIST), 'utf8')), rows.length === 0,
    'the list says whether it is empty')
})

test('the service worker fetches the list for nobody ahead of time', () => {
  const worker = JSON.parse(readFileSync(join(dist, 'ngsw.json'), 'utf8'))
  const named = worker.assetGroups.flatMap(group => group.urls).filter(url => url.includes('share-alike'))
  assert.deepEqual(named, [], 'a list of the worker names the file')
})
