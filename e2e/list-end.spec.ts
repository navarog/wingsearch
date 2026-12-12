import { Page } from '@playwright/test'
import { FILTERS_BESIDE } from '../src/app/search/filters-beside'
import { test, expect, closeFilters, openFilters, searchBox, tiles } from './fixtures'
import { events, leave, visitor } from './analytics-stand-in'
import { tile } from './filter-controls'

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

// A list that begins anew takes cards anew. The library that tells of a scroll near the list's end
// takes a page of cards once for each height the list has had. A filter leaves eighteen cards
// again, a list as tall as it was when it took its first page, and nothing above the list is taller
// for a filter: the filters stand beside the list, or are closed again. Such a list took no more
// cards at any scroll, the page's end included, whatever was filtered after it. The walk is the
// ordinary one: scroll a little, type or press a filter, scroll on. The list's end is made anew for
// every result (display.component.html).
//
// On a phone the filters stand in the list's place while they are open, and showing them brings
// the page to the row with the count: a scroll with the list not drawn, after which the library no
// longer remembers the height. So the filters' part of the walk passed there before the list's end
// was made anew, and the typed search is what did not.
const heading = (page: Page) => page.getByRole('heading', { level: 1 })
/** How many cards the page's heading says the list holds. */
const said = async (page: Page) => Number(/^(\d+) cards?$/.exec((await heading(page).textContent()).trim())?.[1])

/** Up to the page's top and down to its end, as it is then, with a frame between the two. */
const downAgain = (page: Page) => page.evaluate(() => new Promise<void>(done => {
  window.scrollTo(0, 0)
  requestAnimationFrame(() => requestAnimationFrame(() => {
    window.scrollTo(0, document.documentElement.scrollHeight)
    done()
  }))
}))

/** Presses a button of the filters: beside the list where they stand there, and otherwise in the list's place, which they leave again. */
async function pressFilter(page: Page, name: string) {
  const beside = page.viewportSize().width >= FILTERS_BESIDE
  if (!beside) await openFilters(page)
  const before = await said(page)
  await page.locator('app-search aside.filters').getByRole('button', { name, exact: true }).click()
  await expect.poll(() => said(page), `the count of cards after "${name}"`).toBeLessThan(before)
  if (!beside) await closeFilters(page)
}

for (const { width, height } of [{ width: 1280, height: 800 }, { width: 1920, height: 1080 }, { width: 390, height: 844 }]) {
  test(`${width}x${height}: a search or a filter once the list has taken a page leaves a list that takes its next pages, to its last card`,
  async ({ page, context, baseURL, isMobile }) => {
    test.skip(isMobile !== (width < 600), 'a phone\'s widths in the phone project, the desktop\'s in the desktop project')
    test.slow()
    await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
    await page.setViewportSize({ width, height })
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(PAGE_OF_CARDS)

    // The list takes its second page: at a small scroll beside the filters, where eighteen cards
    // end in the window, and at the page's end on a phone.
    if (width >= FILTERS_BESIDE) await page.evaluate(() => window.scrollTo(0, 120))
    else await toTheEnd(page)
    await expect(tiles(page)).toHaveCount(2 * PAGE_OF_CARDS)

    // A letter typed into the search field, which stays at the window's top: eighteen cards again,
    // of some hundred, with nothing above the list that is taller for it. The list goes on.
    const all = await said(page)
    await searchBox(page).fill('a')
    await expect.poll(() => said(page), 'the count of cards with a letter typed').toBeLessThan(all)
    expect(await said(page), 'cards with the letter').toBeGreaterThan(5 * PAGE_OF_CARDS)
    for (const pages of [2, 3]) {
      await downAgain(page)
      await expect.poll(() => tiles(page).count(), `cards of the typed search after ${pages - 1} more scrolls to the page's end`)
        .toBeGreaterThanOrEqual(pages * PAGE_OF_CARDS)
    }
    await page.evaluate(() => window.scrollTo(0, 0))
    await searchBox(page).fill('')
    await expect.poll(() => said(page), 'the count of cards with the field emptied').toBe(all)

    // A filter: eighteen cards again, of a list that holds some hundred.
    await pressFilter(page, 'brown power')
    const brown = await said(page)
    expect(brown, 'cards with a brown power').toBeGreaterThan(5 * PAGE_OF_CARDS)

    // The list goes on: a page of cards at each arrival at the page's end.
    for (const pages of [2, 3, 4]) {
      await downAgain(page)
      await expect.poll(() => tiles(page).count(), `cards in the list after ${pages - 1} more scrolls to the page's end`)
        .toBeGreaterThanOrEqual(pages * PAGE_OF_CARDS)
    }

    // Two filters more, and the list is read to its last card.
    await page.evaluate(() => window.scrollTo(0, 0))
    await pressFilter(page, 'fish')
    await pressFilter(page, 'platform nest')
    const left = await said(page)
    expect(left, 'cards that are left').toBeGreaterThan(PAGE_OF_CARDS)
    expect(left, 'cards that are left').toBeLessThan(brown)
    await expect.poll(async () => {
      await downAgain(page)
      return tiles(page).count()
    }, { message: 'cards in the list once it is scrolled to its end', timeout: 30_000 }).toBe(left)
  })
}

