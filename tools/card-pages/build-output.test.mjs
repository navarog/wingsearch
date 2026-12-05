// Checks the card pages in a real production build. Run after `npm run build-pages`:
//
//   npm run test:pages                  # checks dist/wingsearch
//   PAGES_DIR=.preview/wingsearch npm run test:pages
//
// A missing build is a failure, not a skip: CI runs this straight after the build step.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SITE, PREVIEW, RULINGS_FILE, RULINGS_URL, cardUrl, loadCards, previewFile, previewUrl } from './card-pages.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const dist = resolve(root, process.env.PAGES_DIR || join('dist', 'wingsearch'))
const read = path => readFileSync(join(dist, path), 'utf8')

assert.ok(existsSync(join(dist, 'index.html')), `no build at ${dist}; run npm run build-pages first`)

// The ids come from the committed source data, not from the build, so a build that dropped a
// card from its own copy of the data would still be caught.
const cards = loadCards(join(root, 'src', 'assets', 'data'))
const nameOf = card => card['Common name'] || card['Bonus card'].replace(/^\[(automa|Fan Made)\]\s*/i, '')
const shell = read('index.html')
const base = shell.match(/<base href="([^"]*)">/)[1]
// A missing page reads as empty, so the tests below report it instead of the whole file crashing.
const pages = cards.map(card => {
  const file = join('card', `${card.id}.html`)
  return { card, html: existsSync(join(dist, file)) ? read(file) : '' }
})
const first = (html, pattern) => (html.match(pattern) || [])[1] ?? ''
// The rules question page, /rulings. Empty when missing, like a card page.
const rulings = existsSync(join(dist, RULINGS_FILE)) ? read(RULINGS_FILE) : ''

const unescape = text => text.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')

test('every card id has a page, and there are no others', () => {
  const files = readdirSync(join(dist, 'card')).sort()
  assert.deepEqual(files, cards.map(c => `${c.id}.html`).sort())
  assert.equal(files.length, 808)
})

test('each page names its card in the title, the heading and the canonical URL', () => {
  for (const { card, html } of pages) {
    const title = unescape(first(html, /<title>([^<]*)<\/title>/))
    assert.ok(title.includes(nameOf(card)), `${card.id}: ${title}`)
    assert.ok(unescape(first(html, /<h1>([^<]*)<\/h1>/)).includes(nameOf(card)), `${card.id} heading`)
    assert.ok(html.includes(`<link rel="canonical" href="${cardUrl(card.id)}">`), `${card.id} canonical`)
    assert.ok(html.includes(`<meta property="og:url" content="${cardUrl(card.id)}">`), `${card.id} og:url`)
    assert.equal(html.split('<title>').length - 1, 1)
    assert.equal(html.split('<meta name="description"').length - 1, 1)
    assert.equal(html.split('<meta property="og:description"').length - 1, 1)
  }
})

test('titles and descriptions are unique', () => {
  const all = [...pages.map(p => p.html), rulings, shell]
  const titles = all.map(html => first(html, /<title>([^<]*)<\/title>/))
  assert.equal(new Set(titles).size, titles.length)
  const descriptions = all.map(html => first(html, /<meta name="description" content="([^"]*)">/))
  assert.equal(new Set(descriptions).size, descriptions.length)
})

// /rulings is a route of the app. Pages serves rulings.html for it with status 200; without the
// file the address would be answered by 404.html with status 404, as every card once was.
test('the rules question page is a real page: its own title, canonical URL and summary', () => {
  assert.ok(rulings, `${RULINGS_FILE} exists`)
  assert.match(first(rulings, /<title>([^<]*)<\/title>/), /^Rules questions/)
  assert.ok(rulings.includes(`<link rel="canonical" href="${RULINGS_URL}">`), 'canonical')
  assert.ok(rulings.includes(`<meta property="og:url" content="${RULINGS_URL}">`), 'og:url')
  assert.match(rulings, /<app-root>\s*<article class="card-summary" lang="en">\s*<h1>Wingspan rules questions<\/h1>/)
  assert.equal(rulings.split('<title>').length - 1, 1)
  assert.equal(rulings.split('<meta name="description"').length - 1, 1)
  // The file is named after the route the app declares, so the address and the file cannot drift.
  const router = readFileSync(join(root, 'src', 'app', 'store', 'router.ts'), 'utf8')
  assert.equal(`${router.match(/export const RULINGS_PATH = '([^']*)'/)[1]}.html`, RULINGS_FILE)
})

