import { Page } from '@playwright/test'
import {
  TODAY, ZONE, at, awayAndBack, birdleDoor, cardsDoor, guess, guessBox, helpSheet, openDaily, rows, settled, wrongGuesses,
} from './daily'
import { expect, pickLanguage, test, tiles } from './fixtures'

// Birdle's sheet "How to play" opens by itself until a visitor has closed it once in that browser,
// and from then on only from its button (src/app/daily/daily-progress.ts, `seen`).
//
// Until December 2026 the page asked only whether the browser kept a game, and closing the sheet
// wrote nothing. So a visitor who closed the sheet and guessed no bird was shown it again at every
// switch from the cards to the puzzle, at every refresh and on every later day, until their first
// guess. The stories below each begin in a browser that holds nothing, with the page's clock held
// at the day the tests' helper fixes.
//
// The mark is part of the one entry the browser keeps for the puzzle, `wingsearch.daily`: no
// second key, in the browser's storage or in the tab's own, and the entry's `v` stays 1.

test.use(ZONE)

const STARTS = 'Start guessing'
/** The entry of a browser that has closed the sheet and guessed nothing. */
const SEEN_ONLY = { v: 1, days: {}, seen: true }

/** What the browser keeps: Birdle's entry as it is read, and the name of everything in the browser's storage and in the tab's own. */
const kept = (page: Page) => page.evaluate(() => ({
  entry: JSON.parse(localStorage.getItem('wingsearch.daily')),
  stored: Object.keys(localStorage).sort(),
  tab: Object.keys(sessionStorage).sort(),
}))
/** The browser keeps the one entry, as `entry`, and nothing else. */
const keeps = (page: Page, entry: unknown, message = 'what the browser keeps') =>
  expect.poll(() => kept(page), { message }).toEqual({ entry, stored: ['wingsearch.daily'], tab: [] })

/** A first visit: the sheet is there, opened by itself. */
async function firstVisit(page: Page) {
  await openDaily(page, at(), { keepHelp: true })
  await expect(helpSheet(page).getByRole('button', { name: STARTS })).toBeFocused()
}

/**
 * The page has opened without the sheet: the board is there, and with a mouse or a trackpad the
 * guess field has the keyboard. On a touch screen the page leaves the keyboard where it is, as it
 * does for anyone who has played, because the focus would bring up the on-screen keyboard.
 */
async function noSheet(page: Page, isMobile: boolean, message = 'the sheet "How to play"') {
  await settled(page)
  await expect(helpSheet(page), message).toBeHidden()
  if (isMobile) await expect(guessBox(page)).toBeVisible()
  else await expect(guessBox(page)).toBeFocused()
}

/** The three ways out of the sheet. */
const WAYS: Record<string, (page: Page) => Promise<void>> = {
  'its button': page => helpSheet(page).locator('.done').click(),
  // The sheet is the browser's dialog: what dims the page beside it is the dialog's own ground.
  'a click on the ground beside the sheet': page => page.mouse.click(4, 4),
  'the Escape key': page => page.keyboard.press('Escape'),
}

/**
 * Closes the sheet by one of its ways out, and waits until the page has heard of it: the browser
 * tells a page that a dialog has closed a moment after it has closed it.
 */
async function closes(page: Page, way = 'its button') {
  await WAYS[way](page)
  await expect(helpSheet(page)).toBeHidden()
  await settled(page)
}

test('a first visit is shown the sheet, with "Start guessing" under the keyboard, and nothing is kept while it stands open', async ({ page }) => {
  await firstVisit(page)
  await expect(helpSheet(page).getByRole('heading', { name: 'How to play Birdle', exact: true })).toBeVisible()
  await expect(helpSheet(page).locator('.done')).toHaveText(STARTS)
  // The mark is written when the sheet closes, not when it opens.
  await settled(page)
  expect(await kept(page)).toEqual({ entry: null, stored: [], tab: [] })
})

