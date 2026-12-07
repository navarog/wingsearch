// The "Fan art" part of a bird's page, on the pages written at build time: each picture the site has
// of the bird with its credit under it, or the sentence that it has none, and the way to send a
// picture. The first tests run the generator's pieces on the committed data and on made-up records;
// the last ones read a real production build, the page of every bird and hummingbird card.
//
// No page shows, in this part, a credit, a heading or a note with no picture under it (the site's
// owner, 6 Dec 2026). `partFaults` below is that rule for the part as it is written here, and the
// build is held to it card by card.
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
import {
  describeCard, describeFanArt, describePackBeak, FAN_ART_PICTURES, FAN_ART_WIDE, loadCards, loadFanArt, renderFanArt, renderSummary,
  submitArtUrl,
} from './card-pages.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const data = join(root, 'src', 'assets', 'data')
const cards = loadCards(data)
const art = loadFanArt(data)
const named = name => cards.find(card => card['Common name'] === name)
// A text as a page writes it: the four characters the generator writes in another way, in a text
// and in an address alike. A player's name is kept as it was typed, so it can hold any of them.
const escaped = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
// How the piece of a picture from a player begins in a page: the picture, whose text names the bird
// and the sender, and right under it the sender's name, as a link where the record has one. The
// name is the record's letter for letter. It is looked for under the picture and not anywhere in
// the piece, because the picture's own text holds the name too.
const sentBy = (card, record) => {
  const sender = record.link
    ? `<a href="${escaped(record.link)}" target="_blank" rel="noopener noreferrer nofollow ugc">${escaped(record.name)}</a>`
    : escaped(record.name)
  return `<img src="assets/cards/birds-community/${card.id}.webp" alt="${escaped(`${card['Common name']}, fan art by ${record.name}`)}" `
    + `width="220" height="330">By ${sender} · `
}

// ---- the birds the tests are tried on ----

// A test that says what the part holds for a kind of bird is tried on every bird of that kind, and
// finds them by what the repository has of them, in the files the site reads (`art`: the index of
// Robbie's drawings and the players' records; and the card data), not by a name. A bird that has no
// picture today has one the day a player's picture of it is taken in, and a test that named it as
// its bird without a picture would fail in that very commit. This way a player's picture of any
// bird can be taken in by one green commit.
// Where the repository has no bird of a kind, the test of that kind is not run, and its line says
// which kind it found none of. Today that is a bird with a picture from a player.
const birds = cards.filter(card => card.CardType !== 'Bonus')
const drawn = card => !!art.robbie[card.id]
const sent = card => !!art.pictures[card.id]
const bare = card => !drawn(card) && !sent(card)
const inPack = card => !!card['Fan Art Pack?']
const notTried = (t, kind) => t.skip(`not tried: the repository has no ${kind}`)

// What a player's credit says is tried on records the tests make up (`withPicture`), so that it does
// not wait for a player. The players' file such a test hands the generator holds that record and no
// other: what the repository has from players does not reach it, and it names its bird.
// A record as scripts/bird-art writes one, with a made-up name.
const record = (card, more = {}) => ({
  bird: card['Common name'], scientific: card['Scientific name'], name: 'Jane Example', link: 'https://example.org/jane',
  licence: 'CC-BY-4.0', date: '2026-12-01', issue: 12, changes: 'resized, WebP', sha256: '0'.repeat(64), ...more,
})
const withPicture = (card, more) => ({ ...art, pictures: { [card.id]: record(card, more) } })
const part = (card, of = art) => renderFanArt(describeCard(card, of).fanArt).join('\n')
const SUBMIT = '<p><a href="[^"]+" target="_blank" rel="noopener noreferrer">Submit your art</a> \\(opens GitHub in a new tab\\)</p>\n'
  + '<p class="card-summary-note">You need a GitHub account\\. The picture must be your own work and not made with AI\\.</p>$'
// A picture as the part writes one: a plain picture with its text, at the width it is drawn and in the shape of its file.
const picture = (src, alt, size) => `<img src="${src}" alt="${alt}" width="${size[0]}" height="${size[1]}">`
const ROBBIE_SIZE = [220, 337]
const PLAYER_SIZE = [220, 330]

// ---- the rule ----

const plain = html => html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
const short = text => text.length > 70 ? text.slice(0, 67) + '…' : text

