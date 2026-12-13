import { Locator, Page } from '@playwright/test'
import { test, expect, pressesMissed, tiles } from './fixtures'
import { ZONE, answerOf, at, guess, openDaily, reveal } from './daily'
import { CARRYING, PLATES, data, frames, sign, wrapper } from './draw-ask'
import { goOnTo, shows } from './open-page'

// The Swift Start marker of a bird's card: the small picture in the card's lower left corner, on
// the cards that the card data marks `Swift Start`. It is taken out of the flow and laid out
// against the card's own box (`.content-wrapper` in bird-card.component.scss), so it stands in the
// card's corner wherever a card is drawn. On a card's own page it used to be laid out against what
// holds the card there, which also holds the lines under the card: it stood under the card, on the
// links to the species.
//
// No test names a card for having the marker, a plate or the sign that asks for a drawing: the
// cards are taken from the files of the build, by the field, when the tests are listed.

type Row = Record<string, unknown> & { id: number, Set: string, 'Common name': string, 'Scientific name': string }
type Ruled = Row & { rulings?: { text: string }[] }
interface Box { x: number, y: number, w: number, h: number }
interface Seen {
  /** How many markers the card draws, and whether the picture of the first has arrived. */
  markers: number
  loaded: boolean
  marker: Box
  card: Box
  /** The wingspan's symbol, within the card's box. */
  wingspan: Box
  /** Every part of the card that is taken out of the flow and laid out against a box outside the card. */
  leaning: string[]
  /** What stands under the card inside what holds it, on a card's page, that shares area with the marker. */
  covered: string[]
  /** How many boxes stand under the card there. */
  under: number
}

const FIELD = 'Swift Start'
const BIRDS: Ruled[] = data('master.json')
const MARKED = BIRDS.filter(card => card[FIELD])
const LINKS: Record<string, unknown> = data('species/en.json')
const plate = (card: Row) => card.id in PLATES

// The three cards that are also reached another way: one with a plate, one without, of another set
// where the build has one, and a third of a set the first is not of.
const WITH_PLATE = MARKED.find(plate)
const WITHOUT = MARKED.find(card => !plate(card) && card.Set !== WITH_PLATE?.Set) ?? MARKED.find(card => !plate(card))
const THIRD = MARKED.find(card => card !== WITH_PLATE && card !== WITHOUT && card.Set !== WITH_PLATE?.Set)
  ?? MARKED.find(card => card !== WITH_PLATE && card !== WITHOUT)
const THREE = [WITH_PLATE, WITHOUT, THIRD].filter(Boolean)
/** The cards with the marker that carry the sign that asks for a drawing: a line more under the card. */
const SIGNED = MARKED.filter(card => CARRYING.some(carrying => carrying.id === card.id))
/** A bird without the marker, for a page to go on from. */
const PLAIN = BIRDS.find(card => !card[FIELD])
/** A bird one of whose own rulings leads to another bird, which has the marker. */
const leadsTo = (card: Ruled) => (card.rulings ?? []).flatMap(ruling => [...ruling.text.matchAll(/applink=["']\/card\/(\d+)/g)])
  .map(found => Number(found[1])).filter(id => id !== card.id && MARKED.some(marked => marked.id === id))
const RULED = BIRDS.find(card => leadsTo(card).length)
/** The first day of the daily puzzle, of its first 120, whose bird has the marker: the puzzle's reveal draws that bird's card. */
const DAY = Array.from({ length: 120 }, (_, index) => index + 1).find(number => (answerOf(number) as Row | undefined)?.[FIELD])

/** The narrowest phone, which the phone project opens besides its own size. */
const NARROW = { width: 320, height: 568 }
const sizes = (page: Page, isMobile: boolean) => isMobile ? [page.viewportSize(), NARROW] : [page.viewportSize()]
const HALF = 0.5

/** The card drawn on the open card's page. */
const onPage = (page: Page) => page.locator('.card-page .sheet .card-content app-bird-card')
/** A card's tile in the list, by the picture its card is painted with, which is named by the card's id in every language. */
const tileOf = (page: Page, card: Row) =>
  tiles(page).filter({ has: page.locator(`app-bird-card .content-wrapper[style*="/${card.id}.webp"]`) })

/** What a card draws: its marker, its own box, its wingspan's symbol, and on a card's page what stands under the card. */
const look = (card: Locator): Promise<Seen> => card.evaluate(root => {
  const box = (el: Element) => {
    const r = el.getBoundingClientRect()
    return { x: r.left, y: r.top, w: r.width, h: r.height }
  }
  const name = (el: Element | null) => !el ? 'nothing'
    : el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/)[0] : '')
  const shared = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x))
    * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
  const markers = root.querySelectorAll<HTMLImageElement>('img.swift-start-indicator')
  const none = { x: 0, y: 0, w: 0, h: 0 }
  const marker = markers.length ? box(markers[0]) : none
  const card = box(root)
  const symbol = root.querySelector('.wingspan-icon')
  const wingspan = symbol ? box(symbol) : none
  const leaning = Array.from(root.querySelectorAll<HTMLElement>('*'))
    .filter(el => ['absolute', 'fixed'].includes(getComputedStyle(el).position) && !(el.offsetParent && root.contains(el.offsetParent)))
    .map(el => `${name(el)}, against ${name(el.offsetParent)}`)
  const place = root.closest('.card-content')
  const under = Array.from(root.closest('.card-wrapper')?.querySelectorAll('*') ?? [])
    .filter(el => !place.contains(el) && !el.contains(place)).map(el => ({ el, box: box(el) })).filter(({ box }) => box.w > 0 && box.h > 0)
  return {
    markers: markers.length,
    loaded: !!markers.length && markers[0].complete && markers[0].naturalWidth > 0,
    marker,
    card,
    wingspan: { x: wingspan.x - card.x, y: wingspan.y - card.y, w: wingspan.w, h: wingspan.h },
    leaning,
    covered: under.filter(({ box }) => shared(marker, box) > 0)
      .map(({ el, box }) => `${name(el)} "${el.textContent.trim().replace(/\s+/g, ' ').slice(0, 30)}": ${Math.round(shared(marker, box) * 10) / 10}px² under the marker`),
    under: under.length,
  }
})

