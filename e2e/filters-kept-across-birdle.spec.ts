import { Locator, Page } from '@playwright/test'
import { FILTERS_BESIDE } from '../src/app/search/filters-beside'
import { counted, leave } from './count-stand-in'
import { ZONE, at, birdleDoor, cardsDoor, guess, helpSheet, rows, settled, stored, wrongGuesses } from './daily'
import { device } from './device'
import { group, groupSays, setChips, step, tile } from './filter-controls'
import { test, expect, expectPath, filtersButton, filtersOpen, firstPage, openFilters, searchBox, showList, tiles } from './fixtures'

// The list comes back as it was left after a visit to Birdle (since December 2026).
//
// A visitor who has searched and filtered the list goes to Birdle by its door in the band and comes
// back by the door "Cards" or, where the band holds it, by the link with the site's name. Until now
// both led to the plain list, and only the browser's Back showed the list as it was left. Now the
// list they come back to is the list they left: the search, every filter, the sets and the language
// of that view, the cards that were drawn, the place on the page, and the filters shown or hidden.
//
// Birdle's address stays plain. What was left is kept on the puzzle's own entry of the browser's
// history (src/app/browser-history.ts), so it is there after a reload of the puzzle, is gone with
// the tab, and is nothing new on the visitor's device. The list's address says the view again once
// the list is shown. Back and Forward show every entry's own view, as before; an address shows what
// it asks for; and a puzzle that no list was left for leads to the plain list at its top.
// (An entry that Back or Forward reaches from the puzzle, and that shows the view the puzzle's entry
// keeps, stands at the place that entry keeps as well, and a finger's drag is a door:
// swipe-birdle.spec.ts.)
//
// What "as it was left" is read by: the address's query, the search field, the tiles and steps
// that are pressed, the chips of what is set, the line that counts the cards and the names of the
// first cards. And "at its place": how many cards are drawn, which card stands first in the window
// and how far from the window's top, and whether the filters are shown. Both are read in the page
// at the press that leaves the list, before anything hears the press: a door of the band is at the
// page's top, so that is where a visitor leaves the list from by it. In a window from 1024px wide
// the head is thin down the list and the band's doors are not shown there, so a story that leaves
// by the band's door has the page at its top for the press; from 1240px the thin head has Birdle's
// door in the search row, which leaves the list from where it stands, and the first story of the
// place presses that one. One story leaves the list from far down, by a click that a script hands
// the band's door and that moves nothing: the place far down is held for whatever leaves the list
// from there.

test.use(ZONE)

/** From this width of window the band holds the site's name, a link to the list. */
const NAME_FROM = 1024
const home = (page: Page) => page.locator('app-site-band a.home')
/** Birdle's door as a visitor finds it on the list: the band's, or its twin in the search row while the head is thin. */
const doorShown = (page: Page) => page.locator('app-site-band, app-thin-head').locator('nav.doors > app-daily-link > a:visible')

interface Read {
  query: string, field: string | null, pressed: string[], chips: string[], count: string, cards: string[],
  drawn: number, rulings: number, first: string | null, top: number | null, shown: boolean, y: number,
}
type Reader = Window & { readTheList(): Read, listWasLeft(read: Read): void }

/** What the list shows and where it stands, read in the page. */
function readTheList(): Read {
  const text = (element: Element | null) => (element?.textContent ?? '').trim().replace(/\s+/g, ' ')
  const name = (tile: Element) => tile.querySelector('[aria-label]')?.getAttribute('aria-label') ?? text(tile)
  const all = [...document.querySelectorAll('.card-grid .card-tile')]
  // The search row stays at the window's top: a card stands in the window from the row's foot down.
  const row = document.querySelector('app-search .fieldrow')?.getBoundingClientRect()
  const from = row && row.top <= 1 ? row.bottom : 0
  const first = all.find(tile => tile.getBoundingClientRect().bottom > from + 1)
  return {
    query: location.search,
    field: document.querySelector<HTMLInputElement>('app-search .perch input')?.value ?? null,
    pressed: [...document.querySelectorAll('app-search .filters-form button[aria-pressed="true"]')]
      .map(button => button.getAttribute('aria-label') || text(button)),
    chips: [...document.querySelectorAll('app-search .found app-filter-chips button.tag')].map(chip => chip.getAttribute('aria-label')),
    count: text(document.querySelector('h1.count')),
    cards: all.slice(0, 18).map(name),
    drawn: all.length,
    rulings: document.querySelectorAll('.card-grid .ruling-tile').length,
    first: first ? name(first) : null,
    top: first ? Math.round(first.getBoundingClientRect().top) : null,
    shown: document.querySelector('app-search .found .filters-toggle')?.getAttribute('aria-expanded') === 'true',
    y: Math.round(scrollY),
  }
}

/** The part of a reading that says what the list shows. */
const view = ({ query, field, pressed, chips, count, cards }: Read) => ({ query, field, pressed, chips, count, cards })
/**
 * The part of a reading that says where the list stands: the first card's distance from the window's top is held apart, to 8px.
 * `rulings` are the rulings a list draws among its cards where it shows them: they stand before the cards and are no tiles.
 */
const place = ({ drawn, rulings, first, shown }: Read) => ({ drawn, rulings, first, shown })

/** What the test reads the list with, in every page of the tab: before the page is opened. */
async function reads(page: Page): Promise<{ left: Read | null }> {
  const noted: { left: Read | null } = { left: null }
  await page.exposeFunction('listWasLeft', (read: Read) => { noted.left = read })
  await page.addInitScript(`window.readTheList = ${readTheList.toString()}`)
  return noted
}

