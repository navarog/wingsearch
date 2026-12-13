import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { BrowserContext, Locator, Page } from '@playwright/test'
import { paintedTexts } from './contrast'
import { CONTROL_NAMES, counted, leave } from './count-stand-in'
import { ZONE, answerOf, at, guess, openDaily, reveal, rows } from './daily'
import { COUNTER, test, expect, expectPath, openFilters, pressesMissed, searchBox, tiles, firstPage } from './fixtures'
import { languageFile } from './made-up-languages'
import { flatPicture } from './made-up-plate.mjs'
import { goOnTo, shows } from './open-page'
import { fromOwnServer } from './own-server'

// The sign that asks for hand-made art (src/app/art-wanted). A bird for which no free painted plate
// was found keeps its silhouette, and for a visitor whose display is the historical plates the
// silhouette carries a sign: a few words that ask for a picture of the bird, as a link to the form
// a picture is sent with, with the bird filled in. Which birds those are is a list in the
// repository (src/app/art-wanted/art-wanted.json), and a card carries the sign where it is on the
// list and has no plate.
//
// The sign is a link of its own and no part of the card: in the list it stands beside the card's
// control and lies over the silhouette, and on a bird's page it lies over the page's card. Here,
// on the build: which cards carry it and with which display, what a press and the keyboard do with
// it and with the card beside it, where it lies on every card that carries it, and that it asks no
// server for anything and tells no counter anything.
//
// No test loads the form. The tests that press the sign for real open a browser profile of their
// own, in which the form's address is answered here.

interface Card { id: number, name: string, hummingbird: boolean }
type Row = Record<string, unknown> & { id: number }
const SITE = process.env.E2E_SITE || 'dist/wingsearch'
const data = (file: string) => JSON.parse(readFileSync(`${SITE}/assets/data/${file}`, 'utf8'))
const ROWS: Row[] = [...data('master.json'), ...data('hummingbirds.json')].sort((a: Row, b: Row) => a.id - b.id)
const PLATES: Record<string, unknown> = data('extra-assets.json').plates
const cardOf = (row: Row): Card => ({ id: row.id, name: String(row['Common name']), hummingbird: row.CardType === 'Hummingbird' })
/** The list as the repository has it: its ids, which the build holds in its script and nowhere else, and each id's name. */
const FILE: { ids: number[], birds: Record<string, string> } =
  JSON.parse(readFileSync(join(__dirname, '..', 'src', 'app', 'art-wanted', 'art-wanted.json'), 'utf8'))
const IDS = FILE.ids
const LISTED = new Set(IDS)
/** The list in the site's script, as the build wrote it. */
const IN_SCRIPT = `[${IDS.join(',')}]`

// The cards that carry the sign, and the cards the tests name. No test names a bird for being on
// the list or for having no plate: each takes the first card of its kind by the list and by the
// files of the build, so that a list that changes changes no test.
const CARRYING: Card[] = ROWS.filter(row => LISTED.has(row.id) && !(row.id in PLATES)).map(cardOf)
const BIRD = CARRYING.find(card => !card.hummingbird)
const SECOND = CARRYING.filter(card => !card.hummingbird)[1]
const HUMMINGBIRD = CARRYING.find(card => card.hummingbird)
// A bird without a plate that is not on the list, and a bird that has a plate.
const OFF_THE_LIST = cardOf(ROWS.find(row => row.CardType === 'Bird' && !LISTED.has(row.id) && !(row.id in PLATES)))
const WITH_PLATE = cardOf(ROWS.find(row => row.CardType === 'Bird' && !LISTED.has(row.id) && row.id in PLATES))

const WORDS = 'Draw this bird for Wingsearch?'
const OPENS = 'opens GitHub in a new tab'
const FORM = 'https://github.com/navarog/wingsearch/issues/new'
// The address as the site writes it: every character but letters, digits and `-._~` as a percent escape.
const escaped = (text: string) => encodeURIComponent(text).replace(/[!'()*]/g, char => '%' + char.charCodeAt(0).toString(16).toUpperCase())
const formOf = (card: Card) => `${FORM}?template=bird-art.yml&title=${escaped('Bird art: ' + card.name)}&bird=${escaped(card.name)}&card=${card.id}`

test('the cards the tests take are of their kinds, and the list has cards that carry the sign', () => {
  expect(CARRYING.length).toBeGreaterThan(0)
  expect(BIRD && SECOND, 'two birds carry the sign').toBeTruthy()
  expect([OFF_THE_LIST.id in PLATES, LISTED.has(OFF_THE_LIST.id)]).toEqual([false, false])
  expect([WITH_PLATE.id in PLATES, LISTED.has(WITH_PLATE.id)]).toEqual([true, false])
  // Every id of the list is a card of the build under the name the list has for it.
  for (const id of IDS) expect(ROWS.find(row => row.id === id)?.['Common name'], `card ${id}`).toBe(FILE.birds[id])
})

// ---- the list and the page ----

const exact = (name: string) => new RegExp(`^\\s*${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`)
/** A card's tile in the list, by the name printed on the card. */
const tileOf = (page: Page, card: Pick<Card, 'name'>) =>
  tiles(page).filter({ has: page.locator('app-bird-card .title, app-hummingbird-card .title', { hasText: exact(card.name) }) })
/** The card's control in its tile: what opens the card's page. */
const control = (tile: Locator) => tile.locator('mat-card')
const sign = (within: Locator | Page) => within.locator('app-art-wanted a.art-wanted')
/** The card's place on its page: the card, and the sign over it. */
const place = (page: Page) => page.locator('.card-page .sheet .card-content')

/** A visitor who comes back with what they have stored. */
const returning = (context: BrowserContext, baseURL: string, more: Record<string, string> = {}) =>
  context.addCookies(Object.entries(more).map(([name, value]) => ({ name, value, url: baseURL })))

const frames = (page: Page) => page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))

