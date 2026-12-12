import { Browser, BrowserContext, Page } from '@playwright/test'
import { STAND_IN, Told, device, events, heard, leave, visitor } from './analytics-stand-in'
import { FAN_ART_FILTER } from '../src/app/store/fan-art-filter'
import { RULES_PAGE } from '../src/app/store/rules-page'
import { test, expect, searchBox, tiles, birdTile, openFilters, filtersOpen, showList, languageName, pickLanguage } from './fixtures'
import { FILTERS_BESIDE } from '../src/app/search/filters-beside'
import { group, groupSays, rangeField, step, tile, tileState } from './filter-controls'
import { QUESTION } from './count-lines'

// The view in the address: the search text and every filter are kept in the query string, so a
// link shows the same list, a reload keeps it and Back undoes the last change. These walk it the
// way a player does, at both sizes, and with the guard of fixtures.ts on every page.

// Osprey: base game, wetland, platform nest, brown power, a fish to play.
const OSPREY = { id: 182, name: 'Osprey' }
// One of the cards whose rulings link to the card itself.
const AVOCET = { id: 3, name: 'American Avocet' }

const dialog = (page: Page) => page.getByRole('dialog')
const banner = (page: Page) => page.getByRole('region', { name: QUESTION })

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

/**
 * An event of the site's own, sent while the address holds a view: a press on the search field,
 * which tells Analytics "Main search" and changes nothing. A tile of the filters tells Analytics
 * nothing, so the tests that waited for a filter's event wait for this one.
 */
async function ownEvent(told: Told, page: Page = told.page) {
  const before = events(told).filter(name => name === 'Main search').length
  await searchBox(page).click()
  await expect.poll(() => events(told).filter(name => name === 'Main search').length, 'the search field\'s own event').toBe(before + 1)
}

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
  return context
}

test('the plain address stays plain', async ({ page }) => {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
  await openFilters(page)

  expect(address(page)).toBe('')
  // Nothing was added to the history either: one step back leaves the site.
  await page.goBack()
  expect(page.url()).toBe('about:blank')
})

test('a filtered view survives a reload', async ({ page }) => {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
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
  expect(mine.names.length).toBe(18)

  const other = await freshVisitor(browser, baseURL)
  const theirs = await other.newPage()
  await theirs.goto(copied)

  await expect(tiles(theirs)).toHaveCount(18)
  expect(theirs.url()).toBe(copied)
  expect(await list(theirs)).toEqual(mine)
  await other.close()
})

