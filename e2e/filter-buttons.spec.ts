import { readFileSync } from 'node:fs'
import { Locator, Page } from '@playwright/test'
import { test, expect, tiles, openFilters, closeFilters, showList, filtersButton, filtersFrame, countTile } from './fixtures'
import { Group, chipsSay, filtersForm, group, groupSays, rangeField, setChip, setChips, tile, tileName } from './filter-controls'
import { QUESTION } from './count-lines'
import { FILTERS_BESIDE } from '../src/app/search/filters-beside'

// The groups of tiles among the filters. A player who wants the birds with a yellow power clicks
// the yellow tile. Every colour is in the list to begin with, and that click once switched yellow
// off, so that the list then held every bird except the yellow ones. The first click in such a
// group keeps what was clicked; these tests make the clicks a newcomer makes and compare the list
// with the card data the build ships.
//
// A tile says what it is set to in its name, by `aria-pressed` and in a word on the corner of its
// picture. The head of its group says in words what the group has set, or "any". And every filter
// that is set has a chip above the list, which a press takes off again.
//
// The filters stand beside the list in a window from 1080px wide (src/app/search/filters-beside.ts),
// where their form is 288px wide inside and laid out as on a narrow phone, and in the list's place
// in a narrower window, where the list is not drawn while they are open, and neither are the chips.

const SITE = process.env.E2E_SITE || 'dist/wingsearch'
interface Bird { 'Common name': string, Color: string | null, 'Nest type': string, 'Beak direction': string, Set: string,
  Wingspan: number | string, Wetland: string | null, Fish: number | null }
const BIRDS: Bird[] = JSON.parse(readFileSync(`${SITE}/assets/data/master.json`, 'utf8'))
const HUMMINGBIRDS: Bird[] = JSON.parse(readFileSync(`${SITE}/assets/data/hummingbirds.json`, 'utf8'))

const POWERS = ['brown', 'pink', 'white', 'teal', 'yellow']
const NESTS = ['bowl', 'cavity', 'ground', 'platform', 'wild', 'none']
const KINDS = ['birds', 'hummingbirds', 'bonus cards']
const HABITATS = ['forest birds', 'grassland birds', 'wetland birds']
const FOODS = ['invertebrate', 'seed', 'fruit', 'fish', 'rodent', 'nectar', 'wild (food)', 'no-food']
const EXPANSIONS = ['Base game', 'European expansion', 'Oceania expansion', 'Asia', 'Americas expansion']
const PACKS = ['Additional Asian Avians', 'British Birds', 'Birds of Canada', 'Birds of Continental Europe',
  'Birds of New Zealand', 'Birds of U.S.A.'].map(name => `${name} promo pack`)
const [LEFT, RIGHT, NEITHER] = ['beak pointing left', 'beak pointing right', 'Beak direction: Neither']
const BEAKS = [LEFT, RIGHT, NEITHER]
const nestName = (nest: string) => nest === 'none' ? 'no nest' : `${nest} nest`
const POWER_NAMES = POWERS.map(color => `${color} power`)
const NEST_NAMES = NESTS.map(nestName)
// The steps of the eggs and of the food cost, by their names.
const EGG_STEPS = [0, 1, 2, 3, 4, 5, 6].map(eggs => eggs === 1 ? '1 egg' : `${eggs} eggs`)
const COST_STEPS = [0, 1, 2, 3].map(cost => `food cost ${cost}`)
// What the chip of a beak says, and the word for it at the head of the beaks' group.
const BEAK_CHIPS = { [LEFT]: 'beak facing left', [RIGHT]: 'beak facing right', [NEITHER]: NEITHER }
const BEAK_WORDS = { [LEFT]: 'left', [RIGHT]: 'right', [NEITHER]: 'Neither' }

/** Every tile of the filters. */
const TILES = 'app-search aside.filters button.tile'

// A card without a colour is drawn and filtered as a white one.
const colorOf = (bird: Bird) => (bird.Color || 'white').toLowerCase()
const namesOf = (birds: Bird[]) => birds.map(bird => bird['Common name']).sort()

/** A tile found the way a newcomer finds it: by its picture. */
const picture = (page: Page, file: string) => page.locator(`${TILES} img[src$="/icons/png/${file}.webp"]`)

/** Whether the filters stand beside the list in this window, or in the list's place, where the list is not drawn while they are open. */
const beside = (page: Page) => page.viewportSize().width >= FILTERS_BESIDE

/** The figure on one of the tiles that carry a count: how many cards of that kind the whole list holds. */
// textContent, not innerText: the tiles stand among the filters, and may be off screen or not drawn.
const figure = async (page: Page, word: string) => Number((await countTile(page, word).locator('.tile-n').textContent()).trim())

/**
 * What a tile or a step is called. Its name ends with what it is set to, and the name of a tile
 * that carries a count of the list begins with that count: it is told here by the rest.
 */
const called = (name: string) => name.replace(/(, on| excluded)$/, '').replace(/^\d+ (?!eggs?$)/, '')

/** Of these tiles, the ones a screen reader hears as pressed. */
const pressed = async (page: Page, names: string[]) => {
  const on = await page.locator(`${TILES}[aria-pressed="true"]`).evaluateAll(all => all.map(el => el.getAttribute('aria-label')))
  return names.filter(name => on.map(called).includes(name))
}

/**
 * Of these tiles, the ones a look tells are set: each carries a word on the corner of its picture,
 * "on", or "not" on one whose birds are left out. A word, because a forced-colours mode paints no
 * colour of the page's own.
 */
const worded = async (page: Page, names: string[]) => {
  const on = await page.locator(TILES).evaluateAll(all => all.filter(el => {
    const word = el.querySelector('.tile-badge')
    return word && word.textContent.trim() && word.getBoundingClientRect().width > 0 && getComputedStyle(word).visibility === 'visible'
  }).map(el => el.getAttribute('aria-label')))
  return names.filter(name => on.map(called).includes(name))
}

const address = (page: Page) => new URL(page.url()).search

/**
 * The names of every bird in the list, which is drawn 18 cards at a time as the page is scrolled.
 * Where the filters stand in the list's place the list is not drawn under them and takes no more
 * cards: they are closed first, as a visitor closes them to see what was found.
 */
async function listedBirds(page: Page): Promise<string[]> {
  const expected = await figure(page, 'birds')
  await showList(page)
  const birds = tiles(page).locator('app-bird-card .title')
  await expect.poll(async () => {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    return birds.count()
  }, { timeout: 20_000 }).toBe(expected)
  return (await birds.allTextContents()).map(name => name.trim()).sort()
}

/**
 * Takes a filter off by its chip above the list, and leaves the filters open.
 * The chips are not drawn while the open filters stand in the list's place: there the filters are
 * closed for the press, as a visitor closes them to see what is set, and opened again after it.
 */
async function offByChip(page: Page, says: string) {
  await showList(page)
  await setChip(page, says).click()
  await expect(setChip(page, says)).toHaveCount(0)
  await openFilters(page)
}

/**
 * The filters have come to rest. Where they are shown in the list's place they are laid out only
 * then, and the page is brought to the row with the count of cards a frame or two after they are
 * drawn: nothing is measured before every tile has stood still for ten frames.
 */
const atRest = (page: Page) => page.evaluate(selector => new Promise<void>((done, fail) => {
  const where = () => Array.from(document.querySelectorAll(selector))
    .map(el => { const box = el.getBoundingClientRect(); return `${box.left} ${box.top} ${box.width} ${box.height}` }).join(', ')
  let [last, still, frames] = [where(), 0, 0]
  const look = () => {
    const now = where()
    still = now === last ? still + 1 : 0
    last = now
    if (still >= 10) done()
    else if (++frames > 600) fail(new Error('the tiles of the filters are still moving'))
    else requestAnimationFrame(look)
  }
  requestAnimationFrame(look)
}), TILES)

