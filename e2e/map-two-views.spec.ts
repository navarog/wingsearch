import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { BrowserContext, Locator, Page, Route } from '@playwright/test'
import { test, expect, expectPath, drawsCard } from './fixtures'
import { BAND, madeUpBird, madeUpFile, serveMadeUp, withoutBand, withoutItsPart } from './made-up-sightings'

// The frame that the two maps of a bird's page share: the map of recorded sightings and the range map of
// the part about the bird, one shown at a time.
//
// **Every map of sightings in this file is MADE UP** (made-up-sightings.ts): the site has no bird with
// such a map until a download of counts is taken in, and the way in refuses made-up counts. A page that
// is served the made-up files carries the band "Made-up counts, not data" over each such map, and the
// tests hold it there. The last tests are about the build as it is, with nothing served in its place.
//
// The eight made-up birds (scripts/bird-side/sightings/made_up_site.py):
//   four that have the part "The bird" and enough hexagons: both views, the sightings first;
//   the Wrybill, with the part and three hexagons: its range map alone, as on a page without sightings;
//   the American Robin, for a card without the part: the sightings alone, under a heading of their own. The part
//   has come to its page since, so every test that opens that card with the made-up maps shows the site without
//   the Robin's entry in its list of the cards that have the part (`shownWithoutItsPart`), and holds
//   the frame to standing alone; only the tests of the build as it is have the Robin as it is;
//   the Trumpeter Swan with eight hexagons, the fewest that give the view, and the Red Junglefowl with seven.

const ROOT = join(__dirname, '..')
const repo = (file: string) => readFileSync(join(ROOT, file), 'utf8')
const CARDS: { id: number, 'Common name': string, 'Scientific name': string }[] = JSON.parse(repo('src/assets/data/master.json'))
const PARTS: Record<string, string> = JSON.parse(repo('src/assets/data/bird-side/index.json')).birds
const card = (name: string) => {
  const found = CARDS.find(c => c['Common name'] === name)
  return { id: found.id, name, scientific: found['Scientific name'], slug: PARTS[found['Scientific name']] ?? null }
}
type Bird = ReturnType<typeof card>
const BOTH = ['Acorn Woodpecker', 'Red Crossbill', 'Sri Lanka Frogmouth', 'Swainson\'s Hawk'].map(card)
const RANGE_ONLY = card('Wrybill')
const ALONE = card('American Robin')
const EIGHT = card('Trumpeter Swan')
const SEVEN = card('Red Junglefowl')
const LANGUAGES = readdirSync(join(ROOT, 'src/assets/data/i18n')).map(file => file.replace(/\.json$/, ''))

const side = (page: Page) => page.locator('app-bird-side')
const frame = (page: Page) => side(page).locator('.map-frame')
const chip = (page: Page, name: string) => frame(page).locator('.mf-chip', { hasText: name })
const arrow = (page: Page, name: string) => frame(page).locator(`.mf-arrow[aria-label="${name}"]`)
const twoFrames = (page: Page) => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
/** The view that came in has ended the last of its way, and stands where it stays. */
const atRest = (page: Page) => expect(frame(page).locator('.from-left, .from-right')).toHaveCount(0)
const SEEN_MAP = 'svg.seenmap'
const RANGE_MAP = 'svg.rangemap:not(.seenmap)'

/** A visitor who has answered the cookie question with No. */
async function visitor(context: BrowserContext, baseURL: string, more: Record<string, string> = {}) {
  const { hostname } = new URL(baseURL)
  await context.clearCookies()
  await context.addCookies(Object.entries({ consent: 'denied', ...more }).map(([name, value]) => ({ name, value, domain: hostname, path: '/wingsearch' })))
}

/** A card's page by its address, shown and standing still. */
async function open(page: Page, id: number) {
  await page.goto(`card/${id}`)
  await expect(page.locator('.card-page article.sheet')).toBeVisible()
  // The sheet is there before it is drawn: the pass that draws the card marks the page as held back.
  await drawsCard(page, id)
  await expect(page.locator('.card-page.arriving')).toHaveCount(0)
  await page.evaluate(() => document.fonts.ready)
}

/**
 * A card's page for a visitor to a site whose list of recorded sightings names no bird: the page as it is without
 * a map of sightings, which the tests below hold a page of made-up maps against. (The build's own list names birds
 * since the first downloads were taken in, so the build's own page of such a bird has its own map and frame;
 * e2e/sightings-maps.spec.ts holds those.) The list is answered so for this one load.
 */
async function openWithoutSightings(page: Page, context: BrowserContext, id: number) {
  const none = (route: Route) => route.fulfill({ json: { about: '', birds: {} } })
  await context.route('**/assets/data/bird-sightings/index.json', none)
  await open(page, id)
  await context.unroute('**/assets/data/bird-sightings/index.json', none)
}

/** The page of a card opened over the list that is there, as a press on the card's tile opens it. */
async function openFromList(page: Page, id: number) {
  await expect(page.locator('.card-page')).toHaveCount(0)
  await page.evaluate(path => {
    history.pushState(null, '', path)
    dispatchEvent(new PopStateEvent('popstate', { state: null }))
  }, `card/${id}`)
  await expect(page.locator('.card-page article.sheet')).toBeVisible()
  await drawsCard(page, id)
  await expect(page.locator('.card-page.arriving')).toHaveCount(0)
}

/** The frame, under the page's bar: where a reader has it who scrolled to the map. */
async function toFrame(page: Page) {
  await expect(frame(page)).toBeAttached()
  await page.evaluate(() => {
    const [the, scroller] = [document.querySelector('app-bird-side .map-frame'), document.querySelector('.card-page')]
    const bar = scroller.querySelector('app-card-page-bar').getBoundingClientRect().height
    scroller.scrollTop += the.getBoundingClientRect().top - bar - 12
  })
  await twoFrames(page)
}

/**
 * The card the made-up counts name for the sightings alone, shown as a card without the part is: from here on the
 * site's list of the cards that have the part is served without its entry. `alone()` is for a page of that card
 * that is open, with its frame in sight: the entry was taken out once for each page that was loaded, and the
 * frame stands alone, with no chip, no arrow and no part around it.
 */
async function shownWithoutItsPart(context: BrowserContext) {
  const without = await withoutItsPart(context, ALONE)
  let loaded = 0
  return {
    alone: async (page: Page) => {
      loaded++
      expect(without.times(), 'the card’s entry is taken out of the site’s list of the cards that have the part').toBe(without.needed * loaded)
      await expect(frame(page)).toHaveClass(/(^| )mf-alone( |$)/)
      await expect(side(page).locator('.mf-chips, .mf-arrow, #sources')).toHaveCount(0)
    },
  }
}

const landsIn = (page: Page, map: string) => side(page).locator(`${map} g.rm-b path`).count()
/** The lands of the world are in the map of the view that is on. */
const landsArrive = (page: Page, map: string) => expect.poll(() => landsIn(page, map), { message: `the lands in ${map}` }).toBeGreaterThan(100)

/** Which view is on: what the chips say, and what is drawn. */
const state = (page: Page) => frame(page).evaluate(the => ({
  pressed: Array.from(the.querySelectorAll('.mf-chip')).map(button => `${button.textContent}: ${button.getAttribute('aria-pressed')}`),
  drawn: Array.from(the.querySelectorAll<HTMLElement>('.mf-view')).filter(view => view.checkVisibility()).map(view => view.classList[1]),
  maps: Array.from(the.querySelectorAll('svg.rangemap')).filter(map => map.checkVisibility()).map(map => map.id),
}))
const SEEN_ON = (bird: Bird) => ({ pressed: ['Sightings: true', 'Range (books): false'], drawn: ['mf-seen'], maps: [`map-${slugOf(bird)}-seen`] })
const RANGE_ON = (bird: Bird) => ({ pressed: ['Sightings: false', 'Range (books): true'], drawn: ['mf-range'], maps: [`map-${slugOf(bird)}`] })
const slugOf = (bird: Bird) => madeUpBird(bird.name).slug

/** The ids of the part that stand more than once in the page. */
const idsTwice = (page: Page) => page.evaluate(() => {
  const all = Array.from(document.querySelectorAll('[id]')).map(element => element.id)
  const ofThePart = new Set(Array.from(document.querySelectorAll('app-bird-side [id]')).map(element => element.id))
  return [...new Set(all.filter((id, at) => all.indexOf(id) !== at))].filter(id => ofThePart.has(id))
})

/**
 * Where everything of the sheet stands, by its place in the page (not in the window), in the order of the page:
 * each part of the sheet, what the part about the bird begins and ends with, and each of its sections.
 */
const places = (page: Page) => page.evaluate(() => {
  const scroller = document.querySelector('.card-page')
  const within = scroller.getBoundingClientRect()
  const place = (element: Element) => {
    const box = element.getBoundingClientRect()
    return [box.left - within.left, box.top - within.top + scroller.scrollTop, box.width, box.height].map(n => Math.round(n * 10) / 10)
  }
  const named = (element: Element) => element.id || element.localName + (element.className ? '.' + String(element.className).split(' ').join('.') : '')
  // The page's head and its two containers, what each container holds, and the sections of the part about the bird.
  const parts = Array.from(document.querySelectorAll(
    '.card-page .sheet > *, .card-page .sheet > .box > *, app-bird-side main > *, app-bird-side main > .sx-grid > *'))
    .filter(element => !element.matches('app-bird-side'))
  return Object.fromEntries(parts.map(element => [named(element), place(element)]))
})

/** A finger put down at one point of the window and lifted at another, as a touch screen tells it. */
async function finger(page: Page, context: BrowserContext, from: [number, number], to: [number, number]) {
  const cdp = await context.newCDPSession(page)
  const steps = 8
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from[0], y: from[1] }] })
  for (let k = 1; k <= steps; k++) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove', touchPoints: [{ x: from[0] + (to[0] - from[0]) * k / steps, y: from[1] + (to[1] - from[1]) * k / steps }],
    })
    await page.waitForTimeout(16)
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await cdp.detach()
  await twoFrames(page)
}