const read = (page: Page) => page.evaluate(() => (window as unknown as Reader).readTheList())

/** The page's next pass, in which it draws what was done to it: two frames, which that pass comes before. */
const pass = (page: Page) => page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))

/** The list rests: a pass of the page has changed nothing of what the test reads of it. */
async function rests(page: Page) {
  let before = JSON.stringify(await read(page))
  await expect.poll(async () => {
    await pass(page)
    const now = JSON.stringify(await read(page))
    const same = now === before
    before = now
    return same
  }, 'the list is drawn as it stands: a pass of the page changes nothing of it').toBe(true)
}

/** The list is as `left` says: what it shows, where it stands, and nothing open over it. */
async function asLeft(page: Page, left: Read, where: string) {
  await expect.poll(async () => view(await read(page)), `${where}: what the list shows`).toEqual(view(left))
  await expect.poll(async () => place(await read(page)), `${where}: how many cards and rulings are drawn, the first card in the window and the filters`)
    .toEqual(place(left))
  if (left.top !== null)
    await expect.poll(async () => Math.abs((await read(page)).top - left.top), `${where}: how far the first card stands from where it stood, in px`)
      .toBeLessThanOrEqual(8)
  await expect(page.locator('.card-page')).toHaveCount(0)
  await expect(page.locator('app-daily-page')).toHaveCount(0)
}

/** The plain list at its top, as a list that is drawn anew has it at this size. */
async function plainAtItsTop(page: Page, where: string) {
  await expectPath(page, '')
  await expect(tiles(page), `${where}: the first page of the whole list`).toHaveCount(firstPage(page))
  expect(new URL(page.url()).search, `${where}: the address's query`).toBe('')
  await expect(searchBox(page), where).toHaveValue('')
  await expect(setChips(page), `${where}: the chips of what is set`).toHaveCount(0)
  await expect.poll(async () => (await read(page)).y, `${where}: where the page stands`).toBe(0)
  expect(await filtersOpen(page), `${where}: the filters, as a newly drawn list has them at this size`).toBe(page.viewportSize().width >= FILTERS_BESIDE)
}

/** A search typed and four filters pressed, as a visitor does it: a habitat, a nest, a step of the eggs and a bonus card. */
async function searchedAndFiltered(page: Page) {
  await searchBox(page).click()
  await page.keyboard.type('e')
  await expect(page).toHaveURL(/[?&]find=e(&|$)/)
  await openFilters(page)
  await tile(page, 'wetland birds').click()
  await expect(tile(page, 'wetland birds')).toHaveAttribute('aria-pressed', 'true')
  await tile(page, 'platform nest').click()
  await expect(tile(page, 'platform nest')).toHaveAttribute('aria-pressed', 'true')
  await step(page, 'eggs', 2).click()
  await expect(step(page, 'eggs', 2)).toHaveAttribute('aria-pressed', 'true')
  // The field's own label lies over the empty field: a press lands on it and hands the field the keyboard.
  await group(page, 'bonus').locator('mat-form-field label').click()
  await page.keyboard.type('Fishery')
  // The list of suggestions takes a press once it is drawn with the one card left and that card is marked.
  const suggestions = page.locator('mat-option.bonus-card-option')
  await expect(suggestions).toHaveCount(1)
  await expect(suggestions).toContainText('Fishery Manager')
  await expect(page.locator('mat-option.mat-mdc-option-active')).toHaveCount(1)
  await suggestions.click()
  await expect(groupSays(page, 'bonus')).toContainText('Fishery Manager')
  await showList(page)
  await expect(setChips(page)).toHaveCount(4)
  await expect(page).toHaveURL(/find=e&habitat=wetland&nest=platform&eggs=2&bonus=\d+$/)
}

/** The puzzle's page is drawn, at the plain address, and the sheet a newcomer is shown is closed. */
async function onThePuzzle(page: Page) {
  await expectPath(page, 'birdle')
  await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
  expect(new URL(page.url()).search, 'the puzzle\'s address has no query').toBe('')
  await settled(page)
  // By Escape, one of the sheet's ways out, whatever language its button is in.
  if (await helpSheet(page).evaluate((sheet: HTMLDialogElement) => sheet.open)) await page.keyboard.press('Escape')
  await expect(helpSheet(page)).toBeHidden()
}

/**
 * Leaves the list for the puzzle by a press on `door`, and says what the list showed and where it
 * stood at that press. `how`: a pointer's press, which brings the page to the door first; or a
 * click handed to the door by a script, which leaves the page where it stands.
 */
async function leaveBy(page: Page, noted: { left: Read | null }, door: Locator, how: 'a pointer' | 'a script' = 'a pointer'): Promise<Read> {
  // What is read at the press is the list as it is drawn, so the list has drawn what was done to it.
  await rests(page)
  // A door of the band is come to at the page's top. In a window from 1024px wide the head is thin
  // down the list and the band's doors are not shown there, so the page is brought to its top and the
  // head has come to its tall form before the press. A press used to bring the page there by itself,
  // and does in a narrower window.
  if (how === 'a pointer' && page.viewportSize().width >= NAME_FROM) {
    await page.evaluate(() => window.scrollTo(0, 0))
    await expect(page.locator('app-site-band header.band'), 'at the page\'s top the head is tall').toHaveAttribute('data-head', 'tall')
    await rests(page)
  }
  noted.left = null
  await page.evaluate(() => window.addEventListener('click', () => {
    const reader = window as unknown as Reader
    reader.listWasLeft(reader.readTheList())
  }, { capture: true, once: true }))
  if (how === 'a pointer') await door.click()
  else await door.dispatchEvent('click')
  await onThePuzzle(page)
  await expect.poll(() => noted.left, 'what the list showed at the press that left it').not.toBeNull()
  return noted.left
}

