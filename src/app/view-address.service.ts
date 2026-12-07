import { Injectable, InjectionToken, inject } from '@angular/core'
import { NavigationCancel, NavigationEnd, NavigationError, NavigationSkipped, Router } from '@angular/router'
import { Subject } from 'rxjs'
import { filter } from 'rxjs/operators'
import { AnalyticsService } from './analytics.service'
import { onBackOrForward, onShownAgain, ownHistory } from './browser-history'
import { CookiesService } from './cookies.service'
import { isDailyUrl } from './daily/daily-route'
import { DEFAULT_LANGUAGE, languageCode } from './store/languages'
import { isRulingsUrl } from './store/router'
import {
  AddressView, Home, QUESTION, changedFields, fromParams, questionIn, searchWithView, searchWithoutView, toParams
} from './store/view-address'

/** The address bar, as far as the view needs it. A token so that specs can put a fake in its place. */
export interface AddressBar {
  /** The query string of the address: empty, or starting with a question mark. */
  search(): string
  /** Puts `search` in the address: as a new history entry, or in place of the current one. */
  write(search: string, how: 'push' | 'replace'): void
  /** Calls `listener` when the visitor has gone Back or Forward. No other script hears of it afterwards. */
  onBack(listener: () => void): void
  /**
   * Calls `listener` when the browser shows the page again as the visitor left it, before any other
   * script hears of it. The others hear of it only if the listener answers true.
   */
  onShownAgain(listener: () => boolean): void
}

export const ADDRESS_BAR = new InjectionToken<AddressBar>('ADDRESS_BAR', {
  providedIn: 'root',
  factory: () => ({
    search: () => location.search,
    write: (search, how) => {
      const url = location.pathname + search + location.hash
      // Written with the browser's own functions (ownHistory), so a script that has wrapped the two
      // on `history` is never called with a view in the address bar.
      if (how === 'push')
        ownHistory.push(null, url)
      else
        // The router keeps its own state on every entry it made.
        ownHistory.replace(history.state, url)
    },
    onBack: listener => onBackOrForward(window, listener),
    onShownAgain: listener => onShownAgain(window, listener),
  }),
})

// Controls that are moved in many small changes: the letters of a search, the ticks of a slider.
const CONTINUOUS = ['main', 'eggs', 'points', 'wingspan', 'foodCost']

const copy = (view: AddressView): AddressView => structuredClone(view)

/**
 * Keeps the view (the search text, every filter, and where needed the language) in the address, so
 * that a link shows the same list, a reload keeps it and Back undoes the last change.
 * `store/view-address.ts` says how a view is written and read; this is when.
 *
 * - **Steps.** Every change of a filter is a history entry of its own. A run of changes to one
 *   continuous control is one: the first letter of a search adds an entry and the following letters
 *   replace it, and so do consecutive moves of the same slider. Back and Forward end a run, and so
 *   does opening or closing a card.
 * - **Cards.** The router knows nothing of the view (ViewUrlStrategy) and writes `/card/<id>` and
 *   `/` without it; after every navigation the view is put back on the entry the router made.
 * - **A visitor's own sets and language** (`home`) are what the plain address shows. They change only
 *   when the visitor changes them; a link's sets and language last for the views that say them.
 * - **The rules question** (`/rulings?ask=…`) is written here too, though it is not part of the view:
 *   in place, on that page's entry only. The router does not know it any more than it knows the view.
 *   It goes the view's way so that everything in the next point holds for it without a line of its own.
 * - **Other scripts.** A script on the page (the Analytics tag, after Accept) can follow the address:
 *   it can wrap the history functions, listen for Back and Forward, and read the address bar when the
 *   browser shows the page again as it was left. None of the three shows it a view: the site writes
 *   with the browser's own functions, Back and Forward end here, and the address is without the view
 *   while a page that is shown again is announced (`browser-history.ts`).
 */
@Injectable({
  providedIn: 'root'
})
export class ViewAddressService {
  private bar = inject(ADDRESS_BAR)
  private cookies = inject(CookiesService)
  private analytics = inject(AnalyticsService)
  private router = inject(Router)

  /** What the visitor keeps: read from the cookies, and updated by SearchComponent when they change one. */
  readonly home: Home = {
    expansion: {
      core: this.cookies.getCookie('expansion.core') !== '0',
      european: this.cookies.getCookie('expansion.european') !== '0',
      oceania: this.cookies.getCookie('expansion.oceania') !== '0',
      asia: this.cookies.getCookie('expansion.asia') !== '0',
      americas: this.cookies.getCookie('expansion.americas') !== '0',
    },
    promoPack: {
      promoAsia: this.cookies.getCookie('expansion.promoAsia') !== '0',
      promoCA: this.cookies.getCookie('expansion.promoCA') !== '0',
      promoEurope: this.cookies.getCookie('expansion.promoEurope') !== '0',
      promoNZ: this.cookies.getCookie('expansion.promoNZ') !== '0',
      promoUK: this.cookies.getCookie('expansion.promoUK') !== '0',
      promoUS: this.cookies.getCookie('expansion.promoUS') !== '0',
    },
    // By its code, or by a code the site once used for it: a cookie from when Danish was `dk` and
    // Japanese `jp` is still that language. A value that names no language of the site is English.
    language: (this.cookies.hasConsent() && languageCode(this.cookies.getCookie('language'))) || DEFAULT_LANGUAGE,
  }

  private view = fromParams(this.bar.search(), this.home)
  private lastControl: string | null = null
  /** Where the router is, as it writes it: `/`, `/card/<id>` or `/rulings`. */
  private routerUrl: string | null = null
  private movedTo = new Subject<AddressView>()
  /** The question the address asks, or is about to: empty on every page but the rules question page. */
  private asked = questionIn(this.bar.search())
  /** Back or Forward reached an entry with another question; said once the router has settled. */
  private otherQuestion = false
  private questionMovedTo = new Subject<string>()

