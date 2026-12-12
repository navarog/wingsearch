import type { Page } from '@playwright/test'

// How the part about the bird stands inside the site's page: a look that the tests of the part
// (bird-side.spec.ts) and of the part in a language's translation (bird-texts.spec.ts) share.

/**
 * What is wrong with the part as it stands inside the site's page: the page scrolls sideways,
 * something reaches past the sheet, or a text is cut by the box it stands in.
 */
export const layoutFaults = (page: Page) => page.evaluate(() => {
  const wrong: string[] = []
  const part = document.querySelector<HTMLElement>('app-bird-side')
  const scroller = document.querySelector('.card-page')
  // The page's own sheet, by its element: the button to a language's workbook has the class too, and in a
  // language with a machine's text one stands in the footer, before the card's page in the document.
  const sheet = document.querySelector('.card-page article.sheet')
  const pad = parseFloat(getComputedStyle(sheet).paddingLeft)
  const inside = { left: sheet.getBoundingClientRect().left + pad - 0.5, right: sheet.getBoundingClientRect().right - pad + 0.5 }
  const words = (el: Element) => (el.getAttribute('aria-label') ?? el.textContent).trim().slice(0, 40)
  const name = (el: Element) => `${el.localName}.${el.getAttribute('class') ?? ''} “${words(el)}”`
  if (scroller.scrollWidth > scroller.clientWidth) wrong.push(`the page scrolls sideways: ${scroller.scrollWidth}px in ${scroller.clientWidth}px`)
  if (document.documentElement.scrollWidth > window.innerWidth) wrong.push('the window scrolls sideways')
  for (const el of Array.from(part.querySelectorAll<HTMLElement>('*'))) {
    if (el.closest('app-bird-side [popover], svg') && !el.matches('svg')) continue
    if (!el.getClientRects().length) continue
    const box = el.getBoundingClientRect()
    if (box.left < inside.left || box.right > inside.right) wrong.push(`${name(el)} reaches past the sheet`)
    const style = getComputedStyle(el)
    if (el.matches('svg') || style.display === 'inline') continue
    // A box that hides what does not fit, or scrolls it, holds more than it shows.
    if (style.overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 1)
      wrong.push(`${name(el)} is cut at its side: ${el.scrollWidth}px in ${el.clientWidth}px`)
    if (style.overflowY !== 'visible' && el.scrollHeight > el.clientHeight + 1)
      wrong.push(`${name(el)} is cut at its foot: ${el.scrollHeight}px in ${el.clientHeight}px`)
  }
  // A word that is wider than its line reaches out of it without making the page wider where its box is cut further up.
  const texts = document.createTreeWalker(part, NodeFilter.SHOW_TEXT)
  const range = document.createRange()
  for (let node = texts.nextNode(); node; node = texts.nextNode()) {
    if (!node.textContent.trim() || node.parentElement.closest('app-bird-side [popover], svg')) continue
    range.selectNodeContents(node)
    for (const line of Array.from(range.getClientRects()))
      if (line.width > 0 && (line.left < inside.left - 0.5 || line.right > inside.right + 0.5))
        wrong.push(`the text “${node.textContent.trim().slice(0, 40)}” reaches past the sheet`)
  }
  return [...new Set(wrong)]
})
