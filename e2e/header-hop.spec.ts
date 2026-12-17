import { readFileSync } from 'node:fs'
import { BrowserContext, Locator, Page } from '@playwright/test'
import { DOORS_FROM, THIN_FROM } from '../src/app/band/head-widths'
import { RULES_PAGE } from '../src/app/store/rules-page'
import { CONTROL_NAMES, counted, leave } from './count-stand-in'
import { test, expect, expectPath, searchBox, tiles, filtersButton, headAtRest } from './fixtures'

// The head of the list's page in a window from 1024px wide (src/app/band/head-form.ts). At the
// page's top it is tall: the band with the site's name, the logo's bird and the doors, and the
// search row under it. Scrolled, it is thin: the search row alone, which then holds the name and,
// from 1240px, the bird and the doors in a small form. The bird hops from its perch in the band to
// its place in the row, and home again.
//
// What is held: what each form holds and shows; that nothing under the head lies elsewhere for a
// form; the two lines the form goes by; what moves at a change, and that nothing moves for a
// visitor who asked for less motion; a change that is turned back while the bird is on its way;
// the keyboard, and where it is after a change; what a press does and what the count is told;
// what a screen reader's tree holds; a window narrower than 1024px and Birdle's page, where nothing
// of it is; two other languages; the widths between 1024 and 1240px; the row's button "Filters";
// a window that changes its width; a page that is brought far down the list in one step; the wait
// that another file's picture of the head takes; what holds the search field's bar, thin and
// tall again: nothing of the page's styles, its own box, and a layer over the caret that is its
// alone; and, on a wide touch screen, the band that stands above the puzzle beside a list whose
// head is thin while a finger drags the list away.
//
// The thin head has the bird and the doors only while the doors are two, which they are while the
// site has no rules question page (src/app/store/rules-page.ts). With that page they are three:
// the thin head then holds the name alone, and the bird and the doors stay the band's, as in a
// window narrower than 1240px. The tests of the bird and the doors in the row run without the
// page, and the last test here holds the head with it.
//
// No wait here is a wait for a time. A change of form is waited for by what a visitor then meets
// (the link with the site's name in the search row, or in the band) and by the page's own list of
// animations coming to be empty; where the hop itself is looked at, the page's clock for
// animations is stopped or slowed by the browser's own switch, and each animation is set to a moment.

const HOME_NAME = 'Wingsearch, unofficial fan site: all cards'
/** The picture the bird is cut from, as the band's component names it. */
const LOGO = /BAND_LOGO = '([^']+)'/.exec(readFileSync('src/app/band/band.component.ts', 'utf8'))[1]
/** The page is scrolled past the lower of the head's two lines here, between the two here, and is above the upper one here. */
const PAST = 17
const BETWEEN = [12, 9, 15, 10, 16]
const ABOVE = 8
/** A place far down the list, to which the page is brought in one step. */
const FAR = 3000

/** How many doors the band has: "Cards", Birdle's, and the rules question page's while the site has that page. */
const DOORS = RULES_PAGE ? 3 : 2
const NAME_ALONE = 'the site has the rules question page: the thin head holds the name alone, which the last test of this file holds'

type Box = { x: number, y: number, width: number, height: number }

const band = (page: Page) => page.locator('app-site-band')
const row = (page: Page) => page.locator('app-search .fieldrow')
/** The link with the site's name, the navigation and the logo's bird, in the band or in the search row. */
const nameIn = (where: Locator) => where.getByRole('link', { name: HOME_NAME, exact: true })
const doorsIn = (where: Locator) => where.getByRole('navigation', { name: 'Parts of the site' })
const birdIn = (where: Locator) => where.locator('[aria-hidden="true"] .bird')
const pill = (page: Page) => page.locator('app-search .perch')

const frames = (page: Page, count = 2) => page.evaluate(count => new Promise<void>(done => {
  const step = (left: number) => left ? requestAnimationFrame(() => step(left - 1)) : done()
  step(count)
}), count)

const box = async (target: Locator): Promise<Box> => {
  const found = await target.boundingBox()
  expect(found, 'it is drawn').not.toBeNull()
  return found
}
const rounded = (found: Box) => Object.fromEntries(Object.entries(found).map(([side, value]) => [side, Math.round(value * 10) / 10])) as Box
/** Whether two boxes are clear of each other: they share half a pixel at the most, one way or the other. */
const apart = (a: Box, b: Box) =>
  Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) <= 0.5 || Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) <= 0.5
const inside = (inner: Box, outer: Box) =>
  inner.x >= outer.x - 0.5 && inner.y >= outer.y - 0.5 && inner.x + inner.width <= outer.x + outer.width + 0.5 && inner.y + inner.height <= outer.y + outer.height + 0.5

/** A length of the look's tokens, in px. */
const token = (page: Page, name: string) => page.evaluate(name => {
  const probe = document.body.appendChild(document.createElement('span'))
  probe.style.width = `var(${name})`
  const length = parseFloat(getComputedStyle(probe).width)
  probe.remove()
  return length
}, name)

async function open(page: Page, address = './') {
  await page.goto(address)
  await expect(tiles(page).first()).toBeAttached()
  await page.evaluate(() => document.fonts.ready)
}

/** The page is brought to a depth at once, as a script or a key does, and stands there. The list may have to take cards first. */
const scrollTo = (page: Page, depth: number) => expect.poll(() => page.evaluate(depth => {
  window.scrollTo({ top: depth, behavior: 'instant' })
  return Math.round(window.scrollY)
}, depth), `the page is brought to ${depth}px`).toBe(depth)

/** What the page's own list of animations holds of the head: for each, whose it is and what it moves. */
const moving = (page: Page) => page.evaluate(() => document.getAnimations().flatMap(animation => {
  const effect = animation.effect as KeyframeEffect
  const target = effect?.target
  if (!target?.closest('app-site-band, app-search .fieldrow')) return []
  const moved = animation instanceof CSSTransition ? [animation.transitionProperty]
    : [...new Set(effect.getKeyframes().flatMap(frame => Object.keys(frame)))].filter(key => !['offset', 'easing', 'composite', 'computedOffset'].includes(key))
  return [{ of: String((target as HTMLElement).className), moves: moved, state: animation.playState }]
}))

/** The head has come to rest: nothing of it moves any more. For a page of any width, with a thin form or without. */
async function rests(page: Page) {
  // What tells the head of a scroll is told in the frame after it.
  await frames(page, 3)
  await expect.poll(async () => (await moving(page)).length, 'animations of the head that still run').toBe(0)
  await frames(page, 2)
}

/** The thin form stands: the search row holds the link with the site's name, and nothing of the head moves. */
async function standsThin(page: Page) {
  await expect(nameIn(row(page)), 'the link with the site\'s name in the search row').toBeVisible()
  await expect.poll(async () => (await moving(page)).length, 'animations of the head that still run').toBe(0)
}

/** The tall form stands: the band shows its name and its bird, the search row holds neither, and nothing of the head moves. */
async function standsTall(page: Page) {
  await expect(band(page).locator('.wordmark'), 'the band\'s name').toBeVisible()
  await expect(birdIn(band(page)), 'the band\'s bird').toBeVisible()
  await expect(row(page).getByRole('link'), 'links in the search row').toHaveCount(0)
  await expect(birdIn(row(page)), 'a bird in the search row').toBeHidden()
  await expect.poll(async () => (await moving(page)).length, 'animations of the head that still run').toBe(0)
}

/**
 * Writes down, in the page, every animation of the head that starts from now on, and every form
 * the band says the head has (with how many animations the page lists at that moment).
 */
const watchTheHead = (page: Page) => page.evaluate(() => {
  const seen = { started: [] as string[], forms: [] as string[] }
  ;(window as unknown as { headSeen: typeof seen }).headSeen = seen
  for (const kind of ['transitionrun', 'animationstart'] as const) document.addEventListener(kind, event => {
    const target = event.target as HTMLElement
    if (target.closest?.('app-site-band, app-search .fieldrow'))
      seen.started.push(`${kind} ${(event as TransitionEvent).propertyName || (event as AnimationEvent).animationName} of ${target.className}`)
  }, true)
  const head = document.querySelector('app-site-band header.band')
  // A change is told with what the form was before it: what it became is what the next change was told as, or what it is now.
  new MutationObserver(changes => {
    const became = [...changes.slice(1).map(change => change.oldValue), head.getAttribute('data-head')]
    for (const [at, change] of changes.entries()) if (change.oldValue !== became[at]) seen.forms.push(`${became[at]}, ${document.getAnimations().length} animations`)
  }).observe(head, { attributes: true, attributeFilter: ['data-head'], attributeOldValue: true })
})
const headSeen = (page: Page) => page.evaluate(() => (window as unknown as { headSeen: { started: string[], forms: string[] } }).headSeen)

/** The browser's own switch for the pace of a page's animations: 0 holds them where they are. */
async function paceOf(page: Page) {
  const session = await page.context().newCDPSession(page)
  await session.send('Animation.enable')
  return (playbackRate: number) => session.send('Animation.setPlaybackRate', { playbackRate })
}

// ---- 1. The thin form ----

