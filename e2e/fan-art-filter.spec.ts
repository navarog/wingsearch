import { Page } from '@playwright/test'
import { FAN_ART_FILTER } from '../src/app/store/fan-art-filter'
import { test, expect, tiles, searchBox, openFilters, languageName } from './fixtures'
import { QUESTION } from './count-lines'
import { workbooksAlone } from './workbook-only'

// The Fan Art Pack filter narrows the birds to the 255 that have a card in the publisher's Fan Art
// Pack. It is hidden behind one flag (src/app/store/fan-art-filter.ts), because the site has no
// picture of any of those cards. These tests read that flag and hold the site to the state it says:
//
// - hidden, the panel has no switch, no room for one, no Tab stop and no word of it, and nothing
//   narrows the list to the pack: not a link or a bookmark from before, not Back or Forward to an
//   entry made while the switch was there, not the words "fan art" typed into the search box. An
//   address that asks for the filter is put right where it stands, without a new entry.
// - shown, the switch is back with everything it did: its count, the address, a link, the typed phrase.
//
// Only the tests of the state the flag says run; the others are skipped until the flag is changed.

// Twelve birds have "heron" in a name, seven of them in the pack; Osprey has a platform nest.
const OSPREY = { id: 182, name: 'Osprey' }

/** The address without the site's own start: `?nest=bowl`, `card/182?nest=bowl`, or nothing. */
const address = (page: Page) => page.url().replace(/^.*\/wingsearch\//, '')

/** The figures of the stats bar: bonus cards, hummingbirds, birds and the three habitats. */
const figures = (page: Page) => page.locator('.stats-entry').allTextContents().then(all => all.map(text => text.trim()))

/** The names on the cards drawn so far, in the order they are drawn. */
const names = (page: Page) => tiles(page).locator('.title').allTextContents().then(all => all.map(text => text.trim()))

/** What a visitor would compare between two windows: the figures and the cards in order. */
const list = async (page: Page) => ({ figures: await figures(page), names: await names(page) })

const panel = (page: Page) => page.locator('mat-expansion-panel')
const fanArtSwitch = (page: Page) => page.locator('.fan-art-toggle')
const reset = (page: Page) => page.getByRole('button', { name: 'Reset all filters' })
/** The "Bird display" select, which stands between the promo packs and Reset. */
const display = (page: Page) => page.getByRole('combobox', { name: 'Bird display' })
const expansions = (page: Page) => page.getByRole('combobox', { name: 'Expansions' })
const lastPack = (page: Page) => page.getByRole('button', { name: 'Birds of U.S.A. promo pack', exact: true })
// The six promo packs are buttons of the panel, in this order, between the Expansions list and what follows them.
const PACKS = [
  'Additional Asian Avians promo pack', 'British Birds promo pack', 'Birds of Canada promo pack',
  'Birds of Continental Europe promo pack', 'Birds of New Zealand promo pack', 'Birds of U.S.A. promo pack',
]
/** Tab from the Expansions list goes through the six promo packs, one after the other, and stops at nothing else on the way. */
async function tabThroughPacks(page: Page) {
  await expansions(page).focus()
  for (const pack of PACKS) {
    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name: pack, exact: true })).toBeFocused()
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
    test(`has no switch in the open panel, and no room for one, at ${width}px`, async ({ page, isMobile }) => {
      test.skip(isMobile !== (width < 600), 'a phone\'s widths in the phone project, the desktop\'s in the desktop project')
      await page.setViewportSize({ width, height })
      await page.goto('./')
      await expect(tiles(page)).toHaveCount(18)
      await openFilters(page)
      // The panel is open, and what stood around the switch is there: the promo packs before it,
      // the "Bird display" field and Reset after it.
      await expect(lastPack(page)).toBeVisible()
      await expect(display(page)).toBeVisible()
      await expect(reset(page)).toBeVisible()

      await expect(page.locator('.fan-art-toggle, .fan-art-wrapper, .fan-art-count')).toHaveCount(0)
      await expect(page.getByText(/fan\s*art/i)).toHaveCount(0)
      await expect(page.getByRole('button', { name: /fan\s*art/i })).toHaveCount(0)
      // What a screen reader is given of the panel, and what a tooltip or a label could say.
      expect(await panel(page).ariaSnapshot()).not.toMatch(/fan\s*art|palette/i)
      expect(await panel(page).evaluate(root => Array.from(root.querySelectorAll('*'))
        .flatMap(el => Array.from(el.attributes).map(attribute => attribute.value)).filter(value => /fan\s*art/i.test(value)))).toEqual([])
      // The 255 of the switch's count is nowhere in the panel either.
      await expect(panel(page).getByText('255', { exact: true })).toHaveCount(0)

      // No room: the "Bird display" field follows the promo packs, on their line or right under it,
      // and Reset follows the field, on its line or right under it, at the panel's right edge.
      const edges = (el: Element) => {
        const { top, bottom, right } = el.getBoundingClientRect()
        return { top, bottom, right }
      }
      const packs = await lastPack(page).locator('xpath=ancestor::div[1]').evaluate(edges)
      const field = await page.locator('.assetPack-wrapper').evaluate(edges)
      const button = await reset(page).evaluate(edges)
      const whole = await panel(page).evaluate(edges)
      expect(field.top - packs.bottom, 'from the promo packs down to the "Bird display" field').toBeLessThanOrEqual(4.5)
      expect(field.bottom, 'the "Bird display" field is not above the promo packs').toBeGreaterThan(packs.top)
      expect(button.top - field.bottom, 'from the "Bird display" field down to Reset').toBeLessThanOrEqual(4.5)
      expect(button.bottom, 'Reset is not above the "Bird display" field').toBeGreaterThan(field.top)
      expect(whole.right - button.right, 'from Reset to the panel\'s right edge').toBeGreaterThanOrEqual(20)
      expect(whole.right - button.right, 'from Reset to the panel\'s right edge').toBeLessThanOrEqual(30)
      expect(whole.bottom - Math.max(button.bottom, field.bottom), 'from the lower of the two to the panel\'s foot').toBeLessThanOrEqual(20)
    })
  }

  // Up to 460px the foot of the panel is a row that wraps, and what shares a line changes with the width:
  // the "Bird display" field beside the promo packs, or under them where it does not fit there, and Reset
  // after it. A lone item of that row stands at the left, where Reset stood on some of these widths while
  // the switch was drawn. Without the switch it ends its line on all of them.
  test('keeps Reset at the right end of its line at every width up to 460px', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'a phone\'s widths in the phone project')
    // 36 widths: more than the usual time on a busy machine.
    test.setTimeout(120_000)
    await page.setViewportSize({ width: 320, height: 844 })
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(18)
    await openFilters(page)
    await expect(reset(page)).toHaveCount(1)
    await expect(page.locator('.assetPack-wrapper')).toHaveCount(1)

    for (let width = 320; width <= 460; width += 4) {
      const at = `at ${width}px`
      await page.setViewportSize({ width, height: 844 })
      const row = await reset(page).evaluate(button => {
        button.scrollIntoView({ block: 'center', behavior: 'instant' })
        const { left, right, top, bottom } = button.getBoundingClientRect()
        return {
          fromEdge: button.closest('mat-expansion-panel').getBoundingClientRect().right - right,
          // What a press at its middle would land on.
          pressed: button.contains(document.elementFromPoint((left + right) / 2, (top + bottom) / 2)),
          pageWidth: document.documentElement.scrollWidth,
          field: document.querySelector('.assetPack-wrapper')?.getBoundingClientRect().width,
        }
      })
      expect(row.fromEdge, `from Reset to the panel's right edge ${at}`).toBeGreaterThanOrEqual(20)
      expect(row.fromEdge, `from Reset to the panel's right edge ${at}`).toBeLessThanOrEqual(30)
      expect(row.pressed, `a press at the middle of Reset lands on it ${at}`).toBe(true)
      expect(row.pageWidth, `the page's width ${at}`).toBeLessThanOrEqual(width)
      // The field keeps its width whatever it stands beside: it does not grow into an empty line.
      expect(row.field, `the "Bird display" field's width ${at}`).toBeCloseTo(144, 0)
    }
  })

  test('leaves Tab from the Expansions list to go through the promo packs and the "Bird display" select to Reset', async ({ page }) => {
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(18)
    await openFilters(page)
    await expect(expansions(page)).toHaveCount(1)

    // The promo packs are buttons, so they are stops between the two, and the "Bird display" select
    // is the one stop between the packs and Reset. There is no other.
    await expect(display(page)).toHaveCount(1)
    await tabThroughPacks(page)
    await page.keyboard.press('Tab')
    await expect(display(page)).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(reset(page)).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await expect(display(page)).toBeFocused()
    for (const pack of [...PACKS].reverse()) {
      await page.keyboard.press('Shift+Tab')
      await expect(page.getByRole('button', { name: pack, exact: true })).toBeFocused()
    }
    await page.keyboard.press('Shift+Tab')
    await expect(expansions(page)).toBeFocused()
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

  test('is left out of a long link, and the rest of the view is kept: text, sets, a slider, a nest, the language', async ({ page }) => {
    // German as its workbook has it: the language is here for the address to carry, and the panel's
    // buttons are asked for by the names they have without a translation.
    await workbooksAlone(page.context(), 'de')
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
    await expect(page.getByRole('button', { name: 'cavity nest', exact: true })).toHaveCount(1)
    expect(await page.getByRole('button', { name: 'cavity nest', exact: true }).evaluate(button => !!button.closest('.inactive'))).toBe(true)
    expect(await page.getByRole('button', { name: 'bowl nest', exact: true }).evaluate(button => !!button.closest('.inactive'))).toBe(false)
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

  test('is not there for Reset to clear, and the counts in the panel\'s header are those of the list without it', async ({ page }) => {
    const plain = await shownAt(page, '')
    const without = await shownAt(page, '?find=heron&nest=platform')
    expect(without.figures).not.toEqual(plain.figures)

    await page.goto('./?find=heron&nest=platform&fanart=on')
    await settled(page, '?find=heron&nest=platform')
    expect(await figures(page)).toEqual(without.figures)

    await openFilters(page)
    await expect(reset(page)).toHaveCount(1)
    await reset(page).click()
    await settled(page, '')
    await expect.poll(() => figures(page)).toEqual(plain.figures)
    expect(await list(page)).toEqual(plain)
    await expect(searchBox(page)).toHaveValue('')
  })

  // The "Bird display" field and Reset stand where the switch's row was. On a first visit the
  // cookie question is under the panel: each control of the panel's foot still takes a press at
  // its middle, at the two usual sizes and at a width between them.
  for (const [width, height] of [[1280, 800], [1000, 800], [390, 844]]) {
    const size = `${width}x${height}`
    test(`leaves the foot of the open panel to its own presses on a first visit, at ${size}`, async ({ page, context, isMobile }) => {
      test.skip(isMobile !== (width < 600), 'a phone\'s widths in the phone project, the desktop\'s in the desktop project')
      await context.clearCookies()
      await page.setViewportSize({ width, height })
      await page.goto('./')
      await expect(tiles(page)).toHaveCount(18)
      await expect(page.getByRole('region', { name: QUESTION })).toBeVisible()
      await openFilters(page)
      await page.evaluate(() => document.fonts.ready)

      const pressed = await page.evaluate(() => {
        const controls = Array.from(document.querySelectorAll('mat-expansion-panel .flex-column.justify-end .pointer, '
          + 'mat-expansion-panel .flex-column.justify-end mat-form-field, mat-expansion-panel .ngx-slider-pointer, '
          + 'mat-expansion-panel button[aria-label="Reset all filters"]'))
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
      // The rulings switch, two beaks, the expansions, six promo packs, the "Bird display" field,
      // eight slider handles and Reset. The language's button stands between the beaks and the
      // expansions and is not one of these: e2e/language-picker.spec.ts presses it on a first visit.
      expect(pressed.tried, 'controls pressed').toBeGreaterThanOrEqual(20)
      expect(pressed.missed).toEqual([])
      await expect(page.getByRole('region', { name: QUESTION })).toHaveCount(1)
    })
  }
})

test.describe('shown, the Fan Art Pack filter', () => {
  test.skip(!FAN_ART_FILTER, 'the filter is hidden (src/app/store/fan-art-filter.ts): the tests of the hidden filter run instead')

  test('is a switch in the open panel, between the promo packs and the "Bird display" field, with the count of the birds that have a Fan Art card',
    async ({ page }) => {
      await page.goto('./')
      await expect(tiles(page)).toHaveCount(18)
      await openFilters(page)

      await expect(fanArtSwitch(page)).toBeVisible()
      await expect(fanArtSwitch(page)).toContainText('Fan Art Pack')
      await expect(page.locator('.fan-art-count')).toHaveText('255')
      await expect(fanArtSwitch(page)).toHaveAttribute('aria-pressed', 'false')

      // Tab from the Expansions list goes through the promo packs to the switch, and from there
      // through the "Bird display" select to Reset.
      await tabThroughPacks(page)
      await page.keyboard.press('Tab')
      await expect(fanArtSwitch(page)).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(display(page)).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(reset(page)).toBeFocused()
    })

  test('narrows the list to those birds, says so in the address, and Reset clears it', async ({ page }) => {
    const plain = await shownAt(page, '')
    await openFilters(page)
    await expect(fanArtSwitch(page)).toHaveCount(1)
    await fanArtSwitch(page).click()
    await settled(page, '?fanart=on')
    await expect(fanArtSwitch(page)).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(() => figures(page).then(all => all[2])).toBe('255')
    const narrowed = await figures(page)
    expect(narrowed).not.toEqual(plain.figures)
    // Bonus cards pass, hummingbirds do not, and the birds are the pack's 255.
    expect(narrowed.slice(0, 3)).toEqual([plain.figures[0], '0', '255'])

    // A link opens the same, and Reset clears the filter.
    await page.reload()
    await settled(page, '?fanart=on')
    expect(await figures(page)).toEqual(narrowed)
    await openFilters(page)
    await expect(fanArtSwitch(page)).toHaveAttribute('aria-pressed', 'true')
    await expect(reset(page)).toHaveCount(1)
    await reset(page).click()
    await settled(page, '')
    await expect.poll(() => figures(page)).toEqual(plain.figures)
    await expect(fanArtSwitch(page)).toHaveAttribute('aria-pressed', 'false')
  })

  test('is what "fan art" typed into the search box asks for, under a chip that can be removed', async ({ page }) => {
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(18)
    await searchBox(page).fill('fan art')

    await expect(chip(page, 'Fan Art Pack')).toHaveCount(1)
    await expect.poll(() => figures(page).then(all => all[2])).toBe('255')
    await chip(page, 'Fan Art Pack').click()
    await expect(chips(page)).toHaveCount(0)
    await expect(tiles(page)).toHaveCount(0)
  })
})
