import { Page } from '@playwright/test'
import { PNG } from 'pngjs'
import { RULES_PAGE } from '../src/app/store/rules-page'
import { test, expect, expectPath, tiles, closeFilters } from './fixtures'
import { contrast, hex } from './contrast'
import { QUESTION } from './count-lines'

// The cross that closes a bonus card. Its dialog has no surface of its own, so the cross stands on
// whatever lies behind the dialog: the dimmed list, a card's coloured band, the site's background.
// It was white at half strength, 1.5 to 1 over the dimmed search panel on a phone, where a symbol
// needs 3 to 1. It is white on a dark disc now, and the disc has a white rim: these tests read what
// the browser painted, and hold the cross to 3 to 1 on its disc and the disc, by its face or by its
// rim, to 3 to 1 on everything that lies round it, with the list behind it at several places. They
// hold its size, its name, what the keyboard shows on it, the same line under the pointer and under
// a press, that a press at its middle leaves the card on a first visit, and that the disc is whole
// where it reaches into the card's corner. The last test measures the other crosses that close a dialog.
//
// Where the cross leads, and what a held key does on it, is way-back.spec.ts's.

const ANATOMIST = 1000
const LINE = 3
const WHITE = [255, 255, 255]

const dialog = (page: Page) => page.getByRole('dialog')
const cross = (page: Page) => dialog(page).getByRole('button', { name: 'Close', exact: true })

/** Nothing is still fading or sliding: a disc half-way through the dialog's fade measures fainter than it is. */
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
  await expect(cross(page)).toBeVisible()
  await settled(page)
}

async function backToTheList(page: Page) {
  await page.goBack()
  await expect(dialog(page)).toHaveCount(0)
}

interface Look {
  /** The middle of the cross, the disc's face between the cross and the rim, and the rim, as they were painted. */
  cross: number[], face: number[], rim: number[]
  /** The ring just inside the rim, which is the disc's face until the keyboard is on the cross. */
  inside: number[]
  /** Every pixel of the three CSS pixels round the disc, with the disc taken away: what its edge stands on. */
  around: number[][]
  /** Every pixel of the rim's ring and of the ring just inside it, as they were painted. */
  whole: { rim: number[][], inside: number[][] }
}

/** The colour of the nth pixel of a picture. */
const pixel = (shot: PNG, n: number): number[] => [shot.data[n * 4], shot.data[n * 4 + 1], shot.data[n * 4 + 2]]

/** What the browser painted of the cross and of what lies round it, read from the device's pixels. */
async function look(page: Page): Promise<Look> {
  const box = await cross(page).boundingBox()
  const view = page.viewportSize()
  const pad = 6
  const x = Math.max(0, Math.floor(box.x) - pad), y = Math.max(0, Math.floor(box.y) - pad)
  const clip = { x, y, width: Math.min(view.width, Math.ceil(box.x + box.width) + pad) - x, height: Math.min(view.height, Math.ceil(box.y + box.height) + pad) - y }
  const drawn = PNG.sync.read(await page.screenshot({ clip }))
  // By its element and not by its role: a button that is not shown is no button to ask for.
  const button = await cross(page).elementHandle()
  await button.evaluate(el => { el.style.visibility = 'hidden' })
  const behind = PNG.sync.read(await page.screenshot({ clip }))
  await button.evaluate(el => { el.style.visibility = '' })

  const perPixel = drawn.width / clip.width
  const [mx, my, radius] = [box.x + box.width / 2, box.y + box.height / 2, box.width / 2]
  const at = (shot: PNG, i: number, j: number) => pixel(shot, j * shot.width + i)
  const parts = { cross: [], face: [], rim: [], inside: [], around: [] } as Record<string, number[][]>
  for (let j = 0; j < drawn.height; j++) for (let i = 0; i < drawn.width; i++) {
    const [dx, dy] = [clip.x + (i + 0.5) / perPixel - mx, clip.y + (j + 0.5) / perPixel - my]
    const d = Math.hypot(dx, dy)
    // The cross's arms run corner to corner, so the lines across and down through the middle are the face.
    const onAxis = Math.abs(dx) < 1.5 || Math.abs(dy) < 1.5
    if (d < 1.5) parts.cross.push(at(drawn, i, j))
    if (onAxis && d > 10 && d < radius - 7) parts.face.push(at(drawn, i, j))
    if (d > radius - 1.5 && d < radius - 0.5) parts.rim.push(at(drawn, i, j))
    if (d > radius - 4 && d < radius - 3) parts.inside.push(at(drawn, i, j))
    if (d > radius + 0.5 && d <= radius + 3.5) parts.around.push(at(behind, i, j))
  }
  const middle = (pixels: number[][]) => pixels.slice().sort((a, b) => contrast(a, WHITE) - contrast(b, WHITE))[Math.floor(pixels.length / 2)]
  return {
    cross: middle(parts.cross), face: middle(parts.face), rim: middle(parts.rim), inside: middle(parts.inside),
    around: parts.around, whole: { rim: parts.rim, inside: parts.inside },
  }
}

