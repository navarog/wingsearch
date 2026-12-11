import { Locator, Page } from '@playwright/test'
import { RULES_PAGE } from '../src/app/store/rules-page'
import { test, expect, expectPath, tiles } from './fixtures'

// The note beside a ruling. A ruling's text is the site's summary of an answer, and every ruling,
// in the four places the site shows one, has a small mark after its source that says so: on the
// mouse over it, on the keyboard's focus and on a press it shows a box with what the text is, that
// it was drafted with a language model or edited with one where the repository's records show one
// of the two, and the original as a link (or the name of the document, where the source is one).
//
// Nothing here answers the cookie question, so every test is a first visit, with the question on
// the page, at 1280x800 and at 390x844; the tests of where the marks lie also run at 900px wide.
// No link to a source is followed: the guard in fixtures.ts fails a test whose page asks another
// host for anything, and the links are read by their address and hit-tested, never pressed.

const SUMMARY = 'This text is the site\'s summary of the ruling.'
const MODEL = 'It was drafted with a language model.'
const EDITED = 'It was edited with a language model.'
/** What a note can say: that the text is a summary, and after it at most one of the two sentences about a model. */
const SAYS = [SUMMARY, `${SUMMARY} ${MODEL}`, `${SUMMARY} ${EDITED}`]

// European Honey Buzzard: three rulings of its own and six it shares. The first is from the
// publisher's site and was drafted with a language model, the third is from a rulebook and no
// record says who worded it. The first of the shared ones ("Rerolling dice") stood in the rulings
// file before any model drafted one and was reworded with one since, and the last of them is a
// link with no record of a model at all.
const BIRD = { id: 120, name: 'European Honey Buzzard', rulings: 9 }
// Rodentologist: two rulings. The first is from the card update pack and stood in the rulings file
// before any model drafted one, with a few words changed since; the second came later, as a draft.
const BONUS = { id: 1026, name: 'Rodentologist', rulings: 2 }
// Its first ruling is "Players may look through the discard pile at any time.", from Facebook, which
// stood in the rulings file before any model drafted one.
const QUESTION = 'Can I look through the discard pile'

const dialog = (page: Page) => page.getByRole('dialog')
const finder = (page: Page) => page.getByRole('dialog', { name: 'Rules questions' })
/** The mark of the note in a ruling, by the name a screen reader says, and the box it shows. */
const mark = (ruling: Locator) => ruling.getByRole('button', { name: 'About this text' })
const box = (ruling: Locator) => ruling.locator('app-ruling-note .box')
/** The link to the source that the ruling had before the note: its icon. */
const sourceLink = (ruling: Locator) => ruling.locator('a[aria-label^="Ruling source: "][href]')
const openBoxes = (page: Page) => page.locator('app-ruling-note .box.shown')
const words = async (part: Locator) => (await part.textContent()).replace(/\s+/g, ' ').trim()

/** The four places a ruling is shown: each opens its place and gives the rulings in it. */
const PLACES: { [name: string]: (page: Page) => Promise<Locator> } = {
  'a bird\'s page': async page => {
    await page.goto(`./card/${BIRD.id}`)
    await expect(dialog(page)).toHaveAccessibleName(BIRD.name)
    await expect(dialog(page).locator('.card-page')).not.toHaveClass(/arriving/)
    // On a phone the rulings a card shares are folded under their heading: opened, as a reader opens them.
    for (const line of await dialog(page).locator('details.related:not([open]) > summary').all()) await line.click()
    const rulings = dialog(page).locator('.rulings .ruling')
    await expect(rulings).toHaveCount(BIRD.rulings)
    return rulings
  },
  'the rules question page': async page => {
    // A place only while the site has the page: without it every test that opens this place is skipped.
    test.skip(!RULES_PAGE, 'the site has no rules question page (src/app/store/rules-page.ts)')
    await page.goto(`./rulings?ask=${encodeURIComponent(QUESTION)}`)
    await expect(finder(page).locator('.finder-status')).not.toHaveClass(/waiting/)
    const rulings = finder(page).locator('.ruling')
    await expect(rulings.first().locator('.ruling-text')).toHaveText('Players may look through the discard pile at any time.')
    return rulings
  },
  'a bonus card\'s dialog': async page => {
    await page.goto(`./card/${BONUS.id}`)
    await expect(dialog(page)).toHaveAccessibleName(BONUS.name)
    const rulings = dialog(page).locator('.rulings .ruling')
    await expect(rulings).toHaveCount(BONUS.rulings)
    return rulings
  },
  'the list': async page => {
    await page.goto('./?find=reroll&rulings=on')
    const rulings = page.locator('app-ruling-card')
    await expect(rulings.first()).toBeVisible()
    await expect(tiles(page).first()).toBeVisible()
    return rulings
  },
}
/** The two places that are walked with the mouse, a finger and the keyboard. */
const WALKED = ['a bird\'s page', 'the rules question page']

