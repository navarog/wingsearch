import { Page } from '@playwright/test'
import { RULES_PAGE } from '../src/app/store/rules-page'
import { test, expect, searchBox, tiles, firstPage, openFilters } from './fixtures'
import { QUESTION } from './count-lines'

// Under the search panel stand the chips of a search read as a sentence, on a first visit the
// visit-counting question, and the row of links: to the daily puzzle, and before it to the rules
// question page while the site has that page (src/app/store/rules-page.ts). Two links stand side by
// side where the window has room for both and one under the other on a phone, so their row is not
// one height.
//
// From 850px the row of links is pulled up into the foot of the room the panel keeps under itself,
// which is where the chips stand too. So while the chips show anything the links are not pulled up:
// they follow the form, and so the chips, in the flow. These tests hold that at twelve widths, on a
// first visit and after the question was declined, with nothing typed, one chip, six chips, a
// "Not used" note and sixteen chips: no chip, note, button of the question or link lies over another,
// each link takes a press over the whole of its drawn box, and the list starts below all of them.
// The checks go on after one has failed, so a red run names everything that is wrong at a width.

const WIDTHS = [320, 360, 390, 414, 600, 760, 849, 850, 1000, 1199, 1280, 1440]
const HEIGHT = 800
/** The links of the row: the puzzle's, and the rules question page's while the site has that page. */
const LINKS = RULES_PAGE ? 2 : 1
const THE_LINKS = LINKS === 2 ? 'the two links' : 'the link'
/** The widths at which the panel keeps a room under itself, and the links are pulled up into it. */
const WITH_ROOM = WIDTHS.filter(width => width >= 850)

interface Sentence { name: string, typed: string, chips: number, notes: number }
const NOTHING: Sentence = { name: 'nothing typed', typed: '', chips: 0, notes: 0 }
const ONE: Sentence = { name: 'one chip', typed: 'cheap birds', chips: 1, notes: 0 }
const SIX: Sentence = {
  name: 'six chips', chips: 6, notes: 0,
  typed: 'cheap forest birds with a bowl nest worth at least 3 points under 75cm that don\'t eat fish',
}
// No chip: the row holds two notes, what was searched for and the word that was not used.
const NOT_USED: Sentence = { name: '"Not used"', typed: 'white stork eggs', chips: 0, notes: 2 }
// A row taller than the room under the panel at every width.
const SIXTEEN: Sentence = {
  name: 'sixteen chips', chips: 16, notes: 1,
  typed: 'cheap forest and wetland birds from oceania or european with a bowl or cavity nest worth at least 5 points '
    + 'under 50cm with more than 2 eggs that don\'t eat fish or rodents, not predators, brown or pink powers, beak facing left',
}
const SENTENCES = [NOTHING, ONE, SIX, NOT_USED, SIXTEEN]
/** The sentences whose row fits the room under the closed panel, and which list cards. */
const FIT = [ONE, SIX, NOT_USED]

const banner = (page: Page) => page.getByRole('region', { name: QUESTION })
const chips = (page: Page) => page.locator('app-understood .understood-chip')
const notes = (page: Page) => page.locator('app-understood .understood-note')

async function open(page: Page, declined: boolean) {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await expect(banner(page)).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  if (declined) {
    await banner(page).getByRole('button', { name: 'Decline' }).click()
    await expect(banner(page)).toHaveCount(0)
  }
}

/** The page has drawn what it did with the last key, and nothing under the panel is still moving. */
async function settled(page: Page) {
  await page.evaluate(() => new Promise<void>(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve)))))
  await expect.poll(() => page.locator('app-understood, .mat-expansion-panel-content-wrapper, .mat-expansion-panel-content')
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
  /** How many chips, notes, buttons of the question and links were looked at. */
  parts: number
  /** Pairs of them that share room, and what a link shares with the row of chips or with the question. */
  over: string[]
  /** Points a press was aimed at that something else would have taken. */
  missed: string[]
  /** How many points were tried. */
  tried: number
  /** What ends lower than the list starts, or than the first card does. */
  under: string[]
  /** The top margin of the row of links, in px. */
  margin: number
  /** Where the list starts, down the page. */
  list: number
  /** Where the first card starts, when a card is shown. */
  card: number | null
  /** The links, each as `top..bottom` down the page. */
  links: string[]
}