async function openPanel(page: Page, at = './') {
  await page.goto(at)
  await expect(tiles(page).first()).toBeVisible()
  await openFilters(page)
  await atRest(page)
}

/**
 * Brings these tiles into the window together, as a player has them in view before the first
 * press, and says whether a press at the middle of each would be that tile's.
 */
async function together(page: Page, names: string[]) {
  const tops = new Map<string, number>()
  for (const name of names) tops.set(name, (await tile(page, name).boundingBox()).y)
  // The lowest first: the ones above it are then in the window with it, or are brought in after it.
  for (const name of [...names].sort((one, other) => tops.get(other) - tops.get(one)))
    await tile(page, name).evaluate(el => el.scrollIntoView({ block: 'nearest', behavior: 'instant' }))
  for (const name of names) {
    const own = await tile(page, name).evaluate(el => {
      const box = el.getBoundingClientRect()
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
      return !!hit && el.contains(hit)
    })
    if (!own) return false
  }
  return true
}

test('one click on yellow keeps the birds with a yellow power, and only those', async ({ page }) => {
  const yellow = BIRDS.filter(bird => colorOf(bird) === 'yellow')
  expect(yellow.length).toBe(40)
  await openPanel(page)
  expect(await figure(page, 'birds')).toBe(BIRDS.length)

  await picture(page, 'yellow').click()

  await expect.poll(() => figure(page, 'birds')).toBe(yellow.length)
  // A hummingbird card has no power colour and is filed under white.
  expect(await figure(page, 'hummingbirds')).toBe(0)
  await expect.poll(() => address(page)).toBe('?power=yellow')
  expect(await listedBirds(page)).toEqual(namesOf(yellow))
})

test('"How many birds have a yellow power and a ground nest?" takes a click on each', async ({ page }) => {
  const expected = BIRDS.filter(bird => colorOf(bird) === 'yellow' && bird['Nest type'] === 'ground')
  expect(expected.length).toBe(8)
  await openPanel(page)

  await picture(page, 'yellow').click()
  await picture(page, 'ground').click()

  await expect.poll(() => figure(page, 'birds')).toBe(expected.length)
  expect(await listedBirds(page)).toEqual(namesOf(expected))
})

test('"Which birds have a pink power and a platform nest, and can live in the wetland?" takes three clicks', async ({ page }) => {
  const expected = BIRDS.filter(bird => colorOf(bird) === 'pink' && bird['Nest type'] === 'platform' && bird.Wetland)
  expect(namesOf(expected)).toEqual(['Hoatzin', 'Magnificent Frigatebird', 'Neotropic Cormorant', 'Ruddy Ground Dove'])
  await openPanel(page)

  await picture(page, 'pink').click()
  await picture(page, 'platform').click()
  // The habitats have always worked this way: a click asks for the birds that can live there.
  await picture(page, 'wetland').click()

  await expect.poll(() => figure(page, 'birds')).toBe(expected.length)
  expect(await listedBirds(page)).toEqual(namesOf(expected))
})

test('"Which bird with a teal power has the largest wingspan?" takes a click on teal and a lowest wingspan typed', async ({ page }) => {
  const teal = BIRDS.filter(bird => colorOf(bird) === 'teal')
  const largest = teal.filter(bird => typeof bird.Wingspan === 'number')
    .reduce((best, bird) => bird.Wingspan > best.Wingspan ? bird : best)
  // The widest of the ranges the cards hold begins after 100 cm; a wingspan printed as * stays in a typed range.
  const wide = teal.filter(bird => bird.Wingspan === '*' || Number(bird.Wingspan) >= 100)
  expect(largest['Common name']).toBe('Griffon Vulture')
  await openPanel(page)

  await picture(page, 'teal').click()
  await expect.poll(() => figure(page, 'birds')).toBe(teal.length)
  await rangeField(page, 'wingspan', 'from').fill('100')

  await expect.poll(() => figure(page, 'birds')).toBe(wide.length)
  const listed = await listedBirds(page)
  expect(listed).toEqual(namesOf(wide))
  expect(listed.length).toBeLessThanOrEqual(18)
  expect(listed).toContain(largest['Common name'])
})

test('in every group of one-value tiles the first click keeps what was clicked, and its chip is the way back to everything', async ({ page }) => {
  test.slow()
  await openPanel(page)
  const all = { birds: BIRDS.length, hummingbirds: HUMMINGBIRDS.length }
  const figures = async () => ({ birds: await figure(page, 'birds'), hummingbirds: await figure(page, 'hummingbirds') })
  const count = (keep: (bird: Bird) => boolean) => ({ birds: BIRDS.filter(keep).length, hummingbirds: HUMMINGBIRDS.filter(keep).length })
  const left = (bird: Bird) => ['L', 'LL', 'LR'].includes(bird['Beak direction'])
  const right = (bird: Bird) => ['R', 'LR'].includes(bird['Beak direction'])
  const neither = (bird: Bird) => bird['Beak direction'] === 'N'

  // A group, its tiles, which birds a tile keeps, and what then says so: the address, the tile's chip and the head of the group.
  const groups: [Group, string[], (name: string) => (bird: Bird) => boolean, (name: string) => string[]][] = [
    ['power', POWER_NAMES, name => bird => `${colorOf(bird)} power` === name, name => [`?power=${name.split(' ')[0]}`, name, name]],
    ['nest', NEST_NAMES, name => bird => nestName(bird['Nest type']) === name,
      name => [`?nest=${NESTS[NEST_NAMES.indexOf(name)]}`, name, name]],
    ['beak', BEAKS, name => name === LEFT ? left : name === RIGHT ? right : neither,
      name => [`?beak=${name === LEFT ? 'left' : name === RIGHT ? 'right' : ''}`, BEAK_CHIPS[name], BEAK_WORDS[name]]],
  ]
  for (const [id, names, keeps, says] of groups) {
    await expect(groupSays(page, id), `${id}: every value is in the list to begin with`).toHaveText('any')
    await expect.poll(() => pressed(page, names), `${id}: nothing is picked to begin with`).toEqual([])
    for (const name of names) {
      const [written, chip, word] = says(name)
      await tile(page, name).click()

      await expect.poll(figures, `after a click on ${name}`).toEqual(count(keeps(name)))
      await expect.poll(() => pressed(page, names), `after a click on ${name}`).toEqual([name])
      await expect(groupSays(page, id), `after a click on ${name}`).toHaveText(word)
      await expect.poll(() => address(page)).toBe(written)

      await offByChip(page, chip)
      await expect.poll(figures, `after the way back from ${name}`).toEqual(all)
      await expect.poll(() => pressed(page, names)).toEqual([])
      await expect(groupSays(page, id)).toHaveText('any')
      await expect.poll(() => address(page)).toBe('')
      await expect(setChips(page)).toHaveCount(0)
    }
  }
})

test('a second click adds a value, a click on a value that is on takes it away, and the last one off shows everything', async ({ page }) => {
  await openPanel(page)
  const ofColors = (...colors: string[]) => BIRDS.filter(bird => colors.includes(colorOf(bird))).length

  await tile(page, 'yellow power').click()
  await tile(page, 'pink power').click()
  await expect.poll(() => figure(page, 'birds')).toBe(ofColors('yellow', 'pink'))
  await expect.poll(() => pressed(page, POWER_NAMES)).toEqual(['pink power', 'yellow power'])
  await expect(groupSays(page, 'power')).toHaveText('pink power, yellow power')
  await expect.poll(() => address(page)).toBe('?power=pink,yellow')

  await tile(page, 'yellow power').click()
  await expect.poll(() => figure(page, 'birds')).toBe(ofColors('pink'))
  await expect.poll(() => pressed(page, POWER_NAMES)).toEqual(['pink power'])

  await tile(page, 'pink power').click()
  await expect.poll(() => figure(page, 'birds')).toBe(BIRDS.length)
  await expect.poll(() => pressed(page, POWER_NAMES)).toEqual([])
  await expect(groupSays(page, 'power')).toHaveText('any')
  await expect.poll(() => address(page)).toBe('')
})

