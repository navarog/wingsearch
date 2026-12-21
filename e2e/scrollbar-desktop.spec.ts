import { BrowserContext, Locator, Page, chromium } from '@playwright/test'
import { PNG } from 'pngjs'
import { test, expect, drawsCard, filtersFrame, languageButton, languagePanel, openFilters, tiles } from './fixtures'
import { ZONE, guess, guessBox, helpSheet, openDaily, reveal, wrongGuesses } from './daily'
import { BIRD, data, placeOf, placeOpen } from './draw-ask'

// The bar of an element that scrolls by itself, for a visitor with a mouse (src/_scrollbar.scss).
//
// Where an element of the site scrolls by itself (the filters beside the list, the list of
// languages, Birdle's list of birds, a note's box in a low window), a browser draws a bar of its
// own, in its own grey. For a visitor with a mouse the site draws that bar in its own look: a slim
// thumb with round ends in the brown of a panel's line, no track, the thumb a little darker under
// the pointer. It takes exactly the room the browser's bar takes, so no box of a page is another
// size with it. For a finger nothing differs, and neither with forced colours nor in a browser
// whose bars lie over the content. The window's bar and the bar of a card's page, which stands in
// its place, stay the browser's, and the rail of the chosen filters draws none.
//
// The other tests cannot see a bar: Playwright starts Chromium with `--hide-scrollbars`. This file
// starts it without, as card-page-scrollbar.spec.ts and search-row-scrollbar.spec.ts do.
//
// No colour is typed here: the thumb's colours are read from the root's variables, and an
// element's ground from the element.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] }, ...ZONE })

type Size = { width: number, height: number }
type Kind = 'auto' | 'thin'
const DESK: Size = { width: 1280, height: 800 }
const LOW: Size = { width: 1280, height: 420 }
const LOWER: Size = { width: 1280, height: 300 }
const PHONE: Size = { width: 390, height: 844 }
/** The sizes at which no box may be another size with the site's bar. */
const SIZES: Size[] = [DESK, { width: 1080, height: 800 }, { width: 1079, height: 800 }, { width: 1920, height: 1080 }, { width: 700, height: 900 }]
/** The class of the root element at which every rule of the bar begins, and the two numbers beside it (src/app/bar-room.ts). */
const SITE_BARS = 'site-bars'
const ROOM = { auto: '--bar-room-auto', thin: '--bar-room-thin' }
/** The class of the element that holds the two boxes the app reads a bar's room from (src/app/bar-room.ts). */
const BAR_BOXES = 'bar-boxes'

interface Scroller {
  /** The element, as a visitor names it. */
  name: string
  /** The window in which it scrolls by itself, as the test opens it. */
  at: Size
  /** Opens the view that shows it. */
  open: (page: Page, visit: { context: BrowserContext, baseURL: string }) => Promise<unknown>
  /** The element that scrolls. */
  element: (page: Page) => Locator
  /** Its `scrollbar-width` by its own stylesheet: the kind of the browser's bar it has. */
  kind?: Kind
  /** It scrolls sideways, so its bar lies under it. */
  sideways?: true
}

async function list(page: Page, query = '') {
  await page.goto(`./${query}`)
  await expect(tiles(page).first()).toBeVisible()
  await openFilters(page)
}

async function languages(page: Page) {
  await list(page)
  await languageButton(page).click()
  await expect(languagePanel(page).locator('.rows.all .row').first()).toBeVisible()
}

async function card(page: Page, id: number, query = '') {
  await page.goto(`card/${id}${query}`)
  await drawsCard(page, id)
  await expect(page.locator('.card-page.arriving')).toHaveCount(0)
}

// The bird whose German texts the build's own file marks the most of as not printed: its page has the
// note on such texts, with the longest box (the first such bird by its number).
const NOTED = Object.entries((data('i18n/de.json') as { birds: Record<string, { m?: string[], c?: Record<string, string> }> }).birds)
  .map(([id, bird]) => ({ id: +id, texts: (bird.m?.length ?? 0) + Object.keys(bird.c ?? {}).length }))
  .filter(bird => bird.id < 1000)
  .sort((a, b) => b.texts - a.texts || a.id - b.id)[0]

