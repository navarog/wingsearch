import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { BrowserContext, Page } from '@playwright/test'
import { PLACE_FRAGMENT } from '../src/app/art-wanted/draw-ask-words'
import { paintedTexts } from './contrast'
import { ZONE, answerOf, at, guess, openDaily, reveal, rows } from './daily'
import {
  BIRD, CARRYING, Card, FILE, HUMMINGBIRD, IDS, LISTED, PLATES, ROWS, SECOND, SITE, TAKEN_OFF_THE_LIST, WITH_PLATE, WORDS, ask, cardOf,
  data, face, find, formOf, frames, open, placeGone, placeOpen, sign, tileOf, wrapper,
} from './draw-ask'
import { test, expect, expectPath, openFilters, pressesMissed, searchBox, tiles, firstPage } from './fixtures'
import { languageFile } from './made-up-languages'
import { flatPicture } from './made-up-plate.mjs'
import { goOnTo } from './open-page'
import { fromOwnServer } from './own-server'

// The sign that asks for hand-made art (src/app/art-wanted). A bird for which no free painted plate
// was found keeps its silhouette, and for a visitor whose display is the historical plates the
// bird's page has a sign under its card: a few words that ask for a picture of the bird. Which
// birds those are is a list in the repository (src/app/art-wanted/art-wanted.json), and a card
// carries the sign where it is on the list and has no plate.
//
// The list has no sign: a card of the list is its control and nothing else, for every card. The
// sign is on a card's page alone, a link of its own in a line under the card, where it lies on no
// mark of the card and on no part of the silhouette's bird. It stays on the site: a press opens the
// place that says what a picture is asked to be, which draw-ask.spec.ts holds. Here, on the build:
// that no card of the list has a sign, which cards' pages have it and with which display, what the
// link says of itself, where it lies and how large it is on every card that carries it, and that it
// asks no server for anything.

/** The list in the site's script, as the build wrote it. */
const IN_SCRIPT = `[${IDS.join(',')}]`

test('the cards the tests take are of their kinds, and the list has cards that carry the sign', () => {
  expect(CARRYING.length).toBeGreaterThan(0)
  expect(BIRD && SECOND, 'two birds carry the sign').toBeTruthy()
  // The bird that a test takes off the list has no plate and is on the list as the repository has it:
  // off a made list it is a bird without a plate that is not on the list, which no pack need have.
  expect([TAKEN_OFF_THE_LIST.id in PLATES, LISTED.has(TAKEN_OFF_THE_LIST.id)]).toEqual([false, true])
  expect([WITH_PLATE.id in PLATES, LISTED.has(WITH_PLATE.id)]).toEqual([true, false])
  // Every id of the list is a card of the build under the name the list has for it.
  for (const id of IDS) expect(ROWS.find(row => row.id === id)?.['Common name'], `card ${id}`).toBe(FILE.birds[id])
})

// ---- the list and the page ----

/** The card's control in its tile: what opens the card's page. */
const control = (tile: ReturnType<typeof tileOf>) => tile.locator('mat-card')

/** A visitor who comes back with what they have stored. */
const returning = (context: BrowserContext, baseURL: string, more: Record<string, string> = {}) =>
  context.addCookies(Object.entries(more).map(([name, value]) => ({ name, value, url: baseURL })))

/** What the sign says of itself: where it leads, how it opens, its name and its words. */
const linkOf = (link: ReturnType<typeof sign>) => link.evaluate((a: HTMLAnchorElement) => {
  const url = new URL(a.href)
  return {
    site: url.origin === location.origin, path: url.pathname, query: url.search, hash: url.hash, target: a.target, rel: a.rel,
    name: a.getAttribute('aria-label'), words: a.textContent.replace(/\s+/g, ' ').trim(),
  }
})
/** What the sign of a card says: the card's own address with the place's name after it, in this tab, named by its words and the bird. */
const saysOf = (card: Card, name = card.name) => ({
  site: true, path: `/wingsearch/card/${card.id}`, query: '', hash: `#${PLACE_FRAGMENT}`, target: '', rel: '',
  name: `${WORDS} ${name}`, words: WORDS,
})

/** What a tile of the list holds besides its card's control, and whether it is a box of its own for something laid over the card. */
const tileHolds = (tile: ReturnType<typeof tileOf>) => tile.evaluate(el => ({
  parts: Array.from(el.children).map(part => part.localName),
  links: el.querySelectorAll('a, [role=link]').length,
  position: getComputedStyle(el).position,
  says: /draw this bird/i.test(el.textContent),
}))
const CARD_ALONE = { parts: ['mat-card'], links: 0, position: 'static', says: false }

