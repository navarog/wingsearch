import { Page } from '@playwright/test'
import { test, expect, tiles, openFilters, showList, searchBox } from './fixtures'
import { Face, GlyphsOnPage, data, facesOfTheBuild, glyphsOnPage, lettersWithMarks, toldOfGlyphs } from './mark-place'

// With offline-pictures.spec.ts, the specs that let the service worker register
// (playwright.config.ts blocks it everywhere else). It is about a visitor who comes back
// without a connection: the fonts the page needs must then be in the worker's cache, or the
// page is drawn in system fonts with the icons' names spelt out. Two things put them there.
//
// The worker fetches the fonts of the first screen, the one a card's dialog adds and the one a
// bonus card adds, by itself with every version of the site (the `first-screen-fonts` group of
// ngsw-config.json). That is
// what a visitor who already has the worker depends on: a new version arrives in the
// background, the next visit runs it, and if that visit is offline the page has only what the
// worker fetched.
//
// Every other font is kept once a request for it has passed through the worker. A first visit
// loads its fonts before the worker exists, so src/app/offline-files.ts asks for the loaded
// files again when the worker takes control.
//
// The checks of the first two tests are on the worker's cache. offline-pictures.spec.ts loads the
// page without a connection, and fails on a font that does not load as well. The last test here
// loads a page without a connection too, for the one kind of letter whose font is then missing.
test.use({ serviceWorkers: 'allow' })

const FONT = /\/media\/[^/]+\.(woff2|otf)$/
const fileName = (url: string) => url.split('/').pop()
// A card's dialog sets its notes (the appendix entry, the rulings) in Jost italic, which the
// list of cards does not use.
const DIALOG_FONT = 'jost-latin-wght-italic.woff2'
// A bonus card sets its name in Pangolin, which nothing else of the list's page is set in. The
// list's first cards are birds, so a first visit does not load it, and a bonus card that is drawn
// without a connection would have its name in a font of the device.
const BONUS_FONT = 'pangolin-latin-400-normal.woff2'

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

test('the worker fetches the fonts of the first screen, of an opened card and of a bonus card by itself', async ({ page, guard }) => {
  test.setTimeout(90_000)
  const group = await firstScreenFonts(page)
  expect(group).toContain(DIALOG_FONT)
  expect(group).toContain(BONUS_FONT)

  // A document of the site that draws no text in a web font and does not start the app, so that
  // whatever ends up in the worker's cache was fetched by the worker, as it is when a new
  // version of the site installs behind a page that is still running the old one.
  await page.goto('robots.txt')
  await page.evaluate(() => navigator.serviceWorker.register('ngsw-worker.js'))
  await expect.poll(() => keptFonts(page), { timeout: 60_000 }).toEqual(group)

  // And they are the fonts of the first screen, of a card opened from it and of a bonus card, no
  // more and no fewer: a font one of the three starts to use has to join the group, and one that
  // none of them uses any more must not be downloaded for nothing.
  const loaded = fontsThePageLoads(page)
  const settled = async (fonts: string[], what: string) => {
    // Not `networkidle`: with a worker in control of the page it does not reliably come.
    await expect.poll(() => [...loaded].sort(), { message: what, timeout: 15_000 }).toEqual(fonts)
    await page.evaluate(() => document.fonts.ready)
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
    expect([...loaded].sort(), what).toEqual(fonts)
  }
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
  // The filters are a part of the list's page: open beside the list in a wide window, and closed
  // in a narrower one, where they are not laid out until they are shown. A browser asks for a face
  // when a text set in it is laid out. The group is the fonts of the list's page with its filters,
  // so they are shown here, as a visitor shows them: they are set in the faces the list has.
  await openFilters(page)
  await settled(group.filter(file => file !== DIALOG_FONT && file !== BONUS_FONT), 'the fonts the first screen of the home page loads')
  // The one font more is for a card opened from the list, and the first card needs no other.
  // In a narrow window the shown filters stand in the list's place, so the list is shown again first.
  await showList(page)
  await tiles(page).first().click()
  await expect(page.locator('.card-detail-panel .card-content > app-bird-card')).toBeVisible()
  await settled(group.filter(file => file !== BONUS_FONT), 'the fonts the home page and a card opened from it load')
  // The last font is for a bonus card, found here by its name: its tile in the list sets the name in it.
  await page.keyboard.press('Escape')
  await expect(page.locator('.card-detail-panel')).toHaveCount(0)
  await searchBox(page).fill('Anatomist')
  await expect(tiles(page)).toHaveCount(1)
  await expect(tiles(page).locator('app-bonus-card')).toBeVisible()
  await settled(group, 'the fonts the home page, a card opened from it and a bonus card load')
  expect(guard.blockedAnalytics).toEqual([])
})

