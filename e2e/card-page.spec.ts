import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Locator, Page, Request } from '@playwright/test'
import { test, expect, expectPath, searchBox, tabToBack, tiles, firstPage } from './fixtures'
import { LISTED } from './languages-today'
import { type Frame, holdBack, holdToLose, watchThePage } from './page-watch'

// The page of a bird or a hummingbird card. It is the card's dialog at the size of the window:
// a bar that stays at the top, and under it, on the page's ground, a sheet with the card's name
// and two containers: "Card", with the card, what the card says in words, the appendix entry, the
// bonus cards and the rulings, and "Bird", with what the site has of the bird itself.
// back-forward.spec.ts, keyboard-and-names.spec.ts and view-address.spec.ts hold what the dialog
// did before (the address, Back and Forward, the focus, the view in the address); this file holds
// what the page adds: the first request, the first screen, a phone, the bar and its "Back", the
// keyboard. way-back.spec.ts holds where "Back", Escape and the browser's Back lead from every
// place a card is opened from, and card-page-sign.spec.ts the bar and the sheet of a page whose
// files are late.

const WOODPECKER = { id: 2, name: 'Acorn Woodpecker' }
const KINGFISHER = { id: 27, name: 'Belted Kingfisher' }
const MOORHEN = { id: 88, name: 'Common Moorhen' }
// A short column of text beside the card: its bonus cards stand right under the card and its links.
const WOODCOCK = { id: 13, name: 'American Woodcock' }
// The card whose species links cannot be fetched in the test of a page that loads. Every card of the site has
// links, so a page that shows none is one whose file of links did not come. It is the page of the Rufous-Naped
// Wren, the one card that had no links until 17 December 2026.
const LINKS_LOST = { id: 672, name: 'Rufous-Naped Wren' }
// The card the page was looked at on when its power stood on it twice.
const BOOBY = { id: 263, name: 'Abbott\'s Booby' }
const BOOBY_POWER = 'Draw 3 bonus cards, then discard 2. You may discard bonus cards you did not draw this turn.'
// A bird of a fan-designed pack, and one that has no power.
const FLYCATCHER = { id: 573, name: 'Acadian Flycatcher', scientific: 'Empidonax virescens' }
const SWAN = { id: 235, name: 'Trumpeter Swan' }
// Thirteen rulings and a card in the Fan Art Pack: every part a page can have, and one of the longest pages.
const VULTURE = { id: 237, name: 'Turkey Vulture' }
const WOODSTAR = { id: 2000, name: 'Amethyst Woodstar' }
const ANATOMIST = { id: 1000, name: 'Anatomist' }

const dialog = (page: Page) => page.getByRole('dialog')
/** The page: what scrolls. */
const scroller = (page: Page) => page.locator('.card-page')
const bar = (page: Page) => page.locator('.card-page app-card-page-bar')
const sheet = (page: Page) => page.locator('.card-page .sheet')
/** The bar's way out: "Back", which leaves the card. */
const back = (page: Page) => bar(page).getByRole('button', { name: 'Back', exact: true })
/** What the card says in words: open under its heading, beside the card or under it. */
const inWords = (page: Page) => sheet(page).locator('.in-words')
/** Its tiles, a label over every value, and last of them the power. */
const wordTiles = (page: Page) => inWords(page).locator('app-card-tiles .tiles > .tile')
/** From this width of window the bar begins with the link to the list. */
const HAS_LINK = 860
/** How tall the bar is with the pair in it, which a bird's page has, and without. */
const BAR = { paired: 64, plain: 60 }

// What the Acorn Woodpecker's tiles are drawn with, by the names of their symbols: points, habitat,
// food cost, nest, egg limit, wingspan, beak direction and the continents on the card's map.
const WOODPECKER_TILES = [['point'], ['forest'], ['seed', 'seed', 'seed'], ['cavity'], ['smallegg'], ['wingspan'],
  ['beak_pointing_right'], ['North America', 'Central America']]
const symbols = (tile: Locator) => tile.evaluateAll(all =>
  all.map(el => Array.from(el.querySelectorAll('img')).map(img => img.alt).filter(Boolean)))

/**
 * The card's page is open and complete: the card is drawn, the fonts are in, the species links have
 * arrived, the page shows what it holds (it holds that back until the symbols and the fonts are here),
 * and it has its size: a dialog opens at four fifths of its size and grows for 150 ms, and until it
 * has grown every box in it is read smaller, and nearer the middle of the window, than it stands.
 */
async function shown(page: Page, card: { id: number, name: string }) {
  await expectPath(page, `card/${card.id}`)
  await expect(dialog(page)).toHaveAccessibleName(card.name)
  await expect(sheet(page).locator('.card-content .title')).toHaveText(card.name)
  await expect(sheet(page).locator('.rail.links-pending')).toHaveCount(0)
  await expect(page.locator('.card-page.arriving')).toHaveCount(0)
  await expect(page.locator('.mat-mdc-dialog-surface', { has: scroller(page) })).toHaveCSS('transform', 'none')
  await page.evaluate(() => document.fonts.ready)
}

async function open(page: Page, card: { id: number, name: string }) {
  await page.goto(`card/${card.id}`)
  await shown(page, card)
}

const box = async (locator: Locator) => {
  const found = await locator.first().boundingBox()
  expect(found, `${locator} is drawn`).not.toBeNull()
  return found
}

/** How many characters each line of a text holds, as the browser broke it. */
const lineLengths = (text: Locator) => text.evaluate(el => {
  const lines = new Map<number, number>()
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  const range = document.createRange()
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    for (let i = 0; i < node.textContent.length; i++) {
      range.setStart(node, i)
      range.setEnd(node, i + 1)
      const rect = range.getClientRects()[0]
      if (!rect) continue
      const line = Math.round(rect.top)
      lines.set(line, (lines.get(line) || 0) + 1)
    }
  }
  return [...lines.entries()].sort(([a], [b]) => a - b).map(([, length]) => length)
})

// ---- the first request ----

test('a card\'s address is answered with the card\'s own page, and the app then lays its page over the list', async ({ page }) => {
  const response = await page.goto(`card/${WOODPECKER.id}`)
  // What a visitor who follows a link, a crawler and a link preview are sent: the card's own file
  // with status 200, as GitHub Pages answers the address, not the page for an unknown address.
  expect(response.status()).toBe(200)
  const served = await response.text()
  expect(served).toContain('<title>Acorn Woodpecker – Wingspan bird card | Wingsearch</title>')
  expect(served).toMatch(/<article class="card-summary"[^>]*>\s*<h1>Acorn Woodpecker<\/h1>/)

  await shown(page, WOODPECKER)
  await expect(page.locator('.card-summary')).toHaveCount(0)
  await expect(page).toHaveTitle('Acorn Woodpecker – Wingspan bird card | Wingsearch')
  await expect(sheet(page).locator('h1')).toHaveText(WOODPECKER.name)

  // "Back" leads to the list, which a visitor who came by a link has not seen yet.
  await back(page).click()
  await expect(dialog(page)).toHaveCount(0)
  await expectPath(page, '')
  await expect(tiles(page).first()).toBeVisible()
})

test('a card\'s address shows the card in words to a browser that runs no script', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false })
  await context.route(url => !url.href.startsWith(new URL(baseURL).origin), route => route.abort('blockedbyclient'))
  const page = await context.newPage()
  const response = await page.goto(`card/${WOODPECKER.id}`)
  expect(response.status()).toBe(200)
  await expect(page.locator('.card-summary h1')).toHaveText(WOODPECKER.name)
  await expect(page.locator('.card-summary')).toContainText('Gain 1 seed from the birdfeeder')
  await context.close()
})

test('an address that names no card is answered as an unknown address, and shows the list', async ({ page }) => {
  const response = await page.goto('card/99999')
  expect(response.status()).toBe(404)
  await expect(tiles(page).first()).toBeVisible()
  await expect(dialog(page)).toHaveCount(0)
})

// ---- a wide screen ----

