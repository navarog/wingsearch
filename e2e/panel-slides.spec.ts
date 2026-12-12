import { Page } from '@playwright/test'
import { test, expect, tiles } from './fixtures'

// From 850px wide the search panel keeps a room under itself: 300px while it is closed, with the
// row of links in its foot, and 100px while it is open. The room slides with the panel when the
// filters are opened and closed, and the list under it goes with the panel.
//
// These tests open and close the filters on a first visit and read, in every frame, where the list
// starts and where the panel ends. The list may never go against the panel, the room under the
// panel stays between what it was and what it comes to, and the list ends where it began.
//
// The site once asked a question in that room on a first visit, and for one build of that time the
// closing did not slide: the room of the closed panel was there in the first frame, so the list
// stepped down by 59px (at 1280x800) and then went up with the panel.

/** What the panel keeps under it from 850px wide when it is closed: `--room-below`. */
const ROOM = 300

/** Where the list starts, in px from the top of the page. */
const listTop = (page: Page) => page.locator('app-display')
  .evaluate(list => Math.round((list.getBoundingClientRect().top + scrollY) * 10) / 10)

/** Where the search panel ends, on the same scale. */
const underPanel = (page: Page) => page.locator('mat-expansion-panel')
  .evaluate(panel => Math.round((panel.getBoundingClientRect().bottom + scrollY) * 10) / 10)

interface Slide {
  /** Where the list started and where the panel ended, in each frame from the first look on. */
  lists: number[]
  panels: number[]
  done: boolean
}

/** Reads where the list starts and where the panel ends once a frame, from now on. */
const watchPanel = (page: Page) => page.evaluate(() => {
  const at = (selector: string, edge: 'top' | 'bottom') =>
    Math.round((document.querySelector(selector).getBoundingClientRect()[edge] + scrollY) * 10) / 10
  const slide: Slide = { lists: [], panels: [], done: false }
  ;(window as unknown as { slide: Slide }).slide = slide
  const frame = () => {
    if (slide.done) return
    slide.lists.push(at('app-display', 'top'))
    slide.panels.push(at('mat-expansion-panel', 'bottom'))
    requestAnimationFrame(frame)
  }
  frame()
})

/** Waits until the list has moved and has then stood in one place for thirty frames, and hands back every frame. */
async function slid(page: Page): Promise<Slide> {
  await expect.poll(() => page.evaluate(() => {
    const { lists } = (window as unknown as { slide: Slide }).slide
    const rest = lists[lists.length - 1]
    return rest !== lists[0] && lists.length >= 40 && lists.slice(-30).every(y => y === rest)
  }), 'the list goes with the panel and comes to rest').toBe(true)
  return page.evaluate(() => {
    const { slide } = window as unknown as { slide: Slide }
    slide.done = true
    return slide
  })
}

/** The list goes with the panel and never against it, and the room under the panel stays between what it was and what it comes to. */
function expectGoesWithThePanel(slide: Slide, what: 'opens' | 'closes') {
  const round = (n: number) => Math.round(n * 10) / 10
  const down = what === 'opens' ? 1 : -1
  const against = slide.lists.map((y, i) => i ? round(y - slide.lists[i - 1]) : 0).filter(step => step * down < -0.5)
  expect.soft(against, `the steps of the list ${what === 'opens' ? 'up' : 'down'} while the panel ${what}, in px`).toEqual([])

  const rooms = slide.lists.map((y, i) => round(y - slide.panels[i]))
  const [from, to] = [rooms[0], rooms[rooms.length - 1]]
  expect.soft(rooms.filter(room => room < Math.min(from, to) - 0.5 || room > Math.max(from, to) + 0.5),
    `the room under the panel outside ${Math.min(from, to)} to ${Math.max(from, to)}px while the panel ${what}`).toEqual([])
}

for (const [code, width, height] of [['en', 1280, 800], ['en', 1024, 768], ['en', 1920, 1080], ['de', 1000, 800]] as const) {
  const where = code === 'en' ? `${width}x${height}` : `${width}x${height} on the German site`

  test.describe(`a first visit at ${where}: the filters open and close`, () => {
    test.use({ viewport: { width, height } })
    test.skip(({ isMobile }) => isMobile, 'a wide window, in the desktop project')

    test('the list goes with the panel both ways, never against it, and ends where it began', async ({ page }) => {
      await page.goto(code === 'en' ? './' : `./?lang=${code}`)
      await expect(tiles(page)).toHaveCount(18)
      await expect(page.locator('html')).toHaveAttribute('lang', code)
      await page.evaluate(() => document.fonts.ready)
      // At least the first screen of cards, drawn.
      await expect(tiles(page).nth(17)).toBeAttached()
      await page.evaluate(() => new Promise<void>(resolve =>
        requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve)))))
      const began = await listTop(page)
      const arrow = page.locator('mat-expansion-panel-header .mat-expansion-indicator')

      await watchPanel(page)
      await arrow.click()
      const opening = await slid(page)
      expectGoesWithThePanel(opening, 'opens')
      expect.soft(opening.lists[0], 'the list when the panel began to open').toBe(began)

      await watchPanel(page)
      await arrow.click()
      const closing = await slid(page)
      expectGoesWithThePanel(closing, 'closes')
      expect.soft(closing.lists[closing.lists.length - 1], 'the list once the panel is closed again').toBe(began)
      expect.soft(began, 'the list, under the closed panel and its room').toBe(await underPanel(page) + ROOM)
    })
  })
}
