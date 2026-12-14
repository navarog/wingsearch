import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Page } from '@playwright/test'
import { RULES_PAGE } from '../src/app/store/rules-page'
import { test, expect, tiles, openFilters, languageButton, languageName, languagePanel, SiteGuard, firstPage } from './fixtures'
import { FILTERS_BESIDE } from '../src/app/search/filters-beside'
import { manyLanguages, withLanguages } from './made-up-languages'
import { fromOwnServer } from './own-server'

// The fonts of other scripts (src/_fonts.scss, the second part). Jost, Open Sans and Pangolin hold
// Latin, Cyrillic and Greek letters; a language in another script has a family of its own, which
// scripts/fonts/script-faces.json names, and a page asks for that family's file only when the page
// is in the language. Japanese is the first: Noto Sans JP, cut to the characters of the site's
// Japanese texts.
//
// LOADING. An English visit asks for the font files it asked for before there was such a font. The
// open picker, which shows every language's own name, adds one small file, the font of those
// names, and no script's font; so does a line that offers a language in the language's words. A
// page in Japanese asks for its script's file, once, and a visitor who has read the site in
// Japanese has that file when they come back without a connection.
//
// DRAWING. On a page in Japanese no Japanese character is left to a font of the device, a name in a
// title face is drawn at weight 700 and a text in italics upright, and no text reaches sideways out
// of its box. A word that a visitor types in kana is drawn by the family alone, whether a text of
// the site has its letters or not.
//
// No test rests on the fonts of the machine it runs on. A device that has the family itself draws
// with its own copy and asks for no file (`local()` stands first in the rule), and each test asks
// the browser whether this one does. Which font drew a text is the browser's own account of what it
// painted (DevTools' "Rendered Fonts").

