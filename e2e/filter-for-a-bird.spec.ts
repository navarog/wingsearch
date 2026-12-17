import { readFileSync } from 'node:fs'
import { Page } from '@playwright/test'
import { test, expect, tiles, openFilters, showList, countTile, searchBox } from './fixtures'
import { chipsSay, rangeField, rangeSays, setChip, tile } from './filter-controls'

// A filter for a bird (src/app/store/bird-filter.ts), as a visitor meets it. A control that reads
// what only a bird card prints, set away from its start, lists birds: no bonus card, which prints
// nothing of the kind, and no hummingbird card, whose card shows none of it but the way its beak
// points. The switches of the kinds of card stay on, their tiles count what the list holds, and the
// cards are back as soon as the filter is taken back. A typed word is no such filter.
//
// The tiles and the lines of the filters say the same as the list. The number on a habitat's tile
// is the number of bird cards the list holds with that habitat, and no hummingbird card is in it:
// so the number on a tile that is not set is the number of cards a press on the tile lists. And the
// line under the fields of a typed range names no hummingbird card: for a wingspan under every
// bird's it says that no card holds such a number, also where the range holds the 0 of the
// hummingbird cards' data.
//
// The numbers are reckoned from the card data the build ships. Where the filters stand in the
// list's place (a window narrower than 1080px) they are opened for a press and closed for a look
// at the list, as a visitor does it.

const SITE = process.env.E2E_SITE || 'dist/wingsearch'
interface Card {
  'Nest type': string, 'Beak direction': string, Wingspan: number | string
  Forest: string | null, Grassland: string | null, Wetland: string | null
}
const cards = (file: string): Card[] => JSON.parse(readFileSync(`${SITE}/assets/data/${file}.json`, 'utf8'))
const [BIRDS, HUMMINGBIRDS, BONUSES] = [cards('master'), cards('hummingbirds'), cards('bonus')]

const KINDS = ['birds', 'hummingbirds', 'bonus cards']
// A habitat's tile by its name, the word under its picture, which is also what its chip says, and the address's word for it.
const HABITATS = [
  { name: 'forest birds', word: 'Forest', at: 'forest' },
  { name: 'grassland birds', word: 'Grassland', at: 'grassland' },
  { name: 'wetland birds', word: 'Wetland', at: 'wetland' },
] as const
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

/** The number on a habitat's tile. textContent, as for the kinds: the tile is not drawn while the filters are closed. */
const habitatReads = async (page: Page, word: string) => Number((await countTile(page, word).locator('.tile-n').textContent()).trim())

/** The list as it is drawn holds cards, and bird cards alone. */
async function drawsBirdsAlone(page: Page) {
  await showList(page)
  await expect(tiles(page).first()).toBeVisible()
  await expect(tiles(page).locator('app-hummingbird-card, app-bonus-card')).toHaveCount(0)
  await expect.poll(async () => await tiles(page).count() - await tiles(page).locator('app-bird-card').count()).toBe(0)
}

