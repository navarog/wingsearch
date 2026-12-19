import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { BrowserContext, Locator, Page } from '@playwright/test'
import { SHEETS_FOLDER, sheetFileName } from '../src/app/language-sheet/language-sheet-address'
import { RULES_PAGE } from '../src/app/store/rules-page'
import {
  ANATOMIST, AVOCET, FLIGHTLESS, HABITATS, KINDS, RANGES, ROBIN, ROWS, SETS, STEPS, birdPage, birdPart, birdle, list, listens, panel, pickSets, staysHere,
} from './controls-walk'
import { MORE_CONTROLS, NOT_ON_THE_SITE } from './count-more'
import { cardOf, cardsOf, isCard, isLanguage, isMember, isMet, isUse, isView, member } from './count-names'
import { CONTROL_NAMES, COUNTER, Counted, VIEWS, VISITS, counted, kept, leave } from './count-stand-in'
import { ZONE, answerOf, at, guess, guessBox, helpSheet, reveal } from './daily'
import { test, expect, filtersButton, filtersFrame, languageButton, languagePanel, languageRow, openFilters, searchBox, tiles, firstPage } from './fixtures'
import { pill, rangeField, star, step, tile } from './filter-controls'
import { SITE_LANGUAGES } from './made-up-languages'
import { LICENSED_CREDIT, LICENSED_ID } from './made-up-licensed-plate.mjs'
import { serveMadeUp } from './made-up-sightings'
import { workbooksAlone } from './workbook-only'

// The controls a visitor uses, as the count without cookies is told of them (src/app/count.service.ts,
// `CONTROL_NAMES`): one name for a control, sent to the address the visit goes to the first time the
// control is used after a page has loaded, for every visitor. A name says which control it was
// and nothing else.
//
// Every test shows the build under the site's published name, where alone anything is counted,
// with the counter answered by a stand-in (count-stand-in.ts). Nothing leaves the machine. Every
// test ends with `leave()`, which also fails on a name that was sent twice after one page load,
// with a field beside it, or to another address than the visits address.
//
// What is held here: every name of the list is sent by its control and by no other, at both
// sizes, without a views address and with one; every button of a row says
// the row's name, and after it which button it was, by the name the site's data has for it; a
// control that is used again says nothing again; nothing a visitor types, no number a range is
// typed to and no ruling's id is in any request; the page says nothing of a control by itself; and
// twenty controls pressed in one moment leave four a second, before which one each was.
// (What a screen that is drawn and the language say is count-usage.spec.ts's.)

const visit = `${VISITS} p=/`
const WORD = 'zzyzxq'

/** The names the walk of each screen is to send, in the order of first use. Together they are the list. */
// The filters are open when a wide page opens, where they stand beside the list, so the walk hides
// them there before it opens them. On a phone they open in the list's place, with a button at their
// foot that shows the list again, and the walk hides them at its end.
const PANEL = (phone: boolean) => [
  'search-typed', 'search-cleared', ...(phone ? [] : ['filters-hidden']), 'filters-opened',
  'bonus-filter', 'filter-power', 'filter-food', 'filter-nest', 'filter-beak', 'filter-packs', 'filter-eggs', 'filter-food-cost',
  'filter-points', 'filter-wingspan', 'filter-rulings', 'filter-card-kinds', 'filter-habitats', 'language-opened',
  // A chip of what is set stands in the row with the count, which is not drawn while the filters
  // stand in the list's place: there the walk shows the list before it presses a chip.
  'filter-expansions', ...(phone ? ['filters-show-cards'] : []), 'filter-chip', 'filter-reset', ...(phone ? ['filters-hidden'] : []),
]
// The list is loaded three times, once for each kind of card; the source of a ruling is pressed after the first and the third,
// and after the first a link to a card under a ruling. The link to the rules question page is on the list, and is pressed,
// only while the site has that page (src/app/store/rules-page.ts).
const LIST = ['link-source', 'card-link', 'card-opened-bird', 'card-opened-hummingbird', 'card-opened-bonus', 'link-source', ...(RULES_PAGE ? ['rules-link'] : [])]
const PAGE = (phone: boolean) => ['card-page-jump', 'link-species', ...(phone ? ['related-rulings-fold'] : []), 'link-source', 'ruling-note', 'fan-art-submit',
  ...(phone ? [] : ['list-link'])]
const PART = ['bird-part-jump', 'bird-part-box', 'link-source', 'link-species']
// The band's link to the list is drawn in a window from 1024px wide; its door "Cards" at every width.
const BIRDLE = (phone: boolean) => [...(phone ? [] : ['home-link']), 'cards-link', 'birdle-link', 'birdle-sheet', 'birdle-hint', 'birdle-share']
/** A name no walk sends: the walks do not turn the frame of a bird's two maps, and the test of it makes a map of its own. */
const MAP = 'bird-map-switched'
/** The other: the button to a language's spreadsheet is drawn on a page that is not English, and the walks are English. Its test picks a language. */
const SHEET = 'language-spreadsheet'


/** Everything that was counted is on its way or here: a name leaves when its control is used, or, where four have just left, within the seconds after. */
const sent = (told: Counted, names: string[]) => expect.poll(told.controls, { timeout: 10_000 }).toEqual(names)

/** The names that were sent since the last page load: the controls', or which one each was. */
const sinceLoad = (told: Counted, which = false) => {
  const all = told.arrived.map(address => new URL(address).searchParams.get('p'))
  return all.slice(all.lastIndexOf('/') + 1).filter(name => which ? isMember(name) && /^(filter|bonus)-/.test(name) : CONTROL_NAMES.includes(name))
}
/** Which one of a control's own things each press since the last page load was: no card's own name, no language and nothing a page met by itself. */
const whichSince = (told: Counted) => {
  const all = told.arrived.map(address => new URL(address).searchParams.get('p'))
  return all.slice(all.lastIndexOf('/') + 1).filter(name => isMember(name) && !isCard(name) && !isLanguage(name) && !isMet(name))
}

/** A pill under a typed range, by its own label: two numbers of the pill's range, or one after "up to" or "over". */
const PILL = /^filter-(points|wingspan)-([0-9]+-[0-9]+|up-to-[0-9]+|over-[0-9]+)$/

/**
 * Every request to the counter is a POST without a body, a cookie or a referrer, and a name of
 * use stands alone in it: a control's or a screen's fixed name, small letters and hyphens, or
 * after such a name which one it was, where a digit stands only in the number of a card and in
 * the fixed label of a pill under a typed range, which names the pill's own range.
 */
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
    const name = count.fields.p
    if (!isUse(name)) continue
    expect(count.to, count.url).toBe(VISITS)
    expect(count.fields, count.url).toEqual({ p: name, e: 'true', b: '153' })
    if (!isMember(name)) expect(name, 'a fixed name is small letters and hyphens').toMatch(/^[a-z]+(-[a-z]+)+$/)
    else if (isCard(name) || name.startsWith('bonus-filter-')) expect(name, 'a card by its number').toMatch(/^[a-z]+(-[a-z]+)+-[1-9][0-9]*$/)
    // Which one it was, where it is no card: a member the site's data has. A digit in it is a pill's fixed label and nothing else.
    else if (/[0-9]/.test(name)) expect(name, `${name} holds a digit and is no card's name: the fixed label of a pill`).toMatch(PILL)
    else expect(name, 'which one it was is small letters and hyphens').toMatch(/^[a-z]+(-[a-z]+)+$/)
  }
}

test('the walks of this file send every name of the list between them, and the map\'s test and the spreadsheet\'s the last two', () => {
  // The controls that came after these walks were written (the footer's links, the picker's
  // field, a first visit's line and so on) are pressed by the tests of count-met.spec.ts, which holds itself to this list of them.
  const elsewhere = Object.values(MORE_CONTROLS).flat()
  const walks = (phone: boolean) => [...PANEL(phone), ...LIST, ...PAGE(phone), ...PART, ...BIRDLE(phone), MAP, SHEET, ...elsewhere]
  const walked = new Set([...walks(true), ...walks(false)])
  // Every name of the list but those that no control of the site sends as it is (the link to a page the site does not have, and that page's own).
  expect([...walked].sort()).toEqual(CONTROL_NAMES.filter(name => !NOT_ON_THE_SITE.includes(name)).sort())
  // The button that shows the list in the filters' place and the fold of the related rulings are a
  // phone's: a wide page has the filters beside the list and shows those rulings open.
  expect([...CONTROL_NAMES].filter(name => !walks(false).includes(name)).sort()).toEqual(['filters-show-cards', 'related-rulings-fold', ...NOT_ON_THE_SITE].sort())
  // The band's link to the list and the link to the list in the bar of a card's page are a wide
  // window's: a phone's band has the doors alone, and a phone's bar has "Back" and the pair.
  expect([...CONTROL_NAMES].filter(name => !walks(true).includes(name)).sort()).toEqual(['home-link', 'list-link', ...NOT_ON_THE_SITE].sort())
})

