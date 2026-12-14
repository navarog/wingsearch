import { Page } from '@playwright/test'
import { PNG } from 'pngjs'
import { test, expect, tiles } from './fixtures'
import { inLanguage, LANGUAGES } from './card-texts'
import { contrast, paintedTexts, rgb } from './contrast'
import { counted, leave } from './count-stand-in'
import { member } from './count-names'
import {
  BONUS_CARDS, cardOf, cardsIn, FIELD, judgeList, letters, listAtRest, marksOf, noteLines, NOTE_LINES, openBonusList, OpenList, OPTION, PANEL,
  readOptions, Row, said, SAYS, STATEMENTS,
} from './bonus-options'

// The suggestions of the bonus cards field: the list that opens under (or over) the field "Search
// birds by applicable bonus cards" among the filters, a row a bonus card.
//
// A row was a box of a fixed height with the card's first scoring step in a column at its right.
// The step's number stood on the step's words, the note ended where the row did, a short card left
// empty room, and the card's other steps were not drawn. A row is now the card's name, what it asks
// for, every step of its scoring and its note, one under the other over the row's whole width, and
// as tall as what it holds; the note is its one cut, after two lines, with an ellipsis.
//
// Every row is read here, in every language of i18n/languages.json (a language that joins that list
// brings its test with it, and no line here names a language), in windows of 1280x800 and 772x1024
// (desktop) and of 390x844, 360x800 and 320x640 (phone): the list is 288px wide in a window from
// 1080px, where the filters stand beside the list of cards, as wide as the filters' form in a
// narrower one, 700px at the most (from 772px) and 272px in the narrowest window the site is made
// for. bonus-options.ts has the measure, in words, and what it cannot see.
//
// How long: a test of a language opens the list once for each window of its project and reads all
// its rows; on a busy machine with four workers such a test took 2.5 to 5 s.

/** The windows the open list is read in, by project. */
const WINDOWS: Record<string, [number, number][]> = {
  desktop: [[1280, 800], [772, 1024]],
  phone: [[390, 844], [360, 800], [320, 640]],
}
const windows = () => WINDOWS[test.info().project.name]

/** The list's page in a window of that size, in the language the context asks for. */
async function visit(page: Page, [width, height]: [number, number], language = 'en') {
  await page.setViewportSize({ width, height })
  await page.goto('./')
  await expect(tiles(page).first()).toBeVisible()
  await inLanguage(page, language)
}

/** The same with the list of the bonus cards field open, read. */
async function listIn(page: Page, size: [number, number], language = 'en', by: 'press' | 'keys' = 'press'): Promise<OpenList> {
  await visit(page, size, language)
  await openBonusList(page, by)
  return page.evaluate(readOptions)
}

const option = (page: Page, index: number) => page.locator(OPTION).nth(index)
const field = (page: Page) => page.getByRole('combobox', { name: 'Search birds by applicable bonus cards' })
const chips = (page: Page) => page.locator(`${FIELD} mat-chip-row`)

for (const language of LANGUAGES) {
  test.describe(`in the language ${language}`, () => {
    test.beforeEach(async ({ context, baseURL }) => {
      if (language !== 'en') await context.addCookies([{ name: 'language', value: language, url: baseURL }])
    })

    // (a) no part of a row on another, (b) nothing outside its row and no row wider than the list,
    // (c) a row as tall as what it holds, (d) every step of the card's scoring in the row, in the
    // language's own steps, (e) a number beside its step's words, (f) the texts over the row's
    // whole width; the note whole or cut after two lines; and no other text cut.
    test('every row of the open list holds its card whole, at every width of the list', async ({ page }) => {
      const cards = cardsIn(language)
      for (const size of windows()) {
        const list = await listIn(page, size, language)
        const where = `${language} at ${size.join('x')}, the list ${list.panel.clientW}px wide`
        expect(list.rows.length, `${where}: a row for every bonus card of the data`).toBe(BONUS_CARDS.length)
        const found = judgeList(list, cards)
        for (const statement of STATEMENTS) expect.soft(found[statement], `${where}: ${SAYS[statement]}`).toEqual([])
      }
    })
  })
}

