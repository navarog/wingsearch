import { Component, DestroyRef, OnInit, inject } from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { Store } from '@ngrx/store'
import {
  BirdCard, BonusCard, RulingCard, isBirdCard, isHummingbirdCard, isBonusCard, isRulingCard
} from '../store/app.interfaces'
import { isRulingsUrl, selectCard, State } from '../store/router'
import { Observable } from 'rxjs'
import { filter } from 'rxjs/operators'
import { MatDialog } from '@angular/material/dialog'
import { scroll } from '../store/app.actions'
import { BirdCardDetailComponent } from '../bird-card/bird-card-detail/bird-card-detail.component'
import { TO_THE_LIST } from '../bird-card/card-page-bar/card-page-bar.component'
import { BonusCardDetailComponent } from '../bonus-card/bonus-card-detail/bonus-card-detail.component'
import { AnalyticsService } from '../analytics.service'
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router'
import { Title } from '@angular/platform-browser'
import { TranslatePipe } from '../translate.pipe'

// The <title> of src/index.html. A card page (tools/card-pages) is served with that card's own
// title instead; once the person moves off the card they landed on, the tab goes back to this.
export const HOME_TITLE = 'Wingsearch - Wingspan cards search'

@Component({
  standalone: false,
  selector: 'app-display',
  templateUrl: './display.component.html',
  styleUrls: ['./display.component.scss']
})
export class DisplayComponent implements OnInit {
  private store = inject<Store<State>>(Store)
  dialog = inject(MatDialog)
  private analytics = inject(AnalyticsService)
  private router = inject(Router)
  private route = inject(ActivatedRoute)
  private title = inject(Title)
  private translate = inject(TranslatePipe)
  private destroyRef = inject(DestroyRef)

  cards$: Observable<(BirdCard | BonusCard | RulingCard)[]>
  selectedCard$: Observable<BirdCard | BonusCard>
  scrollDisabled$: Observable<boolean>
  suggestionsFor$: Observable<string | null>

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

  // The page a card was opened from, which is where closing its dialog goes back to: the list, or
  // the rules question page whose results linked to the card. It is the router's address, which
  // holds no question; RulingFinderLinkComponent puts the question the reader left back.
  private returnUrl = '/'

  constructor() {
    this.cards$ = this.store.select(({ app }) => app.displayedCards)
    this.scrollDisabled$ = this.store.select(({ app }) => app.scrollDisabled)
    this.suggestionsFor$ = this.store.select(({ app }) => app.suggestionsFor)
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
      if (!onCard) this.returnUrl = url
    })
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

  // A card's dialog was closed. By the person, the address still names the card, and closing is
  // leaving it. By `closeAll()` above, the address has already moved off the card (Back), and going
  // anywhere from here would undo that: Back to a rules question used to end on the list, and Back
  // to the daily puzzle that linked to the card would.
  private leaveCard() {
    if (this.selectedCardType !== null) this.router.navigateByUrl(this.returnUrl)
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

  // A bird's or a hummingbird's page: the dialog, the size of the window, with the site's background
  // behind it in place of the dimmed list. The size is the overlay's own (`100%`), not the window's
  // (`100vw`).
  private openPage(card: BirdCard, id: string) {
    const pages = [this.BIRD_DIALOG_ID, this.HUMMINGBIRD_DIALOG_ID]
    this.holdListWidth()
    this.dialog.open(BirdCardDetailComponent, {
      // The page is told whether it was opened from a rules question: the way back in its bar then
      // reads "Back to the question" and closes the page as Close does.
      data: { card, fromQuestion: isRulingsUrl(this.returnUrl) },
      panelClass: ['card-detail-panel', 'card-page-panel'],
      backdropClass: 'card-page-backdrop',
      closeOnNavigation: false,
      height: '100%',
      width: '100%',
      maxWidth: '100%',
      id,
      autoFocus: 'dialog',
      ariaLabelledBy: 'bird-dialog-title',
    }).afterClosed().subscribe(how => {
      if (pages.every(other => other === id || !this.dialog.getDialogById(other)))
        this.releaseListWidth()
      if (![...pages, this.BONUS_DIALOG_ID].every(other => other === id || !this.dialog.getDialogById(other)))
        return
      // "All cards" in the page's bar leads to the list, as it says. Closed in any other way, the card
      // goes back to where it was opened from. On a card that was opened from a rules question the
      // bar has no "All cards": its way back names the question and closes the page the other way.
      if (how === TO_THE_LIST) this.router.navigateByUrl('/')
      else this.leaveCard()
    })
  }

  // While a page is open the window's scrollbar is the page's: the list gives its own up
  // (`styles.scss`), where a dialog leaves it standing as an empty track, which stood beside the
  // page's. The window is then wider by that scrollbar, and the list, left alone, would be laid out
  // again that much wider, every card's text fitted anew, when a page opens and once more when it
  // closes: over three seconds each with the whole list scrolled in, against under half a second.
  // So the list is held at the width it has until the page has closed and its scrollbar is back.
  private holdListWidth() {
    const body = document.body
    if (!body.style.width)
      body.style.width = `${body.getBoundingClientRect().width}px`
  }

  // The scrollbar has to be back before the list is let go: a browser finds out that a window needs
  // one by laying the page out without it first, and that pass is the whole list at the wider width
  // again unless the list is still held. Asking for a measure is what makes the browser do it now.
  private releaseListWidth() {
    document.documentElement.getBoundingClientRect()
    document.body.style.removeProperty('width')
  }

  openBonusDialog(card: BonusCard) {
    this.dialog.open(BonusCardDetailComponent, {
      data: { card },
      panelClass: 'card-detail-panel',
      closeOnNavigation: false,
      height: '100vh',
      width: '80vw',
      maxWidth: '80vw',
      id: this.BONUS_DIALOG_ID,
      autoFocus: 'dialog',
      ariaLabelledBy: 'bonus-dialog-title',
    }).afterClosed().subscribe(() => {
      if (!this.dialog.getDialogById(this.BIRD_DIALOG_ID)
          && !this.dialog.getDialogById(this.HUMMINGBIRD_DIALOG_ID))
        this.leaveCard()
    })
  }

  onScroll() {
    this.store.dispatch(scroll())
    this.analytics.sendEvent('Scroll cards', { event_category: 'engagement' })
  }
}
