import { Page } from '@playwright/test'
import { RULES_PAGE } from '../src/app/store/rules-page'
import { test, expect, searchBox, tiles, openFilters, closeFilters, filtersOpen } from './fixtures'
import { FILTERS_BESIDE } from '../src/app/search/filters-beside'
import { QUESTION } from './count-lines'

// Above the list stand the chips of a search read as a sentence and, on a first visit, the
// visit-counting question under them. The links to the parts of the site are doors in the band at
// the page's head: "Cards", the daily puzzle's, and before it the rules question page's while the
// site has that page (src/app/store/rules-page.ts).
//
// The chips, the question and the list follow one another in the flow, so none can lie on another,
// and the doors are in another part of the page. These tests hold that at twelve widths, on a first
// visit and after the question was declined, with nothing typed, one chip, six chips, a "Not used"
// note and sixteen chips: no chip, note, button of the question or door lies over another, each
// door takes a press over the whole of its drawn box, and the list starts below the chips and the
// question. The checks go on after one has failed, so a red run names everything that is wrong at
// a width.
//
// The chips used to stand in a room that the filter panel kept free under itself, into whose foot
// the links were pulled up, and from 850px the first card did not move when chips appeared. That
// room went with the panel: the chips push the list down by their own height, at every width.

const WIDTHS = [320, 360, 390, 414, 600, 760, 849, 850, 1000, 1199, 1280, 1440]
const HEIGHT = 800
/** The doors of the band: "Cards", the puzzle's, and the rules question page's while the site has that page. */
const LINKS = RULES_PAGE ? 3 : 2
const THE_LINKS = 'the doors'
/** The widths of a window on a desk. From 1080px the filters stand open beside the list. */
const ON_A_DESK = WIDTHS.filter(width => width >= 850)

interface Sentence { name: string, typed: string, chips: number, notes: number }
const NOTHING: Sentence = { name: 'nothing typed', typed: '', chips: 0, notes: 0 }
const ONE: Sentence = { name: 'one chip', typed: 'cheap birds', chips: 1, notes: 0 }
const SIX: Sentence = {
  name: 'six chips', chips: 6, notes: 0,
  typed: 'cheap forest birds with a bowl nest worth at least 3 points under 75cm that don\'t eat fish',
}
// No chip: the row holds two notes, what was searched for and the word that was not used.
const NOT_USED: Sentence = { name: '"Not used"', typed: 'white stork eggs', chips: 0, notes: 2 }
// A row of several lines at every width.
const SIXTEEN: Sentence = {
  name: 'sixteen chips', chips: 16, notes: 1,
  typed: 'cheap forest and wetland birds from oceania or european with a bowl or cavity nest worth at least 5 points '
    + 'under 50cm with more than 2 eggs that don\'t eat fish or rodents, not predators, brown or pink powers, beak facing left',
}
const SENTENCES = [NOTHING, ONE, SIX, NOT_USED, SIXTEEN]
/** The sentences that list cards. */
const FIT = [ONE, SIX, NOT_USED]

const banner = (page: Page) => page.getByRole('region', { name: QUESTION })
const chips = (page: Page) => page.locator('app-understood .understood-chip')
const notes = (page: Page) => page.locator('app-understood .understood-note')

async function open(page: Page, declined: boolean) {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
  await expect(banner(page)).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  if (declined) {
    await banner(page).getByRole('button', { name: 'Decline' }).click()
    await expect(banner(page)).toHaveCount(0)
  }
}

/** The page has drawn what it did with the last key, and nothing above the list is still moving. */
async function settled(page: Page) {
  await page.evaluate(() => new Promise<void>(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve)))))
  await expect.poll(() => page.locator('app-understood, app-search .below-panel, app-search .results')
    .evaluateAll(els => els.reduce((n, el) => n + el.getAnimations().length, 0))).toBe(0)
}

async function type(page: Page, sentence: Sentence) {
  await searchBox(page).fill(sentence.typed)
  await expect(chips(page)).toHaveCount(sentence.chips)
  await expect(notes(page)).toHaveCount(sentence.notes)
  if (sentence === NOT_USED) await expect(notes(page).last()).toHaveText('Not used: “eggs”')
  await settled(page)
}