/**
 * Where everything under the panel is, in the page's own coordinates, and what a press would hit.
 * Each chip is tried at its middle and at its cross, each note and each button of the question at
 * its middle, and each link at thirteen points: its middle, the middle of each edge, the four
 * corners of its drawn shape and the four corners of its box. A link is a pill, and a browser's hit
 * test follows the rounding, so the very corner of its box is not the link's: there the press has to
 * land in the link's own element, which is to say on nothing that lies over it.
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
    const links = all('.list-links a')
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
    const press = (target: Element, x: number, y: number, what: string, within: Element = target) => {
      tried++
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight)
        return missed.push(`${what} of "${name(target)}" is off the screen at ${Math.round(x)}, ${Math.round(y)}`)
      const hit = document.elementFromPoint(x, y)
      if (!hit || !within.contains(hit))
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
      const own = link.parentElement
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
      margin: parseFloat(getComputedStyle(document.querySelector('.list-links')).marginTop),
      list: tenths(list),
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
          // While the row shows anything the links follow it in the flow: nothing pulls them up.
          if (sentence !== NOTHING) expect.soft(seen.margin, `the top margin of the row of links ${when}`).toBeGreaterThanOrEqual(0)
        }
      })
  }
}

for (const width of WITH_ROOM) {
  for (const declined of [false, true]) {
    const visit = declined ? 'the question declined' : 'a first visit'
    test(`${width}px wide, ${visit}: the links and the first card stay where they are when chips appear`, async ({ page, isMobile }) => {
      test.skip(isMobile, 'a window on a desk')
      await page.setViewportSize({ width, height: HEIGHT })
      await open(page, declined)
      const before = await look(page)
      expect(before.card, 'a card is shown with nothing typed').not.toBeNull()
      // With nothing typed the page is as it is without the sentence search: for a visitor who has
      // answered the links are pulled up into the room, on a first visit they follow the question.
      expect.soft(before.margin, 'the top margin of the row of links with nothing typed').toBe(declined ? -52 : 0)
      for (const sentence of FIT) {
        await type(page, sentence)
        const seen = await look(page)
        expect.soft(seen.links, `${THE_LINKS} with ${sentence.name}`).toEqual(before.links)
        expect.soft(seen.list, `where the list starts with ${sentence.name}`).toBe(before.list)
        expect.soft(seen.card, `where the first card starts with ${sentence.name}`).toBe(before.card)
      }
      // Sixteen chips fit the room where the row has the panel's width, and not beside the question
      // in a window 850px wide. Either way the list is not higher than it was.
      await type(page, SIXTEEN)
      expect.soft((await look(page)).list, 'where the list starts under sixteen chips').toBeGreaterThanOrEqual(before.list)
      // And back: the sentence deleted, everything is where it was.
      await type(page, NOTHING)
      const after = await look(page)
      expect.soft(after.links, `${THE_LINKS}, the sentence deleted`).toEqual(before.links)
      expect.soft(after.card, 'the first card, the sentence deleted').toBe(before.card)
      expect.soft(after.margin).toBe(before.margin)

      // Under the open panel the room is 100px. For a visitor who has answered, one line of chips
      // needs more than the links leave of it: the chips push the links and the list down, and lie
      // on neither. On a first visit the question follows the room, and the links the question.
      await openFilters(page)
      await settled(page)
      const open100 = await look(page)
      for (const sentence of [ONE, SIX, SIXTEEN]) {
        await type(page, sentence)
        const seen = await look(page)
        const where = `where the list starts under the open panel with ${sentence.name}`
        if (declined) expect.soft(seen.list, where).toBeGreaterThan(open100.list)
        else expect.soft(seen.list, where).toBeGreaterThanOrEqual(open100.list)
        expect.soft(seen.margin, `the top margin of the row of links with ${sentence.name}`).toBeGreaterThanOrEqual(0)
        expect.soft(seen.over, `what lies over something else under the open panel with ${sentence.name}`).toEqual([])
        expect.soft(seen.missed, `presses that would miss under the open panel with ${sentence.name}`).toEqual([])
        expect.soft(seen.under, `what reaches under the list under the open panel with ${sentence.name}`).toEqual([])
      }
    })
  }
}

// At these widths the two links stand side by side, in one line. The room the chips leave them does
// not depend on that: this test puts one link under the other, as on a phone, and holds the same.
// It needs both links, so it runs while the site has the rules question page.
for (const width of [850, 1280]) {
  test(`${width}px wide: with the links made two lines the chips are still clear of them and the cards do not move`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'a window on a desk')
    test.skip(!RULES_PAGE, 'the row has one link while the site has no rules question page (src/app/store/rules-page.ts): there is no second line to make')
    await page.setViewportSize({ width, height: HEIGHT })
    await open(page, true)
    const oneLine = await look(page)
    await page.addStyleTag({ content: '.list-links { flex-direction: column; align-items: center; }' })
    await settled(page)
    const before = await look(page)
    const [rules, puzzle] = before.links.map(link => link.split('..').map(Number))
    expect.soft(puzzle[0], 'the puzzle\'s link starts under the rules link').toBeGreaterThanOrEqual(rules[1])
    expect.soft(before.card, 'the cards start lower by the second line').toBeGreaterThan(oneLine.card)
    expect.soft(before.over).toEqual([])
    expect.soft(before.missed).toEqual([])
    for (const sentence of [...FIT, SIXTEEN]) {
      await type(page, sentence)
      const seen = await look(page)
      expect.soft(seen.over, `what lies over something else with ${sentence.name}`).toEqual([])
      expect.soft(seen.missed, `presses that would miss with ${sentence.name}`).toEqual([])
      expect.soft(seen.under, `what reaches under the list with ${sentence.name}`).toEqual([])
      if (sentence !== SIXTEEN) {
        expect.soft(seen.links, `${THE_LINKS} with ${sentence.name}`).toEqual(before.links)
        expect.soft(seen.card, `where the first card starts with ${sentence.name}`).toBe(before.card)
      }
    }
  })
}