const RECORD = JSON.parse(readFileSync(join('scripts', 'fonts', 'script-faces.json'), 'utf8')) as {
  faces: { family: string, languages: string[], file: string, range: string, typed?: string }[]
  names: { family: string, file: string }
}
const JAPANESE = RECORD.faces.find(face => face.languages.includes('ja'))
const SCRIPT_FILES = RECORD.faces.map(face => face.file)
const NAMES = RECORD.names
// The files of the faces that src/_fonts.scss declares for the family Jost, which the rows of the
// picker are set in. A file of Jost's need not be named after Jost: the family has no Greek letter,
// and where the site has a language in Greek letters, Jost's face for them is Open Sans' Greek file.
const familyOf = (rule: string) => rule.split(/[;{]/).map(part => part.split(':'))
  .find(([name]) => /^\s*font-family\s*$/.test(name))?.[1]?.trim().replace(/^['"]|['"]$/g, '')
const JOST_FILES = [...readFileSync(join('src', '_fonts.scss'), 'utf8').matchAll(/@font-face\s*\{[^}]*\}/g)]
  .filter(([rule]) => familyOf(rule) === 'Jost')
  .flatMap(([rule]) => [...rule.matchAll(/url\(['"]?[^'")]*?([^/'")]+\.woff2)['"]?\)/g)].map(found => found[1]))
const RANGE = JAPANESE.range.split(',').map(range => range.trim().replace(/^U\+/i, '').split('-').map(end => parseInt(end, 16)))
const inScript = (character: string) => RANGE.some(([low, high = low]) => character.codePointAt(0) >= low && character.codePointAt(0) <= high)
// The letters a visitor types Japanese in, which the family's file holds whole (the record's
// "typed"), and those of them that no Japanese text of the site has: the texts of the language's
// file and of its species links, as the source has them.
const TYPED = JAPANESE.typed.split(',').map(range => range.trim().replace(/^U\+/i, '').split('-').map(end => parseInt(end, 16)))
  .flatMap(([low, high = low]) => Array.from({ length: high - low + 1 }, (_, at) => String.fromCodePoint(low + at)))
const IN_TEXTS = new Set(['i18n', 'species'].flatMap(folder =>
  [...JSON.stringify(JSON.parse(readFileSync(join('src', 'assets', 'data', folder, 'ja.json'), 'utf8')))]))
const IN_NO_TEXT = TYPED.filter(letter => !IN_TEXTS.has(letter))

// What an English visit asked for before the site had a font of another script, at both sizes:
// measured on the build before it. The first is the list with its filters, the second what a card's page adds.
// The filters are set in the faces of the list's page, so they add no file. The face their counts
// and labels had, Pangolin, is the face of a bonus card's name: the list as it opens holds no bonus
// card, and a bird's page names the bonus cards the bird fits in it.
const ENGLISH_LIST = [
  'CardenioModern-Bold.otf', 'Yellowtail-Regular.woff2', 'jost-latin-wght-normal.woff2', 'material-icons.woff2',
  'open-sans-latin-wdth75-400-italic.woff2', 'open-sans-latin-wdth75-400-normal.woff2',
]
const ENGLISH_CARD = ['jost-latin-wght-italic.woff2', 'pangolin-latin-400-normal.woff2']
// A bird of the Asia expansion, whose card has a Japanese name, power text and a plate with a credit.
const CARD = 358
const NAME = 'キンバト'
// A bonus card, and its Japanese name, as the Japanese file of the source has it.
const BONUS = 1000
const BONUS_NAME: string = JSON.parse(readFileSync(join('src', 'assets', 'data', 'i18n', 'ja.json'), 'utf8')).bonuses[BONUS]['Name']

const FONT = /\/media\/([^/?]+\.(?:woff2?|otf|ttf))(?:\?.*)?$/
/** The different font files the page has asked for, by name. */
const fontFiles = (guard: SiteGuard) => [...new Set(guard.requests.map(url => FONT.exec(url)?.[1]).filter(Boolean))].sort()
/** How often the page has asked for one of them. */
const timesAsked = (guard: SiteGuard, file: string) => guard.requests.filter(url => FONT.exec(url)?.[1] === file).length

/** Waits until nothing is still arriving: the fonts the text on the page needs, then the network. */
async function settled(page: Page) {
  await page.evaluate(() => document.fonts.ready)
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => document.fonts.ready)
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
}

/** Whether the device has a font that a rule's `local()` finds under this name. */
const deviceHas = (page: Page, name: string) => page.evaluate(async name => {
  try {
    await new FontFace('script-fonts-probe', `local('${name}')`).load()
    return true
  } catch {
    return false
  }
}, name)

/**
 * Which of the family's two names the device has a font of its own for: the family, which the
 * texts are set in, and its bold face, which the names are set in. Where it has both, a page asks
 * for no file; where it has one, the other is drawn from the site's file.
 */
const theDevice = async (page: Page) => ({
  texts: await deviceHas(page, JAPANESE.family),
  names: await deviceHas(page, `${JAPANESE.family} Bold`),
})

interface Piece {
  /** The element, as a reader of a failure finds it. */
  what: string
  /** The text that stands in the element itself. */
  text: string
  /** The first family of the element's list of families. */
  first: string
  weight: string
  style: string
  /** The fonts the browser drew that text with: a file of the site (`own`) or a font of the device. */
  fonts: { family: string, own: boolean, glyphs: number }[]
}

/** Every element under `scope` that holds drawn text of its own, with the fonts the browser says drew it. */
async function drawn(page: Page, scope: string): Promise<Piece[]> {
  const pieces = await page.evaluate(scope => {
    const describe = (el: Element) => `${el.tagName.toLowerCase()}${typeof el.className === 'string' && el.className.trim()
      ? '.' + el.className.trim().split(/\s+/).join('.') : ''}`
    const found: Omit<Piece, 'fonts'>[] = []
    const seen = new Set<Element>()
    for (const root of document.querySelectorAll(scope)) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const el = node.parentElement
        if (!node.textContent.trim() || seen.has(el)) continue
        const range = document.createRange()
        range.selectNodeContents(node)
        const style = getComputedStyle(el)
        // What a closed fold holds is laid out and not drawn.
        if (!range.getClientRects().length || !el.checkVisibility({ visibilityProperty: true })) continue
        seen.add(el)
        el.setAttribute('data-script-fonts', String(found.length))
        found.push({
          what: `${describe(el.parentElement)} > ${describe(el)}`,
          text: [...el.childNodes].filter(child => child.nodeType === Node.TEXT_NODE).map(child => child.textContent).join(''),
          first: style.fontFamily.split(',')[0].trim().replace(/^["']|["']$/g, ''),
          weight: style.fontWeight,
          style: style.fontStyle,
        })
      }
    }
    return found
  }, scope)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('DOM.enable')
  await cdp.send('CSS.enable')
  const { root } = await cdp.send('DOM.getDocument', { depth: 0 })
  const result: Piece[] = []
  for (const [at, piece] of pieces.entries()) {
    const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: `[data-script-fonts="${at}"]` })
    const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId })
    result.push({ ...piece, fonts: fonts.map(font => ({ family: font.familyName, own: font.isCustomFont, glyphs: font.glyphCount })) })
  }
  await cdp.detach()
  await page.evaluate(() => document.querySelectorAll('[data-script-fonts]').forEach(el => el.removeAttribute('data-script-fonts')))
  return result
}

