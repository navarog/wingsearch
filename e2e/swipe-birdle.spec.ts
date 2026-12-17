import { BrowserContext, Page } from '@playwright/test'
import { FILTERS_BESIDE } from '../src/app/search/filters-beside'
import { BIRDLE_LIES, CARRIED_FROM, EDGE_STRIP } from '../src/app/page-swipe/swipe-rules'
import { counted, leave } from './count-stand-in'
import { ZONE, at, birdleDoor, cardsDoor, guess, guessBox, helpSheet, rows, settled, wrongGuesses } from './daily'
import { chipsRail, group, rangeField, setChips } from './filter-controls'
import { test, expect, expectPath, filtersButton, firstPage, languageButton, languagePanel, openFilters, searchBox, tiles } from './fixtures'

// On a touch screen a finger that drags the list's page sideways leads to Birdle, and a finger that
// drags Birdle's page the other way leads back to the list as it was left (since December 2026;
// src/app/page-swipe). Until then the two doors of the band at the page's top were the one way
// between the two. The drag is a door: it is the router's own navigation to the other address, so
// what a door keeps and brings back (filters-kept-across-birdle.spec.ts), a drag keeps and brings
// back. What is its own is held here: which way the finger goes, that the page follows it and the
// other page stands beside it, where a drag never begins, how it ends, and that the page that comes
// does nothing before it is the page.
//
// And two places where the list did not come back where it was left, whichever way a visitor came
// back: by the browser's Back or Forward between the puzzle and the list it was left for, and after
// a reload on Birdle where the list shows its rulings.
//
// A finger is the browser's own touch, sent through its debugging interface, each touch with the
// time it is to carry: so a slow drag, a flick and a finger that rests are told apart by what the
// page is told, and no test waits for a time. A story is at 390 by 844 with touch (the project
// `phone`) unless it says its own.
//
// **No story here installs the tests' clock but the one that plays the game** (19): with that clock
// an event of the page carries the clock's time and not the time its touch was sent with, so a
// drag there is as fast as the machine sends it.

test.use(ZONE)

/** The way a finger goes to bring Birdle: to the left while Birdle lies to the right of the list. */
const TO_BIRDLE = BIRDLE_LIES === 'right' ? -1 : 1
const TO_LIST = -TO_BIRDLE
/** The page that follows the finger, and the layer in which the other page stands beside it. */
const PAGE = 'app-root'
const BESIDE = '.page-beside'
/** A search and three filters: a list of 185 cards. */
const VIEW = './?find=e&habitat=wetland&power=brown&eggs=2-3'

const phoneOnly = () => test.skip(({ isMobile }) => !isMobile, 'a finger: the project with touch, at 390 by 844')

/** Two frames of the page: the pass that draws what was done to it comes before them. */
const pass = (page: Page) => page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))

interface Read {
  query: string, field: string | null, pressed: string[], chips: string[], count: string, cards: string[],
  drawn: number, rulings: number, first: string | null, top: number | null, shown: boolean, y: number,
}

/** What the list shows and where it stands, read in the page: the reading of filters-kept-across-birdle.spec.ts, with a ruling as the first thing in the window too. */
function readTheList(): Read {
  const text = (element: Element | null) => (element?.textContent ?? '').trim().replace(/\s+/g, ' ')
  const name = (tile: Element) => tile.querySelector('[aria-label]')?.getAttribute('aria-label') ?? text(tile)
  const cards = [...document.querySelectorAll('app-root .card-grid .card-tile')]
  const rulings = [...document.querySelectorAll('app-root .card-grid .ruling-tile')]
  const row = document.querySelector('app-root app-search .fieldrow')?.getBoundingClientRect()
  const from = row && row.top <= 1 ? row.bottom : 0
  const first = [...rulings, ...cards].find(tile => tile.getBoundingClientRect().bottom > from + 1)
  return {
    query: location.search,
    field: document.querySelector<HTMLInputElement>('app-root app-search .perch input')?.value ?? null,
    pressed: [...document.querySelectorAll('app-root app-search .filters-form button[aria-pressed="true"]')]
      .map(button => button.getAttribute('aria-label') || text(button)),
    chips: [...document.querySelectorAll('app-root app-search .found app-filter-chips button.tag')].map(chip => chip.getAttribute('aria-label')),
    count: text(document.querySelector('app-root h1.count')),
    cards: cards.slice(0, 18).map(name),
    drawn: cards.length,
    rulings: rulings.length,
    first: !first ? null : rulings.includes(first) ? `ruling ${rulings.indexOf(first) + 1}` : name(first),
    top: first ? Math.round(first.getBoundingClientRect().top) : null,
    shown: document.querySelector('app-root app-search .found .filters-toggle')?.getAttribute('aria-expanded') === 'true',
    y: Math.round(scrollY),
  }
}
const read = (page: Page) => page.evaluate(readTheList)
const view = ({ query, field, pressed, chips, count, cards }: Read) => ({ query, field, pressed, chips, count, cards })
const place = ({ drawn, rulings, first, shown }: Read) => ({ drawn, rulings, first, shown })

/** The list rests: a pass of the page has changed nothing of what is read of it. */
async function rests(page: Page) {
  let before = JSON.stringify(await read(page))
  await expect.poll(async () => {
    await pass(page)
    const now = JSON.stringify(await read(page))
    const same = now === before
    before = now
    return same
  }, 'the list is drawn as it stands: a pass of the page changes nothing of it').toBe(true)
}

/** The list is as `left` says: what it shows, what is drawn, the same card first in the window within 8px, the filters, and nothing beside or over it. */
async function asLeft(page: Page, left: Read, where: string) {
  await expectPath(page, '')
  await expect(page.locator(BESIDE), `${where}: the layer of the drag`).toHaveCount(0)
  await expect.poll(async () => view(await read(page)), `${where}: the search, the filters, the count and the first cards`).toEqual(view(left))
  await expect.poll(async () => place(await read(page)), `${where}: how much is drawn, what stands first in the window and the filters`).toEqual(place(left))
  await expect.poll(async () => Math.abs((await read(page)).top - left.top), `${where}: how far the first thing in the window stands from where it stood, in px`)
    .toBeLessThanOrEqual(8)
  await expect(page.locator('.card-page')).toHaveCount(0)
  await expect(page.locator('app-daily-page')).toHaveCount(0)
}

/** The plain list at its top, as a list that is drawn anew has it at this size. */
async function plainAtItsTop(page: Page, where: string) {
  await expectPath(page, '')
  await expect(page.locator(BESIDE), `${where}: the layer of the drag`).toHaveCount(0)
  await expect(tiles(page), `${where}: the first page of the whole list`).toHaveCount(firstPage(page))
  expect(new URL(page.url()).search, `${where}: the address's query`).toBe('')
  await expect(searchBox(page), where).toHaveValue('')
  await expect(setChips(page), `${where}: the chips of what is set`).toHaveCount(0)
  await expect.poll(async () => (await read(page)).y, `${where}: where the page stands`).toBe(0)
}

/** Everything a list draws: its cards, and its rulings where it shows them. */
const drawnOf = (page: Page) => page.locator('.card-grid .card-tile, .card-grid .ruling-tile')

/**
 * Opens the list at `address` and goes down it, by scrolls to the page's end that each bring the
 * list's next cards, until a place where the list rests lies `screens` windows down or further:
 * the window's foot six tenths of the way down the list, where the list takes no cards.
 */
async function listFarDown(page: Page, address = VIEW, screens = 3): Promise<Read> {
  await page.goto(address)
  await expect(drawnOf(page).first()).toBeVisible()
  const far = () => page.evaluate(() => Math.round(0.6 * (document.querySelector('app-display .list-edge').getBoundingClientRect().top + scrollY) - innerHeight))
  while (await far() < screens * page.viewportSize().height) {
    const drawn = await drawnOf(page).count()
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await expect(drawnOf(page), 'a scroll to the page\'s end brings the list\'s next cards').not.toHaveCount(drawn)
  }
  const y = await far()
  await page.evaluate(to => window.scrollTo(0, to), y)
  await expect.poll(() => page.evaluate(() => Math.round(scrollY)), 'the page far down the list').toBe(y)
  await rests(page)
  return read(page)
}

/** The puzzle is the page: at the plain address, drawn in the page itself, and the layer of the drag is gone. */
async function onThePuzzle(page: Page, { closeHelp = true } = {}) {
  await expectPath(page, 'birdle')
  await expect(page.locator(`${PAGE} app-daily-page h1`)).toHaveText('Birdle')
  await expect(page.locator(BESIDE), 'the layer of the drag').toHaveCount(0)
  await settled(page)
  if (closeHelp && await helpSheet(page).evaluate((sheet: HTMLDialogElement) => sheet.open)) await page.keyboard.press('Escape')
  if (closeHelp) await expect(helpSheet(page)).toBeHidden()
}

