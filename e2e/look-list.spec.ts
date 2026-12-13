import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Page } from '@playwright/test'
import { PNG } from 'pngjs'
import { contrast } from './contrast'
import { test, expect, tiles, drawsCard, expectPath, pressesMissed, firstPage, closeFilters, filtersButton, filtersOpen } from './fixtures'
import { FILTERS_BESIDE } from '../src/app/search/filters-beside'
import { manyLanguages, withLanguages } from './made-up-languages'

// The list of cards as it looks (src/app/display/): the page's plain ground, which the list has as
// its own fill, so that its names and its last line stand on it whatever is painted behind the
// list; a card on that ground with a fine edge and no fill or shadow of a tile's own; how many
// cards stand in a row at each width of window, and beside the filters; the card's name under the
// card on a narrow screen; the small line over the window's foot that says how many of the cards
// found are shown, and the line after the last card; and the list's last row, which is whole while
// cards are still to come.
//
// In a window from 1080px the filters stand open beside the list when a page opens, and the list
// then has four cards in a row, or five: its first page is 20 cards. What a test says of the list
// across the page it says there with the filters hidden (`acrossThePage`), where six cards stand
// in a row and the list makes its 20 up to 24.
//
// The colours are read from the page: a rule of the list names a token of src/_tokens.scss, and a
// test asks the browser what that token comes to, so no colour is written here a second time.

const data = (file: string) => JSON.parse(readFileSync(join(__dirname, '..', 'src', 'assets', 'data', file), 'utf8'))
/** Every card of the site: the birds, the hummingbirds and the bonus cards. */
const ALL = data('master.json').length + data('hummingbirds.json').length + data('bonus.json').length
/** The cards the list takes at a time, before they are made up to a whole row (SLICE_WINDOW in the reducer). */
const PAGE_OF_CARDS = 18
/** The first card of the English list. */
const FIRST = data('master.json').find((card: { 'Common name': string }) => card['Common name'] === 'Abbott\'s Booby')
/** From this width of window a card is wide enough for its own print, and no name stands under it. */
const NAMES_UNDER = 660

/** A colour as a browser writes it: red, green, blue, and how much of it shows. */
const numbers = (colour: string) => {
  const [r, g, b, a = 1] = (colour.match(/[\d.]+/g) ?? []).map(Number)
  return [r, g, b, a]
}
/** What a value of the page's stylesheet comes to as a colour (`var(--ws-ink)`). */
const colourOf = async (page: Page, value: string) => numbers(await page.evaluate(value => {
  const probe = document.createElement('i')
  probe.style.color = value
  document.body.append(probe)
  const colour = getComputedStyle(probe).color
  probe.remove()
  return colour
}, value))
/** One property of the first element that fits, or of a pseudo-element of it, as the browser works it out. */
const styleOf = (page: Page, selector: string, property: string, pseudo?: string) =>
  page.evaluate(([selector, property, pseudo]) => {
    const style = getComputedStyle(document.querySelector(selector), pseudo || undefined)
    return style.getPropertyValue(property)
  }, [selector, property, pseudo ?? ''])

const pill = (page: Page) => page.locator('app-display .shown-pill')
const endLine = (page: Page) => page.locator('app-display .list-end')

/** The list of a visit, drawn, with its fonts. */
async function list(page: Page, at = './') {
  await page.goto(at)
  await expect(tiles(page).first()).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
}

/** One scroll to the page's end, as it is then. */
const toTheEnd = (page: Page) => page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))

interface Rows { cards: number, across: number, inLastRow: number, columnGap: number, rowGap: number, least: number, sideways: number }
/**
 * How the list's cards stand: how many there are, how many in the first row and in the last, the
 * room between two cards of a row and between two rows, the narrowest tile, and how far the page
 * scrolls sideways.
 */
const rows = (page: Page): Promise<Rows> => page.evaluate(() => {
  const boxes = [...document.querySelectorAll('.card-grid .card-tile')].map(tile => tile.getBoundingClientRect())
  const inRowOf = (box: DOMRect) => boxes.filter(other => Math.abs(other.top - box.top) < 1)
  const first = inRowOf(boxes[0])
  const second = boxes[first.length]
  const round = (px: number) => Math.round(px * 100) / 100
  return {
    cards: boxes.length,
    across: first.length,
    inLastRow: inRowOf(boxes[boxes.length - 1]).length,
    columnGap: first.length > 1 ? round(first[1].left - first[0].right) : 0,
    rowGap: second ? round(second.top - Math.max(...first.map(box => box.bottom))) : 0,
    least: round(Math.min(...boxes.map(box => box.width))),
    sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  }
})

/**
 * The list across the page: the filters, which a window from 1080px opens beside the list by itself,
 * are hidden. `from` is the width the window had before the test changed it: a window that becomes
 * that wide opens the filters in the page's next pass, which is waited for.
 */
async function acrossThePage(page: Page, from?: number) {
  if (page.viewportSize().width < FILTERS_BESIDE) return
  if (from !== undefined && from < FILTERS_BESIDE) await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'true')
  if (await filtersOpen(page)) await closeFilters(page)
}

