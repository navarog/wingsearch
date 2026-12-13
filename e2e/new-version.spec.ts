import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Locator, Page } from '@playwright/test'
import { FILTERS_BESIDE } from '../src/app/search/filters-beside'
import { test as base, expect, filtersButton, firstPage, openFilters, searchBox, tiles } from './fixtures'
import { VersionsHost, nextVersion, versionsHost } from './two-versions'

// How a new version of the site reaches a visitor whose browser has the one before (src/app/new-version).
//
// The site's service worker answers every load of the page from its own store. Until December 2026
// it alone looked for a new version, five seconds after it last had something to do, and nothing in
// the app listened: a refresh showed the old page again, and so did the next one where it came
// within those seconds. Now the app asks by itself and, when the worker has a new version ready,
// loads the page again by itself where nothing would be lost, or shows a sign with one button.
//
// Each story here has a host of its own that serves the suite's one build as the first version and,
// from a moment the story chooses, a second version made from it (two-versions.ts): the same site
// with another stamp in its foot and one changed line. The site is shown under a name that is not
// local to the worker, which then waits before it fetches its lists as it does on the published
// host. The worker is let in (the suite blocks it everywhere else), and the guard of fixtures.ts
// holds: a request to another host, a console error or a failed request for a file of the site fails
// the story, but for what a story says it expects.

const BUILD = process.env.E2E_SITE || 'dist/wingsearch'
/** The stamp of a build as the page's foot shows it: the day and minute in UTC and, where the build knew it, the commit. */
const STAMP = /\d{4}-\d{2}-\d{2} \d{2}:\d{2} UTC(?:, [0-9a-f]{7})?/
/** A line of the footer that the second version says in other words. */
const LINE = 'Uses the following fonts:'
const LINE_OF_THE_SECOND = 'Uses these fonts (the second version):'

interface Version { stamp: string, line: string }
interface Versions {
  first: Version
  second: Version
  third: Version
  /** What a host serves for each: the build, and folders laid over it. */
  folders: Record<'first' | 'second' | 'third', string | string[]>
  /** The files the worker fetches by itself, as paths of the site, by the build's manifest. */
  upFront: string[]
  /** When the builder wrote the build's manifest. */
  built: number
  /** The script of the build that is fetched only when the daily puzzle is opened. */
  puzzleScript: string
}

const test = base.extend<{ host: VersionsHost }, { versions: Versions }>({
  // A second and a third version of the build, made once for a worker of the runner, in a folder of temporary files.
  versions: [async ({}, use) => {
    const folder = mkdtempSync(join(tmpdir(), 'wingsearch-versions-'))
    const manifest = JSON.parse(readFileSync(join(BUILD, 'ngsw.json'), 'utf8'))
    const index = readFileSync(join(BUILD, 'index.html'), 'utf8')
    const main = /\bmain-[A-Z0-9]{8}\.js\b/.exec(index)[0]
    const script = readFileSync(join(BUILD, main), 'utf8')
    // The stamp is read from the build's own script, never written here.
    const stamp = STAMP.exec(script)?.[0]
    expect(stamp, `the stamp of the build, in ${main}`).toBeTruthy()
    const later = (minutes: number, id: string) => {
      const at = new Date(Date.parse(stamp.slice(0, 16).replace(' ', 'T') + ':00Z') + minutes * 60_000).toISOString()
      return `${at.slice(0, 10)} ${at.slice(11, 16)} UTC, ${id}`
    }
    const second = { stamp: later(1, '5ec07d0'), line: LINE_OF_THE_SECOND }
    const third = { stamp: later(2, '7417d00'), line: LINE_OF_THE_SECOND }
    nextVersion(BUILD, join(folder, 'second'), { replace: [[stamp, second.stamp], [LINE, second.line]], seed: 'second' })
    nextVersion(join(folder, 'second'), join(folder, 'third'), { replace: [[second.stamp, third.stamp]], seed: 'third' })
    const lazy = [...new Set(script.match(/\bchunk-[A-Z0-9]{8}\.js\b/g))].filter(name => !index.includes(name))
    expect(lazy, 'the scripts that the page fetches only when they are needed').toHaveLength(1)
    await use({
      first: { stamp, line: LINE }, second, third,
      folders: { first: BUILD, second: [join(folder, 'second'), BUILD], third: [join(folder, 'third'), join(folder, 'second'), BUILD] },
      upFront: manifest.assetGroups.filter((group: { installMode: string }) => group.installMode === 'prefetch').flatMap((group: { urls: string[] }) => group.urls),
      built: manifest.timestamp,
      puzzleScript: lazy[0],
    })
    rmSync(folder, { recursive: true, force: true })
  }, { scope: 'worker' }],
  host: async ({ versions }, use) => {
    const host = await versionsHost(versions.folders)
    await use(host)
    await host.close()
  },
  baseURL: async ({ host }, use) => { await use(host.site) },
})
test.use({ serviceWorkers: 'allow' })

