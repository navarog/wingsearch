import { Page } from '@playwright/test'
import { test, expect, expectPath } from './fixtures'

// The points that two bonus cards print on the built site. test/data-corrections.test.mjs holds the
// card data to the printed cards and says where each number was read; this spec is the same two
// cards as a visitor gets them.
//
// Photographer pays 6 points for 6+ birds. The site said 7 from 2020 to December 2026.
// The German and the Lithuanian card said 4 and 7 points for the English counts of birds until
// then. They say the English card's 3 and 6 now, in their languages' own words for such a line:
// a script wrote the numbers, and no printed German or Lithuanian card was read
// (i18n/aligned-with-english.json is the record of that).
//
// Anatomist has two printings and one row. Its card on the site keeps the 7 points for 4+ birds of
// the base game's card, and the last sentence of the note under the card says what the Asia
// expansion's printing pays. That sentence is the one thing on screen that came with the corrected
// number, so it is tried the way everything added to a page is: on a first visit, with the cookie
// question unanswered, at three sizes of the window, at the middle of each of its lines. The dialog
// is drawn in the browser's top layer, over everything of the page behind it, the question among
// it. What can lie over a line of the note is a part of the dialog itself: the close button, or the
// row of compatible cards, which stands under the card on a phone.

const ASIA_PRINTING = 'The Asia expansion\'s printing of this card gives 6 points for 4+ birds.'

// The card in the dialog, not the other bonus cards in the carousel beside it.
const dialogCard = (page: Page) => page.locator('.card-detail-panel .card-content > app-bonus-card')
const note = (page: Page) => page.locator('.card-detail-panel .note')

/**
 * The scoring lines of the dialog's card as a reader sees them, with a drawn symbol written as
 * `[its name]`: the name of its picture's file, which is the symbol's name in the card data. What a
 * screen reader is told of a symbol is a text of the language: on the English page it is that name,
 * and a symbol that is told as anything else there is written with what it is told as.
 */
const scoringLines = (page: Page) => dialogCard(page).locator('.points .condition').evaluateAll(lines => lines.map(line => {
  const symbol = (picture: HTMLImageElement) => new URL(picture.src).pathname.split('/').pop().replace(/\.webp$/, '')
  const told = (picture: HTMLImageElement) => document.documentElement.lang === 'en' && picture.alt !== symbol(picture) ? ` told as ${picture.alt}` : ''
  const written = (node: Node): string => node instanceof HTMLImageElement ? `[${symbol(node)}${told(node)}]`
    : node.nodeType === Node.TEXT_NODE ? node.textContent : [...node.childNodes].map(written).join('')
  return written(line).replace(/\s+/g, ' ').trim()
}))

interface Line { x: number, y: number, onScreen: boolean, hit: string }

/**
 * The sentence in the note, brought to the middle of whatever scrolls it: for each line it is set in,
 * the line's middle, whether that point is on screen and what a press there would land on ('' for the note).
 */
const linesOf = (page: Page, sentence: string) => note(page).evaluate((el, sentence): Line[] => {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  let text: Node | null = null
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.textContent.includes(sentence)) text = node
  }
  if (!text) return []
  const range = document.createRange()
  const start = text.textContent.indexOf(sentence)
  range.setStart(text, start)
  range.setEnd(text, start + sentence.length)

  for (let box = el.parentElement; box; box = box.parentElement) {
    if (!/auto|scroll/.test(getComputedStyle(box).overflowY) || box.scrollHeight <= box.clientHeight) continue
    const around = range.getBoundingClientRect()
    const frame = box.getBoundingClientRect()
    box.scrollTop += around.top + around.height / 2 - (frame.top + box.clientHeight / 2)
  }

  const describe = (hit: Element | null) => !hit ? 'nothing'
    : `<${hit.tagName.toLowerCase()} class="${hit.getAttribute('class') ?? ''}"> ${hit.textContent.trim().replace(/\s+/g, ' ').slice(0, 40)}`
  return [...range.getClientRects()].filter(rect => rect.width > 0 && rect.height > 0).map(rect => {
    const x = rect.left + rect.width / 2
    const y = rect.top + rect.height / 2
    const hit = document.elementFromPoint(x, y)
    return {
      x: Math.round(x), y: Math.round(y),
      onScreen: rect.left >= 0 && rect.top >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight,
      hit: hit && el.contains(hit) ? '' : describe(hit),
    }
  })
}, sentence)