// The measure is tried on the list itself, with one fault put into the page at a time, the way a
// stylesheet or the row's code would make it: each has to be named by the statement it breaks, in
// a list that is clean before it.
test.describe('the measure names a planted fault', () => {
  const PLANTED: { fault: string, style?: string, change?: () => void, breaks: (typeof STATEMENTS)[number][] }[] = [
    { fault: 'a row of a fixed height', style: `${OPTION} { height: 128px !important }`, breaks: ['height'] },
    {
      fault: 'a number moved over its words',
      style: `${OPTION} .keep { white-space: normal } ${OPTION} .part.point { display: block; margin-top: -1em }`,
      breaks: ['number'],
    },
    { fault: 'a number moved under its words', style: `${OPTION} .part.point { display: block }`, breaks: ['number'] },
    {
      fault: 'a step broken between its words and its number',
      style: `${OPTION} .keep { white-space: normal } ${OPTION} .condition { width: min-content }`, breaks: ['number'],
    },
    {
      fault: 'every step but the first taken out of the row',
      change: () => document.querySelectorAll('mat-option.bonus-card-option .points .condition:not(:first-child)').forEach(step => step.remove()),
      breaks: ['steps'],
    },
    { fault: 'a step that is in the row and not drawn', style: `${OPTION} .points .condition:nth-child(2) { display: none }`, breaks: ['steps'] },
    {
      fault: 'a step without a number left out',
      change: () => document.querySelectorAll('mat-option.bonus-card-option .points .condition').forEach(step => {
        if (!step.querySelector('.point')) step.remove()
      }),
      breaks: ['steps'],
    },
    { fault: 'the note cut after one line', style: `${OPTION} .explanation { -webkit-line-clamp: 1 !important }`, breaks: ['note'] },
    { fault: 'the note not cut at all', style: `${OPTION} .explanation { display: block !important }`, breaks: ['note'] },
    {
      fault: 'the note cut without the rule that draws an ellipsis',
      style: `${OPTION} .explanation { display: block !important; -webkit-line-clamp: none !important; max-height: 2.8em }`, breaks: ['note'],
    },
    {
      fault: 'a cut on the condition',
      style: `${OPTION} .description { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 1; overflow: hidden }`, breaks: ['cut'],
    },
    { fault: 'a column at the right of the condition', style: `${OPTION} .description { width: 70% }`, breaks: ['width'] },
    { fault: 'the scoring pulled up over the condition', style: `${OPTION} .points { margin-top: -1.6em }`, breaks: ['onEachOther'] },
    { fault: 'a name that leaves its row', style: `${OPTION} .name { white-space: nowrap; margin-left: -40px }`, breaks: ['outside', 'width'] },
    { fault: 'a row wider than the list', style: `${OPTION} { width: 120% !important; box-sizing: border-box }`, breaks: ['outside'] },
  ]

  test('each fault by the statement it breaks, in a list that is clean without it', async ({ page }) => {
    const cards = cardsIn('en')
    const [size] = windows()
    const clean = async (when: string) => {
      const found = judgeList(await page.evaluate(readOptions), cards)
      for (const statement of STATEMENTS) expect(found[statement], `${when}: ${SAYS[statement]}`).toEqual([])
    }
    let fresh = false
    for (const planted of PLANTED) {
      // A fault that is a style is taken away again with its style; one that changed the rows needs the page anew.
      if (!fresh) await listIn(page, size)
      await clean(`before "${planted.fault}"`)
      const style = planted.style ? await page.addStyleTag({ content: planted.style }) : null
      if (planted.change) await page.evaluate(planted.change)
      await page.evaluate(listAtRest)
      const found = judgeList(await page.evaluate(readOptions), cards)
      for (const statement of planted.breaks)
        expect(found[statement].length, `"${planted.fault}" is named among the ${SAYS[statement]}`).toBeGreaterThan(0)
      await style?.evaluate((tag: Element) => tag.remove())
      await page.evaluate(listAtRest)
      fresh = !planted.change
    }
  })
})

// An ellipsis is in no tree of the page: it is drawn by the rule that cuts the note after two
// lines (`-webkit-line-clamp`), and only where that rule cuts. The measure holds every note to the
// rule and to its lines. Here the pixels are looked at: each note is pictured as it is, and again,
// where it stands, cut plainly at the same height with no rule that draws an ellipsis. A note that
// is cut differs between the two at the end of its second line and nowhere else: that is its
// ellipsis, in the room the line has after its last word. A note that is whole is the same picture
// twice. The plain cut is put on one note at a time, by a style of its own element, so that the
// note stays where it is to the hundredth of a pixel: a note that stands a sixty-fourth of a pixel
// lower can have a whole line of its letters drawn a pixel lower.
test('the ellipsis of a note stands where the note is cut, and nowhere else', async ({ page }) => {
  const list = await listIn(page, windows()[0])
  const noted = list.rows.filter(row => row.note)
  expect(noted.length, 'rows with a note').toBe(BONUS_CARDS.filter(card => card['Explanatory text']).length)
  /** The picture of a note where it stands, with the plain cut in the place of the rule's or as it is. */
  const picture = async (row: Row, plain: boolean) => {
    const box = await option(page, row.index).locator('.explanation').evaluate(async (note: HTMLElement, [plain, lines]) => {
      note.style.cssText = plain ? `display: block; -webkit-line-clamp: none; line-clamp: none; max-height: ${lines * 1.4}em` : ''
      if (!plain) note.scrollIntoView({ block: 'center', behavior: 'instant' })
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
      const r = note.getBoundingClientRect()
      return { x: r.left, y: r.top, width: r.width, height: r.height }
    }, [plain, NOTE_LINES] as const)
    return { box, shot: PNG.sync.read(await page.screenshot({ clip: box, scale: 'css' })) }
  }
  const cut: string[] = []
  for (const row of noted) {
    const drawn = await picture(row, false)
    const plain = await picture(row, true)
    await option(page, row.index).locator('.explanation').evaluate((note: HTMLElement) => note.removeAttribute('style'))
    const name = row.name.text
    expect([plain.box.x, plain.box.y, plain.box.width], `${name}: the note with the plain cut stands where the note stands`)
      .toEqual([drawn.box.x, drawn.box.y, drawn.box.width])
    expect([plain.shot.width, plain.shot.height], `${name}: the note with the plain cut is as large as the note`).toEqual([drawn.shot.width, drawn.shot.height])
    // A pixel differs where one of its three colours is more than 8 of 255 away.
    const differ: [number, number][] = []
    for (let y = 0; y < drawn.shot.height; y++) for (let x = 0; x < drawn.shot.width; x++) {
      const i = 4 * (y * drawn.shot.width + x)
      if ([0, 1, 2].some(c => Math.abs(drawn.shot.data[i + c] - plain.shot.data[i + c]) > 8)) differ.push([x, y])
    }
    const { whole } = noteLines(row.note)
    if (whole <= NOTE_LINES) {
      expect(differ.length, `${name}: a note of ${whole} lines is whole, so no ellipsis is drawn on it`).toBe(0)
      continue
    }
    cut.push(name)
    expect(differ.length, `${name}: a note of ${whole} lines is cut, so an ellipsis is drawn on it`).toBeGreaterThan(0)
    // The ellipsis ends the second line: nothing differs on the first, and what differs is no wider than three dots and a letter.
    const line = drawn.shot.height / NOTE_LINES
    const [xs, ys] = [differ.map(([x]) => x), differ.map(([, y]) => y)]
    expect(Math.min(...ys), `${name}: the first line is the same with the ellipsis and without`).toBeGreaterThanOrEqual(Math.floor(line))
    expect(Math.max(...xs) - Math.min(...xs), `${name}: what differs is as wide as an ellipsis, not as a line`).toBeLessThan(2 * row.note.size)
  }
  expect(cut.length, 'notes that are cut at this width').toBeGreaterThan(0)
  expect(cut.length, 'notes that are whole at this width').toBeLessThan(noted.length)
})

