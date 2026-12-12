import { BrowserContext, Page } from '@playwright/test'
import { RULES_PAGE } from '../src/app/store/rules-page'
import { TODAY, answerOf, at, guess, helpSheet, reveal, wrongGuesses } from './daily'
import { closeFilters, expect, filtersButton, filtersOpen, languagePanel, languageRow, openFilters, searchBox, tiles } from './fixtures'
import { pill, rangeField, setChips, star, step, tile } from './filter-controls'

// A walk through the controls of the site, screen by screen, as a visitor with a pointer makes it.
//
// Two tests take it. count-controls.spec.ts takes it under the site's published name and holds
// what the count without cookies is told on the way: the name of each control, the first time it
// is used after a page has loaded. analytics-controls.spec.ts takes it at the tests' own address
// and holds what Google Analytics is told on the way, event for event with its label, for a
// visitor who accepted, and nothing for any other. Each step of the walk says both before it is
// made (`press`), so the two lists are written where the control is pressed.
//
// The walk finds a control by what a visitor finds it by (its name, its place), never by the
// attribute the count goes by: the same walk has to be the walk of a build from before the count
// knew the controls, to show that Google Analytics hears what it heard.

/** A bird whose page has every kind of control a bird's page can have: rulings of its own, related rulings, Robbie's drawing, a plate whose scan is under a licence, and the part about the bird. */
export const AVOCET = 3
/** A bird whose plate's page names no holder of the scan: its credit says "Source". */
export const ROBIN = 11
/** A bonus card with rulings. */
export const ANATOMIST = 1000

/** The link to Birdle on the list, as a screen reader names it. */
const BIRDLE_LINK = 'Birdle Guess today\'s bird Play'
/** The question the walk asks on the rules question page. */
const QUESTION = 'brown-headed cowbird lay egg'
/** The id of the first ruling of the list the walk loads (the cowbirds, with the rulings shown), and of the first result of that question: what Analytics is told of their sources. */
const FIRST_RULING = '20200109a'
const FIRST_RESULT = '20200109b'

export interface Walked {
  /** A page is about to be loaded: every control is counted anew after it, and Analytics is told of the page. */
  load(): void
  /**
   * A control is about to be used: the name the count is told for it the first time after a page
   * load (none for a control that is not counted), and what Google Analytics hears of the press,
   * each event as `name` or `name label=…`.
   */
  press(control: string | null, ...google: string[]): void
  /** Something else is about to happen that Analytics hears of and that is no press of a control: a page that tells of itself. */
  hears(...google: string[]): void
}

/** What a walk said, as the two lists the tests hold the site to. */
export interface Said extends Walked {
  /** The names the count is told, in the order of first use after each page load. */
  names: string[]
  /** What Google Analytics is told, event by event, a page view for each load. */
  google: string[]
}

export function listens(): Said {
  let since = new Set<string>()
  const said: Said = {
    names: [], google: [],
    load() {
      since = new Set()
      said.google.push('page_view')
    },
    press(control, ...google) {
      if (control && !since.has(control)) {
        since.add(control)
        said.names.push(control)
      }
      said.google.push(...google)
    },
    hears(...google) {
      said.google.push(...google)
    },
  }
  return said
}

/**
 * A link that leaves the site opens a tab of its own, and the tests refuse every request to
 * another host. So a press on such a link is kept from opening anything: the click is the click
 * it was for whoever listens on the link or on the page, and the browser then follows nothing.
 */
export const staysHere = (context: BrowserContext) => context.addInitScript(() => addEventListener('click', event => {
  if ((event.target as Element).closest?.('a[target="_blank"]')) event.preventDefault()
}, true))

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
/**
 * The walk leaves the page it is on for another that it loads. Four requests go to the counter in
 * a second, so a name can wait for its turn, a control's for a second and a tenth at the most
 * since the screens and the cards have names too, and a page that is left takes with it what
 * still waits. The walk gives the page that long first, as a visitor who goes on reading does.
 */
