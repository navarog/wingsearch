import { Page } from '@playwright/test'
import { FAN_ART_FILTER } from '../src/app/store/fan-art-filter'
import { test, expect, tiles, searchBox, openFilters, showList, filtersFrame, languageName } from './fixtures'
import { QUESTION } from './count-lines'
import { FILTERS_BESIDE } from '../src/app/search/filters-beside'
import { group, step, tile, tileState } from './filter-controls'

// The Fan Art Pack filter narrows the birds to the 255 that have a card in the publisher's Fan Art
// Pack. It is hidden behind one flag (src/app/store/fan-art-filter.ts), because the site has no
// picture of any of those cards. These tests read that flag and hold the site to the state it says:
//
// - hidden, the filters have no switch, no room for one, no Tab stop and no word of it, and nothing
//   narrows the list to the pack: not a link or a bookmark from before, not Back or Forward to an
//   entry made while the switch was there, not the words "fan art" typed into the search box. An
//   address that asks for the filter is put right where it stands, without a new entry.
// - shown, the switch is back with everything it did: its count, the address, a link, the typed phrase.
//
// Only the tests of the state the flag says run; the others are skipped until the flag is changed.
//
// The filters stand beside the list in a window from 1080px wide (src/app/search/filters-beside.ts)
// and in the list's place in a narrower one, where the list is not drawn while they are shown.
// Their foot stays at the lower edge of what is seen of them: it holds Reset at its right end and,
// where the filters stand in the list's place, the button that shows the cards before it.

// Twelve birds have "heron" in a name, seven of them in the pack; Osprey has a platform nest.
const OSPREY = { id: 182, name: 'Osprey' }

