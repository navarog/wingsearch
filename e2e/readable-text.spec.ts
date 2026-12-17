import { Locator, Page } from '@playwright/test'
import { FAN_ART_FILTER } from '../src/app/store/fan-art-filter'
import { test, expect, tiles, openFilters, showList, searchBox, firstPage } from './fixtures'
import { tile } from './filter-controls'
import { FILTERS_BESIDE } from '../src/app/search/filters-beside'
import { PaintedText, contrast, paintedTexts, rgb } from './contrast'

// The page's own text has to stand out from its ground: 4.5 to 1, and 3 to 1 for large type and for
// a symbol of the icon font (contrast.ts has the measure). A switched-off filter used to be drawn at
// half strength, words and picture together, which left its number at 2 to 1: the habitat counts as
// the page opens, the rulings switch, the Fan Art Pack's, the name of an expansion that is switched
// off. A tile and a switch of the filters say what they are set to in a word, by their word's
// weight and line and by their edge, and nothing of them is drawn at less than full strength.
// (The Fan Art Pack's switch is drawn only while the site has that filter,
// src/app/store/fan-art-filter.ts: it is read here when it is there, and must not be there otherwise.) These tests read what the browser painted, on the views named in their titles, and fail on any
// text of the page's own that is under its line. Each runs at 1280x800 and at 390x844. A view they
// do not open is not held: the rules question page, the note of the historical plates' pack, which
// a visitor who chooses the plates is shown, and the list of plate credits, which the page of every
// bird that has a plate opens, for three. The credit under the plate of a bird's page is text of
// that page for every visitor, and is read with it.
//
// Not held to the line here: the faces of the cards, which follow the printed cards, and text on a
// picture. The footer's text is on a picture and is not
// looked at. The site's name was under 3 to 1 while the page stood on a picture; it is in the
// page's ink now, 10.8 to 1 on the page's plain ground by the two colours, and is still not read
// here: to this measure it stands on a picture, the bird's behind the page's head;
// look-list.spec.ts holds its colour against the ground's token, at 3 to 1, where the name is
// drawn, and not the pixels behind it; where the tips of the bird's wing feathers reach the name
// is told in CLAUDE.md, "The list on the page's ground".
// The cross that closed a bonus card was the other thing known to be under its line, white at half
// strength over the dimmed list; a bonus card opens as a page now, and what leaves it is the word
// "Back" in its bar, which is read here like any text (bonus-card-cross.spec.ts holds its edge).

const say = (text: PaintedText) => `${text.where} "${text.text}": ${text.color} on ${text.ground} is `
  + `${text.ratio.toFixed(2)} to 1, and ${text.size}px${text.icon ? ' of the icon font' : ''} needs ${text.line}`

/** The page's own texts that are under their line, as a failure prints them. */
const faint = (texts: PaintedText[]) => texts.filter(text => !text.face && text.ratio !== null && text.ratio < text.line).map(say)

const at = (texts: PaintedText[], place: string) => texts.filter(text => text.where.includes(place))
/** The numbers on the tiles that carry a count of the list, by their own element. */
const numbers = (texts: PaintedText[]) => texts.filter(text => /\.tile-n$/.test(text.where))
const symbol = (texts: PaintedText[], name: string) => texts.filter(text => text.icon && text.text.endsWith(name))

// The switches of the filters that are a symbol and words, and their symbols.
const SWITCHES = FAN_ART_FILTER ? ['rulings-toggle', 'fan-art-toggle'] : ['rulings-toggle']
const SYMBOLS = FAN_ART_FILTER ? ['gavel', 'palette'] : ['gavel']

// The filters. Their first two groups are six tiles that each carry a count of the list: the three
// kinds of card and the three habitats. They stand beside the list in a window from 1080px wide
// (src/app/search/filters-beside.ts) and in the list's place in a narrower one, where the list is
// not drawn while they are shown.
const FILTERS = 'app-search aside.filters'
const beside = (page: Page) => page.viewportSize().width >= FILTERS_BESIDE

