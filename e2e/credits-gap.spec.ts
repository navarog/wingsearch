import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Page } from '@playwright/test'
import { roomForALateCredit } from './credit-room'
import { test, expect, PARTS_OF_A_PAGE } from './fixtures'
import { goOnTo, resizeTo, shows } from './open-page'

// Under the credit of a plate, on a bird's page that goes on under its plate.
//
// A bird's plate stands in the container "Bird" of its page, and on most pages something stands under
// it: the part about the bird, or the bird's map of recorded sightings alone. The plate's credit is in
// a file that is asked for with the first plate of a visit. While a page was shown without waiting for
// that file, it held the room of the longest credit under every plate, so that nothing under the plate
// moved when the credit came, and under every shorter credit the rest of that room was empty paper
// above what follows (on 13 Dec 2026, on a phone 390px wide, 114 to 258px of it on each of the 492
// pages with a plate and the part).
//
// A page waits for the credit now, as it waits for its symbols and its fonts, and two statements hold,
// both of which these tests measure:
//
// - under a credit that is there when the page is shown no room is left empty: what follows the plate
//   begins the page's ordinary distance under the credit's last line;
// - nothing under the plate moves when a credit comes: a page that had to be shown without its credit
//   (the files did not answer within the page's limit) holds the room from the frame it is shown in.
//
// The gap is measured as a reader sees it: below 860px from the lower edge of the credit's last line
// to the upper edge of what follows the plate; from 860px, where the plate has a column of its own
// beside the fan art, from the lower of the two columns' ends. The ordinary distance is the same
// measure with no room held, which the test sets itself; a gap is held to that distance and a pixel.
//
// The birds are found in the files the build ships, by what those files say of them, so that no test
// rests on a named bird having a plate or the part. e2e/bird-side.spec.ts holds the late credit on
// every bird that has a plate and the part, at every width.

const ROOT = join(__dirname, '..')
const repo = (file: string) => readFileSync(join(ROOT, file), 'utf8')
const data = (file: string) => JSON.parse(repo(`src/assets/data/${file}`))

type Credit = { page: string, edited?: string[], scene?: string, also?: string[], licence?: { url: string, offered?: { url: string } } }
type Card = { id: number, name: string, scientific: string, hummingbird: boolean }

const CARDS: Card[] = ['master.json', 'hummingbirds.json']
  .flatMap(file => (data(file) as Record<string, string | number>[]).map(card => ({
    id: Number(card.id), name: String(card['Common name']), scientific: String(card['Scientific name']), hummingbird: file === 'hummingbirds.json',
  })))
  .sort((a, b) => a.id - b.id)
const PART: Record<string, string> = data('bird-side/index.json').birds
const SEEN: Record<string, string> = data('bird-sightings/index.json').birds
const CREDITS: Record<string, Credit> = data('plates.json').plates
const hasPlate = (card: Card) => card.id in CREDITS
const hasPart = (card: Card) => card.scientific in PART

/** Every card with a plate and the part about the bird, in the order of the cards' numbers. */
const BOTH = CARDS.filter(card => hasPlate(card) && hasPart(card))
/** How much a credit says: the letters of its entry in the file of credits, its addresses left out. */
const says = ({ id }: Card) => {
  const { licence, ...credit } = CREDITS[id]
  return JSON.stringify({ ...credit, page: '', licence: licence && { ...licence, url: '', offered: licence.offered && { ...licence.offered, url: '' } } }).length
}
const mostFirst = (cards: Card[]) => [...cards].sort((a, b) => says(b) - says(a) || a.id - b.id)