for (const [width, height] of [[1280, 800], [1920, 1080]]) {
  test(`at ${width}x${height} the first screen holds the name, the card in words, the start of the appendix entry and the card${height < 900 ? ' but for its foot' : ''}`,
    async ({ page, isMobile }) => {
      test.skip(isMobile, 'a wide screen')
      await page.setViewportSize({ width, height })
      await open(page, WOODPECKER)

      const card = await box(sheet(page).locator('.card-content'))
      const name = await box(sheet(page).locator('h1'))
      const words = inWords(page)
      const said = await box(words.locator('app-card-tiles'))
      const entry = await box(sheet(page).locator('.note > div'))
      for (const [what, part] of Object.entries({ name, 'card in words': said }))
        expect(part.y + part.height, `the ${what} ends on the first screen`).toBeLessThanOrEqual(height)
      // The appendix entry has begun: its heading and three of its lines.
      const lineHeight = await sheet(page).locator('.note > div').evaluate(el => parseFloat(getComputedStyle(el).lineHeight))
      expect(entry.y + 3 * lineHeight, 'three lines of the appendix entry').toBeLessThanOrEqual(height)

      // What the card says in words stands open under its heading, a label over every value and
      // the power last: nothing of it is folded, and on a wide screen the page has no fold at all.
      await expect(sheet(page).locator('details')).toHaveCount(0)
      await expect(words.locator('> h3')).toHaveText('The card in words')
      await expect(sheet(page).locator('app-card-tiles')).toHaveCount(1)
      await expect(sheet(page).locator('.how .power, .sheet > .power')).toHaveCount(0)
      for (const tile of await wordTiles(page).all()) await expect(tile).toBeVisible()
      expect(await symbols(words.locator('.tile:not(.power)'))).toEqual(WOODPECKER_TILES)

      // The text is beside the card, in a column made for reading: wider than the 360px the dialog
      // gave it, and a line of the appendix entry is neither a newspaper column nor the width of
      // the window.
      expect(said.x, 'the card in words stands beside the card').toBeGreaterThan(card.x + card.width)
      expect(entry.x, 'the appendix entry stands beside the card').toBeGreaterThan(card.x + card.width)
      expect(entry.y, 'and under the card in words').toBeGreaterThan(said.y + said.height)
      expect(entry.width).toBeGreaterThan(480)
      expect(entry.width).toBeLessThan(600)
      const lines = await lineLengths(sheet(page).locator('.note > div'))
      const full = lines.slice(0, -1)
      expect(full.length, 'the appendix entry runs over several lines').toBeGreaterThan(2)
      const average = full.reduce((sum, length) => sum + length, 0) / full.length
      expect(average, `characters to a line (${lines.join(', ')})`).toBeGreaterThan(55)
      expect(average, `characters to a line (${lines.join(', ')})`).toBeLessThanOrEqual(80)

      // The site has a historical plate for this bird, and its page shows the plate to every visitor,
      // whatever they chose as "Bird display" (display-and-plate.spec.ts). The plate is no part of
      // the container "Card", which is the same with a plate and without: the card, and beside it
      // a column that reaches the container's right-hand edge. It stands in the container "Bird",
      // which has a column of 320px for it at its right, beside the fan art.
      const columns = (grid: string) =>
        sheet(page).locator(grid).evaluate(el => getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length)
      // Where a container's own room ends at its right: inside its edge and the room it keeps there.
      const inside = (container: string) => sheet(page).locator(container).evaluate(el => {
        const style = getComputedStyle(el)
        return el.getBoundingClientRect().right - parseFloat(style.borderRightWidth) - parseFloat(style.paddingRight)
      })
      const plate = await box(sheet(page).locator('.bird-box > app-page-plate'))
      const fanArt = await box(sheet(page).locator('.bird-box > app-fan-art'))
      expect(await columns('.card-box > .cols')).toBe(2)
      expect(await columns('.bird-box')).toBe(2)
      expect(plate.width, 'the plate\'s column').toBe(320)
      expect(Math.abs(said.x + said.width - await inside('.card-box')), 'the card in words reaches the container\'s right-hand edge')
        .toBeLessThan(1)
      expect(Math.abs(plate.y - fanArt.y), 'the plate begins beside the fan art').toBeLessThan(1)
      expect(plate.x, 'and after it').toBeGreaterThanOrEqual(fanArt.x + fanArt.width)
      expect(Math.abs(plate.x + plate.width - await inside('.bird-box')), 'the plate reaches the container\'s right-hand edge')
        .toBeLessThan(1)
      const paper = await box(sheet(page))
      expect(paper.width, 'the sheet').toBeLessThanOrEqual(Math.min(width, 1180))

      // The card itself begins under the head, 400px wide and 624px tall. A window 900px tall or
      // more has it whole on its first screen; one of 800px has all of it but its foot, the lowest
      // eighth, where the card prints its flavor text.
      expect(card.width, 'the card\'s width').toBe(400)
      const seen = Math.min(height, card.y + card.height) - card.y
      if (height >= 900) expect(seen, 'the card is whole on the first screen').toBe(card.height)
      else expect(seen, 'pixels of the card\'s height on the first screen').toBeGreaterThanOrEqual(540)

      // A bird the site has no plate for has no column kept for one: its fan art has the container
      // "Bird" to itself, and the container "Card" is as it is on a page with a plate.
      await open(page, BOOBY)
      await expect(sheet(page).locator('app-page-plate')).toHaveCount(0)
      expect(await columns('.card-box > .cols')).toBe(2)
      expect(await columns('.bird-box')).toBe(1)
      const alone = await box(inWords(page).locator('app-card-tiles'))
      expect(Math.abs(alone.x + alone.width - await inside('.card-box')), 'the card in words reaches the container\'s right-hand edge')
        .toBeLessThan(1)
      const lone = await box(sheet(page).locator('.bird-box > app-fan-art'))
      expect(Math.abs(lone.x + lone.width - await inside('.bird-box')), 'the fan art reaches the container\'s right-hand edge')
        .toBeLessThan(1)
      expect((await box(sheet(page))).width, 'the sheet').toBeLessThanOrEqual(Math.min(width, 1180))
    })
}

test('a hummingbird card has the same page: the card, its name, and its bonus cards beside it', async ({ page, isMobile }) => {
  await open(page, WOODSTAR)
  await expect(sheet(page).locator('app-hummingbird-card')).toHaveCount(1)
  await expect(sheet(page).locator('h1')).toHaveText(WOODSTAR.name)
  // The card prints no number and no power, so the page has no tile, no fold and no power in words.
  await expect(sheet(page).locator('app-card-tiles, details, .how')).toHaveCount(0)
  await expect(sheet(page).locator('app-bonus-strip li').first()).toBeVisible()
  if (!isMobile) {
    const card = await box(sheet(page).locator('.card-content'))
    const strip = await box(sheet(page).locator('app-bonus-strip'))
    expect(strip.x, 'the bonus cards stand beside the card').toBeGreaterThan(card.x + card.width)
    expect(strip.y, 'and not under it').toBeLessThan(card.y + card.height)
  }
})

// The card draws some of its text in the colour of what is around it. The sheet has an ink of its
// own for its texts, and that must not reach the card: it is drawn as the list and the link
// previews draw it.
test('the card on the page takes its text colour from the dialog, not from the sheet', async ({ page }) => {
  await open(page, WOODPECKER)
  const colour = (selector: string) => page.locator(selector).first().evaluate(el => getComputedStyle(el).color)
  expect(await colour('.card-page .sheet .card-content')).toBe(await colour('.card-page'))
  expect(await colour('.card-page .sheet .note')).not.toBe(await colour('.card-page'))
})

// A bonus card opens as a page as well: the same bar, without the pair, its name as the page's
// heading and the one container "Card". way-back.spec.ts holds how it is left, and
// bonus-card-cross.spec.ts its "Back".
test('a bonus card opens as a page too: the bar with "Back" and no pair, its name as the heading, and one container', async ({ page }) => {
  await page.goto(`card/${ANATOMIST.id}`)
  await expect(dialog(page)).toHaveAccessibleName(ANATOMIST.name)
  await expect(page.locator('.card-detail-panel')).toHaveClass(/card-page-panel/)
  await expect(scroller(page)).toHaveCount(1)
  await expect(back(page)).toBeVisible()
  await expect(bar(page).locator('.pair')).toHaveCount(0)
  await expect(sheet(page).locator('h1')).toHaveText(ANATOMIST.name)
  await expect(sheet(page).locator('section.box')).toHaveCount(1)
  await expect(sheet(page).locator('.card-box .card-content app-bonus-card')).toHaveCount(1)
  // No cross anywhere on it: "Back" is its way out.
  await expect(dialog(page).getByRole('button', { name: 'Close', exact: true })).toHaveCount(0)
})

// ---- a phone ----

test('on a phone nothing reaches past the screen sideways, the bonus cards scroll inside their own row and the bar stays on top',
  async ({ page, isMobile }) => {
    test.skip(!isMobile, 'a phone')
    await open(page, WOODPECKER)
    const widths = await scroller(page).evaluate(el => ({
      page: [el.scrollWidth, el.clientWidth], window: [document.documentElement.scrollWidth, window.innerWidth],
    }))
    expect(widths.page[0], 'the page is as wide as its content').toBe(widths.page[1])
    expect(widths.window[0]).toBe(widths.window[1])

    // The row of bonus cards is wider than the screen and scrolls by itself; the page stays put.
    const row = sheet(page).locator('app-bonus-strip .strip')
    await row.scrollIntoViewIfNeeded()
    const [content, room] = await row.evaluate(el => [el.scrollWidth, el.clientWidth])
    expect(content, 'the row of bonus cards is wider than the screen').toBeGreaterThan(room)
    expect(room).toBeLessThanOrEqual(widths.window[1])
    await row.evaluate(el => el.scrollTo({ left: 400 }))
    await expect.poll(() => row.evaluate(el => el.scrollLeft)).toBeGreaterThan(100)
    expect(await scroller(page).evaluate(el => [el.scrollLeft, window.scrollX])).toEqual([0, 0])
    // A keyboard reaches the row, which is what lets it be scrolled without a finger.
    await expect(row).toHaveAttribute('tabindex', '0')

    // The bar is at the top of the screen wherever the page is, and over the sheet.
    await scroller(page).evaluate(el => el.scrollTo(0, el.scrollHeight))
    await expect.poll(() => scroller(page).evaluate(el => el.scrollTop)).toBeGreaterThan(800)
    expect((await box(bar(page))).y).toBe(0)
    expect(await page.evaluate(() => !!document.elementFromPoint(innerWidth / 2, 20)?.closest('app-card-page-bar'))).toBe(true)
  })

// ---- what the card says, in words ----

