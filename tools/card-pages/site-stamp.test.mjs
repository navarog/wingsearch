// Checks, in a real production build, that the page says which version of the site it is.
// Run after `npm run build-pages`, with the other tests on the build:
//
//   npm run test:pages
//   PAGES_DIR=.preview/wingsearch npm run test:pages
//
// The footer's last line is `Version <stamp>`: the day and minute at which the site was built, in
// UTC, and the short id of the commit it was built from (src/app/site-stamp.ts). The stamp is
// made by tools/site-stamp.mjs when a command of package.json builds the site, and handed to the
// builder, which writes it into the page's script. A visitor reads it there to see whether the
// page is the newest one, so it has to be the build's own: this reads it from the build.
//
//   - the page's script holds one stamp, in the stamp's form, and no other script holds one;
//   - the stamp's minute is the build's: no later than the moment the builder wrote the service
//     worker's manifest, and not long before it. A stamp that was written into the source would be
//     the same for every build, and older than that from the next build on;
//   - every page of the build names that one script, so every page says the same version;
//   - the name the source reads the stamp by is not left in the build: the builder filled it in.
//
// That the commit is the one that was built is not held here: a build can be older than the
// checkout it lies in.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { STAMP, commit } from '../site-stamp.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const dist = resolve(root, process.env.PAGES_DIR || join('dist', 'wingsearch'))

assert.ok(existsSync(join(dist, 'index.html')), `no build at ${dist}; run npm run build-pages first`)

const index = readFileSync(join(dist, 'index.html'), 'utf8')
const main = /\bmain-[A-Z0-9]{8}\.js\b/.exec(index)?.[0]
const scripts = readdirSync(dist).filter(name => name.endsWith('.js') && name !== 'ngsw-worker.js' && name !== 'safety-worker.js' && name !== 'worker-basic.min.js')
const every = new RegExp(STAMP.source, 'g')
/** The stamps a script holds, each once. */
const stampsOf = name => [...new Set(readFileSync(join(dist, name), 'utf8').match(every) || [])]

test('the page\'s script holds the build\'s stamp, once, and no other script holds one', () => {
  assert.ok(main, 'index.html names the page\'s main script')
  const held = Object.fromEntries(scripts.map(name => [name, stampsOf(name)]).filter(([, stamps]) => stamps.length))
  assert.deepEqual(Object.keys(held), [main], 'the scripts of the build that hold a stamp')
  assert.equal(held[main].length, 1, `the stamps in ${main}: ${held[main].join(' | ')}`)
  // Where the folder is a checkout, the build was made from a commit and the stamp names one. A copy of
  // the tree without its history has the time alone.
  if (commit(root))
    assert.match(held[main][0], /, [0-9a-f]{7}$/, 'the stamp names a commit: the build was made in a checkout')
})

test('the stamp\'s minute is the build\'s own: no later than the builder\'s manifest, and not long before it', () => {
  const [stamp] = stampsOf(main)
  const at = Date.parse(stamp.slice(0, 16).replace(' ', 'T') + ':00Z')
  const { timestamp } = JSON.parse(readFileSync(join(dist, 'ngsw.json'), 'utf8'))
  assert.ok(Number.isFinite(at) && Number.isFinite(timestamp), 'both times are read')
  const after = Math.round((timestamp - at) / 1000)
  assert.ok(after >= 0, `the stamp (${stamp}) is ${-after} s later than the build's manifest: it is not this build's`)
  assert.ok(after < 15 * 60, `the stamp (${stamp}) is ${after} s older than the build's manifest: it is not this build's`)
})

test('the build was handed a stamp: the name the source reads it by is filled in, and the footer\'s line is in the script', () => {
  const script = readFileSync(join(dist, main), 'utf8')
  assert.doesNotMatch(script, /\bSITE_STAMP\b/, 'the builder left the name of the stamp in the script')
  assert.match(script, /Version \{stamp\}/, 'the footer\'s line is in the script')
})

test('every page of the build names the one script that holds the stamp', () => {
  const pages = ['index.html', '404.html', 'birdle.html', 'rulings.html', ...readdirSync(join(dist, 'card')).map(file => `card/${file}`)]
    .filter(file => file.endsWith('.html') && existsSync(join(dist, file)))
  assert.ok(pages.length > 800, `only ${pages.length} pages found`)
  const other = pages.filter(file => !readFileSync(join(dist, file), 'utf8').includes(`src="${main}"`))
  assert.deepEqual(other, [], `pages that do not load ${main}`)
})
