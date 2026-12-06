// The "Fan art" part of a bird's page, on the pages written at build time: the part as text, with
// the credits and the way to send a picture. The first tests run the generator's pieces on the
// committed data and on made-up records; the last ones read a real production build.
//
//   npm run test:pages                  # checks dist/wingsearch
//   PAGES_DIR=.preview/wingsearch npm run test:pages
//
// A missing build is a failure, not a skip: CI runs this straight after the build step.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describeCard, describeFanArt, loadCards, loadFanArt, renderFanArt, renderSummary, submitArtUrl } from './card-pages.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const data = join(root, 'src', 'assets', 'data')
const cards = loadCards(data)
const art = loadFanArt(data)
const named = name => cards.find(card => card['Common name'] === name)
const escaped = text => text.replace(/&/g, '&amp;')

// A record as scripts/bird-art writes one, made up: the players' pack of the repository is empty.
const record = (card, more = {}) => ({
  bird: card['Common name'], scientific: card['Scientific name'], name: 'Jane Example', link: 'https://example.org/jane',
  licence: 'CC-BY-4.0', date: '2026-12-01', issue: 12, changes: 'resized, WebP', sha256: '0'.repeat(64), ...more,
})
const withPicture = (card, more) => ({ ...art, pictures: { [card.id]: record(card, more) } })
const part = (card, of = art) => renderFanArt(describeCard(card, of).fanArt).join('\n')
const SUBMIT = '<p><a href="[^"]+" target="_blank" rel="noopener noreferrer">Submit your art</a> \\(opens GitHub in a new tab\\)</p>\n'
  + '<p class="card-summary-note">You need a GitHub account\\. The picture must be your own work and not made with AI\\.</p>$'

test('a bird with nothing has the heading, the sentence that says so and the way to send a picture', () => {
  const wigeon = named('Chiloé Wigeon')
  assert.match(part(wigeon), new RegExp('^<h2>Fan art</h2>\n<p>No fan art for this bird yet\\.</p>\n' + SUBMIT))
  assert.ok(part(wigeon).includes(`<a href="${escaped(submitArtUrl('Chiloé Wigeon', wigeon.id))}"`))
  // A hummingbird card has the part too.
  assert.match(part(named('Amethyst Woodstar')), new RegExp('^<h2>Fan art</h2>\n<p>No fan art for this bird yet\\.</p>\n' + SUBMIT))
})

test('a bird Robbie has drawn has the site\'s credit for him, and no sentence that there is nothing', () => {
  const redstart = named('American Redstart')
  assert.match(part(redstart), new RegExp('^<h2>Fan art</h2>\n<ul class="card-summary-art"><li>Drawn by Robbie with the help from '
    + '<a href="https://github\\.com/nightpool" target="_blank" rel="noopener noreferrer">nightpool</a></li></ul>\n' + SUBMIT))
  assert.deepEqual(Object.keys(art.robbie).map(Number).sort((a, b) => a - b), [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 102])
})

test('a bird of the Fan Art Pack has what the pack adds under a heading of its own', () => {
  const booby = named('Abbott\'s Booby')
  assert.match(part(booby), new RegExp('^<h2>Fan art</h2>\n<h3>Fan Art Pack</h3>\n<p class="card-summary-flavor">'
    + 'Kasey cut this Abbott\'s Booby from construction paper and toilet paper\\.</p>\n'
    + '<p>Beak direction: Fan Art card right, regular card left\\. The beak filter uses the regular card\\.</p>\n' + SUBMIT))
  // The beak is said only where it counts another way: the same 40 birds as in the app.
  const birds = cards.filter(card => card.CardType === 'Bird')
  assert.equal(birds.filter(card => describeFanArt(card, art).pack).length, 255)
  assert.equal(birds.filter(card => describeFanArt(card, art).pack?.beak).length, 40)
  assert.equal(describeFanArt(named('Great Crested Grebe'), art).pack.beak, null)
})

