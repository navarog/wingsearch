import { Locator, Page } from '@playwright/test'
import { test, expect, searchBox, tiles, firstPage, openFilters, closeFilters, filtersOpen, pressesMissed } from './fixtures'
import { FILTERS_BESIDE } from '../src/app/search/filters-beside'

// The chips of a search read as a sentence stand above the list, in the flow. (They used to stand
// in a room that the filter panel kept free under itself. The site once asked a question in that
// room on a first visit, at the right, and on windows up to about 1400px wide the question lay over
// the right end of the row: a chip there showed its cross and took no click.)
//
// These tests type sentences on a first visit, at six sizes of a window on a desk and on a phone.
// For every chip they ask what a click at its middle and a click at its cross would hit, and the
// same for the notes beside the chips.
//
// The links to the parts of the site are doors in the band at the page's head: the last tests here
// hold the first of them after "Cards", whichever that is, above the row of chips, taking its own
// presses.
const FIRST_LINK = 'app-site-band nav.doors > :nth-child(2) a'

const SIZES = [[850, 800], [900, 700], [1024, 768], [1280, 800], [1366, 768], [1440, 900], [390, 844]]

// Six chips, five chips, chips with a note after them, and a note with a word too long for any row.
const SENTENCES = [
  { typed: 'cheap forest birds with a bowl nest worth at least 5 points under 50cm that don\'t eat fish', chips: 6, notes: 0 },
  { typed: 'cheap forest birds with a bowl nest worth at least 5 points under 50cm', chips: 5, notes: 0 },
  { typed: 'cheap forest birds with a bowl nest that tuck cards', chips: 3, notes: 1 },
  {
    typed: 'forest birds with a bowl nest that cannotbefoundanywhereonanycardhoweverlongyoulookforitinthewholecollection',
    chips: 2, notes: 1,
  },
]
const WITH_CARDS = 'cheap wetland birds that tuck cards'
// Sixteen chips: a row of several lines.
const MANY = {
  typed: 'cheap forest and wetland birds from oceania or european with a bowl or cavity nest worth at least 5 points '
    + 'under 50cm with more than 2 eggs that don\'t eat fish or rodents, not predators, brown or pink powers, beak facing left',
  chips: 16, notes: 1,
}

/** The box that holds the first visit's line and, when a sentence was read, the row of chips. */
const ROW = 'app-understood'
/** Where something is drawn, or nothing for what is not in the page or is not shown. */
const drawn = async (target: Locator) => await target.count() && await target.first().isVisible() ? target.first().boundingBox() : null
const chips = (page: Page) => page.locator('app-understood .understood-chip')
const notes = (page: Page) => page.locator('app-understood .understood-note')

async function firstVisit(page: Page) {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await page.evaluate(() => document.fonts.ready)
}

/** The page has drawn what it did with the last key, and nothing above the list is still moving. */
async function settled(page: Page) {
  await page.evaluate(() => new Promise<void>(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve)))))
  await expect.poll(() => page.locator('app-understood, app-search .below-panel, app-search .results')
    .evaluateAll(els => els.reduce((n, el) => n + el.getAnimations().length, 0))).toBe(0)
}

async function type(page: Page, sentence: { typed: string, chips: number, notes: number }) {
  await searchBox(page).fill(sentence.typed)
  await expect(chips(page)).toHaveCount(sentence.chips)
  await expect(notes(page)).toHaveCount(sentence.notes)
  await settled(page)
}

/**
 * The first door after "Cards" takes its own presses, and stands above the row of chips, which
 * stands above the list. While the filters stand in the list's place the row and the list are not
 * drawn, and the door is held to its presses alone.
 */
