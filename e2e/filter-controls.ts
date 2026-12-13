import { Locator, Page } from '@playwright/test'

// The controls of the filters, as a visitor finds them: a group by its heading, a tile by what it
// is called, a step by its number, a field by its label, a pill by its words, and a chip by what
// it says. What a control is set to is in its name and in `aria-pressed`, so a tile is found here
// by the words its name begins with, whatever it is set to.

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** The form of the filters. It is in the page while the filters are closed too, and not drawn then. */
export const filtersForm = (page: Page) => page.locator('app-search aside.filters .filters-form')

/** The groups of the form in the order of the screen, each by the id its heading ends with. */
export const GROUPS = [
  'kind', 'habitat', 'food', 'nest', 'power', 'eggs', 'points', 'wingspan', 'cost', 'beak', 'bonus', 'language', 'expansions', 'packs',
] as const
export type Group = typeof GROUPS[number]

/** A group of the filters: a section named by its heading. */
export const group = (page: Page, id: Group) => page.locator(`app-search section.fgroup[aria-labelledby="fg-${id}"]`)

/** The line at the head of a group that says what the group has set, or "any". */
export const groupSays = (page: Page, id: Group) => group(page, id).locator('.fhead .now')

/**
 * A tile's name in each state: as it is called, with the number of cards before it where it has
 * one, ", on" after it while it is on, and "… excluded" without a number while it is left out.
 */
export const tileName = (name: string) => new RegExp(`^(\\d+ )?${escaped(name)}(, on| excluded)?$`)

/** A tile by what it is called, whatever it is set to. */
export const tile = (page: Page, name: string): Locator => filtersForm(page).getByRole('button', { name: tileName(name) })

/** What a tile is set to: 0 not a filter, 1 on, 2 the birds that have it are left out. */
export const tileState = async (tile: Locator) => Number(await tile.getAttribute('data-state'))

/** The number on a tile that carries a count of the list. */
export const tileCount = async (tile: Locator) => Number((await tile.locator('.tile-n').textContent()).trim())

/** A step of the eggs or of the food cost, by its number. */
export const step = (page: Page, of: 'eggs' | 'cost', n: number) => group(page, of).locator('button.step').nth(n)

/** A field of a typed range. */
export const rangeField = (page: Page, of: 'points' | 'wingspan', end: 'from' | 'to') => page.locator(`#${of}-${end}`)

/** A pill under the fields of a range, by the words on it ("0–2", "up to 30"). */
export const pill = (page: Page, of: 'points' | 'wingspan', words: string) =>
  group(page, of).locator('button.pill:not(.star)', { hasText: new RegExp(`^\\s*${escaped(words)}\\s*$`) })

/** The button for the birds whose wingspan is printed as a star. */
export const star = (page: Page) => group(page, 'wingspan').locator('button.pill.star')

/** The line under the fields of a range: what is wrong with what was typed, or that no card holds such a number. */
export const rangeSays = (page: Page, of: 'points' | 'wingspan') => page.locator(`#${of}-say`)

/**
 * The rail of the chips of what is set: one line of them, in the row with the count of cards
 * after Reset, or in a window narrower than 700px right under that row. It moves sideways where
 * the chips are wider than it, and it draws no box while nothing is set.
 */
export const chipsRail = (page: Page) => page.locator('app-search .found app-filter-chips')

/** The chips of what is set, in the row with the count of cards. */
export const setChips = (page: Page) => chipsRail(page).locator('button.tag')

/** A chip by its name, which is what it says and what a press does: "fish. Remove.", "not fish. Remove.". */
export const setChip = (page: Page, says: string) => chipsRail(page).locator(`button.tag[aria-label="${says}. Remove."]`)

/** What the chips say, in their order. */
export const chipsSay = (page: Page) =>
  setChips(page).evaluateAll(chips => chips.map(chip => chip.getAttribute('aria-label').replace(/\. Remove\.$/, '')))

/** The number on the button that shows the filters, or 0 where it has none. */
export const setNumber = async (page: Page, button = 'app-search .found .filters-toggle') => {
  const badge = page.locator(`${button} .badge`)
  return await badge.count() ? Number((await badge.textContent()).trim()) : 0
}
