import { readFileSync } from 'node:fs'
import { Locator, Page } from '@playwright/test'
import { PNG } from 'pngjs'
import { RULES_PAGE } from '../src/app/store/rules-page'
import { contrast, paintedTexts } from './contrast'
import { counted, leave } from './count-stand-in'
import { test, expect, expectPath, searchBox, tiles, firstPage } from './fixtures'
import { holdBack } from './page-watch'

// The band at the head of the list's page and of Birdle's (src/app/band): the site's name with what the site is,
// which together are one link to the list, the logo's bird, and the doors to the parts of the
// site. On both screens.
//
// What is held: where the band stands and what it holds at each width; that the bird is cut from
// the logo's own file and kept from a screen reader; that the doors are a navigation whose door
// "Cards" says which page a visitor is on, with no door and no gap for the rules question page
// while the site has none (src/app/store/rules-page.ts); that the link and the door "Cards" keep
// a visitor's search and filters; what the count is told; the keyboard; how each text stands out
// from the band; and the doors in two languages with longer words and another script.

/** The picture the band's bird is cut from, as the band's component names it. */
const LOGO = /BAND_LOGO = '([^']+)'/.exec(readFileSync('src/app/band/band.component.ts', 'utf8'))[1]
/** From this width of window the band holds the site's name, and from this one Birdle's door its second line. */
const NAME_FROM = 1024
const LINE_FROM = 420
const HOME_NAME = 'Wingsearch, unofficial fan site: all cards'

const band = (page: Page) => page.locator('app-site-band header.band')
const home = (page: Page) => page.locator('app-site-band a.home')
const nav = (page: Page) => page.getByRole('navigation', { name: 'Parts of the site' })
const doors = (page: Page) => nav(page).getByRole('link')
const cards = (page: Page) => nav(page).getByRole('link', { name: 'Cards', exact: true })
const birdle = (page: Page) => page.locator('app-site-band app-daily-link a')
const wide = (page: Page) => page.viewportSize().width

/** The page has drawn what the last press or key changed. */
const drawn = (page: Page) => page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))

const box = async (target: Locator) => {
  const found = await target.boundingBox()
  expect(found, 'it is drawn').not.toBeNull()
  return found
}

/** What two boxes share, in px each way: nothing where either is 0.5 or less. */
const shared = (a: { x: number, y: number, width: number, height: number }, b: typeof a) =>
  [Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x), Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)]
const apart = (a: Parameters<typeof shared>[0], b: typeof a) => shared(a, b).some(length => length <= 0.5)

/** A colour of the page as red, green and blue, read from what the browser made of it. */
const rgbOf = (colour: string) => /rgba?\(([^)]+)\)/.exec(colour)[1].split(/[\s,/]+/).slice(0, 3).map(Number)
/** A token of the look, as the colour a browser makes of it. */
const token = (page: Page, name: string) => page.evaluate(name => {
  const probe = document.body.appendChild(document.createElement('span'))
  probe.style.color = `var(${name})`
  const colour = getComputedStyle(probe).color
  probe.remove()
  return colour
}, name)

async function open(page: Page, address = './') {
  await page.goto(address)
  await expect(tiles(page).first()).toBeAttached()
  await page.evaluate(() => document.fonts.ready)
}

