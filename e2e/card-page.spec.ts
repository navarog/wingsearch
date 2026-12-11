import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Locator, Page, Request } from '@playwright/test'
import { test, expect, expectPath, searchBox, tiles } from './fixtures'
import { LISTED } from './languages-today'
import { type Frame, holdBack, watchThePage } from './page-watch'
import { QUESTION as COOKIE_QUESTION } from './count-lines'

// The page of a bird or a hummingbird card. It is the card's dialog at the size of the window:
// a bar that stays at the top, and under it a sheet with the card, its name, what the card says
// under one line, the appendix entry, the bonus cards, the rulings. back-forward.spec.ts,
// keyboard-and-names.spec.ts and view-address.spec.ts hold what the dialog did before (the
// address, Back and Forward, the focus, the view in the address); this file holds what the page
// adds: the first request, the first screen, a phone, the bar and its cross, the keyboard.
// way-back.spec.ts holds where the cross, Escape and Back lead from every place a card is opened
// from, and card-page-sign.spec.ts the bar and the sheet of a page whose files are late.

const WOODPECKER = { id: 2, name: 'Acorn Woodpecker' }
const KINGFISHER = { id: 27, name: 'Belted Kingfisher' }
const MOORHEN = { id: 88, name: 'Common Moorhen' }
// A short column of text beside the card: its bonus cards stand right under the card and its links.
const WOODCOCK = { id: 13, name: 'American Woodcock' }
// One of the three birds the site has no species links for.
const PIPIT = { id: 264, name: 'Australasian Pipit' }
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
/** The bar's one control: the cross that leaves the card. */
const cross = (page: Page) => bar(page).getByRole('button', { name: 'Close', exact: true })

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

  // The cross leads to the list, which a visitor who came by a link has not seen yet.
  await cross(page).click()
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
  test(`at ${width}x${height} the first screen holds the card, the name, the line the card's words are under and the start of the appendix entry`,
    async ({ page, isMobile }) => {
      test.skip(isMobile, 'a wide screen')
      await page.setViewportSize({ width, height })
      await open(page, WOODPECKER)

      const card = await box(sheet(page).locator('.card-content'))
      const name = await box(sheet(page).locator('h1'))
      const fold = sheet(page).locator('details.fold')
      const numbers = await box(fold)
      const entry = await box(sheet(page).locator('.note > div'))
      for (const [what, part] of Object.entries({ card, name, fold: numbers }))
        expect(part.y + part.height, `the ${what} ends on the first screen`).toBeLessThanOrEqual(height)
      // The appendix entry has begun: its heading and three of its lines.
      const lineHeight = await sheet(page).locator('.note > div').evaluate(el => parseFloat(getComputedStyle(el).lineHeight))
      expect(entry.y + 3 * lineHeight, 'three lines of the appendix entry').toBeLessThanOrEqual(height)

      // The card says its numbers and its power, so the page does not say them again beside it:
      // they are under one line, closed when the page opens, and the power has no box of its own.
      await expect(sheet(page).locator('details')).toHaveCount(1)
      await expect(fold.locator('summary')).toHaveText('The card in words')
      expect(await fold.evaluate((el: HTMLDetailsElement) => el.open)).toBe(false)
      expect(numbers.height, 'the closed fold is one line high').toBeLessThan(60)
      await expect(sheet(page).locator('app-card-tiles')).toHaveCount(1)
      await expect(sheet(page).locator('.head > app-card-tiles, .how .power')).toHaveCount(0)
      for (const tile of await fold.locator('.tile').all()) await expect(tile).toBeHidden()
      expect(await symbols(fold.locator('.tile'))).toEqual(WOODPECKER_TILES)

      // The text is beside the card, in a column made for reading: wider than the 360px the dialog
      // gave it, and a line of the appendix entry is neither a newspaper column nor the width of
      // the window.
      expect(numbers.x, 'the fold stands beside the card').toBeGreaterThan(card.x + card.width)
      expect(entry.x, 'the appendix entry stands beside the card').toBeGreaterThan(card.x + card.width)
      expect(entry.y, 'and under the fold').toBeGreaterThan(numbers.y + numbers.height)
      expect(entry.width).toBeGreaterThan(480)
      expect(entry.width).toBeLessThan(600)
      const lines = await lineLengths(sheet(page).locator('.note > div'))
      const full = lines.slice(0, -1)
      expect(full.length, 'the appendix entry runs over several lines').toBeGreaterThan(2)
      const average = full.reduce((sum, length) => sum + length, 0) / full.length
      expect(average, `characters to a line (${lines.join(', ')})`).toBeGreaterThan(55)
      expect(average, `characters to a line (${lines.join(', ')})`).toBeLessThanOrEqual(80)

      // The site has a historical plate for this bird, and its page shows the plate to every visitor,
      // whatever they chose as "Bird display" (display-and-plate.spec.ts): the sheet has a third
      // column for it, which begins beside the name, and the text column ends before it.
      const columns = () => sheet(page).evaluate(el => getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length)
      const paper = () => sheet(page).evaluate(el => {
        const rect = el.getBoundingClientRect()
        return { right: rect.right - parseFloat(getComputedStyle(el).paddingRight), width: rect.width }
      })
      const plate = await box(sheet(page).locator('app-page-plate'))
      expect(await columns()).toBe(3)
      expect(numbers.x + numbers.width, 'the fold ends before the plate\'s column').toBeLessThan(plate.x)
      expect(plate.y, 'the plate begins beside the name').toBeLessThan(name.y + name.height)
      expect(Math.abs(plate.x + plate.width - (await paper()).right), 'the plate reaches the sheet\'s right-hand edge').toBeLessThan(1)
      expect((await paper()).width, 'the sheet').toBeLessThanOrEqual(width)

      // A bird the site has no plate for has no column kept for one: the text column ends where
      // the sheet's own padding begins.
      await open(page, BOOBY)
      await expect(sheet(page).locator('app-page-plate')).toHaveCount(0)
      expect(await columns()).toBe(2)
      const alone = await box(sheet(page).locator('details.fold'))
      expect(Math.abs(alone.x + alone.width - (await paper()).right), 'the fold reaches the sheet\'s right-hand edge').toBeLessThan(1)
      expect((await paper()).width, 'the sheet').toBeLessThanOrEqual(width)
    })
}