type Pick = Card & { why: string }
/** The pages these tests open, each for what the files say of it. A card that is found twice is opened once, for the first reason. */
const PICKS: Pick[] = []
const pick = (card: Card | undefined, why: string) => {
  if (card && !PICKS.some(({ id }) => id === card.id)) PICKS.push({ ...card, why })
}
const BIRDS = BOTH.filter(card => !card.hummingbird)
const HUMMINGBIRDS = BOTH.filter(card => card.hummingbird)
// On 13 Dec 2026 the first is the Acorn Woodpecker, the bird of the report these tests were written for.
pick(BOTH[0], 'the first card that has a plate and the part')
pick(mostFirst(BIRDS)[0], 'the bird’s credit that says the most')
pick(mostFirst(BIRDS)[1], 'the bird’s credit that says the most but one')
pick(mostFirst(BIRDS).at(-1), 'the bird’s credit that says the least')
pick(BIRDS.find(({ id }) => CREDITS[id].edited?.length > 1), 'a plate that was edited after the cut')
pick(BIRDS.find(({ id }) => CREDITS[id].licence), 'a scan under a licence that asks for credit')
pick(BIRDS.find(({ id }) => CREDITS[id].scene), 'a plate whose painted scene was left out')
pick(BIRDS.find(({ id }) => CREDITS[id].also?.length), 'a plate that shows another species too')
pick(mostFirst(HUMMINGBIRDS)[0], 'the hummingbird’s credit that says the most')
pick(mostFirst(HUMMINGBIRDS).at(-1), 'the hummingbird’s credit that says the least')
// A bird without the part whose page ends with its map of recorded sightings: the map stands under the plate as the part does.
const MAP_ALONE = CARDS.find(card => hasPlate(card) && !hasPart(card) && card.scientific in SEEN)
pick(MAP_ALONE, 'a plate with the bird’s map of recorded sightings alone under it')
// And five more, spread evenly over the cards that have both.
for (let n = 1; n <= 5; n++) pick(BOTH[Math.floor(n * BOTH.length / 6)], 'one of five spread over the cards that have a plate and the part')

/** A plate with nothing under it: no part about the bird and no map. Such a page is as it was. */
const ENDS_WITH_ITS_PLATE = CARDS.filter(card => hasPlate(card) && !hasPart(card) && !(card.scientific in SEEN))

// The rooms the page's stylesheet holds for a credit, as it writes them: in the plate's own column from 860px, for
// a bird's page and for a hummingbird's, and below 860px on a page that goes on under its plate.
const SHEET = repo('src/app/bird-card/bird-card-detail/bird-card-detail.component.scss')
const room = (selector: string) => Number(SHEET.match(new RegExp(`\\n\\s*${selector.replace(/[.()>]/g, '\\$&')} \\{\\s*--caption-room: (\\d+)px;`))[1])
const ROOM = {
  column: room('.with-plate .bird-box > .hero'),
  hummingbirdsColumn: room('.with-plate .hummingbird .bird-box > .hero'),
  below: room('.with-plate .bird-box:has(> .bird-side) > .hero'),
}
const roomAt = (width: number, hummingbird: boolean) => width < 860 ? ROOM.below : hummingbird ? ROOM.hummingbirdsColumn : ROOM.column

/** How long a card's page keeps itself back for a file at most (`WHOLE_WITHIN` in the page's component). */
const WHOLE_WITHIN = 3000

const twoFrames = (page: Page) => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))

/** What stands under the plate of the open page, and where every part of the page begins. */
const under = (page: Page) => page.locator('.card-page').evaluate((scroller, partsOfAPage) => {
  const tenth = (n: number) => Math.round(n * 10) / 10
  const paper = scroller.querySelector('.sheet')
  const top = paper.getBoundingClientRect().top
  const caption = paper.querySelector('app-page-plate figcaption')
  const follows = paper.querySelector('app-bird-side')
  const parts = Array.from(paper.querySelectorAll(partsOfAPage)).map(el => `${el.tagName.toLowerCase()} at ${tenth(el.getBoundingClientRect().top - top)}`)
  if (!caption) return { plate: false, late: scroller.classList.contains('credit-late'), parts }
  const box = caption.getBoundingClientRect()
  const lines = Array.from(caption.children)
  const last = Math.max(box.top, ...lines.map(line => line.getBoundingClientRect().bottom))
  // From 860px the plate has a column of its own beside the fan art, and what follows begins under the lower of the two.
  const fanArt = innerWidth >= 860 ? paper.querySelector('.bird-box > .fan-art-part')?.getBoundingClientRect().bottom ?? 0 : 0
  return {
    plate: true,
    /** Whether the page says that it was shown before its credit came. */
    late: scroller.classList.contains('credit-late'),
    credit: !!caption.querySelector('.credit')?.textContent,
    picture: !!paper.querySelector('app-page-plate img'),
    /** The room held for the credit, the height of its lines, of its box, and its width. */
    room: parseFloat(getComputedStyle(caption).minHeight) || 0,
    lines: tenth(last - box.top),
    tall: tenth(box.height),
    wide: tenth(box.width),
    /** From the end of what stands above to the top of what follows the plate; `null` where nothing follows. */
    gap: follows?.firstElementChild ? tenth(follows.getBoundingClientRect().top - Math.max(last, fanArt)) : null,
    /** From the end of the credit's box to the top of what follows, where the plate's box is what stands above it. */
    afterBox: follows?.firstElementChild ? tenth(follows.getBoundingClientRect().top - Math.max(box.bottom, fanArt)) : null,
    parts,
  }
}, PARTS_OF_A_PAGE)
type Under = Awaited<ReturnType<typeof under>>