// Everything that is wrong with one "Fan art" part as a page has it; nothing for a part as it has
// to be. The part is its heading; then either the pictures, each with its credit under it, or the
// sentence that the bird has none; then the link that sends a picture; then the note about sending
// one. Any other line is a heading, a credit or a note that stands under no picture.
// The heading, the sentence, the link's line and the note stand without a picture, so each is held
// to its own words, letter for letter: a credit written as one of them, or in the place of one, is
// another line and is named.
// `has` says whether an address is a picture the site has.
function partFaults(html, has = () => true) {
  const faults = []
  const lines = html.trimEnd().split('\n')
  if (lines[0] !== '<h2>Fan art</h2>') faults.push('the part does not begin with its heading')
  const is = {
    pictures: line => /^<ul class="card-summary-art">.*<\/ul>$/.test(line),
    none: line => line === '<p>No fan art for this bird yet.</p>',
    submit: line => /^<p><a href="https:\/\/github\.com\/navarog\/wingsearch\/issues\/new\?[^"]+" target="_blank" rel="noopener noreferrer">Submit your art<\/a> \(opens GitHub in a new tab\)<\/p>$/.test(line),
    note: line => line === '<p class="card-summary-note">You need a GitHub account. The picture must be your own work and not made with AI.</p>',
  }
  const rest = lines.slice(1)
  for (const line of rest) {
    if (Object.values(is).some(fits => fits(line))) continue
    const what = /^<h\d/.test(line) ? 'heading' : /^<(ul|li|figcaption)\b/.test(line) ? 'credit' : 'text'
    faults.push(`the ${what} "${short(plain(line))}" stands under no picture`)
  }
  const pictures = rest.filter(is.pictures)
  const none = rest.filter(is.none)
  let pieces = 0
  for (const list of pictures) {
    const items = list.slice('<ul class="card-summary-art">'.length, -'</ul>'.length).split(/(?=<li>)/)
    for (const item of items) {
      pieces++
      const piece = item.match(/^<li><img src="([^"]+)" alt="([^"]+)" width="(\d+)" height="(\d+)">(.+)<\/li>$/)
      if (!piece) faults.push(`the credit "${short(plain(item))}" stands under no picture`)
      else if (!has(piece[1])) faults.push(`the credit "${short(plain(piece[5]))}" stands under ${piece[1]}, which is no picture the site has`)
      else if (!plain(piece[5])) faults.push(`the picture ${piece[1]} has no credit under it`)
    }
  }
  if (pictures.length > 1) faults.push('the part has more than one row of pictures')
  if (none.length > 1) faults.push('the part says more than once that the bird has no fan art')
  if (!pieces && !none.length) faults.push('the part has no picture and does not say that the bird has no fan art')
  if (pieces && none.length) faults.push('the part says that the bird has no fan art, and has a picture')
  const submit = rest.findIndex(is.submit)
  if (rest.filter(is.submit).length !== 1) faults.push('the part does not have the way to send a picture once')
  else {
    const before = rest[submit - 1]
    if (none.length && !is.none(before ?? '')) faults.push('the sentence that the bird has no fan art is not followed by the way to send a picture')
    if (pieces && !is.pictures(before ?? '')) faults.push('the pictures are not followed by the way to send a picture')
    if (!is.note(rest[submit + 1] ?? '')) faults.push('the way to send a picture is not followed by the note about it')
  }
  if (rest.filter(is.note).length > 1) faults.push('the note about sending a picture stands more than once')
  return faults
}

// ---- the generator ----

const NOTHING_YET = new RegExp('^<h2>Fan art</h2>\n<p>No fan art for this bird yet\\.</p>\n' + SUBMIT)
const WITH_PICTURES = new RegExp('^<h2>Fan art</h2>\n<ul class="card-summary-art">.*</ul>\n' + SUBMIT)
// A part's row of pictures, piece by piece.
const pieces = html => html.split('\n')[1].slice('<ul class="card-summary-art">'.length, -'</ul>'.length).split(/(?=<li>)/)