const rested = (page: Page) => page.waitForTimeout(1200)
const closeCard = async (page: Page) => {
  await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

/**
 * The groups of tiles of the filters: the name the count has for the group, and the group's tiles,
 * each by what it is called and by what the search form's own query calls it, which is what the
 * count is told the tile by. A tile of the filters tells Google Analytics nothing.
 */
export const ROWS: [string, [string, string][]][] = [
  ['filter-power', [['brown power', 'brown'], ['pink power', 'pink'], ['white power', 'white'], ['teal power', 'teal'], ['yellow power', 'yellow']]],
  ['filter-food', [['invertebrate', 'invertebrate'], ['seed', 'seed'], ['fruit', 'fruit'], ['fish', 'fish'], ['rodent', 'rodent'],
    ['nectar', 'nectar'], ['wild (food)', 'wild (food)'], ['no-food', 'no-food']]],
  ['filter-nest', [['bowl nest', 'bowl'], ['cavity nest', 'cavity'], ['ground nest', 'ground'], ['platform nest', 'platform'],
    ['wild nest', 'wild'], ['no nest', 'none']]],
  ['filter-beak', [['beak pointing left', 'left'], ['beak pointing right', 'right'], ['Beak direction: Neither', 'neither']]],
  ['filter-packs', [['Additional Asian Avians promo pack', 'promoAsia'], ['British Birds promo pack', 'promoUK'],
    ['Birds of Canada promo pack', 'promoCA'], ['Birds of Continental Europe promo pack', 'promoEurope'],
    ['Birds of New Zealand promo pack', 'promoNZ'], ['Birds of U.S.A. promo pack', 'promoUS']]],
]
/** An event as the lists of this file write it: its name, and its label where it has one. */
export const heard = (event: string, label = '') => label ? `${event} label=${label}` : event
/** The two groups of steps, each by the name the count has for it: a step says that name and no number. */
export const STEPS: [string, 'eggs' | 'cost'][] = [['filter-eggs', 'eggs'], ['filter-food-cost', 'cost']]
/**
 * The two typed ranges, each by the name the count has for it, with the pills under its fields:
 * the words on each pill and the pill's fixed label, which is what the count is told a pill by.
 * The button for the flightless birds stands after the wingspan's pills and says `flightless`.
 */
export const RANGES: [string, 'points' | 'wingspan', [string, string][]][] = [
  ['filter-points', 'points', [['0–2', '0-2'], ['3–4', '3-4'], ['5–6', '5-6'], ['7–9', '7-9']]],
  ['filter-wingspan', 'wingspan', [['up to 30', 'up-to-30'], ['31–40', '31-40'], ['41–50', '41-50'], ['51–65', '51-65'],
    ['66–75', '66-75'], ['76–100', '76-100'], ['over 100', 'over-100']]],
]
/** What the count is told of the button for the flightless birds. */
export const FLIGHTLESS = 'flightless'
/** The tiles of the three kinds of card, by what each is called and by what the form's query calls it. */
export const KINDS: [string, string][] = [['bonus cards', 'bonuses'], ['hummingbirds', 'hummingbirds'], ['birds', 'birds']]
export const HABITATS = ['forest', 'grassland', 'wetland']
/** The tiles of the expansions, by what each is called and by what the form's query calls it. */
export const SETS: [string, string][] = [
  ['Base game', 'core'], ['European expansion', 'european'], ['Oceania expansion', 'oceania'], ['Asia', 'asia'], ['Americas expansion', 'americas'],
]

/** Presses the tiles of the expansions that are named. */
export async function pickSets(page: Page, names: string[]) {
  for (const name of names) await tile(page, name).click()
}

/**
 * The search row and the filters: the search field with the button that clears it, the buttons that
 * show and hide the filters, the language picker's button, and every control of the form that is
 * counted, two buttons of each row.
 */
export async function panel(page: Page, said: Walked) {
  said.load()
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)

  // The search field: something typed into it, a press on it, and the button that clears it, which
  // stands in the field and is a press on the field to Analytics, as it always was.
  said.press('search-typed')
  await searchBox(page).pressSequentially('heron')
  await expect(page).toHaveURL(/find=heron/)
  said.press(null, 'Main search')
  await searchBox(page).click()
  said.press('search-cleared', 'Main search')
  await page.getByRole('search').getByRole('button', { name: 'Clear', exact: true }).click()
  await expect(searchBox(page)).toHaveValue('')

  // The filters. Beside the list they are open when the page opens, which is no press and says
  // nothing: there the button hides them first. A press that opens them says so.
  if (await filtersOpen(page)) {
    said.press('filters-hidden')
    await closeFilters(page)
  }
  said.press('filters-opened')
  await openFilters(page)

  // The field of the bonus cards: a press on it, and a card picked from its list. The keyboard is
  // put on the field first, which lifts the field's label off the box the press is made on.
  const bonus = page.getByRole('combobox', { name: 'Search birds by applicable bonus cards' })
  await bonus.focus()
  said.press(null, 'Search by bonus cards')
  await bonus.click()
  // Analytics is told of the field once more at the pick, as it always was.
  said.press('bonus-filter', 'Search by bonus cards')
  await page.locator('mat-option.bonus-card-option').first().click()
  await expect(page.locator('mat-chip-row')).toHaveCount(1)

  // Of each group of tiles its first tile and its last. A tile tells Analytics nothing.
  for (const [name, tiles] of ROWS)
    for (const [pressed] of [tiles[0], tiles[tiles.length - 1]]) {
      said.press(name)
      await tile(page, pressed).click()
    }

  // A step of the eggs and of the food cost, by its number.
  for (const [name, of] of STEPS) {
    said.press(name)
    await step(page, of, 2).click()
  }
  // A typed range: a number typed into a field, and a pill under the fields.
  for (const [name, of, pills] of RANGES) {
    said.press(name)
    await rangeField(page, of, 'from').pressSequentially('2')
    await pill(page, of, pills[1][0]).click()
  }
  // The birds whose wingspan is printed as a star: the wingspan's name once more, which was said.
  await star(page).click()

  said.press('filter-rulings', 'Toggle rulings')
  await page.locator('.rulings-toggle').click()

  for (const [name] of [KINDS[0], KINDS[2]]) {
    said.press('filter-card-kinds')
    await tile(page, name).click()
  }
  for (const habitat of [HABITATS[0], HABITATS[2]]) {
    said.press('filter-habitats')
    await tile(page, `${habitat} birds`).click()
  }

  // The language picker, among the filters: opened by its button, and closed again with nothing picked.
  said.press('language-opened')
  await page.getByRole('button', { name: 'Language: English', exact: true }).click()
  await expect(languageRow(page, 'Deutsch')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(languagePanel(page)).toHaveCount(0)

  said.press('filter-expansions')
  await pickSets(page, ['European expansion', 'Americas expansion'])

  // A chip of what is set, in the row with the count: its press takes its filter off. The chips
  // are not drawn while the filters stand in the list's place, so there the list is shown first.
  const narrow = await page.locator('app-search .dock .show-cards').isVisible()
  if (narrow) {
    said.press('filters-show-cards')
    await page.locator('app-search .dock .show-cards').click()
    await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'false')
  }
  said.press('filter-chip')
  await setChips(page).first().click()
  if (narrow) {
    said.press('filters-opened')
    await openFilters(page)
  }

  said.press('filter-reset', 'Reset filter')
  await button(page, 'Reset all filters').click()

  // In the list's place the filters have a button at their foot that closes them and shows the
  // list. Beside the list there is no such button. And the button that showed them hides them.
  const showCards = page.locator('app-search .dock .show-cards')
  if (await showCards.isVisible()) {
    said.press('filters-show-cards')
    await showCards.click()
    await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'false')
    said.press('filters-opened')
    await openFilters(page)
    said.press('filters-hidden')
    await closeFilters(page)
  }
}

