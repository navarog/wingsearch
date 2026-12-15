import { Locator, Page } from '@playwright/test'
import {
  test, expect, expectPath, searchBox, openFilters, showList, filtersButton, filtersFrame, filtersOpen, tiles, languageButton,
} from './fixtures'
import { group, rangeField, tile } from './filter-controls'

// A player using only the keyboard can reach every card tile with Tab. Enter and Space have to
// open it, the dialog has to take the focus and be named after the card, and closing it has to
// put the focus back on the tile. Before this, a tile took the focus and did nothing with it.
// The second half checks that controls which show only an icon say what they are.

const BIRD = { id: 27, name: 'Belted Kingfisher' }
const HUMMINGBIRD = { id: 2000, name: 'Amethyst Woodstar' }
const BONUS = { id: 1000, name: 'Anatomist' }

const dialog = (page: Page) => page.getByRole('dialog')
const isFocused = (tile: Locator) => tile.evaluate(el => el === document.activeElement)
/** The page's next pass has drawn what a key changed: two frames in the page, which that pass comes before. */
const drawn = (page: Page) =>
  page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))

/**
 * Types the card's name into the search box, then presses Tab until its tile has the focus. In a
 * window from 1080px wide the filters are shown beside the list when the page opens, and every
 * control of theirs is a stop between the search row and the list. Their button is the stop before
 * them: Enter on it hides them, as a player does who is on the way to the cards, and the next stops
 * are Reset and the list.
 */
async function tabToTile(page: Page, name: string) {
  await searchBox(page).focus()
  await page.keyboard.type(name)
  // The list of this search, before a key goes to a tile of it. A tile is in sight as soon as the
  // list of the name's first letters is drawn, and the list of its last letters makes a bonus card's
  // tile anew: drawn after Tab and Enter, it took the tile that had the keyboard out of the page, and
  // the card gave the keyboard back to no tile. Measured on 15 Dec 2026 on a page 300 ms late: red
  // in 1 of 48 runs, and in 8 of 24 with the name typed 60 ms a key. No text of the page tells the
  // list of the last letter from the list before it, so the wait is for the pass that draws it.
  await drawn(page)
  const tile = tiles(page).filter({ has: page.locator('.title', { hasText: new RegExp(`^\\s*${name}\\s*$`) }) })
    .locator('mat-card')
  await expect(tile).toBeVisible()
  for (let i = 0; i < 40 && !await isFocused(tile); i++) {
    await page.keyboard.press('Tab')
    if (await isFocused(filtersButton(page)) && await filtersOpen(page)) {
      await page.keyboard.press('Enter')
      await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'false')
      await expect(filtersFrame(page)).toBeHidden()
      await expect(filtersButton(page)).toBeFocused()
    }
  }
  await expect(tile).toBeFocused()
  return tile
}

/** The card's dialog is open, named after the card, and has the focus. */
async function expectDialog(page: Page, card: { id: number, name: string }) {
  await expectPath(page, `card/${card.id}`)
  await expect(dialog(page)).toHaveCount(1)
  await expect(dialog(page)).toHaveAccessibleName(card.name)
  await expect.poll(() => dialog(page).evaluate(el => el.contains(document.activeElement))).toBe(true)
  await expect(dialog(page).getByRole('button', { name: 'Back', exact: true })).toBeAttached()
}

async function closeWithEscape(page: Page, tile: Locator) {
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toHaveCount(0)
  await expectPath(page, '')
  await expect(tile).toBeFocused()
}

for (const [kind, card] of [['bird', BIRD], ['hummingbird', HUMMINGBIRD], ['bonus card', BONUS]] as const) {
  test(`Enter and Space open a ${kind} from its tile`, async ({ page }) => {
    await page.goto('./')
    const tile = await tabToTile(page, card.name)

    await page.keyboard.press('Enter')
    await expectDialog(page, card)
    await closeWithEscape(page, tile)

    const scrollY = await page.evaluate(() => window.scrollY)
    await page.keyboard.press('Space')
    await expectDialog(page, card)
    await closeWithEscape(page, tile)
    // Space opened the card; it did not also scroll the list.
    expect(await page.evaluate(() => window.scrollY)).toBe(scrollY)

    // A screen reader announces the tile as a button with the card's name, not as the whole card's text.
    await expect(tile).toHaveRole('button')
    await expect(tile).toHaveAccessibleName(card.name)
  })
}

test('the focused tile shows a focus ring, and a clicked one does not', async ({ page }) => {
  await page.goto('./')
  const tile = await tabToTile(page, BIRD.name)
  const outline = () => tile.evaluate(el => getComputedStyle(el).outlineStyle)
  expect(await outline()).not.toBe('none')

  await page.keyboard.press('Enter')
  // Escape waits for the card that Enter opens: sooner, nothing hears the key and the card opens after it.
  await expect(dialog(page)).toHaveCount(1)
  await closeWithEscape(page, tile)
  await page.mouse.click(5, 5)
  await tile.click()
  await expect(dialog(page)).toHaveCount(1)
  await page.goBack()
  await expect(dialog(page)).toHaveCount(0)
  expect(await outline()).toBe('none')
})

