import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Browser, BrowserContext, Page } from '@playwright/test'
import { ZONE, answerOf, at, guess, openDaily, reveal, rows, wrongGuessThat } from './daily'
import { test, expect, searchBox, tiles, firstPage } from './fixtures'
import { asShownBeforeItsCredit, roomForALateCredit } from './credit-room'
import { LISTED } from './languages-today'
import { fromOwnServer } from './own-server'
import { goOnTo, resizeTo, shows } from './open-page'
import { watchThePage } from './page-watch'
import { linksOf, picturesOf } from './pdf-pictures.mjs'
import { PlateBox, STEPS, frameHeight, placing, placingBox } from '../src/app/page-plate/plate-frame'

// The larger picture of a plate on a card's page. A plate's picture is the card's picture box, 446
// by 684 pixels, and the page draws the bird's part of it up to 358 CSS pixels wide: on a phone,
// which has two or three device pixels to a CSS pixel, the bird was drawn from a third of the
// pixels the screen has. So most plates have a second file, `birds-plates/large/<id>.webp`: the
// bird's box alone, cut from the same scan with more of the scan's pixels (or, for a small scan,
// enlarged by an upscaler, which the credit then says; no plate of the pack has such a picture
// today, and the tests make some up). The page draws it on a screen with one and a half device
// pixels to a CSS pixel or more, and on no other. A plate that was edited after the cut has the
// larger picture of its edit, which the edit's tool makes; the page is told of it in the same word.
//
// What is held here, on the build: which screen is given which file, and when; that the page
// stands where it stood, to the pixel, whichever file is drawn, and that nothing moves when the
// larger file arrives; that on paper the plate is the picture the screen has, in that picture's
// place, printed from either kind of screen; that the list, the card, the puzzle and the list of
// credits ask for the card's pictures only, on a screen with three device pixels too; where
// "Upscaled for Wingsearch" is said, that it takes a tap on a first visit, and that the room held
// for a credit is enough with it; that the page of a plate that was edited after the cut does all
// of that with the larger picture of its edit, and says of the edit what it said; and that the
// service worker fetches no larger picture by itself.

const read = (path: string) => JSON.parse(readFileSync(join(__dirname, '..', path), 'utf8'))
/**
 * What the site's file of credits says of each plate: `large` is `scan`, `upscaled` or not there,
 * and `edited` is what this site did to the plate after the cut, where it did anything.
 */
const CREDITS_FILE: Record<string, { page: string, large?: 'scan' | 'upscaled', licence?: unknown, edited?: string[] }> =
  read('src/assets/data/plates.json').plates
/** Where the bird is in each card's picture: left, top, width, height. */
const BOXES: Record<string, number[]> = read('src/assets/data/plate-boxes.json').boxes
/** The records of the plates: `large.size` is the larger picture's width and height, `large.scan` the bird's in the scan. */
const RECORDS: Record<string, { bird: string, large?: { size: number[], scan: number[] } }> = read('scripts/plates/records.json').plates

const IDS = Object.keys(CREDITS_FILE).map(Number).sort((a, b) => a - b)

// The plates whose larger picture an upscaler enlarged, as the build's file of credits names them.
// The pack has none today: every enlarged picture that was made failed one of its checks. What the
// page does with one still has to hold, so while the pack has none the tests make some up: every
// plate whose scan is small enough for an upscaler (the cutter's `UPSCALE_BELOW`), whose scan is
// under no licence, which was not edited after the cut and which has a larger picture of the scan's
// own pixels is served with a credit that says `upscaled`. That word is all the page knows of an
// upscaler; the picture is the plate's own. An edited plate is never made up as one: the larger
// picture of an edit comes from the scan's own pixels, and the import refuses an upscaler's name on it.
const cutter = readFileSync(join(__dirname, '..', 'scripts/plates/cut-plate.py'), 'utf8')
const PAGE_BOX = /^PAGE_BOX = \((\d+), (\d+)\)$/m.exec(cutter).slice(1).map(Number)
const UPSCALE_BELOW = Number(/^UPSCALE_BELOW = ([\d.]+)$/m.exec(cutter)[1])
const smallScan = (id: number) => Math.max(...RECORDS[id].large.scan.map((pixels, side) => pixels / PAGE_BOX[side])) < UPSCALE_BELOW
const IN_THE_PACK = IDS.filter(id => CREDITS_FILE[id].large === 'upscaled')
const MADE_UP = IN_THE_PACK.length ? []
  : IDS.filter(id => CREDITS_FILE[id].large === 'scan' && !CREDITS_FILE[id].licence && !CREDITS_FILE[id].edited && smallScan(id))
/** What the page is told of a plate's larger picture: `scan`, `upscaled`, or nothing where the plate has none. */
const kindOf = (id: number) => MADE_UP.includes(id) ? 'upscaled' : CREDITS_FILE[id].large

const FROM_SCAN = IDS.filter(id => kindOf(id) === 'scan')
const ENLARGED = IDS.filter(id => kindOf(id) === 'upscaled')
const AS_IT_IS = IDS.filter(id => !kindOf(id))
/** The first, the middle one and the last of a list. */
const three = (ids: number[]) => [...new Set([ids[0], ids[ids.length >> 1], ids[ids.length - 1]])].filter(id => id !== undefined)
// The plates the tests open: a wide bird and a tall one of each kind, as far as the pack has them.
const wide = (ids: number[]) => [...ids].sort((a, b) => BOXES[b][2] / BOXES[b][3] - BOXES[a][2] / BOXES[a][3])
const SHOWN = [...new Set([
  ...three(wide(FROM_SCAN)), ...three(wide(ENLARGED)), ...three(wide(AS_IT_IS)),
])]


// The plates that were edited after the cut (`edited` in the credit: the words of what was done).
// Those of them with a larger picture are among FROM_SCAN and those without among AS_IT_IS, and the
// lists above reach one only by chance, so the tests of an edited plate open their own: one of
// each thing an edit does, as far as the pack has it with a larger picture, and one without.
const EDITED = IDS.filter(id => CREDITS_FILE[id].edited)
const EDITED_WITH = EDITED.filter(id => kindOf(id) === 'scan')
const EDITED_WITHOUT = EDITED.filter(id => !kindOf(id))
/** What a plate's credit says was done to it, as one word for comparing. */
const doneTo = (id: number) => CREDITS_FILE[id].edited.join()
/** The first plate of each thing an edit does that the pack has with a larger picture. */
const EDITED_SHOWN = EDITED_WITH.filter((id, at) => EDITED_WITH.findIndex(other => doneTo(other) === doneTo(id)) === at)
const EDITED_LINE = 'Edited for Wingsearch: '

const PICTURE = { width: 446, height: 684 }
const PLATE = /\/assets\/cards\/birds-plates\/(\d+)\.webp$/
const LARGER = /\/assets\/cards\/birds-plates\/large\/(\d+)\.webp$/
const UPSCALED = 'Upscaled for Wingsearch'

const pagePlate = (page: Page) => page.getByRole('dialog').locator('app-page-plate')
const frameOf = (page: Page) => pagePlate(page).locator('.frame')
const credit = (page: Page) => pagePlate(page).locator('figcaption')
const said = (page: Page) => credit(page).locator('.upscaled')

const told = new WeakSet<BrowserContext>()
/** Serves the site's file of credits with the made-up plates marked as upscaled, and changes nothing else. */
async function withMadeUp(context: BrowserContext) {
  if (!MADE_UP.length || told.has(context)) return
  told.add(context)
  await context.route(/\/assets\/data\/plates\.json$/, async route => {
    const response = await fromOwnServer(route)
    if (!response) return
    const file = await response.json()
    for (const id of MADE_UP) file.plates[id].large = 'upscaled'
    await route.fulfill({ response, json: file })
  })
}

/** A visitor who has answered the cookie question and chosen the historical plates. */
async function withPlates(context: BrowserContext, baseURL: string, language = 'en') {
  await withMadeUp(context)
  const { hostname } = new URL(baseURL)
  const cookies = { consent: 'denied', assetPack: 'plates', ...(language === 'en' ? {} : { language }) }
  await context.addCookies(Object.entries(cookies).map(([name, value]) => ({ name, value, domain: hostname, path: '/wingsearch' })))
}

/** Opens a card by its own address and waits for the credit under its plate, without bringing the plate into view. */
async function openCard(page: Page, id: number) {
  await page.goto(`card/${id}`)
  await expect(credit(page).locator('.credit')).not.toBeEmpty()
  await expect(page.getByRole('dialog').locator('.rail.links-pending')).toHaveCount(0)
  await page.evaluate(() => document.fonts.ready)
  // A page is held back until it is whole: what is measured, pressed or printed is the page that is shown.
  await expect(page.locator('.card-page.arriving')).toHaveCount(0)
  // A page that has just been opened grows to its size for a moment; what is measured is the page at rest.
  await expect.poll(() => page.locator('.card-page-panel .mat-mdc-dialog-surface').evaluate(surface =>
    ['none', 'matrix(1, 0, 0, 1, 0, 0)'].includes(getComputedStyle(surface).transform))).toBe(true)
}