// At both sizes: what the card says in words stands open under its heading, beside the card on a
// wide screen and under it on a phone. It was under a fold, closed when the page opened.
test('what the card says stands open under its heading: a label over every value, and the power last', async ({ page }) => {
  await open(page, WOODPECKER)
  const words = inWords(page)
  await expect(words.locator('> h3')).toHaveText('The card in words')
  // Nothing of it is folded, and nothing has to be pressed for it.
  await expect(words.locator('details, summary, button')).toHaveCount(0)
  const values = wordTiles(page).locator('dd')
  expect(await symbols(words.locator('.tile:not(.power)'))).toEqual(WOODPECKER_TILES)
  for (const tile of await wordTiles(page).all()) await expect(tile).toBeVisible()
  await expect(values.nth(0)).toHaveText('5')
  await expect(values.nth(5)).toHaveText('46 cm')
  // A label over every value, in words: a tile is no longer symbols alone.
  await expect(wordTiles(page).locator('dt')).toHaveText(['Points', 'Habitat', 'food cost', 'Nest', 'Egg limit', 'Wingspan',
    'Beak direction', 'Continents (2)', 'brown power'])
  for (const label of await wordTiles(page).locator('dt').all()) await expect(label).toBeVisible()

  // The power is the last tile: under the others, as wide as the list of them, and nothing of the
  // list comes after it.
  const rows = wordTiles(page)
  await expect(rows).toHaveCount(9)
  const power = rows.last()
  await expect(power).toHaveClass(/(^| )power( |$)/)
  await expect(power).toBeVisible()
  await expect(power.locator('dd')).toHaveText('WHEN ACTIVATED: Gain 1 from the birdfeeder, if available. You may cache it on this bird.')
  // What a screen reader says first of the power's words is the kind of the power, in the card's words.
  await expect(power.locator('strong')).toHaveText('WHEN ACTIVATED:')
  expect(await symbols(power)).toEqual([['seed']])
  const frame = await box(words.locator('app-card-tiles .tiles'))
  const at = { row: await box(power), first: await box(rows.first()), last: await box(rows.nth(7)) }
  expect(at.row.y, 'the power is under the tiles').toBeGreaterThanOrEqual(at.last.y + at.last.height)
  expect(Math.abs(at.row.x - at.first.x), 'it begins where the first tile begins').toBeLessThan(1)
  expect(Math.abs(at.row.x + at.row.width - (frame.x + frame.width)), 'and ends where the list of tiles ends').toBeLessThan(1)
  expect(at.row.y + at.row.height, 'it ends inside the list').toBeLessThanOrEqual(frame.y + frame.height + 0.5)
  expect(frame.y + frame.height - (at.row.y + at.row.height), 'and is the last thing in it').toBeLessThan(3)
  // Its words are set at a size made for reading, and none reaches past the tile.
  expect(await power.locator('.power-text').evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(17)
  expect(await power.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0)
  expect(await scroller(page).evaluate(el => el.scrollWidth - el.clientWidth), 'nothing reaches sideways').toBe(0)
})

// On a first visit a card is opened from a tile. Under the tiles of the card in words the page of this bird has
// the line about the beak of its Fan Art Pack card, which faces the other way (the line stood in the
// "Fan art" part until that part lost what has no picture under it). It is words and no control, and
// it is tried like one: nothing may lie over it, and it may lie on nothing. And every link, button
// and fold line of the page takes a press of its own.
async function expectPageTakesItsPresses(page: Page) {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await tiles(page).first().locator('mat-card').click()
  await shown(page, BOOBY)

  // The beak of the Fan Art card: right under the tiles, in the column of the card in words, with the card's facts.
  const said = inWords(page).locator('app-card-tiles')
  const beak = sheet(page).locator('.in-words > app-card-tiles + app-pack-beak .pack-beak')
  const BEAK = ['.pack-beak', '.beak-label', '.direction', '.beak-note'].map(one => `.card-page .in-words app-pack-beak ${one}`).join(', ')
  await beak.scrollIntoViewIfNeeded()
  await expect(beak, 'the beak\'s line is whole in the window').toBeInViewport({ ratio: 1 })
  const [above, at] = [await box(said), await box(beak)]
  expect(at.y, 'the beak\'s line begins under the tiles').toBeGreaterThanOrEqual(above.y + above.height - 0.5)
  const tried = await misses(page, BEAK)
  expect(tried.checked, 'the beak\'s line and its four rows: the label, the two cards and the note').toBe(5)
  expect(tried.misses, 'something lies over the beak\'s line').toEqual([])
  await expect(beak.locator('.beak-label')).toHaveText('Beak direction')
  await expect(beak.locator('.direction')).toHaveText([/^Fan Art card/, /^Regular card/])
  await expect(beak.locator('.direction img')).toHaveCount(2)
  await expect(beak.locator('.beak-note')).toHaveText('The beak filter uses the regular card.')
  // The power in words stands open above it, as the last tile.
  await expect(wordTiles(page).last().locator('dd')).toHaveText(`WHEN PLAYED: ${BOOBY_POWER}`)

  // Each link, button and fold line of the page, brought into view, takes a press at its middle:
  // on this card, and on one that has every part a page can have.
  const booby = await missedInPage(page)
  expect(booby.checked, `links, buttons and fold lines of ${BOOBY.name}'s page`).toBeGreaterThanOrEqual(5)
  expect(booby.missed, `a press ${BOOBY.name}'s page would miss`).toEqual([])
  await open(page, VULTURE)
  const vulture = await missedInPage(page)
  expect(vulture.checked, `links, buttons and fold lines of ${VULTURE.name}'s page`).toBeGreaterThan(booby.checked)
  expect(vulture.missed, `a press ${VULTURE.name}'s page would miss`).toEqual([])
}

/**
 * The links, buttons and fold lines of the open page that would not take a press at their middle,
 * each brought into view first. A link broken over two lines is pressed on its first line.
 */
function missedInPage(page: Page): Promise<{ checked: number, missed: string[] }> {
  return page.evaluate(() => {
    const describe = (el: Element) => (el.getAttribute('aria-label') || el.textContent.trim().replace(/\s+/g, ' ').slice(0, 30))
      + ` <${el.tagName.toLowerCase()} class="${el.className}">`
    const missed: string[] = []
    let checked = 0
    for (const el of Array.from(document.querySelectorAll('.card-page a, .card-page button, .card-page summary'))) {
      if (!el.checkVisibility()) continue
      el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' })
      const at = el.getClientRects()[0]
      if (!at || !at.width || !at.height) continue
      checked++
      const hit = document.elementFromPoint(at.left + at.width / 2, at.top + at.height / 2)
      if (!hit || !(el === hit || el.contains(hit))) missed.push(`${describe(el)}, hit: ${hit ? describe(hit) : 'nothing'}`)
    }
    return { checked, missed }
  })
}

test('on a first visit nothing lies over the line about the pack card\'s beak, and every control takes its own press',
  async ({ page }) => {
    await expectPageTakesItsPresses(page)
  })

test.describe('the page at 1000px wide', () => {
  test.use({ viewport: { width: 1000, height: 800 } })
  test.skip(({ isMobile }) => isMobile, 'a window\'s width, which the desktop has: the phone would only run the same again')

  test('on a first visit nothing lies over the line about the pack card\'s beak, and every control takes its own press',
    async ({ page }) => {
      await expectPageTakesItsPresses(page)
    })
})

/** Where a card's page holds some words: each innermost element that has them, where it is, and whether it can be seen. */
const whereItSays = (page: Page, words: string) => sheet(page).getByText(words).evaluateAll(holders => holders.map(el => ({
  onCard: !!el.closest('.card-content'),
  lastTileInWords: !!el.closest('.in-words') && el.closest('.tile') === el.closest('.tiles')?.lastElementChild,
  seen: el.checkVisibility(),
})))

// The owner's page: the power stood on the drawn card and again in a box under "The card in words".
// The box is gone. Beside the drawn card the words are on the page once: the last tile of the card
// in words, which stands open.
test('a card\'s power is on its page once beside the drawn card: the last tile of the card in words, and no box', async ({ page }) => {
  await open(page, BOOBY)
  const ON_CARD = { onCard: true, lastTileInWords: false, seen: true }
  expect(await whereItSays(page, BOOBY_POWER), 'as the page opens').toEqual([ON_CARD, { onCard: false, lastTileInWords: true, seen: true }])
  await expect(sheet(page).locator('.how .power, .sheet > .power')).toHaveCount(0)
  // The reader sees the words on the card, and once in words.
  await expect(sheet(page).getByText(BOOBY_POWER).filter({ visible: true })).toHaveCount(2)
  const row = wordTiles(page).last()
  await expect(row.locator('dd')).toHaveText(`WHEN PLAYED: ${BOOBY_POWER}`)
  // The symbol that stands beside this power on the card stands before its words here.
  expect(await symbols(row.locator('.power-icons'))).toEqual([['bonus_cards']])

  // A bird of a fan-designed pack is a bird: the same tile, and no box.
  await page.goto(`card/${FLYCATCHER.id}`)
  await shown(page, FLYCATCHER)
  const said = (await sheet(page).locator('.card-content .power-row .text').innerText()).replace(/\s+/g, ' ').trim()
  expect(said.length, 'the power on the drawn card').toBeGreaterThan(40)
  await expect(sheet(page).locator('.how .power, .sheet > .power')).toHaveCount(0)
  await expect(wordTiles(page).last()).toHaveClass(/(^| )power( |$)/)
  await expect(wordTiles(page).last()).toBeVisible()
  expect((await wordTiles(page).last().locator('.power-text').innerText()).replace(/\s+/g, ' ').trim().toLowerCase()).toBe(said.toLowerCase())

  // A bird without a power has the eight tiles and no ninth.
  await page.goto(`card/${SWAN.id}`)
  await shown(page, SWAN)
  await expect(wordTiles(page)).toHaveCount(8)
  await expect(sheet(page).locator('.tiles .power, .how .power')).toHaveCount(0)
})

// In another language the tile is in that language: the power's kind from the language's sheet, its
// text from the language's card, as the drawn card has them.
test('the power\'s tile is in the reader\'s language', async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }, { name: 'language', value: 'de', url: baseURL }])
  await page.goto(`card/${WOODPECKER.id}`)
  await expect(sheet(page).locator('.card-content .title')).toHaveText('Eichelspecht')
  await expect(inWords(page).locator('> h3')).toHaveText('Die Karte in Worten')
  const row = wordTiles(page).last()
  await expect(row.locator('strong')).toHaveText('Bei Aktivierung:')
  const onCard = (await sheet(page).locator('.card-content .power-row .text').innerText()).replace(/\s+/g, ' ').trim()
  expect(onCard).toMatch(/^bei aktivierung: \S/i)
  expect((await row.locator('.power-text').innerText()).replace(/\s+/g, ' ').trim().toLowerCase()).toBe(onCard.toLowerCase())
  await expect(sheet(page).locator('.how .power')).toHaveCount(0)
})

