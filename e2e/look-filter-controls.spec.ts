import { readFileSync } from 'node:fs'
import { Page } from '@playwright/test'
import { member } from './count-names'
import { counted, leave } from './count-stand-in'
import { test, expect, tiles, openFilters, closeFilters, showList, filtersButton, countTile, pressesMissed } from './fixtures'
import {
  GROUPS, chipsSay, group, groupSays, pill, rangeField, rangeSays, setChip, setChips, setNumber, star, step, tile, tileState,
} from './filter-controls'
import { FILTERS_BESIDE } from '../src/app/search/filters-beside'
import { PaintedText, contrast, paintedTexts } from './contrast'

// The controls of the filters: tiles with the site's pictures and words, a button for each number
// of the eggs and of the food cost, a lowest and a highest number that is typed for the points and
// the wingspan, with "*" for the flightless birds, a chip for each filter that is set and their
// number on the buttons that show the filters. These tests press them as a visitor does, on a
// first visit, and hold the list to the card data the build ships, by a reckoning of their own.
//
// The filters stand beside the list in a window from 1080px wide (src/app/search/filters-beside.ts)
// and in the list's place in a narrower one, where the list and the chips of what is set are not
// drawn while the filters are open.

const SITE = process.env.E2E_SITE || 'dist/wingsearch'
interface Card {
  'Common name': string, Set: string, Color: string | null, 'Nest type': string, 'Beak direction': string, Wingspan: number | string,
  'Egg limit': number, 'Victory points': number, 'Total food cost': number,
  Forest: string | null, Grassland: string | null, Wetland: string | null, Fish: number | null, Seed: number | null
}
const BIRDS: Card[] = JSON.parse(readFileSync(`${SITE}/assets/data/master.json`, 'utf8'))
const HUMMINGBIRDS: Card[] = JSON.parse(readFileSync(`${SITE}/assets/data/hummingbirds.json`, 'utf8'))
const BONUSES: unknown[] = JSON.parse(readFileSync(`${SITE}/assets/data/bonus.json`, 'utf8'))

/** The birds whose wingspan a card prints as a star: the flightless ones. */
const starred = (card: Card) => card.Wingspan === '*'
const wingspanIn = (low: number, high: number) => (card: Card) => !starred(card) && Number(card.Wingspan) >= low && Number(card.Wingspan) <= high
const eggsOf = (...numbers: number[]) => (card: Card) => numbers.includes(card['Egg limit'])
const pointsIn = (low: number, high: number) => (card: Card) => card['Victory points'] >= low && card['Victory points'] <= high
const costOf = (...numbers: number[]) => (card: Card) => numbers.includes(card['Total food cost'])
// A beak that points both ways counts for either side, and the grebe's doubled mark for the left.
const beakLeft = (card: Card) => ['L', 'LL', 'LR'].includes(card['Beak direction'])
const beakRight = (card: Card) => ['R', 'LR'].includes(card['Beak direction'])
const beakNeither = (card: Card) => card['Beak direction'] === 'N'
// A card without a colour is drawn and filtered as a white one.
const colorOf = (card: Card) => (card.Color || 'white').toLowerCase()
const either = (...rules: ((card: Card) => boolean)[]) => (card: Card) => rules.some(rule => rule(card))
const all = (...rules: ((card: Card) => boolean)[]) => (card: Card) => rules.every(rule => rule(card))

/** How many birds and hummingbirds the list holds, by the numbers on their tiles: the size of the whole result. */
// textContent, not innerText: the tiles stand in the filters, which are not drawn while they are closed.
const shown = async (page: Page) => ({
  birds: Number((await countTile(page, 'birds').locator('.tile-n').textContent()).trim()),
  hummingbirds: Number((await countTile(page, 'hummingbirds').locator('.tile-n').textContent()).trim()),
})
/**
 * How many birds and hummingbirds the card data has that fit. A hummingbird card shows the way its
 * beak points and nothing else that a filter for a bird reads, so such a filter lists none of
 * them (src/app/store/bird-filter.ts). They are in the list only where the rule is none of those
 * filters (`hummingbirds`): every card, the cards of some sets, or the birds whose beak points one way.
 */
const fitting = (rule: (card: Card) => boolean, hummingbirds: boolean) =>
  ({ birds: BIRDS.filter(rule).length, hummingbirds: hummingbirds ? HUMMINGBIRDS.filter(rule).length : 0 })
const everything = () => true
/** The list holds the cards of the data that fit: waited for, because a press is drawn in the page's next pass. */
const lists = (page: Page, rule: (card: Card) => boolean, what: string, hummingbirds = rule === everything) =>
  expect.poll(() => shown(page), `the list holds ${what}`).toEqual(fitting(rule, hummingbirds))
/** What `lists` is told of a rule that reads the sets or a beak: the hummingbirds that fit are in the list. */
const WITH_HUMMINGBIRDS = true

const search = (page: Page) => decodeURIComponent(new URL(page.url()).search)
const addressIs = (page: Page, expected: string) => expect.poll(() => search(page), 'the address').toBe(expected)

/** Whether the filters stand beside the list in this window, or in its place. */
const beside = (page: Page) => page.viewportSize().width >= FILTERS_BESIDE

/** The list with the filters open, on a first visit. `holds` says a list that an address opens without a card. */
async function start(page: Page, address = './', holds: 'cards' | 'no card' = 'cards') {
  await page.goto(address)
  if (holds === 'cards') await expect(tiles(page).first()).toBeVisible()
  else await expect(page.locator('app-search h1')).toHaveText('0 cards')
  await openFilters(page)
}

/**
 * The chips of what is set stand in the row with the count, after Reset, and are not drawn while
 * the open filters stand in the list's place: there the list is shown first, as a visitor shows it
 * to see what was found.
 */
async function chips(page: Page) {
  await showList(page)
  return chipsSay(page)
}

test.describe('the groups of the filters', () => {
  test('are sections, each named by its heading, in the order of the screen, and after them stand the rulings switch and the "Bird display" list', async ({ page }) => {
    await start(page)
    const sections = page.locator('app-search aside.filters .filters-form > section.fgroup')
    expect(await sections.evaluateAll(all => all.map(section => section.getAttribute('aria-labelledby')))).toEqual(GROUPS.map(id => `fg-${id}`))
    const headings = await sections.evaluateAll(all => all.map(section => document.getElementById(section.getAttribute('aria-labelledby')).textContent.trim().toLowerCase()))
    expect(headings).toEqual(['card kind', 'habitat', 'food in the cost', 'nest', 'power colour', 'eggs', 'points', 'wingspan', 'food cost',
      'beak direction', 'fits a bonus card', 'language', 'expansions', 'promo packs'])
    // A screen reader is told each as a region by that name.
    for (const name of ['Card kind', 'Food in the cost', 'Power colour', 'Wingspan', 'Promo packs'])
      await expect(page.getByRole('region', { name, exact: true })).toBeVisible()
    // With nothing set every group says so at its head, but the language's, which is no filter.
    for (const id of GROUPS.filter(id => id !== 'language')) await expect(groupSays(page, id)).toHaveText('any')

    // What has no group keeps its kind and stands after the promo packs: a switch and a list.
    const after = page.locator('app-search aside.filters .filters-form > section.fgroup.packs ~ *')
    await expect(after).toHaveCount(1)
    await expect(after.getByRole('switch', { name: /^\d+ Official rulings$/ })).toBeVisible()
    await expect(after.getByRole('combobox', { name: 'Bird display' })).toBeVisible()
    // No slider, no list of expansions and no row of picture buttons is left in the form.
    await expect(page.locator('app-search ngx-slider, app-search [role="slider"], app-search .expansion-wrapper, app-search app-stats')).toHaveCount(0)
  })
})

