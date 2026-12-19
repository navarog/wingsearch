import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { BrowserContext, Locator, Page } from '@playwright/test'
import { test, expect, expectPath, searchBox, tiles, COUNTER, PARTS_OF_A_PAGE, firstPage } from './fixtures'
import { withoutItsPart } from './made-up-sightings'
import { watchThePage } from './page-watch'
import { TODAY } from './languages-today'

// The plate of a bird's page and the "Bird display" list (src/app/page-plate/, src/app/store/asset-packs.ts),
// in the real build. The list says how the cards are painted, in the list of cards and on a card's
// page. The plate of a bird's page is not a matter of that list: the page of a card the site has a
// plate for shows the plate whole, with its credit under it, to every visitor, beside the card or
// after what the card says and never in the card's place. A card without a plate has no place for
// one and its page asks for nothing of the pack.
//
// A visitor who has chosen nothing is shown the historical plates on the cards as well: the card of
// such a page is painted with the bird's plate, and the plate stands whole beside it. The card and
// the page's plate differ for a visitor who chose the silhouettes or Robbie's birds, and that is the
// visitor of most tests here: the plate with its credit beside a card that is no plate. A first
// visit is a visit of someone who has chosen nothing.
// plates.spec.ts and the files beside it hold the page whose card is painted with the plate, and
// what the list does with a choice.

const SITE = process.env.E2E_SITE || 'dist/wingsearch'
const data = (file: string) => JSON.parse(readFileSync(`${SITE}/assets/data/${file}`, 'utf8'))

interface Credit {
  artist?: string, work?: string, year?: string, source: string, scan?: string, page: string, ground?: string,
  last?: string, died?: number, rights?: string, noticeYear?: number, edited?: string[], scene?: string,
  also?: string[], licence?: unknown, nameOfAnother?: string,
}
/** The credits of the build's plates, by card id: a card has a plate exactly when it has a credit. */
const CREDITS_OF: Record<string, Credit> = data('plates.json').plates
interface Card { id: number, 'Common name': string, 'Scientific name': string }
/** The birds whose page goes on with the part about the bird, as the build lists them: scientific name to file. */
const PARTS: Record<string, string> = data('bird-side/index.json').birds
const hasThePart = (card: Card) => !!PARTS[card['Scientific name']]
/** The birds that have a map of their recorded sightings, as the build lists them: scientific name to file. */
const SEEN: Record<string, string> = data('bird-sightings/index.json').birds
/** A page goes on after its plate with the part about the bird, or, for a bird without the part, with the map of its recorded sightings. */
const goesOn = (card: Card) => hasThePart(card) || !!SEEN[card['Scientific name']]
/** The bird cards and the hummingbird cards, each kind in the order of the card data. */
const CARDS: Card[] = [...data('master.json'), ...data('hummingbirds.json')]
/** The birds whose page goes on with the part about the bird and has a plate, as the build lists both. */
const WITH_THE_PART: Card[] = data('master.json').filter((card: Card) => hasThePart(card) && CREDITS_OF[card.id])
/**
 * A card whose page ends with its plate below 860px: it has a plate, and its page does not go on with
 * the part about the bird or with the map of the bird's recorded sightings, which the same element draws
 * at the end of a page. More birds get that part with every batch, and most birds have such a map, so the
 * card is looked up and not named: the first such card of the card data, a bird while there is one. Any
 * such card serves; the first one is the same on every run, asks nothing to be known of the birds, and
 * moves on by itself when its bird gets the part or a map.
 */
const ENDS_WITH_ITS_PLATE: Card | undefined = CARDS.find(card => CREDITS_OF[card.id] && !goesOn(card))
/**
 * Where every card with a plate goes on, the first card that has a plate and not the part about the bird: its page
 * goes on with the map of the bird's recorded sightings alone, and ends with its plate for a visitor to a site whose
 * list of sightings names no bird. A test that takes this card answers its page with such a list.
 */
const WITH_ITS_MAP_ALONE: Card | undefined = CARDS.find(card => CREDITS_OF[card.id] && !hasThePart(card))
/**
 * Where every card with a plate has the part about the bird, the first card that has a plate. A test that takes this
 * card shows its page as the page of a card without the part is shown (`withoutItsPart` of made-up-sightings.ts takes
 * the card's entry out of the list in the site's script) and answers it a list of sightings that names no bird: such
 * a page ends with its plate too.
 */
const SHOWN_WITHOUT_ITS_PART: Card | undefined = CARDS.find(card => CREDITS_OF[card.id])
/** The languages of the site beside English, as the repository lists them. */
const LANGUAGES: string[] = JSON.parse(readFileSync(join(__dirname, '..', 'i18n', 'languages.json'), 'utf8'))
  .map((language: { code: string }) => language.code).filter((code: string) => code !== 'en')

// American Robin: a plate, and one of Robbie's drawings, so a visitor who chose those has another card.
const ROBIN = { id: 11, name: 'American Robin', scientific: 'Turdus migratorius' }
// Greater Roadrunner: the longest credit of a bird's page, of a plate that was edited after the cut.
const ROADRUNNER = { id: 140, name: 'Greater Roadrunner', scientific: 'Geococcyx californianus' }
// Ruff: the longest credit of the plates whose painted scene was left out.
const RUFF = { id: 214, name: 'Ruff', scientific: 'Calidris pugnax' }
// Abbott's Booby has no plate, and neither has the first hummingbird card the pack lacks, while the card data
// has a hummingbird without a plate. Once every hummingbird has one there is no such card: the test of a card
// without a plate then goes over Abbott's Booby alone and says that it left the hummingbird out.
const BOOBY = { id: 263, name: 'Abbott\'s Booby' }
const BARE_HUMMINGBIRD: { id: number, 'Common name': string } | undefined =
  data('hummingbirds.json').find((card: { id: number }) => !CREDITS_OF[card.id])
const NO_BARE_HUMMINGBIRD = 'no hummingbird card is without a plate'
// The pages the tests of a late credit open, which are the ones plates.spec.ts opens for a visitor who chose
// the plates: a short text beside the card, a long credit, the Acorn Woodpecker (a plate from a book, edited,
// on a page that goes on with the part about the bird), a library named by a citation, a hummingbird, and
// the Coppersmith Barbet, on whose page the plate's column is the tallest by the most.
const LATE = [83, 497, 2, 692, 2000, 376]

// The words of a credit, in English: rows of the translators' sheet.
const CREDITS_NAME = 'Plate credits'
const BEAK_NOTE = 'The plate may face the other way than the printed card. The beak icon shows the printed direction.'
const SCAN_VIA = '{institution}, via {source}'
const GROUNDS: Record<string, string> = {
  artist: 'Public domain: the artist died more than 100 years ago',
  'us-before-1929': 'Public domain: published in the United States before 1929',
}
const RIGHTS_NOTICE = 'The source notes a copyright of {year} in its record of the book and says nothing else about rights.'
const EDITED_LINE = 'Edited for Wingsearch: {what}'
const SCENE_REMOVED = 'Edited for Wingsearch: painted scene removed.'