/** The page under its plate once it has stopped changing: two readings in a row that are the same. */
async function atRest(page: Page): Promise<Under> {
  await page.evaluate(() => document.fonts.ready)
  await twoFrames(page)
  let last = ''
  let found: Under
  await expect.poll(async () => {
    found = await under(page)
    const now = JSON.stringify(found)
    const same = now === last
    last = now
    return same
  }, 'the page comes to rest').toBe(true)
  return found
}

/** The same with no room held for the credit, which the test takes away for the look: the ordinary distance is its gap. */
async function withNoRoom(page: Page): Promise<Under> {
  const style = await page.addStyleTag({ content: 'app-page-plate.hero { --caption-room: 0px !important; }' })
  const found = await atRest(page)
  await style.evaluate((node: Element) => node.remove())
  await twoFrames(page)
  return found
}

/** What follows the plate is in the page: the part about the bird, or the bird's map alone. */
const follows = (page: Page) => expect(page.locator('.card-page app-bird-side > *').first(), 'what follows the plate is in the page').toBeAttached()

/** The page of a card, loaded by its address, whole and at rest, with its credit and what follows the plate. */
async function open(page: Page, { id }: Card, language = '') {
  await page.goto(`card/${id}${language ? `?lang=${language}` : ''}`)
  if (language) await expect(page.locator('html')).toHaveAttribute('lang', language)
  await shows(page, id, { plate: true })
  await follows(page)
  // The page is drawn in the language in the pass after its file has come.
  await twoFrames(page)
}

const PHONE = [[390, 844], [375, 812], [320, 640]]
const DESK = [[1280, 800], [1440, 900], [1000, 800], [860, 800], [859, 800], [761, 800]]

/** Holds a page whose credit was there when it was shown to having no room under the credit, at each size in turn. */
async function noRoomLeftEmpty(page: Page, name: string, sizes: number[][]) {
  for (const [width, height] of sizes) {
    await resizeTo(page, width, height)
    const held = await atRest(page)
    const plain = await withNoRoom(page)
    const at = `${name} at ${width}px`
    expect(held.credit && plain.credit, `${at}: the credit is under the plate`).toBe(true)
    expect(plain.gap, `${at}: the ordinary distance, from the end of the credit to what follows the plate with no room held`).toBeGreaterThan(0)
    expect(Math.abs(held.gap - plain.gap), `${at}: the gap under the credit is ${held.gap}px, and the ordinary distance is ${plain.gap}px`)
      .toBeLessThanOrEqual(1)
    expect(held.room, `${at}: the room held under a credit that was there when the page was shown`).toBe(0)
    expect(Math.abs(held.tall - held.lines), `${at}: the credit’s box is ${held.tall}px tall and its lines ${held.lines}px`).toBeLessThanOrEqual(0.5)
    expect(held.late, `${at}: the page does not say that its credit was late`).toBe(false)
    expect(held.parts, `${at}: every part of the page begins where it begins with no room held`).toEqual(plain.parts)
  }
}

// ---- the credit in time ----

test('the pages these tests open are found in the files the build ships, and are enough', () => {
  expect(BOTH.length, 'cards that have a plate and the part').toBeGreaterThanOrEqual(12)
  expect(PICKS.length, `the pages: ${PICKS.map(({ name, why }) => `${name} (${why})`).join('; ')}`).toBeGreaterThanOrEqual(12)
  expect(PICKS.filter(hasPart).length, 'of them with the part about the bird').toBeGreaterThanOrEqual(12)
  expect(ROOM.column, 'the room of the plate’s column on a bird’s page').toBeGreaterThan(100)
  expect(ROOM.hummingbirdsColumn, 'and on a hummingbird’s').toBeGreaterThan(100)
  expect(ROOM.below, 'the room below 860px is the column’s').toBe(ROOM.column)
})

// A test a page, on both screens: the page is loaded once at the screen's own size, and its window is then made
// each other size in turn (e2e/open-page.ts says what was measured of a page whose window changes).
for (const card of PICKS) {
  test(`under a plate’s credit that is there when the page is shown no room is left empty (${card.name}: ${card.why})`, async ({ page, isMobile }) => {
    test.setTimeout(60_000)
    await open(page, card)
    await noRoomLeftEmpty(page, card.name, isMobile ? PHONE : DESK)
  })
}