/** The list with one card searched for, at rest. */
async function find(page: Page, card: Card) {
  await page.goto(`./?find=${encodeURIComponent(card.name)}`)
  await expect(tileOf(page, card)).toHaveCount(1)
  await page.evaluate(() => document.fonts.ready)
  await frames(page)
  return tileOf(page, card)
}

/** The card's page, opened by its address, whole and at rest. */
async function open(page: Page, card: Card) {
  await page.goto(`card/${card.id}`)
  await shows(page, card.id, { plate: card.id in PLATES })
  return place(page)
}

/** What a link says of itself: where it leads, taken apart, how it opens, its name and its words. */
const linkOf = (link: Locator) => link.evaluate((a: HTMLAnchorElement) => {
  const url = new URL(a.href)
  return {
    href: a.getAttribute('href'), page: url.origin + url.pathname, names: [...url.searchParams.keys()],
    template: url.searchParams.get('template'), title: url.searchParams.get('title'), bird: url.searchParams.get('bird'),
    card: url.searchParams.get('card'), hash: url.hash, target: a.target, rel: a.rel.split(' ').sort().join(' '),
    name: a.getAttribute('aria-label'), words: a.textContent.replace(/\s+/g, ' ').trim(),
  }
})
const saysOf = (card: Card, name = card.name) => ({
  href: formOf(card), page: FORM, names: ['template', 'title', 'bird', 'card'],
  template: 'bird-art.yml', title: `Bird art: ${card.name}`, bird: card.name, card: String(card.id), hash: '',
  target: '_blank', rel: 'noopener noreferrer', name: `${WORDS} ${name} (${OPENS})`, words: WORDS,
})

interface Lies {
  /** The sign's box, or null where the card has none. */
  sign: { width: number, height: number } | null
  /** The card's marks that the sign, with the ring the keyboard draws round it, lies on. */
  over: string[]
  /** The sides on which the sign reaches out of the card. */
  outside: string[]
  /** The words as they are set: the size of their letters, and whether some of them are cut off. */
  letters: number
  cut: boolean
  /** Whether the sign lies on the card's middle, or within a pixel of it: where a press on the card as a whole lands. */
  onMiddle: boolean
}
/**
 * Where the sign lies on its card. `holder` is what holds both: a tile of the list, or the card's
 * place on its page. A mark of the card is each of its pictures, each run of its letters and each
 * of its boxes that is drawn (the name's, the habitats', the power's, the foot's). The bird itself
 * is the card's background and no mark: the sign lies over it on purpose.
 */
const lies = (holder: Element): Lies => {
  const link = holder.querySelector('app-art-wanted a.art-wanted')
  if (!link) return { sign: null, over: [], outside: [], letters: 0, cut: false, onMiddle: false }
  // The ring round the sign while the keyboard is on it: 3px, 2px away.
  const RING = 5
  const card = holder.querySelector('.content-wrapper').getBoundingClientRect()
  const sign = link.getBoundingClientRect()
  const component = holder.querySelector('app-bird-card, app-hummingbird-card')
  const marks: [string, DOMRect][] = []
  for (const img of component.querySelectorAll('img')) marks.push([`the picture "${img.getAttribute('alt') || img.getAttribute('src')}"`, img.getBoundingClientRect()])
  const walker = document.createTreeWalker(component, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.textContent.trim()) continue
    const range = document.createRange()
    range.selectNodeContents(node)
    for (const rect of range.getClientRects()) marks.push([`the text "${node.textContent.trim().slice(0, 30)}"`, rect])
  }
  for (const selector of ['.title-border', '.grey-square', '.green-square', '.power-row', '.footer', '.benefit-square', '.attract-icon']) {
    const box = component.querySelector(selector)
    if (box) marks.push([`the box ${selector}`, box.getBoundingClientRect()])
  }
  const over = marks.filter(([, mark]) => mark.width > 0 && mark.height > 0
    && mark.left < sign.right + RING && mark.right > sign.left - RING && mark.top < sign.bottom + RING && mark.bottom > sign.top - RING)
    .map(([name]) => name)
  const words = link.querySelector('.words')
  return {
    sign: { width: sign.width, height: sign.height },
    over: [...new Set(over)],
    outside: [
      sign.left < card.left - 0.5 ? 'left' : '', sign.right > card.right + 0.5 ? 'right' : '',
      sign.top < card.top - 0.5 ? 'top' : '', sign.bottom > card.bottom + 0.5 ? 'bottom' : '',
    ].filter(Boolean),
    letters: parseFloat(getComputedStyle(link).fontSize),
    cut: words.scrollHeight > words.clientHeight + 1 || words.scrollWidth > words.clientWidth + 1,
    onMiddle: card.left + card.width / 2 > sign.left - 1 && card.left + card.width / 2 < sign.right + 1
      && card.top + card.height / 2 > sign.top - 1 && card.top + card.height / 2 < sign.bottom + 1,
  }
}
/** What is wrong with where a card's sign lies, for a finger where `finger` says so. Nothing, where it lies well. */
function faults(card: Card, found: Lies, finger: boolean, wholeWords = true): string[] {
  if (!found.sign) return [`${card.name} (${card.id}) has no sign`]
  const least = finger ? 44 : 24
  return [
    ...found.over.map(mark => `lies on ${mark}`),
    ...found.outside.map(side => `reaches out of the card at the ${side}`),
    found.onMiddle ? 'lies on the card\'s middle, where a press on the card lands' : '',
    found.sign.width < 44 - 0.5 ? `is ${found.sign.width}px wide` : '',
    found.sign.height < least - 0.5 ? `is ${found.sign.height}px high, under the ${least}px of a ${finger ? 'finger' : 'mouse'}` : '',
    found.letters < 11 ? `has letters of ${found.letters}px` : '',
    wholeWords && found.cut ? 'has some of its words cut off' : '',
  ].filter(Boolean).map(fault => `the sign of ${card.name} (${card.id}) ${fault}`)
}