test('the band begins the page: the logo\'s bird, kept from a screen reader, and the doors, a navigation in which "Cards" is the page a visitor is on', async ({ page }) => {
  await open(page)
  await expect(tiles(page)).toHaveCount(firstPage(page))

  // At the window's top, from side to side, in the page's one header; what it holds is no wider than 1480px.
  await expect(page.getByRole('banner')).toHaveCount(1)
  const whole = await box(band(page))
  expect([whole.x, whole.y], 'where the band begins').toEqual([0, 0])
  expect(whole.width, 'the band, from side to side').toBeCloseTo(await page.evaluate(() => document.documentElement.clientWidth), 0)
  expect((await box(page.locator('app-site-band .band-in'))).width, 'what the band holds').toBeLessThanOrEqual(1480)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 'the page scrolls sideways by').toBe(0)

  // The doors: "Cards", then the rules question page's while the site has that page, then Birdle's.
  // Without the page there is no door for it, no element that would say its name, and no gap.
  await expect(nav(page)).toHaveCount(1)
  await expect(doors(page)).toHaveCount(RULES_PAGE ? 3 : 2)
  await expect(doors(page).first()).toHaveText('Cards')
  await expect(doors(page).last()).toHaveText(/^Birdle/)
  await expect(page.locator('app-site-band app-ruling-finder-link, app-site-band [appcount="rules-link"]')).toHaveCount(RULES_PAGE ? 2 : 0)
  // "Cards" says that it is the page a visitor is on, and no other door does.
  await expect(cards(page)).toHaveAttribute('aria-current', 'page')
  await expect(nav(page).locator('[aria-current]')).toHaveCount(1)

  // One row of doors, each as wide as the next and a finger's height, none over another, all inside their pill.
  const pill = await box(nav(page))
  const each = await Promise.all((await doors(page).all()).map(box))
  for (const [at, door] of each.entries()) {
    expect(door.y, `door ${at + 1} stands in the row of the first`).toBeCloseTo(each[0].y, 0)
    expect(door.height, `how tall door ${at + 1} is`).toBeGreaterThanOrEqual(44)
    expect(Math.abs(door.width - each[0].width), `how much wider or narrower door ${at + 1} is than the first`).toBeLessThanOrEqual(1)
    expect(door.x, `door ${at + 1} begins inside the pill`).toBeGreaterThanOrEqual(pill.x)
    expect(door.x + door.width, `door ${at + 1} ends inside the pill`).toBeLessThanOrEqual(pill.x + pill.width + 0.5)
    if (at) expect(apart(each[at - 1], door), `door ${at} and door ${at + 1} are clear of each other`).toBe(true)
  }
  expect(pill.x + pill.width, 'the doors end inside the window').toBeLessThanOrEqual(wide(page))

  // The logo's bird: no picture of its own and nothing a screen reader is told of, a background
  // picture of the logo's own file, beside the doors.
  const bird = page.locator('app-site-band .logobird')
  await expect(bird).toHaveAttribute('aria-hidden', 'true')
  await expect(page.locator('app-site-band img, app-site-band picture, app-site-band svg')).toHaveCount(0)
  await expect(bird.locator('.bird')).toHaveCSS('background-image', new RegExp(`/${LOGO.replace(/[.]/g, '\\.')}"?\\)$`))
  const drawnBird = await box(bird.locator('.bird'))
  expect(drawnBird.width, 'how wide the bird is drawn').toBeGreaterThan(40)
  expect(apart(drawnBird, pill), 'the bird is clear of the doors').toBe(true)
  expect(await page.evaluate(async address => {
    const picture = new Image()
    picture.src = address
    await picture.decode()
    return [picture.naturalWidth, picture.naturalHeight]
  }, LOGO), 'the logo\'s file, as the browser reads it').toEqual([512, 512])
  // What the band shows of that file is the bird on the logo's own ground, which is the band's
  // colour: the corners of what is drawn are that colour, and the bird is not.
  const ground = rgbOf(await token(page, '--ws-band'))
  const picture = PNG.sync.read(await bird.locator('.bird').screenshot())
  const at = (x: number, y: number): number[] => [...picture.data.subarray((y * picture.width + x) * 4, (y * picture.width + x) * 4 + 3)]
  const far = (colour: number[]) => Math.max(...colour.map((value, channel) => Math.abs(value - ground[channel])))
  for (const [x, y] of [[1, 1], [picture.width - 2, 1], [1, picture.height - 2]])
    expect(far(at(x, y)), `how far the corner at ${x}, ${y} of the bird's picture is from the band's colour`).toBeLessThanOrEqual(3)
  let painted = 0
  for (let y = 0; y < picture.height; y++) for (let x = 0; x < picture.width; x++) if (far(at(x, y)) > 40) painted++
  expect(painted / (picture.width * picture.height), 'the share of the picture that is the bird and not the ground').toBeGreaterThan(0.15)

  // The site's name, from 1024px of window: one link with what the site is, before the bird and the doors.
  if (wide(page) >= NAME_FROM) {
    await expect(home(page)).toBeVisible()
    await expect(home(page)).toHaveAccessibleName(HOME_NAME)
    await expect(home(page).locator('.wordmark')).toHaveText('Wingsearch')
    await expect(home(page).locator('.tagline')).toHaveText('Unofficial fan site')
    const name = await box(home(page))
    expect(name.x + name.width, 'the name ends before the bird').toBeLessThanOrEqual(drawnBird.x + 0.5)
  } else await expect(home(page)).toBeHidden()

  // Birdle's door says the puzzle's name and what the puzzle is. The second line is drawn from 420px;
  // a screen reader is told it at every width.
  await expect(birdle(page)).toHaveAccessibleName(/^Birdle\s+Guess today's bird\s+Play$/)
  await expect(birdle(page).locator('.name')).toHaveText('Birdle')
  const line = await birdle(page).locator('.about').boundingBox()
  if (wide(page) >= LINE_FROM) expect(line.width, 'the line "Guess today\'s bird" is drawn').toBeGreaterThan(40)
  else expect(line.width, 'the line "Guess today\'s bird" is not drawn').toBeLessThanOrEqual(1)

  // The door leads to the puzzle, whose page has the same band, with Birdle's door as the page a
  // visitor is on, and Back to the list (e2e/look-birdle.spec.ts holds the band above the puzzle).
  await birdle(page).click()
  await expectPath(page, 'birdle')
  await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
  await expect(page.locator('app-site-band')).toHaveCount(1)
  await expect(band(page)).toBeVisible()
  await expect(birdle(page)).toHaveAttribute('aria-current', 'page')
  await expect(nav(page).locator('[aria-current]')).toHaveCount(1)
  await page.goBack()
  await expect(tiles(page).first()).toBeVisible()
  await expect(band(page)).toBeVisible()
  await expect(cards(page)).toHaveAttribute('aria-current', 'page')
})

