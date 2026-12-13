import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Page } from '@playwright/test'
import { closeFilters, test, expect } from './fixtures'
import { goOnTo, shows } from './open-page'
import { workbookOnly } from './workbook-only'
import {
  atRest, BONUS, Drawn, factsOf, inLanguage, judge, LANGUAGES, linesOf, OWN_CARD, readCards, ROW_CARDS, showBonusCard, STRIP_CARDS, TILES,
} from './card-texts'

// A bonus card holds its texts: no text of a card lies on another text of it and none leaves the card.
//
// The card's condition used to be the one text of a card that was not fitted to it. A card that is too
// full squeezes the box of its condition, and the condition's lines then ran on over the card's
// points: a whole line of them on the Dutch Forest, Grassland and Wetland Ranger, on the Ukrainian
// Forest, Grassland and Wetland Data Analyst and on five Japanese cards, in every place a card is
// drawn. And what a full card could not hold left it at its lower edge: the share of cards on nine
// English tiles of the list, a scoring line on the Japanese Cartographer.
//
// Every bonus card is read here, in every language of i18n/languages.json (a language that joins that
// list brings its tests with it, and no line here names a language), at the two sizes of the
// projects, in the four places the site draws a bonus card:
//   the list            its tile, with every other kind of card switched off;
//   its own page        the card that the address card/<id> opens;
//   the row             the compatible cards beside that card (under it on a phone);
//   a bird's page       the compatible bonus cards of a bird, on birds chosen so that every card
//                       that can stand there does, in that language.
// card-texts.ts has the measure, in words, and what it cannot see.
//
// English is held to more: each card's condition is drawn as it was before the condition was fitted
// (room-on-a-bonus-card.english.json, read on the site as it was then, in every place at both sizes).
// Every drawing of it has no size that a fit wrote, its size is the part of its card's height that the
// stylesheet asks for, and it has the lines it had: so a change of the fit that moves an English
// condition fails here. The record holds no px. A card of a bird's page is as wide as that page leaves
// it (at 1280px narrower on the page of a bird without a historical plate), and so is its condition:
// held in px, the record went red with the birds the test happens to read and with no change of the fit.
// e2e/README.md says what a line of the record is and what to do when a test here says that a line
// no longer fits.
//
// A card's own page is reached inside the open page for every card of a test but the first (as Back
// and Forward reach it), and so is a bird's page (open-page.ts). On 9 Dec 2026 every text of every card
// was read on both roads, in every language at both sizes: no size and no place of a line differed.
//
// How long: a test is a language and a place or two, and the cards' own pages are a test for every 31
// cards. On that day, on a busy machine with two workers, in two runs, the list with the birds' pages
// took 4 to 7.5 s, the own pages of 31 cards with their rows 8.4 to 15.6 s, and a test of made-up
// words 2.2 to 6.2 s.

type Place = 'list' | 'own page' | 'row' | 'bird\'s page'

/**
 * How every English condition was drawn before the fit: by project, place and card, its size as a
 * percentage of its card's height (the stylesheet's `cqh`) and its lines.
 */
const ENGLISH: Record<string, Record<string, Record<string, [number, number]>>> =
  JSON.parse(readFileSync(join(__dirname, 'room-on-a-bonus-card.english.json'), 'utf8'))

/** A condition as it is drawn: its size as a percentage of its card's height, its lines, and the size a fit wrote on it. */
interface Reading { ofCard: number, lines: number, fitted: string }

/** How far a size may be from the record's, in percent of the card's height: an eighth of a px on the tallest card. */
const NEAR = 0.02

/** The least size of a condition as a share of the size its stylesheet asks for, read where the card says it. */
const LEAST_SHARE = Number(/^export const CONDITION_LEAST_SHARE = (0\.\d+)$/m
  .exec(readFileSync(join(__dirname, '..', 'src/app/bonus-card/bonus-card.component.ts'), 'utf8'))?.[1])

// What the fit cannot mend, by name: a card whose texts do not fit it at their least sizes. Each
// line is `project language place card` and what the measure says of it. A card that is here and
// fits, and a card that does not fit and is not here, both fail: the list is held as it is.
const DOES_NOT_FIT: Record<string, string[]> = {
}