/** From the puzzle to the list by a door of the band. */
async function backBy(page: Page, door: Locator) {
  await door.click()
  await expectPath(page, '')
  await expect(page.locator('app-search')).toHaveCount(1)
}

/** Everything a list draws: its cards, and its rulings where it shows them. */
const drawnOf = (page: Page) => page.locator('.card-grid .card-tile, .card-grid .ruling-tile')

/**
 * Down the list until at least `cards` cards are drawn, and then to a place far down it where a
 * list rests. The scrolls are a script's, each to the page's end, where the list takes its next
 * cards, and each is followed by what it brings (a page of a list that shows its rulings can be
 * rulings alone): a wheel's scroll arrives after the wheel's event, and cards that are still on
 * their way when the list is left are in the list's count and not on the page.
 */
async function scrollDownTo(page: Page, cards: number) {
  while (await tiles(page).count() < cards) {
    const drawn = await drawnOf(page).count()
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await expect(drawnOf(page), 'a scroll to the page\'s end brings the list\'s next cards').not.toHaveCount(drawn)
  }
  await farDown(page)
}

/**
 * To a place far down the list where the list rests: the window's foot six tenths of the way down
 * the list. The list takes its next cards at a scroll that leaves less than three tenths of its
 * length under the window's foot (the `infiniteScrollDistance` of its template), so it takes none
 * there, when it is left or when it comes back.
 */
async function farDown(page: Page) {
  const y = await page.evaluate(() => {
    const end = document.querySelector('app-display .list-edge').getBoundingClientRect().top + scrollY
    const to = Math.round(0.6 * end - innerHeight)
    window.scrollTo(0, to)
    return to
  })
  await expect.poll(() => page.evaluate(() => Math.round(scrollY)), 'the page far down the list').toBe(y)
}

test('by "Cards": a search typed and four filters pressed, to Birdle by its door and back, and the list is as it was left, with one entry more', async ({ page }) => {
  const noted = await reads(page)
  await page.clock.install({ time: at() })
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await searchedAndFiltered(page)
  const entries = await page.evaluate(() => history.length)

  const left = await leaveBy(page, noted, birdleDoor(page))
  expect(left.query, 'the list\'s address as it was left').toMatch(/^\?find=e&habitat=wetland&nest=platform&eggs=2&bonus=\d+$/)
  expect(left.chips, 'the chips of what was set').toHaveLength(4)
  expect(left.y, 'the page stood at its top: the door is in the band').toBe(0)
  expect(await page.evaluate(() => history.length), 'the puzzle is one entry more').toBe(entries + 1)

  await backBy(page, cardsDoor(page))
  await asLeft(page, left, 'after "Cards"')
  expect((await read(page)).y, 'the list was left at its top, and is at its top').toBe(0)
  expect(await page.evaluate(() => history.length), 'the list is one entry more').toBe(entries + 2)
  await expect(cardsDoor(page)).toHaveAttribute('aria-current', 'page')
})

test('a view from a link, with sets and a language that are not the visitor\'s own, comes back in that language, and no cookie is written; after a reload on Birdle too', async (
  { page, context },
) => {
  const noted = await reads(page)
  await page.clock.install({ time: at() })
  await page.goto('./?habitat=wetland&expansion=base,european&promo=uk&lang=de')
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  await expect(tiles(page)).toHaveCount(firstPage(page))

  const left = await leaveBy(page, noted, birdleDoor(page))
  expect(left.query).toBe('?habitat=wetland&expansion=base,european&promo=uk&lang=de')
  await backBy(page, cardsDoor(page))
  await asLeft(page, left, 'after "Cards"')
  await expect(page.locator('html'), 'the language of the page').toHaveAttribute('lang', 'de')
  await expect(page.locator('app-language-picker .language-button .name'), 'the language the picker says').toHaveText('Deutsch')
  expect(await context.cookies(), 'cookies: a link changes nothing that is kept').toEqual([])

  // After a reload the puzzle is drawn in the visitor's own language, as a puzzle that is opened by
  // its address is. The list that comes back is in the language of its view: the page asks for it.
  await birdleDoor(page).click()
  await onThePuzzle(page)
  await page.reload()
  await onThePuzzle(page)
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await backBy(page, cardsDoor(page))
  await expect(page.locator('html'), 'the language of the page, after a reload on the puzzle').toHaveAttribute('lang', 'de')
  await asLeft(page, left, 'after a reload on the puzzle and "Cards"')
  await expect(page.locator('app-language-picker .language-button .name')).toHaveText('Deutsch')
  expect(await context.cookies(), 'cookies').toEqual([])
})

