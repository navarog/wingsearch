import { Browser, BrowserContext, Page } from '@playwright/test'
import { test, expect, searchBox, tiles, birdTile, openFilters, ANALYTICS } from './fixtures'

// The view in the address: the search text and every filter are kept in the query string, so a
// link shows the same list, a reload keeps it and Back undoes the last change. These walk it the
// way a player does, at both sizes, and with the guard of fixtures.ts on every page.

// Osprey: base game, wetland, platform nest, brown power, a fish to play.
const OSPREY = { id: 182, name: 'Osprey' }
// One of the cards whose rulings link to the card itself.
const AVOCET = { id: 3, name: 'American Avocet' }

const dialog = (page: Page) => page.getByRole('dialog')
const banner = (page: Page) => page.getByRole('region', { name: 'May we count your visit?' })

/** The address without the site's own start: `?nest=bowl`, `card/182?nest=bowl`, or nothing. */
const address = (page: Page) => page.url().replace(/^.*\/wingsearch\//, '')

/** The figures of the stats bar: bonus cards, hummingbirds, birds and the three habitats. */
const figures = (page: Page) => page.locator('.stats-entry').allTextContents().then(all => all.map(text => text.trim()))

/** The names on the cards drawn so far, in the order they are drawn. */
const names = (page: Page) => tiles(page).locator('.title').allTextContents().then(all => all.map(text => text.trim()))

/** What a visitor would compare between two windows: the figures and the cards in order. */
const list = async (page: Page) => ({ figures: await figures(page), names: await names(page) })

const toggle = (page: Page, name: string) => page.getByRole('img', { name: `Toggle ${name}`, exact: true }).click()
const switchedOff = (page: Page, name: string) =>
  page.getByRole('img', { name: `Toggle ${name}`, exact: true }).evaluate(image => !!image.closest('.inactive'))

/** The list has been drawn for the view the address names. */
async function settled(page: Page, expected: string | RegExp) {
  await expect.poll(() => address(page)).toMatch(typeof expected === 'string' ? new RegExp(`^${escape(expected)}$`) : expected)
  await expect(tiles(page).first()).toBeVisible()
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** The screen and input of the project the test runs in, for a browser profile the test opens itself. */
const device = () => {
  const { viewport, deviceScaleFactor, isMobile, hasTouch } = test.info().project.use
  return { viewport, deviceScaleFactor, isMobile, hasTouch, serviceWorkers: 'block' as const }
}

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
  await toggle(page, 'bowl')
  await toggle(page, 'fish')
  await page.getByRole('slider', { name: 'Fewest eggs' }).focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await settled(page, '?find=heron&food=fish&nest=cavity,ground,platform,wild,none&eggs=2-6')
  await expect(birdTile(page, 'Great Blue Heron')).toBeVisible()
  const filtered = await list(page)
  expect(filtered.figures).not.toEqual(everything)

  await page.reload()

  await settled(page, '?find=heron&food=fish&nest=cavity,ground,platform,wild,none&eggs=2-6')
  await expect(birdTile(page, 'Great Blue Heron')).toBeVisible()
  expect(await list(page)).toEqual(filtered)
  // The form says what the list shows.
  await expect(searchBox(page)).toHaveValue('heron')
  await openFilters(page)
  expect(await switchedOff(page, 'bowl')).toBe(true)
  expect(await switchedOff(page, 'cavity')).toBe(false)
  await expect(page.getByRole('slider', { name: 'Fewest eggs' })).toHaveAttribute('aria-valuenow', '2')
})

