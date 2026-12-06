import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Page } from '@playwright/test'
import { ZONE, answerOf, at, atRest, guess, guessBox, helpSheet, openDaily, reveal, rows, wrongGuesses } from './daily'
import { test, expect, expectPath, birdCount, searchBox, tiles } from './fixtures'

// Where a card leads when it is closed: back to where the visitor came from. A card's page has one
// control for it, the cross in its bar, and a bonus card's dialog has its close button; Escape does
// the same, and so does a click beside the card where the screen has room for one. All of them are
// the browser's own step back for a card that was opened on the site, so they end where Back ends:
// at the list, the rules question, the daily puzzle or the card before, as it was left, and with no
// entry added, so that Back from there never comes to the card that was just closed. A card the
// visit started on (a link from elsewhere, a new tab) has nothing of the site behind it: the cross
// and Escape put the list in its place, and Back does what the browser does.
//
// One test for each place a card is opened from. Each walks every way out and holds all of them to
// the same place. The unit specs (way-back.service.spec.ts) hold the rule; card-page.spec.ts holds
// the bar and the keyboard, and card-page-sign.spec.ts a page that is left while it still waits.

test.use(ZONE)

const KINGFISHER = { id: 27, name: 'Belted Kingfisher' }
const MOORHEN = { id: 88, name: 'Common Moorhen' }
const COWBIRD = { id: 52, name: 'Bronzed Cowbird' }
const WOODPECKER = { id: 2, name: 'Acorn Woodpecker' }
const ANATOMIST = { id: 1000, name: 'Anatomist' }
// A bird that a ruling of the Anatomist's links to.
const FROM_ANATOMIST = { id: 56, name: 'Burrowing Owl' }
// A bonus card with a ruling that links to another bonus card, and a bird with one that links to a bonus card.
const BANDER = { id: 1003, name: 'Bird Bander' }
const FROM_BANDER = { id: 1010, name: 'Ecologist' }
const CROW = { id: 6, name: 'American Crow' }
const FROM_CROW = { id: 1026, name: 'Rodentologist' }
// One of the examples the empty rules question page offers.
const QUESTION = 'Can the Bronzed Cowbird hold any eggs?'

const dialog = (page: Page) => page.getByRole('dialog')
const cardPage = (page: Page) => page.locator('.card-page')
const sheet = (page: Page) => page.locator('.card-page .sheet')
/** What closes a card: the cross in the bar of a page, the button of a bonus card's dialog. Both are named "Close". */
const close = (page: Page) => page.locator('mat-dialog-container').getByRole('button', { name: 'Close', exact: true })
const address = (page: Page) => page.url().replace(/^.*\/wingsearch\//, '')
const entries = (page: Page) => page.evaluate(() => history.length)
/** Which entry of the tab's history the browser is on, by the browser's own account (the Navigation API). */
const entryAt = (page: Page) =>
  page.evaluate(() => (window as unknown as { navigation: { currentEntry: { index: number } } }).navigation.currentEntry.index)
const pinned = (page: Page) => page.locator('html.cdk-global-scrollblock')
const finder = (page: Page) => page.getByRole('dialog', { name: 'Rules questions' })
const found = (page: Page) => finder(page).locator('.finder-results > .ruling')
/** The link to `card` in the heading of the first ruling a question found. */
const result = (page: Page, card: { name: string }) =>
  found(page).first().getByRole('heading').getByRole('link', { name: card.name, exact: true })

type Leave = (page: Page) => Promise<unknown>
/** The ways out that every screen has. */
const WAYS: [string, Leave][] = [
  ['the cross', page => close(page).click()],
  ['Escape', page => page.keyboard.press('Escape')],
  ['Back', page => page.goBack()],
]
/** And a click beside the sheet of a page, on a screen that has room there. */
const BESIDE: [string, Leave] = ['a click beside the sheet', async page => {
  // A dialog opens at four fifths of its size and grows for 150 ms. Until it has, the sheet's edge
  // is further in than it will be, and a click halfway to it lands on the sheet.
  await expect(page.locator('.mat-mdc-dialog-surface')).toHaveCSS('transform', 'none')
  const paper = await sheet(page).boundingBox()
  expect(paper.x, 'the room beside the sheet').toBeGreaterThan(40)
  await page.mouse.click(paper.x / 2, 400)
}]
const waysOfAPage = (isMobile: boolean) => isMobile ? WAYS : [...WAYS, BESIDE]

/**
 * The one dialog that is open is the card's of this name. Where a card of another kind takes a
 * card's place (a bird's page for a bonus card's dialog, and on the way back the other way round)
 * the one closes while the other opens, and for a moment both are in the document. So the dialog
 * that is wanted is looked for by its name first, and only then is it required to be the only one:
 * a count of one alone is also true of the card that is on its way out, and a locator that finds
 * two dialogs fails at once when it is asked for the name of the one.
 */
async function only(page: Page, name: string, when = '') {
  await expect(page.getByRole('dialog', { name, exact: true }), `the dialog of ${name}${when}`).toHaveCount(1)
  await expect(dialog(page), `the dialogs${when}`).toHaveCount(1)
}

/** A bird's or a hummingbird's page is open on `card` and shows what it holds. */
async function shown(page: Page, card: { id: number, name: string }) {
  await expectPath(page, `card/${card.id}`)
  await only(page, card.name)
  await expect(sheet(page).locator('.card-content .title')).toHaveText(card.name)
  await expect(page.locator('.card-page.arriving')).toHaveCount(0)
}

const twoFrames = (page: Page) =>
  page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))