/** The card at rest: the picture of its marker has come, the fonts have, and what is fitted to them is. */
async function atRest(page: Page, card: Locator) {
  await expect(card.locator('img.swift-start-indicator').first(), 'the picture of the marker').toHaveJSProperty('complete', true)
  await page.evaluate(() => document.fonts.ready)
  await frames(page)
}

/** The marker stands in the lower left corner of its card: inside the card's box, its left and lower edges on the card's. */
function inItsCorner(seen: Seen, where: string) {
  const { marker, card } = seen
  expect(seen.markers, `markers on the card ${where}`).toBe(1)
  expect(seen.loaded, `the marker's picture has arrived ${where}`).toBe(true)
  expect(marker.h, `the marker is drawn ${where}`).toBeGreaterThan(2)
  expect(Math.abs(marker.x - card.x), `the marker's left edge from the card's left edge ${where}, px`).toBeLessThanOrEqual(HALF)
  expect(Math.abs(marker.y + marker.h - (card.y + card.h)), `the marker's foot from the card's foot ${where}, px`).toBeLessThanOrEqual(HALF)
  expect(marker.y, `the marker begins inside the card ${where}`).toBeGreaterThanOrEqual(card.y - HALF)
  expect(marker.x + marker.w, `the marker ends inside the card ${where}`).toBeLessThanOrEqual(card.x + card.w + HALF)
}

/**
 * The list with the one card searched for, by its scientific name, which every language has. The
 * marker of its tile's card stands in that card's corner, a twentieth of the card high. It answers
 * with what the tile's card draws.
 */
async function inTheList(page: Page, card: Row, language = '') {
  await page.goto(`./?find=${encodeURIComponent(card['Scientific name'])}${language && '&lang=' + language}`)
  const tile = tileOf(page, card)
  await expect(tile, `the tile of card ${card.id} in the list`).toHaveCount(1)
  const drawn = tile.locator('app-bird-card')
  await atRest(page, drawn)
  const seen = await look(drawn)
  const where = `in the list, ${page.viewportSize().width}px wide`
  inItsCorner(seen, where)
  expect(Math.abs(seen.marker.h - seen.card.h / 20), `the marker's height from a twentieth of the card's ${where}, px`).toBeLessThanOrEqual(HALF)
  return seen
}

/**
 * The open card's page draws this card with its marker in the card's corner, as large a share of
 * the card as the same card's marker in the list (`listed`), and over nothing that stands under
 * the card: no line, no link.
 */