// The note that a row cuts is whole one press away: on the card's own page, where the card itself
// draws it, with no rule that cuts it and every line of it inside the card.
test('a note that a row cuts is whole on its card\'s own page', async ({ page }) => {
  const list = await listIn(page, windows()[0])
  const cards = cardsIn('en')
  const cut = list.rows.filter(row => row.note && noteLines(row.note).whole > NOTE_LINES).map(row => cardOf(row, cards))
  expect(cut.length, 'notes that the list cuts at this width').toBeGreaterThan(0)
  for (const card of cut) {
    await page.goto(`card/${card.id}`)
    const note = page.locator('.card-detail-panel .card-content app-bonus-card .explanation')
    await expect(note, card.english).toHaveCount(1)
    // The card fits its texts once its fonts are there: until every line of the note is inside the card.
    const drawn = () => note.evaluate(el => {
      const card = el.closest('.content-wrapper').getBoundingClientRect()
      const range = document.createRange()
      range.selectNodeContents(el)
      const lines = [...range.getClientRects()].filter(line => line.width > 0.01 && line.height > 0.01)
      const style = getComputedStyle(el)
      return {
        text: el.textContent,
        cut: [style.webkitLineClamp, style.textOverflow, style.overflowY].join(' '),
        lines: lines.length,
        outside: lines.filter(line => line.top < card.top - 0.5 || line.bottom > card.bottom + 0.5 || line.left < card.left - 0.5 || line.right > card.right + 0.5).length,
        holds: el.scrollHeight > el.clientHeight + 1 && style.overflowY !== 'visible',
      }
    })
    await expect.poll(async () => (await drawn()).outside, `${card.english}: lines of the note outside the card, on the card's own page`).toBe(0)
    const found = await drawn()
    expect(letters(found.text), `${card.english}: the note on the card's own page`).toBe(letters(card.note))
    expect(found.lines, `${card.english}: the note is drawn`).toBeGreaterThan(0)
    expect(found.cut, `${card.english}: no rule cuts the note on the card's own page`).toBe('none clip visible')
    expect(found.holds, `${card.english}: the note's element shows all it holds`).toBe(false)
  }
})