// ---- the list ----

/** The list as a visitor has it: the address with its view, the cards, the count, the search box and the place. */
const list = async (page: Page) => ({
  address: address(page),
  search: await searchBox(page).inputValue(),
  names: (await tiles(page).locator('.title').allTextContents()).map(name => name.trim()),
  birds: await birdCount(page),
  place: await page.evaluate(() => scrollY),
})

test('a card opened from the list is left for the list as it was: its search, its filter, its place and the tile', async ({
  page, isMobile,
}) => {
  // A filter of the panel, as a link sets it, and a search typed on top of it.
  await page.goto('./?habitat=forest')
  await expect(tiles(page).first()).toBeVisible()
  await searchBox(page).fill('wing')
  await expect.poll(() => new URL(page.url()).searchParams.get('find')).toBe('wing')
  await expect(tiles(page).first()).toBeVisible()
  // Some way down the list, and a tile that is on the screen there.
  await page.evaluate(() => scrollTo(0, 500))
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(100)
  await page.waitForLoadState('networkidle')
  await twoFrames(page)
  const index = await tiles(page).evaluateAll(els => els.findIndex(el => el.getBoundingClientRect().top > 80))
  const tile = tiles(page).nth(index).locator('mat-card')
  const before = await list(page)
  expect(before.address).toMatch(/^\?find=wing&habitat=forest$/)
  expect(before.names.length).toBeGreaterThan(6)

  for (const [way, leave] of waysOfAPage(isMobile)) {
    await tile.click()
    await expect(dialog(page), `the card before ${way}`).toHaveCount(1)
    await expect(page).toHaveURL(/\/card\/\d+\?find=wing&habitat=forest$/)
    await expect(pinned(page)).toHaveCount(1)
    const open = await entries(page)

    await leave(page)
    await expect(dialog(page), `the card after ${way}`).toHaveCount(0)
    await expect(pinned(page)).toHaveCount(0)
    await expect.poll(() => page.evaluate(() => scrollY), { message: `the list's place after ${way}` }).toBe(before.place)
    expect(await list(page), `the list after ${way}`).toEqual(before)
    await expect(tile, `the tile after ${way}`).toBeFocused()
    expect(await entries(page), `entries of the history after ${way}`).toBe(open)
  }

  // No trap: one step further back is the list before the search was typed, not the card.
  await page.goBack()
  await expect(dialog(page)).toHaveCount(0)
  await expect.poll(() => address(page)).toBe('?habitat=forest')
  await expect(searchBox(page)).toHaveValue('')
  // And Forward from the list is the card, as it is after Back: closing a card took nothing away.
  await page.goForward()
  await expect.poll(() => address(page)).toBe('?find=wing&habitat=forest')
  await page.goForward()
  await expect(dialog(page)).toHaveCount(1)
})

test('a bonus card opened from the list is left for the list by its cross, by Escape, by a click beside it and by Back',
  async ({ page }) => {
    await page.goto('./')
    await searchBox(page).fill(ANATOMIST.name)
    const tile = tiles(page).filter({ has: page.locator('app-bonus-card') }).first().locator('mat-card')
    // On the screen before it is pressed, so that the press does not move the list first.
    await tile.scrollIntoViewIfNeeded()
    await twoFrames(page)
    const before = await list(page)
    expect(before.address).toBe('?find=Anatomist')

    const ways: [string, Leave][] = [...WAYS, ['a click beside the card', async page => {
      // The dialog has no surface of its own: beside the card a click reaches the backdrop. The
      // card is four fifths of the window wide at the most, in the middle of it.
      await expect(page.locator('.mat-mdc-dialog-surface')).toHaveCSS('transform', 'none')
      await page.mouse.click(page.viewportSize().width * 0.04, 400)
    }]]
    for (const [way, leave] of ways) {
      await tile.click()
      await expect(dialog(page)).toHaveAccessibleName(ANATOMIST.name)
      await expectPath(page, `card/${ANATOMIST.id}`)
      const open = await entries(page)

      await leave(page)
      await expect(dialog(page), `the card after ${way}`).toHaveCount(0)
      expect(await list(page), `the list after ${way}`).toEqual(before)
      await expect(tile, `the tile after ${way}`).toBeFocused()
      expect(await entries(page), `entries of the history after ${way}`).toBe(open)
    }
    await page.goBack()
    await expect(dialog(page)).toHaveCount(0)
    await expect.poll(() => address(page)).toBe('')
  })

