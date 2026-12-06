import { Page } from '@playwright/test'
import { test, expect, tiles, openFilters } from './fixtures'
import { QUESTION } from './count-lines'

// The visit-counting question used to float in the bottom corner. On a first visit it lay over
// the bottom of the open filter panel: at 1280x800 over the promo packs, the Fan Art Pack toggle
// and part of Reset, and on a phone over the language and expansion choices, the packs and Reset.
// A tap meant for one of those landed on the question instead. These tests open the panel with
// the question still unanswered and check, for every control in it, that the point a tap at its
// centre would hit belongs to that control.

const banner = (page: Page) => page.getByRole('region', { name: QUESTION })

/**
 * Everything in the panel a player can tap: the toggles (`.pointer`), the language help icon, the
 * text and select fields, the slider handles and the buttons. A text field counts as its whole form
 * field, because a tap on its floating label is a tap on the field.
 */
const CONTROLS = [
  '.pointer',
  '[appanalyticsevent="Show language support"]',
  'mat-form-field',
  '.ngx-slider-pointer',
  'button',
].map(s => `mat-expansion-panel ${s}`).join(', ')

interface Miss { control: string, x: number, y: number, hit: string }

/**
 * The controls whose centre, where they are now, is on screen but would send a tap to something
 * else. With `scroll`, each control is first scrolled to the bottom edge of the screen, which is
 * where scrolling down to reach it, or tabbing to it, leaves it.
 */
function misses(page: Page, scroll: boolean): Promise<{ checked: number, misses: Miss[] }> {
  return page.evaluate(([selector, scroll]) => {
    const describe = (el: Element) => (el.getAttribute('aria-label') || el.getAttribute('eventlabel')
      || el.querySelector('img')?.getAttribute('alt') || el.textContent.trim().replace(/\s+/g, ' ').slice(0, 30) || el.tagName.toLowerCase())
      + ` <${el.tagName.toLowerCase()} class="${el.className}">`
    const found: Miss[] = []
    let checked = 0
    for (const el of Array.from(document.querySelectorAll(selector as string))) {
      if (scroll) el.scrollIntoView({ block: 'end', behavior: 'instant' })
      const box = el.getBoundingClientRect()
      if (!box.width || !box.height) continue
      const x = box.left + box.width / 2
      const y = box.top + box.height / 2
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue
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
  await expect(tiles(page)).toHaveCount(18)
  await expect(banner(page)).toBeVisible()
  await openFilters(page)
  await page.evaluate(() => document.fonts.ready)
}

async function expectEveryControlReachable(page: Page) {
  await openPanelOnFirstVisit(page)

  const asOpened = await misses(page, false)
  expect(asOpened.checked, 'controls on screen as the panel opens').toBeGreaterThan(10)
  expect(asOpened.misses, 'controls a tap would miss as the panel opens').toEqual([])

  const scrolled = await misses(page, true)
  expect(scrolled.checked, 'controls checked after scrolling to each').toBeGreaterThan(40)
  expect(scrolled.misses, 'controls a tap would miss once scrolled to the bottom of the screen').toEqual([])

  // The question is still there to answer.
  await expect(banner(page)).toHaveCount(1)
}

test('with the question unanswered, every control of the open filter panel takes its own taps', async ({ page }) => {
  await expectEveryControlReachable(page)
})

test.describe('at 320px wide', () => {
  test.use({ viewport: { width: 320, height: 568 } })

  test('every control of the open filter panel takes its own taps', async ({ page }) => {
    await expectEveryControlReachable(page)
  })
})

test('the question can be answered after scrolling past the panel', async ({ page }) => {
  await openPanelOnFirstVisit(page)
  const decline = banner(page).getByRole('button', { name: 'Decline' })
  await decline.scrollIntoViewIfNeeded()
  await expect(decline).toBeInViewport()
  await decline.click()
  await expect(banner(page)).toHaveCount(0)
})

test('a first visit still shows the question and a card on the first screen, one clear of the other', async ({ page }) => {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
  await expect(banner(page)).toBeInViewport({ ratio: 1 })
  const question = await banner(page).boundingBox()
  const panel = await page.locator('mat-expansion-panel').boundingBox()
  const card = await tiles(page).first().boundingBox()
  expect(card.y, 'the first card starts on the first screen').toBeLessThan(page.viewportSize().height)
  expect(question.y, 'the question starts below the search panel').toBeGreaterThanOrEqual(panel.y + panel.height)
  expect(card.y, 'the first card starts below the question').toBeGreaterThanOrEqual(question.y + question.height)
})

test('reopened from the footer at the end of the full list, the question is on screen', async ({ page }) => {
  await page.goto('./')
  await banner(page).getByRole('button', { name: 'Decline' }).click()
  await expect(banner(page)).toHaveCount(0)

  // The whole list, so reaching the footer makes the infinite scroll load more cards under it.
  // A tap the moment the footer comes on screen: Playwright's own click waits for the link to stop
  // moving, which it does not while cards keep loading above it.
  await page.getByRole('button', { name: 'Cookie settings' }).evaluate((link: HTMLElement) => {
    window.scrollTo(0, document.documentElement.scrollHeight)
    link.click()
  })
  await expect(banner(page)).toBeInViewport({ ratio: 1 })
  // Still there once the loading the scroll set off has settled.
  await page.waitForTimeout(1500)
  await expect(banner(page)).toBeInViewport({ ratio: 1 })
  await banner(page).getByRole('button', { name: 'Decline' }).click()
  await expect(banner(page)).toHaveCount(0)
})