const middle = async (control: Locator) => {
  const box = await control.boundingBox()
  return [box.x + box.width / 2, box.y + box.height / 2] as [number, number]
}

/** What the page's part about the bird is made of, before anything has come near: its markup. */
const partMarkup = (page: Page) => side(page).evaluate(part => part.innerHTML)

// ---- the one number ----

const THE_NUMBER = [
  { bird: EIGHT, hexagons: 8, view: true },
  { bird: SEVEN, hexagons: 7, view: false },
  { bird: RANGE_ONLY, hexagons: 3, view: false },
]
for (const { bird, hexagons, view } of THE_NUMBER) {
  const outcome = view ? 'has both views, and the sightings are shown first' : 'has no view of sightings: no chip, no arrow, the range map alone'
  test(`a bird whose made-up map draws ${hexagons} hexagons ${outcome} (${bird.name})`, async ({ page, context, baseURL, guard }) => {
    await visitor(context, baseURL)
    await serveMadeUp(context)
    await open(page, bird.id)
    await expect(side(page).locator('#sources')).toBeAttached()
    expect(madeUpBird(bird.name)).toMatchObject({ card: bird.id, hexagons, view, part: true })

    const asked = guard.requests.filter(url => url.includes('/assets/data/bird-sightings/')).map(url => url.split('/').pop())
    if (view) {
      await expect(frame(page)).toHaveCount(1)
      expect(await state(page)).toEqual(SEEN_ON(bird))
      expect(asked).toEqual(['index.json', `${slugOf(bird)}.json`])
      await toFrame(page)
      expect(await withoutBand(page), 'made-up maps without the band that says so').toEqual([])
    } else {
      // The site reads the outcome from the list: the bird is not on it, and its file is never asked for.
      await expect(side(page).locator('.map-frame, .mf-chip, .mf-arrow, .mf-view, .mf-said, svg.seenmap')).toHaveCount(0)
      await expect(side(page).locator(RANGE_MAP)).toHaveCount(1)
      expect(asked).toEqual(['index.json'])
    }
  })
}

test('a bird with the range map alone has the part of a page without sightings, to the letter', async ({ page, context, baseURL }) => {
  await visitor(context, baseURL)
  await openWithoutSightings(page, context, RANGE_ONLY.id)
  await expect(side(page).locator('#sources')).toBeAttached()
  const without = await partMarkup(page)

  await serveMadeUp(context)
  await open(page, RANGE_ONLY.id)
  await expect(side(page).locator('#sources')).toBeAttached()
  expect(await partMarkup(page)).toBe(without)
  expect(without).not.toContain('map-frame')
})

// ---- the chips ----

for (const bird of BOTH) {
  test(`one frame stands where the range map stood, two chips say which view is on, and either view is whole (${bird.name})`, async ({
    page, context, baseURL, isMobile,
  }) => {
    await visitor(context, baseURL)
    await serveMadeUp(context)
    await open(page, bird.id)
    await toFrame(page)

    // One frame, in the Range section, right after the section's heading: no second map stacked below.
    await expect(side(page).locator('.map-frame')).toHaveCount(1)
    expect(await side(page).locator('section.sx-range').evaluate(section => Array.from(section.children).slice(0, 2).map(e => e.localName + '.' + e.className)))
      .toEqual(['h2.', 'div.map-frame'])
    expect(await state(page)).toEqual(SEEN_ON(bird))
    await landsArrive(page, SEEN_MAP)
    expect(await withoutBand(page), 'made-up maps without the band that says so').toEqual([])
    expect(await idsTwice(page), 'ids that stand twice').toEqual([])

    // Every control is a finger's size.
    const controls = await frame(page).locator('button').evaluateAll(buttons => buttons.filter(button => button.checkVisibility())
      .map(button => ({ name: button.getAttribute('aria-label') ?? button.textContent, high: button.getBoundingClientRect().height })))
    expect(controls.map(control => control.name)).toEqual(isMobile ? ['Sightings', 'Range (books)'] : ['Sightings', 'Range (books)', 'Previous map', 'Next map'])
    expect(controls.filter(control => control.high < 42), 'controls lower than 42px').toEqual([])

    const seenMap = await side(page).locator(SEEN_MAP).boundingBox()
    const above = await places(page)
    const chipsAt = await frame(page).locator('.mf-chips').boundingBox()

    await chip(page, 'Range (books)').click()
    expect(await state(page)).toEqual(RANGE_ON(bird))
    await landsArrive(page, RANGE_MAP)
    await atRest(page)
    expect(await landsIn(page, SEEN_MAP)).toBe(0)
    expect(await idsTwice(page), 'ids that stand twice').toEqual([])

    // The map of either view stands at one place, and the chips stay where they were pressed.
    const rangeMap = await side(page).locator(RANGE_MAP).boundingBox()
    expect([rangeMap.x, rangeMap.y, rangeMap.width].map(Math.round)).toEqual([seenMap.x, seenMap.y, seenMap.width].map(Math.round))
    expect(await frame(page).locator('.mf-chips').boundingBox()).toEqual(chipsAt)
    // A switch makes the Range section as tall as the view that is on, and moves what stands under the section
    // by that much. Nothing else is at another place or of another size: not what stands above, not what stands beside.
    await atRest(page)
    const after = await places(page)
    const order = Object.keys(above)
    const range = order.indexOf('range')
    expect(range, 'the Range section is one of the part’s sections').toBeGreaterThan(0)
    expect(Object.keys(after)).toEqual(order)
    // The measures are tenths of a pixel. A change that ends on a half rounds up for one box and down for the next,
    // so a change that is the Range's own, to a quarter of a pixel, is said in the Range's whole number.
    const grew = after['range'][3] - above['range'][3]
    const taller = Math.round(grew)
    const whole = (n: number) => Math.abs(n - grew) < 0.25 ? taller : Math.round(n)
    const change = (name: string) => after[name].map((n, k) => whole(n - above[name][k])).join(' ')
    // Above it only what holds the section changed, the page's container "Bird" and the grid of the part's sections,
    // and only in its height.
    expect(order.slice(0, range).filter(name => change(name) !== '0 0 0 0').map(name => `${name}: ${change(name)}`))
      .toEqual(taller ? [`page-bird: 0 0 0 ${taller}`, `div.sx-grid: 0 0 0 ${taller}`] : [])
    expect(change('range')).toBe(`0 0 0 ${taller}`)
    expect(order.slice(range + 1).filter(name => change(name) !== `0 ${taller} 0 0`).map(name => `${name}: ${change(name)}`), 'what stands under the Range section').toEqual([])
    expect(order.slice(range + 1).length, 'parts under the Range section').toBeGreaterThan(2)

    // The range view is the page's own map with its legend, its quotes and every small "i".
    const file = JSON.parse(repo(`src/assets/data/bird-side/${bird.slug}.json`)) as { part: string }
    const inFile = file.part.slice(file.part.indexOf('<section class="part sx-part sx-range'))
    const is = (inFile.slice(0, inFile.indexOf('</section>')).match(/<button type="button" class="i"/g) ?? []).length
    expect(is, 'the small “i” of the Range section in the bird’s file').toBeGreaterThan(0)
    await expect(side(page).locator('section.sx-range button.i')).toHaveCount(is)
    const i = frame(page).locator('.mf-range button.i').first()
    await i.scrollIntoViewIfNeeded()
    await i.click()
    await expect(side(page).locator(':popover-open')).toHaveCount(1)
    await page.keyboard.press('Escape')
    await expect(side(page).locator(':popover-open')).toHaveCount(0)
    await expect(page.locator('.card-page article.sheet')).toBeVisible()

    await toFrame(page)
    await chip(page, 'Sightings').click()
    expect(await state(page)).toEqual(SEEN_ON(bird))
    expect(await landsIn(page, RANGE_MAP)).toBe(0)
    await landsArrive(page, SEEN_MAP)
    await atRest(page)
    await expect(side(page).locator('section.sx-range button.i')).toHaveCount(is)
    expect(await places(page)).toEqual(above)
  })
}

test('the range view in the frame is the markup of the bird’s own file, and the part around the frame is the part of a page without sightings', async ({
  page, context, baseURL,
}) => {
  const bird = BOTH[0]
  await visitor(context, baseURL)
  await openWithoutSightings(page, context, bird.id)
  await expect(side(page).locator('#sources')).toBeAttached()
  const without = await side(page).evaluate(part => ({
    view: part.querySelector('section.sx-range > div.sx-map').outerHTML, part: part.innerHTML,
  }))

  await serveMadeUp(context)
  await open(page, bird.id)
  await expect(frame(page)).toBeAttached()
  const framed = await side(page).evaluate(part => {
    const view = part.querySelector('.mf-range > div.sx-map')
    const outer = view.outerHTML
    // Take the frame out and put the range view back where the frame stands: the part of a page without sightings.
    const copy = part.cloneNode(true) as HTMLElement
    copy.querySelector('.map-frame').replaceWith(copy.querySelector('.mf-range > div.sx-map'))
    return { view: outer, part: copy.innerHTML }
  })
  expect(framed.view).toBe(without.view)
  expect(framed.part).toBe(without.part)
})

// ---- the arrows ----