/** The elements that draw the site's bar, each in a view in which it scrolls. */
const SCROLLERS: Scroller[] = [
  {
    name: 'the filters beside the list',
    at: DESK,
    kind: 'thin',
    open: page => list(page),
    element: filtersFrame,
  },
  {
    name: 'the list of languages',
    at: DESK,
    open: languages,
    element: page => languagePanel(page).locator('.scroll'),
  },
  {
    name: 'the list of the bonus cards field',
    at: DESK,
    open: async page => {
      await list(page)
      await page.locator('app-search').getByRole('combobox', { name: 'Search birds by applicable bonus cards' }).focus()
      await expect(page.locator('.mat-mdc-autocomplete-panel mat-option').first()).toBeVisible()
    },
    element: page => page.locator('.mat-mdc-autocomplete-panel'),
  },
  {
    name: 'the list of "Bird display", in a low window',
    at: LOWER,
    open: async page => {
      await list(page)
      await page.locator('app-search .assetPack-select mat-select').click()
      await expect(page.locator('.mat-mdc-select-panel mat-option').first()).toBeVisible()
    },
    element: page => page.locator('.mat-mdc-select-panel'),
  },
  {
    name: 'the list of plate credits',
    at: DESK,
    open: async page => {
      // Under a list of one card the footer is in reach: under the whole list it moves away as the list takes its next cards.
      await page.goto('./?find=osprey')
      await expect(tiles(page)).toHaveCount(1)
      await page.locator('app-root button.plate-credits').click()
      await expect(page.locator('.mat-mdc-dialog-content.plate-credits a').first()).toBeVisible()
    },
    element: page => page.locator('.mat-mdc-dialog-content.plate-credits'),
  },
  {
    name: 'the dialog about helping with a language, in a low window',
    at: LOWER,
    open: async page => {
      await languages(page)
      await languagePanel(page).locator('.about > button').click()
      await expect(page.locator('app-language-dialog .mat-mdc-dialog-content')).toBeVisible()
    },
    element: page => page.locator('app-language-dialog .mat-mdc-dialog-content'),
  },
  {
    name: 'the place that asks for hand-made art, in a low window',
    at: LOWER,
    open: async page => {
      await page.goto(placeOf(BIRD))
      await placeOpen(page)
    },
    element: page => page.locator('.cdk-overlay-pane.draw-ask-panel .mat-mdc-dialog-surface'),
  },
  {
    name: 'a box of the part about the bird, in a low window',
    at: LOWER,
    open: async page => {
      await card(page, 2)
      await expect(page.locator('app-bird-side #sources')).toBeAttached()
      // The box that says the most, of those whose small "i" is in sight.
      const id = await page.locator('app-bird-side').evaluate(part => [...part.querySelectorAll<HTMLElement>('button.i[popovertarget]')]
        .filter(button => button.getClientRects().length > 0)
        .map(button => button.getAttribute('popovertarget'))
        .sort((a, b) => part.querySelector(`#${b}`).textContent.length - part.querySelector(`#${a}`).textContent.length)[0])
      await page.locator(`app-bird-side button.i[popovertarget="${id}"]`).first().click()
      await expect(page.locator('app-bird-side .pop:popover-open')).toBeVisible()
    },
    element: page => page.locator('app-bird-side .pop:popover-open'),
  },
  {
    name: 'the box of the note on a card\'s texts, in a low window',
    at: LOW,
    open: async page => {
      await card(page, NOTED.id, '?lang=de')
      await page.locator('.card-page app-translation-note button.mark').click()
      await expect(page.locator('app-translation-note .box')).toBeVisible()
    },
    element: page => page.locator('app-translation-note .box'),
  },
  {
    name: 'the row of bonus cards on a card\'s page, in a narrow window',
    at: { width: 700, height: 900 },
    sideways: true,
    open: async page => {
      await card(page, 2)
      await page.locator('.card-page app-bonus-strip .strip').scrollIntoViewIfNeeded()
    },
    element: page => page.locator('.card-page app-bonus-strip .strip'),
  },
  {
    name: 'Birdle\'s list of birds',
    at: DESK,
    open: async page => {
      await openDaily(page)
      await guessBox(page).fill('a')
      await expect(page.locator('#daily-options li[role=option]').first()).toBeVisible()
    },
    element: page => page.locator('#daily-options'),
  },
  {
    name: 'Birdle\'s sheet "How to play", in a low window',
    at: LOW,
    open: page => openDaily(page, undefined, { keepHelp: true }),
    element: page => helpSheet(page).locator('.inside'),
  },
  {
    name: 'Birdle\'s sheet of the results, in a low window',
    at: LOW,
    open: async page => {
      await openDaily(page)
      await page.locator('app-daily-page .open-stats').click()
      await expect(page.locator('app-daily-stats dialog')).toBeVisible()
    },
    element: page => page.locator('app-daily-stats dialog'),
  },
  {
    name: 'Birdle\'s result as a text to copy, after a game of eight guesses',
    at: DESK,
    open: async page => {
      await openDaily(page)
      // A game that this browser has played to its end is shown as it ended.
      const over = await page.evaluate(() => /"r":/.test(localStorage.getItem('wingsearch.daily') ?? ''))
      if (!over) for (const name of wrongGuesses(8)) await guess(page, name)
      // Nothing takes the text in this browser, so the page shows it to be copied by hand.
      await reveal(page).locator('.share').click()
      await expect(reveal(page).locator('textarea.share-text')).toBeVisible()
    },
    element: page => reveal(page).locator('textarea.share-text'),
  },
]

