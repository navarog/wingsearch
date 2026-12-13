// Unit checks for the card page generator. These need no build: they run the generator's pieces
// against the committed card data and a stand-in for the built index.html.
//
//   npm run test:pages   (after a build; it runs build-output.test.mjs too)

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { join, dirname } from 'node:path'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  SITE, loadCards, describeCard, renderPage, renderSitemap, renderRobots, escapeHtml, markersToWords, cardUrl,
  PREVIEW, previewFile, previewUrl, renderRulingsPage, RULINGS_URL, RULINGS_TITLE,
  renderDailyPage, DAILY_FILE, DAILY_URL, DAILY_NAME, DAILY_TITLE, DAILY_DESCRIPTION, DAILY_PAGE_STYLE,
} from './card-pages.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const cards = loadCards(join(root, 'src', 'assets', 'data'))

// The shell names its own link preview, as src/index.html does: what a shared link to the home page shows.
const SHELL = `<!doctype html>
<html lang="en">
<head>
  <title>Wingsearch - Wingspan cards search</title>
  <base href="/wingsearch/">
  <meta name="description" content="Browse all cards of popular board game Wingspan">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Wingsearch">
  <meta property="og:title" content="Wingsearch - Wingspan cards search">
  <meta property="og:url" content="https://navarog.github.io/wingsearch/">
  <meta property="og:image" content="https://navarog.github.io/wingsearch/assets/ogimage.jpg">
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:type" content="image/jpeg">
  <meta property="og:image:alt" content="The logo of Wingsearch, above the words: Wingsearch.">
  <meta property="og:description" content="Not sure how to play a card?" />
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:image" content="https://navarog.github.io/wingsearch/assets/ogimage.jpg">
  <meta name="twitter:image:alt" content="The logo of Wingsearch, above the words: Wingsearch.">
</head>
<body><app-root></app-root></body>
</html>`

