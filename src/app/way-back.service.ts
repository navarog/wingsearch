import { Location } from '@angular/common'
import { Injectable, inject } from '@angular/core'
import { NavigationCancel, NavigationEnd, NavigationError, NavigationSkipped, Router } from '@angular/router'
import { filter } from 'rxjs/operators'
import { ownHistory } from './browser-history'

/**
 * How long a step back may go unheard before the card is left for the list instead, in
 * milliseconds. A browser that has nothing behind the entry after all (it keeps a limited number of
 * entries, and a visitor can clear them) goes nowhere and says nothing.
 */
export const NOWHERE_AFTER = 1000

/**
 * Whether a press or a key is a wish of its own to leave a card. The second and later presses of a
 * multiple press and the repeats of an Escape that is held down are the wish the first one was, and
 * by the time they come the first may have led to the card before, which has its cross in the same
 * place: counted, they went one step further than was asked.
 *
 * Enter and Space on a cross come here as clicks, which do not say what key they came from. Space
 * makes one click, when it is let go; a browser makes one at every repeat of Enter, and the two
 * crosses have those cancelled (`enterPressesOnce()`).
 */
export const ownWish = (by?: Event) => !(by instanceof MouseEvent && by.detail > 1 || by instanceof KeyboardEvent && by.repeat)

/**
 * Where a card leads when the visitor closes it: back to where they came from.
 *
 * A card is open exactly while the address names it, and only the address closes it
 * (`DisplayComponent`). So the cross of a card, Escape and a click beside it do not close anything
 * themselves: they ask to leave, here, and leaving is a move of the address.
 *
 * - **A card that was opened on the site** (from the list, from a rules question, from the daily
 *   puzzle, from another card) is left by the browser's own step back. The entry behind it is the
 *   page it was opened from, with its search, its question or its game, and the browser's Back
 *   leads there too: the two cannot disagree, and no entry is added, so Back never comes to the
 *   card that was just closed.
 * - **A card the visit started on** (a link, a search engine, a new tab) has nothing of the site
 *   behind it. It is left for the list, which takes the card's place in the history: Back is then
 *   what it was before the card was closed, the page the visitor came to the site from.
 *
 * Which of the two a card is, is a mark on its entry of the history (`ownHistory.fromSite()`), so
 * it is known after a reload as well.
 */
@Injectable({
  providedIn: 'root'
})
export class WayBackService {
  private router = inject(Router)
  private location = inject(Location)

  // From a wish to leave until the address has moved: a second wish in that time must not go a
  // second step back.
  private leaving = false
  private nowhere: ReturnType<typeof setTimeout> | null = null

  constructor() {
    // Through Angular's `Location`: Back and Forward end at the site (`browser-history.ts`), and a
    // listener of its own on the window would hear nothing.
    this.location.subscribe(() => this.heard())
    this.router.events
      .pipe(filter(event => event instanceof NavigationEnd || event instanceof NavigationCancel
        || event instanceof NavigationError || event instanceof NavigationSkipped))
      .subscribe(() => {
        this.heard()
        this.leaving = false
      })
  }

  /**
   * Leaves the card the address names. Does nothing while the address names no card.
   *
   * `by` is the press or the key the wish was made with, where there was one: a press or a key
   * that is no wish of its own (`ownWish`) is not counted.
   */
  leave(by?: Event) {
    if (!ownWish(by) || this.leaving || !this.router.url.startsWith('/card/'))
      return
    this.leaving = true
    if (!ownHistory.fromSite())
      return this.toTheList()
    this.location.back()
    this.nowhere = setTimeout(() => this.toTheList(), NOWHERE_AFTER)
  }

  /**
   * Leaves what lies over a card's page at an address of its own, the card's with something after
   * it: the place that says what a hand-made picture is asked to be. `card` is the card's address,
   * as the router writes it. By the same rule as a card is left: where the visitor came to the
   * place from the card's page, a step back, which ends at that page as it was; where the visit
   * started on the place (a copied address), the card's address in the place's stead, so that the
   * card is then a card the visit started on. `by` as for `leave()`.
   */
  leaveOver(card: string, by?: Event) {
    if (!ownWish(by) || this.leaving || !this.router.url.startsWith(card))
      return
    this.leaving = true
    if (!ownHistory.fromSite())
      return this.inPlace(card)
    this.location.back()
    this.nowhere = setTimeout(() => this.inPlace(card), NOWHERE_AFTER)
  }

  // The list, in the card's place: the view the address holds stays in it (ViewAddressService), so
  // a link to a card with a search after it leads to that search.
  private toTheList() {
    this.inPlace('/')
  }

  private inPlace(url: string) {
    this.heard()
    this.router.navigateByUrl(url, { replaceUrl: true })
  }

  private heard() {
    clearTimeout(this.nowhere)
    this.nowhere = null
  }
}
