import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Locator, Page } from '@playwright/test'
import { PNG } from 'pngjs'
import { RULES_PAGE } from '../src/app/store/rules-page'
import { contrast, onPictures, paintedTexts } from './contrast'
import { counted, leave } from './count-stand-in'
import { ZONE, answerOf, at, atRest, birdleDoor, cardsDoor, guess, guessBox, helpSheet, openDaily, reveal, rows, stored, wrongGuesses } from './daily'
import { test, expect, expectPath, searchBox, tiles, firstPage } from './fixtures'
import { holdBack } from './page-watch'

// Birdle in the site's look (src/app/daily, and the shell in src/app/app.component.html).
//
// The band that begins the list's page begins the puzzle's page too. The shell draws it once, above
// either, and its doors are the way between the two (on a touch screen a finger's drag across the
// page is a second way, which is a door: swipe-birdle.spec.ts): on the puzzle its door "Birdle" says that it is the
// page a visitor is on, and its door "Cards" leads to the list. The puzzle's page has no link to the
// list of its own, and no page of the site has the large name, the room over it or the painted
// flycatcher that stood above the puzzle before.
//
// What is held here: the band above the puzzle against the band above the list, door for door; the
// way from the puzzle to the list and back, with the game as it was left; that the band and the
// puzzle fill the window, so that the footer begins at the window's foot or under it; the page the
// puzzle's address is served with, under a block as tall as the band, before the stylesheet is
// there and after; a phone's widths; what the count is told of the band's link and doors; the
// keyboard; the page's landmarks; how every text of the page and of its sheets stands out from its
// ground, the tiles' five states among them; and the band in two other languages.
//
// e2e/look-band.spec.ts holds the band itself on the list, e2e/daily.spec.ts the game, and that
// every control of the puzzle's page, the band's among them, takes its own taps.

test.use(ZONE)

const SITE = process.env.E2E_SITE || 'dist/wingsearch'
/** From this width of window the band holds the site's name, a link to the list. */
const NAME_FROM = 1024
const NAME = answerOf()['Common name']

const band = (page: Page) => page.locator('app-site-band header.band')
const home = (page: Page) => page.locator('app-site-band a.home')
const nav = (page: Page) => page.getByRole('navigation', { name: 'Parts of the site' })
const wide = (page: Page) => page.viewportSize().width

/** The page has drawn what the last press or key changed. */
const drawn = (page: Page) => page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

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

/** A newcomer is shown how to play: the sheet is closed, as a visitor closes it. */
async function closeHelp(page: Page) {
  await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
  if (await helpSheet(page).evaluate((sheet: HTMLDialogElement) => sheet.open))
    await helpSheet(page).getByRole('button', { name: 'Start guessing' }).click()
  await expect(helpSheet(page)).toBeHidden()
}

/**
 * The band as it is drawn: where it begins and ends, each door with its words, its box, whether it
 * says that it is the page a visitor is on and what it is filled and written in, the pill the
 * doors stand in, the logo's bird and the link with the site's name, where that is drawn.
 */
const bandAsDrawn = (page: Page) => page.evaluate(() => {
  const round = (value: number) => Math.round(value * 10) / 10
  const boxOf = (element: Element | null) => {
    const box = element?.getBoundingClientRect()
    return box && box.width ? { x: round(box.left), y: round(box.top), width: round(box.width), height: round(box.height) } : null
  }
  const whole = document.querySelector('app-site-band header.band').getBoundingClientRect()
  return {
    top: round(whole.top), left: round(whole.left), width: round(whole.width), height: round(whole.height),
    bands: document.querySelectorAll('app-site-band').length,
    banners: document.querySelectorAll('header.band, [role=banner]').length,
    navigations: document.querySelectorAll('app-site-band nav').length,
    doors: Array.from(document.querySelectorAll<HTMLElement>('app-site-band nav.doors a'), door => {
      // What a screen reader is told of the door: its words without what is kept from one.
      const told = door.cloneNode(true) as HTMLElement
      told.querySelectorAll('[aria-hidden="true"]').forEach(kept => kept.remove())
      const style = getComputedStyle(door)
      return {
        words: told.textContent.trim().replace(/\s+/g, ' '), box: boxOf(door), current: door.getAttribute('aria-current'),
        fill: style.backgroundColor, ink: style.color, weight: style.fontWeight,
      }
    }),
    pill: boxOf(document.querySelector('app-site-band nav.doors')),
    bird: boxOf(document.querySelector('app-site-band .logobird .bird')),
    home: boxOf(document.querySelector('app-site-band a.home')),
  }
})

const SIZES: [number, number, boolean][] = [[1280, 800, false], [850, 900, false], [390, 844, true], [320, 568, true]]

for (const [width, height, phone] of SIZES) {
  test(`at ${width}x${height} the band above Birdle is the band above the list, door for door, and Birdle's door is the one that says it is the page a visitor is on`, async (
    { page, isMobile },
  ) => {
    test.skip(isMobile !== phone, phone ? 'a phone\'s screen' : 'a window on a desk')
    await page.setViewportSize({ width, height })
    await page.clock.install({ time: at() })
    await page.goto('./')
    await expect(tiles(page).first()).toBeAttached()
    await page.evaluate(() => document.fonts.ready)
    const onList = await bandAsDrawn(page)
    // The band's element is marked, to see below that the puzzle's page has this band and not a second one.
    await page.locator('app-site-band').evaluate(element => element.setAttribute('data-seen-on', 'the list'))

    await birdleDoor(page).click()
    await expectPath(page, 'birdle')
    await closeHelp(page)
    await expect(birdleDoor(page)).toHaveAttribute('aria-current', 'page')
    await page.evaluate(() => document.fonts.ready)
    await drawn(page)
    const onPuzzle = await bandAsDrawn(page)

    // One band, the one the list had, at the window's top from side to side: the page's one header and one navigation.
    await expect(page.locator('app-site-band')).toHaveAttribute('data-seen-on', 'the list')
    expect({ bands: onPuzzle.bands, banners: onPuzzle.banners, navigations: onPuzzle.navigations }, 'above the puzzle')
      .toEqual({ bands: 1, banners: 1, navigations: 1 })
    await expect(page.getByRole('banner')).toHaveCount(1)
    await expect(nav(page)).toHaveCount(1)
    expect([onPuzzle.left, onPuzzle.top], 'where the band begins above the puzzle').toEqual([0, 0])
    expect(onPuzzle.width, 'the band, from side to side').toBeCloseTo(await page.evaluate(() => document.documentElement.clientWidth), 0)
    expect(await sideways(page), 'the puzzle\'s page scrolls sideways by').toBe(0)

    // The same doors in the same order, each where it stands above the list and as large: "Cards",
    // the rules question page's while the site has that page, and Birdle's.
    expect(onPuzzle.doors.map(door => door.words), 'the doors above the puzzle, in their order').toEqual(onList.doors.map(door => door.words))
    expect(onPuzzle.doors, 'how many doors the band has').toHaveLength(RULES_PAGE ? 3 : 2)
    expect(onPuzzle.doors[0].words).toBe('Cards')
    expect(onPuzzle.doors.at(-1).words).toMatch(/^Birdle/)
    expect(onPuzzle.doors.map(door => door.box), 'where each door stands above the puzzle, against the list').toEqual(onList.doors.map(door => door.box))
    expect(onPuzzle.pill, 'the doors\' pill').toEqual(onList.pill)
    expect(onPuzzle.bird, 'the logo\'s bird').toEqual(onList.bird)
    expect(onPuzzle.home, 'the link with the site\'s name').toEqual(onList.home)
    expect(onPuzzle.home !== null, 'whether the band holds the site\'s name').toBe(width >= NAME_FROM)
    for (const [index, door] of onPuzzle.doors.entries()) {
      expect(door.box.height, `how tall door ${index + 1} is`).toBeGreaterThanOrEqual(44)
      expect(Math.abs(door.box.width - onPuzzle.doors[0].box.width), `how much wider or narrower door ${index + 1} is than the first`).toBeLessThanOrEqual(1)
      expect(door.box.x, `door ${index + 1} begins inside the window`).toBeGreaterThanOrEqual(0)
      expect(door.box.x + door.box.width, `door ${index + 1} ends inside the window`).toBeLessThanOrEqual(width)
    }

    // One door says that it is the page a visitor is on: "Cards" above the list, Birdle's above the
    // puzzle. It is drawn as the list's is: filled, in the same ink and weight, and the other door
    // as the list's other door.
    const last = onList.doors.length - 1
    expect(onList.doors.map(door => door.current), 'above the list').toEqual(['page', ...Array<string>(last).fill(null)])
    expect(onPuzzle.doors.map(door => door.current), 'above the puzzle').toEqual([...Array<string>(last).fill(null), 'page'])
    const look = (door: typeof onList.doors[number]) => ({ fill: door.fill, ink: door.ink, weight: door.weight })
    expect(look(onPuzzle.doors[last]), 'Birdle\'s door above the puzzle, against "Cards" above the list').toEqual(look(onList.doors[0]))
    expect(look(onPuzzle.doors[0]), '"Cards" above the puzzle, against Birdle\'s door above the list').toEqual(look(onList.doors[last]))
    expect(onPuzzle.doors[last].fill, 'the door of the page is filled').not.toBe(onPuzzle.doors[0].fill)

    // Under the band is the puzzle and nothing of the list: no search row, no filters, no card.
    await expect(page.locator('app-search, app-display')).toHaveCount(0)
    await expect(tiles(page)).toHaveCount(0)
    const under = await page.evaluate(() => ({
      main: Math.round(document.querySelector('main.daily').getBoundingClientRect().top * 10) / 10,
      band: Math.round(document.querySelector('app-site-band header.band').getBoundingClientRect().bottom * 10) / 10,
    }))
    expect(under.main, 'the puzzle begins where the band ends').toBeCloseTo(under.band, 0)

    // Back: the list, under the same band, with "Cards" as the page again.
    await page.goBack()
    await expect(tiles(page).first()).toBeVisible()
    await expect(cardsDoor(page)).toHaveAttribute('aria-current', 'page')
    await expect(nav(page).locator('[aria-current]')).toHaveCount(1)
    await expect(page.locator('app-site-band')).toHaveAttribute('data-seen-on', 'the list')
    await drawn(page)
    expect((await bandAsDrawn(page)).doors.map(door => door.box), 'the doors above the list again').toEqual(onList.doors.map(door => door.box))
  })
}

