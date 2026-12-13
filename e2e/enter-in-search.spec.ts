import { Page } from '@playwright/test'
import { test, expect, searchBox, tiles, birdTile, openFilters, closeFilters, filtersButton, filtersFrame, filtersOpen, firstPage } from './fixtures'
import { FILTERS_BESIDE } from '../src/app/search/filters-beside'

// The search field stands in a row of its own at the window's top, with the button that clears it.
// It used to sit inside the header of a filter panel, and that header opened or closed the panel on
// every Enter and Space that reached it: a visitor who typed a name and pressed Enter, as people do
// in a search box, got the filters opened over the result. Here the keys of the field and of its
// clear button stay with them, whether the filters are shown or hidden, and the button that shows
// and hides the filters keeps its own.

const clearButton = (page: Page) => page.locator('app-search .fieldrow').getByRole('button', { name: 'Clear', exact: true })

/** Whether the filters stand beside the list in this window, where they are open when the page opens, or in the list's place. */
const beside = (page: Page) => page.viewportSize().width >= FILTERS_BESIDE

/**
 * The page has answered the last key or click. The two frames come first: a key press can return
 * before the page has drawn what it did with it, and filters that are about to be shown or hidden
 * would otherwise be read as filters that stayed.
 */
async function settled(page: Page) {
  await page.evaluate(() => new Promise<void>(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve)))))
}

/**
 * What a visitor has in front of them: whether the filters show, the list, where its first card is
 * and where the page stands. Where the filters stand in the list's place the list is in the page
 * and not drawn, and its first card has no place.
 */
async function view(page: Page) {
  await settled(page)
  return {
    expanded: await filtersButton(page).getAttribute('aria-expanded'),
    list: (await tiles(page).locator('.title').allTextContents()).map(name => name.trim()),
    firstCard: await tiles(page).first().boundingBox(),
    scrollY: await page.evaluate(() => window.scrollY),
  }
}

/** The filters shown or hidden, whichever way the page opened them. */
const setFilters = (page: Page, shown: boolean) => shown ? openFilters(page) : closeFilters(page)

/** Clicks into the search field, as a visitor does, and types. The click must not show or hide the filters. */
async function typeInSearch(page: Page, text: string) {
  await searchBox(page).click()
  await expect(searchBox(page)).toBeFocused()
  await page.keyboard.type(text)
}

for (const filters of ['hidden', 'shown'] as const) {
  test(`Enter in the search field leaves the filters ${filters} and the result where it was`, async ({ page, hasTouch }) => {
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await setFilters(page, filters === 'shown')
    // The list is in sight beside the filters and while they are hidden, and not drawn while they stand in its place.
    const listInSight = filters === 'hidden' || beside(page)

    await typeInSearch(page, 'osprey')
    await expect(tiles(page)).toHaveCount(1)
    if (listInSight) await expect(birdTile(page, 'Osprey')).toBeVisible()
    const before = await view(page)
    expect(before.expanded).toBe(filters === 'shown' ? 'true' : 'false')
    expect(before.list).toEqual(['Osprey'])
    expect(before.firstCard !== null, 'the first card has a place where the list is in sight').toBe(listInSight)

    await page.keyboard.press('Enter')
    expect(await view(page)).toEqual(before)
    await expect(searchBox(page)).toHaveValue('osprey')

    if (hasTouch) {
      // A phone: the field gives up the focus, which is what puts the on-screen keyboard away,
      // and takes it back on the next tap.
      await expect(searchBox(page)).not.toBeFocused()
      await searchBox(page).click()
      await expect(searchBox(page)).toBeFocused()
      // A tablet with a hardware keyboard and no mouse is such a device too. Its way back into
      // the field without a tap is Tab, which lands on the button that clears the field, and then
      // Shift+Tab. Both are in the search row, so the page stays where it is.
      await page.keyboard.press('Enter')
      await expect(searchBox(page)).not.toBeFocused()
      await page.keyboard.press('Tab')
      await expect(clearButton(page)).toBeFocused()
      await page.keyboard.press('Shift+Tab')
      await expect(searchBox(page)).toBeFocused()
      expect(await view(page)).toEqual(before)
    } else {
      // A desktop: nothing to see. The field keeps the focus, and a second Enter changes nothing either.
      await expect(searchBox(page)).toBeFocused()
      await page.keyboard.press('Enter')
      expect(await view(page)).toEqual(before)
    }

    // Where the filters stand in the list's place, the list that is shown again is the one the search found.
    if (!listInSight) {
      await closeFilters(page)
      await expect(birdTile(page, 'Osprey')).toBeVisible()
      await expect(tiles(page)).toHaveCount(1)
    }
  })
}

