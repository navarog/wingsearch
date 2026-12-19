import { readFileSync } from 'node:fs'
import { Page } from '@playwright/test'
import { RULES_PAGE } from '../src/app/store/rules-page'
import { ANATOMIST, HABITATS, KINDS, ROWS, SETS, pickSets } from './controls-walk'
import { FAMILIES_NOT_ON_THE_SITE, MORE_FAMILIES } from './count-more'
import { Drawn, FAMILIES, VIEW_NAMES, cardOf, cardsOf, familyOf, isMet, isUse, member, membersOf, metBy } from './count-names'
import { COUNTER, Counted, VIEWS, VISITS, counted, kept, leave } from './count-stand-in'
import { ZONE, answerOf, birdNamed, cardsDoor, guess, openDaily, reveal, rows, wrongGuessThat } from './daily'
import { test, expect, openFilters, pickLanguage, searchBox, tiles, firstPage } from './fixtures'
import { FILTERS_BESIDE } from '../src/app/search/filters-beside'
import { tile } from './filter-controls'

// Which of the site's own things is used, as the count without cookies is told it
// (src/app/count.service.ts, src/app/count-families.ts): beside the fixed name of a control or of
// a screen a second name that says which one it was, a member of a family. The members come from
// the site's data: the foods of the search form's own query, the numbers of the cards, the codes
// of the languages, the sections of the part about the bird. A screen says its name when it is
// drawn, whether a press or an address opened it, and the language when its words are on the page:
// the two things that are counted without a press.
//
// Every test shows the build under the site's published name, where alone anything is counted,
// with the counter answered by a stand-in (count-stand-in.ts). Nothing leaves the machine. Every
// test ends with `leave()`, which also fails on a name of use that was sent twice after one page
// load, with a field beside it, or to another address than the visits address.
//
// What is held here: every screen by a press and by an address, without a views address and with
// one, at both sizes; every button of every row of the filter panel by its own
// name; a sample of the bonus cards and of the cards of each kind by their numbers (every card's
// name is made and sent in count.service.spec.ts); every section of the part about the bird;
// what a typed search came to; every language; that a card opened over Birdle tells nothing, and
// that a card reached from Birdle by a link in such a card, in the same tab or in a tab of its
// own, is counted by its kind and never by its number; and that fifty cards in a hurry leave four
// requests a second, with the cards' own names giving way, behind the views of the cards where a
// views address is set.
// count-controls.spec.ts holds the controls' fixed names and what is never in a name.

const visit = `${VISITS} p=/`
const WORD = 'zzyzxq'

const json = (file: string) => JSON.parse(readFileSync(file, 'utf8'))
type Row = { id: number, 'Common name'?: string, 'Bonus card'?: string, 'Scientific name'?: string, rulings?: { text: string }[] }
const BIRDS: Row[] = json('src/assets/data/master.json')
const BONUS: Row[] = json('src/assets/data/bonus.json')

/**
 * The names of use that were sent since the last page load, sorted: names that leave in one moment can arrive either way round.
 * What a page met without a press (a plate on a bird's page, its maps, a file that did not arrive) is a list of its own,
 * `told.met()`, which count-met.spec.ts holds: these are the controls, the screens, which one it was and the language, as
 * they were before a page said what it met.
 */
const sinceVisit = (told: Counted) => {
  const all = told.arrived.map(address => new URL(address).searchParams.get('p'))
  return all.slice(all.lastIndexOf('/') + 1).filter(name => isUse(name) && !isMet(name)).sort()
}
/** The names a card's page says the first time it is drawn: its kind, whether it ends with the part about the bird, and the card's own. */
const pageOf = (card: Drawn) => [
  `view-card-${card.kind}`, ...(card.kind === 'bonus' ? [] : [card.part ? 'view-bird-part' : 'view-no-bird-part']), own(card),
]
const own = (card: Drawn) => member(`view-card-${card.kind}`, card.number)
const cardAt = (page: Page) => cardOf(Number(/\/card\/(\d+)/.exec(page.url())[1]))
const sorted = (names: string[]) => [...names].sort()
/**
 * What a test that opens the filters is told for it: the name of the press that opened them, in a window
 * where they are closed when the page opens, and nothing where they stand beside the list from the start.
 */
const opened = (page: Page) => (page.viewportSize()?.width ?? 0) < FILTERS_BESIDE ? ['filters-opened'] : []
/** Names leave four a second, so the last of a batch can follow some seconds later. */
const soon = { timeout: 15_000, intervals: [200] }

/** Every request to the counter is a POST with the fields `p`, `e` and the mark of a test's browser, or a path; and only a view by kind is at the views address. */
async function expectOnlyNames(told: Counted) {
  // A request is in `arrived` the moment it comes and in `counts` once its headers are read: the newest may be between the two.
  // Both lists are read at every look: a request can still arrive while this waits, and a number of
  // requests that was read once when the wait began could then never be met.
  await expect.poll(() => told.arrived.length - told.counts.length, { message: 'every request that arrived has been read' }).toBe(0)
  for (const count of told.counts) {
    expect(count.method).toBe('POST')
    expect(count.body).toBeNull()
    expect(Object.keys(count.headers)).not.toContain('cookie')
    expect(Object.keys(count.headers)).not.toContain('referer')
    expect(Object.keys(count.fields).filter(name => !['p', 'r', 'e', 'b'].includes(name)), `fields of ${count.url}`).toEqual([])
    if (count.to !== VISITS) expect(count.fields.p, count.url).toMatch(/^wingsearch-view-(list|card|rulings|birdle)$/)
    if (isUse(count.fields.p)) expect(count.fields, count.url).toEqual({ p: count.fields.p, e: 'true', b: '153' })
  }
}

