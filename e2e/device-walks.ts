import { Browser } from '@playwright/test'
import { pickSets } from './controls-walk'
import { Counted, counted } from './count-stand-in'
import { answerOf, at, guess, helpSheet, reveal, wrongGuesses } from './daily'
import { expect, openFilters, pickLanguage, tiles } from './fixtures'

// What a visit leaves on a visitor's device, and which hosts it asks, walk by walk.
//
// Each walk is one visitor in a browser of their own that holds nothing, shown the build under the
// site's published name (the count without cookies is sent from there alone), with the counter
// answered by the tests' stand-in. After each step that matters the walk takes a look: every cookie
// of every host, every key of the page's two storages, every database, every cache, every service
// worker, and every host a request went to since the walk began. kept-on-device.spec.ts holds each
// look to the list in kept-on-device.json, so a change that stores something new, or asks a new
// host, is red until the list says it.

/** A bird with rulings, a plate, fan art, the part about the bird and both maps. */
const AVOCET = 3
/** A page of another site, which a walk goes to and comes Back from. No server has this name. */
export const ELSEWHERE = 'https://elsewhere.invalid/'

/** What a browser holds for the site, and which hosts it asked, at one moment of a walk. */
export interface Look {
  /** Where in the walk the look was taken. */
  at: string
  /** Every cookie of every host: its name and value, the folder it is on, and how long it lasts. */
  cookies: string[]
  localStorage: string[]
  sessionStorage: string[]
  indexedDB: string[]
  /** Every cache by its name, with the version in a service worker's own names written as `<version>`. */
  caches: string[]
  /** The scope of every service worker. */
  workers: string[]
  /** Every host a request went to since the walk began. */
  hosts: string[]
}

export interface Walk {
  name: string
  /** Lets the site's service worker register, as a visitor's browser does. */
  worker?: boolean
  does(told: Counted, look: (at: string) => Promise<void>): Promise<void>
}

/** A count leaves when its page is drawn, or, where four have just left, within the next second and a tenth. */
const rested = (told: Counted) => told.page.waitForTimeout(1500)

async function list(told: Counted, path = './') {
  await told.page.goto(path)
  await expect(tiles(told.page).first()).toBeVisible()
  await told.page.waitForLoadState('load')
}

async function closeCard(told: Counted) {
  await told.page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click()
  await expect(told.page.getByRole('dialog')).toHaveCount(0)
}

/** How many pictures the worker has in the list it fetches by itself (`first-screen-pictures` in ngsw-config.json). */
const fetchedByItself = (told: Counted) => told.page.evaluate(async () => {
  for (const name of await caches.keys())
    if (/:assets:first-screen-pictures:cache$/.test(name)) return (await (await caches.open(name)).keys()).length
  return 0
})

export const WALKS: Walk[] = [
  {
    name: 'a first visit without a press',
    async does(told, look) {
      await list(told)
      await rested(told)
      await look('the list, loaded')
    },
  },
  {
    name: 'a language picked',
    async does(told, look) {
      await list(told)
      await pickLanguage(told.page, 'Deutsch')
      await expect(told.page.locator('html')).toHaveAttribute('lang', 'de')
      await rested(told)
      await look('German picked')
      // The plain address, which shows a visitor their own language: the walk only looks at what is held then.
      await list(told)
      await rested(told)
      await look('the plain address loaded again')
    },
  },
  {
    name: 'an expansion switched off',
    async does(told, look) {
      await list(told)
      await openFilters(told.page)
      await pickSets(told.page, ['European expansion'])
      await rested(told)
      await look('the European expansion switched off')
    },
  },
  {
    name: 'the display changed',
    async does(told, look) {
      await list(told)
      await openFilters(told.page)
      await told.page.locator('.assetPack-select mat-select').click()
      await told.page.getByRole('option', { name: 'Silhouettes', exact: true }).click()
      await expect(told.page.getByRole('option')).toHaveCount(0)
      await rested(told)
      await look('the silhouettes chosen')
    },
  },
  {
    name: 'a card opened: a bird, a bonus card, a hummingbird',
    async does(told, look) {
      for (const kind of ['bird', 'bonus', 'hummingbird']) {
        await list(told, `./?kind=${kind}`)
        await tiles(told.page).first().click()
        await expect(told.page.getByRole('dialog')).toBeVisible()
        await rested(told)
        await closeCard(told)
      }
      await look('the three cards opened and closed')
    },
  },
  {
    name: 'a bird\'s page with both views of its map used',
    async does(told, look) {
      const { page } = told
      await page.goto(`./card/${AVOCET}`)
      const frame = page.locator('app-bird-side .map-frame')
      await expect(frame).toBeAttached()
      // Under the page's bar, where a reader has the frame who scrolled to the map: its lands are asked for when it is near.
      await page.evaluate(() => {
        const [the, scroller] = [document.querySelector('app-bird-side .map-frame'), document.querySelector('.card-page')]
        scroller.scrollTop += the.getBoundingClientRect().top - scroller.querySelector('app-card-page-bar').getBoundingClientRect().height - 12
      })
      const chips = frame.locator('.mf-chip')
      await expect(chips).toHaveText(['Sightings', 'Range (books)'])
      await chips.nth(1).click()
      await expect(chips.nth(1)).toHaveAttribute('aria-pressed', 'true')
      await chips.nth(0).click()
      await expect(chips.nth(0)).toHaveAttribute('aria-pressed', 'true')
      await rested(told)
      await look('the range map and the sightings each shown')
    },
  },
  {
    name: 'Birdle played to its end, its results opened and cleared',
    async does(told, look) {
      const { page } = told
      await page.clock.install({ time: at() })
      await page.goto('./birdle')
      await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
      await helpSheet(page).getByRole('button', { name: 'Start guessing' }).click()
      for (const name of wrongGuesses(2)) await guess(page, name)
      await guess(page, answerOf()['Common name'])
      await expect(reveal(page).locator('.result')).toBeVisible()
      await rested(told)
      await look('the game played to its end')
      await reveal(page).locator('button.results').click()
      await page.locator('app-daily-stats .clear').click()
      await page.locator('app-daily-stats .clear-yes').click()
      await expect(page.locator('app-daily-stats .note')).toBeVisible()
      await rested(told)
      await look('the results cleared')
    },
  },
  {
    name: 'the installed app: loaded, loaded again, and once without a network',
    worker: true,
    async does(told, look) {
      const { page } = told
      await list(told)
      await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 60_000 }).toBe(true)
      // The worker fetches its lists by itself once it is there: the last of them is the pictures of any screen of cards.
      await expect.poll(() => fetchedByItself(told), { timeout: 60_000, message: 'pictures the worker fetched by itself' }).toBeGreaterThan(50)
      await rested(told)
      await look('loaded, with its service worker')
      await page.reload()
      await expect(tiles(page).first()).toBeVisible()
      await rested(told)
      await look('loaded again')
      await told.context.setOffline(true)
      await page.reload()
      await expect(tiles(page).first()).toBeVisible()
      await rested(told)
      await look('loaded once more, without a network')
      await told.context.setOffline(false)
    },
  },
  {
    name: 'a page shown again by the browser\'s Back',
    async does(told, look) {
      const { page } = told
      await list(told, './?find=heron')
      await rested(told)
      await page.goto(ELSEWHERE)
      await expect(page.locator('h1')).toHaveText('Elsewhere')
      await page.goBack()
      await expect(tiles(page).first()).toBeVisible()
      await rested(told)
      await look('back on the list')
    },
  },
]

