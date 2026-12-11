import { test, expect } from './fixtures'
import { faults, row, start, widen, widestNumbers } from './search-row'
import { STATS_IN_THE_ROW } from '../src/app/search/stats-in-the-row'

// The search row in a browser that draws its scrollbars as part of the window, which is what Chrome
// and Edge do on Windows and Linux. The other tests cannot see a scrollbar: Playwright starts
// Chromium with `--hide-scrollbars`, and this file starts it without, as card-page-scrollbar.spec.ts
// does.
//
// The site puts the counts into the row by the window's width, and the row is narrower than the
// window by the list's scrollbar. So the width the counts come into the row at has that much room
// to spare (src/app/search/stats-in-the-row.ts).
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } })

test.beforeEach(async ({ context, baseURL }) => {
  await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
})

test('beside a scrollbar the row holds the counts from the width they come into it at, with the widest numbers each can show', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a phone draws its scrollbars over the page')
  await page.setViewportSize({ width: STATS_IN_THE_ROW, height: 800 })
  await start(page)
  const asLoaded = await row(page)
  expect(asLoaded.window).toBe(STATS_IN_THE_ROW)
  expect(asLoaded.window - asLoaded.layout, 'this browser draws the list\'s scrollbar as part of the window').toBeGreaterThan(0)
  expect(asLoaded.inRow).toHaveLength(6)
  expect(faults(asLoaded), 'with the numbers of the whole list').toEqual([])

  const widest = await widestNumbers(page)
  expect(faults(await row(page)), `with ${widest.join(', ')}`).toEqual([])

  // A pixel narrower, the counts are inside the filters, and the row is the search field and the arrow.
  await widen(page, STATS_IN_THE_ROW - 1)
  const narrower = await row(page)
  expect([narrower.inRow.length, narrower.inPanel.length]).toEqual([0, 6])
  expect(faults(narrower)).toEqual([])
})
