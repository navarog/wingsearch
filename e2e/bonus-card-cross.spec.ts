import { Locator, Page } from '@playwright/test'
import { PNG } from 'pngjs'
import { RULES_PAGE } from '../src/app/store/rules-page'
import { test, expect, expectPath, tabToBack, tiles } from './fixtures'
import { contrast, hex } from './contrast'
import { QUESTION } from './count-lines'

// What leaves a bonus card: "Back", in the bar of its page. A bonus card's dialog had no surface of
// its own, and the cross that closed it stood on whatever lay behind the dialog: the dimmed list, a
// card's coloured band, the site's background. A bonus card opens as a page now, with the bar every
// card's page has, and the cross is gone with the dialog: the bar's "Back" is the way out. The bar
// is opaque, so "Back" stands on the bar whatever the list behind it shows. These tests read what
// the browser painted, and hold "Back" to the lines the cross was held to: its word to 4.5 to 1 on
// the fill it stands on, and its edge to 3 to 1 on everything that lies round it, with the list
// behind it at several places. They hold its size, its name, what the keyboard shows on it, the
// same lines under the pointer and under a press, that a press at its middle leaves the card on a
// first visit, and that it is whole above the page that scrolls under the bar. The last test
// measures the other ways out of a dialog that are drawn in the same manner.
//
// Where "Back" leads, and what a held key does on it, is way-back.spec.ts's.

const ANATOMIST = 1000
/** What a control's edge is held to on its ground, and what the keyboard shows on it. */
const LINE = 3
/** What a word is held to on its ground. */
const WORD = 4.5
const WHITE = [255, 255, 255]

const dialog = (page: Page) => page.getByRole('dialog')
const bar = (page: Page) => dialog(page).locator('app-card-page-bar')
const back = (page: Page) => bar(page).getByRole('button', { name: 'Back', exact: true })

/** Nothing is still fading or sliding: a button half-way through the dialog's fade measures fainter than it is. */
async function settled(page: Page) {
  await page.evaluate(() => document.fonts.ready)
  await expect.poll(() => page.evaluate(() => document.getAnimations().filter(a => a.playState === 'running').length)).toBe(0)
}

/** The bonus card over the list as the list stands, the way Forward opens it: a load would put the list at its top. */
async function openOverTheList(page: Page) {
  await page.evaluate(id => {
    history.pushState(null, '', new URL(`card/${id}`, document.baseURI).pathname)
    dispatchEvent(new PopStateEvent('popstate', { state: null }))
  }, ANATOMIST)
  await expect(dialog(page)).toHaveAccessibleName('Anatomist')
  await expect(back(page)).toBeVisible()
  await settled(page)
}

async function backToTheList(page: Page) {
  await page.goBack()
  await expect(dialog(page)).toHaveCount(0)
}

interface Look {
  /** The word, as its letters were painted where they are strongest, and the fill it stands on. */
  word: number[], fill: number[]
  /** The edge: the middle of the button's border, as it was painted. */
  edge: number[]
  /** Where the keyboard shows, from two to five CSS pixels outside the button: the bar, until the keyboard is on the button. */
  ring: number[]
  /** Every pixel of the three CSS pixels round the button, with the button taken away: what its edge stands on. */
  around: number[][]
  /** Every pixel of the middle of the border and of the ring just inside the border, as they were painted. */
  whole: { edge: number[][], inside: number[][] }
}

/** The colour of the nth pixel of a picture. */
const pixel = (shot: PNG, n: number): number[] => [shot.data[n * 4], shot.data[n * 4 + 1], shot.data[n * 4 + 2]]
const differs = (a: number[], b: number[]) => a.some((value, n) => Math.abs(value - b[n]) > 3)

/**
 * What the browser painted of "Back" and of what lies round it, read from the device's pixels: as
 * it stands, without its word, and with the button taken away.
 */