interface Finger {
  /** A finger down at (x, y), moved by (dx, dy) in `steps` moves over `over` milliseconds, and held there. Before its first move it rests for `rested` milliseconds. */
  holds(from: [number, number], by: [number, number], how?: { steps?: number, over?: number, rested?: number }): Promise<void>
  /** The finger that is down moves on by (dx, dy) from where it is, and is held there. */
  goesOn(by: [number, number]): Promise<void>
  /** A second finger comes down at (x, y) beside the one that is down, and both go on by (dx, dy). */
  second(at: [number, number], by: [number, number]): Promise<void>
  /** The finger is let go: `after` milliseconds after its last move, 400 unless said, so that it is no flick. */
  letGo(after?: number): Promise<void>
  /** The browser takes the touch away. */
  takenAway(): Promise<void>
  /** A whole drag: down, moved and let go slowly. */
  drags(from: [number, number], by: [number, number]): Promise<void>
  /** Two fingers down at once, `from` px apart around (x, y) on its line, that go to `to` px apart and are let go: the browser's own pinch. */
  pinches(around: [number, number], from: number, to: number): Promise<void>
}

/** How far behind the real time a finger's first touch lies, in seconds, beyond the time its moves take: the room for what follows them (the finger held, moved on, let go). */
const BEHIND = 1.2

/**
 * A finger on `page`: the browser's own touches, sent through its debugging interface. Each touch
 * carries its time, which the page's events then have: a drag is as slow or as fast as the test
 * says, however long the machine takes to send it.
 *
 * **The times lie behind the real time, never ahead of it.** The browser scrolls a page under a
 * finger by the times of the touches: with times that were still to come, a finger that went 200px
 * along moved the page by 7 to 46px (measured on 16 Dec 2026), and with times up to a second and a
 * half behind by the whole way. And they lie after the page's own start, before which a time is
 * none to the page.
 */
async function fingerOn(context: BrowserContext, page: Page): Promise<Finger> {
  const session = await context.newCDPSession(page)
  let now = 0
  let at: [number, number] = [0, 0]
  const send = (type: string, points: { x: number, y: number, id?: number }[]) =>
    session.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: points, timestamp: now })
  const move = async ([dx, dy]: [number, number], steps: number, over: number) => {
    const [x, y] = at
    for (let step = 1; step <= steps; step++) {
      now += over / steps / 1000
      await send('touchMove', [{ x: x + dx * step / steps, y: y + dy * step / steps }])
    }
    at = [x + dx, y + dy]
  }
  const finger: Finger = {
    async holds(from, by, { steps = 10, over = 200, rested = 0 } = {}) {
      // How long the page has been there, by the time of an event of its own.
      const age = await page.evaluate(() => new Event('now').timeStamp) / 1000
      const real = Date.now() / 1000
      now = Math.max(now + 0.05, real - age + 0.05, real - (rested + over) / 1000 - BEHIND)
      at = from
      await send('touchStart', [{ x: from[0], y: from[1] }])
      now += rested / 1000
      await move(by, steps, over)
    },
    goesOn: by => move(by, 5, 100),
    async second(where, [dx, dy]) {
      const [x, y] = at
      now += 0.03
      await send('touchStart', [{ x, y, id: 0 }, { x: where[0], y: where[1], id: 1 }])
      for (let step = 1; step <= 5; step++) {
        now += 0.02
        await send('touchMove', [{ x: x + dx * step / 5, y: y + dy * step / 5, id: 0 }, { x: where[0] + dx * step / 5, y: where[1] + dy * step / 5, id: 1 }])
      }
      at = [x + dx, y + dy]
    },
    async letGo(after = 400) {
      now += after / 1000
      await send('touchEnd', [])
    },
    async takenAway() {
      await send('touchCancel', [])
    },
    async drags(from, by) {
      await finger.holds(from, by)
      await finger.letGo()
    },
    async pinches([x, y], from, to) {
      const age = await page.evaluate(() => new Event('now').timeStamp) / 1000
      const real = Date.now() / 1000
      now = Math.max(now + 0.05, real - age + 0.05, real - 0.5 - BEHIND)
      const two = (apart: number) => [{ x: x - apart / 2, y, id: 0 }, { x: x + apart / 2, y, id: 1 }]
      await send('touchStart', two(from))
      for (let step = 1; step <= 12; step++) {
        now += 0.025
        await send('touchMove', two(from + (to - from) * step / 12))
      }
      now += 0.1
      await send('touchEnd', [])
    },
  }
  return finger
}

/** Where the page and the layer beside it stand, and whether anything moves the page but a transform. */
const stands = (page: Page) => page.evaluate(([pageIs, besideIs]) => {
  const root = document.querySelector(pageIs)
  const layer = document.querySelector(besideIs)
  const style = getComputedStyle(root)
  const box = root.getBoundingClientRect()
  const beside = layer?.getBoundingClientRect()
  return {
    page: [Math.round(box.left * 10) / 10, Math.round(box.right * 10) / 10],
    beside: beside ? [Math.round(beside.left * 10) / 10, Math.round(beside.right * 10) / 10] : null,
    moved: style.transform !== 'none',
    // What must never move anything: the page's box as its layout has it.
    box: [style.left, style.right, style.top, style.marginLeft, style.marginRight, style.width, style.position].join(' '),
    besideBox: layer ? (({ left, top, width, marginLeft, position }) => [left, top, width, marginLeft, position].join(' '))(getComputedStyle(layer)) : null,
    y: Math.round(scrollY),
    x: Math.round(scrollX),
  }
}, [PAGE, BESIDE])

/** The band inside `holder`, the page or the layer beside it: its box and its doors' boxes from the holder's left edge, and which door says that it is the page's. */
const bandIn = (page: Page, holder: string) => page.evaluate(within => {
  const root = document.querySelector(within)
  const from = root.getBoundingClientRect().left
  const box = (element: Element) => {
    const { left, top, width, height } = element.getBoundingClientRect()
    return [left - from, top, width, height].map(Math.round)
  }
  return {
    band: box(root.querySelector('app-site-band header.band')),
    doors: Array.from(root.querySelectorAll('app-site-band nav.doors a'), door => ({ box: box(door), current: door.getAttribute('aria-current'), says: door.textContent.trim() })),
  }
}, holder)

// Every layer of a drag that is put into a page is counted there, from the page's start: a touch
// that the browser takes away springs back within a few frames, and a look at the page afterwards
// would not know that a drag had begun.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(beside => {
    const seen = { layers: 0 }
    Object.assign(window, { dragsBegun: () => seen.layers })
    new MutationObserver(changes => {
      for (const { addedNodes } of changes)
        for (const node of Array.from(addedNodes))
          if (node instanceof Element && node.matches(beside)) seen.layers++
    }).observe(document, { childList: true, subtree: true })
  }, BESIDE)
})

/**
 * No page has moved, no layer stands beside it, and no drag has begun on this page since it was
 * loaded, or no more than the `drags` that a story has carried across itself: read after a pass
 * of the page, because nothing can be waited for.
 */
async function nothingMoved(page: Page, where: string, drags = 0) {
  await pass(page)
  const now = await stands(page)
  const begun = await page.evaluate(() => (window as unknown as { dragsBegun(): number }).dragsBegun())
  expect({ moved: now.moved, beside: now.beside, page: now.page[0], x: now.x, begun }, `${where}: the page under the finger, the layer beside it and the drags begun`)
    .toEqual({ moved: false, beside: null, page: 0, x: 0, begun: drags })
}

/** The middle of the window, where a finger begins that is not said to begin elsewhere. */
const middle = (page: Page): [number, number] => [Math.round(page.viewportSize().width / 2), 500]
/** A way that is further than a third of the window's width, in the way `to`. */
const across = (page: Page, to: number): [number, number] => [to * Math.round(page.viewportSize().width * (CARRIED_FROM + 0.12)), 0]

/** Everything a drag that springs back must leave as it was: what the list shows and where, the address, the history, what the browser keeps, the title, what is in the document and what styles the page carries. */
const everything = async (page: Page, context: BrowserContext) => ({
  list: await read(page),
  ...await page.evaluate(() => ({
    address: location.href, entries: history.length, state: JSON.stringify(history.state), title: document.title,
    local: JSON.stringify(Object.entries(localStorage)), session: JSON.stringify(Object.entries(sessionStorage)),
    puzzle: document.querySelectorAll('app-root app-daily-page').length, sheets: document.querySelectorAll('dialog[open]').length,
    elements: document.querySelectorAll('*').length,
    styles: [document.querySelector('app-root').getAttribute('style'), document.querySelector('app-root').parentElement.getAttribute('style'),
      document.documentElement.getAttribute('style')],
  })),
  cookies: await context.cookies(),
})

/** What the history's entry keeps of the list, as a door writes it for a list that was left as `left`. */
const keptOf = (left: Read) => ({ search: left.query, place: { y: left.y, cards: left.drawn + left.rulings, filters: left.shown } })

