import { Location } from '@angular/common'
import { Injectable, InjectionToken, inject, signal } from '@angular/core'
import { NavigationCancel, NavigationEnd, NavigationError, NavigationSkipped, NavigationStart, Router } from '@angular/router'
import { Observable, Subject } from 'rxjs'
import { filter } from 'rxjs/operators'
import { ListLeft, onBackOrForward, onShownAgain, ownHistory } from './browser-history'
import { CookiesService } from './cookies.service'
import { pageKind } from './count.service'
import { isDailyUrl } from './daily/daily-route'
import { ListPlace, ListPlaceService } from './list-place'
import { Visitor, hasLine, heldBack, visitorOf } from './store/language-choice'
import { DEFAULT_LANGUAGE, LANGUAGES, Language, languageCode } from './store/languages'
import { isRulingsUrl } from './store/router'
import {
  AddressView, Home, QUESTION, changedFields, fromParams, languageIn, questionIn, searchWithView, toParams
} from './store/view-address'

/**
 * The languages the visitor's browser asks for, most wanted first (`navigator.languages`). A token so
 * that a spec can be a browser of another language.
 */
export const BROWSER_LANGUAGES = new InjectionToken<readonly string[]>('BROWSER_LANGUAGES', {
  providedIn: 'root',
  factory: () => navigator.languages ?? (navigator.language ? [navigator.language] : []),
})

/**
 * The site's languages, as `i18n/languages.json` lists them: what the picker lists and what a first
 * visit goes by. A token so that a spec can try a language in a state that no language of the list
 * is in.
 */
export const SITE_LANGUAGES = new InjectionToken<readonly Language[]>('SITE_LANGUAGES', {
  providedIn: 'root',
  factory: () => LANGUAGES,
})

/** How long a chosen language is kept, in days. */
const KEPT_FOR = 180

/** The address bar, as far as the view needs it. A token so that specs can put a fake in its place. */
export interface AddressBar {
  /** The page the address names, as the router writes it: `/`, `/card/182`, `/rulings`, `/birdle`. */
  path(): string
  /** The query string of the address: empty, or starting with a question mark. */
  search(): string
  /** Puts `search` in the address: as a new history entry, or in place of the current one. */
  write(search: string, how: 'push' | 'replace'): void
  /** Calls `listener` when the visitor has gone Back or Forward. */
  onBack(listener: () => void): void
  /** Calls `listener` when the browser shows the page again as the visitor left it, having kept it. */
  onShownAgain(listener: () => void): void
  /** The list that was left for the entry the address bar is at, as the entry keeps it: nothing on every entry but the daily puzzle's. */
  left(): ListLeft | null
  /** Keeps `left` on the entry the address bar is at, with the entry. The address stays as it is. */
  keep(left: ListLeft): void
}

export const ADDRESS_BAR = new InjectionToken<AddressBar>('ADDRESS_BAR', {
  providedIn: 'root',
  factory: () => {
    // The app's own reading of the address: without the folder the site is served from.
    const place = inject(Location)
    return {
      path: () => place.path(),
      search: () => location.search,
      write: (search, how) => {
        const url = location.pathname + search + location.hash
        // Written through ownHistory, which is also where an entry gets the mark that the site made it.
        if (how === 'push')
          ownHistory.push(null, url)
        else
          // The router keeps its own state on every entry it made.
          ownHistory.replace(history.state, url)
      },
      onBack: listener => onBackOrForward(window, listener),
      onShownAgain: listener => onShownAgain(window, listener),
      left: () => ownHistory.listLeft(),
      keep: left => ownHistory.keepList(left),
    }
  },
})

// Controls that are changed in many small steps: the letters of a search, the digits of a typed range.
const CONTINUOUS = ['main', 'points', 'wingspan']

const copy = (view: AddressView): AddressView => structuredClone(view)

