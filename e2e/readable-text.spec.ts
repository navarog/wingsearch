import { Page } from '@playwright/test'
import { FAN_ART_FILTER } from '../src/app/store/fan-art-filter'
import { test, expect, tiles, openFilters, showList, searchBox, firstPage } from './fixtures'
import { FILTERS_BESIDE } from '../src/app/search/filters-beside'
import { PaintedText, contrast, paintedTexts, rgb } from './contrast'

// The page's own text has to stand out from its ground: 4.5 to 1, and 3 to 1 for large type and for
// a symbol of the icon font (contrast.ts has the measure). A switched-off filter used to be drawn at
// half strength, words and picture together, which left its number at 2 to 1: the habitat counts as
// the page opens, the rulings switch, the Fan Art Pack's, the name of an expansion that is switched
// off. (The Fan Art Pack's switch is drawn only while the site has that filter,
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
const symbol = (texts: PaintedText[], name: string) => texts.filter(text => text.icon && text.text.endsWith(name))

// The switches of the filters that are a symbol and words, and their symbols.
const SWITCHES = FAN_ART_FILTER ? ['rulings-toggle', 'fan-art-toggle'] : ['rulings-toggle']
const SYMBOLS = FAN_ART_FILTER ? ['gavel', 'palette'] : ['gavel']

// The filters, with the six counts of the list at their head. They stand beside the list in a window
// from 1080px wide (src/app/search/filters-beside.ts) and in the list's place in a narrower one,
// where the list is not drawn while they are shown.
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

// The stats bar: bonus cards, hummingbirds, birds, then the three habitats.
const stat = (page: Page, n: number) => page.locator('app-stats .stats-entry').nth(n)
const [BONUSES, BIRDS, FOREST, GRASSLAND] = [0, 2, 3, 4]
const strength = (page: Page, n: number) => stat(page, n).locator('picture').evaluate(el => getComputedStyle(el).opacity)

async function expectSwitchedOffReadable(page: Page) {
  await openFilters(page)
  await settled(page)
  const texts = await paintedTexts(page, { root: FILTERS })

  // What this is about is on the page: the three habitats nobody has filtered by, and the switches.
  expect(at(texts, 'stats-entry.inactive'), 'habitat counts that are switched off').toHaveLength(3)
  expect(at(texts, 'rulings-toggle.inactive'), 'the rulings switch, off').toHaveLength(1)
  expect(at(texts, 'fan-art-toggle.inactive'), 'the Fan Art Pack switch, off').toHaveLength(FAN_ART_FILTER ? 1 : 0)
  expect(at(texts, 'fan-art-count'), 'the count beside it').toHaveLength(FAN_ART_FILTER ? 1 : 0)
  expect(SYMBOLS.flatMap(name => symbol(texts, name)), 'the switches\' symbols').toHaveLength(SYMBOLS.length)
  expect(symbol(texts, 'palette'), 'the Fan Art Pack switch\'s symbol').toHaveLength(FAN_ART_FILTER ? 1 : 0)
  expect(faint(texts)).toEqual([])
  return texts
}

test('switched off, the counts and the two switches of the filters can be read', async ({ page, baseURL }) => {
  await openList(page, baseURL)
  const texts = await expectSwitchedOffReadable(page)

  // The counts stand among the filters at every width, on the ground the switches stand on.
  await expect(page.locator('app-stats')).toHaveCount(1)
  await expect(page.locator(`${FILTERS} app-stats`)).toHaveCount(1)
  expect(at(texts, 'stats-entry.inactive')[0].ground).toBe(at(texts, 'rulings-toggle')[0].ground)
})

test.describe('at 720px wide, where the filters stand in the list\'s place and the counts at their head', () => {
  test.use({ viewport: { width: 720, height: 800 } })

  test('switched off, the counts and the two switches can be read', async ({ page, baseURL }) => {
    // Four cards stand in a row at this width, so the first page is twenty.
    await openList(page, baseURL, 20)
    await expect(page.locator(`${FILTERS} app-stats`)).toHaveCount(1)
    await expectSwitchedOffReadable(page)
    await expect(page.locator('app-display')).toBeHidden()
  })
})