test('a hummingbird card has the same page: the card, its name, and its bonus cards beside it', async ({ page, isMobile }) => {
  await open(page, WOODSTAR)
  await expect(sheet(page).locator('app-hummingbird-card')).toHaveCount(1)
  await expect(sheet(page).locator('h1')).toHaveText(WOODSTAR.name)
  // The card prints no number and no power, so the page has no tile, no fold and no power.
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

test('a bonus card keeps its dialog', async ({ page }) => {
  await page.goto(`card/${ANATOMIST.id}`)
  await expect(dialog(page)).toHaveAccessibleName(ANATOMIST.name)
  await expect(page.locator('.card-page, app-card-page-bar')).toHaveCount(0)
  await expect(page.locator('.card-detail-panel')).not.toHaveClass(/card-page-panel/)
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

// ---- what the card says, under one line ----

// At both sizes: on a phone the fold was always there, and on a wide screen the tiles stood open
// beside the card until the power's box went.
test('what the card says is under one line, which opens and closes from the keyboard: the tiles, and the power last', async ({ page }) => {
  await open(page, WOODPECKER)
  const fold = sheet(page).locator('details.fold')
  const line = fold.locator('summary')
  await expect(line).toHaveText('The card in words')
  expect(await fold.evaluate((el: HTMLDetailsElement) => el.open)).toBe(false)
  await expect(fold.locator('.tile').first()).toBeHidden()
  await expect(fold.locator('.power')).toBeHidden()
  // Under the fold comes the appendix entry: the fold is one line high.
  expect((await box(fold)).height).toBeLessThan(60)

  await line.focus()
  await page.keyboard.press('Enter')
  expect(await fold.evaluate((el: HTMLDetailsElement) => el.open)).toBe(true)
  expect(await symbols(fold.locator('.tile'))).toEqual(WOODPECKER_TILES)
  for (const tile of await fold.locator('.tile').all()) await expect(tile).toBeVisible()
  await expect(fold.locator('.tile').nth(0)).toHaveText('5')
  await expect(fold.locator('.tile').nth(5)).toHaveText('46 cm')

  // The power is the last row: under the two rows of tiles, as wide as the four of them, inside
  // the fold's frame, and nothing of the fold comes after it.
  const rows = fold.locator('.tiles > li')
  await expect(rows).toHaveCount(9)
  const power = rows.last()
  await expect(power).toHaveClass('power')
  await expect(power).toBeVisible()
  await expect(power).toHaveText('WHEN ACTIVATED: Gain 1 from the birdfeeder, if available. You may cache it on this bird.')
  // What a screen reader says first is the kind of the power, in the card's words.
  await expect(power.locator('strong')).toHaveText('WHEN ACTIVATED:')
  expect(await symbols(power)).toEqual([['seed']])
  const frame = await box(fold)
  const at = { row: await box(power), first: await box(rows.first()), last: await box(rows.nth(7)) }
  expect(at.row.y, 'the power is under the tiles').toBeGreaterThanOrEqual(at.last.y + at.last.height)
  expect(Math.abs(at.row.x - at.first.x), 'it begins where the first tile begins').toBeLessThan(1)
  expect(Math.abs(at.row.x + at.row.width - (at.last.x + at.last.width)), 'and ends where the last tile ends').toBeLessThan(1)
  expect(at.row.y + at.row.height, 'it ends inside the fold').toBeLessThanOrEqual(frame.y + frame.height + 0.5)
  expect(frame.y + frame.height - (at.row.y + at.row.height), 'and is the last thing in it').toBeLessThan(3)
  // Its words are set at a size made for reading, and none reaches past the row.
  expect(await power.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(17)
  expect(await power.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0)
  expect(await scroller(page).evaluate(el => el.scrollWidth - el.clientWidth), 'nothing reaches sideways').toBe(0)

  await page.keyboard.press('Space')
  expect(await fold.evaluate((el: HTMLDetailsElement) => el.open)).toBe(false)
  await expect(power).toBeHidden()
})

// On a first visit the cookie question is part of the list and waits there while a card is opened
// from a tile. The page lies over it. The fold's line is a control at every width now (from 761px
// the tiles stood open and there was no line to press), so at each size it has to take a press of
// its own, at its middle and just inside both ends, and that press has to open it.
// Under the fold's line the page of this bird has the line about the beak of its Fan Art Pack card,
// which faces the other way (the line stood in the "Fan art" part until that part lost what has no
// picture under it). It is words and no control, and it is tried like one because it is new at
// this place: nothing may lie over it, and it may lie on nothing, with the fold closed and open.
async function expectFoldTakesItsPress(page: Page) {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
  await expect(page.getByRole('region', { name: COOKIE_QUESTION })).toBeInViewport({ ratio: 1 })
  await tiles(page).first().locator('mat-card').click()
  await shown(page, BOOBY)

  const fold = sheet(page).locator('details.fold')
  await expect(fold.locator('summary')).toBeInViewport({ ratio: 1 })
  const pressed = await misses(page, '.card-page details.fold summary')
  expect(pressed.checked, 'the line of the fold').toBe(1)
  expect(pressed.misses, 'a press the fold\'s line would miss').toEqual([])
  // The beak of the Fan Art card: right under the fold's line, in the name's column, with the card's facts.
  const beak = sheet(page).locator('.head > details.fold + app-pack-beak .pack-beak')
  const BEAK = ['.pack-beak', '.beak-label', '.direction', '.beak-note'].map(one => `.card-page .head app-pack-beak ${one}`).join(', ')
  const beakIsClear = async (when: string) => {
    await beak.scrollIntoViewIfNeeded()
    await expect(beak, `the beak's line is whole in the window, ${when}`).toBeInViewport({ ratio: 1 })
    const [above, at] = [await box(fold), await box(beak)]
    expect(at.y, `the beak's line begins under the fold, ${when}`).toBeGreaterThanOrEqual(above.y + above.height - 0.5)
    const tried = await misses(page, BEAK)
    expect(tried.checked, 'the beak\'s line and its four rows: the label, the two cards and the note').toBe(5)
    expect(tried.misses, `something lies over the beak's line, ${when}`).toEqual([])
    return at
  }
  await expect(beak.locator('.beak-label')).toHaveText('Beak direction')
  await expect(beak.locator('.direction')).toHaveText([/^Fan Art card/, /^Regular card/])
  await expect(beak.locator('.direction img')).toHaveCount(2)
  await expect(beak.locator('.beak-note')).toHaveText('The beak filter uses the regular card.')
  const closed = await beakIsClear('with the fold closed')
  await fold.locator('summary').scrollIntoViewIfNeeded()
  const line = await box(fold.locator('summary'))

  // The press itself, where a mouse or a finger lands: the middle of the line.
  await page.mouse.click(line.x + line.width / 2, line.y + line.height / 2)
  expect(await fold.evaluate((el: HTMLDetailsElement) => el.open)).toBe(true)
  await expect(fold.locator('.tiles > li').last()).toHaveText(`WHEN PLAYED: ${BOOBY_POWER}`)
  // Open, the line is where it was and closes the fold again.
  expect((await misses(page, '.card-page details.fold summary')).misses, 'with the fold open').toEqual([])
  // The beak's line went down with what the fold shows, and is as clear there.
  const lower = await beakIsClear('with the fold open')
  expect(lower.height).toBeCloseTo(closed.height, 0)
  await fold.locator('summary').scrollIntoViewIfNeeded()
  const again = await box(fold.locator('summary'))
  await page.mouse.click(again.x + again.width / 2, again.y + again.height / 2)
  expect(await fold.evaluate((el: HTMLDetailsElement) => el.open)).toBe(false)

  // The power's box went from under the fold, and on a phone everything after it moved up by the
  // box's height. Each link, button and fold line of the page, brought into view, still takes a
  // press at its middle: on this card, and on one that has every part a page can have.
  const booby = await missedInPage(page)
  expect(booby.checked, `links, buttons and fold lines of ${BOOBY.name}'s page`).toBeGreaterThanOrEqual(5)
  expect(booby.missed, `a press ${BOOBY.name}'s page would miss`).toEqual([])
  await open(page, VULTURE)
  const vulture = await missedInPage(page)
  expect(vulture.checked, `links, buttons and fold lines of ${VULTURE.name}'s page`).toBeGreaterThan(booby.checked)
  expect(vulture.missed, `a press ${VULTURE.name}'s page would miss`).toEqual([])
  // The cookie question is still there to answer, behind the page.
  await expect(page.locator('app-consent button')).toHaveCount(2)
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

test('with the cookie question unanswered, the line over what the card says takes its own press', async ({ page }) => {
  await expectFoldTakesItsPress(page)
})

test.describe('the fold at 1000px wide', () => {
  test.use({ viewport: { width: 1000, height: 800 } })
  test.skip(({ isMobile }) => isMobile, 'a window\'s width, which the desktop has: the phone would only run the same again')

  test('with the cookie question unanswered, the line over what the card says takes its own press', async ({ page }) => {
    await expectFoldTakesItsPress(page)
  })
})

/** Where a card's page holds some words: each innermost element that has them, where it is, and whether it can be seen. */
const whereItSays = (page: Page, words: string) => sheet(page).getByText(words).evaluateAll(holders => holders.map(el => ({
  onCard: !!el.closest('.card-content'),
  lastRowOfFold: !!el.closest('details.fold') && el.closest('li') === el.closest('ul')?.lastElementChild
    && el.closest('app-card-tiles') === el.closest('details.fold').lastElementChild,
  seen: el.checkVisibility(),
})))

// The owner's page: the power stood on the drawn card and again in a box under "The card in words".
// The box is gone. The words are the last row under the fold, for whoever opens it.
test('a card\'s power is on its page once beside the drawn card: the last row under the closed fold, and no box', async ({ page }) => {
  await open(page, BOOBY)
  const ON_CARD = { onCard: true, lastRowOfFold: false, seen: true }
  expect(await whereItSays(page, BOOBY_POWER), 'as the page opens').toEqual([ON_CARD, { onCard: false, lastRowOfFold: true, seen: false }])
  await expect(sheet(page).locator('.how .power, .sheet > .power')).toHaveCount(0)
  // The reader sees the words once: on the card.
  await expect(sheet(page).getByText(BOOBY_POWER).filter({ visible: true })).toHaveCount(1)

  await sheet(page).locator('details.fold summary').click()
  expect(await whereItSays(page, BOOBY_POWER), 'with the fold open').toEqual([ON_CARD, { onCard: false, lastRowOfFold: true, seen: true }])
  const row = sheet(page).locator('details.fold .tiles > li').last()
  await expect(row).toHaveText(`WHEN PLAYED: ${BOOBY_POWER}`)
  // The symbol that stands beside this power on the card stands before its words here.
  expect(await symbols(row.locator('.power-icons'))).toEqual([['bonus_cards']])

  // A bird of a fan-designed pack is a bird: the same row, and no box.
  await page.goto(`card/${FLYCATCHER.id}`)
  await shown(page, FLYCATCHER)
  const said = (await sheet(page).locator('.card-content .power-row .text').innerText()).replace(/\s+/g, ' ').trim()
  expect(said.length, 'the power on the drawn card').toBeGreaterThan(40)
  await expect(sheet(page).locator('.how .power, .sheet > .power')).toHaveCount(0)
  const fold = sheet(page).locator('details.fold')
  expect(await fold.evaluate((el: HTMLDetailsElement) => el.open)).toBe(false)
  await expect(fold.locator('.tiles > li').last()).toHaveClass('power')
  await expect(fold.locator('.tiles > li').last()).toBeHidden()
  await fold.locator('summary').click()
  expect((await fold.locator('.tiles > li').last().innerText()).replace(/\s+/g, ' ').trim().toLowerCase()).toBe(said.toLowerCase())

  // A bird without a power has the eight tiles under the fold and no ninth row.
  await page.goto(`card/${SWAN.id}`)
  await shown(page, SWAN)
  await expect(sheet(page).locator('details.fold .tiles > li')).toHaveCount(8)
  await expect(sheet(page).locator('.tiles .power, .how .power')).toHaveCount(0)
})

// In another language the row is in that language: the power's kind from the language's sheet, its
// text from the language's card, as the drawn card has them.
test('the power\'s row is in the reader\'s language', async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }, { name: 'language', value: 'de', url: baseURL }])
  await page.goto(`card/${WOODPECKER.id}`)
  await expect(sheet(page).locator('.card-content .title')).toHaveText('Eichelspecht')
  const fold = sheet(page).locator('details.fold')
  await expect(fold.locator('summary')).toHaveText('Die Karte in Worten')
  expect(await fold.evaluate((el: HTMLDetailsElement) => el.open)).toBe(false)
  await fold.locator('summary').click()
  const row = fold.locator('.tiles > li').last()
  await expect(row.locator('strong')).toHaveText('Bei Aktivierung:')
  const onCard = (await sheet(page).locator('.card-content .power-row .text').innerText()).replace(/\s+/g, ' ').trim()
  expect(onCard).toMatch(/^bei aktivierung: \S/i)
  expect((await row.innerText()).replace(/\s+/g, ' ').trim().toLowerCase()).toBe(onCard.toLowerCase())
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
  await expect(line.getByRole('heading', { level: 2 })).toHaveText('Additional related rulings')
  expect(await fold.evaluate((el: HTMLDetailsElement) => el.open)).toBe(false)
  await expect(fold.locator('.ruling').first()).toBeHidden()
  expect((await box(fold)).height).toBeLessThan(60)
  // The card's own ruling stands open above the fold, and the heading of the fan art comes right under it.
  await expect(sheet(page).locator('.rulings > .rules .ruling')).toHaveCount(1)
  await expect(sheet(page).locator('.rulings > .rules .ruling')).toBeVisible()
  const closed = { fold: await box(fold), fanArt: await box(sheet(page).locator('app-fan-art h2')) }
  expect(closed.fanArt.y - (closed.fold.y + closed.fold.height), 'from the fold to the fan art\'s heading').toBeLessThan(40)

  await line.focus()
  await page.keyboard.press('Enter')
  expect(await fold.evaluate((el: HTMLDetailsElement) => el.open)).toBe(true)
  await expect(fold.locator('.ruling')).toHaveCount(3)
  for (const ruling of await fold.locator('.ruling').all()) await expect(ruling).toBeVisible()
  // Each general ruling under its own heading; two of these three share one.
  await expect(fold.locator('.ruling h3')).toHaveText(['Caching', 'Rerolling dice', 'Rerolling dice'])
  // Nothing in the open fold reaches past it.
  const frame = await box(fold)
  for (const ruling of await fold.locator('.ruling').all()) {
    const inside = await box(ruling)
    expect(inside.x).toBeGreaterThanOrEqual(frame.x)
    expect(inside.x + inside.width).toBeLessThanOrEqual(frame.x + frame.width)
  }

  await page.keyboard.press('Space')
  expect(await fold.evaluate((el: HTMLDetailsElement) => el.open)).toBe(false)
})

test('on a wide screen the related rulings stand open under their heading', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a wide screen')
  await open(page, WOODPECKER)
  await expect(sheet(page).locator('.rulings details')).toHaveCount(0)
  await expect(sheet(page).locator('.rulings > h2')).toHaveText(['Official rulings', 'Additional related rulings'])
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
//   cross is: it is set in a font of the device. A symbol takes its room only when its file arrives and pushes what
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
// cards are next under the links), a hummingbird card, and at the two usual sizes a bird that has
// no links.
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
 * Opens the fold over what the card says and holds its last row, the power in words, to being whole
 * in the frame that first draws it: every symbol of the row is here, opening the fold asks for no
 * symbol and no font, and some frames later the row and everything in it are where they were.
 */
async function expectPowerRowWhole(page: Page, name: string) {
  const fold = sheet(page).locator('details.fold')
  await expect(fold.locator('summary')).toBeVisible()
  // In the page, and not drawn: a fold without the row would otherwise be found only by what reads it below.
  const underFold = fold.locator('.tiles > li.power')
  await expect(underFold, `the power's row of ${name}, under its fold`).toHaveCount(1)
  await expect(underFold, `the power's row of ${name} while its fold is closed`).toBeHidden()
  const asked: string[] = []
  const note = (request: Request) => {
    if (/\/assets\/icons\/|\/media\/[^/]+\.(woff2?|otf|ttf)$/.test(request.url())) asked.push(request.url())
  }
  page.on('request', note)
  // Read in the page, on the next frame: after a press on the line that is the first frame with the row in it.
  const read = (press: boolean) => fold.evaluate((el: HTMLDetailsElement, press) =>
    new Promise<{ open: boolean, drawn: boolean, missing: string[], pictures: number, places: string[] }>(done => {
      if (press) el.querySelector('summary').click()
      requestAnimationFrame(() => {
        const row = el.querySelector('.tiles > li.power')
        const pictures = Array.from(row.querySelectorAll('img'))
        done({
          open: el.open,
          drawn: row.checkVisibility({ visibilityProperty: true }),
          pictures: pictures.length,
          missing: pictures.filter(picture => !picture.complete || !picture.naturalWidth).map(picture => picture.alt),
          places: [row, ...Array.from(row.querySelectorAll('*'))].map(part => {
            const { x, y, width, height } = part.getBoundingClientRect()
            return `${part.tagName.toLowerCase()}: ${x},${y} ${width}x${height}`
          }),
        })
      })
    }), press)

  const first = await read(true)
  expect(first.open && first.drawn, `the power's row of ${name} is drawn once its fold is open`).toBe(true)
  expect(first.pictures, `symbols in the power's row of ${name}`).toBeGreaterThan(0)
  expect(first.missing, `symbols of the power's row of ${name} that are not here in its first frame`).toEqual([])
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => document.fonts.ready)
  await twoFrames(page)
  const later = await read(false)
  expect(later.places, `where the power's row of ${name} and its parts are, some frames after the first`).toEqual(first.places)
  expect(asked, `symbols and fonts asked for once the fold of ${name} was open`).toEqual([])
  page.off('request', note)
}

for (const [width, height] of [[320, 640], [360, 740], [390, 844], [600, 900], [761, 800], [900, 800], [1280, 800]]) {
  test(`nothing in a card's page moves while its pictures, its fonts and its links arrive, ${width}px wide`,
    async ({ page, isMobile }) => {
    test.skip(isMobile !== width <= 760, 'a phone\'s widths on the phone, the others on the desktop')
    await page.setViewportSize({ width, height })
    await page.addInitScript(watchThePage)
    const symbols = await holdBack(page, '**/assets/icons/png/**')
    const fonts = await holdBack(page, /\/media\/[^/]+\.(woff2?|otf|ttf)$/)
    const links = await holdBack(page, '**/assets/data/species/*.json')
    const place = () => sheet(page).locator('.rail app-species-links').evaluate(el => el.getBoundingClientRect().height)

    for (const card of [KINGFISHER, WOODCOCK, WOODSTAR, ...(width === 390 || width === 1280 ? [PIPIT] : [])]) {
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
      // may be drawn at all. The cross of the bar is, all the while.
      await expect(cross(page)).toBeVisible()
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
      await expect(cross(page)).toBeVisible()
      await expect(sheet(page).locator('app-bonus-strip li').first()).toBeVisible()
      // The dialog opens with an animation that scales it, and every place in it with it.
      await page.evaluate(() => Promise.all(document.getAnimations().map(animation => animation.finished.catch(() => null))))
      await twoFrames(page)
      expect(await place(), `the place held for the links of ${card.name}, once the page is shown`).toBe(LINKS_PLACE)
      const frames = await page.evaluate(() => (window as unknown as { frames: Frame[] }).frames)
      expect(frames.filter(frame => frame.shown).length, `frames in which ${card.name} is shown`).toBeGreaterThan(0)
      expect(frames.filter(frame => frame.shown && (frame.pictures > 0 || frame.fonts) && frame.after < PAGE_WAITS),
        `frames in which ${card.name} was shown while a symbol or a font was on its way`).toEqual([])
      expect(frames.filter(frame => !frame.control).length, `frames in which the bar of ${card.name} had no cross`).toBe(0)
      const before = await places(page)

      links.letGo()
      await shown(page, card)
      if (card === PIPIT) await expect(sheet(page).locator('app-species-links a')).toHaveCount(0)
      else await expect(sheet(page).locator('app-species-links a').first()).toBeVisible()
      await page.waitForLoadState('networkidle')
      await twoFrames(page)
      // The links take exactly the place that was held, and so does their absence.
      expect(await place(), `the place of the links of ${card.name}`).toBe(LINKS_PLACE)
      expect(moved(before, await places(page)), `what moved in the page of ${card.name} when its links arrived`).toEqual([])
      const shifts = await page.evaluate(() => (window as unknown as { shifts: { inPage: boolean }[] }).shifts)
      expect(shifts.filter(shift => shift.inPage), `layout shifts inside the page of ${card.name}`).toEqual([])
      // The power in words is the last row under the line "The card in words", and that fold was
      // closed through all of the above. Its symbols are symbols of the sheet and were waited for
      // with the rest, so the row is whole from the frame that first draws it and stays where it is.
      if (card === KINGFISHER || card === PIPIT) await expectPowerRowWhole(page, card.name)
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
  await expect(cross(page)).toBeVisible()
  await twoFrames(page)
  const frames = await page.evaluate(() => (window as unknown as { frames: Frame[] }).frames)
  expect(frames.filter(frame => frame.shown).length, 'frames in which the page is shown').toBeGreaterThan(0)
  expect(frames.filter(frame => !frame.control).length, 'frames in which the bar had no cross').toBe(0)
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
    await expect(cross(page)).toBeVisible()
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
// birds on the narrowest cards, and in another language a "Wikipedia (English)" on wider ones too.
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
  fi: { 320: 10.25, 761: 10.5 },
  // "Wikipedia (in inglese)"
  it: { 320: 10.5, 761: 10.75 },
  // "Vikipedija (engleski)"
  sr: { 320: 10.75 },
  // "Wikipedia (engelska)"
  sv: { 320: 10.75 },
  // "Vikipeedia (inglise keeles)"
  et: { 320: 9.75, 761: 10 },
  // "Wikipedia (Englisch)"
  de: { 320: 10.75 },
  // "Wikipedia (po angielsku)"
  pl: { 320: 10, 761: 10.25 },
  // "Вікіпедія (англійською)"
  uk: { 320: 10, 761: 10.5 },
  // "Wikipedie (anglicky)"
  cs: { 320: 10.75 },
  // "Уикипедия (английски)"
  bg: { 320: 10.25, 761: 10.5 },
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
    if (width === 320 || width === 761) expect(english.letters).toBeLessThan(english.full)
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

// The same line in every language, where the card is narrowest: on a phone 320px wide and in a
// window 761px wide. A language's longest line is on the first bird of its file of species links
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
      await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }, { name: 'language', value: code, url: baseURL }])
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
  // On a wide screen the heading is the page's own. On a phone the card carries the name, and the
  // heading is the name printed on it.
  const heading = isMobile ? sheet(page).locator('.card-content .title-border') : sheet(page).locator('h1')
  const places = () => bar(page).evaluate(el => [...el.children].map(child => {
    const rect = child.getBoundingClientRect()
    return [rect.left, rect.right, rect.top, rect.bottom]
  }))
  const frames = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))

  await expect(name).toHaveText(VULTURE.name)
  await expect(name).toBeHidden()
  // A screen reader has the name from the heading; the bar's copy is for the eye.
  await expect(name).toHaveAttribute('aria-hidden', 'true')
  // The name's place and the cross: the bar's two parts.
  const atTop = await places()
  expect(atTop).toHaveLength(2)
  // The height the bar always had, with one control or with two.
  expect((await box(bar(page))).height).toBe(isMobile ? 48 : 52)

  // The last four pixels of the heading still show under the bar: no name yet.
  const under = (await box(bar(page))).height
  const at = await box(heading)
  await scroller(page).evaluate((el, by) => el.scrollBy(0, by), at.y + at.height - under - 4)
  await frames()
  await expect(name).toBeHidden()
  // Four pixels further the heading is gone, and the bar has the name.
  await scroller(page).evaluate(el => el.scrollBy(0, 8))
  await expect(name).toBeVisible()
  await expect(name).toHaveCSS('opacity', '1')
  expect(await places(), 'nothing in the bar has moved').toEqual(atTop)

  await scroller(page).evaluate(el => el.scrollTo(0, 0))
  await expect(name).toBeHidden()
  expect(await places()).toEqual(atTop)
})