async function look(page: Page, control: Locator = back(page)): Promise<Look> {
  const box = await control.boundingBox()
  const view = page.viewportSize()
  const pad = 7
  const x = Math.max(0, Math.floor(box.x) - pad), y = Math.max(0, Math.floor(box.y) - pad)
  const clip = {
    x, y,
    width: Math.min(view.width, Math.ceil(box.x + box.width) + pad) - x,
    height: Math.min(view.height, Math.ceil(box.y + box.height) + pad) - y,
  }
  const shot = async () => PNG.sync.read(await page.screenshot({ clip }))
  const drawn = await shot()
  // By its element and not by its role: a button that is not shown is no button to ask for.
  const button = await control.elementHandle()
  const corner = await button.evaluate(el => parseFloat(getComputedStyle(el).borderTopLeftRadius))
  expect(corner, 'the button is a pill: its ends are half circles').toBeGreaterThanOrEqual(box.height / 2)
  await button.evaluate((el: HTMLElement) => { el.style.color = 'transparent' })
  const blank = await shot()
  await button.evaluate((el: HTMLElement) => {
    el.style.color = ''
    el.style.visibility = 'hidden'
  })
  const behind = await shot()
  await button.evaluate((el: HTMLElement) => { el.style.visibility = '' })

  const perPixel = drawn.width / clip.width
  // How far a point lies outside the button's outline, and inside it less than nothing: a pill is
  // everything within half its height of the line through its middle. A browser paints a box from
  // a whole pixel to a whole pixel, so a button 82.5px wide is painted 83px wide.
  const [left, top, right, bottom] = [box.x, box.y, box.x + box.width, box.y + box.height].map(Math.round)
  const radius = (bottom - top) / 2
  const [from, to, level] = [left + radius, right - radius, top + radius]
  const outside = (px: number, py: number) => Math.hypot(px - Math.min(Math.max(px, from), to), py - level) - radius
  const at = (shot: PNG, i: number, j: number) => pixel(shot, j * shot.width + i)
  const parts = { edge: [], inside: [], fill: [], letters: [], ring: [], around: [] } as Record<string, number[][]>
  for (let j = 0; j < drawn.height; j++) for (let i = 0; i < drawn.width; i++) {
    const d = outside(clip.x + (i + 0.5) / perPixel, clip.y + (j + 0.5) / perPixel)
    // The border is two pixels wide: its middle.
    if (d > -1.5 && d < -0.5) parts.edge.push(at(drawn, i, j))
    if (d > -4 && d < -3) parts.inside.push(at(blank, i, j))
    if (d < -5) {
      parts.fill.push(at(blank, i, j))
      if (differs(at(drawn, i, j), at(blank, i, j))) parts.letters.push(at(drawn, i, j))
    }
    // The keyboard's ring is three pixels wide and begins two pixels off the button: its middle.
    if (d > 2.5 && d < 4.5) parts.ring.push(at(drawn, i, j))
    if (d > 0.5 && d <= 3.5) parts.around.push(at(behind, i, j))
  }
  const byLight = (a: number[], b: number[]) => contrast(a, WHITE) - contrast(b, WHITE)
  const middle = (pixels: number[][]) => pixels.slice().sort(byLight)[Math.floor(pixels.length / 2)]
  const fill = middle(parts.fill)
  expect(parts.letters.length, 'pixels of the word').toBeGreaterThan(30)
  // A letter's rim is a blend of the letter and the fill. The word is what its letters are where
  // they are whole: of the pixels the word changed, the faintest of the tenth that stand out most
  // from the fill.
  const word = parts.letters.slice().sort((a, b) => contrast(b, fill) - contrast(a, fill))[Math.floor(parts.letters.length / 10)]
  return {
    word, fill, edge: middle(parts.edge), ring: middle(parts.ring),
    around: parts.around, whole: { edge: parts.edge, inside: parts.inside },
  }
}

/** The colours round the button that its edge does not stand out from by 3 to 1. */
const lost = (seen: Look) => [...new Set(seen.around.filter(pixel => contrast(seen.edge, pixel) < LINE).map(hex))]

/** The bar's own colour, as its stylesheet has it. */
const band = (page: Page) => bar(page).evaluate(el => getComputedStyle(el).backgroundColor.match(/\d+/g).slice(0, 3).map(Number))

/** What "Back" is held to wherever it is looked at: its word on its fill, and its edge on what lies round it. */
function expectStandsOut(seen: Look, where: string) {
  expect(contrast(seen.word, seen.fill), `the word (${hex(seen.word)}) on its fill (${hex(seen.fill)}), ${where}`)
    .toBeGreaterThanOrEqual(WORD)
  expect(seen.around.length, `pixels round the button, ${where}`).toBeGreaterThan(200)
  expect(lost(seen), `colours round the button that its edge (${hex(seen.edge)}) is under ${LINE} to 1 on, ${where}`).toEqual([])
}

