import { Injectable, InjectionToken, inject } from '@angular/core'
import { NavigationCancel, NavigationEnd, NavigationError, NavigationSkipped, Router } from '@angular/router'
import { Subject } from 'rxjs'
import { filter } from 'rxjs/operators'
import { AnalyticsService } from './analytics.service'
import { CookiesService } from './cookies.service'
import { AddressView, Home, changedFields, fromParams, searchWithView, toParams } from './store/view-address'

// The browser's own two functions, taken when this file is first run: before any script the page
// loads later (the Analytics tag, after Accept) could have put its own in their place. The view is
// written to the address through these and through nothing else, so a script that watches
// `history.pushState` is never handed a view.
const pushState = history.pushState
const replaceState = history.replaceState

/** The address bar, as far as the view needs it. A token so that specs can put a fake in its place. */
export interface AddressBar {
  /** The query string of the address: empty, or starting with a question mark. */
  search(): string
  /** Puts `search` in the address: as a new history entry, or in place of the current one. */
  write(search: string, how: 'push' | 'replace'): void
  /** Calls `listener` when the visitor has gone Back or Forward. */
  onBack(listener: () => void): void
}

export const ADDRESS_BAR = new InjectionToken<AddressBar>('ADDRESS_BAR', {
  providedIn: 'root',
  factory: () => ({
    search: () => location.search,
    write: (search, how) => {
      const url = location.pathname + search + location.hash
      if (how === 'push')
        pushState.call(history, null, '', url)
      else
        // The router keeps its own state on every entry it made.
        replaceState.call(history, history.state, '', url)
    },
    onBack: listener => window.addEventListener('popstate', listener),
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
    language: (this.cookies.hasConsent() && this.cookies.getCookie('language')) || 'en',
  }

  private view = fromParams(this.bar.search(), this.home)
  private lastControl: string | null = null
  /** Where the router is, as it writes it: `/` or `/card/<id>`. */
  private routerUrl: string | null = null
  private movedTo = new Subject<AddressView>()

  /** The view the address asks for after a Back or Forward that changed it. */
  readonly moved = this.movedTo.asObservable()

  constructor() {
    this.bar.onBack(() => this.read())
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
        }
        this.write('replace')
        this.analytics.pageAddress()
      })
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
    const control = changed.length === 1 && CONTINUOUS.includes(changed[0]) ? changed[0] : null
    const sameRun = control !== null && control === this.lastControl
    if (changed.length)
      this.lastControl = control
    this.write(step && !sameRun ? 'push' : 'replace')
  }

  private read() {
    const before = this.view
    this.view = fromParams(this.bar.search(), this.home)
    this.lastControl = null
    this.analytics.pageAddress()
    if (changedFields(before, this.view).length)
      this.movedTo.next(this.current)
  }

  private write(how: 'push' | 'replace') {
    const search = searchWithView(this.bar.search(), toParams(this.view, this.home))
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
