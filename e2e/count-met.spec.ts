import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Page } from '@playwright/test'
import { FILTERS_BESIDE } from '../src/app/search/filters-beside'
import { RULES_PAGE } from '../src/app/store/rules-page'
import { ANATOMIST, staysHere } from './controls-walk'
import { FORM_ADDRESS, noTabs, tabs } from './correction-form'
import { FAMILIES_NOT_ON_THE_SITE, MORE_CONTROLS, MORE_FAMILIES, NOT_ON_THE_SITE } from './count-more'
import {
  CONTROL_NAMES, Drawn, FAMILIES, MET_FAMILIES, STATE_NAMES, cardOf, cardsOf, isCard, isLanguage, isMember, isMet, isUse, mapsOf, member, membersOf,
  metBy, metWithout, partFilesOf,
} from './count-names'
import { Counted, LIVE, VIEWS, VISITS, counted, leave } from './count-stand-in'
import { ZONE, answerOf, cardsDoor, guess, openDaily, reveal, rows, wrongGuessThat, wrongGuesses } from './daily'
import { test, expect, languagePanel, languageRow, openFilters, searchBox, tiles, firstPage } from './fixtures'
import { IN_PLACE_OF, MadeUp, madeUp as madeUpTexts, reads } from './made-up-bird-texts'
import { languageFile, manyLanguages, withLanguages } from './made-up-languages'
import { madeUp, serveMadeUp } from './made-up-sightings'
import { fromOwnServer } from './own-server'
import { LIST as GERMAN_SHIPPED, OWL, change } from './translated-cards'

// What the count without cookies is told beyond the controls of the walks and the screens
// (src/app/count.service.ts): the controls that came after those (the footer's links,
// the "Bird display" list, the language picker's field and a pick, the
// two forms of a bird's page, Birdle's cards and its way back, a first visit's line and the
// controls of texts that are not printed), which kind of link or of source a press was on, and
// what a page meets without a press: a plate on a bird's page or none, a picture of fan art, its
// maps, an empty list, an address the site has no page for, a file that does not arrive, an error
// that nothing caught, and the installed app.
//
// Every test shows the build under the site's published name, where alone anything is counted,
// with the counter answered by a stand-in (count-stand-in.ts). Nothing leaves the machine. Every
// test ends with `leave()`, which also fails on a name of use that was sent twice after one page
// load, with a field beside it, or to another address than the visits address.
//
// The walks of count-controls.spec.ts and the families of count-usage.spec.ts each end with a
// test that every name of the service's lists is sent by some test; the names this file sends
// are in count-more.ts, and its last test holds the file to them.

const WORD = 'zzyzxq'
const SITE = process.env.E2E_SITE || 'dist/wingsearch'
const json = (file: string) => JSON.parse(readFileSync(file, 'utf8'))

/** Names leave four a second, so the last of a batch can follow some seconds later. */
const soon = { timeout: 20_000, intervals: [200] }
/** Every name that arrived at the counter since the last page load, in the order the browser sent it. */
const sinceLoad = (told: Counted) => {
  const all = told.arrived.map(address => new URL(address).searchParams.get('p'))
  return all.slice(all.lastIndexOf('/') + 1)
}
/** The controls that were used since the last page load, each by its fixed name. */
const pressed = (told: Counted) => sinceLoad(told).filter(name => CONTROL_NAMES.includes(name))
/** Which one each of them was, where a control says so: no card's own name, no language and nothing a page met by itself. */
const which = (told: Counted) => sinceLoad(told).filter(name => isMember(name) && !isCard(name) && !isLanguage(name) && !isMet(name))
/** What the page met without a press since it was loaded. */
const met = (told: Counted) => sinceLoad(told).filter(isMet)
const sorted = (names: string[]) => [...names].sort()
/**
 * What a press that shows the filters says: its name in a window where they are closed when the
 * page opens, and nothing where they stand open beside the list from the start, with no press.
 */
const opened = (page: Page) => (page.viewportSize()?.width ?? 0) < FILTERS_BESIDE ? ['filters-opened'] : []

/**
 * Every request to the counter is a POST without a body, a cookie or a referrer, with the fields
 * `p`, `r`, `e` and the mark of a test's browser and no other; only a view by kind is at the
 * views address; and a name of use stands alone, in small letters and hyphens, with a digit only
 * in the number of a card or of a guess.
 */
async function expectOnlyNames(told: Counted) {
  // Both lists are read at every look: a request can still arrive while this waits.
  await expect.poll(() => told.arrived.length - told.counts.length, { message: 'every request that arrived has been read' }).toBe(0)
  for (const count of told.counts) {
    expect(count.method).toBe('POST')
    expect(count.body).toBeNull()
    expect(Object.keys(count.headers)).not.toContain('cookie')
    expect(Object.keys(count.headers)).not.toContain('referer')
    expect(Object.keys(count.fields).filter(name => !['p', 'r', 'e', 'b'].includes(name)), `fields of ${count.url}`).toEqual([])
    const name = count.fields.p
    if (count.to !== VISITS) expect(name, count.url).toMatch(/^wingsearch-view-(list|card|rulings|birdle)$/)
    if (!isUse(name)) continue
    expect(count.fields, count.url).toEqual({ p: name, e: 'true', b: '153' })
    if (isCard(name) || name.startsWith('bonus-filter-')) expect(name, 'a card by its number').toMatch(/^[a-z]+(-[a-z]+)+-[1-9][0-9]*$/)
    else expect(name, 'a name of use is small letters and hyphens').toMatch(/^[a-z]+(-[a-z]+)+$/)
  }
}

const sheet = (page: Page) => page.getByRole('dialog')
const cardPage = (page: Page) => page.locator('.card-page-panel')

/** A link that writes a letter is kept from opening anything, as a link that leaves the site is (`staysHere`). */
const noLetters = (told: Counted) => told.context.addInitScript(() => addEventListener('click', event => {
  if ((event.target as Element).closest?.('a[href^="mailto:"]')) event.preventDefault()
}, true))

/**
 * The page is shown by the installed app: in a window of its own, which a browser says by a media query. The
 * test browser has no such window, so the page is told that it is one. Call it before the page is loaded.
 */
const asInstalled = (told: Counted) => told.context.addInitScript(() => {
  const ask = window.matchMedia.bind(window)
  window.matchMedia = (query: string) => ask(query === '(display-mode: standalone)' ? 'all' : query)
})

/** The links of the footer, each by the word the code has for it and by its address, in the order of the page. */
const FOOTER_LINKS: [string, string][] = [
  ['author', 'https://github.com/navarog'],
  ['data', 'https://boardgamegeek.com/filepage/193164/wingspan-bird-card-spreadsheet'],
  ['cardenio-modern', 'http://nilscordes.com/?page_id=564&lang=en'],
  ['jost', 'https://indestructibletype.com/Jost.html'],
  ['open-sans', 'https://github.com/googlefonts/opensans'],
  ['pangolin', 'https://github.com/googlefonts/pangolin'],
  ['amatic-sc', 'https://github.com/googlefonts/AmaticSC'],
  ['yellowtail', 'https://github.com/google/fonts/tree/main/apache/yellowtail'],
  ['what-is-counted', 'https://github.com/navarog/wingsearch#what-is-counted'],
]

// The birds of this file. A test takes a bird by what the repository's data says of it today and never by its
// name: count-names.ts reads the files the app reads (the cards, the list of the parts and each part's markup, the
// packs' index, the plates' credits, the list of the sightings, the species links). So the next bird that gets a
// plate, a map or the part changes which bird a test takes, and what its page is expected to say (`metBy`,
// `metWithout`), and no line of a test. Where the data has no bird of a kind, the page is made up with files of
// the test's own (the made-up maps of sightings, a card shown without its part) or the file says which kind it lacks.

/** The first bird of the card data that is so, or an error that names the kind of bird the data no longer has. */
const aBird = (what: string, is: (card: Drawn) => boolean): Drawn => {
  const bird = cardsOf('bird').find(is)
  if (!bird) throw new Error(`the card data has no bird ${what}: e2e/count-met.spec.ts opens the page of such a bird`)
  return bird
}
/**
 * Whether a bird's page has everything a test presses there: a plate, with the line of a licence in its credit, Robbie's
 * drawing with its credit, a ruling with a source, the bird on three other sites, and the part about the bird with its sources.
 */
const whole = (card: Drawn) => card.plate && card.licensed && card.drawing && card.ruled && card.sites === 3 && card.part
/** The bird with all of that. Which maps its page has is the data's to say. */
const WHOLE = aBird('with a plate under a licence, Robbie\'s drawing, a ruling with a source, three species links and the part', whole)
const HUMMINGBIRD = cardsOf('hummingbird')[0]
/** The cards for which no free painted plate was found, as the repository's list has them: a bird of it without a plate has the sign under its page's card. */
const ASKED_FOR: number[] = json(join(__dirname, '..', 'src', 'app', 'art-wanted', 'art-wanted.json')).ids
const asked = (card: Drawn) => ASKED_FOR.includes(card.number) && !card.plate

/**
 * Shows cards that have the part "The bird" as cards without it are shown. Which cards have the part is a list in
 * the site's script, and the build has no door for it, so the request for that script is answered with the script
 * as the build made it but for these cards' entries of the list, as made-up-sightings.ts does for the tests of the
 * frame (`withoutItsPart`). The pages of this file are shown under the published name, so the script is asked of
 * the tests' own server by that server's local address, as count-stand-in.ts asks for every file of the site: by
 * the request's own address it would be asked of the published site. `times` says how often an entry was taken
 * out, and `needed` how often a page load needs one: not at all for a card the list does not name.
 * Call it before the page is loaded.
 */
async function shownWithoutItsPart(told: Counted, local: string, scientific: string[]) {
  let times = 0
  const entries = scientific.filter(name => partFilesOf(name) !== undefined).map(name => `${JSON.stringify(name)}:${JSON.stringify(partFilesOf(name))}`)
  if (entries.length)
    await told.context.route(/\/wingsearch\/[^/?]+\.js(\?|$)/, async route => {
      const asked = new URL(route.request().url())
      const response = await fromOwnServer(route, { url: new URL(local).origin + asked.pathname + asked.search, maxRedirects: 0 })
      if (!response) return
      let script = await response.text()
      for (const entry of entries) {
        const start = script.indexOf(entry)
        if (start < 0) continue
        if (script.indexOf(entry, start + 1) >= 0) throw new Error(`${asked.pathname} holds the entry ${entry} twice`)
        times++
        // The entry with the comma after it, or with the one before it where it is the last of the list.
        const end = start + entry.length
        const [from, to] = script[end] === ',' ? [start, end + 1] : script[start - 1] === ',' ? [start - 1, end] : [start, end]
        script = script.slice(0, from) + script.slice(to)
      }
      await route.fulfill({ response, body: script })
    })
  return { times: () => times, needed: entries.length }
}
/** A card as it is shown without its part: no part, no range map, and of its maps what is left. */
const partless = (card: Drawn): Drawn => ({ ...card, part: false, range: false, maps: mapsOf(false, card.seen) })

