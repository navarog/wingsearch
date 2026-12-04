import type { Page } from '@playwright/test'
import { PNG } from 'pngjs'

// How well a text stands out from the ground under it, read from the page as the browser painted it.
// The measure is the contrast ratio of WCAG 2 (1.4.3): 4.5 to 1 for text, 3 to 1 for large text
// (24px, or 18.66px in bold) and, here, for a symbol of the icon font, which is a picture and not
// letters (1.4.11). readable-text.spec.ts holds the site's own text to it.
//
// A text is painted in its colour through every `opacity` above it, and that is what made the
// switched-off counts faint: a grey that passes, at half strength. So the colour is not read off the
// element alone. Each text is followed up to the root, its colour and the grounds under it laid one
// over the other and thinned by each opacity on the way, the way the browser composes them.
//
// What this cannot work out is a ground that is a picture. Such a text comes back with `ground: null`
// and what is painted above the picture; `onPictures` then looks at the pixels under it.
//
// And it follows a text's ancestors only. A ground that something else darkens is not seen: the layer
// Material lays over a chip while the keyboard is on it is a sibling of the chip's words, and an open
// list throws its shadow on what lies beside it. Where that matters, look at the pixels.

/** Red, green, blue (0 to 255) and alpha (0 to 1). */
export type Rgba = [number, number, number, number]

export interface PaintedText {
  /** Where it is: the component it belongs to and the element, by tag and classes. */
  where: string
  /** Its first words, or the name of the symbol. */
  text: string
  /** The card component it is printed on, for a text on the face of a card. */
  face: string | null
  /** A symbol of the icon font. */
  icon: boolean
  /** The size of the type in px, and its weight. */
  size: number
  weight: number
  /** The ratio it has to reach. */
  line: number
  /** The letters and the ground as painted, `#rrggbb`. Both null on a picture. */
  color: string | null
  ground: string | null
  ratio: number | null
  /** On a picture: the letters and the ground above the picture, before they are laid on it. */
  above?: { text: Rgba, ground: Rgba }
  /** With `mark`: the value of the element's `data-contrast` attribute, and which of its child nodes the text is. */
  mark?: number
  child?: number
  /** On a picture, once `onPictures` has looked: the ratio of the weakest twentieth of the pixels. */
  weakest?: number
}

const channel = (value: number) => {
  const c = value / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

/** Relative luminance, as WCAG 2 defines it. */
export const luminance = ([r, g, b]: number[]) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)

/** The contrast ratio of two opaque colours, from 1 to 21. */
export function contrast(one: number[], other: number[]) {
  const [dark, light] = [luminance(one), luminance(other)].sort((a, b) => a - b)
  return (light + 0.05) / (dark + 0.05)
}

/** One colour laid over another, both with alpha. */
export function over(top: Rgba, under: Rgba): Rgba {
  const alpha = top[3] + under[3] * (1 - top[3])
  if (alpha === 0) return [0, 0, 0, 0]
  const mix = (i: number) => (top[i] * top[3] + under[i] * under[3] * (1 - top[3])) / alpha
  return [mix(0), mix(1), mix(2), alpha]
}

export const hex = (colour: number[]) =>
  '#' + colour.slice(0, 3).map(value => Math.round(value).toString(16).padStart(2, '0')).join('')

/** `#rrggbb` as numbers. */
export const rgb = (colour: string) => [1, 3, 5].map(i => parseInt(colour.slice(i, i + 2), 16))

/** 3 for large text and for a symbol, 4.5 for everything else. */
export const lineFor = (size: number, weight: number, icon: boolean) =>
  icon || size >= 24 || (size >= 18.66 && weight >= 700) ? 3 : 4.5

/**
 * Every text the page shows now, inside `root`, with what it is painted in. Text that is not
 * drawn (hidden, folded away, clipped to nothing for screen readers only, fully transparent) is left
 * out; text further down than the screen is in, because a visitor scrolls to it.
 */
