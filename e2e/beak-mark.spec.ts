import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { BrowserContext, Locator, Page } from '@playwright/test'
import { ZONE, TODAY, answerOf, at, guess, openDaily, reveal } from './daily'
import { test, expect, closeFilters, drawsCard, expectPath, filtersOpen, firstPage, openFilters, searchBox, showList } from './fixtures'
import { setChip, tile } from './filter-controls'
import { FILTERS_BESIDE } from '../src/app/search/filters-beside'

// The beak mark of a bird's and a hummingbird's card: the printed card's direction, which is what
// the beak filter reads, whatever picture the card is painted with.
//
//   - One mark, the same element wherever a card draws one: the last thing of the card's left
//     column, directly under the eggs, small. (A hummingbird's card has no eggs: its mark stands
//     in the card's bottom margin.)
//   - The card of a bird's page always draws it. A card of the list draws it only while a beak
//     filter is on: a tile of the filters' group of the beaks is on (left, right or neither way),
//     however it came to be so, or the search was read as a sentence that set a beak. The card
//     the daily puzzle reveals never does.
//   - A bird that faces neither way has both icons, faint, under a stroke.
//
// No test here rests on a named bird having no historical plate: a card that shows a silhouette
// is had by a visitor who chose the silhouettes, and which cards have a plate is read from the
// index the site reads. The cards of the list are found by what a visitor finds them by, a button
// named after the card, and the filters' tiles by what they are called.

interface Card { id: number, 'Common name': string, 'Scientific name': string, 'Beak direction': string, 'Egg limit'?: number }
const data = (file: string) => JSON.parse(readFileSync(join(__dirname, '..', 'src', 'assets', 'data', file), 'utf8'))
const BIRDS: Card[] = data('master.json')
const HUMMINGBIRDS: Card[] = data('hummingbirds.json')
/** The cards that have a historical plate, from the index the site reads. */
const WITH_PLATE: Record<string, boolean> = data('extra-assets.json').plates
const BY_SCIENTIFIC = new Map([...BIRDS, ...HUMMINGBIRDS].map(card => [card['Scientific name'], card]))

const LEFT = 'beak_pointing_left'
const RIGHT = 'beak_pointing_right'
/** What a card's mark shows, by the mark of the printed card's direction in the card data. */
const SHOWN: Record<string, string[]> = { L: [LEFT], LL: [LEFT], LR: [LEFT, RIGHT], N: [LEFT, RIGHT], R: [RIGHT] }
const facesLeft = (card: Card) => ['L', 'LL', 'LR'].includes(card['Beak direction'])
const facesRight = (card: Card) => ['R', 'LR'].includes(card['Beak direction'])
const facesNeither = (card: Card) => card['Beak direction'] === 'N'

// The share of a card's height that the mark's picture has on a card of the list: 2.7%, which is
// what the page's mark, a picture of 16px, had of the page's card at 1280x800 when the size was
// settled (592.8px high). The page's card is 624px high there since, of which 16px are 2.56%.
const SHARE = 0.027

/** A visitor with what the browser keeps of their choices: nothing, which is a first visit too, or a display they chose. */
async function returning(context: BrowserContext, baseURL: string, kept: Record<string, string> = {}) {
  const { hostname } = new URL(baseURL)
  await context.addCookies(Object.entries(kept)
    .map(([name, value]) => ({ name, value, domain: hostname, path: '/wingsearch' })))
}
/** Such a visitor, by what they chose for "Bird display": nothing, which is the plates, or the silhouettes. */
const VISITORS = [['who chose nothing', {}], ['who chose the silhouettes', { assetPack: 'silhouette' }]] as const

/**
 * The bird and hummingbird cards of the list: each is a button named after its card. By the
 * attributes and not by what a screen reader is told, so that the list behind an open page is found too.
 */
const listCards = (page: Page) => page.locator('[role="button"][aria-label]').filter({ has: page.locator('app-bird-card, app-hummingbird-card') })
/** The card of the list with this name. */
const listCard = (page: Page, card: Card) => page.locator(`[role="button"][aria-label="${card['Common name'].replace(/["\\]/g, '\\$&')}"]`)
  .filter({ has: page.locator('app-bird-card, app-hummingbird-card') })
/** A button by the name a screen reader gives it. */
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
/** The three tiles of the filters' group of the beaks, by what each is called, and the filters' own Reset. */
const [LEFT_TILE, RIGHT_TILE, NEITHER_TILE, RESET] = ['beak pointing left', 'beak pointing right', 'Beak direction: Neither', 'Reset all filters']
/** What the chip above the list says of a beak that is set. */
const BEAK_CHIP = { [LEFT_TILE]: 'beak facing left', [RIGHT_TILE]: 'beak facing right', [NEITHER_TILE]: NEITHER_TILE }
/** The chip of a phrase that a search read as a sentence. */
const chip = (page: Page, label: string) => page.getByRole('button', { name: `Filter understood: ${label}. Remove.`, exact: true })
/** The card of the page that is open. */
const pageCard = (page: Page) => page.getByRole('dialog').locator('app-bird-card, app-hummingbird-card')

interface Seen { name: string, scientific: string, picture: string | null, marks: number, shows: string[], neither: boolean, title: string | null }
/**
 * Every bird and hummingbird card of the list, in the list's order: the picture it is painted with,
 * if it is painted yet, and what it draws of a beak mark.
 */
const seen = (page: Page): Promise<Seen[]> => listCards(page).evaluateAll(cards => cards.map(card => {
  const marks = [...card.querySelectorAll('.beak')]
  return {
    name: card.getAttribute('aria-label'),
    scientific: card.querySelector('.scientific').textContent.trim(),
    picture: /assets\/cards\/(birds[^/]*)\//.exec(card.querySelector<HTMLElement>('.content-wrapper').style.backgroundImage)?.[1] ?? null,
    marks: marks.length,
    shows: marks.flatMap(mark => [...mark.querySelectorAll('img')].map(img => img.getAttribute('alt'))),
    neither: marks.some(mark => mark.classList.contains('neither')),
    title: marks[0]?.getAttribute('title') ?? null,
  }
}))

/** The cards of the list that do not draw exactly the mark of their printed direction, each with what it draws. */
const wrong = (cards: Seen[]) => cards
  .filter(card => {
    const printed = BY_SCIENTIFIC.get(card.scientific)
    return card.marks !== 1 || card.shows.join() !== SHOWN[printed['Beak direction']].join()
      || card.neither !== facesNeither(printed) || card.title !== 'Beak direction'
  })
  .map(card => `${card.name}: ${card.marks} mark(s) showing [${card.shows}]${card.neither ? ', struck through' : ''}, title ${card.title}`)

/** The list has drawn `count` cards and more: waited for, because a list is drawn a pass after what changed it. */
const drawn = (page: Page, count = 18) => expect.poll(() => listCards(page).count(), 'bird and hummingbird cards in the list')
  .toBeGreaterThanOrEqual(count)

/** Scrolls to the list's end, which brings its next cards, and waits for them. */
async function grow(page: Page) {
  const before = await listCards(page).count()
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await expect.poll(() => listCards(page).count(), 'cards in the list after a scroll to its end').toBeGreaterThan(before)
}

/**
 * Presses a tile of the beaks, or the filters' Reset, and brings the list back into sight: in a
 * window in which the filters do not stand beside the list, the open filters stand in the list's
 * place, where the list is not drawn and takes no cards. A tile's name says what it is set to, so
 * a tile is found by what it is called (`tile` of filter-controls.ts).
 */
async function pressInFilters(page: Page, name: string) {
  await openFilters(page)
  await (name === RESET ? button(page, RESET) : tile(page, name)).click()
  await showList(page)
}

/** The page's pass has been: for a press that must change nothing in the list. */
const passed = (page: Page) => page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))

// ---- 1. No filter: no card of the list has a mark ----