test('after a reload on Birdle the list is as it was left, and the puzzle\'s entry is the one place that holds it', async ({ page, context }) => {
  const noted = await reads(page)
  await page.clock.install({ time: at() })
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await searchedAndFiltered(page)
  const left = await leaveBy(page, noted, birdleDoor(page))

  await page.reload()
  await onThePuzzle(page)
  // What is kept, and where: on the entry of the history, and nowhere a visitor's device keeps things.
  const kept = await page.evaluate(() => ({ state: history.state, session: Object.keys(sessionStorage) }))
  expect(kept.state.listLeft, 'what the puzzle\'s entry keeps of the list').toEqual({
    search: left.query, place: { y: left.y, cards: left.drawn, filters: left.shown },
  })
  expect(kept.session, 'the tab\'s own storage').toEqual([])
  expect(await context.cookies(), 'cookies').toEqual([])
  // The browser's storage holds the puzzle's own entry and nothing else. The puzzle writes that entry
  // when the browser tells it that its sheet has closed, which is after the sheet has gone from sight.
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage)), 'the browser\'s storage: the puzzle\'s own entry and nothing else')
    .toEqual(['wingsearch.daily'])
  expect(await page.evaluate(() => localStorage.getItem('wingsearch.daily')), 'the puzzle\'s own entry holds nothing of the list')
    .not.toMatch(/find|wetland|listLeft/)

  await backBy(page, cardsDoor(page))
  await asLeft(page, left, 'after a reload on the puzzle and "Cards"')
  expect(await page.evaluate(() => (history.state as Record<string, unknown>).listLeft), 'the list\'s own entry keeps nothing of it').toBeUndefined()
})

test('by the site\'s name, where the band holds it, the list is as it was left', async ({ page }) => {
  const noted = await reads(page)
  await page.clock.install({ time: at() })
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await searchedAndFiltered(page)
  const left = await leaveBy(page, noted, birdleDoor(page))

  if (page.viewportSize().width < NAME_FROM) {
    // A window narrower than 1024px has no such link: "Cards" is the one door.
    await expect(home(page)).toBeHidden()
    return
  }
  await backBy(page, home(page))
  await asLeft(page, left, 'after the link with the site\'s name')
})

test('Back and Forward are as before: Back from the list that a door led to shows the puzzle as it was left, and Back again the list\'s first entry', async ({ page }) => {
  const noted = await reads(page)
  await page.clock.install({ time: at() })
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await searchedAndFiltered(page)
  const left = await leaveBy(page, noted, birdleDoor(page))
  const guessed = wrongGuesses(1)
  await guess(page, guessed[0])
  const game = await stored(page)
  await backBy(page, cardsDoor(page))
  await expect(tiles(page).first()).toBeVisible()

  await page.goBack()
  await onThePuzzle(page)
  await expect(rows(page).locator('.name')).toHaveText(guessed)
  expect(await stored(page), 'the game as the browser keeps it').toBe(game)
  await page.goBack()
  await expectPath(page, '')
  await expect.poll(async () => view(await read(page)), 'the list\'s first entry').toEqual(view(left))
  await page.goForward()
  await onThePuzzle(page)
  await expect(rows(page)).toHaveCount(1)
})

test('Forward to the list that came back shows it with the view it was given, and a filter changed there is one step that Back undoes', async ({ page }) => {
  const noted = await reads(page)
  await page.clock.install({ time: at() })
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await searchedAndFiltered(page)
  const left = await leaveBy(page, noted, birdleDoor(page))
  await guess(page, wrongGuesses(1)[0])
  await backBy(page, cardsDoor(page))
  await asLeft(page, left, 'after "Cards"')

  // Back twice and Forward twice: the list's first entry, the puzzle, and the list's second entry with the same view.
  await page.goBack()
  await onThePuzzle(page)
  await page.goBack()
  await expectPath(page, '')
  await expect.poll(async () => view(await read(page)), 'the list\'s first entry').toEqual(view(left))
  await page.goForward()
  await onThePuzzle(page)
  await page.goForward()
  await expectPath(page, '')
  await expect.poll(async () => view(await read(page)), 'the list\'s second entry').toEqual(view(left))

  // A filter changed there is one step, which Back undoes; and Back from there shows the puzzle, not another entry's view.
  await openFilters(page)
  await step(page, 'eggs', 2).click()
  await expect(step(page, 'eggs', 2)).toHaveAttribute('aria-pressed', 'false')
  await showList(page)
  await expect(setChips(page)).toHaveCount(3)
  await expect(page).toHaveURL(/nest=platform&bonus=\d+$/)
  expect((await read(page)).count, 'the list without the step of the eggs').not.toBe(left.count)
  await page.goBack()
  await expect.poll(async () => view(await read(page)), 'Back from the filter: the view that came back').toEqual(view(left))
  await page.goBack()
  await onThePuzzle(page)
  await expect(rows(page)).toHaveCount(1)
  await page.goBack()
  await expectPath(page, '')
  await expect.poll(async () => view(await read(page)), 'the list\'s first entry again').toEqual(view(left))
})

test('where two lists were left, a door shows the one its puzzle\'s entry was reached with, and Back shows every entry\'s own', async ({ page }) => {
  const noted = await reads(page)
  await page.clock.install({ time: at() })
  await page.goto('./?habitat=wetland')
  await expect(tiles(page)).toHaveCount(firstPage(page))

  // The first list, the puzzle, and back by "Cards".
  const first = await leaveBy(page, noted, birdleDoor(page))
  await backBy(page, cardsDoor(page))
  await asLeft(page, first, 'after "Cards"')

  // A filter more, which is an entry more, and the puzzle again: its new entry is given the second list.
  await openFilters(page)
  await tile(page, 'platform nest').click()
  await expect(tile(page, 'platform nest')).toHaveAttribute('aria-pressed', 'true')
  await showList(page)
  await expect(setChips(page)).toHaveCount(2)
  const second = await leaveBy(page, noted, birdleDoor(page))
  expect(second.query, 'the second list\'s address').toBe('?habitat=wetland&nest=platform')
  expect(second.count, 'the second list is another list').not.toBe(first.count)

  // Back to the second list, to the first list as "Cards" wrote it, and to the first puzzle.
  await page.goBack()
  await expectPath(page, '')
  await expect.poll(async () => view(await read(page)), 'Back from the second puzzle: the second list').toEqual(view(second))
  await page.goBack()
  await expect.poll(async () => view(await read(page)), 'Back again: the first list').toEqual(view(first))
  await page.goBack()
  await onThePuzzle(page)

  // "Cards" on the first puzzle: the list that was left for it, not the list that was left last.
  await backBy(page, cardsDoor(page))
  await asLeft(page, first, 'after "Cards" on the first puzzle')

  // And Back from the first puzzle is its own entry's list, the first.
  await page.goBack()
  await onThePuzzle(page)
  await page.goBack()
  await expectPath(page, '')
  await expect.poll(async () => view(await read(page)), 'Back from the first puzzle: the first list').toEqual(view(first))
})

