import { Page } from '@playwright/test'
import { PNG } from 'pngjs'
import { test, expect, tiles, searchBox, closeFilters, filtersOpen, headAtRest } from './fixtures'
import { contrast } from './contrast'

// The search field has one outline: its bar's. The field is a text field inside a bar, a pill with
// an edge of 3px (src/app/search/filters-frame.scss). With the caret in the field the field itself
// draws no line, and the bar is drawn with a heavier and darker edge: the edge's 3px in the ring's
// colour and 2px more of it inside them. Until then the field drew a ring of its own, 3px inside
// its box, which stood inside the bar as a second line round the words alone.
//
// So that the keyboard is still seen, the tests read the pixels as the keyboard's walk does
// (filters-keyboard.spec.ts): a picture with the caret in the field and one without, and the
// pixels that differ by 3 to 1 or more between them. Those are the 2px inside the edge, where the
// bar's fill was: they go round the whole bar, two deep on every side, and no pixel differs deeper
// inside the bar, which is where a second line would be, or outside the bar, where a glow or a
// shadow would spread. And nothing of the page stands elsewhere or is another size with the caret
// in the field.
//
// The two buttons the bar can hold keep a ring of their own, the look's: the button that clears
// the field, and the button to the filters that the bar holds while the band has scrolled away.
// On both screens, by the keyboard and by a pointer's press: a text field shows the keyboard
// however the caret came to it.

const BAR = 'app-search .perch'
const FIELD = `${BAR} .main-field`
/** The bar's edge, and what it is heavier by while the field has the caret, in px. */
const EDGE = 3
const HEAVIER = 2
/** The look's ring, which a button of the bar shows: 3px of the ring's colour, 2px off. */
const RING = ['solid', '3px', '2px']

/** A token of the look as the colour a browser makes of it. */
const token = (page: Page, name: string) => page.evaluate(custom => {
  const probe = document.body.appendChild(document.createElement('i'))
  probe.style.color = `var(${custom})`
  const colour = getComputedStyle(probe).color
  probe.remove()
  return colour
}, name)
const rgbOf = (colour: string) => colour.match(/\d+/g).slice(0, 3).map(Number)

/** What the bar, the field and a button of the bar are drawn with: the edge, the outline and the shadow of each. */
const drawnWith = (page: Page) => page.evaluate(([bar, field]) => {
  const of = (selector: string) => {
    const part = document.querySelector(selector)
    if (!part) return null
    const style = getComputedStyle(part)
    return {
      edge: [style.borderTopStyle, style.borderTopWidth, style.borderTopColor],
      outline: style.outlineStyle === 'none' ? ['none'] : [style.outlineStyle, style.outlineWidth, style.outlineOffset, style.outlineColor],
      shadow: style.boxShadow,
    }
  }
  return { bar: of(bar), field: of(field), clear: of(`${bar} .fieldbtn`), toFilters: of(`${bar} .dockbtn`) }
}, [BAR, FIELD])

/** Where the parts of the page's head and the first card stand, each as left, top, width and height to a hundredth. */
const boxes = (page: Page) => page.evaluate(([bar, field]) => {
  const box = (selector: string) => {
    const part = document.querySelector(selector)
    if (!part || !part.getClientRects().length) return null
    const { left, top, width, height } = part.getBoundingClientRect()
    return [left, top, width, height].map(px => Math.round(px * 100) / 100)
  }
  return {
    row: box('app-search .fieldrow'), bar: box(bar), field: box(field), clear: box(`${bar} .fieldbtn`), toFilters: box(`${bar} .dockbtn`),
    hint: box('app-search .hintrow'), found: box('app-search .found'), card: box('.card-grid .card-tile'), scrolled: scrollY,
  }
}, [BAR, FIELD])

/**
 * What the caret in the field draws: the pixels that differ between a picture with the caret in the
 * field and one without, each by how deep inside the bar's outer edge it lies (the bar is a pill:
 * the depth is to its rounded outline, and less than nothing outside it).
 */