// ---- a rules question ----

/** The question is on the screen as it was left: its address, its rulings, and the list held still behind it. */
async function expectQuestion(page: Page, rulings: string[]) {
  await expect(page).toHaveURL(url => url.pathname === '/wingsearch/rulings'
    && url.searchParams.get('ask') === QUESTION && [...url.searchParams.keys()].length === 1)
  await expect(dialog(page)).toHaveCount(1)
  await expect(finder(page).getByRole('textbox', { name: 'Ask a rules question' })).toHaveValue(QUESTION)
  await expect(found(page).locator('.ruling-text')).toHaveText(rulings)
  await expect(pinned(page)).toHaveCount(1)
}

/** From the list to the question's results, as a visitor gets there. Says which rulings it found. */
async function ask(page: Page) {
  await page.goto('./')
  await expect(tiles(page).first()).toBeVisible()
  await page.getByRole('link', { name: /Rules question\?/ }).click()
  await finder(page).getByRole('button', { name: QUESTION, exact: true }).click()
  await expect(found(page).first()).toBeVisible()
  const rulings = await found(page).locator('.ruling-text').allTextContents()
  expect(rulings.length, 'rulings the question found').toBeGreaterThan(1)
  await expect(page).toHaveURL(url => url.searchParams.get('ask') === QUESTION)
  return rulings
}

test('a card opened from a rules question is left for the question as it was: its rulings, and the link that was followed',
  async ({ page, isMobile }) => {
    const rulings = await ask(page)

    for (const [way, leave] of waysOfAPage(isMobile)) {
      await result(page, COWBIRD).click()
      await shown(page, COWBIRD)
      const open = await entries(page)

      await leave(page)
      await expectQuestion(page, rulings)
      await expect(result(page, COWBIRD), `the link after ${way}`).toBeFocused()
      expect(await entries(page), `entries of the history after ${way}`).toBe(open)
    }

    // No trap: one step back from the question is the list it was opened from, and not the card.
    await page.goBack()
    await expect(dialog(page)).toHaveCount(0)
    await expectPath(page, '')
    await expect(tiles(page).first()).toBeVisible()
  })

// ---- the daily puzzle ----

// A card over the puzzle has no address of its own: the puzzle opens it over itself, on one more
// entry of the history at the puzzle's address, and hands the page its way out. The bar is the same
// bar, and the cross, Escape and Back are the same step back. daily-card.spec.ts holds that entry,
// the game and the keyboard in full; here the three ways are held to one place, like every other row.
const overPuzzle = (page: Page) => page.locator('.card-page-panel')
const rowButton = (page: Page, bird: string) => rows(page).getByRole('button', { name: `Open the card of ${bird}`, exact: true })

/** The puzzle as a player has it: the address, the board, what is typed, the result, what the browser keeps and the place. */
const puzzle = (page: Page) => page.evaluate(() => ({
  address: location.pathname + location.search + location.hash,
  board: [...document.querySelectorAll('app-daily-row')].map(row => row.textContent.replace(/\s+/g, ' ').trim()),
  typed: document.querySelector<HTMLInputElement>('#daily-guess')?.value ?? null,
  result: document.querySelector('app-daily-reveal .result')?.textContent ?? null,
  kept: localStorage.getItem('wingsearch.daily'),
  place: Math.round(scrollY),
  held: document.body.style.width,
}))

/** The card of `bird` is open over the puzzle, whole, at the puzzle's address. */
async function shownOverPuzzle(page: Page, bird: string) {
  await expect(overPuzzle(page).locator('h1')).toHaveText(bird)
  await expect(page.locator('.card-page.arriving')).toHaveCount(0)
  await expectPath(page, 'birdle')
  await expect(page.locator('app-daily-page')).toHaveCount(1)
}

test('a card opened over the puzzle is left for the puzzle as it was: its guesses, what is typed and the row\'s button',
  async ({ page, isMobile }) => {
    await page.clock.install({ time: at() })
    await page.goto('./')
    await expect(tiles(page).first()).toBeVisible()
    await page.getByRole('link', { name: 'Birdle Guess today\'s bird Play', exact: true }).click()
    await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
    await helpSheet(page).getByRole('button', { name: 'Start guessing' }).click()
    const guesses = wrongGuesses(3)
    for (const name of guesses) await guess(page, name)
    // Something typed and not guessed, with the list of birds put away.
    await guessBox(page).fill('gre')
    await page.keyboard.press('Escape')
    await atRest(page)
    const bird = guesses[1]
    const before = await puzzle(page)
    expect(before).toMatchObject({ address: '/wingsearch/birdle', typed: 'gre', result: null, held: '' })
    expect(before.board).toHaveLength(3)

    for (const [way, leave] of waysOfAPage(isMobile)) {
      await rowButton(page, bird).click()
      await shownOverPuzzle(page, bird)
      const open = await entries(page)
      const at = await entryAt(page)

      await leave(page)
      await expect(overPuzzle(page), `the card after ${way}`).toHaveCount(0)
      expect(await puzzle(page), `the puzzle after ${way}`).toEqual(before)
      await expect(rowButton(page, bird), `the row's button after ${way}`).toBeFocused()
      await expect(pinned(page)).toHaveCount(0)
      // The entry before the card's, which is the puzzle's, and nothing added.
      expect(await entryAt(page), `the entry the browser is on after ${way}`).toBe(at - 1)
      expect(await entries(page), `entries of the history after ${way}`).toBe(open)
    }

    // No trap: one step back from the puzzle is the list it was opened from, and not the card.
    await page.goBack()
    await expectPath(page, '')
    await expect(overPuzzle(page)).toHaveCount(0)
    await expect(tiles(page).first()).toBeVisible()
    await expect(page.locator('app-daily-page')).toHaveCount(0)
  })