interface Look {
  /** How many chips, notes, buttons of the question and doors were looked at. */
  parts: number
  /** Pairs of them that share room, and what a door shares with the row of chips or with the question. */
  over: string[]
  /** Points a press was aimed at that something else would have taken. */
  missed: string[]
  /** How many points were tried. */
  tried: number
  /** What ends lower than the list starts, or than the first card does. */
  under: string[]
  /** Where the list starts, down the page. */
  list: number
  /** How tall the box of the chips is: nothing while nothing is typed. */
  row: number
  /** Where the first card starts, when a card is shown. */
  card: number | null
  /** The doors, each as `top..bottom` down the page. */
  links: string[]
}

/**
 * Where the doors and everything above the list are, in the page's own coordinates, and what a
 * press would hit. Each chip is tried at its middle and at its cross, each note and each button of
 * the question at its middle, and each door at thirteen points: its middle, the middle of each
 * edge, the four corners of its drawn shape and the four corners of its box. A door is a pill, and
 * a browser's hit test follows the rounding, so the very corner of its box is not the door's:
 * there the press has to land in the band, which is to say on nothing that lies over the doors.
 */
function look(page: Page): Promise<Look> {
  return page.evaluate(() => {
    const name = (el: Element) => el.getAttribute('aria-label') || el.textContent.trim().replace(/\s+/g, ' ').slice(0, 40)
    const place = (el: Element) => {
      const box = el.getBoundingClientRect()
      return { left: box.left, right: box.right, top: box.top + scrollY, bottom: box.bottom + scrollY }
    }
    const shared = (a: ReturnType<typeof place>, b: ReturnType<typeof place>) => {
      const width = Math.min(a.right, b.right) - Math.max(a.left, b.left)
      const height = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
      return width > 0.5 && height > 0.5 ? `${Math.round(width)} by ${Math.round(height)}px` : ''
    }
    const all = (selector: string) => Array.from(document.querySelectorAll(selector))
    const row = document.querySelector('app-understood .understood')
    const question = document.querySelector('app-search app-consent mat-card')
    const links = all('app-site-band nav.doors a')
    const parts = [...all('app-understood .understood-chip'), ...all('app-understood .understood-note'),
      ...(question ? Array.from(question.querySelectorAll('button')) : []), ...links]

    const over: string[] = []
    parts.forEach((a, i) => parts.slice(i + 1).forEach(b => {
      const both = shared(place(a), place(b))
      if (both) over.push(`"${name(a)}" and "${name(b)}" share ${both}`)
    }))
    for (const link of links) {
      for (const [what, el] of [['the row of chips', row], ['the question', question]] as [string, Element][]) {
        const both = el && shared(place(link), place(el))
        if (both) over.push(`"${name(link)}" and ${what} share ${both}`)
      }
    }
    if (row && question && shared(place(row), place(question))) over.push('the row of chips and the question share room')

    const missed: string[] = []
    let tried = 0
    const press = (target: Element, x: number, y: number, what: string, own = (hit: Element) => target.contains(hit)) => {
      tried++
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight)
        return missed.push(`${what} of "${name(target)}" is off the screen at ${Math.round(x)}, ${Math.round(y)}`)
      const hit = document.elementFromPoint(x, y)
      if (!hit || !own(hit))
        missed.push(`${what} of "${name(target)}" at ${Math.round(x)}, ${Math.round(y)} would hit `
          + (hit ? `<${hit.tagName.toLowerCase()} class="${hit.className}">` : 'nothing'))
    }
    const middle = (target: Element, at: Element, what: string) => {
      target.scrollIntoView({ block: 'nearest', behavior: 'instant' })
      const box = at.getBoundingClientRect()
      press(target, box.left + box.width / 2, box.top + box.height / 2, what)
    }
    for (const chip of all('app-understood .understood-chip')) {
      middle(chip, chip, 'the middle')
      middle(chip, chip.querySelector('mat-icon'), 'the cross')
    }
    for (const note of all('app-understood .understood-note')) middle(note, note, 'the middle')
    if (question) for (const button of Array.from(question.querySelectorAll('button'))) middle(button, button, 'the middle')
    for (const link of links) {
      link.scrollIntoView({ block: 'nearest', behavior: 'instant' })
      const box = link.getBoundingClientRect()
      const x = box.left + box.width / 2
      const y = box.top + box.height / 2
      press(link, x, y, 'the middle')
      press(link, x, box.top + 1, 'the upper edge')
      press(link, x, box.bottom - 1, 'the lower edge')
      press(link, box.left + 1, y, 'the left end')
      press(link, box.right - 1, y, 'the right end')
      // Where the rounding of a corner comes nearest to the corner of the box, and a pixel inside.
      const radius = Math.min(parseFloat(getComputedStyle(link).borderTopLeftRadius) || 0, box.height / 2)
      const round = radius * (1 - Math.SQRT1_2) + 1
      // Outside the rounding the corner of a door's box is the door's, the doors' own ground or the
      // band's, and never another door or anything that lies over the band.
      const band = link.closest('header')
      const own = (hit: Element) => band.contains(hit) && [null, link].includes(hit.closest('a'))
      for (const [across, down, corner] of [[0, 0, 'upper left'], [1, 0, 'upper right'], [0, 1, 'lower left'], [1, 1, 'lower right']] as const) {
        const cx = (inset: number) => across ? box.right - inset : box.left + inset
        const cy = (inset: number) => down ? box.bottom - inset : box.top + inset
        press(link, cx(round), cy(round), `the ${corner} corner of the shape`)
        press(link, cx(1), cy(1), `the ${corner} corner of the box`, own)
      }
    }
    scrollTo(0, 0)

    const tile = document.querySelector('.card-grid .card-tile')
    const list = place(document.querySelector('app-display')).top
    const card = tile ? place(tile).top : null
    const under: string[] = []
    for (const [what, el] of [['the row of chips', row], ['the question', question],
      ...links.map(link => [`"${name(link)}"`, link])] as [string, Element][]) {
      if (!el) continue
      const end = place(el).bottom
      if (end > list + 0.5) under.push(`${what} ends at ${Math.round(end)}, the list starts at ${Math.round(list)}`)
      if (card !== null && end > card + 0.5) under.push(`${what} ends at ${Math.round(end)}, the first card starts at ${Math.round(card)}`)
    }
    if (card !== null && card < list) under.push(`the first card starts at ${Math.round(card)}, above the list at ${Math.round(list)}`)
    const tenths = (n: number) => Math.round(n * 10) / 10
    return {
      parts: parts.length, over, missed, tried, under,
      list: tenths(list),
      // How tall the box of the chips is: nothing while nothing is typed.
      row: tenths(document.querySelector('app-understood').getBoundingClientRect().height),
      card: card === null ? null : tenths(card),
      links: links.map(link => `${Math.round(place(link).top)}..${Math.round(place(link).bottom)}`),
    }
  })
}

