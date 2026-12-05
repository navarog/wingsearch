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

// GitHub Pages answers /card/<id> with the file card/<id>.html and status 200, and so does the
// test server (see pages-server.mjs). This test does not rest on that: it hands the browser the
// card's own page by name, as on the live site, with the view after it.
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

  // Runs in the page in place of gtag.js, and learns of the page in each way Google's tag can:
  // - It takes the commands the site queued and queues from then on, and sends a hit for every
  //   page view and event, with the page address and the referrer it was given, or else the ones
  //   it reads itself.
  // - As the tag does for a property with "Site search" switched on, it looks in the address bar
  //   itself when it starts, whatever page address it was given, for the names Google reads as a
  //   search, and reports what it finds as a search term.
  // - As the tag does for a property that counts changes of the address as page views, it
  //   remembers the address bar when it starts, wraps the two history functions, and listens for
  //   Back and Forward and for a change of the fragment, in the plain way the tag listens. After
  //   a wrapped call and on each of those events it reports a page view of the address bar as it
  //   is then, with the address it knew before as the page the visitor came from.
  // - As the tag can, it reports a page view when the browser shows the page again from its
  //   back/forward cache: the address bar, and the referrer as the browser has it.
  // Each hit of the last two kinds says in `ep.heard` how the stand-in heard of the change. Its hits
  // name a property that does not exist, so one that got past the route below would count nowhere.
  const STAND_IN = `(() => {
    const given = {}
    const send = (name, extra, address, cameFrom) => {
      if (address === undefined) address = 'page_location' in given ? given.page_location
        : location.protocol + '//' + location.hostname + location.pathname + location.search
      if (cameFrom === undefined) cameFrom = 'page_referrer' in given ? given.page_referrer : document.referrer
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
    let known = location.href
    const moved = how => {
      const now = location.href
      send('page_view', { 'ep.heard': how }, now, known)
      known = now
    }
    for (const method of ['pushState', 'replaceState']) {
      const original = history[method]
      history[method] = function () {
        original.apply(this, arguments)
        moved(method)
      }
    }
    window.addEventListener('popstate', () => moved('popstate'))
    window.addEventListener('hashchange', () => moved('hashchange'))
    window.addEventListener('pageshow', event => {
      if (event.persisted) send('page_view', { 'ep.heard': 'bfcache' }, location.href, document.referrer)
    })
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

  const events = (told: Told) => told.hits.map(hit => hit.get('en'))

  /**
   * The events without the list's own 'Scroll cards', which it sends when it takes its next cards.
   * On a wide screen a list shorter than the window does that once when a card is opened over it,
   * and did before a card was a page; where a test is about a card's events, it is left out and
   * counted: never more than one for each load of the page.
   */
  const eventsOfCards = (told: Told) => {
    const all = events(told)
    expect(all.filter(name => name === 'Scroll cards').length, 'the list took its next cards more than once a load')
      .toBeLessThanOrEqual(all.filter(name => name === 'page_view').length)
    return all.filter(name => name !== 'Scroll cards')
  }

  /** The changes of the address the stand-in heard of by itself: how it heard, and the address it then read. */
  const heard = (hits: URLSearchParams[]) => hits.filter(hit => hit.get('ep.heard')).map(hit => `${hit.get('ep.heard')} ${hit.get('dl')}`)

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
      await settled(told.page, '?find=osprey&food=fish&nest=cavity,ground,platform,wild,none')
      // The page is shown again from the back/forward cache: the address has no view while the
      // scripts of the page hear of it, and has it back right after.
      expect(await shownAgain(told.page), 'the query string while the event was passed round').toBe('')
      await settled(told.page, '?find=osprey&food=fish&nest=cavity,ground,platform,wild,none')
      // A change of the fragment, which a visitor can make by hand.
      await told.page.evaluate(() => { location.hash = 'top' })
      await settled(told.page, '?find=osprey&food=fish&nest=cavity,ground,platform,wild,none#top')
      await toggle(told.page, 'ground')
      await expect.poll(() => events(told).filter(name => name === 'Toggle nest').length).toBe(2)

      expectNoView(told)
      for (const hit of told.hits) expect(new URL(hit.get('dl')).search, `${hit.get('en')}: the page address`).toBe('')
      // Of all those changes of the address the stand-in heard of one by itself, the page shown
      // again, and read the plain address then. The site's own writes, the router's among them, do
      // not pass through the functions it wrapped, and Back, Forward and the fragment end at the site.
      expect(heard(told.hits)).toEqual([`bfcache ${new URL(baseURL).origin}/wingsearch/`])
      // The address each event was sent from is the one it would have had before: the list's.
      expect(told.hits.filter(hit => hit.get('en') === 'Toggle nest').map(hit => hit.get('dl'))).toEqual([site, site])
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

    // The stand-in started with the view in the address bar. Closing the card is a write of the
    // router's, and Back and Forward cross the card.
    await dialog(told.page).getByRole('button', { name: 'Close' }).click()
    await settled(told.page, '?find=osprey&habitat=wetland')
    await told.page.goBack()
    await settled(told.page, `card/${OSPREY.id}?utm_source=test&find=osprey&habitat=wetland`)
    await expect(dialog(told.page)).toHaveCount(1)
    await told.page.goForward()
    await settled(told.page, '?find=osprey&habitat=wetland')
    await expect(dialog(told.page)).toHaveCount(0)
    await openFilters(told.page)
    await toggle(told.page, 'brown power')
    await expect.poll(() => events(told)).toContain('Toggle power')
    expect(told.hits.find(hit => hit.get('en') === 'Toggle power').get('dl')).toBe(site)
    // A reload: the stand-in starts again, on the filtered list this time (which is empty now: the
    // Osprey's power is brown).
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
      await dialog(tab).getByRole('button', { name: 'Close' }).click()
      await openFilters(tab)
      await toggle(tab, 'bowl')
      await expect.poll(() => events(told)).toContain('Toggle nest')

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
    await told.page.locator('mat-panel-title mat-form-field').click()
    await told.page.keyboard.type(SENTENCE)
    await expect(wetland).toBeVisible()
    await settled(told.page, SENTENCE_FIND)
    await expect.poll(() => events(told)).toContain('Main search')
    await wetland.click()
    await expect(wetland).toHaveCount(0)
    await settled(told.page, `${SENTENCE_FIND}&plain=wetland`)
    await openFilters(told.page)
    await toggle(told.page, 'bowl')
    await settled(told.page, `${SENTENCE_FIND}&plain=wetland&nest=cavity,ground,platform,wild,none`)
    await expect.poll(() => events(told)).toContain('Toggle nest')

    // A card, Back and Forward across the removed chip, a page shown again, a reload.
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
    await dialog(told.page).getByRole('button', { name: 'Close' }).click()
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
    await tiles(told.page).filter({ hasText: 'Amethyst Woodstar' }).locator('mat-card').click()
    await settled(told.page, 'card/2000?find=woodstar')
    await dialog(told.page).getByRole('button', { name: 'Close' }).click()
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

  // What a card's page has and its dialog had not: the way back in its bar, the card's name coming
  // into the bar, the keys that scroll it, the two folds of a phone, the row of bonus cards, a click
  // beside the sheet. None of it is an event, and a card's own address is reported without the
  // view after it, as before.
  test('of a card\'s page is nothing more: its bar, its folds, its row of bonus cards and the keys that scroll it send no event', async ({ browser, baseURL }) => {
    const told = await visitor(browser, baseURL, 'granted')
    const site = `${new URL(baseURL).protocol}//${new URL(baseURL).hostname}/wingsearch/`
    const WOODPECKER = { id: 2, name: 'Acorn Woodpecker' }
    const view = '?find=woodpecker&habitat=forest'
    const cardPage = told.page.locator('.card-page')
    const wayBack = cardPage.getByRole('button', { name: 'All cards', exact: true })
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
    // The folds, where the page has them: the one over the tiles and the one over the related rulings.
    const fold = cardPage.locator('details.fold summary')
    if (await fold.count()) {
      await fold.click()
      await expect(cardPage.locator('.fold .tile').first()).toBeVisible()
      await cardPage.locator('details.related summary').click()
      await expect(cardPage.locator('.related .ruling').first()).toBeVisible()
    }
    // The row of bonus cards: a press on one, and the row scrolled.
    const row = cardPage.locator('app-bonus-strip .strip')
    await row.locator('li').first().click()
    await row.evaluate(el => el.scrollTo({ left: 200 }))
    // The way back.
    await wayBack.click()
    await settled(told.page, view)
    await expect(dialog(told.page)).toHaveCount(0)

    // Closed by a click beside the sheet, where the screen has room beside it.
    await tile.click()
    await settled(told.page, `card/${WOODPECKER.id}${view}`)
    const paper = await cardPage.locator('.sheet').boundingBox()
    if (paper.x > 40) await told.page.mouse.click(paper.x / 2, 400)
    else await wayBack.click()
    await settled(told.page, view)
    await expect(dialog(told.page)).toHaveCount(0)

    // The card's own address with the view after it, and the way back from there.
    await told.page.goto(`card/${WOODPECKER.id}${view}`)
    await settled(told.page, `card/${WOODPECKER.id}${view}`)
    await wayBack.click()
    await settled(told.page, view)
    await expect(dialog(told.page)).toHaveCount(0)

    const sent = ['page_view', 'Bird detail', 'Bird detail', 'page_view']
    await expect.poll(() => eventsOfCards(told)).toEqual(sent)
    await told.page.waitForLoadState('networkidle')
    expect(eventsOfCards(told)).toEqual(sent)
    expect(told.hits.filter(hit => hit.get('en') === 'page_view').map(hit => hit.get('dl'))).toEqual([site, `${site}card/${WOODPECKER.id}`])
    expectNoView(told)
    expect(heard(told.hits), 'changes of the address the stand-in heard of by itself').toEqual([])
    await speaks(told, baseURL)
    await leave(told)
  })

  // The rules question page keeps the visitor's question in the address (`/rulings?ask=…`) as the
  // list keeps the view, and by the same code. So what holds for the view above holds for the
  // question, and these walk the same ways a tag learns of a page, on that page.
  test.describe('of a rules question', () => {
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
    const closeCard = (page: Page) => cardDialog(page).getByRole('button', { name: 'Close', exact: true }).click()
    // The way back in the bar of a card's page, as it reads on a card that was opened from a question.
    const backToQuestion = (page: Page) => cardDialog(page).getByRole('button', { name: 'Back to the question', exact: true })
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

        // A result's card. Closing it by its button is a write of the router's, after which the
        // question is put back; Back and Forward cross the card.
        const card = await resultCard(page)
        await card.link.click()
        await expect(cardDialog(page)).toHaveCount(1)
        await expect.poll(() => address(page)).toBe(card.path)
        await closeCard(page)
        await asked(page, TYPED)
        // The card again, left by the way back in its bar: the same write of the router's, with
        // the question put back after it.
        await card.link.click()
        await expect.poll(() => address(page)).toBe(card.path)
        await backToQuestion(page).click()
        await asked(page, TYPED)
        await page.goBack()
        await expect.poll(() => address(page)).toBe(card.path)
        await expect(cardDialog(page)).toHaveCount(1)
        await page.goBack()
        await asked(page, TYPED)
        await page.goForward()
        await expect.poll(() => address(page)).toBe(card.path)
        await page.goForward()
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
        // The way back in the card's bar sent no event of its own: every event of the walk is one
        // the list or the rules question page sends.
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
      // write to the address; closing the card is a write of the router's; Back and Forward cross it.
      await questionBox(page).fill('')
      await type(page, 'utm_source=test&')
      const card = await resultCard(page)
      await card.link.click()
      await expect(cardDialog(page)).toHaveCount(1)
      await closeCard(page)
      await asked(page, TYPED, 'utm_source=test&')
      await page.goBack()
      await expect(cardDialog(page)).toHaveCount(1)
      await page.goForward()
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
        await expect.poll(() => events(told)).toContain('Toggle food')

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
