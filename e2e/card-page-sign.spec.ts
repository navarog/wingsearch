import { Page } from '@playwright/test'
import { test, expect, expectPath, searchBox, tiles } from './fixtures'
import { type Frame, type Shift, holdBack, watchThePage } from './page-watch'

// A card's page on a slow connection. The page holds what its sheet has back until the card's
// symbols and the page's fonts are here (card-page.spec.ts), so for that time a visitor has the bar
// and an empty sheet. Two things are held here about that time:
//
// - The bar has its way out, "Back", from its first frame. It is a word, which a font of the device
//   draws until the site's face is here, in a box that is as wide with either; a close icon was a
//   glyph of the icon font, one of the files that are late, so the bar stood empty, or spelt the
//   icon's name out in letters, and a page that waited could not be left.
// - A sheet that has been empty for half a second says the card's name and "Loading…", faded in
//   over the empty sheet, and tells a screen reader "Loading…" once. It takes no room and no press,
//   and goes when the page is shown. A page that is shown sooner never shows it: on an ordinary
//   connection that is every page.
//
// The page writes down what it shows frame by frame (page-watch.ts), and the files are held back
// here as a slow connection holds them. The half second is the browser's own clock, the delay of
// an animation of the stylesheet, and is read from that clock.

/** How long a sheet is empty before it says so, in milliseconds (`SAYS_SO_AFTER` in the sign's component). */
const SAYS_SO_AFTER = 500
/** How long the sign takes to come, in milliseconds: the animation of its stylesheet. */
const FADE = 400
const FONTS = /\/media\/[^/]+\.(woff2?|otf|ttf)$/
const SYMBOLS = '**/assets/icons/png/**'

const KINGFISHER = { id: 27, name: 'Belted Kingfisher' }
const MOORHEN = { id: 88, name: 'Common Moorhen' }
// The longest name a bird card has.
const LONGEST = { id: 281, name: 'Count Raggi\'s Bird-of-Paradise' }

const dialog = (page: Page) => page.getByRole('dialog')
const bar = (page: Page) => page.locator('.card-page app-card-page-bar')
const cross = (page: Page) => bar(page).getByRole('button', { name: 'Back', exact: true })
const sign = (page: Page) => page.locator('app-card-page-sign')
const heldBack = (page: Page) => page.locator('.card-page.arriving')
const frames = (page: Page) => page.evaluate(() => (window as unknown as { frames: Frame[] }).frames)
const shifts = (page: Page) => page.evaluate(() => (window as unknown as { shifts: Shift[] }).shifts)

/** The symbols and the fonts of the page, held back until let go. */
async function slowConnection(page: Page) {
  const symbols = await holdBack(page, SYMBOLS)
  const fonts = await holdBack(page, FONTS)
  return {
    hold: () => { symbols.hold(); fonts.hold() },
    letGo: () => { symbols.letGo(); fonts.letGo() },
  }
}

interface Up {
  name: string, line: string, told: string, family: string, sizes: string[],
  sign: { top: number, bottom: number, left: number, right: number },
  bar: number[][], barBottom: number, window: { width: number, height: number }, under: string, busy: string | null,
  scrolls: { sideways: number, down: number }, crossAt: { x: number, y: number, width: number, height: number },
}

/**
 * Waits until the sign is fully there, and says what the page looks like in that very frame. Asked
 * of the page frame by frame, and answered from inside it: a page gives up waiting for its files
 * after three seconds, so a look from outside can come when the sign is gone again.
 */
const signUp = (page: Page): Promise<Up> => page.waitForFunction(() => {
  const host = document.querySelector('app-card-page-sign')
  const seen = host?.querySelector<HTMLElement>('.sign')
  if (!seen || getComputedStyle(seen).opacity !== '1') return null
  const rect = (el: Element) => el.getBoundingClientRect()
  const at = rect(seen)
  const card = document.querySelector('.card-page')
  const bar = card.querySelector('app-card-page-bar')
  const hit = document.elementFromPoint(at.left + at.width / 2, at.top + at.height / 2)
  const cross = rect(bar.querySelector('button.back'))
  return {
    name: seen.querySelector('.sign-name').textContent,
    line: seen.querySelector('.sign-line').textContent,
    told: host.querySelector('[role="status"]').textContent,
    family: getComputedStyle(seen).fontFamily,
    sizes: [getComputedStyle(seen.querySelector('.sign-name')).fontSize, getComputedStyle(seen.querySelector('.sign-line')).fontSize],
    sign: { top: at.top, bottom: at.bottom, left: at.left, right: at.right },
    bar: Array.from(bar.children).map(child => [rect(child).left, rect(child).right, rect(child).top, rect(child).bottom]),
    barBottom: rect(bar).bottom,
    window: { width: innerWidth, height: innerHeight },
    under: hit ? `${hit.tagName.toLowerCase()}.${hit.className}` : 'nothing',
    busy: card.querySelector('.sheet').getAttribute('aria-busy'),
    scrolls: { sideways: card.scrollWidth - card.clientWidth, down: card.scrollHeight - card.clientHeight },
    crossAt: { x: cross.x, y: cross.y, width: cross.width, height: cross.height },
  }
}).then(found => found.jsonValue() as Promise<Up>)

