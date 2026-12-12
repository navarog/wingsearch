/**
 * The two containers of a bird's page, by the names the page's code has for them: "Card", with the
 * card and what it says, and "Bird", with what the site has of the bird itself. The pair of
 * buttons in the page's bar leads to them, and the count is told which of the two was pressed.
 * This file imports nothing, so that whatever reads the names can read it as it is.
 */
export const PAGE_PARTS = ['card', 'bird'] as const
export type PagePart = typeof PAGE_PARTS[number]
