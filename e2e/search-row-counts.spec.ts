import { Page } from '@playwright/test'
import { test, expect, tiles, firstPage, openFilters, birdCount } from './fixtures'
import { QUESTION } from './count-lines'
import { faults, header, row, start, widen, widestNumbers } from './search-row'
import { STATS_IN_THE_ROW } from '../src/app/search/stats-in-the-row'

// The search row is the header of the filter panel: the search field, the six counts and the arrow.
// The counts stand in it only in a window wide enough for the row to hold them
// (src/app/search/stats-in-the-row.ts); in a narrower window they stand inside the open filters.
// They used to stand in the row from 600px of window, where the row could not hold them: up to 671px
// a part of each of the three habitat counts was cut off at the row's end, up to 643px none of the
// three took a press at its middle, and up to 673px the last count lay under the arrow's drawing.

/** A width once, whatever the number is: a test's name has the width in it, and two tests of a file cannot have one name. */
const each = (...widths: number[]) => [...new Set(widths)].sort((a, b) => a - b)

/** The widths the row was broken at, the two beside the width the counts come into the row at, and some on either side. */
const WIDTHS = each(599, 600, 620, 640, 655, 671, STATS_IN_THE_ROW - 1, STATS_IN_THE_ROW, 700, 1280)

const answered = async ({ context, baseURL }) => {
  await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
}

/** A press at a point: a finger's tap on a phone, a mouse's click otherwise. */
const press = (page: Page, isMobile: boolean, x: number, y: number) => isMobile ? page.touchscreen.tap(x, y) : page.mouse.click(x, y)

/** The panel has finished opening or closing: what is in it stands where it will stay. */
const rested = (page: Page) => expect.poll(() => page.locator('.mat-expansion-panel-content-wrapper, .mat-expansion-panel-content')
  .evaluateAll(els => els.reduce((n, el) => n + el.getAnimations().length, 0))).toBe(0)