test('scrolled several screens, the search row is the whole head: the site\'s name, the search field, the bird and the doors "Cards" and "Birdle", none over another and none cut', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the head has a thin form from 1024px of window: the desktop project')
  test.skip(RULES_PAGE, NAME_ALONE)
  await open(page)
  for (const depth of [800, 1600, 2400]) await scrollTo(page, depth)
  await standsThin(page)

  // The row: at the window's top, from side to side, as tall as the look's measure for it.
  const whole = await box(row(page))
  expect(rounded(whole), 'the search row').toEqual({ x: 0, y: 0, width: await page.evaluate(() => document.documentElement.clientWidth), height: await token(page, '--ws-field-h') })
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 'the page scrolls sideways by').toBe(0)

  // The link with the site's name, with its letters drawn, and without the line the band has under it.
  const name = nameIn(row(page))
  await expect(name).toHaveText('Wingsearch')
  expect(new URL(await name.evaluate((link: HTMLAnchorElement) => link.href)).pathname, 'where the name leads').toBe('/wingsearch/')
  await expect(page.getByText('Unofficial fan site', { exact: true }), 'the line under the band\'s name').toBeHidden()
  // The doors: a navigation with "Cards", which is the page a visitor is on, and Birdle's, which is the puzzle's name alone.
  const doors = doorsIn(row(page))
  await expect(doors).toBeVisible()
  await expect(doors.getByRole('link')).toHaveText(['Cards', /^Birdle/])
  await expect(doors.getByRole('link', { name: 'Cards', exact: true })).toHaveAttribute('aria-current', 'page')
  await expect(doors.locator('[aria-current]')).toHaveCount(1)
  const birdle = doors.getByRole('link', { name: /^Birdle/ })
  await expect(birdle).toHaveAccessibleName(/^Birdle\s+Guess today's bird\s+Play$/)
  expect((await birdle.locator('.about').boundingBox()).width, 'how wide the line after the puzzle\'s name is drawn').toBeLessThanOrEqual(1)
  expect(new URL(await birdle.evaluate((link: HTMLAnchorElement) => link.href)).pathname, 'where Birdle\'s door leads').toBe('/wingsearch/birdle')
  // The bird: the logo's own picture, kept from a screen reader, which takes no press.
  const bird = birdIn(row(page))
  await expect(bird).toBeVisible()
  await expect(bird).toHaveCSS('background-image', new RegExp(`/${LOGO.replace(/[.]/g, '\\.')}"?\\)$`))
  await expect(bird).toHaveCSS('pointer-events', 'none')

  // Each inside the row, whole, and clear of the others.
  const parts: [string, Box][] = [['the name', await box(name.locator('.wordmark'))], ['the search field', await box(pill(page))], ['the bird', await box(bird)], ['the doors', await box(doors)]]
  for (const [what, part] of parts) expect(inside(part, whole), `${what} is inside the search row (${JSON.stringify(rounded(part))})`).toBe(true)
  for (const [at, [what, part]] of parts.entries())
    for (const [other, next] of parts.slice(at + 1)) expect(apart(part, next), `${what} and ${other} are clear of each other`).toBe(true)
  const each = await Promise.all((await doors.getByRole('link').all()).map(box))
  for (const [at, door] of each.entries()) {
    expect(door.height, `how tall door ${at + 1} is`).toBeGreaterThanOrEqual(44)
    expect(inside(door, await box(doors)), `door ${at + 1} is inside the doors' pill`).toBe(true)
    if (at) expect(apart(each[at - 1], door), `door ${at} and door ${at + 1} are clear of each other`).toBe(true)
  }
  expect(await doors.getByRole('link').evaluateAll(all => all.filter(door => door.scrollWidth > door.clientWidth + 1).map(door => door.textContent.trim())), 'doors whose words are cut').toEqual([])
  // The letters of the name are whole: no wider and no taller than their box.
  expect(await name.locator('.wordmark').evaluate(letters => [letters.scrollWidth <= letters.clientWidth + 1, letters.getBoundingClientRect().height >= 30]), 'the name\'s letters are whole').toEqual([true, true])
  // The band's own three are not shown while the row has theirs.
  await expect(nameIn(band(page)), 'the band\'s link with the site\'s name').toBeHidden()
  await expect(birdIn(band(page)), 'the band\'s bird').toBeHidden()
  await expect(band(page).locator('nav'), 'the band\'s doors').toBeHidden()
})

// ---- 2. Back at the top ----

test('back at the page\'s top the tall form stands as before any scroll: the band with the name and its line, the bird on its perch, the doors, the field and the hint', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the head has two forms from 1024px of window: the desktop project')
  await open(page)
  const parts = {
    band: band(page).locator('header.band'), name: band(page).locator('a.home'), letters: band(page).locator('.wordmark'), line: band(page).locator('.tagline'),
    bird: birdIn(band(page)), doors: band(page).locator('nav.doors'), cards: band(page).locator('nav.doors > a.door'), birdle: band(page).locator('app-daily-link a'),
    birdlesLine: band(page).locator('app-daily-link .about'), row: row(page), pill: pill(page), field: searchBox(page), hint: page.locator('app-search .hint'),
  }
  const boxes = async () => Object.fromEntries(await Promise.all(Object.entries(parts).map(async ([what, part]) => [what, rounded(await box(part))])))
  const before = await boxes()
  expect(before.birdlesLine.width, 'the line of Birdle\'s door is drawn').toBeGreaterThan(40)

  for (const depth of [800, 1600]) await scrollTo(page, depth)
  await rests(page)
  await scrollTo(page, 0)
  await standsTall(page)

  expect(await boxes(), 'the boxes of the tall form, back at the top').toEqual(before)
  for (const [what, part] of Object.entries(parts)) await expect(part, `${what} is shown`).toBeVisible()
  await expect(nameIn(band(page))).toHaveAccessibleName(HOME_NAME)
  await expect(parts.line).toHaveText('Unofficial fan site')
  await expect(doorsIn(band(page)).getByRole('link')).toHaveCount(DOORS)
  await expect(doorsIn(band(page)).getByRole('link').first()).toHaveText('Cards')
  await expect(doorsIn(band(page)).getByRole('link').last()).toHaveText(/^Birdle\s*Guess today's bird/)
  // Nothing of the small form is shown, said or given a key.
  await expect(row(page).getByRole('link')).toHaveCount(0)
  await expect(row(page).getByRole('navigation')).toHaveCount(0)
  await page.keyboard.press('Tab')
  await expect(nameIn(band(page))).toBeFocused()
})

// ---- 3. Nothing under the head moves ----

test('nothing under the head lies elsewhere for a form: the row, the field, the hint, the filters and the first card keep their places, the page is as long, and a scroll to a place arrives there', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the head has two forms from 1024px of window: the desktop project')
  await open(page)
  const rowTall = await token(page, '--ws-field-h')
  const gap = await token(page, '--ws-s3')
  /** Where the things under the head lie in the page, and where the field lies in the row. */
  const places = () => page.evaluate(() => {
    const top = (selector: string) => Math.round((document.querySelector(selector).getBoundingClientRect().top + scrollY) * 10) / 10
    const place = (selector: string) => {
      const found = document.querySelector(selector).getBoundingClientRect()
      return [found.left, found.width, found.height].map(value => Math.round(value * 10) / 10)
    }
    const within = document.querySelector('app-search .fieldrow').getBoundingClientRect()
    const field = document.querySelector('app-search .perch').getBoundingClientRect()
    return {
      row: place('app-search .fieldrow'), fieldInRow: [field.left - within.left, field.top - within.top, field.width, field.height].map(value => Math.round(value * 10) / 10),
      hint: [top('app-search .hint'), ...place('app-search .hint')], count: [top('app-search .found'), ...place('app-search .found')],
      firstCard: [top('.card-grid .card-tile'), ...place('.card-grid .card-tile')], filters: place('app-search aside.filters'),
    }
  })
  const rowTop = () => page.evaluate(() => Math.round(document.querySelector('app-search .fieldrow').getBoundingClientRect().top * 10) / 10)
  const long = () => page.evaluate(() => document.documentElement.scrollHeight)
  const atTheTop = await places()
  expect(atTheTop.row[2], 'how tall the search row is at the page\'s top').toBe(rowTall)
  const underTheBand = await rowTop()

  // A little way down, past the line: the row is still where the page has it, under the band.
  await scrollTo(page, PAST + 13)
  await rests(page)
  expect(await places(), 'the places, a little way down').toEqual(atTheTop)
  expect(await rowTop(), 'the row, a little way down').toBeCloseTo(underTheBand - (PAST + 13), 1)

  // Far down: the row is at the window's top and the filters are held under it, as wide and as tall as they were.
  await scrollTo(page, 800)
  await scrollTo(page, 1600)
  await rests(page)
  // The list has taken the cards this scroll brought: the page's length is read once their tiles are there.
  await expect.poll(() => tiles(page).count()).toBeGreaterThan(20)
  await frames(page)
  const farDown = await places()
  expect(farDown, 'the places, far down').toEqual(atTheTop)
  expect(await rowTop(), 'the row, far down').toBe(0)
  expect(await page.evaluate(() => Math.round(document.querySelector('app-search aside.filters').getBoundingClientRect().top * 10) / 10), 'where the filters are held').toBe(rowTall + gap)
  const cards = await tiles(page).count()
  const longDown = await long()

  // A scroll to a place arrives there, and stays there while the head comes to rest.
  for (const depth of [777, PAST, BETWEEN[0], 400]) {
    await scrollTo(page, depth)
    await rests(page)
    expect(await page.evaluate(() => Math.round(scrollY)), `where the page stands after a scroll to ${depth}px`).toBe(depth)
  }

  // Back at the top: as long as it was far down with the same cards, and everything where it was.
  await scrollTo(page, 0)
  await rests(page)
  expect(await tiles(page).count(), 'the cards the list holds').toBe(cards)
  expect(await long(), 'how long the page is, at the top, against far down').toBe(longDown)
  expect(await places(), 'the places, back at the top').toEqual(atTheTop)
  expect(await rowTop(), 'the row, back at the top').toBe(underTheBand)
})

// ---- 4. The two lines ----

test('the head goes thin past the lower of its two lines, stays thin and starts nothing between the two, and is tall again above the upper one: one change each way', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the head has two forms from 1024px of window: the desktop project')
  await open(page)
  await watchTheHead(page)
  await scrollTo(page, PAST)
  await standsThin(page)
  const once = await headSeen(page)
  expect(once.forms.map(form => form.split(',')[0]), 'the forms the head went through on its way to thin').toEqual(['thinning', 'thin'])
  expect(once.started.length, 'animations the change to thin started').toBeGreaterThan(0)

  // To and fro between the two lines: it stays thin, and nothing starts.
  for (const depth of BETWEEN) {
    await scrollTo(page, depth)
    await rests(page)
    await expect(nameIn(row(page)), `the thin head's name with the page at ${depth}px`).toBeVisible()
    await expect(band(page).locator('.wordmark'), `the band's name with the page at ${depth}px`).toBeHidden()
    expect(await headSeen(page), `what started and what changed with the page at ${depth}px`).toEqual(once)
  }

  // Above the upper line it is tall.
  await scrollTo(page, ABOVE)
  await standsTall(page)
  const twice = await headSeen(page)
  expect(twice.forms.map(form => form.split(',')[0]), 'the forms the head went through, there and back').toEqual(['thinning', 'thin', 'growing', 'tall'])
  // And from above the upper line it stays tall up to the lower one.
  for (const depth of [...BETWEEN, 0]) {
    await scrollTo(page, depth)
    await rests(page)
    await expect(band(page).locator('.wordmark'), `the band's name with the page at ${depth}px`).toBeVisible()
    expect(await headSeen(page), `what started and what changed with the page at ${depth}px`).toEqual(twice)
  }
})