test('a bird with nothing has the heading, the sentence that says so and the way to send a picture', t => {
  const nothing = birds.filter(card => card.CardType === 'Bird' && !inPack(card) && bare(card))
  if (!nothing.length) return notTried(t, 'bird without a picture and without a card in the Fan Art Pack')
  for (const card of nothing) {
    assert.match(part(card), NOTHING_YET, card['Common name'])
    assert.ok(part(card).includes(`<a href="${escaped(submitArtUrl(card['Common name'], card.id))}"`), card['Common name'])
  }
  t.diagnostic(`tried on ${nothing.length} birds, the first of them ${nothing[0]['Common name']}`)
})

// A hummingbird card has the part too.
test('a hummingbird card with nothing has the same', t => {
  const nothing = birds.filter(card => card.CardType === 'Hummingbird' && bare(card))
  if (!nothing.length) return notTried(t, 'hummingbird card without a picture')
  for (const card of nothing) {
    assert.match(part(card), NOTHING_YET, card['Common name'])
    assert.ok(part(card).includes(`<a href="${escaped(submitArtUrl(card['Common name'], card.id))}"`), card['Common name'])
  }
  t.diagnostic(`tried on ${nothing.length} hummingbird cards, the first of them ${nothing[0]['Common name']}`)
})

test('a bird Robbie has drawn has his drawing first, with the site\'s credit for him under it, and no sentence that there is nothing', t => {
  assert.deepEqual(Object.keys(art.robbie).map(Number).sort((a, b) => a - b), [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 102])
  const his = birds.filter(drawn)
  assert.equal(his.length, 11)
  for (const card of his) {
    const name = card['Common name']
    const drawing = '<li>' + picture(`assets/cards/birds-robbie/${card.id}.webp`, `${name}, fan art by Robbie`, ROBBIE_SIZE)
      + 'Drawn by Robbie with the help from <a href="https://github.com/nightpool" target="_blank" rel="noopener noreferrer">nightpool</a></li>'
    assert.equal(pieces(part(card))[0], drawing, name)
    // His drawing is the part's one picture where the repository has none of the bird from a player.
    assert.equal(pieces(part(card)).length, sent(card) ? 2 : 1, name)
    assert.match(part(card), WITH_PICTURES, name)
    // The drawing is a file of the repository, at the size the page gives it.
    assert.ok(existsSync(join(root, 'src', 'assets', 'cards', 'birds-robbie', `${card.id}.webp`)), name)
  }
  t.diagnostic(`tried on ${his.length} birds, ${his.filter(card => !sent(card)).length} of them with his drawing alone`)
})

// What a player's credit says is tried further down on records the tests make up. This is for the
// pictures the repository has: each stands in its bird's part, after Robbie's drawing where he has
// drawn the bird, over the name of its record, and its file is there.
test('a bird with a picture from a player in the repository has it in its part, over the name of its record, after Robbie\'s drawing', t => {
  const from = birds.filter(sent)
  if (!from.length) return notTried(t, 'picture from a player')
  const has = src => existsSync(join(root, 'src', src))
  for (const card of from) {
    const name = card['Common name']
    const html = part(card)
    assert.deepEqual(pieces(html).map(piece => piece.match(/^<li><img src="([^"]+)"/)?.[1]),
      [...(drawn(card) ? [`assets/cards/birds-robbie/${card.id}.webp`] : []), `assets/cards/birds-community/${card.id}.webp`], name)
    const credit = pieces(html).at(-1)
    assert.ok(credit.startsWith(`<li>${sentBy(card, art.pictures[card.id])}`), `${name}: the picture, and under it the name of its record`)
    assert.match(credit, / · adapted to fit the card<\/li>$/, name)
    assert.match(html, WITH_PICTURES, name)
    assert.deepEqual(partFaults(html, has), [], name)
  }
  t.diagnostic(`tried on ${from.length} birds, ${from.filter(drawn).length} of them drawn by Robbie too, the first of them ${from[0]['Common name']}`)
})

// The part used to have, for a bird with a card in the publisher's Fan Art Pack, a heading and the
// pack card's credit with no picture: the site has no picture of the pack's cards. On 245 birds
// that was all the part held, with no sentence that there is nothing (reported by the site's
// owner, 6 Dec 2026, of the White-Crested Laughingthrush).
test('a bird of the Fan Art Pack has nothing of the pack in the part, or anywhere on its page', () => {
  const ofThePack = birds.filter(inPack)
  assert.equal(ofThePack.length, 255)
  for (const card of ofThePack) {
    const name = card['Common name']
    assert.ok(card['Fan Art flavor text'], name)
    assert.ok(!renderSummary(describeCard(card, art)).includes(escaped(card['Fan Art flavor text'])), `${name}: the pack card's credit`)
    assert.doesNotMatch(renderSummary(describeCard(card, art)), /Fan Art Pack|<h3/, name)
  }
  assert.equal(named('White-Crested Laughingthrush')['Fan Art flavor text'], 'Illustrated by McKay Anderson (@geeksprout.gaming)')
})