test('what the old way reached with one click is reached by keeping the others', async ({ page }) => {
  // "Every colour but yellow" was one click on yellow. It is now a click on each of the four others.
  const expected = BIRDS.filter(bird => colorOf(bird) !== 'yellow').length
  await openPanel(page)

  for (const name of ['brown power', 'pink power', 'white power', 'teal power']) await tile(page, name).click()

  await expect.poll(() => figure(page, 'birds')).toBe(expected)
  await expect.poll(() => address(page)).toBe('?power=brown,pink,white,teal')
})

// Two clicks on one beak used to list the birds whose beak points neither way. That list has a
// tile of its own, and a click on the beak that is on takes the filter off, as in every other group.
test('the beaks keep the one that was clicked, and "Neither" lists the birds whose beak points neither way', async ({ page }) => {
  const neither = BIRDS.filter(bird => bird['Beak direction'] === 'N')
  expect(neither.length).toBe(29)
  await openPanel(page)

  await tile(page, LEFT).click()
  await expect.poll(() => pressed(page, BEAKS)).toEqual([LEFT])
  await expect.poll(() => address(page)).toBe('?beak=left')
  await tile(page, LEFT).click()
  await expect.poll(() => figure(page, 'birds')).toBe(BIRDS.length)
  await expect.poll(() => pressed(page, BEAKS)).toEqual([])
  await expect.poll(() => address(page)).toBe('')

  await tile(page, NEITHER).click()
  await expect.poll(() => figure(page, 'birds')).toBe(neither.length)
  // Never two of them: the tile that is on is the only one.
  await expect.poll(() => pressed(page, BEAKS)).toEqual([NEITHER])
  await expect(groupSays(page, 'beak')).toHaveText('Neither')
  await expect.poll(() => address(page)).toBe('?beak=')
  expect(await listedBirds(page)).toEqual(namesOf(neither))

  // The way back is the chip above the list, at the page's top.
  await page.evaluate(() => window.scrollTo(0, 0))
  await offByChip(page, NEITHER)
  await expect.poll(() => figure(page, 'birds')).toBe(BIRDS.length)
  await expect.poll(() => pressed(page, BEAKS)).toEqual([])
  await expect(groupSays(page, 'beak')).toHaveText('any')
})

test('a food has its three states, says each to a screen reader, and has a chip as its way back', async ({ page }) => {
  const eats = BIRDS.filter(bird => bird.Fish).length
  await openPanel(page)
  const fish = tile(page, 'fish')
  await expect(fish).toHaveAttribute('aria-pressed', 'false')
  await expect(fish).toHaveAttribute('aria-label', 'fish')

  await fish.click()
  await expect.poll(() => figure(page, 'birds')).toBe(eats)
  await expect(fish).toHaveAttribute('aria-pressed', 'true')
  await expect(fish).toHaveAttribute('aria-label', 'fish, on')
  await expect(fish.locator('.tile-badge')).toHaveText('on')
  await expect.poll(() => address(page)).toBe('?food=fish')

  await fish.click()
  await expect.poll(() => figure(page, 'birds')).toBe(BIRDS.length - eats)
  await expect(fish).toHaveAttribute('aria-pressed', 'true')
  await expect(fish).toHaveAttribute('aria-label', 'fish excluded')
  await expect(fish.locator('.tile-badge')).toHaveText('not')
  await expect.poll(() => address(page)).toBe('?food=-fish')

  await tile(page, 'seed').click()
  await expect.poll(() => pressed(page, FOODS)).toEqual(['seed', 'fish'])
  await expect(groupSays(page, 'food')).toHaveText('seed, not fish')
  // Each food that is set has a chip of its own.
  await offByChip(page, 'not fish')
  await expect.poll(() => pressed(page, FOODS)).toEqual(['seed'])
  await offByChip(page, 'seed')
  await expect.poll(() => figure(page, 'birds')).toBe(BIRDS.length)
  await expect.poll(() => pressed(page, FOODS)).toEqual([])
  await expect.poll(() => address(page)).toBe('')
})

test('a promo pack is one click for each box, as it was, and says that it is on from the start', async ({ page }) => {
  const british = BIRDS.filter(bird => bird.Set === 'promoUK').length
  expect(british).toBe(25)
  await openPanel(page)
  await expect.poll(() => pressed(page, PACKS)).toEqual(PACKS)
  await expect.poll(() => worded(page, PACKS)).toEqual(PACKS)
  // A group where the first click picks has no tile on until then: that is how the two kinds differ.
  await expect.poll(() => worded(page, [...POWER_NAMES, ...NEST_NAMES, ...BEAKS])).toEqual([])
  await expect.poll(() => pressed(page, [...POWER_NAMES, ...NEST_NAMES, ...BEAKS])).toEqual([])

  await tile(page, 'British Birds promo pack').click()

  await expect.poll(() => figure(page, 'birds')).toBe(BIRDS.length - british)
  const others = PACKS.filter(name => name !== 'British Birds promo pack')
  await expect.poll(() => pressed(page, PACKS)).toEqual(others)
  await expect.poll(() => worded(page, PACKS)).toEqual(others)
  await expect(tile(page, 'British Birds promo pack')).toHaveAttribute('aria-label', 'British Birds promo pack')
  await expect(tile(page, 'British Birds promo pack')).toHaveAttribute('data-state', '0')

  await tile(page, 'British Birds promo pack').click()
  await expect.poll(() => figure(page, 'birds')).toBe(BIRDS.length)
  await expect.poll(() => pressed(page, PACKS)).toEqual(PACKS)
})

test('a look at a group says what is in the list: the picked values carry a word, and the head of the group names them', async ({ page }) => {
  await openPanel(page)
  const edge = (name: string) => tile(page, name).locator('.tile-pic')
  for (const name of POWER_NAMES) await expect(edge(name)).toHaveCSS('border-top-width', '2px')
  await expect.poll(() => worded(page, POWER_NAMES)).toEqual([])
  await expect(groupSays(page, 'power')).toHaveText('any')
  await expect(groupSays(page, 'power')).not.toHaveClass(/is-set/)
  await expect(setChips(page)).toHaveCount(0)

  await tile(page, 'yellow power').click()
  await tile(page, 'pink power').click()

  await expect.poll(() => worded(page, POWER_NAMES)).toEqual(['pink power', 'yellow power'])
  for (const name of ['pink power', 'yellow power']) {
    await expect(tile(page, name).locator('.tile-badge')).toHaveText('on')
    await expect(edge(name)).toHaveCSS('border-top-width', '3px')
    await expect(tile(page, name).locator('.tile-name')).toHaveCSS('text-decoration-line', 'underline')
  }
  for (const name of ['brown power', 'white power', 'teal power']) {
    await expect(edge(name)).toHaveCSS('border-top-width', '2px')
    await expect(tile(page, name).locator('.tile-name')).toHaveCSS('text-decoration-line', 'none')
  }
  await expect(groupSays(page, 'power')).toHaveText('pink power, yellow power')
  await expect(groupSays(page, 'power')).toHaveClass(/is-set/)
  // The word stands on the corner of its tile's picture: partly over the picture and partly past it.
  const word = await tile(page, 'yellow power').evaluate(el => {
    const [frame, badge] = ['.tile-pic', '.tile-badge'].map(part => el.querySelector(part).getBoundingClientRect())
    return { above: frame.top - badge.top, past: badge.right - frame.right, height: badge.height, width: badge.width }
  })
  expect(word.height).toBe(20)
  expect(word.width).toBeGreaterThanOrEqual(24)
  expect(word.above).toBeGreaterThan(0)
  expect(word.above).toBeLessThan(word.height)
  expect(word.past).toBeGreaterThan(0)
  expect(word.past).toBeLessThan(word.width)
  // And each picked value has its chip above the list, which is drawn with the list.
  await showList(page)
  await expect.poll(() => chipsSay(page)).toEqual(['pink power', 'yellow power'])
  for (const says of ['pink power', 'yellow power']) await expect(setChip(page, says)).toBeVisible()
})

