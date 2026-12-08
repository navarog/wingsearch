import { BrowserContext, Locator, Page } from '@playwright/test'
import { DAILY_TITLE } from '../src/app/daily/daily-route'
import { ZONE, answerOf, guess, openDaily, reveal, rows, wrongGuesses } from './daily'
import { test, expect, tiles, openFilters, SiteGuard } from './fixtures'

// A visitor who comes back without a connection. With offline-fonts.spec.ts these are the specs
// that let the service worker register (playwright.config.ts blocks it everywhere else).
//
// The worker keeps a file under assets/ or media/ only once a request for it has passed through
// the worker, and a first visit loads everything before the worker exists. So after one visit
// the worker had the page, its scripts and its fonts, and not one picture: every symbol on a
// card, every icon of the filter panel and the background came back as a broken picture.
// Two things put them there now, and each has a test here.
//
// The worker fetches the pictures any screen of cards is drawn with by itself, with every
// version of the site (the `first-screen-pictures` group of ngsw-config.json), as it does the
// fonts. And when the worker takes control, the page asks once more for what it has loaded
// (src/app/offline-files.ts), which is how the worker comes by the birds of the cards on screen.
//
// These tests do load pages without a connection, and the guard in fixtures.ts still fails them
// on a request that fails: each test names the few it expects to (`guard.mayFail`).
test.use({ serviceWorkers: 'allow' })

/** The page and what it is made of, as paths under the site's folder. */
const path = (url: string, baseURL: string) => url.slice(baseURL.length).replace(/\?.*$/, '')

/** The files in the service worker's store, as paths under the site's folder. */
const keptFiles = (page: Page, baseURL: string) => page.evaluate(async base => {
  const kept: string[] = []
  for (const name of await caches.keys()) {
    // The worker keeps the files of each group in a cache of its own, named "…:assets:<group>:cache".
    if (!/:assets:[^:]+:cache$/.test(name)) continue
    for (const request of await (await caches.open(name)).keys()) kept.push(request.url.slice(base.length))
  }
  return kept.sort()
}, baseURL)

/** The files the build's worker manifest tells the worker to fetch by itself. */
async function fetchedUpFront(page: Page, baseURL: string): Promise<string[]> {
  const manifest = await (await page.request.get('ngsw.json')).json()
  const groups: { installMode: string, urls: string[] }[] = manifest.assetGroups
  const folder = new URL(baseURL).pathname
  const files = groups.filter(group => group.installMode === 'prefetch').flatMap(group => group.urls)
    .map(url => url.slice(folder.length)).sort()
  expect(files, 'the files ngsw.json has the worker fetch by itself').toContain('index.html')
  return files
}

/**
 * Cuts the connection, for the page and for the worker, and makes sure it is cut: a file the
 * worker does not keep is asked for through the worker, and must not arrive.
 */
async function goOffline(page: Page, context: BrowserContext, guard: SiteGuard) {
  guard.mayFail.push(/\/robots\.txt\?without-a-connection$/)
  // The worker looks for a new version of the site now and then, and cannot reach it.
  guard.mayFail.push(/\/ngsw\.json\?ngsw-cache-bust=/)
  await context.setOffline(true)
  const status = await page.evaluate(() => fetch('robots.txt?without-a-connection', { cache: 'no-store' }).then(r => r.status, () => 0))
  expect(status, 'the answer to a request for a file the worker does not keep, without a connection').not.toBe(200)
}

/** Requests of the page for the site's own files that fail from here on, but for the expected ones. */
function lostRequests(context: BrowserContext, guard: SiteGuard, baseURL: string): string[] {
  const lost: string[] = []
  const note = (url: string, how: string) => {
    if (url.startsWith(baseURL) && !guard.mayFail.some(pattern => pattern.test(url))) lost.push(`${url.slice(baseURL.length)} (${how})`)
  }
  context.on('requestfailed', request => {
    if (request.failure()?.errorText !== 'net::ERR_ABORTED') note(request.url(), request.failure()?.errorText)
  })
  context.on('response', response => {
    if (response.status() >= 400) note(response.url(), `HTTP ${response.status()}`)
  })
  return lost
}

/**
 * Waits until every picture on the page has arrived or failed, and returns the ones that
 * failed: a picture with no width of its own is what the browser draws as a broken picture.
 */
