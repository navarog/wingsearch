import { Page } from '@playwright/test'
import { test, expect, searchBox, tiles, birdTile, openFilters } from './fixtures'

// The search field and its clear button sit inside the header of the filter panel, and the header
// opens or closes the panel on every Enter and Space that reaches it. A visitor who typed a name
// and pressed Enter, as people do in a search box, got the filters opened over the result. Here
// the keys of the field and of its clear button stay with them, and the header keeps its own.

const header = (page: Page) => page.locator('mat-expansion-panel-header')
const clearButton = (page: Page) => page.locator('mat-panel-title').getByRole('button', { name: 'Clear', exact: true })

/**
 * The page has answered the last key or click, and nothing in the panel is still opening or
 * closing. The two frames come first: a key press can return before the page has drawn what it
 * did with it, and a panel that is about to move would otherwise be read as one that stayed.
 */
async function settled(page: Page) {
  await page.evaluate(() => new Promise<void>(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve)))))
  await expect.poll(() => page.locator('.mat-expansion-panel-content-wrapper, .mat-expansion-panel-content')
    .evaluateAll(els => els.reduce((n, el) => n + el.getAnimations().length, 0))).toBe(0)
}

/** What a visitor has in front of them: the panel's state, the list, and where its first card is. */
async function view(page: Page) {
  await settled(page)
  return {
    expanded: await header(page).getAttribute('aria-expanded'),
    list: (await tiles(page).locator('.title').allTextContents()).map(name => name.trim()),
    firstCard: await tiles(page).first().boundingBox(),
    scrollY: await page.evaluate(() => window.scrollY),
  }
}

/** Clicks into the search field, as a visitor does, and types. The click must not move the panel. */
async function typeInSearch(page: Page, text: string) {
  await page.locator('mat-panel-title mat-form-field').click()
  await expect(searchBox(page)).toBeFocused()
  await page.keyboard.type(text)
}

for (const panel of ['closed', 'open'] as const) {
  test(`Enter in the search field leaves the filter panel ${panel} and the result where it was`, async ({ page, hasTouch }) => {
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(18)
    if (panel === 'open') await openFilters(page)

    await typeInSearch(page, 'osprey')
    await expect(tiles(page)).toHaveCount(1)
    await expect(birdTile(page, 'Osprey')).toBeVisible()
    const before = await view(page)
    expect(before.expanded).toBe(panel === 'open' ? 'true' : 'false')
    expect(before.list).toEqual(['Osprey'])

    await page.keyboard.press('Enter')
    expect(await view(page)).toEqual(before)
    await expect(searchBox(page)).toHaveValue('osprey')

    if (hasTouch) {
      // A phone: the field gives up the focus, which is what puts the on-screen keyboard away,
      // and takes it back on the next tap.
      await expect(searchBox(page)).not.toBeFocused()
      await page.locator('mat-panel-title mat-form-field').click()
      await expect(searchBox(page)).toBeFocused()
      // A tablet with a hardware keyboard and no mouse is such a device too. Its way back into
      // the field without a tap is Shift+Tab, which lands on the header, and then Tab.
      await page.keyboard.press('Enter')
      await expect(searchBox(page)).not.toBeFocused()
      await page.keyboard.press('Shift+Tab')
      await expect(header(page)).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(searchBox(page)).toBeFocused()
      expect(await view(page)).toEqual(before)
    } else {
      // A desktop: nothing to see. The field keeps the focus, and a second Enter changes nothing either.
      await expect(searchBox(page)).toBeFocused()
      await page.keyboard.press('Enter')
      expect(await view(page)).toEqual(before)
    }
  })
}

test('Space in the search field types a space', async ({ page }) => {
  await page.goto('./')
  await typeInSearch(page, 'common')
  await page.keyboard.press('Space')
  await page.keyboard.type('loon')

  await expect(searchBox(page)).toHaveValue('common loon')
  await expect(birdTile(page, 'Common Loon')).toBeVisible()
  await expect(header(page)).toHaveAttribute('aria-expanded', 'false')
})

for (const key of ['Enter', 'Space']) {
  test(`${key} on the clear button clears the search and leaves the filter panel closed`, async ({ page }) => {
    await page.goto('./')
    await typeInSearch(page, 'osprey')
    await expect(tiles(page)).toHaveCount(1)

    await page.keyboard.press('Tab')
    await expect(clearButton(page)).toBeFocused()
    await page.keyboard.press(key)

    await expect(searchBox(page)).toHaveValue('')
    await expect(tiles(page)).toHaveCount(18)
    await settled(page)
    await expect(header(page)).toHaveAttribute('aria-expanded', 'false')
  })
}

test('the header itself still opens and closes the panel: Tab to it, Enter, Space, and a click', async ({ page }) => {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
  const background = () => header(page).evaluate(el => getComputedStyle(el).backgroundColor)
  const unfocused = await background()

  for (let i = 0; i < 10 && !await header(page).evaluate(el => el === document.activeElement); i++)
    await page.keyboard.press('Tab')
  await expect(header(page)).toBeFocused()
  // The focus shows where it always did: Material marks the header as focused from the keyboard
  // and tints it.
  await expect(header(page)).toHaveClass(/cdk-keyboard-focused/)
  await expect.poll(background).not.toBe(unfocused)

  const scrollY = await page.evaluate(() => window.scrollY)
  for (const [key, expanded] of [['Enter', 'true'], ['Enter', 'false'], ['Space', 'true'], ['Space', 'false']]) {
    await page.keyboard.press(key)
    await expect(header(page)).toHaveAttribute('aria-expanded', expanded)
    await settled(page)
    await expect(header(page)).toBeFocused()
  }
  // Space opened and closed the panel; it did not also scroll the page.
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollY)

  for (const expanded of ['true', 'false']) {
    await header(page).locator('.mat-expansion-indicator').click()
    await expect(header(page)).toHaveAttribute('aria-expanded', expanded)
    await settled(page)
  }
})