// How the rows are told apart, read from the page's own picture: the ground 8px inside a row's
// left edge and 12px under its top, where no text stands. On the site before this row the grounds
// were white at rest, rgb(246, 246, 246) under the pointer, rgb(228, 228, 228) for the active row
// and rgb(220, 220, 220) for a row while it is pressed, and the active row had the ring, 3px of
// the look's focus colour inside the row, only while the keyboard worked the field. The floors
// below are those differences, as contrast ratios: 1.08 between rest and pointer, 1.27 between
// rest and active, 1.17 between pointer and active, 1.26 between pointer and pressed.
test.describe('the states of a row', () => {
  const RING = { style: 'solid', width: '3px', colour: 'rgb(70, 44, 8)', offset: '-3px' }
  const ringOf = (page: Page, index: number) => option(page, index).evaluate(row => {
    const style = getComputedStyle(row)
    return { style: style.outlineStyle, width: style.outlineWidth, colour: style.outlineColor, offset: style.outlineOffset }
  })
  /** The colour of the page's picture at a place of a row. */
  const pixel = async (page: Page, index: number, at: (box: { x: number, y: number, width: number, height: number }) => [number, number]) => {
    const [x, y] = at(await option(page, index).boundingBox())
    const shot = PNG.sync.read(await page.screenshot({ clip: { x: Math.floor(x), y: Math.floor(y), width: 1, height: 1 }, scale: 'css' }))
    return [...shot.data.subarray(0, 3)]
  }
  const ground = (page: Page, index: number) => pixel(page, index, box => [box.x + 8, box.y + 12])
  /** Every text of a row with how it stands out from the row's ground, as contrast.ts reads it. */
  const texts = (page: Page, index: number) => paintedTexts(page, { root: `${PANEL} ${OPTION}:nth-of-type(${index + 1})` })

  test('at rest, under the pointer, active, active with the keyboard, pressed: each told from the others, and every text readable on each ground',
    async ({ page }) => {
      await visit(page, windows()[0])
      await openBonusList(page)
      await page.mouse.move(2, 2)

      // The row the list opens on is the active one. A press opened the list: no ring.
      await expect(page.locator(`${OPTION}.mat-mdc-option-active`)).toHaveCount(1)
      expect(await option(page, 0).evaluate(row => row.classList.contains('mat-mdc-option-active')), 'the first row is the active one').toBe(true)
      expect((await ringOf(page, 0)).style, 'the active row while the pointer works the field: no ring').toBe('none')
      const active = await ground(page, 0)
      const rest = await ground(page, 1)
      expect(rest, 'a row at rest stands on the list\'s own ground').toEqual([255, 255, 255])
      expect(contrast(rest, active), 'the active row beside a row at rest').toBeGreaterThanOrEqual(1.27)
      const weak = (found: Awaited<ReturnType<typeof texts>>) => found.filter(text => text.ratio === null || text.ratio < text.line)
        .map(text => `${text.where} "${text.text}": ${text.ratio?.toFixed(2)} to 1 (${text.color} on ${text.ground})`)
      for (const [name, index] of [['at rest', 1], ['active', 0]] as const) {
        const found = await texts(page, index)
        expect(found.length, `the texts of a row ${name}`).toBeGreaterThanOrEqual(3)
        expect(weak(found), `texts of a row ${name} under 4.5 to 1`).toEqual([])
      }
      // Every text of the whole list on the ground of a row at rest, the first row's on the active one's.
      expect(weak(await paintedTexts(page, { root: PANEL })), 'texts of the open list under their line').toEqual([])

      // Under the pointer.
      const second = await option(page, 1).boundingBox()
      await page.mouse.move(second.x + second.width - 24, second.y + 14)
      await expect.poll(() => ground(page, 1), 'the ground of a row under the pointer').not.toEqual(rest)
      const pointed = await ground(page, 1)
      expect(contrast(rest, pointed), 'a row under the pointer beside a row at rest').toBeGreaterThanOrEqual(1.08)
      expect(contrast(pointed, active), 'a row under the pointer beside the active row').toBeGreaterThanOrEqual(1.17)
      expect((await ringOf(page, 1)).style, 'a row under the pointer: no ring').toBe('none')
      const underPointer = await texts(page, 1)
      expect(weak(underPointer), 'texts of a row under the pointer under 4.5 to 1').toEqual([])

      // Pressed and held: Material lays a layer over the row, which is no ground of the row's own,
      // so the ground is the picture's and each text's colour is held against it.
      await page.mouse.down()
      await expect.poll(() => ground(page, 1), 'the ground of a row while it is pressed').not.toEqual(pointed)
      await expect.poll(async () => contrast(pointed, await ground(page, 1)), 'a pressed row beside a row under the pointer').toBeGreaterThanOrEqual(1.26)
      const pressed = await ground(page, 1)
      expect(underPointer.filter(text => contrast(rgb(text.color), pressed) < text.line).map(text => `${text.where} "${text.text}" (${text.color})`),
        `texts of a pressed row under 4.5 to 1 on rgb(${pressed})`).toEqual([])
      // Let go beside the list: nothing is chosen.
      await page.mouse.move(2, 2)
      await page.mouse.up()
      await expect(chips(page)).toHaveCount(0)

      // The keyboard works the field: the list is put away and opened again by a key, and the active row has the ring.
      await field(page).focus()
      await page.keyboard.press('Escape')
      await expect(field(page)).toHaveAttribute('aria-expanded', 'false')
      await page.keyboard.press('ArrowDown')
      await expect(field(page)).toHaveAttribute('aria-expanded', 'true')
      await page.evaluate(listAtRest)
      await expect.poll(() => ringOf(page, 0), 'the active row while the keyboard works the field').toEqual(RING)
      expect((await ringOf(page, 1)).style, 'a row at rest while the keyboard works the field: no ring').toBe('none')
      // The ring is drawn inside the row, on its ground and on no text: it is 3 to 1 against the row's ground,
      // and every letter and picture of every row is further inside than the ring is wide.
      const edge = await pixel(page, 0, box => [box.x + 1, box.y + box.height / 2])
      expect(contrast(edge, await ground(page, 0)), 'the ring against the ground of its row').toBeGreaterThanOrEqual(3)
      const list = await page.evaluate(readOptions)
      const width = parseFloat(RING.width)
      const under = list.rows.flatMap(row => {
        const drawn = [...row.name.runs, ...row.name.pictures, ...row.condition.runs, ...row.condition.pictures,
          ...row.steps.flatMap(step => step.pieces.flatMap(piece => [...piece.runs, ...piece.pictures])),
          ...(row.note ? row.note.runs.filter(run => (run[1] + run[3]) / 2 < row.note.box[3]) : [])]
        const reach = Math.min(...drawn.map(box => Math.min(box[0], box[1], row.w - box[2], row.h - box[3])))
        return reach < width ? [`${row.name.text}: something drawn ${reach.toFixed(1)}px from the row's edge`] : []
      })
      expect(under, 'rows with a letter or a picture where the ring is drawn').toEqual([])
      // One arrow: the ring goes with the active row.
      await page.keyboard.press('ArrowDown')
      await expect.poll(() => ringOf(page, 1), 'the second row after one arrow').toEqual(RING)
      expect((await ringOf(page, 0)).style, 'the first row after one arrow').toBe('none')
    })
})