for (const [who, kept] of VISITORS) {
  test(`with no beak filter no card of the list draws a beak mark, for a visitor ${who}`, async ({ page, context, baseURL }) => {
    await returning(context, baseURL, kept)
    await page.goto('./')
    await drawn(page)
    let cards = await seen(page)
    // Each card is looked at where it is painted, so that a card with a plate is known as one.
    for (const card of await listCards(page).all()) {
      await card.scrollIntoViewIfNeeded()
      await expect(card.locator('.content-wrapper')).toHaveAttribute('style', /assets\/cards\/birds/)
    }
    cards = await seen(page)
    const plates = cards.filter(card => card.picture === 'birds-plates').length
    if ('assetPack' in kept) expect(plates, 'cards painted with a plate for a visitor who chose the silhouettes').toBe(0)
    else expect(plates, 'cards of the first screen that are painted with a plate').toBeGreaterThan(3)
    expect(cards.filter(card => card.marks).map(card => card.name), 'cards that draw a beak mark with no filter on').toEqual([])

    // The cards a scroll brings have none either.
    await grow(page)
    await grow(page)
    cards = await seen(page)
    expect(cards.length).toBeGreaterThan(36)
    expect(cards.filter(card => card.marks).map(card => card.name), 'cards that draw a beak mark after the list grew').toEqual([])

    // And no hummingbird's card.
    await page.goto('./?kind=hummingbird')
    await drawn(page)
    cards = await seen(page)
    expect(cards.every(card => BY_SCIENTIFIC.get(card.scientific).id >= 2000), 'a list of hummingbirds').toBe(true)
    expect(cards.filter(card => card.marks).map(card => card.name), 'hummingbird cards that draw a beak mark with no filter on').toEqual([])
  })
}

// ---- 2. A beak filter on: every card has its mark ----

/** The ways a beak filter comes to be on, each with the cards it lists. */
const WAYS: { way: string, on: (page: Page) => Promise<void>, lists: (card: Card) => boolean }[] = [
  {
    way: 'the left beak alone, by its tile',
    on: async page => { await page.goto('./'); await drawn(page); await pressInFilters(page, LEFT_TILE) },
    lists: facesLeft,
  },
  {
    way: 'the right beak alone, by its tile',
    on: async page => { await page.goto('./'); await drawn(page); await pressInFilters(page, RIGHT_TILE) },
    lists: facesRight,
  },
  {
    way: 'neither beak, by its tile',
    on: async page => { await page.goto('./'); await drawn(page); await pressInFilters(page, NEITHER_TILE) },
    lists: facesNeither,
  },
  { way: 'the address of a view with the left beak', on: page => page.goto('./?beak=left').then(() => {}), lists: facesLeft },
  { way: 'the address of a view with the right beak', on: page => page.goto('./?beak=right').then(() => {}), lists: facesRight },
  { way: 'the address of a view with neither beak', on: page => page.goto('./?beak=').then(() => {}), lists: facesNeither },
  {
    way: 'a search that is read as a sentence',
    on: async page => {
      await page.goto('./')
      await drawn(page)
      await searchBox(page).fill('birds facing left')
      await expect(chip(page, 'beak facing left')).toBeVisible()
    },
    lists: facesLeft,
  },
]

for (const { way, on, lists } of WAYS) {
  for (const [who, kept] of VISITORS) {
    test(`with a beak filter on (${way}) every card of the list draws the mark of its printed direction, `
      + `for a visitor ${who}`, async ({ page, context, baseURL }) => {
      await returning(context, baseURL, kept)
      await on(page)
      // The list of the filter, waited for: a list is drawn a pass after the press that changed it. Not by
      // its first card, which can be the first card of the list before (the first bird of all faces left).
      await expect.poll(async () => (await seen(page)).filter(card => !lists(BY_SCIENTIFIC.get(card.scientific))).map(card => card.name),
        'cards the filter does not list').toEqual([])
      await expect(listCards(page).first()).toHaveAttribute('aria-label', BIRDS.filter(lists)[0]['Common name'])
      await drawn(page, Math.min(18, BIRDS.filter(lists).length))
      await everyMark(page, 'cards of the list without the mark of their printed direction')
      let cards = await seen(page)

      // The cards a scroll brings draw it too, painted or not.
      if (BIRDS.filter(lists).length > 18) {
        await grow(page)
        cards = await seen(page)
        expect(cards.length).toBeGreaterThan(18)
        expect(wrong(cards), 'cards of the grown list without the mark of their printed direction').toEqual([])
      }
      // With a plate and with a silhouette alike: which of the two a card is painted with is read from the card.
      for (const card of (await listCards(page).all()).slice(0, 12)) {
        await card.scrollIntoViewIfNeeded()
        await expect(card.locator('.content-wrapper')).toHaveAttribute('style', /assets\/cards\/birds/)
      }
      cards = (await seen(page)).filter(card => card.picture)
      const [plates, silhouettes] = [cards.filter(card => card.picture === 'birds-plates'), cards.filter(card => card.picture === 'birds')]
      if ('assetPack' in kept) expect(plates.length, 'cards painted with a plate for a visitor who chose the silhouettes').toBe(0)
      else expect(plates.length, 'cards that are painted with a plate').toBeGreaterThan(0)
      expect(plates.length + silhouettes.length).toBe(cards.length)
      expect(wrong(cards), 'painted cards without the mark of their printed direction').toEqual([])
    })
  }
}

// A card of the list asks for its bird's picture when it comes near the screen (near-screen.ts), and
// until then it is whole but for its bird: its mark does not wait for the picture.
test('a card of the list that waits for its picture draws its beak mark all the same', async ({ page, context, baseURL, isMobile }) => {
  await returning(context, baseURL)
  // A window in which some cards of the list's first page are far from the screen.
  if (!isMobile) await page.setViewportSize({ width: 1280, height: 450 })
  await page.goto('./?beak=left')
  await drawn(page)
  await everyMark(page, 'marks with the left beak on')
  await page.waitForLoadState('networkidle')
  const cards = await seen(page)
  const waiting = cards.filter(card => !card.picture)
  expect(cards.filter(card => card.picture).length, 'cards that are painted').toBeGreaterThan(0)
  expect(waiting.length, 'cards that wait for their picture').toBeGreaterThan(2)
  expect(wrong(waiting), 'cards that wait for their picture without the mark of their printed direction').toEqual([])
})

test('a hummingbird\'s card of the list draws its mark while a beak filter is on, with a plate and with a silhouette',
  async ({ page, context, baseURL }) => {
    for (const [who, kept] of VISITORS) {
      await context.clearCookies()
      await returning(context, baseURL, kept)
      for (const [side, lists] of [['left', facesLeft], ['right', facesRight]] as const) {
        await page.goto(`./?kind=hummingbird&beak=${side}`)
        const listed = HUMMINGBIRDS.filter(lists)
        await expect(listCards(page)).toHaveCount(Math.min(firstPage(page), listed.length))
        for (const card of await listCards(page).all()) {
          await card.scrollIntoViewIfNeeded()
          await expect(card.locator('.content-wrapper')).toHaveAttribute('style', /assets\/cards\/birds/)
        }
        const cards = await seen(page)
        expect(wrong(cards), `hummingbird cards that face ${side} without their mark, for a visitor ${who}`).toEqual([])
        const plates = cards.filter(card => card.picture === 'birds-plates').length
        if ('assetPack' in kept) expect(plates).toBe(0)
        else if (listed.slice(0, 18).some(card => WITH_PLATE[card.id])) expect(plates).toBeGreaterThan(0)
      }
    }
  })