const barPlaces = (page: Page) => bar(page).evaluate(el => Array.from(el.children).map(child => {
  const rect = child.getBoundingClientRect()
  return [rect.left, rect.right, rect.top, rect.bottom]
}))

/** What the frames of one load say of "Back" and the sign. */
function read(all: Frame[]) {
  const first = all.findIndex(frame => frame.shown)
  const held = first < 0 ? all : all.slice(0, first)
  const seen = all.filter(frame => frame.sign > 0)
  const said = all.map(frame => frame.told)
  // The first frame in which the page can be seen. It is in the document a frame or two before:
  // a dialog fades in, and in the frame it is made in it is not seen at all.
  const inSight = all.find(frame => frame.barSeen > 0)
  return {
    /** Frames in which the bar had no "Back". */
    withoutCross: all.filter(frame => !frame.control).map(frame => Math.round(frame.after)),
    /** For how long the sheet was empty in sight: from the first frame the page is seen in to the first with its content. */
    emptyFor: first < 0 || !inSight ? Infinity : all[first].clock - inSight.clock,
    held,
    seen,
    /**
     * Frames in which the sign was seen sooner than half a second after the page was first seen, by
     * the browser's clock, each with how long after. A sign cannot be seen before the page is.
     */
    soon: seen.filter(frame => !inSight || frame.clock - inSight.clock < SAYS_SO_AFTER - 1)
      .map(frame => inSight ? Math.round(frame.clock - inSight.clock) : -1),
    /** Frames in which the sign was seen before its clock had run half a second. */
    early: seen.filter(frame => !(frame.signClock > SAYS_SO_AFTER)).map(frame => Math.round(frame.after)),
    /** Frames in which the sign was not whole though its clock had run the half second and the fade. */
    late: held.filter(frame => frame.signClock >= SAYS_SO_AFTER + FADE && frame.sign < 1).map(frame => Math.round(frame.after)),
    /** How often the status line changed what it says, and what it said. */
    told: said.filter((text, i) => text !== (i ? said[i - 1] : '')),
    /** Frames in which the line had words before the sign had begun to show. */
    toldEarly: all.filter(frame => frame.told && !(frame.signClock >= SAYS_SO_AFTER)).map(frame => Math.round(frame.after)),
    /** Frames in which the sheet's content and the sign were both there. */
    both: all.filter(frame => frame.shown && (frame.sign > 0 || frame.told)).map(frame => Math.round(frame.after)),
  }
}