async function settled(page: Page) {
  await page.evaluate(() => document.fonts.ready)
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
}

for (const [place, open] of Object.entries(PLACES)) {
  test(`${place}: every ruling has the mark of the note after its source, closed and named`, async ({ page }) => {
    const rulings = await open(page)
    const count = await rulings.count()

    expect(count).toBeGreaterThan(1)
    await expect(page.locator('app-ruling-note')).toHaveCount(count)
    for (const ruling of await rulings.all()) {
      await expect(mark(ruling)).toHaveCount(1)
      await expect(mark(ruling)).toHaveAttribute('aria-expanded', 'false')
      // What the note says is the mark's description, so a screen reader has it without opening anything.
      await expect(mark(ruling)).toHaveAccessibleDescription(
        new RegExp(`^${SUMMARY.replace(/[.']/g, '\\$&')}( It was (drafted|edited) with a language model\\.)?$`))
    }
    await expect(openBoxes(page)).toHaveCount(0)
    // The mark comes straight after the source's control, in the page's order.
    const order = await rulings.evaluateAll(all => all.map(ruling => {
      const note = ruling.querySelector('app-ruling-note')
      const before = note.previousElementSibling
      return !!before && (before.matches('.source') || /^Ruling source: /.test(before.getAttribute('aria-label') ?? ''))
    }))
    expect(order.filter(after => !after), 'rulings whose mark does not follow the source').toEqual([])
  })

  test(`${place}: the note says what the text is, and gives the source of that ruling`, async ({ page }) => {
    const rulings = await open(page)
    await settled(page)

    for (const ruling of await rulings.all()) {
      await mark(ruling).scrollIntoViewIfNeeded()
      await mark(ruling).click()
      await expect(box(ruling)).toBeVisible()
      await expect(openBoxes(page), 'one note at a time').toHaveCount(1)
      await expect(mark(ruling)).toHaveAttribute('aria-expanded', 'true')
      await expect(box(ruling).locator('.title')).toHaveText('Summary')
      const says = await words(box(ruling).locator('.says'))
      expect(SAYS).toContain(says)

      if (await sourceLink(ruling).count()) {
        // The original is the address the source's own icon leads to, under the name of its site.
        const link = box(ruling).getByRole('link')
        await expect(link).toHaveAttribute('href', await sourceLink(ruling).getAttribute('href'))
        await expect(link).toHaveAttribute('target', '_blank')
        await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
        const site = (await sourceLink(ruling).getAttribute('aria-label')).replace('Ruling source: ', '')
        expect(await words(box(ruling).locator('.origin'))).toBe(`The original: ${site}`)
      } else {
        // A source that is a document has no address in the repository: its name, and no link.
        await expect(box(ruling).getByRole('link')).toHaveCount(0)
        expect(await words(box(ruling).locator('.origin'))).toMatch(/^Source: \S/)
      }
      await mark(ruling).click()
      await expect(box(ruling)).toBeHidden()
    }
  })
}