test('a card with two birds that face left shows one beak, a card that faces both ways both, '
  + 'and a card that faces neither way both, faint, under a stroke that can be seen', async ({ page, context, baseURL }) => {
  await returning(context, baseURL, { assetPack: 'silhouette' })
  const twice = BIRDS.find(card => card['Beak direction'] === 'LL')
  const both = BIRDS.find(card => card['Beak direction'] === 'LR')
  const neither = BIRDS.find(facesNeither)
  for (const [card, beak] of [[twice, 'left'], [both, 'left'], [both, 'right'], [neither, '']] as const) {
    await page.goto(`./?find=${encodeURIComponent(card['Scientific name'])}&beak=${beak}`)
    const mark = listCard(page, card).locator('.beak')
    await expect(mark).toHaveCount(1)
    await expect(mark.locator('img')).toHaveCount(SHOWN[card['Beak direction']].length)
    expect(await mark.locator('img').evaluateAll(icons => icons.map(icon => icon.getAttribute('alt')))).toEqual(SHOWN[card['Beak direction']])
    if (card !== neither) {
      await expect(mark).not.toHaveClass(/neither/)
      expect(await mark.locator('img').first().evaluate(icon => Number(getComputedStyle(icon).opacity)), 'an icon that is not faded').toBe(1)
      continue
    }
    await expect(mark).toHaveClass(/neither/)
    const look = await mark.evaluate(el => {
      const icons = el.querySelector('.icons')
      const stroke = getComputedStyle(icons, '::after')
      const box = icons.getBoundingClientRect()
      const pictures = [...el.querySelectorAll('img')].map(icon => icon.getBoundingClientRect())
      return {
        mark: Number(getComputedStyle(el).opacity) * Number(getComputedStyle(icons).opacity),
        icons: [...el.querySelectorAll('img')].map(icon => Number(getComputedStyle(icon).opacity)),
        stroke: parseFloat(stroke.borderTopWidth),
        strokeStyle: stroke.borderTopStyle,
        // Where the stroke's middle is from the top of the icons, as a share of their height.
        strokeAt: (parseFloat(stroke.top) + parseFloat(stroke.marginTop) + parseFloat(stroke.borderTopWidth) / 2) / box.height,
        iconsTop: Math.min(...pictures.map(picture => picture.top)) - box.top,
        iconsBottom: Math.max(...pictures.map(picture => picture.bottom)) - box.bottom,
      }
    })
    expect(look.strokeStyle).toBe('solid')
    expect(look.stroke, 'the stroke through the icons, in px').toBeGreaterThanOrEqual(2)
    expect(look.mark, 'the stroke is not faded with the icons').toBe(1)
    for (const icon of look.icons) expect(icon, 'an icon is faded').toBeLessThan(0.6)
    // The stroke goes through the middle of the icons: the box it is laid out in is the icons' own.
    expect(Math.abs(look.iconsTop), 'the icons\' top from the top of their box').toBeLessThan(0.5)
    expect(Math.abs(look.iconsBottom), 'the icons\' bottom from the bottom of their box').toBeLessThan(0.5)
    expect(look.strokeAt, 'the middle of the stroke, as a share of the icons\' height').toBeCloseTo(0.5, 1)
  }
})

// ---- 3. The filter cleared: the marks are gone, with no reload ----

/** No card of the list draws a mark. */
const noMarks = (page: Page, why: string) => expect.poll(async () => (await seen(page)).filter(card => card.marks).map(card => card.name), why).toEqual([])
/** Every card of the list draws its mark. */
const everyMark = (page: Page, why: string) => expect.poll(async () => {
  const cards = await seen(page)
  return cards.length ? wrong(cards) : ['no card']
}, why).toEqual([])

test('the marks go when the filter is cleared and come back when it is pressed on again, with no reload: '
  + 'by a second press on the tile, by "Reset" and by the filter\'s chip above the list', async ({ page, context, baseURL }) => {
  await returning(context, baseURL)
  await page.goto('./')
  await drawn(page)
  // A mark on the page itself: a reload would take it away.
  await page.evaluate(() => { (window as unknown as { sameVisit: boolean }).sameVisit = true })
  await noMarks(page, 'marks before a filter is on')

  // Each press is made in the filters, and the list is looked at where it is drawn: beside the
  // filters in a wide window, and in a narrower one once the filters are closed again.
  await pressInFilters(page, LEFT_TILE)
  await everyMark(page, 'marks with the left beak on')
  await grow(page)
  await everyMark(page, 'marks with the left beak on, on a list that has grown')
  // A second press on the tile that is on takes its filter off.
  await pressInFilters(page, LEFT_TILE)
  await noMarks(page, 'marks after a second press on the tile took the filter off')
  expect((await seen(page)).length).toBeGreaterThanOrEqual(18)

  await pressInFilters(page, RIGHT_TILE)
  await everyMark(page, 'marks with the right beak on')
  await pressInFilters(page, RESET)
  await noMarks(page, 'marks after Reset')

  // Neither way, by its own tile, and off again by the chip the filter has above the list.
  await pressInFilters(page, NEITHER_TILE)
  await expect(listCards(page).first()).toHaveAttribute('aria-label', BIRDS.filter(facesNeither)[0]['Common name'])
  await everyMark(page, 'marks with neither beak on')
  await page.evaluate(() => window.scrollTo(0, 0))
  await setChip(page, BEAK_CHIP[NEITHER_TILE]).click()
  await expect(setChip(page, BEAK_CHIP[NEITHER_TILE])).toHaveCount(0)
  await noMarks(page, 'marks after the filter\'s chip took the filter off')
  expect(await page.evaluate(() => (window as unknown as { sameVisit: boolean }).sameVisit), 'the page was not loaded again').toBe(true)
})

test('the marks go when the chip of a sentence\'s beak is removed and when "Back" leads to a view without the filter, with no reload',
  async ({ page, context, baseURL }) => {
    await returning(context, baseURL)
    await page.goto('./')
    await drawn(page)
    await page.evaluate(() => { (window as unknown as { sameVisit: boolean }).sameVisit = true })

    // A sentence: no tile of the filters is set by it, and the chip says what was read.
    await searchBox(page).fill('wetland birds facing right')
    await expect(chip(page, 'beak facing right')).toBeVisible()
    await everyMark(page, 'marks with a sentence that sets a beak')
    expect(new URL(page.url()).searchParams.has('beak'), 'the sentence sets no control of the filters').toBe(false)
    await chip(page, 'beak facing right').click()
    await expect(chip(page, 'beak facing right')).toHaveCount(0)
    await noMarks(page, 'marks after the chip of the beak was removed')
    // A sentence without a beak draws none.
    await searchBox(page).fill('cheap wetland birds that tuck cards')
    await expect(chip(page, 'Wetland')).toBeVisible()
    await drawn(page, 1)
    await noMarks(page, 'marks with a sentence that sets no beak')
    await searchBox(page).fill('')
    await drawn(page)

    // The row, and "Back" to the view before it; "Forward" brings the filter and the marks again.
    await pressInFilters(page, LEFT_TILE)
    await everyMark(page, 'marks with the left beak on')
    await expect.poll(() => new URL(page.url()).searchParams.get('beak')).toBe('left')
    await page.goBack()
    await expect.poll(() => new URL(page.url()).searchParams.has('beak')).toBe(false)
    await noMarks(page, 'marks after Back to the view without the filter')
    await page.goForward()
    await expect.poll(() => new URL(page.url()).searchParams.get('beak')).toBe('left')
    await everyMark(page, 'marks after Forward to the view with the filter')
    expect(await page.evaluate(() => (window as unknown as { sameVisit: boolean }).sameVisit), 'the page was not loaded again').toBe(true)
  })

// ---- 4. Place and size in the list ----

