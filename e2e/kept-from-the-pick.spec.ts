import { readFileSync } from 'node:fs'
import { BrowserContext, Page } from '@playwright/test'
import { pickSets } from './controls-walk'
import { birdCount, expect, openFilters, pickLanguage, test, tiles } from './fixtures'

// What a visitor picks is kept from the pick on: the language, the sets and the display, each in
// a cookie (src/app/view-address.service.ts, src/app/search/search.component.ts). Until December
// 2026 a pick was kept only once a cookie question had an answer, and a visitor who never answered
// lost it at the next load. The site asks nothing now.
//
// Held here, on the build as it is and on a first visit: each pick is in its cookie straight away
// and is what the plain address shows at the next load; a language that an address only names is
// shown and not kept; and a visit without a pick writes no cookie.

/** The cookies of the site, as `name=value`. */
const cookies = async (context: BrowserContext) => (await context.cookies()).map(cookie => `${cookie.name}=${cookie.value}`).sort()
/** How many days a cookie has left, by the browser's own record of it. */
const days = async (context: BrowserContext, name: string) =>
  Math.round(((await context.cookies()).find(cookie => cookie.name === name).expires - Date.now() / 1000) / 86400)
const birds: { Set: string }[] = JSON.parse(readFileSync('src/assets/data/master.json', 'utf8'))

async function list(page: Page, path = './') {
  await page.goto(path)
  await expect(tiles(page)).toHaveCount(18)
}

test('a language picked on a first visit is kept from the pick: the address stays plain, and the next load of it is in that language', async ({ page, context }) => {
  await list(page)
  expect(await cookies(context)).toEqual([])
  await pickLanguage(page, 'Deutsch')
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  expect(await cookies(context)).toEqual(['language=de'])
  expect(await days(context, 'language')).toBe(180)
  // The address does not carry the pick: the cookie holds it.
  expect(new URL(page.url()).search).toBe('')

  await page.reload()
  await expect(tiles(page)).toHaveCount(18)
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  // And in a tab of its own, by the plain address.
  const tab = await context.newPage()
  await list(tab)
  await expect(tab.locator('html')).toHaveAttribute('lang', 'de')
  expect(await cookies(context)).toEqual(['language=de'])
})

test('a set switched off on a first visit is kept from the press: the next load lists no bird of it', async ({ page, context }) => {
  await list(page)
  const all = await birdCount(page)
  expect(all).toBe(birds.length)
  await openFilters(page)
  await pickSets(page, ['European expansion'])
  const without = birds.filter(bird => bird.Set !== 'european').length
  await expect.poll(() => birdCount(page)).toBe(without)
  expect((await cookies(context)).filter(cookie => cookie.startsWith('expansion.'))).toContain('expansion.european=0')
  expect((await cookies(context)).filter(cookie => !cookie.startsWith('expansion.'))).toEqual([])
  expect(await days(context, 'expansion.european')).toBe(365)

  // The plain address: the visitor's own sets.
  await list(page)
  expect(await birdCount(page)).toBe(without)
})

test('a display picked on a first visit is kept from the pick: the next load paints the cards with it', async ({ page, context }) => {
  await list(page)
  await expect(page.locator('.card-grid .content-wrapper[style*="birds-plates/"]').first()).toBeVisible()
  await openFilters(page)
  await page.locator('.assetPack-select mat-select').click()
  await page.getByRole('option', { name: 'Silhouettes', exact: true }).click()
  await expect(page.getByRole('option')).toHaveCount(0)
  await expect(page.locator('.card-grid .content-wrapper[style*="birds-plates/"]')).toHaveCount(0)
  expect(await cookies(context)).toEqual(['assetPack=silhouette'])
  expect(await days(context, 'assetPack')).toBe(180)

  await list(page)
  await expect(tiles(page).first().locator('.content-wrapper').first()).toHaveAttribute('style', /assets\/cards\/birds\/\d+\.webp/)
  await expect(page.locator('.card-grid .content-wrapper[style*="birds-plates/"]')).toHaveCount(0)
})

test('a language that an address only names is shown and not kept: the plain address is English again', async ({ page, context }) => {
  await list(page, './?lang=de')
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  expect(await cookies(context)).toEqual([])
  await list(page)
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  expect(await cookies(context)).toEqual([])
})

test('a visit without a pick writes no cookie: the list, a search, a card, Birdle', async ({ page, context }) => {
  await page.goto('./?find=heron&habitat=wetland')
  await tiles(page).first().click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.goto('birdle')
  await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
  await page.waitForLoadState('networkidle')
  expect(await cookies(context)).toEqual([])
  expect(await page.evaluate(() => document.cookie)).toBe('')
})