test('the address copied from one browser opens the same list in the same order in another', async ({ page, browser, baseURL }) => {
  await page.goto('./')
  await openFilters(page)
  await toggle(page, 'wild')
  await toggle(page, 'brown power')
  await toggle(page, 'British Birds')
  await page.getByRole('slider', { name: 'Most points' }).focus()
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowLeft')
  await settled(page, '?power=pink,white,teal,yellow&nest=bowl,cavity,ground,platform,none&points=0-5&promo=asia,ca,europe,nz,us')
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

  await toggle(page, 'platform')
  await settled(page, '?nest=bowl,cavity,ground,wild,none')
  const first = await figures(page)
  await toggle(page, 'pink power')
  await settled(page, '?power=brown,white,teal,yellow&nest=bowl,cavity,ground,wild,none')
  const second = await figures(page)
  expect(new Set([everything.join(), first.join(), second.join()]).size).toBe(3)

  await page.goBack()
  await settled(page, '?nest=bowl,cavity,ground,wild,none')
  await expect.poll(() => figures(page)).toEqual(first)
  expect(await switchedOff(page, 'pink power')).toBe(false)
  expect(await switchedOff(page, 'platform')).toBe(true)

  await page.goBack()
  await settled(page, '')
  await expect.poll(() => figures(page)).toEqual(everything)
  expect(await switchedOff(page, 'platform')).toBe(false)

  await page.goForward()
  await page.goForward()
  await settled(page, '?power=brown,white,teal,yellow&nest=bowl,cavity,ground,wild,none')
  await expect.poll(() => figures(page)).toEqual(second)
  expect(await switchedOff(page, 'pink power')).toBe(true)
})

test('a search is one step back however many letters it has, and so is a slider however far it moves', async ({ page }) => {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
  const everything = await figures(page)

  await searchBox(page).pressSequentially('osprey')
  await settled(page, '?find=osprey')
  await expect(birdTile(page, OSPREY.name)).toBeVisible()
  await openFilters(page)
  await page.getByRole('slider', { name: 'Fewest points' }).focus()
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight')
  await page.getByRole('slider', { name: 'Most points' }).focus()
  for (let i = 0; i < 2; i++) await page.keyboard.press('ArrowLeft')
  await settled(page, '?find=osprey&points=3-7')

  await page.goBack()
  await settled(page, '?find=osprey')
  await expect(page.getByRole('slider', { name: 'Fewest points' })).toHaveAttribute('aria-valuenow', '0')
  await expect(page.getByRole('slider', { name: 'Most points' })).toHaveAttribute('aria-valuenow', '9')

  await page.goBack()
  await settled(page, '')
  await expect(searchBox(page)).toHaveValue('')
  await expect.poll(() => figures(page)).toEqual(everything)

  await page.goForward()
  await settled(page, '?find=osprey')
  await expect(searchBox(page)).toHaveValue('osprey')
  await expect(birdTile(page, OSPREY.name)).toBeVisible()
})

test('Back from the first view leaves the site', async ({ page }) => {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
  await openFilters(page)
  await toggle(page, 'ground')
  await settled(page, '?nest=bowl,cavity,platform,wild,none')

  // One step back for the one change made...
  await page.goBack()
  await settled(page, '')
  expect(await switchedOff(page, 'ground')).toBe(false)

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

  await birdTile(page, OSPREY.name).locator('mat-card').click()
  await expect(dialog(page).locator('.card-content .title')).toHaveText(OSPREY.name)
  await settled(page, `card/${OSPREY.id}?find=osprey&food=fish`)

  // A reload on the card: the same card over the same list.
  await page.reload()
  await expect(dialog(page).locator('.card-content .title')).toHaveText(OSPREY.name)
  await settled(page, `card/${OSPREY.id}?find=osprey&food=fish`)

  await dialog(page).getByRole('button', { name: 'Close' }).click()
  await expect(dialog(page)).toHaveCount(0)
  await settled(page, '?find=osprey&food=fish')
  expect(await list(page)).toEqual(filtered)
  await expect(searchBox(page)).toHaveValue('osprey')

  // Back and Forward between the list and the card, as before the view was in the address.
  await page.goBack()
  await expect(dialog(page).locator('.card-content .title')).toHaveText(OSPREY.name)
  await settled(page, `card/${OSPREY.id}?find=osprey&food=fish`)
  await page.goForward()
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

  await dialog(page).getByRole('button', { name: 'Close' }).click()
  await expect(dialog(page)).toHaveCount(0)
  await settled(page, '?habitat=wetland&nest=platform')
  expect(await figures(page)).toEqual(behind)
  await openFilters(page)
  expect(await switchedOff(page, 'platform')).toBe(false)
  expect(await switchedOff(page, 'bowl')).toBe(true)
})