// ---- which cards carry the sign ----

test.describe('for a visitor whose display is the historical plates', () => {
  test.beforeEach(({ context, baseURL }) => returning(context, baseURL))

  test('a bird of the list that has no plate carries the sign in the list: a link to the form, named after the bird', async ({ page }) => {
    const tile = await find(page, BIRD)

    await expect(sign(tile)).toHaveCount(1)
    await expect(sign(tile)).toBeVisible()
    expect(await linkOf(sign(tile))).toEqual(saysOf(BIRD))
    // A screen reader finds it as a link, by a name that holds the bird's.
    await expect(page.getByRole('link', { name: `${WORDS} ${BIRD.name} (${OPENS})`, exact: true })).toHaveCount(1)
    // The card keeps its silhouette.
    expect(await tile.locator('.content-wrapper').evaluate((el: HTMLElement) => el.style.backgroundImage)).toContain(`assets/cards/birds/${BIRD.id}.webp`)
  })

  test('a hummingbird of the list that has no plate carries it too', async ({ page }) => {
    test.skip(!HUMMINGBIRD, 'no hummingbird card carries the sign')
    const tile = await find(page, HUMMINGBIRD)

    expect(await linkOf(sign(tile))).toEqual(saysOf(HUMMINGBIRD))
    expect(faults(HUMMINGBIRD, await tile.evaluate(lies), test.info().project.name === 'phone')).toEqual([])
  })

  test('the sign stands in the card\'s tile after the card\'s control, and no link stands inside a card\'s control', async ({ page }) => {
    const tile = await find(page, BIRD)

    expect(await tile.evaluate(el => Array.from(el.children).map(part => part.localName))).toEqual(['mat-card', 'app-art-wanted'])
    await expect(control(tile)).toHaveAttribute('role', 'button')
    await expect(control(tile)).toHaveAttribute('aria-label', BIRD.name)
    await expect(control(tile).locator('a, button, [role=link]')).toHaveCount(0)

    // In the whole list as it opens, too.
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await expect(page.locator('.card-grid mat-card a, .card-grid [role=button] a')).toHaveCount(0)
    await expect(page.locator('.card-grid mat-card app-art-wanted')).toHaveCount(0)
  })

  test('a bird without a plate that is not on the list carries no sign, and neither does a bird with a plate', async ({ page }) => {
    for (const card of [OFF_THE_LIST, WITH_PLATE]) {
      const tile = await find(page, card)
      await expect(tile.locator('app-art-wanted'), card.name).toHaveCount(0)
      await expect(tile.locator('a'), card.name).toHaveCount(0)
      // Its tile is laid out and painted as it always was. Only the tile of a card that carries the
      // sign is a positioned box, which a browser paints in a later pass.
      await expect(tile, card.name).toHaveCSS('position', 'static')
      await open(page, card)
      await expect(place(page).locator('app-art-wanted, a'), `the page of ${card.name}`).toHaveCount(0)
      // And so is the card's place on its page: positioned, the card's shadow lay over the line under the card.
      await expect(place(page), `the page of ${card.name}`).toHaveCSS('position', 'static')
    }
    // The bird without a plate is the silhouette it always was.
    const tile = await find(page, OFF_THE_LIST)
    expect(await tile.locator('.content-wrapper').evaluate((el: HTMLElement) => el.style.backgroundImage))
      .toContain(`assets/cards/birds/${OFF_THE_LIST.id}.webp`)
  })

  test('a bird of the list that has a plate carries no sign', async ({ page }) => {
    // The list is in the site's script. The test answers the request for that script with the script
    // as it was built but for two more cards on the list: a bird that has a plate, and a bird that
    // has none, which shows that the list the page goes by is the one the test wrote.
    const made = await withList(page, ids => [...ids, WITH_PLATE.id, OFF_THE_LIST.id])

    const plated = await find(page, WITH_PLATE)
    expect(made.times(), 'how often the list was found in the site\'s script').toBe(1)
    expect(await plated.locator('.content-wrapper').evaluate((el: HTMLElement) => el.style.backgroundImage)).toContain(`birds-plates/${WITH_PLATE.id}.webp`)
    await expect(plated.locator('app-art-wanted, a')).toHaveCount(0)
    await open(page, WITH_PLATE)
    await expect(place(page).locator('app-art-wanted, a')).toHaveCount(0)

    const added = await find(page, OFF_THE_LIST)
    expect(await linkOf(sign(added))).toEqual(saysOf(OFF_THE_LIST))
  })

  test('a bird\'s page has the sign on its card, after the card in the card\'s place', async ({ page }) => {
    const card = await open(page, BIRD)

    expect(await card.evaluate(el => Array.from(el.children).map(part => part.localName))).toEqual(['app-bird-card', 'app-art-wanted'])
    await expect(sign(card)).toBeVisible()
    expect(await linkOf(sign(card))).toEqual(saysOf(BIRD))
    await expect(card.locator('app-bird-card a')).toHaveCount(0)
    // The one other way to the form on the page is the link of the "Fan art" part, to the same address.
    const fanArt = page.locator('.card-page app-fan-art a[href*="template=bird-art.yml"]')
    await expect(fanArt).toHaveCount(1)
    await expect(fanArt).toHaveAttribute('href', formOf(BIRD))
  })

  test('the page of a bird that a player has sent a picture of has no sign, and the bird\'s card in the list keeps it', async ({ page }) => {
    // A made-up record of somebody who does not exist, and a picture of one flat colour.
    await page.route(/\/assets\/data\/community-art\.json$/, route => route.fulfill({ json: { about: 'made up for a test', pictures: { [BIRD.id]: {
      bird: BIRD.name, scientific: 'Made up', name: 'Jane Example', licence: 'CC-BY-4.0',
      date: '2026-12-01', issue: 12, changes: 'resized, WebP', sha256: '0'.repeat(64),
    } } } }))
    await page.route(/\/assets\/cards\/birds-community\/\d+\.webp$/,
      route => route.fulfill({ contentType: 'image/webp', body: flatPicture(680, 1020, [91, 127, 154, 255]) }))

    const card = await open(page, BIRD)
    await expect(page.locator('.card-page app-fan-art figcaption')).toContainText('Jane Example')
    await expect(sign(card)).toHaveCount(0)
    await expect(card.locator('a')).toHaveCount(0)
    // Another bird of the list, on the same open page, has its sign.
    await goOnTo(page, SECOND.id)
    expect(await linkOf(sign(place(page)))).toEqual(saysOf(SECOND))

    // The list knows of no player's picture and asks for no file to learn of one.
    const tile = await find(page, BIRD)
    await expect(sign(tile)).toHaveCount(1)
  })

  test('choosing the silhouettes takes the sign away, in the list and on the page, and choosing the plates brings it back', async ({ page }) => {
    const tile = await find(page, BIRD)
    await expect(sign(tile)).toHaveCount(1)

    await choose(page, 'Silhouettes')
    await expect(tile.locator('app-art-wanted a')).toHaveCount(0)
    await expect(tile.locator('a')).toHaveCount(0)
    await expect(tile).not.toContainText('Draw this bird')
    await open(page, BIRD)
    await expect(place(page).locator('a')).toHaveCount(0)

    await find(page, BIRD)
    await choose(page, 'Historical plates')
    await expect(sign(tileOf(page, BIRD))).toHaveCount(1)
  })
})