test('a bird\'s page: the note has the words of each ruling\'s own record and source', async ({ page }) => {
  const rulings = await PLACES['a bird\'s page'](page)
  const said = async (ruling: Locator) => {
    await mark(ruling).scrollIntoViewIfNeeded()
    await mark(ruling).click()
    await expect(box(ruling)).toBeVisible()
    return [await words(box(ruling).locator('.says')), await words(box(ruling).locator('.origin'))]
  }

  // Drafted with a language model, from the publisher's site.
  expect(await said(rulings.nth(0))).toEqual([`${SUMMARY} ${MODEL}`, 'The original: Stonemaier Games'])
  // From a rulebook, in the file since 2020: no record of who worded it, and no address to link.
  expect(await said(rulings.nth(2))).toEqual([SUMMARY, 'Source: Oceania Expansion rulebook'])
  // A general ruling that stood in the file before any model drafted one, reworded with one since:
  // edited, and not drafted.
  expect(await said(rulings.nth(3))).toEqual([`${SUMMARY} ${EDITED}`, 'The original: Stonemaier Games'])
  // A general ruling with a link and no such record.
  expect(await said(rulings.nth(BIRD.rulings - 1))).toEqual([SUMMARY, 'The original: Stonemaier Games'])
})

test('a bonus card\'s dialog: an older ruling that a model changed says edited, and a newer one says drafted', async ({ page }) => {
  const rulings = await PLACES['a bonus card\'s dialog'](page)
  const said = async (ruling: Locator) => {
    await mark(ruling).scrollIntoViewIfNeeded()
    await mark(ruling).click()
    await expect(box(ruling)).toBeVisible()
    return [await words(box(ruling).locator('.says')), await words(box(ruling).locator('.origin'))]
  }

  expect(await said(rulings.nth(0))).toEqual([`${SUMMARY} ${EDITED}`, 'Source: Card update pack.'])
  expect(await said(rulings.nth(1))).toEqual([`${SUMMARY} ${MODEL}`, 'The original: Stonemaier Games'])
})

test('the rules question page: a ruling no record shows a model for says only that it is a summary', async ({ page }) => {
  const rulings = await PLACES['the rules question page'](page)
  await mark(rulings.first()).click()

  expect(await words(box(rulings.first()).locator('.says'))).toBe(SUMMARY)
  expect(await words(box(rulings.first()).locator('.origin'))).toBe('The original: Facebook')
})