test('on a phone the related rulings are under their heading and their number, which opens from the keyboard',
  async ({ page, isMobile }) => {
  test.skip(!isMobile, 'a phone')
  await open(page, WOODPECKER)
  const fold = sheet(page).locator('.rulings details.related')
  const line = fold.locator('summary')
  // The line is the heading the part has on a wide screen, and how many rulings are under it.
  await expect(line).toHaveText('Additional related rulings (3)')
  await expect(line.getByRole('heading', { level: 3 })).toHaveText('Additional related rulings')
  expect(await fold.evaluate((el: HTMLDetailsElement) => el.open)).toBe(false)
  await expect(fold.locator('.ruling').first()).toBeHidden()
  expect((await box(fold)).height).toBeLessThan(60)
  // The card's own ruling stands open above the fold, and the fold, closed, is the last thing of the
  // container "Card": the container ends right under it.
  await expect(sheet(page).locator('.rulings > .rules .ruling')).toHaveCount(1)
  await expect(sheet(page).locator('.rulings > .rules .ruling')).toBeVisible()
  const closed = { fold: await box(fold), container: await box(sheet(page).locator('.card-box')) }
  expect(closed.container.y + closed.container.height - (closed.fold.y + closed.fold.height), 'from the fold to the container\'s end')
    .toBeLessThan(40)

  await line.focus()
  await page.keyboard.press('Enter')
  await expect.poll(() => fold.evaluate((el: HTMLDetailsElement) => el.open)).toBe(true)
  await expect(fold.locator('.ruling')).toHaveCount(3)
  for (const ruling of await fold.locator('.ruling').all()) await expect(ruling).toBeVisible()
  // Each general ruling under its own heading; two of these three share one.
  await expect(fold.locator('.ruling h4')).toHaveText(['Caching', 'Rerolling dice', 'Rerolling dice'])
  // Nothing in the open fold reaches past it.
  const frame = await box(fold)
  for (const ruling of await fold.locator('.ruling').all()) {
    const inside = await box(ruling)
    expect(inside.x).toBeGreaterThanOrEqual(frame.x)
    expect(inside.x + inside.width).toBeLessThanOrEqual(frame.x + frame.width)
  }

  await page.keyboard.press('Space')
  await expect.poll(() => fold.evaluate((el: HTMLDetailsElement) => el.open)).toBe(false)
})

test('on a wide screen the related rulings stand open under their heading', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a wide screen')
  await open(page, WOODPECKER)
  await expect(sheet(page).locator('.rulings details')).toHaveCount(0)
  await expect(sheet(page).locator('.rulings > h3')).toHaveText(['Official rulings', 'Additional related rulings'])
  for (const ruling of await sheet(page).locator('.rulings .ruling').all()) await expect(ruling).toBeVisible()
  await expect(sheet(page).locator('.rulings .ruling')).toHaveCount(4)
})

// ---- nothing jumps ----

// A card's page is put together from files that arrive after it is first drawn: the symbols of the
// card and of the tiles, the fonts, and the species links (fetched when the first card is opened).
// They are held back here as a slow connection holds them, so that the page is certainly drawn
// before they come: for the first card the symbols, for the second the fonts, for the others both,
// until whatever is not held has arrived and the page has had frames to show itself in; and for
// every card the links, until the page shows what it holds. The page is held to three things:
//
// - While a symbol or a font is on its way, nothing of what the sheet holds is drawn. The bar's
//   "Back" is: a word, in a box that is as wide whichever face draws it. A symbol takes its room only when its file arrives and pushes what
//   stands beside it, and a text is set anew when its font comes, so what was drawn before would be
//   seen moving. The page writes this down itself, frame by frame from when it came into the
//   document, and no frame may show the sheet's content with a picture or a font outstanding. A
//   page gives up waiting after three seconds; later frames are not held to this, and what moves
//   then is found by the other two. The place of the links is held all the while.
// - Once the page shows what it holds, every element in it stays where it is while the links
//   arrive: the place and size of each before are compared with those after.
// - The browser reports no layout shift inside the page, from the first byte on.
//
// The browser's report alone is not enough. It leaves out the first move of an element that was
// first drawn as the dialog began to fade in, and holds that element's later moves (measured in the
// test browser on the built site: with the fade taken away, the first move is reported too). While
// the page drew its content at once, that was every element of it, and the report only showed what
// moved twice, which is a matter of which files happen to arrive in different frames.
//
// The widths are the ones where the card is narrowest (a phone 320px wide, a window just wider than
// a phone's layout) and widest (600px), because the links' line is as wide as the card: on a narrow
// card it used to break in two, and on a wide one a hummingbird's two links stood beside their
// title. The cards are a bird with a long text beside the card, one with a short text (its bonus
// cards are next under the links), a hummingbird card, and at the two usual sizes a bird whose file
// of links cannot be fetched: its page shows no link and keeps the place all the same. (No card of
// the site is without links; species-links.spec.ts holds a card that the file has no entry for.)
const LINKS_PLACE = 74
type Place = { element: number, what: string, x: number, y: number, width: number, height: number }
/** How long a page waits for its symbols and its fonts, in milliseconds (`WHOLE_WITHIN` in the component). */
const PAGE_WAITS = 3000

/** Every element of the open page that is drawn, with its place. An element keeps its number from one call to the next. */
const places = (page: Page): Promise<Place[]> => page.evaluate(() => {
  const kept = window as unknown as { numbers?: Map<Element, number> }
  const numbers = kept.numbers ??= new Map<Element, number>()
  return Array.from(document.querySelectorAll('.cdk-overlay-container *'))
    .filter(el => el.checkVisibility({ visibilityProperty: true }))
    .map(el => {
      if (!numbers.has(el)) numbers.set(el, numbers.size)
      const { x, y, width, height } = el.getBoundingClientRect()
      const name = `${el.tagName.toLowerCase()}.${typeof el.className === 'string' ? el.className : ''}`
      return { element: numbers.get(el), what: name, x, y, width, height }
    })
    .filter(place => place.width > 0 || place.height > 0)
})

/** The elements that are not where they were, or not the size they were. */
function moved(before: Place[], after: Place[]) {
  const now = new Map(after.map(place => [place.element, place]))
  const at = (place: Place) => `${place.x},${place.y} ${place.width}x${place.height}`
  return before.filter(was => now.has(was.element) && at(was) !== at(now.get(was.element)))
    .map(was => `${was.what}: ${at(was)} -> ${at(now.get(was.element))}`)
}

const twoFrames = (page: Page) =>
  page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))

/**
 * The power in words is the last tile of the card in words, which stands open. Its symbols are
 * symbols of the sheet and were waited for with the rest, so on a page that is shown the tile is
 * whole: every symbol of it is here, nothing more is asked for of symbols or fonts, and some frames
 * later the tile and everything in it are where they were.
 */
async function expectPowerTileWhole(page: Page, name: string) {
  const tile = inWords(page).locator('.tiles > .tile.power')
  await expect(tile, `the power's tile of ${name}`).toHaveCount(1)
  await expect(tile, `the power's tile of ${name}, which nothing folds away`).toBeVisible()
  const asked: string[] = []
  const note = (request: Request) => {
    if (/\/assets\/icons\/|\/media\/[^/]+\.(woff2?|otf|ttf)$/.test(request.url())) asked.push(request.url())
  }
  page.on('request', note)
  // Read in the page, on a frame of its own.
  const read = () => tile.evaluate(row =>
    new Promise<{ drawn: boolean, missing: string[], pictures: number, places: string[] }>(done => {
      requestAnimationFrame(() => {
        const pictures = Array.from(row.querySelectorAll('img'))
        done({
          drawn: row.checkVisibility({ visibilityProperty: true }),
          pictures: pictures.length,
          missing: pictures.filter(picture => !picture.complete || !picture.naturalWidth).map(picture => picture.alt),
          places: [row, ...Array.from(row.querySelectorAll('*'))].map(part => {
            const { x, y, width, height } = part.getBoundingClientRect()
            return `${part.tagName.toLowerCase()}: ${x},${y} ${width}x${height}`
          }),
        })
      })
    }))

  const first = await read()
  expect(first.drawn, `the power's tile of ${name} is drawn`).toBe(true)
  expect(first.pictures, `symbols in the power's tile of ${name}`).toBeGreaterThan(0)
  expect(first.missing, `symbols of the power's tile of ${name} that are not here`).toEqual([])
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => document.fonts.ready)
  await twoFrames(page)
  const later = await read()
  expect(later.places, `where the power's tile of ${name} and its parts are, some frames later`).toEqual(first.places)
  expect(asked, `symbols and fonts asked for once the page of ${name} was shown`).toEqual([])
  page.off('request', note)
}