for (const [pack, name] of [['silhouette', 'the silhouettes'], ['robbie', 'Robbie\'s birds']]) {
  test(`a visitor who chose ${name} sees no sign, in the list or on a bird's page`, async ({ page, context, baseURL }) => {
    await returning(context, baseURL, { assetPack: pack })

    for (const card of [BIRD, HUMMINGBIRD].filter(Boolean)) {
      const tile = await find(page, card)
      await expect(tile.locator('app-art-wanted a, a'), card.name).toHaveCount(0)
      await expect(tile, card.name).not.toContainText('Draw this bird')
    }
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await expect(page.locator('a.art-wanted')).toHaveCount(0)
    await open(page, BIRD)
    await expect(place(page).locator('a')).toHaveCount(0)
  })
}

/** Chooses a display in the "Bird display" list at the foot of the filter panel, by the name the list prints. */
async function choose(page: Page, name: string) {
  await openFilters(page)
  await page.locator('.assetPack-select mat-select').click()
  await page.getByRole('option', { name, exact: true }).click()
  await expect(page.getByRole('option')).toHaveCount(0)
}

/**
 * Shows the build with another list of the cards for which no free painted plate was found:
 * `change` makes it of the ids the build has. The list is found in the site's script by its ids,
 * as the build wrote them, and a test fails where it is not found exactly once (`times`).
 */
async function withList(page: Page, change: (ids: number[]) => number[]) {
  let times = 0
  await page.route(/\/wingsearch\/[^/?]+\.js(\?|$)/, async route => {
    const response = await fromOwnServer(route)
    if (!response) return
    const script = await response.text()
    const start = script.indexOf(IN_SCRIPT)
    if (start < 0) return route.fulfill({ response, body: script })
    if (script.indexOf(IN_SCRIPT, start + 1) >= 0) throw new Error(`${route.request().url()} holds the list twice`)
    times++
    await route.fulfill({ response, body: script.slice(0, start) + JSON.stringify(change(IDS)) + script.slice(start + IN_SCRIPT.length) })
  })
  return { times: () => times }
}

// ---- a press, and the keyboard ----