test('the page stands on a plain ground, in the page\'s ink, and on no picture', async ({ page }) => {
  await list(page)
  const ground = await colourOf(page, 'var(--ws-ground)')
  const ink = await colourOf(page, 'var(--ws-ink)')
  expect(await styleOf(page, 'body', 'background-image'), 'the picture behind the page').toBe('none')
  expect(numbers(await styleOf(page, 'body', 'background-color')), 'the page\'s ground').toEqual(ground)
  expect(numbers(await styleOf(page, 'body', 'color')), 'the page\'s ink').toEqual(ink)
  expect(ground[3], 'how much of the ground shows').toBe(1)
  expect(contrast(ink, ground), 'the ink on the ground').toBeGreaterThanOrEqual(4.5)

  // What the list writes on the ground: the name under a card, where a card has one, and the line
  // after the last card. Each names its colour; a text further down the page than the window is
  // tall is not read by where `body` is drawn, so each is held to the ground's colour itself.
  // That the ground is what is painted behind them is read from the pixels, in the tests after this one.
  await list(page, './?find=Belted%20Kingfisher')
  await expect(endLine(page)).toBeVisible()
  expect(contrast(numbers(await styleOf(page, 'app-display .list-end', 'color')), ground), 'the line after the last card, on the ground')
    .toBeGreaterThanOrEqual(4.5)
  expect(contrast(numbers(await styleOf(page, '.card-tile .card-name', 'color')), ground), 'a card\'s name, on the ground')
    .toBeGreaterThanOrEqual(4.5)
  // The site's large name stands on the ground where the window is wide enough for it: large type,
  // 3 to 1. The list's page has its name in its band; the large one is drawn above the daily puzzle.
  await expect(page.locator('.wingsearch-title')).toBeHidden()
  await page.goto('./birdle')
  await expect(page.locator('app-daily-page')).toBeVisible()
  if (await page.locator('.wingsearch-title').isVisible())
    expect(contrast(numbers(await styleOf(page, '.wingsearch-title', 'color')), ground), 'the site\'s name, on the ground')
      .toBeGreaterThanOrEqual(3)
})

/**
 * What the browser paints behind each text of `selector` that is in the window, with the letters
 * made clear: the least contrast of the text's own colour on a pixel inside the boxes of its lines,
 * and the share of those pixels that are under 4.5 to 1. The line over the window's foot is put
 * away for the look: it lies over the list, and what is asked is what the list's texts stand on.
 */
async function behind(page: Page, selector: string) {
  const texts = await page.evaluate(selector => [...document.querySelectorAll(selector)].map(element => {
    const range = document.createRange()
    range.selectNodeContents(element)
    return {
      text: element.textContent.trim(),
      colour: getComputedStyle(element).color,
      lines: Array.from(range.getClientRects(), box => ({ left: box.left, top: box.top, right: box.right, bottom: box.bottom })),
    }
  }), selector)
  const clear = await page.addStyleTag({
    content: `${selector} { color: transparent !important } app-display .shown-pill { visibility: hidden !important }`,
  })
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  const window = page.viewportSize()
  const read: { text: string, least: number, under: number }[] = []
  for (const { text, colour, lines } of texts) {
    const ratios: number[] = []
    for (const line of lines) {
      // The whole pixels inside the line's box. A line that is not whole in the window is left out.
      const clip = {
        x: Math.ceil(line.left), y: Math.ceil(line.top),
        width: Math.floor(line.right) - Math.ceil(line.left), height: Math.floor(line.bottom) - Math.ceil(line.top),
      }
      if (clip.width < 1 || clip.height < 1 || clip.x < 0 || clip.y < 0) continue
      if (clip.x + clip.width > window.width || clip.y + clip.height > window.height) continue
      const { data } = PNG.sync.read(await page.screenshot({ clip, scale: 'css' }))
      for (let i = 0; i < data.length; i += 4) ratios.push(contrast(numbers(colour), [data[i], data[i + 1], data[i + 2]]))
    }
    if (!ratios.length) continue
    read.push({
      text,
      least: ratios.reduce((least, ratio) => Math.min(least, ratio)),
      under: ratios.filter(ratio => ratio < 4.5).length / ratios.length,
    })
  }
  await clear.evaluate((style: Element) => style.remove())
  return read
}

// Until the list's page had its band it drew a bird's picture behind its head, as large as the
// window let it, and that picture reached down behind the list: behind the names of the first row
// in a window 495 to 659px wide, where three cards stand in a row, and behind the end of a short
// list there and in a tall window. The list has the page's ground as its own fill, so its names and
// its last line stand on the ground whatever is painted behind the list.
for (const [width, height, at, texts] of [
  [640, 900, './', 3],
  [560, 900, './', 3],
  [600, 960, './?find=Belted%20Kingfisher', 2],
  [560, 900, './?find=ospray', 2],
  [1024, 1366, './?find=ospray', 1],
] as const) {
  const where = at === './' ? 'under the first rows of the whole list' : `in a list of one card (${at.slice(3)})`
  const title = `a card's name and the line after the last card stand on the ground itself at ${width}x${height}, ${where}`
  test(title, async ({ page, isMobile }) => {
    test.skip(isMobile !== (width < 600), 'a phone\'s size in the phone project, the others in the desktop project')
    await page.setViewportSize({ width, height })
    await list(page, at)
    if (at !== './') await expect(endLine(page)).toBeVisible()

    const read = await behind(page, 'app-display .card-name, app-display .list-end')
    expect(read.length, 'the names and the lines that were looked at').toBeGreaterThanOrEqual(texts)
    const faint = read.filter(text => text.least < 4.5).map(text => `"${text.text}": `
      + `${(100 * text.under).toFixed(1)}% of what is painted behind it is under 4.5 to 1, the least ${text.least.toFixed(2)} to 1`)
    expect(faint, 'texts of the list that do not stand on the ground').toEqual([])
  })
}