/** Nothing is still fading or sliding: a text half-way through a fade measures fainter than it is. */
async function settled(page: Page) {
  await page.evaluate(() => document.fonts.ready)
  await expect.poll(() => page.evaluate(() => document.getAnimations().filter(a => a.playState === 'running').length)).toBe(0)
}

/**
 * The list with the cookie question answered, so that the question is not what a test reads.
 * `cards`: the list's first page, which is eighteen cards made up to whole rows.
 */
async function openList(page: Page, baseURL: string, cards = firstPage(page)) {
  await page.context().addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(cards)
}

/**
 * How strongly a tile and everything it holds is drawn: its own strength, its picture's and its
 * words'. A filter that was switched off used to be at half strength, picture and number together.
 */
const strength = (tile: Locator) => tile.evaluate(el =>
  [el, ...Array.from(el.querySelectorAll('*'))].map(part => getComputedStyle(part).opacity).filter((value, at, all) => all.indexOf(value) === at))
/** What says that a tile or a switch is on, beside a colour: how heavy its word is, whether it is underlined, and how wide its edge is. */
const marks = (control: Locator, word: string, edge = '') => control.evaluate((el, [word, edge]) => {
  const said = getComputedStyle(el.querySelector(word))
  const edged = getComputedStyle(edge ? el.querySelector(edge) : el)
  return { weight: Number(said.fontWeight), underlined: said.textDecorationLine.includes('underline'), edge: parseFloat(edged.borderTopWidth) }
}, [word, edge] as const)
/**
 * On beside off, by a least difference and not by any difference: the word of a tile is bold
 * beside a word that is at least two steps of weight lighter, the word of a switch, which is
 * heavy when it is off, is one step heavier, and the edge is wider by a pixel or more. (The
 * underline, which is the plainest of the signs, is held where this is called.)
 */
function expectOnBesideOff(on: { weight: number, edge: number }, off: { weight: number, edge: number }, what: string, heavier = 200) {
  expect(on.weight, `${what}: its word is bold, on`).toBe(700)
  expect(on.weight - off.weight, `${what}: how much heavier its word is, on`).toBeGreaterThanOrEqual(heavier)
  expect(on.edge - off.edge, `${what}: how much wider its edge is, on`).toBeGreaterThanOrEqual(1)
}

async function expectSwitchedOffReadable(page: Page) {
  await openFilters(page)
  await settled(page)
  const texts = await paintedTexts(page, { root: FILTERS })

  // What this is about is on the page: the six tiles that carry a count, of which the three habitats
  // are filtered by nobody, and the switches.
  await expect(page.locator(`${FILTERS} .stats-entry`)).toHaveCount(6)
  await expect(page.locator(`${FILTERS} .stats-entry[data-state="0"]`), 'the habitats, which are no filter').toHaveCount(3)
  expect(numbers(texts), 'the numbers of the six tiles').toHaveLength(6)
  await expect(page.locator(`${FILTERS} .rulings-toggle`)).toHaveAttribute('aria-checked', 'false')
  if (FAN_ART_FILTER) await expect(page.locator(`${FILTERS} .fan-art-toggle`), 'the Fan Art Pack switch is off').toHaveAttribute('aria-pressed', 'false')
  expect(at(texts, 'switch-word'), 'the words of the switches').toHaveLength(SWITCHES.length)
  expect(at(texts, 'switch-n'), 'the counts beside them').toHaveLength(SWITCHES.length)
  expect(at(texts, 'fan-art-count'), 'the count beside the Fan Art Pack switch').toHaveLength(FAN_ART_FILTER ? 1 : 0)
  expect(SYMBOLS.flatMap(name => symbol(texts, name)), 'the switches\' symbols').toHaveLength(SYMBOLS.length)
  expect(symbol(texts, 'palette'), 'the Fan Art Pack switch\'s symbol').toHaveLength(FAN_ART_FILTER ? 1 : 0)
  expect(faint(texts)).toEqual([])
  return texts
}