for (const place of WALKED) {
  test(`${place}: the mouse over the mark shows the note, which stays while the mouse crosses to its link`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'a finger does not hover; the next test is its')
    const rulings = await PLACES[place](page)
    const first = rulings.first()
    await settled(page)
    await mark(first).scrollIntoViewIfNeeded()
    const before = await first.boundingBox()

    await mark(first).hover()
    await expect(box(first)).toBeVisible()
    await expect(box(first)).toContainText(SUMMARY)
    // The box is drawn over the page and takes no room in it.
    expect(await first.boundingBox()).toEqual(before)

    // From the mark down to the link, through the gap between the mark and the box, as a hand moves it.
    const link = box(first).getByRole('link')
    const to = await link.boundingBox()
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 })
    await page.waitForTimeout(600)
    await expect(box(first)).toBeVisible()
    expect(await link.evaluate(a => a.contains(document.elementFromPoint(
      a.getBoundingClientRect().left + a.getBoundingClientRect().width / 2,
      a.getBoundingClientRect().top + a.getBoundingClientRect().height / 2))), 'the link takes a press at its middle').toBe(true)

    // Away from both: the note goes, and the page behind it stays.
    await page.mouse.move(to.x + to.width / 2, to.y + 300, { steps: 6 })
    await expect(box(first)).toBeHidden()
    await expect(first).toBeVisible()
  })

  test(`${place}: a tap on the mark shows the note inside the screen, and a tap elsewhere puts it away`, async ({ page, hasTouch }) => {
    test.skip(!hasTouch, 'the mouse has the test before this one')
    const rulings = await PLACES[place](page)
    const first = rulings.first()
    await settled(page)

    await mark(first).tap()
    await expect(box(first)).toBeVisible()
    await expect(box(first)).toBeInViewport({ ratio: 1 })
    // The link is as tall as a finger needs.
    const link = await box(first).getByRole('link').boundingBox()
    expect(link.height).toBeGreaterThanOrEqual(44)
    // A tap on the note's own words keeps it.
    await box(first).locator('.says').tap()
    await expect(box(first)).toBeVisible()

    // A tap on the ruling's text, which is no link at its first letters.
    await first.locator('[applinkwatcher], .ruling-text, span').first().tap({ position: { x: 6, y: 8 } })
    await expect(box(first)).toBeHidden()

    await mark(first).tap()
    await expect(box(first)).toBeVisible()
    await mark(first).tap()
    await expect(box(first)).toBeHidden()
    await expect(first).toBeVisible()
  })

  test(`${place}: Tab shows the note, Tab again reaches its link, and Escape closes the note and not the page`, async ({ page }) => {
    const rulings = await PLACES[place](page)
    const first = rulings.first()
    const behind = place === 'a bird\'s page' ? `card/${BIRD.id}` : 'rulings'
    await settled(page)

    await sourceLink(first).focus()
    await page.keyboard.press('Tab')
    await expect(mark(first)).toBeFocused()
    await expect(box(first)).toBeVisible()
    await expect(box(first)).toBeInViewport({ ratio: 1 })

    await page.keyboard.press('Tab')
    await expect(box(first).getByRole('link')).toBeFocused()
    await expect(box(first)).toBeVisible()

    // Escape on the link: the note closes, the focus is on the mark again, and the page is still there.
    await page.keyboard.press('Escape')
    await expect(box(first)).toBeHidden()
    await expect(mark(first)).toBeFocused()
    await expect(first).toBeVisible()
    await expectPath(page, behind)

    // Enter and Space open and close it.
    await page.keyboard.press('Enter')
    await expect(box(first)).toBeVisible()
    await page.keyboard.press('Space')
    await expect(box(first)).toBeHidden()
    await page.keyboard.press('Space')
    await expect(box(first)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(box(first)).toBeHidden()
    await expect(first).toBeVisible()
    await expectPath(page, behind)

    // Back to the source and forward again: the focus arriving shows the note, and leaving closes it.
    await page.keyboard.press('Shift+Tab')
    await expect(sourceLink(first)).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(box(first)).toBeVisible()
    await page.keyboard.press('Shift+Tab')
    await expect(box(first)).toBeHidden()

    // With no note open, Escape is the page's own key again.
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toHaveCount(0)
    await expectPath(page, '')
  })
}

for (const place of WALKED) {
  // The mouse over the mark leaves the focus where it was, so the key is pressed with the focus
  // outside the note. The page behind used to close on it.
  test(`${place}: Escape closes a note the mouse opened while the focus is elsewhere, and not the page`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'a finger does not hover; the next test is for both')
    const rulings = await PLACES[place](page)
    const first = rulings.first()
    const behind = place === 'a bird\'s page' ? `card/${BIRD.id}` : 'rulings'
    await settled(page)
    await mark(first).scrollIntoViewIfNeeded()

    await mark(first).hover()
    await expect(box(first)).toBeVisible()
    expect(await first.evaluate(ruling => ruling.querySelector('app-ruling-note').contains(document.activeElement)),
      'the focus is not in the note').toBe(false)

    await page.keyboard.press('Escape')
    await expect(box(first)).toBeHidden()
    await expect(first).toBeVisible()
    await expectPath(page, behind)

    // With the note closed, Escape is the page's own key again.
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toHaveCount(0)
    await expectPath(page, '')
  })

  // Not every browser gives a pressed button the focus (Safari does not). There is no such
  // browser here, so the press is made that way: the mark's mousedown is cancelled.
  test(`${place}: Escape closes a note that a press opened without the focus coming to the mark, and not the page`, async ({ page }) => {
    const rulings = await PLACES[place](page)
    const first = rulings.first()
    const behind = place === 'a bird\'s page' ? `card/${BIRD.id}` : 'rulings'
    await settled(page)
    await mark(first).scrollIntoViewIfNeeded()
    await mark(first).evaluate(button => button.addEventListener('mousedown', event => event.preventDefault()))

    await mark(first).click()
    await expect(box(first)).toBeVisible()
    await expect(mark(first)).not.toBeFocused()
    // The mouse goes away, and the note stays: the press has pinned it.
    await page.mouse.move(2, 2)
    await page.waitForTimeout(500)
    await expect(box(first)).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(box(first)).toBeHidden()
    await expect(first).toBeVisible()
    await expectPath(page, behind)

    await page.keyboard.press('Escape')
    await expect(dialog(page)).toHaveCount(0)
    await expectPath(page, '')
  })
}

