import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Page } from '@playwright/test'
import { test, expect, searchBox, tiles } from './fixtures'
import { COUNTS, FOOTER, QUESTION, SAYS, WHAT, WHAT_ADDRESS } from './count-lines'

// The cookie question is one line and two buttons, in a box no larger than that takes: the line
// and the two choices in one row where the box has the room, and the choices under the line where
// it has not. It holds no paragraph, no list and no picture, and it does not name the counter
// without cookies: the footer says that in one short line, with a link to the part of the README
// that says everything that is counted.
//
// These tests measure the box on a first visit: its height at three sizes of the window, what it
// holds, and that nothing of it is cut off or reaches out of the window, in every language the
// site has. Until December 2026 the question was a heading, two paragraphs and two buttons on a
// picture, 460 by 274px at 1280x800 and 385 by 274px on a phone 390px wide.
//
// What the answers do (nothing is asked of Google before Accept or after Decline, the answer is
// kept, the footer's "Cookie settings" asks again) is held where it always was: smoke.spec.ts,
// consent-placement.spec.ts, question-leaves.spec.ts and view-address.spec.ts.

const SITE = process.env.E2E_SITE || 'dist/wingsearch'
const LANGUAGES: { code: string, english: string }[] = JSON.parse(readFileSync('i18n/languages.json', 'utf8'))

/** The most the box may be tall, in px: with the line and the buttons in one row, on a phone, and in any language on a phone. */
const ONE_ROW = 72
const ON_A_PHONE = 120
const IN_ANY_LANGUAGE = 150
/** A finger's height. */
const FINGER = 44

/** The question in the search form, found by its place and not by its words, which are a translator's. */
const box = (page: Page) => page.locator('app-search app-consent mat-card')

interface Words {
  tag: string
  text: string
  lang: string | null
  /** How many rows its words take. */
  rows: number
  left: number
  top: number
  right: number
  bottom: number
  width: number
  height: number
}

interface Drawn {
  width: number
  height: number
  left: number
  right: number
  /** Every element of the box that holds words of its own, in the order of the page. */
  words: Words[]
  text: string
  /** Pictures in the box: an element that draws one, or a ground that is one. */
  pictures: string[]
  /** What reaches out of the box, and what holds more than it shows. */
  outside: string[]
  cut: string[]
  window: number
  /** How wide the page is: wider than the window, it scrolls sideways. */
  page: number
}

/** The box as the browser has drawn it. */
const drawn = (page: Page): Promise<Drawn> => box(page).evaluate(card => {
  const round = (n: number) => Math.round(n * 10) / 10
  const name = (el: Element) => `<${el.tagName.toLowerCase()}${el.className ? ` class="${el.className}"` : ''}>`
  const within = [card, ...Array.from(card.querySelectorAll('*'))]
  const frame = card.getBoundingClientRect()
  const words = within.filter(el => Array.from(el.childNodes).some(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim())).map(el => {
    const range = document.createRange()
    range.selectNodeContents(el)
    const rows = new Set(Array.from(range.getClientRects()).filter(rect => rect.width).map(rect => Math.round(rect.top))).size
    const r = el.getBoundingClientRect()
    return {
      tag: el.tagName.toLowerCase(), text: el.textContent.trim().replace(/\s+/g, ' '), lang: el.getAttribute('lang'), rows,
      left: round(r.left), top: round(r.top), right: round(r.right), bottom: round(r.bottom), width: round(r.width), height: round(r.height),
    }
  })
  const grounds = [card.parentElement, ...within].filter(el => getComputedStyle(el).backgroundImage !== 'none')
  return {
    width: round(frame.width), height: round(frame.height), left: round(frame.left), right: round(frame.right),
    words,
    text: card.textContent.trim().replace(/\s+/g, ' '),
    pictures: [...Array.from(card.querySelectorAll('img, picture, svg, canvas, video, object')), ...grounds].map(name),
    outside: within.slice(1).filter(el => {
      const r = el.getBoundingClientRect()
      return r.width > 0 && (r.left < frame.left - 0.5 || r.right > frame.right + 0.5 || r.top < frame.top - 0.5 || r.bottom > frame.bottom + 0.5)
    }).map(name),
    cut: within.filter(el => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1).map(name),
    window: innerWidth,
    page: document.documentElement.scrollWidth,
  }
})

/** A first visit to the list, in a language of the site: the question is there and the page's words and fonts have arrived. */
async function firstVisit(page: Page, language = 'en') {
  await page.goto(language === 'en' ? './' : `./?lang=${language}`)
  await expect(tiles(page)).toHaveCount(18)
  await expect(box(page)).toBeVisible()
  // The page says which language its words are in once that language's file is here, and draws the
  // words in its next pass: two frames in the page, which that pass comes before, and then the fonts
  // that the words ask for.
  await expect(page.locator('html')).toHaveAttribute('lang', language)
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  await page.evaluate(() => document.fonts.ready)
}