test('for a visitor who asked for less motion the name comes into the bar at once and the page opens without an animation',
  async ({ page }) => {
    await open(page, VULTURE)
    const name = bar(page).locator('.bar-name')
    const durations = () => name.evaluate(el => getComputedStyle(el).transitionDuration.split(', ').map(parseFloat))
    expect(Math.max(...await durations()), 'the name fades in').toBeGreaterThan(0)

    await page.emulateMedia({ reducedMotion: 'reduce' })
    expect(Math.max(...await durations())).toBe(0)
    await scroller(page).evaluate(el => el.scrollTo(0, 600))
    await expect(name).toBeVisible()
    await expect(name).toHaveCSS('opacity', '1')

    // Opened anew with the setting on: the dialog itself opens without its animation, which is
    // Angular Material's doing.
    await page.reload()
    await shown(page, VULTURE)
    await expect(page.locator('mat-dialog-container')).toHaveClass(/_mat-animation-noopable/)
  })

// The bar has one control, the cross at its right end, and beside it the card's name. Held at the
// narrowest screen the page is laid out for, on a phone, in a window between the two layouts and
// on a desktop: the cross is large enough for a finger, inside the window and inside the bar, and
// the bar is as tall as it was with two controls in it.
for (const [width, height] of [[320, 568], [390, 844], [1000, 800], [1280, 800]]) {
  test(`the bar holds the card's name and one cross at its right end, ${width}px wide`, async ({ page, isMobile }) => {
    test.skip(isMobile !== width <= 760, 'a phone\'s widths on the phone, the others on the desktop')
    await page.setViewportSize({ width, height })
    await open(page, VULTURE)

    await expect(bar(page).locator('button, a, [role="button"], [tabindex]')).toHaveCount(1)
    await expect(bar(page).getByRole('button')).toHaveCount(1)
    await expect(cross(page)).toBeVisible()
    await expect(bar(page)).not.toContainText('All cards')
    await expect(bar(page)).not.toContainText('Back to the question')

    const whole = await box(bar(page))
    const at = await box(cross(page))
    expect(whole.height, 'the bar\'s height').toBe(width <= 760 ? 48 : 52)
    expect(Math.min(at.width, at.height), 'the cross\'s shorter side').toBeGreaterThanOrEqual(44)
    // And what it takes of presses is no less: every corner of a square of 44px about its middle.
    expect(await cross(page).evaluate(el => {
      const { left, top, width, height } = el.getBoundingClientRect()
      const middle = { x: left + width / 2, y: top + height / 2 }
      return [[-21.5, -21.5], [21.5, -21.5], [-21.5, 21.5], [21.5, 21.5]].filter(([x, y]) => {
        const hit = document.elementFromPoint(middle.x + x, middle.y + y)
        return !(hit && el.contains(hit))
      })
    }), 'corners of the cross\'s 44px that would not take a press').toEqual([])
    expect(at.y, 'the cross begins inside the bar').toBeGreaterThanOrEqual(whole.y)
    expect(at.y + at.height, 'the cross ends inside the bar').toBeLessThanOrEqual(whole.y + whole.height)
    expect(at.x + at.width, 'the cross ends inside the window').toBeLessThanOrEqual(width)
    expect(width - (at.x + at.width), 'the room between the cross and the window\'s edge').toBeLessThanOrEqual(12)

    // A character of a font the device has, for the eye only: a screen reader is told "Close". Not
    // an icon of the icon font, which is a file and can be late.
    expect(await cross(page).locator('.cross').evaluate(el => {
      const { fontFamily, fontSize } = getComputedStyle(el)
      return { text: el.textContent, fontFamily, fontSize, hidden: el.getAttribute('aria-hidden') }
    })).toEqual({ text: '×', fontFamily: 'system-ui, sans-serif', fontSize: '30px', hidden: 'true' })
    await expect(bar(page).locator('mat-icon, .material-icons')).toHaveCount(0)

    // With the card's name in the bar: the name and the cross stand side by side inside the window.
    await scroller(page).evaluate(el => el.scrollTo(0, 700))
    const name = bar(page).locator('.bar-name')
    await expect(name).toBeVisible()
    const named = await box(name)
    expect(named.x, 'the name begins inside the window').toBeGreaterThanOrEqual(0)
    expect(named.x + named.width, 'the name ends before the cross').toBeLessThanOrEqual(at.x)
    expect(named.width, 'room for the name').toBeGreaterThanOrEqual(120)
    expect(await box(cross(page)), 'the cross has not moved for the name').toEqual(at)
    expect(await scroller(page).evaluate(el => el.scrollWidth - el.clientWidth), 'nothing reaches sideways').toBe(0)
  })
}