// ---- 5. The hop ----

test('while the form changes only transform and opacity move; the doors are not shown at the middle of the bird\'s way; at its end the bird stands at its place and nothing runs', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the head has two forms from 1024px of window: the desktop project')
  test.skip(RULES_PAGE, NAME_ALONE)
  await open(page)
  const perch = await box(birdIn(band(page)))
  const pace = await paceOf(page)
  const hop = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ws-hop')) * 1000)
  expect(hop, 'how long the bird is on its way, in ms').toBeGreaterThan(100)

  for (const way of ['to the row', 'home'] as const) {
    // The page's clock for animations is held: what the change starts stays at its first moment.
    await pace(0)
    await scrollTo(page, way === 'home' ? 0 : PAST)
    await expect.poll(async () => (await moving(page)).length, `animations of the head, on the way ${way}`).toBeGreaterThan(0)
    const list = await moving(page)
    expect(list.filter(one => one.moves.some(property => property !== 'transform' && property !== 'opacity')), `animations of the head that move something else, on the way ${way}`).toEqual([])
    expect(list.filter(one => /hop-x|hop-y|bird/.test(one.of)).map(one => one.moves.join()), `what moves the bird on the way ${way}`).toEqual(['transform', 'transform', 'transform'])
    // One bird is shown: the row's, which starts where the band has its own.
    await expect(birdIn(band(page)), 'the band\'s bird, while the row\'s is on its way').toBeHidden()
    if (way === 'to the row') {
      expect(rounded(await box(birdIn(row(page)))), 'where the bird starts').toEqual(rounded(await box(band(page).locator('.bird'))))
      // The band's letters stand in a box as wide as their column: the place is where the letters begin, and how tall they are.
      const letters = async (where: Locator) => (({ x, y, height }) => ({ x, y, height }))(rounded(await box(where.locator('.wordmark'))))
      expect(await letters(row(page)), 'where the name starts').toEqual(await letters(band(page)))
    }

    // The middle of the bird's way: every animation is set to that moment.
    await page.evaluate(at => document.getAnimations().forEach(animation => { animation.currentTime = at }), hop / 2)
    await frames(page)
    const midway = await box(birdIn(row(page)))
    const place = await box(row(page).locator('.logobird'))
    expect(midway.x, 'the bird at the middle of its way is past its perch').toBeGreaterThan(perch.x + 50)
    expect(midway.x, 'the bird at the middle of its way is short of its place').toBeLessThan(place.x - 50)
    expect(apart(midway, await box(pill(page))), 'the bird at the middle of its way is clear of the search field').toBe(true)
    // Also while the form changes, a reader of roles finds one link with the site's name and one navigation.
    await expect(page.getByRole('link', { name: HOME_NAME, exact: true }), `links with the site's name by their role, on the way ${way}`).toHaveCount(1)
    await expect(page.getByRole('navigation', { name: 'Parts of the site' }), `navigations by their role, on the way ${way}`).toHaveCount(1)
    if (way === 'to the row') {
      // The small doors come once it has landed; on the way home the band's wait for it as well.
      await expect(doorsIn(row(page))).toHaveCSS('opacity', '0')
      await page.evaluate(at => document.getAnimations().forEach(animation => { animation.currentTime = at }), hop * 0.98)
      await frames(page)
      await expect(doorsIn(row(page)), 'the small doors as the bird lands').toHaveCSS('opacity', '0')
    } else await expect(band(page).locator('nav.doors'), 'the band\'s doors at the middle of the bird\'s way home').toHaveCSS('opacity', '0')

    // The end: the clock runs again.
    await pace(1)
    if (way === 'to the row') {
      await standsThin(page)
      expect(rounded(await box(birdIn(row(page)))), 'where the bird stands at the end').toEqual(rounded(place))
      await expect(doorsIn(row(page))).toHaveCSS('opacity', '1')
    } else {
      await standsTall(page)
      expect(rounded(await box(birdIn(band(page)))), 'where the bird stands at the end').toEqual(rounded(perch))
      await expect(band(page).locator('nav.doors')).toHaveCSS('opacity', '1')
    }
    expect(await moving(page), `what still runs at the end of the way ${way}`).toEqual([])
  }
})

// ---- 6. Reduced motion ----

test('for a visitor who asked for less motion each form stands at once, and the page lists no animation at the change or after it', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the head has two forms from 1024px of window: the desktop project')
  test.skip(RULES_PAGE, NAME_ALONE)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page)
  await watchTheHead(page)

  await scrollTo(page, 600)
  await expect(nameIn(row(page))).toBeVisible()
  await expect(doorsIn(row(page))).toHaveCSS('opacity', '1')
  await expect(birdIn(band(page))).toBeHidden()
  expect(await moving(page), 'animations of the head once it is thin').toEqual([])
  expect(rounded(await box(birdIn(row(page)))), 'the bird stands at its place').toEqual(rounded(await box(row(page).locator('.logobird'))))

  await scrollTo(page, 0)
  await expect(band(page).locator('.wordmark')).toBeVisible()
  await expect(birdIn(band(page))).toBeVisible()
  await expect(band(page).locator('nav.doors')).toHaveCSS('opacity', '1')
  await expect(row(page).getByRole('link')).toHaveCount(0)
  expect(await moving(page), 'animations of the head once it is tall again').toEqual([])
  await frames(page, 3)

  const seen = await headSeen(page)
  expect(seen.started, 'animations of the head that started').toEqual([])
  // The head says each form with no animation in the page's list. It still passes through the way there, in the same moment.
  expect(seen.forms.map(form => form.split(', ')[1]), 'how many animations the page listed at each change').toEqual(seen.forms.map(() => '0 animations'))
  expect(seen.forms.map(form => form.split(',')[0]), 'the forms the head went through').toEqual(['thinning', 'thin', 'growing', 'tall'])
})

// ---- 7. Turned back in the middle ----

test('a scroll back while the bird is on its way ends in the tall form with the bird on its perch, and the bird never jumps', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the head has two forms from 1024px of window: the desktop project')
  test.skip(RULES_PAGE, NAME_ALONE)
  await open(page)
  const perch = await box(birdIn(band(page)))
  const pace = await paceOf(page)
  // A tenth of the pace: a frame that comes late still finds the bird near where the frame before had it.
  await pace(0.1)
  // In the page: where the bird that is shown stands, frame by frame.
  await page.evaluate(() => {
    const places: number[][] = []
    ;(window as unknown as { birdSeen: number[][] }).birdSeen = places
    const look = () => {
      const shown = Array.from(document.querySelectorAll<HTMLElement>('app-site-band .bird, app-search .fieldrow .bird')).filter(bird => getComputedStyle(bird).visibility === 'visible')
      for (const bird of shown.slice(0, 1)) {
        const found = bird.getBoundingClientRect()
        places.push([found.left + found.width / 2, found.top + found.height / 2 + scrollY, shown.length])
      }
      requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
  })
  await scrollTo(page, PAST)
  await expect(nameIn(row(page))).toBeVisible()
  const place = await box(row(page).locator('.logobird'))
  const way = Math.hypot(place.x - perch.x, place.y + PAST - perch.y)
  expect(way, 'how far the bird has to go').toBeGreaterThan(300)
  // The bird is in the air: between a third and two thirds of its way sideways.
  await page.waitForFunction(([from, to]) => {
    const bird = document.querySelector('app-search .fieldrow .bird').getBoundingClientRect()
    return bird.left > from + (to - from) / 3 && bird.left < from + (to - from) * 2 / 3
  }, [perch.x, place.x])
  await scrollTo(page, 0)
  // Home at the same slow pace, until the bird is back over its perch; what is left then is the band's doors, which wait for it.
  await page.waitForFunction(perch => {
    const bird = document.querySelector('app-search .fieldrow .bird')?.getBoundingClientRect()
    return !bird || bird.left < perch + 2
  }, perch.x, { timeout: 20_000 })
  await pace(1)
  await standsTall(page)

  expect(rounded(await box(birdIn(band(page)))), 'the bird is on its perch').toEqual(rounded(perch))
  expect(await moving(page), 'what still runs').toEqual([])
  const places = await page.evaluate(() => (window as unknown as { birdSeen: number[][] }).birdSeen)
  expect(places.length, 'frames in which the bird was looked at').toBeGreaterThan(10)
  expect(places.filter(([, , shown]) => shown !== 1), 'frames in which another number of birds than one was shown').toEqual([])
  const furthest = Math.max(...places.map(([x]) => x)) - (perch.x + perch.width / 2)
  expect(furthest, 'how far the bird got before it turned back').toBeGreaterThan(way / 4)
  expect(furthest, 'the bird turned back before its place').toBeLessThan(way * 0.8)
  const steps = places.slice(1).map(([x, y], at) => Math.hypot(x - places[at][0], y - places[at][1]))
  expect(Math.max(...steps), `the bird's longest step from one frame to the next, of a way of ${Math.round(way)}px`).toBeLessThanOrEqual(way / 4)
})

// ---- 8. The keyboard ----