interface Lies {
  /** The sign's painted box and the box that takes a press, or null where the page has no sign. */
  painted: { width: number, height: number } | null
  press: { width: number, height: number } | null
  /** What the painted box, with the ring the keyboard draws round it, lies on: the card, or something the species links draw. */
  over: string[]
  /** What the box that takes a press lies on: the card, or a link to the species. */
  pressOver: string[]
  /** The sides on which the sign reaches out of the column that holds the card. */
  outside: string[]
  /** The words as they are set: the size of their letters, and whether some of them are cut off. */
  letters: number
  cut: boolean
}
/**
 * Where the sign lies on a card's page. `holder` is what holds the card there: the card's place,
 * the sign's line and the links to the species. Every printed mark of the card and every pixel of
 * the silhouette's bird is inside the card's place, so the sign lies on none of them where it lies
 * clear of that place: its painted box with the keyboard's ring, and the box that takes a press.
 */
const lies = (holder: Element): Lies => {
  const link = holder.querySelector('app-art-wanted a.art-wanted')
  if (!link) return { painted: null, press: null, over: [], pressOver: [], outside: [], letters: 0, cut: false }
  // The ring round the painted box while the keyboard is on the sign: 3px, 2px away.
  const RING = 5
  const painted = link.querySelector('.painted').getBoundingClientRect()
  const press = link.getBoundingClientRect()
  const column = holder.getBoundingClientRect()
  const marks: [string, DOMRect][] = [['the card', holder.querySelector('.card-content').getBoundingClientRect()]]
  const species = holder.querySelector('app-species-links')
  const walker = document.createTreeWalker(species, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.textContent.trim()) continue
    const range = document.createRange()
    range.selectNodeContents(node)
    for (const rect of range.getClientRects()) marks.push([`the species links' text "${node.textContent.trim().slice(0, 30)}"`, rect])
  }
  for (const picture of species.querySelectorAll('img, svg')) marks.push(['a picture of the species links', picture.getBoundingClientRect()])
  const touches = (box: DOMRect, by: number) => marks.filter(([, mark]) => mark.width > 0 && mark.height > 0
    && mark.left < box.right + by && mark.right > box.left - by && mark.top < box.bottom + by && mark.bottom > box.top - by).map(([name]) => name)
  const controls: [string, DOMRect][] = [marks[0], ...Array.from(species.querySelectorAll('a'))
    .map((a): [string, DOMRect] => [`the link "${a.textContent.trim()}"`, a.getBoundingClientRect()])]
  const words = link.querySelector('.words')
  return {
    painted: { width: painted.width, height: painted.height },
    press: { width: press.width, height: press.height },
    over: [...new Set(touches(painted, RING))],
    pressOver: controls.filter(([, box]) => box.width > 0 && box.left < press.right - 0.5 && box.right > press.left + 0.5
      && box.top < press.bottom - 0.5 && box.bottom > press.top + 0.5).map(([name]) => name),
    outside: [painted.left < column.left - 0.5 ? 'left' : '', painted.right > column.right + 0.5 ? 'right' : ''].filter(Boolean),
    letters: parseFloat(getComputedStyle(link).fontSize),
    cut: words.scrollHeight > words.clientHeight + 1 || words.scrollWidth > words.clientWidth + 1,
  }
}
/**
 * The most the sign's painted box may take with its English words: half of the least it took while
 * it lay on the card. Measured on the build before the sign left the card, on every card that
 * carried it: 7,683 px² in a window 1280x800, 11,378 at 390x844 and 9,153 at 320x568, and no less
 * at 1000x800 or 860x800.
 */
const MOST_PAINTED = 7683 / 2
/** What is wrong with where a card's sign lies on its page, for a finger where `finger` says so. Nothing, where it lies well. */
function faults(card: Card, found: Lies, finger: boolean, english = true): string[] {
  if (!found.painted) return [`${card.name} (${card.id}) has no sign`]
  const least = finger ? 44 : 24
  const area = found.painted.width * found.painted.height
  return [
    ...found.over.map(mark => `lies on ${mark}, or its ring does`),
    ...found.pressOver.map(mark => `takes a press on ${mark}`),
    ...found.outside.map(side => `reaches out of the card's column at the ${side}`),
    english && area > MOST_PAINTED ? `is painted on ${Math.round(area)} px², more than half of what it took on the card` : '',
    found.press.width < 44 - 0.5 ? `takes a press on ${found.press.width}px of width` : '',
    found.press.height < least - 0.5 ? `takes a press on ${found.press.height}px of height, under the ${least}px of a ${finger ? 'finger' : 'mouse'}` : '',
    found.painted.height < 24 - 0.5 ? `is painted ${found.painted.height}px high` : '',
    found.letters < 11 ? `has letters of ${found.letters}px` : '',
    found.cut ? 'has some of its words cut off' : '',
  ].filter(Boolean).map(fault => `the sign of ${card.name} (${card.id}) ${fault}`)
}