test('the day\'s bird\'s card, opened from the solved puzzle, is left for the puzzle as it was: its guesses and its result',
  async ({ page, isMobile }) => {
    const answer = answerOf()['Common name']
    await openDaily(page)
    for (const name of [...wrongGuesses(2), answer]) await guess(page, name)
    await expect(reveal(page).locator('.result')).toHaveText('Solved in 3!')
    await atRest(page)
    const card = reveal(page).getByRole('button', { name: `Open the card of ${answer}`, exact: true })
    const before = await puzzle(page)
    expect(before.board).toHaveLength(3)

    for (const [way, leave] of waysOfAPage(isMobile)) {
      await card.click()
      await shownOverPuzzle(page, answer)
      const open = await entries(page)
      const at = await entryAt(page)

      await leave(page)
      await expect(overPuzzle(page), `the card after ${way}`).toHaveCount(0)
      expect(await puzzle(page), `the puzzle after ${way}`).toEqual(before)
      await expect(card, `the reveal's card after ${way}`).toBeFocused()
      expect(await entryAt(page), `the entry the browser is on after ${way}`).toBe(at - 1)
      expect(await entries(page), `entries of the history after ${way}`).toBe(open)
    }
  })

// A ruling in a card over the puzzle can name another card. That link leaves the puzzle for the
// other card's address, where the list opens it: a card that was opened on the site. Left, it leads
// back to the puzzle with the first card open over it, and not to the list, where this visitor
// never was.
//
// The puzzle was taken down for the other card and is drawn anew on the way back, from what the
// browser keeps: its guesses are as they were, and the page is at its top, where a page that is
// drawn anew begins. That is so whichever way the first card is then left: `places` holds it.
test('a card reached from the puzzle\'s card by a ruling\'s link is left for the puzzle, with the first card open over it',
  async ({ page }) => {
    type Card = { id: number, 'Common name': string, Set: string, rulings?: { text: string }[] }
    const cards: Card[] = JSON.parse(readFileSync(join(__dirname, '..', 'src', 'assets', 'data', 'master.json'), 'utf8'))
    const linkIn = (card: Card) => (card.rulings ?? []).flatMap(ruling => [...ruling.text.matchAll(/applink="\/card\/(\d+)"/g)])
      .map(match => Number(match[1])).find(id => id !== card.id && cards.some(other => other.id === id))
    const from = cards.find(card => !card.Set.startsWith('promo') && card.id !== answerOf().id && linkIn(card))
    const to = cards.find(card => card.id === linkIn(from))

    await openDaily(page)
    await guess(page, wrongGuesses(1)[0])
    await guess(page, from['Common name'])
    await atRest(page)
    const before = await puzzle(page)
    const places: number[] = []

    for (const [way, leave] of WAYS) {
      await rowButton(page, from['Common name']).click()
      await shownOverPuzzle(page, from['Common name'])
      await overPuzzle(page).locator(`.rulings [applink="/card/${to.id}"]`).first().click()
      await shown(page, { id: to.id, name: to['Common name'] })
      await expect(page.locator('app-daily-page')).toHaveCount(0)
      const open = await entries(page)

      await leave(page)
      await shownOverPuzzle(page, from['Common name'])
      await expect(overPuzzle(page), `the pages after ${way}`).toHaveCount(1)
      expect(await entries(page), `entries of the history after ${way}`).toBe(open)

      // And the first card is left for the puzzle as it was.
      await leave(page)
      await expect(overPuzzle(page), `the first card after ${way}, twice`).toHaveCount(0)
      const after = await puzzle(page)
      expect({ ...after, place: before.place }, `the puzzle after ${way}, twice`).toEqual(before)
      places.push(after.place)
      await expect(rowButton(page, from['Common name'])).toBeFocused()
    }
    expect(new Set(places).size, `the place of the puzzle after each way out: ${places}`).toBe(1)
  })

// ---- another card ----