test('switched off, the counts and the two switches of the filters can be read', async ({ page, baseURL }) => {
  await openList(page, baseURL)
  await expectSwitchedOffReadable(page)

  // The six counts stand once, among the filters, at every width.
  await expect(page.locator('.stats-entry')).toHaveCount(6)
  // Nothing of a tile is at half strength, whether it is on, as a kind of card is, or off, as a habitat is.
  for (const name of ['birds', 'bonus cards', 'forest birds', 'wetland birds']) expect(await strength(tile(page, name)), name).toEqual(['1'])
})

test.describe('at 720px wide, where the filters stand in the list\'s place and the counts at their head', () => {
  test.use({ viewport: { width: 720, height: 800 } })

  test('switched off, the counts and the two switches can be read', async ({ page, baseURL }) => {
    // Four cards stand in a row at this width, so the first page is twenty.
    await openList(page, baseURL, 20)
    await expect(page.locator(`${FILTERS} .stats-entry`)).toHaveCount(6)
    await expectSwitchedOffReadable(page)
    await expect(page.locator('app-display')).toBeHidden()
  })
})

test('switched off still looks switched off beside switched on', async ({ page, baseURL }) => {
  await openList(page, baseURL)
  await openFilters(page)
  await settled(page)
  const [forest, grassland, bonuses] = [tile(page, 'forest birds'), tile(page, 'grassland birds'), tile(page, 'bonus cards')]
  const switches = SWITCHES.map(place => page.locator(`${FILTERS} .${place}`))
  // What a tile is set to is said by a word on its picture, by its word's weight and line and by its
  // picture's edge, and never by how strongly it is drawn: a habitat nobody filters by has no word
  // on its picture, and a kind of card that is in the list says "on".
  await expect(forest.locator('.tile-badge')).toHaveCount(0)
  await expect(bonuses.locator('.tile-badge')).toHaveText('on')
  const was = { forest: await marks(forest, '.tile-name', '.tile-pic'), bonuses: await marks(bonuses, '.tile-name', '.tile-pic') }
  const wasSwitched = await Promise.all(switches.map(each => marks(each, '.switch-word')))
  expect(was.forest, 'a habitat that is no filter').toEqual({ weight: expect.any(Number), underlined: false, edge: expect.any(Number) })
  expect(was.bonuses.underlined, 'a kind of card that is in the list is underlined').toBe(true)
  expectOnBesideOff(was.bonuses, was.forest, 'a kind of card that is in the list, beside a habitat that is no filter')

  await forest.click()
  await grassland.click()
  await grassland.click()
  await bonuses.click()
  await page.locator('.rulings-toggle').click()
  if (FAN_ART_FILTER) await page.locator('.fan-art-toggle').click()
  await expect(page.locator('app-ruling-card').first()).toBeAttached()
  await settled(page)
  await expect(forest.locator('.tile-badge'), 'a habitat birds must have').toHaveText('on')
  await expect(grassland.locator('.tile-badge'), 'a habitat birds must not have').toHaveText('not')
  await expect(bonuses.locator('.tile-badge'), 'bonus cards filtered out').toHaveCount(0)
  for (const each of [forest, grassland, bonuses]) expect(await strength(each), 'how strongly a tile is drawn, whatever it is set to').toEqual(['1'])
  expect(await marks(forest, '.tile-name', '.tile-pic'), 'a habitat birds must have').toEqual(was.bonuses)
  expect(await marks(bonuses, '.tile-name', '.tile-pic'), 'bonus cards filtered out').toEqual(was.forest)
  // Left out is a third look: the word struck through, on an edge that is dashed.
  expect(await grassland.evaluate(el => [getComputedStyle(el.querySelector('.tile-name')).textDecorationLine,
    getComputedStyle(el.querySelector('.tile-pic')).borderTopStyle])).toEqual(['line-through', 'dashed'])

  // The filters with their switches on, and then the whole page: the rulings are now in the list.
  // Beside the list the filters leave it in sight. In the list's place they are hidden first, as a
  // visitor hides them to see what was found.
  const on = await paintedTexts(page, { root: FILTERS })
  expect((await page.locator(`${FILTERS} .stats-entry .tile-badge`).allTextContents()).map(word => word.trim()).sort(),
    'the words on the pictures of the six tiles').toEqual(['not', 'on', 'on', 'on'])
  expect(at(on, 'tile-badge').length, 'the words on the pictures, as painted').toBeGreaterThanOrEqual(4)
  expect(faint(on)).toEqual([])
  await showList(page)
  await settled(page)
  const whole = await paintedTexts(page)
  expect(at(whole, 'app-ruling-card').length, 'texts of the rulings in the list').toBeGreaterThan(50)
  expect(faint(whole)).toEqual([])

  // A switch has no picture. On, its word is heavier and underlined and its edge is wider: it is
  // told from off by more than a colour.
  for (const [at, each] of switches.entries()) {
    const [off, now] = [wasSwitched[at], await marks(each, '.switch-word')]
    expect(off.underlined, `${SWITCHES[at]}: off`).toBe(false)
    expect(now.underlined, `${SWITCHES[at]}: on`).toBe(true)
    expectOnBesideOff(now, off, SWITCHES[at], 100)
  }
})

