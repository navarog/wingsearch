/**
 * A copy of the page's band as it stands above Birdle, for the puzzle that is drawn beside the
 * list's page while a finger drags that page away (PageSwipe, since December 2026).
 *
 * The shell draws one band, the same element above the list and above the puzzle, and the band
 * says which of the two the page is in three places of its markup: the room it keeps at its foot
 * above the puzzle, the door "Cards", which is the page's own on the list, and Birdle's door, which
 * is the page's own on Birdle (band.component.html, daily-link.component.html). The copy is the
 * band of the list's page with those three as the band has them above the puzzle. It is a picture
 * of the band for the time of a drag, in a layer that takes no press and is kept from a screen
 * reader: no part of the app is made a second time for it, so nothing in it listens or counts.
 * band-beside.spec.ts holds it to the band the shell draws above the puzzle, mark for mark.
 */
export function bandAbovePuzzle(band: Element): Element {
  const copy = band.cloneNode(true) as Element
  copy.querySelector('header.band')?.classList.add('ends')
  copy.querySelector('nav.doors > a.door')?.removeAttribute('aria-current')
  copy.querySelector('nav.doors app-daily-link > a')?.setAttribute('aria-current', 'page')
  return copy
}