// GitHub Pages answers /card/<id> with the file card/<id>.html and status 200, which the test
// server does not do (it falls back to 404.html, see pages-server.mjs). Here the card's own page
// is what the browser gets, as on the live site, with the view after it.
test('the card page the build wrote opens the same way with a view after its address', async ({ page }) => {
  await page.route(url => url.pathname.endsWith(`/card/${OSPREY.id}`), async route => {
    const built = await route.fetch({ url: route.request().url().replace(/(\?.*)?$/, '.html') })
    await route.fulfill({ response: built })
  })

  const response = await page.goto(`card/${OSPREY.id}?habitat=wetland&nest=platform`)

  expect(response.status()).toBe(200)
  expect(await response.text()).toContain('<link rel="canonical" href="https://navarog.github.io/wingsearch/card/182">')
  await expect(page).toHaveTitle(/Osprey/)
  await expect(dialog(page).locator('.card-content .title')).toHaveText(OSPREY.name)
  await settled(page, `card/${OSPREY.id}?habitat=wetland&nest=platform`)
  await dialog(page).getByRole('button', { name: 'Close' }).click()
  await settled(page, '?habitat=wetland&nest=platform')
})

test('a link in a ruling to the card that is open adds no step to the history', async ({ page }) => {
  await page.goto('./?habitat=wetland')
  await searchBox(page).fill('avocet')
  await settled(page, '?find=avocet&habitat=wetland')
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

  // Half of it can: that half is shown, a number past the slider's end is held at the end, and a
  // parameter that is not the view's is left alone.
  await page.goto('./?nest=PLATFORM,burrow&eggs=9-2&points=5-77&utm_source=test&habitat=-forest')
  await settled(page, '?utm_source=test&habitat=-forest&nest=platform&eggs=2-6&points=5-9')
  await openFilters(page)
  await expect(page.getByRole('slider', { name: 'Fewest eggs' })).toHaveAttribute('aria-valuenow', '2')
  await expect(page.getByRole('slider', { name: 'Most eggs' })).toHaveAttribute('aria-valuenow', '6')
  await expect(page.getByRole('slider', { name: 'Most points' })).toHaveAttribute('aria-valuenow', '9')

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
  const stored = async (page: Page) => Object.fromEntries((await page.context().cookies())
    .filter(cookie => /^(language|expansion\.)/.test(cookie.name)).map(cookie => [cookie.name, cookie.value]))

  test('is not changed by a link, and comes back at the plain address', async ({ page }) => {
    await page.goto('./')
    // Preferences are only stored once the banner is answered.
    await banner(page).getByRole('button', { name: 'Decline' }).click()
    await openFilters(page)
    await toggle(page, 'British Birds')
    await page.getByRole('combobox', { name: 'Language' }).click()
    await page.getByRole('option', { name: 'Deutsch' }).click()
    await expect(tiles(page).first().locator('.title')).toHaveText('Abbott-Tölpel')
    // Their own choices need nothing in the address.
    expect(address(page)).toBe('')
    const mine = await stored(page)
    expect(mine.language).toBe('de')
    expect(mine['expansion.promoUK']).toBe('0')
    const home = await list(page)

    // Someone's link: the base game alone, no promo packs, in French.
    await page.goto('./?fanart=on&expansion=base&promo=&lang=fr')
    await settled(page, '?fanart=on&expansion=base&promo=&lang=fr')
    await expect(page.locator('.language-select img').first()).toHaveAttribute('alt', 'Français')
    expect(await figures(page)).not.toEqual(home.figures)
    expect(await stored(page)).toEqual(mine)

    // Switching one pack on in that view stores that one switch, not the link's other sets.
    await openFilters(page)
    await toggle(page, 'Birds of Canada')
    await settled(page, '?fanart=on&expansion=base&promo=ca&lang=fr')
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
    await settled(page, '?fanart=on&expansion=base&promo=&lang=de')
    await expect(page.locator('.language-select img').first()).toHaveAttribute('alt', 'Deutsch')
    await page.reload()
    await settled(page, '?fanart=on&expansion=base&promo=&lang=de')

    expect(await stored(page)).toEqual({})
  })
})