test.describe('a finger that drags the page sideways', () => {
  phoneOnly()

  test('1 and 2. to Birdle and back: a list with a search and three filters, far down, is left by a finger that goes ' +
    'the way Birdle lies and comes back as it was left by a finger that goes the other way, each one entry more', async ({ page, context }) => {
    const left = await listFarDown(page)
    expect(left.chips, 'the chips of what is set').toHaveLength(3)
    expect(left.field, 'the search').toBe('e')
    expect(left.y, 'how far down the list was left, in px').toBeGreaterThanOrEqual(3 * page.viewportSize().height)
    const entries = await page.evaluate(() => history.length)
    const finger = await fingerOn(context, page)

    // To Birdle: from the middle of the window, further than a third of its width.
    await finger.drags(middle(page), across(page, TO_BIRDLE))
    await onThePuzzle(page, { closeHelp: false })
    await expect.poll(() => page.evaluate(() => Math.round(scrollY)), 'Birdle stands at its top').toBe(0)
    await expect(page.locator('app-site-band'), 'one band').toHaveCount(1)
    await expect(birdleDoor(page), 'Birdle\'s door is the page\'s own').toHaveAttribute('aria-current', 'page')
    await expect(cardsDoor(page)).not.toHaveAttribute('aria-current', 'page')
    expect(new URL(page.url()).pathname + new URL(page.url()).search + new URL(page.url()).hash, 'the address, and nothing more').toBe('/wingsearch/birdle')
    expect(await page.evaluate(() => history.length), 'one entry more').toBe(entries + 1)
    expect(await page.evaluate(() => (history.state as Record<string, unknown>).listLeft), 'on the entry, what a door writes').toEqual(keptOf(left))
    await expect(page, 'the tab\'s title').toHaveTitle(/^Birdle/)
    await onThePuzzle(page)

    // And back.
    await finger.drags(middle(page), across(page, TO_LIST))
    await asLeft(page, left, 'after the drag back')
    expect(new URL(page.url()).search, 'the address says the view again').toBe(left.query)
    expect(await page.evaluate(() => history.length), 'one entry more again').toBe(entries + 2)
    await expect(cardsDoor(page)).toHaveAttribute('aria-current', 'page')
    await expect(page, 'the tab\'s title').toHaveTitle(/^Wingsearch/)
    expect(await page.evaluate(() => (history.state as Record<string, unknown>).listLeft), 'the list\'s own entry keeps nothing of it').toBeUndefined()
  })

  test('3. it follows the finger: at five places of its way the page\'s edge is where the finger has taken it and the other ' +
    'page\'s edge meets it, the page has not scrolled, and nothing but a transform moves anything; each way', async ({ page, context }) => {
    // What the page animates, noted when it begins: by the browser's own events and by the page's calls.
    await page.addInitScript(() => {
      const moved: string[] = []
      const note = (animation: Animation) => {
        const effect = animation.effect as KeyframeEffect | null
        const of = [...new Set((effect?.getKeyframes() ?? []).flatMap(frame => Object.keys(frame)))]
          .filter(name => !['offset', 'computedOffset', 'easing', 'composite'].includes(name)).sort().join('+')
        const target = effect?.target
        moved.push(`${target ? target.tagName.toLowerCase() + (target.className && typeof target.className === 'string' ? '.' + target.className.split(' ')[0] : '') : '?'}: ${of}`)
      }
      const animate = Element.prototype.animate
      Element.prototype.animate = function(...how: Parameters<typeof animate>) {
        const animation = animate.apply(this, how)
        note(animation)
        return animation
      }
      for (const begun of ['transitionrun', 'animationstart'])
        document.addEventListener(begun, () => document.getAnimations().forEach(note), true)
      Object.assign(window, { animated: () => moved.splice(0) })
    })
    const animated = () => page.evaluate(() => (window as unknown as { animated(): string[] }).animated())
    const left = await listFarDown(page)
    const finger = await fingerOn(context, page)
    const width = page.viewportSize().width
    const rest = await stands(page)
    expect(rest.moved, 'at rest nothing moves the page').toBe(false)

    for (const to of [TO_BIRDLE, TO_LIST]) {
      const what = to === TO_BIRDLE ? 'the list under the finger, Birdle beside it' : 'Birdle under the finger, the list beside it'
      const y = (await stands(page)).y
      await animated()
      // Five places of the finger's way, the last past half of the window.
      await finger.holds(middle(page), [to * 40, 0], { steps: 4, over: 80 })
      for (const gone of [40, 80, 120, 160, 200]) {
        if (gone > 40) await finger.goesOn([to * 40, 0])
        // The page's edge: its left edge has gone with the finger. The other page's edge: the one that faces the page.
        await expect.poll(async () => {
          const now = await stands(page)
          if (!now.beside) return 'no page beside it'
          const meets = to < 0 ? now.beside[0] - now.page[1] : now.beside[1] - now.page[0]
          return Math.abs(now.page[0] - to * gone) <= 1 && Math.abs(meets) <= 1 ? 'follows' : `the page at ${now.page[0]}, the other page from ${now.beside[0]} to ${now.beside[1]}`
        }, `${what}: the finger has gone ${gone}px`).toBe('follows')
        const now = await stands(page)
        expect(now.beside[1] - now.beside[0], 'the other page is as wide as the window').toBe(width)
        expect({ y: now.y, x: now.x }, 'the page has not scrolled').toEqual({ y, x: 0 })
        expect(now.moved, 'the page is moved by a transform').toBe(true)
        expect(now.box, 'and by nothing of its layout: left, right, top, margins, width and position are as at rest').toBe(rest.box)
        expect(now.besideBox, 'the layer beside it stands at the window\'s corner by its layout').toBe(`0px 0px ${width}px 0px fixed`)
      }
      // The other page is there to be seen: Birdle's heading under its band, or the first card of the list as it was left.
      const bandBeside = to === TO_BIRDLE ? await bandIn(page, BESIDE) : null
      if (to === TO_BIRDLE) await expect(page.locator(`${BESIDE} app-daily-page h1`)).toHaveText('Birdle')
      else await expect(page.locator(`${BESIDE} .card-grid .card-tile [aria-label="${left.first}"]`), 'the card that stood first in the window').toHaveCount(1)
      await expect(page.locator(BESIDE), 'the page beside takes no press and is kept from a screen reader').toHaveAttribute('aria-hidden', 'true')
      expect(await page.locator(BESIDE).evaluate((layer: HTMLElement) => layer.inert)).toBe(true)

      await finger.letGo()
      if (to === TO_BIRDLE) {
        await onThePuzzle(page, { closeHelp: false })
        // The band that stood above Birdle beside the list is, box for box and mark for mark, the band of Birdle's page.
        expect(bandBeside.doors.map(door => door.current), 'in the band beside the list, the door that is the page\'s own').toEqual([null, 'page'])
        expect(await bandIn(page, PAGE), 'the band of Birdle\'s page, against the band that stood beside the list').toEqual(bandBeside)
        await onThePuzzle(page)
      } else await asLeft(page, left, 'after the drag back')
      // The slide after the finger was let go: the page and the layer, each by a transform.
      const slid = await animated()
      expect(slid.filter(one => !/: (opacity|transform|opacity\+transform)$/.test(one)), `${what}: what was animated by anything but a transform or an opacity`).toEqual([])
      expect(slid.filter(one => one.startsWith('app-root: transform')).length, `${what}: the page slid by a transform`).toBeGreaterThanOrEqual(1)
      expect(slid.filter(one => one.startsWith('div.page-beside: transform')).length, `${what}: the layer slid by a transform`).toBeGreaterThanOrEqual(1)
      const after = await stands(page)
      expect({ moved: after.moved, box: after.box }, 'at rest again').toEqual({ moved: false, box: rest.box })
    }
  })

  test('4. it springs back, let go short: the page stands where it stood, and nothing has changed: the address, the history, ' +
    'what is kept, the title, the keyboard, the place, what was drawn', async ({ page, context, guard }) => {
    const left = await listFarDown(page)
    // The keyboard on the button "Filters" that the search row holds far down the list.
    const dock = page.locator('app-search .fieldrow .dockbtn')
    await dock.evaluate((button: HTMLElement) => button.focus({ preventScroll: true }))
    await expect(dock).toBeFocused()
    const finger = await fingerOn(context, page)
    const before = await everything(page, context)
    expect(before.list).toEqual(left)
    const asked = guard.requests.length

    // A quarter of the window's width, slowly, and let go: less than the third that carries a drag across.
    const short = Math.round(page.viewportSize().width / 4)
    await finger.holds(middle(page), [TO_BIRDLE * short, 0])
    await expect.poll(async () => (await stands(page)).page[0], 'the page follows the finger').toBe(TO_BIRDLE * short)
    await expect(page.locator(BESIDE)).toHaveCount(1)
    await finger.letGo()
    await expect(page.locator(BESIDE), 'the layer is gone once the page has sprung back').toHaveCount(0)
    await pass(page)
    expect(await everything(page, context), 'after a drag that sprang back').toEqual(before)
    await expect(dock, 'the keyboard is where it was').toBeFocused()
    expect((await stands(page)).moved, 'nothing moves the page').toBe(false)
    // The puzzle's code may have been fetched, with what the puzzle's page is drawn with: files of the site, and nothing else.
    expect(guard.requests.slice(asked).filter(url => !/\/wingsearch\/(chunk-[\w-]+\.js|media\/[^/]+|assets\/.+)$/.test(url)), 'what was asked for meanwhile, but files of the site').toEqual([])

    // Taken away by the browser, it springs back as well.
    await finger.holds(middle(page), across(page, TO_BIRDLE))
    await expect(page.locator(BESIDE)).toHaveCount(1)
    await finger.takenAway()
    await expect(page.locator(BESIDE), 'the layer is gone after a touch that the browser took away').toHaveCount(0)
    await pass(page)
    expect(await everything(page, context), 'after a touch that was taken away').toEqual(before)
  })

  test('5. a flick that is short and fast is carried across', async ({ page, context }) => {
    const left = await listFarDown(page)
    const finger = await fingerOn(context, page)
    // A sixth of the window's width in 60 ms, let go at once: short of the third, and fast.
    const short = Math.round(page.viewportSize().width / 6)
    await finger.holds(middle(page), [TO_BIRDLE * short, 0], { steps: 4, over: 60 })
    await finger.letGo(8)
    await onThePuzzle(page)
    await finger.holds(middle(page), [TO_LIST * short, 0], { steps: 4, over: 60 })
    await finger.letGo(8)
    await asLeft(page, left, 'after a flick back')
  })

  test('6. not from the edges: a touch that begins inside the strip at either side moves nothing and navigates nothing, on both pages', async ({ page, context }) => {
    await listFarDown(page)
    const finger = await fingerOn(context, page)
    const width = page.viewportSize().width
    const inside = Math.round(EDGE_STRIP / 2)
    // From the strip at the side Birdle lies at, the way that brings Birdle; and from the other strip, the way that brings the list.
    const sides: [string, [number, number], number][] = [
      ['the right strip, to the left', [width - inside, 500], -1],
      ['the left strip, to the right', [inside, 500], 1],
      ['the last pixel of the right strip, to the left', [width - EDGE_STRIP + 1, 500], -1],
      ['the last pixel of the left strip, to the right', [EDGE_STRIP - 1, 500], 1],
    ]
    for (const [where, address] of [['the list', ''], ['Birdle', 'birdle']]) {
      if (address) {
        await page.goto('./birdle')
        await onThePuzzle(page)
      }
      const entries = await page.evaluate(() => history.length)
      for (const [which, from, way] of sides) {
        await finger.holds(from, [way * (width - 2 * EDGE_STRIP), 0])
        await nothingMoved(page, `${where}, from ${which}, held`)
        await finger.letGo()
        await nothingMoved(page, `${where}, from ${which}, let go`)
        await expectPath(page, address)
      }
      expect(await page.evaluate(() => history.length), `${where}: entries`).toBe(entries)
    }
  })

  test('7. not where something moves sideways or scrolls by itself: the chips\' rail moves under a finger and the page does not, ' +
    'a finger in the search field with a long text does what it did, and the same holds in every other such place', async ({ page, context }) => {
    // The chips' rail, with eight filters set (row 1 of the list of such places).
    await page.goto('./?kind=bird,hummingbird&expansion=base,european,oceania,asia&promo=asia,ca')
    await expect(setChips(page)).toHaveCount(8)
    const finger = await fingerOn(context, page)
    const rail = await chipsRail(page).boundingBox()
    await finger.holds([rail.x + rail.width - 60, rail.y + rail.height / 2], [-160, 0])
    await expect.poll(() => chipsRail(page).evaluate(element => element.scrollLeft), 'the rail after a finger went left over it').toBeGreaterThan(50)
    await nothingMoved(page, 'a finger over the chips\' rail, held')
    await finger.letGo()
    await nothingMoved(page, 'a finger over the chips\' rail, let go')
    await expectPath(page, '')

    // The search field with a text that is longer than the field (row 2): the finger is the field's.
    await page.goto('./?find=' + encodeURIComponent('a search text that is much longer than the search field of a phone is wide'))
    await expect(searchBox(page)).toHaveValue(/much longer/)
    const field = await searchBox(page).boundingBox()
    await finger.holds([field.x + field.width - 30, field.y + field.height / 2], [-200, 0])
    await nothingMoved(page, 'a finger in the search field, held')
    await finger.letGo()
    await nothingMoved(page, 'a finger in the search field, let go')
    await expectPath(page, '')
    await expect(searchBox(page), 'the field\'s text').toHaveValue(/much longer/)

    // The fields of the open filters (rows 4 to 8): the bonus cards' field and the four fields of the two typed ranges.
    await page.goto('./')
    await expect(tiles(page).first()).toBeVisible()
    await openFilters(page)
    const fields = [group(page, 'bonus').locator('input'), rangeField(page, 'points', 'from'), rangeField(page, 'points', 'to'),
      rangeField(page, 'wingspan', 'from'), rangeField(page, 'wingspan', 'to')]
    for (const one of fields) {
      await one.scrollIntoViewIfNeeded()
      const box = await one.boundingBox()
      const from: [number, number] = [Math.min(box.x + box.width - 8, page.viewportSize().width - EDGE_STRIP - 4), box.y + box.height / 2]
      await finger.holds(from, [-(from[0] - EDGE_STRIP), 0])
      await nothingMoved(page, `a finger in the field ${await one.getAttribute('id')}, held`)
      await finger.letGo()
      await nothingMoved(page, `a finger in the field ${await one.getAttribute('id')}, let go`)
      await expectPath(page, '')
    }

    // Birdle's guess field (row 3), and the list of birds to guess from, which scrolls by itself (row 10).
    await page.goto('./birdle')
    await onThePuzzle(page)
    const box = await guessBox(page).boundingBox()
    await finger.holds([box.x + 40, box.y + box.height / 2], [220, 0])
    await nothingMoved(page, 'a finger in Birdle\'s guess field, held')
    await finger.letGo()
    await nothingMoved(page, 'a finger in Birdle\'s guess field, let go')
    await guessBox(page).fill('o')
    const option = page.locator('#daily-options li[role=option]').nth(3)
    await expect(option).toBeVisible()
    const at3 = await option.boundingBox()
    await finger.holds([at3.x + 40, at3.y + at3.height / 2], [220, 0])
    await nothingMoved(page, 'a finger on the list of birds to guess from, held')
    await finger.letGo()
    await nothingMoved(page, 'a finger on the list of birds to guess from, let go')
    await expectPath(page, 'birdle')
    await expect(rows(page), 'no bird was guessed by it').toHaveCount(0)
  })

  test('8. up and down is the browser\'s: a finger that goes up scrolls the page, one that goes more along than across scrolls and ' +
    'drags nothing; and a finger that has rested, or a second finger, drags nothing', async ({ page, context }) => {
    const left = await listFarDown(page)
    const finger = await fingerOn(context, page)

    await finger.holds(middle(page), [0, -300])
    await expect.poll(async () => (await stands(page)).y, 'the page after a finger went up').toBeGreaterThan(left.y + 200)
    await nothingMoved(page, 'a finger that goes up, held')
    await finger.letGo()
    const up = (await stands(page)).y

    // More along than across: 100px across, 200px along.
    await finger.holds(middle(page), [TO_BIRDLE * 100, 200])
    await expect.poll(async () => (await stands(page)).y, 'the page after a finger went down and a little across').toBeLessThan(up - 120)
    await nothingMoved(page, 'a finger that goes more along than across, held')
    await finger.letGo()
    await nothingMoved(page, 'a finger that goes more along than across, let go')
    await expectPath(page, '')

    // A finger that has rested on the page for seven tenths of a second, long enough to select, and then goes across.
    await finger.holds(middle(page), across(page, TO_BIRDLE), { rested: 700 })
    await nothingMoved(page, 'a finger that has rested, held')
    await finger.letGo()
    await nothingMoved(page, 'a finger that has rested, let go')
    await expectPath(page, '')

    // A second finger comes down beside the first before the first has gone anywhere, and both go across.
    await finger.holds(middle(page), [0, 0], { steps: 1, over: 10 })
    await finger.second([middle(page)[0] + 60, 380], across(page, TO_BIRDLE))
    await nothingMoved(page, 'two fingers, held')
    await finger.letGo()
    await nothingMoved(page, 'two fingers, let go')
    await expectPath(page, '')
  })

  test('8. a drag that is ours does not scroll the page: the finger goes across and then up and down, and the page follows it across alone', async ({ page, context }) => {
    await listFarDown(page)
    const finger = await fingerOn(context, page)
    const y = (await stands(page)).y
    await finger.holds(middle(page), [TO_BIRDLE * 100, 0])
    await expect.poll(async () => (await stands(page)).page[0], 'the page follows the finger').toBe(TO_BIRDLE * 100)
    await finger.goesOn([0, -200])
    await finger.goesOn([0, 320])
    await pass(page)
    expect((await stands(page)).y, 'the page has not scrolled under a drag that is ours').toBe(y)
    expect((await stands(page)).page[0], 'and stands where the finger has taken it across').toBe(TO_BIRDLE * 100)
    await finger.letGo()
    await expect(page.locator(BESIDE)).toHaveCount(0)
    await expectPath(page, '')
    expect((await stands(page)).y).toBe(y)
  })

  test('9. not while something lies over the page: a card\'s page, the language picker\'s sheet, the list of bonus cards, the ' +
    'box of a ruling\'s note and the list of plate credits on the list; each of the two sheets on Birdle', async ({ page, context }) => {
    await page.goto('./?habitat=wetland')
    await expect(tiles(page)).toHaveCount(firstPage(page))
    const finger = await fingerOn(context, page)
    const way = across(page, TO_BIRDLE)
    const held = async (what: string, from = middle(page)) => {
      await finger.holds(from, way)
      await nothingMoved(page, `${what}, held`)
      await finger.letGo()
      await nothingMoved(page, `${what}, let go`)
    }

    // A card's page.
    await tiles(page).first().locator('.opens').click()
    await expect(page.locator('.card-page')).toBeVisible()
    const card = new URL(page.url()).pathname
    await held('over a card\'s page')
    expect(new URL(page.url()).pathname, 'the card\'s own address').toBe(card)
    await page.goBack()
    await expect(page.locator('.card-page')).toHaveCount(0)
    await expectPath(page, '')

    // The list of bonus cards to choose from, and the language picker's sheet, among the open filters.
    await openFilters(page)
    await group(page, 'bonus').locator('mat-form-field label').click()
    await expect(page.locator('mat-option.bonus-card-option').first()).toBeVisible()
    const heading = await page.locator('app-search h1.count').boundingBox()
    await held('with the list of bonus cards open', [middle(page)[0], heading.y + heading.height / 2])
    await expectPath(page, '')
    await page.keyboard.press('Escape')
    await expect(page.locator('mat-option.bonus-card-option')).toHaveCount(0)
    await languageButton(page).click()
    await expect(languagePanel(page)).toBeVisible()
    // The veil above the sheet.
    await held('with the language picker\'s sheet open', [middle(page)[0], 40])
    await expectPath(page, '')
    await page.keyboard.press('Escape')
    await expect(languagePanel(page)).toHaveCount(0)

    // The list of plate credits, from the footer's line.
    await page.locator('footer .plate-credits').click()
    await expect(page.locator('mat-dialog-container')).toBeVisible()
    await held('with the list of plate credits open')
    await page.keyboard.press('Escape')
    await expect(page.locator('mat-dialog-container')).toHaveCount(0)

    // The box of the note beside a ruling, where the list shows its rulings.
    await page.goto('./?rulings=on')
    await expect(page.locator('.card-grid .ruling-tile').first()).toBeVisible()
    const mark = page.locator('app-ruling-note button').first()
    await mark.click()
    await expect(page.locator('app-ruling-note .box.shown')).toHaveCount(1)
    await held('with a ruling\'s note open', [middle(page)[0], 700])
    await expectPath(page, '')

    // Birdle's two sheets: how to play, which a newcomer is shown, and the results.
    await page.goto('./birdle')
    await expect(helpSheet(page)).toBeVisible()
    const back = across(page, TO_LIST)
    const heldOnBirdle = async (what: string) => {
      await finger.holds([middle(page)[0], 30], back)
      await nothingMoved(page, `${what}, held`)
      await finger.letGo()
      await nothingMoved(page, `${what}, let go`)
      await expectPath(page, 'birdle')
    }
    await heldOnBirdle('with the sheet that says how to play open')
    await expect(helpSheet(page), 'the sheet is still open').toBeVisible()
    await page.keyboard.press('Escape')
    await expect(helpSheet(page)).toBeHidden()
    await page.locator('app-daily-page button.open-stats').click()
    await expect(page.locator('app-daily-stats dialog')).toBeVisible()
    await heldOnBirdle('with the results sheet open')
    await expect(page.locator('app-daily-stats dialog')).toBeVisible()
  })

  test('10. the other way: a finger that goes away from Birdle on the list, or away from the list on Birdle, moves nothing', async ({ page, context }) => {
    const left = await listFarDown(page)
    const finger = await fingerOn(context, page)
    await finger.holds(middle(page), across(page, TO_LIST))
    await nothingMoved(page, 'the list, a finger that goes the other way, held')
    await finger.letGo()
    await nothingMoved(page, 'the list, a finger that goes the other way, let go')
    await expectPath(page, '')
    expect(await read(page), 'the list').toEqual(left)

    await page.goto('./birdle')
    await onThePuzzle(page)
    await finger.holds(middle(page), across(page, TO_BIRDLE))
    await nothingMoved(page, 'Birdle, a finger that goes the other way, held')
    await finger.letGo()
    await nothingMoved(page, 'Birdle, a finger that goes the other way, let go')
    await expectPath(page, 'birdle')
  })

  test('11. the page that comes is quiet: for a newcomer the sheet that says how to play is not open while the finger is down ' +
    'or after a drag that sprang back, and is open after a drag that was carried across, as after the door', async ({ page, context }) => {
    await listFarDown(page)
    const finger = await fingerOn(context, page)
    const quiet = () => page.evaluate(() => ({
      sheets: document.querySelectorAll('dialog[open]').length,
      keyboard: document.activeElement?.id || document.activeElement?.tagName.toLowerCase(),
      title: document.title, entries: history.length, stored: localStorage.getItem('wingsearch.daily'),
    }))
    const before = await quiet()
    expect(before).toMatchObject({ sheets: 0, keyboard: 'body', stored: null })

    await finger.holds(middle(page), across(page, TO_BIRDLE))
    // The puzzle is drawn beside the list, with its sheet in it, closed.
    await expect(page.locator(`${BESIDE} app-daily-page h1`)).toHaveText('Birdle')
    await expect(page.locator(`${BESIDE} app-daily-help dialog`)).toHaveCount(1)
    await settled(page)
    expect(await quiet(), 'while the finger is down').toEqual(before)
    // Back to a quarter of the window's width and let go: it springs back.
    await finger.goesOn([TO_LIST * (Math.abs(across(page, 1)[0]) - 60), 0])
    await finger.letGo()
    await expect(page.locator(BESIDE)).toHaveCount(0)
    await settled(page)
    expect(await quiet(), 'after a drag that sprang back').toEqual(before)

    await finger.drags(middle(page), across(page, TO_BIRDLE))
    await onThePuzzle(page, { closeHelp: false })
    await expect(helpSheet(page), 'the sheet a newcomer is shown, after a drag that was carried across').toBeVisible()
    await expect(page.locator('app-daily-help dialog'), 'one sheet in the document').toHaveCount(1)
  })

  test('12. with reduced motion there is no drag: no finger moves a page or navigates, and the doors lead across as before', async ({ page, context }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const left = await listFarDown(page, './?habitat=wetland')
    const finger = await fingerOn(context, page)
    await finger.holds(middle(page), across(page, TO_BIRDLE))
    await nothingMoved(page, 'the list, with reduced motion, held')
    await finger.letGo()
    await nothingMoved(page, 'the list, with reduced motion, let go')
    await expectPath(page, '')
    expect(await read(page)).toEqual(left)

    await birdleDoor(page).click()
    await onThePuzzle(page)
    await finger.holds(middle(page), across(page, TO_LIST))
    await nothingMoved(page, 'Birdle, with reduced motion, held')
    await finger.letGo()
    await nothingMoved(page, 'Birdle, with reduced motion, let go')
    await expectPath(page, 'birdle')
    await cardsDoor(page).click()
    await expectPath(page, '')
    await expect(tiles(page).first()).toBeVisible()
    expect((await read(page)).query, 'the list that the door leads back to').toBe(left.query)
  })

  test('15. a puzzle that an address opened: a drag back leads to the plain list at its top, as "Cards" does', async ({ page, context }) => {
    await page.goto('./birdle')
    await onThePuzzle(page)
    const entries = await page.evaluate(() => history.length)
    const finger = await fingerOn(context, page)
    await finger.holds(middle(page), across(page, TO_LIST))
    // Nothing was kept for this entry: Birdle follows the finger over the page's plain ground.
    await expect(page.locator(BESIDE)).toHaveCount(1)
    await expect(page.locator(`${BESIDE} *`), 'what stands beside Birdle').toHaveCount(0)
    await finger.letGo()
    await plainAtItsTop(page, 'after a drag back from a puzzle that an address opened')
    expect(await page.evaluate(() => history.length), 'one entry more').toBe(entries + 1)
  })

  test('17. again and again: a second finger\'s drag while a slide runs does nothing; five times there and back, from the middle and from ' +
    'the first pixel past either strip, the list is as it was left each time, the history is ten entries longer, and the document at rest holds what it held after the first time', async ({ page, context }) => {
    const left = await listFarDown(page, './?habitat=wetland')
    const entries = await page.evaluate(() => history.length)
    const finger = await fingerOn(context, page)

    // The first way there: let go, and at once a second finger comes down and goes on the same way, while
    // the slide runs. It is still down when the slide is over and the puzzle is the page, and goes on:
    // a touch that began during a slide is no drag of the page that came, however soon it moves.
    await finger.holds(middle(page), across(page, TO_BIRDLE))
    await finger.letGo()
    await finger.holds(middle(page), [TO_BIRDLE * 60, 0], { steps: 3, over: 30 })
    await onThePuzzle(page)
    await expect(page.locator(BESIDE), 'the layer of the first drag is gone').toHaveCount(0)
    await finger.goesOn([TO_BIRDLE * 100, 0])
    await pass(page)
    const during = await stands(page)
    expect({ moved: during.moved, beside: during.beside, begun: await page.evaluate(() => (window as unknown as { dragsBegun(): number }).dragsBegun()) },
      'the finger that came down during the slide: the page, the layer beside it and the drags begun').toEqual({ moved: false, beside: null, begun: 1 })
    await finger.letGo()
    await pass(page)
    await expectPath(page, 'birdle')
    expect(await page.evaluate(() => history.length), 'one entry more, and no second one').toBe(entries + 1)
    await finger.drags(middle(page), across(page, TO_LIST))
    await asLeft(page, left, 'the first time back')
    await rests(page)
    const elements = await page.evaluate(() => document.querySelectorAll('*').length)

    // From other places than the window's middle: the first pixel past the strip at the side the finger comes from, and high and low.
    const width = page.viewportSize().width
    const far = (to: number): [number, number] => [to < 0 ? width - EDGE_STRIP : EDGE_STRIP, 500]
    const places: [[number, number], [number, number]][] = [[far(TO_BIRDLE), far(TO_LIST)], [far(TO_BIRDLE), far(TO_LIST)], [[200, 760], [180, 420]], [middle(page), middle(page)]]
    for (const [time, [there, back]] of places.entries()) {
      await finger.drags(there, across(page, TO_BIRDLE))
      await onThePuzzle(page)
      await finger.drags(back, across(page, TO_LIST))
      await asLeft(page, left, `time ${time + 2} back`)
    }
    expect(await page.evaluate(() => history.length), 'ten entries more').toBe(entries + 10)
    await rests(page)
    expect(await page.evaluate(() => document.querySelectorAll('*').length), 'the elements of the document at rest').toBe(elements)
    expect(await page.evaluate(() => [document.querySelectorAll('app-site-band').length, document.querySelectorAll('app-search').length,
      document.querySelectorAll('footer').length, document.querySelectorAll('.page-beside').length]), 'one band, one list, one footer, no layer').toEqual([1, 1, 1, 0])
  })

  test('18. a phone that is turned while Birdle is shown: the drag back shows nothing of the list as it was drawn at the other ' +
    'width, and the list stands as the door brings it back', async ({ page, context }) => {
    const left = await listFarDown(page, './?habitat=wetland')
    const finger = await fingerOn(context, page)
    await finger.drags(middle(page), across(page, TO_BIRDLE))
    await onThePuzzle(page)

    await page.setViewportSize({ width: 844, height: 390 })
    await expect.poll(() => page.evaluate(() => innerWidth)).toBe(844)

    // The drag back, at once: the list that was kept is the list as a window 390px wide drew it.
    // Under the guess field, which is a finger's own.
    await finger.holds([422, 340], [TO_LIST * 400, 0])
    await expect(page.locator(BESIDE)).toHaveCount(1)
    await expect(page.locator(`${BESIDE} *`), 'what stands beside Birdle: nothing of the list as it was drawn 390px wide').toHaveCount(0)
    await finger.letGo()
    await expectPath(page, '')
    await expect(page.locator(BESIDE)).toHaveCount(0)
    await expect.poll(async () => (await read(page)).drawn, 'the drag: at least what was drawn').toBeGreaterThanOrEqual(left.drawn)
    await rests(page)
    const byDrag = await read(page)
    expect(view(byDrag), 'the drag: the view that was left').toEqual(view(left))

    // As the door brings the list back at this width: Back to the same entry of the puzzle, and "Cards".
    await page.goBack()
    await onThePuzzle(page)
    await cardsDoor(page).click()
    await expectPath(page, '')
    await expect.poll(async () => (await read(page)).drawn).toBe(byDrag.drawn)
    await rests(page)
    expect(byDrag, 'the list after the drag back, as the door brings it back').toEqual(await read(page))
  })

  test('19. the game: a guess made, the list by a drag and Birdle by a drag: the guess is there', async ({ page, context }) => {
    await page.clock.install({ time: at() })
    await page.goto('./birdle')
    await onThePuzzle(page)
    const [bird] = wrongGuesses(1)
    await guess(page, bird)
    await expect(rows(page).locator('.name')).toHaveText([bird])
    const stored = await page.evaluate(() => localStorage.getItem('wingsearch.daily'))
    // The keyboard is in the guess field after a guess: the finger begins under the rows.
    const finger = await fingerOn(context, page)
    await finger.drags([195, 700], across(page, TO_LIST))
    await plainAtItsTop(page, 'the list')
    await finger.drags(middle(page), across(page, TO_BIRDLE))
    await onThePuzzle(page)
    await expect(rows(page).locator('.name'), 'the guess').toHaveText([bird])
    expect(await page.evaluate(() => localStorage.getItem('wingsearch.daily')), 'the game as the browser keeps it').toBe(stored)
  })

  // A visitor who makes the page larger with two fingers sees a part of it, and moves that part with
  // one finger, sideways as well: that is the browser's, as it was before there was a drag. A
  // browser does not move a zoomed page sideways under an element that says `pan-y`, so while the
  // page is zoomed the app's own element says nothing of touches, and no drag begins.
  test('22. a page that is zoomed in is the browser\'s to move: two fingers make it larger as ever, one finger then moves the part of it ' +
    'that the window shows, sideways as well, and no drag begins, on both pages; at its own size again a drag leads across', async ({ page, context }) => {
    let left = await listFarDown(page)
    const finger = await fingerOn(context, page)
    /**
     * How large the page is shown, and how far the window stands from the page's left edge, in px of
     * the page: read after a pass of the page, in which the page is told where the browser has moved
     * its window to (without a frame of its own the page knows the place of the last frame it drew).
     */
    const lens = async () => {
      await pass(page)
      return page.evaluate(() => ({ scale: Math.round(visualViewport.scale * 100) / 100, left: Math.round(visualViewport.offsetLeft) }))
    }
    const touches = () => page.locator(PAGE).evaluate(root => getComputedStyle(root).touchAction)
    const [x, y] = middle(page)

    // The drag that this story carries across itself, from the list to Birdle, is the one drag that begins in its page.
    for (const [where, path, toOther, drags] of [['the list', '', TO_BIRDLE, 0], ['Birdle', 'birdle', TO_LIST, 1]] as const) {
      expect(await touches(), `${where}, at its own size: what the page says of touches`).toBe('pan-y pinch-zoom')
      // Two fingers that go apart: the browser's own pinch, which the page leaves to it.
      await finger.pinches([x, y], 100, 220)
      await expect.poll(async () => (await lens()).scale, `${where}: how large the page is after two fingers went apart`).toBeGreaterThan(1.5)
      // A finger that goes 120px takes the window with it. How far is the browser's: by as much, or as far as
      // the page's side, and on a busy machine a reading can come while the window is still on its way, whose
      // first step was measured at 8 to 9px. That the window goes at all is what is held: under an element
      // that says `pan-y` it does not move.
      const least = 6
      await expect.poll(touches, `${where}, zoomed in: the page says nothing of touches`).toBe('auto')
      await nothingMoved(page, `${where}, after the pinch`, drags)

      // The window stands at the page's left edge or further in. A finger that goes left shows what is to the right ...
      const before = (await lens()).left
      await finger.holds([x, y], [-120, 0])
      await expect.poll(async () => (await lens()).left, `${where}, zoomed in: the window after a finger went left 120px`).toBeGreaterThan(before + least)
      await nothingMoved(page, `${where}, zoomed in: a finger that goes left, held`, drags)
      await finger.letGo()
      await nothingMoved(page, `${where}, zoomed in: a finger that goes left, let go`, drags)
      // ... and one that goes right brings the window back. One of the two is the way that brings the other page.
      const moved = (await lens()).left
      await finger.holds([x, y], [120, 0])
      await expect.poll(async () => (await lens()).left, `${where}, zoomed in: the window after a finger went right 120px`).toBeLessThan(moved - least)
      await nothingMoved(page, `${where}, zoomed in: a finger that goes right, held`, drags)
      await finger.letGo()
      // As far as carries a drag across at the page's own size, the way that brings the other page.
      const from: [number, number] = toOther < 0 ? [x + 120, y] : [x - 120, y]
      await finger.drags(from, across(page, toOther))
      await nothingMoved(page, `${where}, zoomed in: a finger that goes as far as carries a drag across`, drags)
      await expectPath(page, path)
      expect((await lens()).scale, `${where}: still zoomed in`).toBeGreaterThan(1.5)

      // Two fingers that come together: the page at its own size again, and a drag leads across as ever.
      await finger.pinches([x, y], 320, 20)
      await expect.poll(async () => (await lens()).scale, `${where}: the page after two fingers came together`).toBe(1)
      await expect.poll(touches, `${where}, at its own size again`).toBe('pan-y pinch-zoom')
      await nothingMoved(page, `${where}, at its own size again`, drags)
      // Where the list stands after it was made larger and smaller again, by a few px, is the browser's too.
      if (path === '') {
        await rests(page)
        left = await read(page)
      }
      await finger.drags(middle(page), across(page, toOther))
      if (path === '') await onThePuzzle(page)
      else await asLeft(page, left, 'after the drag back from a puzzle that was zoomed in meanwhile')
    }
  })

  // A browser takes a touch that goes no further than its own tap region for a tap, and that region
  // can be wider than the 10px after which a touch is a drag of ours: the tests' browser still clicks
  // after 14px of way. Such a touch began a drag and then pressed what lay under the finger.
  test('23. a touch that was a drag is no press: a finger that goes 12px the way Birdle lies on a card of the list moves the page, springs back ' +
    'and opens no card, and nothing has changed; the same touch the other way is a tap as ever', async ({ page, context }) => {
    const left = await listFarDown(page)
    const finger = await fingerOn(context, page)
    // A card that lies whole in the window, under the search row: the finger comes down at its middle.
    const card = await page.evaluate(() => {
      const tile = [...document.querySelectorAll('app-root .card-grid .card-tile')].find(one => {
        const box = one.getBoundingClientRect()
        return box.top > 160 && box.bottom < innerHeight - 40 && box.left < innerWidth / 2
      })
      const box = tile.getBoundingClientRect()
      return { name: tile.querySelector('[aria-label]').getAttribute('aria-label'), at: [Math.round(box.left + box.width / 2), Math.round(box.top + box.height / 2)] as [number, number] }
    })

    // Away from Birdle: no drag of ours, and the browser's tap opens the card, as it did before there was a drag.
    await finger.holds(card.at, [TO_LIST * 12, 0], { steps: 3, over: 60 })
    await nothingMoved(page, 'a finger that goes 12px away from Birdle, held')
    await finger.letGo(100)
    await expect(page.locator('.card-page h1'), 'the card under the finger').toHaveText(card.name, { ignoreCase: true })
    await expect(page, 'the card\'s own address').toHaveURL(url => /^\/wingsearch\/card\/\d+$/.test(url.pathname))
    await page.goBack()
    await asLeft(page, left, 'back from the card')

    // The keyboard on the button "Filters" that the search row holds far down the list.
    const dock = page.locator('app-search .fieldrow .dockbtn')
    await dock.evaluate((button: HTMLElement) => button.focus({ preventScroll: true }))
    await expect(dock).toBeFocused()
    await page.evaluate(() => {
      const heard: string[] = []
      Object.assign(window, { pressesHeard: () => heard })
      for (const type of ['mousedown', 'mouseup', 'click'])
        document.addEventListener(type, event => heard.push(event.type))
    })
    const before = await everything(page, context)

    // The way Birdle lies: a drag of ours, which the browser takes for a tap as well.
    await finger.holds(card.at, [TO_BIRDLE * 12, 0], { steps: 3, over: 60 })
    await expect.poll(async () => (await stands(page)).page[0], 'the page follows the finger').toBe(TO_BIRDLE * 12)
    await expect(page.locator(BESIDE)).toHaveCount(1)
    await finger.letGo(100)
    await expect(page.locator(BESIDE), 'the layer is gone once the page has sprung back').toHaveCount(0)
    await pass(page)
    await expect(page.locator('.card-page'), 'no card\'s page').toHaveCount(0)
    expect(await page.evaluate(() => (window as unknown as { pressesHeard(): string[] }).pressesHeard()), 'what the page heard of a press').toEqual([])
    expect(await everything(page, context), 'after a drag of 12px that sprang back').toEqual(before)
    await expect(dock, 'the keyboard is where it was').toBeFocused()
    expect((await stands(page)).moved, 'nothing moves the page').toBe(false)

    // And the next tap is a tap: the card opens.
    await finger.holds(card.at, [0, 0], { steps: 1, over: 20 })
    await finger.letGo(60)
    await expect(page.locator('.card-page h1'), 'the card under the finger, at a tap').toHaveText(card.name, { ignoreCase: true })
  })
})