/** The file the plate is drawn from, once it is drawn. */
const drawnFrom = (page: Page) => pagePlate(page).locator('img')
  .evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0 ? img.currentSrc : '').catch(() => '')

/** Brings the plate of the open card into view and waits for the picture. */
async function showPlate(page: Page) {
  await frameOf(page).evaluate(frame => frame.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await expect.poll(() => drawnFrom(page)).not.toBe('')
  await pagePlate(page).locator('img').evaluate((img: HTMLImageElement) => img.decode())
}

/** Opens a card, brings its plate into view and waits for the picture. */
async function openPlate(page: Page, id: number) {
  await openCard(page, id)
  await showPlate(page)
}

/**
 * A second screen: a window of the same site with its own number of device pixels to a CSS pixel.
 * Like every page of these tests it is refused every request that leaves the site.
 */
async function screen(browser: Browser, baseURL: string, size: { width: number, height: number }, dpr: number, isMobile: boolean) {
  const context = await browser.newContext({
    baseURL, viewport: size, deviceScaleFactor: dpr, isMobile, hasTouch: isMobile, serviceWorkers: 'block',
  })
  const origin = new URL(baseURL).origin
  await context.route(url => /^(https?|wss?):/.test(url.href) && !url.href.startsWith(origin), route => route.abort('blockedbyclient'))
  const requests: string[] = []
  context.on('request', request => requests.push(request.url()))
  await withPlates(context, baseURL)
  return { context, page: await context.newPage(), requests }
}

/**
 * Where everything of the page is: the box of every element of the sheet and of the bar, by its
 * place in the document, and the bird's box in the frame, worked out from the picture that is drawn.
 */
const everything = (page: Page, box: number[]) => page.locator('.card-page').evaluate((scroller, [left, top, width, height]) => {
  const round = (value: number) => Math.round(value * 100) / 100
  const origin = scroller.querySelector('.sheet').getBoundingClientRect()
  // An element's place among those beside it is counted without the line about an upscaled picture,
  // which is there under one of the two pictures only: what stands after it has one path either way.
  const among = (el: Element) => [...el.parentElement.children].filter(other => other === el || !other.classList.contains('upscaled'))
  const path = (el: Element): string => el === scroller ? '' : `${path(el.parentElement)}/${el.tagName.toLowerCase()}`
    + `${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : ''}`
    + `[${among(el).indexOf(el)}]`
  const plate = scroller.querySelector('app-page-plate')
  const caption = plate.querySelector('figcaption')
  const img = plate.querySelector('img')
  const boxes: Record<string, number[]> = {}
  for (const el of scroller.querySelectorAll('*')) {
    // The picture's own box is the whole picture or the bird's box, and is looked at by itself.
    if (el === img) continue
    const at = el.getBoundingClientRect()
    boxes[path(el)] = [round(at.left - origin.left), round(at.top - origin.top), round(at.width), round(at.height)]
  }
  const drawn = img.getBoundingClientRect()
  const alone = /\/large\/\d+\.webp$/.test(img.currentSrc)
  const pixel = drawn.width / 446
  const bird = alone
    ? [drawn.left, drawn.top, drawn.width, drawn.height]
    : [drawn.left + left * pixel, drawn.top + top * pixel, width * pixel, height * pixel]
  return {
    boxes,
    // Paths of what the words about an upscaled picture can move: the line itself, what follows it in
    // the credit, the credit, and everything the credit is inside of.
    line: [...caption.querySelectorAll('.upscaled, .upscaled ~ *')].map(path),
    around: (() => {
      const found = []
      for (let el: Element = caption; el && el !== scroller; el = el.parentElement) found.push(path(el))
      return found
    })(),
    bird: [bird[0] - origin.left, bird[1] - origin.top, bird[2], bird[3]],
    alone,
    page: [scroller.scrollWidth, scroller.clientWidth, document.documentElement.scrollWidth, innerWidth],
  }
}, box)

test('the pack has plates of each kind, and the tests open some of each', () => {
  expect(FROM_SCAN.length, 'plates with a larger picture from the scan').toBeGreaterThan(300)
  expect(ENLARGED.length, 'plates with an enlarged picture, in the pack or made up').toBeGreaterThan(0)
  expect(IN_THE_PACK.length && MADE_UP.length, 'plates are made up only while the pack has none').toBe(0)
  expect(AS_IT_IS.length, 'plates that keep the card\'s picture').toBeGreaterThan(0)
  expect(SHOWN.length).toBeGreaterThanOrEqual(7)
  // A larger picture is the bird's box alone: its shape is the box's, and it has more pixels than the box has in the card's picture.
  for (const id of [...FROM_SCAN, ...ENLARGED]) {
    const [width, height] = RECORDS[id].large.size
    expect(width / height / (BOXES[id][2] / BOXES[id][3]), `card ${id}: the shape of the larger picture`).toBeCloseTo(1, 1)
    expect(width, `card ${id}: the width of the larger picture`).toBeGreaterThanOrEqual(BOXES[id][2] * 1.25)
  }
})

// Which screen is given which file. Below one and a half device pixels to a CSS pixel the page asks
// for the card's picture and for nothing else, as it always did; from there up it asks for the
// larger picture, once, and only when the plate's place is in view.
for (const dpr of [1, 1.25, 1.5, 2, 3]) {
  test.describe(`a screen with ${dpr} device pixel${dpr === 1 ? '' : 's'} to a CSS pixel`, () => {
    test.use({ deviceScaleFactor: dpr })
    const dense = dpr >= 1.5

    test(dense
      ? 'is given the larger picture of a plate that has one: asked for once, when the plate comes into view'
      : 'is given the card\'s picture, and asks for no larger one', async ({ page, context, baseURL, guard, isMobile }) => {
      test.setTimeout(120_000)
      await withPlates(context, baseURL)
      expect(await page.evaluate(() => devicePixelRatio)).toBe(dpr)
      for (const id of SHOWN) {
        const larger = dense && !!kindOf(id)
        const before = guard.requests.length
        await openCard(page, id)
        // On a phone the plate is the last part of the page: until it is in view nothing is asked for it.
        if (isMobile) {
          await expect(pagePlate(page).locator('img')).toHaveCount(0)
          expect(guard.requests.slice(before).filter(url => LARGER.test(url)), `card ${id}: asked for before the plate is in view`)
            .toEqual([])
        }
        await showPlate(page)
        const picture = pagePlate(page).locator('img')
        const file = await drawnFrom(page)
        expect(file, `card ${id}: the file the plate is drawn from`)
          .toMatch(new RegExp(`/assets/cards/birds-plates/${larger ? 'large/' : ''}${id}\\.webp$`))
        const size = await picture.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])
        expect(size, `card ${id}: the picture's own size`)
          .toEqual(larger ? RECORDS[id].large.size : [PICTURE.width, PICTURE.height])
        // One `<img>` with one address, the file that is drawn: nothing in the frame offers a browser a second file to
        // take at a moment of its own, and the picture lies as that file is laid.
        await expect(picture).toHaveCount(1)
        await expect(picture).toHaveAttribute('src', new RegExp(`assets/cards/birds-plates/${larger ? 'large/' : ''}${id}\\.webp$`))
        await expect(pagePlate(page).locator('picture, source, img[srcset], img[sizes]')).toHaveCount(0)
        expect(await picture.evaluate(img => getComputedStyle(img).objectFit), `card ${id}: how the picture fills its place`)
          .toBe(larger ? 'fill' : 'cover')
        await page.waitForLoadState('networkidle')
        const asked = guard.requests.slice(before)
        expect(asked.filter(url => LARGER.test(url)), `card ${id}: requests for a larger picture`)
          .toEqual(larger ? [expect.stringMatching(new RegExp(`/large/${id}\\.webp$`))] : [])
        // The card above the plate is painted with the card's picture, asked for once.
        expect(asked.filter(url => PLATE.exec(url)?.[1] === String(id)).length, `card ${id}: requests for the card's picture`).toBe(1)
        // The words about an upscaled picture are said where that picture is drawn.
        if (larger && kindOf(id) === 'upscaled') {
          await expect(said(page)).toBeVisible()
          await expect(said(page)).toHaveText(UPSCALED)
        } else {
          await expect(said(page)).toBeHidden()
        }
      }
    })
  })
}