test('a link with a query wins over a view that was left, and a puzzle that is opened anew by its address leads to the plain list', async ({ page }) => {
  const noted = await reads(page)
  await page.clock.install({ time: at() })
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await searchedAndFiltered(page)
  await leaveBy(page, noted, birdleDoor(page))

  // In the tab that left a view for the puzzle: the list by an address with another query.
  await page.goto('./?find=owl')
  await expect(searchBox(page)).toHaveValue('owl')
  await expect(page).toHaveURL(/\/wingsearch\/\?find=owl$/)
  await expect(setChips(page), 'nothing of the view that was left').toHaveCount(0)
  const owls = await read(page)
  expect(owls.pressed.filter(name => /wetland|platform|2 eggs/.test(name)), 'tiles and steps of the view that was left').toEqual([])
  expect(owls.y, 'a link\'s view is at its top').toBe(0)

  // The puzzle by its plain address, a new entry that no list was left for: "Cards" leads to the plain list.
  await page.goto('./birdle')
  await onThePuzzle(page)
  expect(await page.evaluate(() => history.state?.listLeft), 'what the new entry keeps of a list').toBeUndefined()
  await backBy(page, cardsDoor(page))
  await plainAtItsTop(page, 'after a puzzle that was opened by its address')
})

test('a new page view on Birdle leads to the plain list at its top', async ({ page }) => {
  await reads(page)
  await page.clock.install({ time: at() })
  await page.goto('./birdle')
  await onThePuzzle(page)
  await backBy(page, cardsDoor(page))
  await plainAtItsTop(page, 'after a puzzle that a browser that holds nothing opened')
  await expect(page.locator('.card-page')).toHaveCount(0)
})

test('the list\'s address says the view that came back: a reload shows it again, and so does the address in a second browser that holds nothing', async (
  { page, browser, baseURL },
) => {
  const noted = await reads(page)
  await page.clock.install({ time: at() })
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await searchedAndFiltered(page)
  const left = await leaveBy(page, noted, birdleDoor(page))
  await backBy(page, cardsDoor(page))
  await asLeft(page, left, 'after "Cards"')
  expect(new URL(page.url()).search, 'the address of the list that came back').toBe(left.query)

  await page.reload()
  await expect.poll(async () => view(await read(page)), 'the list that came back, loaded again').toEqual(view(left))

  const context = await browser.newContext({ ...device(), baseURL })
  try {
    const second = await context.newPage()
    await reads(second)
    await second.goto(page.url())
    await expect.poll(async () => view(await read(second)), 'the address in a second browser').toEqual(view(left))
  } finally {
    await context.close()
  }
})

// Story 9 of the change, from a card over a filtered list, has no door to press: a card's page lies
// over the band and keeps the keyboard, so Birdle's door is out of reach until the card is left. The
// rule is held where no door is needed (view-address.service.spec.ts). This holds that there is none.
test('under a card\'s page Birdle\'s door takes no press and no Tab: the list is left for the puzzle from the list', async ({ page }) => {
  await page.goto('./?habitat=wetland')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await tiles(page).first().locator('.opens').click()
  await expect(page.locator('.card-page')).toBeVisible()
  await expect(page).toHaveURL(/\/card\/\d+\?habitat=wetland$/)
  const door = await birdleDoor(page).evaluate(element => {
    const box = element.getBoundingClientRect()
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
    return { takesAPress: !!hit && element.contains(hit), kept: !!element.closest('[aria-hidden="true"], [inert]') }
  })
  expect(door.takesAPress, 'a press at the middle of Birdle\'s door reaches the door').toBe(false)
  for (let presses = 0; presses < 40; presses++) {
    await page.keyboard.press('Tab')
    expect(await birdleDoor(page).evaluate(element => element === document.activeElement), `Tab ${presses + 1} is on Birdle's door`).toBe(false)
  }
})