// Under the site's published name, where alone anything is counted, with the counter answered by a
// stand-in (count-stand-in.ts): no request leaves the machine.
test('16. the count: a drag tells it no control\'s name: carried across, the page it leads to is counted as by any way in; sprung back, nothing', async (
  { browser, baseURL, isMobile },
) => {
  test.skip(!isMobile, 'a finger: the project with touch, at 390 by 844')
  const told = await counted(browser, baseURL, { more: ZONE })
  const { page, context } = told
  const soon = { timeout: 15_000, intervals: [100] }
  await page.goto('./?habitat=wetland')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await expect.poll(told.views, soon).toEqual(['view-list'])
  const finger = await fingerOn(context, page)
  const birdle = () => told.said().filter(line => / p=\/birdle( |$)/.test(line)).length

  // Sprung back, with the puzzle drawn beside the list meanwhile: nothing. The count sends a control's
  // name in the order it is told, so the name of the next control that is pressed is the first to arrive.
  await finger.holds(middle(page), [TO_BIRDLE * 90, 0])
  await expect(page.locator(`${BESIDE} app-daily-page h1`)).toHaveText('Birdle')
  await finger.letGo()
  await expect(page.locator(BESIDE)).toHaveCount(0)
  await expectPath(page, '')
  await cardsDoor(page).click()
  await expect.poll(told.controls, soon).toEqual(['cards-link'])
  expect(birdle(), 'Birdle\'s own line, after a drag that sprang back').toBe(0)

  // Carried across, there and back, twice: Birdle is counted on its own line, once for the page load, as
  // by any way in. A drag is no press of a door: no door's name is told, which the next control that
  // is pressed shows, because its name is the next to arrive.
  await finger.drags(middle(page), across(page, TO_BIRDLE))
  await onThePuzzle(page)
  await expect.poll(birdle, soon).toBe(1)
  await finger.drags(middle(page), across(page, TO_LIST))
  await expectPath(page, '')
  await expect(page.locator(BESIDE), 'the layer of the drag, once the list stands').toHaveCount(0)
  await expect(tiles(page).first()).toBeVisible()
  await finger.drags(middle(page), across(page, TO_BIRDLE))
  await onThePuzzle(page)
  await finger.drags(middle(page), across(page, TO_LIST))
  await expectPath(page, '')
  await expect(page.locator(BESIDE), 'the layer of the drag, once the list stands').toHaveCount(0)
  await expect(tiles(page).first()).toBeVisible()
  await filtersButton(page).click()
  await expect.poll(told.controls, soon).toEqual(['cards-link', 'filters-opened'])
  await filtersButton(page).click()
  await expect(tiles(page).first()).toBeVisible()

  // The doors are counted as they were: each by its own name at its first press, after all those drags.
  await birdleDoor(page).click()
  await onThePuzzle(page)
  await expect.poll(told.controls, soon).toEqual(['cards-link', 'filters-opened', 'filters-hidden', 'birdle-link'])
  await cardsDoor(page).click()
  await expectPath(page, '')
  await expect.poll(told.controls, soon).toEqual(['cards-link', 'filters-opened', 'filters-hidden', 'birdle-link', 'birdle-to-list'])
  expect(told.views(), 'the list is one screen, counted once for a page load').toEqual(['view-list'])
  expect(birdle(), 'Birdle\'s own line, once for a page load').toBe(1)
  expect(told.members(), 'no filter by its name').toEqual([])
  expect(told.cards(), 'no card is told').toEqual([])
  await leave(told)
})