test('Tab goes through the thin head in the order of the screen, each stop with its ring, and nothing that is not shown takes it', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the head has two forms from 1024px of window: the desktop project')
  test.skip(RULES_PAGE, NAME_ALONE)
  const ring = await (async () => {
    await open(page)
    return page.evaluate(() => {
      const probe = document.body.appendChild(document.createElement('span'))
      probe.style.color = 'var(--ws-focus)'
      const colour = getComputedStyle(probe).color
      probe.remove()
      return colour
    })
  })()
  /** The stop the keyboard is on: its name, where it is, and the ring it draws (the field's is its pill's). */
  const stop = () => page.evaluate(() => {
    const element = document.activeElement as HTMLElement
    const told = element.cloneNode(true) as HTMLElement
    told.querySelectorAll('[aria-hidden="true"]').forEach(kept => kept.remove())
    const shows = element.closest('.perch') && element.matches('input') ? element.closest('.perch') : element
    const style = getComputedStyle(shows)
    const found = element.getBoundingClientRect()
    return {
      name: element.getAttribute('aria-label') || told.textContent.trim().replace(/\s+/g, ' '), inRow: !!element.closest('app-search .fieldrow'), inBand: !!element.closest('app-site-band'),
      shown: element.matches(':focus-visible'), ring: `${style.outlineStyle} ${style.outlineColor}`, left: Math.round(found.left), inWindow: found.top >= 0 && found.bottom <= innerHeight,
      page: Math.round(scrollY),
    }
  })
  for (const filters of ['open', 'hidden'] as const) {
    await open(page)
    if (filters === 'hidden') {
      await filtersButton(page).press('Enter')
      await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'false')
    }
    await scrollTo(page, 800)
    await scrollTo(page, 1200)
    await standsThin(page)
    if (filters === 'hidden') await expect(row(page).getByRole('button', { name: 'Filters', exact: true })).toBeVisible()
    const stops = [HOME_NAME, 'Search birds and bonus cards', ...(filters === 'hidden' ? ['Filters'] : []), 'Cards', 'Birdle Guess today\'s bird Play']
    const seen: Awaited<ReturnType<typeof stop>>[] = []
    // With the filters open the keyboard is nowhere yet, and Tab goes from the page's start. Hiding
    // them left it on their button, under the head: there the walk begins in the field, a stop back.
    if (filters === 'hidden') await searchBox(page).focus()
    for (const name of stops) {
      await page.keyboard.press(filters === 'hidden' && !seen.length ? 'Shift+Tab' : 'Tab')
      const on = await stop()
      expect(on.name, `stop ${seen.length + 1} with the filters ${filters}`).toBe(name)
      expect([on.inRow, on.inBand, on.shown, on.inWindow, on.page], `"${name}" is a stop of the search row, shown, in the window, with the page where it was`).toEqual([true, false, true, true, 1200])
      expect(on.ring, `the ring of "${name}"`).toBe(`solid ${ring}`)
      seen.push(on)
    }
    expect(seen.map(on => on.left), 'the stops stand from left to right').toEqual(seen.map(on => on.left).sort((a, b) => a - b))
    // And back through the same stops, last to first, with the page still where it was.
    for (const name of stops.slice(0, -1).reverse()) {
      await page.keyboard.press('Shift+Tab')
      const on = await stop()
      expect([on.name, on.inRow, on.page], 'a stop of the thin head on the way back').toEqual([name, true, 1200])
    }
    // The stop after the head's last is under it, and the page's own.
    for (const _ of stops.slice(1)) await page.keyboard.press('Tab')
    expect((await stop()).name).toBe('Birdle Guess today\'s bird Play')
    await page.keyboard.press('Tab')
    expect((await stop()).inRow, 'the stop after the thin head\'s last is in the row').toBe(false)
  }

  // The tall form: the band's stops, and after them the field. The row's own name and doors take no key.
  await open(page)
  for (const name of [HOME_NAME, 'Cards', 'Birdle Guess today\'s bird Play']) {
    await page.keyboard.press('Tab')
    const on = await stop()
    expect([on.name, on.inBand, on.inRow], `a stop of the tall head`).toEqual([name, true, false])
  }
  await page.keyboard.press('Tab')
  expect((await stop()).name).toBe('Search birds and bonus cards')
  await page.keyboard.press('Tab')
  expect((await stop()).inRow, 'the stop after the field is in the row').toBe(false)
})

// ---- 9. Focus is kept ----

test('a caret in the search field keeps its text and its selection through a change of form, and a link that has the keyboard hands it to its twin without a scroll', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the head has two forms from 1024px of window: the desktop project')
  test.skip(RULES_PAGE, NAME_ALONE)
  await open(page)
  const field = searchBox(page)
  await field.fill('heron')
  await expect(page).toHaveURL(/find=heron/)
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('808 cards')
  await frames(page)
  await field.evaluate((input: HTMLInputElement) => input.setSelectionRange(1, 4))
  const caret = () => page.evaluate(() => {
    const input = document.activeElement as HTMLInputElement
    return { field: input.matches('app-search .perch input'), text: input.value, from: input.selectionStart, to: input.selectionEnd, page: Math.round(scrollY) }
  })
  expect(await caret()).toEqual({ field: true, text: 'heron', from: 1, to: 4, page: 0 })
  await scrollTo(page, 300)
  await rests(page)
  expect(await caret(), 'the caret, with the head thin').toEqual({ field: true, text: 'heron', from: 1, to: 4, page: 300 })
  await scrollTo(page, 0)
  await rests(page)
  expect(await caret(), 'the caret, with the head tall again').toEqual({ field: true, text: 'heron', from: 1, to: 4, page: 0 })

  // A link of the band that has the keyboard: its twin in the row has it once the head is thin, and the band's again once it is tall.
  const held = () => page.evaluate(() => {
    const element = document.activeElement as HTMLElement
    return { name: element.getAttribute('aria-label') || element.querySelector('.name')?.textContent || element.textContent.trim(), inRow: !!element.closest('app-search .fieldrow'),
      inBand: !!element.closest('app-site-band'), shown: element.matches(':focus-visible'), page: Math.round(scrollY) }
  })
  for (const [tabs, name] of [[1, HOME_NAME], [2, 'Cards'], [3, 'Birdle']] as const) {
    await open(page)
    for (let press = 0; press < tabs; press++) await page.keyboard.press('Tab')
    expect(await held(), `the keyboard on "${name}" of the band`).toEqual({ name, inRow: false, inBand: true, shown: true, page: 0 })
    // The page's clock for animations is held at the change's first moment. The doors that take
    // the keyboard there are shown from that moment, with its ring: they do not wait for the bird,
    // as doors without the keyboard do.
    const pace = await paceOf(page)
    const shown = name === HOME_NAME ? '0' : '1'
    await pace(0)
    await scrollTo(page, 300)
    await expect.poll(async () => (await moving(page)).length, 'animations of the head, on the way to the row').toBeGreaterThan(0)
    expect(await held(), `the keyboard on "${name}", at the first moment of the way to the row`).toEqual({ name, inRow: true, inBand: false, shown: true, page: 300 })
    await expect(doorsIn(row(page)), `the small doors at that moment, with the keyboard on "${name}"`).toHaveCSS('opacity', shown)
    await pace(1)
    await standsThin(page)
    expect(await held(), `the keyboard on "${name}", with the head thin`).toEqual({ name, inRow: true, inBand: false, shown: true, page: 300 })
    await pace(0)
    await scrollTo(page, 0)
    await expect.poll(async () => (await moving(page)).length, 'animations of the head, on the way home').toBeGreaterThan(0)
    expect(await held(), `the keyboard on "${name}", at the first moment of the way home`).toEqual({ name, inRow: false, inBand: true, shown: true, page: 0 })
    await expect(band(page).locator('nav.doors'), `the band's doors at that moment, with the keyboard on "${name}"`).toHaveCSS('opacity', shown)
    await pace(1)
    await standsTall(page)
    expect(await held(), `the keyboard on "${name}", with the head tall again`).toEqual({ name, inRow: false, inBand: true, shown: true, page: 0 })
  }
})

// ---- 10. A press ----

test('the thin head\'s name and "Cards" bring the page to its top and keep the search and the filters, with nothing added to the history, and "Birdle" opens the puzzle', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the head has two forms from 1024px of window: the desktop project')
  test.skip(RULES_PAGE, NAME_ALONE)
  const view = '?habitat=wetland&nest=platform'
  await open(page, `./${view}`)
  const address = () => page.url().replace(/^.*\/wingsearch\//, '')
  const heading = page.getByRole('heading', { level: 1 })
  const names = () => tiles(page).locator('.title').allTextContents()
  await expect(tiles(page).first()).toBeVisible()
  const before = { names: await names(), found: await heading.textContent(), entries: await page.evaluate(() => history.length) }
  expect(address()).toBe(view)

  for (const [what, link] of [['the name', nameIn(row(page))], ['"Cards"', doorsIn(row(page)).getByRole('link', { name: 'Cards', exact: true })]] as const) {
    await scrollTo(page, 500)
    await standsThin(page)
    await link.click()
    await expect.poll(() => page.evaluate(() => scrollY), `where the page stands after a press on ${what}`).toBe(0)
    await standsTall(page)
    expect(address(), `the address after a press on ${what}`).toBe(view)
    await expect(heading, `how many cards the list holds after a press on ${what}`).toHaveText(before.found)
    expect((await names()).slice(0, before.names.length), `the list's first cards after a press on ${what}`).toEqual(before.names)
    expect(await page.evaluate(() => history.length), `the entries of the history after a press on ${what}`).toBe(before.entries)
    await expect(doorsIn(band(page)).getByRole('link', { name: 'Cards', exact: true })).toHaveAttribute('aria-current', 'page')
  }

  await scrollTo(page, 500)
  await standsThin(page)
  await doorsIn(row(page)).getByRole('link', { name: /^Birdle/ }).click()
  await expectPath(page, 'birdle')
  await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
  // The puzzle's page has the band, tall, and no search row.
  await expect(row(page)).toHaveCount(0)
  await expect(birdIn(band(page))).toBeVisible()
  await expect(doorsIn(band(page)).getByRole('link', { name: /^Birdle/ })).toHaveAttribute('aria-current', 'page')
})

// ---- 11. The count ----