/** The fonts the browser says drew one element: for a text box, what is typed into it. */
async function fontsOf(page: Page, selector: string): Promise<Piece['fonts']> {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('DOM.enable')
  await cdp.send('CSS.enable')
  const { root } = await cdp.send('DOM.getDocument', { depth: 0 })
  const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector })
  const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId })
  await cdp.detach()
  return fonts.map(font => ({ family: font.familyName, own: font.isCustomFont, glyphs: font.glyphCount }))
}

const told = (piece: Piece) => `${piece.what} "${piece.text.trim().replace(/\s+/g, ' ').slice(0, 40)}" (${piece.first}): `
  + piece.fonts.map(font => `${font.glyphs} by ${font.family}${font.own ? '' : ', of the device'}`).join('; ')

/**
 * What is wrong with how a view in Japanese is drawn, piece by piece.
 *
 * A character of the script is drawn by the script's family: by the site's file, or by the
 * device's own copy where it has one. The language's own name on the picker's button is drawn by
 * the font of the names, as on every page. Every other glyph is drawn by a file of the site, but for
 * the words set in Material's list of families (Roboto, Helvetica Neue), which no file of the site
 * serves: their Latin letters are the device's, as they were.
 */
function leftToTheDevice(pieces: Piece[]): string[] {
  const problems: string[] = []
  for (const piece of pieces) {
    const ofScript = [...piece.text].filter(inScript).length
    const byFamily = piece.fonts.filter(font => font.family === JAPANESE.family || font.family === NAMES.family && font.own)
      .reduce((sum, font) => sum + font.glyphs, 0)
    const byDevice = piece.fonts.filter(font => !font.own && font.family !== JAPANESE.family).reduce((sum, font) => sum + font.glyphs, 0)
    if (byFamily < ofScript) problems.push(`${ofScript} characters of the script, ${byFamily} glyphs of its fonts: ${told(piece)}`)
    if (byDevice && piece.first !== 'Roboto') problems.push(`a font of the device: ${told(piece)}`)
    if (byDevice > [...piece.text].length - ofScript) problems.push(`more glyphs of the device than other characters: ${told(piece)}`)
  }
  return problems
}

/**
 * The texts under `scope` that reach sideways out of their box, by the boxes of their lines as the
 * browser laid them. The box of a text is the nearest thing around it that cuts off what reaches
 * out of it, or else `scope` itself: a line that ends past it is cut, or stands beside the view.
 * In a row that scrolls sideways (the bonus cards of a card's page on a phone) the box is the
 * text's own place in the row. A text that is there for a screen reader alone has no box.
 *
 * It is a coarse look, for a script whose letters are wider than the device's font drew them: the
 * fit of a text to its own line of a card is held by the specs of the cards.
 */
const pastItsBox = (page: Page, scope: string) => page.evaluate(scope => {
  const describe = (el: Element) => `${el.tagName.toLowerCase()}${typeof el.className === 'string' && el.className.trim()
    ? '.' + el.className.trim().split(/\s+/).join('.') : ''}`
  const out: string[] = []
  for (const root of document.querySelectorAll(scope)) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const el = node.parentElement
      if (!node.textContent.trim() || !el.checkVisibility({ visibilityProperty: true }) || el.closest('.visually-hidden')) continue
      const scrolls = (box: Element) => ['auto', 'scroll'].includes(getComputedStyle(box).overflowX)
      let box: Element = el
      while (box !== root && getComputedStyle(box).overflowX === 'visible' && !scrolls(box.parentElement)) box = box.parentElement
      // A text that stands in a scroller itself is reached by scrolling.
      if (scrolls(box)) continue
      const within = box.getBoundingClientRect()
      const range = document.createRange()
      range.selectNodeContents(node)
      for (const line of range.getClientRects()) {
        const by = Math.max(within.left - line.left, line.right - within.right)
        if (line.width && by > 1) {
          out.push(`"${node.textContent.trim().slice(0, 30)}" in ${describe(el)} reaches ${by.toFixed(1)}px out of ${describe(box)}`)
          break
        }
      }
    }
  }
  return out
}, scope)

/**
 * The list in Japanese with one card, the page of that card, and the search form with its filters
 * open: a view in Japanese, and how many Japanese characters it has at the least, enough for the
 * look at its fonts to mean something.
 */