test('a card stands on the ground with a fine edge, and its tile has no fill and no shadow of its own', async ({ page }) => {
  await list(page)
  const ground = await colourOf(page, 'var(--ws-ground)')
  const edge = await colourOf(page, 'var(--ws-ink-3)')
  const paper = await colourOf(page, 'var(--ws-print-paper)')

  // The control of a tile, which a press opens: nothing of it is painted but what it holds.
  const tile = '.card-grid .card-tile mat-card'
  expect(numbers(await styleOf(page, tile, 'background-color'))[3], 'how much of the tile\'s own fill shows').toBe(0)
  expect(await styleOf(page, tile, 'box-shadow'), 'the tile\'s shadow').toBe('none')
  expect(await styleOf(page, tile, 'padding'), 'the tile\'s padding').toBe('0px')
  expect(numbers(await styleOf(page, '.card-grid .card-tile', 'background-color'))[3], 'the fill of the tile\'s place').toBe(0)

  // The card: on its own paper, as wide as its tile, 28 wide for every 43 tall, with the edge over it.
  const face = '.card-grid .card-tile .card-face'
  expect(numbers(await styleOf(page, face, 'background-color')), 'the card\'s paper').toEqual(paper)
  const shape = await page.evaluate(() => {
    const tile = document.querySelector('.card-grid .card-tile').getBoundingClientRect()
    const face = document.querySelector('.card-grid .card-tile .card-face').getBoundingClientRect()
    const card = document.querySelector('.card-grid .card-tile .card-face > *').getBoundingClientRect()
    return { tile: tile.width, face: face.width, tall: face.height, card: [card.width, card.height] }
  })
  expect(shape.face, 'the card is as wide as its tile').toBeCloseTo(shape.tile, 1)
  expect(shape.tall / shape.face, 'the card\'s shape').toBeCloseTo(43 / 28, 2)
  expect(shape.card[0], 'what draws the card fills the card\'s place, across').toBeCloseTo(shape.face, 1)
  expect(shape.card[1], 'what draws the card fills the card\'s place, down').toBeCloseTo(shape.tall, 1)
  expect(await styleOf(page, face, 'border-top-style', '::after'), 'the edge').toBe('solid')
  expect(numbers(await styleOf(page, face, 'border-top-color', '::after')), 'the edge\'s colour').toEqual(edge)
  // The rule says 1.5px, and a browser draws a border in whole pixels of its own: 1px in this one.
  const wide = parseFloat(await styleOf(page, face, 'border-top-width', '::after'))
  expect(wide, 'the edge\'s width, at least').toBeGreaterThanOrEqual(1)
  expect(wide, 'the edge\'s width, at most').toBeLessThanOrEqual(1.5)
  expect(await styleOf(page, face, 'pointer-events', '::after'), 'the edge takes no press').toBe('none')
  expect(contrast(edge, ground), 'the edge on the ground').toBeGreaterThanOrEqual(3)
  expect(contrast(edge, paper), 'the edge on the card\'s paper').toBeGreaterThanOrEqual(3)

  // The card's own ink is the one it had: the page's ink does not reach into a card.
  expect(numbers(await styleOf(page, `${face} .title`, 'color')), 'the ink of a card\'s name on the card').toEqual([0, 0, 0, 1])
})

test('a tile is a button named after its card, shows where the keyboard is and opens with Enter and with Space', async ({ page, isMobile }) => {
  await list(page)
  const ground = await colourOf(page, 'var(--ws-ground)')
  const ring = await colourOf(page, 'var(--ws-focus)')
  const first = tiles(page).first().locator('mat-card')
  await expect(first).toHaveAttribute('role', 'button')
  await expect(first).toHaveAttribute('tabindex', '0')
  await expect(first).toHaveAttribute('aria-label', FIRST['Common name'])
  await expect(page.getByRole('button', { name: FIRST['Common name'], exact: true })).toHaveCount(1)

  // No ring for a pointer; a ring of the focus colour, clear of the card, for the keyboard.
  expect(await styleOf(page, '.card-grid .card-tile mat-card', 'outline-style'), 'the ring with the keyboard elsewhere').toBe('none')
  await first.focus()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  await expect(first).toBeFocused()
  const focused = '.card-grid .card-tile mat-card:focus-visible'
  expect(await styleOf(page, focused, 'outline-style'), 'the ring').toBe('solid')
  expect(await styleOf(page, focused, 'outline-width'), 'the ring\'s width').toBe('3px')
  expect(await styleOf(page, focused, 'outline-offset'), 'the ring\'s room from the card').toBe('2px')
  expect(numbers(await styleOf(page, focused, 'outline-color')), 'the ring\'s colour').toEqual(ring)
  expect(contrast(ring, ground), 'the ring on the ground').toBeGreaterThanOrEqual(3)

  for (const key of ['Enter', 'Space']) {
    await first.focus()
    await page.keyboard.press(key)
    await expectPath(page, `card/${FIRST.id}`)
    await drawsCard(page, FIRST.id)
    await page.goBack()
    await expectPath(page, '')
    await expect(page.locator('.card-page')).toHaveCount(0)
  }
  // On a narrow screen the name under the card is part of what a press opens.
  if (isMobile) {
    await tiles(page).first().locator('.card-name').click()
    await expectPath(page, `card/${FIRST.id}`)
  }
})

const COLUMNS: [number, number][] = [
  [320, 1], [329, 1], [330, 2], [390, 2], [494, 2], [495, 3], [659, 3], [660, 4],
  [824, 4], [825, 5], [989, 5], [990, 6], [1280, 6], [1399, 6], [1400, 6], [1920, 6],
]
test('as many cards stand in a row as the window\'s width says, with the gaps of a narrow and of a wide list', async ({ page }) => {
  await list(page)
  let was = page.viewportSize().width
  for (const [width, across] of COLUMNS) {
    await page.setViewportSize({ width, height: 800 })
    // A window that becomes 1080px wide or more opens the filters beside the list: the list across the page.
    await acrossThePage(page, was)
    was = width
    await expect.poll(async () => (await rows(page)).across, `cards in a row in a window ${width}px wide`).toBe(across)
    const stands = await rows(page)
    if (across > 1) expect(stands.columnGap, `between two cards of a row at ${width}px`).toBeCloseTo(width < NAMES_UNDER ? 10 : 14, 1)
    expect(stands.rowGap, `between two rows at ${width}px`).toBeCloseTo(width < NAMES_UNDER ? 12 : 16, 1)
    expect(stands.sideways, `how far the page scrolls sideways at ${width}px`).toBe(0)
    expect(stands.least, `the narrowest card at ${width}px`).toBeGreaterThan(150)
  }
})