test('the count is told nothing for a scroll through both forms, and the band\'s names for a press on the thin head\'s name, "Cards" and "Birdle", each once', async ({ browser, baseURL, isMobile }) => {
  test.skip(isMobile, 'the head has two forms from 1024px of window: the desktop project')
  test.skip(RULES_PAGE, NAME_ALONE)
  const told = await counted(browser, baseURL)
  const { page } = told
  const soon = { timeout: 15_000, intervals: [200] }
  await page.goto('./')
  await expect(tiles(page).first()).toBeAttached()
  await expect.poll(told.views, soon).toEqual(['view-list'])
  await expect.poll(told.languages, soon).toEqual(['language-shown-en'])
  const loaded = told.arrived.length

  // Down and up through both forms, twice: nothing is told.
  for (const depth of [600, 0, 600, 0, 600]) {
    await scrollTo(page, depth)
    await (depth ? standsThin(page) : standsTall(page))
  }
  expect(told.controls(), 'the names of controls after the scrolls').toEqual([])
  expect(told.arrived.length, 'requests to the counter after the scrolls').toBe(loaded)

  const said: string[] = []
  const thin = async () => {
    await scrollTo(page, 600)
    await standsThin(page)
  }
  for (const [name, link] of [['home-link', nameIn(row(page))], ['cards-link', doorsIn(row(page)).getByRole('link', { name: 'Cards', exact: true })]] as const) {
    await thin()
    await link.click()
    await standsTall(page)
    said.push(name)
    await expect.poll(told.controls, soon).toEqual(said)
    // A second press says nothing again, and neither does the band's twin.
    await thin()
    await link.click()
    await standsTall(page)
    await (name === 'home-link' ? nameIn(band(page)) : doorsIn(band(page)).getByRole('link', { name: 'Cards', exact: true })).click()
  }
  await thin()
  await doorsIn(row(page)).getByRole('link', { name: /^Birdle/ }).click()
  await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
  said.push('birdle-link')
  await expect.poll(told.controls, soon).toEqual(said)
  expect(said.filter(name => !CONTROL_NAMES.includes(name)), 'names that are not of the service\'s list').toEqual([])
  expect(told.members(), 'no name says which one: a door has no family').toEqual([])
  await leave(told)
})

// ---- 12. A screen reader ----

test('in each form a screen reader\'s tree holds one link with the site\'s name and one navigation "Parts of the site", and never the bird', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the head has two forms from 1024px of window: the desktop project')
  test.skip(RULES_PAGE, NAME_ALONE)
  await open(page)
  const tree = () => page.locator('body').ariaSnapshot()
  const count = (within: string, what: string) => within.split(what).length - 1
  const tall = await tree()
  expect([count(tall, `link "${HOME_NAME}"`), count(tall, 'navigation "Parts of the site"')], 'the tall form: links with the site\'s name, navigations').toEqual([1, 1])
  await expect(nameIn(page.locator('body'))).toHaveCount(1)
  await expect(nameIn(band(page))).toHaveCount(1)
  await expect(doorsIn(band(page))).toHaveCount(1)

  await scrollTo(page, 800)
  await standsThin(page)
  const thin = await tree()
  expect([count(thin, `link "${HOME_NAME}"`), count(thin, 'navigation "Parts of the site"')], 'the thin form: links with the site\'s name, navigations').toEqual([1, 1])
  // They are the search row's: the banner holds neither.
  await expect(nameIn(page.locator('body'))).toHaveCount(1)
  await expect(nameIn(row(page))).toHaveCount(1)
  await expect(doorsIn(page.locator('body'))).toHaveCount(1)
  await expect(doorsIn(row(page))).toHaveCount(1)
  const lines = thin.split('\n')
  const banner = lines.findIndex(line => line.startsWith('- banner'))
  const ofTheBand = lines.slice(banner + 1, banner + 1 + lines.slice(banner + 1).findIndex(line => !line.startsWith(' ')))
  expect(banner, 'the tree has the banner').toBeGreaterThanOrEqual(0)
  expect(ofTheBand.filter(line => /link|navigation/.test(line)), 'links and navigations the tree holds in the band while the head is thin').toEqual([])
  for (const said of ['link "Cards"', 'link "Birdle Guess today\'s bird Play"']) expect(count(thin, said), `${said} in the thin form's tree`).toBe(1)
  // The bird, the band's and the row's, is kept from it in both forms.
  expect(await page.locator('app-site-band .bird, app-search .fieldrow .bird').evaluateAll(birds => birds.map(bird => !!bird.closest('[aria-hidden="true"]'))), 'each bird is kept from a screen reader').toEqual([true, true])
})

// ---- 13. Below 1024px ----

test('in a window narrower than 1024px the search row holds the field alone at every depth: nothing of a thin head is drawn or takes a key, and nothing of the head moves', async ({ page, isMobile }) => {
  if (!isMobile) await page.setViewportSize({ width: 800, height: 1000 })
  expect(page.viewportSize().width).toBeLessThan(THIN_FROM)
  await open(page)
  await page.evaluate(() => {
    const started: string[] = []
    ;(window as unknown as { started: string[] }).started = started
    for (const kind of ['transitionrun', 'animationstart']) document.addEventListener(kind, event => {
      if ((event.target as HTMLElement).closest?.('app-site-band, app-search .fieldrow')) started.push(kind)
    }, true)
  })
  /** What the row holds that is drawn, and what in it could take a key or be said. */
  const held = () => page.evaluate(() => {
    const within = document.querySelector('app-search .fieldrow')
    const drawn = Array.from(within.querySelectorAll<HTMLElement>('*')).filter(part => part.getBoundingClientRect().width > 0 && getComputedStyle(part).visibility === 'visible')
    return {
      drawnOutsideThePill: drawn.filter(part => !part.closest('.perch') && !part.matches('.fieldrow-in')).map(part => part.tagName.toLowerCase()),
      links: within.querySelectorAll('a').length, navigations: within.querySelectorAll('nav').length, birds: within.querySelectorAll('.bird').length,
    }
  })
  const none = { drawnOutsideThePill: [] as string[], links: 0, navigations: 0, birds: 0 }
  expect(await held(), 'the search row at the page\'s top').toEqual(none)
  for (const depth of [300, 900, 1500, 0]) {
    await scrollTo(page, depth)
    await rests(page)
    expect(await held(), `the search row with the page at ${depth}px`).toEqual(none)
    // The band is as it is at the top: its bird and its doors are shown and can be pressed, and it has left with the page.
    await expect(birdIn(band(page))).toBeVisible()
    await expect(doorsIn(band(page)).getByRole('link')).toHaveCount(DOORS)
    expect(await band(page).locator('header.band').evaluate(head => Math.round(head.getBoundingClientRect().top + scrollY)), 'the band is the page\'s first thing').toBe(0)
  }
  expect(await page.evaluate(() => (window as unknown as { started: string[] }).started), 'animations of the head that started').toEqual([])
  expect(await moving(page)).toEqual([])
  // From down the list the keyboard goes to the band's first door, as it always did: the row has no stop before its field.
  await scrollTo(page, 900)
  await page.keyboard.press('Tab')
  await expect(doorsIn(band(page)).getByRole('link', { name: 'Cards', exact: true })).toBeFocused()
  for (let door = 1; door < DOORS; door++) await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await expect(searchBox(page)).toBeFocused()
})

// ---- 14. Other languages ----

for (const [code, language] of [['de', 'German'], ['ja', 'Japanese']] as const) {
  test(`in ${language} the thin head's doors hold their words whole, inside the search row`, async ({ page, context, baseURL, isMobile }) => {
    test.skip(isMobile, 'the head has two forms from 1024px of window: the desktop project')
    test.skip(RULES_PAGE, NAME_ALONE)
    await context.addCookies([{ name: 'language', value: code, url: baseURL }])
    await open(page)
    await expect(page.locator('html')).toHaveAttribute('lang', code)
    await frames(page)
    await page.evaluate(() => document.fonts.ready)
    await scrollTo(page, 800)
    await standsThin(page)
    const whole = await box(row(page))
    const doors = doorsIn(row(page))
    await expect(doors.getByRole('link')).toHaveCount(2)
    expect(inside(await box(doors), whole), 'the doors are inside the search row').toBe(true)
    expect(apart(await box(doors), await box(pill(page))), 'the doors are clear of the search field').toBe(true)
    expect(apart(await box(birdIn(row(page))), await box(pill(page))), 'the bird is clear of the search field').toBe(true)
    const each = await Promise.all((await doors.getByRole('link').all()).map(box))
    for (const [at, door] of each.entries()) {
      expect(door.height, `how tall door ${at + 1} is`).toBeGreaterThanOrEqual(44)
      if (at) expect(apart(each[at - 1], door), `door ${at} and door ${at + 1} are clear of each other`).toBe(true)
    }
    // A door's words are inside the door, and no door is narrower than its words.
    expect(await doors.getByRole('link').evaluateAll(all => all.flatMap(door => {
      const room = door.getBoundingClientRect()
      const words = document.createRange()
      words.selectNodeContents(door.querySelector('.name') ?? door)
      const drawn = words.getBoundingClientRect()
      return drawn.left < room.left - 0.5 || drawn.right > room.right + 0.5 || door.scrollWidth > door.clientWidth + 1 ? [door.textContent.trim().slice(0, 30)] : []
    })), 'doors whose words reach out of them').toEqual([])
    await expect(doors.getByRole('link').last().locator('.name')).toHaveText('Birdle')
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 'the page scrolls sideways by').toBe(0)
  })
}

// ---- 15. The narrow desktop ----

