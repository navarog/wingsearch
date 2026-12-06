import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Browser, BrowserContext, Page } from '@playwright/test'
import { ZONE, answerOf, at, guess, openDaily, reveal, rows, wrongGuessThat } from './daily'
import { test, expect, openFilters, searchBox, tiles } from './fixtures'
import { watchThePage } from './page-watch'

// The larger picture of a plate on a card's page. A plate's picture is the card's picture box, 446
// by 684 pixels, and the page draws the bird's part of it up to 358 CSS pixels wide: on a phone,
// which has two or three device pixels to a CSS pixel, the bird was drawn from a third of the
// pixels the screen has. So most plates have a second file, `birds-plates/large/<id>.webp`: the
// bird's box alone, cut from the same scan with more of the scan's pixels (or, for a small scan,
// enlarged by an upscaler, which the credit then says; no plate of the pack has such a picture
// today, and the tests make some up). The page hands it to a screen with one and a half device
// pixels to a CSS pixel or more, and to no other.
//
// What is held here, on the build: which screen is given which file, and when; that the page
// stands where it stood, to the pixel, whichever file is drawn, and that nothing moves when the
// larger file arrives; that the list, the card, the puzzle and the list of credits ask for the
// card's pictures only, on a screen with three device pixels too; where "Upscaled for Wingsearch"
// is said, that it takes a tap on a first visit, and that the room held for a credit is enough
// with it; and that the service worker fetches no larger picture by itself.

const read = (path: string) => JSON.parse(readFileSync(join(__dirname, '..', path), 'utf8'))
/** What the site's file of credits says of each plate: `large` is `scan`, `upscaled` or not there. */
const CREDITS_FILE: Record<string, { large?: 'scan' | 'upscaled', licence?: unknown }> = read('src/assets/data/plates.json').plates
/** Where the bird is in each card's picture: left, top, width, height. */
const BOXES: Record<string, number[]> = read('src/assets/data/plate-boxes.json').boxes
/** The records of the plates: `large.size` is the larger picture's width and height, `large.scan` the bird's in the scan. */
const RECORDS: Record<string, { bird: string, large?: { size: number[], scan: number[] } }> = read('scripts/plates/records.json').plates

const IDS = Object.keys(CREDITS_FILE).map(Number).sort((a, b) => a - b)