// The room at the frame's sides is the room the page's container "Bird" keeps inside its edge. A page with a plate
// has a column for it beside the fan art from 860px, above the part. So a bird with a plate and one without, at four widths.
const PLATES: Record<string, unknown> = JSON.parse(repo('src/assets/data/plates.json')).plates
const WITH_ARROWS = [BOTH.find(bird => bird.id in PLATES), BOTH.find(bird => !(bird.id in PLATES))]
for (const bird of WITH_ARROWS) test(`on a wide screen an arrow stands at either side of the frame, in the sheet’s margin, and both go round the two views (${bird.name}, ${
  bird.id in PLATES ? 'whose page has a plate' : 'whose page has no plate'})`, async ({
  page, context, baseURL, isMobile,
}) => {
  test.skip(isMobile, 'a phone has no arrows: the next test')
  await visitor(context, baseURL)
  await serveMadeUp(context)
  await open(page, bird.id)
  expect(await page.locator('.card-page app-page-plate').count(), 'the page’s plate').toBe(bird.id in PLATES ? 1 : 0)
  for (const width of [1440, 1280, 1000, 761]) {
    await page.setViewportSize({ width, height: 800 })
    await open(page, bird.id)
    await toFrame(page)
    const at = async () => ({
      previous: await arrow(page, 'Previous map').boundingBox(), next: await arrow(page, 'Next map').boundingBox(),
      views: await frame(page).locator('.mf-views').boundingBox(), sheet: await page.locator('.card-page article.sheet').boundingBox(),
    })
    const first = await at()
    // Beside the views and not over them, inside the sheet, and as wide as the views are without them.
    expect(first.previous.x + first.previous.width, `${width}px`).toBeLessThanOrEqual(first.views.x + 0.5)
    expect(first.next.x, `${width}px`).toBeGreaterThanOrEqual(first.views.x + first.views.width - 0.5)
    expect(first.previous.x, `${width}px`).toBeGreaterThanOrEqual(first.sheet.x - 0.5)
    expect(first.next.x + first.next.width, `${width}px`).toBeLessThanOrEqual(first.sheet.x + first.sheet.width + 0.5)
    expect(first.views.width, `${width}px`).toBeCloseTo((await frame(page).boundingBox()).width, 0)
    for (const name of ['Previous map', 'Next map']) {
      const hit = await arrow(page, name).evaluate(button => {
        const box = button.getBoundingClientRect()
        const under = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
        return button === under || button.contains(under)
      })
      expect(hit, `${name} at ${width}px takes a press at its middle`).toBe(true)
    }

    await page.mouse.click(...await middle(arrow(page, 'Next map')))
    expect(await state(page), `${width}px`).toEqual(RANGE_ON(bird))
    // The arrow that was pressed is still under the pointer: the same press again goes on, round the two.
    expect(await at(), `${width}px`).toMatchObject({ previous: first.previous, next: first.next })
    await page.mouse.click(...await middle(arrow(page, 'Next map')))
    expect(await state(page), `${width}px`).toEqual(SEEN_ON(bird))
    await page.mouse.click(...await middle(arrow(page, 'Previous map')))
    expect(await state(page), `${width}px`).toEqual(RANGE_ON(bird))
    await page.mouse.click(...await middle(arrow(page, 'Previous map')))
    expect(await state(page), `${width}px`).toEqual(SEEN_ON(bird))
    // A press on an arrow is not a press beside the sheet: the page stays.
    await expectPath(page, `card/${bird.id}`)
    await expect(page.locator('.card-page article.sheet')).toBeVisible()
  }
})

// The arrows hang from the top of the views, where the map of either view stands, at the middle of the lower
// of the bird's two maps. A bird's two maps need not have one shape (the tool picks the frame of a map of
// sightings by its own rule), and the arrow that was pressed has to stay under the pointer at a switch.
// They stood at one height for every bird, which was the middle of a square map beside its words and the
// lower corners of a map twice as wide as high.
for (const bird of [...BOTH, EIGHT]) test(`an arrow stands at the middle of the lower of the bird’s two maps, whichever view is on (${bird.name})`, async ({
  page, context, baseURL, isMobile,
}) => {
  test.skip(isMobile, 'a phone has no arrows')
  await visitor(context, baseURL)
  await serveMadeUp(context)
  await page.setViewportSize({ width: 1440, height: 800 })
  await open(page, bird.id)
  // Two widths at which the part's sheet sets a map beside its words, and two at which it sets them one
  // under the other, where a map is wider.
  for (const width of [1440, 1000, 928, 761]) {
    await page.setViewportSize({ width, height: 800 })
    await toFrame(page)
    const read = () => frame(page).evaluate(the => {
      const top = the.querySelector('.mf-stage').getBoundingClientRect().top
      const map = the.querySelector('.mf-view.on svg.rangemap').getBoundingClientRect()
      const middles = Array.from(the.querySelectorAll('.mf-arrow')).map(one => {
        const box = one.getBoundingClientRect()
        return box.top + box.height / 2 - top
      })
      return { top: map.top - top, high: map.height, middles }
    })
    const seen = await read()
    await chip(page, 'Range (books)').click()
    await atRest(page)
    expect(await state(page), `${width}px`).toEqual(RANGE_ON(bird))
    const range = await read()
    await chip(page, 'Sightings').click()
    await atRest(page)

    const lower = Math.min(seen.high, range.high)
    for (const [view, at] of [['Sightings', seen], ['Range (books)', range]] as const) {
      expect(Math.abs(at.top), `${view} at ${width}px: the map stands at the top of the views`).toBeLessThanOrEqual(0.5)
      expect(at.middles.length, `${view} at ${width}px`).toBe(2)
      for (const middle of at.middles)
        expect(Math.abs(middle - lower / 2), `${view} at ${width}px: an arrow’s middle is ${middle}px down, the lower map’s ${lower / 2}px`).toBeLessThanOrEqual(1.5)
    }
  }
})

test('the sign of an arrow and the words of the chips are drawn by a face the site serves', async ({ page, context, baseURL, isMobile }) => {
  const bird = BOTH[0]
  await visitor(context, baseURL)
  await serveMadeUp(context)
  await open(page, bird.id)
  await toFrame(page)
  const cdp = await context.newCDPSession(page)
  await cdp.send('DOM.enable')
  await cdp.send('CSS.enable')
  const { root } = await cdp.send('DOM.getDocument', { depth: 0 })
  const drawnBy = async (selector: string) => {
    const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector })
    const fonts = await Promise.all(nodeIds.map(nodeId => cdp.send('CSS.getPlatformFontsForNode', { nodeId })))
    return fonts.map(({ fonts }) => fonts.map(font => `${font.familyName}${font.isCustomFont ? '' : ' (of the device)'}`).join(', '))
  }
  expect(await drawnBy('app-bird-side .mf-chip')).toEqual(['Jost', 'Jost'])
  if (!isMobile)
    expect(await drawnBy('app-bird-side .mf-sign')).toEqual(['Jost', 'Jost'])
  await cdp.detach()
})

// ---- a finger ----

test('on a phone the frame has no arrows: a finger that goes sideways turns it, and one that goes up or down scrolls the page', async ({
  page, context, baseURL, isMobile,
}) => {
  test.skip(!isMobile, 'a finger: the phone')
  const bird = BOTH[0]
  await visitor(context, baseURL)
  await serveMadeUp(context)
  await open(page, bird.id)
  await toFrame(page)
  await expect(frame(page).locator('.mf-arrow:visible')).toHaveCount(0)
  const scrolled = () => page.evaluate(() => [document.querySelector('.card-page').scrollTop, document.querySelector('.card-page').scrollLeft, scrollX, scrollY])
  const [x, y] = await middle(side(page).locator(SEEN_MAP))
  const start = await scrolled()

  // To the left for the next view, to the right for the one before, round the two; the page stays where it is.
  await finger(page, context, [x + 90, y], [x - 90, y + 6])
  expect(await state(page)).toEqual(RANGE_ON(bird))
  expect(await scrolled()).toEqual(start)
  await finger(page, context, [x - 90, y], [x + 90, y - 6])
  expect(await state(page)).toEqual(SEEN_ON(bird))
  await finger(page, context, [x - 90, y], [x + 90, y])
  expect(await state(page)).toEqual(RANGE_ON(bird))
  await finger(page, context, [x + 90, y], [x - 90, y])
  expect(await state(page)).toEqual(SEEN_ON(bird))
  expect(await scrolled()).toEqual(start)
  // A short touch turns nothing.
  await finger(page, context, [x + 15, y], [x - 15, y])
  expect(await state(page)).toEqual(SEEN_ON(bird))

  // Up over the map: the page scrolls as it does anywhere else, and the frame is not turned. The frame never holds the page.
  await finger(page, context, [x, y + 150], [x + 8, y - 150])
  await expect.poll(async () => (await scrolled())[0] - start[0], { message: 'how far the page scrolled under a finger that went up over the map' }).toBeGreaterThan(200)
  expect(await state(page)).toEqual(SEEN_ON(bird))
  await finger(page, context, [x, y - 100], [x - 8, y + 200])
  await expect.poll(async () => (await scrolled())[0], { message: 'the page scrolled back under a finger that went down' }).toBeLessThan(start[0] + 100)
  expect(await state(page)).toEqual(SEEN_ON(bird))
  expect((await scrolled()).slice(1), 'nothing scrolled sideways').toEqual([0, 0, 0])
})

// ---- the keyboard, and what a screen reader is told ----