// The look is tried on what it is for: a sign that is laid over the card again, as it lay before,
// has to be named, and so has one whose pressing box is no taller than what is painted on a phone.
test('the look at where the sign lies names a sign that lies on the card, and one that is too low for a finger', async ({ page, isMobile }) => {
  const holder = await open(page, BIRD)
  expect(faults(BIRD, await holder.evaluate(lies), isMobile)).toEqual([])

  await sign(holder).evaluate((link: HTMLElement) => {
    link.parentElement.style.cssText = 'position: absolute; inset: 26% 5% 51% 25%'
    link.closest('.card-wrapper').querySelector<HTMLElement>('.card-content').style.position = 'relative'
    link.closest('.card-wrapper').querySelector('.card-content').append(link.parentElement)
  })
  // The planted sign is inside the card's place, which the holder still holds.
  expect(faults(BIRD, await holder.evaluate(lies), isMobile).join('\n')).toContain(`the sign of ${BIRD.name} (${BIRD.id}) lies on the card`)

  await open(page, BIRD)
  await sign(holder).evaluate((link: HTMLElement) => link.style.minHeight = '0')
  const low = faults(BIRD, await holder.evaluate(lies), true)
  expect(low.join('\n')).toMatch(/takes a press on [\d.]+px of height, under the 44px of a finger/)
})

// ---- the list has no sign ----