/** The address without the site's own start: `?nest=bowl`, `card/182?nest=bowl`, or nothing. */
const address = (page: Page) => page.url().replace(/^.*\/wingsearch\//, '')

/** The figures of the six tiles that carry a count: birds, hummingbirds, bonus cards and the three habitats. */
const figures = (page: Page) => page.locator('.stats-entry .tile-n').allTextContents().then(all => all.map(text => text.trim()))

/** The names on the cards drawn so far, in the order they are drawn. */
const names = (page: Page) => tiles(page).locator('.title').allTextContents().then(all => all.map(text => text.trim()))

/** What a visitor would compare between two windows: the figures and the cards in order. */
const list = async (page: Page) => ({ figures: await figures(page), names: await names(page) })

const fanArtSwitch = (page: Page) => page.locator('.fan-art-toggle')
const reset = (page: Page) => page.getByRole('button', { name: 'Reset all filters' })
/** The button at the foot of the filters that hides them and shows the cards, where they stand in the list's place. */
const showCards = (page: Page) => page.getByRole('button', { name: /^Show \d+ cards?$/ })
/** Whether the filters stand beside the list in this window. */
const beside = (page: Page) => page.viewportSize().width >= FILTERS_BESIDE
/** The "Bird display" select, which ends the form: after the promo packs and the rulings switch, before the foot with Reset. */
const display = (page: Page) => page.getByRole('combobox', { name: 'Bird display' })
/** The switch that adds the rulings to the list: the first of what follows the promo packs. */
const rulings = (page: Page) => page.getByRole('switch', { name: /Official rulings$/ })
/** The last tile of the expansions, which the promo packs follow. */
const lastExpansion = (page: Page) => tile(page, 'Americas expansion')
const lastPack = (page: Page) => tile(page, 'Birds of U.S.A. promo pack')
// The six promo packs are tiles of the filters, in this order, between the expansions' tiles and what follows them.
const PACKS = [
  'Additional Asian Avians promo pack', 'British Birds promo pack', 'Birds of Canada promo pack',
  'Birds of Continental Europe promo pack', 'Birds of New Zealand promo pack', 'Birds of U.S.A. promo pack',
]
/** Tab from the last expansion goes through the six promo packs, one after the other, and stops at nothing else on the way. */
async function tabThroughPacks(page: Page) {
  await lastExpansion(page).focus()
  for (const pack of PACKS) {
    await page.keyboard.press('Tab')
    await expect(tile(page, pack)).toBeFocused()
  }
}
const chips = (page: Page) => page.locator('app-understood .understood-chip')
const chip = (page: Page, label: string) => page.getByRole('button', { name: `Filter understood: ${label}. Remove.`, exact: true })
const notes = (page: Page) => page.locator('app-understood .understood-note')

/** The address is this one and its list is drawn. */
async function settled(page: Page, expected: string) {
  await expect.poll(() => address(page)).toBe(expected)
  await expect(tiles(page).first()).toBeVisible()
}

/** What this view shows, read at its own address in a fresh load. */
async function shownAt(page: Page, link: string) {
  await page.goto(`./${link}`)
  await settled(page, link)
  return list(page)
}

/** The entries of this tab's history. */
const entries = (page: Page) => page.evaluate(() => history.length)

// The cookie question is answered, so that it is not what a test reads. The tests of a first
// visit take the answer away again.
test.beforeEach(async ({ context, baseURL }) => {
  await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
})

test.describe('hidden, the Fan Art Pack filter', () => {
  test.skip(FAN_ART_FILTER, 'the site has the filter: the tests of the filter shown run instead')

  for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [1280, 800], [1920, 1080]]) {
    test(`has no switch in the open filters, and no room for one, at ${width}px`, async ({ page, isMobile }) => {
      test.skip(isMobile !== (width < 600), 'a phone\'s widths in the phone project, the desktop\'s in the desktop project')
      await page.setViewportSize({ width, height })
      await page.goto('./')
      await expect(tiles(page)).toHaveCount(18)
      await openFilters(page)
      const filters = filtersFrame(page)
      // The filters are open, and what stood around the switch is there: the promo packs and the
      // rulings switch before it, the "Bird display" field and Reset after it.
      await expect(lastPack(page)).toBeVisible()
      await expect(rulings(page)).toBeVisible()
      await expect(display(page)).toBeVisible()
      await expect(reset(page)).toBeVisible()

      await expect(page.locator('.fan-art-toggle, .fan-art-wrapper, .fan-art-count')).toHaveCount(0)
      await expect(page.getByText(/fan\s*art/i)).toHaveCount(0)
      await expect(page.getByRole('button', { name: /fan\s*art/i })).toHaveCount(0)
      // What a screen reader is given of the filters, and what a tooltip or a label could say.
      expect(await filters.ariaSnapshot()).not.toMatch(/fan\s*art|palette/i)
      expect(await filters.evaluate(root => Array.from(root.querySelectorAll('*'))
        .flatMap(el => Array.from(el.attributes).map(attribute => attribute.value)).filter(value => /fan\s*art/i.test(value)))).toEqual([])
      // The 255 of the switch's count is nowhere in the filters either.
      await expect(filters.getByText('255', { exact: true })).toHaveCount(0)

      // No room: what follows the promo packs is one more group of the form, as far under the packs
      // as the packs are under the expansions, and it holds the rulings switch and the "Bird display"
      // field and nothing else. The field follows the switch, on its line or right under it, and the
      // foot of the filters follows the group, with Reset in it at the filters' right edge.
      // The foot stays at the lower edge of what is seen of the filters, over what it follows, until
      // their end is in sight: the look is taken with the filters scrolled to their end, by
      // themselves where they stand beside the list and with the page where they stand in the list's place.
      await filters.evaluate(root => {
        root.scrollTop = root.scrollHeight
        root.scrollIntoView({ block: 'end', behavior: 'instant' })
      })
      const edges = (el: Element) => {
        const { top, bottom, right } = el.getBoundingClientRect()
        return { top, bottom, right }
      }
      const sets = await group(page, 'expansions').evaluate(edges)
      const packs = await page.locator('app-search section.fgroup.packs').evaluate(edges)
      const last = await filters.locator('.fgroup.more').evaluate(edges)
      const held = await filters.locator('.fgroup.more').evaluate(more => Array.from(more.children).map(el =>
        ['switch', 'fan-art-wrapper', 'assetPack-wrapper'].find(name => el.classList.contains(name)) ?? el.className))
      // What the group keeps between two of its lines: "right under it" is that far and no further.
      // And what it keeps under its last line, which is all that stands between the field and the foot.
      const [lines, under] = await filters.locator('.fgroup.more').evaluate(more =>
        [parseFloat(getComputedStyle(more).rowGap) || 0, parseFloat(getComputedStyle(more).paddingBottom) || 0])
      const rule = await rulings(page).evaluate(edges)
      const field = await page.locator('.assetPack-wrapper').evaluate(edges)
      const foot = await filters.locator('.dock').evaluate(edges)
      const button = await reset(page).evaluate(edges)
      const whole = await filters.evaluate(edges)
      expect(whole.bottom, 'the end of the filters is in the window').toBeLessThanOrEqual(height + 0.5)
      expect(held, 'what follows the promo packs').toEqual(['switch', 'assetPack-wrapper'])
      expect(last.top - packs.bottom, 'from the promo packs down to what follows them').toBeCloseTo(packs.top - sets.bottom, 0)
      expect(last.top - packs.bottom, 'what follows the promo packs is not over them').toBeGreaterThanOrEqual(-0.5)
      expect(lines, 'what the group keeps between two of its lines').toBeLessThanOrEqual(8)
      expect(field.top - rule.bottom, 'from the rulings switch down to the "Bird display" field').toBeLessThanOrEqual(lines + 0.5)
      expect(field.bottom, 'the "Bird display" field is not above the rulings switch').toBeGreaterThan(rule.top)
      expect(under, 'what the group keeps under its last line').toBeLessThanOrEqual(12)
      expect(last.bottom - field.bottom, 'the "Bird display" field ends the group, but for what the group keeps under its last line')
        .toBeCloseTo(under, 0)
      expect(foot.top - last.bottom, 'from what follows the promo packs down to the foot of the filters').toBeLessThanOrEqual(4.5)
      expect(foot.top - field.bottom, 'the foot of the filters is not over the "Bird display" field').toBeGreaterThanOrEqual(-0.5)
      expect(button.top, 'Reset is in the foot of the filters').toBeGreaterThanOrEqual(foot.top)
      expect(button.bottom, 'Reset is in the foot of the filters').toBeLessThanOrEqual(foot.bottom)
      expect(whole.right - button.right, 'from Reset to the filters\' right edge').toBeGreaterThanOrEqual(10)
      expect(whole.right - button.right, 'from Reset to the filters\' right edge').toBeLessThanOrEqual(20)
      expect(whole.bottom - foot.bottom, 'from the foot to the end of the filters').toBeLessThanOrEqual(4)
    })
  }

  // Up to 460px of window the end of the form is a row that wraps, and what shares a line changes with
  // the width: the "Bird display" field beside the rulings switch, or under it where it does not fit
  // there. Reset stood after the field in such a row, where a lone item stands at the left, and stood
  // there on some of these widths while the switch was drawn. It stands in the foot of the filters
  // now, after the button that shows the cards, and ends the foot on all of them.
  test('keeps Reset at the right end of the foot of the filters at every width up to 460px', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'a phone\'s widths in the phone project')
    // 36 widths: more than the usual time on a busy machine.
    test.setTimeout(120_000)
    await page.setViewportSize({ width: 320, height: 844 })
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(18)
    await openFilters(page)
    await expect(reset(page)).toHaveCount(1)
    await expect(showCards(page)).toHaveCount(1)
    await expect(page.locator('.assetPack-wrapper')).toHaveCount(1)

    for (let width = 320; width <= 460; width += 4) {
      const at = `at ${width}px`
      await page.setViewportSize({ width, height: 844 })
      const row = await reset(page).evaluate(button => {
        button.scrollIntoView({ block: 'center', behavior: 'instant' })
        const { left, right, top, bottom } = button.getBoundingClientRect()
        const foot = button.closest('.dock')
        return {
          fromEdge: button.closest('aside.filters').getBoundingClientRect().right - right,
          // Reset is the last thing in the foot, on one line with the button that shows the cards.
          last: foot.lastElementChild === button,
          afterShow: left - foot.querySelector('.show-cards').getBoundingClientRect().right,
          oneLine: Math.abs((top + bottom) / 2 - (r => (r.top + r.bottom) / 2)(foot.querySelector('.show-cards').getBoundingClientRect())),
          // What a press at its middle would land on.
          pressed: button.contains(document.elementFromPoint((left + right) / 2, (top + bottom) / 2)),
          pageWidth: document.documentElement.scrollWidth,
          field: document.querySelector('.assetPack-wrapper')?.getBoundingClientRect().width,
        }
      })
      expect(row.fromEdge, `from Reset to the filters' right edge ${at}`).toBeGreaterThanOrEqual(10)
      expect(row.fromEdge, `from Reset to the filters' right edge ${at}`).toBeLessThanOrEqual(20)
      expect(row.last, `Reset ends the foot ${at}`).toBe(true)
      expect(row.afterShow, `from the button that shows the cards to Reset ${at}`).toBeGreaterThanOrEqual(0)
      expect(row.oneLine, `Reset and the button that shows the cards are on one line ${at}`).toBeLessThan(1)
      expect(row.pressed, `a press at the middle of Reset lands on it ${at}`).toBe(true)
      expect(row.pageWidth, `the page's width ${at}`).toBeLessThanOrEqual(width)
      // The field keeps its width whatever it stands beside: it does not grow into an empty line.
      expect(row.field, `the "Bird display" field's width ${at}`).toBeCloseTo(176, 0)
    }
  })

  test('leaves Tab from the last expansion to go through the promo packs, the rulings switch and the "Bird display" select to the foot of the filters, which ends with Reset', async ({ page }) => {
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(18)
    await openFilters(page)
    await expect(lastExpansion(page)).toHaveCount(1)

    // The promo packs are tiles, so they are stops after the expansions' tiles, and the rulings
    // switch and the "Bird display" select are the two stops between the packs and the foot of the
    // filters. There is no other. The foot is Reset, and before it, where the filters stand in the
    // list's place, the button that shows the cards.
    await expect(display(page)).toHaveCount(1)
    await tabThroughPacks(page)
    await page.keyboard.press('Tab')
    await expect(rulings(page)).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(display(page)).toBeFocused()
    await expect(showCards(page)).toBeVisible({ visible: !beside(page) })
    if (!beside(page)) {
      await page.keyboard.press('Tab')
      await expect(showCards(page)).toBeFocused()
    }
    await page.keyboard.press('Tab')
    await expect(reset(page)).toBeFocused()
    // Reset is the last stop of the filters.
    await page.keyboard.press('Tab')
    expect(await page.evaluate(() => !!document.activeElement.closest('app-search aside.filters'))).toBe(false)
    await page.keyboard.press('Shift+Tab')
    await expect(reset(page)).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    if (!beside(page)) {
      await expect(showCards(page)).toBeFocused()
      await page.keyboard.press('Shift+Tab')
    }
    await expect(display(page)).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await expect(rulings(page)).toBeFocused()
    for (const pack of [...PACKS].reverse()) {
      await page.keyboard.press('Shift+Tab')
      await expect(tile(page, pack)).toBeFocused()
    }
    await page.keyboard.press('Shift+Tab')
    await expect(lastExpansion(page)).toBeFocused()
  })

  test('is not what a link that asks for it opens: the same list as without it, at the address without it', async ({ page }) => {
    const plain = await shownAt(page, '')
    const herons = await shownAt(page, '?find=heron')
    expect(herons.figures).not.toEqual(plain.figures)
    const before = await entries(page)

    // The filter and a search: the search is kept, the filter is not, and the entry is put right where it stands.
    await page.goto('./?find=heron&fanart=on')
    await settled(page, '?find=heron')
    expect(await list(page)).toEqual(herons)
    expect(await entries(page), 'entries in the history after the link').toBe(before + 1)
    await expect(searchBox(page)).toHaveValue('heron')
    await openFilters(page)
    await expect(fanArtSwitch(page)).toHaveCount(0)
    // A reload stays there, and Back leaves for where the visitor came from.
    await page.reload()
    await settled(page, '?find=heron')
    expect(await list(page)).toEqual(herons)
    await page.goBack()
    await settled(page, '?find=heron')
    expect(await entries(page)).toBe(before + 1)

    // The filter alone: the plain address, and everything.
    await page.goto('./?fanart=on')
    await settled(page, '')
    expect(await list(page)).toEqual(plain)
  })

  test('is left out of a long link, and the rest of the view is kept: text, sets, steps of the eggs, a nest, the language', async ({ page }) => {
    const rest = '?find=reiher&nest=bowl,platform&eggs=2-5&expansion=base,european,oceania&promo=&lang=de'
    const without = await shownAt(page, rest)
    await expect(languageName(page)).toHaveText('Deutsch')
    expect(without.names.length).toBeGreaterThan(0)

    await page.goto('./?find=reiher&nest=bowl,platform&eggs=2-5&fanart=on&expansion=base,european,oceania&promo=&lang=de')
    await settled(page, rest)
    expect(await list(page)).toEqual(without)
    await expect(searchBox(page)).toHaveValue('reiher')
    await expect(languageName(page)).toHaveText('Deutsch')
    await openFilters(page)
    await expect(tile(page, 'cavity nest')).toHaveCount(1)
    expect(await tileState(tile(page, 'cavity nest')), 'the cavity nest, which the link does not name').toBe(0)
    expect(await tileState(tile(page, 'bowl nest')), 'the bowl nest, which the link names').toBe(1)
    // The eggs of the link are the steps from 2 to 5.
    expect(await Promise.all([0, 1, 2, 3, 4, 5, 6].map(n => step(page, 'eggs', n).getAttribute('aria-pressed'))))
      .toEqual(['false', 'false', 'true', 'true', 'true', 'true', 'false'])
    // The link's language and sets are the link's: nothing of them is stored.
    expect((await page.context().cookies()).map(cookie => cookie.name).filter(name => /^(language|expansion\.)/.test(name))).toEqual([])
  })

  test('is left out of a link to a card, which opens, and closing the card shows the list without it', async ({ page }) => {
    const platform = await shownAt(page, '?nest=platform')

    await page.goto(`./card/${OSPREY.id}?nest=platform&fanart=on`)
    await expect(page.getByRole('dialog').locator('app-bird-card .title')).toHaveText(OSPREY.name)
    await expect.poll(() => address(page)).toBe(`card/${OSPREY.id}?nest=platform`)
    // The bird's page is whole, with its "Fan art" part: that is not the filter. (The part says
    // nothing of the bird's card in the Fan Art Pack, of which the site has no picture.)
    await expect(page.getByRole('dialog').locator('app-fan-art')).toHaveCount(1)
    await expect(page.getByRole('dialog').locator('app-fan-art')).not.toContainText('Fan Art Pack')

    const close = page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true })
    await expect(close).toHaveCount(1)
    await close.click()
    await settled(page, '?nest=platform')
    expect(await list(page)).toEqual(platform)
  })

  test('is not brought back by Back or Forward to an entry made while the site had the switch', async ({ page }) => {
    const herons = await shownAt(page, '?find=heron')
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(18)
    const plain = await list(page)

    // An entry as the switch made it, in this tab's history: what a visitor has who pressed the
    // switch before the site hid it and whose tab was loaded again since. The app does not hear of
    // an entry that is only added, so the next thing it writes comes after it.
    await page.evaluate(() => history.pushState(null, '', './?find=heron&fanart=on'))
    await page.evaluate(() => history.pushState(null, '', './?fanart=on'))
    await openFilters(page)
    const bowl = page.getByRole('button', { name: 'bowl nest', exact: true })
    await expect(bowl).toHaveCount(1)
    await bowl.click()
    await expect.poll(() => address(page)).toMatch(/^\?nest=/)
    const afterwards = address(page)
    // The address is written inside the click, and the list is drawn in the page's next pass.
    await expect.poll(() => figures(page)).not.toEqual(plain.figures)
    const narrowed = await list(page)
    expect(narrowed.figures).not.toEqual(plain.figures)
    const all = await entries(page)
    // Hiding the filters where they stand in the list's place is no entry of the history.
    await showList(page)
    expect(await entries(page)).toBe(all)

    // Back to the entry of the filter alone: everything, at the plain address.
    await page.goBack()
    await settled(page, '')
    await expect.poll(() => figures(page)).toEqual(plain.figures)
    expect(await list(page)).toEqual(plain)
    // Back to the entry of a search and the filter: the search, without the filter.
    await page.goBack()
    await settled(page, '?find=heron')
    await expect.poll(() => figures(page)).toEqual(herons.figures)
    expect(await list(page)).toEqual(herons)
    await expect(searchBox(page)).toHaveValue('heron')
    // Forward through the same entries: they were put right where they stand, and none was added.
    await page.goForward()
    await settled(page, '')
    await expect.poll(() => figures(page)).toEqual(plain.figures)
    await page.goForward()
    await settled(page, afterwards)
    await expect.poll(() => figures(page)).toEqual(narrowed.figures)
    expect(await entries(page), 'entries in the history').toBe(all)
    await expect(fanArtSwitch(page)).toHaveCount(0)
  })

  for (const typed of ['fan art', 'fan art pack', 'Fan Art Pack']) {
    test(`is not what "${typed}" typed into the search box asks for: the words are searched as words`, async ({ page }) => {
      await page.goto('./')
      await expect(tiles(page)).toHaveCount(18)
      await searchBox(page).fill(typed)
      await expect.poll(() => address(page)).toBe(`?find=${encodeURIComponent(typed)}`)

      // No card has these words and no name is close to them: the list is empty, as for any such
      // words, and nothing says a filter was understood.
      await expect(tiles(page)).toHaveCount(0)
      await expect(chips(page)).toHaveCount(0)
      await expect(notes(page)).toHaveCount(0)
      expect(await figures(page)).toEqual(['0', '0', '0', '0', '0', '0'])

      // The same from a link, and clearing the box shows everything again.
      await page.reload()
      await expect(searchBox(page)).toHaveValue(typed)
      await expect(tiles(page)).toHaveCount(0)
      await expect(chips(page)).toHaveCount(0)
      await searchBox(page).fill('')
      await expect(tiles(page)).toHaveCount(18)
      expect(address(page)).toBe('')
    })
  }

  test('is not one of the filters a sentence is read as: "wetland fan art" is the wetland birds with "art" in a name', async ({ page }) => {
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(18)
    await searchBox(page).fill('wetland fan art')

    await expect(chip(page, 'Wetland')).toHaveCount(1)
    await expect(chips(page)).toHaveCount(1)
    await expect(notes(page)).toHaveText(['Searched for “art”', 'Not used: “fan”'])
    await expect(tiles(page)).toHaveCount(5)
    expect((await names(page)).sort()).toEqual(['Plumbeous Redstart', 'Purple Gallinule', 'Purple Martin', 'Sand Martin', 'Turkey Vulture'])
  })

  test('is not there for Reset to clear, and the counts at the head of the filters are those of the list without it', async ({ page }) => {
    const plain = await shownAt(page, '')
    const without = await shownAt(page, '?find=heron&nest=platform')
    expect(without.figures).not.toEqual(plain.figures)

    await page.goto('./?find=heron&nest=platform&fanart=on')
    await settled(page, '?find=heron&nest=platform')
    expect(await figures(page)).toEqual(without.figures)

    await openFilters(page)
    await expect(reset(page)).toHaveCount(1)
    await reset(page).click()
    await expect.poll(() => address(page)).toBe('')
    await expect.poll(() => figures(page)).toEqual(plain.figures)
    await showList(page)
    await settled(page, '')
    expect(await list(page)).toEqual(plain)
    await expect(searchBox(page)).toHaveValue('')
  })

  // The "Bird display" field stands where the switch would stand before it, and Reset in the foot of
  // the filters after it. On a first visit the cookie question is unanswered, above the list: each
  // control of the end of the filters still takes a press at its middle, at the two usual sizes
  // and at a width between them.
  for (const [width, height] of [[1280, 800], [1000, 800], [390, 844]]) {
    const size = `${width}x${height}`
    test(`leaves the end of the open filters to its own presses on a first visit, at ${size}`, async ({ page, context, isMobile }) => {
      test.skip(isMobile !== (width < 600), 'a phone\'s widths in the phone project, the desktop\'s in the desktop project')
      await context.clearCookies()
      await page.setViewportSize({ width, height })
      await page.goto('./')
      await expect(tiles(page)).toHaveCount(18)
      const question = page.getByRole('region', { name: QUESTION })
      await expect(question).toBeVisible()
      await openFilters(page)
      // Beside the list the filters leave the question in sight. In the list's place they are
      // drawn and the question is not, until they are hidden again.
      await expect(question).toBeVisible({ visible: beside(page) })
      await page.evaluate(() => document.fonts.ready)

      const pressed = await page.evaluate(() => {
        const filters = 'app-search aside.filters'
        const controls = Array.from(document.querySelectorAll(['button.step', 'button.pill', 'app-filter-range input',
          'section[aria-labelledby="fg-beak"] button.tile', 'section[aria-labelledby="fg-expansions"] button.tile', 'section.packs button.tile',
          '.fgroup.more .switch', '.fgroup.more mat-form-field', 'button[aria-label="Reset all filters"]'].map(each => `${filters} ${each}`).join(', ')))
        const missed: string[] = []
        for (const el of controls) {
          el.scrollIntoView({ block: 'nearest', behavior: 'instant' })
          const box = el.getBoundingClientRect()
          if (!box.width || !box.height) continue
          const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
          if (!hit || !el.contains(hit))
            missed.push(`${el.getAttribute('aria-label') || el.textContent.trim().slice(0, 30) || el.className} would hit `
              + (hit ? `<${hit.tagName.toLowerCase()} class="${hit.className}">` : 'nothing'))
        }
        return { tried: controls.length, missed }
      })
      // The steps of the eggs and of the food cost, the fields and the pills of the two typed ranges,
      // three beaks, five expansions, six promo packs, the rulings switch, the "Bird display" field
      // and Reset. The language's button stands between the bonus cards and the expansions and is
      // not one of these: e2e/language-picker.spec.ts presses it on a first visit.
      // Eleven steps, eleven pills and the flightless birds' button, four fields, fourteen tiles, the switch, the field and Reset.
      expect(pressed.tried, 'controls pressed').toBe(44)
      expect(pressed.missed).toEqual([])
      // The question is still there, unanswered: beside the filters, or back with the list once they are hidden.
      await showList(page)
      await expect(question).toBeVisible()
      await expect(question).toHaveCount(1)
    })
  }
})