test('the sitemap lists exactly the home page, the rules question page and every card page', () => {
  assert.ok(existsSync(join(dist, 'sitemap.xml')), 'sitemap.xml exists')
  const locs = [...read('sitemap.xml').matchAll(/<loc>([^<]*)<\/loc>/g)].map(m => m[1])
  assert.deepEqual(locs, [SITE, RULINGS_URL, ...cards.map(c => cardUrl(c.id))])
  assert.ok(locs.every(u => u.startsWith('https://navarog.github.io/wingsearch/')))
})

test('robots.txt points at the sitemap', () => {
  assert.ok(existsSync(join(dist, 'robots.txt')), 'robots.txt exists')
  assert.match(read('robots.txt'), /^Sitemap: https:\/\/navarog\.github\.io\/wingsearch\/sitemap\.xml$/m)
})

// Every relative src/href resolves against <base href>, exactly as the browser resolves it.
test('no page links to a file the build does not have', () => {
  const checked = new Set()
  for (const { card, html } of [...pages, { card: { id: 'index' }, html: shell }, { card: { id: 'rulings' }, html: rulings }]) {
    for (const [, ref] of html.matchAll(/\s(?:src|href)="([^"]*)"/g)) {
      if (/^(https?:|data:|#|mailto:)/.test(ref)) continue
      const path = new URL(ref, 'https://example.invalid' + base).pathname
      assert.ok(path.startsWith(base), `${card.id}: ${ref} escapes ${base}`)
      let file = decodeURIComponent(path.slice(base.length))
      if (file === '' || file.endsWith('/')) file += 'index.html'
      if (checked.has(file)) continue
      assert.ok(existsSync(join(dist, file)), `${card.id}: ${ref} -> ${file} is missing`)
      checked.add(file)
    }
  }
  assert.ok(checked.size >= 5, `only ${checked.size} links found`)
})

// The page has to boot the same app the home page boots, or the dialog will not open.
test('each page loads the same scripts and stylesheets as index.html', () => {
  const assets = html => [...html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="([^"]*)"/g)]
    .map(m => m[1]).filter(ref => !ref.startsWith('https://navarog.github.io/'))
  const expected = assets(shell)
  assert.ok(expected.some(ref => /^main-.*\.js$/.test(ref)), 'index.html loads main-*.js')
  for (const { card, html } of pages) assert.deepEqual(assets(html), expected, `${card.id}`)
  assert.deepEqual(assets(rulings), expected, RULINGS_FILE)
})

test('404.html is still the app shell, so unknown paths still load the app', () => {
  assert.equal(read('404.html'), shell)
})

// The service worker answers every navigation with its cached index.html. The card pages must not
// be in its manifest: 808 prefetched copies of the shell would be pointless, and it is the shell
// in ngsw.json that has to match the one this build deploys.
test('the service worker manifest knows index.html and none of the card pages', () => {
  const ngsw = JSON.parse(read('ngsw.json'))
  const urls = [...Object.keys(ngsw.hashTable), ...ngsw.assetGroups.flatMap(g => g.urls)]
  assert.ok(urls.some(u => u.endsWith('/index.html')))
  assert.deepEqual(urls.filter(u => /\/card\/|\/preview\/|sitemap\.xml|robots\.txt|rulings\.html/.test(u)), [])
})