test('with the birds switched off, the habitat counts can still be read', async ({ page, baseURL }) => {
  await openList(page, baseURL)
  await openFilters(page)
  const hummingbirds = (await tile(page, 'hummingbirds').locator('.tile-n').textContent()).trim()
  await tile(page, 'birds').click()
  // No bird is in the list, so each habitat counts none: a habitat's tile counts birds, and none of the
  // hummingbird cards, which the list still holds and their own tile still counts.
  await expect(tile(page, 'birds').locator('.tile-n')).toHaveText('0')
  for (const habitat of ['forest', 'grassland', 'wetland']) await expect(tile(page, `${habitat} birds`).locator('.tile-n')).toHaveText('0')
  expect(Number(hummingbirds), 'hummingbird cards in the list').toBeGreaterThan(0)
  await expect(tile(page, 'hummingbirds').locator('.tile-n')).toHaveText(hummingbirds)
  await settled(page)
  const texts = await paintedTexts(page, { root: FILTERS })
  expect(numbers(texts).map(text => text.text).slice(3), 'the numbers of the three habitats').toEqual(['0', '0', '0'])
  for (const habitat of ['forest', 'grassland', 'wetland']) expect(await strength(tile(page, `${habitat} birds`)), habitat).toEqual(['1'])
  expect(faint(texts)).toEqual([])
})

test('the name of an expansion that is switched off can be read', async ({ page, baseURL }) => {
  await openList(page, baseURL)
  await openFilters(page)
  const sets = page.locator(`${FILTERS} section.fgroup[aria-labelledby="fg-expansions"] button.tile`)
  await expect(sets).toHaveCount(5)
  const [base, european] = [sets.nth(0), sets.nth(1)]
  const on = await marks(european, '.tile-name', '.tile-pic')
  // Switched off, and still the tile the pointer and the keyboard are on.
  await european.click()
  await expect(european).toHaveAttribute('aria-pressed', 'false')
  await settled(page)

  const texts = await paintedTexts(page, { root: `${FILTERS} section.fgroup[aria-labelledby="fg-expansions"]` })
  expect(at(texts, 'tile-name')).toHaveLength(5)
  expect(faint(texts)).toEqual([])
  // Off shows in more ways than a colour, and in none of them by how strongly the tile is drawn:
  // its picture has no word on it, where a set that is on says "on", its name is lighter and not
  // underlined, and its picture's edge is thinner.
  expect(await strength(european), 'a set that is switched off').toEqual(['1'])
  expect(await strength(base), 'a set that is on').toEqual(['1'])
  await expect(european.locator('.tile-badge')).toHaveCount(0)
  await expect(base.locator('.tile-badge')).toHaveText('on')
  const off = await marks(european, '.tile-name', '.tile-pic')
  expect(await marks(base, '.tile-name', '.tile-pic')).toEqual(on)
  expect([on.underlined, off.underlined]).toEqual([true, false])
  expectOnBesideOff(on, off, 'a set that is on, beside one that is switched off')
})