/**
 * Keeps the view (the search text, every filter, and where needed the language) in the address, so
 * that a link shows the same list, a reload keeps it and Back undoes the last change.
 * `store/view-address.ts` says how a view is written and read; this is when.
 *
 * - **Steps.** Every change of a filter is a history entry of its own. A run of changes to one
 *   continuous control is one: the first letter of a search adds an entry and the following letters
 *   replace it, and so do consecutive changes of the same typed range. Back and Forward end a run, and so
 *   does opening or closing a card.
 * - **Cards.** The router knows nothing of the view (ViewUrlStrategy) and writes `/card/<id>` and
 *   `/` without it; after every navigation the view is put back on the entry the router made.
 * - **A visitor's own sets and language** (`home`) are what the plain address shows. They change only
 *   when the visitor changes them; a link's sets and language last for the views that say them.
 * - **The language** a visitor chose is kept in the `language` cookie, English like any other, from
 *   the moment they choose it (`choose`). A language that an address only names is shown and not
 *   kept. Without a choice the plain address is shown in the language the site follows the browser
 *   to, or in English (store/language-choice.ts).
 * - **A page view that opens off the list** (a card's own address, the rules question page, the
 *   daily puzzle) has the first visit's line and the picker out of reach. There the language the
 *   site would follow the browser to is held back, and the plain address is English, until the
 *   list is seen in that page view (`seeList`). A choice that is kept and a language the address
 *   names are followed on every page.
 * - **The daily puzzle** has a plain address: it is the one people share, and carries nothing of
 *   the list. The view that was left for it, and where the list stood, are kept on the puzzle's own
 *   entry of the history (browser-history.ts), and a door of the band that leads from the puzzle
 *   back to the list shows the list as it was left (since December 2026; before, the plain list).
 *   So does a finger's drag, which is a door (PageSwipe). Back and Forward show every entry's own
 *   view, and where that is the view the puzzle's entry keeps, the list stands where it was left
 *   (since December 2026; before, at its top). A page that an address opens shows that address.
 * - **The rules question** (`/rulings?ask=…`) is written here too, though it is not part of the view:
 *   in place, on that page's entry only. The router does not know it any more than it knows the view.
 *   It goes the view's way: written in place, and read again at Back and Forward.
 */
@Injectable({
  providedIn: 'root'
})
export class ViewAddressService {
  private bar = inject(ADDRESS_BAR)
  private cookies = inject(CookiesService)
  private router = inject(Router)
  private places = inject(ListPlaceService)
  /** The languages the browser asks for. */
  readonly browser = inject(BROWSER_LANGUAGES)

  /**
   * What the site knows of the visitor's language when the page opens: the choice they keep and
   * what their browser asks for. By its code, or by a code the site once used for it: a cookie
   * from when Danish was `dk` and Japanese `jp` is still that language. A value that names no
   * language of the site is no choice.
   */
  readonly visitor: Visitor = visitorOf({
    list: inject(SITE_LANGUAGES),
    browser: this.browser,
    stored: languageCode(this.cookies.getCookie('language')),
  })

