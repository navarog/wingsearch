import { readFileSync } from 'node:fs'
import { Page } from '@playwright/test'
import { PNG } from 'pngjs'
import { test, expect, tiles, closeFilters, openFilters, pressesMissed } from './fixtures'
import { chipsRail, setChips, setNumber } from './filter-controls'
import { FILTERS_BESIDE } from '../src/app/search/filters-beside'

// The row under the search row, with the chips of what is set in it: the button that shows the
// filters, the count of cards, Reset, and after Reset a chip for each filter that is set, in one
// line whatever their number. That line is a rail: where the chips are wider than it, it moves
// sideways (the wheel, a finger, the keyboard) and fades at an end beyond which more chips stand.
// So the row is as tall and the first row of cards begins as far down the page with no filter
// set, with one and with many. From 700px of window the rail stands in the row itself; in a
// narrower one it is a line of its own right under the row's three things.
//
// From 1080px of window (FILTERS_BESIDE) the first row of cards also begins on the line the
// filters' box begins on, with the filters shown and with them hidden.
//
// Every test opens the page with a kept choice of English (the `language` cookie), so that no
// line of a first visit about its language stands above the list, whatever languages a build
// ships: under such a line, and under the chips of a search read as a sentence, the list keeps
// the room above its first row that it keeps in a narrower window (first-visit.spec.ts,
// chips-first-visit.spec.ts).

const SITE = process.env.E2E_SITE || 'dist/wingsearch'

/** From this width of window the rail stands in the row itself. */
const RAIL_IN_ROW = 700
/** How far in from an end of the rail the chips fade while more stand beyond it, in px (filter-chips.component.scss). */
const FADE = 24
/** The page's ground, which a faded end shows (src/_tokens.scss, --ws-ground). */
const GROUND = [0xec, 0xeb, 0xe2]

/** Filters by their address, and how many chips they are. The first four leave cards in the list. */
const NONE = { address: './', chips: 0 }
/** Every promo pack switched off: one chip, "Not Promo packs". */
const ONE = { address: './?promo=', chips: 1 }
/** A kind of card, an expansion and four packs switched off: a chip for each switch that is still on. */
const EIGHT = { address: './?kind=bird,hummingbird&expansion=base,european,oceania,asia&promo=asia,ca', chips: 8 }
const TWELVE = { address: './?kind=bird,hummingbird&habitat=wetland&expansion=base,european,oceania,asia&promo=asia,ca,europe,nz,uk', chips: 12 }
/** Twelve tiles of the form and nothing else: Reset takes every one off, and no tile of the form comes or goes with them. */
const TWELVE_TILES = { address: './?habitat=forest,-grassland,wetland&food=fish,-seed,fruit,rodent&power=brown,pink&nest=bowl,platform&beak=left', chips: 12 }
type Filters = typeof NONE

test.beforeEach(async ({ context, baseURL }) => {
  await context.addCookies([{ name: 'language', value: 'en', url: baseURL }])
})

/** The page with these filters set, and its chips in the page. */
async function open(page: Page, filters: Filters, cards = true) {
  await page.goto(filters.address)
  await expect(page.locator('app-search .found h1.count')).toBeVisible()
  await expect(setChips(page), `a chip for each filter of ${filters.address}`).toHaveCount(filters.chips)
  if (cards) await expect(tiles(page).first()).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
}

/** Where the head of the list stands, in px down the page: the row, the first card and the filters' box, each to a tenth. */
const stands = (page: Page) => page.evaluate(() => {
  const box = (selector: string) => {
    const part = document.querySelector(selector)
    return part && part.getClientRects().length ? part.getBoundingClientRect() : null
  }
  const tenth = (px: number) => Math.round(px * 10) / 10
  const [row, card, filters] = [box('app-search .found'), box('.card-grid .card-tile'), box('app-search aside.filters')]
  return {
    row: tenth(row.height), under: tenth(row.bottom + scrollY),
    card: card ? tenth(card.top + scrollY) : null, filters: filters ? tenth(filters.top + scrollY) : null,
  }
})

/** The rail and its chips as they are drawn: boxes in the window, and what the rail says of its two ends. */
const railNow = (page: Page) => chipsRail(page).evaluate(rail => {
  const round = ({ left, right, top, bottom }: DOMRect) => ({ left, right, top, bottom })
  const style = getComputedStyle(rail)
  return {
    box: round(rail.getBoundingClientRect()),
    chips: Array.from(rail.querySelectorAll('button.tag')).map(chip => round(chip.getBoundingClientRect())),
    at: rail.scrollLeft, most: rail.scrollWidth - rail.clientWidth,
    before: rail.classList.contains('more-before'), after: rail.classList.contains('more-after'),
    mask: style.maskImage, bar: style.scrollbarWidth,
  }
})

/** How many lines the chips stand in: a chip begins a line when it begins under the line before it. */
const lines = (chips: { top: number, bottom: number }[]) => {
  let [count, bottom] = [0, -Infinity]
  for (const chip of [...chips].sort((a, b) => a.top - b.top)) {
    if (chip.top >= bottom - 1) count++
    bottom = Math.max(bottom, chip.bottom)
  }
  return count
}

/** The three things of the row, each as a box in the window. */
const rowThings = (page: Page) => page.locator('app-search .found > button, app-search .found > h1').evaluateAll(things =>
  things.map(thing => {
    const { left, right, top, bottom } = thing.getBoundingClientRect()
    return { what: thing.className.split(' ').pop(), left, right, top, bottom }
  }))