test('a player\'s picture is credited with the name and the link of its record and with its licence', () => {
  const kereru = named('Kererū')
  assert.match(part(kereru, withPicture(kereru)), new RegExp('^<h2>Fan art</h2>\n<ul class="card-summary-art"><li>By '
    + '<a href="https://example\\.org/jane" target="_blank" rel="noopener noreferrer nofollow ugc">Jane Example</a> · '
    + '<a href="https://creativecommons\\.org/licenses/by/4\\.0/" target="_blank" rel="noopener noreferrer license">CC BY 4\\.0</a>'
    + ' · adapted to fit the card</li></ul>\n' + SUBMIT))
})

// The form's second choice is no licence: the artist allowed this site to show the picture, and
// nobody anything else. Its credit prints no licence's name and no link to one.
test('a picture that is shown by its artist\'s permission is credited with the name and that sentence, and with no licence', () => {
  const kereru = named('Kererū')
  const html = part(kereru, withPicture(kereru, { link: undefined, licence: 'Wingsearch-only' }))
  assert.match(html, new RegExp('^<h2>Fan art</h2>\n<ul class="card-summary-art"><li>By Jane Example · '
    + 'The picture is the artist\'s own and is used with permission · adapted to fit the card</li></ul>\n' + SUBMIT))
  const credit = html.match(/<ul class="card-summary-art">.*?<\/ul>/s)[0]
  assert.doesNotMatch(credit, /<a\b|licen[cs]e|creativecommons|\bCC\b|Wingsearch-only/i)
})

test('Robbie\'s drawing comes first, then a player\'s picture, then what the pack adds', () => {
  const woodpecker = named('Acorn Woodpecker')
  const lines = renderFanArt(describeCard(woodpecker, withPicture(woodpecker)).fanArt)
  assert.deepEqual(lines.map(line => line.match(/^<(\w+)/)[1]), ['h2', 'ul', 'h3', 'p', 'p', 'p'])
  assert.deepEqual([...lines[1].matchAll(/<li>([^<]*)/g)].map(([, start]) => start), ['Drawn by Robbie with the help from ', 'By '])
  assert.doesNotMatch(lines.join('\n'), /No fan art/)
})

test('a name is text and a link is an address, whatever a record holds', () => {
  const kereru = named('Kererū')
  const html = part(kereru, withPicture(kereru, { name: '<b>Jane</b> & "Co" <img src=x onerror=alert(1)>', link: 'https://example.org/?a=1&b="2"' }))
  assert.ok(html.includes('<li>By &lt;b&gt;Jane&lt;/b&gt; &amp; &quot;Co&quot; &lt;img src=x onerror=alert(1)&gt; · '), html)
  assert.doesNotMatch(html, /<b>|<img|example\.org/)
  // Only an https address is linked.
  for (const link of ['http://example.org/jane', 'javascript:alert(1)', 'https://example.org/a b', '//example.org', '', 7]) {
    assert.doesNotMatch(part(kereru, withPicture(kereru, { link })), /example\.org|javascript/, String(link))
  }
  assert.match(part(kereru, withPicture(kereru, { link: 'https://example.org/?a=1&b=2' })), /href="https:\/\/example\.org\/\?a=1&amp;b=2"/)
})

test('a record without a name or with a licence the site has no words for is not credited, and its picture is not named', () => {
  const kereru = named('Kererū')
  for (const more of [{ licence: 'CC-BY-SA-4.0' }, { licence: 'CC0-1.0' }, { licence: 'toString' }, { name: ' ' }, { name: 7 }]) {
    assert.match(part(kereru, withPicture(kereru, more)), /^<h2>Fan art<\/h2>\n<p>No fan art for this bird yet\.<\/p>\n/, JSON.stringify(more))
  }
  assert.match(part(kereru, { ...art, pictures: { [kereru.id]: null } }), /No fan art for this bird yet/)
})