// One walk through every control of a screen, as a visitor with a pointer makes it, two buttons of
// each row and most controls more than once. The count is told each control's name, once, in the
// order of first use: the same without a views address and with one set, where nothing of
// it goes there.
for (const [views, where] of [['', 'without a views address'], [VIEWS, 'with a views address']]) {
  const visitor = (browser: Parameters<typeof counted>[0], baseURL: string, more = {}) => counted(browser, baseURL, { views, more })
  /** The walk is over: the names that were to be sent were sent, and what else was counted is the visits and, with a views address, the views. */
  async function walked(told: Counted, names: string[]) {
    await sent(told, names)
    await told.page.waitForTimeout(1500)
    expect(told.controls()).toEqual(names)
    await expectOnlyNames(told)
    for (const count of told.counts.filter(({ to }) => to !== VISITS)) expect(count.fields.p, count.url).toMatch(/^wingsearch-view-(list|card|rulings|birdle)$/)
    // No cookie comes of the count: a visitor keeps the sets they switched and nothing else.
    expect((await kept(told)).cookies.filter(cookie => !/^expansion\.[A-Za-z]+=/.test(cookie)), 'cookies but the site\'s own').toEqual([])
    await leave(told)
  }

  test.describe(where, () => {
    test('the search and the filters: each control\'s name, once', async ({ browser, baseURL, isMobile }) => {
      const told = await visitor(browser, baseURL)
      const said = listens()
      await panel(told.page, said)
      expect(said.names).toEqual(PANEL(isMobile))
      await walked(told, PANEL(isMobile))
    })

    test(`the list: a tile of each kind of card, a ruling's source${RULES_PAGE ? ', the link to the rules question page' : ''}`, async ({ browser, baseURL }) => {
      const told = await visitor(browser, baseURL)
      await staysHere(told.context)
      const said = listens()
      await list(told.page, said)
      expect(said.names).toEqual(LIST)
      await walked(told, LIST)
    })

    test('a bird\'s page: the pair of its bar, its fold, the note beside a ruling, the links that leave the site and the link to the list', async ({ browser, baseURL, isMobile }) => {
      const told = await visitor(browser, baseURL)
      await staysHere(told.context)
      const said = listens()
      await birdPage(told.page, isMobile, said)
      expect(said.names).toEqual(PAGE(isMobile))
      await walked(told, PAGE(isMobile))
    })

    test('the part about the bird: a name of its row, a small "i", a source and the bird\'s pages elsewhere', async ({ browser, baseURL }) => {
      const told = await visitor(browser, baseURL)
      await staysHere(told.context)
      const said = listens()
      await birdPart(told.page, said)
      expect(said.names).toEqual(PART)
      await walked(told, PART)
    })

    test('the band and Birdle: the band\'s link and its door to the list, the link to Birdle, its sheets, a hint and Share', async ({ browser, baseURL, isMobile }) => {
      const told = await visitor(browser, baseURL, ZONE)
      const said = listens()
      await birdle(told.page, said)
      expect(said.names).toEqual(BIRDLE(isMobile))
      await walked(told, BIRDLE(isMobile))
    })
  })
}

