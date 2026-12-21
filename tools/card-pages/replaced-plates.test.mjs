// No build holds a plate that is kept for a card with two plates. Run after `npm run build-pages`,
// with the other tests of this folder:
//
//   npm run test:pages                  # checks dist/wingsearch
//   PAGES_DIR=.preview/wingsearch npm run test:pages
//
// Where a better picture took the place of the plate a card had, the other plate of the card is kept
// in the repository: its record under "replaced" in scripts/plates/records.json, and its picture, its
// larger picture and its masks in scripts/plates/replaced/ (scripts/plates/README.md, "A better picture
// in a plate's place, and the way back"). No build copies anything from scripts/, and this holds a
// build to it by content: the SHA-256 of every file of that folder against the SHA-256 of every file
// of the build, and the folder's name against the build's paths and its lists.
//
// A missing build is a failure, not a skip. While no card has two plates the folder holds no picture,
// so the look is tried on a build of the test's own making first: a folder of temporary files with one
// file of the kept folder's kind in it, under another name.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { walk } from '../ai-pack.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const dist = resolve(root, process.env.PAGES_DIR || join('dist', 'wingsearch'))
const KEPT = 'scripts/plates/replaced'
// The lists of the pack that a visitor's browser is handed, and the service worker's list.
const LISTS = ['ngsw.json', 'assets/data/extra-assets.json', 'assets/data/plates.json', 'assets/cards/birds-plates/share-alike.txt']
// A path of the build that lies in a folder of that name, and a list that has the folder's name before a file's.
const IN_THE_FOLDER = /(^|\/)replaced\//
const NAMES_THE_FOLDER = /replaced\//

const sha256 = data => createHash('sha256').update(data).digest('hex')
// The kept files that are a plate's: everything of the folder but its README and the tables of what follows an exchange.
const keptFiles = folder => new Map(walk(folder).filter(name => name !== 'README.md' && !name.endsWith('.follows.tsv'))
  .map(name => [sha256(readFileSync(join(folder, name))), name]))

/** What a build holds of the kept plates: a file with the bytes of one, a path that names the folder, a list that names it. */
function keptInABuild(build, kept) {
  const files = walk(build)
  return [
    ...files.filter(file => kept.has(sha256(readFileSync(join(build, file))))).map(file => `${file} is ${KEPT}/${kept.get(sha256(readFileSync(join(build, file))))}`),
    ...files.filter(file => IN_THE_FOLDER.test(file)).map(file => `${file}: a path of the build names the folder of the kept plates`),
    ...LISTS.filter(list => existsSync(join(build, list)) && NAMES_THE_FOLDER.test(readFileSync(join(build, list), 'utf8')))
      .map(list => `${list} names the folder of the kept plates`),
  ]
}

test('the look finds a kept plate in a build: by its bytes under another name, by its folder and in a list', () => {
  const folder = mkdtempSync(join(tmpdir(), 'kept-plates-'))
  try {
    const kept = join(folder, 'kept'), build = join(folder, 'build')
    mkdirSync(join(kept, 'large'), { recursive: true })
    mkdirSync(join(build, 'assets/cards/birds-plates/replaced'), { recursive: true })
    mkdirSync(join(build, 'assets/data'), { recursive: true })
    writeFileSync(join(kept, 'README.md'), 'what the folder is')
    writeFileSync(join(kept, '9999.follows.tsv'), 'file\tkind\twhat\tbetter\thad\n')
    writeFileSync(join(kept, '9999.webp'), 'a made-up picture')
    writeFileSync(join(kept, 'large/9999.webp'), 'a made-up larger picture')
    writeFileSync(join(build, 'index.html'), 'what the folder is')
    writeFileSync(join(build, 'ngsw.json'), '{"assetGroups": []}')
    writeFileSync(join(build, 'assets/data/extra-assets.json'), '{"plates": {"3": true}}')
    assert.deepEqual([...keptFiles(kept).values()].sort(), ['9999.webp', 'large/9999.webp'])
    assert.deepEqual(keptInABuild(build, keptFiles(kept)), [], 'a build without a kept plate, whose page has the words of the folder\'s README')
    writeFileSync(join(build, 'assets/cards/birds-plates/8888.webp'), 'a made-up larger picture')
    assert.deepEqual(keptInABuild(build, keptFiles(kept)), [`assets/cards/birds-plates/8888.webp is ${KEPT}/large/9999.webp`])
    writeFileSync(join(build, 'assets/cards/birds-plates/8888.webp'), 'another picture')
    writeFileSync(join(build, 'assets/cards/birds-plates/replaced/9999.webp'), 'a picture that was encoded again')
    assert.deepEqual(keptInABuild(build, keptFiles(kept)), ['assets/cards/birds-plates/replaced/9999.webp: a path of the build names the folder of the kept plates'])
    rmSync(join(build, 'assets/cards/birds-plates/replaced/9999.webp'))
    writeFileSync(join(build, 'assets/data/extra-assets.json'), '{"plates": {"3": true, "replaced/9999": true}}')
    assert.deepEqual(keptInABuild(build, keptFiles(kept)), ['assets/data/extra-assets.json names the folder of the kept plates'])
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})

test('no file of the build is a plate that is kept for a card with two plates, and no path or list of the build names their folder', () => {
  assert.ok(existsSync(join(dist, 'index.html')), `no build at ${dist}; run npm run build-pages first`)
  assert.ok(existsSync(join(root, KEPT, 'README.md')), `${KEPT} is not there`)
  for (const list of LISTS) assert.ok(existsSync(join(dist, list)), `${list} is not in the build`)
  assert.deepEqual(keptInABuild(dist, keptFiles(join(root, KEPT))), [])
})
