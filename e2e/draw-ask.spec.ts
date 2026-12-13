import { BrowserContext, Page } from '@playwright/test'
import { ACCOUNT, NO_PICTURE, PLACE_FRAGMENT, PLACE_TEXTS } from '../src/app/art-wanted/draw-ask-words'
import { paintedTexts } from './contrast'
import { ZONE, answerOf, at, guess, openDaily, rows } from './daily'
import {
  BIRD, BONUS, CARRYING, Card, GO_ON, HUMMINGBIRD, NO_CARD, OPENS, PLATES, ROWS, SECOND, WITH_PLATE, WORDS, ask, askPanel, data, formOf, frames,
  open, placeGone, placeOf, placeOpen, sign, wrapper,
} from './draw-ask'
import { COUNTER, test, expect, expectPath, pressesMissed, tiles, firstPage } from './fixtures'
import { goOnTo, shows } from './open-page'

// The place the sign under a card opens (src/app/art-wanted/draw-ask.component): what a hand-made
// picture of this bird is asked to be, in a few lines, and then the one link that leaves the site,
// to the form a picture is sent with. It lies over the card's page and its address is the card's own
// with the place's name after a `#`, so the address can be copied, Back from it is the card's page,
// and the file that answers it is the card's page as the build writes it.
//
// Here, on the build: what the place holds, its one link, its ways out and where each ends, the
// address on a fresh visit, the keyboard, what the address shows for a bird without a sign, for a
// bonus card and for a number that is no card, its words in another language, its size on a phone,
// a first visit, and the road from a card that is open over the daily puzzle. What its words say
// is held to the form by test/draw-ask.test.mjs, and what the count is told by count-met.spec.ts.
//
// No test loads the form. The one test that follows the link for real opens a browser profile of
// its own, in which the form's address is answered here.

const ROBBIE: Record<string, unknown> = data('extra-assets.json').robbie
/** Whether the site has no painted picture of a card's bird: it is asked for, and has neither a plate nor a drawing. */
const noPicture = (card: Card) => CARRYING.some(carrying => carrying.id === card.id) && !(card.id in ROBBIE)

/** A visitor who comes back with what they have stored. */
const returning = (context: BrowserContext, baseURL: string, more: Record<string, string> = {}) =>
  context.addCookies(Object.entries(more).map(([name, value]) => ({ name, value, url: baseURL })))

const tidy = (text: string) => text.replace(/\s+/g, ' ').trim()
/** What the place holds, as it is drawn: its headings, its texts in their order, its links, its buttons, and what follows what. */
const holds = (page: Page) => ask(page).evaluate(el => {
  const tidy = (text: string) => text.replace(/\s+/g, ' ').trim()
  const link = el.querySelector('a')
  const after = (one: Element, other: Element) => !!(one.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING)
  const texts = Array.from(el.querySelectorAll('p, li')).filter(text => !text.querySelector('a, button'))
  return {
    headings: Array.from(el.querySelectorAll('h1, h2, h3, h4, h5, h6, [role=heading]')).map(heading => `${heading.localName}: ${tidy(heading.textContent)}`),
    above: texts.filter(text => after(text, link)).map(text => tidy(text.textContent)),
    below: texts.filter(text => after(link, text)).map(text => tidy(text.textContent)),
    links: Array.from(el.querySelectorAll('a')).map(a => ({
      href: a.getAttribute('href'), target: a.target, rel: a.rel.split(' ').sort().join(' '), name: a.getAttribute('aria-label'), words: tidy(a.textContent),
    })),
    buttons: Array.from(el.querySelectorAll('button, [role=button]')).map(button => tidy(button.textContent)),
    others: el.querySelectorAll('img, picture, svg:not(mat-icon svg), input, select, textarea, form, iframe').length,
  }
})
/** What the place of a card holds: the bird in its one heading, what is asked, the link to the form, the way back and the line about the account. */
const holdsOf = (card: Card, name = card.name) => ({
  headings: [`h2: ${WORDS} ${name}`],
  above: PLACE_TEXTS.filter(text => text !== NO_PICTURE || noPicture(card)),
  below: [ACCOUNT],
  links: [{ href: formOf(card), target: '_blank', rel: 'noopener noreferrer', name: `${GO_ON} (${OPENS})`, words: GO_ON }],
  buttons: ['Close'],
  others: 0,
})
const close = (page: Page) => ask(page).getByRole('button', { name: 'Close', exact: true })
const goOn = (page: Page) => ask(page).locator('a')
/** The address: the path under the site's folder, and what follows a `#`. */
const address = (page: Page) => page.evaluate(() => `${location.pathname.replace(/^\/wingsearch\//, '')}${location.hash}`)
/** Where the keyboard is: on the card's page (its dialog, or something in it), in the place, or behind both. */
const keyboardOn = (page: Page) => page.evaluate(() => {
  const active = document.activeElement
  if (active?.closest('.draw-ask-panel'))
    return 'the place'
  const inPage = active?.closest('.card-page-panel')
  return inPage ? (active.localName === 'mat-dialog-container' ? 'the page' : `the page's ${active.localName}`) : `behind the page: ${active?.localName}`
})
/**
 * The keyboard is on the card's page after a place without a sign to go back to: on the page's dialog, where
 * Page Down scrolls the page and Tab comes to a control of the page's bar, and not to one of the list behind it.
 */
