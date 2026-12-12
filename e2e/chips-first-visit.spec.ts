import { Locator, Page } from '@playwright/test'
import { test, expect, searchBox, tiles, openFilters, closeFilters, filtersOpen, pressesMissed } from './fixtures'
import { FILTERS_BESIDE } from '../src/app/search/filters-beside'
import { QUESTION } from './count-lines'

// On a first visit the visit-counting question is part of the page: it stands above the list, under
// the chips of a search read as a sentence, which stand there too. The two follow one another in
// the flow, so neither can lie on the other. (They used to share a room that the filter panel kept
// free under itself, where on windows up to about 1400px wide the question lay over the right end
// of the row: a chip there showed its cross and took no click, because the click landed on the
// question.)
//
// These tests type sentences with the question still unanswered, at six sizes of a window on a
// desk and on a phone. For every chip they ask what a click at its middle and a click at its cross
// would hit, and the same for the notes beside the chips and for the question's two buttons. They
// also hold the two boxes apart as boxes, whatever is in them.
//
// The links to the parts of the site are doors in the band at the page's head: the last test here
// holds the first of them after "Cards", whichever that is, above the row of chips and the
// question, taking its own presses.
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
// Sixteen chips: on a window 850px wide a row taller than the question beside it.
const MANY = {
  typed: 'cheap forest and wetland birds from oceania or european with a bowl or cavity nest worth at least 5 points '
    + 'under 50cm with more than 2 eggs that don\'t eat fish or rodents, not predators, brown or pink powers, beak facing left',
  chips: 16, notes: 1,
}

const banner = (page: Page) => page.getByRole('region', { name: QUESTION })
/** The box that holds the first visit's line and, when a sentence was read, the row of chips. */
const ROW = 'app-understood'
/** Where something is drawn, or nothing for what is not in the page or is not shown. */
const drawn = async (target: Locator) => await target.count() && await target.first().isVisible() ? target.first().boundingBox() : null
const chips = (page: Page) => page.locator('app-understood .understood-chip')
const notes = (page: Page) => page.locator('app-understood .understood-note')

