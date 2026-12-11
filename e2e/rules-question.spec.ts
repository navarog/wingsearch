import { Locator, Page } from '@playwright/test'
import { RULES_PAGE } from '../src/app/store/rules-page'
import { test, expect, searchBox, tiles, birdTile } from './fixtures'
import { QUESTION } from './count-lines'
import { workbooksAlone } from './workbook-only'

// The rules question page: a question in plain words, and the closest rulings the site holds, each
// with its cards and its source. It is a dialog over the list at /rulings, with the question in the
// address. Every test also runs the guard in fixtures.ts, at 1280x800 and at 390x844.
//
// The page is behind one flag (src/app/store/rules-page.ts). These tests run while the site has
// the page; without it they are skipped, and rules-page.spec.ts holds what the site does then.
test.skip(!RULES_PAGE, 'the site has no rules question page (src/app/store/rules-page.ts): rules-page.spec.ts holds the site without it')

// Bronzed Cowbird's first ruling, as its card's dialog shows it.
const COWBIRD = {
  id: 52,
  name: 'Bronzed Cowbird',
  question: 'Can the Bronzed Cowbird hold any eggs?',
  ruling: 'Bronzed Cowbird has an egg limit of 0 and cannot hold eggs.',
  source: 'https://stonemaiergames.com/games/wingspan/rules/comment-page-6/#comment-33576',
}
// No ruling is about player counts or Flock mode; three share a word or two with the question.
const UNSETTLED = 'How many players can play with the Asia expansion in Flock mode?'
// And none shares anything worth showing with this one.
const NOTHING = 'Which sleeves fit the bird cards?'

const entry = (page: Page) => page.getByRole('link', { name: /Rules question\?/ })
const finder = (page: Page) => page.getByRole('dialog', { name: 'Rules questions' })
const box = (page: Page) => finder(page).getByRole('textbox', { name: 'Ask a rules question' })
// The line above the results; its first sentence is the status a screen reader is told.
const status = (page: Page) => finder(page).locator('.finder-status')
// The lines the page can say, laid out of sight in the line's place so that it has one height.
const room = (page: Page) => finder(page).locator('.finder-room')
const rulings = (page: Page) => finder(page).locator('.finder-results > .ruling')
// The address with the question in it, as the site writes it: percent-encoded, but for the comma and `@ : $ ;`.
const written = (question: string) => encodeURIComponent(question)
  .replace(/%40/g, '@').replace(/%3A/gi, ':').replace(/%24/g, '$').replace(/%2C/gi, ',').replace(/%3B/gi, ';')
// `view` is what the card search has put in the address, which stays there behind the question.
const address = (question: string, view = '') =>
  new RegExp(`/wingsearch/rulings\\?ask=${(written(question) + view).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`)

async function ask(page: Page, question: string, view = '') {
  await box(page).fill(question)
  // The address follows the typing a moment late, and so does what the page says it found.
  await expect(page).toHaveURL(address(question, view))
  await expect(status(page)).not.toHaveClass(/waiting/)
}

test('the list links to the rules question page, which opens over it', async ({ page }) => {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
  await expect(entry(page)).toBeVisible()
  await expect(entry(page)).toBeInViewport()

  await entry(page).click()
  await expect(page).toHaveURL(/\/wingsearch\/rulings$/)
  await expect(finder(page)).toBeVisible()
  await expect(box(page)).toBeFocused()
  await expect(finder(page)).toContainText('It does not write an answer of its own.')
  await expect(rulings(page)).toHaveCount(0)
  // The list is still there under it.
  await expect(tiles(page)).toHaveCount(18)
})

// On a first visit the cookie question is in the page under the search panel, which is where the
// link is. From 850px the link is pulled up into the room the panel keeps free; pulled up with the
// question in that room, it would lie over the question's buttons on a screen up to about 1000px wide.
async function expectLinkClearOfCookieQuestion(page: Page) {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
  const question = page.getByRole('region', { name: QUESTION })
  await expect(question).toBeInViewport({ ratio: 1 })
  await expect(entry(page)).toBeInViewport({ ratio: 1 })

  const asked = await question.boundingBox()
  const link = await entry(page).boundingBox()
  const card = await tiles(page).first().boundingBox()
  expect(link.y, 'the link starts below the question').toBeGreaterThanOrEqual(asked.y + asked.height)
  expect(card.y, 'the first card starts below the link').toBeGreaterThanOrEqual(link.y + link.height)
  expect(card.y, 'the first card starts on the first screen').toBeLessThan(page.viewportSize().height)

  // Answered, the link is still there, between the panel and the cards.
  await question.getByRole('button', { name: 'Decline' }).click()
  await expect(question).toHaveCount(0)
  await expect(entry(page)).toBeInViewport({ ratio: 1 })
  const panel = await page.locator('mat-expansion-panel').boundingBox()
  const after = await entry(page).boundingBox()
  expect(after.y, 'the link starts below the search panel').toBeGreaterThanOrEqual(panel.y + panel.height)
  expect((await tiles(page).first().boundingBox()).y, 'the first card starts below the link').toBeGreaterThanOrEqual(after.y + after.height)
}