test.describe('for a visitor who has answered the cookie question', () => {
  test.beforeEach(answered)

  for (const width of WIDTHS) {
    test(`at ${width}px of window no count is cut off, under the arrow or over the search field, the page is no wider than its window, and a press at the arrow opens and closes the filters`, async ({ page, isMobile }) => {
      test.skip(isMobile && width >= 850, 'a window this wide is tried once, in the desktop project')
      await page.setViewportSize({ width, height: 800 })
      await start(page)
      const closed = await row(page)
      expect(closed.window).toBe(width)
      expect(faults(closed), 'with the filters closed').toEqual([])

      const at = { x: (closed.arrow.left + closed.arrow.right) / 2, y: (closed.arrow.top + closed.arrow.bottom) / 2 }
      await press(page, isMobile, at.x, at.y)
      await expect(header(page)).toHaveAttribute('aria-expanded', 'true')
      await rested(page)
      const open = await row(page)
      // Open, the counts that are not in the row are drawn in the panel, each whole and inside it.
      expect(faults(open), 'with the filters open').toEqual([])
      expect([open.arrow.left, open.arrow.right], 'the arrow stays where it was pressed').toEqual([closed.arrow.left, closed.arrow.right])

      await press(page, isMobile, at.x, at.y)
      await expect(header(page)).toHaveAttribute('aria-expanded', 'false')
    })
  }

  test('the counts stand in the row from the width the row holds them at and inside the filters below it, and go with the window when its width changes', async ({ page }) => {
    await page.setViewportSize({ width: STATS_IN_THE_ROW - 1, height: 800 })
    await start(page)
    const where = async () => { const now = await row(page); return { row: now.inRow.length, panel: now.inPanel.length, faults: faults(now) } }
    expect(await where(), `loaded at ${STATS_IN_THE_ROW - 1}px`).toEqual({ row: 0, panel: 6, faults: [] })
    for (const [width, inRow] of [[STATS_IN_THE_ROW, true], [1280, true], [600, false], [671, false], [STATS_IN_THE_ROW - 1, false], [STATS_IN_THE_ROW, true], [320, false]] as const) {
      await widen(page, width)
      expect(await where(), `made ${width}px wide`).toEqual(inRow ? { row: 6, panel: 0, faults: [] } : { row: 0, panel: 6, faults: [] })
    }
    // And a page that is loaded at the width.
    await page.setViewportSize({ width: STATS_IN_THE_ROW, height: 800 })
    await start(page)
    expect(await where(), `loaded at ${STATS_IN_THE_ROW}px`).toEqual({ row: 6, panel: 0, faults: [] })
  })

  // The numbers of the whole list are not the widest the counts can show: the counts' face draws 20
  // wider than 61 and 200 wider than 707, so a list that a search has made shorter can need more of
  // the row. From 850px the panel is 700px wide, whatever the window.
  for (const width of each(STATS_IN_THE_ROW, 849, 850, 1280)) {
    test(`at ${width}px the row holds the counts with the widest numbers each of them can show`, async ({ page, isMobile }) => {
      test.skip(isMobile && width >= 850, 'a window this wide is tried once, in the desktop project')
      await page.setViewportSize({ width, height: 800 })
      await start(page)
      const asLoaded = await row(page)
      expect(asLoaded.inRow.map(count => count.text), 'the numbers of the whole list').toHaveLength(6)
      const widest = await widestNumbers(page)
      const now = await row(page)
      expect(now.inRow.map(count => count.text)).toEqual(widest)
      const end = (counts: { right: number }[]) => Math.max(...counts.map(count => count.right))
      // The numbers that were put there are no narrower than the list's own, or this test tries nothing.
      expect(end(now.inRow) - now.inRow[0].left, 'the counts with the widest numbers').toBeGreaterThanOrEqual(end(asLoaded.inRow) - asLoaded.inRow[0].left)
      expect(faults(now), `with ${widest.join(', ')}`).toEqual([])
    })
  }

  // Inside the filters the counts take the same room whatever the list holds, so that no click moves
  // the buttons under them: filter-buttons.spec.ts holds that from 320 to 599px, where the counts
  // always stood there. These are widths at which they stand there since the row is held to its room.
  for (const width of each(640, STATS_IN_THE_ROW - 1)) {
    test(`at ${width}px the counts inside the filters take the same room under the whole list, a short one and one without a bird`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 })
      await start(page)
      await openFilters(page)
      await page.evaluate(() => document.fonts.ready)
      const button = (name: string) => page.getByRole('button', { name, exact: true })
      const places = () => page.locator('mat-expansion-panel').evaluate(panel =>
        Array.from(panel.querySelectorAll('.filter-row [role="button"], .packs [role="button"]')).map(el => {
          const box = el.getBoundingClientRect()
          return `${el.getAttribute('aria-label')} ${box.left} ${box.top + scrollY}`
        }))
      const room = () => page.locator('.mat-expansion-panel-body .stats-container').evaluate(el => el.getBoundingClientRect().height)
      const [before, height, whole] = [await places(), await room(), await birdCount(page)]
      expect(before.length).toBeGreaterThan(20)

      await button('yellow power').click()
      await expect.poll(() => birdCount(page)).toBeLessThan(whole)
      expect(await room(), 'the counts over a short list').toBe(height)
      expect(await places(), 'the buttons under a short list').toEqual(before)
      await button('no nest').click()
      await expect.poll(() => birdCount(page)).toBe(0)
      expect(await room(), 'the counts over a list without a bird').toBe(height)
      expect(await places(), 'the buttons under a list without a bird').toEqual(before)
      expect(faults(await row(page))).toEqual([])
    })
  }

  test('in the row, a press on each count is that count\'s own and leaves the filters closed', async ({ page, isMobile }) => {
    await page.setViewportSize({ width: STATS_IN_THE_ROW, height: 800 })
    await start(page)
    const counts = header(page).locator('.stats-entry')
    await expect(counts).toHaveCount(6)
    // A count's state is in its classes. A count is a button, and the one that was pressed has the
    // focus, which the CDK marks with classes of its own: those say nothing of the count's state.
    const states = () => counts.evaluateAll(els => els.map(el =>
      Array.from(el.classList).filter(name => name !== 'stats-entry' && !/^cdk-(\w+-)?focused$/.test(name)).join(' ')))
    // A press is not drawn inside its click. The click's handler writes the address, and the page
    // draws what the press changed in its next pass, which after a press came with the page's next
    // frame every time it was measured. One read straight after the press can come before that frame
    // and see the count as it was (CLAUDE.md, "Tests"). So a read that follows a press waits for the
    // pressed count to change, as a visitor sees it change a moment later.
    const changes = (i: number, was: string, what: string) => expect.poll(async () => (await states())[i], what).not.toBe(was)
    const before = await states()
    for (let i = 0; i < 6; i++) {
      const box = await counts.nth(i).boundingBox()
      await press(page, isMobile, box.x + box.width / 2, box.y + box.height / 2)
      // The pressed count has changed, and it alone but for the habitats, which a kind of card switches off with itself.
      await changes(i, before[i], `count ${i + 1} after a press at its middle`)
      await expect(header(page)).toHaveAttribute('aria-expanded', 'false')
      // Back to what it was: a kind of card with one more press, a habitat with two.
      for (let again = 0; again < 3; again++) {
        const now = (await states())[i]
        if (now === before[i]) break
        await counts.nth(i).click()
        await changes(i, now, `count ${i + 1} after ${again + 1} more of its presses`)
      }
      await expect.poll(states).toEqual(before)
    }
    await expect(tiles(page)).toHaveCount(firstPage(page))
  })
})