/**
 * One line of text and two buttons, and nothing else: no other element with words, no picture, and
 * not the counter's name. The two buttons are one size, a finger's height, side by side. Nothing
 * of the box is cut off, and neither the box nor the page reaches out of the window.
 */
function expectOneLineAndTwoButtons(box: Drawn, where: string) {
  expect.soft(box.words.map(words => words.tag), `${where}: the elements of the box that hold words`).toEqual(['strong', 'button', 'button'])
  expect.soft(box.text, `${where}: the box does not name the counter without cookies`).not.toMatch(/goat\s*counter/i)
  expect.soft(box.pictures, `${where}: pictures in the box`).toEqual([])
  expect.soft(box.outside, `${where}: what reaches out of the box`).toEqual([])
  expect.soft(box.cut, `${where}: what holds more than it shows`).toEqual([])
  expect.soft(box.left, `${where}: the box begins inside the window`).toBeGreaterThanOrEqual(0)
  expect.soft(box.right, `${where}: the box ends inside the window`).toBeLessThanOrEqual(box.window)
  expect.soft(box.page, `${where}: the page is no wider than the window`).toBeLessThanOrEqual(box.window)

  const buttons = box.words.filter(words => words.tag === 'button')
  expect.soft(buttons.length, `${where}: buttons`).toBe(2)
  if (buttons.length !== 2) return
  const [accept, decline] = buttons
  expect.soft(Math.abs(accept.width - decline.width), `${where}: the two buttons are one width (${accept.width} and ${decline.width}px)`).toBeLessThanOrEqual(0.5)
  expect.soft(Math.abs(accept.height - decline.height), `${where}: the two buttons are one height`).toBeLessThanOrEqual(0.5)
  expect.soft(Math.min(accept.height, decline.height), `${where}: a button is a finger's height`).toBeGreaterThanOrEqual(FINGER)
  expect.soft(decline.top, `${where}: the two buttons stand side by side`).toBe(accept.top)
  expect.soft(decline.left, `${where}: the second button begins where the first ends`).toBeGreaterThanOrEqual(accept.right - 0.5)
  for (const button of buttons) expect.soft(button.rows, `${where}: "${button.text}" is one row`).toBe(1)
}

test.describe('the question on a first visit', () => {
  test('at 1280x800 it is one row, the line and both buttons, in a box no taller than 72px', async ({ page, isMobile }) => {
    test.skip(isMobile, 'a wide window, in the desktop project')
    await firstVisit(page)
    const question = await drawn(page)
    expectOneLineAndTwoButtons(question, '1280x800')
    expect.soft(question.height, 'how tall the box is').toBeLessThanOrEqual(ONE_ROW)
    const [line, accept] = question.words
    expect.soft(line.text, 'the line').toBe(QUESTION)
    expect.soft(line.rows, 'the rows of the line').toBe(1)
    expect.soft(line.right, 'the line ends before the first button begins').toBeLessThanOrEqual(accept.left)
    expect.soft(line.top, 'the line begins no higher than the buttons').toBeGreaterThanOrEqual(accept.top)
    expect.soft(line.bottom, 'the line ends no lower than the buttons').toBeLessThanOrEqual(accept.bottom)
    await expect.soft(page.getByRole('region', { name: QUESTION }), 'the box is named by its line').toHaveCount(1)
  })

  test('at 390x844 the line is one row in English with the buttons under it or beside it, in a box no taller than 120px', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'a phone')
    await firstVisit(page)
    const question = await drawn(page)
    expectOneLineAndTwoButtons(question, '390x844')
    expect.soft(question.height, 'how tall the box is').toBeLessThanOrEqual(ON_A_PHONE)
    const [line, accept] = question.words
    expect.soft(line.text, 'the line').toBe(QUESTION)
    expect.soft(line.rows, 'the rows of the line').toBe(1)
    const under = accept.top >= line.bottom - 0.5
    const beside = accept.left >= line.right - 0.5 && line.top >= accept.top && line.bottom <= accept.bottom
    expect.soft(under || beside, 'the buttons stand under the line or beside it').toBe(true)
    await expect.soft(page.getByRole('region', { name: QUESTION }), 'the box is named by its line').toHaveCount(1)
  })

  test.describe('at 320x568', () => {
    test.use({ viewport: { width: 320, height: 568 } })

    test('nothing of the box is cut off and nothing reaches out of the window', async ({ page, isMobile }) => {
      test.skip(!isMobile, 'a phone')
      await firstVisit(page)
      const question = await drawn(page)
      expectOneLineAndTwoButtons(question, '320x568')
      expect.soft(question.height, 'how tall the box is').toBeLessThanOrEqual(IN_ANY_LANGUAGE)
      expect.soft(question.words[0].text, 'the line').toBe(QUESTION)
    })
  })
})

