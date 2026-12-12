// Checks, in a real production build, that the site does not use Google Analytics.
// Run after `npm run build-pages`, with the other tests on the build:
//
//   npm run test:pages
//   PAGES_DIR=.preview/wingsearch npm run test:pages
//
// Until a change asked on 12 Dec 2026 the app loaded Google's tag for a visitor who had said yes
// to a cookie question. It asks nothing now and loads no tag: no file of the build names a host
// of Google, the tag, its data layer or an id of a property, and no page of the build has the
// question, its two choices or "Cookie settings" in it.
// test/no-analytics.test.mjs reads the source for the same, with the same patterns.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { NO_TEXT, found } from '../../test/no-analytics.words.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const dist = resolve(root, process.env.PAGES_DIR || join('dist', 'wingsearch'))

assert.ok(existsSync(join(dist, 'index.html')), `no build at ${dist}; run npm run build-pages first`)

/** Every file of the build that is text, as a path inside it. */
function texts() {
  const files = []
  const walk = dir => {
    for (const entry of readdirSync(join(dist, dir), { withFileTypes: true })) {
      const file = dir ? `${dir}/${entry.name}` : entry.name
      if (entry.isDirectory()) walk(file)
      else if (!NO_TEXT.test(entry.name)) files.push(file)
    }
  }
  walk('')
  return files.sort()
}
const FILES = texts()
const pages = FILES.filter(file => file.endsWith('.html'))

test('no file of the build names a host of Google, the tag, its data layer or an id of a property', () => {
  assert.ok(FILES.length > 1500 && FILES.some(file => /^main-.*\.js$/.test(file)) && FILES.includes('ngsw.json'), `${FILES.length} text files of the build were read`)
  const named = FILES.map(file => [file, found(readFileSync(join(dist, file), 'utf8'))]).filter(([, what]) => what.length)
  assert.deepEqual(named.map(([file, what]) => `${file}: ${what.slice(0, 3).join('; ')}`), [],
    'the site does not use Google Analytics: a file of the build that names it')
})

test('no page of the build has the cookie question, a choice of it or "Cookie settings", and no script of the build draws one', () => {
  assert.ok(pages.length > 800 && pages.includes('index.html') && pages.includes('404.html') && pages.includes('birdle.html'), `${pages.length} pages were read`)
  const asks = /app-consent|Cookie settings|May Google Analytics count|May we count your visit|cookie-settings/
  assert.match('<app-consent _ngcontent-ng-c1></app-consent>', asks)
  assert.deepEqual(pages.filter(page => asks.test(readFileSync(join(dist, page), 'utf8'))), [], 'pages that hold the question')
  const scripts = FILES.filter(file => /^[^/]+\.js$/.test(file))
  assert.ok(scripts.length >= 4, 'the scripts of the build were read')
  assert.deepEqual(scripts.filter(script => asks.test(readFileSync(join(dist, script), 'utf8'))), [], 'scripts that hold the question')
  // No page loads a script, a stylesheet, a picture or a frame from another host: what a page names of another host are links a visitor follows.
  const fromElsewhere = pages.flatMap(page => [...readFileSync(join(dist, page), 'utf8')
    .matchAll(/<(?:script|img|iframe|source|embed|object)\b[^>]*\b(?:src|srcset|data)="(?:https?:)?\/\/([^"/]+)[^"]*"[^>]*>|<link\b[^>]*\brel="(?:stylesheet|preload|modulepreload|prefetch|preconnect|dns-prefetch|icon|manifest)"[^>]*\bhref="(?:https?:)?\/\/([^"/]+)[^"]*"[^>]*>/g)]
    .map(([tag]) => `${page}: ${tag.slice(0, 120)}`))
  assert.deepEqual(fromElsewhere.slice(0, 5), [], 'a page of the build loads a file from another host')
})