interface Box { left: number, right: number, top: number, bottom: number }
interface Places {
  card: Box, column: Box, power: Box, wingspan: Box[], nest: Box | null, points: Box | null, eggs: Box[], icons: Box[],
  marks: number, last: boolean, beside: boolean
}
/** Where a card's mark and what stands round it are, from the card's own top left corner. */
const places = (card: Locator): Promise<Places> => card.evaluate(root => {
  const wrapper = root.querySelector('.content-wrapper').getBoundingClientRect()
  const box = (el: Element): Box => {
    const { left, right, top, bottom } = el.getBoundingClientRect()
    return { left: left - wrapper.left, right: right - wrapper.left, top: top - wrapper.top, bottom: bottom - wrapper.top }
  }
  const all = (selector: string) => [...root.querySelectorAll(selector)].map(box)
  const column = root.querySelector('.left-column')
  const mark = root.querySelector('.beak')
  return {
    card: box(root.querySelector('.content-wrapper')),
    column: box(column),
    power: box(root.querySelector('.power-row')),
    wingspan: all('.wingspan-value, .wingspan-icon'),
    nest: root.querySelector('picture.nest img') ? box(root.querySelector('picture.nest img')) : null,
    points: root.querySelector('.points') ? box(root.querySelector('.points')) : null,
    eggs: all('.egg img'),
    icons: all('.beak img'),
    marks: root.querySelectorAll('.beak').length,
    last: !!mark && column.lastElementChild === mark,
    beside: !!mark && mark.classList.contains('beside'),
  }
})
const around = (boxes: Box[]): Box => ({
  left: Math.min(...boxes.map(box => box.left)), right: Math.max(...boxes.map(box => box.right)),
  top: Math.min(...boxes.map(box => box.top)), bottom: Math.max(...boxes.map(box => box.bottom)),
})
const touch = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

/** A bird with this many eggs that faces left or right, with a plate. */
const withEggs = (eggs: number) => BIRDS.find(card => card['Egg limit'] === eggs && ['L', 'R'].includes(card['Beak direction']) && WITH_PLATE[card.id])

for (const eggs of [0, 1, 2, 3, 4, 5, 6]) {
  test(`a card of the list with ${eggs} egg(s) draws its mark ${eggs > 4 ? 'beside the last row of eggs' : eggs ? 'under the eggs' : 'under its points'}, `
    + 'small, clear of everything else on the card, and in the same place with a plate and with a silhouette',
  async ({ page, context, baseURL }) => {
    const bird = withEggs(eggs)
    expect(bird, `a bird with ${eggs} egg(s) that has a plate`).toBeTruthy()
    const found: Record<string, Places[]> = {}
    for (const [who, kept] of VISITORS) {
      await context.clearCookies()
      await returning(context, baseURL, kept)
      await page.goto(`./?find=${encodeURIComponent(bird['Scientific name'])}&beak=${facesLeft(bird) ? 'left' : 'right'}`)
      const card = listCard(page, bird)
      await expect(card.locator('.content-wrapper')).toHaveAttribute('style',
        new RegExp(`assets/cards/${'assetPack' in kept ? 'birds' : 'birds-plates'}/${bird.id}\\.webp`))
      await expect(card.locator('.beak img')).toHaveCount(1)
      await page.evaluate(() => document.fonts.ready)
      // The list as the page opens. In a window in which the filters stand open beside the list
      // then, the list has fewer cards across and its cards are another size than across the
      // page: there the card is looked at once more with the filters hidden.
      for (const list of await filtersOpen(page) ? ['beside the open filters', 'across the page'] : ['as the page opens']) {
        if (list === 'across the page') {
          const beside = (await places(card)).card.right
          await closeFilters(page)
          await expect.poll(async () => (await places(card)).card.right, 'the card\'s width once the filters are hidden').not.toBe(beside)
        }
        const at = await places(card)
        ;(found[list] ??= []).push(at)
        const [icons, height] = [around(at.icons), at.card.bottom - at.card.top]
        const where = `the mark on the card of the ${bird['Common name']}, for a visitor ${who}, with the list ${list}`

        expect(at.marks, `${where}: marks`).toBe(1)
        expect(at.last, `${where} is the last thing of the left column`).toBe(true)
        expect(at.eggs.length).toBe(eggs)
        // Small: the share of the card's height that the page's mark has of the page's card.
        expect(Math.abs(icons.bottom - icons.top - SHARE * height), `${where}: its height against ${SHARE * 100}% of the card's`).toBeLessThan(0.5)
        expect(icons.right - icons.left, `${where}: its width`).toBeCloseTo(icons.bottom - icons.top, 1)
        // Clear of the eggs, the nest, the points, the wingspan and the power band.
        for (const egg of at.eggs) expect(touch(icons, egg), `${where} sits on an egg`).toBe(false)
        if (at.nest) expect(touch(icons, at.nest), `${where} sits on the nest`).toBe(false)
        expect(at.points, `${where}: the card's points`).toBeTruthy()
        expect(touch(icons, at.points), `${where} sits on the points`).toBe(false)
        for (const part of at.wingspan) expect(touch(icons, part), `${where} sits on the wingspan`).toBe(false)
        expect(icons.bottom, `${where} reaches into the power band`).toBeLessThanOrEqual(at.power.top + 0.5)
        expect(icons.top, `${where} stands above the middle row`).toBeGreaterThan(at.column.top)

        if (eggs > 4) {
          // Three rows of eggs fill the column: the mark stands right of it, level with the last row.
          const row = around(at.eggs.slice(-(eggs - 4)))
          expect(at.beside, `${where} is marked as standing beside the eggs`).toBe(true)
          expect(icons.left, `${where} stands right of the left column`).toBeGreaterThanOrEqual(at.column.right)
          expect(icons.left - at.column.right, `${where}: how far right of the column, as a share of the card's width`)
            .toBeLessThan(0.05 * (at.card.right - at.card.left))
          expect(icons.bottom, `${where} stands on the line of the last row of eggs`).toBeCloseTo(row.bottom, 0)
          expect(icons.top, `${where} stands level with the last row of eggs`).toBeGreaterThanOrEqual(row.top - 0.5)
        } else {
          // In the column, under the last row of eggs (under the points on a bird without an egg), and close to it.
          expect(icons.left, `${where} begins in the left column`).toBeGreaterThanOrEqual(at.column.left - 0.5)
          expect(icons.right, `${where} ends in the left column`).toBeLessThanOrEqual(at.column.right + 0.5)
          if (eggs) {
            const lowest = Math.max(...at.eggs.map(egg => egg.bottom))
            expect(icons.top, `${where} stands under the eggs`).toBeGreaterThan(lowest)
            expect(icons.top - lowest, `${where}: how far under the eggs, as a share of the card's height`).toBeLessThan(0.03 * height)
          } else {
            expect(icons.top, `${where} stands under the points`).toBeGreaterThanOrEqual(at.points.bottom)
            expect(icons.top - at.points.bottom, `${where}: how far under the points, as a share of the card's height`).toBeLessThan(0.03 * height)
          }
        }
      }
    }
    // The same box with a plate and with a silhouette.
    for (const [list, both] of Object.entries(found)) {
      const [plate, silhouette] = both.map(at => around(at.icons))
      for (const edge of ['left', 'right', 'top', 'bottom'] as const)
        expect(Math.abs(plate[edge] - silhouette[edge]), `the mark's ${edge} edge with a plate and with a silhouette, with the list ${list}`).toBeLessThan(0.5)
    }
  })
}