const CREDITS = /\/assets\/data\/plates\.json$/
const BOXES = /\/assets\/data\/plate-boxes\.json$/
const OF_THE_PACK = /\/assets\/(data\/plates\.json|data\/plate-boxes\.json|cards\/birds-plates\/)/
const PICTURE = /\/assets\/cards\/birds-plates\/(?:large\/)?(\d+)\.webp$/
// The scans are on Wikimedia Commons and at the Internet Archive, and the site asks neither for anything.
const SOURCES = /(^|\.)(wikimedia\.org|wikipedia\.org|wikidata\.org|archive\.org)$/

type Say = (text: string) => string
const english: Say = text => text
/** A language's words for the site's own texts, as the app reads them: a row without a translation is said in English. */
function wordsOf(language: string): { say: Say, has: (text: string) => boolean } {
  const other: Record<string, { Translated?: string }> = language === 'en' ? {} : data(`i18n/${language}.json`).other
  return { say: text => other[text]?.Translated || text, has: text => language === 'en' || !!other[text]?.Translated }
}

/**
 * The lines of a credit under a page's plate, in their order, as the page says them in a language.
 * Only for the kinds of credit the tests here open: a credit with a line this has no words for stops the test.
 */
function linesOf(id: number, say: Say): string[] {
  const credit = CREDITS_OF[id]
  if (credit.licence || credit.nameOfAnother || credit.rights === 'none' || (credit.ground !== 'artist' && credit.died))
    throw new Error(`the credit of card ${id} has a line these tests have no words for`)
  const via = say(SCAN_VIA).split('{source}').length === 2 && say(SCAN_VIA).split('{institution}').length === 2 ? say(SCAN_VIA) : SCAN_VIA
  return [
    [credit.artist, credit.work, credit.year].filter(Boolean).join(' · '),
    ...(credit.scene ? [say(SCENE_REMOVED)] : []),
    credit.scan
      ? `${say('Scan')}: ${via.replace('{institution}', credit.scan).replace('{source}', credit.source)}`
      : `${say('Source')}: ${credit.source}`,
    ...(credit.edited ? [say(EDITED_LINE).replace('{what}', credit.edited.map(say).join(', '))] : []),
    say(GROUNDS[credit.ground]) + (credit.ground === 'artist' && credit.last ? ` (${credit.last}, ${credit.died})` : ''),
    ...(credit.rights === 'notice' ? [say(RIGHTS_NOTICE).replace('{year}', String(credit.noticeYear))] : []),
    ...(credit.also ? [`${say('Also on the plate')}: ${credit.also.join(', ')}`] : []),
    ...(id < 2000 ? [say(BEAK_NOTE)] : []),
  ]
}

const pagePlate = (page: Page) => page.locator('.card-page app-page-plate')
const frameOf = (page: Page) => pagePlate(page).locator('.frame')
const credit = (page: Page) => pagePlate(page).locator('figcaption')
const sheet = (page: Page) => page.locator('.card-page .sheet')
/**
 * The lines of the credit as the page says them: each line's text, with its spaces made one. The
 * arrow of a link that leaves the site is a drawing and no word, and is left out with the space it holds.
 */
const said = (page: Page) => credit(page).locator('> span').evaluateAll(lines => lines.map(line => {
  const words = line.cloneNode(true) as Element
  words.querySelectorAll('mat-icon').forEach(icon => icon.remove())
  return words.textContent.replace(/\s+/g, ' ').trim()
}))
/** The picture the card on the page is painted with, as the address in its style. */
const cardArt = (page: Page) => sheet(page).locator('.card-content .content-wrapper').first()
/** How many columns the page's container "Bird" has: one without a plate, and from 860px two with one. */
const columns = (page: Page) => sheet(page).locator('.bird-box')
  .evaluate(el => getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length)
/** The part about the bird itself, which some birds' pages end with. */
const theBird = (page: Page) => page.locator('.card-page app-bird-side')
const twoFrames = (page: Page) => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
/** The list of every plate's credit. */
const creditsList = (page: Page) => page.getByRole('dialog').filter({ has: page.locator('.plate-credits') })

/** A visitor who has answered the cookie question, with what they chose and the language they read the site in. */
async function returning(context: BrowserContext, baseURL: string, kept: Record<string, string> = {}) {
  const { hostname } = new URL(baseURL)
  await context.addCookies(Object.entries({ consent: 'denied', ...kept })
    .map(([name, value]) => ({ name, value, domain: hostname, path: '/wingsearch' })))
}

/** The page of a card is open, whole and standing still; with `plate`, its plate's credit has arrived. */
async function shown(page: Page, id: number, plate = true) {
  await expectPath(page, `card/${id}`)
  await expect(cardArt(page)).toHaveAttribute('style', new RegExp(`/${id}\\.webp`))
  await expect(sheet(page).locator('.rail.links-pending')).toHaveCount(0)
  await expect(page.locator('.card-page.arriving')).toHaveCount(0)
  await expect(page.locator('.mat-mdc-dialog-surface', { has: page.locator('.card-page') })).toHaveCSS('transform', 'none')
  if (plate) await expect(credit(page).locator('.credit')).not.toBeEmpty()
  await page.evaluate(() => document.fonts.ready)
}

/** Brings the plate's place into view and waits for its picture, which the page puts in only then. */
async function drawn(page: Page) {
  await frameOf(page).evaluate(frame => frame.scrollIntoView({ block: 'center', behavior: 'instant' }))
  const picture = pagePlate(page).locator('img')
  await expect.poll(() => picture.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0 ? img.currentSrc : '')
    .catch(() => '')).toMatch(PICTURE)
  return picture.evaluate((img: HTMLImageElement) => img.currentSrc)
}

// ---- whatever is chosen ----

