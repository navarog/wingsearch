import { Page } from '@playwright/test'
import { test, expect, tiles, openFilters, birdCount } from './fixtures'
import { QUESTION } from './count-lines'
import { faults, row, start, toggle, widen, widestNumbers } from './search-row'
import { tile } from './filter-controls'
import { FILTERS_BESIDE } from '../src/app/search/filters-beside'

// The search row holds the search field and stays at the window's top. The six counts of the list
// are the tiles of the first two groups at the head of the filters' form, at every width of window:
// the three kinds of card side by side, and under them the three habitats side by side, each with
// its number as a small line under its word. The form's inside is 288px wide while the filters
// stand beside the list, which they do in a window from 1080px (src/app/search/filters-beside.ts),
// and in a narrower window it is as wide as the page leaves it. The counts used to be a row of
// numbers with pictures at the form's head, and before that they stood in the header of a filter
// panel where that header had room for them.

/** A width once, whatever the number is: a test's name has the width in it, and two tests of a file cannot have one name. */
const each = (...widths: number[]) => [...new Set(widths)].sort((a, b) => a - b)

/** Phones, the widths on either side of the one the filters come to stand beside the list at, and a desk. */
const WIDTHS = each(320, 360, 390, 599, 600, 700, FILTERS_BESIDE - 1, FILTERS_BESIDE, 1280, 1920)

const answered = async ({ context, baseURL }) => {
  await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
}

/** A press at a point: a finger's tap on a phone, a mouse's click otherwise. */
const press = (page: Page, isMobile: boolean, x: number, y: number) => isMobile ? page.touchscreen.tap(x, y) : page.mouse.click(x, y)

/** The page has drawn what a press changed, and has brought itself to the row where the filters take the list's place. */
const rested = (page: Page) => page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))

/** A press at the middle of the button that shows and hides the filters, where it stands now. */
async function pressToggle(page: Page, isMobile: boolean, open: boolean) {
  const at = (await row(page)).toggle
  await press(page, isMobile, (at.left + at.right) / 2, (at.top + at.bottom) / 2)
  await expect(toggle(page)).toHaveAttribute('aria-expanded', String(open))
  await rested(page)
}