test('a card reached from another card\'s page is left for that card, and that card for where it was opened from',
  async ({ page, isMobile }) => {
    await page.goto('./')
    await searchBox(page).fill(KINGFISHER.name)
    const tile = tiles(page).filter({ has: page.locator('.title', { hasText: KINGFISHER.name }) }).locator('mat-card')
    await tile.click()
    await shown(page, KINGFISHER)

    for (const [way, leave] of waysOfAPage(isMobile)) {
      // A ruling of the kingfisher's names the moorhen: the page that is open moves to it.
      await dialog(page).locator(`[applink="/card/${MOORHEN.id}"]`).first().click()
      await shown(page, MOORHEN)
      const open = await entries(page)

      await leave(page)
      await shown(page, KINGFISHER)
      await expect(pinned(page)).toHaveCount(1)
      expect(await page.evaluate(() => {
        const focus = document.activeElement
        return focus.closest('mat-dialog-container') ? 'in the page' : focus.tagName.toLowerCase()
      }), `where the focus is after ${way}`).toBe('in the page')
      expect(await entries(page), `entries of the history after ${way}`).toBe(open)
    }

    // The next step is the list the first card was opened from, with its search and its tile.
    await close(page).click()
    await expect(dialog(page)).toHaveCount(0)
    await expect.poll(() => address(page)).toBe(`?find=${encodeURIComponent(KINGFISHER.name)}`)
    await expect(searchBox(page)).toHaveValue(KINGFISHER.name)
    await expect(tile).toBeFocused()
  })

// A card of another kind: the dialog of the first closes and the page of the second opens, and on
// the way back the other way round.
test('a bird reached from a bonus card\'s dialog is left for that dialog, and the dialog for the list', async ({ page }) => {
  await page.goto('./')
  await searchBox(page).fill(ANATOMIST.name)
  const tile = tiles(page).filter({ has: page.locator('app-bonus-card') }).first().locator('mat-card')
  await tile.click()
  await expect(dialog(page)).toHaveAccessibleName(ANATOMIST.name)

  for (const [way, leave] of WAYS) {
    await dialog(page).locator(`[applink="/card/${FROM_ANATOMIST.id}"]`).first().click()
    await shown(page, FROM_ANATOMIST)
    const open = await entries(page)

    await leave(page)
    await expectPath(page, `card/${ANATOMIST.id}`)
    // The page closes and the dialog opens: for a moment both are there.
    await only(page, ANATOMIST.name, ` after ${way}`)
    await expect(cardPage(page)).toHaveCount(0)
    expect(await entries(page), `entries of the history after ${way}`).toBe(open)
  }

  await page.keyboard.press('Escape')
  await expect(dialog(page)).toHaveCount(0)
  await expect.poll(() => address(page)).toBe('?find=Anatomist')
  await expect(tile).toBeVisible()
  // Not held: the focus. After cards of two kinds it is not back on the tile, with Back either: the
  // second dialog was opened while the first was still closing and remembers nothing to go back to.
})

// ---- a visit from outside ----

// The address of a card, followed from elsewhere: the entry before it is not the site's. The page
// the test browser starts on stands for that other site.
for (const [way, leave] of WAYS.filter(([way]) => way !== 'Back')) {
  test(`a card the visit started on is left by ${way} for the list as a first visit shows it, which takes the card's place`,
    async ({ page }) => {
      await page.goto(`card/${WOODPECKER.id}`)
      await shown(page, WOODPECKER)
      const open = await entries(page)

      await leave(page)
      await expect(dialog(page)).toHaveCount(0)
      await expect.poll(() => address(page)).toBe('')
      await expect(tiles(page)).toHaveCount(18)
      await expect(searchBox(page)).toHaveValue('')
      await expect(page).toHaveTitle('Wingsearch - Wingspan cards search')
      await expect(pinned(page)).toHaveCount(0)
      // In the card's place: no entry more, so Back is what it was before the card was closed.
      expect(await entries(page), 'entries of the history').toBe(open)
      await page.goBack()
      expect(page.url(), 'where Back leads from the list').toBe('about:blank')
    })
}

test('Back on a card the visit started on does what the browser does: it leaves the site', async ({ page }) => {
  await page.goto(`card/${WOODPECKER.id}`)
  await shown(page, WOODPECKER)
  await page.goBack()
  expect(page.url()).toBe('about:blank')
})

test('a card\'s address with a view after it is left for exactly that list', async ({ page }) => {
  const VIEW = '?find=woodpecker&habitat=forest'
  const names = () => tiles(page).locator('.title').allTextContents()
  await page.goto(`./${VIEW}`)
  await expect(tiles(page).first()).toBeVisible()
  const listed = { names: await names(), birds: await birdCount(page) }
  expect(listed.names.map(name => name.trim())).toContain(WOODPECKER.name)

  await page.goto(`card/${WOODPECKER.id}${VIEW}`)
  await shown(page, WOODPECKER)
  expect(address(page)).toBe(`card/${WOODPECKER.id}${VIEW}`)
  const open = await entries(page)
  await close(page).click()
  await expect(dialog(page)).toHaveCount(0)
  await expect.poll(() => address(page)).toBe(VIEW)
  await expect(searchBox(page)).toHaveValue('woodpecker')
  expect({ names: await names(), birds: await birdCount(page) }).toEqual(listed)
  expect(await entries(page)).toBe(open)
})

