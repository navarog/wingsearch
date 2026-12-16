import { DOCUMENT, Location } from '@angular/common'
import {
  Component, ElementRef, EmbeddedViewRef, Injector, OnInit, TemplateRef, Type, ViewContainerRef, afterNextRender, effect, inject, signal,
  viewChild,
} from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { MatDialog } from '@angular/material/dialog'
import { MatIconRegistry } from '@angular/material/icon'
import { DomSanitizer, Title } from '@angular/platform-browser'
import { NavigationEnd, Router } from '@angular/router'
import { filter } from 'rxjs/operators'
import { FileKind, cardNumber } from './count-families'
import { CountList } from './count-list'
import { COUNT_WORDS, CountService, knownAddress, pageKind } from './count.service'
import { SHELL_WORDS, dailyTitle, isDailyUrl } from './daily/daily-route'
import { HOME_TITLE } from './display/display.component'
import { LeftBehind } from './left-behind'
import { ListPlaceService } from './list-place'
import { NewVersion } from './new-version/new-version.service'
import { bandAbovePuzzle } from './page-swipe/band-beside'
import { KeptList } from './page-swipe/kept-list'
import { DRAWN_BESIDE, PageSwipe } from './page-swipe/page-swipe.service'
import { SwipePage } from './page-swipe/swipe-rules'
import { openPlateCredits } from './plates/plate-credits-dialog.component'
import { SITE_BUILD } from './site-stamp'
import { rulesPage } from './store/rules-page'
import { TranslatePipe } from './translate.pipe'
import { ADDRESS_BAR } from './view-address.service'

/** The kind a file of the puzzle's code is counted as when it does not arrive. */
const PUZZLE_CODE: FileKind = 'birdle'

@Component({
  standalone: false,
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.scss']
})
export class AppComponent implements OnInit {
  private leftBehind = inject(LeftBehind)
  private count = inject(CountService)
  private router = inject(Router)
  private dialog = inject(MatDialog)
  private tabTitle = inject(Title)
  private lookup = inject(TranslatePipe)
  private document = inject(DOCUMENT)
  private host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement
  private views = inject(ViewContainerRef)
  private injector = inject(Injector)
  private places = inject(ListPlaceService)
  private bar = inject(ADDRESS_BAR)
  private swipe = inject(PageSwipe)

  title = 'wingsearch'

  /**
   * Whether the address is the daily puzzle's. Then the page is the puzzle, in place of the search
   * panel and the list, and not a layer over them: the page scrolls as a page does, which is what
   * keeps the guess box in sight above a phone's keyboard, and a first visit to it does not draw
   * the list behind it. Read from the address at once, because the router has not looked at it
   * yet when the first screen is drawn.
   */
  readonly onDaily = signal(isDailyUrl(inject(Location).path()))
  /** The puzzle's page, once its code has arrived. It is not in the list's first load. */
  readonly dailyPage = signal<Type<unknown> | null>(null)
  readonly dailyFailed = signal(false)
  readonly dailyWords = SHELL_WORDS

  /**
   * The puzzle under its band, as it is drawn beside the list while a finger drags the list away
   * (PageSwipe): a part of this template that is drawn into the drag's own layer, outside the page.
   */
  private readonly puzzleBeside = viewChild.required<TemplateRef<unknown>>('puzzleBeside')
  private besideView: EmbeddedViewRef<unknown> | null = null
  /** What a puzzle's page that is drawn beside the list is made with: it is told that it is not the page yet. */
  readonly beside = Injector.create({ providers: [{ provide: DRAWN_BESIDE, useValue: true }], parent: this.injector })
  /** The list's page as it was left for the puzzle, to be shown beside the puzzle while a finger drags the puzzle away. */
  private kept: KeptList | null = null