async function drawnByTheCaret(page: Page) {
  const field = page.locator(FIELD)
  await expect(field).toBeFocused()
  const screen = page.viewportSize()
  const bar = await page.locator(BAR).boundingBox()
  const margin = 8
  const clip = { x: Math.max(0, Math.floor(bar.x) - margin), y: Math.max(0, Math.floor(bar.y) - margin), width: 0, height: 0 }
  clip.width = Math.min(screen.width, Math.ceil(bar.x + bar.width) + margin) - clip.x
  clip.height = Math.min(screen.height, Math.ceil(bar.y + bar.height) + margin) - clip.y
  const picture = async () => PNG.sync.read(await page.screenshot({ clip, scale: 'css', animations: 'disabled', caret: 'hide' }))

  const withCaret = await picture()
  await field.evaluate((input: HTMLElement) => input.blur())
  const without = await picture()
  await field.evaluate((input: HTMLElement) => input.focus({ preventScroll: true }))
  await expect(field).toBeFocused()

  const { width, height } = withCaret
  const pixel = (shot: PNG, x: number, y: number) => [...shot.data.subarray(4 * (y * width + x), 4 * (y * width + x) + 3)]
  // How deep inside the pill's outline the middle of a pixel lies.
  const radius = bar.height / 2
  const [midX, midY] = [bar.x + bar.width / 2, bar.y + bar.height / 2]
  const depth = (x: number, y: number) => {
    const [qx, qy] = [Math.abs(clip.x + x + 0.5 - midX) - (bar.width / 2 - radius), Math.abs(clip.y + y + 0.5 - midY) - (bar.height / 2 - radius)]
    return -(Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius)
  }
  const strong = (x: number, y: number) => contrast(pixel(withCaret, x, y), pixel(without, x, y)) >= 3
  const differs = (x: number, y: number) => pixel(withCaret, x, y).some((channel, i) => Math.abs(channel - pixel(without, x, y)[i]) > 2)

  const seen = { strong: 0, strongOffTheEdge: 0, deeper: 0, outside: 0, bar }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const deep = depth(x, y)
      if (strong(x, y)) {
        seen.strong++
        // Not in the 2px inside the edge, give or take a pixel that a browser draws between two.
        if (deep < EDGE - 1.5 || deep > EDGE + HEAVIER + 1.5) seen.strongOffTheEdge++
      }
      if (differs(x, y)) {
        if (deep > EDGE + HEAVIER + 1.5) seen.deeper++
        if (deep < -1.5) seen.outside++
      }
    }
  }
  // Along the row and the column through the bar's middle, on either side of it, as the keyboard's walk counts.
  const [col, row] = [Math.round(midX - clip.x), Math.round(midY - clip.y)]
  const count = (from: number, to: number, at: (i: number) => boolean) => {
    let pixels = 0
    for (let i = Math.max(0, from); i < to; i++) if (at(i)) pixels++
    return pixels
  }
  const sides = {
    left: count(0, col, x => strong(x, row)), right: count(col, width, x => strong(x, row)),
    above: count(0, row, y => strong(col, y)), below: count(row, height, y => strong(col, y)),
  }
  return { ...seen, sides }
}