// Some of a credit's words follow the language, and take more lines in one than in another.
test('in another language no room is left empty under a credit that is there when the page is shown', async ({ page, isMobile }) => {
  test.setTimeout(90_000)
  for (const card of PICKS.slice(0, 3)) {
    await open(page, card, 'de')
    await noRoomLeftEmpty(page, `${card.name} in German`, isMobile ? [PHONE[0], PHONE[2]] : [DESK[0], DESK[3], DESK[4]])
  }
})

// ---- the page waits for the credit ----

/** One frame of a card's page: whether the page is held back, whether it has a plate's place, a credit in it, and the room held. */
type PlateFrame = { held: boolean, plate: boolean, credit: boolean, room: number, at: number }
const plateFrames = (page: Page) => page.evaluate(() => (window as unknown as { plateFrames: PlateFrame[] }).plateFrames)

/** Runs in the page before anything of it does, and writes every frame of a card's page down as `window.plateFrames`. */
const watchThePlate = () => {
  const frames: PlateFrame[] = []
  Object.assign(window, { plateFrames: frames })
  const look = () => {
    const page = document.querySelector('.card-page')
    if (page) {
      const caption = page.querySelector('app-page-plate figcaption')
      frames.push({
        held: page.classList.contains('arriving'),
        plate: !!caption,
        credit: !!caption?.querySelector('.credit')?.textContent,
        room: caption ? parseFloat(getComputedStyle(caption).minHeight) || 0 : 0,
        at: Math.round(performance.now()),
      })
    }
    if (frames.length < 3000) requestAnimationFrame(look)
  }
  requestAnimationFrame(look)
}

type Moved = { at: number, what: string }
/**
 * Runs in the page before anything of it does, and writes down every layout shift the browser reports: when it
 * happened, by the page's own clock, and what moved. A test reads the shifts of a stretch of time in which it did
 * nothing to the page itself, so it reads every one of them, also one the browser takes for the answer to an
 * input: a window that the test made another size shortly before is such an input to the browser.
 */
const watchTheShifts = () => {
  const shifts: Moved[] = []
  const note = (entries: PerformanceEntry[]) => {
    for (const entry of entries as (PerformanceEntry & { sources?: { node?: Node }[] })[]) {
      const moved = (entry.sources ?? []).map(({ node }) => node instanceof Element ? node : node?.parentElement)
      shifts.push({
        at: entry.startTime,
        what: moved.map(el => el ? `${el.tagName.toLowerCase()}.${el.getAttribute('class') ?? ''}` : '(gone)').join(', ') || '(not named)',
      })
    }
  }
  const observer = new PerformanceObserver(list => note(list.getEntries()))
  observer.observe({ type: 'layout-shift', buffered: true })
  // The browser hands its reports over when it next has the time: a reader takes what is still waiting.
  Object.assign(window, { shiftsSoFar: () => (note(observer.takeRecords()), shifts) })
}
/** The layout shifts the browser reported between two moments of the page's own clock. */
const shiftsBetween = (page: Page, since: number, until: number) => page.evaluate(([from, to]) =>
  (window as unknown as { shiftsSoFar: () => Moved[] }).shiftsSoFar().filter(({ at }) => at >= from && at <= to), [since, until])
const pageClock = (page: Page) => page.evaluate(() => performance.now())

/** The file of credits, held back for every page that asks until `arrive()` lets it go. */
async function heldCredits(page: Page) {
  const file = { asked: 0, held: false, arrive: () => {} }
  const gone = new Promise<void>(done => { file.arrive = done })
  await page.route(/\/assets\/data\/plates\.json$/, async route => {
    file.asked++
    file.held = true
    await gone
    file.held = false
    await route.continue()
  })
  return file
}

/** Waits until the open page has everything it waits for but the credit: the frames in which a page that did not wait would show itself. */
async function allButTheCredit(page: Page, file: { held: boolean }) {
  await follows(page)
  await expect(page.locator('.card-page .rail.links-pending')).toHaveCount(0)
  await expect.poll(() => file.held, 'the page has asked for the file of credits').toBe(true)
  await page.evaluate(() => document.fonts.ready)
  await page.evaluate(() => new Promise<void>(done => {
    let frames = 0
    const frame = () => ++frames < 12 ? requestAnimationFrame(frame) : done()
    requestAnimationFrame(frame)
  }))
}

