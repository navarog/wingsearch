import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Page } from '@playwright/test'
import { test, expect, firstPage, tiles } from './fixtures'

// Greek letters. None of Jost, Pangolin and Cardenio Modern has one, so a Greek text set in one of
// them was drawn by whatever font the visitor's device has: other letters on every device, in
// another shape and weight than the digits and the Latin words beside them. Open Sans has every
// Greek letter the site's texts use, and the site serves its Greek files. Each of the three
// families has a face more for the Greek letters alone, which is Open Sans' Greek file
// (src/_fonts.scss says how it is declared, and why with the family's own weight and style).
//
// These tests ask the browser what it painted (its own account, the one DevTools shows as
// "Rendered Fonts"), as ukrainian-letters.spec.ts does. On the Greek site every Greek letter of a
// card's texts comes from a file the site served, in each family a card's page and a bonus card set
// their texts in; the file is Open Sans' Greek file and no other new file; and a page in English
// asks for no Greek file.

const SITE = process.env.E2E_SITE || 'dist/wingsearch'
const GREEK_FILE = /\/media\/open-sans-greek-wdth75-400-(normal|italic)\.woff2$/
const FONT_FILE = /\.(woff2?|otf|ttf)(\?|$)/
/** The families the site sets a text of a card in, each with the weights and styles it asks for. */
const FAMILIES: { family: string, uses: [weight: string, style: string][] }[] = [
  { family: 'Jost', uses: [['300', 'normal'], ['400', 'normal'], ['400', 'italic'], ['500', 'normal'], ['600', 'normal'], ['700', 'normal']] },
  { family: 'Open Sans', uses: [['400', 'normal'], ['400', 'italic']] },
  { family: 'Pangolin', uses: [['400', 'normal']] },
  { family: 'CardenioModernBold', uses: [['400', 'normal']] },
]

/** Every Greek letter of the Greek language file, as the build has it. */
const LETTERS = (() => {
  const file = readFileSync(join(SITE, 'assets', 'data', 'i18n', 'el.json'), 'utf8')
  return [...new Set(JSON.stringify(JSON.parse(file)).match(/\p{Script=Greek}/gu) || [])].sort()
})()

/** Waits until nothing is still arriving: the fonts the text on the page needs, then the network. */
async function settled(page: Page) {
  await page.evaluate(() => document.fonts.ready)
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => document.fonts.ready)
}

async function inGreek(page: Page, baseURL: string, path: string) {
  await page.context().addCookies([{ name: 'consent', value: 'denied', url: baseURL }, { name: 'language', value: 'el', url: baseURL }])
  const translation = page.waitForResponse(response => response.url().endsWith('assets/data/i18n/el.json'))
  await page.goto(path)
  await translation
  await expect(page.locator('html')).toHaveAttribute('lang', 'el')
}

interface Font { familyName: string, isCustomFont: boolean, glyphCount: number }

/** What the browser drew each element under `selector` with. */
async function fontsOf(page: Page, selector: string): Promise<Font[][]> {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('DOM.enable')
  await cdp.send('CSS.enable')
  const { root } = await cdp.send('DOM.getDocument', { depth: 0 })
  const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector })
  const fonts = await Promise.all(nodeIds.map(async nodeId => (await cdp.send('CSS.getPlatformFontsForNode', { nodeId })).fonts))
  await cdp.detach()
  return fonts
}

test('the Greek file has Greek letters, and this test reads them', () => {
  expect(LETTERS.length).toBeGreaterThan(40)
})

test('every Greek letter of the site\'s texts is drawn from a file the site served, in each family a card sets its texts in', async ({ page, baseURL }) => {
  await inGreek(page, baseURL, './')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  const probes = FAMILIES.flatMap(({ family, uses }) => uses.flatMap(([weight, style]) => LETTERS.map(letter => ({ family, weight, style, letter }))))
  await page.evaluate(probes => {
    const box = document.createElement('div')
    box.id = 'letter-probe'
    box.style.cssText = 'position: absolute; left: 0; top: 0; font-size: 18px; width: 900px'
    for (const { family, weight, style, letter } of probes) {
      const span = document.createElement('span')
      span.style.fontFamily = `"${family}", sans-serif`
      span.style.fontWeight = weight
      span.style.fontStyle = style
      span.textContent = letter
      box.append(span)
    }
    document.body.append(box)
  }, probes)
  await settled(page)
  const drawn = await fontsOf(page, '#letter-probe > span')
  expect(drawn.length).toBe(probes.length)
  const codePoint = (char: string) => `U+${char.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`
  const fromDevice = probes.flatMap((probe, i) => drawn[i].filter(font => !font.isCustomFont)
    .map(font => `${probe.letter} (${codePoint(probe.letter)}) in ${probe.family} ${probe.weight} ${probe.style}: ${font.familyName}`))
  expect(fromDevice, 'Greek letters that a font of the device draws').toEqual([])
  // Every letter was drawn, and by nothing but the site's files. (How many glyphs a letter takes is
  // not asked here: Open Sans draws ϊ and ϋ as the letter and its two dots, which its files place,
  // and marks-over-letters.spec.ts measures where a mark stands.)
  expect(drawn.filter(fonts => !fonts.length).length, 'letters that no font drew').toBe(0)
})