// Windows' high-contrast themes, and any other forced-colours mode, paint the page's backgrounds
// and edges in the theme's own colours, so a tile that said "on" by a colour alone would not say it
// at all. The word on the corner is text, the edge is heavier and the tile's name is underlined.
test('what says that a value is picked shows in a forced-colours mode', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' })
  await openPanel(page)
  expect(await page.evaluate(() => matchMedia('(forced-colors: active)').matches)).toBe(true)

  await tile(page, 'yellow power').click()
  await expect.poll(() => worded(page, POWER_NAMES)).toEqual(['yellow power'])

  const drawn = (name: string) => tile(page, name).evaluate(el => {
    const [frame, badge, name] = ['.tile-pic', '.tile-badge', '.tile-name'].map(part => el.querySelector(part))
    const [edge, word] = [getComputedStyle(frame), badge && getComputedStyle(badge)]
    return {
      thick: edge.borderTopWidth, edge: edge.borderTopColor, behind: getComputedStyle(el.closest('aside.filters')).backgroundColor,
      word: word?.color, ground: word?.backgroundColor, lined: getComputedStyle(name).textDecorationLine,
    }
  })
  const [on, off] = [await drawn('yellow power'), await drawn('pink power')]
  expect(on.thick).toBe('3px')
  expect(off.thick).toBe('2px')
  expect(on.edge, 'the edge is not in the colour of what is behind it').not.toBe(on.behind)
  expect(on.word, 'the word is not in the colour of its own ground').not.toBe(on.ground)
  expect(on.lined).toBe('underline')
  expect(off.lined).toBe('none')
  // A switched-on promo pack says it the same way.
  await expect.poll(() => worded(page, PACKS)).toEqual(PACKS)
})

test('nothing in the filters moves when a tile is pressed, when the head of its group says so, or when a chip comes or goes', async ({ page }) => {
  await openPanel(page)
  // Each control's box, measured from the first tile, and where that tile is on the page. The
  // figures on the first tiles are short after the first click, the head of a group says what
  // was pressed in it, a chip comes above the list, and a number onto the button that shows the
  // filters: the tiles must not stand elsewhere for any of that. The filters beside the list scroll by
  // themselves, and the foot of the filters, with Reset, stays in the window while the filters are
  // scrolled: every look is taken with the page and the filters at their top, where the foot's
  // place says how tall what is above it is.
  const places = async () => {
    const { first, boxes } = await filtersFrame(page).evaluate(filters => {
      filters.scrollTop = 0
      window.scrollTo(0, 0)
      const first = filters.querySelector('button.tile').getBoundingClientRect()
      const boxes = Array.from(filters.querySelectorAll(
        'button.tile, button.step, .rng-fields input, button.pill, mat-form-field, .language-button, '
        + '.rulings-toggle, .fan-art-toggle, .dock button'))
        .map((el, index) => {
          const box = el.getBoundingClientRect()
          return [el.getAttribute('aria-label') || el.id || `${el.tagName.toLowerCase()} ${index}`,
            [box.left, box.top - first.top, box.width, box.height].join(' ')]
        })
      return { first: first.top, boxes }
    })
    // A tile's name says what it is set to, which a click changes: its box goes by what it is called.
    return { first, boxes: boxes.map(([name, box]) => `${called(name)} ${box}`) }
  }
  const before = await places()
  expect(before.boxes.length).toBeGreaterThan(65)
  expect(before.boxes.filter(box => box.startsWith('Reset all filters ')), 'the form\'s Reset is one of them').toHaveLength(1)

  const clicked = ['yellow power', 'fish', 'platform nest', LEFT]
  const tried = [...POWER_NAMES, ...FOODS, ...NEST_NAMES, ...BEAKS]
  for (const name of clicked) await tile(page, name).click()
  await expect.poll(() => pressed(page, tried)).toEqual(clicked)
  for (const [id, word] of [['power', 'yellow power'], ['food', 'fish'], ['nest', 'platform nest'], ['beak', 'left']] as [Group, string][])
    await expect(groupSays(page, id)).toHaveText(word)
  // Beside the list each of the four has its chip; in the list's place, where no chip is drawn, their number is on the button.
  if (beside(page)) await expect(setChips(page)).toHaveCount(4)
  else await expect(filtersButton(page).locator('.badge')).toHaveText('4')
  await expect.poll(() => figure(page, 'birds')).toBeLessThan(10)
  expect(await places()).toEqual(before)

  // Back by the chips where they are drawn beside the open filters, and by a click on each tile where they are not.
  if (beside(page)) for (const says of ['yellow power', 'fish', 'platform nest', 'beak facing left']) await setChip(page, says).click()
  else for (const name of [...clicked, 'fish']) await tile(page, name).click()
  await expect.poll(() => figure(page, 'birds')).toBe(BIRDS.length)
  await expect.poll(() => pressed(page, tried)).toEqual([])
  await expect(setChips(page)).toHaveCount(0)
  expect(await places()).toEqual(before)
})

// A tile that is set carries a word on the corner of its picture, which stands a little above the
// picture and past its side. The word needs room there: nothing else among the filters may lie
// over it, and it may not reach out of the form. And it takes no room of its own: every control
// stands where it stands when the tiles are drawn without their words. The form is wider than
// 412px inside at each of these widths of window, the last of which is the widest at which the
// filters stand in the list's place.
for (const width of [FILTERS_BESIDE - 1, 1000, 700, 500]) {
  test(`the word on a tile's corner has its room and moves nothing else among the filters, at ${width}px`, async ({ page }, testInfo) => {
    test.skip((testInfo.project.name === 'phone') !== (width < 600), 'the widths below 600px in the phone project, the others in the desktop project')
    await page.setViewportSize({ width, height: 844 })
    await openPanel(page)
    expect(await filtersForm(page).evaluate(form => form.clientWidth), 'the form\'s width inside').toBeGreaterThan(412)
    // A word in every group of tiles: the kinds, the expansions and the packs carry theirs from the start.
    for (const name of ['wetland birds', 'fish', 'seed', 'seed', 'platform nest', 'yellow power', LEFT]) await tile(page, name).click()
    const set = [...KINDS, 'wetland birds', 'seed', 'fish', 'platform nest', 'yellow power', LEFT, ...EXPANSIONS, ...PACKS]
    const every = [...KINDS, ...HABITATS, ...FOODS, ...NEST_NAMES, ...POWER_NAMES, ...BEAKS, ...EXPANSIONS, ...PACKS]
    await expect.poll(() => worded(page, every)).toEqual(set)

    // Each word, brought into view: whole inside the form, with nothing over its middle or over a point just inside one of its sides.
    const words = await filtersForm(page).evaluate(form => {
      const inside = form.getBoundingClientRect()
      const found: string[] = []
      const badges = Array.from(form.querySelectorAll('button.tile .tile-badge'))
      for (const badge of badges) {
        badge.scrollIntoView({ block: 'center', behavior: 'instant' })
        const box = badge.getBoundingClientRect()
        const name = badge.closest('button').getAttribute('aria-label')
        if (box.left < inside.left || box.right > inside.right)
          found.push(`${name}: its word reaches out of the form (${box.left} to ${box.right})`)
        // Its corners are round: the middle of each side is its own all the same.
        const [x0, y0] = [box.left + box.width / 2, box.top + box.height / 2]
        const points = [[x0, y0], [box.left + 1, y0], [box.right - 1, y0], [x0, box.top + 1], [x0, box.bottom - 1]]
        for (const [x, y] of points) {
          const hit = document.elementFromPoint(x, y)
          const over = hit ? `${hit.tagName}.${hit.className}` : 'nothing'
          if (hit !== badge && !badge.contains(hit)) found.push(`${name}: at ${Math.round(x)},${Math.round(y)} its word is under ${over}`)
        }
      }
      return { words: badges.length, found }
    })
    expect(words).toEqual({ words: set.length, found: [] })

    const places = () => filtersFrame(page).evaluate(filters => {
      const box = (el: Element) => {
        const { left, top, width: wide, height } = el.getBoundingClientRect()
        return [left, top + scrollY, wide, height].map(n => Math.round(n * 10) / 10).join(' ')
      }
      const others = Array.from(filters.querySelectorAll('button.tile, button.step, .rng-fields input, button.pill, mat-form-field, '
        + '.language-button, .rulings-toggle, .fan-art-toggle, .dock button'))
      return [`the filters ${box(filters)}`,
        ...others.map((el, index) => `${el.getAttribute('aria-label') || el.id || `${el.tagName.toLowerCase()} ${index}`} ${box(el)}`)]
    })
    const withWords = await places()
    expect(withWords.length).toBeGreaterThan(65)

    // The tiles without their words.
    await filtersForm(page).evaluate(form =>
      form.querySelectorAll<HTMLElement>('.tile-badge').forEach(badge => badge.style.display = 'none'))
    await expect.poll(() => worded(page, set)).toEqual([])
    expect(await places()).toEqual(withWords)
  })
}