interface Miss { control: string, x: number, y: number, hit: string }

/**
 * The controls among `selector` that would not take a press of their own: at the middle, or just
 * inside either end, the point belongs to something else. The ends as well, because two things that
 * overlap by a part can each still own their middle. Each control is first brought on screen, as a
 * player scrolls to it. A link in running text can be broken over two lines, so a control is
 * pressed along the middle of its first line.
 */
function misses(page: Page, selector: string): Promise<{ checked: number, misses: Miss[] }> {
  return page.evaluate(selector => {
    const describe = (el: Element) => (el.getAttribute('aria-label') || el.textContent.trim().replace(/\s+/g, ' ').slice(0, 30)
      || el.tagName.toLowerCase()) + ` <${el.tagName.toLowerCase()} class="${el.className}">`
    const found: Miss[] = []
    let checked = 0
    for (const el of Array.from(document.querySelectorAll(selector))) {
      el.scrollIntoView({ block: 'nearest', behavior: 'instant' })
      const box = el.getClientRects()[0]
      if (!box || !box.width || !box.height) continue
      const y = box.top + box.height / 2
      const inset = Math.min(4, box.width / 4)
      checked++
      for (const x of [box.left + box.width / 2, box.left + inset, box.right - inset]) {
        const hit = document.elementFromPoint(x, y)
        if (!hit || !(el === hit || el.contains(hit)))
          found.push({ control: describe(el), x: Math.round(x), y: Math.round(y), hit: hit ? describe(hit) : 'nothing' })
      }
    }
    return { checked, misses: found }
  }, selector)
}

// Everything on the rules question page that takes a press. The question box counts as its whole
// field, because a press on its label is a press on the field.
const PAGE_CONTROLS = ['mat-form-field', 'button', 'a'].map(s => `app-ruling-finder ${s}`).join(', ')

// With the cookie question unanswered it is part of the page, beside the link, and whatever it lay
// over would lose its presses to it (as the link, pulled up, once lay over its Accept button). So
// each of these is hit at its middle and at its ends while the question waits: the link, the
// question's own two buttons, and every control of the page the link opens, empty and with a
// question's rulings.
async function expectEveryControlTakesItsPress(page: Page) {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
  const question = page.getByRole('region', { name: QUESTION })
  await expect(question).toBeInViewport({ ratio: 1 })
  await page.evaluate(() => document.fonts.ready)

  const onTheList = await misses(page, 'app-ruling-finder-link a, app-consent button')
  expect(onTheList.checked, 'the link and the two buttons of the cookie question').toBe(3)
  expect(onTheList.misses, 'controls a press would miss on the list').toEqual([])

  await entry(page).click()
  await expect(box(page)).toBeFocused()
  const empty = await misses(page, PAGE_CONTROLS)
  expect(empty.checked, 'the box, the close button and the examples').toBeGreaterThanOrEqual(5)
  expect(empty.misses, 'controls a press would miss on the empty page').toEqual([])

  await finder(page).getByRole('button', { name: COWBIRD.question }).click()
  await expect(rulings(page).first().locator('.ruling-text')).toHaveText(COWBIRD.ruling)
  await expect(status(page)).not.toHaveClass(/waiting/)
  const asked = await misses(page, PAGE_CONTROLS)
  expect(asked.checked, 'the box and its two buttons, and the links and buttons of the rulings').toBeGreaterThan(10)
  expect(asked.misses, 'controls a press would miss with a question\'s rulings on the page').toEqual([])
  // The line above the results is no control, but it has a place of its own on the page, and
  // nothing may lie over that either.
  const line = await misses(page, 'app-ruling-finder .finder-status')
  expect(line.checked, 'the line above the results').toBe(1)
  expect(line.misses, 'places on the line that belong to something else').toEqual([])

  // The question is still there to answer. Not asked for by its role: behind an open dialog the
  // page is hidden from a screen reader, and the question with it.
  await expect(page.locator('app-consent button')).toHaveCount(2)
}

test('on a first visit the link and the cookie question are clear of each other', async ({ page }) => {
  await expectLinkClearOfCookieQuestion(page)
})

test('with the cookie question unanswered, the link, the question\'s buttons and every control of the page take their own presses',
  async ({ page }) => {
    await expectEveryControlTakesItsPress(page)
  })

