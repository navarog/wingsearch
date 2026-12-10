// Checks the preview renderer's text fitting. Needs a build (npm run build-pages) and the
// Chromium the smoke tests use; runs as part of npm run test:pages.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadCards } from './card-pages.mjs'
import { renderPreviews, fitName, launch, NAME_MAX, NAME_MIN, frameText, otherArt } from './card-previews.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const dist = resolve(root, process.env.PAGES_DIR || join('dist', 'wingsearch'))
assert.ok(existsSync(join(dist, 'index.html')), `no build at ${dist}; run npm run build-pages first`)
const cards = loadCards(join(root, 'src', 'assets', 'data'))

const longest = (list, text) => list.reduce((a, b) => (text(b).length > text(a).length ? b : a))
const birds = cards.filter(c => c.CardType !== 'Bonus')
const bonuses = cards.filter(c => c.CardType === 'Bonus')
const extremes = {
  'the longest bird name': longest(birds, c => c['Common name']),
  'the longest power text': longest(birds, c => c['Power text'] || ''),
  'the longest bonus card text': longest(bonuses, c => c.Condition + c['Explanatory text'] + c.VP),
  'the longest bonus card name': longest(bonuses, c => frameText(c).name),
}

test('the extremes are the cards this test was written against', () => {
  // If the data changes, these move; look at the new ones' pictures before updating the ids.
  assert.deepEqual(Object.values(extremes).map(c => c.id), [281, 435, 1051, 1031])
})

test('the card name is as large as fits in two lines, and never smaller than the minimum', async () => {
  const browser = await launch()
  try {
    const page = await browser.newPage()
    await page.setContent('<!doctype html><div id="name" style="width: 600px; max-height: 2.1em; line-height: 1.05; '
      + 'overflow: hidden; overflow-wrap: anywhere; font-family: sans-serif"></div>')
    await page.evaluate(() => {
      window.lines = el => {
        el.style.maxHeight = 'none'
        const n = Math.round(el.offsetHeight / parseFloat(getComputedStyle(el).lineHeight))
        el.style.removeProperty('max-height')
        return n
      }
    })
    const fit = text => page.evaluate(([text, source, max, min]) => {
      const el = document.getElementById('name')
      el.textContent = text
      const size = new Function('return ' + source)()(el, max, min)
      return { size, fits: lines(el) <= 2 }
    }, [text, fitName.toString(), NAME_MAX, NAME_MIN])

    assert.deepEqual(await fit('Osprey'), { size: NAME_MAX, fits: true })
    const long = await fit("Count Raggi's Bird-of-Paradise Count Raggi's Bird-of-Paradise")
    assert.ok(long.size < NAME_MAX && long.size >= NAME_MIN && long.fits, JSON.stringify(long))
    // One size larger would not have fitted.
    const larger = await page.evaluate(size => {
      const el = document.getElementById('name')
      el.style.fontSize = size + 'px'
      return lines(el) <= 2
    }, long.size + 2)
    assert.equal(larger, false)
    assert.equal((await fit('word '.repeat(200))).size, NAME_MIN, 'gives up at the minimum')
  } finally {
    await browser.close()
  }
})

test('on the longest name, the longest power text and the longest bonus cards, all text fits', async () => {
  const results = new Map()
  await renderPreviews(dist, Object.values(extremes), { workers: 2, onCard: (card, r) => results.set(card.id, r) })
  for (const [what, card] of Object.entries(extremes)) {
    const { image, metrics } = results.get(card.id)
    const where = `${what} (card ${card.id})`
    assert.equal(image[0], 0xff, `${where}: a JPEG`)
    assert.deepEqual(metrics.clipped, [], `${where}: text clipped by its box`)
    assert.deepEqual(metrics.outside, [], `${where}: parts of the card outside it`)
    // NAME_MIN would also be what fitName returns when nothing fits.
    assert.ok(metrics.nameSize > NAME_MIN, `${where}: name at ${metrics.nameSize}px`)
  }
  // The longest bird name has to wrap on the frame; it still gets the largest size.
  assert.equal(results.get(extremes['the longest bird name'].id).metrics.nameSize, NAME_MAX)
  for (const what of ['the longest bird name', 'the longest power text', 'the longest bonus card text']) {
    const { metrics } = results.get(extremes[what].id)
    assert.ok(metrics.smallest >= 13, `${what}: text at ${metrics.smallest}px (${metrics.smallestAt})`)
  }
  // The longest bonus card name also has the longest explanation, which FitTextDirective sizes.
  // It used to count a text as fitting only when its scrollHeight was at most its clientHeight,
  // and Jost's glyphs reach outside their line, so with Jost loaded every size failed and the
  // explanation and "(x% of cards)" lines dropped to the 7px minimum. It now compares line boxes;
  // this card's explanation comes out at 12px, and no bonus card's picture has text below 11px.
  const fanMade = results.get(extremes['the longest bonus card name'].id).metrics
  assert.ok(fanMade.smallest >= 11, `the longest bonus card name: text at ${fanMade.smallest}px (${fanMade.smallestAt})`)
})

// A preview shows the printed card's silhouette, and the renderer refuses a card that is drawn with
// a picture of an art pack. What it looks at is the card in the picture. It used to refuse on any
// request for such a picture while a card was drawn, and a bird's page asks for one of its own
// accord: the "Fan art" part of the page shows Robbie's drawing of the bird whatever pictures are
// chosen for the cards, and the page shows the bird's historical plate. The Acorn Woodpecker is one
// of the birds he has drawn, and it has a plate, which a visitor who has chosen nothing is shown on
// the card: the preview's card is the silhouette all the same.
test('a preview is refused for a card drawn with an art pack, and not for the fan art on the page around it', async () => {
  const site = 'http://wingsearch.invalid/wingsearch/assets/'
  assert.deepEqual(otherArt([`${site}cards/birds/2.webp`, `${site}icons/png/seed.webp`, `${site}cards/birds-robbie/2.webp`,
    `${site}cards/birds-plates/2.webp`, `${site}cards/birds-community/2.webp`]),
  [`${site}cards/birds-robbie/2.webp`, `${site}cards/birds-plates/2.webp`, `${site}cards/birds-community/2.webp`])
  assert.deepEqual(otherArt([`${site}cards/birds/2.webp`, `${site}cards/birdsong.webp`]), [])

  const woodpecker = cards.find(card => card['Common name'] === 'Acorn Woodpecker')
  assert.ok(existsSync(join(dist, 'assets', 'cards', 'birds-robbie', `${woodpecker.id}.webp`)), 'the build has Robbie\'s drawing of the bird')
  assert.ok(existsSync(join(dist, 'assets', 'cards', 'birds-plates', `${woodpecker.id}.webp`)), 'the build has a historical plate of the bird')
  const results = new Map()
  await renderPreviews(dist, [woodpecker], { workers: 1, onCard: (card, result) => results.set(card.id, result) })
  const { image, metrics } = results.get(woodpecker.id)
  assert.equal(image[0], 0xff, 'a JPEG')
  const birdsArt = metrics.pictures.filter(picture => /\/assets\/cards\//.test(picture))
  assert.deepEqual(birdsArt.map(picture => picture.replace(/^.*\/assets\//, 'assets/')), [`assets/cards/birds/${woodpecker.id}.webp`])
})
