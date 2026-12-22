import { BrowserContext, Locator, Page } from '@playwright/test'
import { PNG } from 'pngjs'
import { test, expect, searchBox, tiles, PARTS_OF_A_PAGE, firstPage } from './fixtures'

// The frame of the plate on a card's page (src/app/page-plate/plate-frame.ts). A plate's picture is
// the card's picture box, 446 by 684 pixels, and the bird fills a part of it. The page draws the
// plate in a frame of the shape of the bird's own box, with a margin of a twentieth of the frame's
// width on every side, and the picture larger than the frame, which cuts the empty part off. The
// frame is never lower than half its width and never taller than the picture's own shape.
//
// What is held here, on the build: that the boxes the build ships are the boxes of what a browser
// draws of each picture; that the bird fills its frame up to the margin, by where the picture lies
// and by the pixels of a screenshot, at 1280x800, 1000x800 and 390x844; that nothing in the page
// moves when the credit and the boxes arrive after the page is drawn; who asks for the file of
// boxes; and, on a first visit, that everything under the frame takes a tap
// where it now stands. plates.spec.ts holds the plate's credit, and every-card.spec.ts the frame
// of every plate at the two usual sizes.

/** A plate's picture, in pixels. */
const PICTURE = { width: 446, height: 684 }
/** The margin around the bird, as a share of the frame's width, and the steps a frame's height goes in. */
const MARGIN = 1 / 20
const STEP = 1 / 80

// The plates the tests open. `box` is where the bird is in the picture (left, top, width, height)
// and `tall` the frame's height in eightieths of its width, as the rule gives it for that box.
// `faint` is for a plate this site edited so that an edge fades to nothing: so many columns of the box at
// the left or at the right, or rows at the top or at the bottom, are too faint for a screenshot to tell
// from the frame's white, and by the pixels the bird ends there. A plate whose scene stays inside an oval
// fades all round. A side that a line types no number for is a hard edge, and is held as one.
type Side = 'left' | 'top' | 'right' | 'bottom'
const SIDES: Side[] = ['left', 'top', 'right', 'bottom']
interface Framed { id: number, name: string, box: number[], tall: number, faint?: Partial<Record<Side, number>> }
// The three widest birds of the pack. All three are wider than the lowest frame, which is twice
// as wide as tall: each stands in it with more room above and below. All three are edited plates.
// The first two are plates of two birds whose scene stays inside an oval that fades to nothing all
// round, two plovers on their shore and two sandpipers by their stream. At a side where the last
// columns of such a box are too faint for a screenshot to tell from white, the line says how many:
// the first at the left and at the right, the second at the left. Where a line says nothing, the
// side is the hard edge of a bird, or so few rows or columns are too faint that the bounds take
// them. From the third the background was taken away and a soft patch of ground was kept under the
// bird: it is a leaf of a book whose picture lies on its side on the leaf.
const WIDEST: Framed[] = [
  { id: 490, name: 'Piping Plover', box: [73, 212, 355, 117], tall: 40, faint: { left: 10, right: 8 } },
  { id: 227, name: 'Spotted Sandpiper', box: [73, 209, 355, 124], tall: 40, faint: { left: 7 } },
  { id: 660, name: 'Plain Chachalaca', box: [73, 206, 355, 129], tall: 40 },
]
// The eighth widest, and an edited plate: it was cut again and its background was taken away, and
// every side of it is a hard edge. The tests of a credit or of boxes that arrive late open its page.
const NIGHTJAR: Framed = { id: 459, name: 'Great Eared Nightjar', box: [73, 193, 355, 155], tall: 40 }
// The twelfth widest, and an edited plate too: it was the widest, in the lowest frame too, until its
// painted scene was taken away. Its page is the one the tests of the two files open.
const ROADRUNNER: Framed = { id: 140, name: 'Greater Roadrunner', box: [73, 189, 355, 163], tall: 42 }
// The three narrowest. All are taller than the tallest frame, which is the last step under the
// picture's own shape: they stand in it with more room at their sides. The first and the third are
// edited plates. The first was cut again and its background was taken away, and every side of it
// is a hard edge. The third: the trunk its bird perches on fades at the bottom, where the cut ended
// it, and the last three rows of that are too faint to see.
const TALLEST: Framed[] = [
  { id: 632, name: 'Great-Tailed Grackle', box: [184, 101, 133, 340], tall: 122 },
  { id: 330, name: 'Red-Backed Fairywren', box: [176, 101, 150, 340], tall: 122 },
  { id: 369, name: 'Brown Shrike', box: [171, 101, 159, 339], tall: 122, faint: { bottom: 3 } },
]
// Between them: a tall plate whose frame is its own (and whose credit is the longest of the pack),
// a wide one, and a hummingbird's, which is nearly square. The first is one of the edited plates:
// the trunk it sits on fades where it was cut, and the last three rows of that are fainter than
// the white a screenshot is read against. The second is edited too: the mound its bird stands on
// fades at the bottom, where the plate's own base line cut it, and its last four rows are as faint.
const WOODPECKER: Framed = { id: 2, name: 'Acorn Woodpecker', box: [139, 101, 223, 339], tall: 118, faint: { bottom: 3 } }
const GRACKLE: Framed = { id: 83, name: 'Common Grackle', box: [73, 141, 355, 258], tall: 61, faint: { bottom: 4 } }
const WOODSTAR: Framed = { id: 2000, name: 'Amethyst Woodstar', box: [88, 101, 326, 340], tall: 84 }
const SHOWN = [...WIDEST, GRACKLE, WOODSTAR, WOODPECKER, ...TALLEST]