test.describe('at 900px wide', () => {
  test.use({ viewport: { width: 900, height: 800 } })

  test('on a first visit the link and the cookie question are clear of each other', async ({ page }) => {
    await expectLinkClearOfCookieQuestion(page)
  })

  test('with the cookie question unanswered, the link, the question\'s buttons and every control of the page take their own presses',
    async ({ page }) => {
      await expectEveryControlTakesItsPress(page)
    })
})

test('a question shows the closest rulings, each with its card and its source', async ({ page }) => {
  await page.goto('./rulings')
  await ask(page, COWBIRD.question)

  await expect(finder(page).getByRole('status')).toHaveText(/^The \d+ closest rulings, best match first\.$/)
  await expect(status(page)).toContainText('not an answer to your question')
  await expect(status(page)).toContainText('A ruling can be older than a newer reply from the publisher.')

  const first = rulings(page).first()
  await expect(first.locator('.ruling-text')).toHaveText(COWBIRD.ruling)
  const card = first.getByRole('heading').getByRole('link', { name: COWBIRD.name })
  await expect(card).toHaveAttribute('href', `/wingsearch/card/${COWBIRD.id}`)
  // Named as the card's dialog names it, by where the ruling was published.
  const source = first.getByRole('link', { name: 'Ruling source: Stonemaier Games', exact: true })
  await expect(source).toHaveAttribute('href', COWBIRD.source)
  await expect(source).toHaveAttribute('target', '_blank')
  await expect(source).toHaveAttribute('rel', 'noopener noreferrer')

  // Every ruling on the page has cards or a heading above it, and a source.
  for (const ruling of await rulings(page).all()) {
    await expect(ruling.getByRole('heading')).not.toBeEmpty()
    await expect(ruling.locator('.source')).toHaveCount(1)
  }
  // The results fit the screen's width: nothing to scroll sideways.
  expect(await finder(page).locator('.finder-body').evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0)
})

test('a shared link shows the same question and the same results', async ({ page }) => {
  await page.goto('./rulings')
  await ask(page, COWBIRD.question)
  const shown = await rulings(page).locator('.ruling-text').allTextContents()
  expect(shown.length).toBeGreaterThan(1)
  const link = page.url()

  await page.goto('./')
  await expect(finder(page)).toHaveCount(0)
  await page.goto(link)
  await expect(box(page)).toHaveValue(COWBIRD.question)
  await expect(rulings(page).locator('.ruling-text')).toHaveText(shown)
  // The results are what the link is for, so the cursor is not put into the box: on a phone that
  // would raise the keyboard over them.
  await expect(box(page)).not.toBeFocused()
  await expect(rulings(page).first()).toBeInViewport()
})

test('when no ruling is close the page says so, and when nothing fits it shows nothing', async ({ page }) => {
  await page.goto('./rulings')
  await ask(page, UNSETTLED)
  await expect(finder(page).getByRole('status')).toHaveText('No ruling on this site is close to this question.')
  await expect(status(page)).toContainText('only the nearest by wording')
  await expect(status(page)).not.toContainText('closest rulings')
  await expect(finder(page).getByRole('list', { name: 'Nearest rulings by wording' })).toBeVisible()
  expect(await rulings(page).count()).toBeLessThanOrEqual(3)

  await ask(page, NOTHING)
  await expect(status(page)).toHaveText(/^\s*No ruling on this site is close to this question\.\s+Try the words printed on the card, or name the card\.\s*$/)
  await expect(rulings(page)).toHaveCount(0)

  // Emptying the box brings the introduction back and takes the question out of the address.
  await box(page).fill('')
  await expect(finder(page)).toContainText('It does not write an answer of its own.')
  await expect(page).toHaveURL(/\/wingsearch\/rulings$/)
})

// Half the cards have no ruling written about them, only general ones, which do not hold the
// card's name. Naming such a card used to show nothing of its page, and to say "name the card".
test('a card the question names brings the rulings of its page, under a line of their own', async ({ page }) => {
  await page.goto('./rulings')
  await ask(page, 'Mallard')

  // The words found nothing, and the page says so; it does not ask for a card to be named.
  await expect(finder(page).getByRole('status')).toHaveText('No ruling on this site is close to this question.')
  await expect(status(page)).toContainText('Try the words printed on the card.')
  await expect(status(page)).not.toContainText('name the card')
  await expect(rulings(page)).toHaveCount(0)

  const line = finder(page).locator('.card-page')
  await expect(line).toHaveText(/^\s*Your question names\s+Mallard\.\s+Its page has one ruling:\s*$/)
  const onPage = finder(page).getByRole('list', { name: 'Rulings on the page of Mallard' }).locator('.ruling')
  await expect(onPage).toHaveCount(1)
  await expect(onPage.getByRole('heading')).not.toBeEmpty()
  await expect(onPage.locator('.source')).toHaveCount(1)
  const shown = await onPage.locator('.ruling-text').allInnerTexts()
  expect(await finder(page).locator('.finder-body').evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0)

  // It is what the card's dialog lists, and the way back finds the question.
  await line.getByRole('link', { name: 'Mallard' }).click()
  await expect(page).toHaveURL(/\/wingsearch\/card\/\d+$/)
  await expect(page.getByRole('dialog').locator('.card-content .title')).toHaveText('Mallard')
  // The ruling's text, and not the span beside it that holds its source's icon and the mark of its note.
  await expect(page.getByRole('dialog').locator('.rulings .ruling > span:not(.marks)')).toHaveText(shown)
  await page.goBack()
  await expect(box(page)).toHaveValue('Mallard')
  await expect(onPage).toHaveCount(1)

  // A card with rulings of its own has them among the results, and gets no such line.
  await ask(page, COWBIRD.question)
  await expect(rulings(page).first().locator('.ruling-text')).toHaveText(COWBIRD.ruling)
  await expect(finder(page).locator('.card-page')).toHaveCount(0)
})