test('the chips and the arrows are buttons with names, the keyboard reaches and presses each, and a switch is told once', async ({
  page, context, baseURL, isMobile,
}) => {
  const bird = BOTH[0]
  await visitor(context, baseURL)
  await serveMadeUp(context)
  await open(page, bird.id)
  await toFrame(page)

  // What a screen reader is given: a group named "Map" with two buttons that say which is pressed.
  const group = page.getByRole('group', { name: 'Map', exact: true })
  await expect(group).toHaveCount(1)
  await expect(group.getByRole('button', { name: 'Sightings', exact: true, pressed: true })).toHaveCount(1)
  await expect(group.getByRole('button', { name: 'Range (books)', exact: true, pressed: false })).toHaveCount(1)
  const told = frame(page).getByRole('status')
  await expect(told).toHaveText('')
  // The map that is not shown is nothing to a screen reader, and takes no key.
  await expect(side(page).getByRole('img', { name: /^Map of recorded sightings/ })).toHaveCount(1)
  await expect(side(page).getByRole('img', { name: /^Map\. / })).toHaveCount(0)

  const focused = () => page.evaluate(() => {
    const on = document.activeElement
    return on?.getAttribute('aria-label') ?? on?.textContent ?? ''
  })
  await chip(page, 'Sightings').focus()
  await page.keyboard.press('Tab')
  expect(await focused()).toBe('Range (books)')
  // The keyboard's ring is drawn round the chip.
  expect(await chip(page, 'Range (books)').evaluate(button => button.matches(':focus-visible') && getComputedStyle(button).boxShadow !== 'none')).toBe(true)
  await page.keyboard.press('Enter')
  expect(await state(page)).toEqual(RANGE_ON(bird))
  expect(await focused(), 'the chip that was pressed keeps the keyboard').toBe('Range (books)')
  await expect(told).toHaveText('Map shown: Range (books)')
  await expect(group.getByRole('button', { name: 'Range (books)', exact: true, pressed: true })).toHaveCount(1)
  await expect(side(page).getByRole('img', { name: /^Map of recorded sightings/ })).toHaveCount(0)
  await expect(side(page).getByRole('img', { name: /^Map\. / })).toHaveCount(1)

  if (!isMobile) {
    await page.keyboard.press('Tab')
    expect(await focused()).toBe('Previous map')
    await expect(page.getByRole('button', { name: 'Previous map', exact: true })).toHaveCount(1)
    await expect(page.getByRole('button', { name: 'Next map', exact: true })).toHaveCount(1)
    await page.keyboard.press('Space')
    expect(await state(page)).toEqual(SEEN_ON(bird))
    expect(await focused(), 'the arrow that was pressed keeps the keyboard').toBe('Previous map')
    await expect(told).toHaveText('Map shown: Sightings')
    // The view of sightings holds nothing to press: the next stop is the other arrow.
    await page.keyboard.press('Tab')
    expect(await focused()).toBe('Next map')
    await page.keyboard.press('Enter')
    expect(await state(page)).toEqual(RANGE_ON(bird))
    // Between the two arrows stand the range view's own controls, in the order of the page: the last of them
    // is the small "i" of the map.
    await page.keyboard.press('Shift+Tab')
    expect(await focused()).toBe('About this map')
    expect(await page.evaluate(() => !!document.activeElement.closest('.mf-view.mf-range.on'))).toBe(true)
    const stops = await frame(page).locator('.mf-view.on button, .mf-view.on a[href]').count()
    for (let stop = 1; stop < stops; stop++) await page.keyboard.press('Shift+Tab')
    expect(await page.evaluate(() => !!document.activeElement.closest('.mf-view.mf-range.on')), 'the first control of the range view').toBe(true)
    await page.keyboard.press('Shift+Tab')
    expect(await focused()).toBe('Previous map')
    await page.keyboard.press('Shift+Tab')
    expect(await focused()).toBe('Range (books)')
  }
  await page.keyboard.press('Shift+Tab')
  expect(await focused()).toBe('Sightings')
  await page.keyboard.press('Space')
  expect(await state(page)).toEqual(SEEN_ON(bird))
  await expect(told).toHaveText('Map shown: Sightings')

  // The frame keeps no key to itself: Escape leaves the card as on any page.
  await page.keyboard.press('Escape')
  await expect(page.locator('.card-page')).toHaveCount(0)
})

// A box behind a small "i" stands after the part, outside the frame. A press on a chip closes an open box by
// the browser's own doing; a key on a chip does not, and the box of the range view lay over the sightings.
test('a box of the range view that is open when the keyboard turns the frame is closed with its view', async ({ page, context, baseURL }) => {
  const bird = BOTH[0]
  await visitor(context, baseURL)
  await serveMadeUp(context)
  await open(page, bird.id)
  await toFrame(page)
  await chip(page, 'Range (books)').click()
  await atRest(page)
  const openBoxes = () => side(page).locator('[popover]:popover-open')
  const focused = () => page.evaluate(() => document.activeElement?.textContent ?? '')

  await frame(page).locator('.mf-view.on button[popovertarget]').first().focus()
  await page.keyboard.press('Enter')
  await expect(openBoxes()).toHaveCount(1)
  // Back to the chip as a visitor without a pointer goes: the keys close no box.
  for (let stop = 0; stop < 8 && await focused() !== 'Sightings'; stop++) await page.keyboard.press('Shift+Tab')
  expect(await focused()).toBe('Sightings')
  await expect(openBoxes()).toHaveCount(1)

  await page.keyboard.press('Enter')
  expect(await state(page)).toEqual(SEEN_ON(bird))
  await expect(openBoxes()).toHaveCount(0)
  await expect(frame(page).getByRole('status')).toHaveText('Map shown: Sightings')
  expect(await focused(), 'the chip that was pressed keeps the keyboard').toBe('Sightings')
  // And back: the range view is as it was left, with no box open.
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  expect(await state(page)).toEqual(RANGE_ON(bird))
  await expect(openBoxes()).toHaveCount(0)

  // Nothing is left that takes Escape for itself: the one Escape leaves the card.
  await page.keyboard.press('Escape')
  await expect(page.locator('.card-page')).toHaveCount(0)
})

test('when a finger or an arrow turns the frame away from a view that has the keyboard, the chip of the view that is on takes it', async ({
  page, context, baseURL, isMobile,
}) => {
  const bird = BOTH[0]
  await visitor(context, baseURL)
  await serveMadeUp(context)
  await open(page, bird.id)
  await toFrame(page)
  await chip(page, 'Range (books)').click()
  const i = frame(page).locator('.mf-range button.i').first()
  await i.focus()
  if (isMobile) {
    const [x, y] = await middle(side(page).locator(RANGE_MAP))
    await finger(page, context, [x + 90, y], [x - 90, y])
  } else {
    await arrow(page, 'Next map').evaluate((button: HTMLElement) => button.click())
  }
  expect(await state(page)).toEqual(SEEN_ON(bird))
  expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('Sightings')
})

// ---- the page is the one box that scrolls ----

/**
 * The boxes of the dialog around the page that hold more than they show. Such a box scrolls beside the page: a
 * second scrollbar at the window's edge in a browser that draws its scrollbars as part of the window, and a page
 * that can be scrolled out of its window.
 */
const scrollBesideThePage = (page: Page) => page.evaluate(() => {
  const out: string[] = []
  for (let up = document.querySelector('.card-page').parentElement; up && !up.matches('.cdk-overlay-container'); up = up.parentElement)
    if (up.scrollHeight > up.clientHeight + 1) out.push(`${up.localName}.${up.className} holds ${up.scrollHeight}px in ${up.clientHeight}px`)
  return out
})

// The frame's line for a screen reader (`.mf-said`) is taken out of the flow by the part's sheet, and what is
// taken out of the flow is laid out against the nearest box above it that is positioned. The frame is that box.
// When no box of the page was, the line was laid out against the dialog, some thousands of pixels down it.
for (const bird of [BOTH[0], ALONE]) {
  test(`the page is the one box that scrolls: nothing of the frame is laid out against the dialog around the page (${bird.name})`, async ({
    page, context, baseURL,
  }) => {
    await visitor(context, baseURL)
    await serveMadeUp(context)
    // The card that is tried for the sightings alone has the part since: it is shown as a card without the part is.
    const without = bird === ALONE ? await shownWithoutItsPart(context) : null
    await open(page, bird.id)
    await expect(frame(page)).toBeAttached()
    await without?.alone(page)
    const both = await frame(page).locator('.mf-chip').count() === 2
    expect(both).toBe(bird !== ALONE)
    expect(await scrollBesideThePage(page), 'as the page opens').toEqual([])
    await toFrame(page)
    expect(await scrollBesideThePage(page), 'at the frame').toEqual([])
    if (both) {
      await chip(page, 'Range (books)').click()
      await atRest(page)
      expect(await scrollBesideThePage(page), 'with the range view on').toEqual([])
      await chip(page, 'Sightings').click()
      await atRest(page)
      // The line is laid out against the frame, which stands inside the page.
      expect(await frame(page).evaluate(the => the.querySelector<HTMLElement>('.mf-said').offsetParent === the)).toBe(true)
      // The look is alive: a frame that is no such box lets its line out, and the dialog then holds more than it shows.
      await frame(page).evaluate((the: HTMLElement) => { the.style.position = 'static' })
      expect((await scrollBesideThePage(page)).join('; '), 'with the frame made a box like any other').toMatch(/dialog.* holds \d+px in \d+px/)
      await frame(page).evaluate((the: HTMLElement) => { the.style.position = '' })
    }
    await page.locator('.card-page').evaluate(scroller => { scroller.scrollTop = scroller.scrollHeight })
    await twoFrames(page)
    expect(await scrollBesideThePage(page), 'at the page’s end').toEqual([])
  })
}

// ---- a bird that has sightings and no part ----