const BOXES = /\/assets\/data\/plate-boxes\.json$/
const CREDITS = /\/assets\/data\/plates\.json$/
const PLATE = /\/assets\/cards\/birds-plates\/(\d+)\.webp$/

const pagePlate = (page: Page) => page.getByRole('dialog').locator('app-page-plate')
const frameOf = (page: Page) => pagePlate(page).locator('.frame')
const credit = (page: Page) => pagePlate(page).locator('figcaption')

/** A visitor who has answered the cookie question and has a choice of "Bird display" stored: the historical plates, or another. */
async function withPlates(context: BrowserContext, baseURL: string, assetPack = 'plates') {
  const { hostname } = new URL(baseURL)
  await context.addCookies(Object.entries({ consent: 'denied', assetPack })
    .map(([name, value]) => ({ name, value, domain: hostname, path: '/wingsearch' })))
}

/** Opens a card by its own address, waits for the credit under its plate and for the plate itself, in view. */
async function openPlate(page: Page, id: number) {
  await page.goto(`card/${id}`)
  await expect(credit(page).locator('.credit')).not.toBeEmpty()
  await expect(page.getByRole('dialog').locator('.rail.links-pending')).toHaveCount(0)
  // On a phone the plate is the last part of the page and is put in when its place comes into view.
  await frameOf(page).evaluate(frame => frame.scrollIntoView({ block: 'center', behavior: 'instant' }))
  // Which file: the card's picture, or on a screen with more device pixels the plate's larger
  // picture, where it has one (plate-large.spec.ts holds which screen is given which).
  const picture = pagePlate(page).locator('img')
  const there = (img: HTMLImageElement) => img.complete && img.naturalWidth > 0
  await expect.poll(() => picture.evaluate(there).catch(() => false)).toBe(true)
  await picture.evaluate((img: HTMLImageElement) => img.decode())
  await page.evaluate(() => document.fonts.ready)
  // A page that has just been opened grows to its size for a moment (the dialog's own opening);
  // what is measured is the page at rest.
  await expect.poll(() => page.locator('.card-page-panel .mat-mdc-dialog-surface').evaluate(surface =>
    ['none', 'matrix(1, 0, 0, 1, 0, 0)'].includes(getComputedStyle(surface).transform))).toBe(true)
}

/**
 * Where the frame and the picture in it lie, in CSS pixels: the frame inside its line, the
 * picture's own box, and around them the plate's place, its credit, the sheet and the page.
 */
const lie = (page: Page) => pagePlate(page).evaluate(plate => {
  const box = (el: Element) => {
    const { left, top, width, height } = el.getBoundingClientRect()
    return { left, top, width, height }
  }
  const frame = plate.querySelector<HTMLElement>('.frame')
  const img = plate.querySelector('img')
  const line = box(frame)
  const scroller = document.querySelector('.card-page')
  return {
    line,
    // What the frame's line encloses, from the frame's own box: `clientHeight` is a whole number of pixels, and the frame's height is not.
    inner: {
      left: line.left + frame.clientLeft, top: line.top + frame.clientTop,
      width: line.width - 2 * frame.clientLeft, height: line.height - 2 * frame.clientTop,
    },
    picture: box(img),
    natural: [img.naturalWidth, img.naturalHeight],
    // The plate's larger picture, which a screen with more device pixels is given, is the bird's box alone.
    alone: /\/large\/\d+\.webp$/.test(img.currentSrc),
    cut: getComputedStyle(frame).overflow,
    place: box(plate),
    caption: box(plate.querySelector('figcaption')),
    sheet: box(document.querySelector('.card-page .sheet')),
    page: [scroller.scrollWidth, scroller.clientWidth],
    window: [document.documentElement.scrollWidth, innerWidth],
  }
})

/** The room around the bird's box in the frame: at its two sides, and above and below it. */
function around(at: Awaited<ReturnType<typeof lie>>, [left, top, width, height]: number[]) {
  // The larger picture holds the box and nothing around it: where the picture lies is where the bird is.
  if (at.alone) {
    return {
      left: at.picture.left - at.inner.left,
      right: at.inner.left + at.inner.width - (at.picture.left + at.picture.width),
      top: at.picture.top - at.inner.top,
      bottom: at.inner.top + at.inner.height - (at.picture.top + at.picture.height),
    }
  }
  const pixel = at.picture.width / PICTURE.width
  return {
    left: at.picture.left + left * pixel - at.inner.left,
    right: at.inner.left + at.inner.width - (at.picture.left + (left + width) * pixel),
    top: at.picture.top + top * pixel - at.inner.top,
    bottom: at.inner.top + at.inner.height - (at.picture.top + (top + height) * pixel),
  }
}