test('"Cards" leads from the puzzle to the list as it was left for the puzzle, Back brings the game back as it was left, and the puzzle\'s page has no way to the list of its own', async (
  { page },
) => {
  // From a list that was searched, by Birdle's door.
  await page.clock.install({ time: at() })
  await page.goto('./?find=heron')
  await expect(tiles(page).first()).toBeVisible()
  const listed = await tiles(page).locator('.title').allTextContents()
  await birdleDoor(page).click()
  await expectPath(page, 'birdle')
  await closeHelp(page)

  // A game with two guesses. (A name that is typed and not guessed is not kept across the way to
  // the list and back, as it was not before the band was that way: no test holds it.)
  const guessed = wrongGuesses(2)
  for (const name of guessed) await guess(page, name)
  await atRest(page)
  const game = { rows: await rows(page).locator('.name').allTextContents(), kept: await stored(page) }
  expect(game.rows.map(name => name.trim()), 'the newest guess first').toEqual([...guessed].reverse())
  const entries = await page.evaluate(() => history.length)

  // The puzzle's page has no link of its own: the way to the list is the band's.
  await expect(page.locator('app-daily-page a[href]')).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'All cards', exact: true })).toHaveCount(0)
  expect(new URL(await cardsDoor(page).evaluate((door: HTMLAnchorElement) => door.href)).pathname, 'where "Cards" leads').toBe('/wingsearch/')
  await page.evaluate(() => scrollTo(0, 300))
  await cardsDoor(page).click()

  // The list as it was left for the puzzle (since December 2026; until then the plain list): at
  // the list's own address, which says the search again, with the cards it showed, at its top.
  await expect(searchBox(page)).toHaveValue('heron')
  await expectPath(page, '')
  expect(new URL(page.url()).search, 'what the address says of a search').toBe('?find=heron')
  await expect(tiles(page).locator('.title')).toHaveText(listed)
  await expect(cardsDoor(page)).toHaveAttribute('aria-current', 'page')
  await expect(page.locator('app-daily-page')).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => scrollY), 'where the list stands').toBe(0)
  expect(await page.evaluate(() => history.length), 'one entry more: the list').toBe(entries + 1)

  // Back: the game as it was left, under the band, with Birdle's door as the page.
  await page.goBack()
  await expectPath(page, 'birdle')
  await expect(rows(page)).toHaveCount(2)
  expect(await rows(page).locator('.name').allTextContents(), 'the guesses, after Back').toEqual(game.rows)
  expect(await stored(page), 'what the browser keeps of the game').toBe(game.kept)
  await expect(helpSheet(page)).toBeHidden()
  await expect(birdleDoor(page)).toHaveAttribute('aria-current', 'page')
  await expect(nav(page).locator('[aria-current]')).toHaveCount(1)

  // Back once more: the list as it was left for the puzzle.
  await page.goBack()
  await expect(tiles(page).first()).toBeVisible()
  expect(new URL(page.url()).search).toBe('?find=heron')
  await expect(searchBox(page)).toHaveValue('heron')
  expect(await tiles(page).locator('.title').allTextContents()).toEqual(listed)

  // Forward twice: the game, and the list's second entry, with the view that came back.
  await page.goForward()
  await expectPath(page, 'birdle')
  await expect(rows(page)).toHaveCount(2)
  await page.goForward()
  await expectPath(page, '')
  await expect(searchBox(page)).toHaveValue('heron')
  await expect(tiles(page).locator('.title')).toHaveText(listed)

  // Birdle's door on the puzzle is the page's own: it leaves the address and the game and brings the page to its top.
  await page.goBack()
  await expect(rows(page)).toHaveCount(2)
  const before = await page.evaluate(() => history.length)
  await page.evaluate(() => scrollTo(0, 200))
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(100)
  await birdleDoor(page).evaluate((door: HTMLElement) => door.focus({ preventScroll: true }))
  await page.keyboard.press('Enter')
  await expect.poll(() => page.evaluate(() => scrollY), 'where the puzzle stands after its own door').toBe(0)
  await drawn(page)
  await expectPath(page, 'birdle')
  await expect(rows(page)).toHaveCount(2)
  expect(await page.evaluate(() => history.length), 'the entries of the history after Birdle\'s own door').toBe(before)
})

// The large name stood above the puzzle from 850px of window, with room over it and the painted
// flycatcher behind it. None of the three is drawn on any page any more, at any width: the site's
// name is the band's.
test('no page has the site\'s large name, the room over it or the painted flycatcher, at any width', async ({ page, isMobile }) => {
  const asked: string[] = []
  page.on('request', request => { if (/flycatcher/.test(request.url())) asked.push(request.url()) })
  await page.clock.install({ time: at() })
  const widths = isMobile ? [320, 390] : [850, 1280, 1920]
  for (const [address, shown] of [['./', 'app-search'], ['birdle', 'app-daily-page'], ['card/182', '.card-page-panel']]) {
    await page.goto(address)
    await expect(page.locator(shown).first()).toBeVisible()
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 })
      await drawn(page)
      const above = await page.evaluate(() => {
        const frame = document.querySelector('.flycatcher')
        const paintings = Array.from(document.querySelectorAll<HTMLElement>('body, body *'))
          .filter(element => /flycatcher/.test(getComputedStyle(element).backgroundImage)).length
        return {
          names: document.querySelectorAll('.wingsearch-title').length,
          room: getComputedStyle(frame).paddingTop, painting: getComputedStyle(frame).backgroundImage, paintings,
          band: Math.round(document.querySelector('app-site-band header.band').getBoundingClientRect().top + scrollY),
        }
      })
      expect(above, `${address} at ${width}px`).toEqual({ names: 0, room: '0px', painting: 'none', paintings: 0, band: 0 })
    }
  }
  expect(asked, 'requests for the painted flycatcher').toEqual([])
})