const VIEWS: { name: string, scope: string, least: number, open: (page: Page) => Promise<void> }[] = [
  {
    name: 'a tile of the list',
    scope: '.card-grid .card-tile',
    least: 20,
    open: async page => {
      await page.goto(`./?lang=ja&find=${encodeURIComponent(NAME)}`)
      await expect(tiles(page)).toHaveCount(1)
      await expect(tiles(page).locator('.title')).toHaveText(NAME)
    },
  },
  {
    name: 'a card\'s page',
    scope: '.card-page .sheet',
    least: 20,
    open: async page => {
      await page.goto(`card/${CARD}?lang=ja`)
      await expect(page.locator('.card-page h1')).toHaveText(NAME)
      await expect(page.locator('.card-page.arriving')).toHaveCount(0)
      // The plate's credit, which arrives after the page, in Japanese where the language has the words.
      await expect(page.locator('app-page-plate figcaption .credit')).toBeVisible()
      // What the page folds away is text of the page too: on a phone the related rulings. The card in words stands open.
      await page.evaluate(() => document.querySelectorAll<HTMLDetailsElement>('.card-page .sheet details').forEach(fold => fold.open = true))
      await expect(page.locator('.card-page .in-words .power')).toBeVisible()
    },
  },
  {
    // The filters' own labels are English in Japanese today. Their Japanese is little: the name of a
    // bonus card that is chosen as a filter, on its chip among the filters. (Until the site stopped
    // asking its cookie question, the question stood above the list with a Japanese line and two
    // Japanese choices.) The view is everything of the search form but the list, which the form
    // also lays out: the search row and the row under it, the filters, and what stands above the list.
    name: 'the open filters',
    scope: 'app-search .fieldrow, app-search .hintrow, app-search .found, app-search aside.filters, app-search .below-panel',
    least: 10,
    open: async page => {
      await page.goto(`./?lang=ja&bonus=${BONUS}`)
      await expect(page.locator('html')).toHaveAttribute('lang', 'ja')
      await expect(tiles(page).first()).toBeVisible()
      await openFilters(page)
      await expect(page.locator('app-search aside.filters mat-chip-row.custom-chip')).toHaveText(new RegExp(BONUS_NAME))
    },
  },
]