// The lines of a link preview. A page has each of them once.
const PREVIEW_LINES = [
  'property="og:type"', 'property="og:site_name"', 'property="og:title"', 'property="og:url"', 'property="og:description"',
  'property="og:image"', 'property="og:image:width"', 'property="og:image:height"', 'property="og:image:type"', 'property="og:image:alt"',
  'name="twitter:card"', 'name="twitter:image"', 'name="twitter:image:alt"',
]
// The shell as it was while it named a picture and a description and nothing else of its preview.
const BARE_SHELL = SHELL.split('\n').filter(line =>
  !/(og:type|og:site_name|og:title|og:url|og:image:type|og:image:alt|twitter:card|twitter:image|twitter:image:alt)"/.test(line)).join('\n')

test('the data has the three kinds of card the /card/:id route resolves', () => {
  const kinds = new Set(cards.map(c => c.CardType))
  assert.deepEqual([...kinds].sort(), ['Bird', 'Bonus', 'Hummingbird'])
  assert.equal(new Set(cards.map(c => c.id)).size, cards.length, 'card ids are unique')
})

test('every card gets a unique title that names it', () => {
  const titles = new Set()
  for (const card of cards) {
    const info = describeCard(card)
    assert.ok(info.title.startsWith(info.name + ' – Wingspan '), info.title)
    assert.ok(!titles.has(info.title), `duplicate title ${info.title}`)
    titles.add(info.title)
  }
})

test('descriptions are plain text of a sensible length', () => {
  for (const card of cards) {
    const { description, id } = describeCard(card)
    assert.ok(description.length >= 40 && description.length <= 300, `${id}: ${description.length} chars`)
    assert.doesNotMatch(description, /[<>]|\[[a-z_-]+\]|undefined|null/, `${id}: ${description}`)
    // A marker glued to a number used to come out as "3point"; counts agree with their noun.
    assert.doesNotMatch(description, /\d(points?|eggs?|cards?)\b|\b1 (points|eggs)\b|\b(0|[2-9]|\d\d+) (point|egg)\b/, `${id}: ${description}`)
    assert.doesNotMatch(description, /from the Wingspan|from the Asia/, `${id}: ${description}`)
  }
})

test('bonus scoring reads as points, and the table conditions read as a list', () => {
  const describe = id => describeCard(cards.find(c => c.id === id)).description
  assert.match(describe(1000), /Scoring: 2 to 3 birds: 3 points; 4\+ birds: 7 points\.$/)
  assert.match(describe(1050), /from Wingspan Asia\. Difficulty: Birds that are worth; Eaglet: 2 or 3 points; Eagle: 3 or 4 points;/)
})

test('the fan-made bonus card says so, and does not claim a set', () => {
  const info = describeCard(cards.find(c => /^\[Fan Made\]/.test(c['Bonus card'] || '')))
  assert.equal(info.name, 'Caprimulgiform Specialist (fan-made)')
  assert.match(info.description, /a fan-made Wingspan bonus card, not an official one\./)
  assert.doesNotMatch(info.description, /base game/)
})

// The app puts this title back once the person leaves the card a card page was served for.
test('the home title the app restores is the title of src/index.html', () => {
  const index = readFileSync(join(root, 'src', 'index.html'), 'utf8').match(/<title>([^<]*)<\/title>/)[1]
  const display = readFileSync(join(root, 'src', 'app', 'display', 'display.component.ts'), 'utf8')
  assert.equal(display.match(/export const HOME_TITLE = '([^']*)'/)[1], index)
})

test('icon markers become words', () => {
  assert.equal(markersToWords('Gain 1 [fish]. Tuck 1 [card].'), 'Gain 1 fish. Tuck 1 card.')
  assert.equal(markersToWords('[no-food]'), 'no food')
  assert.equal(markersToWords('2 to 3 birds: 3[point]; 1[point] per [egg]'), '2 to 3 birds: 3 points; 1 point per egg')
  assert.equal(markersToWords('gain 1[fish]'), 'gain 1 fish')
  assert.equal(markersToWords('lay 2 [egg], tuck 1 [card], roll 3 [die]'), 'lay 2 eggs, tuck 1 card, roll 3 dice')
})

test('a bird page carries its own head tags and a summary inside <app-root>', () => {
  const osprey = cards.find(c => c['Common name'] === 'Osprey')
  const html = renderPage(SHELL, describeCard(osprey))
  assert.match(html, /<title>Osprey – Wingspan bird card \| Wingsearch<\/title>/)
  assert.match(html, new RegExp(`<link rel="canonical" href="${SITE}card/${osprey.id}">`))
  assert.match(html, new RegExp(`<meta property="og:url" content="${SITE}card/${osprey.id}">`))
  assert.match(html, /<meta property="og:title" content="Osprey – Wingspan bird card \| Wingsearch">/)
  assert.match(html, /<meta name="description" content="Osprey \(Pandion haliaetus\), a Wingspan bird card/)
  assert.match(html, /<app-root>\n<article class="card-summary" lang="en">\n<h1>Osprey<\/h1>/)
  assert.doesNotMatch(html, /Browse all cards of popular board game Wingspan|Not sure how to play a card/)
  assert.match(html, /<base href="\/wingsearch\/">/, 'the base href is left alone')
})

test('a card page names its own preview picture, with its size and a description', () => {
  const osprey = cards.find(c => c['Common name'] === 'Osprey')
  const html = renderPage(SHELL, describeCard(osprey))
  const image = `${SITE}preview/${osprey.id}.jpg`
  assert.equal(previewUrl(osprey.id), image)
  assert.equal(previewFile(osprey.id), `preview/${osprey.id}.jpg`)
  assert.match(html, new RegExp(`<meta property="og:image" content="${image}">`))
  assert.match(html, new RegExp(`<meta name="twitter:image" content="${image}">`))
  assert.match(html, /<meta property="og:image:width" content="1200">/)
  assert.match(html, /<meta property="og:image:height" content="630">/)
  assert.match(html, /<meta property="og:image:type" content="image\/jpeg">/)
  const alt = 'Osprey, a Wingspan bird card, as drawn on Wingsearch, an unofficial fan site'
  assert.match(html, new RegExp(`<meta property="og:image:alt" content="${alt}">`))
  assert.match(html, new RegExp(`<meta name="twitter:image:alt" content="${alt}">`))
  assert.doesNotMatch(html, /ogimage\.jpg/, 'the home page picture is replaced, not repeated')
  for (const tag of ['og:image', 'og:image:width', 'og:image:height']) {
    assert.equal(html.split(`<meta property="${tag}" `).length - 1, 1, tag)
  }
  assert.deepEqual([PREVIEW.width, PREVIEW.height, PREVIEW.type], [1200, 630, 'image/jpeg'])
})

// The shell names what a link to the home page shows. A page that says a line for itself takes the
// shell's out, or it would say the thing twice, the home page's first.
test('a page says each line of its link preview once, and a card\'s page says only its own', () => {
  const osprey = cards.find(c => c['Common name'] === 'Osprey')
  const card = renderPage(SHELL, describeCard(osprey))
  for (const [what, html] of [['a card', card], ['the rules question page', renderRulingsPage(SHELL)], ['Birdle', renderDailyPage(SHELL)]]) {
    for (const line of PREVIEW_LINES) assert.equal(html.split(`<meta ${line} `).length - 1, 1, `${what}: ${line}`)
    assert.equal(html.split('<link rel="canonical"').length - 1, 1, `${what}: canonical`)
    assert.doesNotMatch(html, /content="Wingsearch - Wingspan cards search"|content="https:\/\/navarog\.github\.io\/wingsearch\/"/, `${what}: the home page's title or address`)
  }
  assert.doesNotMatch(card, /The logo of Wingsearch|ogimage/, 'a card\'s page keeps nothing of the home page\'s picture')
  // And it is the page it was before the shell named a preview of its own, letter for letter.
  assert.equal(SHELL.split('\n').length - BARE_SHELL.split('\n').length, 9)
  assert.equal(card, renderPage(BARE_SHELL, describeCard(osprey)))
})

// The rules question page and Birdle have no picture of their own. They show the site's, so they
// keep what the shell says of it, and say their own title and address.
test('the rules question page and Birdle keep the shell\'s picture, with its type and what it shows', () => {
  const kept = ['og:image', 'og:image:width', 'og:image:height', 'og:image:type', 'og:image:alt', 'twitter:image', 'twitter:image:alt']
  const lineOf = (html, name) => html.split('\n').filter(line => new RegExp(`<meta (property|name)="${name}" `).test(line))
  for (const [what, html, title, url] of [
    ['the rules question page', renderRulingsPage(SHELL), RULINGS_TITLE, RULINGS_URL], ['Birdle', renderDailyPage(SHELL), DAILY_TITLE, DAILY_URL],
  ]) {
    for (const name of kept) assert.deepEqual(lineOf(html, name), lineOf(SHELL, name), `${what}: ${name}`)
    assert.deepEqual(lineOf(html, 'og:title'), [`  <meta property="og:title" content="${escapeHtml(title)}">`], `${what}: og:title`)
    assert.deepEqual(lineOf(html, 'og:url'), [`  <meta property="og:url" content="${url}">`], `${what}: og:url`)
    assert.deepEqual(lineOf(html, 'twitter:card'), ['  <meta name="twitter:card" content="summary_large_image">'], `${what}: twitter:card`)
  }
  // With a shell that names no such lines, they are the pages they were.
  assert.doesNotMatch(renderDailyPage(BARE_SHELL), /og:image:type|og:image:alt|twitter:image/)
  assert.doesNotMatch(renderRulingsPage(BARE_SHELL), /og:image:type|og:image:alt|twitter:/)
})

test('the fan-made bonus card\'s picture description does not say "fan-made" twice', () => {
  const html = renderPage(SHELL, describeCard(cards.find(c => /^\[Fan Made\]/.test(c['Bonus card'] || ''))))
  assert.match(html, /content="Caprimulgiform Specialist \(fan-made\), a Wingspan bonus card, as drawn on Wingsearch/)
})

test('card text is escaped, and only the bonus cards\' own formatting tags survive', () => {
  const tricky = {
    id: 9999, CardType: 'Bird', 'Common name': 'Bird <script>alert(1)</script> & "Co"', 'Scientific name': 'X y',
    Set: 'core', Color: 'brown', 'Power text': 'Gain 1 [fish] <img src=x onerror=alert(1)> & <b>more</b>.',
    'Victory points': 1, 'Nest type': 'bowl', 'Egg limit': 1, Wingspan: 10, Forest: 'X', Fish: 1,
  }
  const html = renderPage(SHELL, describeCard(tricky))
  assert.doesNotMatch(html, /<script>alert|<img src=x/)
  assert.match(html, /Bird &lt;script&gt;alert\(1\)&lt;\/script&gt; &amp; &quot;Co&quot;/)
  assert.match(html, /Gain 1 fish &lt;img src=x onerror=alert\(1\)&gt; &amp; <b>more<\/b>\./)
})

test('a shell the generator does not recognise is an error, not a silent copy', () => {
  const info = describeCard(cards[0])
  assert.throws(() => renderPage(SHELL.replace('<app-root></app-root>', '<app-root>x</app-root>'), info), /app-root/)
  assert.throws(() => renderPage(SHELL.replace(/<title>.*<\/title>/, ''), info), /title/)
  assert.throws(() => renderPage(SHELL.replace(/<meta property="og:image" [^>]*>/, ''), info), /og:image/)
})

// /rulings is a route of the app; without a file of its own Pages would answer it with status 404.
test('the rules question page carries its own head tags, the site picture and a summary', () => {
  const html = renderRulingsPage(SHELL)
  assert.equal(RULINGS_URL, 'https://navarog.github.io/wingsearch/rulings')
  assert.match(html, new RegExp(`<title>${RULINGS_TITLE.replace('|', '\\|')}</title>`))
  assert.match(html, /<link rel="canonical" href="https:\/\/navarog\.github\.io\/wingsearch\/rulings">/)
  assert.match(html, /<meta property="og:url" content="https:\/\/navarog\.github\.io\/wingsearch\/rulings">/)
  assert.match(html, /<meta name="description" content="Type a Wingspan rules question in plain words/)
  assert.match(html, /<meta property="og:description" content="Type a Wingspan rules question in plain words/)
  assert.match(html, /<app-root>\n<article class="card-summary" lang="en">\n<h1>Wingspan rules questions<\/h1>/)
  // A ruling's text is the site's summary of an answer (the note beside each ruling says so), and
  // this page says the same of what it shows: it used to say "rulings as they are".
  assert.match(html, /<p>The page shows each ruling in this site's summary, with its source\. It does not write an answer of its own\.<\/p>/)
  assert.doesNotMatch(html, /rulings as they are/)
  assert.match(html, /<meta property="og:image" content="https:\/\/navarog\.github\.io\/wingsearch\/assets\/ogimage\.jpg">/)
  assert.doesNotMatch(html, /Browse all cards of popular board game Wingspan|Not sure how to play a card/)
  assert.throws(() => renderRulingsPage(SHELL.replace('<app-root></app-root>', '<app-root>x</app-root>')), /app-root/)
})

// /birdle is a route of the app; without a file of its own Pages would answer it with status 404.
test('the daily puzzle has a page with its own head tags, and it names no bird', () => {
  const html = renderDailyPage(SHELL)
  assert.equal(DAILY_URL, 'https://navarog.github.io/wingsearch/birdle')
  assert.equal(DAILY_FILE, 'birdle.html')
  assert.ok(html.includes(`<title>${escapeHtml(DAILY_TITLE)}</title>`), 'title')
  assert.match(html, /<link rel="canonical" href="https:\/\/navarog\.github\.io\/wingsearch\/birdle">/)
  assert.match(html, /<meta property="og:url" content="https:\/\/navarog\.github\.io\/wingsearch\/birdle">/)
  assert.ok(html.includes(`<meta name="description" content="${escapeHtml(DAILY_DESCRIPTION)}">`), 'description')
  assert.ok(html.includes(`<meta property="og:description" content="${escapeHtml(DAILY_DESCRIPTION)}">`), 'og:description')
  // The puzzle's name heads the page and its link preview, and the line under it says what it is.
  // Above the summary stands the room of the band, which the app draws at the page's head: the
  // summary begins where the puzzle's page then begins.
  assert.match(html, /<app-root>\s*<div class="band-room" aria-hidden="true"><\/div>\s*<article class="card-summary daily-summary" lang="en">\s*<h1>Birdle<\/h1>\s*<p>Guess today&#39;s bird<\/p>/)
  // The page says the room's height and the summary's place in its own head, once, so that it
  // stands at one place before the stylesheet is there and after. The room's colour is the look's
  // token for the band, and the page writes no colour out.
  assert.equal(html.split(DAILY_PAGE_STYLE).length - 1, 1, 'the page\'s own rules, once')
  assert.ok(html.indexOf(DAILY_PAGE_STYLE) < html.indexOf('</head>'), 'the page\'s own rules are in its head')
  assert.match(DAILY_PAGE_STYLE, /^<style>\.band-room\{height:\d+px;background:var\(--ws-band\)\}/)
  assert.doesNotMatch(DAILY_PAGE_STYLE, /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i)
  // No other page has the room: a card's page and the rules question page are drawn over the list.
  assert.doesNotMatch(renderRulingsPage(SHELL), /band-room/)
  assert.ok(DAILY_TITLE.startsWith('Birdle – '), 'the title begins with the name')
  assert.ok(html.includes(`<meta property="og:title" content="${escapeHtml(DAILY_TITLE)}">`), 'og:title')
  // The link preview keeps the site's picture: a picture of the day's bird would give it away.
  assert.match(html, /<meta property="og:image" content="https:\/\/navarog\.github\.io\/wingsearch\/assets\/ogimage\.jpg">/)
  assert.doesNotMatch(html, /\/preview\//)
  // What the generator adds to the shell holds no bird's name, in either spelling the data has.
  const added = html.split('\n').filter(line => !SHELL.includes(line)).join('\n').toLowerCase()
  for (const card of cards.filter(c => c['Common name'])) {
    assert.ok(!added.includes(card['Common name'].toLowerCase()), `the page names ${card['Common name']}`)
    assert.ok(!added.includes(card['Scientific name'].toLowerCase()), `the page names ${card['Scientific name']}`)
  }
  assert.throws(() => renderDailyPage(SHELL.replace('<app-root></app-root>', '<app-root>x</app-root>')), /app-root/)
  assert.throws(() => renderDailyPage(SHELL.replace(/<title>.*<\/title>/, '')), /title/)
})

// The app sets this title when the puzzle is opened from the list, and the built page is served with it.
test('the puzzle\'s title and address in the app are those of its built page', () => {
  const route = readFileSync(join(root, 'src', 'app', 'daily', 'daily-route.ts'), 'utf8')
  assert.equal(route.match(/export const DAILY_TITLE = '((?:[^'\\]|\\.)*)'/)[1].replace(/\\'/g, "'"), DAILY_TITLE)
  assert.equal(route.match(/export const DAILY_NAME = '([^']*)'/)[1], DAILY_NAME)
  assert.equal(SITE + route.match(/export const DAILY_PATH = '([^']*)'/)[1], DAILY_URL)
  const share = readFileSync(join(root, 'src', 'app', 'daily', 'daily-share.ts'), 'utf8')
  assert.equal(share.match(/export const DAILY_URL = '([^']*)'/)[1], DAILY_URL)
})

test('the sitemap and robots.txt use absolute URLs on the live site', () => {
  const xml = renderSitemap([SITE, cardUrl(2)])
  assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"\?>/)
  assert.match(xml, /<loc>https:\/\/navarog\.github\.io\/wingsearch\/card\/2<\/loc>/)
  assert.match(renderRobots(), /^Sitemap: https:\/\/navarog\.github\.io\/wingsearch\/sitemap\.xml$/m)
  assert.equal(escapeHtml('a&b'), 'a&amp;b')
})