// Following the sign asks another site for a page, which the guard of fixtures.ts counts against a
// test. So this test opens a browser profile of its own, in which every address of another host is
// answered here: the presses and the new tabs are real, and no request reaches GitHub.
test('a press and Enter on the sign open the form in a tab of its own and leave the list where it is; a press at the card\'s middle or beside the sign opens the bird\'s page', async ({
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
  await returning(context, baseURL)
  const page = await context.newPage()
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))

  const tile = await find(page, BIRD)
  await page.waitForLoadState('networkidle')
  expect(left, 'requests to another host before the sign was pressed').toEqual([])

  // A press on the sign: the form, in a new tab that cannot reach this page. The list stays.
  const [tab] = await Promise.all([context.waitForEvent('page'), sign(tile).click()])
  await tab.waitForLoadState()
  expect(tab.url()).toBe(formOf(BIRD))
  expect(await tab.evaluate(() => window.opener)).toBeNull()
  await tab.close()
  await expectPath(page, '')
  await expect(page.locator('.card-page')).toHaveCount(0)

  // The keyboard: Tab goes from the card to its sign, and Enter there opens the form too.
  await control(tile).focus()
  await page.keyboard.press('Tab')
  expect(await sign(tile).evaluate(link => link === document.activeElement)).toBe(true)
  const [second] = await Promise.all([context.waitForEvent('page'), page.keyboard.press('Enter')])
  await second.waitForLoadState()
  expect(second.url()).toBe(formOf(BIRD))
  await second.close()
  await expectPath(page, '')
  await expect(page.locator('.card-page')).toHaveCount(0)

  // A press on the card as a whole lands at the card's middle, and the middle is the card's: the
  // bird's page. (The sign lay over the middle at first, and such a press opened nothing of the card.)
  await control(tile).click()
  await expectPath(page, `card/${BIRD.id}`)
  await shows(page, BIRD.id)
  expect(context.pages()).toHaveLength(1)
  await page.goBack()
  await expectPath(page, '')
  await expect(page.locator('.card-page')).toHaveCount(0)
  await expect(sign(tile)).toBeVisible()

  // A press on the card beside the sign, inside the room the sign stands in: the bird's page.
  const beside = await tile.evaluate(el => {
    const card = el.querySelector('.content-wrapper').getBoundingClientRect()
    const link = el.querySelector('app-art-wanted a').getBoundingClientRect()
    const room = el.querySelector('app-art-wanted').getBoundingClientRect()
    // Under the sign, in the middle of what the room has left under it.
    const point = { x: link.left + link.width / 2, y: (link.bottom + room.bottom) / 2 }
    return { ...point, inRoom: point.y > link.bottom + 1 && point.y < room.bottom, onCard: point.y > card.top && point.y < card.bottom,
      hit: document.elementFromPoint(point.x, point.y)?.closest('mat-card, app-art-wanted a')?.localName ?? null }
  })
  expect([beside.inRoom, beside.onCard, beside.hit]).toEqual([true, true, 'mat-card'])
  await page.mouse.click(beside.x, beside.y)
  await expectPath(page, `card/${BIRD.id}`)
  await shows(page, BIRD.id)
  expect(context.pages()).toHaveLength(1)

  // On the page, a press on the sign opens the form and leaves the page open.
  const [third] = await Promise.all([context.waitForEvent('page'), sign(place(page)).click()])
  await third.waitForLoadState()
  expect(third.url()).toBe(formOf(BIRD))
  await third.close()
  await expectPath(page, `card/${BIRD.id}`)
  await expect(page.locator('.card-page')).toHaveCount(1)

  // One request for each press of the sign, to the form's address and to nothing else.
  expect(left).toEqual([formOf(BIRD), formOf(BIRD), formOf(BIRD)])
  expect(errors, 'uncaught errors in the page').toEqual([])
  await context.close()
})

test('Tab reaches the card and then its sign, Shift+Tab goes back to the card, and Enter on the card opens the page', async ({
  page, context, baseURL,
}) => {
  await returning(context, baseURL)
  const tile = await find(page, BIRD)
  const on = () => page.evaluate(() => {
    const active = document.activeElement
    return active.matches('app-art-wanted a') ? 'sign' : active.matches('.card-tile > mat-card') ? `card ${active.getAttribute('aria-label')}` : active.localName
  })

  await control(tile).focus()
  expect(await on()).toBe(`card ${BIRD.name}`)
  await page.keyboard.press('Tab')
  expect(await on()).toBe('sign')
  // The keyboard shows on the sign: a ring round it.
  expect(await sign(tile).evaluate(link => {
    const style = getComputedStyle(link)
    return [link.matches(':focus-visible'), style.outlineStyle, style.outlineWidth, style.outlineOffset]
  })).toEqual([true, 'solid', '3px', '2px'])
  await page.keyboard.press('Shift+Tab')
  expect(await on()).toBe(`card ${BIRD.name}`)
  // After the sign comes what follows the card in the page, not the card again.
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  expect(await on()).not.toBe('sign')
  expect(await on()).not.toBe(`card ${BIRD.name}`)

  await control(tile).focus()
  await page.keyboard.press('Enter')
  await expectPath(page, `card/${BIRD.id}`)
  await shows(page, BIRD.id)
  // On the page the sign takes the keyboard as well, and shows it.
  await sign(place(page)).focus()
  expect(await sign(place(page)).evaluate(link => link === document.activeElement)).toBe(true)
})

// ---- where the sign lies ----

// Every card that carries the sign, in the list and on its page, at the two sizes of each project:
// the sign lies on none of the card's marks, also with the ring the keyboard draws round it, and
// not on the card's middle, it is inside the card, it is large enough for a mouse or a finger, and
// all of its words are there.
// The cards are gone through in halves, so that no test is long. Each says a limit of its own, by
// the rule of README.md ("How long a test may take"): a load took 2 s and a look half a second at
// the most on a busy machine (11 Dec 2026), which is 12 s for a half of twenty-one cards, and the
// limit is 60 s.
const HALVES = [CARRYING.slice(0, Math.ceil(CARRYING.length / 2)), CARRYING.slice(Math.ceil(CARRYING.length / 2))]
// The third size of the phone is a finger in a wide window, where the list draws its smallest
// cards (151.7px wide, six in a row) and the sign is a finger's height all the same: the size at
// which the sign comes nearest to its card's middle.
const LIST_SIZES = { desktop: [[1280, 800], [990, 800]], phone: [[390, 844], [330, 640], [990, 800]] }
/** A size as a test's title says it: the phone's wide window is the desktop's size with a finger on it. */
const sizeOf = (project: string, width: number, height: number) => `${width}x${height}${project === 'phone' && width > 600 ? ' under a finger' : ''}`
const PAGE_SIZES = { desktop: [[1280, 800], [1000, 800]], phone: [[390, 844], [320, 568]] }