const closeCard = async (page: Page) => {
  await page.getByRole('dialog').getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

// Each of these is tried without a views address and with one set, where nothing of all this goes there.
for (const [views, where] of [['', 'without a views address'], [VIEWS, 'with a views address']]) {
  const visitor = (browser: Parameters<typeof counted>[0], baseURL: string, more = {}) => counted(browser, baseURL, { views, more })

  test.describe(where, () => {
    test(`a screen says its name the first time it is drawn after a page load: the list${RULES_PAGE ? ', a card\'s page and the rules question page' : ' and a card\'s page'}, opened by a press`,
      async ({ browser, baseURL }) => {
        const told = await visitor(browser, baseURL)
        const { page } = told
        await page.goto('./')
        await expect(tiles(page)).toHaveCount(firstPage(page))
        const expected = ['language-shown-en', 'view-list']
        await expect.poll(() => sinceVisit(told), soon).toEqual(sorted(expected))

        // Two tiles of birds, and the first once more: the kind of card once, each card once.
        const cards: Drawn[] = []
        for (const tile of [0, 1, 0]) {
          await tiles(page).nth(tile).click()
          await expect(page.getByRole('dialog')).toBeVisible()
          // The address is read once it is the card's: a press is not drawn inside its click.
          await expect(page).toHaveURL(/\/card\/\d+/)
          cards.push(cardAt(page))
          await closeCard(page)
        }
        expect(cards[2]).toEqual(cards[0])
        expected.push('card-opened-bird', ...new Set([...pageOf(cards[0]), ...pageOf(cards[1])]))
        await expect.poll(() => sinceVisit(told), soon).toEqual(sorted(expected))
        expect(told.cards()).toEqual([own(cards[0]), own(cards[1])])

        // The rules question page, by its link: only while the site has that page (src/app/store/rules-page.ts).
        if (RULES_PAGE) {
          await page.getByRole('link', { name: /Rules question\?/ }).click()
          const finder = page.getByRole('dialog', { name: 'Rules questions' })
          await expect(finder).toBeVisible()
          expected.push('rules-link', 'view-rulings')
          await expect.poll(() => sinceVisit(told), soon).toEqual(sorted(expected))
          await finder.getByRole('button', { name: 'Close', exact: true }).click()
          await expect(finder).toHaveCount(0)
        }

        // Birdle is no screen of the count's: its own line is that count. And the list, which is drawn again, says nothing again.
        await page.getByRole('link', { name: 'Birdle Guess today\'s bird Play', exact: true }).click()
        await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
        await page.locator('app-daily-help dialog').getByRole('button', { name: 'Start guessing' }).click()
        await cardsDoor(page).click()
        await expect(tiles(page).first()).toBeVisible()
        // The link to Birdle, and the way back from it, which has a name of its own (count-met.spec.ts).
        expected.push('birdle-link', 'birdle-to-list')
        await expect.poll(() => told.plain().filter(count => count.startsWith(VISITS)), soon).toEqual([visit, `${VISITS} p=/birdle`])
        await page.waitForTimeout(1500)
        expect(sinceVisit(told)).toEqual(sorted(expected))
        expect(told.views().filter(name => !/bird-part$/.test(name))).toEqual(['view-list', 'view-card-bird', ...(RULES_PAGE ? ['view-rulings'] : [])])
        for (const name of told.views()) expect(VIEW_NAMES).toContain(name)
        await expectOnlyNames(told)
        // No cookie comes of it.
        expect((await kept(told)).cookies, 'cookies').toEqual([])
        await leave(told)
      })

    // Two tests, the loop around the test: a load with its names takes about a second and a half,
    // and as one test the thirteen addresses took 20 to 22 s of the 30 s every test has (10 and 11
    // Dec 2026, on a busy machine).
    type Load = [string, string[], string]
    const of = (kind: Drawn['kind'], part: boolean) => cardsOf(kind).find(card => card.part === part)
    const ADDRESSES: [string, number, () => Load[]][] = [
      // A bird and a hummingbird without the part are among the kinds only while the data has such a card: more cards
      // have the part with every batch of pages, and a kind that no card is left of has no address to open.
      ['the list, every kind of card, and a card\'s address with a view', 5 + [of('bird', false), of('hummingbird', false)].filter(Boolean).length, () => [
        ['./', ['view-list'], 'the list'],
        ...[of('bird', true), of('bird', false), of('hummingbird', true), of('hummingbird', false), of('bonus', false)].filter(Boolean)
          .map((card): Load =>
            [`./card/${card.number}`, pageOf(card), `the ${card.kind} card ${card.number}, ${card.part ? 'with' : 'without'} the part about the bird`]),
        // A card's address with a view after it: the card, and nothing of the view.
        [`./card/${of('bird', true).number}?find=heron&food=fish&nest=bowl&lang=en#range`, pageOf(of('bird', true)), 'a card\'s address with a view'],
      ]],
      ['the rules question page, Birdle, and an address that names no card', 6, () => [
        // The page's screen while the site has the page (src/app/store/rules-page.ts), and the list's otherwise.
        ['./rulings', [RULES_PAGE ? 'view-rulings' : 'view-list'], 'the address of the rules question page'],
        ['./rulings?ask=cowbird%20egg', [RULES_PAGE ? 'view-rulings' : 'view-list'], 'the address of the rules question page with a question'],
        // Birdle has its own line, and no name of a screen.
        ['./birdle', [], 'Birdle'],
        // An address that names no card, and one the site has no page for: the list, which is what the app shows there.
        ['./card/99999', ['view-list'], 'a card\'s address with a number no card has'],
        [`./card/${WORD}`, ['view-list'], 'a card\'s address with a word for a number'],
        [`./${WORD}`, ['view-list'], 'an address the site has no page for'],
      ]],
    ]
    for (const [which, many, addresses] of ADDRESSES)
      test(`a screen that an address opens says its name as one that a press opens: ${which}`, async ({ browser, baseURL }) => {
        const told = await visitor(browser, baseURL)
        const { page } = told
        const loads = addresses()
        expect(loads.length, 'every address of this test, with every kind of card the data has').toBe(many)
        for (const [address, names, what] of loads) {
          await page.goto(address)
          await page.waitForLoadState('load')
          await expect.poll(() => sinceVisit(told), { message: what, ...soon }).toEqual(sorted(['language-shown-en', ...names]))
        }
        await page.waitForTimeout(1500)
        // No control was pressed and no filter was used: nothing but the screens, the cards and the language.
        expect(told.controls()).toEqual([])
        expect(told.members()).toEqual([])
        // The page of a bird says which maps it has by one of four fixed words, and `range` is one of them: that name is
        // read past here, where the word stands for the fragment of an address.
        const everything = told.counts.map(count => decodeURIComponent(count.url)).join(' ').replaceAll('p=view-bird-maps-range&', 'p=&')
        expect(everything).not.toMatch(new RegExp(`${WORD}|heron|fish|bowl|range|cowbird|99999`))
        await expectOnlyNames(told)
        await leave(told)
      })

    // The site has no rules question page (src/app/store/rules-page.ts): nothing leads to it, and
    // its old address shows the list at the list's own address. The two names that are the page's,
    // `rules-link` and `view-rulings`, stay in the service's lists and nothing sends them. These
    // tests hold that state. While the site has the page they are skipped, and the tests of its
    // link and of its screen run instead.
    test.describe('without the rules question page', () => {
      test.skip(RULES_PAGE, 'the site has the rules question page: the tests of its link and of its screen run instead')
      const names = (told: Counted) => told.arrived.map(address => new URL(address).searchParams.get('p'))

      test('no press says the name of its link: the band has no door for it, its doors are "Cards" and Birdle, and a press on Birdle\'s says that link\'s name',
        async ({ browser, baseURL }) => {
          const told = await visitor(browser, baseURL)
          const { page } = told
          await page.goto('./')
          await expect(tiles(page)).toHaveCount(firstPage(page))
          await expect.poll(() => sinceVisit(told), soon).toEqual(sorted(['language-shown-en', 'view-list']))
          // Nothing of the page's link is drawn, and no element of the page is one that says its name.
          await expect(page.locator('app-ruling-finder-link, a.finder-link, [appcount="rules-link"]')).toHaveCount(0)
          const doors = page.locator('app-site-band nav.doors a')
          await expect(doors).toHaveCount(2)
          await expect(doors.first()).toHaveText('Cards')
          // The one door that leads away from the cards, pressed: one press, and one name.
          await doors.last().click()
          await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
          await expect.poll(told.controls, soon).toEqual(['birdle-link'])
          await page.waitForTimeout(1500)
          expect(told.controls()).toEqual(['birdle-link'])
          expect(told.views()).toEqual(['view-list'])
          expect(names(told)).not.toContain('rules-link')
          expect(names(told).filter(name => /rulings/.test(name)), 'no name of the page, at either address').toEqual([])
          await expectOnlyNames(told)
          await leave(told)
        })

      for (const [address, what] of [['./rulings', 'without a question'], [`./rulings?ask=${WORD}%20cowbird%20egg`, 'with a question']] as const)
        test(`the page's old address, ${what}, is counted as the list: the visit, the language and the list's name, never the page's, and no word of the address`,
          async ({ browser, baseURL }) => {
            const told = await visitor(browser, baseURL)
            const { page } = told
            await page.goto(address)
            await expect(tiles(page)).toHaveCount(firstPage(page))
            await expect(page.getByRole('dialog')).toHaveCount(0)
            // The list's own address takes the entry's place: no question is left in it.
            await expect.poll(() => new URL(page.url()).pathname + new URL(page.url()).search).toBe('/wingsearch/')
            const loaded = sorted(['language-shown-en', 'view-list'])
            await expect.poll(() => sinceVisit(told), soon).toEqual(loaded)
            await page.waitForTimeout(1500)
            expect(sinceVisit(told)).toEqual(loaded)
            // Beside them the visit, and with a views address one view of the list: of the kind of page, the list's too.
            expect(told.plain()).toEqual(views ? [visit, `${VIEWS} p=wingsearch-view-list e=true`] : [visit])
            expect(names(told)).not.toContain('rules-link')
            expect(names(told).filter(name => /rulings/.test(name)), 'no name of the page, at either address').toEqual([])
            // No word of the question and nothing of the address is in any request to the counter.
            const counter = told.counts.map(count => decodeURIComponent(count.url) + ' ' + JSON.stringify(count.headers)).join(' ')
            expect(counter).not.toMatch(new RegExp(`${WORD}|cowbird|ask=|rulings`))
            await expectOnlyNames(told)
            await leave(told)
          })
    })

    // Two tests, so that neither waits half a minute for its names: the 39 tiles are 39 names, and four leave a second.
    const PANEL_ROWS = ['filter-power', 'filter-food', 'filter-nest', 'filter-beak', 'filter-packs']
    for (const half of [PANEL_ROWS.slice(0, 3), [...PANEL_ROWS.slice(3), 'filter-card-kinds', 'filter-habitats', 'filter-expansions']])
      test(`every button of a row of the filter panel says which one it is, by the name the search form's own query has for it: ${half.join(', ')}`,
        async ({ browser, baseURL }) => {
          const told = await visitor(browser, baseURL)
          const { page } = told
          await page.goto('./')
          await expect(tiles(page)).toHaveCount(firstPage(page))
          await openFilters(page)

          const which: string[] = []
          // Row by row, so that no more wait for their turn than may: which one it was leaves after the rows' names.
          const pressed = (names: string[]) => {
            which.push(...names)
            return expect.poll(told.members, { message: `after ${names[0]} and the rest of its row`, ...soon }).toEqual(which)
          }
          for (const [row, buttons] of ROWS.filter(([row]) => half.includes(row))) {
            for (const [name] of buttons) await tile(page, name).click()
            await pressed(buttons.map(([, value]) => member(row, value)))
          }
          if (half.includes('filter-card-kinds')) {
            for (const [name] of KINDS) await tile(page, name).click()
            await pressed(KINDS.map(([, value]) => member('filter-card-kinds', value)))
            for (const habitat of HABITATS) await tile(page, `${habitat} birds`).click()
            await pressed(HABITATS.map(habitat => member('filter-habitats', habitat)))
            await pickSets(page, SETS.map(([name]) => name))
            await pressed(SETS.map(([, value]) => member('filter-expansions', value)))
          }

          // That is every member of these families, as the site's data has them.
          expect(sorted(which)).toEqual(sorted(half.flatMap(membersOf)))
          // A button that is pressed again says nothing again, in either of the states it goes on to.
          const again = ROWS.find(([row]) => half.includes(row))[1][0][0]
          for (const _press of [1, 2]) await tile(page, again).click()
          await page.waitForTimeout(1500)
          expect(told.members()).toEqual(which)
          expect(told.controls()).toEqual([...opened(page), ...half])
          await expectOnlyNames(told)
          await leave(told)
        })

    test('the part about the bird: every name of its row says which section it leads to, and a small "i" which section it stands in', async ({ browser, baseURL }) => {
      const told = await visitor(browser, baseURL)
      const { page } = told
      await page.goto(`./card/${FULL.number}`)
      const part = page.locator('app-bird-side')
      await expect(part.locator('nav.sx-jump a').first()).toBeAttached()
      await expect(page.getByRole('dialog').locator('.card-page')).not.toHaveClass(/arriving/)

      // The row of names: each link, in its order.
      const which: string[] = []
      const links = part.locator('nav.sx-jump a')
      const leads = await links.evaluateAll(all => all.map(link => new URL((link as HTMLAnchorElement).href).hash.slice(1)))
      expect(leads.map(section => member('bird-part-jump', section))).toEqual(membersOf('bird-part-jump'))
      for (const [at, section] of leads.entries()) {
        await links.nth(at).click()
        which.push(member('bird-part-jump', section))
        if (at % 5 === 4) await expect.poll(told.members, soon).toEqual(which)
      }

      // A small "i" of each section, the sources among them, each with its box closed again.
      // It is the first one the page shows. A bird can have a map of recorded sightings, and its
      // page then opens the frame of the two maps with the sightings: the small "i" of the range
      // map, which are the first of the Range section, are not drawn until the frame is turned.
      // This test does not turn it: a turn is told to the count, and count-controls.spec.ts holds it.
      const sections = await part.locator('section[id]').evaluateAll(all => all.map(section => section.id))
      expect(sections.map(section => member('bird-part-box', section))).toEqual(membersOf('bird-part-box'))
      for (const [at, section] of sections.entries()) {
        const i = part.locator(`section[id="${section}"] button[popovertarget]:not([popovertargetaction="hide"]):visible`).first()
        await i.scrollIntoViewIfNeeded()
        await i.click()
        const box = part.locator(`[id="${await i.getAttribute('popovertarget')}"]`)
        await expect(box).toBeVisible()
        await box.locator('button[popovertargetaction="hide"]').click()
        await expect(box).toBeHidden()
        which.push(member('bird-part-box', section))
        if (at % 5 === 4 || at === sections.length - 1) await expect.poll(told.members, soon).toEqual(which)
      }
      // A second "i" of a section, and a name of the row again: nothing more.
      await part.locator('section[id="size"] button[popovertarget]:not([popovertargetaction="hide"])').first().click()
      await page.keyboard.press('Escape')
      await links.nth(2).click()
      await page.waitForTimeout(1500)
      expect(told.members()).toEqual(which)
      expect(told.controls()).toEqual(['bird-part-jump', 'bird-part-box'])
      await expectOnlyNames(told)
      await leave(told)
    })

    test('a typed search says what it came to once the typing rests: cards the text found, the closest names, a sentence, or nothing', async ({ browser, baseURL }) => {
      // About ten seconds of this test are waits of its own: four searches that each rest for a
      // second, and three waits of a second and a half for what must not be told. With them it
      // took 16 to 19 s, and once 23 s (10 and 11 Dec 2026, on a busy machine).
      test.setTimeout(60_000)
      const told = await visitor(browser, baseURL)
      const { page } = told
      // A search that the address brings is no use of the search field, and says nothing.
      await page.goto('./?find=heron')
      await expect(searchBox(page)).toHaveValue('heron')
      await page.waitForTimeout(1500)
      expect(told.controls()).toEqual([])
      expect(told.members()).toEqual([])

      const which: string[] = []
      const typed = async (text: string, kind: string, shows: () => Promise<unknown>) => {
        await searchBox(page).fill('')
        await searchBox(page).pressSequentially(text, { delay: 20 })
        await shows()
        which.push(member('search-typed', kind))
        await expect.poll(told.members, { message: `"${text}" is a search that came to ${kind}`, ...soon }).toEqual(which)
      }
      await typed('osprey', 'text', () => expect(tiles(page)).toHaveCount(1))
      await typed('ospray', 'names', () => expect(page.locator('.suggestion-note')).toContainText('closest names'))
      await typed('cheap wetland birds that tuck cards', 'sentence', () => expect(page.locator('app-understood button').first()).toBeVisible())
      await typed(`${WORD}${WORD}`, 'nothing', () => expect(tiles(page)).toHaveCount(0))
      expect(sorted(which)).toEqual(sorted(membersOf('search-typed')))

      // Each kind once for a page load; and a box that is emptied is no search.
      await searchBox(page).fill('heron')
      await page.waitForTimeout(1500)
      await searchBox(page).fill('')
      await page.waitForTimeout(1500)
      expect(told.members()).toEqual(which)
      expect(told.controls()).toEqual(['search-typed'])
      // No word that was typed is in any request.
      const everything = told.counts.map(count => decodeURIComponent(count.url) + JSON.stringify(count.headers)).join(' ')
      expect(everything).not.toMatch(new RegExp(`${WORD}|osprey|ospray|heron|cheap|wetland|tuck`, 'i'))
      await expectOnlyNames(told)
      await leave(told)
    })

    // The second the typing has to rest is what keeps this count one of searches: told at every
    // letter, a word half typed is a search of its own. The beginnings of "ospray" find cards by
    // their text and the whole word finds none, so a count that did not wait would say "text".
    // The page's clock is the test's: a pause is as long as the test says, however busy the
    // machine is.
    test('a typed search is told a second after the last letter and not before: a word half typed is not told, and each letter starts the second again', async ({ browser, baseURL }) => {
      const told = await visitor(browser, baseURL)
      const { page } = told
      await page.clock.install()
      await page.goto('./')
      await expect(tiles(page)).toHaveCount(firstPage(page))
      await expect.poll(() => sinceVisit(told), soon).toEqual(sorted(['language-shown-en', 'view-list']))
      await page.clock.pauseAt(Date.now() + 60_000)
      /** What has arrived once the requests that left have had time to. */
      const members = async () => {
        await page.waitForTimeout(300)
        return told.members()
      }

      // The keyboard goes to the field without a press: a press waits for the page to draw, and a held clock draws nothing.
      await searchBox(page).focus()
      for (const letter of 'ospra') {
        await page.keyboard.press(letter)
        await page.clock.runFor(900)
      }
      // Five letters, each nine tenths of a second after the one before: that something was typed, and not yet what it came to.
      expect(await members()).toEqual([])
      await page.keyboard.press('y')
      await page.clock.runFor(900)
      await expect(page.locator('.suggestion-note')).toContainText('closest names')
      expect(await members()).toEqual([])
      // Two tenths more, and the last letter is over a second old.
      await page.clock.runFor(200)
      await expect.poll(told.members, soon).toEqual([member('search-typed', 'names')])
      await page.clock.resume()
      await page.waitForTimeout(1500)
      expect(told.members()).toEqual([member('search-typed', 'names')])
      expect(told.controls()).toEqual(['search-typed'])
      await expectOnlyNames(told)
      await leave(told)
    })

    test('the language the site is shown in is told by its code: English at the start, and another once a visitor has picked it', async ({ browser, baseURL }) => {
      const told = await visitor(browser, baseURL)
      const { page } = told
      await page.goto('./')
      await expect(tiles(page)).toHaveCount(firstPage(page))
      await expect.poll(told.languages, soon).toEqual(['language-shown-en'])

      const pick = async (name: string, code: string) => {
        await pickLanguage(page, name)
        await expect(page.locator('html')).toHaveAttribute('lang', code)
      }
      await pick('Deutsch', 'de')
      await expect.poll(told.languages, soon).toEqual(['language-shown-en', 'language-shown-de'])
      // English again, and German again: each was told for this page load.
      await pick('English', 'en')
      await pick('Deutsch', 'de')
      await pick('Français', 'fr')
      await expect.poll(told.languages, soon).toEqual(['language-shown-en', 'language-shown-de', 'language-shown-fr'])
      await page.waitForTimeout(1500)
      expect(told.languages()).toEqual(['language-shown-en', 'language-shown-de', 'language-shown-fr'])
      // The picker stands among the filters. Where they are not open as the page opens they were shown for each
      // pick and hidden after it, and the picker was opened four times: each of those names once. What was
      // picked in the picker is told by the language that is then shown, and since a pick has a name of its
      // own (count-met.spec.ts) by that name and by which language it was, each language once.
      expect(told.controls()).toEqual([...opened(page), 'language-opened', 'language-picked', ...(opened(page).length ? ['filters-hidden'] : [])])
      expect(told.members()).toEqual(['language-picked-de', 'language-picked-en', 'language-picked-fr'])

      // A page loaded again is shown in the language that was picked last: a cookie keeps it.
      // It is told once its words are there, and English is not.
      await page.reload()
      await expect(tiles(page)).toHaveCount(firstPage(page))
      await expect(page.locator('html')).toHaveAttribute('lang', 'fr')
      await expect.poll(() => sinceVisit(told), soon).toEqual(sorted(['language-shown-fr', 'view-list']))
      await page.waitForTimeout(1500)
      expect(sinceVisit(told)).toEqual(sorted(['language-shown-fr', 'view-list']))
      await expectOnlyNames(told)
      await leave(told)
    })
  })
}

/** A bird whose part has all its sections, each with a small "i": the first the data has. */
const FULL: Drawn = (() => {
  const sides: Record<string, string> = json('src/assets/data/bird-side/index.json').birds
  const boxed = /<button[^>]*popovertarget="[^"]*"(?![^>]*popovertargetaction="hide")/
  for (const bird of BIRDS) {
    const file = sides[bird['Scientific name']]
    if (!file) continue
    const sections = (json(`src/assets/data/bird-side/${file}.json`).part as string).split(/(?=<section[^>]*\bid=")/).filter(piece => piece.startsWith('<section'))
    if (sections.length === membersOf('bird-part-box').length && sections.every(section => boxed.test(section))) return cardOf(bird.id)
  }
  throw new Error('no bird of the data has a part with a small "i" in every section: the test of the part\'s sections needs another way')
})()

test.describe('by its number', () => {
  test('a bonus card that is picked as a filter says which, by its number: a sample of the list, and each once', async ({ browser, baseURL }) => {
    const told = await counted(browser, baseURL)
    const { page } = told
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await openFilters(page)
    const field = page.getByRole('combobox', { name: 'Search birds by applicable bonus cards' })
    // Every tenth bonus card of the data, and the last, of those the field's list shows by a name of plain words that no other card has.
    const plain = BONUS.filter(card => !card['Bonus card'].includes('[')
      && BONUS.filter(other => other['Bonus card'].includes(card['Bonus card'])).length === 1)
    const sample = plain.filter((_card, at) => at % 10 === 0 || at === plain.length - 1)
    expect(sample.length).toBeGreaterThanOrEqual(5)
    const which: string[] = []
    for (const [at, card] of sample.entries()) {
      // The keyboard is put on the field, not a press: on a phone the chips of the cards picked before lie where a press would land.
      await field.focus()
      await field.fill(card['Bonus card'])
      await page.locator('mat-option.bonus-card-option', { hasText: card['Bonus card'] }).first().click()
      await expect(page.locator('mat-chip-row')).toHaveCount(at + 1)
      which.push(member('bonus-filter', card.id))
      if (at % 4 === 3 || at === sample.length - 1) await expect.poll(told.members, soon).toEqual(which)
    }
    await page.waitForTimeout(1500)
    expect(told.members()).toEqual(which)
    expect(told.controls()).toEqual([...opened(page), 'bonus-filter'])
    // No card's name, and nothing that was typed into the field.
    const everything = told.counts.map(count => decodeURIComponent(count.url)).join(' ')
    for (const card of sample) expect(everything.toLowerCase()).not.toContain(card['Bonus card'].toLowerCase())
    await expectOnlyNames(told)
    await leave(told)
  })

  test('a card\'s page says which card, by the card\'s number: the first and the last card of each kind and some between, through the router', async ({ browser, baseURL }) => {
    const told = await counted(browser, baseURL)
    const { page } = told
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(firstPage(page))
    const some = (kind: Drawn['kind']) => {
      const all = cardsOf(kind)
      return [all[0], all[Math.floor(all.length / 3)], all[Math.floor(2 * all.length / 3)], all[all.length - 1]]
    }
    const sample = [...some('bird'), ...some('hummingbird'), ...some('bonus')]
    const names = ['language-shown-en', 'view-list']
    for (const [at, card] of sample.entries()) {
      // As the router goes to a card that a link names: the address, and the browser's word that it moved.
      await page.evaluate(number => {
        history.pushState(null, '', `/wingsearch/card/${number}`)
        window.dispatchEvent(new PopStateEvent('popstate'))
      }, card.number)
      await expect(page).toHaveURL(new RegExp(`/card/${card.number}$`))
      names.push(...pageOf(card))
      if (at % 2) await expect.poll(() => sinceVisit(told), { message: `the card ${card.number}`, ...soon }).toEqual(sorted([...new Set(names)]))
    }
    // The same cards once more: nothing more.
    for (const card of sample.slice(0, 4))
      await page.evaluate(number => {
        history.pushState(null, '', `/wingsearch/card/${number}`)
        window.dispatchEvent(new PopStateEvent('popstate'))
      }, card.number)
    await page.waitForTimeout(1500)
    expect(told.cards()).toEqual(sample.map(own))
    expect(sinceVisit(told)).toEqual(sorted([...new Set(names)]))
    // A digit stands in a card's own name and nowhere else.
    for (const name of told.uses()) expect(name.replace(/^(view-card-[a-z]+)-[1-9][0-9]*$/, '$1'), name).not.toMatch(/[0-9]/)
    await expectOnlyNames(told)
    await leave(told)
  })
})

test.describe('the language', () => {
  test.skip(({ isMobile }) => isMobile, 'what is sent does not depend on the window: the desktop project')
  const codes: string[] = json('i18n/languages.json').map((language: { code: string }) => language.code)

  test('a link that names a language is told by that language, once its words are on the page, and never by English first: every language of the list', async ({ browser, baseURL }) => {
    // A load of the list for each language: about twenty seconds for twelve of them, and more on a machine that is busy.
    test.setTimeout(20_000 + codes.length * 4_000)
    const told = await counted(browser, baseURL)
    const { page } = told
    expect(codes.map(code => member('language-shown', code))).toEqual(membersOf('language-shown'))
    for (const code of codes) {
      await page.goto(`./?lang=${code}`)
      await expect(page.locator('html')).toHaveAttribute('lang', code)
      await expect.poll(() => sinceVisit(told), { message: code, ...soon }).toEqual(sorted([member('language-shown', code), 'view-list']))
    }
    await page.waitForTimeout(1500)
    expect(told.languages()).toEqual(codes.map(code => member('language-shown', code)))
    await expectOnlyNames(told)
    await leave(told)
  })

  // A test of its own: with the twelve loads of the list before it, the fifteen were over the half
  // minute a test has on a machine that is busy.
  test('a link with a code a language had before is told by the code of today, and a word that names no language by English', async ({ browser, baseURL }) => {
    const told = await counted(browser, baseURL)
    const { page } = told
    // The codes two languages had before are read from a link, and are told by the code of today.
    for (const [old, code] of [['jp', 'ja'], ['dk', 'da']]) {
      await page.goto(`./?lang=${old}`)
      await expect(page.locator('html')).toHaveAttribute('lang', code)
      await expect.poll(() => sinceVisit(told), { message: old, ...soon }).toEqual(sorted([`language-shown-${code}`, 'view-list']))
    }
    // A word that names no language is none: the page is English, and says so.
    await page.goto(`./?lang=${WORD}`)
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await expect.poll(() => sinceVisit(told), soon).toEqual(sorted(['language-shown-en', 'view-list']))
    await page.waitForTimeout(1500)
    expect(told.languages()).toEqual(['ja', 'da', 'en'].map(code => `language-shown-${code}`))
    expect(told.counts.map(count => decodeURIComponent(count.url)).join(' ')).not.toMatch(new RegExp(`${WORD}|-jp|-dk`))
    await expectOnlyNames(told)
    await leave(told)
  })

  test('a language whose file cannot be fetched is not told, and neither is the English the page then stays in', async ({ browser, baseURL }) => {
    const told = await counted(browser, baseURL, { consent: 'denied' })
    const { page } = told
    await told.context.route('**/assets/data/i18n/tr.json', route => route.abort('connectionrefused'))
    await page.goto('./?lang=tr')
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await page.waitForTimeout(2500)
    expect(sinceVisit(told)).toEqual(['view-list'])
    // What is told is that a file of that kind did not arrive: one fixed name, with nothing of the language or of the file's address.
    expect(told.met()).toEqual(['error-file-language'])
    // A language the visitor then picks, whose file arrives, is told.
    await pickLanguage(page, 'Polski')
    await expect(page.locator('html')).toHaveAttribute('lang', 'pl')
    await expect.poll(told.languages, soon).toEqual(['language-shown-pl'])
    await leave(told)
  })
})

// A card that is opened over Birdle is not opened by an address: the router does not move, and
// the count is told nothing of it. So no name says which bird a player guessed, or which bird the
// day's is: Birdle's own line and the names of a game are what they were.
test.describe('Birdle', () => {
  test.skip(({ isMobile }) => isMobile, 'what is sent does not depend on the window: the desktop project')
  const opened = `${VISITS} p=/birdle`
  const tried = (number: number, solved = false) => `${VISITS} p=birdle-try-${number}-${solved ? 'successful' : 'unsuccessful'} e=true`
  const cardPage = (page: Page) => page.locator('.card-page-panel')
  /** The page of the card that is open over the puzzle, which the puzzle opens itself: its dialog has an id of its own. */
  const puzzleCard = (page: Page) => page.locator('.card-page-panel:has(#birdle-card)')
  /** Every card that is open, a bird's page or a bonus card's dialog, whoever opened it. */
  const openCards = (page: Page) => page.locator('.card-detail-panel')
  const ANSWER = answerOf()
  const NAME = ANSWER['Common name']
  /** A bird to guess wrong with whose page has a ruling that links to another card. */
  const linked = (bird: Row) => (bird.rulings ?? []).some(ruling => [...ruling.text.matchAll(/applink="\/card\/(\d+)"/g)]
    .some(([, to]) => Number(to) !== bird.id && Number(to) !== ANSWER.id))
  const WRONG = wrongGuessThat(bird => linked(bird as Row))
  /** A bird to guess wrong whose own page has a ruling that links to the bird itself: 162 birds have one. */
  const ITSELF = wrongGuessThat(bird => ((bird as Row).rulings ?? []).some(ruling => ruling.text.includes(`applink="/card/${(bird as Row).id}"`)))
  /** A bird to guess wrong whose page ends with the part about the bird, whose row of names are links to the card's own address. */
  const WITH_PART = wrongGuessThat(bird => cardOf((bird as Row).id).part)

  test('a game played to its end, with the card of a guessed bird and the card of the reveal opened: Birdle\'s line and the game\'s names as they were, and no card', async ({ browser, baseURL }) => {
    const told = await counted(browser, baseURL, { more: ZONE })
    const { page } = told
    const guessed = birdNamed(WRONG)
    await openDaily(page)
    await guess(page, WRONG)

    // The card of the guessed bird, from its row's button, and closed again.
    await rows(page).getByRole('button', { name: `Open the card of ${WRONG}`, exact: true }).click()
    await expect(cardPage(page).locator('h1')).toHaveText(WRONG)
    await expect(page).toHaveURL(/\/birdle$/)
    await cardPage(page).getByRole('button', { name: 'Back', exact: true }).click()
    await expect(cardPage(page)).toHaveCount(0)

    await guess(page, NAME)
    await expect(reveal(page).locator('.result')).toHaveText('Solved in 2!')
    // The day's bird's card, from the reveal, with a button of its bar's pair pressed: a control of a card's page, which is counted as on any page.
    await reveal(page).getByRole('button', { name: `Open the card of ${NAME}`, exact: true }).click()
    await expect(cardPage(page).locator('h1')).toHaveText(NAME)
    await expect(cardPage(page).locator('.card-page')).not.toHaveClass(/arriving/)
    await cardPage(page).getByRole('button', { name: 'Bird', exact: true }).click()
    await expect(cardPage(page).locator('#page-bird')).toBeFocused()
    await cardPage(page).getByRole('button', { name: 'Back', exact: true }).click()
    await expect(cardPage(page)).toHaveCount(0)
    await page.waitForTimeout(2500)

    // Birdle's own line and the two guesses, as before there were names of screens.
    expect(told.plain()).toEqual([visit, opened, tried(1), tried(2, true)])
    // Of use: the language, that a card was opened over Birdle, which is one name whichever card it is and is said once
    // for the two cards, and the pair that was pressed with which of its two buttons it was. No screen, no card, nothing that says which bird.
    expect(told.uses()).toEqual(['language-shown-en', 'birdle-card', 'card-page-jump', 'card-page-jump-bird'])
    // And nothing of what a card's page meets: a plate or none, a picture of fan art and the maps are things of the bird.
    expect(told.met()).toEqual([])
    expect(told.views()).toEqual([])
    expect(told.cards()).toEqual([])
    for (const count of told.counts) {
      const whole = (decodeURIComponent(count.url) + JSON.stringify(count.headers)).toLowerCase()
      // No bird: not by its name, and not by the number of its card.
      for (const word of [WRONG, NAME, ANSWER['Scientific name'], guessed['Scientific name']]) expect(whole, count.url).not.toContain(word.toLowerCase())
      expect(count.fields.p.replace(/^birdle-try-[12]-/, ''), `${count.fields.p}: a digit but the number of a guess`).not.toMatch(/[0-9]/)
      expect(count.to).toBe(VISITS)
    }
    await expectOnlyNames(told)
    await leave(told)
  })

  // A link in a card that is open over Birdle leaves Birdle for a card's address, and a ruling of a
  // bird's page can link to that bird itself. So a card that is reached from Birdle is counted by
  // its kind and never by its number: the number of the guessed bird's own card would say which
  // bird was guessed, and the number of another card would narrow it down.
  for (const [what, name, itself] of [['the guessed bird itself', ITSELF, true], ['another card', WRONG, false]] as const) {
    test(`a ruling's link to ${what} in a guessed bird's card leaves Birdle for that card's address: its page is counted by its kind and never by its number`, async ({ browser, baseURL }) => {
      const told = await counted(browser, baseURL, { more: ZONE })
      const { page } = told
      const guessed = birdNamed(name)
      await openDaily(page)
      await guess(page, name)
      await rows(page).getByRole('button', { name: `Open the card of ${name}`, exact: true }).click()
      await expect(cardPage(page).locator('h1')).toHaveText(name)
      await expect(cardPage(page).locator('.card-page')).not.toHaveClass(/arriving/)

      const link = cardPage(page).locator(itself ? `.rulings [applink="/card/${guessed.id}"]` : '.rulings [applink]').first()
      const led = cardOf(Number((await link.getAttribute('applink')).match(/\d+/)[0]))
      expect(led.number === guessed.id, 'the link leads to the guessed bird itself').toBe(itself)
      await link.click()
      await expect(page).toHaveURL(new RegExp(`/card/${led.number}$`))
      // The puzzle's card closes while the list's opens, so two cards' pages stand in the page for a moment: the list's is the one that stays.
      await expect(puzzleCard(page)).toHaveCount(0)
      await expect(openCards(page)).toHaveCount(1)
      // The card over Birdle said that a card was opened there (`birdle-card`), which is one name for every card.
      const byKind = sorted(['language-shown-en', 'birdle-card', 'card-link', ...pageOf(led).filter(said => said !== own(led))])
      await expect.poll(() => sinceVisit(told), soon).toEqual(byKind)
      // Back: Birdle, with the guessed bird's card open over it again. Forward: the card's address once more. Nothing more.
      // Each step is waited for by the card's page it ends at, the puzzle's or the list's: the card it leaves is in the page a moment longer,
      // and where the link led to the guessed bird itself that page has the same name.
      await page.goBack()
      await expect(puzzleCard(page).locator('h1')).toHaveText(name)
      await expect(openCards(page)).toHaveCount(1)
      await page.goForward()
      await expect(page).toHaveURL(new RegExp(`/card/${led.number}$`))
      await expect(puzzleCard(page)).toHaveCount(0)
      await expect(openCards(page)).toHaveCount(1)
      await page.waitForTimeout(1500)
      expect(sinceVisit(told)).toEqual(byKind)
      expect(told.cards()).toEqual([])
      // Nothing of what the card's page meets either: whether a bird has a plate, a picture of fan art or a map is a thing of the bird.
      expect(told.met()).toEqual([])
      for (const count of told.counts) {
        expect(decodeURIComponent(count.url).toLowerCase(), count.url).not.toContain(name.toLowerCase())
        expect(count.fields.p.replace(/^birdle-try-1-/, ''), `${count.fields.p}: a digit but the number of a guess`).not.toMatch(/[0-9]/)
      }

      // From the list a card is counted by its number again: back to Birdle, on to the list, and a tile.
      // Each step back is waited for: after the first the guessed bird's card is open over Birdle again, and after
      // the second it is gone. Two steps in a row came before the page had drawn the first: no card was there yet,
      // so the wait for none held nothing, and the press on the link went nowhere or met the card, which opened late.
      await page.goBack()
      await expect(puzzleCard(page).locator('h1')).toHaveText(name)
      await expect(openCards(page)).toHaveCount(1)
      await page.goBack()
      await expect(openCards(page)).toHaveCount(0)
      await cardsDoor(page).click()
      await expect(tiles(page)).toHaveCount(firstPage(page))
      await tiles(page).first().click()
      await expect(page).toHaveURL(/\/card\/\d+$/)
      await expect.poll(told.cards, soon).toEqual([own(cardAt(page))])
      await expectOnlyNames(told)
      await leave(told)
    })
  }

  // A card that is open over Birdle holds links to the card's own address as well: the names of
  // the row of the part about the bird, for a reader who opens one in a tab of its own. That tab
  // is a page load of the guessed bird's own address. The page it was loaded from is Birdle, so
  // its card is counted by its kind too, and is still when the tab is loaded again.
  //
  // Two pages send here at once, each with a limit of its own. Birdle's tab has just sent four
  // requests when the name is pressed (the visit, Birdle's line, the language and the guess), so
  // the press's two names leave when its four in a second let them: before the new tab's visit
  // on one machine and after it on another. Both orders are right. So the press's names are
  // waited for by themselves, and what the new tab's page load says is compared without them.
  test('a name of the row of the part about the bird, opened in a tab of its own from a guessed bird\'s card, is a page load of the bird\'s own address: counted by its kind and never by its number', async ({ browser, baseURL }) => {
    const told = await counted(browser, baseURL, { more: ZONE })
    const { page } = told
    const guessed = birdNamed(WITH_PART)
    const led = cardOf(guessed.id)
    const visits = () => told.arrived.filter(address => new URL(address).searchParams.get('p') === '/').length
    const ofThePress = (said: string) => said === 'bird-part-jump' || familyOf(said) === 'bird-part-jump'
    /** What the tab's last page load has said: the names since the last visit, without the two of the press in Birdle's tab. */
    // The card over Birdle said that a card was opened there (`birdle-card`), in Birdle's tab: one name for every card.
    const ofTheTab = () => sinceVisit(told).filter(said => !ofThePress(said) && said !== 'birdle-card')
    await openDaily(page)
    await guess(page, WITH_PART)
    await rows(page).getByRole('button', { name: `Open the card of ${WITH_PART}`, exact: true }).click()
    await expect(cardPage(page).locator('h1')).toHaveText(WITH_PART)
    await expect(cardPage(page).locator('.card-page')).not.toHaveClass(/arriving/)

    const name = cardPage(page).locator('app-bird-side nav.sx-jump a').nth(1)
    await expect(name).toHaveAttribute('href', new RegExp(`card/${guessed.id}#`))
    const [tab] = await Promise.all([told.context.waitForEvent('page'), name.click({ modifiers: ['ControlOrMeta'] })])
    tab.on('pageerror', error => told.errors.push(error.message))
    await expect(tab).toHaveURL(new RegExp(`/card/${guessed.id}#`))
    await expect(tab.locator('.card-page-panel h1')).toHaveText(WITH_PART)
    expect(await tab.evaluate(() => new URL(document.referrer).pathname), 'the page the tab was loaded from').toMatch(/\/birdle$/)
    // The tab's page load: the visit, the kind of its page, whether it has the part, the language. No number.
    const byKind = sorted(['language-shown-en', ...pageOf(led).filter(said => said !== own(led))])
    await expect.poll(visits, soon).toBe(2)
    await expect.poll(ofTheTab, soon).toEqual(byKind)
    // The press on the name is counted in the puzzle's tab, as on any card's page: the row's name and the section, nothing of the bird.
    // The two are waited for before the tab is loaded again, so that they stand before the next visit whichever way round they came.
    await expect.poll(told.controls, soon).toEqual(['birdle-card', 'bird-part-jump'])
    await expect.poll(() => told.members().map(familyOf), soon).toEqual(['bird-part-jump'])
    expect(told.uses().filter(ofThePress)).toHaveLength(2)

    // Loaded again, the tab is still a page that was loaded from Birdle.
    await tab.reload()
    await expect(tab.locator('.card-page-panel h1')).toHaveText(WITH_PART)
    await expect.poll(visits, soon).toBe(3)
    await expect.poll(ofTheTab, soon).toEqual(byKind)
    await tab.waitForTimeout(1500)
    expect(sinceVisit(told)).toEqual(byKind)
    expect(told.uses().filter(ofThePress)).toHaveLength(2)
    expect(told.cards()).toEqual([])
    // Nothing of what the card's page meets, in either tab and after either load: a plate, a picture of fan art, the maps.
    expect(told.met()).toEqual([])
    for (const count of told.counts) {
      expect(decodeURIComponent(count.url).toLowerCase(), count.url).not.toContain(WITH_PART.toLowerCase())
      expect(count.fields.p.replace(/^birdle-try-1-/, ''), `${count.fields.p}: a digit but the number of a guess`).not.toMatch(/[0-9]/)
    }

    // From the list a card is counted by its number again: the tab's card is left for the list, and a tile is pressed.
    await tab.locator('.card-page-panel').getByRole('button', { name: 'Back', exact: true }).click()
    await expect(tiles(tab)).toHaveCount(firstPage(tab))
    await tiles(tab).first().click()
    await expect(tab).toHaveURL(/\/card\/\d+$/)
    await expect.poll(told.cards, soon).toEqual([own(cardAt(tab))])
    await expectOnlyNames(told)
    await leave(told)
  })
})

// The counter takes four requests a second from one browser. Fifty cards opened in five seconds
// are fifty names of the cards' own beside the names of their kind: the limit holds for all of
// them, the fixed names are sent, and of the cards' own names sixteen wait at the most and the
// rest is dropped. A card whose name was dropped is counted the next time its page is drawn.
//
// With a views address every card that is opened is a page view as well, which is a request of
// the first list, as it was before a screen had a name. Fifty views in five seconds keep that list
// full: the views leave first, four a second, sixteen wait and the rest is dropped; the names of
// the screens leave after them and the cards' own names last. A control that is pressed while
// sixteen views wait finds no room, as it found none before, and is counted at its next use.
for (const views of ['', VIEWS])
  test(`fifty cards in a hurry, ${views ? 'with a views address: the views of the cards leave first, ' : ''}never more than four requests in a second, `
    + 'every fixed name sent, and of the cards\' own names as many as the limit lets through', async ({ browser, baseURL, isMobile }) => {
    test.skip(isMobile, 'what is sent does not depend on the window: the desktop project')
    test.setTimeout(90_000)
    const told = await counted(browser, baseURL, { consent: 'denied', views })
    const { page } = told
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await expect.poll(() => sinceVisit(told), soon).toEqual(['language-shown-en', 'view-list'])
    // The visit has left more than a second ago: the next four leave at once.
    await page.waitForTimeout(1500)
    const left: { at: number, name: string }[] = []
    page.on('request', request => {
      if (COUNTER.test(request.url())) left.push({ at: Date.now(), name: new URL(request.url()).searchParams.get('p') })
    })

    const birds = cardsOf('bird').slice(0, 50)
    // A card every tenth of a second by the page's clock, and not a tenth of a second after the
    // card before it was opened: on a busy machine those pauses came on top of the time a card
    // takes, and the fifty took nine seconds, which is no hurry to a limit of four a second
    // (11 Dec 2026).
    const took = await page.evaluate(async numbers => {
      const began = performance.now()
      for (const [index, number] of numbers.entries()) {
        history.pushState(null, '', `/wingsearch/card/${number}`)
        window.dispatchEvent(new PopStateEvent('popstate'))
        await new Promise(done => setTimeout(done, Math.max(0, began + (index + 1) * 100 - performance.now())))
      }
      return performance.now() - began
    }, birds.map(card => card.number))
    expect(took, 'fifty cards in about five seconds').toBeLessThan(9000)
    // A control of the last card's page, pressed while cards wait: it does not wait behind them.
    // It is a button of the pair in the page's bar. Which of the two it was is a name that says
    // which one, as a card's own is: it waits with the cards and leaves only where it finds room.
    const PAIR = 'card-page-jump'
    const WHICH = 'card-page-jump-bird'
    const fold = page.getByRole('dialog').locator('app-card-page-bar .pair button').nth(1)
    const pressedAt = Date.now()
    await fold.evaluate((line: HTMLElement) => line.click())
    if (!views) {
      await expect.poll(told.controls, { timeout: 3000 }).toEqual([PAIR])
      expect(left.find(({ name }) => name === PAIR).at - pressedAt, 'the pair\'s name left with the next turn after its press').toBeLessThan(2500)
    }

    // Until nothing more leaves: sixteen wait in a list at the most, four leave a second.
    const rests = async () => {
      let before = -1
      await expect.poll(() => {
        const same = left.length === before
        before = left.length
        return same
      }, { intervals: [2500], timeout: 40_000 }).toBe(true)
    }
    await rests()
    const viewed = left.filter(({ name }) => name === 'wingsearch-view-card').length
    if (views) {
      // The views: those that left while the cards were opened and the sixteen that waited, and fewer than fifty.
      expect(viewed, `views of a card that were sent, of fifty: ${viewed}`).toBeGreaterThanOrEqual(16)
      expect(viewed).toBeLessThan(50)
      // The pair's name waited behind the views, or found the sixteen places taken: then its next press is counted.
      if (!told.controls().length) {
        await fold.evaluate((line: HTMLElement) => line.click())
        await expect.poll(told.controls, { timeout: 3000 }).toEqual([PAIR])
        await rests()
      }
      expect(told.controls()).toEqual([PAIR])
    } else {
      expect(viewed).toBe(0)
    }

    for (let first = 0; first + 4 < left.length; first++)
      expect(left[first + 4].at - left[first].at, `between the request ${first} and the fourth after it`).toBeGreaterThanOrEqual(1000)
    // The fixed names of what was drawn: the kind of card, and the two kinds of page the fifty birds have between them.
    const kinds = [...new Set(birds.map(card => card.part ? 'view-bird-part' : 'view-no-bird-part'))]
    expect(sorted(left.map(({ name }) => name).filter(name => !/[0-9]/.test(name) && name !== 'wingsearch-view-card' && name !== WHICH && !isMet(name))))
      .toEqual(sorted(['view-card-bird', ...kinds, PAIR]))
    // Which button it was left at most once, and never before the pair's own name.
    const which = left.map(({ name }) => name).filter(name => name === WHICH)
    expect(which.length).toBeLessThanOrEqual(1)
    if (which.length) expect(left.findIndex(({ name }) => name === WHICH)).toBeGreaterThan(left.findIndex(({ name }) => name === PAIR))
    // What the pages met without a press (a plate or none, a picture of fan art, the maps) is a few fixed names more, each
    // once, which wait behind everything else: none left before the last card's own name that was sent.
    const met = left.map(({ name }) => name).filter(isMet)
    expect(new Set(met).size, 'no name of what a page met twice').toBe(met.length)
    for (const name of met) expect(birds.flatMap(metBy), name).toContain(name)
    // With a views address no name of a screen and no card's own name left before the last view of the hurry had.
    if (views) {
      const names = left.map(({ name }) => name)
      const firstCard = names.findIndex((name, index) => index > 3 && /^view-card-bird-\d+$/.test(name))
      const viewsBefore = names.slice(0, firstCard).filter(name => name === 'wingsearch-view-card').length
      expect(viewsBefore, 'the views that had left before the first card\'s own name that waited').toBeGreaterThanOrEqual(viewed - 1)
    }
    // The cards' own names: each once, in the order the cards were opened, and fewer than fifty.
    const cards = told.cards()
    expect(new Set(cards).size).toBe(cards.length)
    const order = cards.map(name => birds.findIndex(card => own(card) === name))
    expect(order).not.toContain(-1)
    expect(order, 'in the order the cards were opened').toEqual([...order].sort((one, other) => one - other))
    expect(cards.length, `cards that were counted by their own name, of fifty: ${cards.length}`).toBeGreaterThanOrEqual(16)
    expect(cards.length).toBeLessThan(50)
    test.info().annotations.push({
      type: 'fifty cards', description: `${cards.length} of 50 cards were counted by their own name, ${viewed} views of a card were sent, ${left.length} requests in all`,
    })

    // A card whose name found no room is counted the next time its page is drawn.
    const dropped = birds.find(card => !cards.includes(own(card)))
    await page.evaluate(number => {
      history.pushState(null, '', `/wingsearch/card/${number}`)
      window.dispatchEvent(new PopStateEvent('popstate'))
    }, dropped.number)
    await expect.poll(told.cards, soon).toEqual([...cards, own(dropped)])
    await expectOnlyNames(told)
    await leave(told)
  })

test('the families of this file and of count-controls.spec.ts are the families of the list: each is pressed, drawn or shown by a test', () => {
  const here = [
    'filter-power', 'filter-food', 'filter-nest', 'filter-beak', 'filter-expansions', 'filter-packs', 'filter-card-kinds', 'filter-habitats',
    'bonus-filter', 'bird-part-jump', 'bird-part-box', 'search-typed', 'view-card-bird', 'view-card-hummingbird', 'view-card-bonus',
    'language-shown',
  ]
  // The pills under the two typed ranges are count-controls.spec.ts's, which presses every one of them.
  // The frame of a bird's two maps is count-controls.spec.ts's, with a made-up map: no test of this file turns the frame of a bird of the build.
  // So is the pair in the bar of a bird's page, each of whose two buttons is pressed there after a load of its own.
  // The families that came with the links, the picker, Birdle's buttons and what a page meets are count-met.spec.ts's.
  expect(sorted([...here, 'filter-points', 'filter-wingspan', 'bird-map-switched', 'card-page-jump', ...MORE_FAMILIES, ...FAMILIES_NOT_ON_THE_SITE])).toEqual(sorted(FAMILIES))
  expect(ANATOMIST).toBe(BONUS[0].id)
})