// A result that begins anew while the page stands down the list. The search row stays at the
// window's top and the filters stay beside the list, so a visitor searches and filters from a
// screen or more down. A new result begins with one page of cards, which is shorter than where the
// page stood. Left there, the browser showed the end of the short page, the footer and no card, for
// a result of a few cards, and for a long one it ran the page down the new list by itself, a page
// of cards at each step, to where the page had stood. So the page is brought up to where the list
// begins when the search or a filter changes while it stands below that place (search.component.ts),
// and the result is seen from its first card.
//
// Something typed brings the page to the row with the count. A filter pressed beside the list brings
// it to where the list begins at the search row's foot and no further: from that place on the search
// row holds the filters, so the button that was pressed stays under the pointer, and the row with
// the count is just above the window. Brought to that row, the filters stood 50px lower than a
// moment before, and a second press at the same place was a press on the row above.
//
// On a phone the filters stand in the list's place, and showing them brings the page to the row
// with the count by itself: there the filter's half was so before, and the typed search is what was not.

/** The page stands `depth` px down a list that is long enough for it, and rests there. */
async function downTheList(page: Page, depth: number) {
  await expect.poll(() => toTheEnd(page), { message: `how far down the list's end is, wanted ${depth}px and a window more`, timeout: 30_000 })
    .toBeGreaterThanOrEqual(depth + page.viewportSize().height)
  await page.evaluate(depth => window.scrollTo(0, depth), depth)
  await goesOn(page, 300)
  expect(await page.evaluate(() => window.scrollY), 'where the page stands down the list').toBe(depth)
}

/**
 * What a visitor sees of the result: where the page stands, how many cards the list has drawn,
 * whether the result's first card and the count of cards are whole in the window, under the search
 * row, and how far above the search row's foot the count ends where it is not.
 */
const seen = (page: Page) => page.evaluate(() => {
  const foot = document.querySelector('app-search .fieldrow').getBoundingClientRect().bottom
  const whole = (part: Element | null) => {
    const box = part?.getBoundingClientRect()
    return !!box && box.height > 0 && box.top >= foot - 0.5 && box.bottom <= window.innerHeight + 0.5
  }
  const cards = document.querySelectorAll('.card-grid .card-tile')
  const heading = document.querySelector('app-search h1')
  return {
    at: window.scrollY, cards: cards.length, firstCard: whole(cards[0] ?? null), count: whole(heading),
    countAbove: Math.round(foot - heading.getBoundingClientRect().bottom),
  }
})

/** The most that the count may end above the search row's foot where the page was brought to the list's beginning: the row it stands in. */
const ROW_OF_THE_COUNT = 64

/**
 * The result is seen from its first card, and a second later the page stands where it stood, with
 * one page of cards more at the most. The count of cards is whole in the window with it, or, for a
 * filter pressed beside the list, in the row just above the window's list, behind the search row.
 */
async function expectFromItsFirstCard(page: Page, what: string, count: 'in the window' | 'just above' = 'in the window') {
  const told = (now: Awaited<ReturnType<typeof seen>>) => count === 'in the window'
    ? { firstCard: now.firstCard, count: now.count }
    : { firstCard: now.firstCard, count: now.count, justAbove: now.countAbove > 0 && now.countAbove <= ROW_OF_THE_COUNT }
  const wanted = count === 'in the window' ? { firstCard: true, count: true } : { firstCard: true, count: false, justAbove: true }
  await goesOn(page, 200)
  const first = await seen(page)
  expect(told(first), `${what}: what of the result is whole in the window, with the page at ${first.at}px and the count ending ${first.countAbove}px above the search row's foot`)
    .toEqual(wanted)
  await goesOn(page, 1000)
  const later = await seen(page)
  expect(later.at, `${what}: where the page stands a second later`).toBe(first.at)
  expect(told(later), `${what}: what is whole in the window a second later`).toEqual(wanted)
  expect(later.cards, `${what}: cards in the list a second later`).toBeLessThanOrEqual(2 * PAGE_OF_CARDS)
  return later
}

