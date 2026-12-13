import { Page } from '@playwright/test'
import { RULES_PAGE } from '../src/app/store/rules-page'
import { test, expect, tiles, firstPage, searchBox, expectPath, pressesMissed } from './fixtures'

// The rules question page (/rulings: a question in plain words, and the closest rulings the site
// holds) is behind one flag, src/app/store/rules-page.ts. These tests read that flag and hold the
// build to the state it says:
//
// - without the page, the list has no door to it and keeps no gap for one: the band at the page's
//   head has the door "Cards" and the door to the daily puzzle alone. Nothing on any page of the
//   site leads to the rules question page. Its address, with a question or without, shows the list
//   at the list's own address: no dialog, no question left in the address, no console error (the
//   guard of fixtures.ts), and Back leads to where the visitor came from and not round again.
// - with the page, its door is back before the puzzle's and the address shows the page;
//   rules-question.spec.ts has the page's own tests, which run only then.
//
// Only the tests of the state the flag says run; the others are skipped until the flag is changed.

const HOME_TITLE = 'Wingsearch - Wingspan cards search'
// The puzzle's link as a screen reader names it: its name, what it is and what it does.
const PUZZLE = 'Birdle Guess today\'s bird Play'
const OSPREY = 182
/** How tall the row of the band's doors is: a door's 44px, the 2px the row keeps around the doors and its edge of 2px. */
const ROW_OF_DOORS = 52
const ASKED = 'Can the Bronzed Cowbird hold any eggs?'