/** The list: a tile of each kind of card, a ruling among the cards, a bonus card's dialog, and the link to the rules question page with what it opens. */
export async function list(page: Page, said: Walked) {
  said.load()
  // A search that lists a few rulings and, after them, a few birds.
  await page.goto('./?find=cowbird&rulings=on')
  await expect(tiles(page).first()).toBeVisible()
  // The page scrolled to its end: no control. A list this short shows every card it has, so it takes no
  // next cards at the scroll, and Analytics, which is told of each time the list does, is told nothing either.
  said.press(null)
  await page.mouse.wheel(0, 4000)
  await page.waitForTimeout(400)
  // A ruling among the cards: its source. Analytics is told the ruling's id with it, as it always was.
  said.press('link-source', heard('Ruling source', FIRST_RULING))
  await page.locator('app-ruling-card').first().locator('a[target="_blank"]').first().click()
  // A card the ruling applies to, by its link under the ruling. Analytics is told the card's name with it, as it always was.
  const applies = page.locator('app-ruling-card a.card-link').first()
  said.press('card-link', heard('Ruling card link', (await applies.innerText()).trim()))
  await applies.click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await closeCard(page)

  // Two tiles of birds, one after the other.
  for (const tile of [0, 1]) {
    said.press('card-opened-bird', `Bird detail label=${await tiles(page).nth(tile).locator('mat-card').getAttribute('aria-label')}`)
    await tiles(page).nth(tile).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await closeCard(page)
  }

  await rested(page)
  said.load()
  await page.goto('./?kind=hummingbird')
  await expect(tiles(page).first()).toBeVisible()
  said.press('card-opened-hummingbird', `Hummingbird detail label=${await tiles(page).first().locator('mat-card').getAttribute('aria-label')}`)
  await tiles(page).first().click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await closeCard(page)

  await rested(page)
  said.load()
  await page.goto('./?kind=bonus')
  await expect(tiles(page).first()).toBeVisible()
  said.press('card-opened-bonus', 'Bonus detail label=Bonus')
  await tiles(page).first().click()
  const card = page.getByRole('dialog')
  await expect(card).toBeVisible()
  // The first bonus card has rulings: the source of one, in the card's dialog.
  said.press('link-source')
  await card.locator('.ruling .marks a[target="_blank"]').first().click()
  await closeCard(page)

  // The link to the rules question page, a question, and the source of a ruling it shows: only
  // while the site has that page (src/app/store/rules-page.ts). Without it the list has no such
  // link, and the walk of the list ends here.
  if (!RULES_PAGE) return
  said.press('rules-link', 'Rules questions')
  await page.getByRole('link', { name: /Rules question\?/ }).click()
  const finder = page.getByRole('dialog', { name: 'Rules questions' })
  await expect(finder).toBeVisible()
  said.press(null, 'Rules question')
  await finder.getByRole('textbox', { name: 'Ask a rules question' }).click()
  await finder.getByRole('textbox', { name: 'Ask a rules question' }).fill(QUESTION)
  const source = finder.locator('.finder-results a.source').first()
  await expect(source).toBeVisible()
  said.press('link-source', heard('Ruling source', FIRST_RESULT))
  await source.click()
  await finder.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(finder).toHaveCount(0)
}