test('a page waits for its plate’s credit before it shows itself: no frame shows the plate’s place without its credit', async ({ page, isMobile }) => {
  test.setTimeout(90_000)
  const card = PICKS[0]
  await page.addInitScript(watchThePlate)
  let waited = false
  // A page gives up waiting after three seconds and shows what it has. On a machine that is busy enough everything
  // else can take that long, and then the page is opened once more.
  for (let again = 0; again < 3 && !waited; again++) {
    await page.unrouteAll({ behavior: 'wait' })
    const file = await heldCredits(page)
    await page.goto(`card/${card.id}`)
    await allButTheCredit(page, file)
    const [stillHeld, since] = await page.evaluate(() => [!!document.querySelector('.card-page.arriving'), performance.now()] as const)
    waited = since < WHOLE_WITHIN - 500
    if (waited) expect(stillHeld, `${card.name}: the page is held back while its credit is still to come and its limit has not run out`).toBe(true)
    file.arrive()
    if (!waited) continue
    await shows(page, card.id, { plate: true })
    const frames = await plateFrames(page)
    expect(frames.filter(frame => frame.held).length, 'frames in which the page was held back').toBeGreaterThan(10)
    expect(frames.filter(frame => !frame.held).length, 'frames in which the page was shown').toBeGreaterThan(0)
    expect(frames.filter(frame => !frame.held && frame.plate && !frame.credit), 'frames that show the plate’s place without its credit').toEqual([])
    expect(frames.filter(frame => !frame.held && frame.room > 0), 'frames that show a room held under the credit').toEqual([])
    await noRoomLeftEmpty(page, card.name, [isMobile ? PHONE[0] : DESK[0]])
  }
  expect(waited, 'three loads, and on each the page’s three seconds were nearly over before everything but the credit was there').toBe(true)
})

// ---- the credit late ----

// The file of credits does not answer within the page's limit: the page shows itself without the credit, with
// the room of the longest credit held under the plate from its first frame, and the credit comes into that room.
// Three pages, at every width the test of every bird walks (e2e/bird-side.spec.ts): the page is loaded once and
// its window made each size in turn, before the credit and after it.
const LATE_WIDTHS = {
  desktop: [[1280, 800], [761, 800], [859, 800], [860, 800], [1000, 800], [1440, 800]],
  phone: [[390, 844], [320, 640], [760, 900], [860, 800]],
}
for (const card of [PICKS[0], mostFirst(BIRDS)[0], mostFirst(HUMMINGBIRDS).at(-1)].filter((found, n, all) => found && all.indexOf(found) === n)) {
  test(`a credit that comes after its page is shown comes into the room held for it, and nothing under the plate moves (${card.name})`, async ({ page, isMobile }) => {
    test.setTimeout(90_000)
    const sizes = isMobile ? LATE_WIDTHS.phone : LATE_WIDTHS.desktop
    await page.addInitScript(watchThePlate)
    await page.addInitScript(watchTheShifts)
    const file = await heldCredits(page)
    await page.goto(`card/${card.id}`)
    await allButTheCredit(page, file)
    // The page shows itself at its limit, without the credit.
    await expect(page.locator('.card-page.arriving'), 'the page shows what it has when its limit has run out').toHaveCount(0, { timeout: 15_000 })
    await shows(page, card.id)
    const before = new Map<number, Under>()
    for (const [width, height] of sizes) {
      await resizeTo(page, width, height)
      before.set(width, await atRest(page))
    }
    await resizeTo(page, sizes[0][0], sizes[0][1])
    // The credit comes with its place in the window's middle and what follows the plate in the window under it:
    // a browser reports a layout shift only of what is in the window.
    await page.locator('.card-page app-page-plate figcaption').evaluate(place => place.scrollIntoView({ block: 'center' }))
    await atRest(page)
    const since = await pageClock(page)
    file.arrive()
    await shows(page, card.id, { plate: true })
    await atRest(page)
    expect(await shiftsBetween(page, since, await pageClock(page)),
      `${card.name} at ${sizes[0][0]}px: the layout shifts the browser reports from when the credit is let go until the page is at rest with it`).toEqual([])
    const after = new Map<number, Under>()
    for (const [width, height] of sizes) {
      await resizeTo(page, width, height)
      after.set(width, await atRest(page))
    }
    for (const [width] of sizes) {
      const at = `${card.name} at ${width}px`
      const [was, is] = [before.get(width), after.get(width)]
      expect([was.credit, was.picture, is.credit], `${at}: no credit and no picture before the file came, and the credit after`).toEqual([false, false, true])
      expect(was.late && is.late, `${at}: the page says that it was shown before its credit came`).toBe(true)
      expect(was.room, `${at}: the room held while the credit is still to come`).toBe(roomAt(width, card.hummingbird))
      expect(was.tall, `${at}: the credit’s empty place is as tall as the room`).toBe(was.room)
      expect(is.room, `${at}: the room is held once the credit is there`).toBe(was.room)
      expect(is.lines, `${at}: the credit’s lines end inside the room`).toBeLessThanOrEqual(is.room + 0.5)
      expect(is.tall, `${at}: the credit’s box is as tall as the room`).toBe(is.room)
      expect(is.parts, `${at}: where the parts of the page begin once the credit is there`).toEqual(was.parts)
      expect(is.afterBox, `${at}: what follows the plate stands as far under the credit’s box as before`).toBe(was.afterBox)
    }
    // From the first frame that showed the page, the room was held: nothing was shown and then moved.
    const frames = await plateFrames(page)
    const shown = frames.filter(frame => !frame.held)
    expect(shown.filter(frame => frame.plate && !frame.credit).length, 'frames that showed the page before its credit came').toBeGreaterThan(0)
    expect(shown.filter(frame => frame.plate && frame.room === 0), 'frames that showed the plate with no room held under it').toEqual([])
    const firstHeld = frames.findIndex(frame => frame.held)
    expect(firstHeld, 'the page was held back').toBeGreaterThanOrEqual(0)
    expect(frames.findIndex(frame => !frame.held && frame.plate), 'and shown with its plate’s place after that').toBeGreaterThan(firstHeld)
  })
}

