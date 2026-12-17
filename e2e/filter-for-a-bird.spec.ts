import { readFileSync } from 'node:fs'
import { Page } from '@playwright/test'
import { test, expect, tiles, openFilters, showList, countTile, searchBox } from './fixtures'
import { chipsSay, setChip, tile } from './filter-controls'

// A filter for a bird (src/app/store/bird-filter.ts), as a visitor meets it. A control that reads
// what only a bird card prints, set away from its start, lists birds: no bonus card, which prints
// nothing of the kind, and no hummingbird card, whose card shows none of it but the way its beak
// points. The switches of the kinds of card stay on, their tiles count what the list holds, and the
// cards are back as soon as the filter is taken back. A typed word is no such filter.
//
// The numbers are reckoned from the card data the build ships. Where the filters stand in the
// list's place (a window narrower than 1080px) they are opened for a press and closed for a look
// at the list, as a visitor does it.

const SITE = process.env.E2E_SITE || 'dist/wingsearch'
interface Card { 'Nest type': string, 'Beak direction': string }
const cards = (file: string): Card[] => JSON.parse(readFileSync(`${SITE}/assets/data/${file}.json`, 'utf8'))
const [BIRDS, HUMMINGBIRDS, BONUSES] = [cards('master'), cards('hummingbirds'), cards('bonus')]

const KINDS = ['birds', 'hummingbirds', 'bonus cards']
const NO_NEST = 'no nest'
const LEFT = 'beak pointing left'
// A beak that points both ways counts as pointing left too.
const pointsLeft = (card: Card) => ['L', 'LL', 'LR'].includes(card['Beak direction'])

/** The three counts on the tiles of the kinds of card: birds, hummingbirds, bonus cards. */
// textContent, not innerText: the tiles stand among the filters, which are not drawn while they are closed.
const counts = (page: Page) =>
  Promise.all(KINDS.map(async kind => Number((await countTile(page, kind).locator('.tile-n').textContent()).trim())))

/** The list holds these counts, and the page's heading says their sum. */
async function lists(page: Page, birds: number, hummingbirds: number, bonus: number) {
  await expect.poll(() => counts(page)).toEqual([birds, hummingbirds, bonus])
  const all = birds + hummingbirds + bonus
  await expect(page.locator('app-search h1')).toHaveText(all === 1 ? '1 card' : `${all} cards`)
}

/** A press on a tile of the filters, which are opened for it where they are closed. */
async function press(page: Page, name: string) {
  await openFilters(page)
  await expect(tile(page, name)).toHaveCount(1)
  await tile(page, name).click()
}

/** A filter taken back by its chip in the row with the count of cards, which is drawn while the list is. */
async function takeBack(page: Page, says: string) {
  await expect(setChip(page, says)).toHaveCount(1)
  await setChip(page, says).click()
}

const address = (page: Page, search: string) => expect(page).toHaveURL(url => url.search === search)

test('a filter for a bird lists birds: no bonus card, and a hummingbird only by its beak', async ({ page }) => {
  const without = BIRDS.filter(bird => bird['Nest type'] === 'none').length
  const [left, leftHummingbirds] = [BIRDS.filter(pointsLeft).length, HUMMINGBIRDS.filter(pointsLeft).length]
  // Some birds have no nest, and some hummingbirds point left: the story has something to list at each step.
  expect([without, left, leftHummingbirds].every(some => some > 0), 'the card data has a card for each step').toBe(true)
  expect(HUMMINGBIRDS.every(card => card['Nest type'] === 'none'), 'the hummingbird cards\' data says "none" for a nest').toBe(true)

  // The list as it opens: every card, by kind.
  await page.goto('./')
  await expect(tiles(page).first()).toBeVisible()
  await lists(page, BIRDS.length, HUMMINGBIRDS.length, BONUSES.length)

  // A filter for a bird: the birds without a nest. The hummingbird cards' data says "none" too, and
  // their card shows no nest; a bonus card has none to show.
  await press(page, NO_NEST)
  await lists(page, without, 0, 0)
  // The switches of the kinds of card are where they were: on, each with what the list holds of its kind.
  for (const kind of KINDS)
    await expect(tile(page, kind)).toHaveAttribute('aria-pressed', 'true')
  await showList(page)
  await expect(tiles(page)).toHaveCount(without)
  await expect(tiles(page).locator('app-bird-card')).toHaveCount(without)
  await expect(tiles(page).locator('app-hummingbird-card, app-bonus-card')).toHaveCount(0)
  // The address is the filter's and nothing else, and the one chip is the filter's own.
  await address(page, '?nest=none')
  await expect.poll(() => chipsSay(page)).toEqual([NO_NEST])

  // The filter taken back, by its chip: every card again.
  await takeBack(page, NO_NEST)
  await lists(page, BIRDS.length, HUMMINGBIRDS.length, BONUSES.length)
  await address(page, '')
  await expect.poll(() => chipsSay(page)).toEqual([])

  // A typed word is no filter for a bird: the bonus card it finds is listed.
  await searchBox(page).fill('anatomist')
  await lists(page, 0, 0, 1)
  await expect(tiles(page).locator('app-bonus-card')).toHaveCount(1)
  await expect(tiles(page)).toHaveCount(1)

  // The same word and the filter: the bonus card is gone, and nothing is guessed in its place.
  await press(page, NO_NEST)
  await lists(page, 0, 0, 0)
  await showList(page)
  await expect(tiles(page)).toHaveCount(0)
  await address(page, '?find=anatomist&nest=none')

  // Without the word and the filter, every card again.
  await takeBack(page, NO_NEST)
  await lists(page, 0, 0, 1)
  await searchBox(page).fill('')
  await lists(page, BIRDS.length, HUMMINGBIRDS.length, BONUSES.length)

  // The way a beak points is on a hummingbird's card: for it alone a hummingbird is read as any bird.
  await press(page, LEFT)
  await lists(page, left, leftHummingbirds, 0)
  await expect(tile(page, 'bonus cards')).toHaveAttribute('aria-pressed', 'true')
  await address(page, '?beak=left')
})
