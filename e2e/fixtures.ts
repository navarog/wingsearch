import { test as base, expect, Page, Request } from '@playwright/test'
import { lateContexts } from './late-page'
import { ownServerAnswered, watchOwnServer } from './own-server'
import { FILTERS_BESIDE } from '../src/app/search/filters-beside'

// The site used Google Analytics until December 2026, and asks none of its hosts for anything
// now. Every context refuses these hosts like any other, and a test in which the page so much as
// tried one fails, with a message of its own that names the request. This is the one place of the
// browser tests that names a host of Google's.
//
// The count without cookies (src/app/count.service.ts) is no exception to the guard below either:
// the site sends it under its published name alone, so a build served here never asks the counter
// for anything, and a test in which it did would fail as for any other host. The tests of the
// count show the build under that name and answer the counter with a stand-in (count-stand-in.ts,
// count.spec.ts).
export const GOOGLE = /google-analytics\.com|googletagmanager\.com|analytics\.google\.com|doubleclick\.net/
/** What a test says of a request to one of those hosts. */
export const NO_GOOGLE = 'requests to a host of Google Analytics: the site does not use it, and no page may ask it for anything'

/** Every host of the counter's: the tests' stand-ins for it, the real ones, and the host its own script is served from. */
export const COUNTER = /^https?:\/\/(?:[a-z0-9-]+\.)*(?:count\.invalid|goatcounter\.com|zgo\.at)(?::\d+)?(?:\/|$)/

export interface SiteGuard {
  /** Every request the browser attempted, to any host, in the order it was made. */
  requests: string[]
  /**
   * Addresses of the site whose requests a test expects to fail: what a page asks for without
   * a connection and the service worker has not kept. Empty unless a test adds to it.
   */
  mayFail: RegExp[]
  /**
   * Console errors a test expects: what the router says of an address the app has no route for.
   * Empty unless a test adds to it.
   */
  maySay: RegExp[]
}

/** True for an address the browser has to ask a server for (not `data:`, `blob:` or `about:`). */
const fetched = (url: string) => /^(https?|wss?):/.test(url)

/**
 * `page` here is the stock page plus a guard that fails the test, after it has run, on any of:
 * an uncaught exception; a console error from the site's own code; a request for one of the
 * site's own files that failed or came back 4xx/5xx; a request to a host of Google Analytics;
 * a request to any other host at all. Before it looks at what went wrong in the page it
 * fails on a file that the tests' own server did not answer for when a handler of the test asked it
 * (own-server.ts): that is no fault of the site's, and what went wrong in the page may have come of it.
 *
 * The site serves everything it shows, its fonts included. The one request that may leave it is
 * the count without cookies, from the published site alone. Every request to another host is
 * refused here: nothing a test does reaches Google, the counter or any other server, and a page
 * that asks one fails its test.
 */