  constructor() {
    const registry = inject(MatIconRegistry)
    const sanitizer = inject(DomSanitizer)

    registry.addSvgIcon('externalLink', sanitizer.bypassSecurityTrustResourceUrl('assets/icons/svg/external-link.svg'))

    // A new version of the site: the page asks the service worker for one and takes it by one load of
    // its own. Nothing where the worker is not: a development build, a spec, a browser without one.
    inject(NewVersion).follow()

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
    // The page the router is at, without what follows its path. What lies over a card's page at the
    // card's address with something after it (the place that says what a hand-made picture is asked
    // to be) is no other page: the card never left, so going there and back is no view of a card.
    let at: string | null = null
    this.router.events
      .pipe(filter(event => event instanceof NavigationEnd), takeUntilDestroyed())
      .subscribe((event: NavigationEnd) => {
        this.showDaily(isDailyUrl(event.urlAfterRedirects))
        const path = event.urlAfterRedirects.replace(/[?#].*$/s, '')
        if (path !== at)
          this.count.page(pageKind(event.urlAfterRedirects))
        at = path
        this.count.drawn(pageKind(event.urlAfterRedirects), cardNumber(event.urlAfterRedirects))
        if (!knownAddress(event.urlAfterRedirects))
          this.count.met('address-unknown')
      })
    // And whether the list shows no card, once it has rested.
    inject(CountList).follow()
    // On a touch screen a finger that drags the list's page sideways leads to Birdle, and back:
    // the page follows the finger, and the other page is drawn beside it.
    this.swipe.follow({
      root: this.host,
      page: () => this.shown(),
      beside: (to, layer) => this.drawBeside(to, layer),
      gone: () => this.takeBeside(),
    })
  }

  /** The page a finger can drag away: the list's at the list's own address, Birdle's at its own, and no other. */
  private shown(): SwipePage | null {
    const kind = pageKind(this.router.url)
    return this.onDaily() ? kind === 'birdle' ? 'puzzle' : null : kind === 'list' ? 'list' : null
  }

  /**
   * Draws the page a drag leads to into the drag's layer. The puzzle is the puzzle itself under
   * its band, told that it is not the page yet; its code is asked for now, and until it has
   * arrived the layer shows the room the page shows while it waits. The list is the list as it was
   * left for this entry of the puzzle, where that was kept; where it was not (the page was loaded
   * anew on the puzzle, or an address opened it), the layer stays the page's plain ground, and the
   * list is seen when it is drawn.
   */
  private drawBeside(to: SwipePage, layer: HTMLElement) {
    if (to === 'puzzle') {
      this.loadDaily()
      const view = this.besideView = this.views.createEmbeddedView(this.puzzleBeside())
      view.detectChanges()
      // Above the puzzle's room, the band as it stands above the puzzle: a copy of the page's own.
      const band = this.host.querySelector('app-site-band')
      const screen = view.rootNodes.find(node => node instanceof HTMLElement) as HTMLElement | undefined
      if (band)
        screen?.prepend(bandAbovePuzzle(band))
      layer.append(...view.rootNodes)
    } else if (this.kept?.fits(this.bar.left()))
      this.kept.show(layer)
  }

  /** Takes out of the drag's layer what was drawn into it. */
  private takeBeside() {
    this.besideView?.destroy()
    this.besideView = null
    this.kept?.hide()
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
    // The list's page as it stands, read before the list is taken off the page: kept for a finger
    // that drags the puzzle away again (KeptList). Only where a finger has touched the page.
    const kept = daily && this.swipe.touched ? KeptList.of(this.document, this.host, this.places.now()) : null
    // A list that was kept is the list of the puzzle's entry that is left now: it is shown no more
    // once the drag that showed it is over, and no later drag shows it.
    this.kept = null
    this.onDaily.set(daily)
    if (kept)
      // The list is off the page, and the puzzle's entry has been given what was left for it.
      afterNextRender(() => {
        kept.settle(this.bar.left())
        if (this.onDaily())
          this.kept = kept
      }, { injector: this.injector })
    if (daily) {
      // A card's dialog that Back or Forward left behind belongs to the list.
      this.dialog.closeAll()
      this.loadDaily()
    }
    // The puzzle's own page is served with its own title (tools/card-pages); inside the app the
    // tab follows the page the same way.
    this.tabTitle.setTitle(daily ? this.dailyTitle() : HOME_TITLE)
    // Either page starts at its top: the list is drawn anew, and the link to the puzzle is there.
    // A list that was left for the puzzle and that a door of the band leads back to is then
    // brought to where it stood, once it is drawn (DisplayComponent).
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
    // What the site stored or let be stored while it asked a cookie question, and no longer uses.
    this.leftBehind.clear()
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

  /** The stamp of the build the page's scripts are of, which the footer's last line shows. */
  readonly stamp = SITE_BUILD
}