test('switched off still looks switched off beside switched on', async ({ page, baseURL }) => {
  await openList(page, baseURL)
  await openFilters(page)
  await settled(page)
  const off = await paintedTexts(page, { root: FILTERS })
  // A count's picture is what says "off": it is at half strength, the number is not.
  expect(await strength(page, FOREST)).toBe('0.5')
  expect(await strength(page, BONUSES)).toBe('1')

  await stat(page, FOREST).click()
  await stat(page, GRASSLAND).click()
  await stat(page, GRASSLAND).click()
  await stat(page, BONUSES).click()
  await page.locator('.rulings-toggle').click()
  if (FAN_ART_FILTER) await page.locator('.fan-art-toggle').click()
  await expect(page.locator('app-ruling-card').first()).toBeAttached()
  await settled(page)
  expect(await strength(page, FOREST), 'a habitat birds must have').toBe('1')
  expect(await strength(page, GRASSLAND), 'a habitat birds must not have').toBe('1')
  expect(await strength(page, BONUSES), 'bonus cards filtered out').toBe('0.5')

  // The filters with their switches on, and then the whole page: the rulings are now in the list.
  // Beside the list the filters leave it in sight. In the list's place they are hidden first, as a
  // visitor hides them to see what was found.
  const on = await paintedTexts(page, { root: FILTERS })
  expect(faint(on)).toEqual([])
  await showList(page)
  await settled(page)
  const whole = await paintedTexts(page)
  expect(at(whole, 'app-ruling-card').length, 'texts of the rulings in the list').toBeGreaterThan(50)
  expect(faint(whole)).toEqual([])

  // The switches have no picture, only a colour. On and off are as far apart as two greys can
  // be told apart at a glance: 2 to 1 between them, measured the way text is measured against a ground.
  for (const place of SWITCHES) {
    const [was, is] = [at(off, place)[0], at(on, place)[0]]
    expect(contrast(rgb(was.color), rgb(is.color)), `${place}: off (${was.color}) beside on (${is.color})`).toBeGreaterThanOrEqual(2)
  }
  for (const name of SYMBOLS) {
    const [was, is] = [symbol(off, name)[0], symbol(on, name)[0]]
    expect(contrast(rgb(was.color), rgb(is.color)), `${name}: off (${was.color}) beside on (${is.color})`).toBeGreaterThanOrEqual(2)
  }
})

test('with the birds switched off, the habitat counts can still be read', async ({ page, baseURL }) => {
  await openList(page, baseURL)
  await openFilters(page)
  await stat(page, BIRDS).click()
  await expect(page.locator('app-stats .stats-entry.ignore')).toHaveCount(3)
  await settled(page)
  const texts = await paintedTexts(page, { root: FILTERS })
  expect(at(texts, 'stats-entry.inactive.ignore')).toHaveLength(3)
  expect(faint(texts)).toEqual([])
})

test('the name of an expansion that is switched off can be read', async ({ page, baseURL }) => {
  await openList(page, baseURL)
  await openFilters(page)
  await page.locator('.expansion-wrapper mat-select').click()
  const options = page.locator('.expansion-option')
  await expect(options).toHaveCount(5)
  // Switched off, and still the option the pointer and the keyboard are on: its ground is the darkest.
  await options.nth(1).click()
  await expect(options.nth(1)).not.toHaveClass(/mdc-list-item--selected/)
  await settled(page)

  const texts = await paintedTexts(page, { root: '.mat-mdc-select-panel' })
  expect(at(texts, 'option-content')).toHaveLength(5)
  expect(faint(texts)).toEqual([])
  // Off shows in two ways. Its picture is at half strength, as on a count. And because a picture
  // that is pale by itself hardly shows that, and the list has no checkbox, its name is as far from
  // a selected name as the two switches are off from on.
  const icon = (n: number) => options.nth(n).locator('.option-icon').evaluate(el => getComputedStyle(el).opacity)
  expect(await icon(1)).toBe('0.5')
  expect(await icon(0)).toBe('1')
  expect(await options.nth(1).evaluate(el => getComputedStyle(el).opacity), 'the option itself').toBe('1')
  const [on, off] = at(texts, 'option-content')
  expect(contrast(rgb(off.color), rgb(on.color)), `off (${off.color}) beside on (${on.color})`).toBeGreaterThanOrEqual(2)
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
  expect(at(opened, 'stats-entry').length, 'the six counts, where the filters are shown as the page opens').toBe(beside(page) ? 6 : 0)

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
