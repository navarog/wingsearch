import { test, expect, searchBox, tiles, birdTile, firstPage } from './fixtures'

// The name suggestions (src/app/store/name-suggest.ts) in the real build: a misspelt name shows the
// note and the card it meant, a search that finds something shows the cards it always did and no note.
// The guard in fixtures.ts applies here too.

const note = (page: import('@playwright/test').Page) => page.locator('.suggestion-note')

test('a misspelt name shows the closest card under a note saying it is a guess', async ({ page }) => {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))

  await searchBox(page).fill('ospray')
  await expect(note(page)).toHaveText('No card matches “ospray”. Showing the closest names instead.')
  await expect(note(page)).toHaveAttribute('role', 'status')
  await expect(tiles(page)).toHaveCount(1)
  await expect(birdTile(page, 'Osprey')).toBeVisible()
})

test('a search that finds something shows no note', async ({ page }) => {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))

  await searchBox(page).fill('osprey')
  await expect(birdTile(page, 'Osprey')).toBeVisible()
  await expect(note(page)).toHaveCount(0)

  // And a search that finds nothing close to any name stays empty, without a note.
  await searchBox(page).fill('xylophone')
  await expect(tiles(page)).toHaveCount(0)
  await expect(note(page)).toHaveCount(0)
})