// A page is used again for the next card, so the note at one place stands on another ruling then,
// and the page gives the focus back to the control that had it. That used to open the note.
test('a bird\'s page: Back to another card opens no note, though the focus comes back to a mark', async ({ page }) => {
  const HAWFINCH = { id: 145, name: 'Hawfinch' }
  const rulings = await PLACES['a bird\'s page'](page)
  await settled(page)
  // The second ruling of the page names the Hawfinch, and the name is a link to its page.
  await rulings.nth(1).locator(`[applink="/card/${HAWFINCH.id}"]`).first().click()
  await expect(dialog(page)).toHaveAccessibleName(HAWFINCH.name)
  await expect(dialog(page).locator('.card-page')).not.toHaveClass(/arriving/)
  await expectPath(page, `card/${HAWFINCH.id}`)

  // The keyboard on the mark of that page's first ruling: its note is open.
  const first = dialog(page).locator('.rulings .ruling').first()
  await sourceLink(first).focus()
  await page.keyboard.press('Tab')
  await expect(mark(first)).toBeFocused()
  await expect(box(first)).toBeVisible()
  await expect(box(first)).toContainText('The original: Stonemaier Games')

  await page.goBack()
  await expect(dialog(page)).toHaveAccessibleName(BIRD.name)
  await expect(dialog(page).locator('.card-page')).not.toHaveClass(/arriving/)
  await expectPath(page, `card/${BIRD.id}`)
  await settled(page)
  // The mark at the same place has the focus again, as any control would, and nothing is open.
  await expect(mark(first)).toBeFocused()
  await expect(openBoxes(page)).toHaveCount(0)

  // The keyboard still opens it: away from the mark and back.
  await page.keyboard.press('Shift+Tab')
  await expect(openBoxes(page)).toHaveCount(0)
  await page.keyboard.press('Tab')
  await expect(mark(first)).toBeFocused()
  await expect(box(first)).toBeVisible()
  await expect(box(first)).toContainText(MODEL)
})

// ---- where the marks lie ----

interface Lie {
  marks: number
  /** Whether a finger is what presses here: a narrow screen, or a pointer that is one. */
  finger: boolean
  small: string[]
  onSource: string[]
  missed: string[]
  others: number
  othersMissed: string[]
  /**
   * Controls of another ruling that a mark's area reaches into: how many, at how many of them a press
   * in the shared corner is that control's, and those where it would be the mark's.
   */
  reached: number
  kept: number
  taken: string[]
  outside: string[]
  taller: string[]
}