for (const { width, height, depth } of [{ width: 1280, height: 800, depth: 2400 }, { width: 390, height: 844, depth: 6000 }]) {
  /** The list as a visitor who has answered the cookie question finds it, in a window of this size. */
  const sized = async (page: Page, baseURL: string, isMobile: boolean) => {
    test.skip(isMobile !== (width < 600), 'a phone\'s width in the phone project, the desk\'s in the desktop project')
    await page.context().addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
    await page.setViewportSize({ width, height })
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(PAGE_OF_CARDS)
  }

  test(`${width}x${height}: a name typed from ${depth}px down the list shows its one card and the count, and the page stands still`, async ({ page, baseURL, isMobile }) => {
    await sized(page, baseURL, isMobile)
    await downTheList(page, depth)

    // Letter by letter, as a visitor types: the page goes to the row at the first, and the typing goes on.
    await searchBox(page).pressSequentially('osprey')

    await expect.poll(() => said(page), 'the count of cards for "osprey"').toBe(1)
    await expect(searchBox(page)).toBeFocused()
    await expect(searchBox(page)).toHaveValue('osprey')
    const result = await expectFromItsFirstCard(page, '"osprey" typed')
    expect(result.cards, 'cards in the list').toBe(1)
    expect(result.at, 'where the page stands, which is not where it stood').toBeLessThan(depth)
  })

  test(`${width}x${height}: a filter pressed from ${depth}px down the list shows the new list from its first card, and the page stands still`, async ({ page, baseURL, isMobile }) => {
    await sized(page, baseURL, isMobile)
    await downTheList(page, depth)
    const all = await said(page)

    // The tile of the brown powers, by the words its name begins with: once it is pressed its name says that it is on.
    const brown = tile(page, 'brown power')
    const beside = width >= FILTERS_BESIDE
    // Beside the list the filters scroll by themselves, and the power colours stand some way down
    // them: the tile is brought into the window first, as a visitor scrolls the filters to it, and
    // where it then stands is where it is pressed.
    if (beside) await brown.scrollIntoViewIfNeeded()
    const down = await page.evaluate(() => window.scrollY)
    const pressedAt = beside ? await brown.boundingBox() : null
    if (beside) {
      expect(down, 'the page stands where it stood: the filters scrolled, not the page').toBe(depth)
      await brown.click()
    } else {
      // On a phone the way to the filters from down the list is the button of the search row.
      await page.locator('app-search .fieldrow button.dockbtn').click()
      await brown.click()
      await page.locator('app-search aside.filters button.show-cards').click()
    }

    await expect.poll(() => said(page), 'the count of cards with a brown power').toBeLessThan(all)
    expect(await said(page), 'cards with a brown power').toBeGreaterThan(5 * PAGE_OF_CARDS)
    const result = await expectFromItsFirstCard(page, '"brown power" pressed', beside ? 'just above' : 'in the window')
    expect(result.cards, 'cards in the list').toBeGreaterThanOrEqual(PAGE_OF_CARDS)
    expect(result.at, 'where the page stands, which is not where it stood').toBeLessThan(depth)

    if (beside) {
      // The filters stand where they stood, so a second press at the same place is the same button's.
      const now = await brown.boundingBox()
      expect({ x: Math.round(now.x - pressedAt.x), y: Math.round(now.y - pressedAt.y) }, 'how far the pressed button moved under the pointer').toEqual({ x: 0, y: 0 })
      await page.mouse.click(pressedAt.x + pressedAt.width / 2, pressedAt.y + pressedAt.height / 2)
      await expect.poll(() => said(page), 'the count of cards after a second press at the same place, which takes the filter away again').toBe(all)
      await goesOn(page, 200)
      expect(await page.evaluate(() => window.scrollY), 'where the page stands after the second press').toBe(result.at)
    }
  })

  test(`${width}x${height}: a letter typed from ${depth}px down the list with the filters hidden shows the new list from its first card, and nothing moves for one typed at the page's top`, async ({ page, baseURL, isMobile }) => {
    await sized(page, baseURL, isMobile)
    await closeFilters(page)
    const all = await said(page)

    // At the page's top, and a little down it where the row with the count is still in the window: nothing moves.
    for (const at of [0, 30]) {
      await page.evaluate(at => window.scrollTo(0, at), at)
      await searchBox(page).fill('heron')
      await expect.poll(() => said(page), 'the count of cards for "heron"').toBeLessThan(PAGE_OF_CARDS)
      await goesOn(page, 200)
      expect(await page.evaluate(() => window.scrollY), `where the page stands after a search typed at ${at}px`).toBe(at)
      await searchBox(page).fill('')
      await expect.poll(() => said(page), 'the count of cards with the field emptied').toBe(all)
      await goesOn(page, 200)
      expect(await page.evaluate(() => window.scrollY), `where the page stands after the field was emptied at ${at}px`).toBe(at)
    }

    await downTheList(page, depth)
    await searchBox(page).pressSequentially('a')

    await expect.poll(() => said(page), 'the count of cards with a letter typed').toBeLessThan(all)
    expect(await said(page), 'cards with the letter').toBeGreaterThan(5 * PAGE_OF_CARDS)
    await expect(searchBox(page)).toBeFocused()
    const result = await expectFromItsFirstCard(page, 'a letter typed')
    expect(result.cards, 'cards in the list').toBeGreaterThanOrEqual(PAGE_OF_CARDS)
  })
}
