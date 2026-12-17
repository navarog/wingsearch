import {
  AfterViewInit, Component, DestroyRef, ElementRef, Injector, OnInit, ViewChild, afterEveryRender, afterNextRender, inject
} from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { Store } from '@ngrx/store'
import {
  BirdCard, BonusCard, RulingCard, beakFilterOn, isBirdCard, isHummingbirdCard, isBonusCard, isRulingCard
} from '../store/app.interfaces'
import { isRulingsUrl, selectCard, State } from '../store/router'
import { Observable } from 'rxjs'
import { distinctUntilChanged, filter, map, take } from 'rxjs/operators'
import { MatDialog, MatDialogRef } from '@angular/material/dialog'
import { Overlay } from '@angular/cdk/overlay'
import { changeLanguage, resetLanguage, scroll } from '../store/app.actions'
import { BirdCardDetailComponent } from '../bird-card/bird-card-detail/bird-card-detail.component'
import { cardPageDialog, holdWidthBehind, releaseWidthBehind, wishesToLeave } from '../bird-card/card-page-dialog'
import { BonusCardDetailComponent } from '../bonus-card/bonus-card-detail/bonus-card-detail.component'
import { WayBackService } from '../way-back.service'
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router'
import { Title } from '@angular/platform-browser'
import { TranslatePipe } from '../translate.pipe'
import { ListBack, ListPlace, ListPlaceService } from '../list-place'
import { SearchComponent } from '../search/search.component'

// The <title> of src/index.html. A card page (tools/card-pages) is served with that card's own
// title instead; once the person moves off the card they landed on, the tab goes back to this.
export const HOME_TITLE = 'Wingsearch - Wingspan cards search'

/** The mark a bonus card of the Automa's own carries before its name. */
const AUTOMA = /^\[automa\]\s*(.*)$/

interface ListCount { shown: number, found: number }

/**
 * For how long a list that came back from the daily puzzle is brought to its place once more when
 * it begins anew, in milliseconds, unless the visitor touches the page first: a language's file
 * that arrives after the list begins the list anew.
 */
export const PLACE_HELD_FOR = 8000

@Component({
  standalone: false,
  selector: 'app-display',
  templateUrl: './display.component.html',
  styleUrls: ['./display.component.scss']
})
export class DisplayComponent implements OnInit, AfterViewInit {
  private store = inject<Store<State>>(Store)
  dialog = inject(MatDialog)
  private router = inject(Router)
  private route = inject(ActivatedRoute)
  private title = inject(Title)
  private translate = inject(TranslatePipe)
  private destroyRef = inject(DestroyRef)
  private wayBack = inject(WayBackService)
  private overlay = inject(Overlay)
  private injector = inject(Injector)
  private host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement
  private places = inject(ListPlaceService)
  /** The search form the list is drawn in, which shows and hides the filters. A list that is drawn by itself has none. */
  private form = inject(SearchComponent, { optional: true })

  cards$: Observable<(BirdCard | BonusCard | RulingCard)[]>
  selectedCard$: Observable<BirdCard | BonusCard>
  scrollDisabled$: Observable<boolean>
  // What the list's edge is made anew for (display.component.html): the counts of a result.
  result$: Observable<unknown>
  suggestionsFor$: Observable<string | null>
  /** Whether a beak filter is on, which is when the list's bird and hummingbird cards draw their beak mark. */
  beakFilterOn$: Observable<boolean>
  /**
   * How many cards the list shows and how many were found: cards, not rulings, which span the list
   * and stand before the cards. Null where no card was found.
   */
  count$: Observable<ListCount | null>

  @ViewChild('grid', { static: true })
  private grid?: ElementRef<HTMLElement>
  private count: ListCount | null = null

  /**
   * A card's name as its tile says it to a screen reader. A bonus card of the Automa's own carries
   * a mark in its name (`[automa]`), which the card draws as a picture: here it is a word.
   */
  name(card: BirdCard | BonusCard): string {
    const name = isBonusCard(card) ? card['Bonus card'] : card['Common name']
    const own = AUTOMA.exec(name)
    return own ? this.translate.transform('Automa: {name}', { name: own[1] }) : name
  }

  /**
   * The note above cards that are a guess at what was typed: two texts of the translators' sheet
   * round the visitor's own words, as one run of text.
   */
  note(typed: string): string {
    return `${this.translate.transform('No card matches')} “${typed}”. ${this.translate.transform('Showing the closest names instead.')}`
  }

  get noteInEnglish(): boolean {
    return this.translate.inEnglish('No card matches') && this.translate.inEnglish('Showing the closest names instead.')
  }