test('after one visit the service worker has kept every font the page loaded', async ({ page, context, guard, baseURL }) => {
  // The worker registers when the app is stable, or after 30 s at the latest.
  test.setTimeout(90_000)
  const group = await firstScreenFonts(page)
  const loaded = fontsThePageLoads(page)

  // A visitor who reads the site in Polish, on a bonus card's page. Polish letters are in other
  // files than the English ones, which the worker does not fetch by itself, and the page has
  // them before the worker exists. (The site reads the language once the cookie question has
  // been answered, so this visitor has declined.)
  await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }, { name: 'language', value: 'pl', url: baseURL }])
  await page.goto('card/1000')
  await expect(page.locator('.card-detail-panel .card-content > app-bonus-card')).toBeVisible()
  await expect(tiles(page)).toHaveCount(18)
  await page.evaluate(() => document.fonts.ready)
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 60_000 })

  const handedOver = [...loaded].filter(file => !group.includes(file))
  const what = 'fonts the page loaded that the worker does not fetch by itself'
  expect(handedOver, what).toContain('open-sans-latin-ext-wdth75-400-normal.woff2')
  await expect.poll(() => keptFonts(page), { timeout: 15_000 }).toEqual([...loaded].sort())
  // The four families that used to come from another host, and the two that never did.
  for (const family of ['jost-', 'open-sans-', 'pangolin-', 'material-icons', 'CardenioModern-', 'Yellowtail-']) {
    expect([...loaded].filter(file => file.startsWith(family)), `a ${family} file`).not.toEqual([])
  }
  expect(guard.blockedAnalytics).toEqual([])
})

// ---- A letter whose file the worker does not have ----
//
// The worker fetches the fonts of the first screen by itself, not every file of a family. Jost's
// long vowels (ā ē ī ō ū) are in its `latin-ext` file, which a page asks for when a text of its
// holds one. A visitor whose worker has only what it fetched by itself, and who has no
// connection, asks for that file in vain, and a font of the device draws the letter: whole, with
// its bar over it, in another face than the letters beside it. That is known and left as it is:
// the group is the first screen's fonts, and a file added to it is a download for every
// visitor's worker. What must hold is that the letter is whole. While the `latin` file's range
// had the bar, that file drew such a letter itself, as a plain letter and a bar after it, and
// without a connection as well. A worker that a visit with a connection has handed the
// `latin-ext` file (the test above is about that hand-over) draws the letter in Jost.

/** The family a card's page sets its running text in. */
const TEXT_FAMILY = 'Jost'

/** What a card's page asks for that no visit has fetched, and so does not get without a connection. */
const OF_A_VISIT = [
  // The card's own pictures: the bird, a fan drawing, a plate.
  /\/assets\/cards\/birds[^/]*\/(?:large\/)?\d+\.webp$/,
  // The species links, the players' pictures, a plate's credit and its box.
  /\/assets\/data\/(?:species\/en|community-art|plates|plate-boxes)\.json$/,
  // The part about the bird and the map of recorded sightings.
  /\/assets\/(?:data\/)?bird-side\//, /\/assets\/data\/bird-sightings\//,
]

/** Waits until the worker's store holds every file the manifest has it fetch by itself: the page and its scripts as well as the fonts. */
async function workerHasItsOwnFiles(page: Page, baseURL: string) {
  const manifest = await (await page.request.get('ngsw.json')).json()
  const folder = new URL(baseURL).pathname
  const groups: { installMode: string, urls: string[] }[] = manifest.assetGroups
  const upFront = groups.filter(group => group.installMode === 'prefetch').flatMap(group => group.urls).map(url => url.slice(folder.length)).sort()
  const kept = () => page.evaluate(async base => {
    const files: string[] = []
    for (const name of await caches.keys()) {
      // The worker keeps the files of each group in a cache of its own, named "…:assets:<group>:cache".
      if (!/:assets:[^:]+:cache$/.test(name)) continue
      for (const request of await (await caches.open(name)).keys()) files.push(request.url.slice(base.length))
    }
    return files.sort()
  }, baseURL)
  await expect.poll(kept, { message: 'the files in the worker\'s store', timeout: 90_000 }).toEqual(upFront)
}