// The band and the puzzle fill the window, so that the footer begins at the window's foot or under
// it and never part of the way up an empty page: while the puzzle's code is on its way, with the
// sheet a newcomer is shown, and with that sheet closed over an empty game. The height follows the
// window (the stylesheet's unit is the one that follows a phone's bars as they come and go;
// test/birdle-look.test.mjs holds the unit, a browser test has no such bars).
for (const [width, height, phone] of [[390, 844, true], [1280, 800, false], [1440, 1200, false]] as const) {
  test(`at ${width}x${height} the band and the puzzle fill the window: the footer begins at the window's foot while the puzzle's code is on its way, on a first visit and over an empty game`, async (
    { page, isMobile },
  ) => {
    test.skip(isMobile !== phone, phone ? 'a phone\'s screen' : 'a window on a desk')
    await page.setViewportSize({ width, height })
    // The puzzle's code is the one script the served page does not name: it is asked for when the address is the puzzle's.
    const named = Array.from(readFileSync(join(SITE, 'birdle.html'), 'utf8').matchAll(/(?:src|href)="([^"]+\.js)"/g), found => found[1].split('/').pop())
    expect(named.length, 'the scripts the served page names').toBeGreaterThan(0)
    const code = await holdBack(page, new RegExp(`/(?!(?:${named.map(name => name.replace(/[.]/g, '\\.')).join('|')})$)[^/]+\\.js$`))
    code.hold()
    /** Where the band begins and the footer begins and ends, with the window's height: the page at its top. */
    const filled = () => page.evaluate(() => {
      const footer = document.querySelector('app-root > footer').getBoundingClientRect()
      return {
        scrolled: scrollY, window: innerHeight, band: Math.round(document.querySelector('app-site-band header.band').getBoundingClientRect().top),
        footer: Math.round(footer.top * 10) / 10, footerIsDrawn: footer.height > 40,
        sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      }
    })
    const expectFilled = async (state: string, { exactly = false } = {}) => {
      await drawn(page)
      const now = await filled()
      expect({ scrolled: now.scrolled, band: now.band, footerIsDrawn: now.footerIsDrawn, sideways: now.sideways }, state)
        .toEqual({ scrolled: 0, band: 0, footerIsDrawn: true, sideways: 0 })
      expect(now.footer, `${state}: where the footer begins, in a window ${now.window}px tall`).toBeGreaterThanOrEqual(now.window - 0.5)
      // A page that holds less than the window is exactly as tall as the window: the footer begins at its foot.
      if (exactly) expect(now.footer, `${state}: the footer begins at the window's foot`).toBeLessThanOrEqual(now.window + 0.5)
    }

    await page.clock.install({ time: at() })
    await page.goto('birdle')
    await expect(page.locator('app-root .daily-wait')).toBeAttached()
    await expect(page.locator('app-daily-page')).toHaveCount(0)
    await expect(band(page)).toBeVisible()
    await expectFilled('while the puzzle\'s code is on its way', { exactly: true })

    code.letGo()
    await expect(helpSheet(page).getByRole('button', { name: 'Start guessing' })).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    await expectFilled('a first visit, with the sheet that says how to play')

    await helpSheet(page).getByRole('button', { name: 'Start guessing' }).click()
    await expect(helpSheet(page)).toBeHidden()
    await expect(page.locator('app-daily-page .start')).toBeVisible()
    await expectFilled('an empty game', { exactly: true })

    // The height is the window's: a window that is made lower or taller under the open page is filled as well.
    for (const tall of [height - 160, height + 120]) {
      await page.setViewportSize({ width, height: tall })
      await expect.poll(() => page.evaluate(() => innerHeight)).toBe(tall)
      await expectFilled(`an empty game, the window ${tall}px tall`)
    }
  })
}

// The page that Birdle's address is served with holds a summary until the app starts, and no band.
// In the band's place it has a block of the band's colour, as tall as the band is at that width,
// and the summary begins under it where the puzzle's head begins under the band. The block and
// its rules are written into the page itself (tools/card-pages/card-pages.mjs), so they hold
// before the stylesheet is there. The stylesheet and the app's scripts are held back here, as a
// slow connection holds them. e2e/look-band.spec.ts reads the same from the frames of a page
// that nothing holds back.
const SERVED: [number, number, boolean][] = [[1280, 800, false], [390, 844, true], [699, 800, false], [700, 800, false], [1023, 800, false], [1024, 800, false]]
for (const [width, height, phone] of SERVED) {
  test(`at ${width}x${height} the page that Birdle's address is served with has a block as tall as the band and its summary where the puzzle's head begins, before the stylesheet is there and with it`, async (
    { page, isMobile },
  ) => {
    test.skip(isMobile !== phone, phone ? 'a phone\'s screen' : 'a window on a desk')
    await page.setViewportSize({ width, height })
    const stylesheet = await holdBack(page, /\/styles[^/]*\.css$/)
    const scripts = await holdBack(page, /\.js$/)
    stylesheet.hold()
    scripts.hold()
    const round = (value: number) => Math.round(value * 10) / 10
    /** The served page as it is drawn now: whether the stylesheet is there, the block in the band's place and where the summary begins. */
    const served = () => page.evaluate(() => {
      const block = document.querySelector('app-root .band-room')
      const box = block.getBoundingClientRect()
      return {
        stylesheet: Array.from(document.styleSheets).some(sheet => /\/styles[^/]*\.css$/.test(sheet.href ?? '') && sheet.media.mediaText !== 'print'),
        block: [box.left, box.top, box.width, box.bottom], colour: getComputedStyle(block).backgroundColor, hidden: block.getAttribute('aria-hidden'),
        summary: document.querySelector('app-root .card-summary').getBoundingClientRect().top,
        names: document.querySelectorAll('.wingsearch-title').length, room: getComputedStyle(document.querySelector('.flycatcher')).paddingTop,
        clientWidth: document.documentElement.clientWidth,
      }
    })

    await page.clock.install({ time: at() })
    await page.goto('birdle', { waitUntil: 'commit' })
    await expect(page.locator('app-root .card-summary h1')).toHaveText('Birdle')
    await drawn(page)
    const before = await served()
    expect(before.stylesheet, 'whether the stylesheet is there while it is held back').toBe(false)
    stylesheet.letGo()
    await expect.poll(async () => (await served()).stylesheet, 'whether the stylesheet is there once it is let go').toBe(true)
    await drawn(page)
    const after = await served()

    // The app starts: the band and the puzzle take the place of the block and the summary.
    scripts.letGo()
    await closeHelp(page)
    await page.evaluate(() => document.fonts.ready)
    await drawn(page)
    await expect(page.locator('app-root .card-summary, app-root .band-room')).toHaveCount(0)
    // Measured from the page's top: where a mouse is the pointer the guess field takes the keyboard
    // when the sheet closes, and in a window narrower than 700px the page then brings the field up.
    const puzzle = await page.evaluate(() => ({
      band: document.querySelector('app-site-band header.band').getBoundingClientRect().bottom + scrollY,
      colour: getComputedStyle(document.querySelector('app-site-band header.band')).backgroundColor,
      head: document.querySelector('main.daily .head').getBoundingClientRect().top + scrollY,
    }))

    for (const [when, page_] of [['before the stylesheet is there', before], ['with the stylesheet', after]] as const) {
      expect(page_.block.slice(0, 3).map(round), `the block begins at the window's corner and is as wide as the page, ${when}`).toEqual([0, 0, page_.clientWidth])
      expect(Math.abs(page_.block[3] - puzzle.band), `how far the block's end (${round(page_.block[3])}px) is from the band's (${round(puzzle.band)}px), ${when}`)
        .toBeLessThanOrEqual(0.5)
      expect(page_.colour, `the block's colour, ${when}`).toBe(puzzle.colour)
      expect(page_.hidden, 'the block is kept from a screen reader').toBe('true')
      expect(Math.abs(page_.summary - puzzle.head), `how far the summary's top (${round(page_.summary)}px) is from the top of the puzzle's head (${round(puzzle.head)}px), ${when}`)
        .toBeLessThanOrEqual(0.5)
      expect({ names: page_.names, room: page_.room }, `the large name and the room over it, ${when}`).toEqual({ names: 0, room: '0px' })
    }
  })
}