test('closed without a guess, the sheet does not open again: to the cards and back by the band, and by the browser\'s Back', async ({ page, isMobile }) => {
  await firstVisit(page)
  await closes(page)

  await awayAndBack(page)
  await noSheet(page, isMobile, 'the sheet, back from the cards by Birdle\'s door')

  await cardsDoor(page).click()
  await expect(tiles(page).first()).toBeVisible()
  await page.goBack()
  await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
  await noSheet(page, isMobile, 'the sheet, back from the cards by the browser\'s Back')
  await keeps(page, SEEN_ONLY)
})

test('a plain refresh after the sheet was closed without a guess shows no sheet', async ({ page, isMobile }) => {
  await firstVisit(page)
  await closes(page)
  await page.reload()
  await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
  await noSheet(page, isMobile)
  await keeps(page, SEEN_ONLY)
})

test('a refresh while a first visit\'s sheet still stands open, never closed, shows the sheet again', async ({ page }) => {
  await firstVisit(page)
  await page.reload()
  await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
  await expect(helpSheet(page).getByRole('button', { name: STARTS })).toBeFocused()
  expect(await kept(page)).toEqual({ entry: null, stored: [], tab: [] })
})

test('the next day\'s bird is met without the sheet', async ({ page, context, isMobile }) => {
  await firstVisit(page)
  await closes(page)
  // The same browser a day later.
  const later = await context.newPage()
  await openDaily(later, at(TODAY + 1), { keepHelp: true })
  await expect(later.locator('app-daily-page .number')).toHaveText(`No. ${TODAY + 1}`)
  await noSheet(later, isMobile)
  await keeps(later, SEEN_ONLY)
})

test('another language, chosen after the sheet was closed, does not bring it back', async ({ page, isMobile }) => {
  await firstVisit(page)
  await closes(page)
  await cardsDoor(page).click()
  await expect(tiles(page).first()).toBeVisible()
  await pickLanguage(page, 'Deutsch')
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  await birdleDoor(page).click()
  await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
  await noSheet(page, isMobile)
  await keeps(page, SEEN_ONLY)
})

test('a browser that has never been here is shown the sheet, whatever another browser has closed', async ({ page, browser, baseURL, viewport, isMobile, hasTouch, deviceScaleFactor }) => {
  await firstVisit(page)
  await closes(page)
  const other = await browser.newContext({ baseURL, viewport, isMobile, hasTouch, deviceScaleFactor, ...ZONE })
  try {
    // Nothing leaves the tests' own server from this browser either.
    await other.route(url => /^(https?|wss?):/.test(url.href) && !url.href.startsWith(new URL(baseURL).origin), route => route.abort('blockedbyclient'))
    const fresh = await other.newPage()
    await firstVisit(fresh)
    expect(await kept(fresh)).toEqual({ entry: null, stored: [], tab: [] })
  } finally {
    await other.close()
  }
})

test('the button "How to play" opens the sheet at any time, with "Close": before a guess, after one and after a game\'s end', async ({ page }) => {
  await firstVisit(page)
  await closes(page)
  const opensAndCloses = async (when: string) => {
    await page.locator('.open-help').click()
    await expect(helpSheet(page).locator('.done'), `the sheet's button, ${when}`).toHaveText('Close')
    await expect(helpSheet(page).locator('.done')).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(helpSheet(page)).toBeHidden()
  }
  await opensAndCloses('before a guess')
  await guess(page, wrongGuesses(1)[0])
  await opensAndCloses('after a guess')
  await page.locator('button.give-up').click()
  await page.locator('button.give-yes').click()
  await expect(page.locator('app-daily-reveal')).toBeVisible()
  await opensAndCloses('after the game\'s end')
  // And on a later visit, which shows no sheet by itself.
  await awayAndBack(page)
  await settled(page)
  await expect(helpSheet(page)).toBeHidden()
  await opensAndCloses('on a later visit')
})