// A player with two tiles in mind taps the second where it was when they looked. The tiles with
// the counts of the list stand above the others, and the figures on them are short after the first
// tap; the head of the group says what was tapped, and the row above the filters says how many
// filters are set. If any of that moved the tiles, the second tap, made at the place the tile had
// had, would set something else.
test('a second tap at the place a tile had when the first was made presses that tile', async ({ page }, testInfo) => {
  const tap = (at: { x: number, y: number }) =>
    testInfo.project.name === 'phone' ? page.touchscreen.tap(at.x, at.y) : page.mouse.click(at.x, at.y)
  const middle = async (name: string) => {
    const box = await tile(page, name).boundingBox()
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  }
  const pairs: [string, string, string, number][] = [
    ['yellow power', 'ground nest', '?power=yellow&nest=ground',
      BIRDS.filter(bird => colorOf(bird) === 'yellow' && bird['Nest type'] === 'ground').length],
    ['yellow power', 'pink power', '?power=pink,yellow', BIRDS.filter(bird => ['pink', 'yellow'].includes(colorOf(bird))).length],
    ['pink power', 'platform nest', '?power=pink&nest=platform',
      BIRDS.filter(bird => colorOf(bird) === 'pink' && bird['Nest type'] === 'platform').length],
  ]

  for (const [first, second, expected, birds] of pairs) {
    await openPanel(page)
    expect(await together(page, [first, second]), `"${first}" and "${second}" are in the window together`).toBe(true)
    const [here, there] = [await middle(first), await middle(second)]

    await tap(here)
    // The list is short now, and the tiles are drawn with their new figures.
    await expect.poll(() => pressed(page, POWER_NAMES)).toEqual([first])
    await expect.poll(() => figure(page, 'birds')).toBeLessThan(100)
    await tap(there)

    await expect.poll(() => address(page), `${first}, then where "${second}" was`).toBe(expected)
    await expect.poll(() => figure(page, 'birds')).toBe(birds)
  }
})

// A hand does not jump from one tile to the next: it moves the mouse across the tiles between
// them. While the groups were rows with a tooltip each, the tooltip of a row came up under the
// mouse and lay on the row below, and one that took the clicks where it lay was what the mouse
// arrived on: the second click did nothing. A tile has no tooltip, so nothing comes up on the way.
for (const [first, second, afterFirst, afterBoth, birds] of [
  ['ground nest', 'yellow power', '?nest=ground', '?power=yellow&nest=ground',
    BIRDS.filter(bird => colorOf(bird) === 'yellow' && bird['Nest type'] === 'ground').length],
  ['platform nest', 'pink power', '?nest=platform', '?power=pink&nest=platform',
    BIRDS.filter(bird => colorOf(bird) === 'pink' && bird['Nest type'] === 'platform').length],
  ['fish', 'ground nest', '?food=fish', '?food=fish&nest=ground',
    BIRDS.filter(bird => bird.Fish && bird['Nest type'] === 'ground').length],
] as [string, string, string, string, number][]) {
  test(`a mouse moved from "${first}" down to "${second}" presses both`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'a mouse, at 1280x800')
    const middle = async (name: string) => {
      const box = await tile(page, name).boundingBox()
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    }
    // In a straight line, 10px at a time, and the page draws twice between two steps: every tile on
    // the way hears the mouse, and whatever it would put up is up before the mouse has left it.
    const glide = async (from: { x: number, y: number }, to: { x: number, y: number }) => {
      const steps = Math.max(2, Math.round(Math.hypot(to.x - from.x, to.y - from.y) / 10))
      for (let step = 1; step <= steps; step++) {
        await page.mouse.move(from.x + (to.x - from.x) * step / steps, from.y + (to.y - from.y) * step / steps)
        await page.evaluate(() => new Promise(drawn => requestAnimationFrame(() => requestAnimationFrame(drawn))))
      }
    }
    await openPanel(page)
    expect(await together(page, [first, second]), `"${first}" and "${second}" are in the window together`).toBe(true)
    const [here, there] = [await middle(first), await middle(second)]
    expect(there.y, `"${second}" is below "${first}"`).toBeGreaterThan(here.y)

    await page.mouse.click(here.x, here.y)
    await expect.poll(() => address(page)).toBe(afterFirst)

    await glide(here, there)
    await expect(page.locator('mat-tooltip-component'), 'no tooltip has come up on the way').toHaveCount(0)
    await page.mouse.down()
    await page.mouse.up()

    await expect.poll(() => address(page)).toBe(afterBoth)
    await expect.poll(() => figure(page, 'birds')).toBe(birds)
  })
}

// The tiles with the counts of the list are the first two groups of the filters, above every other
// tile. Whatever the list holds, they take the same room, and so does the head of a group whatever
// it says, so no first click moves the tiles under it.
// (search-row-counts.spec.ts has the same at 640px and beside the list at 1280px.)
test('on a phone of any width the tiles stand where they stood, however short the list gets', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'the widths below 600px are tried once, in the phone project')
  test.setTimeout(180_000)
  const places = async () => (await filtersFrame(page).evaluate(filters =>
    Array.from(filters.querySelectorAll('button.tile, button.step')).map(el => {
      const box = el.getBoundingClientRect()
      return [el.getAttribute('aria-label'), `${box.left} ${box.top + scrollY}`]
    }))).map(([name, place]) => `${called(name)} ${place}`)
  // The two groups of tiles that carry a count: the same height under every list.
  const counts = () => Promise.all((['kind', 'habitat'] as Group[])
    .map(id => group(page, id).evaluate(el => el.getBoundingClientRect().height)))

  for (const width of [320, 360, 375, 390, 393, 412, 414, 430, 440, 480, 540, 599]) {
    await page.setViewportSize({ width, height: 844 })
    await openPanel(page)
    const [before, height] = [await places(), await counts()]
    // 39 tiles and the eleven steps of the eggs and of the food cost.
    expect(before.length, `${width}px`).toBe(50)

    for (const [name, id, word] of [['yellow power', 'power', 'yellow power'], ['brown power', 'power', 'brown power'],
      ['no nest', 'nest', 'no nest'], [LEFT, 'beak', 'left']] as [string, Group, string][]) {
      const full = await figure(page, 'birds')
      await tile(page, name).click()
      await expect.poll(() => figure(page, 'birds'), `${width}px, ${name}`).toBeLessThan(full)
      await expect(groupSays(page, id)).toHaveText(word)
      await expect(filtersButton(page).locator('.badge')).toHaveText('1')
      expect(await counts(), `${width}px, the tiles with the counts after a click on "${name}"`).toEqual(height)
      expect(await places(), `${width}px, the tiles after a click on "${name}"`).toEqual(before)
      // The way back with the filters open is a click on the tile that is on.
      await tile(page, name).click()
      await expect.poll(() => figure(page, 'birds')).toBe(full)
      await expect(groupSays(page, id)).toHaveText('any')
    }
    // No bird at all: the shortest figures there are.
    await tile(page, 'yellow power').click()
    await tile(page, 'no nest').click()
    await expect.poll(() => figure(page, 'birds')).toBe(0)
    expect(await counts(), `${width}px, the tiles with the counts over a list without a bird`).toEqual(height)
    expect(await places(), `${width}px, the tiles over a list without a bird`).toEqual(before)
  }
})

