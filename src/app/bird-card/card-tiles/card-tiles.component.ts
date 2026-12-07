import { Component, Input, inject } from '@angular/core'
import { BirdCard, englishOnly } from '../../store/app.interfaces'
import {
  continentsOf, foodCostIcons, habitatIcons, nestIcon, POWER_TITLES, powerIcons, wingspanText
} from '../../store/card-words'
import { beakDirectionIcons } from '../../store/fan-art'
import { TranslatePipe } from '../../translate.pipe'

/**
 * What a bird's card says, a tile each, in the card's own symbols and numbers, and under them the
 * card's power in words. On the card's page it is inside a fold, which is closed when the page opens.
 */
@Component({
  standalone: false,
  selector: 'app-card-tiles',
  templateUrl: './card-tiles.component.html',
  styleUrls: ['./card-tiles.component.scss']
})
export class CardTilesComponent {
  private translate = inject(TranslatePipe)

  @Input()
  card: BirdCard

  // For the words that open the power. Through the lookup's `transform()`, which follows a language
  // file that arrives after the page is drawn, as it does on a card's own address.
  words(text: string): string {
    return this.translate.transform(text)
  }

  get habitats(): string {
    return habitatIcons(this.card)
  }

  get foodCost(): string {
    return foodCostIcons(this.card)
  }

  get nest(): string {
    return nestIcon(this.card)
  }

  get wingspan(): string {
    return wingspanText(this.card)
  }

  get beak(): string {
    return beakDirectionIcons(this.card['Beak direction'])
  }

  get continents(): { name: string, icon: string }[] {
    return continentsOf(this.card)
  }

  /** The power's text, in the language of the card; nothing for a bird that has no power. */
  get power(): string {
    return this.card.Color && this.card['Power text'] ? String(this.card['Power text']) : ''
  }

  /** The words the card opens its power with, which say its kind: a brown power is "when activated". */
  get powerTitle(): string {
    return this.words(POWER_TITLES[this.card.Color])
  }

  /** Whether those words are English inside another language: the language has no row for them. */
  get powerTitleEnglish(): boolean {
    return this.translate.inEnglish(POWER_TITLES[this.card.Color])
  }

  /** Whether a text of the card is the English one, because the language's file has none for this card. */
  readonly englishOnly = englishOnly

  get powerIcons(): string {
    return powerIcons(this.card)
  }
}
