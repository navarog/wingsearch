import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Locator, Page } from '@playwright/test'
import { PNG } from 'pngjs'
import { RULES_PAGE } from '../src/app/store/rules-page'
import { test, expect, tiles, openFilters, languageButton, languageName, languagePanel, SiteGuard, firstPage } from './fixtures'
import { FILTERS_BESIDE } from '../src/app/search/filters-beside'
import { manyLanguages, withLanguages } from './made-up-languages'
import { fromOwnServer } from './own-server'

// The fonts of other scripts (src/_fonts.scss, the second part). Jost, Open Sans and Pangolin hold
// Latin, Cyrillic and Greek letters; a language in another script has a family of its own, which
// scripts/fonts/script-faces.json names (the record), and a page asks for that family's file only
// when the page is in the language.
//
// THE LANGUAGES ARE THE RECORD'S. Every test of a language here is made once for each language of
// each family of the record, from the record, the site's list of languages and the language's own
// files as the source has them. A language that joins the record brings its line and its files and
// copies no test: its card, its names and the letters that are typed are found by rule (scriptOf).
//
// LOADING. An English visit asks for the font files it asked for before there was such a font. The
// open picker, which shows every language's own name, adds one small file, the font of those
// names, and no script's font; so does a line that offers a language in the language's words. A
// page in a language asks for its script's file, once, and for no other script's; a visitor who
// has read the site in the language has that file when they come back without a connection.
//
// DRAWING. On a page in a language no character of its script is left to a font of the device, a
// name in a title face is drawn at weight 700 and a text in italics upright, and no text reaches
// sideways out of its box. A word that a visitor types in the letters the record says are typed is
// drawn by the family alone, whether a text of the site has its letters or not. A letter that the
// language's line of test/languages-today.json names under the family is the one thing left to
// the device: the family's file does not draw it, and nothing else of its text is the device's.
//
// No test rests on the fonts of the machine it runs on. A device that has the family itself draws
// with its own copy and asks for no file (`local()` stands first in the rule), and each test asks
// the browser whether this one does. Which font drew a text is the browser's own account of what it
// painted (DevTools' "Rendered Fonts").
//
// Nor does a test rest on the device having a font for a script. The browser's account counts a
// box as a glyph of the font the box is taken from, which can be a font of the site. So a font's
// glyphs are counted only where the count is the same with a box beside them: stretch by stretch
// in the line that offers a language (drawnInStretches), and in a text with a title face before
// the script's family in the test of a letter that a language's line names.

interface Face { family: string, languages: string[], file: string, range: string, cut: boolean, typed?: string, line?: string }
const RECORD = JSON.parse(readFileSync(join('scripts', 'fonts', 'script-faces.json'), 'utf8')) as {
  faces: Face[]
  names: { family: string, file: string }
}
const LIST = JSON.parse(readFileSync(join('i18n', 'languages.json'), 'utf8')) as { code: string, name: string, english: string, offer?: string }[]
const SCRIPT_FILES = RECORD.faces.map(face => face.file)
// What each language is today. A line can name letters of the language's texts that no file of
// its family's package has (`noGlyph`, under the family): the family's cut is made without them,
// and a browser takes such a letter from a font of the device.
const TODAY = (JSON.parse(readFileSync(join('test', 'languages-today.json'), 'utf8')) as {
  languages: Record<string, { noGlyph?: Record<string, string> }>
}).languages
const NAMES = RECORD.names
/**
 * The glyphs a font drew of so many characters of a script. A family that is cut draws a glyph a
 * character. One that is not cut is of a script that joins its letters and stacks marks on them:
 * it draws one glyph in the place of several characters, or several in the place of one, so its
 * glyphs are not counted against the characters.
 */