/** Where every mark among `rulings` lies: its size, its source's control, and what a press at its middle hits. */
const lie = (rulings: Locator): Promise<Lie> => rulings.evaluateAll(async all => {
  const finger = matchMedia('(max-width: 599px), (pointer: coarse)').matches
  const frame = () => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
  const name = (ruling: Element) => ruling.textContent.trim().replace(/\s+/g, ' ').slice(0, 40)
  const out: Lie = {
    marks: 0, finger, small: [], onSource: [], missed: [], others: 0, othersMissed: [], reached: 0, kept: 0, taken: [], outside: [],
    taller: [],
  }
  const pressed = 'a[href], a[routerlink], [applink], button, .source'
  const hitAt = (el: Element) => {
    el.scrollIntoView({ block: 'center', behavior: 'instant' })
    const at = el.getBoundingClientRect()
    return document.elementFromPoint(at.left + at.width / 2, at.top + at.height / 2)
  }
  const says = (hit: Element | null) => hit ? `<${hit.tagName.toLowerCase()} class="${hit.className}">` : 'nothing'

  for (const ruling of all) {
    const mark = ruling.querySelector('app-ruling-note .mark')
    const source = ruling.querySelector('.source') ?? ruling.querySelector('[aria-label^="Ruling source: "]')
    if (!mark || !source) {
      out.missed.push(`"${name(ruling)}" has no mark or no source`)
      continue
    }
    out.marks++
    const hit = hitAt(mark)
    const m = mark.getBoundingClientRect()
    const s = source.getBoundingClientRect()
    const least = finger ? 44 : 24
    if (m.width < least || m.height < least) out.small.push(`"${name(ruling)}": ${m.width} by ${m.height}`)
    const over = Math.min(m.right, s.right) - Math.max(m.left, s.left)
    const under = Math.min(m.bottom, s.bottom) - Math.max(m.top, s.top)
    if (over > 0 && under > 0) out.onSource.push(`"${name(ruling)}": ${over.toFixed(1)} by ${under.toFixed(1)}`)
    if (!hit || !mark.contains(hit)) out.missed.push(`"${name(ruling)}": a press on the mark would hit ${says(hit)}`)
    // A finger's mark reaches under its line, and where the next ruling begins close under it, into
    // a control of that ruling. A press there is not the mark's: it takes nothing from a neighbour.
    // (Only what is in the same dialog is a neighbour: the list behind a dialog lies under all of it.)
    const layer = ruling.closest('mat-dialog-container, cdk-dialog-container, .cdk-dialog-container') ?? document
    for (const other of Array.from(layer.querySelectorAll(pressed))) {
      if (ruling.contains(other) || other.closest('app-ruling-note') || !(other as HTMLElement).offsetParent) continue
      for (const part of Array.from(other.getClientRects())) {
        const wide = Math.min(m.right, part.right) - Math.max(m.left, part.left)
        const deep = Math.min(m.bottom, part.bottom) - Math.max(m.top, part.top)
        if (wide <= 0.05 || deep <= 0.05) continue
        out.reached++
        const there = document.elementFromPoint(Math.max(m.left, part.left) + wide / 2, Math.max(m.top, part.top) + deep / 2)
        if (there && other.contains(there)) out.kept++
        if (there && mark.contains(there)) {
          out.taken.push(`"${name(ruling)}": the mark takes a press ${wide.toFixed(1)} by ${deep.toFixed(1)}px into ` +
            `"${other.getAttribute('aria-label') || other.textContent.trim().slice(0, 30)}"`)
        }
      }
    }
    // Inside the window, sideways: a mark that reached out of it would make the page scroll.
    if (m.left < 0 || m.right > document.documentElement.clientWidth) out.outside.push(`"${name(ruling)}": ${m.left} to ${m.right}`)

    // Everything else in the ruling that takes a press still takes it at its middle.
    for (const other of Array.from(ruling.querySelectorAll(pressed))) {
      if (other.closest('app-ruling-note') || !(other as HTMLElement).offsetParent) continue
      out.others++
      // A link that runs over two lines has its middle between them: the middle of its first line is asked.
      other.scrollIntoView({ block: 'center', behavior: 'instant' })
      const part = other.getClientRects()[0]
      const there = document.elementFromPoint(part.left + part.width / 2, part.top + part.height / 2)
      if (!there || !(other.contains(there) || there.contains(other))) {
        out.othersMissed.push(`"${other.getAttribute('aria-label') || other.textContent.trim().slice(0, 30)}" would hit ${says(there)}`)
      }
    }
  }

  // The mark makes no line taller: without the notes a ruling is as tall, or shorter by whole lines
  // where the mark, kept with the source's icon, had to go to a line of its own.
  const tall = () => all.map(ruling => ruling.getBoundingClientRect().height)
  const withNotes = tall()
  const hide = document.createElement('style')
  hide.textContent = 'app-ruling-note { display: none !important }'
  document.head.appendChild(hide)
  await frame()
  const without = tall()
  hide.remove()
  await frame()
  all.forEach((ruling, at) => {
    const more = withNotes[at] - without[at]
    const text = ruling.querySelector('.ruling-text, [applinkwatcher], span') ?? ruling
    const line = parseFloat(getComputedStyle(text).lineHeight)
    const lines = more / line
    if (more < -0.01 || Math.abs(lines - Math.round(lines)) > 0.02 || lines > 1.02) {
      out.taller.push(`"${name(ruling)}": ${more.toFixed(2)}px taller with the note, on lines of ${line}px`)
    }
  })
  return out
})