// A phone: at 390 and 320px nothing of the page reaches past the window's sides, with an empty
// game, with three guesses and solved, and with three guesses the count and the two buttons under
// the field are one row. (e2e/daily.spec.ts holds the tiles' own widths from 320 to
// 390px with the widest of everything a tile prints, and the guess box above a phone's keyboard.)
for (const [width, height] of [[390, 844], [320, 568]] as const) {
  test(`at ${width}x${height} the band, the head, the guess field with its button and what the tiles say are whole in the window, and nothing scrolls sideways`, async (
    { page, isMobile },
  ) => {
    test.skip(!isMobile, 'a phone\'s screen')
    await page.setViewportSize({ width, height })
    const PARTS = ['app-site-band nav.doors', 'app-site-band nav.doors a', 'app-daily-page .head h1', 'app-daily-page .head .what', 'app-daily-page .head .number',
      'app-daily-page .tools button', 'app-daily-page .guess .field', '#daily-guess', 'app-daily-page .guess .go', 'app-daily-page .moves > *',
      'app-daily-page .start', 'app-daily-page .guesses', 'app-daily-row', 'app-daily-tile', 'app-daily-page section.legend', 'app-daily-legend li',
      'app-daily-reveal .card', 'app-daily-reveal button']
    /** The parts that are drawn and reach past a side of the window, each by its selector and where it lies. */
    const past = (state: string) => page.evaluate(([parts, state]) => {
      const looked: string[] = []
      const faults: string[] = []
      for (const selector of parts as string[]) {
        for (const part of document.querySelectorAll(selector)) {
          const box = part.getBoundingClientRect()
          if (!box.width || !box.height) continue
          looked.push(selector)
          if (box.left < -0.5 || box.right > document.documentElement.clientWidth + 0.5)
            faults.push(`${state}: ${selector} lies from ${Math.round(box.left)} to ${Math.round(box.right)}px`)
        }
      }
      return { looked: [...new Set(looked)], faults }
    }, [PARTS, state] as const)
    const whole = async (state: string, wanted: string[]) => {
      await atRest(page)
      const found = await past(state)
      expect(found.faults).toEqual([])
      for (const selector of wanted) expect(found.looked, `${state}: what was looked at`).toContain(selector)
      expect(await sideways(page), `${state}: the page scrolls sideways by`).toBe(0)
      // A field of 16px and more: a smaller one makes a phone zoom the page when it takes the focus.
      if (wanted.includes('#daily-guess')) expect(parseFloat(await guessBox(page).evaluate(field => getComputedStyle(field).fontSize)), 'the type of the guess field').toBeGreaterThanOrEqual(16)
    }

    await openDaily(page)
    await page.evaluate(() => document.fonts.ready)
    const EMPTY = ['app-site-band nav.doors a', 'app-daily-page .head h1', 'app-daily-page .tools button', 'app-daily-page .guess .field', '#daily-guess',
      'app-daily-page .guess .go', 'app-daily-page .start', 'app-daily-page section.legend', 'app-daily-legend li']
    await whole('an empty game', EMPTY)
    // The button of the field is a finger's size, and so are the head's two.
    for (const button of ['app-daily-page .guess .go', 'app-daily-page .open-help', 'app-daily-page .open-stats']) {
      const box = await page.locator(button).boundingBox()
      expect(Math.min(box.width, box.height), `${button}, its shorter side`).toBeGreaterThanOrEqual(44)
    }

    for (const name of wrongGuesses(3)) await guess(page, name)
    await page.evaluate(() => scrollTo(0, 0))
    await whole('three guesses', [...EMPTY.filter(part => part !== 'app-daily-page .start'), 'app-daily-page .guesses', 'app-daily-row', 'app-daily-tile'])
    // The count, the hint's button and "Give up" are one row under the field: the guess box stays at
    // the window's top, and a second row of buttons there is a tenth of a small screen. Each button is a finger's height.
    const under = await page.locator('app-daily-page .guess .moves > *').evaluateAll(parts => parts.map(part => {
      const box = part.getBoundingClientRect()
      return { is: part.className || part.tagName, button: part.tagName === 'BUTTON', middle: box.top + box.height / 2, top: box.top, bottom: box.bottom, tall: box.height }
    }))
    expect(under.filter(part => part.button).length, 'the hint\'s button and "Give up"').toBe(2)
    const [above, below] = [Math.max(...under.map(part => part.top)), Math.min(...under.map(part => part.bottom))]
    for (const part of under) {
      expect(part.middle > above && part.middle < below, `"${part.is}" stands in the one row under the field (${JSON.stringify(under)})`).toBe(true)
      if (part.button) expect(part.tall, `how tall "${part.is}" is`).toBeGreaterThanOrEqual(44)
    }

    await guess(page, NAME)
    await expect(reveal(page).locator('.result')).toHaveText('Solved in 4!')
    await page.evaluate(() => scrollTo(0, 0))
    await whole('solved', ['app-site-band nav.doors a', 'app-daily-page .head h1', 'app-daily-reveal .card', 'app-daily-reveal button', 'app-daily-row', 'app-daily-tile'])
  })
}

// The count without cookies is told a press on the band's link and doors by the names it always
// had for these ways: `birdle-link` for Birdle's door wherever it is pressed, `birdle-to-list` for
// the way from the puzzle to the list, which is the door "Cards" now, `cards-link` for that door on
// the list, and `home-link` for the link with the site's name. Each once for a page load, and
// nothing while the band is drawn. Under the site's published name, where alone anything is
// counted, with the counter answered by a stand-in. (At a local address, which is where every
// other test of this file shows the build, nothing is sent at all: a request that leaves the site
// fails its test.)
test('the count is told nothing while the band is drawn above the puzzle, and each of the band\'s four names once: Birdle\'s door, "Cards" on the puzzle and on the list, and the site\'s name', async (
  { browser, baseURL },
) => {
  const told = await counted(browser, baseURL, { more: ZONE })
  const { page } = told
  const soon = { timeout: 15_000, intervals: [200] }
  await page.clock.install({ time: at() })
  await page.goto('birdle')
  await closeHelp(page)
  // What a page load says by itself has left: the visit, Birdle's own line and the language. No control's name is among it.
  await expect.poll(told.languages, soon).toEqual(['language-shown-en'])
  await expect.poll(() => told.plain().map(said => said.replace(/^\S+ /, '')), soon).toEqual(['p=/', 'p=/birdle'])
  expect(told.controls(), 'the names of controls while the band is drawn').toEqual([])
  expect(told.views(), 'Birdle is no screen of the count\'s').toEqual([])

  // A game's names are what they were: a guess by its number and by whether it solved the puzzle.
  await guess(page, wrongGuesses(1)[0])
  await expect.poll(() => told.plain().map(said => said.replace(/^\S+ /, '')), soon).toEqual(['p=/', 'p=/birdle', 'p=birdle-try-1-unsuccessful e=true'])

  const said: string[] = []
  // Birdle's door, on the puzzle.
  await birdleDoor(page).click()
  said.push('birdle-link')
  await expect.poll(told.controls, soon).toEqual(said)
  // "Cards" on the puzzle: the way to the list.
  await cardsDoor(page).click()
  await expect(tiles(page)).toHaveCount(firstPage(page))
  said.push('birdle-to-list')
  await expect.poll(told.controls, soon).toEqual(said)
  await expect.poll(told.views, soon).toEqual(['view-list'])
  // "Cards" on the list.
  await cardsDoor(page).click()
  said.push('cards-link')
  await expect.poll(told.controls, soon).toEqual(said)
  // Birdle's door on the list says nothing a second time, and leads to the game as it was left.
  await birdleDoor(page).click()
  await expect(rows(page)).toHaveCount(1)
  // The link with the site's name, where the band holds it: from the puzzle it leads to the list.
  if (wide(page) >= NAME_FROM) {
    await home(page).click()
    await expect(tiles(page)).toHaveCount(firstPage(page))
    said.push('home-link')
    await expect.poll(told.controls, soon).toEqual(said)
    await birdleDoor(page).click()
    await expect(rows(page)).toHaveCount(1)
  }
  // Every one of them a second time: nothing more.
  await birdleDoor(page).click()
  await cardsDoor(page).click()
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await cardsDoor(page).click()
  await page.waitForTimeout(1500)
  expect(told.controls(), 'each name once').toEqual(said)
  expect(told.members(), 'no name says which one: a door has no family').toEqual([])
  expect(told.views(), 'the list is one screen, counted once').toEqual(['view-list'])
  expect(told.cards(), 'no card is told').toEqual([])
  await leave(told)
})

