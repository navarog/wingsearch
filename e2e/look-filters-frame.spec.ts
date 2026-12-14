import { Locator, Page } from '@playwright/test'
import { FILTERS_BESIDE } from '../src/app/search/filters-beside'
import { contrast, onPictures, paintedTexts } from './contrast'
import { counted, leave } from './count-stand-in'
import { test, expect, closeFilters, filtersButton, filtersFrame, firstPage, openFilters, pressesMissed, searchBox, tiles } from './fixtures'

// The search row, the row under it and the filters' frame (src/app/search): the search field in a
// row that stays at the window's top, the button that shows and hides the filters with the count
// of cards as the page's heading and Reset, and the filters as a region of the page, beside the
// list from 1080px of window and in the list's place in a narrower one. On both screens.
//
// What is held: the field with its name, its description and the button that clears it; the row
// that stays, with its button "Filters", and that nothing the keyboard comes to lies under it; the
// heading; the frame at both widths with its foot, Escape and where the keyboard goes; a window
// that crosses the width; that whether the filters are open is kept nowhere; the class the list
// carries while the filters stand beside it; every control inside the frame; the list under the
// row with the count on a first visit; the order of Tab; what the count is told; how each text
// stands out from its ground; and the row in two languages.

const row = (page: Page) => page.locator('app-search .fieldrow')
const field = (page: Page) => page.locator('app-search .perch')
const clear = (page: Page) => row(page).getByRole('button', { name: 'Clear', exact: true })
/** The same button by its place, for a page in another language: its name is the language's where the language has one. */
const clearInPlace = (page: Page) => field(page).locator('button.fieldbtn')
/** "Filters" in the search row: drawn while the band has scrolled away and the filters are closed. */
const inRow = (page: Page) => row(page).locator('button.dockbtn')
const found = (page: Page) => page.locator('app-search .found')
const heading = (page: Page) => page.getByRole('heading', { level: 1 })
const rowReset = (page: Page) => found(page).locator('button.row-reset')
const list = (page: Page) => page.locator('app-display')
const foot = (page: Page) => filtersFrame(page).locator('.dock')
const showCards = (page: Page) => foot(page).locator('button.show-cards')
const footReset = (page: Page) => foot(page).locator('button[aria-label="Reset all filters"]')
/** The same button by its place, for a page in another language: its name is the language's where the language has one. */
const footResetInPlace = (page: Page) => foot(page).locator('button.dock-reset')
const beside = (page: Page) => page.viewportSize().width >= FILTERS_BESIDE
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

/** The page has drawn what the last press or key changed. */
const drawn = (page: Page) => page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))

const box = async (target: Locator) => {
  const at = await target.boundingBox()
  expect(at, 'it is drawn').not.toBeNull()
  return at
}
type Box = { x: number, y: number, width: number, height: number }
const apart = (a: Box, b: Box) =>
  Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) <= 0.5 || Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) <= 0.5

/** The cards the list holds, by the numbers on the three tiles of the kinds of card at the head of the form: birds, hummingbirds and bonus cards. */
const counts = (page: Page) => page.locator('app-search .filters-form section.fgroup[aria-labelledby="fg-kind"] .stats-entry .tile-n').allTextContents()
  .then(all => all.reduce((sum, text) => sum + Number(text.trim()), 0))
const said = (cards: number) => cards === 1 ? '1 card' : `${cards} cards`

const rgbOf = (colour: string) => /rgba?\(([^)]+)\)/.exec(colour)[1].split(/[\s,/]+/).slice(0, 3).map(Number)
const token = (page: Page, name: string) => page.evaluate(name => {
  const probe = document.body.appendChild(document.createElement('span'))
  probe.style.color = `var(${name})`
  const colour = getComputedStyle(probe).color
  probe.remove()
  return colour
}, name)

/** What has the keyboard: its name, and the part of the page it stands in. */
const stop = (page: Page) => page.evaluate(() => {
  const element = document.activeElement as HTMLElement
  const part = element.closest('app-site-band') ? 'the band' : element.closest('.fieldrow') ? 'the search row'
    : element.closest('.found') ? 'the row under it' : element.closest('aside.filters') ? 'the filters'
      : element.closest('.below-panel') ? 'above the list' : element.closest('app-display') ? 'the list' : 'elsewhere'
  // Its words without what is kept from a screen reader, which the symbol of an icon is.
  const said = element.cloneNode(true) as HTMLElement
  said.querySelectorAll('[aria-hidden="true"]').forEach(hidden => hidden.remove())
  return { part, name: (element.getAttribute('aria-label') || said.textContent.trim().replace(/\s+/g, ' ')).slice(0, 60), tag: element.tagName.toLowerCase() }
})

async function open(page: Page, address = './') {
  await page.goto(address)
  await expect(tiles(page).first()).toBeAttached()
  await page.evaluate(() => document.fonts.ready)
}

