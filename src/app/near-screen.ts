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
 */
@Injectable({ providedIn: 'root' })
export class NearScreen {
  private readonly waiting = new Map<Element, () => void>()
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
    this.observer.observe(element)
    return () => this.forget(element)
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