// Judged at every letter, a half-typed word is a word no ruling holds: on its way this question went
// from "the closest rulings" to "no ruling is close" and back eight times, each time with the other
// bar and each time told to a screen reader. The rulings follow the letters; what the page says
// about them waits until the typing has rested for 400 ms.
test('the rulings follow the letters, and the page says what the question found once the typing rests', async ({ page }) => {
  await page.goto('./rulings')
  await expect(box(page)).toBeVisible()
  // Every letter typed, every change of what the page says, and every change of the list, with the time of each.
  await finder(page).evaluate(dialog => {
    const log: { what: string, at: number, said?: string }[] = (window as any).typingLog = []
    const said = dialog.querySelector('[role="status"]')
    const line = dialog.querySelector('.finder-status')
    dialog.querySelector('input').addEventListener('input', () => log.push({ what: 'letter', at: performance.now() }), true)
    new MutationObserver(() => log.push({ what: 'said', at: performance.now(), said: said.textContent.trim() }))
      .observe(said, { childList: true, characterData: true, subtree: true })
    new MutationObserver(() => log.push({ what: 'bar', at: performance.now(), said: line.className }))
      .observe(line, { attributes: true, attributeFilter: ['class'] })
    new MutationObserver(() => log.push({ what: 'list', at: performance.now() }))
      .observe(dialog.querySelector('.finder-body'), { childList: true, subtree: true })
  })

  await box(page).pressSequentially(COWBIRD.question, { delay: 40 })
  await expect(page).toHaveURL(address(COWBIRD.question))
  await expect(finder(page).getByRole('status')).toHaveText(/^The \d+ closest rulings, best match first\.$/)
  await expect(status(page)).toHaveClass(/close/)
  await expect(status(page)).not.toHaveClass(/waiting/)

  const log: { what: string, at: number, said?: string }[] = await page.evaluate(() => (window as any).typingLog)
  const letters = log.filter(entry => entry.what === 'letter')
  expect(letters.length).toBe(COWBIRD.question.length)
  const sinceLetter = (entry: { at: number }) => entry.at - Math.max(...letters.filter(letter => letter.at <= entry.at).map(letter => letter.at))
  // The list changed between the letters, more than once.
  const lists = log.filter(entry => entry.what === 'list' && entry.at < letters[letters.length - 1].at)
  expect(new Set(lists.map(entry => letters.filter(letter => letter.at <= entry.at).length)).size, 'letters the list changed after').toBeGreaterThan(2)
  // Whatever was said, and whichever bar was shown, came after a rest, never on a letter.
  const told = log.filter(entry => entry.what === 'said' || (entry.what === 'bar' && /close|none/.test(entry.said) && !/waiting/.test(entry.said)))
  expect(told.length).toBeGreaterThan(0)
  for (const entry of told)
    expect(sinceLetter(entry), `"${entry.said}" ${Math.round(sinceLetter(entry))} ms after a letter`).toBeGreaterThanOrEqual(350)
  // Typed at this pace the question is judged once, when it is whole.
  if (Math.max(...letters.slice(1).map((letter, index) => letter.at - letters[index].at)) < 350)
    expect(log.filter(entry => entry.what === 'said').map(entry => entry.said)).toHaveLength(1)
})