const BESIDE: [number, number][] = [[1080, 4], [1280, 4], [1399, 4], [1400, 5], [1920, 5]]
test('with the filters beside it the list has four cards in a row, and five in a wide window', async ({ page }) => {
  await list(page)
  for (const [width, across] of BESIDE) {
    await page.setViewportSize({ width, height: 800 })
    // A window of that width has the filters open, as the page opens there and when the window becomes
    // that wide: beside the list, which says so on its own element.
    await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'true')
    await expect(page.locator('app-display')).toHaveClass(/(^| )beside-filters( |$)/)
    await expect.poll(async () => (await rows(page)).across, `cards in a row in a window ${width}px wide`).toBe(across)
    const stands = await rows(page)
    expect(stands.columnGap, `between two cards of a row at ${width}px`).toBeCloseTo(16, 1)
    expect(stands.rowGap, `between two rows at ${width}px`).toBeCloseTo(18, 1)
    expect(stands.sideways, `how far the page scrolls sideways at ${width}px`).toBe(0)
  }
})

/** What each tile of the list says: to a screen reader, under its card, and on the card itself. */
const names = (page: Page) => page.evaluate(() => [...document.querySelectorAll('.card-grid .card-tile')].map(tile => {
  const name = tile.querySelector<HTMLElement>('.card-name')
  const opens = tile.querySelector('mat-card')
  const box = name.getBoundingClientRect()
  const within = tile.getBoundingClientRect()
  return {
    said: opens.getAttribute('aria-label'),
    under: name.textContent.trim(),
    shown: getComputedStyle(name).display !== 'none',
    hidden: name.getAttribute('aria-hidden'),
    inside: opens.contains(name),
    belowCard: box.top >= tile.querySelector('.card-face').getBoundingClientRect().bottom - 0.5,
    fits: box.width === 0 || (box.left >= within.left - 0.5 && box.right <= within.right + 0.5 && name.scrollWidth <= name.clientWidth),
    printed: tile.querySelector('app-bird-card .title, app-hummingbird-card .title')?.textContent.trim() ?? null,
    lang: name.getAttribute('lang'),
    printedLang: tile.querySelector('app-bird-card .title > span, app-hummingbird-card .title > span, app-bonus-card .title').getAttribute('lang'),
  }
}))

for (const [kind, at, first] of [
  ['a bird', './', 'Abbott\'s Booby'],
  ['a hummingbird', './?kind=hummingbird', null],
  ['a bonus card', './?kind=bonus', null],
  ['a bird in German', './?lang=de', 'Abbott-Tölpel'],
  // Japanese has names for the birds of one set: the list of that set.
  ['a bird in Japanese', './?lang=ja&expansion=asia&promo=', null],
  ['a bonus card in German', './?kind=bonus&lang=de', null],
] as [string, string, string | null][]) {
  test(`${kind} has its name under its card on a narrow screen and none on a wide one`, async ({ page, isMobile }) => {
    const language = /lang=(\w+)/.exec(at)?.[1] ?? 'en'
    await list(page, at)
    await expect(page.locator('html')).toHaveAttribute('lang', language)
    // The cards of another language come with its file: their names are then the tiles' names.
    if (first) await expect(tiles(page).first().locator('mat-card')).toHaveAttribute('aria-label', first)
    else await expect(tiles(page).first().locator('.card-name')).not.toHaveText('')
    const narrow = page.viewportSize().width < NAMES_UNDER
    expect(narrow, 'the phone is a narrow screen and the desk a wide one').toBe(isMobile)

    const said = await names(page)
    expect(said.length, 'tiles in the list').toBe(firstPage(page))
    for (const tile of said) {
      expect(tile.under, 'the name under a card is the name its tile says').toBe(tile.said)
      expect(tile.said.length, `a name (${tile.said})`).toBeGreaterThan(1)
      if (tile.printed !== null) expect(tile.under, 'the name under a card is the name printed on it').toBe(tile.printed)
      expect(tile.hidden, `${tile.said}: its name under the card is not said a second time`).toBe('true')
      expect(tile.inside, `${tile.said}: its name is part of what a press opens`).toBe(true)
      expect(tile.shown, `${tile.said}: its name is drawn`).toBe(narrow)
      // A name the language lacks is English and says so, under the card as on it.
      expect(tile.lang, `${tile.said}: the language its name says`).toBe(tile.printedLang)
      if (language === 'en') expect(tile.lang, `${tile.said}: an English name on the English site says nothing of its language`).toBeNull()
      if (narrow) {
        expect(tile.belowCard, `${tile.said}: its name stands under its card`).toBe(true)
        expect(tile.fits, `${tile.said}: its name is no wider than its card`).toBe(true)
      }
    }
    // Each name once among what a screen reader is told of the list.
    for (const tile of said.slice(0, 6))
      await expect(page.locator('.card-grid').getByRole('button', { name: tile.said, exact: true })).toHaveCount(1)
    expect((await rows(page)).sideways, 'how far the page scrolls sideways').toBe(0)
    if (narrow) {
      const type = await page.evaluate(() => {
        const style = getComputedStyle(document.querySelector('.card-tile .card-name'))
        return { weight: style.fontWeight, align: style.textAlign, family: style.fontFamily, size: parseFloat(style.fontSize) }
      })
      expect(type.weight).toBe('600')
      expect(type.align).toBe('center')
      expect(type.family, 'the name is set in the page\'s text face').toMatch(/^Jost\b/)
      expect(type.size, 'the name\'s size').toBe(15)
    }
  })
}

