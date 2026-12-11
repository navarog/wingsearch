import { AfterViewChecked, ChangeDetectorRef, Component, ElementRef, OnDestroy, OnInit, ViewChild, inject, signal } from '@angular/core'
import { MAT_DIALOG_DATA } from '@angular/material/dialog'
import { select, Store } from '@ngrx/store'
import { Observable } from 'rxjs'
import { first, flatMap, tap } from 'rxjs/operators'
import { AppState, BirdCard, BonusCard, englishOnly, notPrinted } from '../../store/app.interfaces'
import { withEnglish } from '../../store/english-card'
import { compatibleBirdIdsFor, RelatedBonusCard, relatedBonusCards } from '../../store/carousel-bonuses'
import { headingWatcher, scrollKeysTo } from '../../bird-card/card-page-dialog'
import { RulingTexts } from '../../ruling-texts.service'
import { Fill, TranslatePipe } from '../../translate.pipe'
import { WayBackService } from '../../way-back.service'

/**
 * The page of a bonus card, laid out over the whole window as a bird's page is: a bar, a head with
 * the card's name, and one container, "Card", with the card, its appendix entry, its rulings and the
 * bonus cards that go well with it. `DisplayComponent` opens it as a dialog the size of the window.
 * The page does not close itself: "Back" in its bar, Escape and a click beside the page leave the
 * card for where the visitor came from (WayBackService), and the address they end at closes it.
 */
@Component({
  standalone: false,
  selector: 'app-bonus-card-detail',
  templateUrl: './bonus-card-detail.component.html',
  styleUrls: ['../../bird-card/card-page-frame.scss', './bonus-card-detail.component.scss']
})
export class BonusCardDetailComponent implements OnInit, AfterViewChecked, OnDestroy {
  data = inject<{
    card: BonusCard;
}>(MAT_DIALOG_DATA)
  private store = inject<Store<{
    app: AppState;
}>>(Store)
  private changeDetector = inject(ChangeDetectorRef)
  private wayBack = inject(WayBackService)
  private translate = inject(TranslatePipe)
  /** A ruling's text and heading in the site's language, where the language has them. */
  protected readonly rulingTexts = inject(RulingTexts)

  /** Whether a text of a card is the English one, because the language's file has none for it. */
  readonly englishOnly = englishOnly

  // The whole page: it is what scrolls, at every width.
  @ViewChild('content', { read: ElementRef })
  content: ElementRef<HTMLElement>

  /** Whether the bar names the card: only while the page's own heading is out of view. */
  readonly nameInBar = signal(false)

  private heading: Element | null = null
  private headingWatch: IntersectionObserver | null = null
  private keys: { from: HTMLElement, listener: (event: KeyboardEvent) => void } | null = null
  // Whether the press and the release that a click is made of were on the page's own ground.
  private pressedOnGround = false
  private releasedOnGround = false

  bonusCards$: Observable<RelatedBonusCard[]>
  birds: BirdCard[]
  // The template divides each carousel card's shared-bird count by this, so it has to stay on the
  // component even though `relatedBonusCards` derives its own copy.
  compatibleBirdIds: number[]

  ngOnInit(): void {
    this.initBonuses()
  }

  ngAfterViewChecked(): void {
    this.watchHeading()
    // The page opens with the focus on the dialog itself, and the keys that scroll are handed on
    // from there to the page.
    const from = this.content?.nativeElement.closest<HTMLElement>('mat-dialog-container')
    if (from && !this.keys)
      this.keys = scrollKeysTo(() => this.content.nativeElement, from)
  }

  ngOnDestroy(): void {
    this.headingWatch?.disconnect()
    this.keys?.from.removeEventListener('keydown', this.keys.listener)
  }

  // The heading whose leaving the screen puts the card's name into the bar: the page's own, in its head.
  private watchHeading() {
    const page = this.content?.nativeElement
    const heading = page?.querySelector('h1') ?? null
    if (heading === this.heading)
      return
    this.heading = heading
    this.headingWatch?.disconnect()
    this.headingWatch = heading ? headingWatcher(page, heading, out => this.nameInBar.set(out)) : null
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

  // Back to where the visitor came from, which closes the page: see WayBackService.
  leave(press: MouseEvent) {
    this.wayBack.leave(press)
  }

  // Beside the page the ground shows, and a click there leaves the card, as a click beside the card
  // always did. The button has to be pressed there and let go there as well: a click on the page is
  // also what a browser reports when a selection of text is dragged out of the page and let go
  // beside it, and when one is begun beside the page and let go on the text.
  onPress(event: MouseEvent) {
    this.pressedOnGround = event.target === event.currentTarget
    this.releasedOnGround = false
  }

  onRelease(event: MouseEvent) {
    this.releasedOnGround = event.target === event.currentTarget
  }

  onClick(event: MouseEvent) {
    if (this.pressedOnGround && this.releasedOnGround && event.target === event.currentTarget)
      this.leave(event)
    this.pressedOnGround = this.releasedOnGround = false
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
}