test('a bird without the part “The bird” ends with the map of sightings alone, under a heading of its own', async ({
  page, context, baseURL, guard,
}) => {
  await visitor(context, baseURL)
  await serveMadeUp(context)
  // The card the made-up counts name for the sightings alone is shown as a card without the part is: the site's
  // list of the cards that have the part is served without it, where the list has it.
  const partless = await withoutItsPart(context, ALONE)
  await open(page, ALONE.id)
  expect(partless.times(), 'the card’s entry is taken out of the site’s list of the cards that have the part').toBe(partless.needed)
  expect(madeUpBird(ALONE.name)).toMatchObject({ view: true })
  await toFrame(page)

  // Last on the sheet, where the part about the bird stands on the pages that have it.
  expect(await page.locator('.card-page .sheet > .bird-box:last-child').evaluate(box => box.lastElementChild.localName)).toBe('app-bird-side')
  expect(await side(page).evaluate(part => Array.from(part.querySelectorAll('main, main > *, main > section > *')).map(e => e.localName + '.' + e.className)))
    .toEqual(['main.bird sx', 'section.part sx-part sx-seen first', 'h2.', 'div.map-frame mf-alone'])
  await expect(side(page).getByRole('heading', { level: 2 })).toHaveText('Sightings')
  await expect(side(page).locator('button, a, .mf-chips, .mf-arrow, .mf-said, svg.rangemap:not(.seenmap)')).toHaveCount(0)
  await landsArrive(page, SEEN_MAP)
  expect(await withoutBand(page), 'made-up maps without the band that says so').toEqual([])
  expect(await idsTwice(page), 'ids that stand twice').toEqual([])

  // The piece is set by the part's own style sheet, which this page asks for because of it, and by the frame's rules.
  const asked = (pattern: RegExp) => guard.requests.filter(url => pattern.test(url)).map(url => url.split('/assets/')[1])
  expect(asked(/\/assets\/(data\/)?bird-side\//)).toEqual(['bird-side/part.css', 'bird-side/map-base.svg'])
  expect(asked(/\/assets\/data\/bird-sightings\//)).toEqual(['data/bird-sightings/index.json', `data/bird-sightings/${slugOf(ALONE)}.json`])
  const set = await side(page).evaluate(part => {
    const of = (selector: string) => getComputedStyle(part.querySelector(selector))
    return {
      heading: of('h2').fontFamily.split(',')[0], line: of('.seen-line').fontFamily.split(',')[0], map: of('svg.seenmap').borderRadius,
      key: of('.seen-key').display, square: of('.seen-key .sw').width, ground: of('main').backgroundColor,
    }
  })
  expect(set).toMatchObject({ line: 'Jost', map: '12px', key: 'flex', square: '16px' })
  // A finger does not turn a frame that has one view, and the page scrolls under it.
  expect(await frame(page).locator('.mf-view').count()).toBe(1)
  // Leaving the card is what it is on any page.
  await page.keyboard.press('Escape')
  await expect(page.locator('.card-page')).toHaveCount(0)
})

// ---- a first visit ----

test('on a first visit every control of the frame takes its own press, and no cookie is written', async ({
  page, context, isMobile,
}) => {
  const bird = BOTH[0]
  await serveMadeUp(context)
  const press = (x: number, y: number) => isMobile ? page.touchscreen.tap(x, y) : page.mouse.click(x, y)
  for (const width of isMobile ? [390] : [1280, 1000]) {
    await page.setViewportSize({ width, height: page.viewportSize().height })
    await open(page, bird.id)
    await toFrame(page)
    expect(await context.cookies(), 'cookies of a first visit').toEqual([])
    const stored = () => page.evaluate(() => JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage), document.cookie]))
    const before = await stored()

    // Each control is what lies at its own middle, as it stands and at the foot of the window.
    const under = await frame(page).evaluate(the => {
      const missed: string[] = []
      for (const button of Array.from(the.querySelectorAll('button')).filter(b => b.checkVisibility())) {
        for (const block of ['nearest', 'end'] as const) {
          button.scrollIntoView({ block, behavior: 'instant' })
          const box = button.getBoundingClientRect()
          const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
          if (button !== hit && !button.contains(hit)) missed.push(`${button.getAttribute('aria-label') ?? button.textContent} (${block})`)
        }
      }
      return missed
    })
    expect(under, `${width}px: controls that something else lies over at their middle`).toEqual([])

    await toFrame(page)
    await press(...await middle(chip(page, 'Range (books)')))
    expect(await state(page), `${width}px`).toEqual(RANGE_ON(bird))
    await press(...await middle(chip(page, 'Sightings')))
    expect(await state(page), `${width}px`).toEqual(SEEN_ON(bird))
    if (!isMobile) {
      await press(...await middle(arrow(page, 'Next map')))
      expect(await state(page), `${width}px`).toEqual(RANGE_ON(bird))
      await press(...await middle(arrow(page, 'Previous map')))
      expect(await state(page), `${width}px`).toEqual(SEEN_ON(bird))
    }
    // The frame turns inside the press, so nothing it draws says that the page's next pass has run: two
    // frames do, and what that pass could write is read after it.
    await twoFrames(page)
    expect(await context.cookies(), `${width}px: no cookie is written`).toEqual([])
    expect(await stored(), `${width}px: nothing is kept`).toBe(before)
    await expectPath(page, `card/${bird.id}`)
  }
})

// ---- kept nowhere, told to nobody ----

test('a switch is kept nowhere and told to nobody: no cookie, nothing stored, nothing in the address, no request', async ({
  page, context, guard, isMobile,
}) => {
  const [bird, next] = BOTH
  await serveMadeUp(context)
  await open(page, bird.id)
  await toFrame(page)
  await landsArrive(page, SEEN_MAP)
  await page.waitForLoadState('networkidle')
  const kept = async () => ({
    cookies: (await context.cookies()).map(cookie => `${cookie.name}=${cookie.value}`).sort(),
    ...await page.evaluate(() => ({
      stored: JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage)]), address: location.href, steps: history.length,
    })),
    requests: guard.requests.length,
  })
  const before = await kept()

  await chip(page, 'Range (books)').click()
  await landsArrive(page, RANGE_MAP)
  if (isMobile) {
    const [x, y] = await middle(side(page).locator(RANGE_MAP))
    await finger(page, context, [x - 90, y], [x + 90, y])
  } else {
    await arrow(page, 'Previous map').click()
  }
  expect(await state(page)).toEqual(SEEN_ON(bird))
  await chip(page, 'Range (books)').click()
  expect(await state(page)).toEqual(RANGE_ON(bird))
  await page.waitForLoadState('networkidle')
  expect(await kept()).toEqual(before)

  // The next bird of the visit opens with its own first view, and so does this bird when it is opened again.
  await page.keyboard.press('Escape')
  await openFromList(page, next.id)
  await expect(frame(page)).toBeAttached()
  expect(await state(page)).toEqual(SEEN_ON(next))
  await page.keyboard.press('Escape')
  await openFromList(page, bird.id)
  await expect(frame(page)).toBeAttached()
  expect(await state(page)).toEqual(SEEN_ON(bird))
})

// ---- one base ----

test('the lands of the world are in the page once and go with the view, and a filled land keeps its colour there and back', async ({
  page, context, baseURL, guard,
}) => {
  const bird = BOTH[0]
  await visitor(context, baseURL)
  await serveMadeUp(context)
  await open(page, bird.id)
  await toFrame(page)
  await landsArrive(page, SEEN_MAP)
  const lands = await landsIn(page, SEEN_MAP)
  expect(await idsTwice(page), 'ids that stand twice with the sightings on').toEqual([])
  // In the map of sightings no land is filled: the coast and the hexagons are what it draws.
  const seenFills = await side(page).locator(`${SEEN_MAP} g.rm-b :is(.land, .over) path`).evaluateAll(paths => [...new Set(paths.map(path => getComputedStyle(path).fill))])
  expect(seenFills).toEqual(['none'])

  const fills = () => side(page).locator(`${RANGE_MAP} g.rm-b path[id]`).evaluateAll(paths => Object.fromEntries(paths.map(path => [path.id, getComputedStyle(path).fill])))
  await chip(page, 'Range (books)').click()
  expect(await landsIn(page, RANGE_MAP), 'the same lands, moved').toBe(lands)
  expect(await landsIn(page, SEEN_MAP)).toBe(0)
  expect(await idsTwice(page), 'ids that stand twice with the range on').toEqual([])
  const first = await fills()
  const filled = Object.entries(first).filter(([, fill]) => fill !== 'none')
  expect(filled.length, 'lands of the range map that are filled').toBeGreaterThan(0)
  expect(new Set(filled.map(([, fill]) => fill)).size, 'the colours they are filled with').toBeGreaterThan(0)

  for (let round = 0; round < 2; round++) {
    await chip(page, 'Sightings').click()
    expect(await landsIn(page, SEEN_MAP)).toBe(lands)
    await chip(page, 'Range (books)').click()
    expect(await fills(), `the fills of the range map after ${round + 1} times there and back`).toEqual(first)
  }
  expect(await idsTwice(page)).toEqual([])
  // One file of lands, asked for once.
  expect(guard.requests.filter(url => url.endsWith('/assets/bird-side/map-base.svg')).length).toBe(1)
})

// ---- no border ----

/** The elements of the map of sightings that are drawn with a line, each by what it is. */
const lines = (page: Page) => side(page).locator(SEEN_MAP).evaluate(map => Array.from(map.querySelectorAll('*'))
  .filter(element => {
    const style = getComputedStyle(element)
    return element instanceof SVGGeometryElement && style.stroke !== 'none' && parseFloat(style.strokeWidth) > 0
  })
  .map(element => element.closest('.coast') ? 'the coast' : `${element.localName}${element.id ? '#' + element.id : ''} in ${element.parentElement.getAttribute('class')}`))

