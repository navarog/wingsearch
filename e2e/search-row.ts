import { Page } from '@playwright/test'
import { expect, tiles, firstPage } from './fixtures'

// The search row and the six counts as a browser has laid them out, for search-row-counts.spec.ts
// and search-row-scrollbar.spec.ts. The search row holds the search field and stays at the window's
// top. The counts are one row at the head of the filters' form: the three kinds of card, and at the
// row's end the three habitats, one under the other. They are drawn while the filters are open.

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
  /** The search field with its edge, and how many px what the search row holds is wider than the row. */
  field: Box
  rowScrolls: number
  /** The button of the row under the search row that shows and hides the filters. */
  toggle: Box
  /** The six counts, in the order of the page, and the row of the form they stand in. */
  counts: Count[]
  countsRow: Box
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
    return {
      name: el.querySelector('img').getAttribute('alt'), text: el.textContent.trim(), ...box(el),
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
    counts: Array.from(search.querySelectorAll('aside.filters .counts-row .stats-entry')).map(count),
    countsRow: box(search.querySelector('aside.filters .counts-row')),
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
    for (const count of now.counts) {
      if (count.cut > 0) found.push(`${px(count.cut)} of "${count.name}" are cut off`)
      if (count.left < now.form.left - 0.5 || count.right > now.form.right + 0.5) found.push(`"${count.name}" lies outside the form`)
      if (count.top < now.countsRow.top - 0.5 || count.bottom > now.countsRow.bottom + 0.5) found.push(`"${count.name}" lies outside the row of the counts`)
      if (!count.takesPress) found.push(`a press at the middle of "${count.name}" would not be its own`)
    }
    // One row: the three kinds side by side at one height, and after them the habitats, one under the other.
    const middle = (count: Count) => (count.top + count.bottom) / 2
    if (kinds.some(count => Math.abs(middle(count) - middle(kinds[0])) > 1)) found.push('the three kinds of card are not at one height')
    for (let i = 1; i < kinds.length; i++)
      if (kinds[i].left < kinds[i - 1].right) found.push(`"${kinds[i].name}" lies over "${kinds[i - 1].name}"`)
    for (const habitat of habitats)
      if (kinds.length && habitat.left < kinds[kinds.length - 1].right) found.push(`"${habitat.name}" lies over the kinds of card`)
    for (let i = 1; i < habitats.length; i++)
      if (habitats[i].top < habitats[i - 1].bottom - 0.5) found.push(`"${habitats[i].name}" lies over "${habitats[i - 1].name}"`)
    if (now.filtersScroll > 0) found.push(`what the filters hold is ${now.filtersScroll}px wider than the filters`)
  }
  if (now.sideways > 0) found.push(`the page is ${now.sideways}px wider than its window`)
  return found
}

/**
 * Puts into each count the widest number it can show, and says which they are. A count shows a
 * whole number from nothing to its number of the whole list, and its face does not draw every
 * figure equally wide: 20 is wider than 61. The page has to show the whole list.
 */
export const widestNumbers = (page: Page): Promise<string[]> => page.evaluate(() => {
  const texts: string[] = []
  for (const el of Array.from(document.querySelectorAll('app-search aside.filters .counts-row .stats-entry'))) {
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