async function brokenPictures(page: Page): Promise<string[]> {
  await page.evaluate(() => document.fonts.ready)
  // The footer's picture is loaded when it comes near the screen; until then it is neither.
  const waiting = () => page.evaluate(() => [...document.images].filter(img => !img.complete && img.loading !== 'lazy').length)
  await expect.poll(waiting, { message: 'pictures still arriving', timeout: 15_000 }).toBe(0)
  return page.evaluate(() => {
    const broken = [...document.images].filter(img => img.complete && img.naturalWidth === 0)
    return [...new Set(broken.map(img => img.getAttribute('src')))]
  })
}

/**
 * Brings a tile onto the screen as a visitor does before clicking it, and returns once the page
 * has been told of the scroll: the browser tells it with the next frame it draws.
 *
 * With the filter panel open every tile is below the screen. A click alone scrolls to its tile
 * too, but its dialog then pins the page, which reads as scrolled back to the top, and whether
 * the list had heard of the scroll by then differed from run to run. It had when what Playwright
 * does between the scroll and the click, a snapshot of the page for its trace above all, took
 * longer than a frame. A visitor's own scroll is always heard, so that is the order here.
 */
async function scrollToTile(page: Page, tile: Locator) {
  await tile.scrollIntoViewIfNeeded()
  await page.evaluate(() => new Promise(requestAnimationFrame))
}

/**
 * The address of a bird's own picture, when the visit with a connection did not load it
 * (`shown` are the pictures it did load).
 *
 * The list takes its next 18 cards once it has been scrolled 70% of the way down, and on the
 * desktop screen the scroll to the first tile under the open filter panel is that far. Those
 * cards are rows below the screen, made ready ahead of the visitor. No visit has shown them, so
 * the worker cannot have their birds, and such a card is drawn without its bird and with nothing
 * broken in its place: the bird is a background of the card (the second test looks at that). A
 * request for one of these birds may fail. A request for a bird the visit showed may not, and
 * neither may a request for anything else.
 */
const notShown = (shown: string[]) =>
  new RegExp(`/assets/cards/birds/(?!(?:${shown.map(bird => bird.match(/(\d+)\.webp$/)[1]).join('|')})\\.webp$)\\d+\\.webp$`)

/** The first screen, the filter panel and a card opened from the list, all with every picture. */
async function expectWholeFirstScreen(page: Page, lost: string[]) {
  await expect(tiles(page)).toHaveCount(18)
  expect(await page.locator('img').count(), 'pictures on the first screen').toBeGreaterThan(100)
  await openFilters(page)
  expect(await brokenPictures(page), 'broken pictures on the first screen, with the filter panel open').toEqual([])
  expect(lost, 'requests that failed on the first screen').toEqual([])

  await scrollToTile(page, tiles(page).first())
  await tiles(page).first().click()
  const card = page.locator('.card-detail-panel .card-content > app-bird-card')
  await expect(card).toBeVisible()
  await expect(card.locator('img').first()).toBeVisible()
  expect(await brokenPictures(page), 'broken pictures with a card opened from the list').toEqual([])
  // The text of the dialog is in the site's own fonts too: none of them failed to load.
  const failedFonts = await page.evaluate(() => [...document.fonts].filter(face => face.status === 'error').map(face => face.family))
  expect(failedFonts, 'fonts that failed to load').toEqual([])
  expect(lost, 'requests that failed with a card opened from the list').toEqual([])
}