/** The line of the page's foot that says which version it is. */
const stampLine = (page: Page) => page.locator('footer .version')
/** The sign that a new version is ready, and its one button. */
const sign = (page: Page) => page.locator('app-new-version-sign .sign')
const refresh = (page: Page) => sign(page).getByRole('button', { name: 'Refresh', exact: true })

/** The page shows this version: its stamp in the foot, and its line. */
async function shows(page: Page, version: Version, message = 'the version the page shows') {
  await expect(stampLine(page), message).toHaveText(`Version ${version.stamp}`, { timeout: 30_000 })
  await expect(page.locator('footer'), message).toContainText(version.line)
}

/** How often the page was loaded: a document, by a visitor, by a test or by the page itself. */
function loadsOf(page: Page): { count: number } {
  const loads = { count: 0 }
  page.on('domcontentloaded', () => { loads.count++ })
  return loads
}

/** The files of the worker's own lists that it has yet to fetch. */
const missing = (page: Page, files: string[]) => page.evaluate(async files => {
  const kept = new Set<string>()
  for (const name of await caches.keys()) {
    if (!/:assets:[^:]+:cache$/.test(name)) continue
    for (const request of await (await caches.open(name)).keys()) kept.add(new URL(request.url).pathname)
  }
  return files.filter(file => !kept.has(file))
}, files)

/** The first version is on the device: the page is open at `path`, the worker controls it and its lists are whole. */
async function onDevice(page: Page, versions: Versions, path = './') {
  await page.goto(path)
  await expect(stampLine(page)).toHaveText(`Version ${versions.first.stamp}`)
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 60_000 })
  await expect.poll(() => missing(page, versions.upFront), { message: 'files the worker has yet to fetch by itself', timeout: 60_000 }).toEqual([])
}

/** What the tab's own storage holds: the one key of the part, as it is written. */
const kept = (page: Page) => page.evaluate(() => Object.fromEntries(Object.entries(sessionStorage)))

/** The list as a visitor has it: the address, how many cards are drawn, and the first card in view with where it stands. */
const place = (page: Page) => page.evaluate(() => {
  const cards = [...document.querySelectorAll('app-display .card-grid .card-tile')]
  const under = document.querySelector('app-search .fieldrow').getBoundingClientRect().bottom
  const first = cards.find(card => card.getBoundingClientRect().bottom > under + 1)
  return {
    address: location.pathname + location.search,
    cards: cards.length,
    first: first?.querySelector('[aria-label]')?.getAttribute('aria-label') ?? null,
    top: first ? Math.round(first.getBoundingClientRect().top) : null,
    y: Math.round(window.scrollY),
  }
})

/** Scrolls down the list as a visitor does, in steps, so that the list takes its next cards, to `to` px or further. */
async function scrollDown(page: Page, to: number) {
  await expect(async () => {
    await page.mouse.wheel(0, 700)
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThanOrEqual(to)
  }).toPass({ intervals: [150], timeout: 60_000 })
  // The page rests: the cards that the last step brought are drawn.
  await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  await page.waitForTimeout(500)
}

/**
 * Makes the new version ready on a page that is past the time in which it would load again by
 * itself, with the page's own clock left alone: the browser's word that the tab is in front again
 * is sent by hand, which is an asking (the story of that name says why it is sent so).
 */
async function readyOnAnOldPage(page: Page, host: VersionsHost, the: Locator) {
  await page.waitForFunction(() => performance.now() > 10_500, null, { timeout: 30_000 })
  host.publish('second')
  await page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')) })
  await expect(the).toBeVisible({ timeout: 30_000 })
}

