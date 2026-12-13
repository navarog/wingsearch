import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Page } from '@playwright/test'
import { expect } from './fixtures'

// A card's page that is open goes on to another card without being loaded again: a ruling's link,
// Back and Forward do that, and the page is then the same page with another card in it. A test
// that asks many cards the same question loads its first card from the card's address and takes
// this road to every next one, as every-card.spec.ts does for every card of the site. A card
// reached that way costs a fraction of a load, so a test stays short however long its list is.
// A window that is made wider or narrower lays the open page out anew in the same way.
//
// What such a test measures has to be the same on either road, and that is measured before a test
// takes this one. For the credit under a page's plate it was (7 Dec 2026): the room the page holds
// for it, the credit's height and its width were read on a page loaded from the card's address, on
// that page in a window made another size, and on a page that had gone on to the card from another
// card, for the longest credits in every language in both of the plate's columns, for the credits
// that name an upscaler, and, with the place of every part of the sheet, before the credit has come
// and after it, for every bird that has the part about the bird and a plate, in every language at
// 320px and in English at every width the tests open. No number differed.
// Since a page waits for its credit (13 Dec 2026) a page that is shown with its credit holds no
// room where something follows its plate, on either road, and only a page that was shown before its
// credit came holds one. A test that holds a credit to that room reads it with credit-room.ts,
// from the stylesheet's rule for such a page, which is the same on either road.
//
// For the texts of the part about the bird it was (11 Dec 2026): every marked text of the part, with
// what its element says of its language, was read for every bird that has the part, in a made-up
// language with a line for every text that can have one, on a page loaded from the card's address and
// on a page that had gone on to the card from another card, and each reading was held to what the
// builder's reader finds on the bird's page (bird-texts.spec.ts). No text differed on either road.

/** Where each plate's scan is from: the address is a plate's own, so the link under a page's plate says whose credit that is. */
const PLATES: Record<string, { page: string }> =
  JSON.parse(readFileSync(join(__dirname, '..', 'src/assets/data/plates.json'), 'utf8')).plates

export interface Shown {
  /** The card has a historical plate, which its page shows to every visitor: the credit under the page's plate is waited for as well. */
  plate?: boolean
}

/**
 * Waits until the open page is the page of card `id`, whole and standing still, whether it was
 * loaded from the card's address or has gone on to the card from another: the address names the
 * card, one page is open (a hummingbird's page takes the place of a bird's, and the other way
 * round), the card drawn in it is this card (its picture is named by the id), the page shows what
 * it holds, the species links have come, with `plate` the credit under the plate is this plate's
 * own, and the page has opened to its size. Then the fonts, and two frames for what is fitted to them.
 * It waits in the page, a frame at a time, so a card that is there costs one question.
 */
export async function shows(page: Page, id: number, { plate = false }: Shown = {}) {
  const missing = await page.evaluate(async ({ id, link }) => {
    const frame = () => new Promise(done => requestAnimationFrame(done))
    const missing = () => {
      if (!location.pathname.endsWith(`/card/${id}`)) return `the address is ${location.pathname}`
      const pages = document.querySelectorAll('.card-page')
      if (pages.length !== 1) return `${pages.length} pages are open`
      const paper = pages[0].querySelector('.sheet')
      const art = paper?.querySelector<HTMLElement>('.card-content .content-wrapper')
      if (!art || !new RegExp(`/${id}\\.webp`).test(art.style.backgroundImage)) return 'the card drawn in the page is not this card'
      if (pages[0].classList.contains('arriving')) return 'the page still holds back what it has'
      if (paper.querySelector('.rail.links-pending')) return 'the species links have not come'
      if (link && paper.querySelector('app-page-plate figcaption .source a')?.getAttribute('href') !== link)
        return 'the credit under the plate is not this plate\'s'
      const surface = document.querySelector('.card-page-panel .mat-mdc-dialog-surface')
      const atRest = surface && ['none', 'matrix(1, 0, 0, 1, 0, 0)'].includes(getComputedStyle(surface).transform)
      return atRest ? '' : 'the page is still opening'
    }
    const since = performance.now()
    while (missing() && performance.now() - since < 15_000) await frame()
    await document.fonts.ready
    await frame()
    await frame()
    return missing()
  }, { id, link: plate ? PLATES[id].page : '' })
  expect(missing, `what the open page lacks to be the page of card ${id}`).toBe('')
}

/** Moves the open page to card `id` the way Back and Forward do, and waits until it is that card's page (`shows`). */
export async function goOnTo(page: Page, id: number, shown: Shown = {}) {
  await page.evaluate(id => {
    history.pushState(null, '', new URL(`card/${id}`, document.baseURI).pathname)
    dispatchEvent(new PopStateEvent('popstate', { state: null }))
  }, id)
  await shows(page, id, shown)
}

/**
 * Makes the window another size and waits two frames, in which the open page fits what follows
 * its width (the card's texts, the line of species links).
 */
export async function resizeTo(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height })
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
}