for (const [width, height] of [[320, 640], [360, 740], [390, 844], [600, 900], [761, 800], [900, 800], [1280, 800]]) {
  test(`nothing in a card's page moves while its pictures, its fonts and its links arrive, ${width}px wide`,
    async ({ page, isMobile, guard }) => {
    test.skip(isMobile !== width <= 760, 'a phone\'s widths on the phone, the others on the desktop')
    await page.setViewportSize({ width, height })
    await page.addInitScript(watchThePage)
    const symbols = await holdBack(page, '**/assets/icons/png/**')
    const fonts = await holdBack(page, /\/media\/[^/]+\.(woff2?|otf|ttf)$/)
    const links = await holdToLose(page, '**/assets/data/species/*.json')
    const linksFile = /\/assets\/data\/species\/[^/]+\.json$/
    const lost: string[] = []
    page.on('requestfailed', request => { if (linksFile.test(request.url())) lost.push(request.failure()?.errorText) })
    const place = () => sheet(page).locator('.rail app-species-links').evaluate(el => el.getBoundingClientRect().height)

    for (const card of [KINGFISHER, WOODCOCK, WOODSTAR, ...(width === 390 || width === 1280 ? [LINKS_LOST] : [])]) {
      const held = { symbols: card !== WOODCOCK, fonts: card !== KINGFISHER }
      if (held.symbols) symbols.hold()
      if (held.fonts) fonts.hold()
      links.hold()
      // Not until `load`, which waits for the symbols.
      await page.goto(`card/${card.id}`, { waitUntil: 'commit' })
      // The card is in the page and the links are not known yet: their place is held.
      await expect(sheet(page).locator('.card-content .title')).toHaveText(card.name)
      await expect(sheet(page).locator('.rail.links-pending')).toHaveCount(1)
      // The dialog opens with an animation that scales it, and every place in it with it: the place is
      // read until the dialog is at its size.
      await expect.poll(place, `the place held for the links of ${card.name}`).toBe(LINKS_PLACE)
      // Without its symbols or its fonts the page shows the bar and the empty sheet. What is not held
      // back arrives, and four frames pass, in which a page that did not wait would show itself.
      await expect(scroller(page)).toBeVisible()
      await page.waitForFunction(({ symbols, fonts }) => {
        const frames = (window as unknown as { frames: Frame[] }).frames
        const here = frames.findIndex(frame => (symbols || frame.pictures === 0) && (fonts || (!frame.fonts && frame.faces > 0)))
        return here >= 0 && frames.length > here + 4
      }, held)
      // The frames look at the sheet's parts. A part deeper in the sheet that made itself visible
      // again would be drawn through them, so while the page is held back nothing inside the sheet
      // may be drawn at all. "Back" in the bar is, all the while.
      await expect(back(page)).toBeVisible()
      const through = await page.evaluate(() => {
        const page = document.querySelector('.card-page.arriving')
        return page && Array.from(page.querySelectorAll('.sheet *'))
          .filter(el => el.checkVisibility({ visibilityProperty: true }))
          .map(el => `${el.tagName.toLowerCase()}.${typeof el.className === 'string' ? el.className : ''}`)
      })
      expect(through ?? [], `what of ${card.name} is drawn while its page is held back`).toEqual([])

      symbols.letGo()
      fonts.letGo()
      await expect(page.locator('.card-page.arriving')).toHaveCount(0)
      await expect(sheet(page).locator('.card-content')).toBeVisible()
      await expect(back(page)).toBeVisible()
      await expect(sheet(page).locator('app-bonus-strip li').first()).toBeVisible()
      // The dialog opens with an animation that scales it, and every place in it with it.
      await page.evaluate(() => Promise.all(document.getAnimations().map(animation => animation.finished.catch(() => null))))
      await twoFrames(page)
      expect(await place(), `the place held for the links of ${card.name}, once the page is shown`).toBe(LINKS_PLACE)
      const frames = await page.evaluate(() => (window as unknown as { frames: Frame[] }).frames)
      expect(frames.filter(frame => frame.shown).length, `frames in which ${card.name} is shown`).toBeGreaterThan(0)
      expect(frames.filter(frame => frame.shown && (frame.pictures > 0 || frame.fonts) && frame.after < PAGE_WAITS),
        `frames in which ${card.name} was shown while a symbol or a font was on its way`).toEqual([])
      expect(frames.filter(frame => !frame.control).length, `frames in which the bar of ${card.name} had no "Back"`).toBe(0)
      const before = await places(page)

      // The last card's file of links is lost: its request, which was held like the others', ends without
      // an answer, and the page is told that the file could not be fetched.
      if (card === LINKS_LOST) {
        guard.mayFail.push(linksFile)
        links.lose()
      } else links.letGo()
      await shown(page, card)
      if (card === LINKS_LOST) {
        await expect.poll(() => lost, `requests for the links' file of ${card.name} that failed`).toEqual(['net::ERR_CONNECTION_FAILED'])
        await expect(sheet(page).locator('app-species-links a')).toHaveCount(0)
      } else {
        await expect(sheet(page).locator('app-species-links a').first()).toBeVisible()
        expect(lost, `requests for the links' file that failed, with the page of ${card.name} shown`).toEqual([])
      }
      await page.waitForLoadState('networkidle')
      await twoFrames(page)
      // The links take exactly the place that was held, and so does their absence.
      expect(await place(), `the place of the links of ${card.name}`).toBe(LINKS_PLACE)
      expect(moved(before, await places(page)), `what moved in the page of ${card.name} when its links arrived`).toEqual([])
      const shifts = await page.evaluate(() => (window as unknown as { shifts: { inPage: boolean }[] }).shifts)
      expect(shifts.filter(shift => shift.inPage), `layout shifts inside the page of ${card.name}`).toEqual([])
      // The power in words is the last tile of the card in words, which stood open through all of
      // the above. Its symbols are symbols of the sheet and were waited for with the rest, so the
      // tile is whole on the page that is shown and stays where it is.
      if (card === KINGFISHER || card === LINKS_LOST) await expectPowerTileWhole(page, card.name)
    }
  })
}

// A card opened from the list is held to the first of those three as well. The list has loaded the
// symbols and the faces of its cards, so such a page is held for a few frames. The first one of a
// visit asks for one face more, the italic one, which the list sets nothing in, and waits for it.
test('a card opened from the list is not shown either while a font it asks for is on its way', async ({ page }) => {
  await page.addInitScript(watchThePage)
  const fonts = await holdBack(page, /\/media\/[^/]+\.(woff2?|otf|ttf)$/)
  const links = await holdBack(page, '**/assets/data/species/*.json')
  await page.goto('./')
  await searchBox(page).fill(KINGFISHER.name)
  const tile = tiles(page).filter({ has: page.locator('.title', { hasText: KINGFISHER.name }) }).locator('mat-card')
  await expect(tile).toBeVisible()
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => document.fonts.ready)

  fonts.hold()
  links.hold()
  await tile.click()
  await expect(scroller(page)).toBeVisible()
  await page.waitForFunction(() => (window as unknown as { frames: Frame[] }).frames.length > 4)
  fonts.letGo()
  await expect(page.locator('.card-page.arriving')).toHaveCount(0)
  await expect(back(page)).toBeVisible()
  await twoFrames(page)
  const frames = await page.evaluate(() => (window as unknown as { frames: Frame[] }).frames)
  expect(frames.filter(frame => frame.shown).length, 'frames in which the page is shown').toBeGreaterThan(0)
  expect(frames.filter(frame => !frame.control).length, 'frames in which the bar had no "Back"').toBe(0)
  expect(frames.filter(frame => frame.shown && (frame.pictures > 0 || frame.fonts) && frame.after < PAGE_WAITS),
    'frames in which the page was shown while a symbol or a font was on its way').toEqual([])

  links.letGo()
  await shown(page, KINGFISHER)
})

// A visitor who reads the site in another language. The address of a card is answered with the page
// of the English card, and the same card comes a second time, in the visitor's language, when the
// language file has arrived. A page that is shown by then is not taken away for it: its words change
// where they stand. The language file is held back here until the page shows what it holds, and the
// faces the Polish words ask for, which no English word did, some frames longer.
const KINGFISHER_IN_POLISH = 'Rybaczek Popielaty'
for (const [width, height] of [[390, 844], [1280, 800]]) {
  test(`a card's page stays shown when the visitor's language arrives after it, ${width}px wide`,
    async ({ page, context, baseURL, isMobile }) => {
    test.skip(isMobile !== width <= 760, 'a phone\'s width on the phone, the other on the desktop')
    await page.setViewportSize({ width, height })
    // A visitor who has answered the cookie question: only such a visitor has a language of their own.
    await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }, { name: 'language', value: 'pl', url: baseURL }])
    await page.addInitScript(watchThePage)
    const language = await holdBack(page, '**/assets/data/i18n/*.json')
    const fonts = await holdBack(page, /\/media\/[^/]+\.(woff2?|otf|ttf)$/)
    const name = sheet(page).locator('.card-content .title')

    language.hold()
    await page.goto(`card/${KINGFISHER.id}`, { waitUntil: 'commit' })
    await expect(name).toHaveText(KINGFISHER.name)
    await expect(page.locator('.card-page.arriving')).toHaveCount(0)
    await expect(back(page)).toBeVisible()
    await twoFrames(page)
    // The page is shown, in English. From this frame on it has to stay.
    const since = await page.evaluate(() => (window as unknown as { frames: Frame[] }).frames.length)

    fonts.hold()
    language.letGo()
    await expect(name).toHaveText(KINGFISHER_IN_POLISH)
    await page.evaluate(() => new Promise<void>(done => {
      let left = 6
      const frame = () => left-- ? requestAnimationFrame(frame) : done()
      frame()
    }))
    fonts.letGo()
    await page.waitForLoadState('networkidle')
    await page.evaluate(() => document.fonts.ready)
    await twoFrames(page)

    await expectPath(page, `card/${KINGFISHER.id}`)
    await expect(page.locator('.card-page.arriving')).toHaveCount(0)
    await expect(dialog(page)).toHaveAccessibleName(KINGFISHER_IN_POLISH)
    const frames = await page.evaluate(() => (window as unknown as { frames: Frame[] }).frames)
    expect(frames.length, 'the page was watched to the end').toBeLessThan(600)
    expect(frames.length, 'frames since the page was shown').toBeGreaterThan(since + 6)
    expect(frames.slice(since).filter(frame => !frame.shown).map(frame => `${Math.round(frame.after)} ms`),
      'frames in which the sheet was empty again after the page had been shown, by when they came').toEqual([])
  })
}

// The links are a title and one line, whatever the width, so that the place held for them is theirs.
// A line that is longer than the card is wide is set in smaller letters: the three links of most
// birds on the narrowest card, which a phone 320px wide has (253px; from 761px the card is as wide
// as it gets, 400px), and in another language a "Wikipedia (English)" on wider ones too.
//
// The longest line the site has is three links of which the last leads to the English article, in a
// language that has no article of its own on the bird: the flycatcher's, for one. The link's label is
// a text of the language, "Wikipedia (English)" until the language has words for it. So the line is
// looked at in the language of the build under test whose label is the longest, among those that
// link the flycatcher's English article; with labels of one length that is Danish.
const SITE = process.env.E2E_SITE || 'dist/wingsearch'
const built = (file: string) => JSON.parse(readFileSync(join(SITE, 'assets', 'data', file), 'utf8'))
const ENGLISH_ARTICLE = 'Wikipedia (English)'
const labelIn = (code: string): string => built(`i18n/${code}.json`).other[ENGLISH_ARTICLE]?.Translated || ENGLISH_ARTICLE
const LONGEST_LABEL = LISTED
  .filter(language => language.code !== 'en' && built(`species/${language.code}.json`)[FLYCATCHER.scientific]?.en)
  .map(language => ({ code: language.code, label: labelIn(language.code) }))
  .reduce((longest, next) =>
    next.label.length > longest.label.length || (next.label.length === longest.label.length && next.code === 'da') ? next : longest)