export const test = base.extend<{ guard: SiteGuard }>({
  // A run with E2E_LATE_MS set makes every page late, to find a test that reads the page once straight
  // after a press (late-page.ts). The suite and the workflow do not set it: the browser is then handed
  // over with 0, and its contexts are left as they are.
  browser: [async ({ browser }, use) => {
    lateContexts(browser)
    await use(browser)
  }, { scope: 'worker' }],
  guard: [async ({ context, page, baseURL }, use, testInfo) => {
    const origin = new URL(baseURL).origin
    const own = (url: string) => url.startsWith(origin)
    const problems: string[] = []
    const guard: SiteGuard = { requests: [], mayFail: [], maySay: [] }
    const expected = (url: string) => guard.mayFail.some(pattern => pattern.test(url))
    const leaked: string[] = []
    const otherHosts: string[] = []
    const toGoogle: string[] = []

    // From here to the look at the test's end, a file the tests' own server does not answer for fails this test.
    watchOwnServer(testInfo)
    await context.route(url => fetched(url.href) && !own(url.href), route => route.abort('blockedbyclient'))
    context.on('request', (request: Request) => {
      const url = request.url()
      if (!fetched(url)) return
      guard.requests.push(url)
      if (!own(url)) (GOOGLE.test(url) ? toGoogle : otherHosts).push(url)
    })
    context.on('requestfailed', (request: Request) => {
      const url = request.url()
      // ERR_ABORTED is the browser cancelling a load it no longer needs (an image whose card
      // a new search removed), not the server failing it.
      if (own(url) && request.failure()?.errorText !== 'net::ERR_ABORTED' && !expected(url))
        problems.push(`request failed: ${url} (${request.failure()?.errorText})`)
    })
    context.on('requestfinished', (request: Request) => {
      if (fetched(request.url()) && !own(request.url())) leaked.push(request.url())
    })
    context.on('response', response => {
      const url = response.url()
      if (!own(url) || response.status() < 400 || expected(url)) return
      // An address the site has no file for is served by 404.html with status 404, exactly as on
      // GitHub Pages, and the app then routes on the address bar. That is not a failure; anything
      // else 4xx is. (A card's address and the daily puzzle's have a file, card/<id>.html and
      // birdle.html, and are answered with 200.)
      if (response.request().isNavigationRequest() && response.status() === 404) return
      problems.push(`HTTP ${response.status()}: ${url}`)
    })
    page.on('pageerror', error => problems.push(`uncaught: ${error.message}`))
    page.on('console', message => {
      if (message.type() !== 'error') return
      // "Failed to load resource" duplicates the response checks above, which know whose
      // resource it was; the deep-link 404 would otherwise show up here too.
      if (/^Failed to load resource/.test(message.text())) return
      if (guard.maySay.some(pattern => pattern.test(message.text()))) return
      problems.push(`console error: ${message.text()} (${message.location().url})`)
    })

    await use(guard)

    expect(leaked, 'requests to another host that were not blocked').toEqual([])
    expect(toGoogle, NO_GOOGLE).toEqual([])
    expect(otherHosts, 'requests to a host that is not the site (the counter\'s host among them)').toEqual([])
    ownServerAnswered(testInfo)
    expect(problems, 'errors while the page was open').toEqual([])
  }, { auto: true }],
})

export { expect }

/**
 * The page is at this path of the site: '' for the list, 'card/27' for a card. The search text and
 * the filters follow the path in the address (view-address.spec.ts checks what is written there), so
 * a test that searched for its card on the way cannot expect the address to end with the path.
 */
export const expectPath = (page: Page, path: string) =>
  expect(page).toHaveURL(url => url.pathname === `/wingsearch/${path}`)

/**
 * Waits until the card's page that is open draws card `id`.
 *
 * A card's page is in the document before it is drawn. Until the pass that draws it, it is not yet
 * marked as held back (`.card-page.arriving`), so a wait for no page to be held back is true at once
 * there, and so is a wait for the address or for the page's language, which are written before that
 * pass. The pass that draws the card, whose picture is named by the card's id, also marks the page:
 * after this wait `.card-page.arriving` says whether the page shows what it holds. The same goes for
 * a page that goes on to the card from another card.
 */
export const drawsCard = (page: Page, id: number | string) =>
  expect(page.locator('.card-page .sheet .card-content .content-wrapper').first(), `the open page draws card ${id}`)
    .toHaveAttribute('style', new RegExp(`/${id}\\.webp`))

/**
 * The parts of a card's page, as a selector for inside its `.sheet`: the head, the two containers,
 * and what each container holds, down to the parts of the column beside the card.
 */
export const PARTS_OF_A_PAGE = ':scope > *, :scope > .box > *, :scope > .box > .cols > *, :scope > .box > .cols > .rest > *'

/**
 * The Tab key from where a card's page has the keyboard when it opens, its dialog, to "Back" in its
 * bar: the first stop in a window narrower than 860px, and in a wider one the second, after the
 * bar's link to the list.
 */
export async function tabToBack(page: Page) {
  const bar = page.locator('.card-page app-card-page-bar')
  await page.keyboard.press('Tab')
  if (page.viewportSize().width >= 860) {
    await expect(bar.getByRole('link', { name: 'Wingsearch: all cards', exact: true })).toBeFocused()
    await page.keyboard.press('Tab')
  }
  await expect(bar.getByRole('button', { name: 'Back', exact: true })).toBeFocused()
}

/**
 * The search box of the search row: the text box of the row's own field, by its place, whatever language
 * names it (the language picker's own search field is in the page too, among the filters).
 */
export const searchBox = (page: Page) => page.locator('app-search .perch').getByRole('textbox')