// Who is shown what. Every visitor gets the plate on the bird's page, with its credit, and the card
// beside it painted as the list paints it for them: with the plate for a visitor who has chosen
// nothing, as the visitor chose otherwise. The plate of the page is never in the card's place. The
// pack is asked for the two files of the page's plate and, where the cards are no plates, for one
// picture, the bird's.
const VISITORS = [
  { who: 'comes for the first time', kept: null as Record<string, string> | null, art: 'birds-plates' },
  { who: 'chose nothing', kept: {}, art: 'birds-plates' },
  { who: 'chose the silhouettes', kept: { assetPack: 'silhouette' }, art: 'birds' },
  { who: 'chose Robbie\'s birds', kept: { assetPack: 'robbie' }, art: 'birds-robbie' },
  { who: 'has a pack stored that the site no longer has', kept: { assetPack: 'diffusion' }, art: 'birds-plates' },
]
/** The card of a picture of the pack, by its address under `assets/`. */
const cardOf = (file: string) => PICTURE.exec(`/assets/${file}`)?.[1]
for (const visitor of VISITORS) {
  test(`a visitor who ${visitor.who} gets the plate of a bird's page, with its credit, beside a card that is painted with their display`,
    async ({ page, context, baseURL, guard, isMobile }) => {
      if (visitor.kept) await returning(context, baseURL, visitor.kept)
      const ofThePack = () => guard.requests.filter(url => OF_THE_PACK.test(url)).map(url => url.replace(/^.*\/assets\//, ''))
      const plates = visitor.art === 'birds-plates'

      await page.goto(`card/${ROBIN.id}`)
      await shown(page, ROBIN.id)
      await expect(page.getByRole('dialog')).toHaveCount(1)
      // The plate with its credit: who made it, where the scan is from, why it may be shown, the note about the beak.
      await expect(pagePlate(page)).toHaveCount(1)
      expect(await said(page)).toEqual(linesOf(ROBIN.id, english))
      const link = credit(page).locator('.source a')
      await expect(link).toHaveAttribute('href', CREDITS_OF[ROBIN.id].page)
      await expect(link).toHaveAttribute('target', '_blank')
      await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
      await expect(credit(page).getByRole('button')).toHaveText(CREDITS_NAME)
      expect(await drawn(page)).toMatch(new RegExp(`/assets/cards/birds-plates/(large/)?${ROBIN.id}\\.webp$`))

      // The card is the card of this visitor's display, with the one beak mark the card of a page
      // has whatever it is painted with, and the page's plate has a place of its own, in the container
      // "Bird" under what the card says: from 860px in a column beside the fan art, and on a phone
      // after the fan art.
      await expect(cardArt(page)).toHaveAttribute('style', new RegExp(`assets/cards/${visitor.art}/${ROBIN.id}\\.webp`))
      await expect(sheet(page).locator('.card-content .beak')).toHaveCount(1)
      await expect(sheet(page).locator('.card-content app-page-plate')).toHaveCount(0)
      const [card, plate] = [await sheet(page).locator('.card-content').boundingBox(), await pagePlate(page).boundingBox()]
      expect(plate.y, 'the plate begins under the card').toBeGreaterThan(card.y + card.height)
      const art = await sheet(page).locator('app-fan-art').boundingBox()
      if (isMobile) expect(plate.y, 'the plate begins under the fan art').toBeGreaterThanOrEqual(art.y + art.height)
      else {
        expect(await columns(page)).toBe(2)
        expect(plate.x, 'the plate stands to the right of the fan art').toBeGreaterThanOrEqual(art.x + art.width)
      }

      // The two files of the page's plate, once each. Of the pictures of the pack: this bird's and
      // no other where the cards are no plates; where they are, this bird's among the plates of the
      // cards of the list behind the page, each of a bird that has one.
      await page.waitForLoadState('networkidle')
      const asked = ofThePack()
      const pictures = asked.filter(file => /^cards\//.test(file))
      expect(asked.filter(file => !/^cards\//.test(file)).sort()).toEqual(['data/plate-boxes.json', 'data/plates.json'])
      expect(pictures).toContainEqual(expect.stringMatching(new RegExp(`^cards/birds-plates/(large/)?${ROBIN.id}\\.webp$`)))
      if (!plates) expect(pictures.length, 'pictures of the pack asked for').toBe(1)
      expect(pictures.filter(file => !CREDITS_OF[cardOf(file)]), 'plates asked for of cards that have none').toEqual([])
      expect(pictures.filter(file => /\/large\//.test(file) && cardOf(file) !== String(ROBIN.id)), 'larger pictures of other birds').toEqual([])

      // The list behind the page is painted with this visitor's display too, and with the silhouettes
      // or Robbie's birds it asks the pack for nothing more.
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await expect(tiles(page)).toHaveCount(firstPage(page))
      const platesInList = page.locator('.card-grid .content-wrapper[style*="birds-plates/"]')
      if (plates) await expect(platesInList.first()).toBeVisible()
      else await expect(platesInList).toHaveCount(0)
      const robbies = await page.locator('.card-grid .content-wrapper[style*="birds-robbie/"]').count()
      expect(robbies > 0, 'cards of the list painted with Robbie\'s drawings').toBe(visitor.art === 'birds-robbie')
      await page.waitForLoadState('networkidle')
      if (!plates) expect(ofThePack()).toEqual(asked)
      expect(guard.requests.filter(url => SOURCES.test(new URL(url).hostname)), 'requests to the sources of the scans').toEqual([])
      // Nothing is kept on a first visit, the page's plate changed nobody's choice,
      // and a stored pack the site does not have is taken away.
      const cookies = Object.fromEntries((await context.cookies()).map(cookie => [cookie.name, cookie.value]))
      if (!visitor.kept) expect(cookies).toEqual({})
      else expect(cookies.assetPack).toBe(visitor.kept.assetPack === 'diffusion' ? undefined : visitor.kept.assetPack)
    })
}

// The two visitors a page is tried for where the card matters: one whose cards are painted with
// the plates, which is who has chosen nothing, and one whose cards are not.
const CARDS_OF = [
  { who: 'chose nothing', kept: {} as Record<string, string>, art: 'birds-plates' },
  { who: 'chose the silhouettes', kept: { assetPack: 'silhouette' }, art: 'birds' },
]
/** What the page of a card asked the pack for: the two files of a page's plate, and pictures of this card. */
const askedForThePage = (requests: string[], id: number) => requests.filter(url => CREDITS.test(url) || BOXES.test(url)
  || PICTURE.exec(url)?.[1] === String(id))

for (const visitor of CARDS_OF) {
  test(`a card the site has no plate for has no place for one: its page asks the pack for nothing and keeps no column, for a visitor who ${visitor.who}`,
    async ({ page, context, baseURL, guard, isMobile }) => {
      await returning(context, baseURL, visitor.kept)
      expect(CREDITS_OF[BOOBY.id], 'Abbott\'s Booby has no plate').toBeUndefined()
      // The cards without a plate that the card data has: Abbott's Booby, and the first such hummingbird where there is one.
      if (!BARE_HUMMINGBIRD) {
        test.info().annotations.push({ type: 'left out', description: NO_BARE_HUMMINGBIRD })
        console.log(`[left out] ${NO_BARE_HUMMINGBIRD}: the test goes over ${BOOBY.name} alone (a visitor who ${visitor.who})`)
      }
      for (const card of [BOOBY, ...(BARE_HUMMINGBIRD ? [{ id: BARE_HUMMINGBIRD.id, name: BARE_HUMMINGBIRD['Common name'] }] : [])]) {
        await page.goto(`card/${card.id}`)
        await shown(page, card.id, false)
        await expect(sheet(page).locator('h1')).toHaveText(card.name)
        // Its card keeps the silhouette, whatever the display, with the one beak mark the card of a page has.
        await expect(cardArt(page)).toHaveAttribute('style', new RegExp(`assets/cards/birds/${card.id}\\.webp`))
        await expect(sheet(page).locator('.card-content .beak')).toHaveCount(1)
        await page.locator('.card-page').evaluate(el => el.scrollTo(0, el.scrollHeight))
        await page.waitForLoadState('networkidle')
        await expect(pagePlate(page), card.name).toHaveCount(0)
        await expect(page.locator('.card-page.with-plate'), card.name).toHaveCount(0)
        if (!isMobile) expect(await columns(page), `columns of the container "Bird" of ${card.name}`).toBe(1)
        expect(askedForThePage(guard.requests, card.id), `what the page of ${card.name} asked the pack for`).toEqual([])
      }
      // With the silhouettes nothing at all is asked of the pack. With nothing chosen the cards of the
      // list behind the page are painted with plates, each of a bird that has one.
      const ofThePack = guard.requests.filter(url => OF_THE_PACK.test(url))
      if (visitor.art === 'birds') expect(ofThePack, 'requests about the plates').toEqual([])
      else expect(ofThePack.filter(url => !CREDITS_OF[PICTURE.exec(url)?.[1]] || /\/large\//.test(url)), 'requests about the plates').toEqual([])
    })
}

// The place is held from the first moment and the credit comes with a file. Without the file there
// is no credit, and a plate is never shown without one: the place is given up, and the page is the
// page of a bird without a plate. The next page asks for the file again.
for (const visitor of CARDS_OF) test(`when the credits cannot be fetched the plate's place is given up, for a visitor who ${visitor.who}, and the next page asks again`,
  async ({ page, context, baseURL, guard, isMobile }) => {
    await returning(context, baseURL, visitor.kept)
    guard.mayFail.push(CREDITS)
    await page.route(CREDITS, route => route.fulfill({ status: 404, body: 'Not found' }))
    await page.goto(`card/${ROADRUNNER.id}`)
    await shown(page, ROADRUNNER.id, false)
    await expect(sheet(page).locator('h1')).toHaveText(ROADRUNNER.name)
    await expect(pagePlate(page)).toHaveCount(0)
    await expect(page.locator('.card-page.with-plate')).toHaveCount(0)
    if (!isMobile) expect(await columns(page)).toBe(1)
    // The card is painted as the visitor's display paints it: a card's picture needs no file of credits.
    await expect(cardArt(page)).toHaveAttribute('style', new RegExp(`assets/cards/${visitor.art}/${ROADRUNNER.id}\\.webp`))
    await page.locator('.card-page').evaluate(el => el.scrollTo(0, el.scrollHeight))
    await page.waitForLoadState('networkidle')
    // No picture is put into a plate's place without a credit: none at all where the cards are no
    // plates, and no larger picture, which only a page's plate draws, where they are.
    const pictures = guard.requests.filter(url => PICTURE.test(url))
    expect(visitor.art === 'birds' ? pictures : pictures.filter(url => /\/large\//.test(url)),
      'pictures of the pack asked for a plate\'s place without a credit').toEqual([])
    expect(guard.requests.filter(url => CREDITS.test(url)).length).toBe(1)

    // The file is there again: the page that is opened next has its plate.
    await page.unroute(CREDITS)
    await page.goto(`card/${ROBIN.id}`)
    await shown(page, ROBIN.id)
    expect(await said(page)).toEqual(linesOf(ROBIN.id, english))
    expect(guard.requests.filter(url => CREDITS.test(url)).length).toBe(2)
  })

// Offline, or with a server that refuses, the file fails at once and the
// place is gone before the page is shown: that is the test above. A file that fails once the page
// is shown takes the place away in sight. From 860px, where the plate has a column of its own in
// the container "Bird", that container then goes from two columns to one, and the fan art beside
// the plate has the container's whole width. Nothing above the plate moves, at any width: the card
// and what it says stand in a container of their own. The place
// cannot be kept for a credit that never comes, and the page does not wait for the file.
// The page is one that ends with its plate (`ENDS_WITH_ITS_PLATE`): on a page that goes on with the
// part about the bird, that part would move up when the plate's place goes. Where every card with a plate
// goes on, it is the page of a card without the part (`WITH_ITS_MAP_ALONE`), answered a list of sightings
// that names no bird: such a page ends with its plate too. Where every card with a plate has the part, it is
// the page of the first card with a plate (`SHOWN_WITHOUT_ITS_PART`), shown as the page of a card without the
// part is shown and answered such a list.
for (const visitor of CARDS_OF) test(`when the credits fail once the page is shown, the plate's place is given up in sight, for a visitor who ${visitor.who}`,
  async ({ page, context, baseURL, guard, isMobile }) => {
    const card = ENDS_WITH_ITS_PLATE ?? WITH_ITS_MAP_ALONE ?? SHOWN_WITHOUT_ITS_PART
    expect(card, 'No card is left that has a plate, so no page can be made to end with its plate. '
      + 'This test needs such a page: it has to be given another page, or to go.').toBeDefined()
    // A card that has the part is shown as a card without it is: its entry is taken out of the list in the site's script.
    const partless = await withoutItsPart(context, { scientific: card['Scientific name'], slug: PARTS[card['Scientific name']] ?? null })
    if (goesOn(card)) await page.route('**/assets/data/bird-sightings/index.json', route => route.fulfill({ json: { about: '', birds: {} } }))
    await returning(context, baseURL, visitor.kept)
    guard.mayFail.push(CREDITS)
    let fail: (() => void) | undefined
    await page.route(CREDITS, async route => {
      await new Promise<void>(done => fail = done)
      await route.abort('failed')
    })
    /**
     * How many columns the container "Bird" has, how wide the card and the text beside it are, and where every
     * part but the plate begins. (A part that draws no box of its own stands where the one thing it holds does.)
     */
    const look = () => sheet(page).evaluate((paper, partsOfAPage) => {
      const top = paper.getBoundingClientRect().top
      const wide = (part: string) => Math.round(paper.querySelector(part).getBoundingClientRect().width)
      const drawn = (part: Element) => getComputedStyle(part).display === 'contents' ? part.firstElementChild : part
      return {
        columns: getComputedStyle(paper.querySelector('.bird-box')).gridTemplateColumns.trim().split(/\s+/).length,
        card: wide('.card-content'),
        text: wide('.rest'),
        parts: [...paper.querySelectorAll(partsOfAPage)].filter(part => !part.matches('app-page-plate'))
          .map(part => [part.tagName.toLowerCase() + '.' + part.className.replace(/\s*with-plate\b/, ''),
            Math.round(drawn(part).getBoundingClientRect().top - top)]),
      }
    }, PARTS_OF_A_PAGE)
    await page.goto(`card/${card.id}`)
    // The page is shown, with the plate's place in it and no credit yet.
    await shown(page, card.id, false)
    expect(partless.times(), 'the card’s entry is taken out of the site’s list of the cards that have the part').toBe(partless.needed)
    await expect(sheet(page).locator('h1')).toHaveText(card['Common name'])
    await expect(theBird(page), 'the page does not go on with the part about the bird or with a map of the bird’s sightings').toHaveCount(0)
    await expect(frameOf(page)).toHaveCount(1)
    await expect(credit(page)).toBeEmpty()
    await expect.poll(() => !!fail, 'the page has asked for the credits').toBe(true)
    await twoFrames(page)
    const before = await look()

    fail()
    await expect(pagePlate(page)).toHaveCount(0)
    await expect(page.locator('.card-page.with-plate')).toHaveCount(0)
    await twoFrames(page)
    const after = await look()
    // What stood above the plate, and beside it, stands where it stood, and the card and the text beside it are as
    // wide as they were. On a phone the plate was the last part of one column; on a desk it had a column, which is gone.
    expect({ ...after, columns: 0 }, 'the page without the place of its plate').toEqual({ ...before, columns: 0 })
    expect([before.columns, after.columns], 'the columns of the container "Bird", before the failure and after it')
      .toEqual(isMobile ? [1, 1] : [2, 1])
    await page.locator('.card-page').evaluate(el => el.scrollTo(0, el.scrollHeight))
    await page.waitForLoadState('networkidle')
    const pictures = guard.requests.filter(url => PICTURE.test(url))
    expect(visitor.art === 'birds' ? pictures : pictures.filter(url => /\/large\//.test(url)),
      'pictures of the pack asked for a plate\'s place without a credit').toEqual([])
  })

// ---- nothing moves ----

// The file of credits and the file of boxes are fetched when the first plate is shown, so on a
// card's own address they arrive after the page is drawn. The plate's place is there from the
// start, with its height, and where something stands under the plate the room of its credit is
// held too. plates.spec.ts and plate-frame.spec.ts hold that for a visitor whose stored choice is
// the plates; here it is the visitor who chose the silhouettes, whose card is no plate, and the
// visitor of a first visit, who has chosen nothing, at the same sizes of the window and on the same pages. The two files are held back and let go one after the other, in
// either order, and no part of the sheet may begin anywhere else after either.
for (const [width, height] of [[390, 844], [900, 800], [1200, 800], [1280, 800], [1424, 900], [1920, 1080]]) {
  for (const chose of [true, false]) {
    test(`nothing in a bird's page moves when the credit of its plate arrives late, ${width}px wide, `
      + (chose ? 'for a visitor who chose the silhouettes' : 'on a first visit'),
    async ({ page, context, baseURL, isMobile }) => {
      test.skip(isMobile !== width <= 760, 'a phone\'s width on the phone, the others on the desktop')
      // Each page here is shown at its limit, three seconds after it is opened: it waits for the
      // credit that the test holds back.
      test.setTimeout(90_000)
      await page.setViewportSize({ width, height })
      if (chose) await returning(context, baseURL, { assetPack: 'silhouette' })
      await page.addInitScript(watchThePage)
      // Each of the two requests waits here until it is let go.
      const late: { credits?: () => void, boxes?: () => void } = {}
      await page.route(CREDITS, async route => {
        await new Promise<void>(done => late.credits = done)
        await route.continue()
      })
      await page.route(BOXES, async route => {
        await new Promise<void>(done => late.boxes = done)
        await route.continue()
      })
      /** Where every part of the sheet begins and how tall the plate's frame is, from the sheet's own top. */
      const parts = () => sheet(page).evaluate((paper, partsOfAPage) => {
        const top = paper.getBoundingClientRect().top
        // A part that draws no box of its own stands where the one thing it holds does.
        const drawn = (part: Element) => getComputedStyle(part).display === 'contents' ? part.firstElementChild : part
        const at = (el: Element) => Math.round((drawn(el).getBoundingClientRect().top - top) * 10) / 10
        return {
          parts: [...paper.querySelectorAll(partsOfAPage)].map(part => [part.tagName.toLowerCase() + '.' + part.className, at(part)]),
          frame: paper.querySelector('app-page-plate .frame').getBoundingClientRect().height,
        }
      }, PARTS_OF_A_PAGE)
      for (const [nth, id] of LATE.entries()) {
        await page.goto(`card/${id}`)
        // The page is complete but for the credit: the plate's place is held, with no picture in it.
        await shown(page, id, false)
        await expect(cardArt(page)).toHaveAttribute('style', new RegExp(`assets/cards/${chose ? 'birds' : 'birds-plates'}/${id}\\.webp`))
        await expect(sheet(page).locator('app-bonus-strip li').first()).toBeVisible()
        // A page that goes on with the part about the bird is whole when that part is there.
        if (WITH_THE_PART.some(card => card.id === id)) await expect(theBird(page).locator('#sources')).toBeAttached()
        await expect(frameOf(page)).toHaveCount(1)
        await expect(credit(page)).toBeEmpty()
        await expect(pagePlate(page).locator('img')).toHaveCount(0)
        await expect.poll(() => !!late.credits && !!late.boxes, 'the page has asked for both files').toBe(true)
        await twoFrames(page)
        const before = await parts()

        // One file, then the other: the credit is drawn when both are here.
        const [first, second] = nth % 2 ? [BOXES, CREDITS] : [CREDITS, BOXES]
        const letGo = (file: RegExp) => {
          const [which] = file === CREDITS ? ['credits' as const] : ['boxes' as const]
          late[which]()
          late[which] = undefined
        }
        const here = page.waitForResponse(first)
        letGo(first)
        await here
        await twoFrames(page)
        expect(await parts(), `card ${id}: the page with one of the two files here`).toEqual(before)
        letGo(second)
        await expect(credit(page).locator('.credit')).not.toBeEmpty()
        await twoFrames(page)
        expect(await parts(), `card ${id}: where the parts of the page are once the credit is there`).toEqual(before)
        const shifts = await page.evaluate(() => (window as unknown as { shifts: { inPage: boolean }[] }).shifts)
        expect(shifts.filter(shift => shift.inPage), `layout shifts inside the page of card ${id}`).toEqual([])
      }
      if (!chose) expect(await context.cookies()).toEqual([])
    })
  }
}

// Below 860px the plate stands after the fan art, and on a page that goes on with
// the part about the bird that part stands under it: there the room of the credit is held at every
// width (bird-side.spec.ts holds it on every such bird for a visitor whose cards are painted with
// the plates). For the visitor who chose the silhouettes, a test for every sixth of those birds, read from the build: a bird's
// page is loaded once with the file of credits held back, at a width that is another from bird to
// bird, so every width where the layout changes has birds whose credit arrives there.
const UNDER_WIDTHS = {
  desktop: [[761, 800], [859, 800], [860, 800], [1000, 800], [1280, 800], [1440, 800]],
  phone: [[320, 640], [390, 844], [760, 900]],
}
test('some birds have a plate and the part about the bird', () => {
  expect(WITH_THE_PART.length).toBeGreaterThanOrEqual(6)
})
for (const [nth, card] of WITH_THE_PART.filter((_, n) => n % 6 === 0).entries()) {
  test('nothing under the plate moves when its credit arrives late on a page that goes on with the part about the bird, '
    + `for a visitor who chose the silhouettes (${card['Common name']})`, async ({ page, context, baseURL, isMobile }) => {
    const widths = isMobile ? UNDER_WIDTHS.phone : UNDER_WIDTHS.desktop
    const [width, height] = widths[nth % widths.length]
    await page.setViewportSize({ width, height })
    await returning(context, baseURL, { assetPack: 'silhouette' })
    const file: { arrive?: () => void } = {}
    await page.route(CREDITS, async route => {
      await new Promise<void>(done => file.arrive = done)
      await route.continue()
    })
    /** Where every part of the sheet begins, from the sheet's own top, and the plate's credit: its room and its lines. */
    const look = () => sheet(page).evaluate((paper, partsOfAPage) => {
      const top = paper.getBoundingClientRect().top
      const tenth = (n: number) => Math.round(n * 10) / 10
      const caption = paper.querySelector('app-page-plate figcaption')
      const box = caption.getBoundingClientRect()
      const frame = paper.querySelector('app-page-plate .frame').getBoundingClientRect()
      const part = paper.querySelector('app-bird-side').getBoundingClientRect()
      return {
        parts: [...paper.querySelectorAll(partsOfAPage)]
          .map(el => `${el.tagName.toLowerCase()} at ${tenth(el.getBoundingClientRect().top - top)}`),
        room: parseFloat(getComputedStyle(caption).minHeight) || 0,
        lines: tenth(Math.max(box.top, ...[...caption.children].map(line => line.getBoundingClientRect().bottom)) - box.top),
        // The plate's place, the credit's place and the part, one under the other or side by side.
        apart: frame.bottom <= box.top + 0.5 && (box.bottom <= part.top + 0.5 || part.left >= box.right || part.bottom <= frame.top),
      }
    }, PARTS_OF_A_PAGE)

    await page.goto(`card/${card.id}`)
    // The page is complete but for the credit: the plate's place is there with no picture in it.
    await shown(page, card.id, false)
    await expect(theBird(page).locator('#sources')).toBeAttached()
    await expect(cardArt(page)).toHaveAttribute('style', new RegExp(`assets/cards/birds/${card.id}\\.webp`))
    await expect(frameOf(page)).toHaveCount(1)
    await expect(credit(page)).toBeEmpty()
    await expect(pagePlate(page).locator('img')).toHaveCount(0)
    await expect.poll(() => !!file.arrive, 'the page has asked for the file of credits').toBe(true)
    await twoFrames(page)
    const before = await look()

    file.arrive()
    await expect(credit(page).locator('.credit')).not.toBeEmpty()
    await page.evaluate(() => document.fonts.ready)
    await twoFrames(page)
    const after = await look()
    const at = `${card['Common name']} at ${width}px`
    expect(after.parts, `${at}: where the parts of the page begin once the credit is there`).toEqual(before.parts)
    expect(before.room, `${at}: the room held for the credit`).toBeGreaterThan(100)
    expect(after.lines, `${at}: the credit is no taller than the room held for it`).toBeLessThanOrEqual(after.room + 0.5)
    expect(before.apart && after.apart, `${at}: the plate, its credit and the part stand clear of each other`).toBe(true)
  })
}

// ---- the beak icon the credit speaks of ----

// The credit of a bird's plate ends with "The plate may face the other way than the printed card.
// The beak icon shows the printed direction." The card of a page draws that icon for every bird
// and for every visitor, whatever the card is painted with: under the eggs, one icon for a beak
// that faces one way and both icons under a stroke for a bird that faces neither way. (While the
// card of a visitor who chose the silhouettes or Robbie's birds drew no icon for a bird that faces
// neither way, the credit spoke there of an icon the page did not draw.) The direction is also
// among the tiles of "The card in words". This holds the page on the build's first bird of each
// kind that has a plate.
const BEAKS: { id: number, 'Beak direction': string }[] = data('master.json').filter((card: { id: number }) => CREDITS_OF[card.id])
const FACES_NEITHER_WAY = BEAKS.find(card => card['Beak direction'] === 'N')
const FACES_ONE_WAY = BEAKS.find(card => ['L', 'R'].includes(card['Beak direction']))

test('a bird that faces neither way has both beak icons, struck through, on the card of its page for a visitor who chose '
  + 'the silhouettes and for one who chose nothing; its credit speaks of the icon for both',
async ({ page, context, baseURL }) => {
  const beak = sheet(page).locator('.card-content .beak')
  await returning(context, baseURL, { assetPack: 'silhouette' })
  // A bird that faces one way: the card has its beak icon under the eggs, and the credit's sentence is about it.
  await page.goto(`card/${FACES_ONE_WAY.id}`)
  await shown(page, FACES_ONE_WAY.id)
  await expect(credit(page).locator('.note')).toHaveText(BEAK_NOTE)
  await expect(beak.locator('img')).toHaveCount(1)
  await expect(beak).not.toHaveClass(/printed/)

  // A bird that faces neither way: the same sentence, and both icons on the card, under a stroke.
  await page.goto(`card/${FACES_NEITHER_WAY.id}`)
  await shown(page, FACES_NEITHER_WAY.id)
  await expect(credit(page).locator('.note')).toHaveText(BEAK_NOTE)
  await expect(beak.locator('img')).toHaveCount(2)
  await expect(beak).toHaveClass(/neither/)
  // The page says the direction in the card in words as well, under the label "Beak direction", as
  // two faint symbols and in a word for a screen reader.
  const tile = sheet(page).locator('app-card-tiles .tile', { has: page.locator('dt', { hasText: 'Beak direction' }) })
  await expect(tile.locator('dt')).toHaveText('Beak direction')
  await expect(tile.locator('dd .visually-hidden')).toHaveText('Neither')
  await expect(tile.locator('dd .neither img')).toHaveCount(2)

  // With nothing chosen the card is painted with the plate and has the same mark: both icons, struck through.
  await context.clearCookies()
  await returning(context, baseURL)
  await page.goto(`card/${FACES_NEITHER_WAY.id}`)
  await shown(page, FACES_NEITHER_WAY.id)
  await expect(credit(page).locator('.note')).toHaveText(BEAK_NOTE)
  await expect(sheet(page).locator('.card-content .beak.neither img')).toHaveCount(2)
})

// ---- a first visit ----

/**
 * What a press at the middle of each line of each part would hit instead of the part: every part
 * among `selector` under `root`, brought into view, line by line.
 */
const missed = (root: Locator, selector: string) => root.evaluate((el, parts) => {
  const found: { part: string, lines: number, missed: string[] }[] = []
  for (const part of el.querySelectorAll(parts)) {
    part.scrollIntoView({ block: 'center', behavior: 'instant' })
    const lines = [...part.getClientRects()].filter(line => line.width > 0 && line.height > 0)
    const missed = lines.map(line => {
      const x = (line.left + line.right) / 2
      const y = (line.top + line.bottom) / 2
      const hit = document.elementFromPoint(x, y)
      const on = hit && (part === hit || part.contains(hit))
      return on && x >= 0 && y >= 0 && x < innerWidth && y < innerHeight
        ? null : `${Math.round(x)},${Math.round(y)}: ${hit ? `${hit.tagName.toLowerCase()}.${hit.className}` : 'nothing'}`
    }).filter(Boolean)
    found.push({ part: part.textContent.replace(/\s+/g, ' ').trim().slice(0, 40), lines: lines.length, missed })
  }
  return found
}, selector)

// A visitor who comes for the first time has chosen nothing. The page of a bird they open from the list has the bird's plate, whole, and with it
// two controls: the link to the scan's page and "Plate credits". Each is tried at
// 1280x800, at a width between 850 and 1100px,
// and on a phone: a press at its middle has to land on it, and then it is pressed. The link leaves
// the site, so the test opens a browser profile of its own in which every address of another host
// is answered here: the press and the new tab are real, and no request reaches the scan's host.
for (const [width, height] of [[1280, 800], [1000, 800], [390, 844]]) {
  test(`on a first visit the plate, the link to its scan and "Plate credits" take their press, at ${width}x${height}`,
    async ({ browser, baseURL, isMobile }) => {
      test.skip(isMobile !== width < 600, 'a phone\'s screen on the phone, the two wide ones on the desktop')
      const { deviceScaleFactor, hasTouch } = test.info().project.use
      const context = await browser.newContext({
        viewport: { width, height }, deviceScaleFactor, isMobile, hasTouch, serviceWorkers: 'block', baseURL,
      })
      const leaves = (url: string) => /^https?:/.test(url) && !url.startsWith(new URL(baseURL).origin)
      const left: string[] = []
      const problems: string[] = []
      await context.route(url => leaves(url.href), route => COUNTER.test(route.request().url())
        ? route.abort('blockedbyclient')
        : route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>A stand-in for another site</title>' }))
      context.on('request', request => {
        if (leaves(request.url())) left.push(request.url())
      })
      const page = await context.newPage()
      page.on('pageerror', error => problems.push(`uncaught: ${error.message}`))
      page.on('console', message => {
        if (message.type() === 'error' && !/^Failed to load resource/.test(message.text())) problems.push(`console error: ${message.text()}`)
      })
      const press = (part: Locator) => hasTouch ? part.tap() : part.click()

      await page.goto('./')
      await expect(tiles(page)).toHaveCount(firstPage(page))
      await searchBox(page).fill(ROADRUNNER.scientific)
      await expect(tiles(page)).toHaveCount(1)
      // The tile is painted with the bird's plate: nothing was chosen, and nothing has opened by itself.
      await expect(tiles(page).first().locator('.content-wrapper').first())
        .toHaveAttribute('style', new RegExp(`assets/cards/birds-plates/${ROADRUNNER.id}\\.webp`))
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await tiles(page).first().click()
      await shown(page, ROADRUNNER.id)
      expect(await said(page)).toEqual(linesOf(ROADRUNNER.id, english))
      expect(await drawn(page)).toMatch(new RegExp(`/assets/cards/birds-plates/(large/)?${ROADRUNNER.id}\\.webp$`))

      // The plate, every line of its credit, the link and the button: a press at the middle of each lands on it.
      const under = await missed(pagePlate(page), '.frame, .credit, .source, .source a, .edited, .ground, .note, button.all')
      expect(under.length, 'the plate and the parts of the credit under it').toBe(9)
      expect(under.filter(part => !part.lines || part.missed.length), 'parts of the plate a press would miss').toEqual([])

      // The plate itself is no control: a press on it leaves the page as it is.
      await frameOf(page).scrollIntoViewIfNeeded()
      await press(frameOf(page))
      await expect(pagePlate(page)).toHaveCount(1)
      await expectPath(page, `card/${ROADRUNNER.id}`)
      await page.waitForLoadState('networkidle')
      expect(left, 'requests to another host before the link was pressed').toEqual([])

      // The link opens the scan's page in a tab of its own, which cannot reach the page it came from.
      const link = credit(page).locator('.source a')
      expect(await link.count()).toBe(1)
      await link.scrollIntoViewIfNeeded()
      const [tab] = await Promise.all([context.waitForEvent('page'), press(link)])
      await tab.waitForLoadState()
      expect(tab.url()).toBe(CREDITS_OF[ROADRUNNER.id].page)
      expect(await tab.evaluate(() => window.opener)).toBeNull()
      await tab.close()
      await expectPath(page, `card/${ROADRUNNER.id}`)
      expect(left).toEqual([CREDITS_OF[ROADRUNNER.id].page])

      // "Plate credits" opens the list of every credit, which has this bird's row.
      const button = credit(page).getByRole('button', { name: CREDITS_NAME })
      expect(await button.count()).toBe(1)
      await button.scrollIntoViewIfNeeded()
      await press(button)
      await expect(creditsList(page)).toBeVisible()
      await expect(creditsList(page).locator(`li a[href="${CREDITS_OF[ROADRUNNER.id].page}"]`)).toHaveCount(1)
      await creditsList(page).getByRole('button', { name: 'Close' }).click()
      await expect(creditsList(page)).toHaveCount(0)

      // Nothing was kept.
      await page.keyboard.press('Escape')
      await expect(page.locator('.card-page')).toHaveCount(0)
      expect(await context.cookies()).toEqual([])
      expect(problems, 'errors while the page was open').toEqual([])
      await context.close()
    })
}

// ---- every language ----

/** What is wrong with where the credit and the plate stand: nothing wider than the plate's column, nothing cut, nothing on another thing. */
const misplaced = (page: Page) => credit(page).evaluate(caption => {
  const found: string[] = []
  const plate = caption.closest('app-page-plate')
  const paper = caption.closest('.sheet')
  const whole = caption.closest('.card-page')
  const [box, column, frame] = [caption, plate, plate.querySelector('.frame')].map(el => el.getBoundingClientRect())
  const name = (el: Element) => `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.trim() : ''}`
  type Box = { left: number, right: number, top: number, bottom: number }
  const over = (a: Box, b: Box) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5

  // The window and the page do not scroll sideways, and the plate with its credit is inside the sheet and the window.
  if (document.documentElement.scrollWidth > innerWidth) found.push('the window scrolls sideways')
  if (whole.scrollWidth > whole.clientWidth) found.push('the page scrolls sideways')
  const sheetBox = paper.getBoundingClientRect()
  if (column.left < sheetBox.left - 0.5 || column.right > sheetBox.right + 0.5) found.push('the plate reaches out of the sheet')
  if (column.left < 0 || column.right > innerWidth) found.push('the plate reaches out of the window')
  // The frame and the credit are as wide as the plate's column, the credit under the frame.
  for (const [what, at] of [['frame', frame], ['credit', box]] as const)
    if (Math.abs(at.left - column.left) > 1 || Math.abs(at.right - column.right) > 1) found.push(`the ${what} is not as wide as the plate's column`)
  if (box.top < frame.bottom - 0.5) found.push('the credit lies on the plate')
  // No line of the credit is wider than the credit or cut off, and none is empty.
  const range = document.createRange()
  for (const part of caption.querySelectorAll('span, a, button')) {
    range.selectNodeContents(part)
    if ([...range.getClientRects()].some(line => line.left < box.left - 0.5 || line.right > box.right + 0.5)
      || part.scrollWidth > part.clientWidth + 1) found.push(`"${part.textContent.trim().slice(0, 30)}" is wider than the credit`)
    if (!part.textContent.trim()) found.push(`an empty ${name(part)} in the credit`)
  }
  // The lines stand one under the other, inside the credit, and the credit is no taller than the room held for it.
  const lines = [...caption.children].map(line => [line, line.getBoundingClientRect()] as const).filter(([, at]) => at.height > 0)
  lines.forEach(([line, at], nth) => {
    if (nth && at.top < lines[nth - 1][1].bottom - 0.5) found.push(`${name(line)} lies on the line above it`)
    if (at.bottom > box.bottom + 0.5) found.push(`${name(line)} ends under the credit`)
  })
  const held = parseFloat(getComputedStyle(caption).minHeight) || 0
  const taken = Math.max(...lines.map(([, at]) => at.bottom)) - box.top
  if (held && taken > held + 0.5) found.push(`the credit is ${Math.round(taken)}px tall in the ${held}px held for it`)
  // No part of the sheet lies on another: the plate has a place of its own.
  const parts = [...paper.children].map(part => [part, part.getBoundingClientRect()] as const).filter(([, at]) => at.width > 0 && at.height > 0)
  parts.forEach(([a, at], nth) => parts.slice(nth + 1).forEach(([b, other]) => {
    if (over(at, other)) found.push(`${name(a)} lies on ${name(b)}`)
  }))
  return found
})

// The credit is said in the visitor's language, and the longest credits are the ones that could
// break the page: the Greater Roadrunner's, of a plate that was edited after the cut, which is the
// longest of a bird's page, and the Ruff's, the longest of the plates whose painted scene was left
// out. In every language of the site beside English, for a visitor who chose the silhouettes, at both
// sizes: the credit's lines in the language's words (and marked as English where the language has
// none), nothing wider than the plate's column, nothing cut, nothing on another thing, and every
// line of the credit taking a press at its middle. A test a language, with two pages loaded.
test('the site\'s languages beside English are the ones test/languages-today.json names, each with a language file in the build', () => {
  expect([...LANGUAGES].sort()).toEqual(Object.keys(TODAY).sort())
  for (const language of LANGUAGES) expect(Object.keys(data(`i18n/${language}.json`).other).length, language).toBeGreaterThan(0)
  expect(CREDITS_OF[ROADRUNNER.id].edited, 'the Greater Roadrunner\'s plate was edited after the cut').toEqual(['background removed', 'edges softened'])
  expect(CREDITS_OF[RUFF.id].scene, 'the Ruff\'s painted scene was left out').toBe('removed')
})

for (const language of LANGUAGES) {
  test(`the longest credits under the plate of a bird's page, for a visitor who chose the silhouettes (${language})`, async ({ page, context, baseURL }) => {
    const { say, has } = wordsOf(language)
    await returning(context, baseURL, { language, assetPack: 'silhouette' })
    for (const bird of [ROADRUNNER, RUFF]) {
      await page.goto(`card/${bird.id}`)
      await shown(page, bird.id)
      // The language file has arrived once the page says which language it is in.
      await expect(page.locator('html')).toHaveAttribute('lang', language)
      await expect(cardArt(page)).toHaveAttribute('style', new RegExp(`assets/cards/birds/${bird.id}\\.webp`))
      await drawn(page)

      // The credit in the language's words, and the button under it.
      await expect.poll(() => said(page), `${bird.name} in ${language}`).toEqual(linesOf(bird.id, say))
      await expect(credit(page).getByRole('button')).toHaveText(say(CREDITS_NAME))
      // What is English inside another language says so: a line the language has no words for, and no other.
      const marked = (line: string) => credit(page).locator(line).first().getAttribute('lang')
      const ground = GROUNDS[CREDITS_OF[bird.id].ground]
      expect({ note: await marked('.note'), button: await marked('button.all'), ground: await marked('.ground') }, `${bird.name} in ${language}`)
        .toEqual({ note: has(BEAK_NOTE) ? null : 'en', button: has(CREDITS_NAME) ? null : 'en', ground: has(ground) ? null : 'en' })
      // The line about an edit is put together from several rows, and is English where it came out as the English one.
      const edit = (words: Say) => words(EDITED_LINE).replace('{what}', (CREDITS_OF[bird.id].edited ?? []).map(words).join(', '))
      if (CREDITS_OF[bird.id].edited)
        expect(await marked('.edited'), 'the line about the edit').toBe(edit(say) === edit(english) ? 'en' : null)
      if (CREDITS_OF[bird.id].scene)
        expect(await marked('.scene-removed'), 'the line about the painted scene').toBe(say(SCENE_REMOVED) === SCENE_REMOVED ? 'en' : null)

      expect(await misplaced(page), `${bird.name} in ${language}`).toEqual([])
      const pressed = await missed(pagePlate(page), '.frame, figcaption > span, .source a, button.all')
      expect(pressed.length, 'the plate and the parts of its credit').toBe(linesOf(bird.id, say).length + 3)
      expect(pressed.filter(part => !part.lines || part.missed.length), `${bird.name} in ${language}: parts a press would miss`).toEqual([])
    }
  })
}