// The tallest cards of a list with more than one column. Under three rows of eggs the mark would
// have its room there, to half a pixel: with two columns in a window 473 to 494px wide, and beside
// the open filters in one of 1323 to 1399px. It stands beside the eggs all the same, as on every
// card of such a list, so that its place does not change inside one step of the grid. The test
// holds both: where the mark stands, and that it would have ended at the band's top or above it
// under the eggs, which it reads with the mark's class for the place beside the eggs taken off.
for (const [width, height, list] of [[494, 800, 'two cards across'], [1399, 800, 'four cards across, beside the open filters']] as const) {
  test(`on the tallest cards of a list with more than one column (${list}, in a window ${width}px wide) the mark of a bird with six eggs `
    + 'stands beside the eggs, though it would have its room under them', async ({ page, context, baseURL, isMobile }) => {
    test.skip(isMobile !== (width < 600), 'the narrow window in the phone project, the wide one in the desktop project')
    await returning(context, baseURL)
    await page.setViewportSize({ width, height })
    const bird = withEggs(6)
    await page.goto(`./?find=${encodeURIComponent(bird['Scientific name'])}&beak=${facesLeft(bird) ? 'left' : 'right'}`)
    const card = listCard(page, bird)
    await expect(card.locator('.beak img')).toHaveCount(1)
    await page.evaluate(() => document.fonts.ready)
    // The list is the one the test is about: its cards across, and the filters beside it or not.
    expect(await filtersOpen(page), 'the filters stand open beside the list').toBe(width >= FILTERS_BESIDE)
    expect(await page.locator('.card-grid').evaluate(grid => getComputedStyle(grid).gridTemplateColumns.split(' ').length), 'cards across the list')
      .toBe(width >= FILTERS_BESIDE ? 4 : 2)
    const at = await places(card)
    const [icons, row, high] = [around(at.icons), around(at.eggs.slice(-2)), at.card.bottom - at.card.top]
    expect(high, 'the card\'s height: one of the tallest of a list with more than one column').toBeGreaterThan(360)
    expect(high, 'the card\'s height: no higher than the cards the list\'s rule is for').toBeLessThanOrEqual(400)

    // As built: beside the last row of eggs, on that row's line, above the power band.
    expect(at.beside, 'the mark is marked as standing beside the eggs').toBe(true)
    expect(icons.left, 'the mark stands right of the left column').toBeGreaterThanOrEqual(at.column.right)
    expect(icons.bottom, 'the mark stands on the line of the last row of eggs').toBeCloseTo(row.bottom, 0)
    expect(icons.top, 'the mark stands level with the last row of eggs').toBeGreaterThanOrEqual(row.top - 0.5)
    expect(icons.bottom, 'the mark ends above the power band').toBeLessThanOrEqual(at.power.top)

    // Under the eggs it would have ended at the band's top, to half a pixel, or above it: by little.
    const room = await card.evaluate(root => {
      const mark = root.querySelector('.beak')
      mark.classList.remove('beside')
      const left = root.querySelector('.power-row').getBoundingClientRect().top - root.querySelector('.beak img').getBoundingClientRect().bottom
      mark.classList.add('beside')
      return left
    })
    expect(room, 'the room the mark would have above the power band under the eggs, in px').toBeGreaterThanOrEqual(-0.5)
    expect(room, 'that room is small: these cards are where the rule is at its edge').toBeLessThan(2)
  })
}

// ---- 5. A bird's page ----

/** The page of the card is open, whole and standing still. */
async function shown(page: Page, card: Card) {
  await expectPath(page, `card/${card.id}`)
  await drawsCard(page, card.id)
  await expect(page.locator('.card-page.arriving')).toHaveCount(0)
  await expect(page.locator('.rail.links-pending')).toHaveCount(0)
  await page.evaluate(() => document.fonts.ready)
}

// What the page's card of a bird that shows a silhouette drew before a card of the list had a mark
// of this kind, measured on that build at 1280x800 and at 390x844 with the silhouettes chosen, on
// the page as it is since a card's page is a bar, a head and its containers:
//   - the mark's picture is 16px by 16px at both sizes (the page's text size), on a card 400px wide
//     and 624px high at 1280x800, with a historical plate on the page or without, and 315.0px wide
//     and 491.4px high at 390x844;
//   - its left edge is the left column's (28.00px from the card's edge at 1280x800, 22.05px at
//     390x844);
//   - its top is 9.60px under the lowest egg at 1280x800 (9.59 to 9.60px over the birds measured),
//     and at 390x844 8.42px on the phone of these tests (a mobile browser with three device pixels
//     to a CSS pixel) and 9.39px in a desktop browser's window of that size; on a bird without an
//     egg it is 2.59px under the foot of the points at 1280x800 and 1.59px on the phone;
//   - two icons (a bird that faces both ways) stand 4.45px apart, 36.45px in all.
// The mark of such a card stays there: these are the numbers the test holds it to, to half a pixel.
const ON_THE_PAGE = { size: 16, underTheEggs: { desktop: 9.6, phone: 8.42 }, bothWide: 36.46 }

for (const [who, kept] of VISITORS) {
  test(`the card of a bird's page keeps its small mark under the eggs, where it was, for a visitor ${who}`,
    async ({ page, context, baseURL, isMobile }) => {
      await returning(context, baseURL, kept)
      const plates = !('assetPack' in kept)
      // A bird that faces left, one that faces right and one that faces both ways, each with eggs and a plate.
      const birds = ['L', 'R', 'LR'].map(way => BIRDS.find(card => card['Beak direction'] === way && card['Egg limit'] > 0 && WITH_PLATE[card.id]))
      // And a bird with six eggs, whose mark stands under three rows of them on its page.
      birds.push(BIRDS.find(card => card['Egg limit'] === 6 && ['L', 'R'].includes(card['Beak direction']) && WITH_PLATE[card.id]))
      for (const bird of birds) {
        expect(bird, 'a bird of each kind that has a plate').toBeTruthy()
        await page.goto(`card/${bird.id}`)
        await shown(page, bird)
        const card = pageCard(page)
        await expect(card.locator('.content-wrapper')).toHaveAttribute('style',
          new RegExp(`assets/cards/${plates ? 'birds-plates' : 'birds'}/${bird.id}\\.webp`))
        const at = await places(card)
        const icons = around(at.icons)
        const where = `the mark on the page's card of the ${bird['Common name']}`
        expect(at.marks, `${where}: marks`).toBe(1)
        expect(at.last, `${where} is the last thing of the left column`).toBe(true)
        expect(await card.locator('.beak img').evaluateAll(pictures => pictures.map(picture => picture.getAttribute('alt'))))
          .toEqual(SHOWN[bird['Beak direction']])
        // Where the page's card of a silhouette had it, and as large: the numbers above.
        expect(Math.abs(icons.bottom - icons.top - ON_THE_PAGE.size), `${where}: its height against 16px`).toBeLessThan(0.5)
        const wide = bird['Beak direction'] === 'LR' ? ON_THE_PAGE.bothWide : ON_THE_PAGE.size
        expect(Math.abs(icons.right - icons.left - wide), `${where}: its width against ${wide}px`).toBeLessThan(0.5)
        expect(Math.abs(icons.left - at.column.left), `${where}: its left edge against the left column's`).toBeLessThan(0.5)
        const under = ON_THE_PAGE.underTheEggs[isMobile ? 'phone' : 'desktop']
        expect(Math.abs(icons.top - Math.max(...at.eggs.map(egg => egg.bottom)) - under), `${where}: how far under the eggs, against ${under}px`)
          .toBeLessThan(0.5)
        // No mark beside the eggs, with a plate either, and none in the power band.
        expect(icons.right, `${where} ends in the left column`).toBeLessThanOrEqual(at.column.right + 0.5)
        expect(icons.bottom, `${where} reaches into the power band`).toBeLessThanOrEqual(at.power.top + 0.5)
        for (const egg of at.eggs) expect(touch(icons, egg), `${where} sits on an egg`).toBe(false)
        // Its name. (Soft, so that a build whose mark has no name is still held to the place and the
        // size on every bird: that is how the numbers above are tried on the build they were measured on.)
        expect.soft(await card.locator('.beak').getAttribute('title'), `${where}: its title`).toBe('Beak direction')
      }
    })
}