test('a result leads to its card, and Back and closing the card both return to the question', async ({ page }) => {
  await page.goto('./')
  await entry(page).click()
  await ask(page, COWBIRD.question)
  const shown = await rulings(page).locator('.ruling-text').allTextContents()

  const openCard = async () => {
    await rulings(page).first().getByRole('heading').getByRole('link', { name: COWBIRD.name }).click()
    await expect(page).toHaveURL(new RegExp(`/wingsearch/card/${COWBIRD.id}$`))
    await expect(page.getByRole('dialog')).toHaveCount(1)
    await expect(page.getByRole('dialog').locator('.card-content .title')).toHaveText(COWBIRD.name)
    // The card's dialog holds the page still, as it does when opened from the list.
    await expect(page.locator('html')).toHaveClass(/cdk-global-scrollblock/)
  }
  const expectQuestion = async () => {
    await expect(page).toHaveURL(address(COWBIRD.question))
    await expect(page.getByRole('dialog')).toHaveCount(1)
    await expect(box(page)).toHaveValue(COWBIRD.question)
    await expect(rulings(page).locator('.ruling-text')).toHaveText(shown)
    await expect(page.locator('html')).toHaveClass(/cdk-global-scrollblock/)
  }

  await openCard()
  await page.goBack()
  await expectQuestion()

  await openCard()
  await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click()
  await expectQuestion()

  // Closing the question leaves the page for the list.
  await finder(page).getByRole('button', { name: 'Close' }).click()
  await expect(page).toHaveURL(/\/wingsearch\/$/)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('html')).not.toHaveClass(/cdk-global-scrollblock/)
})

// A press as a finger or a mouse button makes it: down, held for 60 ms, up. Playwright's own click
// and tap are over within a frame, and the page draws what a press changed in the frame after it:
// what moves under a press moves between its two halves. With a mouse the click then goes to the
// nearest element that holds both ends of the press; a tap is placed where the finger lifts.
// `hold` lets the 60 ms pass.
async function press(page: Page, target: Locator, finger: boolean, hold: () => Promise<void>) {
  // A link in running text can be broken over two lines: its first line, a little way in.
  const at = await target.evaluate(el => {
    const line = el.getClientRects()[0]
    return { x: line.left + Math.min(20, line.width / 2), y: line.top + line.height / 2 }
  })
  if (finger) {
    const touch = await page.context().newCDPSession(page)
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] })
    await hold()
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await touch.detach()
  } else {
    await page.mouse.move(at.x, at.y)
    await page.mouse.down()
    await hold()
    await page.mouse.up()
  }
}

// The address follows the typing 400 ms late. A result followed sooner than that used to leave the
// old address behind it, and the way back from the card opened the question as it stood before.
//
// A press on a result is a rest of the question: the page then says what the question found, in
// the line above the results. That line used to take the room of its words, so the results moved
// when it changed: down by the whole line at a question's first rest (58px at 1280x800, 100px at
// 390x844), and by one line of text (21px) at a later rest when the sentence was longer or shorter
// than the one before. The link was then gone from under the press before the press ended. A mouse
// opened nothing; a finger opened what had come under it, which could be another card or a
// ruling's source in a new tab. The line's place now has one height whatever it says, so the link
// is pressed where it stays.
//
// What the question was when it last rested, before the press:
const BEFORE_THE_PRESS: [string, string | null][] = [
  // Nothing: the whole question comes at once, as a paste brings it, or typing without a pause.
  // The page has said nothing yet.
  ['has not rested', null],
  // Words of which the page says a shorter sentence than of the whole question.
  ['rested on its first two words', 'Can the'],
  // Words of which the page says the same as of the whole question, but for the number.
  ['rested before its last word', COWBIRD.question.replace(/ eggs\?$/, '')],
]
for (const [state, start] of BEFORE_THE_PRESS) {
  test(`a result pressed straight after the last letter of a question that ${state} opens its card and leaves the whole question behind it`,
    async ({ page }, testInfo) => {
      const card = () => rulings(page).first().getByRole('heading').getByRole('link', { name: COWBIRD.name })
      // Where the link was when it was pressed.
      let pressed: { x: number, y: number, width: number, height: number }
      // The page's clock is the test's. From the last letter to the end of the press only as much
      // time passes on the page as the test lets pass: 100 ms in which the page draws the
      // question's results, and the 60 ms of the press. So the 400 ms after which a question
      // rests by itself are never over before the press, however busy the machine is, and the
      // press is the rest, as it is for a player who is quicker than 0.4 s.
      let hour = 8
      await page.clock.install({ time: new Date(Date.UTC(2026, 0, 1, hour)) })
      const typeAndFollow = async () => {
        // The question as it stood before, rested and in the address.
        if (start) await ask(page, start)
        else {
          await box(page).fill('')
          await expect(page).toHaveURL(/\/wingsearch\/rulings$/)
          await expect(status(page)).not.toHaveClass(/waiting/)
        }
        await page.clock.pauseAt(new Date(Date.UTC(2026, 0, 1, ++hour)))
        await box(page).fill(COWBIRD.question)
        await page.clock.runFor(100)
        await expect(status(page)).toHaveClass(/waiting/)
        pressed = await card().boundingBox()
        await press(page, card(), !!testInfo.project.use.hasTouch, () => page.clock.runFor(60))
        await page.clock.resume()
        await expect(page).toHaveURL(new RegExp(`/wingsearch/card/${COWBIRD.id}$`))
        await expect(page.getByRole('dialog').locator('.card-content .title')).toHaveText(COWBIRD.name)
      }
      const expectQuestion = async () => {
        await expect(page).toHaveURL(address(COWBIRD.question))
        await expect(box(page)).toHaveValue(COWBIRD.question)
        await expect(rulings(page).first().locator('.ruling-text')).toHaveText(COWBIRD.ruling)
        // The page now says what the whole question found, and the link is where it was pressed.
        await expect(status(page)).not.toHaveClass(/waiting/)
        expect(await card().boundingBox(), 'where the link is, against where it was pressed').toEqual(pressed)
      }

      await page.goto('./rulings')
      await typeAndFollow()
      await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click()
      await expectQuestion()

      // And with the whole question already in the address, changed and typed again.
      await typeAndFollow()
      await page.goBack()
      await expectQuestion()
    })
}