// A row of buttons has one name, and every button of the row says it. A name is sent once for a
// page load, so each button is pressed after a load of its own: the first button of every row
// after one load, the second of every row after the next, and so on down the longest row.
test.describe('every button of a row says the row\'s name', () => {
  /** How many steps a group of steps has: the eggs 0 to 6, the food cost 0 to 3. */
  const STEPS_OF = { eggs: 7, cost: 4 }
  /**
   * Presses button number `at` of every row that has one, and says which names that is: the
   * rows', and which button of its row each was, as the search form's own query calls it. A
   * step has no such name: its number is a value. A pill under the fields of a range says
   * which pill it was by its fixed label, and the button for the flightless birds, which
   * stands after the wingspan's pills, by its word.
   */
  async function pressEach(page: Page, at: number): Promise<{ names: string[], which: string[] }> {
    const names: string[] = []
    const which: string[] = []
    for (const [name, buttons] of ROWS) {
      if (at >= buttons.length) continue
      names.push(name)
      which.push(member(name, buttons[at][1]))
      await tile(page, buttons[at][0]).click()
    }
    for (const [name, of] of STEPS) {
      if (at >= STEPS_OF[of]) continue
      names.push(name)
      await step(page, of, at).click()
    }
    for (const [name, of, pills] of RANGES) {
      if (at < pills.length) {
        names.push(name)
        which.push(member(name, pills[at][1]))
        await pill(page, of, pills[at][0]).click()
      } else if (of === 'wingspan' && at === pills.length) {
        names.push(name)
        which.push(member(name, FLIGHTLESS))
        await star(page).click()
      }
    }
    if (at < KINDS.length) {
      names.push('filter-card-kinds')
      which.push(member('filter-card-kinds', KINDS[at][1]))
      await tile(page, KINDS[at][0]).click()
    }
    if (at < HABITATS.length) {
      names.push('filter-habitats')
      which.push(member('filter-habitats', HABITATS[at]))
      await tile(page, `${HABITATS[at]} birds`).click()
    }
    if (at < SETS.length) {
      names.push('filter-expansions')
      which.push(member('filter-expansions', SETS[at][1]))
      await pickSets(page, [SETS[at][0]])
    }
    return { names, which }
  }
  const longest = Math.max(...ROWS.map(([, buttons]) => buttons.length), ...RANGES.map(([, , pills]) => pills.length + 1), SETS.length)

  // A test a place in a row, as many as the longest row has buttons: the loop goes around the
  // test. The names of a load leave four a second, so as two tests (the places 1 and 2, then 3
  // to 8) the second took 24 to 28 s of the 30 s every test has, and once, on a busy machine,
  // more (11 Dec 2026).
  for (let at = 0; at < longest; at++)
    test(`button ${at + 1} of each row of the filters, with the steps, the pills, the count tiles and the sets that stand there`, async ({ browser, baseURL, isMobile }) => {
      const told = await counted(browser, baseURL)
      const { page } = told
      await page.goto('./')
      await expect(tiles(page)).toHaveCount(firstPage(page))
      // On a phone the press that opens the filters says so; beside the list they are open with the page.
      await openFilters(page)
      const opened = isMobile ? ['filters-opened'] : []
      const { names, which } = await pressEach(page, at)
      expect(names.length, `rows with a button number ${at + 1}`).toBeGreaterThan(0)
      await expect.poll(() => sinceLoad(told), { message: `button number ${at + 1} of each row`, timeout: 10_000 }).toEqual([...opened, ...names])
      // Which button of its row each was follows, once the rows' names have left: every button by its own name.
      for (const name of which) expect(isMember(name), `${name} is a name the site's data makes`).toBe(true)
      await expect.poll(() => sinceLoad(told, true), { message: `which button number ${at + 1} of each row is`, timeout: 15_000 }).toEqual(which)
      await expectOnlyNames(told)
      await leave(told)
    })

  // The links that leave the site by way of a source: every one says `link-source`. Three templates
  // put that name on several links (four under the plate of a bird's page, four in a row of the
  // list of plate credits, three under a picture of "Fan art"), and a name is sent once for a page
  // load. So each of the eleven is pressed after a load of its own, or nothing would notice a link
  // that has lost its name beside one that has it. Each press first says which of a template's
  // branches it is on. The fourth link of a plate's credit is the licence this site's picture is
  // offered under, which only a picture under a ShareAlike licence has: the pack has none, so
  // the page is answered with the credit of a made-up one (made-up-licensed-plate.mjs).
  test('every link to a source that shares its template with another: the scan with a holder and without, the licence and the licence a picture is offered under, under a plate and in the list of credits; Robbie\'s credit, a player\'s name and a player\'s licence', async ({ browser, baseURL }) => {
    // A link that says nothing is waited for before the next is tried, so that the test reaches its
    // end, where it names every such link: with all eleven silent that is longer than a test's time.
    test.setTimeout(150_000)
    const told = await counted(browser, baseURL)
    const { page, context } = told
    await staysHere(context)
    // A made-up picture of a player, with a name that links and a licence: the pack has none yet.
    await context.route(/\/assets\/data\/community-art\.json$/, route => route.fulfill({ json: { about: 'made up for a test', pictures: { [ROBIN]: {
      bird: 'American Robin', scientific: 'Made up', name: 'Jane Example', link: 'https://example.org/jane', licence: 'CC-BY-4.0',
      date: '2026-12-01', issue: 12, changes: 'resized, WebP', sha256: '0'.repeat(64),
    } } } }))
    await context.route(/\/assets\/cards\/birds-community\/\d+\.webp$/, route => route.fulfill({ status: 404, body: '' }))
    // The credit of a made-up picture under a ShareAlike licence, for the card that is opened for it and for no other.
    // It stands on the card of the made-up plates, which has a plate of its own in the pack: the American Bittern's.
    const SHARE_ALIKE = Number(LICENSED_ID)
    const SHARE_ALIKE_BIRD = 'American Bittern'
    let madeUp = false
    await context.route(/\/assets\/data\/plates\.json$/, route => madeUp ? route.fulfill({ json: { plates: { [LICENSED_ID]: LICENSED_CREDIT } } }) : route.fallback())
    const sheet = page.getByRole('dialog')
    const under = sheet.locator('app-page-plate figcaption')
    const fanArt = sheet.locator('app-fan-art figcaption')
    /** The list of plate credits, opened from the page, and the row of a bird in it. */
    const rowOf = async (bird: string) => {
      await sheet.getByRole('button', { name: 'Plate credits' }).click()
      const row = page.locator('app-plate-credits-dialog li', { has: page.locator('.bird', { hasText: new RegExp(`^${bird}$`) }) })
      await expect(row).toHaveCount(1)
      return row
    }
    /** A line that names who the scan comes from begins "Scan:", and one that names nobody "Source:". */
    const pressScan = async (line: Locator, begins: RegExp) => {
      await expect(line).toHaveText(begins)
      await line.locator('a').click()
    }
    // After the link's name each says which kind of source it was, by one of the code's fixed words: a scan, a licence, fan art.
    const kinds: [string, number, () => Promise<unknown>, string][] = [
      ['the scan of a plate whose page names no holder, under the plate', ROBIN, () => pressScan(under.locator('.source'), /^Source: /), 'scan'],
      ['the scan of a plate whose page names a holder, under the plate', AVOCET, () => pressScan(under.locator('.source'), /^Scan: /), 'scan'],
      ['the licence of a plate\'s scan, under the plate', AVOCET, () => under.locator('.licence a:not(.offered)').click(), 'licence'],
      ['the licence a plate\'s picture is offered under, under the plate', SHARE_ALIKE, () => under.locator('.licence a.offered').click(), 'licence'],
      ['the credit of Robbie\'s drawing', AVOCET, async () => {
        await expect(fanArt.locator('a')).toHaveCount(1)
        await fanArt.locator('.by a').click()
      }, 'fan-art'],
      ['a player\'s name', ROBIN, () => fanArt.locator('.by a').last().click(), 'fan-art'],
      ['the licence of a player\'s picture', ROBIN, () => fanArt.locator('.terms a').click(), 'licence'],
      ['the scan of a plate whose page names a holder, in the list of credits', AVOCET,
        async () => pressScan((await rowOf('American Avocet')).locator('.source'), /^Scan: /), 'scan'],
      ['the scan of a plate whose page names no holder, in the list of credits', AVOCET,
        async () => pressScan((await rowOf('American Robin')).locator('.source'), /^Source: /), 'scan'],
      ['the licence of a plate\'s scan, in the list of credits', AVOCET,
        async () => (await rowOf('American Avocet')).locator('.licence a:not(.offered)').click(), 'licence'],
      ['the licence a plate\'s picture is offered under, in the list of credits', SHARE_ALIKE,
        async () => (await rowOf(SHARE_ALIKE_BIRD)).locator('.licence a.offered').click(), 'licence'],
    ]
    // The list of credits is opened by a button that is counted too, under a name of its own, before the link in it is pressed.
    const said = (kind: string) => [...(/in the list of credits$/.test(kind) ? ['plate-credits'] : []), 'link-source']
    // Every kind is tried, and the kinds that said something else are named together.
    const heard: Record<string, string[]> = {}
    const which: Record<string, string[]> = {}
    for (const [kind, card, press, source] of kinds) {
      madeUp = card === SHARE_ALIKE
      await page.goto(`./card/${card}`)
      await expect(sheet.locator('.sheet')).toBeVisible()
      await press()
      await expect.poll(() => sinceLoad(told), { timeout: 5_000 }).toEqual(said(kind)).catch(() => undefined)
      await expect.poll(() => whichSince(told), { timeout: 5_000 }).toEqual([member('link-source', source)]).catch(() => undefined)
      heard[kind] = sinceLoad(told)
      which[kind] = whichSince(told)
    }
    expect(heard).toEqual(Object.fromEntries(kinds.map(([kind]) => [kind, said(kind)])))
    expect(which).toEqual(Object.fromEntries(kinds.map(([kind, , , source]) => [kind, [member('link-source', source)]])))
    await expectOnlyNames(told)
    await leave(told)
  })
})

// The rules question page puts the name of a link to a card on three links: the card a question
// names, in the line above the rulings of its page; the card a ruling is written about, which
// heads it; and a card a general ruling applies to, under it. A name is sent once for a page
// load, so each is pressed after a load of its own. Such a link takes the page it stands on away
// at the click, and its name is heard all the same.
test('every link to a card on the rules question page says the link\'s name after a load of its own: the card a question names, the card that heads a ruling and a card a general ruling applies to', async ({ browser, baseURL }) => {
  test.skip(!RULES_PAGE, 'the site has no rules question page (src/app/store/rules-page.ts): count-usage.spec.ts holds what is counted without it')
  const told = await counted(browser, baseURL)
  const { page } = told
  const finder = page.getByRole('dialog', { name: 'Rules questions' })
  const kinds: [string, string, Locator][] = [
    ['the card a question names', 'Mallard', finder.locator('.card-page a.card-link')],
    ['the card that heads a ruling', 'Can the Bronzed Cowbird hold any eggs?', finder.locator('.finder-results .ruling-header h3 a.card-link').first()],
    ['a card a general ruling applies to', 'Can I use a pink power on my own turn?', finder.locator('.finder-results .ruling-cards a.card-link').first()],
  ]
  // Every kind is tried, and the kinds that said something else are named together.
  const heard: Record<string, string[]> = {}
  for (const [kind, question, link] of kinds) {
    await page.goto(`./rulings?ask=${encodeURIComponent(question)}`)
    await expect(link, kind).toBeVisible()
    await link.click()
    await expect(page, kind).toHaveURL(/\/card\/\d+$/)
    await expect.poll(() => sinceLoad(told), { timeout: 5_000 }).toEqual(['card-link']).catch(() => undefined)
    heard[kind] = sinceLoad(told)
  }
  expect(heard).toEqual(Object.fromEntries(kinds.map(([kind]) => [kind, ['card-link']])))
  await expectOnlyNames(told)
  await leave(told)
})

