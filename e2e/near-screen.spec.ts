import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { BrowserContext, Page } from '@playwright/test'
import { test, expect, tiles, firstPage } from './fixtures'

// A card of the list asks for its bird's picture when the card comes near the screen
// (src/app/near-screen.ts): within a window's height above or below the window. The list draws
// eighteen cards at a time, and on a phone most of them stand far below the first screen; a bird's
// historical plate, which a visitor who has chosen nothing is shown, is a file some twenty times
// the size of a silhouette. So a visit asks for the pictures of the cards it is near, and for the
// others when the visitor scrolls to them. A card that waits is whole but for its bird: its name,
// its numbers, its symbols, and the printed beak direction of a card that will show a plate.
//
// The Karma specs (src/app/near-screen.spec.ts) hold the wait itself, and that a card which is
// near when it is drawn is told in the turn it is drawn in. They run in a frame of the test
// runner's page, where the browser's observer counts nothing as near that the frame's edge cuts
// off, so that a scroll brings the pictures of the cards up to a window's height away is held
// here, on the built site.

/** The cards that have a historical plate, from the index the site reads. */
const WITH_PLATE: Record<string, boolean> =
  JSON.parse(readFileSync(join(__dirname, '..', 'src', 'assets', 'data', 'extra-assets.json'), 'utf8')).plates
const PICTURE = /\/assets\/cards\/birds[^/]*\/\d+\.webp$/
/** A card's picture as its address under the site's folder. */
const file = (url: string) => /assets\/cards\/birds[^/]*\/\d+\.webp/.exec(url)?.[0]
/** The pictures of cards that were asked for so far, each as often as it was asked for. */
const askedFor = (requests: string[]) => requests.filter(url => PICTURE.test(url)).map(file)

interface Tile { name: string, top: number, bottom: number, at: number, picture: string | null, printedBeak: boolean, says: number }
/**
 * The cards of the list in their order: where each stands from the window's top and in the page,
 * the picture it is painted with, if any, and whether it prints a beak direction under the picture.
 */
const cards = (page: Page): Promise<Tile[]> => page.evaluate(() => [...document.querySelectorAll('.card-grid .card-tile')].map(tile => {
  const { top, bottom } = tile.getBoundingClientRect()
  const art = tile.querySelector<HTMLElement>('app-bird-card .content-wrapper, app-hummingbird-card .content-wrapper')
  return {
    name: tile.querySelector('.title')?.textContent.trim() ?? '',
    top, bottom, at: Math.round((top + scrollY) * 2) / 2,
    picture: /assets\/cards\/birds[^/]*\/\d+\.webp/.exec(art?.style.backgroundImage ?? '')?.[0] ?? null,
    printedBeak: !!tile.querySelector('.beak.printed'),
    // How much the card says, in letters, and how many symbols it draws.
    says: tile.textContent.trim().length + tile.querySelectorAll('img').length,
  }
}))
// A card counts as near when it reaches into the window made a window's height taller at either
// end. The page settles while it loads (a font arrives, a line wraps), so a card that stands
// within this many pixels of that line is asked nothing of.
const SLACK = 40
const near = (tile: Tile, height: number) => tile.top < 2 * height - SLACK && tile.bottom > -height + SLACK
const far = (tile: Tile, height: number) => tile.top > 2 * height + SLACK || tile.bottom < -height - SLACK
/** The picture a visitor who has chosen nothing is shown of a bird: its plate, or its silhouette where it has none. */
const shownOf = (picture: string) => {
  const id = /(\d+)\.webp$/.exec(picture)[1]
  return `assets/cards/${WITH_PLATE[id] ? 'birds-plates' : 'birds'}/${id}.webp`
}

/** The list of a visit, loaded and at rest. */
async function visit(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height })
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await page.evaluate(() => document.fonts.ready)
  await page.waitForLoadState('networkidle')
}

/** A visitor who has answered the cookie question and whose stored choice of a display is the silhouettes. */
async function choseSilhouettes(context: BrowserContext, baseURL: string) {
  const { hostname } = new URL(baseURL)
  await context.addCookies(Object.entries({ consent: 'denied', assetPack: 'silhouette' })
    .map(([name, value]) => ({ name, value, domain: hostname, path: '/wingsearch' })))
}