// ---- the keyboard ----

test('the keyboard scrolls the page, reaches the cross with the first Tab, and Enter, Space and Escape each leave the card for its tile',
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
    // The first stop of Tab is the cross, the bar's one control, and Enter on it leaves the card.
    await page.keyboard.press('Tab')
    await expect(cross(page)).toBeFocused()
    await page.keyboard.press('Enter')
    await left('Enter on the cross')

    // Space on the cross does the same, and scrolls nothing on its way.
    await again()
    await page.keyboard.press('Tab')
    await expect(cross(page)).toBeFocused()
    await page.keyboard.press('Space')
    await left('Space on the cross')

    // Escape, with the focus on the dialog and with the focus on the cross, and Back.
    await again()
    await page.keyboard.press('Escape')
    await left('Escape')
    await again()
    await page.keyboard.press('Tab')
    await expect(cross(page)).toBeFocused()
    await page.keyboard.press('Escape')
    await left('Escape on the cross')
    await again()
    await page.goBack()
    await left('Back')
  })

// The focus can be seen on the cross, and it goes round inside the page: Shift+Tab from the cross,
// the first control, is the last one of the page and not something of the list behind it.
test('the cross shows the keyboard focus, and Shift+Tab from it stays inside the page', async ({ page }) => {
  await open(page, VULTURE)
  await page.keyboard.press('Tab')
  await expect(cross(page)).toBeFocused()
  expect(await cross(page).evaluate(el => el.matches(':focus-visible'))).toBe(true)
  await page.keyboard.press('Shift+Tab')
  const focus = () => page.evaluate(() => {
    const at = document.activeElement
    if (at.classList.contains('cdk-focus-trap-anchor')) return 'the dialog\'s edge'
    const inPage = at.closest('mat-dialog-container') && !at.closest('app-card-page-bar')
    return inPage ? 'in the page' : `${at.tagName.toLowerCase()}.${at.className}`
  })
  // On a phone as well. The page's last link is one of its "Fan art" part, which every page has
  // and which is never folded. While a page of one column ended with the fold of the related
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

// On a first visit the cookie question is part of the list, under the search panel, and waits there
// while the visitor opens a card. The card's page lies over all of it, so the cross must take its
// own press, at the middle and at both ends, and a press there leaves the card with the question
// still to answer.
async function expectCrossTakesItsPresses(page: Page, isMobile: boolean) {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
  const question = page.getByRole('region', { name: COOKIE_QUESTION })
  await expect(question).toBeInViewport({ ratio: 1 })
  await tiles(page).first().locator('mat-card').click()
  await expect(dialog(page)).toHaveCount(1)
  await expect(page.locator('.card-page.arriving')).toHaveCount(0)

  const pressed = await misses(page, '.card-page app-card-page-bar button')
  expect(pressed.checked, 'the controls of the bar').toBe(1)
  expect(pressed.misses, 'presses on the cross that would miss it').toEqual([])
  // The cookie question is still there to answer, behind the page.
  await expect(page.locator('app-consent button')).toHaveCount(2)

  const at = await box(cross(page))
  const middle = { x: at.x + at.width / 2, y: at.y + at.height / 2 }
  if (isMobile) await page.touchscreen.tap(middle.x, middle.y)
  else await page.mouse.click(middle.x, middle.y)
  await expect(dialog(page)).toHaveCount(0)
  await expectPath(page, '')
  await expect(question).toBeInViewport({ ratio: 1 })
  await expect(page.locator('app-consent button')).toHaveCount(2)
}

test('with the cookie question unanswered, the cross takes its own press and leaves the card', async ({ page, isMobile }) => {
  await expectCrossTakesItsPresses(page, isMobile)
})

test.describe('at 1000px wide', () => {
  test.use({ viewport: { width: 1000, height: 800 } })

  test('with the cookie question unanswered, the cross takes its own press and leaves the card', async ({ page, isMobile }) => {
    test.skip(isMobile, 'a window between the two layouts is a desktop\'s')
    await expectCrossTakesItsPresses(page, isMobile)
  })
})

// ---- beside the sheet ----

test('a click beside the sheet leaves the card, and a selection dragged across the sheet\'s edge does not',
  async ({ page, isMobile }) => {
  test.skip(isMobile, 'on a phone the sheet is as wide as the screen')
  await open(page, WOODPECKER)
  const paper = await box(sheet(page))
  // The page of a bird with a plate has a wider sheet, for the plate's column: in a window 1280px
  // wide the room beside it is the page's own margin, 24px. The presses beside the sheet are made
  // in the middle of that room.
  expect(paper.x, 'there is room beside the sheet').toBeGreaterThan(20)
  const beside = paper.x / 2
  const entry = await box(sheet(page).locator('.note > div'))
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
  const parts = headings.filter(heading => heading.level === 2).map(heading => heading.text.replace(/\s+/g, ' '))
  expect(parts).toEqual(['Appendix entry', 'Compatible bonus cards (Best point value)', 'Official rulings', 'Additional related rulings',
    'Fan art'])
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
// keys that scroll do nothing. The page gives it to the dialog for that time, and back. The cross of
// the bar is never held back, and keeps the focus it has.
test('the keyboard focus stays in the page when the page moves to another card', async ({ page }) => {
  await open(page, KINGFISHER)
  await dialog(page).locator(`[applink="/card/${MOORHEN.id}"]`).first().click()
  await shown(page, MOORHEN)

  // On the cross of the bar, which every card has.
  await cross(page).focus()
  await page.goBack()
  await shown(page, KINGFISHER)
  await expect(cross(page)).toBeFocused()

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