  private readonly BIRD_DIALOG_ID = '0'
  private readonly BONUS_DIALOG_ID = '1'
  private readonly HUMMINGBIRD_DIALOG_ID = '2'

  selectedCardType: 'bird' | 'hummingbird' | 'bonus' | null = null

  // The first card the app showed: on a card page, the one whose title the HTML was served with.
  private landingCardId: number | undefined

  constructor() {
    this.cards$ = this.store.select(({ app }) => app.displayedCards)
    this.scrollDisabled$ = this.store.select(({ app }) => app.scrollDisabled)
    this.result$ = this.store.select(({ app }) => app.displayedStats)
    this.suggestionsFor$ = this.store.select(({ app }) => app.suggestionsFor)
    this.beakFilterOn$ = this.store.select(({ app }) => beakFilterOn(app))
    this.count$ = this.store.select(({ app }) => app).pipe(
      map(({ displayedCards, displayedCardsHidden }) => {
        const shown = displayedCards.filter(card => !isRulingCard(card)).length
        const found = shown + displayedCardsHidden.filter(card => !isRulingCard(card)).length
        return found ? { shown, found } : null
      }),
      distinctUntilChanged((before, now) => before?.shown === now?.shown && before?.found === now?.found),
    )
    this.selectedCard$ = this.store.select(selectCard)
    // While a dialog is open the page is pinned (MatDialog's block scroll strategy) and reads as
    // scrolled to the top, so the browser saves 0 for every card entry in the history. Left to
    // restore that, Forward to a card put the page back to 0 before the dialog opened, the dialog
    // then saved 0 as the place to return to, and the next Back left the list somewhere else. The
    // mode is stored per history entry, so card entries are made 'manual' (the dialog keeps the
    // list's position) and the list's own entry stays 'auto', which is what keeps the position
    // through a reload or a Back from another site. Set on NavigationEnd, once the entry is current.
    // The rules question page pins the page behind its dialog in the same way, so its entry is
    // 'manual' too.
    // Both subscriptions end with the component: the list is taken off the page while the daily
    // puzzle is shown (AppComponent) and drawn anew afterwards, and a list that is gone must not go
    // on opening dialogs.
    this.router.events.pipe(filter(event => event instanceof NavigationEnd), takeUntilDestroyed()).subscribe((event: NavigationEnd) => {
      const url = event.urlAfterRedirects
      const onCard = url.startsWith('/card/')
      if ('scrollRestoration' in history)
        history.scrollRestoration = onCard || isRulingsUrl(url) ? 'manual' : 'auto'
    })
    // The list says where it stands for as long as it is on the page, and stands again where it
    // stood when it was left for the daily puzzle and a door of the band, a finger's drag or the
    // browser's Back or Forward has led back to it (ListPlaceService).
    this.cards$.pipe(takeUntilDestroyed()).subscribe(cards => this.drawn = cards.length)
    this.destroyRef.onDestroy(this.places.says(() => this.place()))
    this.back = this.places.again()
    if (this.back) {
      // The filters shown or hidden as they were left, before the list is first laid out beside them or across the page.
      this.form?.filtersOpen.set(this.back.filters)
      this.inLanguage(this.back.language)
    }
  }

  /** Where the list is to stand again: handed over when the list is drawn anew after the daily puzzle, and used once. */
  private back: ListBack | null = null
  /** How much of the list is drawn: its cards, and the rulings that stand before them where the list shows its rulings. */
  private drawn = 0

  /**
   * Where the list stands: how far down the page, how much of it is drawn (its cards, and its
   * rulings with them), and whether the filters are shown. Behind a card's page the dialog holds
   * the list at the window's top and keeps its place as an offset.
   */
  private place(): ListPlace {
    const page = document.documentElement
    const pinned = page.classList.contains('cdk-global-scrollblock')
    return {
      y: Math.max(0, Math.round(pinned ? -parseFloat(page.style.top || '0') || 0 : window.scrollY)),
      cards: this.drawn,
      filters: this.form ? this.form.filtersOpen() : true,
    }
  }

  /**
   * The view that came back is in `language`. The page shows another where it was loaded anew on
   * the puzzle, which is drawn in the visitor's own: the list's language is then asked for, as the
   * form asks for the language of a view that Back or Forward brings.
   */
  private inLanguage(language: string) {
    this.store.select(({ app }) => app).pipe(take(1)).subscribe(({ language: shown, query }) => {
      if (shown === language)
        return
      this.store.dispatch(language === 'en'
        ? resetLanguage({ expansion: query.expansion })
        : changeLanguage({ language, expansion: query.expansion, promoPack: query.promoPack }))
    })
  }