test('a bonus card has no such part, and the part stands before the way back to the list', () => {
  const bonus = cards.find(card => card.CardType === 'Bonus')
  assert.equal(describeCard(bonus, art).fanArt, null)
  assert.doesNotMatch(renderSummary(describeCard(bonus, art)), /Fan art|Submit your art/)
  const lines = renderSummary(describeCard(named('Osprey'), art)).split('\n')
  assert.equal(lines.filter(line => line === '<h2>Fan art</h2>').length, 1)
  assert.ok(lines.indexOf('<h2>Fan art</h2>') > lines.findIndex(line => line.startsWith('<dl>')))
  assert.deepEqual(lines.slice(-2), ['<p><a href="./">Search all Wingspan cards</a></p>', '</article>'])
})

// ---- the build ----

const dist = resolve(root, process.env.PAGES_DIR || join('dist', 'wingsearch'))
const built = existsSync(join(dist, 'index.html'))
const page = card => {
  const file = join(dist, 'card', `${card.id}.html`)
  return existsSync(file) ? readFileSync(file, 'utf8') : ''
}
// What a card's page has between the part's heading and the way back to the list.
const partOf = html => html.match(/<h2>Fan art<\/h2>[\s\S]*?(?=<p><a href="\.\/">Search all Wingspan cards<\/a><\/p>)/)?.[0] ?? ''

test('the build has the part on the page of every bird and hummingbird card, and on no other', () => {
  assert.ok(built, `no build at ${dist}; run npm run build-pages first`)
  const shipped = loadFanArt(join(dist, 'assets', 'data'))
  for (const card of cards) {
    const html = page(card)
    const name = card['Common name'] ?? card['Bonus card']
    if (card.CardType === 'Bonus') {
      assert.doesNotMatch(html, /Fan art|Submit your art|issues\/new/, name)
      continue
    }
    assert.equal(html.split('<h2>Fan art</h2>').length - 1, 1, `${name}: one heading "Fan art"`)
    // The part is the one the generator writes from what the build ships.
    assert.equal(partOf(html).trimEnd(), renderFanArt(describeFanArt(card, shipped)).join('\n'), name)
    assert.equal(html.split(`<a href="${escaped(submitArtUrl(card['Common name'], card.id))}" target="_blank" rel="noopener noreferrer">`
      + 'Submit your art</a>').length - 1, 1, `${name}: the way to send a picture, once`)
    // The summary is inside the app's root, where a reader without scripts and a crawler find it.
    assert.match(html, /<app-root>\s*<article class="card-summary" lang="en">[\s\S]*<h2>Fan art<\/h2>[\s\S]*<\/article>\s*<\/app-root>/, name)
  }
})

test('in the build each credit and each "nothing yet" is where the build\'s own files say', () => {
  assert.ok(built, `no build at ${dist}; run npm run build-pages first`)
  const shipped = loadFanArt(join(dist, 'assets', 'data'))
  // The build ships the index and the records the repository has.
  assert.deepEqual(shipped, art)
  for (const card of cards.filter(one => one.CardType !== 'Bonus')) {
    const text = partOf(page(card))
    const name = card['Common name']
    const record = shipped.pictures[card.id]
    assert.equal(text.includes('Drawn by Robbie with the help from'), !!shipped.robbie[card.id], `${name}: Robbie's credit`)
    assert.equal(text.includes('<li>By '), !!record, `${name}: a player's credit`)
    if (record) assert.ok(text.includes(record.name.replace(/&/g, '&amp;').replace(/</g, '&lt;')), `${name}: the name of the record`)
    assert.equal(text.includes('<h3>Fan Art Pack</h3>'), !!card['Fan Art Pack?'], `${name}: the Fan Art Pack`)
    assert.equal(text.includes('No fan art for this bird yet.'), !shipped.robbie[card.id] && !record && !card['Fan Art Pack?'], `${name}: nothing yet`)
    // The part holds no picture: the page written at build time is text.
    assert.doesNotMatch(text, /<img|\.webp/, name)
  }
})