test('Space in the search field types a space', async ({ page }) => {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  const shown = await filtersOpen(page)
  await typeInSearch(page, 'common')
  await page.keyboard.press('Space')
  await page.keyboard.type('loon')

  await expect(searchBox(page)).toHaveValue('common loon')
  await expect(birdTile(page, 'Common Loon')).toBeVisible()
  await settled(page)
  await expect(filtersButton(page), 'the filters are as the page opened them').toHaveAttribute('aria-expanded', String(shown))
})

for (const key of ['Enter', 'Space']) {
  test(`${key} on the clear button clears the search and leaves the filters as they were, hidden or shown`, async ({ page }) => {
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(firstPage(page))
    const opened = await filtersOpen(page)

    // As the page opened them, and then the other way.
    for (const shown of [opened, !opened]) {
      await setFilters(page, shown)
      await typeInSearch(page, 'osprey')
      await expect(tiles(page)).toHaveCount(1)

      await page.keyboard.press('Tab')
      await expect(clearButton(page)).toBeFocused()
      await page.keyboard.press(key)

      await expect(searchBox(page)).toHaveValue('')
      // A first page of cards: 20 beside the filters, and 18 across the page where they are hidden.
      await expect(tiles(page)).toHaveCount(firstPage(page, shown ? 'as the page opens' : 'hidden'))
      // The button is gone with the text, and the keyboard is in the field it cleared.
      await expect(clearButton(page)).toHaveCount(0)
      await expect(searchBox(page)).toBeFocused()
      await settled(page)
      await expect(filtersButton(page), `the filters, which were ${shown ? 'shown' : 'hidden'}`)
        .toHaveAttribute('aria-expanded', String(shown))
    }
  })
}

// The header of the filter panel was a button that opened and closed the panel, by a key and by a
// click on its arrow. The button of the row under the search row shows and hides the filters now.
test('the filters\' own button shows and hides them: Tab to it, Enter, Space, and a click', async ({ page }) => {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  const button = filtersButton(page)
  const opened = await filtersOpen(page)
  expect(opened, 'the filters are open as the page opens where they stand beside the list').toBe(beside(page))
  const ringed = () => button.evaluate(el => el.matches(':focus-visible') && getComputedStyle(el).outlineStyle !== 'none')
  expect(await ringed(), 'no ring before the keyboard is on the button').toBe(false)

  for (let i = 0; i < 10 && !await button.evaluate(el => el === document.activeElement); i++)
    await page.keyboard.press('Tab')
  await expect(button).toBeFocused()
  // The keyboard shows on it by a ring.
  expect(await ringed(), 'a ring with the keyboard on the button').toBe(true)

  const scrollY = await page.evaluate(() => window.scrollY)
  let rowAt: number | null = null
  let shown = opened
  for (const key of ['Enter', 'Enter', 'Space', 'Space']) {
    await page.keyboard.press(key)
    shown = !shown
    await expect(button).toHaveAttribute('aria-expanded', String(shown))
    await expect(button).toHaveAccessibleName(shown ? 'Hide filters' : 'Filters')
    if (shown) await expect(filtersFrame(page)).toBeVisible()
    else await expect(filtersFrame(page)).toBeHidden()
    await settled(page)
    if (shown && !beside(page)) {
      // Filters that open in the list's place take the keyboard, and Shift+Tab leads back to their button.
      await expect(filtersFrame(page)).toBeFocused()
      for (let i = 0; i < 3 && !await button.evaluate(el => el === document.activeElement); i++) await page.keyboard.press('Shift+Tab')
    }
    await expect(button).toBeFocused()
    // The button's row stands where the first press left it: beside the list that is where it
    // stood, and in the list's place the page is brought to the row when the filters open.
    const at = await button.evaluate(el => el.getBoundingClientRect().top)
    rowAt ??= at
    expect(at, `where the button stands after ${key}`).toBe(rowAt)
  }
  // Space showed and hid the filters; it did not also scroll the page.
  if (beside(page)) expect(await page.evaluate(() => window.scrollY)).toBe(scrollY)

  for (const expanded of [!opened, opened]) {
    await button.click()
    await expect(button).toHaveAttribute('aria-expanded', String(expanded))
    if (expanded) await expect(filtersFrame(page)).toBeVisible()
    else await expect(filtersFrame(page)).toBeHidden()
    await settled(page)
  }
})