// Under the site's published name, where alone anything is counted, with the counter answered by a
// stand-in (count-stand-in.ts): no request leaves the machine.
test('nothing is counted for the list that a door leads back to: the doors say their own names, and no name of a filter or of a search is said again', async (
  { browser, baseURL },
) => {
  const told = await counted(browser, baseURL, { more: ZONE })
  const { page } = told
  const soon = { timeout: 15_000, intervals: [200] }
  const noted = await reads(page)
  await page.clock.install({ time: at() })
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await searchedAndFiltered(page)
  // What the presses said: the search that was typed, by what it came to, and each filter by its own name
  // and, where its group has a family, by which one it was. The count sends four names a second.
  await expect.poll(() => [...told.members()].sort(), soon)
    .toEqual(['bonus-filter-1014', 'filter-habitats-wetland', 'filter-nest-platform', 'search-typed-text'])
  // In a narrow window the filters were shown for the presses and hidden after them, which is counted too.
  const narrow = page.viewportSize().width < FILTERS_BESIDE
  await expect.poll(() => [...told.controls()].sort(), soon).toEqual([
    'bonus-filter', 'filter-eggs', 'filter-habitats', 'filter-nest', ...(narrow ? ['filters-hidden', 'filters-opened'] : []), 'search-typed',
  ])
  const before = { controls: told.controls(), members: told.members(), views: told.views() }
  expect(before.views, 'the list is one screen').toEqual(['view-list'])

  await leaveBy(page, noted, birdleDoor(page))
  await expect.poll(told.controls, soon).toEqual([...before.controls, 'birdle-link'])
  await backBy(page, cardsDoor(page))
  await expect(tiles(page).first()).toBeVisible()
  await expect.poll(told.controls, soon).toEqual([...before.controls, 'birdle-link', 'birdle-to-list'])
  // A typed search is told a second after the typing has rested: the list that came back has rested that long.
  await page.clock.runFor(2500)
  expect(told.controls(), 'the names of controls after the list came back').toEqual([...before.controls, 'birdle-link', 'birdle-to-list'])
  expect(told.members(), 'which filter, and what the search came to: nothing more').toEqual(before.members)
  expect(told.views(), 'the list is one screen, counted once for a page load').toEqual(before.views)
  expect(told.cards(), 'no card is told').toEqual([])
  await leave(told)
})

test('nothing is counted for a view that an address brought either: after the doors, no name of its filters and nothing of its search', async ({ browser, baseURL }) => {
  const told = await counted(browser, baseURL, { more: ZONE })
  const { page } = told
  const soon = { timeout: 15_000, intervals: [200] }
  const noted = await reads(page)
  await page.clock.install({ time: at() })
  // Nothing of this view was pressed or typed in this page view, so the count was told none of it:
  // a name that the way back said of it would be said for the first time.
  await page.goto('./?find=e&habitat=wetland&nest=platform&eggs=2&bonus=1014')
  await expect(setChips(page)).toHaveCount(4)
  await expect.poll(told.views, soon).toEqual(['view-list'])

  await leaveBy(page, noted, birdleDoor(page))
  await expect.poll(told.controls, soon).toEqual(['birdle-link'])
  await backBy(page, cardsDoor(page))
  await expect(tiles(page).first()).toBeVisible()
  await expect.poll(told.controls, soon).toEqual(['birdle-link', 'birdle-to-list'])
  // A typed search is told a second after the typing has rested: the list that came back has rested that long.
  await page.clock.runFor(2500)
  expect(told.controls(), 'the names of controls: the two doors').toEqual(['birdle-link', 'birdle-to-list'])
  expect(told.members(), 'no filter by its name, and nothing of what the search came to').toEqual([])
  expect(told.views(), 'the list is one screen, counted once for a page load').toEqual(['view-list'])
  expect(told.cards(), 'no card is told').toEqual([])
  await leave(told)
})

test('typing goes on as a new step: a letter typed on the list that came back adds one entry, and Back from it shows the view that came back', async ({ page }) => {
  const noted = await reads(page)
  await page.clock.install({ time: at() })
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await searchedAndFiltered(page)
  const left = await leaveBy(page, noted, birdleDoor(page))
  await backBy(page, cardsDoor(page))
  await asLeft(page, left, 'after "Cards"')
  const entries = await page.evaluate(() => history.length)

  await searchBox(page).click()
  await page.keyboard.press('End')
  await page.keyboard.type('g')
  await expect(page).toHaveURL(/[?&]find=eg&/)
  expect(await page.evaluate(() => history.length), 'one entry more for the letter').toBe(entries + 1)
  await page.keyboard.type('r')
  await expect(page).toHaveURL(/[?&]find=egr&/)
  expect(await page.evaluate(() => history.length), 'the next letter is the same step').toBe(entries + 1)
  // The form writes a view into its field where the field's text has changed since the page's last
  // pass: the list of the typed text is drawn before the step back.
  await expect.poll(async () => (await read(page)).count, 'the list of the typed text is drawn').not.toBe(left.count)
  await page.goBack()
  await expect.poll(async () => view(await read(page)), 'Back from the typing').toEqual(view(left))
})

test('the bird display is as the visitor chose it on the list that a door leads back to, no card is open there, and the choice is kept as it was', async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: 'assetPack', value: 'silhouette', url: baseURL }])
  const noted = await reads(page)
  await page.clock.install({ time: at() })
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await searchedAndFiltered(page)
  const art = () => tiles(page).first().locator('.content-wrapper').first()
  await expect(art(), 'the first card, painted as the visitor chose').toHaveAttribute('style', /assets\/cards\/birds\/\d+\.webp/)
  await leaveBy(page, noted, birdleDoor(page))
  await backBy(page, cardsDoor(page))
  await expect(art(), 'the first card of the list that a door led back to').toHaveAttribute('style', /assets\/cards\/birds\/\d+\.webp/)
  await expect(page.locator('.card-page'), 'no card is open after a door').toHaveCount(0)
  expect((await context.cookies()).map(cookie => `${cookie.name}=${cookie.value}`), 'cookies').toEqual(['assetPack=silhouette'])
})