/**
 * The page's head stands at rest: the wait of a test that has brought the list to another depth and
 * then holds pixels of the page's head.
 *
 * In a window from 1024px wide the head of the list's page has two forms (src/app/band/head-form.ts).
 * A scroll past the band's two lines changes the form, and for two thirds of a second the site's
 * name, the logo's bird and the doors are on their way between the band and the search row. While
 * they move, a browser draws parts of the search row in layers of their own, and a picture of the row
 * then differs from one of the row at rest by pixels that are no statement of a test: the edge of the
 * row's button to the filters while the name slides, and the curves of the field's pill until the
 * bird has landed (README.md, where it tells of header-hop.spec.ts, has the measure).
 *
 * At rest: the band says the form that the place of its two lines asks for (thin once the lower one
 * has left the window at its top, tall once the upper one is back, either between the two), nothing
 * of the band or of the search row is on its way, and the page has drawn that. Where the head has one
 * form (a narrower window, the puzzle's page, a page without a band) that is so at once.
 * (`within`: how long the wait may take, in ms, where a test holds the wait itself.)
 */
export async function headAtRest(page: Page, within?: number) {
  await expect.poll(() => page.evaluate(() => {
    const band = document.querySelector('app-site-band .band')
    if (!band) return 'at rest'
    const top = (line: string) => band.querySelector(line)?.getBoundingClientRect().top
    const [thin, tall] = [top('.goes-thin'), top('.goes-tall')]
    const asked = thin === undefined || tall === undefined ? ['tall'] : thin < 0 ? ['thin'] : tall >= 0 ? ['tall'] : ['thin', 'tall']
    const form = band.getAttribute('data-head')
    if (!asked.includes(form)) return `the head is ${form} where the page asks for ${asked.join(' or ')}`
    const moving = document.getAnimations().filter(animation => animation.playState !== 'finished' && animation.playState !== 'idle'
      && (animation.effect as KeyframeEffect | null)?.target?.closest('app-site-band, app-search .fieldrow'))
    return moving.length ? `${moving.length} animations of the head on their way` : 'at rest'
  }), { message: 'the page\'s head: the form its place asks for, with nothing of it on its way', timeout: within }).toBe('at rest')
  await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
}

/** Card tiles in the result grid (birds, hummingbirds, bonus cards; not rulings). */
export const tiles = (page: Page) => page.locator('.card-grid .card-tile')

/**
 * How many cards the list's first page holds in the page's window, as the page opens: eighteen,
 * made up to whole rows of the list, which is twenty where four or five cards stand in a row. That
 * is a window 660 to 989px wide, and a window in which the filters stand open beside the list when
 * the page opens (from FILTERS_BESIDE on), where the list has four cards across, and five from
 * 1400px. A list of six across, which a wide window's is once the filters are hidden, holds
 * eighteen, as a list of one, two or three across does.
 */
export const firstPage = (page: Page, filters: 'as the page opens' | 'hidden' = 'as the page opens') => {
  const { width } = page.viewportSize()
  return (width >= 660 && width < 990) || (filters !== 'hidden' && width >= FILTERS_BESIDE) ? 20 : 18
}

/** A bird tile by the name printed on it. */
export const birdTile = (page: Page, name: string) =>
  tiles(page).filter({ has: page.locator('app-bird-card .title', { hasText: new RegExp(`^\\s*${name}\\s*$`) }) })

/** One of the six tiles of the filters that carry a count of the list: a kind of card or a habitat, by the word under its picture. */
export const countTile = (page: Page, word: string) =>
  page.locator('app-search .filters-form button.tile.stats-entry', { has: page.locator('.tile-name', { hasText: new RegExp(`^${word}$`) }) })

/** The "N birds" figure on the tile of the birds, which is the size of the whole result, not of the page. */
// textContent, not innerText: the tiles stand in the filters, which are not drawn while they are closed.
export const birdCount = async (page: Page) => Number((await countTile(page, 'birds').locator('.tile-n').textContent()).trim())

/**
 * What a press on each control among `selector` would hit instead of it: tried at the middle of the
 * control and just inside either end, because two things that overlap by a part can each still own
 * their middle. Each control is first brought on screen, as a player scrolls to it.
 */