/** What the root element says of the browser's bars. */
const root = (page: Page) => page.evaluate(([name, rooms]) => {
  const element = document.documentElement
  return { class: element.classList.contains(name), auto: element.style.getPropertyValue(rooms.auto), thin: element.style.getPropertyValue(rooms.thin) }
}, [SITE_BARS, ROOM] as const)

/** The colours of the bar, read from the root's three variables as the browser reads a colour. */
const colours = (page: Page) => page.evaluate(() => {
  const probe = document.createElement('span')
  document.body.appendChild(probe)
  const read = (name: string) => {
    probe.style.color = `var(${name})`
    return getComputedStyle(probe).color
  }
  const out = { thumb: read('--ws-scroll-thumb'), on: read('--ws-scroll-thumb-on'), track: read('--ws-scroll-track') }
  probe.remove()
  return out
})

/** The room the browser gives a bar of its own of each kind, on boxes of the test's own that no rule of the site reaches. */
const ownRooms = (page: Page) => page.evaluate(() => Object.fromEntries(['auto', 'thin'].map(kind => {
  const box = document.createElement('div')
  box.style.cssText = 'position: fixed; top: 0; left: 0; width: 80px; height: 80px; overflow: scroll; visibility: hidden'
  box.style.setProperty('scrollbar-width', kind)
  document.body.appendChild(box)
  const room = box.offsetWidth - box.clientWidth
  box.remove()
  return [kind, room]
})) as Record<'auto' | 'thin', number>)

/** What a stylesheet makes of an element's bar, and the same of a box of the test's own, which no rule of the site reaches. */
const styles = (target: Locator) => target.evaluate(element => {
  const read = (el: Element) => {
    const bar = getComputedStyle(el, '::-webkit-scrollbar'), thumb = getComputedStyle(el, '::-webkit-scrollbar-thumb')
    const track = getComputedStyle(el, '::-webkit-scrollbar-track')
    return {
      colour: getComputedStyle(el).scrollbarColor,
      bar: [bar.width, bar.height].join(' '),
      thumb: [thumb.backgroundColor, thumb.borderTopWidth, thumb.borderRadius, thumb.minHeight].join(' '),
      track: [track.backgroundColor, track.marginTop].join(' '),
    }
  }
  const box = document.createElement(element.tagName === 'TEXTAREA' ? 'textarea' : 'div')
  document.body.appendChild(box)
  // Whether the bar is taken away outright (`display: none`), which is how the rail of the chosen filters has none.
  const out = { width: getComputedStyle(element).scrollbarWidth, display: getComputedStyle(element, '::-webkit-scrollbar').display, its: read(element), own: read(box) }
  box.remove()
  return out
})

/** The boxes of an element and of its first and last child, with the site's bar and with the browser's own in its place. */
const boxes = (target: Locator) => target.evaluate((element: HTMLElement, name) => {
  const read = () => {
    const style = getComputedStyle(element)
    const border = (side: string) => parseFloat(style.getPropertyValue(`border-${side}-width`)) || 0
    const rect = (child: Element | null) => child ? (({ x, y, width, height }) => [x, y, width, height])(child.getBoundingClientRect()) : null
    return {
      client: [element.clientWidth, element.clientHeight],
      offset: [element.offsetWidth, element.offsetHeight],
      // The room of a bar at its side, and of one under it.
      room: [element.offsetWidth - element.clientWidth - border('left') - border('right'), element.offsetHeight - element.clientHeight - border('top') - border('bottom')],
      holds: [element.scrollWidth, element.scrollHeight],
      first: rect(element.firstElementChild),
      last: rect(element.lastElementChild),
    }
  }
  const page = document.documentElement
  const said = page.classList.contains(name)
  // With the class every rule of the site's bar begins at, where the pointer is a mouse; without it no rule
  // of the bar applies, and the browser draws its own, of the element's own kind.
  page.classList.add(name)
  const site = read()
  page.classList.remove(name)
  const own = read()
  page.classList.toggle(name, said)
  const style = getComputedStyle(element)
  return {
    site, own,
    scrolls: [/auto|scroll/.test(style.overflowX) && element.scrollWidth > element.clientWidth, /auto|scroll/.test(style.overflowY) && element.scrollHeight > element.clientHeight],
  }
}, SITE_BARS)

interface Drawn {
  /** The colour in the thumb's middle. */
  thumb: string
  /** The colour of the bar's room beside the thumb, along the bar. */
  track: string
  /** The ground of the element: the first colour behind it that lets nothing through. */
  ground: string
  /** The colour at the bar's far end, beside the thumb's line: where a browser draws a corner beside a grip or a second bar. */
  corner: string
  /** How many pixels of the thumb's colour lie across the bar at the thumb's middle, and at its first line. */
  across: number
  acrossAtItsEnd: number
  /** The room on either side of the thumb, across the bar. */
  sides: [number, number]
  /** How long the thumb is, and where its middle lies in the window. */
  long: number
  middle: { x: number, y: number }
  room: number
}