// How small the letters of such a line may be: 11px, which is what the English label for the English
// article comes to on the narrowest cards. A language whose own label is longer has its line set
// smaller there. It is named here with the size, by the width of the window, and is held to it from
// both sides: no smaller than that, and still under 11px, so that a label that was made shorter takes
// its language out of this list.
const LEAST_LETTERS = 11
const SMALLER: { [code: string]: { [width: number]: number } } = {
  // "Wikipedia (englanniksi)"
  fi: { 320: 10.25 },
  // "Wikipedia (in inglese)"
  it: { 320: 10.5 },
  // "Vikipedija (engleski)"
  sr: { 320: 10.75 },
  // "Wikipedia (engelska)"
  sv: { 320: 10.75 },
  // "Vikipeedia (inglise keeles)"
  et: { 320: 9.75 },
  // "Wikipedia (Englisch)"
  de: { 320: 10.75 },
  // "Wikipedia (po angielsku)"
  pl: { 320: 10 },
  // "Вікіпедія (англійською)"
  uk: { 320: 10 },
  // "Wikipedie (anglicky)"
  cs: { 320: 10.75 },
  // "Уикипедия (английски)"
  bg: { 320: 10.25 },
}
const lettersOf = (code: string, width: number, letters: number, what: string) => {
  const smaller = SMALLER[code]?.[width]
  if (smaller === undefined) return expect(letters, what).toBeGreaterThanOrEqual(LEAST_LETTERS)
  expect(letters, `${what}, which SMALLER names with ${smaller}px at ${width}px`).toBeGreaterThanOrEqual(smaller)
  expect(letters, `${what}: SMALLER names it at ${width}px, and it is no longer under ${LEAST_LETTERS}px`).toBeLessThan(LEAST_LETTERS)
}

const linksRow = (page: Page) => sheet(page).locator('.species-links')
const linksLine = (row: Locator) => row.evaluate(el => {
  const card = el.closest('.card-wrapper').querySelector('.card-content').getBoundingClientRect()
  const rect = (part: Element) => part.getBoundingClientRect()
  const links = [...el.querySelectorAll('a')].map(rect)
  return {
    height: rect(el).height,
    // One line: every link starts at the same height, each after the one before.
    tops: new Set(links.map(link => Math.round(link.top))).size,
    inOrder: links.every((link, i) => !i || link.left >= links[i - 1].right),
    inside: links[0].left >= card.left && links[links.length - 1].right <= card.right + 0.5,
    title: rect(el.querySelector('.title')).bottom <= links[0].top + 0.5,
    letters: parseFloat(getComputedStyle(el.querySelector('.links')).fontSize),
    full: parseFloat(getComputedStyle(el).fontSize),
  }
})
const ONE_LINE = { height: LINKS_PLACE, tops: 1, inOrder: true, inside: true, title: true }

for (const [width, height] of [[320, 640], [390, 844], [761, 800], [1280, 800]]) {
  test(`the species links are a title and one line of links under the card, ${width}px wide`,
    async ({ page, context, baseURL, isMobile }) => {
    test.skip(isMobile !== width <= 760, 'a phone\'s widths on the phone, the others on the desktop')
    await page.setViewportSize({ width, height })
    // A visitor who has answered the cookie question: only such a visitor has a language of their own.
    await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
    const row = linksRow(page)

    await open(page, KINGFISHER)
    await expect(row.getByRole('link')).toHaveText(['eBird', 'All About Birds', 'Wikipedia'])
    const english = await linksLine(row)
    expect(english).toMatchObject(ONE_LINE)
    // Smaller letters only where the card is too narrow for the line, and never unreadably small.
    if (width === 320) expect(english.letters).toBeLessThan(english.full)
    else expect(english.letters).toBe(english.full)
    expect(english.letters).toBeGreaterThanOrEqual(13)

    // The longest line the site has: three links, the last of them to the English article.
    await context.addCookies([{ name: 'language', value: LONGEST_LABEL.code, url: baseURL }])
    await page.goto(`card/${FLYCATCHER.id}`)
    await expectPath(page, `card/${FLYCATCHER.id}`)
    await expect(row.getByRole('link')).toHaveText(['eBird', 'All About Birds', LONGEST_LABEL.label])
    await page.evaluate(() => document.fonts.ready)
    const longest = await linksLine(row)
    expect(longest, `${LONGEST_LABEL.code}: "${LONGEST_LABEL.label}"`).toMatchObject(ONE_LINE)
    lettersOf(LONGEST_LABEL.code, width, longest.letters, `${LONGEST_LABEL.code}: "${LONGEST_LABEL.label}", the size of its letters`)
  })
}

// The same line in every language, at two widths: on a phone 320px wide, which has the narrowest
// card, and in a window 761px wide. A language's longest line is on the first bird of its file of species links
// that has the two other links and the English article. The test above looks at one language, the
// one with the longest label among those that link the flycatcher's English article; a language
// with an article of its own on the flycatcher has such a line on other birds.
const BIRDS: { id: number, 'Scientific name': string }[] = [...built('master.json'), ...built('hummingbirds.json')]
const withEnglishArticle = (code: string) => {
  const species = built(`species/${code}.json`)
  return BIRDS.find(bird => { const links = species[bird['Scientific name']]; return links?.e && links.a && links.en })
}
for (const { code } of LISTED.filter(language => language.code !== 'en')) {
  for (const [width, height] of [[320, 640], [761, 800]]) {
    test(`in ${code} the longest line of species links is one line under the card, ${width}px wide`,
      async ({ page, context, baseURL, isMobile }) => {
      test.skip(isMobile !== width <= 760, 'a phone\'s width on the phone, the other on the desktop')
      const bird = withEnglishArticle(code)
      test.skip(!bird, 'the language has an article of its own on every bird that has the two other links')
      await page.setViewportSize({ width, height })
      await context.addCookies([{ name: 'language', value: code, url: baseURL }])
      await page.goto(`card/${bird.id}`)
      await expectPath(page, `card/${bird.id}`)
      const row = linksRow(page)
      const label = labelIn(code)
      await expect(row.getByRole('link')).toHaveText(['eBird', 'All About Birds', label])
      await expect(page.locator('.card-page.arriving')).toHaveCount(0)
      await page.evaluate(() => document.fonts.ready)
      const line = await linksLine(row)
      expect(line, `${code}: "${label}" on the page of card ${bird.id}`).toMatchObject(ONE_LINE)
      lettersOf(code, width, line.letters, `${code}: "${label}", the size of its letters`)
    })
  }
}

// ---- the bar ----

test('the bar names the card only while the page\'s own heading is out of view, and nothing in the bar moves', async ({
  page, isMobile,
}) => {
  await open(page, VULTURE)
  const name = bar(page).locator('.bar-name')
  // The heading is the page's own at every width: the card's name in the head of the sheet.
  const heading = sheet(page).locator('h1')
  const places = () => bar(page).evaluate(el => [...el.children].map(child => {
    const rect = child.getBoundingClientRect()
    return [rect.left, rect.right, rect.top, rect.bottom]
  }))
  const frames = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))

  await expect(name).toHaveText(VULTURE.name)
  await expect(name).toBeHidden()
  // A screen reader has the name from the heading; the bar's copy is for the eye.
  await expect(name).toHaveAttribute('aria-hidden', 'true')
  // The bar's four parts: the link to the list, "Back", the pair and the name's place.
  const atTop = await places()
  expect(atTop).toHaveLength(4)
  expect((await box(bar(page))).height, 'the bar of a bird\'s page, with the pair in it').toBe(BAR.paired)
  // Neither button of the pair is marked while the page is at its top.
  await expect(bar(page).locator('.pair [aria-current]')).toHaveCount(0)

  // The last four pixels of the heading still show under the bar: no name yet.
  const under = (await box(bar(page))).height
  const at = await box(heading)
  await scroller(page).evaluate((el, by) => el.scrollBy(0, by), at.y + at.height - under - 4)
  await frames()
  await expect(name).toBeHidden()
  await expect(name).not.toHaveClass(/shown/)
  // Four pixels further the heading is gone, and the bar has the name, where the window has room
  // for it beside "Back" and the pair: from 560px. In a narrower window the name has no place.
  await scroller(page).evaluate(el => el.scrollBy(0, 8))
  await expect(name).toHaveClass(/shown/)
  await expect(name).toHaveCSS('opacity', '1')
  if (isMobile) await expect(name).toBeHidden()
  else await expect(name).toBeVisible()
  expect(await places(), 'nothing in the bar has moved').toEqual(atTop)

  // Further down, with the container "Bird" at the bar's lower edge, its button of the pair is
  // marked, which makes its word bold: nothing in the bar moves for that either.
  await scroller(page).evaluate(el => {
    const at = (part: string) => el.querySelector(part).getBoundingClientRect()
    el.scrollBy(0, at('.bird-box').top - at('app-card-page-bar').bottom)
  })
  await expect(bar(page).locator('.pair [aria-current="true"]')).toHaveText('Bird')
  expect(await places(), 'nothing in the bar has moved for the mark').toEqual(atTop)

  await scroller(page).evaluate(el => el.scrollTo(0, 0))
  await expect(name).toBeHidden()
  await expect(name).not.toHaveClass(/shown/)
  await expect(bar(page).locator('.pair [aria-current]')).toHaveCount(0)
  expect(await places()).toEqual(atTop)
})

test('for a visitor who asked for less motion the name comes into the bar at once and the page opens without an animation',
  async ({ page, isMobile }) => {
    await open(page, VULTURE)
    const name = bar(page).locator('.bar-name')
    const durations = () => name.evaluate(el => getComputedStyle(el).transitionDuration.split(', ').map(parseFloat))
    expect(Math.max(...await durations()), 'the name fades in').toBeGreaterThan(0)

    await page.emulateMedia({ reducedMotion: 'reduce' })
    expect(Math.max(...await durations())).toBe(0)
    await scroller(page).evaluate(el => el.scrollTo(0, 600))
    await expect(name).toHaveClass(/shown/)
    await expect(name).toHaveCSS('opacity', '1')
    // In a window narrower than 560px the name has no place in the bar, with motion or without.
    if (!isMobile) await expect(name).toBeVisible()

    // Opened anew with the setting on: the dialog itself opens without its animation, which is
    // Angular Material's doing.
    await page.reload()
    await shown(page, VULTURE)
    await expect(page.locator('mat-dialog-container')).toHaveClass(/_mat-animation-noopable/)
  })

