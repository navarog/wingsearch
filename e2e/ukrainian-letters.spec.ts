import { Page } from '@playwright/test'
import { test, expect, tiles, searchBox, openFilters } from './fixtures'

// Jost, the face of the site's running text, has the Russian alphabet but not the letters
// Ukrainian adds to it that the site's text uses: Є І Ї є і ї. A browser took those six from a
// font of the visitor's system, so Ukrainian words had letters of another shape and weight in
// the middle of them (in the test browser: Liberation Sans at its regular weight, inside Jost
// Light). The site now serves the six itself: two small files made from Jost's own glyphs,
// declared as faces of Jost for those six code points only (src/_fonts.scss; how they are made
// is in src/assets/fonts/README.md).
//
// These tests ask the browser what it painted (its own account, the one DevTools shows as
// "Rendered Fonts"). In Ukrainian no text set in Jost is left to a system font, every letter
// of it comes from a file the site served, and a page in another language never asks for the
// two files.

const UKRAINIAN_FILE = /\/media\/jost-ukrainian-wght-(normal|italic)\.woff2$/
// The site's languages other than Ukrainian; '' is English, which has no cookie.
const OTHER_LANGUAGES = ['', 'de', 'dk', 'es', 'fr', 'jp', 'lt', 'nl', 'pl', 'pt', 'tr']

interface Use { char: string, weight: string, style: string }

/** Waits until nothing is still arriving: the fonts the text on the page needs, then the network. */
async function settled(page: Page) {
  await page.evaluate(() => document.fonts.ready)
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => document.fonts.ready)
}

async function inUkrainian(page: Page, baseURL: string, path: string) {
  // The site reads the language cookie only once the banner has been answered, so this visitor
  // has declined: nothing may leave the site for them at all.
  await page.context().addCookies([{ name: 'consent', value: 'denied', url: baseURL }, { name: 'language', value: 'uk', url: baseURL }])
  const translation = page.waitForResponse(response => response.url().endsWith('assets/data/i18n/uk.json'))
  await page.goto(path)
  await translation
}

/**
 * Marks every element on the page whose own text is set in Jost, and lists the letters that
 * text holds, each with the weight and style it is set in. The footer is left unmarked: its
 * first line has a heart in it, which no text font has. Its letters are listed all the same.
 */
const jostText = (page: Page) => page.evaluate(() => {
  const uses = new Map<string, { char: string, weight: string, style: string }>()
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement
    if (!node.textContent.trim() || !el.getClientRects().length) continue
    const style = getComputedStyle(el)
    if (style.fontFamily.split(',')[0].trim().replace(/^["']|["']$/g, '') !== 'Jost') continue
    if (!el.closest('footer')) el.setAttribute('data-jost-text', '')
    // What is painted, not what is written: a label in capitals is drawn with capital letters.
    const text = style.textTransform === 'uppercase' ? node.textContent.toUpperCase() : node.textContent
    for (const char of text.match(/\p{L}/gu) || []) {
      uses.set(`${char} ${style.fontWeight} ${style.fontStyle}`, { char, weight: style.fontWeight, style: style.fontStyle })
    }
  }
  return [...uses.values()]
})

/**
 * What the browser drew the marked text with, and what it draws each listed letter with when
 * the letter stands alone in the same family, weight and style. The first is the page as it
 * is; the second names the letter when something is wrong, and holds every letter to it, not
 * only the ones a system font happens to lack.
 */
async function drawn(page: Page, uses: Use[]) {
  await page.evaluate(letters => {
    const box = document.createElement('div')
    box.id = 'letter-probe'
    box.style.cssText = 'position: absolute; left: 0; top: 0; font-family: Jost, sans-serif; font-size: 18px; white-space: nowrap'
    for (const { char, weight, style } of letters) {
      const span = document.createElement('span')
      span.style.fontWeight = weight
      span.style.fontStyle = style
      span.textContent = char
      box.append(span)
    }
    document.body.append(box)
  }, uses)
  await settled(page)

  const cdp = await page.context().newCDPSession(page)
  await cdp.send('DOM.enable')
  await cdp.send('CSS.enable')
  const { root } = await cdp.send('DOM.getDocument', { depth: 0 })
  const fontsOf = async (selector: string) => {
    const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector })
    return Promise.all(nodeIds.map(async nodeId => (await cdp.send('CSS.getPlatformFontsForNode', { nodeId })).fonts))
  }
  const text = (await fontsOf('[data-jost-text]')).flat()
  const letters = await fontsOf('#letter-probe > span')
  await cdp.detach()
  await page.evaluate(() => document.getElementById('letter-probe').remove())

  expect(letters.length).toBe(uses.length)
  const fromSystem = uses.flatMap((use, i) => letters[i].filter(font => !font.isCustomFont)
    .map(font => `${use.char} (U+${use.char.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}) at ${use.weight} ${use.style}: ${font.familyName}`))
  return {
    /** Glyphs of the page's Jost text by where they came from. */
    web: text.filter(font => font.isCustomFont).reduce((n, font) => n + font.glyphCount, 0),
    system: text.filter(font => !font.isCustomFont).map(font => `${font.glyphCount} in ${font.familyName}`),
    /** Letters that a system font draws, each with the font. */
    fromSystem,
  }
}

