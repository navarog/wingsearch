import { Page } from '@playwright/test'
import { test, expect, tiles } from './fixtures'

// The one spec that lets the service worker register (playwright.config.ts blocks it everywhere
// else). It is about a visitor who comes back without a connection: the fonts the page needs
// must then be in the worker's cache, or the page is drawn in system fonts with the icons' names
// spelt out. Two things put them there.
//
// The worker fetches the first screen's fonts by itself with every version of the site (the
// `first-screen-fonts` group of ngsw-config.json). That is what a visitor who already has the
// worker depends on: a new version arrives in the background, the next visit runs it, and if
// that visit is offline the page has only what the worker fetched.
//
// Every other font is kept once a request for it has passed through the worker. A first visit
// loads its fonts before the worker exists, so src/app/offline-fonts.ts asks for the loaded
// ones again when the worker takes control.
//
// The checks are on the worker's cache, not on a page loaded offline: offline, the card art the
// worker has not kept fails to load, and the guard in fixtures.ts rightly calls that a failure.
test.use({ serviceWorkers: 'allow' })

const FONT = /\/media\/[^/]+\.(woff2|otf)$/
const fileName = (url: string) => url.split('/').pop()

/** Font files in the service worker's caches, by file name. */
const keptFonts = (page: Page) => page.evaluate(async () => {
  const kept: string[] = []
  for (const name of await caches.keys()) {
    for (const request of await (await caches.open(name)).keys()) {
      if (/\.(woff2|otf)$/.test(request.url)) kept.push(request.url.split('/').pop())
    }
  }
  return kept.sort()
})

/** The fonts the build's worker manifest tells the worker to fetch by itself, by file name. */
async function firstScreenFonts(page: Page): Promise<string[]> {
  const manifest = await (await page.request.get('ngsw.json')).json()
  const group = manifest.assetGroups.find((g: { name: string }) => g.name === 'first-screen-fonts')
  expect(group?.installMode, 'the first-screen-fonts group of ngsw.json').toBe('prefetch')
  return group.urls.map(fileName).sort()
}

/** The font files the page itself asks for from here on, whether or not a worker stands in between. */
function fontsThePageLoads(page: Page): Set<string> {
  const loaded = new Set<string>()
  page.on('request', request => {
    if (!request.serviceWorker() && FONT.test(request.url())) loaded.add(fileName(request.url()))
  })
  return loaded
}

test('the worker fetches the fonts of the first screen by itself', async ({ page, guard }) => {
  test.setTimeout(90_000)
  const group = await firstScreenFonts(page)
  expect(group).not.toEqual([])

  // A document of the site that draws no text in a web font and does not start the app, so that
  // whatever ends up in the worker's cache was fetched by the worker, as it is when a new
  // version of the site installs behind a page that is still running the old one.
  await page.goto('robots.txt')
  await page.evaluate(() => navigator.serviceWorker.register('ngsw-worker.js'))
  await expect.poll(() => keptFonts(page), { timeout: 60_000 }).toEqual(group)

  // And they are the first screen's fonts, no more and no fewer: a font the first screen starts
  // to use has to join the group, and one it no longer uses must not be downloaded for nothing.
  const loaded = fontsThePageLoads(page)
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
  // Not `networkidle`: with a worker in control of the page it does not reliably come.
  const what = 'the fonts the first screen of the home page loads'
  await expect.poll(() => [...loaded].sort(), { message: what, timeout: 15_000 }).toEqual(group)
  await page.evaluate(() => document.fonts.ready)
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  expect([...loaded].sort(), what).toEqual(group)
  expect(guard.blockedAnalytics).toEqual([])
})

test('after one visit the service worker has kept every font the page loaded', async ({ page, guard }) => {
  // The worker registers when the app is stable, or after 30 s at the latest.
  test.setTimeout(90_000)
  const group = await firstScreenFonts(page)
  const loaded = fontsThePageLoads(page)

  // A bonus card's page: its dialog sets text in Jost italic, which the worker does not fetch
  // by itself, and the page has it before the worker exists.
  await page.goto('card/1000')
  await expect(page.locator('.card-detail-panel .card-content > app-bonus-card')).toBeVisible()
  await expect(tiles(page)).toHaveCount(18)
  await page.evaluate(() => document.fonts.ready)
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 60_000 })

  const handedOver = [...loaded].filter(file => !group.includes(file))
  expect(handedOver, 'fonts the page loaded that the worker does not fetch by itself').toContain('jost-latin-wght-italic.woff2')
  await expect.poll(() => keptFonts(page), { timeout: 15_000 }).toEqual([...loaded].sort())
  // The four families that used to come from another host, and the two that never did.
  for (const family of ['jost-', 'open-sans-', 'pangolin-', 'material-icons', 'CardenioModern-', 'Yellowtail-']) {
    expect([...loaded].filter(file => file.startsWith(family)), `a ${family} file`).not.toEqual([])
  }
  expect(guard.blockedAnalytics).toEqual([])
})