// The counts are controls, and in a window narrower than the row needs they are among the filters,
// where a visitor who has not answered the cookie question has the question under the panel.
for (const width of [620, 700]) {
  test(`on a first visit at ${width}px, with the cookie question unanswered, each count in the open filters takes a press at its middle, and so does the arrow`, async ({ page, context, isMobile }) => {
    test.skip(width >= STATS_IN_THE_ROW, 'the counts stand in the row at this width')
    await page.setViewportSize({ width, height: 800 })
    await start(page)
    const question = page.getByRole('region', { name: QUESTION })
    await expect(question).toBeVisible()
    const closed = await row(page)
    expect(faults(closed)).toEqual([])
    await press(page, isMobile, (closed.arrow.left + closed.arrow.right) / 2, (closed.arrow.top + closed.arrow.bottom) / 2)
    await expect(header(page)).toHaveAttribute('aria-expanded', 'true')
    await rested(page)
    const open = await row(page)
    expect(open.inPanel).toHaveLength(6)
    expect(faults(open)).toEqual([])
    // A real press on the first of them: the bonus cards are switched off, and the filters stay open.
    const bonuses = page.locator('.mat-expansion-panel-body .stats-entry').first()
    await expect(bonuses).not.toHaveClass(/inactive/)
    await press(page, isMobile, (open.inPanel[0].left + open.inPanel[0].right) / 2, (open.inPanel[0].top + open.inPanel[0].bottom) / 2)
    await expect(bonuses).toHaveClass(/inactive/)
    await expect(header(page)).toHaveAttribute('aria-expanded', 'true')
    // The question is still there, with its two choices taking their own presses, and nothing was kept.
    await expect(question).toBeVisible()
    const choices = await question.getByRole('button').evaluateAll(buttons => buttons.map(button => {
      button.scrollIntoView({ block: 'nearest', behavior: 'instant' })
      const box = button.getBoundingClientRect()
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
      return !!hit && button.contains(hit)
    }))
    expect(choices).toEqual([true, true])
    expect(await context.cookies()).toEqual([])
  })
}