async function keyboardOnThePage(page: Page) {
  await expect.poll(() => keyboardOn(page)).toBe('the page')
  const scroller = page.locator('.detail-container.card-page')
  expect(await scroller.evaluate(el => el.scrollTop)).toBe(0)
  await page.keyboard.press('PageDown')
  await expect.poll(() => scroller.evaluate(el => el.scrollTop)).toBeGreaterThan(100)
  await page.keyboard.press('Home')
  await expect.poll(() => scroller.evaluate(el => el.scrollTop)).toBe(0)
  await page.keyboard.press('Tab')
  await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('.card-page-panel app-card-page-bar'))).toBe(true)
}
const entries = (page: Page) => page.evaluate(() => history.length)

test('the cards the tests take are of their kinds', () => {
  expect(BIRD && SECOND, 'two birds carry the sign').toBeTruthy()
  expect(noPicture(BIRD), 'the first bird that carries the sign has no painted picture on the site').toBe(true)
  expect(noPicture(WITH_PLATE)).toBe(false)
  expect(BONUS.CardType).toBe('Bonus')
  expect(ROWS.some(row => row.id === NO_CARD) || data('bonus.json').some((row: { id: number }) => row.id === NO_CARD)).toBe(false)
})

// ---- what the place holds ----

test('a press on the sign opens the place over the bird\'s page: one heading with the bird in it, what is asked, one link that leaves the site, '
  + 'one line about a GitHub account and one way back', async ({ page, context, baseURL }) => {
  await returning(context, baseURL)
  const holder = await open(page, BIRD)
  await sign(holder).click()
  await placeOpen(page)

  expect(await holds(page)).toEqual(holdsOf(BIRD))
  // The first thing it says is true of this card, and it is said: the site has no painted picture of the bird.
  expect((await holds(page)).above[0]).toBe(NO_PICTURE)
  // It is a dialog named by its heading, which holds the bird's name; the card's page is under it.
  await expect(page.getByRole('dialog', { name: `${WORDS} ${BIRD.name}`, exact: true })).toHaveCount(1)
  await expect(page.locator('.card-page')).toHaveCount(1)
  await expect(page.locator('.card-page h1')).toHaveText(BIRD.name)
  // The link's own words say where it leads, and its name for a screen reader that it opens another site in a new tab.
  await expect(goOn(page)).toHaveAccessibleName(`${GO_ON} (${OPENS})`)
  // In few words: what stands above the link, counted as it is drawn.
  const words = (await holds(page)).above.join(' ').split(/\s+/).length
  expect(words, 'the words above the link').toBeLessThanOrEqual(136)
})