export const pressesMissed = (page: Page, selector: string): Promise<{ tried: number, missed: string[] }> =>
  page.evaluate(selector => {
    const name = (el: Element) => el.getAttribute('aria-label') || el.textContent.trim().replace(/\s+/g, ' ').slice(0, 40)
    const missed: string[] = []
    let tried = 0
    for (const el of Array.from(document.querySelectorAll(selector))) {
      el.scrollIntoView({ block: 'nearest', behavior: 'instant' })
      const box = el.getBoundingClientRect()
      const y = box.top + box.height / 2
      for (const x of [box.left + box.width / 2, box.left + 4, box.right - 4]) {
        tried++
        const hit = document.elementFromPoint(x, y)
        if (!hit || !el.contains(hit))
          missed.push(`"${name(el)}" at ${Math.round(x)}, ${Math.round(y)} would hit `
            + (hit ? `<${hit.tagName.toLowerCase()} class="${hit.className}">` : 'nothing'))
      }
    }
    return { tried, missed }
  }, selector)

/**
 * The button of the row under the search row that shows and hides the filters. It says "Filters"
 * while they are hidden and "Hide filters" while they show, and `aria-expanded` either way.
 */
export const filtersButton = (page: Page) => page.locator('app-search .found .filters-toggle')

/** The filters: the region that holds the form. In the page while it is closed too, and not drawn then. */
export const filtersFrame = (page: Page) => page.locator('app-search aside.filters')

/** Whether the filters are open, by what their button says. */
export const filtersOpen = async (page: Page) => (await filtersButton(page).getAttribute('aria-expanded')) === 'true'

// The page draws what a press changed in its next pass, and brings the page to the row after it
// where the filters take the list's place: two frames, which that pass comes before.
const drawn = (page: Page) => page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))

/**
 * Opens the filters where they are closed. In a window from 1080px wide they stand beside the list
 * and are open when the page opens. In a narrower one they are closed then, and open they stand in
 * the list's place: the list is not drawn until `closeFilters`.
 */
export async function openFilters(page: Page) {
  const button = filtersButton(page)
  if (!(await filtersOpen(page))) await button.press('Enter')
  await expect(button).toHaveAttribute('aria-expanded', 'true')
  await expect(filtersFrame(page)).toBeVisible()
  await drawn(page)
}

/**
 * Brings the list back into sight: where the open filters stand in the list's place, which is in a
 * window narrower than 1080px, they are closed. Beside the list they stay as they are.
 */
export async function showList(page: Page) {
  if ((page.viewportSize()?.width ?? 0) < FILTERS_BESIDE && await filtersOpen(page)) await closeFilters(page)
}

/** Closes the filters, the way `openFilters` opens them. */
export async function closeFilters(page: Page) {
  const button = filtersButton(page)
  if (await filtersOpen(page)) await button.press('Enter')
  await expect(button).toHaveAttribute('aria-expanded', 'false')
  await expect(filtersFrame(page)).toBeHidden()
  await drawn(page)
}

/**
 * The language picker's button. It stands in the filters, where the language select stood, so it takes
 * a press only while they are open. Its name is "Language: " and the language's own name.
 */
export const languageButton = (page: Page) => page.locator('app-language-picker .language-button')

/** The name of the language in use, as the picker's button has it: its text, whole at every width, also while the filters are closed. */
export const languageName = (page: Page) => languageButton(page).locator('.name')

/** The picker's panel while it is open. */
export const languagePanel = (page: Page) => page.locator('app-language-picker .panel.shown')

/** A row of the open picker among all languages, by the language's own name. */
export const languageRow = (page: Page, name: string) => page.locator('app-language-picker .rows.all .row')
  .filter({ has: page.locator('.own', { hasText: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }) })

/**
 * Picks a language in the picker, by its own name ("Deutsch"). The panel closes with the pick. The
 * filters are opened for it where they are closed, and closed again after it, so the page is left
 * as it was found.
 */
export async function pickLanguage(page: Page, name: string) {
  const closed = !(await filtersOpen(page))
  if (closed) await openFilters(page)
  await languageButton(page).click()
  await languageRow(page, name).click()
  if (closed) await closeFilters(page)
  await expect(languagePanel(page)).toHaveCount(0)
}