// A bird's page has two links to a form of the site's repository: on a bird without the part about
// the bird the way to propose one, and after the part of a bird that has it the way to correct it.
// The two have one name, and after it each says which of the two forms it leads to. (They had no
// name, and said nothing, until the count was told of the links that leave the site by their kind.)
// The second stands inside the part's own element, whose one listener tells the count of a press on
// a link of the part: left to that listener it was a link that leaves the site, and was counted as
// a source, which it is not.
test('the two links of a bird\'s page that lead to a form each say the form\'s name and which form: the way to propose the part about the bird, and the way to correct it, which stands inside the part and is no source', async ({ browser, baseURL }) => {
  const told = await counted(browser, baseURL)
  const { page } = told
  await staysHere(told.context)
  const [withPart, without] = [cardsOf('bird').find(card => card.part), cardsOf('bird').find(card => !card.part)]
  // The way to propose the part stands on the page of a bird without it. Where every bird of the data has the
  // part, the way to correct it is pressed and held as below, and the test then skips itself and says that the
  // way to propose was pressed on no page.
  const kinds: [string, number, Locator, string][] = [
    ['the way to correct the part, after it', withPart.number, page.locator('app-bird-side app-correct-page a'), 'correct'],
  ]
  if (without) {
    kinds.push(['the way to propose the part, on a bird without it', without.number, page.locator('app-propose-page a'), 'propose'])
  }
  const heard: Record<string, string[]> = {}
  for (const [kind, card, link, form] of kinds) {
    await page.goto(`./card/${card}`)
    await expect(link, kind).toBeVisible()
    await link.click()
    // A control's name leaves at its press, or a second and a tenth later where the page's own names have just left,
    // and which one it was after that.
    await expect.poll(() => whichSince(told), { timeout: 10_000 }).toEqual([member('bird-page-form', form)]).catch(() => undefined)
    await page.waitForTimeout(1500)
    heard[kind] = [...sinceLoad(told), ...whichSince(told)]
  }
  expect(heard).toEqual(Object.fromEntries(kinds.map(([kind, , , form]) => [kind, ['bird-page-form', member('bird-page-form', form)]])))

  // The part's listener still hears the part: a source at its end, pressed after the line, is told, as a source of the part.
  await page.goto(`./card/${withPart.number}`)
  const part = page.locator('app-bird-side')
  await expect(part.locator('app-correct-page a')).toBeVisible()
  await part.locator('app-correct-page a').click()
  await part.locator('main a[target="_blank"]:not(nav.sx-links a):visible').last().click()
  await expect.poll(() => sinceLoad(told), { timeout: 10_000 }).toEqual(['bird-page-form', 'link-source'])
  await expect.poll(() => whichSince(told), { timeout: 10_000 }).toEqual([member('bird-page-form', 'correct'), member('link-source', 'bird-part')])
  await expectOnlyNames(told)
  await leave(told)
  test.skip(!without, 'not tried: no bird of the data is without the part about the bird, so no page has the way to propose it')
})

// Birdle has three buttons that open a sheet, under one name: "How to play" and "Results" in its
// head and "Your results" of a game that is over. Each is pressed after a load of its own. The
// test also holds one order over everything the count is told on the way: the visit, Birdle's own
// line, the language the site is shown in, which is the last thing a page load tells, a control's
// name and a guess. Birdle's page has no name of a screen: its own line is that count.
// The form's Reset stands at the foot of the filters, and a second one in the row under the search
// row, where it is in reach while the filters are closed. Both do the one thing and say the one
// name, so each is pressed after a load of its own, with a filter in the address for it to take away.
test('each Reset says the name after a load of its own: the one in the row under the search row and the one at the foot of the filters', async ({ browser, baseURL }) => {
  const told = await counted(browser, baseURL)
  const { page } = told
  const resets: [string, Locator, boolean][] = [
    ['in the row under the search row', page.locator('app-search .found button.row-reset'), false],
    ['at the foot of the filters', filtersFrame(page).locator('.dock button[aria-label="Reset all filters"]'), true],
  ]
  for (const [where, reset, inFilters] of resets) {
    await page.goto('./?power=yellow')
    await expect(tiles(page).first()).toBeAttached()
    await expect(reset, `one Reset ${where}`).toHaveCount(1)
    // The foot of the filters is drawn with the filters: a press opens them where the page opened them closed, and says so.
    const opened = inFilters && (await filtersButton(page).getAttribute('aria-expanded')) !== 'true'
    if (opened) await openFilters(page)
    await reset.click()
    await expect(page, `the Reset ${where} takes the filter out of the address`).not.toHaveURL(/power=/)
    await expect.poll(() => sinceLoad(told), { message: `the Reset ${where}`, timeout: 10_000 }).toEqual([...(opened ? ['filters-opened'] : []), 'filter-reset'])
  }
  await expectOnlyNames(told)
  await leave(told)
})

test('Birdle\'s three buttons that open a sheet each say the sheet\'s name after a load of their own, in one order with the visit, Birdle\'s line and a guess', async ({ browser, baseURL }) => {
  const told = await counted(browser, baseURL, { more: ZONE })
  const { page } = told
  await page.clock.install({ time: at() })
  /**
   * Everything that arrived at the counter, by what it names, in the order the browser sent it, but for which sheet it was:
   * that name follows the button's own in a later turn, behind a guess that was made meanwhile, and is held by itself below.
   */
  const everything = () => told.arrived.map(address => new URL(address).searchParams.get('p')).filter(name => !isMember(name) || isLanguage(name))
  /** Which sheet each button opened, by the fixed word the code has for it. It is waited for before the page is loaded again, which would take it away. */
  const sheets = (...names: string[]) => expect.poll(told.members, { message: 'which sheet it was', timeout: 10_000 })
    .toEqual(names.map(name => member('birdle-sheet', name)))
  const loadBirdle = async () => {
    await page.goto('./birdle')
    await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
    // A newcomer is shown how to play, by the page itself: no press of a control that is counted.
    if (await helpSheet(page).evaluate((sheet: HTMLDialogElement) => sheet.open))
      await helpSheet(page).getByRole('button', { name: 'Start guessing' }).click()
  }
  const loaded = ['/', '/birdle', 'language-shown-en']

  await loadBirdle()
  await page.locator('app-daily-page .open-help').click()
  await expect(helpSheet(page).locator('button.done')).toHaveText('Close')
  await expect.poll(everything, { message: '"How to play"', timeout: 10_000 }).toEqual([...loaded, 'birdle-sheet'])
  await sheets('how-to-play')

  await loadBirdle()
  await page.locator('app-daily-page .open-stats').click()
  await page.locator('app-daily-stats .done').click()
  await expect.poll(everything, { message: '"Results"', timeout: 10_000 }).toEqual([...loaded, 'birdle-sheet', ...loaded, 'birdle-sheet'])
  // A guess that solves the puzzle, after the control: the two kinds of name leave in the order they were made.
  await guess(page, answerOf()['Common name'])
  await expect(reveal(page).locator('.result')).toBeVisible()
  const solved = [...loaded, 'birdle-sheet', ...loaded, 'birdle-sheet', 'birdle-try-1-successful']
  await expect.poll(everything, { message: 'a guess after a control', timeout: 10_000 }).toEqual(solved)
  await sheets('how-to-play', 'results')

  await loadBirdle()
  await reveal(page).locator('button.results').click()
  await page.locator('app-daily-stats .done').click()
  await expect.poll(everything, { message: '"Your results"', timeout: 10_000 }).toEqual([...solved, ...loaded, 'birdle-sheet'])
  await sheets('how-to-play', 'results', 'your-results')
  await page.waitForTimeout(1500)
  expect(everything()).toEqual([...solved, ...loaded, 'birdle-sheet'])
  await expectOnlyNames(told)
  await leave(told)
})

// The bar of a bird's page has a pair of buttons, "Card" and "Bird", under one name. Each is pressed
// after a load of its own: the pair's name, and after it which of the two it was.
test('each button of the pair "Card" and "Bird" says the pair\'s name after a load of its own, and which of the two it was', async ({ browser, baseURL }) => {
  const told = await counted(browser, baseURL)
  const { page } = told
  const PAIR = 'card-page-jump'
  const pressed: string[] = []
  for (const [button, part] of [['Bird', 'bird'], ['Card', 'card']] as const) {
    await page.goto(`./card/${AVOCET}`)
    const bar = page.locator('.card-page app-card-page-bar')
    await expect(bar.getByRole('group', { name: 'Go to a part of this page', exact: true }).getByRole('button')).toHaveText(['Card', 'Bird'])
    await bar.getByRole('button', { name: button, exact: true }).click()
    await expect(page.locator(`#page-${part}`)).toBeFocused()
    pressed.push(member(PAIR, part))
    await expect.poll(told.controls, { message: `"${button}", after a load of its own`, timeout: 10_000 }).toEqual(pressed.map(() => PAIR))
    await expect.poll(told.members, { timeout: 10_000 }).toEqual(pressed)
    // A second press of the same button, and a press of the other: the pair's name is sent once for a
    // page load, and which one it was once for each of the two.
    await bar.getByRole('button', { name: button, exact: true }).click()
  }
  await page.locator('.card-page app-card-page-bar').getByRole('button', { name: 'Bird', exact: true }).click()
  await expect.poll(told.members, { timeout: 10_000 }).toEqual([member(PAIR, 'bird'), member(PAIR, 'card'), member(PAIR, 'bird')])
  await page.waitForTimeout(1500)
  expect(told.controls()).toEqual([PAIR, PAIR])
  await expectOnlyNames(told)
  await leave(told)
})