test.describe('the language', () => {
  test('is in the address beside a search that is not in English, and the link opens in it', async ({ page, browser, baseURL }) => {
    await page.goto('./')
    await openFilters(page)
    await page.getByRole('combobox', { name: 'Language' }).click()
    await page.getByRole('option', { name: 'Deutsch' }).click()
    await expect(tiles(page).first().locator('.title')).toHaveText('Abbott-Tölpel')
    // A language alone needs no parameter: it is the visitor's own.
    expect(address(page)).toBe('')

    await searchBox(page).fill('Fischadler')
    await settled(page, '?find=Fischadler&lang=de')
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
    await expect(birdTile(theirs, 'Fischadler')).toBeVisible()
    expect(await names(theirs)).toEqual(await names(page))
    await other.close()
  })

  test('of a link with filters and no search is the reader\'s own', async ({ page, browser, baseURL }) => {
    await page.goto('./')
    await openFilters(page)
    await page.getByRole('combobox', { name: 'Language' }).click()
    await page.getByRole('option', { name: 'Deutsch' }).click()
    await toggle(page, 'bowl')
    await settled(page, '?nest=cavity,ground,platform,wild,none')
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
  const TAG = 'https://www.googletagmanager.com/gtag/js?id=G-G2MRDF5R18'

  // Runs in the page in place of gtag.js: takes the commands the site queued and queues from then
  // on, and sends a hit for every page view and event. It also stands where a tag that follows the
  // history would stand, and reports every address a wrapped history function is handed. And it
  // does what the tag does for a property with "Site search" switched on: when it starts it looks
  // in the address bar itself, whatever page address it was given, for the names Google reads as
  // a search, and reports what it finds as a search term. Its hits name a property that does not
  // exist, so one that got past the route below would count nowhere.
  const STAND_IN = `(() => {
    const given = {}
    const send = (name, extra) => {
      const address = 'page_location' in given ? given.page_location
        : location.protocol + '//' + location.hostname + location.pathname + location.search
      const cameFrom = 'page_referrer' in given ? given.page_referrer : document.referrer
      const hit = new URLSearchParams({ v: '2', tid: 'G-STANDIN000', en: name, dl: address, dr: cameFrom, dt: document.title,
        ul: given.site_language || '', ...extra })
      fetch('https://www.google-analytics.com/g/collect?' + hit, { method: 'POST', mode: 'no-cors', keepalive: true }).catch(() => {})
    }
    const run = command => {
      const [what, first, second] = Array.from(command)
      if (what === 'set' && typeof first === 'string') given[first] = second
      else if (what === 'set') Object.assign(given, first)
      else if (what === 'config') {
        send('page_view', {})
        const inAddressBar = new URLSearchParams(location.search)
        const name = ['q', 's', 'search', 'query', 'keyword'].find(name => inAddressBar.get(name))
        if (name) send('view_search_results', { 'ep.search_term': inAddressBar.get(name) })
      }
      else if (what === 'event') {
        const { event_category: category = '', event_label: label = '' } = second || {}
        send(first, { 'ep.category': category, 'ep.label': label })
      }
    }
    const queue = window.dataLayer = window.dataLayer || []
    queue.forEach(run)
    const push = queue.push.bind(queue)
    queue.push = (...commands) => { commands.forEach(run); return push(...commands) }
    for (const method of ['pushState', 'replaceState']) {
      const original = history[method]
      history[method] = function (state, unused, url) {
        send('history', { 'ep.method': method, 'ep.url': String(url) })
        return original.apply(this, arguments)
      }
    }
  })()`

  interface Told {
    /** Every request the page attempted to an analytics host. */
    attempts: string[]
    /** The Referer header of each of them. */
    referrers: string[]
    /** The hits the stand-in sent, as their parameters. */
    hits: URLSearchParams[]
    /** Uncaught errors in the page. */
    errors: string[]
    page: Page
    context: BrowserContext
  }

  /** A visitor in a browser of their own, whose requests to the analytics hosts are answered here. */
  async function visitor(browser: Browser, baseURL: string, consent?: 'granted' | 'denied'): Promise<Told> {
    const context = await browser.newContext({ ...device(), baseURL })
    const told: Told = { attempts: [], referrers: [], hits: [], errors: [], page: null, context }
    if (consent) await context.addCookies([{ name: 'consent', value: consent, url: baseURL }])
    await context.route(url => !url.href.startsWith(new URL(baseURL).origin), route => {
      const url = route.request().url()
      if (!ANALYTICS.test(url)) return route.abort('blockedbyclient')
      told.attempts.push(url)
      told.referrers.push(route.request().headers().referer || '')
      if (url === TAG) return route.fulfill({ contentType: 'text/javascript', body: STAND_IN })
      if (url.startsWith('https://www.google-analytics.com/g/collect?')) {
        told.hits.push(new URL(url).searchParams)
        return route.fulfill({ status: 204, body: '' })
      }
      return route.abort('blockedbyclient')
    })
    told.page = await context.newPage()
    told.page.on('pageerror', error => told.errors.push(error.message))
    return told
  }

  /** The end of a visit: nothing went wrong in the page meanwhile. */
  async function leave(told: Told) {
    expect(told.errors, 'uncaught errors in the page').toEqual([])
    await told.context.close()
  }

  const VIEW = /[?&](find|kind|rulings|habitat|food|power|nest|beak|eggs|points|wingspan|cost|bonus|fanart|expansion|promo|lang)=/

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
      const name = `${hit.get('en')} ${hit.get('ep.method') || ''}`
      for (const [key, value] of hit) {
        expect(value, `${name}: ${key}`).not.toMatch(VIEW)
      }
    }
  }

  const events = (told: Told) => told.hits.map(hit => hit.get('en'))

  test('is nothing at all before a choice and after Decline, whatever the address holds', async ({ browser, baseURL }) => {
    const told = await visitor(browser, baseURL)
    await told.page.goto('./?find=osprey&food=fish')
    await expect(birdTile(told.page, OSPREY.name)).toBeVisible()
    await openFilters(told.page)
    await toggle(told.page, 'bowl')
    await settled(told.page, '?find=osprey&food=fish&nest=cavity,ground,platform,wild,none')
    await told.page.goBack()
    await settled(told.page, '?find=osprey&food=fish')
    await told.page.waitForLoadState('networkidle')
    expect(told.attempts).toEqual([])

    await banner(told.page).getByRole('button', { name: 'Decline' }).click()
    await toggle(told.page, 'bowl')
    await settled(told.page, '?find=osprey&food=fish&nest=cavity,ground,platform,wild,none')
    await told.page.reload()
    await settled(told.page, '?find=osprey&food=fish&nest=cavity,ground,platform,wild,none')
    await told.page.waitForLoadState('networkidle')
    expect(told.attempts).toEqual([])
    await leave(told)
  })

  test('after Accept on a filtered view has no view in it: the page view, the events, a card, Back and Forward',
    async ({ browser, baseURL }) => {
      const told = await visitor(browser, baseURL)
      const site = `${new URL(baseURL).protocol}//${new URL(baseURL).hostname}/wingsearch/`
      await told.page.goto('./')
      await searchBox(told.page).fill('osprey')
      await openFilters(told.page)
      await toggle(told.page, 'fish')
      await settled(told.page, '?find=osprey&food=fish')
      expect(told.attempts).toEqual([])

      await banner(told.page).getByRole('button', { name: 'Accept' }).click()
      await expect.poll(() => events(told)).toContain('page_view')
      expect(told.hits.find(hit => hit.get('en') === 'page_view').get('dl')).toBe(site)

      // Events of the site's own, with the view in the address all the while.
      await toggle(told.page, 'bowl')
      await settled(told.page, '?find=osprey&food=fish&nest=cavity,ground,platform,wild,none')
      await expect.poll(() => events(told)).toContain('Toggle nest')
      await birdTile(told.page, OSPREY.name).locator('mat-card').click()
      await settled(told.page, `card/${OSPREY.id}?find=osprey&food=fish&nest=cavity,ground,platform,wild,none`)
      await dialog(told.page).getByRole('button', { name: 'Close' }).click()
      await settled(told.page, '?find=osprey&food=fish&nest=cavity,ground,platform,wild,none')
      await told.page.goBack()
      await settled(told.page, `card/${OSPREY.id}?find=osprey&food=fish&nest=cavity,ground,platform,wild,none`)
      await told.page.goBack()
      await settled(told.page, '?find=osprey&food=fish&nest=cavity,ground,platform,wild,none')
      await told.page.goBack()
      await settled(told.page, '?find=osprey&food=fish')
      await told.page.goForward()
      await toggle(told.page, 'ground')
      await expect.poll(() => events(told).filter(name => name === 'Toggle nest').length).toBe(2)

      expectNoView(told)
      for (const hit of told.hits) expect(new URL(hit.get('dl')).search, `${hit.get('en')}: the page address`).toBe('')
      // The router's own addresses did pass through the history functions a tag could watch, as
      // they always have; the view never did.
      const watched = told.hits.filter(hit => hit.get('en') === 'history').map(hit => hit.get('ep.url'))
      expect(watched).toContain(`/wingsearch/card/${OSPREY.id}`)
      expect(watched.filter(url => url.includes('?'))).toEqual([])
      // The address each event was sent from is the one it would have had before: the list's.
      expect(told.hits.filter(hit => hit.get('en') === 'Toggle nest').map(hit => hit.get('dl'))).toEqual([site, site])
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

    await dialog(told.page).getByRole('button', { name: 'Close' }).click()
    await settled(told.page, '?find=osprey&habitat=wetland')
    await openFilters(told.page)
    await toggle(told.page, 'brown power')
    await expect.poll(() => events(told)).toContain('Toggle power')

    expectNoView(told)
    expect(told.hits.find(hit => hit.get('en') === 'Toggle power').get('dl')).toBe(site)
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

      expectNoView(told)
      // What the tag is told is what it read before the view was kept in the address: the list's own address.
      expect(pageViews().map(hit => hit.get('dr'))).toEqual([list, list])
      await leave(told)
    })

  test('on a visit that filters nothing is given no page address: the tag reads the plain one itself', async ({ browser, baseURL }) => {
    const told = await visitor(browser, baseURL, 'granted')
    await told.page.goto('./')
    await expect(tiles(told.page)).toHaveCount(18)
    await tiles(told.page).first().locator('mat-card').click()
    await expect(dialog(told.page)).toHaveCount(1)
    await dialog(told.page).getByRole('button', { name: 'Close' }).click()
    await expect(dialog(told.page)).toHaveCount(0)
    await expect.poll(() => events(told)).toContain('page_view')

    const commands = await told.page.evaluate(() => (window as any).dataLayer.map((command: ArrayLike<unknown>) => Array.from(command)[0]))
    const set = await told.page.evaluate(() => (window as any).dataLayer.map((command: ArrayLike<unknown>) => Array.from(command))
      .filter((command: unknown[]) => command[0] === 'set').map((command: unknown[]) => JSON.stringify(command.slice(1))))
    expect(commands.slice(0, 3)).toEqual(['js', 'set', 'config'])
    expect(set).toEqual(['[{"site_language":"en"}]'])
    await leave(told)
  })
})