async function firstVisit(page: Page) {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
  await expect(banner(page)).toBeVisible()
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
 * The first door after "Cards" takes its own presses, and stands above the row of chips and the
 * question, which stand above the list. While the filters stand in the list's place the row, the
 * question and the list are not drawn, and the door is held to its presses alone.
 */
async function expectDoorAboveTheList(page: Page, when: string) {
  const pressed = await pressesMissed(page, FIRST_LINK)
  expect(pressed.tried, `points tried on the first door ${when}`).toBe(3)
  expect(pressed.missed, `presses on the first door that would miss ${when}`).toEqual([])
  const link = await page.locator(FIRST_LINK).boundingBox()
  const row = await drawn(page.locator(ROW))
  const question = await drawn(page.locator('app-consent mat-card'))
  const list = await drawn(page.locator('app-display'))
  // Each of the three is drawn, but while the filters stand in the list's place, where none is.
  const inTheirPlace = page.viewportSize().width < FILTERS_BESIDE && await filtersOpen(page)
  expect([!!row, !!question, !!list], `whether the row, the question and the list are drawn ${when}`)
    .toEqual(inTheirPlace ? [false, false, false] : [true, true, true])
  if (inTheirPlace) return
  expect(row.y, `the row starts below the door ${when}`).toBeGreaterThanOrEqual(link.y + link.height)
  expect(question.y, `the question starts below the row ${when}`).toBeGreaterThanOrEqual(row.y + row.height)
  expect(list.y, `the list starts below the question ${when}`).toBeGreaterThanOrEqual(question.y + question.height)
}

interface Look {
  /** Points a click was aimed at that something else would have taken, or that are off the screen. */
  missed: string[]
  /** How many points were tried. */
  tried: number
  /** What the row and the question share, as `width by height`, when they share anything. */
  shared: string
  /** Chips and notes that reach out of the row, or out of the window sideways, and the question if it does. */
  out: string[]
}

/**
 * Asks, for the middle and the cross of every chip, the middle of every note and the middle of each
 * of the question's buttons, what a click there would hit. With `scroll` each is first brought to the
 * lower edge of the window, which is where scrolling down to it leaves it.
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
    const question = document.querySelector('app-consent mat-card')
    for (const chip of Array.from(document.querySelectorAll('app-understood .understood-chip'))) {
      aim(chip, chip, 'the middle')
      aim(chip, chip.querySelector('mat-icon'), 'the cross')
    }
    for (const note of Array.from(document.querySelectorAll('app-understood .understood-note')))
      aim(note, note, 'the middle')
    for (const button of Array.from(question.querySelectorAll('button')))
      aim(button, button, 'the middle')

    if (scroll) row.scrollIntoView({ block: 'end', behavior: 'instant' })
    const a = row.getBoundingClientRect()
    const b = question.getBoundingClientRect()
    const width = Math.min(a.right, b.right) - Math.max(a.left, b.left)
    const height = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
    const out: string[] = []
    for (const el of Array.from(row.querySelectorAll('.understood-chip, .understood-note'))) {
      const box = el.getBoundingClientRect()
      if (box.left < a.left - 0.5 || box.right > a.right + 0.5 || box.top < a.top - 0.5 || box.bottom > a.bottom + 0.5)
        out.push(`"${name(el)}" reaches out of the row`)
      if (box.left < 0 || box.right > document.documentElement.clientWidth) out.push(`"${name(el)}" reaches out of the window`)
    }
    // The question too: its buttons are at its left, and stay in reach when its right half does not.
    if (b.left < 0 || b.right > document.documentElement.clientWidth) out.push('the question reaches out of the window')
    return { missed, tried, shared: width > 0.5 && height > 0.5 ? `${Math.round(width)} by ${Math.round(height)}px` : 'nothing', out }
  }, scroll)
}

for (const [width, height] of SIZES) {
  test.describe(`a first visit at ${width}x${height}, the question unanswered`, () => {
    test.use({ viewport: { width, height } })

    test('every chip takes a click at its middle and at its cross, every note is clear, the question\'s buttons too', async ({ page }) => {
      await firstVisit(page)
      for (const sentence of SENTENCES) {
        await type(page, sentence)
        const seen = await look(page, false)
        expect(seen.tried, `points tried for "${sentence.typed}"`).toBe(2 * sentence.chips + sentence.notes + 2)
        expect(seen.missed, `clicks that would miss with "${sentence.typed}"`).toEqual([])
        expect(seen.shared, `what the row and the question share with "${sentence.typed}"`).toBe('nothing')
        expect(seen.out, `with "${sentence.typed}"`).toEqual([])
        // The question is still there to answer, whole, without scrolling. All of it and not only its
        // buttons, which are at its left: a row that kept its width would push the rest out of the window.
        await expect(banner(page), `the question, whole inside the window, with "${sentence.typed}"`).toBeInViewport({ ratio: 1 })
        await expect(banner(page).getByRole('button', { name: 'Accept' })).toBeInViewport({ ratio: 1 })
        await expect(banner(page).getByRole('button', { name: 'Decline' })).toBeInViewport({ ratio: 1 })
      }

      // And a real click: the cross of the last of six chips, which is the one the question covered.
      await type(page, SENTENCES[0])
      const cross = await chips(page).last().locator('mat-icon').boundingBox()
      await page.mouse.click(cross.x + cross.width / 2, cross.y + cross.height / 2)
      await expect(chips(page)).toHaveCount(5)
      await expect(banner(page)).toHaveCount(1)

      // The question takes its own click too.
      await banner(page).getByRole('button', { name: 'Decline' }).click()
      await expect(banner(page)).toHaveCount(0)
      await expect(chips(page)).toHaveCount(5)
    })

    test('with the filters open the row and the question stand beside them in a wide window and are out of sight in a narrower one, and one is clear of the other', async ({ page }) => {
      await firstVisit(page)
      await type(page, SENTENCES[0])
      await openFilters(page)
      await settled(page)
      // Below 1080px the open filters stand in the list's place: the row of chips and the question
      // are not drawn until the filters close, and are then as they were.
      if (width < FILTERS_BESIDE) {
        await expect(chips(page).first()).toBeHidden()
        await expect(banner(page)).toBeHidden()
        await closeFilters(page)
        await expect(banner(page)).toBeVisible()
        await settled(page)
      }
      const clear = async (when: string) => {
        const seen = await look(page, true)
        expect(seen.tried, `points tried ${when}`).toBe(2 * SENTENCES[0].chips + 2)
        expect(seen.missed, `clicks that would miss once each is scrolled to, ${when}`).toEqual([])
        expect(seen.shared, `what the row and the question share ${when}`).toBe('nothing')
        expect(seen.out, `what reaches out of the row or the window ${when}`).toEqual([])
        const row = await page.locator('app-understood .understood').boundingBox()
        const question = await banner(page).boundingBox()
        expect(question.y, `the question starts below the row ${when}`).toBeGreaterThanOrEqual(row.y + row.height)
      }
      await clear(width < FILTERS_BESIDE ? 'once the filters are closed again' : 'beside the open filters')
      // From 1080px the filters can be hidden as well: the row and the question then have the page's width.
      if (width >= FILTERS_BESIDE) {
        await closeFilters(page)
        await settled(page)
        await clear('with the filters hidden')
      }
    })

    test('the first door of the band after "Cards" takes its own presses, above the row of chips and the question, whatever the row holds', async ({ page }) => {
      await firstVisit(page)
      for (const sentence of [...SENTENCES, MANY]) {
        await type(page, sentence)
        await expectDoorAboveTheList(page, `with "${sentence.typed}"`)
      }
      await openFilters(page)
      await settled(page)
      await expectDoorAboveTheList(page, 'with the filters open')
      // The chips and the question lost nothing to it: in a narrower window they are back when the filters close.
      if (await filtersOpen(page) && width < FILTERS_BESIDE) {
        await closeFilters(page)
        await settled(page)
      }
      const seen = await look(page, true)
      expect(seen.tried).toBe(2 * MANY.chips + MANY.notes + 2)
      expect(seen.missed, 'clicks that would miss once each is scrolled to').toEqual([])
    })

    if (width >= 850)
      test('when the first chip appears the doors stay where they are, and the question and the cards go down by the row of chips and no further', async ({ page }) => {
        await firstVisit(page)
        const link = page.locator(FIRST_LINK)
        const before = {
          question: await banner(page).boundingBox(), link: await link.boundingBox(), card: (await tiles(page).first().boundingBox()).y,
          row: await page.locator(ROW).boundingBox(),
        }
        await searchBox(page).fill(WITH_CARDS)
        await expect(chips(page)).toHaveCount(2)
        await expect(tiles(page)).toHaveCount(18)
        await settled(page)
        const question = await banner(page).boundingBox()
        const row = await page.locator(ROW).boundingBox()
        expect(await link.boundingBox(), 'the first door, in the band').toEqual(before.link)
        // The row of chips is in the flow above the question: what it grew by is what the question and the cards went down by.
        const grown = row.height - before.row.height
        expect(grown, 'the row of chips took room').toBeGreaterThan(0)
        expect(question.y - before.question.y, 'how far the question went down').toBeCloseTo(grown, 1)
        expect([question.x, question.width, question.height], 'the question, from side to side').toEqual([before.question.x, before.question.width, before.question.height])
        expect((await tiles(page).first().boundingBox()).y - before.card, 'how far the first card went down').toBeCloseTo(grown, 1)
        // The row starts where the list's column does, right under the row with the count of cards.
        const results = await page.locator('app-search section.results').boundingBox()
        expect(row.x, 'the left edge of the row').toBe(results.x)
        expect(row.y, 'the top of the row').toBe(results.y)
      })
  })
}
