import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PNG } from 'pngjs'
import type { Page } from '@playwright/test'

// Where the mark of a letter is drawn: what the build under test holds of such letters, and the
// measures e2e/marks-over-letters.spec.ts reads them with. That file says what they are for.
// e2e/offline-fonts.spec.ts reads a letter that the service worker has no font for with the last.
//
// Everything the tests go over is read here from the build, when the tests are listed: the
// letters from its data files, the families and their weights from its stylesheets. Nothing in
// either file is a list of letters, of languages or of pages.

const SITE = process.env.E2E_SITE || 'dist/wingsearch'

// ---- What the build holds ----

/** A mark that is drawn over or under a letter and can be a character of its own: U+0300 to U+036F, the accents, the bar, the two dots. */
const MARK = /[\u0300-\u036f]/

/**
 * Every letter with a mark in a text. Such a letter is one character that parts into a plain
 * letter and its marks (ā), or a character and the marks that follow it as characters of their
 * own (the stress mark of a Ukrainian name).
 */
export function lettersWithMarks(text: string): string[] {
  const found: string[] = []
  const chars = [...text]
  for (let i = 0; i < chars.length; i++) {
    let letter = chars[i]
    while (i + 1 < chars.length && MARK.test(chars[i + 1])) letter += chars[++i]
    if (MARK.test(letter.normalize('NFD'))) found.push(letter)
  }
  return found
}

/** The letter without its marks: the first character it parts into. */
export const plainOf = (letter: string) => [...letter.normalize('NFD')][0]

/** The marks of a letter, each as a character. */
export const marksOf = (letter: string) => [...letter.normalize('NFD')].filter(ch => MARK.test(ch))

function* stringsOf(value: unknown): Generator<string> {
  if (typeof value === 'string') yield value
  else if (value && typeof value === 'object') {
    for (const [key, inner] of Object.entries(value)) {
      if (!Array.isArray(value)) yield key
      yield* stringsOf(inner)
    }
  }
}

const jsonFiles = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(entry =>
  entry.isDirectory() ? jsonFiles(join(dir, entry.name)) : entry.name.endsWith('.json') ? [join(dir, entry.name)] : [])

/** A data file of the build under test. */
export const data = (file: string) => JSON.parse(readFileSync(join(SITE, 'assets', 'data', file), 'utf8'))

/** The data files of one folder of the build under test, by name. */
export const dataFiles = (folder: string) => readdirSync(join(SITE, 'assets', 'data', folder)).filter(name => name.endsWith('.json')).sort()

/** Every letter with a mark that a data file of the build under test holds, each once. */
export function lettersOfTheBuild(): string[] {
  const letters = new Set<string>()
  for (const file of jsonFiles(join(SITE, 'assets', 'data'))) {
    for (const text of stringsOf(JSON.parse(readFileSync(file, 'utf8')))) {
      // Most texts are plain: only one with a character past the keyboard's is read letter by letter.
      if (/[^\u0000-\u007f]/.test(text)) for (const letter of lettersWithMarks(text)) letters.add(letter)
    }
  }
  if (!letters.size) throw new Error(`${SITE}/assets/data holds no letter with a mark: the tests of the marks have nothing to read`)
  return [...letters].sort()
}

/** What each `@font-face` rule of the build's own stylesheet declares, by name. */
function fontFaceRules(): Record<string, string>[] {
  const sheets = readdirSync(SITE).filter(name => /^styles.*\.css$/.test(name))
  return sheets.flatMap(name => readFileSync(join(SITE, name), 'utf8').match(/@font-face\s*\{[^}]*\}/g) || [])
    .map(rule => Object.fromEntries(rule.slice(rule.indexOf('{') + 1, rule.lastIndexOf('}')).split(';')
      .map(line => [line.slice(0, line.indexOf(':')).trim(), line.slice(line.indexOf(':') + 1).trim()])))
}

/** One face of the build's stylesheet: its family and style, the name of its file, and the characters it is for (every one, where the rule names no range). */
export interface Face { family: string, style: string, file: string, covers: (code: number) => boolean }