test('Back undoes the last filter and Forward puts it back', async ({ page }) => {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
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
  await expect(tiles(page)).toHaveCount(18)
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
  await expect(tiles(page)).toHaveCount(18)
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

  await dialog(page).getByRole('button', { name: 'Close', exact: true }).click()
  await expect(dialog(page)).toHaveCount(0)
  await settled(page, '?find=osprey&food=fish')
  expect(await list(page)).toEqual(filtered)
  await expect(searchBox(page)).toHaveValue('osprey')

  // The cross was a step back, so the card is the entry Forward leads to. Forward and Back between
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
  await expect(tiles(page)).toHaveCount(18)
  const everything = await figures(page)

  await page.goto(`card/${OSPREY.id}?habitat=wetland&nest=platform`)

  await expect(dialog(page).locator('.card-content .title')).toHaveText(OSPREY.name)
  await settled(page, `card/${OSPREY.id}?habitat=wetland&nest=platform`)
  const behind = await figures(page)
  expect(behind).not.toEqual(everything)

  await dialog(page).getByRole('button', { name: 'Close', exact: true }).click()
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
  await dialog(page).getByRole('button', { name: 'Close', exact: true }).click()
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
  await expect(tiles(page)).toHaveCount(18)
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
  await expect(tiles(page)).toHaveCount(18)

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
    await page.goto('./')
    // Preferences are only stored once the banner is answered.
    await banner(page).getByRole('button', { name: 'Decline' }).click()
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
    await page.goto('./')
    // With the banner answered a preference could be stored. A link is not one.
    await banner(page).getByRole('button', { name: 'Decline' }).click()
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
    // A pick is the visitor's own once the cookie question is answered; until then it rides in the
    // address (e2e/first-visit.spec.ts).
    await banner(page).getByRole('button', { name: 'Decline' }).click()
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
    await banner(page).getByRole('button', { name: 'Decline' }).click()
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

// What Google Analytics is told must not change now that the view is in the address. The tag reads
// the address for every hit, so each of these looks at every request the page makes to an analytics
// host: there may be none before a choice or after Decline, and after Accept none may carry
// anything of the view. The hosts are answered here, by a stand-in for the tag that reports the
// address the way the real one was measured to (the page address it was given, or else the
// address bar with its query string) and the page the visitor came from likewise (the one it was
// given, or else the browser's), so nothing reaches Google.
test.describe('what Analytics is told', () => {
  // The names the site keeps in the address: the view's, and the rules question's (`ask`).
  const VIEW = /[?&](find|plain|kind|rulings|habitat|food|power|nest|beak|eggs|points|wingspan|cost|bonus|fanart|expansion|promo|lang|ask)=/

  /**
   * No request to an analytics host says anything of the view: not in its own address, not in the
   * Referer header the browser adds, and not in any parameter of a hit; and the tag found no search
   * in the address bar. (A card's name in the label of the event that opens it is not the view: it
   * was sent before, too.)
   */
  function expectNoView(told: Told) {
    expect(told.hits.length, 'hits were sent').toBeGreaterThan(0)
    expect(told.hits.map(hit => hit.get('ep.search_term')).filter(term => term !== null), 'search terms the tag read').toEqual([])
    for (const url of told.attempts) {
      expect(decodeURIComponent(url), 'a request to an analytics host').not.toMatch(VIEW)
    }
    for (const referrer of told.referrers) {
      expect(referrer, 'the Referer header of a request to an analytics host').not.toContain('?')
    }
    for (const hit of told.hits) {
      const name = `${hit.get('en')} ${hit.get('ep.heard') || ''}`
      for (const [key, value] of hit) {
        expect(value, `${name}: ${key}`).not.toMatch(VIEW)
      }
    }
  }

  /**
   * The events without the list's own 'Scroll cards', which it sends when it takes its next cards.
   * A list that shows every card it has sends none (list-end.spec.ts), and the lists these tests
   * open cards over are such lists. On a build from before that, such a list sent one on a wide
   * screen when a card was opened over it, where it was shorter than the window; so that these
   * tests give the same events on such a build, it is left out and counted where a test is about
   * a card's events: never more than one for each load of the page.
   */
  const eventsOfCards = (told: Told) => {
    const all = events(told)
    expect(all.filter(name => name === 'Scroll cards').length, 'the list took its next cards more than once a load')
      .toBeLessThanOrEqual(all.filter(name => name === 'page_view').length)
    return all.filter(name => name !== 'Scroll cards')
  }

  /** The browser shows the page again from its back/forward cache: here the event alone, sent by hand. */
  const shownAgain = (page: Page) => page.evaluate(() => {
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    return location.search
  })

  /**
   * The control every test here ends with: a stand-in that stays silent proves nothing. The visitor,
   * with Accept stored, opens an address that has both a search under one of Google's names and a
   * view, and the test itself then writes to the history through the function the stand-in wrapped.
   * The stand-in reports the search it read in the address bar, and after the write a page view with
   * the address it started with, view included, as the page before: what the site's own writes would
   * bring if they went the same way.
   */
  async function speaks(told: Told, baseURL: string) {
    await told.context.clearCookies()
    await told.context.addCookies([{ name: 'consent', value: 'granted', url: baseURL }])
    const from = told.hits.length
    const since = () => told.hits.slice(from)
    await told.page.goto('./?q=boat&find=heron')
    await settled(told.page, '?q=boat&find=heron')
    await expect.poll(() => since().map(hit => hit.get('ep.search_term')).filter(term => term !== null), 'the search the stand-in read')
      .toEqual(['boat'])
    const start = told.page.url()
    await told.page.evaluate(() => history.pushState(null, '', '?seen=yes'))
    await expect.poll(() => since().filter(hit => hit.get('ep.heard')).map(hit => [hit.get('ep.heard'), hit.get('dl'), hit.get('dr')]),
      'the write the stand-in heard').toEqual([['pushState', new URL('?seen=yes', start).href, start]])
  }

  // The stand-in's ears, tried on a page of the site's host that is not the site: nothing there
  // ends an event or writes with other functions, so each way it can hear of a change is heard.
  test('is heard by the stand-in in every way a tag can hear, on a page where the site is not in the way', async ({ browser, baseURL }) => {
    const told = await visitor(browser, baseURL)
    const answer = await told.page.goto('./robots.txt')
    expect(answer.status(), 'robots.txt is a file of the build, not the site\'s own page for an unknown address').toBe(200)
    const start = told.page.url()
    await told.page.evaluate(STAND_IN)
    await told.page.evaluate(() => history.pushState(null, '', '?find=heron'))
    await told.page.evaluate(() => history.replaceState(null, '', '?find=owl'))
    await told.page.goBack()
    await expect.poll(() => told.page.url()).toBe(start)
    await told.page.evaluate(() => { location.hash = 'top' })
    await told.page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })))

    await expect.poll(() => told.hits.length).toBe(6)
    expect(told.hits.map(hit => [hit.get('ep.heard'), hit.get('dl'), hit.get('dr')])).toEqual([
      ['pushState', `${start}?find=heron`, start],
      ['replaceState', `${start}?find=owl`, `${start}?find=heron`],
      ['popstate', start, `${start}?find=owl`],
      // A change of the fragment is both to a browser: a step in the history and a new fragment.
      ['popstate', `${start}#top`, start],
      ['hashchange', `${start}#top`, `${start}#top`],
      ['bfcache', `${start}#top`, ''],
    ])
    await leave(told)
  })

  test('is nothing at all before a choice and after Decline, whatever the address holds', async ({ browser, baseURL }) => {
    const told = await visitor(browser, baseURL)
    await told.page.goto('./?find=osprey&food=fish')
    await showList(told.page)
    await expect(birdTile(told.page, OSPREY.name)).toBeVisible()
    await openFilters(told.page)
    await toggle(told.page, 'platform nest')
    await settled(told.page, '?find=osprey&food=fish&nest=platform')
    await told.page.goBack()
    await settled(told.page, '?find=osprey&food=fish')
    await told.page.waitForLoadState('networkidle')
    expect(told.attempts).toEqual([])

    // The question stands above the list: in a narrow window it is answered once the filters have left the list's place.
    await showList(told.page)
    await banner(told.page).getByRole('button', { name: 'Decline' }).click()
    await openFilters(told.page)
    await toggle(told.page, 'platform nest')
    await settled(told.page, '?find=osprey&food=fish&nest=platform')
    await told.page.reload()
    await settled(told.page, '?find=osprey&food=fish&nest=platform')
    await told.page.waitForLoadState('networkidle')
    expect(told.attempts).toEqual([])
    await speaks(told, baseURL)
    await leave(told)
  })

  test('after Accept on a filtered view has no view in it: the page view, the events, a card, Back and Forward, a page shown again',
    async ({ browser, baseURL }) => {
      const told = await visitor(browser, baseURL)
      const site = `${new URL(baseURL).protocol}//${new URL(baseURL).hostname}/wingsearch/`
      await told.page.goto('./')
      await searchBox(told.page).fill('osprey')
      await openFilters(told.page)
      await toggle(told.page, 'fish')
      await settled(told.page, '?find=osprey&food=fish')
      expect(told.attempts).toEqual([])

      // The question stands above the list: in a narrow window it is answered once the filters have left the list's place.
      await showList(told.page)
      await banner(told.page).getByRole('button', { name: 'Accept' }).click()
      await expect.poll(() => events(told)).toContain('page_view')
      expect(told.hits.find(hit => hit.get('en') === 'page_view').get('dl')).toBe(site)

      // Events of the site's own, with the view in the address all the while.
      await openFilters(told.page)
      await toggle(told.page, 'platform nest')
      await settled(told.page, '?find=osprey&food=fish&nest=platform')
      await ownEvent(told)
      await showList(told.page)
      await birdTile(told.page, OSPREY.name).locator('mat-card').click()
      await settled(told.page, `card/${OSPREY.id}?find=osprey&food=fish&nest=platform`)
      // The cross is a step back in the history, which the site makes itself; Forward and Back cross the card.
      await dialog(told.page).getByRole('button', { name: 'Close', exact: true }).click()
      await settled(told.page, '?find=osprey&food=fish&nest=platform')
      await told.page.goForward()
      await settled(told.page, `card/${OSPREY.id}?find=osprey&food=fish&nest=platform`)
      await told.page.goBack()
      await settled(told.page, '?find=osprey&food=fish&nest=platform')
      await told.page.goBack()
      await settled(told.page, '?find=osprey&food=fish')
      await told.page.goForward()
      await settled(told.page, '?find=osprey&food=fish&nest=platform')
      // The page is shown again from the back/forward cache: the address has no view while the
      // scripts of the page hear of it, and has it back right after.
      expect(await shownAgain(told.page), 'the query string while the event was passed round').toBe('')
      await settled(told.page, '?find=osprey&food=fish&nest=platform')
      // A change of the fragment, which a visitor can make by hand.
      await told.page.evaluate(() => { location.hash = 'top' })
      await settled(told.page, '?find=osprey&food=fish&nest=platform#top')
      await openFilters(told.page)
      await toggle(told.page, 'ground nest')
      await settled(told.page, '?find=osprey&food=fish&nest=ground,platform#top')
      await ownEvent(told)

      expectNoView(told)
      for (const hit of told.hits) expect(new URL(hit.get('dl')).search, `${hit.get('en')}: the page address`).toBe('')
      // Of all those changes of the address the stand-in heard of one by itself, the page shown
      // again, and read the plain address then. The site's own writes, the router's among them, do
      // not pass through the functions it wrapped, and Back, Forward, the step back the cross makes
      // and the fragment end at the site.
      expect(heard(told.hits)).toEqual([`bfcache ${new URL(baseURL).origin}/wingsearch/`])
      // The address each event was sent from is the one it would have had before: the list's.
      expect(told.hits.filter(hit => hit.get('en') === 'Main search').map(hit => hit.get('dl'))).toEqual([site, site])
      await speaks(told, baseURL)
      await leave(told)
    })

  test('for a visitor who accepted earlier and opens a filtered link has no view in it', async ({ browser, baseURL }) => {
    const told = await visitor(browser, baseURL, 'granted')
    const site = `${new URL(baseURL).protocol}//${new URL(baseURL).hostname}/wingsearch/`
    await told.page.goto(`card/${OSPREY.id}?find=osprey&habitat=wetland&utm_source=test`)
    await expect(dialog(told.page).locator('.card-content .title')).toHaveText(OSPREY.name)
    await settled(told.page, `card/${OSPREY.id}?utm_source=test&find=osprey&habitat=wetland`)
    await expect.poll(() => events(told)).toContain('page_view')
    // The card's address, with the campaign tag a link may carry and nothing of the view.
    expect(told.hits.find(hit => hit.get('en') === 'page_view').get('dl')).toBe(`${site}card/${OSPREY.id}?utm_source=test`)

    // The stand-in started with the view in the address bar. The visit started on the card, so its
    // cross puts the list in the card's place: a write of the router's that adds no entry.
    const entries = await told.page.evaluate(() => history.length)
    await dialog(told.page).getByRole('button', { name: 'Close', exact: true }).click()
    await settled(told.page, '?find=osprey&habitat=wetland')
    await expect(dialog(told.page)).toHaveCount(0)
    expect(await told.page.evaluate(() => history.length), 'entries of the history once the list has the card\'s place').toBe(entries)
    // The card again, from its tile: left by Escape, which is a step back, and crossed by Forward and Back.
    await showList(told.page)
    await birdTile(told.page, OSPREY.name).locator('mat-card').click()
    await settled(told.page, `card/${OSPREY.id}?find=osprey&habitat=wetland`)
    await told.page.keyboard.press('Escape')
    await settled(told.page, '?find=osprey&habitat=wetland')
    await told.page.goForward()
    await settled(told.page, `card/${OSPREY.id}?find=osprey&habitat=wetland`)
    await expect(dialog(told.page)).toHaveCount(1)
    await told.page.goBack()
    await settled(told.page, '?find=osprey&habitat=wetland')
    await expect(dialog(told.page)).toHaveCount(0)
    await openFilters(told.page)
    await toggle(told.page, 'brown power')
    await settled(told.page, '?find=osprey&habitat=wetland&power=brown')
    await ownEvent(told)
    expect(told.hits.find(hit => hit.get('en') === 'Main search').get('dl')).toBe(site)
    // A reload: the stand-in starts again, on the filtered list this time (the Osprey is still in
    // it: its power is brown).
    await told.page.reload()
    await expect.poll(() => address(told.page)).toMatch(/^\?find=osprey&habitat=wetland&power=[a-z,]+$/)
    await expect.poll(() => events(told).filter(name => name === 'page_view').length).toBe(2)

    expectNoView(told)
    expect(heard(told.hits), 'changes of the address the stand-in heard of by itself').toEqual([])
    expect(told.hits.filter(hit => hit.get('en') === 'page_view').map(hit => hit.get('dl')))
      .toEqual([`${site}card/${OSPREY.id}?utm_source=test`, site])
    await speaks(told, baseURL)
    await leave(told)
  })

  // A ruling lists its cards as links, the only links of the site that open another of its pages
  // in a new tab. The browser hands that tab the whole address of the list it was opened from, and
  // the tag reports the page a visitor came from with the page view.
  test('after a ruling\'s card is opened in a new tab from a filtered list has no view in it, not as the page it came from either',
    async ({ browser, baseURL }) => {
      const told = await visitor(browser, baseURL, 'granted')
      const list = `${new URL(baseURL).origin}/wingsearch/`
      await told.page.goto('./?find=tuck&rulings=on')
      const link = told.page.locator('app-ruling-card a[href*="/card/"]').first()
      await expect(link).toBeVisible()
      await expect.poll(() => events(told)).toContain('page_view')
      const before = told.hits.length
      const pageViews = () => told.hits.slice(before).filter(hit => hit.get('en') === 'page_view')

      const [tab] = await Promise.all([told.context.waitForEvent('page'), link.click({ modifiers: ['ControlOrMeta'] })])
      tab.on('pageerror', error => told.errors.push(error.message))
      await expect(dialog(tab)).toHaveCount(1)
      expect(await tab.evaluate(() => document.referrer)).toBe(`${list}?find=tuck&rulings=on`)
      await expect.poll(() => pageViews().length).toBe(1)
      // A reload keeps the page the tab came from.
      await tab.reload()
      await expect(dialog(tab)).toHaveCount(1)
      await expect.poll(() => pageViews().length).toBe(2)
      // The tab is shown again from the back/forward cache. A tag names the page the visitor first
      // came from with the page view it sends then, and reads it from the browser, where it is
      // the filtered list: so the scripts of the page do not hear of it at all.
      await shownAgain(tab)
      await dialog(tab).getByRole('button', { name: 'Close', exact: true }).click()
      await openFilters(tab)
      await toggle(tab, 'bowl nest')
      await ownEvent(told, tab)

      expectNoView(told)
      expect(heard(told.hits), 'changes of the address the stand-in heard of by itself').toEqual([])
      // What the tag is told is what it read before the view was kept in the address: the list's own address.
      expect(pageViews().map(hit => hit.get('dr'))).toEqual([list, list])
      await speaks(told, baseURL)
      await leave(told)
    })

  // A search can be a whole sentence (sentence-search.spec.ts): it is read as filters, shown as chips
  // under the search box, and a chip the visitor removes is written to the address beside the text, as
  // `plain`. Both are the visitor's own words. No word of them may be in anything sent.
  const SENTENCE = 'cheap wetland birds that tuck cards'
  const SENTENCE_FIND = '?find=cheap%20wetland%20birds%20that%20tuck%20cards'
  const WORDS = /cheap|wetland|tuck|plain/i

  function expectNoWords(told: Told) {
    for (const url of told.attempts) expect(decodeURIComponent(url), 'a request to an analytics host').not.toMatch(WORDS)
    for (const hit of told.hits) {
      for (const [key, value] of hit) expect(value, `${hit.get('en')} ${hit.get('ep.heard') || ''}: ${key}`).not.toMatch(WORDS)
    }
  }

  test('after Accept, with a sentence typed and a chip removed from it, has no word of the search in it', async ({ browser, baseURL }) => {
    const told = await visitor(browser, baseURL)
    const site = `${new URL(baseURL).protocol}//${new URL(baseURL).hostname}/wingsearch/`
    const wetland = told.page.getByRole('button', { name: 'Filter understood: Wetland. Remove.', exact: true })
    await told.page.goto('./')
    await banner(told.page).getByRole('button', { name: 'Accept' }).click()
    await expect.poll(() => events(told)).toContain('page_view')

    // Typed with the tag on the page, letter by letter, then one chip removed and a filter switched.
    await searchBox(told.page).click()
    await told.page.keyboard.type(SENTENCE)
    await expect(wetland).toBeVisible()
    await settled(told.page, SENTENCE_FIND)
    await expect.poll(() => events(told)).toContain('Main search')
    await wetland.click()
    await expect(wetland).toHaveCount(0)
    await settled(told.page, `${SENTENCE_FIND}&plain=wetland`)
    await openFilters(told.page)
    // The first press among the nests keeps the nest that was pressed: the ground nest, which Common Teal has.
    await toggle(told.page, 'ground nest')
    await settled(told.page, `${SENTENCE_FIND}&plain=wetland&nest=ground`)
    await ownEvent(told)

    // A card, Back and Forward across the removed chip, a page shown again, a reload.
    await showList(told.page)
    await birdTile(told.page, 'Common Teal').locator('mat-card').click()
    await expect(dialog(told.page)).toHaveCount(1)
    await told.page.goBack()
    await expect(dialog(told.page)).toHaveCount(0)
    await told.page.goBack()
    await settled(told.page, `${SENTENCE_FIND}&plain=wetland`)
    await told.page.goBack()
    await settled(told.page, SENTENCE_FIND)
    await expect(wetland).toBeVisible()
    await told.page.goForward()
    await settled(told.page, `${SENTENCE_FIND}&plain=wetland`)
    await expect(wetland).toHaveCount(0)
    expect(await shownAgain(told.page), 'the query string while the event was passed round').toBe('')
    await settled(told.page, `${SENTENCE_FIND}&plain=wetland`)
    await told.page.reload()
    await settled(told.page, `${SENTENCE_FIND}&plain=wetland`)
    await expect.poll(() => events(told).filter(name => name === 'page_view').length).toBe(3)

    expectNoView(told)
    expectNoWords(told)
    for (const hit of told.hits) expect(new URL(hit.get('dl')).search, `${hit.get('en')}: the page address`).toBe('')
    // The one change of the address the stand-in heard of by itself is the page shown again, and it
    // read the plain address then.
    expect(heard(told.hits)).toEqual([`bfcache ${new URL(baseURL).origin}/wingsearch/`])
    expect(told.hits.filter(hit => hit.get('en') === 'page_view' && !hit.get('ep.heard')).map(hit => hit.get('dl'))).toEqual([site, site])
    await speaks(told, baseURL)
    await leave(told)
  })

  // As for any filtered list: the browser hands a tab opened from the list the list's whole address as
  // the page it came from, here with the sentence and the removed chip in it.
  test('after a ruling\'s card is opened in a new tab from a sentence\'s list has no word of the sentence as the page it came from',
    async ({ browser, baseURL }) => {
      const told = await visitor(browser, baseURL, 'granted')
      const list = `${new URL(baseURL).origin}/wingsearch/`
      await told.page.goto(`./${SENTENCE_FIND}&plain=wetland&rulings=on`)
      const link = told.page.locator('app-ruling-card a[href*="/card/"]').first()
      await expect(link).toBeVisible()
      await expect.poll(() => events(told)).toContain('page_view')
      const before = told.hits.length
      const pageViews = () => told.hits.slice(before).filter(hit => hit.get('en') === 'page_view')

      const [tab] = await Promise.all([told.context.waitForEvent('page'), link.click({ modifiers: ['ControlOrMeta'] })])
      tab.on('pageerror', error => told.errors.push(error.message))
      await expect(dialog(tab)).toHaveCount(1)
      expect(await tab.evaluate(() => document.referrer)).toBe(`${list}${SENTENCE_FIND}&plain=wetland&rulings=on`)
      await expect.poll(() => pageViews().length).toBe(1)

      expectNoView(told)
      expectNoWords(told)
      expect(heard(told.hits), 'changes of the address the stand-in heard of by itself').toEqual([])
      expect(pageViews().map(hit => hit.get('dr'))).toEqual([list])
      await speaks(told, baseURL)
      await leave(told)
    })

  test('on a visit that filters nothing is given no page address: the tag reads the plain one itself', async ({ browser, baseURL }) => {
    const told = await visitor(browser, baseURL, 'granted')
    await told.page.goto('./')
    await expect(tiles(told.page)).toHaveCount(18)
    await showList(told.page)
    await tiles(told.page).first().locator('mat-card').click()
    await expect(dialog(told.page)).toHaveCount(1)
    await dialog(told.page).getByRole('button', { name: 'Close', exact: true }).click()
    await expect(dialog(told.page)).toHaveCount(0)
    await expect.poll(() => events(told)).toContain('page_view')

    const commands = await told.page.evaluate(() => (window as any).dataLayer.map((command: ArrayLike<unknown>) => Array.from(command)[0]))
    const set = await told.page.evaluate(() => (window as any).dataLayer.map((command: ArrayLike<unknown>) => Array.from(command))
      .filter((command: unknown[]) => command[0] === 'set').map((command: unknown[]) => JSON.stringify(command.slice(1))))
    expect(commands.slice(0, 3)).toEqual(['js', 'set', 'config'])
    expect(set).toEqual(['[{"site_language":"en"}]'])
    await speaks(told, baseURL)
    await leave(told)
  })

  // A card is opened, changed and closed in more ways than it is told of: Analytics hears of the
  // tile that was pressed, with the card's name, as it always did, and of nothing else. A card
  // reached by a ruling's link, by Back or by Forward sends no event, and neither does closing
  // one. This walk uses only what a card had before it became a page, so it holds on a build from
  // before the page as well, with the same list of events.
  test('of a card is the event of the tile that opened it and nothing else, however the card is changed or closed', async ({ browser, baseURL }) => {
    const told = await visitor(browser, baseURL, 'granted')
    const KINGFISHER = { id: 27, name: 'Belted Kingfisher' }
    const MOORHEN = 88
    const view = '?find=kingfisher&habitat=wetland'
    await told.page.goto(`./${view}`)
    await expect.poll(() => events(told)).toEqual(['page_view'])
    const tile = birdTile(told.page, KINGFISHER.name).locator('mat-card')

    // Closed by its button.
    await tile.click()
    await settled(told.page, `card/${KINGFISHER.id}${view}`)
    await dialog(told.page).getByRole('button', { name: 'Close', exact: true }).click()
    await settled(told.page, view)
    // Closed by Escape.
    await tile.click()
    await settled(told.page, `card/${KINGFISHER.id}${view}`)
    await told.page.keyboard.press('Escape')
    await settled(told.page, view)
    // On to another card by a ruling's link, then through the history and out by Back.
    await tile.click()
    await settled(told.page, `card/${KINGFISHER.id}${view}`)
    await dialog(told.page).locator(`[applink="/card/${MOORHEN}"]`).first().click()
    await settled(told.page, `card/${MOORHEN}${view}`)
    await told.page.goBack()
    await settled(told.page, `card/${KINGFISHER.id}${view}`)
    await told.page.goForward()
    await settled(told.page, `card/${MOORHEN}${view}`)
    await told.page.goBack()
    await settled(told.page, `card/${KINGFISHER.id}${view}`)
    await told.page.goBack()
    await settled(told.page, view)
    await expect(dialog(told.page)).toHaveCount(0)
    // A hummingbird card, on a list of its own.
    await told.page.goto('./?find=woodstar')
    await showList(told.page)
    await tiles(told.page).filter({ hasText: 'Amethyst Woodstar' }).locator('mat-card').click()
    await settled(told.page, 'card/2000?find=woodstar')
    await dialog(told.page).getByRole('button', { name: 'Close', exact: true }).click()
    await settled(told.page, '?find=woodstar')

    const sent = ['page_view', 'Bird detail', 'Bird detail', 'Bird detail', 'page_view', 'Hummingbird detail']
    await expect.poll(() => eventsOfCards(told)).toEqual(sent)
    await told.page.waitForLoadState('networkidle')
    expect(eventsOfCards(told)).toEqual(sent)
    expect(told.hits.filter(hit => / detail$/.test(hit.get('en'))).map(hit => hit.get('ep.label')))
      .toEqual([KINGFISHER.name, KINGFISHER.name, KINGFISHER.name, 'Amethyst Woodstar'])
    expectNoView(told)
    expect(heard(told.hits), 'changes of the address the stand-in heard of by itself').toEqual([])
    await speaks(told, baseURL)
    await leave(told)
  })

  // What a card's page has and its dialog had not: the cross of its bar, which is a step back in
  // the history, the card's name coming into the bar, the keys that scroll it, the two folds of a
  // phone, the row of bonus cards, a click beside the sheet. None of it is an event, none of it is
  // heard as a change of the address, and a card's own address is reported without the view after
  // it, as before.
  test('of a card\'s page is nothing more: its cross, its folds, its row of bonus cards and the keys that scroll it send no event', async ({
    browser, baseURL,
  }) => {
    const told = await visitor(browser, baseURL, 'granted')
    const site = `${new URL(baseURL).protocol}//${new URL(baseURL).hostname}/wingsearch/`
    const WOODPECKER = { id: 2, name: 'Acorn Woodpecker' }
    const view = '?find=woodpecker&habitat=forest'
    const cardPage = told.page.locator('.card-page')
    const cross = cardPage.locator('app-card-page-bar').getByRole('button', { name: 'Close', exact: true })
    await told.page.goto(`./${view}`)
    await expect.poll(() => events(told)).toEqual(['page_view'])
    const tile = birdTile(told.page, WOODPECKER.name).locator('mat-card')

    await tile.click()
    await settled(told.page, `card/${WOODPECKER.id}${view}`)
    // The keys that scroll, which bring the card's name into the bar.
    await expect(told.page.locator('mat-dialog-container')).toBeFocused()
    await told.page.keyboard.press('Space')
    await expect(cardPage.locator('.bar-name')).toBeVisible()
    await told.page.keyboard.press('Home')
    await expect(cardPage.locator('.bar-name')).toBeHidden()
    // The folds: the one over what the card says, and where the page has it (a phone) the one over
    // the related rulings.
    await cardPage.locator('details.fold summary').click()
    await expect(cardPage.locator('.fold .tile').first()).toBeVisible()
    await expect(cardPage.locator('.fold .power')).toBeVisible()
    const related = cardPage.locator('details.related summary')
    if (await related.count()) {
      await related.click()
      await expect(cardPage.locator('.related .ruling').first()).toBeVisible()
    }
    // The row of bonus cards: a press on one, and the row scrolled.
    const row = cardPage.locator('app-bonus-strip .strip')
    await row.locator('li').first().click()
    await row.evaluate(el => el.scrollTo({ left: 200 }))
    // The cross: a step back to the list the card was opened from.
    await cross.click()
    await settled(told.page, view)
    await expect(dialog(told.page)).toHaveCount(0)

    // Closed by a click beside the sheet, where the screen has room beside it.
    await tile.click()
    await settled(told.page, `card/${WOODPECKER.id}${view}`)
    const paper = await cardPage.locator('.sheet').boundingBox()
    if (paper.x > 40) await told.page.mouse.click(paper.x / 2, 400)
    else await cross.click()
    await settled(told.page, view)
    await expect(dialog(told.page)).toHaveCount(0)

    // The card's own address with the view after it. Nothing of the site is behind such a card, so
    // the cross puts the list in its place, and Escape does the same.
    await told.page.goto(`card/${WOODPECKER.id}${view}`)
    await settled(told.page, `card/${WOODPECKER.id}${view}`)
    await cross.click()
    await settled(told.page, view)
    await expect(dialog(told.page)).toHaveCount(0)
    await told.page.goto(`card/${WOODPECKER.id}${view}`)
    await settled(told.page, `card/${WOODPECKER.id}${view}`)
    await told.page.keyboard.press('Escape')
    await settled(told.page, view)
    await expect(dialog(told.page)).toHaveCount(0)

    const sent = ['page_view', 'Bird detail', 'Bird detail', 'page_view', 'page_view']
    await expect.poll(() => eventsOfCards(told)).toEqual(sent)
    await told.page.waitForLoadState('networkidle')
    expect(eventsOfCards(told)).toEqual(sent)
    expect(told.hits.filter(hit => hit.get('en') === 'page_view').map(hit => hit.get('dl')))
      .toEqual([site, `${site}card/${WOODPECKER.id}`, `${site}card/${WOODPECKER.id}`])
    expectNoView(told)
    expect(heard(told.hits), 'changes of the address the stand-in heard of by itself').toEqual([])
    await speaks(told, baseURL)
    await leave(told)
  })

  // The rules question page keeps the visitor's question in the address (`/rulings?ask=…`) as the
  // list keeps the view, and by the same code. So what holds for the view above holds for the
  // question, and these walk the same ways a tag learns of a page, on that page.
  test.describe('of a rules question', () => {
    // Without the page no address holds a question: rules-page.spec.ts holds that an old link's is told to nobody.
    test.skip(!RULES_PAGE, 'the site has no rules question page (src/app/store/rules-page.ts)')
    const LINKED = 'Can I look through the discard pile?'
    const HALF = 'Does a star nest'
    const TYPED = 'Does a star nest count for a bowl goal?'
    // A word of a question, wherever it turns up. Nothing else these tests cause holds one: the
    // card they open is one whose name shares no word with the questions.
    const WORDS = /discard|pile|star|nest|bowl|goal/i

    const finder = (page: Page) => page.getByRole('dialog', { name: 'Rules questions' })
    const questionBox = (page: Page) => finder(page).getByRole('textbox', { name: 'Ask a rules question' })
    const found = (page: Page) => finder(page).locator('.finder-results > .ruling')
    const cardDialog = (page: Page) => page.locator('mat-dialog-container')
    // The cross in the bar of a card's page, which is named "Close".
    const closeCard = (page: Page) => cardDialog(page).getByRole('button', { name: 'Close', exact: true }).click()
    const asks = (question: string) => `ask=${encodeURIComponent(question)}`

    /** The page shows what `question` found, and the address says the question, after the parameters of `others`. */
    async function asked(page: Page, question: string, others = '') {
      await expect.poll(() => address(page)).toBe(`rulings?${others}${asks(question)}`)
      await expect(found(page).first()).toBeVisible()
    }

    /** Typed letter by letter, in two goes: each rest of the typing is a write to the address. */
    async function type(page: Page, others = '') {
      await questionBox(page).pressSequentially(HALF, { delay: 20 })
      await asked(page, HALF, others)
      await questionBox(page).pressSequentially(TYPED.slice(HALF.length), { delay: 20 })
      await asked(page, TYPED, others)
    }

    /** A card among the results whose name shares no word with the questions: its link and its address. */
    async function resultCard(page: Page) {
      const links = found(page).locator('a.card-link')
      const cards = (await links.allInnerTexts()).map(name => name.trim())
      const nth = cards.findIndex(name => name && !WORDS.test(name))
      expect(nth, 'a card among the results whose name shares no word with the questions').toBeGreaterThanOrEqual(0)
      return { link: links.nth(nth), path: (await links.nth(nth).getAttribute('href')).replace(/^.*\/wingsearch\//, '') }
    }

    /** No request to an analytics host says anything of the question: not its name in an address, not a word of it. */
    function expectNoQuestion(told: Told) {
      expectNoView(told)
      for (const url of told.attempts) {
        expect(decodeURIComponent(url), 'a request to an analytics host').not.toMatch(WORDS)
      }
      for (const hit of told.hits) {
        for (const [key, value] of hit) {
          expect(value, `${hit.get('en')} ${hit.get('ep.heard') || ''}: ${key}`).not.toMatch(WORDS)
        }
      }
    }

    test('after Accept has no question in it: the page view, the events, the typing, a result\'s card, Back and Forward, a page shown again',
      async ({ browser, baseURL }) => {
        const told = await visitor(browser, baseURL)
        const page = told.page
        const rules = `${new URL(baseURL).protocol}//${new URL(baseURL).hostname}/wingsearch/rulings`
        // Before a choice: a link with a question, and no analytics host is asked for anything.
        await page.goto(`./rulings?${asks(LINKED)}`)
        await asked(page, LINKED)
        await page.keyboard.press('Escape')
        await settled(page, '')
        expect(told.attempts).toEqual([])

        await banner(page).getByRole('button', { name: 'Accept' }).click()
        await expect.poll(() => events(told)).toContain('page_view')
        await page.getByRole('link', { name: /Rules question\?/ }).click()
        await expect(questionBox(page)).toBeFocused()
        await type(page)
        // An event of the page's own, with the question in the address.
        await questionBox(page).click()
        await expect.poll(() => events(told)).toContain('Rules question')

        // A result's card. Its cross is a step back in the history, to the entry that holds the
        // question: the site makes that step itself and writes nothing.
        const card = await resultCard(page)
        await card.link.click()
        await expect(cardDialog(page)).toHaveCount(1)
        await expect.poll(() => address(page)).toBe(card.path)
        await closeCard(page)
        await asked(page, TYPED)
        // The card again, left by Escape: the same step.
        await card.link.click()
        await expect.poll(() => address(page)).toBe(card.path)
        await expect(cardDialog(page)).toHaveCount(1)
        await page.keyboard.press('Escape')
        await asked(page, TYPED)
        // Forward and Back cross the card.
        await page.goForward()
        await expect.poll(() => address(page)).toBe(card.path)
        await expect(cardDialog(page)).toHaveCount(1)
        await page.goBack()
        await asked(page, TYPED)
        await page.goForward()
        await expect.poll(() => address(page)).toBe(card.path)
        await page.goBack()
        await asked(page, TYPED)
        // The page is shown again from the back/forward cache: the address has no question while
        // the scripts of the page hear of it, and has it back right after.
        expect(await shownAgain(page), 'the query string while the event was passed round').toBe('')
        await asked(page, TYPED)
        // A change of the fragment, which a visitor can make by hand.
        await page.evaluate(() => { location.hash = 'top' })
        await expect.poll(() => address(page)).toBe(`rulings?${asks(TYPED)}#top`)
        // A ruling's source is a page of another site, in a tab of its own; it is refused here.
        const [tab] = await Promise.all([told.context.waitForEvent('page'), found(page).locator('a.source').first().click()])
        await tab.close()
        await expect.poll(() => events(told)).toContain('Ruling source')

        expectNoQuestion(told)
        for (const hit of told.hits) expect(new URL(hit.get('dl')).search, `${hit.get('en')}: the page address`).toBe('')
        // Of all those changes of the address the stand-in heard of one by itself, the page shown
        // again, and read the address without the question then.
        expect(heard(told.hits)).toEqual([`bfcache ${new URL(baseURL).origin}/wingsearch/rulings`])
        // Leaving the card sent no event of its own, by the cross or by Escape: every event of the
        // walk is one the list or the rules question page sends.
        expect(events(told).filter(name => !['page_view', 'Scroll cards', 'Rules questions', 'Rules question', 'Ruling source'].includes(name)),
          'events that are not the list\'s or the rules question page\'s').toEqual([])
        // The address each event of the page was sent from is the page's, and no more.
        const own = ['Rules question', 'Ruling source']
        expect(told.hits.filter(hit => own.includes(hit.get('en'))).map(hit => [hit.get('en'), hit.get('dl')]))
          .toEqual(own.map(name => [name, rules]))
        await speaks(told, baseURL)
        await leave(told)
      })

    test('for a visitor who accepted earlier and opens a link with a question has no question in it', async ({ browser, baseURL }) => {
      const told = await visitor(browser, baseURL, 'granted')
      const page = told.page
      const rules = `${new URL(baseURL).protocol}//${new URL(baseURL).hostname}/wingsearch/rulings`
      await page.goto(`./rulings?${asks(LINKED)}&utm_source=test`)
      await asked(page, LINKED, 'utm_source=test&')
      await expect.poll(() => events(told)).toContain('page_view')
      // The page's address, with the campaign tag a link may carry and nothing of the question.
      expect(told.hits.find(hit => hit.get('en') === 'page_view').get('dl')).toBe(`${rules}?utm_source=test`)

      // The stand-in started with the question in the address bar. Every rest of the typing is a
      // write to the address; the card's cross is a step back; Forward and Back cross the card.
      await questionBox(page).fill('')
      await type(page, 'utm_source=test&')
      const card = await resultCard(page)
      await card.link.click()
      await expect(cardDialog(page)).toHaveCount(1)
      await closeCard(page)
      await asked(page, TYPED, 'utm_source=test&')
      await page.goForward()
      await expect(cardDialog(page)).toHaveCount(1)
      await page.goBack()
      await asked(page, TYPED, 'utm_source=test&')
      await questionBox(page).click()
      await expect.poll(() => events(told)).toContain('Rules question')
      expect(told.hits.find(hit => hit.get('en') === 'Rules question').get('dl')).toBe(`${rules}?utm_source=test`)
      // A reload: the stand-in starts again, with the typed question in the address bar.
      await page.reload()
      await asked(page, TYPED, 'utm_source=test&')
      await expect.poll(() => events(told).filter(name => name === 'page_view').length).toBe(2)

      expectNoQuestion(told)
      expect(heard(told.hits), 'changes of the address the stand-in heard of by itself').toEqual([])
      expect(told.hits.filter(hit => hit.get('en') === 'page_view').map(hit => hit.get('dl')))
        .toEqual([`${rules}?utm_source=test`, `${rules}?utm_source=test`])
      await speaks(told, baseURL)
      await leave(told)
    })

    // A result's card opened in a tab of its own: the browser hands that tab the whole address of
    // the page it was opened from, question included, and the tag reports it with the page view.
    test('after a result\'s card is opened in a new tab has no question in it, not as the page it came from either',
      async ({ browser, baseURL }) => {
        const told = await visitor(browser, baseURL, 'granted')
        const rules = `${new URL(baseURL).origin}/wingsearch/rulings`
        await told.page.goto(`./rulings?${asks(TYPED)}`)
        await asked(told.page, TYPED)
        await expect.poll(() => events(told)).toContain('page_view')
        const before = told.hits.length
        const pageViews = () => told.hits.slice(before).filter(hit => hit.get('en') === 'page_view')
        const card = await resultCard(told.page)

        const [tab] = await Promise.all([told.context.waitForEvent('page'), card.link.click({ modifiers: ['ControlOrMeta'] })])
        tab.on('pageerror', error => told.errors.push(error.message))
        await expect(cardDialog(tab)).toHaveCount(1)
        expect(await tab.evaluate(() => document.referrer)).toBe(`${rules}?${asks(TYPED)}`)
        await expect.poll(() => pageViews().length).toBe(1)
        // A reload keeps the page the tab came from.
        await tab.reload()
        await expect(cardDialog(tab)).toHaveCount(1)
        await expect.poll(() => pageViews().length).toBe(2)
        // The tab is shown again from the back/forward cache. A tag reads the page the visitor
        // first came from in the browser then, where it is the question's address: so the scripts
        // of the page do not hear of it at all.
        await shownAgain(tab)
        await closeCard(tab)
        await openFilters(tab)
        await toggle(tab, 'fish')
        await ownEvent(told, tab)

        expectNoQuestion(told)
        expect(heard(told.hits), 'changes of the address the stand-in heard of by itself').toEqual([])
        expect(pageViews().map(hit => hit.get('dr'))).toEqual([rules, rules])
        // The link's own event was sent from the first tab, with the question in its address.
        expect(told.hits.filter(hit => hit.get('en') === 'Ruling card link').map(hit => hit.get('dl')))
          .toEqual([`${new URL(baseURL).protocol}//${new URL(baseURL).hostname}/wingsearch/rulings`])
        await speaks(told, baseURL)
        await leave(told)
      })
  })
})
