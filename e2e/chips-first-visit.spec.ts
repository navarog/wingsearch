import { Page } from '@playwright/test'
import { test, expect, searchBox, tiles, firstPage, openFilters, pressesMissed } from './fixtures'

// From 850px wide the chips of a search read as a sentence stand in the room under the closed
// search panel. The site once asked a question in that room on a first visit, at the right, and on
// windows up to about 1400px wide the question lay over the right end of the row: a chip there
// showed its cross and took no click.
//
// These tests type sentences on a first visit, at the widths where the two met, at one where they
// did not and on a phone. For every chip they ask what a click at its middle and a click at its
// cross would hit, and the same for the notes beside the chips.
//
// The row of links stands under the form: the link to the daily puzzle, and before it the link to
// the rules question page while the site has that page (src/app/store/rules-page.ts). The row is
// pulled up into the foot of the room under the panel while the row of chips shows nothing, and
// follows the form while it shows anything. The last tests here hold its first link, whichever
// that is, under the row of chips, taking its own presses.
const FIRST_LINK = '.list-links > :first-child a'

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

const chips = (page: Page) => page.locator('app-understood .understood-chip')
const notes = (page: Page) => page.locator('app-understood .understood-note')

async function firstVisit(page: Page) {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await page.evaluate(() => document.fonts.ready)
}

/** The page has drawn what it did with the last key, and nothing under the panel is still moving. */
async function settled(page: Page) {
  await page.evaluate(() => new Promise<void>(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve)))))
  await expect.poll(() => page.locator('app-understood, .mat-expansion-panel-content-wrapper, .mat-expansion-panel-content')
    .evaluateAll(els => els.reduce((n, el) => n + el.getAnimations().length, 0))).toBe(0)
}

async function type(page: Page, sentence: { typed: string, chips: number, notes: number }) {
  await searchBox(page).fill(sentence.typed)
  await expect(chips(page)).toHaveCount(sentence.chips)
  await expect(notes(page)).toHaveCount(sentence.notes)
  await settled(page)
}

/** The first link is under the row, above the list, and a press on it is its own. */
async function expectLinkUnderTheForm(page: Page, when: string) {
  const pressed = await pressesMissed(page, FIRST_LINK)
  expect(pressed.tried, `points tried on the first link ${when}`).toBe(3)
  expect(pressed.missed, `presses on the first link that would miss ${when}`).toEqual([])
  const link = await page.locator(FIRST_LINK).boundingBox()
  const row = await page.locator('app-understood .understood').boundingBox()
  const list = await page.locator('app-display').boundingBox()
  expect(link.y, `the link starts below the row ${when}`).toBeGreaterThanOrEqual(row.y + row.height)
  expect(list.y, `the list starts below the link ${when}`).toBeGreaterThanOrEqual(link.y + link.height)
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
 * Asks, for the middle and the cross of every chip and the middle of every note, what a click there would hit. With `scroll` each is first brought to the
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

    test('with the filter panel open the row follows the panel, and every chip takes its clicks there', async ({ page }) => {
      await firstVisit(page)
      await type(page, SENTENCES[0])
      await openFilters(page)
      await settled(page)
      const seen = await look(page, true)
      expect(seen.tried).toBe(2 * SENTENCES[0].chips)
      expect(seen.missed, 'clicks that would miss once each is scrolled to').toEqual([])
      expect(seen.out).toEqual([])
      const row = await page.locator('app-understood .understood').boundingBox()
      const panel = await page.locator('mat-expansion-panel').boundingBox()
      expect(row.y, 'the row starts below the panel').toBeGreaterThanOrEqual(panel.y + panel.height)
    })

    test('the first link under the form follows it: under the row, and takes its own presses', async ({ page }) => {
      await firstVisit(page)
      for (const sentence of [...SENTENCES, MANY]) {
        await type(page, sentence)
        await expectLinkUnderTheForm(page, `with "${sentence.typed}"`)
      }
      await openFilters(page)
      await settled(page)
      await expectLinkUnderTheForm(page, 'with the filter panel open')
      // The chips lost nothing to it.
      const seen = await look(page, true)
      expect(seen.tried).toBe(2 * MANY.chips + MANY.notes)
      expect(seen.missed, 'clicks that would miss once each is scrolled to').toEqual([])
    })

    if (width >= 850)
      test('nothing moves when the first chip appears: not the first link under the form, not the cards', async ({ page }) => {
        await firstVisit(page)
        const link = page.locator(FIRST_LINK)
        const before = { link: await link.boundingBox(), card: (await tiles(page).first().boundingBox()).y }
        await searchBox(page).fill(WITH_CARDS)
        await expect(chips(page)).toHaveCount(2)
        await expect(tiles(page)).toHaveCount(18)
        await settled(page)
        expect(await link.boundingBox(), 'the first link').toEqual(before.link)
        expect((await tiles(page).first().boundingBox()).y, 'where the first card starts').toBe(before.card)
        // The row starts where the panel does.
        const panel = await page.locator('mat-expansion-panel').boundingBox()
        const row = await page.locator('app-understood .understood').boundingBox()
        expect(row.x, 'the left edge of the row').toBe(panel.x)
        expect(row.y, 'the top of the row').toBe(panel.y + panel.height)
      })
  })
}