/** Runs in the page before anything of it does, and writes down how long each card's page was held back, by the page's own clock. */
const watchTheWait = () => {
  const waits: number[] = []
  Object.assign(window, { pageWaits: waits })
  let since: number | null = null
  new MutationObserver(() => {
    const held = !!document.querySelector('.card-page.arriving')
    if (held && since === null) since = performance.now()
    else if (!held && since !== null && document.querySelector('.card-page')) {
      waits.push(Math.round(performance.now() - since))
      since = null
    }
  }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] })
}
const pageWaits = (page: Page) => page.evaluate(() => (window as unknown as { pageWaits: number[] }).pageWaits)

test('files of credits that do not answer hold the first page for its limit and no page after it, and each such page holds the room', async ({ page, isMobile }) => {
  test.setTimeout(120_000)
  const [first, ...next] = [PICKS[0], BOTH[Math.floor(BOTH.length / 2)], BOTH.at(-1)]
  const width = page.viewportSize().width
  await page.addInitScript(watchTheWait)
  const file = await heldCredits(page)
  await page.goto(`card/${first.id}`)
  await allButTheCredit(page, file)
  await expect(page.locator('.card-page.arriving')).toHaveCount(0, { timeout: 15_000 })
  await shows(page, first.id)
  // The page is as it was before pages waited for the credit: the plate's place, empty, over the room of the longest credit.
  const emptyPlace = async (card: Card) => {
    const found = await atRest(page)
    const at = `${card.name}, whose credit has not come`
    expect([found.credit, found.picture], `${at}: no credit and no picture`).toEqual([false, false])
    expect(found.late, `${at}: the page says that it was shown before its credit came`).toBe(true)
    expect(found.room, `${at}: the room held under the plate`).toBe(roomAt(width, card.hummingbird))
    expect(found.tall, `${at}: the credit’s empty place is as tall as the room`).toBe(found.room)
    return found
  }
  const firstPage = await emptyPlace(first)
  // The page's own three seconds began before the pass that drew it, and this clock begins when that pass is seen:
  // the number is the three seconds less that pass, which a slow machine makes long. Half a second of room tells
  // the first page from the pages after it, which are shown within a few hundred milliseconds.
  expect((await pageWaits(page)).at(-1), 'the first page waits for the files as long as a page waits for anything').toBeGreaterThanOrEqual(WHOLE_WITHIN - 500)

  // The requests are still out. They have had their time: the pages after the first are not held for them.
  for (const card of next) {
    await goOnTo(page, card.id)
    await follows(page)
    await emptyPlace(card)
    expect(file.asked, 'one request for the visit').toBe(1)
  }
  const later = (await pageWaits(page)).slice(1)
  expect(later.length, 'pages after the first').toBe(next.length)
  for (const held of later)
    expect(held, `the pages after the first were held for ${later.join(', ')} ms`).toBeLessThan(WHOLE_WITHIN / 2)

  // The file comes after all: the credit of the open page comes into its room, and nothing under the plate moves.
  const before = await atRest(page)
  file.arrive()
  await shows(page, next.at(-1).id, { plate: true })
  const after = await atRest(page)
  expect(after.parts, 'where the parts of the page begin once the credit is there').toEqual(before.parts)
  expect([after.credit, after.room, after.late], 'the credit in the room that was held').toEqual([true, before.room, true])
  // And the page that is opened next has its credit when it is shown, and holds no room.
  await goOnTo(page, first.id, { plate: true })
  await follows(page)
  await noRoomLeftEmpty(page, `${first.name}, opened again once the credits are here`, [isMobile ? PHONE[0] : DESK[0]])
  expect(firstPage.parts.length, 'parts of the first page').toBeGreaterThan(5)
})