test('the list as it opens, a search that finds nothing', async ({ page }) => {
  // A first visit.
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await settled(page)
  const opened = await paintedTexts(page, { mark: true })
  expect(opened.length).toBeGreaterThan(150)
  expect(faint(opened)).toEqual([])
  // What opens with the page is read with it: the band at the page's head, the search row, the row
  // under it with the number of cards, and beside the list the filters, which are shown there.
  expect(at(opened, 'h1.count').map(text => text.text), 'the number of cards, in the row under the search row').toEqual(['808 cards'])
  expect(numbers(opened).length, 'the numbers of the six tiles that count the list, where the filters are shown as the page opens').toBe(beside(page) ? 6 : 0)

  await searchBox(page).fill('ospray')
  await expect(page.locator('.suggestion-note')).toBeVisible()
  await settled(page)
  const nothing = await paintedTexts(page)
  expect(at(nothing, 'suggestion-note')).toHaveLength(1)
  expect(faint(nothing)).toEqual([])
})

test('an opened bonus card, its note and its rulings', async ({ page, baseURL }) => {
  await page.context().addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
  await page.goto('card/1000')
  await expect(page.locator('mat-dialog-container .rulings .ruling').first()).toBeAttached()
  await settled(page)
  const texts = await paintedTexts(page, { root: '.cdk-overlay-container' })
  expect(at(texts, 'div.ruling').length, 'texts of the rulings').toBeGreaterThan(5)
  expect(at(texts, 'div.note').length, 'texts of the note').toBeGreaterThan(0)
  // What leaves the card is among them, on a ground that can be read: the word "Back" on its fill.
  const back = texts.filter(text => text.where.includes('button.back'))
  expect(back, 'the word "Back" of the page\'s bar').toHaveLength(1)
  expect(back[0].ratio, '"Back" on its ground').not.toBeNull()
  expect(symbol(texts, 'close'), 'a cross on the page').toHaveLength(0)
  expect(faint(texts)).toEqual([])
})