test.describe('loading', () => {
  test('an English visit asks for the font files it asked for before there was a font of another script', async ({ page, guard }) => {
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await settled(page)
    // The filters are a part of the list's page: shown beside the list in a wide window, and hidden
    // in a narrower one, where they are not laid out until they are shown. A browser asks for a face
    // when a text set in it is laid out; the filters are set in the faces the list has, so the files
    // are the same before they are shown and after.
    if (page.viewportSize().width < FILTERS_BESIDE)
      expect(fontFiles(guard), 'the font files of the list while its filters are hidden').toEqual(ENGLISH_LIST)
    await openFilters(page)
    await settled(page)
    expect(fontFiles(guard), 'the font files of the list with its filters').toEqual(ENGLISH_LIST)

    await page.goto(`card/${CARD}`)
    await expect(page.locator('.card-page h1')).toBeVisible()
    await expect(page.locator('.card-page.arriving')).toHaveCount(0)
    await settled(page)
    expect(fontFiles(guard), 'the font files of the list and of a card\'s page').toEqual([...ENGLISH_LIST, ...ENGLISH_CARD].sort())
  })

  test('the open picker adds the font of the languages\' names and no script\'s font', async ({ page, guard }) => {
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(firstPage(page))
    // The picker's button stands among the filters, which ask for the face of their counts when
    // they are first shown: they are shown before the fonts are read, so that what is added after
    // that is the picker's.
    await openFilters(page)
    await settled(page)
    const before = fontFiles(guard)
    expect(before).not.toContain(NAMES.file)

    await languageButton(page).click()
    await expect(languagePanel(page)).toBeVisible()
    await settled(page)
    const added = fontFiles(guard).filter(file => !before.includes(file))
    expect(added, 'the font of the names').toContain(NAMES.file)
    expect(added.filter(file => SCRIPT_FILES.includes(file)), 'a script\'s font').toEqual([])
    // What else the names ask for is Jost's, for the letters of the names in Latin, Cyrillic and
    // Greek letters: a file of a face that the stylesheet declares for the family Jost.
    expect(JOST_FILES, 'the files of Jost\'s faces, read from src/_fonts.scss').toContain('jost-latin-wght-normal.woff2')
    expect(added.filter(file => file !== NAMES.file && !JOST_FILES.includes(file)), 'another font').toEqual([])
    expect(added.filter(file => !file.startsWith('jost-') && file !== NAMES.file).every(file => /-greek-/.test(file)),
      'a file of Jost\'s that is not named after Jost is its face for Greek letters').toBe(true)

    // The Japanese name in its row is drawn by that font, whole.
    const rows = await drawn(page, 'app-language-picker .panel.shown .row .own[lang="ja"]')
    expect(rows.map(row => row.text)).toEqual(['日本語'])
    expect(rows[0].fonts).toEqual([{ family: NAMES.family, own: true, glyphs: 3 }])

    // A name in Greek letters, where the list has one, is drawn whole by a font the site served: no
    // letter of it is left to a font of the device.
    for (const row of await drawn(page, 'app-language-picker .panel.shown .row .own[lang="el"]')) {
      expect(row.fonts.filter(font => !font.own), `${row.text}: a font of the device`).toEqual([])
      expect(row.fonts.reduce((sum, font) => sum + font.glyphs, 0), `${row.text}: its letters`).toBe([...row.text].length)
    }
  })

  test('a button that names Japanese on a page that is still English is drawn by the font of the names, and no script\'s font is asked for', async ({ page, guard }) => {
    // The page is asked for in Japanese and the language's file is held back. Until it arrives the
    // page is English, and the picker's button already says the language that was asked for, marked
    // with it: the one time the button's own list of families draws a name of another script on a
    // page of another language.
    let letGo: () => void
    const held = new Promise<void>(resolve => letGo = resolve)
    await page.route('**/assets/data/i18n/ja.json', async route => {
      await held
      const response = await fromOwnServer(route)
      if (response) await route.fulfill({ response })
    })
    await page.goto('./?lang=ja')
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await openFilters(page)
    const name = 'app-language-picker .language-button .name'
    await expect(languageName(page)).toHaveText('日本語')
    await expect(languageName(page)).toHaveAttribute('lang', 'ja')
    await expect.poll(() => fontFiles(guard), 'the font of the names').toContain(NAMES.file)
    await page.evaluate(() => document.fonts.ready)
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
    expect(await fontsOf(page, name), 'the name on the button, on the English page').toEqual([{ family: NAMES.family, own: true, glyphs: 3 }])
    expect(fontFiles(guard).filter(file => SCRIPT_FILES.includes(file)), 'a script\'s font, on a page that is English').toEqual([])
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')

    // The file arrives and the page is Japanese: the name on the button is still the font of the names'.
    letGo()
    await expect(page.locator('html')).toHaveAttribute('lang', 'ja')
    await expect(languageName(page)).not.toHaveAttribute('lang')
    await settled(page)
    expect(await fontsOf(page, name), 'the name on the button, on the Japanese page').toEqual([{ family: NAMES.family, own: true, glyphs: 3 }])
  })

  test('a line that offers Japanese on an English page asks for the font of the names and for no script\'s font', async ({ page, guard }) => {
    // A list of the test's own, in which Japanese has shipped as a machine translation and is offered
    // in a sentence of its own, to a browser that asks for Japanese.
    const offer = 'このサイトは日本語でも読めます。'
    const list = manyLanguages({ ja: { state: 'shipped', edition: undefined, read: undefined, offer } })
    await page.addInitScript(languages => Object.defineProperty(navigator, 'languages', { get: () => languages }), ['ja-JP', 'ja', 'en'])
    const made = await withLanguages(page, list)
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(firstPage(page))
    expect(made.times(), 'the list of languages was put into the site\'s script').toBe(1)
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    const line = page.locator('app-first-visit .first-visit')
    await expect(line).toHaveAttribute('lang', 'ja')
    await expect(line.locator('p')).toHaveText(offer)
    await expect(line.getByRole('button')).toHaveText(['日本語'])
    await settled(page)

    expect(fontFiles(guard).filter(file => SCRIPT_FILES.includes(file)), 'a script\'s font').toEqual([])
    expect(fontFiles(guard)).toContain(NAMES.file)
    // The language's name on the button is drawn by the font of the names. So are the characters of
    // the sentence that the names have; the others are the device's until the list has the sentence
    // and the font is made again with it.
    const button = await drawn(page, 'app-first-visit .first-visit .way')
    expect(button.map(piece => piece.fonts)).toEqual([[{ family: NAMES.family, own: true, glyphs: 3 }]])
    const sentence = await drawn(page, 'app-first-visit .first-visit p')
    expect(sentence[0].fonts.filter(font => font.family === JAPANESE.family), 'the script\'s family').toEqual([])
    expect(sentence[0].fonts.find(font => font.family === NAMES.family)).toEqual({ family: NAMES.family, own: true, glyphs: 3 })
  })

  test('a page in Japanese asks for its script\'s file once', async ({ page, guard }) => {
    await page.goto('robots.txt')
    const device = await theDevice(page)
    const ofDevice = device.texts && device.names
    await page.goto('./?lang=ja')
    await expect(page.locator('html')).toHaveAttribute('lang', 'ja')
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await settled(page)
    // The list sets Japanese at the text's weight and, in the names of the cards, at 700: two rules, one file.
    expect(timesAsked(guard, JAPANESE.file), 'on the list').toBe(ofDevice ? 0 : 1)

    // A card's page, which also sets Japanese in italics (two rules more), inside the open page.
    await page.locator('.card-grid .card-tile').first().click()
    await expect(page.locator('.card-page h1')).toBeVisible()
    await expect(page.locator('.card-page.arriving')).toHaveCount(0)
    await settled(page)
    expect(timesAsked(guard, JAPANESE.file), 'on the list and a card\'s page').toBe(ofDevice ? 0 : 1)
    expect(fontFiles(guard).filter(file => SCRIPT_FILES.includes(file) && file !== JAPANESE.file), 'another script\'s font').toEqual([])
  })
})