// The page stands where it stood. On a screen that is given the larger picture, everything of the
// page is where it is with the card's picture: the frame, the bird in it, the credit, and all that
// is around them. Both are looked at on the same screen, the second with the page as it was before
// there were larger pictures (the card's picture, laid as the card's picture is, no line about an
// upscaler), which is what the page draws on this screen once it is told that the larger picture
// did not arrive: two screens with different device pixels would also differ by
// where a browser puts a symbol of the card on its pixels, which is nothing of the plate's. The one
// thing that differs is the line "Upscaled for Wingsearch" under an upscaled picture, with what
// stands after it in the credit; where the plate has a column of its own the room held for the
// credit takes the line, and what is under the column does not move. A page holds that room where
// it had to be shown before its credit came, and these pages are laid out so (credit-room.ts): a
// page that is shown with its credit holds none under a plate that something follows
// (credits-gap.spec.ts), and what follows such a plate stands lower by the line.
for (const [width, height, dpr] of [[1280, 800, 2], [1000, 800, 1.5], [1440, 900, 3], [390, 844, 3]]) {
  test.describe(`a window ${width}x${height} with ${dpr} device pixels to a CSS pixel`, () => {
    test.use({ deviceScaleFactor: dpr })

    test('the page of a plate stands where it stood, whichever picture is drawn', async ({ page, context, baseURL, isMobile }) => {
      test.skip(isMobile !== width < 600, 'a phone\'s width on the phone, the others on the desktop')
      test.setTimeout(240_000)
      await page.setViewportSize({ width, height })
      await withPlates(context, baseURL)
      for (const id of SHOWN) {
        const kind = kindOf(id)
        await openPlate(page, id)
        await asShownBeforeItsCredit(page)
        // Read from the top of the page, both times: the bar stays at the window's top, so its place in the
        // sheet goes with how far the page is scrolled, and a credit that is a line shorter ends the page sooner.
        const fromTheTop = () => page.locator('.card-page').evaluate(scroller => {
          scroller.scrollTo(0, 0)
          return new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done())))
        })
        await fromTheTop()
        await expect(page.locator('app-card-page-bar .bar-name.shown')).toHaveCount(0)
        const is = await everything(page, BOXES[id])
        expect(is.alone, `card ${id}: the larger picture is the one drawn`).toBe(!!kind)
        // The page as it was: the card's picture, where the component lays it, and nothing said of an upscaler.
        if (kind) await pagePlate(page).locator('img').evaluate(img => { img.dispatchEvent(new Event('error')) })
        await expect.poll(() => drawnFrom(page)).toMatch(PLATE)
        await expect(said(page)).toHaveCount(0)
        await pagePlate(page).locator('img').evaluate((img: HTMLImageElement) => img.decode())
        await fromTheTop()
        const was = await everything(page, BOXES[id])
        expect(was.alone, `card ${id}: the card's picture, as before`).toBe(false)
        // The bird is where it was, to a twentieth of a pixel: a browser lays a box on 64ths of a pixel, and the
        // bird's place in the card's picture is worked out from the box of that picture, which is several times as large.
        for (const side of [0, 1, 2, 3])
          expect(Math.abs(is.bird[side] - was.bird[side]), `card ${id}: the bird's box, ${['left', 'top', 'width', 'height'][side]}`)
            .toBeLessThan(0.05)
        // Everything else is where it was, exactly; under an upscaled picture, everything but the line and what the line moves.
        const moved = kind === 'upscaled' ? new Set([...is.line, ...is.around]) : new Set<string>()
        const differ = Object.keys({ ...was.boxes, ...is.boxes })
          .filter(path => !moved.has(path) && String(was.boxes[path]) !== String(is.boxes[path]))
          .map(path => `${path}: ${was.boxes[path]} and now ${is.boxes[path]}`)
        expect(differ, `card ${id}: what is somewhere else with the larger picture`).toEqual([])
        expect(is.page, `card ${id}: nothing scrolls sideways`).toEqual(was.page)
        if (kind === 'upscaled') {
          // The line adds its own height to the credit and nothing else: what stands after it is that much lower.
          const line = is.boxes[is.line[0]]
          expect(line[3], `card ${id}: the line's height`).toBeGreaterThan(10)
          for (const path of is.line.slice(1))
            expect(is.boxes[path][1] - was.boxes[path][1], `card ${id}: ${path} is lower by the line`).toBeCloseTo(line[3] + 2, 1)
          // Where the plate has a column of its own the credit's room was held, and its box is the box it was.
          if (width >= 860) {
            const caption = is.around[0]
            expect(is.boxes[caption], `card ${id}: the credit's box in its column`).toEqual(was.boxes[caption])
            for (const path of is.around.slice(1))
              expect(is.boxes[path], `card ${id}: ${path}`).toEqual(was.boxes[path])
          }
        }
      }
    })
  })
}

// The larger picture arrives after the page is drawn, and on a slow line long after. Its place is
// the frame, which is there from the start, so nothing moves when it comes.
for (const [width, height, dpr] of [[1280, 800, 2], [390, 844, 3]]) {
  test(`nothing in a card's page moves when the larger picture arrives, ${width}x${height} with ${dpr} device pixels`, async ({
    browser, baseURL, isMobile,
  }) => {
    test.skip(isMobile !== width < 600, 'a phone\'s width on the phone, the others on the desktop')
    test.setTimeout(120_000)
    const { context, page } = await screen(browser, baseURL, { width, height }, dpr, isMobile)
    try {
      await page.addInitScript(watchThePage)
      let arrive = () => {}
      let held = 0
      await page.route(LARGER, async route => {
        held++
        await new Promise<void>(done => arrive = done)
        await route.continue()
      })
      for (const id of [...three(wide(FROM_SCAN)), ...three(wide(ENLARGED))]) {
        held = 0
        await openCard(page, id)
        await frameOf(page).evaluate(frame => frame.scrollIntoView({ block: 'center', behavior: 'instant' }))
        // The picture is in its frame and has nothing to draw yet.
        await expect(pagePlate(page).locator('img')).toHaveCount(1)
        await expect.poll(() => held).toBe(1)
        expect(await drawnFrom(page)).toBe('')
        const boxes = () => page.locator('.card-page').evaluate(scroller => [...scroller.querySelectorAll('*')].map(el => {
          const { left, top, width, height } = el.getBoundingClientRect()
          return [el.tagName, left, top, width, height].join(' ')
        }))
        const before = await boxes()

        arrive()
        await expect.poll(() => drawnFrom(page)).toMatch(LARGER)
        await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
        expect(await boxes(), `card ${id}: where everything is once the larger picture is there`).toEqual(before)
        const shifts = await page.evaluate(() => (window as unknown as { shifts: { inPage: boolean, what: string }[] }).shifts)
        expect(shifts.filter(shift => shift.inPage), `layout shifts inside the page of card ${id}`).toEqual([])
        expect(held, `card ${id}: requests for the larger picture`).toBe(1)
      }
    } finally {
      await context.close()
    }
  })
}

// A larger picture that does not arrive. A visit without a connection has the card's picture, which
// the card above is painted with, and may never have asked for the larger one: the frame would stay
// empty on exactly the screens the larger picture is for. The plate gives the larger picture up and
// is drawn from the card's picture, with the bird where it stands with the larger one, and says
// nothing of an upscaler.
for (const [width, height, dpr] of [[1280, 800, 2], [390, 844, 3]]) {
  test(`a larger picture that does not arrive leaves the plate to the card's picture, ${width}x${height} at ${dpr} device pixels`, async ({
    browser, baseURL, isMobile,
  }) => {
    test.skip(isMobile !== width < 600, 'a phone\'s width on the phone, the others on the desktop')
    test.setTimeout(120_000)
    const { context, page } = await screen(browser, baseURL, { width, height }, dpr, isMobile)
    const fromTheTop = () => page.locator('.card-page').evaluate(scroller => {
      scroller.scrollTo(0, 0)
      return new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done())))
    })
    try {
      for (const id of [wide(FROM_SCAN)[0], wide(ENLARGED)[0]]) {
        let refused = 0
        await page.route(LARGER, route => {
          refused++
          return route.abort('internetdisconnected')
        })
        await openCard(page, id)
        // With the credit's room held, as on a page that was shown before its credit came: the room takes the line of an upscaled picture.
        await asShownBeforeItsCredit(page)
        await frameOf(page).evaluate(frame => frame.scrollIntoView({ block: 'center', behavior: 'instant' }))
        await expect.poll(() => drawnFrom(page), `card ${id}: the file the plate is drawn from`)
          .toMatch(new RegExp(`/assets/cards/birds-plates/${id}\\.webp$`))
        expect(refused, `card ${id}: requests for the larger picture`).toBe(1)
        await expect(pagePlate(page).locator('img')).toHaveCount(1)
        await expect(pagePlate(page).locator('img')).toHaveAttribute('src', new RegExp(`assets/cards/birds-plates/${id}\\.webp$`))
        await expect(said(page)).toHaveCount(0)
        await pagePlate(page).locator('img').evaluate((img: HTMLImageElement) => img.decode())
        await fromTheTop()
        const without = await everything(page, BOXES[id])
        expect(without.alone, `card ${id}: the card's picture`).toBe(false)

        // The same page once the larger picture can be had: the bird is where it was, and so is everything around the plate.
        await page.unroute(LARGER)
        await openPlate(page, id)
        await asShownBeforeItsCredit(page)
        expect(await drawnFrom(page)).toMatch(LARGER)
        await fromTheTop()
        const withIt = await everything(page, BOXES[id])
        expect(withIt.alone, `card ${id}: the larger picture`).toBe(true)
        for (const side of [0, 1, 2, 3])
          expect(Math.abs(withIt.bird[side] - without.bird[side]), `card ${id}: the bird's box, side ${side}`).toBeLessThan(0.05)
        // Under an upscaled picture the credit has its line more; what the line is in is looked at where the line is tested.
        const upscaled = kindOf(id) === 'upscaled'
        const moved = new Set(upscaled ? withIt.around : [])
        const looked = (path: string) => !moved.has(path) && !(upscaled && path.includes('/figcaption'))
        const differ = Object.keys({ ...without.boxes, ...withIt.boxes })
          .filter(path => looked(path) && String(without.boxes[path]) !== String(withIt.boxes[path]))
          .map(path => `${path}: ${without.boxes[path]} and with the larger picture ${withIt.boxes[path]}`)
        expect(differ, `card ${id}: what is somewhere else without the larger picture`).toEqual([])
      }
    } finally {
      await context.close()
    }
  })
}