const glyphsOf = (face: Face, characters: number) => face.cut ? characters : expect.any(Number)
// The files of the faces that src/_fonts.scss declares for the family Jost, which the rows of the
// picker are set in. A file of Jost's need not be named after Jost: the family has no Greek letter,
// and where the site has a language in Greek letters, Jost's face for them is Open Sans' Greek file.
const familyOf = (rule: string) => rule.split(/[;{]/).map(part => part.split(':'))
  .find(([name]) => /^\s*font-family\s*$/.test(name))?.[1]?.trim().replace(/^['"]|['"]$/g, '')
const JOST_FILES = [...readFileSync(join('src', '_fonts.scss'), 'utf8').matchAll(/@font-face\s*\{[^}]*\}/g)]
  .filter(([rule]) => familyOf(rule) === 'Jost')
  .flatMap(([rule]) => [...rule.matchAll(/url\(['"]?[^'")]*?([^/'")]+\.woff2)['"]?\)/g)].map(found => found[1]))
// The families of the site that have a face without a `unicode-range`: a browser tries such a
// face for every run of a text set in a list that names it, whatever the run's characters are.
const WHOLE_FACES = new Set(['styles.scss', '_fonts.scss']
  .flatMap(sheet => [...readFileSync(join('src', sheet), 'utf8').replace(/^\s*\/\/.*$/gm, '').matchAll(/@font-face\s*\{[^}]*\}/g)])
  .filter(([rule]) => !/unicode-range/.test(rule)).map(([rule]) => familyOf(rule)))

/** 'U+3000-30FF, U+FF00-FFEF' as pairs of code points, both ends included. */
const pairsOf = (range: string) => range.split(',').map(part => part.trim().replace(/^U\+/i, '').split('-').map(end => parseInt(end, 16)))
const within = (pairs: number[][], character: string) =>
  pairs.some(([low, high = low]) => character.codePointAt(0) >= low && character.codePointAt(0) <= high)
const lettersOf = (range: string) => pairsOf(range)
  .flatMap(([low, high = low]) => Array.from({ length: high - low + 1 }, (_, at) => String.fromCodePoint(low + at)))
/** A file of the source's data: a language's texts, its species links, the English cards. */
const data = (...file: string[]) => JSON.parse(readFileSync(join('src', 'assets', 'data', ...file), 'utf8'))

// What the font of the names holds: the characters of every name and of every sentence that
// offers a language, of the languages that have a family, that lie in that family's range
// (scripts/fonts/language-names.py makes the file so).
const IN_THE_NAMES = new Set(LIST.flatMap(entry => {
  const face = RECORD.faces.find(one => one.languages.includes(entry.code))
  return face ? [...entry.name + (entry.offer ?? '')].filter(character => within(pairsOf(face.range), character)) : []
}))

// A sentence that offers a language whose line of the list has none, written for the test: the
// list has a sentence only for a language that is offered or was to be.
const OFFER_OF_THE_TEST: Record<string, string> = { ja: 'このサイトは日本語でも読めます。' }
// The bird that is taken first, where the language's file has what a test asks of it: a bird of
// the Asia expansion with a plate.
const FIRST_TRIED = '358'
const PLATES: Record<string, boolean> = data('extra-assets.json').plates
const ENGLISH_BONUSES: { id: number, 'Bonus card': string }[] = data('bonus.json')

type Entries = Record<string, Record<string, unknown>>

/**
 * Everything the tests of one language go by, found by rule in the record, the list and the
 * language's own files:
 *
 *   - a bird that has a name and a power text in the script, a plate, and a name that finds no
 *     other card (no other card has every word of it in a text of its own);
 *   - a bonus card with a name in the script, or the first bonus card under its English name where
 *     the language has no such name;
 *   - the letters the record says are typed, and those of them that no text of the language has.
 */
function scriptOf(face: Face, code: string) {
  const language = LIST.find(entry => entry.code === code)
  const pairs = pairsOf(face.range)
  const inScript = (character: string) => within(pairs, character)
  const ofScript = (text: string) => [...text].filter(inScript).length
  const file = data('i18n', `${code}.json`) as { birds: Entries, bonuses: Entries }
  const said = (entry: Record<string, unknown>) => Object.entries(entry)
    .filter(([field, text]) => field !== 'English name' && typeof text === 'string').map(([, text]) => text as string)
  const cards = [...Object.entries(file.birds), ...Object.entries(file.bonuses)].map(([id, entry]) => ({ id, texts: said(entry) }))
  const findsNoOther = (id: string, name: string) => !cards.some(other => other.id !== id
    && name.split(/\s+/).every(word => other.texts.some(text => text.includes(word))))
  const fits = (id: string) => {
    const [name, power] = [file.birds[id]?.['Common name'], file.birds[id]?.['Power text']]
    return typeof name === 'string' && typeof power === 'string' && ofScript(name) >= 2 && ofScript(power) >= 5 && !!PLATES[id]
      && findsNoOther(id, name)
  }
  const card = [FIRST_TRIED, ...Object.keys(file.birds)].find(fits)
  const bonus = Object.keys(file.bonuses).find(id => ofScript(String(file.bonuses[id].Name ?? '')) >= 2) ?? String(ENGLISH_BONUSES[0].id)
  const typed = face.typed ? lettersOf(face.typed) : []
  const named = new Set([...(TODAY[code]?.noGlyph?.[face.family] ?? '')])
  const withNamed = Object.keys(file.birds).find(id => [...String(file.birds[id]['Common name'] ?? '')].some(character => named.has(character)))
  const inTexts = new Set(['i18n', 'species'].flatMap(folder => [...JSON.stringify(data(folder, `${code}.json`))]))
  return {
    code,
    face,
    /** The language's English name, as the tests' names say it. */
    english: language.english,
    /** Its own name, as the picker prints it. */
    name: language.name,
    /** The sentence that offers it: the list's, or the test's own where the list has none. */
    offer: language.offer ?? OFFER_OF_THE_TEST[code],
    inScript,
    ofScript,
    card,
    cardName: card ? file.birds[card]['Common name'] as string : undefined,
    /** Every bird's name that the language's file has. */
    names: Object.entries(file.birds).map(([id, entry]) => ({ id, name: String(entry['Common name'] ?? '') })).filter(one => ofScript(one.name) >= 2),
    bonus,
    bonusName: (file.bonuses[bonus]?.Name ?? ENGLISH_BONUSES.find(one => String(one.id) === bonus)['Bonus card']) as string,
    typed,
    inNoText: typed.filter(letter => !inTexts.has(letter)),
    /** The letters that the language's line names as left to a font of the device. */
    named,
    /** A bird whose name holds such a letter, where the language has one. */
    namedCard: withNamed ? { id: withNamed, name: file.birds[withNamed]['Common name'] as string } : undefined,
  }
}
type Script = ReturnType<typeof scriptOf>
const SCRIPTS = RECORD.faces.flatMap(face => face.languages.map(code => scriptOf(face, code)))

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
// The card an English visit opens: a bird of the Asia expansion, whose page has a plate with a credit.
const CARD = 358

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
 * Which of a family's two names the device has a font of its own for: the family, which the
 * texts are set in, and its bold face, which the names are set in. Where it has both, a page asks
 * for no file; where it has one, the other is drawn from the site's file.
 */
const theDevice = async (page: Page, face: Face) => ({
  texts: await deviceHas(page, face.family),
  names: await deviceHas(page, `${face.family} Bold`),
})

interface Piece {
  /** The element, as a reader of a failure finds it. */
  what: string
  /** The text that stands in the element itself. */
  text: string
  /** The first family of the element's list of families. */
  first: string
  /** The element's list of families, in its order. */
  stack: string[]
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
        const stack = style.fontFamily.split(',').map(family => family.trim().replace(/^["']|["']$/g, ''))
        found.push({
          what: `${describe(el.parentElement)} > ${describe(el)}`,
          text: [...el.childNodes].filter(child => child.nodeType === Node.TEXT_NODE).map(child => child.textContent).join(''),
          first: stack[0],
          stack,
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

/** One stretch of an element's text: its characters, whether `held` is true of them, and the fonts that drew it. */
interface Stretch { text: string, held: boolean, fonts: Piece['fonts'] }

/**
 * The fonts the browser says drew an element's text, stretch by stretch: the text is cut wherever
 * `held` turns from true to false or back, and the browser is asked about each stretch by itself.
 *
 * The browser's account of an element counts each font's glyphs and does not say which characters
 * they stand for, and it counts a box as a glyph. A character that no font of the page or of the
 * device has is drawn as a box, and the box is the one of the first font the browser tried for the
 * character's run of the text; it tries a font of the site for a run as soon as the font's range
 * holds one character of the run. So a font's count for a whole element is the number of its own
 * characters only on a device that has a font for every other character. On a device that has none
 * the boxes of its neighbours are counted with them: a full stop that the font of the names holds
 * makes that font the first one tried for the kana before it. Asked stretch by stretch, a stretch
 * that a font holds whole is that font's on every device, a glyph a character.
 *
 * The element holds its text as one text node. The node is cut at the stretches' borders and each
 * part is put into a plain `span` of its own, which the browser is asked about; then the spans are
 * taken out and the parts joined again, so the element is left as it was found. A browser shapes
 * the text of neighbouring plain spans as one run, so nothing is drawn another way for the cut:
 * the caller holds that by the stretches' glyphs adding up to the element's own.
 */
async function drawnInStretches(page: Page, selector: string, held: (character: string) => boolean): Promise<Stretch[]> {
  const text = await page.locator(selector).evaluate(el => {
    if (el.childNodes.length !== 1 || el.firstChild.nodeType !== Node.TEXT_NODE) throw new Error('an element whose text is one text node')
    return el.firstChild.textContent
  })
  const stretches: Stretch[] = []
  for (const character of text) {
    const is = held(character)
    if (stretches.at(-1)?.held === is) stretches.at(-1).text += character
    else stretches.push({ text: character, held: is, fonts: [] })
  }
  await page.locator(selector).evaluate((el, lengths) => {
    const parts = [el.firstChild as Text]
    for (const length of lengths.slice(0, -1)) parts.push(parts.at(-1).splitText(length))
    for (const [at, part] of parts.entries()) {
      const span = document.createElement('span')
      span.setAttribute('data-script-fonts-stretch', String(at))
      part.replaceWith(span)
      span.append(part)
    }
  }, stretches.map(stretch => stretch.text.length))
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  for (const [at, stretch] of stretches.entries()) stretch.fonts = await fontsOf(page, `${selector} > [data-script-fonts-stretch="${at}"]`)
  await page.locator(selector).evaluate(el => {
    for (const span of el.querySelectorAll(':scope > [data-script-fonts-stretch]')) span.replaceWith(...span.childNodes)
    el.normalize()
  })
  return stretches
}

/** The glyphs of each font in some accounts of the browser's, added up font by font. */
function fontByFont(fonts: Piece['fonts']) {
  const sums: Record<string, number> = {}
  for (const font of fonts) {
    const name = `${font.family}${font.own ? '' : ', of the device'}`
    sums[name] = (sums[name] ?? 0) + font.glyphs
  }
  return sums
}

const told = (piece: Piece) => `${piece.what} "${piece.text.trim().replace(/\s+/g, ' ').slice(0, 40)}" (${piece.first}): `
  + piece.fonts.map(font => `${font.glyphs} by ${font.family}${font.own ? '' : ', of the device'}`).join('; ')

/**
 * What is wrong with how a view in a language is drawn, piece by piece.
 *
 * A character of the script is drawn by the script's family: by the site's file, or by the
 * device's own copy where it has one. The language's own name on the picker's button is drawn by
 * the font of the names, as on every page. Every other glyph is drawn by a file of the site, but for
 * the words set in Material's list of families (Roboto, Helvetica Neue), which no file of the site
 * serves: their Latin letters are the device's, as they were. And a letter that the language's line
 * names as left to the device is the device's, or a box where the device has no font for it: it is
 * no character the family's file has to draw, and a glyph of the device may stand for it.
 *
 * A family that is cut draws a glyph a character, so its glyphs are counted against the characters
 * of the script: a box that the browser counts under a font of the site is found that way. A family
 * that is not cut joins letters and stacks marks, and its glyphs are not so many as its characters:
 * there a piece with a character of the script has to have a glyph of the family, and the look at
 * the device's glyphs is what finds a letter the family did not draw.
 */
function leftToTheDevice(pieces: Piece[], script: Script): string[] {
  const problems: string[] = []
  for (const piece of pieces) {
    const named = [...piece.text].filter(character => script.named.has(character)).length
    const ofScript = script.ofScript(piece.text) - named
    const byFamily = piece.fonts.filter(font => font.family === script.face.family || font.family === NAMES.family && font.own)
      .reduce((sum, font) => sum + font.glyphs, 0)
    const byDevice = piece.fonts.filter(font => !font.own && font.family !== script.face.family).reduce((sum, font) => sum + font.glyphs, 0)
    if (script.face.cut ? byFamily < ofScript : ofScript > 0 && byFamily === 0)
      problems.push(`${ofScript} characters of the script, ${byFamily} glyphs of its fonts: ${told(piece)}`)
    if (byDevice > named && piece.first !== 'Roboto') problems.push(`a font of the device: ${told(piece)}`)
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

/** A text as a pattern that finds it letter for letter. */
const exactly = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))

/**
 * The list in a language with one card, the page of that card, and the search form with its filters
 * open: a view in the language, and how many characters of its script it has at the least, enough
 * for the look at its fonts to mean something.
 */
const viewsOf = (script: Script): { name: string, scope: string, least: number, open: (page: Page) => Promise<void> }[] => [
  {
    name: 'a tile of the list',
    scope: '.card-grid .card-tile',
    least: 20,
    open: async page => {
      await page.goto(`./?lang=${script.code}&find=${encodeURIComponent(script.cardName)}`)
      await expect(tiles(page)).toHaveCount(1)
      await expect(tiles(page).locator('.title')).toHaveText(script.cardName)
    },
  },
  {
    name: 'a card\'s page',
    scope: '.card-page .sheet',
    least: 20,
    open: async page => {
      await page.goto(`card/${script.card}?lang=${script.code}`)
      await expect(page.locator('.card-page h1')).toHaveText(script.cardName)
      await expect(page.locator('.card-page.arriving')).toHaveCount(0)
      // The plate's credit, which arrives after the page, in the language where it has the words.
      await expect(page.locator('app-page-plate figcaption .credit')).toBeVisible()
      // What the page folds away is text of the page too: on a phone the related rulings. The card in words stands open.
      await page.evaluate(() => document.querySelectorAll<HTMLDetailsElement>('.card-page .sheet details').forEach(fold => fold.open = true))
      await expect(page.locator('.card-page .in-words .power')).toBeVisible()
    },
  },
  {
    // A language whose files are its workbook's alone has few of the filters' own labels: its
    // script is then little there, the name of a bonus card that is chosen as a filter, on its chip
    // among the filters. A language that a translation run has gone through has the labels, and its
    // chip can carry the card's English name. The view is everything of the search form but the
    // list, which the form also lays out: the search row and the row under it, the filters, and
    // what stands above the list.
    name: 'the open filters',
    scope: 'app-search .fieldrow, app-search .hintrow, app-search .found, app-search aside.filters, app-search .below-panel',
    least: 10,
    open: async page => {
      await page.goto(`./?lang=${script.code}&bonus=${script.bonus}`)
      await expect(page.locator('html')).toHaveAttribute('lang', script.code)
      await expect(tiles(page).first()).toBeVisible()
      await openFilters(page)
      await expect(page.locator('app-search aside.filters mat-chip-row.custom-chip')).toHaveText(exactly(script.bonusName))
    },
  },
]

test('the record names a family and every language of it has what its tests go by', () => {
  expect(SCRIPTS.length, 'the languages of scripts/fonts/script-faces.json').toBeGreaterThan(0)
  for (const script of SCRIPTS) {
    expect(script.card, `${script.code}: a bird with a name and a power text in the script, a plate, and a name that finds no other card`).toBeTruthy()
    expect(script.ofScript(script.name), `${script.code}: its own name is written in the script`).toBeGreaterThan(0)
  }
})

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

    // The name of each language of the record, in its row, is drawn by that font, whole.
    for (const script of SCRIPTS) {
      const rows = await drawn(page, `app-language-picker .panel.shown .rows.all .row .own[lang="${script.code}"]`)
      expect(rows.map(row => row.text), `the row of ${script.english}`).toEqual([script.name])
      expect(rows[0].fonts, `${script.name} in its row`).toEqual([{ family: NAMES.family, own: true, glyphs: glyphsOf(script.face, script.ofScript(script.name)) }])
    }

    // A name in Greek letters, where the list has one, is drawn whole by a font the site served: no
    // letter of it is left to a font of the device.
    for (const row of await drawn(page, 'app-language-picker .panel.shown .row .own[lang="el"]')) {
      expect(row.fonts.filter(font => !font.own), `${row.text}: a font of the device`).toEqual([])
      expect(row.fonts.reduce((sum, font) => sum + font.glyphs, 0), `${row.text}: its letters`).toBe([...row.text].length)
    }
  })

  for (const script of SCRIPTS) {
    const { face, code, english, name } = script

    test(`a button that names ${english} on a page that is still English is drawn by the font of the names, and no script's font is asked for`, async ({ page, guard }) => {
      // The page is asked for in the language and the language's file is held back. Until it arrives
      // the page is English, and the picker's button already says the language that was asked for,
      // marked with it: the one time the button's own list of families draws a name of another
      // script on a page of another language.
      let letGo: () => void
      const held = new Promise<void>(resolve => letGo = resolve)
      await page.route(`**/assets/data/i18n/${code}.json`, async route => {
        await held
        const response = await fromOwnServer(route)
        if (response) await route.fulfill({ response })
      })
      await page.goto(`./?lang=${code}`)
      await expect(tiles(page)).toHaveCount(firstPage(page))
      await expect(page.locator('html')).toHaveAttribute('lang', 'en')
      await openFilters(page)
      const button = 'app-language-picker .language-button .name'
      const byTheNames = [{ family: NAMES.family, own: true, glyphs: glyphsOf(face, script.ofScript(name)) }]
      await expect(languageName(page)).toHaveText(name)
      await expect(languageName(page)).toHaveAttribute('lang', code)
      await expect.poll(() => fontFiles(guard), 'the font of the names').toContain(NAMES.file)
      await page.evaluate(() => document.fonts.ready)
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
      expect(await fontsOf(page, button), 'the name on the button, on the English page').toEqual(byTheNames)
      expect(fontFiles(guard).filter(file => SCRIPT_FILES.includes(file)), 'a script\'s font, on a page that is English').toEqual([])
      await expect(page.locator('html')).toHaveAttribute('lang', 'en')

      // The file arrives and the page is in the language: the name on the button is still the font of the names'.
      letGo()
      await expect(page.locator('html')).toHaveAttribute('lang', code)
      await expect(languageName(page)).not.toHaveAttribute('lang')
      await settled(page)
      expect(await fontsOf(page, button), `the name on the button, on the page in ${english}`).toEqual(byTheNames)
    })

    if (script.offer) test(`a line that offers ${english} on an English page asks for the font of the names and for no script's font`, async ({ page, guard }) => {
      // A list of the test's own, in which the language has shipped as a machine translation and is
      // offered in a sentence of its own, to a browser that asks for it.
      const list = manyLanguages({ [code]: { name, state: 'shipped', edition: undefined, read: undefined, offer: script.offer } })
      await page.addInitScript(languages => Object.defineProperty(navigator, 'languages', { get: () => languages }), [code, 'en'])
      const made = await withLanguages(page, list)
      await page.goto('./')
      await expect(tiles(page)).toHaveCount(firstPage(page))
      expect(made.times(), 'the list of languages was put into the site\'s script').toBe(1)
      await expect(page.locator('html')).toHaveAttribute('lang', 'en')
      const line = page.locator('app-first-visit .first-visit')
      await expect(line).toHaveAttribute('lang', code)
      await expect(line.locator('p')).toHaveText(script.offer)
      await expect(line.getByRole('button')).toHaveText([name])
      await settled(page)

      expect(fontFiles(guard).filter(file => SCRIPT_FILES.includes(file)), 'a script\'s font').toEqual([])
      expect(fontFiles(guard)).toContain(NAMES.file)
      // The language's name on the button is drawn by the font of the names. So are the characters
      // of the sentence that the font holds, which is every character of the script where the
      // sentence is the list's own; those of a sentence that the list does not have are the device's,
      // or boxes on a device that has no font for them.
      const way = await drawn(page, 'app-first-visit .first-visit .way')
      expect(way.map(piece => piece.fonts)).toEqual([[{ family: NAMES.family, own: true, glyphs: glyphsOf(face, script.ofScript(name)) }]])
      const sentence = await drawn(page, 'app-first-visit .first-visit p')
      const inTheNames = (character: string) => script.inScript(character) && IN_THE_NAMES.has(character)
      const held = [...script.offer].filter(inTheNames).length
      expect(held, 'the characters of the sentence that the font of the names holds').toBeGreaterThan(0)
      expect(sentence[0].fonts.filter(font => font.family === face.family), 'the script\'s family').toEqual([])
      // The sentence is asked about stretch by stretch, and not whole: the browser draws a character
      // that no font has as a box of the first font it tried, which for the neighbours of a held
      // character is the font of the names, and it counts such a box as a glyph of that font. So
      // the font's count for the whole sentence is the held characters only on a device that has a
      // font for the others. A stretch that the font holds is the font's on every device.
      const stretches = await drawnInStretches(page, 'app-first-visit .first-visit p', inTheNames)
      expect(stretches.map(stretch => stretch.text).join(''), 'the stretches are the sentence').toBe(script.offer)
      expect(fontByFont(stretches.flatMap(stretch => stretch.fonts)), 'cut into stretches, the sentence is drawn as it is whole')
        .toEqual(fontByFont(sentence[0].fonts))
      for (const stretch of stretches.filter(stretch => stretch.held)) {
        expect(stretch.fonts, `"${stretch.text}", which the font of the names holds`)
          .toEqual([{ family: NAMES.family, own: true, glyphs: glyphsOf(face, [...stretch.text].length) }])
      }
      if (held === script.ofScript(script.offer))
        expect(leftToTheDevice(sentence, script), 'the list\'s own sentence, whose every character of the script the font holds').toEqual([])
    })

    test(`a page in ${english} asks for its script's file once`, async ({ page, guard }) => {
      await page.goto('robots.txt')
      const device = await theDevice(page, face)
      const ofDevice = device.texts && device.names
      await page.goto(`./?lang=${code}`)
      await expect(page.locator('html')).toHaveAttribute('lang', code)
      await expect(tiles(page)).toHaveCount(firstPage(page))
      await settled(page)
      // The list sets the script at the text's weight and, in the names of the cards, at 700: two rules, one file.
      expect(timesAsked(guard, face.file), 'on the list').toBe(ofDevice ? 0 : 1)

      // A card's page, which also sets the script in italics (two rules more), inside the open page.
      await page.locator('.card-grid .card-tile').first().click()
      await expect(page.locator('.card-page h1')).toBeVisible()
      await expect(page.locator('.card-page.arriving')).toHaveCount(0)
      await settled(page)
      expect(timesAsked(guard, face.file), 'on the list and a card\'s page').toBe(ofDevice ? 0 : 1)
      expect(fontFiles(guard).filter(file => SCRIPT_FILES.includes(file) && file !== face.file), 'another script\'s font').toEqual([])
    })
  }
})

test.describe('drawing', () => {
  for (const script of SCRIPTS) {
    const { face, code, english } = script
    const views = viewsOf(script)

    for (const view of views) {
      test(`in ${english} no character of ${view.name} is left to a font of the device, and no text reaches out of its box`, async ({ page }) => {
        await view.open(page)
        await settled(page)
        const pieces = await drawn(page, view.scope)
        const past = await pastItsBox(page, view.scope)
        const ofScript = pieces.reduce((sum, piece) => sum + script.ofScript(piece.text), 0)
        expect(ofScript, `the characters of the script in ${view.name}`).toBeGreaterThan(view.least)
        expect(leftToTheDevice(pieces, script)).toEqual([])
        expect(past).toEqual([])
      })
    }

    // A letter that the language's line names as left to the device: no file of the package has it,
    // so the family's cut is made without it. On the page of a bird whose name holds one, the
    // family's file draws every other character of the script in the name and not that letter,
    // and nothing else of the name is the device's. Which font of the device draws the letter, or
    // that none does, is the device's own and is not held.
    // The family's glyphs are counted where the count is the same on every device. A device that
    // has no font for the letter draws a box in its place, the box is the one of the first font
    // the browser tried for the letter's run of the text, and the browser counts it as a glyph of
    // that font. In the page's heading and in the name the card prints that font is a title face,
    // which stands before the script's family in their lists and has a face without a range, so
    // the family's glyphs there are the rest of the name on every device. In a text set in a text
    // face the first font tried is the script's family itself, whose range holds the letter, and
    // the box would be counted as the family's: such a text, a flavour text that holds the letter
    // as the bird's name does, is not counted.
    if (script.named.size) test(`in ${english} a letter that the language's line names is left to the device: its script's file draws the rest of a name and not the letter`, async ({ page }) => {
      expect(script.namedCard, `a bird of ${english} whose name holds one of ${[...script.named].join(' ')}`).toBeTruthy()
      await page.goto(`card/${script.namedCard.id}?lang=${code}`)
      await expect(page.locator('.card-page h1')).toHaveText(script.namedCard.name)
      await expect(page.locator('.card-page.arriving')).toHaveCount(0)
      await settled(page)
      const device = await theDevice(page, face)
      const pieces = (await drawn(page, '.card-page app-card-page-head, .card-page .card-content'))
        .filter(piece => [...piece.text].some(character => script.named.has(character)))
      expect(pieces.length, 'the texts of the page that hold a named letter: its heading and the name its card prints').toBeGreaterThan(1)
      expect(leftToTheDevice(pieces, script)).toEqual([])
      // A device that has the family itself draws with its own copy, which may hold the letter.
      if (!device.texts && !device.names) {
        const counted = pieces.filter(piece => {
          const family = piece.stack.findIndex(one => one === face.family || one === `${face.family} Bold`)
          return family > 0 && piece.stack.slice(0, family).some(one => WHOLE_FACES.has(one))
        })
        expect(counted.length, 'the heading and the name its card prints, each with a title face before the script\'s family').toBeGreaterThan(1)
        for (const piece of counted) {
          const named = [...piece.text].filter(character => script.named.has(character)).length
          const byFamily = piece.fonts.filter(font => font.family === face.family).reduce((sum, font) => sum + font.glyphs, 0)
          expect(byFamily, `the glyphs of ${face.family} in ${told(piece)}`).toBe(script.ofScript(piece.text) - named)
        }
      }
    })

    // What a visitor types. The search field of a page in the language is set in a list of families
    // that names the script's property (the site's text families), and so is what the page says
    // back of a search; the rules question box is set in Material's list, which names it too. The
    // family's file holds the letters the record says are typed, whole, whether a text of the site
    // has them or not: a Japanese word is typed in kana before it is anything else, and a Korean
    // syllable is put together from its letters. With a cut of the texts' characters alone, one
    // typed word was drawn by two fonts: the family's for the letters the texts have, the device's
    // for the others. A typed character that is none of those letters and that no text has is
    // still the device's.
    // The rules question page is behind a flag (src/app/store/rules-page.ts): its box is typed into
    // while the site has the page, as rules-question.spec.ts runs only then.
    if (script.typed.length) test(`a word typed in the letters ${english} is typed in is drawn by the script's family alone: in the search field, where the page says it back, and in the rules question box of a site that has one`, async ({ page }) => {
      expect(script.inNoText.length, `letters that are typed and that no text of the site in ${english} has`).toBeGreaterThan(8)
      // Letters that no text has, from both ends of what is typed, as one word.
      const word = [...script.inNoText.slice(0, 5), ...script.inNoText.slice(-3)].join('')
      await page.goto('robots.txt')
      const device = await theDevice(page, face)
      /** What is wrong with the fonts of a text box that holds the word and nothing else. */
      const ofTheBox = (fonts: Piece['fonts']) => {
        const said = fonts.map(font => `${font.glyphs} by ${font.family}${font.own ? '' : ', of the device'}`).join('; ')
        const problems: string[] = []
        if (fonts.some(font => font.family !== face.family)) problems.push(`"${word}" is not drawn by ${face.family} alone: ${said}`)
        if (fonts.reduce((sum, font) => sum + font.glyphs, 0) !== [...word].length) problems.push(`"${word}" has ${[...word].length} letters: ${said}`)
        if (!device.texts && fonts.some(font => !font.own)) problems.push(`"${word}" is drawn by a font of the device: ${said}`)
        return problems
      }

      await page.goto(`./?lang=${code}`)
      await expect(page.locator('html')).toHaveAttribute('lang', code)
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
      expect(leftToTheDevice(said, script)).toEqual([])
      // The note's own words are the language's too, where the language has them.
      expect(said[0].fonts.filter(font => font.family === face.family).reduce((sum, font) => sum + font.glyphs, 0), told(said[0])).toBe(script.ofScript(said[0].text))
      expect(script.ofScript(said[0].text), told(said[0])).toBeGreaterThanOrEqual([...word].length)

      // The rules question page, while the site has it: its box is set in the same list.
      if (!RULES_PAGE) return
      await page.goto(`rulings?lang=${code}`)
      const question = '.ruling-finder-panel input[enterkeyhint="search"]'
      await expect(page.locator(question)).toBeVisible()
      await page.locator(question).fill(word)
      await expect(page.locator(question)).toHaveValue(word)
      await settled(page)
      expect(ofTheBox(await fontsOf(page, question)), 'the rules question box').toEqual([])
    })

    test(`the look at the fonts names a text in ${english} that a font of the device drew`, async ({ page }) => {
      await views[0].open(page)
      await settled(page)
      expect(leftToTheDevice(await drawn(page, views[0].scope), script)).toEqual([])
      // The same tile with its texts in a list of families that leaves the script to the device.
      await page.evaluate(() => document.querySelectorAll<HTMLElement>('.card-grid .card-tile *')
        .forEach(el => el.style.setProperty('font-family', 'Jost, sans-serif', 'important')))
      await settled(page)
      const left = leftToTheDevice(await drawn(page, views[0].scope), script)
      expect(left.length).toBeGreaterThan(2)
      expect(left.some(problem => problem.includes(script.cardName))).toBe(true)
    })

    test(`a name in ${english} in a title face is drawn at weight 700, its text at the text's weight, and nothing slanted`, async ({ page }) => {
      await views[1].open(page)
      await settled(page)
      // How much of a line in the script is ink, and how far its upper half leans to the right of its lower half.
      const ink = (font: string) => page.evaluate(async ([font, text]) => {
        await document.fonts.load(font, text)
        const canvas = document.createElement('canvas')
        canvas.width = 720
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
      // The language's own name, twice: letters that the family's file holds whatever the texts are.
      }, [font, script.name + script.name])
      const device = await theDevice(page, face)
      const family = `'${face.family}'`
      const [regular, light, bold, heavier] = [await ink(`400 80px ${family}`), await ink(`300 80px ${family}`), await ink(`700 80px ${family}`), await ink(`900 80px ${family}`)]
      // The family has the weights 400 to 700: a lighter text is drawn at 400 and a heavier one at 700.
      expect(light.inked).toBe(regular.inked)
      expect(heavier.inked).toBe(bold.inked)
      // The family's second name is weight 700 whatever weight its text asks for: heavier than a text at 400.
      const named = await ink(`400 80px '${face.family} Bold'`)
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
      expect(await ink(`italic 400 80px '${face.family} Bold'`)).toEqual(named)

      // On the page: the heading and the card's name stand in a title face and ask for that second name;
      // the power's text asks for the family itself.
      const stack = (selector: string) => page.locator(selector).first().evaluate(el => getComputedStyle(el).fontFamily)
      expect(await stack('.card-page h1')).toContain(`"${face.family} Bold"`)
      expect(await stack('.card-page app-bird-card .title')).toContain(`"${face.family} Bold"`)
      expect(await stack('.card-page app-bird-card .power .text')).toMatch(new RegExp(`"${face.family}"(?! Bold)`))
      expect(await stack('.card-page app-bird-card .power .text')).not.toContain(`${face.family} Bold`)
    })
  }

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

// A SCRIPT THAT IS NOT CUT. The font of the names holds single characters of each family. A script
// that joins its letters and stacks marks on them draws a word by its layout tables, so the font
// of the names has the tables of such a family for its characters, and a name in it is the word
// the family's own file draws. Both are drawn from the site's two files, loaded by the test under
// names of its own, so that no font of the device and no rule of the stylesheet is in it.
test.describe('a family that is not cut', () => {
  const WHOLE = SCRIPTS.filter(script => !script.face.cut)

  test('the record says of every family whether it is cut', () => {
    for (const face of RECORD.faces) expect(typeof face.cut, face.family).toBe('boolean')
  })

  for (const script of WHOLE) {
    const { face, english } = script

    test(`the name of ${english} and the sentence that offers it are drawn by the font of the names as the script's own file draws them`, async ({ page }) => {
      await page.goto('./')
      await expect(tiles(page)).toHaveCount(firstPage(page))
      // Word by word: a space is no character of the font of the names (its range has the script's
      // letters alone), so a page draws it from another face, and a canvas with one face would not.
      const texts = [script.name, ...(script.offer ? [script.offer] : [])].flatMap(text => text.split(/\s+/)).filter(Boolean)
      for (const text of texts) {
        const drawnAlike = await page.evaluate(async ([names, own, text]) => {
          const load = async (family: string, file: string) => {
            const face = new FontFace(family, `url(${new URL(`media/${file}`, document.baseURI).href})`, { weight: '400' })
            document.fonts.add(await face.load())
          }
          await load('Names File Of The Test', names)
          await load('Own File Of The Test', own)
          const ink = (family: string) => {
            const canvas = document.createElement('canvas')
            canvas.width = 2400
            canvas.height = 160
            const pen = canvas.getContext('2d')
            pen.font = `400 56px '${family}'`
            pen.fillText(text, 10, 105)
            return pen.getImageData(0, 0, canvas.width, canvas.height).data
          }
          const [one, two] = [ink('Names File Of The Test'), ink('Own File Of The Test')]
          let inked = 0, apart = 0
          for (let i = 3; i < one.length; i += 4) {
            if (one[i] > 127 || two[i] > 127) inked++
            if (Math.abs(one[i] - two[i]) > 96) apart++
          }
          return { inked, apart }
        }, [NAMES.file, face.file, text])
        expect(drawnAlike.inked, `"${text}" is drawn`).toBeGreaterThan(100)
        // The same glyphs in the same places: a pixel here and there at an edge, and no letter or mark elsewhere.
        expect(drawnAlike.apart / drawnAlike.inked, `"${text}": the pixels that differ, of those that are drawn (${JSON.stringify(drawnAlike)})`).toBeLessThan(0.01)
      }
    })
  }
})

// THE LINES. A card sets its texts in lines as tall as their letters and a pixel. A script whose
// marks stand over and under its letters needs more: a mark of one line then stands in the letters
// of the next. The texts of a card that are fitted to their box add `var(--script-line, 0px)` to
// their line, and `:lang()` sets the property for a language whose family's record says so
// ("line", in em of the text's own size).
test.describe('the lines of a card in a script that stacks marks', () => {
  /** Every power text of the list's cards that takes two lines or more: its card, its line, its letters' size and how far its lines end past its row. */
  const powerTexts = (page: Page) => page.evaluate(() => {
    const read = [] as { title: string, lines: number, line: number, size: number, set: string, past: number }[]
    for (const row of document.querySelectorAll<HTMLElement>('.card-grid app-bird-card .power-row')) {
      const tops = new Set<number>()
      const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT)
      let bottom = -Infinity
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const range = document.createRange()
        range.selectNodeContents(node)
        for (const rect of range.getClientRects()) if (rect.width > 0.01) { tops.add(Math.round(rect.top)); bottom = Math.max(bottom, rect.bottom) }
      }
      if (tops.size < 2) continue
      const style = getComputedStyle(row)
      read.push({
        title: row.closest('app-bird-card').querySelector('.title').textContent.trim(),
        lines: tops.size, line: parseFloat(style.lineHeight), size: parseFloat(style.fontSize), set: style.getPropertyValue('--script-line').trim(),
        past: Math.round((bottom - row.getBoundingClientRect().bottom) * 10) / 10,
      })
    }
    return read
  })

  test('a line of a fitted text is taller by what the property says, also where the fit makes the text smaller, and nothing is added where no language sets it', async ({ page, browser, baseURL }) => {
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await settled(page)
    const plain = await powerTexts(page)
    expect(plain.length, 'the power texts of two lines or more among the first cards').toBeGreaterThan(3)
    for (const text of plain) {
      expect(text.set, `${text.title}: the property on an English card`).toBe('')
      // A line is its letters and a pixel, at the stylesheet's size and at a size the fit wrote.
      expect(text.line - text.size, `${text.title}: the line over its letters`).toBeCloseTo(1, 1)
      expect(text.past, `${text.title}: the text ends inside its row`).toBeLessThanOrEqual(1)
    }

    // The same list with a made-up value of the property, set before the page draws a card: half the letters' size.
    const context = await browser.newContext({ baseURL, viewport: page.viewportSize(), serviceWorkers: 'block' })
    await context.route(url => !url.href.startsWith(new URL(baseURL).origin), route => route.abort())
    await context.addInitScript(() => {
      const set = () => document.documentElement?.style.setProperty('--script-line', '0.5em')
      new MutationObserver(set).observe(document, { childList: true })
      set()
    })
    const made = await context.newPage()
    await made.goto('./')
    await expect(made.locator('.card-grid .card-tile')).toHaveCount(firstPage(page))
    await settled(made)
    const taller = await powerTexts(made)
    await context.close()
    const before = new Map(plain.map(text => [text.title, text]))
    for (const text of taller) {
      expect(text.set, text.title).toBe('0.5em')
      // The line is the letters, a pixel and half of the letters' size as they are fitted now.
      expect(text.line - 1.5 * text.size, `${text.title}: the line less its letters and what the property adds`).toBeCloseTo(1, 1)
      expect(text.past, `${text.title}: the text still ends inside its row`).toBeLessThanOrEqual(1)
      if (before.has(text.title)) expect(text.size, `${text.title}: the letters are no larger than they were`).toBeLessThanOrEqual(before.get(text.title).size)
    }
    // Some of them the fit has made smaller for it: those are the texts whose line the fit writes itself.
    const smaller = taller.filter(text => before.has(text.title) && text.size < before.get(text.title).size - 0.5)
    expect(smaller.length, 'the power texts that the fit made smaller for the taller line').toBeGreaterThan(0)
  })

  for (const script of SCRIPTS.filter(script => script.face.line)) {
    const { face, code, english } = script

    test(`in ${english} a line of a card's power text is taller than in English by what the record says`, async ({ page }) => {
      await page.goto(`./?lang=${code}`)
      await expect(page.locator('html')).toHaveAttribute('lang', code)
      await expect(tiles(page)).toHaveCount(firstPage(page))
      await settled(page)
      const texts = await powerTexts(page)
      expect(texts.length, 'the power texts of two lines or more among the first cards').toBeGreaterThan(3)
      for (const text of texts) {
        // The build writes the number its own way (".18em" for "0.18em"): the same length.
        expect(text.set, `:lang(${code}) { --script-line }`).toMatch(/^0?\.\d+em$/)
        expect(parseFloat(text.set), `:lang(${code}) { --script-line }`).toBe(parseFloat(face.line))
        // The line is the letters, a pixel and the record's share of the size the letters are fitted to.
        expect(text.line - text.size - parseFloat(face.line) * text.size, `${text.title}: the line less its letters and the script's share`).toBeCloseTo(1, 1)
        expect(text.past, `${text.title}: the text ends inside its row`).toBeLessThanOrEqual(1)
      }
    })
  }
})

// TWO TIGHT BOXES. The floating label of a field of the filters and the card's name in the bar of a
// card's page are each one tight line that cuts off what leaves it, for the ellipsis of a text that
// is too long. A mark that stands higher over its letter or hangs lower under it than a Latin
// letter reaches was cut there. The ink is read, not the box: where the browser sets the text's
// line, and how far the text's ink reaches up and down from its baseline in the element's own
// list of families (a canvas's measureText), against the box and what it lets past (its
// `overflow-clip-margin`, where it clips).
test.describe('a mark that reaches out of a tight box', () => {
  /** For each element: how far the ink of its text reaches past what the element shows, above and below. */
  const inkPast = (page: Page, selector: string, text?: string) => page.evaluate(([selector, text]) => {
    const read = [] as { text: string, over: number, under: number, tall: number }[]
    for (const box of document.querySelectorAll<HTMLElement>(selector)) {
      const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT)
      let node = walker.nextNode()
      while (node && !node.textContent.trim()) node = walker.nextNode()
      if (!node) continue
      if (text !== null) node.textContent = text
      const range = document.createRange()
      range.selectNodeContents(node)
      const line = [...range.getClientRects()].find(rect => rect.width > 0.01 && rect.height > 0.01)
      if (!line) continue
      const style = getComputedStyle(node.parentElement)
      const pen = document.createElement('canvas').getContext('2d')
      pen.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
      const [ink, first] = [pen.measureText(node.textContent.trim()), pen.measureText(' ')]
      // The line's box is the first family's: its baseline lies that family's ascent under the box's top.
      const baseline = line.top + first.fontBoundingBoxAscent
      const shown = box.getBoundingClientRect()
      const cuts = getComputedStyle(box)
      const past = /clip/.test(cuts.overflowY) ? parseFloat(/([\d.]+)px/.exec(cuts.getPropertyValue('overflow-clip-margin'))?.[1] ?? '0') : 0
      read.push({
        text: node.textContent.trim(),
        over: Math.round(((shown.top - past) - (baseline - ink.actualBoundingBoxAscent)) * 100) / 100,
        under: Math.round(((baseline + ink.actualBoundingBoxDescent) - (shown.bottom + past)) * 100) / 100,
        tall: ink.actualBoundingBoxAscent + ink.actualBoundingBoxDescent,
      })
    }
    return read
  }, [selector, text ?? null] as const)

  for (const script of SCRIPTS.filter(script => script.face.line)) {
    const { code, english } = script

    test(`in ${english} no mark of a field's label in the open filters is cut by the label's box`, async ({ page }) => {
      await page.goto(`./?lang=${code}`)
      await expect(page.locator('html')).toHaveAttribute('lang', code)
      await expect(tiles(page)).toHaveCount(firstPage(page))
      await openFilters(page)
      await settled(page)
      const labels = await inkPast(page, 'app-search .mat-mdc-form-field .mdc-floating-label')
      expect(labels.length, 'the labels of the fields').toBeGreaterThan(0)
      expect(labels.every(label => label.tall > 2), 'each label has ink').toBe(true)
      expect(labels.filter(label => label.over > 0.5 || label.under > 0.5), 'the labels of which a mark is cut').toEqual([])
    })

    test(`in ${english} no mark of a card's name is cut in the bar of the card's page`, async ({ page }) => {
      // The bar has the name from 560px of window.
      test.skip(page.viewportSize().width < 560, 'a narrow window\'s bar has no name')
      await page.goto(`card/${script.card}?lang=${code}`)
      await expect(page.locator('.card-page h1')).toHaveText(script.cardName)
      await settled(page)
      // Every name of the language in the bar's own place, one after the other: the name's place is
      // laid out whether it is shown or not, and a name that is put there is set as the page sets it.
      const cut = [] as { name: string, over: number, under: number }[]
      let deepest = 0
      for (const { name } of script.names) {
        const [bar] = await inkPast(page, 'app-card-page-bar .bar-name', name)
        expect(bar, `the bar's name, "${name}"`).toBeTruthy()
        deepest = Math.max(deepest, bar.under, bar.over)
        if (bar.over > 0.5 || bar.under > 0.5) cut.push({ name, over: bar.over, under: bar.under })
      }
      expect(script.names.length, 'the names tried').toBeGreaterThan(50)
      expect(cut, 'the names of which a mark is cut in the bar').toEqual([])
    })
  }
})

test.describe('a mark under the row of a card\'s power', () => {
  // The row of a bird card's power makes a stacking order of its own, for the glow under its
  // symbols, so it is painted after the texts around it. A mark of the flavour text's first line
  // that reaches up into the row's box was painted under the band of a coloured power: a Thai tone
  // mark over a vowel sign lost its top. In a language whose family's record says `line` the
  // flavour text is painted after the row (`.footer-flavor` in bird-card.component.scss).
  //
  // HOW THE LOOK SEES INK. The flavour text is painted black and then white, with nothing else
  // changed. In a pixel, white less black is how much of the pixel is the text's ink as the page
  // paints it, whatever lies under it, and nothing where something is painted over it. That is
  // done with the row not painted (`visibility: hidden`, which keeps the row's box) and with the
  // row as the page has it. A pixel has ink where the ink without the row is more than 32 of 255,
  // and the row covers it where it has that much less ink with the row. The pixels looked at are
  // those of the row's box and of one CSS pixel above and below it: a browser paints a box at whole
  // device pixels, by where the page is scrolled to, which can be a row of device pixels off the
  // box as the page reckons it.
  //
  // WHAT IT CANNOT SEE: ink that the row covers by less than an eighth of a pixel; a text of the
  // card that is no flavour text; a card with a white power, whose row has no band; a card that is
  // not among the ones it opens.
  const BANDS = ['brown', 'pink', 'teal', 'yellow']
  const INK = 32
  const LOOK = `
    html.flavour-black app-bird-card .footer-flavor .text { color: #000 !important; -webkit-text-fill-color: #000 !important; }
    html.flavour-white app-bird-card .footer-flavor .text { color: #fff !important; -webkit-text-fill-color: #fff !important; }
    html.no-row app-bird-card .power-row { visibility: hidden !important; }
    html.painted-before app-bird-card .footer-flavor { position: static !important; }`
  const MASTER = data('master.json') as { id: number, Color: string | null, 'Native name'?: string | null }[]
  const twoFrames = (page: Page) => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))

  /** The device pixels at a card's power row that hold ink of the flavour text, and those of them that the row covers. */
  async function underTheRow(page: Page, card: Locator) {
    await page.evaluate(look => {
      if (document.getElementById('under-the-row')) return
      const style = document.createElement('style')
      style.id = 'under-the-row'
      style.textContent = look
      document.head.append(style)
    }, LOOK)
    const row = card.locator('.power-row')
    await row.evaluate(el => el.scrollIntoView({ block: 'center' }))
    await expect.poll(() => card.evaluate(el => [...el.querySelectorAll('img')].every(img => img.complete))).toBe(true)
    await twoFrames(page)
    const box = await row.boundingBox()
    // Every pixel that the row's box touches, and one CSS pixel more above and below.
    const [left, top] = [Math.floor(box.x), Math.floor(box.y) - 1]
    const clip = { x: left, y: top, width: Math.ceil(box.x + box.width) - left, height: Math.ceil(box.y + box.height) + 1 - top }
    const { width, height } = page.viewportSize()
    expect(clip.y >= 0 && clip.y + clip.height <= height && clip.x >= 0 && clip.x + clip.width <= width, 'the row is whole in the window').toBe(true)
    const picture = async (...classes: string[]) => {
      await page.evaluate(classes => {
        document.documentElement.classList.remove('no-row', 'flavour-black', 'flavour-white')
        document.documentElement.classList.add(...classes)
      }, classes)
      await twoFrames(page)
      return PNG.sync.read(await page.screenshot({ clip, animations: 'disabled', caret: 'hide' }))
    }
    // The first picture is taken again at the end: where the two differ, something arrived meanwhile.
    let pictures: PNG[] = []
    await expect(async () => {
      pictures = []
      for (const classes of [['no-row', 'flavour-black'], ['no-row', 'flavour-white'], ['flavour-black'], ['flavour-white'], ['no-row', 'flavour-black']]) {
        pictures.push(await picture(...classes))
      }
      expect(pictures[0].data.equals(pictures[4].data), 'the card is still while it is looked at').toBe(true)
    }).toPass({ timeout: 15_000 })
    await page.evaluate(() => document.documentElement.classList.remove('no-row', 'flavour-black', 'flavour-white'))
    const [freeBlack, freeWhite, shownBlack, shownWhite] = pictures
    const ink = (black: PNG, white: PNG, at: number) =>
      Math.max(white.data[at] - black.data[at], white.data[at + 1] - black.data[at + 1], white.data[at + 2] - black.data[at + 2])
    let [has, covered] = [0, 0]
    for (let at = 0; at < freeBlack.data.length; at += 4) {
      const [free, shown] = [ink(freeBlack, freeWhite, at), ink(shownBlack, shownWhite, at)]
      if (free > INK) has++
      if (free - shown > INK) covered++
    }
    return { name: (await card.locator('.title').textContent()).trim(), ink: has, covered }
  }

  /** The cards of the list's first page that have a coloured power, the first ten of them. */
  const colouredInTheList = async (page: Page) => (await page.locator('.card-grid app-bird-card')
    .filter({ has: page.locator(BANDS.map(band => `.power-row.${band}`).join(', ')) }).all()).slice(0, 10)

  async function openList(page: Page, code: string) {
    await page.goto(`./?lang=${code}`)
    await expect(page.locator('html')).toHaveAttribute('lang', code)
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await settled(page)
  }

  test('the look names the ink that a power\'s row covers where the flavour text is painted before the row', async ({ page }) => {
    // The fault itself, made in the page: the flavour text put back among the texts that are painted
    // before the row. The look has to find covered ink in a language whose marks reach into the row.
    const found = [] as string[]
    for (const script of SCRIPTS.filter(script => script.face.line)) {
      await openList(page, script.code)
      await page.evaluate(() => document.documentElement.classList.add('painted-before'))
      for (const card of await colouredInTheList(page)) {
        const seen = await underTheRow(page, card)
        if (seen.covered) found.push(`${script.english}: "${seen.name}", ${seen.covered} of ${seen.ink} pixels`)
      }
      if (found.length) break
    }
    expect(found.length, 'cards whose flavour text loses ink under the row once it is painted before the row').toBeGreaterThan(0)
  })

  for (const script of SCRIPTS.filter(script => script.face.line)) {
    const { code, english } = script
    const file = data('i18n', `${code}.json`) as { birds: Entries }
    // The first three birds of the card data that have a coloured power and a flavour text in the
    // script, and the first three of them whose card prints a native name under its name.
    const coloured = MASTER.filter(card => BANDS.includes((card.Color ?? '').toLowerCase())
      && script.ofScript(String(file.birds[card.id]?.['Flavor text'] ?? '')) >= 5)
    const pages = [...coloured.slice(0, 3), ...coloured.filter(card => card['Native name']).slice(0, 3)]

    test(`in ${english} the row of a coloured power covers no ink of the flavour text under it, in the list`, async ({ page }) => {
      await openList(page, code)
      const cards = await colouredInTheList(page)
      expect(cards.length, 'cards of the first page with a coloured power').toBeGreaterThan(3)
      const covered = [] as string[]
      for (const card of cards) {
        const seen = await underTheRow(page, card)
        if (seen.covered) covered.push(`"${seen.name}": ${seen.covered} of the ${seen.ink} pixels with ink at the row`)
      }
      expect(covered, 'the cards whose power row covers ink of the flavour text').toEqual([])
    })

    test(`in ${english} the row of a coloured power covers no ink of the flavour text under it, on a card's own page`, async ({ page }) => {
      expect(new Set(pages.map(card => card.id)).size, 'birds with a coloured power and a flavour text in the script').toBe(6)
      const covered = [] as string[]
      for (const { id } of pages) {
        await page.goto(`card/${id}?lang=${code}`)
        await expect(page.locator('html')).toHaveAttribute('lang', code)
        const card = page.locator('.card-page .card-content > app-bird-card')
        await expect(card.locator('.footer-flavor .text')).toHaveText(String(file.birds[id]['Flavor text']).trim())
        await expect(page.locator('.card-page.arriving')).toHaveCount(0)
        await settled(page)
        const seen = await underTheRow(page, card)
        if (seen.covered) covered.push(`card ${id}, "${seen.name}": ${seen.covered} of the ${seen.ink} pixels with ink at the row`)
      }
      expect(covered, 'the pages whose power row covers ink of the flavour text').toEqual([])
    })
  }
})

for (const script of SCRIPTS) {
  const { face, code, english } = script

  test.describe(`a visitor who has read the site in ${english}`, () => {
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
      await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }, { name: 'language', value: code, url: baseURL }])
      await page.goto('robots.txt')
      const device = await theDevice(page, face)
      const ofDevice = device.texts && device.names
      // A link with a search text is read in English unless it names its language.
      const find = `./?lang=${code}&find=${encodeURIComponent(script.cardName)}`
      await page.goto(find)
      await expect(page.locator('html')).toHaveAttribute('lang', code)
      await expect(tiles(page).locator('.title')).toHaveText(script.cardName)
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
      const handedOver = [...fontFiles(guard).map(file => `/media/${file}`), `/assets/data/i18n/${code}.json`]
      if (!ofDevice) expect(handedOver).toContain(`/media/${face.file}`)
      await expect.poll(async () => {
        const files = await kept(page)
        return [...ahead, ...handedOver].filter(file => !files.some(path => path.endsWith(file)))
      }, { message: 'the files the worker\'s store still lacks', timeout: 90_000 }).toEqual([])

      // No connection, for the page and for the worker; the worker looks for a new version now and then.
      guard.mayFail.push(/\/robots\.txt\?without-a-connection$/, /\/ngsw\.json\?ngsw-cache-bust=/, /\/assets\/cards\/birds[^/]*\/\d+\.webp$/)
      // To say which fonts drew a text, the browser's inspector reads the page's own document once
      // more, from the browser's cache alone, and the document came from the worker: that miss is the
      // inspector's and no request of the page's.
      guard.mayFail.push(new RegExp(`/wingsearch/\\?(?:lang=${code}&find=[^/&]+|find=[^/&]+&lang=${code})$`))
      await context.setOffline(true)
      const status = await page.evaluate(() => fetch('robots.txt?without-a-connection', { cache: 'no-store' }).then(r => r.status, () => 0))
      expect(status, 'the answer to a request for a file the worker does not keep, without a connection').not.toBe(200)
      await page.goto(find)
      await expect(page.locator('html')).toHaveAttribute('lang', code)
      await expect(tiles(page).locator('.title')).toHaveText(script.cardName)
      await page.evaluate(() => document.fonts.ready)
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))

      const pieces = await drawn(page, '.card-grid .card-tile app-bird-card')
      expect(pieces.reduce((sum, piece) => sum + script.ofScript(piece.text), 0), 'the characters of the script in the tile').toBeGreaterThan(20)
      expect(leftToTheDevice(pieces, script)).toEqual([])
      if (!device.names) {
        const name = pieces.find(piece => piece.text.trim() === script.cardName)
        // A family that is cut draws a glyph a character, and a name of its script has no space. A
        // family that is not cut joins its letters, and a name of its language can have a space or a
        // hyphen, which the title's own face draws: the script's family draws there, and no font of the device.
        if (face.cut) expect(name.fonts).toEqual([{ family: face.family, own: true, glyphs: [...script.cardName].length }])
        else {
          expect(name.fonts.filter(font => font.family === face.family), `the script's family in "${script.cardName}"`)
            .toEqual([{ family: face.family, own: true, glyphs: expect.any(Number) }])
          expect(name.fonts.filter(font => !font.own), `a font of the device in "${script.cardName}"`).toEqual([])
        }
      }
    })
  })
}