for (const bird of [...BOTH, ALONE, EIGHT]) {
  test(`a map of sightings draws the coast and hexagons and no line between two lands (${bird.name})`, async ({ page, context, baseURL }) => {
    await visitor(context, baseURL)
    await serveMadeUp(context)
    const without = bird === ALONE ? await shownWithoutItsPart(context) : null
    await open(page, bird.id)
    await toFrame(page)
    await without?.alone(page)
    await landsArrive(page, SEEN_MAP)
    const drawn = await lines(page)
    expect(drawn.length, 'the coast is drawn').toBeGreaterThan(0)
    expect([...new Set(drawn)]).toEqual(['the coast'])
    // The hexagons are filled, each shade one path, and have no outline.
    const hexagons = await side(page).locator(`${SEEN_MAP} g.hexagons path`).evaluateAll(paths => paths.map(path => [getComputedStyle(path).fill, getComputedStyle(path).stroke]))
    expect(hexagons.length).toBeGreaterThan(0)
    expect(hexagons.filter(([fill, stroke]) => fill === 'none' || stroke !== 'none')).toEqual([])
  })
}

test('the look at a map of sightings’ lines finds a land that is given a line', async ({ page, context, baseURL }) => {
  await visitor(context, baseURL)
  await serveMadeUp(context)
  await open(page, BOTH[0].id)
  await toFrame(page)
  await landsArrive(page, SEEN_MAP)
  await page.addStyleTag({ content: 'app-bird-side svg.seenmap g.rm-b .land path:first-child { stroke: rgba(0, 0, 0, 0.01); stroke-width: 0.2px }' })
  expect((await lines(page)).filter(what => what !== 'the coast').length).toBeGreaterThan(0)
})

// ---- nothing moves ----

test('nothing moves when the lands of the world arrive after the frame is drawn, in either view', async ({ page, context, baseURL }) => {
  const bird = BOTH[0]
  await visitor(context, baseURL)
  await serveMadeUp(context)
  let lands: () => void
  const held = new Promise<void>(release => lands = release)
  const waiting: Route[] = []
  await page.route('**/assets/bird-side/map-base.svg', async route => {
    waiting.push(route)
    await held
    await route.continue()
  })
  // Everything of the frame that is drawn but what draws the lands: their group and what uses it are another size once they are there.
  const inside = () => frame(page).evaluate(the => Array.from(the.querySelectorAll<HTMLElement>('*')).filter(e => e.checkVisibility() && !e.closest('svg g, svg use'))
    .map(e => [e.localName + '.' + e.getAttribute('class'), ...['left', 'top', 'width', 'height'].map(side => Math.round(e.getBoundingClientRect()[side as 'left'] * 10) / 10)].join(' ')))
  await open(page, bird.id)
  await toFrame(page)
  await expect.poll(() => waiting.length).toBe(1)
  const [seenBefore, seenPlaces] = [await inside(), await places(page)]
  await chip(page, 'Range (books)').click()
  await atRest(page)
  const [rangeBefore, rangePlaces] = [await inside(), await places(page)]
  expect(await landsIn(page, RANGE_MAP) + await landsIn(page, SEEN_MAP), 'no lands yet').toBe(0)

  lands()
  await landsArrive(page, RANGE_MAP)
  await twoFrames(page)
  expect(await inside()).toEqual(rangeBefore)
  expect(await places(page)).toEqual(rangePlaces)
  await chip(page, 'Sightings').click()
  await atRest(page)
  expect(await inside()).toEqual(seenBefore)
  expect(await places(page)).toEqual(seenPlaces)
  expect(waiting.length, 'the lands are asked for once').toBe(1)
})

test('with the historical plates chosen, nothing under the plate moves when its credit arrives after the frame is drawn', async ({
  page, context, baseURL,
}) => {
  const bird = BOTH.find(both => both.id in PLATES)
  test.skip(!bird, 'none of the made-up birds with both views has a plate in this pack')
  await visitor(context, baseURL, { assetPack: 'plates' })
  await serveMadeUp(context)
  let credit: () => void
  const held = new Promise<void>(release => credit = release)
  await page.route('**/assets/data/plates.json', async route => {
    await held
    await route.continue()
  })
  await open(page, bird.id)
  await expect(frame(page)).toBeAttached()
  await expect(page.locator('app-page-plate')).toBeAttached()
  await expect(page.locator('app-page-plate figcaption .source')).toHaveCount(0)
  expect(await state(page)).toEqual(SEEN_ON(bird))
  const before = await places(page)
  const frameAt = await frame(page).evaluate(the => the.getBoundingClientRect().top + document.querySelector('.card-page').scrollTop)

  credit()
  await expect(page.locator('app-page-plate figcaption .source')).toHaveCount(1)
  await twoFrames(page)
  expect(await places(page)).toEqual(before)
  expect(await frame(page).evaluate(the => the.getBoundingClientRect().top + document.querySelector('.card-page').scrollTop)).toBe(frameAt)
})

// ---- a file that is late, one that cannot be had, one that is no map ----

test('the part waits for the map of sightings, so the frame is there when the part is first drawn, and nothing that was drawn moves', async ({
  page, context, baseURL,
}) => {
  const bird = BOTH[0]
  await visitor(context, baseURL)
  let arrive: () => void
  const held = new Promise<void>(release => arrive = release)
  let asked = 0
  await serveMadeUp(context, async (route, answer) => {
    if (route.request().url().endsWith(`/${slugOf(bird)}.json`)) {
      asked++
      await held
    }
    await answer(route)
  })
  await open(page, bird.id)
  await expect.poll(() => asked).toBe(1)
  // The page is shown; the part about the bird is not drawn yet, with one map or with two.
  await page.waitForTimeout(600)
  await expect(side(page)).toHaveCount(0)
  const before = await places(page)

  arrive()
  await expect(frame(page)).toBeAttached()
  expect(await state(page)).toEqual(SEEN_ON(bird))
  const after = await places(page)
  // A plate stands above the part. Under 860px a page that had to be shown before its plate's credit came holds
  // the room of that credit under the plate once the part is there (see `e2e/bird-side.spec.ts`): the plate with
  // its credit may end later. From 860px the plate's column holds that room while nothing stands under the plate,
  // and a page that was shown with its credit gives it up once the part does (see `e2e/credits-gap.spec.ts`): the
  // plate with its credit may end sooner. The page's container "Bird", which the part is the last thing of, may
  // end later, and nothing else is at another place.
  const narrow = page.viewportSize().width < 860
  const elsewhere = Object.keys(before).filter(name => {
    const [was, is] = [before[name], after[name]]
    if (!is) return true
    if (name === 'page-bird') return was.slice(0, 3).join() !== is.slice(0, 3).join() || is[3] < was[3]
    if (name.startsWith('app-page-plate')) return was.slice(0, 3).join() !== is.slice(0, 3).join() || (narrow ? is[3] < was[3] : is[3] > was[3])
    return was.join() !== is.join()
  })
  expect(elsewhere, 'what was drawn and is at another place').toEqual([])
  expect(await page.locator('.card-page .sheet > .bird-box:last-child').evaluate(box => box.lastElementChild.localName)).toBe('app-bird-side')
})

test('a map of sightings that has not come after the page’s three seconds is not waited for: the page is the page without sightings, and stays so', async ({
  page, context, baseURL,
}) => {
  const bird = BOTH[0]
  await visitor(context, baseURL)
  await openWithoutSightings(page, context, bird.id)
  await expect(side(page).locator('#sources')).toBeAttached()
  const without = await partMarkup(page)

  let arrive: () => void
  const held = new Promise<void>(release => arrive = release)
  await serveMadeUp(context, async (route, answer) => {
    if (route.request().url().endsWith(`/${slugOf(bird)}.json`)) await held
    await answer(route)
  })
  const since = Date.now()
  await open(page, bird.id)
  await expect(side(page).locator('#sources')).toBeAttached({ timeout: 10_000 })
  expect(Date.now() - since, 'the part waited for its three seconds').toBeGreaterThan(2500)
  expect(await partMarkup(page)).toBe(without)

  // The file comes: the page that is open is not drawn anew under its reader.
  const answered = page.waitForResponse(response => response.url().endsWith(`/${slugOf(bird)}.json`))
  arrive()
  await answered
  await twoFrames(page)
  expect(await partMarkup(page)).toBe(without)
  // The next page of the bird has it.
  await page.keyboard.press('Escape')
  await openFromList(page, bird.id)
  await expect(frame(page)).toBeAttached()
  expect(await state(page)).toEqual(SEEN_ON(bird))
})

test('the map of a bird that is opened later in a visit is waited for as the first is: its file has the page’s three seconds from when it was asked for', async ({
  page, context, baseURL,
}) => {
  const [bird, next] = BOTH
  await visitor(context, baseURL)
  let arrive: () => void
  const held = new Promise<void>(release => arrive = release)
  let asked = 0
  await serveMadeUp(context, async (route, answer) => {
    if (route.request().url().endsWith(`/${slugOf(next)}.json`)) {
      asked++
      await held
    }
    await answer(route)
  })
  await open(page, bird.id)
  await expect(frame(page)).toBeAttached()
  // The list of the birds was asked for with this page. The next page opens when that is longer ago than a page waits.
  await page.waitForTimeout(3200)
  await page.keyboard.press('Escape')
  await expect(page.locator('.card-page')).toHaveCount(0)
  // Opened as `openFromList()` opens a card, without waiting until the page is shown: the bird's file is asked for
  // as the page opens, and its three seconds must not run out while a slow machine puts the page together.
  await page.evaluate(path => {
    history.pushState(null, '', path)
    dispatchEvent(new PopStateEvent('popstate', { state: null }))
  }, `card/${next.id}`)
  await expect.poll(() => asked).toBe(1)
  await page.waitForTimeout(600)
  await expect(side(page), 'the part is not drawn before the answer about its bird’s map').toHaveCount(0)

  arrive()
  await expect(frame(page)).toBeAttached()
  await expect(page.locator('.card-page.arriving')).toHaveCount(0)
  expect(await state(page)).toEqual(SEEN_ON(next))
})

