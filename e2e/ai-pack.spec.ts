import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Page } from '@playwright/test'
import { puzzleNumber } from '../src/app/daily/daily-schedule'
import { ZONE, answerOf, birdNamed, guess, openDaily, reveal, rows, wrongGuesses } from './daily'
import { test, expect, openFilters, tiles, firstPage } from './fixtures'

// The "Bird display" select, at the foot of the filter panel.
//
// The site used to offer three displays there: the silhouettes, Robbie's hand-drawn birds and
// pictures made with Stable Diffusion, an AI model. The public site no longer has the third:
// Stonemaier Games' page of fan projects, which lists this site, allows no AI-generated content.
// The pictures stay in the repository for a local build (`npm run build:ai-pack`). The public
// site's third display is now the historical plates, which are scans of old bird books in the
// public domain and have tests of their own (plates.spec.ts). They are also what a visitor is
// shown who has chosen nothing, and so what a visitor is shown whose stored choice is the pack the
// site no longer has: the plate of a bird that has one, and the silhouette of every other bird.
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
/** The cards that have a historical plate, from the index the site reads. */
const PLATE_IDS: string[] = Object.keys(
  JSON.parse(readFileSync(join(__dirname, '..', 'src', 'assets', 'data', 'extra-assets.json'), 'utf8')).plates)
/** The picture a visitor who has chosen nothing is shown of a card: its plate where it has one, its silhouette otherwise. */
const shownOf = (id: number | string) => `assets/cards/${PLATE_IDS.includes(String(id)) ? 'birds-plates' : 'birds'}/${id}.webp`
/** The pictures among these that are not what such a visitor is shown of their card. */
const notAsShown = (drawn: string[]) => drawn.filter(picture => {
  const [, file, id] = /(assets\/cards\/birds[^/]*\/(\d+)\.webp)/.exec(picture) ?? []
  return !file || file !== shownOf(id)
})

const select = (page: Page) => page.getByRole('combobox', { name: 'Bird display' })
const options = (page: Page) => page.getByRole('option')

/** Shows the select: it is in the open filter panel. */
async function showSelect(page: Page) {
  await openFilters(page)
  await expect(select(page)).toBeVisible()
}

/**
 * The picture each card on the page is drawn with: the `background-image` of its wrapper. A card of
 * the list has none until it has been near the screen, and is left out.
 */