test('a bird of the Fan Art Pack without a picture has no fan art yet, whichever way the beak of the pack\'s card faces', t => {
  const without = birds.filter(card => inPack(card) && bare(card))
  if (!without.length) return notTried(t, 'bird of the Fan Art Pack without a picture')
  for (const card of without) assert.match(part(card), NOTHING_YET, card['Common name'])
  const otherBeak = without.filter(card => describePackBeak(card))
  t.diagnostic(`tried on ${without.length} birds, ${otherBeak.length} of them with another beak on the pack's card`
    + (otherBeak.length ? `, the first of those ${otherBeak[0]['Common name']}` : ''))
})

// The beak of the pack's card is a fact of a card, not of a picture. It stands with the card's
// facts, in the words it always had, on the birds where it counts another way.
test('the beak of the Fan Art Pack\'s card is said with the card\'s facts, where it counts another way, and not in the part', () => {
  const booby = named('Abbott\'s Booby')
  const lines = renderSummary(describeCard(booby, art)).split('\n')
  const beak = '<p class="card-summary-text">Beak direction: Fan Art card right, regular card left. The beak filter uses the regular card.</p>'
  assert.equal(lines.filter(line => line.includes('Beak direction')).length, 1)
  assert.equal(lines.indexOf(beak), lines.findIndex(line => line.startsWith('<dl>')) + 1, 'straight after the card\'s facts')
  assert.ok(lines.indexOf(beak) < lines.indexOf('<h2>Fan art</h2>'))
  assert.doesNotMatch(part(booby), /Beak direction|beak filter/)
  // A beak that faces neither way, on either card, and one that counts both ways.
  const said = name => renderSummary(describeCard(named(name), art)).match(/Beak direction: ([^.]+)\./)?.[1]
  assert.equal(said('Emu'), 'Fan Art card neither way, regular card right')
  assert.equal(said('Kākāpō'), 'Fan Art card left, regular card neither way')
  assert.equal(said('American Coot'), 'Fan Art card left and right, regular card right')
  // The same 40 birds as in the app, and no card whose two beaks count the same way.
  const birds = cards.filter(card => card.CardType === 'Bird')
  assert.equal(birds.filter(card => card['Fan Art Pack?']).length, 255)
  assert.equal(cards.filter(card => describePackBeak(card)).length, 40)
  assert.equal(cards.filter(card => /Beak direction/.test(renderSummary(describeCard(card, art)))).length, 40)
  assert.equal(describePackBeak(named('Great Crested Grebe')), null)
  assert.equal(said('Great Crested Grebe'), undefined)
  assert.equal(describePackBeak(named('Amethyst Woodstar')), null)
})

test('a player\'s picture is credited with the name and the link of its record and with its licence', () => {
  const kereru = named('Kererū')
  const html = part(kereru, withPicture(kereru))
  assert.equal(html.split('\n')[1], '<ul class="card-summary-art"><li>'
    + picture(`assets/cards/birds-community/${kereru.id}.webp`, 'Kererū, fan art by Jane Example', PLAYER_SIZE) + 'By '
    + '<a href="https://example.org/jane" target="_blank" rel="noopener noreferrer nofollow ugc">Jane Example</a> · '
    + '<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer license">CC BY 4.0</a>'
    + ' · adapted to fit the card</li></ul>')
  assert.match(html, new RegExp('^<h2>Fan art</h2>\n<ul class="card-summary-art">.*</ul>\n' + SUBMIT))
  assert.deepEqual(partFaults(html), [])
})