/** The colours round the disc that neither its face nor its rim stands out from by 3 to 1. */
const lost = (seen: Look) => [...new Set(seen.around
  .filter(pixel => Math.max(contrast(seen.face, pixel), contrast(seen.rim, pixel)) < LINE).map(hex))]

/** The same for a ground of any brightness: the least that the better of face and rim reaches, over every grey. */
const leastOnAnyGround = (face: number[], rim: number[]) => Math.min(...Array.from({ length: 256 }, (_, grey) =>
  Math.max(contrast(face, [grey, grey, grey]), contrast(rim, [grey, grey, grey]))))

/** Puts the list where something of it lies behind the cross's middle, and says what. */
async function listAt(page: Page, place: string, middle: { x: number, y: number }): Promise<string> {
  return page.evaluate(({ place, middle }) => {
    const inColumn = (el: Element) => { const box = el.getBoundingClientRect(); return box.width > 0 && box.left <= middle.x - 6 && box.right >= middle.x + 6 }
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

test('the cross is white on a dark disc with a white rim, 3 to 1 on it, and the disc 3 to 1 on what lies round it', async ({ page, baseURL }) => {
  await page.context().addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
  // With the filters hidden, so that the list has the window's width: beside the filters a desk's
  // cards are narrower, and the cross's column can fall between two of them, where no band is.
  await closeFilters(page)

  // Where the cross stands: opened once to read it, and closed again.
  await openOverTheList(page)
  const box = await cross(page).boundingBox()
  const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  await backToTheList(page)

  for (const [place, what] of [['top', 'the list at its top'], ['band', 'a card\'s coloured band'], ['gap', 'the background between two rows of cards']]) {
    const found = await listAt(page, place, middle)
    expect(found, `${what}, behind the middle of the cross`).not.toBe('')
    await openOverTheList(page)
    const seen = await look(page)
    const where = `over ${what} (${found})`

    expect(contrast(seen.cross, seen.face), `the cross (${hex(seen.cross)}) on its disc (${hex(seen.face)}), ${where}`).toBeGreaterThanOrEqual(LINE)
    expect(seen.around.length, `pixels round the disc, ${where}`).toBeGreaterThan(200)
    expect(lost(seen), `colours round the disc that neither its face (${hex(seen.face)}) nor its rim (${hex(seen.rim)}) is ${LINE} to 1 on, ${where}`).toEqual([])
    // Whatever else comes to lie there: no ground is so bright or so dark that both are lost on it.
    expect(leastOnAnyGround(seen.face, seen.rim), `the better of face and rim on the ground that suits them least, ${where}`).toBeGreaterThanOrEqual(LINE)
    await backToTheList(page)
  }
})

test('the keyboard shows on the cross: a thicker rim, with the cross and the disc still 3 to 1', async ({ page, baseURL }) => {
  await page.context().addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
  await page.goto(`card/${ANATOMIST}`)
  await expect(cross(page)).toBeVisible()
  await settled(page)
  const before = await look(page)
  expect(contrast(before.inside, before.face), `inside the rim (${hex(before.inside)}) is the disc's face (${hex(before.face)})`).toBeLessThan(1.1)

  // The dialog has the keyboard when it opens, and the cross is the last thing in it: one step back.
  await page.keyboard.press('Shift+Tab')
  await expect(cross(page)).toBeFocused()
  await settled(page)
  const after = await look(page)
  expect(contrast(after.inside, after.face), `inside the rim (${hex(after.inside)}) on the disc's face (${hex(after.face)}), with the keyboard on the cross`)
    .toBeGreaterThanOrEqual(LINE)
  // Material lays a layer over a button that has the keyboard, which makes the face lighter.
  expect(contrast(after.cross, after.face), `the cross (${hex(after.cross)}) on its disc (${hex(after.face)})`).toBeGreaterThanOrEqual(LINE)
  expect(lost(after), 'colours round the disc that neither its face nor its rim stands out from').toEqual([])
  expect(leastOnAnyGround(after.face, after.rim), 'the better of face and rim on the ground that suits them least').toBeGreaterThanOrEqual(LINE)
})

// Material lays a white layer over a button under the pointer and a stronger one under a press, and
// each makes the disc's face lighter: too strong a layer, and the face is lost on a light ground.
// A finger does not rest on a button, so this is the mouse's.
test('under the pointer and under a press the cross and the disc are still 3 to 1', async ({ page, baseURL, isMobile }) => {
  test.skip(isMobile, 'a mouse rests on a button, and a finger does not')
  await page.context().addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
  await page.goto(`card/${ANATOMIST}`)
  await expect(cross(page)).toBeVisible()
  await settled(page)
  const atRest = await look(page)
  const box = await cross(page).boundingBox()

  for (const [state, is] of [['under the pointer', ':hover'], ['under a press', ':active']]) {
    if (is === ':active') await page.mouse.down()
    else await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await expect.poll(() => cross(page).evaluate((el, is) => el.matches(is), is), `the cross is ${state}`).toBe(true)
    // What a press spreads over the button begins with the next frame.
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
    await settled(page)
    const seen = await look(page)

    // The look is of the button with its layer on it, or it would say nothing of the layer.
    expect(contrast(seen.face, atRest.face), `the disc's face ${state} (${hex(seen.face)}) is lighter than left alone (${hex(atRest.face)})`)
      .toBeGreaterThan(1.02)
    expect(contrast(seen.cross, seen.face), `the cross (${hex(seen.cross)}) on its disc (${hex(seen.face)}), ${state}`).toBeGreaterThanOrEqual(LINE)
    expect(lost(seen), `colours round the disc that neither its face (${hex(seen.face)}) nor its rim (${hex(seen.rim)}) is ${LINE} to 1 on, ${state}`)
      .toEqual([])
    expect(leastOnAnyGround(seen.face, seen.rim), `the better of face and rim on the ground that suits them least, ${state}`).toBeGreaterThanOrEqual(LINE)
  }

  // The press that was looked at is a press: let go, it leaves the card.
  await page.mouse.up()
  await expect(dialog(page)).toHaveCount(0)
})

// On a phone the card is nearly as wide as the window. The disc in the window's corner reaches into
// the card's rounded corner on a narrow one, and over the card's edge at each of these widths once
// the card is scrolled under it, as it is by whoever reads the card's note. The disc is above the
// card: its rim and its face are whole in the pixels, and every point of it takes the press.
for (const [width, height] of [[320, 568], [360, 640], [390, 844]]) {
  test(`the disc is whole above the card it reaches over, ${width}px wide`, async ({ page, baseURL, isMobile }) => {
    test.skip(!isMobile, 'a phone\'s widths, on the phone')
    await page.context().addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
    await page.setViewportSize({ width, height })
    await page.goto(`card/${ANATOMIST}`)
    await expect(dialog(page)).toHaveAccessibleName('Anatomist')
    await expect(cross(page)).toBeVisible()
    await settled(page)
    const differs = (a: number[], b: number[]) => a.some((value, n) => Math.abs(value - b[n]) > 3)

    for (const [scrolled, state] of [[0, 'as the card opens'], [40, 'with the card scrolled under the disc']] as const) {
      const points = await cross(page).evaluate(async (el, scrolled) => {
        el.ownerDocument.querySelector('app-bonus-card-detail .detail-container').scrollTop = scrolled
        await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
        const disc = el.getBoundingClientRect()
        const card = el.ownerDocument.querySelector('app-bonus-card-detail .card-wrapper').getBoundingClientRect()
        const [mx, my, radius] = [disc.left + disc.width / 2, disc.top + disc.height / 2, disc.width / 2]
        let all = 0, overTheCard = 0, lost = 0
        for (let y = Math.floor(disc.top); y <= disc.bottom; y++) for (let x = Math.floor(disc.left); x <= disc.right; x++) {
          if (Math.hypot(x + 0.5 - mx, y + 0.5 - my) > radius - 1) continue
          all++
          if (x + 0.5 > card.left && x + 0.5 < card.right && y + 0.5 > card.top && y + 0.5 < card.bottom) overTheCard++
          const hit = el.ownerDocument.elementFromPoint(x + 0.5, y + 0.5)
          if (!(hit && el.contains(hit))) lost++
        }
        return { all, overTheCard, lost }
      }, scrolled)
      expect(points.all, `points of the disc, ${state}`).toBeGreaterThan(1000)
      // Scrolled, the card's edge is under the disc at each of these widths: without that the look would hold nothing.
      if (scrolled) expect(points.overTheCard, `points of the disc that lie over the card, ${state}`).toBeGreaterThan(100)
      // Soft, so that a disc under the card is told both ways: what a press loses, and what the pixels show.
      expect.soft(points.lost, `points of the disc that would not take a press, ${state} (${points.overTheCard} of ${points.all} lie over the card)`)
        .toBe(0)

      const seen = await look(page)
      expect(seen.whole.rim.length, `pixels of the rim's ring, ${state}`).toBeGreaterThan(500)
      expect([...new Set(seen.whole.rim.filter(pixel => differs(pixel, WHITE)).map(hex))], `colours in the rim's ring that are not the rim's white, ${state}`)
        .toEqual([])
      expect([...new Set(seen.whole.inside.filter(pixel => differs(pixel, seen.face)).map(hex))],
        `colours just inside the rim that are not the disc's face (${hex(seen.face)}), ${state}`).toEqual([])
    }
  })
}

// A control that was changed is tried where a first visit has it: with the cookie question
// unanswered, on a desktop, in a window between the layouts, and on a phone.
for (const [width, height] of [[1280, 800], [1000, 800], [390, 844]]) {
  test(`a press at the middle of the cross leaves the card on a first visit, ${width}px wide`, async ({ page, context, isMobile }) => {
    test.skip(isMobile !== width <= 760, 'a phone\'s width on the phone, the others on the desktop')
    await page.setViewportSize({ width, height })
    await page.goto(`card/${ANATOMIST}`)
    await expect(dialog(page)).toHaveAccessibleName('Anatomist')
    await settled(page)
    // The question is in the list, which nothing behind an open dialog is named for a screen reader.
    await expect(page.getByRole('region', { name: QUESTION, includeHidden: true }), 'the cookie question, behind the card').toBeAttached()

    // One button, named for a screen reader as it was, and a finger's size.
    await expect(cross(page)).toHaveCount(1)
    await expect(cross(page)).toHaveAttribute('aria-label', 'Close')
    const box = await cross(page).boundingBox()
    expect(Math.min(box.width, box.height), 'the cross\'s shorter side').toBeGreaterThanOrEqual(42)
    expect(box.x + box.width, 'the cross ends inside the window').toBeLessThanOrEqual(width)
    expect(box.y, 'the cross begins inside the window').toBeGreaterThanOrEqual(0)
    // What it takes of presses is no less: its middle, and every corner of a square of 30px about it, which a disc of 42px holds.
    expect(await cross(page).evaluate(el => {
      const { left, top, width, height } = el.getBoundingClientRect()
      return [[0, 0], [-15, -15], [15, -15], [-15, 15], [15, 15]].filter(([x, y]) => {
        const hit = document.elementFromPoint(left + width / 2 + x, top + height / 2 + y)
        return !(hit && el.contains(hit))
      })
    }), 'places of the cross that would not take a press').toEqual([])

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
// sheets of the daily puzzle close with the word "Close", and the note beside a ruling has no cross.
// Two draw a cross: the rules question page, the same symbol in grey on the page's own paper, and
// a bird's page, a character in the page's ink on its bar. Neither stands on what is behind its
// dialog, and each is held to the same line here. The rules question page's is held while the site
// has that page (src/app/store/rules-page.ts).
test('the other crosses that close a dialog each stand on a ground of their own, 3 to 1 or more', async ({ page, baseURL }) => {
  await page.context().addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
  const crosses = [['rulings', '.ruling-finder-panel .finder-close', 'mat-icon'], ['card/182', 'app-card-page-bar .close', '.cross']]
    .filter(([address]) => RULES_PAGE || address !== 'rulings')
  for (const [address, button, glyph] of crosses) {
    await page.goto(address)
    const close = page.locator(button)
    await expect(close).toBeVisible()
    await expect(close).toHaveAttribute('aria-label', 'Close')
    await settled(page)
    const ink = await close.locator(glyph).evaluate(el => {
      const strength = (node: Element): number => node ? Number(getComputedStyle(node).opacity) * strength(node.parentElement) : 1
      return { colour: getComputedStyle(el).color, strength: strength(el) }
    })
    expect(ink.strength, `${address}: the cross at full strength`).toBe(1)
    const colour = ink.colour.match(/\d+/g).slice(0, 3).map(Number)

    const box = await close.boundingBox()
    await close.evaluate(el => { el.style.visibility = 'hidden' })
    const ground = PNG.sync.read(await page.screenshot({ clip: box }))
    await close.evaluate(el => { el.style.visibility = '' })
    const under = Array.from({ length: ground.width * ground.height }, (_, n) => pixel(ground, n))
    const faint = [...new Set(under.filter(pixel => contrast(colour, pixel) < LINE).map(hex))]
    expect(faint, `${address}: colours under the cross (${hex(colour)}) that it is under ${LINE} to 1 on`).toEqual([])
  }
})
