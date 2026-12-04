import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Page } from '@playwright/test'
import { test, expect, openFilters, searchBox, tiles } from './fixtures'

// The "Bird display" select, which the filter panel shows while the search text is `images`.
//
// The site used to offer three displays there: the silhouettes, Robbie's hand-drawn birds and
// pictures made with Stable Diffusion, an AI model. The public site no longer has the third:
// Stonemaier Games' page of fan projects, which lists this site, allows no AI-generated content.
// The pictures stay in the repository for a local build (`npm run build:ai-pack`). The public
// site's third display is now the historical plates, which are scans of old bird books in the
// public domain and have tests of their own (plates.spec.ts).
//
// These tests run against the public build, like every other test here. The last group is for
// a local build with the pack and runs only when E2E_AI_PACK is set (the commands are in
// e2e/README.md); it is how the local build is kept working, since no workflow builds it.
const LOCAL = !!process.env.E2E_AI_PACK

/** A request for one of the pack's pictures, at the address the site had them. */
const PACK_PICTURE = /\/assets\/cards\/birds-diffusion\//
/** The cards the pack has a picture for, from the index that only the local build reads. */
const PACK_IDS: string[] = Object.keys(
  JSON.parse(readFileSync(join(__dirname, '..', 'src', 'ai-pack', 'pictures.json'), 'utf8')).diffusion)
// Osprey is a core-set bird, so every expansion setting shows it, and the pack has its picture.
const OSPREY_ID = 182

const select = (page: Page) => page.getByRole('combobox', { name: 'Bird display' })
const options = (page: Page) => page.getByRole('option')

/** Shows the select: it is only there while the search text is `images`, in the open filter panel. */
async function showSelect(page: Page) {
  await searchBox(page).fill('images')
  await openFilters(page)
  await expect(select(page)).toBeVisible()
}

/** The picture each card on the page is drawn with: the `background-image` of its wrapper. */
const pictures = (page: Page) => page.locator('app-bird-card .content-wrapper, app-hummingbird-card .content-wrapper')
  .evaluateAll(cards => cards.map(card => getComputedStyle(card).backgroundImage))

const storedChoice = async (page: Page) => (await page.context().cookies()).filter(cookie => cookie.name === 'assetPack')

/**
 * The cookies of a visitor who answered the cookie question and chose the AI-made pictures while
 * the site had them. The select wrote the choice without a path, which puts it on the folder of
 * the page it was written from: the list's, `/wingsearch`.
 */
async function choseThePackBefore(page: Page, baseURL: string) {
  const { hostname } = new URL(baseURL)
  await page.context().addCookies([
    { name: 'consent', value: 'denied', url: baseURL },
    { name: 'assetPack', value: 'diffusion', domain: hostname, path: '/wingsearch' },
  ])
  expect((await storedChoice(page)).map(cookie => cookie.value)).toEqual(['diffusion'])
}