test('an Automa card\'s tile is named in words, under the card and to a screen reader', async ({ page }) => {
  await list(page, './?find=Autwitcher')
  await expect(tiles(page)).toHaveCount(1)
  const said = (await names(page))[0]
  expect(said.said).toBe('Automa: Autwitcher')
  expect(said.under).toBe('Automa: Autwitcher')
})

// The sign that asks for hand-made art (src/app/art-wanted) lies over the picture of a card that has
// no painted plate, in a room that is a share of the card: from 26% to 49% of the card's height,
// above the card's middle, which is the card's to be pressed at. The sign stands in the card's
// tile, and where the card's name stands under the card the tile is taller than the card: the room
// stays the card's share whatever the name's lines are. No test names a bird for carrying the sign:
// the cards are those of the sign's list that have no plate, the ones with the longest names.
const SIGNED: { name: string, hummingbird: boolean }[] = (() => {
  const listed: { ids: number[], birds: Record<string, string> } =
    JSON.parse(readFileSync(join(__dirname, '..', 'src', 'app', 'art-wanted', 'art-wanted.json'), 'utf8'))
  const plates: Record<string, unknown> = data('extra-assets.json').plates
  const hummingbirds = new Set<number>(data('hummingbirds.json').map((card: { id: number }) => card.id))
  const carrying = listed.ids.filter(id => !(id in plates)).map(id => ({ name: listed.birds[id], hummingbird: hummingbirds.has(id) }))
    .sort((one, other) => other.name.length - one.name.length)
  return [carrying.find(card => !card.hummingbird), carrying.find(card => card.hummingbird)].filter(Boolean)
})()
/** Where the sign's room and the sign lie on the card of the first tile that carries one, in pixels from the card's top and sides. */
const signOnCard = (page: Page) => page.evaluate(() => {
  const tile = document.querySelector('.card-grid .card-tile.asks-for-art')
  const card = tile.querySelector('.card-face').getBoundingClientRect()
  const room = tile.querySelector('app-art-wanted').getBoundingClientRect()
  const sign = tile.querySelector('app-art-wanted a').getBoundingClientRect()
  const middle = { x: card.left + card.width / 2, y: card.top + card.height / 2 }
  return {
    card: { width: card.width, height: card.height }, tile: tile.getBoundingClientRect().height,
    room: { top: room.top - card.top, bottom: room.bottom - card.top, left: room.left - card.left, right: card.right - room.right },
    sign: { top: sign.top - card.top, bottom: sign.bottom - card.top, height: sign.height },
    atMiddle: document.elementFromPoint(middle.x, middle.y)?.closest('mat-card, app-art-wanted a')?.localName ?? null,
  }
})
for (const card of SIGNED) {
  test(`the sign on ${card.hummingbird ? 'a hummingbird' : 'a bird'} without a plate keeps to the card, with the card's name under it and without`, async ({ page }) => {
    await list(page, `./?find=${encodeURIComponent(card.name)}`)
    await expect(page.locator('.card-grid .card-tile.asks-for-art app-art-wanted a')).toHaveCount(1)
    let lines = 0
    let was = page.viewportSize().width
    for (const width of [320, 330, 390, 494, 495, 659, 660, 1280]) {
      await page.setViewportSize({ width, height: 800 })
      await acrossThePage(page, was)
      was = width
      // A list of one card: the grid's own columns say how many cards would stand in a row.
      await expect.poll(() => page.evaluate(() => getComputedStyle(document.querySelector('.card-grid')).gridTemplateColumns.split(' ').length),
        `the columns of the list in a window ${width}px wide`).toBe(COLUMNS.find(([at]) => at === width)[1])
      await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
      const lies = await signOnCard(page)
      const under = lies.tile - lies.card.height
      if (width < NAMES_UNDER) expect(under, `the name under the card at ${width}px`).toBeGreaterThan(20)
      else expect(under, `nothing under the card at ${width}px`).toBeLessThan(0.5)
      lines = Math.max(lines, Math.round(under / 18))
      // The room: 26% of the card's height down to 49% of it, from 25% of its width to 95% of it.
      expect(Math.abs(lies.room.top - 0.26 * lies.card.height), `the room's top on the card at ${width}px`).toBeLessThan(1)
      expect(Math.abs(lies.room.bottom - 0.49 * lies.card.height), `the room's foot on the card at ${width}px`).toBeLessThan(1)
      expect(Math.abs(lies.room.left - 0.25 * lies.card.width), `the room's left side on the card at ${width}px`).toBeLessThan(1)
      expect(Math.abs(lies.room.right - 0.05 * lies.card.width), `the room's right side on the card at ${width}px`).toBeLessThan(1)
      // The sign is inside its room, so above the card's middle, and a press at the middle is the card's.
      expect(lies.sign.height, `the sign at ${width}px`).toBeGreaterThan(20)
      expect(lies.sign.top, `the sign's top in its room at ${width}px`).toBeGreaterThan(lies.room.top - 0.5)
      expect(lies.sign.bottom, `the sign's foot in its room at ${width}px`).toBeLessThan(lies.room.bottom + 0.5)
      expect(lies.sign.bottom, `the sign's foot above the card's middle at ${width}px`).toBeLessThan(lies.card.height / 2 - 1)
      expect(lies.atMiddle, `what a press at the card's middle lands on at ${width}px`).toBe('mat-card')
    }
    // The test's ground: at some width the name took more than one line, so the tile was well taller than the card.
    if (!card.hummingbird) expect(lines, 'the most lines the name took under the card').toBeGreaterThan(1)
  })
}