for (const [project, sizes] of Object.entries(LIST_SIZES)) {
  for (const [width, height] of sizes) {
    HALVES.forEach((half, at) => {
      test(`in the list at ${sizeOf(project, width, height)} the sign lies on none of its card's marks (cards ${at ? 'of the second half' : 'of the first half'})`, async ({
        page, context, baseURL,
      }) => {
        test.skip(test.info().project.name !== project, 'this size is the other project\'s')
        test.setTimeout(60_000)
        await returning(context, baseURL)
        await page.setViewportSize({ width, height })
        await page.goto('./')
        await expect(tiles(page).first()).toBeVisible()
        await page.evaluate(() => document.fonts.ready)

        const wrong: string[] = []
        for (const card of half) {
          await searchBox(page).fill(card.name)
          await expect(sign(tileOf(page, card))).toHaveCount(1)
          await frames(page)
          wrong.push(...faults(card, await tileOf(page, card).evaluate(lies), project === 'phone'))
        }
        expect(wrong).toEqual([])
      })
    })
  }
}

for (const [project, sizes] of Object.entries(PAGE_SIZES)) {
  for (const [width, height] of sizes) {
    HALVES.forEach((half, at) => {
      test(`on a bird's page at ${width}x${height} the sign lies on none of its card's marks (cards ${at ? 'of the second half' : 'of the first half'})`, async ({
        page, context, baseURL,
      }) => {
        test.skip(test.info().project.name !== project, 'this size is the other project\'s')
        test.setTimeout(60_000)
        await returning(context, baseURL)
        await page.setViewportSize({ width, height })

        const wrong: string[] = []
        for (const [nth, card] of half.entries()) {
          // The first card by its address, and every next one inside the open page (open-page.ts):
          // the card and the sign are laid out by the card's place, which is the same on either road.
          if (nth) await goOnTo(page, card.id)
          else await open(page, card)
          await expect(sign(place(page))).toHaveCount(1)
          wrong.push(...faults(card, await place(page).evaluate(lies), project === 'phone'))
        }
        expect(wrong).toEqual([])
      })
    })
  }
}

test('the sign\'s words stand out from their ground as the page\'s own text has to, in the list and on a page', async ({ page, context, baseURL }) => {
  await returning(context, baseURL)
  await find(page, BIRD)
  const inList = await paintedTexts(page, { root: '.card-grid app-art-wanted' })
  await open(page, BIRD)
  const onPage = await paintedTexts(page, { root: '.card-page app-art-wanted' })

  for (const texts of [inList, onPage]) {
    expect(texts.map(text => text.text)).toEqual([WORDS])
    expect(texts[0].ground, 'the sign has a ground of its own, and stands on no picture').toBe('#ffffff')
    expect(texts[0].ratio).toBeGreaterThanOrEqual(4.5)
  }
})

// ---- another language ----

/** What the build's file of a language has for a word of the site, or the English word where it has none. */
const inLanguage = (code: string, english: string): string => data(`i18n/${code}.json`).other[english]?.Translated || english
const nameIn = (code: string, card: Card): string => data(`i18n/${code}.json`).birds[card.id]?.['Common name'] || card.name

test('in German the sign says its words in English and says that they are English, and names the bird as the visitor\'s cards do', async ({
  page, context, baseURL,
}) => {
  await returning(context, baseURL, { language: 'de' })
  await page.goto('./')
  // The German names are there once the language file is: the card is found by its German name.
  const german = { ...BIRD, name: nameIn('de', BIRD) }
  await searchBox(page).fill(german.name)
  const tile = tileOf(page, german)
  await expect(tile).toHaveCount(1)

  expect(inLanguage('de', WORDS), 'no language has the sign\'s words yet').toBe(WORDS)
  const link = sign(tile)
  await expect(link.locator('.words')).toHaveText(WORDS)
  await expect(link.locator('.words')).toHaveAttribute('lang', 'en')
  await expect(link.locator('.words')).toHaveAttribute('dir', 'ltr')
  await expect(link).toHaveAttribute('aria-label', `${WORDS} ${german.name} (${inLanguage('de', OPENS)})`)
  // The address has the card's English name, whatever the language.
  await expect(link).toHaveAttribute('href', formOf(BIRD))
})

// A translation can be longer than the English words. Made up here: a German that has a long
// sentence for the sign. The words give way (more lines, and dots at the end where the room's
// lines do not hold them); the sign stays on its card, off the card's marks and its middle, and of
// a size for a mouse or a finger.
const LONG = 'Würdest du diesen Vogel vielleicht von Hand für Wingsearch zeichnen oder malen wollen?'
for (const [project, sizes] of Object.entries({ desktop: [[1280, 800], [990, 800]], phone: [[390, 844], [320, 568], [990, 800]] })) {
  for (const [width, height] of sizes) {
    test(`a long translation of the sign's words stays on the card and off its marks at ${sizeOf(project, width, height)}`, async ({ page, context, baseURL }) => {
      test.skip(test.info().project.name !== project, 'this size is the other project\'s')
      await returning(context, baseURL, { language: 'de' })
      await page.setViewportSize({ width, height })
      // The page is answered with German as its workbook alone has it (made-up-languages.ts), and a card
      // is looked for by the name that file prints for it: the build's own file can have a name more,
      // which a translation run brought.
      const answered = languageFile('de', { other: { [WORDS]: LONG } })
      await page.route(/\/assets\/data\/i18n\/de\.json(\?|$)/, route =>
        route.fulfill({ contentType: 'application/json; charset=utf-8', body: answered }))
      const printed: { birds: { [id: string]: { 'Common name'?: string | null } } } = JSON.parse(answered)

      const wrong: string[] = []
      for (const card of [BIRD, HUMMINGBIRD].filter(Boolean)) {
        const german = { ...card, name: printed.birds[card.id]?.['Common name'] || card.name }
        await page.goto('./')
        await searchBox(page).fill(german.name)
        const tile = tileOf(page, german)
        await expect(sign(tile)).toHaveCount(1)
        // The words are the language's, and say no language of their own.
        await expect(sign(tile).locator('.words')).toHaveText(LONG)
        expect(await sign(tile).locator('.words').getAttribute('lang')).toBeNull()
        await page.evaluate(() => document.fonts.ready)
        await frames(page)
        wrong.push(...faults(card, await tile.evaluate(lies), project === 'phone', false).map(fault => `in the list: ${fault}`))

        await open(page, card)
        await expect(sign(place(page)).locator('.words')).toHaveText(LONG)
        wrong.push(...faults(card, await place(page).evaluate(lies), project === 'phone', false).map(fault => `on the page: ${fault}`))
      }
      expect(wrong).toEqual([])
    })
  }
}