// The map of recorded sightings shares a frame with the range map, and a visitor turns the frame
// with its chips, its arrows or a finger. Which birds of the build have such a map follows the
// downloads, so the page is answered with a made-up one (made-up-sightings.ts).
test('the two maps of a bird: a chip, an arrow or a finger that turns the frame says so, once, and the frame as the page draws it says nothing', async ({ browser, baseURL, isMobile }) => {
  const told = await counted(browser, baseURL)
  const { page, context } = told
  await serveMadeUp(context)
  const ACORN_WOODPECKER = 2
  await page.goto(`./card/${ACORN_WOODPECKER}`)
  const frame = page.locator('app-bird-side .map-frame')
  await expect(frame.locator('.mf-chip').first()).toBeAttached()
  await frame.scrollIntoViewIfNeeded()
  await expect(frame.locator('svg.seenmap')).toBeVisible()
  await page.waitForTimeout(1500)
  // The page drew the frame with the sightings first, by itself: no name.
  expect(told.controls()).toEqual([])

  await frame.locator('.mf-chip', { hasText: 'Range (books)' }).click()
  await sent(told, [MAP])
  await frame.locator('.mf-chip', { hasText: 'Sightings' }).click()
  if (isMobile) {
    // A finger that goes sideways over the view.
    const box = await frame.locator('svg.seenmap').boundingBox()
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
    const cdp = await context.newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x + 90, y }] })
    for (let step = 1; step <= 8; step++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 90 - 180 * step / 8, y }] })
      await page.waitForTimeout(16)
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await cdp.detach()
  } else {
    await frame.locator('.mf-arrow[aria-label="Next map"]').click()
  }
  await expect(frame.locator('.mf-chip[aria-pressed="true"]')).toHaveText('Range (books)')
  await page.waitForTimeout(1500)
  expect(told.controls()).toEqual([MAP])
  // Which view the frame was turned to, each once: the range map by the first chip, the sightings
  // by the second, and nothing more for the range map the arrow or the finger then turned to.
  expect(told.members()).toEqual([member(MAP, 'range'), member(MAP, 'seen')])

  // The same after a page load whose first turn is the arrow's or the finger's: covered above by the
  // chip's. What a load starts anew is held by every walk of this file.
  await expectOnlyNames(told)
  await leave(told)
})

// "All texts in this language as a spreadsheet", at the foot of the language picker: a button that
// fetches the workbook of the language the page is shown in and hands it to the browser to save
// (src/app/language-sheet/). It is drawn on a page that is not English, so this test reads the
// site in another language: the first of the site's list that the build has a workbook for.
// The button has one fixed name and no family: the file is of the language the site is shown in,
// which the page load has told already. Nothing of the file is in any request to the counter.
const SITE = process.env.E2E_SITE || 'dist/wingsearch'
const WITH_SHEET = SITE_LANGUAGES.find(language => existsSync(join(SITE, SHEETS_FOLDER, `${language.code}.xlsx`)))

test('the button that fetches a language\'s texts as a spreadsheet says its name in one request, once, and nothing of the file or of the language', async ({ browser, baseURL, isMobile }) => {
  expect(WITH_SHEET, 'a language of the site\'s list that the build has a workbook for').toBeTruthy()
  const { code } = WITH_SHEET
  const told = await counted(browser, baseURL)
  const { page } = told
  /** Every request for a workbook, or for anything of the workbooks' folder. */
  const fetched: string[] = []
  page.on('request', request => {
    if (/\.xlsx(\?|$)/.test(request.url()) || request.url().includes(`/${SHEETS_FOLDER}/`))
      fetched.push(`${request.method()} ${new URL(request.url()).pathname}`)
  })
  await page.goto(`./?lang=${code}`)
  await expect(page.locator('html')).toHaveAttribute('lang', code)
  await expect(tiles(page)).toHaveCount(firstPage(page))
  // On a phone the press that opens the filters says so; beside the list they are open with the page.
  await openFilters(page)
  const opened = isMobile ? ['filters-opened'] : []
  await languageButton(page).click()
  const button = languagePanel(page).locator('app-language-sheet button')
  await expect(button).toHaveCount(1)
  await button.scrollIntoViewIfNeeded()
  await sent(told, [...opened, 'language-opened'])
  await page.waitForTimeout(1500)
  // The button is drawn and not pressed: no name of its own, and no file.
  expect(told.controls()).toEqual([...opened, 'language-opened'])
  expect(fetched).toEqual([])

  // Pressed three times, each press a file that the browser is handed to save: the name leaves once.
  for (let press = 1; press <= 3; press++) {
    const [download] = await Promise.all([page.waitForEvent('download'), button.click()])
    expect(download.suggestedFilename(), `the file of press ${press}`).toBe(sheetFileName(code))
    await expect(button).not.toHaveAttribute('aria-busy', 'true')
    if (press === 1) await sent(told, [...opened, 'language-opened', SHEET])
  }
  await page.waitForTimeout(1500)
  expect(told.controls()).toEqual([...opened, 'language-opened', SHEET])
  // The file came from the site itself, by its address there, once for each press.
  expect(fetched).toEqual(Array(3).fill(`GET /wingsearch/${SHEETS_FOLDER}/${code}.xlsx`))

  // The one request: a POST without a body to the address the visit goes to, with the name, that it is an event, and the mark of a test's browser.
  await expect.poll(() => told.arrived.length - told.counts.length, { message: 'every request that arrived has been read' }).toBe(0)
  const pressed = told.counts.filter(count => count.fields.p === SHEET)
  expect(pressed).toHaveLength(1)
  const [count] = pressed
  expect(count.to).toBe(VISITS)
  expect(count.method).toBe('POST')
  expect(count.body).toBeNull()
  expect(count.fields).toEqual({ p: SHEET, e: 'true', b: '153' })
  expect(Object.keys(count.headers)).not.toContain('cookie')
  expect(Object.keys(count.headers)).not.toContain('referer')
  // The name is the same in every language: no member of a family follows it, and it holds no code.
  expect(told.members()).toEqual([])
  expect(SHEET.split('-')).not.toContain(code)
  // Nothing of the file in any request to the counter: not its name, its folder or its kind, in an address or a header.
  for (const each of told.counts) {
    const whole = (decodeURIComponent(each.url) + JSON.stringify(each.headers)).toLowerCase()
    for (const part of [sheetFileName(code), `${code}.xlsx`, '.xlsx', 'xlsx', SHEETS_FOLDER, 'wingsearch-'])
      expect(whole, `${part} in ${each.url}`).not.toContain(part.toLowerCase())
  }
  // What the page load said of the language is the language's own name, as before there was a button.
  // (Sorted: the language leaves when its words are on the page, which is before the picker is opened or after it.)
  expect(told.uses().filter(name => name.startsWith('language-')).sort()).toEqual([member('language-shown', code), 'language-opened', SHEET].sort())
  await expectOnlyNames(told)
  await leave(told)
})