test('the place of a hummingbird is the same place, with the hummingbird in its heading and in the form\'s address', async ({ page, context, baseURL }) => {
  test.skip(!HUMMINGBIRD, 'no hummingbird card carries the sign')
  await returning(context, baseURL)
  const holder = await open(page, HUMMINGBIRD)
  await sign(holder).click()
  await placeOpen(page)
  expect(await holds(page)).toEqual(holdsOf(HUMMINGBIRD))
})

test('the place\'s texts stand out from their ground as the page\'s own text has to', async ({ page, context, baseURL }) => {
  await returning(context, baseURL)
  await page.goto(placeOf(BIRD))
  await shows(page, BIRD.id)
  await placeOpen(page)
  const texts = await paintedTexts(page, { root: 'app-draw-ask' })

  expect(texts.length).toBeGreaterThan(10)
  const faint = texts.filter(text => !text.ground || text.ratio < text.line).map(text => `${text.text}: ${text.ratio} on ${text.ground}`)
  expect(faint).toEqual([])
})

// ---- the ways out, and where each ends ----

test('"Close", Escape and a press beside the place each lead back to the card\'s page and add no entry; Back from the place is the card\'s page, '
  + 'and Forward the place again', async ({ page, context, baseURL, isMobile }) => {
  await returning(context, baseURL)
  const holder = await open(page, BIRD)
  const card = `card/${BIRD.id}`
  const place = `card/${BIRD.id}#${PLACE_FRAGMENT}`
  const before = await entries(page)
  /** The card's page is as it was: one page, this card's, with its sign. */
  const onThePage = async () => {
    await placeGone(page)
    expect(await address(page)).toBe(card)
    await expect(page.locator('.card-page')).toHaveCount(1)
    await expect(page.locator('.card-page h1')).toHaveText(BIRD.name)
    await expect(sign(holder)).toBeVisible()
  }
  const press = async () => {
    await sign(holder).click()
    await placeOpen(page)
    expect(await address(page)).toBe(place)
  }

  // The press on the sign is one step: one entry more.
  await press()
  expect(await entries(page)).toBe(before + 1)

  await close(page).click()
  await onThePage()
  await press()
  await page.keyboard.press('Escape')
  await onThePage()
  // A second Escape is the card's page's: it leaves the card, as it does on any page. Not pressed here.
  await press()
  // Beside the place: the veil over the card's page, at the window's edge.
  const panel = await askPanel(page).boundingBox()
  const beside = { x: Math.max(4, panel.x / 2), y: Math.max(4, panel.y / 2) }
  expect(await page.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest('.draw-ask-backdrop'), beside), 'the point is on the veil').toBe(true)
  if (isMobile) await page.touchscreen.tap(beside.x, beside.y)
  else await page.mouse.click(beside.x, beside.y)
  await onThePage()
  // Each of the three went a step back: no entry was added by any of them.
  expect(await entries(page)).toBe(before + 1)

  // The browser's own Back and Forward.
  await press()
  await page.goBack()
  await onThePage()
  await page.goForward()
  await placeOpen(page)
  expect(await address(page)).toBe(place)
  expect(await holds(page)).toEqual(holdsOf(BIRD))
  await page.goBack()
  await onThePage()
  expect(await entries(page)).toBe(before + 1)
})

test('a card that is opened from the list, its place opened and closed, is left for the list as it was', async ({ page, context, baseURL }) => {
  await returning(context, baseURL)
  await page.goto(`./?find=${encodeURIComponent(BIRD.name)}`)
  await expect(tiles(page)).toHaveCount(1)
  await tiles(page).first().locator('mat-card').click()
  await shows(page, BIRD.id)
  await sign(wrapper(page)).click()
  await placeOpen(page)
  await close(page).click()
  await placeGone(page)

  // "Back" in the page's bar is one step back from the card, as if the place had never been opened.
  await page.locator('.card-page').getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.locator('.card-page')).toHaveCount(0)
  await expectPath(page, '')
  await expect(page).toHaveURL(/[?&]find=/)
  await expect(tiles(page)).toHaveCount(1)
  await expect(tiles(page).first().locator('mat-card')).toBeFocused()
})

