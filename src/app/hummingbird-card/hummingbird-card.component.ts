import { Component, OnInit, Input, inject } from '@angular/core'
import { Observable } from 'rxjs'
import { Store } from '@ngrx/store'
import { BirdCard, AppState, GroupType, BenefitType, englishOnly } from '../store/app.interfaces'
import { TranslatePipe } from '../translate.pipe'
import { cardArtUrl, showsPlate } from '../store/asset-packs'
import { beakDirectionIcons } from '../store/fan-art'

@Component({
  standalone: false,
  selector: 'app-hummingbird-card',
  templateUrl: './hummingbird-card.component.html',
  styleUrls: ['./hummingbird-card.component.scss']
})
export class HummingbirdCardComponent implements OnInit {
  private translate = inject(TranslatePipe)
  private store = inject<Store<{
    app: AppState;
}>>(Store)

  @Input()
  card: BirdCard

  assetPack$: Observable<string>

  parameters$: { [key: string]: { Value: unknown }}

  readonly englishOnly = englishOnly

  /** A text of the interface as a plain string, for a binding that takes one. */
  words(text: string): string {
    return this.translate.transform(text)
  }

  ngOnInit(): void {
    this.assetPack$ = this.store.select(({ app }) => app.assetPack)
    this.store.select(({ app }) => app.parameters)
      .subscribe(parameters =>
      {
        this.parameters$ = parameters
      })
  }

  /** The card's picture, as the style of its wrapper: the chosen pack's where it has this bird, else the silhouette. */
  getBirdSilhouette(assetPack: string): string {
    return `background-image: url(${cardArtUrl(assetPack, this.card.id)})`
  }

  /** See BirdCardComponent: a plate may face the other way than the printed card. */
  plateShown(assetPack: string): boolean {
    return showsPlate(assetPack, this.card.id)
  }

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