  /**
   * The browser's language while this page view holds it back (`heldBack` in store/language-choice.ts):
   * the page view opened off the list, for a visitor who has not said which language they want.
   * Null in every other page view, and once the list has been seen or a language was picked.
   */
  private held: string | null = heldBack({
    visitor: this.visitor,
    page: pageKind(this.bar.path()),
    said: !!languageIn(this.bar.search()),
  })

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
    // The language they chose; without a choice the one the site follows their browser to, or English.
    // English while that one is held back.
    language: this.held ? DEFAULT_LANGUAGE : this.visitor.own,
  }

  private readonly languageSaid = signal(!!this.visitor.chosen || !!languageIn(this.bar.search()))

  /**
   * Whether the visitor has said which language they want: a choice they keep, a pick in this page
   * view, or an address that named the language when the page opened. The first visit's line is
   * for a visitor who has not.
   */
  readonly saidLanguage = this.languageSaid.asReadonly()

  private view = fromParams(this.bar.search(), this.home)
  private lastControl: string | null = null
  /** Where the router is, as it writes it: `/`, `/card/<id>` or `/rulings`. */
  private routerUrl: string | null = null
  private movedTo = new Subject<AddressView>()
  /** The question the address asks, or is about to: empty on every page but the rules question page. */
  private asked = questionIn(this.bar.search())
  /** Back or Forward reached an entry with another question; said once the router has settled. */
  private otherQuestion = false
  /**
   * Back or Forward began the navigation the router is on, as the router says of each when it sets
   * out: the entry it reaches shows its own view.
   */
  private byHistory = false
  /** Where the list stood when the router last set out from a page that has the list. */
  private stood: ListPlace | null = null
  /** What the puzzle's entry kept of the list that was left for it, read as the router set out from that entry. */
  private kept: ListLeft | null = null
  /**
   * What the entry of the puzzle that the router is at keeps of the list that was left for it,
   * remembered for as long as the router is there: a step of the history has left the entry by the
   * time the router sets out, and the entry can no longer be asked.
   */
  private atPuzzle: ListLeft | null = null
  /** What the entry keeps that a step of the history leads to, where that entry is the puzzle's. */
  private reached: ListLeft | null = null
  private questionMovedTo = new Subject<string>()

  /**
   * The view the address asks for after a Back or Forward that changed it. And, once, the view in
   * the browser's language when the list is seen in a page view that held that language back
   * (`seeList`). The list's form is what listens, for as long as it is on the page: so a listener
   * that arrives is the form being drawn, which on the list's own address is the list being seen.
   */
  readonly moved = new Observable<AddressView>(listener => {
    const listening = this.movedTo.subscribe(listener)
    this.seeList()
    return listening
  })

  /**
   * The question after a Back or Forward from one entry of the rules question page to another, which
   * the router does not see as a move at all.
   */
  readonly questionMoved = this.questionMovedTo.asObservable()

  constructor() {
    // This service is built while the page starts, after the router: Back and Forward reach the
    // router, then this.
    this.bar.onBack(() => this.read())
    // The visitor went to another site and came Back, and the browser had kept the page: what they
    // type from here on is a new step, as it is on a page that was loaded again.
    this.bar.onShownAgain(() => this.lastControl = null)
    // The router sets out: the page still stands as the visitor left it. From the list, where the
    // list stands is noted; from the daily puzzle, what its entry keeps of the list that was left
    // for it. By a navigation of the app's own the history is still at the entry they leave, and
    // the entry is asked. By Back or Forward it has left that entry already: what the entry keeps
    // is what was remembered of it while the router was there (`atPuzzle`).
    this.router.events.pipe(filter(event => event instanceof NavigationStart)).subscribe((event: NavigationStart) => {
      // Asked of the navigation itself, and not noted when the history moves: the router follows a
      // step of the history a task later, and an older navigation can end between the two.
      this.byHistory = event.navigationTrigger !== 'imperative'
      if (isDailyUrl(this.routerUrl))
        this.kept = this.byHistory ? this.atPuzzle : this.bar.left()
      else
        this.stood = this.places.now()
      // A step of the history that leads to the puzzle: what that entry keeps is handed over with
      // the step, as the entry's own state. Where the browser hands none, the entry is asked.
      this.reached = !this.byHistory || !isDailyUrl(event.url) ? null
        : event.restoredState ? ownHistory.listLeft(event.restoredState) : this.bar.left()
    })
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
          const from = this.routerUrl
          this.routerUrl = event.urlAfterRedirects
          // A question belongs to the rules question page: an entry of any other page holds none.
          if (!this.onRulesPage())
            this.asked = ''
          this.acrossThePuzzle(from)
          this.seeList()
        }
        // The router had nothing to do at the puzzle's address: its own door pressed there, or a
        // step of the history between the puzzle's entry and the entry of a card that lies over it.
        // What the entry the history is at keeps is what is remembered from here on.
        if (event instanceof NavigationSkipped && isDailyUrl(this.routerUrl))
          this.atPuzzle = this.bar.left()
        this.write('replace')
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
   * its way to that page, it is written when the router arrives.
   */
  ask(question: string) {
    this.asked = question
    if (this.onRulesPage())
      this.write('replace')
  }

  /**
   * The visitor picked a language: in the picker, or with a button of the first visit's line. It is
   * their own from here on, and is kept in the cookie from this moment, English like any other
   * language. The caller shows the view in that language (`show`).
   */
  choose(language: string) {
    this.home.language = language
    this.held = null
    this.languageSaid.set(true)
    this.cookies.setCookie('language', language, KEPT_FOR)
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

  /**
   * Ends a run of changes to one continuous control: the change before this and the change after
   * it are steps of their own. A press on a button that sets a typed range (a pill, the button for
   * the flightless birds) is a choice like a press on a tile, and no letter of what is typed.
   */
  endRun() {
    this.lastControl = null
  }

  /**
   * The router has arrived at the daily puzzle, or come away from it.
   *
   * The puzzle is not a view of the list, and its address is the one people share: it carries
   * nothing of the list's search or filters. The list's own entry in the history keeps them, so
   * Back shows the list as it was left. A door of the band adds an entry, and the list it leads to
   * would be the plain one: so what was left is kept on the puzzle's own entry, the list's query
   * as the address had it and where the list stood, and when the router comes away from that entry
   * by a door, it is what the list shows again. It is read as an address is: what a reload of the
   * list at that query would show this visitor. The place is handed to the list that is drawn at
   * the list's own address, once (ListPlaceService).
   *
   * By Back or Forward the entry they reach has its own view, which `read` has taken, and that
   * view is shown. Where it is the view that the puzzle's entry keeps, the list stands where it was
   * left for the puzzle, as after a door (since December 2026; before, such a list stood at its
   * top): the place is the one the puzzle's entry keeps, and nothing else is kept for it. An entry
   * with another view stands as a list that is drawn anew. And a puzzle's entry that no list was
   * left for keeps nothing: a page that opened on the puzzle, a card that lies over it.
   */
  private acrossThePuzzle(from: string | null) {
    const kept = this.kept
    const stood = this.stood
    this.kept = this.stood = null
    this.places.comesBack(null)
    if (isDailyUrl(this.routerUrl)) {
      // By a door, from the list or from a card over it: the entry is new, and is given what was left.
      if (from !== null && !isDailyUrl(from) && !this.byHistory)
        this.keep({ search: searchWithView('', toParams(this.view, this.home)), place: stood })
      // What this entry keeps, for the step of the history that leaves it: as the step that led
      // here handed it over, or as the entry says it, which the history is at.
      this.atPuzzle = this.byHistory ? this.reached : this.bar.left()
      this.view = fromParams('', this.home)
      return
    }
    this.atPuzzle = null
    if (!isDailyUrl(from) || !kept)
      return
    const left = fromParams(kept.search, this.home)
    if (!this.byHistory)
      this.view = left
    else if (changedFields(this.view, left).length)
      return
    if (kept.place && hasLine(pageKind(this.routerUrl)))
      this.places.comesBack({ ...kept.place, language: this.view.language })
  }

  /**
   * Keeps what was left on the entry the address bar is at. A browser that refuses the write keeps
   * nothing: the door then leads to the plain list.
   */
  private keep(left: ListLeft) {
    try {
      this.bar.keep(left)
    } catch {
      // As a write of the address that is refused (`write`).
    }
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
    if (changedFields(before, this.view).length)
      this.movedTo.next(this.current)
  }

  private onRulesPage(): boolean {
    return isRulingsUrl(this.routerUrl)
  }

  /**
   * The list is seen: the router is at the list's own address and the list's form is on the page,
   * so the first visit's line is in sight and the picker in reach, among the filters. In a page
   * view that held the browser's language back, that language is the visitor's own from here on,
   * as it is in a page view that opens on the list. The form is told the view in it and shows it,
   * language file and all, as it shows the view of a Back or Forward; the line follows once the
   * page is in that language.
   *
   * Asked when the router arrives somewhere and when the form begins to listen. Coming from a card
   * or from the rules question page the form is there and the first is the moment; coming from the
   * daily puzzle the form is drawn anew after the router has arrived, and the second is.
   */
  private seeList() {
    if (!this.held || this.routerUrl === null || !hasLine(pageKind(this.routerUrl)) || !this.movedTo.observed)
      return
    // What the address says of the view, read again for a visitor whose own language is the browser's:
    // filters alone are then in that language, and a search text is English as it was.
    const said = new URLSearchParams(toParams(this.view, this.home))
    const before = this.view.language
    this.home.language = this.held
    this.held = null
    this.view = fromParams(said, this.home)
    if (this.view.language !== before)
      this.movedTo.next(this.current)
  }

  /**
   * The question as the address says it. While the page is still opening the router has not said
   * where it is, and the address keeps the question it came with.
   */
  private questionParams(): [string, string][] {
    return this.asked && (this.routerUrl === null || this.onRulesPage()) ? [[QUESTION, this.asked]] : []
  }

  private write(how: 'push' | 'replace') {
    const search = searchWithView(this.bar.search(), [...this.questionParams(), ...toParams(this.view, this.home)])
    if (search === this.bar.search())
      return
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