test.describe('what is never in a name', () => {
  test.skip(({ isMobile }) => isMobile, 'what is sent does not depend on the window: the desktop project')

  /** Every request to the counter, whole: its address and every header. */
  const everything = (told: Counted) => told.counts.map(count => decodeURIComponent(count.url) + ' ' + JSON.stringify(count.headers))

  test('a made-up word typed into every field, a number typed into a range, a ruling\'s source and its link pressed: no word, no typed number and no id of a ruling is in any request, and of a card opened and a language picked the card\'s number and the language\'s code alone', async ({ browser, baseURL }) => {
    const told = await counted(browser, baseURL, { views: VIEWS })
    const { page } = told
    await staysHere(told.context)
    // German is picked for its code, and the pick is kept: Birdle, further down, is then shown in
    // German and is pressed by its English words, which the workbook's German leaves as they are.
    await workbooksAlone(told.context, 'de')
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(firstPage(page))

    // The search field, and the field of the bonus cards.
    await searchBox(page).pressSequentially(`${WORD} osprey`)
    await expect(page).toHaveURL(new RegExp(`find=${WORD}`))
    await searchBox(page).fill('osprey')
    // In a wide window the filters stand open beside the list when the page opens, which says nothing.
    await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'true')
    const bonus = page.getByRole('combobox', { name: 'Search birds by applicable bonus cards' })
    // The keyboard is put on the field first, which lifts the field's label off the box the press is made on.
    await bonus.focus()
    await bonus.click()
    await bonus.pressSequentially(WORD)
    await bonus.fill('anat')
    await page.locator('mat-option.bonus-card-option').first().click()
    await expect(page.locator('mat-chip-row')).toHaveText(/Anatomist/)
    // A number typed into a field of a range: the highest wingspan. What is typed is a value.
    const set = '137'
    await rangeField(page, 'wingspan', 'to').pressSequentially(set)
    // A letter is not drawn inside its key: the last digit is waited for in the address.
    await expect.poll(() => new URL(page.url()).searchParams.get('wingspan') ?? '', 'the address after the last digit').toContain(set)
    const inAddress = new URL(page.url()).searchParams.get('wingspan')
    await page.getByRole('button', { name: 'Reset all filters', exact: true }).click()

    // The language picker: the word typed into its search field, and a language picked, German.
    await page.getByRole('button', { name: 'Language: English', exact: true }).click()
    const languages = languagePanel(page).getByRole('searchbox', { name: 'Search languages' })
    await languages.pressSequentially(WORD)
    await expect(languagePanel(page).locator('.none')).toBeVisible()
    await languages.fill('deu')
    await languageRow(page, 'Deutsch').click()
    await expect(languagePanel(page)).toHaveCount(0)
    await expect(page.locator('html')).toHaveAttribute('lang', 'de')

    // A card opened from its tile, by its German name, and a link to a card in one of its rulings
    // (the first such link on the Osprey's page names the Osprey itself: the press is counted, and no card a second time).
    await searchBox(page).fill('Fischadler')
    await expect(tiles(page)).toHaveCount(1)
    await tiles(page).first().click()
    const sheet = page.getByRole('dialog')
    await expect(page).toHaveURL(/\/card\/182/)
    const ruling = sheet.locator('.rulings [applink]').first()
    await expect(ruling).toBeAttached()
    const other = (await ruling.getAttribute('applink')).match(/\d+/)[0]
    await ruling.click()
    await expect(page).toHaveURL(new RegExp(`/card/${other}(\\?|$)`))
    // A ruling's source, whose address names a thread.
    const source = sheet.locator('.ruling .marks > a[target="_blank"]').first()
    const thread = await source.getAttribute('href')
    await source.click()
    // Four requests leave in a second, so a name can wait for its turn, and a page that is left for
    // another takes with it what still waits: everything of this page has left before the next is loaded.
    // The picker's field says that something typed into it found a language, by one fixed name, and the pick says that a
    // language was picked and after it which: the site's code for it. Neither holds a letter of what was typed.
    const onTheList = [
      'search-typed', 'bonus-filter', 'filter-wingspan', 'filter-reset', 'language-opened', 'language-searched',
      'language-picked', 'card-opened-bird', 'card-link', 'link-source',
    ]
    await sent(told, onTheList)
    const drawn = [...new Set([182, Number(other)])].map(number => member(`view-card-${cardOf(number).kind}`, number))
    await expect.poll(told.cards, { timeout: 10_000 }).toEqual(drawn)
    await expect.poll(told.languages, { timeout: 10_000 }).toEqual(['language-shown-en', 'language-shown-de'])
    // Which kind of source was pressed is a name of the list the cards' own names wait in, and it was pressed last:
    // it leaves after them, one turn at a time, so the cards' names can all be there while it still waits.
    const sources = () => told.members().filter(name => name === member('link-source', 'ruling')).length
    await expect.poll(sources, { message: 'which kind of source was pressed, told before the page is left', timeout: 10_000 }).toBe(1)

    // The rules question page: a question typed, a result's source pressed. While the site has
    // no such page (src/app/store/rules-page.ts) the word comes in the page's old address, as a
    // link from before brings a question: the list is shown, and no control is used.
    if (RULES_PAGE) {
      await page.goto('./rulings')
      const finder = page.getByRole('dialog', { name: 'Rules questions' })
      await finder.getByRole('textbox', { name: 'Ask a rules question' }).pressSequentially(`${WORD} cowbird egg`)
      await expect(finder.locator('.finder-results a.source').first()).toBeVisible()
      await finder.locator('.finder-results a.source').first().click()
      await expect(page).toHaveURL(new RegExp(`ask=${WORD}`))
    } else {
      await page.goto(`./rulings?ask=${WORD}%20cowbird%20egg`)
      await expect(tiles(page).first()).toBeVisible()
      await expect(page.getByRole('dialog')).toHaveCount(0)
    }
    // With the rules question page: that a question was asked, by whether a ruling was close, and the source of a result.
    const afterTheQuestion = [...onTheList, ...(RULES_PAGE ? ['rulings-asked', 'link-source'] : [])]
    await sent(told, afterTheQuestion)
    await expect.poll(() => told.languages().length, { timeout: 10_000 }).toBe(3)
    // With the rules question page the source of a result is a second one of its kind, which is told before that page is left too.
    await expect.poll(sources, { message: 'which kind of source was pressed, told before the page is left', timeout: 10_000 }).toBe(RULES_PAGE ? 2 : 1)

    // Birdle: a name typed into the guess box.
    await page.goto('./birdle')
    await page.locator('app-daily-help dialog').getByRole('button', { name: 'Start guessing' }).click()
    await guessBox(page).pressSequentially(WORD)
    await guessBox(page).fill('Osprey')
    await page.locator('#daily-options li[role=option]').first().click()
    await expect(page.locator('app-daily-row')).toHaveCount(1)
    await page.waitForTimeout(1500)

    // What was told of all that: which controls, and of the site's own things which one.
    expect(told.controls()).toEqual(afterTheQuestion)
    await expectOnlyNames(told)
    // The bonus card that was picked, by its number, the language that was picked, by its code, and the kind of source
    // that was pressed, a ruling's; and what the typing in the search field came to: one of four words.
    const which = told.members()
    expect(which.filter(name => !/^(search-typed|rulings-asked)-/.test(name)))
      .toEqual([member('bonus-filter', ANATOMIST), member('language-picked', 'de'), ...Array(RULES_PAGE ? 2 : 1).fill(member('link-source', 'ruling'))])
    for (const name of which.filter(name => name.startsWith('search-typed-'))) expect(name).toMatch(/^search-typed-(text|names|sentence|nothing)$/)
    for (const name of which.filter(name => name.startsWith('rulings-asked-'))) expect(name).toMatch(/^rulings-asked-(found|nothing)$/)
    // The cards whose pages were drawn, each by its number and once, and no card of Birdle's: not the bird that was guessed.
    expect(told.cards()).toEqual(drawn)
    // The language the site was shown in: English at the first load, German once it was picked, and German at each load after it, because a pick is kept.
    expect(told.languages()).toEqual(['language-shown-en', 'language-shown-de', 'language-shown-de', 'language-shown-de'])
    // The controls of this test: the word was in the address, the typed number in the address and in its field, the ruling's thread on the page.
    expect(thread).toMatch(/^https:\/\/.+\d/)
    expect(Number(set), 'the typed number is one that no name of this test holds').toBeGreaterThan(9)
    expect([182, Number(other), ANATOMIST]).not.toContain(Number(set))
    expect(inAddress).toContain(set)
    for (const request of everything(told)) {
      expect(request).not.toContain(WORD)
      expect(request, 'a card\'s name').not.toMatch(/osprey|fischadler|pandion|anatomist|cowbird/i)
      expect(request, 'a ruling\'s id').not.toMatch(/20\d{6}[a-z]?\b/)
      expect(request, 'the number that was typed').not.toMatch(new RegExp(`[=/ -]${set}\\b|wingspan=|${inAddress}`))
      expect(request, 'the address of a ruling\'s source').not.toContain(new URL(thread).host)
      expect(request, 'the language by anything but its code').not.toMatch(/deutsch|german/i)
      expect(request).not.toContain('/wingsearch/')
    }
    // A digit stands in the number of a card (the two whose pages were drawn, the bonus card that was picked) and in
    // the number of the guess; the one other digit of any request is the mark of an automated browser.
    const numbered = `view-card-bird-182|view-card-[a-z]+-${other}|bonus-filter-${ANATOMIST}|birdle-try-1-[a-z]+`
    for (const count of told.counts) {
      const fields = [...new URL(count.url).searchParams].map(([field, value]) => `${field}=${value}`).filter(field => field !== 'b=153')
      expect(fields.join(' '), count.url).toMatch(new RegExp(`^p=([^0-9]*|${numbered})( e=true)?$`))
    }
    await leave(told)
  })

  // Only a visitor's own press on a control is counted. What the page does by itself is not: a
  // search, filters and a language that an address brings, a card and a rules question opened by
  // their address, the how-to-play sheet a newcomer is shown, Back and Forward, a note beside a
  // ruling that shows under the mouse or with the keyboard's focus, and the page scrolled.
  test('nothing for what the page does by itself, or for a control that is looked at and not pressed', async ({ browser, baseURL }) => {
    const told = await counted(browser, baseURL)
    const { page } = told
    await page.goto('./?find=heron&power=brown&nest=bowl&eggs=2-4&habitat=wetland&kind=bird&expansion=base,european&rulings=on&lang=de')
    await expect(searchBox(page)).toHaveValue('heron')
    await expect(page.locator('html')).toHaveAttribute('lang', 'de')
    await page.goto(`./card/${AVOCET}#range`)
    const sheet = page.getByRole('dialog')
    await expect(sheet.locator('.sheet')).toBeVisible()
    // The note beside a ruling, under the mouse and with the focus: shown, and not pressed.
    const mark = sheet.locator('app-ruling-note button.mark').first()
    await mark.hover()
    await expect(sheet.locator('app-ruling-note a.original').first()).toBeVisible()
    await page.mouse.move(0, 0)
    await mark.focus()
    await page.keyboard.press('Tab')
    // The page scrolled to its end, where the part about the bird asks for its pictures and its map.
    await sheet.locator('.card-page').evaluate(scroller => scroller.scrollTo(0, scroller.scrollHeight))
    await expect(page.locator('app-bird-side nav.sx-links')).toBeVisible()
    // A rules question opened by its address: the page with its results while the site has it, and the list otherwise.
    await page.goto(`./rulings?ask=cowbird%20egg`)
    if (RULES_PAGE) await expect(page.getByRole('dialog', { name: 'Rules questions' }).locator('.finder-results .ruling').first()).toBeVisible()
    else await expect(tiles(page).first()).toBeVisible()
    await page.goBack()
    await expect(sheet.locator('.sheet')).toBeVisible()
    await page.goForward()
    await page.goto('./birdle')
    await expect(page.locator('app-daily-help dialog')).toBeVisible()
    await page.keyboard.press('Escape')
    await page.goto('./')
    await page.mouse.wheel(0, 6000)
    await expect.poll(() => tiles(page).count()).toBeGreaterThan(18)
    await page.waitForTimeout(1500)

    expect(told.controls()).toEqual([])
    // Nor which one: the colour, the nest, the habitat, the kind of card and the sets that the address set are no use of a filter.
    expect(told.members()).toEqual([])
    expect(told.plain().filter(count => count !== visit && count !== `${VISITS} p=/birdle`)).toEqual([])
    await leave(told)
  })

  test('the keyboard is a press as the pointer is: Enter and Space on a control say its name, a key that presses nothing says none', async ({ browser, baseURL }) => {
    const told = await counted(browser, baseURL)
    const { page } = told
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(firstPage(page))
    // Tab to the search field and on, an arrow key in it: nothing is used.
    await searchBox(page).focus()
    await page.keyboard.press('ArrowLeft')
    await page.keyboard.press('Tab')
    await page.waitForTimeout(300)
    expect(told.controls()).toEqual([])

    // The button of the filters, which stand open beside the list when a wide page opens: Enter
    // on it hides them and Space shows them again, and each says so.
    await filtersButton(page).focus()
    await page.keyboard.press('Enter')
    await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'false')
    await page.keyboard.press('Space')
    await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'true')
    await expect(filtersFrame(page)).toBeVisible()
    await tile(page, 'seed').focus()
    await page.keyboard.press('Space')
    await tile(page, 'bowl nest').focus()
    await page.keyboard.press('Enter')
    // A key that types nothing into a field of a range says nothing; a digit does.
    await rangeField(page, 'points', 'to').focus()
    await page.keyboard.press('ArrowLeft')
    await page.keyboard.press('5')
    await page.locator('app-site-band a.daily-link').focus()
    await page.keyboard.press('Tab')
    await tiles(page).first().locator('mat-card').focus()
    await page.keyboard.press('Enter')
    const sheet = page.getByRole('dialog')
    await expect(sheet.locator('.sheet')).toBeVisible()
    // A button of the pair in the page's bar, which is there with the bar: Enter on it brings its container up to the bar.
    const toBird = sheet.locator('app-card-page-bar').getByRole('button', { name: 'Bird', exact: true })
    await expect(toBird).toBeVisible()
    await toBird.focus()
    await page.keyboard.press('Enter')
    await expect(sheet.locator('#page-bird')).toBeFocused()

    await sent(told, ['filters-hidden', 'filters-opened', 'filter-food', 'filter-nest', 'filter-points', 'card-opened-bird', 'card-page-jump'])
    await expectOnlyNames(told)
    await leave(told)
  })
})