test('Photographer\'s card pays 3 points for 4 to 5 birds and 6 for 6+ birds', async ({ page }) => {
  await page.goto('card/1023')
  await expectPath(page, 'card/1023')
  await expect(dialogCard(page).locator('.title')).toHaveText('Photographer')
  await expect.poll(() => scoringLines(page)).toEqual(['4 to 5 birds: 3 [point]', '6+ birds: 6 [point]'])
})

// The card as a visitor who reads the site in German or Lithuanian gets it, at the card's own
// address: the dialog is drawn with the English card first and gets the translated one when the
// language file arrives. The name is the language file's own, so that a translator who corrects a
// name changes nothing here.
const TRANSLATED: Record<string, string[]> = {
  de: ['4 - 5 Vögel: 3 [point]', '6+ Vögel: 6 [point]'],
  lt: ['4–5 paukščiai: 3 [point]', '6+ paukščiai: 6 [point]'],
}

for (const [language, lines] of Object.entries(TRANSLATED)) {
  test(`Photographer's card pays 3 and 6 points in the site's language ${language} too`, async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }, { name: 'language', value: language, url: baseURL }])
    await page.goto('card/1023')
    await expectPath(page, 'card/1023')
    const name = await page.evaluate(async language => {
      const file = await (await fetch(`assets/data/i18n/${language}.json`)).json()
      return file.bonuses[1023].Name.trim() as string
    }, language)
    expect(name, 'the language has a name of its own for the card').not.toBe('Photographer')
    await expect(dialogCard(page).locator('.title')).toHaveText(name)
    await expect.poll(() => scoringLines(page)).toEqual(lines)
  })
}

// 1280x800 and 390x844 are the two projects' own windows; the size between them is tried in the
// desktop browser, where the phone's would say nothing new.
const WINDOWS: Record<string, { width: number, height: number }[]> = {
  desktop: [{ width: 1280, height: 800 }, { width: 1000, height: 800 }],
  phone: [{ width: 390, height: 844 }],
}

test('Anatomist\'s card keeps its 7 points, and its note says what the Asia printing pays', async ({ page, context }, testInfo) => {
  for (const size of WINDOWS[testInfo.project.name]) {
    await test.step(`${size.width}x${size.height}`, async () => {
      await page.setViewportSize(size)
      await page.goto('card/1000')
      await expectPath(page, 'card/1000')
      await expect(dialogCard(page).locator('.title')).toHaveText('Anatomist')
      await expect.poll(() => scoringLines(page)).toEqual(['2 to 3 birds: 3 [point]', '4+ birds: 7 [point]'])

      // A first visit: the question is behind the open card, and nobody has answered it.
      await expect(page.locator('app-consent button')).toHaveCount(2)

      await expect(note(page)).toHaveCount(1)
      const said = (await note(page).innerText()).replace(/\s+/g, ' ')
      expect(said.split(ASIA_PRINTING).length - 1, 'the sentence stands in the note once').toBe(1)
      expect(said.endsWith(ASIA_PRINTING), 'the sentence is the last of the note').toBe(true)

      // The dialog comes in with a movement, and a point of a line is where it is only after that.
      await expect.poll(() => page.locator('.cdk-overlay-container')
        .evaluate(layer => layer.getAnimations({ subtree: true }).length)).toBe(0)
      const lines = await linesOf(page, ASIA_PRINTING)
      expect(lines.length, 'the sentence is set in at least one line').toBeGreaterThan(0)
      expect(lines.filter(line => !line.onScreen), 'every line of the sentence is on screen').toEqual([])
      expect(lines.filter(line => line.hit), 'a press at the middle of each line lands on the note').toEqual([])

      await expect(page.locator('app-consent button')).toHaveCount(2)
      expect((await context.cookies()).map(cookie => cookie.name)).toEqual([])
    })
  }
})