for (const width of WIDTHS) {
  for (const declined of [false, true]) {
    const visit = declined ? 'the question declined' : 'a first visit, the question unanswered'
    test(`${width}px wide, ${visit}: chips, the question's buttons and ${THE_LINKS} each have their own place and take their own presses`,
      async ({ page, isMobile }) => {
        test.skip(isMobile !== width <= 760, 'a phone\'s widths on the phone, the others on the desktop')
        await page.setViewportSize({ width, height: HEIGHT })
        await open(page, declined)
        for (const sentence of SENTENCES) {
          await type(page, sentence)
          const seen = await look(page)
          const when = `with ${sentence.name}`
          expect.soft(seen.parts, `chips, notes, buttons and links looked at ${when}`)
            .toBe(sentence.chips + sentence.notes + (declined ? 0 : 2) + LINKS)
          expect.soft(seen.tried, `points tried ${when}`).toBe(2 * sentence.chips + sentence.notes + (declined ? 0 : 2) + LINKS * 13)
          expect.soft(seen.over, `what lies over something else ${when}`).toEqual([])
          expect.soft(seen.missed, `presses that would miss ${when}`).toEqual([])
          expect.soft(seen.under, `what reaches under the list ${when}`).toEqual([])
        }
      })
  }
}

for (const width of ON_A_DESK) {
  for (const declined of [false, true]) {
    const visit = declined ? 'the question declined' : 'a first visit'
    test(`${width}px wide, ${visit}: the doors stay where they are when chips appear, the list starts under the chips, and all is where it was when the sentence is deleted`, async ({ page, isMobile }) => {
      test.skip(isMobile, 'a window on a desk')
      await page.setViewportSize({ width, height: HEIGHT })
      await open(page, declined)
      // From 1080px the filters stand open beside the list, and the chips above the list beside them.
      expect(await filtersOpen(page), 'the filters as the page opens').toBe(width >= FILTERS_BESIDE)
      const before = await look(page)
      expect(before.card, 'a card is shown with nothing typed').not.toBeNull()
      for (const sentence of [...FIT, SIXTEEN]) {
        await type(page, sentence)
        const seen = await look(page)
        expect.soft(seen.links, `${THE_LINKS} with ${sentence.name}`).toEqual(before.links)
        // The chips are in the flow above the list: they push it down by their own height, and no further.
        expect.soft(seen.row, `how tall the row of chips is with ${sentence.name}`).toBeGreaterThan(before.row)
        expect.soft(seen.list - before.list, `how far down the list starts with ${sentence.name}`).toBeCloseTo(seen.row - before.row, 1)
        expect.soft(seen.under, `what reaches under the list with ${sentence.name}`).toEqual([])
      }
      // And back: the sentence deleted, everything is where it was.
      await type(page, NOTHING)
      const after = await look(page)
      expect.soft(after.links, `${THE_LINKS}, the sentence deleted`).toEqual(before.links)
      expect.soft(after.list, 'the list, the sentence deleted').toBe(before.list)
      expect.soft(after.card, 'the first card, the sentence deleted').toBe(before.card)

      // Below 1080px the open filters stand in the list's place: the chips, the question and the
      // list are out of sight meanwhile, and back where they were when the filters close.
      if (width < FILTERS_BESIDE) {
        await type(page, SIX)
        const closed = await look(page)
        await openFilters(page)
        await expect(chips(page).first()).toBeHidden()
        await expect(tiles(page).first()).toBeHidden()
        await closeFilters(page)
        await expect(chips(page).first()).toBeVisible()
        await settled(page)
        const again = await look(page)
        expect.soft(again.over, 'what lies over something else once the filters are closed again').toEqual([])
        expect.soft(again.missed, 'presses that would miss once the filters are closed again').toEqual([])
        expect.soft([again.links, again.list, again.card], 'the doors, the list and the first card once the filters are closed again')
          .toEqual([closed.links, closed.list, closed.card])
      } else {
        // From 1080px the filters stand beside the list and can be hidden. The chips, the question
        // and the list then have the page's width: each still has a place of its own, the doors
        // stay, and all is where it was when the filters are shown again.
        await type(page, SIX)
        const beside = await look(page)
        await closeFilters(page)
        await settled(page)
        const hidden = await look(page)
        expect.soft(hidden.parts, 'chips, notes, buttons and doors looked at with the filters hidden').toBe(beside.parts)
        expect.soft(hidden.over, 'what lies over something else with the filters hidden').toEqual([])
        expect.soft(hidden.missed, 'presses that would miss with the filters hidden').toEqual([])
        expect.soft(hidden.under, 'what reaches under the list with the filters hidden').toEqual([])
        expect.soft(hidden.links, `${THE_LINKS} with the filters hidden`).toEqual(beside.links)
        await openFilters(page)
        await settled(page)
        const again = await look(page)
        expect.soft([again.links, again.list, again.card], 'the doors, the list and the first card once the filters are shown again')
          .toEqual([beside.links, beside.list, beside.card])
      }
    })
  }
}

