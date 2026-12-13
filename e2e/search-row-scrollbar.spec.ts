import { test, expect, openFilters } from './fixtures'
import { faults, row, start, widen, widestNumbers } from './search-row'
import { FILTERS_BESIDE } from '../src/app/search/filters-beside'

// The search row and the filters in a browser that draws its scrollbars as part of the window,
// which is what Chrome and Edge do on Windows and Linux. The other tests cannot see a scrollbar:
// Playwright starts Chromium with `--hide-scrollbars`, and this file starts it without, as
// card-page-scrollbar.spec.ts does.
//
// The site sets the filters beside the list by the window's width, and the page is narrower than
// the window by the list's scrollbar. Beside the list the filters scroll by themselves, so a
// scrollbar of their own takes some of the form's width as well: the six counts with the widest
// numbers each can show have to fit what is left, and the search row has no scrollbar of its own.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } })

test.beforeEach(async ({ context, baseURL }) => {
  await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
})

test('beside a scrollbar the head of the filters holds the counts with the widest numbers each can show, from the width the filters stand beside the list at, and the search row has no scrollbar', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a phone draws its scrollbars over the page')
  await page.setViewportSize({ width: FILTERS_BESIDE, height: 800 })
  await start(page)
  const asLoaded = await row(page)
  expect(asLoaded.window).toBe(FILTERS_BESIDE)
  expect(asLoaded.window - asLoaded.layout, 'this browser draws the list\'s scrollbar as part of the window').toBeGreaterThan(0)
  expect([asLoaded.open, asLoaded.beside], 'the filters stand beside the list').toEqual([true, true])
  expect(asLoaded.counts).toHaveLength(6)
  expect(faults(asLoaded), 'with the numbers of the whole list').toEqual([])

  const widest = await widestNumbers(page)
  expect(faults(await row(page)), `with ${widest.join(', ')}`).toEqual([])

  // A pixel narrower, the filters are closed and the row is the search field alone; opened, they
  // stand in the list's place, with the counts at their head.
  await widen(page, FILTERS_BESIDE - 1)
  const narrower = await row(page)
  expect([narrower.open, narrower.beside]).toEqual([false, false])
  expect(faults(narrower)).toEqual([])
  await openFilters(page)
  const opened = await row(page)
  expect([opened.open, opened.beside, opened.counts.length]).toEqual([true, false, 6])
  expect(faults(opened)).toEqual([])
})