// The keyboard works the list as it did: the arrows move the active row, down to the last and back
// up to the first, and at every one of them the active row is whole in the list's view; Enter takes
// it, Escape puts the list away and leaves the keyboard in the field, and the cross clears.
test.describe('the keyboard in the open list', () => {
  /**
   * The active row: which it is, and whether it is in the list's view. Whole: to a tenth of a
   * pixel, because a row that ends half a pixel under the list's foot has lost that much of its
   * ring. A row that is taller than the list cannot be whole, and neither can one that the list has
   * less than a pixel to spare for, since a list scrolls by whole pixels: it is shown from its top,
   * to a pixel.
   */
  const active = (page: Page) => page.evaluate(() => {
    const panel = document.querySelector('.mat-mdc-autocomplete-panel').getBoundingClientRect()
    const rows = [...document.querySelectorAll('mat-option.bonus-card-option')]
    const on = rows.filter(row => row.classList.contains('mat-mdc-option-active'))
    const box = on[0]?.getBoundingClientRect()
    const taller = !!box && box.height > panel.height - 1
    return {
      index: on.length === 1 ? rows.indexOf(on[0]) : -on.length,
      inView: !!box && (taller ? Math.abs(box.top - panel.top) <= 1 : box.top >= panel.top - 0.1 && box.bottom <= panel.bottom + 0.1),
    }
  })

  test('the arrows bring every row whole into the list\'s view, Enter takes the active one, Escape leaves the field, the cross clears', async ({ page }) => {
    const list = await listIn(page, windows()[0], 'en', 'keys')
    const names = list.rows.map(row => row.name.text)
    const tallest = Math.max(...list.rows.map(row => row.h))
    expect(tallest, 'the tallest row is no taller than the list has room').toBeLessThanOrEqual(list.panel.clientH)
    await expect.poll(() => active(page), 'the list opens on its first row').toEqual({ index: 0, inView: true })
    for (let index = 1; index < names.length; index++) {
      await page.keyboard.press('ArrowDown')
      await expect.poll(() => active(page), `after ${index} arrows down: ${names[index]}`).toEqual({ index, inView: true })
    }
    for (let index = names.length - 2; index >= 0; index--) {
      await page.keyboard.press('ArrowUp')
      await expect.poll(() => active(page), `back up at ${names[index]}`).toEqual({ index, inView: true })
    }
    // Enter takes the active row: its card joins the chips and the field is emptied.
    await page.keyboard.press('Enter')
    await expect(chips(page)).toHaveCount(1)
    await expect(chips(page)).toContainText(names[0])
    await expect(field(page)).toHaveValue('')
    await expect(field(page)).toBeFocused()
    // The card that was taken is no row of the list any more.
    await page.keyboard.press('ArrowDown')
    await expect(page.locator(OPTION)).toHaveCount(names.length - 1)
    await expect(page.locator(`${OPTION} .name`).first()).toHaveText(names[1])
    // Escape puts the list away and leaves the keyboard in the field.
    await page.keyboard.press('Escape')
    await expect(field(page)).toHaveAttribute('aria-expanded', 'false')
    await expect(field(page)).toBeFocused()
    await expect(page.locator(OPTION)).toHaveCount(0)
    // The cross clears the field of its card.
    await page.locator(FIELD).getByRole('button', { name: 'Clear', exact: true }).click()
    await expect(chips(page)).toHaveCount(0)
  })

  // A row can be taller than the list: in a language with long texts, in a low window. The list is
  // made low here, so that English rows are: such a row is shown from its top, where its name is,
  // and a row that fits is whole, as before.
  test('a row that is taller than the list is shown from its top', async ({ page }) => {
    await visit(page, windows()[0])
    await openBonusList(page, 'keys')
    await page.addStyleTag({ content: `${PANEL} { max-height: 150px !important }` })
    await page.evaluate(listAtRest)
    const list = await page.evaluate(readOptions)
    const height = list.panel.box[3] - list.panel.box[1]
    const walk = list.rows.slice(0, 16)
    expect(walk.filter(row => row.h > height - 1).length, 'rows that are taller than the low list').toBeGreaterThan(0)
    expect(walk.filter(row => row.h <= height - 1).length, 'rows that fit the low list').toBeGreaterThan(0)
    for (let index = 1; index < walk.length; index++) {
      await page.keyboard.press('ArrowDown')
      await expect.poll(() => active(page), `after ${index} arrows down: ${walk[index].name.text}, ${walk[index].h}px in a list of ${height}px`)
        .toEqual({ index, inView: true })
    }
    for (let index = walk.length - 2; index >= 0; index--) {
      await page.keyboard.press('ArrowUp')
      await expect.poll(() => active(page), `back up at ${walk[index].name.text}, ${walk[index].h}px in a list of ${height}px`)
        .toEqual({ index, inView: true })
    }
  })
})

// A press takes a row's card wherever on the row it lands: on the name, on the condition, on a
// step of the scoring, on the note. Nothing in a row is a control of its own.
test.describe('a press on a row', () => {
  const PLACES = ['.name', '.description', '.points .condition', '.explanation']
  /** Presses the first row that has the part, at the middle of the part's first line of letters; says which card it was. */
  async function press(page: Page, place: string): Promise<string> {
    await page.evaluate(listAtRest)
    const row = page.locator(OPTION).filter({ has: page.locator(place) }).first()
    await expect(row, `a row of the open list that has ${place}`).toBeVisible()
    const name = (await row.locator('.name').textContent()).replace(/\s+/g, ' ').trim()
    const at = await row.locator(place).first().evaluate(async part => {
      part.scrollIntoView({ block: 'center', behavior: 'instant' })
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
      const walker = document.createTreeWalker(part, NodeFilter.SHOW_TEXT)
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent.trim()) continue
        const range = document.createRange()
        range.selectNodeContents(node)
        const [line] = range.getClientRects()
        return [line.left + line.width / 2, line.top + line.height / 2]
      }
      throw new Error('a part of a row without a letter')
    })
    await page.mouse.click(at[0], at[1])
    return name
  }

  test('on its name, its condition, a step of its scoring and its note: each takes the card, once', async ({ page }) => {
    await visit(page, windows()[0])
    await openBonusList(page)
    const all = await page.locator(OPTION).count()
    expect(all).toBe(BONUS_CARDS.length)
    for (const [taken, place] of PLACES.entries()) {
      await expect(page.locator(OPTION)).toHaveCount(all - taken)
      const name = await press(page, place)
      // One chip more, of that card, and the field is emptied.
      await expect(chips(page), `after a press on ${place} of ${name}`).toHaveCount(taken + 1)
      await expect(chips(page).last()).toContainText(name)
      await expect(field(page)).toHaveValue('')
      // The card is a chip of the field, and no row of the list. (The list is opened again by a press
      // on the field's own input: the middle of the field is a chip's by now.)
      await expect(page.locator(OPTION)).toHaveCount(0)
      await field(page).click()
      await expect(page.locator(OPTION), `the rows after ${name} was taken`).toHaveCount(all - taken - 1)
      expect(await page.locator(`${OPTION} .name`).evaluateAll((names, taken) => names.filter(el => el.textContent.replace(/\s+/g, ' ').trim() === taken).length, name),
        `rows named ${name} after it was taken`).toBe(0)
    }
    // Four presses, four cards in the address, each once.
    const picked = new URL(page.url()).searchParams.get('bonus')?.split(',') ?? []
    expect(picked.length, `the bonus cards of the address: ${page.url()}`).toBe(PLACES.length)
    expect(new Set(picked).size).toBe(PLACES.length)
  })

  // What the count is told of it, under the site's published name with the counter answered by a
  // stand-in (count-stand-in.ts): the field's name once, and each card by its number once.
  test('tells the count the field once and each card once, by its number', async ({ browser, baseURL }) => {
    const told = await counted(browser, baseURL)
    const { page } = told
    await page.setViewportSize({ width: windows()[0][0], height: windows()[0][1] })
    await page.goto('./')
    await expect(tiles(page).first()).toBeVisible()
    await openBonusList(page)
    const which: string[] = []
    for (const [taken, place] of PLACES.entries()) {
      if (taken) await field(page).click()
      await expect(page.locator(OPTION)).toHaveCount(BONUS_CARDS.length - taken)
      const name = await press(page, place)
      await expect(chips(page)).toHaveCount(taken + 1)
      await expect(page.locator(OPTION)).toHaveCount(0)
      which.push(member('bonus-filter', BONUS_CARDS.find(card => card['Bonus card'] === name).id))
    }
    await expect.poll(() => told.members().filter(name => name.startsWith('bonus-filter-')), { timeout: 15_000, intervals: [200] }).toEqual(which)
    await page.waitForTimeout(1500)
    expect(told.members().filter(name => name.startsWith('bonus-filter-')), 'each card once, by its number').toEqual(which)
    expect(told.controls().filter(name => name === 'bonus-filter'), 'the field\'s name once').toEqual(['bonus-filter'])
    await leave(told)
  })
})