for (const [width, height] of [[THIN_FROM, 768], [DOORS_FROM - 1, 800], [DOORS_FROM, 800]] as const) {
  const withDoors = width >= DOORS_FROM && !RULES_PAGE
  test(`at ${width}px of window the thin head holds the name and the field${withDoors ? ', the bird and the doors' : ', and the bird and the doors stay the band\'s'}, with nothing over the field`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'a window this wide is tried in the desktop project')
    await page.setViewportSize({ width, height })
    await open(page)
    await scrollTo(page, 40)
    await standsThin(page)
    // A little way down the band is still in the window: what of it is shown.
    if (withDoors) {
      await expect(birdIn(band(page)), 'the band\'s bird').toBeHidden()
      await expect(band(page).locator('nav'), 'the band\'s doors').toBeHidden()
    } else {
      await expect(birdIn(band(page)), 'the band\'s bird').toBeVisible()
      await expect(doorsIn(band(page)).getByRole('link')).toHaveCount(DOORS)
      const door = doorsIn(band(page)).getByRole('link', { name: 'Cards', exact: true })
      const middle = await box(door)
      expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.textContent.trim(), [middle.x + middle.width / 2, middle.y + middle.height / 2]), 'what a press at the middle of the band\'s "Cards" meets').toBe('Cards')
    }
    await expect(nameIn(band(page)), 'the band\'s name').toBeHidden()

    await scrollTo(page, 600)
    await standsThin(page)
    const whole = await box(row(page))
    const field = await box(pill(page))
    const name = await box(nameIn(row(page)).locator('.wordmark'))
    expect(inside(name, whole) && apart(name, field), `the name is inside the row and clear of the field (${JSON.stringify(rounded(name))})`).toBe(true)
    await expect(doorsIn(row(page))).toHaveCount(withDoors ? 1 : 0)
    await expect(birdIn(row(page))).toHaveCount(withDoors ? 1 : 0)
    await expect(doorsIn(page.locator('body')), 'one navigation in the page').toHaveCount(1)
    if (withDoors) {
      const doors = await box(doorsIn(row(page)))
      const bird = await box(birdIn(row(page)))
      expect([inside(doors, whole), apart(doors, field), inside(bird, whole), apart(bird, field), apart(bird, doors)], 'the doors and the bird: inside the row, clear of the field and of each other').toEqual([true, true, true, true, true])
      expect(doors.x + doors.width, 'the doors end inside the window').toBeLessThanOrEqual(width)
    }
    // The field is the box it is without a thin head, and takes a press at its middle and just inside either end.
    expect([field.height, field.y], 'the field\'s pill: its height, and where it begins in the row').toEqual([54, 2])
    expect(await page.evaluate(() => {
      const input = document.querySelector('app-search .perch input').getBoundingClientRect()
      return [input.left + 4, input.left + input.width / 2, input.right - 4].map(x => document.elementFromPoint(x, input.top + input.height / 2)?.tagName)
    }), 'what a press on the field meets').toEqual(['INPUT', 'INPUT', 'INPUT'])
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 'the page scrolls sideways by').toBe(0)
  })
}

// ---- 16. Birdle's page ----

test('Birdle\'s page has no thin head: its band is tall at every depth and leaves with the page, and nothing of the head moves', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the head has two forms from 1024px of window: the desktop project')
  await page.goto('birdle')
  await expect(page.locator('app-daily-page')).toBeVisible()
  const start = page.locator('app-daily-help dialog[open] button.done')
  await start.click()
  await expect(page.locator('app-daily-help dialog[open]')).toHaveCount(0)
  await page.evaluate(() => {
    const started: string[] = []
    ;(window as unknown as { started: string[] }).started = started
    for (const kind of ['transitionrun', 'animationstart']) document.addEventListener(kind, event => {
      if ((event.target as HTMLElement).closest?.('app-site-band')) started.push(kind)
    }, true)
  })
  await expect(row(page)).toHaveCount(0)
  const far = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)
  expect(far, 'how far the puzzle\'s page scrolls').toBeGreaterThan(100)
  for (const depth of [120, far, 0]) {
    await scrollTo(page, depth)
    await rests(page)
    await expect(band(page).locator('.wordmark')).toBeVisible()
    await expect(birdIn(band(page))).toBeVisible()
    await expect(doorsIn(band(page)).getByRole('link')).toHaveCount(DOORS)
    await expect(band(page).locator('nav.doors')).toHaveCSS('opacity', '1')
    expect(await band(page).locator('header.band').evaluate(head => Math.round(head.getBoundingClientRect().top + scrollY)), 'the band is the page\'s first thing').toBe(0)
    await expect(page.locator('.bird')).toHaveCount(1)
  }
  expect(await page.evaluate(() => (window as unknown as { started: string[] }).started), 'animations of the band that started').toEqual([])
})

// ---- 17. The button "Filters" ----

test('with the filters hidden and the page scrolled the button "Filters" stands at the end of the field\'s pill, where it stood before the row held anything else', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the head has two forms from 1024px of window: the desktop project')
  await open(page)
  await filtersButton(page).press('Enter')
  await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'false')
  await scrollTo(page, 800)
  await scrollTo(page, 1200)
  await rests(page)
  const button = row(page).getByRole('button', { name: 'Filters', exact: true })
  await expect(button).toBeVisible()
  const field = await box(pill(page))
  const found = await box(button)
  const input = await box(searchBox(page))
  // In the pill, at its end: the pill's edge is 3px and it keeps 2px inside that.
  expect(found.height, 'how tall the button is').toBe(44)
  expect(Math.round((field.x + field.width - (found.x + found.width)) * 10) / 10, 'from the button\'s end to the pill\'s end').toBe(5)
  expect(Math.round((found.y - field.y) * 10) / 10, 'from the pill\'s top to the button').toBe(5)
  expect(Math.round((found.x - (input.x + input.width)) * 10) / 10, 'from the field to the button').toBe(4)
  expect([field.y, field.height], 'the pill in the row').toEqual([2, 54])
  // A press shows the filters.
  await button.click()
  await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'true')
})

// ---- 18. A window that changes its width ----

test('a window made narrower than 1024px while the head is thin shows the row with the field alone, and made wider again the thin form at once, with no hop', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the head has two forms from 1024px of window: the desktop project')
  test.skip(RULES_PAGE, NAME_ALONE)
  await open(page)
  await scrollTo(page, 800)
  await scrollTo(page, 1200)
  await standsThin(page)
  await watchTheHead(page)

  await page.setViewportSize({ width: 1000, height: 800 })
  await expect(row(page).getByRole('link')).toHaveCount(0)
  await expect(row(page).locator('.bird')).toHaveCount(0)
  await rests(page)
  // The band is what it is at this width at the page's top: its bird and doors shown, with nothing kept from a key or a screen reader.
  await expect(birdIn(band(page))).toBeVisible()
  await expect(doorsIn(band(page)).getByRole('link')).toHaveCount(2)
  expect(await band(page).locator('[inert]').count(), 'parts of the band that take no key').toBe(0)
  expect(await page.evaluate(() => Math.round(scrollY)), 'the page is still down the list').toBeGreaterThan(100)

  await page.setViewportSize({ width: 1280, height: 800 })
  await standsThin(page)
  await expect(doorsIn(row(page)).getByRole('link')).toHaveCount(2)
  await expect(birdIn(row(page))).toBeVisible()
  await expect(birdIn(band(page))).toBeHidden()
  const seen = await headSeen(page)
  expect(seen.started, 'animations of the head that the changes of width started').toEqual([])
  expect(seen.forms.map(form => form.split(',')[0]), 'the forms the band said: tall in the narrow window, and thin again with no way between').toEqual(['tall', 'thin'])
})

// ---- 19. Brought far down at once ----

test('brought far down the list in one step, the name and the bird come in from the window\'s top edge, and neither is ever drawn under the search row', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the head has two forms from 1024px of window: the desktop project')
  test.skip(RULES_PAGE, NAME_ALONE)
  await open(page)
  // The list takes the cards of that depth first, so that the page can be brought there in one step: as a script does, a find in the page or the scroll bar.
  await scrollTo(page, FAR)
  await standsThin(page)
  await scrollTo(page, 0)
  await standsTall(page)
  const pace = await paceOf(page)
  const hop = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ws-hop')) * 1000)

  // The page's clock for animations is held: what the change starts stays at its first moment.
  await pace(0)
  expect(await page.evaluate(depth => {
    window.scrollTo({ top: depth, behavior: 'instant' })
    return Math.round(scrollY)
  }, FAR), 'where the page stands after the one step').toBe(FAR)
  await expect.poll(async () => (await moving(page)).length, 'animations of the head').toBeGreaterThan(0)
  // Every animation of the page is set to one moment after the other, to past the end of the last,
  // and the name and what carries the bird are looked at in each.
  const seen = await page.evaluate(until => {
    const foot = document.querySelector('app-search .fieldrow').getBoundingClientRect().bottom
    const name = document.querySelector('app-search .fieldrow app-thin-head .wordmark')
    const bird = document.querySelector('app-search .fieldrow app-thin-head .hop-y')
    const at: { name: number[], bird: number[] }[] = []
    for (let ms = 0; ms <= until; ms += 10) {
      document.getAnimations().forEach(animation => { animation.currentTime = ms })
      at.push({ name: [name.getBoundingClientRect().top, name.getBoundingClientRect().bottom], bird: [bird.getBoundingClientRect().top, bird.getBoundingClientRect().bottom] })
    }
    return { foot, at }
  }, hop + 400)
  expect(seen.at.length, 'moments at which the two were looked at').toBeGreaterThan(50)
  expect(Math.round(seen.foot), 'the search row\'s foot, at the window\'s top').toBe(await token(page, '--ws-field-h'))
  for (const what of ['name', 'bird'] as const) {
    const feet = seen.at.map(one => one[what][1])
    expect(Math.max(...feet), `the lowest the ${what}'s foot is on its way, against the search row's foot at ${seen.foot}px`).toBeLessThanOrEqual(seen.foot + 0.5)
    // It starts just above the window: its foot on the window's top edge, and not where the band has it, ${FAR}px up the page.
    expect(Math.abs(feet[0]), `the ${what}'s foot at the first moment, against the window's top edge (its top is at ${seen.at[0][what][0]}px)`).toBeLessThanOrEqual(1)
  }

  // The end: the clock runs again, and both stand at their places.
  await pace(1)
  await standsThin(page)
  expect(rounded(await box(row(page).locator('.wordmark'))), 'where the name stands at the end').toEqual(rounded(await box(row(page).locator('a .rest'))))
  expect(rounded(await box(birdIn(row(page)))), 'where the bird stands at the end').toEqual(rounded(await box(row(page).locator('.logobird'))))
  expect(await moving(page), 'what still runs at the end').toEqual([])
})

// ---- 20. The wait of another file's picture ----