test('with the place open the open page goes on to another card by Back and Forward, and the place goes with its address', async ({ page, context, baseURL }) => {
  await returning(context, baseURL)
  await open(page, BIRD)
  await goOnTo(page, SECOND.id)
  await sign(wrapper(page)).click()
  await placeOpen(page)
  expect(await holds(page)).toEqual(holdsOf(SECOND))

  // Two steps back: the second card's page, and then the first card's. No place is open on either.
  await page.goBack()
  await placeGone(page)
  await page.goBack()
  await shows(page, BIRD.id)
  await expect(ask(page)).toHaveCount(0)
  // Forward twice: the second card, and its place.
  await page.goForward()
  await shows(page, SECOND.id)
  await expect(ask(page)).toHaveCount(0)
  await page.goForward()
  await placeOpen(page)
  expect(await holds(page)).toEqual(holdsOf(SECOND))
})

// ---- the address ----

test('the place\'s address, copied, opens the place for that bird on a fresh visit; closing it leaves the card\'s page at the card\'s own address, '
  + 'and "Back" there leads to the list', async ({ page, guard }) => {
  // The file that answers is the card's page as the build writes it: status 200, with the card's own title.
  const answer = await page.goto(placeOf(BIRD))
  expect(answer.status()).toBe(200)
  await shows(page, BIRD.id)
  await placeOpen(page)
  expect(await holds(page)).toEqual(holdsOf(BIRD))
  expect(await address(page)).toBe(`card/${BIRD.id}#${PLACE_FRAGMENT}`)
  await expect(page).toHaveTitle(new RegExp(`^${BIRD.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} `))
  const before = await entries(page)

  // Nothing is behind the place on such a visit: "Close" puts the card's page in its place, and adds no entry.
  await close(page).click()
  await placeGone(page)
  expect(await address(page)).toBe(`card/${BIRD.id}`)
  expect(await entries(page)).toBe(before)
  await expect(page.locator('.card-page h1')).toHaveText(BIRD.name)
  await expect(sign(wrapper(page))).toBeVisible()

  // The card's page is then a card the visit started on: its "Back" puts the list in its place.
  await page.locator('.card-page').getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.locator('.card-page')).toHaveCount(0)
  await expectPath(page, '')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  expect(await entries(page)).toBe(before)
  // The visit asked no file because of the place: nothing of that name was asked for.
  expect(guard.requests.filter(url => /draw-ask|draw-this-bird|art-wanted/.test(new URL(url).pathname))).toEqual([])
})

test('the place\'s address with a view after the card\'s number opens the place too, and Escape on a fresh visit leaves the card\'s page with that view', async ({ page }) => {
  await page.goto(`card/${BIRD.id}?find=${encodeURIComponent(BIRD.name)}#${PLACE_FRAGMENT}`)
  await shows(page, BIRD.id)
  await placeOpen(page)
  await page.keyboard.press('Escape')
  await placeGone(page)
  await expect(page).toHaveURL(url => url.pathname === `/wingsearch/card/${BIRD.id}` && url.hash === '' && url.searchParams.get('find') === BIRD.name)
  await expect(page.locator('.card-page')).toHaveCount(1)
})