/**
 * The bar of an element as the page draws it, read from a picture of the window: the thumb is the
 * longest run of the thumb's colour along the middle of the bar's room.
 */
async function drawn(page: Page, target: Locator, thumb: string, sideways = false): Promise<Drawn | { thumb: null, room: number }> {
  const at = await target.evaluate((element: HTMLElement, across) => {
    const style = getComputedStyle(element)
    const border = (side: string) => parseFloat(style.getPropertyValue(`border-${side}-width`)) || 0
    const rect = element.getBoundingClientRect()
    let ground = 'rgba(0, 0, 0, 0)'
    for (let up: Element | null = element; up && /rgba\(.*, 0\)|transparent/.test(ground); up = up.parentElement) ground = getComputedStyle(up).backgroundColor
    const room = across
      ? element.offsetHeight - element.clientHeight - border('top') - border('bottom')
      : element.offsetWidth - element.clientWidth - border('left') - border('right')
    // The bar's room: a strip inside the element's border, at its right or, sideways, at its foot.
    const strip = across
      ? { x: rect.left + border('left'), y: rect.bottom - border('bottom') - room, width: rect.width - border('left') - border('right'), height: room }
      : { x: rect.right - border('right') - room, y: rect.top + border('top'), width: room, height: rect.height - border('top') - border('bottom') }
    return { ground, room, strip, window: [innerWidth, innerHeight] }
  }, sideways)
  if (at.room <= 0) return { thumb: null, room: at.room }
  // The part of the strip that is in the window.
  const x = Math.max(0, Math.round(at.strip.x)), y = Math.max(0, Math.round(at.strip.y))
  const clip = { x, y, width: Math.min(at.window[0], Math.round(at.strip.x + at.strip.width)) - x, height: Math.min(at.window[1], Math.round(at.strip.y + at.strip.height)) - y }
  const picture = PNG.sync.read(await page.screenshot({ clip }))
  const colour = (px: number, py: number) => {
    const i = (py * picture.width + px) * 4
    return `rgb(${picture.data[i]}, ${picture.data[i + 1]}, ${picture.data[i + 2]})`
  }
  // Along the bar and across it, whichever way it lies.
  const long = sideways ? picture.width : picture.height, wide = sideways ? picture.height : picture.width
  const pixel = (along: number, across: number) => sideways ? colour(along, across) : colour(across, along)
  const mid = Math.floor(wide / 2)
  let best = { from: 0, length: 0 }
  for (let from = 0; from < long;) {
    let to = from
    while (to < long && pixel(to, mid) === thumb) to++
    if (to - from > best.length) best = { from, length: to - from }
    from = to + 1
  }
  if (!best.length) return { thumb: null, room: at.room }
  const count = (along: number) => Array.from({ length: wide }, (_, across) => pixel(along, across)).filter(c => c === thumb).length
  const centre = best.from + Math.floor(best.length / 2)
  const line = Array.from({ length: wide }, (_, across) => pixel(centre, across) === thumb)
  // The track beside the thumb: past its far end where the bar goes on there, else before its near end.
  const beside = best.from + best.length + 6 < long ? best.from + best.length + 6 : best.from - 6
  return {
    thumb: pixel(centre, mid),
    track: pixel(beside, mid),
    ground: at.ground,
    corner: pixel(long - wide + 2, 2),
    across: count(centre),
    acrossAtItsEnd: count(best.from),
    sides: [line.indexOf(true), wide - 1 - line.lastIndexOf(true)],
    long: best.length,
    middle: sideways ? { x: clip.x + centre + 0.5, y: clip.y + mid + 0.5 } : { x: clip.x + mid + 0.5, y: clip.y + centre + 0.5 },
    room: at.room,
  }
}

/**
 * Waits until the element stands where it will stay: a list or a dialog of Material's grows to its size
 * when it opens, and its boxes are other boxes from one frame to the next until then.
 */
const rests = (target: Locator) => expect.poll(() => target.evaluate(element => new Promise<boolean>(done => {
  const read = () => JSON.stringify([element, element.firstElementChild, element.lastElementChild]
    .map(part => part ? (({ x, y, width, height }) => [x, y, width, height])(part.getBoundingClientRect()) : null))
  const before = read()
  requestAnimationFrame(() => requestAnimationFrame(() => done(before === read())))
})), 'the element stands where it stays').toBe(true)