const cookies = (language: string, baseURL: string) => [
  { name: 'consent', value: 'denied', url: baseURL },
  ...(language === 'en' ? [] : [{ name: 'language', value: language, url: baseURL }]),
]

/** What a pass over one place found, a card a line. */
class Found {
  readonly faults: Record<string, string[]> = {}
  readonly conditions: Record<string, Record<string, Reading[]>> = {}

  constructor(private readonly project: string, private readonly language: string) {}

  /**
   * Takes a drawn card of `place`. A card that a place draws more than once (a row's card stands beside
   * many cards, a card of a bird's page on many birds' pages) is judged every time, and its condition
   * is noted every time.
   */
  add(place: Place, id: number, card: Drawn) {
    const { faults } = judge(card)
    if (faults.length) this.faults[`${this.project} ${this.language} ${place} ${id}`] = faults
    const condition = card.texts.find(text => text.name === 'condition')
    ;((this.conditions[place] ??= {})[id] ??= [])
      .push({ ofCard: 100 * condition.size / card.height, lines: linesOf(condition).length, fitted: condition.fitted })
  }

  ids(place: Place): number[] {
    return Object.keys(this.conditions[place] ?? {}).map(Number).sort((a, b) => a - b)
  }

  /** The cards of the list above that are of this project and language, and of these places. */
  known(places: Place[]): Record<string, string[]> {
    return Object.fromEntries(Object.entries(DOES_NOT_FIT)
      .filter(([key]) => places.some(place => key.startsWith(`${this.project} ${this.language} ${place} `))))
  }
}

/**
 * Holds each English condition to being drawn as it was before the fit: every card on record for a
 * place, or with `among` those of them that a test's own cards can show there. A drawing fits its
 * line of the record when no fit wrote a size on the condition, its size is the record's part of the
 * card's height and it has the record's lines.
 */
function asBefore(found: Found, project: string, places: Place[], among?: number[]) {
  const record = `${project} of room-on-a-bonus-card.english.json`
  for (const place of places) {
    const before = ENGLISH[project][place]
    const now = found.conditions[place] || {}
    // A card that came to the site after the record was read has no line. It is named with the line
    // it would have as it is drawn, and whether a fit made its condition smaller.
    const unknown = Object.keys(now).filter(id => !before[id]).map(id => {
      const [first] = now[id]
      return `"${id}": [${+first.ofCard.toFixed(1)}, ${first.lines}]` + (first.fitted ? `, and the fit made it ${first.fitted}` : '')
    })
    expect(unknown, `cards without a line under "${place}" in ${record}, each as it is drawn now`).toEqual([])
    if (!among) {
      const undrawn = Object.keys(before).filter(id => !now[id])
      expect(undrawn, `cards with a line under "${place}" in ${record} that were not drawn there`).toEqual([])
    } else if (place === 'own page') expect(Object.keys(now), 'the cards whose own pages were read').toEqual(among.map(String))
    // The first drawing of a card that does not fit its line, and why: a size that a fit wrote is the
    // fit's doing; anything else is the stylesheet's or the place's.
    const moved = Object.keys(now).flatMap(id => {
      const [ofCard, lines] = before[id]
      const other = now[id].find(drawn => drawn.fitted || Math.abs(drawn.ofCard - ofCard) > NEAR || drawn.lines !== lines)
      if (!other) return []
      return [`${id}: on record ${ofCard}% of the card's height in ${lines} lines, drawn ${+other.ofCard.toFixed(2)}% in ${other.lines}`
        + (other.fitted ? `, made ${other.fitted} by the fit` : ', with no size written by the fit')]
    })
    expect(moved, `English conditions that are not drawn as before the condition was fitted, ${place}`).toEqual([])
  }
}

const everyId = BONUS.map(card => card.id).sort((a, b) => a - b)

// The cards' own pages are a test for so many cards, so that a card more is in time a test more and
// no test gets longer.
const OWN_PAGES_A_TEST = 31
const OWN_PAGES = Array.from({ length: Math.ceil(everyId.length / OWN_PAGES_A_TEST) },
  (_, at) => everyId.slice(at * OWN_PAGES_A_TEST, (at + 1) * OWN_PAGES_A_TEST))

