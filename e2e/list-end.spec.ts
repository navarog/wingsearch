import { Page } from '@playwright/test'
import { test, expect, searchBox, tiles } from './fixtures'
import { events, leave, visitor } from './analytics-stand-in'

// The list's end. The list shows 18 cards and takes 18 more when a visitor comes near the page's
// end. One arrival at the end is one page of cards, whatever the window's height and the footer's:
// the page stays where it stood, the new cards are where the footer was, and the list takes no
// more until the visitor scrolls on.
//
// It did not rest in a window no taller than the footer. At the page's end nothing but the footer
// is in view there, and a browser holds a page still by the first thing in view when something
// above it changes its height: the new cards moved the footer down, the browser moved the page down
// with it, to its end again, and the list, which takes its next cards when it hears a scroll near
// its end, went on by itself until every card was in the page. What stands under the list is no
// longer what the browser keeps its place by (app.component.scss).
//
// No test here hangs on the height the footer has: each window is tried with the footer as it is
// and with the footer made 120px taller by a style of the test's own, which makes every window here
// but the desk's lower than the footer.

const WINDOWS = [
  { width: 390, height: 568 },
  { width: 390, height: 667 },
  { width: 390, height: 700 },
  { width: 390, height: 844 },
  { width: 1280, height: 800 },
  { width: 1280, height: 600 },
]
const PAGE_OF_CARDS = 18

/** The cookie question, by the button every form of it has. */
const question = (page: Page) => page.locator('app-consent').getByRole('button', { name: 'Decline' })

/** Makes the footer 120px taller than it is, by an added style. */
async function makeFooterTaller(page: Page) {
  const grew = await page.evaluate(() => {
    const footer = document.querySelector('footer')
    const before = footer.getBoundingClientRect().height
    const style = document.createElement('style')
    style.textContent = 'footer { border-bottom: 120px solid transparent; }'
    document.head.append(style)
    return footer.getBoundingClientRect().height - before
  })
  expect(grew, 'what the added style made the footer taller by').toBeCloseTo(120, 1)
}

/** One scroll to the page's end, as it is then. Answers where the page stands after it. */
const toTheEnd = (page: Page) => page.evaluate(() => {
  window.scrollTo(0, document.documentElement.scrollHeight)
  return window.scrollY
})

/**
 * Lets the page go on for `ms`, by the page's own clock, and for at least ten frames for each second
 * of it. A list that goes on by itself takes a page of cards every few frames, so the wait is not
 * over until the page has drawn that many, however slow the machine is: a page that stood still for
 * the time has not shown that it rests.
 */