test.describe('a tile of the filters', () => {
  test('says what it is set to three ways at once: as pressed, in its name, and in a word on its picture, which stays the same picture', async ({ page }) => {
    await start(page)
    const fish = tile(page, 'fish')
    const picture = () => fish.locator('.tile-pic img').getAttribute('src')
    const drawnAs = await picture()
    expect(drawnAs).toMatch(/icons\/png\/fish\.webp$/)

    // Not a filter: not pressed, its name alone, and no word on the picture.
    await expect(fish).toHaveAttribute('aria-pressed', 'false')
    await expect(fish).toHaveAttribute('aria-label', 'fish')
    await expect(fish.locator('.tile-badge')).toHaveCount(0)
    await expect(fish.locator('.tile-name')).toHaveText('fish')

    // On: pressed, ", on" in the name, and the word "on" drawn on the picture's corner.
    await fish.click()
    await expect(fish).toHaveAttribute('aria-pressed', 'true')
    await expect(fish).toHaveAttribute('aria-label', 'fish, on')
    await expect(fish.locator('.tile-badge')).toBeVisible()
    await expect(fish.locator('.tile-badge')).toHaveText('on')
    expect(await tileState(fish)).toBe(1)
    expect(await picture()).toBe(drawnAs)
    await lists(page, card => !!card.Fish, 'the birds that eat fish')

    // Left out: still pressed, "excluded" in the name, and the word "not" on the picture.
    await fish.click()
    await expect(fish).toHaveAttribute('aria-pressed', 'true')
    await expect(fish).toHaveAttribute('aria-label', 'fish excluded')
    await expect(fish.locator('.tile-badge')).toBeVisible()
    await expect(fish.locator('.tile-badge')).toHaveText('not')
    expect(await tileState(fish)).toBe(2)
    expect(await picture()).toBe(drawnAs)
    await lists(page, card => !card.Fish, 'the birds that do not eat fish')

    // And from there to no filter again.
    await fish.click()
    await expect(fish).toHaveAttribute('aria-label', 'fish')
    await expect(fish.locator('.tile-badge')).toHaveCount(0)
    await lists(page, everything, 'every card again')
  })

  test('has the word on its picture as letters that stand out from their ground: a state is never a colour alone', async ({ page }) => {
    await start(page)
    for (const name of ['fish', 'bowl nest', 'brown power', 'beak pointing left']) await tile(page, name).click()
    await tile(page, 'seed').click()
    await tile(page, 'seed').click()
    await expect(tile(page, 'seed')).toHaveAttribute('aria-label', 'seed excluded')
    // Every tile that is pressed says so in a word that is drawn, and no tile that is not pressed has one.
    const marks = await page.locator('app-search .filters-form button.tile').evaluateAll(all => all.map(tile => {
      const badge = tile.querySelector<HTMLElement>('.tile-badge')
      const box = badge?.getBoundingClientRect()
      const style = badge && getComputedStyle(badge)
      return {
        name: tile.getAttribute('aria-label'), pressed: tile.getAttribute('aria-pressed') === 'true',
        word: badge ? badge.textContent.trim() : '',
        drawn: !!badge && box.width > 8 && box.height > 8 && style.visibility === 'visible' && style.display !== 'none' && Number(style.opacity) === 1
          && parseFloat(style.fontSize) >= 10 && style.color !== style.backgroundColor,
      }
    }))
    expect(marks.length).toBeGreaterThan(30)
    for (const mark of marks) {
      if (mark.pressed) {
        expect(mark.drawn, `${mark.name}: the word on a pressed tile is drawn`).toBe(true)
        expect(mark.word, `${mark.name}: what the word says`).toBe(/ excluded$/.test(mark.name) ? 'not' : 'on')
        expect(mark.name, `${mark.name}: the name says the state`).toMatch(/(, on| excluded)$/)
      } else {
        expect(mark.word, `${mark.name}: a tile that is not pressed has no word on its picture`).toBe('')
        expect(mark.name).not.toMatch(/(, on| excluded)$/)
      }
    }
    // The six that were pressed, and the switches that are on from the start: kinds, expansions and promo packs.
    expect(marks.filter(mark => mark.pressed).length).toBe(5 + 3 + 5 + 6)
  })

  test('of a nest, a power colour, a kind of card, an expansion and a promo pack has two states: only a food and a habitat can be left out', async ({ page }) => {
    await start(page)
    // A nest and a colour: the first press keeps what was pressed, and the next press on it shows everything again.
    for (const name of ['bowl nest', 'brown power']) {
      await tile(page, name).click()
      await expect(tile(page, name)).toHaveAttribute('aria-label', `${name}, on`)
      await tile(page, name).click()
      await expect(tile(page, name)).toHaveAttribute('aria-label', name)
    }
    // A switch is on from the start, and a press switches it off and on.
    for (const name of ['hummingbirds', 'Oceania expansion', 'British Birds promo pack']) {
      await expect(tile(page, name)).toHaveAttribute('aria-pressed', 'true')
      await tile(page, name).click()
      await expect(tile(page, name)).toHaveAttribute('aria-pressed', 'false')
      await tile(page, name).click()
      await expect(tile(page, name)).toHaveAttribute('aria-pressed', 'true')
    }
    await expect(page.locator('app-search .filters-form button.tile[data-state="2"]')).toHaveCount(0)
    // A habitat is the other filter of three states.
    const wetland = tile(page, 'wetland birds')
    await wetland.click()
    await expect(wetland).toHaveAttribute('data-state', '1')
    await wetland.click()
    await expect(wetland).toHaveAttribute('aria-label', 'wetland birds excluded')
    await lists(page, card => !card.Wetland, 'the birds that do not live in the wetland')
  })

  test('of a kind of card and of a habitat carries the number of such cards in the list, and its name begins with it', async ({ page }) => {
    await start(page)
    await expect(tile(page, 'birds')).toHaveAttribute('aria-label', `${BIRDS.length} birds, on`)
    await expect(tile(page, 'hummingbirds')).toHaveAttribute('aria-label', `${HUMMINGBIRDS.length} hummingbirds, on`)
    await expect(tile(page, 'bonus cards')).toHaveAttribute('aria-label', `${BONUSES.length} bonus cards, on`)
    // A habitat's tile counts the birds that live there, and none of the hummingbird cards, whose data says every habitat.
    const forest = BIRDS.filter(card => card.Forest).length
    expect(HUMMINGBIRDS.filter(card => card.Forest).length, 'hummingbird cards whose data says the forest').toBeGreaterThan(0)
    await expect(tile(page, 'forest birds')).toHaveAttribute('aria-label', `${forest} forest birds`)
    await expect(tile(page, 'forest birds').locator('.tile-n')).toHaveText(String(forest))

    // A kind that is switched off is out of the list, and its tile says how many the list holds: none.
    await tile(page, 'hummingbirds').click()
    await expect(tile(page, 'hummingbirds')).toHaveAttribute('aria-label', '0 hummingbirds')
    await expect(page.locator('app-search .found h1.count')).toHaveText(`${BIRDS.length + BONUSES.length} cards`)
    await tile(page, 'hummingbirds').click()
    await expect(tile(page, 'hummingbirds')).toHaveAttribute('aria-label', `${HUMMINGBIRDS.length} hummingbirds, on`)
  })

  test('of an expansion is a switch: the list loses its cards, and a chip stands for each set that is still on', async ({ page }) => {
    await start(page)
    await tile(page, 'Oceania expansion').click()
    await lists(page, card => card.Set !== 'oceania', 'every card but Oceania\'s', WITH_HUMMINGBIRDS)
    // The sets a visitor switches are the visitor's own: the plain address is theirs, and says nothing of them.
    await addressIs(page, '')
    await expect(groupSays(page, 'expansions')).toHaveText('Base game, European expansion, Asia, Americas expansion')
    await expect.poll(() => chips(page)).toEqual(['Base game', 'European expansion', 'Asia', 'Americas expansion'])
  })
})

