import { test, expect, searchBox, tiles, birdTile, birdCount } from './fixtures'

// A search read as a sentence (src/app/store/sentence-search.ts) in the real build: the chips under
// the search box, what they are called, and what removing one does. The guard in fixtures.ts applies
// here too.

const SENTENCE = 'cheap wetland birds that tuck cards'

const row = (page: import('@playwright/test').Page) => page.locator('app-understood .understood')
const chip = (page: import('@playwright/test').Page, label: string) =>
  page.getByRole('button', { name: `Filter understood: ${label}. Remove.`, exact: true })

test('a sentence becomes chips for its filters and a text search for the rest', async ({ page }) => {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
  await expect(row(page)).toHaveCount(0)

  await searchBox(page).fill(SENTENCE)
  await expect(chip(page, 'food cost ≤ 1')).toBeVisible()
  await expect(chip(page, 'Wetland')).toBeVisible()
  await expect(row(page).locator('button')).toHaveCount(2)
  await expect(row(page).locator('.understood-note')).toHaveText('Searched for “tuck”')
  await expect(page.locator('app-understood [role="status"]')).toHaveText('Filter understood: food cost ≤ 1, Wetland')
  expect(await birdCount(page)).toBe(17)
  await expect(tiles(page)).toHaveCount(17)
  await expect(birdTile(page, 'Barn Swallow')).toBeVisible()
})

test('a chip is big enough to tap and sits under the search box', async ({ page, isMobile }) => {
  await page.goto('./')
  await searchBox(page).fill(SENTENCE)

  const wetland = await chip(page, 'Wetland').boundingBox()
  const box = await searchBox(page).boundingBox()
  // 44px on a phone; a mouse pointer gets by with less.
  expect(wetland.height).toBeGreaterThanOrEqual(isMobile ? 44 : 36)
  expect(wetland.y).toBeGreaterThan(box.y + box.height)
  // In view without scrolling or opening the filter panel.
  expect(wetland.y + wetland.height).toBeLessThan(page.viewportSize().height)
})

test('removing a chip searches its words as plain text and leaves the other chip', async ({ page }) => {
  await page.goto('./')
  await searchBox(page).fill(SENTENCE)
  await expect(tiles(page)).toHaveCount(17)

  await chip(page, 'Wetland').click()
  await expect(chip(page, 'Wetland')).toHaveCount(0)
  await expect(chip(page, 'food cost ≤ 1')).toBeVisible()
  await expect(row(page).locator('.understood-note')).toHaveText('Searched for “wetland tuck”')
  // The one cheap bird whose power text has both words.
  await expect(tiles(page)).toHaveCount(1)
  await expect(birdTile(page, 'Common Teal')).toBeVisible()
  // The words stay in the box, and the focus goes to the chip that is left.
  await expect(searchBox(page)).toHaveValue(SENTENCE)
  await expect(chip(page, 'food cost ≤ 1')).toBeFocused()
})

test('a chip can be removed from the keyboard, and the focus ends in the search box', async ({ page }) => {
  await page.goto('./')
  await searchBox(page).fill('wetland birds under 30cm')
  await expect(chip(page, 'Wetland')).toBeVisible()
  await expect(chip(page, '< 30 cm')).toBeVisible()

  await chip(page, 'Wetland').focus()
  await page.keyboard.press('Delete')
  await expect(chip(page, 'Wetland')).toHaveCount(0)
  await expect(chip(page, '< 30 cm')).toBeFocused()

  await page.keyboard.press('Enter')
  await expect(row(page)).toHaveCount(0)
  await expect(searchBox(page)).toBeFocused()
  // Both phrases are plain text now, which no card has: what this search showed before.
  await expect(tiles(page)).toHaveCount(0)

  // Typed again from an empty box, the words are filters again.
  await searchBox(page).fill('')
  await searchBox(page).fill('wetland birds under 30cm')
  await expect(chip(page, 'Wetland')).toBeVisible()
})

test('a search that already finds cards is left alone', async ({ page }) => {
  await page.goto('./')
  // `wetland` is in the power text of 28 cards, which is what this search has always shown.
  await searchBox(page).fill('wetland')
  // 24 birds and 4 bonus cards.
  await expect.poll(() => birdCount(page)).toBe(24)
  await expect(row(page)).toHaveCount(0)
})