// On paper. A card's page that has the part about the bird itself is printed whole, on as many
// sheets as it takes, and its plate with it. Paper counts as a screen with many device pixels,
// whatever screen the page is printed from, and a browser tells a page's stylesheet of it at once
// and a picture's `<source>` when it has that file: while the page chose its file that way, a page
// printed from a screen with one device pixel had the card's picture, whole, squeezed into the
// place of the bird's box, on the first print and on every second one after it. The page keeps the
// picture it has on the screen: printed from one device pixel the plate is the card's picture
// where it lies on the screen, with no larger picture asked for, and printed from two it is the
// larger picture in the place of the bird's box, where the plate has one. The bird is on the same
// place of the same sheet either way, which is read from the printed file itself (pdf-pictures.mjs).
//
// And the plate is whole on one sheet, with its credit under it. A sheet ends where it ends, and
// on some pages that was in the middle of the plate, which was then drawn on two sheets, and on
// others between the plate and its credit. The plate's frame is not in the printed file, so it is
// worked out from where the picture lies (the page lays the picture into the frame by a rule,
// plate-frame.ts) and held to the sheet; the credit is found by its link to the scan's page. No
// room is held under the credit on paper: on a screen it is held for a credit that arrives late,
// and on paper it was empty, and made the plate with its credit too tall for what was left of a sheet.
const CARDS: { id: number, 'Scientific name': string }[] = [...read('src/assets/data/master.json'), ...read('src/assets/data/hummingbirds.json')]
const WITH_THE_BIRD: string[] = Object.keys(read('src/assets/data/bird-side/index.json').birds)
/** The cards whose page goes to paper whole and has a plate, with a larger picture or without. */
const GO_TO_PAPER = CARDS.filter(card => WITH_THE_BIRD.includes(card['Scientific name']) && IDS.includes(card.id)).map(card => card.id)
/** So many of a list at the most, spread evenly over it, its first and its last among them. */
const spread = (all: number[], most: number) => all.length <= most ? all
  : Array.from({ length: most }, (_, k) => all[Math.round(k * (all.length - 1) / (most - 1))])
/**
 * The pages that are printed here. A page is printed six times, so the pages are counted, and the count does
 * not follow the number of birds that have the part: ten whose plate has a larger picture and four whose
 * plate has none, each spread evenly over its list. What keeps a plate whole on its sheet is one rule of the
 * plate's stylesheet, the same for every page; the pages differ in where on a sheet the plate comes to lie.
 */
const ON_PAPER = [...spread(GO_TO_PAPER.filter(id => kindOf(id)), 10), ...spread(GO_TO_PAPER.filter(id => !kindOf(id)), 4)].sort((a, b) => a - b)
/** A point is three quarters of a CSS pixel, and a browser lays a picture on whole pixels of the sheet. */
const POINT = 1

test('some pages go to paper whole with a plate, and some of those plates have a larger picture', () => {
  expect(ON_PAPER.length).toBeGreaterThan(0)
  expect(ON_PAPER.filter(id => kindOf(id)).length).toBeGreaterThan(0)
})

/** Where something lies on its sheet in one print: the print, the sheet, then left, top, right and bottom in points. */
type Place = { from: string, sheet: number, box: number[] }
/** One thing on the same place of the same sheet in two prints, to a point. */
const same = (other: Place, one: Place, what: string) => {
  expect(other.sheet, `${other.from}: the sheet ${what} is on`).toBe(one.sheet)
  for (const side of [0, 1, 2, 3]) {
    const which = ['left', 'top', 'right', 'bottom'][side]
    expect(Math.abs(other.box[side] - one.box[side]), `${other.from}: ${what}'s ${which} on the sheet, against ${one.from}`)
      .toBeLessThan(POINT)
  }
}
/**
 * The bird of one page in its six prints, the three from the screen with two device pixels first, and how far
 * under the top of its sheet the plate's frame begins in each: the bird is on the same place of the same sheet in
 * every print, to a point (a browser lays a picture on whole pixels of the sheet, three quarters of a point each).
 *
 * One kind of plate can lie on another sheet from the two screens, and is held to that: a plate that is served
 * here as upscaled has a line more in its credit on the screen that is given the larger picture ("Upscaled for
 * Wingsearch"), and the plate with its credit is one thing that no sheet ends in. Where that line is what no
 * longer fits into what is left of a sheet, the two begin the next sheet. The three prints from one screen are
 * then on one place of one sheet, as always; from the screen with the line the plate begins the sheet after the
 * other screen's, and the bird is as far from the sheet's sides and as large there.
 * (The Purple Finch's page, card 591, is such a page: its plate is the 401 by 531 pixels of a small scan, which
 * these tests serve as upscaled, and from two device pixels its plate begins the fourth sheet where from one it
 * stands on the third.)
 */
const heldOnPaper = (upscaled: boolean, birds: Place[], frameTops: number[]) => {
  const [first, ...others] = birds
  /** The first print from the screen with one device pixel: the three before it are from the screen with two. */
  const plain = birds[3]
  const aLineMore = upscaled && first.sheet !== plain.sheet
  if (!aLineMore) {
    for (const other of others)
      same(other, first, 'the bird')
    return
  }
  for (const other of birds.slice(1, 3))
    same(other, first, 'the bird')
  for (const other of birds.slice(4))
    same(other, plain, 'the bird')
  expect(first.sheet, `${first.from}: with a line more in its credit the plate begins the sheet after the other screen's`)
    .toBe(plain.sheet + 1)
  // It begins that sheet: its frame stands at the sheet's top, under no more than the sheet's own margin.
  expect(frameTops[0], `${first.from}: how far under the top of its sheet the frame begins, in points`).toBeLessThan(72)
  expect(frameTops[3], `${plain.from}: the frame is further down its sheet than a frame that begins one`)
    .toBeGreaterThan(frameTops[0])
  for (const side of [0, 2]) {
    const which = side ? 'right' : 'left'
    expect(Math.abs(first.box[side] - plain.box[side]), `${first.from}: the bird's ${which} on the sheet, against ${plain.from}`)
      .toBeLessThan(POINT)
  }
  const high = (place: Place) => place.box[3] - place.box[1]
  expect(Math.abs(high(first) - high(plain)), `${first.from}: the bird's height on the sheet, against ${plain.from}`)
    .toBeLessThan(POINT)
}