test.describe('13. a mouse and a keyboard, 1280 by 800 without touch', () => {
  test.skip(({ isMobile }) => isMobile, 'a mouse: the project without touch')

  test('a press that is dragged sideways across the list moves no page and navigates nothing, and Tab meets the band\'s doors and the search field', async ({ page }) => {
    const left = await listFarDown(page, './?habitat=wetland')
    const entries = await page.evaluate(() => history.length)
    for (const way of [TO_BIRDLE, TO_LIST]) {
      await page.mouse.move(640, 400)
      await page.mouse.down()
      await page.mouse.move(640 + way * 200, 400, { steps: 5 })
      await nothingMoved(page, 'a mouse\'s press, dragged and held')
      await page.mouse.move(640 + way * 500, 400, { steps: 5 })
      await page.mouse.up()
      await nothingMoved(page, 'a mouse\'s press, dragged and let go')
      await expectPath(page, '')
    }
    expect(await page.evaluate(() => history.length), 'entries').toBe(entries)
    expect((await read(page)).y, 'the page stands where it stood').toBe(left.y)

    // The keyboard: from the page's top Tab meets the site's name, the two doors and the search field, in that order.
    await page.evaluate(() => { getSelection().removeAllRanges(); window.scrollTo(0, 0) })
    await page.locator('body').click({ position: { x: 2, y: 2 } })
    const met: string[] = []
    for (let stop = 0; stop < 4; stop++) {
      await page.keyboard.press('Tab')
      met.push(await page.evaluate(() => {
        const on = document.activeElement
        return on.closest('.page-beside') ? 'the layer of a drag' : on.matches('a.home') ? 'name' : on.matches('nav.doors > a.door') ? 'Cards'
          : on.matches('app-daily-link a') ? 'Birdle' : on.matches('.perch input') ? 'search' : on.tagName
      }))
    }
    expect(met).toEqual(['name', 'Cards', 'Birdle', 'search'])
    await nothingMoved(page, 'after the keyboard')
  })
})