/** The element scrolls by itself in this view, and the site's bar is what a visitor with a mouse is shown on it. */
async function showsTheSitesBar(page: Page, scroller: Scroller) {
  const target = scroller.element(page)
  await rests(target)
  // The pointer off the bar: a press that opened the element can have left it where the thumb then came to stand.
  const off = await target.evaluate(element => {
    const rect = element.getBoundingClientRect()
    return { x: rect.left + Math.min(40, rect.width / 4), y: Math.max(rect.top, 0) + Math.min(40, (Math.min(rect.bottom, innerHeight) - Math.max(rect.top, 0)) / 2) }
  })
  await page.mouse.move(off.x, off.y)
  const { thumb, on, track } = await colours(page)
  expect(track, 'the track is not drawn').toBe('rgba(0, 0, 0, 0)')
  expect(await root(page), 'this browser\'s bars take room, and the root says how much').toEqual({ class: true, auto: `${(await ownRooms(page)).auto}px`, thin: `${(await ownRooms(page)).thin}px` })
  const box = await boxes(target)
  expect(box.scrolls[scroller.sideways ? 0 : 1], `${scroller.name} scrolls by itself in this view`).toBe(true)

  // The picture: the thumb in the thumb's colour, slim, in the middle of the bar's room, with round ends,
  // and beside it the element's own ground.
  let bar: Drawn
  await expect.poll(async () => (bar = await drawn(page, target, thumb, scroller.sideways) as Drawn).thumb, `the thumb of ${scroller.name} is drawn in the colour of --ws-scroll-thumb`).toBe(thumb)
  expect(bar.track, 'the bar\'s room beside the thumb shows the element\'s own ground').toBe(bar.ground)
  expect(bar.corner, 'so does the bar\'s far end, where a browser draws a corner beside a grip or a second bar').toBe(bar.ground)
  expect(bar.across, 'the thumb is slim: narrower than half the bar\'s room, and no hairline').toBeGreaterThanOrEqual(3)
  expect(bar.across).toBeLessThanOrEqual(bar.room / 2)
  expect(bar.sides[0], 'the thumb stands in the middle of the bar\'s room').toBe(bar.sides[1])
  expect(bar.acrossAtItsEnd, 'the thumb\'s ends are round: its first line is narrower than its middle').toBeLessThan(bar.across)
  expect(bar.long, 'the thumb is long enough to take hold of').toBeGreaterThanOrEqual(24)

  // The stylesheet: the bar's parts are the site's, as wide as the room of the element's kind.
  const style = await styles(target)
  expect(style.width, 'the parts count only while scrollbar-width is auto').toBe('auto')
  expect(style.its.bar).toBe(`${bar.room}px ${bar.room}px`)
  // What a stylesheet makes of the thumb goes by the element where no bar is asked: under the pointer the element's thumb is the darker one.
  expect([thumb, on]).toContain(style.its.thumb.split(' ').slice(0, 3).join(' '))
  expect(parseFloat(style.its.thumb.split(' ').at(-2)), 'the thumb\'s ends are round').toBeGreaterThanOrEqual(bar.room / 2)

  // Under the pointer the thumb is a little darker.
  await page.mouse.move(bar.middle.x, bar.middle.y)
  await expect.poll(async () => (await drawn(page, target, on, scroller.sideways)).thumb, 'under the pointer the thumb has the colour of --ws-scroll-thumb-on').toBe(on)
  expect(on).not.toBe(thumb)
  return bar
}