// Soft assertions, so a run on a build without the names reports each missing one, not the first.
test('the filters name their pictures, the bonus card field, the steps and the fields of the typed ranges', async ({ page }) => {
  await page.goto('./')
  await openFilters(page)
  const panel = filtersFrame(page)

  // Every picture among the filters says what it is, or is marked as decoration.
  const unnamed = await panel.locator('img:not([alt])').evaluateAll(imgs => imgs.map(img => img.getAttribute('src')))
  expect.soft(unnamed).toEqual([])

  // The search field, in the search row, is named by its label. (Every test finds the field by
  // its place, so that a test in another language finds it too: this is where its name is held.)
  await expect.soft(searchBox(page)).toHaveCount(1)
  await expect.soft(searchBox(page)).toHaveAccessibleName('Search birds and bonus cards')

  // The language picker's button, among the filters: a flag and the language's name to the eye,
  // one sentence to a screen reader. The flag has no name of its own.
  const language = languageButton(page)
  await expect.soft(language).toHaveAccessibleName('Language: English')
  await expect.soft(language.locator('img')).toHaveAttribute('alt', '')
  // The expansions are tiles: each a button named by its set, which says that it is on. Its picture
  // stands beside its word, so the picture is decoration.
  for (const name of ['Base game', 'European expansion', 'Oceania expansion', 'Asia', 'Americas expansion']) {
    await expect.soft(tile(page, name)).toHaveAccessibleName(`${name}, on`)
    await expect.soft(tile(page, name).locator('img')).toHaveAttribute('alt', '')
  }

  await expect.soft(page.getByRole('combobox', { name: 'Search birds by applicable bonus cards' })).toBeVisible()

  // A step of the eggs and of the food cost is a button named by its number and what it counts.
  const steps = (of: 'eggs' | 'cost') => group(page, of).getByRole('button').evaluateAll(els => els.map(el => el.getAttribute('aria-label')))
  expect.soft(await steps('eggs')).toEqual(['0 eggs', '1 egg', '2 eggs', '3 eggs', '4 eggs', '5 eggs', '6 eggs'])
  expect.soft(await steps('cost')).toEqual(['food cost 0', 'food cost 1', 'food cost 2', 'food cost 3'])
  // The two fields of a typed range are named by their labels, inside a group named by its heading.
  for (const [of, heading] of [['points', 'Points'], ['wingspan', 'Wingspan']] as const) {
    await expect.soft(group(page, of)).toHaveAccessibleName(heading)
    await expect.soft(rangeField(page, of, 'from')).toHaveAccessibleName('From')
    await expect.soft(rangeField(page, of, 'to')).toHaveAccessibleName('To')
  }
  expect.soft(await panel.getByRole('slider').count(), 'sliders among the filters').toBe(0)

  // The open picker: a dialog with a name, the keyboard in its named search field, and each
  // language a button named by its own name and its English one. Each flag is beside its
  // language's name, so it is decoration there.
  await language.focus()
  await page.keyboard.press('Enter')
  const picker = page.getByRole('dialog', { name: 'Language', exact: true })
  await expect.soft(picker).toBeVisible()
  await expect.soft(picker.getByRole('searchbox', { name: 'Search languages' })).toBeFocused()
  const german = picker.getByRole('button', { name: /^Deutsch German/ })
  await expect.soft(german).toBeVisible()
  await expect.soft(german.locator('img')).toHaveAttribute('alt', '')
  expect.soft(await picker.locator('img:not([alt=""])').count(), 'pictures of the open picker that have a name').toBe(0)
  await page.keyboard.press('Escape')
  await expect.soft(picker).toHaveCount(0)
  await expect.soft(language).toBeFocused()
})

test('ruling source links say where the ruling was published', async ({ page }) => {
  // On a phone a bird's related rulings are folded under their heading, and a link in a closed fold
  // has no name to ask for: the fold is opened first, as a reader of those rulings opens it.
  const unfold = async () => {
    for (const line of await dialog(page).locator('details.related:not([open]) > summary').all()) await line.click()
  }

  // Belted Kingfisher has a ruling from Facebook; Anatomist has rulings from the Stonemaier Games
  // website and from BoardGameGeek.
  await page.goto(`./card/${BIRD.id}`)
  await expect.soft(dialog(page)).toHaveAccessibleName(BIRD.name)
  await unfold()
  // In the last part of a ruling, which keeps the source's icon and the mark of the note on one line.
  const birdSources = dialog(page).locator('.ruling > .marks > a[href]')
  expect.soft(await birdSources.count()).toBeGreaterThan(0)
  for (const link of await birdSources.all())
    await expect.soft(link).toHaveAccessibleName(/^Ruling source: \S/)
  await expect.soft(dialog(page).getByRole('link', { name: 'Ruling source: Facebook' }).first()).toBeAttached()

  await page.goto(`./card/${BONUS.id}`)
  await expect.soft(dialog(page)).toHaveAccessibleName(BONUS.name)
  await expect.soft(dialog(page).getByRole('link', { name: 'Ruling source: Stonemaier Games' }).first()).toBeAttached()
  await expect.soft(dialog(page).getByRole('link', { name: 'Ruling source: BoardGameGeek' }).first()).toBeAttached()

  // A source that is not a web page is an icon with a tooltip, named the same way. European Honey
  // Buzzard's is the Oceania rulebook.
  await page.goto('./card/120')
  await expect.soft(dialog(page)).toHaveAccessibleName('European Honey Buzzard')
  await unfold()
  await expect.soft(dialog(page).getByRole('img', { name: 'Ruling source: Oceania Expansion rulebook' }).first())
    .toBeAttached()
})

test('ruling panels in the list name their source links', async ({ page }) => {
  await page.goto('./')
  await openFilters(page)
  await page.locator('.rulings-toggle').click()
  await expect(page.locator('.rulings-toggle')).toHaveAttribute('aria-checked', 'true')
  // Where the filters stand in the list's place, the list is drawn again once they are hidden.
  await showList(page)
  const sources = page.locator('app-ruling-card .ruling-header > a')
  await expect.soft(sources.first()).toBeVisible()
  const names = await sources.evaluateAll(links => links.map(a => a.getAttribute('aria-label')))
  expect.soft(names.filter(name => !/^Ruling source: \S/.test(name ?? ''))).toEqual([])
})