// ---- a first visit ----

// On a first visit the sign is a control like any other: it has to take a press at its middle and
// just inside both ends, in the list and on a bird's page.
for (const [width, height] of [[1280, 800], [1000, 800], [390, 844]]) {
  test(`on a first visit at ${width}x${height} the sign takes its own presses, in the list and on a bird's page`, async ({ page, context, isMobile }) => {
    test.skip(isMobile !== (width === 390), 'this size is the other project\'s')
    await page.setViewportSize({ width, height })
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await page.evaluate(() => document.fonts.ready)
    // A card of the first cards carries the sign.
    const signs = await sign(page).count()
    expect(signs).toBeGreaterThan(0)

    // Each sign is brought on screen for its presses, which can bring the list's next cards.
    const inList = await pressesMissed(page, '.card-grid app-art-wanted a.art-wanted')
    expect(inList.missed).toEqual([])
    expect(inList.tried).toBe(3 * signs)

    await open(page, BIRD)
    const onPage = await pressesMissed(page, '.card-page app-art-wanted a.art-wanted')
    expect(onPage.missed).toEqual([])
    expect(onPage.tried).toBe(3)

    // Nothing was stored.
    expect((await context.cookies()).map(cookie => cookie.name)).toEqual([])
  })
}

test('a first visit asks for no file because of the sign: the same files with the sign on the first screen as without it', async ({ page, guard }) => {
  const asked = () => [...new Set(guard.requests.map(url => new URL(url).pathname))].sort()

  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  expect(await sign(page).count(), 'signs among the first cards').toBeGreaterThan(0)
  await page.waitForLoadState('networkidle')
  const withSigns = asked()

  // The same visit with no card on the list: the site's script is answered with an empty list in it.
  guard.requests.length = 0
  const made = await withList(page, () => [])
  await page.reload()
  await expect(tiles(page)).toHaveCount(firstPage(page))
  expect(made.times(), 'how often the list was found in the site\'s script').toBe(1)
  await expect(page.locator('app-art-wanted')).toHaveCount(0)
  await page.waitForLoadState('networkidle')

  expect(withSigns).toEqual(asked())
  expect(withSigns.filter(path => /art-wanted/.test(path))).toEqual([])
})

test('the build has no file of the list: the list travels in the site\'s script', () => {
  const files = readdirSync(SITE, { recursive: true }).map(String)
  expect(files.length).toBeGreaterThan(1000)
  expect(files.filter(file => /art-wanted/i.test(file))).toEqual([])
  // The script holds the list's ids once, and neither the names the file has beside them nor what the file says of itself.
  const scripts = files.filter(file => /^[^/\\]+\.js$/.test(file)).map(file => readFileSync(join(SITE, file), 'utf8'))
  expect(scripts.filter(script => script.includes(IN_SCRIPT))).toHaveLength(1)
  expect(scripts.filter(script => script.includes('scripts/art-wanted'))).toEqual([])
  expect(scripts.filter(script => /"\d+":"[^"]+","\d+":"[^"]+"/.test(script) && script.includes(`"${IDS[0]}":${JSON.stringify(FILE.birds[IDS[0]])}`))).toEqual([])
  // No page written at build time holds the sign: it is the app's.
  expect(readFileSync(join(SITE, 'card', `${BIRD.id}.html`), 'utf8')).not.toContain('art-wanted')
})

// ---- nothing is counted ----

// The sign leaves the site, and the site counts nothing for it. Shown under the published name,
// where alone anything is counted, with the counter answered by a stand-in: the sign is pressed,
// with the press kept from going anywhere, and then the card beside it, whose own press is counted.
test('pressing the sign tells the count without cookies nothing, beside a card whose own press is counted', async ({ browser, baseURL }) => {
  const told = await counted(browser, baseURL)
  const { page } = told
  /** The names of controls that were sent since the page was loaded. */
  const pressed = () => {
    const all = told.arrived.map(address => new URL(address).searchParams.get('p'))
    return all.slice(all.lastIndexOf('/') + 1).filter(name => CONTROL_NAMES.includes(name))
  }
  // The card is brought by the address, which is no use of a control: nothing was pressed yet.
  const tile = await find(page, BIRD)

  // Whatever listens on the link hears the press; the browser is kept from following it.
  await page.evaluate(() => addEventListener('click', event => {
    if ((event.target as Element).closest('app-art-wanted a')) event.preventDefault()
  }))
  await sign(tile).click()
  await sign(tile).press('Enter')
  // The press opened nothing, and the list is where it was.
  expect(page.context().pages()).toHaveLength(1)
  await expect(tileOf(page, BIRD)).toHaveCount(1)

  // The control beside the sign is heard, so the count is listening in this tile. The names of
  // controls leave in the order of their use: a name for the sign would stand before the card's.
  await control(tile).click()
  await expect.poll(pressed, { timeout: 10_000 }).toEqual(['card-opened-bird'])
  // The card's page says its own names after that, the card's number last of them: by then
  // everything a press before it had to say has left.
  await expect.poll(() => told.cards(), { timeout: 15_000 }).toEqual([`view-card-bird-${BIRD.id}`])
  expect(pressed(), 'the controls the count was told of').toEqual(['card-opened-bird'])
  // A name is sent only where it is a name of the count's list, so the list above is everything a
  // press said. And nothing of the form's address is in anything that was sent.
  expect(told.arrived.filter(address => /github|issues|bird-art|art-wanted/i.test(address))).toEqual([])
  expect(told.others).toEqual([])
  await leave(told)
})