// A result of a rules question opened in a tab of its own: that tab's visit starts on the card.
test('a card opened in a new tab is left for the list, and the tab it came from keeps its question', async ({
  page, context, isMobile,
}) => {
  test.skip(isMobile, 'a new tab by a held key is a desktop\'s')
  const rulings = await ask(page)
  const [tab] = await Promise.all([context.waitForEvent('page'), result(page, COWBIRD).click({ modifiers: ['ControlOrMeta'] })])
  await shown(tab, COWBIRD)
  expect(await entries(tab)).toBe(1)

  await close(tab).click()
  await expect(dialog(tab)).toHaveCount(0)
  await expectPath(tab, '')
  await expect(tiles(tab)).toHaveCount(18)
  expect(await entries(tab), 'entries of the new tab\'s history').toBe(1)
  await tab.close()
  await expectQuestion(page, rulings)
})

// A step that was made on a card opened from outside is the site's: the second card is left for
// the first, and the first, which the visit started on, for the list.
test('from a card the visit started on to a second card and out again: the first card, then the list', async ({ page }) => {
  await page.goto(`card/${KINGFISHER.id}`)
  await shown(page, KINGFISHER)
  const open = await entries(page)
  await dialog(page).locator(`[applink="/card/${MOORHEN.id}"]`).first().click()
  await shown(page, MOORHEN)

  await close(page).click()
  await shown(page, KINGFISHER)
  expect(await entries(page)).toBe(open + 1)
  await close(page).click()
  await expect(dialog(page)).toHaveCount(0)
  await expectPath(page, '')
  await expect(tiles(page)).toHaveCount(18)
  await page.goBack()
  expect(page.url()).toBe('about:blank')
})

// ---- a page that was loaded again ----

// Where a card was opened from is kept with its entry of the history, by the browser, so a card
// that is loaded again still knows. The page behind it is drawn anew: the list at the top with its
// search, the question with its rulings, the puzzle with its result.
test('a card that is loaded again is still left for where it was opened from: the list with its search', async ({ page }) => {
  await page.goto('./')
  await searchBox(page).fill(KINGFISHER.name)
  const tile = tiles(page).filter({ has: page.locator('.title', { hasText: KINGFISHER.name }) }).locator('mat-card')
  for (const [way, leave] of WAYS) {
    await tile.click()
    await shown(page, KINGFISHER)
    await page.reload()
    await shown(page, KINGFISHER)
    const open = await entries(page)

    await leave(page)
    await expect(dialog(page), `the card after ${way}`).toHaveCount(0)
    await expect.poll(() => address(page), { message: `the address after ${way}` }).toBe(`?find=${encodeURIComponent(KINGFISHER.name)}`)
    await expect(searchBox(page)).toHaveValue(KINGFISHER.name)
    await expect(tile).toBeVisible()
    await expect(tiles(page)).toHaveCount(1)
    expect(await entries(page), `entries of the history after ${way}`).toBe(open)
  }
  // No trap here either.
  await page.goBack()
  await expect(dialog(page)).toHaveCount(0)
  await expect.poll(() => address(page)).toBe('')
})

test('a card that is loaded again is still left for the rules question it was opened from', async ({ page }) => {
  const rulings = await ask(page)
  for (const [way, leave] of WAYS) {
    await result(page, COWBIRD).click()
    await shown(page, COWBIRD)
    await page.reload()
    await shown(page, COWBIRD)
    const open = await entries(page)

    await leave(page)
    await expectQuestion(page, rulings)
    expect(await entries(page), `entries of the history after ${way}`).toBe(open)
  }
})

// The page that is loaded again draws the puzzle anew under the card, at its top, and that is where
// the puzzle is when the card is left, by each of the three alike.
test('a card over the puzzle that is loaded again is still left for the puzzle and its guesses', async ({ page }) => {
  await openDaily(page)
  const guesses = wrongGuesses(2)
  for (const name of guesses) await guess(page, name)
  await atRest(page)
  const before = await puzzle(page)
  const places: number[] = []
  for (const [way, leave] of WAYS) {
    await rowButton(page, guesses[0]).click()
    await shownOverPuzzle(page, guesses[0])
    const open = await entries(page)
    const at = await entryAt(page)
    await page.reload()
    await shownOverPuzzle(page, guesses[0])

    await leave(page)
    await expect(overPuzzle(page), `the card after ${way}`).toHaveCount(0)
    await expect(rows(page)).toHaveCount(2)
    expect(await entryAt(page), `the entry the browser is on after ${way}`).toBe(at - 1)
    const after = await puzzle(page)
    expect({ ...after, place: before.place }, `the puzzle after ${way}`).toEqual(before)
    places.push(after.place)
    expect(await entries(page), `entries of the history after ${way}`).toBe(open)
  }
  expect(new Set(places).size, `the place of the puzzle after each way out: ${places}`).toBe(1)
})