const CANNOT = [
  { what: 'the bird’s file cannot be fetched', file: (bird: Bird) => `${slugOf(bird)}.json`, answer: (route: Route) => route.fulfill({ status: 404, body: 'Not found' }) },
  { what: 'the list of the birds cannot be fetched', file: () => 'index.json', answer: (route: Route) => route.abort('connectionfailed') },
  { what: 'the bird’s file is another bird’s', file: (bird: Bird) => `${slugOf(bird)}.json`, answer: (route: Route) => route.fulfill({ json: madeUpFile(slugOf(BOTH[1])) }) },
]
for (const { what, file, answer } of CANNOT) {
  test(`when ${what}, the page is the page without sightings, and the next page asks again`, async ({ page, context, baseURL, guard }) => {
    const bird = BOTH[0]
    await visitor(context, baseURL)
    await openWithoutSightings(page, context, bird.id)
    await expect(side(page).locator('#sources')).toBeAttached()
    const without = await partMarkup(page)

    let fails = true
    guard.mayFail.push(/\/assets\/data\/bird-sightings\//)
    await serveMadeUp(context, (route, made) => fails && route.request().url().endsWith(`/${file(bird)}`) ? answer(route) : made(route))
    await open(page, bird.id)
    await expect(side(page).locator('#sources')).toBeAttached()
    expect(await partMarkup(page)).toBe(without)
    await expect(side(page).locator('.map-frame, .mf-chip, svg.seenmap')).toHaveCount(0)

    fails = false
    await page.keyboard.press('Escape')
    await openFromList(page, bird.id)
    await expect(frame(page)).toBeAttached()
    expect(await state(page)).toEqual(SEEN_ON(bird))
  })
}

const PLANTED: [string, (piece: string) => string, RegExp][] = [
  ['a script', piece => piece.replace('</figure>', '</figure><script>window.sightingsRan = true</script>'), /<script>/],
  ['a script inside the map', piece => piece.replace('</svg>', '<script>window.sightingsRan = true</script></svg>'), /<script>/],
  ['a handler', piece => piece.replace('<figure class="mapfig"', '<figure class="mapfig" onclick="window.sightingsRan = true"'), /a handler: onclick/],
  ['a picture that runs a script when it cannot load', piece => piece.replace('</figure>', '<img alt="" src="x" onerror="window.sightingsRan = true"></figure>'),
    /a handler: onerror|a picture with an address of its own/],
  ['a link that runs a script', piece => piece.replace('<span data-seen="credit">', '<span data-seen="credit"><a href="javascript:window.sightingsRan = true">x</a>'),
    /neither a place of the page nor an https address/],
  ['the band of a made-up map as the tool writes it', piece => piece.replace('</svg>', '<g class="stamp"><rect width="90" height="9"/><text>Made-up counts, not data</text></g></svg>'),
    /<rect>|<text>/],
  // Three that the lists of a part let in, and that a map of sightings may not hold: the frame's own look at a piece.
  ['a link to another site', piece => piece.replace('<span data-seen="credit">', '<span data-seen="credit"><a href="https://doi.org/10.15468/dl.made-up">x</a>'),
    /it holds a link, a button or a picture/],
  ['an id that the part about the bird has', piece => piece.replace(/ id="seen-[a-z-]+"/, ' id="range"'), /an id of it is an id of the part about the bird/],
  ['something that is no piece of a page', () => '<p class="seen">Recorded sightings</p>', /it is not one piece of a page/],
]
for (const [what, plant, why] of PLANTED) {
  test(`a piece that holds ${what} is refused whole: nothing of it runs or is drawn, and the page is the page without sightings`, async ({
    page, context, baseURL, guard,
  }) => {
    const bird = BOTH[0]
    await visitor(context, baseURL)
    await openWithoutSightings(page, context, bird.id)
    await expect(side(page).locator('#sources')).toBeAttached()
    const without = await partMarkup(page)

    const said: string[] = []
    page.on('console', message => { if (message.type() === 'error') said.push(message.text()) })
    guard.maySay.push(/^The map of recorded sightings was not drawn/)
    await serveMadeUp(context, (route, made) => {
      if (!route.request().url().endsWith(`/${slugOf(bird)}.json`)) return made(route)
      const served = madeUpFile(slugOf(bird))
      const planted = plant(served.piece)
      expect(planted, 'the fault is planted').not.toBe(served.piece)
      return route.fulfill({ json: { ...served, piece: planted } })
    })
    await open(page, bird.id)
    await expect(side(page).locator('#sources')).toBeAttached()

    expect(await partMarkup(page)).toBe(without)
    await expect(page.locator('.map-frame, .mf-chip, svg.seenmap, .seen')).toHaveCount(0)
    expect(await page.evaluate(() => (window as unknown as { sightingsRan?: boolean }).sightingsRan), 'nothing ran').toBeUndefined()
    expect(said.filter(line => /^The map of recorded sightings was not drawn/.test(line)).length).toBe(1)
    expect(said.join('\n')).toMatch(why)
  })
}

// ---- narrow screens ----

for (const bird of [...BOTH, ALONE, RANGE_ONLY]) {
  test(`on a phone 390 and 320px wide nothing of the frame reaches sideways out of the page, in either view (${bird.name})`, async ({
    page, context, baseURL, isMobile,
  }) => {
    test.skip(!isMobile, 'the narrow screens are a phone’s')
    await visitor(context, baseURL)
    await serveMadeUp(context)
    const without = bird === ALONE ? await shownWithoutItsPart(context) : null
    const reaching = () => page.evaluate(() => {
      const scroller = document.querySelector('.card-page')
      const sheet = scroller.querySelector('.sheet').getBoundingClientRect()
      const out = Array.from(document.querySelectorAll<HTMLElement>('app-bird-side .map-frame *, app-bird-side section.sx-range *'))
        .filter(e => e.checkVisibility() && !e.closest('svg g, [popover]'))
        .filter(e => {
          const box = e.getBoundingClientRect()
          return box.width > 0 && (box.left < sheet.left - 0.5 || box.right > sheet.right + 0.5)
        })
        .map(e => `${e.localName}.${e.getAttribute('class')}`)
      return { out, sideways: [scroller.scrollWidth - scroller.clientWidth, document.documentElement.scrollWidth - innerWidth] }
    })
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 })
      await open(page, bird.id)
      if (bird === RANGE_ONLY) {
        await expect(side(page).locator('#sources')).toBeAttached()
        await expect(frame(page)).toHaveCount(0)
        expect(await reaching(), `${width}px`).toEqual({ out: [], sideways: [0, 0] })
        continue
      }
      await toFrame(page)
      await without?.alone(page)
      expect(await reaching(), `${width}px, the sightings`).toEqual({ out: [], sideways: [0, 0] })
      expect(await withoutBand(page), `${width}px: made-up maps without the band that says so`).toEqual([])
      if (bird === ALONE) continue
      await chip(page, 'Range (books)').click()
      expect(await reaching(), `${width}px, the range`).toEqual({ out: [], sideways: [0, 0] })
      // The two chips are whole, side by side or one under the other, and a finger's size.
      const chips = await frame(page).locator('.mf-chip').evaluateAll(buttons => buttons.map(button => {
        const [box, words] = [button.getBoundingClientRect(), document.createRange()]
        words.selectNodeContents(button)
        const text = words.getBoundingClientRect()
        return { whole: text.left >= box.left && text.right <= box.right && text.top >= box.top && text.bottom <= box.bottom, high: Math.round(box.height) }
      }))
      expect(chips, `${width}px`).toEqual([{ whole: true, high: 44 }, { whole: true, high: 44 }])
    }
  })
}

for (const language of LANGUAGES) {
  test(`in ${language} on a phone both chips are whole and say their words, in the language where it has them`, async ({
    page, context, baseURL, isMobile,
  }) => {
    test.skip(!isMobile, 'the narrow screen is a phone’s')
    const bird = BOTH[0]
    await visitor(context, baseURL, { language })
    await serveMadeUp(context)
    const file = page.waitForResponse(response => response.url().endsWith(`/i18n/${language}.json`))
    await open(page, bird.id)
    if (language !== 'en') await file
    await toFrame(page)
    const other: Record<string, { Translated?: string }> = language === 'en' ? {} : JSON.parse(repo(`src/assets/data/i18n/${language}.json`)).other ?? {}
    const said = (words: string) => other[words]?.Translated || words
    await expect(frame(page).locator('.mf-chip')).toHaveText([said('Sightings'), said('Range (books)')])
    const chips = await frame(page).locator('.mf-chip').evaluateAll(buttons => {
      const within = buttons[0].closest('.map-frame').getBoundingClientRect()
      return buttons.map(button => {
        const [box, words] = [button.getBoundingClientRect(), document.createRange()]
        words.selectNodeContents(button)
        const text = words.getBoundingClientRect()
        return {
          whole: text.left >= box.left && text.right <= box.right && text.top >= box.top && text.bottom <= box.bottom,
          inside: box.left >= within.left - 0.5 && box.right <= within.right + 0.5, finger: box.height >= 42,
          // A word of the site's that the language has says so; an English one says nothing, inside a part that says English.
          lang: button.getAttribute('lang'),
        }
      })
    })
    const mark = (words: string) => other[words]?.Translated ? language : null
    expect(chips).toEqual([
      { whole: true, inside: true, finger: true, lang: mark('Sightings') }, { whole: true, inside: true, finger: true, lang: mark('Range (books)') },
    ])
    expect(await page.evaluate(() => document.querySelector('.card-page').scrollWidth - document.querySelector('.card-page').clientWidth)).toBe(0)
  })
}

// ---- dark, less motion, paper ----