/** Whether a chip is whole in what the rail shows, clear of an end that fades, and whole in the window. */
async function wholeInView(page: Page, index: number) {
  const { box, chips, before, after } = await railNow(page)
  const chip = chips[index]
  const { width } = page.viewportSize()
  return chip.left >= Math.max(0, box.left + (before ? FADE : 0)) - 0.5 && chip.right <= Math.min(width, box.right - (after ? FADE : 0)) + 0.5
}

/** The pixels of one column of the window, from `top` down, as [r, g, b] each. */
async function column(page: Page, x: number, top: number, height: number) {
  const shot = PNG.sync.read(await page.screenshot({ clip: { x, y: top, width: 1, height }, scale: 'css', animations: 'disabled' }))
  return Array.from({ length: shot.height }, (_, y) => [...shot.data.subarray(4 * y, 4 * y + 3)])
}
const farFromGround = (pixels: number[][]) => pixels.filter(pixel => pixel.some((channel, i) => Math.abs(channel - GROUND[i]) > 24)).length

for (const [width, height] of [[1080, 800], [1280, 800], [1440, 900], [1920, 1080]] as const) {
  test.describe(`at ${width}x${height}`, () => {
    test.use({ viewport: { width, height } })
    test.skip(({ isMobile }) => isMobile, 'a wide window, in the desktop project')

    test('the row is as tall and the first card begins at one place with no filter, one, eight and twelve, the filters shown and hidden, '
      + 'and beside the filters on the line their box begins on', async ({ page }) => {
      expect(width).toBeGreaterThanOrEqual(FILTERS_BESIDE)
      const seen: { what: string, row: number, card: number }[] = []
      for (const filters of [NONE, ONE, EIGHT, TWELVE]) {
        await open(page, filters)
        const shown = await stands(page)
        expect(shown.filters, `${filters.chips} set: the filters stand beside the list`).not.toBeNull()
        expect(Math.abs(shown.card - shown.filters), `${filters.chips} set: how far the first card begins from the top of the filters' box, in px `
          + `(the card ${shown.card}, the box ${shown.filters})`).toBeLessThan(0.5)
        seen.push({ what: `${filters.chips} set, the filters shown`, row: shown.row, card: Math.round(shown.card) })
        await closeFilters(page)
        const hidden = await stands(page)
        seen.push({ what: `${filters.chips} set, the filters hidden`, row: hidden.row, card: Math.round(hidden.card) })
      }
      expect(seen, 'the row\'s height and the first card\'s top, state by state')
        .toEqual(seen.map(({ what }) => ({ what, row: seen[0].row, card: seen[0].card })))
    })
  })
}