/** Holds the page to one outline on the search field, the bar's, with the caret in the field. */
async function oneOutline(page: Page, how: string) {
  const [ring, edge, fill] = [await token(page, '--ws-focus'), await token(page, '--ws-band-edge'), await token(page, '--ws-band-fill')]
  const look = await drawnWith(page)
  // The field draws no line and no shadow of its own.
  expect.soft(look.field.outline, `${how}: the field's own outline`).toEqual(['none'])
  expect.soft(look.field.edge.slice(0, 2), `${how}: the field's own edge`).toEqual(['none', '0px'])
  expect.soft(look.field.shadow, `${how}: the field's shadow`).toBe('none')
  // The bar's edge is the ring's colour, and 2px more of it stand inside the edge: an outline drawn
  // inside the bar, which takes no room. No glow and no shadow.
  expect.soft(look.bar.edge, `${how}: the bar's edge`).toEqual(['solid', `${EDGE}px`, ring])
  expect.soft(look.bar.outline, `${how}: the bar's outline, inside its edge`).toEqual(['solid', `${HEAVIER}px`, `-${EDGE + HEAVIER}px`, ring])
  expect.soft(look.bar.shadow, `${how}: the bar's shadow`).toBe('none')
  expect.soft(ring, 'the ring\'s colour is not the colour of the bar\'s edge at rest: the edge is darker with the caret in the field').not.toBe(edge)
  expect.soft(contrast(rgbOf(ring), rgbOf(fill)), 'the ring\'s colour against the bar\'s fill, which those 2px were').toBeGreaterThanOrEqual(3)

  // The pixels: the 2px inside the edge and nothing else.
  const { strong, strongOffTheEdge, deeper, outside, sides, bar } = await drawnByTheCaret(page)
  expect.soft(Math.min(sides.left, sides.right, sides.above, sides.below),
    `${how}: what the caret draws is two pixels deep on every side of the bar (${JSON.stringify(sides)})`).toBeGreaterThanOrEqual(HEAVIER)
  expect.soft(Math.max(sides.left, sides.right, sides.above, sides.below),
    `${how}: and no deeper on any side: one line, not two (${JSON.stringify(sides)})`).toBeLessThanOrEqual(HEAVIER + 1)
  expect.soft(strong, `${how}: enough of it to go round the bar`).toBeGreaterThanOrEqual(Math.floor(1.4 * (bar.width + bar.height)))
  expect.soft(strongOffTheEdge, `${how}: pixels that differ by 3 to 1 and lie elsewhere than in the 2px inside the bar's edge`).toBe(0)
  expect.soft(deeper, `${how}: pixels that differ at all deeper inside the bar, where a second line round the field would be`).toBe(0)
  expect.soft(outside, `${how}: pixels that differ at all outside the bar, where a glow or a shadow would spread`).toBe(0)
}

/** The page with its list, the filters hidden where they stand in a narrow window, and the fonts there. */
async function open(page: Page) {
  await page.goto('./')
  await expect(tiles(page).first()).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
}

/** Tab until the keyboard is in the search field: the band's stops come before it. */
async function tabToTheField(page: Page) {
  for (let presses = 0; presses < 8 && !await searchBox(page).evaluate(field => field === document.activeElement); presses++)
    await page.keyboard.press('Tab')
  await expect(searchBox(page)).toBeFocused()
}

test('with the caret in the search field by the keyboard, the bar has one heavier, darker edge and the field no line of its own, '
  + 'and nothing of the page moves', async ({ page }) => {
  await open(page)
  const atRest = { boxes: await boxes(page), look: await drawnWith(page) }
  // At rest: the bar's own edge, and no outline anywhere.
  expect(atRest.look.bar.edge, 'the bar\'s edge at rest').toEqual(['solid', `${EDGE}px`, await token(page, '--ws-band-edge')])
  expect([atRest.look.bar.outline, atRest.look.field.outline], 'the outlines of the bar and of the field at rest').toEqual([['none'], ['none']])

  await tabToTheField(page)
  expect(await searchBox(page).evaluate(field => field.matches(':focus-visible')), 'the field shows the keyboard').toBe(true)
  await oneOutline(page, 'by the keyboard')
  expect(await boxes(page), 'every box of the head and the first card, with the caret in the field').toEqual(atRest.boxes)

  // Back at rest when the keyboard goes on.
  await page.keyboard.press('Tab')
  await expect(searchBox(page)).not.toBeFocused()
  await expect.poll(async () => (await drawnWith(page)).bar, 'the bar once the keyboard has gone on').toEqual(atRest.look.bar)
})