test.describe('14. a wide touch screen, 1280 by 800 with touch', () => {
  test.skip(({ isMobile }) => isMobile, 'the wide window: the project at 1280 by 800, here with touch')
  test.use({ hasTouch: true })

  test('to Birdle and back by a finger, as on a phone; and a finger in the filters\' own box beside the list drags nothing', async ({ page, context }) => {
    const left = await listFarDown(page)
    expect(left.shown, 'the filters stand beside the list').toBe(page.viewportSize().width >= FILTERS_BESIDE)
    const entries = await page.evaluate(() => history.length)
    const finger = await fingerOn(context, page)
    // Over the list, beside the filters.
    const from: [number, number] = [800, 500]

    // The filters' own box scrolls by itself: a finger that begins there is the box's (row 11 of the list of such places).
    const box = await page.locator('app-search aside.filters').boundingBox()
    await finger.holds([box.x + box.width - 40, 500], [-200, 0])
    await nothingMoved(page, 'a finger in the filters\' box, held')
    await finger.letGo()
    await nothingMoved(page, 'a finger in the filters\' box, let go')
    await expectPath(page, '')

    await finger.holds(from, across(page, TO_BIRDLE))
    await expect(page.locator(`${BESIDE} app-daily-page h1`)).toHaveText('Birdle')
    const held = await stands(page)
    expect(held.beside[0] - held.page[1], 'Birdle\'s edge meets the list\'s, in px').toBeLessThanOrEqual(1)
    await finger.letGo()
    await onThePuzzle(page, { closeHelp: false })
    await expect.poll(() => page.evaluate(() => Math.round(scrollY)), 'Birdle stands at its top').toBe(0)
    await expect(birdleDoor(page)).toHaveAttribute('aria-current', 'page')
    expect(new URL(page.url()).pathname + new URL(page.url()).search, 'the address, and nothing more').toBe('/wingsearch/birdle')
    expect(await page.evaluate(() => history.length), 'one entry more').toBe(entries + 1)
    expect(await page.evaluate(() => (history.state as Record<string, unknown>).listLeft), 'on the entry, what a door writes').toEqual(keptOf(left))
    await onThePuzzle(page)

    await finger.drags(from, across(page, TO_LIST))
    await asLeft(page, left, 'after the drag back')
    expect(new URL(page.url()).search, 'the address says the view again').toBe(left.query)
    expect(await page.evaluate(() => history.length), 'one entry more again').toBe(entries + 2)
  })
})

