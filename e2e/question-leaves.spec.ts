import { Page } from '@playwright/test'
import { RULES_PAGE } from '../src/app/store/rules-page'
import { test, expect, searchBox, tiles } from './fixtures'
import { QUESTION } from './count-lines'

// On a first visit the cookie question stands in the search form, and from 850px wide it stands in
// the room under the closed panel, with the row of links (to the daily puzzle, and before it to the
// rules question page while the site has one) under that room. The question leaves the form when the
// visitor answers it, and when they open "Cookie settings" in the footer before answering (it then
// floats in the corner of the window). From that moment the room is the 300px every other visitor
// has, with the links in its foot.
//
// The list has to be at its place in one step. For one build it was not: the least height of the row
// of chips, which slides when the panel opens and closes, went from nothing to 300px and slid too, so
// the cards jumped up to the panel and came down again over 225ms (at 1280x800, before the links were
// there, the first card stood at 552px, then at 320, 335, 369, and thirteen frames later at 616).
//
// These tests read where the list starts in every frame from the click until it rests. The room has
// 200px for the question: one that tall, with the links under it, takes exactly what the room and
// the links in its foot take after the answer. The question is one line and two buttons, one row of
// 56px on a wide window in English and in German, and the form keeps the room as tall as it is for
// every other visitor. So the first card does not move at all when the question leaves, by either
// button and by the footer's link, with and without the row of chips. (While the question had a
// paragraph about the count it was 254px tall, the list of a first visit started 54px lower and
// went up by that at the answer.) A question taller than the 200px would still push the list down;
// the tests hold the step to exactly what the question is taller, which for one row is nothing,
// with nothing sliding. The tests on the German site hold the same for a translator's words.
// On a phone (390x844), where the question and the links, one under the other, stand between the
// panel and the list, the first card goes up in one step, to 48px under the panel for each link of
// the row (96px with both). The first card starts 20px under the list's top.
//
// While the question is still in the form the room slides with the panel, as it does for every other
// visitor: the last wide tests open and close the filters with the question unanswered and read, in
// every frame, where the list starts and where the panel ends. For one build the closing did not
// slide: the room of the closed panel was there in the first frame, so the list stepped down by 59px
// (at 1280x800: from 1080.8 to 1139.8px) and then went up with the panel. The list may never go
// against the panel, and with a question of one row the room is in step with the panel all the way.

const WIDE = [[1280, 800], [1024, 768], [1920, 1080]]
/** A question this tall, with the links under it, takes exactly what the room takes once it has left. */
const FITS = 200
/** How far the list goes up when a question that tall leaves: by what it is taller than the room has for it. */
const taller = (tall: number) => Math.max(0, Math.round((tall - FITS) * 10) / 10)
/** The most a question of one row is tall. */
const ONE_ROW = 72
const PHONE = [390, 844]
/** The links of the row under the form: the puzzle's, and before it the rules question page's while the site has that page. */
const LINKS = RULES_PAGE ? 2 : 1
/** What the panel keeps under it from 850px wide when it is closed: `--room-below`. */
const ROOM = 300
const SIX_CHIPS = 'cheap forest birds with a bowl nest worth at least 5 points under 50cm that don\'t eat fish'

const banner = (page: Page) => page.getByRole('region', { name: QUESTION })
/** The question in the search form, found by its place and not by its words, which are a translator's to change. */
const question = (page: Page) => page.locator('app-search app-consent mat-card')
/** How tall it is. */
const tallness = (page: Page) => question(page).evaluate(card => Math.round(card.getBoundingClientRect().height * 10) / 10)
const chips = (page: Page) => page.locator('app-understood .understood-chip')

interface Seen {
  /** Where the list started when the watching began, in px from the top of the page. */
  before: number
  /** Where it started in each frame from the click on. */
  after: number[]
  /** What the browser was animating in those frames on the row of chips and on the box that holds the row and the question. */
  sliding: string[]
  clicked: boolean
  done: boolean
}
const seenBy = (page: Page) => page.evaluate(() => (window as unknown as { seen: Seen }).seen)

/** The page as a first-time visitor has it, with `typed` in the search box. */
async function firstVisit(page: Page, typed: string) {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
  await expect(banner(page)).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  await shows(page, typed)
}

/** The list has followed what is in the search box. The six-chip sentence finds no card. */
async function shows(page: Page, typed: string) {
  if (typed) {
    await searchBox(page).fill(typed)
    await expect(chips(page)).toHaveCount(6)
    await expect(tiles(page)).toHaveCount(0)
  } else {
    // At least the first screen of cards: a reload at the end of the page comes back with more.
    await expect(tiles(page).nth(17)).toBeAttached()
  }
  await page.evaluate(() => new Promise<void>(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve)))))
}