test('a small line over the window\'s foot says how many of the cards are shown, and goes on with the list', async ({ page }) => {
  await list(page)
  const { height, width } = page.viewportSize()
  const across = (await rows(page)).across
  const first = firstPage(page)
  await expect(pill(page)).toHaveText(`${first} of ${ALL} cards`)
  await expect(endLine(page)).toHaveCount(0)
  // It is drawn for the eye alone, takes no press, and nothing is told at each batch.
  await expect(pill(page)).toHaveAttribute('aria-hidden', 'true')
  expect(await styleOf(page, 'app-display .shown-pill', 'pointer-events')).toBe('none')
  expect(await page.locator('app-display [aria-live], app-display [role="status"], app-display [role="alert"]').count(),
    'parts of the list that speak by themselves').toBe(0)

  // Ten pixels over the window's foot, in the middle of the list, on the page's surface in the page's
  // ink. The list's middle is the window's but where the filters stand beside the list.
  const box = await pill(page).boundingBox()
  const within = await page.locator('app-display').boundingBox()
  expect(box.y + box.height, 'the pill\'s lower edge').toBeCloseTo(height - 10, 0)
  expect(box.x + box.width / 2, 'the pill\'s middle').toBeCloseTo(within.x + within.width / 2, 0)
  if (!await filtersOpen(page)) expect(within.x + within.width / 2, 'the list\'s middle').toBeCloseTo(width / 2, 0)
  const surface = await colourOf(page, 'var(--ws-surface)')
  const ink = await colourOf(page, 'var(--ws-ink)')
  expect(numbers(await styleOf(page, 'app-display .shown-pill', 'background-color'))).toEqual(surface)
  expect(numbers(await styleOf(page, 'app-display .shown-pill', 'color'))).toEqual(ink)
  expect(contrast(ink, surface), 'the pill\'s words on the pill').toBeGreaterThanOrEqual(4.5)
  expect(contrast(await colourOf(page, 'var(--ws-edge)'), await colourOf(page, 'var(--ws-ground)')), 'the pill\'s edge on the ground')
    .toBeGreaterThanOrEqual(3)
  // What is under it takes the press: a card of the list.
  const under = await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('.card-grid'), [box.x + box.width / 2, box.y + box.height / 2])
  expect(under, 'a press on the pill lands on the list under it').toBe(true)

  // The list takes its next cards: the pill says so, and stays where it is.
  await toTheEnd(page)
  const more = first + PAGE_OF_CARDS + (across - (first + PAGE_OF_CARDS) % across) % across
  await expect(tiles(page)).toHaveCount(more)
  await expect(pill(page)).toHaveText(`${more} of ${ALL} cards`)
  expect((await pill(page).boundingBox()).y, 'where the pill stands after the cards came').toBeCloseTo(box.y, 0)
})

test('after the last card a line says that every card is shown, and the pill says the same number twice', async ({ page }) => {
  // A search whose cards fit one page of the list.
  await list(page, './?find=heron')
  const found = await tiles(page).count()
  expect(found, 'cards the search finds').toBeGreaterThan(1)
  expect(found, 'cards the search finds').toBeLessThan(PAGE_OF_CARDS)
  await expect(endLine(page)).toHaveText(`All ${found} cards are shown.`)
  await expect(pill(page)).toHaveText(`${found} of ${found} cards`)
  // The line is a line of the page, after the cards and before the pill, and no part that speaks by itself.
  await expect(endLine(page)).not.toHaveAttribute('aria-hidden')
  await expect(endLine(page)).not.toHaveAttribute('role')
  // (The page is first scrolled to its end: until the list's end is in the window the pill stays over the window's foot.)
  await toTheEnd(page)
  const order = await page.evaluate(() => {
    const box = (selector: string) => document.querySelector(selector).getBoundingClientRect()
    return { cards: box('.card-grid').bottom, line: box('app-display .list-end'), pill: box('app-display .shown-pill'), foot: innerHeight }
  })
  expect(order.line.top, 'the line stands after the cards').toBeGreaterThanOrEqual(order.cards)
  expect(order.pill.top, 'the pill rests after the line').toBeGreaterThanOrEqual(order.line.bottom)
  expect(order.pill.bottom, 'the pill is in the window').toBeLessThanOrEqual(order.foot)

  // One card: its own two sentences.
  await list(page, './?find=Belted%20Kingfisher')
  await expect(tiles(page)).toHaveCount(1)
  await expect(endLine(page)).toHaveText('The one card is shown.')
  await expect(pill(page)).toHaveText('1 of 1 card')

  // No card: neither line. (The page is given time to draw them, by the line that says nothing was found.)
  await page.goto('./?find=qqqqxxzz')
  await expect(tiles(page)).toHaveCount(0)
  await expect(page.locator('app-display .card-grid')).toBeAttached()
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  await expect(pill(page)).toHaveCount(0)
  await expect(endLine(page)).toHaveCount(0)
})