for (const width of [NAME_FROM - 1, NAME_FROM]) {
  test(`at ${width}px of window the band ${width < NAME_FROM ? 'does not hold the site\'s name' : 'holds the site\'s name, a link to the list, and the search field stands under the doors'}`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'a window this wide is tried once, in the desktop project')
    await page.setViewportSize({ width, height: 800 })
    await open(page)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 'the page scrolls sideways by').toBe(0)
    const pill = await box(nav(page))
    if (width < NAME_FROM) {
      await expect(home(page)).toBeHidden()
      // Not a stop of the keyboard either: the first stop of the page is the door "Cards".
      await page.keyboard.press('Tab')
      await expect(cards(page)).toBeFocused()
      return
    }
    await expect(home(page)).toBeVisible()
    await expect(home(page)).toHaveAccessibleName(HOME_NAME)
    expect(new URL(await home(page).evaluate((link: HTMLAnchorElement) => link.href)).pathname, 'where the link leads').toBe('/wingsearch/')
    const name = await box(home(page))
    expect(name.x, 'the name begins inside the window').toBeGreaterThanOrEqual(0)
    expect(apart(name, pill), 'the name is clear of the doors').toBe(true)
    // The search field stands under the bird and the doors: the two rows have one column, which
    // begins where the bird's perch begins and ends where the doors' pill ends.
    const field = await box(page.locator('app-search .perch'))
    const column = await box(page.locator('app-site-band .mid'))
    expect(field.x, 'where the search field begins').toBeCloseTo(column.x, 0)
    expect(field.x + field.width, 'where the search field ends').toBeCloseTo(pill.x + pill.width, 0)
    expect(field.y, 'the search field is under the doors').toBeGreaterThanOrEqual(pill.y + pill.height)
    await page.keyboard.press('Tab')
    await expect(home(page)).toBeFocused()
  })
}

