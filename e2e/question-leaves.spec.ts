import { Page } from '@playwright/test'
import { test, expect, searchBox, tiles, filtersButton, filtersFrame } from './fixtures'
import { QUESTION } from './count-lines'
import { FILTERS_BESIDE } from '../src/app/search/filters-beside'

// On a first visit the cookie question stands in the search form: above the list, under the row of
// chips, across the list's width, at every width of window. The question leaves the form when the
// visitor answers it, and when they open "Cookie settings" in the footer before answering (it then
// floats in the corner of the window). It stands in the flow, so the list goes up by the room the
// question took.
//
// The list has to be at its place in one step. For one build of the form the site had before, it
// was not: a least height that slid with the filter panel went from nothing to 300px and slid too,
// so the cards jumped up and came down again over 225ms.
//
// These tests read where the list starts in every frame from the click until it rests: it may be
// where it stood or where it comes to rest and nowhere between, nothing above the list may be
// animating, and at rest the list is where a visitor who has answered finds it. They hold it by
// either button and by the footer's link, with and without the row of chips, at three sizes of a
// window on a desk, on the German site, whose question is a translator's, and on a phone.
//
// (Until the filters had a frame of their own the question stood in a room that the filter panel
// kept free under itself from 850px, which was as tall with the question as without: there the list
// did not move at all when a question of one row left, and the room slid with the panel while the
// question was in it. The room went with the panel.)
//
// While the question is still in the form the filters are shown and hidden beside the list, or in
// its place in a narrower window, where the list and the question are out of sight meanwhile. The
// last wide tests do both with the question unanswered and read, in every frame, where the list
// starts: it never moves up or down, nothing slides, and the question is as it was.

const WIDE = [[1280, 800], [1024, 768], [1920, 1080]]
/** The most a question of one row is tall. */
const ONE_ROW = 72
/** What the question keeps free above and below itself, together, in px: 5px and 16px (app.component.scss). */
const AROUND = 21
/** How far under the row with the count of cards the list starts when nothing stands above it, in px. */
const UNDER_ROW = 14
/** How far under the box that holds the chips and the question the list starts, in px. */
const UNDER_BOX = 2
const PHONE = [390, 844]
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

/**
 * Where the question stands in the page, whatever the page is scrolled to: below the width at which
 * the filters stand beside the list, showing them brings the page to the row with the count of cards.
 */
const questionInPage = (page: Page) => question(page).evaluate(card => {
  const box = card.getBoundingClientRect()
  return { x: box.x, y: Math.round((box.y + scrollY) * 10) / 10, width: box.width, height: box.height }
})

/** Where the row with the count of cards ends, under which the chips, the question and the list stand, on the same scale. */
const underRow = (page: Page) => page.locator('app-search .found')
  .evaluate(row => Math.round((row.getBoundingClientRect().bottom + scrollY) * 10) / 10)

/** Where the box ends that holds what stands above the list (the chips and the question), on the same scale. */
const underBox = (page: Page) => page.locator('app-search .below-panel')
  .evaluate(box => Math.round((box.getBoundingClientRect().bottom + scrollY) * 10) / 10)

/**
 * The list at rest stands directly under what is above it: under the chips where there are any, and
 * otherwise under the row with the count of cards, at the one place the layout gives it.
 */