test('Tab goes through the band, the puzzle\'s head and on to the guess field in the order of the screen, each link and button with the ring of the look and the field with no line of its own, and a newcomer\'s sheet has the keyboard as before', async (
  { page, isMobile },
) => {
  // A first visit: the sheet that says how to play has the keyboard, on its one button, and gives it up when it closes.
  await openDaily(page, at(), { keepHelp: true })
  await expect(helpSheet(page).getByRole('button', { name: 'Start guessing' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(helpSheet(page)).toBeHidden()
  // With a mouse the page puts the keyboard in the guess field itself; on a touch screen it does not,
  // because that would bring a phone's keyboard up over half the page.
  if (!isMobile) await expect(guessBox(page)).toBeFocused()
  // One guess, so that the page loads again without the sheet. The keyboard is then put at the
  // page's start, by a press on the band's own corner, which is no control: Tab goes on from where
  // the last press was. (With a mouse the page hands the keyboard to the guess field when it
  // opens, from where Tab would go on down the page.)
  await guess(page, wrongGuesses(1)[0])
  await page.reload()
  await expect(rows(page)).toHaveCount(1)
  await expect(helpSheet(page)).toBeHidden()
  await page.evaluate(() => document.fonts.ready)
  if (!isMobile) await expect(guessBox(page)).toBeFocused()
  await page.evaluate(() => scrollTo(0, 0))
  await page.mouse.click(2, 2)
  await expect.poll(() => page.evaluate(() => document.activeElement === document.body), 'the keyboard is on nothing').toBe(true)

  // The page's landmarks: one header, which is the band, one navigation in it, one main, which is the puzzle, and one heading of the first rank.
  await expect(page.getByRole('banner')).toHaveCount(1)
  await expect(page.getByRole('navigation')).toHaveCount(1)
  await expect(nav(page)).toHaveCount(1)
  await expect(page.getByRole('main')).toHaveCount(1)
  await expect(page.locator('main')).toHaveCount(1)
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Birdle')
  expect(await page.evaluate(() => document.querySelector('app-site-band').compareDocumentPosition(document.querySelector('main')) & Node.DOCUMENT_POSITION_FOLLOWING),
    'the band comes before the puzzle in the page').toBeTruthy()

  const ring = rgbOf(await token(page, '--ws-focus'))
  const HOME = 'Wingsearch, unofficial fan site: all cards'
  const stops = [...(wide(page) >= NAME_FROM ? [HOME] : []), 'Cards', ...(RULES_PAGE ? ['rules'] : []), 'Birdle', 'How to play', 'Results', 'Name a bird']
  const tops: number[] = []
  for (const stop of stops) {
    await page.keyboard.press('Tab')
    const on = await page.evaluate(() => {
      const element = document.activeElement as HTMLElement
      const style = getComputedStyle(element)
      const told = element.cloneNode(true) as HTMLElement
      told.querySelectorAll('[aria-hidden="true"]').forEach(kept => kept.remove())
      const label = element.id && document.querySelector(`label[for="${element.id}"]`)
      return {
        name: element.getAttribute('aria-label') || (label ? label.textContent.trim() : told.textContent.trim().replace(/\s+/g, ' ')),
        inBand: !!element.closest('app-site-band'), inPuzzle: !!element.closest('app-daily-page'), shown: element.matches(':focus-visible'),
        ring: [style.outlineStyle, style.outlineWidth, style.outlineOffset], colour: style.outlineColor,
        top: element.getBoundingClientRect().top + scrollY, tall: element.getBoundingClientRect().height,
      }
    })
    if (stop === 'rules') expect(on.name, 'the door of the rules question page').toMatch(/^Rules question\?/)
    else if (stop === 'Birdle') expect(on.name, 'Birdle\'s door').toMatch(/^Birdle/)
    else expect(on.name).toBe(stop)
    const field = stop === 'Name a bird'
    const ofBand = stops.indexOf(stop) < stops.indexOf('How to play')
    expect({ inBand: on.inBand, inPuzzle: on.inPuzzle }, `where "${stop}" stands`).toEqual({ inBand: ofBand, inPuzzle: !ofBand })
    expect(on.shown, `the keyboard shows on "${stop}"`).toBe(true)
    // The field draws no line of its own: its bar shows the keyboard, which the next test holds.
    if (field) expect(on.ring[0], 'the guess field\'s own outline').toBe('none')
    else {
      expect(on.ring, `the ring on "${stop}"`).toEqual(['solid', '3px', '2px'])
      expect(rgbOf(on.colour), `the ring's colour on "${stop}"`).toEqual(ring)
    }
    expect(on.tall, `how tall "${stop}" is`).toBeGreaterThanOrEqual(44)
    tops.push(on.top)
  }
  // The order of the screen: the band's stops, then the head's, then the field, none above the one before it by more than a row's slack.
  const bandEnds = await band(page).evaluate(header => header.getBoundingClientRect().bottom + scrollY)
  stops.forEach((stop, index) => {
    if (index < stops.indexOf('How to play')) expect(tops[index], `"${stop}" is in the band`).toBeLessThan(bandEnds)
    else expect(tops[index], `"${stop}" is under the band`).toBeGreaterThanOrEqual(bandEnds)
  })
  expect(tops.at(-1), 'the guess field is under the head\'s buttons').toBeGreaterThan(tops.at(-2))
  // The ring stands out from the page's ground and from the band.
  expect(contrast(ring, rgbOf(await token(page, '--ws-ground'))), 'the ring on the page\'s ground').toBeGreaterThanOrEqual(3)
  expect(contrast(ring, rgbOf(await token(page, '--ws-band'))), 'the ring on the band').toBeGreaterThanOrEqual(3)
})

// The guess field shows where the keyboard is by its bar, and by no line inside the bar. The field
// is a pill with an edge of its own, and a ring round the input inside it was a second line within
// that edge. With the caret in the field the input has no outline; the bar's edge takes the ring's
// colour and is heavier by 2px that grow inward, so no box of the row is anywhere else and nothing
// is drawn outside the bar. It is read from the pixels as the keyboard's tests read a ring
// (e2e/filters-keyboard.spec.ts): a picture with the caret in the field and one without, and the
// pixels that differ between the two by 3 to 1 or more. Every such pixel lies in the bar's edge, on
// all four sides of it, and none further in: the field's words are where they were. A press with a
// pointer shows the same, as a text field does. The button at the field's end has a ring of its
// own when the keyboard is on it, and the bar is then as it is without the keyboard.
test('with the caret in the guess field the bar itself shows the keyboard, by a heavier edge that grows inward and no line inside it, no box of the row moves, and "Guess" has a ring of its own', async (
  { page, isMobile },
) => {
  await openDaily(page)
  await page.evaluate(() => document.fonts.ready)
  // One guess, so that the row under the field holds its count and its buttons.
  await guess(page, wrongGuesses(1)[0])
  await expect(rows(page)).toHaveCount(1)
  const bar = page.locator('app-daily-page .guess .field')
  const field = guessBox(page)
  const go = bar.locator('button.go')
  const [edge, ring, surface] = [rgbOf(await token(page, '--ws-edge')), rgbOf(await token(page, '--ws-focus')), rgbOf(await token(page, '--ws-surface'))]

  /** How the bar's edge and the field's own outline are drawn, as the browser worked them out. */
  const drawnAs = () => page.evaluate(() => {
    const [bar, field] = [getComputedStyle(document.querySelector('app-daily-page .guess .field')), getComputedStyle(document.querySelector('#daily-guess'))]
    return { edge: [bar.borderTopWidth, bar.borderRightWidth, bar.borderBottomWidth, bar.borderLeftWidth], colour: bar.borderTopColor, shadow: bar.boxShadow, outline: field.outlineStyle }
  })
  /** Where the boxes of the guess box stand in the window, to a hundredth of a pixel. */
  const boxes = () => page.evaluate(() => {
    const box = (part: Element) => { const { x, y, width, height } = part.getBoundingClientRect(); return [x, y, width, height].map(n => Math.round(n * 100) / 100) }
    const parts = ['.guess', '.guess label', '.guess .field', '#daily-guess', '.guess .go', '.guess .moves', '.guess .moves > *', '.head', 'app-daily-row']
    return parts.flatMap(selector => [...document.querySelectorAll(`app-daily-page ${selector}`)].map((part, index) => [`${selector} ${index}`, ...box(part)]))
  })

  // The caret is put in the field. In a window narrower than 700px the page then brings the guess
  // box to the window's top, so both pictures are taken after that, with the page where it is.
  await field.focus()
  await expect(field).toBeFocused()
  await drawn(page)
  const withCaret = { style: await drawnAs(), boxes: await boxes() }
  const seen = await focusDraws(page, field, bar)
  const without = { style: await drawnAs(), boxes: await boxes() }

  // No line of the field's own, with the caret in it and without.
  expect(withCaret.style.outline, 'the field\'s own outline with the caret in it').toBe('none')
  expect(without.style.outline, 'the field\'s own outline without').toBe('none')
  // The bar's edge: 3px of the look's edge colour without the keyboard, and with it the ring's colour and 2px more, inward, with no blur.
  expect(without.style.edge, 'the bar\'s edge without the keyboard').toEqual(['3px', '3px', '3px', '3px'])
  expect(rgbOf(without.style.colour), 'its colour without the keyboard').toEqual(edge)
  expect(without.style.shadow, 'no shadow without the keyboard').toBe('none')
  expect(withCaret.style.edge, 'the bar\'s edge with the caret in the field: its own width stays').toEqual(['3px', '3px', '3px', '3px'])
  expect(rgbOf(withCaret.style.colour), 'its colour with the caret in the field').toEqual(ring)
  expect(withCaret.style.shadow, 'the 2px more: inward, in the ring\'s colour, with no blur').toMatch(/^rgb\(\d+, \d+, \d+\) 0px 0px 0px 2px inset$/)
  expect(rgbOf(withCaret.style.shadow), 'the colour of the 2px more').toEqual(ring)
  // No box moved.
  expect(withCaret.boxes.map(([part]) => part), 'the boxes that were measured').toEqual(expect.arrayContaining(['.guess .field 0', '#daily-guess 0', '.guess .go 0', '.guess .moves > * 0', 'app-daily-row 0']))
  expect(withCaret.boxes, 'every box of the guess box with the caret in the field, against without').toEqual(without.boxes)

  // The pixels: the heavier edge is 3 to 1 against what was there, on every side of the bar, goes round it, and nothing else differs.
  expect(contrast(ring, surface), 'the ring\'s colour against the field\'s surface, which the heavier edge is drawn on').toBeGreaterThanOrEqual(3)
  expect(Math.min(seen.sides.left, seen.sides.right, seen.sides.above, seen.sides.below),
    `the heavier edge is two pixels deep on every side of the bar (${JSON.stringify(seen.sides)})`).toBeGreaterThanOrEqual(2)
  expect(Math.max(seen.sides.left, seen.sides.right, seen.sides.above, seen.sides.below),
    `and no deeper than its 2px and a pixel that is part edge (${JSON.stringify(seen.sides)})`).toBeLessThanOrEqual(3)
  expect(seen.strong, 'enough of it to go round the bar').toBeGreaterThanOrEqual(Math.floor(1.4 * (seen.box.width + seen.box.height)))
  expect(seen.inside, 'pixels that differ inside the bar, further in than its edge: a line round the field, or words that moved').toBe(0)
  expect(seen.outside, 'pixels that differ outside the bar: a glow, or a shadow that spreads').toBe(0)

  // A press with a pointer in the field puts the caret there, and the bar shows it in the same way.
  await field.evaluate((el: HTMLElement) => el.blur())
  await drawn(page)
  const middle = await field.boundingBox()
  if (isMobile) await page.touchscreen.tap(middle.x + middle.width / 2, middle.y + middle.height / 2)
  else await page.mouse.click(middle.x + middle.width / 2, middle.y + middle.height / 2)
  await expect(field).toBeFocused()
  await drawn(page)
  expect(await drawnAs(), 'after a press with a pointer in the field').toEqual(withCaret.style)

  // The button at the field's end. It is a button once the field lists a bird; Tab goes on to it
  // from the field. Its ring is the look's, 3px and 2px off the button, which is where the bar's
  // edge lies above, under and after the button: there the ring lies on that edge, and before the
  // button it is a line of its own on the field's surface. The bar is as it is without the keyboard.
  await page.keyboard.type(wrongGuesses(2)[1].slice(0, 3))
  await expect(go).toBeEnabled()
  await page.keyboard.press('Tab')
  await expect(go).toBeFocused()
  await drawn(page)
  const onButton = await go.evaluate(button => {
    const style = getComputedStyle(button)
    return { shown: button.matches(':focus-visible'), ring: [style.outlineStyle, style.outlineWidth, style.outlineOffset], colour: style.outlineColor }
  })
  expect(onButton.shown, 'the keyboard shows on "Guess"').toBe(true)
  expect(onButton.ring, 'the ring on "Guess"').toEqual(['solid', '3px', '2px'])
  expect(rgbOf(onButton.colour), 'its colour').toEqual(ring)
  expect(await drawnAs(), 'the bar while the keyboard is on "Guess"').toEqual(without.style)
  const around = await focusDraws(page, go, go)
  expect(around.sides.left, `the ring before the button, on the field's surface, is 3 to 1 against what was there (${JSON.stringify(around.sides)})`).toBeGreaterThanOrEqual(2)
  expect(around.strong, 'enough of it to be seen: the height of the button and more').toBeGreaterThanOrEqual(Math.floor(around.box.height))
})

// A forced-colours mode (a high-contrast theme of Windows, and any other) draws no shadow and
// gives an edge the theme's own colour, with the keyboard and without. There the heavier edge of
// the bar would not be seen, and the field's own outline is gone, so the caret alone would say
// where the keyboard is. So in such a mode, and in no other, the bar has an outline with the caret
// in the field: 2px in the colour of the edge, inside the edge, where the shadow lies otherwise.
// Read from the pixels as above: with the caret in the field the bar's edge is two pixels heavier
// on every side. One thing more differs there, the caret itself: such a mode gives the caret a
// colour of its own, so the picture cannot be taken without it as the pictures above are. It is
// one column of pixels, no taller than the field, and nothing else differs further in.
test('in a forced-colours mode the guess field\'s bar still shows the keyboard, by an outline inside its edge that no other mode has', async ({ page }) => {
  await openDaily(page)
  await page.evaluate(() => document.fonts.ready)
  const bar = page.locator('app-daily-page .guess .field')
  const field = guessBox(page)
  const go = bar.locator('button.go')
  /** The bar's outline and its edge, as the browser worked them out. */
  const outlined = () => bar.evaluate(el => {
    const style = getComputedStyle(el)
    return { style: style.outlineStyle, wide: style.outlineWidth, off: style.outlineOffset, colour: style.outlineColor, edge: style.borderTopColor, shadow: style.boxShadow }
  })

  // As the page is: no outline on the bar, with the caret in the field or without.
  expect((await outlined()).style, 'the bar\'s outline without the keyboard').toBe('none')
  await field.focus()
  await expect(field).toBeFocused()
  await drawn(page)
  expect((await outlined()).style, 'the bar\'s outline with the caret in the field, as the page is').toBe('none')

  // In a forced-colours mode.
  await page.emulateMedia({ forcedColors: 'active' })
  expect(await page.evaluate(() => matchMedia('(forced-colors: active)').matches), 'the browser is in a forced-colours mode').toBe(true)
  await drawn(page)
  const forced = await outlined()
  expect(forced.shadow, 'such a mode draws no shadow').toBe('none')
  expect([forced.style, forced.wide, forced.off], 'the bar\'s outline there: 2px, inside the 3px of the edge').toEqual(['solid', '2px', '-5px'])
  expect(forced.colour, 'its colour there is the edge\'s, so the two are one heavier edge').toBe(forced.edge)
  const seen = await focusDraws(page, field, bar)
  expect(Math.min(seen.sides.left, seen.sides.right, seen.sides.above, seen.sides.below),
    `the heavier edge is two pixels deep on every side of the bar (${JSON.stringify(seen.sides)})`).toBeGreaterThanOrEqual(2)
  expect(Math.max(seen.sides.left, seen.sides.right, seen.sides.above, seen.sides.below),
    `and no deeper than its 2px and a pixel that is part edge (${JSON.stringify(seen.sides)})`).toBeLessThanOrEqual(3)
  expect(seen.strong, 'enough of it to go round the bar').toBeGreaterThanOrEqual(Math.floor(1.4 * (seen.box.width + seen.box.height)))
  expect(seen.columns, `the pixels that differ further inside the bar stand in one column, the caret's (${seen.inside} pixels)`).toBeLessThanOrEqual(1)
  expect(seen.inside, 'and are no more than the field is tall').toBeLessThanOrEqual(Math.ceil((await field.boundingBox()).height))
  expect(seen.outside, 'pixels that differ outside the bar').toBe(0)
  expect((await outlined()).style, 'the bar\'s outline there without the keyboard').toBe('none')

  // The button at the field's end has its own ring there, and the bar has no outline then.
  await field.focus()
  await page.keyboard.type(wrongGuesses(1)[0].slice(0, 3))
  await expect(go).toBeEnabled()
  await page.keyboard.press('Tab')
  await expect(go).toBeFocused()
  await drawn(page)
  expect((await outlined()).style, 'the bar\'s outline while the keyboard is on "Guess"').toBe('none')
  expect(await go.evaluate(button => getComputedStyle(button).outlineStyle), 'the ring on "Guess" in a forced-colours mode').toBe('solid')
})

/**
 * What the keyboard's focus draws on and around the bar `around` while `target` has it: the pixels
 * that differ by 3 to 1 or more between a picture with the focus and one without, how many there
 * are, how deep they stand on each side of the bar's middle, and how many of them lie inside the
 * bar further in than its edge (6px and more from its outline, with the number of columns of
 * pixels they stand in) or outside it (a pixel and more).
 * The bar is a pill: its outline is a straight line above and below and half a circle at each end.
 * The caret is not drawn in either picture. `target` is left without the focus.
 */
async function focusDraws(page: Page, target: Locator, around: Locator) {
  const screen = page.viewportSize()
  const box = await around.boundingBox()
  const margin = 8
  const clip = { x: Math.max(0, Math.floor(box.x) - margin), y: Math.max(0, Math.floor(box.y) - margin), width: 0, height: 0 }
  clip.width = Math.min(screen.width, Math.ceil(box.x + box.width) + margin) - clip.x
  clip.height = Math.min(screen.height, Math.ceil(box.y + box.height) + margin) - clip.y
  const picture = async () => PNG.sync.read(await page.screenshot({ clip, scale: 'css', animations: 'disabled', caret: 'hide' }))

  const withFocus = await picture()
  await target.evaluate((el: HTMLElement) => el.blur())
  await drawn(page)
  const without = await picture()

  const { width, height } = withFocus
  const pixel = (shot: PNG, x: number, y: number) => [...shot.data.subarray(4 * (y * width + x), 4 * (y * width + x) + 3)]
  const differs = (x: number, y: number) => x >= 0 && y >= 0 && x < width && y < height && contrast(pixel(withFocus, x, y), pixel(without, x, y)) >= 3
  // How far inside the pill's outline the middle of a pixel lies; under 0 it is outside.
  const [left, top, radius] = [box.x - clip.x, box.y - clip.y, box.height / 2]
  const within = (x: number, y: number) => {
    const [px, py] = [x + 0.5 - left, y + 0.5 - top]
    if (px >= radius && px <= box.width - radius) return Math.min(py, box.height - py)
    return radius - Math.hypot(px - (px < radius ? radius : box.width - radius), py - radius)
  }
  let [strong, inside, outside] = [0, 0, 0]
  const columns = new Set<number>()
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!differs(x, y)) continue
      strong++
      if (within(x, y) >= 6) { inside++; columns.add(x) }
      if (within(x, y) <= -1) outside++
    }
  }
  const [midX, midY] = [Math.round(left + box.width / 2), Math.round(top + box.height / 2)]
  const deep = (from: number, to: number, at: (i: number) => boolean) => {
    let pixels = 0
    for (let i = Math.max(0, from); i < to; i++) if (at(i)) pixels++
    return pixels
  }
  const sides = {
    left: deep(0, midX, x => differs(x, midY)),
    right: deep(midX, width, x => differs(x, midY)),
    above: deep(0, midY, y => differs(midX, y)),
    below: deep(midY, height, y => differs(midX, y)),
  }
  return { strong, inside, outside, columns: columns.size, sides, box }
}