/** Puts the list where something of it lies behind the middle of "Back", and says what. */
async function listAt(page: Page, place: string, middle: { x: number, y: number }): Promise<string> {
  return page.evaluate(({ place, middle }) => {
    const inColumn = (el: Element) => {
      const box = el.getBoundingClientRect()
      return box.width > 0 && box.left <= middle.x - 6 && box.right >= middle.x + 6
    }
    const bring = (y: number) => window.scrollTo(0, window.scrollY + y - middle.y)
    window.scrollTo(0, 0)
    if (place === 'band') {
      const band = Array.from(document.querySelectorAll('.card-grid app-bird-card .power-row'))
        .find(row => inColumn(row) && /brown|pink|teal|yellow|white/.test(row.className))
      if (!band) return ''
      const box = band.getBoundingClientRect()
      bring(box.top + box.height / 2)
      const now = band.getBoundingClientRect()
      return now.top < middle.y && now.bottom > middle.y ? band.className.replace('power-row', '').trim() : ''
    }
    if (place === 'gap') {
      const tile = Array.from(document.querySelectorAll('.card-grid .card-tile')).find(inColumn)
      if (!tile) return ''
      // The rows are 16px apart: the middle of that.
      bring(tile.getBoundingClientRect().bottom + 8)
      return Math.abs(tile.getBoundingClientRect().bottom + 8 - middle.y) < 1 ? 'under a card of the first row' : ''
    }
    return window.scrollY === 0 ? 'the top' : ''
  }, { place, middle })
}

test('the word of "Back" is 4.5 to 1 on its fill and its edge 3 to 1 on the bar round it, whatever of the list lies behind', async ({
  page, baseURL,
}) => {
  await page.context().addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)

  // Where "Back" stands: opened once to read it, and closed again.
  await openOverTheList(page)
  const box = await back(page).boundingBox()
  const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  const bars = hex(await band(page))
  await backToTheList(page)

  const places = [['top', 'the list at its top'], ['band', 'a card\'s coloured band'], ['gap', 'the background between two rows of cards']]
  for (const [place, what] of places) {
    const found = await listAt(page, place, middle)
    expect(found, `${what}, behind the middle of "Back"`).not.toBe('')
    await openOverTheList(page)
    const seen = await look(page)
    const where = `over ${what} (${found})`

    expectStandsOut(seen, where)
    // The bar is opaque: what lies round the button is the bar's one colour, and nothing of the list shows through it.
    expect([...new Set(seen.around.map(hex))], `the colours round the button, ${where}`).toEqual([bars])
    await backToTheList(page)
  }
})

test('the keyboard shows on "Back": a ring round it, 3 to 1 on the bar, with the word and the edge as they were', async ({
  page, baseURL,
}) => {
  await page.context().addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
  await page.goto(`card/${ANATOMIST}`)
  await expect(back(page)).toBeVisible()
  await settled(page)
  const before = await look(page)
  const bars = await band(page)
  expect(contrast(before.ring, bars), `round the button (${hex(before.ring)}) is the bar (${hex(bars)})`).toBeLessThan(1.1)

  // The dialog has the keyboard when it opens, and Tab goes from it to "Back".
  await expect(page.locator('mat-dialog-container')).toBeFocused()
  await tabToBack(page)
  await settled(page)
  const after = await look(page)
  expect(contrast(after.ring, bars), `the ring (${hex(after.ring)}) on the bar (${hex(bars)}), with the keyboard on "Back"`)
    .toBeGreaterThanOrEqual(LINE)
  expectStandsOut(after, 'with the keyboard on it')
  // The keyboard changes nothing of the button itself.
  expect([after.word, after.fill, after.edge].map(hex), 'the word, the fill and the edge')
    .toEqual([before.word, before.fill, before.edge].map(hex))
})

// A mouse rests on a button, and presses it. Nothing is laid over "Back" for either, so it is what
// it is left alone: the look is made in both states all the same, so that a layer that comes to be
// laid over it is held to the same lines. A finger does not rest on a button, so this is the mouse's.
test('under the pointer and under a press the word and the edge of "Back" stand out as they do left alone', async ({
  page, baseURL, isMobile,
}) => {
  test.skip(isMobile, 'a mouse rests on a button, and a finger does not')
  await page.context().addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
  await page.goto(`card/${ANATOMIST}`)
  await expect(back(page)).toBeVisible()
  await settled(page)
  expectStandsOut(await look(page), 'left alone')
  const box = await back(page).boundingBox()

  for (const [state, is] of [['under the pointer', ':hover'], ['under a press', ':active']]) {
    if (is === ':active') await page.mouse.down()
    else await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await expect.poll(() => back(page).evaluate((el, is) => el.matches(is), is), `"Back" is ${state}`).toBe(true)
    // What a press spreads over a button begins with the next frame.
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
    await settled(page)
    expectStandsOut(await look(page), state)
  }

  // The press that was looked at is a press: let go, it leaves the card.
  await page.mouse.up()
  await expect(dialog(page)).toHaveCount(0)
})