async function expectAtItsPlace(page: Page, rest: number, typed: string) {
  expect(rest, 'the list, under the box that holds what stands above it').toBe(Math.round((await underBox(page) + UNDER_BOX) * 10) / 10)
  if (!typed) expect(rest, 'the list, under the row with the count of cards').toBe(Math.round((await underRow(page) + UNDER_ROW) * 10) / 10)
  else expect(rest, 'the list, under the chips').toBeGreaterThan(await underRow(page) + UNDER_ROW)
}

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
      for (const room of document.querySelectorAll('app-understood, app-search .below-panel, app-search .results, app-search .lay')) {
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

/** One step up, by exactly the room the question took, and nothing sliding. Answers where the list rests. */
function expectOneStepUp(seen: Seen, tall: number) {
  const rest = seen.after[seen.after.length - 1]
  expect(between(seen), `where the list started on the way from ${seen.before} to ${rest}px`).toEqual([])
  expect(seen.sliding, 'what slid above the list').toEqual([])
  expect(Math.round((seen.before - rest) * 10) / 10, 'how far up the list went: by the question and what it kept free around itself')
    .toBe(Math.round((tall + AROUND) * 10) / 10)
  return rest
}

for (const [width, height] of WIDE) {
  test.describe(`a first visit at ${width}x${height}: the question leaves the search form`, () => {
    test.use({ viewport: { width, height } })
    test.skip(({ isMobile }) => isMobile, 'a wide window, in the desktop project')

    for (const typed of ['', SIX_CHIPS]) {
      const search = typed ? 'six chips above the list' : 'nothing typed'

      for (const answer of ['Accept', 'Decline']) {
        test(`${answer}, ${search}: the list is at its place in one step, up by the room the question took`, async ({ page }) => {
          await firstVisit(page, typed)
          const tall = await tallness(page)
          expect(tall, 'the question is one row').toBeLessThanOrEqual(ONE_ROW)
          await watch(page)
          await banner(page).getByRole('button', { name: answer }).click()
          await expect(banner(page)).toHaveCount(0)
          const rest = expectOneStepUp(await rested(page), tall)

          // At rest it is under the row with the count of cards, and under the chips where there
          // are any, where a visitor who has answered finds it.
          await expectAtItsPlace(page, rest, typed)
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
        const rest = expectOneStepUp(await rested(page), tall)
        await expectAtItsPlace(page, rest, typed)

        // The question floats now, and answering it is no business of the form's.
        await watch(page)
        await banner(page).getByRole('button', { name: 'Decline' }).click()
        await expect(banner(page)).toHaveCount(0)
        const answered = await rested(page)
        expect(answered.after.filter(y => y !== rest), 'frames in which the list was anywhere else').toEqual([])
        expect(answered.sliding, 'what slid above the list').toEqual([])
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

  test('the answer: the list is at its place in one step, up by the room the question took', async ({ page }) => {
    const tall = await germanFirstVisit(page)
    await watch(page)
    await question(page).getByRole('button').last().click()
    await expect(page.locator('app-consent')).toHaveCount(0)
    const rest = expectOneStepUp(await rested(page), tall)
    await expectAtItsPlace(page, rest, '')
    expect(await answeredVisitor(page, ''), 'the list of a visitor who has answered').toBe(rest)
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
    await expectAtItsPlace(page, expectOneStepUp(await rested(page), tall), '')
  })
})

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
  const where = code === 'en' ? `${width}x${height}` : `${width}x${height} on the German site, where the question's buttons can stand under its line`

  test.describe(`a first visit at ${where}: the filters are hidden and shown with the question still in the form`, () => {
    test.use({ viewport: { width, height } })
    test.skip(({ isMobile }) => isMobile, 'a wide window, in the desktop project')

    test('the list never moves up or down, nothing slides, and the question and the list end where they began', async ({ page }) => {
      await page.goto(code === 'en' ? './' : `./?lang=${code}`)
      await expect(tiles(page)).toHaveCount(18)
      await expect(page.locator('html')).toHaveAttribute('lang', code)
      await expect(question(page)).toBeVisible()
      await page.evaluate(() => document.fonts.ready)
      await shows(page, '')
      const beside = width >= FILTERS_BESIDE
      const began = { list: await listTop(page), question: await questionInPage(page) }
      await expect(filtersButton(page), 'the filters as the page opens').toHaveAttribute('aria-expanded', String(beside))

      await watchFrames(page)
      // The first press hides the filters that stand beside the list, or shows them in the list's place.
      await filtersButton(page).click()
      await expect(filtersButton(page)).toHaveAttribute('aria-expanded', String(!beside))
      if (beside) await expect(question(page), 'the question is still in the form, above the list').toBeVisible()
      else {
        // In the list's place the filters are all there is under the row.
        await expect(filtersFrame(page)).toBeVisible()
        await expect(question(page), 'the question is out of sight with the list').toBeHidden()
      }
      await filtersButton(page).click()
      await expect(filtersButton(page)).toHaveAttribute('aria-expanded', String(beside))
      await expect(question(page)).toBeVisible()
      const frames = await watched(page)

      expect.soft(frames.lists.filter(y => y !== null && y !== began.list), 'frames in which the list started anywhere else, in px').toEqual([])
      expect.soft(frames.sliding, 'what slid on the filters or above the list').toEqual([])
      expect.soft(await listTop(page), 'the list once the filters are as the page opened them').toBe(began.list)
      expect.soft(await questionInPage(page), 'the question once the filters are as the page opened them').toEqual(began.question)
    })
  })
}

test.describe('a first visit on a phone: the question leaves the search form', () => {
  test.use({ viewport: { width: PHONE[0], height: PHONE[1] } })
  test.skip(({ isMobile }) => !isMobile, 'a phone')

  // The question stands between the row with the count of cards and the list there, in the flow,
  // so the list goes up by the room the question took: in one step, as it always did.
  test('Decline, nothing typed: the list goes up to the row with the count of cards in one step', async ({ page }) => {
    await firstVisit(page, '')
    const question = await banner(page).boundingBox()
    await watch(page)
    await banner(page).getByRole('button', { name: 'Decline' }).click()
    await expect(banner(page)).toHaveCount(0)
    const seen = await rested(page)
    const rest = seen.after[seen.after.length - 1]

    expect(seen.before, 'the list started under the question').toBeGreaterThanOrEqual(question.y + question.height)
    expectOneStepUp(seen, question.height)
    expect(rest, 'the list, under the row').toBeGreaterThanOrEqual(await underRow(page))
    expect(await answeredVisitor(page, ''), 'the list of a visitor who has answered').toBe(rest)
  })
})