test('a page whose files are late has "Back" in its bar from the first frame, and after half a second says the card\'s name and "Loading…"',
  async ({ page }) => {
    await page.addInitScript(watchThePage)
    const connection = await slowConnection(page)
    connection.hold()
    await page.goto(`card/${KINGFISHER.id}`, { waitUntil: 'commit' })
    const up = await signUp(page)

    // What the sign says, to the eye and to a screen reader, and that the page is still held back.
    expect(up.name).toBe(KINGFISHER.name)
    expect(up.line).toBe('Loading…')
    expect(up.told).toBe('Loading…')
    expect(up.busy).toBe('true')
    // Set in a font of the device: the page's own faces are among what is late.
    expect(up.family).toBe('system-ui, sans-serif')
    expect(up.sizes.map(parseFloat).every(size => size >= 15), `the sign's letters, ${up.sizes}`).toBe(true)
    // Over the empty sheet, inside the window, under the bar; and no part of what scrolls.
    expect(up.sign.top).toBeGreaterThan(up.barBottom)
    expect(up.sign.bottom).toBeLessThan(up.window.height)
    expect(up.sign.left).toBeGreaterThanOrEqual(0)
    expect(up.sign.right).toBeLessThanOrEqual(up.window.width)
    expect(up.scrolls.sideways).toBe(0)
    // A press where the sign is goes to the page under it.
    expect(up.under).not.toContain('sign')
    expect(up.under).toMatch(/card-page|sheet/)

    connection.letGo()
    await expect(heldBack(page)).toHaveCount(0)
    await expect(sign(page)).toHaveCount(0)
    await expect(page.locator('.card-page .sheet .card-content')).toBeVisible()
    await expect(dialog(page)).toHaveAccessibleName(KINGFISHER.name)
    // Nothing of the bar has moved for the page's coming, and the browser reports no move in the page.
    expect(await barPlaces(page), 'where the bar\'s parts are once the page is shown').toEqual(up.bar)
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
    expect((await shifts(page)).filter(shift => shift.inPage), 'layout shifts inside the page').toEqual([])

    const load = read(await frames(page))
    expect(load.held.length, 'frames in which the sheet was empty').toBeGreaterThan(10)
    expect(load.withoutCross, 'frames in which the bar had no "Back", by when they came').toEqual([])
    // The half second is counted from the first frame in which the page can be seen, not from the
    // frame before it, in which the page is put into the document: how long the browser takes to
    // draw that one is the device's, and on a slow one the sign came a tenth of a second after the bar.
    expect(load.soon, 'frames with the sign sooner than half a second after the page was first seen, by how long after').toEqual([])
    expect(load.held[0].sign).toBe(0)
    expect(load.held[0].signClock, 'the sign\'s clock in the frame the page is put into the document').toBeNull()
    expect(load.early, 'frames in which the sign was seen before its half second, by when they came').toEqual([])
    expect(load.late, 'frames in which the sign was not whole after its fade, by when they came').toEqual([])
    expect(load.seen.length, 'frames in which the sign was seen').toBeGreaterThan(5)
    // Told once, and only from when the sign had begun to show; gone with the sign.
    expect(load.told).toEqual(['Loading…', ''])
    expect(load.toldEarly, 'frames in which the line had words before the sign showed').toEqual([])
    expect(load.both, 'frames with the page\'s content and the sign').toEqual([])
  })

// The second card of a visit, reached by a ruling's link in the page that is open: the page is not
// closed for it, the sheet is emptied and held back anew, and the sign is the next card's.
test('an open page that moves to a card whose symbols are late has "Back" all the while, and the next card\'s sign', async ({
  page,
}) => {
  await page.goto(`card/${KINGFISHER.id}`)
  await expect(heldBack(page)).toHaveCount(0)
  await expect(dialog(page)).toHaveAccessibleName(KINGFISHER.name)
  await page.waitForLoadState('networkidle')
  // The symbols the next card has and the first has not are late.
  const symbols = await holdBack(page, SYMBOLS)
  symbols.hold()
  // With the focus on "Back". The link is followed without a press on it, which would take the focus.
  await cross(page).focus()
  await dialog(page).locator(`[applink="/card/${MOORHEN.id}"]`).first().dispatchEvent('click')

  const up = await signUp(page)
  expect(up.name).toBe(MOORHEN.name)
  expect(up.told).toBe('Loading…')
  await expect(cross(page)).toBeVisible()
  // "Back" is not held back with the sheet, so the focus it has stays with it.
  await expect(cross(page)).toBeFocused()
  symbols.letGo()
  await expect(heldBack(page)).toHaveCount(0)
  await expect(sign(page)).toHaveCount(0)
  await expectPath(page, `card/${MOORHEN.id}`)
  await expect(cross(page)).toBeFocused()
  expect(await barPlaces(page)).toEqual(up.bar)
})

// The point of "Back" being there at once: a page that waits can be left. The sign lies over the
// page and must not be in the way of that.
for (const way of ['"Back"', 'Escape'] as const) {
  test(`a page that waits can be left by ${way} while its sign is up`, async ({ page, isMobile }) => {
    const connection = await slowConnection(page)
    await page.goto('./')
    await expect(tiles(page).first()).toBeVisible()
    await page.waitForLoadState('networkidle')
    // The first card of a visit asks for a face the list has not: with the fonts held, it waits.
    connection.hold()
    await tiles(page).first().locator('mat-card').click()
    const up = await signUp(page)
    await expect(heldBack(page)).toHaveCount(1)

    if (way === 'Escape') await page.keyboard.press('Escape')
    else {
      const at = { x: up.crossAt.x + up.crossAt.width / 2, y: up.crossAt.y + up.crossAt.height / 2 }
      if (isMobile) await page.touchscreen.tap(at.x, at.y)
      else await page.mouse.click(at.x, at.y)
    }
    await expect(dialog(page)).toHaveCount(0)
    await expectPath(page, '')
    await expect(sign(page)).toHaveCount(0)
    await expect(tiles(page).first().locator('mat-card')).toBeFocused()
    connection.letGo()
  })
}