test('the keyboard reaches every tile: Tab moves to it, Space and Enter press it, and a chip that is removed hands the keyboard on', async ({ page }) => {
  await openPanel(page)
  const bonusCards = page.getByRole('combobox', { name: 'Search birds by applicable bonus cards' })
  // What the keyboard is on after each Tab, by what it is called.
  const stops: string[] = []
  const tab = async () => {
    await page.keyboard.press('Tab')
    const stop = called(await page.evaluate(() => document.activeElement.getAttribute('aria-label')
      || document.activeElement.getAttribute('role') || document.activeElement.tagName.toLowerCase()))
    stops.push(stop)
    // The list of bonus cards opens under its field; Escape puts it away, and Tab moves on.
    // Each key waits for what the step before it changed: an Escape that comes before the list is open
    // puts nothing away, and Tab then goes into the list.
    if (stop === 'Search birds by applicable bonus cards') {
      await expect(bonusCards).toHaveAttribute('aria-expanded', 'true')
      await page.keyboard.press('Escape')
      await expect(bonusCards).toHaveAttribute('aria-expanded', 'false')
    }
    return stop
  }

  // From the row with the count of cards the next stop is the first tile of the filters.
  await page.locator('app-search .found .row-reset').focus()
  await tab()
  await expect(tile(page, 'birds')).toBeFocused()
  // A ring shows where the keyboard is.
  expect(await tile(page, 'birds').evaluate(el => el.matches(':focus-visible'))).toBe(true)

  for (let i = 0; i < 40 && stops[stops.length - 1] !== 'brown power'; i++) await tab()
  await expect(tile(page, 'brown power')).toBeFocused()
  const scrolled = () => filtersFrame(page).evaluate(filters => `${window.scrollY} ${filters.scrollTop}`)
  const where = await scrolled()
  await page.keyboard.press('Space')
  await expect.poll(() => pressed(page, POWER_NAMES)).toEqual(['brown power'])
  expect(await scrolled(), 'Space pressed the tile and did not scroll the page or the filters').toBe(where)

  for (let i = 0; i < 4; i++) await tab()
  await expect(tile(page, 'yellow power')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect.poll(() => pressed(page, POWER_NAMES)).toEqual(['brown power', 'yellow power'])
  await expect.poll(() => figure(page, 'birds')).toBe(BIRDS.filter(bird => ['brown', 'yellow'].includes(colorOf(bird))).length)

  // On through the steps, the ranges, the beaks, the bonus cards and the language to the sets:
  // every tile and every step is a stop, in the order of the screen.
  for (let i = 0; i < 80 && stops[stops.length - 1] !== 'Birds of U.S.A. promo pack'; i++) await tab()
  const every = [...KINDS, ...HABITATS, ...FOODS, ...NEST_NAMES, ...POWER_NAMES, ...EGG_STEPS, ...COST_STEPS, ...BEAKS,
    ...EXPANSIONS, ...PACKS]
  expect(stops.filter(stop => every.includes(stop))).toEqual(every)
  await page.keyboard.press('Space')
  await expect(tile(page, 'Birds of U.S.A. promo pack')).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press('Space')
  await expect(tile(page, 'Birds of U.S.A. promo pack')).toHaveAttribute('aria-pressed', 'true')

  // The way back from the keyboard is the chips above the list. With the filters hidden they are
  // the next stop after the row with the count of cards. A chip is gone with its filter, and hands
  // the keyboard to the chip that stands in its place, or, with none left, to the button that
  // shows the filters.
  await closeFilters(page)
  await expect.poll(() => chipsSay(page)).toEqual(['brown power', 'yellow power'])
  await page.locator('app-search .found .row-reset').focus()
  await page.keyboard.press('Tab')
  await expect(setChip(page, 'brown power')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect.poll(() => chipsSay(page)).toEqual(['yellow power'])
  await expect(setChip(page, 'yellow power')).toBeFocused()
  await expect.poll(() => pressed(page, POWER_NAMES)).toEqual(['yellow power'])
  await page.keyboard.press('Enter')
  await expect(setChips(page)).toHaveCount(0)
  await expect(filtersButton(page)).toBeFocused()
  await expect.poll(() => pressed(page, POWER_NAMES)).toEqual([])
  await expect.poll(() => address(page)).toBe('')
})

test('a screen reader hears a named group of tiles under each heading, and "pressed" of the tiles that filter', async ({ page }) => {
  await openPanel(page)
  const groups: [string, string[]][] = [
    ['Power colour', POWER_NAMES],
    ['Food in the cost', FOODS],
    ['Nest', NEST_NAMES],
    ['Beak direction', BEAKS],
    ['Promo packs', PACKS],
  ]
  for (const [heading, names] of groups) {
    const region = page.getByRole('region', { name: heading, exact: true })
    await expect(region.getByRole('heading', { name: heading, exact: true })).toHaveCount(1)
    await expect(region.getByRole('button')).toHaveCount(names.length)
    for (const name of names) await expect(region.getByRole('button', { name: tileName(name) })).toHaveCount(1)
  }
  // The pictures are the tiles' own and say nothing a second time. The beak that points neither way has words in its picture's place.
  await expect(page.locator(`${TILES} img:not([alt=""])`)).toHaveCount(0)
  await expect(page.locator(`${TILES} img`)).toHaveCount(38)
  await expect(tile(page, NEITHER).locator('.tile-pic')).toHaveText('no side')

  // Five colours that all said "pressed" would ask to be switched off one by one, which is what a
  // click no longer does. In a group that shows everything nothing is pressed; the packs, each a
  // switch of its own, are pressed from the start, and say "on" in their names.
  const all = [...POWER_NAMES, ...FOODS, ...NEST_NAMES, ...BEAKS, ...PACKS]
  for (const name of [...POWER_NAMES, ...FOODS, ...NEST_NAMES, ...BEAKS])
    await expect(page.getByRole('button', { name, exact: true, pressed: false })).toHaveCount(1)
  for (const name of PACKS) await expect(page.getByRole('button', { name: `${name}, on`, exact: true, pressed: true })).toHaveCount(1)
  const pressedAreTheWorded = async () => JSON.stringify(await pressed(page, all)) === JSON.stringify(await worded(page, all))
  expect(await pressedAreTheWorded()).toBe(true)

  for (const name of ['yellow power', 'pink power', 'fish', LEFT, 'British Birds promo pack'])
    await tile(page, name).click()
  await expect.poll(() => pressed(page, [...POWER_NAMES, ...FOODS, ...BEAKS, ...PACKS])).toEqual(
    ['pink power', 'yellow power', 'fish', LEFT, ...PACKS.filter(name => name !== 'British Birds promo pack')])
  expect(await pressedAreTheWorded()).toBe(true)
  for (const name of ['yellow power', 'pink power', 'fish', LEFT])
    await expect(page.getByRole('button', { name: `${name}, on`, exact: true, pressed: true })).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'British Birds promo pack', exact: true, pressed: false })).toHaveCount(1)

  await tile(page, 'ground nest').click()
  await expect(page.getByRole('button', { name: 'ground nest, on', exact: true, pressed: true })).toHaveCount(1)
  for (const name of NEST_NAMES.filter(nest => nest !== 'ground nest'))
    await expect(page.getByRole('button', { name, exact: true, pressed: false })).toHaveCount(1)
  // The way back is a button with a name of its own, in a group of its own, apart from the "Clear" of the search fields.
  await showList(page)
  const set = page.getByRole('group', { name: 'What is set', exact: true })
  await expect(set.getByRole('button', { name: 'ground nest. Remove.', exact: true })).toHaveCount(1)
})

