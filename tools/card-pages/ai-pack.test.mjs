// The public build holds nothing of the AI-made picture pack. Run after `npm run build-pages`,
// with the other tests of this folder:
//
//   npm run test:pages                  # checks dist/wingsearch
//   PAGES_DIR=.preview/wingsearch npm run test:pages
//
// Stonemaier Games' page of fan projects, which lists this site, allows no AI-generated content.
// The pack's pictures stay in the repository for a local build (src/ai-pack/, `npm run
// build:ai-pack`); the build that is published must not hold one of them under any name, in any
// folder. So this is a check by content: the SHA-256 of every picture of the pack in the
// repository, against the SHA-256 of every file of the build. A copy of a picture that was put
// into another folder of src/assets, or renamed, is found; one that was encoded again is not.
// It also reads the build for the pack's name: in a path, in the service worker's lists, in the
// page's script, in the data.
//
// A missing build is a failure, not a skip: CI runs this straight after the build step, and the
// deploy cannot run when it fails. A build with the switch on (dist/wingsearch-ai-pack) fails it.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { NAMES_THE_PACK, PICTURES, pictureHashes, sha256, walk } from '../ai-pack.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const dist = resolve(root, process.env.PAGES_DIR || join('dist', 'wingsearch'))

assert.ok(existsSync(join(dist, 'index.html')), `no build at ${dist}; run npm run build-pages first`)

const hashes = pictureHashes(root)
const files = walk(dist)
// What a browser or a reader can take as text. Everything else is compared by its hash alone.
const TEXT = /\.(html|js|mjs|css|json|txt|xml|webmanifest|svg|map)$/i
// The name the local build gives the pack in its select and its dialog.
const SAYS_AI_MADE = /AI-made/i

test('the repository still has the pack\'s pictures to compare with', () => {
  assert.ok(hashes.size > 0, `${PICTURES} holds no picture, so this check would find nothing`)
})

test('no file of the build is one of the pack\'s pictures, under any name', () => {
  assert.ok(files.length > 0)
  const found = files.filter(file => hashes.has(sha256(join(dist, file))))
    .map(file => `${file} is ${PICTURES}/${hashes.get(sha256(join(dist, file)))}`)
  assert.deepEqual(found.slice(0, 10), [], `${found.length} of the build's files are pictures of the pack`)
})

test('no path of the build names the pack', () => {
  assert.deepEqual(files.filter(file => NAMES_THE_PACK.test(file)).slice(0, 10), [])
})

test('no text of the build names the pack or says "AI-made": not the page\'s script, not the service worker\'s lists, not the data', () => {
  const texts = files.filter(file => TEXT.test(file))
  // The files that named the pack while the site had it are still there to be read.
  for (const file of ['index.html', 'ngsw.json', 'assets/data/extra-assets.json'])
    assert.ok(texts.includes(file), `${file} is not in the build`)
  assert.ok(texts.some(file => /^main[-.\w]*\.js$/.test(file)), 'the build has no main script')
  // The first place in each file, with what stands round it, so that the failure shows the sentence.
  const found = texts.flatMap(file => {
    const text = readFileSync(join(dist, file), 'utf8')
    const match = NAMES_THE_PACK.exec(text) || SAYS_AI_MADE.exec(text)
    if (!match) return []
    const round = text.slice(Math.max(0, match.index - 40), match.index + match[0].length + 40).replace(/\s+/g, ' ')
    return [`${file} says "${match[0]}": ...${round}...`]
  })
  assert.deepEqual(found.slice(0, 10), [], `${found.length} text files of the build name the pack or say "AI-made"`)
})
