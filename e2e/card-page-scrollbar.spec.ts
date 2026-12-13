import { Page } from '@playwright/test'
import { test, expect, expectPath, tiles, birdTile } from './fixtures'

// A card's page in a browser that draws its scrollbars as part of the window, which is what Chrome
// and Edge do on Windows and Linux. The other tests cannot see a scrollbar: Playwright starts
// Chromium with `--hide-scrollbars`, and this file starts it without.
//
// Material pins the list behind a dialog and leaves the list's scrollbar standing as an empty
// track. A page scrolls by itself, so its own scrollbar stood directly beside that track: two
// scrollbars at the window's edge. While a page is open the window now has the page's only, and
// the list behind it is held at the width it had, so that it is not laid out again.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } })

const WOODPECKER = 'Acorn Woodpecker'

/** What the window, the list and the open page measure. */
const measure = (page: Page) => page.evaluate(() => {
  const tile = document.querySelector('.card-grid .card-tile').getBoundingClientRect()
  const sheet = document.querySelector<HTMLElement>('.card-page')
  return {
    window: window.innerWidth,
    // The window less the scrollbar of the list, where it has one.
    list: document.documentElement.clientWidth,
    held: document.body.style.width,
    tile: { x: tile.x, y: tile.y, width: tile.width },
    scrollY: window.scrollY,
    page: sheet && { right: sheet.getBoundingClientRect().right, scrollbar: sheet.offsetWidth - sheet.clientWidth },
  }
})

/** The card's page is open and longer than the window, so that it has a scrollbar to show. */
async function shown(page: Page, name: string) {
  // The page of the card that was left can be there for a moment yet, on its way out (a bonus card's is a page
  // too): the page that is waited for is the one whose card has this name.
  const card = page.locator('.card-page', { has: page.locator('.sheet .card-content .title', { hasText: name }) })
  await expect(card).toHaveCount(1)
  await expect.poll(() => card.evaluate(el => el.scrollHeight > el.clientHeight)).toBe(true)
}

test.beforeEach(async ({ page, isMobile }) => {
  test.skip(isMobile, 'a phone draws its scrollbars over the page')
  await page.goto('./')
  await expect(tiles(page).first()).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 600))
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(600)
})

test('a card\'s page has one scrollbar, at the window\'s edge, and the list behind it keeps its width and its place', async ({ page }) => {
  // Opened from the keyboard, so that the focus has a tile to come back to. The focus brings its tile
  // into view, so the list's place is taken after it.
  const tile = birdTile(page, WOODPECKER).locator('mat-card')
  await tile.focus()
  // Where the list begins near the page's top, the focus brings the page back to its top with the tile. The
  // page is then scrolled on a little, with the tile still whole in the window under the search row.
  await page.evaluate(() => window.scrollBy(0, 100))
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
  const before = await measure(page)
  const scrollbar = before.window - before.list
  expect(scrollbar, 'this browser draws scrollbars as part of the window').toBeGreaterThan(0)
  expect(before.scrollY, 'the list is scrolled').toBeGreaterThan(0)

  await page.keyboard.press('Enter')
  await expectPath(page, 'card/2')
  await shown(page, WOODPECKER)
  // The window has no scrollbar of the list's, and the page reaches the window's edge with its own
  // (once it has opened: it grows into its place).
  await expect.poll(async () => (await measure(page)).page).toEqual({ right: before.window, scrollbar })
  const open = await measure(page)
  expect(open.list, 'the window is whole').toBe(open.window)
  // The list behind is as wide as it was, to the pixel.
  expect(open.held).toBe(`${before.list}px`)
  expect(open.tile.width).toBe(before.tile.width)

  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expectPath(page, '')
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(before.scrollY)
  expect(await measure(page)).toEqual(before)
  await expect(tile).toBeFocused()
})

// A bonus card opens as a page as well, and its page is held to the same.
test('a bonus card\'s page has one scrollbar too, and the list behind it keeps its width', async ({ page }) => {
  const before = await measure(page)
  const scrollbar = before.window - before.list
  expect(scrollbar, 'this browser draws scrollbars as part of the window').toBeGreaterThan(0)
  await page.goto('card/1000')
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Anatomist')
  await shown(page, 'Anatomist')
  await expect.poll(async () => (await measure(page)).page).toEqual({ right: before.window, scrollbar })
  const open = await measure(page)
  expect(open.list, 'the window is whole').toBe(open.window)
  expect(open.held).toBe(`${before.list}px`)
})

// Material pins the list once, for the dialog that was open first, and lets go when that dialog
// closes. A page reached from a bonus card's page through a ruling's link is therefore open over
// a list that is not pinned; its scrollbar came back beside the page's.
test('a page reached from a bonus card\'s page has one scrollbar too, and the list has its own again afterwards', async ({ page }) => {
  const before = await measure(page)
  const scrollbar = before.window - before.list
  expect(scrollbar, 'this browser draws scrollbars as part of the window').toBeGreaterThan(0)

  await page.goto('card/1000')
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Anatomist')
  // A bird that a ruling of the Anatomist's names.
  await page.getByRole('dialog').locator('[applink="/card/56"]').first().click()
  await expectPath(page, 'card/56')
  await shown(page, 'Burrowing Owl')
  await expect(page.locator('app-bonus-card-detail')).toHaveCount(0)
  await expect.poll(async () => (await measure(page)).page).toEqual({ right: before.window, scrollbar })
  const open = await measure(page)
  expect(open.list, 'the window is whole').toBe(open.window)
  expect(open.held).toBe(`${before.list}px`)

  // Escape is a step back to the bonus card's page, which the bird's page was reached from; the list
  // is held under it as it was. One more Escape is the list.
  await page.keyboard.press('Escape')
  await expectPath(page, 'card/1000')
  // The bird's page closes and the bonus card's opens: for a moment both are there.
  await expect(page.locator('app-bird-card-detail')).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(1)
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Anatomist')
  await expect.poll(async () => (await measure(page)).held, 'the width the list is held at, with the bonus card\'s page back')
    .toBe(`${before.list}px`)
  await expect.poll(async () => (await measure(page)).page).toEqual({ right: before.window, scrollbar })
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const after = await measure(page)
  expect({ list: after.list, held: after.held, tile: after.tile.width }).toEqual({ list: before.list, held: '', tile: before.tile.width })
})
