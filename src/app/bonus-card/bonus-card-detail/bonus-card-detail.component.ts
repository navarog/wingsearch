import { DOCUMENT } from '@angular/common'
import { ChangeDetectorRef, Component, ElementRef, OnInit, ViewChild, inject, signal } from '@angular/core'
import { MAT_DIALOG_DATA } from '@angular/material/dialog'
import { select, Store } from '@ngrx/store'
import { Observable } from 'rxjs'
import { first, flatMap, tap } from 'rxjs/operators'
import { AppState, BirdCard, BonusCard, englishOnly, notPrinted } from '../../store/app.interfaces'
import { withEnglish } from '../../store/english-card'
import { compatibleBirdIdsFor, RelatedBonusCard, relatedBonusCards } from '../../store/carousel-bonuses'
import { enterPressesOnce } from '../../held-enter'
import { RulingTexts } from '../../ruling-texts.service'
import { Fill, TranslatePipe } from '../../translate.pipe'
import { WayBackService } from '../../way-back.service'

@Component({
  standalone: false,
  selector: 'app-bonus-card-detail',
  templateUrl: './bonus-card-detail.component.html',
  styleUrls: ['./bonus-card-detail.component.scss']
})
export class BonusCardDetailComponent implements OnInit {
  data = inject<{
    card: BonusCard;
}>(MAT_DIALOG_DATA)
  private store = inject<Store<{
    app: AppState;
}>>(Store)
  private changeDetector = inject(ChangeDetectorRef)
  private wayBack = inject(WayBackService)
  private document = inject(DOCUMENT)
  private translate = inject(TranslatePipe)
  /** A ruling's text and heading in the site's language, where the language has them. */
  protected readonly rulingTexts = inject(RulingTexts)

  /** Whether a text of a card is the English one, because the language's file has none for it. */
  readonly englishOnly = englishOnly

  @ViewChild('cardWrapper', { read: ElementRef })
  cardWrapper: ElementRef
  @ViewChild('carousel', { read: ElementRef })
  carousel: ElementRef
  // What scrolls on a phone, where the card and its rulings are one column.
  @ViewChild('content', { read: ElementRef })
  content: ElementRef

  layout: 'desktop' | 'mobile'
  bonusCards$: Observable<RelatedBonusCard[]>
  birds: BirdCard[]
  // The template divides each carousel card's shared-bird count by this, so it has to stay on the
  // component even though `relatedBonusCards` derives its own copy.
  compatibleBirdIds: number[]

  ngOnInit(): void {
    this.layout = this.calculateLayout(window.innerWidth)
    this.initBonuses()
  }

  // How `DisplayComponent` moves an open dialog to another card of the same kind. The component is
  // OnPush, and assigning `data` from outside is not an input binding, so nothing would mark the
  // view for a check: the dialog kept the previous card whenever the change came from the address
  // (Back, Forward) rather than from a click inside the dialog, which marks it as a side effect.
  showCard(card: BonusCard) {
    // Another card, or this one with other texts: it is shown as the language has it.
    this.own = null
    this.names.set('')
    this.data = { card }
    this.initBonuses()
    this.changeDetector.markForCheck()
  }

  // Back to where the visitor came from, which closes the dialog: see WayBackService.
  leave(press: MouseEvent) {
    this.wayBack.leave(press)
  }

  // A key on the cross. An Enter that pressed it presses nothing else while it is held, as on the
  // cross of a card's page: the keyboard is on the cross of the card before by the time it repeats.
  onKey(key: KeyboardEvent) {
    enterPressesOnce(key, this.document.defaultView)
  }

  initBonuses() {
    this.bonusCards$ = this.store.pipe(
      select(({ app }) => app.birdCards),
      first(),
      tap(birds => {
        this.birds = birds
        this.compatibleBirdIds = compatibleBirdIdsFor(birds, this.data.card)
      }),
      flatMap(() => this.store.select(({ app }) =>
        relatedBonusCards(app.bonusCards, this.birds, app.expansion, this.data.card)))
    )
    this.cardWrapper?.nativeElement.scroll(0, 0)
    this.carousel?.nativeElement.scroll(0, 0)
    this.content?.nativeElement.scroll(0, 0)
  }

  /**
   * The card as the language has it, while the dialog shows its texts that are not a printed
   * edition's in English ("Show the English text" in the note on those texts). `data.card` is then
   * the card with those texts in English, which is what the dialog draws.
   */
  private own: BonusCard | null = null

  /** The texts the open note names, which are tinted while it is open (`data-names` on the card's wrapper). */
  readonly names = signal('')

  /** The card the note on its texts is about: the language's own, whatever the dialog shows. */
  get noted(): BonusCard {
    return this.own ?? this.data.card
  }

  /** Whether the card has a text that is not a printed edition's, and so a note. */
  get hasNote(): boolean {
    return notPrinted(this.noted).length > 0
  }

  get showsEnglish(): boolean {
    return this.own !== null
  }

  /** Shows the texts the note names in English, in place, or in the language again. */
  showEnglish(english: boolean) {
    const card = this.noted
    this.own = english ? card : null
    this.data = { card: english ? withEnglish(card) : card }
    this.changeDetector.markForCheck()
  }

  /** A text of the interface in the site's language, where the template needs it as a string. */
  words(text: string, fill?: Fill): string {
    return this.translate.transform(text, fill)
  }

  /** Whether such a text is shown in English inside another language. */
  english(text: string): boolean {
    return this.translate.inEnglish(text)
  }

  // The card and carousel sizes are pure CSS now; only the layout switch is left, and it has to
  // stay in TypeScript because the template branches on it (the stats strip moves inside the card
  // on mobile, and the close-target column disappears).
  onResize(event) {
    this.layout = this.calculateLayout(event.target.innerWidth)
  }

  calculateLayout(width): 'desktop' | 'mobile' {
    if (width < 600)
      return 'mobile'
    else
      return 'desktop'
  }
}
