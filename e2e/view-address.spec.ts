import { Browser, BrowserContext, Page } from '@playwright/test'
import { FAN_ART_FILTER } from '../src/app/store/fan-art-filter'
import { RULES_PAGE } from '../src/app/store/rules-page'
import { test, expect, searchBox, tiles, birdTile, openFilters, filtersOpen, showList, languageName, pickLanguage, firstPage } from './fixtures'
import { FILTERS_BESIDE } from '../src/app/search/filters-beside'
import { group, groupSays, rangeField, step, tile, tileState } from './filter-controls'
import { device } from './device'
import { workbooksAlone } from './workbook-only'

// The view in the address: the search text and every filter are kept in the query string, so a
// link shows the same list, a reload keeps it and Back undoes the last change. These walk it the
// way a player does, at both sizes, and with the guard of fixtures.ts on every page.

// Osprey: base game, wetland, platform nest, brown power, a fish to play.
const OSPREY = { id: 182, name: 'Osprey' }
// One of the cards whose rulings link to the card itself.
const AVOCET = { id: 3, name: 'American Avocet' }

const dialog = (page: Page) => page.getByRole('dialog')

/** The address without the site's own start: `?nest=bowl`, `card/182?nest=bowl`, or nothing. */
const address = (page: Page) => page.url().replace(/^.*\/wingsearch\//, '')

/** The figures on the six tiles that count the list: birds, hummingbirds, bonus cards and the three habitats. */
const figures = (page: Page) => page.locator('app-search .filters-form .stats-entry .tile-n').allTextContents().then(all => all.map(text => text.trim()))

/** The names on the cards drawn so far, in the order they are drawn. */
const names = (page: Page) => tiles(page).locator('.title').allTextContents().then(all => all.map(text => text.trim()))

/** What a visitor would compare between two windows: the figures and the cards in order. */
const list = async (page: Page) => ({ figures: await figures(page), names: await names(page) })

// A tile of the filters, by the words its name begins with: "platform nest", "fish", "brown power",
// "British Birds promo pack". Among the power colours and the nests the first press keeps the
// value that was pressed and takes the others away (filter-buttons.spec.ts); a food and a promo
// pack are each a switch of their own.
const toggle = (page: Page, name: string) => tile(page, name).click()
/** A tile that is on: a value that was picked, a food that is asked for, a pack that is in the list. */
const on = async (page: Page, name: string) => await tileState(tile(page, name)) === 1
/** The tiles of a group that are on, by their names' first words: none while the group shows everything. */
const picked = (page: Page, of: 'nest' | 'power') => group(page, of).locator('button.tile[aria-pressed="true"]')
  .evaluateAll(tiles => tiles.map(each => each.getAttribute('aria-label').replace(/, on$/, '')))
/** The steps of the eggs that are pressed, by their numbers: none while every number is in the list. */
const eggs = (page: Page) => group(page, 'eggs').locator('button.step')
  .evaluateAll(steps => steps.flatMap((each, n) => each.getAttribute('aria-pressed') === 'true' ? [n] : []))

/** The list has been drawn for the view the address names. */
async function settled(page: Page, expected: string | RegExp) {
  await expect.poll(() => address(page)).toMatch(typeof expected === 'string' ? new RegExp(`^${escape(expected)}$`) : expected)
  // The address is written inside the press or the key, and the list that goes with it is drawn in the
  // page's next pass, which comes before the second frame: what is read after this is the list of that address.
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  // In a narrow window the open filters stand in the list's place: the list is in the page, with the
  // cards of that address, and is drawn once the filters close.
  if (await filtersOpen(page) && (page.viewportSize()?.width ?? 0) < FILTERS_BESIDE) await expect(tiles(page).first()).toBeAttached()
  else await expect(tiles(page).first()).toBeVisible()
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Another browser profile with nothing stored, kept off every other host like the first. */
async function freshVisitor(browser: Browser, baseURL: string): Promise<BrowserContext> {
  const context = await browser.newContext({ ...device(), baseURL })
  await context.route(url => !url.href.startsWith(new URL(baseURL).origin), route => route.abort('blockedbyclient'))
  await workbooksAlone(context, 'de', 'fr')
  return context
}

// German and French are here for what an address carries of a language and for the names the cards print, not for
// how much of the site is translated: every visitor of these tests gets the language as its workbook
// has it (workbook-only.ts), so the tests are the same whatever a translation run has added.
test.beforeEach(({ context }) => workbooksAlone(context, 'de', 'fr'))

test('the plain address stays plain', async ({ page }) => {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await openFilters(page)

  expect(address(page)).toBe('')
  // Nothing was added to the history either: one step back leaves the site.
  await page.goBack()
  expect(page.url()).toBe('about:blank')
})

test('a filtered view survives a reload', async ({ page }) => {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  const everything = await figures(page)

  await searchBox(page).fill('heron')
  await openFilters(page)
  await toggle(page, 'platform nest')
  await toggle(page, 'fish')
  // Two eggs or more: the steps from 2 up, each pressed by itself. A run of numbers is written as its two ends.
  for (const n of [2, 3, 4, 5, 6]) await step(page, 'eggs', n).click()
  await settled(page, '?find=heron&food=fish&nest=platform&eggs=2-6')
  await showList(page)
  await expect(birdTile(page, 'Great Blue Heron')).toBeVisible()
  const filtered = await list(page)
  expect(filtered.figures).not.toEqual(everything)

  await page.reload()

  await settled(page, '?find=heron&food=fish&nest=platform&eggs=2-6')
  await showList(page)
  await expect(birdTile(page, 'Great Blue Heron')).toBeVisible()
  expect(await list(page)).toEqual(filtered)
  // The form says what the list shows.
  await expect(searchBox(page)).toHaveValue('heron')
  await openFilters(page)
  expect(await picked(page, 'nest')).toEqual(['platform nest'])
  expect(await on(page, 'fish')).toBe(true)
  expect(await eggs(page)).toEqual([2, 3, 4, 5, 6])
})

test('the address copied from one browser opens the same list in the same order in another', async ({ page, browser, baseURL }) => {
  await page.goto('./')
  await openFilters(page)
  await toggle(page, 'wild nest')
  await toggle(page, 'brown power')
  await toggle(page, 'British Birds promo pack')
  // Five points at the most: a number typed into the field of the highest.
  await rangeField(page, 'points', 'to').fill('5')
  await settled(page, '?power=brown&nest=wild&points=0-5&promo=asia,ca,europe,nz,us')
  const copied = page.url()
  const mine = await list(page)
  expect(mine.names.length).toBe(firstPage(page))

  const other = await freshVisitor(browser, baseURL)
  const theirs = await other.newPage()
  await theirs.goto(copied)

  await expect(tiles(theirs)).toHaveCount(firstPage(theirs))
  expect(theirs.url()).toBe(copied)
  expect(await list(theirs)).toEqual(mine)
  await other.close()
})

test('Back undoes the last filter and Forward puts it back', async ({ page }) => {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  const everything = await figures(page)
  await openFilters(page)

  await toggle(page, 'platform nest')
  await settled(page, '?nest=platform')
  const first = await figures(page)
  await toggle(page, 'pink power')
  await settled(page, '?power=pink&nest=platform')
  const second = await figures(page)
  expect(new Set([everything.join(), first.join(), second.join()]).size).toBe(3)

  await page.goBack()
  await settled(page, '?nest=platform')
  await expect.poll(() => figures(page)).toEqual(first)
  // Every power colour is in the list again, so none is picked, and the head of the group says
  // that it filters nothing (with no colour kept no tile is on either, and the head says "not any"); the nest is.
  await expect.poll(() => picked(page, 'power')).toEqual([])
  await expect(groupSays(page, 'power')).toHaveText('any')
  expect(await picked(page, 'nest')).toEqual(['platform nest'])

  await page.goBack()
  await settled(page, '')
  await expect.poll(() => figures(page)).toEqual(everything)
  await expect.poll(() => picked(page, 'nest')).toEqual([])
  await expect(groupSays(page, 'nest')).toHaveText('any')

  await page.goForward()
  await page.goForward()
  await settled(page, '?power=pink&nest=platform')
  await expect.poll(() => figures(page)).toEqual(second)
  await expect.poll(() => picked(page, 'power')).toEqual(['pink power'])
})

test('a search is one step back however many letters it has, and so is a typed range whichever of its two numbers is typed', async ({ page }) => {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  const everything = await figures(page)

  await searchBox(page).pressSequentially('osprey')
  await settled(page, '?find=osprey')
  await showList(page)
  await expect(birdTile(page, OSPREY.name)).toBeVisible()
  await openFilters(page)
  // The lowest and the highest number of the points, typed one after the other, and the highest typed anew.
  await rangeField(page, 'points', 'from').pressSequentially('3')
  await settled(page, '?find=osprey&points=3-9')
  await rangeField(page, 'points', 'to').pressSequentially('8')
  await settled(page, '?find=osprey&points=3-8')
  await rangeField(page, 'points', 'to').fill('7')
  await settled(page, '?find=osprey&points=3-7')

  await page.goBack()
  await settled(page, '?find=osprey')
  await expect(rangeField(page, 'points', 'from')).toHaveValue('')
  await expect(rangeField(page, 'points', 'to')).toHaveValue('')

  await page.goBack()
  await settled(page, '')
  await expect(searchBox(page)).toHaveValue('')
  await expect.poll(() => figures(page)).toEqual(everything)

  await page.goForward()
  await settled(page, '?find=osprey')
  await expect(searchBox(page)).toHaveValue('osprey')
  await showList(page)
  await expect(birdTile(page, OSPREY.name)).toBeVisible()
})

test('Back from the first view leaves the site', async ({ page }) => {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await openFilters(page)
  await toggle(page, 'ground nest')
  await settled(page, '?nest=ground')

  // One step back for the one change made...
  await page.goBack()
  await settled(page, '')
  await expect.poll(() => picked(page, 'nest')).toEqual([])
  await expect(groupSays(page, 'nest')).toHaveText('any')

  // ...and the next one is out of the site, where the visitor came from.
  await page.goBack()
  expect(page.url()).toBe('about:blank')
})

test('a card opened from a filtered list keeps the view, and closing it leaves the filtered list', async ({ page }) => {
  await page.goto('./')
  await openFilters(page)
  await toggle(page, 'fish')
  await searchBox(page).fill('osprey')
  await settled(page, '?find=osprey&food=fish')
  const filtered = await list(page)

  await showList(page)
  await birdTile(page, OSPREY.name).locator('mat-card').click()
  await expect(dialog(page).locator('.card-content .title')).toHaveText(OSPREY.name)
  await settled(page, `card/${OSPREY.id}?find=osprey&food=fish`)

  // A reload on the card: the same card over the same list.
  await page.reload()
  await expect(dialog(page).locator('.card-content .title')).toHaveText(OSPREY.name)
  await settled(page, `card/${OSPREY.id}?find=osprey&food=fish`)

  await dialog(page).getByRole('button', { name: 'Back', exact: true }).click()
  await expect(dialog(page)).toHaveCount(0)
  await settled(page, '?find=osprey&food=fish')
  expect(await list(page)).toEqual(filtered)
  await expect(searchBox(page)).toHaveValue('osprey')

  // "Back" in the bar was a step back, so the card is the entry Forward leads to. Forward and Back between
  // the list and the card, as before the view was in the address.
  await page.goForward()
  await expect(dialog(page).locator('.card-content .title')).toHaveText(OSPREY.name)
  await settled(page, `card/${OSPREY.id}?find=osprey&food=fish`)
  await page.goBack()
  await expect(dialog(page)).toHaveCount(0)
  await settled(page, '?find=osprey&food=fish')
  expect(await list(page)).toEqual(filtered)
})

test('a link to a card with a view opens the card over the filtered list', async ({ page }) => {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  const everything = await figures(page)

  await page.goto(`card/${OSPREY.id}?habitat=wetland&nest=platform`)

  await expect(dialog(page).locator('.card-content .title')).toHaveText(OSPREY.name)
  await settled(page, `card/${OSPREY.id}?habitat=wetland&nest=platform`)
  const behind = await figures(page)
  expect(behind).not.toEqual(everything)

  await dialog(page).getByRole('button', { name: 'Back', exact: true }).click()
  await expect(dialog(page)).toHaveCount(0)
  await settled(page, '?habitat=wetland&nest=platform')
  expect(await figures(page)).toEqual(behind)
  await openFilters(page)
  expect(await picked(page, 'nest')).toEqual(['platform nest'])
})

// GitHub Pages answers /card/<id> with the file card/<id>.html and status 200, and so does the
// test server (pages-server.mjs). The card's own page is what the browser gets, as on the live
// site, with the view after it.
test('the card page the build wrote opens the same way with a view after its address', async ({ page }) => {
  const response = await page.goto(`card/${OSPREY.id}?habitat=wetland&nest=platform`)

  expect(response.status()).toBe(200)
  expect(await response.text()).toContain('<link rel="canonical" href="https://navarog.github.io/wingsearch/card/182">')
  await expect(page).toHaveTitle(/Osprey/)
  await expect(dialog(page).locator('.card-content .title')).toHaveText(OSPREY.name)
  await settled(page, `card/${OSPREY.id}?habitat=wetland&nest=platform`)
  await dialog(page).getByRole('button', { name: 'Back', exact: true }).click()
  await settled(page, '?habitat=wetland&nest=platform')
})

test('a link in a ruling to the card that is open adds no step to the history', async ({ page }) => {
  await page.goto('./?habitat=wetland')
  await searchBox(page).fill('avocet')
  await settled(page, '?find=avocet&habitat=wetland')
  await showList(page)
  await birdTile(page, AVOCET.name).locator('mat-card').click()
  await settled(page, `card/${AVOCET.id}?find=avocet&habitat=wetland`)
  const steps = await page.evaluate(() => history.length)

  await dialog(page).locator(`[applink="/card/${AVOCET.id}"]`).first().click()
  // Long enough for a navigation, had there been one.
  await page.waitForTimeout(300)

  expect(await page.evaluate(() => history.length)).toBe(steps)
  await settled(page, `card/${AVOCET.id}?find=avocet&habitat=wetland`)
  await page.goBack()
  await expect(dialog(page)).toHaveCount(0)
  await settled(page, '?find=avocet&habitat=wetland')
})

test('an address that is broken or half right shows what it can, without an error', async ({ page }) => {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  const everything = await list(page)

  // Nothing in it can be read: the whole list, and the address is tidied to the plain one.
  await page.goto('./?nest=burrow&eggs=many&kind=dragon&lang=xx&bonus=9999&find=')
  await settled(page, '')
  expect(await list(page)).toEqual(everything)

  // Half of it can: that half is shown, a number of eggs past the last step is held at that step,
  // and a parameter that is not the view's is left alone. The points are numbers a visitor types,
  // so a number that no card holds stands as it was written: it lists what 5 to 9 points list.
  await page.goto('./?nest=PLATFORM,burrow&eggs=9-2&points=5-77&utm_source=test&habitat=-forest')
  await settled(page, '?utm_source=test&habitat=-forest&nest=platform&eggs=2-6&points=5-77')
  const upTo77 = await figures(page)
  await openFilters(page)
  expect(await eggs(page)).toEqual([2, 3, 4, 5, 6])
  await expect(rangeField(page, 'points', 'from')).toHaveValue('5')
  await expect(rangeField(page, 'points', 'to')).toHaveValue('77')
  await page.goto('./?nest=platform&eggs=2-6&points=5-9&habitat=-forest')
  await settled(page, '?habitat=-forest&nest=platform&eggs=2-6&points=5-9')
  expect(await figures(page), 'the list of 5 to 9 points').toEqual(upTo77)

  // `q` is not the view's: the search text is `find`. It is left as it was written and searches nothing.
  await page.goto('./?q=osprey&nest=platform')
  await settled(page, '?q=osprey&nest=platform')
  await expect(searchBox(page)).toHaveValue('')
  await expect(tiles(page)).toHaveCount(firstPage(page))

  // Not even a query string that cannot be decoded stops the page.
  await page.goto('./?find=%E0%A4%A&nest=%')
  await expect(searchBox(page)).toBeVisible()
  await expect(tiles(page).first()).toBeVisible()

  // Nor does one cost a card its page: the router cannot read this address, and used to go to the
  // list instead.
  await page.goto(`card/${OSPREY.id}?nest=platform&find=%`)
  await expect(dialog(page).locator('.card-content .title')).toHaveText(OSPREY.name)
  await expect.poll(() => address(page)).toBe(`card/${OSPREY.id}?find=%25&nest=platform`)
})

test.describe('what the visitor has stored', () => {
  // The two links below ask for the Fan Art Pack filter as well. While the site has that filter the
  // address keeps saying so; while it is hidden (src/app/store/fan-art-filter.ts) the link opens
  // without it and the address is put right, with the sets and the language as the link has them.
  const FAN_ART = FAN_ART_FILTER ? 'fanart=on&' : ''

  const stored = async (page: Page) => Object.fromEntries((await page.context().cookies())
    .filter(cookie => /^(language|expansion\.)/.test(cookie.name)).map(cookie => [cookie.name, cookie.value]))

  test('is not changed by a link, and comes back at the plain address', async ({ page }) => {
    // A first visit: a preference is stored from the moment it is set.
    await page.goto('./')
    await openFilters(page)
    await toggle(page, 'British Birds promo pack')
    await pickLanguage(page, 'Deutsch')
    await expect(tiles(page).first().locator('.title')).toHaveText('Abbott-Tölpel')
    // Their own choices need nothing in the address.
    expect(address(page)).toBe('')
    const mine = await stored(page)
    expect(mine.language).toBe('de')
    expect(mine['expansion.promoUK']).toBe('0')
    const home = await list(page)

    // Someone's link: the base game alone, no promo packs, in French.
    await page.goto('./?fanart=on&expansion=base&promo=&lang=fr')
    await settled(page, `?${FAN_ART}expansion=base&promo=&lang=fr`)
    await expect(languageName(page)).toHaveText('Français')
    expect(await figures(page)).not.toEqual(home.figures)
    expect(await stored(page)).toEqual(mine)

    // Switching one pack on in that view stores that one switch, not the link's other sets.
    await openFilters(page)
    await toggle(page, 'Birds of Canada promo pack')
    await settled(page, `?${FAN_ART}expansion=base&promo=ca&lang=fr`)
    expect(await stored(page)).toEqual(mine)

    await page.goto('./')
    await expect(tiles(page).first().locator('.title')).toHaveText('Abbott-Tölpel')
    expect(address(page)).toBe('')
    expect(await list(page)).toEqual(home)
    expect(await stored(page)).toEqual(mine)
  })

  test('is not written at all for a visitor who only follows a link', async ({ page }) => {
    // A link is no preference: nothing of it is stored.
    await page.goto('./')
    await page.goto('./?fanart=on&expansion=base&promo=&lang=de')
    await settled(page, `?${FAN_ART}expansion=base&promo=&lang=de`)
    await expect(languageName(page)).toHaveText('Deutsch')
    await page.reload()
    await settled(page, `?${FAN_ART}expansion=base&promo=&lang=de`)

    expect(await stored(page)).toEqual({})
  })
})

test.describe('the language', () => {
  test('is in the address beside a search that is not in English, and the link opens in it', async ({ page, browser, baseURL }) => {
    await page.goto('./')
    // A pick is the visitor's own from the moment it is made, and is kept in its cookie.
    await pickLanguage(page, 'Deutsch')
    await expect(tiles(page).first().locator('.title')).toHaveText('Abbott-Tölpel')
    // A language alone needs no parameter: it is the visitor's own.
    expect(address(page)).toBe('')

    await searchBox(page).fill('Fischadler')
    await settled(page, '?find=Fischadler&lang=de')
    await showList(page)
    await expect(birdTile(page, 'Fischadler')).toBeVisible()
    // Choosing the language was not a step: Back undoes the search, and the site stays German.
    await page.goBack()
    await settled(page, '')
    await expect(tiles(page).first().locator('.title')).toHaveText('Abbott-Tölpel')
    await page.goForward()
    await settled(page, '?find=Fischadler&lang=de')

    const other = await freshVisitor(browser, baseURL)
    const theirs = await other.newPage()
    await theirs.goto(page.url())
    await showList(theirs)
    await expect(birdTile(theirs, 'Fischadler')).toBeVisible()
    expect(await names(theirs)).toEqual(await names(page))
    await other.close()
  })

  test('of a link with filters and no search is the reader\'s own', async ({ page, browser, baseURL }) => {
    await page.goto('./')
    await pickLanguage(page, 'Deutsch')
    await openFilters(page)
    await toggle(page, 'platform nest')
    await settled(page, '?nest=platform')
    await expect(tiles(page).first().locator('.title')).toHaveText('Abbott-Tölpel')

    const other = await freshVisitor(browser, baseURL)
    const theirs = await other.newPage()
    await theirs.goto(page.url())
    await expect(tiles(theirs).first().locator('.title')).toHaveText('Abbott\'s Booby')
    // The same cards, counted the same, under the reader's names for them.
    expect(await figures(theirs)).toEqual(await figures(page))
    await other.close()
  })
})
