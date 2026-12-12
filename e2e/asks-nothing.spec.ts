import { GOOGLE, NO_GOOGLE, expect, openFilters, test } from './fixtures'

// The site asks a visitor nothing and uses no analytics tag. Until December 2026 a first visit was
// asked whether Google Analytics may count it, the footer had "Cookie settings" to ask again, and
// after "Accept" a page loaded Google's tag. All of that is gone.
//
// These tests open every kind of page, at both sizes (the two projects), as a first visit and as
// a visitor who comes back with a stored "granted" and Google's cookies, and hold each to having
// no question, no "Accept", no "Decline" and no "Cookie settings", to asking no host of Google for
// anything, and to having nothing of a tag in the page. The guard of fixtures.ts fails every test
// of the suite on such a request; here the pages are looked at for it one by one.
// returning-visitor.spec.ts holds what becomes of the stored answer and of Google's cookies.

const PAGES: [string, string, string][] = [
  ['the list', './', '.card-grid .card-tile'],
  ['the list with a search and the filters open', './?find=heron', '.card-grid .card-tile'],
  ['a bird\'s page', 'card/182', '.card-page .sheet .card-content .title'],
  ['a hummingbird\'s page', 'card/2000', '.card-page .sheet .card-content .title'],
  ['a bonus card\'s dialog', 'card/1000', '.card-detail-panel app-bonus-card'],
  ['Birdle', 'birdle', 'app-daily-page h1'],
  ['the address the rules question page had', 'rulings?ask=cowbird', '.card-grid .card-tile'],
]
/** The names the tag put on the page's window. */
const OF_A_TAG = ['gtag', 'dataLayer']

for (const returning of [false, true])
  for (const [what, path, drawn] of PAGES)
    test(`${what}, ${returning ? 'for a visitor who comes back with a stored "granted" and Google\'s cookies' : 'on a first visit'}: `
      + 'nothing asks, nothing is loaded from a host of Google, and no tag is on the page', async ({ page, context, baseURL, guard }) => {
      if (returning) {
        const site = new URL('/', baseURL).href
        await context.addCookies([
          { name: 'consent', value: 'granted', url: baseURL },
          ...['_ga', '_ga_ABC123XYZ', '_gid'].map(name => ({ name, value: 'GA1.1.1.1', url: site })),
        ])
      }
      await page.goto(path)
      await expect(page.locator(drawn).first()).toBeVisible()
      if (what.includes('filters')) await openFilters(page)
      await page.locator('footer').scrollIntoViewIfNeeded()
      await page.waitForLoadState('networkidle')

      // No question, in the page or over it, and no way to one. A dialog hides the page behind it from
      // a screen reader, so the buttons are looked for among everything, hidden or not.
      await expect(page.locator('app-consent')).toHaveCount(0)
      for (const name of ['Accept', 'Decline', 'Cookie settings'])
        await expect(page.getByRole('button', { name, exact: true, includeHidden: true }), `a button "${name}"`).toHaveCount(0)
      await expect(page.locator('.cookie-settings')).toHaveCount(0)
      await expect(page.locator('body')).not.toContainText(/Cookie settings|May Google Analytics|May we count your visit/)

      // Nothing was asked of Google, by the page or by anything it loaded.
      expect(guard.requests.filter(url => GOOGLE.test(url)), NO_GOOGLE).toEqual([])
      expect(await page.evaluate(names => names.filter(name => name in window), OF_A_TAG), 'what a tag puts on the page\'s window').toEqual([])
      expect(await page.locator('script[src], link[href]:not([rel="canonical"]), iframe[src], img[src]').evaluateAll(parts => parts
        .map(part => new URL((part as HTMLScriptElement).src || (part as HTMLLinkElement).href, location.href))
        .filter(address => /^https?:$/.test(address.protocol) && address.origin !== location.origin).map(String)),
      'scripts, style sheets, frames and pictures of another host that the page loads').toEqual([])
    })