// ---- the daily puzzle ----

// The puzzle draws a guessed bird's picture in a row and the day's bird as its card in the reveal.
// Neither is a card of the list or of a bird's page, and neither has the sign: played here on the
// first day whose bird carries the sign, with another bird that carries it guessed first. What
// the puzzle opens over itself is another matter: the second test.
test.describe('the daily puzzle', () => {
  test.use(ZONE)

  test('has no sign in a row or on the card of the reveal, for a bird that carries the sign in the list', async ({ page, context, baseURL }) => {
    await returning(context, baseURL)
    const carrying = new Set(CARRYING.map(card => card.id))
    // The days are gone through from the first; a year of them holds several such birds.
    const day = Array.from({ length: 800 }, (_, nth) => nth + 1).find(number => carrying.has(answerOf(number).id))
    expect(day, 'a day whose bird carries the sign').toBeTruthy()
    const answer = answerOf(day)
    // Another bird of the base game or an expansion that carries the sign, to guess wrong with.
    const other = CARRYING.find(card => !card.hummingbird && card.id !== answer.id
      && !String(ROWS.find(row => row.id === card.id).Set).startsWith('promo'))

    await openDaily(page, at(day))
    await guess(page, other.name)
    await expect(rows(page)).toHaveCount(1)
    await expect(rows(page).locator('app-art-wanted, a.art-wanted')).toHaveCount(0)
    await expect(rows(page).first()).not.toContainText('Draw this bird')

    await guess(page, answer['Common name'])
    await expect(reveal(page).locator('app-bird-card')).toHaveCount(1)
    // The reveal's card is the silhouette, as in the list, and has no sign and no link on it.
    await expect(reveal(page).locator('app-bird-card .content-wrapper')).toHaveAttribute('style', new RegExp(`assets/cards/birds/${answer.id}\\.webp`))
    await expect(page.locator('app-daily-page app-art-wanted, app-daily-page a.art-wanted')).toHaveCount(0)
    await expect(page.locator('app-daily-page')).not.toContainText('Draw this bird')
  })

  // The card that a row's button opens over the puzzle is a bird's page like any other, at the
  // puzzle's address, and a bird's page has the sign on its card. It is the guessed bird's page and
  // goes by that bird alone, so it says nothing of the day's bird.
  test('a guessed bird\'s card that is opened over the puzzle is that bird\'s page, and has the sign as the page has it anywhere', async ({
    page, context, baseURL,
  }) => {
    await returning(context, baseURL)
    const carrying = new Set(CARRYING.map(card => card.id))
    // A day whose bird carries no sign, so that the sign on a guessed bird's page is that bird's own.
    const day = Array.from({ length: 800 }, (_, nth) => nth + 1).find(number => !carrying.has(answerOf(number).id))
    const answer = answerOf(day)
    const inGame = (card: Card) => !card.hummingbird && card.id !== answer.id
      && !String(ROWS.find(row => row.id === card.id).Set).startsWith('promo')
    const listed = CARRYING.find(inGame)
    const plated = ROWS.filter(row => row.CardType === 'Bird' && !LISTED.has(row.id) && row.id in PLATES).map(cardOf).find(inGame)
    const over = page.locator('.card-page-panel')
    const opener = (card: Card) => rows(page).getByRole('button', { name: `Open the card of ${card.name}`, exact: true })

    await openDaily(page, at(day))
    await guess(page, listed.name)
    await guess(page, plated.name)
    await expect(rows(page).locator('app-art-wanted, a.art-wanted')).toHaveCount(0)

    await opener(listed).click()
    await expect(over.locator('h1')).toHaveText(listed.name)
    await expect(sign(place(page))).toBeVisible()
    expect(await linkOf(sign(place(page)))).toEqual(saysOf(listed))
    expect(await place(page).evaluate(el => Array.from(el.children).map(part => part.localName))).toEqual(['app-bird-card', 'app-art-wanted'])
    await expectPath(page, 'birdle')
    // The puzzle under the page is as it was: no row has a sign.
    await expect(rows(page).locator('app-art-wanted, a.art-wanted')).toHaveCount(0)
    await over.getByRole('button', { name: 'Back', exact: true }).click()
    await expect(over).toHaveCount(0)
    await expect(page.locator('app-art-wanted, a.art-wanted')).toHaveCount(0)

    // The page of a guessed bird that has a plate has none, as anywhere.
    await opener(plated).click()
    await expect(over.locator('h1')).toHaveText(plated.name)
    await expect(over.locator('.card-page')).not.toHaveClass(/arriving/)
    await expect(place(page).locator('app-art-wanted, a')).toHaveCount(0)
    await expectPath(page, 'birdle')
  })
})