export async function paintedTexts(page: Page, { root = 'body', mark = false } = {}): Promise<PaintedText[]> {
  const found = await page.evaluate(([root, mark]) => {
    type Rgba = [number, number, number, number]
    const parse = (value: string): Rgba => {
      const numbers = (list: string) => list.split(/[\s,/]+/).filter(Boolean).map(Number)
      let match = /^rgba?\((.+)\)$/.exec(value)
      if (match) {
        const [r, g, b, a = 1] = numbers(match[1])
        return [r, g, b, a]
      }
      match = /^color\(srgb (.+)\)$/.exec(value)
      if (match) {
        const [r, g, b, a = 1] = numbers(match[1])
        return [r * 255, g * 255, b * 255, a]
      }
      throw new Error(`contrast.ts cannot read the colour "${value}"`)
    }
    const over = (top: Rgba, under: Rgba): Rgba => {
      const alpha = top[3] + under[3] * (1 - top[3])
      if (alpha === 0) return [0, 0, 0, 0]
      const mix = (i: number) => (top[i] * top[3] + under[i] * under[3] * (1 - top[3])) / alpha
      return [mix(0), mix(1), mix(2), alpha]
    }
    const NOISE = /^(ng-|cdk-|mdc-|mat-mdc-tooltip-trigger$|mat-focus-indicator$|pointer$|shrink$)/
    const name = (el: Element) => el.tagName.toLowerCase()
      + Array.from(el.classList).filter(c => !NOISE.test(c)).map(c => '.' + c).join('')
    const where = (el: Element) => {
      const parts = [name(el)]
      if (!el.classList.length && el.parentElement) parts.unshift(name(el.parentElement))
      const component = el.closest('app-search, app-stats, app-display, app-consent, app-ruling-card, app-bird-card, '
        + 'app-hummingbird-card, app-bonus-card, app-bonus-card-option, app-bird-card-detail, app-bonus-card-detail, '
        + 'app-card-page-bar, app-card-tiles, app-bonus-strip, app-species-links, app-page-plate, app-language-dialog, '
        + 'app-asset-pack-dialog, footer, .card-summary, .cdk-overlay-pane')
      if (component && component !== el && !parts[0].startsWith(name(component))) parts.unshift(name(component).split('.')[0])
      return parts.join(' ')
    }

    // A list that opens over the page (a select's, the bonus cards') is a child of its field in the
    // document and is drawn above the whole page: nothing above it in the document clips it, thins it
    // or lies under it.
    const above = (node: Element) => node.matches(':popover-open, dialog:modal') ? null : node.parentElement

    /**
     * The letters and the ground of the text in `box`, as painted: each ground between its element and
     * the root goes under what is above it, and each opacity thins everything inside it. A ground counts
     * when its element lies under the middle of the text: the numbers of a slider stand below the dot
     * that holds them, not on it. A box that scrolls shows its content only inside itself, so from there
     * up the text counts as being where the box is. Stops at a picture.
     */
    const paint = (el: Element, colour: Rgba, box: DOMRect) => {
      let [x, y] = [box.left + box.width / 2, box.top + box.height / 2]
      let text = colour
      let ground: Rgba = [0, 0, 0, 0]
      let picture = false
      let top: Element = el
      for (let node: Element | null = el; node; node = above(node)) {
        top = node
        const style = getComputedStyle(node)
        const frame = node.getBoundingClientRect()
        if (style.overflowX !== 'visible') x = Math.min(Math.max(x, frame.left), frame.right)
        if (style.overflowY !== 'visible') y = Math.min(Math.max(y, frame.top), frame.bottom)
        if (x >= frame.left && x <= frame.right && y >= frame.top && y <= frame.bottom) {
          if (style.backgroundImage !== 'none' && ground[3] < 0.999) {
            picture = true
            break
          }
          const own = parse(style.backgroundColor)
          text = over(text, own)
          ground = over(ground, own)
        }
        const opacity = Number(style.opacity)
        text = [text[0], text[1], text[2], text[3] * opacity]
        ground = [ground[0], ground[1], ground[2], ground[3] * opacity]
      }
      // A list over the page that is not opaque has the page under it, which is as good as a picture.
      if (!picture && top !== document.documentElement && ground[3] < 0.999) picture = true
      if (picture) return { letters: text, ground, picture }
      // Under everything is the white a browser starts a page with.
      return { letters: over(text, [255, 255, 255, 1]), ground: over(ground, [255, 255, 255, 1]), picture }
    }

    /** Whether any of `box` is left inside every ancestor that cuts off what reaches past it. */
    const shown = (el: Element, box: DOMRect) => {
      let [left, top, right, bottom] = [box.left, box.top, box.right, box.bottom]
      for (let node: Element | null = el; node; node = above(node)) {
        const style = getComputedStyle(node)
        const cutsX = /hidden|clip/.test(style.overflowX) || style.clipPath !== 'none'
        const cutsY = /hidden|clip/.test(style.overflowY) || style.clipPath !== 'none'
        if (!cutsX && !cutsY) continue
        const frame = node.getBoundingClientRect()
        if (cutsX) [left, right] = [Math.max(left, frame.left), Math.min(right, frame.right)]
        if (cutsY) [top, bottom] = [Math.max(top, frame.top), Math.min(bottom, frame.bottom)]
      }
      return right - left > 1 && bottom - top > 1
    }

    const rows: any[] = []
    const add = (el: Element, style: CSSStyleDeclaration, colour: string, words: string, box: DOMRect, child = -1) => {
      const painted = paint(el, parse(colour), box)
      // Fully transparent: nothing is drawn.
      if (painted.letters[3] < 0.01) return
      const icon = /Material Icons/.test(style.fontFamily)
      const row: any = {
        where: where(el),
        text: (icon ? 'symbol: ' : '') + words.trim().replace(/\s+/g, ' ').slice(0, 40),
        face: el.closest('app-bird-card, app-hummingbird-card, app-bonus-card')?.tagName.toLowerCase() ?? null,
        icon,
        size: Math.round(parseFloat(style.fontSize) * 100) / 100,
        weight: Number(style.fontWeight),
        ...painted,
      }
      if (mark) {
        row.mark = rows.length
        row.child = child
        el.setAttribute('data-contrast', `${el.getAttribute('data-contrast') ?? ''} ${row.mark} `)
      }
      rows.push(row)
    }

    const within = document.querySelector(root as string)
    if (!within) throw new Error(`no element ${root} to read the texts of`)
    const visible = (el: Element) => el.checkVisibility({ visibilityProperty: true, contentVisibilityAuto: true })
    const range = document.createRange()
    const walker = document.createTreeWalker(within, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
      const el = node.parentElement
      if (!node.data.trim() || !el || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|TITLE)$/i.test(el.tagName) || !visible(el)) continue
      range.selectNodeContents(node)
      const box = range.getBoundingClientRect()
      if (!box.width || !box.height || !shown(el, box)) continue
      const style = getComputedStyle(el)
      add(el, style, style.color, node.data, box, Array.from(el.childNodes).indexOf(node))
    }
    // What a field holds is text too, and is no text node: the typed words, or the placeholder.
    for (const field of Array.from(within.querySelectorAll<HTMLInputElement>('input, textarea'))) {
      const box = field.getBoundingClientRect()
      if (!visible(field) || !shown(field, box)) continue
      const style = getComputedStyle(field)
      if (field.value) add(field, style, style.color, field.value, box)
      else if (field.placeholder) add(field, style, getComputedStyle(field, '::placeholder').color, field.placeholder, box)
    }
    // And so are the words a stylesheet writes before or after an element.
    for (const el of Array.from(within.querySelectorAll('*'))) {
      for (const pseudo of ['::before', '::after']) {
        const style = getComputedStyle(el, pseudo)
        const words = /^"(.*)"$/.exec(style.content)?.[1]
        const box = el.getBoundingClientRect()
        if (words?.trim() && visible(el) && shown(el, box)) add(el, style, style.color, words, box)
      }
    }
    return rows
  }, [root, mark] as const)

  return found.map(({ letters, ground, picture, ...row }) => {
    const line = lineFor(row.size, row.weight, row.icon)
    if (picture) return { ...row, line, color: null, ground: null, ratio: null, above: { text: letters, ground } }
    return { ...row, line, color: hex(letters), ground: hex(ground), ratio: contrast(letters, ground) }
  })
}

