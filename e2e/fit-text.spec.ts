import { Page } from '@playwright/test'
import { test, expect, searchBox, tiles } from './fixtures'

// FitTextDirective (src/app/fittext.directive.ts) on the bonus cards' detail dialog. The size a
// fitted text gets must not depend on when the card was drawn: the same card at the same window
// size has to come out the same on a first visit (the web fonts arrive after the card), after a
// reload (they come from the cache) and when it is opened from the grid (they are already loaded).
// It used to be 7px in some of those and the stylesheet's size in others.
//
// Each card is checked three ways once its fonts are in: every fitted text is the same size in all
// three openings; the explanation and the percentage are at least FLOOR; no line of text sits outside
// its own box or outside the card; and a text the fit shrank would not have fitted two pixels larger.

const CARDS = [
  { id: 1031, search: 'Caprimulgiform', why: 'the longest explanation, and the longest name' },
  { id: 1023, search: 'Photographer', why: 'the longest explanation with a percentage' },
  { id: 1010, search: 'Ecologist', why: 'the shortest explanation' },
  { id: 1000, search: 'Anatomist', why: 'Anatomist' },
  { id: 1041, search: 'Forest Population', why: 'three scoring lines, the least room left for the percentage' },
]

// The directive gives up at its minimum of 7px, which is what every one of these showed when the
// fit failed. Fitted properly, the smallest of them is the longest explanation on a phone at 11px
// (measured, 390x844), so 10px tells the two apart with a pixel to spare.
const FLOOR = 10

// The one exception, and the reason 1041 is here. Its three scoring lines leave 8px of card under
// the explanation on a phone, so the percentage has to be 7px there to stay on the card; at its
// stylesheet size it used to run off the bottom edge whenever the fit had not gone wrong.
const SQUEEZED = { id: 1041, project: 'phone', name: 'percentage' }

const FITTED = '.title, .condition, .explanation, .percentage'

// The card in the dialog, not the other bonus cards in the carousel under it.
const dialogCard = (page: Page) => page.locator('.card-detail-panel .card-content > app-bonus-card')

interface Fitted { name: string, fontSize: number }

/** Font size of every fitted text in the dialog's card, once fonts and fitting have settled. */
async function settledSizes(page: Page): Promise<Fitted[]> {
  await expect(dialogCard(page)).toBeVisible()
  let last = ''
  for (let i = 0; i < 20; i++) {
    const sizes = await dialogCard(page).evaluate(async (card, selector) => {
      await document.fonts.ready
      // Fitting runs in an animation frame after whatever triggered it; two frames is after it.
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const fonts = [...card.querySelectorAll<HTMLElement>(selector)].map(el => {
        const style = getComputedStyle(el)
        return { name: el.className.split(' ')[0], fontSize: parseFloat(style.fontSize),
          // Whatever face the stylesheet names first has to have arrived: the fault only shows with
          // it. Only the first: a fallback face is not fetched while the first covers every glyph.
          loaded: document.fonts.check(`${style.fontStyle} ${style.fontWeight} 16px ${style.fontFamily.split(',')[0]}`) }
      })
      const animating = card.closest('.cdk-overlay-container').getAnimations({ subtree: true }).length > 0
      return { fonts, animating }
    }, FITTED)
    const now = JSON.stringify(sizes.fonts)
    if (!sizes.animating && sizes.fonts.every(f => f.loaded) && now === last) {
      return sizes.fonts.map(({ name, fontSize }) => ({ name, fontSize }))
    }
    last = now
    await page.waitForTimeout(100)
  }
  throw new Error(`the card's text sizes did not settle: ${last}`)
}

/**
 * Lines of text that are not inside their element's box or the card's, compared as rectangles.
 * A text rectangle runs from the font's ascent to its descent, which in these fonts is taller
 * than the line it is set in; the line box is that rectangle less the half-leading on each side.
 *
 * With `larger`, it instead lists the fitted texts the fit shrank that would still have had every
 * line inside the box at two pixels more -- the same rectangles, not the directive's own measure.
 * Two, not one, because of the pixel of slack below: a line that overflows by less than that
 * passes here, and the directive, which compares heights exactly, rightly refuses it (Anatomist's
 * three lines at 18px need 57px of a 56.16px box).
 */