// The six tiles that carry a count of the list and the rulings switch are real buttons: a browser clicks a button
// at Space and at Enter, and the count hears a click. Each way of pressing has a page load of its
// own, since a name leaves once after a load, and each is held to the same requests: the name of
// the control once, in the order of first use, and after the names which count it was, once for
// each. Every control is pressed a second time the same way, which says nothing again. The food
// at the end is how the test knows that nothing more is on its way: names leave in the order of
// their uses, so whatever a second press had said would have left before the food's.
test.describe('the six counts of the list and the rulings switch are buttons', () => {
  const WAYS: [string, (page: Page, control: Locator) => Promise<void>][] = [
    ['by a pointer', (_page, control) => control.click()],
    ['with Space', async (page, control) => { await control.focus(); await page.keyboard.press('Space') }],
    ['with Enter', async (page, control) => { await control.focus(); await page.keyboard.press('Enter') }],
  ]
  for (const [way, press] of WAYS)
    test(`pressed ${way}: the control's name once, and which count it was once, also when each is pressed again`, async ({ browser, baseURL, isMobile }) => {
      const told = await counted(browser, baseURL)
      const { page } = told
      await page.goto('./')
      await expect(tiles(page)).toHaveCount(firstPage(page))
      // On a phone the filters are closed when the page opens, and the press that opens them says
      // so. Beside the list they are open with the page, which says nothing.
      await openFilters(page)
      const opened = isMobile ? ['filters-opened'] : []
      const kinds = KINDS.map(([name, key]) => ({ at: tile(page, name), which: member('filter-card-kinds', key) }))
      const habitats = HABITATS.map(habitat => ({ at: tile(page, `${habitat} birds`), which: member('filter-habitats', habitat) }))
      const rulings = page.getByRole('switch', { name: /^\d+ Official rulings$/ })
      // A press is drawn after its click, so each is waited for: a kind of card out of the list
      // and in it again, a habitat that filters and then leaves its birds out, the switch on and off.
      for (const { at } of kinds) {
        await expect(at).toHaveAttribute('aria-pressed', 'true')
        await press(page, at)
        await expect(at).toHaveAttribute('aria-pressed', 'false')
        await press(page, at)
        await expect(at).toHaveAttribute('aria-pressed', 'true')
      }
      for (const { at } of habitats) {
        await expect(at).toHaveAttribute('aria-pressed', 'false')
        await press(page, at)
        await expect(at).toHaveAttribute('aria-pressed', 'true')
        await expect(at).toHaveAttribute('data-state', '1')
        await press(page, at)
        await expect(at).toHaveAttribute('data-state', '2')
      }
      await expect(rulings).toHaveAttribute('aria-checked', 'false')
      await press(page, rulings)
      await expect(rulings).toHaveAttribute('aria-checked', 'true')
      await press(page, rulings)
      await expect(rulings).toHaveAttribute('aria-checked', 'false')
      await tile(page, 'seed').click()

      const which = [...kinds, ...habitats].map(each => each.which)
      await expect.poll(() => sinceLoad(told), { message: `the seven controls pressed ${way}, twice each, and a food`, timeout: 15_000 })
        .toEqual([...opened, 'filter-card-kinds', 'filter-habitats', 'filter-rulings', 'filter-food'])
      await expect.poll(() => sinceLoad(told, true), { message: `which count each was, pressed ${way}, and which food`, timeout: 15_000 })
        .toEqual([...which, member('filter-food', 'seed')])
      await expectOnlyNames(told)
      await leave(told)
    })
})