test.describe('on the list\'s page', () => {
  test('the search field stands in a row of its own, in a search landmark, named and described; typing searches, and the button that clears it hands the keyboard back', async ({ page }) => {
    await open(page)
    await expect(tiles(page)).toHaveCount(firstPage(page))
    const everything = await counts(page)
    await expect(page.getByRole('search')).toHaveCount(1)
    await expect(page.getByRole('search').getByRole('textbox')).toHaveCount(1)
    await expect(searchBox(page)).toHaveAttribute('placeholder', 'Search birds and bonus cards')
    await expect(searchBox(page)).toHaveAccessibleDescription('Name, scientific name or power text.')
    await expect(page.locator('#main-search-hint')).toBeVisible()
    // Under the band's doors, above the row with the count, inside the window.
    const pill = await box(field(page))
    const doors = await box(page.getByRole('navigation', { name: 'Parts of the site' }))
    expect(pill.y, 'the field starts below the doors').toBeGreaterThanOrEqual(doors.y + doors.height)
    expect(pill.y + pill.height, 'the field ends above the row with the count').toBeLessThanOrEqual((await box(found(page))).y)
    expect([pill.x >= 0, pill.x + pill.width <= page.viewportSize().width], 'the field is inside the window').toEqual([true, true])
    expect(pill.height, 'how tall the field\'s pill is').toBeGreaterThanOrEqual(44)

    // Nothing to clear while the field is empty.
    await expect(clear(page)).toHaveCount(0)
    await searchBox(page).fill('heron')
    await expect(page).toHaveURL(/\?find=heron$/)
    await expect(heading(page)).not.toHaveText(said(everything))
    await expect(heading(page)).toHaveText(said(await counts(page)))
    await expect(clear(page)).toBeVisible()
    const cross = await box(clear(page))
    expect([cross.width, cross.height], 'the size of the button that clears the field').toEqual([44, 44])
    expect([cross.x >= pill.x, cross.x + cross.width <= pill.x + pill.width], 'it is inside the field\'s pill').toEqual([true, true])

    // A press clears the search and leaves the keyboard in the field.
    await clear(page).click()
    await expect(searchBox(page)).toHaveValue('')
    await expect(searchBox(page)).toBeFocused()
    await expect(clear(page)).toHaveCount(0)
    await expect(page).not.toHaveURL(/find=/)
    await expect(heading(page)).toHaveText(said(everything))
    // Enter and Space press it as well, and it is the stop after the field.
    for (const key of ['Enter', 'Space']) {
      await searchBox(page).fill('owl')
      await expect(clear(page)).toBeVisible()
      await searchBox(page).focus()
      await page.keyboard.press('Tab')
      await expect(clear(page), `Tab from the field, before ${key}`).toBeFocused()
      await page.keyboard.press(key)
      await expect(searchBox(page), `after ${key} on the button`).toHaveValue('')
      await expect(searchBox(page)).toBeFocused()
    }
  })

  test('the search row stays at the window\'s top while the page scrolls, and holds the button "Filters" while the band is out of sight and the filters are closed', async ({ page }) => {
    await open(page)
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await closeFilters(page)
    // With the band in view the row has no such button: the one of the row under it is there.
    await expect(inRow(page)).toBeHidden()
    // Down the list, and not to the page's end: there a sidebar goes up with the end of the list it stands beside.
    await page.evaluate(() => scrollTo(0, 300))
    await expect(inRow(page)).toBeVisible()
    expect((await box(row(page))).y, 'where the search row stands after a scroll').toBeCloseTo(0, 0)
    await expect(inRow(page)).toHaveText('Filters')
    await expect(inRow(page)).toHaveAttribute('aria-expanded', 'false')
    expect(await inRow(page).getAttribute('aria-controls')).toBe(await filtersFrame(page).getAttribute('id'))
    const button = await box(inRow(page))
    const pill = await box(field(page))
    expect(button.height, 'how tall the button is').toBeGreaterThanOrEqual(44)
    expect([button.x >= pill.x, button.x + button.width <= pill.x + pill.width], 'the button is inside the field\'s pill').toEqual([true, true])
    expect(apart(button, await box(searchBox(page))), 'the button is clear of the field').toBe(true)
    expect(await sideways(page), 'the page scrolls sideways by').toBe(0)
    // The keyboard comes to it from the field, and the page stays where it is.
    const down = await page.evaluate(() => scrollY)
    await searchBox(page).focus()
    await page.keyboard.press('Tab')
    await expect(inRow(page)).toBeFocused()
    expect(await page.evaluate(() => scrollY), 'where the page stands with the keyboard on the button').toBe(down)

    // A press shows the filters: under the row that stays, with the keyboard in them, and the button is gone.
    await inRow(page).click()
    await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'true')
    await expect(filtersFrame(page)).toBeVisible()
    await drawn(page)
    await expect(inRow(page)).toBeHidden()
    await expect(filtersFrame(page)).toBeFocused()
    const stays = await box(row(page))
    expect(stays.y, 'the search row is still at the window\'s top').toBeCloseTo(0, 0)
    expect((await box(filtersFrame(page))).y, 'the filters begin under the search row').toBeGreaterThanOrEqual(stays.y + stays.height)

    // Hidden again, with the band still out of sight, the row holds its button once more. (The button
    // that hides them is in the row under the search row, which a wide window has to be scrolled up
    // to: beside the list the filters do not bring the page to that row.)
    await closeFilters(page)
    await page.evaluate(() => scrollTo(0, 300))
    await expect(inRow(page)).toBeVisible()
    // And with the page back at its top the band is in view, and the row holds no button.
    await page.evaluate(() => scrollTo(0, 0))
    await expect(inRow(page)).toBeHidden()
  })

  test('a card that Tab comes to after a scroll lies clear of the search row, through two rows of cards and back', async ({ page }) => {
    await open(page)
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await closeFilters(page)
    await page.evaluate(() => scrollTo(0, 900))
    await expect(inRow(page)).toBeVisible()
    const under = (await box(row(page))).height
    // The first card that begins under the row, and how many cards stand in its row of the list.
    const start = await tiles(page).evaluateAll((all, under) => {
      const first = all.findIndex(tile => tile.getBoundingClientRect().top >= under)
      const top = all[first].getBoundingClientRect().top
      return { first, across: all.filter(tile => Math.abs(tile.getBoundingClientRect().top - top) < 1).length }
    }, under)
    expect(start.first, 'a card begins under the row').toBeGreaterThanOrEqual(0)
    const walk = 2 * start.across
    // The scroll may have brought the list's next cards: the walk needs two rows after its first card.
    await expect.poll(() => tiles(page).count(), { message: 'two rows of cards after it' }).toBeGreaterThan(start.first + walk)
    const card = (at: number) => tiles(page).nth(at).locator('mat-card')
    await card(start.first).evaluate((tile: HTMLElement) => tile.focus({ preventScroll: true }))
    const lying: string[] = []
    const look = async (at: number, way: string) => {
      await expect(card(at), `card ${at + 1}, ${way}`).toBeFocused()
      const tile = await box(card(at))
      const stays = await box(row(page))
      if (tile.y < stays.y + stays.height - 0.5)
        lying.push(`card ${at + 1}, ${way}: it begins at ${tile.y.toFixed(1)}, and the row ends at ${(stays.y + stays.height).toFixed(1)}`)
      if (tile.y + tile.height > page.viewportSize().height + 0.5) lying.push(`card ${at + 1}, ${way}: it ends under the window`)
    }
    // A card of the list is one stop of the keyboard, and nothing stands between two cards.
    const step = (key: 'Tab' | 'Shift+Tab') => page.keyboard.press(key)
    for (let at = start.first + 1; at <= start.first + walk; at++) {
      await step('Tab')
      await look(at, 'by Tab')
    }
    // Back up is where a row that stays lies over what the browser brings into view.
    await page.evaluate(() => scrollBy(0, 600))
    for (let at = start.first + walk - 1; at >= start.first; at--) {
      await step('Shift+Tab')
      await look(at, 'by Shift+Tab')
    }
    expect(lying, 'cards that had the keyboard under the search row or out of the window').toEqual([])
  })

  test('the row under the search row holds the button that shows and hides the filters, the count of cards as the page\'s one heading, and Reset', async ({ page }) => {
    await open(page)
    await expect(tiles(page)).toHaveCount(firstPage(page))
    // Three things and no box between them, and after them the chips of what is set, which draw no box while nothing is set.
    expect(await found(page).evaluate(row => Array.from(row.children, child => child.matches('app-filter-chips') ? 'the chips of what is set'
      : `${child.tagName.toLowerCase()}.${child.classList[child.classList.length - 1]}`)))
      .toEqual(['button.filters-toggle', 'h1.count', 'button.row-reset', 'the chips of what is set'])
    expect(await found(page).locator('app-filter-chips').evaluate(chips => chips.getClientRects().length), 'the boxes the chips draw with nothing set').toBe(0)
    await expect(heading(page)).toHaveCount(1)
    const everything = await counts(page)
    expect(everything, 'cards in the whole list').toBeGreaterThan(700)
    await expect(heading(page)).toHaveText(said(everything))
    await expect(heading(page)).toHaveAttribute('aria-live', 'polite')
    await expect(heading(page)).toHaveAttribute('aria-atomic', 'true')

    // The button says what a press does and whether the filters show; it names what it shows.
    const wide = beside(page)
    await expect(filtersButton(page)).toHaveText(wide ? 'Hide filters' : 'Filters')
    await expect(filtersButton(page)).toHaveAttribute('aria-expanded', String(wide))
    expect(await filtersButton(page).getAttribute('aria-controls')).toBe('site-filters')
    await expect(page.locator('#site-filters')).toHaveCount(1)
    const frame = page.getByRole('complementary', { name: 'Filters' })
    await openFilters(page)
    await expect(frame).toBeVisible()
    await expect(frame.getByRole('heading', { level: 2, name: 'Filters', exact: true })).toBeVisible()
    // A region of the page and no dialog: nothing says that the page behind it is out of reach.
    expect(await frame.evaluate(region => [region.tagName, region.getAttribute('role'), region.getAttribute('aria-modal')])).toEqual(['ASIDE', null, null])
    await closeFilters(page)
    await expect(filtersButton(page)).toHaveText('Filters')
    await expect(frame).toHaveCount(0)

    // The three stand in one row, each inside the window, none over another, the buttons a finger's height.
    const [button, count, reset] = [await box(filtersButton(page)), await box(heading(page)), await box(rowReset(page))]
    expect(apart(button, count) && apart(count, reset) && apart(button, reset), 'none lies over another').toBe(true)
    for (const [what, at] of [['the button', button], ['the heading', count], ['Reset', reset]] as const) {
      expect(at.x, `${what} begins inside the window`).toBeGreaterThanOrEqual(0)
      expect(at.x + at.width, `${what} ends inside the window`).toBeLessThanOrEqual(page.viewportSize().width)
    }
    expect([button.height >= 44, reset.height >= 44], 'the buttons are a finger\'s height').toEqual([true, true])
    expect(Math.abs((button.y + button.height / 2) - (count.y + count.height / 2)), 'the heading stands in the button\'s row').toBeLessThan(button.height / 2)

    // The heading follows the list, and says one card as one card.
    await searchBox(page).fill('roseate spoonbill')
    await expect(tiles(page)).toHaveCount(1)
    await expect(heading(page)).toHaveText('1 card')
    await searchBox(page).fill('heron')
    await expect(heading(page)).not.toHaveText('1 card')
    await expect(heading(page)).toHaveText(said(await counts(page)))

    // Reset: the word, and after it the funnel of the icon font as one glyph. It puts the filters back, as the form's Reset does.
    await expect(rowReset(page)).toHaveAccessibleName('Reset')
    const funnel = rowReset(page).locator('mat-icon')
    await expect(funnel).toHaveText('filter_alt')
    expect((await box(funnel)).width, 'the funnel is one glyph, not its name in letters').toBeLessThanOrEqual(24)
    await page.goto('./?find=heron&nest=platform')
    await expect(searchBox(page)).toHaveValue('heron')
    await expect(heading(page)).not.toHaveText(said(everything))
    await rowReset(page).click()
    await expect(page).not.toHaveURL(/find=|nest=/)
    await expect(searchBox(page)).toHaveValue('')
    await expect(heading(page)).toHaveText(said(everything))
  })

  test('from the width at which they stand beside the list the filters are a sidebar at the list\'s left, open when the page opens, and the list says so on itself', async ({ page, isMobile }) => {
    test.skip(isMobile, 'a window this wide is tried in the desktop project')
    await open(page)
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'true')
    await expect(filtersFrame(page)).toBeVisible()
    await expect(list(page)).toHaveClass(/(^| )beside-filters( |$)/)
    const [frame, cards] = [await box(filtersFrame(page)), await box(list(page))]
    expect(frame.width, 'how wide the sidebar is').toBeCloseTo(320, 0)
    expect(frame.x + frame.width, 'the sidebar ends before the list begins').toBeLessThanOrEqual(cards.x)
    expect(cards.x - (frame.x + frame.width), 'the room between the two').toBeCloseTo(20, 0)
    expect(cards.x + cards.width, 'the list ends inside the window').toBeLessThanOrEqual(page.viewportSize().width)
    expect(await sideways(page), 'the page scrolls sideways by').toBe(0)
    // Its foot holds Reset alone: the list is beside it and needs no button to be shown.
    await expect(footReset(page)).toBeVisible()
    await expect(showCards(page)).toBeHidden()

    // It stays under the search row while the page scrolls, and scrolls by itself, never sideways.
    // (As far as the page is long: the list's next cards may come while it is scrolled.)
    await page.evaluate(() => scrollTo(0, 500))
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(500)
    const stays = await box(row(page))
    const stuck = await box(filtersFrame(page))
    expect(stuck.y, 'where the sidebar begins after a scroll').toBeCloseTo(stays.y + stays.height + 12, 0)
    expect(stuck.y + stuck.height, 'the sidebar ends inside the window').toBeLessThanOrEqual(page.viewportSize().height)
    const own = await filtersFrame(page).evaluate(frame => {
      frame.scrollTop = 200
      return { scrolled: frame.scrollTop, taller: frame.scrollHeight - frame.clientHeight, wider: frame.scrollWidth - frame.clientWidth, page: scrollY }
    })
    expect(own.taller, 'the form is taller than the sidebar has room').toBeGreaterThan(0)
    expect(own.scrolled, 'the sidebar scrolls by itself').toBeGreaterThan(0)
    expect(own.page, 'and the page stays where it was').toBe(500)
    expect(own.wider, 'the sidebar scrolls sideways by').toBe(0)
    // The foot stays at the sidebar's lower edge.
    const dock = await box(foot(page))
    const under = stuck.y + stuck.height - (dock.y + dock.height)
    expect([under >= 0, under <= 3], `the foot ends at the sidebar's lower edge, inside the sidebar's own edge (${under.toFixed(1)}px above it)`).toEqual([true, true])

    // The keyboard on the foot's Reset moves neither the sidebar nor the page: the foot is in view where it stays.
    const kept = await filtersFrame(page).evaluate(frame => frame.scrollTop)
    await footReset(page).focus()
    expect(await filtersFrame(page).evaluate(frame => frame.scrollTop), 'how far the sidebar is scrolled with the keyboard on its foot').toBe(kept)
    expect(await page.evaluate(() => scrollY), 'where the page stands with the keyboard on the sidebar\'s foot').toBe(500)
    // Escape does not close a sidebar: it covers nothing.
    await page.keyboard.press('Escape')
    await drawn(page)
    await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'true')

    // Hidden, the list has the page's width and no longer says that the filters are beside it; shown again, it does.
    await page.evaluate(() => scrollTo(0, 0))
    await filtersButton(page).click()
    await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'false')
    await expect(filtersButton(page)).toHaveText('Filters')
    await expect(filtersFrame(page)).toBeHidden()
    await expect(list(page)).not.toHaveClass(/beside-filters/)
    // The list's column begins where the sidebar began. The list keeps its own sides, 5px from the
    // window's, so its box reaches out of the frame to the window's side.
    await expect.poll(async () => (await box(page.locator('app-search section.results'))).x, 'the list\'s column begins where the sidebar began')
      .toBeCloseTo(frame.x, 0)
    expect((await box(list(page))).x, 'the list\'s box begins at the window\'s side').toBeCloseTo(0, 0)
    expect(await sideways(page), 'the page scrolls sideways by').toBe(0)
    await filtersButton(page).click()
    await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'true')
    await expect(filtersFrame(page)).toBeVisible()
    await expect(list(page)).toHaveClass(/(^| )beside-filters( |$)/)
  })

  // In a window 800px tall the filters' box ends under the window's lower edge while the page is at
  // its top: the band and the two rows stand above it. The wheel over the filters goes on to the
  // page when the filters have come to their own end, and the page brings the rest of them into the
  // window. Once the search row holds them under itself their whole box is in the window, and from
  // there the wheel over them is theirs alone. Kept to themselves at the page's top, the filters'
  // last control and their foot could not be reached by the wheel while the pointer was over them.
  test('the wheel over the filters beside the list brings their foot into the window, and is the filters\' alone once the search row holds them', async ({ page, isMobile }) => {
    test.skip(isMobile, 'a window this wide is tried in the desktop project')
    test.slow()
    await open(page)
    await expect(filtersFrame(page)).toBeVisible()
    const high = page.viewportSize().height
    const frame = await box(filtersFrame(page))
    expect(frame.y + frame.height, 'where the filters\' box ends with the page at its top').toBeGreaterThan(high)
    await expect(filtersFrame(page)).not.toHaveClass(/(^| )is-held( |$)/)

    const at = () => page.evaluate(() => {
      const filters = document.querySelector('app-search aside.filters')
      const foot = filters.querySelector('.dock').getBoundingClientRect()
      return {
        page: scrollY, own: filters.scrollTop, left: filters.scrollHeight - filters.clientHeight - filters.scrollTop,
        ends: filters.getBoundingClientRect().bottom, foot: foot.bottom, held: filters.classList.contains('is-held'),
      }
    })
    // A notch of the wheel with the pointer over the filters, and the page once it has come to rest:
    // a wheel's scroll can slide, and a browser keeps a run of notches with the box that took the first.
    // The first read comes once the page has drawn since the wheel's call came back. The call is
    // back when the browser has taken the wheel's event, and the scroll comes with the page's next
    // frame: in the tests' browser it did not slide, and the whole notch was in the first frame after
    // the call, 12 ms after it in a quiet run. Read straight after the call, a notch whose frame
    // came later than the 150 ms between two reads was taken as come to rest with nothing moved,
    // which ended the first loop below with the filters far from their own end. Measured on 14 Dec
    // 2026 with the browser's frames held back after each notch and nothing else changed: held
    // 100 ms, 12 of 12 runs passed; held 200 ms, 12 of 12 failed; held 400 ms, 24 of 24, each with
    // 1,995 to 2,195px of the filters' own scroll left, and a second later the notch had moved them
    // after all.
    const notch = async () => {
      await page.mouse.wheel(0, 100)
      await drawn(page)
      let last = await at()
      await expect.poll(async () => {
        await page.waitForTimeout(150)
        const now = await at()
        const rests = now.page === last.page && now.own === last.own
        last = now
        return rests
      }, 'the page and the filters come to rest after a notch of the wheel').toBe(true)
      return last
    }
    await page.mouse.move(frame.x + frame.width / 2, frame.y + 120)

    // The filters scroll first, to their own end, and the page stands: their foot is still under
    // the window's lower edge there.
    let own = await at()
    expect(own.left, 'how far the filters scroll by themselves').toBeGreaterThan(1)
    // As many notches as the filters are tall: the form is some screens long.
    const most = Math.ceil(own.left / 100) + 4
    let now = await notch()
    for (let notches = 0; notches < most && now.page === 0 && now.own > own.own; notches++) [own, now] = [now, await notch()]
    if (now.page === 0) own = now
    expect(own.page, 'where the page stands while the filters scroll').toBe(0)
    expect(own.left, 'what is left of the filters\' own scroll when the wheel goes on').toBeLessThanOrEqual(1)
    expect(own.foot, 'where the filters\' foot ends at their own end, with the page at its top').toBeGreaterThan(high)

    // The wheel goes on to the page, which brings the filters' whole box into the window.
    for (let notches = 0; notches < 12 && !now.held; notches++) now = await notch()
    expect(now.page, 'how far the wheel over the filters moved the page').toBeGreaterThan(0)
    expect(now.held, 'the search row holds the filters').toBe(true)
    expect(now.ends, 'where the filters\' box ends').toBeLessThanOrEqual(high)
    expect(now.foot, 'where the filters\' foot ends').toBeLessThanOrEqual(high)
    await expect(footReset(page)).toBeInViewport({ ratio: 1 })

    // From there the wheel over the filters leaves the page where it stands.
    const stood = now.page
    for (let notches = 0; notches < 4; notches++) now = await notch()
    expect(now.page, 'where the page stands after four more notches over the filters').toBe(stood)
    expect(now.held).toBe(true)
  })

  // The phone's own window, and in the desktop project the last width before the filters stand beside the list.
  test('in a narrower window the filters are closed when the page opens and stand in the list\'s place when they are open, with a foot that stays and shows the cards again', async ({ page, isMobile }) => {
    if (!isMobile) await page.setViewportSize({ width: FILTERS_BESIDE - 1, height: 800 })
    await open(page)
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'false')
    await expect(filtersFrame(page)).toBeHidden()
    await expect(list(page)).toBeVisible()
    await expect(list(page)).not.toHaveClass(/beside-filters/)
    const everything = await counts(page)

    // Shown: in the list's place, with the list and what stands above it not drawn, the page
    // brought to the row with the count, and the keyboard in the region.
    await filtersButton(page).click()
    await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'true')
    await expect(filtersButton(page)).toHaveText('Hide filters')
    await expect(filtersFrame(page)).toBeVisible()
    await drawn(page)
    await expect(list(page)).toBeHidden()
    await expect(page.locator('app-search .below-panel')).toBeHidden()
    await expect(list(page), 'the list never says that filters in its place are beside it').not.toHaveClass(/beside-filters/)
    await expect(filtersFrame(page)).toBeFocused()
    const stays = await box(row(page))
    const count = await box(found(page))
    expect(count.y, 'the row with the count begins under the search row').toBeGreaterThanOrEqual(stays.y + stays.height)
    expect(count.y - (stays.y + stays.height), 'and close under it').toBeLessThanOrEqual(12)
    const frame = await box(filtersFrame(page))
    expect(frame.y, 'the filters begin under the row with the count').toBeGreaterThanOrEqual(count.y + count.height)
    expect([frame.x >= 0, frame.x + frame.width <= page.viewportSize().width], 'the filters are inside the window').toEqual([true, true])
    expect(await sideways(page), 'the page scrolls sideways by').toBe(0)

    // The foot stays at the window's lower edge, with the button that shows the cards, which says how many, and Reset.
    const dock = await box(foot(page))
    expect(dock.y + dock.height, 'where the foot ends').toBeCloseTo(page.viewportSize().height, -0.5)
    await expect(showCards(page)).toHaveText(`Show ${everything} cards`)
    await expect(footReset(page)).toBeVisible()
    expect(apart(await box(showCards(page)), await box(footReset(page))), 'the two buttons are clear of each other').toBe(true)
    expect((await box(showCards(page))).height, 'how tall the button is').toBeGreaterThanOrEqual(44)
    // A filter set there is counted in the heading and on the button, though the list is not drawn.
    await filtersFrame(page).getByRole('button', { name: 'platform nest', exact: true }).click()
    await expect(page).toHaveURL(/nest=platform/)
    await expect(heading(page)).not.toHaveText(said(everything))
    const fewer = await counts(page)
    await expect(heading(page)).toHaveText(said(fewer))
    await expect(showCards(page)).toHaveText(`Show ${fewer} cards`)

    // A scroll to the end of the filters takes no cards into the list that is not drawn.
    const held = await tiles(page).count()
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
    await page.waitForTimeout(700)
    await page.evaluate(() => scrollBy(0, -300))
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
    await page.waitForTimeout(700)
    expect(await tiles(page).count(), 'cards in the list that is not drawn, after two scrolls to the page\'s end').toBe(held)

    // The button shows the cards: the filters close, the list is there with the filter, under the row.
    await showCards(page).click()
    await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'false')
    await expect(filtersFrame(page)).toBeHidden()
    await expect(list(page)).toBeVisible()
    await expect(tiles(page).first()).toBeVisible()
    await drawn(page)
    await expect(filtersButton(page), 'the keyboard is on the button that opened the filters').toBeFocused()
    const after = { row: await box(row(page)), count: await box(found(page)), card: await box(tiles(page).first()) }
    expect(after.count.y, 'the row with the count is in view under the search row').toBeGreaterThanOrEqual(after.row.y + after.row.height)
    expect(after.card.y, 'the first card begins in the window').toBeLessThan(page.viewportSize().height)
    await expect(page).toHaveURL(/nest=platform/)
  })

  test('Escape closes the filters that stand in the list\'s place and hands the keyboard back to the button that opened them, after an open list of the form has had the key', async ({ page, isMobile }) => {
    if (!isMobile) await page.setViewportSize({ width: FILTERS_BESIDE - 1, height: 800 })
    await open(page)
    await expect(tiles(page)).toHaveCount(firstPage(page))
    // Opened from the keyboard by the row's button.
    await filtersButton(page).focus()
    await page.keyboard.press('Enter')
    await expect(filtersFrame(page)).toBeVisible()
    await drawn(page)
    await expect(filtersFrame(page)).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(filtersFrame(page)).toBeHidden()
    await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'false')
    await expect(filtersButton(page)).toBeFocused()

    // An open list of the form takes the key for itself, and the filters stay.
    await page.keyboard.press('Space')
    await expect(filtersFrame(page)).toBeVisible()
    await drawn(page)
    // The list of "Bird display": the form's one field that opens a list of options.
    const sets = filtersFrame(page).getByRole('combobox', { name: 'Bird display' })
    await expect(sets).toHaveCount(1)
    await sets.focus()
    await page.keyboard.press('Enter')
    await expect(page.locator('mat-option').first()).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator('mat-option')).toHaveCount(0)
    await drawn(page)
    await expect(filtersFrame(page), 'the filters after Escape in the open list').toBeVisible()
    await page.keyboard.press('Escape')
    await expect(filtersFrame(page)).toBeHidden()
    await expect(filtersButton(page)).toBeFocused()

    // Opened by the button of the search row, down the list: Escape hands the keyboard back to that button.
    await page.evaluate(() => scrollTo(0, 900))
    await expect(inRow(page)).toBeVisible()
    await inRow(page).focus()
    await page.keyboard.press('Enter')
    await expect(filtersFrame(page)).toBeVisible()
    await drawn(page)
    await expect(filtersFrame(page)).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(filtersFrame(page)).toBeHidden()
    await expect(inRow(page)).toBeVisible()
    await expect(inRow(page)).toBeFocused()
  })

  test('a window that crosses the width opens and closes the filters, and the list\'s class follows', async ({ page, isMobile }) => {
    test.skip(isMobile, 'a window that changes its width is a desk\'s')
    const state = async () => ({
      open: await filtersButton(page).getAttribute('aria-expanded'), shown: await filtersFrame(page).isVisible(),
      beside: await list(page).evaluate(cards => cards.classList.contains('beside-filters')),
    })
    const OPEN = { open: 'true', shown: true, beside: true }
    const CLOSED = { open: 'false', shown: false, beside: false }
    const resize = async (width: number, expected: 'true' | 'false') => {
      await page.setViewportSize({ width, height: 800 })
      await expect(filtersButton(page), `at ${width}px`).toHaveAttribute('aria-expanded', expected)
      await drawn(page)
    }
    await page.setViewportSize({ width: FILTERS_BESIDE + 120, height: 800 })
    await open(page)
    expect(await state(), 'loaded wide').toEqual(OPEN)
    await resize(FILTERS_BESIDE - 1, 'false')
    expect(await state(), 'made narrower').toEqual(CLOSED)
    await expect(list(page)).toBeVisible()
    await resize(FILTERS_BESIDE, 'true')
    expect(await state(), 'made wider again').toEqual(OPEN)
    // Hidden by the visitor in a wide window: a crossing and back opens them again.
    await closeFilters(page)
    await resize(FILTERS_BESIDE - 80, 'false')
    await resize(FILTERS_BESIDE + 120, 'true')
    expect(await state(), 'wide again after the visitor had hidden them').toEqual(OPEN)
    // Shown by the visitor in a narrow window: wider, they stand beside the list; narrower again, they close.
    await resize(FILTERS_BESIDE - 80, 'false')
    await openFilters(page)
    expect(await state(), 'shown by the visitor in the list\'s place').toEqual({ open: 'true', shown: true, beside: false })
    await resize(FILTERS_BESIDE + 120, 'true')
    expect(await state(), 'made wider with the filters shown').toEqual(OPEN)
    await expect(list(page)).toBeVisible()
    await resize(FILTERS_BESIDE - 80, 'false')
    expect(await state(), 'made narrower again').toEqual(CLOSED)
    await expect(list(page)).toBeVisible()
    expect(await sideways(page), 'the page scrolls sideways by').toBe(0)
  })

  test('whether the filters are open is kept nowhere: not in the address, not in a cookie, not in a store, and a page loaded again opens as a first one does', async ({ page, context }) => {
    await open(page)
    await expect(tiles(page)).toHaveCount(firstPage(page))
    const asOpened = beside(page)
    const kept = async () => ({
      address: page.url().replace(/^.*\/wingsearch\//, ''), cookies: (await context.cookies()).map(cookie => cookie.name).sort(),
      stored: await page.evaluate(() => [Object.keys(localStorage), Object.keys(sessionStorage)]),
      entries: await page.evaluate(() => history.length), state: await page.evaluate(() => JSON.stringify(history.state)),
    })
    const before = await kept()
    await filtersButton(page).click()
    await expect(filtersButton(page)).toHaveAttribute('aria-expanded', String(!asOpened))
    await drawn(page)
    expect(await kept(), 'what is kept after a press on the button').toEqual(before)
    await page.reload()
    await expect(tiles(page).first()).toBeAttached()
    await expect(filtersButton(page), 'after the page is loaded again').toHaveAttribute('aria-expanded', String(asOpened))
    // Back and Forward do not open or close them either.
    await page.goto('./?nest=platform')
    await expect(page).toHaveURL(/nest=platform/)
    await filtersButton(page).click()
    await expect(filtersButton(page)).toHaveAttribute('aria-expanded', String(!asOpened))
    await filtersButton(page).click()
    await expect(filtersButton(page)).toHaveAttribute('aria-expanded', String(asOpened))
    await drawn(page)
    expect(await page.evaluate(() => history.length), 'two presses add no entry').toBe((await kept()).entries)
  })

  for (const [width, height] of [[1280, 800], [360, 640]] as const) {
    test(`at ${width}x${height} every control of the open filters is whole inside the frame, and the frame does not scroll sideways`, async ({ page, isMobile }) => {
      test.skip(isMobile !== (width < 600), 'each size in the project that has its kind of screen')
      await page.setViewportSize({ width, height })
      await open(page)
      await openFilters(page)
      const form = await box(filtersFrame(page).locator('.filters-form'))
      if (width >= FILTERS_BESIDE) expect(form.width, 'how wide the form is inside the sidebar').toBeCloseTo(288, 0)
      const out = await filtersFrame(page).evaluate(frame => {
        const room = frame.getBoundingClientRect()
        const controls = frame.querySelectorAll('button, input, a, [role="button"], [role="switch"], [role="slider"], mat-select, mat-form-field, .language-button')
        const name = (control: Element) => (control.getAttribute('aria-label') || control.textContent.trim().replace(/\s+/g, ' ') || control.tagName).slice(0, 40)
        const faults: string[] = []
        let looked = 0
        for (const control of Array.from(controls)) {
          const at = control.getBoundingClientRect()
          if (!at.width || !at.height) continue
          looked++
          if (at.left < room.left - 0.5 || at.right > room.right + 0.5)
            faults.push(`"${name(control)}" from ${at.left.toFixed(1)} to ${at.right.toFixed(1)}, the frame from ${room.left.toFixed(1)} to ${room.right.toFixed(1)}`)
        }
        return { looked, faults, wider: frame.scrollWidth - frame.clientWidth }
      })
      expect(out.looked, 'controls of the open filters that were looked at').toBeGreaterThanOrEqual(45)
      expect(out.faults, 'controls that reach out of the frame').toEqual([])
      expect(out.wider, 'the frame scrolls sideways by').toBe(0)
      expect(await sideways(page), 'the page scrolls sideways by').toBe(0)
    })
  }

  // Beside the list a food is a tile. Its picture stands in a box of its own inside the tile, and the
  // keyboard's ring is drawn round the tile, 2px away from it and 3px wide (look-filter-controls.spec.ts
  // holds the ring). So the ring lies on no picture: the tile's own is inside the tile, and a
  // neighbour's is further from the tile than the ring reaches. While a food was a button of a row
  // its picture reached out of the button there, by 4px, to where the ring was drawn.
  test('beside the list a food\'s picture stands inside its tile, with the reach of the keyboard\'s ring free of every picture, and a food that must not be there says so on its picture and in its word', async ({ page, isMobile }) => {
    test.skip(isMobile, 'the filters stand beside the list in a wide window')
    const REACH = 5
    await open(page)
    await openFilters(page)
    expect((await box(filtersFrame(page).locator('.filters-form'))).width, 'how wide the form is inside the sidebar').toBeCloseTo(288, 0)
    const foods = filtersFrame(page).locator('section[aria-labelledby="fg-food"] button.tile')
    const places = await foods.evaluateAll(all => {
      const boxes = all.map(each => ({ own: each.getBoundingClientRect(), picture: each.querySelector('img').getBoundingClientRect() }))
      return all.map((each, at) => {
        const { own, picture } = boxes[at]
        // How far another tile's picture is from this tile's box, at the least: 0 where it reaches into it.
        const others = boxes.filter((_, other) => other !== at).map(({ picture: theirs }) => Math.hypot(
          Math.max(own.left - theirs.right, theirs.left - own.right, 0), Math.max(own.top - theirs.bottom, theirs.top - own.bottom, 0)))
        return {
          food: each.getAttribute('aria-label'), wide: picture.width, tall: picture.height,
          inside: Math.min(picture.left - own.left, own.right - picture.right, picture.top - own.top, own.bottom - picture.bottom),
          nearest: Math.min(...others),
        }
      })
    })
    expect(places.length, 'the foods of the group').toBeGreaterThanOrEqual(7)
    expect(places.filter(at => Math.max(at.wide, at.tall) < 24).map(at => `${at.food}: ${at.wide}px by ${at.tall}px`), 'pictures that are too small to tell').toEqual([])
    expect(places.filter(at => at.inside < -0.1).map(at => `${at.food}: ${(-at.inside).toFixed(2)}px out of its tile`), 'pictures that reach out of their tile').toEqual([])
    expect(places.filter(at => at.nearest < REACH - 0.1).map(at => `${at.food}: a neighbour's picture is ${at.nearest.toFixed(2)}px from the tile`),
      'tiles whose ring would lie on a neighbour\'s picture').toEqual([])

    // Two presses make a food one that must not be there: "not" on its picture, whose edge is
    // dashed, and its word struck through. The picture is the one it was, where it was.
    const fish = foods.filter({ has: page.locator('img[src$="/fish.webp"]') })
    /** Where the picture stands in its tile, and how large it is: a press scrolls the filters, and the tile with them. */
    const inItsTile = () => fish.evaluate(each => {
      const [own, picture] = [each.getBoundingClientRect(), each.querySelector('img').getBoundingClientRect()]
      return [picture.left - own.left, picture.top - own.top, picture.width, picture.height].map(Math.round)
    })
    const before = await inItsTile()
    await fish.click()
    await expect(fish).toHaveAttribute('aria-label', 'fish, on')
    await expect(fish).toHaveAttribute('aria-pressed', 'true')
    await expect(fish.locator('.tile-badge')).toHaveText('on')
    await fish.click()
    await expect(fish).toHaveAttribute('aria-label', 'fish excluded')
    await expect(fish.locator('.tile-badge')).toHaveText('not')
    await expect.poll(() => fish.evaluate(each => [
      getComputedStyle(each.querySelector('.tile-pic')).borderTopStyle, getComputedStyle(each.querySelector('.tile-name')).textDecorationLine,
    ]), 'the edge of the picture and the line through the word').toEqual(['dashed', 'line-through'])
    expect(await inItsTile(), 'where the picture stands in its tile, and how large').toEqual(before)
  })

  test('Tab goes from the band to the search field, the button that clears it, the row\'s two buttons, the filters while they are open, and the list', async ({ page }) => {
    await open(page, './?find=heron')
    await expect(searchBox(page)).toHaveValue('heron')
    const wide = beside(page)
    const parts: string[] = []
    const names: string[] = []
    for (let press = 0; press < 110; press++) {
      await page.keyboard.press('Tab')
      const on = await stop(page)
      if (parts[parts.length - 1] !== on.part) parts.push(on.part)
      if (on.part === 'the search row' || on.part === 'the row under it') names.push(on.name)
      if (on.part === 'the list') break
    }
    expect(parts, 'the parts of the page in the order Tab comes to them').toEqual(
      ['the band', 'the search row', 'the row under it', ...(wide ? ['the filters'] : []), 'the list'])
    expect(names, 'the stops of the two rows').toEqual(['Search birds and bonus cards', 'Clear', wide ? 'Hide filters' : 'Filters', 'Reset'])

    // With the filters in the list's place, Tab goes through them to their foot, whose two buttons are their last stops.
    if (!wide) {
      await openFilters(page)
      await filtersButton(page).focus()
      const inFilters: string[] = []
      const lying: string[] = []
      for (let press = 0; press < 110; press++) {
        await page.keyboard.press('Tab')
        const on = await stop(page)
        if (on.part === 'the row under it') continue
        if (on.part !== 'the filters') break
        inFilters.push(on.name)
        // Nothing the keyboard comes to lies under the search row or under the foot, both of which stay.
        const at = await page.evaluate(() => {
          const control = document.activeElement.getBoundingClientRect()
          const stays = document.querySelector('app-search .fieldrow').getBoundingClientRect()
          const dock = document.querySelector('app-search .dock')
          return { top: control.top, bottom: control.bottom, row: stays.bottom, foot: dock.getBoundingClientRect().top, inFoot: dock.contains(document.activeElement) }
        })
        if (at.top < at.row - 0.5) lying.push(`"${on.name}" begins at ${at.top.toFixed(1)}, under the search row, which ends at ${at.row.toFixed(1)}`)
        if (!at.inFoot && at.bottom > at.foot + 0.5) lying.push(`"${on.name}" ends at ${at.bottom.toFixed(1)}, under the foot, which begins at ${at.foot.toFixed(1)}`)
      }
      expect(inFilters.length, 'stops of the keyboard in the filters').toBeGreaterThanOrEqual(40)
      expect(inFilters.slice(-2).map(name => name.replace(/\d+/, 'N')), 'the last two stops').toEqual(['Show N cards', 'Reset all filters'])
      expect(lying, 'controls that had the keyboard under the search row or under the foot').toEqual([])
    }
  })

  test('the count is told nothing for the filters as the page opens them or as the window\'s width does, a press that shows them once, and the new controls by their own names', async ({ browser, baseURL }) => {
    const told = await counted(browser, baseURL)
    const { page } = told
    const soon = { timeout: 15_000, intervals: [200] }
    /** The names of the controls that were told since the page was last loaded. */
    const sinceLoad = () => {
      const all = told.arrived.map(address => new URL(address).searchParams.get('p'))
      const controls = told.controls()
      return all.slice(all.lastIndexOf('/') + 1).filter(name => controls.includes(name))
    }
    const load = async () => {
      await page.goto('./')
      await expect(tiles(page)).toHaveCount(firstPage(page))
      await expect.poll(() => told.arrived.map(address => new URL(address).searchParams.get('p')).slice(-1)[0], soon).toBe('language-shown-en')
    }
    await load()
    const wide = beside(page)
    await expect(filtersButton(page)).toHaveAttribute('aria-expanded', String(wide))
    // Whatever the page did with the filters as it opened, no visitor pressed anything.
    await page.waitForTimeout(1200)
    expect(sinceLoad(), 'the names of controls when the page has opened').toEqual([])

    const names: string[] = []
    const press = async (control: Locator, name: string | null, what: string) => {
      await control.click()
      if (name) names.push(name)
      await expect.poll(sinceLoad, { message: what, ...soon }).toEqual(names)
    }
    if (wide) {
      await press(filtersButton(page), 'filters-hidden', 'a press that hides the filters')
      await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'false')
      await press(filtersButton(page), 'filters-opened', 'a press that shows them')
      await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'true')
    } else {
      await press(filtersButton(page), 'filters-opened', 'a press that shows the filters')
      await expect(showCards(page)).toBeVisible()
      await press(showCards(page), 'filters-show-cards', 'the button that shows the cards')
      await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'false')
      // Shown again, which was told, and hidden by the row's button.
      await press(filtersButton(page), null, 'a second press that shows them')
      await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'true')
      await press(filtersButton(page), 'filters-hidden', 'a press that hides them')
      await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'false')
      // Shown once more and closed by Escape, which says nothing.
      await press(filtersButton(page), null, 'a third press that shows them')
      await expect(filtersFrame(page)).toBeFocused()
      await page.keyboard.press('Escape')
      await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'false')
    }
    // The field, typed into, says the name it always said; the button that clears it says its own.
    await searchBox(page).fill('heron')
    names.push('search-typed')
    await expect.poll(sinceLoad, { message: 'the search field', ...soon }).toEqual(names)
    await press(clear(page), 'search-cleared', 'the button that clears the field')
    // Reset in the row says the name of the form's Reset.
    await press(rowReset(page), 'filter-reset', 'Reset in the row')
    await page.waitForTimeout(1500)
    expect(sinceLoad(), 'each name once').toEqual(names)

    // A page loaded again: the button of the search row says that it shows the filters, and a window that crosses the width says nothing.
    await load()
    if (wide) {
      await page.setViewportSize({ width: FILTERS_BESIDE - 60, height: 800 })
      await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'false')
      await page.setViewportSize({ width: 1280, height: 800 })
      await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'true')
      await page.waitForTimeout(1200)
      expect(sinceLoad(), 'a window that crosses the width').toEqual([])
      await filtersButton(page).click()
      await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'false')
      await expect.poll(sinceLoad, soon).toEqual(['filters-hidden'])
    }
    await page.evaluate(() => scrollTo(0, 900))
    await expect(inRow(page)).toBeVisible()
    await inRow(page).click()
    await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'true')
    await expect.poll(sinceLoad, { message: 'the button of the search row', ...soon }).toEqual([...(wide ? ['filters-hidden'] : []), 'filters-opened'])
    await leave(told)
  })

  test('every text of the search row, of the row under it and of the filters\' head and foot stands out from its ground, and so do the edges and the ring', async ({ page }) => {
    await open(page, './?find=heron')
    await openFilters(page)
    const faint: string[] = []
    let looked = 0
    for (const root of ['app-search .fieldrow', 'app-search .hintrow', 'app-search .found', 'app-search .filters-head', 'app-search .dock']) {
      const texts = await paintedTexts(page, { root, mark: true })
      // The row under the search row has no ground of its own: its heading and its Reset stand on the
      // page's, which is a picture, so those are held by the pixels under them, the weakest of them.
      await onPictures(page, texts)
      // The marks of one look are numbered from nothing: they are taken off before the next part is looked at.
      await page.evaluate(() => document.querySelectorAll('[data-contrast]').forEach(marked => marked.removeAttribute('data-contrast')))
      looked += texts.length
      for (const text of texts) {
        const ratio = text.weakest ?? text.ratio
        if (ratio === null) faint.push(`"${text.text}" in ${root} stands on a picture that could not be looked at`)
        else if (ratio < text.line) faint.push(`"${text.text}" in ${root}: ${ratio.toFixed(2)} to 1 on ${text.ground}, where ${text.line} is asked`)
      }
    }
    // The cross, the hint, the button's words, the heading, Reset with its funnel, the frame's heading, and the foot's words.
    expect(looked, 'texts that were looked at').toBeGreaterThanOrEqual(8)
    expect(faint).toEqual([])

    const colour = (target: Locator, property: string, pseudo?: string) =>
      target.evaluate((element, [property, pseudo]) => getComputedStyle(element, pseudo || undefined).getPropertyValue(property), [property, pseudo ?? ''])
    const [band, ground, surface, ring] = await Promise.all(['--ws-band', '--ws-ground', '--ws-surface', '--ws-focus'].map(async name => rgbOf(await token(page, name))))
    // What is typed, and the words that stand in the field before anything is typed, on the field's fill.
    const fill = rgbOf(await colour(field(page), 'background-color'))
    expect(contrast(rgbOf(await colour(searchBox(page), 'color')), fill), 'what is typed, on the field').toBeGreaterThanOrEqual(4.5)
    expect(contrast(rgbOf(await colour(searchBox(page), 'color', '::placeholder')), fill), 'the field\'s placeholder, on the field').toBeGreaterThanOrEqual(4.5)
    // Edges: the field's pill on the band, a button of the row on the page, the frame on the page.
    expect(contrast(rgbOf(await colour(field(page), 'border-top-color')), band), 'the edge of the field on the band').toBeGreaterThanOrEqual(3)
    expect(contrast(rgbOf(await colour(filtersButton(page), 'border-top-color')), ground), 'the edge of the row\'s button on the page').toBeGreaterThanOrEqual(3)
    expect(contrast(rgbOf(await colour(filtersFrame(page), 'border-top-color')), ground), 'the edge of the frame on the page').toBeGreaterThanOrEqual(3)
    // The ring, on each ground a control of these parts stands on.
    for (const [name, under] of [['the band', band], ['the page', ground], ['the frame', surface], ['the field', fill]] as const)
      expect(contrast(ring, under), `the ring on ${name}`).toBeGreaterThanOrEqual(3)
    // And each button of these parts shows that ring when the keyboard is on it.
    for (const [what, control] of [['the row\'s button', filtersButton(page)], ['Reset in the row', rowReset(page)], ['the button that clears the field', clear(page)]] as const) {
      await control.focus()
      await page.keyboard.press('Shift+Tab')
      await page.keyboard.press('Tab')
      await expect(control, what).toBeFocused()
      expect([await colour(control, 'outline-style'), await colour(control, 'outline-width'), await colour(control, 'outline-offset')], `the ring on ${what}`).toEqual(['solid', '3px', '2px'])
      expect(rgbOf(await colour(control, 'outline-color')), `the ring's colour on ${what}`).toEqual(ring)
    }
  })

  for (const [code, width, height] of [['de', 360, 640], ['de', 390, 844], ['ja', 360, 640], ['ja', 390, 844], ['de', 1280, 800], ['ja', 1280, 800]] as const) {
    test(`in ${code === 'de' ? 'German' : 'Japanese'} at ${width}x${height} the search row, the row under it and the filters' foot hold their words, and none lies over its neighbour`, async ({ page, context, baseURL, isMobile }) => {
      test.skip(isMobile !== (width < 600), 'each size in the project that has its kind of screen')
      await context.addCookies([{ name: 'language', value: code, url: baseURL }])
      await page.setViewportSize({ width, height })
      await open(page)
      await expect(page.locator('html')).toHaveAttribute('lang', code)
      // Typed, and not in the address: a link with a search text and no language is read in English.
      await searchBox(page).fill('a')
      await expect(clearInPlace(page)).toBeVisible()
      await expect(tiles(page).first()).toBeAttached()
      await drawn(page)
      await page.evaluate(() => document.fonts.ready)
      for (const state of ['closed', 'open']) {
        if (state === 'open') await openFilters(page)
        else await closeFilters(page)
        expect(await sideways(page), `the page scrolls sideways by, with the filters ${state}`).toBe(0)
        const [button, count, reset] = [await box(filtersButton(page)), await box(heading(page)), await box(rowReset(page))]
        expect(apart(button, count) && apart(count, reset) && apart(button, reset), `none of the row's three lies over another, with the filters ${state}`).toBe(true)
        for (const at of [button, count, reset]) expect([at.x >= 0, at.x + at.width <= width], `inside the window, with the filters ${state}`).toEqual([true, true])
        // No word is cut: each is as wide as its words.
        expect(await page.locator('app-search .found > *, app-search .hint, app-search .fieldbtn').evaluateAll(all =>
          all.filter(part => part.scrollWidth > part.clientWidth + 1).map(part => part.textContent.trim().slice(0, 30))), `words that are cut, with the filters ${state}`).toEqual([])
      }
      // The foot, with the filters open: its buttons side by side, whole, inside the frame.
      const frame = await box(filtersFrame(page))
      const buttons = width >= FILTERS_BESIDE ? [await box(footResetInPlace(page))] : [await box(showCards(page)), await box(footResetInPlace(page))]
      if (buttons.length > 1) expect(apart(buttons[0], buttons[1]), 'the foot\'s two buttons are clear of each other').toBe(true)
      for (const at of buttons) expect([at.x >= frame.x, at.x + at.width <= frame.x + frame.width + 0.5], 'a button of the foot is inside the frame').toEqual([true, true])
      expect(await foot(page).locator('button').evaluateAll(all => all.filter(button => button.getBoundingClientRect().width > 0 && button.scrollWidth > button.clientWidth + 1).length), 'buttons of the foot whose words are cut').toBe(0)
      // The hint under the field is whole, on one line or more, inside the window.
      const hint = await box(page.locator('#main-search-hint'))
      expect([hint.x >= 0, hint.x + hint.width <= width], 'the hint is inside the window').toEqual([true, true])
    })
  }
})