/** A text of the interface as the build says it in a language: the language's words, or the English ones where it has none. */
function saidIn(code: string): (text: string) => string {
  const rows = code === 'en' ? {} : JSON.parse(readFileSync(join(SITE, 'assets/data/i18n', `${code}.json`), 'utf8')).other
  return text => rows[text]?.Translated || text
}

// In a wide window the line and both buttons are one row in every language: the box is as wide as
// the longest of them takes. The Japanese line is the longest, and while the box could be 560px
// wide at the most its buttons stood under it at 1280x800.
// In a narrower one the box stands beside the row that says how a search was read and is no wider
// than half the window and 10px, and a line that has no room beside its buttons there has them
// under it. Which languages that is follows the letters of the device, so the test names none: on
// the machine these were written on it was the Japanese question at 1100px and the German, the
// Japanese, the Polish and the Ukrainian one at 1000px, and the test's report says which it is.
test.describe('the question in every language of the site, at 1280x800 and in a window 1100 and 1000px wide', () => {
  test.skip(({ isMobile }) => isMobile, 'a wide window, in the desktop project')

  for (const { code, english } of LANGUAGES) {
    test(`${english}: one row in a box no taller than 72px at 1280x800, and one row or the buttons under the line in the narrower windows`, async ({ page }) => {
      const said = saidIn(code)
      await firstVisit(page, code)
      const question = await drawn(page)
      expectOneLineAndTwoButtons(question, english)
      expect.soft(question.height, `${english}: how tall the box is`).toBeLessThanOrEqual(ONE_ROW)
      const [line, accept] = question.words
      expect.soft(line.text, `${english}: the line`).toBe(said(QUESTION))
      expect.soft(line.rows, `${english}: the rows of the line`).toBe(1)
      expect.soft(line.right, `${english}: the line ends before the first button begins`).toBeLessThanOrEqual(accept.left)

      const under: string[] = []
      for (const width of [1100, 1000]) {
        await page.setViewportSize({ width, height: 800 })
        const where = `${english} at ${width}x800`
        const narrower = await drawn(page)
        expectOneLineAndTwoButtons(narrower, where)
        expect.soft(narrower.width, `${where}: the box is no wider than half the window and 10px`).toBeLessThanOrEqual(width / 2 + 10.5)
        const [words, first] = narrower.words
        expect.soft(words.rows, `${where}: the rows of the line`).toBe(1)
        const beside = first.left >= words.right - 0.5 && words.top >= first.top && words.bottom <= first.bottom
        if (beside) {
          expect.soft(narrower.height, `${where}: how tall the box is with the buttons beside the line`).toBeLessThanOrEqual(ONE_ROW)
        } else {
          under.push(`${width}px`)
          expect.soft(first.top, `${where}: the buttons stand under the line`).toBeGreaterThanOrEqual(words.bottom - 0.5)
          expect.soft(narrower.height, `${where}: how tall the box is with the buttons under the line`).toBeLessThanOrEqual(ON_A_PHONE)
        }
      }
      test.info().annotations.push({ type: 'the buttons under the line', description: under.join(', ') || 'in neither window' })
    })
  }
})

// The line can take two rows on a phone in another language. The box is held to the same in each:
// one line, two buttons of one size, nothing cut off, and no taller than 150px. A language that
// has no words for the line shows the English one and says so.
test.describe('the question in every language of the site, on a phone 390 and 320px wide', () => {
  test.skip(({ isMobile }) => !isMobile, 'a phone')

  for (const { code, english } of LANGUAGES) {
    test(`${english}: one line and two buttons, nothing cut off, no taller than 150px`, async ({ page }) => {
      const said = saidIn(code)

      await firstVisit(page, code)
      for (const [width, height] of [[390, 844], [320, 568]]) {
        await page.setViewportSize({ width, height })
        const where = `${english} at ${width}x${height}`
        const question = await drawn(page)
        expectOneLineAndTwoButtons(question, where)
        expect.soft(question.height, `${where}: how tall the box is`).toBeLessThanOrEqual(IN_ANY_LANGUAGE)
        const [line, accept, decline] = question.words
        expect.soft(line.text, `${where}: the line`).toBe(said(QUESTION))
        expect.soft(line.rows, `${where}: the rows of the line`).toBeLessThanOrEqual(2)
        expect.soft(line.lang, `${where}: the line says that it is English exactly where the language has no words for it`)
          .toBe(code !== 'en' && said(QUESTION) === QUESTION ? 'en' : null)
        expect.soft([accept?.text, decline?.text], `${where}: the two choices`).toEqual([said('Accept'), said('Decline')])
      }

      // The footer's line in the same language, where anything is counted.
      const footer = page.locator('footer .counted')
      if (COUNTS.visits) await expect.soft(footer, `${english}: the footer's line and its link`).toHaveText(`${said(FOOTER)} ${said(WHAT)}`)
      else await expect.soft(footer).toHaveCount(0)
    })
  }
})