test.describe('drawing', () => {
  for (const view of VIEWS) {
    test(`in Japanese no character of ${view.name} is left to a font of the device, and no text reaches out of its box`, async ({ page }) => {
      await view.open(page)
      await settled(page)
      const pieces = await drawn(page, view.scope)
      const past = await pastItsBox(page, view.scope)
      const ofScript = pieces.reduce((sum, piece) => sum + [...piece.text].filter(inScript).length, 0)
      expect(ofScript, `the Japanese characters of ${view.name}`).toBeGreaterThan(view.least)
      expect(leftToTheDevice(pieces)).toEqual([])
      expect(past).toEqual([])
    })
  }

  // What a visitor types. The search field of a page in Japanese is set in a list of families that
  // names the script's property (the site's text families), and so is what the page says back of a
  // search; the rules question box is set in Material's list, which names it too. A Japanese
  // word is typed in kana before it is anything else, and the family's file holds every kana,
  // whether a text of the site has it or not. With a cut of the texts' characters alone, one typed
  // word was drawn by two fonts: the family's for the letters the texts have, the device's for the
  // others. A typed kanji that no text has is still the device's.
  // The rules question page is behind a flag (src/app/store/rules-page.ts): its box is typed into
  // while the site has the page, as rules-question.spec.ts runs only then.
  test('a word typed in kana is drawn by the script\'s family alone: in the search field, where the page says it back, and in the rules question box of a site that has one', async ({ page }) => {
    expect(IN_NO_TEXT.length, 'kana that no Japanese text of the site has').toBeGreaterThan(8)
    // Hiragana and katakana that no text has, as one word.
    const word = [...IN_NO_TEXT.slice(0, 5), ...IN_NO_TEXT.slice(-3)].join('')
    await page.goto('robots.txt')
    const device = await theDevice(page)
    /** What is wrong with the fonts of a text box that holds the word and nothing else. */
    const ofTheBox = (fonts: Piece['fonts']) => {
      const said = fonts.map(font => `${font.glyphs} by ${font.family}${font.own ? '' : ', of the device'}`).join('; ')
      const problems: string[] = []
      if (fonts.some(font => font.family !== JAPANESE.family)) problems.push(`"${word}" is not drawn by ${JAPANESE.family} alone: ${said}`)
      if (fonts.reduce((sum, font) => sum + font.glyphs, 0) !== [...word].length) problems.push(`"${word}" has ${[...word].length} letters: ${said}`)
      if (!device.texts && fonts.some(font => !font.own)) problems.push(`"${word}" is drawn by a font of the device: ${said}`)
      return problems
    }

    await page.goto('./?lang=ja')
    await expect(page.locator('html')).toHaveAttribute('lang', 'ja')
    await expect(tiles(page)).toHaveCount(firstPage(page))
    const search = 'app-search .fieldrow input.main-field'
    await page.locator(search).fill(word)
    await expect(page.locator(search)).toHaveValue(word)
    await settled(page)
    expect(ofTheBox(await fontsOf(page, search)), 'the search field').toEqual([])

    // The page says a search back where it finds nothing: after a filter it has understood, the
    // words that no card has. It says them in the list of families of the chips' row.
    await page.locator(search).fill(`wetland ${word}`)
    const back = page.locator('.understood-note, .suggestion-note').filter({ hasText: word })
    await expect(back).toHaveCount(1)
    await settled(page)
    const said = (await drawn(page, '.understood-note, .suggestion-note')).filter(piece => piece.text.includes(word))
    expect(said.length, 'the note that says the word back').toBe(1)
    expect(leftToTheDevice(said)).toEqual([])
    expect(said[0].fonts.filter(font => font.family === JAPANESE.family).reduce((sum, font) => sum + font.glyphs, 0), told(said[0])).toBe([...word].length)

    // The rules question page, while the site has it: its box is set in the same list.
    if (!RULES_PAGE) return
    await page.goto('rulings?lang=ja')
    const question = '.ruling-finder-panel input[enterkeyhint="search"]'
    await expect(page.locator(question)).toBeVisible()
    await page.locator(question).fill(word)
    await expect(page.locator(question)).toHaveValue(word)
    await settled(page)
    expect(ofTheBox(await fontsOf(page, question)), 'the rules question box').toEqual([])
  })

  test('the look at the fonts names a Japanese text that a font of the device drew', async ({ page }) => {
    await VIEWS[0].open(page)
    await settled(page)
    expect(leftToTheDevice(await drawn(page, VIEWS[0].scope))).toEqual([])
    // The same tile with its texts in a list of families that leaves Japanese to the device.
    await page.evaluate(() => document.querySelectorAll<HTMLElement>('.card-grid .card-tile *')
      .forEach(el => el.style.setProperty('font-family', 'Jost, sans-serif', 'important')))
    await settled(page)
    const left = leftToTheDevice(await drawn(page, VIEWS[0].scope))
    expect(left.length).toBeGreaterThan(2)
    expect(left.some(problem => problem.includes(NAME))).toBe(true)
  })

  test('a Japanese name in a title face is drawn at weight 700, its text at the text\'s weight, and nothing slanted', async ({ page }) => {
    await VIEWS[1].open(page)
    await settled(page)
    // How much of a line of Japanese is ink, and how far its upper half leans to the right of its lower half.
    const ink = (font: string) => page.evaluate(async font => {
      const text = '日本語の鳥'
      await document.fonts.load(font, text)
      const canvas = document.createElement('canvas')
      canvas.width = 520
      canvas.height = 140
      const pen = canvas.getContext('2d')
      pen.font = font
      pen.fillText(text, 10, 105)
      const { data } = pen.getImageData(0, 0, canvas.width, canvas.height)
      let inked = 0
      const [upper, lower] = [[0, 0], [0, 0]]
      for (let y = 0; y < canvas.height; y++) {
        for (let x = 0; x < canvas.width; x++) {
          if (data[(y * canvas.width + x) * 4 + 3] <= 127) continue
          inked++
          const half = y < 70 ? upper : lower
          half[0] += x
          half[1]++
        }
      }
      return { inked, lean: upper[0] / upper[1] - lower[0] / lower[1] }
    }, font)
    const device = await theDevice(page)
    const family = `'${JAPANESE.family}'`
    const [regular, light, bold, heavier] = [await ink(`400 80px ${family}`), await ink(`300 80px ${family}`), await ink(`700 80px ${family}`), await ink(`900 80px ${family}`)]
    // The family has the weights 400 to 700: a lighter text is drawn at 400 and a heavier one at 700.
    expect(light.inked).toBe(regular.inked)
    expect(heavier.inked).toBe(bold.inked)
    // The family's second name is weight 700 whatever weight its text asks for: heavier than a text at 400.
    const named = await ink(`400 80px '${JAPANESE.family} Bold'`)
    expect(named.inked / regular.inked, 'a name is heavier than a text').toBeGreaterThan(1.3)
    // From the site's file a text at 700 is that same weight. A device that has the family draws with
    // its own copy, at the weights that copy has: tried with a stand-in of one weight, whose text at 700
    // is no heavier than at 400.
    if (!device.texts && !device.names) {
      expect(bold.inked / regular.inked, 'weight 700 is heavier than weight 400').toBeGreaterThan(1.3)
      expect(named.inked).toBe(bold.inked)
    }
    // In italics both are upright: the same picture.
    expect(await ink(`italic 400 80px ${family}`)).toEqual(regular)
    expect(await ink(`italic 400 80px '${JAPANESE.family} Bold'`)).toEqual(named)

    // On the page: the heading and the card's name stand in a title face and ask for that second name;
    // the power's text asks for the family itself.
    const stack = (selector: string) => page.locator(selector).first().evaluate(el => getComputedStyle(el).fontFamily)
    expect(await stack('.card-page h1')).toContain(`"${JAPANESE.family} Bold"`)
    expect(await stack('.card-page app-bird-card .title')).toContain(`"${JAPANESE.family} Bold"`)
    expect(await stack('.card-page app-bird-card .power .text')).toMatch(new RegExp(`"${JAPANESE.family}"(?! Bold)`))
    expect(await stack('.card-page app-bird-card .power .text')).not.toContain(`${JAPANESE.family} Bold`)
  })

  test('a language without a font of its own is drawn as before: the lists of families of a Ukrainian tile end in the device\'s font', async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }, { name: 'language', value: 'uk', url: baseURL }])
    await page.goto('./')
    await expect(page.locator('html')).toHaveAttribute('lang', 'uk')
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await settled(page)
    const stacks = await page.locator('.card-grid .card-tile').first().evaluate(tile =>
      [...new Set([tile, ...tile.querySelectorAll('*')].map(el => getComputedStyle(el).fontFamily))].sort())
    // No family of a script in any of them, and each property has given way to the generic family it stands before.
    expect(stacks.filter(stack => /Noto|Site Language Names|var\(/.test(stack))).toEqual([])
    expect(stacks).toContain('CardenioModernBold, AmaticSCBold, sans-serif, sans-serif')
    expect(stacks).toContain('"Open Sans", sans-serif, sans-serif')
  })
})