  /** The view the address asks for after a Back or Forward that changed it. */
  readonly moved = this.movedTo.asObservable()

  /**
   * The question after a Back or Forward from one entry of the rules question page to another, which
   * the router does not see as a move at all.
   */
  readonly questionMoved = this.questionMovedTo.asObservable()

  constructor() {
    // This service is built while the page starts, after the router and before a tag can be on the
    // page, so Back and Forward reach the router, then this, and nothing after it.
    this.bar.onBack(() => this.read())
    this.bar.onShownAgain(() => this.shownAgain())
    // However a navigation ended, the router may have written its own address over the entry.
    this.router.events
      .pipe(filter(event => event instanceof NavigationEnd || event instanceof NavigationCancel
        || event instanceof NavigationError || event instanceof NavigationSkipped))
      .subscribe(event => {
        if (event instanceof NavigationEnd) {
          // A card opened or closed is a step of its own: a search typed on afterwards is the next
          // one. (The first navigation is the page opening, and a link to the card that is already
          // open goes nowhere: neither ends a run.)
          if (this.routerUrl !== null && event.urlAfterRedirects !== this.routerUrl)
            this.lastControl = null
          this.routerUrl = event.urlAfterRedirects
          // A question belongs to the rules question page: an entry of any other page holds none.
          if (!this.onRulesPage())
            this.asked = ''
          // The daily puzzle is not a view of the list, and its address is the one people share:
          // it carries nothing of the list's search or filters. The list's own entry in the
          // history keeps them, so Back shows the list as it was left.
          if (isDailyUrl(this.routerUrl))
            this.view = fromParams('', this.home)
        }
        this.write('replace')
        this.analytics.pageAddress()
        if (this.otherQuestion && this.onRulesPage())
          this.questionMovedTo.next(this.asked)
        this.otherQuestion = false
      })
  }

  /**
   * The question the address asks on the rules question page, empty when it asks none: as the page
   * was opened with it, as Back or Forward found it, or as `ask` last set it.
   */
  get question(): string {
    return this.asked
  }

  /**
   * Puts the question of the rules question page in the address, in place of the entry that is
   * there: a question is one entry however often it is changed. Asked while the router is still on
   * its way to that page (a card closed by its button, which goes back to the question it was opened
   * from), it is written when the router arrives.
   */
  ask(question: string) {
    this.asked = question
    if (this.onRulesPage())
      this.write('replace')
  }

  /** The view the address asks for. The first one is the address the page was opened with. */
  get current(): AddressView {
    return copy(this.view)
  }

  /**
   * Puts the view the visitor has just made in the address. `step` is false for a change that is
   * not a step back in the list, such as the language.
   */
  show(view: AddressView, step = true) {
    const changed = changedFields(this.view, view)
    this.view = copy(view)
    // A removed chip is forgotten when its words leave the search box (SearchComponent.onQueryChange):
    // that is part of the typing that took them out, not a step of its own.
    const moved = changed.includes('main') ? changed.filter(field => field !== 'asText') : changed
    const control = moved.length === 1 && CONTINUOUS.includes(moved[0]) ? moved[0] : null
    const sameRun = control !== null && control === this.lastControl
    if (changed.length)
      this.lastControl = control
    this.write(step && !sameRun ? 'push' : 'replace')
  }

  private read() {
    const before = this.view
    this.view = fromParams(this.bar.search(), this.home)
    this.lastControl = null
    // Read here, before the router has moved: by the time it says which page this is, the question
    // of that entry is known.
    const question = questionIn(this.bar.search())
    this.otherQuestion = question !== this.asked
    this.asked = question
    this.analytics.pageAddress()
    if (changedFields(before, this.view).length)
      this.movedTo.next(this.current)
  }

  private onRulesPage(): boolean {
    return isRulingsUrl(this.routerUrl)
  }

  /**
   * The question as the address says it. While the page is still opening the router has not said
   * where it is, and the address keeps the question it came with.
   */
  private questionParams(): [string, string][] {
    return this.asked && (this.routerUrl === null || this.onRulesPage()) ? [[QUESTION, this.asked]] : []
  }

  /**
   * The browser shows the page again as the visitor left it: they went to another site and came
   * Back, and the browser had kept the page. A script on the page hears of that, and a tag may
   * report a page view of the address bar as it is at that moment, with the page the visitor first
   * came from. So the address is without the view while the others hear of it, and has it back right
   * after. Answers false when they must not hear of it at all: the browser would not change the
   * address, or the page the visitor first came from is a view of this site, which nothing can take
   * out of what the browser tells a script.
   */
  private shownAgain(): boolean {
    this.lastControl = null
    if (this.analytics.cameFromView())
      return false
    const search = this.bar.search()
    const plain = searchWithoutView(search)
    if (plain === search)
      return true
    try {
      this.bar.write(plain, 'replace')
    } catch {
      // Refused, as in write() below.
    }
    // A browser may also drop the change without a word.
    if (this.bar.search() !== plain)
      return false
    setTimeout(() => this.write('replace'))
    return true
  }

  private write(how: 'push' | 'replace') {
    const search = searchWithView(this.bar.search(), [...this.questionParams(), ...toParams(this.view, this.home)])
    if (search === this.bar.search())
      return
    this.analytics.pageAddress(search)
    try {
      this.bar.write(search, how)
    } catch {
      // A browser may refuse: there are limits on how often a page may change its address. The list
      // on screen is right all the same, and the next change writes the whole view again. A step
      // that was refused is still owed, so the next change adds it, the next letter of a run too.
      if (how === 'push')
        this.lastControl = null
    }
  }
}