// ---- one wish, one step ----

// A step from the second of two cards ends at the first, whose cross stands in the same place and
// has the keyboard where the second's had it. What comes then and is still the wish the first press
// was must go no further: the second press of a double press, the repeats of a key that is held.
// Each of them comes here as it comes from a person, after the first has led to the first card: a
// second press that comes sooner is one the service leaves out anyway, while its step is under way.

/** The second of two cards, each opened on the site: the list, the kingfisher from it, the moorhen from a ruling of the kingfisher's. */
async function twoCardsDeep(page: Page) {
  await page.goto('./')
  await searchBox(page).fill(KINGFISHER.name)
  await tiles(page).filter({ has: page.locator('.title', { hasText: KINGFISHER.name }) }).locator('mat-card').click()
  await shown(page, KINGFISHER)
  await dialog(page).locator(`[applink="/card/${MOORHEN.id}"]`).first().click()
  await shown(page, MOORHEN)
}

/** The first of the two cards is open, and still is a moment later. */
async function stays(page: Page) {
  await shown(page, KINGFISHER)
  await page.waitForTimeout(400)
  await shown(page, KINGFISHER)
}

/** The list the two cards were opened over. */
async function theList(page: Page) {
  await expect(dialog(page)).toHaveCount(0)
  await expect.poll(() => address(page)).toBe(`?find=${encodeURIComponent(KINGFISHER.name)}`)
}

/**
 * One press at a place, counted as a browser counts it: 1 for a press of its own, 2 for the second
 * press of a double press. (Asked for a click with a count of 2, the test browser makes both
 * presses of the pair, one straight after the other.)
 */
async function press(page: Page, at: { x: number, y: number }, count = 1) {
  await page.mouse.move(at.x, at.y)
  await page.mouse.down({ clickCount: count })
  await page.mouse.up({ clickCount: count })
}

test('the second press of a double press of the cross is no step of its own', async ({ page }) => {
  await twoCardsDeep(page)
  const cross = await close(page).boundingBox()
  const middle = { x: cross.x + cross.width / 2, y: cross.y + cross.height / 2 }

  await press(page, middle)
  await shown(page, KINGFISHER)
  // The pair's second press, on the first card's cross, with no step under way that could swallow it.
  await press(page, middle, 2)
  await stays(page)
  // It was on the cross: a press of its own at the same place is a step, to the list.
  await press(page, middle)
  await theList(page)
})

test('an Escape that is held is one step', async ({ page }) => {
  await twoCardsDeep(page)
  await page.keyboard.down('Escape')
  await shown(page, KINGFISHER)
  // The key is still down, and repeats.
  await page.keyboard.down('Escape')
  await page.keyboard.down('Escape')
  await page.keyboard.up('Escape')
  await stays(page)
  await page.keyboard.press('Escape')
  await theList(page)
})

// A browser clicks the button that has the keyboard at every repeat of Enter, and such a click says
// nothing of the key it came from. An Enter that pressed the cross presses nothing else while it is
// held: not the cross of the card before, which has the keyboard after the step.
test('Enter that is held on the cross is one step', async ({ page }) => {
  await twoCardsDeep(page)
  await close(page).focus()
  await page.keyboard.down('Enter')
  await shown(page, KINGFISHER)
  await expect(close(page), 'the cross of the first card').toBeFocused()
  await page.keyboard.down('Enter')
  await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
  await stays(page)
  await page.keyboard.press('Enter')
  await theList(page)
})

// A browser clicks at Enter with Shift held as it does at Enter alone. Shift can be let go first,
// and Enter still repeats then.
test('Enter that is held with Shift on the cross is one step, also once Shift is let go before it', async ({ page }) => {
  await twoCardsDeep(page)
  await close(page).focus()
  await page.keyboard.down('Shift')
  await page.keyboard.down('Enter')
  await shown(page, KINGFISHER)
  await expect(close(page), 'the cross of the first card').toBeFocused()
  await page.keyboard.down('Enter')
  await page.keyboard.up('Shift')
  await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
  await stays(page)
  await page.keyboard.press('Enter')
  await theList(page)
})

/** A key held for a second, as a keyboard set fast sends it: down, a repeat every 40 ms, and let go. */
async function held(page: Page, key: string) {
  await page.keyboard.down(key)
  for (let repeat = 0; repeat < 25; repeat++) {
    await page.waitForTimeout(40)
    await page.keyboard.down(key)
  }
  await page.keyboard.up(key)
}