test('the wait that another file takes before a picture of the head ends when the head stands at rest, and not while it is on its way', async ({ page, isMobile }) => {
  await open(page)
  const says = () => band(page).locator('header.band').getAttribute('data-head')
  const running = async () => (await moving(page)).filter(animation => animation.state !== 'finished' && animation.state !== 'idle')
  // The list takes the cards of that depth first, so that the page can be brought there in one step.
  await scrollTo(page, 700)
  await rests(page)
  await scrollTo(page, 0)
  await rests(page)

  if (isMobile) {
    // A window narrower than 1024px: the head has one form, and the wait is over at once, wherever the page stands.
    await page.evaluate(() => window.scrollTo({ top: 700, behavior: 'instant' }))
    await headAtRest(page, 2000)
    expect(await says(), 'the band down the list in a narrow window').toBe('tall')
    return
  }

  // Brought down the list in one step. The band is told of it in the page's next frame: at this
  // moment it still says tall, with nothing on its way, and the wait is not over for that.
  const atOnce = await page.evaluate(() => {
    window.scrollTo({ top: 700, behavior: 'instant' })
    return document.querySelector('app-site-band header.band').getAttribute('data-head')
  })
  expect(atOnce, 'what the band says in the moment of the scroll').toBe('tall')
  await headAtRest(page)
  expect(await says(), 'the band after the wait, down the list').toBe('thin')
  expect(await running(), 'animations of the head that run after the wait').toEqual([])

  // With the page's clock for animations held, the head stays on its way back: the wait does not end.
  const pace = await paceOf(page)
  await pace(0)
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  await expect(band(page).locator('header.band'), 'the band on its way back to its tall form').toHaveAttribute('data-head', 'growing')
  await expect(headAtRest(page, 1500), 'the wait while the head is held on its way').rejects.toThrow(/the head is growing where the page asks for tall/)
  expect((await running()).length, 'animations of the head that are held on their way').toBeGreaterThan(0)
  // And ends once the clock runs again and the head has come to rest.
  await pace(1)
  await headAtRest(page)
  expect(await says(), 'the band after the wait, at the page\'s top').toBe('tall')
  expect(await running(), 'animations of the head that run after the wait').toEqual([])
})

// ---- 21. and 22. What holds the search field's bar ----

// A browser draws the caret of a text field in a layer of its own, and what is painted after the
// caret, where it cannot be drawn under it, in a layer above the caret's. The head's thin form
// stands in the search row beside the field's bar. Painted after the bar, its doors were drawn in
// that upper layer with the bar's button, and a layer that holds letters on no ground of its own
// draws all its letters another way: on a machine that gives each of a pixel's three colours a
// coverage of its own, the letters of the bar's button and of the doors changed each time the caret
// came and went (e2e/head-letters.spec.ts holds the pixels). So the bar is held here by what the
// page computes and by the browser's own account of its layers, which no machine draws otherwise.

/** What may hold an element at another place or draw it through something, and what each says of an element that nothing holds. */
const HELD_BY = {
  transform: 'none', translate: 'none', rotate: 'none', scale: 'none', 'will-change': 'auto', opacity: '1', filter: 'none', 'backdrop-filter': 'none',
  contain: 'none', isolation: 'auto', 'mix-blend-mode': 'normal', perspective: 'none',
}

/**
 * The search field's bar as the page computes it: what holds the bar, anything it holds or anything
 * above it up to the page's body (and which animations one of them still has: one that has ended
 * and still holds a value is among them); which of those are positioned; what of the thin head's
 * own parts is held; the boxes to a hundredth of a pixel; and the row's parts in the order they
 * are painted, which is by `order` first and by the page's order after it.
 */
const theBar = (page: Page) => page.evaluate(plain => {
  const name = (part: Element) => part.tagName.toLowerCase() + [...part.classList].filter(word => !word.startsWith('ng-')).map(word => `.${word}`).join('')
  const held = (parts: Element[]) => parts.flatMap(part => {
    const style = getComputedStyle(part)
    return [
      ...Object.entries(plain).filter(([property, value]) => style.getPropertyValue(property) !== value).map(([property]) => `${name(part)} ${property}: ${style.getPropertyValue(property)}`),
      ...part.getAnimations().map(animation => `${name(part)} still has an animation (${animation.playState})`),
    ]
  })
  const bar = document.querySelector('app-search .perch')
  const above: Element[] = []
  for (let part = bar.parentElement; part && part !== document.documentElement; part = part.parentElement) above.push(part)
  const box = (part: Element) => {
    const { left, top, width, height } = part.getBoundingClientRect()
    return [left, top, width, height].map(px => Math.round(px * 100) / 100)
  }
  const inRow = [...document.querySelector('app-search .fieldrow-in').children].filter(part => part.getClientRects().length)
  return {
    held: held([bar, ...bar.querySelectorAll('*'), ...above]),
    positioned: [bar, ...above].filter(part => getComputedStyle(part).position !== 'static').map(part => `${name(part).split('.').slice(0, 2).join('.')} ${getComputedStyle(part).position} ${getComputedStyle(part).zIndex}`),
    thinHead: held([...document.querySelectorAll('app-search .fieldrow app-thin-head, app-search .fieldrow app-thin-head *')]),
    boxes: { row: box(document.querySelector('app-search .fieldrow')), bar: box(bar), field: box(bar.querySelector('.main-field')), button: bar.querySelector('.dockbtn').getClientRects().length ? box(bar.querySelector('.dockbtn')) : null },
    painted: inRow.map((part, at) => ({ part: name(part), order: Number(getComputedStyle(part).order), at })).sort((a, b) => a.order - b.order || a.at - b.at).map(({ part }) => part),
  }
}, HELD_BY)

/**
 * The layers the browser draws the search row in, but for the row's own, by the browser's own
 * account (its debugging interface): for each the element it is named after and how wide it is.
 * The caret's own layer has no element.
 */
async function layersOverTheRow(page: Page) {
  const session = await page.context().newCDPSession(page)
  type Layer = { layerId: string, backendNodeId?: number, width: number, height: number, drawsContent: boolean }
  const told: Layer[][] = []
  session.on('LayerTree.layerTreeDidChange', event => { if (event.layers) told.push(event.layers as Layer[]) })
  await session.send('DOM.enable')
  await session.send('LayerTree.enable')
  // The browser tells of its layers when it has drawn the page anew.
  await expect.poll(async () => {
    await frames(page, 2)
    return told.length
  }, 'the browser tells of its layers').toBeGreaterThan(0)
  const over: { of: string, width: number, height: number }[] = []
  for (const layer of told.at(-1)) {
    if (!layer.drawsContent || !layer.backendNodeId) continue
    const { object } = await session.send('DOM.resolveNode', { backendNodeId: layer.backendNodeId })
    const { result } = await session.send('Runtime.callFunctionOn', {
      objectId: object.objectId, returnByValue: true,
      functionDeclaration: `function () {
        const part = this.nodeType === 1 ? this : this.parentElement
        const row = document.querySelector('app-search .fieldrow')
        return part && part !== row && row.contains(part) ? part.tagName.toLowerCase() + '.' + [...part.classList].join('.') : null
      }`,
    })
    if (result.value) over.push({ of: result.value as string, width: Math.round(layer.width), height: Math.round(layer.height) })
  }
  await session.send('LayerTree.disable')
  await session.detach()
  return over
}

/** The bar's boxes with nothing of the thin head in the row: what they are where the row holds the field alone. */
async function boxesWithoutTheThinHead(page: Page) {
  const style = await page.addStyleTag({ content: 'app-search .fieldrow app-thin-head { display: none !important }' })
  const { boxes } = await theBar(page)
  await style.evaluate((node: Element) => node.remove())
  await frames(page)
  return boxes
}

/** With the caret in the search field and without: the layers over the row's own. */
async function layersWithTheCaret(page: Page) {
  const without = await layersOverTheRow(page)
  await searchBox(page).evaluate((field: HTMLElement) => field.focus({ preventScroll: true }))
  await expect(searchBox(page)).toBeFocused()
  await frames(page, 2)
  const withCaret = await layersOverTheRow(page)
  await searchBox(page).evaluate((field: HTMLElement) => field.blur())
  await frames(page, 2)
  return { without, withCaret, again: await layersOverTheRow(page) }
}

test('with the head thin and at rest the search field\'s bar is held by nothing and drawn with nothing of the thin head: the thin head is painted before it, and the layer the browser draws over the caret is the bar\'s alone', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the head has a thin form from 1024px of window: the desktop project')
  await open(page)
  await filtersButton(page).press('Enter')
  await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'false')
  await scrollTo(page, 700)
  await headAtRest(page)
  await standsThin(page)
  await expect(row(page).getByRole('button', { name: 'Filters', exact: true }), 'the bar\'s button to the filters').toBeVisible()

  const thin = await theBar(page)
  // By the page's own styles: no transform, no will-change, no opacity and the like on the bar, on
  // what it holds or on anything above it, and no animation that has ended and still holds a value.
  expect.soft(thin.held, 'what holds the bar, what it holds or anything above it').toEqual([])
  expect.soft(thin.positioned, 'the positioned boxes among the bar and what is above it: the search row, which stays at the window\'s top').toEqual(['div.fieldrow sticky 30'])
  // The thin head at rest keeps nothing of its way.
  expect.soft(thin.thinHead, 'what holds a part of the thin head at rest').toEqual([])
  // By the boxes: the bar stands on whole pixels, and it, the field and the button stand where they stand in a row that holds the field alone.
  expect.soft(thin.boxes.bar, 'the bar\'s box, down the list at 1280px').toEqual([276, 2, 720, 54])
  expect.soft(thin.boxes.row, 'the search row\'s box').toEqual([0, 0, 1280, await token(page, '--ws-field-h')])
  expect.soft(thin.boxes, 'the boxes of the row, the bar, the field and the button, against a row without the thin head').toEqual(await boxesWithoutTheThinHead(page))
  // What is painted last is the bar: nothing of the thin head is painted after the field and its caret.
  expect.soft(thin.painted.at(-1), `the last of the row's parts to be painted (${thin.painted.join(', ')})`).toBe('div.perch')

  // By the browser's own account of its layers: none over the row's own without the caret; with it,
  // nothing wider than the bar, so nothing of the thin head beside the bar is in that layer.
  const layers = await layersWithTheCaret(page)
  expect.soft(layers.without, 'layers over the row\'s own, the caret not in the field').toEqual([])
  expect.soft(layers.again, 'layers over the row\'s own, the caret gone again').toEqual([])
  expect.soft(Math.max(0, ...layers.withCaret.map(layer => layer.width)), `the widest layer over the row's own with the caret in the field, against the bar's ${thin.boxes.bar[2]}px (${JSON.stringify(layers.withCaret)})`)
    .toBeLessThanOrEqual(thin.boxes.bar[2])
})