// A first visit: nothing is asked. Under the row with the count stands the box of the chips, which
// holds the form's own row and nothing else, and under it the list, with a card on the first
// screen. The controls of the search row and of the row under it take a press at their middle and
// just inside either end, with the filters hidden and shown, and no cookie is written.
// (first-visit.spec.ts holds the line about a first visit's language in the same box, with a list
// of languages of its own, and consent-placement.spec.ts every control of the open filters.)
for (const [width, height] of [[1280, 800], [1000, 800], [390, 844]] as const) {
  test(`on a first visit at ${width}x${height} the list stands under the row with the count, with nothing of the shell's between them, and the two rows' controls take their own presses`, async ({ page, context, isMobile }) => {
    test.skip(isMobile !== (width < 600), 'each size in the project that has its kind of screen')
    await context.clearCookies()
    await page.setViewportSize({ width, height })
    await open(page)
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await expect(page.locator('app-consent')).toHaveCount(0)
    // The box above the list holds the row of chips, with the first visit's line in it, and nothing else.
    const where = await page.locator('app-search section.results > .below-panel').evaluate(above => ({
      holds: Array.from(above.children, part => part.tagName.toLowerCase()), inFilters: !!above.closest('aside.filters'),
      line: !!above.querySelector('app-understood app-first-visit'),
      beforeList: !!(above.compareDocumentPosition(document.querySelector('app-display')) & Node.DOCUMENT_POSITION_FOLLOWING),
    }))
    expect(where).toEqual({ holds: ['app-understood'], inFilters: false, line: true, beforeList: true })
    const [count, cards] = [await box(found(page)), await box(list(page))]
    expect(cards.y, 'the list begins under the row with the count').toBeGreaterThanOrEqual(count.y + count.height)
    expect((await box(tiles(page).first())).y, 'a card begins on the first screen').toBeLessThan(height)
    // The search field and the two buttons of the row under it, three presses each.
    const CONTROLS = 'app-search .fieldrow input.main-field, app-search .found button'
    const presses = await pressesMissed(page, CONTROLS)
    expect(presses.tried).toBe(9)
    expect(presses.missed, 'presses on the two rows\' controls that would miss').toEqual([])
    expect(await sideways(page), 'the page scrolls sideways by').toBe(0)

    // The filters hidden and shown, or shown and hidden: the two rows' controls take their presses either way.
    await page.evaluate(() => scrollTo(0, 0))
    if (width >= FILTERS_BESIDE) await closeFilters(page)
    else await openFilters(page)
    expect((await pressesMissed(page, CONTROLS)).missed, 'presses that would miss once the filters\' button was pressed').toEqual([])
    if (width >= FILTERS_BESIDE) await openFilters(page)
    else await closeFilters(page)
    await drawn(page)
    expect((await pressesMissed(page, CONTROLS)).missed, 'presses that would miss once the filters are as they were').toEqual([])
    expect(await context.cookies(), 'cookies written on a first visit').toEqual([])
  })
}