test('the pill and the line count cards and never rulings', async ({ page }) => {
  await list(page, './?find=tucked&rulings=on')
  await expect(page.locator('.card-grid .ruling-tile').first()).toBeVisible()
  const rulings = await page.locator('.card-grid .ruling-tile').count()
  const found = await tiles(page).count()
  expect(rulings, 'rulings in the list').toBeGreaterThan(0)
  expect(found, 'cards in the list').toBeGreaterThan(1)
  await expect(endLine(page)).toHaveText(`All ${found} cards are shown.`)
  await expect(pill(page)).toHaveText(`${found} of ${found} cards`)

  // A ruling's panel and the note of a guess are panels of the page: its surface, its ink, its corners.
  const surface = await colourOf(page, 'var(--ws-surface)')
  const ink = await colourOf(page, 'var(--ws-ink)')
  for (const [panel, at] of [['.card-grid .ruling-tile', null], ['.card-grid .suggestion-note', './?find=ospray']] as [string, string | null][]) {
    if (at) await list(page, at)
    await expect(page.locator(panel).first()).toBeVisible()
    expect(numbers(await styleOf(page, panel, 'background-color')), `${panel}: its ground`).toEqual(surface)
    expect(numbers(await styleOf(page, panel, 'color')), `${panel}: its ink`).toEqual(ink)
    expect(await styleOf(page, panel, 'border-top-left-radius'), `${panel}: its corners`).toBe('20px')
    expect(await styleOf(page, panel, 'box-shadow'), `${panel}: its shadow`).toBe('none')
  }
  await expect(page.locator('.card-grid .suggestion-note')).toHaveAttribute('role', 'status')
})

// The last row of the list is whole while cards are still to come: the list takes a page of cards
// made up to the next whole row, and makes its last row whole again when a change of the window's
// width changes how many cards stand in a row.
// (At a desk the page opens with the filters beside the list and 20 cards, four or five in a row.
// Across the page, with the filters hidden, six stand in a row, and the list makes its 20 up to 24.)
const WHOLE: { width: number, height: number, beside?: boolean, across: number, after: number[] }[] = [
  { width: 1280, height: 800, across: 6, after: [24, 42, 60] },
  { width: 390, height: 844, across: 2, after: [18, 36, 54] },
  { width: 360, height: 640, across: 2, after: [18, 36, 54] },
  { width: 844, height: 390, across: 5, after: [20, 40, 60] },
  { width: 1920, height: 1080, across: 6, after: [24, 42, 60] },
  { width: 1280, height: 800, beside: true, across: 4, after: [20, 40, 60] },
]
for (const { width, height, beside, across, after } of WHOLE) {
  test(`the last row is whole after no, one and two scrolls at ${width}x${height}${beside ? ' with the filters beside the list' : ''}`, async ({ page, isMobile }) => {
    test.skip(isMobile !== (width < 600), 'a phone\'s size in the phone project, the others in the desktop project')
    await page.setViewportSize({ width, height })
    await list(page)
    if (beside) await expect(page.locator('app-display')).toHaveClass(/(^| )beside-filters( |$)/)
    else {
      await expect(tiles(page)).toHaveCount(firstPage(page))
      await acrossThePage(page)
    }
    for (const cards of after) {
      await expect(tiles(page)).toHaveCount(cards)
      const stands = await rows(page)
      expect(stands.across, 'cards in a row').toBe(across)
      expect(stands.inLastRow, `cards in the last row of ${cards}`).toBe(across)
      await expect(pill(page)).toHaveText(`${cards} of ${ALL} cards`)
      await toTheEnd(page)
    }
  })
}

test('the last row is made whole when the window\'s width changes how many cards stand in a row', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a window that changes its width is a desk\'s')
  await page.setViewportSize({ width: 1280, height: 800 })
  await list(page)
  // Four in a row beside the filters: twenty cards. With the filters hidden, six: twenty would leave
  // two in the last row.
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await acrossThePage(page)
  await expect(tiles(page)).toHaveCount(24)
  expect((await rows(page)).inLastRow, 'cards in the last row at six in a row').toBe(6)
  // Then five: twenty-four would leave four in the last row.
  await page.setViewportSize({ width: 900, height: 800 })
  await expect(tiles(page)).toHaveCount(25)
  expect((await rows(page)).inLastRow, 'cards in the last row at five in a row').toBe(5)
  await toTheEnd(page)
  await expect(tiles(page)).toHaveCount(45)
  // Four in a row: three more make forty-eight.
  await page.setViewportSize({ width: 700, height: 800 })
  await expect(tiles(page)).toHaveCount(48)
  expect((await rows(page)).inLastRow, 'cards in the last row at four in a row').toBe(4)
  // A window that becomes 1080px wide opens the filters beside the list: four in a row, and
  // forty-eight is whole, nothing is taken. Hidden again, six stand in a row, and it is whole still.
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect.poll(async () => (await rows(page)).across).toBe(4)
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  expect(await tiles(page).count(), 'cards at four in a row beside the filters').toBe(48)
  await acrossThePage(page)
  await expect.poll(async () => (await rows(page)).across).toBe(6)
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  expect(await tiles(page).count(), 'cards at six in a row').toBe(48)
  expect((await rows(page)).inLastRow, 'cards in the last row at six in a row').toBe(6)
  await expect(pill(page)).toHaveText(`48 of ${ALL} cards`)
})

test('at the list\'s end the last row holds what is left, and the line and the pill say every card', async ({ page }) => {
  // The 61 bonus cards: more than three pages of the list, and no whole number of rows of two or six.
  await list(page, './?kind=bonus')
  const all = data('bonus.json').length
  for (let scrolls = 0; scrolls < 6 && await tiles(page).count() < all; scrolls++) {
    const before = await tiles(page).count()
    expect((await rows(page)).inLastRow, `cards in the last row of ${before}, with cards still to come`).toBe((await rows(page)).across)
    await expect(endLine(page)).toHaveCount(0)
    await toTheEnd(page)
    await expect.poll(() => tiles(page).count(), 'the list takes its next cards').toBeGreaterThan(before)
  }
  await expect(tiles(page)).toHaveCount(all)
  await expect(endLine(page)).toHaveText(`All ${all} cards are shown.`)
  await expect(pill(page)).toHaveText(`${all} of ${all} cards`)
  const stands = await rows(page)
  expect(stands.inLastRow, 'cards in the last row').toBe(all % stands.across || stands.across)
})