// (B1) Until December 2026 the browser's Back from the puzzle showed the list's own entry drawn anew,
// at its top: the list was brought back where it was left only by a door.
test.describe('20. the browser\'s Back and Forward between the puzzle and the list it was left for', () => {
  for (const by of ['the door', 'a drag'] as const) {
    test(`Birdle reached by ${by}: Back shows the list where it was left, Forward the puzzle, and Back the list again`, async ({ page, context, isMobile }) => {
      test.skip(by === 'a drag' && !isMobile, 'a finger: the project with touch')
      const left = await listFarDown(page, './?habitat=wetland')
      expect(left.y, 'how far down the list was left').toBeGreaterThan(1000)
      expect(left.drawn, 'more than the list\'s first page is drawn').toBeGreaterThan(firstPage(page))
      // By the door: a click that a script hands the door, which moves nothing, so the list is left from far down.
      if (by === 'the door') await birdleDoor(page).dispatchEvent('click')
      else await (await fingerOn(context, page)).drags(middle(page), across(page, TO_BIRDLE))
      await onThePuzzle(page)

      await page.goBack()
      await asLeft(page, left, 'after the browser\'s Back')
      await expect.poll(async () => (await read(page)).y, 'where the page stands').toBe(left.y)
      await page.goForward()
      await onThePuzzle(page)
      await expect.poll(() => page.evaluate(() => Math.round(scrollY)), 'Birdle stands at its top').toBe(0)
      await page.goBack()
      await asLeft(page, left, 'after Forward and Back again')

      // Forward to the list that the door "Cards" made, which shows the same view: the same place.
      await page.goForward()
      await onThePuzzle(page)
      await cardsDoor(page).click()
      await asLeft(page, left, 'after "Cards"')
      await page.goBack()
      await onThePuzzle(page)
      await page.goForward()
      await asLeft(page, left, 'after Back to the puzzle and Forward to the list that "Cards" made')
    })
  }

  test('an entry of the list with another view, reached by Back from the puzzle, stands at its top with its first cards', async ({ page }) => {
    // Two entries of the list: wetland birds, and wetland birds with a platform nest; the second is left for the puzzle from far down.
    await page.goto('./?habitat=wetland')
    await expect(tiles(page)).toHaveCount(firstPage(page))
    const first = view(await read(page))
    await openFilters(page)
    await page.locator('app-search .filters-form').getByRole('button', { name: /^platform nest/ }).click()
    await expect(page).toHaveURL(/habitat=wetland&nest=platform$/)
    if (page.viewportSize().width < FILTERS_BESIDE) await filtersButton(page).press('Enter')
    await expect(tiles(page).first()).toBeVisible()
    for (let pages = 0; pages < 2; pages++) {
      const drawn = await tiles(page).count()
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
      await expect(tiles(page)).not.toHaveCount(drawn)
    }
    await page.evaluate(() => window.scrollTo(0, 1200))
    await rests(page)
    const second = await read(page)
    expect(second.y).toBe(1200)
    await birdleDoor(page).dispatchEvent('click')
    await onThePuzzle(page)

    // Two steps back at once: past the list that was left, to the entry before it.
    await page.evaluate(() => history.go(-2))
    await expectPath(page, '')
    await expect.poll(async () => view(await read(page)), 'the entry\'s own view').toEqual(first)
    await rests(page)
    const there = await read(page)
    expect({ drawn: there.drawn, y: there.y }, 'its first cards, at its top').toEqual({ drawn: firstPage(page), y: 0 })
  })

  test('a puzzle that an address opened keeps nothing: Forward to the list that "Cards" led to shows its first cards at its top', async ({ page }) => {
    await page.goto('./birdle')
    await onThePuzzle(page)
    await cardsDoor(page).click()
    await expectPath(page, '')
    await expect(tiles(page)).toHaveCount(firstPage(page))
    for (let pages = 0; pages < 2; pages++) {
      const drawn = await tiles(page).count()
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
      await expect(tiles(page)).not.toHaveCount(drawn)
    }
    await page.evaluate(() => window.scrollTo(0, 1200))
    await rests(page)
    await page.goBack()
    await onThePuzzle(page)
    expect(await page.evaluate(() => (history.state as Record<string, unknown>).listLeft), 'what the puzzle\'s entry keeps').toBeUndefined()
    await page.goForward()
    await expectPath(page, '')
    await expect(tiles(page), 'the list\'s first cards').toHaveCount(firstPage(page))
    await rests(page)
    expect((await read(page)).drawn, 'nothing was brought back').toBe(firstPage(page))
  })
})