// With a plate and with a silhouette: a test for each of the two visitors.
for (const [who, kept] of VISITORS) {
  test('the page of a bird that faces neither way draws both icons, faint, under a stroke; a hummingbird\'s page draws its mark; '
    + `and a filter behind the page changes nothing, for a visitor ${who}`, async ({ page, context, baseURL }) => {
    const owl = BIRDS.find(card => facesNeither(card) && WITH_PLATE[card.id])
    const hummingbirds = [HUMMINGBIRDS.find(card => WITH_PLATE[card.id]), HUMMINGBIRDS.find(card => !WITH_PLATE[card.id]) ?? HUMMINGBIRDS[0]]
    const left = BIRDS.find(card => card['Beak direction'] === 'L' && WITH_PLATE[card.id])
    await returning(context, baseURL, kept)
    // Neither way: where a bird that faces one way has its icon, in the left column, under the eggs.
    await page.goto(`card/${owl.id}`)
    await shown(page, owl)
    const mark = pageCard(page).locator('.beak')
    await expect(mark, `the page's card of the ${owl['Common name']}, for a visitor ${who}`).toHaveCount(1)
    await expect(mark).toHaveClass(/neither/)
    expect(await mark.locator('img').evaluateAll(icons => icons.map(icon => icon.getAttribute('alt')))).toEqual([LEFT, RIGHT])
    const look = await mark.evaluate(el => ({
      icons: [...el.querySelectorAll('img')].map(icon => Number(getComputedStyle(icon).opacity)),
      stroke: parseFloat(getComputedStyle(el.querySelector('.icons'), '::after').borderTopWidth),
    }))
    for (const icon of look.icons) expect(icon, 'an icon is faded').toBeLessThan(0.6)
    expect(look.stroke, 'the stroke through the icons, in px').toBeGreaterThanOrEqual(2)
    const at = await places(pageCard(page))
    const icons = around(at.icons)
    expect(Math.abs(icons.bottom - icons.top - ON_THE_PAGE.size), 'the height of the icons against 16px').toBeLessThan(0.5)
    expect(Math.abs(icons.right - icons.left - ON_THE_PAGE.bothWide), 'the icons\' width against two icons side by side').toBeLessThan(0.75)
    expect(Math.abs(icons.left - at.column.left), 'the icons\' left edge against the left column\'s').toBeLessThan(0.5)
    expect(icons.top, 'the icons stand under the eggs').toBeGreaterThan(Math.max(...at.eggs.map(egg => egg.bottom)))
    expect(icons.bottom, 'the icons reach into the power band').toBeLessThanOrEqual(at.power.top + 0.5)

    // A hummingbird's page: one mark, the printed direction, in the card's bottom margin under the benefit box.
    for (const hummingbird of hummingbirds) {
      await page.goto(`card/${hummingbird.id}`)
      await shown(page, hummingbird)
      const card = pageCard(page)
      await expect(card.locator('.content-wrapper')).toHaveAttribute('style',
        new RegExp(`assets/cards/${!('assetPack' in kept) && WITH_PLATE[hummingbird.id] ? 'birds-plates' : 'birds'}/${hummingbird.id}\\.webp`))
      await expect(card.locator('.beak'), `the page's card of the ${hummingbird['Common name']}, for a visitor ${who}`).toHaveCount(1)
      expect(await card.locator('.beak img').evaluateAll(icons => icons.map(icon => icon.getAttribute('alt'))))
        .toEqual(SHOWN[hummingbird['Beak direction']])
      const under = await card.evaluate(root => {
        const [icon, benefit, wrapper] = [root.querySelector('.beak img'), root.querySelector('.benefit-square'), root.querySelector('.content-wrapper')]
          .map(el => el.getBoundingClientRect())
        return { top: icon.top - benefit.bottom, bottom: wrapper.bottom - icon.bottom, left: icon.left - wrapper.left }
      })
      expect(under.top, 'the mark stands under the benefit box').toBeGreaterThanOrEqual(-0.5)
      expect(under.bottom, 'the mark stands inside the card').toBeGreaterThan(0)
      expect(under.left, 'the mark stands inside the card').toBeGreaterThan(0)
    }

    // A filter that would not list the card is on behind the page: the page's card has its mark all the same.
    await page.goto(`card/${left.id}?beak=right`)
    await shown(page, left)
    await expect(pageCard(page).locator('.beak img')).toHaveAttribute('alt', LEFT)
    // And no filter at all: the same.
    await page.goto(`card/${left.id}`)
    await shown(page, left)
    await expect(pageCard(page).locator('.beak img')).toHaveAttribute('alt', LEFT)
    // The list behind the page draws no mark without a filter.
    expect((await seen(page)).filter(card => card.marks).map(card => card.name), 'marks in the list behind the page').toEqual([])
  })
}

// The page's card is 395 to 624px high, by the window's width, and its mark is 16px on every one
// of them. Under three rows of eggs the mark has its room above the power band only on a card over
// 480px high, so on a lower card the mark of a bird with five or six eggs stands beside the last
// row of eggs, as on a card of the list; at the two sizes of the tests the cards are 491 and 624px
// high and the mark stands under the eggs, where the test above holds it. And the two icons of a
// bird that faces both ways are wider than the left column of a card under 281px wide: they stay
// on one line. The page's card is low in a window up to 381px wide, where it is 88% of what the
// container "Card" holds, and in one of 860 to 925px, where it stands beside what the card says
// in a column of 38%. The windows here are a small phone's, a phone 360px wide, the two on either
// side of the height at which the place changes (cards of 478 and 485px), a window in which the
// card is as large as it gets and stands alone (624px), the narrowest window with the card beside
// its words (441px), and the two on either side of that height there (477 and 486px). Which place
// a mark must have is asked of the card's own height.
const LOW_CARD = 480
const PAGE_WINDOWS = [[320, 568], [360, 740], [380, 800], [385, 800], [761, 800], [860, 800], [920, 800], [935, 800]]
/** The windows of those whose card is over that height. */
const HIGH_CARDS = [385, 761, 935]