for (const way of Object.keys(WAYS)) {
  test(`closed by ${way}, the sheet counts as seen: no sheet after the cards and back`, async ({ page, isMobile }) => {
    await firstVisit(page)
    await closes(page, way)
    await awayAndBack(page)
    await noSheet(page, isMobile)
    await keeps(page, SEEN_ONLY, `what the browser keeps once the sheet was closed by ${way}`)
  })
}

test('where the browser refuses storage the sheet shows and closes, the game is played and the page says that nothing can be kept', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() { throw new DOMException('The operation is insecure.', 'SecurityError') },
    })
  })
  await firstVisit(page)
  const notKept = 'This browser does not let the page keep anything, so your results and streak last only until the page is closed.'
  await expect(page.locator('.not-kept')).toHaveText(notKept)
  await closes(page)
  await guess(page, wrongGuesses(1)[0])
  await expect(rows(page)).toHaveCount(1)
  await expect(page.locator('.not-kept')).toHaveText(notKept)
  // What was seen and what was played are the page's own memory, and a page that is made again has
  // none: the next visit is a first visit. (The guard of fixtures.ts fails this test on an error of the page.)
  await awayAndBack(page)
  await expect(helpSheet(page).getByRole('button', { name: STARTS })).toBeFocused()
  await expect(rows(page)).toHaveCount(0)
})

test('a browser that keeps a game and no mark, as the site wrote the entry before, is not shown the sheet, and its entry is left as it is', async ({ page, isMobile }) => {
  await firstVisit(page)
  await closes(page)
  await guess(page, wrongGuesses(1)[0])
  // The entry as the site wrote it until December 2026: `v` and the days, and nothing else.
  const before = await page.evaluate(() => {
    const { days } = JSON.parse(localStorage.getItem('wingsearch.daily'))
    const entry = JSON.stringify({ v: 1, days })
    localStorage.setItem('wingsearch.daily', entry)
    return entry
  })
  expect(before).toMatch(new RegExp(`^\\{"v":1,"days":\\{"${TODAY}":\\{"g":\\[\\d+\\]\\}\\}\\}$`))
  await page.reload()
  await expect(rows(page)).toHaveCount(1)
  await noSheet(page, isMobile)
  // Opening the page writes nothing.
  expect(await page.evaluate(() => localStorage.getItem('wingsearch.daily'))).toBe(before)
})

test('an entry with the mark has v 1 and its days as they were, and "Clear my results" leaves no entry: the next visit is a first visit', async ({ page }) => {
  await firstVisit(page)
  await closes(page)
  await keeps(page, SEEN_ONLY)
  await guess(page, wrongGuesses(1)[0])
  const { entry } = await kept(page)
  expect(Object.keys(entry)).toEqual(['v', 'days', 'seen'])
  expect(entry.v).toBe(1)
  expect(entry.seen).toBe(true)
  expect(Object.keys(entry.days)).toEqual([String(TODAY)])
  expect(Object.keys(entry.days[TODAY])).toEqual(['g'])
  await keeps(page, entry)

  await page.locator('.open-stats').click()
  await page.locator('app-daily-stats .clear').click()
  await page.locator('app-daily-stats .clear-yes').click()
  await expect(page.locator('app-daily-stats .note')).toBeVisible()
  await expect.poll(() => kept(page), { message: 'what the browser keeps after "Clear my results"' }).toEqual({ entry: null, stored: [], tab: [] })
  await page.locator('app-daily-stats .done').click()
  // In this visit the sheet does not open: it opens by itself only when the page is made.
  await settled(page)
  await expect(helpSheet(page)).toBeHidden()
  expect(await kept(page)).toEqual({ entry: null, stored: [], tab: [] })
  // The next visit is a first visit again, as in a browser that has never been here.
  await awayAndBack(page)
  await expect(helpSheet(page).getByRole('button', { name: STARTS })).toBeFocused()
})
