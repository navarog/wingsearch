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
import {
  SITE, PREVIEW, RULINGS_FILE, RULINGS_URL, DAILY_FILE, DAILY_URL, DAILY_TITLE, cardUrl, loadCards, plainText, previewFile, previewUrl,
  readRulesPage,
} from './card-pages.mjs'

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
// The daily puzzle's page, /birdle. Empty when missing, like a card page.
const daily = existsSync(join(dist, DAILY_FILE)) ? read(DAILY_FILE) : ''
const first = (html, pattern) => (html.match(pattern) || [])[1] ?? ''
// The rules question page, /rulings. Empty when missing, like a card page.
const rulings = existsSync(join(dist, RULINGS_FILE)) ? read(RULINGS_FILE) : ''
// Whether the site has that page: one line of the app's source, which the generator reads too.
// Without the page the file is the list's own page under that name (rules-page.test.mjs holds it).
const rulesPage = readRulesPage()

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
  const all = [...pages.map(p => p.html), ...(rulesPage ? [rulings] : []), shell]
  const titles = all.map(html => first(html, /<title>([^<]*)<\/title>/))
  assert.equal(new Set(titles).size, titles.length)
  const descriptions = all.map(html => first(html, /<meta name="description" content="([^"]*)">/))
  assert.equal(new Set(descriptions).size, descriptions.length)
})