async function expectDoorAboveTheList(page: Page, when: string) {
  const pressed = await pressesMissed(page, FIRST_LINK)
  expect(pressed.tried, `points tried on the first door ${when}`).toBe(3)
  expect(pressed.missed, `presses on the first door that would miss ${when}`).toEqual([])
  const link = await page.locator(FIRST_LINK).boundingBox()
  const row = await drawn(page.locator(ROW))
  const list = await drawn(page.locator('app-display'))
  // Both are drawn, but while the filters stand in the list's place, where neither is.
  const inTheirPlace = page.viewportSize().width < FILTERS_BESIDE && await filtersOpen(page)
  expect([!!row, !!list], `whether the row and the list are drawn ${when}`).toEqual(inTheirPlace ? [false, false] : [true, true])
  if (inTheirPlace) return
  expect(row.y, `the row starts below the door ${when}`).toBeGreaterThanOrEqual(link.y + link.height)
  expect(list.y, `the list starts below the row ${when}`).toBeGreaterThanOrEqual(row.y + row.height)
}

interface Look {
  /** Points a click was aimed at that something else would have taken, or that are off the screen. */
  missed: string[]
  /** How many points were tried. */
  tried: number
  /** Chips and notes that reach out of the row, or out of the window sideways. */
  out: string[]
}

/**
 * Asks, for the middle and the cross of every chip and for the middle of every note, what a click
 * there would hit. With `scroll` each is first brought to the lower edge of the window, which is
 * where scrolling down to it leaves it.
 */
function look(page: Page, scroll: boolean): Promise<Look> {
  return page.evaluate(scroll => {
    const name = (el: Element) => (el.getAttribute('aria-label') || el.textContent.trim().replace(/\s+/g, ' ').slice(0, 40))
    const missed: string[] = []
    let tried = 0
    const aim = (target: Element, at: Element, what: string) => {
      if (scroll) target.scrollIntoView({ block: 'end', behavior: 'instant' })
      const box = at.getBoundingClientRect()
      const x = box.left + box.width / 2
      const y = box.top + box.height / 2
      tried++
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight)
        return missed.push(`${what} of "${name(target)}" is off the screen at ${Math.round(x)}, ${Math.round(y)}`)
      const hit = document.elementFromPoint(x, y)
      const other = hit ? `<${hit.tagName.toLowerCase()} class="${hit.className}">` : 'nothing'
      if (!hit || !target.contains(hit))
        missed.push(`${what} of "${name(target)}" at ${Math.round(x)}, ${Math.round(y)} would hit ${other}`)
    }
    const row = document.querySelector('app-understood .understood')
    for (const chip of Array.from(document.querySelectorAll('app-understood .understood-chip'))) {
      aim(chip, chip, 'the middle')
      aim(chip, chip.querySelector('mat-icon'), 'the cross')
    }
    for (const note of Array.from(document.querySelectorAll('app-understood .understood-note')))
      aim(note, note, 'the middle')

    if (scroll) row.scrollIntoView({ block: 'end', behavior: 'instant' })
    const a = row.getBoundingClientRect()
    const out: string[] = []
    for (const el of Array.from(row.querySelectorAll('.understood-chip, .understood-note'))) {
      const box = el.getBoundingClientRect()
      if (box.left < a.left - 0.5 || box.right > a.right + 0.5 || box.top < a.top - 0.5 || box.bottom > a.bottom + 0.5)
        out.push(`"${name(el)}" reaches out of the row`)
      if (box.left < 0 || box.right > document.documentElement.clientWidth) out.push(`"${name(el)}" reaches out of the window`)
    }
    return { missed, tried, out }
  }, scroll)
}

