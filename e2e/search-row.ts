import { Page } from '@playwright/test'
import { expect, tiles, firstPage } from './fixtures'

// The search row and the six counts as a browser has laid them out, for search-row-counts.spec.ts
// and search-row-scrollbar.spec.ts. The search row holds the search field and stays at the window's
// top. The counts are the tiles of the first two groups of the filters' form: the three kinds of
// card side by side, and under them the three habitats side by side, each tile with its number of
// such cards as a small line under its word. They are drawn while the filters are open.

interface Box { left: number, right: number, top: number, bottom: number }

/** A count: a tile with its number, by the word under its picture. */
export interface Count extends Box {
  name: string
  /** The number as it is written, and how wide its letters are. */
  text: string
  numberWide: number
  /** How many px of its width something above it cuts off, or the window's edge does. */
  cut: number
  /** Whether the element at its middle is the count itself: whether a press there would be its own. */
  takesPress: boolean
}

export interface Row {
  /** The window's width, and the width the page is laid out in: less by a scrollbar that is drawn as part of the window. */
  window: number
  layout: number
  /** The search field with its edge, and how many px what the search row holds is wider than the row. */
  field: Box
  rowScrolls: number
  /** The button of the row under the search row that shows and hides the filters. */
  toggle: Box
  /** The six counts, in the order of the page, and the two rows of tiles they stand in: the kinds' and the habitats'. */
  counts: Count[]
  kindsRow: Box
  habitatsRow: Box
  /** The form's inside, and how many px what the filters hold is wider than the filters: what they would scroll sideways. */
  form: Box
  filtersScroll: number
  /** How much wider than its window the page is: what a visitor could scroll sideways. */
  sideways: number
  open: boolean
  /** Whether the filters stand beside the list (the list says so on its own element) or in its place. */
  beside: boolean
}

/** The button that shows and hides the filters. */
export const toggle = (page: Page) => page.locator('app-search .found .filters-toggle')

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
    const number = el.querySelector('.tile-n')
    const letters = document.createRange()
    letters.selectNodeContents(number)
    return {
      name: el.querySelector('.tile-name').textContent.trim(), text: number.textContent.trim(), ...box(el),
      numberWide: Math.round(letters.getBoundingClientRect().width * 100) / 100,
      cut: Math.round((b.width - Math.max(0, right - left)) * 100) / 100, takesPress: !!hit && el.contains(hit),
    }
  }
  const search = document.querySelector('app-search')
  const fieldRow = search.querySelector('.fieldrow')
  const button = search.querySelector('.found .filters-toggle')
  const filters = search.querySelector('aside.filters')
  return {
    window: innerWidth, layout,
    field: box(search.querySelector('.fieldrow .perch')),
    rowScrolls: fieldRow.scrollWidth - fieldRow.clientWidth,
    toggle: box(button),
    counts: Array.from(search.querySelectorAll('aside.filters button.tile.stats-entry')).map(count),
    kindsRow: box(search.querySelector('aside.filters section[aria-labelledby="fg-kind"] .tiles')),
    habitatsRow: box(search.querySelector('aside.filters section[aria-labelledby="fg-habitat"] .tiles')),
    form: box(search.querySelector('aside.filters .filters-form')),
    filtersScroll: filters.scrollWidth - filters.clientWidth,
    sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    open: button.getAttribute('aria-expanded') === 'true',
    beside: document.querySelector('app-display').classList.contains('beside-filters'),
  }
})

const px = (n: number) => `${Math.round(n * 100) / 100}px`

/**
 * What is wrong with the search row and with the counts, in sentences; none where they are as they
 * have to be. The search row is looked at always, and the counts while the filters are open: they
 * are in the page while the filters are closed too, and not drawn then.
 */
export function faults(now: Row): string[] {
  const found: string[] = []
  if (now.field.left < 0 || now.field.right > now.layout) found.push('the search field reaches out of the window')
  if (now.rowScrolls > 0) found.push(`what the search row holds is ${now.rowScrolls}px wider than the row`)
  if (now.counts.length !== 6) found.push(`the head of the filters has ${now.counts.length} counts`)
  if (now.open) {
    const [kinds, habitats] = [now.counts.slice(0, 3), now.counts.slice(3)]
    const inRow = (count: Count, tiles: Box) => count.top >= tiles.top - 0.5 && count.bottom <= tiles.bottom + 0.5
    for (const count of now.counts) {
      if (count.cut > 0) found.push(`${px(count.cut)} of "${count.name}" are cut off`)
      if (count.left < now.form.left - 0.5 || count.right > now.form.right + 0.5) found.push(`"${count.name}" lies outside the form`)
      if (!inRow(count, kinds.includes(count) ? now.kindsRow : now.habitatsRow)) found.push(`"${count.name}" lies outside the row of its group's tiles`)
      if (count.numberWide > count.right - count.left) found.push(`the number of "${count.name}" is ${px(count.numberWide)} wide, wider than its tile`)
      if (!count.takesPress) found.push(`a press at the middle of "${count.name}" would not be its own`)
    }
    // Two rows of three: the kinds side by side at one height, and under them the habitats side by side at one height.
    const middle = (count: Count) => (count.top + count.bottom) / 2
    for (const [three, what] of [[kinds, 'kinds of card'], [habitats, 'habitats']] as const) {
      if (three.some(count => Math.abs(middle(count) - middle(three[0])) > 1)) found.push(`the three ${what} are not at one height`)
      for (let i = 1; i < three.length; i++)
        if (three[i].left < three[i - 1].right) found.push(`"${three[i].name}" lies over "${three[i - 1].name}"`)
    }
    if (now.habitatsRow.top < now.kindsRow.bottom - 0.5) found.push('the habitats lie over the kinds of card')
    if (now.filtersScroll > 0) found.push(`what the filters hold is ${now.filtersScroll}px wider than the filters`)
  }
  if (now.sideways > 0) found.push(`the page is ${now.sideways}px wider than its window`)
  return found
}

/**
 * Puts into each count the widest number it can show, and says which they are. A count shows a
 * whole number from nothing to its number of the whole list, and a face need not draw every
 * figure equally wide: 20 can be wider than 61. The page has to show the whole list.
 */
export const widestNumbers = (page: Page): Promise<string[]> => page.evaluate(() => {
  const texts: string[] = []
  for (const number of Array.from(document.querySelectorAll('app-search aside.filters button.tile.stats-entry .tile-n'))) {
    const most = Number(number.textContent.trim())
    const style = getComputedStyle(number)
    const pen = document.createElement('canvas').getContext('2d')
    pen.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
    let widest = String(most)
    for (let n = 0; n <= most; n++) if (pen.measureText(String(n)).width > pen.measureText(widest).width) widest = String(n)
    number.textContent = widest
    texts.push(widest)
  }
  return texts
})