test('on a device that asks for a dark page the frame and both its views are as light as the page around them', async ({ page, context, baseURL }) => {
  const bird = BOTH[0]
  await visitor(context, baseURL)
  await serveMadeUp(context)
  await open(page, bird.id)
  await toFrame(page)
  await landsArrive(page, SEEN_MAP)
  const colours = () => frame(page).evaluate(the => {
    const SET = ['color', 'backgroundColor', 'borderTopColor', 'fill', 'stroke', 'boxShadow'] as const
    const drawn = [the, ...Array.from(the.querySelectorAll<HTMLElement>('*'))].filter(e => e.checkVisibility() && !e.closest('g.rm-b > g'))
    // The page's paper under the part: the container "Bird".
    const sheet = getComputedStyle(document.querySelector('.card-page .sheet > .bird-box')).backgroundColor
    const sea = getComputedStyle(the.querySelector('.mf-view.on svg.rangemap')).backgroundColor
    const coast = getComputedStyle(the.querySelector('.mf-view.on svg.rangemap .coast path')).fill
    return { sheet, sea, coast, all: drawn.map(e => `${e.localName}.${e.getAttribute('class')}: ${SET.map(property => getComputedStyle(e)[property]).join(' | ')}`) }
  })
  const light = { seen: await colours(), range: null as Awaited<ReturnType<typeof colours>> }
  await chip(page, 'Range (books)').click()
  await atRest(page)
  light.range = await colours()

  await page.emulateMedia({ colorScheme: 'dark' })
  await twoFrames(page)
  expect(await page.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches), 'the device asks for dark').toBe(true)
  expect(await colours()).toEqual(light.range)
  await chip(page, 'Sightings').click()
  await atRest(page)
  expect(await colours()).toEqual(light.seen)
  // Light: the sheet and the map's sea are pale, the words on them dark.
  const sum = (css: string) => css.match(/[\d.]+/g).slice(0, 3).reduce((all, n) => all + Number(n), 0)
  expect(sum(light.seen.sheet)).toBeGreaterThan(600)
  expect(sum(light.seen.sea)).toBeGreaterThan(600)
  expect(sum(await frame(page).locator('.seen-line').evaluate(line => getComputedStyle(line).color))).toBeLessThan(300)
})

test('the view that comes in slides the last of its way, and nothing slides for a visitor who asked for less motion', async ({
  page, context, baseURL,
}) => {
  const bird = BOTH[0]
  await visitor(context, baseURL)
  await serveMadeUp(context)
  await open(page, bird.id)
  await toFrame(page)
  // Read in the same task as the press, before a frame is drawn: what the incoming view is given.
  const turn = (to: string) => frame(page).evaluate((the, to) => {
    const chips = Array.from(the.querySelectorAll<HTMLElement>('.mf-chip'))
    chips.find(button => button.textContent === to).click()
    const view = the.querySelector('.mf-view.on')
    return { slides: view.getAnimations().length, from: Array.from(view.classList).filter(name => name.startsWith('from-')) }
  }, to)
  expect(await turn('Range (books)')).toEqual({ slides: 1, from: ['from-right'] })
  expect(await turn('Sightings')).toEqual({ slides: 1, from: ['from-left'] })
  // The page gets no wider while a view slides in.
  expect(await page.evaluate(() => document.querySelector('.card-page').scrollWidth - document.querySelector('.card-page').clientWidth)).toBe(0)

  await page.emulateMedia({ reducedMotion: 'reduce' })
  expect(await turn('Range (books)')).toEqual({ slides: 0, from: [] })
  expect(await turn('Sightings')).toEqual({ slides: 0, from: [] })
  expect(await state(page)).toEqual(SEEN_ON(bird))
})

test('on paper the frame is the view that is on, with its map’s lands, and nothing to turn it with', async ({ page, context, baseURL }) => {
  const bird = BOTH[0]
  await visitor(context, baseURL)
  await serveMadeUp(context)
  await open(page, bird.id)
  await expect(frame(page)).toBeAttached()
  // The page is at its top and the frame far below it: no map has its lands yet. The lands are asked for when
  // the page is about to be printed, before the page is laid out for paper (laid out so, the whole sheet is
  // near, and the lands would be asked for either way).
  await twoFrames(page)
  expect(await landsIn(page, SEEN_MAP), 'the lands before the page was scrolled or printed').toBe(0)
  const onPaper = async (map: string) => {
    await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
    await landsArrive(page, map)
    await page.emulateMedia({ media: 'print' })
    const drawn = await frame(page).evaluate(the => ({
      controls: Array.from(the.querySelectorAll('.mf-chips, .mf-arrow')).filter(e => e.checkVisibility()).length,
      views: Array.from(the.querySelectorAll('.mf-view')).filter(e => e.checkVisibility()).map(e => e.classList[1]),
    }))
    return drawn
  }
  expect(await onPaper(SEEN_MAP)).toEqual({ controls: 0, views: ['mf-seen'] })
  expect(await landsIn(page, RANGE_MAP)).toBe(0)
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
  await page.emulateMedia({ media: 'screen' })

  await toFrame(page)
  await chip(page, 'Range (books)').click()
  expect(await onPaper(RANGE_MAP)).toEqual({ controls: 0, views: ['mf-range'] })
  expect(await landsIn(page, SEEN_MAP)).toBe(0)
})

// ---- made-up counts say so ----

test('a page that is served the made-up maps says so on every one, and the look finds a map that does not', async ({ page, context, baseURL }) => {
  await visitor(context, baseURL)
  await serveMadeUp(context)
  for (const bird of [BOTH[0], ALONE]) {
    const without = bird === ALONE ? await shownWithoutItsPart(context) : null
    await open(page, bird.id)
    await toFrame(page)
    await without?.alone(page)
    expect(await withoutBand(page), bird.name).toEqual([])
    await expect(frame(page).locator('.seen-head')).toContainText('(made-up counts, not data)')
    expect(await side(page).locator(`${SEEN_MAP} > title`).textContent(), bird.name).toContain('drawn from made-up counts, not data')
    const band = await side(page).locator(SEEN_MAP).evaluate(map => {
      const [over, figure] = [getComputedStyle(map.parentElement, '::after'), map.parentElement.getBoundingClientRect()]
      return { words: over.content, across: Math.round(parseFloat(over.width)) >= Math.round(figure.width) - 1 }
    })
    expect(band, bird.name).toEqual({ words: `"${BAND}"`, across: true })
  }
  // The file a made-up page is served says of itself that it is made up, which no file of the site does.
  expect(madeUpFile('index').made_up).toBe(true)
  expect(madeUpFile(slugOf(ALONE)).made_up).toBe(true)

  await page.addStyleTag({ content: 'app-bird-side figure.mapfig:has(> svg.seenmap)::after { content: none !important }' })
  expect(await withoutBand(page)).toEqual([`map-${slugOf(ALONE)}-seen`])
})

// ---- the build as it is ----

// Which birds the build's own list names. The tests below follow the list: a bird it does not name has the page
// it had before there was a frame. Since the first downloads of counts were taken in the list names most birds,
// the birds of this file among them. So the first of the tests also takes, of the cards in their order, the first
// that has the part "The bird" and that the list does not name, and the first without the part that it does not
// name, where there is such a card. (e2e/sightings-maps.spec.ts holds the build's own pages of birds with a map.)
const LISTED: Record<string, string> = JSON.parse(repo('src/assets/data/bird-sightings/index.json')).birds
const unnamed = (withThePart: boolean) => CARDS
  .filter(c => !(c['Scientific name'] in LISTED) && c['Scientific name'] in PARTS === withThePart).slice(0, 1).map(c => card(c['Common name']))
const NOT_LISTED = [...new Map([...BOTH.slice(0, 2), RANGE_ONLY, ALONE].filter(bird => !(bird.scientific in LISTED))
  .concat(unnamed(true), unnamed(false)).map(bird => [bird.id, bird])).values()]

for (const bird of NOT_LISTED) {
  test(`on the build as it is, a bird the list of sightings does not name has no frame, no chip and no arrow (${bird.name})`, async ({
    page, context, baseURL, guard,
  }) => {
    await visitor(context, baseURL)
    await open(page, bird.id)
    if (bird.slug) await expect(side(page).locator('#sources')).toBeAttached()
    // The list is asked for with the first card's page of a visit, and it is the one request the page makes for the sightings.
    await expect.poll(() => guard.requests.filter(url => url.includes('/bird-sightings/')).map(url => url.split('/assets/')[1])).toEqual(['data/bird-sightings/index.json'])
    await page.waitForLoadState('networkidle')
    await expect(page.locator('.map-frame, .mf-chip, .mf-arrow, .mf-view, .mf-said, svg.seenmap, .seen')).toHaveCount(0)
    await expect(side(page)).toHaveCount(bird.slug ? 1 : 0)
    if (!bird.slug) expect(guard.requests.filter(url => /\/assets\/(data\/)?bird-side\//.test(url)), 'a card without the part asks for nothing of the part').toEqual([])
    expect(guard.requests.filter(url => url.includes('/bird-sightings/')).length).toBe(1)

    // A second card of the visit does not ask for the list again.
    await page.keyboard.press('Escape')
    await openFromList(page, (NOT_LISTED.find(other => other !== bird) ?? bird).id)
    await page.waitForLoadState('networkidle')
    expect(guard.requests.filter(url => url.includes('/bird-sightings/')).length).toBe(1)
  })
}

test('the build’s own list of sightings holds no made-up bird, and the list page asks for nothing of the sightings', async ({
  page, context, baseURL, guard, request,
}) => {
  const list = await (await request.get('assets/data/bird-sightings/index.json')).json()
  expect(list.made_up, 'the list of the build says nothing of made-up counts').toBeUndefined()
  expect(list.birds).toEqual(LISTED)
  await visitor(context, baseURL)
  await page.goto('')
  await expect(page.locator('.card-grid .card-tile').first()).toBeVisible()
  await page.waitForLoadState('networkidle')
  expect(guard.requests.filter(url => /bird-sightings|bird-side/.test(url))).toEqual([])
})