async function expectMarksLieClear(page: Page, place: string) {
  const rulings = await PLACES[place](page)
  await settled(page)
  const found = await lie(rulings)

  expect(found.marks, 'marks looked at').toBe(await rulings.count())
  expect(found.small, `marks smaller than ${found.finger ? '44 by 44' : '24 by 24'}px`).toEqual([])
  expect(found.onSource, 'marks that lie on the control of their source').toEqual([])
  expect(found.missed, 'marks a press at their middle would miss').toEqual([])
  expect(found.outside, 'marks that reach out of the window').toEqual([])
  expect(found.others, 'the other controls of the rulings').toBeGreaterThanOrEqual(found.marks)
  expect(found.othersMissed, 'controls beside a mark that a press at their middle would miss').toEqual([])
  expect(found.taken, 'controls of another ruling from which a mark\'s area takes a press').toEqual([])
  expect(found.taller, 'rulings whose lines are taller with the mark in them').toEqual([])
  // Nothing scrolls sideways for the marks.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)

  // Every note, opened, lies inside the window with its link pressable, and not over its own mark.
  for (const ruling of await rulings.all()) {
    await mark(ruling).scrollIntoViewIfNeeded()
    await mark(ruling).click()
    await expect(box(ruling)).toBeVisible()
    const where = await ruling.evaluate(el => {
      const shown = el.querySelector('app-ruling-note .box').getBoundingClientRect()
      const symbol = el.querySelector('app-ruling-note .mark mat-icon').getBoundingClientRect()
      const link = el.querySelector('app-ruling-note .box a')
      const at = link?.getBoundingClientRect()
      return {
        inside: shown.left >= 0 && shown.top >= 0 && shown.right <= document.documentElement.clientWidth && shown.bottom <= window.innerHeight,
        clear: shown.top >= symbol.bottom || shown.bottom <= symbol.top,
        link: !link || link.contains(document.elementFromPoint(at.left + at.width / 2, at.top + at.height / 2)),
        box: `${Math.round(shown.left)}, ${Math.round(shown.top)} to ${Math.round(shown.right)}, ${Math.round(shown.bottom)}`,
      }
    })
    expect(where, `the note of "${(await words(ruling)).slice(0, 40)}"`).toMatchObject({ inside: true, clear: true, link: true })
    await mark(ruling).click()
    await expect(box(ruling)).toBeHidden()
  }

  if (place === 'the list') {
    // The cookie question is on the page with the rulings, still to be answered, and its two
    // buttons take their own presses.
    const question = page.locator('app-consent button')
    await expect(question).toHaveCount(2)
    for (const button of await question.all()) {
      expect(await button.evaluate(el => {
        el.scrollIntoView({ block: 'center', behavior: 'instant' })
        const at = el.getBoundingClientRect()
        return el.contains(document.elementFromPoint(at.left + at.width / 2, at.top + at.height / 2))
      }), 'a button of the cookie question takes a press at its middle').toBe(true)
    }
  }
}

for (const place of Object.keys(PLACES)) {
  test(`${place}: on a first visit every mark takes a press at its middle, clear of its source, and makes no line taller`,
    async ({ page }) => {
      await expectMarksLieClear(page, place)
    })
}

// A bonus card with rulings that begin with a card's link (its third with Red Junglefowl's, its fifth
// with its own). In a bonus card's dialog the rulings stand 10px apart, and a finger's mark reaches 23px
// under its line: into that link.
const CLOSE = { id: 1007, name: 'Cartographer', rulings: 7 }