// (B2) After a reload on Birdle the list asks for its faces and its symbols only when it is drawn
// again. It was brought to its place while it was still some pixels shorter, and where a ruling stood
// in the window the browser held the page by it: the page ended that much further down than it was left.
test('21. the rulings after a reload: a list that shows its rulings, left among them far down, Birdle by its door, a reload, ' +
  '"Cards": the same ruling stands first in the window, where it stood', async ({ page }) => {
  await page.goto('./?rulings=on')
  const rulings = page.locator('.card-grid .ruling-tile')
  await expect(rulings.first()).toBeVisible()
  // Every ruling and two pages of cards, and then to the forty-fifth ruling, 100px under the window's top.
  while (await tiles(page).count() < 2 * firstPage(page)) {
    const drawn = await drawnOf(page).count()
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await expect(drawnOf(page)).not.toHaveCount(drawn)
  }
  await page.evaluate(() => window.scrollTo(0, Math.round(document.querySelectorAll('.card-grid .ruling-tile')[44].getBoundingClientRect().top + scrollY - 100)))
  await rests(page)
  const left = await read(page)
  expect(left.first, 'a ruling stands first in the window').toMatch(/^ruling 4[2-5]$/)
  expect(left.rulings, 'every ruling is drawn').toBeGreaterThan(54)

  await birdleDoor(page).dispatchEvent('click')
  await onThePuzzle(page)
  await page.reload()
  await onThePuzzle(page)
  await cardsDoor(page).click()
  await expectPath(page, '')
  await expect.poll(async () => place(await read(page)), 'what is drawn, and what stands first in the window').toEqual(place(left))
  // The faces and the symbols have arrived: the list is as long as it was.
  await expect.poll(() => page.evaluate(() => document.fonts.status === 'loaded' && [...document.querySelectorAll('app-display img')].every(picture => (picture as HTMLImageElement).complete)),
    'the list\'s faces and pictures have arrived').toBe(true)
  await rests(page)
  const back = await read(page)
  expect({ first: back.first, off: Math.abs(back.top - left.top) <= 8 ? 'within 8px' : `${back.top - left.top}px` }, 'the ruling that stood first in the window, and how far it stands from where it stood')
    .toEqual({ first: left.first, off: 'within 8px' })
  expect(Math.abs(back.y - left.y), 'how far the page stands from where it stood, in px').toBeLessThanOrEqual(8)
})