/** Takes every letter off the page, so that a screenshot shows the grounds alone. */
const NO_LETTERS = `*, *::before, *::after {
  color: transparent !important; -webkit-text-fill-color: transparent !important;
  text-shadow: none !important; caret-color: transparent !important; transition: none !important;
}`

/**
 * For the texts of `paintedTexts(page, { mark: true })` that stand on a picture: looks at the pixels
 * under each, with the letters taken away, and fills in the colours and the ratio. `ratio` is that of
 * the middle pixel, `weakest` that of the pixel a twentieth of the way up from the worst, `ground` the
 * mean of the pixels. A text that is covered by something else, or cannot be brought on screen, keeps
 * `ratio: null`. `where` picks the texts to look at; the others are left as they are.
 */
export async function onPictures(page: Page, texts: PaintedText[], where: (text: PaintedText) => boolean = () => true) {
  const wanted = texts.filter(text => text.above && text.ratio === null && where(text))
  if (!wanted.length) return
  // Put in by hand and followed by a plain wait: a page with scripts switched off never says that a
  // style sheet has loaded, and never calls back for a frame.
  await page.evaluate(css => {
    const style = document.createElement('style')
    style.id = 'contrast-no-letters'
    style.textContent = css
    document.head.append(style)
  }, NO_LETTERS)
  await page.waitForTimeout(150)
  const screen = page.viewportSize()
  for (const text of wanted) {
    const boxes = await page.evaluate(([mark, child]) => {
      const el = document.querySelector(`[data-contrast~="${mark}"]`)
      if (!el) return []
      el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' })
      const range = document.createRange()
      if (child >= 0) range.selectNodeContents(el.childNodes[child])
      else range.selectNode(el)
      // Something else lies over it (a dialog over the list): what shows there is not its ground.
      const whole = range.getBoundingClientRect()
      const top = document.elementFromPoint(whole.x + whole.width / 2, whole.y + whole.height / 2)
      if (top && top !== el && !el.contains(top) && !top.contains(el)) return []
      // The boxes of its lines, so that a symbol standing between two words is not taken for ground.
      return Array.from(range.getClientRects()).slice(0, 8).map(box => ({ x: box.x, y: box.y, width: box.width, height: box.height }))
    }, [text.mark, text.child] as const)
    const left = Math.max(0, Math.floor(Math.min(...boxes.map(box => box.x))))
    const top = Math.max(0, Math.floor(Math.min(...boxes.map(box => box.y))))
    const right = Math.min(screen.width, Math.ceil(Math.max(...boxes.map(box => box.x + box.width))))
    const bottom = Math.min(screen.height, Math.ceil(Math.max(...boxes.map(box => box.y + box.height))))
    if (!boxes.length || right - left < 1 || bottom - top < 1) continue
    const shot = PNG.sync.read(await page.screenshot({ clip: { x: left, y: top, width: right - left, height: bottom - top }, scale: 'css' }))
    const { text: letters, ground } = text.above
    // The picture itself, under whatever half-clear ground lies on it, and the letters laid on that.
    const picture = (seen: number[]) => ground[3] > 0.999 ? seen
      : seen.map((value, c) => Math.min(255, Math.max(0, (value - ground[c] * ground[3]) / (1 - ground[3]))))
    const painted = (seen: number[]) => picture(seen).map((value, c) => letters[c] * letters[3] + value * (1 - letters[3]))
    const ratios: number[] = []
    const sum = [0, 0, 0]
    for (let y = 0; y < shot.height; y++) {
      for (let x = 0; x < shot.width; x++) {
        const [px, py] = [left + x + 0.5, top + y + 0.5]
        if (!boxes.some(box => px >= box.x && px <= box.x + box.width && py >= box.y && py <= box.y + box.height)) continue
        const i = (y * shot.width + x) * 4
        const seen = [shot.data[i], shot.data[i + 1], shot.data[i + 2]]
        ratios.push(contrast(painted(seen), seen))
        seen.forEach((value, c) => { sum[c] += value })
      }
    }
    if (!ratios.length) continue
    ratios.sort((a, b) => a - b)
    const mean = sum.map(value => value / ratios.length)
    text.color = hex(painted(mean))
    text.ground = hex(mean)
    text.ratio = ratios[Math.floor(ratios.length / 2)]
    text.weakest = ratios[Math.floor(ratios.length / 20)]
  }
  await page.evaluate(() => document.getElementById('contrast-no-letters').remove())
}
