import { Component, Input, inject } from '@angular/core'
import { BirdCard } from '../../store/app.interfaces'
import { continentsOf, foodCostIcons, habitatIcons, nestIcon, wingspanText } from '../../store/card-words'
import { beakDirectionIcons } from '../../store/fan-art'
import { TranslatePipe } from '../../translate.pipe'

/**
 * What a bird's card says, a tile each, in the card's own symbols and numbers. On the card's page it
 * stands open beside the card on a wide screen and inside a fold on a phone.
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

  // For the one thing a screen reader is told in words. Through the pipe's `transform()` and not
  // `| translate`: the pipe is pure, so it would not run again when the language file arrives, and on a
  // card's own address the page is drawn before it has.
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
}
