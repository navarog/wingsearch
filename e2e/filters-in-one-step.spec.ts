import { Page } from '@playwright/test'
import { test, expect, tiles, firstPage, filtersButton, filtersFrame } from './fixtures'
import { FILTERS_BESIDE } from '../src/app/search/filters-beside'

// The filters are shown and hidden in one step: beside the list in a window from 1080px, and in the
// list's place in a narrower one, where the list is not drawn meanwhile. Nothing above the list
// slides, and no box above the list has a transition.
//
// These tests hide and show the filters on a first visit and read, in every frame, where the list
// starts: it never moves up or down, nothing slides, and the list ends where it began, under the
// row with the count of cards, with its first row under the margin its grid keeps above itself.
// From the width at which the filters stand beside the list the grid keeps no such margin, with
// the filters shown and with them hidden: the first row begins at the top of the list's box, on
// the line the filters' box begins on (filters-row.spec.ts).
//
// (Until the filters had a frame of their own they were a panel that kept a room under itself from
// 850px: 300px while it was closed and 100px while it was open. The room slid with the panel, and
// these tests held the list to going with the panel both ways and never against it. For one build
// of the time when the site asked a question in that room the closing did not slide: the list
// stepped down by 59px at 1280x800 and then went up with the panel. The room went with the panel.)

/** How far under the row with the count of cards the list's box starts when nothing stands above it, in px. */
const UNDER_ROW = 12
/**
 * How far under the top of its box the list's first row starts: the margin its grid keeps above
 * itself (display.component.scss), and none from the width at which the filters stand beside the list.
 */
const aboveFirstRow = (width: number) => width >= FILTERS_BESIDE ? 0 : 20

const onPage = (page: Page, selector: string, edge: 'top' | 'bottom') => page.locator(selector)
  .evaluate((part, side: 'top' | 'bottom') => Math.round((part.getBoundingClientRect()[side] + scrollY) * 10) / 10, edge)

/** Where the list starts, in px from the top of the page. */
const listTop = (page: Page) => onPage(page, 'app-display', 'top')

/** Where the list's first row starts, on the same scale. */
const firstRow = (page: Page) => onPage(page, 'app-display .card-grid', 'top')

/** Where the row with the count of cards ends, under which the list stands, on the same scale. */
const underRow = (page: Page) => onPage(page, 'app-search .found', 'bottom')

/** Where the box ends that holds what stands above the list (the chips of a sentence, a first visit's line), on the same scale. */
const underBox = (page: Page) => onPage(page, 'app-search .below-panel', 'bottom')

interface Frames {
  /** Where the list started in each frame from the first look on; nothing for a frame in which the list was not drawn. */
  lists: (number | null)[]
  /** What the browser was animating in those frames on the filters, on the list's column and on what stands above the list. */
  sliding: string[]
  done: boolean
}

/** Reads where the list starts once a frame, from now on. */
const watchFrames = (page: Page) => page.evaluate(() => {
  const list = document.querySelector<HTMLElement>('app-display')
  const frames: Frames = { lists: [], sliding: [], done: false }
  ;(window as unknown as { frames: Frames }).frames = frames
  const frame = () => {
    if (frames.done) return
    frames.lists.push(list.offsetParent ? Math.round((list.getBoundingClientRect().top + scrollY) * 10) / 10 : null)
    for (const part of document.querySelectorAll('app-search .lay, app-search aside.filters, app-search .results, app-search .below-panel, app-understood')) {
      for (const moving of part.getAnimations())
        frames.sliding.push((moving as CSSTransition).transitionProperty || (moving as CSSAnimation).animationName || 'an animation')
    }
    requestAnimationFrame(frame)
  }
  frame()
})

/** Thirty frames more, and then every frame since the first look. */
async function watched(page: Page): Promise<Frames> {
  const from = await page.evaluate(() => (window as unknown as { frames: Frames }).frames.lists.length)
  await expect.poll(() => page.evaluate(() => (window as unknown as { frames: Frames }).frames.lists.length)).toBeGreaterThanOrEqual(from + 30)
  return page.evaluate(() => {
    const { frames } = window as unknown as { frames: Frames }
    frames.done = true
    return frames
  })
}

for (const [code, width, height] of [['en', 1280, 800], ['en', 1024, 768], ['en', 1920, 1080], ['de', 1000, 800]] as const) {
  const where = code === 'en' ? `${width}x${height}` : `${width}x${height} on the German site`

  test.describe(`a first visit at ${where}: the filters are hidden and shown`, () => {
    test.use({ viewport: { width, height } })
    test.skip(({ isMobile }) => isMobile, 'a wide window, in the desktop project')

    test('the list never moves up or down, nothing slides, and the list ends where it began', async ({ page }) => {
      await page.goto(code === 'en' ? './' : `./?lang=${code}`)
      await expect(tiles(page)).toHaveCount(firstPage(page))
      await expect(page.locator('html')).toHaveAttribute('lang', code)
      await page.evaluate(() => document.fonts.ready)
      // At least the first screen of cards, drawn.
      await expect(tiles(page).nth(17)).toBeAttached()
      await page.evaluate(() => new Promise<void>(resolve =>
        requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve)))))
      const beside = width >= FILTERS_BESIDE
      const began = await listTop(page)
      await expect(filtersButton(page), 'the filters as the page opens').toHaveAttribute('aria-expanded', String(beside))

      await watchFrames(page)
      // The first press hides the filters that stand beside the list, or shows them in the list's place.
      await filtersButton(page).click()
      await expect(filtersButton(page)).toHaveAttribute('aria-expanded', String(!beside))
      if (beside) await expect(filtersFrame(page)).toBeHidden()
      else {
        // In the list's place the filters are all there is under the row.
        await expect(filtersFrame(page)).toBeVisible()
        await expect(page.locator('app-display'), 'the list is out of sight while the filters stand in its place').toBeHidden()
      }
      await filtersButton(page).click()
      await expect(filtersButton(page)).toHaveAttribute('aria-expanded', String(beside))
      await expect(page.locator('app-display')).toBeVisible()
      const frames = await watched(page)

      expect.soft(frames.lists.filter(y => y !== null && y !== began), 'frames in which the list started anywhere else, in px').toEqual([])
      expect.soft(frames.sliding, 'what slid on the filters or above the list').toEqual([])
      expect.soft(await listTop(page), 'the list once the filters are as the page opened them').toBe(began)
      expect.soft(began, 'the list, directly under the box that holds what stands above it').toBe(await underBox(page))
      expect.soft(began, 'the list, under the row with the count of cards').toBe(Math.round((await underRow(page) + UNDER_ROW) * 10) / 10)
      expect.soft(await firstRow(page), 'the first row of cards, under the top of the list\'s box').toBe(Math.round((began + aboveFirstRow(width)) * 10) / 10)
      // Beside the filters that is the line their box begins on.
      if (beside) expect.soft(await firstRow(page), 'the first row of cards, on the line the filters\' box begins on').toBe(await onPage(page, 'app-search aside.filters', 'top'))
    })
  })
}