// The plates whose larger picture an upscaler enlarged, as the build's file of credits names them.
// The pack has none today: every enlarged picture that was made failed one of its checks. What the
// page does with one still has to hold, so while the pack has none the tests make some up: every
// plate whose scan is small enough for an upscaler (the cutter's `UPSCALE_BELOW`), whose scan is
// under no licence and which has a larger picture of the scan's own pixels is served with a credit
// that says `upscaled`. That word is all the page knows of an upscaler; the picture is the plate's own.
const cutter = readFileSync(join(__dirname, '..', 'scripts/plates/cut-plate.py'), 'utf8')
const PAGE_BOX = /^PAGE_BOX = \((\d+), (\d+)\)$/m.exec(cutter).slice(1).map(Number)
const UPSCALE_BELOW = Number(/^UPSCALE_BELOW = ([\d.]+)$/m.exec(cutter)[1])
const smallScan = (id: number) => Math.max(...RECORDS[id].large.scan.map((pixels, side) => pixels / PAGE_BOX[side])) < UPSCALE_BELOW
const IN_THE_PACK = IDS.filter(id => CREDITS_FILE[id].large === 'upscaled')
const MADE_UP = IN_THE_PACK.length ? [] : IDS.filter(id => CREDITS_FILE[id].large === 'scan' && !CREDITS_FILE[id].licence && smallScan(id))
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
    const response = await route.fetch()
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
  const path = (el: Element): string => el === scroller ? '' : `${path(el.parentElement)}/${el.tagName.toLowerCase()}`
    + `${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : ''}`
    + `[${[...el.parentElement.children].indexOf(el)}]`
  const plate = scroller.querySelector('app-page-plate')
  const caption = plate.querySelector('figcaption')
  const img = plate.querySelector('img')
  const boxes: Record<string, number[]> = {}
  for (const el of scroller.querySelectorAll('*')) {
    // The picture's own box is the whole picture or the bird's box, and is looked at by itself.
    if (el === img || el.tagName === 'SOURCE' || el.tagName === 'PICTURE') continue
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
        // The `<img>` itself names the card's picture on every screen: a browser that does not know `<source>` draws that.
        await expect(picture).toHaveAttribute('src', new RegExp(`assets/cards/birds-plates/${id}\\.webp$`))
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
// is around them. Both are looked at on the same screen, the second with the page put back to what
// it was before there were larger pictures (no `<source>`, the picture laid as the card's picture
// is, no line about an upscaler): two screens with different device pixels would also differ by
// where a browser puts a symbol of the card on its pixels, which is nothing of the plate's. The one
// thing that differs is the line "Upscaled for Wingsearch" under an upscaled picture, with what
// stands after it in the credit; where the plate has a column of its own the room held for the
// credit takes the line, and what is under the column does not move.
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
        await pagePlate(page).evaluate(host => {
          host.querySelector('source')?.remove()
          host.querySelector('img').classList.remove('larger')
          const line = host.querySelector<HTMLElement>('.upscaled')
          if (line) line.style.display = 'none'
        })
        await expect.poll(() => drawnFrom(page)).toMatch(PLATE)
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
          if (width >= 1200) {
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
        await frameOf(page).evaluate(frame => frame.scrollIntoView({ block: 'center', behavior: 'instant' }))
        await expect.poll(() => drawnFrom(page), `card ${id}: the file the plate is drawn from`)
          .toMatch(new RegExp(`/assets/cards/birds-plates/${id}\\.webp$`))
        expect(refused, `card ${id}: requests for the larger picture`).toBe(1)
        await expect(pagePlate(page).locator('source')).toHaveCount(0)
        await expect(said(page)).toHaveCount(0)
        await pagePlate(page).locator('img').evaluate((img: HTMLImageElement) => img.decode())
        await fromTheTop()
        const without = await everything(page, BOXES[id])
        expect(without.alone, `card ${id}: the card's picture`).toBe(false)

        // The same page once the larger picture can be had: the bird is where it was, and so is everything around the plate.
        await page.unroute(LARGER)
        await openPlate(page, id)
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

// Only a card's page has a larger picture. Everything else that shows a plate shows the card's
// picture, on a screen with three device pixels as on any other: the tiles of the list, the card
// on its page, the note of the pack and the list of credits.
test.describe('with three device pixels to a CSS pixel', () => {
  test.use({ deviceScaleFactor: 3 })

  test('the list, the card on its page, the pack\'s note and the list of credits ask for the card\'s pictures only', async ({
    page, context, baseURL, guard,
  }) => {
    await withPlates(context, baseURL)
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(18)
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

    // The pack's note and the list of credits, from the filter panel.
    await page.evaluate(() => window.scrollTo(0, 0))
    await searchBox(page).fill('images')
    await openFilters(page)
    await page.locator('.assetPack-select mat-select').click()
    await page.getByRole('option', { name: 'Robbie\'s birds', exact: true }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
    await page.locator('.assetPack-select mat-select').click()
    await page.getByRole('option', { name: 'Historical plates', exact: true }).click()
    const note = page.getByRole('dialog').filter({ hasText: 'You just selected a hidden asset pack!' })
    await note.getByRole('button', { name: 'Plate credits' }).click()
    const list = page.getByRole('dialog').filter({ has: page.locator('.plate-credits') })
    await expect(list.locator('li')).toHaveCount(IDS.length)
    // The list says of every upscaled picture that it is one, on any screen, and of no other.
    await expect(list.locator('li .upscaled')).toHaveCount(ENLARGED.length)
    await expect(list.locator('li .upscaled').first()).toHaveText(UPSCALED)
    await page.waitForLoadState('networkidle')
    expect(guard.requests.filter(url => LARGER.test(url)), 'larger pictures asked for by the note or the list of credits').toEqual([])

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

// "Upscaled for Wingsearch" is a line the credit of some plates gains. A visitor who has not
// answered the cookie question has the question on the page too, so the line is hit at its middle
// there, with what stands around it, at 1280x800, at a width where the question is pulled up under
// the closed panel, and at 390x844.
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
      await expect(tiles(page)).toHaveCount(18)
      const question = page.getByRole('region', { name: 'May we count your visit?' })
      await expect(question).toBeVisible()
      // Nothing is kept before the question is answered, so the plates are chosen the way a visitor chooses them.
      await searchBox(page).fill('images')
      await openFilters(page)
      await page.locator('.assetPack-select mat-select').click()
      await page.getByRole('option', { name: 'Historical plates', exact: true }).click()
      const about = page.getByRole('dialog').filter({ hasText: 'You just selected a hidden asset pack!' })
      await about.getByRole('button', { name: 'Close' }).click()
      await expect(about).toHaveCount(0)
      await searchBox(page).fill(RECORDS[id].bird)
      const tile = tiles(page).filter({ has: page.locator(`[style*="birds-plates/${id}.webp"]`) })
      await expect(tile).toHaveCount(1)
      await tile.click()
      await expect(credit(page).locator('.credit')).not.toBeEmpty()
      await frameOf(page).evaluate(frame => frame.scrollIntoView({ block: 'center', behavior: 'instant' }))
      await expect.poll(() => drawnFrom(page)).toMatch(LARGER)
      await page.evaluate(() => document.fonts.ready)
      await expect(said(page)).toHaveText(UPSCALED)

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
      // The question is still there to answer once the page is closed, and nothing was kept.
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await expect(question).toBeVisible()
      expect(await context.cookies()).toEqual([])
    })
  })
}

// Where the plate has a column of its own the page holds the room of the longest credit, so that
// nothing under the column moves when the credit arrives. A credit with the line about an upscaled
// picture is one line longer on the screens that show it, and has to fit that room too: every
// upscaled plate in English, and in every other language the three whose English credit is tallest.
for (const [width, height, column] of [[1200, 800, 270], [1424, 900, 320]]) {
  test.describe(`a window ${width}px wide with two device pixels to a CSS pixel`, () => {
    test.use({ deviceScaleFactor: 2 })

    test(`the room held for a credit is enough for the credits that say "Upscaled for Wingsearch", in a column ${column}px wide`, async ({
      page, context, baseURL, isMobile,
    }) => {
      test.skip(isMobile, 'a wide screen: on a phone the plate is the last part of the page')
      test.setTimeout(600_000)
      await page.setViewportSize({ width, height })
      const found: string[] = []
      const room = async (id: number) => {
        await openCard(page, id)
        await expect(said(page)).toBeVisible()
        return credit(page).evaluate(caption => ({
          held: parseFloat(getComputedStyle(caption).minHeight),
          taken: caption.getBoundingClientRect().height,
          lines: Math.max(...[...caption.children].map(line => line.getBoundingClientRect().bottom)) - caption.getBoundingClientRect().top,
          column: caption.getBoundingClientRect().width,
        }))
      }
      const tall: [number, number][] = []
      await withPlates(context, baseURL)
      for (const id of ENLARGED) {
        const at = await room(id)
        expect(at.column, 'the width of the plate\'s column').toBe(column)
        expect(at.held, `the room held for the credit of card ${id}`).toBeGreaterThan(100)
        tall.push([id, at.lines])
        if (at.taken > at.held + 0.5 || at.lines > at.held + 0.5)
          found.push(`card ${id} in en: a credit ${Math.round(at.lines)}px tall in ${at.held}px`)
      }
      const tallest = tall.sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => id)
      for (const language of ['de', 'dk', 'es', 'fr', 'jp', 'lt', 'nl', 'pl', 'pt', 'tr', 'uk']) {
        await context.clearCookies()
        await withPlates(context, baseURL, language)
        for (const id of tallest) {
          const at = await room(id)
          if (at.taken > at.held + 0.5 || at.lines > at.held + 0.5)
            found.push(`card ${id} in ${language}: a credit ${Math.round(at.lines)}px tall in ${at.held}px`)
        }
      }
      expect(found).toEqual([])
    })
  })
}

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