async function onItsPage(page: Page, card: Row, listed: Seen, road = 'on its own page') {
  const drawn = onPage(page)
  await atRest(page, drawn)
  const seen = await look(drawn)
  const where = `${road}, ${page.viewportSize().width}px wide`
  inItsCorner(seen, where)
  const share = listed.marker.h / listed.card.h
  expect(Math.abs(seen.marker.h - seen.card.h * share), `the marker's height from the list's share of the card (${share.toFixed(4)}) ${where}, px`)
    .toBeLessThanOrEqual(HALF)
  expect(seen.covered, `what the marker lies over under the card ${where}`).toEqual([])
  if (card['Scientific name'] in LINKS) {
    // The links are there to be covered, and each takes a press at its middle and just inside either end.
    const links = wrapper(page).locator('app-species-links nav.species-links a')
    await expect(links.first(), `the links under the card ${where}`).toBeVisible()
    expect(seen.under, `boxes under the card ${where}`).toBeGreaterThan(0)
    const presses = await pressesMissed(page, '.card-page .sheet .card-wrapper app-species-links nav.species-links a')
    expect(presses.tried, `presses tried on the links under the card ${where}`).toBeGreaterThan(0)
    expect(presses.missed, `presses on a link under the card that would meet something else ${where}`).toEqual([])
  }
  return seen
}

test('the build has cards with the Swift Start marker, and the tests take them by the field', () => {
  expect(MARKED.length, `cards of the build whose data has "${FIELD}"`).toBeGreaterThan(0)
  expect(THREE.length, 'cards for the other roads to a page').toBeGreaterThan(0)
})

for (const card of MARKED) {
  // Green before the marker was laid out against the card's own box, and after: it is what holds the list.
  test(`card ${card.id} in the list: the Swift Start marker sits in the lower left corner of its tile's card`, async ({ page, isMobile }) => {
    for (const size of sizes(page, isMobile)) {
      await page.setViewportSize(size)
      await inTheList(page, card)
    }
  })

  test(`card ${card.id} on its own page: the Swift Start marker stands in the card's lower left corner, as in the list, and over nothing under the card`, async ({ page, isMobile }) => {
    for (const size of sizes(page, isMobile)) {
      await page.setViewportSize(size)
      const listed = await inTheList(page, card)
      await page.goto(`card/${card.id}`)
      await shows(page, card.id)
      await onItsPage(page, card, listed)
    }
  })
}

for (const card of THREE) {
  test(`card ${card.id}, opened from the list by a press on its tile: the marker stands in the card's corner`, async ({ page }) => {
    const listed = await inTheList(page, card)
    const control = tileOf(page, card).locator('mat-card')
    await expect(control).toHaveCount(1)
    await control.click()
    await shows(page, card.id)
    await onItsPage(page, card, listed, 'on the page its tile opens')
  })

  test(`card ${card.id}, as the card an open page goes on to: the marker stands in the card's corner`, async ({ page }) => {
    const listed = await inTheList(page, card)
    await page.goto(`card/${PLAIN.id}`)
    await shows(page, PLAIN.id)
    await goOnTo(page, card.id)
    await onItsPage(page, card, listed, `on the page that went on from card ${PLAIN.id}`)
  })

  // Green before and after, like the list's: the symbol leaned on a box outside the card too, one that
  // was as wide as the card, and is laid out against the card's own box now. It stands where it stood.
  test(`card ${card.id}: the wingspan's symbol stands in the card on its page where it stands in the list's card`, async ({ page }) => {
    const listed = await inTheList(page, card)
    await page.goto(`card/${card.id}`)
    await shows(page, card.id)
    const drawn = onPage(page)
    await atRest(page, drawn)
    const seen = await look(drawn)
    const across = seen.card.w / listed.card.w
    const down = seen.card.h / listed.card.h
    expect(seen.wingspan.w, 'the wingspan\'s symbol is drawn').toBeGreaterThan(2)
    for (const [edge, here, there] of [
      ['left edge', seen.wingspan.x, listed.wingspan.x * across], ['top', seen.wingspan.y, listed.wingspan.y * down],
      ['width', seen.wingspan.w, listed.wingspan.w * across], ['height', seen.wingspan.h, listed.wingspan.h * down],
    ] as const)
      expect(Math.abs(here - there), `the symbol's ${edge} within the card, from the list's at the page's size, px`).toBeLessThanOrEqual(1)
  })
}