test.describe('the way a beak points', () => {
  const BEAKS = ['beak pointing left', 'beak pointing right', 'Beak direction: Neither']
  const on = async (page: Page) => {
    const pressed: string[] = []
    for (const name of BEAKS) if (await tile(page, name).getAttribute('aria-pressed') === 'true') pressed.push(name)
    return pressed
  }

  test('is left, right or neither, and never two: the third tile is the birds whose beak points neither way, as the address always said them', async ({ page }) => {
    await start(page)
    await expect.poll(() => on(page)).toEqual([])
    // The third tile has no picture: words stand in the picture's place.
    await expect(tile(page, 'Beak direction: Neither').locator('.tile-pic img')).toHaveCount(0)
    await expect(tile(page, 'Beak direction: Neither').locator('.tile-pic .tile-none')).toHaveText('no side')
    await expect(tile(page, 'Beak direction: Neither').locator('.tile-name')).toHaveText('Neither')

    await tile(page, 'beak pointing left').click()
    await addressIs(page, '?beak=left')
    await lists(page, beakLeft, 'the birds whose beak points left', WITH_HUMMINGBIRDS)
    await expect.poll(() => on(page)).toEqual(['beak pointing left'])

    // Another side takes the first one's place: left and right are never pressed together.
    await tile(page, 'beak pointing right').click()
    await addressIs(page, '?beak=right')
    await lists(page, beakRight, 'the birds whose beak points right', WITH_HUMMINGBIRDS)
    await expect.poll(() => on(page)).toEqual(['beak pointing right'])

    // Neither way: both switches of the address off, which is what two presses on one beak used to reach.
    await tile(page, 'Beak direction: Neither').click()
    await addressIs(page, '?beak=')
    await lists(page, beakNeither, 'the birds whose beak points neither way', WITH_HUMMINGBIRDS)
    await expect.poll(() => on(page)).toEqual(['Beak direction: Neither'])
    await expect(tile(page, 'Beak direction: Neither')).toHaveAttribute('aria-label', 'Beak direction: Neither, on')

    // A press on the tile that is on takes the filter off: both ways again, and nothing in the address.
    await tile(page, 'Beak direction: Neither').click()
    await addressIs(page, '')
    await lists(page, everything, 'every card again')
    await expect.poll(() => on(page)).toEqual([])
  })

  test('has one chip, exactly while a tile is on, and a press on the chip does what a press on that tile does', async ({ page }) => {
    await start(page)
    await expect.poll(() => chips(page)).toEqual([])
    await openFilters(page)
    for (const [name, chip, address] of [['beak pointing left', 'beak facing left', '?beak=left'], ['beak pointing right', 'beak facing right', '?beak=right'],
      ['Beak direction: Neither', 'Beak direction: Neither', '?beak=']]) {
      await tile(page, name).click()
      await addressIs(page, address)
      // The address is written inside the click, and the chip is drawn in the page's next pass.
      await expect.poll(() => chips(page), `the chips with "${name}" on`).toEqual([chip])
      await expect.poll(() => setNumber(page)).toBe(1)
      await setChip(page, chip).click()
      await addressIs(page, '')
      await expect(setChips(page)).toHaveCount(0)
      await expect.poll(() => setNumber(page)).toBe(0)
      await openFilters(page)
      await expect.poll(() => on(page), `after the chip of "${name}" was pressed`).toEqual([])
    }
  })

  test('is read from the address: an address of before that asks for one way, or for neither, opens with that tile on', async ({ page }) => {
    for (const [address, name, rule] of [['./?beak=left', 'beak pointing left', beakLeft], ['./?beak=right', 'beak pointing right', beakRight],
      ['./?beak=', 'Beak direction: Neither', beakNeither]] as [string, string, (card: Card) => boolean][]) {
      await start(page, address)
      await lists(page, rule, `the birds of ${address}`, WITH_HUMMINGBIRDS)
      expect(await on(page), address).toEqual([name])
    }
  })
})

test.describe('the steps of the eggs and of the food cost', () => {
  const pressed = async (page: Page, of: 'eggs' | 'cost') =>
    group(page, of).locator('button.step').evaluateAll(all => all.flatMap((each, n) => each.getAttribute('aria-pressed') === 'true' ? [n] : []))

  test('are a button for each number, each pressed by itself: the list holds the birds of the numbers that are on', async ({ page }) => {
    await start(page)
    await expect(group(page, 'eggs').locator('button.step')).toHaveCount(7)
    await expect(group(page, 'cost').locator('button.step')).toHaveCount(4)
    await expect.poll(() => pressed(page, 'eggs')).toEqual([])
    await expect(step(page, 'eggs', 1)).toHaveAttribute('aria-label', '1 egg')
    await expect(step(page, 'eggs', 4)).toHaveAttribute('aria-label', '4 eggs')
    await expect(step(page, 'cost', 3)).toHaveAttribute('aria-label', 'food cost 3')

    // The first press keeps that number alone.
    await step(page, 'eggs', 2).click()
    await addressIs(page, '?eggs=2')
    await lists(page, eggsOf(2), 'the birds that hold 2 eggs')
    await expect.poll(() => pressed(page, 'eggs')).toEqual([2])
    await expect(step(page, 'eggs', 2)).toHaveAttribute('aria-label', '2 eggs, on')

    // A number that does not stand beside it is added by itself: 2 and 4, and no bird of 3.
    await step(page, 'eggs', 4).click()
    await addressIs(page, '?eggs=2,4')
    await lists(page, eggsOf(2, 4), 'the birds that hold 2 or 4 eggs')
    await expect(groupSays(page, 'eggs')).toHaveText('2, 4 eggs')

    // A whole run is written as the range the address always had.
    await step(page, 'eggs', 3).click()
    await addressIs(page, '?eggs=2-4')
    await lists(page, eggsOf(2, 3, 4), 'the birds that hold 2 to 4 eggs')
    await expect(groupSays(page, 'eggs')).toHaveText('2 to 4 eggs')

    // The food cost by its own steps, beside the eggs.
    await step(page, 'cost', 0).click()
    await step(page, 'cost', 3).click()
    await addressIs(page, '?eggs=2-4&cost=0,3')
    await lists(page, all(eggsOf(2, 3, 4), costOf(0, 3)), 'the birds of 2 to 4 eggs that cost nothing or three')

    // A press on a step that is on takes it away, and with the last one away every number is in the list again.
    for (const n of [0, 3]) await step(page, 'cost', n).click()
    for (const n of [2, 3, 4]) await step(page, 'eggs', n).click()
    await addressIs(page, '')
    await lists(page, everything, 'every card again')
    await expect.poll(() => pressed(page, 'eggs')).toEqual([])
    await expect.poll(() => chips(page)).toEqual([])
  })

  test('open with the numbers of a range on for an address of before, and hold the list that range held', async ({ page }) => {
    await start(page, './?eggs=2-4&cost=1-2')
    await lists(page, all(eggsOf(2, 3, 4), costOf(1, 2)), 'the birds of 2 to 4 eggs that cost one or two')
    await expect.poll(() => pressed(page, 'eggs')).toEqual([2, 3, 4])
    await expect.poll(() => pressed(page, 'cost')).toEqual([1, 2])
    await expect.poll(() => chips(page)).toEqual(['2 to 4 eggs', 'cost 1 to 2'])
  })
})