const goesOn = (page: Page, ms: number) => page.evaluate(ms => new Promise<void>(done => {
  const start = performance.now()
  let frames = 0
  const frame = () => {
    frames++
    if (performance.now() - start >= ms && frames >= ms / 100) done()
    else requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}), ms)

/** Where the page stands and which of the list's cards are in the window, counted from 1. */
const stands = (page: Page) => page.evaluate(() => {
  const inWindow = Array.from(document.querySelectorAll('.card-grid .card-tile'), tile => tile.getBoundingClientRect())
    .map((box, nth) => box.bottom > 0 && box.top < window.innerHeight ? nth + 1 : 0).filter(nth => nth)
  return { at: window.scrollY, end: document.documentElement.scrollHeight - window.innerHeight, inWindow }
})

for (const { width, height } of WINDOWS) {
  for (const footer of ['as it is', '120px taller']) {
    for (const visit of ['unanswered', 'declined', 'accepted']) {
      test(`${width}x${height}, the footer ${footer}, the cookie question ${visit}: `
        + 'one scroll to the page\'s end brings one page of cards, and the list rests until the next',
      async ({ page, context, baseURL, isMobile }) => {
        test.skip(isMobile !== (width < 600), 'a phone\'s widths in the phone project, the desktop\'s in the desktop project')
        if (visit !== 'unanswered')
          await context.addCookies([{ name: 'consent', value: visit === 'accepted' ? 'granted' : 'denied', url: baseURL }])
        await page.setViewportSize({ width, height })
        await page.goto('./')
        await expect(tiles(page)).toHaveCount(PAGE_OF_CARDS)
        await expect(question(page)).toHaveCount(visit === 'unanswered' ? 1 : 0)
        if (footer !== 'as it is') await makeFooterTaller(page)

        // The first arrival at the end: 18 more cards, and no more in the three seconds after them.
        const end = await toTheEnd(page)
        await expect(tiles(page)).toHaveCount(2 * PAGE_OF_CARDS)
        await goesOn(page, 3000)
        expect(await tiles(page).count(), 'cards in the list three seconds after the first scroll to the end').toBe(2 * PAGE_OF_CARDS)

        // The page stands where it stood when the cards came, and is no longer at its end. Some of
        // the new cards are in the window, where the footer was: the visitor goes on from there.
        const rested = await stands(page)
        expect(Math.abs(rested.at - end), 'how far the page moved by itself when the cards came').toBeLessThan(1)
        expect(rested.end - rested.at, 'the room to scroll on that the new cards made').toBeGreaterThan(height / 2)
        expect(rested.inWindow.filter(nth => nth > PAGE_OF_CARDS).length, `new cards among those in the window (${rested.inWindow})`)
          .toBeGreaterThan(0)

        // The visitor scrolls on to the end: the next 18, and again no more.
        const next = await toTheEnd(page)
        expect(next, 'the second scroll went further down').toBeGreaterThan(end + height / 2)
        await expect(tiles(page)).toHaveCount(3 * PAGE_OF_CARDS)
        await goesOn(page, 1000)
        expect(await tiles(page).count(), 'cards in the list a second after the second scroll to the end').toBe(3 * PAGE_OF_CARDS)
        expect(Math.abs((await stands(page)).at - next), 'how far the page moved by itself when the next cards came').toBeLessThan(1)
      })
    }
  }
}

// A list that shows every card it has takes nothing, so it does not listen for a scroll: a scroll
// over it used to be told to Analytics as "Scroll cards", once after every search, with nothing
// taken. The visitor here accepted, and the analytics hosts are answered by the tests' stand-in.
for (const { finds, text, cards } of [
  { finds: 'one card', text: 'Belted Kingfisher', cards: 1 },
  { finds: 'no card', text: 'qqqqxxzz', cards: 0 },
]) {
  test(`a search that finds ${finds}: a scroll takes nothing and tells Analytics nothing`, async ({ browser, baseURL }) => {
    const told = await visitor(browser, baseURL, 'granted')
    const { page } = told
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(PAGE_OF_CARDS)
    await expect.poll(() => events(told)).toEqual(['page_view'])

    await searchBox(page).fill(text)
    await expect(tiles(page)).toHaveCount(cards)
    // Nothing stands in for the cards either: no note that says the closest names are shown.
    await expect(page.locator('.card-grid .suggestion-note')).toHaveCount(0)
    expect((await stands(page)).end, 'how far the page with that list scrolls').toBeGreaterThan(100)

    // Down to the end, up again and down once more, with the page left to go on after each.
    for (const to of ['end', 'top', 'end'] as const) {
      const before = (await stands(page)).at
      if (to === 'end') await toTheEnd(page)
      else await page.evaluate(() => window.scrollTo(0, 0))
      expect(Math.abs((await stands(page)).at - before), `how far the scroll to the ${to} moved the page`).toBeGreaterThan(100)
      await goesOn(page, 500)
    }
    expect(await tiles(page).count(), 'cards in the list after the scrolls').toBe(cards)
    expect(events(told), 'what Analytics was told').toEqual(['page_view'])

    // The stand-in speaks: with the whole list back the same scroll takes the next cards, and that is told.
    await page.evaluate(() => window.scrollTo(0, 0))
    await searchBox(page).fill('')
    await expect(tiles(page)).toHaveCount(PAGE_OF_CARDS)
    await toTheEnd(page)
    await expect(tiles(page)).toHaveCount(2 * PAGE_OF_CARDS)
    await expect.poll(() => events(told)).toEqual(['page_view', 'Scroll cards'])
    await leave(told)
  })
}