for (const [width, height] of PAGE_WINDOWS) {
  for (const [who, kept] of VISITORS) {
    test(`on a bird's page in a window ${width}px wide the mark ends above the power band under or beside three rows of eggs, `
      + `and two icons stand on one line, for a visitor ${who}`, async ({ page, context, baseURL, isMobile }) => {
      test.skip(isMobile !== (width < 600), 'a phone\'s widths in the phone project, the others in the desktop project')
      await returning(context, baseURL, kept)
      await page.setViewportSize({ width, height })
      const oneWay = (card: Card) => ['L', 'R'].includes(card['Beak direction'])
      const bothWays = BIRDS.filter(card => card['Beak direction'] === 'LR')
      const mostEggs = (cards: Card[]) => cards.reduce<Card | undefined>((most, card) => !most || card['Egg limit'] > most['Egg limit'] ? card : most, undefined)
      // A bird with five eggs and one with six that face one way, each with a plate; a bird with
      // three rows of eggs that faces neither way; and of the birds that face both ways one with
      // three rows of eggs and the one with the most eggs of the others.
      const full = [5, 6].map(eggs => BIRDS.find(card => card['Egg limit'] === eggs && oneWay(card) && WITH_PLATE[card.id]))
      for (const bird of full) expect(bird, 'a bird with five eggs and one with six that have a plate').toBeTruthy()
      const birds = [...full, BIRDS.find(card => card['Egg limit'] > 4 && facesNeither(card)),
        mostEggs(bothWays.filter(card => card['Egg limit'] > 4)), mostEggs(bothWays.filter(card => card['Egg limit'] <= 4))].filter(Boolean)
      let beside = 0
      for (const bird of birds) {
        await page.goto(`card/${bird.id}`)
        await shown(page, bird)
        const card = pageCard(page)
        const at = await places(card)
        const icons = around(at.icons)
        const high = at.card.bottom - at.card.top
        const two = SHOWN[bird['Beak direction']].length === 2
        const where = `the mark on the page's card of the ${bird['Common name']}, a card ${Math.round(high * 10) / 10}px high`
        expect(at.marks, `${where}: marks`).toBe(1)
        expect(at.last, `${where} is the last thing of the left column`).toBe(true)
        expect(at.eggs.length).toBe(bird['Egg limit'])
        // As large as on every page, and on one line.
        expect(Math.abs(icons.bottom - icons.top - ON_THE_PAGE.size), `${where}: its height against 16px`).toBeLessThan(0.5)
        const wide = two ? ON_THE_PAGE.bothWide : ON_THE_PAGE.size
        expect(Math.abs(icons.right - icons.left - wide), `${where}: its width against ${wide}px`).toBeLessThan(0.75)
        // Above the power band, and on nothing else of the card.
        expect(icons.bottom, `${where} reaches into the power band`).toBeLessThanOrEqual(at.power.top + 0.5)
        for (const egg of at.eggs) expect(touch(icons, egg), `${where} sits on an egg`).toBe(false)
        if (at.nest) expect(touch(icons, at.nest), `${where} sits on the nest`).toBe(false)
        for (const part of at.wingspan) expect(touch(icons, part), `${where} sits on the wingspan`).toBe(false)
        expect(icons.right, `${where} ends inside the card`).toBeLessThan(at.card.right)

        const row = around(at.eggs.filter(egg => Math.abs(egg.bottom - Math.max(...at.eggs.map(other => other.bottom))) < 1))
        if (bird['Egg limit'] > 4 && high <= LOW_CARD) {
          // A low card: right of the column, on the line of the last row of eggs.
          beside++
          expect(icons.left, `${where} stands right of the left column`).toBeGreaterThanOrEqual(at.column.right)
          expect(icons.left - at.column.right, `${where}: how far right of the column, as a share of the card's width`)
            .toBeLessThan(0.05 * (at.card.right - at.card.left))
          // An icon of a text hangs a tenth of its size under its line: 1.6px under the eggs' feet.
          expect(Math.abs(icons.bottom - row.bottom - 1.6), `${where}: its foot against the line of the last row of eggs`).toBeLessThan(0.75)
          expect(icons.top, `${where} stands level with the last row of eggs`).toBeGreaterThan(row.top - 3)
        } else {
          // In the column's place, under the last row of eggs and close to it.
          expect(Math.abs(icons.left - at.column.left), `${where}: its left edge against the left column's`).toBeLessThan(0.5)
          expect(icons.top, `${where} stands under the eggs`).toBeGreaterThan(row.bottom)
          expect(icons.top - row.bottom, `${where}: how far under the eggs`).toBeLessThan(11)
        }
      }
      // The window is one whose card is low, or one whose card is not: said here, so that a page
      // whose card grew does not pass with nothing tried beside the eggs.
      const low = await pageCard(page).evaluate(root => root.querySelector('.content-wrapper').getBoundingClientRect().height) <= LOW_CARD
      expect(beside, 'marks that stood beside the eggs').toBe(low ? birds.filter(bird => bird['Egg limit'] > 4).length : 0)
      expect(low, `a window ${width}px wide has a low card`).toBe(!HIGH_CARDS.includes(width))
    })
  }
}

// ---- 6. The daily puzzle's reveal ----

test.describe('the daily puzzle', () => {
  test.use(ZONE)

  test('the card the puzzle reveals draws no beak mark, with a beak filter on in the list the visitor came from, '
    + 'and the page it opens draws one', async ({ page, context, baseURL }) => {
    await returning(context, baseURL)
    const bird = answerOf(TODAY) as unknown as Card
    // From a list with a beak filter on to the puzzle, inside the same page view: the filter is still the form's.
    await page.clock.install({ time: at(TODAY) })
    await page.goto('./?beak=left')
    await everyMark(page, 'marks in the list with the filter on')
    const toPuzzle = page.getByRole('link', { name: 'Birdle Guess today\'s bird Play', exact: true })
    await expect(toPuzzle).toHaveCount(1)
    await toPuzzle.click()
    await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
    const help = page.locator('app-daily-help dialog')
    if (await help.evaluate((sheet: HTMLDialogElement) => sheet.open)) await help.getByRole('button', { name: 'Start guessing' }).click()
    await guess(page, bird['Common name'])
    const card = reveal(page).locator('.card app-bird-card')
    await expect(card.locator('.title')).toHaveText(bird['Common name'])
    await expect(card.locator('.content-wrapper')).toHaveAttribute('style', /assets\/cards\/birds/)
    await expect(card.locator('.beak'), 'beak marks on the card the puzzle reveals').toHaveCount(0)

    // The page that a press on that card opens draws the mark, as every bird's page does.
    await reveal(page).getByRole('button', { name: `Open the card of ${bird['Common name']}` }).click()
    const sheet = page.getByRole('dialog')
    await expect(sheet.locator('app-bird-card .title')).toHaveText(bird['Common name'])
    await expect(sheet.locator('app-bird-card .beak')).toHaveCount(1)
    expect(await sheet.locator('app-bird-card .beak img').evaluateAll(icons => icons.map(icon => icon.getAttribute('alt'))))
      .toEqual(SHOWN[bird['Beak direction']])
    // Behind the page the reveal's card still has none.
    await expect(card.locator('.beak')).toHaveCount(0)
  })

  test('the card the puzzle reveals draws no beak mark on a visit that begins at the puzzle', async ({ page, context, baseURL }) => {
    await returning(context, baseURL)
    const bird = answerOf(TODAY) as unknown as Card
    await openDaily(page, at(TODAY))
    await guess(page, bird['Common name'])
    const card = reveal(page).locator('.card app-bird-card')
    await expect(card.locator('.title')).toHaveText(bird['Common name'])
    await expect(card.locator('.beak')).toHaveCount(0)
  })
})

// ---- 7. A press, and the keyboard ----

// A first visit, at three sizes of the window: the mark is part of the card, so a press on it is
// the card's, and it is no stop of the keyboard.
for (const [width, height] of [[1280, 800], [1000, 800], [390, 844]]) {
  test(`on a first visit a press on a card's beak mark is the card's and opens its page, and Tab does not stop on a mark, at ${width}x${height}`,
    async ({ page, isMobile }) => {
      test.skip(isMobile !== (width < 600), 'a phone\'s size in the phone project, the desktop\'s in the desktop project')
      await page.setViewportSize({ width, height })
      await page.goto('./?beak=left')
      await everyMark(page, 'marks with the left beak on')
      await page.evaluate(() => document.fonts.ready)

      // Every mark of the first cards, at its middle, where the card stands once it is brought into view.
      const missed = await listCards(page).evaluateAll(cards => cards.slice(0, 18).flatMap(card => {
        const mark = card.querySelector('.beak img')
        card.scrollIntoView({ block: 'nearest', behavior: 'instant' })
        const box = mark.getBoundingClientRect()
        const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
        return hit && card.contains(hit) ? [] : [`${card.getAttribute('aria-label')}: a press on its mark would hit ${hit ? hit.tagName + '.' + hit.className : 'nothing'}`]
      }))
      expect(missed, 'marks whose middle is not the card\'s to press').toEqual([])

      // No mark, and nothing in one, is a stop of the keyboard: after a card comes the next card.
      // (A card of the list is its control and nothing else: the sign that asks for hand-made art
      // is on a bird's page alone, see art-wanted.spec.ts.)
      expect(await listCards(page).evaluateAll(cards => cards.flatMap(card =>
        [...card.querySelectorAll('.beak, .beak *')].filter(el => (el as HTMLElement).tabIndex >= 0).map(() => card.getAttribute('aria-label')))),
      'cards whose mark takes the keyboard').toEqual([])
      const names = await listCards(page).evaluateAll(cards => cards.slice(0, 2).map(card => card.getAttribute('aria-label')))
      await listCards(page).first().focus()
      await page.keyboard.press('Tab')
      await expect(listCards(page).nth(1)).toBeFocused()

      // A press on the first card's mark opens that card's page.
      await page.evaluate(() => window.scrollTo(0, 0))
      const first = listCards(page).first()
      await first.scrollIntoViewIfNeeded()
      const box = await first.locator('.beak img').boundingBox()
      if (isMobile) await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
      else await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
      await expect(page.getByRole('dialog').locator('app-bird-card .title')).toHaveText(names[0])
      await expect(page.getByRole('dialog').locator('app-bird-card .beak')).toHaveCount(1)
    })
}

