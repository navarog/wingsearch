import type { Locator, Page } from '@playwright/test'

// The form for a better translation is on GitHub, and no test goes there. A page of these tests has
// a `window.open` of the test's own, which writes down what it was asked to open and opens nothing;
// the test then reads the addresses.

/** Where the form is: a new issue of the site's repository. */
export const FORM_ADDRESS = 'https://github.com/navarog/wingsearch/issues/new'

/** Gives the page a `window.open` that writes down what it is asked for. Call it before the page is loaded. */
export const noTabs = (page: Page) => page.addInitScript(() => {
  const tabs: string[][] = []
  Object.assign(window, { tabsAskedFor: tabs })
  window.open = (...asked: unknown[]) => { tabs.push(asked.map(String)); return null }
})

/** What the page asked to open, in order: the address, the tab's name and what the tab may do. */
export const tabs = (page: Page) => page.evaluate(() => (window as unknown as { tabsAskedFor: string[][] }).tabsAskedFor)

/** An address of the form as its parts: where it is (`at`), and what it fills in. */
export const form = (address: string): { [part: string]: string } => {
  const url = new URL(address)
  return { at: url.origin + url.pathname, ...Object.fromEntries(url.searchParams) }
}

/** Whether a press at the middle of the control would be the control's. */
export const takesPress = (control: Locator) => control.evaluate(el => {
  const at = el.getBoundingClientRect()
  const hit = document.elementFromPoint(at.left + at.width / 2, at.top + at.height / 2)
  return !!hit && el.contains(hit)
})
