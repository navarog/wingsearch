import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { BrowserContext, Locator, Page } from '@playwright/test'
import { PNG } from 'pngjs'
import { DAILY_TITLE } from '../src/app/daily/daily-route'
import { ZONE, answerOf, guess, openDaily, reveal, rows, wrongGuesses } from './daily'
import { test, expect, tiles, openFilters, showList, SiteGuard, firstPage } from './fixtures'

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

/**
 * The credits of the historical plates, by card id: a bird has a plate exactly when it has a credit.
 * `page` is where its scan is from, which the credit links to, and `large` says that the plate has
 * a larger picture for a screen with more device pixels.
 */
const PLATES: Record<string, { page: string, large?: string }> =
  JSON.parse(readFileSync(join(__dirname, '..', 'src/assets/data/plates.json'), 'utf8')).plates

/** The page and what it is made of, as paths under the site's folder. */
const path = (url: string, baseURL: string) => url.slice(baseURL.length).replace(/\?.*$/, '')

/**
 * The files in the service worker's store, as paths under the site's folder: those of its groups of
 * files, or with `everyGroup` those of its groups of data as well. A historical plate, which a
 * visitor who has chosen no "Bird display" is shown on the cards, is kept in a group of data.
 */
const keptFiles = (page: Page, baseURL: string, everyGroup = false) => page.evaluate(async ({ base, groups }) => {
  const kept: string[] = []
  for (const name of await caches.keys()) {
    // The worker keeps the files of each group in a cache of its own, named "…:assets:<group>:cache" or "…:data:<group>:cache".
    if (!new RegExp(`:(?:${groups}):[^:]+:cache$`).test(name)) continue
    for (const request of await (await caches.open(name)).keys()) kept.push(request.url.slice(base.length))
  }
  return kept.sort()
}, { base: baseURL, groups: everyGroup ? 'assets|data' : 'assets' })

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
 * A tile can be below the screen. A click alone scrolls to its tile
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
 * The address of a bird's silhouette, when the visit with a connection did not load it
 * (`shown` are the pictures it did load).
 *
 * The list takes its next 18 cards once it has been scrolled 70% of the way down, and a scroll
 * to a tile can be that far. Those
 * cards are rows below the screen, made ready ahead of the visitor. No visit has shown them, so
 * the worker cannot have their birds, and such a card is drawn without its bird and with nothing
 * broken in its place: the bird is a background of the card (the second test looks at that). A
 * card of the list also asks for its picture only when it comes near the screen, so a scroll
 * brings cards near that the visit with a connection never was near. A request for one of these
 * birds may fail. A request for a bird the visit showed may not, and neither may a request for
 * anything else.
 *
 * A historical plate is another matter, and is not read here: for a plate the worker asks the
 * network before it looks at what it keeps, so its own request fails for a plate it keeps as well.
 */
const notShown = (shown: string[]) => {
  const silhouettes = shown.filter(bird => /\/birds\/\d+\.webp$/.test(bird)).map(bird => bird.match(/(\d+)\.webp$/)[1])
  return new RegExp(`/assets/cards/birds/(?!(?:${silhouettes.join('|')})\\.webp$)\\d+\\.webp$`)
}
/** A card's own picture of the two kinds a visitor who has chosen nothing is shown: the silhouette, or the plate of a bird that has one. */
const CARD_PICTURE = /\/assets\/cards\/birds(?:-plates)?\/\d+\.webp$/
/**
 * The files of the part about the bird, which the page of a bird that has the part asks for when it opens: the
 * bird's own file and the part's style sheet. The worker keeps them of the pages a visit has read, and asks the
 * network for them first. Without them the page is the page without the part.
 */
const THE_PART = /\/assets\/(?:data\/)?bird-side\//

/**
 * The id of each tile's card, in the list's order: a bird's tile names it in the address of its
 * picture, once the card is near the screen and painted. Nothing for a card that still waits for
 * its picture, and nothing for another kind of tile.
 */
const cardsOfTiles = (page: Page) => tiles(page).evaluateAll(all => all.map(tile =>
  Number(tile.querySelector<HTMLElement>('.content-wrapper')?.style.backgroundImage.match(/\/(\d+)\.webp/)?.[1] ?? 0)))