/**
 * The box of what is drawn in a picture of the frame, in CSS pixels from the frame's own corner:
 * every pixel that is not the frame's white. The frame's line and its round corners are left out
 * (five pixels at each edge, which is less than half of the narrowest margin).
 * `perPixel` is how many pixels of the picture make a CSS pixel, each way.
 */
function drawn(screenshot: Buffer, perPixel = 1) {
  const { width, height, data } = PNG.sync.read(screenshot)
  const found = { left: width, top: height, right: -1, bottom: -1 }
  const edge = Math.round(5 * perPixel)
  for (let y = edge; y < height - edge; y++) {
    for (let x = edge; x < width - edge; x++) {
      const at = (y * width + x) * 4
      if (data[at] > 242 && data[at + 1] > 242 && data[at + 2] > 242) continue
      found.left = Math.min(found.left, x)
      found.right = Math.max(found.right, x + 1)
      found.top = Math.min(found.top, y)
      found.bottom = Math.max(found.bottom, y + 1)
    }
  }
  return {
    left: found.left / perPixel, top: found.top / perPixel, right: found.right / perPixel, bottom: found.bottom / perPixel,
    width: width / perPixel, height: height / perPixel,
  }
}

// The lines the test of the edges tries its own rule on: a plate's `faint` with one number changed.
// An edge may be drawn three and a half pixels short of where it is looked for, or one and a half over,
// so a change that moves the place by five pixels of the screen or more is refused whatever the plate:
// `told` is the typed number that moves it that far for the plate as it is drawn. For each one of a typed
// number the test moves the place by a step, the drawn picture's width over the width of the card's
// picture. Where the card's picture is drawn, a step is a column or a row of the box as the screen has
// it. Where the plate's larger picture is drawn, which is the bird's box alone, a step is shorter than
// that, by the share the box has of the card's picture's width. For the plates this test opens `told`
// is six or seven for the wide ones, four for the tall ones where the card's picture is drawn, and ten
// where the phone draws a tall plate's larger picture, where a step is half a pixel. A smaller number
// can hide inside the two bounds: the three or four rows that the plates with a cut perch or mound
// type at their bottom do, and no line with one of them changed is tried.
//   - a side that the plate types nothing for, a hard edge, typed as faint: by `told` columns or rows,
//     and by each number that the plate types at another side;
//   - a side that the plate types as faint, by `told` or more: with the number taken away, which is what
//     the test said of a plate that fades all round while only two sides could be typed; and with twice
//     the number.
const TOLD = 3.5 + 1.5
function planted(typed: Framed['faint'] = {}, told: number) {
  const tried: { typed: Framed['faint'], side: Side, what: string }[] = []
  for (const side of SIDES) {
    const own = typed[side]
    if (own === undefined) {
      const others = SIDES.map(other => typed[other]).filter(number => number >= told)
      for (const number of [Math.ceil(told), ...others])
        tried.push({ typed: { ...typed, [side]: number }, side, what: `a hard edge at the ${side} typed as ${number} too faint to see` })
    } else if (own >= told) {
      tried.push({ typed: { ...typed, [side]: undefined }, side, what: `the ${own} at the ${side} taken away` })
      tried.push({ typed: { ...typed, [side]: 2 * own }, side, what: `${2 * own} for ${own} at the ${side}` })
    }
  }
  return tried
}

// The script that measures the boxes reads each picture's bytes itself (scripts/plates/webp-alpha.mjs,
// held by test/plate-boxes.test.mjs). Here a browser reads the same pictures, as the build ships
// them, and the two have to agree on every one: the box is the box of what a visitor is shown.
test('the box of every plate is the box of what a browser draws of its picture', async ({ page, request, isMobile }) => {
  test.skip(isMobile, 'once: the pictures and the boxes are the same files on a phone')
  test.setTimeout(240_000)
  const { boxes } = await (await request.get('assets/data/plate-boxes.json')).json() as { boxes: Record<string, number[]> }
  const { plates } = await (await request.get('assets/data/plates.json')).json() as { plates: Record<string, unknown> }
  expect(Object.keys(boxes).length).toBeGreaterThan(400)
  expect(Object.keys(boxes), 'a box for every plate that has a credit, and for no other').toEqual(Object.keys(plates))

  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  const read = await page.evaluate(async ids => {
    const found: Record<string, { size: number[], box: number[] | null }> = {}
    for (const id of ids) {
      const bitmap = await createImageBitmap(await (await fetch(`assets/cards/birds-plates/${id}.webp`)).blob())
      const { width, height } = bitmap
      const context = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })
      context.drawImage(bitmap, 0, 0)
      bitmap.close()
      const pixels = context.getImageData(0, 0, width, height).data
      let [left, top, right, bottom] = [width, height, -1, -1]
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          // Drawn: not fully transparent.
          if (!pixels[(y * width + x) * 4 + 3]) continue
          left = Math.min(left, x)
          right = Math.max(right, x)
          top = Math.min(top, y)
          bottom = y
        }
      }
      found[id] = { size: [width, height], box: right < 0 ? null : [left, top, right - left + 1, bottom - top + 1] }
    }
    return found
  }, Object.keys(boxes))

  const wrong = Object.keys(boxes).filter(id => String(read[id].box) !== String(boxes[id]) || String(read[id].size) !== '446,684')
    .map(id => `${id}: the file of boxes says ${JSON.stringify(boxes[id])}, the browser draws ${JSON.stringify(read[id])}`)
  expect(wrong).toEqual([])
  // Every box lies inside the picture, and the plates of this spec are as the spec says.
  for (const [left, top, width, height] of Object.values(boxes))
    expect(left >= 0 && top >= 0 && width > 0 && height > 0 && left + width <= PICTURE.width && top + height <= PICTURE.height).toBe(true)
  for (const plate of [...SHOWN, NIGHTJAR, ROADRUNNER]) expect(boxes[plate.id], plate.name).toEqual(plate.box)
  // The three widest and the three narrowest birds of the pack are the ones named above.
  const byShape = Object.keys(boxes).sort((a, b) => boxes[b][2] / boxes[b][3] - boxes[a][2] / boxes[a][3]).map(Number)
  expect(byShape.slice(0, 3)).toEqual(WIDEST.map(plate => plate.id))
  expect(byShape.slice(-3).reverse()).toEqual(TALLEST.map(plate => plate.id))
})