for (const language of LANGUAGES) {
  test.describe(`bonus cards in ${language}`, () => {
    const facts = factsOf(language)

    test.beforeEach(async ({ context, baseURL }) => {
      await context.addCookies(cookies(language, baseURL))
    })

    test('no text lies on another or leaves its card, in the list and on the birds\' pages', async ({ page }, testInfo) => {
      const found = new Found(testInfo.project.name, language)

      await page.goto('./?kind=bonus')
      await inLanguage(page, language)
      // The list is read across the page, as it was read when the record of the English conditions was
      // made: in a wide window the filters stand beside the list when the page opens, and are hidden first.
      await closeFilters(page)
      // The list draws 18 cards and the next 18 when its end comes into view.
      await expect(async () => {
        await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
        expect(await page.locator(TILES).count()).toBe(BONUS.length)
      }).toPass()
      await page.evaluate(atRest, TILES)
      for (const card of await page.evaluate(readCards, TILES)) {
        const id = facts.idOf(card)
        expect(id, `the card of the tile named "${card.name}"`).toBeDefined()
        found.add('list', id, card)
      }
      expect(found.ids('list'), 'the cards of the list').toEqual(everyId)

      for (const [at, bird] of facts.birds.entries()) {
        if (at) await goOnTo(page, bird)
        else {
          await page.goto(`card/${bird}`)
          await inLanguage(page, language)
          await shows(page, bird)
        }
        await page.evaluate(atRest, STRIP_CARDS)
        for (const card of await page.evaluate(readCards, STRIP_CARDS)) {
          const id = facts.idOf(card)
          expect(id, `the card named "${card.name}" on the page of bird ${bird}`).toBeDefined()
          found.add('bird\'s page', id, card)
        }
      }
      expect(found.ids('bird\'s page'), 'the cards the birds\' pages showed').toEqual(facts.inStrip)

      expect(found.faults).toEqual(found.known(['list', 'bird\'s page']))
      if (language === 'en') asBefore(found, testInfo.project.name, ['list', 'bird\'s page'])
    })

    for (const ids of OWN_PAGES) {
      const where = `on the own pages of the cards ${ids[0]} to ${ids[ids.length - 1]} and in the rows beside them`
      test(`no text lies on another or leaves its card, ${where}`, async ({ page }, testInfo) => {
        const found = new Found(testInfo.project.name, language)

        for (const [at, id] of ids.entries()) {
          await showBonusCard(page, id, card => facts.idOf(card) === id, at ? undefined : language)
          const [own] = await page.evaluate(readCards, OWN_CARD)
          found.add('own page', id, own)
          // A row's card is read beside every card it stands beside.
          const beside: number[] = []
          for (const card of await page.evaluate(readCards, ROW_CARDS)) {
            const other = facts.idOf(card)
            expect(other, `the card named "${card.name}" beside card ${id}`).toBeDefined()
            beside.push(other)
            found.add('row', other, card)
          }
          expect(beside.sort((a, b) => a - b), `the cards in the row beside card ${id}`).toEqual(facts.beside(id))
        }
        expect(found.ids('own page'), 'the cards whose own pages were read').toEqual(ids)

        expect(found.faults).toEqual(found.known(['own page', 'row']))
        if (language === 'en') asBefore(found, testInfo.project.name, ['own page', 'row'], ids)
      })
    }
  })
}

// Made-up words. The cards above are the cards as they are today; these two are worse than any of
// them, so that the fit is held where no language has brought a card yet. Each is given by answering
// the request for a language's file with that file and one condition changed: no file of the site is
// changed, and the words say that they are made up.

/** The language whose file is answered: the first of the list that has one. Which it is does not matter. */
const STAND_IN = LANGUAGES.find(code => code !== 'en')
const fileOf = (code: string) => JSON.parse(readFileSync(join(__dirname, '..', `src/assets/data/i18n/${code}.json`), 'utf8'))

/** The letters of a condition, its markup and its symbols left out. */
const lettersOf = (condition: unknown) => String(condition).replace(/<[^>]*>|\[.*?\]/g, '').length