// Three places that between them set all six letters in Jost, upright and italic.
const PLACES = [
  {
    name: 'a bonus card and its note',
    letters: 'Єєії',
    open: async (page: Page, baseURL: string) => {
      // Anatomist over the grid: its condition is upright, its note italic, with «Птахи Європи».
      await inUkrainian(page, baseURL, 'card/1000')
      await expect(page.locator('.card-detail-panel .card-content > app-bonus-card')).toBeVisible()
      await expect(page.locator('.card-detail-panel .note')).toContainText('Європи')
      await expect(tiles(page)).toHaveCount(18)
    },
  },
  {
    name: 'a bird\'s note',
    letters: 'Їі',
    open: async (page: Page, baseURL: string) => {
      // Great Crested Grebe: the note has a sentence that begins with «Їх».
      await inUkrainian(page, baseURL, 'card/134')
      await expect(page.locator('.card-detail-panel .note')).toContainText('Їх')
    },
  },
  {
    name: 'the rulings with the birds they apply to',
    letters: 'Іі',
    open: async (page: Page, baseURL: string) => {
      // The rulings list the birds they apply to by name, in Jost. Australian Ibis is «Ібіс
      // молуцький», and general rulings apply to it.
      await inUkrainian(page, baseURL, './')
      await expect(tiles(page)).toHaveCount(18)
      await openFilters(page)
      await page.locator('.rulings-toggle').click()
      await searchBox(page).fill('ібіс')
      await expect(page.locator('app-ruling-card').first()).toBeVisible()
      // A ruling names eight birds and keeps the rest behind a "+N" button.
      const more = page.locator('app-ruling-card .more')
      for (let i = await more.count(); i > 0; i--) await more.nth(i - 1).click()
      await expect(page.locator('app-ruling-card .card-link', { hasText: 'Ібіс молуцький' }).first()).toBeVisible()
    },
  },
]

for (const place of PLACES) {
  test(`Ukrainian text in Jost is drawn from the site's own files: ${place.name}`, async ({ page, guard, baseURL }) => {
    const answered = new Map<string, number>()
    page.on('response', response => answered.set(response.url(), response.status()))
    await place.open(page, baseURL)
    await settled(page)

    const uses = await jostText(page)
    // The place really sets these letters in Jost, or the checks below would prove nothing.
    const set = new Set(uses.map(use => use.char))
    expect([...place.letters].filter(char => !set.has(char)), 'letters this place no longer sets in Jost').toEqual([])
    expect(uses.length, 'letters set in Jost, with their weights and styles').toBeGreaterThan(40)

    const { web, system, fromSystem } = await drawn(page, uses)
    expect(web, 'glyphs of Jost text drawn from a web font').toBeGreaterThan(100)
    // The letters first: this failure names them, the next one only counts glyphs.
    expect(fromSystem, 'letters of Jost text that a system font draws').toEqual([])
    expect(system, 'Jost text drawn in a system font').toEqual([])

    // The six letters came from the site: the two files were asked for there, and answered.
    const files = guard.requests.filter(url => UKRAINIAN_FILE.test(url))
    expect(files, 'the files with the six Ukrainian letters').not.toEqual([])
    for (const url of files) {
      expect(url.startsWith(baseURL), url).toBe(true)
      expect(answered.get(url), url).toBe(200)
    }
  })
}

// The two files are for Ukrainian only. Their unicode-range is the six code points, so a page
// that sets none of them must not download them: the fix costs the other languages nothing.
for (const language of OTHER_LANGUAGES) {
  test(`a page in ${language || 'en'} does not ask for the Ukrainian letters`, async ({ page, context, guard, baseURL }) => {
    await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
    const translation = language && page.waitForResponse(response => response.url().endsWith(`assets/data/i18n/${language}.json`))
    if (language) await context.addCookies([{ name: 'language', value: language, url: baseURL }])
    // A bonus card over the grid, the footer under it: every kind of text the site sets in Jost
    // except a bird's note.
    await page.goto('card/1000')
    await translation
    await expect(page.locator('.card-detail-panel .card-content > app-bonus-card')).toBeVisible()
    await expect(tiles(page)).toHaveCount(18)
    await settled(page)

    // It did load Jost, so the text was there to ask for them.
    expect(guard.requests.filter(url => /\/media\/jost-latin-wght-/.test(url))).not.toEqual([])
    expect(guard.requests.filter(url => UKRAINIAN_FILE.test(url))).toEqual([])
  })
}
