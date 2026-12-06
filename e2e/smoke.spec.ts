import { test, expect, searchBox, tiles, birdTile, birdCount, openFilters } from './fixtures'
import { QUESTION, SAYS } from './count-lines'

// Every test here also runs the guard in fixtures.ts: no uncaught error, no failed request for
// the site's own files, no analytics request let through. Each test runs at 1280x800 and at
// 390x844 (the `desktop` and `phone` projects).

// Osprey is a core-set brown-power bird, so every expansion setting shows it.
const OSPREY_ID = 182

test('the page renders cards, not a blank shell', async ({ page }) => {
  await page.goto('./')
  await expect(page.locator('app-root app-search')).toBeVisible()
  await expect(searchBox(page)).toBeVisible()
  // The first page of results is 18 cards (SLICE_WINDOW in the reducer).
  await expect(tiles(page)).toHaveCount(18)
  await expect(tiles(page).first().locator('app-bird-card .title')).not.toBeEmpty()
  expect(await birdCount(page)).toBeGreaterThan(500)
})

// The tag the site loads once a visitor accepts. Nothing else from an analytics host is wanted.
const GA4_TAG = 'https://www.googletagmanager.com/gtag/js?id=G-G2MRDF5R18'

test('a first visit asks before analytics, and sends nothing while it waits', async ({ page, guard }) => {
  await page.goto('./')
  const banner = page.getByRole('region', { name: QUESTION })
  await expect(banner).toBeVisible()
  await expect(banner.getByRole('button', { name: 'Accept' })).toBeVisible()
  await expect(banner.getByRole('button', { name: 'Decline' })).toBeVisible()
  // What is counted without asking stands in the question itself, above what it asks about: the
  // sentence a build with this one's two count lines says, or none where it counts nothing.
  // (count.spec.ts holds the sentence to what the published site sends; a build served here sends nothing.)
  await expect(banner.locator('p')).toHaveText([
    ...(SAYS.line ? [SAYS.line] : []),
    /^If you accept, Google Analytics counts visits and which features get used\./,
  ])
  await expect(tiles(page)).toHaveCount(18)
  await page.waitForLoadState('networkidle')
  // Not even an attempt: the block in fixtures.ts would have recorded one.
  expect(guard.blockedAnalytics).toEqual([])
})

test('accepting loads the GA4 tag once, and the next visit loads it without asking', async ({ page, guard }) => {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
  expect(guard.blockedAnalytics).toEqual([])

  const banner = page.getByRole('region', { name: QUESTION })
  await banner.getByRole('button', { name: 'Accept' }).click()
  await expect(banner).toHaveCount(0)
  // The tag did try to load, so the block is what stopped it rather than luck.
  await expect.poll(() => guard.blockedAnalytics).toEqual([GA4_TAG])

  await page.reload()
  await expect(tiles(page)).toHaveCount(18)
  await expect(page.getByRole('region', { name: QUESTION })).toHaveCount(0)
  await expect.poll(() => guard.blockedAnalytics).toEqual([GA4_TAG, GA4_TAG])
})

test('declining sends nothing, now or on the next visit', async ({ page, guard }) => {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)

  const banner = page.getByRole('region', { name: QUESTION })
  await banner.getByRole('button', { name: 'Decline' }).click()
  await expect(banner).toHaveCount(0)

  await page.reload()
  await expect(tiles(page)).toHaveCount(18)
  await expect(page.getByRole('region', { name: QUESTION })).toHaveCount(0)
  await page.waitForLoadState('networkidle')
  expect(guard.blockedAnalytics).toEqual([])
})

test('a search finds the card, and clearing it restores the list', async ({ page }) => {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
  const everything = await birdCount(page)

  await searchBox(page).fill('osprey')
  await expect(birdTile(page, 'Osprey')).toBeVisible()
  expect(await birdCount(page)).toBeLessThan(everything)

  await page.getByRole('button', { name: 'Clear', exact: true }).click()
  await expect(searchBox(page)).toHaveValue('')
  await expect(tiles(page)).toHaveCount(18)
  expect(await birdCount(page)).toBe(everything)
})

test('a filter narrows the list', async ({ page }) => {
  await page.goto('./')
  await searchBox(page).fill('osprey')
  await expect(birdTile(page, 'Osprey')).toBeVisible()
  const before = await birdCount(page)

  await openFilters(page)
  // Osprey has a brown power; a click on another colour keeps that colour and takes Osprey out of
  // the result.
  await page.getByRole('button', { name: 'pink power', exact: true }).click()
  await expect(birdTile(page, 'Osprey')).toHaveCount(0)
  expect(await birdCount(page)).toBeLessThan(before)

  // A click on brown adds it to the colours in the list.
  await page.getByRole('button', { name: 'brown power', exact: true }).click()
  await expect(birdTile(page, 'Osprey')).toBeVisible()
})

test('clicking a card opens its detail dialog', async ({ page }) => {
  await page.goto('./')
  await searchBox(page).fill('osprey')
  await birdTile(page, 'Osprey').click()

  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog.locator('app-bird-card .title')).toHaveText('Osprey')
  // The card's address, and after it the search the card was opened from.
  await expect(page).toHaveURL(new RegExp(`/wingsearch/card/${OSPREY_ID}\\?find=osprey$`))

  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(page).toHaveURL(/\/wingsearch\/\?find=osprey$/)
})

test('loading /card/<id> from the address bar opens that card', async ({ page }) => {
  // Answered as GitHub Pages answers it: by the card's own page, card/<id>.html, with status 200.
  const response = await page.goto(`card/${OSPREY_ID}`)
  expect(response.status()).toBe(200)
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog.locator('app-bird-card .title')).toHaveText('Osprey')
  await expect(page).toHaveURL(new RegExp(`/wingsearch/card/${OSPREY_ID}$`))
})

test('an address the build has no page for is answered by 404.html and still opens the app', async ({ page }) => {
  // No card has this id, so there is no card/<id>.html: the host answers with 404.html, a copy of
  // the shell, and status 404, and the app routes on the address. This is how every card's
  // address was served before the build wrote a page for each.
  const response = await page.goto('card/99999')
  expect(response.status()).toBe(404)
  await expect(tiles(page).first()).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('switching the language translates the cards', async ({ page }) => {
  await page.goto('./')
  // German for Osprey. In English nothing matches it.
  await searchBox(page).fill('Fischadler')
  await expect(tiles(page)).toHaveCount(0)

  await openFilters(page)
  await page.getByRole('combobox', { name: 'Language' }).click()
  await expect(page.getByRole('listbox')).toBeVisible()
  await page.getByRole('option', { name: 'Deutsch' }).click()

  const osprey = birdTile(page, 'Fischadler')
  await expect(osprey).toBeVisible()
  await expect(osprey).toContainText('Alle Spieler erhalten 1')
})