for (const width of [LINE_FROM - 1, LINE_FROM]) {
  test(`at ${width}px of window Birdle's door ${width < LINE_FROM ? 'is the puzzle\'s name alone' : 'says what the puzzle is after its name'}, and a screen reader is told the whole line`, async ({ page, isMobile }) => {
    test.skip(!isMobile, 'a window this narrow is tried once, in the phone project')
    await page.setViewportSize({ width, height: 844 })
    await open(page)
    await expect(birdle(page)).toHaveAccessibleName(/^Birdle\s+Guess today's bird\s+Play$/)
    const door = await box(birdle(page))
    const line = await birdle(page).locator('.about').boundingBox()
    if (width < LINE_FROM) expect(line.width, 'the line is not drawn').toBeLessThanOrEqual(1)
    else {
      // Two doors are 161px wide each at this width and the line has 93px of its 121px. With the door
      // of the rules question page there are three, 107px wide each, and the line has 39px, cut by an ellipsis.
      expect(line.width, 'the line is drawn').toBeGreaterThan(RULES_PAGE ? 30 : 80)
      expect(line.x + line.width, 'the line ends inside its door').toBeLessThanOrEqual(door.x + door.width + 0.5)
    }
    const name = await box(birdle(page).locator('.name'))
    expect(name.x, 'the name begins inside its door').toBeGreaterThanOrEqual(door.x)
    expect(name.x + name.width, 'the name ends inside its door').toBeLessThanOrEqual(door.x + door.width + 0.5)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 'the page scrolls sideways by').toBe(0)
  })
}