for (const [width, height] of [[1280, 800], [1000, 800], [390, 844]]) {
  test(`the bird fills its frame up to the margin: wide plates, tall ones and the most extreme of each kind, ${width}px wide`,
    async ({ page, context, baseURL, isMobile }) => {
      test.skip(isMobile !== width < 600, 'a phone\'s width on the phone, the others on the desktop')
      test.setTimeout(180_000)
      await page.setViewportSize({ width, height })
      await withPlates(context, baseURL)

      for (const plate of SHOWN) {
        await openPlate(page, plate.id)
        const at = await lie(page)
        const said = `${plate.name} (${plate.id}) at ${width}px`

        // The frame: as wide as the plate's place, of the height the rule gives, and never a sliver.
        expect(at.line.width, `${said}: the frame is as wide as the plate's place`).toBeCloseTo(at.place.width, 1)
        expect(at.inner.height / at.inner.width, `${said}: the frame's shape`).toBeCloseTo(plate.tall * STEP, 2)
        expect(at.inner.height / at.inner.width).toBeGreaterThanOrEqual(0.5 - 0.005)
        expect(at.inner.height / at.inner.width).toBeLessThanOrEqual(PICTURE.height / PICTURE.width + 0.005)
        expect(at.cut, `${said}: the frame cuts the picture`).toBe('hidden')

        // The picture is whole and in its own shape, only larger than the frame. On a screen with
        // more device pixels it is the plate's larger picture, which is the bird's box alone, in
        // the box's shape and with more pixels than the box has in the card's picture.
        if (at.alone) {
          expect(at.natural[0] / at.natural[1], `${said}: the larger picture's shape`).toBeCloseTo(plate.box[2] / plate.box[3], 1)
          expect(at.natural[0], `${said}: the larger picture's pixels`).toBeGreaterThan(plate.box[2])
          expect(at.picture.height / at.picture.width, `${said}: the picture's shape`).toBeCloseTo(plate.box[3] / plate.box[2], 2)
        } else {
          expect(at.natural).toEqual([PICTURE.width, PICTURE.height])
          expect(at.picture.height / at.picture.width, `${said}: the picture's shape`).toBeCloseTo(PICTURE.height / PICTURE.width, 3)
        }

        // The bird: in the middle, with the margin on the two sides where it is nearest. On the
        // other two it has what the frame's height leaves: the height the bird takes with its
        // margins is `needed`, in steps, and the frame is the next whole step, or the lowest or
        // the tallest frame there is.
        const room = around(at, plate.box)
        const margin = MARGIN * at.inner.width
        const [, , wide, tall] = plate.box
        const needed = ((1 - 2 * MARGIN) * tall / wide + 2 * MARGIN) / STEP
        expect(Math.abs(room.left - room.right), `${said}: in the middle, sideways`).toBeLessThan(0.5)
        expect(Math.abs(room.top - room.bottom), `${said}: in the middle, up and down`).toBeLessThan(0.5)
        if (needed > 122) {
          // Taller than the tallest frame: the margin above and below, and more room at the sides.
          expect(plate.tall).toBe(122)
          const birdWidth = (plate.tall * STEP - 2 * MARGIN) * at.inner.width * wide / tall
          expect(Math.abs(room.top - margin), `${said}: the margin above the bird, ${room.top}px`).toBeLessThan(0.5)
          expect(Math.abs(room.left - (at.inner.width - birdWidth) / 2), `${said}: the room at its sides, ${room.left}px`).toBeLessThan(0.5)
          expect(room.left).toBeGreaterThan(margin + 5)
        } else {
          // The margin at the sides, and above and below it the margin and half of what the frame is taller than needed.
          expect(plate.tall).toBe(Math.max(40, Math.ceil(needed - 1e-9)))
          const spare = (plate.tall - needed) * STEP * at.inner.width / 2
          expect(Math.abs(room.left - margin), `${said}: the margin at the sides, ${room.left}px`).toBeLessThan(0.5)
          expect(Math.abs(room.top - margin - spare), `${said}: the room above the bird, ${room.top}px`).toBeLessThan(0.5)
          // Half a step at most, but for a bird that is wider than the lowest frame.
          if (needed >= 40) expect(spare).toBeLessThan(at.inner.width * STEP / 2)
        }

        // The same by what is on the screen: the pixels of the frame that are not white are the
        // bird, and they reach from margin to margin. A plate's edge is soft and the picture is
        // drawn at another size than its own, so the drawn box may end three pixels short or one over.
        // An edge that fades ends where it is too faint to see.
        // The screenshot is read in the pixels of the device, of which a phone has three to a CSS
        // pixel each way. Scaled down to CSS pixels, each is a mix of nine, and a hard dark edge
        // (the ground under the American Avocet's feet) then shows in the row after the one it
        // ends in: at 390px wide 1.13px past the box where it is drawn 0.80px past it.
        await expect(pagePlate(page).locator('img')).toBeVisible()
        const perPixel = await page.evaluate(() => devicePixelRatio)
        const seen = drawn(await frameOf(page).screenshot({ scale: 'device', animations: 'disabled' }), perPixel)
        // A picture of an element begins at the whole pixel at or before the element's corner, and
        // the frame's corner lies on whatever part of a pixel the text above it puts it. Counted
        // from the picture's corner, everything in the frame is that part of a pixel further right
        // and further down. (Left out, a bird was found up to a pixel lower than it was looked for:
        // the test passed or failed by the height of a part of the page above the plate.)
        // That pixel is a CSS pixel also where the picture is read in the device's: Playwright cuts
        // the picture out at whole CSS pixels (`enclosingIntRect` in its screenshotter), whatever the scale.
        const corner = await frameOf(page).evaluate(frame => {
          const { left, top } = frame.getBoundingClientRect()
          return { left, top }
        })
        const shift = { x: corner.left - Math.floor(corner.left + 1e-3), y: corner.top - Math.floor(corner.top + 1e-3) }
        const border = at.inner.left - at.line.left
        // The four edges, as a line of the fixture types them, held against the picture of the frame that
        // was just taken: each edge is looked for where the bird's box ends, and at a side that the line
        // types as faint so many steps further in (a step is a column or a row of the box where the
        // card's picture is drawn, and shorter where the larger picture is: see `planted`).
        const perRow = at.picture.width / PICTURE.width
        const edges = (typed: Framed['faint']) => {
          const faint = {
            left: (typed?.left ?? 0) * perRow,
            top: (typed?.top ?? 0) * perRow,
            bottom: (typed?.bottom ?? 0) * perRow,
            right: (typed?.right ?? 0) * perRow,
          }
          const expected = {
            left: border + room.left + shift.x + faint.left, right: border + at.inner.width - room.right + shift.x - faint.right,
            top: border + room.top + shift.y + faint.top, bottom: border + at.inner.height - room.bottom + shift.y - faint.bottom,
          }
          for (const side of ['left', 'top'] as const) {
            expect(seen[side], `${said}: the ${side} of what is drawn`).toBeGreaterThan(expected[side] - 1.5)
            expect(seen[side], `${said}: the ${side} of what is drawn`).toBeLessThan(expected[side] + 3.5)
          }
          for (const side of ['right', 'bottom'] as const) {
            expect(seen[side], `${said}: the ${side} of what is drawn`).toBeLessThan(expected[side] + 1.5)
            expect(seen[side], `${said}: the ${side} of what is drawn`).toBeGreaterThan(expected[side] - 3.5)
          }
        }
        edges(plate.faint)
        // And the rule can fail: the same picture is held against the plate's line with one number changed,
        // and each such line has to be refused at the side it changes. That is arithmetic on a picture that
        // is already there, so it costs no second page.
        for (const { typed, side, what } of planted(plate.faint, TOLD / perRow))
          expect(() => edges(typed), `${said}: ${what}, and the test takes it`).toThrow(`the ${side} of what is drawn`)

        // Nothing scrolls sideways, the plate is inside the sheet, and its credit begins right under the frame.
        expect(at.page[0], `${said}: the page scrolls sideways`).toBeLessThanOrEqual(at.page[1])
        expect(at.window[0], `${said}: the window scrolls sideways`).toBeLessThanOrEqual(at.window[1])
        expect(at.place.left).toBeGreaterThanOrEqual(at.sheet.left)
        expect(at.place.left + at.place.width).toBeLessThanOrEqual(at.sheet.left + at.sheet.width + 0.5)
        expect(at.caption.top, `${said}: the credit under the frame`).toBeGreaterThanOrEqual(at.line.top + at.line.height - 0.5)
        expect(at.caption.top - (at.line.top + at.line.height), `${said}: and no further under it than before`).toBeLessThan(16)
      }
    })
}