// At 1280x800 the list stands beside the open filters, and its first page is twenty cards in five
// rows of four: four rows are within a window's height of the first screen, and the fifth is far.
// The lower window and the two phones have more cards that are far.
const SIZES = [[1280, 800], [1280, 450], [390, 844], [320, 568]]
const WITH_FAR_CARDS = [[1280, 450], [390, 844]]

for (const [width, height] of SIZES) {
  test(`a first visit asks for the pictures of the cards within a window's height of the window, and for no other, at ${width}x${height}`,
    async ({ page, guard, isMobile }) => {
      test.skip(isMobile !== (width < 600), 'a phone\'s sizes in the phone project, the desktop\'s in the desktop project')
      await visit(page, width, height)
      const list = await cards(page)
      expect(list.length).toBe(firstPage(page))

      // Every card that is near is painted, with the bird's plate where it has one; no card that is far is.
      const [nearby, farAway] = [list.filter(tile => near(tile, height)), list.filter(tile => far(tile, height))]
      expect(nearby.length, 'cards near the window').toBeGreaterThan(0)
      expect(nearby.filter(tile => !tile.picture).map(tile => tile.name), 'cards near the window that are not painted').toEqual([])
      expect(nearby.filter(tile => tile.picture !== shownOf(tile.picture)).map(tile => tile.picture), 'pictures that are not the display\'s').toEqual([])
      expect(nearby.filter(tile => /birds-plates/.test(tile.picture)).length, 'cards near the window that show a plate').toBeGreaterThan(0)
      expect(farAway.filter(tile => tile.picture).map(tile => tile.name), 'cards far from the window that are painted').toEqual([])
      if (width === 1280 && height === 800) expect(farAway.length, 'at this size the fifth row of four is far, and no other card').toBe(4)
      else expect(farAway.length, 'cards far from the window').toBeGreaterThan(2)

      // What was asked for is what is painted: each picture once, and nothing of a card that waits.
      const painted = list.filter(tile => tile.picture).map(tile => tile.picture)
      expect(askedFor(guard.requests).sort()).toEqual(painted.sort())

      // A card that waits is whole but for its bird: its name, what it says and its symbols, and
      // the printed beak direction, which a painted card has exactly where it shows a plate.
      const waits = list.filter(tile => !tile.picture)
      expect(waits.filter(tile => !tile.name || tile.says < 20).map(tile => tile.name), 'cards that wait and say nothing').toEqual([])
      expect(list.filter(tile => tile.picture && tile.printedBeak !== /birds-plates/.test(tile.picture)).map(tile => tile.name),
        'painted cards whose printed beak direction does not go with a plate').toEqual([])
      if (waits.length) expect(waits.filter(tile => tile.printedBeak).length, 'cards that wait and print their beak direction').toBeGreaterThan(0)
    })
}