// The form's second choice is no licence: the artist allowed this site to show the picture, and
// nobody anything else. Its credit prints no licence's name and no link to one.
test('a picture that is shown by its artist\'s permission is credited with the name and that sentence, and with no licence', () => {
  const kereru = named('Kererū')
  const html = part(kereru, withPicture(kereru, { link: undefined, licence: 'Wingsearch-only' }))
  assert.equal(html.split('\n')[1], '<ul class="card-summary-art"><li>'
    + picture(`assets/cards/birds-community/${kereru.id}.webp`, 'Kererū, fan art by Jane Example', PLAYER_SIZE) + 'By Jane Example · '
    + 'The picture is the artist\'s own and is used with permission · adapted to fit the card</li></ul>')
  assert.match(html, new RegExp('^<h2>Fan art</h2>\n<ul class="card-summary-art">.*</ul>\n' + SUBMIT))
  const credit = html.match(/<ul class="card-summary-art">.*?<\/ul>/s)[0]
  assert.doesNotMatch(credit, /<a\b|licen[cs]e|creativecommons|\bCC\b|Wingsearch-only/i)
})

test('Robbie\'s drawing comes first, then a player\'s picture, each over its credit, and nothing of the pack after them', () => {
  const woodpecker = named('Acorn Woodpecker')
  assert.ok(woodpecker['Fan Art Pack?'])
  const lines = renderFanArt(describeCard(woodpecker, withPicture(woodpecker)).fanArt)
  assert.deepEqual(lines.map(line => line.match(/^<(\w+)/)[1]), ['h2', 'ul', 'p', 'p'])
  assert.deepEqual([...lines[1].matchAll(/<li><img src="([^"]+)"[^>]*>([^<]*)/g)].map(([, src, start]) => [src, start]),
    [['assets/cards/birds-robbie/2.webp', 'Drawn by Robbie with the help from '], ['assets/cards/birds-community/2.webp', 'By ']])
  assert.doesNotMatch(lines.join('\n'), /No fan art/)
  assert.deepEqual(partFaults(lines.join('\n')), [])
})

// A browser that runs the app is shown this page until the app starts, and a reader without scripts
// has no other page. A picture that only one of them was shown (it stood inside <noscript>) left
// its credit without a picture for the other. So it is a plain picture, for whoever is shown the page.
// Its size is written as it is drawn: the stylesheet that narrows it comes after the page is first
// drawn, and at the size of its file the picture is wider than a phone's screen.
test('a picture of the part is a plain picture for every reader, with its text, at the width it is drawn and in the shape of its file', () => {
  const woodpecker = named('Acorn Woodpecker')
  const html = part(woodpecker, withPicture(woodpecker, { name: 'Jane "J" <Example>' }))
  const pictures = [...html.matchAll(/<img\b[^>]*>/g)].map(([tag]) => tag)
  assert.deepEqual(pictures, [
    '<img src="assets/cards/birds-robbie/2.webp" alt="Acorn Woodpecker, fan art by Robbie" width="220" height="337">',
    '<img src="assets/cards/birds-community/2.webp" alt="Acorn Woodpecker, fan art by Jane &quot;J&quot; &lt;Example&gt;" width="220" height="330">',
  ])
  assert.doesNotMatch(html, /<noscript|loading=/, 'a picture that some reader is not shown, or is shown late')
  // The sizes and the addresses are the app's (src/app/fan-art/fan-art.ts), and the width the app's and the summary's stylesheet's.
  assert.deepEqual(FAN_ART_PICTURES.robbie, { ...FAN_ART_PICTURES.robbie, width: 671, height: 1028 })
  assert.deepEqual(FAN_ART_PICTURES.player, { ...FAN_ART_PICTURES.player, width: 680, height: 1020 })
  assert.equal(FAN_ART_WIDE, 220)
  assert.deepEqual(ROBBIE_SIZE, [FAN_ART_WIDE, Math.round(1028 * FAN_ART_WIDE / 671)])
  assert.deepEqual(PLAYER_SIZE, [FAN_ART_WIDE, Math.round(1020 * FAN_ART_WIDE / 680)])
  assert.match(readFileSync(join(root, 'src', 'app', 'fan-art', 'fan-art.component.scss'), 'utf8'), /^\$picture: 220px;$/m)
  assert.match(readFileSync(join(root, 'src', 'styles.scss'), 'utf8'), /\.card-summary-art img \{[^}]*\bwidth: min\(100%, 220px\); height: auto;/)
  const app = readFileSync(join(root, 'src', 'app', 'fan-art', 'fan-art.ts'), 'utf8')
  assert.match(app, /const ROBBIE_SIZE = \{ width: 671, height: 1028 \}/)
  assert.match(app, /const COMMUNITY_SIZE = \{ width: 680, height: 1020 \}/)
  assert.match(app, /src: `assets\/cards\/birds-community\/\$\{id\}\.webp`/)
  assert.match(readFileSync(join(root, 'src', 'app', 'store', 'asset-packs.ts'), 'utf8'), /assets\/cards\/birds-\$\{assetPack\}\/\$\{id\}\.webp/)
})