test('the address of the place opens it for a bird without a sign, without the sentence about a painted picture, also for a visitor who chose the silhouettes; '
  + 'for a bonus card it shows the card and no place; for a number that is no card it shows the list', async ({ page, context, baseURL }) => {
  // A bird that has a plate: the place, for that bird. The site has a painted picture of it, and the place does not say otherwise.
  await page.goto(placeOf(WITH_PLATE))
  await shows(page, WITH_PLATE.id, { plate: true })
  await placeOpen(page)
  expect(await holds(page)).toEqual(holdsOf(WITH_PLATE))
  expect((await holds(page)).above).not.toContain(NO_PICTURE)
  await expect(page.locator('.card-page app-art-wanted a')).toHaveCount(0)
  // Closed, the keyboard is on the card's page, which has no sign to hand it to: on the page's own dialog, as
  // when a page opens, and not on the document behind the page, where the keys that scroll do nothing and Tab
  // goes on to the band of the list. The place opened while the page was opening, so nothing of the page had
  // the keyboard before it.
  await close(page).click()
  await placeGone(page)
  expect(await address(page)).toBe(`card/${WITH_PLATE.id}`)
  await keyboardOnThePage(page)

  // A visitor who chose the silhouettes has no sign on any page, and the address opens the place all the same:
  // what it says is about the bird and the site, not about the display.
  await returning(context, baseURL, { assetPack: 'silhouette' })
  await page.goto(placeOf(BIRD))
  await shows(page, BIRD.id)
  await placeOpen(page)
  expect(await holds(page)).toEqual(holdsOf(BIRD))
  await expect(page.locator('.card-page app-art-wanted a')).toHaveCount(0)
  // Left by Escape there, the keyboard is on the page's dialog as well.
  await page.keyboard.press('Escape')
  await placeGone(page)
  expect(await address(page)).toBe(`card/${BIRD.id}`)
  await keyboardOnThePage(page)
  await context.clearCookies()

  // A bonus card: its page, as its own address shows it, and nothing over it.
  await page.goto(placeOf(BONUS.id))
  await expect(page.locator('.card-page app-bonus-card').first()).toBeVisible()
  await expect(page.locator('.card-page h1')).toHaveText(String(BONUS['Bonus card']))
  await expect(page.locator('.card-page')).not.toHaveClass(/arriving/)
  await frames(page)
  await expect(ask(page)).toHaveCount(0)
  await expect(page.locator('.cdk-overlay-pane')).toHaveCount(1)
  // It is left as any bonus card's page the visit started on: for the list.
  await page.locator('.card-page').getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.locator('.card-page')).toHaveCount(0)
  await expectPath(page, '')

  // A number that is no card: the list, as that card's address shows it, with no page and no place.
  await page.goto(placeOf(NO_CARD)).catch(() => null)
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await frames(page)
  await expect(page.locator('.cdk-overlay-pane')).toHaveCount(0)
  await expect(ask(page)).toHaveCount(0)
})

// ---- the keyboard ----

test('the keyboard goes to the place when it opens, stays inside it, and comes back to the sign when it closes', async ({ page, context, baseURL }) => {
  await returning(context, baseURL)
  const holder = await open(page, BIRD)
  await sign(holder).focus()
  await page.keyboard.press('Enter')
  await placeOpen(page)

  // Tab: the link, then "Close", and round again: the place keeps the keyboard while it is open.
  await page.keyboard.press('Tab')
  await expect(goOn(page)).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(close(page)).toBeFocused()
  await page.keyboard.press('Tab')
  await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('.draw-ask-panel')), { message: 'the keyboard is still in the place' }).toBe(true)
  await page.keyboard.press('Shift+Tab')
  await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('.draw-ask-panel'))).toBe(true)

  // Enter on "Close" closes the place and hands the keyboard to the sign.
  await close(page).focus()
  await page.keyboard.press('Enter')
  await placeGone(page)
  await expect(sign(holder)).toBeFocused()
  expect(await address(page)).toBe(`card/${BIRD.id}`)
  // The page under it is still there, and Escape now leaves the card as on any card's page.
  await expect(page.locator('.card-page')).toHaveCount(1)
})

test('an Enter that is held on "Close" closes the place and nothing after it: the card\'s page stays', async ({ page, context, baseURL }) => {
  await returning(context, baseURL)
  await page.goto(`./?find=${encodeURIComponent(BIRD.name)}`)
  await expect(tiles(page)).toHaveCount(1)
  await tiles(page).first().locator('mat-card').click()
  await shows(page, BIRD.id)
  const holder = wrapper(page)
  await sign(holder).click()
  await placeOpen(page)
  await close(page).focus()

  // The key goes down and repeats, as a held key does, before it is let go.
  await page.keyboard.down('Enter')
  await placeGone(page)
  for (let repeat = 0; repeat < 6; repeat++) await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
  await frames(page)

  // One step back, to the card's page: the place did not open again, and the card was not left.
  await expect(ask(page)).toHaveCount(0)
  await expect(page.locator('.card-page')).toHaveCount(1)
  expect(await address(page)).toBe(`card/${BIRD.id}`)
  await expect(sign(holder)).toBeFocused()
})