test('with the caret in the search field by a pointer\'s press and something typed, the same one edge goes round the bar, '
  + 'beside the button that clears the field', async ({ page, isMobile }) => {
  await open(page)
  const atRest = await boxes(page)
  if (isMobile) await searchBox(page).tap()
  else await searchBox(page).click()
  await expect(searchBox(page)).toBeFocused()
  await oneOutline(page, 'by a press, nothing typed')
  expect(await boxes(page), 'every box of the head and the first card, with the caret in the field').toEqual(atRest)

  // Something typed: the bar holds the button that clears the field, and the one edge goes round both.
  await page.keyboard.type('lyre')
  await expect(page.locator(`${BAR} .fieldbtn`)).toBeVisible()
  await oneOutline(page, 'by a press, with "lyre" typed')
})

test('the button that clears the field keeps a ring of its own, and the bar its plain edge while the keyboard is on that button', async ({ page }) => {
  await open(page)
  const [ring, edge] = [await token(page, '--ws-focus'), await token(page, '--ws-band-edge')]
  await tabToTheField(page)
  await page.keyboard.type('lyre')
  const clear = page.locator(`${BAR} .fieldbtn`)
  await expect(clear).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(clear, 'the stop after the field').toBeFocused()
  const look = await drawnWith(page)
  expect(look.clear.outline, 'the ring of the button that clears the field').toEqual([...RING, ring])
  expect(look.bar.edge, 'the bar\'s edge, with the keyboard on the button').toEqual(['solid', `${EDGE}px`, edge])
  expect([look.bar.outline, look.field.outline], 'the outlines of the bar and of the field, with the keyboard on the button').toEqual([['none'], ['none']])
  // Enter empties the field and hands the keyboard back to it: the bar's one edge again.
  await page.keyboard.press('Enter')
  await expect(searchBox(page)).toHaveValue('')
  await expect(searchBox(page)).toBeFocused()
  await oneOutline(page, 'after the field was cleared from the keyboard')
})

test('the bar\'s button to the filters keeps a ring of its own, and with the caret in the field the one edge goes round the bar and that button',
  async ({ page }) => {
    await open(page)
    const [ring, edge] = [await token(page, '--ws-focus'), await token(page, '--ws-band-edge')]
    // The bar holds the button while the band has scrolled away and the filters are closed.
    if (await filtersOpen(page)) await closeFilters(page)
    await page.evaluate(() => scrollTo(0, 700))
    const toFilters = page.locator(`${BAR} .dockbtn`)
    await expect(toFilters, 'the bar\'s button to the filters, down the list').toBeVisible()
    const down = await page.evaluate(() => scrollY)
    expect(down, 'the page stands down the list').toBeGreaterThan(300)
    // In a window from 1024px that scroll changes the head's form, and the bar is drawn a little
    // otherwise while the head's parts are on their way beside it: the two pictures are of the bar
    // with the head at rest, so that what they differ in is the caret's alone.
    await headAtRest(page)

    await searchBox(page).evaluate((field: HTMLElement) => field.focus({ preventScroll: true }))
    await expect(searchBox(page)).toBeFocused()
    const atRest = await boxes(page)
    await oneOutline(page, 'down the list, with the button to the filters in the bar')
    expect(await boxes(page), 'every box of the head, and the page\'s place').toEqual(atRest)

    await page.keyboard.press('Tab')
    await expect(toFilters, 'the stop after the field').toBeFocused()
    const look = await drawnWith(page)
    expect(look.toFilters.outline, 'the ring of the bar\'s button to the filters').toEqual([...RING, ring])
    expect(look.bar.edge, 'the bar\'s edge, with the keyboard on the button').toEqual(['solid', `${EDGE}px`, edge])
    expect([look.bar.outline, look.field.outline], 'the outlines of the bar and of the field, with the keyboard on the button').toEqual([['none'], ['none']])
    expect(await page.evaluate(() => scrollY), 'the page has not moved for the keyboard in its head').toBe(down)
  })