test('the place: a list that was scrolled far and left from the band comes back with every card that was drawn, where it stood; by "Cards" and by the site\'s name', async (
  { page, isMobile },
) => {
  const noted = await reads(page)
  await page.clock.install({ time: at() })
  await page.goto('./?habitat=wetland')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await scrollDownTo(page, 3 * firstPage(page))
  // Back up to the band, as a visitor comes to its doors, and not quite to the page's top. Where the
  // head has a thin form with doors it is thin there, and Birdle's door is the one in the search row.
  await page.evaluate(() => scrollTo(0, 24))
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(24)
  await expect(doorShown(page), 'one door to Birdle is shown').toHaveCount(1)
  const door = await doorShown(page).boundingBox()
  expect(door.y + door.height / 2, 'the middle of Birdle\'s door is in the window').toBeGreaterThan(0)

  // By "Cards", and by the site's name where the band holds it.
  const ways = page.viewportSize().width < NAME_FROM ? [cardsDoor(page)] : [cardsDoor(page), home(page)]
  for (const way of ways) {
    // A press at the door's middle where it stands, which moves nothing.
    await rests(page)
    noted.left = null
    await page.evaluate(() => window.addEventListener('click', () => {
      const reader = window as unknown as Reader
      reader.listWasLeft(reader.readTheList())
    }, { capture: true, once: true }))
    // The list that came back is brought to its place once it is drawn, and the head follows it there.
    if (page.viewportSize().width >= NAME_FROM)
      await expect(page.locator('app-site-band header.band'), 'the head\'s form down the list').toHaveAttribute('data-head', 'thin')
    await expect(doorShown(page), 'one door to Birdle is shown').toHaveCount(1)
    const box = await doorShown(page).boundingBox()
    if (isMobile) await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
    else await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await onThePuzzle(page)
    await expect.poll(() => page.evaluate(() => scrollY), 'Birdle\'s page opens at its top').toBe(0)
    const left = noted.left
    expect(left.y, 'where the list stood when it was left').toBe(24)
    expect(left.drawn, 'cards drawn when the list was left').toBeGreaterThanOrEqual(3 * firstPage(page))

    await backBy(page, way)
    await asLeft(page, left, 'the list that came back')
    await expect.poll(async () => (await read(page)).y, 'where the page stands').toBe(24)
  }
})

test('the place, far down: a list that is left from far down the page, by a click that moves nothing, comes back there; after a reload on Birdle too', async ({ page }) => {
  const noted = await reads(page)
  await page.clock.install({ time: at() })
  await page.goto('./?habitat=wetland')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await scrollDownTo(page, 3 * firstPage(page))

  const left = await leaveBy(page, noted, birdleDoor(page), 'a script')
  expect(left.drawn, 'cards drawn when the list was left').toBeGreaterThanOrEqual(3 * firstPage(page))
  expect(left.cards, 'a card of a later page stands first in the window').not.toContain(left.first)
  expect(left.y, 'how far down the list was left').toBeGreaterThan(1000)
  await expect.poll(() => page.evaluate(() => scrollY), 'Birdle\'s page opens at its top').toBe(0)
  await backBy(page, cardsDoor(page))
  await asLeft(page, left, 'after "Cards"')
  await expect.poll(async () => (await read(page)).y, 'where the page stands').toBe(left.y)

  // What scrolls the page with no wheel, touch, pointer or key is the visitor's as well (a screen reader that
  // moves on down the list, a find in the page): the list does not bring the page back to where it stood.
  // A script's scroll stands in for it, to the page's end, where the list takes its next cards: once they
  // are drawn, the page still stands where that scroll left it.
  const end = await page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight)
    return Math.round(scrollY)
  })
  expect(end, 'the page\'s end is further down than the place').toBeGreaterThan(left.y + 500)
  await expect(tiles(page), 'the scroll to the page\'s end brings the list\'s next cards').not.toHaveCount(left.drawn)
  await rests(page)
  expect((await read(page)).y, 'the page stays where that scroll left it').toBeGreaterThanOrEqual(end)

  // And a wheel moves the page on from there, and it stays where the wheel left it.
  const size = page.viewportSize()
  const stood = (await read(page)).y
  await page.mouse.move(size.width - 60, size.height / 2)
  await page.mouse.wheel(0, -400)
  await expect.poll(async () => (await read(page)).y, 'the page follows the wheel').toBeLessThan(stood - 100)
  await rests(page)
  expect((await read(page)).y, 'and stays where the wheel left it').toBeLessThan(stood - 100)

  // The browser's Back from the puzzle shows the list's first entry where it was left for the puzzle, as a
  // door does (since December 2026; until then that entry was drawn anew, at its top with its first cards).
  await page.goBack()
  await onThePuzzle(page)
  await page.goBack()
  await expectPath(page, '')
  await asLeft(page, left, 'after the browser\'s Back to the list\'s first entry')
  await page.goForward()
  await onThePuzzle(page)

  // The same after a reload of the puzzle: the place is kept with the view, on the puzzle's entry.
  await page.reload()
  await onThePuzzle(page)
  await backBy(page, cardsDoor(page))
  await asLeft(page, left, 'after a reload on the puzzle and "Cards"')
  await expect.poll(async () => (await read(page)).y, 'where the page stands, after a reload on the puzzle').toBe(left.y)

  // The list is the visitor's from their first press: a filter pressed there shows its result from the first
  // card, with the cards of a list that begins anew, and the page is not brought back to where the list was left.
  await openFilters(page)
  await tile(page, 'platform nest').click()
  await expect(tile(page, 'platform nest')).toHaveAttribute('aria-pressed', 'true')
  await showList(page)
  await expect(page).toHaveURL(/habitat=wetland&nest=platform$/)
  await rests(page)
  const pressed = await read(page)
  expect(pressed.drawn, 'the cards of a list that begins anew, after a filter pressed on the list that came back').toBeLessThan(left.drawn)
  expect(pressed.y, 'and the page is not brought back to where the list was left').toBeLessThan(left.y - 500)
})

