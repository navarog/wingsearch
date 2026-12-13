import { Page } from '@playwright/test'
import { test, expect, tiles, openFilters, closeFilters, firstPage } from './fixtures'
import { FILTERS_BESIDE } from '../src/app/search/filters-beside'

// The visit-counting question used to float in the bottom corner. On a first visit it lay over
// the bottom of the open filters: at 1280x800 over the promo packs, the Fan Art Pack toggle
// and part of Reset, and on a phone over the language and expansion choices, the packs and Reset.
// A tap meant for one of those landed on the question instead. The site asks no question any
// more. These tests open the filters on a first visit and check, for every control in them and for
// the controls of the search row and of the row under it, that the point a tap at its centre would
// hit belongs to that control.

/**
 * Everything in the filters a player can tap: the buttons (the tiles, the steps, the pills under
 * a typed range, the language picker's and the foot's among them), the switches, the fields of
 * the typed ranges, and the text and select fields. A switch is named by its class, because the
 * Fan Art Pack's is no `button`: it is an element with a role, which a build that draws it
 * (src/app/store/fan-art-filter.ts) has among the filters. A text field of Material's counts as
 * its whole form field, because a tap on its floating label is a tap on the field. Before them
 * the search field, and the buttons of the search row and of the row under it, the chips of what
 * is set among them.
 */
const CONTROLS = [
  'app-search .fieldrow input', 'app-search .fieldrow button', 'app-search .found button',
  ...['.switch', 'mat-form-field', '.rng-fields input', 'button'].map(s => `app-search aside.filters ${s}`),
].join(', ')

interface Miss { control: string, x: number, y: number, hit: string }

/**
 * The controls whose centre, where they are now, is on screen but would send a tap to something
 * else. With `scroll`, each control is first scrolled to the bottom edge of the screen, which is
 * where scrolling down to reach it, or tabbing to it, leaves it.
 *
 * Two parts of the page stay while the rest scrolls under them: the search row at the window's top
 * and the foot of the filters at their lower edge. What lies under one of them is not on screen,
 * as what lies under the window's edge is not: a visitor scrolls it out from under, and a control
 * that is scrolled to stops clear of both (the page keeps that room: filters-frame.scss).
 */
function misses(page: Page, scroll: boolean): Promise<{ checked: number, misses: Miss[] }> {
  return page.evaluate(([selector, scroll]) => {
    const describe = (el: Element) => (el.getAttribute('aria-label')
      || el.querySelector('img')?.getAttribute('alt') || el.textContent.trim().replace(/\s+/g, ' ').slice(0, 30) || el.tagName.toLowerCase())
      + ` <${el.tagName.toLowerCase()} class="${el.className}">`
    const found: Miss[] = []
    let checked = 0
    const stays = ['app-search .fieldrow', 'app-search aside.filters .dock'].map(part => document.querySelector(part))
    /** Under the search row or under the filters' foot, and no part of either. */
    const under = (el: Element, x: number, y: number) => stays.some(part => {
      const box = part?.getBoundingClientRect()
      return !!box && box.height > 0 && !part.contains(el) && x >= box.left && x < box.right && y >= box.top && y < box.bottom
    })
    for (const el of Array.from(document.querySelectorAll(selector as string))) {
      if (scroll) el.scrollIntoView({ block: 'end', behavior: 'instant' })
      const box = el.getBoundingClientRect()
      if (!box.width || !box.height) continue
      const x = box.left + box.width / 2
      const y = box.top + box.height / 2
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue
      // Scrolled to, a control must be clear of both; as the page stands, one under them is not on screen.
      if (!scroll && under(el, x, y)) continue
      checked++
      const hit = document.elementFromPoint(x, y)
      if (!hit || !(el === hit || el.contains(hit)))
        found.push({ control: describe(el), x: Math.round(x), y: Math.round(y), hit: hit ? describe(hit) : 'nothing' })
    }
    return { checked, misses: found }
  }, [CONTROLS, scroll] as const)
}

async function openPanelOnFirstVisit(page: Page) {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await openFilters(page)
  await page.evaluate(() => document.fonts.ready)
}

async function expectEveryControlReachable(page: Page) {
  await openPanelOnFirstVisit(page)

  const asOpened = await misses(page, false)
  expect(asOpened.checked, 'controls on screen as the filters open').toBeGreaterThan(10)
  expect(asOpened.misses, 'controls a tap would miss as the filters open').toEqual([])

  const scrolled = await misses(page, true)
  expect(scrolled.checked, 'controls checked after scrolling to each').toBeGreaterThan(40)
  expect(scrolled.misses, 'controls a tap would miss once scrolled to the bottom of the screen').toEqual([])
}

test('on a first visit every control of the open filters takes its own taps', async ({ page }) => {
  await expectEveryControlReachable(page)
})

test.describe('at 320px wide', () => {
  test.use({ viewport: { width: 320, height: 568 } })

  test('every control of the open filters takes its own taps', async ({ page }) => {
    await expectEveryControlReachable(page)
  })
})

test('a first visit shows a card on the first screen, below the row with the count of cards', async ({ page }) => {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  const row = await page.locator('app-search .found').boundingBox()
  const card = await tiles(page).first().boundingBox()
  expect(card.y, 'the first card starts on the first screen').toBeLessThan(page.viewportSize().height)
  expect(card.y, 'the first card starts below the row with the count of cards').toBeGreaterThanOrEqual(row.y + row.height)
})