/** A bird's page: its folds, the note beside a ruling, and every kind of link that leaves the site. */
export async function birdPage(page: Page, phone: boolean, said: Walked) {
  said.load()
  await page.goto(`./card/${AVOCET}`)
  const sheet = page.getByRole('dialog')
  await expect(sheet.locator('.sheet')).toBeVisible()

  said.press('card-words-fold')
  await sheet.locator('details.fold > summary').click()
  await expect(sheet.locator('details.fold')).toHaveAttribute('open', '')
  // Closed again: the same control.
  said.press('card-words-fold')
  await sheet.locator('details.fold > summary').click()

  // The species links under the card: two of them.
  const species = sheet.locator('app-species-links a')
  await expect(species.first()).toBeVisible()
  for (const link of [0, 1]) {
    said.press('link-species')
    await species.nth(link).click()
  }

  if (phone) {
    // On a phone the rulings a card shares with others are under a fold of their own.
    said.press('related-rulings-fold')
    await sheet.locator('details.related > summary').click()
    await expect(sheet.locator('details.related')).toHaveAttribute('open', '')
  }

  // A ruling of the card's own: its source, the mark of its note, and the original the note links to.
  const ruling = sheet.locator('.rulings .ruling').first()
  said.press('link-source')
  await ruling.locator('.marks > a[target="_blank"]').click()
  said.press('ruling-note')
  await ruling.locator('app-ruling-note button.mark').click()
  const original = ruling.locator('app-ruling-note a.original')
  await expect(original).toBeVisible()
  said.press('link-source')
  await original.click()
  await page.keyboard.press('Escape')
  await expect(original).toBeHidden()

  // The "Fan art" part: the credit of Robbie's drawing, and the link to the form.
  said.press('link-source')
  await sheet.locator('app-fan-art figcaption a[target="_blank"]').first().click()
  said.press('fan-art-submit')
  await sheet.locator('app-fan-art .submit a').click()

  // The plate's credit: the scan's page, and the licence the scan is under.
  const credit = sheet.locator('app-page-plate figcaption')
  await expect(credit.locator('.source a')).toBeVisible()
  said.press('link-source')
  await credit.locator('.source a').click()
  said.press('link-source')
  await credit.locator('.licence a').click()
}