test.describe('the rail of the chips beside the filters', () => {
  test.skip(({ isMobile }) => isMobile, 'a wide window, in the desktop project')

  test('is one line with one chip, eight and twelve, in the row after Reset, and Reset is whole in the window, under nothing, and takes a press', async ({ page }) => {
    await open(page, NONE)
    const { row } = await stands(page)
    await expect(chipsRail(page), 'with nothing set the rail draws no box').toBeHidden()
    for (const filters of [ONE, EIGHT, TWELVE, TWELVE_TILES]) {
      await open(page, filters, filters !== TWELVE_TILES)
      const { box, chips, bar } = await railNow(page)
      const things = await rowThings(page)
      const reset = things.find(thing => thing.what === 'row-reset')
      expect(lines(chips), `${filters.address}: the lines the chips stand in`).toBe(1)
      expect((await stands(page)).row, `${filters.address}: the row, as tall as with nothing set`).toBe(row)
      expect(lines(things), `${filters.address}: the row's three things stand in one line`).toBe(1)
      // The chips stand in that line, right of Reset.
      expect(chips[0].left, `${filters.address}: the first chip begins right of Reset`).toBeGreaterThan(reset.right)
      expect(chips[0].top, `${filters.address}: the chips begin no higher than the row's tallest thing`).toBeGreaterThanOrEqual(Math.min(...things.map(thing => thing.top)) - 0.5)
      expect(chips[0].bottom, `${filters.address}: and end no lower`).toBeLessThanOrEqual(Math.max(...things.map(thing => thing.bottom)) + 0.5)
      // The rail ends inside the window and draws no scroll bar.
      expect(box.right, `${filters.address}: the rail ends inside the window`).toBeLessThanOrEqual(page.viewportSize().width)
      expect(bar, `${filters.address}: the rail's scroll bar`).toBe('none')
      // Reset: whole in the window, and nothing over its middle or just inside either end.
      expect(reset.left, 'Reset begins inside the window').toBeGreaterThanOrEqual(0)
      expect(reset.right, 'Reset ends inside the window, left of the rail').toBeLessThanOrEqual(Math.min(page.viewportSize().width, box.left + 6))
      expect(await pressesMissed(page, 'app-search .found > button'), `${filters.address}: presses on the row's two buttons`).toEqual({ tried: 6, missed: [] })
    }
    // Reset takes the twelve off, by a press at its middle.
    const reset = await page.locator('app-search .found .row-reset').boundingBox()
    await page.mouse.click(reset.x + reset.width / 2, reset.y + reset.height / 2)
    await expect(setChips(page), 'the chips after Reset').toHaveCount(0)
    await expect(chipsRail(page), 'and the rail').toBeHidden()
    expect((await stands(page)).row, 'the row once nothing is set').toBe(row)
  })

  test('moves no control of the filters: with twelve chips every tile, step, pill and field stands where it stood with none', async ({ page }) => {
    const controls = () => page.evaluate(() => {
      const filters = document.querySelector('app-search aside.filters')
      scrollTo({ top: 0, behavior: 'instant' })
      filters.scrollTop = 0
      const box = filters.getBoundingClientRect()
      return [`the filters' box ${box.left} ${box.top} ${box.width}`, ...Array.from(filters.querySelectorAll('button, input, mat-select')).map((control, i) => {
        const at = control.getBoundingClientRect()
        return `${i} ${control.tagName.toLowerCase()}.${control.className.split(' ')[0]} ${Math.round(at.left * 10) / 10} ${Math.round(at.top * 10) / 10} `
          + `${Math.round(at.width * 10) / 10} ${Math.round(at.height * 10) / 10}`
      })]
    })
    await open(page, NONE)
    const before = await controls()
    expect(before.length, 'the controls of the filters').toBeGreaterThan(60)
    await open(page, TWELVE_TILES, false)
    expect(await controls(), 'with twelve chips in the row').toEqual(before)
  })

  test('a chip that is out of view is reached by Tab and is then whole in view, and a press takes its filter off and hands the keyboard on', async ({ page }) => {
    await open(page, TWELVE)
    const start = await railNow(page)
    expect(start.most, 'the twelve chips are wider than the rail, in px').toBeGreaterThan(100)
    expect(start.chips.filter(chip => chip.right > start.box.right).length, 'chips that end beyond the rail\'s end as the page opens').toBeGreaterThan(0)
    // From Reset, Tab goes through the chips in their order, before the filters.
    await page.locator('app-search .found .row-reset').focus()
    for (let index = 0; index < TWELVE.chips; index++) {
      await page.keyboard.press('Tab')
      await expect(setChips(page).nth(index), `chip ${index + 1} has the keyboard after ${index + 1} Tabs`).toBeFocused()
      await expect.poll(() => wholeInView(page, index), `chip ${index + 1} is whole in view with the keyboard on it`).toBe(true)
      expect(await setChips(page).nth(index).evaluate(chip => chip.matches(':focus-visible')), `chip ${index + 1} shows the keyboard`).toBe(true)
    }
    expect(await page.evaluate(() => scrollY), 'the page has not moved for it').toBe(0)
    // Enter on the last one: its filter is off, and the keyboard is on the chip that is the last now, whole in view.
    const before = await setNumber(page)
    await page.keyboard.press('Enter')
    await expect(setChips(page)).toHaveCount(TWELVE.chips - 1)
    await expect.poll(() => setNumber(page), 'the number on the button').toBe(before - 1)
    await expect(setChips(page).last(), 'the keyboard is handed to the last chip').toBeFocused()
    await expect.poll(() => wholeInView(page, TWELVE.chips - 2), 'which is whole in view').toBe(true)
    // And back to the first with Shift+Tab: whole in view again, at the rail's beginning.
    for (let index = TWELVE.chips - 3; index >= 0; index--) await page.keyboard.press('Shift+Tab')
    await expect(setChips(page).first()).toBeFocused()
    await expect.poll(async () => (await railNow(page)).at, 'the rail is back at its beginning').toBe(0)
    // Space on the first: the next chip takes its place and the keyboard.
    const second = await setChips(page).nth(1).getAttribute('aria-label')
    await page.keyboard.press('Space')
    await expect(setChips(page)).toHaveCount(TWELVE.chips - 2)
    await expect(setChips(page).first()).toHaveAttribute('aria-label', second)
    await expect(setChips(page).first(), 'the keyboard is handed to the chip that stands in its place').toBeFocused()
  })

  test('a chip that the keyboard comes to from down the list is brought into the window clear of the search row', async ({ page }) => {
    await open(page, EIGHT)
    await page.evaluate(() => scrollTo(0, 1200))
    await expect.poll(() => page.evaluate(() => scrollY), 'the page stands down the list').toBeGreaterThan(600)
    // The keyboard is put on Reset where the page stands, and Tab goes on to the first chip.
    await page.locator('app-search .found .row-reset').evaluate((reset: HTMLElement) => reset.focus({ preventScroll: true }))
    await page.keyboard.press('Tab')
    await expect(setChips(page).first()).toBeFocused()
    const clear = () => page.evaluate(() => {
      const chip = document.activeElement.getBoundingClientRect()
      const field = document.querySelector('app-search .fieldrow').getBoundingClientRect()
      return { underTheSearchRow: chip.top - field.bottom >= -0.5, inTheWindow: chip.bottom <= innerHeight && chip.top >= 0 }
    })
    await expect.poll(clear, 'the chip with the keyboard, against the search row that stays at the window\'s top')
      .toEqual({ underTheSearchRow: true, inTheWindow: true })
    expect(await wholeInView(page, 0), 'and it is whole in what the rail shows').toBe(true)
  })

  test('the wheel over the rail moves the rail while more chips stand that way, and the page once the rail is at its end', async ({ page }) => {
    await open(page, TWELVE)
    const { box, most } = await railNow(page)
    expect(most).toBeGreaterThan(100)
    const at = () => railNow(page).then(rail => Math.round(rail.at))
    const pageAt = () => page.evaluate(() => Math.round(scrollY))
    await page.mouse.move((box.left + box.right) / 2, (box.top + box.bottom) / 2)
    // Down, notch by notch: the rail goes, the page stays.
    let wheeled = 0
    while (await at() < Math.floor(most)) {
      const from = await at()
      await page.mouse.wheel(0, 100)
      await expect.poll(at, 'the rail after a notch of the wheel').toBeGreaterThan(from)
      expect(await pageAt(), 'the page, while more chips stand that way').toBe(0)
      expect(++wheeled, 'notches of the wheel to the rail\'s end').toBeLessThan(40)
    }
    // At its end the wheel is the page's.
    await page.mouse.wheel(0, 100)
    await expect.poll(pageAt, 'the page, once the rail is at its end').toBeGreaterThan(0)
    expect(await at(), 'the rail stays at its end').toBe(Math.round(most))
    // Back up over the rail, which has gone up with the page: the rail goes back first.
    const now = await railNow(page)
    await page.mouse.move((now.box.left + now.box.right) / 2, (now.box.top + now.box.bottom) / 2)
    const [railFrom, pageFrom] = [await at(), await pageAt()]
    await page.mouse.wheel(0, -100)
    await expect.poll(at, 'the rail after a notch back').toBeLessThan(railFrom)
    expect(await pageAt(), 'the page, while more chips stand that way').toBe(pageFrom)
  })

  test('an end of the rail fades exactly while more chips stand beyond it', async ({ page }) => {
    // Chips that fit: no fade at either end.
    await open(page, ONE)
    expect(await railNow(page)).toMatchObject({ before: false, after: false, mask: 'none', most: 0 })

    await open(page, TWELVE)
    const start = await railNow(page)
    expect(start, 'as the page opens: more chips stand after the rail\'s end, none before its beginning').toMatchObject({ before: false, after: true, at: 0 })
    expect(start.mask, 'the fade is at the rail\'s end').toMatch(/^linear-gradient\(to left, rgba\(0, 0, 0, 0\)/)
    // By the pixels: with a chip across the rail's end, the last column of the rail is the page's
    // ground, and a column further in than the fade shows the chip.
    const across = start.chips.find(chip => chip.right > start.box.right + 30)
    await chipsRail(page).evaluate((rail, by) => { rail.scrollLeft = by }, Math.max(0, (across.left + across.right) / 2 - start.box.right))
    await expect.poll(async () => (await railNow(page)).after).toBe(true)
    const end = await railNow(page)
    const [top, tall] = [Math.ceil(end.box.top), Math.floor(end.box.bottom - end.box.top) - 1]
    expect(farFromGround(await column(page, Math.floor(end.box.right) - 1, top, tall)), 'pixels of the rail\'s last column that are not the ground').toBe(0)
    // (A chip's edge is 2px at its top and 2px at its foot, and nothing like the ground.)
    expect(farFromGround(await column(page, Math.floor(end.box.right) - FADE - 12, top, tall)), 'pixels of a column further in than the fade that show a chip')
      .toBeGreaterThanOrEqual(4)

    // In the middle both ends fade, and at the rail's end only its beginning.
    await chipsRail(page).evaluate((rail, by) => { rail.scrollLeft = by }, Math.round(start.most / 2))
    await expect.poll(() => railNow(page), 'in the middle').toMatchObject({ before: true, after: true })
    expect((await railNow(page)).mask).toMatch(/^linear-gradient\(to right, rgba\(0, 0, 0, 0\).*rgba\(0, 0, 0, 0\)\)$/)
    // "Exactly" is to the pixel: two pixels from either end more chips still stand beyond it, and that end fades.
    const both = /^linear-gradient\(to right, rgba\(0, 0, 0, 0\).*rgba\(0, 0, 0, 0\)\)$/
    await chipsRail(page).evaluate(rail => { rail.scrollLeft = 2 })
    await expect.poll(() => railNow(page), '2px from the rail\'s beginning').toMatchObject({ at: 2, before: true, after: true })
    expect((await railNow(page)).mask, '2px from the rail\'s beginning both ends fade').toMatch(both)
    await chipsRail(page).evaluate(rail => { rail.scrollLeft = rail.scrollWidth - rail.clientWidth - 2 })
    await expect.poll(() => railNow(page), '2px before the rail\'s end').toMatchObject({ at: start.most - 2, before: true, after: true })
    expect((await railNow(page)).mask, '2px before the rail\'s end both ends fade').toMatch(both)
    await chipsRail(page).evaluate(rail => { rail.scrollLeft = rail.scrollWidth })
    await expect.poll(() => railNow(page), 'at the rail\'s end').toMatchObject({ before: true, after: false })
    const last = await railNow(page)
    expect(last.mask, 'the fade is at the rail\'s beginning').toMatch(/^linear-gradient\(to right, rgba\(0, 0, 0, 0\)/)
    expect(farFromGround(await column(page, Math.ceil(last.box.left), top, tall)), 'pixels of the rail\'s first column that are not the ground').toBe(0)
    // The last chip stands whole before the rail's end, at full strength.
    expect(last.chips[last.chips.length - 1].right, 'the last chip ends inside the rail').toBeLessThanOrEqual(last.box.right)

    // Chip by chip the filters go: the rail fades at its end for as long as more chips stand there, and no longer.
    await chipsRail(page).evaluate(rail => { rail.scrollLeft = 0 })
    for (let left = TWELVE.chips - 1; left > 0; left--) {
      await setChips(page).first().click()
      await expect(setChips(page)).toHaveCount(left)
      await expect.poll(async () => {
        const { before, after, most, mask } = await railNow(page)
        return [before, after, mask === 'none'].join()
      }, `with ${left} chips`).toBe([false, (await railNow(page)).most > 1, !((await railNow(page)).most > 1)].join())
    }
    expect((await railNow(page)).most, 'one chip fits the rail').toBe(0)
  })
})

// The site's languages, from the list the build is made of: a language that joins the list is
// tried here too, and no line names one.
const LANGUAGES: { code: string, english: string }[] = JSON.parse(readFileSync('i18n/languages.json', 'utf8'))
const BONUS: { id: number, 'Bonus card': string }[] = JSON.parse(readFileSync(`${SITE}/assets/data/bonus.json`, 'utf8'))

/** The bonus card with the longest name in a language, by the file the build serves: its chip is the longest the set has. */
const longestBonus = (code: string) => {
  const names: Record<string, { Name?: string }> = code === 'en' ? {} : JSON.parse(readFileSync(`${SITE}/assets/data/i18n/${code}.json`, 'utf8')).bonuses ?? {}
  return BONUS.map(card => ({ id: card.id, name: names[card.id]?.Name || card['Bonus card'] })).sort((a, b) => b.name.length - a.name.length)[0]
}

test.describe('the rail with the longest names the set has, language by language', () => {
  test.skip(({ isMobile }) => isMobile, 'at 1280 wide, in the desktop project')

  for (const { code, english } of LANGUAGES) {
    test(`in ${english}: one line, Reset whole and pressed, a fade where more chips stand, and the widest chip whole in view under the keyboard`, async ({ page }) => {
      const bonus = longestBonus(code)
      // Nearly everything the form can set, and the bonus card whose name is the longest in the language.
      await page.goto('./?kind=bird,hummingbird&rulings=on&habitat=forest,-grassland,wetland&food=invertebrate,-seed,fruit,fish,rodent,nectar,none,wild'
        + '&power=brown,pink,white,teal&nest=bowl,cavity,ground,platform,wild&beak=left&eggs=0,2,5&points=3-5&wingspan=41-500,-flightless&cost=1,3'
        + `&bonus=${bonus.id}&expansion=base,european,oceania,asia&promo=asia,ca,europe,nz,uk&lang=${code}`)
      await expect(page.locator('html')).toHaveAttribute('lang', code)
      await expect(page.locator('app-search .found h1.count')).toBeVisible()
      await expect.poll(() => setChips(page).count(), 'chips in the row').toBeGreaterThanOrEqual(30)
      await expect(setChips(page)).toHaveCount(await setNumber(page))
      await page.evaluate(() => document.fonts.ready)
      // The chip of the bonus card says the card's name in the language.
      await expect(setChips(page).filter({ hasText: bonus.name }), `the chip of "${bonus.name}"`).toHaveCount(1)

      const { box, chips, before, after, most } = await railNow(page)
      const things = await rowThings(page)
      const reset = things.find(thing => thing.what === 'row-reset')
      expect(lines(chips), 'the lines the chips stand in').toBe(1)
      expect(lines(things), 'the row\'s three things stand in one line').toBe(1)
      expect((await stands(page)).row, 'the row is as tall as its tallest thing').toBe(Math.round(Math.max(...things.map(thing => thing.bottom - thing.top)) * 10) / 10)
      expect([before, after, most > 100], 'more chips stand after the rail\'s end, and it fades there').toEqual([false, true, true])
      expect(reset.right, 'Reset ends left of the rail, inside the window').toBeLessThanOrEqual(Math.min(page.viewportSize().width, box.left + 6))
      expect(await pressesMissed(page, 'app-search .found > button'), 'presses on the row\'s two buttons').toEqual({ tried: 6, missed: [] })
      expect(await page.evaluate(() => document.documentElement.scrollWidth), 'the page is no wider than its window').toBeLessThanOrEqual(page.viewportSize().width)

      // The widest chip is no wider than the rail shows between two faded ends, and is whole in view once the keyboard is on it.
      const widest = chips.map(chip => chip.right - chip.left).reduce((best, wide, index, all) => wide > all[best] ? index : best, 0)
      expect(chips[widest].right - chips[widest].left, 'the widest chip, in px').toBeLessThanOrEqual(box.right - box.left - 2 * FADE)
      await setChips(page).nth(widest).focus()
      await expect.poll(() => wholeInView(page, widest), `the widest chip, "${await setChips(page).nth(widest).getAttribute('aria-label')}"`).toBe(true)

      // Reset takes a press: the form's filters go, and the sets, which Reset keeps, stay as chips.
      const count = await setChips(page).count()
      const press = await page.locator('app-search .found .row-reset').boundingBox()
      await page.mouse.click(press.x + press.width / 2, press.y + press.height / 2)
      await expect.poll(() => setChips(page).count(), 'chips after Reset').toBeLessThan(count)
      await expect(setChips(page), 'the expansions and the packs that are on, which Reset keeps').toHaveCount(9)
    })
  }
})

test.describe('in a window narrower than the filters beside the list', () => {
  test.describe('at 900x800', () => {
    test.use({ viewport: { width: 900, height: 800 } })
    test.skip(({ isMobile }) => isMobile, 'a window on a desk, in the desktop project')

    test('the chips stand in the row, in one line, and the first card begins where it begins with none', async ({ page }) => {
      expect(page.viewportSize().width).toBeGreaterThanOrEqual(RAIL_IN_ROW)
      await open(page, NONE)
      const none = await stands(page)
      for (const filters of [ONE, EIGHT, TWELVE]) {
        await open(page, filters)
        const { chips, box } = await railNow(page)
        const things = await rowThings(page)
        expect(lines([...things, ...chips]), `${filters.chips} set: the row's three things and the chips stand in one line`).toBe(1)
        expect(chips[0].left, `${filters.chips} set: the first chip begins right of Reset`).toBeGreaterThan(things.find(thing => thing.what === 'row-reset').right)
        expect(box.right, `${filters.chips} set: the rail ends inside the window`).toBeLessThanOrEqual(900)
        expect(await stands(page), `${filters.chips} set: the row and the first card`).toEqual(none)
      }
      // With the open filters in the list's place the chips are in the page and not drawn.
      await openFilters(page)
      for (const chip of await setChips(page).all()) await expect(chip).toBeHidden()
      expect((await stands(page)).row, 'the row with the filters open').toBe(none.row)
    })
  })

  for (const [width, height] of [[390, 844], [360, 740], [320, 568]] as const) {
    test.describe(`on a phone ${width}px wide`, () => {
      test.use({ viewport: { width, height } })
      test.skip(({ isMobile }) => !isMobile, 'a phone, in the phone project')

      test('the chips take no room with no filter and one line under the row with one and with eight, and the first card begins at one place with either', async ({ page }) => {
        expect(width).toBeLessThan(RAIL_IN_ROW)
        await open(page, NONE)
        const none = await stands(page)
        await expect(chipsRail(page), 'with nothing set the rail draws no box').toBeHidden()
        const things = await rowThings(page)
        expect(lines(things), 'the row\'s three things stand in one line').toBe(1)
        expect(none.row, 'with nothing set the row is as tall as its tallest thing').toBe(Math.round(Math.max(...things.map(thing => thing.bottom - thing.top)) * 10) / 10)

        const seen: { card: number, row: number }[] = []
        for (const filters of [ONE, EIGHT]) {
          await open(page, filters)
          const now = await stands(page)
          const { chips, box, bar } = await railNow(page)
          const three = await rowThings(page)
          expect(lines(chips), `${filters.chips} set: the lines the chips stand in`).toBe(1)
          expect(lines(three), `${filters.chips} set: the row's three things stand in one line`).toBe(1)
          // The line of chips stands right under the row's three things, and begins where they begin.
          const under = Math.max(...three.map(thing => thing.bottom))
          expect(chips[0].top - under, `${filters.chips} set: how far under the row's things the chips begin, in px`).toBeGreaterThanOrEqual(0)
          expect(chips[0].top - under, `${filters.chips} set: and no further than the row keeps between two lines`).toBeLessThanOrEqual(8.5)
          expect(Math.abs(chips[0].left - three[0].left), `${filters.chips} set: the first chip begins where the row begins`).toBeLessThan(0.5)
          expect(bar, 'the rail\'s scroll bar').toBe('none')
          expect(box.right, 'the rail ends inside the window').toBeLessThanOrEqual(width)
          // The row's three things are whole in the window and take their presses.
          expect(Math.min(...three.map(thing => thing.left)), 'the row\'s things begin inside the window').toBeGreaterThanOrEqual(0)
          expect(Math.max(...three.map(thing => thing.right)), 'the row\'s things end inside the window').toBeLessThanOrEqual(width)
          expect(await pressesMissed(page, 'app-search .found > button'), 'presses on the row\'s two buttons').toEqual({ tried: 6, missed: [] })
          // What the chips take is what the cards go down by: one line of them and the room above it.
          expect(now.card - none.card, `${filters.chips} set: how far down the first card went, in px`).toBeCloseTo(now.row - none.row, 1)
          expect(now.row - none.row, `${filters.chips} set: what the line of chips takes, in px`).toBeCloseTo(chips[0].bottom - under, 1)
          expect(await page.evaluate(() => document.documentElement.scrollWidth), 'the page is no wider than its window').toBeLessThanOrEqual(width)
          seen.push({ card: now.card, row: now.row })
        }
        expect(seen[1], 'with eight chips the row and the first card are where they are with one').toEqual(seen[0])
      })

      test('every chip takes its own taps once in view, a tap takes its filter off, and with the open filters in the list\'s place no chip is drawn', async ({ page }) => {
        await open(page, EIGHT)
        // Each chip, brought into view as a finger brings it: nothing over its middle or just inside either end.
        expect(await pressesMissed(page, 'app-search .found app-filter-chips button.tag'), 'taps on the chips').toEqual({ tried: 3 * EIGHT.chips, missed: [] })
        const last = setChips(page).last()
        await last.evaluate(chip => chip.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' }))
        await expect.poll(() => wholeInView(page, EIGHT.chips - 1), 'the last chip is whole in view').toBe(true)
        const at = await last.boundingBox()
        await page.touchscreen.tap(at.x + at.width / 2, at.y + at.height / 2)
        await expect(setChips(page), 'the chips after a tap on the last').toHaveCount(EIGHT.chips - 1)
        // The open filters stand in the list's place: the chips are in the page and not drawn, and the row is one line.
        const { row } = await stands(page)
        await openFilters(page)
        await expect(setChips(page)).toHaveCount(EIGHT.chips - 1)
        for (const chip of await setChips(page).all()) await expect(chip, 'a chip, with the filters in the list\'s place').toBeHidden()
        expect((await stands(page)).row, 'the row without the line of chips, in px').toBeLessThan(row)
        await closeFilters(page)
        await expect(setChips(page).first(), 'a chip, with the list back').toBeVisible()
        expect((await stands(page)).row, 'the row with the line of chips again').toBe(row)
      })

      test('a finger that goes sideways over the chips moves the rail, and one that goes up moves the page', async ({ page, context }) => {
        await open(page, EIGHT)
        const { box, most } = await railNow(page)
        expect(most, 'the eight chips are wider than the rail, in px').toBeGreaterThan(100)
        const [x, y] = [box.right - 60, (box.top + box.bottom) / 2]
        const finger = await context.newCDPSession(page)
        const drag = async (dx: number, dy: number) => {
          await finger.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
          for (let step = 1; step <= 8; step++)
            await finger.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx * step / 8, y: y + dy * step / 8 }] })
          await finger.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
        }
        await drag(-160, 0)
        await expect.poll(async () => (await railNow(page)).at, 'the rail after a finger went left over it').toBeGreaterThan(50)
        expect(await page.evaluate(() => scrollY), 'the page, meanwhile').toBe(0)
        await expect.poll(() => railNow(page), 'more chips stand before the rail\'s beginning now, and it fades there').toMatchObject({ before: true })
        await drag(0, -160)
        await expect.poll(() => page.evaluate(() => scrollY), 'the page after a finger went up over the chips').toBeGreaterThan(50)
      })
    })
  }
})