test.describe('a typed range', () => {
  test('of wingspan takes two numbers, keeps the flightless birds in the list, and says them the other way at a press on "* flightless"', async ({ page }) => {
    await start(page)
    const flightless = BIRDS.filter(starred).length
    expect(flightless, 'the card data has birds whose wingspan is printed as a star').toBeGreaterThan(5)
    await expect(star(page)).toHaveAttribute('aria-pressed', 'false')

    // A range: the birds inside it, and the flightless birds with them, as under the slider before.
    await rangeField(page, 'wingspan', 'from').fill('41')
    await rangeField(page, 'wingspan', 'to').fill('50')
    await addressIs(page, '?wingspan=41-50')
    await lists(page, either(wingspanIn(41, 50), starred), 'the birds of 41 to 50 cm and the flightless birds')
    await expect(star(page)).toHaveAttribute('aria-pressed', 'true')
    await expect(pill(page, 'wingspan', '41–50')).toHaveAttribute('aria-pressed', 'true')
    await expect(groupSays(page, 'wingspan')).toHaveText('41 to 50 cm, and *')

    // "*" pressed against that: the range without them.
    await star(page).click()
    await addressIs(page, '?wingspan=41-50,-flightless')
    await lists(page, wingspanIn(41, 50), 'the birds of 41 to 50 cm alone')
    await expect(star(page)).toHaveAttribute('aria-pressed', 'false')
    await expect.poll(() => chips(page)).toEqual(['wingspan 41 to 50 cm, without *'])

    // The cross empties the fields and says nothing more of the flightless birds.
    await openFilters(page)
    await group(page, 'wingspan').getByRole('button', { name: 'Clear', exact: true }).click()
    await addressIs(page, '')
    await lists(page, everything, 'every card again')
    await expect(rangeField(page, 'wingspan', 'from')).toHaveValue('')

    // "*" alone: only the flightless birds, which is one chip.
    await star(page).click()
    await addressIs(page, '?wingspan=flightless')
    await lists(page, starred, 'the flightless birds alone')
    await expect(star(page)).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(() => chips(page)).toEqual(['wingspan * only'])
    await expect.poll(() => setNumber(page)).toBe(1)
  })

  // The form that looks as it does when it opens is that form. Pressed on and off with nothing
  // typed, the button for the flightless birds leaves no chip, "any" at the group's head and
  // nothing in the address, and it keeps nothing either: a range typed then lists those birds, as
  // the note under the fields says and as a page that was just opened does.
  for (const reset of [false, true]) {
    test(`of wingspan keeps the flightless birds when it is typed after "* flightless" was pressed on and off with nothing typed${reset ? ', and after Reset' : ''}`, async ({ page }) => {
      await start(page)
      await star(page).click()
      await addressIs(page, '?wingspan=flightless')
      await star(page).click()
      await addressIs(page, '')
      await lists(page, everything, 'every card again')
      await expect(star(page)).toHaveAttribute('aria-pressed', 'false')
      await expect(groupSays(page, 'wingspan')).toHaveText('any')
      await expect(group(page, 'wingspan').getByRole('button', { name: 'Clear', exact: true })).toHaveCount(0)
      await expect.poll(() => setNumber(page), 'the number on the button that shows the filters').toBe(0)

      if (reset) {
        // Something that Reset takes off, so that the press can be waited for.
        await tile(page, 'fish').click()
        await expect(tile(page, 'fish')).toHaveAttribute('aria-pressed', 'true')
        await page.locator('app-search aside.filters .dock').getByRole('button', { name: 'Reset all filters', exact: true }).click()
        await expect(tile(page, 'fish')).toHaveAttribute('aria-pressed', 'false')
        await addressIs(page, '')
      }

      await rangeField(page, 'wingspan', 'from').fill('41')
      await rangeField(page, 'wingspan', 'to').fill('50')
      await addressIs(page, '?wingspan=41-50')
      await lists(page, either(wingspanIn(41, 50), starred), 'the birds of 41 to 50 cm and the flightless birds')
      await expect(star(page)).toHaveAttribute('aria-pressed', 'true')
      await expect(groupSays(page, 'wingspan')).toHaveText('41 to 50 cm, and *')
    })
  }

  test('reads the digits of a full-width keyboard as the plain ones, and Reset empties a field that holds no number', async ({ page }) => {
    await start(page)
    const says = (key: 'points' | 'wingspan') => group(page, key).locator('.rng-say')

    // A Japanese keyboard types digits as wide as a kana: they are the numbers they say.
    await rangeField(page, 'wingspan', 'from').fill('４１')
    await rangeField(page, 'wingspan', 'to').fill('５０')
    await addressIs(page, '?wingspan=41-50')
    await lists(page, either(wingspanIn(41, 50), starred), 'the birds of 41 to 50 cm and the flightless birds')
    await expect(pill(page, 'wingspan', '41–50')).toHaveAttribute('aria-pressed', 'true')
    await expect(says('wingspan')).toHaveText('')
    // The field keeps what was typed, letter for letter.
    await expect(rangeField(page, 'wingspan', 'from')).toHaveValue('４１')

    // A text that is no number is no filter: the address says nothing of it, and Reset takes it away all the same.
    await rangeField(page, 'points', 'from').fill('abc')
    await expect(says('points')).toHaveText('“abc” is no number: that end is left open.')
    await addressIs(page, '?wingspan=41-50')
    await page.locator('app-search aside.filters .dock').getByRole('button', { name: 'Reset all filters', exact: true }).click()
    await addressIs(page, '')
    await lists(page, everything, 'every card again')
    for (const [key, end] of [['points', 'from'], ['points', 'to'], ['wingspan', 'from'], ['wingspan', 'to']] as const)
      await expect(rangeField(page, key, end)).toHaveValue('')
    await expect(says('points')).toHaveText('')
    await expect(group(page, 'points').getByRole('button', { name: 'Clear', exact: true })).toHaveCount(0)
  })

  test('of points is filled by a pill and emptied by a second press on it, and one end may stay open', async ({ page }) => {
    await start(page)
    await pill(page, 'points', '3–4').click()
    await addressIs(page, '?points=3-4')
    await expect(rangeField(page, 'points', 'from')).toHaveValue('3')
    await expect(rangeField(page, 'points', 'to')).toHaveValue('4')
    await expect(pill(page, 'points', '3–4')).toHaveAttribute('aria-pressed', 'true')
    await lists(page, pointsIn(3, 4), 'the birds worth 3 or 4 points')
    await pill(page, 'points', '3–4').click()
    await addressIs(page, '')
    await expect(rangeField(page, 'points', 'from')).toHaveValue('')
    await expect(pill(page, 'points', '3–4')).toHaveAttribute('aria-pressed', 'false')

    // One number: the other end is open.
    await rangeField(page, 'points', 'from').fill('7')
    await addressIs(page, '?points=7-9')
    await lists(page, pointsIn(7, 99), 'the birds worth 7 points or more')
    // A pill is on while both fields hold its two numbers: one field alone is no pill's range.
    await expect(pill(page, 'points', '7–9')).toHaveAttribute('aria-pressed', 'false')
    await rangeField(page, 'points', 'to').fill('9')
    await expect(pill(page, 'points', '7–9')).toHaveAttribute('aria-pressed', 'true')
  })

  test('says what is wrong with what was typed, in a line a screen reader is told, and breaks nothing', async ({ page }) => {
    await start(page)
    const line = rangeSays(page, 'points')
    await expect(line).toHaveAttribute('role', 'status')
    await expect(line).toHaveText('')

    // What is no number leaves that end open.
    await rangeField(page, 'points', 'from').fill('abc')
    await expect(line).toHaveText('“abc” is no number: that end is left open.')
    await expect(rangeField(page, 'points', 'from')).toHaveAttribute('aria-invalid', 'true')
    await lists(page, everything, 'every card: nothing was asked for')
    await addressIs(page, '')

    // The first number above the second fits no bird, and one press puts the two right.
    await rangeField(page, 'points', 'from').fill('6')
    await rangeField(page, 'points', 'to').fill('2')
    await expect(line).toContainText('From 6 is above To 2: no bird fits.')
    await lists(page, () => false, 'no bird')
    await line.getByRole('button', { name: 'Swap them', exact: true }).click()
    await expect(rangeField(page, 'points', 'from')).toHaveValue('2')
    await expect(rangeField(page, 'points', 'to')).toHaveValue('6')
    await lists(page, pointsIn(2, 6), 'the birds worth 2 to 6 points')

    // A number no card holds is taken as it is, and the line says what the cards do hold.
    await rangeField(page, 'points', 'from').fill('40')
    await rangeField(page, 'points', 'to').fill('50')
    await expect(line).toContainText('the site’s birds have 0 to 9 points')
    await lists(page, () => false, 'no bird')
    await addressIs(page, '?points=40-50')
  })
})