// Nothing is held back here: the files come as the local server sends them. A page that is shown
// within the half second must show no sign and tell nothing, and the bar has "Back" in every
// frame. How long a page takes is the machine's, so a load that took longer is not held to the
// first (it is held to the rule of the test above: no sign before the half second), and at least
// one of the loads has to have been an ordinary one.
test('a page that is shown within half a second shows no sign and tells a screen reader nothing', async ({ page }) => {
  await page.addInitScript(watchThePage)
  const loads: ReturnType<typeof read>[] = []
  const done = async (card: { name: string }) => {
    await expect(heldBack(page)).toHaveCount(0)
    await expect(dialog(page)).toHaveAccessibleName(card.name)
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
    loads.push(read(await frames(page)))
  }

  // By the card's address, three times: each is a load of the whole site.
  for (const card of [KINGFISHER, MOORHEN, KINGFISHER]) {
    await page.goto(`card/${card.id}`)
    await done(card)
  }
  // And from the list, where the files of the list are here already.
  await page.goto('./')
  await searchBox(page).fill(KINGFISHER.name)
  const tile = tiles(page).filter({ has: page.locator('.title', { hasText: KINGFISHER.name }) }).locator('mat-card')
  await expect(tile).toBeVisible()
  await page.waitForLoadState('networkidle')
  await tile.click()
  await done(KINGFISHER)

  const ordinary = loads.filter(load => load.emptyFor < SAYS_SO_AFTER)
  expect(ordinary.length, `loads that were shown within half a second, of ${loads.map(load => Math.round(load.emptyFor))} ms`)
    .toBeGreaterThan(0)
  for (const load of ordinary) {
    expect(load.seen.map(frame => Math.round(frame.after)), 'frames in which the sign was seen').toEqual([])
    expect(load.told, 'what the status line said').toEqual([])
  }
  for (const load of loads) {
    expect(load.withoutCross, 'frames in which the bar had no "Back"').toEqual([])
    expect(load.soon, 'frames with the sign sooner than half a second after the page was first seen').toEqual([])
    expect(load.early, 'frames in which the sign was seen before its half second').toEqual([])
    expect(load.toldEarly, 'frames in which the line had words before the sign showed').toEqual([])
    expect(load.both, 'frames with the page\'s content and the sign').toEqual([])
  }
})

test('for a visitor who asked for less motion the sign does not fade: it is there when the half second is over', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(watchThePage)
  const connection = await slowConnection(page)
  connection.hold()
  await page.goto(`card/${KINGFISHER.id}`, { waitUntil: 'commit' })
  await signUp(page)
  const timing = await sign(page).locator('.sign').evaluate(el => {
    const { animationDelay, animationDuration } = getComputedStyle(el)
    return { animationDelay, animationDuration }
  }).catch(() => null)
  connection.letGo()
  await expect(heldBack(page)).toHaveCount(0)

  // Read while the sign was up, unless the page had given up waiting by then.
  if (timing) expect(timing).toEqual({ animationDelay: '0.5s', animationDuration: '0.001s' })
  const load = read(await frames(page))
  expect(load.early).toEqual([])
  expect(load.soon, 'frames with the sign sooner than half a second after the page was first seen').toEqual([])
  // No frame in which it is half there, but for the one the browser draws it in.
  expect(load.seen.filter(frame => frame.sign < 1).length, 'frames in which the sign was faint').toBeLessThanOrEqual(1)
  expect(load.told).toEqual(['Loading…', ''])
})

// The narrowest screen the page is laid out for, and the longest name a bird has: the name takes
// two lines there, and the sign is still inside the window and clear of the bar.
test.describe('at 320px wide', () => {
  test.use({ viewport: { width: 320, height: 568 } })

  test('the sign of the longest name is inside the window, under the bar', async ({ page }) => {
    const connection = await slowConnection(page)
    connection.hold()
    await page.goto(`card/${LONGEST.id}`, { waitUntil: 'commit' })
    const up = await signUp(page)
    connection.letGo()

    expect(up.name).toBe(LONGEST.name)
    expect(up.window.width).toBe(320)
    expect(up.sign.left).toBeGreaterThanOrEqual(0)
    expect(up.sign.right).toBeLessThanOrEqual(320)
    expect(up.sign.top).toBeGreaterThan(up.barBottom)
    expect(up.sign.bottom).toBeLessThan(up.window.height)
    expect(up.scrolls.sideways).toBe(0)
    await expect(heldBack(page)).toHaveCount(0)
    await expect(sign(page)).toHaveCount(0)
  })
})
