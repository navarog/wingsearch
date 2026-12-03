// Checks the preview renderer's text fitting. Needs a build (npm run build-pages) and the
// Chromium the smoke tests use; runs as part of npm run test:pages.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadCards } from './card-pages.mjs'
import { renderPreviews, fitName, launch, NAME_MAX, NAME_MIN, frameText } from './card-previews.mjs'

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
  // Known app bug, pinned rather than worked around: FitTextDirective counts a text as fitting
  // only when its scrollHeight is at most its clientHeight, and Jost's glyphs reach outside their
  // line, so once Jost has loaded every size fails and the bonus cards' "(x% of cards)" and
  // explanation lines drop to the 7px minimum. The app shows the same 7px whenever Jost is loaded
  // before a bonus card opens (a click from the grid, a reload). Fixing the directive fixes this.
  const fanMade = results.get(extremes['the longest bonus card name'].id).metrics
  assert.equal(fanMade.smallest, 7)
  assert.ok(['explanation', 'percentage'].includes(fanMade.smallestAt), fanMade.smallestAt)
})