test.describe('with a mouse', () => {
  test.beforeEach(({ isMobile }) => {
    test.skip(isMobile, 'a phone has a finger: the stories of a finger are below')
  })

  test('the filters beside the list draw a slim thumb in the colour of a panel\'s line on the panel\'s own ground, darker under the pointer, and the thumb can be dragged', async ({ page, context, baseURL }) => {
    const filters = SCROLLERS[0]
    await filters.open(page, { context, baseURL })
    const bar = await showsTheSitesBar(page, filters)

    // The thumb stands inside the panel's line and clear of its round corners.
    const panel = await filtersFrame(page).evaluate(element => {
      const rect = element.getBoundingClientRect()
      return { top: rect.top, right: rect.right, line: parseFloat(getComputedStyle(element).borderRightWidth), corner: parseFloat(getComputedStyle(element).borderTopRightRadius) }
    })
    expect(bar.sides[1], 'the thumb stands off the panel\'s line').toBeGreaterThanOrEqual(2)
    expect(bar.middle.y - bar.long / 2 - panel.top, 'the thumb begins under the panel\'s round corner').toBeGreaterThanOrEqual(panel.corner / 2)

    // The bar takes the pointer as the browser's does: the thumb is dragged, and the filters follow.
    const { on } = await colours(page)
    await page.mouse.down()
    await page.mouse.move(bar.middle.x, bar.middle.y + 120, { steps: 4 })
    await expect.poll(() => filtersFrame(page).evaluate(element => element.scrollTop), 'the dragged thumb scrolls the filters').toBeGreaterThan(100)
    await expect.poll(async () => (await drawn(page, filtersFrame(page), on)).thumb, 'while it is dragged the thumb has the colour of --ws-scroll-thumb-on').toBe(on)
    await page.mouse.up()
  })

  for (const scroller of SCROLLERS.slice(1)) {
    test(`${scroller.name}: a slim thumb in the colour of a panel's line on the element's own ground, darker under the pointer`, async ({ page, context, baseURL }) => {
      await page.setViewportSize(scroller.at)
      await scroller.open(page, { context, baseURL })
      await showsTheSitesBar(page, scroller)
    })
  }

  for (const scroller of SCROLLERS) {
    test(`${scroller.name}: no box is another size with the site's bar than with the browser's own`, async ({ page, context, baseURL }) => {
      for (const size of [scroller.at, ...SIZES.filter(size => size !== scroller.at)]) {
        await page.setViewportSize(size)
        await scroller.open(page, { context, baseURL })
        const target = scroller.element(page)
        const here = `${scroller.name} at ${size.width} by ${size.height}`
        await rests(target)
        const box = await boxes(target)
        const own = await ownRooms(page)
        // The same boxes with the class on the root, which is where every rule of the site's bar begins, and without it.
        expect(box.site, `${here}: with the site's bar and with the browser's own`).toEqual(box.own)
        const [sideways, down] = box.scrolls
        if (size === scroller.at) expect(scroller.sideways ? sideways : down, `${here} scrolls by itself`).toBe(true)
        // Where it scrolls, the bar has the room of a bar of the browser's own of the element's kind.
        const kind = scroller.kind ?? 'auto'
        if (down) expect(box.site.room[0], here).toBe(own[kind])
        if (sideways) expect(box.site.room[1], here).toBe(own[kind])
      }
    })
  }

  test('in a window as narrow as a phone\'s the pointer still decides: the list of languages and Birdle\'s list of birds draw the site\'s bar', async ({ page, context, baseURL }) => {
    await page.setViewportSize(PHONE)
    for (const name of ['the list of languages', 'Birdle\'s list of birds']) {
      const scroller = SCROLLERS.find(one => one.name === name)
      await scroller.open(page, { context, baseURL })
      await showsTheSitesBar(page, scroller)
    }
  })

  test('the rail of the chosen filters scrolls and draws no bar', async ({ page }) => {
    await list(page, '?habitat=wetland,-forest&nest=platform,bowl&eggs=2-4&points=3-5&food=fish,-seed&power=brown&wingspan=41-500&beak=left')
    const rail = page.locator('app-search app-filter-chips.rail')
    await expect.poll(() => rail.evaluate(element => element.scrollWidth - element.clientWidth), 'the chips are wider than the rail').toBeGreaterThan(0)
    const box = await boxes(rail)
    expect(box.site.room, 'no room for a bar, at its side or under it').toEqual([0, 0])
    expect(box.site).toEqual(box.own)
    const style = await styles(rail)
    expect(style.width).toBe('none')
    expect(style.display).toBe('none')
    expect(style.its.thumb, 'no rule of the site\'s bar reaches the rail').toBe(style.own.thumb)
    expect(style.its.colour).toBe('auto')
  })

  test('the window\'s bar and the bar of a card\'s page are the browser\'s own, and a page\'s bar is as wide as the window\'s', async ({ page }) => {
    await page.goto('./')
    const { thumb } = await colours(page)
    await expect(tiles(page).first()).toBeVisible()
    const own = await ownRooms(page)
    /** The colours down the middle of a bar at the window's right edge. */
    const atTheEdge = async (room: number) => {
      const picture = PNG.sync.read(await page.screenshot({ clip: { x: DESK.width - room, y: 0, width: room, height: DESK.height } }))
      const mid = Math.floor(room / 2)
      return new Set(Array.from({ length: picture.height }, (_, y) => `rgb(${[0, 1, 2].map(c => picture.data[(y * picture.width + mid) * 4 + c]).join(', ')})`))
    }
    const ofTheWindow = await page.evaluate(() => {
      const read = (el: Element) => [getComputedStyle(el).scrollbarWidth, getComputedStyle(el).scrollbarColor, getComputedStyle(el, '::-webkit-scrollbar').width,
        getComputedStyle(el, '::-webkit-scrollbar-thumb').backgroundColor].join(' ')
      return { room: innerWidth - document.documentElement.clientWidth, scrolls: document.documentElement.scrollHeight > innerHeight, root: read(document.documentElement), body: read(document.body) }
    })
    expect(ofTheWindow.scrolls, 'the list is longer than the window').toBe(true)
    expect(ofTheWindow.room, 'the window\'s bar takes the room of a bar of the browser\'s own').toBe(own.auto)
    expect([ofTheWindow.root, ofTheWindow.body]).toEqual(['auto auto auto rgba(0, 0, 0, 0)', 'auto auto auto rgba(0, 0, 0, 0)'])
    expect(await atTheEdge(own.auto), 'the window\'s bar has nothing in the thumb\'s colour').not.toContain(thumb)

    for (const id of [2, 1000]) {
      // A bird's page and a bonus card's.
      await page.goto(`card/${id}`)
      await expect(page.locator('.card-page h1')).toBeVisible()
      await expect(page.locator('.card-page.arriving')).toHaveCount(0)
      const sheet = page.locator('.card-page')
      await expect.poll(() => sheet.evaluate(element => element.scrollHeight > element.clientHeight), `the page of card ${id} is longer than the window`).toBe(true)
      const box = await boxes(sheet)
      expect(box.site, `the page of card ${id}`).toEqual(box.own)
      expect(box.site.room[0], `the bar of the page of card ${id} is as wide as the window's`).toBe(ofTheWindow.room)
      const style = await styles(sheet)
      expect([style.width, style.its], `no rule of the site's bar reaches the page of card ${id}`).toEqual(['auto', style.own])
      await expect.poll(() => sheet.evaluate(element => Math.round(element.getBoundingClientRect().right)), 'the page reaches the window\'s edge').toBe(DESK.width)
      expect(await atTheEdge(own.auto), `the bar of the page of card ${id} has nothing in the thumb's colour`).not.toContain(thumb)
    }
  })

  test('with forced colours the system\'s bar stands: no rule of the site\'s bar applies to the filters or to the list of languages', async ({ page, context, baseURL }) => {
    await page.emulateMedia({ forcedColors: 'active' })
    for (const scroller of SCROLLERS.slice(0, 2)) {
      await scroller.open(page, { context, baseURL })
      expect(await page.evaluate(() => matchMedia('(forced-colors: active)').matches)).toBe(true)
      const target = scroller.element(page)
      const style = await styles(target)
      expect([style.width, style.its], scroller.name).toEqual([scroller.kind ?? 'auto', style.own])
      const box = await boxes(target)
      expect(box.scrolls[1], `${scroller.name} scrolls by itself`).toBe(true)
      expect(box.site, scroller.name).toEqual(box.own)
      expect(box.site.room[0], scroller.name).toBe((await ownRooms(page))[scroller.kind ?? 'auto'])
    }
  })
})