test('the address says the picked values the way it always said a row, and reload, Back and Forward keep them', async ({ page }) => {
  await openPanel(page)
  const everything = BIRDS.length
  const yellow = BIRDS.filter(bird => colorOf(bird) === 'yellow').length
  const ground = BIRDS.filter(bird => bird['Nest type'] === 'ground').length
  const both = BIRDS.filter(bird => colorOf(bird) === 'yellow' && bird['Nest type'] === 'ground').length
  expect(new Set([everything, yellow, both, ground]).size).toBe(4)

  await tile(page, 'yellow power').click()
  await expect.poll(() => address(page)).toBe('?power=yellow')
  await expect.poll(() => figure(page, 'birds')).toBe(yellow)
  await tile(page, 'ground nest').click()
  await expect.poll(() => address(page)).toBe('?power=yellow&nest=ground')
  await expect.poll(() => figure(page, 'birds')).toBe(both)
  await offByChip(page, 'yellow power')
  await expect.poll(() => address(page)).toBe('?nest=ground')
  await expect.poll(() => figure(page, 'birds')).toBe(ground)

  await page.reload()
  await expect(tiles(page).first()).toBeVisible()
  await expect.poll(() => address(page)).toBe('?nest=ground')
  await expect.poll(() => figure(page, 'birds')).toBe(ground)
  await openFilters(page)
  await expect.poll(() => pressed(page, NEST_NAMES)).toEqual(['ground nest'])
  await expect(groupSays(page, 'power')).toHaveText('any')

  // Each click was a step, and so was the chip.
  await page.goBack()
  await expect.poll(() => address(page)).toBe('?power=yellow&nest=ground')
  await expect.poll(() => figure(page, 'birds')).toBe(both)
  await expect.poll(() => pressed(page, POWER_NAMES)).toEqual(['yellow power'])
  await expect(groupSays(page, 'power')).toHaveText('yellow power')
  await page.goBack()
  await expect.poll(() => address(page)).toBe('?power=yellow')
  await expect.poll(() => figure(page, 'birds')).toBe(yellow)
  await expect(groupSays(page, 'nest')).toHaveText('any')
  await expect.poll(() => pressed(page, NEST_NAMES)).toEqual([])
  // The chips say the entry's filters as the tiles do.
  await showList(page)
  await expect.poll(() => chipsSay(page)).toEqual(['yellow power'])
  await page.goBack()
  await expect.poll(() => address(page)).toBe('')
  await expect.poll(() => figure(page, 'birds')).toBe(everything)
  await expect(setChips(page)).toHaveCount(0)
  await page.goForward()
  await page.goForward()
  await expect.poll(() => address(page)).toBe('?power=yellow&nest=ground')
  await expect.poll(() => figure(page, 'birds')).toBe(both)
  await expect.poll(() => chipsSay(page)).toEqual(['ground nest', 'yellow power'])
})

// Addresses written before the click changed, by the clicks of that time. Each must open the list
// it opened then, and the filters must say what that list is.
test.describe('an address from before', () => {
  test('that switched one colour off opens every bird but that colour, with the other four on', async ({ page }) => {
    const four = ['brown power', 'pink power', 'white power', 'teal power']
    await openPanel(page, './?power=brown,pink,white,teal')

    expect(await figure(page, 'birds')).toBe(BIRDS.filter(bird => colorOf(bird) !== 'yellow').length)
    await expect.poll(() => pressed(page, POWER_NAMES)).toEqual(four)
    await expect.poll(() => worded(page, POWER_NAMES)).toEqual(four)
    await expect(tile(page, 'yellow power')).toHaveAttribute('data-state', '0')
    await expect(groupSays(page, 'power')).toHaveText(four.join(', '))
    await expect.poll(() => address(page)).toBe('?power=brown,pink,white,teal')
    // A chip for each of the four, which is drawn with the list.
    await showList(page)
    await expect.poll(() => chipsSay(page)).toEqual(four)
    await openFilters(page)

    // A click on the one that is off adds it, which is everything, and the address is plain again.
    await tile(page, 'yellow power').click()
    await expect.poll(() => figure(page, 'birds')).toBe(BIRDS.length)
    await expect.poll(() => address(page)).toBe('')
    await expect.poll(() => pressed(page, POWER_NAMES)).toEqual([])
  })

  test('with several filters opens the same list as the same clicks made today', async ({ page, browser, baseURL }) => {
    const old = '?habitat=wetland&food=-seed,fish&power=brown,white&nest=cavity,ground,platform,wild,none&beak=left&promo=asia,ca,europe,nz,us'
    const expected = BIRDS.filter(bird => bird.Wetland && bird.Fish && ['brown', 'white'].includes(colorOf(bird))
      && bird['Nest type'] !== 'bowl' && ['L', 'LL', 'LR'].includes(bird['Beak direction']) && bird.Set !== 'promoUK'
      && !(bird as any).Seed)
    expect(expected.length).toBeGreaterThan(3)
    await openPanel(page, `./${old}`)

    expect(await figure(page, 'birds')).toBe(expected.length)
    await expect.poll(() => address(page)).toBe(old)
    await expect.poll(() => pressed(page, NEST_NAMES)).toEqual(NEST_NAMES.filter(name => name !== 'bowl nest'))
    await expect.poll(() => pressed(page, BEAKS)).toEqual([LEFT])
    await expect(page.getByRole('button', { name: 'seed excluded', exact: true })).toHaveCount(1)
    await expect.poll(() => pressed(page, [...HABITATS, ...FOODS, ...POWER_NAMES, ...PACKS])).toEqual(
      ['wetland birds', 'seed', 'fish', 'brown power', 'white power', ...PACKS.filter(name => name !== 'British Birds promo pack')])
    expect(await listedBirds(page)).toEqual(namesOf(expected))

    // The same view reached with today's clicks is written with the same words.
    const context = await browser.newContext({ ...test.info().project.use, baseURL, serviceWorkers: 'block' })
    await context.route(url => !url.href.startsWith(new URL(baseURL).origin), route => route.abort('blockedbyclient'))
    const today = await context.newPage()
    await openPanel(today)
    for (const name of ['wetland birds', 'fish', 'seed', 'seed', 'brown power', 'white power', 'cavity nest', 'ground nest',
      'platform nest', 'wild nest', 'no nest', LEFT, 'British Birds promo pack']) await tile(today, name).click()
    await expect.poll(() => address(today)).toBe(old)
    await context.close()
  })

  test('with no colour at all opens the list without a bird, as it did, and a click then shows that colour', async ({ page }) => {
    await openPanel(page, './?power=')

    expect(await figure(page, 'birds')).toBe(0)
    expect(await figure(page, 'bonus cards')).toBeGreaterThan(0)
    await expect.poll(() => pressed(page, POWER_NAMES)).toEqual([])
    // No colour is in the list. The filters have to say that it is the colours that leave the list
    // without a bird, at the head of their group, and a chip has to offer the way back, as for
    // every group that filters. Both are looked at, and the click after them is made whatever
    // they say.
    await expect.soft(groupSays(page, 'power'), 'the head of the colours\' group says that no colour is in the list').not.toHaveText('any')
    await showList(page)
    await expect.soft(setChips(page), 'a chip is the way back to every colour').not.toHaveCount(0)
    await openFilters(page)

    await tile(page, 'teal power').click()
    await expect.poll(() => figure(page, 'birds')).toBe(BIRDS.filter(bird => colorOf(bird) === 'teal').length)
    await expect.poll(() => address(page)).toBe('?power=teal')
  })

  test('with neither beak opens the birds whose beak points neither way', async ({ page }) => {
    await openPanel(page, './?beak=')

    expect(await figure(page, 'birds')).toBe(BIRDS.filter(bird => bird['Beak direction'] === 'N').length)
    await expect.poll(() => pressed(page, BEAKS)).toEqual([NEITHER])
    await expect.poll(() => worded(page, BEAKS)).toEqual([NEITHER])
    await expect(groupSays(page, 'beak')).toHaveText('Neither')
    await showList(page)
    await expect(setChip(page, NEITHER)).toBeVisible()
  })
})