// ---- the link ----

// Following the link asks another site for a page, which the guard of fixtures.ts counts against a
// test. So this test opens a browser profile of its own, in which every address of another host is
// answered here: the press and the new tab are real, and no request reaches GitHub.
test('a press on "Continue on GitHub" opens the form in a tab of its own that cannot reach this page; nothing leaves the site before that press', async ({
  browser, baseURL,
}) => {
  const { viewport, deviceScaleFactor, isMobile, hasTouch } = test.info().project.use
  const context = await browser.newContext({ viewport, deviceScaleFactor, isMobile, hasTouch, serviceWorkers: 'block', baseURL })
  const leaves = (url: string) => /^https?:/.test(url) && !url.startsWith(new URL(baseURL).origin)
  const left: string[] = []
  await context.route(url => leaves(url.href), route => COUNTER.test(route.request().url())
    ? route.abort('blockedbyclient')
    : route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>A stand-in for the form</title>' }))
  context.on('request', request => {
    if (leaves(request.url())) left.push(request.url())
  })
  const page = await context.newPage()
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))

  await page.goto(`card/${BIRD.id}`)
  await shows(page, BIRD.id)
  await sign(wrapper(page)).click()
  await placeOpen(page)
  await page.waitForLoadState('networkidle')
  // The sign and the place are the site's own: until the link is pressed nothing has asked another host for anything.
  expect(left, 'requests to another host before the link was pressed').toEqual([])
  expect(context.pages()).toHaveLength(1)

  const [tab] = await Promise.all([context.waitForEvent('page'), goOn(page).click()])
  await tab.waitForLoadState()
  expect(tab.url()).toBe(formOf(BIRD))
  expect(await tab.evaluate(() => window.opener)).toBeNull()
  await tab.close()
  // The place stays open under the new tab, at its address.
  await expect(ask(page)).toHaveCount(1)
  expect(await address(page)).toBe(`card/${BIRD.id}#${PLACE_FRAGMENT}`)

  // By the keyboard as well.
  await goOn(page).focus()
  const [second] = await Promise.all([context.waitForEvent('page'), page.keyboard.press('Enter')])
  await second.waitForLoadState()
  expect(second.url()).toBe(formOf(BIRD))
  await second.close()

  // One request for each press, to the form's address and to nothing else.
  expect(left).toEqual([formOf(BIRD), formOf(BIRD)])
  expect(errors, 'uncaught errors in the page').toEqual([])
  await context.close()
})

test('the place asks no server for anything: nothing is requested between the press on the sign and the place at rest', async ({ page, context, baseURL, guard }) => {
  await returning(context, baseURL)
  const holder = await open(page, BIRD)
  // The sign is brought into the window first, as a press brings it: what the page asks for when it is scrolled is not the place's.
  await sign(holder).scrollIntoViewIfNeeded()
  await page.waitForLoadState('networkidle')
  const before = guard.requests.length
  await sign(holder).click()
  await placeOpen(page)
  await frames(page)
  expect(guard.requests.slice(before)).toEqual([])
})

// ---- another language ----

/** What the build's file of a language has for a word of the site, or the English word where it has none. */
const inLanguage = (code: string, english: string): string => data(`i18n/${code}.json`).other[english]?.Translated || english
const nameIn = (code: string, card: Card): string => data(`i18n/${code}.json`).birds[card.id]?.['Common name'] || card.name
const hasWord = (code: string, english: string): boolean => !!data(`i18n/${code}.json`).other[english]?.Translated