// A bird's page and a bonus card's dialog, in Greek: the name on the card (Cardenio Modern), its
// power and its flavour text, the page's heading and the appendix entry, and a bonus card's
// condition (Pangolin) and its appendix entry. The two cards are the first of the Greek file that
// have each of those texts in Greek.
const FILE = JSON.parse(readFileSync(join(SITE, 'assets', 'data', 'i18n', 'el.json'), 'utf8'))
const greek = (text: unknown) => typeof text === 'string' && /\p{Script=Greek}/u.test(text)
const firstWith = (cards: Record<string, Record<string, unknown>>, ...fields: string[]) =>
  Object.keys(cards).find(id => fields.every(field => greek(cards[id][field])))
const BIRD = firstWith(FILE.birds, 'Common name', 'Power text', 'Flavor text', 'Note')
const BONUS = firstWith(FILE.bonuses, 'Condition', 'Note')
const PLACES: { name: string, path: string, texts: string[] }[] = [
  {
    name: 'a bird\'s page', path: `card/${BIRD}`,
    texts: [
      '.card-page .sheet .card-content .title-border .title', '.card-page .sheet .card-content .power-row .power .text',
      '.card-page .sheet .card-content .footer-flavor .text', '#bird-dialog-title', '.card-page .how .note > div',
    ],
  },
  {
    name: 'a bonus card\'s dialog', path: `card/${BONUS}`,
    texts: ['.card-detail-panel .card-content > app-bonus-card .description', '.card-detail-panel .note'],
  },
]
test('the Greek file has a bird and a bonus card with their texts in Greek', () => {
  expect(BIRD, 'a bird with its name, power, flavour text and appendix entry in Greek').toBeTruthy()
  expect(BONUS, 'a bonus card with its condition and its appendix entry in Greek').toBeTruthy()
})
for (const place of PLACES) {
  test(`in Greek ${place.name} is drawn from the site's own files: no Greek letter by a font of the device`, async ({ page, baseURL, guard }) => {
    await inGreek(page, baseURL, place.path)
    for (const selector of place.texts) await expect(page.locator(selector).first(), selector).toBeVisible()
    await settled(page)
    const found: string[] = []
    for (const selector of place.texts) {
      const text = await page.locator(selector).first().evaluate(el => el.textContent)
      expect(text, `${selector} holds a Greek letter`).toMatch(/\p{Script=Greek}/u)
      // The element and everything in it that holds a text of its own.
      const marked = await page.locator(selector).first().evaluate((el, mark) => {
        const own = [el, ...el.querySelectorAll('*')].filter(node => [...node.childNodes].some(child => child.nodeType === 3 && child.textContent.trim()))
        own.forEach(node => node.setAttribute(mark, ''))
        return own.length
      }, 'data-greek-text')
      expect(marked, selector).toBeGreaterThan(0)
      const fonts = (await fontsOf(page, '[data-greek-text]')).flat()
      await page.evaluate(() => document.querySelectorAll('[data-greek-text]').forEach(node => node.removeAttribute('data-greek-text')))
      expect(fonts.filter(font => font.isCustomFont).reduce((n, font) => n + font.glyphCount, 0), `${selector}: glyphs from the site's files`).toBeGreaterThan(0)
      found.push(...fonts.filter(font => !font.isCustomFont).map(font => `${selector}: ${font.glyphCount} glyphs in ${font.familyName} ("${text.trim().slice(0, 40)}")`))
    }
    expect(found, 'text of the card that a font of the device draws').toEqual([])
    // The Greek letters came from Open Sans' Greek files, which the page asked the site for.
    const fonts = guard.requests.filter(url => FONT_FILE.test(url))
    expect(fonts.filter(url => GREEK_FILE.test(url)).length, 'Open Sans\' Greek files among the fonts asked for').toBeGreaterThan(0)
  })
}

test('a page in English asks for no Greek file', async ({ page, guard }) => {
  await page.goto('card/182')
  await expect(page.locator('.card-page .sheet .card-content .title-border .title')).toBeVisible()
  await settled(page)
  expect(guard.requests.filter(url => GREEK_FILE.test(url))).toEqual([])
})
