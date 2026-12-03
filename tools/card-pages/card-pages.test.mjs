// Unit checks for the card page generator. These need no build: they run the generator's pieces
// against the committed card data and a stand-in for the built index.html.
//
//   npm run test:pages   (after a build; it runs build-output.test.mjs too)

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  SITE, loadCards, describeCard, renderPage, renderSitemap, renderRobots, escapeHtml, markersToWords, cardUrl,
} from './card-pages.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const cards = loadCards(join(root, 'src', 'assets', 'data'))

const SHELL = `<!doctype html>
<html lang="en">
<head>
  <title>Wingsearch - Wingspan cards search</title>
  <base href="/wingsearch/">
  <meta name="description" content="Browse all cards of popular board game Wingspan">
  <meta property="og:description" content="Not sure how to play a card?" />
</head>
<body><app-root></app-root></body>
</html>`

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
  }
})

test('icon markers become words', () => {
  assert.equal(markersToWords('Gain 1 [fish]. Tuck 1 [card].'), 'Gain 1 fish. Tuck 1 card.')
  assert.equal(markersToWords('[no-food]'), 'no food')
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
})

test('the sitemap and robots.txt use absolute URLs on the live site', () => {
  const xml = renderSitemap([SITE, cardUrl(2)])
  assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"\?>/)
  assert.match(xml, /<loc>https:\/\/navarog\.github\.io\/wingsearch\/card\/2<\/loc>/)
  assert.match(renderRobots(), /^Sitemap: https:\/\/navarog\.github\.io\/wingsearch\/sitemap\.xml$/m)
  assert.equal(escapeHtml('a&b'), 'a&amp;b')
})