if (RULED) {
  const to = leadsTo(RULED)[0]
  const target = MARKED.find(card => card.id === to)
  test(`card ${to}, reached by a ruling's link on the page of card ${RULED.id}: the marker stands in the card's corner`, async ({ page }) => {
    const listed = await inTheList(page, target)
    await page.goto(`card/${RULED.id}`)
    await shows(page, RULED.id)
    const link = page.locator(`.card-page .rulings [applink="/card/${to}"]`)
    expect(await link.count(), `links to card ${to} among the rulings of card ${RULED.id}`).toBeGreaterThan(0)
    await link.first().dispatchEvent('click')
    await shows(page, to)
    await onItsPage(page, target, listed, `on the page a ruling's link of card ${RULED.id} leads to`)
  })
} else {
  test('no bird\'s own ruling leads to a card with the Swift Start marker in this build, so no page goes on to one by a ruling\'s link', () => {
    expect(RULED).toBeUndefined()
  })
}

if (SIGNED.length) {
  for (const card of SIGNED) {
    // With the plates as the display, which a visitor who chose nothing has, the page of such a card has
    // the sign's line between the card and the links: what holds the card is taller by it.
    test(`card ${card.id}, which carries the sign that asks for a drawing: the marker stands in the card's corner, over neither the sign's line nor the links`, async ({ page, isMobile }) => {
      for (const size of sizes(page, isMobile)) {
        await page.setViewportSize(size)
        const listed = await inTheList(page, card)
        await page.goto(`card/${card.id}`)
        await shows(page, card.id)
        await expect(sign(wrapper(page)), 'the sign under the card').toBeVisible()
        await onItsPage(page, card, listed, 'on its own page, above the sign\'s line')
      }
    })
  }
} else {
  test('no card with the Swift Start marker carries the sign that asks for a drawing in this build, so no such page has the sign\'s line under its card', () => {
    expect(SIGNED).toEqual([])
  })
}

const SPOKEN = WITHOUT ?? MARKED[0]
test(`card ${SPOKEN?.id} in German (?lang=de): the marker stands in the card's corner on its own page, as in the list`, async ({ page }) => {
  const listed = await inTheList(page, SPOKEN, 'de')
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  await page.goto(`card/${SPOKEN.id}?lang=de`)
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  await shows(page, SPOKEN.id)
  await onItsPage(page, SPOKEN, listed, 'on its own page in German')
})

test('every part of a bird\'s card that is taken out of the flow is laid out against a box of the card, on its page and in the list', async ({ page }) => {
  const card = WITH_PLATE ?? MARKED[0]
  const listed = await inTheList(page, card)
  expect(listed.leaning, 'parts of the card in the list that are laid out against a box outside the card').toEqual([])
  await page.goto(`card/${card.id}`)
  await shows(page, card.id)
  await atRest(page, onPage(page))
  expect((await look(onPage(page))).leaning, 'parts of the card on its page that are laid out against a box outside the card').toEqual([])
})

// The third place that draws a bird's card is the daily puzzle's reveal. Its box is of the card's size
// and a positioned one, so the marker stood in the card's corner there before as well; what was not so
// before is that the card's parts are laid out against the card's own box there too.
test.describe('in the daily puzzle', () => {
  test.use(ZONE)

  if (DAY) {
    const bird = answerOf(DAY) as unknown as Row
    test(`card ${bird.id}, as the card the daily puzzle reveals on day No. ${DAY}: the marker stands in the card's corner, and every part that is taken out of the flow is laid out against a box of the card`, async ({ page }) => {
      await openDaily(page, at(DAY))
      await guess(page, bird['Common name'])
      const drawn = reveal(page).locator('.card app-bird-card')
      await expect(drawn, 'the card in the reveal').toHaveCount(1)
      await expect.poll(() => page.evaluate(() => document.getAnimations().length), { message: 'movements still running on the page' }).toBe(0)
      await atRest(page, drawn)
      const seen = await look(drawn)
      const where = `in the reveal, ${page.viewportSize().width}px wide`
      inItsCorner(seen, where)
      expect(Math.abs(seen.marker.h - seen.card.h / 20), `the marker's height from a twentieth of the card's ${where}, px`).toBeLessThanOrEqual(HALF)
      expect(seen.wingspan.w, `the wingspan's symbol is drawn ${where}`).toBeGreaterThan(2)
      expect(seen.leaning, 'parts of the card in the reveal that are laid out against a box outside the card').toEqual([])
    })
  } else {
    test('no bird of the daily puzzle\'s first 120 days has the Swift Start marker in this build, so no reveal draws a card with it', () => {
      expect(DAY).toBeUndefined()
    })
  }
})