/** A search text and three filters whose list is long: birds of the forest that eat invertebrates, with an "e" in a name or a text. */
const SEARCHED = '?find=e&kind=bird&habitat=forest&food=invertebrate'

test.describe('a new version of the site', () => {
  test.setTimeout(180_000)

  test('A: one plain refresh after a new version is published shows it, or shows the sign and one press shows it', async ({ page, host, versions }) => {
    await onDevice(page, versions)
    host.publish('second')
    const loads = loadsOf(page)
    await page.reload()
    // The refresh shows the first version, from the worker's store. The app asks the worker, the
    // worker fetches the second, and the page, which was only just opened and holds nothing that a
    // reload would lose, loads again by itself. On a machine that took longer than the page's ten
    // seconds over it, the sign is there and its button does the same.
    await expect(stampLine(page).filter({ hasText: versions.second.stamp }).or(sign(page))).toBeVisible({ timeout: 60_000 })
    if (await sign(page).isVisible())
      await refresh(page).click()
    await shows(page, versions.second)
    expect(loads.count, 'loads of the page: the refresh, and one more').toBe(2)
    // The mark that kept a second reload from following, and nothing else, in the tab's own storage.
    const held = await kept(page)
    expect(Object.keys(held)).toEqual(['wingsearch.new-version'])
    expect(JSON.parse(held['wingsearch.new-version'])).toEqual({ hash: expect.stringMatching(/^[0-9a-f]{40}$/), kind: expect.stringMatching(/^(by-itself|pressed)$/), at: expect.any(Number) })
  })

  test('A: a page that was just opened takes the new version by itself, by one reload, and shows no sign', async ({ page, host, versions }) => {
    await onDevice(page, versions)
    host.publish('second')
    const loads = loadsOf(page)
    await page.reload()
    await shows(page, versions.second)
    expect(loads.count, 'loads of the page: the refresh, and one by itself').toBe(2)
    await expect(sign(page)).toHaveCount(0)
    expect(JSON.parse((await kept(page))['wingsearch.new-version']).kind).toBe('by-itself')
  })

  test('B: a tab that is left open shows the sign after the asking\'s time, and a press shows the new version', async ({ page, host, versions }) => {
    // The page's clock is the test's: it runs as a clock does, and the test moves it on.
    await page.clock.install()
    await onDevice(page, versions)
    host.publish('second')
    const loads = loadsOf(page)
    const asked = host.requests.length
    // Nothing happens for as long as the page is left alone and its time has not come.
    await page.clock.fastForward('20:00')
    expect(host.requests.slice(asked).filter(request => /ngsw\.json/.test(request.path)), 'requests for the manifest before the asking\'s time').toEqual([])
    await expect(sign(page)).toHaveCount(0)
    await page.clock.fastForward('10:30')
    await expect(sign(page)).toBeVisible({ timeout: 30_000 })
    await expect(sign(page)).toContainText('A new version is ready.')
    await shows(page, versions.first, 'the page while the sign waits')
    expect(loads.count, 'loads of the page while the sign waits').toBe(0)
    await refresh(page).click()
    await shows(page, versions.second)
    expect(loads.count).toBe(1)
  })

  test('B: a tab that comes back to the front asks, at most once a minute, and shows the sign', async ({ page, host, versions }) => {
    await page.clock.install()
    await onDevice(page, versions)
    const manifests = () => host.requests.filter(request => /ngsw\.json/.test(request.path)).length
    // A real browser lets no test hide a tab, so the browser's word that the tab is in front again is
    // sent by hand: the event, with the page visible as it is. (new-version.service.spec.ts holds
    // the same with the page's visibility stood in.) The first such word is an asking.
    const front = () => page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')) })
    const asked = manifests()
    await front()
    await expect.poll(manifests, { message: 'requests for the manifest, with the tab in front again' }).toBe(asked + 1)
    host.publish('second')
    // Within a minute of that asking nothing is asked, however often the tab comes to the front.
    await page.clock.fastForward('00:30')
    await front()
    await front()
    await page.waitForTimeout(1500)
    expect(manifests(), 'requests for the manifest within a minute of the last asking').toBe(asked + 1)
    await expect(sign(page)).toHaveCount(0)
    await page.clock.fastForward('00:45')
    await front()
    await expect(sign(page)).toBeVisible({ timeout: 30_000 })
    await refresh(page).click()
    await shows(page, versions.second)
  })

  test('C: a press on the sign loses nothing: the same search and filters, the same cards and the same place far down the list', async ({ page, host, versions }) => {
    await onDevice(page, versions, SEARCHED)
    await scrollDown(page, 6000)
    const before = await place(page)
    expect(before.cards, 'cards drawn, far down the list').toBeGreaterThan(3 * firstPage(page))
    await readyOnAnOldPage(page, host, sign(page))
    expect(await place(page), 'the list, with the sign on the page').toEqual(before)
    await refresh(page).click()
    await shows(page, versions.second)
    await expect.poll(() => place(page), { message: 'the list after the press', timeout: 20_000 }).toMatchObject({ address: before.address, cards: before.cards, first: before.first })
    await expect.poll(async () => Math.abs((await place(page)).top - before.top), { message: 'how far the first card in view stands from where it stood, in px', timeout: 20_000 }).toBeLessThanOrEqual(4)
    // The place was kept in the tab's own storage for the reload and is used once.
    expect(JSON.parse((await kept(page))['wingsearch.new-version'])).toEqual({ hash: expect.any(String), kind: 'pressed', at: expect.any(Number) })
  })

  test('C: a reload by itself loses nothing: the same search and filters, the same cards and the same place far down the list', async ({ page, context, host, versions }) => {
    await onDevice(page, versions, SEARCHED)
    await scrollDown(page, 6000)
    const before = await place(page)
    expect(before.cards, 'cards drawn, far down the list').toBeGreaterThan(3 * firstPage(page))
    host.publish('second')
    // A page that is far down its list is not one that was only just opened, so it takes a new
    // version by itself only while its tab is hidden. A real browser lets no test hide a tab: the
    // page's word for it is stood in for, and the new version is made ready by a second tab, whose
    // own start asks the worker.
    await page.evaluate(() => Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }))
    const loads = loadsOf(page)
    const other = await context.newPage()
    await other.goto('./')
    await shows(page, versions.second)
    expect(loads.count, 'loads of the hidden tab by itself').toBe(1)
    await expect(sign(page)).toHaveCount(0)
    await expect.poll(() => place(page), { message: 'the list after the reload by itself', timeout: 20_000 }).toMatchObject({ address: before.address, cards: before.cards, first: before.first })
    await expect.poll(async () => Math.abs((await place(page)).top - before.top), { message: 'how far the first card in view stands from where it stood, in px', timeout: 20_000 }).toBeLessThanOrEqual(4)
    await other.close()
  })

  test('C: a card\'s page that is open is the same card after the press, at the place its reader was', async ({ page, host, versions }) => {
    await onDevice(page, versions, 'card/3')
    const scroller = page.locator('.card-page-panel .card-page')
    await expect(scroller).not.toHaveClass(/arriving/)
    const name = await page.locator('.card-page-panel h1').textContent()
    await scroller.evaluate(element => { element.scrollTop = 700 })
    const onPage = page.locator('.card-page-panel app-new-version-sign .sign')
    await readyOnAnOldPage(page, host, onPage)
    await onPage.getByRole('button', { name: 'Refresh', exact: true }).click()
    await shows(page, versions.second)
    await expect(page).toHaveURL(/\/wingsearch\/card\/3$/)
    await expect(page.locator('.card-page-panel h1')).toHaveText(name)
    await expect.poll(() => scroller.evaluate(element => Math.round(element.scrollTop)), { message: 'how far down the card\'s page the reader is', timeout: 20_000 }).toBe(700)
  })

  test('D: where the reload does not bring the newest version the page loads once by itself and no more', async ({ page, host, versions }) => {
    await onDevice(page, versions)
    // A host that has a new version at every look: its manifest is another at every request.
    const manifest = JSON.parse(readFileSync(join(BUILD, 'ngsw.json'), 'utf8'))
    let looks = 0
    host.answerWith((_version, path) => path === 'ngsw.json' ? JSON.stringify({ ...manifest, timestamp: manifest.timestamp + ++looks }) : null)
    const loads = loadsOf(page)
    await page.reload()
    // One reload by itself. The page that it brings is told of a newer version again: the sign, and no second reload.
    await expect(sign(page)).toBeVisible({ timeout: 60_000 })
    expect(loads.count, 'loads of the page: the refresh, and one by itself').toBe(2)
    // The worker looks again by itself some seconds after a load, and finds a newer version once more.
    const before = looks
    await expect.poll(() => looks, { message: 'looks at the manifest', timeout: 30_000 }).toBeGreaterThan(before)
    await page.waitForTimeout(3000)
    expect(loads.count, 'loads of the page: never a third').toBe(2)
    await expect(sign(page)).toBeVisible()
  })

  test('D: a worker that cannot recover: one reload by itself, then the site without the worker, and never a third load by itself', async ({ page, context, host, versions, guard }) => {
    await onDevice(page, versions)
    // The worker loses a file that the page fetches only when it is needed, the daily puzzle's
    // script, as a browser that is short of room takes files from a site's store. The second
    // version is published, in which the first's scripts are gone, and the host has no manifest to
    // give: the worker cannot fetch the second version, and cannot fetch the first's lost file.
    const lost = await page.evaluate(async name => {
      let lost = 0
      for (const store of await caches.keys()) {
        if (await (await caches.open(store)).delete(new URL(name, document.baseURI).href)) lost++
      }
      return lost
    }, versions.puzzleScript)
    expect(lost, 'the puzzle\'s script, taken out of the worker\'s store').toBe(1)
    host.publish('second')
    host.answerWith((_version, path) => path === 'ngsw.json' ? null : null)
    const noManifest = host.hold(/ngsw\.json/)
    guard.mayFail.push(new RegExp(versions.puzzleScript.replace('.', '\\.')), /ngsw\.json/)
    guard.maySay.push(/./)
    const loads = loadsOf(page)
    // The visitor opens the puzzle: the page asks for the script, the worker says that it cannot recover.
    await page.getByRole('navigation', { name: 'Parts of the site' }).getByRole('link', { name: /Birdle/ }).click()
    await expect.poll(() => loads.count, { message: 'loads of the page by itself', timeout: 30_000 }).toBe(1)
    await page.waitForLoadState('load')
    expect(JSON.parse((await kept(page))['wingsearch.new-version'])).toMatchObject({ kind: 'cannot-recover', hash: '' })
    // That reload was answered by the host: the worker, which knows that its version is broken, let it through.
    await shows(page, versions.second)
    // The worker is stopped, as a browser stops one that has nothing to do, and knows nothing of that
    // when it starts again. The visitor's own refresh is answered with the first version once more,
    // the page asks for the lost script again, and the worker says the same a second time.
    const session = await context.newCDPSession(page)
    await session.send('ServiceWorker.enable')
    await session.send('ServiceWorker.stopAllWorkers')
    await page.reload()
    await expect.poll(() => loads.count, { message: 'loads of the page: the visitor\'s refresh and the load without the worker', timeout: 30_000 }).toBe(3)
    await page.waitForLoadState('load')
    await shows(page, versions.second)
    // The site without the worker: this load was not answered by a worker, and the mark says why.
    expect(await page.evaluate(() => (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming).workerStart), 'when a worker began to answer the page\'s load (0: none did)').toBe(0)
    expect(JSON.parse((await kept(page))['wingsearch.new-version'])).toMatchObject({ kind: 'worker-off', hash: '' })
    noManifest()
    // Never a third load by itself: the app registers its worker anew, as on a first visit, and the page stays.
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 60_000 })
    await page.waitForTimeout(3000)
    expect(loads.count, 'loads of the page: never a third by itself').toBe(3)
    await expect(sign(page)).toHaveCount(0)
  })

  test('E: a new version that is ready while the visitor types is never taken by itself: the sign, and every letter still there', async ({ page, host, versions }) => {
    await onDevice(page, versions)
    host.publish('second')
    // The host holds its answer about the new version until the visitor is typing.
    const answer = host.hold(/ngsw\.json/)
    const loads = loadsOf(page)
    await page.reload()
    await expect(tiles(page).first()).toBeVisible()
    await searchBox(page).click()
    await searchBox(page).pressSequentially('heron', { delay: 80 })
    await expect(page).toHaveURL(/[?&]find=heron$/)
    const typed = await tiles(page).count()
    // The page is some three seconds old, well inside the time in which it would load again by itself.
    await page.waitForFunction(() => performance.now() >= 3000)
    expect(await page.evaluate(() => performance.now()), 'the age of the page when the new version is made ready, in ms').toBeLessThan(8000)
    answer()
    await expect(sign(page)).toBeVisible({ timeout: 30_000 })
    expect(loads.count, 'loads of the page: the refresh alone').toBe(1)
    await expect(searchBox(page)).toHaveValue('heron')
    await expect(searchBox(page)).toBeFocused()
    await expect(page).toHaveURL(/[?&]find=heron$/)
    expect(await tiles(page).count()).toBe(typed)
    await shows(page, versions.first, 'the page while the sign waits')
    // The visitor goes on typing: the sign stays, and nothing loads.
    await searchBox(page).pressSequentially('s', { delay: 80 })
    await expect(page).toHaveURL(/[?&]find=herons$/)
    await page.waitForTimeout(1500)
    expect(loads.count).toBe(1)
    // The press: the new version, with the search as it was typed.
    await refresh(page).click()
    await shows(page, versions.second)
    await expect(searchBox(page)).toHaveValue('herons')
    await expect(page).toHaveURL(/[?&]find=herons$/)
  })

  test('F: without a connection the list opens: with the new version ready and not taken, and after it was taken', async ({ page, context, host, versions, guard }) => {
    await page.clock.install()
    await onDevice(page, versions)
    host.publish('second')
    await page.clock.fastForward('30:30')
    await expect(sign(page)).toBeVisible({ timeout: 30_000 })
    // The connection is gone: the host answers nothing, and the browser knows that it has none.
    host.down()
    await context.setOffline(true)
    // What a page without a connection asks for in vain: the worker's look for a new version, and a
    // bird's picture that no visit has shown. Nothing of the worker's own lists is among it.
    guard.mayFail.push(/\/ngsw\.json\?ngsw-cache-bust=/, /\/ngsw-worker\.js$/, /\/assets\/cards\/birds[^/]*\/\d+\.webp$/)
    const failed: string[] = []
    context.on('requestfailed', request => {
      const path = new URL(request.url()).pathname
      if (versions.upFront.includes(path) || /\/(?:main|chunk|polyfills|styles)-[A-Z0-9]{8}\.(?:js|css)$/.test(path)) failed.push(path)
    })
    await page.reload()
    // The version that was ready is the one the worker opens: it had fetched it whole.
    await shows(page, versions.second)
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await expect(sign(page)).toHaveCount(0)
    // And once more, after it was taken.
    await page.reload()
    await shows(page, versions.second)
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await page.evaluate(() => document.fonts.ready)
    expect(failed, 'files of the worker\'s own lists, and scripts and styles, that failed without a connection').toEqual([])
  })

  test('G: the stamp of the build stands in the page\'s foot, as its last line, and fits its line in a window 320px wide', async ({ page, versions }) => {
    await page.goto('./')
    const line = stampLine(page)
    await expect(line).toHaveText(`Version ${versions.first.stamp}`)
    // It is the build's: the minute in which the build's scripts were made, which is no later than the
    // moment the builder wrote its manifest, and not long before it.
    const at = Date.parse(versions.first.stamp.slice(0, 16).replace(' ', 'T') + ':00Z')
    expect(versions.built - at, 'ms from the stamp\'s minute to the build\'s manifest').toBeGreaterThanOrEqual(0)
    expect(versions.built - at, 'ms from the stamp\'s minute to the build\'s manifest').toBeLessThan(15 * 60_000)
    // The last line of the foot's text, words and no control.
    expect(await page.locator('footer .text').evaluate(text => text.lastElementChild.className)).toBe('version')
    await expect(line.locator('a, button, input')).toHaveCount(0)
    for (const width of [page.viewportSize().width, 320]) {
      await page.setViewportSize({ width, height: page.viewportSize().height })
      await line.scrollIntoViewIfNeeded()
      const box = await line.evaluate(element => {
        const range = document.createRange()
        range.selectNodeContents(element)
        const rows = [...range.getClientRects()]
        const words = range.getBoundingClientRect()
        return { rows: new Set(rows.map(row => Math.round(row.top))).size, left: words.left, right: words.right, window: document.documentElement.clientWidth }
      })
      expect(box.rows, `lines the stamp takes in a window ${width}px wide`).toBe(1)
      expect(box.left, 'the stamp begins inside the window').toBeGreaterThanOrEqual(0)
      expect(box.right, 'the stamp ends inside the window').toBeLessThanOrEqual(box.window)
    }
  })

  test.describe('with the worker blocked', () => {
    test.use({ serviceWorkers: 'block' })

    test('G: the page has its stamp and no sign, asks for no manifest and throws nothing', async ({ page, host, versions }) => {
      await page.clock.install()
      await page.goto('./')
      await expect(stampLine(page)).toHaveText(`Version ${versions.first.stamp}`)
      host.publish('second')
      await page.clock.fastForward('31:00')
      await page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')) })
      await page.waitForTimeout(1500)
      await expect(sign(page)).toHaveCount(0)
      expect(host.requests.filter(request => /ngsw/.test(request.path)).map(request => request.path), 'requests for the worker or its manifest').toEqual([])
      expect(await kept(page)).toEqual({})
    })
  })

  /** Whether two boxes lie over one another. */
  const over = (a: { x: number, y: number, width: number, height: number }, b: { x: number, y: number, width: number, height: number }) =>
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

  /** Of the things named, by a selector each, those that are drawn in the window and that the sign lies over. */
  async function covered(page: Page, the: Locator, things: Record<string, string>): Promise<string[]> {
    const box = await the.boundingBox()
    const lain: string[] = []
    for (const [name, selector] of Object.entries(things)) {
      for (const thing of await page.locator(selector).all()) {
        const other = await thing.boundingBox()
        if (other && other.width && other.height && over(box, other)) lain.push(name)
      }
    }
    return [...new Set(lain)]
  }

  /** Makes the sign appear: the new version is published, and the page's clock is moved past the asking's time. */
  async function withSign(page: Page, host: VersionsHost, the = sign(page)) {
    host.publish('second')
    await page.clock.fastForward('30:30')
    await expect(the).toBeVisible({ timeout: 30_000 })
  }

  for (const width of [null, 320]) {
    const wide = width ? ` in a window ${width}px wide` : ''

    test(`H: the sign on the list${wide}: within the window, over nothing a visitor uses, moving nothing, named, and reached by the keyboard`, async ({ page, host, versions }) => {
      if (width) await page.setViewportSize({ width, height: 568 })
      await page.clock.install()
      await onDevice(page, versions)
      const row = () => tiles(page).first().evaluate(tile => tile.getBoundingClientRect().top)
      const before = await row()
      await withSign(page, host)
      expect(await row(), 'where the list\'s first row stands, with the sign and without').toBe(before)
      const box = await sign(page).boundingBox()
      const size = page.viewportSize()
      expect(box.x, 'the sign\'s left edge').toBeGreaterThanOrEqual(0)
      expect(box.x + box.width, 'the sign\'s right edge').toBeLessThanOrEqual(size.width)
      expect(box.y + box.height, 'the sign\'s lower edge').toBeLessThanOrEqual(size.height)
      const used = {
        'the search row': 'app-search .fieldrow',
        'the row under it': 'app-search .found',
        'a chip': 'app-filter-chips button, app-understood button',
        'the filters': 'app-search aside.filters',
        'the line that says how many cards are shown': 'app-display .shown-pill',
        'the band': 'app-site-band',
      }
      expect(await covered(page, sign(page), used), 'what the sign lies over, with the page at its top').toEqual([])
      // The same down the list, where the search row stays at the window's top, and with a filter set and its chip above the list.
      await page.mouse.wheel(0, 1200)
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(600)
      expect(await covered(page, sign(page), used), 'what the sign lies over, down the list').toEqual([])
      // It takes a press at its middle, and so does its button.
      const hit = await page.evaluate(() => {
        const at = (element: Element) => {
          const box = element.getBoundingClientRect()
          return element.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2))
        }
        return [at(document.querySelector('app-new-version-sign .sign')), at(document.querySelector('app-new-version-sign .refresh'))]
      })
      expect(hit, 'the sign and its button take a press at their middle').toEqual([true, true])
      // Its name, and what a screen reader was told: once, by a line that says it politely.
      await expect(page.getByRole('group', { name: 'A new version is ready.', exact: true })).toBeVisible()
      await expect(page.locator('app-new-version-sign [role="status"]')).toHaveText('A new version of the site is ready. The Refresh button loads it.')
      // It does not take the keyboard, and Tab comes to its button first.
      expect(await page.evaluate(() => document.activeElement.tagName)).toBe('BODY')
      await page.evaluate(() => window.scrollTo(0, 0))
      await page.keyboard.press('Tab')
      await expect(refresh(page)).toBeFocused()
      const button = await refresh(page).boundingBox()
      expect(button.height, 'the height of the button, for a finger').toBeGreaterThanOrEqual(44)
    })
  }

  test('H: the sign and the filters: beside the open filters in a wide window, and not drawn while they stand in the list\'s place', async ({ page, host, versions }) => {
    await page.clock.install()
    await onDevice(page, versions)
    await withSign(page, host)
    await openFilters(page)
    if (page.viewportSize().width >= FILTERS_BESIDE) {
      expect(await covered(page, sign(page), { 'the filters': 'app-search aside.filters', 'the foot of the filters': 'app-search .dock' }), 'what the sign lies over, with the filters beside the list').toEqual([])
    } else {
      // In the list's place every row of the filters is a control, and their foot stays at the
      // window's lower edge: the sign is not drawn over them, like everything else of the list's place.
      await expect(sign(page)).toBeHidden()
      await expect(page.locator('app-search .dock .show-cards')).toBeVisible()
      await page.locator('app-search .dock .show-cards').click()
      await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'false')
      await expect(sign(page)).toBeVisible()
    }
  })

  test('H: the sign on a card\'s page: in the page, clear of its bar and of its buttons, and reached by the keyboard there', async ({ page, host, versions }) => {
    await page.clock.install()
    await onDevice(page, versions, 'card/3')
    await expect(page.locator('.card-page-panel .card-page')).not.toHaveClass(/arriving/)
    const onPage = page.locator('.card-page-panel app-new-version-sign .sign')
    await withSign(page, host, onPage)
    // One sign is drawn, the page's own: the list's, behind the page, is not.
    await expect(sign(page)).toHaveCount(1)
    const box = await onPage.boundingBox()
    expect(box.y + box.height, 'the sign\'s lower edge').toBeLessThanOrEqual(page.viewportSize().height)
    expect(box.x + box.width, 'the sign\'s right edge').toBeLessThanOrEqual(page.viewportSize().width)
    expect(await covered(page, onPage, {
      'the page\'s bar': '.card-page-panel app-card-page-bar > :not(app-new-version-sign)',
    }), 'what the sign lies over on a card\'s page').toEqual([])
    // A card's page keeps the Tab key inside itself: the sign is in it, and Tab comes to it first.
    await page.keyboard.press('Tab')
    await expect(onPage.getByRole('button', { name: 'Refresh', exact: true })).toBeFocused()
    // The page scrolls under the sign, which stays where it is.
    await page.locator('.card-page-panel .card-page').evaluate(element => { element.scrollTop = 600 })
    expect((await onPage.boundingBox()).y).toBe(box.y)
  })

  test('H: the sign on Birdle: clear of the guess field and of the buttons beside and under it', async ({ page, host, versions }) => {
    await page.clock.install()
    await onDevice(page, versions)
    await page.getByRole('navigation', { name: 'Parts of the site' }).getByRole('link', { name: /Birdle/ }).click()
    const field = page.locator('app-daily-page input').first()
    await expect(field).toBeVisible()
    // The sheet a newcomer is shown is closed by its button.
    await page.locator('dialog[open]').getByRole('button').last().click()
    await expect(page.locator('dialog[open]')).toHaveCount(0)
    await withSign(page, host)
    expect(await covered(page, sign(page), {
      'the guess field': 'app-daily-page input',
      'a button of the puzzle': 'app-daily-page button',
      'the band': 'app-site-band',
    }), 'what the sign lies over on Birdle').toEqual([])
  })
})