test.describe('the public site', () => {
  test.skip(LOCAL, 'this build is a local one, with the pack')

  test('offers the silhouettes, the hand-drawn birds and the historical plates, and nothing AI-made', async ({ page, baseURL }) => {
    await page.context().addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
    await page.goto('./')
    await showSelect(page)
    await expect(select(page)).toHaveText('Silhouettes')

    await select(page).click()
    await expect(options(page)).toHaveText(['Silhouettes', 'Robbie\'s birds', 'Historical plates'])
    // The whole page with the list open, the list included.
    await expect(page.locator('body')).not.toContainText(/AI-made|diffusion/i)

    // The hand-drawn pack is as it was: its dialog, and its pictures on the cards.
    await options(page).filter({ hasText: 'Robbie\'s birds' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText('This fan art is drawn by Robbie')
    await expect(dialog).not.toContainText(/AI-made|diffusion/i)
    await dialog.getByRole('button', { name: 'Close' }).click()
    await searchBox(page).fill('')
    await expect(tiles(page)).toHaveCount(18)
    await expect.poll(async () => (await pictures(page)).filter(picture => /\/assets\/cards\/birds-robbie\//.test(picture)).length)
      .toBeGreaterThan(0)
  })

  test('a visitor who chose the AI-made pictures before sees the silhouettes, and the stored choice is gone',
    async ({ page, baseURL, guard }) => {
      await choseThePackBefore(page, baseURL)
      await page.goto('./')
      await expect(tiles(page)).toHaveCount(18)
      await page.waitForLoadState('networkidle')

      // Every bird on the page is drawn with its silhouette, and no picture of the pack was asked for.
      const drawn = await pictures(page)
      expect(drawn.length).toBeGreaterThan(0)
      expect(drawn.filter(picture => !/\/assets\/cards\/birds\/\d+\.webp/.test(picture))).toEqual([])
      expect(guard.requests.filter(url => PACK_PICTURE.test(url))).toEqual([])
      expect(await storedChoice(page)).toEqual([])

      // The select is back on the default. With the stored value left in place, showing it threw.
      await showSelect(page)
      await expect(select(page)).toHaveText('Silhouettes')
      await select(page).click()
      await expect(options(page)).toHaveText(['Silhouettes', 'Robbie\'s birds', 'Historical plates'])
      await expect(options(page).first()).toHaveAttribute('aria-selected', 'true')

      // And it stays so on the next visit.
      await page.goto('./')
      await expect(tiles(page)).toHaveCount(18)
      await page.waitForLoadState('networkidle')
      expect(guard.requests.filter(url => PACK_PICTURE.test(url))).toEqual([])
      expect(await storedChoice(page)).toEqual([])
    })

  // The choice was stored on the list's folder, and a card's address is in another one.
  test('the same for a visit that starts at a card\'s address', async ({ page, baseURL, guard }) => {
    expect(PACK_IDS).toContain(String(OSPREY_ID))
    await choseThePackBefore(page, baseURL)
    await page.goto(`card/${OSPREY_ID}`)
    const card = page.getByRole('dialog').locator('app-bird-card .content-wrapper')
    await expect(card).toBeVisible()
    await page.waitForLoadState('networkidle')

    expect(await card.evaluate(element => getComputedStyle(element).backgroundImage)).toContain(`/assets/cards/birds/${OSPREY_ID}.webp`)
    expect(guard.requests.filter(url => PACK_PICTURE.test(url))).toEqual([])
    expect(await storedChoice(page)).toEqual([])
  })

  test('has no picture of the pack at the address it had', async ({ request }) => {
    for (const id of [PACK_IDS[0], String(OSPREY_ID), PACK_IDS[PACK_IDS.length - 1]]) {
      const response = await request.get(`assets/cards/birds-diffusion/${id}.webp`)
      expect(response.status(), `assets/cards/birds-diffusion/${id}.webp`).toBe(404)
    }
  })
})

test.describe('a local build with the pack', () => {
  test.skip(!LOCAL, 'the public build has no such pack; set E2E_AI_PACK for a build made with `ai-pack`')

  test('offers the pack under a name that says it is AI-made, and shows it once chosen', async ({ page, baseURL, guard }) => {
    await page.context().addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
    await page.goto('./')
    await showSelect(page)
    await select(page).click()
    await expect(options(page)).toHaveText(['Silhouettes', 'Robbie\'s birds', 'Historical plates', 'AI-made (Stable Diffusion)'])

    await options(page).filter({ hasText: 'AI-made' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText('These pictures are AI-made')
    await expect(dialog).toContainText('The public site does not show them. They are part of this local build only.')
    await expect(dialog.getByRole('link', { name: 'The scripts to do this are in the repository on GitHub.' }))
      .toHaveAttribute('href', 'https://github.com/navarog/wingsearch/tree/master/scripts/images/ai-bird-art')
    await dialog.getByRole('button', { name: 'Close' }).click()
    await expect(select(page)).toHaveText('AI-made (Stable Diffusion)')

    // The cards are drawn with the pack's pictures, which this build serves.
    await searchBox(page).fill('')
    await expect(tiles(page)).toHaveCount(18)
    await expect.poll(async () => (await pictures(page)).filter(picture => PACK_PICTURE.test(picture)).length).toBeGreaterThan(0)
    await page.waitForLoadState('networkidle')
    expect(guard.requests.filter(url => PACK_PICTURE.test(url)).length).toBeGreaterThan(0)

    // The choice is kept for the next visit, as it always was.
    expect((await storedChoice(page)).map(cookie => cookie.value)).toEqual(['diffusion'])
    await page.reload()
    await expect(tiles(page)).toHaveCount(18)
    await expect.poll(async () => (await pictures(page)).filter(picture => PACK_PICTURE.test(picture)).length).toBeGreaterThan(0)
    expect((await storedChoice(page)).map(cookie => cookie.value)).toEqual(['diffusion'])
  })
})
