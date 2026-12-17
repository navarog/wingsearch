import { resolve } from 'node:path'
import { Locator, Page } from '@playwright/test'
import { PNG } from 'pngjs'
import { test, expect, tiles, searchBox, closeFilters, filtersOpen, headAtRest } from './fixtures'

// The letters of the page's head with the caret in the search field and without, in a browser that
// draws letters as the workflow's machine draws them.
//
// A machine draws the edge of a letter in one of two ways: with one coverage for a pixel, in greys,
// or with a coverage of its own for each of the pixel's three colours, which shows as coloured
// fringes when a picture is enlarged. A browser draws letters the second way only in a layer that
// has a ground of its own under every letter of it; in any other layer it draws them the first way.
// A browser also draws the caret of a text field in a layer of its own, and what is painted after
// the caret, where it cannot be drawn under it, in a layer above the caret's.
//
// In a window from 1024px the head's thin form stands in the search row beside the field's bar
// (December 2026). While its doors were painted after the bar, they were in that upper layer with
// the bar's button whenever the caret was in the field: their letters stand on the row's ground,
// which that layer does not have, so every letter of the layer changed its drawing each time the
// caret came and went: the doors' and the button's. On a machine that draws letters in greys
// nothing shows, which is why the tests of the search field's outline were green there and red in
// the workflow. The thin head is painted before the bar now (src/app/band/thin-head.component.scss).
//
// This file starts its browser with a font configuration that asks for the second way
// (e2e/letters-in-colours.conf), so that it holds the letters on a machine of either kind.
// e2e/header-hop.spec.ts holds the same by what the page computes and by the browser's layers.
const asTheWorkflowDraws = Object.fromEntries(Object.entries({ ...process.env, FONTCONFIG_FILE: resolve('e2e/letters-in-colours.conf') })
  .filter((entry): entry is [string, string] => entry[1] !== undefined))
test.use({ launchOptions: { env: asTheWorkflowDraws } })

type Box = [left: number, top: number, right: number, bottom: number]

/** The pixels of the head's rows, taken as the tests of the search field's outline take theirs. */
async function picture(page: Page) {
  const foot = await page.locator('app-search .fieldrow').evaluate(row => Math.ceil(row.getBoundingClientRect().bottom))
  return PNG.sync.read(await page.screenshot({ clip: { x: 0, y: 0, width: page.viewportSize().width, height: foot }, scale: 'css', animations: 'disabled', caret: 'hide' }))
}

/** Where the letters of a part stand, with a pixel around them; `null` for a part that is not drawn. */
const lettersOf = (part: Locator) => part.evaluateAll(parts => {
  const drawn = parts.find(one => one.getClientRects().length && getComputedStyle(one).visibility === 'visible')
  if (!drawn) return null
  const words = document.createRange()
  words.selectNodeContents(drawn)
  // A text field's words are no node of the page: the first 300px of its box hold them, clear of the bar's round end.
  const { left, top, right, bottom } = drawn instanceof HTMLInputElement ? drawn.getBoundingClientRect() : words.getBoundingClientRect()
  return (drawn instanceof HTMLInputElement ? [left + 6, top + 6, left + 306, bottom - 6] : [left - 1, top - 1, right + 1, bottom + 1]).map(Math.round) as [number, number, number, number]
})

const pixel = (shot: PNG, x: number, y: number) => [...shot.data.subarray(4 * (y * shot.width + x), 4 * (y * shot.width + x) + 3)]

/**
 * How many pixels of a box lie between its ground and its ink, and of those how many have their
 * three colours at different shares of that way: letters drawn in greys have none.
 */
function edges(shot: PNG, [left, top, right, bottom]: Box) {
  const seen = new Map<string, number>()
  for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) seen.set(pixel(shot, x, y).join(), (seen.get(pixel(shot, x, y).join()) ?? 0) + 1)
  const colours = [...seen].sort((a, b) => b[1] - a[1]).map(([colour]) => colour.split(',').map(Number))
  const ground = colours[0]
  const far = (colour: number[]) => colour.reduce((sum, channel, i) => sum + Math.abs(channel - ground[i]), 0)
  const ink = colours.reduce((furthest, colour) => far(colour) > far(furthest) ? colour : furthest, ground)
  let [between, coloured] = [0, 0]
  for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) {
    const shares = pixel(shot, x, y).flatMap((channel, i) => ink[i] === ground[i] ? [] : [(channel - ground[i]) / (ink[i] - ground[i])])
    if (!shares.length || shares.every(share => share < 0.02) || shares.every(share => share > 0.98)) continue
    between++
    if (Math.max(...shares) - Math.min(...shares) > 0.15) coloured++
  }
  return { between, coloured }
}

/** How many pixels of a box differ between two pictures, by more than 2 of 255 in a colour: as the outline's tests count. */
function differ(a: PNG, b: PNG, [left, top, right, bottom]: Box) {
  let pixels = 0
  for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++)
    if (pixel(a, x, y).some((channel, i) => Math.abs(channel - pixel(b, x, y)[i]) > 2)) pixels++
  return pixels
}

/**
 * Whether this browser draws letters in colours at all: a line of the test's own, black on white, on
 * a page of its own, where nothing of the site can have a say.
 */