/** The pictures the cards of the list are painted with, as paths under the site's folder. */
const paintedWith = (page: Page) => page.locator('.card-grid .card-tile .content-wrapper').evaluateAll(all => all
  .map(card => /assets\/cards\/birds(?:-plates)?\/\d+\.webp/.exec((card as HTMLElement).style.backgroundImage)?.[0]).filter(Boolean))

/** The first screen, the filter panel and a card opened from the list, all with every picture. */
async function expectWholeFirstScreen(page: Page, lost: string[]) {
  await expect(tiles(page)).toHaveCount(firstPage(page))
  expect(await page.locator('img').count(), 'pictures on the first screen').toBeGreaterThan(100)
  await openFilters(page)
  expect(await brokenPictures(page), 'broken pictures on the first screen, with the filter panel open').toEqual([])
  expect(lost, 'requests that failed on the first screen').toEqual([])

  // The first bird of the list that has no historical plate. The page of a bird that has one asks
  // for the plate's credit and its picture as well, and what that page is without a connection
  // has tests of its own below; which bird the list begins with is not what this one stands on.
  // Where that bird has the part about the bird, its page asks for the part's files as well: no visit
  // has read that page, so the worker does not have them, and each test here lets them fail.
  // The list again: in a narrow window it is not drawn while the filters stand in its place.
  await showList(page)
  const plain = tiles(page).nth((await cardsOfTiles(page)).findIndex(id => id > 0 && !PLATES[id]))
  await scrollToTile(page, plain)
  await plain.click()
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
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await page.evaluate(() => document.fonts.ready)
  await page.waitForLoadState('networkidle')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 60_000 })
  const missing = async (files: Iterable<string>) => {
    const kept = await keptFiles(page, baseURL, true)
    return [...files].filter(file => !kept.includes(file))
  }
  await expect.poll(() => missing(upFront), { message: 'files the worker has yet to fetch by itself', timeout: 60_000 }).toEqual([])
  // What the page loaded before the worker was there is handed to the worker. This waits for
  // that and does not insist: the visit without a connection is the test, and says more.
  // The birds it loaded are those of the cards near the first screen, which is what the list is
  // painted with: the plate of a bird that has one, and the silhouette of every other.
  const birds = [...loaded].filter(file => /^assets\/cards\/birds(?:-plates)?\/\d+\.webp$/.test(file))
  expect(birds.length, 'bird pictures the first screen loaded').toBeGreaterThanOrEqual(8)
  expect((await paintedWith(page)).filter(file => !birds.includes(file)), 'pictures of painted cards that the visit did not load').toEqual([])
  expect(birds.filter(file => /birds-plates/.test(file)).length, 'historical plates among them').toBeGreaterThan(0)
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
  // And so are the files of the part about the bird, where the bird of the opened card has that part.
  guard.mayFail.push(THE_PART)
  // The birds of the cards the list makes ready below the screen, which no visit has shown.
  guard.mayFail.push(notShown(birds))
  // For a plate's picture the worker asks the network before it looks at what it keeps, and that
  // request of its own fails, for a plate it keeps as well. What the page is answered for the
  // plates of the first screen is read below: each of them, from the worker's store.
  guard.mayFail.push(PLATE_PICTURE)
  // The birds of the first screen are there as well: the worker has them from the visit.
  const answered = new Set<string>()
  page.on('response', response => {
    if (response.fromServiceWorker() && response.status() === 200) answered.add(path(response.url(), baseURL))
  })
  await page.reload()
  await expectWholeFirstScreen(page, lost)
  expect(birds.filter(bird => !answered.has(bird)), 'bird pictures of the first screen that the worker did not have').toEqual([])
})