// A first visit has the cookie question on the page, above the list: beside the filters in a wide
// window, and out of sight with the list while the filters stand in the list's place. Every tile
// here must take its own taps with the question still unanswered: a point at the middle of each
// belongs to that tile. So must every chip of what is set: the chips are drawn with the list,
// above the question.
test.describe('with the cookie question unanswered', () => {
  const question = (page: Page) => page.getByRole('region', { name: QUESTION })
  /** Two colours, two foods, a nest and a beak, and what the chip of each says, in the chips' order. */
  const CLICKED = ['yellow power', 'pink power', 'fish', 'seed', 'platform nest', LEFT]
  const SET = ['seed', 'fish', 'platform nest', 'pink power', 'yellow power', 'beak facing left']

  /** The controls among these whose middle would send a tap somewhere else. */
  const missed = (controls: Locator) => controls.evaluateAll(all => {
    const found: string[] = []
    let checked = 0
    for (const el of all) {
      el.scrollIntoView({ block: 'center', behavior: 'instant' })
      const box = el.getBoundingClientRect()
      const x = box.left + box.width / 2
      const y = box.top + box.height / 2
      const name = el.getAttribute('aria-label')
      checked++
      if (!box.width || !box.height) found.push(`${name}: no size`)
      else if (box.left < 0 || box.right > innerWidth) found.push(`${name}: reaches past the screen (${box.left} to ${box.right})`)
      else {
        const hit = document.elementFromPoint(x, y)
        if (!hit || !(el === hit || el.contains(hit)))
          found.push(`${name}: a tap at ${Math.round(x)},${Math.round(y)} lands on ${hit ? hit.tagName + '.' + hit.className : 'nothing'}`)
      }
    }
    return { checked, found }
  })

  async function everyTileTakesItsTaps(page: Page) {
    await page.goto('./')
    await expect(tiles(page).first()).toBeVisible()
    await expect(question(page)).toBeVisible()
    await openFilters(page)
    // Beside the filters the question stays in sight; in the list's place the filters stand where it was.
    if (beside(page)) await expect(question(page)).toBeVisible()
    else await expect(question(page)).toBeHidden()
    // 39 tiles, the six with the counts of the list among them.
    expect(await missed(page.locator(TILES)), 'as the filters open').toEqual({ checked: 39, found: [] })

    // The colours, the foods, the nests and the beaks all filtering, so that each of them has its chips.
    for (const name of CLICKED) await tile(page, name).click()
    await expect.poll(() => pressed(page, CLICKED)).toEqual(CLICKED)
    expect(await missed(page.locator(TILES)), 'with a tile on in each of them').toEqual({ checked: 39, found: [] })
    // The chips are drawn with the list, and the question is there with them: beside the filters,
    // or back with the list once the filters are hidden.
    await showList(page)
    await expect(question(page)).toBeVisible()
    await expect.poll(() => chipsSay(page)).toEqual(SET)
    expect(await missed(setChips(page)), 'with a chip for each filter that is set').toEqual({ checked: SET.length, found: [] })

    // And each of them does what it is there for, by a real click at its middle.
    for (const says of SET) {
      await setChip(page, says).click()
      await expect(setChip(page, says)).toHaveCount(0)
    }
    await expect.poll(() => pressed(page, [...POWER_NAMES, ...FOODS, ...NEST_NAMES, ...BEAKS])).toEqual([])
    await expect.poll(() => address(page)).toBe('')
    // The question is still there, unanswered.
    await expect(question(page)).toBeVisible()
    await expect(question(page)).toHaveCount(1)
  }

  test('every tile, and every chip of what is set, takes its own taps', async ({ page }) => {
    await everyTileTakesItsTaps(page)
  })

  test.describe('at 1000px wide', () => {
    test.use({ viewport: { width: 1000, height: 800 } })

    test('every tile, and every chip of what is set, takes its own taps', async ({ page }) => {
      await everyTileTakesItsTaps(page)
    })
  })

  // The widths at which the form's layout changed while it went by the window's width, some
  // between them, and those on either side of the one from which the filters stand beside the list,
  // where the form is 288px wide inside whatever the window.
  test('the same holds at every width from 320px to 1400px, and no chip lies over another control', async ({ page }) => {
    test.slow()
    await openPanel(page)
    for (const name of CLICKED) await tile(page, name).click()
    await expect.poll(() => pressed(page, CLICKED)).toEqual(CLICKED)

    for (const width of [320, 340, 360, 375, 390, 414, 460, 461, 480, 500, 540, 580, 599, 600, 620, 621, 660, 700, 768, 849,
      850, 900, 950, 1000, 1050, FILTERS_BESIDE - 1, FILTERS_BESIDE, 1100, 1280, 1400]) {
      await page.setViewportSize({ width, height: 800 })
      // The page follows the window in its next pass. A window that becomes too narrow for the filters
      // beside the list closes them: they are opened again.
      await page.evaluate(() => new Promise<void>(drawn => requestAnimationFrame(() => requestAnimationFrame(() => drawn()))))
      await openFilters(page)
      await atRest(page)
      expect(await missed(page.locator(TILES)), `the tiles at ${width}px`).toEqual({ checked: 39, found: [] })

      // The chips, where they are drawn: beside the open filters, and with the list in a narrower window.
      await showList(page)
      for (const says of SET) await expect(setChip(page, says), `the chip "${says}" at ${width}px`).toBeVisible()
      expect(await missed(setChips(page)), `the chips at ${width}px`).toEqual({ checked: SET.length, found: [] })
      // A chip never covers the middle of another control: of the row with the count, of the
      // question, or of the filters beside the list.
      const tags = await setChips(page).evaluateAll(chips => chips.map(chip => {
        const { left, right, top, bottom } = chip.getBoundingClientRect()
        return { left, right, top, bottom }
      }))
      const covered = await page.evaluate(tags => {
        const others = Array.from(document.querySelectorAll(
          'app-search .found > button, app-search .found h1, app-search app-consent button, app-search aside.filters button, '
          + 'app-search aside.filters input, app-search aside.filters mat-form-field'))
        return others.filter(el => {
          const box = el.getBoundingClientRect()
          const x = box.left + box.width / 2
          const y = box.top + box.height / 2
          return box.width > 0 && tags.some(tag => x >= tag.left && x <= tag.right && y >= tag.top && y <= tag.bottom)
        }).map(el => el.getAttribute('aria-label') || el.className)
      }, tags)
      expect(covered, `controls whose middle a chip covers at ${width}px`).toEqual([])
      await openFilters(page)
    }
  })
})