for (const [width, height] of WITH_FAR_CARDS) {
  test(`scrolling brings the pictures of the cards that come near, each asked for once, and moves no card, at ${width}x${height}`,
    async ({ page, guard, isMobile }) => {
      test.skip(isMobile !== (width < 600), 'a phone\'s sizes in the phone project, the desktop\'s in the desktop project')
      await visit(page, width, height)
      const before = await cards(page)
      const waiting = before.filter(tile => !tile.picture)
      expect(waiting.length, 'cards that wait for their picture when the visit begins').toBeGreaterThan(2)

      // One screen down: the cards that are near now are painted, and those still far are not.
      await page.evaluate(() => window.scrollBy(0, innerHeight))
      await expect.poll(async () => (await cards(page)).slice(0, before.length).filter(tile => near(tile, height) && !tile.picture).map(tile => tile.name),
        'cards near the window that are not painted, one screen down').toEqual([])
      await page.waitForLoadState('networkidle')
      const after = (await cards(page)).slice(0, before.length)
      expect(after.filter(tile => far(tile, height) && tile.picture && !before.find(card => card.name === tile.name).picture)
        .map(tile => tile.name), 'cards far from the window that were painted by the scroll').toEqual([])
      expect(after.filter(tile => tile.picture).length, 'cards painted after the scroll').toBeGreaterThan(before.filter(tile => tile.picture).length)
      // A card that was painted keeps its picture when it is left behind.
      expect(after.filter(tile => !tile.picture && before.find(card => card.name === tile.name).picture).map(tile => tile.name)).toEqual([])
      // A picture that arrives moves nothing: every card is where it was in the page.
      expect(after.map(tile => [tile.name, tile.at])).toEqual(before.map(tile => [tile.name, tile.at]))

      // Down to the last card of the first page, a screen at a time, as a list is read: all of them are
      // painted, and no picture was asked for twice. One jump to the last card would pass the rows between,
      // which were never near the window, where the first page is more than three windows tall.
      const last = tiles(page).nth(before.length - 1)
      for (let screens = 0; screens < 40 && !await last.evaluate(tile => tile.getBoundingClientRect().top < innerHeight); screens++) {
        await page.evaluate(() => window.scrollBy(0, innerHeight))
        await expect.poll(async () => (await cards(page)).slice(0, before.length).filter(tile => near(tile, height) && !tile.picture).map(tile => tile.name),
          'cards near the window that are not painted, on the way down the first page').toEqual([])
      }
      await last.scrollIntoViewIfNeeded()
      await expect.poll(async () => (await cards(page)).slice(0, before.length).filter(tile => !tile.picture).map(tile => tile.name),
        'cards of the first page that are not painted at the end of them').toEqual([])
      // The list has gone on by now, and the cards it added are painted as they come near, so the
      // page and the requests are read until they agree: what was asked for is what is painted.
      await expect.poll(async () => {
        const painted = (await cards(page)).filter(tile => tile.picture).map(tile => tile.picture)
        const asked = askedFor(guard.requests)
        return {
          paintedAndNotAskedFor: painted.filter(picture => !asked.includes(picture)),
          askedForAndNotPainted: asked.filter(picture => !painted.includes(picture)),
          askedForTwice: asked.filter((picture, at) => asked.indexOf(picture) !== at),
        }
      }).toEqual({ paintedAndNotAskedFor: [], askedForAndNotPainted: [], askedForTwice: [] })
    })

  test(`a visitor who chose the silhouettes is asked to wait the same way, and is sent no plate, at ${width}x${height}`,
    async ({ page, context, baseURL, guard, isMobile }) => {
      test.skip(isMobile !== (width < 600), 'a phone\'s sizes in the phone project, the desktop\'s in the desktop project')
      await choseSilhouettes(context, baseURL)
      await visit(page, width, height)
      const list = await cards(page)
      const [nearby, farAway] = [list.filter(tile => near(tile, height)), list.filter(tile => far(tile, height))]
      expect(nearby.filter(tile => !/^assets\/cards\/birds\/\d+\.webp$/.test(tile.picture ?? '')).map(tile => tile.name),
        'cards near the window that are not painted with their silhouette').toEqual([])
      expect(farAway.length, 'cards far from the window').toBeGreaterThan(2)
      expect(farAway.filter(tile => tile.picture).map(tile => tile.name), 'cards far from the window that are painted').toEqual([])
      expect(list.filter(tile => tile.printedBeak).map(tile => tile.name), 'cards that print a beak direction under a silhouette').toEqual([])
      expect(askedFor(guard.requests).sort()).toEqual(list.filter(tile => tile.picture).map(tile => tile.picture).sort())
      expect(guard.requests.filter(url => /birds-plates/.test(url)), 'requests for a plate').toEqual([])
    })

  test(`a page that goes to paper paints every card that still waits, at ${width}x${height}`, async ({ page, isMobile }) => {
    test.skip(isMobile !== (width < 600), 'a phone\'s sizes in the phone project, the desktop\'s in the desktop project')
    await visit(page, width, height)
    expect((await cards(page)).filter(tile => !tile.picture).length, 'cards that wait for their picture').toBeGreaterThan(2)

    // What a browser tells a page before it prints it. The page was not scrolled.
    await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
    await expect.poll(async () => (await cards(page)).filter(tile => !tile.picture).map(tile => tile.name),
      'cards that are not painted on the way to paper').toEqual([])
    expect(await page.evaluate(() => scrollY)).toBe(0)
    const list = await cards(page)
    expect(list.filter(tile => tile.picture !== shownOf(tile.picture)).map(tile => tile.picture)).toEqual([])
  })
}