// In the app a bird's page shows the power on the drawn card, and keeps it in words under a fold
// that is closed when the page opens. A crawler, a link preview and a reader without JavaScript get
// this file instead, where nothing is folded: it has to say the power, with its kind in words, once.
test('every bird\'s page says its power in words, with its kind, once', () => {
  const KINDS = { brown: 'When activated', white: 'When played', pink: 'Once between turns', teal: 'Round end', yellow: 'Game end' }
  const words = html => unescape(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').replace(/\s+([;:,.])/g, '$1')
  const birds = pages.filter(({ card }) => card.Color && card['Power text'])
  assert.ok(birds.length > 600, `birds with a power: ${birds.length}`)
  for (const { card, html } of birds) {
    const page = words(first(html, /<app-root>([\s\S]*)<\/app-root>/))
    const power = words(plainText(card['Power text']))
    assert.ok(power.length > 10 && KINDS[card.Color], `${card.id}: a power of a kind the page has words for`)
    assert.equal(page.split(`${KINDS[card.Color]}: ${power}`).length - 1, 1, `${card.id} ${nameOf(card)}: "${KINDS[card.Color]}: ${power}"`)
    assert.equal(page.split(power).length - 1, 1, `${card.id} ${nameOf(card)}: the power's words a second time`)
  }
  // And a bird without one says so, so that the page of no bird is silent about its power.
  for (const { card, html } of pages.filter(({ card }) => card.CardType === 'Bird' && !card['Power text']))
    assert.ok(words(first(html, /<app-root>([\s\S]*)<\/app-root>/)).includes('This bird has no power.'), `${card.id} ${nameOf(card)}`)
})

// /rulings is a route of the app. Pages serves rulings.html for it with status 200; without the
// file the address would be answered by 404.html with status 404, as every card once was.
test('the rules question page is a real page: its own title, canonical URL and summary', {
  skip: !rulesPage && 'the site has no rules question page (src/app/store/rules-page.ts); rules-page.test.mjs holds what the build has then',
}, () => {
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

// /birdle is a route of the app. Pages serves birdle.html for it with status 200; without the file
// the address is answered from 404.html with status 404, as every card's address once was.
test('the daily puzzle has a page of its own, with its own title, address and description', () => {
  assert.ok(daily, `${DAILY_FILE} exists`)
  assert.equal(unescape(first(daily, /<title>([^<]*)<\/title>/)), DAILY_TITLE)
  assert.ok(daily.includes(`<link rel="canonical" href="${DAILY_URL}">`), 'canonical')
  assert.ok(daily.includes(`<meta property="og:url" content="${DAILY_URL}">`), 'og:url')
  // The page begins with a block in the band's place, which says nothing and is kept from a screen
  // reader, and then its summary (e2e/look-birdle.spec.ts holds where each stands in a browser).
  assert.match(daily,
    /<app-root>\s*<div class="band-room" aria-hidden="true"><\/div>\s*<article class="card-summary daily-summary" lang="en">\s*<h1>Birdle<\/h1>\s*<p>Guess today&#39;s bird<\/p>/)
  assert.equal(unescape(first(daily, /<meta property="og:title" content="([^"]*)">/)), DAILY_TITLE)
  // The address is /birdle. Nothing is kept for /daily, where the puzzle was while it was being
  // built: without a file, Pages answers that address from 404.html, as any address the site
  // does not have.
  assert.equal(DAILY_URL, 'https://navarog.github.io/wingsearch/birdle')
  assert.ok(!existsSync(join(dist, 'daily.html')), 'the build has a page for /daily')
  assert.ok(!read('sitemap.xml').includes('/wingsearch/daily'), 'the sitemap lists /daily')
  assert.equal(daily.split('<title>').length - 1, 1)
  assert.equal(daily.split('<meta name="description"').length - 1, 1)
  assert.equal(daily.split('<meta property="og:description"').length - 1, 1)
  assert.notEqual(first(daily, /<meta name="description" content="([^"]*)">/), first(shell, /<meta name="description" content="([^"]*)">/))
})

// The puzzle is called Birdle, and what it is the site says in its own words. "Wordle" is another
// publisher's name: the site prints it nowhere, in no language, and no link preview holds it. So
// every file of the build that is text is looked through: the pages, the scripts, the styles, the
// card data, the language files and the files beside them.
test('no file of the built site spells out the name of another publisher\'s game', () => {
  const TEXT = /\.(html|js|css|json|xml|txt|webmanifest|svg)$/
  const files = readdirSync(dist, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile() && TEXT.test(entry.name))
    .map(entry => join(entry.parentPath, entry.name))
  assert.ok(files.length > cards.length + 30, `only ${files.length} files looked through`)
  for (const name of ['index.html', DAILY_FILE, 'ngsw.json', join('assets', 'data', 'i18n', 'de.json'), join('card', '2.html')])
    assert.ok(files.includes(join(dist, name)), `${name} was not looked through`)
  assert.ok(files.some(file => file.endsWith('.js') && readFileSync(file, 'utf8').includes('app-daily-page')), 'the puzzle\'s script')
  assert.deepEqual(files.filter(file => /wordle/i.test(readFileSync(file, 'utf8'))).map(file => file.slice(dist.length + 1)), [])
})

// Which bird is the day's is worked out in the visitor's browser. The page that is served, and so
// its link preview, is the same every day and must not be able to say.
test('the daily puzzle\'s page names no bird and no card\'s preview picture', () => {
  assert.equal(first(daily, /<meta property="og:image" content="([^"]*)">/), `${SITE}assets/ogimage.jpg`)
  assert.doesNotMatch(daily, /\/preview\/|\/card\//)
  // Everything of the page that is not the shell's own: the head tags and the summary.
  const shellLines = new Set(shell.split('\n'))
  const added = unescape(daily.split('\n').filter(line => !shellLines.has(line)).join('\n')).toLowerCase()
  assert.ok(added.includes('guess today'), 'the page has its own lines')
  for (const card of cards.filter(c => c['Common name'])) {
    assert.ok(!added.includes(card['Common name'].toLowerCase()), `${DAILY_FILE} names ${card['Common name']}`)
    assert.ok(!added.includes(card['Scientific name'].toLowerCase()), `${DAILY_FILE} names ${card['Scientific name']}`)
  }
})

test('the sitemap lists exactly the home page, the rules question page while the site has it, the daily puzzle and every card page', () => {
  assert.ok(existsSync(join(dist, 'sitemap.xml')), 'sitemap.xml exists')
  const locs = [...read('sitemap.xml').matchAll(/<loc>([^<]*)<\/loc>/g)].map(m => m[1])
  assert.deepEqual(locs, [SITE, ...(rulesPage ? [RULINGS_URL] : []), DAILY_URL, ...cards.map(c => cardUrl(c.id))])
  assert.ok(locs.every(u => u.startsWith('https://navarog.github.io/wingsearch/')))
})

test('robots.txt points at the sitemap', () => {
  assert.ok(existsSync(join(dist, 'robots.txt')), 'robots.txt exists')
  assert.match(read('robots.txt'), /^Sitemap: https:\/\/navarog\.github\.io\/wingsearch\/sitemap\.xml$/m)
})

// Every relative src/href resolves against <base href>, exactly as the browser resolves it.
test('no page links to a file the build does not have', () => {
  const checked = new Set()
  for (const { card, html } of [
    ...pages, { card: { id: 'index' }, html: shell }, { card: { id: 'rulings' }, html: rulings }, { card: { id: 'birdle' }, html: daily },
  ]) {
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
  assert.deepEqual(assets(daily), expected, DAILY_FILE)
})

// The puzzle's code is not in the list's first load: the page fetches it when it is opened. So
// the shell must not load, or ask the browser to fetch ahead, the file that holds it.
test('no page loads the daily puzzle\'s code up front', () => {
  const scripts = readdirSync(dist).filter(name => name.endsWith('.js'))
  const puzzle = scripts.filter(name => read(name).includes('app-daily-page'))
  assert.equal(puzzle.length, 1, `the puzzle's page is in one file of its own: ${puzzle}`)
  assert.ok(!shell.includes(puzzle[0]), `index.html names ${puzzle[0]}`)
  assert.ok(!daily.includes(puzzle[0]), `${DAILY_FILE} names ${puzzle[0]}`)
  // The file the shell starts with reaches it only through an import() that runs when asked.
  const main = scripts.find(name => /^main-.*\.js$/.test(name))
  assert.match(read(main), new RegExp(`import\\("\\./${puzzle[0].replace('.', '\\.')}"\\)`))
})

test('404.html is still the app shell, so unknown paths still load the app', () => {
  assert.equal(read('404.html'), shell)
})

// The service worker answers every navigation with its cached index.html. The card pages must not
// be in its manifest: 808 prefetched copies of the shell would be pointless, and it is the shell
// in ngsw.json that has to match the one this build deploys. The daily puzzle's page is the same
// case: /birdle is a navigation, so the worker answers it from index.html, with or without a
// connection, and the app shows the puzzle from the address.
test('the service worker manifest knows index.html and none of the card pages', () => {
  const ngsw = JSON.parse(read('ngsw.json'))
  const urls = [...Object.keys(ngsw.hashTable), ...ngsw.assetGroups.flatMap(g => g.urls)]
  assert.ok(urls.some(u => u.endsWith('/index.html')))
  assert.deepEqual(urls.filter(u => /\/card\/|\/preview\/|sitemap\.xml|robots\.txt|rulings\.html|birdle\.html|daily\.html/.test(u)), [])
})

// What the worker must have for the puzzle to open without a connection: its code, which is a
// script of the build like any other and so in the group the worker fetches by itself, and a
// navigation to /birdle not being one of the addresses the worker leaves to the network.
test('the service worker fetches the daily puzzle\'s code by itself and answers /birdle as a navigation', () => {
  const ngsw = JSON.parse(read('ngsw.json'))
  const puzzle = readdirSync(dist).filter(name => name.endsWith('.js') && read(name).includes('app-daily-page'))
  const app = ngsw.assetGroups.find(group => group.name === 'app')
  assert.equal(app.installMode, 'prefetch')
  assert.ok(app.urls.includes(`${base}${puzzle[0]}`), `${puzzle[0]} is not in the worker's app group`)
  const navigable = url => ngsw.navigationUrls.every(({ positive, regex }) => new RegExp(regex).test(url) === positive)
  assert.ok(navigable(`${base}birdle`), '/birdle is not an address the worker answers from index.html')
  assert.ok(navigable(`${base}card/5`), 'a card is, as before')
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

// No stylesheet draws the painted flycatcher any more, so the build has no copy of it among the
// stylesheets' pictures and the service worker fetches it for nobody ahead of time. The file itself
// still ships under assets/, as every file of that folder does, where nothing asks for it: the
// worker's lazy group names it and keeps it only once a request for it has passed through.
test('the painted flycatcher is drawn by no stylesheet: media/ has no copy of it and no list the service worker fetches by itself names it', () => {
  const ngsw = JSON.parse(read('ngsw.json'))
  assert.deepEqual(readdirSync(join(dist, 'media')).filter(name => /flycatcher/.test(name)), [], 'copies of the painting among the stylesheets\' pictures')
  for (const name of readdirSync(dist).filter(name => /\.css$/.test(name)))
    assert.doesNotMatch(read(name), /flycatcher\.webp/, `${name} draws the painting`)
  const ahead = ngsw.assetGroups.filter(group => group.installMode === 'prefetch')
  assert.ok(ahead.length >= 2, 'the groups that the worker fetches by itself were read')
  for (const group of ahead)
    assert.deepEqual([...group.urls, ...(group.patterns ?? [])].filter(url => /flycatcher/.test(url)), [], `the group ${group.name}, which the worker fetches by itself`)
})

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