// The link-preview pictures (card-previews.mjs). The limits: Facebook takes up to 8 MB a picture,
// and some chat apps are reported to drop previews over about 300 kB; 80 kB is far inside both and
// still 1.5 times the largest picture measured (53.4 kB). The whole set has to stay under 40 MB; it
// was 36.4 MB when this was written.
const PREVIEW_MAX_BYTES = 80_000
const PREVIEWS_MAX_BYTES = 40_000_000

// Width and height from a JPEG's start-of-frame segment, or null if it is not a baseline or
// progressive JPEG.
function jpegSize(buffer) {
  if (buffer[0] !== 0xff || buffer[1] !== 0xd8) return null
  for (let i = 2; i + 9 < buffer.length;) {
    if (buffer[i] !== 0xff) return null
    const marker = buffer[i + 1]
    if (marker >= 0xc0 && marker <= 0xc2) return { height: buffer.readUInt16BE(i + 5), width: buffer.readUInt16BE(i + 7) }
    i += 2 + buffer.readUInt16BE(i + 2)
  }
  return null
}

test('every card page names its own preview picture, and the home page keeps the site picture', () => {
  for (const { card, html } of pages) {
    const image = previewUrl(card.id)
    assert.equal(first(html, /<meta property="og:image" content="([^"]*)">/), image, `${card.id} og:image`)
    assert.equal(first(html, /<meta name="twitter:image" content="([^"]*)">/), image, `${card.id} twitter:image`)
    assert.equal(first(html, /<meta property="og:image:width" content="([^"]*)">/), String(PREVIEW.width), `${card.id} width`)
    assert.equal(first(html, /<meta property="og:image:height" content="([^"]*)">/), String(PREVIEW.height), `${card.id} height`)
    assert.equal(first(html, /<meta property="og:image:type" content="([^"]*)">/), 'image/jpeg', `${card.id} type`)
    const alt = unescape(first(html, /<meta property="og:image:alt" content="([^"]*)">/))
    assert.ok(alt.startsWith(nameOf(card)), `${card.id} alt: ${alt}`)
    assert.equal(first(html, /<meta name="twitter:image:alt" content="([^"]*)">/), first(html, /<meta property="og:image:alt" content="([^"]*)">/))
  }
  assert.match(shell, /<meta property="og:image" content="https:\/\/navarog\.github\.io\/wingsearch\/assets\/ogimage\.jpg">/)
  assert.ok(existsSync(join(dist, 'assets', 'ogimage.jpg')), 'the home page picture is still shipped')
})

test('every preview picture exists, is a 1200x630 JPEG, and is within its byte limit', () => {
  assert.ok(existsSync(join(dist, PREVIEW.dir)), `no ${PREVIEW.dir}/ in the build; card-previews.mjs did not run`)
  assert.deepEqual(readdirSync(join(dist, PREVIEW.dir)).sort(), cards.map(c => `${c.id}.jpg`).sort(), 'one picture per card and no others')
  let total = 0
  for (const { card } of pages) {
    const file = join(dist, previewFile(card.id))
    const bytes = readFileSync(file)
    assert.deepEqual(jpegSize(bytes), { width: PREVIEW.width, height: PREVIEW.height }, `${card.id}: not a 1200x630 JPEG`)
    assert.ok(bytes.length <= PREVIEW_MAX_BYTES, `${previewFile(card.id)} is ${bytes.length} bytes, over ${PREVIEW_MAX_BYTES}`)
    // A blank or broken picture would be far smaller than any drawn card (the smallest measured is 31.0 kB).
    assert.ok(bytes.length >= 15_000, `${previewFile(card.id)} is only ${bytes.length} bytes`)
    total += statSync(file).size
  }
  assert.ok(total <= PREVIEWS_MAX_BYTES, `the previews add ${total} bytes, over ${PREVIEWS_MAX_BYTES}`)
})