// The frame's height is in the bundle, so the page has it when it is first drawn. The boxes are
// a file, fetched with the credits, and the picture is put in once both are there. Whichever of
// the two files comes last, and however late, the frame keeps its height and nothing in the page
// moves: not when the first arrives, not when the second does, not when the picture is drawn.
type LayoutShift = PerformanceEntry & { value: number, hadRecentInput: boolean, sources: { node: Node }[] }
for (const [width, height] of [[1280, 800], [1000, 800], [390, 844]]) {
  test(`nothing in a card's page moves when the boxes and the credit of its plate arrive after the page is drawn, ${width}px wide`,
    async ({ page, context, baseURL, isMobile }) => {
      test.skip(isMobile !== width < 600, 'a phone\'s width on the phone, the others on the desktop')
      test.setTimeout(180_000)
      await page.setViewportSize({ width, height })
      await withPlates(context, baseURL)
      await page.addInitScript(() => {
        const shifts: { value: number, inPage: boolean, inCard: boolean, what: string }[] = []
        Object.assign(window, { shifts })
        // From when the card's page is in the document. Before that the address shows the card's
        // plain summary, which moves when the stylesheet arrives and which Angular then takes away.
        let pageSince = Infinity
        const watcher = new MutationObserver(() => {
          if (!document.querySelector('.card-page')) return
          pageSince = performance.now()
          watcher.disconnect()
        })
        watcher.observe(document, { childList: true, subtree: true })
        new PerformanceObserver(list => {
          for (const entry of list.getEntries() as LayoutShift[]) {
            if (entry.hadRecentInput) continue
            for (const source of entry.sources || []) {
              const node = source.node instanceof Element ? source.node : source.node?.parentElement
              shifts.push({
                value: entry.value,
                // A node that is gone by now cannot be placed. It is the page's when it moved once the
                // page was there, as in page-watch.ts: the report can come after the summary is gone.
                inPage: node ? !!node.closest('.cdk-overlay-container') : entry.startTime >= pageSince,
                // Inside a card, and not the card itself: a card that moves as a whole was moved by the page.
                inCard: !!node?.parentElement?.closest('app-bird-card, app-hummingbird-card, app-bonus-card'),
                what: node ? `${node.tagName.toLowerCase()}.${node.className}` : '(gone)',
              })
            }
          }
        }).observe({ type: 'layout-shift', buffered: true })
      })
      // Each file is held back until the test lets it go.
      const held: Record<string, () => void> = {}
      const asked: Record<string, number> = { boxes: 0, credits: 0 }
      for (const [name, address] of [['boxes', BOXES], ['credits', CREDITS]] as const) {
        await page.route(address, async route => {
          asked[name]++
          await new Promise<void>(done => held[name] = done)
          await route.continue()
        })
      }
      /** Where every part of the sheet begins, how large the frame is and where the credit begins, from the sheet's own top. */
      const parts = () => page.locator('.card-page .sheet').evaluate((sheet, partsOfAPage) => {
        const top = sheet.getBoundingClientRect().top
        const at = (el: Element) => Math.round((el.getBoundingClientRect().top - top) * 10) / 10
        // A part that draws no box of its own (the way to propose a bird's page) stands where the
        // one thing it holds does: asked for its own place, it is at the window's corner wherever the page is.
        const drawn = (part: Element) => getComputedStyle(part).display === 'contents' ? part.firstElementChild : part
        const frame = sheet.querySelector('app-page-plate .frame').getBoundingClientRect()
        // Not the sheet's height: where the plate is the last part of the page no room is held for
        // its credit, and the sheet grows downwards by the credit, under everything.
        return {
          parts: [...sheet.querySelectorAll(partsOfAPage)].map(part => [part.tagName.toLowerCase() + '.' + part.className, at(drawn(part))]),
          frame: [frame.width, frame.height],
          caption: at(sheet.querySelector('app-page-plate figcaption')),
        }
      }, PARTS_OF_A_PAGE)
      const twoFrames = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
      // A card fits its own text when its symbols and its fonts arrive, and a line inside it can
      // move by a part of a pixel then (fit-text.spec.ts and card-page.spec.ts hold the cards);
      // what is counted here is anything of the page that moves outside its cards.
      type Shift = { inPage: boolean, inCard: boolean }
      const shifts = async () => (await page.evaluate(() => (window as unknown as { shifts: Shift[] }).shifts))
        .filter(shift => shift.inPage && !shift.inCard)

      // A plate in the lowest frame, a tall one with the longest credit, the narrowest, and a hummingbird's;
      // the file that comes last is the credits for two of them and the boxes for the other two.
      for (const [plate, last] of [[NIGHTJAR, 'credits'], [WOODPECKER, 'boxes'], [TALLEST[0], 'credits'], [WOODSTAR, 'boxes']] as const) {
        const first = last === 'credits' ? 'boxes' : 'credits'
        const said = `${plate.name} (${plate.id})`
        await page.goto(`card/${plate.id}`)
        const dialog = page.getByRole('dialog')
        // The page is complete but for the plate's two files: its place is held, with nothing in it.
        await expect(dialog.locator('.rail.links-pending')).toHaveCount(0)
        await expect(dialog.locator('app-bonus-strip li').first()).toBeVisible()
        await expect(frameOf(page)).toHaveCount(1)
        await expect(credit(page)).toBeEmpty()
        await expect(pagePlate(page).locator('img')).toHaveCount(0)
        await expect.poll(() => !!held.boxes && !!held.credits, 'the page asks for both files at once').toBe(true)
        await page.evaluate(() => document.fonts.ready)
        await twoFrames()
        const before = await parts()
        // The frame has its height already: the one the rule gives for the bird.
        expect(before.frame[1] / before.frame[0], `${said}: the frame's shape before either file is here`).toBeCloseTo(plate.tall * STEP, 1)

        // The first file: nothing to see yet, and nothing moves.
        held[first]()
        delete held[first]
        await page.waitForResponse(first === 'boxes' ? BOXES : CREDITS)
        await twoFrames()
        await expect(credit(page), `${said}: no credit while the ${last} are not here`).toBeEmpty()
        await expect(pagePlate(page).locator('img')).toHaveCount(0)
        expect(await parts(), `${said}: the page once the ${first} are here`).toEqual(before)

        // The second: the credit is there, and the page is as it was.
        held[last]()
        delete held[last]
        await expect(credit(page).locator('.credit')).not.toBeEmpty()
        await twoFrames()
        expect(await parts(), `${said}: the page once the credit is drawn`).toEqual(before)

        // The picture, which on a phone and on a narrow window waits until its place is in view.
        await frameOf(page).evaluate(frame => frame.scrollIntoView({ block: 'center', behavior: 'instant' }))
        const picture = pagePlate(page).locator('img')
        const there = (img: HTMLImageElement) => img.complete && img.naturalWidth > 0
        await expect.poll(() => picture.evaluate(there).catch(() => false)).toBe(true)
        await picture.evaluate((img: HTMLImageElement) => img.decode())
        await twoFrames()
        expect(await parts(), `${said}: the page once the picture is drawn`).toEqual(before)
        expect(await shifts(), `layout shifts inside the page of ${said}`).toEqual([])
      }
      // Each file was asked for once for each page that was loaded.
      expect(asked).toEqual({ boxes: 4, credits: 4 })
    })
}