// The pill lies over the list alone. On a first visit what stands above the list and under it
// takes its own presses and the pill's box reaches none of them, and nothing lies over the pill or
// over the first row of cards: what a press at the pill finds is the list's own, and each card of
// the first row takes a press wherever it is in the window.
const boxesOf = (page: Page, selector: string) => page.evaluate(selector =>
  [...document.querySelectorAll(selector)].map(element => element.getBoundingClientRect())
    .filter(box => box.width > 0).map(box => ({ left: box.left, right: box.right, top: box.top, bottom: box.bottom })), selector)
const apart = (one: { left: number, right: number, top: number, bottom: number }, other: typeof one) =>
  one.right <= other.left || other.right <= one.left || one.bottom <= other.top || other.bottom <= one.top

/**
 * What lies over the pill and over the first row of cards. The pill takes no press, so a press at
 * a point of it finds what is under it, which has to be the list's own; a point of a card of the
 * first row, at its middle and just inside its four corners where the window shows them, has to
 * find that card's tile.
 */
const over = (page: Page) => page.evaluate(() => {
  const named = (element: Element | null) => element
    ? `${element.localName}${typeof element.className === 'string' && element.className ? '.' + element.className.trim().split(/\s+/).join('.') : ''}`
    : 'nothing'
  const list = document.querySelector('app-display')
  const lying: string[] = []
  let pillPoints = 0
  const pill = document.querySelector('app-display .shown-pill').getBoundingClientRect()
  for (const x of [pill.left + 3, (pill.left + pill.right) / 2, pill.right - 3]) {
    const found = document.elementFromPoint(x, (pill.top + pill.bottom) / 2)
    pillPoints++
    if (!found || !list.contains(found)) lying.push(`over the pill at ${Math.round(x)}px: ${named(found)}`)
  }
  const tiles = [...document.querySelectorAll('.card-grid .card-tile')]
  const top = Math.min(...tiles.map(tile => tile.getBoundingClientRect().top))
  const row = tiles.filter(tile => Math.abs(tile.getBoundingClientRect().top - top) < 1)
  let cardPoints = 0
  for (const [n, tile] of row.entries()) {
    const box = tile.getBoundingClientRect()
    const points = [[(box.left + box.right) / 2, (box.top + box.bottom) / 2], [box.left + 6, box.top + 6], [box.right - 6, box.top + 6],
      [box.left + 6, box.bottom - 6], [box.right - 6, box.bottom - 6]]
    for (const [x, y] of points) {
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue
      cardPoints++
      const found = document.elementFromPoint(x, y)
      if (!found || !tile.contains(found)) lying.push(`over card ${n + 1} of the first row at ${Math.round(x)}, ${Math.round(y)}: ${named(found)}`)
    }
  }
  return { lying, pillPoints, cardPoints, across: row.length }
})

for (const [width, height] of [[1280, 800], [1000, 800], [390, 844]]) {
  test(`on a first visit the pill lies over no control, and nothing lies over the pill and the first row, at ${width}x${height}`, async ({ page, isMobile }) => {
    test.skip(isMobile !== (width < 600), 'a phone\'s size in the phone project, the desktop\'s in the desktop project')
    await page.setViewportSize({ width, height })
    // A browser the site shows German by itself, so that the line about the language is there too.
    await page.addInitScript(() => Object.defineProperty(navigator, 'languages', { get: () => ['de-DE', 'de', 'en'] }))
    const made = await withLanguages(page, manyLanguages({ de: { state: 'shipped' } }))
    await list(page)
    expect(made.times(), 'the list of languages was put into the site\'s script').toBe(1)
    await expect(page.locator('app-first-visit .first-visit')).toBeVisible()
    await expect(pill(page)).toBeVisible()

    // The line's buttons, the doors of the band and the buttons of the row with the count of cards.
    const controls = 'app-first-visit .way, app-site-band nav.doors a, app-search .found button'
    const [where] = await boxesOf(page, 'app-display .shown-pill')
    for (const control of await boxesOf(page, controls))
      expect(apart(where, control), `the pill (${JSON.stringify(where)}) and a control above the list (${JSON.stringify(control)}) lie apart`).toBe(true)
    const presses = await pressesMissed(page, controls)
    expect(presses.tried).toBeGreaterThanOrEqual(3 * 3)
    expect(presses.missed).toEqual([])

    // Nothing lies over the pill or over the first row: with the page at its top, as it opened.
    await page.evaluate(() => scrollTo(0, 0))
    const lies = await over(page)
    expect(lies.pillPoints, 'points of the pill that were tried').toBe(3)
    expect(lies.cardPoints, 'points of the first row\'s cards that were tried').toBeGreaterThanOrEqual(3 * lies.across)
    expect(lies.lying, 'what lies over the pill or over a card of the first row').toEqual([])
    // And nothing was stored for it.
    expect((await page.context().cookies()).map(cookie => cookie.name)).toEqual([])

    // The page's foot: the pill rests in the list, over the footer's links never.
    await page.goto('./?find=heron')
    await expect(endLine(page)).toBeVisible()
    await toTheEnd(page)
    const [rests] = await boxesOf(page, 'app-display .shown-pill')
    const footer = await boxesOf(page, 'footer a, footer button')
    expect(footer.length, 'links and buttons of the footer').toBeGreaterThan(2)
    for (const control of footer)
      expect(apart(rests, control), `the pill (${JSON.stringify(rests)}) and a control of the footer (${JSON.stringify(control)}) lie apart`).toBe(true)
    expect((await pressesMissed(page, 'footer a, footer button')).missed).toEqual([])
  })
}
