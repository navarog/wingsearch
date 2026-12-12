import { Page } from '@playwright/test'
import { Told, leave, visitor } from './analytics-stand-in'
import { Walked, birdPage, birdPart, birdle, list, listens, panel, staysHere } from './controls-walk'
import { ZONE } from './daily'
import { test, expect } from './fixtures'

// What Google Analytics is told while a visitor uses the controls of the site: the events of one
// walk through them (controls-walk.ts), each with its label, for a visitor who accepted, and
// nothing at all for a visitor who has not answered the cookie question or who declined.
//
// The count without cookies is told of the same controls, by names of its own, for every visitor
// (count-controls.spec.ts takes the same walk for that). The two know nothing of each other, and
// this file is what holds that: the lists below are what Analytics was told of this walk before
// the count knew a control, event for event, so the test is the same test on a build from before
// and on one from after. Google's hosts are answered by a stand-in (analytics-stand-in.ts); the
// walk is made at the tests' own address, where nothing is counted.

/**
 * The list's own event, which no control of a walk sends: the list tells Analytics 'Scroll cards'
 * for each page of cards it takes. The filters stand beside the list in a wide window, and the
 * walk through the filters brings the page down to a control low in them, which is a scroll that
 * the list hears: its eighteen cards end near the window's lower edge there, so it takes its next
 * cards and says so. That walk alone leaves the event out of what it compares. Every other walk
 * holds it like any event: the list's walk scrolls over a list that has no card more to take,
 * which tells nothing. When the list takes cards and what it tells of it is held by
 * list-end.spec.ts.
 */
const LISTS_OWN = 'Scroll cards'

/**
 * A hit as the walk writes an event: its name, its label where it has one, and its numbers.
 * `besideTheList` is the walk through the filters, which leaves the list's own event out.
 */
const heard = (told: Told, besideTheList: boolean) => told.hits.filter(hit => !besideTheList || hit.get('en') !== LISTS_OWN).map(hit => [
  hit.get('en'), ...(hit.get('ep.label') ? [`label=${hit.get('ep.label')}`] : []),
  ...[...hit].filter(([key]) => key.startsWith('epn.')).map(([key, value]) => `${key.slice(4)}=${value}`),
].join(' '))

const SCREENS: [screen: string, walk: (page: Page, phone: boolean, said: Walked) => Promise<void>, besideTheList?: boolean][] = [
  ['the search and the filter panel', (page, _phone, said) => panel(page, said), true],
  ['the list, a bonus card and the rules question page', (page, _phone, said) => list(page, said)],
  ['a bird\'s page', birdPage],
  ['the part about the bird', (page, _phone, said) => birdPart(page, said)],
  ['Birdle', (page, _phone, said) => birdle(page, said)],
]

for (const [screen, walk, besideTheList = false] of SCREENS) {
  test(`${screen}: a visitor who accepted is told to Analytics event for event, with the labels the events always had`, async ({ browser, baseURL, isMobile }) => {
    const told = await visitor(browser, baseURL, 'granted', ZONE)
    await staysHere(told.context)
    const said = listens()
    await walk(told.page, isMobile, said)

    await expect.poll(() => heard(told, besideTheList), { timeout: 10_000 }).toEqual(said.google)
    // An event of a control is in the category it always was in, and one of a game of Birdle in none.
    for (const hit of told.hits.filter(hit => hit.get('en') !== 'page_view'))
      expect(hit.get('ep.category'), hit.get('en')).toBe(hit.get('en').startsWith('puzzle_') ? '' : 'engagement')
    // And nothing of the count's own names.
    for (const address of told.attempts)
      expect(decodeURIComponent(address))
        .not.toMatch(/filter-|card-opened|link-source|card-link|birdle-(sheet|hint|share|link)|view-(list|card|rulings)|language-shown|count\.invalid|goatcounter/)
    await leave(told)
  })

  for (const consent of [undefined, 'denied'] as const)
    test(`${screen}: a visitor who ${consent ? 'declined' : 'has not answered'} is told to Analytics in nothing`, async ({ browser, baseURL, isMobile }) => {
      const told = await visitor(browser, baseURL, consent, ZONE)
      await staysHere(told.context)
      await walk(told.page, isMobile, listens())
      await told.page.waitForTimeout(500)

      expect(told.attempts, 'requests to a host of Google\'s').toEqual([])
      expect(await told.page.evaluate(() => typeof (window as never)['dataLayer'])).toBe('undefined')
      await leave(told)
    })
}