test("a bird's page: its power in words, the headings of its rulings, and the credit under its plate", async ({
  page, baseURL,
}) => {
  await page.context().addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
  // Osprey: a brown power, rulings it shares with other birds, each under a heading, and a historical
  // plate, which the page shows with its credit under it whatever is chosen as "Bird display".
  await page.goto('card/182')
  await expect(page.locator('.card-page .in-words > h3')).toBeVisible()
  await expect(page.locator('app-species-links a').first()).toBeVisible()
  await expect(page.locator('.card-page app-page-plate figcaption .credit')).not.toBeEmpty()
  // On a phone the related rulings are folded away; a visitor opens them.
  await page.evaluate(() => document.querySelectorAll('details').forEach(fold => { fold.open = true }))
  await expect(page.locator('.card-page .tiles > .power')).toBeVisible()
  await settled(page)

  const texts = await paintedTexts(page, { root: '.cdk-overlay-container' })
  // Beside the drawn card the power stands once, in words: the last tile of the card in words, the words of
  // its kind and then its text. The row is on the tiles' paper whatever the kind of the power, so it
  // is read like any other text of the page and no band is under it.
  const power = at(texts, 'app-card-tiles').filter(text => /strong\.kind|span\.power-text/.test(text.where))
  // The Osprey's text has a symbol in it, so it is two runs of words.
  expect(power.map(text => text.text.slice(0, 14)), 'the kind of the power, then its text')
    .toEqual(['WHEN ACTIVATED', 'All players ga', 'from the suppl'])
  expect(power.map(text => text.face), 'not on the face of a card').toEqual([null, null, null])
  expect(power.map(text => text.ground), 'on paper, not on a picture').not.toContain(null)
  expect(Math.min(...power.map(text => text.ratio)), 'the row on its paper').toBeGreaterThanOrEqual(4.5)
  expect(texts.filter(text => !text.face && text.ground === null), 'nothing of the page beside the cards is on a picture').toEqual([])

  const headings = at(texts, 'div.ruling h4')
  expect(headings.length, 'headings of the rulings').toBeGreaterThan(0)
  expect(at(texts, 'app-species-links').length, 'the species links').toBeGreaterThanOrEqual(3)
  // The credit under the plate: who made it, where the scan is from, why it may be shown, the note
  // about the beak and the button to the list of credits, each on the sheet's paper.
  const credit = at(texts, 'app-page-plate')
  expect(credit.length, 'the lines of the credit under the plate').toBeGreaterThanOrEqual(5)
  expect(credit.map(text => text.ground), 'the credit is on paper, not on a picture').not.toContain(null)
  expect(Math.min(...credit.map(text => text.ratio)), 'the credit on its paper').toBeGreaterThanOrEqual(4.5)
  expect(faint(texts)).toEqual([])

  // The page's soft brown is written in more than one stylesheet. It is one brown on the page.
  const soft = [...headings, ...at(texts, 'app-bonus-strip span.subtitle'), ...at(texts, 'app-bonus-strip div.bonus-card-condition')]
  expect(soft.length, 'the headings, and the soft lines of the row of bonus cards').toBeGreaterThan(headings.length + 1)
  expect([...new Set(soft.map(text => text.color))], 'one soft brown').toHaveLength(1)
})

// The line about the beak of a bird's Fan Art Pack card stands under the card's tiles on the birds whose
// pack card faces another way, which the Osprey's does not. Its stylesheet writes the page's ink
// and the page's soft brown again: the line is read here, and its two colours are the page's.
test("a bird whose Fan Art Pack card faces another way: the line about that beak", async ({ page, baseURL }) => {
  await page.context().addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
  // Abbott's Booby.
  await page.goto('card/263')
  await expect(page.locator('.card-page app-pack-beak .beak-note')).toBeVisible()
  await expect(page.locator('app-species-links a').first()).toBeVisible()
  await settled(page)

  const texts = await paintedTexts(page, { root: '.cdk-overlay-container' })
  const words = [...at(texts, 'div.beak-label'), ...at(texts, 'span.direction')]
  const note = at(texts, 'div.beak-note')
  expect([...words, ...note].map(text => text.text)).toEqual(['Beak direction', 'Fan Art card', 'Regular card', 'The beak filter uses the regular card.'])
  expect([...words, ...note].map(text => text.ground), 'on the sheet\'s paper, not on a picture').not.toContain(null)
  expect(Math.min(...[...words, ...note].map(text => text.ratio)), 'the line on its paper').toBeGreaterThanOrEqual(4.5)
  // One ink and one soft brown on the page: the appendix entry's, and that of the line over the row of bonus cards.
  const ink = at(texts, 'app-bird-card-detail div.note div')
  const soft = at(texts, 'app-bonus-strip span.subtitle')
  expect(Math.min(ink.length, soft.length), 'the page\'s own running text and its soft line').toBeGreaterThan(0)
  expect([...new Set([...words, ...ink].map(text => text.color))], 'one ink').toHaveLength(1)
  expect([...new Set([...note, ...soft].map(text => text.color))], 'one soft brown').toHaveLength(1)
  expect(faint(texts)).toEqual([])
})