async function drawsInColours(page: Page) {
  const own = await page.context().newPage()
  await own.setContent('<body style="margin: 0; background: #fff"><p style="margin: 8px; font: 20px sans-serif; color: #000">Search birds and bonus cards</p>')
  const drawn = edges(PNG.sync.read(await own.screenshot({ clip: { x: 0, y: 0, width: 400, height: 48 }, scale: 'css' })), [0, 0, 399, 47])
  await own.close()
  return { ...drawn, inColours: drawn.coloured > drawn.between / 4 }
}

/** The parts of the head that hold letters, in the band and in the search row. */
const PARTS: [name: string, selector: string][] = [
  ['the band\'s name', 'app-site-band .home .wordmark'],
  ['the band\'s door "Cards"', 'app-site-band .doors .door'],
  ['the band\'s door to Birdle', 'app-site-band .doors app-daily-link a'],
  ['the thin head\'s name', 'app-search .fieldrow app-thin-head .wordmark'],
  ['the thin head\'s door "Cards"', 'app-search .fieldrow app-thin-head .door'],
  ['the thin head\'s door to Birdle', 'app-search .fieldrow app-thin-head app-daily-link a'],
  ['the search field\'s words', 'app-search .perch .main-field'],
  ['the bar\'s button "Filters"', 'app-search .perch .dockbtn'],
]

/**
 * Holds every letter of the head that is in the window to the same pixels with the caret in the
 * field and without: the caret in, out, and in again. Returns the parts it held.
 */
async function sameLettersWithTheCaret(page: Page, form: string) {
  const height = (await picture(page)).height
  const parts: [string, Box][] = []
  for (const [name, selector] of PARTS) {
    const letters = await lettersOf(page.locator(selector))
    if (letters && letters[1] >= 0 && letters[3] < height) parts.push([name, letters])
  }
  const field = searchBox(page)
  const never = await picture(page)
  await field.evaluate((input: HTMLElement) => input.focus({ preventScroll: true }))
  await expect(field).toBeFocused()
  const withCaret = await picture(page)
  await field.evaluate((input: HTMLElement) => input.blur())
  const without = await picture(page)
  await field.evaluate((input: HTMLElement) => input.focus({ preventScroll: true }))
  await expect(field).toBeFocused()
  const again = await picture(page)
  await field.evaluate((input: HTMLElement) => input.blur())

  for (const [name, letters] of parts) {
    const drawn = edges(never, letters)
    expect.soft(drawn.between, `${form}: ${name} has letters to look at, in the box ${letters}`).toBeGreaterThan(20)
    // At rest every letter of the head is drawn as this browser draws letters: none stands in a layer without a ground of its own.
    expect.soft(drawn.coloured, `${form}: the coloured ones among the ${drawn.between} edge pixels of ${name}, at rest`).toBeGreaterThan(drawn.between / 4)
    // The first of the pictures is the page as it is drawn at rest; the others are with the caret in the field, without it and with it again.
    expect.soft([differ(never, withCaret, letters), differ(withCaret, without, letters), differ(without, again, letters)],
      `${form}: pixels of ${name} that differ when the caret comes, goes and comes again (at rest ${drawn.coloured} of its ${drawn.between} edge pixels are coloured, `
      + `with the caret in the field ${edges(withCaret, letters).coloured} of ${edges(withCaret, letters).between})`).toEqual([0, 0, 0])
  }
  return { parts: parts.map(([name]) => name), never }
}

test('in a browser that draws letters in colours, every letter of the page\'s head is the same pixels with the caret in the search field and without, '
  + 'with the head thin and with the head tall again', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the head has two forms from 1024px of window: the desktop project')
  // This browser draws its letters in colours. Where a machine's browser does not follow the font
  // configuration, the pictures say nothing of what this test is for; in the workflow it always does.
  const own = await drawsInColours(page)
  if (process.env.CI) expect(own.inColours, `the workflow's browser draws letters in colours (${own.coloured} of ${own.between} edge pixels of a line of the test's own are coloured)`).toBe(true)
  test.skip(!own.inColours, `this machine's browser draws letters in greys whatever the font configuration says (${own.coloured} of ${own.between} edge pixels of a line of the test's own are coloured)`)

  await page.goto('./')
  await expect(tiles(page).first()).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  // The bar holds its button to the filters while the band has scrolled away and the filters are closed.
  if (await filtersOpen(page)) await closeFilters(page)
  await page.evaluate(() => scrollTo(0, 700))
  await expect(page.locator('app-search .perch .dockbtn'), 'the bar\'s button to the filters, down the list').toBeVisible()
  await headAtRest(page)


  const thin = await sameLettersWithTheCaret(page, 'thin')
  expect(thin.parts, 'the parts of the thin head and of the bar whose letters were held').toEqual(expect.arrayContaining(['the thin head\'s name', 'the search field\'s words', 'the bar\'s button "Filters"']))

  await page.evaluate(() => scrollTo(0, 0))
  await headAtRest(page)
  await expect(page.locator('app-site-band .wordmark'), 'the band\'s name, at the page\'s top').toBeVisible()
  const tall = await sameLettersWithTheCaret(page, 'tall again')
  expect(tall.parts, 'the parts of the band and of the bar whose letters were held').toEqual(['the band\'s name', 'the band\'s door "Cards"', 'the band\'s door to Birdle', 'the search field\'s words'])
})