test.describe('Reset', () => {
  test('takes everything off but the expansions and the promo packs, and the line under "Expansions" says so', async ({ page }) => {
    await start(page)
    await expect(group(page, 'expansions').locator('.fhint')).toHaveText('“Reset” keeps the expansions and promo packs chosen here.')
    await tile(page, 'Oceania expansion').click()
    await tile(page, 'British Birds promo pack').click()
    await tile(page, 'fish').click()
    await tile(page, 'bowl nest').click()
    await tile(page, 'beak pointing left').click()
    await step(page, 'eggs', 2).click()
    await pill(page, 'points', '3–4').click()
    await star(page).click()
    await expect.poll(() => search(page)).toContain('wingspan=flightless')
    const sets = (card: Card) => card.Set !== 'oceania' && card.Set !== 'promoUK'

    await page.locator('app-search aside.filters .dock').getByRole('button', { name: 'Reset all filters', exact: true }).click()
    // Nothing of the view is left in the address: the sets are the visitor's own, which the plain address is.
    await addressIs(page, '')
    await lists(page, sets, 'every card of the sets that are still on', WITH_HUMMINGBIRDS)
    await expect(tile(page, 'Oceania expansion')).toHaveAttribute('aria-pressed', 'false')
    await expect(tile(page, 'British Birds promo pack')).toHaveAttribute('aria-pressed', 'false')
    for (const name of ['fish', 'bowl nest', 'beak pointing left']) await expect(tile(page, name)).toHaveAttribute('aria-pressed', 'false')
    await expect(step(page, 'eggs', 2)).toHaveAttribute('aria-pressed', 'false')
    await expect(rangeField(page, 'points', 'from')).toHaveValue('')
    await expect(star(page)).toHaveAttribute('aria-pressed', 'false')
    // What is left of what is set is the sets that are on.
    await expect.poll(() => chips(page)).toEqual(['Base game', 'European expansion', 'Asia', 'Americas expansion', 'Additional Asian Avians',
      'Birds of Canada', 'Birds of Continental Europe', 'Birds of New Zealand', 'Birds of U.S.A.'])
  })
})