// At these widths the doors stand side by side, in one line. That the chips are clear of them does
// not depend on it: this test puts one door under the other and holds the same. It is about the
// row with three doors, so it runs while the site has the rules question page.
for (const width of [850, 1280]) {
  test(`${width}px wide: with the doors made to stand one under the other the chips are still clear of them and the doors do not move with the chips`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'a window on a desk')
    test.skip(!RULES_PAGE, 'the band has the puzzle\'s door alone beside "Cards" while the site has no rules question page (src/app/store/rules-page.ts)')
    await page.setViewportSize({ width, height: HEIGHT })
    await open(page, true)
    const oneLine = await look(page)
    await page.addStyleTag({ content: 'app-site-band nav.doors { flex-direction: column; align-items: center; height: auto; border-radius: 24px; }' })
    await settled(page)
    const before = await look(page)
    const [, rules, puzzle] = before.links.map(link => link.split('..').map(Number))
    expect.soft(puzzle[0], 'the puzzle\'s door starts under the rules door').toBeGreaterThanOrEqual(rules[1])
    expect.soft(before.card, 'the cards start lower by the taller band').toBeGreaterThan(oneLine.card)
    expect.soft(before.over).toEqual([])
    expect.soft(before.missed).toEqual([])
    for (const sentence of [...FIT, SIXTEEN]) {
      await type(page, sentence)
      const seen = await look(page)
      expect.soft(seen.over, `what lies over something else with ${sentence.name}`).toEqual([])
      expect.soft(seen.missed, `presses that would miss with ${sentence.name}`).toEqual([])
      expect.soft(seen.under, `what reaches under the list with ${sentence.name}`).toEqual([])
      expect.soft(seen.links, `${THE_LINKS} with ${sentence.name}`).toEqual(before.links)
    }
  })
}
