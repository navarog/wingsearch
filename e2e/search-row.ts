import { Page } from '@playwright/test'
import { expect, tiles, firstPage } from './fixtures'

// The search row as a browser has laid it out, for search-row-counts.spec.ts and
// search-row-scrollbar.spec.ts: where the search field, the six counts and the arrow lie, and what
// is wrong with a count's place. The row is the header of the filter panel.

interface Box { left: number, right: number, top: number, bottom: number }

/** A count: the number with its picture, by its picture's name. */
export interface Count extends Box {
  name: string
  text: string
  /** How many px of its width something above it cuts off, or the window's edge does. */
  cut: number
  /** Whether the element at its middle is the count itself: whether a press there would be its own. */
  takesPress: boolean
}

export interface Row {
  /** The window's width, and the width the page is laid out in: less by a scrollbar that is drawn as part of the window. */
  window: number
  layout: number
  field: Box
  /** The arrow as it is drawn. Its box is 8px wide, and the drawing reaches past the box on either side (`arrowReach`). */
  arrow: Box
  arrowReach: number
  /** The counts in the row, and the counts inside the panel, which are drawn while the filters are open. */
  inRow: Count[]
  inPanel: Count[]
  /** The panel's body, where the counts stand in a narrow window. */
  body: Box
  /** How much wider than its window the page is: what a visitor could scroll sideways. */
  sideways: number
  open: boolean
}

export const header = (page: Page) => page.locator('mat-expansion-panel-header')

/** The list as a visitor who has answered the cookie question gets it, with its fonts. */
export async function start(page: Page) {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await page.evaluate(() => document.fonts.ready)
}

/** The window made `width` px wide, and the page drawn again for it. */
export async function widen(page: Page, width: number, height = 800) {
  await page.setViewportSize({ width, height })
  await expect.poll(() => page.evaluate(() => innerWidth)).toBe(width)
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
}

export const row = (page: Page): Promise<Row> => page.evaluate(() => {
  const box = (el: Element) => { const b = el.getBoundingClientRect(); return { left: b.left, right: b.right, top: b.top, bottom: b.bottom } }
  const head = document.querySelector('mat-expansion-panel-header')
  const arrow = head.querySelector('.mat-expansion-indicator')
  // The arrow is drawn by a square piece that is turned an eighth of a turn, so its drawing is
  // wider than the box of the element that holds it.
  const piece = getComputedStyle(arrow, '::after')
  const px = (name: string) => parseFloat(piece.getPropertyValue(name)) || 0
  const turned = new DOMMatrixReadOnly(piece.transform === 'none' ? undefined : piece.transform)
  const wide = px('width') + px('padding-left') + px('padding-right') + px('border-left-width') + px('border-right-width')
  const high = px('height') + px('padding-top') + px('padding-bottom') + px('border-top-width') + px('border-bottom-width')
  const arrowReach = Math.max(0, (Math.abs(turned.a) * wide + Math.abs(turned.c) * high - arrow.getBoundingClientRect().width) / 2)
  const layout = document.documentElement.clientWidth
  const count = (el: Element) => {
    const b = el.getBoundingClientRect()
    let left = b.left, right = Math.min(b.right, layout)
    for (let up = el.parentElement; up && up !== document.documentElement; up = up.parentElement) {
      if (getComputedStyle(up).overflowX === 'visible') continue
      const u = up.getBoundingClientRect()
      left = Math.max(left, u.left)
      right = Math.min(right, u.right)
    }
    const x = b.left + b.width / 2, y = b.top + b.height / 2
    const hit = x >= 0 && x < layout && y >= 0 && y < innerHeight ? document.elementFromPoint(x, y) : null
    return {
      name: el.querySelector('img').getAttribute('alt'), text: el.textContent.trim(), ...box(el),
      cut: Math.round((b.width - Math.max(0, right - left)) * 100) / 100, takesPress: !!hit && el.contains(hit),
    }
  }
  return {
    window: innerWidth, layout,
    field: box(head.querySelector('mat-panel-title > mat-form-field')),
    arrow: box(arrow), arrowReach,
    inRow: Array.from(head.querySelectorAll('.stats-entry')).map(count),
    inPanel: Array.from(document.querySelectorAll('.mat-expansion-panel-body .stats-entry')).map(count),
    body: box(document.querySelector('.mat-expansion-panel-body')),
    sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    open: head.getAttribute('aria-expanded') === 'true',
  }
})

const px = (n: number) => `${Math.round(n * 100) / 100}px`

/**
 * What is wrong with the row, in sentences; none where the row is as it has to be. The counts in the
 * row are looked at always, and the counts inside the panel while the filters are open.
 */
export function faults(now: Row): string[] {
  const found: string[] = []
  if (now.inRow.length + now.inPanel.length !== 6) found.push(`the page has ${now.inRow.length} counts in the row and ${now.inPanel.length} in the panel`)
  if (now.inRow.length && now.inPanel.length) found.push('the counts stand in the row and in the panel at once')
  const drawnFrom = now.arrow.left - now.arrowReach
  for (const count of now.inRow) {
    if (count.cut > 0) found.push(`${px(count.cut)} of "${count.name}" are cut off`)
    if (count.right > drawnFrom)
      found.push(`"${count.name}" reaches ${px(count.right - drawnFrom)} under the arrow`)
    if (count.left < now.field.right) found.push(`"${count.name}" lies ${px(now.field.right - count.left)} over the search field`)
    if (!count.takesPress) found.push(`a press at the middle of "${count.name}" would not be its own`)
  }
  if (now.open) for (const count of now.inPanel) {
    if (count.cut > 0) found.push(`${px(count.cut)} of "${count.name}" are cut off, in the panel`)
    if (count.left < now.body.left || count.right > now.body.right) found.push(`"${count.name}" lies outside the panel`)
    if (!count.takesPress) found.push(`a press at the middle of "${count.name}" would not be its own, in the panel`)
  }
  if (now.sideways > 0) found.push(`the page is ${now.sideways}px wider than its window`)
  return found
}

/**
 * Puts into each count of the row the widest number it can show, and says which they are. A count
 * shows a whole number from nothing to its number of the whole list, and its face does not draw
 * every figure equally wide: 20 is wider than 61. The page has to show the whole list.
 */
export const widestNumbers = (page: Page): Promise<string[]> => page.evaluate(() => {
  const texts: string[] = []
  for (const el of Array.from(document.querySelectorAll('mat-expansion-panel-header .stats-entry'))) {
    const number = Array.from(el.childNodes).find(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim())
    const most = Number(number.textContent.trim())
    const style = getComputedStyle(el)
    const pen = document.createElement('canvas').getContext('2d')
    pen.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
    let widest = String(most)
    for (let n = 0; n <= most; n++) if (pen.measureText(String(n)).width > pen.measureText(widest).width) widest = String(n)
    number.textContent = ` ${widest} `
    texts.push(widest)
  }
  return texts
})