test.describe('what is set', () => {
  test('is a chip for each set filter in the row with the count, and their number is on the button that shows the filters, state after state', async ({ page }) => {
    await start(page)
    const states: [string, () => Promise<unknown>, string[]][] = [
      ['nothing', async () => {}, []],
      ['a food', () => tile(page, 'fish').click(), ['fish']],
      ['a food left out', async () => { await tile(page, 'seed').click(); await tile(page, 'seed').click() }, ['not seed', 'fish']],
      ['a habitat', () => tile(page, 'wetland birds').click(), ['Wetland', 'not seed', 'fish']],
      ['two nests', async () => { await tile(page, 'bowl nest').click(); await tile(page, 'platform nest').click() },
        ['Wetland', 'not seed', 'fish', 'bowl nest', 'platform nest']],
      ['a set of steps', async () => { await step(page, 'eggs', 2).click(); await step(page, 'eggs', 4).click() },
        ['Wetland', 'not seed', 'fish', 'bowl nest', 'platform nest', '2, 4 eggs']],
      ['a range, which is one chip', () => pill(page, 'wingspan', '51–65').click(),
        ['Wetland', 'not seed', 'fish', 'bowl nest', 'platform nest', '2, 4 eggs', 'wingspan 51 to 65 cm, and *']],
      ['the range without the flightless birds, still one chip', () => star(page).click(),
        ['Wetland', 'not seed', 'fish', 'bowl nest', 'platform nest', '2, 4 eggs', 'wingspan 51 to 65 cm, without *']],
      ['a beak', () => tile(page, 'beak pointing right').click(),
        ['Wetland', 'not seed', 'fish', 'bowl nest', 'platform nest', '2, 4 eggs', 'wingspan 51 to 65 cm, without *', 'beak facing right']],
      ['the rulings', () => page.locator('app-search .rulings-toggle').click(),
        ['Wetland', 'not seed', 'fish', 'bowl nest', 'platform nest', '2, 4 eggs', 'wingspan 51 to 65 cm, without *', 'beak facing right',
          'Official rulings']],
    ]
    for (const [state, press, expected] of states) {
      await openFilters(page)
      await press()
      // A press is drawn in the page's next pass, and a press can leave the number of chips as it was: the chips are waited for by what they say.
      await expect.poll(() => chips(page), `the chips with ${state} set`).toEqual(expected)
      await expect.poll(() => setNumber(page), `the number on the button with ${state} set`).toBe(expected.length)
      // The number is said to a screen reader in words, after the button's own.
      if (expected.length)
        await expect(filtersButton(page)).toHaveAccessibleName(new RegExp(`^(Hide filters|Filters) ${expected.length} set$`))
    }
    // The chips are a group of their own, named for a screen reader.
    await expect(page.getByRole('group', { name: 'What is set', exact: true })).toBeVisible()
  })

  test('a press on a chip takes that filter off, and the list is what it was before the filter was set', async ({ page }) => {
    await start(page)
    const sets: [string, () => Promise<unknown>, string][] = [
      ['a food', () => tile(page, 'fish').click(), 'fish'],
      ['a habitat left out', async () => { await tile(page, 'forest birds').click(); await tile(page, 'forest birds').click() }, 'not Forest'],
      ['a power colour', () => tile(page, 'pink power').click(), 'pink power'],
      ['a step', () => step(page, 'cost', 3).click(), 'cost 3'],
      ['a range', () => pill(page, 'points', '5–6').click(), 'points 5 to 6'],
      ['the flightless birds', () => star(page).click(), 'wingspan * only'],
    ]
    for (const [what, press, chip] of sets) {
      await openFilters(page)
      await press()
      await expect.poll(() => search(page), `the address with ${what} set`).not.toBe('')
      await expect.poll(async () => (await shown(page)).birds, `the list with ${what} set`).toBeLessThan(BIRDS.length)
      await expect.poll(() => chips(page), `the chips with ${what} set`).toEqual([chip])
      await setChip(page, chip).click()
      await addressIs(page, '')
      await lists(page, everything, `every card again, after the chip of ${what}`)
      await expect(setChips(page)).toHaveCount(0)
    }
  })

  test('has no chip for a filter that only a search read as a sentence has set: that search has chips of its own', async ({ page }) => {
    await start(page, './?find=cheap%20wetland%20birds%20that%20tuck%20cards')
    await showList(page)
    await expect(page.locator('app-understood button').first()).toBeVisible()
    await expect(setChips(page)).toHaveCount(0)
    await expect.poll(() => setNumber(page)).toBe(0)
    await openFilters(page)
    await expect(groupSays(page, 'habitat')).toHaveText('any')
  })

  test('says of a group with nothing kept that it holds none: an address without a power colour opens with one chip, and a press on it shows everything again', async ({ page }) => {
    // The list has no card: no bird has a colour that is kept, and a filter for a bird lists no other card.
    await start(page, './?power=', 'no card')
    await expect.poll(() => setNumber(page)).toBe(1)
    await expect(groupSays(page, 'power')).toHaveText('not any')
    // No tile of the group is on: none is kept, and the list has no bird.
    expect(await group(page, 'power').locator('button.tile[aria-pressed="true"]').count()).toBe(0)
    await expect.poll(async () => (await shown(page)).birds).toBe(0)
    await expect.poll(() => chips(page)).toEqual(['not Power colour'])
    await setChip(page, 'not Power colour').click()
    await addressIs(page, '')
    await lists(page, everything, 'every card again, after the chip of the group')
    await expect(setChips(page)).toHaveCount(0)
    await openFilters(page)
    await expect(groupSays(page, 'power')).toHaveText('any')
  })

  // A filter that is set moves nothing that a visitor is pressing. The chips stand in the row with
  // the count, in one line after Reset that moves sideways where they are wider than it
  // (filters-row.spec.ts), the number stands on the corner of its button and takes no room of that
  // row, and a group's head is one line whatever the group has set.
  /** Where every tile, step and pill of the form stands, and how tall the row with the count is, with nothing scrolled. */
  const stands = (page: Page) => page.evaluate(() => {
    const filters = document.querySelector('app-search aside.filters')
    scrollTo({ top: 0, behavior: 'instant' })
    filters.scrollTop = 0
    return {
      row: document.querySelector('app-search .found').getBoundingClientRect().height,
      controls: Array.from(filters.querySelectorAll('button.tile, button.step, button.pill')).map((el, i) => {
        const box = el.getBoundingClientRect()
        return `${i} ${el.className.split(' ')[0]} ${Math.round(box.left * 10) / 10} ${Math.round(box.top * 10) / 10}`
      }),
    }
  })

  test('moves no control of the filters beside the list: with seven chips in the row every tile, step and pill stands where it stood, the row with the count is as tall, and the first card begins where it began', async ({ page, isMobile }) => {
    test.skip(isMobile, 'the filters stand beside the list in a wide window')
    await start(page)
    const before = await stands(page)
    expect(before.controls.length).toBeGreaterThan(50)
    const card = (await tiles(page).first().boundingBox()).y
    // A promo pack switched off is a chip for each of the five that are on, and two nests are two more.
    for (const [name, chips] of [['Birds of U.S.A. promo pack', 5], ['bowl nest', 6], ['platform nest', 7]] as const) {
      await tile(page, name).click()
      await expect.poll(() => setNumber(page), `the number after ${name}`).toBe(chips)
      await expect(setChips(page)).toHaveCount(chips)
      expect(await stands(page), `after ${name}, with ${chips} set`).toEqual(before)
    }
    // The seven chips stand in one line of the row, and the list begins where it began with none.
    const tops = await setChips(page).evaluateAll(chips => chips.map(chip => Math.round(chip.getBoundingClientRect().top)))
    expect(new Set(tops).size, 'the lines the seven chips stand in').toBe(1)
    expect((await tiles(page).first().boundingBox()).y, 'the first card, where it began with nothing set').toBe(card)
  })

  test('moves no control of the filters on a phone 320px wide: the first filter set leaves the row with the count as tall, with the number on the button\'s corner inside the window', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'a phone\'s width in the phone project')
    await page.setViewportSize({ width: 320, height: 640 })
    await start(page)
    // A third of the row is narrower than the longest word under a kind of card: each word is whole all the same, on one line.
    const lines = await group(page, 'kind').locator('button.tile .tile-name').evaluateAll(words => words.map(word => {
      const range = document.createRange()
      range.selectNodeContents(word)
      return new Set(Array.from(range.getClientRects()).map(rect => Math.round(rect.top))).size
    }))
    expect(lines, 'the lines of each word under a kind of card').toEqual([1, 1, 1])
    const before = await stands(page)
    await tile(page, 'fish').click()
    await expect.poll(() => setNumber(page)).toBe(1)
    expect(await stands(page), 'with one filter set').toEqual(before)
    for (const name of ['seed', 'bowl nest', 'pink power', 'Birds of U.S.A. promo pack']) await tile(page, name).click()
    await expect.poll(() => setNumber(page)).toBeGreaterThanOrEqual(5)
    expect(await stands(page), 'with a pack switched off, which is a chip for each pack that is on').toEqual(before)
    const badge = await page.locator('app-search .found .filters-toggle .badge').boundingBox()
    expect(badge.x, 'the number begins inside the window').toBeGreaterThanOrEqual(0)
    expect(badge.x + badge.width, 'the number ends inside the window').toBeLessThanOrEqual(320)
    expect(await page.evaluate(() => document.documentElement.scrollWidth), 'the page is no wider than its window').toBeLessThanOrEqual(320)
  })

  test('keeps the head of a group one line whatever the group has set: five foods named leave the head as tall as with none', async ({ page }) => {
    await start(page)
    const head = group(page, 'food').locator('.fhead')
    const tall = () => head.evaluate(el => el.getBoundingClientRect().height)
    const before = await tall()
    for (const food of ['invertebrate', 'seed', 'fruit', 'fish', 'rodent']) await tile(page, food).click()
    await expect(groupSays(page, 'food')).toHaveText('invertebrate, seed, fruit, fish, rodent')
    expect(await tall(), 'the head with five foods named').toBe(before)
    // The line is inside the head, and ends in an ellipsis where the head has no room for all of it.
    const line = await groupSays(page, 'food').evaluate(el => {
      const [own, held] = [el.getBoundingClientRect(), el.closest('.fhead').getBoundingClientRect()]
      return { inside: own.left >= held.left - 0.5 && own.right <= held.right + 0.5, cut: el.scrollWidth > el.clientWidth, ends: getComputedStyle(el).textOverflow }
    })
    expect(line.inside, 'the line is inside the head').toBe(true)
    if (line.cut) expect(line.ends).toBe('ellipsis')
  })

  test('is not drawn while the filters stand in the list\'s place, where the number stays on the button', async ({ page }) => {
    await start(page)
    await tile(page, 'fish').click()
    await expect.poll(() => setNumber(page)).toBe(1)
    if (beside(page)) {
      await expect(setChip(page, 'fish')).toBeVisible()
    } else {
      await expect(setChip(page, 'fish')).toBeHidden()
      await closeFilters(page)
      await expect(setChip(page, 'fish')).toBeVisible()
      await expect.poll(() => setNumber(page)).toBe(1)
    }
  })
})