/** The faces the build's stylesheet declares, in its order. */
export function facesOfTheBuild(): Face[] {
  return fontFaceRules().map(says => {
    // `U+0100-02BA`, `U+0131`, or with `?` for any digit: `U+4??`.
    const ranges = says['unicode-range']?.split(',').map(range => {
      const [from, to = from] = range.trim().replace(/^U\+/i, '').split('-')
      return [parseInt(from.replace(/\?/g, '0'), 16), parseInt(to.replace(/\?/g, 'F'), 16)]
    })
    return {
      family: (says['font-family'] || '').replace(/["']/g, ''),
      style: says['font-style'] || 'normal',
      file: (/url\(["']?([^"')]+)["']?\)/.exec(says.src || '')?.[1] || '').split('/').pop(),
      covers: (code: number) => !ranges || ranges.some(([from, to]) => code >= from && code <= to),
    }
  })
}

/** A text family that the build serves in several files, each for its own characters, in one style, with the weights the site asks it for. */
export interface Family { family: string, style: string, weights: number[] }

/**
 * The text families the build's stylesheet cuts into files by `unicode-range`. Only in such a
 * family can a letter come from another file than the letters beside it. The weights are the ones
 * a stylesheet of the build names (the site's own sheet and the components' in the scripts) that
 * the family's files have.
 */
export function familiesInFiles(): Family[] {
  const named = new Set<number>()
  for (const name of readdirSync(SITE).filter(name => /\.(css|js)$/.test(name))) {
    // A weight a rule asks for, not the two ends a face says its file reaches (`font-weight: 100 900`).
    for (const [, weight] of readFileSync(join(SITE, name), 'utf8').matchAll(/font-weight:\s*(\d{3})(?!\s*\d)/g)) named.add(Number(weight))
  }
  const groups = new Map<string, { family: string, style: string, low: number, high: number, files: number }>()
  for (const says of fontFaceRules()) {
    if (!says['unicode-range']) continue
    const family = (says['font-family'] || '').replace(/["']/g, '')
    const style = says['font-style'] || 'normal'
    const [low, high = low] = (says['font-weight'] || '400').split(/\s+/).map(Number)
    const key = `${family} ${style}`
    const group = groups.get(key) || { family, style, low, high, files: 0 }
    groups.set(key, { ...group, low: Math.min(group.low, low), high: Math.max(group.high, high), files: group.files + 1 })
  }
  const families = [...groups.values()].filter(group => group.files > 1).map(({ family, style, low, high }) => ({
    family, style, weights: low === high ? [low] : [...named].filter(weight => weight >= low && weight <= high).sort((a, b) => a - b),
  }))
  if (!families.length || families.some(family => !family.weights.length)) {
    throw new Error(`${SITE}: no stylesheet of the build cuts a text family into files with a weight the site asks for: the tests of the marks cannot tell which fonts to draw`)
  }
  return families
}

// ---- The measure on a canvas ----

export interface Ask { family: string, style: string, weight: number, letters: { letter: string, plain: string }[] }

/** How one text was drawn. */
export interface Place {
  /**
   * `over`: the mark is over its own letter. `beside`: it stands after its letter, where the next
   * one is. `not the family's`: the family has no such plain letter, so the letter is not its to
   * draw. `unreadable`: the measure cannot say.
   */
  state: 'over' | 'beside' | 'not the family\'s' | 'unreadable'
  /** No glyph of the text comes from a font of the device. */
  byFamily?: boolean
  /** The share of the mark's ink that stands in its own letter's place, and the share that stands after it, from 0 to 1. */
  own?: number
  after?: number
  /** The middle of the mark's ink less the middle of its letter, and the letter's width, in em. */
  centre?: number
  wide?: number
  why?: string
}
export interface Drawn { letter: string, word: Place, alone: Place }

/**
 * Runs in the page. Draws each letter on a canvas in one family, style and weight, between two
 * of its own plain letters (aāa) and alone, and says where the mark is.
 *
 * What it compares. The text with the letter and the same text with the letter's plain form in
 * its place (aaa) are drawn at 100px, each on a canvas of its own. Ink is a pixel that is more
 * than half covered. The mark's ink is the ink of the first text that the second does not have
 * within a pixel; what stands after the letter is compared with where it stands once the mark is
 * taken off, so a marked letter that is wider than its plain form reads too. The letter's own
 * place is the pen's: it begins where the plain letter before it ends and is as wide as the
 * letter. The mark is `beside` its letter when more than half of its ink stands in the columns
 * after that place, where the next letter is, and `over` it otherwise. A mark that is drawn after
 * its letter has most or all of its ink there (84% at the least, when this was written); a mark
 * that its designer set over a narrow letter (ï) is wider than the letter and reaches past both
 * of its edges, with a quarter of its ink after it at the most. In an italic face the columns lean
 * with the letters: how far is read from the stem of an l.
 *
 * Each text is drawn twice, with two different fonts of the device behind the family. Where the
 * two differ, a font of the device drew some of it.
 *
 * What it cannot see: whether the mark is at the right height or has the right shape; a mark
 * that is off its letter's middle with less than half of its ink after the letter, or that
 * stands before its letter; and anything a page does to its text that a canvas does not, which
 * is why two tests read a page's own text. A letter whose mark gives no ink is `unreadable`,
 * never `over`.
 */
export async function drawnOnCanvas({ family, style, weight, letters }: Ask): Promise<Drawn[]> {
  const SIZE = 100, PAD = 150, WIDTH = 700, HEIGHT = 300, BASELINE = 180
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const context = canvas.getContext('2d', { willReadFrequently: true })
  const font = (behind: string) => `${style} ${weight} ${SIZE}px "${family}", ${behind}`
  // Every file of the family that one of the texts needs is here before anything is drawn.
  await document.fonts.load(font('serif'), `l${letters.map(({ letter, plain }) => letter + plain).join('')}`)

  const ink = (text: string, behind = 'serif') => {
    context.clearRect(0, 0, WIDTH, HEIGHT)
    context.font = font(behind)
    context.fillText(text, PAD, BASELINE)
    const pixels = context.getImageData(0, 0, WIDTH, HEIGHT).data
    const on = new Uint8Array(WIDTH * HEIGHT)
    for (let i = 0; i < on.length; i++) on[i] = pixels[i * 4 + 3] > 127 ? 1 : 0
    return on
  }
  const wide = (text: string) => {
    context.font = font('serif')
    return context.measureText(text).width
  }
  const same = (a: Uint8Array, b: Uint8Array) => {
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
    return true
  }
  const ofTheFamily = (text: string, drawn: Uint8Array) => same(drawn, ink(text, 'monospace'))

  // How far the letters lean: the columns the stem of an l moves by for each row it rises.
  let lean = 0
  if (style !== 'normal') {
    const stem = ink('l')
    let n = 0, sumX = 0, sumY = 0, sumXY = 0, sumYY = 0
    for (let y = 0; y < HEIGHT; y++) {
      let count = 0, columns = 0
      for (let x = 0; x < WIDTH; x++) if (stem[y * WIDTH + x]) { count++; columns += x }
      if (!count) continue
      const up = BASELINE - y
      n++
      sumX += columns / count
      sumY += up
      sumXY += up * columns / count
      sumYY += up * up
    }
    if (n > 1) lean = (n * sumXY - sumX * sumY) / (n * sumYY - sumY * sumY)
  }

  const place = (letter: string, plain: string, beside: string): Place => {
    const marked = beside + letter + beside, bare = beside + plain + beside
    const b = ink(bare)
    if (!ofTheFamily(bare, b)) return { state: 'not the family\'s' }
    const a = ink(marked)
    const byFamily = ofTheFamily(marked, a)
    const from = PAD + wide(beside), to = PAD + wide(marked) - wide(beside)
    const shift = Math.round(wide(marked) - wide(bare))
    const inBare = (x: number, y: number) => {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (b[(y + dy) * WIDTH + x + dx]) return true
      return false
    }
    let pixels = 0, own = 0, after = 0, sum = 0, first = WIDTH, last = 0, top = HEIGHT, bottom = 0
    for (let y = 1; y < HEIGHT - 1; y++) {
      for (let x = 1; x < WIDTH - 1; x++) {
        if (!a[y * WIDTH + x]) continue
        const there = x + 0.5 < to ? x : x - shift
        if (there < 1 || there >= WIDTH - 1 || inBare(there, y)) continue
        // The column this pixel would stand in if the letters did not lean.
        const column = x + 0.5 - lean * (BASELINE - y)
        pixels++
        sum += column
        if (column >= to) after++
        else if (column >= from) own++
        first = Math.min(first, x)
        last = Math.max(last, x)
        top = Math.min(top, y)
        bottom = Math.max(bottom, y)
      }
    }
    if (!pixels) return { state: 'unreadable', byFamily, why: 'no ink of the letter is missing from its plain form: its mark is not drawn' }
    if (first <= 1 || last >= WIDTH - 2 || top <= 1 || bottom >= HEIGHT - 2) return { state: 'unreadable', byFamily, why: 'the ink reaches the edge of the canvas' }
    return {
      state: after / pixels > 0.5 ? 'beside' : 'over', byFamily, own: own / pixels, after: after / pixels,
      centre: (sum / pixels - (from + to) / 2) / SIZE, wide: (to - from) / SIZE,
    }
  }
  return letters.map(({ letter, plain }) => ({ letter, word: place(letter, plain, plain), alone: place(letter, plain, '') }))
}

// ---- The measure on a page ----

export interface PlaceOnPage {
  state: 'over' | 'beside' | 'unreadable'
  why?: string
  /** The words around the letter, and how they are set. */
  text?: string
  font?: string
  /** The share of the mark's ink that stands in the columns of its own letter's box, and the share after them, from 0 to 1. */
  own?: number
  after?: number
  /** In CSS px: the middle of the mark's ink less the middle of its letter's box, and the box's width. */
  centre?: number
  wide?: number
}

/**
 * Says where the mark of a letter is drawn in the page's own text: the first place under
 * `selector` where a text holds the letter.
 *
 * What it compares. The place is photographed twice, in the pixels of the device: as it is, and
 * with the letter replaced, in the page's own text node, by its plain form (ā by a). Where the
 * two pictures differ is the ink of the mark. The browser says where the letter stands (the box
 * of a Range over it), and the mark is `beside` its letter when more than half of its ink stands
 * in the columns after that box, and `over` it otherwise, as on the canvas.
 *
 * What it cannot see: the mark's height and shape; a mark that is off its letter's middle with
 * less than half of its ink after the letter, or that stands before its letter. In italics a
 * letter leans out of its box and its mark with it, and the lean is not taken out here as it is
 * on the canvas: in the appendix entry of a bonus card's dialog the bar of a right letter stood
 * 0.08 em right of its box's middle, with all of its ink still over the box, when this was
 * written, and a smaller text or a wider mark has more of it past the box. A browser gives each
 * letter a whole number of pixels, so the plain form can be a pixel wider or narrower: what
 * stands after the letter is then compared with where it stands once the mark is off. A line
 * that breaks elsewhere without the mark, a letter that is not in the window, a mark that leaves
 * no pixel and a line that moves by a part of a pixel without the mark (a letter from a font of
 * the device is of such a width) are `unreadable`, never `over`.
 */
export async function placeOnPage(page: Page, selector: string, letter: string): Promise<PlaceOnPage> {
  const plain = plainOf(letter)
  const at = await page.evaluate(([selector, letter]) => {
    for (const root of document.querySelectorAll(selector)) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
      for (let node = walker.nextNode() as Text; node; node = walker.nextNode() as Text) {
        const index = node.data.indexOf(letter)
        if (index < 0) continue
        node.parentElement.scrollIntoView({ block: 'center', behavior: 'instant' })
        const range = document.createRange()
        range.setStart(node, index)
        range.setEnd(node, index + letter.length)
        const rects = [...range.getClientRects()]
        const style = getComputedStyle(node.parentElement)
        ;(window as unknown as { markRead: unknown }).markRead = { node, index, was: node.data }
        return {
          box: rects.length === 1 ? { left: rects[0].left, right: rects[0].right, top: rects[0].top, bottom: rects[0].bottom } : null,
          text: node.data.slice(Math.max(0, index - 20), index + letter.length + 20),
          size: parseFloat(style.fontSize),
          font: `${style.fontFamily.split(',')[0].replace(/["']/g, '')} ${style.fontWeight} ${style.fontStyle} ${style.fontSize}`,
          scale: devicePixelRatio,
        }
      }
    }
    return null
  }, [selector, letter])
  if (!at) return { state: 'unreadable', why: `no text under ${selector} holds ${letter}` }
  const said = { text: at.text, font: at.font }
  if (!at.box) return { state: 'unreadable', why: 'the letter is not in one box of one line', ...said }

  const view = page.viewportSize()
  const pad = 1.6 * at.size
  const left = Math.max(0, Math.floor(at.box.left - pad)), right = Math.min(view.width, Math.ceil(at.box.right + pad))
  const top = Math.max(0, Math.floor(at.box.top - 0.4 * at.size)), bottom = Math.min(view.height, Math.ceil(at.box.bottom + 0.4 * at.size))
  if (right <= left || bottom <= top || at.box.top < 0 || at.box.bottom > view.height) return { state: 'unreadable', why: 'the letter is not in the window', ...said }
  const clip = { x: left, y: top, width: right - left, height: bottom - top }
  const frames = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  const shoot = async () => PNG.sync.read(await page.screenshot({ clip, scale: 'device', animations: 'disabled', caret: 'hide' }))
  await frames()
  const marked = await shoot()
  // The same place with the letter's plain form in the text node, and how far the rest of the line moved for it.
  const moved = await page.evaluate(([plain, length]) => {
    const { node, index, was } = (window as unknown as { markRead: { node: Text, index: number, was: string } }).markRead
    const range = document.createRange()
    const rest = () => {
      const after = was.length - index - length
      if (!after) return null
      range.setStart(node, node.data.length - after)
      range.setEnd(node, node.data.length - after + 1)
      const rect = range.getClientRects()[0]
      return rect ? [rect.left, rect.top] : null
    }
    const before = rest()
    node.data = was.slice(0, index) + plain + was.slice(index + length)
    const after = rest()
    return before && after ? [after[0] - before[0], after[1] - before[1]] : [0, 0]
  }, [plain, letter.length] as [string, number])
  await frames()
  const bare = await shoot()
  await page.evaluate(() => {
    const { node, was } = (window as unknown as { markRead: { node: Text, was: string } }).markRead
    node.data = was
  })
  const shift = Math.round(moved[0] * at.scale)
  if (Math.abs(moved[1]) > 0.05) return { state: 'unreadable', why: 'the line breaks at another place without the mark', ...said }
  if (Math.abs(moved[0] * at.scale - shift) > 0.05) return { state: 'unreadable', why: `the rest of the line moves by ${moved[0]}px without the mark, which is no whole number of device pixels`, ...said }

  const end = Math.round((at.box.right - clip.x) * at.scale)
  const boxFrom = (at.box.left - clip.x) * at.scale, boxTo = (at.box.right - clip.x) * at.scale
  let pixels = 0, own = 0, after = 0, sum = 0
  for (let y = 0; y < marked.height; y++) {
    for (let x = 0; x < marked.width; x++) {
      const there = x < end ? x : x + shift
      if (there < 0 || there >= marked.width) continue
      const i = (y * marked.width + x) * 4, j = (y * marked.width + there) * 4
      const differs = Math.abs(marked.data[i] - bare.data[j]) + Math.abs(marked.data[i + 1] - bare.data[j + 1]) + Math.abs(marked.data[i + 2] - bare.data[j + 2])
      if (differs < 96) continue
      pixels++
      sum += x + 0.5
      if (x + 0.5 >= boxTo) after++
      else if (x + 0.5 >= boxFrom) own++
    }
  }
  if (!pixels) return { state: 'unreadable', why: 'no pixel differs between the letter and its plain form: its mark is not drawn', ...said }
  const middle = clip.x + sum / pixels / at.scale
  const centre = middle - (at.box.left + at.box.right) / 2
  const wide = at.box.right - at.box.left
  return { state: after / pixels > 0.5 ? 'beside' : 'over', own: own / pixels, after: after / pixels, centre, wide, ...said }
}

// ---- The glyphs a page draws ----

/** A font the browser says it drew a text with (what DevTools shows as "Rendered Fonts"): `own` for a file the site served, and how many glyphs it drew. */
export interface FontDrawn { family: string, own: boolean, glyphs: number }

export interface GlyphsOnPage {
  /** The words around the letter. */
  text: string
  /** The fonts that drew the text the letter stands in, and the glyphs they drew of it. */
  fonts: FontDrawn[]
  glyphs: number
  /** The glyphs of the same text with the letter's plain form in its place. */
  plain: number
}

/**
 * Says what the browser drew the first text under `selector` that holds the letter with: the
 * fonts, and how many glyphs, for the text as it is and with the letter's plain form put into the
 * page's own text node (ā by a). A letter that is drawn whole is one glyph, as its plain form is,
 * so the two numbers are the same; a letter that a face draws in parts, a plain letter and a
 * mark, is a glyph more for each mark.
 *
 * It reads where the pixels cannot be read: a letter that a font of the device draws beside the
 * site's own is of another width than its plain form, and the line then moves by a part of a
 * pixel. What it cannot see: where a mark stands. Two glyphs can be laid right (Open Sans lays a
 * long vowel so), and this counts them as parts all the same.
 */
export async function glyphsOnPage(page: Page, selector: string, letter: string): Promise<GlyphsOnPage | null> {
  const plain = plainOf(letter)
  const text = await page.evaluate(([selector, letter]) => {
    for (const root of document.querySelectorAll(selector)) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
      for (let node = walker.nextNode() as Text; node; node = walker.nextNode() as Text) {
        const index = node.data.indexOf(letter)
        if (index < 0 || !node.parentElement.getClientRects().length) continue
        node.parentElement.setAttribute('data-glyphs-read', '')
        ;(window as unknown as { glyphsRead: unknown }).glyphsRead = { node, index, was: node.data }
        return node.data.slice(Math.max(0, index - 20), index + letter.length + 20)
      }
    }
    return null
  }, [selector, letter])
  if (text === null) return null
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('DOM.enable')
  await cdp.send('CSS.enable')
  const drawn = async (): Promise<FontDrawn[]> => {
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
    const { root } = await cdp.send('DOM.getDocument', { depth: 0 })
    const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: '[data-glyphs-read]' })
    const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId })
    return fonts.map(font => ({ family: font.familyName, own: font.isCustomFont, glyphs: font.glyphCount }))
  }
  const count = (fonts: FontDrawn[]) => fonts.reduce((sum, font) => sum + font.glyphs, 0)
  const fonts = await drawn()
  await page.evaluate(([plain, length]) => {
    const { node, index, was } = (window as unknown as { glyphsRead: { node: Text, index: number, was: string } }).glyphsRead
    node.data = was.slice(0, index) + plain + was.slice(index + length)
  }, [plain, letter.length] as [string, number])
  const bare = await drawn()
  await page.evaluate(() => {
    const { node, was } = (window as unknown as { glyphsRead: { node: Text, was: string } }).glyphsRead
    node.data = was
    node.parentElement.removeAttribute('data-glyphs-read')
  })
  await cdp.detach()
  return { text, fonts, glyphs: count(fonts), plain: count(bare) }
}

/** One line of words for the glyphs of a text. */
export const toldOfGlyphs = (letter: string, drawn: GlyphsOnPage) =>
  `${letter} in "${drawn.text}": drawn with ${drawn.fonts.map(font => `${font.family}${font.own ? '' : ' (a font of the device)'} x${font.glyphs}`).join(', ') || 'nothing'}; with its plain form the text is ${drawn.plain} glyphs`

/** One line of words for a measure on a page. */
export const toldOfPage = (letter: string, place: PlaceOnPage) => place.state === 'unreadable'
  ? `${letter} in "${place.text ?? ''}": unreadable (${place.why})`
  : `${letter} in "${place.text}" (${place.font}): the mark is ${place.state} its letter, with ${Math.round(100 * place.own)}% of its ink in the letter's place, ${Math.round(100 * place.after)}% after it and its middle ${place.centre.toFixed(1)}px from the middle of a letter ${place.wide.toFixed(1)}px wide`