const BY_ITSELF = 'what the worker fetches by itself draws every symbol, and holds no bird picture, preview or page'
test(BY_ITSELF, async ({ page, context, guard, baseURL }) => {
  test.setTimeout(150_000)
  // A visitor who has answered the cookie question.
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
  // Nobody has seen a card yet, so no bird's own picture is kept, silhouette or plate. A card is then
  // drawn without its bird, and without a broken picture in its place: the bird is a background of the card.
  guard.mayFail.push(CARD_PICTURE, /\/assets\/data\/species\/en\.json$/)
  // Nor has anybody opened a bird's page, which is what fetches the file of the players' pictures,
  // the list of the birds that have a map of recorded sightings and, for a bird that has the part
  // about the bird, the files of that part.
  guard.mayFail.push(/\/assets\/data\/community-art\.json$/, /\/assets\/data\/bird-sightings\/index\.json$/)
  guard.mayFail.push(THE_PART)
  const birds: string[] = []
  context.on('requestfailed', request => {
    if (CARD_PICTURE.test(request.url())) birds.push(path(request.url(), baseURL))
  })
  await page.goto('./')
  await expectWholeFirstScreen(page, lost)
  // Every card that came near the screen asked for its bird, plates among them, and none arrived.
  const painted = await paintedWith(page)
  expect(painted.length, 'cards of the list that asked for their bird').toBeGreaterThanOrEqual(8)
  expect(painted.filter(file => /birds-plates/.test(file)).length, 'cards that asked for a historical plate').toBeGreaterThan(0)
  await expect.poll(() => painted.filter(file => !birds.includes(file)), 'bird pictures that were asked for and are not known to have failed')
    .toEqual([])
})

// ---- the page of a bird that has a historical plate ----
//
// Such a page shows the plate to every visitor, whatever they chose for the cards. It asks for the
// file of credits and the file of boxes when it opens and for the plate's picture when the plate's
// place comes into view. The worker fetches none of them by itself: the two files are files of its
// lazy group, kept once a visit has asked for them, and the pictures are a group of their own that
// asks the network first and keeps what a visit was shown. So without a connection there are three
// such pages:
// with neither file kept, the page of a bird without a plate;
// with the files and the bird's picture kept, the page as with a connection;
// with the files kept and not the picture, the plate's frame, empty, over the plate's credit.
// The last is known and left as it is (a picture of the "Fan art" part that does not arrive leaves
// its place empty over its credit too); whether the place should be given up then is open.
//
// A visitor who has chosen nothing for the cards is shown the plates on the cards of the list, and
// the picture a card is painted with is the file the page's plate is drawn from on a screen with
// one device pixel, and the file it falls back on where the larger picture does not arrive. So for
// that visitor the worker has the picture of every bird whose card a visit has shown, and the
// third page is met only for a bird whose card no visit with a connection was near. A visitor who
// chose the silhouettes has the picture only of a page that was read down to its plate, and meets
// the third page for every other bird. Each is held here.

const CREDITS = /\/assets\/data\/plates\.json$/
const BOXES = /\/assets\/data\/plate-boxes\.json$/
const PLATE_PICTURE = /\/assets\/cards\/birds-plates\/(?:large\/)?\d+\.webp$/
/** What a page asks for besides its plate and may not get: the cards' silhouettes, which the worker has of the birds a visit has shown, and four more. */
const BESIDE_THE_PLATE = [
  /\/assets\/cards\/birds\/\d+\.webp$/, /\/assets\/data\/species\/en\.json$/, /\/assets\/data\/community-art\.json$/,
  // The part about the bird, on the birds that have one: the worker asks the network for its files first, as for a plate's picture.
  /\/assets\/(?:data\/)?bird-side\//,
  // The map of recorded sightings: the list of the birds that have one, which a card's page asks for, and a bird's own file.
  /\/assets\/data\/bird-sightings\//,
  // The fan drawing of the "Fan art" part, on the birds that have one: it is asked for when its place comes near.
  /\/assets\/cards\/birds-robbie\/\d+\.webp$/,
]

const openPage = (page: Page) => page.locator('.card-page')
const plate = (page: Page) => openPage(page).locator('app-page-plate')

/** One visit with a connection, to the list: the worker is in control when it ends and has what it fetches by itself. */
async function visitTheList(page: Page, baseURL: string) {
  const upFront = await fetchedUpFront(page, baseURL)
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await page.evaluate(() => document.fonts.ready)
  await page.waitForLoadState('networkidle')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 60_000 })
  const missing = async () => {
    const kept = await keptFiles(page, baseURL)
    return upFront.filter(file => !kept.includes(file))
  }
  await expect.poll(missing, { message: 'files the worker has yet to fetch by itself', timeout: 60_000 }).toEqual([])
}