  /**
   * Brings the list back to where it stood: what it had drawn, and then the page to its place, once
   * the page is that long.
   *
   * The page is brought there once each time the list has become as whole as it was left, and at
   * no other pass: what scrolls the page afterwards is the visitor's, also where no wheel, touch,
   * pointer or key began it (a screen reader that moves on down the list, a find in the page).
   * A list that begins anew meanwhile, as it does when a language's file arrives after it, is made
   * whole and brought there once more, until the visitor touches the page or presses a key, and no
   * longer than `PLACE_HELD_FOR`.
   *
   * The list says that it stands (ListPlaceService, since December 2026) when it is whole, at its
   * place, and what it waits for has arrived: the faces its texts are set in and its pictures,
   * which a page that was loaded anew on the puzzle asks for only now. A text is as tall as its
   * face makes it, and a symbol takes its room when its file is here, so the list is some pixels
   * longer once they are. The page is not brought anywhere for that: the browser holds it by the
   * list's own box, whose top does not move, and by no ruling or card in the window
   * (display.component.scss), so it stays where it was brought and what stood in the window comes
   * to stand where it stood. A list that is whole and too short for its place, as in a window of
   * another width, stands where it is once nothing more is on its way. And the list says that it
   * stands where the hold ends before.
   */
  private standAgain(place: ListPlace) {
    const touches = ['wheel', 'touchstart', 'pointerdown', 'keydown']
    // Whether the list is as whole as it was left, and whether the page is still to be brought to its place for it.
    let whole = false
    let due = false
    let held = true
    // The latest wait for the list's faces and pictures: an older one says nothing any more.
    let placing = 0
    const letGo = () => {
      if (!held)
        return
      held = false
      touches.forEach(type => window.removeEventListener(type, letGo, true))
      window.clearTimeout(timer)
      list.unsubscribe()
      placed.destroy()
      this.places.stands()
    }
    touches.forEach(type => window.addEventListener(type, letGo, { capture: true, passive: true }))
    const timer = window.setTimeout(letGo, PLACE_HELD_FOR)
    const longEnough = () => document.documentElement.scrollHeight - window.innerHeight >= place.y
    // Once for each time the list has become whole: what scrolls the page afterwards is the visitor's.
    const toItsPlace = () => {
      if (!due || !longEnough())
        return
      due = false
      if (Math.abs(window.scrollY - place.y) > 1)
        window.scrollTo(0, place.y)
    }
    // The list stands once its faces and its pictures are here as well: until then a text can still
    // be set anew and a symbol can still take its room. A text is fitted anew in the frame after its
    // face has arrived (FitTextDirective), so the page is looked at two frames later, and again for
    // as long as something is still on its way. A list that was too short for its place until then
    // is brought there now.
    const whenArrived = () => {
      const turn = ++placing
      this.arrived().then(() => requestAnimationFrame(() => requestAnimationFrame(() => {
        if (!held || turn !== placing)
          return
        if (whole)
          toItsPlace()
        if (this.arriving())
          whenArrived()
        else
          this.places.stands()
      })))
    }
    // The page goes to its place when the list is drawn whole: not before it is long enough to
    // stand there. A list that is whole and too short for its place (a window of another width)
    // stands where it is once nothing more is on its way, and is still brought to its place if it
    // comes to be that long.
    const placed = afterEveryRender(() => {
      if (!due)
        return
      toItsPlace()
      whenArrived()
    }, { injector: this.injector })
    const list = this.store.select(({ app }) => app).pipe(
      map(({ displayedCards, displayedCardsHidden }) => ({
        drawn: displayedCards.length,
        cards: displayedCards.filter(card => !isRulingCard(card)).length,
        more: displayedCardsHidden.length,
      })),
      distinctUntilChanged((before, now) => before.drawn === now.drawn && before.cards === now.cards && before.more === now.more),
    ).subscribe(({ drawn, cards, more }) => {
      const lacks = more ? place.cards - drawn : 0
      if (lacks <= 0) {
        due ||= !whole
        whole = true
        return
      }
      whole = false
      // Exactly what was drawn. The store takes cards by the row: with a card drawn, what a row of
      // as many cards as the list had lacks, in one step. While nothing but rulings is drawn, which
      // stand before the cards and are no cards of a row, it takes a whole page.
      this.store.dispatch(cards ? scroll({ across: cards + lacks, rowOnly: true }) : scroll())
    })
    this.destroyRef.onDestroy(letGo)
  }