test('without a connection, a letter whose file the worker did not fetch by itself is drawn whole, by a font of the device', async ({ page, context, guard, baseURL }) => {
  test.setTimeout(150_000)
  await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
  const group = await firstScreenFonts(page)

  // A text the page has without a connection: a ruling written about a card, which is in the
  // bundle. In it, a letter with a mark that is one character, that a file of the text's family
  // is for, and that none of the files the worker fetches by itself is for.
  const faces = facesOfTheBuild().filter(face => face.family === TEXT_FAMILY && face.style === 'normal')
  const notFetched = (letter: string) => {
    const whole = [...letter.normalize('NFC')]
    const isFor = (face: Face) => face.covers(whole[0].codePointAt(0))
    return whole.length === 1 && faces.some(isFor) && !faces.some(face => group.includes(face.file) && isFor(face))
  }
  const card = (data('master.json') as { id: number, rulings?: { text: string }[] }[])
    .map(({ id, rulings }) => ({ id, letters: [...new Set((rulings || []).flatMap(ruling => lettersWithMarks(ruling.text)))].filter(notFetched) }))
    .find(({ letters }) => letters.length)
  expect(card, `no card has a ruling of its own with a letter that a file of ${TEXT_FAMILY} is for and none of the worker's own files is. `
    + 'Either no ruling holds such a letter any more, and this test needs another text to read, or the first-screen-fonts group of '
    + 'ngsw-config.json names the file of such letters now. Then the worker has it without a connection, and this test is turned round: '
    + `${TEXT_FAMILY} draws such a letter, no font of the device does, and no font is asked for in vain`).toBeTruthy()

  // The worker with what it fetched by itself and nothing else (as in the first test).
  await page.goto('robots.txt')
  await page.evaluate(() => navigator.serviceWorker.register('ngsw-worker.js'))
  await workerHasItsOwnFiles(page, baseURL)
  expect(await keptFonts(page), 'the fonts in the worker\'s store').toEqual(group)

  // No connection, for the page and for the worker; the worker looks for a new version now and then.
  guard.mayFail.push(/\/robots\.txt\?without-a-connection$/, /\/ngsw\.json\?ngsw-cache-bust=/, ...OF_A_VISIT)
  await context.setOffline(true)
  const status = await page.evaluate(() => fetch('robots.txt?without-a-connection', { cache: 'no-store' }).then(r => r.status, () => 0))
  expect(status, 'the answer to a request for a file the worker does not keep, without a connection').not.toBe(200)
  // A font may be asked for in vain when it is none of the worker's own; one of those must load.
  const own = group.map(file => file.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')
  guard.mayFail.push(new RegExp(`/media/(?!(?:${own})$)[^/]+\\.(?:woff2|otf)$`))
  const inVain = new Set<string>()
  context.on('response', response => {
    if (response.status() >= 400 && FONT.test(response.url())) inVain.add(fileName(response.url()))
  })
  context.on('requestfailed', request => {
    if (FONT.test(request.url()) && request.failure()?.errorText !== 'net::ERR_ABORTED') inVain.add(fileName(request.url()))
  })

  // To say which fonts drew a text, the browser's inspector reads the page's own document once
  // more, from the browser's cache alone, and the document came from the worker: that miss is the
  // inspector's and no request of the page's.
  guard.mayFail.push(new RegExp(`/card/${card.id}$`))
  await page.goto(`card/${card.id}`)
  await expect(page.locator('.card-page')).not.toHaveClass(/arriving/)
  const rulings = '.card-page .rulings'
  const known = `known, and left as it is: the worker does not fetch the file of ${TEXT_FAMILY} that has this letter by itself, so the page asks for it `
    + 'in vain and a font of the device draws the letter. If the page has the letter in the site\'s own face without a connection now, '
    + 'that is the better page: turn this expectation round'
  for (const letter of card.letters) {
    await expect(page.locator(rulings)).toContainText(letter)
    await page.evaluate(() => document.fonts.ready)
    const drawn: GlyphsOnPage = await glyphsOnPage(page, rulings, letter)
    expect(drawn, `a text in sight under ${rulings} with ${letter}`).toBeTruthy()
    // One glyph, as its plain form is: not a plain letter and its mark, which is how the mark came to stand after its letter.
    expect(drawn.glyphs, `${toldOfGlyphs(letter, drawn)}: the letter is drawn in parts`).toBe(drawn.plain)
    expect(drawn.fonts.filter(font => !font.own).map(font => font.family), `${toldOfGlyphs(letter, drawn)}. A font of the device is ${known}`).not.toEqual([])
  }
  expect([...inVain], `font files the page asked for in vain: ${known}`).not.toEqual([])
  expect(guard.blockedAnalytics).toEqual([])
})