test.describe('a visitor who has read the site in Japanese', () => {
  test.use({ serviceWorkers: 'allow' })

  /** The paths of the files in the service worker's store. */
  const kept = (page: Page) => page.evaluate(async () => {
    const files: string[] = []
    for (const name of await caches.keys()) {
      for (const request of await (await caches.open(name)).keys()) files.push(new URL(request.url).pathname)
    }
    return files
  })

  test('has the script\'s font when they come back without a connection', async ({ page, context, guard, baseURL }) => {
    // The worker registers when the app is stable, or after 30 s at the latest, and then fetches its own files.
    test.setTimeout(150_000)
    await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }, { name: 'language', value: 'ja', url: baseURL }])
    await page.goto('robots.txt')
    const device = await theDevice(page)
    const ofDevice = device.texts && device.names
    // A link with a search text is read in English unless it names its language.
    const find = `./?lang=ja&find=${encodeURIComponent(NAME)}`
    await page.goto(find)
    await expect(page.locator('html')).toHaveAttribute('lang', 'ja')
    await expect(tiles(page).locator('.title')).toHaveText(NAME)
    await settled(page)
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 60_000 })

    // No group that the worker fetches by itself names a script's font: a visitor who reads English never downloads one.
    const manifest = await (await page.request.get('ngsw.json')).json()
    const ahead = (manifest.assetGroups as { installMode: string, urls: string[] }[])
      .filter(group => group.installMode === 'prefetch').flatMap(group => group.urls)
    expect(ahead.length, 'the files the worker fetches by itself').toBeGreaterThan(20)
    expect(ahead.filter(url => SCRIPT_FILES.some(file => url.endsWith(`/${file}`))), 'a script\'s font among them').toEqual([])
    // The page had its files before the worker was there and hands them over (src/app/offline-files.ts):
    // the fonts it loaded, the script's among them, and the language's file.
    const handedOver = [...fontFiles(guard).map(file => `/media/${file}`), '/assets/data/i18n/ja.json']
    if (!ofDevice) expect(handedOver).toContain(`/media/${JAPANESE.file}`)
    await expect.poll(async () => {
      const files = await kept(page)
      return [...ahead, ...handedOver].filter(file => !files.some(path => path.endsWith(file)))
    }, { message: 'the files the worker\'s store still lacks', timeout: 90_000 }).toEqual([])

    // No connection, for the page and for the worker; the worker looks for a new version now and then.
    guard.mayFail.push(/\/robots\.txt\?without-a-connection$/, /\/ngsw\.json\?ngsw-cache-bust=/, /\/assets\/cards\/birds[^/]*\/\d+\.webp$/)
    // To say which fonts drew a text, the browser's inspector reads the page's own document once
    // more, from the browser's cache alone, and the document came from the worker: that miss is the
    // inspector's and no request of the page's.
    guard.mayFail.push(/\/wingsearch\/\?find=[^/&]+&lang=ja$/)
    await context.setOffline(true)
    const status = await page.evaluate(() => fetch('robots.txt?without-a-connection', { cache: 'no-store' }).then(r => r.status, () => 0))
    expect(status, 'the answer to a request for a file the worker does not keep, without a connection').not.toBe(200)
    await page.goto(find)
    await expect(page.locator('html')).toHaveAttribute('lang', 'ja')
    await expect(tiles(page).locator('.title')).toHaveText(NAME)
    await page.evaluate(() => document.fonts.ready)
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))

    const pieces = await drawn(page, '.card-grid .card-tile app-bird-card')
    expect(pieces.reduce((sum, piece) => sum + [...piece.text].filter(inScript).length, 0), 'the Japanese characters of the tile').toBeGreaterThan(20)
    expect(leftToTheDevice(pieces)).toEqual([])
    if (!device.names) {
      const name = pieces.find(piece => piece.text.trim() === NAME)
      expect(name.fonts).toEqual([{ family: JAPANESE.family, own: true, glyphs: [...NAME].length }])
    }
  })
})