  /** The list's pictures that have not arrived yet: a symbol in a text takes its room only when its file is here. */
  private late(): HTMLImageElement[] {
    return Array.from(this.host.querySelectorAll('img')).filter(picture => !picture.complete)
  }

  /** Whether a face or a picture of the list is still on its way. */
  private arriving(): boolean {
    return document.fonts?.status === 'loading' || this.late().length > 0
  }

  /** Ends when the faces that the page's texts ask for are ready and the list's pictures have arrived, or have failed. */
  private arrived(): Promise<unknown> {
    const pictures = this.late().map(picture => new Promise<void>(done => {
      picture.addEventListener('load', () => done(), { once: true })
      picture.addEventListener('error', () => done(), { once: true })
    }))
    return Promise.all([document.fonts?.ready, ...pictures])
  }

  ngOnInit(): void {
    this.selectedCard$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(card => {
      this.restoreHomeTitle(card)
      if (!card) {
        this.dialog.closeAll()
        this.selectedCardType = null
        return
      }

      const newCardType = isBirdCard(card) ? 'bird'
        : isHummingbirdCard(card) ? 'hummingbird'
        : 'bonus'

      if (newCardType === this.selectedCardType) {
        // Update existing dialog
        const dialogId = newCardType === 'bird' ? this.BIRD_DIALOG_ID
          : newCardType === 'hummingbird' ? this.HUMMINGBIRD_DIALOG_ID
          : this.BONUS_DIALOG_ID
        const dialog = this.dialog.getDialogById(dialogId).componentInstance
        dialog.showCard(card)
      } else {
        // Open new dialog
        this.dialog.closeAll()
        this.selectedCardType = newCardType
        if (newCardType === 'bird') {
          this.openBirdDialog(card as BirdCard)
        } else if (newCardType === 'hummingbird') {
          this.openHummingbirdDialog(card as BirdCard)
        } else {
          this.openBonusDialog(card as BonusCard)
        }
      }
    })
  }

  // The app never sets the title itself, so before card pages existed the tab always read
  // HOME_TITLE. Keep the landing card's title only while that card is open: the empty emission
  // before the router has resolved the URL leaves it alone (no dialog is open yet), closing the
  // dialog or moving to another card puts HOME_TITLE back, as it always was.
  private restoreHomeTitle(card: BirdCard | BonusCard | undefined) {
    if (card && this.landingCardId === undefined) this.landingCardId = card.id
    const leftLandingCard = card ? card.id !== this.landingCardId : this.selectedCardType !== null
    if (leftLandingCard && this.title.getTitle() !== HOME_TITLE) this.title.setTitle(HOME_TITLE)
  }

  // A card is open exactly while the address names it, and only the address closes it: `closeAll()`
  // above, when the address has left the card, as on Back. So a card's dialog does not close itself
  // (`disableClose`). What the visitor closes a card with asks to leave it instead: Escape and a
  // click on the backdrop here, the card's own cross and a click beside a page's sheet in the
  // card's component. Leaving is a step back to where the card was opened from (WayBackService),
  // and the address that step ends at closes the card, or shows the card before it in the dialog
  // that is open.
  private leftByTheVisitor(card: MatDialogRef<unknown>) {
    wishesToLeave(card).subscribe(event => this.wayBack.leave(event))
  }

  isBirdCard(card: BirdCard | BonusCard | RulingCard): card is BirdCard {
    return isBirdCard(card)
  }

  isHummingbirdCard(card: BirdCard | BonusCard | RulingCard): card is BirdCard {
    return isHummingbirdCard(card)
  }

  isBonusCard(card: BirdCard | BonusCard | RulingCard): card is BonusCard {
    return isBonusCard(card)
  }

  isRulingCard(card: BirdCard | BonusCard | RulingCard): card is RulingCard {
    return isRulingCard(card)
  }

  // Focus goes to the dialog itself, not to a control in it: a screen reader then reads the dialog's
  // name (the card's, from the heading of each detail template), and nothing in the dialog shows a
  // focus ring after a mouse click. Leaving focus where it was put it on the tile behind the dialog,
  // which MatDialog hides from screen readers while the dialog is open. On close MatDialog puts the
  // focus back on the tile that opened the card. `aria-modal` stays at MatDialog's `false`: it
  // already marks everything outside the dialog `aria-hidden`.
  openBirdDialog(card: BirdCard) {
    this.openPage(card, this.BIRD_DIALOG_ID)
  }

  openHummingbirdDialog(card: BirdCard) {
    this.openPage(card, this.HUMMINGBIRD_DIALOG_ID)
  }