// An address the site wrote before the filters were tiles opens to the birds it opened to. Which
// those are is reckoned here from the card data. The hummingbird cards that fit are with them where
// the address reads the sets or a beak; for any other filter of a bird they were listed by what
// their data fills in, and are not now (src/app/store/bird-filter.ts).
// Each address is written as the site wrote it, in the site's own order of parameters and with a
// range of one number as that number, so the site leaves it as it is.
test.describe('an address of before', () => {
  const promo = (card: Card) => card.Set.startsWith('promo')
  const ADDRESSES: [string, (card: Card) => boolean, boolean?][] = [
    ['eggs=2-4', eggsOf(2, 3, 4)],
    ['eggs=3', eggsOf(3)],
    ['eggs=0-1', eggsOf(0, 1)],
    ['points=3-5', pointsIn(3, 5)],
    ['points=0', pointsIn(0, 0)],
    ['wingspan=30-75', either(wingspanIn(30, 75), starred)],
    ['wingspan=0-30', either(wingspanIn(0, 30), starred)],
    ['wingspan=100-500', either(wingspanIn(100, 500), starred)],
    ['cost=1-2', costOf(1, 2)],
    ['cost=3', costOf(3)],
    ['beak=left', beakLeft, WITH_HUMMINGBIRDS],
    ['beak=right', beakRight, WITH_HUMMINGBIRDS],
    ['beak=', beakNeither, WITH_HUMMINGBIRDS],
    ['nest=bowl,cavity', card => ['bowl', 'cavity'].includes(card['Nest type'])],
    ['power=brown,pink,white,teal', card => colorOf(card) !== 'yellow'],
    ['power=yellow', card => colorOf(card) === 'yellow'],
    ['habitat=-forest,wetland', card => !!card.Wetland && !card.Forest],
    ['food=-seed,fish', card => !!card.Fish && !card.Seed],
    ['expansion=base,european', card => ['core', 'european'].includes(card.Set) || promo(card), WITH_HUMMINGBIRDS],
    ['promo=', card => !promo(card), WITH_HUMMINGBIRDS],
    ['habitat=wetland&nest=platform&eggs=2-4&wingspan=30-75', all(eggsOf(2, 3, 4), either(wingspanIn(30, 75), starred),
      card => !!card.Wetland, card => card['Nest type'] === 'platform')],
  ]
  // Four addresses a test, so that no test takes long.
  for (let first = 0; first < ADDRESSES.length; first += 4)
    test(`opens to the birds it opened to: ${ADDRESSES.slice(first, first + 4).map(([address]) => address).join('  ')}`, async ({ page }) => {
      for (const [address, rule, hummingbirds = false] of ADDRESSES.slice(first, first + 4)) {
        await page.goto(`./?${address}`)
        await expect(page.locator('app-search .filters-form')).toBeAttached()
        await lists(page, rule, `the cards of ?${address}`, hummingbirds)
        // The address is left as it was written: nothing of it is said another way.
        expect(search(page), `the address after ?${address} was opened`).toBe(`?${address}`)
      }
    })
})

// What the count without cookies is told of the new controls, under the site's published name
// with the counter answered here: the names the controls always had, a pill by its own fixed
// label, the flightless birds by a word, a chip by one name, and never a number that was typed.
test.describe('the count', () => {
  test('is told a step, a field, a pill, the flightless birds and a chip by their names, and no number that was typed', async ({ browser, baseURL, isMobile }) => {
    const told = await counted(browser, baseURL)
    const { page } = told
    await page.goto('./')
    await expect(tiles(page).first()).toBeVisible()
    await openFilters(page)
    const opened = isMobile ? ['filters-opened'] : []

    await step(page, 'eggs', 5).click()
    // A number typed into a field: the range's name, and nothing of the number.
    await rangeField(page, 'wingspan', 'to').pressSequentially('137')
    await expect(rangeField(page, 'wingspan', 'to')).toHaveValue('137')
    await pill(page, 'wingspan', '41–50').click()
    await star(page).click()
    await rangeField(page, 'points', 'from').pressSequentially('8')
    await pill(page, 'points', '0–2').click()
    await tile(page, 'Beak direction: Neither').click()
    // On a phone the list is shown again by the button that showed the filters, which says that it hides them.
    const shownAgain = isMobile ? ['filters-hidden'] : []
    await showList(page)
    await setChips(page).first().click()

    const names = () => told.arrived.map(address => new URL(address).searchParams.get('p'))
    await expect.poll(told.controls, { timeout: 15_000 })
      .toEqual([...opened, 'filter-eggs', 'filter-wingspan', 'filter-points', 'filter-beak', ...shownAgain, 'filter-chip'])
    await expect.poll(() => told.members().filter(name => /^filter-/.test(name)), { timeout: 15_000 }).toEqual([
      member('filter-wingspan', '41-50'), member('filter-wingspan', 'flightless'), member('filter-points', '0-2'), member('filter-beak', 'neither'),
    ])
    // No request holds a number that was typed: not the 137, and not the 8 as anything but a part of a fixed name.
    for (const count of told.counts) {
      const whole = decodeURIComponent(count.url) + ' ' + JSON.stringify(count.headers) + ' ' + (count.body ?? '')
      expect(whole, 'the number typed into the wingspan').not.toContain('137')
      expect(whole, 'a typed range in the address of the page').not.toMatch(/wingspan=|points=/)
    }
    for (const name of names().filter(name => /^filter-(points|wingspan)/.test(name)))
      expect(name, 'a name of a typed range is the range\'s own or a pill\'s fixed label').toMatch(/^filter-(points|wingspan)(-(\d+-\d+|up-to-\d+|over-\d+|flightless))?$/)
    expect(names()).not.toContain('filter-points-8')
    await leave(told)
  })
})