test.describe('for a visitor whose display is the historical plates', () => {
  test.beforeEach(({ context, baseURL }) => returning(context, baseURL))

  test('a bird of the list that has no plate has no sign in the list: its tile is its card and nothing else', async ({ page }) => {
    const tile = await find(page, BIRD)

    expect(await tileHolds(tile)).toEqual(CARD_ALONE)
    await expect(page.locator('.card-grid app-art-wanted, .card-grid a.art-wanted')).toHaveCount(0)
    await expect(page.getByRole('link', { name: new RegExp(`^${WORDS.replace('?', '\\?')}`) })).toHaveCount(0)
    await expect(control(tile)).toHaveAttribute('role', 'button')
    await expect(control(tile)).toHaveAttribute('aria-label', BIRD.name)
    // The card keeps its silhouette.
    expect(await tile.locator('.content-wrapper').evaluate((el: HTMLElement) => el.style.backgroundImage)).toContain(`assets/cards/birds/${BIRD.id}.webp`)
  })

  test('a hummingbird of the list that has no plate has none in the list either, and has it on its page', async ({ page, isMobile }) => {
    test.skip(!HUMMINGBIRD, 'no hummingbird card carries the sign')
    const tile = await find(page, HUMMINGBIRD)
    expect(await tileHolds(tile)).toEqual(CARD_ALONE)

    const holder = await open(page, HUMMINGBIRD)
    expect(await linkOf(sign(holder))).toEqual(saysOf(HUMMINGBIRD))
    expect(faults(HUMMINGBIRD, await holder.evaluate(lies), isMobile)).toEqual([])
  })

  test('no card of the list is a link or holds one, as the list opens', async ({ page }) => {
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await expect(page.locator('.card-grid a, .card-grid [role=link]')).toHaveCount(0)
    await expect(page.locator('.card-grid app-art-wanted')).toHaveCount(0)
    expect(await tiles(page).evaluateAll(all => all.filter(tile => tile.children.length !== 1 || getComputedStyle(tile).position !== 'static').length)).toBe(0)
  })

  test('a bird without a plate that is not on the list has no sign on its page, and neither has a bird with a plate', async ({ page }) => {
    // The pack need not have a bird without a plate that is not on the list, so the test makes one: the
    // site's script is answered with the list as it was built but for one bird that carries the sign.
    const made = await withList(page, ids => ids.filter(id => id !== TAKEN_OFF_THE_LIST.id))
    for (const card of [TAKEN_OFF_THE_LIST, WITH_PLATE]) {
      const tile = await find(page, card)
      expect(made.times(), 'how often the list was found in the site\'s script').toBeGreaterThan(0)
      expect(await tileHolds(tile), card.name).toEqual(CARD_ALONE)
      const holder = await open(page, card)
      await expect(holder.locator('app-art-wanted'), `the page of ${card.name}`).toHaveCount(0)
      await expect(page.locator('.card-page a.art-wanted'), `the page of ${card.name}`).toHaveCount(0)
      // What holds the card there holds the card's place and the species links, as it always did.
      expect(await holder.evaluate(el => Array.from(el.children).map(part => part.localName)), `the page of ${card.name}`).toEqual(['div', 'app-species-links'])
      await expect(face(page), `the page of ${card.name}`).toHaveCSS('position', 'static')
    }
    // The bird without a plate is the silhouette it always was.
    const tile = await find(page, TAKEN_OFF_THE_LIST)
    expect(await tile.locator('.content-wrapper').evaluate((el: HTMLElement) => el.style.backgroundImage))
      .toContain(`assets/cards/birds/${TAKEN_OFF_THE_LIST.id}.webp`)
  })

  test('a bird of the list that has a plate has no sign on its page', async ({ page }) => {
    // The list is in the site's script. The test answers the request for that script with the script
    // as it was built but for two cards: a bird that has a plate, which the test puts onto the list,
    // and a bird that has none, which it first takes off the list and then puts onto it again. That
    // the same bird has no sign off the list and has it on the list shows that the list the page goes
    // by is the one the test wrote.
    let put = false
    const made = await withList(page,
      ids => [...ids.filter(id => id !== TAKEN_OFF_THE_LIST.id), WITH_PLATE.id, ...(put ? [TAKEN_OFF_THE_LIST.id] : [])])

    const plated = await find(page, WITH_PLATE)
    expect(made.times(), 'how often the list was found in the site\'s script').toBe(1)
    expect(await plated.locator('.content-wrapper').evaluate((el: HTMLElement) => el.style.backgroundImage)).toContain(`birds-plates/${WITH_PLATE.id}.webp`)
    expect(await tileHolds(plated)).toEqual(CARD_ALONE)
    const holder = await open(page, WITH_PLATE)
    await expect(holder.locator('app-art-wanted a')).toHaveCount(0)

    // The bird without a plate, off the list the test wrote: no sign on its page.
    await open(page, TAKEN_OFF_THE_LIST)
    await expect(page.locator('.card-page a.art-wanted')).toHaveCount(0)

    // The same bird put onto the list: nothing in the list, the sign on its page.
    put = true
    expect(await tileHolds(await find(page, TAKEN_OFF_THE_LIST))).toEqual(CARD_ALONE)
    await open(page, TAKEN_OFF_THE_LIST)
    expect(await linkOf(sign(wrapper(page)))).toEqual(saysOf(TAKEN_OFF_THE_LIST))
  })

  test('a bird\'s page has the sign under its card, between the card and the links to the species: a link to the place, named after the bird', async ({ page }) => {
    const holder = await open(page, BIRD)

    // The card is the first thing in its place, and the only one: the sign is no part of it.
    expect(await face(page).evaluate(el => Array.from(el.children).map(part => part.localName))).toEqual(['app-bird-card'])
    await expect(face(page)).toHaveCSS('position', 'static')
    expect(await holder.evaluate(el => Array.from(el.children).map(part => part.localName))).toEqual(['div', 'app-art-wanted', 'app-species-links'])
    await expect(sign(holder)).toBeVisible()
    expect(await linkOf(sign(holder))).toEqual(saysOf(BIRD))
    // A screen reader finds it as a link, by its words and the bird's name, with no word of another site.
    await expect(page.getByRole('link', { name: `${WORDS} ${BIRD.name}`, exact: true })).toHaveCount(1)
    await expect(sign(holder)).not.toHaveAttribute('aria-label', /GitHub|new tab/i)
    await expect(holder.locator('app-bird-card a')).toHaveCount(0)
    // The page's "Fan art" part is as it was: its one link to the form, with this bird filled in.
    const fanArt = page.locator('.card-page app-fan-art a[href*="template=bird-art.yml"]')
    await expect(fanArt).toHaveCount(1)
    await expect(fanArt).toHaveAttribute('href', formOf(BIRD))
    // And no other link of the page leads to the form.
    await expect(page.locator('.card-page a[href*="template=bird-art.yml"]')).toHaveCount(1)
  })

  test('the page of a bird that a player has sent a picture of has no sign, and the next bird of the list on the same open page has its sign', async ({ page }) => {
    // A made-up record of somebody who does not exist, and a picture of one flat colour.
    await page.route(/\/assets\/data\/community-art\.json$/, route => route.fulfill({ json: { about: 'made up for a test', pictures: { [BIRD.id]: {
      bird: BIRD.name, scientific: 'Made up', name: 'Jane Example', licence: 'CC-BY-4.0',
      date: '2026-12-01', issue: 12, changes: 'resized, WebP', sha256: '0'.repeat(64),
    } } } }))
    await page.route(/\/assets\/cards\/birds-community\/\d+\.webp$/,
      route => route.fulfill({ contentType: 'image/webp', body: flatPicture(680, 1020, [91, 127, 154, 255]) }))

    const holder = await open(page, BIRD)
    await expect(page.locator('.card-page app-fan-art figcaption')).toContainText('Jane Example')
    await expect(sign(holder)).toHaveCount(0)
    // No line is kept for it: the species links follow the card as on any other page.
    expect(await holder.locator('app-art-wanted').evaluateAll(all => all.map(el => el.getBoundingClientRect().height))).toEqual([0])
    // Another bird of the list, on the same open page, has its sign.
    await goOnTo(page, SECOND.id)
    expect(await linkOf(sign(wrapper(page)))).toEqual(saysOf(SECOND))
  })

  test('choosing the silhouettes takes the sign off a bird\'s page, and choosing the plates brings it back', async ({ page }) => {
    await open(page, BIRD)
    await expect(sign(wrapper(page))).toHaveCount(1)

    await find(page, BIRD)
    await choose(page, 'Silhouettes')
    await open(page, BIRD)
    await expect(page.locator('.card-page app-art-wanted a')).toHaveCount(0)
    await expect(wrapper(page)).not.toContainText('Draw this bird')

    await find(page, BIRD)
    await choose(page, 'Historical plates')
    await open(page, BIRD)
    await expect(sign(wrapper(page))).toHaveCount(1)
  })
})