test.describe('a finger', () => {
  test.skip(({ isMobile }) => !isMobile, 'a tap: the phone')

  test('a tap on a control says its name as a click does, and a finger that scrolls the page says nothing', async ({ browser, baseURL }) => {
    const told = await counted(browser, baseURL)
    const { page } = told
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(firstPage(page))
    // A finger dragged up the page: the list scrolls, and no tile under it is opened.
    const cdp = await told.context.newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 195, y: 700 }] })
    for (let step = 1; step <= 8; step++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 195, y: 700 - 50 * step }] })
      await page.waitForTimeout(16)
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await cdp.detach()
    await page.waitForTimeout(500)
    expect(told.controls()).toEqual([])
    await expect(page.getByRole('dialog')).toHaveCount(0)

    await page.evaluate(() => scrollTo(0, 0))
    // A tap on the button shows the filters, in the list's place, and a second tap hides them
    // again, which brings the list back: each tap says what it did.
    await filtersButton(page).tap()
    await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'true')
    await expect(filtersFrame(page)).toBeVisible()
    await tile(page, 'wetland birds').tap()
    await tile(page, 'seed').tap()
    await tile(page, 'seed').tap()
    await filtersButton(page).tap()
    await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'false')
    await expect(tiles(page).first()).toBeVisible()
    await tiles(page).first().tap()
    await expect(page.getByRole('dialog').locator('.sheet')).toBeVisible()

    await sent(told, ['filters-opened', 'filter-habitats', 'filter-food', 'filters-hidden', 'card-opened-bird'])
    await expectOnlyNames(told)
    await leave(told)
  })
})

// The counter takes four requests a second from one browser and refuses the fifth. Twenty controls
// pressed in one moment are twenty names, each sent, four in any second.
test('twenty controls pressed in one moment: every name is sent, in the order of the presses, and never more than four in a second', async ({ browser, baseURL, isMobile }) => {
  test.skip(isMobile, 'what is sent does not depend on the window: the desktop project')
  const told = await counted(browser, baseURL, { consent: 'denied' })
  const { page } = told
  await staysHere(told.context)
  // A list with a few rulings, some birds and a bonus card on it.
  await page.goto('./?find=falcon&rulings=on')
  await expect(tiles(page).first()).toBeVisible()
  await expect(page.locator('app-ruling-card a[target="_blank"]').first()).toBeAttached()
  for (const kind of ['bird', 'bonus']) await expect(page.locator(`.card-tile app-${kind}-card`).first()).toBeAttached()
  // In a wide window the filters stand open beside the list when the page opens, which says nothing.
  await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'true')
  await expect(tile(page, 'Oceania expansion')).toBeVisible()
  await expect.poll(told.plain).toEqual([visit])
  await sent(told, [])
  // The visit has left more than a second ago: the next four leave at once.
  await page.waitForTimeout(1500)
  const left: { at: number, name: string }[] = []
  page.on('request', request => {
    if (COUNTER.test(request.url())) left.push({ at: Date.now(), name: new URL(request.url()).searchParams.get('p') })
  })

  // The fourth press is a link that the router follows from the list: the link to the rules
  // question page while the site has that page (src/app/store/rules-page.ts), and otherwise a
  // link to a card under a ruling of the list.
  await expect(page.locator(RULES_PAGE ? 'app-site-band a.finder-link' : 'app-ruling-card a.card-link').first()).toBeAttached()
  const pressed = await page.evaluate(rulesPage => {
    const names: string[] = []
    const one = (selector: string) => document.querySelector<HTMLElement>(selector)
    // A tile by the words its name begins with: a pack is on from the start, and its name says so after them.
    const named = (name: string) => one(`button.tile[aria-label^="${name}"]`)
    const inGroup = (group: string, control: string) => one(`section[aria-labelledby="fg-${group}"] ${control}`)
    // Something typed into a field: the field's own event, with a digit in the field.
    const typed = (field: HTMLInputElement, digit: string) => {
      field.value = digit
      field.dispatchEvent(new InputEvent('input', { bubbles: true }))
    }
    // What is on the list first, while the list is as it was loaded: the presses after it change it.
    const press: [string, () => void][] = [
      ['link-source', () => one('app-ruling-card a[target="_blank"]').click()],
      ['card-opened-bird', () => one('.card-tile mat-card:has(app-bird-card)').click()],
      ['card-opened-bonus', () => one('.card-tile mat-card:has(app-bonus-card)').click()],
      rulesPage ? ['rules-link', () => one('app-site-band a.finder-link').click()] : ['card-link', () => one('app-ruling-card a.card-link').click()],
      ['filter-power', () => named('pink power').click()],
      ['filter-food', () => named('fish').click()],
      ['filter-nest', () => named('bowl nest').click()],
      ['filter-beak', () => named('beak pointing left').click()],
      ['filter-packs', () => named('British Birds promo pack').click()],
      ['filter-rulings', () => one('.rulings-toggle').click()],
      ['filter-card-kinds', () => one('.stats-entry').click()],
      ['filter-habitats', () => Array.from(document.querySelectorAll<HTMLElement>('.stats-entry')).pop().click()],
      ['filter-eggs', () => inGroup('eggs', 'button.step').click()],
      ['filter-points', () => typed(one('#points-from') as HTMLInputElement, '4')],
      ['filter-wingspan', () => inGroup('wingspan', 'button.pill').click()],
      ['filter-food-cost', () => inGroup('cost', 'button.step').click()],
      ['filter-expansions', () => Array.from(document.querySelectorAll<HTMLElement>('section[aria-labelledby="fg-expansions"] button.tile')).pop().click()],
      ['search-typed', () => one('app-search input.main-field').dispatchEvent(new InputEvent('input', { bubbles: true }))],
      ['filter-reset', () => one('button[aria-label="Reset all filters"]').click()],
      ['language-opened', () => one('app-language-picker .language-button').click()],
    ]
    const began = performance.now()
    for (const [name, go] of press) {
      go()
      names.push(name)
    }
    return { names, took: performance.now() - began }
  }, RULES_PAGE)
  expect(pressed.names.length).toBe(20)
  expect(pressed.took, 'the twenty presses were made within a second').toBeLessThan(1000)

  await expect.poll(told.controls, { timeout: 15_000 }).toEqual(pressed.names)
  // The twenty names are the first twenty requests after the presses, as they were before a name
  // said which one: which colour, which food and so on wait until every other name has left.
  expect(left.slice(0, 20).map(({ name }) => name), 'the first twenty requests to the counter after the presses').toEqual(pressed.names)
  // All of them within the five seconds the last may wait.
  expect(left[19].at - left[0].at).toBeLessThan(6000)
  // After them the screens that the presses drew (a bird's page, a bonus card's and the rules question
  // page, or without that page the page of the card the fourth press's link leads to: the router
  // arrives between two presses of one moment), by their fixed names: none of them
  // took a control's place. Then what says which one, in the order it came: the cards by their own
  // names, and which one each control was, for the ten that have such a name, in the order of the presses
  // (the first press was the source of a ruling, which says of itself that it is a ruling's).
  const which = [
    member('link-source', 'ruling'),
    member('filter-power', 'pink'), member('filter-food', 'fish'), member('filter-nest', 'bowl'), member('filter-beak', 'left'),
    member('filter-packs', 'promoUK'), member('filter-card-kinds', 'birds'), member('filter-habitats', 'wetland'),
    // The points were typed, which says no number; the wingspan's first pill says which pill it was.
    member('filter-wingspan', 'up-to-30'), member('filter-expansions', 'americas'),
  ]
  const after = () => left.slice(20).map(({ name }) => name)
  await expect.poll(() => after().filter(name => !isView(name) && !isCard(name) && !isMet(name)), { timeout: 15_000 }).toEqual(which)
  await page.waitForTimeout(1500)
  const screens = after().filter(isView)
  expect(screens, 'the screens that were drawn').toContain(RULES_PAGE ? 'view-rulings' : 'view-card-bird')
  if (!RULES_PAGE) expect(screens, 'no screen of a page the site does not have').not.toContain('view-rulings')
  expect(after().slice(0, screens.length), 'the screens first: no name that says which one before a screen\'s fixed name').toEqual(screens)
  expect(after().slice(screens.length).filter(name => !isCard(name) && !isMet(name)), 'which one each control was, in the order of the presses').toEqual(which)
  // What the pages of the cards met without a press (a plate or none, a picture of fan art, their maps) left last of all: none
  // of it took the turn of a control, of a screen or of a name that says which one.
  const met = after().filter(isMet)
  expect(met.length, 'what the cards\' pages met').toBeGreaterThan(0)
  expect(after().slice(-met.length), 'what a page met leaves after everything else').toEqual(met)
  for (let first = 0; first + 4 < left.length; first++)
    expect(left[first + 4].at - left[first].at, `between the request ${first} and the fourth after it`).toBeGreaterThanOrEqual(1000)
  await expectOnlyNames(told)
  await leave(told)
})