/** The most letters a condition has in any language of the site, in the files that `read` gives. */
const mostLetters = (read: (code: string) => { bonuses?: { [id: string]: { Condition?: unknown } } }) =>
  Math.max(...LANGUAGES.flatMap(code => {
    const bonuses = code === 'en' ? {} : read(code).bonuses || {}
    return BONUS.map(card => lettersOf(bonuses[card.id]?.Condition || card.Condition))
  }))

/**
 * The most letters a condition has in any language as its workbook alone has it (workbook-only.ts):
 * the measure of the made-up words, which is then the same whatever a translation run has added to
 * a language, as the card around them is.
 */
const MOST_LETTERS = mostLetters(code => workbookOnly(fileOf(code)))

/** The most letters a condition has in any language file as it is, a machine's texts among them. */
const MOST_LETTERS_SHOWN = mostLetters(fileOf)

/** A condition of made-up words, half as long again as the longest any language's workbook has. */
const LONG_WORDS = (() => {
  let words = 'Made-up words for a test, more of them than any card has:'
  for (let n = 1; words.length < MOST_LETTERS * 1.5; n++) words += ` made-up word ${n},`
  return words.replace(/,$/, '.')
})()

/** The most rows a table has that is a card's condition. */
const MOST_ROWS = Math.max(...BONUS.map(card => (String(card.Condition).match(/<tr>/g) || []).length))

/** A made-up table of a condition, with four times the rows of the tallest table the cards have. */
const LONG_TABLE = '<table><th>Made-up</th><th>Words for a test</th>'
  + Array.from({ length: MOST_ROWS * 4 }, (_, row) => `<tr><td>Row ${row + 1}</td><td><b>${row + 1}</b> made-up words</td></tr>`).join('')
  + '</table>'

interface MadeUp {
  what: string
  /** The card whose condition is changed, and the condition it is given. */
  id: number
  condition: string
  /** The ground: what the measure says of the condition while it is drawn at the size the stylesheet asks for. */
  ground: string
}

const MADE_UP: MadeUp[] = [
  // Forest Ranger: three scoring lines, an explanation and a share of cards, the fullest card there is.
  {
    what: 'a condition longer than any language has, on a card with three scoring lines', id: 1042, condition: LONG_WORDS,
    ground: 'condition on points 1',
  },
  // Avid Asian Avian Admirer: its condition is a table.
  { what: 'a table taller than any card has', id: 1050, condition: LONG_TABLE, ground: 'condition on points 1' },
]

/**
 * Answers the stand-in language's file with one card's condition changed. The file is the language's
 * as its workbook alone has it (workbook-only.ts), so the card around the made-up words is the same
 * card whatever a translation run has added to the language.
 */
async function withCondition(page: Page, { id, condition }: MadeUp) {
  const file = workbookOnly(fileOf(STAND_IN))
  file.bonuses[id] = { ...file.bonuses[id], Condition: condition }
  await page.route(`**/assets/data/i18n/${STAND_IN}.json`, route => route.fulfill({ json: file }))
}

/** The size of every text of a card, by the text's name. */
const sizesOf = (card: Drawn) => Object.fromEntries(card.texts.map(text => [text.name, text.size]))