for (const [pack, name] of [['silhouette', 'the silhouettes'], ['robbie', 'Robbie\'s birds']]) {
  test(`a visitor who chose ${name} sees no sign, in the list or on a bird's page`, async ({ page, context, baseURL }) => {
    await returning(context, baseURL, { assetPack: pack })

    for (const card of [BIRD, HUMMINGBIRD].filter(Boolean)) {
      const tile = await find(page, card)
      expect(await tileHolds(tile), card.name).toEqual(CARD_ALONE)
      await open(page, card)
      await expect(page.locator('.card-page app-art-wanted a'), card.name).toHaveCount(0)
      await expect(wrapper(page), card.name).not.toContainText('Draw this bird')
    }
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await expect(page.locator('a.art-wanted')).toHaveCount(0)
  })
}

// Every card that carries the sign on its page, in the list, at the sizes of each project: its
// tile is its card and nothing else. The third and fourth sizes of the phone are the ones at which
// the sign was held to its card while it lay there: the smallest cards under a finger, and the
// narrowest phone. The cards are gone through in halves, so that no test is long. Each says a
// limit of its own, by the rule of README.md ("How long a test may take"): a search took half a
// second at the most on a busy machine (11 Dec 2026), which is 9 s for a half of eighteen cards.
const HALVES = [CARRYING.slice(0, Math.ceil(CARRYING.length / 2)), CARRYING.slice(Math.ceil(CARRYING.length / 2))]
const LIST_SIZES = { desktop: [[1280, 800], [990, 800]], phone: [[390, 844], [330, 640], [990, 800], [320, 568]] }
/** A size as a test's title says it: the phone's wide window is the desktop's size with a finger on it. */
const sizeOf = (project: string, width: number, height: number) => `${width}x${height}${project === 'phone' && width > 600 ? ' under a finger' : ''}`
const PAGE_SIZES = { desktop: [[1280, 800], [1000, 800]], phone: [[390, 844], [320, 568]] }

