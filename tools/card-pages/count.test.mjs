// Checks, in a real production build, where the count without cookies gets its addresses from.
// Run after `npm run build-pages`, with the other tests on the build:
//
//   npm run test:pages
//   PAGES_DIR=.preview/wingsearch npm run test:pages
//
// The site counts visits with one request the app makes itself (src/app/count.service.ts), to an
// address it reads from two lines of the page it was loaded with:
//
//   <meta name="count-visits" content="…">   empty switches the whole count off, Birdle's with it
//   <meta name="count-views" content="…">    empty: no page views by kind are counted
//
// The build serves many pages: index.html, 404.html, a page for every card, the rules question
// page and Birdle's. A visit can begin on any of them, so each has to carry the same two lines
// as src/index.html, or one line would no longer switch anything for the visits that begin
// elsewhere. And the addresses have to be in those lines alone: an address that had found its
// way into a script would go on counting after the line was emptied.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const dist = resolve(root, process.env.PAGES_DIR || join('dist', 'wingsearch'))

assert.ok(existsSync(join(dist, 'index.html')), `no build at ${dist}; run npm run build-pages first`)

/** A host of the counter's: where it takes counts, and where it serves its own script from. */
const COUNTER_HOST = /goatcounter\.com|zgo\.at/gi

/** The lines of a page that hold a count address, as `name=address`. The builder writes an empty one as a bare `content`. */
const countLines = html => [...html.matchAll(/<meta name="(count-[a-z]+)"([^>]*)>/g)]
  .map(([, name, rest]) => `${name}=${(/\scontent="([^"]*)"/.exec(rest) || [, ''])[1]}`)

const source = countLines(readFileSync(join(root, 'src', 'index.html'), 'utf8'))
const set = source.filter(line => !line.endsWith('=')).length

const pages = ['index.html', '404.html', 'rulings.html', 'birdle.html', ...readdirSync(join(dist, 'card')).map(file => `card/${file}`)]
  .filter(file => file.endsWith('.html'))

test('every page of the build carries the two lines of src/index.html, with the same addresses', () => {
  assert.deepEqual(source.map(line => line.split('=')[0]), ['count-visits', 'count-views'])
  assert.ok(pages.length > 800, `only ${pages.length} pages found`)
  const other = pages.filter(page => countLines(readFileSync(join(dist, page), 'utf8')).join(' ') !== source.join(' '))
  assert.deepEqual(other.slice(0, 5), [], `${other.length} pages do not have the lines ${source.join(' ')}`)
})

test('on every page the counter\'s host is named in those lines alone, and no script comes from another host', () => {
  for (const page of pages) {
    const html = readFileSync(join(dist, page), 'utf8')
    assert.equal((html.match(COUNTER_HOST) || []).length, set, `${page} names a host of the counter outside the two lines`)
    assert.deepEqual(html.match(/<script[^>]+src="(?:https?:)?\/\/[^"]*"/g) || [], [], `${page} loads a script from another host`)
  }
})

test('no script, stylesheet or data file of the build holds a count address', () => {
  const holders = []
  const walk = dir => {
    for (const entry of readdirSync(join(dist, dir), { withFileTypes: true })) {
      const file = dir ? `${dir}/${entry.name}` : entry.name
      if (entry.isDirectory()) walk(file)
      else if (/\.(js|css|json|webmanifest|txt|xml)$/.test(entry.name) && COUNTER_HOST.test(readFileSync(join(dist, file), 'utf8'))) holders.push(file)
      COUNTER_HOST.lastIndex = 0
    }
  }
  walk('')
  assert.deepEqual(holders, [], 'the address belongs in the page\'s two lines, where one line switches the count off')
})
