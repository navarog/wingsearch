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
  // The part stands in the page's container "Bird": inside the container's edge and the room it keeps at its sides.
  const sheet = part.closest('.sheet > .box')
  const pad = parseFloat(getComputedStyle(sheet).paddingLeft) + parseFloat(getComputedStyle(sheet).borderLeftWidth)
  const inside = { left: sheet.getBoundingClientRect().left + pad - 0.5, right: sheet.getBoundingClientRect().right - pad + 0.5 }
  // On a bird that has a map of recorded sightings too, the frame of its two maps has an arrow at either side from
  // 761px. The arrows stand in the room the container keeps at its sides, so that a view is as wide with them as
  // without: an arrow and its sign are held to the container itself, and everything else to what is inside that room.
  const sheetItself = { left: sheet.getBoundingClientRect().left - 0.5, right: sheet.getBoundingClientRect().right + 0.5 }
  const room = (el: Element) => el.closest('.map-frame .mf-arrow') ? sheetItself : inside
  const words = (el: Element) => (el.getAttribute('aria-label') ?? el.textContent).trim().slice(0, 40)
  const name = (el: Element) => `${el.localName}.${el.getAttribute('class') ?? ''} “${words(el)}”`
  if (scroller.scrollWidth > scroller.clientWidth) wrong.push(`the page scrolls sideways: ${scroller.scrollWidth}px in ${scroller.clientWidth}px`)
  if (document.documentElement.scrollWidth > window.innerWidth) wrong.push('the window scrolls sideways')
  for (const el of Array.from(part.querySelectorAll<HTMLElement>('*'))) {
    if (el.closest('app-bird-side [popover], svg') && !el.matches('svg')) continue
    if (!el.getClientRects().length) continue
    const box = el.getBoundingClientRect()
    if (box.left < room(el).left || box.right > room(el).right) wrong.push(`${name(el)} reaches past the sheet`)
    const style = getComputedStyle(el)
    if (el.matches('svg') || style.display === 'inline') continue
    // The frame's line for a screen reader, which says the view that is on, is drawn in one pixel on purpose.
    if (el.matches('.map-frame .mf-said')) continue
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
      if (line.width > 0 && (line.left < room(node.parentElement).left - 0.5 || line.right > room(node.parentElement).right + 0.5))
        wrong.push(`the text “${node.textContent.trim().slice(0, 40)}” reaches past the sheet`)
  }
  return [...new Set(wrong)]
})