// Which pages are printed follows the list of the birds that have the part, so no printed page need be one whose
// plate begins the next sheet from the screen with the line. The rule is therefore tried on made-up places too:
// the six prints of a page whose bird is 200 by 250 points, by the sheet and the top of the bird in each.
test('the six prints of a page are held to one place, and only a plate that is served as upscaled may begin the next sheet', () => {
  /** Six prints, the three from two device pixels first: the sheet and the bird's top in each, then its left and its height. */
  const prints = (sheets: number[], tops: number[], lefts = [100, 100, 100, 100, 100, 100], high = [250, 250, 250, 250, 250, 250]) =>
    sheets.map((sheet, k): Place => ({
      from: `print ${k % 3 + 1} from ${k < 3 ? 2 : 1} device pixel(s)`,
      sheet,
      box: [lefts[k], tops[k], lefts[k] + 200, tops[k] + high[k]],
    }))
  const refused = (upscaled: boolean, places: Place[], frameTops: number[], why: RegExp) =>
    expect(() => heldOnPaper(upscaled, places, frameTops)).toThrow(why)
  // On one place of one sheet in all six: so it is for every plate.
  const onePlace = prints([3, 3, 3, 3, 3, 3], [400, 400, 400, 400, 400, 400])
  const oneFrame = [187, 187, 187, 187, 187, 187]
  heldOnPaper(false, onePlace, oneFrame)
  heldOnPaper(true, onePlace, oneFrame)
  // From the screen with the line at the top of the next sheet, from the other where it stood: so it may be for a
  // plate that is served as upscaled, and for no other.
  const fromTheTop = [60, 60, 60, 400, 400, 400]
  const nextSheet = prints([4, 4, 4, 3, 3, 3], fromTheTop)
  const frames = [35, 35, 35, 187, 187, 187]
  heldOnPaper(true, nextSheet, frames)
  refused(false, nextSheet, frames, /print 1 from 1 device pixel\(s\): the sheet the bird is on/)
  // And each thing such a plate is held to can fail: two sheets on, the sheet before, a frame that does not begin
  // its sheet, a frame that is higher on the other screen's sheet, a print of one screen that lies elsewhere,
  // a bird further to the side, and a bird of another height.
  refused(true, prints([5, 5, 5, 3, 3, 3], fromTheTop), frames, /the plate begins the sheet after the other screen's/)
  refused(true, prints([2, 2, 2, 3, 3, 3], fromTheTop), frames, /the plate begins the sheet after the other screen's/)
  refused(true, nextSheet, [300, 300, 300, 187, 187, 187], /how far under the top of its sheet the frame begins/)
  refused(true, nextSheet, [35, 35, 35, 20, 20, 20], /the frame is further down its sheet than a frame that begins one/)
  refused(true, prints([4, 4, 5, 3, 3, 3], fromTheTop), frames, /print 3 from 2 device pixel\(s\): the sheet the bird is on/)
  refused(true, prints([4, 4, 4, 3, 3, 3], [60, 60, 60, 400, 400, 420]), frames, /print 3 from 1 device pixel\(s\): the bird's top on the sheet/)
  refused(true, prints([4, 4, 4, 3, 3, 3], fromTheTop, [130, 130, 130, 100, 100, 100]), frames, /the bird's left on the sheet/)
  refused(true, prints([4, 4, 4, 3, 3, 3], fromTheTop, undefined, [240, 240, 240, 250, 250, 250]), frames, /the bird's height on the sheet/)
  // One place in all six is held as closely for a plate that is not served as upscaled.
  const aside = prints([3, 3, 3, 3, 3, 3], [400, 400, 400, 400, 402, 400])
  refused(false, aside, oneFrame, /print 2 from 1 device pixel\(s\): the bird's top on the sheet/)
})

for (const id of ON_PAPER) {
  const title = `on paper the plate of card ${id} is whole on one sheet with its credit, and is the picture the screen has`
  test(`${title}, printed from one device pixel and from two`, async ({
    browser, baseURL, isMobile,
  }) => {
    test.skip(isMobile, 'printed from a window on a desk')
    test.setTimeout(120_000)
    const box = BOXES[id] as unknown as PlateBox
    const [left, top, width, height] = box
    const tall = frameHeight(box)
    /** The plate's larger picture, as wide and as tall as its file is; nothing for a plate that has none. */
    const large = kindOf(id) ? RECORDS[id].large.size : null
    const sameSize = (picture: { width: number, height: number }, [wide, high]: number[]) =>
      picture.width === wide && picture.height === high
    /** Where the bird lies on its sheet in each print: the sheet, then left, top, right and bottom in points. */
    const birds: Place[] = []
    /** How far under the top of its sheet the plate's frame begins in each print, in points. */
    const frameTops: number[] = []
    /** Where the card at the top of the page is painted with the card's picture, which every print has. */
    const cards: Place[] = []
    for (const dpr of [2, 1]) {
      const { context, page, requests } = await screen(browser, baseURL, { width: 1280, height: 800 }, dpr, false)
      /** Whether this screen is given the plate's larger picture. */
      const dense = dpr === 2 && !!large
      try {
        await openPlate(page, id)
        // The part that sends the page to paper whole.
        await expect(page.getByRole('dialog').locator('app-bird-side')).toHaveCount(1)
        const onScreen = await pagePlate(page).locator('img').evaluate(img => [img.getAttribute('src'), img.getAttribute('style')])
        expect(await drawnFrom(page), `card ${id}: the file on a screen with ${dpr} device pixel(s)`).toMatch(dense ? LARGER : PLATE)
        // The first print and the ones after it: a browser that has a file by the second print drew another picture then.
        for (const print of [1, 2, 3]) {
          const from = `card ${id}, print ${print} from ${dpr} device pixel${dpr === 1 ? '' : 's'}`
          const pdf = await page.pdf({ printBackground: true })
          const pictures = picturesOf(pdf)
          const larger = large ? pictures.filter(picture => sameSize(picture, large)) : []
          const whole = pictures.filter(picture => sameSize(picture, [PICTURE.width, PICTURE.height]))
          // The card's picture is on the card at the top of the page in every print, and is the narrower of the two where it is the plate too.
          const wide = (picture: { box: number[] }) => picture.box[2] - picture.box[0]
          const card = [...whole].sort((a, b) => wide(a) - wide(b))[0]
          expect(card, `${from}: the card at the top of the page`).toBeTruthy()
          cards.push({ from, sheet: card.sheet, box: card.box })
          let plate: typeof card
          let placed: { left: number, top: number, width: number, height: number }
          if (dense) {
            // The larger picture, once: a plate that lay across the end of a sheet was drawn on both sheets.
            expect(larger.length, `${from}: the larger picture on paper, once and so on one sheet`).toBe(1)
            expect(whole.length, `${from}: the card's picture on paper, on the card and nowhere else`).toBe(1)
            plate = larger[0]
            placed = placingBox(box, tall)
            birds.push({ from, sheet: plate.sheet, box: plate.box })
          } else {
            // The card's picture twice, on the card and as the plate, each once, and no larger picture.
            expect(larger, `${from}: a larger picture on paper`).toEqual([])
            expect(whole.length, `${from}: the card's picture on paper, on the card and once as the plate, so on one sheet`).toBe(2)
            plate = whole.find(picture => picture !== card)
            placed = placing(box, tall)
            // The plate's picture is whole and in its own shape, and the bird is the box of its drawn pixels.
            const pixel = [(plate.box[2] - plate.box[0]) / PICTURE.width, (plate.box[3] - plate.box[1]) / PICTURE.height]
            expect(pixel[0] / pixel[1], `${from}: the plate's picture is not pulled out of shape`).toBeCloseTo(1, 2)
            birds.push({
              from,
              sheet: plate.sheet,
              box: [
                plate.box[0] + left * pixel[0], plate.box[1] + top * pixel[1],
                plate.box[0] + (left + width) * pixel[0], plate.box[1] + (top + height) * pixel[1],
              ],
            })
          }
          // The frame, from where the picture lies in it: whole on its sheet, from its upper edge to its lower one.
          const frameWide = (plate.box[2] - plate.box[0]) / (placed.width / 100)
          const frameTall = (plate.box[3] - plate.box[1]) / (placed.height / 100)
          expect(frameTall / frameWide, `${from}: the frame's shape, worked out from its picture`).toBeCloseTo(tall / STEPS, 1)
          const frame = { top: plate.box[1] - placed.top / 100 * frameTall, left: plate.box[0] - placed.left / 100 * frameWide }
          expect(frame.top, `${from}: the frame's upper edge on its sheet, in points`).toBeGreaterThan(-POINT)
          frameTops.push(frame.top)
          expect(frame.top + frameTall, `${from}: the frame's lower edge on its sheet, in points`).toBeLessThan(plate.paper[1] + POINT)
          // The credit, by its link to the scan's page: on the plate's sheet, under the frame and no wider than it.
          const under = (link: { box: number[] }) => link.box[1] > frame.top + frameTall - POINT
            && link.box[0] > frame.left - POINT && link.box[2] < frame.left + frameWide + POINT
          const credit = linksOf(pdf).filter(link => link.to === CREDITS_FILE[id].page && link.sheet === plate.sheet && under(link))
          expect(credit.length, `${from}: the credit's link to the scan's page, under the plate on the plate's sheet`).toBeGreaterThan(0)
          for (const link of credit)
            expect(link.box[3], `${from}: the lower edge of the credit's link on its sheet, in points`).toBeLessThan(plate.paper[1] + POINT)
        }
        // The page on the screen is as it was before it went to paper: the same file, laid the same.
        expect(await pagePlate(page).locator('img').evaluate(img => [img.getAttribute('src'), img.getAttribute('style')])).toEqual(onScreen)
        expect(requests.filter(url => LARGER.test(url)).length, `card ${id}: requests for a larger picture from ${dpr} device pixel(s)`)
          .toBe(dense ? 1 : 0)
        // What says it: the plate with its credit is one thing that no sheet ends in, and on paper
        // the room that a screen holds under the credit is not held. A screen holds it on a page that
        // had to be shown before its credit came, which the page is told to be for this look.
        const figure = pagePlate(page).locator('figure')
        expect(await figure.evaluate(whole => getComputedStyle(whole).breakInside), `card ${id}: the plate with its credit`).toBe('avoid')
        await asShownBeforeItsCredit(page)
        const room = () => figure.locator('figcaption').evaluate(caption => getComputedStyle(caption).minHeight)
        expect(await room(), `card ${id}: the room held under the credit on a screen where the plate has a column`).not.toBe('0px')
        await page.emulateMedia({ media: 'print' })
        expect(await room(), `card ${id}: the room held under the credit on paper`).toBe('0px')
      } finally {
        await context.close()
      }
    }
    // The bird has the shape of its box, and is on the same place of the same sheet in every print; a plate that
    // is served here as upscaled may begin the next sheet from the screen with its larger picture (the rule above).
    const [first] = birds
    expect(birds.length).toBe(6)
    expect(frameTops.length).toBe(6)
    const bird = first.box
    expect((bird[2] - bird[0]) / (bird[3] - bird[1]) / (width / height), `${first.from}: the bird's shape`).toBeCloseTo(1, 1)
    expect(bird[2] - bird[0], `${first.from}: the bird's width on the sheet, in points`).toBeGreaterThan(100)
    heldOnPaper(kindOf(id) === 'upscaled', birds, frameTops)
    // And so is the card at the top of the page.
    for (const other of cards.slice(1))
      same(other, cards[0], 'the card')
  })
}

// A screen can change under an open page: the window is zoomed past one and a half, or moved to
// another monitor. The plate follows it, and never draws one file in the other's place. The test
// changes the device pixels through the browser's debugging interface. That alone tells no media
// query list of the change, as a zoom does, so the window is made a pixel narrower and wide again
// after it, and then the lists are told. A real zoom and a second monitor were not tried.
test('a screen whose device pixels change under an open page: the plate follows, each file in its own place', async ({
  browser, baseURL, isMobile,
}) => {
  test.skip(isMobile, 'a window on a desk')
  const id = FROM_SCAN[FROM_SCAN.length >> 1]
  const size = { width: 1280, height: 800 }
  const { context, page, requests } = await screen(browser, baseURL, size, 1, false)
  try {
    await openPlate(page, id)
    const session = await context.newCDPSession(page)
    const turnTo = async (dpr: number) => {
      for (const width of [size.width, size.width - 1, size.width])
        await session.send('Emulation.setDeviceMetricsOverride', { ...size, width, deviceScaleFactor: dpr, mobile: false })
      await expect.poll(() => page.evaluate(() => devicePixelRatio)).toBe(dpr)
    }
    /** The one picture the plate draws, from the file and in the way that are expected; answers with the bird's box. */
    const drawn = async (file: RegExp, fit: string, when: string) => {
      await expect.poll(() => drawnFrom(page), `${when}: the file`).toMatch(file)
      await expect(pagePlate(page).locator('img'), `${when}: one picture`).toHaveCount(1)
      await expect(pagePlate(page).locator('img'), `${when}: how the picture fills its place`).toHaveCSS('object-fit', fit)
      return (await everything(page, BOXES[id])).bird
    }
    const first = await drawn(PLATE, 'cover', 'opened with one device pixel')
    expect(requests.filter(url => LARGER.test(url)), 'requests for a larger picture with one device pixel').toEqual([])
    for (const [dpr, file, fit] of [[2, LARGER, 'fill'], [1, PLATE, 'cover'], [2, LARGER, 'fill']] as const) {
      await turnTo(dpr)
      const bird = await drawn(file, fit, `changed to ${dpr} device pixel${dpr === 1 ? '' : 's'}`)
      for (const side of [0, 1, 2, 3])
        expect(Math.abs(bird[side] - first[side]), `at ${dpr}: the bird's box, ${['left', 'top', 'width', 'height'][side]}`)
          .toBeLessThan(0.05)
    }
    expect(requests.filter(url => LARGER.test(url)).map(url => LARGER.exec(url)[1]), 'the larger pictures that were asked for')
      .toContain(String(id))
    expect(new Set(requests.filter(url => LARGER.test(url))).size, 'larger pictures of other plates').toBe(1)
  } finally {
    await context.close()
  }
})

// A plate that was edited after the cut. Its card shows the edit's picture, and so does its page:
// the larger picture of such a plate is that edit at the page's size, made by the edit's tool from
// the same scan, operations and masks (scripts/plates/style), where the cutter's cut-out alone
// would be the plate before its edit. The page knows nothing of that, and is told of the picture in
// the word it is told of any other. So what is held here is that the page of an edited plate does
// what the page of any plate does, on plates that the lists above reach only by chance.
test('the pack has edited plates with a larger picture and without, and the tests open some of each', () => {
  expect(EDITED.length, 'plates that were edited after the cut').toBeGreaterThan(100)
  expect(EDITED_WITH.length, 'edited plates with a larger picture').toBeGreaterThan(0)
  expect(EDITED_WITHOUT.length, 'edited plates that keep the card\'s picture').toBeGreaterThan(0)
  expect(EDITED_SHOWN.length, 'kinds of edit with a larger picture').toBeGreaterThanOrEqual(2)
  // No edited plate is made up as an upscaler's, and none is one in the pack.
  expect(EDITED.filter(id => kindOf(id) === 'upscaled')).toEqual([])
})

for (const dpr of [1, 3]) {
  test.describe(`a plate that was edited after the cut, on a phone with ${dpr} device pixel${dpr === 1 ? '' : 's'} to a CSS pixel`, () => {
    test.use({ deviceScaleFactor: dpr })
    const dense = dpr >= 1.5

    test(dense
      ? 'is drawn from the larger picture of its edit: asked for once, when the plate comes into view'
      : 'is drawn from the card\'s picture, and no larger one is asked for', async ({ page, context, baseURL, guard, isMobile }) => {
      test.skip(!isMobile, 'a phone\'s width on the phone')
      test.setTimeout(120_000)
      await withPlates(context, baseURL)
      for (const id of EDITED_SHOWN) {
        const before = guard.requests.length
        await openCard(page, id)
        expect(await page.evaluate(() => [innerWidth, innerHeight, devicePixelRatio]), 'the screen').toEqual([390, 844, dpr])
        // The plate is the last part of a phone's page, or stands before the part about the bird: nothing is asked for it yet.
        await expect(pagePlate(page).locator('img')).toHaveCount(0)
        expect(guard.requests.slice(before).filter(url => LARGER.test(url)), `card ${id}: asked for before the plate is in view`).toEqual([])
        await showPlate(page)
        const picture = pagePlate(page).locator('img')
        await expect(picture).toHaveCount(1)
        expect(await drawnFrom(page), `card ${id}: the file the plate is drawn from`)
          .toMatch(new RegExp(`/assets/cards/birds-plates/${dense ? 'large/' : ''}${id}\\.webp$`))
        expect(await picture.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight]), `card ${id}: the picture's own size`)
          .toEqual(dense ? RECORDS[id].large.size : [PICTURE.width, PICTURE.height])
        await page.waitForLoadState('networkidle')
        const asked = guard.requests.slice(before)
        expect(asked.filter(url => LARGER.test(url)), `card ${id}: requests for a larger picture`)
          .toEqual(dense ? [expect.stringMatching(new RegExp(`/large/${id}\\.webp$`))] : [])
        expect(asked.filter(url => PLATE.exec(url)?.[1] === String(id)).length, `card ${id}: requests for the card's picture`).toBe(1)
        // The credit says what was edited, as it did, and nothing of an upscaler.
        await expect(credit(page).locator('.edited')).toHaveText(`${EDITED_LINE}${CREDITS_FILE[id].edited.join(', ')}`)
        await expect(said(page)).toHaveCount(0)
      }
    })

    test('that has no larger picture is drawn from the card\'s picture', async ({ page, context, baseURL, guard, isMobile }) => {
      test.skip(!isMobile, 'a phone\'s width on the phone')
      await withPlates(context, baseURL)
      const id = EDITED_WITHOUT[0]
      const before = guard.requests.length
      await openPlate(page, id)
      expect(await drawnFrom(page), `card ${id}: the file the plate is drawn from`).toMatch(new RegExp(`/assets/cards/birds-plates/${id}\\.webp$`))
      await expect(pagePlate(page).locator('img')).toHaveCSS('object-fit', 'cover')
      await page.waitForLoadState('networkidle')
      expect(guard.requests.slice(before).filter(url => LARGER.test(url)), `card ${id}: requests for a larger picture`).toEqual([])
      await expect(credit(page).locator('.edited')).toHaveText(`${EDITED_LINE}${CREDITS_FILE[id].edited.join(', ')}`)
    })
  })
}

// The bird of an edited plate stands where it stood, its credit says the same to the word, and nothing
// moves when the larger picture arrives: on a phone with three device pixels, with the larger picture
// held back and then let go, and then with the card's picture in its place, as the page drew the plate
// before it had a larger picture.
test('the larger picture of an edited plate: nothing moves when it arrives, the bird is where the card\'s picture has it, and the credit is the same to the word', async ({
  browser, baseURL, isMobile,
}) => {
  test.skip(!isMobile, 'a phone\'s width on the phone')
  test.setTimeout(120_000)
  const { context, page } = await screen(browser, baseURL, { width: 390, height: 844 }, 3, true)
  try {
    await page.addInitScript(watchThePage)
    let arrive = () => {}
    let held = 0
    await page.route(LARGER, async route => {
      held++
      await new Promise<void>(done => arrive = done)
      await route.continue()
    })
    const fromTheTop = () => page.locator('.card-page').evaluate(scroller => {
      scroller.scrollTo(0, 0)
      return new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done())))
    })
    for (const id of EDITED_SHOWN) {
      held = 0
      await openCard(page, id)
      await frameOf(page).evaluate(frame => frame.scrollIntoView({ block: 'center', behavior: 'instant' }))
      await expect(pagePlate(page).locator('img')).toHaveCount(1)
      await expect.poll(() => held).toBe(1)
      expect(await drawnFrom(page)).toBe('')
      const boxes = () => page.locator('.card-page').evaluate(scroller => [...scroller.querySelectorAll('*')].map(el => {
        const { left, top, width, height } = el.getBoundingClientRect()
        return [el.tagName, left, top, width, height].join(' ')
      }))
      const before = await boxes()
      arrive()
      await expect.poll(() => drawnFrom(page)).toMatch(LARGER)
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
      expect(await boxes(), `card ${id}: where everything is once the larger picture is there`).toEqual(before)
      const shifts = await page.evaluate(() => (window as unknown as { shifts: { inPage: boolean, what: string }[] }).shifts)
      expect(shifts.filter(shift => shift.inPage), `layout shifts inside the page of card ${id}`).toEqual([])
      expect(held, `card ${id}: requests for the larger picture`).toBe(1)

      // With the larger picture, and then as the page drew the plate before there was one.
      await pagePlate(page).locator('img').evaluate((img: HTMLImageElement) => img.decode())
      await fromTheTop()
      const is = await everything(page, BOXES[id])
      const words = await credit(page).innerText()
      expect(is.alone, `card ${id}: the larger picture is the one drawn`).toBe(true)
      await pagePlate(page).locator('img').evaluate(img => { img.dispatchEvent(new Event('error')) })
      await expect.poll(() => drawnFrom(page)).toMatch(PLATE)
      await pagePlate(page).locator('img').evaluate((img: HTMLImageElement) => img.decode())
      await fromTheTop()
      const was = await everything(page, BOXES[id])
      expect(was.alone, `card ${id}: the card's picture, as before`).toBe(false)
      for (const side of [0, 1, 2, 3])
        expect(Math.abs(is.bird[side] - was.bird[side]), `card ${id}: the bird's box, ${['left', 'top', 'width', 'height'][side]}`)
          .toBeLessThan(0.05)
      const differ = Object.keys({ ...was.boxes, ...is.boxes })
        .filter(path => String(was.boxes[path]) !== String(is.boxes[path]))
        .map(path => `${path}: ${was.boxes[path]} and now ${is.boxes[path]}`)
      expect(differ, `card ${id}: what is somewhere else with the larger picture`).toEqual([])
      expect(await credit(page).innerText(), `card ${id}: the credit under either picture`).toBe(words)
      expect(words, `card ${id}: the credit`).toContain(`${EDITED_LINE}${CREDITS_FILE[id].edited.join(', ')}`)
      expect(words, `card ${id}: the credit`).not.toContain(UPSCALED)
    }
  } finally {
    await context.close()
  }
})

// Only a card's page has a larger picture. Everything else that shows a plate shows the card's
// picture, on a screen with three device pixels as on any other: the tiles of the list, the card
// on its page and the list of credits.
test.describe('with three device pixels to a CSS pixel', () => {
  test.use({ deviceScaleFactor: 3 })

  test('the list, the card on its page and the list of credits ask for the card\'s pictures only', async ({
    page, context, baseURL, guard,
  }) => {
    await withPlates(context, baseURL)
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await expect(tiles(page).nth(35)).toBeVisible()
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await expect(tiles(page).nth(53)).toBeVisible()
    await page.waitForLoadState('networkidle')
    // The tiles that have a plate are painted with it.
    const painted = await tiles(page).locator('.content-wrapper')
      .evaluateAll(cards => cards.map(card => /birds-plates\/(large\/)?\d+\.webp/.exec(card.getAttribute('style') || '')?.[0]).filter(Boolean))
    expect(painted.length, 'tiles painted with a plate').toBeGreaterThan(10)
    expect(painted.filter(address => address.includes('large/'))).toEqual([])
    expect(guard.requests.filter(url => PLATE.test(url)).length).toBeGreaterThan(10)
    expect(guard.requests.filter(url => LARGER.test(url)), 'larger pictures asked for by the list').toEqual([])

    // The list of credits, from the footer's line about the pictures: under a list of one card, where the footer is in reach.
    await page.evaluate(() => window.scrollTo(0, 0))
    await searchBox(page).fill('Papasula abbotti')
    await expect(tiles(page)).toHaveCount(1)
    await page.locator('footer').getByRole('button', { name: 'Plate credits' }).click()
    const list = page.getByRole('dialog').filter({ has: page.locator('.plate-credits') })
    await expect(list.locator('li')).toHaveCount(IDS.length)
    // The list says of every upscaled picture that it is one, on any screen, and of no other.
    await expect(list.locator('li .upscaled')).toHaveCount(ENLARGED.length)
    await expect(list.locator('li .upscaled').first()).toHaveText(UPSCALED)
    await page.waitForLoadState('networkidle')
    expect(guard.requests.filter(url => LARGER.test(url)), 'larger pictures asked for by the list of credits').toEqual([])
    await list.getByRole('button', { name: 'Close' }).click()
    await expect(list).toHaveCount(0)

    // The card on a card's page, with the plate under it out of view: the card's picture.
    await page.setViewportSize({ width: 390, height: 844 })
    const id = ENLARGED[0]
    await openCard(page, id)
    const art = page.getByRole('dialog').locator('.card-content .content-wrapper').first()
    await expect(art).toHaveAttribute('style', new RegExp(`assets/cards/birds-plates/${id}\\.webp`))
    await page.waitForLoadState('networkidle')
    await expect(pagePlate(page).locator('img')).toHaveCount(0)
    expect(guard.requests.filter(url => LARGER.test(url)), 'larger pictures asked for by the card').toEqual([])
  })

  // The puzzle draws a bird in the visitor's chosen display beside a guess and in the reveal. On a
  // day whose bird has a larger picture, played with a guess that has one too, it asks for none.
  test.describe('the daily puzzle', () => {
    test.use(ZONE)
    const large = (bird: { id: number }) => !!CREDITS_FILE[bird.id]?.large
    const DAY = Array.from({ length: 60 }, (_, index) => index + 1).find(number => large(answerOf(number)))

    test('shows the card\'s pictures beside the guesses and in the reveal, and asks for no larger one', async ({
      page, context, baseURL, guard,
    }) => {
      expect(DAY, 'a day of the first sixty whose bird has a larger picture').toBeGreaterThan(0)
      const bird = answerOf(DAY)
      await withPlates(context, baseURL)
      await openDaily(page, at(DAY))
      await guess(page, wrongGuessThat(large, DAY))
      await guess(page, bird['Common name'])
      await expect(reveal(page).locator('.result')).toHaveText('Solved in 2!')
      // The reveal is the bird's card as the list draws it: painted with the card's picture, as a tile is.
      const painted = reveal(page).locator('.card app-bird-card .content-wrapper')
      await expect(painted).toHaveCount(1)
      await expect.poll(() => painted.evaluate(wrapper => getComputedStyle(wrapper).backgroundImage))
        .toMatch(new RegExp(`/assets/cards/birds-plates/${bird.id}\\.webp"\\)$`))
      const thumbs = await rows(page).locator('img.thumb')
        .evaluateAll((pictures: HTMLImageElement[]) => pictures.map(thumb => thumb.currentSrc))
      expect(thumbs.length).toBe(2)
      for (const thumb of thumbs) expect(thumb).toMatch(PLATE)
      await page.waitForLoadState('networkidle')
      expect(guard.requests.filter(url => LARGER.test(url)), 'larger pictures asked for by the puzzle').toEqual([])
    })
  })
})

// "Upscaled for Wingsearch" is a line the credit of some plates gains. The line is hit at its middle
// on a first visit, with what stands around it, at 1280x800, at a width between,
// and at 390x844.
for (const [width, height] of [[1280, 800], [1000, 800], [390, 844]]) {
  test.describe(`on a first visit, ${width}px wide`, () => {
    test.use({ deviceScaleFactor: width < 600 ? 3 : 2 })

    test('the line about an upscaled picture and everything else of the credit take a tap at their middle', async ({
      page, context, isMobile,
    }) => {
      test.skip(isMobile !== width < 600, 'a phone\'s width on the phone, the others on the desktop')
      const id = ENLARGED[0]
      await withMadeUp(context)
      await page.setViewportSize({ width, height })
      await page.goto('./')
      await expect(tiles(page)).toHaveCount(firstPage(page))
      // A visitor who has chosen nothing is shown the plates, and nothing has opened to say so.
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await searchBox(page).fill(RECORDS[id].bird)
      const tile = tiles(page).filter({ has: page.locator(`[style*="birds-plates/${id}.webp"]`) })
      await expect(tile).toHaveCount(1)
      await tile.click()
      await expect(credit(page).locator('.credit')).not.toBeEmpty()
      await frameOf(page).evaluate(frame => frame.scrollIntoView({ block: 'center', behavior: 'instant' }))
      await expect.poll(() => drawnFrom(page)).toMatch(LARGER)
      await page.evaluate(() => document.fonts.ready)
      await expect(said(page)).toHaveText(UPSCALED)
      // A page is held back until it is whole, and what is not shown takes no tap.
      await expect(page.locator('.card-page.arriving')).toHaveCount(0)

      const under = await credit(page).evaluate(caption => {
        const found: { part: string, lines: number, missed: string[] }[] = []
        for (const part of caption.querySelectorAll('.credit, .source, .source a, .ground, .note, .upscaled, button.all')) {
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
      })
      expect(under.map(part => part.part)).toEqual(expect.arrayContaining([UPSCALED, 'Plate credits']))
      expect(under.filter(part => !part.lines || part.missed.length), 'parts of the credit a tap would miss').toEqual([])
      // The line stands after the credit's own words and before the way to the list, on a line of its own.
      const order = await credit(page).evaluate(caption => [...caption.children].map(line => line.className).slice(-2))
      expect(order).toEqual(['upscaled', 'all'])
      const lines = await credit(page).evaluate(caption => [...caption.children].slice(-3).map(line => {
        const { top, bottom } = line.getBoundingClientRect()
        return [top, bottom]
      }))
      expect(lines[1][0], 'the line begins under what stands before it').toBeGreaterThanOrEqual(lines[0][1])
      expect(lines[2][0], 'the button begins under the line').toBeGreaterThanOrEqual(lines[1][1])

      // The button under it does what it did.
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
  })
}

// Where the plate has a column of its own the page holds the room of the longest credit, so that
// nothing under the column moves when the credit arrives. A credit with the line about an upscaled
// picture is one line longer on the screens that show it, and has to fit that room too: every
// upscaled plate in English, and in every other language the three whose English credit is tallest,
// in the plate's column, at the least window that has it and at a wide one.
//
// Which plates a language opens is found by the English pass, so a language cannot be a test of its
// own: a test is the English pass and then some of the languages, four at the most, so that a language
// more makes no test longer than that. The English pass is the larger part of such a test, and every
// test makes it, so fewer languages a test make the tests little shorter and their sum longer.
// A language is one load: its first card by the card's address,
// each next one inside the open page, the way Back and Forward go on to it, and the other column in
// the same page with the window made the other size (open-page.ts says why those are the same looks
// as a load for each).
const COLUMNS = [[860, 800, 320], [1424, 900, 320]]
// The site's languages without English, in the order of the list (i18n/languages.json).
const OTHER_LANGUAGES = LISTED.map(language => language.code).filter(code => code !== 'en')
const LANGUAGES_A_TEST = 4
test.describe('a window with two device pixels to a CSS pixel', () => {
  test.use({ deviceScaleFactor: 2 })

  for (let first = 0; first < OTHER_LANGUAGES.length; first += LANGUAGES_A_TEST) {
    const languages = OTHER_LANGUAGES.slice(first, first + LANGUAGES_A_TEST)
    const enough = 'the room held for a credit is enough for the credits that say "Upscaled for Wingsearch"'
    test(`${enough}, in the plate's column at 860px and at 1424px of window (English, then ${languages.join(', ')})`, async ({
      page, context, baseURL, isMobile,
    }) => {
      test.skip(isMobile, 'a wide screen: on a phone the plate is the last part of the page')
      // 5 s for each language's one load and a second a look, which is a card in a column. On 7 Dec 2026 a test
      // took 18 to 22 s on a busy machine, about 13 s of them the English pass (with six languages a test, 23 to
      // 26 s). The two tests these came from loaded a page for every look and took 85 s each on that machine and
      // 156 to 168 s in the workflow, 1.8 to 2 times as long.
      test.setTimeout((1 + languages.length) * 5_000 + (ENLARGED.length + languages.length * 3) * COLUMNS.length * 1_000)
      const found: string[] = []
      /** The page of a card in a language: the first of the language by a load, each next one inside the open page. */
      let open = 0
      const show = async (id: number, language: string) => {
        if (!open) {
          await page.goto(`card/${id}`)
          // The language's file arrives after the page is drawn, and the page says the language once its words are in.
          await expect(page.locator('html')).toHaveAttribute('lang', language)
          await shows(page, id, { plate: true })
        } else if (open !== id) await goOnTo(page, id, { plate: true })
        open = id
        await expect(said(page)).toBeVisible()
      }
      /** The credit of the open card in the window as it is, held to its room. */
      let window = 0
      const look = async (id: number, language: string) => {
        const column = COLUMNS[window][2]
        // The room as a page holds it that had to be shown before its credit came (credit-room.ts).
        const lateRoom = await roomForALateCredit(page)
        const at = await credit(page).evaluate((caption, held) => ({
          held,
          taken: caption.getBoundingClientRect().height,
          lines: Math.max(...[...caption.children].map(line => line.getBoundingClientRect().bottom)) - caption.getBoundingClientRect().top,
          column: caption.getBoundingClientRect().width,
        }), lateRoom)
        expect(at.column, `the width of the plate's column on the page of card ${id}`).toBe(column)
        expect(at.held, `the room held for the credit of card ${id} in a column ${column}px wide`).toBeGreaterThan(100)
        if (at.taken > at.held + 0.5 || at.lines > at.held + 0.5)
          found.push(`card ${id} in ${language}, in a window ${COLUMNS[window][0]}px wide: a credit ${Math.round(at.lines)}px tall in ${at.held}px`)
        return at.lines
      }
      const otherWindow = async () => {
        window = 1 - window
        await resizeTo(page, COLUMNS[window][0], COLUMNS[window][1])
      }

      // English: every upscaled plate in both columns. A card is first seen in the window the card before it was left in.
      await page.setViewportSize({ width: COLUMNS[window][0], height: COLUMNS[window][1] })
      await withPlates(context, baseURL)
      const tall: [number, number][][] = COLUMNS.map(() => [])
      for (const id of ENLARGED) {
        await show(id, 'en')
        tall[window].push([id, await look(id, 'en')])
        await otherWindow()
        tall[window].push([id, await look(id, 'en')])
      }
      const tallest = tall.map(column => column.sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => id))

      // Every other language: in each column the three plates whose English credit is tallest there.
      for (const language of languages) {
        await context.clearCookies()
        await withPlates(context, baseURL, language)
        open = 0
        for (const [nth] of COLUMNS.entries()) {
          if (nth) await otherWindow()
          for (const id of tallest[window]) {
            await show(id, language)
            await look(id, language)
          }
        }
      }
      expect(found).toEqual([])
    })
  }
})

// The larger pictures are for the pages that show them. The service worker fetches none of them by
// itself and has none in its table of hashes (they are kept as they are seen, with the plates), and
// the first page names none.
test('the service worker\'s lists and the first page name no larger picture', async ({ request }) => {
  const worker = await (await request.get('ngsw.json')).json()
  // What the worker fetches by itself or knows by its hash: the files its groups list by name.
  const listed = [...worker.assetGroups.flatMap((group: { urls: string[] }) => group.urls), ...Object.keys(worker.hashTable)]
  expect(listed.length).toBeGreaterThan(100)
  expect(listed.filter(address => address.includes('birds-plates')), 'plates in the worker\'s own lists').toEqual([])
  // The plates, larger pictures included, are a group of their own that keeps what a visit has shown.
  const kept = worker.dataGroups.find((group: { name: string }) => group.name === 'plates')
  expect(kept.strategy).toBe('freshness')
  expect(new RegExp(kept.patterns[0]).test('/wingsearch/assets/cards/birds-plates/large/2.webp')).toBe(true)
  expect(kept.maxSize, 'room for every plate and every larger picture')
    .toBeGreaterThanOrEqual(IDS.length + FROM_SCAN.length + ENLARGED.length)
  for (const address of ['index.html', `card/${FROM_SCAN[0]}.html`]) {
    const served = await (await request.get(address)).text()
    expect(served.length).toBeGreaterThan(1000)
    expect(served, address).not.toMatch(/birds-plates\/large/)
    expect(served, address).not.toMatch(/rel="(preload|prefetch)"[^>]*birds-plates/)
  }
})