// On paper nothing can be moved sideways and nothing fades: a sheet shows what it shows. So there
// the chips are no rail: they stand under the row's three things in as many lines as they take,
// each whole. The widths are those of sheets at 96px an inch: A5 upright, A4 upright and A4 on
// its side, which is wide enough for the filters beside the list.
for (const [width, height, sheet] of [[559, 794, 'A5 upright'], [794, 1123, 'A4 upright'], [1123, 794, 'A4 on its side']] as const) {
  test.describe(`on paper, ${sheet} (${width}px wide)`, () => {
    test.use({ viewport: { width, height } })
    test.skip(({ isMobile }) => isMobile, 'a sheet\'s width, in the desktop project')

    /** The chips as a sheet has them: boxes, what cuts or fades them, and whether a chip's words are cut short. */
    const onPaper = (page: Page) => chipsRail(page).evaluate(rail => {
      const round = ({ left, right, top, bottom }: DOMRect) => ({ left, right, top, bottom })
      const style = getComputedStyle(rail)
      const tags = Array.from(rail.querySelectorAll('button.tag'))
      return {
        box: round(rail.getBoundingClientRect()),
        chips: tags.map(chip => round(chip.getBoundingClientRect())),
        cuts: [style.overflowX, style.overflowY].join(' '), mask: style.maskImage,
        most: rail.scrollWidth - rail.clientWidth,
        short: tags.filter(chip => { const words = chip.querySelector('.tag-words'); return words.scrollWidth > words.clientWidth + 1 }).length,
      }
    })

    test('every chip is whole: the chips stand under the row in as many lines as they take, and none is cut off or fades', async ({ page }) => {
      await open(page, TWELVE)
      // On the screen they are one line, wider than the rail, which a visitor has moved to its end.
      const screen = await railNow(page)
      expect(lines(screen.chips), 'on the screen: the lines the chips stand in').toBe(1)
      expect(screen.most, 'on the screen: how much wider than the rail the chips are, in px').toBeGreaterThan(100)
      await chipsRail(page).evaluate(rail => { rail.scrollLeft = rail.scrollWidth })
      await expect.poll(() => railNow(page), 'on the screen: the rail at its end').toMatchObject({ before: true, after: false })

      await page.emulateMedia({ media: 'print' })
      const paper = await onPaper(page)
      expect(paper.chips, 'a chip for each filter').toHaveLength(TWELVE.chips)
      expect({ cuts: paper.cuts, mask: paper.mask, most: paper.most }, 'what cuts the chips off or fades them, and how far they reach past their box')
        .toEqual({ cuts: 'visible visible', mask: 'none', most: 0 })
      expect(paper.short, 'chips whose words are cut short').toBe(0)
      expect(Math.min(...paper.chips.map(chip => chip.left)), 'the chips begin inside the sheet').toBeGreaterThanOrEqual(0)
      expect(Math.max(...paper.chips.map(chip => chip.right)), 'the chips end inside the sheet').toBeLessThanOrEqual(width)
      expect(lines(paper.chips), 'the lines the chips stand in').toBeGreaterThan(1)
      const over = paper.chips.flatMap((a, i) => paper.chips.slice(i + 1).filter(b =>
        a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5))
      expect(over, 'chips that lie over another chip').toEqual([])
      // Under the row's three things, which are one line and whole on the sheet, and above the first card.
      const things = await rowThings(page)
      expect(lines(things), 'the row\'s three things stand in one line').toBe(1)
      expect(Math.max(...things.map(thing => thing.right)), 'the row\'s things end inside the sheet').toBeLessThanOrEqual(width)
      expect(Math.min(...paper.chips.map(chip => chip.top)), 'the chips begin under the row\'s things')
        .toBeGreaterThanOrEqual(Math.max(...things.map(thing => thing.bottom)))
      expect(Math.abs(paper.chips[0].left - things[0].left), 'the first chip begins where the row begins').toBeLessThan(0.5)
      const card = await tiles(page).first().boundingBox()
      expect(card.y, 'the first card begins under the last line of chips').toBeGreaterThanOrEqual(Math.max(...paper.chips.map(chip => chip.bottom)))

      // Back on the screen the chips are the rail they were.
      await page.emulateMedia({ media: 'screen' })
      await expect.poll(async () => lines((await railNow(page)).chips), 'back on the screen: the lines the chips stand in').toBe(1)
      expect((await railNow(page)).most, 'back on the screen: the chips are wider than the rail').toBe(screen.most)
    })

    test('with nothing set the chips take no room, and the row is as tall as on the screen', async ({ page }) => {
      await open(page, NONE)
      const screen = await stands(page)
      await page.emulateMedia({ media: 'print' })
      await expect(chipsRail(page), 'with nothing set the chips draw no box').toBeHidden()
      expect(lines(await rowThings(page)), 'the row\'s three things stand in one line').toBe(1)
      expect((await stands(page)).row, 'the row\'s height, in px').toBe(screen.row)
    })
  })
}