for (const [width, height] of SIZES) {
  test.describe(`a first visit at ${width}x${height}`, () => {
    test.use({ viewport: { width, height } })

    test('every chip takes a click at its middle and at its cross, and every note is clear', async ({ page }) => {
      await firstVisit(page)
      for (const sentence of SENTENCES) {
        await type(page, sentence)
        const seen = await look(page, false)
        expect(seen.tried, `points tried for "${sentence.typed}"`).toBe(2 * sentence.chips + sentence.notes)
        expect(seen.missed, `clicks that would miss with "${sentence.typed}"`).toEqual([])
        expect(seen.out, `with "${sentence.typed}"`).toEqual([])
      }

      // And a real click: the cross of the last of six chips.
      await type(page, SENTENCES[0])
      const cross = await chips(page).last().locator('mat-icon').boundingBox()
      await page.mouse.click(cross.x + cross.width / 2, cross.y + cross.height / 2)
      await expect(chips(page)).toHaveCount(5)
    })

    test('with the filters open the row stands beside them in a wide window and is out of sight in a narrower one, and every chip takes its clicks', async ({ page }) => {
      await firstVisit(page)
      await type(page, SENTENCES[0])
      await openFilters(page)
      await settled(page)
      // Below 1080px the open filters stand in the list's place: the row of chips is not drawn
      // until the filters close, and is then as it was.
      if (width < FILTERS_BESIDE) {
        await expect(chips(page).first()).toBeHidden()
        await closeFilters(page)
        await expect(chips(page).first()).toBeVisible()
        await settled(page)
      }
      const clear = async (when: string) => {
        const seen = await look(page, true)
        expect(seen.tried, `points tried ${when}`).toBe(2 * SENTENCES[0].chips)
        expect(seen.missed, `clicks that would miss once each is scrolled to, ${when}`).toEqual([])
        expect(seen.out, `what reaches out of the row or the window ${when}`).toEqual([])
      }
      await clear(width < FILTERS_BESIDE ? 'once the filters are closed again' : 'beside the open filters')
      // From 1080px the filters can be hidden as well: the row then has the page's width.
      if (width >= FILTERS_BESIDE) {
        await closeFilters(page)
        await settled(page)
        await clear('with the filters hidden')
      }
    })

    test('the first door of the band after "Cards" takes its own presses, above the row of chips, whatever the row holds', async ({ page }) => {
      await firstVisit(page)
      for (const sentence of [...SENTENCES, MANY]) {
        await type(page, sentence)
        await expectDoorAboveTheList(page, `with "${sentence.typed}"`)
      }
      await openFilters(page)
      await settled(page)
      await expectDoorAboveTheList(page, 'with the filters open')
      // The chips lost nothing to it: in a narrower window they are back when the filters close.
      if (await filtersOpen(page) && width < FILTERS_BESIDE) {
        await closeFilters(page)
        await settled(page)
      }
      const seen = await look(page, true)
      expect(seen.tried).toBe(2 * MANY.chips + MANY.notes)
      expect(seen.missed, 'clicks that would miss once each is scrolled to').toEqual([])
    })

    if (width >= 850)
      test('when the first chip appears the doors stay where they are, and the cards go down by the row of chips '
        + 'and by the room the list keeps under it, and no further', async ({ page }) => {
        await firstVisit(page)
        const link = page.locator(FIRST_LINK)
        const before = {
          link: await link.boundingBox(), card: (await tiles(page).first().boundingBox()).y,
          row: await page.locator(ROW).boundingBox(),
        }
        await searchBox(page).fill(WITH_CARDS)
        await expect(chips(page)).toHaveCount(2)
        await expect(tiles(page)).toHaveCount(18)
        await settled(page)
        const row = await page.locator(ROW).boundingBox()
        expect(await link.boundingBox(), 'the first door, in the band').toEqual(before.link)
        // The row of chips is in the flow above the list: what it grew by is what the cards went down by.
        // From the width at which the filters stand beside the list the list keeps no room above its
        // first row while nothing stands above it, and its 20px under a row that does: there the cards
        // go down by the row and by that room, to where they stood under such a row before.
        const grown = row.height - before.row.height
        const kept = width >= FILTERS_BESIDE ? 20 : 0
        expect(grown, 'the row of chips took room').toBeGreaterThan(0)
        expect((await tiles(page).first().boundingBox()).y - before.card, 'how far the first card went down').toBeCloseTo(grown + kept, 1)
        // The row starts where the list's column does, right under the row with the count of cards.
        const results = await page.locator('app-search section.results').boundingBox()
        expect(row.x, 'the left edge of the row').toBe(results.x)
        expect(row.y, 'the top of the row').toBe(results.y)
      })
  })
}