// The bar has one way out, "Back", then the pair that leads to the page's two containers and the
// card's name, and before them, in a window from 860px wide, the link to the list. Held at the
// narrowest screen the page is laid out for, on a phone, in a window between the two layouts and
// on a desktop: "Back" is large enough for a finger, inside the window and inside the bar, and
// a word, so that no file has to arrive for it.
for (const [width, height] of [[320, 568], [390, 844], [1000, 800], [1280, 800]]) {
  test(`the bar holds "Back", the pair and the card's name, ${width}px wide`, async ({ page, isMobile }) => {
    test.skip(isMobile !== width <= 760, 'a phone\'s widths on the phone, the others on the desktop')
    await page.setViewportSize({ width, height })
    await open(page, VULTURE)

    // One way out, in words, which does not say where it leads; the pair; and the link to the list where the bar has room.
    const controls = bar(page).locator(':is(button, a, [role="button"], [tabindex]):visible')
    await expect(controls).toHaveCount(width >= HAS_LINK ? 4 : 3)
    await expect(bar(page).getByRole('button')).toHaveText(['Back', 'Card', 'Bird'])
    await expect(bar(page).getByRole('link')).toHaveCount(width >= HAS_LINK ? 1 : 0)
    await expect(back(page)).toBeVisible()
    await expect(bar(page)).not.toContainText('All cards')
    await expect(bar(page)).not.toContainText('Back to the question')
    // The pair is a group with a name, and each of its buttons names the container it leads to.
    await expect(bar(page).getByRole('group', { name: 'Go to a part of this page' }).getByRole('button')).toHaveText(['Card', 'Bird'])
    await expect(bar(page).locator('.pair button').nth(0)).toHaveAttribute('aria-controls', 'page-card')
    await expect(bar(page).locator('.pair button').nth(1)).toHaveAttribute('aria-controls', 'page-bird')
    await expect(sheet(page).locator('section#page-card, section#page-bird')).toHaveCount(2)

    const whole = await box(bar(page))
    const at = await box(back(page))
    expect(whole.height, 'the bar\'s height').toBe(BAR.paired)
    expect(Math.min(at.width, at.height), 'the shorter side of "Back"').toBeGreaterThanOrEqual(44)
    // And what it takes of presses is no less: every corner of a square of 44px about its middle.
    expect(await back(page).evaluate(el => {
      const { left, top, width, height } = el.getBoundingClientRect()
      const middle = { x: left + width / 2, y: top + height / 2 }
      return [[-21.5, -21.5], [21.5, -21.5], [-21.5, 21.5], [21.5, 21.5]].filter(([x, y]) => {
        const hit = document.elementFromPoint(middle.x + x, middle.y + y)
        return !(hit && el.contains(hit))
      })
    }), 'corners of the 44px of "Back" that would not take a press').toEqual([])
    expect(at.y, '"Back" begins inside the bar').toBeGreaterThanOrEqual(whole.y)
    expect(at.y + at.height, '"Back" ends inside the bar').toBeLessThanOrEqual(whole.y + whole.height)
    expect(at.x, '"Back" begins inside the window').toBeGreaterThanOrEqual(0)
    expect(at.x + at.width, '"Back" ends inside the window').toBeLessThanOrEqual(width)
    // Every control of the bar is inside the window, each after the one before, and a finger's height.
    const all = await controls.evaluateAll(els => els.map(el => el.getBoundingClientRect())
      .map(({ left, right, height }) => ({ left, right, height })))
    all.forEach((control, i) => {
      expect(control.height, 'a control\'s height').toBeGreaterThanOrEqual(44)
      expect(control.left, 'a control begins after the one before it').toBeGreaterThanOrEqual(i ? all[i - 1].right : 0)
      expect(control.right, 'a control ends inside the window').toBeLessThanOrEqual(width)
    })

    // A word, in the face the bar's words are set in: a screen reader is told the word itself.
    // Not an icon of the icon font, which is a file and can be late.
    expect(await back(page).evaluate(el => ({ text: el.textContent.trim(), label: el.getAttribute('aria-label'), tag: el.tagName })))
      .toEqual({ text: 'Back', label: null, tag: 'BUTTON' })
    await expect(back(page)).toHaveAccessibleName('Back')
    expect(await back(page).evaluate(el => parseFloat(getComputedStyle(el).fontSize)), 'the letters of "Back"').toBeGreaterThanOrEqual(15)
    await expect(bar(page).locator('mat-icon, .material-icons')).toHaveCount(0)

    // With the card's name in the bar, where the window has room for it: the name stands after the
    // pair, inside the window. In a window narrower than 560px the bar never names the card.
    await scroller(page).evaluate(el => el.scrollTo(0, 700))
    const name = bar(page).locator('.bar-name')
    await expect(name).toHaveClass(/shown/)
    if (width < 560) await expect(name).toBeHidden()
    else {
      await expect(name).toBeVisible()
      const named = await box(name)
      expect(named.x, 'the name begins after the pair').toBeGreaterThanOrEqual(all.at(-1).right)
      expect(named.x + named.width, 'the name ends inside the window').toBeLessThanOrEqual(width)
      expect(named.width, 'room for the name').toBeGreaterThanOrEqual(120)
    }
    expect(await box(back(page)), '"Back" has not moved for the name').toEqual(at)
    expect(await scroller(page).evaluate(el => el.scrollWidth - el.clientWidth), 'nothing reaches sideways').toBe(0)
  })
}

// ---- the keyboard ----

test('the keyboard scrolls the page, reaches "Back" with the Tab key, and Enter, Space and Escape each leave the card for its tile',
  async ({ page }) => {
    await page.goto('./')
    await searchBox(page).fill(VULTURE.name)
    const tile = tiles(page).filter({ has: page.locator('.title', { hasText: VULTURE.name }) }).locator('mat-card')
    await tile.focus()
    await page.keyboard.press('Enter')
    await shown(page, VULTURE)
    // The focus is on the dialog itself, which is what makes a screen reader say the card's name.
    await expect(page.locator('mat-dialog-container')).toBeFocused()

    // From there the keys that scroll a page scroll this one.
    const top = () => scroller(page).evaluate(el => el.scrollTop)
    await page.keyboard.press('Space')
    await expect.poll(top).toBeGreaterThan(300)
    await page.keyboard.press('Shift+Space')
    await expect.poll(top).toBe(0)
    await page.keyboard.press('End')
    await expect.poll(() => scroller(page).evaluate(el => Math.round(el.scrollTop + el.clientHeight - el.scrollHeight))).toBe(0)
    await page.keyboard.press('Home')
    await expect.poll(top).toBe(0)
    await page.keyboard.press('ArrowDown')
    await expect.poll(top).toBeGreaterThan(0)
    expect(await page.evaluate(() => window.scrollY), 'the list behind the page has not moved').toBe(0)

    const left = async (how: string) => {
      await expect(dialog(page), `the card after ${how}`).toHaveCount(0)
      await expectPath(page, '')
      await expect(searchBox(page)).toHaveValue(VULTURE.name)
      await expect(tile, `the tile after ${how}`).toBeFocused()
    }
    // The card again, from the tile that has the focus. The dialog takes the focus a moment after
    // the page is shown; a Tab pressed before that is a Tab in the list.
    const again = async () => {
      await page.keyboard.press('Enter')
      await shown(page, VULTURE)
      await expect(page.locator('mat-dialog-container')).toBeFocused()
    }
    // Tab goes from the dialog to "Back": the first stop in a narrow window, and in a wide one the
    // second, after the bar's link to the list. Enter on it leaves the card.
    await tabToBack(page)
    await page.keyboard.press('Enter')
    await left('Enter on "Back"')

    // Space on "Back" does the same, and scrolls nothing on its way.
    await again()
    await tabToBack(page)
    await page.keyboard.press('Space')
    await left('Space on "Back"')

    // Escape, with the focus on the dialog and with the focus on "Back", and the browser's Back.
    await again()
    await page.keyboard.press('Escape')
    await left('Escape')
    await again()
    await tabToBack(page)
    await page.keyboard.press('Escape')
    await left('Escape on "Back"')
    await again()
    await page.goBack()
    await left('the browser\'s Back')
  })

// The focus can be seen on "Back", and it goes round inside the page: Shift+Tab from the bar's
// first control is the last one of the page and not something of the list behind it.
test('"Back" shows the keyboard focus, and Shift+Tab from the bar\'s first control stays inside the page', async ({ page }) => {
  await open(page, VULTURE)
  await expect(page.locator('mat-dialog-container')).toBeFocused()
  await tabToBack(page)
  expect(await back(page).evaluate(el => el.matches(':focus-visible'))).toBe(true)
  // The ring the page's controls share: three pixels of the focus colour, two pixels off the button.
  expect(await back(page).evaluate(el => {
    const { outlineStyle, outlineWidth, outlineOffset } = getComputedStyle(el)
    return `${outlineStyle} ${outlineWidth} ${outlineOffset}`
  })).toBe('solid 3px 2px')
  // Back to the bar's first control: "Back" itself in a narrow window, the link to the list before it in a wide one.
  if (page.viewportSize().width >= HAS_LINK) {
    await page.keyboard.press('Shift+Tab')
    await expect(bar(page).getByRole('link')).toBeFocused()
  }
  await page.keyboard.press('Shift+Tab')
  const focus = () => page.evaluate(() => {
    const at = document.activeElement
    if (at.classList.contains('cdk-focus-trap-anchor')) return 'the dialog\'s edge'
    const inPage = at.closest('mat-dialog-container') && !at.closest('app-card-page-bar')
    return inPage ? 'in the page' : `${at.tagName.toLowerCase()}.${at.className}`
  })
  // On a phone as well. The page's last link is one of its container "Bird", which every bird's
  // page has and which is never folded. While a page of one column ended with the fold of the related
  // rulings, closed, the dialog handed the focus from its edge to a link inside the fold, which
  // cannot take it, and the focus rested on the dialog's edge, which is nothing to see.
  // Asked until it is so: the dialog hands the focus on once the page has come to rest.
  await expect.poll(focus, 'where the focus is').toBe('in the page')
})