interface Seen {
  /** What follows the line in the page's scroller: the introduction, or a question's results. */
  intro: boolean
  /** How tall the line's place is, and the top of whatever follows it; null when nothing does. */
  place: number
  begins: number | null
  /** The rulings on the page in a few words: how many, and how the first begins. */
  rulings: string
  /** The top of the first ruling, and of the examples the introduction offers. */
  first: number | null
  examples: number | null
  /** Whether the line is out of sight, waiting for the typing to rest, and all it says. */
  waiting: boolean
  said: string
}

// Nothing under the line above the results moves when the typing rests, whatever the line then
// says: the line's place is as tall for one sentence as for another, from the first letter in the
// box. After every change of the page, and on every frame, the page is looked at as it is drawn:
// where the results begin, where the first ruling is, where the examples of the introduction are.
async function expectNothingMovesWhenTheTypingRests(page: Page) {
  const NONE = 'No ruling on this site is close to this question.'
  const said = finder(page).getByRole('status')
  await page.goto('./rulings')
  await expect(box(page)).toBeFocused()
  await page.evaluate(() => document.fonts.ready)
  await finder(page).evaluate(dialog => {
    const seen: Seen[] = (window as any).seen = []
    const body = dialog.querySelector('.finder-body')
    const top = (el: Element) => el ? el.getBoundingClientRect().top : null
    const look = () => {
      const rulings = body.querySelectorAll('.ruling')
      seen.push({
        intro: !!body.querySelector('.finder-intro'),
        place: body.children[0].getBoundingClientRect().height,
        begins: top(body.children[1]),
        rulings: `${rulings.length} ${rulings[0]?.textContent.trim().slice(0, 60) ?? ''}`,
        first: top(rulings[0]),
        examples: top(body.querySelector('.examples')),
        waiting: !!body.querySelector('.finder-status.waiting'),
        said: body.querySelector('.finder-status').textContent.trim().replace(/\s+/g, ' '),
      })
    }
    new MutationObserver(look).observe(dialog, { childList: true, characterData: true, attributes: true, subtree: true })
    const frame = () => { look(); requestAnimationFrame(frame) }
    frame()
  })
  const rested = async (says: string | RegExp) => {
    await expect(status(page)).not.toHaveClass(/waiting/)
    await expect(said).toHaveText(says)
  }

  // Letter by letter, with a rest on the first two words, of which the page says its shortest line.
  await box(page).pressSequentially('Can the', { delay: 20 })
  await rested(NONE)
  await box(page).pressSequentially(' Bronzed Cowbird hold any eggs?', { delay: 20 })
  await rested(/^The \d closest rulings, best match first\.$/)
  // Then one question after another, each of which the page says another line of: three rulings
  // that are only the nearest, a card's page, and ten close rulings, which is its longest line.
  await box(page).fill(UNSETTLED)
  await rested(NONE)
  await expect(status(page)).toContainText('These 3 are only the nearest by wording')
  await box(page).fill('Mallard')
  await rested(NONE)
  await expect(status(page)).toContainText('Try the words printed on the card.')
  await box(page).fill('eggs')
  await rested('The 10 closest rulings, best match first.')
  // And the box emptied: the introduction comes back, and the empty box rests.
  await box(page).fill('')
  await expect(finder(page).locator('.examples')).toBeVisible()
  await expect(page).toHaveURL(/\/wingsearch\/rulings$/)
  await rested('')

  const seen: Seen[] = await page.evaluate(() => (window as any).seen)
  const places = (values: number[]) => [...new Set(values.filter(value => value !== null))]
  const asked = seen.filter(entry => !entry.intro)
  const empty = seen.filter(entry => entry.intro)

  // The walk saw what it is about: the rulings of four questions before and after the question
  // rested, five different lines, and the emptied box before it rested.
  const before = new Set(asked.filter(entry => entry.waiting && entry.first !== null).map(entry => entry.rulings))
  const after = new Set(asked.filter(entry => !entry.waiting && entry.first !== null).map(entry => entry.rulings))
  const both = [...after].filter(rulings => before.has(rulings))
  expect(both.length, 'lists of rulings seen before and after a rest').toBeGreaterThanOrEqual(4)
  expect(new Set(asked.filter(entry => !entry.waiting).map(entry => entry.said)).size, 'lines the page said').toBeGreaterThanOrEqual(5)
  expect(empty.some(entry => entry.waiting), 'the emptied box was seen before it rested').toBe(true)

  // Where the results begin is one place, from the first letter to the last answer, because the
  // line's place is of one height.
  expect(places(asked.map(entry => entry.begins)), 'where the results began while questions were typed and rested').toHaveLength(1)
  expect(places(asked.map(entry => entry.place)), 'how tall the line\'s place was while questions were typed and rested').toHaveLength(1)
  expect(asked[0].place).toBeGreaterThan(0)
  // And the first ruling of each list is where it was before the question rested.
  for (const rulings of after) {
    const first = places(asked.filter(entry => entry.rulings === rulings).map(entry => entry.first))
    expect(first, `where the first of these rulings was: ${rulings}`).toHaveLength(1)
  }
  // With no question in the box the line has no place: the examples are where they were when the
  // page was opened, at once and not only when the empty box has rested.
  expect(places(empty.map(entry => entry.examples)), 'where the examples were, before the first letter and after the last').toHaveLength(1)
  expect(places(empty.map(entry => entry.place)), 'how tall the line\'s place was with no question in the box').toEqual([0])
}