// What is read and seen of the controls: every text stands out from its ground as the page's text
// has to (contrast.ts has the measure and the lines), and the edge of a control and the ring the
// keyboard shows on it are 3 to 1 or more from the ground they are drawn on.
test.describe('the texts, the edges and the ring of the filters\' controls', () => {
  /** The colour of an edge or a ring and the ground round its control: the first ground above the control that is not clear. */
  const edges = (page: Page, selector: string, ring = false) => page.locator(selector).evaluateAll((controls, ring) => {
    const parse = (colour: string) => (/rgba?\(([^)]+)\)/.exec(colour)?.[1].split(/[\s,/]+/).map(Number) ?? [0, 0, 0, 0])
    return controls.filter(control => control.getClientRects().length).map(control => {
      const style = getComputedStyle(control)
      let ground = [255, 255, 255]
      for (let above = control.parentElement; above; above = above.parentElement) {
        const [r, g, b, a = 1] = parse(getComputedStyle(above).backgroundColor)
        if (a === 1) { ground = [r, g, b]; break }
      }
      const edge = parse(ring ? style.outlineColor : style.borderTopColor)
      return {
        control: control.getAttribute('aria-label') || control.id || control.className, edge: edge.slice(0, 3), solid: (edge[3] ?? 1) === 1, ground,
        wide: parseFloat(ring ? style.outlineWidth : style.borderTopWidth), away: parseFloat(style.outlineOffset), drawn: ring ? style.outlineStyle : style.borderTopStyle,
      }
    })
  }, ring)

  test('stand out from their ground, with tiles on and left out, steps and a pill on, a range typed and chips in the row', async ({ page }) => {
    await start(page)
    for (const name of ['fish', 'bowl nest', 'brown power', 'beak pointing left', 'forest birds']) await tile(page, name).click()
    for (const name of ['seed', 'wetland birds']) {
      await tile(page, name).click()
      await tile(page, name).click()
    }
    await tile(page, 'hummingbirds').click()
    await step(page, 'eggs', 2).click()
    await step(page, 'cost', 1).click()
    await pill(page, 'points', '3–4').click()
    await rangeField(page, 'wingspan', 'from').fill('80')
    await rangeField(page, 'wingspan', 'to').fill('60')
    await expect(rangeSays(page, 'wingspan')).not.toBeEmpty()
    await page.evaluate(() => document.fonts.ready)

    const faint = (texts: PaintedText[]) => texts.filter(text => !text.face && text.ratio !== null && text.ratio < text.line)
      .map(text => `${text.where} "${text.text}": ${text.color} on ${text.ground} is ${text.ratio.toFixed(2)} to 1, and ${text.size}px needs ${text.line}`)
    const inForm = await paintedTexts(page, { root: 'app-search aside.filters' })
    expect(inForm.length, 'texts of the open filters').toBeGreaterThan(120)
    expect(inForm.filter(text => text.where.includes('tile-badge')).length, 'the words on the pictures of tiles that are on or left out').toBeGreaterThan(15)
    expect(faint(inForm)).toEqual([])

    // The edge of each kind of control, off and on, against the ground round it.
    const FORM = 'app-search aside.filters .filters-form'
    const edged = await edges(page, [`${FORM} button.tile .tile-pic`, `${FORM} button.step`, `${FORM} .rng-fields input`, `${FORM} button.pill`, `${FORM} button.switch`].join(', '))
    expect(edged.length, 'controls with an edge').toBeGreaterThan(60)
    for (const { control, edge, ground, wide, solid } of edged) {
      expect(wide, `${control}: how wide its edge is`).toBeGreaterThanOrEqual(1)
      expect(solid, `${control}: its edge is drawn at full strength`).toBe(true)
      expect(contrast(edge, ground), `${control}: its edge (${edge}) on its ground (${ground})`).toBeGreaterThanOrEqual(3)
    }

    // The ring: on a tile, a step, a field, a pill and a switch, each reached with the keyboard.
    for (const selector of [`${FORM} button.tile`, `${FORM} button.step`, `${FORM} #points-from`, `${FORM} button.pill`, `${FORM} button.switch`]) {
      await page.locator(selector).first().focus()
      await page.keyboard.press('Shift+Tab')
      await page.keyboard.press('Tab')
      const [ring] = await edges(page, `${selector}:focus-visible`, true)
      expect(ring, `${selector}: the keyboard is on it and it shows a ring`).toBeTruthy()
      expect([ring.drawn, ring.wide, ring.away], `${selector}: the ring`).toEqual(['solid', 3, 2])
      expect(contrast(ring.edge, ring.ground), `${selector}: its ring (${ring.edge}) on its ground (${ring.ground})`).toBeGreaterThanOrEqual(3)
    }

    // The chips of what is set, in the row with the count: their words, their edge and their ring.
    await showList(page)
    await expect(setChips(page).first()).toBeVisible()
    const inRow = await paintedTexts(page, { root: 'app-search .found app-filter-chips' })
    expect(inRow.filter(text => text.where.includes('tag')).length, 'texts of the chips').toBeGreaterThan(8)
    expect(faint(inRow)).toEqual([])
    for (const { control, edge, ground } of await edges(page, 'app-search .found app-filter-chips button.tag'))
      expect(contrast(edge, ground), `${control}: its edge (${edge}) on its ground (${ground})`).toBeGreaterThanOrEqual(3)
    await setChips(page).first().focus()
    await page.keyboard.press('Tab')
    await page.keyboard.press('Shift+Tab')
    const [ring] = await edges(page, 'app-search .found app-filter-chips button.tag:focus-visible', true)
    expect([ring.drawn, ring.wide, ring.away], 'the ring of a chip').toEqual(['solid', 3, 2])
    expect(contrast(ring.edge, ring.ground), `a chip's ring (${ring.edge}) on its ground (${ring.ground})`).toBeGreaterThanOrEqual(3)
  })
})

// A first visit: every new control takes a press at its middle and just inside either end, and is
// a finger's height where a finger presses.
for (const [width, height] of [[1280, 800], [1000, 800], [390, 844]]) {
  test.describe(`a first visit at ${width}x${height}`, () => {
    test.skip(({ isMobile }) => isMobile !== (width < 600), 'each size in the project that has its kind of pointer')
    test.use({ viewport: { width, height } })

    test('every tile, step, field, pill and switch of the filters takes its own press, and so do the chips and the buttons with the number', async ({ page }) => {
      await start(page)
      // Something of each kind is set, so that the chips and the number are there.
      await tile(page, 'fish').click()
      await step(page, 'eggs', 2).click()
      await pill(page, 'wingspan', '41–50').click()
      await expect.poll(() => setNumber(page)).toBe(3)

      const controls = ['button.tile', 'button.step', 'app-filter-range input', 'button.pill', 'button.rng-clear', '.switch']
        .map(control => `app-search aside.filters .filters-form ${control}`).join(', ')
      const inForm = await pressesMissed(page, controls)
      expect(inForm.tried).toBeGreaterThan(3 * 60)
      expect(inForm.missed).toEqual([])

      // The row with the count and the chips in it: the button with the number, Reset and the
      // three chips, which are drawn once the list is.
      await showList(page)
      await expect(setChips(page)).toHaveCount(3)
      const inRow = await pressesMissed(page, 'app-search .found > button, app-search .found app-filter-chips button.tag')
      expect(inRow.tried).toBe(3 * 5)
      expect(inRow.missed).toEqual([])
      // A chip is a finger's height.
      expect(await setChips(page).evaluateAll(all => all.map(chip => Math.round(chip.getBoundingClientRect().height)).filter(tall => tall < 44)),
        'chips lower than 44px').toEqual([])

      // A finger's height, and width, for everything a finger presses.
      await openFilters(page)
      const small = await page.locator(`${controls}, app-search .found button.filters-toggle`).evaluateAll(all => all.flatMap(control => {
        const box = control.getBoundingClientRect()
        const name = control.getAttribute('aria-label') || control.id || control.textContent.trim().slice(0, 20)
        return box.height < 43.5 || box.width < 43.5 ? [`${name}: ${Math.round(box.width)}x${Math.round(box.height)}`] : []
      }))
      expect(small, 'controls smaller than 44px').toEqual([])
      // Nothing was stored by any of it.
      expect((await page.context().cookies()).map(cookie => cookie.name)).toEqual([])
    })
  })
}