const lineCheck = (page: Page, larger = false) => dialogCard(page).evaluate((card, [selector, larger]) => {
  const cardBox = card.querySelector('.content-wrapper').getBoundingClientRect()
  const within = (inner: { top: number, bottom: number, left: number, right: number }, outer: DOMRect, slack: number) =>
    inner.top >= outer.top - slack && inner.bottom <= outer.bottom + slack
    && inner.left >= outer.left - slack && inner.right <= outer.right + slack
  const misplaced = (el: HTMLElement, name: string) => {
    const problems: string[] = []
    const border = el.getBoundingClientRect()
    if (!within(border, cardBox, 0.5)) problems.push(`${name}: its box is outside the card`)
    // Lines belong inside the content box: the title's padding and double border are not room.
    const style = getComputedStyle(el)
    const px = (property: string) => parseFloat(style.getPropertyValue(property))
    const box = new DOMRect(border.left + px('border-left-width') + px('padding-left'),
      border.top + px('border-top-width') + px('padding-top'),
      el.clientWidth - px('padding-left') - px('padding-right'),
      el.clientHeight - px('padding-top') - px('padding-bottom'))
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent.trim()) continue
      const lineHeight = parseFloat(getComputedStyle(node.parentElement).lineHeight)
      const range = document.createRange()
      range.selectNodeContents(node)
      for (const rect of range.getClientRects()) {
        const halfLeading = Math.max(0, (rect.height - lineHeight) / 2)
        const line = { top: rect.top + halfLeading, bottom: rect.bottom - halfLeading, left: rect.left, right: rect.right }
        // A pixel of slack, because the half-leading is not split evenly: Chrome rounds the
        // ascent and descent separately (measured: 5.0px above a Jost line and 3.8px below).
        // Text that does not fit is a whole line out.
        if (!within(line, box, 1)) problems.push(`${name}: "${node.textContent.trim().slice(0, 30)}" outside its box`)
      }
    }
    return problems
  }
  const out: string[] = []
  for (const el of card.querySelectorAll<HTMLElement>(selector as string)) {
    const name = el.className.split(' ')[0]
    if (!larger) {
      out.push(...misplaced(el, name))
      continue
    }
    if (!el.style.fontSize) continue // at the stylesheet's own size: nothing was shrunk
    const [fontSize, lineHeight] = [el.style.fontSize, el.style.lineHeight]
    const size = parseFloat(fontSize) + 2
    el.style.fontSize = size + 'px'
    el.style.lineHeight = (size + 1) + 'px'
    const fitsLarger = misplaced(el, name).length === 0
    el.style.fontSize = fontSize
    el.style.lineHeight = lineHeight
    if (fitsLarger) out.push(`${name} at ${fontSize} would fit at ${size}px`)
  }
  return out
}, [FITTED, larger] as const)

for (const card of CARDS) {
  test(`bonus card ${card.id}, ${card.why}: its text is the same size however it was opened`, async ({ page }, testInfo) => {
    // A first visit: the fonts are fetched while the card is already on screen.
    await page.goto(`card/${card.id}`)
    const fresh = await settledSizes(page)
    expect(await lineCheck(page), 'text outside its box, first visit').toEqual([])
    expect(await lineCheck(page, true), 'text shrunk further than it needed').toEqual([])

    // A reload: the fonts come from the cache, typically before the card is drawn.
    await page.reload()
    const reloaded = await settledSizes(page)
    expect(await lineCheck(page), 'text outside its box, after a reload').toEqual([])

    // From the grid: the fonts have been loaded for a while when the card opens.
    await page.goto('./')
    await page.evaluate(() => document.fonts.ready)
    await searchBox(page).fill(card.search)
    const tile = tiles(page).filter({ has: page.locator('app-bonus-card') }).first()
    await tile.click()
    await expect(page).toHaveURL(new RegExp(`/wingsearch/card/${card.id}$`))
    const fromGrid = await settledSizes(page)
    expect(await lineCheck(page), 'text outside its box, opened from the grid').toEqual([])

    expect(reloaded, 'after a reload, against a first visit').toEqual(fresh)
    expect(fromGrid, 'opened from the grid, against a first visit').toEqual(fresh)
    for (const { name, fontSize } of fresh) {
      const squeezed = card.id === SQUEEZED.id && testInfo.project.name === SQUEEZED.project && name === SQUEEZED.name
      if ((name === 'explanation' || name === 'percentage') && !squeezed) {
        expect(fontSize, `${name} at ${fontSize}px`).toBeGreaterThanOrEqual(FLOOR)
      }
    }
  })
}