test('a list that shows its rulings among the cards comes back with every ruling and every card that was drawn, where it stood; left among the rulings too', async (
  { page },
) => {
  const noted = await reads(page)
  await page.clock.install({ time: at() })
  await page.goto('./?rulings=on')
  const rulings = page.locator('.card-grid .ruling-tile')
  // The rulings stand before the cards, and the first page of such a list is rulings alone.
  await expect(rulings).toHaveCount(18)
  await expect(tiles(page)).toHaveCount(0)

  // Left among the rulings, with two more pages of them drawn and no card yet, from further down than the first page reaches.
  const firstEnds = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)
  for (const drawn of [36, 54]) {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await expect(rulings).toHaveCount(drawn)
  }
  await farDown(page)
  let left = await leaveBy(page, noted, birdleDoor(page), 'a script')
  expect({ rulings: left.rulings, cards: left.drawn }, 'what was drawn when the list was left among its rulings').toEqual({ rulings: 54, cards: 0 })
  expect(left.y, 'the list was left further down than a page of its first rulings reaches').toBeGreaterThan(firstEnds)
  await backBy(page, cardsDoor(page))
  await asLeft(page, left, 'left among its rulings, after "Cards"')
  await expect.poll(async () => (await read(page)).y, 'where the page stands').toBe(left.y)

  // On down the list, past the last ruling, until the place far down it lies among the cards.
  const amongCards = () => page.evaluate(() => {
    const end = document.querySelector('app-display .list-edge').getBoundingClientRect().top + scrollY
    const card = document.querySelector('.card-grid .card-tile')
    return !!card && 0.6 * end - innerHeight > card.getBoundingClientRect().bottom + scrollY
  })
  while (!await amongCards()) {
    const drawn = await drawnOf(page).count()
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await expect(drawnOf(page), 'a scroll to the page\'s end brings what the list draws next').not.toHaveCount(drawn)
  }
  await farDown(page)
  left = await leaveBy(page, noted, birdleDoor(page), 'a script')
  expect(left.rulings, 'every ruling was drawn when the list was left').toBeGreaterThan(54)
  expect(left.drawn, 'cards drawn when the list was left').toBeGreaterThanOrEqual(2 * firstPage(page))
  expect(left.top, 'a card stands first in the window, past the list\'s first row').toBeLessThan(page.viewportSize().height)
  expect(left.first, 'and it is not the list\'s first card').not.toBe(left.cards[0])
  await backBy(page, cardsDoor(page))
  await asLeft(page, left, 'with its rulings and its cards, after "Cards"')
  await expect.poll(async () => (await read(page)).y, 'where the page stands').toBe(left.y)
})

test('the filters come back shown or hidden as they were left, and the place holds', async ({ page }) => {
  const noted = await reads(page)
  await page.clock.install({ time: at() })
  await page.goto('./?habitat=wetland')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  const opens = page.viewportSize().width >= FILTERS_BESIDE

  // Left the other way than a list that is drawn anew has them at this size.
  await filtersButton(page).click()
  await expect(filtersButton(page)).toHaveAttribute('aria-expanded', String(!opens))
  // Hidden in a wide window, six cards stand in a row and the list makes its last row whole.
  if (opens) await expect(tiles(page)).toHaveCount(Math.ceil(firstPage(page) / 6) * 6)
  let left = await leaveBy(page, noted, birdleDoor(page))
  expect(left.shown, 'the filters when the list was left').toBe(!opens)
  await backBy(page, cardsDoor(page))
  await asLeft(page, left, 'after "Cards", with the filters left the other way')
  await expect.poll(async () => (await read(page)).y, 'where the page stands').toBe(left.y)

  // And left as a list that is drawn anew has them.
  await filtersButton(page).click()
  await expect(filtersButton(page)).toHaveAttribute('aria-expanded', String(opens))
  left = await leaveBy(page, noted, birdleDoor(page))
  expect(left.shown).toBe(opens)
  await backBy(page, cardsDoor(page))
  await asLeft(page, left, 'after "Cards", with the filters left as they open')
})

test('the place is nobody else\'s: a link\'s view, a puzzle that no list was left for and "Cards" on the list itself are at the top', async ({ page }) => {
  const noted = await reads(page)
  await page.clock.install({ time: at() })
  await page.goto('./?habitat=wetland')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await scrollDownTo(page, 3 * firstPage(page))
  const left = await leaveBy(page, noted, birdleDoor(page), 'a script')
  expect(left.y).toBeGreaterThan(1000)

  // A link with another query, in the tab that left a place.
  await page.goto('./?find=owl')
  await expect(searchBox(page)).toHaveValue('owl')
  await expect(tiles(page), 'a link\'s list has its first page').toHaveCount(firstPage(page))
  expect((await read(page)).y, 'a link\'s list is at its top').toBe(0)

  // The puzzle by its address, then "Cards": the top.
  await page.goto('./birdle')
  await onThePuzzle(page)
  await backBy(page, cardsDoor(page))
  await plainAtItsTop(page, 'after a puzzle that no list was left for')

  // "Cards" on the list itself: the page goes to its top, as before.
  await scrollDownTo(page, 2 * firstPage(page))
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(500)
  await cardsDoor(page).dispatchEvent('click')
  await expect.poll(() => page.evaluate(() => scrollY), '"Cards" on the list').toBe(0)
  await expectPath(page, '')
})
