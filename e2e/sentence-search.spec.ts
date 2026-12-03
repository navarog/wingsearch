import { test, expect, searchBox, tiles, birdTile, birdCount, openFilters } from './fixtures'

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

test('a row of chips stands in the room under the panel on a wide screen, and above the cards on a phone', async ({ page, isMobile }) => {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
  const before = (await tiles(page).first().boundingBox()).y

  await searchBox(page).fill(SENTENCE)
  await expect(chip(page, 'Wetland')).toBeVisible()
  await expect(tiles(page)).toHaveCount(17)
  const chips = await row(page).boundingBox()
  const after = (await tiles(page).first().boundingBox()).y

  // From 850px up the cards do not move when the chips appear. Below, the row is in the flow.
  if (isMobile) expect(after).toBeGreaterThanOrEqual(before + chips.height)
  else expect(after).toBe(before)
  expect(chips.y + chips.height).toBeLessThanOrEqual(after)
})

test('chips that need more room than the open filter panel leaves push the cards down', async ({ page }) => {
  await page.goto('./')
  await openFilters(page)
  // Twelve chips are three rows at 700px, 140px in all, and the room under the open panel is 100px.
  await searchBox(page).fill('forest birds from the base game with a brown power and a bowl nest that eat seeds and fruit'
    + ' worth at least 2 points with at least 3 eggs facing left under 40cm that cost at least 1 food and are not predators')
  await expect(row(page).locator('button')).toHaveCount(12)
  await expect(tiles(page)).toHaveCount(3)

  // Polled, because the room changes height over 225ms as the panel does.
  await expect.poll(async () => {
    const chips = await row(page).boundingBox()
    const first = await tiles(page).first().boundingBox()
    return first.y - (chips.y + chips.height)
  }).toBeGreaterThanOrEqual(0)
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

test('after a tap on the last chip the search box is left alone, where a phone would open its keyboard', async ({ page, isMobile }) => {
  await page.goto('./')
  await searchBox(page).fill('wetland birds under 30cm')
  // A finger on the phone, the mouse on the desktop.
  const press = (label: string) => isMobile ? chip(page, label).tap() : chip(page, label).click()

  await press('Wetland')
  await expect(chip(page, '< 30 cm')).toBeFocused()
  await press('< 30 cm')
  await expect(row(page)).toHaveCount(0)

  if (isMobile) await expect(searchBox(page)).not.toBeFocused()
  else await expect(searchBox(page)).toBeFocused()
})

test('a search that already finds cards is left alone', async ({ page }) => {
  await page.goto('./')
  // `wetland` is in the power text of 28 cards, which is what this search has always shown.
  await searchBox(page).fill('wetland')
  // 24 birds and 4 bonus cards.
  await expect.poll(() => birdCount(page)).toBe(24)
  await expect(row(page)).toHaveCount(0)
})
