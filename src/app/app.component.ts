import { Location } from '@angular/common'
import { Component, OnInit, Type, effect, inject, signal } from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { MatDialog } from '@angular/material/dialog'
import { MatIconRegistry } from '@angular/material/icon'
import { DomSanitizer, Title } from '@angular/platform-browser'
import { NavigationEnd, Router } from '@angular/router'
import { filter } from 'rxjs/operators'
import { AnalyticsService } from './analytics.service'
import { CookiesService } from './cookies.service'
import { FileKind, cardNumber } from './count-families'
import { CountList } from './count-list'
import { COUNT_WORDS, CountService, knownAddress, pageKind } from './count.service'
import { SHELL_WORDS, dailyTitle, isDailyUrl } from './daily/daily-route'
import { HOME_TITLE } from './display/display.component'
import { openPlateCredits } from './plates/plate-credits-dialog.component'
import { DEFAULT_LANGUAGE, languageCode } from './store/languages'
import { rulesPage } from './store/rules-page'
import { TranslatePipe } from './translate.pipe'
import { ViewAddressService } from './view-address.service'

/** The kind a file of the puzzle's code is counted as when it does not arrive. */
const PUZZLE_CODE: FileKind = 'birdle'

@Component({
  standalone: false,
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.scss']
})
export class AppComponent implements OnInit {
  private cookies = inject(CookiesService)
  private analytics = inject(AnalyticsService)
  private count = inject(CountService)
  private router = inject(Router)
  private dialog = inject(MatDialog)
  private tabTitle = inject(Title)
  private lookup = inject(TranslatePipe)
  private address = inject(ViewAddressService)

  title = 'wingsearch'
  displayConsent = false
  /** Reopened from the footer, the banner floats in the corner; on a first visit it is part of the page. */
  consentFloating = false

  /**
   * Whether the address is the daily puzzle's. Then the page is the puzzle, in place of the search
   * panel and the list, and not a layer over them: the page scrolls as a page does, which is what
   * keeps the guess box in sight above a phone's keyboard, a first visit to it does not draw the
   * list behind it, and the cookie question can be answered on it. Read from the address at once,
   * because the router has not looked at it yet when the first screen is drawn.
   */
  readonly onDaily = signal(isDailyUrl(inject(Location).path()))
  /** The puzzle's page, once its code has arrived. It is not in the list's first load. */
  readonly dailyPage = signal<Type<unknown> | null>(null)
  readonly dailyFailed = signal(false)
  readonly dailyWords = SHELL_WORDS

  constructor() {
    const registry = inject(MatIconRegistry)
    const sanitizer = inject(DomSanitizer)

    registry.addSvgIcon('externalLink', sanitizer.bypassSecurityTrustResourceUrl('assets/icons/svg/external-link.svg'))

    if (this.onDaily()) {
      // The service worker answers /birdle with the list's page, title and all: a visitor who has
      // been here before and opens the puzzle's address gets the puzzle's title from here.
      this.tabTitle.setTitle(this.dailyTitle())
      this.loadDaily()
    }
    // The words of that title follow a language file that arrives after the page.
    effect(() => {
      if (this.onDaily())
        this.tabTitle.setTitle(this.dailyTitle())
    })
    // The visit is counted for the page this load opened, whether or not the router finds a route
    // for the address; a page opened after that is a view. The count is told the kind of page,
    // one of four words, and for a card's page the card's number, and never the address.
    const opened = inject(Location).path()
    this.count.visit(pageKind(opened))
    this.count.drawn(pageKind(opened), cardNumber(opened))
    // An address the app has no page for shows the list: the count is told that there was one, and never which.
    if (!knownAddress(opened))
      this.count.met('address-unknown')
    this.router.events
      .pipe(filter(event => event instanceof NavigationEnd), takeUntilDestroyed())
      .subscribe((event: NavigationEnd) => {
        this.showDaily(isDailyUrl(event.urlAfterRedirects))
        this.count.page(pageKind(event.urlAfterRedirects))
        this.count.drawn(pageKind(event.urlAfterRedirects), cardNumber(event.urlAfterRedirects))
        if (!knownAddress(event.urlAfterRedirects))
          this.count.met('address-unknown')
      })
    // And whether the list shows no card, once it has rested.
    inject(CountList).follow()
  }

  /**
   * Whether the site has the rules question page, and with it the link to it above the list. The
   * link's component is also what opens the page, so without it nothing does.
   */
  get hasRulesPage(): boolean {
    return rulesPage()
  }

  /** The puzzle's title: its name and the site's, and between them the words as the site's language has them. */
  private dailyTitle(): string {
    return dailyTitle(this.lookup.transform(SHELL_WORDS.title))
  }

  /** The address has become, or stopped being, the daily puzzle's. */
  private showDaily(daily: boolean) {
    if (daily === this.onDaily())
      return
    this.onDaily.set(daily)
    if (daily) {
      // A card's dialog that Back or Forward left behind belongs to the list.
      this.dialog.closeAll()
      this.loadDaily()
    }
    // The puzzle's own page is served with its own title (tools/card-pages); inside the app the
    // tab follows the page the same way.
    this.tabTitle.setTitle(daily ? this.dailyTitle() : HOME_TITLE)
    // Either page starts at its top: the list is drawn anew, and the link to the puzzle is there.
    window.scrollTo(0, 0)
  }

  /** Fetches the puzzle's code and styles. They arrive once and stay for the visit. */
  loadDaily() {
    if (this.dailyPage())
      return
    this.dailyFailed.set(false)
    import('./daily/daily-page.component').then(
      module => this.dailyPage.set(module.DailyPageComponent),
      () => {
        this.dailyFailed.set(true)
        // The puzzle's code did not arrive: counted as a file that did not, by its kind.
        this.count.met('error-file', PUZZLE_CODE)
      },
    )
  }

  ngOnInit(): void {
    // The language cookie is only ever written once the banner has been answered, so reading it
    // here needs no separate check. An old cookie may still hold a code the site once used.
    this.analytics.start(languageCode(this.cookies.getCookie('language')) || DEFAULT_LANGUAGE)
    this.displayConsent = this.analytics.consent === null
  }

  onConsentChange() {
    this.displayConsent = false
    // A language picked before the answer could not be kept until now.
    this.address.answered()
  }

  /** The footer link: show the banner again so the choice can be changed. */
  openConsent() {
    this.displayConsent = true
    this.consentFloating = true
  }

  /** The footer's link under its line about the painted birds: the list of every plate's credit. */
  showPlateCredits() {
    openPlateCredits(this.dialog)
  }

  /** Whether anything is counted without cookies: the footer then has its line about it. */
  get counting(): boolean {
    return this.count.countsVisits
  }

  /**
   * The footer's line about the count, for good: one short sentence, and the words of the link
   * after it. Nothing where nothing is counted.
   */
  readonly countWords = COUNT_WORDS
}