test('nothing under the line above the results moves when the typing rests, whatever the line then says', async ({ page }) => {
  await expectNothingMovesWhenTheTypingRests(page)
})

// The line is longest in lines of text where the page is narrowest, and the dialog is not the
// whole screen from 600px.
for (const [width, height] of [[320, 568], [768, 1024], [1920, 1080]]) {
  test.describe(`at ${width}px wide`, () => {
    test.use({ viewport: { width, height } })

    test('nothing under the line above the results moves when the typing rests, whatever the line then says', async ({ page }) => {
      await expectNothingMovesWhenTheTypingRests(page)
    })
  })
}

// The lines that give the place its height are for the eye only. A screen reader is told one
// line, the one the page shows, and finds no other when it reads the page.
test('the lines that keep the line\'s place are nothing to a screen reader', async ({ page }) => {
  await page.goto('./rulings')
  await ask(page, COWBIRD.question)
  expect(await room(page).count(), 'lines laid in the place').toBeGreaterThan(5)
  for (const line of await room(page).all()) {
    await expect(line).toBeHidden()
    await expect(line).toHaveAttribute('aria-hidden', 'true')
  }
  await expect(finder(page).getByRole('status')).toHaveCount(1)
  await expect(finder(page).getByRole('status')).toHaveText(/^The \d+ closest rulings, best match first\.$/)

  // What a screen reader finds on the page: the line it shows, once, and none of the others.
  const close = await finder(page).ariaSnapshot()
  expect(close.match(/closest rulings, best match first\./g), close).toHaveLength(1)
  expect(close.match(/not an answer to your question/g), close).toHaveLength(1)
  expect(close).not.toContain('No ruling on this site')
  expect(close).not.toContain('nearest by wording')
  expect(close).not.toContain('Try the words')

  await ask(page, UNSETTLED)
  const none = await finder(page).ariaSnapshot()
  expect(none.match(/No ruling on this site is close to this question\./g), none).toHaveLength(1)
  expect(none.match(/only the nearest by wording/g), none).toHaveLength(1)
  expect(none).not.toContain('closest ruling')
  expect(none).not.toContain('not an answer')
})