const WHOLE = 'after one visit the first screen, the filters and an opened card are whole without a connection'
test(WHOLE, async ({ page, context, guard, baseURL }) => {
  // The worker registers when the app is stable, or after 30 s at the latest.
  test.setTimeout(150_000)
  const upFront = await fetchedUpFront(page, baseURL)
  const loaded = new Set<string>()
  page.on('request', request => {
    if (!request.serviceWorker() && /^(assets|media)\//.test(path(request.url(), baseURL))) loaded.add(path(request.url(), baseURL))
  })

  // One visit with a connection, and no more than a look: the list, as it comes up.
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
  await page.evaluate(() => document.fonts.ready)
  await page.waitForLoadState('networkidle')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 60_000 })
  const missing = async (files: Iterable<string>) => {
    const kept = await keptFiles(page, baseURL)
    return [...files].filter(file => !kept.includes(file))
  }
  await expect.poll(() => missing(upFront), { message: 'files the worker has yet to fetch by itself', timeout: 60_000 }).toEqual([])
  // What the page loaded before the worker was there is handed to the worker. This waits for
  // that and does not insist: the visit without a connection is the test, and says more.
  const birds = [...loaded].filter(file => /^assets\/cards\/birds\/\d+\.webp$/.test(file))
  expect(birds.length, 'bird pictures the first screen loaded').toBeGreaterThanOrEqual(12)
  await expect.poll(() => missing(loaded), { timeout: 20_000 }).toEqual([]).catch(() => undefined)

  await goOffline(page, context, guard)
  const lost = lostRequests(context, guard, baseURL)
  // The links to eBird and Wikipedia under an opened card: their list is fetched when a card is
  // first opened, and they lead to other sites. Without a connection the row is not drawn.
  guard.mayFail.push(/\/assets\/data\/species\/en\.json$/)
  // The file of the pictures players sent is fetched when a bird's page is first opened, too.
  // Without it the page's "Fan art" part has no player's picture and does not say that there is none.
  guard.mayFail.push(/\/assets\/data\/community-art\.json$/)
  // And so is the list of the birds that have a map of recorded sightings. Without it the page has no such map.
  guard.mayFail.push(/\/assets\/data\/bird-sightings\/index\.json$/)
  // The birds of the cards the list makes ready below the screen, which no visit has shown.
  guard.mayFail.push(notShown(birds))
  // The birds of the first screen are there as well: the worker has them from the visit.
  const answered = new Set<string>()
  page.on('response', response => {
    if (response.fromServiceWorker() && response.status() === 200) answered.add(path(response.url(), baseURL))
  })
  await page.reload()
  await expectWholeFirstScreen(page, lost)
  expect(birds.filter(bird => !answered.has(bird)), 'bird pictures of the first screen that the worker did not have').toEqual([])
  expect(guard.blockedAnalytics).toEqual([])
})

const BY_ITSELF = 'what the worker fetches by itself draws every symbol, and holds no bird picture, preview or page'
test(BY_ITSELF, async ({ page, context, guard, baseURL }) => {
  test.setTimeout(150_000)
  // A visitor who has answered the cookie question; its two pictures are not fetched up front.
  await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
  const upFront = await fetchedUpFront(page, baseURL)
  const pictures = upFront.filter(file => /\.(webp|svg|png|jpg)$/.test(file))
  expect(pictures.length, 'pictures the worker fetches by itself').toBeGreaterThan(100)
  const BIG = /^(preview\/|card\/|assets\/cards\/birds|assets\/data\/)|\.(html|xml|jpg)$/
  expect(upFront.filter(file => BIG.test(file) && file !== 'index.html'), 'big things the worker fetches by itself').toEqual([])

  // A document of the site that does not start the app, so that whatever ends up in the
  // worker's store was fetched by the worker: what a visitor who already has the worker gets
  // when a new version of the site arrives behind a page that still runs the old one.
  const asked: string[] = []
  context.on('request', request => {
    if (request.serviceWorker()) asked.push(path(request.url(), baseURL))
  })
  await page.goto('robots.txt')
  await page.evaluate(() => navigator.serviceWorker.register('ngsw-worker.js'))
  await expect.poll(() => keptFiles(page, baseURL), { timeout: 90_000 }).toEqual(upFront)
  // The worker asked the server for each of them itself, and for nothing big.
  expect(pictures.filter(file => !asked.includes(file)), 'pictures the worker did not ask for').toEqual([])
  expect(asked.filter(file => BIG.test(file) && file !== 'index.html'), 'big things the worker asked the server for').toEqual([])

  await goOffline(page, context, guard)
  const lost = lostRequests(context, guard, baseURL)
  // Nobody has seen a card yet, so no bird's own picture is kept. A card is then drawn without
  // its bird, and without a broken picture in its place: the bird is a background of the card.
  guard.mayFail.push(/\/assets\/cards\/birds\/\d+\.webp$/, /\/assets\/data\/species\/en\.json$/)
  // Nor has anybody opened a bird's page, which is what fetches the file of the players' pictures
  // and the list of the birds that have a map of recorded sightings.
  guard.mayFail.push(/\/assets\/data\/community-art\.json$/, /\/assets\/data\/bird-sightings\/index\.json$/)
  const birds: string[] = []
  context.on('requestfailed', request => {
    if (/\/assets\/cards\/birds\/\d+\.webp$/.test(request.url())) birds.push(request.url())
  })
  await page.goto('./')
  await expectWholeFirstScreen(page, lost)
  expect(birds.length, 'bird pictures that could not be loaded').toBeGreaterThanOrEqual(12)
  expect(guard.blockedAnalytics).toEqual([])
})

