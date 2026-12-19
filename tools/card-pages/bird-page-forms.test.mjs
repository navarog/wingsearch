// The way to propose the part "The bird" of a bird's page, on the pages written at build time.
//
// The page of a bird or a hummingbird the site has no such part for says so before its fan art, in
// the app's words, with the link to the form that proposes one. The page of a bird that has the
// part holds nothing of the part, so it has no link to either form, and neither has a bonus card's.
// test/bird-page-forms.test.mjs holds the generator's pieces to the app's; this reads a real
// production build, the page of every card.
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
import { loadBirdSides, loadCards, proposePageUrl, PROPOSE_WORDS, renderPropose } from './card-pages.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const dist = resolve(root, process.env.PAGES_DIR || join('dist', 'wingsearch'))
const built = existsSync(join(dist, 'index.html'))
const noBuild = `no build at ${dist}: run \`npm run build-pages\` first (or set PAGES_DIR)`
const page = card => {
  const file = join(dist, 'card', `${card.id}.html`)
  return existsSync(file) ? readFileSync(file, 'utf8') : ''
}
const count = (text, piece) => text.split(piece).length - 1
const nameOf = card => card['Common name'] ?? card['Bonus card']

test('the build\'s page of every bird and hummingbird without the part "The bird" has the way to propose one, once, before its fan art', t => {
  assert.ok(built, noBuild)
  // The build's own data: what the app of this build reads, and what its pages were written from.
  const cards = loadCards(join(dist, 'assets', 'data'))
  const sides = loadBirdSides(join(dist, 'assets', 'data'))
  const without = cards.filter(card => card.CardType !== 'Bonus' && !sides.has(card['Scientific name']))
  // Pages come in batches, and with the last of them no card of a build is without the part. No page of such a build
  // has the block, so this test has no page to read: it skips itself and says so. A build with a card that has no part
  // yet, as a card of a later box has at first, is held as before.
  if (!without.length) return t.skip('not tried: no card of this build is without the part "The bird"')
  assert.ok(without.length > 0, 'the build has no card without the part: this test and the block it holds have nothing left to do')

  for (const card of without) {
    const html = page(card)
    assert.ok(html, `${nameOf(card)}: the build has no page for card ${card.id}`)
    const [said, note] = renderPropose({ propose: proposePageUrl(card['Common name'], card.id) })
    assert.equal(count(html, `${said}\n${note}\n<h2>Fan art</h2>`), 1, `${nameOf(card)}: the sentence, the link and the line under it, before the fan art`)
    // Once, and with this card's own address.
    assert.equal(count(html, PROPOSE_WORDS.none), 1, nameOf(card))
    assert.equal(count(html, 'template=bird-page.yml'), 1, nameOf(card))
    assert.equal(count(html, 'bird-page-correction.yml'), 0, `${nameOf(card)}: the page holds nothing of the part, so nothing is to be corrected`)
  }
  console.log(`      ${without.length} pages of the build say that the bird has no page yet`)
})

test('no other page of the build names a form of a bird\'s page', () => {
  assert.ok(built, noBuild)
  const cards = loadCards(join(dist, 'assets', 'data'))
  const sides = loadBirdSides(join(dist, 'assets', 'data'))
  const others = cards.filter(card => card.CardType === 'Bonus' || sides.has(card['Scientific name']))
  assert.ok(others.some(card => card.CardType !== 'Bonus'), 'the build has no bird with the part')
  for (const card of others) {
    const html = page(card)
    assert.ok(html, `${nameOf(card)}: the build has no page for card ${card.id}`)
    assert.doesNotMatch(html, /bird-page(-correction)?\.yml|no page about this bird|Propose a page/, nameOf(card))
  }
  // The list, the rules question page, the daily puzzle and the page for an address nobody has.
  for (const file of ['index.html', 'rulings.html', 'birdle.html', '404.html']) {
    assert.doesNotMatch(readFileSync(join(dist, file), 'utf8'), /bird-page(-correction)?\.yml|no page about this bird/, file)
  }
})
