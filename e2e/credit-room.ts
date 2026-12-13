import { Page } from '@playwright/test'

// The room a card's page holds under the credit of its plate.
//
// A page waits for the credit before it shows itself, and a page that is shown with its credit holds no
// room for it where something stands under the plate (credits-gap.spec.ts). A page that had to be shown
// before its credit came holds the room of the longest credit there, so that nothing under the plate
// moves when the credit comes, and says so with a class of its own (`credit-late`, which the page's
// component sets and the page's stylesheet reads).
//
// A test that holds a credit to that room cannot read the room from a page that was shown with its
// credit. It says for the page that the credit was late, and reads what the stylesheet then holds.

/** The room the open page holds for its plate's credit where it is shown before the credit comes, in pixels. The page is left as it was. */
export const roomForALateCredit = (page: Page): Promise<number> => page.locator('.card-page').evaluate(scroller => {
  const said = scroller.classList.contains('credit-late')
  scroller.classList.add('credit-late')
  const room = parseFloat(getComputedStyle(scroller.querySelector('app-page-plate figcaption')).minHeight) || 0
  if (!said) scroller.classList.remove('credit-late')
  return room
})

/** Lays the open page out as a page that was shown before its credit came, for as long as it shows this card or the test's next ones. */
export const asShownBeforeItsCredit = (page: Page): Promise<void> =>
  page.locator('.card-page').evaluate(scroller => scroller.classList.add('credit-late'))