// Birdle's page stands under the band, as the list's does, and no page has the site's large name
// any more. The page that Birdle's address is served with holds a summary until the app starts,
// and no band: in the band's place it has a block of the band's colour, as tall as the band is at
// that width, and its summary begins under the block where the puzzle's head begins under the
// band (tools/card-pages/card-pages.mjs writes the block, with its rules in the page's own head).
// Without the block the summary stood at the window's top, and the page jumped down by the band
// when the app started. While the page had no band the large name stood above the summary for the
// same reason: without it there the summary stood 212px higher than the page that took its place.
test('the page that Birdle\'s address is served with stands at one place from its first frame to the puzzle, under a block as tall as the band, with no large name above it', async ({ page }) => {
  await page.addInitScript(() => {
    const frames: { band: number, top: number, names: number, holds: string }[] = []
    ;(window as unknown as { framesSeen: typeof frames }).framesSeen = frames
    const look = () => {
      const root = document.querySelector('app-root')
      const summary = root?.querySelector('.card-summary')
      const puzzle = root?.querySelector('app-daily-page .head')
      // Where the band ends, or the block that stands in its place, and where the page under it begins.
      const above = root?.querySelector(summary ? '.band-room' : 'app-site-band header.band')
      if (above) frames.push({
        band: Math.round(above.getBoundingClientRect().bottom * 10) / 10,
        top: summary || puzzle ? Math.round((summary ?? puzzle).getBoundingClientRect().top * 10) / 10 : null,
        names: document.querySelectorAll('.wingsearch-title').length,
        holds: summary ? 'the summary' : puzzle ? 'the puzzle' : 'the wait',
      })
      requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
  })
  await page.goto('birdle')
  await expect(page.locator('app-daily-page')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  await drawn(page)
  const frames = await page.evaluate(() => (window as unknown as { framesSeen: { band: number, top: number, names: number, holds: string }[] }).framesSeen)
  const kinds = [...new Set(frames.map(frame => frame.holds))]
  expect(kinds, 'what the page held in the frames that were seen').toContain('the summary')
  expect(kinds).toContain('the puzzle')
  // The block of the served page ends where the band ends, in every frame, to half a pixel.
  const ends = frames.map(frame => frame.band)
  expect(Math.max(...ends) - Math.min(...ends), `where the band, or the block in its place, ended in each of ${frames.length} frames (${[...new Set(ends)].join(', ')}px)`)
    .toBeLessThanOrEqual(0.5)
  expect(Math.min(...ends), 'the band is as tall as a finger\'s target and its margins').toBeGreaterThanOrEqual(60)
  // The summary begins where the puzzle's head begins. (While the puzzle's code is on its way the page under the band is empty.)
  const tops = frames.filter(frame => frame.top !== null).map(frame => frame.top)
  expect(Math.max(...tops) - Math.min(...tops), `where the page under the band began in each of ${tops.length} frames (${[...new Set(tops)].join(', ')}px)`)
    .toBeLessThanOrEqual(0.5)
  // The large name is in no frame, at any width: the site's name is the band's.
  expect([...new Set(frames.map(frame => frame.names))], 'how many large names a frame held').toEqual([0])
  await expect(band(page)).toHaveCount(1)
  await expect(birdle(page)).toHaveAttribute('aria-current', 'page')
})

// A card's address is served with a page that holds the card's summary until the app starts. The
// large name, the room over it and the painted flycatcher are not drawn on it, from its first
// frame: no page has them. The stylesheet arrives after a page is first drawn, so until then the
// page has the rules that the build writes into its head, and no rule there may give the page a
// room or a painting that the stylesheet then takes away. While the puzzle's page still had the
// three, a rule that took them off every other page was left out of the pages' heads: the summary
// stood under the room, across the painting, until the stylesheet came, and jumped up when it
// did. The stylesheet and the app's scripts are held back here, as a slow connection holds them.
test('the page that a card\'s address is served with has no room and no painting above its summary before the stylesheet is there, and stays where it is when it comes', async ({ page }) => {
  const stylesheet = await holdBack(page, /\/styles[^/]*\.css$/)
  const scripts = await holdBack(page, /\.js$/)
  stylesheet.hold()
  scripts.hold()
  /** The page as it is drawn now: whether the stylesheet is there, the room and the painting above the summary, and where the summary begins. */
  const look = () => page.evaluate(() => {
    const frame = document.querySelector('.flycatcher')
    return {
      stylesheet: Array.from(document.styleSheets).some(sheet => /\/styles[^/]*\.css$/.test(sheet.href ?? '') && sheet.media.mediaText !== 'print'),
      room: getComputedStyle(frame).paddingTop,
      painting: getComputedStyle(frame).backgroundImage,
      // The large name: no page holds its element.
      name: document.querySelectorAll('.wingsearch-title').length,
      summary: Math.round(document.querySelector('app-root .card-summary').getBoundingClientRect().top),
    }
  })
  const without = { room: '0px', painting: 'none', name: 0 }

  await page.goto('card/182', { waitUntil: 'commit' })
  await expect(page.locator('app-root .card-summary h1')).toHaveText('Osprey')
  await drawn(page)
  const before = await look()
  expect(before.stylesheet, 'whether the stylesheet is there while it is held back').toBe(false)
  expect({ room: before.room, painting: before.painting, name: before.name }, 'above the summary, before the stylesheet is there').toEqual(without)

  stylesheet.letGo()
  await expect.poll(async () => (await look()).stylesheet, 'whether the stylesheet is there once it is let go').toBe(true)
  await drawn(page)
  const after = await look()
  expect({ room: after.room, painting: after.painting, name: after.name }, 'above the summary, with the stylesheet').toEqual(without)
  // The stylesheet sets the summary's own margins, which move it by a few pixels and no more.
  expect(Math.abs(after.summary - before.summary), `how far the summary moved when the stylesheet came (from ${before.summary}px to ${after.summary}px)`)
    .toBeLessThanOrEqual(4)

  // The app starts and draws the card's page over the list, as at any card's address.
  scripts.letGo()
  await expect(page.locator('app-root .card-summary')).toHaveCount(0)
  await expect(band(page)).toBeVisible()
})

test('the link with the site\'s name and the door "Cards" keep a visitor\'s search and filters, add nothing to the history and bring the page to its top', async ({ page }) => {
  const view = '?habitat=wetland&nest=platform'
  await open(page, `./${view}`)
  await expect(tiles(page)).toHaveCount(firstPage(page))
  const address = () => page.url().replace(/^.*\/wingsearch\//, '')
  const names = () => tiles(page).locator('.title').allTextContents()
  const heading = page.getByRole('heading', { level: 1 })
  const before = { names: await names(), found: await heading.textContent(), entries: await page.evaluate(() => history.length) }
  expect(address()).toBe(view)

  // Each by its role and name: from 1024px of window the head is thin down the list, and the link a
  // visitor comes to there is the search row's, the band's own twin, as "Cards" is from 1240px.
  const ways: [string, Locator][] = [['the door "Cards"', cards(page)]]
  if (wide(page) >= NAME_FROM) ways.push(['the link with the site\'s name', page.getByRole('link', { name: HOME_NAME, exact: true })])
  for (const [what, link] of ways) {
    // Down the list, with the keyboard put on the link without bringing it into view, as Shift+Tab from the search field does.
    await page.evaluate(() => scrollTo(0, 400))
    await expect.poll(() => page.evaluate(() => scrollY), `the page is scrolled before ${what} is pressed`).toBeGreaterThan(300)
    // The head goes thin a frame or two after the scroll, and a link of the form that is leaving
    // takes no key from then on: the link is looked for once the form stands.
    if (wide(page) >= NAME_FROM) await expect(band(page), `the head's form down the list, before ${what} is pressed`).toHaveAttribute('data-head', 'thin')
    await link.evaluate((element: HTMLElement) => element.focus({ preventScroll: true }))
    await page.keyboard.press('Enter')
    await expect.poll(() => page.evaluate(() => scrollY), `where the page stands after ${what}`).toBe(0)
    await drawn(page)
    expect(address(), `the address after ${what}`).toBe(view)
    // The same list: as many cards found, and the same cards first. (The scroll may have brought the list's next cards.)
    await expect(heading, `how many cards the list holds after ${what}`).toHaveText(before.found)
    expect((await names()).slice(0, before.names.length), `the list's first cards after ${what}`).toEqual(before.names)
    expect(await page.evaluate(() => history.length), `the entries of the history after ${what}`).toBe(before.entries)
    await expect(cards(page), `"Cards" is the page a visitor is on after ${what}`).toHaveAttribute('aria-current', 'page')
  }
  // A search text is kept the same way.
  await open(page, './?find=heron')
  await expect(searchBox(page)).toHaveValue('heron')
  const found = await names()
  await cards(page).click()
  await drawn(page)
  expect(address()).toBe('?find=heron')
  await expect(searchBox(page)).toHaveValue('heron')
  expect(await names()).toEqual(found)
})

test('the count is told nothing while the band is drawn, the name of the band\'s link and of each door at a press, and each once', async ({ browser, baseURL }) => {
  const told = await counted(browser, baseURL)
  const { page } = told
  const soon = { timeout: 15_000, intervals: [200] }
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  // What a page load says by itself has left, and no control's name is among it.
  await expect.poll(told.views, soon).toEqual(['view-list'])
  await expect.poll(told.languages, soon).toEqual(['language-shown-en'])
  expect(told.controls(), 'the names of controls while the band is drawn').toEqual([])

  const said: string[] = []
  if (wide(page) >= NAME_FROM) {
    await home(page).click()
    said.push('home-link')
    await expect.poll(told.controls, soon).toEqual(said)
  }
  await cards(page).click()
  said.push('cards-link')
  await expect.poll(told.controls, soon).toEqual(said)
  // A second press says nothing again.
  await cards(page).click()
  if (wide(page) >= NAME_FROM) await home(page).click()
  // Birdle's door says the name the link always said.
  await birdle(page).click()
  await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
  said.push('birdle-link')
  await expect.poll(told.controls, soon).toEqual(said)
  await page.waitForTimeout(1500)
  expect(told.controls(), 'each name once').toEqual(said)
  expect(told.members(), 'no name says which one: a door has no family').toEqual([])
  await leave(told)
})

test('Tab goes through the band in the order of the screen and on to the search field, and each stop shows the ring of the new look', async ({ page }) => {
  await open(page)
  const ring = rgbOf(await token(page, '--ws-focus'))
  const stops = [...(wide(page) >= NAME_FROM ? [HOME_NAME] : []), 'Cards', ...(RULES_PAGE ? ['rules'] : []), 'Birdle', 'Search birds and bonus cards']
  for (const stop of stops) {
    await page.keyboard.press('Tab')
    const on = await page.evaluate(() => {
      const element = document.activeElement as HTMLElement
      const style = getComputedStyle(element)
      // What a screen reader is told of it: its words without what is kept from a screen reader
      // (the icon of the rules question page's door is such a thing, and its text is the icon's name).
      const told = element.cloneNode(true) as HTMLElement
      told.querySelectorAll('[aria-hidden="true"]').forEach(kept => kept.remove())
      return {
        name: element.getAttribute('aria-label') || told.textContent.trim().replace(/\s+/g, ' '),
        inBand: !!element.closest('app-site-band'), shown: element.matches(':focus-visible'),
        ring: [style.outlineStyle, style.outlineWidth, style.outlineOffset], colour: style.outlineColor,
        // The bar a field stands in, which shows the keyboard for the field: its edge, and the outline inside it.
        bar: Array.from(element.closest('.perch') ? [getComputedStyle(element.closest('.perch'))] : [], pill =>
          ({ edge: pill.borderTopColor, ring: [pill.outlineStyle, pill.outlineWidth, pill.outlineOffset], colour: pill.outlineColor }))[0],
      }
    })
    if (stop === 'rules') expect(on.name, 'the door of the rules question page').toMatch(/^Rules question\?/)
    else if (stop === 'Birdle') expect(on.name, 'Birdle\'s door').toMatch(/^Birdle/)
    else expect(on.name).toBe(stop)
    expect(on.shown, `the keyboard shows on "${stop}"`).toBe(true)
    // The field draws no ring of its own: its pill shows the keyboard, by an edge in the ring's
    // colour and 2px more of it inside that edge (search-field-outline.spec.ts).
    const field = stop === 'Search birds and bonus cards'
    expect(on.inBand, `"${stop}" is ${field ? 'the first stop after' : 'a stop of'} the band`).toBe(!field)
    const shown = field ? on.bar : on
    expect(on.ring[0], `the ring on "${stop}" itself`).toBe(field ? 'none' : 'solid')
    expect(shown.ring, `the ring ${field ? 'inside the edge of the pill of' : 'on'} "${stop}"`).toEqual(['solid', field ? '2px' : '3px', field ? '-5px' : '2px'])
    expect(rgbOf(shown.colour), `the ring's colour on "${stop}"`).toEqual(ring)
    if (field) expect(rgbOf(on.bar.edge), 'the edge of the field\'s pill, with the caret in the field').toEqual(ring)
  }
})

test('every text of the band stands out from the band, and so do the doors\' edge and the ring', async ({ page }) => {
  await open(page)
  const texts = await paintedTexts(page, { root: 'app-site-band' })
  // The site's name and what the site is where the band holds them, "Cards", and Birdle's name with its line where that is drawn.
  expect(texts.length, 'the texts of the band').toBeGreaterThanOrEqual(wide(page) >= NAME_FROM ? 5 : 2)
  expect(texts.filter(text => text.ratio === null).map(text => text.text), 'texts of the band that stand on a picture').toEqual([])
  expect(texts.filter(text => text.ratio < text.line).map(text => `"${text.text}": ${text.ratio.toFixed(2)} to 1 on ${text.ground}, where ${text.line} is asked`)).toEqual([])
  const ground = rgbOf(await token(page, '--ws-band'))
  const edge = rgbOf(await nav(page).evaluate(pill => getComputedStyle(pill).borderTopColor))
  expect(contrast(edge, ground), 'the edge of the doors\' pill on the band').toBeGreaterThanOrEqual(3)
  expect(contrast(rgbOf(await token(page, '--ws-focus')), ground), 'the ring on the band').toBeGreaterThanOrEqual(3)
  // The door of the page a visitor is on is filled: its ring stands on the band around it, and its words on its own ground.
  const current = await cards(page).evaluate(door => [getComputedStyle(door).color, getComputedStyle(door).backgroundColor])
  expect(contrast(rgbOf(current[0]), rgbOf(current[1])), '"Cards" on its own ground').toBeGreaterThanOrEqual(4.5)
  expect(contrast(rgbOf(current[1]), ground), 'the filled door on the band').toBeGreaterThanOrEqual(3)
})

// Words of another length and another script. The new words of the band are English in every
// language until they are translated; Birdle's line is German in German and Japanese in Japanese.
for (const [code, width, height] of [['de', 360, 640], ['de', 390, 844], ['ja', 360, 640], ['ja', 390, 844], ['de', 1280, 800], ['ja', 1280, 800]] as const) {
  test(`in ${code === 'de' ? 'German' : 'Japanese'} at ${width}x${height} every door holds its words and none lies over its neighbour`, async ({ page, context, baseURL, isMobile }) => {
    test.skip(isMobile !== (width < 600), 'each size in the project that has its kind of screen')
    await context.addCookies([{ name: 'language', value: code, url: baseURL }])
    await page.setViewportSize({ width, height })
    await open(page)
    await expect(page.locator('html')).toHaveAttribute('lang', code)
    await drawn(page)
    await page.evaluate(() => document.fonts.ready)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 'the page scrolls sideways by').toBe(0)
    const pill = await box(nav(page))
    expect(pill.x + pill.width, 'the doors end inside the window').toBeLessThanOrEqual(width)
    const each = await Promise.all((await doors(page).all()).map(box))
    for (const [at, door] of each.entries()) {
      expect(door.y, `door ${at + 1} stands in the row of the first`).toBeCloseTo(each[0].y, 0)
      if (at) expect(apart(each[at - 1], door), `door ${at} and door ${at + 1} are clear of each other`).toBe(true)
    }
    // A door's words are inside the door: the name whole, and the line after it cut where the door ends.
    const inside = await doors(page).evaluateAll(all => all.flatMap(door => {
      const room = door.getBoundingClientRect()
      return Array.from(door.querySelectorAll('.name, .about, .words'), part => part.getBoundingClientRect())
        .concat(door.children.length ? [] : [door.getBoundingClientRect()])
        .filter(words => words.width > 1 && (words.left < room.left - 0.5 || words.right > room.right + 0.5))
        .map(words => `${door.textContent.trim().slice(0, 30)}: from ${Math.round(words.left)} to ${Math.round(words.right)}, its door from ${Math.round(room.left)} to ${Math.round(room.right)}`)
    }))
    expect(inside, 'words that reach out of their door').toEqual([])
    expect(await doors(page).evaluateAll(all => all.filter(door => door.scrollWidth > door.clientWidth + 1).map(door => door.textContent.trim().slice(0, 30))),
      'doors whose words are wider than the door').toEqual([])
    await expect(birdle(page).locator('.name')).toHaveText('Birdle')
    if (width >= NAME_FROM) expect(apart(await box(home(page)), pill), 'the name is clear of the doors').toBe(true)
  })
}