test('with the head tall again the search field\'s bar is held by nothing, stands where it stood before any scroll, and the layer the browser draws over the caret is the bar\'s alone', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the head has two forms from 1024px of window: the desktop project')
  await open(page)
  await filtersButton(page).press('Enter')
  await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'false')
  await headAtRest(page)
  const before = await theBar(page)
  await scrollTo(page, 700)
  await headAtRest(page)
  await standsThin(page)
  await scrollTo(page, 0)
  await headAtRest(page)
  await standsTall(page)

  const tall = await theBar(page)
  expect.soft(tall.held, 'what holds the bar, what it holds or anything above it').toEqual([])
  expect.soft(tall.positioned, 'the positioned boxes among the bar and what is above it').toEqual(['div.fieldrow sticky 30'])
  // The boxes are those of before any scroll, and those of a row that holds the field alone.
  expect.soft(tall.boxes, 'the boxes of the row, the bar, the field and the button, against before any scroll').toEqual(before.boxes)
  expect.soft([tall.boxes.bar[0], ...tall.boxes.bar.slice(2)], 'the bar\'s left edge, width and height, at 1280px').toEqual([276, 720, 54])
  expect.soft(tall.boxes, 'the same boxes against a row without the thin head').toEqual(await boxesWithoutTheThinHead(page))
  // The thin head's parts keep their places for the next change, where the band has them, and none is drawn.
  expect.soft(await row(page).locator('app-thin-head :is(.home, .twin)').evaluateAll(parts => parts.map(part => getComputedStyle(part).visibility)), 'whether the thin head\'s two parts are drawn')
    .toEqual(RULES_PAGE ? ['hidden'] : ['hidden', 'hidden'])
  expect.soft(tall.painted.at(-1), `the last of the row's parts to be painted (${tall.painted.join(', ')})`).toBe('div.perch')

  const layers = await layersWithTheCaret(page)
  expect.soft(layers.without, 'layers over the row\'s own, the caret not in the field').toEqual([])
  expect.soft(layers.again, 'layers over the row\'s own, the caret gone again').toEqual([])
  expect.soft(Math.max(0, ...layers.withCaret.map(layer => layer.width)), `the widest layer over the row's own with the caret in the field, against the bar's ${tall.boxes.bar[2]}px (${JSON.stringify(layers.withCaret)})`)
    .toBeLessThanOrEqual(tall.boxes.bar[2])
})

// ---- 23. Beside a drag ----

// On a touch screen a finger that drags the list's page sideways brings Birdle (src/app/page-swipe),
// and while the finger is down the puzzle stands beside the list under a copy of the page's band.
// Down the list the page's band is the head's tall form put away: its name is not shown, and from
// 1240px neither are its bird and its doors. Above the puzzle the band is tall, whatever the head
// was above the list, so the copy has to be: until December 2026 the copy of a band that stood
// thin was a band of the band's colour and nothing else, and the name, the bird and the doors came
// when the finger was let go.

/** A band inside `holder`, the page or the drag's layer: the form it says, what it keeps from a key, and each of its parts as it is shown, from the holder's left edge. */
const bandIn = (page: Page, holder: string) => page.evaluate(within => {
  const root = document.querySelector(within)
  const header = root?.querySelector('app-site-band header.band')
  if (!root || !header) return null
  const from = root.getBoundingClientRect().left
  const part = (element: Element) => {
    let opacity = 1
    for (let node = element; node && node !== root; node = node.parentElement) opacity *= Number(getComputedStyle(node).opacity)
    const { left, top, width, height } = element.getBoundingClientRect()
    return { shown: getComputedStyle(element).visibility === 'visible' && opacity === 1 && width > 0 && height > 0, box: [left - from, top, width, height].map(Math.round) }
  }
  const parts = {
    name: header.querySelector('.wordmark'), line: header.querySelector('.tagline'), bird: header.querySelector('.logobird .bird'),
    cards: header.querySelector('nav.doors > a.door'), birdle: header.querySelector('nav.doors app-daily-link > a'),
  }
  return {
    form: header.getAttribute('data-head'),
    lines: header.querySelectorAll('.head-line').length,
    kept: header.querySelectorAll('[inert], a.home[aria-hidden], .mid[aria-hidden]').length,
    parts: Object.fromEntries(Object.entries(parts).map(([name, element]) => [name, element ? part(element) : null])),
  }
}, holder)

/**
 * A finger comes down on the page and goes `across` px sideways, by the browser's own touches, and
 * is held there; what is handed back lets it go. A touch carries its time, and the times lie
 * behind the real time and after the page's own start, as the drag's own spec says they have to
 * (e2e/swipe-birdle.spec.ts): the browser reads a finger's way by them.
 */
async function fingerHeld(context: BrowserContext, page: Page, [x, y]: [number, number], across: number) {
  const session = await context.newCDPSession(page)
  const age = await page.evaluate(() => new Event('now').timeStamp) / 1000
  let now = Math.max(Date.now() / 1000 - age + 0.05, Date.now() / 1000 - 1.4)
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }], timestamp: now })
  for (let step = 1; step <= 10; step++) {
    now += 0.02
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + across * step / 10, y }], timestamp: now })
  }
  return async () => {
    now += 0.4
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [], timestamp: now })
  }
}

test.describe('a wide touch screen, with the head thin', () => {
  test.skip(({ isMobile }) => isMobile, 'the head has two forms from 1024px of window: the desktop project, here with touch')
  test.use({ hasTouch: true })

  for (const [width, height] of [[1280, 800], [1100, 800]] as const) {
    const withDoors = width >= DOORS_FROM && !RULES_PAGE
    test(`at ${width}px a finger that drags the list towards Birdle from down the list is shown the puzzle under the tall band: its name, its line, its bird and its doors, ` +
      'each where the band has it once Birdle stands', async ({ page, context }) => {
      await page.setViewportSize({ width, height })
      await open(page)
      await scrollTo(page, 1200)
      await standsThin(page)
      const list = await bandIn(page, 'app-root')
      expect(list.form, 'down the list, the form the page\'s own band says').toBe('thin')
      expect([list.parts.name.shown, list.parts.bird.shown, list.parts.cards.shown], 'down the list, the band shows its name, its bird, its doors')
        .toEqual([false, !withDoors, !withDoors])

      // Over the list, clear of the filters' own box and of the window's sides, and past a third of the window's width.
      const letGo = await fingerHeld(context, page, [Math.round(width * 0.7), 500], -Math.round(width * 0.45))
      await expect(page.locator('.page-beside app-daily-page h1'), 'the puzzle beside the list').toHaveText('Birdle')
      await frames(page, 3)
      const beside = await bandIn(page, '.page-beside')
      expect.soft(beside.form, 'the form the band above the puzzle says, beside the list').toBe('tall')
      expect.soft([beside.lines, beside.kept], 'beside the list: the lines the head\'s form goes by, and parts kept from a key or a screen reader').toEqual([0, 0])
      expect.soft(Object.entries(beside.parts).filter(([, part]) => !part?.shown).map(([name]) => name), 'parts of the band above the puzzle that are not shown, beside the list').toEqual([])
      // The page under the finger is the list still, with its head as it stood.
      expect.soft((await bandIn(page, 'app-root')).form, 'the form the list\'s own band says while the finger is down').toBe('thin')

      await letGo()
      await expectPath(page, 'birdle')
      await expect(page.locator('.page-beside'), 'the drag\'s layer').toHaveCount(0)
      await expect(page.locator('app-root app-daily-page h1')).toHaveText('Birdle')
      await rests(page)
      const stands = await bandIn(page, 'app-root')
      expect(stands.form, 'the form the band says once Birdle stands').toBe('tall')
      expect(Object.entries(stands.parts).filter(([, part]) => !part?.shown).map(([name]) => name), 'parts of the band that are not shown once Birdle stands').toEqual([])
      // What stood beside the list is what stands: no part comes, goes or moves when the finger is let go.
      expect(beside.parts, 'the band beside the list against the band once Birdle stands: each part shown, and its box from the page\'s left edge').toEqual(stands.parts)
    })
  }
})

// ---- With the rules question page ----

test('with the rules question page the doors are three: the thin head holds the name alone, and the bird and the doors stay the band\'s', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the head has two forms from 1024px of window: the desktop project')
  test.skip(!RULES_PAGE, 'the site has no rules question page (src/app/store/rules-page.ts): the thin head has the bird and the doors, which the tests above hold')
  await open(page)
  await scrollTo(page, 40)
  await standsThin(page)
  // A little way down the band is still in the window: its name is the row's now, and its bird and its three doors are its own.
  await expect(nameIn(band(page))).toBeHidden()
  await expect(birdIn(band(page))).toBeVisible()
  await expect(doorsIn(band(page)).getByRole('link')).toHaveCount(3)
  expect(await band(page).locator('[inert]').count(), 'parts of the band that take no key').toBe(1)
  await expect(row(page).getByRole('navigation')).toHaveCount(0)
  await expect(row(page).locator('.bird')).toHaveCount(0)
  // One door to the rules question page, which opens that page: a second one would open it twice.
  await expect(page.locator('app-ruling-finder-link')).toHaveCount(1)
  await expect(page.locator('app-daily-link')).toHaveCount(1)

  await scrollTo(page, 600)
  await standsThin(page)
  const whole = await box(row(page))
  const name = await box(nameIn(row(page)).locator('.wordmark'))
  expect(inside(name, whole) && apart(name, await box(pill(page))), 'the name is inside the row and clear of the field').toBe(true)
  await expect(doorsIn(page.locator('body')), 'one navigation in the page').toHaveCount(1)
  await nameIn(row(page)).click()
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)
  await standsTall(page)
})