// ---- 8. The sign that asks for hand-made art ----

// A bird for which no free painted plate was found has a sign on its page, for a visitor whose
// display is the historical plates (see art-wanted.spec.ts): a link of its own in a line under the
// card, where it lies on nothing of the card. The list has no sign: the bird's tile is its card
// alone, with its beak mark while a beak filter is on. Here on the bird with the most eggs that
// carries the sign and faces left or right, by the list of those birds and the card data, so that
// no bird is named: in the list with a beak filter on, on the bird's page in the project's window,
// and on that page in a window whose card is low.
const ASKED_FOR: number[] = JSON.parse(readFileSync(join(__dirname, '..', 'src', 'app', 'art-wanted', 'art-wanted.json'), 'utf8')).ids
const WITH_SIGN = BIRDS.filter(card => ASKED_FOR.includes(card.id) && !WITH_PLATE[card.id] && !facesNeither(card))
  .reduce<Card | undefined>((most, card) => !most || card['Egg limit'] > most['Egg limit'] ? card : most, undefined)

/**
 * The sign under a page's card and the card's beak mark lie clear of each other: the sign begins
 * under the card, also with the ring the keyboard draws round it, and a press at the mark's middle
 * is the card's.
 */
async function clearOfTheSign(card: Locator, sign: Locator, where: string) {
  await card.scrollIntoViewIfNeeded()
  const link = await sign.locator('.painted').boundingBox()
  const face = await card.boundingBox()
  const icons = await card.locator('.beak img').evaluateAll(pictures => pictures.map(picture => {
    const { left, right, top, bottom } = picture.getBoundingClientRect()
    return { left, right, top, bottom }
  }))
  expect(icons.length, `${where}: the icons of the mark`).toBeGreaterThan(0)
  const mark = around(icons)
  // With the ring the keyboard draws round the sign: 3px wide, 2px from it.
  const ring = { left: link.x - 5, right: link.x + link.width + 5, top: link.y - 5, bottom: link.y + link.height + 5 }
  expect(touch(mark, ring), `${where}: the sign, with its ring, lies on the beak mark`).toBe(false)
  expect(ring.top, `${where}: the sign, with its ring, begins under the card`).toBeGreaterThanOrEqual(face.y + face.height - 0.5)
  const own = await card.evaluate((root, [x, y]) => root.contains(document.elementFromPoint(x, y)),
    [(mark.left + mark.right) / 2, (mark.top + mark.bottom) / 2])
  expect(own, `${where}: a press at the mark's middle is the card's`).toBe(true)
}

test('a card that asks for hand-made art has no sign in the list with a beak filter on, and on the bird\'s page its sign stands under the card, '
  + 'clear of its beak mark, in a window whose page card is low too', async ({ page, context, baseURL, isMobile }) => {
  expect(WITH_SIGN, 'a bird that carries the sign and faces left or right').toBeTruthy()
  const icons = SHOWN[WITH_SIGN['Beak direction']].length
  await returning(context, baseURL)

  // In the list, with the beak filter that lists the bird.
  await page.goto(`./?beak=${facesLeft(WITH_SIGN) ? 'left' : 'right'}&find=${encodeURIComponent(WITH_SIGN['Scientific name'])}`)
  const tile = page.locator('.card-tile').filter({ has: listCard(page, WITH_SIGN) })
  await expect(tile, `the tile of the ${WITH_SIGN['Common name']}`).toHaveCount(1)
  await expect(tile.locator('.beak img')).toHaveCount(icons)
  await page.evaluate(() => document.fonts.ready)
  await passed(page)
  // The tile is the card's control and nothing else, and a press at the mark's middle is the card's.
  await expect(tile.locator('app-art-wanted, a'), 'a sign or a link in the tile').toHaveCount(0)
  expect(await tile.evaluate(el => Array.from(el.children).map(part => part.localName))).toEqual(['mat-card'])
  const inList = around(await tile.locator('.beak img').evaluateAll(pictures => pictures.map(picture => {
    const { left, right, top, bottom } = picture.getBoundingClientRect()
    return { left, right, top, bottom }
  })))
  expect(await tile.locator('app-bird-card').evaluate((root, [x, y]) => root.contains(document.elementFromPoint(x, y)),
    [(inList.left + inList.right) / 2, (inList.top + inList.bottom) / 2]), 'in the list: a press at the mark\'s middle is the card\'s').toBe(true)

  // On the bird's page, where the mark is always drawn.
  await page.goto(`card/${WITH_SIGN.id}`)
  await shown(page, WITH_SIGN)
  const sign = page.getByRole('dialog').locator('.card-wrapper > app-art-wanted a')
  await expect(sign, 'the sign under the page\'s card').toHaveCount(1)
  await expect(pageCard(page).locator('.beak img')).toHaveCount(icons)
  await clearOfTheSign(pageCard(page), sign, 'on the page')

  // And in a window whose page card is low, where the mark of a bird with three rows of eggs stands beside them.
  await page.setViewportSize(isMobile ? { width: 320, height: 568 } : { width: 860, height: 800 })
  await expect.poll(async () => (await places(pageCard(page))).card.bottom, 'the height of the page\'s card in the smaller window').toBeLessThanOrEqual(LOW_CARD)
  await passed(page)
  const at = await places(pageCard(page))
  if (WITH_SIGN['Egg limit'] > 4) {
    // Beside the last row of eggs, right of the left column: the lowest place a mark has on a card.
    expect(around(at.icons).left, 'the mark stands right of the left column on a low card').toBeGreaterThanOrEqual(at.column.right)
  }
  await clearOfTheSign(pageCard(page), sign, 'on the page, on a low card')
})

// ---- The screens: nothing is cut off and no card grows ----

for (const [width, height] of [[320, 568], [390, 844], [1280, 800]]) {
  test(`with a beak filter on no card of the list is another size, no mark is cut off and the page is no wider than its window, at ${width}x${height}`,
    async ({ page, context, baseURL, isMobile }) => {
      test.skip(isMobile !== (width < 600), 'a phone\'s sizes in the phone project, the desktop\'s in the desktop project')
      await returning(context, baseURL)
      await page.setViewportSize({ width, height })
      const sizes = () => listCards(page).evaluateAll(cards => cards.slice(0, 18).map(card => {
        const { width: wide, height: high } = card.getBoundingClientRect()
        return `${card.getAttribute('aria-label')}: ${Math.round(wide * 10) / 10}x${Math.round(high * 10) / 10}`
      }))
      await page.goto('./?beak=left')
      await everyMark(page, 'marks with the left beak on')
      await drawn(page)
      await page.evaluate(() => document.fonts.ready)
      const withMarks = await sizes()
      const cut = await listCards(page).evaluateAll(cards => cards.slice(0, 18).flatMap(card => {
        // The card itself, by its own element: a mark is held to its card, whatever a tile holds.
        const tile = card.querySelector('app-bird-card, app-hummingbird-card').getBoundingClientRect()
        return [...card.querySelectorAll('.beak img')].filter(icon => {
          const box = icon.getBoundingClientRect()
          return box.left < tile.left || box.right > tile.right || box.top < tile.top || box.bottom > tile.bottom || !box.width || !box.height
        }).map(() => card.getAttribute('aria-label'))
      }))
      expect(cut, 'cards whose mark reaches out of the card').toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 'the page scrolls sideways').toBe(0)

      // Every card of a list is one size: the cards of the list without a filter are that size too.
      await page.goto('./')
      await drawn(page)
      await page.evaluate(() => document.fonts.ready)
      const without = await sizes()
      expect(new Set(withMarks.map(size => size.split(': ')[1])).size, 'sizes of the cards with the filter on').toBe(1)
      expect(new Set(without.map(size => size.split(': ')[1])), 'the size of a card without the filter and with it')
        .toEqual(new Set(withMarks.map(size => size.split(': ')[1])))
    })
}
