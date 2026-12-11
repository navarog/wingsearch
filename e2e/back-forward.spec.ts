import { Page } from '@playwright/test'
import { test, expect, expectPath, searchBox, tiles } from './fixtures'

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
  await expectPath(page, `card/${card.id}`)
  await expect(dialog(page)).toHaveCount(1)
  const title = dialog(page).locator('.card-content .title')
  // As a list: exactly one title, with the card's name. While one card goes and the next comes, two
  // dialogs are in the page for a moment, and the same assertion with one text would end the test there.
  await expect(title).toHaveText([card.name])
  // Scrolled back to the top, so the card itself is on screen and not the previous card's rulings.
  // On a phone that is the dialog content scrolling, not the card.
  await expect(title).toBeInViewport()
}

async function expectList(page: Page) {
  await expectPath(page, '')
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

// "Back" in the bar of a card's page is the browser's own step back (way-back.spec.ts): from a card that was
// reached from another card it leads to that card, and from there to the list. It adds no entry,
// so Forward leads onto the cards again and Back off them, as if Back had been pressed twice.
test('Back and Forward still follow the address after the cards were left by "Back" in their bar', async ({ page }) => {
  await page.goto('./')
  await openFromGrid(page, KINGFISHER)
  await followRulingLink(page, MOORHEN.id)
  await expectCard(page, MOORHEN)
  await dialog(page).getByRole('button', { name: 'Back', exact: true }).click()
  await expectCard(page, KINGFISHER)
  await dialog(page).getByRole('button', { name: 'Back', exact: true }).click()
  await expectList(page)

  await page.goForward()
  await expectCard(page, KINGFISHER)
  await page.goForward()
  await expectCard(page, MOORHEN)
  await page.goBack()
  await expectCard(page, KINGFISHER)
  await page.goBack()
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
//
// The place is 700px down, inside the cards. Where the top of the window cuts through the row of
// the two links under the panel, a reload comes back one pixel further down: the browser holds on
// to a line of text there, and the line is set anew when its font arrives. That is so with the
// links at 532px (a visitor who has answered) and at 566px (a first visit, under the question),
// and 600px, where this test used to scroll, is on the row of a first visit.
test('the list keeps its scroll position through a reload and a Back from another page', async ({ page }) => {
  await page.goto('./')
  await expect(tiles(page).first()).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 700))
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(700)

  await page.reload()
  await expect(tiles(page).first()).toBeVisible()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(700)

  await page.goto('about:blank')
  await page.goBack()
  await expect(tiles(page).first()).toBeVisible()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(700)
})