// Every text of the puzzle's page and of its three sheets stands out from its ground: 4.5 to 1,
// and 3 to 1 for large type. The tiles' five states are among them: each state's mark on its band
// and each tile's words on its face, in a row of guesses and in the list that says what the tiles
// say. A state is told by its mark and its pattern as well, never by its colour alone
// (src/app/daily/daily-tiles.ts); this holds that what is written on each colour can be read.
test('every text of the puzzle and of its sheets stands out from its ground, the marks and the words of the tiles\' five states among them', async ({ page }) => {
  /** The texts inside `root` that are under their line, or stand on a picture, as sentences. */
  const faint = async (state: string, root: string, least: number) => {
    await atRest(page)
    const texts = await paintedTexts(page, { root, mark: true })
    // A mark of a tile that is close, or has a part in common, is written on a band with stripes,
    // which is a picture: such a text is held by the pixels under it, the weakest of them.
    await onPictures(page, texts)
    // The marks of one look are numbered from nothing: they are taken off before the next part is looked at.
    await page.evaluate(() => document.querySelectorAll('[data-contrast]').forEach(marked => marked.removeAttribute('data-contrast')))
    expect(texts.length, `${state}: the texts that were read`).toBeGreaterThanOrEqual(least)
    // The face of a card follows the printed card and is not the page's text (e2e/readable-text.spec.ts says the same).
    const faults: string[] = []
    for (const text of texts.filter(text => !text.face)) {
      const ratio = text.weakest ?? text.ratio
      if (ratio === null) faults.push(`${state}: "${text.text}" (${text.where}) stands on a picture that could not be looked at`)
      else if (ratio < text.line) faults.push(`${state}: "${text.text}" (${text.where}) is ${ratio.toFixed(2)} to 1 on ${text.ground}, where ${text.line} is asked`)
    }
    return faults
  }

  await openDaily(page, at(), { keepHelp: true })
  await page.evaluate(() => document.fonts.ready)
  expect(await faint('the sheet that says how to play', 'app-daily-help dialog', 8)).toEqual([])
  await helpSheet(page).getByRole('button', { name: 'Start guessing' }).click()
  await expect(helpSheet(page)).toBeHidden()
  expect(await faint('the band above the puzzle', 'app-site-band', 2)).toEqual([])
  expect(await faint('an empty game', 'app-daily-page main', 12)).toEqual([])

  // A list of birds under the field, with the one the keyboard is on.
  await guessBox(page).fill('gre')
  await expect(page.locator('#daily-option-3')).toBeVisible()
  expect(await faint('the list of birds', 'app-daily-page .guess', 6)).toEqual([])
  await guessBox(page).fill('')

  // Three guesses, a hint and the question before giving up. The rows hold tiles of several states.
  for (const name of wrongGuesses(3)) await guess(page, name)
  await page.locator('button.hint').click()
  await expect(page.locator('.hints li')).toHaveCount(1)
  await page.locator('.give-up').click()
  await expect(page.locator('.give-no')).toBeFocused()
  expect(await faint('three guesses, a hint and the give-up question', 'app-daily-page main', 40)).toEqual([])
  await page.locator('.give-no').click()

  // Every state a tile can be in is drawn, in the rows or in the list of what the tiles say, and
  // each mark is written on its band in a colour that is 4.5 to 1 on it or more.
  const marks = await page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>('app-daily-tile .mark, app-daily-legend .mark'), mark => {
    const style = getComputedStyle(mark)
    return { mark: mark.textContent.trim(), ink: style.color, band: style.backgroundColor, classes: mark.className, tile: mark.closest('app-daily-tile')?.className ?? 'legend' }
  }))
  const kinds = new Set(marks.map(mark => mark.band))
  expect(kinds.size, 'the bands a mark is written on: the same, close or in part, and no match').toBe(3)
  for (const mark of marks) {
    expect(mark.band, `the mark "${mark.mark}" has a band of its own`).toMatch(/^rgb\(/)
    expect(contrast(rgbOf(mark.ink), rgbOf(mark.band)), `the mark "${mark.mark}" (${mark.classes}) on its band ${mark.band}`).toBeGreaterThanOrEqual(4.5)
    // A band with stripes is a tenth darker in its stripes.
    expect(contrast(rgbOf(mark.ink), rgbOf(mark.band).map(value => value * 0.9)), `the mark "${mark.mark}" (${mark.classes}) on a stripe of its band`).toBeGreaterThanOrEqual(4.5)
  }
  expect(new Set(marks.map(mark => mark.mark)).size, 'the marks that are drawn').toBeGreaterThanOrEqual(5)

  // Solved: the reveal, and the results sheet with its question.
  await guess(page, NAME)
  await expect(reveal(page).locator('.result')).toHaveText('Solved in 4!')
  expect(await faint('the solved page', 'app-daily-page main', 40)).toEqual([])
  await reveal(page).locator('button.results').click()
  await expect(page.locator('app-daily-stats dialog')).toBeVisible()
  expect(await faint('the results sheet', 'app-daily-stats dialog', 8)).toEqual([])
  await page.locator('app-daily-stats .clear').click()
  await expect(page.locator('app-daily-stats .clear-yes')).toBeVisible()
  expect(await faint('the results sheet asking', 'app-daily-stats dialog', 8)).toEqual([])
  await page.locator('app-daily-stats .clear-no').click()
  await page.locator('app-daily-stats .done').click()
  await expect(page.locator('app-daily-stats dialog')).toBeHidden()

  // The edges that say what can be pressed stand out from what is around them: 3 to 1.
  const ground = rgbOf(await token(page, '--ws-ground'))
  const surface = rgbOf(await token(page, '--ws-surface'))
  const edge = rgbOf(await token(page, '--ws-edge'))
  expect(contrast(edge, ground), 'the edge of a button and of a panel on the page\'s ground').toBeGreaterThanOrEqual(3)
  expect(contrast(edge, surface), 'the edge of a button and of a panel on a panel').toBeGreaterThanOrEqual(3)
})