/** The names of a service worker's own caches hold the version of the build: written here as `<version>`. */
const unversioned = (name: string) => name.replace(/[0-9a-f]{40}/g, '<version>')

/** Takes a look at what the walk's browser holds, and at the hosts it asked so far. */
export async function looked(told: Counted, at: string, hosts: Set<string>): Promise<Look> {
  // By the page's own clock where a walk holds it, so that a cookie's life is counted from when it was written.
  const now = await told.page.evaluate(() => Date.now()) / 1000
  const cookies = (await told.context.cookies()).map(cookie => `${cookie.name}=${cookie.value}; ${cookie.domain}${cookie.path}; `
    + (cookie.expires < 0 ? 'until the browser closes' : `${Math.round((cookie.expires - now) / 86400)} days`)).sort()
  const stores = await told.page.evaluate(async () => ({
    localStorage: Object.keys(localStorage).sort(),
    sessionStorage: Object.keys(sessionStorage).sort(),
    indexedDB: (await indexedDB.databases()).map(database => database.name).sort(),
    caches: await caches.keys(),
    workers: (await navigator.serviceWorker.getRegistrations()).map(registration => registration.scope).sort(),
  }))
  return { at, cookies, ...stores, caches: [...new Set(stores.caches.map(unversioned))].sort(), hosts: [...hosts].sort() }
}

/**
 * One visitor makes the walk in a browser of their own that holds nothing. Every look of the walk is
 * handed back, and with it what the stand-in wrote down: `told.others` has every request to a host
 * that is neither the site, the counter nor the other site the last walk goes to.
 */
export async function walked(
  browser: Browser, local: string, walk: Walk, visit: Parameters<typeof counted>[2] = {},
): Promise<{ looks: Look[], told: Counted, failed: string[] }> {
  const told = await counted(browser, local, {
    asBuilt: true, worker: walk.worker, pages: { [ELSEWHERE]: '<!doctype html><title>Elsewhere</title><h1>Elsewhere</h1>' }, ...visit,
  })
  const hosts = new Set<string>()
  told.context.on('request', request => {
    if (/^(https?|wss?):/.test(request.url())) hosts.add(new URL(request.url()).host)
  })
  // A request that did not arrive, with why: one that the browser itself gave up (a picture of a card that was closed) says so.
  const failed: string[] = []
  told.context.on('requestfailed', request => failed.push(`${request.url()} (${request.failure()?.errorText})`))
  const looks: Look[] = []
  try {
    await walk.does(told, async at => { looks.push(await looked(told, at, hosts)) })
  } finally {
    // The pages first, so that nothing of them is still on its way to a counter when the stand-in is taken off.
    for (const page of told.context.pages()) await page.close().catch(() => {})
    await told.context.unrouteAll({ behavior: 'ignoreErrors' })
    await told.context.close()
  }
  return { looks, told, failed }
}