// A bonus card's dialog has no bar: its cross is in its corner, and has the same rule. From the
// second of two bonus cards the dialog stays and shows the first, with the keyboard on the same
// cross, where the repeats of the key land.
test('Enter that is held on the cross of a bonus card\'s dialog is one step: to the bonus card before it', async ({ page }) => {
  await page.goto('./')
  await searchBox(page).fill(BANDER.name)
  await tiles(page).getByRole('button', { name: BANDER.name, exact: true }).click()
  await only(page, BANDER.name)
  await dialog(page).locator(`[applink="/card/${FROM_BANDER.id}"]`).first().click()
  await expectPath(page, `card/${FROM_BANDER.id}`)
  await only(page, FROM_BANDER.name)

  await close(page).focus()
  await held(page, 'Enter')
  for (const when of ['', ' a moment later']) {
    await expectPath(page, `card/${BANDER.id}`)
    await only(page, BANDER.name, when)
    await page.waitForTimeout(400)
  }
  // Let go and pressed again, the key is a step: to the list.
  await expect(close(page), 'the dialog\'s cross').toBeFocused()
  await page.keyboard.press('Enter')
  await expect(dialog(page)).toHaveCount(0)
  await expect.poll(() => address(page)).toBe(`?find=${encodeURIComponent(BANDER.name)}`)
})

// From a bonus card that was reached from a bird's page the dialog closes and the page opens again.
// The dialog is in the document, with the keyboard on its cross, until it has faded out: a repeat
// of the key that comes meanwhile pressed the cross once more, and the visitor was at the list.
// The moment is short, and how soon a keyboard repeats is its owner's setting. So the page itself
// also sends a repeat of the key at the moment the dialog begins to close, to what has the keyboard
// then, and the test reads whether that one was cancelled: a browser clicks at one that is not.
test('Enter that is held on the cross of a bonus card reached from a bird\'s page is one step: to that page', async ({ page }) => {
  await page.goto('./')
  await searchBox(page).fill(CROW.name)
  await tiles(page).filter({ has: page.locator('.title', { hasText: CROW.name }) }).locator('mat-card').click()
  await shown(page, CROW)
  await dialog(page).locator(`[applink="/card/${FROM_CROW.id}"]`).first().click()
  await expectPath(page, `card/${FROM_CROW.id}`)
  await only(page, FROM_CROW.name)

  await close(page).focus()
  await page.evaluate(() => {
    const closing = document.querySelector('mat-dialog-container')
    new MutationObserver((_, watcher) => {
      if (!closing.classList.contains('mdc-dialog--closing'))
        return
      watcher.disconnect()
      const on = document.activeElement
      const repeat = new KeyboardEvent('keydown', { key: 'Enter', repeat: true, bubbles: true, cancelable: true })
      on.dispatchEvent(repeat)
      Object.assign(window, {
        repeatWhileClosing: { on: on.getAttribute('aria-label'), ofTheDialog: closing.contains(on), cancelled: repeat.defaultPrevented },
      })
    }).observe(closing, { attributeFilter: ['class'] })
  })
  await held(page, 'Enter')
  await shown(page, CROW)
  expect(await page.evaluate(() => (window as unknown as { repeatWhileClosing: unknown }).repeatWhileClosing),
    'a repeat of the key that comes while the dialog closes').toEqual({ on: 'Close', ofTheDialog: true, cancelled: true })
  await page.waitForTimeout(400)
  await shown(page, CROW)
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toHaveCount(0)
  await expect.poll(() => address(page)).toBe(`?find=${encodeURIComponent(CROW.name)}`)
})

// And not the button the card was opened with. Over the puzzle that is a real button, the one of
// the guess's row, and it has the keyboard again when the card is left: the repeats of the Enter
// that left the card opened the card again.
test('Enter that is held on the cross of a card over the puzzle does not open the card again from the row it gives the keyboard back to',
  async ({ page }) => {
    await openDaily(page)
    const [bird] = wrongGuesses(1)
    await guess(page, bird)
    await atRest(page)
    await rowButton(page, bird).click()
    await shownOverPuzzle(page, bird)
    const at = await entryAt(page)

    await close(page).focus()
    await page.keyboard.down('Enter')
    await expect(overPuzzle(page)).toHaveCount(0)
    await expect(rowButton(page, bird)).toBeFocused()
    // The key is still down, and repeats on the row's button.
    await page.keyboard.down('Enter')
    await page.keyboard.down('Enter')
    await page.keyboard.up('Enter')
    await page.waitForTimeout(400)
    await expect(overPuzzle(page)).toHaveCount(0)
    expect(await entryAt(page), 'the entry the browser is on').toBe(at - 1)
    // Let go and pressed again, the key opens the card as it always did.
    await page.keyboard.press('Enter')
    await shownOverPuzzle(page, bird)
  })

// Space clicks a button once, when the key is let go, however long it was down.
test('Space that is held on the cross is one step', async ({ page }) => {
  await twoCardsDeep(page)
  await close(page).focus()
  await page.keyboard.down('Space')
  await page.keyboard.down('Space')
  await page.keyboard.down('Space')
  await page.keyboard.up('Space')
  await stays(page)
  await expect(close(page), 'the cross of the first card').toBeFocused()
  await page.keyboard.press('Space')
  await theList(page)
})