/** Where the list starts, in px from the top of the page. */
const listTop = (page: Page) => page.locator('app-display')
  .evaluate(list => Math.round((list.getBoundingClientRect().top + scrollY) * 10) / 10)

/** Where the search panel ends, on the same scale. */
const underPanel = (page: Page) => page.locator('mat-expansion-panel')
  .evaluate(panel => Math.round((panel.getBoundingClientRect().bottom + scrollY) * 10) / 10)

/** Where the row of links ends (to the daily puzzle, and before it to the rules question page while the site has one), on the same scale. */
const underLinks = (page: Page) => page.locator('.list-links')
  .evaluate(links => Math.round((links.getBoundingClientRect().bottom + scrollY) * 10) / 10)

/** Reads where the list starts once a frame, from the next click on. */
const watch = (page: Page) => page.evaluate(() => {
  const top = () => Math.round((document.querySelector('app-display').getBoundingClientRect().top + scrollY) * 10) / 10
  const seen: Seen = { before: top(), after: [], sliding: [], clicked: false, done: false }
  ;(window as unknown as { seen: Seen }).seen = seen
  document.addEventListener('click', () => { seen.clicked = true }, { capture: true, once: true })
  const frame = () => {
    if (seen.done) return
    if (seen.clicked) {
      seen.after.push(top())
      for (const room of document.querySelectorAll('app-understood, app-search .below-panel')) {
        for (const moving of room.getAnimations())
          seen.sliding.push((moving as CSSTransition).transitionProperty || (moving as CSSAnimation).animationName || 'an animation')
      }
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
})

/** Waits until the list has stood in one place for thirty frames, and hands back every frame since the click. */
async function rested(page: Page): Promise<Seen> {
  await expect.poll(async () => {
    const { after } = await seenBy(page)
    return after.length >= 40 && after.slice(-30).every(y => y === after[after.length - 1])
  }, 'the list comes to rest').toBe(true)
  return page.evaluate(() => {
    const { seen } = window as unknown as { seen: Seen }
    seen.done = true
    return seen
  })
}

/** The frames in which the list was neither where it stood at the click nor where it came to rest. */
const between = (seen: Seen) => seen.after.filter(y => y !== seen.before && y !== seen.after[seen.after.length - 1])

/** The footer's link, pressed the moment the end of the page comes on screen, as consent-placement.spec.ts does. */
const cookieSettings = (page: Page) => page.getByRole('button', { name: 'Cookie settings' }).evaluate((link: HTMLElement) => {
  window.scrollTo(0, document.documentElement.scrollHeight)
  link.click()
})

/** A visitor who has answered, with the same search, after a reload: where the list starts for them. */
async function answeredVisitor(page: Page, typed: string) {
  await page.reload()
  await expect(banner(page)).toHaveCount(0)
  await shows(page, typed)
  return listTop(page)
}

for (const [width, height] of WIDE) {
  test.describe(`a first visit at ${width}x${height}: the question leaves the search form`, () => {
    test.use({ viewport: { width, height } })
    test.skip(({ isMobile }) => isMobile, 'a wide window, in the desktop project')

    for (const typed of ['', SIX_CHIPS]) {
      const search = typed ? 'six chips under the panel' : 'nothing typed'

      for (const answer of ['Accept', 'Decline']) {
        test(`${answer}, ${search}: the list is at its place in one step, which for a question of one row is where it was`, async ({ page }) => {
          await firstVisit(page, typed)
          const tall = await tallness(page)
          expect(tall, 'the question is one row, which the room has more than enough for').toBeLessThanOrEqual(ONE_ROW)
          await watch(page)
          await banner(page).getByRole('button', { name: answer }).click()
          await expect(banner(page)).toHaveCount(0)
          const seen = await rested(page)
          const rest = seen.after[seen.after.length - 1]

          expect(between(seen), `where the list started on the way from ${seen.before} to ${rest}px`).toEqual([])
          expect(Math.round((seen.before - rest) * 10) / 10, 'how far up the list went, which is what the question was taller than its room')
            .toBe(taller(tall))
          expect(seen.sliding, 'what slid on the row of chips or on its box').toEqual([])

          // At rest it is where the panel's room puts it, as on the site without this row, and where a
          // visitor who has answered finds it.
          expect(rest, 'the list, under the closed panel and its room').toBe(await underPanel(page) + ROOM)
          expect(await answeredVisitor(page, typed), 'the list of a visitor who has answered').toBe(rest)
        })
      }

      test(`"Cookie settings" before an answer, ${search}: the same, and the answer then moves nothing`, async ({ page }) => {
        await firstVisit(page, typed)
        const tall = await tallness(page)
        await watch(page)
        await cookieSettings(page)
        await expect(page.locator('app-consent.floating')).toBeVisible()
        await expect(page.locator('app-search app-consent')).toHaveCount(0)
        const seen = await rested(page)
        const rest = seen.after[seen.after.length - 1]

        expect(between(seen), `where the list started on the way from ${seen.before} to ${rest}px`).toEqual([])
        expect(Math.round((seen.before - rest) * 10) / 10, 'how far up the list went, which is what the question was taller than its room')
          .toBe(taller(tall))
        expect(seen.sliding, 'what slid on the row of chips or on its box').toEqual([])
        expect(rest, 'the list, under the closed panel and its room').toBe(await underPanel(page) + ROOM)

        // The question floats now, and answering it is no business of the form's.
        await watch(page)
        await banner(page).getByRole('button', { name: 'Decline' }).click()
        await expect(banner(page)).toHaveCount(0)
        const answered = await rested(page)
        expect(answered.after.filter(y => y !== rest), 'frames in which the list was anywhere else').toEqual([])
        expect(answered.sliding, 'what slid on the row of chips or on its box').toEqual([])
        expect(await answeredVisitor(page, typed), 'the list of a visitor who has answered').toBe(rest)
      })
    }
  })
}

test.describe('a first visit on the German site at 1280x800, where the question is a translator\'s: it leaves the search form', () => {
  test.use({ viewport: { width: 1280, height: 800 } })
  test.skip(({ isMobile }) => isMobile, 'a wide window, in the desktop project')

  /** A first visit to the German site, once the question is the German one. Hands back how tall it is. */
  async function germanFirstVisit(page: Page) {
    await page.goto('./?lang=de')
    await expect(tiles(page)).toHaveCount(18)
    await page.evaluate(() => document.fonts.ready)
    // The German words have arrived when the page says that it is German.
    await expect(page.locator('html')).toHaveAttribute('lang', 'de')
    await expect(question(page).locator('#consent-heading')).not.toHaveText(QUESTION)
    await shows(page, '')
    return tallness(page)
  }

  /** One step, by exactly what the question was taller than the room has for it, and nothing sliding. */
  function expectOneStepUp(seen: Seen, tall: number, under: number) {
    const rest = seen.after[seen.after.length - 1]
    expect(between(seen), `where the list started on the way from ${seen.before} to ${rest}px`).toEqual([])
    expect(seen.sliding, 'what slid on the row of chips or on its box').toEqual([])
    expect(rest, 'the list, under the closed panel and its room').toBe(under + ROOM)
    expect(Math.round((seen.before - rest) * 10) / 10, 'how far up the list went, which is what the question was taller than its room').toBe(taller(tall))
  }

  test('the answer: the list is at its place in one step, up by what the question was taller than its room', async ({ page }) => {
    const tall = await germanFirstVisit(page)
    await watch(page)
    await question(page).getByRole('button').last().click()
    await expect(page.locator('app-consent')).toHaveCount(0)
    expectOneStepUp(await rested(page), tall, await underPanel(page))
  })

  test('"Cookie settings" before an answer: the same', async ({ page }) => {
    const tall = await germanFirstVisit(page)
    await watch(page)
    await page.locator('footer .cookie-settings').evaluate((link: HTMLElement) => {
      window.scrollTo(0, document.documentElement.scrollHeight)
      link.click()
    })
    await expect(page.locator('app-consent.floating')).toBeVisible()
    await expect(page.locator('app-search app-consent')).toHaveCount(0)
    expectOneStepUp(await rested(page), tall, await underPanel(page))
  })
})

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

/** How tall a question of one row is, which is what the form keeps room for under the open panel (search.component.scss). */
const ROW_OF_QUESTION = 56
/** How far the room under the panel may be from where the panel's own progress puts it, in px. */
const IN_STEP = 2

/**
 * The list goes with the panel and never against it, and the room under the panel stays between
 * what it was and what it comes to. With a question of one row the room is in step with the panel
 * in every frame. A question whose buttons stand under its line is taller than the form keeps room
 * for, and the room is smaller by that in the first frame of the closing, which is with the panel.
 */
function expectGoesWithThePanel(slide: Slide, tall: number, what: 'opens' | 'closes') {
  const round = (n: number) => Math.round(n * 10) / 10
  const down = what === 'opens' ? 1 : -1
  const against = slide.lists.map((y, i) => i ? round(y - slide.lists[i - 1]) : 0).filter(step => step * down < -0.5)
  expect.soft(against, `the steps of the list ${what === 'opens' ? 'up' : 'down'} while the panel ${what}, in px`).toEqual([])

  const rooms = slide.lists.map((y, i) => round(y - slide.panels[i]))
  const [from, to] = [rooms[0], rooms[rooms.length - 1]]
  const over = Math.max(0, round(tall - ROW_OF_QUESTION))
  const least = Math.min(from, to) - (what === 'closes' ? over : 0)
  expect.soft(rooms.filter(room => room < least - 0.5 || room > Math.max(from, to) + 0.5),
    `the room under the panel outside ${least} to ${Math.max(from, to)}px while the panel ${what}`).toEqual([])

  if (over) return
  const [start, end] = [slide.panels[0], slide.panels[slide.panels.length - 1]]
  const off = rooms.map((room, i) => round(room - (from + (to - from) * (slide.panels[i] - start) / (end - start))))
  expect.soft(off.filter(px => Math.abs(px) > IN_STEP), `how far the room was from the panel's own way while the panel ${what}, in px`).toEqual([])
}

for (const [code, width, height] of [['en', 1280, 800], ['en', 1024, 768], ['en', 1920, 1080], ['de', 1000, 800]] as const) {
  const where = code === 'en' ? `${width}x${height}` : `${width}x${height} on the German site, where the question's buttons can stand under its line`

  test.describe(`a first visit at ${where}: the filters open and close with the question still in the form`, () => {
    test.use({ viewport: { width, height } })
    test.skip(({ isMobile }) => isMobile, 'a wide window, in the desktop project')

    test('the list goes with the panel both ways, never against it, and ends where it began', async ({ page }) => {
      await page.goto(code === 'en' ? './' : `./?lang=${code}`)
      await expect(tiles(page)).toHaveCount(18)
      await expect(page.locator('html')).toHaveAttribute('lang', code)
      await expect(question(page)).toBeVisible()
      await page.evaluate(() => document.fonts.ready)
      await shows(page, '')
      const tall = await tallness(page)
      const began = await listTop(page)
      const arrow = page.locator('mat-expansion-panel-header .mat-expansion-indicator')

      await watchPanel(page)
      await arrow.click()
      const opening = await slid(page)
      await expect(question(page), 'the question is still in the form, under the open panel').toBeVisible()
      expectGoesWithThePanel(opening, tall, 'opens')
      expect.soft(opening.lists[0], 'the list when the panel began to open').toBe(began)

      await watchPanel(page)
      await arrow.click()
      const closing = await slid(page)
      expectGoesWithThePanel(closing, tall, 'closes')
      expect.soft(closing.lists[closing.lists.length - 1], 'the list once the panel is closed again').toBe(began)
      expect.soft(began, 'the list, under the closed panel and its room').toBe(await underPanel(page) + ROOM + taller(tall))
    })
  })
}

test.describe('a first visit on a phone: the question leaves the search form', () => {
  test.use({ viewport: { width: PHONE[0], height: PHONE[1] } })
  test.skip(({ isMobile }) => !isMobile, 'a phone')

  // The question stands between the panel and the links there, in the flow, so the links and the
  // list go up by the room the question took: in one step, as they always did.
  test('Decline, nothing typed: the list goes up to the panel and the links under it in one step', async ({ page }) => {
    await firstVisit(page, '')
    const question = await banner(page).boundingBox()
    await watch(page)
    await banner(page).getByRole('button', { name: 'Decline' }).click()
    await expect(banner(page)).toHaveCount(0)
    const seen = await rested(page)
    const rest = seen.after[seen.after.length - 1]

    expect(seen.before, 'the list started under the question').toBeGreaterThanOrEqual(question.y + question.height)
    expect(between(seen), `where the list started on the way from ${seen.before} to ${rest}px`).toEqual([])
    expect(seen.sliding, 'what slid on the row of chips or on its box').toEqual([])
    expect(rest, 'the list, directly under the links').toBe(await underLinks(page))
    expect(rest, 'and the links one under the other, each 12px under what is above it and 36px tall').toBe(await underPanel(page) + 48 * LINKS)
    expect(await answeredVisitor(page, ''), 'the list of a visitor who has answered').toBe(rest)
  })
})
