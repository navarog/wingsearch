import { Component, ElementRef, OnDestroy, OnInit, Input, inject, signal } from '@angular/core'
import { Observable } from 'rxjs'
import { Store } from '@ngrx/store'
import { BirdCard, AppState, GroupType, BenefitType, englishOnly } from '../store/app.interfaces'
import { TranslatePipe } from '../translate.pipe'
import { cardArtUrl } from '../store/asset-packs'
import { NearScreen } from '../near-screen'
import { beakDirectionIcons } from '../store/fan-art'

@Component({
  standalone: false,
  selector: 'app-hummingbird-card',
  templateUrl: './hummingbird-card.component.html',
  styleUrls: ['./hummingbird-card.component.scss']
})
export class HummingbirdCardComponent implements OnInit, OnDestroy {
  private translate = inject(TranslatePipe)
  private nearScreen = inject(NearScreen)
  private host = inject<ElementRef<HTMLElement>>(ElementRef)
  private store = inject<Store<{
    app: AppState;
}>>(Store)

  @Input()
  card: BirdCard

  /**
   * See BirdCardComponent: whether the card draws its beak mark. The card of a hummingbird's page
   * always does, a card of the list while a beak filter is on.
   */
  @Input()
  showBeakDirection = false

  /** See BirdCardComponent: a card of the list asks for its bird's picture when it comes near the screen. */
  @Input()
  artWhenNear = false

  /** Whether the card paints its bird yet. */
  readonly paintsBird = signal(true)
  private endWait = () => {}

  assetPack$: Observable<string>

  parameters$: { [key: string]: { Value: unknown }}

  readonly englishOnly = englishOnly

  /** A text of the interface as a plain string, for a binding that takes one. */
  words(text: string): string {
    return this.translate.transform(text)
  }

  ngOnInit(): void {
    this.assetPack$ = this.store.select(({ app }) => app.assetPack)
    if (this.artWhenNear) {
      this.paintsBird.set(false)
      this.endWait = this.nearScreen.watch(this.host.nativeElement, () => this.paintsBird.set(true))
    }
    this.store.select(({ app }) => app.parameters)
      .subscribe(parameters =>
      {
        this.parameters$ = parameters
      })
  }

  ngOnDestroy(): void {
    this.endWait()
  }

  /**
   * The card's picture, as the style of its wrapper: the chosen pack's where it has this bird, else
   * the silhouette. None yet for a card of the list that has not come near the screen.
   */
  getBirdSilhouette(assetPack: string): string | null {
    return this.paintsBird() ? `background-image: url(${cardArtUrl(assetPack, this.card.id)})` : null
  }

  /** See BirdCardComponent: the printed card's direction, whatever picture the card is painted with. */
  get printedBeakIcons(): string {
    return beakDirectionIcons(this.card['Beak direction'])
  }

  displayName(card: BirdCard): string {
    const showBonusCardsMatchSymbols: boolean = this.parameters$['Show bonus cards match symbols'].Value as unknown as boolean
    let bonusIcons = ''
    if (showBonusCardsMatchSymbols) {
      if (card.Anatomist) {
        bonusIcons += ' [anatomist]'
      }
      if (card.Cartographer) {
        bonusIcons += ' [cartographer]'
      }
      if (card.Photographer) {
        bonusIcons += ' [photographer]'
      }
    }
    return card['Common name'] + ' ' + bonusIcons
  }

  getGroupIcon() {
    const groupMap = {
      [GroupType.Bee]: 'bee',
      [GroupType.Brilliant]: 'brilliant',
      [GroupType.Emerald]: 'emerald',
      [GroupType.Mango]: 'mango',
      [GroupType.Topaz]: 'topaz'
    }

    // The name of the group's picture, and of its file: not a text, so not one to translate.
    return groupMap[this.card.Group]
  }

  getBenefitIcon() {
    return this.card.Benefit === BenefitType.Row ? 'row_benefit' : this.card.Benefit
  }
}