test.describe('bonus cards with made-up words', () => {
  test.beforeEach(async ({ context, baseURL }) => {
    await context.addCookies(cookies(STAND_IN, baseURL))
  })

  // The made-up words are measured by the workbooks, so they do not grow with a translation run.
  // They are still to be worse than every card there is: a language file whose longest condition
  // comes up to them fails here, and the words are then made longer by hand.
  // They do not follow the language files themselves because of what the fit is known not to do
  // (README, "Room on a bonus card"): a card opened from its tile is fitted while its dialog still
  // grows. With ten made-up words, where the workbooks give nine, the share of cards of this card
  // is 7px by the card's address and 8px from its tile in the desktop window, on the site as it was
  // before any language had a machine's texts.
  test('the made-up condition is longer than every condition of every language file', () => {
    expect(lettersOf(LONG_WORDS)).toBeGreaterThan(MOST_LETTERS_SHOWN)
  })

  for (const madeUp of MADE_UP) {
    test(`${madeUp.what}: fitted, it lies on nothing and leaves the card nowhere`, async ({ page }) => {
      await withCondition(page, madeUp)
      const shown = (card: Drawn) => card.words.includes('ade-up')
      await showBonusCard(page, madeUp.id, shown, STAND_IN)
      const [first] = await page.evaluate(readCards, OWN_CARD)

      // The ground first: at the size the stylesheet asks for, which is the size a condition was always
      // drawn in, this one lies on the card's first scoring line. The fit's own size is taken off it.
      await page.evaluate(selector => {
        const el = document.querySelector<HTMLElement>(selector + ' .description')
        el.style.removeProperty('font-size')
        el.style.removeProperty('line-height')
      }, OWN_CARD)
      const [unfitted] = await page.evaluate(readCards, OWN_CARD)
      const asked = unfitted.texts.find(text => text.name === 'condition').size
      expect(judge(unfitted).faults, 'what the measure says of the condition at its stylesheet size').toContain(madeUp.ground)

      // The card is fitted again when its width changes, and again when it is back. From what was just
      // left there it comes to the sizes it first had, with nothing on anything and nothing outside.
      const size = page.viewportSize()
      await page.setViewportSize({ width: Math.round(size.width * 0.8), height: size.height })
      await page.evaluate(atRest, OWN_CARD)
      expect(judge((await page.evaluate(readCards, OWN_CARD))[0]).faults, 'in a narrower window').toEqual([])
      await page.setViewportSize(size)
      await page.evaluate(atRest, OWN_CARD)
      const [fitted] = await page.evaluate(readCards, OWN_CARD)
      expect(judge(fitted).faults).toEqual([])
      expect(sizesOf(fitted)).toEqual(sizesOf(first))
      // The condition was made smaller, in whole px, and not under its least size: the card's own
      // share of what the stylesheet asks for (`CONDITION_LEAST_SHARE`), and 7 px.
      const condition = fitted.texts.find(text => text.name === 'condition')
      expect(condition.fitted, 'the size the fit wrote on the condition').toMatch(/^\d+px$/)
      expect(condition.size).toBeLessThan(asked)
      expect(LEAST_SHARE, 'the least share, as bonus-card.component.ts has it').toBeGreaterThan(0)
      expect(condition.size).toBeGreaterThanOrEqual(Math.max(7, Math.ceil(LEAST_SHARE * asked)))
    })
  }

  // The question fit-text.spec.ts asks of the explanation and the share: a size must not depend on
  // when the card was drawn. The condition's own answer, on the card that has the most to fit.
  test('a fitted condition has one size on a first visit, after a reload and from the list', async ({ page }) => {
    const madeUp = MADE_UP[0]
    await withCondition(page, madeUp)
    const shown = (card: Drawn) => card.words.includes('ade-up')
    /** The sizes of the card's texts, once the open card has the made-up words and stands still. */
    const drawn = async () => {
      await inLanguage(page, STAND_IN)
      await expect.poll(async () => (await page.evaluate(readCards, OWN_CARD))[0]?.words.includes('ade-up')).toBe(true)
      await page.evaluate(atRest, OWN_CARD)
      const [card] = await page.evaluate(readCards, OWN_CARD)
      return { sizes: sizesOf(card), written: card.texts.find(text => text.name === 'condition').fitted }
    }

    await showBonusCard(page, madeUp.id, shown, STAND_IN)
    const first = await drawn()
    expect(first.written, 'the size the fit wrote on the condition').toMatch(/^\d+px$/)

    await page.reload()
    expect(await drawn(), 'after a reload').toEqual(first)

    await page.goto('./?kind=bonus')
    await inLanguage(page, STAND_IN)
    await expect(async () => {
      await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
      expect(await page.locator(TILES).count()).toBe(BONUS.length)
    }).toPass()
    await page.evaluate(atRest, TILES)
    const tile = await page.evaluate(selector => {
      const cards = [...document.querySelectorAll(selector)]
      const at = cards.findIndex(card => card.querySelector('.description').textContent.includes('ade-up'))
      cards[at].scrollIntoView({ block: 'center' })
      return at
    }, TILES)
    await page.locator(TILES).nth(tile).click()
    await page.locator(OWN_CARD).waitFor()
    expect(await drawn(), 'opened from the list').toEqual(first)
  })
})