for (const [project, sizes] of Object.entries(LIST_SIZES)) {
  for (const [width, height] of sizes) {
    HALVES.forEach((half, nth) => {
      test(`in the list at ${sizeOf(project, width, height)} no card that hand-made art is asked for has a sign (cards ${nth ? 'of the second half' : 'of the first half'})`, async ({
        page, context, baseURL,
      }) => {
        test.skip(test.info().project.name !== project, 'this size is the other project\'s')
        test.setTimeout(60_000)
        await returning(context, baseURL)
        await page.setViewportSize({ width, height })
        await page.goto('./')
        await expect(tiles(page).first()).toBeVisible()

        const wrong: string[] = []
        for (const card of half) {
          await searchBox(page).fill(card.name)
          await expect(tileOf(page, card)).toHaveCount(1)
          await frames(page)
          const holds = await tileHolds(tileOf(page, card))
          if (JSON.stringify(holds) !== JSON.stringify(CARD_ALONE)) wrong.push(`${card.name} (${card.id}): ${JSON.stringify(holds)}`)
        }
        expect(wrong).toEqual([])
        await expect(page.locator('app-art-wanted')).toHaveCount(0)
      })
    })

    test(`in the list at ${sizeOf(project, width, height)} no card has a sign after the list has taken its next cards twice`, async ({ page, context, baseURL }) => {
      test.skip(test.info().project.name !== project, 'this size is the other project\'s')
      await returning(context, baseURL)
      await page.setViewportSize({ width, height })
      await page.goto('./')
      await expect(tiles(page).first()).toBeVisible()
      // Cards that carry the sign on their pages are among the list's first cards: the scrolls bring more of them.
      let before = await tiles(page).count()
      for (let scroll = 0; scroll < 2; scroll++) {
        await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
        await expect.poll(() => tiles(page).count(), { message: `the list takes cards at scroll ${scroll + 1}` }).toBeGreaterThan(before)
        before = await tiles(page).count()
      }
      const names = await tiles(page).locator('mat-card').evaluateAll(cards => cards.map(card => card.getAttribute('aria-label')))
      expect(CARRYING.filter(card => names.includes(card.name)).length, 'cards on the page that carry the sign on their own page').toBeGreaterThan(0)
      await expect(page.locator('.card-grid app-art-wanted, .card-grid a, .card-grid [role=link]')).toHaveCount(0)
      expect(await tiles(page).evaluateAll(all => all.filter(tile => tile.children.length !== 1 || getComputedStyle(tile).position !== 'static').length)).toBe(0)
      await expect(page.locator('.card-grid')).not.toContainText('Draw this bird')
    })
  }
}

// ---- a press, and the keyboard ----

test('a press and Enter on the sign open the place over the bird\'s page, in the same tab; the keyboard shows on the sign, and Tab goes on from it to the links under the card', async ({
  page, context, baseURL, guard,
}) => {
  await returning(context, baseURL)
  const holder = await open(page, BIRD)
  // The sign is brought into the window first, as a press brings it, and the page is left to rest there:
  // what a page asks for when it is scrolled, a picture whose place has come near, is not the sign's.
  await sign(holder).scrollIntoViewIfNeeded()
  await page.waitForLoadState('networkidle')
  const before = guard.requests.length

  // A press on the sign: the place, over the page, at the card's address with the place's name after it. No tab opens.
  await sign(holder).click()
  await placeOpen(page)
  await expect(page).toHaveURL(url => url.pathname === `/wingsearch/card/${BIRD.id}` && url.hash === `#${PLACE_FRAGMENT}`)
  expect(context.pages()).toHaveLength(1)
  // Nothing was asked of any server for it: the sign, the place and its words are in what the page had.
  expect(guard.requests.slice(before)).toEqual([])
  await expect(page.locator('.card-page')).toHaveCount(1)
  await ask(page).getByRole('button', { name: 'Close', exact: true }).click()
  await placeGone(page)
  await expect(page).toHaveURL(url => url.pathname === `/wingsearch/card/${BIRD.id}` && url.hash === '')

  // The keyboard: the sign takes it, shows it by a ring round what is painted, and Enter opens the place.
  await sign(holder).focus()
  await page.keyboard.press('Shift+Tab')
  await expect(sign(holder)).not.toBeFocused()
  await page.keyboard.press('Tab')
  await expect(sign(holder)).toBeFocused()
  expect(await sign(holder).evaluate(link => {
    const style = getComputedStyle(link.querySelector('.painted'))
    return [link.matches(':focus-visible'), style.outlineStyle, style.outlineWidth, style.outlineOffset]
  })).toEqual([true, 'solid', '3px', '2px'])
  await page.keyboard.press('Enter')
  await placeOpen(page)
  expect(context.pages()).toHaveLength(1)
  await page.keyboard.press('Escape')
  await placeGone(page)
  await expect(sign(holder)).toBeFocused()
  // After the sign comes what follows the card: the first link to the species.
  await page.keyboard.press('Tab')
  await expect(holder.locator('app-species-links a').first()).toBeFocused()
})

// ---- where the sign lies ----