/** No rule of the site's bar reaches the element, with the root as it is and with the class and the two numbers put on it. */
async function keepsTheBrowsersBar(page: Page, scroller: Scroller) {
  const target = scroller.element(page)
  await rests(target)
  const kind = await target.evaluate((element, wide) => wide && element.matches('aside.filters') ? 'thin' : 'auto', (page.viewportSize()?.width ?? 0) >= 1080)
  const asItIs = await styles(target)
  expect([asItIs.width, asItIs.its], `${scroller.name}, as the page is`).toEqual([kind, asItIs.own])
  // A device with a finger whose bars take room has the class and the numbers: the media rule alone keeps the bar off.
  const before = await boxes(target)
  await page.evaluate(([name, rooms]) => {
    document.documentElement.classList.add(name)
    document.documentElement.style.setProperty(rooms.auto, '15px')
    document.documentElement.style.setProperty(rooms.thin, '10px')
  }, [SITE_BARS, ROOM] as const)
  const withTheClass = await styles(target)
  expect([withTheClass.width, withTheClass.its], `${scroller.name}, with the class and the numbers on the root`).toEqual([kind, asItIs.own])
  const after = await boxes(target)
  expect(after.site, `${scroller.name}: its boxes with the class on the root`).toEqual(before.site)
  expect(after.site).toEqual(after.own)
}

test.describe('with a finger', () => {
  test.beforeEach(({ isMobile }) => {
    test.skip(!isMobile, 'the desktop has a mouse: its stories are above')
  })

  test('the root has nothing a rule of the site\'s bar could take hold of', async ({ page }) => {
    await list(page)
    expect(await page.evaluate(() => matchMedia('(hover: hover) and (pointer: fine)').matches), 'the pointer is a finger').toBe(false)
    expect(await root(page)).toEqual({ class: false, auto: '', thin: '' })
    expect(await page.evaluate(() => document.documentElement.getAttribute('style')), 'no number is set on the root').toBeNull()
  })

  for (const scroller of SCROLLERS) {
    test(`${scroller.name}: the bar is the device's own, also where the root has the class`, async ({ page, context, baseURL }) => {
      await scroller.open(page, { context, baseURL })
      await keepsTheBrowsersBar(page, scroller)
    })
  }
})

test.describe('with a finger in a wide window', () => {
  test.use({ hasTouch: true })

  test('the pointer decides, not the width: at 1280 by 800 the filters, the list of languages and Birdle\'s list of birds keep the browser\'s bar', async ({ page, context, baseURL, isMobile }) => {
    test.skip(isMobile, 'the phone\'s own stories are above')
    expect(page.viewportSize()).toEqual(DESK)
    await page.goto('./')
    const { thumb } = await colours(page)
    for (const name of ['the filters beside the list', 'the list of languages', 'Birdle\'s list of birds']) {
      const scroller = SCROLLERS.find(one => one.name === name)
      await scroller.open(page, { context, baseURL })
      expect(await page.evaluate(() => [matchMedia('(pointer: coarse)').matches, matchMedia('(hover: hover) and (pointer: fine)').matches]), 'the pointer is a finger').toEqual([true, false])
      const target = scroller.element(page)
      const box = await boxes(target)
      // The browser's bars take room here as with a mouse: the media rule is what keeps the site's bar off.
      expect(box.scrolls[1], `${scroller.name} scrolls by itself`).toBe(true)
      expect(box.site.room[0], scroller.name).toBe((await ownRooms(page))[scroller.kind ?? 'auto'])
      expect((await drawn(page, target, thumb)).thumb, `${scroller.name} draws nothing in the thumb's colour`).toBeNull()
      await keepsTheBrowsersBar(page, scroller)
    }
  })
})

