import { Page } from '@playwright/test'
import { RULES_PAGE } from '../src/app/store/rules-page'
import { test, expect, searchBox, tiles } from './fixtures'
import { COUNTS, QUESTION } from './count-lines'

// On a first visit the visit-counting question stands in the search form, and from 850px wide the room
// under the closed panel is then as tall as the question, with the row of links (to the daily
// puzzle, and before it to the rules question page while the site has one) under it. The question
// leaves the form when the visitor
// answers it, and when they open "Cookie settings" in the footer before answering (it then floats in
// the corner of the window). From that moment the room is the 300px every other visitor has, with the
// links in its foot.
//
// The list has to be at its place in one step. For one build it was not: the least height of the row
// of chips, which slides when the panel opens and closes, went from nothing to 300px and slid too, so
// the cards jumped up to the panel and came down again over 225ms (at 1280x800, before the links were
// there, the first card stood at 552px, then at 320, 335, 369, and thirteen frames later at 616).
//
// These tests read where the list starts in every frame from the click until it rests. A question
// 200px tall and the links under it take exactly what the room and the links in its foot take after
// the answer, and the English question was that tall until it said what is counted without cookies:
// the first card then did not move at all on a wide window (616px at 1280x800, 613.1 at 1024x768,
// 641.2 at 1920x1080, by either button and by the footer's link). With that line the question is
// taller, in English and in every translation, so the list of a first visit starts that much lower
// and goes up by it when the question leaves, with and without the row of chips. That step has to be
// one step, by exactly what the question was taller, with nothing sliding. A translator's words can
// make the question taller still, and the tests on the German site hold the same there.
// A build that counts nothing has no such line (count-lines.ts says which this build is): its English
// question is the 200px again, and the same tests then hold the list to not moving at all.
// On a phone (390x844), where the question and the links, one under the other, stand between the
// panel and the list, the first card goes up in one step (with both links from 421 to 200, while
// the question was 200px tall). The first card starts 20px under the list's top.

const WIDE = [[1280, 800], [1024, 768], [1920, 1080]]
/** A question this tall, with the links under it, takes exactly what the room takes once it has left. */
const FITS = 200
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
  /** What the browser was animating on the row of chips in those frames. */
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
      for (const moving of document.querySelector('app-understood').getAnimations())
        seen.sliding.push((moving as CSSTransition).transitionProperty || (moving as CSSAnimation).animationName || 'an animation')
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
        test(`${answer}, ${search}: the list goes up by what the question was taller than its room, in one step`, async ({ page }) => {
          await firstVisit(page, typed)
          const tall = await tallness(page)
          if (COUNTS.visits) expect(tall, 'the question with its line about the count is taller than the room leaves it').toBeGreaterThan(FITS)
          else expect(tall, 'the question without a line about a count is as tall as the room leaves it').toBe(FITS)
          await watch(page)
          await banner(page).getByRole('button', { name: answer }).click()
          await expect(banner(page)).toHaveCount(0)
          const seen = await rested(page)
          const rest = seen.after[seen.after.length - 1]

          expect(between(seen), `where the list started on the way from ${seen.before} to ${rest}px`).toEqual([])
          expect(Math.round((seen.before - rest) * 10) / 10, 'how far up the list went, which is what the question was taller')
            .toBe(Math.round((tall - FITS) * 10) / 10)
          expect(seen.sliding, 'what slid on the row of chips').toEqual([])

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
        expect(Math.round((seen.before - rest) * 10) / 10, 'how far up the list went, which is what the question was taller')
          .toBe(Math.round((tall - FITS) * 10) / 10)
        expect(seen.sliding, 'what slid on the row of chips').toEqual([])
        expect(rest, 'the list, under the closed panel and its room').toBe(await underPanel(page) + ROOM)

        // The question floats now, and answering it is no business of the form's.
        await watch(page)
        await banner(page).getByRole('button', { name: 'Decline' }).click()
        await expect(banner(page)).toHaveCount(0)
        const answered = await rested(page)
        expect(answered.after.filter(y => y !== rest), 'frames in which the list was anywhere else').toEqual([])
        expect(answered.sliding, 'what slid on the row of chips').toEqual([])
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
    // The German words have arrived when the heading is no longer the English one.
    await expect(question(page).locator('#consent-heading')).not.toHaveText(QUESTION)
    await expect.poll(() => tallness(page), 'the German question is taller than its room leaves it, which is what these tests are about')
      .toBeGreaterThan(FITS)
    await shows(page, '')
    return tallness(page)
  }

  /** One step, by exactly what the question was taller than the room leaves it, and nothing sliding. */
  function expectOneStepUp(seen: Seen, tall: number, under: number) {
    const rest = seen.after[seen.after.length - 1]
    expect(between(seen), `where the list started on the way from ${seen.before} to ${rest}px`).toEqual([])
    expect(seen.sliding, 'what slid on the row of chips').toEqual([])
    expect(rest, 'the list, under the closed panel and its room').toBe(under + ROOM)
    expect(Math.round((seen.before - rest) * 10) / 10, 'how far up the list went, which is what the question was taller').toBe(tall - FITS)
  }

  test('the answer: the list goes up by what the question was taller, in one step', async ({ page }) => {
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
    expect(seen.sliding, 'what slid on the row of chips').toEqual([])
    expect(rest, 'the list, directly under the links').toBe(await underLinks(page))
    expect(rest, 'and the links one under the other, each 12px under what is above it and 36px tall').toBe(await underPanel(page) + 48 * LINKS)
    expect(await answeredVisitor(page, ''), 'the list of a visitor who has answered').toBe(rest)
  })
})