/** Opens a bird's page from its tile in the list, and returns the bird's name once the page shows what it holds. */
async function openFromTheList(page: Page, id: number): Promise<string> {
  const tile = tiles(page).nth((await cardsOfTiles(page)).indexOf(id))
  const name = (await tile.locator('app-bird-card .title').textContent()).trim()
  await scrollToTile(page, tile)
  await tile.click()
  await expect(openPage(page).locator('.card-content .content-wrapper').first()).toHaveAttribute('style', new RegExp(`/${id}\\.webp`))
  await expect(openPage(page)).not.toHaveClass(/arriving/)
  await expect(openPage(page).locator('.rail.links-pending')).toHaveCount(0)
  await expect(page.locator('.mat-mdc-dialog-surface', { has: openPage(page) })).toHaveCSS('transform', 'none')
  await expect(openPage(page).locator('.sheet h1')).toHaveText(name)
  return name
}

/** Leaves the open page for the list it was opened from. */
async function backToTheList(page: Page) {
  await page.keyboard.press('Escape')
  await expect(openPage(page)).toHaveCount(0)
}

/** The lines of the credit under the page's plate, as they read. */
const creditLines = (page: Page) => plate(page).locator('figcaption > span').evaluateAll(lines => lines.map(line => line.textContent.trim()))

/** Brings the plate's place into view, where the page puts the picture in, and returns the picture's element. */
async function plateInView(page: Page) {
  await plate(page).locator('.frame').evaluate(frame => frame.scrollIntoView({ block: 'center', behavior: 'instant' }))
  const picture = plate(page).locator('img')
  await expect(picture).toHaveCount(1)
  return picture
}

const NO_FILE_KEPT = 'after a visit to the list alone, the page of a bird that has a plate is the page of a bird without one, without a connection, '
  + 'beside a card that is painted with the plate'
test(NO_FILE_KEPT, async ({ page, context, guard, baseURL, isMobile }) => {
  test.setTimeout(150_000)
  await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
  await visitTheList(page, baseURL)
  // The visitor has chosen nothing, so the cards near the first screen are painted with plates,
  // and the page hands the worker what it loaded before the worker was there.
  const shown = (await paintedWith(page)).filter(file => /birds-plates/.test(file))
  expect(shown.length, 'cards of the first screen that are painted with a plate').toBeGreaterThan(0)
  const yetToKeep = async () => {
    const kept = await keptFiles(page, baseURL, true)
    return shown.filter(file => !kept.includes(file))
  }
  await expect.poll(yetToKeep, { message: 'plates of the list\'s cards that the worker has yet to keep', timeout: 20_000 }).toEqual([])

  await goOffline(page, context, guard)
  const lost = lostRequests(context, guard, baseURL)
  guard.mayFail.push(...BESIDE_THE_PLATE)
  // The page asks for the plate's credit and for where its bird is in the picture, and neither file arrives.
  guard.mayFail.push(CREDITS, BOXES)
  // For a plate's picture the worker asks the network before it looks at what it keeps, and that
  // request of its own fails; the plate of a card that no visit was near does not arrive at all.
  guard.mayFail.push(PLATE_PICTURE)
  const asked: string[] = []
  const fromTheWorker: string[] = []
  page.on('request', request => {
    if (/\/assets\/(?:data\/plate|cards\/birds-plates\/large\/)/.test(request.url())) asked.push(path(request.url(), baseURL))
  })
  page.on('response', response => {
    if (response.fromServiceWorker() && response.status() === 200) fromTheWorker.push(path(response.url(), baseURL))
  })
  await page.reload()
  await expect(tiles(page)).toHaveCount(firstPage(page))
  const bird = (await cardsOfTiles(page)).find(id => PLATES[id])
  expect(bird, 'a bird on the first screen that has a plate').toBeTruthy()
  await openFromTheList(page, bird)

  // The card of the page is painted with the plate, which the worker has from the list.
  await expect(openPage(page).locator('.card-content .content-wrapper').first())
    .toHaveAttribute('style', new RegExp(`assets/cards/birds-plates/${bird}\\.webp`))
  expect(fromTheWorker, 'what the worker answered from its store').toContain(`assets/cards/birds-plates/${bird}.webp`)
  // A plate is never shown without its credit: the place is given up, and the page is the page of a bird without a plate.
  await expect(plate(page)).toHaveCount(0)
  await expect(openPage(page)).not.toHaveClass(/with-plate/)
  if (!isMobile) {
    // No column is kept for a plate: the fan art has the container "Bird" to itself.
    const columns = await openPage(page).locator('.sheet > .bird-box')
      .evaluate(box => getComputedStyle(box).gridTemplateColumns.trim().split(/\s+/).length)
    expect(columns, 'columns of the container "Bird"').toBe(1)
  }
  await openPage(page).evaluate(scroller => scroller.scrollTo(0, scroller.scrollHeight))
  expect(await brokenPictures(page), 'broken pictures on the page').toEqual([])
  expect(asked.sort(), 'what the page asked for of the plates\' two files and their larger pictures')
    .toEqual(['assets/data/plate-boxes.json', 'assets/data/plates.json'])
  expect(lost, 'requests that failed besides those').toEqual([])
})