// A sheet narrower than A5: 483px is A5 less a printer's usual margins, and 420px a narrower sheet
// still. The longest chip there is, that of the bonus card with the longest name, is wider than
// such a sheet's row in some languages. On paper its words wrap inside it, as they did before
// there was a rail, and none ends in an ellipsis: a sheet has no way to show the rest.
for (const width of [483, 420]) {
  test.describe(`on paper narrower than A5 (${width}px wide)`, () => {
    test.use({ viewport: { width, height: 794 } })
    test.skip(({ isMobile }) => isMobile, 'a sheet\'s width, in the desktop project')

    for (const code of ['en', 'uk']) {
      test(`the longest chip there is stands with its words whole, in ${LANGUAGES.find(language => language.code === code).english}`, async ({ page }) => {
        const bonus = longestBonus(code)
        await page.goto(`./?bonus=${bonus.id}&promo=asia,ca&lang=${code}`)
        await expect(page.locator('html')).toHaveAttribute('lang', code)
        await expect(page.locator('app-search .found h1.count')).toBeVisible()
        const chip = setChips(page).filter({ hasText: bonus.name })
        await expect(chip, `the chip of "${bonus.name}"`).toHaveCount(1)
        await page.evaluate(() => document.fonts.ready)

        await page.emulateMedia({ media: 'print' })
        const paper = await chipsRail(page).evaluate((rail, name) => {
          const round = ({ left, right, top, bottom }: DOMRect) => ({ left, right, top, bottom })
          const tags = Array.from(rail.querySelectorAll('button.tag'))
          const longest = tags.find(tag => tag.textContent.includes(name))
          const words = longest.querySelector('.tag-words')
          const said = document.createRange()
          said.selectNodeContents(words)
          return {
            chips: tags.map(tag => round(tag.getBoundingClientRect())),
            longest: round(longest.getBoundingClientRect()),
            // What the words take, against the room their box shows of them: more is cut off.
            cut: words.scrollWidth - words.clientWidth,
            ends: getComputedStyle(words).overflowX,
            // Each line of the words, as the browser set them.
            lines: Array.from(said.getClientRects(), round),
            text: words.textContent.trim(),
          }
        }, bonus.name)
        expect(paper.text, 'the chip\'s words, which hold the card\'s name whole').toContain(bonus.name)
        expect(paper.cut, 'how much of the words their box cuts off, in px').toBeLessThanOrEqual(1)
        expect(paper.ends, 'what the words\' box does with words that are wider').toBe('visible')
        for (const line of paper.lines) {
          expect(line.left, 'a line of the words begins inside the chip').toBeGreaterThanOrEqual(paper.longest.left)
          expect(line.right, 'a line of the words ends inside the chip').toBeLessThanOrEqual(paper.longest.right)
          expect(line.top, 'a line of the words begins under the chip\'s top').toBeGreaterThanOrEqual(paper.longest.top)
          expect(line.bottom, 'a line of the words ends above the chip\'s foot').toBeLessThanOrEqual(paper.longest.bottom)
        }
        // Every chip is inside the sheet, and none lies over another.
        expect(Math.min(...paper.chips.map(box => box.left)), 'the chips begin inside the sheet').toBeGreaterThanOrEqual(0)
        expect(Math.max(...paper.chips.map(box => box.right)), 'the chips end inside the sheet').toBeLessThanOrEqual(width)
        const over = paper.chips.flatMap((a, i) => paper.chips.slice(i + 1).filter(b =>
          a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5))
        expect(over, 'chips that lie over another chip').toEqual([])
        expect(await page.evaluate(() => document.documentElement.scrollWidth), 'the sheet is no wider than its window').toBeLessThanOrEqual(width)
      })
    }
  })
}
