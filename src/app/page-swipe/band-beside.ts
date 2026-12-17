/**
 * A copy of the page's band as it stands above Birdle, for the puzzle that is drawn beside the
 * list's page while a finger drags that page away (PageSwipe, since December 2026).
 *
 * The shell draws one band, the same element above the list and above the puzzle, and the band
 * says which of the two the page is in three places of its markup: the room it keeps at its foot
 * above the puzzle, the door "Cards", which is the page's own on the list, and Birdle's door, which
 * is the page's own on Birdle (band.component.html, daily-link.component.html). The copy is the
 * band of the list's page with those three as the band has them above the puzzle.
 *
 * Above the list, in a window from 1024px wide, the band also says which form the page's head has
 * (HeadForm): by the two lines the form goes by, by its `data-head` and its `flies`, and, while
 * the head is thin, by keeping its name, and its bird and doors where the thin head has them, from
 * a key and from a screen reader. Above the puzzle the band is tall, whatever the head was above
 * the list, so the copy is: a copy of a band that stood thin would be a band without its name, its
 * bird and its doors for the time of the drag.
 *
 * It is a picture of the band for the time of a drag, in a layer that takes no press and is kept
 * from a screen reader: no part of the app is made a second time for it, so nothing in it listens
 * or counts. band-beside.spec.ts holds it to the band the shell draws above the puzzle, mark for
 * mark, from a band that stands tall and from one that stands thin.
 */
export function bandAbovePuzzle(band: Element): Element {
  const copy = band.cloneNode(true) as Element
  const header = copy.querySelector('header.band')
  header?.classList.add('ends')
  copy.querySelector('nav.doors > a.door')?.removeAttribute('aria-current')
  copy.querySelector('nav.doors app-daily-link > a')?.setAttribute('aria-current', 'page')
  // The head's form, as the band says it above the puzzle: tall, with no line to go by.
  header?.classList.remove('flies')
  header?.setAttribute('data-head', 'tall')
  copy.querySelectorAll('.head-line').forEach(line => line.remove())
  for (const part of Array.from(copy.querySelectorAll('a.home, .mid'))) {
    part.removeAttribute('inert')
    part.removeAttribute('aria-hidden')
  }
  return copy
}