// The app reads the room of the browser's bars again at every resize of the window, and a window is
// resized often: by hand with a mouse, and on a phone whenever the browser's own bar comes or goes.
// It reads two boxes that stay in the page, in a host nobody sees (src/app/bar-room.ts). A box that
// was put into the page and taken out again at each reading sent the browser through the whole
// page's styles: some milliseconds a resize on a phone, for a bar that a finger never gets.
test.describe('at a resize of the window, with a mouse and with a finger', () => {
  test('the app puts nothing into the page and takes nothing out, and the boxes it reads take no room and show nothing', async ({ page }) => {
    await page.goto('./')
    await expect(tiles(page).first()).toBeVisible()
    const frames = () => page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))

    const host = await page.evaluate(name => {
      const hosts = Array.from(document.querySelectorAll<HTMLElement>(`.${name}`))
      const [host] = hosts
      const rect = host?.getBoundingClientRect()
      // From here on: every element that comes into the page beside the app or leaves it, and whatever changes among the boxes.
      const seen = { changes: 0 }
      const watch = new MutationObserver(records => { seen.changes += records.length })
      watch.observe(document.body, { childList: true })
      if (host?.shadowRoot) watch.observe(host.shadowRoot, { childList: true, subtree: true, attributes: true })
      Object.assign(window, { barBoxesSeen: seen })
      return {
        hosts: hosts.length, inTheBody: host?.parentElement === document.body, holds: host?.children.length, boxes: host?.shadowRoot?.children.length,
        size: rect && [rect.width, rect.height], visibility: host && getComputedStyle(host).visibility, hidden: host?.getAttribute('aria-hidden'),
      }
    }, BAR_BOXES)
    expect(host, 'one host, which takes no room, shows nothing and is kept from a screen reader, with the two boxes where no walk over the page meets them')
      .toEqual({ hosts: 1, inTheBody: true, holds: 0, boxes: 2, size: [0, 0], visibility: 'hidden', hidden: 'true' })

    // The window made smaller and as large as it was again, and five more resizes told to the page.
    const size = page.viewportSize()
    await page.setViewportSize({ width: size.width - 40, height: size.height - 60 })
    await frames()
    await page.setViewportSize(size)
    await frames()
    await page.evaluate(() => { for (let i = 0; i < 5; i++) window.dispatchEvent(new Event('resize')) })
    await frames()

    expect(await page.evaluate(() => (window as unknown as { barBoxesSeen: { changes: number } }).barBoxesSeen.changes),
      'what came into the page beside the app, left it or changed among the boxes').toBe(0)
  })
})

// The tests' browser as it starts by default hides every bar, and none takes room: a browser of the
// test's own, because one file asks its workers for one kind of browser.
test('in a browser whose bars take no room the root has no class and no number, and no element has a bar of the site\'s', async ({ baseURL, isMobile }) => {
  test.skip(isMobile, 'a phone\'s bars take no room in either browser: its stories are above')
  // With every argument the tests' browser has by default, whatever this file asks of its workers' browser.
  const browser = await chromium.launch({ ignoreDefaultArgs: [] })
  try {
    const context = await browser.newContext({ baseURL, viewport: DESK, serviceWorkers: 'block' })
    // Nothing leaves the site, as in every test (fixtures.ts).
    const origin = new URL(baseURL).origin
    await context.route(url => /^(https?|wss?):/.test(url.href) && !url.href.startsWith(origin), route => route.abort('blockedbyclient'))
    const page = await context.newPage()
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    for (const scroller of SCROLLERS.slice(0, 2)) {
      await scroller.open(page, { context, baseURL })
      expect(await ownRooms(page), 'this browser\'s bars take no room').toEqual({ auto: 0, thin: 0 })
      expect(await root(page)).toEqual({ class: false, auto: '', thin: '' })
      expect(await page.evaluate(() => document.documentElement.getAttribute('style'))).toBeNull()
      const target = scroller.element(page)
      const style = await styles(target)
      expect([style.width, style.its], scroller.name).toEqual([scroller.kind ?? 'auto', style.own])
      const box = await boxes(target)
      expect([box.scrolls[1], box.site.room], scroller.name).toEqual([true, [0, 0]])
    }
    expect(errors).toEqual([])
  } finally {
    await browser.close()
  }
})