test('the next card opened from a page has its credit when it is shown, and no room is left empty under it', async ({ page, isMobile }) => {
  test.setTimeout(90_000)
  const size = isMobile ? PHONE[0] : DESK[0]
  await page.addInitScript(watchThePlate)
  await open(page, PICKS[0])
  await noRoomLeftEmpty(page, PICKS[0].name, [size])
  for (const card of PICKS.slice(1, 5)) {
    await goOnTo(page, card.id, { plate: true })
    await follows(page)
    await noRoomLeftEmpty(page, `${card.name}, opened from the page of another card`, [size])
  }
  const frames = await plateFrames(page)
  expect(frames.filter(frame => !frame.held && frame.plate && !frame.credit), 'frames that show a plate’s place without its credit').toEqual([])
})

test('a file of credits that cannot be fetched gives the plate’s place up before the page is shown, and the part stands where it stands without a plate',
  async ({ page, guard }) => {
    const card = PICKS[0]
    guard.mayFail.push(/\/assets\/data\/plates\.json$/)
    await page.addInitScript(watchThePlate)
    await page.route(/\/assets\/data\/plates\.json$/, route => route.fulfill({ status: 500, body: '' }))
    await page.goto(`card/${card.id}`)
    await shows(page, card.id)
    await follows(page)
    const found = await atRest(page)
    expect([found.plate, found.late], 'no plate, and no credit that is late').toEqual([false, false])
    await expect(page.locator('.card-page.with-plate')).toHaveCount(0)
    expect((await plateFrames(page)).filter(frame => !frame.held && frame.plate), 'frames that show a plate’s place').toEqual([])
  })

// ---- the room is enough ----

// The room a page holds when it has to be shown before its credit comes is the height of the longest credit, so no
// credit may be taller: it would push down what follows the plate after all. e2e/bird-side.spec.ts holds every
// credit of a bird that has the part to that room, at every width and in every language. These are the other pages
// that go on under their plate: the birds whose map of recorded sightings stands alone there. Each is opened with
// its credit, and the credit's lines are held to the room the page would hold without it (credit-room.ts), where a
// credit is narrowest: in the plate's own column, at 860px, and on a screen 320px wide.
const MAPS_ALONE = CARDS.filter(card => hasPlate(card) && !hasPart(card) && card.scientific in SEEN)
const MAPS_A_TEST = 30
for (let first = 0; first < MAPS_ALONE.length; first += MAPS_A_TEST) {
  const cards = MAPS_ALONE.slice(first, first + MAPS_A_TEST)
  test(`no credit of a plate with a map alone under it is taller than the room a page holds for a credit that is late (${cards[0].name} to ${cards.at(-1).name})`,
    async ({ page, isMobile }) => {
      test.skip(isMobile, 'one screen: the window is made a phone’s width and the width of the plate’s column in turn')
      test.setTimeout(30_000 + cards.length * 3_000)
      const found: string[] = []
      for (const [n, card] of cards.entries()) {
        if (n) await goOnTo(page, card.id, { plate: true })
        else {
          await page.goto(`card/${card.id}`)
          await shows(page, card.id, { plate: true })
        }
        await follows(page)
        for (const [width, height] of [[860, 800], [320, 640]]) {
          await resizeTo(page, width, height)
          const { lines, room, gap } = await atRest(page)
          const held = await roomForALateCredit(page)
          if (held !== roomAt(width, card.hummingbird)) found.push(`${card.name} at ${width}px: a room of ${held}px for a credit that is late`)
          if (lines > held + 0.5) found.push(`${card.name} at ${width}px: a credit ${lines}px tall, where a page that is shown without it holds ${held}px`)
          if (room !== 0 || gap === null) found.push(`${card.name} at ${width}px: a room of ${room}px under a credit the page was shown with`)
        }
      }
      expect(found).toEqual([])
    })
}

