import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Page } from '@playwright/test'
import { ZONE, at, birdleDoor, cardsDoor, guess, guessBox, helpSheet, rows, settled, wrongGuesses } from './daily'
import { test as base, expect, firstPage, searchBox, tiles } from './fixtures'
import { VersionsHost, nextVersion, versionsHost } from './two-versions'

// How a new version of the site reaches a visitor whose browser has the one before (src/app/new-version).
//
// The site's service worker answers every load of the page from its own store. Until December 2026
// it alone looked for a new version, five seconds after it last had something to do, and nothing in
// the app listened: a refresh showed the old page again, and so did the next one where it came
// within those seconds. Now the app asks by itself and, when the worker has a new version ready,
// the page loads itself anew: once for a version, at its own address, at once, whatever the visitor
// is doing. It shows nothing and asks nothing, and what the visitor had stands after it.
//
// Each story here has a host of its own that serves the suite's one build as the first version and,
// from a moment the story chooses, a second version made from it (two-versions.ts): the same site
// with another stamp in its foot and one changed line. The site is shown under a name that is not
// local to the worker, which then waits before it fetches its lists as it does on the published
// host. The worker is let in (the suite blocks it everywhere else), and the guard of fixtures.ts
// holds: a request to another host, a console error or a failed request for a file of the site fails
// the story, but for what a story says it expects.
//
// A story counts the loads of its page, by the visitor, by the test and by the page itself, and says
// how many there have to be: a page that loads itself anew a second time fails it.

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
  /** The scripts of the build that the page fetches only when they are needed: the daily puzzle's is one of them. */
  onDemand: string[]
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
    const onDemand = [...new Set(script.match(/\bchunk-[A-Z0-9]{8}\.js\b/g))].filter(name => !index.includes(name))
    await use({
      first: { stamp, line: LINE }, second, third,
      folders: { first: BUILD, second: [join(folder, 'second'), BUILD], third: [join(folder, 'third'), join(folder, 'second'), BUILD] },
      upFront: manifest.assetGroups.filter((group: { installMode: string }) => group.installMode === 'prefetch').flatMap((group: { urls: string[] }) => group.urls),
      built: manifest.timestamp,
      onDemand,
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
/** The one key of the tab's storage that the part keeps. */
const KEY = 'wingsearch.new-version'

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

/**
 * How often the page asked for a document. A page that loads itself anew while its first document is
 * still being read is counted here and not by `loadsOf`: that document is never ready, so the
 * browser says of one document that it is. The stories that hold a page to making no load of its own
 * at its start count both.
 */
function documentsOf(page: Page): { count: number } {
  const documents = { count: 0 }
  page.on('request', request => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) documents.count++
  })
  return documents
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

/**
 * Every write to the tab's own storage, as it is made: the part's note holds the page's place only
 * from the moment before a load of its own until the page that the load brings has used it, so what
 * the storage holds afterwards does not show it. Called before the page is opened.
 */
async function writes(page: Page): Promise<{ key: string, value: string }[]> {
  const written: { key: string, value: string }[] = []
  await page.exposeFunction('writtenToTheTab', (key: string, value: string) => { written.push({ key, value }) })
  await page.addInitScript(() => {
    const set = Storage.prototype.setItem
    Storage.prototype.setItem = function (key: string, value: string) {
      if (this === sessionStorage) (window as unknown as { writtenToTheTab(key: string, value: string): void }).writtenToTheTab(String(key), String(value))
      return set.call(this, key, value)
    }
  })
  return written
}

/** What the tab's own storage holds, as it is written. */
const kept = (page: Page) => page.evaluate(() => Object.fromEntries(Object.entries(sessionStorage)))
/** The part's one entry of it. */
const mark = async (page: Page) => JSON.parse((await kept(page))[KEY])

/**
 * The browser's word that the tab is in front again, sent by hand: the event, with the page visible
 * as it is, because a real browser lets no test hide a tab. The page asks the worker for a new
 * version at that word, where it has not asked within the last minute; a page that a first visit
 * opened has not asked at all, because no worker controlled it at its start.
 */
const front = (page: Page) => page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')) })

/** The worker's word that a version is ready, said to the page by hand as the worker says it. The page may be gone before the saying has ended. */
const said = (page: Page, hash: string) => page.evaluate(hash => {
  navigator.serviceWorker.dispatchEvent(new MessageEvent('message', {
    data: { type: 'VERSION_READY', currentVersion: { hash: '0'.repeat(40) }, latestVersion: { hash } },
  }))
}, hash).catch(() => undefined)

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

/** What a story measured, for whoever reads its output: a line of its own. */
const measured = (what: string, ms: number) => console.log(`[measured] ${what}: ${(ms / 1000).toFixed(1)} s`)

/** A search text and three filters whose list is long: birds of the forest that eat invertebrates, with an "e" in a name or a text. */
const SEARCHED = '?find=e&kind=bird&habitat=forest&food=invertebrate'

test.describe('a new version of the site', () => {
  test.setTimeout(180_000)

  test('A: the site is opened anew after a new version was published: the page shows it with no press and no refresh', async ({ page, host, versions }) => {
    await onDevice(page, versions)
    // The visitor leaves the site, and opens it again once the second version is published.
    await page.goto('about:blank')
    host.publish('second')
    const loads = loadsOf(page)
    const began = Date.now()
    await page.goto('./')
    // The worker answers with the first version, from its store. The app asks the worker, the worker
    // fetches the second, and the page loads itself anew.
    await shows(page, versions.second)
    measured('A, from the opening of the site to the new version on the page', Date.now() - began)
    expect(loads.count, 'loads of the page: the opening, and one of its own').toBe(2)
    // The mark that keeps a second load from following, and nothing else, in the tab's own storage.
    expect(Object.keys(await kept(page))).toEqual([KEY])
    expect(await mark(page)).toEqual({ taken: [expect.stringMatching(/^[0-9a-f]{40}$/)], kind: 'new-version', at: expect.any(Number) })
    // And the page stays: the worker looks again by itself some seconds after a load, and has nothing new to say.
    await page.waitForTimeout(7000)
    expect(loads.count, 'loads of the page, seven seconds on').toBe(2)
  })

  test('A: one plain refresh after a new version was published shows it: the page takes it by one load of its own', async ({ page, host, versions }) => {
    await onDevice(page, versions)
    host.publish('second')
    const loads = loadsOf(page)
    const began = Date.now()
    await page.reload()
    await shows(page, versions.second)
    measured('A, from the refresh to the new version on the page', Date.now() - began)
    expect(loads.count, 'loads of the page: the refresh, and one of its own').toBe(2)
    expect((await mark(page)).kind).toBe('new-version')
  })

  test('B: a tab that is left open has loaded itself anew, once, after the asking\'s time, and shows the new version', async ({ page, host, versions }) => {
    // The page's clock is the test's: it runs as a clock does, and the test moves it on.
    await page.clock.install()
    await onDevice(page, versions)
    host.publish('second')
    const loads = loadsOf(page)
    const asked = host.requests.length
    // Nothing happens for as long as the page is left alone and its time has not come.
    await page.clock.fastForward('20:00')
    expect(host.requests.slice(asked).filter(request => /ngsw\.json/.test(request.path)), 'requests for the manifest before the asking\'s time').toEqual([])
    await shows(page, versions.first, 'the page before the asking\'s time')
    expect(loads.count, 'loads of the page before the asking\'s time').toBe(0)
    const began = Date.now()
    await page.clock.fastForward('10:30')
    await shows(page, versions.second)
    measured('B, from the asking to the new version on the page', Date.now() - began)
    expect(loads.count, 'loads of the page: one of its own').toBe(1)
  })

  test('B: a tab that comes back to the front asks, at most once a minute, and takes the new version by one load of its own', async ({ page, host, versions }) => {
    await page.clock.install()
    await onDevice(page, versions)
    const manifests = () => host.requests.filter(request => /ngsw\.json/.test(request.path)).length
    const loads = loadsOf(page)
    // The first word that the tab is in front again is an asking: the host has nothing new.
    const asked = manifests()
    await front(page)
    await expect.poll(manifests, { message: 'requests for the manifest, with the tab in front again' }).toBe(asked + 1)
    host.publish('second')
    // Within a minute of that asking nothing is asked, however often the tab comes to the front.
    await page.clock.fastForward('00:30')
    await front(page)
    await front(page)
    await page.waitForTimeout(1500)
    expect(manifests(), 'requests for the manifest within a minute of the last asking').toBe(asked + 1)
    expect(loads.count, 'loads of the page within that minute').toBe(0)
    await page.clock.fastForward('00:45')
    await front(page)
    await shows(page, versions.second)
    expect(loads.count, 'loads of the page: one of its own').toBe(1)
  })

  test('B: every open tab takes the new version when one of them has asked, a tab that says it is hidden too', async ({ page, context, host, versions }) => {
    await onDevice(page, versions)
    // A real browser lets no test hide a tab, so the page's word for it is stood in for; the part's
    // own spec holds a hidden tab with the browser stood in for (new-version.service.spec.ts).
    await page.evaluate(() => Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }))
    host.publish('second')
    const loads = loadsOf(page)
    // A second tab is opened at the site: its start asks the worker, and the worker tells every page it serves.
    const other = await context.newPage()
    await other.goto('./')
    await shows(page, versions.second, 'the tab that says it is hidden')
    await shows(other, versions.second, 'the tab that asked')
    expect(loads.count, 'loads of the hidden tab: one of its own').toBe(1)
    await other.close()
  })

  test('C: the load of its own loses nothing: the same search and filters, the same cards and the same place far down the list', async ({ page, host, versions }) => {
    const written = await writes(page)
    await onDevice(page, versions, SEARCHED)
    await scrollDown(page, 6000)
    const before = await place(page)
    expect(before.cards, 'cards drawn, far down the list').toBeGreaterThan(3 * firstPage(page))
    host.publish('second')
    const loads = loadsOf(page)
    await front(page)
    await shows(page, versions.second)
    expect(loads.count, 'loads of the page: one of its own').toBe(1)
    await expect.poll(() => place(page), { message: 'the list after the load of its own', timeout: 20_000 }).toMatchObject({ address: before.address, cards: before.cards, first: before.first })
    await expect.poll(async () => Math.abs((await place(page)).top - before.top), { message: 'how far the first card in view stands from where it stood, in px', timeout: 20_000 }).toBeLessThanOrEqual(4)
    // The place was kept in the tab's own storage for the load and is used once.
    expect(await mark(page)).toEqual({ taken: [expect.any(String)], kind: 'new-version', at: expect.any(Number) })
    // As it was written before the load: how far down, how many cards, and a number made of the
    // address. The address itself, which holds the search text and the filters, is not in it.
    expect(written.map(write => write.key), 'the keys written to the tab\'s storage: before the load, and once the place was used').toEqual([KEY, KEY])
    const note = JSON.parse(written[0].value)
    expect(note).toEqual({
      taken: [expect.stringMatching(/^[0-9a-f]{40}$/)], kind: 'new-version', at: expect.any(Number), field: false,
      place: { at: expect.stringMatching(/^[0-9a-z]{1,7}$/), y: before.y, cards: before.cards, page: 0 },
    })
    for (const word of ['find=', 'kind=', 'bird', 'habitat', 'forest', 'food', 'invertebrate', 'wingsearch/', '?', '&'])
      expect(written.map(write => write.value).join('\n'), `"${word}" in what was written to the tab's storage`).not.toContain(word)
  })

  test('C: a card\'s page that is open is the same card after the load of its own, at the place its reader was', async ({ page, host, versions }) => {
    await onDevice(page, versions, 'card/3')
    const scroller = page.locator('.card-page-panel .card-page')
    await expect(scroller).not.toHaveClass(/arriving/)
    const name = await page.locator('.card-page-panel h1').textContent()
    await scroller.evaluate(element => { element.scrollTop = 700 })
    host.publish('second')
    const loads = loadsOf(page)
    await front(page)
    await shows(page, versions.second)
    expect(loads.count, 'loads of the page: one of its own').toBe(1)
    await expect(page).toHaveURL(/\/wingsearch\/card\/3$/)
    await expect(page.locator('.card-page-panel h1')).toHaveText(name)
    await expect.poll(() => scroller.evaluate(element => Math.round(element.scrollTop)), { message: 'how far down the card\'s page the reader is', timeout: 20_000 }).toBe(700)
  })

  test.describe('on Birdle', () => {
    test.use(ZONE)

    test('C: the puzzle that is open is the same day with the same guesses after the load of its own', async ({ page, host, versions }) => {
      await page.clock.install({ time: at() })
      await onDevice(page, versions, 'birdle')
      await helpSheet(page).getByRole('button', { name: 'Start guessing' }).click()
      const birds = wrongGuesses(2)
      for (const bird of birds)
        await guess(page, bird)
      const day = await page.locator('app-daily-page .number').textContent()
      const guessed = await rows(page).locator('.name').allTextContents()
      expect([...guessed].sort()).toEqual([...birds].sort())
      const game = await page.evaluate(() => localStorage.getItem('wingsearch.daily'))
      host.publish('second')
      const loads = loadsOf(page)
      await front(page)
      await shows(page, versions.second)
      expect(loads.count, 'loads of the page: one of its own').toBe(1)
      await expect(page).toHaveURL(/\/wingsearch\/birdle$/)
      await expect(page.locator('app-daily-page .number')).toHaveText(day)
      await expect(rows(page)).toHaveCount(2)
      await expect(rows(page).locator('.name')).toHaveText(guessed)
      expect(await page.evaluate(() => localStorage.getItem('wingsearch.daily')), 'the game as the browser keeps it').toBe(game)
      // Someone who has played is not shown how to play again.
      await expect(helpSheet(page)).toBeHidden()
    })

    // The sheet that says how to play opens by itself until it has been closed once, and the load of
    // the page's own is no first visit: what says that the sheet was closed is part of the entry the
    // browser keeps for the puzzle, which the load leaves as it is.
    test('C2: a newcomer who has closed "How to play" and guessed nothing is not shown it again after the load of its own', async ({ page, host, versions, isMobile }) => {
      await page.clock.install({ time: at() })
      await onDevice(page, versions, 'birdle')
      await helpSheet(page).getByRole('button', { name: 'Start guessing' }).click()
      await expect(helpSheet(page)).toBeHidden()
      // The browser tells the page that the sheet has closed a moment after it has closed it.
      await settled(page)
      host.publish('second')
      const loads = loadsOf(page)
      await front(page)
      await shows(page, versions.second)
      expect(loads.count, 'loads of the page: one of its own').toBe(1)
      await expect(page).toHaveURL(/\/wingsearch\/birdle$/)
      await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
      await expect(rows(page)).toHaveCount(0)
      await settled(page)
      await expect(helpSheet(page), 'the sheet "How to play" after the load of the page\'s own').toBeHidden()
      // With a mouse or a trackpad the guess field has the keyboard, as for anyone who has played.
      if (!isMobile) await expect(guessBox(page)).toBeFocused()
      expect(await page.evaluate(() => localStorage.getItem('wingsearch.daily')), 'the entry as the browser keeps it').toBe('{"v":1,"days":{},"seen":true}')
    })

    // A list that was searched and filtered, left for the puzzle by Birdle's door: the door "Cards"
    // leads back to that list (e2e/filters-kept-across-birdle.spec.ts). What was left is kept on the
    // puzzle's own entry of the browser's history, which a load of the page leaves as it is, so the
    // load of the page's own on the puzzle loses nothing of it: the same search and filters and as
    // many cards drawn. The tab's own storage holds the part's note and nothing of the list.
    test('C3: the list that was left for the puzzle comes back by "Cards" after the load of its own on the puzzle, as it was left', async ({ page, host, versions }) => {
      await page.clock.install({ time: at() })
      await onDevice(page, versions, SEARCHED)
      await scrollDown(page, 3000)
      const far = await place(page)
      expect(far.cards, 'cards drawn, down the list').toBeGreaterThan(firstPage(page))
      const names = await tiles(page).locator('.title').allTextContents()
      // The band's door is at the page's top, where the head is tall: down the list, in a window from 1024px
      // wide, the band's doors are not shown. The list is left from its top, with the cards that were drawn.
      await page.evaluate(() => window.scrollTo(0, 0))
      await expect(birdleDoor(page)).toBeVisible()
      await birdleDoor(page).click()
      await expect(page).toHaveURL(/\/wingsearch\/birdle$/)
      await helpSheet(page).getByRole('button', { name: 'Start guessing' }).click()
      await expect(helpSheet(page)).toBeHidden()
      await settled(page)

      host.publish('second')
      const loads = loadsOf(page)
      await front(page)
      await shows(page, versions.second)
      expect(loads.count, 'loads of the page: one of its own').toBe(1)
      await expect(page).toHaveURL(/\/wingsearch\/birdle$/)
      await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
      expect(Object.keys(await kept(page)), 'the keys of the tab\'s own storage').toEqual([KEY])
      expect(JSON.stringify(await kept(page)), 'the tab\'s own storage holds nothing of the list\'s search').not.toContain('find')

      await cardsDoor(page).click()
      await expect(searchBox(page)).toHaveValue('e')
      await expect.poll(() => place(page), { message: 'the list after the load of its own on the puzzle and "Cards"', timeout: 20_000 })
        .toMatchObject({ address: far.address, cards: far.cards, y: 0 })
      await expect(tiles(page).locator('.title'), 'the cards of the list, in their order').toHaveText(names)
      await shows(page, versions.second, 'the list is of the second version')
      expect(loads.count, 'loads of the page, after the way back to the list').toBe(1)
    })
  })

  test('D: on a host that has another version at every look the page loads itself anew once and no second time within five minutes: one more at its next asking after them, and none in the five minutes after that', async ({ page, host, versions }) => {
    // The page's clock is the test's: it runs as a clock does, and the test moves it on.
    await page.clock.install()
    await onDevice(page, versions)
    // Its manifest is another at every request.
    const manifest = JSON.parse(readFileSync(join(BUILD, 'ngsw.json'), 'utf8'))
    let looks = 0
    host.answerWith((_version, path) => path === 'ngsw.json' ? JSON.stringify({ ...manifest, timestamp: manifest.timestamp + ++looks }) : null)
    const loads = loadsOf(page)
    await page.reload()
    // The refresh, and one load of the page's own for the version the worker found.
    await expect.poll(() => loads.count, { message: 'loads of the page: the refresh, and one of its own', timeout: 60_000 }).toBe(2)
    await page.waitForLoadState('load')
    // The page that it brought is told of another version at once, because it asks at its start, and
    // again when the worker looks by itself some seconds after a load.
    await expect.poll(() => looks, { message: 'looks at the manifest: for the refresh, and at the start of the page that the load brought', timeout: 30_000 }).toBeGreaterThanOrEqual(2)
    await page.waitForTimeout(9000)
    expect(loads.count, 'loads of the page, nine seconds on: no second of its own').toBe(2)
    expect((await mark(page)).taken, 'the versions the tab loaded itself anew for').toHaveLength(1)
    // Within the five minutes the tab can come to the front as often as it likes: the page asks, the
    // host has another version again, and the page stays.
    await page.clock.fastForward('03:00')
    let seen = looks
    await front(page)
    await expect.poll(() => looks, { message: 'looks at the manifest, with the tab in front again three minutes on', timeout: 30_000 }).toBeGreaterThan(seen)
    await page.waitForTimeout(3000)
    expect(loads.count, 'loads of the page, three minutes on: no second of its own').toBe(2)
    // Pinned as it is: once the five minutes are over, the version that came within them is taken at
    // the page's next asking. So such a host costs a visitor one load of the page's own in five
    // minutes for as long as the tab asks, and never one straight after another.
    await page.clock.fastForward('03:00')
    seen = looks
    await front(page)
    await expect.poll(() => loads.count, { message: 'loads of the page, six minutes on: a second of its own', timeout: 60_000 }).toBe(3)
    await page.waitForLoadState('load')
    await expect.poll(() => looks, { message: 'looks at the manifest at the start of the page that the second load brought', timeout: 30_000 }).toBeGreaterThan(seen)
    await page.waitForTimeout(9000)
    await page.clock.fastForward('03:00')
    await front(page)
    await page.waitForTimeout(3000)
    expect(loads.count, 'loads of the page, three minutes after its second: no third of its own').toBe(3)
    expect((await mark(page)).taken, 'the versions the tab loaded itself anew for').toHaveLength(2)
  })

  test('D: a load that did not bring the new version is not made again, five minutes on either: the page stays as it is', async ({ page, versions }) => {
    // The page's clock is the test's: it runs as a clock does, and the test moves it on.
    await page.clock.install()
    await onDevice(page, versions)
    const loads = loadsOf(page)
    // The worker says that a version is ready which the next load does not bring: the host has no other than the first.
    const never = 'f'.repeat(40)
    await said(page, never)
    await expect.poll(() => loads.count, { message: 'loads of the page of its own' }).toBe(1)
    await shows(page, versions.first)
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    // Said again, and with the tab in front again: nothing.
    await said(page, never)
    await front(page)
    await said(page, never)
    await page.waitForTimeout(2000)
    expect(loads.count, 'loads of the page: never a second of its own').toBe(1)
    // Nor once the five minutes are over in which the page loads itself anew for no version at all:
    // it has loaded itself anew for this one.
    await page.clock.fastForward('06:00')
    await said(page, never)
    await front(page)
    await page.waitForTimeout(2000)
    expect(loads.count, 'loads of the page, six minutes on').toBe(1)
    expect((await mark(page)).taken).toEqual([never])
    await shows(page, versions.first)
  })

  test('D: the new version is taken once: said again, it loads nothing, and a third version within five minutes waits for the visitor\'s refresh', async ({ page, host, versions }) => {
    await onDevice(page, versions)
    host.publish('second')
    const loads = loadsOf(page)
    await front(page)
    await shows(page, versions.second)
    expect(loads.count, 'loads of the page: one of its own').toBe(1)
    const hash = (await mark(page)).taken[0]
    await said(page, hash)
    await said(page, hash)
    await page.waitForTimeout(2000)
    expect(loads.count, 'loads of the page, with the same version said again').toBe(1)
    // Pinned as it is: the page loads itself anew for no version within five minutes of a load of its
    // own, which is what holds a host that has another version at every look. So a third version
    // that is published within those minutes is fetched by the worker and not taken by this page:
    // the visitor's refresh shows the second version still, the page asks, and the refresh after that shows the third.
    host.publish('third')
    await page.reload()
    await shows(page, versions.second)
    await expect.poll(() => host.requests.some(request => request.version === 'third' && /\/main-[A-Z0-9]{8}\.js$/.test(request.path)),
      { message: 'the worker has fetched the third version\'s script', timeout: 30_000 }).toBe(true)
    await page.waitForTimeout(3000)
    expect(loads.count, 'loads of the page: the one of its own and the visitor\'s refresh').toBe(2)
    await shows(page, versions.second)
    await page.reload()
    await shows(page, versions.third)
    expect(loads.count).toBe(3)
  })

  test('D: a worker that cannot recover: one load by itself, then the site without the worker, and never a third load by itself', async ({ page, context, host, versions, guard }) => {
    await onDevice(page, versions)
    // The worker loses the files that the page fetches only when they are needed, the daily
    // puzzle's script among them, as a browser that is short of room takes files from a site's
    // store. The second version is published, in which the first's scripts are gone, and the host
    // has no manifest to give: the worker cannot fetch the second version, and cannot fetch the
    // first's lost files. Only this story needs such a script, so only this one asks for one, and it
    // takes every one the build has: a second part that is fetched on demand changes nothing here.
    expect(versions.onDemand.length, 'scripts of the build that the page fetches only when they are needed').toBeGreaterThan(0)
    const lost = await page.evaluate(async names => {
      const lost: string[] = []
      for (const name of names) {
        for (const store of await caches.keys()) {
          if (await (await caches.open(store)).delete(new URL(name, document.baseURI).href)) lost.push(name)
        }
      }
      return lost
    }, versions.onDemand)
    expect(lost, 'those scripts, each taken out of the worker\'s store once').toEqual(versions.onDemand)
    host.publish('second')
    const noManifest = host.hold(/ngsw\.json/)
    guard.mayFail.push(...versions.onDemand.map(name => new RegExp(name.replace('.', '\\.'))), /ngsw\.json/)
    guard.maySay.push(/./)
    const loads = loadsOf(page)
    // The visitor opens the puzzle: the page asks for the script, the worker says that it cannot recover.
    await page.getByRole('navigation', { name: 'Parts of the site' }).getByRole('link', { name: /Birdle/ }).click()
    await expect.poll(() => loads.count, { message: 'loads of the page by itself', timeout: 30_000 }).toBe(1)
    await page.waitForLoadState('load')
    expect(await mark(page)).toMatchObject({ kind: 'cannot-recover', taken: [] })
    // That load was answered by the host: the worker, which knows that its version is broken, let it through.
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
    expect(await mark(page)).toMatchObject({ kind: 'worker-off', taken: [] })
    noManifest()
    // Never a third load by itself: the app registers its worker anew, as on a first visit, and the page stays.
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 60_000 })
    await page.waitForTimeout(3000)
    expect(loads.count, 'loads of the page: never a third by itself').toBe(3)
  })

  test('E: in the middle of typing the page loads itself anew all the same: every letter typed before it stands after it, in the field and in the address, and the field has the keyboard again', async ({ page, host, versions }) => {
    const written = await writes(page)
    await onDevice(page, versions)
    host.publish('second')
    // The host holds its answer about the new version until the visitor is typing.
    const answer = host.hold(/ngsw\.json/)
    const loads = loadsOf(page)
    await front(page)
    await searchBox(page).click()
    await searchBox(page).pressSequentially('heron', { delay: 80 })
    await expect(page).toHaveURL(/[?&]find=heron$/)
    await expect(searchBox(page)).toBeFocused()
    const typed = await tiles(page).count()
    answer()
    await shows(page, versions.second)
    expect(loads.count, 'loads of the page: one of its own').toBe(1)
    await expect(searchBox(page)).toHaveValue('heron')
    await expect(page).toHaveURL(/[?&]find=heron$/)
    await expect(tiles(page)).toHaveCount(typed)
    // The keyboard is in the field again, with the caret after the letters: the next letter goes on from them.
    await expect(searchBox(page)).toBeFocused()
    expect(await searchBox(page).evaluate((field: HTMLInputElement) => [field.selectionStart, field.selectionEnd])).toEqual([5, 5])
    await page.keyboard.type('s')
    await expect(searchBox(page)).toHaveValue('herons')
    await expect(page).toHaveURL(/[?&]find=herons$/)
    // The tab's storage holds that the field had the keyboard only until it was given back, and never a letter:
    // not afterwards, and not as it was written before the load, where the note holds a yes for the
    // field and a number made of the address, and neither the address nor the search text.
    expect(JSON.stringify(await kept(page))).not.toContain('heron')
    expect(await mark(page)).toEqual({ taken: [expect.any(String)], kind: 'new-version', at: expect.any(Number) })
    expect(written.map(write => write.key), 'the keys written to the tab\'s storage: before the load, and once the place was used').toEqual([KEY, KEY])
    expect(JSON.parse(written[0].value)).toMatchObject({ field: true, place: { at: expect.stringMatching(/^[0-9a-z]{1,7}$/) } })
    for (const word of ['heron', 'find', 'wingsearch/', '?'])
      expect(written.map(write => write.value).join('\n'), `"${word}" in what was written to the tab's storage`).not.toContain(word)
  })

  test('E: letters that an input method is still putting together are in the address before the load, and in the field after it', async ({ page, context, host, versions }) => {
    await onDevice(page, versions)
    await searchBox(page).click()
    // A browser holds such letters back from the page's form until the visitor has settled them:
    // the field shows them, and neither the list nor the address has heard of them.
    const session = await context.newCDPSession(page)
    await session.send('Input.imeSetComposition', { text: 'kiwi', selectionStart: 4, selectionEnd: 4 })
    await expect(searchBox(page)).toHaveValue('kiwi')
    await page.waitForTimeout(500)
    expect(new URL(page.url()).search, 'the address while the letters are put together').toBe('')
    host.publish('second')
    const loads = loadsOf(page)
    await front(page)
    await shows(page, versions.second)
    expect(loads.count, 'loads of the page: one of its own').toBe(1)
    await expect(searchBox(page)).toHaveValue('kiwi')
    await expect(page).toHaveURL(/[?&]find=kiwi$/)
    await expect(searchBox(page)).toBeFocused()
  })

  test('F: without a connection the list opens, before a new version was taken and after', async ({ page, context, host, versions, guard }) => {
    await onDevice(page, versions)
    // What a page without a connection asks for in vain: the worker's look for a new version, and a
    // bird's picture that no visit has shown. Nothing of the worker's own lists is among it.
    guard.mayFail.push(/\/ngsw\.json\?ngsw-cache-bust=/, /\/ngsw-worker\.js$/, /\/assets\/cards\/birds[^/]*\/\d+\.webp$/)
    const failed: string[] = []
    context.on('requestfailed', request => {
      const path = new URL(request.url()).pathname
      if (versions.upFront.includes(path) || /\/(?:main|chunk|polyfills|styles)-[A-Z0-9]{8}\.(?:js|css)$/.test(path)) failed.push(path)
    })
    // The connection is gone: the host answers nothing, and the browser knows that it has none.
    const connection = async (there: boolean) => {
      host.down(!there)
      await context.setOffline(!there)
    }
    const loads = loadsOf(page)
    await connection(false)
    await page.reload()
    await shows(page, versions.first)
    await expect(tiles(page)).toHaveCount(firstPage(page))
    // The page asked the worker at its start, the worker could ask nobody: nothing of its own follows.
    await page.waitForTimeout(2500)
    expect(loads.count, 'loads of the page without a connection: the refresh alone').toBe(1)
    expect(await kept(page), 'the tab\'s storage').toEqual({})
    // The connection is back, the second version is published, and one refresh shows it.
    await connection(true)
    host.publish('second')
    await page.reload()
    await shows(page, versions.second)
    expect(loads.count, 'loads of the page: two refreshes, and one of its own').toBe(3)
    // Without a connection once more: the version that was taken is the one the worker opens, whole.
    await connection(false)
    await page.reload()
    await shows(page, versions.second)
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(2500)
    expect(loads.count, 'loads of the page: three refreshes, and one of its own').toBe(4)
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

  test('G: a first visit is one load: the page loads nothing anew, and keeps nothing in the tab', async ({ page, versions }) => {
    const loads = loadsOf(page)
    const documents = documentsOf(page)
    await onDevice(page, versions)
    // The worker looks for a new version by itself some seconds after it has had something to do.
    await page.waitForTimeout(7000)
    expect(documents.count, 'documents the page asked for: the visit\'s one').toBe(1)
    expect(loads.count, 'loads of the page').toBe(1)
    expect(await kept(page), 'the tab\'s storage').toEqual({})
    await shows(page, versions.first)
  })

  test.describe('with the worker blocked', () => {
    test.use({ serviceWorkers: 'block' })

    test('G: the page has its stamp, asks for no manifest, loads nothing anew and throws nothing', async ({ page, host, versions }) => {
      await page.clock.install()
      const documents = documentsOf(page)
      await page.goto('./')
      await expect(stampLine(page)).toHaveText(`Version ${versions.first.stamp}`)
      const loads = loadsOf(page)
      host.publish('second')
      await page.clock.fastForward('31:00')
      await front(page)
      await page.waitForTimeout(1500)
      expect(documents.count, 'documents the page asked for: the visit\'s one').toBe(1)
      expect(loads.count, 'loads of the page of its own').toBe(0)
      expect(host.requests.filter(request => /ngsw/.test(request.path)).map(request => request.path), 'requests for the worker or its manifest').toEqual([])
      expect(await kept(page), 'the tab\'s storage').toEqual({})
      await shows(page, versions.first)
    })
  })
})