/** The part about the bird at the end of a bird's page: a name of its row, a small "i", a source and the bird's pages elsewhere. */
export async function birdPart(page: Page, said: Walked) {
  said.load()
  await page.goto(`./card/${AVOCET}`)
  const part = page.locator('app-bird-side')
  await expect(part.locator('nav.sx-jump a').first()).toBeAttached()

  for (const name of [1, 2]) {
    said.press('bird-part-jump')
    await part.locator('nav.sx-jump a').nth(name).click()
  }

  // Two of the small "i", each with its box, closed again by its own "Close".
  for (const mark of [0, 1]) {
    said.press('bird-part-box')
    const i = part.locator('button.i').nth(mark)
    await i.click()
    const box = part.locator(`[id="${await i.getAttribute('popovertarget')}"]`)
    await expect(box).toBeVisible()
    said.press(null)
    await box.locator('button[popovertargetaction="hide"]').click()
    await expect(box).toBeHidden()
  }

  // A source in the list at the part's end, and the bird's pages on other sites. (A box that is
  // closed holds links too, which nobody can press. The last link inside the part's element is not
  // the part's: the page puts the way to the form that corrects the part after it, which is not counted.)
  said.press('link-source')
  await part.locator('main a[target="_blank"]:not(nav.sx-links a):visible').last().click()
  said.press('link-species')
  await part.locator('nav.sx-links a').first().click()
}

/** Birdle, from the link on the list: its two sheets, a hint, a game played to its end, and what the solved page offers. */
export async function birdle(page: Page, said: Walked) {
  const answer = answerOf()['Common name']
  const number = `puzzle_number=${TODAY}`
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.clock.install({ time: at() })
  said.load()
  await page.goto('./')
  await expect(tiles(page).first()).toBeVisible()

  // The band: its link to the list, which a window from 1024px wide has, and the door "Cards". Both
  // lead to the list, where the page is, so nothing moves but the page, to its top.
  const home = page.getByRole('link', { name: 'Wingsearch, unofficial fan site: all cards', exact: true })
  if (await home.isVisible()) {
    said.press('home-link')
    await home.click()
  }
  said.press('cards-link')
  await page.getByRole('navigation', { name: 'Parts of the site' }).getByRole('link', { name: 'Cards', exact: true }).click()
  await expect(tiles(page).first()).toBeVisible()

  said.press('birdle-link')
  said.hears(`puzzle_view ${number}`)
  await page.getByRole('link', { name: BIRDLE_LINK, exact: true }).click()
  await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
  // A newcomer is shown how to play, by the page itself.
  await helpSheet(page).getByRole('button', { name: 'Start guessing' }).click()

  said.press('birdle-sheet')
  await page.locator('.open-help').click()
  await helpSheet(page).locator('button.done').click()
  said.press('birdle-sheet')
  await page.locator('.open-stats').click()
  await page.locator('app-daily-stats .done').click()

  said.hears(`puzzle_start ${number}`, ...[1, 2, 3].map(guessed => `puzzle_guess ${number} guess_number=${guessed}`))
  for (const name of wrongGuesses(3)) await guess(page, name)
  said.press('birdle-hint')
  await page.locator('button.hint').click()

  said.hears(`puzzle_guess ${number} guess_number=4`, `puzzle_solved ${number} guesses=4`)
  await guess(page, answer)
  await expect(reveal(page).locator('.result')).toBeVisible()
  said.press('birdle-share', `puzzle_share ${number}`)
  await reveal(page).locator('button.share').click()
  await expect(reveal(page).locator('.share-note')).toBeVisible()
  said.press('birdle-sheet')
  await reveal(page).locator('button.results').click()
  await page.locator('app-daily-stats .done').click()
}