// ---- a first visit ----

interface Miss { control: string, x: number, y: number, hit: string }

/** The controls among `selector` that would not take a press of their own: at the middle, or just inside either end. */
function misses(page: Page, selector: string): Promise<{ checked: number, misses: Miss[] }> {
  return page.evaluate(selector => {
    const describe = (el: Element) => (el.getAttribute('aria-label') || el.textContent.trim().replace(/\s+/g, ' ').slice(0, 30))
      + ` <${el.tagName.toLowerCase()} class="${el.className}">`
    const found: Miss[] = []
    let checked = 0
    for (const el of Array.from(document.querySelectorAll(selector))) {
      const at = el.getBoundingClientRect()
      if (!at.width || !at.height) continue
      checked++
      const y = at.top + at.height / 2
      for (const x of [at.left + at.width / 2, at.left + 4, at.right - 4]) {
        const hit = document.elementFromPoint(x, y)
        if (!hit || !(el === hit || el.contains(hit)))
          found.push({ control: describe(el), x: Math.round(x), y: Math.round(y), hit: hit ? describe(hit) : 'nothing' })
      }
    }
    return { checked, misses: found }
  }, selector)
}

// On a first visit the visitor opens a card from the list. "Back" and every other control of the bar
// must take its own press, at the middle and at both ends, and a press on "Back" leaves the card for
// the list, with nothing kept.
async function expectBackTakesItsPresses(page: Page, isMobile: boolean) {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await tiles(page).first().locator('mat-card').click()
  await expect(dialog(page)).toHaveCount(1)
  await expect(page.locator('.card-page.arriving')).toHaveCount(0)

  // The first card of the list is a bird's: "Back", the two buttons of the pair, and the link to the list where the bar has it.
  const pressed = await misses(page, '.card-page app-card-page-bar :is(a, button)')
  expect(pressed.checked, 'the controls of the bar').toBe(page.viewportSize().width >= HAS_LINK ? 4 : 3)
  expect(pressed.misses, 'presses on a control of the bar that would miss it').toEqual([])

  const at = await box(back(page))
  const middle = { x: at.x + at.width / 2, y: at.y + at.height / 2 }
  if (isMobile) await page.touchscreen.tap(middle.x, middle.y)
  else await page.mouse.click(middle.x, middle.y)
  await expect(dialog(page)).toHaveCount(0)
  await expectPath(page, '')
  expect(await page.context().cookies(), 'cookies written on a first visit').toEqual([])
}

test('on a first visit "Back" takes its own press and leaves the card', async ({ page, isMobile }) => {
  await expectBackTakesItsPresses(page, isMobile)
})

test.describe('at 1000px wide', () => {
  test.use({ viewport: { width: 1000, height: 800 } })

  test('on a first visit "Back" takes its own press and leaves the card', async ({ page, isMobile }) => {
    test.skip(isMobile, 'a window between the two layouts is a desktop\'s')
    await expectBackTakesItsPresses(page, isMobile)
  })
})

// ---- beside the sheet ----

test('a click beside the sheet leaves the card, and a selection dragged across the sheet\'s edge does not',
  async ({ page, isMobile }) => {
  test.skip(isMobile, 'on a phone the sheet is as wide as the screen')
  await open(page, WOODPECKER)
  const paper = await box(sheet(page))
  // The sheet is at most 1180px wide, with a plate or without, and from 761px of window the ground
  // shows beside it, 20px or more: in a window 1280px wide, 50px. The presses beside the sheet are
  // made in the middle of that room.
  expect(paper.x, 'there is room beside the sheet').toBeGreaterThan(20)
  const beside = paper.x / 2
  // The appendix entry stands beside the card and begins on the first screen.
  const entry = await box(sheet(page).locator('.note > div'))
  expect(entry.y + 70, 'the lines of the appendix entry that are dragged over are in the window').toBeLessThan(page.viewportSize().height)
  const selected = () => page.evaluate(() => getSelection().toString().length)
  // A page that closes is not gone at once: it leaves after its animation, and the address follows.
  // So a look straight after the drag sees the page whether it is closing or not; this one waits.
  const staysOpen = async () => {
    await page.waitForTimeout(600)
    await expect(dialog(page)).toHaveCount(1)
    await expectPath(page, `card/${WOODPECKER.id}`)
  }

  // A selection of the appendix entry, dragged out of the sheet and let go beside it.
  await page.mouse.move(entry.x + 200, entry.y + 10)
  await page.mouse.down()
  await page.mouse.move(paper.x + paper.width + beside, entry.y + 40, { steps: 5 })
  await page.mouse.up()
  expect(await selected(), 'characters selected by the drag out of the sheet').toBeGreaterThan(20)
  await staysOpen()

  // And the other way: begun in the margin beside the sheet, which is how a paragraph is often
  // selected, and let go on the text. The browser reports a click on the page for this one too.
  await page.mouse.click(entry.x + 5, entry.y + 5)
  expect(await selected()).toBe(0)
  await page.mouse.move(paper.x - beside, entry.y + 10)
  await page.mouse.down()
  await page.mouse.move(entry.x + 300, entry.y + 60, { steps: 8 })
  await page.mouse.up()
  expect(await selected(), 'characters selected by the drag into the sheet').toBeGreaterThan(100)
  await staysOpen()

  await page.mouse.click(beside, 400)
  await expect(dialog(page)).toHaveCount(0)
  await expectPath(page, '')
})

// ---- what the page says ----

test('the headings of a card\'s page come in order and none is empty', async ({ page }) => {
  await open(page, VULTURE)
  // A page can go on with the part about the bird itself, as this bird's does. That part's headings are its
  // own, and e2e/bird-side.spec.ts holds them: here they are held to the order and to saying something, and
  // the page's parts are counted without them, whether the part has arrived or not.
  const all = await dialog(page).locator('h1, h2, h3, h4, h5, h6').evaluateAll(els => els.map(el => ({
    level: Number(el.tagName[1]),
    // A heading may be written in the game's symbols, each of which has its name as a text.
    text: (el.textContent + ' ' + [...el.querySelectorAll('img')].map(img => img.alt).join(' ')).trim(),
    ofTheBird: !!el.closest('app-bird-side'),
  })))
  const headings = all.filter(heading => !heading.ofTheBird).map(({ level, text }) => ({ level, text }))
  expect(headings[0]).toEqual({ level: 1, text: VULTURE.name })
  expect(all.filter(heading => heading.level === 1)).toHaveLength(1)
  expect(all.filter(heading => !heading.text), 'headings without a text').toEqual([])
  all.slice(1).forEach((heading, i) =>
    expect(heading.level - all[i].level, `"${heading.text}" after "${all[i].text}"`).toBeLessThanOrEqual(1))
  const of = (level: number) => headings.filter(heading => heading.level === level).map(heading => heading.text.replace(/\s+/g, ' '))
  // The page's two containers, and the fan art, whose heading is the part's own.
  expect(of(2)).toEqual(['Card', 'Bird', 'Fan art'])
  // What the container "Card" holds, each part under a heading of its own.
  expect(of(3)).toEqual(['The card in words', 'Appendix entry', 'Compatible bonus cards (Best point value)', 'Official rulings',
    'Additional related rulings'])
  // The container "Bird" begins after everything the container "Card" holds.
  const names = headings.map(heading => heading.text)
  expect(names.indexOf('Bird'), 'the container "Bird" comes after the rulings').toBeGreaterThan(names.indexOf('Additional related rulings'))
  expect(names.indexOf('Card'), 'the container "Card" comes right after the name').toBe(1)
  // The fan art is the last heading of the page's own: the bird has a card in the Fan Art Pack, of which
  // the site has no picture, and the part has no heading for it.
  expect(headings.at(-1)).toEqual({ level: 2, text: 'Fan art' })
  expect(all.map(heading => heading.text)).not.toContain('Fan Art Pack')
})

test('a card reached from a ruling of another is drawn anew: its own eggs, its own numbers', async ({ page }) => {
  await open(page, KINGFISHER)
  const eggs = () => sheet(page).locator('.card-content .eggs .egg').count()
  expect(await eggs()).toBe(4)
  await dialog(page).locator(`[applink="/card/${MOORHEN.id}"]`).first().click()
  await shown(page, MOORHEN)
  await expect(sheet(page).locator('h1')).toHaveText(MOORHEN.name)
  // The card kept the previous bird's eggs when the open dialog was handed the next bird.
  expect(await eggs()).toBe(6)
  expect(await scroller(page).evaluate(el => el.scrollTop), 'the page starts at its top').toBe(0)
})

// While the next card is held back, everything in the sheet is not shown, and what is not shown
// cannot keep the keyboard focus: the browser hands it to the document, outside the page, where the
// keys that scroll do nothing. The page gives it to the dialog for that time, and back. "Back" in
// the bar is never held back, and keeps the focus it has.
test('the keyboard focus stays in the page when the page moves to another card', async ({ page }) => {
  await open(page, KINGFISHER)
  await dialog(page).locator(`[applink="/card/${MOORHEN.id}"]`).first().click()
  await shown(page, MOORHEN)

  // On "Back" in the bar, which every card has.
  await back(page).focus()
  await page.goBack()
  await shown(page, KINGFISHER)
  await expect(back(page)).toBeFocused()

  // On a link in the sheet, which the next card may not have: on the link, or with the dialog.
  const link = sheet(page).locator('app-species-links a').first()
  await link.focus()
  await expect(link).toBeFocused()
  await page.goForward()
  await shown(page, MOORHEN)
  expect(await page.evaluate(() => {
    const focus = document.activeElement
    return focus.closest('mat-dialog-container') ? 'in the page' : focus.tagName.toLowerCase()
  }), 'where the focus is').toBe('in the page')
})

// The plate of a bird's page has a file of its own: display-and-plate.spec.ts holds that the page of
// a bird the site has a plate for shows it to a visitor who has not chosen the plates in the "Bird
// display" list, and that the page of a bird without one asks for nothing of the plates.