test('a bonus card\'s dialog: where a finger\'s mark reaches into a link of the next ruling, a press there is the link\'s',
  async ({ page, hasTouch }) => {
    test.skip(!hasTouch, 'a mouse\'s mark is 24px and reaches into no other ruling')
    await page.goto(`./card/${CLOSE.id}`)
    await expect(dialog(page)).toHaveAccessibleName(CLOSE.name)
    const rulings = dialog(page).locator('.rulings .ruling')
    await expect(rulings).toHaveCount(CLOSE.rulings)
    await settled(page)
    const found = await lie(rulings)

    // Without a mark that reaches into the next ruling this test holds nothing: it then wants another card.
    expect(found.reached, 'links of the next ruling that a mark reaches into').toBeGreaterThan(0)
    expect(found.kept, 'of them, those that take a press in the corner they share with the mark').toBe(found.reached)
    expect(found.taken, 'links of the next ruling from which a mark\'s area takes a press').toEqual([])
    expect(found.missed, 'marks a press at their middle would miss').toEqual([])
    expect(found.onSource, 'marks that lie on the control of their source').toEqual([])
  })

// Between a phone and a wide window: where the cookie question stands in the room under the search
// panel, and a bird's page has two columns.
test.describe('at 900px wide', () => {
  test.use({ viewport: { width: 900, height: 800 } })

  for (const place of Object.keys(PLACES)) {
    test(`${place}: on a first visit every mark takes a press at its middle, clear of its source, and makes no line taller`,
      async ({ page }) => {
        await expectMarksLieClear(page, place)
      })
  }
})

// A bird's page has a bar that stays over its top, and a mark that the bar hides has no box. A
// browser brings what takes the keyboard into view and stops as soon as it is inside what scrolls,
// whose top is under the bar: a mark that Shift+Tab came up to stood there, with the keyboard on it
// and no box. Each mark keeps the bar's room free over itself when it is brought into view, so
// every mark the keyboard comes to is in sight under the bar and shows its box.
test.describe('at 1000x600', () => {
  test.use({ viewport: { width: 1000, height: 600 } })

  test('a bird\'s page: Tab down the page and Shift+Tab back up never leave the keyboard on a mark that the page\'s bar hides', async ({
    page, isMobile,
  }) => {
    test.skip(isMobile, 'a window of this width is a desktop\'s')
    await PLACES['a bird\'s page'](page)
    await settled(page)
    for (const [key, way] of [['Tab', 'down the page'], ['Shift+Tab', 'back up']]) {
      let marks = 0
      for (let press = 0; press < 80; press++) {
        await page.keyboard.press(key)
        const at = await page.evaluate(async () => {
          await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
          const mark = document.activeElement
          if (!mark?.matches('app-ruling-note button.mark')) return null
          const bar = document.querySelector('app-card-page-bar').getBoundingClientRect().bottom
          const icon = (mark.querySelector('mat-icon') ?? mark).getBoundingClientRect()
          const box = mark.closest('app-ruling-note').querySelector('.box')
          const open = box.matches(':popover-open')
          return {
            // By how much the mark's symbol begins above the bar's foot, and the open box.
            underTheBar: Math.max(0, Math.round(bar - icon.top)),
            open,
            boxOverTheBar: open ? Math.max(0, Math.round(bar - box.getBoundingClientRect().top)) : 0,
          }
        })
        if (!at) continue
        marks++
        expect(at, `mark ${marks} that takes the keyboard on the way ${way}`).toEqual({ underTheBar: 0, open: true, boxOverTheBar: 0 })
      }
      expect(marks, `marks that took the keyboard on the way ${way}`).toBeGreaterThanOrEqual(BIRD.rulings)
    }
  })
})

test('the list: for a visitor who has answered the cookie question the marks lie as clear', async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
  await expectMarksLieClearAnswered(page)
})

async function expectMarksLieClearAnswered(page: Page) {
  const rulings = await PLACES['the list'](page)
  await settled(page)
  await expect(page.locator('app-consent button')).toHaveCount(0)
  const found = await lie(rulings)

  expect(found.marks).toBe(await rulings.count())
  expect([found.small, found.onSource, found.missed, found.outside, found.othersMissed, found.taken, found.taller])
    .toEqual([[], [], [], [], [], [], []])
}