// ---- the longest credit, with lines to spare ----

// e2e/bird-side.spec.ts opens every bird that has the part in every language on a screen 320px wide and holds its
// credit to the room, to half a pixel. That is a measure of the browser of these tests, which sets letters on whole
// pixels. A visitor's Chrome sets them between pixels, and a sentence that fills its lines here to the last pixel
// takes a line more there: measured on the Grey Teal's credit in the whole Chromium of the tests' package, where it
// is a line taller than here in most languages and two lines taller in one. So the bird's credit that says the most
// is opened in every language of the site on a screen 320px wide, where a credit is narrowest, and has to leave two
// of its lines free in the room: one is the line that a visitor's browser was measured to set more, and the other is
// the line that the room has to spare over the tallest credit.
//
// The limit of this test: that credit is found by a stand-in for its height. mostFirst() ranks the credits by the
// letters of their entries in the file of credits, their addresses left out, and not by how tall they are on the
// page, which no file says. A credit that is taller on the page and shorter in that file is not opened here: it is
// held by e2e/bird-side.spec.ts, to half a pixel in the browser of these tests, and by the rule that a plate import
// which brings a longer credit measures it in both browsers.
const SAYS_THE_MOST = mostFirst(BIRDS)[0]
const LANGUAGES: string[] = (JSON.parse(repo('i18n/languages.json')) as { code: string }[]).map(language => language.code)
const LANGUAGES_A_TEST = 6
const LINES_TO_SPARE = 2
for (let first = 0; SAYS_THE_MOST && first < LANGUAGES.length; first += LANGUAGES_A_TEST) {
  const codes = LANGUAGES.slice(first, first + LANGUAGES_A_TEST)
  test(`the bird’s credit that says the most leaves two of its lines free in the room for a late credit, on a screen 320px wide (${SAYS_THE_MOST.name}: ${codes.join(', ')})`,
    async ({ page, isMobile }) => {
      test.skip(isMobile, 'one screen: the window is made a phone’s width')
      test.setTimeout(30_000 + codes.length * 8_000)
      const found: string[] = []
      for (const code of codes) {
        await open(page, SAYS_THE_MOST, code === 'en' ? '' : code)
        await resizeTo(page, 320, 640)
        const { lines } = await atRest(page)
        const held = await roomForALateCredit(page)
        // A line of the credit, as the stylesheet sets it: the tallest of its parts' lines.
        const line = await page.locator('.card-page app-page-plate figcaption').evaluate(caption =>
          Math.max(0, ...Array.from(caption.children).map(part => parseFloat(getComputedStyle(part).lineHeight) || 0)))
        if (!(line > 0)) found.push(`${code}: no part of the credit says how tall its lines are`)
        else if (lines + LINES_TO_SPARE * line > held + 0.5) {
          found.push(`${code}: a credit ${lines}px tall, with lines of ${line}px, leaves ${Math.round((held - lines) * 10) / 10}px of the ${held}px `
            + `that a page holds for a credit that is late: less than ${LINES_TO_SPARE} lines`)
        }
      }
      expect(found).toEqual([])
    })
}

// ---- a page that ends with its plate ----

// Nothing stands under such a plate, so no room is left empty between two things. The page is as it was: from
// 860px the plate's column holds the room of the longest credit, and below 860px none is held.
test('a page that ends with its plate keeps the room of the plate’s column from 860px, and holds none below it', async ({ page }) => {
  test.setTimeout(90_000)
  const pages = [ENDS_WITH_ITS_PLATE.find(card => !card.hummingbird), ENDS_WITH_ITS_PLATE.find(card => card.hummingbird)].filter(Boolean)
  test.skip(!pages.length, 'every card with a plate has the part about the bird or a map of recorded sightings')
  for (const card of pages) {
    await page.goto(`card/${card.id}`)
    await shows(page, card.id, { plate: true })
    for (const [width, height] of [[1280, 800], [860, 800], [859, 800], [390, 844]]) {
      await resizeTo(page, width, height)
      const found = await atRest(page)
      const at = `${card.name} at ${width}px`
      expect(found.gap, `${at}: nothing follows the plate`).toBeNull()
      expect(found.room, `${at}: the room held under the credit`).toBe(width < 860 ? 0 : roomAt(width, card.hummingbird))
      expect(found.late, `${at}: the page does not say that its credit was late`).toBe(false)
    }
  }
})