// Every card that carries the sign, on its page, at the two sizes of each project: the sign lies
// under the card, clear of it also with the ring the keyboard draws round it, on nothing that the
// links to the species draw, inside the card's column; what is painted is no more than half of
// what was painted while the sign lay on the card; what takes a press is large enough for a mouse
// or a finger; and all of its words are there.
for (const [project, sizes] of Object.entries(PAGE_SIZES)) {
  for (const [width, height] of sizes) {
    HALVES.forEach((half, nth) => {
      test(`on a bird's page at ${width}x${height} the sign lies under the card, on no part of it, small and large enough to press (cards ${nth ? 'of the second half' : 'of the first half'})`, async ({
        page, context, baseURL,
      }) => {
        test.skip(test.info().project.name !== project, 'this size is the other project\'s')
        test.setTimeout(60_000)
        await returning(context, baseURL)
        await page.setViewportSize({ width, height })

        const wrong: string[] = []
        for (const [at, card] of half.entries()) {
          // The first card by its address, and every next one inside the open page (open-page.ts):
          // the card and the sign are laid out by the card's column, which is the same on either road.
          if (at) await goOnTo(page, card.id)
          else await open(page, card)
          await expect(sign(wrapper(page))).toHaveCount(1)
          wrong.push(...faults(card, await wrapper(page).evaluate(lies), project === 'phone'))
        }
        expect(wrong).toEqual([])
      })
    })
  }
}

