import { Page } from '@playwright/test'
import { test, expect, searchBox, tiles, openFilters } from './fixtures'

// On a first visit the visit-counting question is part of the page, and from 850px wide it stands in
// the room under the closed search panel, at the right. That room is also where the chips of a search
// read as a sentence stand. On windows up to about 1400px wide the question lay over the right end of
// the row: a chip there showed its cross and took no click, because the click landed on the question.
//
// These tests type sentences with the question still unanswered, at the widths where the two meet,
// at one where they do not and on a phone. For every chip they ask what a click at its middle and a
// click at its cross would hit, and the same for the notes beside the chips and for the question's
// two buttons. They also hold the two boxes apart as boxes, whatever is in them.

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

const banner = (page: Page) => page.getByRole('region', { name: 'May we count your visit?' })
const chips = (page: Page) => page.locator('app-understood .understood-chip')
const notes = (page: Page) => page.locator('app-understood .understood-note')

async function firstVisit(page: Page) {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
  await expect(banner(page)).toBeVisible()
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

    test('with the filter panel open the row and the question follow the panel, one clear of the other', async ({ page }) => {
      await firstVisit(page)
      await type(page, SENTENCES[0])
      await openFilters(page)
      await settled(page)
      const seen = await look(page, true)
      expect(seen.tried).toBe(2 * SENTENCES[0].chips + 2)
      expect(seen.missed, 'clicks that would miss once each is scrolled to').toEqual([])
      expect(seen.shared, 'what the row and the question share').toBe('nothing')
      expect(seen.out).toEqual([])
      const row = await page.locator('app-understood .understood').boundingBox()
      const question = await banner(page).boundingBox()
      expect(question.y, 'the question starts below the row').toBeGreaterThanOrEqual(row.y + row.height)
    })

    if (width >= 850)
      test('nothing moves when the first chip appears: not the question, not the cards', async ({ page }) => {
        await firstVisit(page)
        const before = { question: await banner(page).boundingBox(), card: (await tiles(page).first().boundingBox()).y }
        await searchBox(page).fill(WITH_CARDS)
        await expect(chips(page)).toHaveCount(2)
        await expect(tiles(page)).toHaveCount(17)
        await settled(page)
        expect(await banner(page).boundingBox(), 'the question, with the row beside it').toEqual(before.question)
        expect((await tiles(page).first().boundingBox()).y, 'where the first card starts').toBe(before.card)
        // The row starts where the panel does, as it does for a visitor who has answered.
        const panel = await page.locator('mat-expansion-panel').boundingBox()
        const row = await page.locator('app-understood .understood').boundingBox()
        expect(row.x, 'the left edge of the row').toBe(panel.x)
        expect(row.y, 'the top of the row').toBe(panel.y + panel.height)
      })
  })
}