test('in German the place says its words in English and says so on each, names the bird as the visitor\'s cards do, and sends on to the form with the English name', async ({
  page, context, baseURL,
}) => {
  await returning(context, baseURL, { language: 'de' })
  await page.goto(placeOf(BIRD))
  await shows(page, BIRD.id)
  await placeOpen(page)
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  const german = nameIn('de', BIRD)
  expect(german, 'the bird has a German name').not.toBe(BIRD.name)
  await expect(ask(page).locator('h2 .bird')).toHaveText(german)

  // No language has the rows yet: every text of the place is the English one.
  for (const text of [WORDS, ...PLACE_TEXTS, GO_ON, ACCOUNT]) expect(inLanguage('de', text), text).toBe(text)
  expect(await holds(page)).toEqual({
    ...holdsOf(BIRD, german),
    links: [{ ...holdsOf(BIRD).links[0], name: `${GO_ON} (${inLanguage('de', OPENS)})` }],
    buttons: [inLanguage('de', 'Close')],
  })
  // Each English text says on its own element that it is English, and the bird's German name says nothing.
  const marks = await ask(page).evaluate(el => {
    const tidy = (text: string) => text.replace(/\s+/g, ' ').trim()
    const said = (node: Element) => `${node.getAttribute('lang') ?? ''} ${node.getAttribute('dir') ?? ''}`.trim()
    return {
      texts: Array.from(el.querySelectorAll('h2 .kicker, p:not(.go), li, a.continue > span')).map(node => `${tidy(node.textContent)} | ${said(node)}`),
      bird: said(el.querySelector('h2 .bird')),
      close: said(el.querySelector('button.close')),
    }
  })
  expect(marks.texts).toEqual([WORDS, ...PLACE_TEXTS, GO_ON, ACCOUNT].map(text => `${text} | en ltr`))
  expect(marks.bird).toBe('')
  // "Close" is an older row: it says that it is English exactly where the language has no word for it.
  expect(marks.close).toBe(hasWord('de', 'Close') ? '' : 'en ltr')
})

// ---- its size, and a first visit ----

// On a first visit the place's link and its button are controls like any other: each has to take a
// press at its middle and just inside both ends. The place is inside the window, and where it is
// taller than the window it scrolls by itself. On a phone the link is within two screens of the
// place's top; at these sizes it is on the first.
for (const [width, height] of [[1280, 800], [1000, 800], [390, 844], [320, 568]]) {
  test(`on a first visit at ${width}x${height} the place is inside the window, its link and its button take their own presses, and the link is within two screens`, async ({
    page, context, isMobile,
  }) => {
    test.skip(isMobile !== (width < 600), 'this size is the other project\'s')
    await page.setViewportSize({ width, height })
    await open(page, BIRD)
    if (isMobile) await sign(wrapper(page)).tap()
    else await sign(wrapper(page)).click()
    await placeOpen(page)

    const lies = await askPanel(page).evaluate(panel => {
      const box = panel.getBoundingClientRect()
      const scroller = panel.querySelector('.mat-mdc-dialog-surface')
      const link = panel.querySelector('app-draw-ask a').getBoundingClientRect()
      const top = panel.querySelector('app-draw-ask').getBoundingClientRect().top
      return {
        left: box.left, right: innerWidth - box.right, top: box.top, bottom: innerHeight - box.bottom,
        sideways: scroller.scrollWidth - scroller.clientWidth, taller: scroller.scrollHeight - scroller.clientHeight,
        linkFromTop: link.bottom - top, pageWide: document.documentElement.scrollWidth - innerWidth,
      }
    })
    // Inside the window, with room at each side; nothing reaches sideways out of it, and the page is no wider for it.
    for (const side of ['left', 'right', 'top', 'bottom'] as const) expect(lies[side], `the room at the ${side}`).toBeGreaterThanOrEqual(8)
    expect(lies.sideways, 'what reaches sideways out of the place').toBeLessThanOrEqual(0)
    expect(lies.pageWide, 'what the page is wider than its window').toBeLessThanOrEqual(0)
    // The link ends within two screens of the place's top.
    expect(lies.linkFromTop, 'where the link ends, from the place\'s top').toBeLessThanOrEqual(2 * height)
    // Where the place is as tall as it wants, all of it is in the window; where not, it scrolls by itself.
    if (height >= 800) expect(lies.taller, 'the place fits its window').toBeLessThanOrEqual(0)

    // Each control at its middle and just inside both ends, brought into view first as a visitor scrolls to it.
    const pressed = await pressesMissed(page, 'app-draw-ask a, app-draw-ask button')
    expect(pressed.missed).toEqual([])
    expect(pressed.tried).toBe(6)

    // And a press on "Close" is a press: the card's page, with nothing stored.
    await close(page).scrollIntoViewIfNeeded()
    if (isMobile) await close(page).tap()
    else await close(page).click()
    await placeGone(page)
    await expect(page.locator('.card-page')).toHaveCount(1)
    expect((await context.cookies()).map(cookie => cookie.name)).toEqual([])
  })
}