// Birdle, the daily puzzle, is a page of its own and its code is not in the first load: the worker
// fetches it by itself, like the other scripts. So a visitor who has the worker and has never
// opened the puzzle can open it and play it without a connection. The birds' own pictures are
// only the ones this browser has been shown; beside a guess and in the reveal a picture may be
// missing, and then nothing is drawn in its place, as on a card of the list.
test.describe('the daily puzzle', () => {
  test.use(ZONE)

  const PLAYED = 'opens and is played without a connection, with nothing broken where a bird\'s picture is missing'
  test(PLAYED, async ({ page, context, guard, baseURL }) => {
    test.setTimeout(150_000)
    await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
    const upFront = await fetchedUpFront(page, baseURL)
    // The worker with what it fetched by itself and nothing else: no page of the app was opened.
    await page.goto('robots.txt')
    await page.evaluate(() => navigator.serviceWorker.register('ngsw-worker.js'))
    await expect.poll(() => keptFiles(page, baseURL), { timeout: 90_000 }).toEqual(upFront)

    await goOffline(page, context, guard)
    const lost = lostRequests(context, guard, baseURL)
    guard.mayFail.push(/\/assets\/cards\/birds\/\d+\.webp$/)
    const response = await openDaily(page)
    expect(response.status(), 'the answer to /birdle without a connection').toBe(200)
    expect(response.fromServiceWorker(), 'answered by the service worker').toBe(true)
    // The worker answers with the list's page, whose title is the list's; the app puts the puzzle's there.
    await expect(page).toHaveTitle(DAILY_TITLE)

    await guess(page, wrongGuesses(1)[0])
    await guess(page, answerOf()['Common name'])
    await expect(reveal(page).locator('.result')).toHaveText('Solved in 2!')
    await expect(rows(page)).toHaveCount(2)

    // The two birds' pictures are not kept: nobody has been shown them here. Each is asked for and
    // does not arrive. Beside a guess it is not drawn. The reveal's card is the list's own and
    // paints its bird as a background, so nothing stands in the bird's place there, and the card
    // has every symbol: those the worker fetched by itself.
    const pictures = page.locator('app-daily-row img.thumb')
    await expect(pictures).toHaveCount(2)
    await expect.poll(() => pictures.evaluateAll((all: HTMLImageElement[]) => all.every(picture => picture.complete))).toBe(true)
    const drawn = await pictures.evaluateAll((all: HTMLImageElement[]) =>
      all.map(picture => `${picture.naturalWidth > 0 ? 'arrived' : 'missing'}, ${getComputedStyle(picture).visibility}`))
    expect(drawn, 'the pictures of the two guesses').toEqual(Array(2).fill('missing, hidden'))
    const card = reveal(page).locator('.card')
    await expect(card.locator('app-bird-card .title')).toHaveText(answerOf()['Common name'])
    const symbols = card.locator('app-bird-card img')
    await expect.poll(() => symbols.evaluateAll((all: HTMLImageElement[]) => all.every(picture => picture.complete))).toBe(true)
    const broken = await symbols.evaluateAll((all: HTMLImageElement[]) =>
      all.filter(picture => !picture.naturalWidth).map(picture => picture.getAttribute('src')))
    expect(await symbols.count(), 'symbols on the reveal\'s card').toBeGreaterThan(3)
    expect(broken, 'symbols of the reveal\'s card that did not arrive').toEqual([])
    // The reveal arrives with a movement; its card is measured once that has ended.
    await expect.poll(() => page.evaluate(() => document.getAnimations().length), { message: 'movements still running' }).toBe(0)
    const box = await card.boundingBox()
    expect(box.height / box.width, 'the shape of the card without its bird').toBeCloseTo(43 / 28, 2)
    expect(lost, 'requests that failed without a connection').toEqual([])
    expect(guard.blockedAnalytics).toEqual([])
  })
})