// The card's dialog replaces this one, which is built again on the way back. The list keeps its
// scroll position and gives the focus back to the tile; a result does the same.
test('the way back from a card finds the page as it was left: as far down, the lists open, the focus on the link', async ({ page }) => {
  await page.goto('./rulings')
  await ask(page, 'Can I use a pink power on my own turn?')
  const body = finder(page).locator('.finder-body')
  const top = () => body.evaluate(el => el.scrollTop)

  // Every card list open makes the page long enough to scroll at both sizes.
  const more = finder(page).getByRole('button', { name: /more cards$/ })
  const fewer = finder(page).getByRole('button', { name: 'Show fewer cards' })
  const lists = await more.count()
  expect(lists).toBeGreaterThan(1)
  for (let open = 1; open <= lists; open++) {
    await more.first().click()
    await expect(fewer).toHaveCount(open)
  }
  // However long the results, the dialog ends inside the screen and the results scroll in it: the
  // page behind is pinned, so anything below the screen's edge could not be reached at all.
  const frame = await finder(page).boundingBox()
  expect(frame.y).toBeGreaterThanOrEqual(0)
  expect(frame.y + frame.height).toBeLessThanOrEqual(page.viewportSize().height)
  expect(await body.evaluate(el => el.scrollHeight - el.clientHeight)).toBeGreaterThan(100)
  const last = rulings(page).last()
  const link = last.locator('.ruling-cards a.card-link').last()
  const name = await link.innerText()
  const href = await link.getAttribute('href')

  for (const leave of ['Back', 'the close button']) {
    await link.scrollIntoViewIfNeeded()
    const left = await top()
    expect(left, 'the link is far enough down to need scrolling').toBeGreaterThan(100)
    await link.click()
    await expect(page).toHaveURL(new RegExp(`${href}$`))
    await expect(page.getByRole('dialog').locator('.card-content .title')).toHaveText(name)

    if (leave === 'Back') await page.goBack()
    else await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click()
    await expect(finder(page)).toBeVisible()
    await expect(fewer, `after ${leave}`).toHaveCount(lists)
    await expect(link, `after ${leave}`).toBeFocused()
    expect(Math.abs(await top() - left), `scrolled as before, after ${leave}`).toBeLessThanOrEqual(1)
    await expect(link).toBeInViewport()
  }

  // Tab goes on from the link, inside the dialog.
  await page.keyboard.press('Tab')
  await expect(last.getByRole('button', { name: 'Show fewer cards' })).toBeFocused()
})

test('the keyboard opens it, stays inside it, and Escape gives the focus back to the link', async ({ page }) => {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
  await entry(page).focus()
  await page.keyboard.press('Enter')
  await expect(box(page)).toBeFocused()

  await page.keyboard.type('pink power on my own turn')
  await expect(rulings(page).first()).toBeVisible()
  // Tab walks the box, its clear button, the results' links and the close button, and comes round
  // again without ever leaving the dialog.
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab')
    expect(await page.evaluate(() => !!document.activeElement.closest('[role="dialog"]')), `Tab ${i + 1}`).toBe(true)
  }

  await page.keyboard.press('Escape')
  await expect(finder(page)).toHaveCount(0)
  await expect(page).toHaveURL(/\/wingsearch\/$/)
  await expect(entry(page)).toBeFocused()
})

test('the card search is as it was before, during and after a rules question', async ({ page }) => {
  await page.goto('./')
  await searchBox(page).fill('Osprey')
  await expect(birdTile(page, 'Osprey')).toHaveCount(1)
  // The card search keeps its text in the address, on every page of the site.
  await expect(page).toHaveURL(/\/wingsearch\/\?find=Osprey$/)
  const found = await tiles(page).count()

  await entry(page).click()
  await expect(page).toHaveURL(/\/wingsearch\/rulings\?find=Osprey$/)
  // The question goes into the address beside it, and to the rules page only: the list under it
  // still shows the card search.
  await ask(page, COWBIRD.question, '&find=Osprey')
  await expect(tiles(page)).toHaveCount(found)
  await finder(page).getByRole('button', { name: 'Close' }).click()

  // The question leaves the address with its page; the card search stays.
  await expect(page).toHaveURL(/\/wingsearch\/\?find=Osprey$/)
  await expect(searchBox(page)).toHaveValue('Osprey')
  await expect(tiles(page)).toHaveCount(found)
  await expect(birdTile(page, 'Osprey')).toHaveCount(1)
  // And a card still opens from the list, and closes back onto it.
  await birdTile(page, 'Osprey').locator('mat-card').click()
  await expect(page).toHaveURL(/\/wingsearch\/card\/182\?find=Osprey$/)
  await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page).toHaveURL(/\/wingsearch\/\?find=Osprey$/)
  await expect(searchBox(page)).toHaveValue('Osprey')
})

test('in a language without translated rulings the rulings stay as they are and the card links take the translated names', async ({ page, context, baseURL }) => {
  // German as its workbook has it: the names of the cards, no ruling and none of the page's words
  // (translated-rulings.spec.ts is about a language that has the rulings too).
  await workbooksAlone(context, 'de')
  await context.addCookies([
    { name: 'consent', value: 'denied', url: baseURL },
    { name: 'language', value: 'de', url: baseURL },
  ])
  await page.goto('./rulings?ask=' + encodeURIComponent(COWBIRD.question))

  const first = rulings(page).first()
  const card = first.getByRole('heading').getByRole('link', { name: 'Rotaugen-Kuhstärling' })
  await expect(card).toHaveAttribute('href', `/wingsearch/card/${COWBIRD.id}`)
  await expect(first.locator('.ruling-text')).toContainText('has an egg limit of 0 and cannot hold eggs.')
})