test.describe('for a visitor who has answered the cookie question', () => {
  test.beforeEach(answered)

  for (const width of WIDTHS) {
    test(`at ${width}px of window the six counts are the tiles of the first two groups at the head of the filters, three in a row, with none cut off or outside the form, the search row holds its field, the page is no wider than its window, and a press at the button shows and hides the filters`, async ({ page, isMobile }) => {
      test.skip(isMobile && width >= 850, 'a window this wide is tried once, in the desktop project')
      await page.setViewportSize({ width, height: 800 })
      await start(page)
      const loaded = await row(page)
      expect(loaded.window).toBe(width)
      // Beside the list the filters are open when the page opens, and in a narrower window closed.
      expect([loaded.open, loaded.beside], 'as the page opens').toEqual([width >= FILTERS_BESIDE, width >= FILTERS_BESIDE])
      expect(faults(loaded), 'as the page opens').toEqual([])

      await pressToggle(page, isMobile, !loaded.open)
      const pressed = await row(page)
      expect(pressed.beside, 'the filters stand beside the list only in a wide window, and only while they are open').toBe(pressed.open && width >= FILTERS_BESIDE)
      expect(faults(pressed), `with the filters ${pressed.open ? 'shown' : 'hidden'} by the button`).toEqual([])
      // The button says "Filters" or "Hide filters", so it is not equally wide in both states: it begins where it began.
      expect(pressed.toggle.left, 'the button begins where it was pressed').toBe(loaded.toggle.left)

      await pressToggle(page, isMobile, loaded.open)
      const back = await row(page)
      expect(faults(back), 'with the filters as the page opened them').toEqual([])
      // Each of the two states showed the counts once: open, they are six, each whole.
      expect((loaded.open ? loaded : pressed).counts.map(count => count.cut), 'the six counts while the filters are open').toEqual([0, 0, 0, 0, 0, 0])
    })
  }

  test('the counts are two rows of three at the head of the filters on a page that is loaded at any width and on one whose window changes', async ({ page }) => {
    await page.setViewportSize({ width: FILTERS_BESIDE - 1, height: 800 })
    await start(page)
    const where = async () => { const now = await row(page); return { open: now.open, beside: now.beside, counts: now.counts.length, faults: faults(now) } }
    expect(await where(), `loaded at ${FILTERS_BESIDE - 1}px`).toEqual({ open: false, beside: false, counts: 6, faults: [] })
    await openFilters(page)
    expect(await where(), `opened at ${FILTERS_BESIDE - 1}px`).toEqual({ open: true, beside: false, counts: 6, faults: [] })
    // A window that becomes wide opens the filters beside the list, and one that becomes narrow closes them.
    // The counts are in the page while the filters are closed too, and are not drawn then.
    for (const [width, wide] of [[FILTERS_BESIDE, true], [1280, true], [600, false], [671, false], [FILTERS_BESIDE - 1, false], [FILTERS_BESIDE, true], [320, false]] as const) {
      await widen(page, width)
      await expect(toggle(page), `made ${width}px wide`).toHaveAttribute('aria-expanded', String(wide))
      expect(await where(), `made ${width}px wide`).toEqual({ open: wide, beside: wide, counts: 6, faults: [] })
    }
    await openFilters(page)
    expect(await where(), 'opened at 320px').toEqual({ open: true, beside: false, counts: 6, faults: [] })
    // And a page that is loaded at the width.
    await page.setViewportSize({ width: FILTERS_BESIDE, height: 800 })
    await start(page)
    expect(await where(), `loaded at ${FILTERS_BESIDE}px`).toEqual({ open: true, beside: true, counts: 6, faults: [] })
  })

  // The numbers of the whole list need not be the widest the counts can show: a face can draw 20
  // wider than 61 and 200 wider than 707, so a list that a search has made shorter can need more of
  // a tile. Beside the list the form's inside is 288px wide, whatever the window, and a tile a third
  // of that less the gaps.
  for (const width of each(320, 360, 390, FILTERS_BESIDE, 1280)) {
    test(`at ${width}px the head of the filters holds the counts with the widest numbers each of them can show`, async ({ page, isMobile }) => {
      test.skip(isMobile && width >= 850, 'a window this wide is tried once, in the desktop project')
      await page.setViewportSize({ width, height: 800 })
      await start(page)
      await openFilters(page)
      const asLoaded = await row(page)
      expect(asLoaded.counts.map(count => count.text), 'the numbers of the whole list').toHaveLength(6)
      if (width >= FILTERS_BESIDE) expect(Math.round(asLoaded.form.right - asLoaded.form.left), 'the form\'s inside beside the list').toBe(288)
      const widest = await widestNumbers(page)
      const now = await row(page)
      expect(now.counts.map(count => count.text)).toEqual(widest)
      const wide = (counts: { numberWide: number }[]) => counts.reduce((sum, count) => sum + count.numberWide, 0)
      // The numbers that were put there are no narrower than the list's own, or this test tries nothing.
      expect(wide(now.counts), 'the counts with the widest numbers').toBeGreaterThanOrEqual(wide(asLoaded.counts))
      expect(faults(now), `with ${widest.join(', ')}`).toEqual([])
    })
  }

  // The counts take the same room whatever the list holds, so that no click moves the tiles, the
  // steps and the pills under them: filter-buttons.spec.ts holds that from 320 to 599px. These are a
  // width between a phone's and a desk's, where the filters stand in the list's place, and a desk,
  // where they stand beside it.
  for (const width of each(640, 1280)) {
    test(`at ${width}px the counts take the same room under the whole list, a short one and one without a bird`, async ({ page, isMobile }) => {
      test.skip(isMobile && width >= 850, 'a window this wide is tried once, in the desktop project')
      await page.setViewportSize({ width, height: 844 })
      await start(page)
      await openFilters(page)
      await page.evaluate(() => document.fonts.ready)
      // A tile, a step and a pill by its place among them: a tile's name says its state and its number, which a press changes.
      const places = () => page.locator('app-search aside.filters').evaluate(filters =>
        Array.from(filters.querySelectorAll('button.tile, button.step, button.pill')).map((el, i) => {
          const box = el.getBoundingClientRect()
          // Where a button stands in what scrolls it: the filters beside the list scroll by themselves.
          return `${i} ${el.className.split(' ')[0]} ${box.left} ${box.top + scrollY + filters.scrollTop}`
        }))
      // The room of the counts: the two groups whose tiles they are, each with its heading.
      const room = () => page.locator('app-search aside.filters').evaluate(filters =>
        ['fg-kind', 'fg-habitat'].map(id => filters.querySelector(`section[aria-labelledby="${id}"]`).getBoundingClientRect().height))
      const [before, height, whole] = [await places(), await room(), await birdCount(page)]
      expect(before.length).toBeGreaterThan(20)

      await tile(page, 'yellow power').click()
      await expect.poll(() => birdCount(page)).toBeLessThan(whole)
      expect(await room(), 'the counts over a short list').toEqual(height)
      expect(await places(), 'the buttons under a short list').toEqual(before)
      await tile(page, 'no nest').click()
      await expect.poll(() => birdCount(page)).toBe(0)
      expect(await room(), 'the counts over a list without a bird').toEqual(height)
      expect(await places(), 'the buttons under a list without a bird').toEqual(before)
      // The counts are looked at where they stand, at the head of the filters: the presses brought the page down to the tiles.
      await page.locator('app-search aside.filters').evaluate(filters => {
        filters.scrollTop = 0
        scrollTo({ top: 0, behavior: 'instant' })
      })
      expect(faults(await row(page))).toEqual([])
    })
  }

  test('a press on each count is that count\'s own and leaves the filters open', async ({ page, isMobile }) => {
    await start(page)
    await openFilters(page)
    const counts = page.locator('app-search aside.filters .stats-entry')
    await expect(counts).toHaveCount(6)
    // A count's state is what its tile says of itself: whether it is pressed, and which of its states it is in.
    const states = () => counts.evaluateAll(els => els.map(el => `${el.getAttribute('aria-pressed')} ${el.getAttribute('data-state')}`))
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
      // The pressed count has changed.
      await changes(i, before[i], `count ${i + 1} after a press at its middle`)
      await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true')
      // Back to what it was: a kind of card with one more press, a habitat with two.
      for (let again = 0; again < 3; again++) {
        const now = (await states())[i]
        if (now === before[i]) break
        await counts.nth(i).click()
        await changes(i, now, `count ${i + 1} after ${again + 1} more of its presses`)
      }
      await expect.poll(states).toEqual(before)
    }
    await expect(tiles(page)).toHaveCount(18)
  })
})