// The page of a card that has a plate shows the plate to every visitor, so that page is what asks
// for the two files, whatever was chosen as "Bird display"; the list never does, and neither does
// the page of a card without a plate.
test('the file of boxes is asked for with the credits, once a visit, by the first page that has a plate, whatever the visitor chose', async ({
  page, context, baseURL, guard,
}) => {
  const asked = (address: RegExp) => guard.requests.filter(url => address.test(url)).length
  const complete = async (name: string) => {
    await expect(page.getByRole('dialog').locator('.rail.links-pending')).toHaveCount(0)
    await expect(page.getByRole('dialog').locator('h1')).toHaveText(name)
    await page.waitForLoadState('networkidle')
  }

  // The silhouettes chosen. The list asks the pack for nothing, and neither does the page of a card that has no plate.
  await withPlates(context, baseURL, 'silhouette')
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await page.waitForLoadState('networkidle')
  await page.goto('card/263')
  await complete('Abbott\'s Booby')
  await expect(pagePlate(page)).toHaveCount(0)
  expect([asked(BOXES), asked(CREDITS), asked(PLATE)]).toEqual([0, 0, 0])
  // The page of a card that has one asks for both files.
  await page.goto(`card/${ROADRUNNER.id}`)
  await complete(ROADRUNNER.name)
  await expect(credit(page).locator('.credit')).not.toBeEmpty()
  expect([asked(BOXES), asked(CREDITS)]).toEqual([1, 1])

  // Another pack chosen: the same.
  await withPlates(context, baseURL, 'robbie')
  await page.goto(`card/${ROADRUNNER.id}`)
  await complete(ROADRUNNER.name)
  await expect(credit(page).locator('.credit')).not.toBeEmpty()
  expect([asked(BOXES), asked(CREDITS)]).toEqual([2, 2])

  // Nothing chosen, which is the plates: the list paints its cards with plates and asks for no box and no credit.
  await context.clearCookies({ name: 'assetPack' })
  expect((await context.cookies()).map(cookie => cookie.name)).toEqual([])
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await expect(page.locator('.card-grid .content-wrapper[style*="birds-plates/"]').first()).toBeVisible()
  await page.waitForLoadState('networkidle')
  expect([asked(BOXES), asked(CREDITS)]).toEqual([2, 2])

  // A card's page asks for both, and the next card's page for neither: they are kept for the visit.
  await searchBox(page).fill('Geococcyx californianus')
  await expect(tiles(page)).toHaveCount(1)
  await tiles(page).first().click()
  await expect(credit(page).locator('.credit')).not.toBeEmpty()
  expect([asked(BOXES), asked(CREDITS)]).toEqual([3, 3])
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await searchBox(page).fill('Melanerpes formicivorus')
  await expect(tiles(page)).toHaveCount(1)
  await tiles(page).first().click()
  await expect(credit(page).locator('.credit')).toContainText('Illustrations of the Birds of California')
  expect([asked(BOXES), asked(CREDITS)]).toEqual([3, 3])
})