test('a name is text and a link is an address, whatever a record holds', () => {
  const kereru = named('Kererū')
  const html = part(kereru, withPicture(kereru, { name: '<b>Jane</b> & "Co" <img src=x onerror=alert(1)>', link: 'https://example.org/?a=1&b="2"' }))
  assert.ok(html.includes('height="330">By &lt;b&gt;Jane&lt;/b&gt; &amp; &quot;Co&quot; &lt;img src=x onerror=alert(1)&gt; · '), html)
  assert.doesNotMatch(html, /<b>|<img src=x|example\.org/)
  // The one picture is the site's own file, and the name in its text is text too.
  assert.deepEqual([...html.matchAll(/<img\b[^>]*>/g)].map(([tag]) => tag), [`<img src="assets/cards/birds-community/${kereru.id}.webp" `
    + 'alt="Kererū, fan art by &lt;b&gt;Jane&lt;/b&gt; &amp; &quot;Co&quot; &lt;img src=x onerror=alert(1)&gt;" width="220" height="330">'])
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

test('in the build each picture with its credit and each "nothing yet" is where the build\'s own files say', () => {
  assert.ok(built, `no build at ${dist}; run npm run build-pages first`)
  const shipped = loadFanArt(join(dist, 'assets', 'data'))
  // The build ships the index and the records the repository has.
  assert.deepEqual(shipped, art)
  for (const card of cards.filter(one => one.CardType !== 'Bonus')) {
    const text = partOf(page(card))
    const name = card['Common name']
    const record = shipped.pictures[card.id]
    assert.equal(text.includes('Drawn by Robbie with the help from'), !!shipped.robbie[card.id], `${name}: Robbie's credit`)
    assert.equal(text.includes(`<img src="assets/cards/birds-robbie/${card.id}.webp"`), !!shipped.robbie[card.id], `${name}: Robbie's drawing`)
    assert.equal(/<img [^>]*>By /.test(text), !!record, `${name}: a player's credit`)
    assert.equal(text.includes(`<img src="assets/cards/birds-community/${card.id}.webp"`), !!record, `${name}: a player's picture`)
    if (record) assert.ok(text.includes(`<li>${sentBy(card, record)}`), `${name}: the picture, and under it the name of its record`)
    assert.equal(text.includes('No fan art for this bird yet.'), !shipped.robbie[card.id] && !record, `${name}: nothing yet`)
  }
})

// ---- no bird's page has, in the part, a heading, a credit or a note with no picture under it ----

// Whether an address the part names is a picture the build has.
const inBuild = src => /^assets\/cards\/birds-(robbie|community)\/\d+\.webp$/.test(src) && existsSync(join(dist, src))

test('on the page of every bird and hummingbird card the part is a picture with its credit or the sentence, the link, and nothing else', t => {
  assert.ok(built, `no build at ${dist}; run npm run build-pages first`)
  const wrong = []
  const seen = { pages: 0, withPicture: 0, saysNone: 0, packBlock: 0, packBlockAlone: 0 }
  for (const card of birds) {
    const html = page(card)
    const text = partOf(html)
    const faults = text ? partFaults(text, inBuild) : ['the page has no part']
    // Anywhere in what the page says of the card: nothing of the pack's picture, which the site does not have.
    const summary = html.match(/<article class="card-summary"[\s\S]*?<\/article>/)?.[0] ?? ''
    if (/Fan Art Pack/.test(summary)) faults.push('the page names the Fan Art Pack')
    if (card['Fan Art flavor text'] && summary.includes(escaped(card['Fan Art flavor text']))) faults.push('the page has the credit of the Fan Art Pack\'s card')
    if (faults.length) wrong.push(`${card['Common name']} (${card.id}): ${faults.join('; ')}`)
    seen.pages++
    if (/<img\b/.test(text)) seen.withPicture++
    if (text.includes('No fan art for this bird yet.')) seen.saysNone++
    if (text.includes('<h3>Fan Art Pack</h3>')) seen.packBlock++
    if (text.includes('<h3>Fan Art Pack</h3>') && !/<li>/.test(text)) seen.packBlockAlone++
  }
  t.diagnostic(`${seen.pages} pages with the part: ${seen.withPicture} show a picture, ${seen.saysNone} say that the bird has no fan art, `
    + `${seen.packBlock} have a block of the Fan Art Pack (${seen.packBlockAlone} of them with no picture in the part)`)
  assert.equal(wrong.length, 0, `${wrong.length} of ${birds.length} pages, the first of them:\n${wrong.slice(0, 8).join('\n')}\n`)
  // Every page is one or the other: a picture on as many as the repository has a picture of, and the sentence on the others.
  assert.equal(seen.pages, cards.length - cards.filter(card => card.CardType === 'Bonus').length)
  assert.equal(seen.withPicture + seen.saysNone, seen.pages)
  assert.equal(seen.withPicture, new Set([...Object.keys(art.robbie), ...Object.keys(art.pictures)]).size)
  assert.equal(seen.saysNone, birds.filter(bare).length)
  assert.ok(seen.withPicture > 0)
})

test('in the build the beak of the Fan Art Pack\'s card is with the card\'s facts on the birds where it counts another way, and on no other page', () => {
  assert.ok(built, `no build at ${dist}; run npm run build-pages first`)
  const withBeak = cards.filter(card => /Beak direction/.test(page(card)))
  assert.deepEqual(withBeak.map(card => card.id), cards.filter(card => describePackBeak(card)).map(card => card.id))
  for (const card of withBeak) {
    const html = page(card)
    assert.equal(html.split('Beak direction').length - 1, 1, card['Common name'])
    assert.ok(html.indexOf('Beak direction') < html.indexOf('<h2>Fan art</h2>'), `${card['Common name']}: before the part, not in it`)
    assert.match(html, /<\/dl>\n<p class="card-summary-text">Beak direction: Fan Art card [a-z ]+, regular card [a-z ]+\. The beak filter uses the regular card\.<\/p>\n/,
      card['Common name'])
  }
})

// The controls: the rule has to find each kind of fault when one is there. Each is planted in a
// part the generator wrote right, of a bird of the repository: of the first bird it has no picture
// of, and of the first bird Robbie has drawn.
const has = src => existsSync(join(root, 'src', src))
const planted = (lines, change) => {
  const copy = [...lines]
  change(copy)
  return partFaults(copy.join('\n'), has)
}
// A credit of the pack's card, as the part had one, and the same written as the note is written.
const PACK_CREDIT = '<p class="card-summary-flavor">Illustrated by McKay Anderson (@geeksprout.gaming)</p>'
const AS_NOTE = '<p class="card-summary-note">Illustrated by McKay Anderson (@geeksprout.gaming)</p>'
const UNDER_NO_PICTURE = 'the text "Illustrated by McKay Anderson (@geeksprout.gaming)" stands under no picture'

test('the rule finds a fault of each kind that is planted in the part of a bird without a picture', t => {
  const card = birds.find(bare)
  if (!card) return notTried(t, 'bird without a picture')
  t.diagnostic(`planted in the part of ${card['Common name']}`)
  const nothing = part(card).split('\n')
  assert.deepEqual(partFaults(nothing.join('\n'), has), [])

  // A small heading with no picture under it.
  assert.deepEqual(planted(nothing, lines => lines.splice(1, 0, '<h3>Fan Art Pack</h3>')),
    ['the heading "Fan Art Pack" stands under no picture'])
  // What the part of a bird of the pack was: the pack's heading and credit, in the sentence's place.
  assert.deepEqual(planted(nothing, lines => lines.splice(1, 1, '<h3>Fan Art Pack</h3>', PACK_CREDIT)), [
    'the heading "Fan Art Pack" stands under no picture',
    UNDER_NO_PICTURE,
    'the part has no picture and does not say that the bird has no fan art',
  ])
  // A note with no picture under it.
  assert.deepEqual(planted(nothing, lines => lines.splice(2, 0, '<p>Beak direction: Fan Art card right, regular card left.</p>')), [
    'the text "Beak direction: Fan Art card right, regular card left." stands under no picture',
    'the sentence that the bird has no fan art is not followed by the way to send a picture',
  ])
  // A credit written as the note is written, which stands without a picture: after the heading,
  // in the note's place and as a second note at the end.
  assert.deepEqual(planted(nothing, lines => lines.splice(1, 0, AS_NOTE)), [UNDER_NO_PICTURE])
  assert.deepEqual(planted(nothing, lines => lines.splice(3, 1, AS_NOTE)), [UNDER_NO_PICTURE, 'the way to send a picture is not followed by the note about it'])
  assert.deepEqual(planted(nothing, lines => lines.push(AS_NOTE)), [UNDER_NO_PICTURE])
  // The note twice, and a credit in the heading or in the link's line.
  assert.deepEqual(planted(nothing, lines => lines.push(lines[3])), ['the note about sending a picture stands more than once'])
  assert.deepEqual(planted(nothing, lines => { lines[0] = '<h2>Fan art <small>Illustrated by McKay Anderson</small></h2>' }),
    ['the part does not begin with its heading'])
  assert.deepEqual(planted(nothing, lines => { lines[2] = lines[2].replace('<p>', '<p>Illustrated by McKay Anderson. ') }), [
    `the text "${short('Illustrated by McKay Anderson. Submit your art (opens GitHub in a new tab)')}" stands under no picture`,
    'the part does not have the way to send a picture once',
  ])
  // A bird without a picture whose part does not say so.
  assert.deepEqual(planted(nothing, lines => lines.splice(1, 1)), ['the part has no picture and does not say that the bird has no fan art'])
  // The sentence without the link after it.
  assert.deepEqual(planted(nothing, lines => lines.splice(2, 1)), ['the part does not have the way to send a picture once'])
  assert.deepEqual(planted(nothing, lines => lines.push(lines.splice(2, 1)[0])), [
    'the sentence that the bird has no fan art is not followed by the way to send a picture',
    'the way to send a picture is not followed by the note about it',
  ])
})

test('the rule finds a fault of each kind that is planted in the part of a bird with a picture', t => {
  // Robbie's drawing is the first picture of its part, whether or not a player's picture comes after it.
  const card = birds.find(drawn)
  t.diagnostic(`planted in the part of ${card['Common name']}`)
  const withDrawing = part(card).split('\n')
  assert.deepEqual(partFaults(withDrawing.join('\n'), has), [])

  // The pack's heading and credit after a picture, where the sentence is not owed.
  assert.deepEqual(planted(withDrawing, lines => lines.splice(2, 0, '<h3>Fan Art Pack</h3>', PACK_CREDIT)), [
    'the heading "Fan Art Pack" stands under no picture',
    UNDER_NO_PICTURE,
    'the pictures are not followed by the way to send a picture',
  ])
  // A credit with no picture over it, as the part was written before it had pictures.
  assert.deepEqual(planted(withDrawing, lines => { lines[1] = lines[1].replace(/<img [^>]*>/, '') }),
    ['the credit "Drawn by Robbie with the help from nightpool" stands under no picture'])
  // A credit under a picture the site does not have.
  assert.ok(withDrawing[1].includes(`birds-robbie/${card.id}.webp`))
  assert.deepEqual(planted(withDrawing, lines => { lines[1] = lines[1].replace(`birds-robbie/${card.id}.webp`, `birds-fanart/${card.id}.webp`) }),
    [`the credit "Drawn by Robbie with the help from nightpool" stands under assets/cards/birds-fanart/${card.id}.webp, which is no picture the site has`])
  // A credit written as the note is written: under the row of pictures and as a second note at the end.
  assert.deepEqual(planted(withDrawing, lines => lines.splice(2, 0, AS_NOTE)), [UNDER_NO_PICTURE, 'the pictures are not followed by the way to send a picture'])
  assert.deepEqual(planted(withDrawing, lines => lines.push(AS_NOTE)), [UNDER_NO_PICTURE])
  // The sentence beside a picture.
  assert.deepEqual(planted(withDrawing, lines => lines.splice(2, 0, '<p>No fan art for this bird yet.</p>')), [
    'the part says that the bird has no fan art, and has a picture',
    'the pictures are not followed by the way to send a picture',
  ])
})