// Words of another length and another script, above the puzzle as above the list
// (e2e/look-band.spec.ts): Birdle's line is German in German and Japanese in Japanese.
for (const [code, width, height] of [['de', 360, 640], ['de', 390, 844], ['ja', 360, 640], ['ja', 390, 844], ['de', 1280, 800], ['ja', 1280, 800]] as const) {
  test(`in ${code === 'de' ? 'German' : 'Japanese'} at ${width}x${height} every door of the band above the puzzle holds its words and none lies over its neighbour`, async (
    { page, context, baseURL, isMobile },
  ) => {
    test.skip(isMobile !== (width < 600), 'each size in the project that has its kind of screen')
    await context.addCookies([{ name: 'language', value: code, url: baseURL }])
    await page.setViewportSize({ width, height })
    // The sheet a newcomer is shown is closed by its button's place: the button's name is the language's
    // own where the language has the puzzle's words, and English where it has not.
    await openDaily(page, at(), { keepHelp: true })
    if (await helpSheet(page).evaluate((sheet: HTMLDialogElement) => sheet.open)) await helpSheet(page).locator('button.done').click()
    await expect(helpSheet(page)).toBeHidden()
    await expect(page.locator('html')).toHaveAttribute('lang', code)
    await drawn(page)
    await page.evaluate(() => document.fonts.ready)
    expect(await sideways(page), 'the page scrolls sideways by').toBe(0)
    await expect(birdleDoor(page)).toHaveAttribute('aria-current', 'page')
    await expect(nav(page).locator('[aria-current]')).toHaveCount(1)
    const now = await bandAsDrawn(page)
    expect(now.pill.x + now.pill.width, 'the doors end inside the window').toBeLessThanOrEqual(width)
    for (const [index, door] of now.doors.entries()) {
      expect(door.box.y, `door ${index + 1} stands in the row of the first`).toBeCloseTo(now.doors[0].box.y, 0)
      expect(door.box.height, `how tall door ${index + 1} is`).toBeGreaterThanOrEqual(44)
      if (index) expect(now.doors[index - 1].box.x + now.doors[index - 1].box.width, `door ${index} ends before door ${index + 1} begins`).toBeLessThanOrEqual(door.box.x + 0.5)
    }
    // A door's words are inside the door: the name whole, and the line after it cut where the door ends.
    const doors = nav(page).getByRole('link')
    const inside = await doors.evaluateAll(all => all.flatMap(door => {
      const room = door.getBoundingClientRect()
      return Array.from(door.querySelectorAll('.name, .about, .words'), part => part.getBoundingClientRect())
        .concat(door.children.length ? [] : [door.getBoundingClientRect()])
        .filter(words => words.width > 1 && (words.left < room.left - 0.5 || words.right > room.right + 0.5))
        .map(words => `${door.textContent.trim().slice(0, 30)}: from ${Math.round(words.left)} to ${Math.round(words.right)}, its door from ${Math.round(room.left)} to ${Math.round(room.right)}`)
    }))
    expect(inside, 'words that reach out of their door').toEqual([])
    expect(await doors.evaluateAll(all => all.filter(door => door.scrollWidth > door.clientWidth + 1).map(door => door.textContent.trim().slice(0, 30))),
      'doors whose words are wider than the door').toEqual([])
    await expect(birdleDoor(page).locator('.name')).toHaveText('Birdle')
    // The band's words are the band's: the puzzle's name, a name, is the same in every language.
    await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
    if (width >= NAME_FROM) await expect(home(page)).toBeVisible()
  })
}