// ---- over the daily puzzle ----

// A guessed bird's card is open over the puzzle at the puzzle's address. Its sign leads to the
// place's own address, which is the card's: the puzzle is left for it, as it is for any link of
// such a card to a card. Back from there is the puzzle with the card open over it, and the game as
// it was.
test.describe('the daily puzzle', () => {
  test.use(ZONE)

  test('the sign of a guessed bird\'s card leaves the puzzle for the place at the card\'s address; "Close" leads back to the puzzle with the card open over it and the game as it was', async ({
    page, context, baseURL,
  }) => {
    await returning(context, baseURL)
    const carrying = new Set(CARRYING.map(card => card.id))
    const day = Array.from({ length: 800 }, (_, nth) => nth + 1).find(number => !carrying.has(answerOf(number).id))
    const answer = answerOf(day)
    const listed = CARRYING.find(card => !card.hummingbird && card.id !== answer.id
      && !String(ROWS.find(row => row.id === card.id).Set).startsWith('promo'))
    const over = page.locator('.card-page-panel')

    await openDaily(page, at(day))
    await guess(page, listed.name)
    await expect(rows(page)).toHaveCount(1)
    await rows(page).getByRole('button', { name: `Open the card of ${listed.name}`, exact: true }).click()
    await expect(over.locator('h1')).toHaveText(listed.name)
    await expect(over.locator('.card-page')).not.toHaveClass(/arriving/)
    await expectPath(page, 'birdle')

    await sign(wrapper(page)).click()
    await placeOpen(page)
    expect(await address(page)).toBe(`card/${listed.id}#${PLACE_FRAGMENT}`)
    expect(await holds(page)).toEqual(holdsOf(listed))
    // The card's page is under it, one page, and the puzzle is not on the screen.
    await expect(page.locator('.card-page')).toHaveCount(1)
    await expect(page.locator('app-daily-page')).toHaveCount(0)

    await close(page).click()
    await placeGone(page)
    await expectPath(page, 'birdle')
    await expect(over.locator('h1')).toHaveText(listed.name)
    await expect(rows(page)).toHaveCount(1)
    // The card over the puzzle is left as before: the puzzle, with the guess in its row.
    await over.getByRole('button', { name: 'Back', exact: true }).click()
    await expect(over).toHaveCount(0)
    await expectPath(page, 'birdle')
    await expect(rows(page)).toHaveCount(1)
    await expect(rows(page).first()).toContainText(listed.name)
  })
})

// A test of this file reads the place's words from the app's own file, so a text that is reworded
// there is reworded here by itself; this one holds the file to being what the tests take it for.
test('the place\'s texts above its link are a short list that begins with the sentence said only where it is true', () => {
  expect(PLACE_TEXTS[0]).toBe(NO_PICTURE)
  expect(PLACE_TEXTS.length).toBe(9)
  expect(PLACE_TEXTS.map(tidy)).toEqual([...PLACE_TEXTS])
  expect(PLATES[WITH_PLATE.id]).toBeTruthy()
})
