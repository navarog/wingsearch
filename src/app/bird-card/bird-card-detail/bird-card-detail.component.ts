import { ChangeDetectorRef, Component, ElementRef, OnInit, ViewChild, inject } from '@angular/core'
import { MAT_DIALOG_DATA } from '@angular/material/dialog'
import { Store } from '@ngrx/store'
import { combineLatest, Observable } from 'rxjs'
import { map } from 'rxjs/operators'
import { AppState, BirdCard, BonusCard } from '../../store/app.interfaces'
import { compatibleBonusCards } from '../../store/carousel-bonuses'
import { DomSanitizer } from '@angular/platform-browser'
import { beakDirectionIcons, fanArtBeakDiffers, hasFanArtCard } from '../../store/fan-art'

@Component({
  standalone: false,
  selector: 'app-bird-card-detail',
  templateUrl: './bird-card-detail.component.html',
  styleUrls: ['./bird-card-detail.component.scss']
})
export class BirdCardDetailComponent implements OnInit {
  data = inject<{
    card: BirdCard;
}>(MAT_DIALOG_DATA)
  private store = inject<Store<{
    app: AppState;
}>>(Store)
  private changeDetector = inject(ChangeDetectorRef)
  private sanitizer = inject(DomSanitizer)

  @ViewChild('cardWrapper', { read: ElementRef })
  cardWrapper: ElementRef
  @ViewChild('carousel', { read: ElementRef })
  carousel: ElementRef
  // What scrolls on a phone, where the card and its rulings are one column.
  @ViewChild('content', { read: ElementRef })
  content: ElementRef

  layout: 'desktop' | 'mobile'
  bonusCards$: Observable<BonusCard[]>

  ngOnInit(): void {
    this.layout = this.calculateLayout(window.innerWidth)
    this.initBonuses()
  }

  // How `DisplayComponent` moves an open dialog to another card of the same kind. The component is
  // OnPush, and assigning `data` from outside is not an input binding, so nothing would mark the
  // view for a check: the dialog kept the previous card whenever the change came from the address
  // (Back, Forward) rather than from a click inside the dialog, which marks it as a side effect.
  showCard(card: BirdCard) {
    this.data = { card }
    this.initBonuses()
    this.changeDetector.markForCheck()
  }

  // Getters rather than fields set in ngOnInit: `DisplayComponent` reuses an open dialog for the next
  // bird by replacing `data`, so anything worked out once would describe the previous card.
  get hasFanArtCard(): boolean {
    return hasFanArtCard(this.data.card)
  }

  get fanArtBeakDiffers(): boolean {
    return fanArtBeakDiffers(this.data.card)
  }

  get fanArtBeakIcons(): string {
    return beakDirectionIcons(this.data.card['Fan art beak direction'])
  }

  get regularBeakIcons(): string {
    return beakDirectionIcons(this.data.card['Beak direction'])
  }

  // Three separate `select` calls rather than one projector returning an object: each is memoised on
  // reference, and `app.expansion` only gets a new identity when the user actually changes
  // expansions, so a keystroke behind the dialog does not recompute 28 percentages over 747 birds.
  initBonuses() {
    this.bonusCards$ = combineLatest([
      this.store.select(({ app }) => app.bonusCards),
      this.store.select(({ app }) => app.birdCards),
      this.store.select(({ app }) => app.expansion),
    ]).pipe(
      map(([bonusCards, birdCards, expansion]) =>
        compatibleBonusCards(bonusCards, birdCards, expansion, this.data.card))
    )
    this.cardWrapper?.nativeElement.scroll(0, 0)
    this.carousel?.nativeElement.scroll(0, 0)
    this.content?.nativeElement.scroll(0, 0)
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
