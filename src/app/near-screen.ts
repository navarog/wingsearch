import { Injectable } from '@angular/core'

/**
 * How far from the window a card of the list may be when it asks for its bird's picture: the
 * window's own height, above and below. So the picture of a card that is scrolled to is on its way
 * before the card is in sight, and a card far down the list asks for nothing.
 */
export const NEAR_THE_SCREEN = '100% 0px'

/**
 * Tells a card of the list when it comes near the screen.
 *
 * The list draws eighteen cards at a time, and on a phone, where they stand one or two to a row,
 * the last of them is many screens down. Each card painted its bird as soon as it was drawn, so a
 * first visit asked for all eighteen pictures at once, whatever part of the list was in sight. A
 * silhouette is a small file. A historical plate, which a card shows where the site has one, is
 * about twenty times as large, so a card of the list waits for its picture until it is near.
 *
 * One observer for every card: a list can hold some eight hundred of them.
 *
 * The observer speaks a frame or more after a card is drawn. A card that is near already when it
 * is drawn, as the cards of the first screen are, does not wait for that: the service once looks
 * where the new cards stand, when they are all in the page, and tells those that are near in the
 * turn they were drawn in. So the first screen's pictures are asked for when they always were,
 * with the rest of what the page draws, and only a card that is far is left to the observer.
 */
@Injectable({ providedIn: 'root' })
export class NearScreen {
  private readonly waiting = new Map<Element, () => void>()
  /** The cards that were drawn in this turn and have not been looked at yet. */
  private fresh: Element[] = []
  private observer: IntersectionObserver | null = null

  constructor() {
    // Paper has no screen to be near: a list that is printed has every bird it holds.
    if (typeof window !== 'undefined')
      window.addEventListener('beforeprint', () => [...this.waiting.keys()].forEach(element => this.arrive(element)))
  }

  /**
   * Calls `near` once, when `element` is within a window's height of the window, and at once in a
   * browser that cannot say. Returns what ends the wait, for an element that goes before it was near.
   */
  watch(element: Element, near: () => void): () => void {
    if (typeof IntersectionObserver === 'undefined') {
      near()
      return () => {}
    }
    this.observer ??= new IntersectionObserver(entries => {
      for (const entry of entries)
        if (entry.isIntersecting) this.arrive(entry.target)
    }, { rootMargin: NEAR_THE_SCREEN })
    this.waiting.set(element, near)
    // A list draws its cards many at a time: one look for all of them, once this turn has drawn them.
    if (this.fresh.push(element) === 1) queueMicrotask(() => this.look())
    return () => this.forget(element)
  }

  /**
   * Where the cards of this turn stand, read once for all of them. A card within a window's height
   * of the window is told now; any other, and one that has no place in the page yet, is the observer's.
   */
  private look() {
    const height = window.innerHeight
    const boxes = this.fresh.splice(0).filter(element => this.waiting.has(element))
      .map(element => [element, element.getBoundingClientRect()] as const)
    for (const [element, box] of boxes) {
      if ((box.width > 0 || box.height > 0) && box.bottom > -height && box.top < 2 * height) this.arrive(element)
      else this.observer.observe(element)
    }
  }

  private arrive(element: Element) {
    const near = this.waiting.get(element)
    this.forget(element)
    near?.()
  }

  private forget(element: Element) {
    if (this.waiting.delete(element))
      this.observer?.unobserve(element)
  }
}