  // A card's page: the dialog, the size of the window, with the page's ground behind it in place of
  // the dimmed list (`cardPageDialog`, which the daily puzzle opens a card with as well).
  private openPage(card: BirdCard | BonusCard, id: string, title?: string) {
    const pages = [this.BIRD_DIALOG_ID, this.HUMMINGBIRD_DIALOG_ID, this.BONUS_DIALOG_ID]
    this.holdListWidth()
    // What pins the list behind the page: the dialog's own way of it, made here so that it can be asked again.
    const pin = this.overlay.scrollStrategies.block()
    // The list's page does not close itself (`leftByTheVisitor`): the address closes it.
    const page = this.dialog.open<unknown>(id === this.BONUS_DIALOG_ID ? BonusCardDetailComponent : BirdCardDetailComponent,
      { ...cardPageDialog(id, { card }, title), disableClose: true, scrollStrategy: pin })
    this.leftByTheVisitor(page)
    let open = true
    page.afterClosed().subscribe(() => {
      open = false
      if (pages.every(other => other === id || !this.dialog.getDialogById(other)))
        this.releaseListWidth()
    })
    // A dialog pins what is behind it only where that is taller than the window as the dialog opens. The router
    // can come to a card's address before the list is drawn: from the daily puzzle, whose page stands in the
    // list's place. In a window that the band, the two rows and the footer do not fill, the page is then no
    // taller than the window, nothing is pinned, and the list grows under the open card. So the pin is asked
    // for once more when the list has been drawn. It does nothing where the page is pinned already, and what
    // it pins the dialog lets go of when it closes.
    afterNextRender(() => { if (open) pin.enable() }, { injector: this.injector })
  }

  // While a page is open the window's scrollbar is the page's: the list gives its own up
  // (`styles.scss`), where a dialog leaves it standing as an empty track, which stood beside the
  // page's. The window is then wider by that scrollbar, and the list, left alone, would be laid out
  // again that much wider, every card's text fitted anew, when a page opens and once more when it
  // closes: over three seconds each with the whole list scrolled in, against under half a second.
  // So the list is held at the width it has until the page has closed and its scrollbar is back.
  private holdListWidth() {
    holdWidthBehind(document)
  }

  // The scrollbar has to be back before the list is let go: a browser finds out that a window needs
  // one by laying the page out without it first, and that pass is the whole list at the wider width
  // again unless the list is still held. Asking for a measure is what makes the browser do it now.
  private releaseListWidth() {
    releaseWidthBehind(document)
  }

  // A bonus card's page: the same dialog, named by its own heading.
  openBonusDialog(card: BonusCard) {
    this.openPage(card, this.BONUS_DIALOG_ID, 'bonus-dialog-title')
  }

  // While cards are still to come, the list's last row is whole: a short row would read as the
  // list's end. The store shows a page of cards without knowing how many stand in a row, so the
  // list looks whenever its cards or its columns change, and asks for what the last row lacks.
  // The columns change with the window's width and with the filters beside the list, each of
  // which changes the grid's box.
  ngAfterViewInit(): void {
    // Not while the view is first drawn, when the store answers at once: the watcher looks then.
    let drawn = false
    this.count$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(count => {
      this.count = count
      if (drawn) this.wholeRow()
    })
    drawn = true
    if (this.back)
      this.standAgain(this.back)
    else
      // A list that is drawn anew stands as it is drawn.
      this.places.stands()
    this.back = null
    if (typeof ResizeObserver === 'undefined') return
    const rows = new ResizeObserver(() => this.wholeRow())
    rows.observe(this.grid.nativeElement)
    this.destroyRef.onDestroy(() => rows.disconnect())
  }

  /** How many cards stand in a row of the list: the columns its stylesheet gives it now (0 while it is not laid out). */
  private across(): number {
    const columns = getComputedStyle(this.grid.nativeElement).gridTemplateColumns.split(' ')
    return columns.every(column => column.endsWith('px')) ? columns.length : 0
  }

  private wholeRow() {
    const across = this.across()
    if (this.count && across && this.count.shown < this.count.found && this.count.shown % across)
      this.store.dispatch(scroll({ across, rowOnly: true }))
  }

  onScroll() {
    // A list that is not drawn takes no cards. In a narrow window the open filters stand in the
    // list's place (search.component.html), and a scroll of the page is then a scroll of the filters:
    // to the library that tells of a scroll near the list's end, a list without a box always ends in view.
    if (!this.host.offsetParent) {
      return
    }
    this.store.dispatch(scroll({ across: this.across() || 1 }))
  }
}