/** The address without the site's own start: `?find=heron`, `card/182`, or nothing for the list. */
const address = (page: Page) => page.url().replace(/^.*\/wingsearch\//, '')
/** The entries of this tab's history. */
const entries = (page: Page) => page.evaluate(() => history.length)
const puzzleLink = (page: Page) => page.getByRole('link', { name: PUZZLE, exact: true })
/** What stands in the row of the band's doors, by its element: the band's own door "Cards" is the link itself. */
const row = (page: Page) => page.locator('app-site-band nav.doors > *').evaluateAll(parts => parts.map(part => part.tagName.toLowerCase()))
/** The door "Cards", which is the band's own. */
const cardsDoor = (page: Page) => page.locator('app-site-band nav.doors > a.door')

/**
 * Everything in the page as it stands that leads to the rules question page or speaks of it: a link
 * to its address (as written or as the browser resolves it), anything of the page's own, and its
 * words.
 */
const leads = (page: Page) => page.evaluate(() => {
  const found: string[] = []
  for (const el of Array.from(document.querySelectorAll('a[href], area[href], [applink], [routerlink], form[action]'))) {
    const to = el.getAttribute('href') ?? el.getAttribute('applink') ?? el.getAttribute('routerlink') ?? el.getAttribute('action')
    let path = to
    try { path = new URL(to, document.baseURI).pathname } catch { /* as written */ }
    if (/(^|\/)rulings(\.html)?\/?$/.test(path))
      found.push(`<${el.tagName.toLowerCase()} class="${el.className}"> leads to ${to}`)
  }
  for (const el of Array.from(document.querySelectorAll('app-ruling-finder-link, app-ruling-finder, .finder-link, .ruling-finder-panel')))
    found.push(`<${el.tagName.toLowerCase()} class="${el.className}"> is in the page`)
  const said = document.body.innerText.match(/[^\n]*(rules question|closest rulings)[^\n]*/i)
  if (said) found.push(`the page says "${said[0].trim()}"`)
  return found
})

test.describe('without the rules question page', () => {
  test.skip(RULES_PAGE, 'the site has the page: its own tests run instead (rules-question.spec.ts)')

  // A browser that still holds an answer to the cookie question the site once asked. The tests of
  // a first visit take it away again.
  test.beforeEach(async ({ context, baseURL }) => {
    await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
  })

  test('the list has no door to it and no gap for one: the band has "Cards" and the puzzle\'s door alone', async ({ page, isMobile }) => {
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await page.evaluate(() => document.fonts.ready)

    expect(await row(page)).toEqual(['a', 'app-daily-link'])
    await expect(page.getByRole('link', { name: /Rules question/ })).toHaveCount(0)
    expect(await leads(page)).toEqual([])

    // The puzzle's door: its words, its size and where it leads.
    const link = puzzleLink(page)
    await expect(link).toBeVisible()
    await expect(link).toBeInViewport({ ratio: 1 })
    await expect(link).toHaveAttribute('href', '/wingsearch/birdle')
    await expect(link.locator('.name')).toHaveText('Birdle')
    // What the puzzle is stands beside its name where the window has the room, which a phone has not.
    if (isMobile) await expect(link.getByText('Guess today\'s bird')).not.toBeInViewport()
    else await expect(link.getByText('Guess today\'s bird')).toBeInViewport({ ratio: 1 })
    const box = await link.boundingBox()
    const cards = await cardsDoor(page).boundingBox()
    const doors = await page.locator('app-site-band nav.doors').evaluate(nav => {
      const [box, style] = [nav.getBoundingClientRect(), getComputedStyle(nav)]
      const edge = (side: string) => parseFloat(style.getPropertyValue(`border-${side}-width`)) + parseFloat(style.getPropertyValue(`padding-${side}`))
      return { left: box.left + edge('left'), right: box.right - edge('right'), height: box.height }
    })
    // A finger's height, and the two doors share the row between them: no door's width is left empty.
    expect(box.height).toBeGreaterThanOrEqual(44)
    expect(Math.abs(box.width - cards.width), `the doors are ${cards.width} and ${box.width}px wide`).toBeLessThan(1)
    expect(Math.abs(cards.x - doors.left), 'the first door begins where the row does').toBeLessThan(1)
    expect(Math.abs(box.x - (cards.x + cards.width)), 'the puzzle\'s door follows "Cards" directly').toBeLessThan(1)
    expect(Math.abs(box.x + box.width - doors.right), 'the puzzle\'s door ends where the row does').toBeLessThan(1)
    expect(doors.height, 'the row\'s height').toBe(ROW_OF_DOORS)
    // The cards start under it, on the first screen.
    const view = page.viewportSize()
    const card = await tiles(page).first().boundingBox()
    expect(card.y).toBeGreaterThanOrEqual(box.y + box.height)
    expect(card.y).toBeLessThan(view.height)

    await link.click()
    await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
    await expectPath(page, 'birdle')
  })

  test('nothing on a page of the site leads to it: the list, a search, the rulings in the list, a bird, a bonus card, the puzzle', async ({ page }) => {
    const looked: string[] = []
    const look = async (where: string) => {
      expect(await leads(page), where).toEqual([])
      looked.push(where)
    }

    await page.goto('./')
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await look('the list')
    // The footer is the last thing of the list's page (a card has a `.footer` of its own, which is not it).
    await page.locator('app-root > footer').scrollIntoViewIfNeeded()
    await look('the list, at its foot')

    // A search that finds nothing, and the rulings the list itself shows with its gavel switched on:
    // those are rulings in the list, each with its cards and its source, and no way to the page.
    await page.goto('./?find=zzyzxq')
    await expect(searchBox(page)).toHaveValue('zzyzxq')
    await expect(tiles(page)).toHaveCount(0)
    await look('a search that finds nothing')
    await page.goto('./?rulings=on')
    await expect(page.locator('app-ruling-card').first()).toBeVisible()
    await look('the list with its rulings')

    // A bird's page, with its rulings and their links, and a bonus card's dialog.
    await page.goto(`./card/${OSPREY}`)
    await expect(page.getByRole('dialog')).toBeVisible()
    await expect(page.locator('.card-page .rulings').first()).toBeAttached()
    await look('a bird\'s page')
    await page.goto('./card/1000')
    await expect(page.getByRole('dialog')).toBeVisible()
    await look('a bonus card\'s dialog')

    // The puzzle, whose page has a link back to the list.
    await page.goto('./birdle')
    await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
    await look('the puzzle')
    expect(looked).toHaveLength(7)
  })

  // A link, a bookmark or an entry of the history from the time the site had the page. The file the
  // build has for the address is the list's page (tools/card-pages), so the server answers it as it
  // answers a card's address, and the router puts the list's own address in the place of the entry.
  // A question is dropped; what else the address holds is kept, as on any address of the list.
  const BEFORE: [string, string, string, string][] = [
    ['', 'rulings', '', ''],
    [' with a question', `rulings?ask=${encodeURIComponent(ASKED)}`, '', ''],
    [' with a question and a search of the list', 'rulings?ask=pink%20power&find=heron', '?find=heron', 'heron'],
    [' with a question and something that is not the site\'s', 'rulings?ask=pink%20power&utm_source=test', '?utm_source=test', ''],
  ]
  for (const [what, old, list, search] of BEFORE)
    test(`its address from before${what} shows the list at the list's own address, and Back leads where the visitor came from`, async ({ page }) => {
      // Somewhere to come from: a card, opened by its address.
      await page.goto(`./card/${OSPREY}`)
      await expect(page.getByRole('dialog')).toBeVisible()
      const before = await entries(page)

      const answer = await page.goto(`./${old}`)
      expect(answer.status(), 'the server\'s answer for the address').toBe(200)
      await expect(tiles(page).first()).toBeVisible()
      await expect.poll(() => address(page)).toBe(list)
      await expect(searchBox(page)).toHaveValue(search)
      if (!search) await expect(tiles(page)).toHaveCount(firstPage(page))
      // No dialog, the page's or any other, and the list's title in the tab.
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await expect(page).toHaveTitle(HOME_TITLE)
      expect(await leads(page)).toEqual([])
      // It stays so: nothing writes the question back a moment later.
      await page.waitForTimeout(600)
      expect(address(page)).toBe(list)
      expect(page.url()).not.toMatch(/rulings|ask=/)
      await expect(page.getByRole('dialog')).toHaveCount(0)
      // One entry for the load, and the list's address took its place: none was added.
      expect(await entries(page)).toBe(before + 1)

      // Back is the card the visitor came from, and Forward the list again: no entry holds the old address.
      await page.goBack()
      await expectPath(page, `card/${OSPREY}`)
      await expect(page.getByRole('dialog')).toBeVisible()
      await page.goForward()
      await expect(tiles(page).first()).toBeVisible()
      await expect.poll(() => address(page)).toBe(list)
      await expect(page.getByRole('dialog')).toHaveCount(0)
      expect(await entries(page)).toBe(before + 1)
    })

  // An entry of the open page that holds the old address, with a question: Back onto it is no load,
  // the router is told of the address. (The site adds no such entry now. This one is put there as the
  // site wrote it while it had the page.)
  test('Back onto an entry of the open page that holds its address shows the list too, and goes round nothing', async ({ page }) => {
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await page.evaluate(() => history.pushState(history.state, '', 'rulings?ask=pink%20power'))
    await tiles(page).first().click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await expect(page).toHaveURL(/\/wingsearch\/card\/\d+$/)
    const card = address(page)
    const length = await entries(page)

    await page.goBack()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect.poll(() => address(page)).toBe('')
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await page.waitForTimeout(600)
    expect(address(page)).toBe('')
    await expect(page.getByRole('dialog')).toHaveCount(0)

    // Forward is the card again, Back the list, and Back once more the list the visit began on.
    await page.goForward()
    await expect.poll(() => address(page)).toBe(card)
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.goBack()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect.poll(() => address(page)).toBe('')
    await page.goBack()
    await expect.poll(() => address(page)).toBe('')
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(await entries(page)).toBe(length)
  })

  // A first visit: the two doors, the puzzle's and "Cards", each take their own presses, at the
  // middle and just inside either end, and the cards are under the doors, on the first screen.
  // Nothing is asked.
  const FIRST_VISIT: [number, number, boolean][] = [[1280, 800, false], [900, 800, false], [390, 844, true]]
  for (const [width, height, phone] of FIRST_VISIT)
    test(`on a first visit at ${width}x${height} the puzzle's door, alone beside "Cards", takes its own presses, and nothing is asked`, async (
      { page, context, isMobile },
    ) => {
      test.skip(isMobile !== phone, phone ? 'a phone\'s screen' : 'a window on a desk')
      await context.clearCookies()
      await page.setViewportSize({ width, height })
      await page.goto('./')
      await expect(tiles(page)).toHaveCount(firstPage(page))
      await expect(page.locator('app-consent')).toHaveCount(0)
      await page.evaluate(() => document.fonts.ready)

      expect(await row(page)).toEqual(['a', 'app-daily-link'])
      expect(await leads(page)).toEqual([])
      await expect(puzzleLink(page)).toBeInViewport({ ratio: 1 })
      const link = await puzzleLink(page).boundingBox()
      const card = await tiles(page).first().boundingBox()
      expect(card.y, 'the first card starts below the door').toBeGreaterThanOrEqual(link.y + link.height)
      expect(card.y, 'the first card starts on the first screen').toBeLessThan(height)
      expect(link.height).toBeGreaterThanOrEqual(44)

      // Three presses each: the two doors.
      expect(await pressesMissed(page, 'app-site-band nav.doors a')).toEqual({ tried: 6, missed: [] })
      expect(await context.cookies()).toEqual([])

      // The link leads to the puzzle, where nothing is asked either.
      await puzzleLink(page).click()
      await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
      await expectPath(page, 'birdle')
      await expect(page.locator('app-consent')).toHaveCount(0)
    })
})

test.describe('with the rules question page', () => {
  test.skip(!RULES_PAGE, 'the site has no rules question page (src/app/store/rules-page.ts)')

  test.beforeEach(async ({ context, baseURL }) => {
    await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
  })

  test('the band has a door to it, before the puzzle\'s, and its address shows the page with the question', async ({ page }) => {
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(firstPage(page))
    expect(await row(page)).toEqual(['a', 'app-ruling-finder-link', 'app-daily-link'])
    await expect(page.getByRole('link', { name: /Rules question\?/ })).toBeVisible()
    await expect(puzzleLink(page)).toBeVisible()

    const answer = await page.goto(`./rulings?ask=${encodeURIComponent(ASKED)}`)
    expect(answer.status()).toBe(200)
    const finder = page.getByRole('dialog', { name: 'Rules questions' })
    await expect(finder).toBeVisible()
    await expect(finder.getByRole('textbox', { name: 'Ask a rules question' })).toHaveValue(ASKED)
    await expect(page).toHaveURL(/\/wingsearch\/rulings\?ask=/)
    await expect(page).toHaveTitle(/^Rules questions/)
  })
})