// The counts are controls among the filters. A visitor who has not answered the cookie question has
// the question above the list: beside the open filters in a wide window, and out of sight with the
// list while the filters stand in the list's place.
for (const width of [620, 700, 1280]) {
  test(`on a first visit at ${width}px, with the cookie question unanswered, each count in the open filters takes a press at its middle, and so does the button that shows the filters`, async ({ page, context, isMobile }) => {
    test.skip(isMobile && width >= 850, 'a window this wide is tried once, in the desktop project')
    await page.setViewportSize({ width, height: 800 })
    await start(page)
    const question = page.getByRole('region', { name: QUESTION })
    await expect(question).toBeVisible()
    const loaded = await row(page)
    expect(faults(loaded)).toEqual([])
    if (!loaded.open) await pressToggle(page, isMobile, true)
    const open = await row(page)
    expect(open.counts).toHaveLength(6)
    expect(faults(open)).toEqual([])
    // A real press on the first of them: that kind of card is switched off, and the filters stay open.
    const first = page.locator('app-search aside.filters .stats-entry').first()
    await expect(first).toHaveAttribute('aria-pressed', 'true')
    await press(page, isMobile, (open.counts[0].left + open.counts[0].right) / 2, (open.counts[0].top + open.counts[0].bottom) / 2)
    await expect(first).toHaveAttribute('aria-pressed', 'false')
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true')
    // In the list's place the filters are all there is under the row: the question is back with the list.
    if (!open.beside) {
      await expect(question).toBeHidden()
      await pressToggle(page, isMobile, false)
    }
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