/**
 * A bird whose page meets the least: no plate, no picture of fan art and no part about the bird, so that its page has
 * the way to propose the part. Where every bird without a plate and a picture has the part by now, the first of them
 * is shown without its part, and what its page says is what the data says of it but for the part.
 * Call it before the page is loaded.
 */
async function leastBird(told: Counted, local: string): Promise<Drawn> {
  const bare = cardsOf('bird').find(card => !card.plate && !card.fanArt && !card.part)
  if (bare) return bare
  const made = aBird('without a plate and a picture of fan art', card => !card.plate && !card.fanArt)
  await shownWithoutItsPart(told, local, [made.scientific])
  return partless(made)
}

// Each of these is tried without a views address and with one set, where nothing of it goes there.
for (const [views, where] of [['', 'without a views address'], [VIEWS, 'with a views address']]) {
  const visitor = (browser: Parameters<typeof counted>[0], baseURL: string, more = {}) => counted(browser, baseURL, { views, more })
  /** The test is over: what was told is of the make every name has, nothing of it went to the views address, and no cookie came of it. */
  async function over(told: Counted) {
    await expectOnlyNames(told)
    await leave(told)
  }

  test.describe(where, () => {
    test('every link of the footer says that a link of the footer was pressed, and after it which link; '
      + 'its "Plate credits" says its own name', async ({ browser, baseURL }) => {
      const told = await visitor(browser, baseURL)
      const { page } = told
      await staysHere(told.context)
      // A list of one card: the footer stands under it, and stays there.
      await page.goto('./?find=avocet')
      await expect(tiles(page).first()).toBeVisible()
      const foot = page.locator('footer')
      expect(FOOTER_LINKS.map(([word]) => member('link-footer', word)), 'the links this test presses are the family\'s').toEqual(membersOf('link-footer'))
      for (const [word, address] of FOOTER_LINKS) {
        const link = foot.locator(`a[href="${address}"]`)
        await expect(link, word).toHaveCount(1)
        await link.click()
      }
      await expect.poll(() => pressed(told), soon).toEqual(['link-footer'])
      await expect.poll(() => which(told), soon).toEqual(membersOf('link-footer'))

      // The button that ends the footer's line about the painted birds.
      const credits = foot.getByRole('button', { name: 'Plate credits', exact: true })
      await expect(credits).toHaveCount(1)
      await credits.click()
      await expect(sheet(page).locator('.plate-credits')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(sheet(page)).toHaveCount(0)
      await expect.poll(() => pressed(told), soon).toEqual(MORE_CONTROLS.foot)
      await page.waitForTimeout(1500)
      expect(pressed(told)).toEqual(MORE_CONTROLS.foot)
      expect(which(told)).toEqual(membersOf('link-footer'))
      expect(met(told), 'a list that shows a card meets nothing').toEqual([])
      // No address of a link is in any request: the word of each is the code's.
      for (const count of told.counts) expect(decodeURIComponent(count.url.split('?')[1])).not.toMatch(/github|boardgamegeek|nilscordes|indestructible|https?:/)
      await over(told)
    })

    test('the "Bird display" list says which display was picked, by the word the code has for each', async ({ browser, baseURL }) => {
      const told = await visitor(browser, baseURL)
      const { page } = told
      await staysHere(told.context)
      await page.goto('./')
      await expect(tiles(page)).toHaveCount(firstPage(page))
      await openFilters(page)

      // The three displays, each picked from the list: the list's name once, and each display by the word the code has for it.
      const list = page.locator('.assetPack-select mat-select')
      for (const name of ['Silhouettes', 'Robbie\'s birds', 'Historical plates']) {
        // (The list of the pick before is gone before the field is pressed again: a press while it closes opens nothing.)
        await expect(page.getByRole('option')).toHaveCount(0)
        await list.click()
        const option = page.getByRole('option', { name, exact: true })
        await expect(option).toBeVisible()
        await option.click()
        await expect(page.getByRole('option')).toHaveCount(0)
        if (name !== 'Robbie\'s birds') continue
        // The note of Robbie's birds: the link to the one who drew them is a source of fan art.
        const note = sheet(page).filter({ has: page.locator('app-asset-pack-dialog') })
        const drewThem = note.locator('a[href="https://github.com/nightpool"]')
        await expect(drewThem).toHaveCount(1)
        await drewThem.click()
        await note.getByRole('button', { name: 'Close', exact: true }).click()
        await expect(sheet(page)).toHaveCount(0)
      }
      const displays = ['silhouette', 'robbie', 'plates'].map(pack => member('bird-display', pack))
      expect(sorted(displays), 'the displays this test picks are the family\'s').toEqual(sorted(membersOf('bird-display')))
      await expect.poll(() => pressed(told), soon).toEqual([...opened(page), 'bird-display', 'link-source'])
      await expect.poll(() => which(told), soon).toEqual([displays[0], displays[1], member('link-source', 'fan-art'), displays[2]])
      await page.waitForTimeout(1500)
      expect(pressed(told)).toEqual([...opened(page), 'bird-display', 'link-source'])
      expect(met(told)).toEqual([])
      for (const count of told.counts) expect(decodeURIComponent(count.url.split('?')[1])).not.toMatch(/nightpool|github/)
      await over(told)
    })

    test('the language picker says that its field found a language, that the way to help with a language was pressed, '
      + 'and which language was picked; and nothing of what was typed', async ({ browser, baseURL }) => {
      const told = await visitor(browser, baseURL)
      const { page } = told
      await staysHere(told.context)
      await noLetters(told)
      await page.goto('./')
      await expect(tiles(page)).toHaveCount(firstPage(page))
      await openFilters(page)

      // The picker: a made-up word in its field finds no language and says nothing; letters that find one say so.
      // The word is put into the field whole: letter by letter its first letter is a search of its own,
      // which finds every language of the list that has that letter in a name, and the list is the build's.
      const open = page.getByRole('button', { name: 'Language: English', exact: true })
      await open.click()
      const field = languagePanel(page).getByRole('searchbox', { name: 'Search languages' })
      await field.fill(WORD)
      await expect(languagePanel(page).locator('.none')).toBeVisible()
      await page.waitForTimeout(500)
      expect(pressed(told)).not.toContain('language-searched')
      await field.fill('deu')
      await expect(languageRow(page, 'Deutsch')).toBeVisible()
      await field.fill('')
      // The way to the dialog about helping with a language, and the two links in it.
      const help = languagePanel(page).getByRole('button', { name: 'More about language support', exact: true })
      await expect(help).toHaveCount(1)
      await help.click()
      const about = sheet(page).filter({ hasText: 'Contribute to your language' })
      const toTheFiles = about.locator('a[href="https://github.com/navarog/wingsearch/tree/master/i18n"]')
      await expect(toTheFiles).toHaveCount(1)
      await toTheFiles.click()
      const letter = about.locator('a[href^="mailto:"]')
      await expect(letter).toHaveCount(1)
      await letter.click()
      await about.getByRole('button', { name: 'Close', exact: true }).click()
      await expect(sheet(page)).toHaveCount(0)
      // A language picked: that one was, and which, by the site's code for it.
      if (!(await languagePanel(page).count())) await open.click()
      await languageRow(page, 'Deutsch').click()
      await expect(page.locator('html')).toHaveAttribute('lang', 'de')

      const expected = [...opened(page), 'language-opened', ...MORE_CONTROLS.panel.filter(name => name !== 'bird-display')]
      await expect.poll(() => pressed(told), soon).toEqual(expected)
      await expect.poll(() => which(told), soon).toEqual([member('language-picked', 'de')])
      await page.waitForTimeout(1500)
      expect(pressed(told)).toEqual(expected)
      expect(met(told)).toEqual([])
      for (const count of told.counts) expect(decodeURIComponent(count.url.split('?')[1])).not.toMatch(new RegExp(`${WORD}|deu|mailto|@`))
      await over(told)
    })

    test('a bird\'s page says what it meets without a press: a plate or none, a picture of fan art and its maps; its links say which kind each is, '
      + 'and the two forms which form', async ({ browser, baseURL, isMobile }) => {
      const told = await visitor(browser, baseURL)
      const { page } = told
      await staysHere(told.context)
      const bare = await leastBird(told, baseURL)

      // A bird with a plate, a picture of fan art and the part about the bird: a plate, a picture, and the maps the data says its page has.
      expect(metBy(WHOLE)).toEqual(['view-plate', 'view-fan-art', member('view-bird-maps', mapsOf(WHOLE.range, WHOLE.seen))])
      await page.goto(`./card/${WHOLE.number}`)
      await expect(sheet(page).locator('.sheet')).toBeVisible()
      await expect.poll(() => sorted(met(told)), soon).toEqual(sorted(metBy(WHOLE)))

      // "Plate credits" under the plate: the name the footer's button has.
      const credit = sheet(page).locator('app-page-plate figcaption')
      await expect(credit.locator('.source a')).toBeVisible()
      await credit.getByRole('button', { name: 'Plate credits', exact: true }).click()
      await expect(page.locator('app-plate-credits-dialog')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(page.locator('app-plate-credits-dialog')).toHaveCount(0)
      // The bird on three other sites, under the card: each link by the site it leads to.
      const species = sheet(page).locator('app-species-links a')
      await expect(species).toHaveCount(3)
      for (const link of [0, 1, 2]) await species.nth(link).click()
      // Five kinds of source: a ruling's, the plate's scan, the scan's licence, the credit of a picture of fan art, and a source of the part.
      // (On a phone the rulings a card shares with others are under a fold, which is a control with a name of its own.)
      const fold = isMobile ? ['related-rulings-fold'] : []
      if (isMobile) await sheet(page).locator('details.related > summary').click()
      await sheet(page).locator('.rulings .ruling').first().locator('.marks > a[target="_blank"]').click()
      await credit.locator('.source a').click()
      await credit.locator('.licence a').first().click()
      await sheet(page).locator('app-fan-art figcaption a[target="_blank"]').first().click()
      const part = page.locator('app-bird-side')
      await part.locator('main a[target="_blank"]:not(nav.sx-links a):visible').last().click()
      // The way to correct the part, after it.
      await expect(part.locator('app-correct-page a')).toHaveCount(1)
      await part.locator('app-correct-page a').click()

      await expect.poll(() => pressed(told), soon).toEqual(['plate-credits', 'link-species', ...fold, 'link-source', 'bird-page-form'])
      const kinds = [
        ...membersOf('link-species'), ...['ruling', 'scan', 'licence', 'fan-art', 'bird-part'].map(kind => member('link-source', kind)),
        member('bird-page-form', 'correct'),
      ]
      expect(sorted(kinds.filter(name => name.startsWith('link-source-'))), 'the kinds of source this test presses are the family\'s').toEqual(sorted(membersOf('link-source')))
      await expect.poll(() => which(told), soon).toEqual(kinds)
      await page.waitForTimeout(1500)
      expect(sorted(met(told)), 'each once, however much was pressed').toEqual(sorted(metBy(WHOLE)))

      // A bird without a plate, a picture or the part: no plate, no picture, the map of sightings where the data
      // says the bird has one and no map where not, and the way to propose the part.
      expect(metBy(bare)).toEqual(['view-no-plate', member('view-bird-maps', bare.seen ? 'sightings' : 'none')])
      await page.goto(`./card/${bare.number}`)
      await expect(sheet(page).locator('.sheet')).toBeVisible()
      await expect.poll(() => sorted(met(told)), soon).toEqual(sorted(metBy(bare)))
      await expect(page.locator('app-propose-page a')).toHaveCount(1)
      await page.locator('app-propose-page a').click()
      await expect.poll(() => pressed(told), soon).toEqual(MORE_CONTROLS.page)
      await expect.poll(() => which(told), soon).toEqual([member('bird-page-form', 'propose')])

      // A hummingbird's page says the same things of itself, and a bonus card's dialog none of them.
      await page.goto(`./card/${HUMMINGBIRD.number}`)
      await expect(sheet(page).locator('.sheet')).toBeVisible()
      await expect.poll(() => sorted(met(told)), soon).toEqual(sorted(metBy(HUMMINGBIRD)))
      await page.goto(`./card/${ANATOMIST}`)
      await expect(sheet(page)).toBeVisible()
      await expect.poll(() => sinceLoad(told), soon).toContain('language-shown-en')
      await page.waitForTimeout(1500)
      expect(met(told)).toEqual([])
      await over(told)
    })

    test('the sign that asks for hand-made art says its own name, and the link to the form in the place it opens its own, each once; '
      + 'the place is no screen and no second view of its card, and nothing of the bird or of the form is in any request', async ({ browser, baseURL }) => {
      const told = await visitor(browser, baseURL)
      const { page } = told
      await staysHere(told.context)
      const bird = aBird('that hand-made art is asked for', asked)
      const place = page.locator('app-draw-ask')
      const sign = cardPage(page).locator('app-art-wanted a')

      await page.goto(`./card/${bird.number}`)
      await expect(cardPage(page).locator('.sheet')).toBeVisible()
      await expect(cardPage(page).locator('.card-page')).not.toHaveClass(/arriving/)
      // The page is drawn, and nothing was pressed: no name of a control has left.
      await expect.poll(() => told.cards(), soon).toEqual([member('view-card-bird', bird.number)])
      expect(pressed(told)).toEqual([])

      await sign.click()
      await expect(place).toBeVisible()
      await expect.poll(() => pressed(told), soon).toEqual(['art-wanted-sign'])
      // The link leaves the site, so the press is kept from opening anything (`staysHere`): it is the press it was for whoever listens.
      await place.locator('a').click()
      await expect.poll(() => pressed(told), soon).toEqual(MORE_CONTROLS.drawAsk)

      // Closed, opened and pressed again: each name is sent once for a page load.
      await place.getByRole('button', { name: 'Close', exact: true }).click()
      await expect(place).toHaveCount(0)
      await sign.click()
      await expect(place).toBeVisible()
      await place.locator('a').click()
      await page.keyboard.press('Escape')
      await expect(place).toHaveCount(0)
      await page.waitForTimeout(2500)
      expect(pressed(told)).toEqual(MORE_CONTROLS.drawAsk)
      // The place is no screen of its own and no second card: the card's page was drawn once, and with a views
      // address it is one view of a card, however often the place was opened over it.
      expect(told.cards()).toEqual([member('view-card-bird', bird.number)])
      expect(told.views().filter(name => name === 'view-card-bird')).toHaveLength(1)
      expect(told.counts.filter(count => count.fields.p === 'wingsearch-view-card')).toHaveLength(views ? 1 : 0)
      expect(which(told), 'neither name has a second name after it').toEqual([])
      // Nothing of the form, of its address, of the place's address or of the bird's name is in anything that was sent.
      for (const count of told.counts) expect(decodeURIComponent(count.url), count.url).not.toMatch(/github|issues|bird-art|draw-this-bird|template|title=/i)
      await over(told)
    })

    test('Birdle: a card opened over it says one name whichever card it is, the results cleared and the way back to the list their own, '
      + 'and Share how the result went out; no card, no bird and no word of the result is in any request', async ({ browser, baseURL }) => {
      const told = await visitor(browser, baseURL, ZONE)
      const { page } = told
      await told.context.grantPermissions(['clipboard-read', 'clipboard-write'])
      const answer = answerOf()['Common name']
      const [wrong] = wrongGuesses(1)
      await openDaily(page)
      // A guessed bird's card, by the button of its row.
      await guess(page, wrong)
      await rows(page).getByRole('button', { name: `Open the card of ${wrong}`, exact: true }).click()
      await expect(cardPage(page).locator('h1')).toHaveText(wrong)
      await expect(cardPage(page).locator('.card-page')).not.toHaveClass(/arriving/)
      await cardPage(page).getByRole('button', { name: 'Back', exact: true }).click()
      await expect(cardPage(page)).toHaveCount(0)
      await expect.poll(() => pressed(told), soon).toEqual(['birdle-card'])
      // The day's bird's card, which the reveal draws once the game is over: the same name, which was said.
      await guess(page, answer)
      await expect(reveal(page).locator('.result')).toBeVisible()
      await reveal(page).locator('.card').click()
      await expect(cardPage(page).locator('h1')).toHaveText(answer)
      await expect(cardPage(page).locator('.card-page')).not.toHaveClass(/arriving/)
      await cardPage(page).getByRole('button', { name: 'Back', exact: true }).click()
      await expect(cardPage(page)).toHaveCount(0)
      // Share, which in this browser copies the text; "Your results", the results cleared; and the way back to the list.
      await reveal(page).locator('button.share').click()
      await expect(reveal(page).locator('.share-note')).toBeVisible()
      const shared: string = await page.evaluate(() => navigator.clipboard.readText())
      expect(shared, 'the text that was shared').toMatch(/^Birdle #\d+ 2\/8/)
      await reveal(page).locator('button.results').click()
      await page.locator('app-daily-stats .clear').click()
      await page.locator('app-daily-stats .clear-yes').click()
      await page.locator('app-daily-stats .done').click()
      await cardsDoor(page).click()
      await expect(tiles(page).first()).toBeVisible()

      await expect.poll(() => pressed(told), soon).toEqual(['birdle-card', 'birdle-share', 'birdle-sheet', 'birdle-results-cleared', 'birdle-to-list'])
      await expect.poll(() => which(told), soon).toEqual([member('birdle-share', 'copied'), member('birdle-sheet', 'your-results')])
      await page.waitForTimeout(1500)
      // Nothing of either card: no card's own name, and nothing of what a card's page meets, which is a thing of the bird.
      expect(told.cards()).toEqual([])
      expect(met(told)).toEqual([])
      expect(told.views(), 'the list, which the way back led to').toEqual(['view-list'])
      const squares = shared.split('\n').filter(line => /[^\x00-\x7f]/.test(line))
      expect(squares.length, 'the lines of squares of the shared text').toBeGreaterThan(0)
      for (const count of told.counts) {
        const said = decodeURIComponent(count.url.split('?')[1])
        for (const name of [wrong, answer]) expect(said.toLowerCase(), count.url).not.toContain(name.toLowerCase())
        // A digit stands in the number of a guess and in the mark of a test's browser: no card's number, no puzzle's and no count of guesses.
        expect(count.fields.p.replace(/^birdle-try-[12]-/, ''), `${count.fields.p}: a digit but the number of a guess`).not.toMatch(/[0-9]/)
        for (const line of squares) expect(said).not.toContain(line)
        expect(said).not.toMatch(/#|2\/8|Birdle/)
      }
      await over(told)
    })

    /** A page that is loaded and has said its screen: what it met is then said too, or follows within the second the list rests. */
    const loaded = async (told: Counted, address: string) => {
      await told.page.goto(address)
      await told.page.waitForLoadState('load')
      await expect.poll(() => sinceLoad(told), soon).toContain('view-list')
    }

    test('a list that shows no card says so once it has rested, where an address brings the search and where a visitor types it, '
      + 'and once for a page load', async ({ browser, baseURL }) => {
      const told = await visitor(browser, baseURL)
      const { page } = told
      // A search that an address brings and that finds no card, no name near it and no sentence.
      await loaded(told, `./?find=${WORD}${WORD}`)
      await expect(tiles(page)).toHaveCount(0)
      await expect.poll(() => met(told), soon).toEqual(['list-empty'])
      // A list that shows cards says nothing, and one that a visitor's typing empties says so once it has rested.
      await loaded(told, './')
      await expect(tiles(page)).toHaveCount(firstPage(page))
      await page.waitForTimeout(2000)
      expect(met(told)).toEqual([])
      await searchBox(page).fill(`${WORD}${WORD}`)
      await expect(tiles(page)).toHaveCount(0)
      await expect.poll(() => met(told), soon).toEqual(['list-empty'])
      await searchBox(page).fill('')
      await expect(tiles(page)).toHaveCount(firstPage(page))
      await searchBox(page).fill(`${WORD}${WORD}`)
      await expect(tiles(page)).toHaveCount(0)
      await page.waitForTimeout(2500)
      expect(met(told), 'once for a page load').toEqual(['list-empty'])
      expect(told.controls()).toEqual(['search-typed'])
      for (const count of told.counts) expect(decodeURIComponent(count.url.split('?')[1]), count.url).not.toContain(WORD)
      await over(told)
    })

    test('an address the site has no page for says so by one name, a card\'s address that names no card too, '
      + 'and an address the site has says nothing', async ({ browser, baseURL }) => {
      const told = await visitor(browser, baseURL)
      const { page } = told
      // The list is shown at each, and the count is told that the address was unknown. The router's own error about an address
      // without a route is not counted as an error of the app.
      for (const address of [`./${WORD}/${WORD}`, './card/99999', `./card/${WORD}`]) {
        await loaded(told, address)
        await expect(tiles(page).first()).toBeVisible()
        await expect.poll(() => met(told), { message: address, ...soon }).toEqual(['address-unknown'])
      }
      await page.waitForTimeout(1500)
      expect(met(told)).toEqual(['address-unknown'])
      // The addresses the site has are known: the list as a file, the address the rules question page had, and a search.
      for (const address of ['./index.html', './rulings', './?find=heron']) {
        await loaded(told, address)
        await page.waitForTimeout(1500)
        expect(met(told), address).toEqual([])
      }
      expect(told.controls()).toEqual([])
      for (const count of told.counts) expect(decodeURIComponent(count.url.split('?')[1]), count.url).not.toMatch(new RegExp(`${WORD}|99999|rulings|index`))
      await over(told)
    })

    test('a file that does not arrive and an error that nothing caught are each told by a fixed name, once, '
      + 'with no word of the file or of the error', async ({ browser, baseURL }) => {
      const told = await visitor(browser, baseURL)
      const { page } = told
      // A language's file that does not arrive: told by the kind of file, with nothing of the language.
      await told.context.route('**/assets/data/i18n/tr.json', route => route.abort('connectionrefused'))
      await loaded(told, './?lang=tr')
      await expect.poll(() => met(told), soon).toEqual(['error-file-language'])

      // An error that nothing caught, and a promise that nobody waited for: one name, once, whatever the error.
      await loaded(told, './')
      await page.evaluate(word => { setTimeout(() => { throw new Error(`${word} thrown`) }) }, WORD)
      await expect.poll(() => met(told), soon).toEqual(['error-app'])
      await page.evaluate(word => { void (async () => { throw new Error(`${word} refused`) })() }, WORD)
      await page.evaluate(word => { setTimeout(() => { throw new TypeError(`${word} again`) }) }, WORD)
      await page.waitForTimeout(2000)
      expect(met(told), 'once for a page load, whatever the error').toEqual(['error-app'])
      expect(told.errors, 'the errors this test threw').toEqual([`${WORD} thrown`, `${WORD} refused`, `${WORD} again`])
      // A promise of the browser's own that is refused with nobody waiting, on a page of its own: the same name.
      // (The promise of an `async` function that the page is handed as it is written is the browser's own.)
      await loaded(told, './')
      await page.evaluate(word => { void (async () => { throw new Error(`${word} refused alone`) })() }, WORD)
      await expect.poll(() => met(told), soon).toEqual(['error-app'])
      expect(told.errors).toEqual([`${WORD} thrown`, `${WORD} refused`, `${WORD} again`, `${WORD} refused alone`])
      told.errors.length = 0
      // An error thrown in the app's own code, inside Angular's zone, which Angular's handler of errors is told: the
      // same name. The search field asks the browser a media query at Enter; here the browser's answer is an error.
      await loaded(told, './')
      await page.evaluate(word => { window.matchMedia = () => { throw new Error(`${word} thrown in the app`) } }, WORD)
      await searchBox(page).press('Enter')
      await expect.poll(() => met(told), soon).toEqual(['error-app'])
      await searchBox(page).press('Enter')
      await page.waitForTimeout(1500)
      expect(met(told), 'once for a page load').toEqual(['error-app'])
      expect(told.consoleErrors.join(' '), 'Angular\'s handler writes the error to the console, as before').toContain(`${WORD} thrown in the app`)
      told.consoleErrors.length = 0
      // Known, and held to what it is: a promise of zone.js's making that is refused outside Angular's zone is counted
      // by nothing. `Promise` is zone.js's on this site; such a refusal is written to the console by zone.js, which then
      // fails to tell the window's listeners (it makes the event without its promise, which the browser refuses). Inside
      // Angular's zone the same refusal reaches Angular's handler of errors, which the specs hold.
      await loaded(told, './')
      await page.evaluate(word => { void Promise.reject(new Error(`${word} refused outside`)) }, WORD)
      await page.waitForTimeout(1500)
      expect(met(told), 'a refusal that zone.js keeps from every listener').toEqual([])
      expect(told.consoleErrors.join(' '), 'zone.js writes it to the console').toContain(`${WORD} refused outside`)
      told.consoleErrors.length = 0

      expect(told.controls()).toEqual([])
      for (const count of told.counts)
        expect(decodeURIComponent(count.url.split('?')[1]), count.url).not.toMatch(new RegExp(`${WORD}|thrown|refused|again|alone|outside|Error|i18n|json|tr\\b`))
      await over(told)
    })

    test('the installed app: a visit from it says so, once, and the installing itself has a name of its own', async ({ browser, baseURL }) => {
      const told = await visitor(browser, baseURL)
      const { page } = told
      await asInstalled(told)
      const bare = await leastBird(told, baseURL)
      await loaded(told, './')
      await expect.poll(() => met(told), soon).toEqual(['visit-installed'])
      // The installing, as the browser says it to the page.
      await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')))
      await expect.poll(() => met(told), soon).toEqual(['visit-installed', 'app-installed'])
      await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')))
      await page.waitForTimeout(1500)
      expect(met(told)).toEqual(['visit-installed', 'app-installed'])
      // The page of a card in the installed app says it with what the card's page meets.
      await page.goto(`./card/${bare.number}`)
      await expect(sheet(page).locator('.sheet')).toBeVisible()
      await expect.poll(() => sorted(met(told)), soon).toEqual(sorted(['visit-installed', ...metBy(bare)]))
      expect(told.controls()).toEqual([])
      await over(told)
    })
  })
}

// A file of the site that does not arrive is counted by its kind, one of a few fixed words, once
// for a kind and a page load: the request fails, or the server has no such file, or what arrives
// is no file of that kind. Nothing is asked again for the count, and nothing is kept to be told.
test.describe('a file that does not arrive is told by its kind', () => {
  const failing: [string, string, string, (told: Counted) => Promise<unknown>][] = [
    ['bird-part', 'the file of the part about the bird', `./card/${WHOLE.number}`,
      told => told.context.route('**/assets/data/bird-side/*.json', route => route.abort('connectionrefused'))],
    ['sightings', 'the list of the birds that have a map of sightings', `./card/${WHOLE.number}`,
      told => told.context.route('**/assets/data/bird-sightings/index.json', route => route.fulfill({ status: 404, body: 'Not Found' }))],
    ['plates', 'the credits of the plates', `./card/${WHOLE.number}`,
      told => told.context.route('**/assets/data/plates.json', route => route.fulfill({ status: 500, body: '' }))],
    ['fan-art', 'the players\' pictures', `./card/${WHOLE.number}`,
      told => told.context.route('**/assets/data/community-art.json', route => route.abort('connectionrefused'))],
    ['species', 'the species links', `./card/${WHOLE.number}`,
      told => told.context.route('**/assets/data/species/en.json', route => route.abort('connectionrefused'))],
    // A page in the place of the file, as a server answers that has no such file: what arrives is no language file.
    ['language', 'a language file that is a page', './?lang=pl',
      told => told.context.route('**/assets/data/i18n/pl.json', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>no</title>' }))],
  ]
  for (const [kind, what, address, fails] of failing)
    test(`${what}: error-file-${kind}, once, with nothing of the file's name or address`, async ({ browser, baseURL }) => {
      const told = await counted(browser, baseURL, { views: VIEWS })
      const { page } = told
      await fails(told)
      await page.goto(address)
      await page.waitForLoadState('load')
      await expect.poll(() => met(told), soon).toContain(member('error-file', kind))
      await page.waitForTimeout(2500)
      // What the page of the bird meets beside it is what it always meets, but for its maps: their name says which maps the
      // page drew, so without the bird's file of the part it has no range map, and without the list of the sightings no map of sightings.
      const page_ = address.includes('/card/') ? metWithout(WHOLE, kind) : []
      expect(sorted(met(told))).toEqual(sorted([member('error-file', kind), ...page_]))
      // The file is not asked for again for the count's sake, and no error of the app is counted for it.
      expect(met(told)).not.toContain('error-app')
      for (const count of told.counts) expect(decodeURIComponent(count.url.split('?')[1]), count.url).not.toMatch(/assets|json|\.css|https?:|[A-Z]/)
      expect(told.errors, 'uncaught errors').toEqual([])
      await expectOnlyNames(told)
      await leave(told)
    })

  test('the rulings of a language that says it has them: error-file-rulings', async ({ browser, baseURL }) => {
    const told = await counted(browser, baseURL)
    const { page } = told
    // The build's German file, with the mark of a language that has a rulings file; the build has no such file.
    const german = JSON.parse(languageFile('de', {}))
    german.parameters['Translated rulings'] = { Value: true }
    await told.context.route('**/assets/data/i18n/de.json', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify(german) }))
    await told.context.route('**/assets/data/rulings/de.json', route => route.fulfill({ status: 404, body: 'Not Found' }))
    await page.goto(`./card/${ANATOMIST}?lang=de`)
    await expect(sheet(page)).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('lang', 'de')
    await expect.poll(() => met(told), soon).toEqual(['error-file-rulings'])
    await page.waitForTimeout(1500)
    expect(met(told)).toEqual(['error-file-rulings'])
    await expectOnlyNames(told)
    await leave(told)
  })

  test('Birdle\'s code, which is fetched when Birdle is first opened: error-file-birdle', async ({ browser, baseURL }) => {
    const told = await counted(browser, baseURL)
    const { page } = told
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await page.waitForLoadState('networkidle')
    // From here on no script arrives: the puzzle's is asked for at the press on its link.
    await told.context.route(/\/wingsearch\/[^/?]+\.js(\?|$)/, route => route.abort('connectionrefused'))
    await page.getByRole('link', { name: 'Birdle Guess today\'s bird Play', exact: true }).click()
    await expect(page.locator('.daily-wait')).toBeVisible()
    await expect.poll(() => met(told), soon).toEqual(['error-file-birdle'])
    await page.waitForTimeout(1500)
    expect(met(told)).toEqual(['error-file-birdle'])
    expect(pressed(told)).toEqual(['birdle-link'])
    await expectOnlyNames(told)
    await leave(told)
  })
})

// A page load says at most four names of what it met before a control is used on it, which is
// what the page of a bird has in the installed app. Where one file after the other fails on such
// a page, the count is not told a name for each: the fifth and the later ones are not sent, and
// none of them is put by to be sent. Once a control was used the page says what it meets as it
// meets it: a file that failed before is not met again, and what the card's page holds is said
// again by its parts when they are drawn.
// A card that is open over Birdle is a guessed bird's or the day's, and no card's own number is
// sent there. Nothing else may say something of the card either. The plates' files are asked for
// by the page of a bird that has a plate and a file of the part by the page of a bird that has
// the part, so that such a file did not arrive says that the card has one; and under a plate
// stand a link to its scan and "Plate credits", which a card without a plate does not have.
test.describe('a card that is open over Birdle says nothing of its bird', () => {
  /** A bird that can be guessed and whose page has a plate with a licence's line, a picture of fan art, rulings and the part. */
  const guessed = wrongGuessThat(bird => whole(cardOf(bird.id)))
  /** What the page of a card asks for after it has loaded, each kind of it. */
  const CARDS_FILES = [
    '**/assets/data/plates.json', '**/assets/data/plate-boxes.json', '**/assets/data/bird-side/*.json', '**/assets/data/bird-sightings/**',
    '**/assets/data/community-art.json', '**/assets/data/species/*.json',
  ]
  const fileNames = (told: Counted) => sinceLoad(told).filter(name => name.startsWith('error-file-'))
  const openCard = async (page: Page, name: string, from: 'row' | 'reveal') => {
    if (from === 'row') await rows(page).getByRole('button', { name: `Open the card of ${name}`, exact: true }).click()
    else await reveal(page).locator('.card').click()
    await expect(cardPage(page).locator('h1')).toHaveText(name)
    await expect(cardPage(page).locator('.card-page')).not.toHaveClass(/arriving/)
  }
  const closeCard = async (page: Page) => {
    await cardPage(page).getByRole('button', { name: 'Back', exact: true }).click()
    await expect(cardPage(page)).toHaveCount(0)
  }

  test('a file of its page that does not arrive says nothing: not for a guessed bird\'s card, not for the day\'s, and not when '
    + 'it fails once the list is on the screen; the same bird\'s card from the list then says each', async ({ browser, baseURL }) => {
    const told = await counted(browser, baseURL, { views: VIEWS, more: ZONE })
    const { page } = told
    expect(guessed, 'a bird that can be guessed has a plate and the part').toBeTruthy()
    // Every file of a card's page is refused. The plates' credits are held the second time they
    // are asked for, by the day's bird's card, and refused only once the list is on the screen.
    const failed: string[] = []
    let credits = 0
    let letGo: () => void
    const held = new Promise<void>(done => letGo = done)
    for (const files of CARDS_FILES)
      await told.context.route(files, async route => {
        const file = new URL(route.request().url()).pathname.replace(/^.*\/assets\//, '')
        if (file === 'data/plates.json' && ++credits === 2) await held
        failed.push(file)
        await route.abort('connectionrefused')
      })
    const answer = answerOf()
    expect(cardOf(answer.id).plate, 'the day\'s bird has a plate').toBe(true)

    await openDaily(page)
    await guess(page, guessed)
    await openCard(page, guessed, 'row')
    // The control: the page asked for its files, and none came.
    await expect.poll(() => failed, soon).toEqual(expect.arrayContaining(['data/plates.json', 'data/community-art.json', 'data/species/en.json']))
    expect(failed.some(file => file.startsWith('data/bird-side/')), 'the bird\'s file of the part was asked for').toBe(true)
    await closeCard(page)
    await expect.poll(() => pressed(told), soon).toEqual(['birdle-card'])
    await page.waitForTimeout(2500)
    expect(met(told), 'after a guessed bird\'s card').toEqual([])

    // The day's bird's card, once the game is over: its request for the plates' credits stays out.
    await guess(page, answer['Common name'])
    await expect(reveal(page).locator('.result')).toBeVisible()
    await openCard(page, answer['Common name'], 'reveal')
    await expect.poll(() => credits, soon).toBe(2)
    await closeCard(page)
    await page.waitForTimeout(2500)
    expect(met(told), 'after the day\'s bird\'s card').toEqual([])

    // The list, and then the request that was made over Birdle fails: it says nothing there either.
    await cardsDoor(page).click()
    await expect(tiles(page).first()).toBeVisible()
    await expect.poll(() => sinceLoad(told), soon).toContain('view-list')
    const before = failed.length
    letGo()
    await expect.poll(() => failed.length, soon).toBeGreaterThan(before)
    await page.waitForTimeout(2500)
    expect(met(told), 'on the list, after a request that was made over Birdle has failed').toEqual([])
    expect(told.cards(), 'no card by its number').toEqual([])

    // The guessed bird's card from the list is a card like any other: its files are asked for again, and each kind that fails is told.
    await searchBox(page).fill(guessed)
    await expect(tiles(page)).toHaveCount(1)
    await tiles(page).first().click()
    await expect(cardPage(page).locator('h1')).toHaveText(guessed)
    await expect.poll(() => sorted(fileNames(told)), soon)
      .toEqual(sorted(['bird-part', 'sightings', 'plates', 'fan-art', 'species'].map(kind => member('error-file', kind))))
    for (const count of told.counts) expect(decodeURIComponent(count.url.split('?')[1]), count.url).not.toMatch(/assets|json|https?:/)
    await expectOnlyNames(told)
    await leave(told)
  })

  test('the sign that asks for hand-made art and the link to the form say nothing where a card\'s number is not sent: the sign of a guessed bird\'s card '
    + 'leaves Birdle for the place at the card\'s address, and neither press is told; from the list each says its name', async ({ browser, baseURL }) => {
    const told = await counted(browser, baseURL, { views: VIEWS, more: ZONE })
    const { page } = told
    await staysHere(told.context)
    /** A bird that can be guessed and that hand-made art is asked for. */
    const name = wrongGuessThat(bird => asked(cardOf(bird.id)))
    const place = page.locator('app-draw-ask')
    const sign = cardPage(page).locator('app-art-wanted a')
    const ofTheSign = () => pressed(told).filter(control => control.startsWith('art-wanted-'))

    await openDaily(page)
    await guess(page, name)
    await openCard(page, name, 'row')
    // The sign leads to the card's own address, with the place over the card's page: Birdle is left for it.
    await sign.click()
    await expect(place).toBeVisible()
    await expect(page).toHaveURL(/\/card\/\d+#draw-this-bird$/)
    await place.locator('a').click()
    // What was pressed is the card over Birdle and nothing of the sign; the card's page is counted by its kind alone.
    await expect.poll(() => told.views(), soon).toContain('view-card-bird')
    await page.waitForTimeout(2500)
    expect(pressed(told)).toEqual(['birdle-card'])
    expect(told.cards(), 'no card by its number').toEqual([])
    expect(which(told)).toEqual([])

    // Back to Birdle, on to the list, and the same bird's page from there: the two presses say their names.
    await place.getByRole('button', { name: 'Close', exact: true }).click()
    await expect(place).toHaveCount(0)
    await closeCard(page)
    await cardsDoor(page).click()
    await searchBox(page).fill(name)
    await expect(tiles(page)).toHaveCount(1)
    await tiles(page).first().click()
    await expect(cardPage(page).locator('h1')).toHaveText(name)
    await expect(cardPage(page).locator('.card-page')).not.toHaveClass(/arriving/)
    await sign.click()
    await expect(place).toBeVisible()
    await place.locator('a').click()
    await expect.poll(ofTheSign, soon).toEqual(MORE_CONTROLS.drawAsk)
    await expectOnlyNames(told)
    await leave(told)
  })

  test('a press on its page says what it said before a link had a second name: that a source, a species link or a form was pressed, '
    + 'and not which, and nothing for "Plate credits"; from the list each says which', async ({ browser, baseURL, isMobile }) => {
    const told = await counted(browser, baseURL, { views: VIEWS, more: ZONE })
    const { page } = told
    await staysHere(told.context)
    /** The plate's scan and its licence, "Plate credits", the bird on another site, a ruling's source, the credit of fan art and the way to correct the part. */
    const pressAll = async () => {
      const credit = cardPage(page).locator('app-page-plate figcaption')
      await expect(credit.locator('.source a')).toBeVisible()
      await credit.locator('.source a').click()
      await credit.locator('.licence a').first().click()
      await credit.getByRole('button', { name: 'Plate credits', exact: true }).click()
      await expect(page.locator('app-plate-credits-dialog')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(page.locator('app-plate-credits-dialog')).toHaveCount(0)
      await cardPage(page).locator('app-species-links a').first().click()
      if (isMobile) await cardPage(page).locator('details.related:not([open]) > summary').click()
      await cardPage(page).locator('.rulings .ruling').first().locator('.marks > a[target="_blank"]').click()
      await cardPage(page).locator('app-fan-art figcaption a[target="_blank"]').first().click()
      await expect(page.locator('app-bird-side app-correct-page a')).toHaveCount(1)
      await page.locator('app-bird-side app-correct-page a').click()
    }
    const fold = isMobile ? ['related-rulings-fold'] : []

    await openDaily(page)
    await guess(page, guessed)
    await openCard(page, guessed, 'row')
    await pressAll()
    const overBirdle = ['birdle-card', 'link-source', 'link-species', ...fold, 'bird-page-form']
    await expect.poll(() => pressed(told), soon).toEqual(overBirdle)
    await page.waitForTimeout(2500)
    expect(pressed(told), 'no "Plate credits" over Birdle').toEqual(overBirdle)
    expect(which(told), 'no kind of source, no site and no form over Birdle').toEqual([])
    expect(met(told)).toEqual([])
    expect(told.cards()).toEqual([])

    // The same bird's card from the list, and the same presses: each says which, and "Plate credits" its name.
    await closeCard(page)
    await cardsDoor(page).click()
    await searchBox(page).fill(guessed)
    await expect(tiles(page)).toHaveCount(1)
    await tiles(page).first().click()
    await expect(cardPage(page).locator('h1')).toHaveText(guessed)
    await expect(cardPage(page).locator('.card-page')).not.toHaveClass(/arriving/)
    await pressAll()
    const kinds = [
      ...['scan', 'licence'].map(kind => member('link-source', kind)), membersOf('link-species')[0],
      ...['ruling', 'fan-art'].map(kind => member('link-source', kind)), member('bird-page-form', 'correct'),
    ]
    await expect.poll(() => which(told).filter(name => !name.startsWith('search-typed-')), soon).toEqual(kinds)
    expect(pressed(told)).toContain('plate-credits')
    await expectOnlyNames(told)
    await leave(told)
  })
})

test('a page that is loaded says no more than four names of what it met before anything is pressed, whatever fails on it, '
  + 'and puts no failed file by to say later', async ({ browser, baseURL }) => {
  const told = await counted(browser, baseURL, { views: VIEWS })
  const { page, context } = told
  await asInstalled(told)
  for (const file of ['bird-side/*.json', 'bird-sightings/index.json', 'plates.json', 'community-art.json', 'species/en.json'])
    await context.route(`**/assets/data/${file}`, route => route.abort('connectionrefused'))
  await page.goto(`./card/${WHOLE.number}`)
  await expect(sheet(page).locator('.sheet')).toBeVisible()
  await expect.poll(() => met(told).length, soon).toBe(4)
  await page.waitForTimeout(4000)
  expect(met(told).length, `what the page met: ${met(told).join(', ')}`).toBe(4)
  expect(met(told)).toContain('visit-installed')
  expect(met(told)).toContain('view-plate')
  // The page load as a whole: the visit, the view of the page, the three names of the card's screen, the language, and those four.
  expect(sinceLoad(told).length + 1, `the requests of the page load: ${sinceLoad(told).join(', ')}`).toBe(1 + 1 + 3 + 1 + 4)

  // Five files failed, and two of the four names were the installed app's and the plate's: three files or more were never told.
  const failed = () => met(told).filter(name => name.startsWith('error-file-'))
  const first = failed()
  expect(first.length, `the files that were told: ${first.join(', ')}`).toBeLessThanOrEqual(2)

  // A control is used: its name. No file that failed before it follows: nothing was put by to be sent.
  // What the card's page holds is said again by its parts as they are drawn, and is told from now on.
  // The control is "Card" of the pair in the page's bar, which leads to the container the page opens on and asks for no file.
  await sheet(page).locator('app-card-page-bar .pair button').first().click()
  await expect.poll(() => pressed(told), soon).toEqual(['card-page-jump'])
  await page.waitForTimeout(2500)
  expect(failed(), 'no failed file was kept to be sent').toEqual(first)
  const later = met(told).slice(4)
  expect(later.filter(name => !['view-fan-art', 'view-bird-maps-none'].includes(name)), `what the page said after the press: ${later.join(', ')}`).toEqual([])
  await expectOnlyNames(told)
  await leave(told)
})

// A first visit's line about its language: with a list of languages of the test's own, in which
// German has shipped with an edition behind it and Finnish without one (made-up-languages.ts). The
// site as it is shows the line to nobody.
test.describe('a first visit\'s line about its language', () => {
  const LIST = manyLanguages({ de: { state: 'shipped' }, fi: { state: 'shipped' } })
  const line = (page: Page) => page.locator('app-first-visit .first-visit')
  /** A visitor whose browser asks for `wanted`, shown the build with that list of languages. */
  async function arrives(browser: Parameters<typeof counted>[0], baseURL: string, wanted: string[]) {
    const told = await counted(browser, baseURL, { views: VIEWS })
    await told.context.addInitScript(languages => Object.defineProperty(navigator, 'languages', { get: () => languages }), wanted)
    const made = await withLanguages(told.context, LIST, {}, new URL(baseURL).origin)
    const load = async () => {
      const before = made.times()
      await told.page.goto('./')
      await expect(tiles(told.page).first()).toBeVisible()
      expect(made.times(), 'the list of languages was put into the site\'s script').toBe(before + 1)
    }
    return { told, load }
  }

  test('each button of a first visit\'s line says that a button of the line was pressed, and after it which; the line itself says by which '
+ 'of its two kinds it is drawn, and never by the language', async ({ browser, baseURL }) => {
    // The browser's language is shown by itself: the line says so and has two ways.
    const { told, load } = await arrives(browser, baseURL, ['de-DE', 'de', 'en'])
    const { page } = told
    await load()
    await expect(page.locator('html')).toHaveAttribute('lang', 'de')
    await expect(line(page).getByRole('button')).toHaveText(['English', 'Keep German'])
    await expect.poll(() => met(told), soon).toEqual(['first-visit-line-shown'])
    await line(page).getByRole('button', { name: 'English', exact: true }).click()
    await expect(line(page)).toHaveCount(0)
    // A button of the line is a pick of a language too, and is told as every pick is: by the site's code for the language.
    await expect.poll(() => [...pressed(told), ...which(told)], soon)
      .toEqual(['first-visit-way', 'language-picked', 'first-visit-way-english', 'language-picked-en'])
    // The pick is kept, so the line is gone for this browser. A browser that has kept nothing is shown it again.
    await load()
    await expect(line(page)).toHaveCount(0)
    await told.context.clearCookies()
    await load()
    await expect.poll(() => met(told), soon).toEqual(['first-visit-line-shown'])
    await line(page).getByRole('button', { name: 'Keep German', exact: true }).click()
    await expect(line(page)).toHaveCount(0)
    await expect.poll(() => [...pressed(told), ...which(told)], soon)
      .toEqual(['first-visit-way', 'language-picked', 'first-visit-way-kept', 'language-picked-de'])
    await page.waitForTimeout(1500)
    expect(met(told), 'the line, once').toEqual(['first-visit-line-shown'])
    await expectOnlyNames(told)
    await leave(told)

    // A language that has shipped without an edition or a reader is offered: the page is English, and the line has one way.
    const offered = await arrives(browser, baseURL, ['fi-FI', 'fi', 'en'])
    await offered.load()
    await expect(offered.told.page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(line(offered.told.page).getByRole('button')).toHaveCount(1)
    await expect.poll(() => met(offered.told), soon).toEqual(['first-visit-line-offered'])
    await line(offered.told.page).getByRole('button').click()
    await expect(line(offered.told.page)).toHaveCount(0)
    // (Finnish is a language of this test's list alone: the pick is told by its code, which the tests' own list of names does not have.)
    await expect.poll(() => [...pressed(offered.told), ...which(offered.told)], soon).toEqual(['first-visit-way', 'language-picked', 'first-visit-way-taken'])
    await expect.poll(() => sinceLoad(offered.told), soon).toContain('language-picked-fi')
    await offered.told.page.waitForTimeout(1500)
    expect(met(offered.told)).toEqual(['first-visit-line-offered'])

    // The two kinds and the three ways are fixed words: no name of the line holds a language.
    for (const visit of [told, offered.told])
      for (const name of visit.arrived.map(address => new URL(address).searchParams.get('p')).filter(name => name.startsWith('first-visit-')))
        expect(name).toMatch(/^first-visit-(line-(shown|offered)|way(-(english|kept|taken))?)$/)
    expect(sorted([...told.met(), ...offered.told.met()].filter((name, at, all) => all.indexOf(name) === at))).toEqual(sorted(membersOf('first-visit-line')))
    await expectOnlyNames(offered.told)
    await leave(offered.told)
  })

  test('no line, and no name of it, for a browser set to English, for a language that is only listed, and on the build as it is', async ({ browser, baseURL }) => {
    for (const wanted of [['en-GB', 'en'], ['sv-SE', 'sv', 'en']]) {
      const { told, load } = await arrives(browser, baseURL, wanted)
      await load()
      await expect.poll(() => sinceLoad(told), soon).toContain('language-shown-en')
      await told.page.waitForTimeout(1500)
      expect(met(told), wanted[0]).toEqual([])
      await leave(told)
    }
    // The build as it is, in a browser that asks for German: English alone has shipped.
    const told = await counted(browser, baseURL)
    await told.context.addInitScript(() => Object.defineProperty(navigator, 'languages', { get: () => ['de-DE', 'de', 'en'] }))
    await told.page.goto('./')
    await expect(tiles(told.page)).toHaveCount(firstPage(told.page))
    await expect.poll(() => sinceLoad(told), soon).toContain('language-shown-en')
    await told.page.waitForTimeout(1500)
    expect(met(told)).toEqual([])
    await leave(told)
  })
})

// The controls of a card's texts that are not printed and of a ruling that is shown in
// translation: with a German of the test's own that says of some texts who wrote them and that
// has a rulings file (translated-cards.ts). The site as it is shows none of them.
test('a card\'s texts that are not printed and a ruling shown in translation: the note\'s mark, "Show the English text", '
  + '"Suggest a better translation" and "English original" each say their own name, and nothing of the card or of a text', async ({ browser, baseURL }) => {
  const told = await counted(browser, baseURL, { consent: 'denied' })
  const { page, context } = told
  await noTabs(page)
  // The Eurasian Eagle-Owl: all four of its texts are not printed, and its page shows one ruling, which is given a translation.
  const general = Object.values(json(join(SITE, 'assets', 'data', 'general.json'))) as { text: string }[]
  const owl = json(join(SITE, 'assets', 'data', 'master.json')).find((card: { id: number }) => card.id === OWL)
  const ruling = general[owl.additionalRulings[0]].text
  const german = JSON.parse(languageFile('de', change()))
  german.parameters['Translated rulings'] = { Value: true }
  const made = await withLanguages(context, GERMAN_SHIPPED, { de: JSON.stringify(german) }, new URL(baseURL).origin)
  await context.route('**/assets/data/rulings/de.json', route =>
    route.fulfill({ json: { rulings: { [ruling]: { t: 'Zzz: eine Regel, die viele Karten teilen.', m: true } }, headings: {} } }))
  await page.goto(`./card/${OWL}?lang=de`)
  expect(made.times()).toBe(1)
  await expect(sheet(page).locator('article.sheet')).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')

  // The mark of the note on the card's texts, and in its box the button that shows the English text and a row's button to the form.
  const note = sheet(page).locator('app-translation-note')
  await expect(note.locator('button.mark')).toHaveCount(1)
  await note.locator('button.mark').click()
  await expect(note.locator('.box')).toBeVisible()
  await note.locator('button.swap').click()
  await note.locator('button.correction').first().click()
  await page.keyboard.press('Escape')
  // "English original" under the ruling that is shown in translation.
  const original = sheet(page).locator('app-ruling-original button.toggle')
  // (On a phone the ruling is under the fold of the related rulings, which is a control with a name of its own.)
  const folded = await sheet(page).locator('details.related').count() > 0
  if (folded) await sheet(page).locator('details.related > summary').click()
  await expect(original).toHaveCount(1)
  await original.click()

  const names = MORE_CONTROLS.translated.flatMap(name => folded && name === 'ruling-original' ? ['related-rulings-fold', name] : [name])
  await expect.poll(() => pressed(told), soon).toEqual(names)
  await page.waitForTimeout(1500)
  expect(pressed(told)).toEqual(names)
  expect(which(told)).toEqual([])
  // The form was asked for once, by the page's own way of opening a tab, and nothing of its address is in any request to the counter.
  const asked = await tabs(page)
  expect(asked.length).toBe(1)
  expect(asked[0][0].startsWith(FORM_ADDRESS)).toBe(true)
  for (const count of told.counts) expect(decodeURIComponent(count.url.split('?')[1]), count.url).not.toMatch(/Zzz|Uhu|owl|issues|github|Regel/i)
  await expectOnlyNames(told)
  await leave(told)
})

// The other ways a result of Birdle goes out, each after a load of its own: the device's share
// sheet, a share sheet that the visitor closes, and a browser that lets the text be neither
// shared nor copied. The browser of the tests has no share sheet, so the page is given one.
test('Share says how the result went out: by the share sheet, copied, or not at all; a share sheet that is closed is the press alone', async ({ browser, baseURL }) => {
  const told = await counted(browser, baseURL, { more: ZONE })
  const { page } = told
  // The way of each load is the window's name, which a tab keeps over a load.
  await told.context.addInitScript(() => {
    const way = () => window.name
    const share = () => way() === 'closed' ? Promise.reject(new DOMException('closed', 'AbortError')) : Promise.resolve()
    Object.defineProperty(Navigator.prototype, 'share', { configurable: true, get: () => ['sheet', 'closed'].includes(way()) ? share : undefined })
    Object.defineProperty(Navigator.prototype, 'canShare', { configurable: true, get: () => undefined })
    Clipboard.prototype.writeText = () => way() === 'copied' ? Promise.resolve() : Promise.reject(new Error('refused'))
  })
  await openDaily(page)
  await guess(page, answerOf()['Common name'])
  await expect(reveal(page).locator('.result')).toBeVisible()
  const ways: [string, string[]][] = [['sheet', ['sheet']], ['copied', ['copied']], ['failed', ['failed']], ['closed', []]]
  for (const [way, said] of ways) {
    await page.evaluate(name => { window.name = name }, way)
    await page.reload()
    await expect(reveal(page).locator('.result')).toBeVisible()
    await reveal(page).locator('button.share').click()
    await expect.poll(() => pressed(told), { message: way, ...soon }).toEqual(['birdle-share'])
    await expect.poll(() => which(told), { message: way, ...soon }).toEqual(said.map(word => member('birdle-share', word)))
    await page.waitForTimeout(1500)
    expect(which(told), way).toEqual(said.map(word => member('birdle-share', word)))
  }
  expect(sorted(told.members())).toEqual(sorted(membersOf('birdle-share')))
  for (const count of told.counts) expect(count.fields.p.replace(/^birdle-try-1-/, ''), count.url).not.toMatch(/[0-9]/)
  await expectOnlyNames(told)
  await leave(told)
})

// Which maps a bird's page has: the range map of its part, the map of recorded sightings, both or neither, each a
// member of `view-bird-maps`. The first test takes a bird of each kind from the build as it is, by what the data
// says of the bird (count-names.ts), and leaves a kind that the data has no bird of to the second. The second makes
// every kind up, whatever the data holds: the sightings' files are answered with made-up maps (made-up-sightings.ts),
// each under the words "Made-up counts, not data", so a bird has a map of sightings there exactly when the made-up
// list names it, and a bird that is to have no part is shown without it (`shownWithoutItsPart`).
const MAPS = ['both', 'range', 'sightings', 'none'] as const
/** The names of a page load that say which maps the page has, and whether it ends with the part. */
const mapsTold = (told: Counted) => met(told).filter(name => name.startsWith('view-bird-maps-'))
const partTold = (told: Counted) => sinceLoad(told).filter(name => /^view-(no-)?bird-part$/.test(name))

test('the maps a bird\'s page has, on the build as it is: a bird of each kind the data has, taken by what the data says of it', async ({ browser, baseURL }) => {
  const told = await counted(browser, baseURL)
  const { page } = told
  const birds = MAPS.map(maps => [maps, cardsOf('bird').find(card => card.maps === maps)] as const)
  expect(birds.filter(([, bird]) => bird).length, 'the data has birds').toBeGreaterThan(0)
  for (const [maps, bird] of birds) {
    if (!bird) {
      test.info().annotations.push({ type: 'no bird of the data', description: `${maps}: the test with made-up maps holds it` })
      continue
    }
    const which = `card ${bird.number}, whose page has by the data: ${maps}`
    await page.goto(`./card/${bird.number}`)
    await expect(sheet(page).locator('.sheet')).toBeVisible()
    await expect.poll(() => mapsTold(told), { message: which, ...soon }).toEqual([member('view-bird-maps', maps)])
    await page.waitForTimeout(1500)
    expect(sorted(met(told)), which).toEqual(sorted(metBy(bird)))
    expect(partTold(told), which).toEqual([bird.part ? 'view-bird-part' : 'view-no-bird-part'])
  }
  expect(told.others, 'no other host was asked for anything').toEqual([])
  expect(told.controls()).toEqual([])
  await expectOnlyNames(told)
  await leave(told)
})

test('the maps a bird\'s page has, with made-up maps of sightings: each of the four kinds, whatever the data holds', async ({ browser, baseURL }) => {
  const told = await counted(browser, baseURL)
  const { page, context } = told
  await serveMadeUp(context)
  // On a page that is answered with the made-up files a bird has a map of sightings exactly when the made-up list names it.
  const listed = madeUp().birds.filter(bird => bird.view).map(bird => cardOf(bird.card))
  const inList = (card: Drawn) => listed.some(each => each.number === card.number)
  const seen = (card: Drawn): Drawn => ({ ...card, seen: inList(card), maps: mapsOf(card.range, inList(card)) })
  const unlisted = cardsOf('bird').filter(card => !inList(card))
  // A bird for each kind: one of the made-up list whose part has a range map; one outside the list whose part has
  // one; one more of the list, shown without its part where it has one; and one outside the list without the part,
  // or shown without it where every bird has the part by now.
  const both = listed.find(card => card.range)
  const range = unlisted.find(card => card.range)
  const alone = listed.find(card => card !== both && !card.part) ?? listed.find(card => card !== both)
  const neither = unlisted.find(card => !card.part) ?? unlisted.find(card => card !== range)
  expect(both && range && alone && neither, 'a bird for each of the four kinds').toBeTruthy()
  const without = await shownWithoutItsPart(told, baseURL, [alone, neither].map(card => card.scientific))
  const shown = { both: seen(both), range: seen(range), sightings: seen(partless(alone)), none: seen(partless(neither)) }
  let loads = 0
  for (const maps of MAPS) {
    const bird = shown[maps]
    const which = `card ${bird.number}, made up to have: ${maps}`
    expect(bird.maps, which).toBe(maps)
    await page.goto(`./card/${bird.number}`)
    loads++
    await expect(sheet(page).locator('.sheet')).toBeVisible()
    await expect.poll(() => mapsTold(told), { message: which, ...soon }).toEqual([member('view-bird-maps', maps)])
    await page.waitForTimeout(1500)
    expect(sorted(met(told)), which).toEqual(sorted(metBy(bird)))
    expect(partTold(told), which).toEqual([bird.part ? 'view-bird-part' : 'view-no-bird-part'])
  }
  expect(without.times(), 'the entries of the cards that are shown without their part, taken out of the site\'s script once for each page load')
    .toBe(without.needed * loads)
  expect(told.others, 'no other host was asked for anything').toEqual([])
  expect(told.controls()).toEqual([])
  await expectOnlyNames(told)
  await leave(told)
})

// The part about the bird can be shown in a language's own texts, and has then one mark at its head, the site's
// own, with a box that holds "Show the English text" and the button to the form for a better wording. No language
// of the site has such texts, so the language is made up (made-up-bird-texts.ts) and answered in German's place.
// The mark stands inside the part's element, whose one listener leaves it alone: the mark and the two buttons say
// the names the same controls of a card's texts have, by their own elements, because a name says the kind of
// control and not where it stands.
test.describe('the mark of a part about the bird that shows a machine\'s texts', () => {
  const FILES = 'trumpeter-swan'
  const SWAN: number = json('src/assets/data/master.json').find((card: { 'Scientific name': string }) => partFilesOf(card['Scientific name']) === FILES).id
  const NAMES = ['translation-note', 'translation-english', 'correction-link']
  let texts: MadeUp
  const made = () => texts ??= madeUpTexts([FILES])
  const part = (page: Page) => cardPage(page).locator('app-bird-side')
  const note = (page: Page) => part(page).locator('app-bird-texts-note')
  /** No request to the counter holds a word of the bird, of a text of the made-up language or of the form's address. */
  const nothingOfTheBird = (told: Counted) => {
    for (const count of told.counts)
      expect(decodeURIComponent(count.url.split('?')[1]), count.url).not.toMatch(/swan|trumpeter|cygnus|buccinator|issues|github|größer|птах|πουλί/i)
  }

  test('the mark, "Show the English text" and "Suggest a better translation" in its box each say the name the same control of a card\'s texts '
    + 'has, once, and nothing of the bird, of a text or of the form', async ({ browser, baseURL }) => {
    const told = await counted(browser, baseURL, { consent: 'denied' })
    const { page, context } = told
    await noTabs(page)
    await reads(context, LIVE, made(), undefined, false)
    await page.goto(`./card/${SWAN}?lang=${IN_PLACE_OF}`)
    await expect(part(page).locator('#sources')).toBeAttached()
    await expect(note(page).locator('.texts-mark')).toHaveCount(1)
    // The card's own texts are printed ones in the made-up language, so the page has no other mark of the kind: every name below is the part's.
    await expect(cardPage(page).locator('app-translation-note')).toHaveCount(0)
    await expect.poll(() => sinceLoad(told), soon).toContain(member('language-shown', IN_PLACE_OF))
    expect(pressed(told)).toEqual([])

    await note(page).locator('.texts-mark').click()
    await expect(note(page).locator('.texts-box')).toBeVisible()
    await expect.poll(() => pressed(told), soon).toEqual(NAMES.slice(0, 1))
    await note(page).locator('.texts-swap').click()
    await expect.poll(() => pressed(told), soon).toEqual(NAMES.slice(0, 2))
    // A press on the box's words says nothing, and neither does a second press of the button: a name leaves once for a page load.
    await note(page).locator('.texts-says p').first().click()
    await note(page).locator('.texts-swap').click()
    await note(page).locator('app-correction button').click()
    await expect.poll(() => pressed(told), soon).toEqual(NAMES)
    await page.waitForTimeout(1500)
    expect(pressed(told)).toEqual(NAMES)
    expect(which(told)).toEqual([])
    // The form was asked for once, by the page's own way of opening a tab, and nothing of its address is in any request to the counter.
    const asked = await tabs(page)
    expect(asked.length).toBe(1)
    expect(asked[0][0].startsWith(FORM_ADDRESS)).toBe(true)
    nothingOfTheBird(told)
    expect(told.others, 'no other host was asked for anything').toEqual([])
    await expectOnlyNames(told)
    await leave(told)
  })

  // Over Birdle the three say nothing: a card's own number is not sent there, and a mark that only some birds' pages
  // have would say something of the guessed bird. The game is played in the made-up language, which the visitor keeps.
  test('over Birdle the mark and the buttons of its box say nothing: a guessed bird\'s card says that a card was opened and no more', async ({ browser, baseURL }) => {
    const told = await counted(browser, baseURL, { consent: 'denied', more: ZONE })
    const { page, context } = told
    await noTabs(page)
    await reads(context, LIVE, made())
    await openDaily(page)
    await expect(page.locator('html')).toHaveAttribute('lang', IN_PLACE_OF)
    const guessed = wrongGuessThat(bird => bird.id === SWAN)
    await guess(page, guessed)
    await rows(page).getByRole('button', { name: `Open the card of ${guessed}`, exact: true }).click()
    await expect(cardPage(page).locator('h1')).toHaveText(guessed)
    await expect(part(page).locator('#sources')).toBeAttached()
    await expect(note(page).locator('.texts-mark')).toHaveCount(1)

    await note(page).locator('.texts-mark').click()
    await expect(note(page).locator('.texts-box')).toBeVisible()
    await note(page).locator('.texts-swap').click()
    await note(page).locator('app-correction button').click()
    await expect.poll(async () => (await tabs(page)).length).toBe(1)
    await page.waitForTimeout(2500)
    expect(pressed(told)).toEqual(['birdle-card'])
    expect(which(told)).toEqual([])
    expect(told.cards()).toEqual([])
    nothingOfTheBird(told)
    await expectOnlyNames(told)
    await leave(told)
  })
})

// Nothing of what a page meets is told before the page was in sight, and what it met until then
// is told once when it is first seen. And none of it is told where no visit is counted.
test.describe('what a page meets is told only where a visit is, and not before it', () => {
  test('a page that is not in sight says nothing of what it meets, and says it once when it is first seen', async ({ browser, baseURL }) => {
    const told = await counted(browser, baseURL, { views: VIEWS })
    const { page } = told
    // A tab opened in the background. The test browser has no such tab, so the page is told it is one.
    await told.context.addInitScript(() => {
      let hidden = true
      Object.defineProperty(Document.prototype, 'visibilityState', { get: () => hidden ? 'hidden' : 'visible' })
      Object.assign(window, { comeToFront: () => { hidden = false; document.dispatchEvent(new Event('visibilitychange')) } })
    })
    await told.context.route('**/assets/data/species/en.json', route => route.abort('connectionrefused'))
    await page.goto(`./card/${WHOLE.number}`)
    await expect(sheet(page).locator('.sheet')).toBeVisible()
    await page.evaluate(word => { setTimeout(() => { throw new Error(word) }) }, WORD)
    await page.waitForTimeout(3000)
    expect(told.arrived, 'counted while the page was not in sight').toEqual([])

    await page.evaluate(() => (window as never as { comeToFront(): void }).comeToFront())
    // The page's own three and, of what it met while nobody looked, as much as a page load says before a press: four in all.
    await expect.poll(() => met(told).length, soon).toBe(4)
    await page.waitForTimeout(2500)
    expect(sorted(met(told)).slice(0, 4).every(name => [...metBy(WHOLE), 'error-file-species', 'error-app'].includes(name))).toBe(true)
    expect(new Set(met(told)).size).toBe(4)
    expect(told.errors).toEqual([WORD])
    told.errors.length = 0
    await expectOnlyNames(told)
    await leave(told)
  })

  for (const shownAt of ['https://somebody.github.io/wingsearch/', 'http://localhost:4200/wingsearch/'])
    test(`under another name (${new URL(shownAt).host}): no request to the counter, whatever the page meets`, async ({ browser, baseURL }) => {
      const told = await counted(browser, baseURL, { shownAt, views: VIEWS })
      const { page } = told
      await told.context.route('**/assets/data/species/en.json', route => route.abort('connectionrefused'))
      await page.goto(`./card/${WHOLE.number}`)
      await expect(sheet(page).locator('.sheet')).toBeVisible()
      await page.evaluate(word => { setTimeout(() => { throw new Error(word) }) }, WORD)
      await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')))
      await page.goto(`./${WORD}`)
      await expect(tiles(page).first()).toBeVisible()
      await page.goto(`./?find=${WORD}${WORD}`)
      await page.waitForTimeout(2500)
      expect(told.arrived).toEqual([])
      told.errors.length = 0
      await leave(told)
    })

  test('inside a frame of another site: no request to the counter, whatever the framed page meets', async ({ browser, baseURL }) => {
    const frame = `<!doctype html><title>A page that frames the site</title><iframe src="${LIVE}card/${WHOLE.number}" style="width:900px;height:700px"></iframe>`
    const told = await counted(browser, baseURL, { views: VIEWS, pages: { 'https://frames.example/page': frame } })
    await told.context.route('**/assets/data/species/en.json', route => route.abort('connectionrefused'))
    await told.page.goto('https://frames.example/page')
    const inner = told.page.frameLocator('iframe')
    await expect(inner.getByRole('dialog').locator('.sheet')).toBeVisible()
    // An error that nothing caught, inside the frame, and the browser's word that the site was installed.
    const framed = told.page.frames().find(each => each.url().startsWith(LIVE))
    await framed.evaluate(word => { setTimeout(() => { throw new Error(word) }) }, WORD)
    await framed.evaluate(() => window.dispatchEvent(new Event('appinstalled')))
    await told.page.waitForTimeout(2500)
    expect(told.arrived, 'counted from a frame').toEqual([])
    expect(told.errors).toEqual([WORD])
    told.errors.length = 0
    await leave(told)
  })
})

// The rules question page, while the site has it (src/app/store/rules-page.ts): a question that
// has rested says that a question was asked and whether a ruling was close, and an example says
// that an example was pressed. Without the page, src/app/count-told.spec.ts holds both.
test('the rules question page: a question says whether a ruling was close, by one of two words, and an example that one was pressed; never the question', async ({ browser, baseURL }) => {
  test.skip(!RULES_PAGE, 'the site has no rules question page (src/app/store/rules-page.ts): src/app/count-told.spec.ts holds what its field and its examples say')
  const told = await counted(browser, baseURL)
  const { page } = told
  const finder = page.getByRole('dialog', { name: 'Rules questions' })
  const box = finder.getByRole('textbox', { name: 'Ask a rules question' })
  await page.goto('./rulings')
  await box.pressSequentially('Can the Bronzed Cowbird hold any eggs?')
  await expect.poll(() => [...pressed(told), ...which(told)], soon).toEqual(['rulings-asked', 'rulings-asked-found'])
  await page.goto('./rulings')
  await box.pressSequentially(`${WORD} ${WORD}`)
  await expect.poll(() => [...pressed(told), ...which(told)], soon).toEqual(['rulings-asked', 'rulings-asked-nothing'])
  await page.goto('./rulings')
  await finder.locator('.finder-examples button').first().click()
  await expect.poll(() => pressed(told), soon).toEqual(['rulings-example'])
  for (const count of told.counts) expect(decodeURIComponent(count.url.split('?')[1]), count.url).not.toMatch(new RegExp(`${WORD}|cowbird|eggs`, 'i'))
  await expectOnlyNames(told)
  await leave(told)
})

test('the tests of this file send every name of count-more.ts, every fixed name of what a page meets and every member of the three families beside them', () => {
  // The controls: every name of count-more.ts is a name of the list, and none is there twice.
  const controls = Object.values(MORE_CONTROLS).flat()
  expect(new Set(controls).size).toBe(controls.length)
  for (const name of [...controls, ...NOT_ON_THE_SITE]) expect(CONTROL_NAMES, name).toContain(name)
  // The families: those of count-more.ts are families of the list.
  for (const family of [...MORE_FAMILIES, ...FAMILIES_NOT_ON_THE_SITE]) expect(FAMILIES, family).toContain(family)
  // What a page meets: each fixed name is waited for by a test above, and so is each member of the three families.
  const here = [
    'list-empty', 'address-unknown', 'error-app', 'app-installed', 'visit-installed', 'view-plate', 'view-no-plate', 'view-fan-art',
  ]
  expect(sorted(here)).toEqual(sorted(STATE_NAMES))
  const members = [
    'first-visit-line-shown', 'first-visit-line-offered', 'view-bird-maps-both', 'view-bird-maps-range', 'view-bird-maps-sightings',
    'view-bird-maps-none', ...['language', 'bird-part', 'sightings', 'plates', 'fan-art', 'species', 'rulings', 'birdle'].map(kind => member('error-file', kind)),
  ]
  expect(sorted(members)).toEqual(sorted(MET_FAMILIES.flatMap(membersOf)))
})