// What a screen reader is told of a row: the card's name first, then what it asks for, then every
// step of its scoring, then its note, whole also where the row cuts it.
test('the name of a row for a screen reader is the card: its name, its condition, every step, its note', async ({ page, context }) => {
  const list = await listIn(page, windows()[0])
  const cards = cardsIn('en')
  const client = await context.newCDPSession(page)
  await client.send('Accessibility.enable')
  const { nodes } = await client.send('Accessibility.getFullAXTree')
  const names: string[] = nodes.filter(node => node.role?.value === 'option' && !node.ignored).map(node => String(node.name?.value ?? ''))
  expect(names.length, 'options in the accessibility tree').toBe(list.rows.length)
  const plain = (text: string) => text.replace(/\s+/g, ' ').trim().toLowerCase()
  const wrong = list.rows.flatMap((row, at) => {
    const card = cardOf(row, cards)
    if (!card) return [`${row.name.text}: no such card`]
    // Each text in pieces, between the pictures and the markup it holds: a picture is said by its own name.
    const pieces = (text: string) => text.split(/\[[a-z\-_]+\]|<[^>]*>/).map(piece => plain(said(piece))).filter(Boolean)
    // A condition that is a table (two Automa cards) is left out: a browser puts no cell of a table into the
    // name of the option the table stands in, on the site before this row as now.
    const condition = /<table/.test(card.condition) ? [] : pieces(card.condition)
    const wanted = [plain(row.name.text), ...condition, ...card.steps.flatMap(pieces), ...pieces(card.note)]
    const name = plain(names[at])
    let from = 0
    for (const piece of wanted) {
      const found = name.indexOf(piece, from)
      if (found < 0) return [`${card.english}: "${piece}" is not in its place in "${names[at]}"`]
      // Nothing is said before the card's name but a picture of the name itself (the Automa's mark).
      if (!from && !/^([a-z\- ]+ icon ?)?$/.test(name.slice(0, found))) return [`${card.english}: the name does not begin "${names[at]}"`]
      from = found + piece.length
    }
    // A picture of the scoring is said: the feather of every number.
    const feathers = card.steps.flatMap(marksOf).filter(mark => mark === 'point').length
    return (name.match(/point icon/g) ?? []).length < feathers ? [`${card.english}: ${feathers} feathers, and "${names[at]}"`] : []
  })
  expect(wrong, 'rows whose name for a screen reader is not the card in the row\'s order').toEqual([])
})

