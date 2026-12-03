import { Page } from '@playwright/test'
import { test, expect, tiles, openFilters } from './fixtures'

// The one spec that lets the service worker register (playwright.config.ts blocks it everywhere
// else). A first visit loads its fonts before the worker exists, and the worker keeps a font only
// once a request for it has passed through it, so src/app/offline-fonts.ts asks for the loaded
// fonts again when the worker takes control. Without that the worker's cache has no font after a
// first visit, and a visitor who comes back without a connection gets system fonts and the icons'
// names spelt out.
//
// The check is on the worker's cache, not on a page loaded offline: offline, the card art the
// worker has not kept fails to load, and the guard in fixtures.ts rightly calls that a failure.
test.use({ serviceWorkers: 'allow' })

const FONT = /\/media\/[^/]+\.(woff2|otf)$/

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

test('after one visit the service worker has kept every font the page loaded', async ({ page, guard }) => {
  // The worker registers when the app is stable, or after 30 s at the latest.
  test.setTimeout(90_000)
  // What the page itself asked for, whether or not a worker stood in between.
  const loaded = new Set<string>()
  page.on('request', request => {
    if (!request.serviceWorker() && FONT.test(request.url())) loaded.add(request.url().split('/').pop())
  })

  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
  await openFilters(page)
  await page.evaluate(() => document.fonts.ready)
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 60_000 })

  await expect.poll(() => keptFonts(page), { timeout: 15_000 }).toEqual([...loaded].sort())
  // The four families that used to come from another host, and the two that never did.
  for (const family of ['jost-', 'open-sans-', 'pangolin-', 'material-icons', 'CardenioModern-', 'Yellowtail-']) {
    expect([...loaded].filter(file => file.startsWith(family)), `a ${family} file`).not.toEqual([])
  }
  expect(guard.blockedAnalytics).toEqual([])
})