test('the number on a habitat\'s tile is the number of cards a press on the tile lists', async ({ page }) => {
  // The hummingbird cards' data says all three habitats, and their card shows none: counted, they would be in every number.
  for (const { word } of HABITATS)
    expect(HUMMINGBIRDS.length > 0 && HUMMINGBIRDS.every(card => !!card[word]), `the hummingbird cards' data says ${word}`).toBe(true)

  await page.goto('./')
  await expect(tiles(page).first()).toBeVisible()
  await lists(page, BIRDS.length, HUMMINGBIRDS.length, BONUSES.length)

  // From the list as it opens, each habitat in its turn.
  for (const { name, word, at } of HABITATS) {
    const living = BIRDS.filter(bird => !!bird[word]).length
    expect(living, `the birds of the card data that live there: ${word}`).toBeGreaterThan(0)

    // The tile is not set, and reads the birds that live there, while the list holds every hummingbird card.
    await openFilters(page)
    await expect(tile(page, name)).toHaveAttribute('aria-label', `${living} ${name}`)
    await expect(tile(page, name).locator('.tile-n')).toHaveText(String(living))

    // A press lists that many cards, all of them birds, and the tile still reads the number.
    await press(page, name)
    await lists(page, living, 0, 0)
    await expect(tile(page, name)).toHaveAttribute('aria-label', `${living} ${name}, on`)
    await expect(tile(page, name).locator('.tile-n')).toHaveText(String(living))
    await drawsBirdsAlone(page)
    await address(page, `?habitat=${at}`)

    // The filter taken back, by its chip: every card again.
    await takeBack(page, word)
    await lists(page, BIRDS.length, HUMMINGBIRDS.length, BONUSES.length)
    await address(page, '')
  }

  // Under a beak, the one filter for a bird that keeps hummingbird cards in the list: each tile reads
  // the birds of its habitat whose beak points that way, and none of the hummingbird cards listed.
  const leftHummingbirds = HUMMINGBIRDS.filter(pointsLeft).length
  expect(leftHummingbirds, 'hummingbird cards whose beak points left').toBeGreaterThan(0)
  await press(page, LEFT)
  await lists(page, BIRDS.filter(pointsLeft).length, leftHummingbirds, 0)
  const livingLeft = HABITATS.map(({ word }) => BIRDS.filter(bird => pointsLeft(bird) && !!bird[word]).length)
  expect(livingLeft.every(some => some > 0), 'the card data has such a bird in each habitat').toBe(true)
  await expect.poll(() => Promise.all(HABITATS.map(({ word }) => habitatReads(page, word)))).toEqual(livingLeft)

  const [{ name, word }] = HABITATS
  await press(page, name)
  await lists(page, livingLeft[0], 0, 0)
  await expect(tile(page, name).locator('.tile-n')).toHaveText(String(livingLeft[0]))
  await drawsBirdsAlone(page)
  await expect(page).toHaveURL(url => url.searchParams.get('beak') === 'left' && url.searchParams.get('habitat') === 'forest'
    && Array.from(url.searchParams.keys()).length === 2)
  await takeBack(page, word)
  await lists(page, BIRDS.filter(pointsLeft).length, leftHummingbirds, 0)
})

test('the line under a wingspan typed below every bird\'s says that no card holds it, and names no hummingbird card', async ({ page }) => {
  const wingspans = BIRDS.map(bird => bird.Wingspan).filter(value => typeof value === 'number') as number[]
  const [lowest, highest] = [Math.min(...wingspans), Math.max(...wingspans)]
  const flightless = BIRDS.filter(bird => bird.Wingspan === '*').length
  // The hummingbird cards' data holds 0 cm, which lies under every bird's wingspan.
  expect(HUMMINGBIRDS.every(card => card.Wingspan === 0), 'the hummingbird cards\' data holds 0 cm').toBe(true)
  expect(lowest, 'the smallest wingspan of a bird').toBeGreaterThan(1)

  await page.goto('./')
  await expect(tiles(page).first()).toBeVisible()
  await lists(page, BIRDS.length, HUMMINGBIRDS.length, BONUSES.length)

  // Up to a centimetre under the smallest bird: the range holds 0, and no bird's wingspan.
  await openFilters(page)
  await expect(rangeSays(page, 'wingspan')).toHaveText('')
  await rangeField(page, 'wingspan', 'to').fill(String(lowest - 1))
  await expect(rangeSays(page, 'wingspan'))
    .toHaveText(`No card holds such a number: the site’s birds have ${lowest} to ${highest} cm, or *.`)
  // The list holds the birds printed "*", which pass every typed range, and no hummingbird card: its tile reads 0.
  await lists(page, flightless, 0, 0)
  await address(page, `?wingspan=0-${lowest - 1}`)

  // From 0 to 0, the very number of the hummingbird cards' data: the same line, and still none of them.
  // The line and the counts are what they were, so the wait is for the address, which the typing changes,
  // and for the page's pass after it (two frames, which that pass comes before).
  await rangeField(page, 'wingspan', 'from').fill('0')
  await rangeField(page, 'wingspan', 'to').fill('0')
  await address(page, '?wingspan=0')
  await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  await expect(rangeSays(page, 'wingspan'))
    .toHaveText(`No card holds such a number: the site’s birds have ${lowest} to ${highest} cm, or *.`)
  await lists(page, flightless, 0, 0)
})