test('a page whose plate cannot be framed, because the file of boxes cannot be had, has no plate and is whole without it', async ({
  page, context, baseURL, guard,
}) => {
  guard.mayFail.push(BOXES)
  await withPlates(context, baseURL)
  await page.route(BOXES, route => route.fulfill({ status: 404, body: 'Not found' }))
  await page.goto(`card/${ROADRUNNER.id}`)
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('.rail.links-pending')).toHaveCount(0)
  // The place that was held is given up, as it is when the credits cannot be had: no picture is
  // shown without its credit, and none is drawn whole in a frame that was made for its bird.
  await expect(pagePlate(page)).toHaveCount(0)
  await expect(dialog.locator('h1')).toHaveText(ROADRUNNER.name)
  // The card is still painted with the plate, as in the list.
  await expect(dialog.locator('.card-content .content-wrapper').first()).toHaveAttribute('style', /birds-plates\/140\.webp/)
})

// What this change moves is everything under the frame: the credit's lines, the link to the scan
// and the "Plate credits" button now stand where the frame used to reach. Each of them is hit at its
// middle on a first visit, line by line, at 1280x800, at a width between,
// and at 390x844, on the page of a plate in the lowest frame, where they have moved the most.
for (const [width, height] of [[1280, 800], [1000, 800], [390, 844]]) {
  test(`on a first visit everything under the frame of a wide plate takes a tap at its middle, ${width}px wide`,
    async ({ page, context, isMobile }) => {
      test.skip(isMobile !== width < 600, 'a phone\'s width on the phone, the others on the desktop')
      await page.setViewportSize({ width, height })
      await page.goto('./')
      await expect(tiles(page)).toHaveCount(firstPage(page))
      // A visitor who has chosen nothing is shown the plates, and nothing has opened to say so.
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await searchBox(page).fill('Lyncornis macrotis')
      await expect(tiles(page)).toHaveCount(1)
      await tiles(page).first().click()
      await expect(credit(page).locator('.credit')).toContainText('John Gerrard Keulemans')
      await frameOf(page).evaluate(frame => frame.scrollIntoView({ block: 'center', behavior: 'instant' }))
      await expect(pagePlate(page).locator('img')).toBeVisible()
      await page.evaluate(() => document.fonts.ready)
      // The frame is the lowest there is, and the bird is in it.
      const at = await lie(page)
      expect(at.inner.height / at.inner.width).toBeCloseTo(0.5, 2)
      expect(around(at, NIGHTJAR.box).left).toBeCloseTo(MARGIN * at.inner.width, 0)

      /** The parts under `root` that match, each scrolled into view, with the lines of it that a tap at their middle would miss. */
      const missed = (root: Locator, selector: string) => root.evaluate((el, parts) => {
        const found: { part: string, lines: number, missed: string[] }[] = []
        for (const part of el.querySelectorAll(parts)) {
          part.scrollIntoView({ block: 'center', behavior: 'instant' })
          const lines = [...part.getClientRects()].filter(line => line.width > 0 && line.height > 0)
          const missed = lines.map(line => {
            const x = (line.left + line.right) / 2
            const y = (line.top + line.bottom) / 2
            const hit = document.elementFromPoint(x, y)
            const on = hit && (part === hit || part.contains(hit))
            return on && x >= 0 && y >= 0 && x < innerWidth && y < innerHeight
              ? null : `${Math.round(x)},${Math.round(y)}: ${hit ? `${hit.tagName.toLowerCase()}.${hit.className}` : 'nothing'}`
          }).filter(Boolean)
          found.push({ part: part.textContent.replace(/\s+/g, ' ').trim().slice(0, 40), lines: lines.length, missed })
        }
        return found
      }, selector)
      const under = await missed(credit(page), '.credit, .source, .source a, .ground, .note, button.all')
      // Who made it, where the scan is from and the link in that line, the ground, the sentence about
      // the beak, and the button: this plate's credit has those six parts and no sentence beside its
      // ground. Its line on what this site did after the cut is none of the six. A credit that has a
      // sentence beside its ground, on an edited plate from a book, takes its taps on the Acorn
      // Woodpecker's page (plates.spec.ts).
      expect(under.length, 'the parts under the frame').toBe(6)
      expect(under.map(part => part.part)).toEqual(expect.arrayContaining(['Wikimedia Commons', 'Plate credits']))
      expect(under.filter(part => !part.lines || part.missed.length), 'parts under the frame a tap would miss').toEqual([])
      // The frame itself takes a tap at its middle too: nothing lies over the picture.
      expect(await frameOf(page).evaluate(frame => {
        frame.scrollIntoView({ block: 'center', behavior: 'instant' })
        const { left, top, width, height } = frame.getBoundingClientRect()
        return frame.contains(document.elementFromPoint(left + width / 2, top + height / 2))
      })).toBe(true)

      // The button under the frame does what it did: the list of every credit, and back.
      await credit(page).getByRole('button', { name: 'Plate credits' }).click()
      const list = page.getByRole('dialog').filter({ has: page.locator('.plate-credits') })
      await expect(list.locator('li').first()).toBeVisible()
      await list.getByRole('button', { name: 'Close' }).click()
      await expect(list).toHaveCount(0)

      // Nothing was kept.
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog')).toHaveCount(0)
      expect(await context.cookies()).toEqual([])
    })
}