// On a phone the bar is as wide as the window, and the page scrolls under it, as it does for whoever
// reads the card's note. "Back" is above the page: it is whole inside the window, its edge and its
// fill are whole in the pixels, and every point of it takes the press.
for (const [width, height] of [[320, 568], [360, 640], [390, 844]]) {
  test(`"Back" is whole in the window, above the page that scrolls under the bar, ${width}px wide`, async ({ page, baseURL, isMobile }) => {
    test.skip(!isMobile, 'a phone\'s widths, on the phone')
    await page.context().addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
    await page.setViewportSize({ width, height })
    await page.goto(`card/${ANATOMIST}`)
    await expect(dialog(page)).toHaveAccessibleName('Anatomist')
    await expect(back(page)).toBeVisible()
    await settled(page)

    for (const [scrolled, state] of [[0, 'as the card opens'], [300, 'with the page scrolled under the bar']] as const) {
      const points = await back(page).evaluate(async (el, scrolled) => {
        el.ownerDocument.querySelector('app-bonus-card-detail .card-page').scrollTop = scrolled
        await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
        const button = el.getBoundingClientRect()
        const container = el.ownerDocument.querySelector('app-bonus-card-detail .sheet .card-box').getBoundingClientRect()
        const radius = button.height / 2
        const [from, to, level] = [button.left + radius, button.right - radius, button.top + radius]
        let all = 0, overThePage = 0, lost = 0
        for (let y = Math.floor(button.top); y <= button.bottom; y++) for (let x = Math.floor(button.left); x <= button.right; x++) {
          if (Math.hypot(x + 0.5 - Math.min(Math.max(x + 0.5, from), to), y + 0.5 - level) > radius - 1) continue
          all++
          if (x + 0.5 > container.left && x + 0.5 < container.right && y + 0.5 > container.top && y + 0.5 < container.bottom) overThePage++
          const hit = el.ownerDocument.elementFromPoint(x + 0.5, y + 0.5)
          if (!(hit && el.contains(hit))) lost++
        }
        return { all, overThePage, lost, left: button.left, right: button.right, top: button.top, bottom: button.bottom }
      }, scrolled)
      expect(points.all, `points of "Back", ${state}`).toBeGreaterThan(1000)
      // Scrolled, the page's container is under the button at each of these widths: without that the look would hold nothing.
      if (scrolled) expect(points.overThePage, `points of "Back" that lie over the page's container, ${state}`).toBeGreaterThan(100)
      // Soft, so that a button under the page is told both ways: what a press loses, and what the pixels show.
      const over = `${points.overThePage} of ${points.all} lie over the page`
      expect.soft(points.lost, `points of "Back" that would not take a press, ${state} (${over})`).toBe(0)
      expect(points.left, `"Back" begins inside the window, ${state}`).toBeGreaterThanOrEqual(0)
      expect(points.right, `"Back" ends inside the window, ${state}`).toBeLessThanOrEqual(width)
      expect(points.top, `"Back" begins inside the window, ${state}`).toBeGreaterThanOrEqual(0)
      expect(points.bottom - points.top, `the height of "Back", ${state}`).toBeGreaterThanOrEqual(44)

      const seen = await look(page)
      expect(seen.whole.edge.length, `pixels of the middle of the edge, ${state}`).toBeGreaterThan(500)
      expect([...new Set(seen.whole.edge.filter(pixel => differs(pixel, seen.edge)).map(hex))],
        `colours in the middle of the edge that are not the edge's (${hex(seen.edge)}), ${state}`).toEqual([])
      expect([...new Set(seen.whole.inside.filter(pixel => differs(pixel, seen.fill)).map(hex))],
        `colours just inside the edge that are not the fill (${hex(seen.fill)}), ${state}`).toEqual([])
      expectStandsOut(seen, state)
    }
  })
}