// The open list is as tall as the window has room beside the field. Where it opens upward it ends
// under the row with the count of cards and under the search row, which stays at the window's top;
// where it opens under the field it ends above the filters' foot, which stays at the lower edge of
// the window or of the sidebar; it never lies on its field and never leaves the window. And it
// keeps to that room when something is typed: the first letter brings the field's cross, on a line
// of its own, so the field ends lower and the list under it begins lower, and a text that leaves
// one row leaves a list that Material puts under a field where the whole list stood above it.
test.describe('the open list keeps to its room', () => {
  /** Where the open list stands, and what it lies on that it must not. */
  const room = (page: Page) => page.evaluate(() => {
    const box = (selector: string) => document.querySelector(selector).getBoundingClientRect()
    const [list, own, found, row, foot] = [box('.mat-mdc-autocomplete-panel'), box('mat-form-field.long-field .mat-mdc-text-field-wrapper'),
      box('app-search .found'), box('app-search .fieldrow'), box('app-search .dock')]
    const upward = list.bottom <= own.top + 1
    const faults: string[] = []
    if (!upward && list.top < own.bottom - 1) faults.push(`the list (from ${list.top}px) lies on its field (to ${own.bottom}px)`)
    if (list.top < -0.5 || list.bottom > innerHeight + 0.5) faults.push(`the list (${list.top} to ${list.bottom}px) leaves the window (${innerHeight}px)`)
    // What stands above the field, in the window: its foot is under the list's top.
    for (const [name, above] of [['the row with the count of cards', found], ['the search row', row]] as const) {
      if (above.height && above.bottom <= own.top && above.bottom > 0 && list.top < above.bottom - 0.5)
        faults.push(`the list (from ${list.top}px) lies on ${name} (to ${above.bottom}px)`)
    }
    // What stays under the field, in the window: its top is under the list's foot.
    const footInSight = foot.height > 0 && foot.top >= own.bottom && foot.top < innerHeight
    if (footInSight && list.bottom > foot.top + 0.5) faults.push(`the list (to ${list.bottom}px) lies on the filters' foot (from ${foot.top}px)`)
    return { upward, height: list.height, faults, foundInSight: found.bottom > row.bottom, footInSight }
  })
  /** The list opened by the keyboard with the page where it is. */
  const openWhereItIs = async (page: Page) => {
    await page.locator(`${FIELD} input`).evaluate((input: HTMLElement) => input.focus({ preventScroll: true }))
    await expect(page.locator(OPTION).first()).toBeVisible()
    await page.evaluate(listAtRest)
  }
  /** The open list put away, with the keyboard off the field, so that the keyboard can open it again. */
  const putAway = async (page: Page) => {
    await page.keyboard.press('Escape')
    await page.evaluate(() => (document.activeElement as HTMLElement)?.blur())
    await expect(page.locator(PANEL)).toHaveCount(0)
  }
  const cross = (page: Page) => page.locator(FIELD).getByRole('button', { name: 'Clear' })
  /**
   * A text typed into the field, with the list open; answers how many rows the list had. Material
   * places the list again a task after its rows have changed, so the wait is for the cross, for
   * other rows than before and for a list that stands still.
   */
  const type = async (page: Page, text: string) => {
    const rows = await page.locator(OPTION).count()
    await field(page).pressSequentially(text)
    await expect(cross(page)).toBeVisible()
    await expect(page.locator(OPTION)).not.toHaveCount(rows)
    await page.evaluate(listAtRest)
    return rows
  }
  /** The field emptied again, letter by letter, until the list has the rows it had. */
  const emptyAgain = async (page: Page, letters: number, rows: number) => {
    for (let letter = 0; letter < letters; letter++) await field(page).press('Backspace')
    await expect(cross(page)).toHaveCount(0)
    await expect(page.locator(OPTION)).toHaveCount(rows)
    await page.evaluate(listAtRest)
  }
  /**
   * Moves what scrolls the field until the field's foot stands `over` px and the list's gap above
   * the filters' foot, which has to be in the window; answers how far from there the field ends up.
   */
  const fieldOverFoot = (page: Page, over: number) => page.locator(FIELD).evaluate(async (own, room) => {
    const wrapper = own.querySelector('.mat-mdc-text-field-wrapper')
    const foot = () => document.querySelector('app-search .dock').getBoundingClientRect().top
    const lacks = () => foot() - 8 - room - wrapper.getBoundingClientRect().bottom
    let scrolls = own.parentElement
    while (scrolls && !(/auto|scroll/.test(getComputedStyle(scrolls).overflowY) && scrolls.scrollHeight > scrolls.clientHeight + 1)) {
      scrolls = scrolls.parentElement
    }
    if (scrolls) scrolls.scrollTop -= lacks()
    if (Math.abs(lacks()) > 0.5) scrollBy({ top: -lacks(), behavior: 'instant' })
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
    return lacks()
  }, over)

  // A test a size of the window: the windows of the rows, and on the desktop three more. They were
  // one test that walked them all, five on the desktop, with a page loaded and three places of the
  // field read at each. Measured on 14 Dec 2026 on a busy machine with four workers: a size took 3.9
  // to 4.9 s and the five of the desktop 20.5 to 23.3 s of the 30 s every test has. With the page
  // slowed two times the five took 30.1 to 33.9 s in 24 runs that were given longer, and of 48 runs
  // under the test's 30 s 44 ran out of their time and four ended at 29.9 to 30.0 s.
  const ROOMS = Object.entries({ desktop: [...WINDOWS.desktop, [1280, 600], [1080, 800], [1920, 1080]], phone: WINDOWS.phone })
    .flatMap(([project, sizes]) => sizes.map(size => [project, size as [number, number]] as const))

  for (const [project, size] of ROOMS) {
    test(`as a visitor first meets the field, with the field at the window's foot, and with the field high in the window, in a window of ${size.join('x')}`, async ({ page }) => {
      test.skip(test.info().project.name !== project, 'this size is the other project\'s')
      // The page not scrolled: a press brings the field into sight by the least scroll.
      await visit(page, size)
      await openBonusList(page)
      const first = await room(page)
      expect(first.faults, `${size.join('x')}, the page as a press on the field leaves it`).toEqual([])
      expect(first.height, `${size.join('x')}: the list is at least as tall as the least it keeps`).toBeGreaterThanOrEqual(160)
      // Where the filters stand in the list's place their foot stays at the window's lower edge.
      if (size[0] < 1080) expect(first.footInSight, `${size.join('x')}: the filters' foot is in the window under the field`).toBe(true)
      // A letter typed: the field ends lower, and the list keeps to its room.
      const all = await type(page, 'b')
      expect((await room(page)).faults, `${size.join('x')}, the page as a press on the field leaves it, a letter typed`).toEqual([])
      await emptyAgain(page, 1, all)
      const again = await room(page)
      expect(again.faults, `${size.join('x')}, the page as a press on the field leaves it, the field emptied again`).toEqual([])
      expect(Math.abs(again.height - first.height), `${size.join('x')}: with the field emptied again the list is as tall as it opened`).toBeLessThanOrEqual(1)

      // The field at the window's foot: the list has to open upward.
      await putAway(page)
      await page.locator(FIELD).evaluate(async own => {
        own.scrollIntoView({ block: 'end', behavior: 'instant' })
        await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
      })
      await openWhereItIs(page)
      const low = await room(page)
      expect(low.upward, `${size.join('x')}, the field at the window's foot: the list opens upward`).toBe(true)
      expect(low.faults, `${size.join('x')}, the field at the window's foot`).toEqual([])
      await type(page, 'b')
      expect((await room(page)).faults, `${size.join('x')}, the field at the window's foot, a letter typed`).toEqual([])
      await emptyAgain(page, 1, all)

      // The field high in the window, under the search row: the list opens under it, and the
      // filters' foot is in the window under it, beside the list too, where the page has gone
      // far enough for the search row to hold the filters.
      await putAway(page)
      await page.locator(FIELD).evaluate(async own => {
        scrollTo({ top: 600, behavior: 'instant' })
        own.scrollIntoView({ block: 'start', behavior: 'instant' })
        await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
      })
      await openWhereItIs(page)
      const high = await room(page)
      expect(high.upward, `${size.join('x')}, the field high in the window: the list opens under it`).toBe(false)
      expect(high.footInSight, `${size.join('x')}, the field high in the window: the filters' foot is in the window under it`).toBe(true)
      expect(high.faults, `${size.join('x')}, the field high in the window`).toEqual([])
      await type(page, 'b')
      const typed = await room(page)
      expect(typed.upward, `${size.join('x')}, the field high in the window, a letter typed: the list is under the field`).toBe(false)
      expect(typed.faults, `${size.join('x')}, the field high in the window, a letter typed`).toEqual([])
      await emptyAgain(page, 1, all)
    })
  }

  // One card has "anat" in its texts. Its row fits under a field that has less room than the row
  // above the filters' foot and that much room and more down to the window's foot, which is all
  // Material asks for: so Material puts such a list under the field, where the whole list stood
  // above it. The list then has the room under the field and no more, and the row is cut.
  // Not in a window of 772x1024: there the field stands 425px above the filters' foot with the
  // page at its top, and no scroll brings it nearer.
  test('a text that leaves one row leaves a list that ends above the filters\' foot', async ({ page }) => {
    for (const size of test.info().project.name === 'desktop' ? [[1280, 800], [1280, 600]] as [number, number][] : windows()) {
      await visit(page, size)
      await openBonusList(page)
      await putAway(page)
      await page.locator(FIELD).evaluate(async own => {
        scrollTo({ top: 600, behavior: 'instant' })
        own.scrollIntoView({ block: 'start', behavior: 'instant' })
        await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
      })
      await openWhereItIs(page)
      const all = await type(page, 'anat')
      await expect(page.locator(OPTION), `${size.join('x')}: one card has "anat" in its texts`).toHaveCount(1)
      const whole = await room(page)
      expect(whole.upward, `${size.join('x')}, the field high in the window: the one row is under it`).toBe(false)
      expect(whole.faults, `${size.join('x')}, the field high in the window, one row`).toEqual([])

      // The field, with its text, so far above the filters' foot that the row lacks 40px there.
      await putAway(page)
      expect(Math.abs(await fieldOverFoot(page, whole.height - 40)), `${size.join('x')}: the field is brought to its place above the filters' foot`).toBeLessThanOrEqual(1)
      await openWhereItIs(page)
      await expect(page.locator(OPTION), `${size.join('x')}: the list opens with the row the field's text leaves`).toHaveCount(1)
      const opened = await room(page)
      expect(opened.footInSight, `${size.join('x')}: the filters' foot is in the window under the field`).toBe(true)
      expect(opened.upward, `${size.join('x')}, the list opened with one row: under the field`).toBe(false)
      expect(opened.height, `${size.join('x')}, the list opened with one row: cut to the room under the field`).toBeLessThan(whole.height - 30)
      expect(opened.faults, `${size.join('x')}, the list opened with one row`).toEqual([])

      // The field emptied: the whole list, above the field where Material puts it there (in a
      // window 600px tall a list as tall as the room above the field fits under it, and stays).
      await emptyAgain(page, 4, all)
      expect((await room(page)).faults, `${size.join('x')}, the field emptied`).toEqual([])

      // And the text typed with the list open: under the field again, and above the foot.
      await type(page, 'anat')
      await expect(page.locator(OPTION)).toHaveCount(1)
      const typed = await room(page)
      expect(typed.upward, `${size.join('x')}, the text typed with the list open: under the field`).toBe(false)
      expect(typed.faults, `${size.join('x')}, the text typed with the list open`).toEqual([])
    }
  })

  // The planted change: the list made as tall as it may ever be, whatever room it has. In a window
  // of 1280x800 the list opens upward from a field that stands 335px under the row with the count
  // of cards, and a list of 440px lies across that row. On a phone of 390x844 it opens under a
  // field that stands 339px above the filters' foot, and a list of 440px lies across that foot.
  test('a list that is made taller than its room is named', async ({ page }) => {
    const wide = test.info().project.name === 'desktop'
    await visit(page, wide ? [1280, 800] : [390, 844])
    await openBonusList(page)
    const before = await room(page)
    expect(before.upward, wide ? 'the list opens upward here' : 'the list opens under the field here').toBe(wide)
    if (wide) expect(before.foundInSight, 'the row with the count of cards is in sight above the field').toBe(true)
    else expect(before.footInSight, 'the filters\' foot is in the window under the field').toBe(true)
    expect(before.faults).toEqual([])
    await page.addStyleTag({ content: `${PANEL} { max-height: 440px !important }` })
    await page.evaluate(() => dispatchEvent(new Event('resize')))
    await page.evaluate(listAtRest)
    const after = await room(page)
    expect(after.height, 'the planted list').toBeGreaterThan(before.height)
    expect(after.faults.join('; '), 'what the look says of the planted list').toContain(wide ? 'lies on the row with the count of cards' : 'lies on the filters\' foot')
  })
})
