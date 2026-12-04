import { Page } from '@playwright/test'
import { test, expect, searchBox, tiles } from './fixtures'

// Back and Forward through cards, the way a player does it: open a card from the grid, follow a
// link in one of its rulings to another card, then walk the history. The dialog has to show the
// card the address names after every step. It did not when both cards were of the same kind: the
// open dialog was reused, its new card assigned from outside, and the OnPush detail view was never
// marked for a check -- so the address and the store moved and the dialog kept the old card.

// Belted Kingfisher's ruling links to the Common Moorhen; American Redstart's links to the
// Anatomist bonus card.
const KINGFISHER = { id: 27, name: 'Belted Kingfisher' }
const MOORHEN = { id: 88, name: 'Common Moorhen' }
const REDSTART = { id: 10, name: 'American Redstart' }
const ANATOMIST = { id: 1000, name: 'Anatomist' }

const dialog = (page: Page) => page.getByRole('dialog')

/** The address is the card's, and the one dialog open shows that card, from its top. */
async function expectCard(page: Page, card: { id: number, name: string }) {
  await expect(page).toHaveURL(new RegExp(`/wingsearch/card/${card.id}$`))
  await expect(dialog(page)).toHaveCount(1)
  const title = dialog(page).locator('.card-content .title')
  await expect(title).toHaveText(card.name)
  // Scrolled back to the top, so the card itself is on screen and not the previous card's rulings.
  // On a phone that is the dialog content scrolling, not the card.
  await expect(title).toBeInViewport()
}

async function expectList(page: Page) {
  await expect(page).toHaveURL(/\/wingsearch\/$/)
  await expect(dialog(page)).toHaveCount(0)
}

/** Searches for a card by name and opens it from the grid. */
async function openFromGrid(page: Page, card: { id: number, name: string }) {
  await searchBox(page).fill(card.name)
  const tile = tiles(page).filter({ has: page.locator('.title', { hasText: card.name }) }).locator('mat-card')
  await tile.click()
  await expectCard(page, card)
  return tile
}

const followRulingLink = (page: Page, id: number) =>
  dialog(page).locator(`[applink="/card/${id}"]`).first().click()

test('Back and Forward between two birds show the bird the address names', async ({ page }) => {
  await page.goto('./')
  const tile = await openFromGrid(page, KINGFISHER)
  await followRulingLink(page, MOORHEN.id)
  await expectCard(page, MOORHEN)

  await page.goBack()
  await expectCard(page, KINGFISHER)
  await page.goForward()
  await expectCard(page, MOORHEN)
  await page.goBack()
  await expectCard(page, KINGFISHER)

  // Back from the first card closes the dialog onto the list as it was, with the tile that opened
  // the dialog focused again.
  await page.goBack()
  await expectList(page)
  await expect(searchBox(page)).toHaveValue(KINGFISHER.name)
  await expect(tile).toBeFocused()

  await page.goForward()
  await expectCard(page, KINGFISHER)
  await expect(page.locator('mat-dialog-container')).toBeFocused()
})

test('Back and Forward between a bird and a bonus card show the card the address names', async ({ page }) => {
  await page.goto('./')
  await openFromGrid(page, REDSTART)
  await followRulingLink(page, ANATOMIST.id)
  await expectCard(page, ANATOMIST)

  await page.goBack()
  await expectCard(page, REDSTART)
  await page.goForward()
  await expectCard(page, ANATOMIST)
  await page.goBack()
  await expectCard(page, REDSTART)
  await page.goBack()
  await expectList(page)
})

test('Back and Forward work from a card opened straight from its address', async ({ page }) => {
  await page.goto(`card/${KINGFISHER.id}`)
  await expectCard(page, KINGFISHER)
  await followRulingLink(page, MOORHEN.id)
  await expectCard(page, MOORHEN)

  await page.goBack()
  await expectCard(page, KINGFISHER)
  await page.goForward()
  await expectCard(page, MOORHEN)
})

test('Back and Forward still follow the address after the dialog was closed', async ({ page }) => {
  await page.goto('./')
  await openFromGrid(page, KINGFISHER)
  await followRulingLink(page, MOORHEN.id)
  await expectCard(page, MOORHEN)
  await dialog(page).getByRole('button', { name: 'Close' }).click()
  await expectList(page)

  await page.goBack()
  await expectCard(page, MOORHEN)
  await page.goBack()
  await expectCard(page, KINGFISHER)
  await page.goForward()
  await expectCard(page, MOORHEN)
  await page.goForward()
  await expectList(page)
})

test('the list keeps its scroll position through Back and Forward', async ({ page }) => {
  await page.goto('./')
  await expect(tiles(page).first()).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 600))
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(600)

  // A tile already on screen, so that clicking it does not scroll the page first.
  const index = await tiles(page).evaluateAll(els => els.findIndex(el => el.getBoundingClientRect().top > 80))
  const tile = tiles(page).nth(index).locator('mat-card')
  await tile.click()
  await expect(dialog(page)).toHaveCount(1)

  // The browser saves a scroll position of 0 for every card entry (the page is pinned behind the
  // dialog). Left to restore it, Forward put the page at the top before the dialog opened, and the
  // dialog then took that as the place to return to.
  for (let i = 0; i < 2; i++) {
    await page.goBack()
    await expectList(page)
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(600)
    await page.goForward()
    await expect(dialog(page)).toHaveCount(1)
  }
  await page.goBack()
  await expectList(page)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(600)
  await expect(tile).toBeFocused()
})

// The browser's own scroll restoration is switched off for card entries only. Switched off for the
// list as well, a reload or a Back from another site put the list back at the top.
test('the list keeps its scroll position through a reload and a Back from another page', async ({ page }) => {
  await page.goto('./')
  await expect(tiles(page).first()).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 600))
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(600)

  await page.reload()
  await expect(tiles(page).first()).toBeVisible()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(600)

  await page.goto('about:blank')
  await page.goBack()
  await expect(tiles(page).first()).toBeVisible()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(600)
})

// The position came back 4 to 8px off whenever the screen began inside a card whose text was still
// being fitted: scroll anchoring followed a line of that text. 600 happened to begin somewhere
// quiet, and stopped doing so when a line was added above the cards on a phone.
test('the list comes back to the pixel wherever the screen began', async ({ page }) => {
  await page.goto('./')
  await expect(tiles(page).first()).toBeVisible()
  for (const y of [452, 500, 552, 648, 700]) {
    await page.evaluate(top => window.scrollTo(0, top), y)
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(y)
    await page.reload()
    await expect(tiles(page).first()).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    await expect.poll(() => page.evaluate(() => window.scrollY), `reloaded at ${y}`).toBe(y)
    // The text is fitted a frame or more after the cards are drawn, so one reading is not enough:
    // the position has to hold for the half second after it was reached.
    const held = await page.evaluate(async () => {
      const positions: number[] = []
      for (let i = 0; i < 10; i++) {
        await new Promise(done => setTimeout(done, 50))
        positions.push(window.scrollY)
      }
      return positions
    })
    expect(held, `half a second after the reload at ${y}`).toEqual(Array(10).fill(y))
  }
})