test.describe('the footer', () => {
  test('has one short line about the count without cookies and after it a link to what is counted, above "Cookie settings"', async ({ page }) => {
    await firstVisit(page)
    const footer = page.locator('footer')
    const line = footer.locator('.counted')
    if (!COUNTS.visits) {
      // A build that counts nothing says nothing of a count.
      await expect(line).toHaveCount(0)
      await expect(footer).not.toContainText('GoatCounter')
      return
    }
    await expect.soft(line).toHaveText(SAYS.line)
    await expect.soft(line.locator('> span')).toHaveText(FOOTER)
    // The sentences the footer had until the question became one line are said by the README alone.
    await expect.soft(footer).not.toContainText('the site you came from')
    await expect.soft(footer).not.toContainText('are counted too')

    // The link is looked at and never followed: it leads to another site.
    const link = line.locator('a')
    await expect.soft(link).toHaveCount(1)
    if (await link.count() === 1) {
      await expect.soft(link).toHaveText(WHAT)
      expect.soft(await link.evaluate((a: HTMLAnchorElement) => [a.getAttribute('href'), a.target, a.rel]), 'where the link leads and how it opens')
        .toEqual([WHAT_ADDRESS, '_blank', 'noopener noreferrer'])
      // It tells Analytics nothing: what it leads to is no part of what is counted.
      expect.soft(await link.evaluate(a => a.hasAttribute('appanalyticsevent')), 'the link sends an event').toBe(false)
    }

    // The line, then the button that asks the question again.
    const order = await footer.evaluate(foot => {
      const line = foot.querySelector('.counted')
      const settings = foot.querySelector('.cookie-settings')
      return !!line && !!settings && !!(line.compareDocumentPosition(settings) & Node.DOCUMENT_POSITION_FOLLOWING)
        && line.getBoundingClientRect().bottom <= settings.getBoundingClientRect().top + 0.5
    })
    expect.soft(order, 'the line stands above "Cookie settings"').toBe(true)
  })

  // A link that is added is tried with the question still unanswered: for one release a row under
  // the search panel lay under the question and gave it its presses.
  for (const [width, height] of [[1280, 800], [1000, 800], [390, 844]]) {
    test.describe(`at ${width}x${height}, with the question unanswered`, () => {
      test.use({ viewport: { width, height } })

      test('the link, "Cookie settings" and the question\'s two buttons each take a press at their middle', async ({ page, isMobile }) => {
        test.skip(isMobile !== (width < 600), width < 600 ? 'a phone' : 'a wide window, in the desktop project')
        test.skip(!COUNTS.visits, 'this build counts nothing, and its footer has no such line')
        await firstVisit(page)
        // One card, so that the page ends on the first screens and the list takes no more cards
        // when the footer comes into view.
        await searchBox(page).fill('osprey')
        await expect(tiles(page)).toHaveCount(1)

        const missed = await page.evaluate(() => {
          const name = (el: Element) => el.textContent.trim().replace(/\s+/g, ' ')
          const controls = [...Array.from(document.querySelectorAll('app-search app-consent button')),
            ...Array.from(document.querySelectorAll('footer .counted a, footer .cookie-settings'))]
          const found: string[] = []
          for (const control of controls) {
            control.scrollIntoView({ block: 'center', behavior: 'instant' })
            // A link that takes two rows is pressed at the middle of each row.
            const range = document.createRange()
            range.selectNodeContents(control)
            const rows = control.tagName === 'A' ? Array.from(range.getClientRects()).filter(row => row.width) : [control.getBoundingClientRect()]
            for (const row of rows) {
              const [x, y] = [row.left + row.width / 2, row.top + row.height / 2]
              const hit = document.elementFromPoint(x, y)
              if (!hit || !control.contains(hit))
                found.push(`"${name(control)}" at ${Math.round(x)}, ${Math.round(y)} would hit ${hit ? `<${hit.tagName.toLowerCase()} class="${hit.className}">` : 'nothing'}`)
            }
          }
          return { tried: controls.map(name), found }
        })
        expect(missed.tried, 'the controls that were pressed').toEqual(['Accept', 'Decline', WHAT, 'Cookie settings'])
        expect(missed.found, 'presses that would land on something else').toEqual([])

        // Nothing was answered by it, and nothing kept.
        await expect(box(page)).toHaveCount(1)
        expect(await page.evaluate(() => document.cookie), 'cookies').toBe('')
      })
    })
  }
})