const pictures = (page: Page) => page.locator('app-bird-card .content-wrapper, app-hummingbird-card .content-wrapper')
  .evaluateAll(cards => cards.map(card => getComputedStyle(card).backgroundImage).filter(picture => picture !== 'none'))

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
    await expect(select(page)).toHaveText('Historical plates')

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
    // The list is there, in whole pages of cards: its first, and those it took while the page was
    // brought to the field and back. Beside the filters the list takes a page at a small scroll.
    await expect.poll(() => tiles(page).count()).toBeGreaterThanOrEqual(firstPage(page))
    expect(await tiles(page).count() % firstPage(page), 'cards in the list beyond whole pages of cards').toBe(0)
    await expect.poll(async () => (await pictures(page)).filter(picture => /\/assets\/cards\/birds-robbie\//.test(picture)).length)
      .toBeGreaterThan(0)
  })

  test('a visitor who chose the AI-made pictures before sees what a visitor who chose nothing sees, and the stored choice is gone',
    async ({ page, baseURL, guard }) => {
      await choseThePackBefore(page, baseURL)
      await page.goto('./')
      await expect(tiles(page)).toHaveCount(firstPage(page))
      await page.waitForLoadState('networkidle')

      // Every bird that is painted is drawn with its plate, or with its silhouette where it has no
      // plate, and no picture of the pack was asked for. Nothing has opened.
      const drawn = await pictures(page)
      expect(drawn.length).toBeGreaterThan(0)
      expect(notAsShown(drawn)).toEqual([])
      expect(drawn.filter(picture => /birds-plates/.test(picture)).length, 'cards painted with a plate').toBeGreaterThan(0)
      expect(guard.requests.filter(url => PACK_PICTURE.test(url))).toEqual([])
      expect(await storedChoice(page)).toEqual([])
      await expect(page.getByRole('dialog')).toHaveCount(0)

      // The select is back on what a visitor starts with. With the stored value left in place, showing it threw.
      await showSelect(page)
      await expect(select(page)).toHaveText('Historical plates')
      await select(page).click()
      await expect(options(page)).toHaveText(['Silhouettes', 'Robbie\'s birds', 'Historical plates'])
      await expect(options(page).last()).toHaveAttribute('aria-selected', 'true')

      // And it stays so on the next visit.
      await page.goto('./')
      await expect(tiles(page)).toHaveCount(firstPage(page))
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

    expect(await card.evaluate(element => getComputedStyle(element).backgroundImage)).toContain(`/${shownOf(OSPREY_ID)}`)
    expect(guard.requests.filter(url => PACK_PICTURE.test(url))).toEqual([])
    expect(await storedChoice(page)).toEqual([])
  })

  // The daily puzzle's page draws its birds in the chosen display too, and does not draw the list,
  // which is what takes the stored choice away. So the choice is still stored while the puzzle is
  // open. It names no file there, and it is gone once the visitor is at the list.
  test.describe('at the daily puzzle', () => {
    test.use(ZONE)

    test('the puzzle draws what a visitor who chose nothing is shown and asks for no picture of the pack, and the choice goes at the list',
      async ({ page, baseURL, guard }) => {
        // The puzzle's other tests hold the page's clock at a day of their own. This one plays the
        // real day's bird, with the clock at the start of the hour: the stored choice is taken away
        // by giving the cookie a date in the past by the page's clock, and the browser, which goes
        // by its own, would keep a cookie that a page a week ahead had "deleted".
        const now = new Date()
        now.setMinutes(0, 0, 0)
        const today = puzzleNumber(now, ZONE.timezoneId)
        const inThePack = wrongGuesses(10, today).find(name => PACK_IDS.includes(String(birdNamed(name).id)))

        await choseThePackBefore(page, baseURL)
        await openDaily(page, now)
        await guess(page, inThePack)
        await guess(page, answerOf(today)['Common name'])
        await expect(reveal(page).locator('.result')).toHaveText('Solved in 2!')
        await page.waitForLoadState('networkidle')

        // Both guesses and the reveal's card: the bird's plate, or its silhouette where it has no
        // plate, also of the bird the pack had a picture for.
        const drawn = await page.locator('app-daily-row img.thumb')
          .evaluateAll((pictures: HTMLImageElement[]) => pictures.map(picture => picture.getAttribute('src')))
        drawn.push(await reveal(page).locator('.card app-bird-card .content-wrapper').evaluate(wrapper =>
          new URL(getComputedStyle(wrapper).backgroundImage.replace(/^url\("(.*)"\)$/, '$1')).pathname.replace(/^\/wingsearch\//, '')))
        expect(drawn).toHaveLength(3)
        expect(notAsShown(drawn)).toEqual([])
        expect(await rows(page).last().locator('img.thumb').getAttribute('src')).toBe(shownOf(birdNamed(inThePack).id))
        expect(guard.requests.filter(url => PACK_PICTURE.test(url))).toEqual([])
        expect((await storedChoice(page)).map(cookie => cookie.value)).toEqual(['diffusion'])

        await page.getByRole('link', { name: 'All cards' }).click()
        await expect(tiles(page)).toHaveCount(firstPage(page))
        await page.waitForLoadState('networkidle')
        expect(guard.requests.filter(url => PACK_PICTURE.test(url))).toEqual([])
        expect(await storedChoice(page)).toEqual([])
      })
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
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await expect.poll(async () => (await pictures(page)).filter(picture => PACK_PICTURE.test(picture)).length).toBeGreaterThan(0)
    await page.waitForLoadState('networkidle')
    expect(guard.requests.filter(url => PACK_PICTURE.test(url)).length).toBeGreaterThan(0)

    // The choice is kept for the next visit, as it always was.
    expect((await storedChoice(page)).map(cookie => cookie.value)).toEqual(['diffusion'])
    await page.reload()
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await expect.poll(async () => (await pictures(page)).filter(picture => PACK_PICTURE.test(picture)).length).toBeGreaterThan(0)
    expect((await storedChoice(page)).map(cookie => cookie.value)).toEqual(['diffusion'])
  })
})