test('the sign\'s words stand out from their ground as the page\'s own text has to', async ({ page, context, baseURL }) => {
  await returning(context, baseURL)
  await open(page, BIRD)
  const texts = await paintedTexts(page, { root: '.card-page app-art-wanted' })

  expect(texts.map(text => text.text)).toEqual([WORDS])
  expect(texts[0].ground, 'the sign has a ground of its own, and stands on no picture').toMatch(/^#[0-9a-f]{6}$/)
  expect(texts[0].ratio).toBeGreaterThanOrEqual(4.5)
})

// ---- another language ----

/** What the build's file of a language has for a word of the site, or the English word where it has none. */
const inLanguage = (code: string, english: string): string => data(`i18n/${code}.json`).other[english]?.Translated || english
const nameIn = (code: string, card: Card): string => data(`i18n/${code}.json`).birds[card.id]?.['Common name'] || card.name

test('in German the sign says its words in English and says that they are English, and names the bird as the visitor\'s cards do', async ({
  page, context, baseURL,
}) => {
  await returning(context, baseURL, { language: 'de' })
  const holder = await open(page, BIRD)
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  const german = nameIn('de', BIRD)
  await expect(page.locator('.card-page h1')).toHaveText(german)

  expect(inLanguage('de', WORDS), 'no language has the sign\'s words yet').toBe(WORDS)
  const link = sign(holder)
  await expect(link.locator('.words')).toHaveText(WORDS)
  await expect(link.locator('.words')).toHaveAttribute('lang', 'en')
  await expect(link.locator('.words')).toHaveAttribute('dir', 'ltr')
  await expect(link).toHaveAttribute('aria-label', `${WORDS} ${german}`)
  // The address is the card's own, whatever the language.
  expect(await linkOf(link)).toEqual(saysOf(BIRD, german))
})

// A translation can be longer than the English words. Made up here: a German that has a long
// sentence for the sign. The words give way (more lines); the sign stays under its card, inside
// the card's column and clear of the card and of the links under it, and what takes a press keeps
// its size for a mouse or a finger.
const LONG = 'Würdest du diesen Vogel vielleicht von Hand für Wingsearch zeichnen oder malen wollen?'
for (const [project, sizes] of Object.entries(PAGE_SIZES)) {
  for (const [width, height] of sizes) {
    test(`a long translation of the sign's words stays under the card, in its column and off the links under it, at ${width}x${height}`, async ({ page, context, baseURL }) => {
      test.skip(test.info().project.name !== project, 'this size is the other project\'s')
      await returning(context, baseURL, { language: 'de' })
      await page.setViewportSize({ width, height })
      await page.route(/\/assets\/data\/i18n\/de\.json(\?|$)/, route =>
        route.fulfill({ contentType: 'application/json; charset=utf-8', body: languageFile('de', { other: { [WORDS]: LONG } }) }))

      const wrong: string[] = []
      for (const card of [BIRD, HUMMINGBIRD].filter(Boolean)) {
        await open(page, card)
        // The words are the language's, and say no language of their own.
        await expect(sign(wrapper(page)).locator('.words')).toHaveText(LONG)
        expect(await sign(wrapper(page)).locator('.words').getAttribute('lang')).toBeNull()
        await frames(page)
        wrong.push(...faults(card, await wrapper(page).evaluate(lies), project === 'phone', false))
      }
      expect(wrong).toEqual([])
    })
  }
}

// ---- a first visit ----

// On a first visit the sign is a control like any other: it has to take a press at its middle and
// just inside both ends. The list has none to press.
for (const [width, height] of [[1280, 800], [1000, 800], [390, 844]]) {
  test(`on a first visit at ${width}x${height} the list has no sign, and the sign of a bird's page takes its own presses`, async ({ page, context, isMobile }) => {
    test.skip(isMobile !== (width === 390), 'this size is the other project\'s')
    await page.setViewportSize({ width, height })
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await expect(page.locator('app-art-wanted, a.art-wanted')).toHaveCount(0)

    await open(page, BIRD)
    const onPage = await pressesMissed(page, '.card-page app-art-wanted a.art-wanted')
    expect(onPage.missed).toEqual([])
    expect(onPage.tried).toBe(3)
    // And the press is a press: the place opens.
    if (isMobile) await sign(wrapper(page)).tap()
    else await sign(wrapper(page)).click()
    await placeOpen(page)

    // Nothing was stored.
    expect((await context.cookies()).map(cookie => cookie.name)).toEqual([])
  })
}

test('a first visit to the list asks for the same files whatever the list of those birds holds, and for none because of the sign or its place', async ({
  page, guard,
}) => {
  const asked = () => [...new Set(guard.requests.map(url => new URL(url).pathname))].sort()

  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await page.waitForLoadState('networkidle')
  const asBuilt = asked()

  // The same visit with no card on the list: the site's script is answered with an empty list in it.
  guard.requests.length = 0
  const made = await withList(page, () => [])
  await page.reload()
  await expect(tiles(page)).toHaveCount(firstPage(page))
  expect(made.times(), 'how often the list was found in the site\'s script').toBe(1)
  await page.waitForLoadState('networkidle')

  expect(asBuilt).toEqual(asked())
  expect(asBuilt.filter(path => /art-wanted|draw-ask|draw-this-bird/.test(path))).toEqual([])
})

test('the build has no file of the list, of the sign or of its place: they travel in the site\'s script', () => {
  const files = readdirSync(SITE, { recursive: true }).map(String)
  expect(files.length).toBeGreaterThan(1000)
  expect(files.filter(file => /art-wanted|draw-ask|draw-this-bird/i.test(file))).toEqual([])
  // The script holds the list's ids once, and neither the names the file has beside them nor what the file says of itself.
  const scripts = files.filter(file => /^[^/\\]+\.js$/.test(file)).map(file => readFileSync(join(SITE, file), 'utf8'))
  expect(scripts.filter(script => script.includes(IN_SCRIPT))).toHaveLength(1)
  expect(scripts.filter(script => script.includes('scripts/art-wanted'))).toEqual([])
  expect(scripts.filter(script => /"\d+":"[^"]+","\d+":"[^"]+"/.test(script) && script.includes(`"${IDS[0]}":${JSON.stringify(FILE.birds[IDS[0]])}`))).toEqual([])
  // The place's name is in the script that the first load has, once: no script is fetched for the place.
  expect(scripts.filter(script => script.includes(`"${PLACE_FRAGMENT}"`))).toHaveLength(1)
  // No page written at build time holds the sign or the place: they are the app's.
  const served = readFileSync(join(SITE, 'card', `${BIRD.id}.html`), 'utf8')
  expect(served).not.toContain('art-wanted')
  expect(served).not.toContain(PLACE_FRAGMENT)
  expect(served).not.toContain(WORDS)
})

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

// ---- the daily puzzle ----

// The puzzle draws a guessed bird's picture in a row and the day's bird as its card in the reveal.
// Neither is a bird's page, and neither has the sign: played here on the first day whose bird
// carries the sign on its page, with another bird that carries it guessed first. What the puzzle
// opens over itself is another matter: the second test.
test.describe('the daily puzzle', () => {
  test.use(ZONE)

  test('has no sign in a row or on the card of the reveal, for a bird that carries the sign on its page', async ({ page, context, baseURL }) => {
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
  // puzzle's address, and a bird's page has the sign under its card. It is the guessed bird's page
  // and goes by that bird alone, so it says nothing of the day's bird.
  test('a guessed bird\'s card that is opened over the puzzle is that bird\'s page, and has the sign under its card as the page has it anywhere', async ({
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
    await expect(sign(wrapper(page))).toBeVisible()
    expect(await linkOf(sign(wrapper(page)))).toEqual(saysOf(listed))
    expect(await face(page).evaluate(el => Array.from(el.children).map(part => part.localName))).toEqual(['app-bird-card'])
    expect(await wrapper(page).evaluate(el => Array.from(el.children).map(part => part.localName))).toEqual(['div', 'app-art-wanted', 'app-species-links'])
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
    await expect(wrapper(page).locator('app-art-wanted')).toHaveCount(0)
    await expectPath(page, 'birdle')
  })
})