test.describe('shown, the Fan Art Pack filter', () => {
  test.skip(!FAN_ART_FILTER, 'the filter is hidden (src/app/store/fan-art-filter.ts): the tests of the hidden filter run instead')

  test('is a switch in the open filters, between the promo packs and the "Bird display" field, with the count of the birds that have a Fan Art card',
    async ({ page }) => {
      await page.goto('./')
      await expect(tiles(page)).toHaveCount(18)
      await openFilters(page)

      await expect(fanArtSwitch(page)).toBeVisible()
      await expect(fanArtSwitch(page)).toContainText('Fan Art Pack')
      await expect(page.locator('.fan-art-count')).toHaveText('255')
      await expect(fanArtSwitch(page)).toHaveAttribute('aria-pressed', 'false')

      // Tab from the last expansion goes through the promo packs and the rulings switch to the
      // switch, and from there through the "Bird display" select to the foot of the filters: Reset,
      // and before it, where the filters stand in the list's place, the button that shows the cards.
      await tabThroughPacks(page)
      await page.keyboard.press('Tab')
      await expect(rulings(page)).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(fanArtSwitch(page)).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(display(page)).toBeFocused()
      if (!beside(page)) {
        await page.keyboard.press('Tab')
        await expect(showCards(page)).toBeFocused()
      }
      await page.keyboard.press('Tab')
      await expect(reset(page)).toBeFocused()
    })

  test('narrows the list to those birds, says so in the address, and Reset clears it', async ({ page }) => {
    const plain = await shownAt(page, '')
    await openFilters(page)
    await expect(fanArtSwitch(page)).toHaveCount(1)
    await fanArtSwitch(page).click()
    await expect.poll(() => address(page)).toBe('?fanart=on')
    await expect(fanArtSwitch(page)).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(() => figures(page).then(all => all[0])).toBe('255')
    const narrowed = await figures(page)
    expect(narrowed).not.toEqual(plain.figures)
    // The birds are the pack's 255, hummingbirds do not pass, and bonus cards do.
    expect(narrowed.slice(0, 3)).toEqual(['255', '0', plain.figures[2]])

    // A link opens the same, and Reset clears the filter.
    await page.reload()
    await settled(page, '?fanart=on')
    expect(await figures(page)).toEqual(narrowed)
    await openFilters(page)
    await expect(fanArtSwitch(page)).toHaveAttribute('aria-pressed', 'true')
    await expect(reset(page)).toHaveCount(1)
    await reset(page).click()
    await expect.poll(() => address(page)).toBe('')
    await expect.poll(() => figures(page)).toEqual(plain.figures)
    await expect(fanArtSwitch(page)).toHaveAttribute('aria-pressed', 'false')
    await showList(page)
    await settled(page, '')
  })

  test('is what "fan art" typed into the search box asks for, under a chip that can be removed', async ({ page }) => {
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(18)
    await searchBox(page).fill('fan art')

    await expect(chip(page, 'Fan Art Pack')).toHaveCount(1)
    await expect.poll(() => figures(page).then(all => all[0])).toBe('255')
    await chip(page, 'Fan Art Pack').click()
    await expect(chips(page)).toHaveCount(0)
    await expect(tiles(page)).toHaveCount(0)
  })
})