const ONE_PAGE_READ = 'after a visit that read a bird\'s page down to its plate, that page is whole without a connection, '
for (const silhouettes of [false, true]) test(ONE_PAGE_READ + (silhouettes
  ? 'and the plate of a bird that was not read is an empty frame over its credit, for a visitor who chose the silhouettes'
  : 'and the plate of a bird that was not read is drawn from the picture its card was painted with, for a visitor who chose nothing'
), async ({ page, context, guard, baseURL }) => {
  test.setTimeout(150_000)
  await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
  if (silhouettes) await context.addCookies([{ name: 'assetPack', value: 'silhouette', url: baseURL }])
  await visitTheList(page, baseURL)
  // Two birds of the first screen whose plate has a larger picture: a screen with more device
  // pixels is given that one, so each screen of the tests has a file of its own to keep and to miss.
  const [read, unread] = (await cardsOfTiles(page)).filter(id => PLATES[id]?.large)
  expect(unread, 'two birds on the first screen whose plate has a larger picture').toBeTruthy()
  const dense = await page.evaluate(() => matchMedia('(min-resolution: 1.5dppx)').matches)

  // With a connection: the first bird's page, read down to its plate.
  await openFromTheList(page, read)
  await expect(plate(page).locator('figcaption .credit')).not.toBeEmpty()
  const drawnOnline = await plateInView(page)
  await expect.poll(() => drawnOnline.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true)
  const online = { lines: await creditLines(page), picture: await drawnOnline.getAttribute('src') }
  expect(online.picture, 'the file of the plate on this screen').toBe(`assets/cards/birds-plates/${dense ? 'large/' : ''}${read}.webp`)
  // The worker keeps what passed through it: the two files and this bird's picture. For a visitor
  // who chose nothing it also has the plate the other bird's card is painted with in the list,
  // handed to it by the page; for one who chose the silhouettes nothing has asked for that file.
  const file = `assets/cards/birds-plates/${unread}.webp`
  const notKept = () => page.evaluate(async ({ base, files }) => {
    const missing = new Set(files)
    for (const name of await caches.keys())
      for (const request of await (await caches.open(name)).keys()) missing.delete(request.url.slice(base.length))
    return [...missing]
  }, { base: baseURL, files: ['assets/data/plates.json', 'assets/data/plate-boxes.json', online.picture, ...silhouettes ? [] : [file]] })
  await expect.poll(notKept, { message: 'files of the page that the worker has yet to keep', timeout: 20_000 }).toEqual([])
  await backToTheList(page)

  await goOffline(page, context, guard)
  const lost = lostRequests(context, guard, baseURL)
  guard.mayFail.push(...BESIDE_THE_PLATE)
  // For a plate's picture the worker asks the network before it looks at what it keeps. That
  // request of its own fails for either bird; what the page is answered for the two birds' plates
  // is read below. (The plate of another card that no visit was near does not arrive either.)
  guard.mayFail.push(PLATE_PICTURE)
  const ofTheTwo = new RegExp(`/assets/cards/birds-plates/(?:large/)?(?:${read}|${unread})\\.webp$`)
  const refused: string[] = []
  page.on('response', response => {
    if (ofTheTwo.test(response.url()) && response.status() !== 200)
      refused.push(`${path(response.url(), baseURL)}: ${response.status()}${response.fromServiceWorker() ? ' from the worker' : ''}`)
  })
  await page.reload()
  await expect(tiles(page)).toHaveCount(firstPage(page))

  // The bird whose page was read: the plate and its credit, as with a connection.
  await openFromTheList(page, read)
  await expect(plate(page).locator('figcaption .credit')).not.toBeEmpty()
  expect(await creditLines(page), 'the credit without a connection').toEqual(online.lines)
  const kept = await plateInView(page)
  await expect.poll(() => kept.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0), 'the plate\'s picture has arrived')
    .toBe(true)
  expect(await kept.getAttribute('src')).toBe(online.picture)
  expect(await brokenPictures(page), 'broken pictures on the page that was read').toEqual([])
  expect(refused, 'pictures of the pack the page was refused, on the page that was read').toEqual([])
  await backToTheList(page)

  // A bird whose page was not read: the worker has the credits and the boxes, and no larger picture of this plate.
  const name = await openFromTheList(page, unread)
  await expect(plate(page).locator('figcaption .source a')).toHaveAttribute('href', PLATES[unread].page)
  const lines = await creditLines(page)
  expect(lines.length, 'lines of the credit').toBeGreaterThanOrEqual(3)
  const missed = await plateInView(page)
  // A screen that is given the larger picture asks for that one first, gives it up and asks for the card's.
  await expect(missed).toHaveAttribute('src', file)
  // The picture still says what it is to a screen reader.
  expect(await missed.getAttribute('alt')).toBe(`${name}: ${lines[0]}`)
  if (!silhouettes) {
    // The card's picture is the one the bird's card in the list was painted with, and the worker has it:
    // the plate is drawn, with its credit under it, and only the larger picture was asked for in vain.
    await expect.poll(() => missed.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0), 'the plate\'s picture has arrived')
      .toBe(true)
    expect(refused, 'what the page was answered for the pictures of this plate')
      .toEqual(dense ? [`assets/cards/birds-plates/large/${unread}.webp: 504 from the worker`] : [])
    expect(await brokenPictures(page), 'pictures of the page that did not arrive').toEqual([])
    const [frame, caption] = [await plate(page).locator('.frame').boundingBox(), await plate(page).locator('figcaption').boundingBox()]
    expect(caption.y, 'the credit begins under the frame').toBeGreaterThanOrEqual(frame.y + frame.height - 0.5)
    expect(lost, 'requests that failed besides those').toEqual([])
    return
  }
  await expect.poll(() => missed.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth === 0), 'the picture has failed').toBe(true)
  expect(refused, 'what the page was answered for the pictures of this plate').toEqual([
    ...dense ? [`assets/cards/birds-plates/large/${unread}.webp: 504 from the worker`] : [],
    `${file}: 504 from the worker`,
  ])
  expect(await brokenPictures(page), 'pictures of the page that did not arrive').toEqual([file])
  // Nothing is drawn in the frame, no sign of a broken picture either: inside its border it is one colour.
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  const frame = await plate(page).locator('.frame').boundingBox()
  expect(frame.height, 'the height of the empty frame').toBeGreaterThan(frame.width / 2 - 1)
  const inside = { x: frame.x + 6, y: frame.y + 6, width: frame.width - 12, height: frame.height - 12 }
  const shot = PNG.sync.read(await page.screenshot({ clip: inside, scale: 'css' }))
  const colours = new Set<string>()
  for (let at = 0; at < shot.data.length; at += 4) colours.add(shot.data.subarray(at, at + 3).join(' '))
  expect([...colours], 'colours inside the frame').toHaveLength(1)
  // The credit stands under it, every line shown.
  const caption = await plate(page).locator('figcaption').boundingBox()
  expect(caption.y, 'the credit begins under the frame').toBeGreaterThanOrEqual(frame.y + frame.height - 0.5)
  for (const line of await plate(page).locator('figcaption > span').all()) await expect(line).toBeVisible()
  expect(lost, 'requests that failed besides those').toEqual([])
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
    guard.mayFail.push(CARD_PICTURE)
    const response = await openDaily(page)
    expect(response.status(), 'the answer to /birdle without a connection').toBe(200)
    expect(response.fromServiceWorker(), 'answered by the service worker').toBe(true)
    // The worker answers with the list's page, whose title is the list's; the app puts the puzzle's there.
    await expect(page).toHaveTitle(DAILY_TITLE)

    await guess(page, wrongGuesses(1)[0])
    await guess(page, answerOf()['Common name'])
    await expect(reveal(page).locator('.result')).toHaveText('Solved in 2!')
    await expect(rows(page)).toHaveCount(2)

    // The two birds' pictures are not kept, the plate of a bird that has one or the silhouette of
    // another: nobody has been shown them here. Each is asked for and does not arrive. Beside a
    // guess it is not drawn. The reveal's card is the list's own and paints its bird as a
    // background, so nothing stands in the bird's place there, and the card has every symbol:
    // those the worker fetched by itself.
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
  })
})