// A control that was changed is tried where a first visit has it: with the cookie question
// unanswered, on a desktop, in a window between the layouts, and on a phone.
for (const [width, height] of [[1280, 800], [1000, 800], [390, 844]]) {
  test(`a press at the middle of "Back" leaves the card on a first visit, ${width}px wide`, async ({ page, context, isMobile }) => {
    test.skip(isMobile !== width <= 760, 'a phone\'s width on the phone, the others on the desktop')
    await page.setViewportSize({ width, height })
    await page.goto(`card/${ANATOMIST}`)
    await expect(dialog(page)).toHaveAccessibleName('Anatomist')
    await settled(page)
    // The question is in the list, which nothing behind an open dialog is named for a screen reader.
    await expect(page.getByRole('region', { name: QUESTION, includeHidden: true }), 'the cookie question, behind the card').toBeAttached()

    // One button, named for a screen reader by its own word, and a finger's size. A bonus card's page has no pair.
    await expect(back(page)).toHaveCount(1)
    await expect(back(page)).toHaveAccessibleName('Back')
    await expect(back(page)).toHaveText('Back')
    await expect(bar(page).getByRole('button')).toHaveCount(1)
    await expect(dialog(page).getByRole('button', { name: 'Close', exact: true })).toHaveCount(0)
    const box = await back(page).boundingBox()
    expect(Math.min(box.width, box.height), 'the shorter side of "Back"').toBeGreaterThanOrEqual(44)
    expect(box.x, '"Back" begins inside the window').toBeGreaterThanOrEqual(0)
    expect(box.x + box.width, '"Back" ends inside the window').toBeLessThanOrEqual(width)
    expect(box.y, '"Back" begins inside the window').toBeGreaterThanOrEqual(0)
    // What it takes of presses is no less: its middle, and every corner of a square of 44px about it, which a pill 44px high holds.
    expect(await back(page).evaluate(el => {
      const { left, top, width, height } = el.getBoundingClientRect()
      return [[0, 0], [-21.5, -21.5], [21.5, -21.5], [-21.5, 21.5], [21.5, 21.5]].filter(([x, y]) => {
        const hit = document.elementFromPoint(left + width / 2 + x, top + height / 2 + y)
        return !(hit && el.contains(hit))
      })
    }), 'places of "Back" that would not take a press').toEqual([])

    const middle = [box.x + box.width / 2, box.y + box.height / 2] as const
    if (isMobile) await page.touchscreen.tap(...middle)
    else await page.mouse.click(...middle)
    await expect(dialog(page)).toHaveCount(0)
    await expectPath(page, '')
    // The press answered nothing.
    await expect(page.getByRole('region', { name: QUESTION })).toBeVisible()
    expect((await context.cookies()).filter(cookie => cookie.name === 'consent'), 'an answer to the cookie question').toEqual([])
  })
}

// The site's other dialogs. The language's, a picture pack's, the list of plate credits and the two
// sheets of the daily puzzle close with the word "Close", and the note beside a ruling has no way
// out of its own. A bird's page is left by the same "Back", in a bar that also holds the pair, and
// it is held to the same lines there. The rules question page draws a cross, a symbol in grey on
// the page's own paper: it does not stand on what is behind its dialog, and is held to 3 to 1 on
// its ground while the site has that page (src/app/store/rules-page.ts).
test('the other ways out of a dialog each stand on a ground of their own: "Back" of a bird\'s page, and the rules question page\'s cross',
  async ({ page, baseURL }) => {
    await page.context().addCookies([{ name: 'consent', value: 'denied', url: baseURL }])

    await page.goto('card/182')
    await expect(back(page)).toBeVisible()
    await expect(back(page)).toHaveAccessibleName('Back')
    await expect(bar(page).locator('.pair')).toHaveCount(1)
    await settled(page)
    const ofABird = await look(page)
    expectStandsOut(ofABird, 'card/182')
    expect([...new Set(ofABird.around.map(hex))], 'card/182: the colours round the button are the bar\'s').toEqual([hex(await band(page))])

    if (!RULES_PAGE) return
    await page.goto('rulings')
    const close = page.locator('.ruling-finder-panel .finder-close')
    await expect(close).toBeVisible()
    await expect(close).toHaveAttribute('aria-label', 'Close')
    await settled(page)
    const ink = await close.locator('mat-icon').evaluate(el => {
      const strength = (node: Element): number => node ? Number(getComputedStyle(node).opacity) * strength(node.parentElement) : 1
      return { colour: getComputedStyle(el).color, strength: strength(el) }
    })
    expect(ink.strength, 'rulings: the cross at full strength').toBe(1)
    const colour = ink.colour.match(/\d+/g).slice(0, 3).map(Number)

    const box = await close.boundingBox()
    await close.evaluate(el => { el.style.visibility = 'hidden' })
    const ground = PNG.sync.read(await page.screenshot({ clip: box }))
    await close.evaluate(el => { el.style.visibility = '' })
    const under = Array.from({ length: ground.width * ground.height }, (_, n) => pixel(ground, n))
    const faint = [...new Set(under.filter(pixel => contrast(colour, pixel) < LINE).map(hex))]
    expect(faint, `rulings: colours under the cross (${hex(colour)}) that it is under ${LINE} to 1 on`).toEqual([])
  })
